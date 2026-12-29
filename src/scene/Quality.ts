import * as THREE from 'three';

/** Grafikstufen und ihre Zutaten. „Auto“ misst beim ersten Start, was der Rechner schafft. */
export type Quality = 'low' | 'medium' | 'high' | 'ultra';
export type QualityChoice = 'auto' | Quality;

export const QUALITIES: Quality[] = ['low', 'medium', 'high', 'ultra'];

export interface Tier {
  /** Glühen, Vignette und Filmkorn */
  film: boolean;
  /** Kontaktschatten: einfach (halbe Auflösung, im Stillstand wiederverwendet) oder fein */
  ao: 'off' | 'simple' | 'fine';
  /** Auflösung der Tiefenschärfe im Verhältnis zum Bild, 0 = aus */
  dof: number;
  /** Kantenlängen der Schattenkarten, 0 = kein Schatten */
  roomShadow: number;
  sunShadow: number;
  candleShadow: number;
  deskShadow: number;
  /** Mindestabstand der Schattenkarten in Bewegung (ms) */
  shadowGap: number;
  /** Kantenglättung; 0 = nach Pixelzahl */
  samples: number;
  dprCap: number;
  maxPixels: number;
  /** 8K-Aussichten und 4K-Tischholz */
  bigTextures: boolean;
  /** Metall und Lack spiegeln das echte Zimmer */
  reflections: boolean;
  /** Obergrenze der Bildrate */
  fps: number;
}

export const TIERS: Record<Quality, Tier> = {
  // Auch „niedrig“ nicht unter 1,5: Smartphones haben kleine, sehr dichte Displays
  low: { film: false, ao: 'off', dof: 0, roomShadow: 1024, sunShadow: 0, candleShadow: 0, deskShadow: 0, shadowGap: 100, samples: 0, dprCap: 1.5, maxPixels: 3_700_000, bigTextures: false, reflections: false, fps: 60 },
  medium: { film: true, ao: 'off', dof: 0, roomShadow: 1024, sunShadow: 0, candleShadow: 512, deskShadow: 0, shadowGap: 50, samples: 0, dprCap: 1.5, maxPixels: 3_700_000, bigTextures: true, reflections: false, fps: 60 },
  high: { film: true, ao: 'simple', dof: 0.5, roomShadow: 2048, sunShadow: 2048, candleShadow: 512, deskShadow: 0, shadowGap: 33, samples: 0, dprCap: 2, maxPixels: 5_800_000, bigTextures: true, reflections: true, fps: 60 },
  ultra: { film: true, ao: 'fine', dof: 1, roomShadow: 2048, sunShadow: 4096, candleShadow: 1024, deskShadow: 1024, shadowGap: 16, samples: 4, dprCap: 2, maxPixels: 8_300_000, bigTextures: true, reflections: true, fps: 144 },
};

/** Zeit des Benchmarks auf der Referenzkarte (RTX 4080) in ms */
const REF_MS = 1;
/** Bildzeit der Stufen auf der Referenzkarte in ms: fester Anteil und Anteil je Million Pixel, bei Nacht gemessen */
const REF_COST: Record<Exclude<Quality, 'low'>, { base: number; perMpx: number }> = {
  ultra: { base: 0.3, perMpx: 0.8 },
  high: { base: 0.4, perMpx: 0.45 },
  medium: { base: 0.3, perMpx: 0.3 },
};
/** So viel eines 60-Hz-Bildes darf eine Stufe brauchen: Der Rest ist Reserve für Browser und Lüfter */
const BUDGET_MS = 10;

/**
 * Misst die Rechenleistung der Grafikkarte mit einem einzigen kleinen Shader. Die Szene selbst in
 * mehreren Stufen zu messen, wäre genauer, dauerte beim ersten Start aber viele Sekunden, weil dafür
 * jedes Mal alle Shader neu entstehen. Irrt sich die Schätzung, greift später die Selbsthilfe.
 */
export function benchmark(renderer: THREE.WebGLRenderer): number {
  const gl = renderer.getContext();
  const target = new THREE.WebGLRenderTarget(1024, 1024, { type: THREE.HalfFloatType, depthBuffer: false });
  const material = new THREE.ShaderMaterial({
    depthTest: false,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vec3 p = vec3(vUv * 7.0, 0.3);
        for (int i = 0; i < 700; i++) p = abs(fract(p.yzx * 1.37 + sin(p) * 0.7) - 0.5) + p * 0.31;
        gl_FragColor = vec4(p, 1.0);
      }
    `,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(quad);
  const camera = new THREE.Camera();
  const pixel = new Float32Array(4);
  const run = () => {
    const t = performance.now();
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    // Erst das Auslesen wartet, bis die Karte wirklich fertig ist
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, pixel);
    return performance.now() - t;
  };
  run();
  let best = run();
  const until = performance.now() + 250;
  // Das schnellste Bild zählt: Die Karte taktet erst hoch, und anderes läuft nebenher
  while (performance.now() < until) best = Math.min(best, run());
  renderer.setRenderTarget(null);
  target.dispose();
  material.dispose();
  quad.geometry.dispose();
  return Math.round(best * 100) / 100;
}

/** Höchste Stufe, die nach dem Benchmark bei `pixels` Bildpunkten flüssig laufen sollte. */
export function suggest(ms: number, pixels: number): Quality {
  const slower = ms / REF_MS;
  for (const q of ['ultra', 'high', 'medium'] as const) {
    const mpx = Math.min(pixels, TIERS[q].maxPixels) / 1e6;
    if ((REF_COST[q].base + REF_COST[q].perMpx * mpx) * slower < BUDGET_MS) return q;
  }
  return 'low';
}

const KEY = 'schreibmaschine.gpu';
/** Danach wird neu gemessen: Treiber, Browser oder Karte können inzwischen andere sein. */
const MAX_AGE_MS = 14 * 24 * 3600 * 1000;

/** Früheres Messergebnis für diese Grafikkarte und Bildgröße; bleibt im Browser. */
export function loadMeasured(id: string): Quality | undefined {
  try {
    const m = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { id: string; q: Quality; at: number } | null;
    return m && m.id === id && Date.now() - m.at < MAX_AGE_MS && QUALITIES.includes(m.q) ? m.q : undefined;
  } catch {
    return undefined;
  }
}

/** `ms` ist das Ergebnis des Benchmarks, hilfreich bei der Fehlersuche. */
export function saveMeasured(id: string, q: Quality, ms?: number): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ id, q, ms, at: Date.now() }));
  } catch {
    /* Dann wird beim nächsten Start eben neu gemessen */
  }
}

export function forgetMeasured(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignorieren */
  }
}
