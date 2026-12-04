'use strict';

// Genera assets/math-attack-menu-theme.wav: la música del menú (64 s, 90 BPM, Do mayor, tranquila).
// Es determinista (misma salida cada vez) y está pensada para repetirse sin cortes.
//
//   Uso:  node scripts/create-menu-theme.js        (o `npm run music:build` para las tres pistas)
//
// Estructura (24 compases de 4 tiempos):
//   Compases  1-8   A  pad + bajo + arpegio suave; la melodía entra en el compás 3, bombo suave desde el 5.
//   Compases  9-16  B  arpegio completo, melodía más aguda, se suma el shaker.
//   Compases 17-24  C  progresión con Fa-Sol-Mi menor-La menor y cierre en Sol para volver a Do.

const path = require('path');
const { createEngine } = require('./lib/music-engine');

const BARS = 24;
const m = createEngine({ bpm: 90, bars: BARS, seed: 20251119, targetRmsDb: -27 });
const OUTPUT = path.join(__dirname, '..', 'assets', 'math-attack-menu-theme.wav');

// ── Armonía ────────────────────────────────────────────────────────────────
// Voicings cercanos (pocos saltos) para que el pad "respire" y no brinque entre acordes.
const CHORDS = {
  C: { pad: [55, 60, 64], bass: 48, arp: [67, 72, 76, 79] },
  G: { pad: [55, 59, 62], bass: 43, arp: [67, 71, 74, 79] },
  Am: { pad: [57, 60, 64], bass: 45, arp: [69, 72, 76, 81] },
  F: { pad: [57, 60, 65], bass: 41, arp: [69, 72, 77, 81] },
  Em: { pad: [55, 59, 64], bass: 40, arp: [67, 71, 76, 79] },
};
const PROGRESSION = [
  'C', 'G', 'Am', 'F', 'C', 'G', 'Am', 'F',   // A
  'Am', 'F', 'C', 'G', 'Am', 'F', 'C', 'G',   // B
  'F', 'G', 'Em', 'Am', 'F', 'G', 'F', 'G',   // C (termina en Sol: resuelve a Do al volver a empezar)
];

// ── Melodía: [tiempo dentro de la frase de 2 compases, nota MIDI, duración en tiempos] ──
const MELODY = {
  3: [[0, 76, 1.5], [1.5, 74, 0.5], [2, 72, 2], [4, 69, 1.5], [5.5, 72, 0.5], [6, 74, 2]],
  5: [[0, 76, 1], [1, 79, 1], [2, 76, 1.5], [3.5, 74, 0.5], [4, 74, 1], [5, 71, 1], [6, 67, 2]],
  7: [[0, 69, 1], [1, 72, 1], [2, 76, 2], [4, 77, 1.5], [5.5, 76, 0.5], [6, 72, 2]],
  9: [[0, 81, 1.5], [1.5, 79, 0.5], [2, 76, 2], [4, 77, 1.5], [5.5, 76, 0.5], [6, 72, 2]],
  11: [[0, 79, 1], [1, 76, 1], [2, 72, 1], [3, 76, 1], [4, 74, 1.5], [5.5, 71, 0.5], [6, 74, 2]],
  13: [[0, 76, 1], [1, 81, 1], [2, 84, 2], [4, 81, 1.5], [5.5, 77, 0.5], [6, 76, 2]],
  15: [[0, 79, 1.5], [1.5, 76, 0.5], [2, 74, 2], [4, 71, 1], [5, 74, 1], [6, 79, 2]],
  17: [[0, 72, 1], [1, 77, 1], [2, 81, 2], [4, 79, 1.5], [5.5, 77, 0.5], [6, 74, 2]],
  19: [[0, 71, 1], [1, 76, 1], [2, 79, 2], [4, 81, 1.5], [5.5, 79, 0.5], [6, 76, 2]],
  21: [[0, 77, 1.5], [1.5, 76, 0.5], [2, 72, 2], [4, 74, 1], [5, 71, 1], [6, 74, 2]],
  23: [[0, 72, 1], [1, 74, 1], [2, 77, 2], [4, 76, 1], [5, 74, 1], [6, 74, 2]],
};

const PAD_HARMONICS = [[1, 1, 1], [2, 0.34, 1], [3, 0.14, 1], [4, 0.07, 1]];
const BASS_HARMONICS = [[1, 1, 1], [2, 0.55, 1], [3, 0.22, 1]];
const PLUCK_HARMONICS = [[1, 1, 1], [2, 0.28, 0.8], [4, 0.08, 0.5]];
const MARIMBA_HARMONICS = [[1, 1, 1], [2, 0.16, 0.7], [3, 0.05, 0.6], [4.01, 0.18, 0.18]];

for (let bar = 0; bar < BARS; bar += 1) {
  const chord = CHORDS[PROGRESSION[bar]], beat0 = bar * 4, section = bar < 8 ? 'A' : bar < 16 ? 'B' : 'C';

  // Pad: dos copias ligeramente desafinadas (izquierda/derecha) para dar amplitud; se solapa con el compás siguiente.
  chord.pad.forEach(midi => {
    m.voice(beat0, 4.9, midi, 0.034, { harmonics: PAD_HARMONICS, attack: 0.9, release: 1.1, pan: -0.45, detune: 0.0012 });
    m.voice(beat0, 4.9, midi, 0.034, { harmonics: PAD_HARMONICS, attack: 0.9, release: 1.1, pan: 0.45, detune: -0.0012 });
  });

  // Bajo en los tiempos 1 y 3; en B y C se añade un empuje en el "y" del 4.
  [0, 2].forEach(offset => m.voice(beat0 + offset, 1.5, chord.bass, 0.115, { harmonics: BASS_HARMONICS, attack: 0.02, release: 0.14, tau: 0.55 }));
  if (section !== 'A') m.voice(beat0 + 3.5, 0.5, chord.bass + 12, 0.07, { harmonics: BASS_HARMONICS, attack: 0.01, release: 0.1, tau: 0.3 });

  // Arpegio tipo kalimba: negras en los primeros 4 compases, corcheas después.
  const pattern = [0, 1, 2, 3, 2, 1, 2, 3];
  const stepEvery = bar < 4 ? 1 : 0.5, arpGain = bar < 4 ? 0.036 : bar < 8 ? 0.043 : 0.05;
  for (let step = 0, position = 0; position < 4; step += 1, position += stepEvery) {
    const midi = chord.arp[pattern[step % pattern.length]];
    m.voice(beat0 + position, 0.7, midi, arpGain, { harmonics: PLUCK_HARMONICS, attack: 0.004, release: 0.12, tau: 0.2, pan: step % 2 ? 0.32 : -0.32 });
  }

  // Percusión suave: bombo desde el compás 5, shaker en los contratiempos desde el 9.
  if (bar >= 4) { m.kick(beat0, 0.2); m.kick(beat0 + 2, 0.15); }
  if (bar >= 8) for (let eighth = 0; eighth < 4; eighth += 1) m.shaker(beat0 + eighth + 0.5, 0.02, eighth % 2 ? 0.35 : -0.35);
}

// Melodía tipo marimba (frases de 2 compases; las notas están dadas respecto al compás de inicio).
Object.entries(MELODY).forEach(([barNumber, notes]) => {
  const beat0 = (Number(barNumber) - 1) * 4, bright = Number(barNumber) >= 9;
  notes.forEach(([offset, midi, length]) => m.voice(beat0 + offset, length, midi, bright ? 0.1 : 0.088, {
    harmonics: MARIMBA_HARMONICS, attack: 0.006, release: 0.28, tau: 0.45 + length * 0.12, pan: ((midi % 5) - 2) * 0.08,
  }));
});

console.log('OK:', m.render(OUTPUT).summary);
