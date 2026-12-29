import * as THREE from 'three';
import { animator, ease, type TweenHandle } from '../animation/Tweens';
import { rng } from '../paper/InkCanvas';
import { mergeStatic } from './merge';

let glowTex: THREE.Texture | undefined;
/** Weicher, runder Lichthof für Kerze, Lichterkette und Dampf. */
export function softTexture(): THREE.Texture {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.45)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  glowTex = new THREE.CanvasTexture(c);
  glowTex.colorSpace = THREE.SRGBColorSpace;
  return glowTex;
}

const shadowed = <T extends THREE.Object3D>(o: T): T => {
  o.traverse((c) => {
    if ((c as THREE.Mesh).isMesh) c.castShadow = c.receiveShadow = true;
  });
  return o;
};

const FLAME_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uPower;
  varying vec2 vUv;
  void main() {
    float y = vUv.y;
    float x = (vUv.x - 0.5) * 2.0;
    // Die Spitze tanzt, am Docht steht die Flamme still
    x += (sin(uTime * 5.3) * 0.09 + sin(uTime * 11.7 + 1.5) * 0.05) * y * y * 1.6;
    // Tropfenform: unten rund, nach oben lang ausgezogen
    float w = 0.78 * smoothstep(0.0, 0.24, y) * pow(max(1.0 - y, 0.0), 0.8) * (1.0 + 0.5 * y);
    float d = abs(x) / max(w, 0.001);
    float body = smoothstep(1.0, 0.45, d) * smoothstep(0.0, 0.1, y);
    vec3 col = mix(vec3(1.0, 0.42, 0.08), vec3(1.0, 0.84, 0.5), smoothstep(0.95, 0.3, d) * smoothstep(1.0, 0.55, y));
    // Am Docht durchsichtig und dunkler, darunter ein blauer Saum
    float wick = smoothstep(0.34, 0.1, y) * smoothstep(0.7, 0.0, d);
    body *= 1.0 - 0.6 * wick;
    col = mix(vec3(0.14, 0.24, 0.8), col, smoothstep(0.05, 0.2, y));
    gl_FragColor = vec4(col * body * uPower, body);
    #include <colorspace_fragment>
  }
`;

const CANDLE = { bottom: 4.2, height: 9.6, radius: 1.12 };

/** Schlanke Kerze aus einem Stück: Der Rand ist ungleich geschmolzen, Wachs läuft in Nasen herab. */
function waxGeometry(seed: number): THREE.BufferGeometry {
  const r = rng(seed);
  const { height: H, radius: R } = CANDLE;
  const drips = Array.from({ length: 9 }, () => ({ a: r() * Math.PI * 2, len: 0.8 + r() ** 2 * 5.5, w: 0.13 + r() * 0.12, h: 0.12 + r() * 0.14 }));
  const geo = new THREE.CylinderGeometry(R * 0.94, R, H, 72, 72, true);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const a = Math.atan2(pos.getX(i), pos.getZ(i));
    const y = pos.getY(i);
    const down = H / 2 - y;
    let out = 0;
    for (const d of drips) {
      const da = Math.abs(((a - d.a + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      // Nach unten schmaler, am Ende ein dicker Tropfen
      const bulb = Math.exp(-(((down - d.len) / 0.3) ** 2));
      const run = THREE.MathUtils.smoothstep(d.len + 0.35 - down, 0, 0.35);
      out = Math.max(out, d.h * (run * 0.75 + bulb * 0.6) * Math.exp(-((da / (d.w * (1 + bulb * 0.35))) ** 2)));
    }
    // Die Schulter ist weich gerundet
    const round = down < 0.35 ? 0.16 * (1 - down / 0.35) ** 2 : 0;
    const rad = Math.hypot(pos.getX(i), pos.getZ(i)) + out - round;
    const rim = THREE.MathUtils.smoothstep(y, H / 2 - 1.2, H / 2) * (0.16 * Math.sin(a + 0.6) + 0.07 * Math.sin(a * 3 + 1));
    pos.setXYZ(i, Math.sin(a) * rad, y + rim, Math.cos(a) * rad);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Kerze im Kammerleuchter: Messingteller mit Fingerring, gedrechselter Schaft, Tropfkranz. Ursprung = Tischplatte. */
export class Candle {
  readonly group = new THREE.Group();
  readonly light = new THREE.PointLight('#ffb066', 0, 170, 1.6);
  private readonly flame: THREE.Mesh;
  private readonly glow: THREE.Sprite;
  private readonly wax: THREE.MeshPhysicalMaterial;
  private readonly uniforms = { uTime: { value: 0 }, uPower: { value: 3.2 } };
  private night = 0;
  private time = 0;
  private readonly smoke: { s: THREE.Sprite; phase: number }[] = [];
  /** Sekunden seit dem Auspusten; negativ = kein Rauch */
  private smokeAge = -1;
  private flameY = 0;
  /** Ruhige Bewegung: Die Flamme steht fast still und das Licht zuckt nicht. */
  calm = false;

  constructor() {
    const brass = new THREE.MeshStandardMaterial({ color: '#b08a45', metalness: 1, roughness: 0.32 });
    const turned = (pts: number[][]) => new THREE.Mesh(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 56), brass);
    // Teller mit gerolltem Rand
    this.group.add(turned([[0, 0], [4.5, 0], [5.0, 0.25], [5.35, 0.85], [5.45, 1.05], [5.38, 1.2], [5.22, 1.16], [5.05, 0.9], [4.5, 0.42], [1.7, 0.38], [1.5, 0.5]]));
    // Schaft mit Wulst und Kehle, darauf Tropfkranz und Tülle
    this.group.add(turned([[1.5, 0.45], [1.3, 0.75], [0.72, 1.05], [0.6, 1.35], [0.95, 1.7], [1.05, 1.95], [0.95, 2.2], [0.6, 2.5], [0.62, 2.8], [1.0, 3.1], [1.9, 3.3], [2.25, 3.5], [2.28, 3.62], [2.15, 3.62], [1.5, 3.5], [1.32, 3.6], [1.3, 4.7], [1.42, 4.82], [1.4, 4.95], [1.18, 4.95], [1.16, 4.3], [0, 4.3]]));
    // Fingerring seitlich am Teller, mit Daumenplatte
    const loop = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.2, 12, 40), brass);
    loop.position.set(6.3, 1.75, 0);
    const thumb = new THREE.Mesh(new THREE.SphereGeometry(0.75, 20, 12), brass);
    thumb.scale.set(1.25, 0.18, 0.8);
    thumb.position.set(5.95, 2.95, 0);
    thumb.rotation.z = 0.12;
    const grip = new THREE.Group();
    grip.add(loop, thumb);
    grip.rotation.y = -0.75;
    this.group.add(grip);

    // Wachs: Verlauf nach oben als Emissive – das Licht scheint durch die Kerze
    const c = document.createElement('canvas');
    c.width = 4;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    const grad = ctx.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, '#ffb060');
    grad.addColorStop(0.28, '#8f4a1c');
    grad.addColorStop(0.7, '#000');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 4, 128);
    const emissiveMap = new THREE.CanvasTexture(c);
    emissiveMap.colorSpace = THREE.SRGBColorSpace;
    this.wax = new THREE.MeshPhysicalMaterial({ color: '#f2e6cf', roughness: 0.55, sheen: 0.4, emissive: '#ffffff', emissiveMap, emissiveIntensity: 0 });
    const { bottom, height: H, radius: R } = CANDLE;
    const candle = new THREE.Mesh(waxGeometry(77), this.wax);
    candle.position.y = bottom + H / 2;
    // Die Naht der Mantelfläche zeigt zum Fenster
    candle.rotation.y = Math.PI;
    this.group.add(candle);
    const top = bottom + H;

    // Mulde mit flüssigem Wachs
    const pool = new THREE.Mesh(new THREE.CircleGeometry(R * 0.95, 32), new THREE.MeshPhysicalMaterial({ color: '#f6dcae', roughness: 0.12, clearcoat: 1 }));
    pool.rotation.x = -Math.PI / 2;
    pool.position.y = top - 0.24;
    this.group.add(pool);
    const bend = new THREE.CatmullRomCurve3([new THREE.Vector3(0, top - 0.3, 0), new THREE.Vector3(0.02, top + 0.25, 0), new THREE.Vector3(0.16, top + 0.62, 0.03)]);
    this.group.add(new THREE.Mesh(new THREE.TubeGeometry(bend, 10, 0.065, 8), new THREE.MeshStandardMaterial({ color: '#191411', roughness: 1 })));
    shadowed(this.group);

    this.flame = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 3.9),
      new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: FLAME_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    );
    this.flame.position.y = top + 2.0;
    this.flame.castShadow = false;
    this.flame.visible = false;

    this.glow = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: softTexture(), color: '#ff9a42', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.5 }),
    );
    this.glow.position.y = top + 1.6;
    this.glow.visible = false;

    this.light.position.y = top + 3.2;
    this.light.shadow.mapSize.setScalar(512);
    this.light.shadow.camera.near = 1;
    this.light.shadow.camera.far = 140;
    this.light.shadow.bias = -0.002;
    this.light.shadow.normalBias = 0.05;
    this.flameY = this.flame.position.y;
    this.group.add(this.flame, this.glow, this.light);

    for (let i = 0; i < 22; i++) {
      const puff = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTexture(), color: '#5e5a56', transparent: true, depthWrite: false, opacity: 0 }));
      puff.position.y = top + 1;
      puff.visible = false;
      this.smoke.push({ s: puff, phase: i / 22 });
      this.group.add(puff);
    }
    mergeStatic(this.group);
  }

  setNight(n: number): void {
    // Beim Übergang zum Tag wird die Kerze ausgepustet: Die Flamme ist weg, der Docht raucht nach
    if (this.night >= 0.3 && n < 0.3) this.smokeAge = 0;
    this.night = n;
    const lit = n > 0.02;
    this.flame.visible = lit;
    this.glow.visible = lit;
    // Ein unsichtbares Licht kostet nichts, eines mit Stärke 0 rechnet in jedem Pixel mit
    this.light.visible = lit;
    if (!lit) this.light.intensity = 0;
    this.wax.emissiveIntensity = n * 0.75;
    // Flamme wächst beim Anzünden vom Docht aus
    const size = Math.min(1, n * 1.4);
    this.flame.scale.set(0.5 + size * 0.5, Math.max(size, 0.01), 1);
    this.flame.position.y = this.flameY - (1 - size) * 2.05;
  }

  private updateSmoke(dt: number): void {
    if (this.smokeAge < 0) return;
    this.smokeAge += dt;
    const alive = this.smokeAge < 5;
    const strength = Math.max(0, 1 - this.smokeAge / 5);
    for (const p of this.smoke) {
      const f = (this.smokeAge * 0.32 + p.phase) % 1;
      p.s.visible = alive;
      // Dünner Faden, der sich nach oben kräuselt und auffächert
      p.s.position.x = Math.sin(f * 8 + this.smokeAge * 1.5) * f * 1.5;
      p.s.position.z = Math.cos(f * 6 + this.smokeAge) * f * 0.7;
      p.s.position.y = CANDLE.bottom + CANDLE.height + 0.6 + f * 15;
      p.s.scale.setScalar(0.55 + f * 2.6);
      (p.s.material as THREE.SpriteMaterial).opacity = strength * (1 - f) ** 1.2 * Math.min(1, f * 12);
    }
    if (!alive) this.smokeAge = -1;
  }

  update(dt: number, camera: THREE.Camera): void {
    this.time += this.calm ? dt * 0.2 : dt;
    const t = this.time;
    this.uniforms.uTime.value = t;
    this.updateSmoke(dt);
    if (this.night <= 0.02) return;
    // Überlagerte Schwingungen plus seltenes Aufflackern
    const flick = this.calm ? 0.92 : 0.86 + 0.08 * Math.sin(t * 9.1) + 0.05 * Math.sin(t * 17.3 + 1) + 0.04 * Math.sin(t * 31.7) + 0.1 * Math.max(0, Math.sin(t * 1.3)) ** 12;
    this.light.intensity = 620 * this.night * flick;
    this.light.position.x = this.calm ? 0 : Math.sin(t * 11) * 0.14;
    this.light.position.z = this.calm ? 0 : Math.cos(t * 13) * 0.14;
    const size = 15 * flick;
    this.glow.scale.set(size, size, 1);
    (this.glow.material as THREE.SpriteMaterial).opacity = 0.42 * this.night * flick;
    this.uniforms.uPower.value = 3.2 * this.night;
    // Flamme dreht sich nur um die Hochachse zur Kamera
    const p = this.group.position;
    this.flame.rotation.y = Math.atan2(camera.position.x - p.x, camera.position.z - p.z);
  }
}

const LAMP_SCALE = 0.72;

/**
 * Bankerlampe, wie sie seit den 1910er-Jahren auf Schreibtischen steht: Messingfuß, geschwungener
 * Stab und liegender Schirm aus grünem, innen weißem Glas.
 * Ursprung = Tischplatte; `aim` ist der Zielpunkt relativ dazu. Schatten wirft sie nur in der Stufe
 * „Ultra“: Das ist eine weitere teure Schattenkarte, sonst führt nachts die Kerze die Schatten.
 */
export class DeskLamp {
  readonly group = new THREE.Group();
  /** Mitte des Schirms relativ zum Ursprung */
  readonly head: THREE.Vector3;
  readonly light: THREE.SpotLight;
  private readonly bulb = new THREE.MeshBasicMaterial({ color: '#6d6357', toneMapped: false });
  private readonly glass = new THREE.MeshStandardMaterial({ color: '#124f35', roughness: 0.16, metalness: 0.1, emissive: '#3fae6c', emissiveIntensity: 0 });
  private readonly opal = new THREE.MeshStandardMaterial({ color: '#f3e8cf', roughness: 0.5, side: THREE.BackSide, emissive: '#ffd9a0', emissiveIntensity: 0 });
  private readonly glow: THREE.Sprite;
  private power = 0;
  private night = 0;
  private tween?: TweenHandle;

  constructor(aim: THREE.Vector3) {
    // Alle Maße unten sind die eines großen Originals; im Bild steht sie etwas kleiner
    const body = new THREE.Group();
    body.scale.setScalar(LAMP_SCALE);
    const brass = new THREE.MeshStandardMaterial({ color: '#b08a45', metalness: 1, roughness: 0.32 });
    const profile = (pts: number[][]) => pts.map(([x, y]) => new THREE.Vector2(x, y));

    // Gestufter Fuß
    body.add(new THREE.Mesh(new THREE.LatheGeometry(profile([[0, 0], [7, 0], [7.2, 0.35], [6.6, 0.95], [4.3, 1.5], [2.3, 2.2], [1.1, 3.3], [0.65, 4.4], [0, 4.4]]), 48), brass));

    // Stab: gerade hoch, dann im Bogen zur Mitte des Schirms
    const toward = new THREE.Vector3(aim.x, 0, aim.z).normalize();
    const over = (reach: number, y: number) => toward.clone().multiplyScalar(reach).setY(y);
    const center = over(5.5, 29);
    this.head = center.clone().multiplyScalar(LAMP_SCALE);
    const stem = new THREE.CatmullRomCurve3([over(0, 4), over(0, 16), over(0, 26), over(0.7, 30), over(3, 32.6), over(5.5, 32.3), center.clone().setY(30.5)]);
    body.add(new THREE.Mesh(new THREE.TubeGeometry(stem, 48, 0.42, 10), brass));
    for (const y of [9, 20]) {
      const collar = new THREE.Mesh(new THREE.LatheGeometry(profile([[0.42, -0.8], [0.72, -0.5], [0.85, 0], [0.72, 0.5], [0.42, 0.8]]), 20), brass);
      collar.position.y = y;
      body.add(collar);
    }

    // Schirm: liegender Halbzylinder, schräg zum Tisch und leicht zum Papier geneigt
    const LENGTH = 22;
    const R = 5.4;
    const shade = new THREE.Group();
    shade.position.copy(center);
    // Der Schirm dreht sich in der Schelle: lang von links nach rechts, damit er von vorn gut aussieht
    shade.rotation.set(-0.3, 0.65, 0, 'YXZ');
    const half = (radius: number, mat: THREE.Material) => {
      const geo = new THREE.CylinderGeometry(radius, radius, LENGTH, 40, 1, true, 0, Math.PI);
      geo.rotateZ(Math.PI / 2);
      geo.scale(1, 0.86, 1);
      return new THREE.Mesh(geo, mat);
    };
    shade.add(half(R, this.glass), half(R - 0.14, this.opal));
    for (const side of [-1, 1]) {
      // Stirnseiten aus Glas mit Messingrand
      const cap = new THREE.CircleGeometry(R, 32, 0, Math.PI);
      cap.scale(1, 0.86, 1);
      cap.rotateY((side * Math.PI) / 2);
      const end = new THREE.Mesh(cap, this.glass);
      end.position.x = (side * LENGTH) / 2;
      const rimGeo = new THREE.TorusGeometry(R, 0.2, 8, 32, Math.PI);
      rimGeo.scale(1, 0.86, 1);
      rimGeo.rotateY(Math.PI / 2);
      const rim = new THREE.Mesh(rimGeo, brass);
      rim.position.x = (side * LENGTH) / 2;
      const edge = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, LENGTH, 10), brass);
      edge.rotation.z = Math.PI / 2;
      edge.position.z = side * R;
      shade.add(end, rim, edge);
    }
    // Messingschelle oben, an ihr hängt der Schirm
    const clampGeo = new THREE.TorusGeometry(R + 0.06, 0.34, 8, 32, Math.PI);
    clampGeo.scale(1, 0.86, 1);
    clampGeo.rotateY(Math.PI / 2);
    shade.add(new THREE.Mesh(clampGeo, brass));
    // Längliche Soffittenbirne im Schirm
    const bulb = new THREE.Mesh(new THREE.CapsuleGeometry(0.85, 9, 6, 14), this.bulb);
    bulb.rotation.z = Math.PI / 2;
    bulb.position.y = 1.5;
    shade.add(bulb);
    body.add(shade);

    // Zugkette mit Messingperle hängt senkrecht unter dem Schirm
    const pull = new THREE.Vector3(4.5, 0.2, 1.8).applyEuler(shade.rotation).add(center);
    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 5.5, 5), brass);
    chain.position.copy(pull).setY(pull.y - 2.75);
    const bead = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 10), brass);
    bead.position.copy(pull).setY(pull.y - 5.7);
    body.add(chain, bead);
    shadowed(body);
    bulb.castShadow = false;
    mergeStatic(body);
    this.group.add(body);

    const lightAt = this.head.clone().setY(this.head.y - 1);
    this.light = new THREE.SpotLight('#ffb878', 0, 150, Math.PI / 4.2, 0.6, 1.6);
    this.light.position.copy(lightAt);
    this.light.target.position.copy(aim);
    // Wirft nur in der Stufe „Ultra“ Schatten; der eigene Schirm liegt vor der nahen Ebene
    this.light.shadow.camera.near = 10;
    this.light.shadow.camera.far = 150;
    // Kein Versatz entlang der Normalen: Vorn und am Blattende zeigt das Papier in entgegengesetzte
    // Richtungen, eine Seite schöbe sich damit in den eigenen Schatten
    this.light.shadow.bias = -0.005;
    this.light.shadow.normalBias = 0;
    this.light.shadow.radius = 2.5;
    this.light.shadow.autoUpdate = false;
    this.group.add(this.light, this.light.target);

    this.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTexture(), color: '#ffb066', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 }));
    this.glow.position.copy(lightAt);
    this.glow.scale.setScalar(20);
    this.glow.visible = false;
    this.group.add(this.glow);
  }

  /** Schaltet mit kurzem Aufglühen wie eine Glühbirne. */
  setOn(on: boolean, animate = true): void {
    this.tween?.cancel();
    const to = on ? 1 : 0;
    if (!animate) return this.apply(to);
    const from = this.power;
    this.tween = animator.add({ duration: on ? 0.35 : 0.2, ease: ease.outQuad, onUpdate: (t) => this.apply(from + (to - from) * t) });
  }

  setNight(n: number): void {
    this.night = n;
    this.apply(this.power);
  }

  private apply(p: number): void {
    this.power = p;
    // Auch am Tag ein deutlicher warmer Kegel auf dem Tisch, nachts das Leselicht
    this.light.intensity = p * (1150 + 150 * this.night);
    this.light.visible = p > 0.005;
    this.glass.emissiveIntensity = p * (0.12 + 0.5 * this.night);
    this.opal.emissiveIntensity = p * (0.25 + 1 * this.night);
    this.bulb.color.set('#6d6357').lerp(new THREE.Color(3, 2.1, 1.2), p);
    this.glow.visible = p > 0.01;
    (this.glow.material as THREE.SpriteMaterial).opacity = p * (0.08 + 0.3 * this.night);
  }
}

/** Aufsteigender Dampf über der Tasse. Ursprung = Kaffeeoberfläche. */
export class Steam {
  readonly group = new THREE.Group();
  private readonly puffs: { s: THREE.Sprite; phase: number; drift: number }[] = [];
  private time = 0;

  constructor() {
    const r = rng(5);
    for (let i = 0; i < 7; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTexture(), color: '#ffffff', transparent: true, depthWrite: false, opacity: 0 }));
      this.puffs.push({ s, phase: i / 7, drift: r() * Math.PI * 2 });
      this.group.add(s);
    }
  }

  update(dt: number): void {
    this.time += dt;
    for (const p of this.puffs) {
      const f = (this.time * 0.14 + p.phase) % 1;
      p.s.position.set(Math.sin(f * 5 + p.drift) * (0.4 + f * 1.6), f * 15, Math.cos(f * 4 + p.drift) * f);
      p.s.scale.setScalar(1.8 + f * 5.5);
      (p.s.material as THREE.SpriteMaterial).opacity = 0.13 * Math.sin(Math.PI * f) ** 1.5;
    }
  }
}

/** Lichterkette in zwei Bögen; nachts leuchten die Birnchen samt Lichthof. */
export class FairyLights {
  readonly group = new THREE.Group();
  private readonly bulbs: THREE.InstancedMesh;
  private readonly glow: THREE.PointsMaterial;
  private readonly bulbMat = new THREE.MeshBasicMaterial({ color: '#6b5a42', toneMapped: false });
  readonly fill = new THREE.PointLight('#ffb36b', 0, 110, 1.5);

  constructor(x0: number, x1: number, y: number, z: number) {
    const pts: THREE.Vector3[] = [];
    const N = 34;
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const swag = Math.sin(t * Math.PI * 2 % Math.PI) * 4.5;
      pts.push(new THREE.Vector3(x0 + (x1 - x0) * t, y - swag, z));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const wire = new THREE.Mesh(new THREE.TubeGeometry(curve, 120, 0.07, 5), new THREE.MeshStandardMaterial({ color: '#2a2622', roughness: 0.8 }));
    this.group.add(wire);

    this.bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.42, 10, 8), this.bulbMat, N - 1);
    const m = new THREE.Matrix4();
    const pos = new Float32Array((N - 1) * 3);
    for (let i = 1; i < N; i++) {
      m.makeTranslation(pts[i].x, pts[i].y - 0.45, pts[i].z);
      this.bulbs.setMatrixAt(i - 1, m);
      pos.set([pts[i].x, pts[i].y - 0.45, pts[i].z + 0.3], (i - 1) * 3);
    }
    this.group.add(this.bulbs);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.glow = new THREE.PointsMaterial({ map: softTexture(), color: '#ffb066', size: 5.5, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    this.group.add(new THREE.Points(geo, this.glow));

    this.fill.position.set((x0 + x1) / 2, y - 6, z + 8);
    this.group.add(this.fill);
  }

  setNight(n: number): void {
    const dim = new THREE.Color('#6b5a42');
    this.bulbMat.color.copy(dim).lerp(new THREE.Color(2.6, 1.7, 0.85), n);
    this.glow.opacity = 0.85 * n;
    this.glow.visible = n > 0.02;
    this.fill.intensity = 170 * n;
    this.fill.visible = n > 0.02;
  }
}

/** Feines Leinengewebe als Bump-Map für die Vorhänge. */
function linenWeave(): THREE.CanvasTexture {
  const r = rng(5);
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, S, S);
  // Kett- und Schussfäden mit leicht wechselnder Dicke; Slubs machen das Gewebe unregelmäßig
  for (let i = 0; i < S; i += 2) {
    const v = 95 + r() * 90;
    ctx.fillStyle = `rgba(${v},${v},${v},0.55)`;
    ctx.fillRect(i, 0, 1, S);
    const u = 95 + r() * 90;
    ctx.fillStyle = `rgba(${u},${u},${u},0.55)`;
    ctx.fillRect(0, i, S, 1);
  }
  for (let i = 0; i < 60; i++) {
    ctx.fillStyle = 'rgba(205,205,205,0.5)';
    ctx.fillRect(r() * S, r() * S, 8 + r() * 26, 1);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

/** Stoff der Vorhänge; Falten schattieren sich über Vertexfarben, weil der Stoff keine Schatten empfängt. */
export function curtainMaterial(color: string): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.96,
    side: THREE.DoubleSide,
    vertexColors: true,
    bumpMap: linenWeave(),
    bumpScale: 0.25,
  });
}

/** Schwerer Vorhang in tiefen, fast senkrechten Falten. Ursprung = obere Mitte, hängt nach unten. */
export function buildCurtainGeometry(width: number, height: number, seed: number): THREE.BufferGeometry {
  const r = rng(seed);
  const geo = new THREE.PlaneGeometry(width, height, 128, 36);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const PLEATS = 8;
  const ph = r() * 6;
  const ph2 = r() * 6;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const t = 1 - (pos.getY(i) + height / 2) / height;
    const u = x / width + 0.5;
    // Falten laufen nicht ganz parallel und werden nach unten tiefer
    const theta = u * Math.PI * 2 * PLEATS + Math.sin(u * 7 + ph) * 0.8 + Math.sin(t * 2.2 + u * 9 + ph2) * 0.3;
    const depth = 0.65 + t * 0.55;
    const z = Math.sin(theta) * depth + Math.sin(theta * 2.3 + t * 2 + ph) * depth * 0.2 + Math.sin(u * 4 + ph2) * 0.4;
    pos.setZ(i, z + depth);
    const valley = 0.5 + 0.5 * Math.sin(theta);
    const shade = 0.55 + 0.45 * valley ** 0.7;
    colors[i * 3] = colors[i * 3 + 1] = colors[i * 3 + 2] = shade;
    uv.setXY(i, u * (width / 5), t * (height / 5));
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.translate(0, -height / 2, 0);
  geo.computeVertexNormals();
  return geo;
}

/** Becher mit Bleistiften. Ursprung = Tischplatte. */
export function buildPencilCup(seed: number): THREE.Group {
  const r = rng(seed);
  const g = new THREE.Group();
  const cup = new THREE.Mesh(
    new THREE.CylinderGeometry(3.3, 3.1, 9, 32, 1, true),
    new THREE.MeshStandardMaterial({ color: '#3d4a43', roughness: 0.6, side: THREE.DoubleSide }),
  );
  cup.position.y = 4.5;
  const bottom = new THREE.Mesh(new THREE.CircleGeometry(3.1, 32), new THREE.MeshStandardMaterial({ color: '#2a332e' }));
  bottom.rotation.x = -Math.PI / 2;
  bottom.position.y = 0.3;
  g.add(cup, bottom);
  const paints = ['#d8a53a', '#b5402f', '#2f5c86', '#d8a53a', '#2d6b49', '#1e1e1e'];
  const wood = new THREE.MeshStandardMaterial({ color: '#d9b98a', roughness: 0.8 });
  paints.forEach((color, i) => {
    const pencil = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 15, 6), new THREE.MeshStandardMaterial({ color, roughness: 0.45 }));
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.34, 1.1, 6), wood);
    tip.position.y = 8.05;
    pencil.add(body, tip);
    const a = (i / paints.length) * Math.PI * 2 + r();
    pencil.position.set(Math.cos(a) * 1.5, 7.8, Math.sin(a) * 1.5);
    pencil.rotation.set(Math.sin(a) * 0.2, r() * 3, -Math.cos(a) * 0.2);
    g.add(pencil);
  });
  return shadowed(g);
}

/** Ein angefangenes Manuskript: x = überschriebene Zeile wie an der echten Maschine. */
const MANUSCRIPT = {
  de: { title: 'KAPITEL 1', lines: [['Es war eine dunkle und', true], ['stürmische Nacht.', true], ['', false], ['Es regnete.', false], ['', false], ['Mehr fiel mir nicht ein.', false], ['Ich holte mir noch', false], ['einen Kaffee.', false]] },
  en: { title: 'CHAPTER 1', lines: [['It was a dark and', true], ['stormy night.', true], ['', false], ['It rained.', false], ['', false], ['That was all I had.', false], ['I went to get another', false], ['coffee.', false]] },
} as const;

/** Oberstes Blatt des Stapels: getippter Text mit unregelmäßigem Anschlag. */
function manuscriptTexture(seed: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1448;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#efe9da';
  ctx.fillRect(0, 0, c.width, c.height);
  const r = rng(seed);
  const { title, lines } = navigator.language.toLowerCase().startsWith('de') ? MANUSCRIPT.de : MANUSCRIPT.en;
  ctx.font = '50px "Special Elite", "Courier New", monospace';
  ctx.textBaseline = 'alphabetic';
  const step = ctx.measureText('m').width;
  const strike = (ch: string, x: number, y: number) => {
    ctx.globalAlpha = 0.72 + r() * 0.28;
    ctx.fillStyle = '#17171d';
    ctx.fillText(ch, x + (r() - 0.5) * 1.6, y + (r() - 0.5) * 1.6);
  };
  const typeLine = (text: string, x: number, y: number) => [...text].forEach((ch, i) => strike(ch, x + i * step, y));
  const left = 130;
  const titleX = (c.width - title.length * step) / 2;
  typeLine(title, titleX, 110);
  typeLine('_'.repeat(title.length), titleX, 118);
  lines.forEach(([text, crossed], i) => {
    const y = 195 + i * 62;
    typeLine(text, left, y);
    if (crossed) typeLine('x'.repeat(text.length), left, y);
  });
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Papierstapel: obenauf das angefangene Manuskript, bis eigene fertige Blätter darauf landen.
 * Ursprung = Tischplatte.
 */
export class PaperStack {
  readonly group = new THREE.Group();
  private readonly page: THREE.Mesh;
  private readonly pile: THREE.Mesh;
  private readonly pageMat: THREE.MeshStandardMaterial;
  private readonly joke: THREE.Texture;
  private finished?: THREE.CanvasTexture;
  private readonly top: number;

  constructor(seed: number) {
    const r = rng(seed);
    const mat = new THREE.MeshStandardMaterial({ color: '#efe9da', roughness: 0.95 });
    const block = new THREE.Mesh(new THREE.BoxGeometry(21, 1.1, 29.7), mat);
    block.position.y = 0.55;
    this.group.add(block);
    let top = 0;
    for (let i = 0; i < 4; i++) {
      const sheet = new THREE.Mesh(new THREE.BoxGeometry(21, 0.04, 29.7), mat);
      top = 1.12 + i * 0.05;
      sheet.position.set((r() - 0.5) * 0.7, top, (r() - 0.5) * 0.7);
      sheet.rotation.y = (r() - 0.5) * 0.05;
      this.group.add(sheet);
    }
    this.top = top + 0.05;
    this.joke = manuscriptTexture(seed);
    this.pageMat = new THREE.MeshStandardMaterial({ map: this.joke, roughness: 0.95 });
    this.page = new THREE.Mesh(new THREE.PlaneGeometry(21, 29.7), this.pageMat);
    this.page.rotation.set(-Math.PI / 2, 0, 0.02);
    this.page.position.set(0.2, this.top, -0.1);
    this.pile = new THREE.Mesh(new THREE.BoxGeometry(21, 1, 29.7), mat);
    this.pile.position.set(0.2, this.top, -0.1);
    this.pile.rotation.y = -0.02;
    this.pile.visible = false;
    this.group.add(this.page, this.pile);
    shadowed(this.group);
    mergeStatic(this.group, [this.page, this.pile]);
  }

  /** Zeigt `count` fertige Blätter; `latest` liegt obenauf, ohne Blätter wieder das Manuskript. */
  setFinished(count: number, latest?: HTMLCanvasElement): void {
    const height = Math.min(count * 0.03, 3);
    this.pile.visible = count > 0;
    this.pile.scale.y = Math.max(height, 0.001);
    this.pile.position.y = this.top + height / 2;
    this.page.position.y = this.top + height + 0.005;
    this.finished?.dispose();
    this.finished = undefined;
    if (count > 0 && latest) {
      const c = document.createElement('canvas');
      c.width = 1024;
      c.height = 1448;
      c.getContext('2d')!.drawImage(latest, 0, 0, c.width, c.height);
      this.finished = new THREE.CanvasTexture(c);
      this.finished.colorSpace = THREE.SRGBColorSpace;
      this.finished.anisotropy = 8;
    }
    this.pageMat.map = this.finished ?? this.joke;
    this.pageMat.needsUpdate = true;
  }
}

const RAIN_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uRain;
  uniform float uLight;
  uniform vec2 uSize;
  varying vec2 vUv;

  float hash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  // Herablaufende Tropfen mit Spur in einem Raster; x = Deckung, y = Schattierung
  vec2 drops(vec2 cm, float cell, float t) {
    vec2 aspect = vec2(2.0, 1.0);
    vec2 uv = cm / cell * aspect;
    uv.y += t * 0.25;
    vec2 gv = fract(uv) - 0.5;
    vec2 id = floor(uv);
    float n = hash(id);
    if (n < 0.35) return vec2(0.0, 0.5);
    t += n * 6.2831;
    float w = cm.y * 0.35;
    float x = (n - 0.5) * 0.7;
    x += (0.35 - abs(x)) * sin(3.0 * w) * pow(abs(sin(w)), 6.0) * 0.4;
    float y = -sin(t + sin(t + sin(t) * 0.5)) * 0.42;
    y -= (gv.x - x) * (gv.x - x);
    vec2 d = (gv - vec2(x, y)) / aspect;
    d.y *= 0.72;
    float drop = smoothstep(0.052, 0.034, length(d));
    vec2 tp = (gv - vec2(x, t * 0.25)) / aspect;
    tp.y = (fract(tp.y * 7.0) - 0.5) / 7.0;
    float trail = smoothstep(0.03, 0.012, length(tp));
    float above = smoothstep(-0.04, 0.04, d.y) * smoothstep(0.5, y, gv.y);
    return vec2(max(drop, trail * above * 0.7), 0.5 - d.y * 10.0);
  }

  void main() {
    vec2 cm = vUv * uSize;
    vec2 a = drops(cm, 7.0, uTime * 1.3);
    vec2 b = drops(cm * 1.35 + 11.0, 5.0, uTime * 1.0);
    float cover = max(a.x, b.x);
    float shade = a.x > b.x ? a.y : b.y;
    // Feine Regenfäden draußen
    vec2 s = vec2(cm.x * 3.2 + cm.y * 0.2, cm.y * 0.07 + uTime * 3.2);
    float line = step(0.96, hash(floor(s))) * smoothstep(0.0, 0.25, fract(s.y)) * smoothstep(1.0, 0.6, fract(s.y));
    // Tropfen sind Linsen: fast durchsichtig, oben dunkler, unten ein schmaler heller Rand
    float sh = clamp(shade, 0.0, 1.0);
    vec3 lens = mix(vec3(0.1, 0.12, 0.15), vec3(0.8, 0.84, 0.9), sh);
    float lensAlpha = cover * (0.1 + 0.42 * abs(sh - 0.5) * 2.0);
    float mist = 0.1 + line * 0.09;
    float alpha = lensAlpha + mist * (1.0 - lensAlpha);
    vec3 col = (lens * lensAlpha + vec3(0.72, 0.76, 0.82) * mist * (1.0 - lensAlpha)) / max(alpha, 0.001);
    gl_FragColor = vec4(col * uLight, alpha * uRain);
    #include <colorspace_fragment>
  }
`;

/** Regen auf der Fensterscheibe: Tropfen, Spuren, Beschlag und Fäden, rein prozedural. */
export function buildRainGlass(w: number, h: number) {
  const uniforms = { uTime: { value: 0 }, uRain: { value: 0 }, uLight: { value: 1 }, uSize: { value: new THREE.Vector2(w, h) } };
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: RAIN_FRAG,
      transparent: true,
      depthWrite: false,
    }),
  );
  mesh.visible = false;
  return { mesh, uniforms };
}

/** Schwebender Staub: tagsüber sichtbar im Lichtkegel des Fensters, nachts im Schein der Kerze. */
export class Dust {
  readonly points: THREE.Points;
  private readonly uniforms = {
    uTime: { value: 0 },
    uDay: { value: 1 },
    uNight: { value: 0 },
    uGold: { value: 0 },
    uCandle: { value: new THREE.Vector3() },
    uScale: { value: 1 },
  };

  constructor(candle: THREE.Vector3) {
    const COUNT = 420;
    const r = rng(91);
    const pos = new Float32Array(COUNT * 3);
    const seed = new Float32Array(COUNT);
    for (let i = 0; i < COUNT; i++) {
      pos.set([-60 + r() * 110, 1 + r() * 55, -30 + r() * 70], i * 3);
      seed[i] = r();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    this.uniforms.uCandle.value.copy(candle);
    this.points = new THREE.Points(
      geo,
      new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: /* glsl */ `
          uniform float uTime, uDay, uNight, uGold, uScale;
          uniform vec3 uCandle;
          attribute float seed;
          varying vec3 vColor;
          void main() {
            float s = seed * 6.2831;
            vec3 p = position;
            p.x += sin(uTime * 0.11 + s) * 3.5 + sin(uTime * 0.31 + s * 3.0) * 0.8;
            p.y += sin(uTime * 0.07 + s * 2.0) * 4.0 + sin(uTime * 0.23 + s) * 0.7;
            p.z += cos(uTime * 0.09 + s * 1.5) * 3.5;
            // Tagsüber nur im schrägen Lichtband vom Fenster zum Tisch
            float band = abs(p.x + 18.0 + (p.z + 30.0) * -0.35 + (p.y - 30.0) * 0.5);
            float day = smoothstep(26.0, 6.0, band) * uDay * 1.1;
            float d = distance(p, uCandle);
            float night = smoothstep(46.0, 6.0, d) * uNight * 1.3;
            float twinkle = 0.65 + 0.35 * sin(uTime * (0.6 + seed) + s);
            vColor = (mix(vec3(1.0, 0.95, 0.85), vec3(1.0, 0.68, 0.32), uGold) * day + vec3(1.0, 0.62, 0.3) * night) * twinkle;
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            gl_PointSize = max(1.2, (0.07 + seed * 0.09) * uScale / -mv.z);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: /* glsl */ `
          varying vec3 vColor;
          void main() {
            float a = smoothstep(0.5, 0.05, length(gl_PointCoord - 0.5));
            gl_FragColor = vec4(vColor * a, a);
            #include <colorspace_fragment>
          }
        `,
      }),
    );
    this.points.frustumCulled = false;
  }

  /** Stärke von Fensterlicht und Kerzenschein; `gold` färbt das Fensterlicht zur Abendsonne. */
  setLight(day: number, night: number, gold: number): void {
    this.uniforms.uGold.value = gold;
    this.uniforms.uDay.value = day;
    this.uniforms.uNight.value = night;
  }

  update(dt: number, viewportHeight: number): void {
    this.uniforms.uTime.value += dt;
    // Punktgröße in Pixeln passend zur Auflösung
    this.uniforms.uScale.value = viewportHeight * 1.35;
  }
}

const SHAFT_DOWN = new THREE.Vector3(0, -1, 0);
const SHAFT_DAY = new THREE.Vector3(0.25, -0.5, 0.8);
const SHAFT_GOLD = new THREE.Vector3(0.38, -0.36, 0.8);

/** Lichtstrahlen, die durch die Fensterscheiben schräg in den Raum fallen. */
export class LightShafts {
  readonly group = new THREE.Group();
  private readonly uniforms = { uTime: { value: 0 }, uPower: { value: 1 }, uGold: { value: 0 } };
  private readonly beams: THREE.Group[] = [];
  private readonly dir = new THREE.Vector3();

  constructor(panes: [number, number][], z: number) {
    const material = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform float uTime, uPower, uGold;
        varying vec2 vUv;
        void main() {
          float edge = smoothstep(0.0, 0.3, vUv.x) * smoothstep(1.0, 0.7, vUv.x);
          // Am Fenster (v = 1) am hellsten, zum Tisch hin auslaufend
          float along = smoothstep(0.0, 0.55, vUv.y) * smoothstep(1.0, 0.92, vUv.y);
          float drift = 0.82 + 0.18 * sin(vUv.x * 9.0 + uTime * 0.25) * sin(vUv.y * 5.0 - uTime * 0.17);
          float a = edge * along * drift * 0.24 * uPower;
          gl_FragColor = vec4(mix(vec3(1.0, 0.93, 0.78), vec3(1.0, 0.58, 0.24), uGold) * a, a);
          #include <colorspace_fragment>
        }
      `,
    });
    const LENGTH = 62;
    const WIDTH = 15;
    const geo = new THREE.PlaneGeometry(WIDTH, LENGTH);
    geo.translate(0, -LENGTH / 2, 0);
    for (const [x, y] of panes) {
      const beam = new THREE.Group();
      beam.position.set(x, y, z);
      this.beams.push(beam);
      // Zwei gekreuzte Flächen wirken aus jedem Blickwinkel wie ein Volumen
      for (const a of [0.5, -0.9]) {
        const m = new THREE.Mesh(geo, material);
        m.rotation.y = a;
        beam.add(m);
      }
      this.group.add(beam);
    }
    this.setGold(0);
  }

  /** Die Strahlen fallen passend zum Fensterlicht: am Tag steil, zur goldenen Stunde flach und warm. */
  setGold(g: number): void {
    this.uniforms.uGold.value = g;
    this.dir.lerpVectors(SHAFT_DAY, SHAFT_GOLD, g).normalize();
    for (const b of this.beams) b.quaternion.setFromUnitVectors(SHAFT_DOWN, this.dir);
  }

  setPower(p: number): void {
    this.uniforms.uPower.value = p;
    this.group.visible = p > 0.01;
  }

  update(dt: number): void {
    this.uniforms.uTime.value += dt;
  }
}
