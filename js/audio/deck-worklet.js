// Digitaler Plattenteller: spielt die Schleife in jeder Geschwindigkeit, auch rückwärts.
class Deck extends AudioWorkletProcessor {
  constructor() {
    super();
    this.stems = [];
    this.gains = [];
    this.targets = [];
    this.position = 0;
    this.rate = 0;
    this.target = 0;
    this.inertia = 0.35;
    this.wow = 0;
    this.dust = 0;
    this.pop = 0;
    this.report = 0;
    this.port.onmessage = ({ data }) => {
      if (data.stems) {
        this.stems = data.stems;
        this.gains = data.stems.map(() => 0);
        this.targets = data.stems.map(() => 0);
      }
      if (data.mix) {
        this.targets = data.mix;
      }
      if (typeof data.rate === "number") {
        this.target = data.rate;
        this.inertia = data.inertia ?? 0.35;
      }
    };
  }

  process(_inputs, [output]) {
    const [left, right = left] = output;
    const frames = this.stems[0]?.[0].length || 0;
    const glide = 1 - Math.exp(-1 / (sampleRate * Math.max(0.004, this.inertia)));
    const fade = 1 - Math.exp(-1 / (sampleRate * 0.35));
    for (let i = 0; i < left.length; i += 1) {
      this.rate += (this.target - this.rate) * glide;
      // Kein Plattenspieler läuft perfekt: ganz leichtes Eiern
      this.wow += (0.55 * 2 * Math.PI) / sampleRate;
      const speed = this.rate * (1 + Math.sin(this.wow) * 0.0016);
      const amount = Math.min(1, Math.abs(this.rate) * 3);
      let l = 0;
      let r = 0;
      if (frames && amount > 0.0005) {
        this.position = (this.position + speed + frames) % frames;
        const a = Math.floor(this.position);
        const b = (a + 1) % frames;
        const t = this.position - a;
        for (let s = 0; s < this.stems.length; s += 1) {
          this.gains[s] += (this.targets[s] - this.gains[s]) * fade;
          const gain = this.gains[s];
          if (gain > 0.0005) {
            const [dataL, dataR] = this.stems[s];
            l += (dataL[a] + (dataL[b] - dataL[a]) * t) * gain;
            r += (dataR[a] + (dataR[b] - dataR[a]) * t) * gain;
          }
        }
        // Knistern gehört dazu
        if (Math.random() < 0.00018 * Math.abs(this.rate)) {
          this.pop = (Math.random() * 2 - 1) * (Math.random() < 0.12 ? 0.16 : 0.05);
        }
        this.pop *= 0.86;
        this.dust += ((Math.random() * 2 - 1) * 0.0045 - this.dust) * 0.3;
        l += this.pop + this.dust;
        r += this.pop * 0.8 - this.dust;
      }
      left[i] = Math.tanh(l * amount * 1.15);
      right[i] = Math.tanh(r * amount * 1.15);
    }
    this.report += left.length;
    if (this.report > sampleRate / 30) {
      this.report = 0;
      this.port.postMessage({ rate: this.rate });
    }
    return true;
  }
}

registerProcessor("plaat-deck", Deck);
