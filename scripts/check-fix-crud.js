'use strict';

// Verifica las correcciones CRUD de pruebas (A2, A6, M1-M8) con un servidor temporal aislado
// (carpeta temporal, puerto libre) y con el servicio en memoria para los casos que lo necesitan.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { spawn } = require('node:child_process');
const { createTestStore } = require('../src/server/exams/testStore');
const { createTestService } = require('../src/server/exams/testService');

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const A = '22222222-2222-4222-8222-222222222222';
const B = '33333333-3333-4333-8333-333333333333';
const GOOD = { grade: '5° Primaria', tables: [2], total: 5 };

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
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'math-attack-fix-crud-'));
  const dataDir = path.join(tempDir, 'data');
  fs.mkdirSync(dataDir);
  fs.writeFileSync(path.join(dataDir, 'players.json'), JSON.stringify([{ id: A, name: 'Alumna A', grade: '5 Primaria' }, { id: B, name: 'Alumno B', grade: '5 Primaria' }]));
  const testsFile = path.join(tempDir, 'pruebas.json');
  let child;
  try {
    const port = await getFreePort();
    child = spawn(process.execPath, ['server.js'], {
      cwd: process.cwd(),
      env: {
        ...process.env,
        PORT: String(port),
        MATH_ATTACK_DATA_PATH: dataDir,
        MATH_ATTACK_TESTS_PATH: testsFile,
        MATH_ATTACK_GROUPS_PATH: path.join(tempDir, 'groups.json'),
        MATH_ATTACK_LOG_PATH: path.join(tempDir, 'server.log'),
      },
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    let output = '';
    child.stdout.on('data', chunk => { output += chunk.toString(); });
    child.stderr.on('data', chunk => { output += chunk.toString(); });
    const base = `http://127.0.0.1:${port}`;
    let ready = false;
    for (let i = 0; i < 80 && child.exitCode === null; i += 1) {
      try { if ((await fetch(`${base}/math-attack.html`)).ok) { ready = true; break; } } catch (_) {}
      await wait(150);
    }
    assert.equal(ready, true, `El servidor temporal no inició. ${output}`);

    const call = async (method, url, body) => {
      const response = await fetch(base + url, {
        method,
        headers: { 'Content-Type': 'application/json', 'X-Admin-Password': 'admin' },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      let json = null;
      try { json = await response.json(); } catch (_) {}
      return { status: response.status, json };
    };
    const create = async (body = { configuration: GOOD }) => {
      const r = await call('POST', '/api/exams', body);
      assert.equal(r.status, 201, `crear: ${JSON.stringify(r.json)}`);
      return r.json.test;
    };
    const assign = (testId, ids) => call('PUT', `/api/exams/${testId}/assignments`, { assignments: ids.map(id => ({ targetType: 'student', accountPlayerId: id })) });

    // A2: un titulo vacio se rechaza sin envenenar el servicio.
    {
      const t = await create();
      const bad = await call('PATCH', `/api/exams/${t.testId}`, { revision: 2, title: '' });
      assert.equal(bad.status, 422, 'A2: PATCH title vacio -> 422');
      const bigTitle = await call('PATCH', `/api/exams/${t.testId}`, { revision: 2, title: 'x'.repeat(201) });
      assert.equal(bigTitle.status, 422, 'A2: titulo > 200 -> 422');
      const bigDesc = await call('PATCH', `/api/exams/${t.testId}`, { revision: 2, description: 'x'.repeat(2001) });
      assert.equal(bigDesc.status, 422, 'A2: description > 2000 -> 422');
      const after = await create();
      assert.ok(after.testId, 'A2: despues del error se puede crear otra prueba');
      const again = await call('PATCH', `/api/exams/${t.testId}`, { revision: 2, description: 'ok' });
      assert.equal(again.status, 200, 'A2: la prueba original sigue editable con la misma revision');
      assert.equal(again.json.test.revision, 2);
    }

    // A2 (rollback de guardado): si el guardado falla, el cambio en memoria se revierte.
    {
      const dir = fs.mkdtempSync(path.join(tempDir, 'rb-'));
      const real = createTestStore({ baseDir: dir });
      let failNext = false;
      const store = { ...real, load: real.load, save: data => { if (failNext) throw new Error('disco lleno simulado'); return real.save(data); } };
      const service = createTestService({ store });
      const t = service.create({ configuration: GOOD });
      failNext = true;
      assert.throws(() => service.update(t.testId, 2, { description: 'cambio' }), /disco lleno/);
      failNext = false;
      assert.equal(service.get(t.testId).description, '', 'A2: update fallido por guardado se revierte en memoria');
      assert.equal(service.get(t.testId).revision, 1);
      failNext = true;
      assert.throws(() => service.create({ configuration: GOOD }), /disco lleno/);
      failNext = false;
      assert.equal(service.list({}).length, 1, 'A2: create fallido no deja la prueba en memoria');
      assert.ok(service.update(t.testId, 2, { description: 'ok' }), 'A2: el servicio sigue operativo');
    }

    // A6 + M1: configuracion completa al programar e iniciar; cantidades 1..250.
    {
      const empty = await create({ configuration: { grade: '5° Primaria' } });
      assert.equal((await assign(empty.testId, [A])).status, 200);
      const future = new Date(Date.now() + 3600e3).toISOString();
      const sched = await call('POST', `/api/exams/${empty.testId}/schedule`, { revision: 2, startsAt: future });
      assert.equal(sched.status, 422, 'M1: configuracion {} no se programa');
      const t0 = await create({ configuration: { grade: '5° Primaria', tables: [2], total: 0 } });
      assert.equal((await assign(t0.testId, [A])).status, 200);
      const start0 = await call('POST', `/api/exams/${t0.testId}/state`, { revision: 2, action: 'start' });
      assert.equal(start0.status, 422, 'A6: start con total 0 -> 422');
      const check = await call('GET', `/api/exams/${t0.testId}`);
      assert.equal(check.json.test.status, 'draft', 'A6: sigue en borrador');
      for (const qty of [-1, 0, 'abc', 251, 1.5]) {
        const r = await call('POST', '/api/exams', { configuration: { opsConfig: { add: { qty, digits: 1 } } } });
        assert.equal(r.status, 422, `M1: qty ${JSON.stringify(qty)} -> 422`);
      }
      const okQty = await call('POST', '/api/exams', { configuration: { opsConfig: { add: { qty: 250, digits: 2 } } } });
      assert.equal(okQty.status, 201, 'M1: qty 250 es valida');
      for (const bad of [null, [], 'texto', 5]) {
        const r = await call('POST', '/api/exams', { configuration: bad });
        assert.equal(r.status, 422, `M1: configuration ${JSON.stringify(bad)} -> 422`);
      }
      const t1 = await create();
      const patchBad = await call('PATCH', `/api/exams/${t1.testId}`, { revision: 2, configuration: 'x' });
      assert.equal(patchBad.status, 422, 'M1: PATCH configuration no objeto -> 422');
      const patchQty = await call('PATCH', `/api/exams/${t1.testId}`, { revision: 2, configuration: { opsConfig: { add: { qty: -1 } } } });
      assert.equal(patchQty.status, 422, 'M1: PATCH opsConfig qty -1 -> 422');
    }

    // M2: lista blanca de campos al crear.
    {
      const r = await call('POST', '/api/exams', {
        configuration: GOOD, revision: 999999999, status: 'active', createdAt: '2000-01-01T00:00:00.000Z',
        availabilityOverride: 'open', startsAt: '2030-01-01T00:00:00.000Z', description: 'ok',
      });
      assert.equal(r.status, 201);
      assert.equal(r.json.test.revision, 1, 'M2: revision del cliente ignorada');
      assert.equal(r.json.test.status, 'draft');
      assert.equal(r.json.test.availabilityOverride, null);
      assert.equal(r.json.test.startsAt, null);
      assert.notEqual(r.json.test.createdAt, '2000-01-01T00:00:00.000Z');
      const huge = await call('POST', '/api/exams', { configuration: GOOD, description: 'x'.repeat(1_900_000) });
      assert.equal(huge.status, 422, 'M2: description gigante -> 422');
    }

    // M3: asignaciones con lista blanca; M4 se prueba mas abajo con el servicio.
    {
      const t = await create();
      const r = await call('PUT', `/api/exams/${t.testId}/assignments`, { assignments: [
        { targetType: 'student', accountPlayerId: A, assignmentId: 'no-uuid', startsAt: 'basura', closesAt: 'basura', revision: 99, extra: 'x' },
      ] });
      assert.equal(r.status, 200, JSON.stringify(r.json));
      const row = r.json.assignments[0];
      assert.equal(row.startsAt, null, 'M3: startsAt del cliente descartado');
      assert.equal(row.closesAt, null);
      assert.equal(row.revision, 1);
      assert.notEqual(row.assignmentId, 'no-uuid');
      assert.equal(row.extra, undefined);
      for (const bad of [
        [{ targetType: 'student', accountPlayerId: 'no-uuid' }],
        [{ targetType: 'group', groupId: 'con espacios!' }],
        [{ targetType: 'otro', groupId: 'x' }],
        ['texto'],
      ]) {
        const rr = await call('PUT', `/api/exams/${t.testId}/assignments`, { assignments: bad });
        assert.equal(rr.status, 422, `M3: ${JSON.stringify(bad)} -> 422`);
      }
    }

    // M5: folio unico entre todas las pruebas (tambien archivadas).
    {
      const t = await create({ configuration: GOOD, folio: '4321' });
      assert.equal(t.folio, '4321');
      const dup = await call('POST', '/api/exams', { configuration: GOOD, folio: '4321' });
      assert.equal(dup.status, 422, 'M5: folio explicito duplicado -> 422');
      const badFolio = await call('POST', '/api/exams', { configuration: GOOD, folio: 'abcd' });
      assert.equal(badFolio.status, 422, 'M5: folio con formato invalido -> 422');
    }

    // M6: fechas de programacion.
    {
      const t = await create();
      await assign(t.testId, [A]);
      const url = `/api/exams/${t.testId}/schedule`;
      const past = await call('POST', url, { revision: 2, startsAt: '2020-01-01T00:00:00.000Z' });
      assert.equal(past.status, 422, 'M6: startsAt pasado -> 422');
      const closed = await call('POST', url, { revision: 2, startsAt: '2019-01-01T00:00:00.000Z', closesAt: '2020-01-01T00:00:00.000Z' });
      assert.equal(closed.status, 422, 'M6: closesAt pasado -> 422');
      const far = await call('POST', url, { revision: 2, startsAt: '9999-01-01T00:00:00.000Z' });
      assert.equal(far.status, 422, 'M6: año 9999 -> 422');
      const soon = await call('POST', url, { revision: 2, startsAt: new Date(Date.now() - 30e3).toISOString() });
      assert.equal(soon.status, 200, 'M6: startsAt "ahora" (30 s atras) se tolera');
      assert.equal(soon.json.test.status, 'active', 'M6: arranca de inmediato');
    }

    // M7: respaldo antes de purge-finished (junto a MATH_ATTACK_TESTS_PATH).
    {
      const t = await create();
      const fin = await call('POST', `/api/exams/${t.testId}/state`, { revision: 2, action: 'finish_legacy', reason: 'fixture check-fix-crud' });
      assert.equal(fin.status, 200, JSON.stringify(fin.json));
      const noConfirm = await call('DELETE', '/api/maestro/tests/purge-finished', {});
      assert.equal(noConfirm.status, 400);
      const purge = await call('DELETE', '/api/maestro/tests/purge-finished', { confirmation: 'DELETE_FINISHED_TESTS' });
      assert.equal(purge.status, 200, JSON.stringify(purge.json));
      assert.ok(purge.json.deletedTests >= 1);
      assert.match(String(purge.json.backupFile), /^pruebas\.json\..+\.bak$/, 'M7: se informa el archivo de respaldo');
      const backup = path.join(tempDir, purge.json.backupFile);
      assert.ok(fs.existsSync(backup), 'M7: el .bak existe junto al archivo de datos configurado');
      const saved = JSON.parse(fs.readFileSync(backup, 'utf8'));
      assert.ok(saved.tests.some(item => item.testId === t.testId), 'M7: el respaldo conserva la prueba purgada');
    }

    // M7 (huerfanos): los intentos oficiales de pruebas purgadas se marcan, no se borran.
    {
      const dir = fs.mkdtempSync(path.join(tempDir, 'orph-'));
      const store = createTestStore({ baseDir: dir });
      const service = createTestService({ store });
      const t = service.create({ configuration: GOOD });
      const root = store.load();
      root.officialAttempts = [{ attemptId: 'x', testId: t.testId }, { attemptId: 'y', testId: 'otra' }];
      service.finishLegacy(t.testId, 2, 'fixture');
      const out = service.deleteFinishedTests();
      assert.equal(out.orphanedOfficialAttempts, 1);
      const marked = store.load().officialAttempts;
      assert.equal(marked.length, 2, 'M7: no se borran registros oficiales');
      assert.equal(marked[0].orphaned, true);
      assert.equal(marked[1].orphaned, undefined);
    }

    // M8: leer no escribe en disco.
    {
      const dir = fs.mkdtempSync(path.join(tempDir, 'ro-'));
      const real = createTestStore({ baseDir: dir });
      let saves = 0;
      const store = { ...real, save: data => { saves += 1; return real.save(data); } };
      const service = createTestService({ store });
      const t = service.create({ configuration: GOOD });
      const before = saves;
      for (let i = 0; i < 5; i += 1) { service.get(t.testId); service.list({}); }
      assert.equal(saves, before, 'M8: get/list no guardan cuando no hay cambios de estado');
      let failing = false;
      const flaky = { ...real, save: data => { if (failing) throw new Error('escritura fallida'); return real.save(data); } };
      let now = Date.parse('2030-01-01T00:00:00.000Z');
      const timed = createTestService({ store: flaky, clock: () => now });
      const s = timed.create({ configuration: GOOD });
      timed.replaceAssignments(s.testId, [{ targetType: 'student', accountPlayerId: A }]);
      timed.schedule(s.testId, 2, { startsAt: '2030-01-01T00:10:00.000Z' });
      now = Date.parse('2030-01-01T00:11:00.000Z');
      failing = true;
      assert.doesNotThrow(() => timed.get(s.testId), 'M8: un error de escritura no rompe la lectura');
      assert.equal(timed.get(s.testId).status, 'active');
      failing = false;
    }

    // M4: no se retira a un alumno con intento abierto en una prueba activa.
    {
      const dir = fs.mkdtempSync(path.join(tempDir, 'm4-'));
      const service = createTestService({ store: createTestStore({ baseDir: dir }) });
      const t = service.create({ configuration: GOOD });
      service.replaceAssignments(t.testId, [{ targetType: 'student', accountPlayerId: A }, { targetType: 'student', accountPlayerId: B }]);
      let test = service.start(t.testId, 2);
      assert.equal(test.status, 'active');
      service.createStudentAttempt({ testId: t.testId, accountPlayerId: A, studentSnapshot: { name: 'A' } });
      assert.throws(() => service.replaceAssignments(t.testId, [{ targetType: 'student', accountPlayerId: B }]), /no editable.*intento abierto/, 'M4: retirar a A -> error 409 (no editable)');
      assert.equal(service.listAssignments(t.testId).length, 2, 'M4: las asignaciones no cambian');
      const ok = service.replaceAssignments(t.testId, [{ targetType: 'student', accountPlayerId: A }]);
      assert.equal(ok.length, 1, 'M4: retirar a B (sin intento) si se permite');
    }
    // M4 por HTTP: codigo 409 (la regla de estado "no editable" del servidor).
    // (cubierto por el mapeo de mensajes de server.js; aqui se valida el mensaje del servicio)

    // Regresion M3/M4 + M2 + M3 revision + respaldos de purga.
    {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'math-attack-fix-crud3-'));
      const store = createTestStore({ baseDir: dir });
      const service = createTestService({ store });
      const t = service.create({ configuration: GOOD, creator: 'cliente-malicioso' });
      assert.equal(t.creator, '00000000-0000-4000-8000-000000000000', 'M2: el creador no lo decide el cliente');
      const first = service.replaceAssignments(t.testId, [{ targetType: 'group', groupId: 'G1' }, { targetType: 'student', accountPlayerId: A }]);
      const g = service.get(t.testId) && store.load().assignments.find(x => x.groupId === 'G1');
      g.startsAt = '2030-01-02T09:00:00.000Z'; g.closesAt = '2030-01-05T17:00:00.000Z'; g.revision = 3;
      const second = service.replaceAssignments(t.testId, [{ targetType: 'group', groupId: 'G1', startsAt: 'x', assignmentId: B, revision: 99 }, { targetType: 'student', accountPlayerId: A }, { targetType: 'student', accountPlayerId: B }]);
      const kept = second.find(x => x.groupId === 'G1');
      assert.equal(kept.assignmentId, first[0].assignmentId, 'conserva assignmentId');
      assert.equal(kept.startsAt, '2030-01-02T09:00:00.000Z'); assert.equal(kept.closesAt, '2030-01-05T17:00:00.000Z');
      assert.equal(kept.revision, 3); assert.equal(kept.createdAt, first[0].createdAt);
      assert.equal(second.find(x => x.accountPlayerId === A).assignmentId, first.find(x => x.accountPlayerId === A).assignmentId);
      assert.notEqual(second.find(x => x.accountPlayerId === B).assignmentId, B, 'asignacion nueva recibe id generado');
      const rev = service.get(t.testId).revision;
      assert.throws(() => service.replaceAssignments(t.testId, [], { revision: rev }), /revisión antigua/);
      service.replaceAssignments(t.testId, [{ targetType: 'student', accountPlayerId: A }], { revision: rev + 1 });
      assert.equal(service.get(t.testId).revision, rev + 1);
      // Respaldos de purga: solo los 5 ultimos, sin tocar otros archivos.
      fs.writeFileSync(path.join(dir, 'otro.bak'), 'x');
      const base = 'pruebas.json';
      for (let i = 0; i < 8; i += 1) fs.writeFileSync(path.join(dir, `${base}.2020-01-0${i + 1}T00-00-00-000Z.bak`), '{}');
      const d = service.create({ configuration: GOOD }); store.load().tests.find(x => x.testId === d.testId).status = 'finished';
      assert.equal(service.deleteFinishedTests().deletedTests, 1);
      const baks = fs.readdirSync(dir).filter(n => n.startsWith(base + '.') && n.endsWith('.bak'));
      assert(baks.length <= 5, 'respaldos limitados a 5: ' + baks.length);
      assert(fs.existsSync(path.join(dir, 'otro.bak')), 'no borra archivos ajenos');
    }
    console.log('OK: A2, A6 y M1-M8 verificados con servidor temporal aislado y servicio en memoria.');
  } finally {
    if (child && child.exitCode === null) child.kill();
    await wait(200);
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

main().catch(error => { console.error(error); process.exit(1); });
