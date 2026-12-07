# boxxtool Camper Configurator

3D-Wizard für den Camper-Ausbau mit boxxtool Outdoor-Paneelen: Fahrzeug wählen, Module (Bett, Küche, ...) wählen, Box-Module im maßstabsgetreuen Laderaum auf einem 20-cm-Raster verschieben, Stückliste mit Live-Preisen in den Shopify-Warenkorb legen.

- Live (Test): https://box.server24-7.net (Cloudflare Worker mit Static Assets, Route `box.server24-7.net/*`, wie beim racknex-Configurator)
- Lokal: `npm run dev` -> http://localhost:5173 oder Doppelklick auf `start-configurator.bat`

## Stack

Vite + React 19 + TypeScript, Tailwind CSS 4, Zustand, three.js + @react-three/fiber + @react-three/drei, lz-string (Share-Links), Vitest. Kein Backend, keine Datenbank.

(Wird mit Abschluss der Umsetzung vervollständigt.)

## Fahrzeug-3D-Modelle

Pro Fahrzeug kann in `catalog.json` ein echtes 3D-Modell hinterlegt werden (Feld `model`). Ohne Modell bzw. bei Ladefehler wird die prozedurale Karosserie (`VehicleBody.tsx`) gezeigt.

```json
"model": {
  "src": "vehicles/sprinter.glb",
  "front": "+z",
  "title": "2019 Mercedes-Benz Sprinter",
  "author": "tonielpro520",
  "license": "CC BY 4.0",
  "sourceUrl": "https://sketchfab.com/3d-models/..."
}
```

- `front`: Richtung, in die die Fahrzeugfront im GLB zeigt (`+x|-x|+z|-z`).
- `fit`: `"length"` (Standard) skaliert gleichmäßig auf `body.lengthMm`; `"box"` passt Länge und Höhe getrennt an (Modell einer anderen Längen-/Dachvariante, damit der Laderaum nicht durchs Dach ragt).
- `paint`: optionale Umfärbung `[Regex auf Node-/Mesh-/Materialname, Farbe]`, Farbe = Hex oder `paint|glass|chrome`. Lack wird per Polygon-Offset nach hinten geschoben, damit überlappende Anbauteile nicht flackern.
- Front an die Stoßstange, Unterkante auf den Boden, mittig zur Laderaumbreite.
- `overhangMm`: Anbauteile des Modells hinter der Herstellerlänge (Anhängerkupplung, Trittstufe). Sonst wird die Karosserie zu kurz skaliert und der Laderaum ragt hinten heraus.
- Laderaum-Schnitt per Shader (`onBeforeCompile` in `VehicleModel.tsx`, Koordinaten = Laderaum-Koordinaten):
  - Alles innerhalb des Laderaum-Quaders (Sitzreihen, Trennwand, Verkleidung, Bodenschienen) wird immer verworfen – der Ausbau ersetzt es.
  - In den Arbeitsansichten werden zusätzlich die der Kamera zugewandten Laderaum-Seiten (rechts/links/Dach/Heck, ab Trennwand und oberhalb Boden) geöffnet; Ansicht „Außen“ zeigt die Karosserie geschlossen.
  - Die graue Laderaum-Box (`CargoSpace` `walls`) wird nur noch ohne echtes Modell (eigene Maße) gezeigt.
- Prüfung Laderaum-Lage (Dez. 2026, Mesh-Ausdehnung in Laderaum-Koordinaten): Ducato Sitzlehnen enden bei x = −12 mm, T6.1 bei +41 mm, Caddy Vordersitze direkt an x = 0 (Herstellerangabe 2150 mm mit Trennwand); Karosserie-Heck jeweils 30–60 mm hinter Laderaumende. Sprinter brauchte `overhangMm: 230`.
- CC-BY-Pflicht: Die Quelle wird unten rechts in der 3D-Ansicht verlinkt.
- Import: GLB von Sketchfab nach `models-download/` laden (nicht im Git), dann
  `node scripts/import-vehicle-model.mjs <sketchfab-uid> <name> models-download/<datei>.glb`.
  Das Skript reduziert Geometrie (meshopt), komprimiert Texturen (WebP, 1024 px) und gibt den `model`-Eintrag aus.
  Für Modelle mit `paint`-Regeln zusätzlich `--palette false` (und bei Regeln auf Mesh-Namen `--join false --flatten false`) direkt mit `npx @gltf-transform/cli optimize` verwenden, sonst gehen die Namen verloren.
- Sketchfab-Downloads brauchen ein eingeloggtes Konto (auch für Gratis-Modelle) und sind rate-limitiert.

Aktuelle Modelle (alle CC BY 4.0, Sketchfab):

| Fahrzeug | Datei | Modell / Autor | Anpassung |
|---|---|---|---|
| VW Caddy Cargo Maxi | `vw-caddy.glb` (5,7 MB) | 2022 Volkswagen Caddy / tonielpro520 | Lack bronze → weiß, Kennzeichen neutral |
| VW T6.1 | `vw-t61.glb` (1,6 MB) | Volkswagen van T6 / IrisProcess | Lack weiß, Sitze dunkel |
| Ford Transit Custom | `transit-custom.glb` (1,5 MB) | Ford Transit Custom L2H2 2018 / Nieve5677 | `front: -z` |
| Fiat Ducato L2H2 | `ducato.glb` (7,5 MB) | FIAT DUCATO VAN 2023 / DR1KING100K | `fit: box` (H1-Modell → H2), komplette Umfärbung (Modell ohne Farben) |
| Mercedes Sprinter L2H2 | `sprinter.glb` (2,5 MB) | 2019 Mercedes-Benz Sprinter / tonielpro520 | `fit: box`, `overhangMm: 230` (Trittstufe/AHK), Modell mit Fondsitzen (werden ausgeblendet) |
