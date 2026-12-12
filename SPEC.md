# VERKEHR // Schweizer Stadt-, Tram- & Verkehrssimulation — Architecture Contract (`SPEC.md`)

Zero-dependency modern ES Modules (HTML5 + CSS3 + Microscopic IDM Car-Following + A* Multi-Modal Routing + Swiss Roundabouts, Traffic Signals & VBZ-Style Trams). 100 % offline-fähig, keine externen CDNs.

## 1. Sprach- und Designregeln (strikt für alle Dateien)
- **Schweizer Hochdeutsch**: Immer `ss` statt Eszett (`gross`, `heisst`, `schliessen`, `ausserhalb`, `regelmässig`, `Masse`, `weiss`). Zero `ß` in allen Dateien.
- **Keine Ausrufezeichen (`!`) in UI-Texten**, keine Emojis, keine Begrüssungsfloskeln.
- **Anti-AI-Slop (SBB / VBZ Schweizer Verkehrskarte & Leitstelle)**:
  - Tagmodus Standard (`[data-theme="light"]`): Warmes Schweizer Kartenpapier (`#F2F0E9`, Panels `#FAF9F5`, Karten `#FFFFFF`), Nachtmodus Leitstelle (`#13161A`).
  - Ein gezielter Primär-Akzent: **VBZ-Tram-Blau (`#1A56B0` Tag / `#4482E8` Nacht)**. Semantische Signalfarben nur gezielt für Ampelphasen und Stau-Heatmap.
  - WCAG AA Kontrast >= 4.5:1 auf allen Textrollen (`--text-muted`: `#55544E` Tag / `#989DA6` Nacht).
  - Keine lila/cyan Farbverläufe, keine Neon-Glows, keine `side-tab` Seitenbalken auf abgerundeten Boxen, striktes 4px Raster, `tabular-nums` für alle Messwerte.
  - Alle `ResizeObserver`-Callbacks strikt über `requestAnimationFrame` mit `isDisposed`-Guard!

## 2. Simulations-Schnittstellen (`src/sim/`)

### `src/sim/network.js`
Grid: `GRID_W = 24`, `GRID_H = 16`, `TILE_METERS = 50`.
Tile types: `'empty' | 'water' | 'road' | 'roundabout' | 'tram' | 'tramstop' | 'residential' | 'work'`.
(Road tiles placed on `'water'` become bridges: `tile.bridge = true` while preserving underlying river visually!)

```js
export const GRID_W = 24;
export const GRID_H = 16;
export const TILE_METERS = 50;
export const TILE_TYPES; // metadata map

export class CityNetwork {
  constructor(width = GRID_W, height = GRID_H);
  reset();
  getTile(gx, gy);              // { gx, gy, type, isWater, label?, signal?: { enabled, cycleSec, nsRatio, offsetSec, tsp }, congestion: 0..1, waitingPassengers: number }
  setTile(gx, gy, type);        // updates tile cleanly (preserves isWater so roads over water become bridges!), recomputes intersections & tram lines
  isDrivable(gx, gy);           // true for road, roundabout, tram, tramstop
  isTramTrack(gx, gy);          // true for tram, tramstop
  getNeighbors(gx, gy, predicate);
  getIntersections();           // Array<tile> with >= 3 drivable neighbors (and type !== 'roundabout')
  updateSignal(gx, gy, patch);  // updates { enabled, cycleSec, nsRatio, offsetSec, tsp }
  convertToRoundabout(gx, gy);  // converts intersection tile to 'roundabout'
  findPathAStar(start, goal, { mode: 'car' | 'tram', avoidCongestion?: boolean }); // returns Array<{ gx, gy }> | null
  discoverTramCorridors();      // traces connected tram paths with >= 2 stops for automatic tram spawning
  getSummary();                 // { roads, roundabouts, signals, tramTiles, tramStops, residential, work }
}
```

### `src/sim/scenarios.js`
```js
export const SCENARIOS;
// 3 curated Swiss traffic engineering scenarios:
// 1. 'quai-engpass'      — Zürich-Quai Stosszeit (Limmat river with 2 congested signalized bridges, residential west, center/station east, partial tram stub ready to extend!)
// 2. 'kreisel-benchmark' — Kreisel vs. Ampel (twin symmetric parallel corridors with identical demand: upper has 4-way signal, lower has Swiss roundabout!)
// 3. 'oev-ausbau'        — ÖV-Ausbau Stosszeit (busy car-only city grid with high demand, ready for tram corridors & stops!)
export function applyScenario(network, scenarioId); // returns { id, name, subtitle, demandRate, tramCount, focusTile }
```

### `src/sim/simulation.js`
```js
export class TrafficSimulation {
  constructor(network);
  loadScenario(scenarioId);
  reset();
  setParams(patch);             // { demandScale: 0.4..2.2, speedScale: 0.5..4.0, tspGlobal: boolean, tramFrequency: 1..4 }
  getParams();
  step(dtSec);                  // advances signals, IDM vehicles, trams, commuter spawning/modal choice, congestion decay & rolling telemetry
  getAgents();                  // { cars: Array<...>, trams: Array<...> }
  getSignalState(tile);         // returns { ns: 'green'|'amber'|'red', ew: 'green'|'amber'|'red', remainingSec }
  getTelemetry();               // { simTimeSec, activeCars, activeTrams, waitingPassengers, throughputPerMin, avgTravelSec, congestionPct, modalSplitTransitPct, co2PerCommuterG, completedTrips, history: { congestion: number[], throughput: number[], transitPct: number[] } }
  pickEntityAtGrid(gx, gy);     // selects intersection signal, tramstop, or nearest vehicle for live inspector
  exportCSV();                  // returns clean CSV string of telemetry history
}
```
Physics requirements:
- Genuine **Intelligent Driver Model (IDM)** car-following: vehicles check distance `s` & relative velocity `Δv` to leading vehicle on same lane/next tile, smoothly accelerate (`a_max`), brake gently (`b`), maintain safe time headway (`T`), stop cleanly behind red signal stop-lines, yield cleanly entering roundabouts, and set `braking: true` when decelerating!
- Genuine **Multi-Modal Commuter Choice**: when spawning a commuter from residential to work, checks whether both origin & destination are within 3 tiles of connected `'tramstop'` nodes; if so, assigns realistic transit mode share (increasing with tram frequency & road congestion!) -> waiting passengers appear at origin stop, board arriving blue VBZ tram, and complete trip cleanly with low CO₂ (`18 g` vs `145 g` car)!
- Pre-warm `25 seconds` of simulated ticks inside `loadScenario()` so the VERY FIRST rendered frame already displays lively flowing cars, active red/green signals, blue trams, and live non-zero telemetry!

## 3. UI & Cartographic Map (`src/ui/`)
- `src/ui/icons.js`: 1.5px stroke SVG urban/transit icons (`icon(name, size, className)`).
- `src/ui/mapRenderer.js`: `export class CityMapCanvas { constructor(canvas, { onHoverTile, onClickTile, onDragTile }); setSimulation(sim, network); setOptions({ theme, showHeatmap, showRoutes, selectedTile, activeTool }); resize(); render(); destroy(); }`
  * High-DPI Swiss cartographic canvas: subtle river with bridges, residential & work building blocks with clean geometric roofs, crisp 2-lane roads with dashed centerlines, roundabout stone center islands, distinct Tram rail ties + VBZ cobalt articulated trams with passenger count badge, crisp red/amber/green signal indicators at intersections, cars with directional headlights/brake indicators, translucent congestion heatmap overlay (`showHeatmap`), hover tool footprint preview, and RAF-guarded `ResizeObserver`!
- `src/ui/telemetryChart.js`: `export class TrafficChart { constructor(canvas); setData(history); setTheme(theme); resize(); destroy(); }` — High-DPI multi-series chart (`Stau-Index %`, `ÖV-Anteil %`, `Durchsatz`) with RAF-guarded `ResizeObserver`!
- `src/ui/app.js`: Full Urban Control Center UI:
  * Top Bar (`48px`): `VERKEHR` brand, 3 Scenario selector, Transport (`Start`/`Pause`, Speed `1× / 2× / 4×`, `Reset`), Overlay toggles (`Stau-Karte`, `Routen`), Theme toggle, Mobile Inspector toggle.
  * Top/Bottom KPI Strip (5 quiet `tabular-nums` figures): `Durchsatz`, `Ø Reisezeit`, `Stau-Index`, `ÖV-Anteil`, `CO₂ / Pendler`.
  * Left/Bottom Build Toolbar (or integrated cleanly in Inspector): `Inspektor`, `Strasse`, `Kreisel`, `Tramgleis`, `Haltestelle`, `Wohnen`, `Zentrum`, `Löschen`.
  * Collapsible Right Inspector (`304px` desktop, slide-over sheet closed by default on mobile `<= 900px`):
    - **Bau-Werkzeuge** (8 tactile tool buttons with clear 1-line tooltip)
    - **Ausgewähltes Element** (contextual! Click any Ampel -> live `Zykluszeit`, `Grünphase N-S %`, `Grüne-Welle-Versatz`, `ÖV-Priorität` toggle, `In Kreisel umwandeln` button; Click Tramstop -> waiting passengers & corridor status; Click empty/road -> local speed & congestion)
    - **Verkehrsaufkommen & Takt**: Demand slider (`40%..220%`), Tram-Takt (`1–4` Trams/Linie), Globale ÖV-Priorität toggle
    - **Live-Verlauf (`TrafficChart`)** + `Messdaten (.CSV)` + `Karte (.PNG)` Export!
  * Mobile (`<= 768px`, `390×844`): ZERO horizontal overflow! Compact header, full-bleed interactive map canvas (touch tap to build/inspect!), compact 3-metric bottom bar, slide-over Steuerung sheet closed by default!
