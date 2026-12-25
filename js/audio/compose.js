// Die Hausmusik: acht Takte, eigens für diese Seite geschrieben und im Browser erzeugt.
// Es wird keine fremde Aufnahme abgespielt, deshalb fallen auch keine Lizenzen an.

export const TEMPO = 76;
const BEAT = 60 / TEMPO;
const BAR = BEAT * 4;
export const BARS = 8;
export const LENGTH = BAR * BARS;

// Dm9  G13  Cmaj9  A7b13 | Fmaj9  Em7  Dm9  G7sus
const CHORDS = [
  { bass: 38, keys: [53, 57, 60, 64] },
  { bass: 43, keys: [53, 57, 59, 64] },
  { bass: 36, keys: [52, 55, 59, 62] },
  { bass: 45, keys: [49, 55, 58, 65] },
  { bass: 41, keys: [52, 55, 57, 60] },
  { bass: 40, keys: [50, 55, 59, 62] },
  { bass: 38, keys: [53, 57, 60, 64] },
  { bass: 43, keys: [53, 57, 60, 62] }
];

// Takt, Schlag, Ton, Länge
const MELODY = [
  [0, 1.5, 76, 0.7], [0, 2.5, 74, 0.6], [0, 3, 72, 1],
  [1, 0.5, 69, 1.4], [1, 2.5, 71, 0.6], [1, 3.5, 74, 0.5],
  [2, 0, 76, 1.6], [2, 2.5, 79, 0.6], [2, 3, 74, 1],
  [3, 1, 73, 0.8], [3, 2, 77, 1.4],
  [4, 0.5, 76, 0.8], [4, 1.5, 72, 1.4], [4, 3.5, 69, 0.6],
  [5, 0, 71, 1.3], [5, 2, 74, 0.6], [5, 2.5, 79, 1.2],
  [6, 1.5, 77, 0.6], [6, 2, 76, 0.6], [6, 2.5, 74, 0.6], [6, 3, 72, 0.9],
  [7, 0.5, 69, 1.8], [7, 3, 67, 0.8]
];

const frequency = (note) => 440 * 2 ** ((note - 69) / 12);

function noiseBuffer(context, seconds, seed = 1) {
  const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * seconds), context.sampleRate);
  const data = buffer.getChannelData(0);
  let state = seed * 7919;
  for (let i = 0; i < data.length; i += 1) {
    state = (state * 16807) % 2147483647;
    data[i] = (state / 2147483647) * 2 - 1;
  }
  return buffer;
}

// Swing: jede zweite Achtel kommt etwas später
const swing = (beat) => {
  const half = beat * 2;
  return Math.abs(half - Math.round(half)) < 0.01 && Math.round(half) % 2 === 1 ? beat + 0.075 : beat;
};
const at = (bar, beat) => bar * BAR + swing(beat) * BEAT;

function electricPiano(context, out, time, note, length, velocity, pan) {
  const pitch = frequency(note);
  const gain = context.createGain();
  const panner = context.createStereoPanner();
  panner.pan.value = pan;
  gain.gain.setValueAtTime(0, time);
  gain.gain.linearRampToValueAtTime(velocity, time + 0.008);
  gain.gain.exponentialRampToValueAtTime(velocity * 0.42, time + 0.5);
  gain.gain.exponentialRampToValueAtTime(velocity * 0.18, time + length);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + length + 0.35);
  const carrier = context.createOscillator();
  carrier.frequency.value = pitch;
  const modulator = context.createOscillator();
  modulator.frequency.value = pitch * 2;
  const depth = context.createGain();
  depth.gain.setValueAtTime(pitch * 1.1 * velocity * 5, time);
  depth.gain.exponentialRampToValueAtTime(pitch * 0.08, time + 0.7);
  const tine = context.createOscillator();
  tine.frequency.value = pitch * 7.02;
  const tineGain = context.createGain();
  tineGain.gain.setValueAtTime(velocity * 0.12, time);
  tineGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.22);
  modulator.connect(depth).connect(carrier.frequency);
  carrier.connect(gain);
  tine.connect(tineGain).connect(gain);
  gain.connect(panner).connect(out);
  for (const oscillator of [carrier, modulator, tine]) {
    oscillator.start(time);
    oscillator.stop(time + length + 0.4);
  }
}

function vibraphone(context, out, time, note, length, velocity) {
  const pitch = frequency(note);
  const gain = context.createGain();
  gain.gain.setValueAtTime(0, time);
  gain.gain.linearRampToValueAtTime(velocity, time + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + length + 1.5);
  const tremolo = context.createGain();
  tremolo.gain.value = 0.78;
  const wobble = context.createOscillator();
  wobble.frequency.value = 5.1;
  const wobbleDepth = context.createGain();
  wobbleDepth.gain.value = 0.2;
  wobble.connect(wobbleDepth).connect(tremolo.gain);
  const parts = [[1, 1], [4, 0.16], [10, 0.035]].map(([ratio, level]) => {
    const oscillator = context.createOscillator();
    oscillator.frequency.value = pitch * ratio;
    const part = context.createGain();
    part.gain.setValueAtTime(level, time);
    part.gain.exponentialRampToValueAtTime(level * (ratio === 1 ? 0.3 : 0.001), time + (ratio === 1 ? 2 : 0.35));
    oscillator.connect(part).connect(gain);
    return oscillator;
  });
  gain.connect(tremolo).connect(out);
  for (const oscillator of [...parts, wobble]) {
    oscillator.start(time);
    oscillator.stop(time + length + 1.6);
  }
}

function uprightBass(context, out, time, note, length, velocity) {
  const pitch = frequency(note);
  const gain = context.createGain();
  gain.gain.setValueAtTime(0, time);
  gain.gain.linearRampToValueAtTime(velocity, time + 0.012);
  gain.gain.exponentialRampToValueAtTime(velocity * 0.4, time + length * 0.7);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + length + 0.1);
  const filter = context.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(900, time);
  filter.frequency.exponentialRampToValueAtTime(240, time + 0.3);
  const body = context.createOscillator();
  body.type = "triangle";
  body.frequency.setValueAtTime(pitch * 0.985, time);
  body.frequency.linearRampToValueAtTime(pitch, time + 0.05);
  const sub = context.createOscillator();
  sub.frequency.value = pitch;
  body.connect(filter).connect(gain);
  sub.connect(gain);
  gain.connect(out);
  for (const oscillator of [body, sub]) {
    oscillator.start(time);
    oscillator.stop(time + length + 0.2);
  }
}

function noiseHit(context, out, buffer, time, { type, cutoff, q = 0.7, attack = 0.002, decay, level }) {
  const source = context.createBufferSource();
  source.buffer = buffer;
  const filter = context.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = cutoff;
  filter.Q.value = q;
  const gain = context.createGain();
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.exponentialRampToValueAtTime(level, time + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + attack + decay);
  source.connect(filter).connect(gain).connect(out);
  source.start(time, (time * 1.37) % 0.6, attack + decay + 0.02);
}

function kick(context, out, time, level) {
  const oscillator = context.createOscillator();
  oscillator.frequency.setValueAtTime(118, time);
  oscillator.frequency.exponentialRampToValueAtTime(46, time + 0.11);
  const gain = context.createGain();
  gain.gain.setValueAtTime(level, time);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.3);
  oscillator.connect(gain).connect(out);
  oscillator.start(time);
  oscillator.stop(time + 0.32);
}

const PARTS = {
  tasten(context, out) {
    CHORDS.forEach((chord, bar) => {
      const hits = bar % 2 ? [[0, 1.4, 0.175], [2.5, 1.3, 0.135]] : [[0, 1.9, 0.175], [1.5, 0.4, 0.08], [2.5, 1.2, 0.12]];
      for (const [beat, length, velocity] of hits) {
        chord.keys.forEach((note, index) => {
          electricPiano(context, out, at(bar, beat) + index * 0.013, note, length * BEAT, velocity, (index - 1.5) * 0.3);
        });
      }
    });
  },
  bass(context, out) {
    CHORDS.forEach((chord, bar) => {
      const next = CHORDS[(bar + 1) % CHORDS.length].bass;
      const approach = next + (next > chord.bass ? -1 : 1);
      uprightBass(context, out, at(bar, 0), chord.bass, 1.35 * BEAT, 0.26);
      uprightBass(context, out, at(bar, 1.5), chord.bass + 7, 0.45 * BEAT, 0.17);
      uprightBass(context, out, at(bar, 2), chord.bass + 12, 0.9 * BEAT, 0.19);
      uprightBass(context, out, at(bar, 3.5), approach, 0.45 * BEAT, 0.17);
    });
  },
  schlagzeug(context, out) {
    const noise = noiseBuffer(context, 1.2, 3);
    for (let bar = 0; bar < BARS; bar += 1) {
      for (const [beat, level] of bar % 2 ? [[0, 0.5], [1.5, 0.28], [2.5, 0.38]] : [[0, 0.5], [2.5, 0.42]]) {
        kick(context, out, at(bar, beat), level);
      }
      for (const beat of [1, 3]) {
        noiseHit(context, out, noise, at(bar, beat) + 0.012, { type: "bandpass", cutoff: 1850, q: 0.6, decay: 0.17, level: 0.17 });
        noiseHit(context, out, noise, at(bar, beat) + 0.012, { type: "highpass", cutoff: 5200, decay: 0.09, level: 0.05 });
      }
      for (let eighth = 0; eighth < 8; eighth += 1) {
        const open = eighth === 7 && bar % 4 === 3;
        noiseHit(context, out, noise, at(bar, eighth / 2) + (eighth % 3) * 0.002, {
          type: "highpass", cutoff: 7600, decay: open ? 0.26 : 0.035 + (eighth % 2) * 0.02, level: eighth % 2 ? 0.05 : 0.032
        });
      }
    }
  },
  besen(context, out) {
    const noise = noiseBuffer(context, 1.2, 5);
    for (let bar = 0; bar < BARS; bar += 1) {
      for (let beat = 0; beat < 4; beat += 1) {
        noiseHit(context, out, noise, at(bar, beat), { type: "bandpass", cutoff: 3600, q: 0.4, attack: 0.09, decay: 0.42, level: beat % 2 ? 0.13 : 0.08 });
      }
    }
  },
  vibraphon(context, out) {
    for (const [bar, beat, note, length] of MELODY) {
      vibraphone(context, out, at(bar, beat), note, length * BEAT, 0.16);
    }
  }
};

export const STEMS = Object.keys(PARTS);

// Die Schleife wird zweimal hintereinander gerechnet und der zweite Durchlauf behalten,
// damit Ausklänge nahtlos in den Anfang übergehen.
export async function renderStem(name, sampleRate) {
  const frames = Math.round(LENGTH * sampleRate);
  const context = new OfflineAudioContext(2, frames * 2, sampleRate);
  const bus = context.createGain();
  bus.connect(context.destination);
  PARTS[name](context, bus);
  const rendered = await context.startRendering();
  return [0, 1].map((channel) => {
    const data = rendered.getChannelData(channel);
    const loop = data.slice(0, frames);
    for (let i = 0; i < frames; i += 1) {
      loop[i] += data[frames + i];
    }
    return loop;
  });
}
