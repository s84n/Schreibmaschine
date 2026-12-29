import { irregular, Soundscape } from './Soundscape';

/** Eine ferne Tropfstelle: tropft selten, jede mit eigenem Klang und Ort. */
interface DripSpot {
  period: number;
  freq: number;
  pan: number;
  gain: number;
  kind: 'puddle' | 'wood';
}

const DRIP_SPOTS: DripSpot[] = [
  { period: 11, freq: 620, pan: -0.5, gain: 0.05, kind: 'puddle' },
  { period: 17, freq: 420, pan: 0.45, gain: 0.05, kind: 'wood' },
];

/**
 * Generiertes Regengeräusch – keine Dateien, keine Lizenzfragen.
 *
 * Aufgebaut, wie man Regen am Fenster hört: Rauschen in drei Bändern (durch die Scheibe
 * gedämpft) mit langsam wechselnder Stärke, leises Prasseln auf dem Glas und vor allem viele
 * gedämpfte Tropfen auf dem Dach, die im Hintergrund bleiben. Einzelne Tropfstellen sind nur selten zu hören.
 */
export class RainSound extends Soundscape {
  protected start(bus: AudioNode): void {
    // Rauschbett: Fläche, Körper, tiefes Grollen; Scheibe und Raum nehmen die Höhen weg
    const bed = this.ctx.createGain();
    const glass = this.ctx.createBiquadFilter();
    glass.type = 'lowpass';
    glass.frequency.value = 6500;
    bed.connect(glass).connect(bus);
    this.layer(bed, 'bandpass', 3000, 0.075, 0.5);
    this.layer(bed, 'bandpass', 800, 0.13, 0.6);
    this.layer(bed, 'lowpass', 170, 0.13, 0.7);

    // Alles von Dach und Hof: dumpf durch die Decke, mit Raumklang weit weg gerückt
    const distant = this.ctx.createGain();
    const ceiling = this.ctx.createBiquadFilter();
    ceiling.type = 'lowpass';
    ceiling.frequency.value = 1900;
    const room = this.ctx.createConvolver();
    room.buffer = this.outdoorImpulse();
    const wet = this.ctx.createGain();
    wet.gain.value = 0.5;
    distant.connect(ceiling).connect(bus);
    ceiling.connect(room).connect(wet).connect(bus);

    // Der Regen wird in langen Wellen stärker und schwächer
    this.loop(
      (t) => {
        const strength = 0.65 + Math.random() * 0.55;
        bed.gain.setTargetAtTime(strength, t, 1.8);
        distant.gain.setTargetAtTime(strength, t, 1.8);
      },
      () => 3000 + Math.random() * 5000,
    );

    // Dach: dichte, leise Tropfen, die zu einem Teppich verschmelzen
    this.loop(
      (t) => this.tick(distant, t, 500 + Math.random() * 1300, 0.05 + Math.random() ** 3 * 0.2, (Math.random() - 0.5) * 1.8, 0.8),
      () => irregular(30),
    );

    // Prasseln: wenige, sehr leise, helle Einschläge auf dem Glas
    this.loop(
      (t) => this.tick(bed, t, 2200 + Math.random() * 4300, 0.02 + Math.random() ** 3 * 0.1, (Math.random() - 0.5) * 1.6),
      () => irregular(180),
    );

    // Tropfstellen: selten und ohne festen Takt
    for (const spot of DRIP_SPOTS) {
      this.loop(
        (t) => this.drip(distant, t, spot),
        () => spot.period * 1000 * (0.5 + Math.random()),
        Math.random() * spot.period * 1000,
      );
    }
  }

  private drip(out: AudioNode, t: number, spot: DripSpot): void {
    const f = spot.freq * (0.94 + Math.random() * 0.12);
    const g = spot.gain * (0.7 + Math.random() * 0.45);
    if (spot.kind === 'puddle') {
      this.bubble(out, t, f, g, spot.pan, 0.075);
    } else {
      // Holz, nasse Dielen: dumpfes Klopfen
      this.ping(out, t, f, g, spot.pan, 0.05);
      this.tick(out, t, 900, g * 0.7, spot.pan);
    }
  }

  /** Tropfen ins Wasser: eine Luftblase schwingt mit schnell steigender Tonhöhe. */
  private bubble(out: AudioNode, t: number, freq: number, gain: number, pan: number, length: number): void {
    const osc = this.ctx.createOscillator();
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.7, t + length);
    this.voice(osc, out, gain, pan, t, length);
  }

  private ping(out: AudioNode, t: number, freq: number, gain: number, pan: number, length: number): void {
    const osc = this.ctx.createOscillator();
    osc.frequency.value = freq;
    this.voice(osc, out, gain, pan, t, length);
  }
}
