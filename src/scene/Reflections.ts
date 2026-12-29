import * as THREE from 'three';

/** Mindestabstand zweier Aufnahmen: Beim Wechsel zur Nacht genügen ein paar Zwischenstände. */
const MIN_GAP_MS = 600;

/**
 * Nimmt das Zimmer einmal rundum auf und gibt es Chrom, Messing und Lack zum Spiegeln: Fenster,
 * Aussicht und Lampe stehen dann wirklich im Metall. Aufgenommen wird nur, wenn sich am Licht oder
 * an der Aussicht etwas geändert hat; pro Bild kostet das nichts.
 */
export class Reflections {
  private readonly cube = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType });
  private readonly camera = new THREE.CubeCamera(1, 400, this.cube);
  private pmrem: THREE.PMREMGenerator;
  private baked?: THREE.WebGLRenderTarget;
  private dirty = true;
  private last = -Infinity;
  private on = false;

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    private readonly scene: THREE.Scene,
    private readonly materials: THREE.MeshStandardMaterial[],
    /** Steht selbst im Weg und soll nicht in der eigenen Spiegelung auftauchen */
    private readonly hidden: THREE.Object3D[],
    at: THREE.Vector3,
  ) {
    this.camera.position.copy(at);
    this.pmrem = new THREE.PMREMGenerator(renderer);
    // Nach einem verlorenen WebGL-Kontext ist die Aufnahme leer
    renderer.domElement.addEventListener('webglcontextrestored', () => {
      this.baked = undefined;
      this.pmrem = new THREE.PMREMGenerator(renderer);
      this.apply();
      this.dirty = true;
    });
  }

  setOn(on: boolean): void {
    if (on === this.on) return;
    this.on = on;
    this.dirty = on;
    if (!on) {
      this.apply();
      this.baked?.dispose();
      this.baked = undefined;
    }
  }

  touch(): void {
    this.dirty = true;
  }

  update(now: number): void {
    if (!this.on || !this.dirty || now - this.last < MIN_GAP_MS) return;
    this.dirty = false;
    this.last = now;
    const visible = this.hidden.map((o) => o.visible);
    this.hidden.forEach((o) => (o.visible = false));
    this.camera.update(this.renderer, this.scene);
    this.hidden.forEach((o, i) => (o.visible = visible[i]));
    this.baked = this.pmrem.fromCubemap(this.cube.texture, this.baked);
    this.apply();
  }

  private apply(): void {
    const tex = this.on && this.baked ? this.baked.texture : null;
    for (const m of this.materials) {
      if (m.envMap === tex) continue;
      m.envMap = tex;
      m.needsUpdate = true;
    }
  }
}
