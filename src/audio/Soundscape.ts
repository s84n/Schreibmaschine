/** So viele Sekunden werden Klänge im Voraus geplant; muss über dem 1-s-Takt gedrosselter Timer liegen. */
const LOOKAHEAD = 1.6;

/** Zufällige Abstände ohne erkennbaren Takt, wie bei echtem Regen (Mittelwert in ms). */
export const irregular = (mean: number) => -Math.log(1 - Math.random()) * mean;

/** Gemeinsames Handwerkszeug der erzeugten Geräuschkulissen: Rauschflächen, Einzelklänge, Zeitplan. */
export abstract class Soundscape {
  protected readonly noise: AudioBuffer;
  private bus?: GainNode;
  private sources: AudioScheduledSourceNode[] = [];
  private playing = false;
  private schedulers: (() => void)[] = [];
  private timer = 0;

  constructor(protected readonly ctx: AudioContext, private readonly out: AudioNode) {
    const len = ctx.sampleRate * 6;
    this.noise = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = this.noise.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
  }

  set(on: boolean): void {
    if (on === this.playing) return;
    this.playing = on;
    this.stop();
    if (!on) return;
    const bus = (this.bus = this.ctx.createGain());
    bus.gain.setValueAtTime(0, this.ctx.currentTime);
    bus.gain.linearRampToValueAtTime(1, this.ctx.currentTime + 2.5);
    bus.connect(this.out);
    this.start(bus);
    const tick = () => this.schedulers.forEach((run) => run());
    tick();
    this.timer = window.setInterval(tick, 300);
  }

  /** Nach einer Änderung neu aufbauen, falls gerade etwas zu hören ist. */
  protected restart(): void {
    if (!this.playing) return;
    this.set(false);
    this.set(true);
  }

  /** Baut die Klänge auf und hängt sie an `bus`. */
  protected abstract start(bus: AudioNode): void;

  protected voice(osc: OscillatorNode, out: AudioNode, gain: number, pan: number, t: number, length: number): void {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    const p = this.ctx.createStereoPanner();
    p.pan.value = pan;
    osc.connect(g).connect(p).connect(out);
    osc.start(t);
    osc.stop(t + length + 0.01);
  }

  /** Sehr kurzer gefärbter Rauschimpuls: ein einzelner Einschlag. */
  protected tick(out: AudioNode, now: number, freq: number, gain: number, pan = 0, q = 2): void {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.015 + Math.random() * 0.04);
    const p = this.ctx.createStereoPanner();
    p.pan.value = pan;
    src.connect(f).connect(g).connect(p).connect(out);
    src.start(now, Math.random() * 5, 0.08);
  }

  protected layer(out: AudioNode, type: BiquadFilterType, freq: number, gain: number, q: number): void {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    src.connect(f).connect(g).connect(out);
    src.start(0, Math.random() * 5);
    this.sources.push(src);
  }

  /** Abklingendes, dunkles Rauschen: klingt nach Hof und Hauswand statt nach Zimmer. */
  protected outdoorImpulse(): AudioBuffer {
    const rate = this.ctx.sampleRate;
    const len = Math.floor(rate * 0.7);
    const buf = this.ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        lp += 0.35 * (Math.random() * 2 - 1 - lp);
        d[i] = lp * (1 - i / len) ** 3;
      }
    }
    return buf;
  }

  /**
   * Plant `fn` in zufälligen Abständen (ms) auf der Audio-Uhr. Vorausplanung statt einzelner
   * Zeitgeber: Browser drosseln Timer in Hintergrund-Tabs, der Rhythmus bliebe sonst nicht erhalten.
   */
  protected loop(fn: (t: number) => void, next: () => number, firstDelay = 0): void {
    let at = this.ctx.currentTime + firstDelay / 1000;
    this.schedulers.push(() => {
      const horizon = this.ctx.currentTime + LOOKAHEAD;
      while (at < horizon) {
        fn(Math.max(at, this.ctx.currentTime));
        at += next() / 1000;
      }
    });
  }

  private stop(): void {
    window.clearInterval(this.timer);
    this.schedulers = [];
    const bus = this.bus;
    const sources = this.sources;
    this.bus = undefined;
    this.sources = [];
    if (!bus) return;
    // Aktuellen Stand festhalten: Eine abgebrochene Einblendung würde sonst knacken
    const level = bus.gain.value;
    bus.gain.cancelScheduledValues(this.ctx.currentTime);
    bus.gain.setValueAtTime(level, this.ctx.currentTime);
    bus.gain.setTargetAtTime(0, this.ctx.currentTime, 0.2);
    window.setTimeout(() => {
      sources.forEach((s) => s.stop());
      bus.disconnect();
    }, 1200);
  }
}
