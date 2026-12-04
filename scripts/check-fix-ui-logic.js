'use strict';
// Prueba sin navegador de la lógica pura de src/client/maestro/react-app/src/utils/testUiLogic.ts
const { spawnSync } = require('child_process');
const path = require('path');
const assert = require('assert');
const target = path.resolve(__dirname, '../src/client/maestro/react-app/src/utils/testUiLogic.ts');

if (!process.env.__UI_LOGIC_CHILD) {
  const r = spawnSync(process.execPath, ['--experimental-strip-types', '--no-warnings', __filename], { stdio: 'inherit', env: { ...process.env, __UI_LOGIC_CHILD: '1' } });
  process.exit(r.status ?? 1);
}

(async () => {
  const { parseBoundedInt, createRequestGuard, scheduleWindowError } = await import(require('url').pathToFileURL(target).href);
  // Tiempo total
  assert.equal(parseBoundedInt('10', 1, 60, 't').ok, true);
  assert.equal(parseBoundedInt('', 1, 60, 't').ok, false);
  assert.equal(parseBoundedInt('1.5', 1, 60, 't').ok, false);
  assert.equal(parseBoundedInt('-3', 1, 60, 't').ok, false);
  assert.equal(parseBoundedInt('0', 1, 60, 't').ok, false);
  assert.equal(parseBoundedInt('61', 1, 60, 't').ok, false);
  assert.equal(parseBoundedInt('60', 1, 60, 't').value, 60);
  // Respuestas viejas
  const g = createRequestGuard();
  const a = g.next(), b = g.next();
  assert.equal(g.isCurrent(a), false);
  assert.equal(g.isCurrent(b), true);
  g.invalidate();
  assert.equal(g.isCurrent(b), false);
  // Programación
  const now = Date.parse('2026-11-19T12:00:00Z');
  const iso = ms => new Date(now + ms).toISOString();
  assert.equal(scheduleWindowError(iso(15 * 60e3), iso(75 * 60e3), now), '');
  assert.equal(scheduleWindowError(iso(-60e3), iso(60 * 60e3), now), '');
  assert.notEqual(scheduleWindowError(iso(-5 * 60e3), iso(60 * 60e3), now), '');
  assert.notEqual(scheduleWindowError(iso(-10 * 60e3), iso(-60e3), now), '');
  assert.notEqual(scheduleWindowError(iso(30 * 60e3), iso(20 * 60e3), now), '');
  console.log('check-fix-ui-logic: OK');
})().catch(e => { console.error(e); process.exit(1); });
