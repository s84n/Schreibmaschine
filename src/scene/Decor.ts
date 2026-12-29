import * as THREE from 'three';
import { rng } from '../paper/InkCanvas';
import { applyPatina } from '../typewriter/patina';
import { mergeStatic } from './merge';

/** Gemeinsame Materialien der Deko. */
export interface DecorMaterials {
  wood: THREE.Material;
}

const shadowed = <T extends THREE.Object3D>(o: T): T => {
  o.traverse((c) => {
    if ((c as THREE.Mesh).isMesh) c.castShadow = c.receiveShadow = true;
  });
  return o;
};

/** So viele cm zeigt die Holztextur je Kachel (Scan einer 2 × 2 m großen Fläche). */
const WOOD_TILE_CM = 200;

/**
 * Quader aus Holz im echten Maßstab: Die Maserung läuft auf jeder Fläche entlang der längeren
 * Kante, wie bei einem zugeschnittenen Brett. `seed` wählt eine andere Stelle des Stamms.
 * Mit anderem `tile` passt das auch für andere Oberflächen im echten Maßstab, etwa Buchleinen.
 */
export function woodBox(w: number, h: number, d: number, mat: THREE.Material, seed = 0, tile = WOOD_TILE_CM): THREE.Mesh {
  const geo = new THREE.BoxGeometry(w, h, d);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const normal = geo.getAttribute('normal') as THREE.BufferAttribute;
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
  const size = [w, h, d];
  const r = rng(seed + 1);
  const shift = [r(), r()];
  for (let i = 0; i < pos.count; i++) {
    const n = [normal.getX(i), normal.getY(i), normal.getZ(i)].map(Math.abs);
    const [a, b] = [0, 1, 2].filter((axis) => n[axis] < 0.5);
    const [along, across] = size[a] >= size[b] ? [a, b] : [b, a];
    uv.setXY(i, pos.getComponent(i, along) / tile + shift[0], pos.getComponent(i, across) / tile + shift[1]);
  }
  return new THREE.Mesh(geo, mat);
}

/** Herzförmiges Blatt (Efeutute), Spitze zeigt entlang +y, Basis im Ursprung. */
function leafGeometry(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(-1.6, 0.2, -2.0, 2.0, -0.9, 3.2);
  s.bezierCurveTo(-0.5, 3.7, -0.15, 4.2, 0, 4.6);
  s.bezierCurveTo(0.15, 4.2, 0.5, 3.7, 0.9, 3.2);
  s.bezierCurveTo(2.0, 2.0, 1.6, 0.2, 0, 0);
  const g = new THREE.ShapeGeometry(s, 10);
  // leicht gewölbt entlang der Mittelrippe
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    pos.setZ(i, -0.18 * x * x);
  }
  g.computeVertexNormals();
  return g;
}

/**
 * Topfpflanze mit herabhängenden Ranken (Efeutute). Ursprung = Topfboden.
 * `hangDir` zeigt in die Richtung, in die die Ranken über die Kante fallen.
 */
export function buildTrailingPlant(seed: number, hangDir: THREE.Vector3, hangDepth: number): THREE.Group {
  const r = rng(seed);
  const g = new THREE.Group();
  const potMat = new THREE.MeshStandardMaterial({ color: '#b5603a', roughness: 0.85 });
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 3.6, 7.5, 28), potMat);
  pot.position.y = 3.75;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(4.6, 0.45, 8, 28), potMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 7.4;
  const soil = new THREE.Mesh(new THREE.CircleGeometry(4.3, 24), new THREE.MeshStandardMaterial({ color: '#3a2a1e', roughness: 1 }));
  soil.rotation.x = -Math.PI / 2;
  soil.position.y = 7.0;
  g.add(pot, rim, soil);

  const leaf = leafGeometry();
  const greens = ['#2f6b2c', '#3d7f34', '#4a8f3c', '#356f30'].map(
    (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.55, side: THREE.DoubleSide }),
  );
  const stemMat = new THREE.MeshStandardMaterial({ color: '#4f7a35', roughness: 0.7 });
  const Y = new THREE.Vector3(0, 1, 0);
  const addLeaf = (p: THREE.Vector3, dir: THREE.Vector3, scale: number) => {
    const m = new THREE.Mesh(leaf, greens[Math.floor(r() * greens.length)]);
    m.position.copy(p);
    m.quaternion.setFromUnitVectors(Y, dir.clone().normalize());
    m.rotateY((r() - 0.5) * 2.4);
    m.scale.setScalar(scale);
    g.add(m);
  };

  // Busch oben im Topf
  for (let i = 0; i < 16; i++) {
    const a = r() * Math.PI * 2;
    const out = new THREE.Vector3(Math.cos(a), 0.6 + r() * 1.2, Math.sin(a));
    addLeaf(new THREE.Vector3(Math.cos(a) * r() * 2, 7.2, Math.sin(a) * r() * 2), out, 0.9 + r() * 0.5);
  }

  // Ranken: über den Topfrand in Hängerichtung, dann nach unten
  const side = new THREE.Vector3().crossVectors(hangDir, Y).normalize();
  for (let v = 0; v < 5; v++) {
    const spread = (v - 2) * 2.2 + (r() - 0.5) * 1.5;
    const len = hangDepth * (0.45 + r() * 0.65);
    const start = new THREE.Vector3().addScaledVector(side, spread * 0.6).setY(7.5);
    const pts = [
      start,
      start.clone().addScaledVector(hangDir, 5).add(new THREE.Vector3(0, 1.5, 0)).addScaledVector(side, spread * 0.4),
      start.clone().addScaledVector(hangDir, 9 + r() * 2).setY(2).addScaledVector(side, spread),
      start.clone().addScaledVector(hangDir, 10 + r() * 3).setY(-len * 0.5).addScaledVector(side, spread * 1.3),
      start.clone().addScaledVector(hangDir, 9 + r() * 4).setY(-len).addScaledVector(side, spread * 1.5 + (r() - 0.5) * 3),
    ];
    const curve = new THREE.CatmullRomCurve3(pts);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.13, 5), stemMat));
    const n = Math.floor(curve.getLength() / 2.6);
    for (let i = 1; i <= n; i++) {
      const t = i / (n + 0.5);
      const p = curve.getPointAt(t);
      const tangent = curve.getTangentAt(t);
      const alt = i % 2 === 0 ? 1 : -1;
      const dir = new THREE.Vector3().addScaledVector(side, alt).addScaledVector(hangDir, 0.8).addScaledVector(tangent, 0.5).add(new THREE.Vector3(0, -0.2, 0));
      addLeaf(p, dir, 0.75 + r() * 0.35 - t * 0.2);
    }
  }
  return shadowed(g);
}

/** Wandregal: Brett mit zwei schwarzen Konsolen. Ursprung = Wandmitte unter dem Brett, Tiefe nach +z. */
export function buildShelf(m: DecorMaterials, width: number, depth: number): THREE.Group {
  const g = new THREE.Group();
  const board = woodBox(width, 2, depth, m.wood, 3);
  board.position.set(0, 1, depth / 2);
  g.add(board);
  const metal = new THREE.MeshStandardMaterial({ color: '#1c1c1c', metalness: 0.6, roughness: 0.45 });
  for (const x of [-width * 0.32, width * 0.32]) {
    const v = new THREE.Mesh(new THREE.BoxGeometry(1, 8, 0.6), metal);
    v.position.set(x, -4, 0.3);
    const h = new THREE.Mesh(new THREE.BoxGeometry(1, 0.6, depth * 0.85), metal);
    h.position.set(x, -0.3, depth * 0.425);
    const brace = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, Math.hypot(7, depth * 0.7)), metal);
    brace.position.set(x, -4, depth * 0.35);
    brace.rotation.x = Math.atan2(7, depth * 0.7);
    g.add(v, h, brace);
  }
  return shadowed(g);
}

/** Weiche Kurve durch die Stützpunkte [Radius, Höhe], für Drehkörper. */
const curve = (pts: [number, number][], n: number): THREE.Vector2[] => new THREE.SplineCurve(pts.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(n);

/** Oberkante des Kaffees über dem Tisch: Dort steigt der Dampf auf. */
export const COFFEE_Y = 6.6;

/** Kaffee von oben: fast schwarz, zum Rand hin heller, mit ein paar Bläschen. */
function coffeeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, '#24120a');
  g.addColorStop(0.8, '#2e180c');
  g.addColorStop(0.93, '#5a3216');
  g.addColorStop(1, '#8a5a2c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const r = rng(31);
  ctx.strokeStyle = 'rgba(190, 140, 85, 0.7)';
  for (let i = 0; i < 26; i++) {
    const a = 2.2 + r() * 1.5;
    const d = 108 + r() * 12;
    ctx.beginPath();
    ctx.arc(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 1.5 + r() * 3, 0, Math.PI * 2);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Kaffeegedeck aus Porzellan mit grünem Band und Goldrand, dazu ein Löffel. Ursprung = Tischplatte, Henkel nach +x. */
export function buildCoffeeSet(): THREE.Group {
  const g = new THREE.Group();
  const china = new THREE.MeshPhysicalMaterial({ color: '#f0e7d5', roughness: 0.22, clearcoat: 0.9, clearcoatRoughness: 0.12 });
  const band = new THREE.MeshPhysicalMaterial({ color: '#4f7260', roughness: 0.25, clearcoat: 0.9, clearcoatRoughness: 0.12 });
  const gold = new THREE.MeshStandardMaterial({ color: '#c79a4b', metalness: 1, roughness: 0.28 });
  const silver = new THREE.MeshStandardMaterial({ color: '#c9c4ba', metalness: 1, roughness: 0.26 });
  const lathe = (pts: THREE.Vector2[], mat: THREE.Material, y = 0) => {
    const m = new THREE.Mesh(new THREE.LatheGeometry(pts, 64), mat);
    m.position.y = y;
    g.add(m);
  };
  const ring = (radius: number, y: number, thick: number) => {
    const m = new THREE.Mesh(new THREE.TorusGeometry(radius, thick, 8, 72), gold);
    m.rotation.x = Math.PI / 2;
    m.position.y = y;
    g.add(m);
  };

  // Untertasse: flacher Spiegel, sanft hochgezogene Fahne
  lathe([new THREE.Vector2(0, 0.1), new THREE.Vector2(3.2, 0.1), new THREE.Vector2(3.3, 0), ...curve([[3.6, 0.05], [5, 0.5], [6.5, 1.12]], 14)], china);
  const top = curve([[6.5, 1.14], [5.4, 0.78], [4, 0.42], [2.9, 0.36]], 24);
  lathe([...top, new THREE.Vector2(0, 0.36)], china);
  lathe(top.slice(4, 10).map((p) => new THREE.Vector2(p.x, p.y + 0.02)), band);
  ring(6.5, 1.13, 0.07);
  ring(top[4].x, top[4].y + 0.02, 0.035);
  ring(top[9].x, top[9].y + 0.02, 0.035);

  // Tasse: schmaler Fuß, bauchig, am Rand leicht ausgestellt
  const base = 0.36;
  lathe([new THREE.Vector2(1.9, 0), new THREE.Vector2(2.15, 0), new THREE.Vector2(2.1, 0.5)], china, base);
  const outer = curve([[2.05, 0.45], [3.3, 1.5], [3.85, 3.3], [3.95, 5.2], [4.25, 6.9]], 40);
  const inner = curve([[4.17, 6.9], [3.8, 5.2], [3.68, 3.3], [3.1, 1.6], [0, 0.8]], 32);
  lathe([...outer, ...inner], china, base);
  const from = 25;
  const to = 34;
  lathe(outer.slice(from, to + 1).map((p) => new THREE.Vector2(p.x + 0.02, p.y)), band, base);
  ring(outer[from].x + 0.02, base + outer[from].y, 0.04);
  ring(outer[to].x + 0.02, base + outer[to].y, 0.04);
  ring(4.21, base + 6.9, 0.075);

  // Henkel wie ein Ohr geschwungen, oben mit kleinem Sporn für den Daumen
  const ear = new THREE.CatmullRomCurve3([[3.8, 5.7], [4.9, 6.35], [6.1, 5.9], [6.2, 4.5], [5.2, 3.1], [3.6, 2.5]].map(([x, y]) => new THREE.Vector3(x, y + base, 0)));
  const handle = new THREE.TubeGeometry(ear, 40, 0.34, 12);
  handle.scale(1, 1, 1.25);
  const spur = new THREE.Mesh(new THREE.SphereGeometry(0.4, 16, 12), china);
  spur.scale.set(1.25, 0.7, 1.1);
  spur.position.set(5.75, 6.55 + base, 0);
  spur.rotation.z = -0.35;
  g.add(new THREE.Mesh(handle, china), spur);

  const coffee = new THREE.Mesh(new THREE.CircleGeometry(4.0, 48), new THREE.MeshPhysicalMaterial({ map: coffeeTexture(), roughness: 0.08, clearcoat: 1 }));
  coffee.rotation.x = -Math.PI / 2;
  coffee.position.y = COFFEE_Y - 0.1;
  g.add(coffee);

  // Löffel auf der Untertasse, vorn quer
  const spoon = new THREE.Group();
  const bowl = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), silver);
  bowl.scale.set(1.25, 0.32, 0.8);
  const stem = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[1.15, 0, 0], [2.2, 0.22, 0], [4.5, 0.3, 0], [7.2, 0.5, 0]].map(([x, y, z]) => new THREE.Vector3(x, y, z))), 20, 0.17, 8);
  stem.scale(1, 0.7, 1.3);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 10), silver);
  tip.scale.set(1.7, 0.3, 1);
  tip.position.set(7.3, 0.36, 0);
  silver.side = THREE.DoubleSide;
  spoon.add(bowl, new THREE.Mesh(stem, silver), tip);
  spoon.position.set(-2.3, 0, 4.3);
  spoon.rotation.set(0, 0.1, 0.02);
  // So weit anheben, dass er die Untertasse gerade berührt und nirgends hindurchragt
  spoon.updateWorldMatrix(true, true);
  const profile = [...top].reverse();
  const plateY = (radius: number): number => {
    const i = profile.findIndex((p) => p.x >= radius);
    if (i < 0) return radius < 6.6 ? 1.2 : 0;
    if (i === 0) return profile[0].y;
    const [a, b] = [profile[i - 1], profile[i]];
    return a.y + ((b.y - a.y) * (radius - a.x)) / (b.x - a.x);
  };
  const v = new THREE.Vector3();
  let lift = 0;
  spoon.traverse((o) => {
    const pos = (o as THREE.Mesh).geometry?.getAttribute('position');
    for (let i = 0; pos && i < pos.count; i++) {
      v.fromBufferAttribute(pos as THREE.BufferAttribute, i).applyMatrix4(o.matrixWorld);
      lift = Math.max(lift, plateY(Math.hypot(v.x, v.z)) + 0.05 - v.y);
    }
  });
  spoon.position.y = lift;
  g.add(spoon);
  return shadowed(g);
}

/** Gerahmtes Bild mit einer gemalten Landschaft. Ursprung = Bildmitte, Vorderseite +z. */
export function buildPicture(m: DecorMaterials, w: number, h: number, seed: number): THREE.Group {
  const r = rng(seed);
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = Math.round((512 * h) / w);
  const ctx = c.getContext('2d')!;
  const sky = ctx.createLinearGradient(0, 0, 0, c.height);
  sky.addColorStop(0, '#e9c79a');
  sky.addColorStop(0.55, '#f3e2c4');
  sky.addColorStop(1, '#9fb0a0');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, c.width, c.height);
  // Hügelketten im Aquarell-Stil
  const layers = ['#9aa59a', '#7d8f83', '#5f7568', '#44594d'];
  layers.forEach((col, i) => {
    ctx.fillStyle = col;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    const base = c.height * (0.5 + i * 0.12);
    ctx.moveTo(0, c.height);
    for (let x = 0; x <= c.width; x += 16) {
      ctx.lineTo(x, base - Math.sin(x * 0.012 + i * 2 + r()) * 30 - r() * 10);
    }
    ctx.lineTo(c.width, c.height);
    ctx.fill();
  });
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#fff6e0';
  ctx.beginPath();
  ctx.arc(c.width * 0.7, c.height * 0.3, 26, 0, Math.PI * 2);
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;

  const g = new THREE.Group();
  const canvas = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }));
  canvas.position.z = 0.6;
  // Passepartout
  const mat = new THREE.Mesh(new THREE.PlaneGeometry(w + 8, h + 8), new THREE.MeshStandardMaterial({ color: '#f4efe4', roughness: 1 }));
  mat.position.z = 0.55;
  g.add(canvas, mat);
  const F = 2;
  const frame = (fw: number, fh: number, x: number, y: number) => {
    const b = woodBox(fw, fh, 2, m.wood, x * 3 + y);
    b.position.set(x, y, 0.9);
    g.add(b);
  };
  frame(w + 8 + 2 * F, F, 0, (h + 8) / 2 + F / 2);
  frame(w + 8 + 2 * F, F, 0, -(h + 8) / 2 - F / 2);
  frame(F, h + 8, -(w + 8) / 2 - F / 2, 0);
  frame(F, h + 8, (w + 8) / 2 + F / 2, 0);
  return shadowed(g);
}

/** Skala eines Röhrenradios mit Senderteilung; die Farbe des Materials macht sie hell oder dunkel. */
function dialTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 112;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, 256, 112);
  ctx.fillStyle = ctx.strokeStyle = '#3a2a18';
  for (let i = 0; i <= 40; i++) {
    const x = 16 + i * 5.6;
    ctx.fillRect(x, 58, 1.5, i % 5 ? 10 : 18);
  }
  ctx.fillRect(16, 76, 224, 2);
  ctx.font = '19px "Special Elite", serif';
  ctx.textAlign = 'center';
  ['530', '700', '900', '1200', '1600'].forEach((label, i) => ctx.fillText(label, 26 + i * 51, 44));
  // Der Zeiger
  ctx.fillStyle = '#8c2a1c';
  ctx.fillRect(150, 10, 3, 92);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Lautsprecherstoff: grobes, ungleichmäßiges Gewebe; dieselben Fäden für Farbe und Prägung. */
function grilleCloth(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const S = 128;
  const r = rng(61);
  const threads = Array.from({ length: S / 2 }, () => r());
  const draw = (light: string, dark: string, ground: string) => {
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = ground;
    ctx.fillRect(0, 0, S, S);
    threads.forEach((t, i) => {
      ctx.fillStyle = t > 0.5 ? light : dark;
      ctx.globalAlpha = 0.55 + t * 0.45;
      if (i < S / 4) ctx.fillRect(i * 4, 0, 2, S);
      else ctx.fillRect(0, (i - S / 4) * 4, S, 2);
    });
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 2.2);
    tex.anisotropy = 4;
    return tex;
  };
  const map = draw('#c4ad86', '#a48d68', '#57472f');
  map.colorSpace = THREE.SRGBColorSpace;
  return { map, bump: draw('#ffffff', '#cccccc', '#202020') };
}

/**
 * Röhrenradio mit Furniergehäuse; Ursprung = Boden, Front zeigt nach +z.
 * `veneer` ist das Holz des Tisches: Der Scan sieht besser aus als jedes gezeichnete Furnier.
 */
export class Radio {
  readonly group = new THREE.Group();
  readonly size = { w: 17, h: 10, d: 7 };
  private readonly dial = new THREE.MeshBasicMaterial({ color: '#4a3f2c', toneMapped: false });

  constructor(veneer: THREE.MeshStandardMaterial) {
    const { w, h, d } = this.size;
    // Dunkler lackiert als der Tisch, mit dem Abrieb eines alten Möbels
    const wood = veneer.clone();
    wood.color.set('#b89a84');
    wood.roughness = 0.8;
    applyPatina(wood, {
      grime: 0.2,
      tarnish: '#1c0f08',
      tarnishAmount: 0.1,
      pit: '#120a05',
      pitAmount: 0.3,
      scratch: '#b98f66',
      scratchAmount: 0.12,
      roughnessMin: 0.45,
      roughnessAdd: 0.2,
      bump: 0.03,
    });
    const cabinet = woodBox(w, h, d, wood, 5);
    cabinet.position.y = h / 2;
    this.group.add(cabinet);
    // Vorstehender Deckel und Sockel, dazu kleine Füße: So wirkt es gebaut statt aus einem Block
    for (const [y, height] of [[h + 0.2, 0.4], [0.5, 1]] as const) {
      const lip = woodBox(w + 0.5, height, d + 0.5, wood, 6 + y);
      lip.position.y = y;
      this.group.add(lip);
    }

    const brass = new THREE.MeshStandardMaterial({ color: '#b08a45', metalness: 1, roughness: 0.4 });
    applyPatina(brass, {
      grime: 0.3,
      tarnish: '#4b3517',
      tarnishAmount: 0.3,
      pit: '#2a1d0d',
      pitAmount: 0.4,
      scratch: '#e6c98d',
      scratchAmount: 0.15,
      roughnessMin: 0.35,
      roughnessAdd: 0.3,
      bump: 0.02,
    });

    const GW = 9;
    const GH = 6.6;
    const gx = -3;
    const gy = h / 2 + 0.2;
    const front = d / 2 + 0.02;
    const { map, bump } = grilleCloth();
    const grille = new THREE.Mesh(new THREE.PlaneGeometry(GW, GH), new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 0.8, roughness: 1 }));
    grille.position.set(gx, gy, front);
    this.group.add(grille);
    // Messingrahmen und zwei Holzleisten vor dem Stoff
    const T = 0.22;
    for (const [fw, fh, x, y] of [
      [GW + T * 2, T, gx, gy + GH / 2 + T / 2],
      [GW + T * 2, T, gx, gy - GH / 2 - T / 2],
      [T, GH, gx - GW / 2 - T / 2, gy],
      [T, GH, gx + GW / 2 + T / 2, gy],
    ] as const) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(fw, fh, 0.2), brass);
      bar.position.set(x, y, front + 0.08);
      this.group.add(bar);
    }
    for (const y of [-GH / 6, GH / 6]) {
      const slat = woodBox(GW, 0.5, 0.25, wood, 9 + y);
      slat.position.set(gx, gy + y, front + 0.1);
      this.group.add(slat);
    }

    this.dial.map = dialTexture();
    const dial = new THREE.Mesh(new THREE.PlaneGeometry(5, 2.2), this.dial);
    dial.position.set(5, h / 2 + 2, front);
    this.group.add(dial);
    const dialFrame = [
      [5 + T * 2, T, 5, h / 2 + 2 + 1.1 + T / 2],
      [5 + T * 2, T, 5, h / 2 + 2 - 1.1 - T / 2],
      [T, 2.2, 5 - 2.5 - T / 2, h / 2 + 2],
      [T, 2.2, 5 + 2.5 + T / 2, h / 2 + 2],
    ] as const;
    for (const [fw, fh, x, y] of dialFrame) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(fw, fh, 0.2), brass);
      bar.position.set(x, y, front + 0.08);
      this.group.add(bar);
    }
    for (const x of [3.3, 6.7]) {
      const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.05, 1, 20), brass);
      knob.rotation.x = Math.PI / 2;
      knob.position.set(x, h / 2 - 1.9, d / 2 + 0.5);
      this.group.add(knob);
    }
    shadowed(this.group);
    mergeStatic(this.group);
    this.setOn(false);
  }

  /** Die Skala leuchtet, solange Musik läuft. */
  setOn(on: boolean): void {
    this.dial.color.set(on ? '#ffbf6a' : '#6a5a40');
  }
}
