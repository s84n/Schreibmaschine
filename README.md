# Schreibmaschine

**Eine alte Reiseschreibmaschine, direkt im Browser.**
Lostippen, das Klacken hören, auf die Glocke am Zeilenende warten. Ohne Installation, ohne Konto.

### ▶ [Jetzt ausprobieren: s84n.github.io/Schreibmaschine](https://s84n.github.io/Schreibmaschine/)

![Die Schreibmaschine bei Nacht im Schein der grünen Bankerlampe, draußen die Lichter von Paris](docs/screenshot.jpg)

Kein blinkender Cursor, keine Rechtschreibkorrektur, keine Benachrichtigungen. Nur ein Blatt Papier
und eine Maschine, die auf jeden Anschlag antwortet: Die Taste sinkt ein, der Typenhebel schnellt hoch,
der Wagen rückt weiter. Kein Buchstabe sieht aus wie der andere, und die Geräusche stammen von echten
Schreibmaschinen.

![Abend in Granada: Die tiefe Sonne wirft lange Schatten der Fenstersprossen über den Schreibtisch](docs/screenshot-golden.jpg)

| | |
|---|---|
| ![Herbst in Kyoto: roter Ahornwald hinter einem runden Fenster](docs/screenshot-kyoto.jpg) | ![Winterabend am Bergsee: Schnee fällt vor dem Fenster](docs/screenshot-winter.jpg) |
| ![Regen in La Boca: Tropfen auf der Scheibe](docs/screenshot-rain.jpg) | ![Nahaufnahme: getippter Text auf dem Papier in der Walze](docs/screenshot-paper.jpg) |

## Was sie kann

**Schreiben**
- Überschreiben wie früher oder sauber mit dem Korrekturband, sechs Farbbänder, drei Modelle, vier Gehäusefarben.
- Text und Blätter werden automatisch im Browser gespeichert. Fertige Manuskripte wandern in die Schublade.
- Export als PDF, PNG oder Text.
- **Brief als Link:** Der Empfänger sieht deinen Text Anschlag für Anschlag entstehen. Der Text steckt nur im Link, auf keinem Server.
- Beim Tippen verschwindet die Oberfläche von selbst.

**Atmosphäre**
- 18 Aussichten von den Alpen bis Machu Picchu, mit ziehenden Wolken, Wellen, Vögeln, Schnee oder Glühwürmchen.
- Tag, Abendsonne und Nacht, Regen, Lampe und Kerze, dazu 14 eigene Songs.
- 18 fertige Stimmungen stellen Ort, Licht, Wetter und Musik mit einem Klick zusammen.
- Kerze, Lampe, Fenster, Radio und Papierstapel lassen sich im Zimmer direkt anklicken.

![Das Atmosphäre-Menü: Schalter für Nacht, Lampe, Regen und Ton, darunter Stimmungen mit Vorschaubild](docs/screenshot-views.jpg)

**Technik**
- Die Grafik passt sich dem Rechner an: von „Niedrig“ für schwache Geräte bis „Ultra“ mit Sonnen- und Lampenschatten, Spiegelungen und bis zu 144 Bildern pro Sekunde.
- Als App installierbar und danach auch offline nutzbar. Musik braucht Internet, Aussichten sind offline da, sobald du sie einmal geöffnet hast.
- Am Smartphone fügst du einen Text ein, und die Maschine tippt ihn für dich ab.
- Deutsch und Englisch, QWERTZ und QWERTY.

## Tasten

| Taste | Was passiert |
|---|---|
| Enter | Wagenrücklauf |
| Rücktaste | Ein Schritt zurück, zum Überschreiben |
| Umschalt + Rücktaste | Zeichen entfernen |
| Tab | Nächster Tabulator |
| F10 | Mit der Tastatur in die Leiste |
| Esc | Fenster schließen, zurück zur Maschine |

## Wie es gemacht ist

Die Maschine ist komplett im Code gebaut und wird mit [Three.js](https://threejs.org) gerendert, der Klang
läuft über die Web Audio API, Wolken, Wellen und Wind entstehen live im Shader. Gebaut mit
[Vite](https://vite.dev) und TypeScript, veröffentlicht über GitHub Pages.

```bash
npm install
npm run dev
```

Planung und Ideen stehen in [`plan.md`](plan.md), alle Änderungen in [`CHANGELOG.md`](CHANGELOG.md).

## Quellen & Danksagung

Dieses Projekt steht auf den Schultern von Menschen, die ihre Arbeit frei teilen. Danke!

**Klänge** – [Wikimedia Commons](https://commons.wikimedia.org)
- Tastenanschläge: [„Smith-Corona Prestige Auto 12 typing“](https://commons.wikimedia.org/wiki/File:Smith-Corona_Prestige_Auto_12_typing.ogg) von **lonemonk**, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)
- Wagenrücklauf: [„WWS Typewriter“](https://commons.wikimedia.org/wiki/File:WWS_Typewriter.ogg) von **Work With Sounds / Konrad Gutkowski**, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- Glocke: [„typewriter-ding-near-mono“](https://commons.wikimedia.org/wiki/File:406243_stubb_typewriter-ding-near-mono.wav) von **_stubb**, CC0

**Aussichten aus dem Fenster**
- [Poly Haven](https://polyhaven.com) (CC0): Alpen, Bergsee im Winter, nordischer See, Mittelmeer, Sternennacht
- [„Tofuku-ji, Kyoto“](https://commons.wikimedia.org/wiki/File:Tofuku-ji,_Kyoto_-_Tofukuji6598.jpg) von **lumoplank**, CC0
- [„Jiuzhaigou Valley, Shuzheng Village panorama“](https://commons.wikimedia.org/wiki/File:1_jiuzhaigou_valley_shuzheng_village_panorama_2011.jpg) von **Chensiyuan**, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
- [„Galata panorama 1“](https://commons.wikimedia.org/wiki/File:Galata_panorama_1_-_panoramio.jpg) von **müşfik öztürk**, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)
- [„New York march 2025 Gn-092“](https://commons.wikimedia.org/wiki/File:New_York_march_2025_Gn-092.jpg) von **Gnangarra**, [CC BY 2.5 AU](https://creativecommons.org/licenses/by/2.5/au/deed.en)
- [„Dubai skyscrapers“](https://commons.wikimedia.org/wiki/File:Dubai_skyscrapers.jpg) von **Challiyan**, [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/)
- [„Panorama do Rio de Janeiro“](https://commons.wikimedia.org/wiki/File:Panorama_do_Rio_de_Janeiro_a_partir_do_Parque_das_Ru%C3%ADnas_2024_11_24.jpg) von **Tet**, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- [„Paris panorama from the top of the Sacré-Cœur“](https://commons.wikimedia.org/wiki/File:Paris_panorama_from_the_top_of_the_Sacr%C3%A9-C%C5%93ur_Basilica,_July_2015.jpg) von **Joe deSousa**, CC0
- [„Lake palace 05a“](https://commons.wikimedia.org/wiki/File:Lake_palace_05a.jpg) von **KenWalker**, [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/)
- [„Castle, Elmina“](https://commons.wikimedia.org/wiki/File:Castle,_Elmina_(P1100203-Pano).jpg) von **Matti Blume**, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
- [„Alhambra evening panorama“](https://commons.wikimedia.org/wiki/File:Alhambra_evening_panorama_Mirador_San_Nicolas_sRGB-1.jpg) von **Slaunger**, [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/)
- [„Panorama boca000“](https://commons.wikimedia.org/wiki/File:Panorama_boca000.jpg) von **Moemoemoe**, CC0
- [„99 - Machu Picchu“](https://commons.wikimedia.org/wiki/File:99_-_Machu_Picchu_-_Juin_2009.jpg) von **Martin St-Amant**, [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/)
- [„Sunrise at Serengeti National Park“](https://commons.wikimedia.org/wiki/File:004_Sunrise_at_Serengeti_National_Park_Photo_by_Giles_Laurent.jpg) von **Giles Laurent**, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)

**Musik** – eigene Songs des Projekts, erstellt mit KI

**Texturen** – [Poly Haven](https://polyhaven.com) (CC0): Mahagoni, Putzwand, Dielenboden

**Grafik-Bibliotheken** – [Three.js](https://threejs.org) (MIT), [postprocessing](https://github.com/pmndrs/postprocessing) (Zlib), [N8AO](https://github.com/N8python/n8ao) (CC0)

**Schrift** – [Special Elite](https://fonts.google.com/specimen/Special+Elite) von Astigmatic, Apache License 2.0

Die Klänge wurden zugeschnitten und im Pegel angepasst, die Fotos zugeschnitten, in Farbe
angepasst und zu Panoramabändern erweitert. Details stehen in [`public/sounds/LICENSES.md`](public/sounds/LICENSES.md),
[`public/views/LICENSES.md`](public/views/LICENSES.md) und
[`public/textures/LICENSES.md`](public/textures/LICENSES.md).
