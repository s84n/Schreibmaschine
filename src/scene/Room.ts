import * as THREE from 'three';
import { animator, ease, type TweenHandle } from '../animation/Tweens';
import { buildBookStack, buildBooks } from './Books';
import { buildCurtainGeometry, buildPencilCup, curtainMaterial, buildRainGlass, Candle, DeskLamp, Dust, FairyLights, LightShafts, PaperStack, Steam } from './Cozy';
import { buildCoffeeSet, buildPicture, buildShelf, buildTrailingPlant, COFFEE_Y, Radio, woodBox, type DecorMaterials } from './Decor';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mergeStatic } from './merge';
import { buildGlassDirt, buildWindowStyle, WIN, WINDOW_STYLES, type WindowStyleId } from './WindowStyles';
import { RoomTargets } from './Targets';
import { animatePanorama, OutdoorParticles, setPanoramaDepth, setPanoramaGold, setPanoramaLife, setPanoramaMotion, setPanoramaLights, setPanoramaParallax, tickPanorama, type ViewDepth, type ViewLife } from './OutdoorLife';

export type ViewId = 'alps' | 'winterlake' | 'nordiclake' | 'mediterranean' | 'chinavillage' | 'japanforest' | 'starnight' | 'istanbul' | 'newyork' | 'dubai' | 'rio' | 'paris' | 'udaipur' | 'elmina' | 'granada' | 'buenosaires' | 'machupicchu' | 'serengeti';

export interface OutdoorView {
  file: string;
  /** horizontale Bildposition (0–1 im Panorama), die mittig im Fenster erscheinen soll */
  u: number;
  /** Horizont um so viele Grad absenken (zeigt mehr Himmel/Berge) */
  drop: number;
  /** Licht, das durchs Fenster fällt */
  light: string;
  lightIntensity: number;
  /** Helligkeit der Raumbeleuchtung (Umgebung) */
  ambient: number;
  /** Bild zeigt schon Dämmerung/Nacht: wird im Nachtmodus kaum abgedunkelt */
  dusk?: boolean;
  /** Was sich in dieser Aussicht bewegt */
  life?: ViewLife;
  /** Tiefenkarte vorhanden: Die Aussicht bekommt Parallaxe und Dunst */
  depth?: ViewDepth;
  /** Fensterart, die zur Gegend passt; ohne Angabe das Panoramafenster */
  window?: WindowStyleId;
  /** Lichtmaske `<name>_lights.jpg` vorhanden: Nachts brennen Fenster und Laternen (tools/night_lights.py) */
  lights?: boolean;
}

export const VIEWS: Record<ViewId, OutdoorView> = {
  alps: { file: 'alps_field.jpg', u: 0.75, drop: 11, light: '#fff3e0', lightIntensity: 1.21, ambient: 0.34, life: { sky: 0.5, particles: 'birds' }, depth: { near: 220, haze: 0.18, hazeColor: '#b4c8e0' }, window: 'sprossen' , lights: true },
  winterlake: { file: 'lago_disola.jpg', u: 0.8, drop: 16, light: '#e8f0ff', lightIntensity: 1.1, ambient: 0.34, life: { sky: 0.55, foliage: [0.45, 1], particles: 'snow' }, depth: { near: 220, haze: 0.18, hazeColor: '#c4d2e4' }, window: 'sprossen' },
  nordiclake: { file: 'lakeside.jpg', u: 0.68, drop: 3, light: '#fff6e8', lightIntensity: 1.26, ambient: 0.34, life: { sky: 0.47, water: [0, 0.42], foliage: [0.5, 1], particles: 'birds' }, depth: { near: 220, haze: 0.18, hazeColor: '#b4c8e0' }, window: 'sprossen' },
  mediterranean: { file: 'spiaggia_di_mondello.jpg', u: 0.53, drop: 4, light: '#ffe9c4', lightIntensity: 1.43, ambient: 0.37, life: { sky: 0.45, foliage: [0.46, 0.8], particles: 'birds' }, depth: { near: 220, haze: 0.18, hazeColor: '#c0d4e6' }, window: 'rundbogen' , lights: true },
  chinavillage: { file: 'china_village.jpg', u: 0.5, drop: 2, light: '#fff1dc', lightIntensity: 1.21, ambient: 0.34, life: { sky: 0.55, foliage: [0.3, 0.72], particles: 'birds' }, depth: { near: 1100, haze: 0.07, hazeColor: '#c8d2de' }, window: 'rund' , lights: true },
  japanforest: { file: 'japan_maple.jpg', u: 0.5, drop: 2, light: '#ffe2c8', lightIntensity: 1.16, ambient: 0.34, life: { foliage: [0, 1], particles: 'leaves' }, depth: { near: 600, haze: 0.1, hazeColor: '#d8c4b0' }, window: 'rund' },
  istanbul: { file: 'istanbul.jpg', u: 0.5, drop: 3, light: '#fff1dc', lightIntensity: 1.32, ambient: 0.36, life: { sky: 0.55, water: [0.28, 0.42], particles: 'birds' }, depth: { near: 1100, haze: 0.07, hazeColor: '#c8d2de' }, window: 'spitzbogen' , lights: true },
  newyork: { file: 'newyork.jpg', u: 0.5, drop: 2, light: '#f4f6ff', lightIntensity: 1.21, ambient: 0.36, life: { sky: 0.55 }, depth: { near: 650, haze: 0.14, hazeColor: '#bccde0' } , lights: true },
  dubai: { file: 'dubai.jpg', u: 0.5, drop: 10, light: '#ff9fb0', lightIntensity: 0.6, ambient: 0.28, dusk: true, depth: { near: 1100, haze: 0.04, hazeColor: '#7a6a80' } , lights: true },
  rio: { file: 'rio.jpg', u: 0.5, drop: 3, light: '#fff3dc', lightIntensity: 1.3, ambient: 0.36, life: { sky: 0.52, particles: 'birds' }, depth: { near: 1100, haze: 0.07, hazeColor: '#c8d2de' } , lights: true },
  paris: { file: 'paris.jpg', u: 0.5, drop: 3, light: '#fff4e4', lightIntensity: 1.2, ambient: 0.35, life: { sky: 0.44, particles: 'birds' }, depth: { near: 1100, haze: 0.07, hazeColor: '#c8d2de' }, window: 'sprossen', lights: true },
  udaipur: { file: 'udaipur.jpg', u: 0.5, drop: 3, light: '#ffeed6', lightIntensity: 1.25, ambient: 0.35, life: { sky: 0.63, water: [0.2, 0.41], particles: 'birds' }, depth: { near: 1100, haze: 0.07, hazeColor: '#c8d2de' }, window: 'spitzbogen' , lights: true },
  elmina: { file: 'elmina.jpg', u: 0.5, drop: 3, light: '#fff2dc', lightIntensity: 1.35, ambient: 0.36, life: { sky: 0.45, particles: 'birds' }, depth: { near: 1100, haze: 0.07, hazeColor: '#c8d2de' }, window: 'rundbogen' , lights: true },
  granada: { file: 'granada.jpg', u: 0.5, drop: 3, light: '#ffd9a8', lightIntensity: 1.1, ambient: 0.32, life: { sky: 0.56, particles: 'birds' }, depth: { near: 1100, haze: 0.07, hazeColor: '#e0cfb8' }, window: 'spitzbogen' , lights: true },
  buenosaires: { file: 'buenosaires.jpg', u: 0.5, drop: 3, light: '#f4f2ec', lightIntensity: 1.1, ambient: 0.34, life: { sky: 0.72, water: [0.32, 0.41] }, depth: { near: 1100, haze: 0.07, hazeColor: '#c8d2de' }, window: 'sprossen' , lights: true },
  machupicchu: { file: 'machupicchu.jpg', u: 0.5, drop: 3, light: '#fff4e0', lightIntensity: 1.25, ambient: 0.35, life: { sky: 0.6, particles: 'birds' }, depth: { near: 220, haze: 0.18, hazeColor: '#c0d0e2' } },
  serengeti: { file: 'serengeti.jpg', u: 0.5, drop: 3, light: '#ffd7ae', lightIntensity: 1.05, ambient: 0.3, life: { sky: 0.49, foliage: [0.2, 0.41], particles: 'birds' }, depth: { near: 220, haze: 0.18, hazeColor: '#e0cdb0' } },
  starnight: { file: 'lakeside_night.jpg', u: 0.4, drop: 5, light: '#ffb070', lightIntensity: 0.35, ambient: 0.18, dusk: true, life: { sky: 0.5, water: [0.14, 0.42], stars: true, particles: 'fireflies' }, depth: { near: 220, haze: 0.05, hazeColor: '#1c2a44' }, window: 'sprossen' },
};

/** Aussichten, die nur in einer Größe vorliegen */
const SMALL_VIEWS = new Set<ViewId>(['istanbul', 'newyork', 'dubai']);
/** Mit Schatten trifft die Sonne nur noch einen Teil des Zimmers und darf kräftiger scheinen */
const SUN_GAIN = 1.9;

const DESK_Y = -0.45;
const WALL_Z = -34;
/** Zimmermaße: Tischhöhe 76 cm über dem Boden */
const ROOM = { x0: -100, x1: 100, z0: WALL_Z, z1: 130, floor: DESK_Y - 76, ceil: 150 };
/** Wandfarbe: gebrochenes Weiß für Kontrast zum dunklen Tisch */
const WALL_COLOR = '#fbf7f0';
const MUG_POS = { x: 26.3, z: -1 };
/** Henkel nach vorn rechts */
const MUG_TURN = 0.55;
/** Zwischen Maschine und Radio, damit die Flamme auch auf schmaleren Bildschirmen zu sehen ist */
const CANDLE_POS = { x: 28.5, z: -20 };
const STACK_POS = { x: 29, z: 21 };
/** Rechts hinten steht das Radio frei auf dem Tisch, links hinten liegen die Bücher */
const RADIO_POS = { x: 45, z: -21 };
const BOOKS_POS = { x: -45, z: -19 };
const LAMP_POS = new THREE.Vector3(-31, DESK_Y, 3);
const PENCILS_POS = { x: -30, z: -26 };
/** Dorthin zeigt die Schreibtischlampe: schräg von vorn auf Maschine und Blatt */
const LAMP_AIM = new THREE.Vector3(-3, 9, -3);
/** Grundstellung der Kamera: Von hier sieht die Aussicht aus wie das Foto. Muss zu `CAMERAS.machine` passen. */
const REST_CAMERA = new THREE.Vector3(0, 27, 62);
/** Weiter verschiebt sich die Aussicht nicht, sonst reißt sie beim starken Drehen an den Kanten auf. */
const MAX_PARALLAX = 30;
/** Bewegung bei „Ruhige Bewegung“ */
const CALM_SPEED = 0.3;
/** Elevationsbereich des Panorama-Bands (aus dem Zuschnitt) */
const BAND_TOP_DEG = 34.94;
const BAND_HEIGHT_DEG = 60.06;
/** Nachtzustand von Fensterlicht, Umgebung und Aussicht */
const MOON_LIGHT = new THREE.Color('#7f9be0');
const NIGHT_LIGHT = 0.28;
const NIGHT_AMBIENT = 0.075;
const NIGHT_TINT = new THREE.Color(0.075, 0.1, 0.2);
const DUSK_TINT = new THREE.Color(0.75, 0.75, 0.8);
/** Sonne am Tag und zur goldenen Stunde: tief links hinter dem Fenster, das gibt lange Sprossenschatten */
const SUN_POS = new THREE.Vector3(-80, 120, -160);
const GOLD_POS = new THREE.Vector3(-100, 74, -165);
const GOLD_LIGHT = new THREE.Color('#ff9440');
const GOLD_GAIN = 1.7;
const GOLD_AMBIENT = 0.5;
/** Leuchtkraft der Lichtmaske */
const NIGHT_LIGHTS_GAIN = 0.9;
/** Regenwetter: grauer Himmel, weniger Licht von draußen */
const RAIN_TINT = new THREE.Color(0.48, 0.52, 0.58);
/** Altes Fensterglas schluckt etwas Licht und hat einen leichten Grünstich */
const GLASS_TINT = new THREE.Color(0.9, 0.93, 0.9);
/** Stoff der Vorhänge */
const CURTAIN_COLOR = '#e9e4d8';

/** Zimmer: Schreibtisch, geschlossener Raum mit Sprossenfenster, austauschbarer Aussicht und etwas Deko. */
export class Room {
  readonly group = new THREE.Group();
  readonly windowLight: THREE.DirectionalLight;
  private readonly outside: THREE.Mesh;
  /** neigt die Außenkugel um die x-Achse (Horizonthöhe) */
  private readonly tilt = new THREE.Group();
  private readonly outsideMat: THREE.MeshBasicMaterial;
  private readonly loader = new THREE.TextureLoader();
  private readonly cache = new Map<string, Promise<THREE.Texture>>();
  private readonly depthCache = new Map<ViewId, Promise<THREE.Texture>>();
  /** Zuletzt gezeigte Aussichten, neueste zuletzt: Ältere geben ihren Grafikspeicher frei */
  private recent: ViewId[] = [];
  /** 8K-Aussicht und 4K-Tischholz */
  private big = false;
  private deskMat!: THREE.MeshStandardMaterial;
  private deskBig = false;
  /** Sonnenschatten an: Das Fensterlicht darf dann kräftiger sein, weil es nur noch trifft, was es erreicht */
  private sunShadow = false;
  private depthOn = true;
  /** Lichtmaske der aktuellen Aussicht; wird erst bei Nacht geladen */
  private lightsMap?: THREE.Texture;
  private lightsFor?: ViewId;
  private readonly lightsCache = new Map<ViewId, Promise<THREE.Texture | undefined>>();
  private depthMap?: THREE.Texture;
  private readonly camLocal = new THREE.Vector3();
  private readonly restLocal = new THREE.Vector3();
  private current?: ViewId;
  /** Tagwerte der aktuellen Aussicht; der Nachtfaktor wird in applyLight() daraufgerechnet */
  private readonly dayLight = { color: new THREE.Color('#fff3e0'), intensity: 2, ambient: 0.55 };
  private night = 0;
  /** Goldene Stunde, 0–1 */
  private gold = 0;
  private readonly sunLocal = new THREE.Vector3();
  private readonly sunColor = new THREE.Color();
  private readonly outsideInverse = new THREE.Matrix4();
  private fade = 0;
  private dusk = false;
  private rain = 0;
  private rainTween?: TweenHandle;
  private readonly rainGlass = buildRainGlass(WIN.x1 - WIN.x0, WIN.y1 - WIN.y0);
  readonly candle = new Candle();
  private readonly steam = new Steam();
  readonly paper = new PaperStack(13);
  private readonly outdoorParticles = new OutdoorParticles();
  private readonly dust = new Dust(new THREE.Vector3(CANDLE_POS.x, 15, CANDLE_POS.z));
  private readonly shafts: LightShafts;
  private shaftsOn = true;
  private lifeOn = true;
  private shaftStrength = 1;
  readonly fairy = new FairyLights(WIN.x0 - 10, WIN.x1 + 10, WIN.y1 + 7, WALL_Z + 2.2);
  readonly lamp = new DeskLamp(LAMP_AIM.clone().sub(LAMP_POS));
  readonly radio: Radio;
  readonly targets = new RoomTargets();
  private calm = false;
  private readonly windowGroups = new Map<WindowStyleId, THREE.Group>();
  private windowStyle?: WindowStyleId;
  private backWallMat!: THREE.MeshStandardMaterial;
  private readonly curtains = new THREE.Group();
  private curtainMat!: THREE.MeshStandardMaterial;
  /** Schmutz leuchtet im Gegenlicht und wird nachts mit der Aussicht dunkel */
  private readonly glassDirt = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, fog: false, toneMapped: true });
  private readonly dirtMaps = new Map<WindowStyleId, THREE.Texture>();
  /** Die Schattenkarte wird nur auf Anforderung neu gezeichnet: Stage hängt sich hier ein */
  onShadowsChanged?: () => void;
  /** Licht oder Aussicht haben sich geändert: Die Spiegelungen im Metall sind veraltet */
  onLookChanged?: () => void;

  constructor(private readonly scene: THREE.Scene, private readonly anisotropy: number, private readonly hiRes: boolean) {
    this.group.name = 'room';
    const deskMat = (this.deskMat = this.deskMaterial());
    this.radio = new Radio(deskMat);
    // Große Flächen zuletzt: Was davorsteht, ist dann schon in der Tiefe und spart ihre teuren Pixel
    for (const part of [this.buildDesk(deskMat), this.buildShell(), this.buildReveal(), this.buildGlass()]) {
      mergeStatic(part);
      part.traverse((o) => (o.renderOrder = (o as THREE.Mesh).isMesh && !((o as THREE.Mesh).material as THREE.Material).transparent ? 1 : o.renderOrder));
      this.group.add(part);
    }
    this.group.add(this.buildDecor({ wood: deskMat }));

    // Außenwelt: Kugelausschnitt mit Panorama, nur durchs Fenster sichtbar
    const geo = new THREE.SphereGeometry(
      300, 96, 24, 0, Math.PI * 2,
      THREE.MathUtils.degToRad(90 - BAND_TOP_DEG),
      THREE.MathUtils.degToRad(BAND_HEIGHT_DEG),
    );
    this.outsideMat = new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false, color: '#000' });
    animatePanorama(this.outsideMat);
    this.outside = new THREE.Mesh(geo, this.outsideMat);
    // Zuletzt zeichnen: Vom teuren Himmel-Shader bleibt so nur, was wirklich durchs Fenster sichtbar ist
    this.outside.renderOrder = 2;
    this.tilt.position.set(0, 20, 40);
    this.tilt.add(this.outside);
    this.group.add(this.tilt, this.outdoorParticles.points);

    // Licht durchs Fenster (fällt von hinten links auf die Maschine)
    this.windowLight = new THREE.DirectionalLight('#fff3e0', 2);
    this.windowLight.position.copy(SUN_POS);
    this.windowLight.target.position.set(0, 0, 0);
    // Der Schatten der Sprossen: Der Ausschnitt deckt Fenster und Tisch ab
    const sun = this.windowLight.shadow;
    sun.camera.left = -95;
    sun.camera.right = 95;
    sun.camera.top = 75;
    sun.camera.bottom = -75;
    sun.camera.near = 10;
    sun.camera.far = 420;
    sun.bias = -0.0006;
    sun.normalBias = 0.06;
    // Die Sonne steht still: Ihre Karte folgt nur der Maschine, nicht der flackernden Kerze
    sun.autoUpdate = false;
    this.group.add(this.windowLight, this.windowLight.target);

    const midX = (WIN.x0 + WIN.x1) / 2;
    const q = (WIN.x1 - WIN.x0) / 4;
    this.shafts = new LightShafts(
      // Nur die linken Scheiben: Rechts schnitten die Strahlen als harte Kante durchs Papier
      [[midX - q, WIN.y0 + 34], [midX - q, WIN.y0 + 14]],
      WALL_Z - 3,
    );
    this.group.add(this.shafts.group, this.dust.points);

    this.buildTargets();
    this.group.add(this.targets.group);
    this.setWindowStyle('panorama');
    this.applyLight();
  }

  /** Sprossenschatten der Sonne; 0 = aus. */
  setSunShadow(size: number): void {
    const light = this.windowLight;
    this.sunShadow = size > 0;
    light.castShadow = this.sunShadow;
    light.shadow.radius = size >= 4096 ? 3 : 1.6;
    this.resizeShadow(light, size);
    this.applyLight();
  }

  resizeShadow(light: THREE.DirectionalLight | THREE.SpotLight | THREE.PointLight, size: number): void {
    if (size && light.shadow.mapSize.x !== size) {
      light.shadow.mapSize.setScalar(size);
      light.shadow.map?.dispose();
      light.shadow.map = null;
    }
    light.shadow.needsUpdate = true;
  }

  /** Große Texturen nur auf starken Rechnern: Eine 8K-Aussicht belegt rund 60 MB Grafikspeicher. */
  setBigTextures(on: boolean): void {
    if (on === this.big) return;
    this.big = on;
    if (on !== this.deskBig) void this.swapDesk(on);
    if (this.current && this.outsideMat.map) void this.swapView(this.current);
  }

  private async swapDesk(big: boolean): Promise<void> {
    const old = this.deskMat.map!;
    const tex = await this.loader.loadAsync(`${import.meta.env.BASE_URL}textures/${big ? 'desk_diff_4k' : 'desk_diff'}.jpg`).catch(() => undefined);
    if (!tex) return;
    if (big !== this.big) return tex.dispose();
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.copy(old.repeat);
    tex.anisotropy = old.anisotropy;
    tex.colorSpace = THREE.SRGBColorSpace;
    this.deskMat.map = tex;
    this.deskBig = big;
    old.dispose();
  }

  /** Dieselbe Aussicht in anderer Auflösung, ohne Überblendung. */
  private async swapView(id: ViewId): Promise<void> {
    const tex = await this.load(id).catch(() => undefined);
    if (!tex || this.current !== id || !this.outsideMat.map) return;
    this.outsideMat.map = tex;
    this.trimViews(id);
  }

  private viewKey(id: ViewId): string {
    // Die drei Stadtbilder mit 5K-Breite haben keine kleinere Fassung
    return !this.big && !SMALL_VIEWS.has(id) ? `4k/${VIEWS[id].file}` : VIEWS[id].file;
  }

  /** Behält die aktuelle und die vorige Aussicht; der Browser hält die übrigen Dateien ohnehin vor. */
  private trimViews(id: ViewId): void {
    this.recent = [...this.recent.filter((v) => v !== id), id].slice(-2);
    const keep = new Set(this.recent.map((v) => this.viewKey(v)));
    const drop = <K>(cache: Map<K, Promise<THREE.Texture | undefined>>, kept: (k: K) => boolean) => {
      for (const [k, p] of cache) {
        if (kept(k)) continue;
        cache.delete(k);
        void p.then((t) => t?.dispose()).catch(() => undefined);
      }
    };
    drop(this.cache, (k) => keep.has(k));
    drop(this.depthCache, (k) => this.recent.includes(k));
    drop(this.lightsCache, (k) => this.recent.includes(k));
  }

  /** Tageszeit: Nacht und goldene Stunde jeweils 0–1, beide 0 = Tag. */
  setTime(n: number, gold: number): void {
    this.night = n;
    this.gold = gold;
    this.windowLight.position.lerpVectors(SUN_POS, GOLD_POS, gold);
    this.shafts.setGold(gold);
    if (n > 0) void this.loadLights();
    this.candle.setNight(n);
    this.fairy.setNight(n);
    this.lamp.setNight(n);
    this.applyLight();
  }

  /** Unsichtbare, etwas großzügige Klickbereiche und ihre Hinweise. */
  private buildTargets(): void {
    const hitMat = new THREE.MeshBasicMaterial();
    const box = (w: number, h: number, d: number, x: number, y: number, z: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), hitMat);
      m.position.set(x, y, z);
      return m;
    };
    const t = this.targets;
    const { x: cx, z: cz } = CANDLE_POS;
    t.add('candle', box(11, 22, 11, cx, DESK_Y + 11, cz), new THREE.Vector3(cx, DESK_Y + 18, cz));
    const head = this.lamp.head.clone().add(LAMP_POS);
    // Fuß, Stab und Schirm: Die ganze Lampe ist anklickbar
    t.add('lamp', box(19, head.y - DESK_Y + 6, 16, LAMP_POS.x + 2, (head.y + DESK_Y + 6) / 2, LAMP_POS.z), head.clone().add(new THREE.Vector3(0, 6, 0)));
    const r = this.radio;
    const radioPos = r.group.position;
    t.add('radio', box(r.size.w + 3, r.size.h + 3, r.size.d + 4, radioPos.x, radioPos.y + r.size.h / 2, radioPos.z), radioPos.clone().add(new THREE.Vector3(r.size.w / 2 - 1, r.size.h + 2, 3)));
    t.add('stack', box(24, 6, 32, STACK_POS.x, DESK_Y + 3, STACK_POS.z), new THREE.Vector3(STACK_POS.x + 2, DESK_Y + 3, STACK_POS.z - 11));
    t.add('mug', box(14, 14, 14, MUG_POS.x, DESK_Y + 6, MUG_POS.z), new THREE.Vector3(MUG_POS.x + 6, DESK_Y + 12, MUG_POS.z));
    // Das Fenster zuletzt: Es liegt hinter allem
    const pane = box(WIN.x1 - WIN.x0, WIN.y1 - WIN.y0, 0.2, (WIN.x0 + WIN.x1) / 2, (WIN.y0 + WIN.y1) / 2, WALL_Z - 3);
    t.add('window', pane, new THREE.Vector3(WIN.x1 - 36, WIN.y0 + 28, WALL_Z - 2));
  }

  /** Ruhige Bewegung: Flamme, Staub, Regen und Lichtstrahlen werden langsam, die Aussicht steht still. */
  setCalm(on: boolean): void {
    this.calm = on;
    this.candle.calm = on;
    this.targets.calm = on;
    this.setLife(this.lifeOn);
  }

  /** Regenwetter mit weicher Überblendung (beim Start ohne). */
  setRain(on: boolean, animate = true): void {
    const to = on ? 1 : 0;
    this.rainTween?.cancel();
    if (!animate) {
      this.applyRain(to);
      return;
    }
    const from = this.rain;
    this.rainTween = animator.add({ duration: 2, ease: ease.inOutCubic, onUpdate: (t) => this.applyRain(from + (to - from) * t) });
  }

  setDust(on: boolean): void {
    this.dust.points.visible = on;
  }

  /** Ohne Nachbearbeitung wirken die additiven Strahlen ungefiltert und müssen schwächer sein. */
  setShaftStrength(k: number): void {
    this.shaftStrength = k;
    this.applyLight();
  }

  setShafts(on: boolean): void {
    this.shaftsOn = on;
    this.applyLight();
  }

  setLife(on: boolean): void {
    this.lifeOn = on;
    const moving = on && !this.calm;
    setPanoramaMotion(moving);
    this.outdoorParticles.points.visible = moving && !!this.current && !!VIEWS[this.current].life?.particles;
  }

  private applyRain(r: number): void {
    this.rain = r;
    this.rainGlass.mesh.visible = r > 0.01;
    this.rainGlass.uniforms.uRain.value = r;
    this.applyLight();
  }

  update(dt: number, camera: THREE.Camera): void {
    const slow = this.calm ? dt * CALM_SPEED : dt;
    this.candle.update(dt, camera);
    this.steam.update(slow);
    this.dust.update(slow, window.innerHeight);
    this.shafts.update(slow);
    this.rainGlass.uniforms.uTime.value += slow;
    tickPanorama(dt);
    if (this.depthMap && this.depthOn) {
      this.outside.updateWorldMatrix(true, false);
      this.camLocal.copy(camera.position);
      this.outside.worldToLocal(this.camLocal);
      this.outside.worldToLocal(this.restLocal.copy(REST_CAMERA));
      setPanoramaParallax(this.camLocal.sub(this.restLocal).clampLength(0, MAX_PARALLAX));
    }
    this.outdoorParticles.update(dt, window.innerHeight);
    this.targets.update(dt);
  }

  private applyLight(): void {
    const n = this.night;
    const r = this.rain;
    // Hinter Regenwolken bleibt von der Abendsonne nur ein Schimmer; Dämmerungsbilder sind schon warm genug
    const g = this.gold * (1 - 0.6 * r) * (this.dusk ? 0.35 : 1);
    this.windowLight.color.copy(this.dayLight.color).lerp(GOLD_LIGHT, g).lerp(MOON_LIGHT, n);
    const day = this.dayLight;
    const sunlight = day.intensity * (this.sunShadow ? SUN_GAIN : 1) * (1 + (GOLD_GAIN - 1) * g);
    this.windowLight.intensity = (sunlight + (NIGHT_LIGHT - sunlight) * n) * (1 - 0.55 * r);
    // Unter grauem Himmel gibt es keine scharfen Schatten
    this.windowLight.shadow.intensity = this.dusk ? 0.5 : 1 - 0.7 * r * (1 - n);
    const ambient = day.ambient * (1 - (1 - GOLD_AMBIENT) * g);
    this.scene.environmentIntensity = (ambient + (NIGHT_AMBIENT - ambient) * n) * (1 - 0.25 * r * (1 - n));
    const tint = this.dusk ? DUSK_TINT : NIGHT_TINT;
    setPanoramaLights(this.lightsMap, n * this.fade * NIGHT_LIGHTS_GAIN * (1 - 0.35 * r));
    const outside = (c: THREE.Color, t: THREE.Color) => {
      c.setScalar(1).lerp(t, n).multiplyScalar(this.fade);
      c.r *= 1 + (RAIN_TINT.r - 1) * r;
      c.g *= 1 + (RAIN_TINT.g - 1) * r;
      c.b *= 1 + (RAIN_TINT.b - 1) * r;
    };
    outside(this.outsideMat.color, tint);
    // Der Schleier auf der Scheibe nimmt die Helligkeit von draußen an, die Aussicht liegt gedämpft dahinter
    outside(this.glassDirt.color, tint);
    this.glassDirt.color.lerp(this.sunColor.copy(GOLD_LIGHT).multiplyScalar(this.fade), 0.55 * g * (1 - n));
    this.outsideMat.color.multiply(GLASS_TINT);
    this.outside.updateWorldMatrix(true, false);
    setPanoramaGold(g * (1 - n), this.sunLocal.copy(this.windowLight.position).transformDirection(this.outsideInverse.copy(this.outside.matrixWorld).invert()));
    // Sonnenlicht gibt es nur am hellen Tag: nicht nachts, kaum bei Regen und in der Dämmerung
    const sun = (1 - n) * (1 - 0.8 * r) * (this.dusk ? 0.2 : 1);
    this.shafts.setPower(this.shaftsOn ? sun * this.shaftStrength : 0);
    this.backWallMat.emissiveIntensity = this.scene.environmentIntensity * 1.1;
    this.backWallMat.emissive.set(WALL_COLOR).lerp(GOLD_LIGHT, 0.45 * g * (1 - n));
    // Der Stoff lässt Tageslicht durch und leuchtet im Gegenlicht leicht auf
    this.curtainMat.emissiveIntensity = 0.1 + 0.2 * sun;
    this.curtainMat.emissive.set(CURTAIN_COLOR).lerp(GOLD_LIGHT, 0.6 * g);
    this.dust.setLight(sun * (1 + 0.6 * g), n, g);
    this.outdoorParticles.setLight(this.fade, n, r);
    // Tropfen spiegeln nachts nur noch wenig Himmel
    this.rainGlass.uniforms.uLight.value = 1 + (0.22 - 1) * n;
    this.onLookChanged?.();
  }

  /** Wechselt die Aussicht mit kurzer Überblendung. */
  async setView(id: ViewId): Promise<void> {
    if (this.current === id) return;
    this.current = id;
    const view = VIEWS[id];
    const [tex, depth] = await Promise.all([this.load(id), this.loadDepth(id)]);
    if (this.current !== id) return;

    const mat = this.outsideMat;
    const fadeOut = mat.map ? 0.25 : 0;
    const fromLight = this.dayLight.color.clone();
    const fromIntensity = this.dayLight.intensity;
    const fromAmbient = this.dayLight.ambient;
    const toLight = new THREE.Color(view.light);
    animator.add({
      duration: fadeOut,
      onUpdate: (t) => {
        this.fade = 1 - t;
        this.applyLight();
      },
      onComplete: () => {
        mat.map = tex;
        mat.needsUpdate = true;
        this.lightsMap = this.lightsFor = undefined;
        if (this.night > 0) void this.loadLights();
        this.setWindowStyle(view.window ?? 'panorama');
        this.aim(view.u);
        this.tilt.rotation.x = -THREE.MathUtils.degToRad(view.drop);
        this.dusk = !!view.dusk;
        setPanoramaLife(view.life);
        this.depthMap = depth;
        setPanoramaDepth(this.depthOn ? depth : undefined, view.depth);
        this.outdoorParticles.setKind(view.life?.particles);
        this.outdoorParticles.points.visible &&= this.lifeOn && !this.calm;
        this.trimViews(id);
        animator.add({
          duration: 0.5,
          ease: ease.outQuad,
          onUpdate: (t) => {
            this.fade = t;
            this.applyLight();
          },
        });
      },
    });
    animator.add({
      duration: 0.8,
      ease: ease.inOutCubic,
      onUpdate: (t) => {
        this.dayLight.color.copy(fromLight).lerp(toLight, t);
        this.dayLight.intensity = fromIntensity + (view.lightIntensity - fromIntensity) * t;
        this.dayLight.ambient = fromAmbient + (view.ambient - fromAmbient) * t;
        this.applyLight();
      },
    });
  }

  /** Tauscht Fensterform, Scheibenschmutz und Vorhänge; Rahmen und Schmutz entstehen erst bei Bedarf. */
  private setWindowStyle(id: WindowStyleId): void {
    if (this.windowStyle === id) return;
    this.windowStyle = id;
    const style = WINDOW_STYLES[id];
    let group = this.windowGroups.get(id);
    if (!group) {
      group = buildWindowStyle(style, this.backWallMat, WALL_Z);
      group.traverse((o) => (o.renderOrder = 1));
      this.windowGroups.set(id, group);
      this.group.add(group);
    }
    this.windowGroups.forEach((g, key) => (g.visible = key === id));
    let map = this.dirtMaps.get(id);
    if (!map) {
      map = buildGlassDirt(style, 17, this.hiRes);
      this.dirtMaps.set(id, map);
    }
    this.glassDirt.map = map;
    this.glassDirt.needsUpdate = true;
    this.curtains.visible = style.curtains;
    this.shafts.group.position.x = style.shaftX;
    this.onShadowsChanged?.();
  }

  /** Dreht die Kugel so, dass Panoramaposition u in Richtung Fenstermitte liegt. */
  private aim(u: number): void {
    const winCenter = new THREE.Vector3((WIN.x0 + WIN.x1) / 2, 0, WALL_Z);
    const d = winCenter.sub(this.tilt.position);
    const phiWorld = Math.atan2(d.z, -d.x);
    // Textur ist gespiegelt (Innenansicht): sichtbares u = 1 - phi / 2π
    const phiLocal = Math.PI * 2 * (1 - u);
    this.outside.rotation.y = phiWorld - phiLocal;
  }

  private loadDepth(id: ViewId): Promise<THREE.Texture | undefined> {
    const view = VIEWS[id];
    if (!view.depth) return Promise.resolve(undefined);
    let p = this.depthCache.get(id);
    if (!p) {
      p = this.loader.loadAsync(`${import.meta.env.BASE_URL}views/${view.file.replace('.jpg', '_depth.jpg')}`).then((tex) => {
        tex.wrapS = THREE.RepeatWrapping;
        return tex;
      });
      this.depthCache.set(id, p);
    }
    // Ohne Karte bleibt die Aussicht einfach flach: Das ist kein Grund, sie gar nicht zu zeigen
    return p.catch(() => undefined);
  }

  /** Lichtmaske der aktuellen Aussicht nachladen: Tagsüber kostet sie weder Download noch Grafikspeicher. */
  private async loadLights(): Promise<void> {
    const id = this.current;
    if (!id || this.lightsFor === id || !VIEWS[id].lights) return;
    this.lightsFor = id;
    let p = this.lightsCache.get(id);
    if (!p) {
      p = this.loader
        .loadAsync(`${import.meta.env.BASE_URL}views/${VIEWS[id].file.replace('.jpg', '_lights.jpg')}`)
        .then((t) => {
          t.colorSpace = THREE.SRGBColorSpace;
          t.wrapS = THREE.RepeatWrapping;
          t.anisotropy = Math.min(this.anisotropy, 4);
          return t;
        })
        // Ohne Maske bleibt die Nacht einfach dunkel wie bisher
        .catch(() => undefined);
      this.lightsCache.set(id, p);
    }
    const tex = await p;
    if (this.current !== id) return;
    this.lightsMap = tex;
    this.applyLight();
  }

  /** Tiefe der Aussicht an- oder abschalten. */
  setDepth(on: boolean): void {
    this.depthOn = on;
    setPanoramaDepth(on ? this.depthMap : undefined, this.current ? VIEWS[this.current].depth : undefined);
  }

  private load(id: ViewId): Promise<THREE.Texture> {
    const key = this.viewKey(id);
    let p = this.cache.get(key);
    if (!p) {
      p = this.loader.loadAsync(`${import.meta.env.BASE_URL}views/${key}`).then(async (tex) => {
        // Vorab entpacken, sonst ruckelt das erste Bild mit der neuen Aussicht
        await (tex.image as HTMLImageElement).decode?.().catch(() => undefined);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = THREE.RepeatWrapping;
        tex.repeat.x = -1;
        // Das Panorama wird fast frontal betrachtet, mehr brächte nur teure Texturzugriffe
        tex.anisotropy = Math.min(this.anisotropy, 4);
        return tex;
      });
      // Ein gescheiterter Download darf später noch einmal versucht werden
      p.catch(() => this.cache.delete(key));
      this.cache.set(key, p);
    }
    return p;
  }

  private tex(file: string, repeat: [number, number], color: boolean, anisotropy = 4): THREE.Texture {
    const t = this.loader.load(`${import.meta.env.BASE_URL}textures/${file}`);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(...repeat);
    t.anisotropy = Math.min(this.anisotropy, anisotropy);
    if (color) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  private deskMaterial(): THREE.MeshStandardMaterial {
    // Maßstab und Richtung der Maserung legt woodBox fest
    const repeat: [number, number] = [1, 1];
    return new THREE.MeshStandardMaterial({
      // Nur auf der flach betrachteten Tischplatte lohnt sich die Mehrarbeit, und nur bei der Farbe
      map: this.tex('desk_diff.jpg', repeat, true, 8),
      normalMap: this.tex('desk_nor.jpg', repeat, false),
      roughnessMap: this.tex('desk_rough.jpg', repeat, false),
      // Dunkler und matter als der Scan: Sonst spiegelt das Holz das Fensterlicht milchig
      color: '#c9b3a2',
      roughness: 1,
      normalScale: new THREE.Vector2(0.5, 0.5),
    });
  }

  private buildDesk(mat: THREE.Material): THREE.Object3D {
    const g = new THREE.Group();
    const depth = 110;
    const cz = WALL_Z + depth / 2 - 2;
    const top = woodBox(180, 3, depth, mat, 1);
    top.position.set(0, DESK_Y - 1.5, cz);
    top.castShadow = top.receiveShadow = true;
    g.add(top);
    // Zarge und Beine
    const apron = woodBox(170, 9, depth - 10, mat, 2);
    apron.position.set(0, DESK_Y - 7.5, cz);
    g.add(apron);
    const legH = 76 - 3;
    for (const x of [-82, 82]) {
      for (const z of [cz - depth / 2 + 6, cz + depth / 2 - 6]) {
        const leg = woodBox(6, legH, 6, mat, x + z);
        leg.position.set(x, DESK_Y - 3 - legH / 2, z);
        leg.castShadow = true;
        g.add(leg);
      }
    }
    return g;
  }

  /** Wandfläche mit UVs im Weltmaßstab (1 Kachel = 60 cm). */
  private wallPlane(mat: THREE.Material, w: number, h: number, u0: number, v0: number): THREE.Mesh {
    const geo = new THREE.PlaneGeometry(w, h);
    const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (u0 + uv.getX(i) * w) / 60, (v0 + uv.getY(i) * h) / 60);
    const m = new THREE.Mesh(geo, mat);
    m.receiveShadow = true;
    // Die Wand hält die Sonne ab: Licht fällt nur durch die Scheiben herein
    m.castShadow = true;
    return m;
  }

  /** Raumhülle: Rückwand mit Fensteröffnung, Seitenwände, Vorderwand, Boden, Decke, Fußleisten. */
  private buildShell(): THREE.Object3D {
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({
      map: this.tex('wall_diff.jpg', [1, 1], true),
      normalMap: this.tex('wall_nor.jpg', [1, 1], false),
      roughnessMap: this.tex('wall_rough.jpg', [1, 1], false),
      roughness: 0.95,
      normalScale: new THREE.Vector2(0.6, 0.6),
    });
    // Die Putztextur ist mittelgrau – Farbe über 1 hellt sie zu gebrochenem Weiß auf
    mat.color.set(WALL_COLOR).multiplyScalar(1.15);
    // Die Fensterwand steht im Gegenlicht und bekäme nur Umgebungslicht: Zurückgeworfenes Raumlicht hält sie weiß
    this.backWallMat = mat.clone();
    this.backWallMat.emissive.set(WALL_COLOR);
    this.backWallMat.emissiveMap = mat.map;
    const R = ROOM;
    const H = R.ceil - R.floor;
    const D = R.z1 - R.z0;
    const W = R.x1 - R.x0;

    // Rückwand aus vier Teilen um das Fenster
    const pieces: [number, number, number, number][] = [
      [R.x0, WIN.x0, R.floor, R.ceil],
      [WIN.x1, R.x1, R.floor, R.ceil],
      [WIN.x0, WIN.x1, WIN.y1, R.ceil],
      [WIN.x0, WIN.x1, R.floor, WIN.y0],
    ];
    for (const [x0, x1, y0, y1] of pieces) {
      const m = this.wallPlane(this.backWallMat, x1 - x0, y1 - y0, x0, y0);
      m.position.set((x0 + x1) / 2, (y0 + y1) / 2, WALL_Z);
      g.add(m);
    }
    // Seitenwände und Vorderwand (zeigen nach innen)
    const left = this.wallPlane(mat, D, H, 0, R.floor);
    left.rotation.y = Math.PI / 2;
    left.position.set(R.x0, (R.floor + R.ceil) / 2, (R.z0 + R.z1) / 2);
    const right = this.wallPlane(mat, D, H, 0, R.floor);
    right.rotation.y = -Math.PI / 2;
    right.position.set(R.x1, (R.floor + R.ceil) / 2, (R.z0 + R.z1) / 2);
    const front = this.wallPlane(mat, W, H, 0, R.floor);
    front.rotation.y = Math.PI;
    front.position.set(0, (R.floor + R.ceil) / 2, R.z1);
    g.add(left, right, front);

    // Decke
    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ color: '#f6f3ee', roughness: 1 }));
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(0, R.ceil, (R.z0 + R.z1) / 2);
    ceiling.castShadow = true;
    g.add(ceiling);

    // Dielenboden
    const repeat: [number, number] = [W / 120, D / 120];
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(W, D),
      new THREE.MeshStandardMaterial({
        map: this.tex('floor_diff.jpg', repeat, true),
        normalMap: this.tex('floor_nor.jpg', repeat, false),
        roughnessMap: this.tex('floor_rough.jpg', repeat, false),
        roughness: 0.7,
      }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, R.floor, (R.z0 + R.z1) / 2);
    floor.receiveShadow = true;
    g.add(floor);

    // Weiße Fußleisten
    const skirtMat = new THREE.MeshStandardMaterial({ color: '#f2eee6', roughness: 0.5 });
    const skirt = (w: number, x: number, z: number, rotY: number) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, 9, 1.4), skirtMat);
      b.position.set(x, R.floor + 4.5, z);
      b.rotation.y = rotY;
      g.add(b);
    };
    skirt(W, 0, R.z0 + 0.7, 0);
    skirt(W, 0, R.z1 - 0.7, 0);
    skirt(D, R.x0 + 0.7, (R.z0 + R.z1) / 2, Math.PI / 2);
    skirt(D, R.x1 - 0.7, (R.z0 + R.z1) / 2, Math.PI / 2);
    return g;
  }

  /** Deko: Regal mit Pflanze und Büchern, Bild, Tasse, Kerze, Schreibtisch-Kleinigkeiten, Vorhänge, Lichterkette. */
  private buildDecor(m: DecorMaterials): THREE.Object3D {
    const g = new THREE.Group();
    // Bild an der linken Wand
    const picture = buildPicture(m, 44, 30, 11);
    picture.rotation.y = Math.PI / 2;
    picture.position.set(ROOM.x0 + 0.2, 52, 25);
    g.add(picture);

    // Regal an der rechten Wand mit Büchern und zweiter Pflanze
    const rightShelf = buildShelf(m, 60, 18);
    rightShelf.rotation.y = -Math.PI / 2;
    rightShelf.position.set(ROOM.x1, 46, 30);
    const rightBooks = buildBooks(21, 10, 18);
    rightBooks.rotation.y = -Math.PI / 2;
    rightBooks.position.set(ROOM.x1 - 16, 48, 14);
    const rightPlant = buildTrailingPlant(42, new THREE.Vector3(-1, 0, 0), 40);
    rightPlant.position.set(ROOM.x1 - 8, 48, 48);
    g.add(rightShelf, rightBooks, rightPlant);

    // Kaffeetasse rechts neben der Maschine
    const mug = buildCoffeeSet();
    mug.position.set(MUG_POS.x, DESK_Y, MUG_POS.z);
    mug.rotation.y = -MUG_TURN;
    this.steam.group.position.set(MUG_POS.x, DESK_Y + COFFEE_Y, MUG_POS.z);
    g.add(mug, this.steam.group);

    // Kerze hinter der Tasse
    this.candle.group.position.set(CANDLE_POS.x, DESK_Y, CANDLE_POS.z);
    g.add(this.candle.group);

    // Schreibtischlampe links hinten, ihr Licht fällt aufs Papier
    this.lamp.group.position.copy(LAMP_POS);
    g.add(this.lamp.group);

    // Schreibtisch-Kleinigkeiten
    const stack = buildBookStack(9);
    stack.position.set(BOOKS_POS.x, DESK_Y, BOOKS_POS.z);
    stack.rotation.y = Math.PI / 2 - 0.15;
    this.radio.group.position.set(RADIO_POS.x, DESK_Y, RADIO_POS.z);
    this.radio.group.rotation.y = -0.3;
    g.add(this.radio.group);
    const pencils = buildPencilCup(4);
    pencils.position.set(PENCILS_POS.x, DESK_Y, PENCILS_POS.z);
    this.paper.group.position.set(STACK_POS.x, DESK_Y, STACK_POS.z);
    this.paper.group.rotation.y = -0.12;
    g.add(stack, pencils, this.paper.group);

    // Vorhänge an einer Stange und Lichterkette über dem Fenster
    this.buildCurtains();
    g.add(this.curtains);
    g.add(this.fairy.group);
    // Was sich bewegt oder umschaltet, bleibt getrennt; diese Teile fügen ihr Festes selbst zusammen
    mergeStatic(g, [this.curtains, this.candle.group, this.lamp.group, this.radio.group, this.paper.group, this.steam.group, this.fairy.group]);
    return g;
  }

  /** Vorhänge mit Stange, Endknäufen und Ringen. */
  private buildCurtains(): void {
    const g = this.curtains;
    const rodY = WIN.y1 + 8;
    const rodZ = WALL_Z + 3.4;
    const iron = new THREE.MeshStandardMaterial({ color: '#2b2118', metalness: 0.7, roughness: 0.42 });
    const brass = new THREE.MeshStandardMaterial({ color: '#a8823f', metalness: 1, roughness: 0.38 });
    const rodLength = WIN.x1 - WIN.x0 + 44;
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, rodLength, 16), iron);
    rod.rotation.z = Math.PI / 2;
    rod.position.set(0, rodY, rodZ);
    g.add(rod);
    for (const side of [-1, 1]) {
      const knob = new THREE.Mesh(new THREE.SphereGeometry(1.35, 16, 12), iron);
      knob.position.set((side * rodLength) / 2, rodY, rodZ);
      const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.7, 2.4, 3.4), iron);
      bracket.position.set(side * (rodLength / 2 - 3), rodY - 0.5, WALL_Z + 1.7);
      g.add(knob, bracket);
    }

    const WIDTH = 26;
    const height = rodY - 0.5 - DESK_Y;
    const parts = ([[-1, 3], [1, 8]] as const).map(([side, seed]) => {
      const x = side * (WIN.x1 + 10 - WIDTH / 2);
      const geo = buildCurtainGeometry(WIDTH, height, seed);
      geo.translate(x, rodY - 0.3, rodZ - 1.2);
      // Ringe tragen den Stoff
      for (let i = 0; i < 9; i++) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.11, 8, 18), brass);
        ring.rotation.y = Math.PI / 2;
        ring.position.set(x - WIDTH / 2 + ((i + 0.5) * WIDTH) / 9, rodY - 0.15, rodZ);
        g.add(ring);
      }
      return geo;
    });
    this.curtainMat = curtainMaterial(CURTAIN_COLOR);
    this.curtainMat.emissive.set(CURTAIN_COLOR);
    const cloth = new THREE.Mesh(mergeGeometries(parts), this.curtainMat);
    // Keine empfangenen Schatten: die Kerzen-Cubemap zeichnet sonst harte Streifen in die Falten
    cloth.castShadow = true;
    mergeStatic(g);
    g.add(cloth);
  }

  /** Fensterlaibung (Wandstärke). */
  private buildReveal(): THREE.Object3D {
    const g = new THREE.Group();
    const depth = 8;
    const reveal = new THREE.MeshStandardMaterial({ color: '#efe9df', roughness: 0.95 });
    const sides: [number, number, number, number, number][] = [
      [WIN.x0, (WIN.y0 + WIN.y1) / 2, 0.01, WIN.y1 - WIN.y0, 0],
      [WIN.x1, (WIN.y0 + WIN.y1) / 2, 0.01, WIN.y1 - WIN.y0, 0],
      [(WIN.x0 + WIN.x1) / 2, WIN.y1, WIN.x1 - WIN.x0, 0.01, 0],
      [(WIN.x0 + WIN.x1) / 2, WIN.y0, WIN.x1 - WIN.x0, 0.01, 0],
    ];
    for (const [x, y, w, h] of sides) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w || 0.5, h || 0.5, depth), reveal);
      b.position.set(x, y, WALL_Z - depth / 2);
      g.add(b);
    }
    return g;
  }

  /** Scheibe: spiegelnde Schicht, Schmutz und Regen. Rahmen und Form kommen aus WindowStyles. */
  private buildGlass(): THREE.Object3D {
    const g = new THREE.Group();
    const z = WALL_Z - 6;
    const w = WIN.x1 - WIN.x0;
    const h = WIN.y1 - WIN.y0;
    const cx = (WIN.x0 + WIN.x1) / 2;
    const cy = (WIN.y0 + WIN.y1) / 2;
    const glass = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.05, metalness: 0, transparent: true, opacity: 0.08, depthWrite: false }),
    );
    glass.position.set(cx, cy, z - 0.2);
    const dirt = new THREE.Mesh(new THREE.PlaneGeometry(w, h), this.glassDirt);
    dirt.position.set(cx, cy, z - 0.15);
    this.rainGlass.mesh.position.set(cx, cy, z - 0.1);
    g.add(glass, dirt, this.rainGlass.mesh);
    return g;
  }
}
