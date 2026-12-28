// Steuert die Hausmusik. Ton gibt es nur, wenn jemand ausdrücklich die Nadel auflegt.
import { renderStem, STEMS } from "/js/audio/compose.js";

// Lautstärke je Spur (Reihenfolge wie STEMS), Helligkeit und Hall für jede Welt
const WORLDS = {
  hero: { mix: { tasten: 1, bass: 1, schlagzeug: 0.9, besen: 0, vibraphon: 0.7 }, tone: 9000, room: 0.12 },
  vinyl: { mix: { tasten: 0.9, bass: 1.1, schlagzeug: 1.1, besen: 0, vibraphon: 0 }, tone: 14000, room: 0.08 },
  kaffee: { mix: { tasten: 1.1, bass: 0.9, schlagzeug: 0, besen: 1, vibraphon: 0.6 }, tone: 5200, room: 0.16 },
  flip: { mix: { tasten: 0.7, bass: 0.7, schlagzeug: 0, besen: 0.4, vibraphon: 0 }, tone: 1300, room: 0.3 },
  wein: { mix: { tasten: 0.9, bass: 1.15, schlagzeug: 0, besen: 0.8, vibraphon: 0.9 }, tone: 3000, room: 0.4 },
  kunst: { mix: { tasten: 0.55, bass: 0.35, schlagzeug: 0, besen: 0.2, vibraphon: 1.2 }, tone: 7000, room: 0.55 },
  laden: { mix: { tasten: 0.9, bass: 0.9, schlagzeug: 0.45, besen: 0.4, vibraphon: 0.4 }, tone: 6000, room: 0.15 }
};

function roomImpulse(context) {
  const length = Math.round(context.sampleRate * 1.7);
  const buffer = context.createBuffer(2, length, context.sampleRate);
  for (let channel = 0; channel < 2; channel += 1) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < length; i += 1) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3.2;
    }
  }
  return buffer;
}

export class HouseBand {
  constructor({ onState = () => {} } = {}) {
    this.onState = onState;
    this.playing = false;
    this.scratching = false;
    this.world = "hero";
    this.custom = null;
    this.level = 0;
  }

  get supported() {
    return typeof AudioContext !== "undefined" && typeof AudioWorkletNode !== "undefined" && window.isSecureContext;
  }

  async #prepare() {
    const context = new AudioContext({ latencyHint: "interactive" });
    this.context = context;
    // Safari: Tonausgabe direkt im Klick freischalten
    context.resume();
    await context.audioWorklet.addModule("/js/audio/deck-worklet.js");
    this.deck = new AudioWorkletNode(context, "plaat-deck", { numberOfInputs: 0, outputChannelCount: [2] });
    this.deck.port.onmessage = ({ data }) => { this.level = Math.abs(data.rate); };
    this.tone = context.createBiquadFilter();
    this.tone.type = "lowpass";
    this.tone.frequency.value = 9000;
    this.room = context.createConvolver();
    this.room.buffer = roomImpulse(context);
    this.roomGain = context.createGain();
    this.roomGain.gain.value = 0.12;
    this.volume = context.createGain();
    this.volume.gain.value = 0.85;
    this.analyser = context.createAnalyser();
    this.analyser.fftSize = 256;
    const limiter = context.createDynamicsCompressor();
    limiter.threshold.value = -10;
    limiter.ratio.value = 6;
    this.deck.connect(this.tone);
    this.tone.connect(this.volume);
    this.tone.connect(this.room).connect(this.roomGain).connect(this.volume);
    this.volume.connect(limiter).connect(this.analyser).connect(context.destination);

    // Wind vor der Tür, für das Mischpult
    const wind = context.createBufferSource();
    const noise = context.createBuffer(1, context.sampleRate * 4, context.sampleRate);
    const data = noise.getChannelData(0);
    let brown = 0;
    for (let i = 0; i < data.length; i += 1) {
      brown = (brown + (Math.random() * 2 - 1) * 0.03) / 1.03;
      data[i] = brown * 5 * Math.min(1, i / 4000, (data.length - i) / 4000);
    }
    wind.buffer = noise;
    wind.loop = true;
    this.windFilter = context.createBiquadFilter();
    this.windFilter.type = "bandpass";
    this.windFilter.frequency.value = 420;
    this.windFilter.Q.value = 0.8;
    this.windGain = context.createGain();
    this.windGain.gain.value = 0;
    wind.connect(this.windFilter).connect(this.windGain).connect(limiter);
    wind.start();

    const stems = [];
    for (const name of STEMS) {
      stems.push(await renderStem(name, context.sampleRate));
    }
    this.deck.port.postMessage({ stems }, stems.flat().map((channel) => channel.buffer));
    this.#apply();
  }

  #apply() {
    if (!this.deck) {
      return;
    }
    const world = WORLDS[this.world] || WORLDS.laden;
    const custom = this.world === "mischpult" ? this.custom : null;
    const mix = { ...world.mix, ...custom?.mix };
    this.deck.port.postMessage({ mix: STEMS.map((name) => mix[name] ?? 0) });
    const now = this.context.currentTime;
    this.tone.frequency.setTargetAtTime(custom?.tone ?? world.tone, now, 0.4);
    this.roomGain.gain.setTargetAtTime(custom?.room ?? world.room, now, 0.5);
    const wind = this.playing && custom ? custom.wind : 0;
    this.windGain.gain.setTargetAtTime(wind * 0.5, now, 0.6);
    this.windFilter.frequency.setTargetAtTime(260 + wind * 620, now, 0.8);
  }

  async play() {
    this.playing = true;
    this.onState({ playing: true, loading: !this.ready });
    this.preparing ||= this.#prepare();
    try {
      await this.preparing;
      await this.context.resume();
    } catch (error) {
      this.preparing = null;
      this.playing = false;
      this.onState({ playing: false, loading: false, failed: true });
      throw error;
    }
    this.ready = true;
    clearTimeout(this.sleep);
    if (this.playing) {
      this.#apply();
      this.deck.port.postMessage({ rate: this.scratching ? 0 : 1, inertia: 0.28 });
    }
    this.onState({ playing: this.playing, loading: false });
  }

  stop() {
    this.playing = false;
    this.onState({ playing: false, loading: false });
    if (this.ready) {
      this.deck.port.postMessage({ rate: 0, inertia: 0.42 });
      this.#apply();
      this.sleep = setTimeout(() => !this.playing && this.context.suspend(), 3200);
    }
  }

  toggle() {
    return this.playing ? this.stop() : this.play();
  }

  scratch({ phase, rate }) {
    this.scratching = phase !== "end";
    clearTimeout(this.idle);
    if (!this.ready || !this.playing) {
      return;
    }
    if (phase === "end") {
      this.deck.port.postMessage({ rate: 1, inertia: 0.2 });
      return;
    }
    this.deck.port.postMessage({ rate, inertia: 0.012 });
    // Hand liegt still auf der Platte: Ton steht
    this.idle = setTimeout(() => this.scratching && this.deck.port.postMessage({ rate: 0, inertia: 0.02 }), 70);
  }

  setWorld(world) {
    if (world !== this.world) {
      this.world = world;
      this.#apply();
    }
  }

  setCustom(custom) {
    this.custom = custom;
    this.#apply();
  }

  // Aussteuerung für die kleine Pegelanzeige, 0 bis 1
  meter() {
    if (!this.ready || !this.playing) {
      return 0;
    }
    this.samples ||= new Uint8Array(this.analyser.fftSize);
    this.analyser.getByteTimeDomainData(this.samples);
    let peak = 0;
    for (const value of this.samples) {
      peak = Math.max(peak, Math.abs(value - 128) / 128);
    }
    return peak;
  }
}
