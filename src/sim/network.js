/**
 * VERKEHR // Urbanes Strassen- und Tramnetz, A*-Routing und Linien-Erkennung.
 * Reines ES-Modul ohne externe Abhaengigkeiten.
 */

export const GRID_W = 24;
export const GRID_H = 16;
export const TILE_METERS = 50;

export const TILE_TYPES = Object.freeze({
  empty: Object.freeze({
    id: 'empty',
    label: 'Freifläche',
    shortLabel: 'Leer',
    drivable: false,
    tramTrack: false,
    speedLimitKmh: 0,
    description: 'Unbebaute Stadtfläche oder begrünter Innenhof',
  }),
  water: Object.freeze({
    id: 'water',
    label: 'Gewässer',
    shortLabel: 'Fluss',
    drivable: false,
    tramTrack: false,
    speedLimitKmh: 0,
    description: 'Flusslauf, mit Strasse oder Tram überbrückbar',
  }),
  road: Object.freeze({
    id: 'road',
    label: 'Strasse',
    shortLabel: 'Strasse',
    drivable: true,
    tramTrack: false,
    speedLimitKmh: 50,
    description: 'Zweispurige Stadtstrasse (50 km/h), über Wasser als Brücke',
  }),
  roundabout: Object.freeze({
    id: 'roundabout',
    label: 'Kreisel',
    shortLabel: 'Kreisel',
    drivable: true,
    tramTrack: false,
    speedLimitKmh: 30,
    description: 'Schweizer Kreisverkehr ohne Lichtsignal mit Vortritt im Kreisel',
  }),
  tram: Object.freeze({
    id: 'tram',
    label: 'Tramgleis',
    shortLabel: 'Tramgleis',
    drivable: true,
    tramTrack: true,
    speedLimitKmh: 45,
    description: 'Kombinierte Fahrbahn mit VBZ-Tramgleis für Tram und MIV',
  }),
  tramstop: Object.freeze({
    id: 'tramstop',
    label: 'Haltestelle',
    shortLabel: 'Haltestelle',
    drivable: true,
    tramTrack: true,
    speedLimitKmh: 35,
    description: 'VBZ-Tramhaltestelle für Ein- und Ausstieg der Fahrgäste',
  }),
  residential: Object.freeze({
    id: 'residential',
    label: 'Wohnquartier',
    shortLabel: 'Wohnen',
    drivable: false,
    tramTrack: false,
    speedLimitKmh: 0,
    description: 'Wohnblock als Quelle des täglichen Pendlerverkehrs',
  }),
  work: Object.freeze({
    id: 'work',
    label: 'Zentrum',
    shortLabel: 'Zentrum',
    drivable: false,
    tramTrack: false,
    speedLimitKmh: 0,
    description: 'Arbeits- und Bahnhofsquartier als Ziel des Pendlerverkehrs',
  }),
});

const DIRS = Object.freeze([
  Object.freeze({ dx: 0, dy: -1, id: 0 }), // Nord
  Object.freeze({ dx: 1, dy: 0, id: 1 }),  // Ost
  Object.freeze({ dx: 0, dy: 1, id: 2 }),  // Sued
  Object.freeze({ dx: -1, dy: 0, id: 3 }), // West
]);

const DRIVABLE_SET = new Set(['road', 'roundabout', 'tram', 'tramstop']);
const TRAM_SET = new Set(['tram', 'tramstop']);

function isDrivableType(type) {
  return DRIVABLE_SET.has(type);
}

function isTramTrackType(type) {
  return TRAM_SET.has(type);
}

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function createDefaultSignal() {
  return {
    enabled: true,
    cycleSec: 22,
    nsRatio: 0.5,
    offsetSec: 0,
    tsp: false,
  };
}

function createTile(gx, gy) {
  return {
    gx,
    gy,
    type: 'empty',
    isWater: false,
    bridge: false,
    label: '',
    signal: null,
    congestion: 0,
    waitingPassengers: 0,
  };
}

/**
 * Binaerer Min-Heap fuer deterministische O(log N) A*-Suche.
 */
class MinHeap {
  constructor() {
    this._items = [];
  }

  get size() {
    return this._items.length;
  }

  push(item) {
    const arr = this._items;
    arr.push(item);
    let idx = arr.length - 1;
    while (idx > 0) {
      const parent = (idx - 1) >> 1;
      if (this._compare(arr[idx], arr[parent]) >= 0) break;
      const tmp = arr[parent];
      arr[parent] = arr[idx];
      arr[idx] = tmp;
      idx = parent;
    }
  }

  pop() {
    const arr = this._items;
    if (arr.length === 0) return null;
    const top = arr[0];
    const last = arr.pop();
    if (arr.length > 0) {
      arr[0] = last;
      this._siftDown(0);
    }
    return top;
  }

  _siftDown(idx) {
    const arr = this._items;
    const len = arr.length;
    let current = idx;
    while (true) {
      const left = (current << 1) + 1;
      const right = left + 1;
      let smallest = current;
      if (left < len && this._compare(arr[left], arr[smallest]) < 0) {
        smallest = left;
      }
      if (right < len && this._compare(arr[right], arr[smallest]) < 0) {
        smallest = right;
      }
      if (smallest === current) break;
      const tmp = arr[current];
      arr[current] = arr[smallest];
      arr[smallest] = tmp;
      current = smallest;
    }
  }

  _compare(a, b) {
    if (a.f !== b.f) return a.f - b.f;
    if (a.h !== b.h) return a.h - b.h;
    return a.state - b.state;
  }
}

export class CityNetwork {
  constructor(width = GRID_W, height = GRID_H) {
    this.width = Number.isInteger(width) && width > 0 ? width : GRID_W;
    this.height = Number.isInteger(height) && height > 0 ? height : GRID_H;
    this.tiles = [];
    this.version = 0;
    this.tramCorridors = [];
    this._corridorsVersion = -1;
    this.reset();
  }

  reset() {
    const total = this.width * this.height;
    this.tiles = new Array(total);
    for (let gy = 0; gy < this.height; gy += 1) {
      for (let gx = 0; gx < this.width; gx += 1) {
        this.tiles[gy * this.width + gx] = createTile(gx, gy);
      }
    }
    this.version += 1;
    this.tramCorridors = [];
    this._corridorsVersion = this.version;
  }

  inBounds(gx, gy) {
    return (
      Number.isInteger(gx) &&
      Number.isInteger(gy) &&
      gx >= 0 &&
      gy >= 0 &&
      gx < this.width &&
      gy < this.height
    );
  }

  _index(gx, gy) {
    return gy * this.width + gx;
  }

  getTile(gx, gy) {
    if (!this.inBounds(gx, gy)) return null;
    return this.tiles[this._index(gx, gy)];
  }

  setLabel(gx, gy, label) {
    const tile = this.getTile(gx, gy);
    if (!tile) return null;
    tile.label = typeof label === 'string' ? label : '';
    return tile;
  }

  isDrivable(gx, gy) {
    const tile = this.getTile(gx, gy);
    return tile !== null && isDrivableType(tile.type);
  }

  isTramTrack(gx, gy) {
    const tile = this.getTile(gx, gy);
    return tile !== null && isTramTrackType(tile.type);
  }

  setTile(gx, gy, type, options = null) {
    if (!this.inBounds(gx, gy)) return null;
    const normalizedType = type === 'erase' ? 'empty' : type;
    if (!Object.prototype.hasOwnProperty.call(TILE_TYPES, normalizedType)) {
      return null;
    }

    const tile = this.getTile(gx, gy);
    const clearWater = Boolean(options && options.clearWater);

    if (normalizedType === 'water') {
      tile.type = 'water';
      tile.isWater = true;
      tile.bridge = false;
    } else if (isDrivableType(normalizedType)) {
      // Flussuntergrund bleibt erhalten, sodass automatisch Bruecken entstehen
      tile.type = normalizedType;
      tile.bridge = Boolean(tile.isWater);
    } else if (normalizedType === 'empty') {
      if (tile.isWater && !clearWater) {
        // Entfernen einer Bruecke stellt den Flusslauf wieder her
        tile.type = 'water';
        tile.isWater = true;
        tile.bridge = false;
      } else {
        tile.type = 'empty';
        tile.isWater = false;
        tile.bridge = false;
      }
    } else {
      // 'residential' oder 'work'
      tile.type = normalizedType;
      tile.isWater = false;
      tile.bridge = false;
    }

    if (tile.type !== 'tramstop') {
      tile.waitingPassengers = 0;
    }
    if (!isDrivableType(tile.type)) {
      tile.congestion = 0;
    }

    if (options && typeof options.label === 'string') {
      tile.label = options.label;
    } else if (tile.type === 'empty' || tile.type === 'water') {
      tile.label = '';
    }

    // Kreuzungs-Lichtsignale fuer dieses Feld und alle 4 Nachbarn aktualisieren
    this._refreshSignal(gx, gy);
    for (let i = 0; i < DIRS.length; i += 1) {
      this._refreshSignal(gx + DIRS[i].dx, gy + DIRS[i].dy);
    }

    this.version += 1;
    this.tramCorridors = this._computeTramCorridors();
    this._corridorsVersion = this.version;
    return tile;
  }

  _refreshSignal(gx, gy) {
    const tile = this.getTile(gx, gy);
    if (!tile) return;

    if (!isDrivableType(tile.type) || tile.type === 'roundabout') {
      tile.signal = null;
      return;
    }

    let drivableNeighbors = 0;
    for (let i = 0; i < DIRS.length; i += 1) {
      if (this.isDrivable(gx + DIRS[i].dx, gy + DIRS[i].dy)) {
        drivableNeighbors += 1;
      }
    }

    if (drivableNeighbors >= 3) {
      if (!tile.signal) {
        tile.signal = createDefaultSignal();
      }
    } else {
      tile.signal = null;
    }
  }

  getNeighbors(gx, gy, predicate = null) {
    if (!this.inBounds(gx, gy)) return [];
    const result = [];
    for (let i = 0; i < DIRS.length; i += 1) {
      const neighbor = this.getTile(gx + DIRS[i].dx, gy + DIRS[i].dy);
      if (!neighbor) continue;
      if (typeof predicate !== 'function' || predicate(neighbor)) {
        result.push(neighbor);
      }
    }
    return result;
  }

  getIntersections() {
    const list = [];
    for (let i = 0; i < this.tiles.length; i += 1) {
      const tile = this.tiles[i];
      if (tile.signal !== null && isDrivableType(tile.type) && tile.type !== 'roundabout') {
        list.push(tile);
      }
    }
    return list;
  }

  updateSignal(gx, gy, patch) {
    const tile = this.getTile(gx, gy);
    if (!tile || !tile.signal || !patch || typeof patch !== 'object') {
      return null;
    }
    const sig = tile.signal;
    if (typeof patch.enabled === 'boolean') {
      sig.enabled = patch.enabled;
    }
    if (patch.cycleSec !== undefined && Number.isFinite(Number(patch.cycleSec))) {
      sig.cycleSec = clamp(Math.round(Number(patch.cycleSec)), 8, 60);
    }
    if (patch.nsRatio !== undefined && Number.isFinite(Number(patch.nsRatio))) {
      sig.nsRatio = clamp(Number(patch.nsRatio), 0.2, 0.8);
    }
    if (patch.offsetSec !== undefined && Number.isFinite(Number(patch.offsetSec))) {
      sig.offsetSec = clamp(Math.round(Number(patch.offsetSec)), 0, 60);
    }
    if (typeof patch.tsp === 'boolean') {
      sig.tsp = patch.tsp;
    }
    return sig;
  }

  convertToRoundabout(gx, gy) {
    const tile = this.getTile(gx, gy);
    if (!tile || !isDrivableType(tile.type)) return null;
    return this.setTile(gx, gy, 'roundabout');
  }

  /**
   * Stauberuecksichtigendes A*-Routing auf dem 4er-Raster mit binaerem Min-Heap.
   * mode: 'car' (alle befahrbaren Felder) | 'tram' (nur Tramgleise und Haltestellen).
   */
  findPathAStar(start, goal, options = {}) {
    if (!start || !goal) return null;
    const sx = start.gx;
    const sy = start.gy;
    const gx = goal.gx;
    const gy = goal.gy;
    if (!this.inBounds(sx, sy) || !this.inBounds(gx, gy)) return null;

    const mode = options && options.mode === 'tram' ? 'tram' : 'car';
    const avoidCongestion =
      options && typeof options.avoidCongestion === 'boolean'
        ? options.avoidCongestion
        : true;

    const canTraverse =
      mode === 'tram'
        ? (x, y) => this.isTramTrack(x, y)
        : (x, y) => this.isDrivable(x, y);

    if (!canTraverse(sx, sy) || !canTraverse(gx, gy)) return null;
    if (sx === gx && sy === gy) {
      return [{ gx: sx, gy: sy }];
    }

    const w = this.width;
    const totalTiles = w * this.height;
    const numStates = totalTiles * 5;
    const gScore = new Float64Array(numStates);
    gScore.fill(Infinity);
    const cameFrom = new Int32Array(numStates);
    cameFrom.fill(-1);
    const closed = new Uint8Array(numStates);

    const startIdx = sy * w + sx;
    const goalIdx = gy * w + gx;
    const startState = startIdx * 5 + 4;
    const startH = Math.abs(sx - gx) + Math.abs(sy - gy);

    gScore[startState] = 0;
    const open = new MinHeap();
    open.push({ state: startState, g: 0, h: startH, f: startH });

    let reachedState = -1;

    while (open.size > 0) {
      const current = open.pop();
      const state = current.state;
      if (closed[state]) continue;
      closed[state] = 1;

      const tileIdx = Math.floor(state / 5);
      if (tileIdx === goalIdx) {
        reachedState = state;
        break;
      }

      const prevDir = state - tileIdx * 5;
      const cx = tileIdx % w;
      const cy = (tileIdx - cx) / w;

      for (let d = 0; d < 4; d += 1) {
        const nx = cx + DIRS[d].dx;
        const ny = cy + DIRS[d].dy;
        if (!this.inBounds(nx, ny)) continue;
        const nIdx = ny * w + nx;
        const nTile = this.tiles[nIdx];
        if (mode === 'tram') {
          if (!isTramTrackType(nTile.type)) continue;
        } else if (!isDrivableType(nTile.type)) {
          continue;
        }

        const nextState = nIdx * 5 + d;
        if (closed[nextState]) continue;

        let stepCost = 1.0;
        if (mode === 'tram') {
          if (prevDir !== 4 && prevDir !== d) {
            stepCost += d === (prevDir ^ 2) ? 1.5 : 0.08;
          }
        } else {
          if (nTile.type === 'roundabout') {
            stepCost = 1.04;
          } else if (nTile.type === 'tram') {
            stepCost = 1.08;
          } else if (nTile.type === 'tramstop') {
            stepCost = 1.14;
          }

          if (nTile.signal && nTile.signal.enabled) {
            stepCost += 0.28;
          }

          if (avoidCongestion && nTile.congestion > 0) {
            stepCost += clamp(nTile.congestion, 0, 1) * 3.5;
          }

          if (prevDir !== 4 && prevDir !== d) {
            stepCost += d === (prevDir ^ 2) ? 2.0 : 0.14;
          }
        }

        const tentativeG = current.g + stepCost;
        if (tentativeG < gScore[nextState]) {
          gScore[nextState] = tentativeG;
          cameFrom[nextState] = state;
          const h = Math.abs(nx - gx) + Math.abs(ny - gy);
          open.push({ state: nextState, g: tentativeG, h, f: tentativeG + h });
        }
      }
    }

    if (reachedState === -1) return null;

    const reversed = [];
    let cursor = reachedState;
    while (cursor !== -1) {
      const tileIdx = Math.floor(cursor / 5);
      const tx = tileIdx % w;
      const ty = (tileIdx - tx) / w;
      reversed.push({ gx: tx, gy: ty });
      cursor = cameFrom[cursor];
    }
    reversed.reverse();
    return reversed;
  }

  /**
   * Findet alle zusammenhaengenden Tram-Komponenten mit mindestens 2 Haltestellen
   * und extrahiert geordnete Pendel- oder Ringlinien.
   */
  discoverTramCorridors() {
    if (this._corridorsVersion !== this.version) {
      this.tramCorridors = this._computeTramCorridors();
      this._corridorsVersion = this.version;
    }
    return this.tramCorridors;
  }

  _computeTramCorridors() {
    const w = this.width;
    const total = this.tiles.length;
    const visited = new Uint8Array(total);
    const rawCorridors = [];

    for (let idx = 0; idx < total; idx += 1) {
      if (visited[idx]) continue;
      const startTile = this.tiles[idx];
      if (!isTramTrackType(startTile.type)) continue;

      // Zusammenhangskomponente per BFS bestimmen
      const compIndices = [];
      const compSet = new Set();
      const queue = [idx];
      visited[idx] = 1;

      for (let q = 0; q < queue.length; q += 1) {
        const curIdx = queue[q];
        compIndices.push(curIdx);
        compSet.add(curIdx);
        const cx = curIdx % w;
        const cy = (curIdx - cx) / w;

        for (let d = 0; d < 4; d += 1) {
          const nx = cx + DIRS[d].dx;
          const ny = cy + DIRS[d].dy;
          if (!this.inBounds(nx, ny)) continue;
          const nIdx = ny * w + nx;
          if (visited[nIdx]) continue;
          if (isTramTrackType(this.tiles[nIdx].type)) {
            visited[nIdx] = 1;
            queue.push(nIdx);
          }
        }
      }

      const compStops = [];
      for (let i = 0; i < compIndices.length; i += 1) {
        const tile = this.tiles[compIndices[i]];
        if (tile.type === 'tramstop') {
          compStops.push(tile);
        }
      }

      if (compStops.length < 2) continue;

      const extracted = this._extractCorridorPath(compSet, compStops);
      if (extracted && extracted.path.length >= 2 && extracted.stops.length >= 2) {
        rawCorridors.push(extracted);
      }
    }

    // Deterministische Sortierung nach Startkoordinate (gy, gx)
    rawCorridors.sort((a, b) => {
      const pa = a.path[0];
      const pb = b.path[0];
      return pa.gy !== pb.gy ? pa.gy - pb.gy : pa.gx - pb.gx;
    });

    return rawCorridors.map((corridor, i) => {
      const firstStop = corridor.stops[0];
      const lastStop = corridor.stops[corridor.stops.length - 1];
      const name =
        firstStop && lastStop && firstStop.label && lastStop.label && firstStop.label !== lastStop.label
          ? `${firstStop.label} – ${lastStop.label}`
          : `Tramlinie ${i + 1}`;
      return {
        id: `corridor-${i + 1}`,
        name,
        path: corridor.path,
        stops: corridor.stops,
        isLoop: corridor.isLoop,
        lengthTiles: corridor.path.length,
      };
    });
  }

  _extractCorridorPath(compSet, compStops) {
    // 1. Pruefen, ob alle Haltestellen auf einem geschlossenen Ring (2-Kern) liegen
    const loopPath = this._tryExtractLoopPath(compSet, compStops);
    if (loopPath) {
      return {
        path: loopPath,
        stops: this._collectOrderedStops(loopPath),
        isLoop: true,
      };
    }

    // 2. Zwei extremale Endhaltestellen ueber Doppel-BFS (Baum-Durchmesser) bestimmen
    const sortedStops = compStops.slice().sort((a, b) => (a.gx !== b.gx ? a.gx - b.gx : a.gy - b.gy));
    const endA = this._farthestStopBFS(sortedStops[0], compSet);
    const endB = this._farthestStopBFS(endA, compSet);

    if (!endA || !endB || (endA.gx === endB.gx && endA.gy === endB.gy)) {
      return null;
    }

    // Kanonische Richtung (West nach Ost, bzw. Nord nach Sued) fuer stabile Darstellung
    let fromStop = endA;
    let toStop = endB;
    if (toStop.gx < fromStop.gx || (toStop.gx === fromStop.gx && toStop.gy < fromStop.gy)) {
      fromStop = endB;
      toStop = endA;
    }

    const path = this.findPathAStar(fromStop, toStop, { mode: 'tram', avoidCongestion: false });
    if (!path || path.length < 2) return null;

    return {
      path,
      stops: this._collectOrderedStops(path),
      isLoop: false,
    };
  }

  _tryExtractLoopPath(compSet, compStops) {
    // Iterative 2-Kern-Bereinigung: entfernt gleislose Stichstummel ohne Haltestellen
    const core = new Set(compSet);
    const w = this.width;
    let changed = true;

    while (changed) {
      changed = false;
      for (const idx of Array.from(core)) {
        const tile = this.tiles[idx];
        if (tile.type === 'tramstop') continue;
        let deg = 0;
        const cx = idx % w;
        const cy = (idx - cx) / w;
        for (let d = 0; d < 4; d += 1) {
          const nx = cx + DIRS[d].dx;
          const ny = cy + DIRS[d].dy;
          if (this.inBounds(nx, ny) && core.has(ny * w + nx)) {
            deg += 1;
          }
        }
        if (deg <= 1) {
          core.delete(idx);
          changed = true;
        }
      }
    }

    if (core.size < 4) return null;

    // Alle Haltestellen muessen im Kern liegen und jeder Kern-Knoten exakt Grad 2 haben
    for (let i = 0; i < compStops.length; i += 1) {
      if (!core.has(this._index(compStops[i].gx, compStops[i].gy))) {
        return null;
      }
    }

    for (const idx of core) {
      let deg = 0;
      const cx = idx % w;
      const cy = (idx - cx) / w;
      for (let d = 0; d < 4; d += 1) {
        const nx = cx + DIRS[d].dx;
        const ny = cy + DIRS[d].dy;
        if (this.inBounds(nx, ny) && core.has(ny * w + nx)) {
          deg += 1;
        }
      }
      if (deg !== 2) return null;
    }

    // Ring ausgehend von der obersten/linksten Haltestelle im Uhrzeigersinn ablaufen
    const startStop = compStops
      .slice()
      .sort((a, b) => (a.gy !== b.gy ? a.gy - b.gy : a.gx - b.gx))[0];
    const startIdx = this._index(startStop.gx, startStop.gy);

    const orderedDirs = [1, 2, 3, 0]; // Ost, Sued, West, Nord
    const path = [];
    const seen = new Set();
    let curIdx = startIdx;
    let prevIdx = -1;

    while (!seen.has(curIdx)) {
      seen.add(curIdx);
      const cx = curIdx % w;
      const cy = (curIdx - cx) / w;
      path.push({ gx: cx, gy: cy });

      let nextIdx = -1;
      for (let i = 0; i < orderedDirs.length; i += 1) {
        const dir = DIRS[orderedDirs[i]];
        const nx = cx + dir.dx;
        const ny = cy + dir.dy;
        if (!this.inBounds(nx, ny)) continue;
        const nIdx = ny * w + nx;
        if (!core.has(nIdx) || nIdx === prevIdx) continue;
        nextIdx = nIdx;
        break;
      }

      if (nextIdx === -1) break;
      prevIdx = curIdx;
      curIdx = nextIdx;
    }

    if (path.length !== core.size) return null;

    // Pruefen, ob das letzte Feld direkt an das Startfeld grenzt
    const last = path[path.length - 1];
    const dist = Math.abs(last.gx - startStop.gx) + Math.abs(last.gy - startStop.gy);
    return dist === 1 ? path : null;
  }

  _farthestStopBFS(startStop, compSet) {
    const w = this.width;
    const startIdx = this._index(startStop.gx, startStop.gy);
    const dist = new Map([[startIdx, 0]]);
    const queue = [startIdx];

    let bestTile = startStop;
    let bestDist = 0;

    for (let q = 0; q < queue.length; q += 1) {
      const curIdx = queue[q];
      const curDist = dist.get(curIdx);
      const curTile = this.tiles[curIdx];

      if (curTile.type === 'tramstop') {
        if (
          curDist > bestDist ||
          (curDist === bestDist &&
            (curTile.gx < bestTile.gx ||
              (curTile.gx === bestTile.gx && curTile.gy < bestTile.gy)))
        ) {
          bestDist = curDist;
          bestTile = curTile;
        }
      }

      const cx = curIdx % w;
      const cy = (curIdx - cx) / w;
      for (let d = 0; d < 4; d += 1) {
        const nx = cx + DIRS[d].dx;
        const ny = cy + DIRS[d].dy;
        if (!this.inBounds(nx, ny)) continue;
        const nIdx = ny * w + nx;
        if (!compSet.has(nIdx) || dist.has(nIdx)) continue;
        dist.set(nIdx, curDist + 1);
        queue.push(nIdx);
      }
    }

    return bestTile;
  }

  _collectOrderedStops(path) {
    const stops = [];
    for (let i = 0; i < path.length; i += 1) {
      const tile = this.getTile(path[i].gx, path[i].gy);
      if (tile && tile.type === 'tramstop') {
        stops.push({
          gx: tile.gx,
          gy: tile.gy,
          label: tile.label || '',
          pathIndex: i,
        });
      }
    }
    return stops;
  }

  getTilesByType(type) {
    const out = [];
    for (let i = 0; i < this.tiles.length; i += 1) {
      if (this.tiles[i].type === type) {
        out.push(this.tiles[i]);
      }
    }
    return out;
  }

  getSummary() {
    let roads = 0;
    let roundabouts = 0;
    let signals = 0;
    let tramTiles = 0;
    let tramStops = 0;
    let residential = 0;
    let work = 0;

    for (let i = 0; i < this.tiles.length; i += 1) {
      const tile = this.tiles[i];
      if (tile.type === 'road') {
        roads += 1;
      } else if (tile.type === 'roundabout') {
        roundabouts += 1;
      } else if (tile.type === 'tram') {
        tramTiles += 1;
      } else if (tile.type === 'tramstop') {
        tramTiles += 1;
        tramStops += 1;
      } else if (tile.type === 'residential') {
        residential += 1;
      } else if (tile.type === 'work') {
        work += 1;
      }
      if (tile.signal !== null) {
        signals += 1;
      }
    }

    return {
      roads,
      roundabouts,
      signals,
      tramTiles,
      tramStops,
      residential,
      work,
    };
  }
}
