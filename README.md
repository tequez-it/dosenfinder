# Dosenfinder

Web-App (PWA) fürs iPhone, um Geocaches aus GPX-Dateien und Pocket Queries offline zu finden.
Bedienung und Look angelehnt an c:geo. Alle Daten bleiben auf dem Gerät – es gibt keinen Server und keinen Login.

**Stand 0.8.1:** Import (GPX / Pocket-Query-ZIP inkl. Wegpunkte), Cache-Liste nach Entfernung, Filter (Typ, D/T, gefunden),
Cache-Details mit Reitern wie c:geo (Details, Beschreibung, Logbuch, Wegpunkte), Suche und Sortierung in der Liste, Navigation mit Kompass zu Cache oder Wegpunkt,
Karte mit Cache-Symbolen, Ziel-Linie und Wegpunkten (OpenStreetMap, nur online), Field Notes (offline loggen, Export als geocache_visits.txt),
persönliche Notiz, korrigierte Koordinaten, eigene Wegpunkte (auch per Projektion), Datensicherung als Datei, deutsche Attribut-Namen,
eigene Listen (Import direkt in Liste, Sammelaktionen), Caches von Hand als gefunden markieren,
Rätsel-Werkzeuge wie c:geo: Variablen, berechnete Koordinaten mit Formeln (Quersumme, BWW, ROT, römisch, Handy-Tastatur …),
Koordinaten aus der Beschreibung übernehmen, Lösungsprüfer-Links, „Gehe zu“, GPX-Export.

## Nutzung auf dem iPhone

1. Die App-Adresse in **Safari** öffnen.
2. Teilen-Symbol → **„Zum Home-Bildschirm“**. Nur so bleiben die Daten zuverlässig gespeichert.
3. In der App **Importieren** → Pocket-Query-ZIP oder GPX-Datei auswählen.

## Entwicklung

```bash
npm install
npm run dev      # lokaler Testserver
npm test         # Unit-Tests
npm run build    # Produktions-Build nach dist/
```

Technik: Vite, Preact, TypeScript, IndexedDB (`idb`), ZIP-Entpacken mit `fflate`, Karte mit `maplibre-gl` und OpenStreetMap-Kacheln, PWA über `vite-plugin-pwa`.

```
src/
  gpx/        GPX-Parser, Datei-Import (GPX + ZIP), Zusammenführen der Logs und GPX-Export
  screens/    Startseite, Liste, Listen, Karte, Import, Details, Navigation, Field Notes
  map/        Karten-Symbole und Kartenstil
  components/ Kopfleiste, Typ-Symbole, Filter
  db.ts       lokale Datenbank (IndexedDB)
  geo.ts      Entfernung, Richtung, Formatierung
  filters.ts  Filterlogik
  format.ts   Koordinaten, ROT13, Datum
  compass.ts  Winkelrechnung für den Pfeil
  sanitize.ts Bereinigung fremder HTML-Beschreibungen (DOMPurify)
  routes.ts   Hash-Routing
  sort.ts     Suche und Sortierung der Liste
  attributes.ts Deutsche Attribut-Namen
  share.ts    Datei teilen (iOS) oder herunterladen
  formula/    Formel-Rechner und berechnete Koordinaten (nach c:geo)
  tools.ts    Koordinaten in Beschreibungen finden, Lösungsprüfer erkennen
  fieldnotes.ts Field Notes: Logtypen und Dateiformat für geocaching.com
  logDraft.ts Nicht gespeicherte Log-Entwürfe
  waypoints.ts Listing-Wegpunkte, eingetragene Koordinaten und eigene Wegpunkte zusammenführen
  update.ts   Neue App-Version erst auf der Startseite laden
testdata/     selbst erstellte, erfundene Testdaten
```

## Veröffentlichen

Jeder Merge auf `main` startet den Workflow `.github/workflows/pages.yml`: Tests, Build, Veröffentlichung auf GitHub Pages.
Einmalig nötig: Repo → Settings → Pages → Source: **GitHub Actions**.

## Regeln (öffentliches Repo)

- Keine Secrets, API-Keys oder Passwörter – auch nicht kurzzeitig (die Git-Historie behält alles).
- Keine echten GPX-/Pocket-Query-Dateien. Nur selbst erstellte Testdaten in `testdata/`.
- Keine Server-Details (Hostnamen, Pfade, Ports).
- Keine Logos oder Namen von geocaching.com oder c:geo.
