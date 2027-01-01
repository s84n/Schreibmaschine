# Schreibmaschine – Projektplan (`plan.md`)

> Zentrale Quelle für alle Planungsdetails. Jede Planänderung wird hier festgehalten (mit Versionsnummer).

**Aktuelle Planversion:** v0.40.0 (2027-01-02) · **Aktuelle App-Version:** v1.22.1

---

## 1. Context / Ziel

„Schreibmaschine“ ist ein browserbasierter Schreibmaschinen-Simulator. Man tippt auf der echten Tastatur,
die Website zeigt eine realistische 3D-Reiseschreibmaschine, deren Teile sich wie im Original bewegen
(Taste sinkt ein → Typenhebel schwingt hoch → schlägt aufs Papier → Wagen rückt vor). Sounds sind
originalgetreu. Hosting über **GitHub Pages**, installierbar als **PWA**.

## 2. Getroffene Entscheidungen

| Thema | Entscheidung |
|---|---|
| Darstellung | Echtes 3D mit **Three.js** (WebGL), PBR-Materialien, Schatten, Post-Processing |
| Vorbild | Klassische **Reiseschreibmaschine** (Stil 1950er/60er), eigenes generisches Design – keine Markennachbildung |
| 3D-Modell | **Prozedural im Code** aus Three.js-Geometrien (jedes Teil einzeln animierbar) |
| Stack | **Vite + TypeScript + Three.js**, `vite-plugin-pwa`, Deployment per GitHub Actions |
| Shader/Optik | `postprocessing`-Library (pmndrs): Depth of Field (Fokus Druckpunkt), Bloom (dezent), Vignette, Film Grain, ACES-Tonemapping, SSAO (abschaltbar). Papier & Tinte über prozedurale Canvas-Textur (statt eigener GLSL-Shader – einfacher, exportierbar) |
| Sound | Echte Aufnahmen von **Wikimedia Commons** (Anschläge und Rücklauf: CC BY 4.0, Glocke: CC0; Streichholz: Freesound, CC0 – Namensnennung in `public/sounds/LICENSES.md`), als WAV zugeschnitten, Wiedergabe via **Web Audio API** mit Pitch-/Volume-Variation |
| Layout | **QWERTZ/QWERTY umschaltbar**, UI **Deutsch + Englisch** |
| Lizenzen | CC0 bevorzugt; CC BY / CC BY-SA nur mit Namensnennung (README + `LICENSES.md` + Credits in der App). BY-SA gilt nur für die bearbeitete Bilddatei, nicht für den Code |
| Atmosphäre | Geschlossenes Zimmer (weiße Putzwände, Dielenboden, Decke) mit Sprossenfenster knapp über Tischhöhe und Deko (Regale, Efeutute, Bücher, Bild, Tasse); Aussicht wählbar (Poly-Haven-Panoramen CC0, als Horizontband auf Kugel hinter dem Fenster); Tisch/Wand mit Poly-Haven-PBR-Texturen (CC0) |
| Musik | **Eigene KI-Songs** aus `public/music` (Auswahlmenü, Dauerschleife), gestreamt und nicht im PWA-Precache (offline keine Musik), standardmäßig aus, eigener Lautstärkeregler |
| Klangkette | Anschläge → EQ (Höhen gedämpft) → Kompressor (+ Hauch Zimmerhall, 0,28 s) → Limiter; Ziel: gemütlich und trocken, Tippen ≈ −22 LUFS, Musik ≈ 6–7 dB darunter |
| Schrift | **Special Elite** (Apache 2.0) über `@fontsource/special-elite`, lokal gebündelt (offline-fähig) |
| GitHub | Repo `s84n/Schreibmaschine`, Push per eigenem Deploy-Key (SSH), Autor `s84n` mit noreply-Adresse – keine privaten Daten im Repo. Deploy über GitHub Actions → Pages |
| Smartphone | Echtes Erzwingen des Querformats geht nur per Vollbild + Orientation-Lock (nicht in iOS Safari). Daher: Sperrhinweis im Hochformat überall, Lock-Button wo verfügbar. Kein CSS-Drehen der Seite, weil die Systemtastatur sonst quer zum Bild aufginge |
| Modelle | Eigene Entwürfe nach Epochen (Reise, Kontor, Flach) statt Nachbauten: Markennamen und Logos wie Olympia werden nicht verwendet |
| Katze | Bewusst nicht im Konzept: vom Nutzer als Modell verworfen (v0.14.0) |
| Bequemlichkeit | Leitlinie seit v0.22.0: Nichts soll den Schreibfluss unterbrechen, wenig Einstellen, nichts geht verloren. Bewusst keine Serien, Abzeichen, Benachrichtigungen oder Tagesziele |
| Bedienung im Zimmer | Dinge sind direkt anklickbar. Erkennbar durch Punkt (bis zur ersten Benutzung), Aufleuchten und Beschriftung unter der Maus. Die Leiste bleibt als zweiter Weg erhalten |
| Fokus-Modus | Entfernt (v0.22.0): Das automatische Ausblenden beim Tippen ersetzt ihn |
| Kaffee-Link | Nur ein externer Link (`DONATE_URL` in `src/config.ts`), kein eingebettetes Widget, kein Tracking, keine Gegenleistung; Wortlaut „Kaffee ausgeben“ statt „Spende“ |
| Versionierung | **SemVer** (`MAJOR.MINOR.PATCH`), `CHANGELOG.md`, Git-Tags `vX.Y.Z`, Version in `package.json` und im UI-Footer |

## 3. Features (Umfang v1.0)

1. **Papier & Text** – Getippter Text erscheint auf dem Papier im Wagen; Tinte mit Unregelmäßigkeiten
   (variierende Deckkraft, leichter Versatz pro Anschlag, Farbband-Textur), Monospace-Schreibmaschinenfont.
2. **Mechanik-Animation** – Taste sinkt, Typenhebel schwingt aus dem Korb zum Druckpunkt, Farbband hebt sich,
   Wagen rückt einen Schritt nach links. Shift hebt den Typenkorb an (Großbuchstaben).
3. **Wagenrücklauf & Glocke** – Glocke ca. 8 Zeichen vor Zeilenende; Enter → Rücklaufhebel-Animation,
   Wagen fährt zurück, Walze dreht eine Zeile weiter. Zeilenende blockiert weiteres Tippen (wie original).
4. **Export / Speichern** – Seite als PNG (Canvas-Render des Papiers) und PDF exportieren; Text automatisch in
   `localStorage` sichern; neues Blatt einspannen.
5. **Einstellungen** – Layout QWERTZ/QWERTY, Sprache DE/EN, Lautstärke/Mute, Grafikqualität (niedrig/hoch).
6. **PWA** – Offline-fähig, installierbar, Manifest + Icons.

Später (nicht v1.0): glTF-Hi-Res-Modell.

## 4. Architektur

```
schreibmaschine/
├── plan.md                  # dieser Plan
├── CHANGELOG.md
├── README.md
├── index.html
├── vite.config.ts           # base: '/Schreibmaschine/', vite-plugin-pwa
├── package.json
├── public/
│   ├── sounds/              # WAV-Samples (+ LICENSES.md mit Quellen/Namensnennung)
│   ├── views/               # Fensterpanoramen (Horizontbänder, CC0)
│   ├── textures/            # Tisch- und Wandtexturen (CC0)
│   └── icons/               # PWA-Icons
├── src/
│   ├── main.ts              # Bootstrap
│   ├── scene/
│   │   ├── Scene.ts         # Renderer, Kamera, Licht, OrbitControls (begrenzt)
│   │   ├── PostFX.ts        # postprocessing-Pipeline
│   │   ├── Quality.ts       # Grafikstufen und Messung der Grafikkarte
│   │   ├── Reflections.ts   # Spiegelungen des Zimmers auf dem Metall
│   │   ├── Environment.ts   # RoomEnvironment-Reflexionen, Lampe, Gegenlicht
│   │   ├── Room.ts          # Tisch, Raumhülle, Fenster, Aussicht (Kugel), Fensterlicht
│   │   ├── Decor.ts         # Regale, Efeutute, Bücher, Bild, Tasse (prozedural)
│   │   ├── Cozy.ts          # Kerze, Lampe, Dampf, Lichterkette, Vorhang, Regen auf der Scheibe, Schreibtisch-Kleinigkeiten
│   │   └── Targets.ts       # Bedienbare Dinge im Zimmer: Klickbereiche, Punkte, Aufleuchten
│   ├── typewriter/
│   │   ├── Typewriter.ts    # Zusammenbau, Zustandsmaschine
│   │   ├── dims.ts          # zentrale Maße (cm), Druckpunkt
│   │   ├── parts/           # Body.ts, Keys.ts, Typebars.ts, Carriage.ts (inkl. Walze/Hebel), Ribbon.ts, util.ts
│   │   └── materials.ts     # Lack, Chrom, Gummi, Bakelit-Tasten
│   ├── paper/
│   │   ├── Paper.ts         # Papier-Mesh am Wagen
│   │   └── InkCanvas.ts     # 2D-Canvas als Textur: Papierfasern + Zeichen mit Farbband-Varianz
│   ├── input/
│   │   ├── Keyboard.ts      # KeyboardEvent → Maschinenaktion (über event.code + Layout-Map)
│   │   ├── SoftKeyboard.ts  # Smartphone-Tastatur über verstecktes Eingabefeld
│   │   └── layouts.ts       # QWERTZ / QWERTY
│   ├── audio/
│   │   ├── AudioEngine.ts   # Web Audio, Sample-Pool, Effektkette, Limiter, Unlock bei erster Eingabe
│   │   ├── Music.ts         # Abspielen der eigenen Songs (public/music)
│   │   ├── Soundscape.ts    # Basis der erzeugten Geräuschkulissen
│   │   ├── Ambience.ts      # Geräusche vor dem Fenster je Aussicht
│   │   └── RainSound.ts     # generiertes Regengeräusch
│   ├── animation/
│   │   └── Tweens.ts        # schlanke Tween-/Easing-Utilities, Queue für schnelles Tippen
│   ├── state/
│   │   ├── Document.ts      # Zeilen, Cursor, fertige Blätter, localStorage-Persistenz
│   │   └── Letter.ts        # Brief als Link: komprimiert im #-Teil der Adresse
│   ├── export/
│   │   └── Export.ts        # PNG / PDF (jsPDF, nachgeladen) / TXT
│   ├── ui/
│   │   ├── Overlay.ts       # Werkzeugleiste, Einstellungs-Panel, Startschirm, Toasts, Ausblenden beim Tippen
│   │   ├── Moods.ts         # Stimmungen: Bündel aus Aussicht, Licht, Wetter, Musik
│   │   ├── Reader.ts        # Leseansicht und Schublade
│   │   ├── Settings.ts      # Einstellungen laden/speichern
│   │   └── i18n.ts          # DE/EN Strings
│   ├── config.ts            # DONATE_URL
│   └── version.ts           # Version aus package.json (per Vite-define)
└── .github/workflows/deploy.yml   # Build + Deploy auf GitHub Pages
```

**Kernablauf pro Tastendruck:** `Keyboard` → `Typewriter.type(char)` → (a) Tasten- & Typenhebel-Animation,
(b) `AudioEngine.play('strike')`, (c) beim Aufschlag-Zeitpunkt `InkCanvas.draw(char, pos)`,
(d) `Carriage.advance()`, (e) `Document` aktualisieren. Schnelles Tippen wird gequeued, Animationen
dürfen sich überlappen (wie echte Maschine), aber nicht zwei Typenhebel gleichzeitig am Druckpunkt.

**Abhängigkeiten:** `three`, `postprocessing`, `jspdf`, `vite`, `typescript`, `vite-plugin-pwa`.
Keine schwere Physik-Engine – Bewegungen sind keyframe-/tween-basiert.

## 5. Roadmap (versioniert)

| Version | Inhalt | Status |
|---|---|---|
| **v0.1.0** | Projekt-Setup: Vite+TS, Three.js-Szene, Kamera/Licht, Platzhalter-Maschine, GitHub-Actions-Deploy auf Pages läuft | ✅ in v0.8.0 (Deploy-Workflow vorbereitet, noch nicht verbunden) |
| **v0.2.0** | Prozedurales Modell: Gehäuse, Tastatur (alle Tasten), Typenkorb, Wagen, Walze, Materialien | ✅ in v0.8.0 |
| **v0.3.0** | Input + Animation: Tasten/Typenhebel/Wagen bewegen sich, Shift, Layout-Map QWERTZ/QWERTY | ✅ in v0.8.0 |
| **v0.4.0** | Papier & Tinte: Text auf Papier mit Varianz, Zeilenvorschub, Wagenrücklauf, Glocke (visuell) | ✅ in v0.8.0 |
| **v0.5.0** | Audio: CC0-Samples, Web-Audio-Engine, Variation, Glocke/Rücklauf/Leertaste | ✅ in v0.8.0 |
| **v0.6.0** | Shader-Optik: Post-Processing, Papier-Shader, Qualitätsstufen, Performance-Tuning | ✅ in v0.8.0 |
| **v0.7.0** | Speichern & Export (localStorage, PNG, PDF), neues Blatt | ✅ in v0.8.0 |
| **v0.8.0** | UI: Einstellungen, i18n DE/EN, Versionsanzeige | ✅ in v0.8.0 |
| **v0.9.0** | PWA, Feinschliff · ergänzt: Zimmer mit Fenster + Aussichten, Hintergrundmusik, satterer Klang, Holztisch | ✅ (Browser-Tests auf echten Geräten offen) |
| **v0.10.0** | Geschlossenes Zimmer, Deko, Fenster tiefer, weiße Wände | ✅ |
| **v0.11.0** | Mechanik-Fix Typenhebel, 3 Stadt-Aussichten, README | ✅ |
| **v0.12.0** | Smartphone-Bedienung, Tag/Nacht mit Kerze, Gehäuse, Leertaste, Farbbänder, Modelle, Geräuschkulisse, Tasse, Deko | ✅ (Test auf echten Smartphones offen) |
| **v0.13.0** | Schlafende Katze, Regenwetter (je mit Schalter), Fix für dunkles Zimmer nach Kontextverlust | ✅ |
| **v0.14.0** | Katze und Kaminsound entfernt, Regenklang neu, Kerzenschale ohne Ring, Tasse und Pflanze versetzt | ✅ |
| **v0.15.0** | Fenster ohne Fensterbrett, Manuskript auf dem Papierstapel | ✅ |
| **v0.16.0** | Grafik-Schalter: Staub, Lichtstrahlen, Kontaktschatten | ✅ (Bildrate auf echter GPU offen) |
| **v0.17.0** | Mehrseitige Manuskripte, Brief als Link, Fokus-Modus, Kerze mit Rauch | ✅ |
| **v0.18.0** | „Neues Dokument“, leiserer Regen mit Dachprasseln, realistischerer Tippklang | ✅ |
| **v0.19.0** | Aussichten Chinesisches Dorf und Japanischer Ahornwald, eigene Songs statt generativer Musik | ✅ |
| **v0.19.1** | Song umbenannt: „SchreibMaschine - America“ | ✅ |
| **v0.20.0** | Panoramafenster, 8K-Aussichten, belebte Aussicht | ✅ (Bildrate und 8K-Texturen auf echten Geräten offen) |
| **v0.21.0** | Eigener Lautstärkeregler für den Regen | ✅ |
| **v0.22.0** | Bequemlichkeit: Stimmungen, bedienbare Dinge im Zimmer, Lampe, Radio, Leseansicht, Schublade, sanfter Umbruch, Korrekturband, sanfter Anschlag, Ausblenden beim Tippen, gedrosselte Bildrate, Akku-Modus, ruhige Bewegung, Schriftgröße, Creme-Papier | ✅ (Lüfter und Bildrate auf echter GPU offen, Test auf echten Smartphones offen) |
| **v1.0.0** | Release | offen |

Regeln: Jede Version → Eintrag in `CHANGELOG.md`, Bump in `package.json`, Git-Tag, Aktualisierung des
Status hier in `plan.md` (Abschnitt 7). Bugfixes = PATCH, neue Features = MINOR.

## 6. Verifikation

- `npm run dev` → lokal im Browser testen: Tippen, Animation, Sound, Glocke, Rücklauf.
- `npm run build && npm run preview` → Produktionsbuild mit korrektem `base`-Pfad prüfen.
- Lighthouse: PWA-Installierbarkeit & Performance (Ziel: 60 fps auf Mittelklasse-Laptop bei „hoch“).
- Browser: Chrome, Firefox, Safari (Web-Audio-Unlock, WebGL2).
- Nach Push: GitHub-Actions-Deploy grün, Seite unter `https://s84n.github.io/Schreibmaschine/` erreichbar.

## 7. Status / Changelog der Planung

- **v0.0.1** (2026-10-29) – Initialplanung, Grundsatzentscheidungen getroffen (Abschnitt 2).
- **v0.1.0** (2026-10-29) – Offene Punkte entschieden: Sounds von Wikimedia Commons (CC BY/CC0), Schrift Special Elite, vorerst lokal ohne GitHub. Papier-/Tinten-Optik über Canvas-Textur statt GLSL. App-Stand **v0.8.0** umgesetzt (Roadmap v0.1–v0.8 + PWA-Grundgerüst). Zusätzlich umgesetzt: Rücktaste mit Überschreiben, Tabulator, Feststelltaste, Text-Export, Gehäusefarben.
- **v0.40.0** (2027-01-02) – Nutzer-Feedback („hallig“, „zu brachial“) → App v1.22.1: Hall von 0,9 auf 0,28 s gekürzt und mehr als halbiert, High-Shelf −7 dB nur für die Maschine (`warm`), Glocke läuft deshalb über den `foley`-Bus. Der Hall-Eindruck kam auch vom `lift`-Nachschlag 130 ms nach jedem Anschlag, jetzt rund 9 dB leiser. Gemessen: Tippen −20 → −22 LUFS, Rücklauf −13 → −19, Leertaste −21 → −28, Streichholz −20 → −31. Streichholz ist jetzt eine CC0-Aufnahme (`match.wav`) statt erzeugtem Rauschen.
- **v0.39.0** (2026-12-30) – Nutzerwunsch → App v1.22.0: Mahagoni durch helle Eiche ersetzt (Poly Haven „Oak Veneer 01“), aus sechs Hölzern in der Szene gewählt. Textur um 90° gedreht (Maserung muss waagerecht laufen, Normalen mitgedreht) und auf eine mittlere Farbe von etwa 208/170/118 angepasst; `deskMaterial` dunkelt sie weiter ab. Das 4K-Bild heißt neu `desk_oak_4k.jpg`, weil der Browser-Zwischenspeicher unter dem alten Namen das alte Holz ausliefern würde.
- **v0.38.0** (2026-12-30) – Nutzerwunsch → App v1.21.0: Klangpaket. Die Anschläge der (elektrischen) Smith-Corona sind durch Ausschnitte aus „WWS Typewriter“ (mechanische Erika 5) ersetzt: 16 × `type_` (Aufschlag), 12 × `lift_` (Taste fällt zurück, rund 150 ms später, getrennt abgespielt), `run` (Wagenlauf, geloopt auf die Zeilenlänge), `stop`. Modellklang über `VOICES` in `AudioEngine.ts`. Zimmergeräusche und Kulisse (`Ambience.ts`, Zutaten je Aussicht in `PLACES`) sind vollständig erzeugt; gemeinsame Basis mit dem Regen ist `Soundscape.ts`. Regler wirken quadratisch, Einstellungsformat 3 rechnet alte Werte per Wurzel um. Gemessen: Tippen so laut wie vorher, Kulisse rund 8–15 dB unter dem Regen, Musik beim Tippen etwa 2–3 dB leiser.
- **v0.37.0** (2026-12-30) – Nutzerwunsch → App v1.20.0: Goldene Stunde als dritte Tageszeit (`time: 'golden'`, in `Room.setTime(night, gold)` ein eigener Wert neben der Nacht). Der Abendhimmel entsteht im Himmel-Shader aus dem Tagbild (`uGold`), keine zusätzlichen Bilder. Bei Regen und Dämmerungsbildern (Dubai, Sternennacht) schwächer. Radio-Idee vom Nutzer verworfen, weil es schon Musik gibt. Tasse und Kerze zeitgemäß neu (`buildCoffeeSet`, `waxGeometry`): Wachsnasen sind Verformungen eines einzigen Zylinders. Schreibtisch entzerrt: Bücher links hinten, Kerze (28,5, −20), Radio (45, −21); die Kerze muss auch bei 16:10 und auf Tablets im Bild bleiben. Atmen von v1.17 war zu stark, v1.16 zu schwach: jetzt etwa ein Drittel von v1.17, ein Atemzug 6 s.
- **v0.36.0** (2026-12-30) – Kritische Prüfung, alle drei Pakete umgesetzt → App v1.19.0. Stufen in `Quality.ts` (`TIERS`); „Automatisch“ misst mit einem künstlichen Shader statt mit der Szene, weil die Szene beim Kaltstart das Übersetzen mitmaß und zu niedrig einstufte. Das Ergebnis gilt 14 Tage. `REF_COST` stammt nur von einer RTX 4080, schwächere Karten sind hochgerechnet. Bei Überlast fällt erst die Stufe (nach drei langsamen Messfenstern), dann die Auflösung; von Hand gewählte Stufen ändern nur die Auflösung. Tiefenschärfe nur in die Ferne. Lampenschatten ohne `normalBias`: Die Normalen des Papiers zeigen vorn und am Blattende entgegengesetzt, eine Seite läge sonst im eigenen Schatten. Vorschaubilder nach `views/preview/` verschoben, weil der Service Worker die alten Pfade dauerhaft vorhält. Oberfläche: Ort, Musik, Stimmung, Nacht, Lampe, Regen und Ton nur noch im Atmosphäre-Menü (`airMenu`).
- **v0.35.0** (2026-11-03) – Nutzerwunsch → App v1.18.0: Lampe von (−36, −15) nach (−31, 3), Ziel von (−9, 0, 8) auf (−3, 9, −3). Das Blatt steht fast senkrecht zur Kamera: Es wird nur hell, wenn die Lampe vor ihm steht. Der Schirm behält seine feste Drehung (0,65), auch wenn der Stab jetzt nach hinten zeigt; quer zum Stab sähe man von vorn in seine Unterseite. Symbol `lamp` neu: Gelenklampe, weil die Bankerlampe in 17 px wie ein Regenschirm wirkt.
- **v0.34.0** (2026-11-03) – Nutzer-Feedback → App v1.17.0: v1.16.0 war zu zart („bewegt sich gefühlt gar nicht“). Jetzt Atmen dauerhaft (Einstellung `breathe`, Standard an, aus bei `calm`): Atemzug ~4,3 s (Neigen 0,0035 rad + Heben 0,22 cm), Treiben zur Seite 0,0045 rad, beim Tippen ×1,35, Stöße 0,012/0,022. Gemessen ~10–20 Grauwerte mittlere Bildabweichung gegenüber ~3 Rauschen. Wege skalieren mit dem Kameraabstand (Papieransicht). Nur die schwingende Feder hält die volle Bildrate; das ruhige Atmen läuft mit der gedrosselten. Kosten in Ruhe: Kontaktschatten werden jedes Bild neu berechnet (nicht im Akku-Modus, der hat keine).
- **v0.33.0** (2026-11-03) – Nutzerwunsch → App v1.16.0: Handkamera beim Tippen in `Stage` (`nudge`, `updateSway`). Feder für Stöße plus Atmen aus zwei ungleichen Sinuswellen, Hüllkurve klingt 5 s nach dem letzten Anschlag aus. Der Versatz liegt nur während des Renderns auf der Kamera und wird danach zurückgenommen, sonst hielte OrbitControls ihn für eine Mausbewegung und poke() hielte die volle Bildrate. Neues Typewriter-Ereignis `return`. Ausschlag etwa 2–4 px; aus bei „Ruhige Bewegung“. Im Stillstand keine Bewegung, damit Bildrate und Kontaktschatten ruhen.
- **v0.32.0** (2026-11-03) – Nutzer-Feedback → App v1.15.0: Ortswahl war ein natives `<select>` in einem `<label>`. Klick aufs Symbol fokussiert nur, öffnet nicht; ein Neuzeichnen der Leiste (z. B. Stimmungen schließen) schloss die offene Liste. Ersetzt durch eigene Klappmenüs (`dropMenu` in `Overlay.ts`, Zustand `menu`), Vorschaubilder mit `tools/view_thumbs.py` nach `public/views/thumbs/` (240 × 150, je 3–12 KB). Neue Aussicht: Vorschaubild erzeugen. SDXL-Modelle aus dem Hugging-Face-Cache gelöscht.
- **v0.31.0** (2026-11-03) – Nutzerwunsch → App v1.14.0: Nachtlichter. Verglichen wurden live in Paris B (Lichtmaske über abgedunkeltem Tagbild) und C (SDXL + ControlNet Canny, Tagbild zu Nachtbild). Nutzer wählte B: C hatte zu wenig Lichthöfe und kostet ~45 MB Grafikspeicher statt ~11 MB. C zündet von allein kaum Lichter an, nur mit B als Saat. Masken mit `tools/night_lights.py`: dunkle Flecken auf heller Fassade = Fenster, ein Teil davon an; Schein, Lichtglocke, Bauwerke (`landmarks`), Anstrahlung (`flood`), Silhouetten (`scatter`), Einschränkung über `rows`, `depth`, `exclude`. Pro Aussicht in `CONFIG` einstellen und mit `--preview` prüfen (Raster zeigt Vollbild-Koordinaten). Anstrahlung erst nach dem Schein addieren und schwach dosieren (≤ 0,3), sonst überstrahlt sie. Landschaften ohne Häuser bekommen keine Maske: Schnee, Laub, Gras und Kämme werden sonst zu Lichtern. Maske lädt erst bei Nacht. Neue Aussicht: Skript laufen lassen und `lights: true` in `VIEWS` eintragen.
- **v0.30.0** (2026-11-03) – Nutzerwunsch → App v1.13.0: 18 Stimmungen, jede Aussicht hat jetzt eine. Manhattan bei Tag (`newyork` ist kein Dämmerungsbild, nachts würde es zu dunkel), Dubai auf Nacht, weil das Bild `dusk` ist und dann kaum abgedunkelt wird. Neues Icon `city`.
- **v0.29.0** (2026-11-03) – Nutzerwunsch → App v1.12.0: Stimmungen geprüft. Jede Stimmung hat einen Song (Winterabend → Nordic Folk, Sternennacht → Nocturne; Songs dürfen mehrfach vorkommen). Regennacht zeigt das bisher ungenutzte chinesische Dorf statt des nordischen Sees, damit Bild und Song „Asia“ zusammenpassen. `softStrike` gehört nicht mehr zu `MoodPatch`: Stimmungen setzen den sanften Anschlag weder an noch aus. Lampe bei Granada (Abendlicht) und Serengeti (Dämmerung) bewusst an.
- **v0.28.0** (2026-11-02) – Nutzerwunsch → App v1.11.0: Tiefenkarten einmalig mit `tools/depth_maps.py` (Depth Anything V2 Small, Apache-2.0), Parallaxe und Dunst im Himmel-Shader. Nutzer fand Paris gut, deshalb dezent: Städte und harte Kanten `near` 1100, Dunst 0,07; Landschaften `near` 220, Dunst 0,18; New York 650; Ahornwald 600. `near` 120 verzieht in Machu Picchu den Kamm, 170 zerreißt New York. Neue Aussicht: Skript laufen lassen und `depth` in `VIEWS` eintragen.
- **v0.27.0** (2026-11-02) – Nutzerwunsch → App v1.10.0: Bildrate unten rechts. Weil die Szene in Ruhe drosselt, steht das Ziel daneben; beide werden über ein Fenster von 500 ms gemittelt. Sie zeigt nur gerenderte Bilder der Schleife, keine GPU-Auslastung.
- **v0.26.0** (2026-11-02) – Nutzer-Feedback → App v1.9.0: Lichtschein unter der Maus entfernt, stattdessen HTML-Beschriftung mit Symbol. `pointermove` zählt nicht mehr als Aktivität für die Bildrate, die Kamera meldet sich selbst. Menü neu: Leiste nur für Häufiges, Klappmenü „Dokument“, Einstellungen in vier Reitern nach Thema (vollständig, die Leiste ist nur Abkürzung), auf kleinen Displays zusätzlich „Start“. Radio und Bücher mit Texturen (`src/scene/Books.ts`); das Radio nutzt das Tischholz, deshalb baut `Room` es im Konstruktor. Kratzer der Patina fallen auf kleinen Dingen groß aus, weil die Kachel 14 cm abdeckt: dort schwach dosieren.
- **v0.25.0** (2026-11-01) – Nutzerwunsch → App v1.8.0: weiße Vorhänge, verschmutztes Glas, fünf Fensterarten (`src/scene/WindowStyles.ts`). Die Fensterart hängt an der Aussicht (`window` in `VIEWS`), nicht an der Stimmung, und ist keine eigene Einstellung. Rundfenster ohne Vorhänge. Vorhänge enden auf dem Tisch, weil die Platte bis an die Wand reicht. Schmutzschleier nicht aus vielen fast durchsichtigen Verläufen zeichnen: Das rundet in 8 Bit zu sichtbaren Gitterlinien.
- **v0.24.0** (2026-11-01) – Nutzerwunsch → App v1.7.0: rustikalere, metallischere Maschine. Gebrauchsspuren als Shader-Schicht in `src/typewriter/patina.ts`, dreiseitig über Objektkoordinaten projiziert, weil `mergeStatic` nur Position, Normale und UV erhält. Stärken je Material in `src/typewriter/materials.ts`. Kosten auf echter GPU noch zu prüfen.
- **v0.23.0** (2026-11-01) – Nutzerwunsch → App v1.6.0: Smartphones (Touch, kürzere Seite unter 600 px) tippen nur noch eingefügte Texte ab, kein Menü. Tablets wie bisher. Textsatz vorab in `src/state/TextLayout.ts`, Abspielen über dieselbe Mechanik wie beim Brief. Auf echten Smartphones noch zu testen (Einfügen, Ton, Bildrate, Wake Lock).
- **v0.22.0** (2026-11-01) – Nutzerwunsch → App v1.5.0: Überblendung am Songende mit zwei Spielern. Laut Nutzer gelten für alle 14 Songs dieselben Bedingungen, er besitzt volle, auch kommerzielle Nutzungsrechte.
- **v0.21.0** (2026-11-01) – Nutzer-Songs eingebaut → App v1.4.0: 14 Songs, 16 Stimmungen, Stimmungen als Klappmenü. Songs nicht nachgeregelt, alle liegen bei etwa −16 LUFS.
- **v0.20.0** (2026-11-01) – Nutzerwunsch → App v1.3.0: acht Aussichten für neue Musikregionen vorbereitet (Liste in Abschnitt 8). Motive liegen neben dem Blatt, weil das Fenster nur rund 70° des Bands zeigt.
- **v0.19.0** (2026-11-01) – Nutzer-Feedback → App v1.2.0: Tageslicht gedämpft, Lampe am Tag wirksam. Ihr Lichtkegel läuft dafür auch tagsüber in jedem Pixel mit; die Einsparung aus v1.0.0 an dieser Stelle ist bewusst zurückgenommen.
- **v0.18.0** (2026-11-01) – Nutzerwunsch → App v1.1.0: Mahagoni statt des alten Tischholzes, Boden bleibt. Holzteile mit `woodBox` bauen, damit Maßstab und Maserung stimmen.
- **v1.0.0** (2026-11-01) – Nutzerwunsch: Die App zählt ab jetzt als Version 1 (App v1.0.0, inhaltlich gleich v0.23.0).
- **v0.17.0** (2026-11-01) – Nutzerwunsch → App v0.23.0: Bankerlampe statt Schwingarm, Kerze rechts neben der Tasse, Songs nur mit Titel, Icons in der Leiste, großes Performance-Paket. Messung im Software-Renderer: Draw-Calls im Stillstand 1541 → 134, die Bildrate dort kaum verändert, weil er an der Pixelarbeit hängt. Auf echter GPU noch zu prüfen. Neue feste Teile mit `mergeStatic` (`src/scene/merge.ts`) zusammenfügen, sonst kommen die Draw-Calls zurück.
- **v0.16.0** (2026-11-01) – Nutzerwunsch → App v0.22.0: Komfort-Paket aus der Ideenliste. Schublade nur im nötigen Umfang (ablegen, lesen, wieder einspannen, löschen), weil „Neues Dokument“ nichts mehr löschen soll; sie liegt weiter im localStorage. Noch nicht umgesetzt aus der Liste: siehe Abschnitt 8.
- **v0.15.0** (2026-11-01) – Nutzerwunsch → App v0.21.0: drei getrennte Regler für Maschine, Musik und Regen, Regen auf eigenem Audio-Bus.
- **v0.14.0** (2026-11-01) – Nutzerwunsch → App v0.20.0: Fenster stark vergrößert, Bewegung per Shader und Partikeln statt Video (kein Download, läuft endlos). Mögliche Ausbaustufe: echte Video-Loops für einzelne Aussichten.
- **v0.13.0** (2026-10-31) – Nutzerwunsch → App v0.19.0: zwei Aussichten, generative Musik durch eigene Songs ersetzt. Neue Songs: Datei in `public/music` legen und in `TRACKS` (`src/audio/Music.ts`) eintragen.
- **v0.12.0** (2026-10-31) – Nutzer-Feedback → App v0.18.0: „Nächstes Blatt“ behält alte Blätter bewusst im Manuskript, deshalb landeten sie im PDF; „Neues Dokument“ im Zahnrad-Menü setzt alles zurück. Regen ohne taktartige Tropfen, dafür Dach im Hintergrund. Tippklang mehrschichtig (Taste, Walze/Gehäuse, Schaltklinke, Hebelrückfall).
- **v0.11.0** (2026-10-30) – Manuskripte, Brief-Link, Fokus-Modus, Kerze → App v0.17.0. Brief-Link bewusst ohne Server: Text steckt komprimiert im #-Teil der Adresse.
- **v0.10.0** (2026-10-30) – Grafikpaket mit Schaltern → App v0.16.0; Konzeptideen in Abschnitt 8.
- **v0.9.0** (2026-10-30) – Nutzer-Feedback: Fensterbrett entfernt, Papierstapel mit getipptem Manuskript → App v0.15.0.
- **v0.8.0** (2026-10-30) – Nutzer-Feedback: Katze als Modell unbrauchbar und aus dem Konzept gestrichen, Kaminsound samt Menüpunkt „Geräuschkulisse“ entfernt, Regenklang neu → App v0.14.0.
- **v0.7.0** (2026-10-30) – Katze und Regenwetter auf Nutzerwunsch → App v0.13.0. Ursache des dunklen Zimmers gefunden: leere Umgebungskarte nach WebGL-Kontextverlust.
- **v0.6.0** (2026-10-30) – Nutzer-Feedback umgesetzt → App v0.12.0 (siehe Roadmap); Entscheidungen zu Querformat, Modellen und Kaffee-Link in Abschnitt 2.
- **v0.5.0** (2026-10-30) – Mechanik nach echtem Vorbild korrigiert (Typenhebel liegen im offenen Korb hinter den Tasten, Maschine 4 cm tiefer), 3 Stadt-Aussichten (Istanbul, New York, Dubai; Wikimedia Commons, CC BY/BY-SA), README für GitHub neu → App v0.11.0.
- **v0.4.0** (2026-10-30) – Feedback: Fenster tiefer, Wände weiß, Zimmer rundum geschlossen (kein Panorama mehr neben der Wand), Deko ergänzt → App v0.10.0.
- **v0.3.0** (2026-10-29) – Nutzer-Feedback umgesetzt → App v0.9.0: Tastenklang satter (EQ/Kompressor/Hall/Körperschall), stummer Wagenrücklauf behoben, Holztisch mit PBR-Textur, Zimmer mit Fenster und 5 wählbaren Aussichten, generative Lo-Fi-Jazz-Musik.
- **v0.2.0** (2026-10-29) – GitHub-Repo `s84n/Schreibmaschine` verbunden (Deploy-Key, noreply-Autor). `base`-Pfad auf `/Schreibmaschine/` (Groß-S) korrigiert → App v0.8.1.

## 8. Offene Punkte

- **Automatische Grafikstufe** auf integrierter und schwacher Grafikkarte prüfen, dazu Lüfter und Akku.
- **Ideen für mehr Nostalgie** (nicht entschieden): tickende Wanduhr; Spuren des Schreibens (verblassendes Farbband, Kaffeerand, zerknüllte Blätter, herunterbrennende Kerze); persönliche Dinge (Fotos, Postkarte der Stadt, Taschenuhr, gestempelte Briefe); Filmlook.
- **Tiefe in der Aussicht:** Noch offen: Bildrate auf echter GPU, Nachtansicht und Verhalten in Bewegung nicht vollständig geprüft (Nutzer verzichtete vor v1.11.0 auf weitere Tests), 3D-Vordergrund.
- **Kaffee-Link eintragen** (`src/config.ts`), vorher Anbieter wählen und Steuer-/Impressumsfrage klären.
- **Echte Smartphones testen:** Bildschirmtastatur (Android/Gboard, iOS), Vollbild + Lock, Bildrate nachts.
- Konzeptideen (ungeprüft priorisiert): Schreibziele/Wortzähler, Kurz-Schreibimpulse, Tippen auf den 3D-Tasten, Schnee zum Regen, Papiersorten, Tintenauftrag nach Anschlagstärke, Farbband-Abnutzung.
- Cozy-Ideen: Tag/Nacht nach Uhrzeit, Tippen auf den 3D-Tasten, verblassendes Farbband.
- Test auf echten Geräten (Chrome, Firefox, Safari), Ton-Latenz, Performance auf schwächerer Hardware.
- Ideen: weitere Aussichten, Musik-Varianten (Tonarten/Tempi).
- Aus der Komfort-Liste noch offen: Tageszeit nach Uhrzeit, Kamera merken, Wiedergabeliste und Überblendung, Einschlaf-Timer, Songs offline speichern, IndexedDB statt localStorage, Sichern und Öffnen als Datei, `pagehide`-Speichern, Wake Lock, Kerze als stille Uhr, Schreibimpuls, Feierabend-Geste.
- Bundle-Größe (~720 kB JS, davon Three.js) – optional Code-Splitting.

---

## Nächster Schritt

1. v1.20.0 auf schwächeren Rechnern und echten Smartphones testen, Feedback sammeln.
2. Nach jedem Release: Versionsnummer erhöhen, taggen, pushen → automatisches Deployment.
