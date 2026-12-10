# boxxtool Camper Configurator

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
| `src/App.tsx` | Kopfzeile mit boxxtool-Logo (`public/brand/boxxtool-logo.png`, weiß, von boxxtool.com, verlinkt auf den Shop, ab Tablet-Breite), den sechs Schritten, Undo/Redo (Schritt 3), Sprachwahl DE/EN, Hinweis-Toast, Start-Tracking, `useCloud()` |
| `src/store.ts` | Zustand-Store: Schritt, Sprache, Fahrzeug, Vorlage, Boxen, Farbe, abgewählte Zubehörpositionen (`skipped`), Server-Kopie (`cloud`), Undo-Verlauf. Persist-Version 2 |
| `src/components/wizard/` | `VehicleStep`, `TemplateStep`, `EditorStep`, `ReviewStep` (inkl. `usePdf`), `ShareStep`, `BuyStep`, `OrderBar` (untere Leiste mit Summe) |
| `src/components/editor/` | `Palette` (Shop-Paneele, Box-Module, Farbe, Baugruppen), `BoxInspector`, `BomPanel` (Stückliste, Set-Vergleich, Preisquelle), `useOrder` |
| `src/components/three/` | `Scene` (Kamera-Ansichten, Platzieren/Ziehen, Vorschau-Modus), `VehicleModel` (GLB + Laderaum-Schnitt), `VehicleBody` (prozedurale Karosserie), `CargoSpace` (Boden, Radkästen), `BoxModule`, `Measures` (Maßlinien in Schritt 4) |
| `src/components/useCloud.ts` | Laden von `/k/<id>` bzw. `#bx=`, Autosave, `saveNow()`, `linkNow()` |
| `src/lib/` | `grid` (Raster, Kollision, Radkästen), `bom` (Stückliste, Packs, Sets), `order` (Bestellung aus Store + Shop), `measure` (Gangbreite, freie Länge, Stehhöhe), `share` (Share-Code), `cloud` (API-Client), `pdf`, `track` (dataLayer) |
| `src/commerce/` | Shop-Anbindung: Storefront-API, Ajax-API, öffentliche JSON-Endpunkte; `shopStore` mit Live-Preisen und Snapshot-Fallback |
| `src/i18n/` | Sprachdateien `de.ts` (Schlüssel-Referenz) und `en.ts`, `translate`, `useT` |
| `src/presets/` | Baugruppen Bett, Küche, Highboard, Sideboard, Tisch (Generatoren je Fahrzeug) |
| `src/data/` | `catalog.json` (Fahrzeuge, Module, Sets, Regeln), `shop-snapshot.json` (letzter Shop-Stand) |
| `worker/index.ts` | API + Kurzlink-Seite mit Link-Vorschau |
| `migrations/` | D1-Migrationen |
| `src/embed.tsx` | Web Component `<boxxtool-configurator>` für Shopify (Shadow DOM, `dist/embed/boxxtool-configurator.js`) |

## Koordinaten

Laderaum-Koordinaten in Metern (Raster-Zellen à 20 cm):

- `x`: von der Trennwand/Fahrerhaus (`x = 0`) nach hinten zum Heck (`x = L`).
- `y`: vom Laderaumboden nach oben.
- `z`: quer. **`z = 0` ist die Beifahrerseite mit der Schiebetür**, `z = W` die Fahrerseite.

Öffnungsrichtung einer Box (`rot`): 0 = Schiebetür, 1 = Heck, 2 = Fahrerseite, 3 = Fahrerhaus.

## Die sechs Schritte

1. **Fahrzeug:** fünf Modelle aus `catalog.json` oder eigene Maße (Länge, Breite, Höhe, Breite zwischen Radkästen). Eigene Maße werden anonym an `/api/custom-vehicles` gemeldet. Tracking `fahrzeug_gewaehlt` bzw. `fahrzeug_eigene_masse`.
2. **Vorlage:** Komplettausbau (alle passenden Baugruppen plus passendes Outdoor-Set mit Shop-Bild und Preis), einzelne Baugruppen, oder leerer Laderaum. Live-Vorschau in 3D. Tracking `vorlage_geladen`.
3. **Bauen:** Palette mit den Shop-Paneelen (Bild, Titel, Preis, was ein Pack ergibt, z. B. S20 12er = 2 Boxen 20 × 20 × 20), Box-Modulen mit Zusammensetzung und ca.-Preis, Farbe, Baugruppen einfügen. Inspector je Box: drehen, entfernen, Oberseite gelocht/geschlossen, Front offen/mit Paneel, Dekor. Undo/Redo. Autosave ab hier.
4. **Prüfen:** Maßlinien in der 3D-Ansicht und Kennzahlen (Gangbreite, freie Länge, Stehhöhe über die größte freie Bodenfläche, Radkästen eingerechnet), Paneel-Zählung, Set-Vergleich, Stückliste mit Artikeln, PDF-Download (Tracking `stueckliste_pdf`).
5. **Teilen (optional):** „Zum Kauf“ in Schritt 4 springt direkt zu Schritt 6, „Teilen (optional)“ öffnet diesen Schritt. Er steht nicht in der Schrittleiste (dort: Fahrzeug, Vorlage, Bauen, Prüfen, Kaufen; während des Teilens bleibt „Prüfen“ markiert). Fester Kurzlink `/k/<id>` mit Vorschaubild, Kopieren, WhatsApp, E-Mail, Web-Share-API (Tracking `konfiguration_geteilt`). Server nicht erreichbar: selbsttragender `#bx=`-Link.
6. **Kaufen:** Artikel, vorgeschlagenes Zubehör (Verbinder-Sets, Grifferweiterungen) vorausgewählt und abwählbar, Summe, PDF, „In den Warenkorb“. Jede Warenkorbposition trägt den Kurzlink als Eigenschaft; die Konfiguration wird als „bestellt“ markiert. Tracking `warenkorb_uebergeben`.

Schritte 3 bis 6 sind erst erreichbar, wenn eine Vorlage geladen wurde (`appliedKey`).

## Fahrzeug-Optionen und Öffnungsregel

Fahrzeuge in `catalog.json` (`vehicles[]`): Innenmaße des Laderaums in mm (`lengthMm`, `widthMm`, `heightMm`, `wheelWidthMm`), Radkästen (`arch.startMm`, `arch.lengthMm`, `arch.heightMm`), Kategorie (Hochdachkombi, Kleinbus, Transporter) und passendes Set (`setId` S/M/L).

| Fahrzeug | Laderaum L × B × H (mm) | Zw. Radkästen | Set |
|---|---|---|---|
| VW Caddy Cargo Maxi | 2150 × 1614 × 1264 | 1230 | S |
| VW T6.1 Transporter KR (Standard) | 2572 × 1700 × 1410 | 1244 | M |
| Ford Transit Custom L1H1 | 2602 × 1777 × 1433 | 1392 | M |
| Fiat Ducato L2H2 | 3120 × 1870 × 1932 | 1422 | L |
| Mercedes Sprinter L2H2 | 3272 × 1787 × 1907 | 1350 | L |

T6.1-Radkasten: `startMm: 1280` (Vorderachse bis Trennwand aus der VW-Maßzeichnung: Überhang vorne 998 mm + Radstand 3000 mm, Hinterachse etwa 1710 mm hinter der Trennwand).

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
| VW Caddy Cargo Maxi | `vw-caddy.glb` (5,7 MB) | 2022 Volkswagen Caddy / tonielpro520 | Lack bronze → weiß, Kennzeichen neutral |
| VW T6.1 | `vw-t61.glb` (3,06 MB) | Volkswagen van T6 / IrisProcess | ohne Vereinfachung neu importiert, `cargoSpan`, `normals`, `rearDoors` |
| Ford Transit Custom | `transit-custom.glb` (1,5 MB) | Ford Transit Custom L2H2 2018 / Nieve5677 | `front: -z` |
| Fiat Ducato L2H2 | `ducato.glb` (7,5 MB) | FIAT DUCATO VAN 2023 / DR1KING100K | `fit: box` (H1 → H2), komplette Umfärbung |
| Mercedes Sprinter L2H2 | `sprinter.glb` (2,5 MB) | 2019 Mercedes-Benz Sprinter / tonielpro520 | `fit: box`, `cargoSpan`, `normals: CarPaint`, Fondsitze ausgeblendet |

Import: GLB nach `models-download/` (nicht im Git), dann `node scripts/import-vehicle-model.mjs <sketchfab-uid> <name> models-download/<datei>.glb`. Für Modelle mit Regeln auf Mesh-Namen direkt `npx @gltf-transform/cli optimize ... --palette false --join false --flatten false --simplify false`, sonst gehen die Namen verloren.

## Artikel und Shop-Snapshot

Es werden ausschließlich boxxtool-Outdoor-Artikel aus dem Shop angeboten, jeweils mit Shop-Bild, Titel und Preis (`articleFor(shop, role, color)`). Die Zuordnung Rolle → Shopify-Handle/Optionen steht in `shop.config.json` (`products`, `{color}` = gewählte Farbe Anthrazit/Hellgrau/Klartürkis):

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
- **Set-Vergleich:** Für das zum Fahrzeug passende Set wird „Set + Ergänzung“ gegen „nur Einzelpacks“ gerechnet; das Günstigere ist vorausgewählt („Set verwenden“). Wird nur eine Dekor-Art benutzt, wird auch die Set-Variante mit Dekor verglichen (Umfang laut Shop nicht angegeben, siehe offene Punkte).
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
| `data` | TEXT NOT NULL | Share-Code der Konfiguration (`encodeShare`, lz-string) |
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
- Inhalt der Set-Varianten mit Dekor (steht nicht in den Shop-Daten).
- Schräge Seitenwände (T6 in 1,3 m Höhe etwa 12 cm je Seite) – der Laderaum ist als Quader modelliert.