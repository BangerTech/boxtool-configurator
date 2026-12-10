# boxxtool Konfigurator

3D-Konfigurator für den Camper-Ausbau mit boxxtool Outdoor-Paneelen. Ablauf nach Lastenheft in sechs Schritten: Fahrzeug, Vorlage, Bauen, Prüfen, Teilen, Kaufen. Boxen werden im maßstabsgetreuen Laderaum auf einem 20-cm-Raster platziert, die Stückliste besteht nur aus echten Shop-Artikeln und geht mit dem Kurzlink der Konfiguration in den Shopify-Warenkorb.

- Live (Test): https://box.server24-7.net (Cloudflare Worker mit Static Assets und D1, Route `box.server24-7.net/*`)
- Lokal nur Frontend: `npm run dev` -> http://localhost:5173 (oder `start-configurator.bat`). Ohne Worker gibt es keine Server-Speicherung, Teilen fällt auf `#bx=`-Links zurück.
- Lokal mit Worker und D1: `npm run build:app`, `npx wrangler d1 migrations apply boxxtool-configurator --local`, `npx wrangler dev --local --port 8787` -> http://127.0.0.1:8787
- Deploy: `npm run deploy` (Build + `npx wrangler deploy`). Nur nach Freigabe.

## Stack

Vite 7 + React 19 + TypeScript, Tailwind CSS 4, Zustand (persist), three.js + @react-three/fiber + @react-three/drei, lz-string (Share-Code), jsPDF (Stückliste als PDF, dynamisch geladen), Vitest.
Backend: Cloudflare Worker (`worker/index.ts`) mit D1-Datenbank (`migrations/`).

Befehle: `npm test` (Vitest), `npx tsc -b` (Typprüfung), `npm run build` (App + Embed-Skript), `node scripts/sync-shop.mjs` (Shop-Snapshot aktualisieren).

## Aufbau

| Pfad | Inhalt |
|---|---|
| `index.html` | Titel „boxxtool Konfigurator“, Favicon `public/brand/favicon-32.png` und `apple-touch-icon.png` (Shopify-Favicon von boxxtool.com) |
| `src/App.tsx` | Kopfzeile mit boxxtool-Logo (`public/brand/boxxtool-logo.png`, weiß, von boxxtool.com, verlinkt auf den Shop, ab Tablet-Breite) und dem Zusatz „Konfigurator“ (`app.subtitle`), den sechs Schritten, Undo/Redo (Schritt 3), Sprachwahl DE/EN, Hinweis-Toast, Start-Tracking, `useCloud()` |
| `src/store.ts` | Zustand-Store: Schritt, Sprache, Fahrzeug, Vorlage, Set-Variante (`setDecor`), Boxen, Farbe, abgewählte Zubehörpositionen (`skipped`), Server-Kopie (`cloud`), Undo-Verlauf. Persist-Version 3 |
| `src/components/wizard/` | `VehicleStep`, `TemplateStep`, `EditorStep`, `ReviewStep` (inkl. `usePdf`), `ShareStep`, `BuyStep`, `OrderBar` (untere Leiste mit Summe) |
| `src/components/editor/` | `Palette` (Farbe, Box-Module mit `ModuleIcon`, Pack-Hinweis, Baugruppen), `BoxInspector`, `BomPanel` (Stückliste, Set-Vergleich, Preisquelle), `useOrder` |
| `src/components/three/` | `Scene` (Kamera-Ansichten, Platzieren/Ziehen, Vorschau-Modus), `VehicleModel` (GLB + Laderaum-Schnitt), `VehicleBody` (prozedurale Karosserie), `CargoSpace` (Boden, Radkästen), `BoxModule`, `Measures` (Maßlinien in Schritt 4) |
| `src/components/useCloud.ts` | Laden von `/k/<id>` bzw. `#bx=`, Autosave, `saveNow()`, `linkNow()` |
| `src/lib/` | `grid` (Raster, Kollision, Radkästen, Schwerkraft; Boxen, die Trennwand oder Seitenwand berühren, dürfen dort hängen, `onWall`), `bom` (Stückliste, Packs, Sets), `order` (Bestellung aus Store + Shop), `measure` (Gangbreite, freie Länge, Stehhöhe), `share` (Share-Code), `cloud` (API-Client), `pdf`, `track` (dataLayer) |
| `src/commerce/` | Shop-Anbindung: Storefront-API, Ajax-API, öffentliche JSON-Endpunkte; `shopStore` mit Live-Preisen und Snapshot-Fallback |
| `src/i18n/` | Sprachdateien `de.ts` (Schlüssel-Referenz) und `en.ts`, `translate`, `useT` |
| `src/presets/` | Baugruppen Bett, Küche, Highboard, Sideboard, Tisch (Generatoren je Fahrzeug); `set.ts` Komplettausbau aus dem Outdoor-Set |
| `src/data/` | `catalog.json` (Fahrzeuge, Module, Sets, Regeln), `shop-snapshot.json` (letzter Shop-Stand) |
| `worker/index.ts` | API + Kurzlink-Seite mit Link-Vorschau |
| `migrations/` | D1-Migrationen |
| `src/embed.tsx` | Web Component `<boxxtool-configurator>` für Shopify (Shadow DOM, `dist/embed/boxxtool-configurator.js`) |

## Koordinaten

Laderaum-Koordinaten in Metern (Raster-Zellen à 20 cm):

- `x`: von der Trennwand/Fahrerhaus (`x = 0`) nach hinten zum Heck (`x = L`).
- `y`: vom Laderaumboden nach oben.
- `z`: quer. **`z = 0` ist die Beifahrerseite mit der Schiebetür**, `z = W` die Fahrerseite.

Front einer Box (`rot`, siehe `countParts`): 0 = zur Fahrerseite (+z), 1 = zum Heck (+x), 2 = zur Schiebetür (−z), 3 = zum Fahrerhaus (−x).

## Die sechs Schritte

1. **Fahrzeug:** fünf Modelle aus `catalog.json` oder eigene Maße (Länge, Breite, Höhe, Breite zwischen Radkästen). Eigene Maße werden anonym an `/api/custom-vehicles` gemeldet. Tracking `fahrzeug_gewaehlt` bzw. `fahrzeug_eigene_masse`.
2. **Vorlage:** Komplettausbau = das Outdoor-Set der Fahrzeugklasse (S/M/L) mit Variantenwahl wie im Shop: Paneele Anthrazit/Hellgrau × Dekor ohne/DIY/Eiche, jeweils mit Variantenbild, Preis und Lieferumfang aus dem Shop. Der Grundriss (`presets/set.ts`, `setBuild`) folgt dem Bildbeispiel im Shop, alle Boxen mit geschlossener Front: Bett aus 40er-Würfeln, bündig an Heck und Fahrerseite, davor 20-cm-Reihen aus Boxen 40 × 40 × 20; Fronten zum Gang. Je Set: S (nach dem Set-Bild im Shop) = Bett wie beim M-Set (2 Würfel + 20-cm-Spalte breit, 4 Würfelreihen + 1 schmale Reihe lang), an der Gangseite vorne ein Würfel, der 20 cm in den Gang ragt (`corner`), dahinter bis zum Bett eine hochkant stehende Box 20 × 40 × 20 (lückenlos, vor dem Würfel bleiben 20 cm bis zur Trennwand frei); keine Küche, das Bett reicht bis 20 cm an die Trennwand; M (nach dem Set-Bild im Shop) = 2 Würfel + eine 20-cm-Spalte aus Boxen 40 × 40 × 20 breit (100 cm), 4 Würfelreihen + 1 schmale Reihe lang (180 cm), an der vorderen Gangecke eine hochkant stehende Box 20 × 40 × 20 (`b24`); Küche direkt vor dem Bett an der Gangseite: Würfel, darauf Box 40 × 20 × 40, darauf Box 40 × 20 × 20 (im Shop-Bild hängt diese seitlich neben der flachen Box, das erlaubt die Schwerkraft-Regel des Konfigurators nicht); L (nach dem Set-Bild im Shop und der Beschreibung von boxxtool, `buildL`) = Bett 3 Würfel breit und 5 Würfel lang an Heck und Fahrerseite; in der Spalte am Fahrerseiten-Radkasten (Ducato): hinter dem Radkasten 1 Box 40 × 40 × 20, neben dem Radkasten nichts, davor 1 Box 40 × 40 × 20 und ganz vorne ein Würfel; Küche an der Trennwand mit Fronten zu den Hecktüren: 2 × 2 Würfel, oben 2 Boxen 40 × 20 × 40, rechts daneben eine Box 40 × 20 × 20 als Hängeschrank; Sideboard auf dem Schiebetür-Radkasten: hochkant stehende Box 20 × 40 × 20 und 3 Boxen 40 × 40 × 20; Highboard: 3 Boxen 40 × 20 × 20 hängend oben an der Fahrerseite über dem Bett. Shop-Angaben je Modul (Paneele S40/R2040/S20, Dekor Gr. 1/2/3): Bett 78/16/2, 0/2/10; Highboard 0/12/6, 2/3/0; Lowboard 6/16/2, 1/2/3; Küche 26/14/2, 1/3/6; gesamt 110/58/12, 4/10/19 (der Shop zählt geteilte Wände offenbar einzeln; der Konfigurator zählt eine gemeinsame Wand nur einmal und kommt im Ducato auf Bett 55/8/0, Küche 22/10/2, Sideboard 6/13/2, Highboard 0/12/4). Reihen neben einem Radkasten verlieren die Spalten, die der Radkasten belegt. Jede Box wird nur gesetzt, wenn der Set-Inhalt reicht (`fitsSet`). Bei Dekor-Varianten liegen die Dekorelemente auf sichtbaren Seiten, höchstens so viele je Größe, wie das Set enthält (S 0/2/6, M 1/4/8, L 4/10/19). Sichtbar ist eine Seite zu den Hecktüren, zur Schiebetür (nicht direkt an der Wand) oder zu mindestens 40 cm freiem Boden; 20-cm-Spalte zur Wand und Radkästen zählen nicht als frei, ein Radkasten direkt vor einer Seite verdeckt sie. Reihenfolge: Fronten zum Heck und zum Gang, dann übrige Fronten (verdeckte Würfel werden zur freien Seite gedreht), dann Seitenflächen in derselben Reihenfolge. Eine Box kann so mehrere Dekorelemente tragen (`Box.decorFaces`, Richtungen wie `rot`; ohne Angabe nur die Front), z. B. beim S-Set die hintere Box der Gangreihe vorne (Gr. 3) und an der Stirnseite zum Heck (Gr. 2) – das Dekor läuft wie im Shop-Bild um das L herum. Die Größe je Seite richtet sich nach deren Fläche (`faceDecorSize`). Im Inspektor wählt man das Dekor und die Seiten (Vorne/Rechts/Hinten/Links relativ zur Front); beim Drehen drehen die Dekor-Seiten mit. L-Set: nicht alle Elemente der Größe 1 (und im Sprinter je eines der Größe 2 und 3) finden eine sichtbare Seite, sie liegen dem Set trotzdem bei. Grifferweiterungen sind nicht im Set und werden beim Laden des Komplettausbaus abgewählt (`skipped`). Bestellt wird dann genau die gewählte Set-Variante. Alternativ einzelne Baugruppen oder leerer Laderaum. Live-Vorschau in 3D. Tracking `vorlage_geladen` (`komplett-M`, `komplett-M-oak` …).
3. **Bauen:** Palette: Paneelfarbe oben (beim Komplettausbau nur Anthrazit/Hellgrau wählbar, Klartürkis gibt es nicht als Set; Hinweis auf eigene Farben für Boxen 20 × 20 × 20), beim Komplettausbau darunter die Set-Variante Ohne/DIY/Eiche mit Shop-Preis (`changeSetDecor` → `redecorate`: entfernt alle Dekore und legt die der Variante neu auf sichtbare Seiten, bis die Set-Menge je Größe erreicht ist; `appliedKey` wird mitgeführt, damit „Vorlage laden“ den Stand nicht überschreibt; jeder Undo-Schritt speichert Boxen und `appliedKey`, damit „Vorlage laden“ nach einem Rückgängig über das Laden hinaus wieder neu aufbaut), darunter die Box-Module als Kacheln (zwei Spalten) mit isometrischem Icon in der gewählten Farbe (`ModuleIcon`: jede Seite ein gelochtes Paneel, 4 Löcher je 20-cm-Seite, 10 je 40-cm-Seite, gleicher Maßstab für alle Module), Maßen, Zusammensetzung und ca.-Preis (Anteil der Box am Pack). Darunter ein Hinweis mit den Packgrößen und Preisen aus dem Shop (S20 12er, R2040 6er, S40 6er): die Stückliste bestellt ganze Packs und zeigt Reste, eine einzelne Box 20 × 20 × 20 ergibt also ein S20 12er-Pack mit 6 übrigen Paneelen. Module (`c20`, `b42`, `b44s`, `b44f`, `c40`, `b24` = Box 40 × 20 × 20 hochkant; neue Module nur hinten anhängen, der Share-Code speichert den Index), Farbe, Baugruppen einfügen. Inspector je Box: drehen, entfernen, Oberseite gelocht/geschlossen, Front offen/mit Paneel, Dekor. Boxen 20 × 20 × 20 (`c20`, nur aus S20) können eine eigene Farbe bekommen (`Box.color`, `S20_COLORS`): alle 7 Farben des S20 12er-Packs (Anthrazit, Hellgrau, Klartürkis, Transluzent, Märzgrün, Melonengelb, Verkehrsrot). R2040, S40 und alle C-Paneele gibt es im Shop nur in den drei Grundfarben; bei den vier Zusatzfarben ist daher keine geschlossene Oberseite wählbar. In der Stückliste kommen Boxen mit eigener Farbe als eigene S20-Packs in dieser Farbe (`ownColorGroups`, `colorPackLines`, `OrderLine.color`, Warenkorb mit der passenden Variante); Wände zu Boxen anderer Farbe zählen dabei auf beiden Seiten. Verbinder, Griffe und Dekor laufen in der Hauptbestellung mit, das Set deckt nur die Grundfarbe ab. Undo/Redo. Autosave ab hier.
4. **Prüfen:** Maßlinien in der 3D-Ansicht und Kennzahlen (Gangbreite, freie Länge, Stehhöhe über die größte freie Bodenfläche, Radkästen eingerechnet), Paneel-Zählung, Set-Vergleich, Stückliste mit Artikeln, PDF-Download (Tracking `stueckliste_pdf`).
5. **Teilen (optional):** „Zum Kauf“ in Schritt 4 springt direkt zu Schritt 6, „Teilen (optional)“ öffnet diesen Schritt. Er steht nicht in der Schrittleiste (dort: Fahrzeug, Vorlage, Bauen, Prüfen, Kaufen; während des Teilens bleibt „Prüfen“ markiert). Fester Kurzlink `/k/<id>` mit Vorschaubild, Kopieren, WhatsApp, E-Mail, Web-Share-API (Tracking `konfiguration_geteilt`). Server nicht erreichbar: selbsttragender `#bx=`-Link.
6. **Kaufen:** Artikel, vorgeschlagenes Zubehör (Verbinder-Sets, Grifferweiterungen) vorausgewählt und abwählbar, Summe, PDF, „In den Warenkorb“. Jede Warenkorbposition trägt den Kurzlink als Eigenschaft; die Konfiguration wird als „bestellt“ markiert. Tracking `warenkorb_uebergeben`.

Schritte 3 bis 6 sind erst erreichbar, wenn eine Vorlage geladen wurde (`appliedKey`). Bei gleichem Schlüssel baut „Vorlage laden“ nicht neu, damit eigene Änderungen bleiben. Der Schlüssel des Komplettausbaus enthält `SET_LAYOUT_VERSION` aus `presets/set.ts`; diese Zahl bei jeder Änderung an den Set-Grundrissen erhöhen, sonst sehen Nutzer mit gespeichertem Stand den alten Grundriss.

## Fahrzeug-Optionen und Öffnungsregel

Fahrzeuge in `catalog.json` (`vehicles[]`): Innenmaße des Laderaums in mm (`lengthMm`, `widthMm`, `heightMm`, `wheelWidthMm`), Radkästen (`arch.startMm`, `arch.lengthMm`, `arch.heightMm`), Kategorie (Hochdachkombi, Kleinbus, Transporter) und passendes Set (`setId` S/M/L).

| Fahrzeug | Laderaum L × B × H (mm) | Zw. Radkästen | Set |
|---|---|---|---|
| VW Caddy Cargo Maxi | 2150 × 1614 × 1264 | 1230 | S |
| VW T6.1 Transporter KR (Standard) | 2572 × 1700 × 1410 | 1244 | M |
| Ford Transit Custom L1H1 | 2602 × 1777 × 1433 | 1392 | M |
| Fiat Ducato L2H2 | 3120 × 1870 × 1932 | 1422 | L |
| Mercedes Sprinter L2H2 | 3272 × 1787 × 1907 | 1350 | L |

Caddy: Radkästen auf Wunsch ausgeblendet wie beim T6.1 (`arch.heightMm: 0`, vorher 280 mm). VW nennt 1.230 mm zwischen den Radkästen; im Fahrzeug sind sie flach und hinter der Seitenverkleidung, im Konfigurator steht das S-Set-Bett dadurch bündig an der Fahrerwand. Abgleich Radkasten-Daten gegen die GLB-Modelle (Hinterachse aus den Reifen-Meshes, gleiche Einpassung wie `VehicleModel`): Caddy 1349 mm (Daten 1250), T6.1 1629 (1710), Ducato 1615 (2185, Modell-Radstand nur 2,90 m statt 3,45 m), Sprinter 2393 (2090); Transit nicht messbar (ein einziges Mesh). Die Herstellerdaten (Gesamtlänge, Radstand, Überhänge) ergeben die Werte in Klammern; die Abweichungen liegen an den freien Modellen. Auf Wunsch folgen die Radkästen bei Ducato und Sprinter dem Rad im 3D-Modell (`startMm` Ducato 1165 statt 1735, Sprinter 1918 statt 1615; Mitte = gemessene Modell-Hinterachse), damit Radkasten und Radausschnitt zusammenpassen. Die Planung weicht dort vom echten Fahrzeug ab. Folge im Sprinter-L-Set: ein Dekorelement Gr. 3 findet keine sichtbare Seite mehr (18 von 19). `SET_LAYOUT_VERSION` 7.
T6.1: Radkästen auf Wunsch ausgeblendet (`arch.heightMm: 0`; `arches()` liefert dann keine Radkästen, weder für Kollision noch Darstellung oder Gangbreite). `startMm: 1280` bleibt für die Hinterachse der prozeduralen Karosserie (Vorderachse bis Trennwand aus der VW-Maßzeichnung: Überhang vorne 998 mm + Radstand 3000 mm, Hinterachse etwa 1710 mm hinter der Trennwand); die echte Höhe wäre 290 mm.

### 3D-Modelle

Pro Fahrzeug kann in `catalog.json` ein GLB hinterlegt werden (Feld `model`). Ohne Modell bzw. bei Ladefehler wird die prozedurale Karosserie (`VehicleBody.tsx`) gezeigt; die graue Laderaum-Box (`CargoSpace` `walls`) nur dann.

```json
"model": {
  "src": "vehicles/vw-t61.glb",
  "front": "+z",
  "cargoSpan": [0.4808, 0.9912],
  "normals": "main\\.?009",
  "rearDoors": "Retopo_Slice\\.?009|Cube\\.?04[78]_|feux_stop|...",
  "paint": [["metal_blanc", "paint"], ["tissu", "#2c2d30"]],
  "title": "Volkswagen van T6", "author": "IrisProcess", "license": "CC BY 4.0", "sourceUrl": "https://sketchfab.com/..."
}
```

- `front`: Richtung der Fahrzeugfront im GLB (`+x|-x|+z|-z`).
- `fit`: `"length"` (Standard) skaliert gleichmäßig auf `body.lengthMm`; `"box"` passt Länge und Höhe getrennt an.
- `cargoSpan`: Anteil der Modelllänge `[Trennwand, Heck-Innenkante]`. Das Modell wird so skaliert und verschoben, dass genau diese Strecke auf `0 … L` fällt (T6.1: Trennwand auf ±5 mm per Raycast geprüft).
- `normals`: Regex auf Mesh-Namen, deren Normalen neu berechnet werden (flächengewichtet, Knickwinkel 30°, `creasedNormals` in `VehicleModel.tsx`). Behebt Streifen auf der T6-Trennwand.
- `rearDoors`: Regex auf Mesh-Namen der Hecktüren/Heckleuchten; in den Arbeitsansichten ausgeblendet, in „Außen“ sichtbar.
- `clearCargo`: Regex auf Mesh-/Materialnamen von Innenraumteilen (Fondsitze, Verkleidung), die innerhalb des Laderaums (`x 0,05 … L − 0,02`, `y 0,03 … H − 0,03`, `z 0,04 … W − 0,04`) nie gezeichnet werden (Shader-Discard, `uClrMin/uClrMax`). Nötig, weil die Sketchfab-Modelle Meshes je Material zusammenfassen und Fondsitze nicht einzeln ausgeblendet werden können. Caddy: `Interior|Black1|lambert1|ChromeTrims|BlackChrome`, Sprinter: `Black1|Black2|Color_|FrontColor`.
- `paint`: optionale Umfärbung `[Regex, Farbe]`, Farbe = Hex oder `paint|glass|chrome`.
- Das Modell selbst wird nicht verändert (keine Geometrie-Vereinfachung beim T6.1, 51 benannte Meshes, 3,06 MB).

**Öffnungsregel (Laderaum-Schnitt):** Per Shader (`onBeforeCompile`) werden Fragmente in bis zu drei achsparallelen Quadern verworfen (`uBxMin/uBxMax`, Laderaum-Koordinaten). Es wird nur ein Rechteck ausgeschnitten, keine Dreiecke und keine Modellteile; Fahrer- und Beifahrersitz bleiben vollständig.

- **Seite** (der Kamera zugewandte Seite, ein Rechteck): von `x = 0,02` (direkt hinter der Trennwand) bis weit hinter das Heck, ab Bodenhöhe bis `H − 0,10`, über die ganze Wandstärke (`SHELL = 0,3 m`).
- **Heck:** Aufräum-Quader `(L − 0,03, −0,02, 0,10)` bis `(∞, H − 0,05, W − 0,10)` – entfernt Heckinnenverkleidung, Rahmen bleibt.
- **Dach:** öffnet, wenn die Kamera mehr als 30° über der Horizontalen steht (Ansichten „3D“ hoch, „Oben“).
- Ansicht „Außen“: alles geschlossen, Hecktüren sichtbar.
- **Bodenrand:** Die Schnittkante des Bodens wird mit einer Platte geschlossen, deren Lage per Raycast gemessen wird (Boden bei drei Längspositionen, Wände bei `x = min(0,4, 0,15 L)`, `y = 0,03`, damit der Radkasten nicht getroffen wird). Oberseite in Bodenfarbe, Kanten in Karosseriefarbe.
- **Radkästen:** abgerundete Quader (`archGeometry`) in Karosseriefarbe `#e4e6e8` bei echtem Modell.

Aktuelle Modelle (alle CC BY 4.0, Sketchfab; Quelle wird in der 3D-Ansicht verlinkt):

| Fahrzeug | Datei | Modell / Autor | Anpassung |
|---|---|---|---|
| VW Caddy Cargo Maxi | `vw-caddy.glb` (5,7 MB) | 2022 Volkswagen Caddy / tonielpro520 | Lack bronze → weiß, Kennzeichen neutral, Fondsitze per `clearCargo` ausgeblendet |
| VW T6.1 | `vw-t61.glb` (3,06 MB) | Volkswagen van T6 / IrisProcess | ohne Vereinfachung neu importiert, `cargoSpan`, `normals`, `rearDoors` |
| Ford Transit Custom | `transit-custom.glb` (1,5 MB) | Ford Transit Custom L2H2 2018 / Nieve5677 | `front: -z` |
| Fiat Ducato L2H2 | `ducato.glb` (7,5 MB) | FIAT DUCATO VAN 2023 / DR1KING100K | `fit: box` (H1 → H2), komplette Umfärbung |
| Mercedes Sprinter L2H2 | `sprinter.glb` (2,5 MB) | 2019 Mercedes-Benz Sprinter / tonielpro520 | `fit: box`, `cargoSpan`, `normals: CarPaint`, Fondsitze per `clearCargo` ausgeblendet |

Import: GLB nach `models-download/` (nicht im Git), dann `node scripts/import-vehicle-model.mjs <sketchfab-uid> <name> models-download/<datei>.glb`. Für Modelle mit Regeln auf Mesh-Namen direkt `npx @gltf-transform/cli optimize ... --palette false --join false --flatten false --simplify false`, sonst gehen die Namen verloren.

## Artikel und Shop-Snapshot

Es werden ausschließlich boxxtool-Outdoor-Artikel aus dem Shop angeboten, jeweils mit Shop-Bild, Titel und Preis (`articleFor(shop, role, color)`). Die Zuordnung Rolle → Shopify-Handle/Optionen steht in `shop.config.json` (`products`, `{color}` = gewählte Farbe Anthrazit/Hellgrau/Klartürkis bzw. bei Boxen mit eigener Farbe auch Transluzent/Märzgrün/Melonengelb/Verkehrsrot, Werte in `colorValues`):

| Rolle | Artikel |
|---|---|
| `panel.S20`, `panel.R2040`, `panel.S40` | S20 12er-Pack, R2040 6er-Pack, S40 6er-Pack |
| `panel.S20C`, `panel.R2040C`, `panel.S40C` | geschlossene Varianten (C-Paneele) |
| `special.S20/R2040/S40` | Special-Packs (2 Packs + 1 Verbinder-Set), werden genommen, wenn günstiger |
| `connectorSet` | Verbinder-Set 16er (Zubehör) |
| `grips` | Grifferweiterungen-Set 6er (Zubehör, 1 Griff je Box mit geschlossener Front) |
| `decor.oak.1x1` / `.1x2` / `.2x2` | Dekorelement Eiche S20-kompatibel / Universell Größe 2 / 3 |
| `decor.knotty.1x1` | Dekorelement Asteiche S20-kompatibel (nur 20 × 20) |
| `decor.diy.1x1` / `.1x2` / `.2x2` | Dekorelement DIY Universell Größe 1 / 2 / 3 |
| `set.S/M/L` (+ `.oak`, `.diy`) | Outdoor S-, M-, L-Set, Variante „Paneele {color}“ bzw. „& Dekor Eiche/DIY“ |

- **Preise:** live aus dem Shop (Storefront-API mit Token, sonst öffentliche `products/<handle>.js`-Daten). Inkl. MwSt., Streichpreise (`compareAtPrice`) werden angezeigt.
- **Snapshot:** `src/data/shop-snapshot.json` (18 Artikel mit Varianten, Bildern, Preisen, `asOf`-Datum) wird mit `node scripts/sync-shop.mjs` aus dem Shop erzeugt. Er ist Startwert und Fallback, wenn der Shop nicht erreichbar ist (Hinweis „Preise vom …“, Warenkorb gesperrt). Feste Preise im Katalog gibt es nicht mehr.
- **Set-Inhalte** (`catalog.json` `sets`, laut Lieferumfang im Shop, Stand 10.12.2026):

| Set | S20 | R2040 | S40 | Verbinder-Sets | Dekor Gr. 1 / 2 / 3 | Preis ohne / DIY / Eiche |
|---|---|---|---|---|---|---|
| S (Hochdachkombi) | 12 | 24 | 54 | 9 (144 Verbinder) | 0 / 2 / 6 | 1.799 / 1.899 / 2.199 € |
| M (Kleinbus) | 12 | 36 | 72 | 11 (176 Verbinder) | 1 / 4 / 8 | 2.399 / 2.599 / 2.799 € |
| L (Transporter) | 12 | 60 | 114 | 15 (240 Verbinder) | 4 / 10 / 19 | 3.799 / 4.199 / 4.799 € |

- **Set-Vergleich:** Nur das Set der Fahrzeugklasse (`vehicle.setId`) wird betrachtet: „Set + Ergänzung“ gegen „nur Einzelpacks“; das Günstigere ist vorausgewählt („Set verwenden“). Dekor-Varianten werden verglichen, wenn die Konfiguration Eiche- bzw. DIY-Dekor nutzt; die enthaltenen Dekorelemente werden je Größe abgezogen. Beim Komplettausbau wird die gewählte Set-Variante immer angeboten (`wantedSet`), auch wenn Einzelpacks günstiger wären.
- **Zubehör:** Verbinder-Sets, soweit nicht in Special-Packs/Set enthalten, und Grifferweiterungen erscheinen in Schritt 6 als eigene, abwählbare Positionen (`skipped` im Store).

## Server-Speicherung, Kurzlink, Autosave

- Ab Schritt 3 mit mindestens einer Box wird jede Änderung (Boxen, Farbe, Fahrzeug) 2 s verzögert gespeichert (`useCloud`). Beim ersten Speichern entsteht die ID; auf dem eigenen Host zeigt die Adresszeile `/k/<id>`.
- Kein Login, keine personenbezogenen Daten. Der Ersteller erhält einen Edit-Key, der nur im Browser liegt (`localStorage` `boxxtool-edit-keys`); der Server speichert nur dessen SHA-256.
- Wer einen fremden Link öffnet und ändert, bekommt beim nächsten Speichern eine eigene Kopie mit neuer ID. Das Original bleibt unverändert.
- Vorschaubild: 600 × 315 JPEG aus der 3D-Ansicht, wird mitgespeichert und auf `/k/<id>` als `og:image` gesetzt (WhatsApp, Messenger usw.).
- Alte Links `#bx=<code>` funktionieren weiter; ist der Server nicht erreichbar, erzeugt „Teilen“ einen solchen Link.
- Im Shopify-Embed: API-Basis = Host des Skripts (oder `data-api-base`), Kurzlink über `shareBaseUrl#k=<id>`, wenn gesetzt.

### API (`worker/index.ts`)

Alle Antworten JSON, CORS offen (`*`), Header `X-Edit-Key` erlaubt. Der Worker läuft nur für `/api/*` und `/k/*` vor den Assets (`run_worker_first`).

| Methode | Pfad | Zweck |
|---|---|---|
| `POST` | `/api/configs` | Neue Konfiguration. Body `{data, vehicleId, totalCents, currency, preview}` → `201 {id, editKey}` |
| `PUT` | `/api/configs/:id` | Aktualisieren, Header `X-Edit-Key` nötig (sonst `403`). Vorschaubild bleibt, wenn keins mitkommt |
| `GET` | `/api/configs/:id` | `{id, data, ordered, updatedAt}` oder `404` |
| `GET` | `/api/configs/:id/preview.jpg` | Vorschaubild (`image/jpeg`, 5 min Cache) |
| `POST` | `/api/configs/:id/ordered` | Markierung „bestellt“ (mit `X-Edit-Key`), bei Übergabe an den Warenkorb |
| `POST` | `/api/custom-vehicles` | Eigene Fahrzeugmaße `{lengthMm, widthMm, heightMm, wheelWidthMm}` |
| `GET` | `/k/:id` | App-Seite (`index.html`) mit Open-Graph-Tags (Titel, Beschreibung, URL, Vorschaubild) |

Grenzen: `data` max. 64 KB, Vorschaubild max. 400 KB (Base64), nur `data:image/jpeg`. IDs: 8 Zeichen ohne verwechselbare Zeichen, Edit-Key 32 Zeichen.

## Datenbank (Cloudflare D1)

Binding `DB`, Datenbank `boxxtool-configurator`, Migrationen in `migrations/` (`wrangler.jsonc` → `migrations_dir`).

### Tabelle `configurations`

| Spalte | Typ | Inhalt |
|---|---|---|
| `id` | TEXT PRIMARY KEY | Kurzlink-ID (8 Zeichen) |
| `edit_key_hash` | TEXT NOT NULL | SHA-256 (hex) des Edit-Keys |
| `data` | TEXT NOT NULL | Share-Code der Konfiguration (`encodeShare`, lz-string; Box = `[Modul-Index, x, y, z, rot, Flags, Dekor, eigene Farbe (optional, Index in `OWN_COLOR`, 0 = keine), Dekor-Seiten (optional, Bitmaske über die Richtungen)]`) |
| `vehicle_id` | TEXT NOT NULL | Fahrzeug-ID aus `catalog.json` oder `custom` |
| `total_cents` | INTEGER | Summe beim letzten Speichern in Cent |
| `currency` | TEXT | Währung (z. B. `EUR`) |
| `ordered` | INTEGER NOT NULL DEFAULT 0 | 1 = an den Warenkorb übergeben |
| `preview` | BLOB | Vorschaubild JPEG 600 × 315 |
| `created_at` | TEXT NOT NULL | ISO-Zeitstempel |
| `updated_at` | TEXT NOT NULL | ISO-Zeitstempel |

### Tabelle `custom_vehicles`

| Spalte | Typ | Inhalt |
|---|---|---|
| `id` | INTEGER PRIMARY KEY AUTOINCREMENT | |
| `length_mm` | INTEGER NOT NULL | Laderaumlänge |
| `width_mm` | INTEGER NOT NULL | Laderaumbreite |
| `height_mm` | INTEGER NOT NULL | Laderaumhöhe |
| `wheel_width_mm` | INTEGER | Breite zwischen den Radkästen |
| `created_at` | TEXT NOT NULL | ISO-Zeitstempel |

### Migrationen

| Nr. | Datei | Inhalt |
|---|---|---|
| 0001 | `migrations/0001_configurations.sql` | Tabellen `configurations` und `custom_vehicles` angelegt |

```sql
CREATE TABLE configurations (
  id TEXT PRIMARY KEY,
  edit_key_hash TEXT NOT NULL,
  data TEXT NOT NULL,
  vehicle_id TEXT NOT NULL,
  total_cents INTEGER,
  currency TEXT,
  ordered INTEGER NOT NULL DEFAULT 0,
  preview BLOB,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE custom_vehicles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  length_mm INTEGER NOT NULL,
  width_mm INTEGER NOT NULL,
  height_mm INTEGER NOT NULL,
  wheel_width_mm INTEGER,
  created_at TEXT NOT NULL
);
```

Angelegt am 10.12.2026 in Region WEUR, `database_id` `fa044c88-0822-4062-b643-f4d763b023ba` (in `wrangler.jsonc`). Migrationen anwenden: `npx wrangler d1 migrations apply boxxtool-configurator --remote` (0001 angewendet am 10.12.2026). Neue Migrationen als `000N_<name>.sql` anlegen und hier eintragen.

## Tracking

`src/lib/track.ts` schreibt nur in `window.dataLayer`; den Google Tag Manager lädt die Live-Seite selbst nach Einwilligung.

| Ereignis | Wann | Parameter |
|---|---|---|
| `konfigurator_start` | einmal beim Start | `sprache` |
| `fahrzeug_gewaehlt` | Schritt 1 → 2 mit Katalogfahrzeug | `fahrzeug` |
| `fahrzeug_eigene_masse` | Schritt 1 → 2 mit eigenen Maßen | `laenge_mm`, `breite_mm`, `hoehe_mm` |
| `vorlage_geladen` | Vorlage übernommen oder Baugruppe eingefügt | `vorlage`, `fahrzeug` |
| `konfiguration_geteilt` | Link kopiert / WhatsApp / E-Mail / Teilen | `weg`, `kurzlink`, `fahrzeug` |
| `stueckliste_pdf` | PDF erzeugt | `fahrzeug`, `positionen`, `gesamtwert` |
| `warenkorb_uebergeben` | Warenkorb gefüllt | `gesamtwert`, `waehrung`, `positionen`, `fahrzeug` |

## Sprachen

Alle UI-Texte liegen in `src/i18n/de.ts` (Referenz) und `src/i18n/en.ts` (gleiche Schlüssel, vom Typsystem erzwungen). Platzhalter `{name}`. Sprache: Browsersprache, umschaltbar oben rechts, gespeichert im Store. Weitere Sprache: Datei mit denselben Schlüsseln anlegen und in `src/i18n/index.ts` eintragen. Fahrzeug-Untertitel und Shop-Artikeltitel kommen aus Katalog bzw. Shop und sind deutsch.

## Einbettung in Shopify

`<boxxtool-configurator data-shop-domain="…" data-storefront-token="…" data-adapter="ajax" data-height="85vh" data-api-base="https://box.server24-7.net/" data-share-base-url="…">` lädt `https://box.server24-7.net/embed/boxxtool-configurator.js`. Bilder, Modelle und API kommen vom Konfigurator-Host.

## Offene Punkte (brauchen Zuarbeit von boxxtool)

- Storefront-Zugangsschlüssel für Preise je Markt und Checkout über die Storefront-API (bis dahin öffentliche Shop-Daten, EUR).
- Bauregeln: maximale Stapelhöhe, „Platte nur auf Blöcken“, freie Türöffnungen, Regel für Griffe und Verbinder (derzeit Verbinder geschätzt, 1 Griff je Box mit geschlossener Front).
- Verbinder-Schätzung: `connectorsPerPanel` = 0,4 ist an den älteren Vorschlägen kalibriert (Bett 304 Paneele / 132 Verbinder). Die Bildbeispiele der Outdoor-Sets im Shop rechnen mit etwa 1,5–1,75 Verbindern je Paneel (M: 106 Paneele / 164 Verbinder, S: 80 / 140). Welche Angabe gilt, muss boxxtool klären.
- Schräge Seitenwände (T6 in 1,3 m Höhe etwa 12 cm je Seite) – der Laderaum ist als Quader modelliert.