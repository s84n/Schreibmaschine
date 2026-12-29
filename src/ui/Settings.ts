import { TRACKS, type TrackId } from '../audio/Music';
import type { LayoutId } from '../input/layouts';
import type { ViewId } from '../scene/Room';
import type { TimeOfDay } from '../scene/Scene';
import type { QualityChoice } from '../scene/Quality';
import type { RibbonId } from '../state/Document';
import type { BodyColorId, ModelId } from '../typewriter/materials';
import type { PaperTone } from '../paper/InkCanvas';
import type { Lang } from './i18n';

export type TextSize = 'normal' | 'large' | 'xlarge';

export interface Settings {
  layout: LayoutId;
  lang: Lang;
  volume: number;
  muted: boolean;
  quality: QualityChoice;
  color: BodyColorId;
  view: ViewId;
  track: TrackId | '';
  musicVolume: number;
  rainVolume: number;
  /** Leise Geräusche vor dem Fenster, passend zur Aussicht */
  ambienceVolume: number;
  time: TimeOfDay;
  ribbon: RibbonId;
  model: ModelId;
  rain: boolean;
  dust: boolean;
  /** Parallaxe und Dunst in der Aussicht */
  viewDepth: boolean;
  shafts: boolean;
  life: boolean;
  ao: boolean;
  /** Sanfter Umbruch am Zeilenende */
  softWrap: boolean;
  /** Korrekturband: Rücktaste entfernt das Zeichen */
  correction: boolean;
  /** Schreibtischlampe an */
  lamp: boolean;
  /** Gedämpfter Anschlag */
  softStrike: boolean;
  bellVolume: number;
  returnVolume: number;
  /** Bildrate in der Ecke anzeigen */
  fps: boolean;
  /** Akku-Modus */
  saver: boolean;
  /** Ruhige Bewegung */
  calm: boolean;
  /** Die Kamera atmet leicht und nickt mit den Anschlägen */
  breathe: boolean;
  textSize: TextSize;
  paperTone: PaperTone;
  /** Leuchtende Punkte an den bedienbaren Dingen */
  hints: boolean;
  /** Dinge, die schon einmal benutzt wurden und keinen Punkt mehr brauchen */
  hintsSeen: string[];
}

const KEY = 'schreibmaschine.settings';
/** Stand der gespeicherten Einstellungen; fehlt er, stammen sie aus der Zeit vor v1.19 */
const FORMAT = 3;

function defaults(): Settings {
  const lang: Lang = navigator.language.toLowerCase().startsWith('de') ? 'de' : 'en';
  return {
    layout: lang === 'de' ? 'qwertz' : 'qwerty',
    lang,
    volume: 0.9,
    muted: false,
    quality: 'auto',
    color: 'sage',
    view: 'alps',
    track: '',
    musicVolume: 0.7,
    rainVolume: 0.7,
    ambienceVolume: 0.6,
    time: 'day',
    ribbon: 'black',
    model: 'reise',
    rain: false,
    dust: true,
    viewDepth: true,
    shafts: true,
    life: true,
    ao: true,
    softWrap: true,
    correction: false,
    lamp: true,
    softStrike: false,
    bellVolume: 1,
    returnVolume: 1,
    fps: false,
    saver: false,
    calm: matchMedia('(prefers-reduced-motion: reduce)').matches,
    breathe: true,
    textSize: 'normal',
    paperTone: 'classic',
    hints: true,
    hintsSeen: [],
  };
}

export function loadSettings(): Settings {
  const base = defaults();
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return base;
    // Bis v0.12 war Regen ein Wert der entfernten Einstellung „Geräuschkulisse“
    // Bis v0.18 war Musik ein Schalter für das generative Stück: wer sie hörte, bekommt den ersten Song
    const { ambience, music, format, ...stored } = JSON.parse(raw) as Partial<Settings> & { ambience?: string; music?: boolean; format?: number };
    const merged = { ...base, ...stored, ...(ambience === 'rain' ? { rain: true } : {}) };
    // Bis v1.18 war die Grafikstufe geraten und die Bildrate immer eingeblendet: einmal auf die neuen Vorgaben
    if (!format) Object.assign(merged, { quality: base.quality, fps: base.fps });
    if (music && stored.track === undefined) merged.track = TRACKS[0];
    // Bis v0.20 teilten sich Musik und Regen einen Regler: Der Regen bleibt so laut wie zuletzt
    if (stored.rainVolume === undefined && stored.musicVolume !== undefined) merged.rainVolume = stored.musicVolume;
    // Bis v1.20 waren die Regler linear: umrechnen, damit alles so laut bleibt wie eingestellt
    if ((format ?? 0) < 3) {
      for (const key of ['volume', 'musicVolume', 'rainVolume', 'bellVolume', 'returnVolume'] as const) {
        if (stored[key] !== undefined || (key === 'rainVolume' && stored.musicVolume !== undefined)) merged[key] = Math.sqrt(merged[key]);
      }
    }
    // Bis v0.19 hieß „America“ noch „Song 1“
    if ((merged.track as string) === 'SchreibMaschine - Song 1') merged.track = 'SchreibMaschine - America';
    if (merged.track && !TRACKS.includes(merged.track)) merged.track = '';
    return merged;
  } catch {
    return base;
  }
}

export function saveSettings(s: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...s, format: FORMAT }));
  } catch {
    /* ignorieren */
  }
}
