import * as THREE from 'three';
import { N8AOPostPass } from 'n8ao';
import type { Tier } from './Quality';
import {
  BloomEffect,
  DepthOfFieldEffect,
  EffectComposer,
  EffectPass,
  NoiseEffect,
  NormalPass,
  RenderPass,
  ToneMappingEffect,
  SMAAEffect,
  SSAOEffect,
  ToneMappingMode,
  VignetteEffect,
  BlendFunction,
} from 'postprocessing';

/** Kantenglättung nach Pixelzahl: Ab 1440p fallen die Treppen kaum auf, die Bandbreite sehr. */
const samplesFor = (renderer: THREE.WebGLRenderer, tier: Tier) => {
  if (tier.samples) return tier.samples;
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  return size.x * size.y >= 3_000_000 ? 2 : 4;
};

/**
 * Stärke der Unschärfe, bezogen auf 1080 Zeilen: So sieht sie in jeder Auflösung gleich aus.
 */
const BOKEH = 1.1;

/**
 * Filmischer Look: weiche Ferne, dezentes Glühen auf Chrom, Vignette, Filmkorn und ACES-Tonemapping.
 * Was davon läuft, bestimmt die Grafikstufe; Kantenglättung und Tonemapping sind immer dabei.
 */
export class PostFX {
  readonly composer: EffectComposer;
  private dof?: DepthOfFieldEffect;
  private normalPass?: NormalPass;
  private aoPass?: EffectPass;
  private fineAO?: N8AOPostPass;
  /** So viele Bilder lang müssen die Kontaktschatten noch neu berechnet werden. */
  private aoFrames = 2;

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, private readonly camera: THREE.PerspectiveCamera, private readonly focus: THREE.Vector3, private readonly tier: Tier) {
    this.composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType, multisampling: samplesFor(renderer, tier) });
    this.composer.addPass(new RenderPass(scene, camera));
    if (!tier.film) {
      this.composer.addPass(new EffectPass(camera, new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC })));
      return;
    }

    if (tier.ao === 'simple') this.addSimpleAO(scene, camera);
    else if (tier.ao === 'fine') this.addFineAO(scene, camera);
    if (tier.dof) this.addDof(camera);

    const bloom = new BloomEffect({ intensity: 0.35, luminanceThreshold: 0.9, luminanceSmoothing: 0.2, mipmapBlur: true, levels: 6 });
    const vignette = new VignetteEffect({ offset: 0.3, darkness: 0.55 });
    const noise = new NoiseEffect({ blendFunction: BlendFunction.OVERLAY, premultiply: false });
    noise.blendMode.opacity.value = 0.05;
    const tone = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC });
    this.composer.addPass(new EffectPass(camera, bloom, vignette, noise, tone));
    // Helles Fenster gegen dunkles Holz: Vor dem Tonemapping geglättete Kanten zeigen dort wieder Treppen
    if (tier.ao !== 'off') this.composer.addPass(new EffectPass(camera, new SMAAEffect()));
  }

  /** Feine Kontaktschatten in voller Auflösung (Stufe „Ultra“, Maße in cm). */
  private addFineAO(scene: THREE.Scene, camera: THREE.PerspectiveCamera): void {
    const pass = (this.fineAO = new N8AOPostPass(scene, camera, 1, 1));
    const c = pass.configuration;
    // Dampf, Staub und Glas schreiben keine Tiefe; ein Zusatzdurchlauf für sie lohnt nicht
    c.transparencyAware = false;
    // Es folgen weitere Pässe: Die Farben müssen linear bleiben
    c.gammaCorrection = false;
    c.aoRadius = 5;
    c.distanceFalloff = 1;
    c.intensity = 2.6;
    c.aoSamples = 16;
    c.denoiseSamples = 8;
    c.denoiseRadius = 8;
    this.composer.addPass(pass);
  }

  /** Einfache Kontaktschatten (Stufe „Hoch“). */
  private addSimpleAO(scene: THREE.Scene, camera: THREE.PerspectiveCamera): void {
    // Kontaktschatten (Maße in cm). Reine Lichteffekte ohne Tiefe (Flamme, Staub, Regen) zählen nicht als Oberfläche.
    // Halbe Auflösung: Die Schatten werden ohnehin weich gezeichnet
    const normalPass = (this.normalPass = new NormalPass(scene, camera, { resolutionScale: 0.5 }));
    // Das Blatt ist doppelseitig, das Ersatzmaterial dieses Passes nicht: Ohne DoubleSide fehlte es
    // hier, und die Kontaktschatten zeichneten die Vorhangfalten dahinter aufs Papier.
    const normals = (normalPass as unknown as { renderPass: { overrideMaterial: THREE.Material } }).renderPass.overrideMaterial;
    normals.side = THREE.DoubleSide;
    const renderNormals = normalPass.render.bind(normalPass);
    normalPass.render = (...args) => {
      // Steht alles still, gilt das letzte Ergebnis weiter
      if (this.aoFrames <= 0) return;
      const hidden: THREE.Object3D[] = [];
      scene.traverseVisible((o) => {
        const mat = (o as THREE.Mesh).material as THREE.Material | undefined;
        if (mat && mat.depthWrite === false) hidden.push(o);
      });
      hidden.forEach((o) => (o.visible = false));
      renderNormals(...args);
      hidden.forEach((o) => (o.visible = true));
    };
    this.composer.addPass(normalPass);
    const ssao = new SSAOEffect(camera, normalPass.texture, {
      blendFunction: BlendFunction.MULTIPLY,
      samples: 9,
      rings: 3,
      radius: 0.045,
      intensity: 1.6,
      luminanceInfluence: 0.55,
      worldDistanceThreshold: 110,
      worldDistanceFalloff: 25,
      worldProximityThreshold: 2.2,
      worldProximityFalloff: 0.6,
      resolutionScale: 0.5,
    });
    const updateAO = ssao.update.bind(ssao);
    ssao.update = (...args) => {
      if (this.aoFrames <= 0) return;
      this.aoFrames--;
      updateAO(...args);
    };
    this.aoPass = new EffectPass(camera, ssao);
    this.composer.addPass(this.aoPass);

  }

  /** Tiefenschärfe nur nach hinten: Tasten, Maschine und Tisch bleiben immer scharf. */
  private addDof(camera: THREE.PerspectiveCamera): void {
    const dof = (this.dof = new DepthOfFieldEffect(camera, { focusRange: 100, bokehScale: 1, resolutionScale: this.tier.dof }));
    dof.target = this.focus;
    const coc = dof.cocMaterial;
    const both = 'smoothstep(0.0,focusRange,abs(signedDistance))';
    // Ändert die Bibliothek ihren Shader, fiele die Unschärfe still auf das alte Verhalten zurück
    if (!coc.fragmentShader.includes(both)) console.warn('Tiefenschärfe: Shader der Bibliothek hat sich geändert');
    // Erst ein gutes Stück hinter dem Blatt beginnt es weich zu werden, ganz weich ist nur die Landschaft
    coc.fragmentShader = coc.fragmentShader.replace(both, 'smoothstep(0.35*focusRange,4.5*focusRange,signedDistance)');
    this.composer.addPass(new EffectPass(camera, dof));
  }

  /** Kamera oder Maschine haben sich bewegt: Kontaktschatten neu berechnen. */
  touch(): void {
    // Zwei Bilder: Das zweite sieht die Tiefe des letzten Standes
    this.aoFrames = 2;
  }

  setAO(on: boolean): void {
    if (this.fineAO) this.fineAO.enabled = on;
    if (!this.normalPass || !this.aoPass) return;
    this.normalPass.enabled = on;
    this.aoPass.enabled = on;
    this.touch();
  }

  setSize(w: number, h: number): void {
    this.composer.setSize(w, h);
    this.composer.multisampling = samplesFor(this.composer.getRenderer(), this.tier);
    if (this.dof) {
      const lines = this.composer.getRenderer().getDrawingBufferSize(new THREE.Vector2()).y * this.tier.dof;
      this.dof.bokehScale = (BOKEH * lines) / 540;
    }
    this.touch();
  }

  render(dt: number): void {
    // Der Übergang wächst mit dem Abstand: Nah am Blatt wird schon das Zimmer weich
    if (this.dof) this.dof.cocMaterial.focusRange = this.camera.position.distanceTo(this.focus);
    this.composer.render(dt);
  }

  dispose(): void {
    this.composer.dispose();
  }
}
