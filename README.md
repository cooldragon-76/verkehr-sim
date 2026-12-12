# VERKEHR // Schweizer Stadt-, Tram- und Verkehrssimulation

VERKEHR ist eine lokale, vollständig offline-fähige mikroskopische Stadt-, Tram- und Verkehrssimulation für den Browser. Die Anwendung verbindet ein reales Fahrzeugfolgemodell nach dem Intelligent Driver Model (IDM), stauabhängiges A*-Multimodal-Routing auf einem 24×16-Stadtraster (`50 m` pro Kachel), Schweizer Kreisel und koordinierbare Lichtsignalanlagen mit Grüner Welle und ÖV-Priorität sowie Gelenktrams im VBZ-Stil mit Fahrgastwechsel und laufender Verkehrstelemetrie.

Die Oberfläche orientiert sich an Schweizer Verkehrskarten und Leitstellen im Stil von SBB und VBZ: warmer Kartenpapier-Tagmodus als Standard (`#F2F0E9` / `#FAF9F5` / `#FFFFFF`), umschaltbarer Nachtmodus Leitstelle (`#13161A`), ein einzelner gezielter Primärakzent in VBZ-Tram-Blau (`#1A56B0` hell / `#4482E8` dunkel), striktes 4px-Abstandsraster, tabellarische Zahlen (`tabular-nums`) für sämtliche Messwerte und einheitliche 1.5px-SVG-Symbole. Alle Module laufen als reine ES-Module ohne Bundler und ohne externe CDN-Abhängigkeiten.

## Projektstruktur

```text
project-08-verkehr-sim/
├── index.html                    Einstiegspunkt (HTML5, de-CH, Inline-SVG-Favicon)
├── server.py                     Lokaler HTTP-Server (strikt 127.0.0.1, Port 8108, Pfadschutz, /api/health)
├── vercel.json                   Statische Deployment-Konfiguration mit Sicherheits- und Cache-Headern
├── start.bat                     Windows-Startskript (CRLF, Port 8108, öffnet Browser)
├── start.sh                      macOS/Linux-Startskript (LF, Port 8108, öffnet Browser)
├── SPEC.md                       Schnittstellen- und Architekturvertrag
├── src/
│   ├── sim/
│   │   ├── network.js            24×16-Stadtnetz, Brücken, Signale, A*-Routing, Tramkorridore (CityNetwork)
│   │   ├── scenarios.js          Drei Schweizer Verkehrsszenarien (SCENARIOS, applyScenario)
│   │   └── simulation.js         IDM-Fahrphysik, Signale, ÖV-Priorität, VBZ-Trams, Telemetrie (TrafficSimulation)
│   ├── ui/
│   │   ├── icons.js              1.5px-SVG-Icon-Register ohne Emojis
│   │   ├── mapRenderer.js        High-DPI Schweizer Verkehrskarten-Canvas mit Stau-Heatmap (CityMapCanvas)
│   │   ├── telemetryChart.js     High-DPI Verlaufsdiagramm für Stau, ÖV-Anteil und Durchsatz (TrafficChart)
│   │   └── app.js                Leitstellen-Steuerung, Bau-Werkzeuge, Signal-Inspektor, Exporte
│   └── styles/
│       ├── tokens.css            Design-Tokens für Kartenpapier-Tagmodus und Nachtmodus Leitstelle
│       └── app.css               Desktop-Leitstelle (1440×900) und Mobil-Ansicht (390×844)
└── tests/
    └── test_suite.py             Automatisierte Server-, Modulgraph-, Guardrail- und Konfigurations-Tests
```

## IDM-Fahrzeugfolgemodell (`src/sim/simulation.js`)

Die Längsdynamik aller Strassenfahrzeuge wird mikroskopisch über das Intelligent Driver Model (IDM) berechnet. Jedes Fahrzeug führt eigene Zustandsvariablen (Position, Geschwindigkeit, Beschleunigung, Wunschgeschwindigkeit, Wartezeit, Bremsstatus) und passt seine Beschleunigung kontinuierlich an freie Fahrt und vorausfahrende Fahrzeuge an:

```text
a = a_max * (1 - (v / v_0)^4 - (s* / s)^2)
s* = s_0 + v * T + (v * Δv) / (2 * sqrt(a_max * b))
```

Dabei bezeichnen:
- `v`: aktuelle Fahrzeuggeschwindigkeit (`m/s`) und `v_0`: lokale Wunschgeschwindigkeit auf dem Streckenabschnitt.
- `s`: Nettoabstand zum vorausfahrenden Fahrzeug auf derselben Spur oder dem anschliessenden Segment; `Δv`: Geschwindigkeitsdifferenz (`v - v_lead`).
- `s_0`: minimaler Sicherheitsabstand im Stillstand, `T`: gewünschte Zeitlücke, `a_max`: maximale Beschleunigung und `b`: komfortable Verzögerung.

Weitere fahrdynamische Details:
- **Rechtsverkehr und Knotenpunkt-Geometrie**: Fahrzeuge fahren versetzt auf der rechten Fahrspur, runden Abbiegevorgänge an Kreuzungen sauber aus und durchfahren Schweizer Kreisel im Gegenuhrzeigersinn mit Vortrittsprüfung beim Einfahren.
- **Stop-Linien und Bremsanzeige**: Vor roten und gelben Signalphasen bremsen Fahrzeuge gezielt auf die Haltelinie ab; bei starker Verzögerung wird `braking = true` gesetzt und visuell über Bremslichter dargestellt.
- **Vorlauf beim Szenariostart**: `loadScenario()` simuliert vor dem ersten sichtbaren Frame einen Vorlauf von rund 25 Sekunden, damit bereits beim Öffnen fliessender Verkehr, aktive Signalphasen, fahrende Trams und belastbare Telemetriewerte vorliegen.

## A*-Multimodal-Routing und VBZ-Trams (`src/sim/network.js`, `src/sim/simulation.js`)

### Stauabhängige A*-Pfadsuche

`CityNetwork.findPathAStar(start, goal, { mode, avoidCongestion })` berechnet auf dem 4-verbundenen `24×16`-Raster (`50 m` Kantenlänge) kürzeste und stauarme Wege:

- **Individualverkehr (`mode: 'car'`)**: Nutzt befahrbare Kacheln (`road`, `roundabout`, `tram`, `tramstop`). Ist `avoidCongestion` aktiv, fliessen lokale Stauwerte (`tile.congestion`), moderate Abbiegekosten sowie geringe Knotenverzögerungen direkt in die Kantengewichte ein. Strassen- oder Tramkacheln über Wasser (`isWater === true`) bilden automatisch Brücken und stellen beim Löschen das Gewässer wieder her.
- **Tramverkehr (`mode: 'tram'`)**: Beschränkt sich strikt auf Gleis- und Haltestellenkacheln (`tram`, `tramstop`).

### Automatische Tramkorridore und Verkehrsmittelwahl

- **Korridor-Erkennung (`discoverTramCorridors`)**: Sobald zusammenhängende Tramgleise mindestens zwei Haltestellen (`tramstop`) verbinden, erkennt das Netz automatisch einen befahrbaren Linienkorridor und setzt entsprechend dem eingestellten Tram-Takt (`1` bis `4` Fahrzeuge pro Linie) blaue VBZ-Gelenktrams ein.
- **Multimodale Pendlerwahl**: Beim Entstehen eines Pendlerwegs zwischen Wohngebiet (`residential`) und Arbeits- oder Bahnhofszentrum (`work`) prüft die Simulation, ob Start und Ziel im Einzugsgebiet verbundener Tramhaltestellen liegen. Der ÖV-Anteil steigt dynamisch mit dem Tram-Takt sowie mit zunehmender Strassenüberlastung.
- **Fahrgastwechsel und CO₂-Bilanz**: Wartende Fahrgäste sammeln sich sichtbar an den Haltestellen (`waitingPassengers`), steigen beim Halt ins Tram ein und schliessen ihre Reise mit deutlich geringerem CO₂-Ausstoss pro Pendler ab als im Personenwagen.

## Schweizer Kreisel im Vergleich zu Lichtsignalanlagen

### Lichtsignalanlagen, Grüne Welle und ÖV-Priorität

Kreuzungen mit mindestens drei befahrbaren Anschlüssen erhalten automatisch eine konfigurierbare Lichtsignalanlage (`tile.signal`). Im Inspektor lassen sich für jede ausgewählte Ampel vier Betriebsparameter live einstellen:

- **Zykluszeit (`cycleSec`)**: Gesamtdauer eines Signalumlaufs in Sekunden inklusive realistischer Gelb-Übergangsphase.
- **Grünphase N-S (`nsRatio`)**: Anteil der Grünzeit für die Nord-Süd-Achse gegenüber der Ost-West-Achse.
- **Grüne-Welle-Versatz (`offsetSec`)**: Zeitlicher Phasenversatz (`(simTimeSec + offsetSec) % cycleSec`), mit dem aufeinanderfolgende Kreuzungen entlang einer Hauptachse auf eine koordinierte Grüne Welle abgestimmt werden.
- **ÖV-Priorität (`tsp` / `tspGlobal`)**: Nähert sich ein VBZ-Tram einer signalisierten Kreuzung mit aktiver ÖV-Priorität, verlängert oder schaltet die Steuerung bevorzugt Grün in Fahrtrichtung des Trams, um Halteverluste im öffentlichen Verkehr zu minimieren.

### Direkte Umwandlung in einen Schweizer Kreisel

Über `convertToRoundabout(gx, gy)` (im Inspektor per Klick auf **In Kreisel umwandeln**) wird eine signalisierte Kreuzung im laufenden Betrieb in einen einstreifigen Schweizer Kreisverkehr umgebaut. Durch den Wegfall fixer Rotphasen und die kontinuierliche Vortrittsregelung sinken bei ausgewogener Belastung sowohl Standzeiten als auch Rückstaulängen unmittelbar.

## Drei kuratierte Szenarien (`src/sim/scenarios.js`)

| Szenario-ID | Bezeichnung | Verkehrsplanerischer Fokus |
| --- | --- | --- |
| `quai-engpass` | Zürich-Quai Stosszeit | Limmat-Flusslauf mit zwei hochbelasteten signalisierten Brücken zwischen Wohnquartieren im Westen und Zentrum/Bahnhof im Osten sowie einer aktiven VBZ-Tramlinie über die Nordbrücke. |
| `kreisel-benchmark` | Kreisel vs. Ampel | Direktvergleich zweier symmetrischer Korridore mit identischer Nachfrage: obere Achse mit 4-Wege-Lichtsignalanlage, untere Achse mit Schweizer Kreisel für unmittelbaren Durchsatz- und Stauvergleich. |
| `oev-ausbau` | ÖV-Ausbau Stosszeit | Dichtes städtisches Strassenraster mit hohem Pendleraufkommen und anfangs reinem Autoverkehr als Ausgangslage für den eigenen Ausbau von Tramgleisen und Haltestellen. |

### Interaktive Werkzeuge, Telemetrie und Exporte

- **8 Bau-Werkzeuge**: `Inspektor`, `Strasse`, `Kreisel`, `Tramgleis`, `Haltestelle`, `Wohnen`, `Zentrum` und `Löschen` (direkt auf dem Karten-Canvas per Klick oder Ziehen bedienbar).
- **Live-Telemetrie und Verlaufsdiagramm**: Fortlaufende Anzeige von `Durchsatz`, `Ø Reisezeit`, `Stau-Index`, `ÖV-Anteil` und `CO₂ / Pendler` sowie ein mehrliniges Verlaufsdiagramm (`TrafficChart`).
- **Exporte**: Lokaler Download der historischen Messwerte als `CSV` (`exportCSV`) sowie der aktuellen Verkehrskarte als `PNG`.

## Lokaler Start

Voraussetzung ist Python 3 (getestet mit Python 3.15). Der lokale Server bindet ausschliesslich an `127.0.0.1` und niemals an `0.0.0.0`.

### Windows (1-Klick-Start)

`start.bat` per Doppelklick starten oder in PowerShell beziehungsweise der Eingabeaufforderung ausführen:

```powershell
.\start.bat
```

### macOS / Linux

```sh
chmod +x start.sh
./start.sh
```

### Direkter Start über Python

```sh
python server.py --port 8108 --open
```

Optionen von `server.py`:
- `--port <nummer>`: Lokaler TCP-Port (Standard `8108` oder Umgebungsvariable `PORT`).
- `--open`: Öffnet `http://127.0.0.1:<port>/` nach dem Start im Standardbrowser.
- `--quiet`: Unterdrückt einzelne Zugriffszeilen im Protokoll.

Statusprüfung des laufenden Servers:

```sh
curl http://127.0.0.1:8108/api/health
```

Erwartete Antwort:

```json
{"status": "ok", "app": "VERKEHR Sim", "version": "1.0.0"}
```

## Automatisierte Tests

Die Test-Suite nutzt ausschliesslich die Python-Standardbibliothek:

```sh
python -m unittest discover -s tests -v
```

Geprüft werden:
- **Server-Sicherheit und HTTP-Vertrag**: Strikte Loopback-Bindung an `127.0.0.1`, `/api/health`, Sicherheits-Header (`X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, `Cache-Control`), explizite UTF-8-MIME-Typen für HTML, JS, CSS, SVG, JSON, PNG und CSV, `404` für fehlende Dateien sowie `403` für Pfad-Traversal, mehrfach kodiertes Traversal, Backslashes, Null-Bytes, versteckte Dateien (`.git`, `.claude`, `.gitignore`), `server.py`, `tests/` und Verzeichnisauflistungen.
- **ES-Modul-Importgraph und SPEC-Vertrag**: Prüfung aller lokalen Asset-Referenzen in `index.html`, vollständige Analyse aller relativen `import`- und `export`-Anweisungen über alle `src/**/*.js`-Dateien sowie Abgleich gegen sämtliche `SPEC.md`-Exporte (`CityNetwork`, `SCENARIOS`, `applyScenario`, `TrafficSimulation`, `CityMapCanvas`, `TrafficChart`).
- **Guardrails**: Kein Eszett im gesamten Projekt, kein `eval(` oder `new Function(`, keine externen CDN-URLs, keine Neon- oder AI-Slop-Marker, keine Ausrufezeichen in `README.md` sowie verpflichtende `requestAnimationFrame`-Entkopplung in jedem `ResizeObserver` unter `src/`.
- **Konfiguration**: Gültige `vercel.json`, CRLF-Zeilenenden für `start.bat`, LF-Zeilenenden für `start.sh` sowie vollständige `.gitignore`.

## Deployment

### Vercel

Das Projekt ist über `vercel.json` als statische Anwendung mit Sicherheits- und Cache-Headern vorkonfiguriert:

```sh
npx vercel
```

Für ein Produktions-Deployment:

```sh
npx vercel --prod
```

### GitHub und GitHub Pages

Repository initialisieren und auf GitHub übertragen:

```sh
git init
git add .
git commit -m "VERKEHR Sim Erstveröffentlichung"
git branch -M main
git remote add origin https://github.com/<organisation>/<repository>.git
git push -u origin main
```

Für GitHub Pages unter *Settings -> Pages* als Quelle `Deploy from a branch`, Branch `main` und Ordner `/ (root)` wählen. Da VERKEHR ausschliesslich relative ES-Modulpfade verwendet, läuft die Anwendung direkt auf statischem Hosting ohne Build-Schritt.
