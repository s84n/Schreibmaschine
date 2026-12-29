import type { ViewId } from '../scene/Room';
import { irregular, Soundscape } from './Soundscape';

/** Zutaten der Kulisse, jeweils 0 (nicht da) bis 1 (bestimmend). */
interface Place {
  wind?: number;
  sea?: number;
  /** Seeufer: kleine Wellen glucksen */
  lake?: number;
  stream?: number;
  city?: number;
  birds?: number;
  gulls?: number;
  /** Grillen, nur nachts */
  crickets?: number;
  /** Ferne Kirchturmglocke, sehr selten */
  bells?: number;
}

/** Gesamtpegel: gut 8 dB unter dem Regen, wenn beide Regler gleich stehen. */
const LEVEL = 2.6;

const PLACES: Record<ViewId, Place> = {
  alps: { wind: 0.6, birds: 0.6, crickets: 0.4, bells: 0.5 },
  winterlake: { wind: 1 },
  nordiclake: { wind: 0.4, lake: 0.8, birds: 0.5 },
  mediterranean: { sea: 0.8, gulls: 0.6, crickets: 0.9 },
  chinavillage: { stream: 0.4, birds: 0.8, crickets: 0.8 },
  japanforest: { wind: 0.3, stream: 0.7, birds: 0.8, crickets: 0.6 },
  starnight: { wind: 0.3, lake: 0.7, crickets: 0.8 },
  istanbul: { city: 0.7, gulls: 0.8, lake: 0.3 },
  newyork: { city: 1, wind: 0.3 },
  dubai: { city: 0.7, wind: 0.4 },
  rio: { sea: 0.5, city: 0.3, birds: 0.5, crickets: 0.6 },
  paris: { city: 0.7, birds: 0.4, bells: 0.7 },
  udaipur: { lake: 0.7, birds: 0.7, crickets: 0.8 },
  elmina: { sea: 1, gulls: 0.3, crickets: 0.4 },
  granada: { wind: 0.3, birds: 0.7, crickets: 0.9, bells: 0.6 },
  buenosaires: { city: 0.6, birds: 0.5, crickets: 0.3 },
  machupicchu: { wind: 0.7, birds: 0.6, crickets: 0.5 },
  serengeti: { wind: 0.4, birds: 0.7, crickets: 1 },
};

/**
 * Was man bei geschlossenem Fenster von draußen hört, passend zu Aussicht und Tageszeit.
 * Vollständig erzeugt wie der Regen und so leise, dass es erst in der Schreibpause auffällt.
 */
export class Ambience extends Soundscape {
  private place: Place = {};
  private night = false;
  private key = '';

  /** Neuer Ort: Die alte Kulisse klingt aus, die neue blendet sich ein. */
  setPlace(view: ViewId, night: boolean, rain: boolean): void {
    const key = `${view}|${night}|${rain}`;
    if (key === this.key) return;
    this.key = key;
    this.night = night;
    const p = PLACES[view];
    // Bei Regen verstummen die Tiere, das übrige geht größtenteils darin unter
    this.place = {
      ...p,
      birds: night || rain ? 0 : p.birds,
      gulls: night || rain ? 0 : p.gulls,
      crickets: night && !rain ? p.crickets : 0,
      city: (p.city ?? 0) * (night ? 0.7 : 1),
    };
    this.restart();
  }

  protected start(bus: AudioNode): void {
    const { ctx, place: p } = this;
    // Scheibe und Zimmer nehmen die Höhen weg, der Nachhall rückt alles nach draußen
    const pane = ctx.createBiquadFilter();
    pane.type = 'lowpass';
    pane.frequency.value = 5200;
    pane.Q.value = 0.4;
    const level = ctx.createGain();
    level.gain.value = LEVEL;
    pane.connect(level).connect(bus);
    const far = ctx.createGain();
    const air = ctx.createConvolver();
    air.buffer = this.outdoorImpulse();
    const wet = ctx.createGain();
    wet.gain.value = 0.7;
    far.connect(pane);
    far.connect(air).connect(wet).connect(pane);

    if (p.wind) this.wind(pane, p.wind);
    if (p.sea) this.sea(pane, p.sea);
    if (p.lake) this.lake(pane, p.lake);
    if (p.stream) this.stream(pane, p.stream);
    if (p.city) this.city(pane, p.city);
    if (p.birds) this.birds(far, p.birds);
    if (p.gulls) this.gulls(far, p.gulls);
    if (p.crickets) this.crickets(far, p.crickets);
    if (p.bells) this.bells(far, p.bells * (this.night ? 0.6 : 1));
  }

  private wind(out: AudioNode, g: number): void {
    const gust = this.ctx.createGain();
    gust.gain.value = 0.5;
    gust.connect(out);
    this.layer(gust, 'bandpass', 260, 0.16 * g, 0.7);
    this.layer(gust, 'bandpass', 620, 0.05 * g, 1.6);
    this.loop((t) => gust.gain.setTargetAtTime(0.25 + Math.random() ** 1.5 * 0.9, t, 1.6), () => 2500 + Math.random() * 4500);
  }

  private sea(out: AudioNode, g: number): void {
    this.layer(out, 'lowpass', 220, 0.05 * g, 0.5);
    this.layer(out, 'bandpass', 900, 0.012 * g, 0.4);
    // Welle: baut sich auf, bricht hell, läuft lange aus
    this.loop(
      (t) => {
        const size = g * (0.55 + Math.random() * 0.45);
        const pan = (Math.random() - 0.5) * 0.8;
        this.swell(out, t, 380, 0.5, 0.13 * size, 2.4, 3.6, pan);
        this.swell(out, t + 1.7, 1900, 0.4, 0.055 * size, 0.9, 4.2, pan * 0.6);
      },
      () => 5500 + Math.random() * 4500,
    );
  }

  private lake(out: AudioNode, g: number): void {
    this.layer(out, 'bandpass', 420, 0.018 * g, 0.5);
    this.loop(
      (t) => {
        const pan = (Math.random() - 0.5) * 1.2;
        this.swell(out, t, 480 + Math.random() * 300, 1, 0.07 * g * (0.4 + Math.random() * 0.6), 0.18, 0.5, pan);
        if (Math.random() < 0.5) this.chirp(out, t + 0.15, 300 + Math.random() * 180, 520 + Math.random() * 200, 0.012 * g, 0.07, pan);
      },
      () => 350 + irregular(900),
    );
  }

  private stream(out: AudioNode, g: number): void {
    this.layer(out, 'bandpass', 1300, 0.035 * g, 0.6);
    this.layer(out, 'bandpass', 520, 0.04 * g, 0.8);
    this.loop(
      (t) => {
        const f = 420 + Math.random() * 900;
        this.chirp(out, t, f, f * 1.5, 0.008 * g * (0.3 + Math.random()), 0.05, (Math.random() - 0.5) * 0.9);
      },
      () => irregular(90),
    );
  }

  private city(out: AudioNode, g: number): void {
    this.layer(out, 'lowpass', 130, 0.13 * g, 0.5);
    this.layer(out, 'bandpass', 380, 0.03 * g, 0.5);
    // Einzelne Autos ziehen in der Tiefe vorbei
    this.loop(
      (t) => this.swell(out, t, 260 + Math.random() * 260, 0.7, 0.07 * g * (0.4 + Math.random() * 0.6), 2 + Math.random(), 2.6, (Math.random() - 0.5) * 1.4),
      () => 2500 + irregular(4500),
    );
  }

  private birds(out: AudioNode, g: number): void {
    // Drei Vögel mit eigenem Platz und eigener Strophe
    for (let i = 0; i < 3; i++) {
      const base = 2700 + Math.random() * 1700;
      const pan = -0.7 + i * 0.7;
      const notes = Array.from({ length: 3 + Math.floor(Math.random() * 4) }, () => ({
        from: base * (0.85 + Math.random() * 0.35),
        to: base * (0.8 + Math.random() * 0.45),
        length: 0.05 + Math.random() * 0.09,
        gap: 0.03 + Math.random() * 0.09,
      }));
      this.loop(
        (t) => {
          const level = 0.042 * g * (0.4 + Math.random() * 0.6);
          let at = t;
          for (const n of notes.slice(0, 2 + Math.floor(Math.random() * notes.length))) {
            this.chirp(out, at, n.from, n.to, level, n.length, pan);
            at += n.length + n.gap;
          }
        },
        () => 3000 + irregular(7000),
        irregular(6000),
      );
    }
  }

  private gulls(out: AudioNode, g: number): void {
    this.loop(
      (t) => {
        const pan = (Math.random() - 0.5) * 1.4;
        const f = 1050 + Math.random() * 300;
        const calls = 2 + Math.floor(Math.random() * 4);
        for (let i = 0; i < calls; i++) {
          const at = t + i * 0.34;
          const level = 0.026 * g * (1 - i * 0.13);
          this.chirp(out, at, f * 1.25, f * 0.85, level, 0.26, pan, 'triangle');
          this.chirp(out, at, f * 2.5, f * 1.7, level * 0.4, 0.24, pan);
        }
      },
      () => 7000 + irregular(14000),
      irregular(9000),
    );
  }

  private crickets(out: AudioNode, g: number): void {
    for (const [freq, period, pan, level] of [[4150, 0.82, -0.6, 1], [4480, 0.67, 0.5, 0.7], [3850, 1.05, 0.1, 0.45]]) {
      let chirping = true;
      this.loop(
        (t) => {
          if (Math.random() < 0.06) chirping = !chirping;
          if (!chirping) return;
          for (let i = 0; i < 3; i++) this.chirp(out, t + i * 0.042, freq, freq * 0.985, 0.018 * g * level, 0.03, pan);
        },
        () => period * 1000 * (0.97 + Math.random() * 0.06),
        Math.random() * 1000,
      );
    }
  }

  private bells(out: AudioNode, g: number): void {
    this.loop(
      (t) => {
        const f = 310;
        for (let i = 0; i < 3 + Math.floor(Math.random() * 3); i++) {
          for (const [ratio, level, length] of [[0.5, 0.5, 4], [1, 1, 3], [1.2, 0.6, 2.2], [1.5, 0.35, 1.8], [2, 0.5, 1.4]]) {
            const osc = this.ctx.createOscillator();
            osc.frequency.value = f * ratio;
            this.voice(osc, out, 0.008 * g * level, -0.4, t + i * 1.9, length);
          }
        }
      },
      () => 90000 + irregular(120000),
      20000 + Math.random() * 40000,
    );
  }

  /** Ton, der von `from` nach `to` gleitet. */
  private chirp(out: AudioNode, t: number, from: number, to: number, gain: number, length: number, pan: number, type: OscillatorType = 'sine'): void {
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + length);
    this.voice(osc, out, Math.max(gain, 0.0002), pan, t, length);
  }

  /** Rauschen, das an- und wieder abschwillt. */
  private swell(out: AudioNode, t: number, freq: number, q: number, gain: number, attack: number, release: number, pan: number): void {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    // Alle Wellen lesen dasselbe Rauschen: leicht verstimmt, damit sie sich nie gegenseitig auslöschen
    src.playbackRate.value = 0.85 + Math.random() * 0.3;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    f.Q.value = q;
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(gain, t + attack);
    env.gain.setTargetAtTime(0, t + attack, release / 4);
    const p = this.ctx.createStereoPanner();
    p.pan.value = pan;
    src.connect(f).connect(env).connect(p).connect(out);
    src.start(t, Math.random() * 5);
    src.stop(t + attack + release);
  }
}
