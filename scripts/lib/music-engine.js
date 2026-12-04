'use strict';

// Motor de síntesis para las pistas de música de Math Attack (sin dependencias).
// Escribe notas con armónicos aditivos, percusión simple y reverberación, y exporta un WAV 16 bits estéreo
// pensado para repetirse sin cortes: todo lo que cruza el final se enrosca al principio (módulo `frames`).
// Es determinista: con los mismos datos produce exactamente el mismo archivo.

const fs = require('fs');
const path = require('path');

const midiToHz = midi => 440 * 2 ** ((midi - 69) / 12);

function createEngine(options) {
  const {
    bpm, bars, seed,
    sampleRate = 22050,
    targetRmsDb = -27,      // nivel medio objetivo (la pista del menú original está en -27 dBFS)
    reverbMix = 1.6,        // cuánto de la reverb se mezcla
    reverbFeedback = 0.84,
    reverbDamp = 0.32,
    sidechain = 0,          // 0 = sin "bombeo"; 0..1 = cuánto baja la música con cada bombo
    duckBeats = 0.6,        // duración del "bombeo" en tiempos
    drumLevel = 1,          // nivel de la percusión (solo con sidechain > 0)
  } = options;

  const beat = 60 / bpm;
  const barFrames = Math.round(sampleRate * beat * 4);
  const frames = barFrames * bars;

  const dryL = new Float32Array(frames), dryR = new Float32Array(frames);
  // Con sidechain, la percusión va a su propio canal (sin reverb ni "bombeo").
  const drumL = sidechain > 0 ? new Float32Array(frames) : dryL;
  const drumR = sidechain > 0 ? new Float32Array(frames) : dryR;
  const kickFrames = [];

  let state = seed >>> 0;
  const random = () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };

  // Una nota con armónicos [múltiplo, amplitud, factor de caída]. `tau` > 0 la hace decaer; 0 la sostiene.
  function voice(startBeat, lengthBeats, midi, amp, o = {}) {
    const harmonics = o.harmonics || [[1, 1, 1]];
    const attack = o.attack ?? 0.01, release = o.release ?? 0.12, tau = o.tau ?? 0, pan = o.pan ?? 0;
    const detune = o.detune ?? 0;
    const freq = midiToHz(midi) * (1 + detune);
    const startSec = startBeat * beat, lengthSec = lengthBeats * beat;
    const first = Math.round(startSec * sampleRate), count = Math.ceil((lengthSec + release) * sampleRate);
    const gainL = Math.sqrt((1 - pan) / 2), gainR = Math.sqrt((1 + pan) / 2);
    const usable = harmonics.filter(([mult]) => freq * mult < sampleRate * 0.45); // sin frecuencias que "doblen"
    for (let n = 0; n < count; n += 1) {
      const t = n / sampleRate;
      let env = Math.min(1, t / attack);
      if (t > lengthSec) env *= Math.max(0, 1 - (t - lengthSec) / release);
      if (env <= 0) continue;
      let sample = 0;
      for (const [mult, hAmp, decay] of usable) {
        const fall = tau > 0 ? Math.exp(-t / (tau * decay)) : 1;
        sample += Math.sin(2 * Math.PI * freq * mult * t) * hAmp * fall;
      }
      sample *= amp * env;
      const index = (first + n) % frames;
      dryL[index] += sample * gainL;
      dryR[index] += sample * gainR;
    }
  }

  // Bombo: seno que baja de tono. `from`/`to` permiten bombos más secos o más graves.
  function kick(startBeat, amp, o = {}) {
    const to = o.to ?? 46, sweep = o.sweep ?? 95, body = o.body ?? 0.11, ring = o.ring ?? 0.32;
    const first = Math.round(startBeat * beat * sampleRate), count = Math.round(ring * sampleRate);
    let phase = 0;
    for (let n = 0; n < count; n += 1) {
      const t = n / sampleRate;
      phase += 2 * Math.PI * (to + sweep * Math.exp(-t / 0.045)) / sampleRate;
      const sample = Math.sin(phase) * Math.exp(-t / body) * Math.min(1, t / 0.002) * amp;
      const index = (first + n) % frames;
      drumL[index] += sample; drumR[index] += sample;
    }
    if (sidechain > 0 && o.duck !== false) kickFrames.push(first);
  }

  // Ruido filtrado hacia agudos con caída rápida (shaker / hi-hat / platillo).
  function noiseHit(startBeat, amp, pan, decay, length, bright = 0.9) {
    const first = Math.round(startBeat * beat * sampleRate), count = Math.round(length * sampleRate);
    const gainL = Math.sqrt((1 - pan) / 2), gainR = Math.sqrt((1 + pan) / 2);
    let previous = 0;
    for (let n = 0; n < count; n += 1) {
      const t = n / sampleRate, noise = random() * 2 - 1;
      const high = noise - previous * bright; previous = noise;
      const sample = high * Math.exp(-t / decay) * Math.min(1, t / 0.002) * amp;
      const index = (first + n) % frames;
      drumL[index] += sample * gainL; drumR[index] += sample * gainR;
    }
  }
  const shaker = (startBeat, amp, pan) => noiseHit(startBeat, amp, pan, 0.018, 0.07);
  const hat = (startBeat, amp, pan = 0, open = false) => noiseHit(startBeat, amp, pan, open ? 0.12 : 0.02, open ? 0.35 : 0.06, 0.97);
  const crash = (startBeat, amp) => noiseHit(startBeat, amp, 0, 0.5, 1.6, 0.8);

  // Caja: ruido + cuerpo tonal corto.
  function snare(startBeat, amp) {
    noiseHit(startBeat, amp, 0, 0.07, 0.22, 0.6);
    const first = Math.round(startBeat * beat * sampleRate), count = Math.round(0.14 * sampleRate);
    for (let n = 0; n < count; n += 1) {
      const t = n / sampleRate;
      const sample = Math.sin(2 * Math.PI * (185 - 40 * t * 6) * t) * Math.exp(-t / 0.045) * Math.min(1, t / 0.002) * amp * 0.9;
      const index = (first + n) % frames;
      drumL[index] += sample; drumR[index] += sample;
    }
  }

  // Tom / tambor: seno que baja de tono desde `freq * 1.6` hasta `freq`.
  function tom(startBeat, amp, freq, pan = 0, ring = 0.34) {
    const first = Math.round(startBeat * beat * sampleRate), count = Math.round(ring * sampleRate);
    const gainL = Math.sqrt((1 - pan) / 2), gainR = Math.sqrt((1 + pan) / 2);
    let phase = 0;
    for (let n = 0; n < count; n += 1) {
      const t = n / sampleRate;
      phase += 2 * Math.PI * (freq + freq * 0.6 * Math.exp(-t / 0.05)) / sampleRate;
      const sample = Math.sin(phase) * Math.exp(-t / 0.13) * Math.min(1, t / 0.002) * amp;
      const index = (first + n) % frames;
      drumL[index] += sample * gainL; drumR[index] += sample * gainR;
    }
  }

  // ── Reverberación estilo Freeverb, procesada dos veces seguidas para que la cola se enrosque ──
  function reverb(input, spread) {
    const combs = [558, 594, 638, 678, 711, 745, 778, 808].map(size => ({ buffer: new Float32Array(size + spread), index: 0, store: 0 }));
    const allpasses = [112, 278, 220, 170].map(size => ({ buffer: new Float32Array(size + spread), index: 0 }));
    const output = new Float32Array(input.length);
    for (let i = 0; i < input.length; i += 1) {
      const x = input[i] * 0.03;
      let sum = 0;
      for (const comb of combs) {
        const delayed = comb.buffer[comb.index];
        comb.store = delayed * (1 - reverbDamp) + comb.store * reverbDamp;
        comb.buffer[comb.index] = x + comb.store * reverbFeedback;
        comb.index = (comb.index + 1) % comb.buffer.length;
        sum += delayed;
      }
      for (const ap of allpasses) {
        const delayed = ap.buffer[ap.index];
        const out = -sum + delayed;
        ap.buffer[ap.index] = sum + delayed * 0.5;
        ap.index = (ap.index + 1) % ap.buffer.length;
        sum = out;
      }
      output[i] = sum;
    }
    return output;
  }
  function circularReverb(dry, spread) {
    const doubled = new Float32Array(frames * 2);
    doubled.set(dry, 0); doubled.set(dry, frames);
    return reverb(doubled, spread).subarray(frames);   // la segunda vuelta ya incluye la cola de la primera
  }

  // Mezcla, masteriza y escribe el WAV. Devuelve cifras para comprobar el resultado.
  function render(outputFile) {
    if (sidechain > 0) {
      // La música baja un momento con cada bombo ("bombeo"); la reverb parte de la música ya bajada.
      const release = Math.round(duckBeats * beat * sampleRate), duck = new Float32Array(frames).fill(1);
      for (const start of kickFrames) {
        for (let n = 0; n < release; n += 1) {
          const index = (start + n) % frames, gain = 1 - sidechain * Math.exp(-n / (release * 0.35));
          if (gain < duck[index]) duck[index] = gain;
        }
      }
      for (let i = 0; i < frames; i += 1) { dryL[i] *= duck[i]; dryR[i] *= duck[i]; }
    }
    const wetL = circularReverb(dryL, 0), wetR = circularReverb(dryR, 11);
    const left = new Float32Array(frames), right = new Float32Array(frames);
    for (let i = 0; i < frames; i += 1) {
      left[i] = dryL[i] + wetL[i] * reverbMix; right[i] = dryR[i] + wetR[i] * reverbMix;
      if (sidechain > 0) { left[i] += drumL[i] * drumLevel; right[i] += drumR[i] * drumLevel; }
    }
    let energy = 0;
    for (let i = 0; i < frames; i += 1) energy += left[i] ** 2 + right[i] ** 2;
    const gain = 10 ** (targetRmsDb / 20) / Math.sqrt(energy / (frames * 2));
    let peak = 0;
    for (let i = 0; i < frames; i += 1) {
      left[i] = Math.tanh(left[i] * gain * 1.2) / 1.2;   // limitador suave: sin recortes duros
      right[i] = Math.tanh(right[i] * gain * 1.2) / 1.2;
      peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
    }
    const dataBytes = frames * 4, wav = Buffer.alloc(44 + dataBytes);
    wav.write('RIFF', 0); wav.writeUInt32LE(36 + dataBytes, 4); wav.write('WAVE', 8); wav.write('fmt ', 12);
    wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(2, 22); wav.writeUInt32LE(sampleRate, 24);
    wav.writeUInt32LE(sampleRate * 4, 28); wav.writeUInt16LE(4, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(dataBytes, 40);
    for (let i = 0; i < frames; i += 1) {
      wav.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(left[i] * 32767))), 44 + i * 4);
      wav.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(right[i] * 32767))), 46 + i * 4);
    }
    fs.mkdirSync(path.dirname(outputFile), { recursive: true });
    fs.writeFileSync(outputFile, wav);
    const summary = `${path.relative(process.cwd(), outputFile)} · ${(frames / sampleRate).toFixed(1)} s · ${(wav.length / 1048576).toFixed(2)} MB · pico ${(20 * Math.log10(peak)).toFixed(1)} dBFS`;
    return { seconds: frames / sampleRate, bytes: wav.length, peakDb: 20 * Math.log10(peak), summary };
  }

  return { beat, bars, barFrames, frames, sampleRate, voice, kick, shaker, hat, crash, snare, tom, render };
}

module.exports = { createEngine, midiToHz };
