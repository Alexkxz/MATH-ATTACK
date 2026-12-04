'use strict';

// La música del escritorio cambia según la pestaña en la que está el alumno:
//   Inicio / Pruebas / Misiones / Tienda / Perfil -> menu (calmada)
//   Cálculo Mental / Operaciones / Problemas      -> challenge (reto, la misma para las tres)
//   Duelo                                         -> duel
//   Multijugador                                  -> online (batalla)
// En cada momento suena una sola pista, a volumen 0.28 (tras el fundido cruzado).

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { spawn } = require('node:child_process');
const { chromium } = require(path.join(process.cwd(), 'node_modules', 'playwright'));

const VOLUME = 0.28;
const FILES = {
  menu: 'math-attack-menu-theme.wav', challenge: 'math-attack-challenge-theme.wav',
  duel: 'math-attack-duel-theme.wav', online: 'math-attack-battle-theme.wav',
};
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

function getFreePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(error => (error ? reject(error) : resolve(port)));
    });
  });
}

async function main() {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'math-attack-music-'));
  const dataDir = path.join(tempDir, 'data');
  fs.mkdirSync(dataDir);
  fs.writeFileSync(path.join(dataDir, 'players.json'), '[]');
  let child;
  let browser;
  try {
    const port = await getFreePort();
    child = spawn(process.execPath, ['server.js'], {
      cwd: process.cwd(),
      env: {
        ...process.env,
        PORT: String(port),
        MATH_ATTACK_DATA_PATH: dataDir,
        MATH_ATTACK_TESTS_PATH: path.join(tempDir, 'pruebas.json'),
        MATH_ATTACK_GROUPS_PATH: path.join(tempDir, 'groups.json'),
        MATH_ATTACK_LOG_PATH: path.join(tempDir, 'server.log'),
      },
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    let output = '';
    child.stdout.on('data', chunk => { output += chunk.toString(); });
    child.stderr.on('data', chunk => { output += chunk.toString(); });
    const baseUrl = `http://127.0.0.1:${port}`;
    let ready = false;
    for (let attempt = 0; attempt < 60 && child.exitCode === null; attempt += 1) {
      try { if ((await fetch(`${baseUrl}/math-attack.html`)).ok) { ready = true; break; } } catch (_) {}
      await wait(150);
    }
    assert.equal(ready, true, `El servidor temporal no inició. ${output}`);

    // 1) El servidor entrega los archivos con tamaño y rangos (así el navegador no los descarga varias veces).
    for (const file of Object.values(FILES)) {
      const full = await fetch(`${baseUrl}/assets/${file}`);
      const size = fs.statSync(path.join('assets', file)).size;
      assert.equal(full.status, 200, `${file}: 200`);
      assert.equal(full.headers.get('content-length'), String(size), `${file}: Content-Length`);
      assert.equal(full.headers.get('accept-ranges'), 'bytes', `${file}: Accept-Ranges`);
      assert.equal(full.headers.get('content-type'), 'audio/wav');
      const part = await fetch(`${baseUrl}/assets/${file}`, { headers: { Range: 'bytes=100-199' } });
      assert.equal(part.status, 206, `${file}: rango 206`);
      assert.equal(part.headers.get('content-range'), `bytes 100-199/${size}`);
      assert.equal(part.headers.get('content-length'), '100');
      assert.equal((await part.arrayBuffer()).byteLength, 100);
      const beyond = await fetch(`${baseUrl}/assets/${file}`, { headers: { Range: `bytes=${size + 10}-` } });
      assert.equal(beyond.status, 416, `${file}: rango fuera de límites 416`);
    }
    const stranger = await fetch(`${baseUrl}/assets/otro.wav`);
    assert.notEqual(stranger.headers.get('content-type'), 'audio/wav', 'un archivo fuera de la lista no se sirve como audio');

    // 2) En el navegador: la pista correcta en cada pestaña.
    browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message.split('\n')[0]));
    const served = {};
    page.on('response', response => {
      const match = /\/assets\/(math-attack-[a-z-]+\.wav)/.exec(response.url());
      if (match) served[match[1]] = (served[match[1]] || 0) + Number(response.headers()['content-length'] || 0);
    });
    await page.goto(`${baseUrl}/math-attack.html`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => serverAvailable === true, null, { timeout: 8000 });
    await page.evaluate(name => _entrarAlJuego(name), 'MusicaSim');
    await page.waitForFunction(() => document.getElementById('studentWorkspace') && document.getElementById('workspaceMusicToggle'), null, { timeout: 8000 });

    const sound = () => page.evaluate(() => ({
      active: workspaceMusicState.activeTrack,
      playing: workspaceMusicState.playing,
      audible: Object.entries(workspaceMusicElements).filter(([, audio]) => !audio.paused).map(([name, audio]) => ({ name, volume: Number(audio.volume.toFixed(2)) })),
    }));
    const nav = label => page.locator('#workspaceSidebar .workspace-nav-item', { hasText: label }).first().click();
    const expectTrack = async (label, expected, wait2 = 1600) => {
      await page.waitForTimeout(wait2);   // el fundido cruzado dura 0.7 s
      const now = await sound();
      assert.equal(now.active, expected, `${label}: pista activa esperada ${expected}, hay ${now.active}`);
      assert.equal(now.audible.length, 1, `${label}: debe sonar una sola pista y suenan ${JSON.stringify(now.audible)}`);
      assert.equal(now.audible[0].name, expected, `${label}: suena ${now.audible[0].name} y debía sonar ${expected}`);
      assert.ok(Math.abs(now.audible[0].volume - VOLUME) < 0.011, `${label}: volumen ${now.audible[0].volume}, esperado ${VOLUME}`);
    };

    await page.locator('#workspaceMusicToggle').click();
    await page.waitForFunction(() => workspaceMusicState.playing === true && workspaceMusicState.activeTrack, null, { timeout: 8000 });
    await expectTrack('Inicio', 'menu', 300);

    const route = [
      ['Modo Cálculo Mental', 'challenge'], ['Operaciones', 'challenge'], ['Problemas', 'challenge'],
      ['Duelo', 'duel'], ['Multijugador', 'online'],
      ['Pruebas', 'menu'], ['Misiones', 'menu'], ['Tienda', 'menu'], ['Perfil', 'menu'],
      ['Modo Cálculo Mental', 'challenge'], ['Duelo', 'duel'], ['Inicio', 'menu'],
    ];
    for (const [label, expected] of route) {
      await nav(label);
      await expectTrack(label, expected);
    }

    // Cambios muy rápidos: al final suena solo la pista de la última pestaña (sin dejar otras sonando).
    await nav('Multijugador'); await page.waitForTimeout(120);
    await nav('Duelo'); await page.waitForTimeout(120);
    await nav('Problemas');
    await expectTrack('cambios rápidos', 'challenge', 2400);

    // Apagar silencia todo; al encender de nuevo suena la pista de la pestaña actual.
    await page.locator('#workspaceMusicToggle').click();
    await page.waitForTimeout(400);
    const off = await sound();
    assert.equal(off.playing, false); assert.equal(off.audible.length, 0, 'apagada: ninguna pista suena');
    await nav('Duelo');
    await page.waitForTimeout(500);
    assert.equal((await sound()).audible.length, 0, 'apagada: cambiar de pestaña no enciende la música');
    await page.locator('#workspaceMusicToggle').click();
    await page.waitForFunction(() => workspaceMusicState.playing === true, null, { timeout: 8000 });
    await expectTrack('encender en Duelo', 'duel', 600);

    // Cada archivo se descargó una vez (no varias veces seguidas) y no hubo errores de página.
    for (const [name, bytes] of Object.entries(served)) {
      const size = fs.statSync(path.join('assets', name)).size;
      assert.ok(bytes <= size * 1.05, `${name}: se descargaron ${bytes} bytes y el archivo pesa ${size}`);
    }
    assert.deepEqual(errors, [], `errores de página: ${errors.join(' | ')}`);
    console.log('OK: la música cambia con la pestaña (menú / reto / duelo / batalla), suena una sola a 0.28, y se descarga una vez.');
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (child && child.exitCode === null) child.kill();
    await wait(200);
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

main().catch(error => { console.error(error); process.exit(1); });
