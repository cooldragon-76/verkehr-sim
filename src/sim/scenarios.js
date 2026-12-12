/**
 * VERKEHR // Drei kuratierte Schweizer Verkehrsplanungs-Szenarien.
 * Reines ES-Modul ohne externe Abhaengigkeiten.
 */

const SCENARIO_DEFS = [
  Object.freeze({
    id: 'quai-engpass',
    name: 'Zürich-Quai Stosszeit',
    subtitle: 'Limmat-Quai mit zwei Brücken, sechs Lichtsignalen und VBZ-Tramlinie nach Wiedikon',
    demandRate: 1.15,
    tramCount: 2,
    focusTile: Object.freeze({ gx: 14, gy: 11 }),
  }),
  Object.freeze({
    id: 'kreisel-benchmark',
    name: 'Kreisel vs. Ampel',
    subtitle: 'Symmetrischer Vergleich: Lichtsignal oben gegen Schweizer Kreisel unten bei gleicher Last',
    demandRate: 1.25,
    tramCount: 0,
    focusTile: Object.freeze({ gx: 12, gy: 3 }),
  }),
  Object.freeze({
    id: 'oev-ausbau',
    name: 'ÖV-Ausbau Stosszeit',
    subtitle: 'Dichtes 4×3 Stadtraster ohne Tram: Tramgleis und Haltestellen senken Stau und CO₂',
    demandRate: 1.5,
    tramCount: 0,
    focusTile: Object.freeze({ gx: 11, gy: 6 }),
  }),
];

export const SCENARIOS = Object.freeze(SCENARIO_DEFS);

function paintHLine(network, gy, gxStart, gxEnd, type) {
  const step = gxStart <= gxEnd ? 1 : -1;
  for (let gx = gxStart; step > 0 ? gx <= gxEnd : gx >= gxEnd; gx += step) {
    network.setTile(gx, gy, type);
  }
}

function paintVLine(network, gx, gyStart, gyEnd, type) {
  const step = gyStart <= gyEnd ? 1 : -1;
  for (let gy = gyStart; step > 0 ? gy <= gyEnd : gy >= gyEnd; gy += step) {
    network.setTile(gx, gy, type);
  }
}

function paintBlockPerimeter(network, x0, y0, size, type) {
  for (let dy = 0; dy < size; dy += 1) {
    for (let dx = 0; dx < size; dx += 1) {
      const isInterior = dx > 0 && dx < size - 1 && dy > 0 && dy < size - 1;
      if (!isInterior) {
        network.setTile(x0 + dx, y0 + dy, type);
      }
    }
  }
}

/**
 * Szenario 1: Zuerich-Quai Stosszeit
 * Limmat (Spalten 10..12), 2 Bruecken (gy = 4 und gy = 11),
 * 6 lichtsignalgesteuerte Kreuzungen, Wohnquartiere im Westen (Wiedikon, Enge),
 * Zentrum/Bahnhof im Osten (Bahnhofquai, Bellevue), plus funktionierende
 * VBZ-Tramlinie ueber die Nordbruecke mit 4 Haltestellen.
 */
function buildQuaiEngpass(network) {
  // 1. Limmat-Flusslauf in Spalten 10..12 mit sanfter Flussbiegung bei gy = 6
  for (let gy = 0; gy <= 5; gy += 1) {
    network.setTile(11, gy, 'water');
    network.setTile(12, gy, 'water');
  }
  network.setTile(10, 6, 'water');
  network.setTile(11, 6, 'water');
  network.setTile(12, 6, 'water');
  for (let gy = 7; gy <= 15; gy += 1) {
    network.setTile(10, gy, 'water');
    network.setTile(11, gy, 'water');
  }

  // 2. Nord-Sued-Achsen und Ost-Schleife (genau 6 signalisierte Kreuzungen)
  paintVLine(network, 4, 1, 14, 'road');   // Wiedikon-Achse
  paintVLine(network, 8, 1, 14, 'road');   // Enge-Quai West
  paintVLine(network, 14, 1, 14, 'road');  // Limmatquai Ost
  paintVLine(network, 20, 4, 11, 'road');  // Bahnhof-Bellevue-Verbindung (Ecken Grad 2)

  // 3. Zwei Hauptbruecken-Korridore ueber die Limmat (gy = 4 und gy = 11)
  paintHLine(network, 4, 1, 20, 'road');
  paintHLine(network, 11, 1, 20, 'road');

  // 4. VBZ-Tramlinie ueber die Nordbruecke (gy = 4, gx = 2..20) mit 4 Haltestellen
  paintHLine(network, 4, 2, 20, 'tram');
  network.setTile(2, 4, 'tramstop', { label: 'Wiedikon' });
  network.setTile(6, 4, 'tramstop', { label: 'Enge' });
  network.setTile(16, 4, 'tramstop', { label: 'Quai' });
  network.setTile(20, 4, 'tramstop', { label: 'Bahnhof' });

  // 5. Wohnquartiere am Westufer (Wiedikon, Enge) — jedes Feld strassenbuendig
  const westCols = [3, 5, 7];
  const vertRows = [1, 2, 3, 5, 6, 7, 8, 9, 10, 12, 13, 14];
  for (let c = 0; c < westCols.length; c += 1) {
    for (let r = 0; r < vertRows.length; r += 1) {
      network.setTile(westCols[c], vertRows[r], 'residential');
    }
  }
  const westFrontageRows = [3, 5, 10, 12];
  for (let r = 0; r < westFrontageRows.length; r += 1) {
    const gy = westFrontageRows[r];
    network.setTile(1, gy, 'residential');
    network.setTile(2, gy, 'residential');
    network.setTile(6, gy, 'residential');
  }
  network.setLabel(2, 12, 'Wiedikon');
  network.setLabel(6, 12, 'Enge');

  // 6. Arbeits- und Bahnhofsquartiere am Ostufer (Bahnhofquai, Bellevue)
  const eastCols = [13, 15];
  for (let c = 0; c < eastCols.length; c += 1) {
    for (let r = 0; r < vertRows.length; r += 1) {
      network.setTile(eastCols[c], vertRows[r], 'work');
    }
  }
  paintHLine(network, 3, 16, 20, 'work');
  paintHLine(network, 5, 16, 19, 'work');
  paintVLine(network, 19, 6, 10, 'work');
  paintVLine(network, 21, 4, 10, 'work');
  paintHLine(network, 10, 16, 18, 'work');
  paintHLine(network, 12, 16, 20, 'work');
  network.setLabel(17, 3, 'Bahnhofquai');
  network.setLabel(17, 12, 'Bellevue');

  // 7. Realistische Lichtsignal-Phasen (Gruene Welle Nord mit OeV-Prioritaet, Engpass Sued)
  network.updateSignal(4, 4, { enabled: true, cycleSec: 22, nsRatio: 0.45, offsetSec: 0, tsp: true });
  network.updateSignal(8, 4, { enabled: true, cycleSec: 22, nsRatio: 0.45, offsetSec: 4, tsp: true });
  network.updateSignal(14, 4, { enabled: true, cycleSec: 22, nsRatio: 0.45, offsetSec: 8, tsp: true });
  network.updateSignal(4, 11, { enabled: true, cycleSec: 24, nsRatio: 0.5, offsetSec: 0, tsp: false });
  network.updateSignal(8, 11, { enabled: true, cycleSec: 26, nsRatio: 0.55, offsetSec: 6, tsp: false });
  network.updateSignal(14, 11, { enabled: true, cycleSec: 26, nsRatio: 0.55, offsetSec: 12, tsp: false });
}

/**
 * Szenario 2: Kreisel vs. Ampel
 * Zwei exakt symmetrische 4-Arm-Korridore:
 * Obere Haelfte (gy = 1..6) mit Lichtsignal bei (12, 3),
 * untere Haelfte (gy = 9..14) mit Schweizer Kreisel bei (12, 11).
 */
function buildKreiselCorridor(network, yOffset, useRoundabout, westLabel, eastLabel) {
  const cy = 3 + yOffset;
  paintHLine(network, cy, 2, 21, 'road');
  paintVLine(network, 12, 1 + yOffset, 6 + yOffset, 'road');

  if (useRoundabout) {
    network.convertToRoundabout(12, cy);
  } else {
    network.updateSignal(12, cy, {
      enabled: true,
      cycleSec: 22,
      nsRatio: 0.45,
      offsetSec: 0,
      tsp: false,
    });
  }

  // West- und Nordarm: Wohnquartiere (12 + 4 = 16 Felder)
  paintHLine(network, cy - 1, 2, 7, 'residential');
  paintHLine(network, cy + 1, 2, 7, 'residential');
  network.setTile(11, 1 + yOffset, 'residential');
  network.setTile(13, 1 + yOffset, 'residential');
  network.setTile(11, 2 + yOffset, 'residential');
  network.setTile(13, 2 + yOffset, 'residential');

  // Ost- und Suedarm: Arbeitsquartiere (12 + 4 = 16 Felder)
  paintHLine(network, cy - 1, 16, 21, 'work');
  paintHLine(network, cy + 1, 16, 21, 'work');
  network.setTile(11, 5 + yOffset, 'work');
  network.setTile(13, 5 + yOffset, 'work');
  network.setTile(11, 6 + yOffset, 'work');
  network.setTile(13, 6 + yOffset, 'work');

  network.setLabel(4, cy - 1, westLabel);
  network.setLabel(18, cy - 1, eastLabel);
}

function buildKreiselBenchmark(network) {
  buildKreiselCorridor(network, 0, false, 'Nord-Korridor', 'Ampel-Sektor');
  buildKreiselCorridor(network, 8, true, 'Süd-Korridor', 'Kreisel-Sektor');
}

/**
 * Szenario 3: OeV-Ausbau Stosszeit
 * Dichtes 4x3 Schweizer Blockrand-Raster ohne Tramgleise bei hoher Pendlerlast.
 */
function buildOevAusbau(network) {
  const vCols = [3, 7, 11, 15, 19];
  const hRows = [2, 6, 10, 14];

  for (let i = 0; i < vCols.length; i += 1) {
    paintVLine(network, vCols[i], 2, 14, 'road');
  }
  for (let i = 0; i < hRows.length; i += 1) {
    paintHLine(network, hRows[i], 3, 19, 'road');
  }

  // 4x3 Blockrand-Bloecke (je 3x3 mit offenem Innenhof): West Wohnen, Ost Zentrum
  const blockCols = [4, 8, 12, 16];
  const blockRows = [3, 7, 11];
  for (let bc = 0; bc < blockCols.length; bc += 1) {
    const type = bc < 2 ? 'residential' : 'work';
    for (let br = 0; br < blockRows.length; br += 1) {
      paintBlockPerimeter(network, blockCols[bc], blockRows[br], 3, type);
    }
  }

  // Aeussere Randbebauung westlich (gx = 2) und oestlich (gx = 20)
  for (let br = 0; br < blockRows.length; br += 1) {
    const y0 = blockRows[br];
    for (let dy = 0; dy < 3; dy += 1) {
      network.setTile(2, y0 + dy, 'residential');
      network.setTile(20, y0 + dy, 'work');
    }
  }

  network.setLabel(5, 3, 'Weststadt');
  network.setLabel(9, 11, 'Langstrasse');
  network.setLabel(13, 3, 'Innenstadt');
  network.setLabel(17, 11, 'Hauptbahnhof');

  // Gestaffelte Lichtsignale entlang der Ost-West-Achsen
  const intersections = network.getIntersections();
  for (let i = 0; i < intersections.length; i += 1) {
    const tile = intersections[i];
    const colIndex = Math.max(0, Math.round((tile.gx - 3) / 4));
    const rowIndex = Math.max(0, Math.round((tile.gy - 2) / 4));
    network.updateSignal(tile.gx, tile.gy, {
      enabled: true,
      cycleSec: 24,
      nsRatio: 0.48,
      offsetSec: (colIndex * 4 + rowIndex * 2) % 24,
      tsp: false,
    });
  }
}

export function applyScenario(network, scenarioId = 'quai-engpass') {
  const def =
    SCENARIO_DEFS.find((item) => item.id === scenarioId) || SCENARIO_DEFS[0];

  network.reset();

  if (def.id === 'kreisel-benchmark') {
    buildKreiselBenchmark(network);
  } else if (def.id === 'oev-ausbau') {
    buildOevAusbau(network);
  } else {
    buildQuaiEngpass(network);
  }

  network.discoverTramCorridors();

  return {
    id: def.id,
    name: def.name,
    subtitle: def.subtitle,
    demandRate: def.demandRate,
    tramCount: def.tramCount,
    focusTile: { gx: def.focusTile.gx, gy: def.focusTile.gy },
  };
}
