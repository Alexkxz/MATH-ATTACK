'use strict';

const assert = require('assert');
const fs = require('fs');
const { chromium } = require('playwright');

const rankingHtml = fs.readFileSync('ranking.html', 'utf8');
const normal = { id: 1, name: 'Ana', grade: '5A', score: 80, correct: 8, wrong: 2, total: 10, pct: 80, gameMode: 'solo', date: '01/09/2026', time: '10:00' };
const official = { id: 2, name: 'Luis', grade: '5A', score: 95, correct: 19, wrong: 1, total: 20, pct: 95, gameMode: 'solo', isExam: true, testTitle: 'Prueba septiembre', testFolio: '0021', testId: '11111111-1111-4111-8111-111111111111', attemptId: '22222222-2222-4222-8222-222222222222', officialAttemptId: '33333333-3333-4333-8333-333333333333', rankingPublicationId: '44444444-4444-4444-8444-444444444444', questionDetail: { '+': [{ table: 5, question: '5 + 1', status: 'correct' }, { table: 5, question: '5 + 2', status: 'wrong' }] }, tblResults: { '+': { correct: 19, total: 20 } }, date: '02/09/2026', time: '11:00' };
const legacy = { id: 3, name: 'Mia', grade: '5A', score: 70, correct: 7, wrong: 3, total: 10, pct: 70, gameMode: 'solo', isExam: true, testTitle: 'Prueba anterior', date: '03/09/2026', time: '12:00' };

(async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('http://ranking.test/ranking', route => route.fulfill({ status: 200, contentType: 'text/html', body: rankingHtml }));
    await page.route('http://ranking.test/chart.umd.min.js', route => route.fulfill({ status: 200, contentType: 'application/javascript', body: '' }));
    await page.route('http://ranking.test/api/ranking', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([normal, official, legacy]) }));
    await page.route('http://ranking.test/api/players', route => route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
    await page.goto('http://ranking.test/ranking', { waitUntil: 'networkidle' });
    assert.deepEqual(errors, []);

    await page.locator('[data-tab="partidas"]').click();
    assert(!(await page.locator('#mainContent').textContent()).includes('Prueba septiembre'), 'Las pruebas no deben aparecer como partidas normales');
    await page.locator('[data-tab="pruebas"]').click();
    await page.locator('.exam-day-card').first().waitFor();
    assert.equal(await page.locator('.exam-day-card').count(), 2, 'Debe agrupar los resultados por fecha');

    await page.locator('#examTestIdFilter').fill('11111111');
    await page.waitForFunction(() => document.querySelectorAll('.exam-day-card').length === 1);
    assert((await page.locator('.exam-day-card').textContent()).includes('1 resultado'));
    await page.locator('#examTestIdFilter').fill('');
    await page.waitForFunction(() => document.querySelectorAll('.exam-day-card').length === 2);

    await page.locator('.exam-day-card').filter({ hasText: '02/09/2026' }).click();
    const testCard = page.locator('.exam-test-card').filter({ hasText: 'Prueba septiembre' });
    await testCard.waitFor();
    assert((await testCard.textContent()).includes('11111111-1111-4111-8111-111111111111'));
    await testCard.click();
    await page.locator('#mainContent h2').filter({ hasText: 'Prueba septiembre' }).waitFor();
    const report = await page.locator('#mainContent').textContent();
    assert(report.includes('Luis'));
    assert(report.includes('95%'));
    assert(report.includes('5 + 1'));
    assert(report.includes('Correcto'));
    assert(report.includes('Incorrecto'));
    assert.deepEqual(errors, []);
    console.log('OK: Ranking separa pruebas de partidas, conserva título/folio/ID, filtra por testId y muestra métricas y detalle de preguntas.');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exit(1); });