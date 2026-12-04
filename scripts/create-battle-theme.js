'use strict';

// Genera assets/math-attack-battle-theme.wav: música de batalla para la pestaña Multijugador
// (53 s, 144 BPM, La menor, enérgica). Determinista y pensada para repetirse sin cortes.
//
//   Uso:  node scripts/create-battle-theme.js      (o `npm run music:build` para las tres pistas)
//
// Estructura (32 compases de 4 tiempos):
//   Compases  1-8   A  intro: bajo, pad y arpegio; el bombo entra en el 3 y la caja en el 5.
//   Compases  9-16  B  a todo ritmo: bombo en cada tiempo, hi-hat en semicorcheas, arpegio rápido y gancho.
//   Compases 17-24  C  pausa tensa: ritmo mínimo, notas largas y redoble de caja al final.
//   Compases 25-32  D  final a todo ritmo; termina en Mi (dominante) para volver a La menor.

const path = require('path');
const { createEngine } = require('./lib/music-engine');

const BARS = 32;
const m = createEngine({ bpm: 144, bars: BARS, seed: 20251120, targetRmsDb: -25, sidechain: 0.55, duckBeats: 0.55, drumLevel: 0.9, reverbMix: 1.1, reverbFeedback: 0.8 });
const OUTPUT = path.join(__dirname, '..', 'assets', 'math-attack-battle-theme.wav');

const CHORDS = {
  Am: { pad: [57, 60, 64], bass: 45, arp: [69, 72, 76, 81] },
  F: { pad: [57, 60, 65], bass: 41, arp: [65, 69, 72, 77] },
  C: { pad: [55, 60, 64], bass: 48, arp: [67, 72, 76, 79] },
  G: { pad: [55, 59, 62], bass: 43, arp: [67, 71, 74, 79] },
  Em: { pad: [55, 59, 64], bass: 40, arp: [67, 71, 76, 79] },
  E: { pad: [56, 59, 64], bass: 40, arp: [68, 71, 76, 80] },
  Dm: { pad: [57, 62, 65], bass: 50, arp: [69, 74, 77, 81] },
};
const PROGRESSION = [
  'Am', 'F', 'C', 'G', 'Am', 'F', 'C', 'G',    // A
  'Am', 'F', 'C', 'G', 'Am', 'F', 'G', 'E',    // B
  'Dm', 'F', 'Am', 'E', 'Dm', 'F', 'G', 'E',   // C
  'Am', 'F', 'C', 'G', 'Am', 'F', 'E', 'E',    // D
];

const SAW = [[1, 1, 1], [2, 0.5, 1], [3, 0.33, 1], [4, 0.25, 1], [5, 0.2, 1], [6, 0.16, 1]];
const SAW_SOFT = [[1, 1, 1], [2, 0.35, 1], [3, 0.18, 1], [4, 0.1, 1]];
const SQUARE = [[1, 1, 1], [3, 0.33, 1], [5, 0.2, 1], [7, 0.14, 1]];
const BASS = [[1, 1, 1], [2, 0.6, 1], [3, 0.35, 1], [4, 0.2, 1]];

// Gancho principal: [tiempo dentro de la frase de 2 compases, nota MIDI, duración en tiempos]
const HOOK = {
  P1: [[0, 81, 1], [1, 79, 0.5], [1.5, 76, 0.5], [2, 81, 1], [3, 84, 1], [4, 77, 1], [5, 81, 0.5], [5.5, 84, 0.5], [6, 81, 1], [7, 77, 1]],      // Am | F
  P2: [[0, 79, 1], [1, 84, 0.5], [1.5, 79, 0.5], [2, 76, 1], [3, 79, 1], [4, 79, 1], [5, 74, 0.5], [5.5, 79, 0.5], [6, 83, 1], [7, 79, 1]],      // C | G
  P3: [[0, 84, 1], [1, 81, 0.5], [1.5, 79, 0.5], [2, 76, 1], [3, 81, 1], [4, 77, 1], [5, 81, 0.5], [5.5, 77, 0.5], [6, 72, 1], [7, 77, 1]],      // Am | F (más agudo)
  P4: [[0, 79, 1], [1, 83, 1], [2, 86, 1], [3, 83, 1], [4, 80, 1], [5, 83, 1], [6, 76, 1], [7, 80, 1]],                                          // G | E
  P6: [[0, 80, 1], [1, 83, 1], [2, 76, 1], [3, 80, 1], [4, 83, 1], [5, 80, 0.5], [5.5, 76, 0.5], [6, 80, 2]],                                     // E | E (cierre)
};
const HOOK_AT = { 5: 'P1', 7: 'P2', 9: 'P1', 11: 'P2', 13: 'P3', 15: 'P4', 25: 'P1', 27: 'P2', 29: 'P3', 31: 'P6' }; // compás (1 = primero) -> frase
const LONG_NOTES = { 17: [[0, 81, 4], [4, 84, 4]], 19: [[0, 81, 4], [4, 80, 4]], 21: [[0, 77, 4], [4, 81, 4]], 23: [[0, 74, 4], [4, 80, 4]] }; // pausa tensa

const EIGHTHS = [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5];
const ARP_8 = [0, 1, 2, 3, 2, 1, 2, 3];
const ARP_16 = [0, 1, 2, 3, 2, 1, 2, 3, 0, 1, 2, 3, 3, 2, 1, 2];

for (let bar = 0; bar < BARS; bar += 1) {
  const chord = CHORDS[PROGRESSION[bar]], b0 = bar * 4, section = Math.floor(bar / 8), local = bar % 8;
  const drive = section === 1 || section === 3;

  // Pad ancho (dos copias desafinadas) y, a todo ritmo, golpes de acorde sincopados.
  chord.pad.forEach(midi => {
    m.voice(b0, 4.1, midi, section === 2 ? 0.04 : 0.028, { harmonics: SAW_SOFT, attack: 0.25, release: 0.4, pan: -0.4, detune: 0.002 });
    m.voice(b0, 4.1, midi, section === 2 ? 0.04 : 0.028, { harmonics: SAW_SOFT, attack: 0.25, release: 0.4, pan: 0.4, detune: -0.002 });
  });
  if (drive) [1.5, 3.5].forEach(offset => chord.pad.forEach(midi => m.voice(b0 + offset, 0.35, midi + 12, 0.032, { harmonics: SAW, attack: 0.006, release: 0.08, tau: 0.18 })));

  // Bajo: negras en la intro, corcheas insistentes después; en la pausa, medio tiempo.
  if (bar < 2) [0, 1, 2, 3].forEach(offset => m.voice(b0 + offset, 0.8, chord.bass, 0.12, { harmonics: BASS, attack: 0.01, release: 0.1, tau: 0.3 }));
  else if (section === 2) [0, 2.5].forEach(offset => m.voice(b0 + offset, 1.2, chord.bass, 0.13, { harmonics: BASS, attack: 0.01, release: 0.12, tau: 0.4 }));
  else EIGHTHS.forEach((offset, index) => {
    const octave = drive && index === 7 ? 12 : 0;
    m.voice(b0 + offset, 0.42, chord.bass + octave, index % 2 === 0 ? 0.13 : 0.1, { harmonics: BASS, attack: 0.008, release: 0.07, tau: 0.22 });
  });

  // Arpegio: corcheas suaves en la intro, semicorcheas a todo ritmo, corcheas muy suaves en la pausa.
  if (bar >= 4) {
    const sixteenth = drive, pattern = sixteenth ? ARP_16 : ARP_8, every = sixteenth ? 0.25 : 0.5;
    const gain = section === 0 ? 0.026 : section === 1 ? 0.036 : section === 2 ? 0.02 : 0.04;
    for (let step = 0; step < pattern.length; step += 1) {
      m.voice(b0 + step * every, 0.3, chord.arp[pattern[step]], gain, { harmonics: SAW_SOFT, attack: 0.004, release: 0.07, tau: 0.12, pan: step % 2 ? 0.35 : -0.35 });
    }
  }

  // Percusión.
  if (bar >= 2) {
    if (section === 2) { m.kick(b0, 0.32); m.kick(b0 + 2, 0.26); }
    else [0, 1, 2, 3].forEach(offset => m.kick(b0 + offset, offset === 0 ? 0.38 : 0.32));
  }
  if (bar >= 4) {
    if (section === 2) {
      if (local === 6) [0, 1, 2, 3].forEach(offset => m.snare(b0 + offset, 0.1 + offset * 0.03));
      else if (local === 7) for (let step = 0; step < 16; step += 1) m.snare(b0 + step * 0.25, 0.08 + step * 0.012);
      else m.snare(b0 + 2, 0.12);
    } else {
      m.snare(b0 + 1, 0.2); m.snare(b0 + 3, 0.2);
    }
    if (section === 0) EIGHTHS.forEach((offset, index) => m.hat(b0 + offset, index % 2 ? 0.05 : 0.03, index % 2 ? 0.25 : -0.25));
    if (drive) for (let step = 0; step < 16; step += 1) m.hat(b0 + step * 0.25, step % 4 === 2 ? 0.075 : step % 2 === 0 ? 0.035 : 0.05, step % 2 ? 0.3 : -0.3, step % 4 === 2 && step % 8 === 6);
  }
  if (local === 7 && section !== 2) [220, 190, 160, 130].forEach((freq, index) => m.tom(b0 + 3 + index * 0.25, 0.2, freq, -0.3 + index * 0.2));
  if (bar === 0 || bar === 8 || bar === 16 || bar === 24) m.crash(b0, 0.12);
}

// Melodía (gancho) con timbre cuadrado; doble copia desafinada para darle cuerpo.
const addPhrase = (startBar, notes, gain) => {
  const b0 = (startBar - 1) * 4;
  notes.forEach(([offset, midi, length]) => {
    m.voice(b0 + offset, length, midi, gain, { harmonics: SQUARE, attack: 0.008, release: 0.1, tau: length > 3 ? 0 : 0.7, pan: -0.15, detune: 0.003 });
    m.voice(b0 + offset, length, midi, gain, { harmonics: SQUARE, attack: 0.008, release: 0.1, tau: length > 3 ? 0 : 0.7, pan: 0.15, detune: -0.003 });
  });
};
Object.entries(HOOK_AT).forEach(([startBar, name]) => addPhrase(Number(startBar), HOOK[name], Number(startBar) < 9 ? 0.05 : 0.07));
Object.entries(LONG_NOTES).forEach(([startBar, notes]) => addPhrase(Number(startBar), notes, 0.05));

console.log('OK:', m.render(OUTPUT).summary);
