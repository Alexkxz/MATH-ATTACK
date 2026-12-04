'use strict';
// Verifica endurecimiento HTTP: cuerpos no-objeto, action prototipo, 404, 409 y limpieza de sesiones.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { spawn } = require('node:child_process');
const wait = ms => new Promise(r => setTimeout(r, ms));
const free = () => new Promise((res, rej) => { const p = net.createServer(); p.once('error', rej); p.listen(0, '127.0.0.1', () => { const { port } = p.address(); p.close(() => res(port)); }); });

async function main() {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'math-attack-fix-http-'));
  const dataDir = path.join(tempDir, 'data'); fs.mkdirSync(dataDir);
  fs.writeFileSync(path.join(dataDir, 'players.json'), '[]');
  let child, output = '';
  try {
    const port = await free();
    child = spawn(process.execPath, ['server.js'], { cwd: process.cwd(), env: { ...process.env, PORT: String(port), MATH_ATTACK_DATA_PATH: dataDir, MATH_ATTACK_TESTS_PATH: path.join(tempDir, 'pruebas.json'), MATH_ATTACK_GROUPS_PATH: path.join(tempDir, 'groups.json'), MATH_ATTACK_LOG_PATH: path.join(tempDir, 'server.log') }, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    child.stdout.on('data', c => { output += c; }); child.stderr.on('data', c => { output += c; });
    const base = `http://127.0.0.1:${port}`;
    let ready = false;
    for (let i = 0; i < 60 && child.exitCode === null; i++) { try { if ((await fetch(`${base}/math-attack.html`)).ok) { ready = true; break; } } catch (_) {} await wait(150); }
    assert.ok(ready, 'servidor no inició ' + output);
    const admin = { 'X-Admin-Password': 'admin' };
    const call = async (method, url, body, auth) => {
      const t = Date.now();
      const r = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', ...(auth ? admin : {}) }, body, signal: AbortSignal.timeout(2000) });
      const text = await r.text(); let json = null; try { json = JSON.parse(text); } catch (_) {}
      assert.ok(Date.now() - t < 2000, `${method} ${url} tardó demasiado`);
      return { status: r.status, json };
    };
    const id = '11111111-1111-4111-8111-111111111111';
    const routes = [['POST', '/api/exams'], ['PATCH', `/api/exams/${id}`], ['PUT', `/api/exams/${id}/assignments`], ['DELETE', `/api/exams/${id}`], ['POST', `/api/exams/${id}/state`]];
    for (const [m, u] of routes) for (const b of ['null', '[]', '5', '"x"']) {
      const noAuth = await call(m, u, b, false);
      assert.equal(noAuth.status, 401, `${m} ${u} ${b} sin clave: ${noAuth.status}`);
      const auth = await call(m, u, b, true);
      assert.ok([400, 404].includes(auth.status), `${m} ${u} ${b} con clave: ${auth.status}`);
    }
    // el servidor sigue vivo
    assert.equal((await call('GET', '/api/exams', undefined, true)).status, 200);
    // creación válida y action prototipo
    const created = await call('POST', '/api/exams', JSON.stringify({ title: 'Prueba HTTP', name: 'Prueba HTTP', questionCount: 1 }), true);
    let testId = created.json?.test?.testId;
    if (testId) {
      const st = await call('POST', `/api/exams/${testId}/state`, JSON.stringify({ action: '__proto__', revision: 1 }), true);
      assert.ok([400, 404].includes(st.status) || st.status === 404, `state ${st.status}`);
    }
    for (const a of ['__proto__', 'constructor', 'toString', 'hasOwnProperty']) {
      for (const p of [`/api/exams/${testId || id}/state`, `/api/exams/${testId || id}/estado`]) {
        const st = await call('POST', p, JSON.stringify({ action: a, revision: 1 }), true);
        assert.ok(!/is not a function/.test(JSON.stringify(st.json)), `fuga ${a}`);
        assert.notEqual(st.status, 500);
      }
    }
    // 404
    for (const u of ['/api/exams/no-existe-xyz', '/api/exams/a/b/c', `/api/exams/${id}`]) {
      const r = await call('GET', u, undefined, true);
      assert.equal(r.status, 404, `GET ${u} → ${r.status}`);
      assert.equal(r.json?.ok, false);
    }
    // 409 en archive/DELETE con revisión antigua
    if (testId) {
      const stale = await call('DELETE', `/api/exams/${testId}`, JSON.stringify({ revision: 999999 }), true);
      assert.ok(stale.status === 409 || stale.status === 422, `archive stale ${stale.status}`);
      if (/antigua|stale|duplicada|no editable/i.test(stale.json?.error || '')) assert.equal(stale.status, 409);
    }
    // rutas de grupos con cuerpo null
    for (const u of ['/api/exam/start', '/api/exam/stop']) { const g = await call('POST', u, 'null', false); assert.ok(g.status >= 400 && g.status < 500, `${u} null ${g.status}`); }
    assert.equal((await call('GET', '/api/exams', undefined, true)).status, 200);
    assert.ok(!/Excepción no capturada/.test(output), 'log contiene excepción no capturada:\n' + output);

    // limpieza de sesiones
    let t = 1000; const { createStudentHttpSessionStore } = require('../src/server/exams/studentHttpSession');
    const store = createStudentHttpSessionStore({ ttlMs: 100, now: () => t });
    const s1 = store.createStudentSession('a'); const s2 = store.createStudentSession('b');
    store.revokeStudentSession(s2.token);
    t += 200;
    assert.equal(store.cleanupExpiredStudentSessions(), 2);
    assert.equal(store.validateStudentSession(s1.token).ok, false);
    console.log('check-fix-http: OK');
  } finally {
    if (child && child.exitCode === null) { child.kill(); await wait(300); }
    try { fs.rmSync(tempDir, { recursive: true, force: true }); } catch (_) {}
  }
}
main().then(() => process.exit(0), e => { console.error(e); process.exit(1); });
