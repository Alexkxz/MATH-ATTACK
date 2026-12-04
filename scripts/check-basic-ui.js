'use strict';

const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { startTestServer } = require('./server-test-utils');

let BASE_URL;

function getAdminCredentials() {
  try {
    const config = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'config.json'), 'utf8'));
    return {
      username: config.adminUsername || 'admin',
      password: config.adminPassword || 'admin',
    };
  } catch (e) {
    return { username: 'admin', password: 'admin' };
  }
}

async function openCheckedPage(browser, pathname) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const pageErrors = [];
  const consoleErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  await page.goto(BASE_URL + pathname, { waitUntil: 'domcontentloaded' });
  return { page, pageErrors, consoleErrors };
}

function assertNoCriticalErrors(label, pageErrors, consoleErrors) {
  const criticalConsole = consoleErrors.filter(text => !/favicon|Failed to load resource/i.test(text));
  if (pageErrors.length || criticalConsole.length) {
    throw new Error(`${label}: errores JS\n${pageErrors.concat(criticalConsole).join('\n')}`);
  }
}

async function main() {
  const testServer = await startTestServer({ waitPath: '/api/ranking/avatars' });
  const { server } = testServer;
  BASE_URL = testServer.baseUrl;

  try {
    const browser = await chromium.launch();
    try {
      {
        const { page, pageErrors, consoleErrors } = await openCheckedPage(browser, '/math-attack.html');
        await page.waitForSelector('#loginScreen.active, #step1Screen.active', { timeout: 5000 });
        const ok = await page.evaluate(() => !!(
          document.getElementById('loginNameInput') &&
          document.querySelector('.login-btn-main') &&
          document.getElementById('openRegBtn') &&
          document.querySelector('.login-brand-panel') &&
          document.querySelector('.login-auth-panel') &&
          document.getElementById('loginMusicToggle') &&
          document.getElementById('workspaceBackgroundMusic')?.getAttribute('src')?.includes('math-attack-menu-theme.wav') &&
          document.getElementById('regPanel') &&
          document.getElementById('regName') &&
          document.getElementById('regPin') &&
          document.getElementById('regPin2')
        ));
        if (!ok) throw new Error('Alumno: faltan controles principales de inicio');
        await page.click('#loginMusicToggle');
        try {
          await page.waitForFunction(() => {
            const audio = document.getElementById('workspaceBackgroundMusic');
            return audio && !audio.paused;
          }, null, { timeout: 3000 });
        } catch (error) {
          const audioState = await page.locator('#workspaceBackgroundMusic').evaluate(audio => ({ paused: audio.paused, readyState: audio.readyState, networkState: audio.networkState, error: audio.error?.message || null }));
          throw new Error(`${error.message} Estado de audio: ${JSON.stringify(audioState)}`);
        }
        const audioPlaying = await page.locator('#workspaceBackgroundMusic').evaluate(audio => !audio.paused && audio.currentTime >= 0);
        if (!audioPlaying) throw new Error('Alumno: la pista de música no inició');
        await page.evaluate(() => workspaceMusicPauseForGame());
        if (await page.locator('#workspaceBackgroundMusic').evaluate(audio => !audio.paused)) throw new Error('Alumno: la música no se detuvo al iniciar la partida');
        await page.evaluate(() => workspaceMusicResumeAfterGame());
        await page.waitForFunction(() => {
          const audio = document.getElementById('workspaceBackgroundMusic');
          return audio && !audio.paused;
        }, null, { timeout: 3000 });
        await page.click('#loginMusicToggle');
        await page.click('#openRegBtn');
        if (await page.locator('#regPanel.open').count() !== 1) throw new Error('Alumno: el panel de registro no se abre');
        await page.click('#regPanel .reg-modal-close');
        assertNoCriticalErrors('Alumno', pageErrors, consoleErrors);
        await page.close();
        console.log('OK: alumno carga pantalla inicial sin errores criticos.');
      }

      {
        const creds = getAdminCredentials();
        const { page, pageErrors, consoleErrors } = await openCheckedPage(browser, '/maestro');
        await page.locator('input[type="text"]').first().fill(creds.username);
        await page.locator('input[type="password"]').first().fill(creds.password);
        await page.getByRole('button', { name: /entrar/i }).click();
        await page.getByRole('button', { name: 'PRUEBAS' }).waitFor({ state: 'visible', timeout: 5000 });
        await page.getByRole('button', { name: 'PRUEBAS' }).click();
        await page.getByText('CENTRO DE PRUEBAS', { exact: true }).waitFor({ state: 'visible', timeout: 5000 });
        const ok = await page.evaluate(() => !!(
          document.querySelector('#root')?.textContent?.includes('Diseña, aplica y revisa evaluaciones') &&
          document.querySelector('#root')?.textContent?.includes('PANEL DE CONTROL DEL MAESTRO') &&
          sessionStorage.getItem('maestroAuth') === '1'
        ));
        if (!ok) throw new Error('Maestro: React no mostró el panel y el centro de pruebas tras autenticar');
        assertNoCriticalErrors('Maestro', pageErrors, consoleErrors);
        await page.close();
        console.log('OK: maestro autentica y muestra controles principales sin errores criticos.');
      }

      {
        const { page, pageErrors, consoleErrors } = await openCheckedPage(browser, '/ranking');
        await page.getByText('Ranking protegido').waitFor({ state: 'visible', timeout: 5000 });
        const rankingPassword = getAdminCredentials().password;
        await page.locator('input[type="password"]').fill(rankingPassword);
        await page.locator('input[type="password"]').press('Enter');
        // El 401 inicial sin contraseña es el comportamiento esperado.
        await page.getByRole('tab', { name: /Cálculo Mental/ }).waitFor({ state: 'visible', timeout: 10000 });
        consoleErrors.splice(0, consoleErrors.length, ...consoleErrors.filter(error => !String(error).includes('401')));
        await page.waitForSelector('#root > *', { timeout: 5000 });
        await page.getByRole('tab', { name: /Cálculo Mental/ }).waitFor({ state: 'visible', timeout: 5000 });
        const rankingStatus = await page.evaluate(async password => {
          const res = await fetch('/api/ranking?pwd=' + encodeURIComponent(password));
          const data = await res.json();
          return { ok: res.ok, isArray: Array.isArray(data) };
        }, rankingPassword);
        if (!rankingStatus.ok || !rankingStatus.isArray) throw new Error('Ranking: no pudo consultar /api/ranking');
        const testsTab = page.getByRole('tab', { name: /Pruebas/ });
        await testsTab.click();
        const activeTestsTab = await testsTab.getAttribute('class');
        if (!activeTestsTab || !activeTestsTab.includes('cyan-300')) throw new Error('Ranking: la pestaña de pruebas no se activó');
        assertNoCriticalErrors('Ranking', pageErrors, consoleErrors);
        await page.close();
        console.log('OK: ranking carga, consulta API publica y renderiza elementos principales.');
      }
    } finally {
      await browser.close();
    }
  } catch (err) {
    if (testServer.getOutput().trim()) console.error(testServer.getOutput().trim());
    throw err;
  } finally {
    server.kill('SIGINT');
  }
}

main().catch(error => {
  console.error('ERROR:', error.message || error);
  process.exit(1);
});
