import { trackTitle, TRACKS, type TrackId } from '../audio/Music';
import { DONATE_URL } from '../config';
import { LAYOUTS, type LayoutId } from '../input/layouts';
import { layoutText } from '../state/TextLayout';
import { VIEWS, type ViewId } from '../scene/Room';
import type { RoomTargetId } from '../scene/Targets';
import type { CameraView } from '../scene/Scene';
import { QUALITIES, type Quality, type QualityChoice } from '../scene/Quality';
import { RIBBONS, type RibbonId } from '../state/Document';
import { BODY_COLORS, MODELS, type BodyColorId, type ModelId } from '../typewriter/materials';
import { APP_VERSION } from '../version';
import { isPhone } from './Device';
import { strings, type Lang } from './i18n';
import { icon, type IconName } from './Icons';
import { activeMood, MOODS, type MoodId } from './Moods';
import type { Settings, TextSize } from './Settings';
import type { PaperTone } from '../paper/InkCanvas';

export interface OverlayActions {
  onView(view: CameraView): void;
  onNewSheet(): void;
  onExport(kind: 'png' | 'pdf' | 'txt'): void;
  onSettings(next: Settings): void;
  onKeyboard(): void;
  /** Oberfläche tritt beim Tippen zurück oder kommt wieder. */
  onUiVisible(on: boolean): void;
  onRead(): void;
  onShare(): void;
  onNewDocument(): void;
  onLetterPlay(): void;
  onLetterSkip(): void;
  onLetterWrite(): void;
  /** Smartphone: Text abtippen lassen, Tempo, Überspringen und von vorn. */
  onPhoneStart(text: string): void;
  onPhoneSpeed(fast: boolean): void;
  onPhoneSkip(): void;
  onPhoneNew(): void;
}

export type LetterState = 'ready' | 'playing' | 'done';
export type PhoneState = 'input' | 'playing' | 'done';
/** Reiter der Einstellungen; „Start“ gibt es nur, wenn die Werkzeugleiste aus Platzgründen fehlt. */
type PanelTab = 'start' | 'writing' | 'graphics' | 'sound' | 'general';
/** Teile des Atmosphäre-Menüs */
type AirTab = 'moods' | 'places' | 'music';

/** Längere Texte tippt auch die geduldigste Maschine nicht mehr in vertretbarer Zeit. */
const PHONE_MAX_CHARS = 30000;

const touch = matchMedia('(pointer: coarse)');
/** Wenig Platz (Smartphone): Werkzeugleiste verschwindet ins Zahnrad-Menü. */
const small = matchMedia('(max-width: 820px), (max-height: 520px)');
/** So viele Anschläge, dann blendet sich die Oberfläche aus. */
const TYPING_HIDE_AFTER = 3;

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};

/** Knopf mit Symbol und Text; der Text bleibt als Tooltip, falls er aus Platzgründen ausgeblendet wird. */
const toolBtn = (name: IconName, label: string, title = label, cls = ''): HTMLButtonElement => {
  const b = el('button', `btn with-icon ${cls}`.trim());
  b.append(icon(name), el('span', 'lbl', label));
  b.title = title;
  b.setAttribute('aria-label', title);
  return b;
};

const iconBtn = (name: IconName, title: string, cls = ''): HTMLButtonElement => {
  const b = el('button', `btn icon ${cls}`.trim());
  b.append(icon(name));
  b.title = title;
  b.setAttribute('aria-label', title);
  return b;
};

const MOOD_ICONS: Record<MoodId, IconName> = { rainnight: 'rain', sunday: 'coffee', kyoto: 'leaf', winter: 'snow', stars: 'stars', bosporus: 'waves', rio: 'waves', paris: 'coffee', udaipur: 'sun', elmina: 'waves', granada: 'sunset', laboca: 'rain', andes: 'mountain', serengeti: 'sun', alps: 'mountain', nordic: 'snow', manhattan: 'city', dubai: 'moon' };

/** Symbol in der Beschriftung am Mauszeiger. */
const ROOM_ICONS: Record<RoomTargetId, IconName> = { candle: 'flame', lamp: 'lamp', window: 'window', stack: 'read', radio: 'music', mug: 'coffee' };

/** Kleiner Pfeil für alles, was aufklappt. */
const chevronIcon = (): SVGSVGElement => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 10 6');
  svg.setAttribute('class', 'chevron');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = '<path d="M1 1l4 4 4-4"/>';
  return svg;
};

/** HTML-Oberfläche über der 3D-Szene: Werkzeugleiste, Einstellungen, Startschirm, Hinweise. */
export class Overlay {
  private readonly root: HTMLElement;
  private settings: Settings;
  private view: CameraView = 'machine';
  private started = false;
  private panelOpen = false;
  /** Offenes Klappmenü in der Leiste */
  private menu?: 'doc' | 'air';
  private airTab: AirTab = 'moods';
  /** „Erweitert“ in den Grafikeinstellungen ist aufgeklappt */
  private advanced = false;
  /** Bedienung mit der Tastatur (F10): Dann bleibt der Fokus beim Neuzeichnen stehen */
  private keyboardNav = false;
  private panelTab: PanelTab = small.matches ? 'start' : 'writing';
  private labelFor?: RoomTargetId;
  private phone?: PhoneState;
  private phoneText = '';
  private phoneFast = false;
  private coffeeOpen = false;
  private typed = 0;
  private uiHidden = false;
  private readonly label = el('div', 'room-label');
  private readonly fps = el('div', 'fps');
  /** Die Stufe, die bei „Auto“ gerade läuft */
  private running?: Quality;
  private pages = 0;
  private letter?: LetterState;
  private keyboardOpen = false;
  private toastTimer = 0;

  constructor(root: HTMLElement, settings: Settings, private readonly actions: OverlayActions) {
    this.root = root;
    this.settings = { ...settings };
    this.label.hidden = true;
    document.body.append(this.label, this.fps);
    this.render();
    small.addEventListener('change', () => this.render());
    // Ein Klick daneben schließt die Klappmenüs wieder. Erst beim Klick, nicht schon beim Drücken:
    // Sonst baut das Neuzeichnen den Knopf unter dem Zeiger ab und der Klick auf ihn geht verloren.
    window.addEventListener('click', (e) => {
      const target = e.target as Element;
      // Ein Knopf im Menü ist nach dem Neuzeichnen nicht mehr im Dokument: Das war kein Klick daneben
      if (!this.menu || !target.isConnected || target.closest?.('.menu-wrap')) return;
      this.menu = undefined;
      this.render();
    });
    window.addEventListener('pointerdown', () => (this.keyboardNav = false));
  }

  get isStarted(): boolean {
    return this.started;
  }

  get isUiHidden(): boolean {
    return this.uiHidden;
  }

  /** Die Oberfläche hat die Tastatur: Die Maschine tippt dann nicht mit. */
  get hasKeyboard(): boolean {
    return this.keyboardNav && !!document.activeElement?.closest('#ui');
  }

  /** F10 wie in Desktop-Programmen: Tab und Enter gelten der Oberfläche, bis Esc zurückführt. */
  focusUi(): void {
    if (isPhone) return;
    this.revealUi();
    this.keyboardNav = true;
    this.root.querySelector<HTMLElement>('.panel button, .drop-menu button, .toolbar button')?.focus();
  }

  /** Jeder Anschlag: Nach den ersten Buchstaben tritt alles zurück, nur das Schreiben bleibt. */
  noteTyping(): void {
    if (isPhone) return;
    if (this.letter || this.panelOpen || this.coffeeOpen || this.uiHidden) return;
    if (++this.typed >= TYPING_HIDE_AFTER) this.setUiHidden(true);
  }

  /** Mausbewegung oder Berührung: Die Oberfläche ist sofort wieder da. */
  revealUi(): void {
    this.typed = 0;
    if (this.uiHidden) this.setUiHidden(false);
  }

  private setUiHidden(on: boolean): void {
    this.uiHidden = on;
    if (on && this.menu) {
      this.menu = undefined;
      this.render();
    }
    document.body.classList.toggle('typing', on);
    if (on) this.setRoomLabel(undefined, 0, 0);
    this.actions.onUiVisible(!on);
  }

  /** Beschriftung am Mauszeiger über einem Ding im Zimmer. */
  setRoomLabel(id: RoomTargetId | undefined, x: number, y: number): void {
    this.label.hidden = !id;
    if (id !== this.labelFor) {
      this.labelFor = id;
      if (id) this.label.replaceChildren(icon(ROOM_ICONS[id]), this.t.roomLabels[id]);
    }
    if (!id) return;
    this.label.style.transform = `translate(${Math.min(x + 16, innerWidth - 300)}px, ${Math.max(y - 34, 6)}px)`;
  }

  /** Bildrate in der Ecke; unter 80 % des Ziels kommt der Rechner nicht mehr mit. */
  setFps(fps: number, target: number): void {
    if (this.fps.hidden) return;
    this.fps.textContent = `${fps} / ${target} fps`;
    this.fps.classList.toggle('slow', fps < target * 0.8);
  }

  /** Tatsächliche Grafikstufe, für die Anzeige hinter „Auto“. */
  setQuality(q: Quality): void {
    this.running = q;
    if (this.panelOpen) this.render();
  }

  /** Esc: das oberste Fenster schließen. Liefert false, wenn keines offen war. */
  closeTop(): boolean {
    if (!this.coffeeOpen && !this.panelOpen && !this.menu) return false;
    if (this.menu) this.menu = undefined;
    else if (this.coffeeOpen) this.coffeeOpen = false;
    else this.panelOpen = false;
    this.render();
    return true;
  }

  /** Einstellungen von außen ändern (Dinge im Zimmer, automatische Grafik). */
  change(patch: Partial<Settings>): void {
    this.update(patch);
  }

  get isPanelOpen(): boolean {
    return this.panelOpen;
  }

  /** Startschirm ausblenden (erste Eingabe). */
  start(): void {
    if (this.started) return;
    this.started = true;
    this.root.classList.add('started');
    this.root.querySelector('.start')?.classList.add('hidden');
  }

  /** Hält die Anzeige synchron, wenn die Kamera von außen wechselt (Bildschirmtastatur). */
  setView(view: CameraView): void {
    this.view = view;
    this.render();
  }

  /** Anzahl fertiger Blätter für die Fußzeile. */
  setPages(n: number): void {
    this.pages = n;
    this.render();
  }

  setLetter(state: LetterState | undefined): void {
    this.letter = state;
    this.render();
  }

  setKeyboardOpen(open: boolean): void {
    this.keyboardOpen = open;
    this.root.querySelector('.kb')?.classList.toggle('active', open);
  }

  /** Smartphone: Eingabefeld, laufende Simulation oder fertig. */
  setPhone(state: PhoneState): void {
    this.phone = state;
    this.render();
  }

  openCoffee(): void {
    this.coffeeOpen = true;
    this.render();
  }

  toast(msg: string): void {
    const t = this.root.querySelector<HTMLElement>('.toast')!;
    t.textContent = msg;
    t.classList.add('show');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => t.classList.remove('show'), 4000);
  }

  get t() {
    return strings(this.settings.lang);
  }

  private update(patch: Partial<Settings>): void {
    this.settings = { ...this.settings, ...patch };
    this.actions.onSettings(this.settings);
    this.render();
  }

  private render(): void {
    const t = this.t;
    const s = this.settings;
    const scrolled = ['.panel-body', '.air-body'].map((q) => [q, this.root.querySelector(q)?.scrollTop ?? 0] as const);
    const focused = this.hasKeyboard ? this.focusKey(document.activeElement as HTMLElement) : undefined;
    this.root.replaceChildren();
    this.root.classList.toggle('compact', small.matches);
    document.documentElement.lang = s.lang;
    this.fps.hidden = isPhone || !s.fps;
    if (isPhone) {
      this.renderPhone();
      this.root.append(el('div', 'toast'));
      return;
    }

    // Werkzeugleiste: nur, was man beim Schreiben braucht; auf kleinen Displays steckt der Rest hinter dem Zahnrad
    const bar = el('nav', 'toolbar');
    const gear = iconBtn('gear', t.settings, this.panelOpen ? 'active' : '');
    gear.setAttribute('aria-expanded', String(this.panelOpen));
    gear.onclick = () => {
      this.panelOpen = !this.panelOpen;
      this.menu = undefined;
      this.render();
    };
    const tools: HTMLElement[] = [];
    if (!small.matches) tools.push(...this.writingButtons(), el('span', 'sep'), this.documentMenu());
    if (!this.letter || !small.matches) tools.push(this.airMenu());
    if (touch.matches && !this.letter) {
      const kb = iconBtn('keyboard', t.keyboard, `kb${this.keyboardOpen ? ' active' : ''}`);
      // Fokus nicht vorab verlieren, sonst klappt die Tastatur zu und sofort wieder auf
      kb.onpointerdown = (e) => e.preventDefault();
      kb.onmousedown = (e) => e.preventDefault();
      kb.onclick = () => this.actions.onKeyboard();
      tools.push(kb);
    }
    tools.push(gear);
    bar.append(...tools);
    // Buttons sollen keinen Tastaturfokus behalten (sonst löst Leertaste/Enter sie aus)
    bar.querySelectorAll('button').forEach((b) => b.addEventListener('mouseup', () => b.blur()));
    this.root.append(bar);

    if (this.panelOpen) {
      const panel = this.renderPanel();
      this.root.append(panel);
    }
    for (const [q, top] of scrolled) this.root.querySelector(q)?.scrollTo(0, top);
    if (this.coffeeOpen) this.root.append(this.renderCoffee());
    if (this.letter) this.root.append(this.renderLetter());

    // Startschirm
    const start = el('div', `start${this.started ? ' hidden' : ''}`);
    start.append(el('h1', '', 'Schreibmaschine'), el('p', 'lead', t.start), el('p', 'sub', touch.matches ? t.startHintTouch : t.startHint), el('p', 'room-note', t.startRoom));
    this.root.classList.toggle('started', this.started);
    this.root.append(start);

    const hint = el('div', 'hint', t.hint);
    const sheet = this.pages ? `${t.pageOf(this.pages + 1)} · ` : '';
    const footer = el('footer', 'footer', `Schreibmaschine v${APP_VERSION} · ${sheet}${t.saved}`);
    footer.title = t.credits;
    this.root.append(hint, footer);
    const toast = el('div', 'toast');
    toast.setAttribute('role', 'status');
    this.root.append(toast);
    if (focused) this.restoreFocus(focused);
  }

  /** Woran ein Bedienelement nach dem Neuzeichnen wiederzuerkennen ist. */
  private focusKey(e: HTMLElement): string {
    const label = e.closest('.row')?.firstElementChild?.textContent ?? e.getAttribute('aria-label') ?? e.textContent;
    return `${e.tagName}|${label}`;
  }

  private restoreFocus(key: string): void {
    const all = [...this.root.querySelectorAll<HTMLElement>('button, input, select, a, summary')];
    // Hat sich die Beschriftung geändert, geht es am Anfang des offenen Fensters weiter
    (all.find((e) => this.focusKey(e) === key) ?? this.root.querySelector<HTMLElement>('.panel button, .drop-menu button, .toolbar button'))?.focus({ preventScroll: true });
  }

  /** Was man beim Schreiben ständig braucht. */
  private writingButtons(): HTMLElement[] {
    const t = this.t;
    const toPaper = this.view === 'machine';
    const viewBtn = toolBtn(toPaper ? 'paper' : 'machine', toPaper ? t.viewPaper : t.viewMachine);
    viewBtn.onclick = () => {
      this.view = this.view === 'machine' ? 'paper' : 'machine';
      this.actions.onView(this.view);
      this.render();
    };
    const readBtn = toolBtn('read', t.read, t.roomLabels.stack);
    readBtn.onclick = () => this.actions.onRead();
    if (this.letter) return [viewBtn, readBtn];
    const sheetBtn = toolBtn('sheet', t.newSheet, t.newSheetTitle);
    sheetBtn.onclick = () => this.actions.onNewSheet();
    return [viewBtn, readBtn, sheetBtn];
  }

  /** Was aus dem Manuskript hinausführt: speichern, teilen, neu anfangen. */
  private documentButtons(after: () => void = () => undefined): HTMLElement[] {
    const t = this.t;
    const items: HTMLElement[] = [];
    for (const [kind, label] of [['pdf', t.exportPdf], ['png', t.exportPng], ['txt', t.exportTxt]] as const) {
      const title = `${t.exportTitle} ${label}`;
      const b = toolBtn('download', label, title);
      b.onclick = () => {
        after();
        this.actions.onExport(kind);
      };
      items.push(b);
    }
    const share = toolBtn('share', t.share, t.shareTitle);
    share.onclick = () => {
      after();
      this.actions.onShare();
    };
    items.push(share);
    if (!this.letter) {
      const fresh = toolBtn('fresh', t.newDocument, t.newDocumentTitle);
      fresh.onclick = () => {
        this.panelOpen = false;
        after();
        this.render();
        this.actions.onNewDocument();
      };
      items.push(fresh);
    }
    return items;
  }

  /** Klappmenü in der Leiste: Knopf mit Pfeil, darunter der Inhalt, solange es offen ist. */
  private dropMenu(kind: 'doc' | 'air', toggle: HTMLButtonElement, cls: string, content: () => HTMLElement[]): HTMLElement {
    const wrap = el('div', 'menu-wrap');
    const open = this.menu === kind;
    toggle.classList.toggle('open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-haspopup', 'true');
    toggle.append(chevronIcon());
    toggle.onclick = () => {
      this.menu = open ? undefined : kind;
      // Beide klappen an derselben Stelle auf
      this.panelOpen = false;
      this.render();
    };
    wrap.append(toggle);
    if (open) {
      const menu = el('div', `drop-menu ${cls}`);
      menu.append(...content());
      wrap.append(menu);
    }
    return wrap;
  }

  /** Formate und Teilen, damit sie nicht dauerhaft Platz in der Leiste belegen. */
  private documentMenu(): HTMLElement {
    const t = this.t;
    return this.dropMenu('doc', toolBtn('download', t.document, t.documentTitle), 'doc-menu', () =>
      this.documentButtons(() => {
        this.menu = undefined;
        this.render();
      }),
    );
  }

  /** Alles, was die Stimmung macht, an einem Ort. Es bleibt beim Ausprobieren offen, das Zimmer ändert sich daneben. */
  private airMenu(): HTMLElement {
    const t = this.t;
    const s = this.settings;
    const active = activeMood(s);
    const label = active ? t.moodNames[active] : t.views[s.view].split(' – ')[0];
    return this.dropMenu('air', toolBtn(active ? MOOD_ICONS[active] : 'stars', label, `${t.air}: ${label}`, 'picker'), 'air-menu', () => {
      const chips = el('div', 'chips');
      const chip = (name: IconName, text: string, on: boolean, patch: Partial<Settings>) => {
        const b = toolBtn(name, text, text, `chip${on ? ' active' : ''}`);
        b.setAttribute('aria-pressed', String(on));
        b.onclick = () => this.update(patch);
        chips.append(b);
      };
      // Leuchtend heißt überall „an“
      chip('sun', t.day, s.time === 'day', { time: 'day' });
      chip('sunset', t.golden, s.time === 'golden', { time: 'golden' });
      chip('moon', t.night, s.time === 'night', { time: 'night' });
      chip('lamp', t.lampShort, s.lamp, { lamp: !s.lamp });
      chip('rain', t.rainShort, s.rain, { rain: !s.rain });
      chip(s.muted ? 'mute' : 'sound', t.soundShort, !s.muted, { muted: !s.muted });

      const tabs = this.tabRow<AirTab>([['moods', t.moods], ['places', t.view], ['music', t.music]], this.airTab, (id) => (this.airTab = id));
      const body = el('div', `air-body ${this.airTab}`);
      if (this.airTab === 'moods') body.append(...this.moodCards(active));
      else if (this.airTab === 'places') body.append(...this.placeCards());
      else body.append(...this.trackButtons());
      return [chips, tabs, body];
    });
  }

  private card(img: ViewId, name: string, sub: string, on: boolean, onPick: () => void, cls = ''): HTMLButtonElement {
    const card = el('button', `view-card${on ? ' active' : ''} ${cls}`.trim());
    card.setAttribute('aria-pressed', String(on));
    const pic = el('img');
    pic.src = `${import.meta.env.BASE_URL}views/preview/${img}.jpg`;
    pic.alt = '';
    pic.width = 240;
    pic.height = 150;
    card.append(pic, el('span', 'view-name', name));
    if (sub) card.append(el('span', 'view-sub', sub));
    card.onclick = onPick;
    return card;
  }

  /** Stimmungen: Ein Klick stellt Ort, Licht, Wetter und Musik zusammen. */
  private moodCards(active: MoodId | undefined): HTMLElement[] {
    const t = this.t;
    return (Object.keys(MOODS) as MoodId[]).map((id) => {
      const m = MOODS[id];
      const track = m.track ? trackTitle(m.track) : '';
      return this.card(m.view, t.moodNames[id], track && `♪ ${track}`, id === active, () => this.update(m), m.time === 'day' ? '' : m.time);
    });
  }

  private placeCards(): HTMLElement[] {
    const t = this.t;
    return (Object.keys(VIEWS) as ViewId[]).map((id) => {
      // „Paris – Über den Dächern“: oben der Ort, darunter der Zusatz
      const [name, sub = ''] = t.views[id].split(' – ');
      return this.card(id, name, sub, id === this.settings.view, () => this.update({ view: id }));
    });
  }

  private trackButtons(): HTMLElement[] {
    const t = this.t;
    const options: [TrackId | '', string][] = [['', t.musicOff], ...TRACKS.map((id): [TrackId, string] => [id, trackTitle(id)])];
    return options.map(([id, label]) => {
      const on = id === this.settings.track;
      const b = toolBtn(id ? 'music' : 'mute', label, label, `track${on ? ' active' : ''}`);
      b.setAttribute('aria-pressed', String(on));
      b.onclick = () => this.update({ track: id });
      return b;
    });
  }

  private tabRow<T extends string>(entries: [T, string][], current: T, pick: (id: T) => void): HTMLElement {
    const tabs = el('div', 'tabs');
    tabs.setAttribute('role', 'tablist');
    for (const [id, label] of entries) {
      const b = el('button', `tab${id === current ? ' active' : ''}`, label);
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', String(id === current));
      b.onclick = () => {
        pick(id);
        this.render();
        this.root.querySelector('.panel-body, .air-body')?.scrollTo(0, 0);
      };
      tabs.append(b);
    }
    return tabs;
  }

  /** Smartphone: kein Menü, nur Eingabefeld und danach eine kleine Leiste. */
  private renderPhone(): void {
    if (this.letter) {
      this.root.append(this.renderLetter());
      return;
    }
    if (this.phone === 'input') this.root.append(this.renderPhoneInput());
    else if (this.phone) this.root.append(this.renderPhoneBar());
  }

  private renderPhoneInput(): HTMLElement {
    const t = this.t;
    const box = el('section', 'phone-input');
    const area = el('textarea');
    area.placeholder = t.phonePlaceholder;
    area.maxLength = PHONE_MAX_CHARS;
    area.value = this.phoneText;
    area.setAttribute('aria-label', t.phonePlaceholder);
    const count = el('span', 'phone-count');
    const start = toolBtn('play', t.phoneStart, t.phoneStart, 'primary phone-start');
    const sync = () => {
      this.phoneText = area.value;
      const sheets = layoutText(area.value).length;
      start.disabled = !sheets;
      count.textContent = sheets ? t.phoneSheets(area.value.trim().length, sheets) : '';
    };
    area.oninput = sync;
    start.onclick = () => this.actions.onPhoneStart(this.phoneText);
    const row = el('div', 'phone-row');
    if (navigator.clipboard?.readText) {
      const paste = toolBtn('paste', t.phonePaste);
      paste.onclick = () => {
        navigator.clipboard
          .readText()
          .then((text) => {
            area.value = text.slice(0, PHONE_MAX_CHARS);
            sync();
          })
          .catch(() => this.toast(t.phonePasteFailed));
      };
      row.append(paste);
    }
    row.append(count);
    box.append(el('h1', '', t.phoneTitle), el('p', 'phone-lead', t.phoneText), area, row, start, el('p', 'credits', t.phoneRoom), el('p', 'credits', `Schreibmaschine v${APP_VERSION} · ${t.credits}`));
    sync();
    return box;
  }

  private renderPhoneBar(): HTMLElement {
    const t = this.t;
    const box = el('nav', 'phone-bar');
    const muted = this.settings.muted;
    const sound = iconBtn(muted ? 'mute' : 'sound', t.phoneSound);
    sound.onclick = () => this.update({ muted: !muted });
    if (this.phone === 'playing') {
      box.append(el('p', 'phone-hint', t.phoneCamera));
      const speed = toolBtn('fast', `${t.phoneSpeed} ${this.phoneFast ? '×4' : '×1'}`, t.phoneSpeed, this.phoneFast ? 'active' : '');
      speed.onclick = () => {
        this.phoneFast = !this.phoneFast;
        this.actions.onPhoneSpeed(this.phoneFast);
        this.render();
      };
      const skip = toolBtn('skip', t.letterSkip);
      skip.onclick = () => this.actions.onPhoneSkip();
      box.append(speed, skip, sound);
      return box;
    }
    const read = toolBtn('read', t.read);
    read.onclick = () => this.actions.onRead();
    const pdf = toolBtn('download', t.exportPdf, `${t.exportTitle} ${t.exportPdf}`);
    pdf.onclick = () => this.actions.onExport('pdf');
    const share = toolBtn('share', t.share, t.shareTitle);
    share.onclick = () => this.actions.onShare();
    const fresh = toolBtn('paper', t.phoneNew, t.phoneNew, 'primary');
    fresh.onclick = () => this.actions.onPhoneNew();
    box.append(read, pdf, share, sound, fresh);
    return box;
  }

  private renderLetter(): HTMLElement {
    const t = this.t;
    const box = el('section', 'panel letter');
    if (this.letter === 'ready') {
      const play = el('button', 'btn primary', t.letterPlay);
      play.onclick = () => this.actions.onLetterPlay();
      box.append(el('h2', '', t.letterTitle), el('p', '', t.letterText), play);
    } else if (this.letter === 'playing') {
      const skip = el('button', 'btn', t.letterSkip);
      skip.onclick = () => this.actions.onLetterSkip();
      box.append(skip);
    } else {
      const write = el('button', 'btn primary', t.letterWrite);
      write.onclick = () => this.actions.onLetterWrite();
      box.append(write);
    }
    return box;
  }

  private renderCoffee(): HTMLElement {
    const t = this.t;
    const box = el('section', 'panel coffee');
    box.append(el('h2', '', t.coffeeTitle), el('p', '', t.coffeeText));
    const link = el('a', 'btn primary', t.coffeeLink);
    link.href = DONATE_URL;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    const close = el('button', 'btn', t.close);
    close.onclick = () => {
      this.coffeeOpen = false;
      this.render();
    };
    box.append(link, close);
    return box;
  }

  /** Einstellungen nach Themen in Reitern; die Leiste ist nur die Abkürzung für das Häufigste. */
  private renderPanel(): HTMLElement {
    const t = this.t;
    const panel = el('section', 'panel settings');

    const head = el('header', 'panel-head');
    const close = iconBtn('close', t.close);
    close.onclick = () => {
      this.panelOpen = false;
      this.render();
    };
    head.append(el('h2', '', t.settings), close);

    // Auf großen Fenstern steckt „Start“ in der Leiste; beim Umschalten zurück auf den ersten Reiter
    const tab = !small.matches && this.panelTab === 'start' ? 'writing' : this.panelTab;
    const entries: [PanelTab, string][] = [['writing', t.groupWriting], ['graphics', t.groupGraphics], ['sound', t.groupSound], ['general', t.tabGeneral]];
    if (small.matches) entries.unshift(['start', t.tabStart]);
    const tabs = this.tabRow(entries, tab, (id) => (this.panelTab = id));

    const body = el('div', 'panel-body');
    if (tab === 'start') this.fillStartTab(body);
    else if (tab === 'writing') this.fillWritingTab(body);
    else if (tab === 'graphics') this.fillGraphicsTab(body);
    else if (tab === 'sound') this.fillSoundTab(body);
    else this.fillGeneralTab(body);
    panel.append(head, tabs, body);
    return panel;
  }

  /** Bausteine für die Zeilen eines Reiters. */
  private rows(body: HTMLElement) {
    const row = (label: string, control: HTMLElement) => {
      const r = el('label', 'row');
      r.append(el('span', '', label), control);
      body.append(r);
    };
    return {
      row,
      group: (label: string) => body.append(el('h3', '', label)),
      select: <T extends string>(label: string, value: T, options: [T, string][], onChange: (v: T) => void) => {
        const sel = el('select');
        for (const [v, text] of options) {
          const o = el('option', '', text);
          o.value = v;
          o.selected = v === value;
          sel.append(o);
        }
        sel.onchange = () => onChange(sel.value as T);
        row(label, sel);
      },
      toggle: (label: string, checked: boolean, onChange: (v: boolean) => void) => {
        const c = el('input');
        c.type = 'checkbox';
        c.className = 'switch';
        c.setAttribute('role', 'switch');
        c.checked = checked;
        c.onchange = () => onChange(c.checked);
        row(label, c);
      },
    };
  }

  /** Nur auf kleinen Displays: alles, was sonst in der Leiste sitzt. */
  private fillStartTab(body: HTMLElement): void {
    const tools = el('div', 'tools');
    tools.append(...this.writingButtons(), ...this.documentButtons());
    body.append(tools);
  }

  private fillWritingTab(body: HTMLElement): void {
    const t = this.t;
    const s = this.settings;
    const { group, select, toggle } = this.rows(body);
    group(t.groupMachine);
    select<ModelId>(t.model, s.model, (Object.keys(MODELS) as ModelId[]).map((id) => [id, t.models[id]]), (model) => this.update({ model, color: MODELS[model].color }));
    select<BodyColorId>(t.color, s.color, (Object.keys(BODY_COLORS) as BodyColorId[]).map((id) => [id, t.colors[id]]), (color) => this.update({ color }));
    select<RibbonId>(t.ribbon, s.ribbon, (Object.keys(RIBBONS) as RibbonId[]).map((id) => [id, t.ribbons[id]]), (ribbon) => this.update({ ribbon }));
    select<LayoutId>(t.layout, s.layout, (Object.keys(LAYOUTS) as LayoutId[]).map((id) => [id, LAYOUTS[id].label]), (layout) => this.update({ layout }));
    group(t.groupPaper);
    select<PaperTone>(t.paperTone, s.paperTone, [['classic', t.paperTones.classic], ['cream', t.paperTones.cream]], (paperTone) => this.update({ paperTone }));
    select<TextSize>(t.textSize, s.textSize, [['normal', t.textSizes.normal], ['large', t.textSizes.large], ['xlarge', t.textSizes.xlarge]], (textSize) => this.update({ textSize }));
    toggle(t.softWrap, s.softWrap, (softWrap) => this.update({ softWrap }));
    toggle(t.correction, s.correction, (correction) => this.update({ correction }));
    body.append(el('p', 'credits', t.correctionHint));
  }

  private fillGraphicsTab(body: HTMLElement): void {
    const t = this.t;
    const s = this.settings;
    const { select, toggle } = this.rows(body);
    const auto = s.quality === 'auto' && this.running ? t.qualityAutoNow(t.qualities[this.running]) : t.qualityAuto;
    select<QualityChoice>(t.quality, s.quality, [['auto', auto], ...QUALITIES.map((q): [Quality, string] => [q, t.qualities[q]])], (quality) => this.update({ quality }));
    body.append(el('p', 'credits', t.qualityHints[s.quality]));
    toggle(t.saver, s.saver, (saver) => this.update({ saver }));
    toggle(t.life, s.life, (life) => this.update({ life }));
    // Einzelne Effekte braucht kaum jemand: Sie stören nicht, sind aber noch da
    const more = el('details', 'advanced');
    more.open = this.advanced;
    more.ontoggle = () => (this.advanced = more.open);
    more.append(el('summary', '', t.advanced));
    const inner = this.rows(more);
    inner.toggle(t.viewDepth, s.viewDepth, (viewDepth) => this.update({ viewDepth }));
    inner.toggle(t.dust, s.dust, (dust) => this.update({ dust }));
    inner.toggle(t.shafts, s.shafts, (shafts) => this.update({ shafts }));
    inner.toggle(t.ao, s.ao, (ao) => this.update({ ao }));
    inner.toggle(t.fps, s.fps, (fps) => this.update({ fps }));
    more.append(el('p', 'credits', t.fpsHint));
    body.append(more);
  }

  private fillSoundTab(body: HTMLElement): void {
    const t = this.t;
    const s = this.settings;
    const { row, group, toggle } = this.rows(body);
    const slider = (label: string, key: 'volume' | 'musicVolume' | 'rainVolume' | 'ambienceVolume' | 'bellVolume' | 'returnVolume') => {
      const r = el('input');
      r.type = 'range';
      r.min = '0';
      r.max = '1';
      r.step = '0.05';
      r.value = String(s[key]);
      r.oninput = () => {
        this.settings[key] = Number(r.value);
        this.actions.onSettings(this.settings);
      };
      // Der Regler darf den Fokus nicht behalten, sonst läuft das Tippen danach ins Leere
      r.onpointerup = () => r.blur();
      r.onchange = () => r.blur();
      row(label, r);
    };
    toggle(t.mute, s.muted, (muted) => this.update({ muted }));
    group(t.groupMusic);
    slider(t.musicVolume, 'musicVolume');
    slider(t.rainVolume, 'rainVolume');
    slider(t.ambienceVolume, 'ambienceVolume');
    group(t.groupTyping);
    toggle(t.softStrike, s.softStrike, (softStrike) => this.update({ softStrike }));
    slider(t.volume, 'volume');
    slider(t.bellVolume, 'bellVolume');
    slider(t.returnVolume, 'returnVolume');
  }

  private fillGeneralTab(body: HTMLElement): void {
    const t = this.t;
    const s = this.settings;
    const { select, toggle } = this.rows(body);
    select<Lang>(t.language, s.lang, [['de', 'Deutsch'], ['en', 'English']], (lang) => this.update({ lang }));
    toggle(t.calm, s.calm, (calm) => this.update({ calm }));
    toggle(t.breathe, s.breathe, (breathe) => this.update({ breathe }));
    toggle(t.hints, s.hints, (hints) => this.update({ hints, hintsSeen: hints ? [] : s.hintsSeen }));
    body.append(el('p', 'credits', t.keysHint));
    const extras = el('div', 'tools');
    if (document.documentElement.requestFullscreen) {
      const fs = toolBtn('fullscreen', t.fullscreen);
      fs.onclick = () => {
        if (document.fullscreenElement) void document.exitFullscreen();
        else void document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => undefined);
      };
      extras.append(fs);
    }
    if (DONATE_URL) {
      const coffee = el('button', 'btn', t.coffee);
      coffee.onclick = () => this.openCoffee();
      extras.append(coffee);
    }
    if (extras.childElementCount) body.append(extras);
    body.append(el('p', 'credits', t.credits));
  }
}
