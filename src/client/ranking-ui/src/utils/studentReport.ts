// Reporte imprimible de una evaluación, pensado para entregarse a madres y padres.
// Se arma como documento independiente para que no dependa de los estilos del panel.

export type ReportStatus = 'correct' | 'wrong' | 'timeout';

export interface ReportExercise { question: string; answer: string | null; expected: string | null; status: ReportStatus; }
export interface ReportGroup { operation: string; category: string; exercises: ReportExercise[]; }
export interface ReportSection { title: string; groups: ReportGroup[]; }
export interface StudentReport {
  student: string; grade: string; group: string; testName: string; date: string;
  score: number; pct: number; durationMs?: number;
  view: 'matrix' | 'bars';
  sections: ReportSection[];
  procedureErrors: string[];
}

const escapeHtml = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function count(exercises: ReportExercise[]) {
  const correct = exercises.filter((e) => e.status === 'correct').length;
  const wrong = exercises.filter((e) => e.status === 'wrong').length;
  const total = exercises.length;
  return { correct, wrong, timeout: total - correct - wrong, total, pct: total ? Math.round((correct / total) * 100) : 0 };
}

function bar(exercises: ReportExercise[]): string {
  const t = count(exercises);
  const part = (n: number, cls: string) => (n ? `<i class="${cls}" style="width:${(n / t.total) * 100}%"></i>` : '');
  return `<span class="bar">${part(t.correct, 'ok')}${part(t.wrong, 'bad')}${part(t.timeout, 'late')}</span>`;
}

function chip(e: ReportExercise): string {
  const cls = e.status === 'correct' ? 'ok' : e.status === 'wrong' ? 'bad' : 'late';
  const mark = e.status === 'correct' ? '✓' : e.status === 'wrong' ? '✗' : '⏱';
  const detail = e.status === 'correct'
    ? (e.answer ?? e.expected ?? '')
    : e.status === 'wrong' && e.answer && !e.answer.includes('Sin respuesta') ? escapeHtml(e.answer) : '—';
  const fix = e.status !== 'correct' && e.expected !== null ? `<em>Era ${escapeHtml(e.expected)}</em>` : '';
  return `<div class="chip ${cls}"><b>${escapeHtml(e.question)}</b><span>${mark} ${e.status === 'correct' ? escapeHtml(detail) : detail}</span>${fix}</div>`;
}

function chipSize(exercises: ReportExercise[]): string {
  const longest = Math.max(...exercises.map((e) => Math.max(e.question.length, (e.expected ?? '').length)));
  return longest > 28 ? 'xl' : longest > 11 ? 'wide' : '';
}

// Las columnas se ajustan a los ejercicios que hay, para que cada fila ocupe todo el ancho.
function chipGrid(exercises: ReportExercise[]): string {
  const size = chipSize(exercises);
  const limit = size === 'xl' ? (exercises.length === 3 ? 3 : 2) : size === 'wide' ? 6 : 13;
  return `<div class="chips" style="grid-template-columns:repeat(${Math.min(limit, exercises.length)},minmax(0,1fr))">${exercises.map(chip).join('')}</div>`;
}

function renderGroup(group: ReportGroup, view: StudentReport['view']): string {
  const t = count(group.exercises);
  const label = `<div class="label"><b>${escapeHtml(group.category)}</b><span>${t.correct} de ${t.total} · <em class="score-${scoreLevel(t.pct)}">${t.pct}%</em></span></div>`;
  if (view === 'bars') return `<div class="row graph">${label}${bar(group.exercises)}</div>`;
  const ordered = [...group.exercises].sort((a, b) => a.question.localeCompare(b.question, 'es', { numeric: true }));
  return `<div class="row">${label}${chipGrid(ordered)}</div>`;
}

// Filas cortas (hasta 6 ejercicios breves) van de dos en dos para aprovechar la hoja.
function paired(groups: ReportGroup[], view: StudentReport['view']): string {
  const rows = groups.map((g) => renderGroup(g, view)).join('');
  const short = view === 'matrix' && groups.length > 1 && groups.every((g) => g.exercises.length <= 6 && !chipSize(g.exercises));
  return short ? `<div class="pairs">${rows}</div>` : rows;
}

function renderSection(section: ReportSection, view: StudentReport['view']): string {
  const operations = [...new Set(section.groups.map((g) => g.operation))];
  return operations.map((operation) => {
    const groups = section.groups.filter((g) => g.operation === operation);
    const all = groups.flatMap((g) => g.exercises);
    const t = count(all);
    // Con uno o dos ejercicios por categoría, una fila por categoría gasta hojas sin aportar.
    const compact = view === 'matrix' && groups.every((g) => g.exercises.length <= 2);
    const body = compact
      ? `<div class="loose">${chipGrid(all)}</div>`
      : paired(groups, view);
    return `<section class="${compact && t.total <= 4 ? 'half' : ''}"><h2><span>${escapeHtml(operation)} <small>${escapeHtml(section.title)}</small></span><strong>${t.correct} de ${t.total} · <em class="score-${scoreLevel(t.pct)}">${t.pct}%</em></strong></h2>${body}</section>`;
  }).join('');
}

export function buildStudentReportHtml(report: StudentReport): string {
  const groups = report.sections.flatMap((s) => s.groups);
  const all = groups.flatMap((g) => g.exercises);
  const t = count(all);
  const seconds = report.durationMs ? Math.round(report.durationMs / 1000) : 0;
  // Tiempos de más de 3 horas son pruebas que quedaron abiertas: no informan nada.
  const duration = seconds && seconds <= 10800 ? `${Math.floor(seconds / 60)} min ${seconds % 60} s` : null;
  const weak = groups.map((g) => ({ g, t: count(g.exercises) })).filter((x) => x.t.correct < x.t.total)
    .sort((a, b) => a.t.pct - b.t.pct || b.t.total - a.t.total).slice(0, 4);
  const message = !t.total ? 'Este registro no conserva el detalle de cada respuesta.'
    : ({
      blue: '¡Excelente! Respondió todo correctamente.',
      green: '¡Muy bien! Domina casi todo lo evaluado.',
      yellow: 'Va en proceso. Con un poco de práctica dominará lo que falta.',
      orange: 'Necesita práctica. Repasar en casa le ayudará mucho.',
      red: 'Requiere apoyo. Acompañarle en casa hará la diferencia.',
    })[scoreLevel(report.pct)];
  const advice = !t.total ? '' : weak.length
    ? `<p>Conviene practicar:</p><ul>${weak.map(({ g, t: w }) => `<li><b>${escapeHtml(g.operation)} · ${escapeHtml(g.category)}</b> (${w.correct} de ${w.total})</li>`).join('')}</ul>`
    : '<p>Respondió correctamente todos los ejercicios.</p>';
  const stat = (label: string, value: string | number, cls = '') => `<div class="stat ${cls}"><strong>${escapeHtml(value)}</strong><span>${label}</span></div>`;
  const safeName = report.student.trim().replace(/[^\p{L}\p{N}-]+/gu, '_');
  return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>Reporte_${escapeHtml(safeName)}_${report.view === 'matrix' ? 'Matriz' : 'Grafica'}</title><style>${REPORT_CSS}</style></head><body class="${t.total > 30 && t.total <= 110 ? 'roomy' : ''}">
<header><div class="brand">MATH-ATTACK · REPORTE DE EVALUACIÓN</div><h1>${escapeHtml(report.student)}</h1>
<p>${[report.grade, report.group && `Grupo ${report.group}`, report.testName, report.date].filter(Boolean).map(escapeHtml).join(' &nbsp;·&nbsp; ')}</p></header>
<div class="stats">${stat('Calificación', `${report.pct}%`, `main score-${scoreLevel(report.pct)}`)}${stat('Puntaje', report.score.toLocaleString('es-MX'), 'gold')}${t.total ? stat('Aciertos', `${t.correct} / ${t.total}`, 'ok') + stat('Errores', t.wrong, 'bad') + stat('Sin contestar', t.timeout) : ''}${duration ? stat('Tiempo', duration) : ''}</div>
<div class="summary"><h3>${message}</h3>${advice}</div>
<div class="legend"><span><i class="ok"></i>Correcto</span><span><i class="bad"></i>Incorrecto</span><span><i class="late"></i>Sin tiempo ⏱</span></div>
<main>${report.sections.map((s) => renderSection(s, report.view)).join('')}</main>
${report.procedureErrors.length ? `<section><h2><span>Errores de procedimiento</span><strong>${report.procedureErrors.length}</strong></h2><ul class="steps">${report.procedureErrors.map((e) => `<li>${escapeHtml(e)}</li>`).join('')}</ul></section>` : ''}
</body></html>`;
}

const REPORT_CSS = `
@page { size: letter portrait; margin: 9mm; background: #0b1222; }
* { box-sizing: border-box; margin: 0; padding: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
html { background: #0b1222; }
body { color: #e2e8f0; font: 8.5pt/1.3 "Segoe UI", Arial, sans-serif; }
header { text-align: center; padding: 3mm 4mm; border: 1px solid #155e75; border-radius: 3mm; background: #0f1b33; }
.brand { color: #67e8f9; font-size: 7.5pt; font-weight: 800; letter-spacing: .14em; }
h1 { color: #fff; font-size: 19pt; line-height: 1.2; }
header p { color: #cbd5e1; font-size: 9pt; }
.stats { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 2mm; margin-top: 2.5mm; }
.stat { text-align: center; padding: 2mm 1mm; border: 1px solid #1e293b; border-radius: 2.5mm; background: #111c32; }
.stat strong { display: block; font-size: 13pt; color: #f8fafc; white-space: nowrap; }
.stat span { color: #94a3b8; font-size: 7pt; text-transform: uppercase; letter-spacing: .06em; }
.stat.main { border-color: currentColor; } .stat.main strong { color: inherit; }
em[class^="score-"] { font-style: normal; font-weight: 800; }
${(Object.keys(SCORE_HEX) as Array<keyof typeof SCORE_HEX>).map((level) => `.score-${level}, .stat.score-${level} { color: ${SCORE_HEX[level]}; }`).join('\n')}
.stat.gold strong { color: #fcd34d; } .stat.ok strong { color: #6ee7b7; } .stat.bad strong { color: #fda4af; }
.summary { margin-top: 2.5mm; padding: 2.5mm 4mm; text-align: center; border-radius: 2.5mm; background: #0e2a3d; }
.summary h3 { font-size: 10.5pt; color: #fff; }
.summary p { color: #bae6fd; margin-top: .5mm; }
.summary ul { display: flex; flex-wrap: wrap; justify-content: center; gap: 0 5mm; list-style: none; }
.legend { display: flex; justify-content: center; gap: 6mm; margin: 2.5mm 0 0; color: #cbd5e1; font-size: 7.5pt; }
.legend i { display: inline-block; width: 2.6mm; height: 2.6mm; border-radius: .7mm; margin-right: 1.2mm; }
i.ok { background: #34d399; } i.bad { background: #fb7185; } i.late { background: #fbbf24; }
main { display: grid; grid-template-columns: 1fr 1fr; column-gap: 5mm; align-items: start; }
section { grid-column: 1 / -1; margin-top: 2.2mm; }
section.half { grid-column: auto; break-inside: avoid; }
.loose { padding-top: 1mm; }
h2 { display: flex; justify-content: space-between; align-items: baseline; font-size: 10.5pt; color: #67e8f9; border-bottom: 1px solid #155e75; padding-bottom: 1mm; break-after: avoid; }
h2 small { color: #94a3b8; font-weight: 400; font-size: 7.5pt; margin-left: 2mm; }
h2 strong { font-size: 9pt; color: #e2e8f0; }
.row { display: grid; grid-template-columns: 24mm 1fr; gap: 2mm; align-items: center; padding: 1.2mm 0; border-bottom: 1px solid #1e293b; break-inside: avoid; }
.label b { display: block; color: #f1f5f9; } .label span { color: #94a3b8; font-size: 7.5pt; }
.chips { display: grid; gap: 1mm; }
.pairs { display: grid; grid-template-columns: 1fr 1fr; column-gap: 5mm; }
.pairs .row { grid-template-columns: 19mm 1fr; }
.pairs .label span { white-space: nowrap; font-size: 7.6pt; }
.roomy .pairs .label span { font-size: 7.8pt; }
.chip { text-align: center; border: 1px solid; border-radius: 1.5mm; padding: .8mm .3mm; overflow-wrap: anywhere; break-inside: avoid; }
.chip b { display: block; font-size: 8pt; color: #f8fafc; }
.chip span { display: block; font-size: 8pt; font-weight: 700; }
.chip em { display: block; font-size: 6.8pt; font-style: normal; font-weight: 700; color: #fff; }
.chip.ok { background: #0c2f2e; border-color: #17694f; } .chip.ok span { color: #6ee7b7; }
.chip.bad { background: #471d31; border-color: #fb7185; } .chip.bad span { color: #fda4af; }
.chip.late { background: #43330f; border-color: #fbbf24; } .chip.late span { color: #fcd34d; }
.roomy .chip { padding: .6mm .3mm; line-height: 1.2; } .roomy .row { padding: .9mm 0; } .roomy header { padding: 2mm 4mm; } .roomy .summary { padding: 1.8mm 4mm; } .roomy .chip b, .roomy .chip span { font-size: 9.8pt; } .roomy .chip em { font-size: 8.2pt; }
.roomy .pairs .chip b { white-space: nowrap; font-size: 9pt; }
.roomy .label b { font-size: 10pt; } .roomy .label span { font-size: 8.5pt; }
.row.graph { grid-template-columns: 44mm 1fr; padding: 1.8mm 0; }
.bar { display: flex; height: 4.5mm; overflow: hidden; border-radius: 1.5mm; background: #1e293b; }
.bar i { height: 100%; }
.bar i.late { background: #fbbf24; }
.steps { display: grid; grid-template-columns: 1fr 1fr; column-gap: 5mm; list-style: none; } .steps li { padding: 1mm 0; border-bottom: 1px solid #1e293b; break-inside: avoid; }
`;

export function printStudentReport(report: StudentReport): void {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  const originalTitle = document.title;
  frame.onload = () => {
    const view = frame.contentWindow;
    if (!view) return;
    // El nombre sugerido del PDF sale del título.
    document.title = view.document.title;
    view.addEventListener('afterprint', () => { document.title = originalTitle; frame.remove(); }, { once: true });
    view.focus();
    view.print();
  };
  frame.srcdoc = buildStudentReportHtml(report);
  document.body.appendChild(frame);
}import { SCORE_HEX, scoreLevel } from './scoreScale';

