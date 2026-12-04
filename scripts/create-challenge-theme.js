'use strict';

// Genera assets/math-attack-challenge-theme.wav: música de reto para Cálculo Mental, Operaciones y Problemas
// (61 s, 126 BPM, Sol mayor / Mi menor, activa y optimista, para concentrarse). Determinista y sin cortes al repetirse.
//
//   Uso:  node scripts/create-challenge-theme.js      (o `npm run music:build` para todas las pistas)
//
// Estructura (32 compases de 4 tiempos):
//   Compases  1-8   A  bajo saltarín y arpegio; el bombo entra en el 3, la caja en el 5, el gancho en el 5.
//   Compases  9-16  B  hi-hat en semicorcheas y arpegio rápido; gancho más agudo.
//   Compases 17-24  C  vuelve el tema principal con todo el ritmo.
//   Compases 25-32  D  cierre con subida de tensión; termina en Re (dominante) para volver a Mi menor.

const path = require('path');
const { createEngine } = require('./lib/music-engine');

const BARS = 32;
const m = createEngine({ bpm: 126, bars: BARS, seed: 20251122, targetRmsDb: -26, sidechain: 0.3, duckBeats: 0.5, drumLevel: 0.85, reverbMix: 1.3, reverbFeedback: 0.8 });
const OUTPUT = path.join(__dirname, '..', 'assets', 'math-attack-challenge-theme.wav');

const CHORDS = {
  Em: { pad: [55, 59, 64], bass: 40, arp: [64, 67, 71, 76] },
  C: { pad: [55, 60, 64], bass: 48, arp: [67, 72, 76, 79] },
  G: { pad: [55, 59, 62], bass: 43, arp: [67, 71, 74, 79] },
  D: { pad: [57, 62, 66], bass: 50, arp: [66, 69, 74, 78] },
  Am: { pad: [57, 60, 64], bass: 45, arp: [69, 72, 76, 81] },
  Bm: { pad: [59, 62, 66], bass: 47, arp: [66, 71, 74, 78] },
};
const PROGRESSION = [
  'Em', 'C', 'G', 'D', 'Em', 'C', 'G', 'D',    // A
  'C', 'G', 'D', 'Em', 'C', 'G', 'Am', 'D',    // B
  'Em', 'C', 'G', 'D', 'Em', 'C', 'G', 'D',    // C
  'C', 'D', 'Em', 'Bm', 'C', 'G', 'D', 'D',    // D
];

const SAW_SOFT = [[1, 1, 1], [2, 0.35, 1], [3, 0.18, 1], [4, 0.1, 1]];
const BASS = [[1, 1, 1], [2, 0.55, 1], [3, 0.3, 1]];
const MARIMBA = [[1, 1, 1], [2, 0.2, 0.7], [3, 0.06, 0.6], [4.01, 0.2, 0.18]];
const PLUCK = [[1, 1, 1], [2, 0.3, 0.8], [4, 0.08, 0.5]];

// Frases de 2 compases: [tiempo, nota MIDI, duración]. Cada nombre indica los acordes que acompaña.
const PHRASES = {
  EmC: [[0, 83, 1], [1, 79, 0.5], [1.5, 76, 0.5], [2, 79, 1], [3, 83, 1], [4, 84, 1], [5, 79, 0.5], [5.5, 76, 0.5], [6, 72, 1], [7, 76, 1]],
  GD: [[0, 79, 1], [1, 83, 0.5], [1.5, 86, 0.5], [2, 83, 1], [3, 79, 1], [4, 81, 1], [5, 78, 0.5], [5.5, 74, 0.5], [6, 78, 1], [7, 81, 1]],
  CG: [[0, 88, 1], [1, 84, 0.5], [1.5, 79, 0.5], [2, 84, 2], [4, 86, 1], [5, 83, 0.5], [5.5, 79, 0.5], [6, 83, 2]],
  DEm: [[0, 81, 1], [1, 78, 0.5], [1.5, 81, 0.5], [2, 86, 2], [4, 83, 1], [5, 79, 0.5], [5.5, 76, 0.5], [6, 79, 2]],
  AmD: [[0, 81, 1], [1, 84, 0.5], [1.5, 88, 0.5], [2, 84, 1], [3, 81, 1], [4, 78, 1], [5, 81, 0.5], [5.5, 86, 0.5], [6, 81, 2]],
  CD: [[0, 79, 1], [1, 84, 1], [2, 88, 2], [4, 86, 1], [5, 81, 1], [6, 78, 2]],
  EmBm: [[0, 83, 1], [1, 79, 0.5], [1.5, 83, 0.5], [2, 86, 2], [4, 83, 1], [5, 78, 1], [6, 74, 2]],
  CG2: [[0, 88, 1], [1, 84, 1], [2, 79, 2], [4, 86, 1], [5, 83, 1], [6, 79, 2]],
  DD: [[0, 81, 1], [1, 78, 1], [2, 74, 2], [4, 78, 2], [6, 81, 2]],
};
const PHRASE_AT = {
  5: 'EmC', 7: 'GD',                                                    // A
  9: 'CG', 11: 'DEm', 13: 'CG', 15: 'AmD',                             // B
  17: 'EmC', 19: 'GD', 21: 'EmC', 23: 'GD',                            // C
  25: 'CD', 27: 'EmBm', 29: 'CG2', 31: 'DD',                           // D
};

const EIGHTHS = [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5];
const ARP_8 = [0, 1, 2, 3, 2, 1, 2, 3];
const ARP_16 = [0, 1, 2, 3, 2, 1, 2, 3, 0, 1, 2, 3, 3, 2, 1, 2];

for (let bar = 0; bar < BARS; bar += 1) {
  const chord = CHORDS[PROGRESSION[bar]], b0 = bar * 4, section = Math.floor(bar / 8), local = bar % 8;
  const fast = section === 1 || section === 3;

  // Pad suave y ancho.
  chord.pad.forEach(midi => {
    m.voice(b0, 4.1, midi, 0.026, { harmonics: SAW_SOFT, attack: 0.2, release: 0.4, pan: -0.4, detune: 0.002 });
    m.voice(b0, 4.1, midi, 0.026, { harmonics: SAW_SOFT, attack: 0.2, release: 0.4, pan: 0.4, detune: -0.002 });
  });

  // Acordes cortos en los contratiempos (le dan el "salto" rítmico).
  if (bar >= 2) [0.5, 1.5, 2.5, 3.5].forEach(offset => chord.pad.forEach(midi => m.voice(b0 + offset, 0.22, midi + 12, 0.018, { harmonics: SAW_SOFT, attack: 0.004, release: 0.06, tau: 0.1, pan: 0.15 })));

  // Bajo saltarín: raíz y octava en corcheas.
  EIGHTHS.forEach((offset, index) => m.voice(b0 + offset, 0.4, chord.bass + (index % 2 ? 12 : 0), index % 2 ? 0.08 : 0.12, { harmonics: BASS, attack: 0.008, release: 0.07, tau: 0.22 }));

  // Arpegio claro: corcheas en A y C, semicorcheas en B y D.
  const pattern = fast ? ARP_16 : ARP_8, every = fast ? 0.25 : 0.5;
  const arpGain = section === 0 ? (bar < 4 ? 0.03 : 0.034) : fast ? 0.04 : 0.036;
  for (let step = 0; step < pattern.length; step += 1) {
    m.voice(b0 + step * every, 0.32, chord.arp[pattern[step]], arpGain, { harmonics: PLUCK, attack: 0.004, release: 0.08, tau: 0.14, pan: step % 2 ? 0.3 : -0.3 });
  }

  // Percusión: bombo desde el compás 3, caja en 2 y 4 desde el 5, hi-hat; redoble al final de cada bloque de 8.
  if (bar >= 2) { m.kick(b0, 0.34); m.kick(b0 + 2, 0.28); if (fast) m.kick(b0 + 3.5, 0.16); }
  if (bar >= 4) {
    m.snare(b0 + 1, 0.16); m.snare(b0 + 3, 0.16);
    if (fast) for (let step = 0; step < 16; step += 1) m.hat(b0 + step * 0.25, step % 4 === 2 ? 0.07 : step % 2 === 0 ? 0.03 : 0.045, step % 2 ? 0.3 : -0.3);
    else EIGHTHS.forEach((offset, index) => m.hat(b0 + offset, index % 2 ? 0.055 : 0.03, index % 2 ? 0.25 : -0.25));
  }
  if (local === 7) for (let step = 0; step < 4; step += 1) m.snare(b0 + 3 + step * 0.25, 0.1 + step * 0.04);
  if (bar === 0 || bar === 8 || bar === 16 || bar === 24) m.crash(b0, 0.09);
}

// Melodía tipo marimba con una copia más aguda (campana) para dar brillo.
Object.entries(PHRASE_AT).forEach(([startBar, name]) => {
  const b0 = (Number(startBar) - 1) * 4, gain = Number(startBar) < 9 ? 0.075 : 0.095;
  PHRASES[name].forEach(([offset, midi, length]) => {
    m.voice(b0 + offset, length, midi, gain, { harmonics: MARIMBA, attack: 0.006, release: 0.25, tau: 0.4 + length * 0.1, pan: ((midi % 5) - 2) * 0.08 });
    if (Number(startBar) >= 9 && midi + 12 <= 100) m.voice(b0 + offset, Math.min(length, 0.5), midi + 12, gain * 0.2, { harmonics: [[1, 1, 1], [2.76, 0.3, 0.3]], attack: 0.003, release: 0.12, tau: 0.25, pan: 0.2 });
  });
});

console.log('OK:', m.render(OUTPUT).summary);
