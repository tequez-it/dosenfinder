# Dosenfinder

Web-App (PWA) fürs iPhone, um Geocaches aus GPX-Dateien und Pocket Queries offline zu finden.
Bedienung und Look angelehnt an c:geo. Alle Daten bleiben auf dem Gerät – es gibt keinen Server und keinen Login.

**Stand 0.12.0:**

- **Bedienung wie c:geo:** feste Leiste unten (Start, Gespeichert, Karte, Suche, In der Nähe), Aktionen in Kopfleiste und ⋮-Menü
- **Listen:** Kompassnadel je Cache, Farbstreifen für den Fundstatus, eigene Listen, Auswahlmodus, Sortierung
- **Filter:** Typ, D/T, Größe, Status, Entfernung, Attribute, Besitzer, Notiz, Listen; Filter unter eigenem Namen speichern
- **Details:** Reiter Details, Beschreibung, Logbuch, Wegpunkte, Bilder (auch offline), Variablen; Sterne für D/T, Attribute als Symbole
- **Kompass:** drehende Rose, Hinweis, Zielauswahl, wahlweise nur GPS
- **Karte:** OpenStreetMap oder eigene Wanderkarte (Vektordaten von OpenFreeMap), Offline-Karten für ausgewählte Regionen, Cache-Fenster, Wegpunkte, Linie zum Ziel, Blickrichtung, Kartendrehung, Ausschnitt als Liste
- **Loggen:** offline, Vorlagen und Signatur mit Platzhaltern, Export als geocache_visits.txt
- **Rätsel:** Variablen, berechnete Koordinaten mit Formeln (frei oder Stelle für Stelle, auch Bereiche wie `[:0-9]`), Formeln aus dem Listing übernehmen, Peilung und Verschiebung, mögliche Punkte auf der Karte, Lösungsprüfer
- **Entschlüsselung:** Caesar/ROT, Vigenère, Atbash, Morse, Braille, Binär/Hex, Buchstaben ↔ Zahlen, Handytasten, Polybios, Schnittpunkt zweier Peilungen, versteckte Koordinaten in Fotos
- **Wegpunkte:** Typen, „besucht“, duplizieren; Koordinaten eintippen (viele Schreibweisen, auch UTM), einfügen, auf der Karte wählen oder per GPS mitteln
- **Daten:** Import von GPX und Pocket-Query-ZIP, GPX-Export, Datensicherung als Datei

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

Technik: Vite, Preact, TypeScript, IndexedDB (`idb`), ZIP-Entpacken mit `fflate`, Karte mit `maplibre-gl` mit Kacheln von OpenStreetMap und OpenFreeMap, PWA über `vite-plugin-pwa`.

```
src/
  gpx/        GPX-Parser, Datei-Import (GPX + ZIP), Zusammenführen der Logs und GPX-Export
  screens/    Startseite, Liste, Listen, Karte, Import, Details, Navigation, Field Notes
  map/        Kartenstil, Karten-Symbole, Offline-Karten (Regionen, Download, Speicher)
  components/ Kopfleiste, Leiste unten, Menüs, Dialoge, Listenzeilen, Filter
  icons/      selbst gezeichnete Symbole (Typen, Attribute, Bedienung)
  marks.ts    Fund-Markierung (Farben und Statustext)
  db.ts       lokale Datenbank (IndexedDB)
  geo.ts      Entfernung, Richtung, Projektion, Schnittpunkt
  utm.ts      UTM-Koordinaten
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
  logTemplates.ts Log-Vorlagen, Signatur und Platzhalter
  ciphers.ts  Entschlüsselung
  exif.ts     versteckte Angaben in Fotos
  images.ts   Bilder aus Beschreibungen finden und offline speichern
  waypoints.ts Listing-Wegpunkte, eingetragene Koordinaten und eigene Wegpunkte zusammenführen
  update.ts   Neue App-Version erst auf der Startseite laden
testdata/     selbst erstellte, erfundene Testdaten
```

## Veröffentlichen

Jeder Merge auf `main` startet den Workflow `.github/workflows/pages.yml`: Tests, Build, Veröffentlichung auf GitHub Pages.
Einmalig nötig: Repo → Settings → Pages → Source: **GitHub Actions**.

## Kartenquellen und ihre Bedingungen (geprüft 12/2026)

- **tile.openstreetmap.org:** nur zum Anschauen. Vorab-Downloads und Offline-Karten sind dort verboten.
- **OpenFreeMap:** Offline-Downloads erlaubt, wenn jeder höchstens 3.000 Kacheln und 50 MB umfasst, höchstens vier Anfragen gleichzeitig stellt und vom Nutzer gestartet wird. Die Grenzen stehen in `src/map/region.ts` und dürfen nicht erhöht werden.
- Namensnennung auf der Karte muss bleiben: OpenFreeMap © OpenMapTiles Data from OpenStreetMap.

## Regeln (öffentliches Repo)

- Keine Secrets, API-Keys oder Passwörter – auch nicht kurzzeitig (die Git-Historie behält alles).
- Keine echten GPX-/Pocket-Query-Dateien. Nur selbst erstellte Testdaten in `testdata/`.
- Keine Server-Details (Hostnamen, Pfade, Ports).
- Keine Logos oder Namen von geocaching.com oder c:geo.
