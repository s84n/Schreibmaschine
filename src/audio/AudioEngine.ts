import type { ModelId } from '../typewriter/materials';

export type SoundId =
  // Maschine
  | 'key' | 'strike' | 'space' | 'back' | 'soft' | 'jam' | 'bell' | 'return' | 'feed'
  // Dinge im Zimmer
  | 'paper' | 'chain' | 'knob' | 'match' | 'blow';

export interface PlayOptions {
  /** Dauer der Bewegung in s (Wagenrücklauf, Walze, Papier) */
  duration?: number;
  /** zusätzlicher Lautstärkefaktor */
  gain?: number;
  /** Stereoposition der Taste, -1 bis 1 */
  pan?: number;
  /** Zeichen des Anschlags: jeder Typenhebel behält seinen eigenen Klang */
  ch?: string;
  /** Umschaltung gedrückt: der Typenkorb ist mitbewegt, der Anschlag satter */
  heavy?: boolean;
}

const STRIKE_COUNT = 16;
const LIFT_COUNT = 12;

/** Klangfarbe je Modell: dieselbe Mechanik in einem anderen Gehäuse. */
interface Voice {
  /** Abspielgeschwindigkeit der Aufnahmen: schwere Hebel klingen tiefer */
  rate: number;
  /** Tonhöhe und Stärke der Gehäuseschwingung */
  body: number;
  ring: number;
  thump: number;
  bell: number;
}
const VOICES: Record<ModelId, Voice> = {
  reise: { rate: 1, body: 1, ring: 1, thump: 1, bell: 1 },
  // Büromaschine: viel Gusseisen, satt und tief
  kontor: { rate: 0.86, body: 0.72, ring: 1.5, thump: 1.6, bell: 0.88 },
  // Flache Reisemaschine: leichtes Blech, hell und knapp
  flach: { rate: 1.13, body: 1.4, ring: 0.8, thump: 0.6, bell: 1.1 },
};
/** So weit tritt die Musik beim Tippen zurück, und so lange nach dem letzten Anschlag (s). */
const DUCK = 0.72;
const DUCK_HOLD = 1.4;
/** Abklingende Eigenschwingungen des Blechgehäuses: Sie machen aus Einzelklängen eine Maschine. */
const BODY_MODES: [freq: number, gain: number, length: number][] = [
  [235, 0.11, 0.07],
  [410, 0.08, 0.05],
  [690, 0.05, 0.035],
];

/**
 * Web-Audio-Engine mit echten Aufnahmen. Ein Anschlag läuft ab wie an der echten Maschine:
 * Taste geht herunter, Type trifft die Walze (Aufnahme + Gummi + Gehäuse), die Schaltklinke
 * rückt den Wagen weiter, der Hebel fällt zurück. Jede Taste hat ihren eigenen Klang, und
 * schnelles Tippen trifft leiser und dumpfer als ein bewusster Einzelanschlag.
 * Anschlag, Zurückfallen der Taste, Wagenlauf und Wagenstopp stammen von einer mechanischen Erika 5.
 *
 * Signalweg der Maschinengeräusche:
 *   Stimmen → EQ (Tiefen-Shelf + Präsenz) → Kompressor → Ausgang
 *                                         ↘ kleiner Raumhall (Faltung) ↗
 * Musik, Regen und Umgebung laufen über je einen eigenen Bus in den Ausgang; am Ende sitzt ein Limiter.
 * Die Musik tritt beim Tippen etwas zurück.
 */
export class AudioEngine {
  private ctx?: AudioContext;
  private master?: GainNode;
  private sfx?: GainNode;
  private musicBus?: GainNode;
  private duck?: GainNode;
  private rainBus?: GainNode;
  private ambienceBus?: GainNode;
  /** Dinge im Zimmer: gleicher Raum wie die Maschine, aber ohne den Filz des gedämpften Anschlags */
  private foley?: GainNode;
  private strikes: AudioBuffer[] = [];
  private bell?: AudioBuffer;
  private lifts: AudioBuffer[] = [];
  private run?: AudioBuffer;
  private stop?: AudioBuffer;
  private voice: Voice = VOICES.reise;
  private volume = 0.9;
  private musicVolume = 0.7;
  private rainVolume = 0.7;
  private ambienceVolume = 0.6;
  private bellVolume = 1;
  private returnVolume = 1;
  private soft = false;
  private softFilter?: BiquadFilterNode;
  private softGain?: GainNode;
  private muted = false;
  private loading?: Promise<void>;
  private readonly lastPick = new Map<AudioBuffer[], AudioBuffer>();
  private lastHit = 0;
  private noise?: AudioBuffer;

  /** Lädt die Samples vorab; der Kontext startet bis zur ersten Nutzergeste pausiert. */
  init(): void {
    if (this.ctx) return;
    const ctx = (this.ctx = new AudioContext({ latencyHint: 'interactive' }));
    this.master = ctx.createGain();
    // Limiter am Ende: fängt Spitzen ab, wenn Anschläge, Glocke und Musik zusammenfallen
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -3;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.001;
    limiter.release.value = 0.08;
    this.master.connect(limiter).connect(ctx.destination);
    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    this.noise.getChannelData(0).forEach((_, i, d) => (d[i] = Math.random() * 2 - 1));
    this.sfx = ctx.createGain();
    // Sanfter Anschlag: als läge ein Filz unter der Maschine, dumpfer und leiser
    this.softFilter = ctx.createBiquadFilter();
    this.softFilter.type = 'lowpass';
    this.softFilter.Q.value = 0.3;
    this.softGain = ctx.createGain();
    const chain = this.buildSfxChain(ctx, this.master);
    this.sfx.connect(this.softFilter).connect(this.softGain).connect(chain);
    this.foley = ctx.createGain();
    this.foley.connect(chain);
    this.musicBus = ctx.createGain();
    this.duck = ctx.createGain();
    this.musicBus.connect(this.duck).connect(this.master);
    this.ambienceBus = ctx.createGain();
    this.ambienceBus.connect(this.master);
    this.rainBus = ctx.createGain();
    this.rainBus.connect(this.master);
    this.applyVolume();
    this.loading = this.load().catch((err) => console.warn('Sounds konnten nicht geladen werden', err));
  }

  /** Muss aus einer Nutzergeste heraus aufgerufen werden (Autoplay-Richtlinien). */
  unlock(): void {
    this.init();
    if (this.ctx!.state === 'suspended') void this.ctx!.resume();
  }

  /** Kontext und Musik-Bus für die Hintergrundmusik. */
  get music(): { ctx: AudioContext; out: AudioNode } {
    this.init();
    return { ctx: this.ctx!, out: this.musicBus! };
  }

  /** Kontext und Regen-Bus für das Regengeräusch. */
  get rain(): { ctx: AudioContext; out: AudioNode } {
    this.init();
    return { ctx: this.ctx!, out: this.rainBus! };
  }

  /** Kontext und Bus für die Geräusche vor dem Fenster. */
  get ambience(): { ctx: AudioContext; out: AudioNode } {
    this.init();
    return { ctx: this.ctx!, out: this.ambienceBus! };
  }

  setModel(id: ModelId): void {
    this.voice = VOICES[id];
  }

  setAmbienceVolume(v: number): void {
    this.ambienceVolume = v;
    this.applyVolume();
  }

  setVolume(v: number): void {
    this.volume = v;
    this.applyVolume();
  }

  setMusicVolume(v: number): void {
    this.musicVolume = v;
    this.applyVolume();
  }

  setRainVolume(v: number): void {
    this.rainVolume = v;
    this.applyVolume();
  }

  setBellVolume(v: number): void {
    this.bellVolume = v;
  }

  setReturnVolume(v: number): void {
    this.returnVolume = v;
  }

  setSoft(on: boolean): void {
    this.soft = on;
    this.applyVolume();
  }

  setMuted(m: boolean): void {
    this.muted = m;
    this.applyVolume();
  }

  /** Spielt einen Klang nach `delay` Sekunden. */
  play(id: SoundId, delay = 0, opts: PlayOptions = {}): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfx || !this.loading) return;
    const when = ctx.currentTime + Math.max(0, delay);
    const g = opts.gain ?? 1;

    switch (id) {
      case 'key': {
        // Taste trifft die Führung, kurz bevor die Type die Walze erreicht
        const out = this.panned(opts.pan);
        this.burst(out, when, 1900 + Math.random() * 500, 1, 0.028 * g, 0.006);
        this.thump(when, 0.02 * g, 170, out);
        break;
      }
      case 'strike':
        this.strike(when, opts);
        break;
      case 'space':
        // Leertaste: kein Typenaufschlag, nur die breite Taste und der Schaltschritt
        this.playBuffer(this.pick(this.lifts), when, { rate: 0.82 + Math.random() * 0.06, gain: 0.42 * g, lowpass: 2600 });
        this.thump(when, 0.22 * g, 70);
        this.escapement(when + 0.018, 0.8 * g);
        this.hush(when);
        break;
      case 'back':
        // Rücktaste: Die Klinke zieht den Wagen einen Zahn zurück, das klickt doppelt
        this.playBuffer(this.pick(this.lifts), when, { rate: 1.08 + Math.random() * 0.06, gain: 0.26 * g, lowpass: 3600 });
        this.escapement(when + 0.004, 0.6 * g);
        this.escapement(when + 0.042, 1.1 * g);
        break;
      case 'soft':
        this.playBuffer(this.pick(this.lifts), when, { rate: 0.8, gain: 0.32 * g, lowpass: 1600 });
        break;
      case 'jam':
        this.playBuffer(this.pick(this.lifts), when, { rate: 0.62, gain: 0.4 * g, lowpass: 700 });
        break;
      case 'bell':
        this.playBuffer(this.bell, when, { rate: 0.98 + Math.random() * 0.04, gain: 0.6 * g * curve(this.bellVolume) });
        break;
      case 'return':
        this.carriageReturn(when, opts.duration ?? 0.5, g * curve(this.returnVolume));
        break;
      case 'feed': {
        // Walzendrehknopf: Die Rastklinke läuft über das Zahnrad, am Anfang und Ende langsamer
        const teeth = 14;
        for (let i = 0; i < teeth; i++) {
          const x = i / (teeth - 1);
          const at = when + (opts.duration ?? 0.8) * (x < 0.5 ? Math.sqrt(x / 2) : 1 - Math.sqrt((1 - x) / 2));
          this.escapement(at, (0.7 + Math.random() * 0.4) * g);
          this.thump(at, 0.025 * g, 150);
        }
        break;
      }
      case 'paper':
        this.paper(when, opts.duration ?? 0.5, g);
        break;
      case 'chain': {
        // Zugkette der Lampe: Kügelchen rasseln, der Schalter klackt, die Kette schwingt aus
        const out = this.foley!;
        for (let i = 0; i < 5; i++) this.burst(out, when + i * 0.016 + Math.random() * 0.006, 5200 + Math.random() * 1800, 4, 0.05 * g, 0.008);
        this.burst(out, when + 0.1, 2300, 1.5, 0.5 * g, 0.012);
        this.ring(out, when + 0.1, 1750, 0.05 * g, 0.03);
        this.thump(when + 0.1, 0.12 * g, 190, out);
        this.burst(out, when + 0.19, 3000, 2, 0.16 * g, 0.009);
        for (const dt of [0.3, 0.41, 0.55]) this.burst(out, when + dt + Math.random() * 0.03, 6200, 5, 0.03 * g, 0.007);
        break;
      }
      case 'knob': {
        // Bakelitknopf am Radio
        const out = this.foley!;
        this.burst(out, when, 1500, 1.4, 0.5 * g, 0.014);
        this.thump(when, 0.2 * g, 150, out);
        this.burst(out, when + 0.035, 2600, 2, 0.12 * g, 0.008);
        break;
      }
      case 'match': {
        // Streichholz: Reiben, Aufflammen, ruhiges Brennen
        const out = this.foley!;
        this.swell(out, when, 4200, 0.8, 0.12 * g, 0.03, 0.2);
        this.swell(out, when + 0.17, 2200, 0.5, 0.34 * g, 0.04, 0.45);
        this.swell(out, when + 0.2, 420, 0.6, 0.3 * g, 0.08, 0.7);
        for (let i = 0; i < 6; i++) this.burst(out, when + 0.3 + Math.random() * 0.6, 3000 + Math.random() * 3000, 3, 0.05 * g, 0.006);
        break;
      }
      case 'blow': {
        // Kerze auspusten
        const out = this.foley!;
        this.swell(out, when, 900, 0.5, 0.2 * g, 0.09, 0.32);
        this.swell(out, when, 2600, 0.7, 0.05 * g, 0.07, 0.25);
        break;
      }
    }
  }

  /** Zeilenschaltung: zwei Klicks des Hebels, der Wagen läuft so lange wie die Zeile war, dann der Anschlag. */
  private carriageReturn(when: number, duration: number, level: number): void {
    const { rate, thump } = this.voice;
    for (const dt of [0, 0.055]) {
      this.playBuffer(this.pick(this.lifts), when + dt, { rate: (1.3 + Math.random() * 0.12) * rate, gain: 0.3 * level, lowpass: 4500 });
      this.escapement(when + dt, 0.9 * level);
    }
    const start = when + 0.05;
    const end = when + duration + 0.1;
    if (this.run) {
      const ctx = this.ctx!;
      const src = ctx.createBufferSource();
      src.buffer = this.run;
      src.loop = true;
      src.loopStart = 0.03;
      src.loopEnd = this.run.duration - 0.03;
      // Ein langer Weg wird schneller: Das Surren zieht etwas an
      const speed = (0.9 + Math.random() * 0.08) * rate;
      src.playbackRate.setValueAtTime(speed, start);
      src.playbackRate.linearRampToValueAtTime(speed * (1 + 0.3 * duration), end);
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, start);
      env.gain.linearRampToValueAtTime(0.75 * level, start + 0.06);
      env.gain.setValueAtTime(0.75 * level, end - 0.02);
      env.gain.linearRampToValueAtTime(0.0001, end + 0.03);
      const pan = ctx.createStereoPanner();
      pan.pan.setValueAtTime(-0.25, start);
      pan.pan.linearRampToValueAtTime(0.2, end);
      src.connect(env).connect(pan).connect(this.sfx!);
      src.start(start, 0.03 + Math.random() * 0.3);
      src.stop(end + 0.05);
    }
    // Aus voller Fahrt schlägt der Wagen härter an
    const force = (0.55 + 0.6 * Math.min(0.6, duration)) * level;
    this.playBuffer(this.stop, end, { rate: (0.96 + Math.random() * 0.08) * rate, gain: force });
    this.playBuffer(this.pick(this.lifts), end, { rate: 0.9 * rate, gain: 0.5 * force });
    this.thump(end, 0.2 * force * thump, 75);
  }

  /** Papier: viele winzige Knicke in einem unruhigen Rascheln. */
  private paper(when: number, duration: number, g: number): void {
    const out = this.foley!;
    this.swell(out, when, 3400, 0.5, 0.045 * g, duration * 0.4, duration * 0.6);
    for (let t = 0; t < duration; t += 0.008 + Math.random() * 0.035) {
      const arc = Math.sin((Math.PI * (t + 0.02)) / (duration + 0.04));
      this.burst(out, when + t, 1800 + Math.random() * 4500, 1.2, (0.02 + Math.random() ** 3 * 0.14) * arc * g, 0.006 + Math.random() * 0.014);
    }
  }

  /** Die Musik macht der Maschine Platz und kommt nach einer Schreibpause zurück. */
  private hush(when: number): void {
    const gain = this.duck!.gain;
    gain.cancelScheduledValues(when);
    gain.setTargetAtTime(DUCK, when, 0.15);
    gain.setTargetAtTime(1, when + DUCK_HOLD, 0.8);
  }

  /** Typenanschlag mit allem, was mitklingt. */
  private strike(when: number, opts: PlayOptions): void {
    const gap = when - this.lastHit;
    this.lastHit = when;
    // Ein bewusster Einzelanschlag trifft härter als einer mitten im schnellen Tippen
    const force = (0.68 + 0.2 * Math.min(1, gap / 0.35) + Math.random() * 0.2 + (opts.heavy ? 0.08 : 0)) * (opts.gain ?? 1) * (this.soft ? 0.75 : 1);
    const voice = hash(opts.ch?.toLowerCase() ?? '');
    const out = this.panned(opts.pan);

    const { rate, body, ring, thump } = this.voice;
    this.hush(when);

    this.playBuffer(this.pick(this.strikes, voice), when, {
      rate: (0.97 + (voice % 7) * 0.01 + Math.random() * 0.012) * rate,
      gain: force,
      lowpass: 3500 + 9000 * force * force,
      out,
    });
    // Gummiwalze und Gehäuse: Das Mikrofon hat den Körperschall der Maschine kaum erfasst
    this.burst(out, when, (1150 + (voice % 5) * 90) * body, 1, 0.2 * force, 0.016);
    this.thump(when, 0.34 * force * thump, 85 + Math.random() * 15, out);
    for (const [freq, gain, length] of BODY_MODES) {
      this.ring(out, when, freq * body * (0.99 + Math.random() * 0.02), gain * force * ring, length);
    }

    this.escapement(when + 0.03 + Math.random() * 0.008, force);

    // Die Taste kommt hoch und der Hebel fällt zurück auf die Ablage
    const back = when + 0.11 + (voice % 4) * 0.01 + Math.random() * 0.03;
    this.playBuffer(this.pick(this.lifts), back, { rate: (0.98 + Math.random() * 0.08) * rate, gain: 0.2 * force, out });
  }

  /** Schaltklinke: Der Wagen rückt um einen Schritt, ein feiner metallischer Tick. */
  private escapement(when: number, force: number): void {
    const out = this.sfx!;
    this.burst(out, when, 3800 + Math.random() * 500, 3, 0.1 * force, 0.008);
    this.ring(out, when, 2650, 0.018 * force, 0.014);
  }

  private panned(pan = 0): AudioNode {
    const p = this.ctx!.createStereoPanner();
    p.pan.value = pan;
    p.connect(this.sfx!);
    return p;
  }

  /** Kurzer gefärbter Rauschimpuls. */
  private burst(out: AudioNode, when: number, freq: number, q: number, gain: number, length: number): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise!;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    f.Q.value = q;
    const env = ctx.createGain();
    env.gain.setValueAtTime(gain, when);
    env.gain.exponentialRampToValueAtTime(0.0001, when + length);
    src.connect(f).connect(env).connect(out);
    src.start(when, Math.random() * 0.9, length + 0.01);
  }

  /** Rauschen, das an- und wieder abschwillt. */
  private swell(out: AudioNode, when: number, freq: number, q: number, gain: number, attack: number, release: number): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise!;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    f.Q.value = q;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, when);
    env.gain.exponentialRampToValueAtTime(gain, when + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, when + attack + release);
    src.connect(f).connect(env).connect(out);
    src.start(when, Math.random());
    src.stop(when + attack + release + 0.01);
  }

  /** Abklingender Sinus: Schwingung eines Metallteils. */
  private ring(out: AudioNode, when: number, freq: number, gain: number, length: number): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    osc.frequency.value = freq;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, when);
    env.gain.exponentialRampToValueAtTime(Math.max(gain, 0.0002), when + 0.001);
    env.gain.exponentialRampToValueAtTime(0.0001, when + length);
    osc.connect(env).connect(out);
    osc.start(when);
    osc.stop(when + length + 0.01);
  }

  /** Tieffrequenter Körperschall: der Anschlag überträgt sich auf Gehäuse und Tisch. */
  private thump(when: number, gain: number, freq: number, out: AudioNode = this.sfx!): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 1.6, when);
    osc.frequency.exponentialRampToValueAtTime(freq, when + 0.03);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, when);
    env.gain.exponentialRampToValueAtTime(gain, when + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, when + 0.09);
    osc.connect(env).connect(out);
    osc.start(when);
    osc.stop(when + 0.1);
  }

  private buildSfxChain(ctx: AudioContext, out: AudioNode): AudioNode {
    const low = ctx.createBiquadFilter();
    low.type = 'lowshelf';
    low.frequency.value = 180;
    low.gain.value = 5;
    const box = ctx.createBiquadFilter();
    box.type = 'peaking';
    box.frequency.value = 600;
    box.Q.value = 1.2;
    box.gain.value = -2.5;
    const presence = ctx.createBiquadFilter();
    presence.type = 'peaking';
    presence.frequency.value = 3500;
    presence.Q.value = 0.9;
    presence.gain.value = 2;

    const comp = ctx.createDynamicsCompressor();
    // Sanft eingestellt, damit harte und weiche Anschläge unterscheidbar bleiben
    comp.threshold.value = -20;
    comp.knee.value = 8;
    comp.ratio.value = 2.5;
    comp.attack.value = 0.003;
    comp.release.value = 0.12;
    const makeup = ctx.createGain();
    makeup.gain.value = 1.5;

    low.connect(box).connect(presence).connect(comp).connect(makeup).connect(out);

    // Kleiner Holzraum: kurzer, dunkler Hall, sehr dezent beigemischt
    const verb = ctx.createConvolver();
    verb.buffer = this.roomImpulse(ctx, 0.9);
    const wet = ctx.createGain();
    wet.gain.value = 0.16;
    presence.connect(verb).connect(wet).connect(out);
    return low;
  }

  /** Synthetische Raumimpulsantwort: Rauschen mit exponentiellem Abklingen, nach hinten dunkler. */
  private roomImpulse(ctx: AudioContext, seconds: number): AudioBuffer {
    const rate = ctx.sampleRate;
    const len = Math.floor(rate * seconds);
    const buf = ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const k = 0.6 - 0.5 * t; // Tiefpass wird mit der Zeit stärker
        lp += k * ((Math.random() * 2 - 1) - lp);
        // frühe Reflexionen etwas betonen
        const early = i < rate * 0.03 && Math.random() < 0.004 ? 2.5 : 1;
        data[i] = lp * early * Math.pow(1 - t, 3.2);
      }
    }
    return buf;
  }

  /** Ohne `voice` eine beliebige Aufnahme, sonst eine aus der kleinen Gruppe dieser Taste; nie zweimal dieselbe. */
  private pick(from: AudioBuffer[], voice?: number): AudioBuffer | undefined {
    const n = from.length;
    if (!n) return undefined;
    let i = voice === undefined ? Math.floor(Math.random() * n) : (voice + Math.floor(Math.random() * 4)) % n;
    if (from[i] === this.lastPick.get(from)) i = (i + 1) % n;
    this.lastPick.set(from, from[i]);
    return from[i];
  }

  private playBuffer(
    buf: AudioBuffer | undefined,
    when: number,
    o: { rate?: number; gain?: number; lowpass?: number; out?: AudioNode },
  ): void {
    if (!buf || !this.ctx || !this.sfx) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = o.rate ?? 1;
    const gain = this.ctx.createGain();
    gain.gain.value = o.gain ?? 1;
    let node: AudioNode = src;
    if (o.lowpass) {
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = o.lowpass;
      node.connect(f);
      node = f;
    }
    node.connect(gain).connect(o.out ?? this.panned((Math.random() - 0.5) * 0.15));
    src.start(when);
  }

  private applyVolume(): void {
    if (!this.master || !this.sfx || !this.foley || !this.musicBus || !this.rainBus || !this.ambienceBus) return;
    this.master.gain.value = this.muted ? 0 : 1;
    this.sfx.gain.value = curve(this.volume);
    this.foley.gain.value = curve(this.volume);
    this.musicBus.gain.value = curve(this.musicVolume);
    this.rainBus.gain.value = curve(this.rainVolume);
    this.ambienceBus.gain.value = curve(this.ambienceVolume);
    if (this.softFilter && this.softGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.softFilter.frequency.setTargetAtTime(this.soft ? 1500 : 20000, now, 0.05);
      this.softGain.gain.setTargetAtTime(this.soft ? 0.6 : 1, now, 0.05);
    }
  }

  private async load(): Promise<void> {
    const base = `${import.meta.env.BASE_URL}sounds/`;
    const fetchBuf = async (name: string) => {
      const res = await fetch(base + name);
      return this.ctx!.decodeAudioData(await res.arrayBuffer());
    };
    const series = (name: string, count: number) =>
      Promise.all(Array.from({ length: count }, (_, i) => fetchBuf(`${name}_${String(i + 1).padStart(2, '0')}.wav`)));
    [this.strikes, this.lifts, this.bell, this.run, this.stop] = await Promise.all([
      series('type', STRIKE_COUNT),
      series('lift', LIFT_COUNT),
      fetchBuf('bell.wav'),
      fetchBuf('run.wav'),
      fetchBuf('stop.wav'),
    ]);
  }
}

/** Das Ohr hört Lautstärke nicht linear: Mit dem Quadrat ist die Reglermitte auch ungefähr halb so laut. */
function curve(slider: number): number {
  return slider * slider;
}

function hash(text: string): number {
  let h = 0;
  for (const c of text) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
}
