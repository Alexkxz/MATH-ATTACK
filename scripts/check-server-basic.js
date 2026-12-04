'use strict';

const { startTestServer } = require('./server-test-utils');

let BASE_URL;

async function expectStatus(label, pathname, expected, options = {}) {
  const res = await fetch(BASE_URL + pathname, options);
  if (res.status !== expected) throw new Error(`${label}: esperaba ${expected}, recibio ${res.status}`);
  console.log(`OK: ${label} -> ${expected}`);
  return res;
}

async function expectHtml(label, pathname, expectedText) {
  const res = await expectStatus(label, pathname, 200);
  const text = await res.text();
  if (!text.includes(expectedText)) throw new Error(`${label}: no contiene "${expectedText}"`);
}

async function main() {
  const testServer = await startTestServer({ waitPath: '/api/ranking/avatars' });
  const { server } = testServer;
  BASE_URL = testServer.baseUrl;

  try {
    await expectHtml('math-attack.html servido', '/math-attack.html', 'Math Attack');
    await expectHtml('maestro.html servido', '/maestro', 'Panel del Maestro');
    await expectHtml('ranking.html servido', '/ranking', 'Ranking');

    const problems = await expectStatus('banco de problemas servido', '/data/problemas.json', 200);
    if (!problems.headers.get('content-type')?.includes('application/json')) {
      throw new Error('/data/problemas.json no se sirvio como JSON');
    }
    const problemBank = await problems.json();
    const supportedOperations = ['+', '−', '×', '÷'];
    const problemIds = Array.isArray(problemBank) ? problemBank.map(item => item?.id) : [];
    if (!Array.isArray(problemBank) || problemBank.length < 1 ||
      !problemBank.every(item => item && typeof item.id === 'string' && supportedOperations.includes(item.op) &&
        Number.isSafeInteger(item.a) && Number.isSafeInteger(item.b) && item.a >= 0 && item.b >= 0 &&
        Number.isInteger(item.difficulty) && item.difficulty >= 1 && item.difficulty <= 5 &&
        (item.op !== '÷' || (item.b > 0 && item.a % item.b === 0)) && typeof item.problem === 'string' &&
        Array.isArray(item.keywords) && item.keywords.length > 0 && Array.isArray(item.choices) && item.choices.length === 4) ||
      new Set(problemIds).size !== problemBank.length) {
      throw new Error('/data/problemas.json no cumple el contrato del banco de problemas');
    }

    await expectStatus('api ranking protegida', '/api/ranking', 401);
    await expectStatus('ranking del alumno exige sesion', '/api/student/ranking', 401);

    const exam = await expectStatus('api estado examen publica', '/api/exam/status', 200);
    const examJson = await exam.json();
    if (!Object.prototype.hasOwnProperty.call(examJson, 'examMode')) {
      throw new Error('/api/exam/status no devolvio examMode');
    }

    await expectStatus('api logros publica', '/api/achievements', 200);
    await expectStatus('registro alumno con parametros faltantes', '/api/players/register', 400, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: '' }),
    });
    await expectStatus('json invalido no cierra servidor', '/api/players/login', 400, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{bad-json',
    });
    await expectStatus('servidor sigue vivo tras json invalido', '/api/ranking/avatars', 200);
    await expectStatus('ruta desconocida responde estado ok legacy', '/api/no-existe', 200);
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
