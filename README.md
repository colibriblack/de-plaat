# De Plaat Website

Website für De Plaat in Esens: Schallplattenladen, Café, Bar und Atelier.

**Die Idee: „Hier dreht sich alles.“** Eine rote Platte begleitet den Gast durch die Startseite. Sie liegt auf dem Plattenspieler, steckt in der Plattenkiste, wird zur Tasse, dreht sich auf Seite B, landet im Weinglas und am Ende auf Bettys Aquarell.

## Aufbau

- `index.html`: Startseite. Alle Texte stehen direkt hier, auch ohne 3D und ohne JavaScript lesbar.
- `css/plaat.css`: Gestaltung. `css/seiten.css`: Unterseiten und „Nicht gefunden“.
- `js/main.js`: startet alles. `js/stage/`: 3D-Bühne. `js/audio/`: Hausmusik, im Browser erzeugt, selbst komponiert. `js/widgets/`: Plattenkiste, Wandvorschau, Mischpult, Presswerk, Bestellzettel.
- `assets/kuchen/`: Oma Lottes Käsekuchen, vorab gerechnet. `js/stage/kuchen.js` stellt ihn neben die Tasse, `tools/kuchen/` ist die Backstube dazu.
- `events.js`: Termine, Archiv, Kalenderdatei, Menü.
- `vendor/three-0.188.0/`: three.js (MIT-Lizenz), liegt bei uns, damit keine Daten an fremde Server gehen.
- `server.go`: kleiner Webserver mit Schutz-Headern, Komprimierung und eigener 404-Seite.

Es gibt keinen Build-Schritt. Eingaben in Bestellzettel, Mischpult und Presswerk bleiben im Browser; verschickt wird erst, wenn der Gast in WhatsApp oder im E-Mail-Programm selbst auf Senden tippt.

## Lokal ansehen

```bash
SITE_ROOT=. SITE_LIVE=1 PORT=8080 go run server.go
```

Dann `http://localhost:8080` öffnen. Zum Prüfen gibt es Zusätze in der Adresse: `?abend` (Abendstimmung nach Sonnenuntergang), `?abend=0` (Tag), `?ohne3d` (Fotos statt 3D-Bühne), `?winter` und `?winter=0` (mit und ohne Eierlikör).

## Prüfen

```bash
go test server.go server_test.go
node tests/events.test.cjs
```

Die Sicherheitsregel (Content-Security-Policy) erlaubt nur eigene Dateien, keine `style`-Attribute und genau ein kleines Inline-Skript. Der Test meldet, wenn eine Seite dagegen verstößt.

## Veröffentlichen

Jeder Push auf `main` oder einen `feature/`-Branch baut ein Container-Image. Welche Version wo läuft, steht im Deployment-Repo. Ein Push allein ändert keine Website.

## Termine pflegen

Die Termine liegen in `data/events.json`. Für einen neuen Termin kann dort ein weiterer Eintrag ergänzt werden. Die Startseite zeigt automatisch nur aktuelle und kommende Termine. Vergangene Termine erscheinen im Archiv unter `/termine/archiv.html`, sobald ihr `endDate` vor dem heutigen Datum liegt. Wenn kein `endDate` gesetzt ist, wird `date` verwendet. Einträge ohne Datum bleiben auf der Startseite sichtbar, zum Beispiel regelmäßige oder noch nicht terminierte Formate. Der Knopf „In den Kalender“ rechnet mit drei Stunden; `"openEnd": true` lässt das Ende offen.

## Aktuelle Inhalte pflegen

Der Bereich „Gerade im Laden“ liegt in `data/current.json`. Dort können drei kurze Hinweise gepflegt werden, zum Beispiel neue Platten, Kuchen/Café-Bar oder Kunst/Kultur im Laden.

## Plattenempfehlungen pflegen

Bettys Tipps liegen in `data/recommendations.json`. Plattenkiste und Mischpult lesen dieselbe Liste.

- `artist`, `title`, `text`: was der Gast liest. `title` darf leer sein.
- `mix`: wann die Platte passt. `wind` 0 bis 12, `stunde` 8 bis 24, `runde` 1 bis 8 Personen.
- `vinyl`: Farbe der Platte.
- `cover`: gezeichnete Hülle, keine Originalcover (Urheberrecht). `form` ist `tasten`, `kreise`, `zacken`, `sterne` oder `frage`, dazu vier Farben.
- `wish: true`: der letzte Eintrag „Deine Platte“, er führt zum Bestellzettel.

## Käsekuchen neu backen

Der Kuchen ist kein Foto und kein gekauftes 3D-Modell, sondern eine Formel: `tools/kuchen/szene.glsl` beschreibt Kuchen (ohne Boden), Sahne, Erdbeeren und Teller. Ein kleiner Path-Tracer rechnet daraus im Browser das Bild samt Tiefe aus. Vorlage waren Bilder aus dem Laden, sie sind nicht enthalten.

```bash
/usr/bin/python3 -I tools/kuchen/server.py /tmp/kuchen 8097
```

Dann `http://localhost:8097` öffnen und in der Browser-Konsole eingeben:

- `probe({ width: 620, passes: 24 })`: schnelle Vorschau
- `lupe(0.5, 0.4, 0.4)`: Ausschnitt groß
- `ofen.backen()`: volle Qualität, dauert auf einem Mac mit M2 einige Minuten

Den Eierlikör rechnet `ofen.einschenken()`: die Schicht auf dem Kuchen (`likoer-*`) und den Eierbecher (`eierbecher*`), einzeln mit `ofen.einschenken({ parts: "becher" })`. Vorschau: `becher()` und `probe({ likoer: true })`.

Danach die Dateien `kuchen-*`, `likoer-*` und `eierbecher*` aus dem Ausgabeordner nach `assets/kuchen/` kopieren. Kamera und Lage des Tellers (`CAMERA` in `ofen.js`) müssen zur Station `kaffee` in `js/stage/stage.js` passen.

## Eierlikör im Winter

Von Dezember bis März steht neben dem Käsekuchen ein Eierbecher mit Eierlikör, zum Drübergießen oder Trinken. Außerhalb dieser Monate verschwinden Text, Knöpfe und Becher von selbst. Die Monate und die kurzen Sprüche stehen in `js/widgets/winter.js`, der Text in `index.html` (`data-winter`), Bewegung und Becher in `js/stage/eierbecher.js`.

## Aquarelle und Fotografien pflegen

Die Wandvorschau „An die Wand damit“ wird aus `data/artworks.json` und `data/photographs.json` befüllt. Neue Bilder gehören in den Ordner `assets`; danach können Titel, Beschreibung, Bildpfad, Alternativtext und Status in der jeweiligen JSON-Datei ergänzt werden.

## Eigene Terminseiten

Der Kaurna-Cronin-Termin hat eine eigene Seite unter `termine/kaurna-cronin-2026.html`. Für größere Veranstaltungen kann später eine weitere HTML-Seite in diesem Ordner angelegt und zusätzlich in `data/events.json` verlinkt werden.

Der Wein-&-Vinyl-Abend hat eine eigene Seite unter `termine/wein-vinyl.html`. Sie ist ein Rückblick und zeigt die Idee „Druck als Eintrittskarte“ mit kleiner Karte.

## Google-Grundlage

Die Seite enthält einfache Suchmaschinen-Daten im HTML, eine `robots.txt` und eine `sitemap.xml`. Wenn später eine eigene Domain verbunden wird, sollten die URLs dort auf die echte Domain angepasst werden.

## Bildquelle

Die verwendeten De-Plaat-Bilder wurden lokal bereitgestellt.
Fotos: © Bettina Hähner und Christian Rothe.

## Interne Notizen

- Mitgliedschaften: Eine mögliche VUT-Mitgliedschaft später erst aufnehmen, wenn sie wirklich besteht. Dann dezent als Haltung zu unabhängiger Musikkultur erwähnen, nicht als große Auszeichnung.
- IHK nicht prominent auf der Website listen. Für die GmbH ist sie formal Pflicht und gehört höchstens in rechtliche/administrative Unterlagen, nicht in den sichtbaren Markenauftritt.
