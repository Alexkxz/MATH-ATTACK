'use strict';

// Genera assets/math-attack-duel-theme.wav: música de enfrentamiento para la pestaña Duelo
// (51 s, 112 BPM, Re menor, tensa y pesada). Determinista y pensada para repetirse sin cortes.
//
//   Uso:  node scripts/create-duel-theme.js      (o `npm run music:build` para las tres pistas)
//
// Estructura (24 compases de 4 tiempos):
//   Compases  1-8   Patrón de bajo insistente y golpes de orquesta; la melodía entra en el compás 5.
//   Compases  9-12  Sol menor - Re menor: tambores graves y caja a medio tiempo.
//   Compases 13-16  Tensión creciente (Si bemol - Do - La): bombo en cada tiempo y redoble final.
//   Compases 17-24  Clímax; termina en La mayor (dominante) para volver a Re menor.

const path = require('path');
const { createEngine } = require('./lib/music-engine');

const BARS = 24;
const m = createEngine({ bpm: 112, bars: BARS, seed: 20251121, targetRmsDb: -26, sidechain: 0.35, duckBeats: 0.5, drumLevel: 1, reverbMix: 1.9, reverbFeedback: 0.88, reverbDamp: 0.4 });
const OUTPUT = path.join(__dirname, '..', 'assets', 'math-attack-duel-theme.wav');

const CHORDS = {
  Dm: { pad: [57, 62, 65], bass: 50, stab: [62, 65, 69, 74] },
  Bb: { pad: [58, 62, 65], bass: 46, stab: [58, 62, 65, 70] },
  C: { pad: [55, 60, 64], bass: 48, stab: [60, 64, 67, 72] },
  Gm: { pad: [55, 58, 62], bass: 43, stab: [58, 62, 67, 70] },
  A: { pad: [57, 61, 64], bass: 45, stab: [57, 61, 64, 69] },
};
const PROGRESSION = [
  'Dm', 'Dm', 'Bb', 'A', 'Dm', 'Dm', 'Bb', 'A',
  'Gm', 'Gm', 'Dm', 'Dm', 'Bb', 'C', 'A', 'A',
  'Dm', 'Bb', 'Gm', 'A', 'Dm', 'Bb', 'A', 'A',
];

const PAD = [[1, 1, 1], [2, 0.3, 1], [3, 0.1, 1]];
const BASS = [[1, 1, 1], [2, 0.5, 1], [3, 0.3, 1]];
const STAB = [[1, 1, 1], [2, 0.55, 1], [3, 0.4, 1], [4, 0.28, 1], [5, 0.2, 1]];
const LEAD = [[1, 1, 1], [3, 0.3, 1], [5, 0.15, 1]];
const ACCENT = [1, 0.5, 0.5, 1, 0.5, 0.5, 1, 0.5];   // 3 + 3 + 2: ritmo "cojo" y amenazante
const EIGHTHS = [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5];

// Melodía en frases de 4 compases (16 tiempos): [tiempo, nota MIDI, duración]
const PHRASES = {
  5: [[0, 74, 1.5], [1.5, 77, 0.5], [2, 81, 2], [4, 79, 1], [5, 77, 1], [6, 74, 2], [8, 74, 1.5], [9.5, 77, 0.5], [10, 82, 2], [12, 81, 1], [13, 79, 1], [14, 73, 2]],   // Dm Dm Bb A
  9: [[0, 79, 2], [2, 77, 1], [3, 74, 1], [4, 70, 2], [6, 74, 2], [8, 77, 2], [10, 81, 2], [12, 81, 2], [14, 77, 2]],                                                      // Gm Gm Dm Dm
  13: [[0, 82, 1], [1, 81, 1], [2, 77, 1], [3, 74, 1], [4, 84, 1], [5, 79, 1], [6, 76, 1], [7, 72, 1], [8, 81, 1], [9, 85, 1], [10, 88, 1], [11, 85, 1], [12, 81, 4]],       // Bb C A A (sube)
  17: [[0, 74, 1], [1, 77, 1], [2, 81, 2], [4, 82, 1.5], [5.5, 81, 0.5], [6, 77, 2], [8, 79, 1], [9, 82, 1], [10, 74, 2], [12, 73, 1], [13, 76, 1], [14, 81, 2]],            // Dm Bb Gm A
  21: [[0, 81, 2], [2, 77, 2], [4, 82, 2], [6, 77, 2], [8, 85, 2], [10, 81, 2], [12, 76, 4]],                                                                               // Dm Bb A A (cierre)
};

for (let bar = 0; bar < BARS; bar += 1) {
  const chord = CHORDS[PROGRESSION[bar]], b0 = bar * 4;

  // Pad oscuro y ancho.
  chord.pad.forEach(midi => {
    m.voice(b0, 4.2, midi, 0.03, { harmonics: PAD, attack: 0.5, release: 0.8, pan: -0.5, detune: 0.0018 });
    m.voice(b0, 4.2, midi, 0.03, { harmonics: PAD, attack: 0.5, release: 0.8, pan: 0.5, detune: -0.0018 });
  });

  // Patrón de bajo en corcheas con acentos 3+3+2 (más suave en los dos primeros compases).
  EIGHTHS.forEach((offset, index) => m.voice(b0 + offset, 0.4, chord.bass, 0.125 * ACCENT[index] * (bar < 2 ? 0.7 : 1), { harmonics: BASS, attack: 0.008, release: 0.08, tau: 0.25 }));

  // Golpes de orquesta: cada dos compases desde el 5 y, en el clímax, también en el "y" del 3.
  if (bar >= 4 && bar % 2 === 0) chord.stab.forEach((midi, index) => m.voice(b0, 0.6, midi, 0.034, { harmonics: STAB, attack: 0.006, release: 0.2, tau: 0.35, pan: (index - 1.5) * 0.25 }));
  if (bar >= 16) chord.stab.forEach((midi, index) => m.voice(b0 + 2.5, 0.4, midi, 0.026, { harmonics: STAB, attack: 0.006, release: 0.15, tau: 0.25, pan: (index - 1.5) * 0.25 }));

  // Percusión.
  if (bar >= 2) {
    m.kick(b0, 0.36, { to: 44, body: 0.14 });
    if (bar >= 12 && bar < 16) { m.kick(b0 + 1, 0.3, { to: 44, body: 0.14 }); m.kick(b0 + 2, 0.32, { to: 44, body: 0.14 }); m.kick(b0 + 3, 0.3, { to: 44, body: 0.14 }); }
    else m.kick(b0 + 2.5, 0.26, { to: 44, body: 0.14 });
  }
  if (bar >= 4) { m.tom(b0 + 1, 0.2, 85, -0.25, 0.5); m.tom(b0 + 3, 0.2, 85, 0.25, 0.5); }
  if (bar >= 8) {
    if (bar === 15) [0, 1, 2, 3].forEach(offset => { m.snare(b0 + offset, 0.1 + offset * 0.04); m.snare(b0 + offset + 0.5, 0.08 + offset * 0.04); });
    else m.snare(b0 + 2, 0.2);
    [0.5, 1.5, 2.5, 3.5].forEach((offset, index) => m.hat(b0 + offset, 0.04, index % 2 ? 0.3 : -0.3));
  }
  if (bar === 7 || bar === 23) [110, 95, 85, 75].forEach((freq, index) => m.tom(b0 + 3 + index * 0.25, 0.24, freq, -0.3 + index * 0.2, 0.4));
  if (bar === 0 || bar === 8 || bar === 16) m.crash(b0, 0.1);
}

// Melodía: timbre hueco (armónicos impares), doble copia desafinada.
Object.entries(PHRASES).forEach(([startBar, notes]) => {
  const b0 = (Number(startBar) - 1) * 4;
  notes.forEach(([offset, midi, length]) => [-1, 1].forEach(side => m.voice(b0 + offset, length, midi, 0.06, {
    harmonics: LEAD, attack: 0.02, release: 0.3, tau: length > 2 ? 3 : 0, pan: side * 0.18, detune: side * 0.0025,
  })));
});

console.log('OK:', m.render(OUTPUT).summary);
