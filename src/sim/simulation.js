/**
 * Microscopic IDM Traffic & Multi-Modal VBZ Tram Simulation Engine.
 * Zero external dependencies, Schweizer Hochdeutsch (ss statt Eszett).
 */

import { applyScenario, SCENARIOS } from './scenarios.js';
import { TILE_METERS } from './network.js';

const LANE_OFFSET = 0.19;
const ROUNDABOUT_RADIUS = 0.32;
const ROUNDABOUT_DESIGN_SPEED_MPS = 13.0;
const TRAM_LANE_OFFSET = 0.0;
const TRAM_HALF_SPACING_TILES = 0.23;

const AMBER_SEC = 2.2;
const STOP_LINE_T = 0.84;
const YIELD_LINE_T = 0.82;
const TSP_DETECT_TILES = 1.5;
const TSP_MAX_HOLD_SEC = 10.0;

const TRAM_DWELL_SEC = 2.4;
const TRAM_CAPACITY = 60;
const TRAM_STOP_RADIUS_MANHATTAN = 4;

const CO2_CAR_G = 148;
const CO2_TRAM_G = 16;

const PREWARM_DT = 0.1;
const PREWARM_STEPS = 260;
const MAX_SUBSTEP_SEC = 0.05;
const HISTORY_MAX_LEN = 90;
const MAX_ACTIVE_VEHICLES = 90;
const MAX_WAITING_PER_STOP = 48;

const CAR_COLORS = Object.freeze([
  '#E2E5E9',
  '#EAE7DF',
  '#C4CBD4',
  '#9AA5B4',
  '#B5BCC6',
  '#D5D1C8',
  '#7B8797',
  '#566170',
]);

const DELIVERY_COLORS = Object.freeze([
  '#C46B50',
  '#B85F47',
  '#CC7A5A',
]);

const TRAM_LINE_LABELS = Object.freeze([
  'Tram 4',
  'Tram 8',
  'Tram 11',
  'Tram 15',
  'Tram 2',
  'Tram 7',
]);

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function tileKey(gx, gy) {
  return `${gx},${gy}`;
}

function hashString(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createRng(seed) {
  let state = (seed >>> 0) || 1;
  return function nextRandom() {
    state = (state + 0x6D2B79F5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function smoothstepDeriv(edge0, edge1, x) {
  if (x <= edge0 || x >= edge1) return 0;
  const span = edge1 - edge0;
  const t = (x - edge0) / span;
  return (6 * t * (1 - t)) / span;
}

function normalizeAngle(rad) {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function angleDiffAbs(a, b) {
  return Math.abs(normalizeAngle(a - b));
}

/**
 * Evaluate continuous position, heading angle, and segment length (in tiles)
 * for a vehicle traversing path[segIndex] at progress segT in [0, 1].
 * Tile (gx, gy) is centered at (gx + 0.5, gy + 0.5).
 */
function evalVehicleSegment(network, path, segIndex, segT, laneOffset) {
  const cur = path[segIndex];
  const prev = segIndex > 0 ? path[segIndex - 1] : null;
  const next = segIndex + 1 < path.length ? path[segIndex + 1] : null;

  let dxIn = prev ? cur.gx - prev.gx : next ? next.gx - cur.gx : 1;
  let dyIn = prev ? cur.gy - prev.gy : next ? next.gy - cur.gy : 0;
  if (dxIn === 0 && dyIn === 0) {
    dxIn = 1;
    dyIn = 0;
  }

  let dxOut = next ? next.gx - cur.gx : dxIn;
  let dyOut = next ? next.gy - cur.gy : dyIn;
  if (dxOut === 0 && dyOut === 0) {
    dxOut = dxIn;
    dyOut = dyIn;
  }

  // Swiss right-hand normal vector in screen coordinates (+x East, +y South)
  const rxIn = -dyIn;
  const ryIn = dxIn;
  const rxOut = -dyOut;
  const ryOut = dxOut;

  const cx = cur.gx + 0.5;
  const cy = cur.gy + 0.5;
  const p0x = cx - 0.5 * dxIn + laneOffset * rxIn;
  const p0y = cy - 0.5 * dyIn + laneOffset * ryIn;
  const p2x = cx + 0.5 * dxOut + laneOffset * rxOut;
  const p2y = cy + 0.5 * dyOut + laneOffset * ryOut;

  const t = clamp(segT, 0, 1);
  const tile = network.getTile(cur.gx, cur.gy);

  // Genuine Swiss counter-clockwise roundabout circulation
  if (tile && tile.type === 'roundabout' && laneOffset > 0) {
    const rEdge = Math.hypot(0.5, laneOffset);
    const theta0 = Math.atan2(p0y - cy, p0x - cx);
    const theta2 = Math.atan2(p2y - cy, p2x - cx);

    // Counter-clockwise in screen coords (+x right, +y down) decreases theta
    let dTheta = theta2 - theta0;
    while (dTheta >= -0.05) dTheta -= Math.PI * 2;
    while (dTheta < -Math.PI * 2 - 0.05) dTheta += Math.PI * 2;

    const theta = theta0 + dTheta * t;
    let r = ROUNDABOUT_RADIUS;
    let dr = 0;

    if (t < 0.18) {
      const s = smoothstep(0, 0.18, t);
      r = rEdge + (ROUNDABOUT_RADIUS - rEdge) * s;
      dr = (ROUNDABOUT_RADIUS - rEdge) * smoothstepDeriv(0, 0.18, t);
    } else if (t > 0.82) {
      const s = smoothstep(0.82, 1.0, t);
      r = ROUNDABOUT_RADIUS + (rEdge - ROUNDABOUT_RADIUS) * s;
      dr = (rEdge - ROUNDABOUT_RADIUS) * smoothstepDeriv(0.82, 1.0, t);
    }

    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);
    const x = cx + r * cosT;
    const y = cy + r * sinT;
    const vx = dr * cosT - r * dTheta * sinT;
    const vy = dr * sinT + r * dTheta * cosT;
    const lengthTiles = Math.max(0.62, Math.abs(dTheta) * ROUNDABOUT_RADIUS + 0.36);

    return {
      x,
      y,
      angle: Math.atan2(vy, vx),
      lengthTiles,
      isTurn: true,
      isRoundabout: true,
      theta0,
    };
  }

  // Straight segment
  if (dxIn === dxOut && dyIn === dyOut) {
    return {
      x: p0x + (p2x - p0x) * t,
      y: p0y + (p2y - p0y) * t,
      angle: Math.atan2(dyIn, dxIn),
      lengthTiles: 1.0,
      isTurn: false,
      isRoundabout: false,
      theta0: 0,
    };
  }

  // U-turn edge case (dead-end turnaround)
  if (dxOut === -dxIn && dyOut === -dyIn) {
    const p1x = cx + 0.30 * dxIn;
    const p1y = cy + 0.30 * dyIn;
    const omt = 1 - t;
    const x = omt * omt * p0x + 2 * omt * t * p1x + t * t * p2x;
    const y = omt * omt * p0y + 2 * omt * t * p1y + t * t * p2y;
    const vx = 2 * omt * (p1x - p0x) + 2 * t * (p2x - p1x);
    const vy = 2 * omt * (p1y - p0y) + 2 * t * (p2y - p1y);
    return {
      x,
      y,
      angle: Math.atan2(vy, vx),
      lengthTiles: 0.95,
      isTurn: true,
      isRoundabout: false,
      theta0: 0,
    };
  }

  // Smooth C1 quadratic Bezier corner rounding (90 degree left or right turn)
  const p1x = cx + laneOffset * (rxIn + rxOut);
  const p1y = cy + laneOffset * (ryIn + ryOut);
  const omt = 1 - t;
  const x = omt * omt * p0x + 2 * omt * t * p1x + t * t * p2x;
  const y = omt * omt * p0y + 2 * omt * t * p1y + t * t * p2y;
  const vx = 2 * omt * (p1x - p0x) + 2 * t * (p2x - p1x);
  const vy = 2 * omt * (p1y - p0y) + 2 * t * (p2y - p1y);

  // Cross product > 0 means right turn (tight radius 0.5 - laneOffset)
  const cross = dxIn * dyOut - dyIn * dxOut;
  const radius = cross > 0 ? Math.max(0.25, 0.5 - laneOffset) : 0.5 + laneOffset;
  const lengthTiles = Math.max(0.45, radius * (Math.PI * 0.5));

  return {
    x,
    y,
    angle: Math.atan2(vy, vx),
    lengthTiles,
    isTurn: true,
    isRoundabout: false,
    theta0: 0,
  };
}

/**
 * Compute IDM longitudinal acceleration (m/s^2).
 * a = aMax * (1 - (v / v0)^4 - (sStar / s)^2)
 * sStar = s0 + max(0, v * T + (v * dv) / (2 * sqrt(aMax * b)))
 */
function computeIdmAccel(v, v0, aMax, b, T, s0, gapM, dv) {
  const safeV0 = Math.max(1.0, v0);
  const freeTerm = Math.pow(Math.max(0, v) / safeV0, 4);

  if (gapM === null || !Number.isFinite(gapM)) {
    return clamp(aMax * (1 - freeTerm), -7.5, aMax);
  }

  const safeGap = Math.max(0.4, gapM);
  const desiredDyn = v * T + (v * dv) / (2 * Math.sqrt(aMax * b));
  const sStar = s0 + Math.max(0, desiredDyn);
  const interactTerm = Math.pow(sStar / safeGap, 2);
  const accel = aMax * (1 - freeTerm - interactTerm);
  return clamp(accel, -7.5, aMax);
}

export class TrafficSimulation {
  constructor(network) {
    this.network = network;
    this.params = {
      demandScale: 1.0,
      speedScale: 1.0,
      tspGlobal: false,
      tramFrequency: 2,
    };

    this.currentScenarioId = SCENARIOS && SCENARIOS[0] ? SCENARIOS[0].id : 'quai-engpass';
    this.scenarioMeta = {
      id: this.currentScenarioId,
      name: '',
      subtitle: '',
      demandRate: 1.0,
      tramCount: 2,
      focusTile: null,
    };

    this._rng = createRng(1337);
    this._resetRuntimeState();
  }

  _resetRuntimeState() {
    this.simTimeSec = 0;
    this._nextVehicleId = 1;
    this._nextTramId = 1;

    this._cars = [];
    this._trams = [];
    this._corridors = [];
    this._corridorSignature = '';

    this._signalTsp = new Map();
    this._stopQueues = new Map();

    this._spawnAccum = 0;
    this._resCursor = 0;
    this._lastNetworkVersion = -1;
    this._topologyCheckAccum = 0;
    this._historySampleAccum = 0;

    this._zoneCache = {
      signature: '',
      residential: [],
      work: [],
      stopByKey: new Map(),
      stopCorridorMap: new Map(),
      reachablePairs: [],
    };

    // Telemetry accumulators
    this._completedTrips = 0;
    this._transitTrips = 0;
    this._carTrips = 0;
    this._recentTrips = [];
    this._avgTravelSec = 0;
    this._congestionEma = 0;
    this._history = {
      congestion: [],
      throughput: [],
      transitPct: [],
      timeSec: [],
      co2G: [],
    };
  }

  loadScenario(scenarioId) {
    const id = scenarioId || this.currentScenarioId || 'quai-engpass';
    const meta = applyScenario(this.network, id);

    this.currentScenarioId = (meta && meta.id) || id;
    this.scenarioMeta = meta || {
      id: this.currentScenarioId,
      name: this.currentScenarioId,
      subtitle: '',
      demandRate: 1.0,
      tramCount: 2,
      focusTile: null,
    };

    this.params.demandScale = 1.0;
    this.params.tspGlobal = false;
    if (meta && Number.isFinite(meta.tramCount) && meta.tramCount >= 1) {
      this.params.tramFrequency = clamp(Math.round(meta.tramCount), 1, 4);
    } else {
      this.params.tramFrequency = 2;
    }

    this._rng = createRng(hashString(`verkehr:${this.currentScenarioId}:v1`));
    this._resetRuntimeState();
    this._clearTileDynamicState();
    this._refreshNetworkTopology(true);
    this._seedInitialTraffic();
    this._prewarm();

    return this.scenarioMeta;
  }

  reset() {
    const id = this.currentScenarioId || 'quai-engpass';
    const meta = applyScenario(this.network, id);
    if (meta) {
      this.scenarioMeta = meta;
    }

    this._rng = createRng(hashString(`verkehr:${id}:v1`));
    this._resetRuntimeState();
    this._clearTileDynamicState();
    this._refreshNetworkTopology(true);
    this._seedInitialTraffic();
    this._prewarm();

    return this.scenarioMeta;
  }

  setParams(patch) {
    if (!patch || typeof patch !== 'object') {
      return this.getParams();
    }

    let tramFreqChanged = false;

    if (patch.demandScale !== undefined) {
      const v = Number(patch.demandScale);
      if (Number.isFinite(v)) {
        this.params.demandScale = clamp(v, 0.4, 2.2);
      }
    }
    if (patch.speedScale !== undefined) {
      const v = Number(patch.speedScale);
      if (Number.isFinite(v)) {
        this.params.speedScale = clamp(v, 0.5, 4.0);
      }
    }
    if (patch.tspGlobal !== undefined) {
      this.params.tspGlobal = Boolean(patch.tspGlobal);
    }
    if (patch.tramFrequency !== undefined) {
      const v = Math.round(Number(patch.tramFrequency));
      if (Number.isFinite(v)) {
        const clamped = clamp(v, 1, 4);
        if (clamped !== this.params.tramFrequency) {
          this.params.tramFrequency = clamped;
          tramFreqChanged = true;
        }
      }
    }

    if (tramFreqChanged) {
      this._refreshNetworkTopology(false);
      this._syncTrams(true);
    }

    return this.getParams();
  }

  getParams() {
    return {
      demandScale: this.params.demandScale,
      speedScale: this.params.speedScale,
      tspGlobal: this.params.tspGlobal,
      tramFrequency: this.params.tramFrequency,
    };
  }

  _clearTileDynamicState() {
    const w = this.network.width || 24;
    const h = this.network.height || 16;
    for (let gy = 0; gy < h; gy++) {
      for (let gx = 0; gx < w; gx++) {
        const tile = this.network.getTile(gx, gy);
        if (tile) {
          tile.congestion = 0;
          tile.waitingPassengers = 0;
        }
      }
    }
  }

  _prewarm() {
    for (let i = 0; i < PREWARM_STEPS; i++) {
      this._stepSub(PREWARM_DT);
    }
  }

  step(dtSec) {
    if (!Number.isFinite(dtSec) || dtSec <= 0) return;
    const rawDt = clamp(dtSec, 0, 0.25);
    const totalDt = rawDt * this.params.speedScale;
    const steps = clamp(Math.ceil(totalDt / MAX_SUBSTEP_SEC), 1, 16);
    const subDt = totalDt / steps;

    for (let i = 0; i < steps; i++) {
      this._stepSub(subDt);
    }
  }

  _stepSub(dt) {
    this.simTimeSec += dt;

    const netVer = typeof this.network.version === 'number' ? this.network.version : -1;
    this._topologyCheckAccum += dt;
    if ((netVer !== -1 && netVer !== this._lastNetworkVersion) || this._topologyCheckAccum >= 0.8) {
      this._topologyCheckAccum = 0;
      this._refreshNetworkTopology(false);
    }

    this._updateSignalTsp(dt);
    this._updateTrams(dt);
    this._updateVehicles(dt);
    this._updateCommuterSpawning(dt);
    this._updateCongestionField(dt);
    this._pruneRecentTrips();
    this._updateHistory(dt);
  }

  /* -------------------------------------------------------------------------- */
  /* Network Topology, Zones & Tram Corridor Discovery                          */
  /* -------------------------------------------------------------------------- */

  _computeTopologySignature() {
    const w = this.network.width || 24;
    const h = this.network.height || 16;
    const parts = [];
    for (let gy = 0; gy < h; gy++) {
      for (let gx = 0; gx < w; gx++) {
        const t = this.network.getTile(gx, gy);
        const c = t ? t.type.charAt(0) + (t.type === 'tramstop' ? 's' : '') : '.';
        parts.push(c);
      }
    }
    return parts.join('');
  }

  _refreshNetworkTopology(force) {
    const netVer = typeof this.network.version === 'number' ? this.network.version : -1;
    if (!force && netVer !== -1 && netVer === this._lastNetworkVersion) {
      return;
    }

    const sig = this._computeTopologySignature();
    if (!force && sig === this._zoneCache.signature) {
      this._lastNetworkVersion = netVer;
      return;
    }
    this._lastNetworkVersion = netVer;

    const w = this.network.width || 24;
    const h = this.network.height || 16;
    const residential = [];
    const work = [];
    const stopByKey = new Map();

    for (let gy = 0; gy < h; gy++) {
      for (let gx = 0; gx < w; gx++) {
        const tile = this.network.getTile(gx, gy);
        if (!tile) continue;

        if (tile.type === 'residential') {
          const access = this._findAdjacentDrivable(gx, gy);
          if (access.length > 0) {
            residential.push({ gx, gy, access });
          }
        } else if (tile.type === 'work') {
          const access = this._findAdjacentDrivable(gx, gy);
          if (access.length > 0) {
            work.push({ gx, gy, access });
          }
        } else if (tile.type === 'tramstop') {
          stopByKey.set(tileKey(gx, gy), tile);
        } else if (tile.waitingPassengers > 0) {
          tile.waitingPassengers = 0;
        }
      }
    }

    // Remove stale stop queues for erased tramstops
    for (const key of Array.from(this._stopQueues.keys())) {
      if (!stopByKey.has(key)) {
        this._stopQueues.delete(key);
      }
    }

    // Discover and normalize tram corridors
    const rawCorridors = typeof this.network.discoverTramCorridors === 'function'
      ? this.network.discoverTramCorridors()
      : [];
    const normalized = this._normalizeCorridors(rawCorridors);

    const stopCorridorMap = new Map();
    for (const corr of normalized) {
      for (const st of corr.stops) {
        const k = tileKey(st.gx, st.gy);
        if (!stopCorridorMap.has(k)) {
          stopCorridorMap.set(k, []);
        }
        stopCorridorMap.get(k).push(corr.id);
      }
    }

    // Precompute reachable road O-D pairs so split networks (like kreisel-benchmark) get balanced flow
    const reachablePairs = [];
    for (let i = 0; i < residential.length; i++) {
      const r = residential[i];
      const reachableWork = [];
      for (let j = 0; j < work.length; j++) {
        const wk = work[j];
        const path = this.network.findPathAStar(r.access[0], wk.access[0], {
          mode: 'car',
          avoidCongestion: false,
        });
        if (path && path.length >= 2) {
          reachableWork.push(wk);
        }
      }
      if (reachableWork.length > 0) {
        reachablePairs.push({ res: r, targets: reachableWork });
      }
    }

    const newCorrSig = normalized
      .map((c) => `${c.id}:${c.isLoop ? 'L' : 'S'}:${c.path.map((p) => `${p.gx},${p.gy}`).join('>')}`)
      .join('|');
    const corridorsChanged = force || newCorrSig !== this._corridorSignature;

    this._corridors = normalized;
    this._corridorSignature = newCorrSig;
    this._zoneCache = {
      signature: sig,
      residential,
      work,
      stopByKey,
      stopCorridorMap,
      reachablePairs,
    };

    if (corridorsChanged) {
      this._syncTrams(true);
    }
  }

  _findAdjacentDrivable(gx, gy) {
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    const out = [];
    for (let i = 0; i < dirs.length; i++) {
      const nx = gx + dirs[i][0];
      const ny = gy + dirs[i][1];
      if (this.network.isDrivable(nx, ny)) {
        out.push({ gx: nx, gy: ny });
      }
    }
    return out;
  }

  _normalizeCorridors(rawList) {
    if (!Array.isArray(rawList)) return [];
    const result = [];

    for (let i = 0; i < rawList.length; i++) {
      const item = rawList[i];
      let rawPath = null;
      let explicitLoop = false;

      if (Array.isArray(item)) {
        rawPath = item;
      } else if (item && typeof item === 'object') {
        rawPath = item.path || item.tiles || item.nodes || null;
        explicitLoop = Boolean(item.isLoop || item.loop);
      }

      if (!Array.isArray(rawPath) || rawPath.length < 2) continue;

      const cleanPath = [];
      for (let j = 0; j < rawPath.length; j++) {
        const pt = rawPath[j];
        if (!pt || !Number.isFinite(pt.gx) || !Number.isFinite(pt.gy)) continue;
        if (
          cleanPath.length > 0 &&
          cleanPath[cleanPath.length - 1].gx === pt.gx &&
          cleanPath[cleanPath.length - 1].gy === pt.gy
        ) {
          continue;
        }
        cleanPath.push({ gx: pt.gx, gy: pt.gy });
      }

      if (cleanPath.length < 2) continue;

      const stops = [];
      const stopKeys = new Set();
      for (let j = 0; j < cleanPath.length; j++) {
        const pt = cleanPath[j];
        const t = this.network.getTile(pt.gx, pt.gy);
        if (t && t.type === 'tramstop') {
          const k = tileKey(pt.gx, pt.gy);
          if (!stopKeys.has(k)) {
            stopKeys.add(k);
            stops.push({ gx: pt.gx, gy: pt.gy, key: k, pathIndex: j });
          }
        }
      }

      if (stops.length < 2) continue;

      const first = cleanPath[0];
      const last = cleanPath[cleanPath.length - 1];
      const adjEnds = Math.abs(first.gx - last.gx) + Math.abs(first.gy - last.gy) === 1;
      const isLoop = Boolean(explicitLoop && adjEnds && cleanPath.length >= 4);

      const id =
        (item && item.id) ||
        `corridor-${stops.map((s) => s.key).sort().join('_')}`;

      result.push({
        id,
        lineLabel: TRAM_LINE_LABELS[result.length % TRAM_LINE_LABELS.length],
        path: cleanPath,
        stops,
        stopKeys,
        isLoop,
      });
    }

    return result;
  }

  _syncTrams(reseedPositions) {
    const desiredPerCorridor = clamp(Math.round(this.params.tramFrequency), 1, 4);
    const activeCorridorIds = new Set(this._corridors.map((c) => c.id));

    // Drop trams from deleted corridors
    this._trams = this._trams.filter((tr) => activeCorridorIds.has(tr.corridorId));

    for (let cIdx = 0; cIdx < this._corridors.length; cIdx++) {
      const corr = this._corridors[cIdx];
      const existing = this._trams.filter((tr) => tr.corridorId === corr.id);

      if (reseedPositions || existing.length !== desiredPerCorridor) {
        // Preserve total onboard passengers cleanly when adjusting frequency
        const carriedPax = [];
        for (let e = 0; e < existing.length; e++) {
          if (Array.isArray(existing[e]._onboard)) {
            for (let p = 0; p < existing[e]._onboard.length; p++) {
              carriedPax.push(existing[e]._onboard[p]);
            }
          }
        }

        this._trams = this._trams.filter((tr) => tr.corridorId !== corr.id);

        const shuttlePath = this._buildTramRoutePath(corr);
        const totalSegs = Math.max(1, shuttlePath.length - 1);

        for (let k = 0; k < desiredPerCorridor; k++) {
          const frac = k / desiredPerCorridor;
          const posFloat = frac * totalSegs;
          const segIndex = clamp(Math.floor(posFloat), 0, Math.max(0, shuttlePath.length - 2));
          const segT = clamp(posFloat - segIndex, 0.05, 0.95);

          const tram = this._createTram(corr, shuttlePath, segIndex, segT);
          if (k === 0 && carriedPax.length > 0) {
            const take = Math.min(TRAM_CAPACITY, carriedPax.length);
            tram._onboard = carriedPax.slice(0, take);
            tram.passengers = tram._onboard.length;
          }
          this._trams.push(tram);
        }
      }
    }
  }

  /**
   * Build a seamless closed cyclic path for a corridor:
   * - If loop: [p0, p1, ..., p_{m-1}, p0]
   * - If shuttle: [p0, p1, ..., p_{m-1}, p_{m-2}, ..., p1]
   * Wrapping cleanly modulo route.length gives continuous patrol without teleports.
   */
  _buildTramRoutePath(corr) {
    const p = corr.path;
    if (corr.isLoop) {
      return p.slice();
    }
    if (p.length === 2) {
      return [p[0], p[1]];
    }
    const out = p.slice();
    for (let i = p.length - 2; i >= 1; i--) {
      out.push(p[i]);
    }
    return out;
  }

  _createTram(corr, cyclePath, segIndex, segT) {
    const id = `tram-${this._nextTramId++}`;
    const tram = {
      id,
      kind: 'tram',
      corridorId: corr.id,
      lineLabel: corr.lineLabel,
      path: corr.path.slice(),
      _cyclePath: cyclePath,
      segIndex,
      segT,
      x: cyclePath[segIndex].gx + 0.5,
      y: cyclePath[segIndex].gy + 0.5,
      angle: 0,
      trailX: cyclePath[segIndex].gx + 0.5,
      trailY: cyclePath[segIndex].gy + 0.5,
      trailAngle: 0,
      tailX: cyclePath[segIndex].gx + 0.5,
      tailY: cyclePath[segIndex].gy + 0.5,
      tailAngle: 0,
      speedMps: 11.0,
      maxSpeedMps: 17.5,
      accelMps2: 0,
      braking: false,
      passengers: 0,
      capacity: TRAM_CAPACITY,
      dwellSec: 0,
      atStop: false,
      color: '#1A56B0',
      _lastStopKey: '',
      _onboard: [],
    };
    this._updateTramGeometry(tram);
    return tram;
  }

  /* -------------------------------------------------------------------------- */
  /* Traffic Signals & Transit Signal Priority (TSP)                            */
  /* -------------------------------------------------------------------------- */

  _getDeterministicSignalState(tile) {
    const sig = tile.signal;
    const cycleSec = Math.max(8, Number(sig.cycleSec) || 22);
    const nsRatio = clamp(Number(sig.nsRatio) || 0.5, 0.2, 0.8);
    const offsetSec = Number(sig.offsetSec) || 0;

    const nsTotal = cycleSec * nsRatio;
    const nsGreen = Math.max(2.0, nsTotal - AMBER_SEC);
    const ewTotal = cycleSec - nsTotal;
    const ewGreen = Math.max(2.0, ewTotal - AMBER_SEC);

    const t = (((this.simTimeSec + offsetSec) % cycleSec) + cycleSec) % cycleSec;

    if (t < nsGreen) {
      return { ns: 'green', ew: 'red', remainingSec: nsGreen - t, tspActive: false };
    }
    if (t < nsTotal) {
      return { ns: 'amber', ew: 'red', remainingSec: nsTotal - t, tspActive: false };
    }
    if (t < nsTotal + ewGreen) {
      return { ns: 'red', ew: 'green', remainingSec: nsTotal + ewGreen - t, tspActive: false };
    }
    return { ns: 'red', ew: 'amber', remainingSec: cycleSec - t, tspActive: false };
  }

  getSignalState(tile) {
    const resolved =
      tile && tile.signal
        ? tile
        : tile && Number.isInteger(tile.gx) && Number.isInteger(tile.gy)
          ? this.network.getTile(tile.gx, tile.gy)
          : null;

    if (!resolved || !resolved.signal || !resolved.signal.enabled) {
      return { ns: 'green', ew: 'green', remainingSec: 0, tspActive: false };
    }

    const key = tileKey(resolved.gx, resolved.gy);
    const tsp = this._signalTsp.get(key);
    if (tsp && tsp.mode !== 'idle') {
      return {
        ns: tsp.ns,
        ew: tsp.ew,
        remainingSec: Math.max(0, tsp.remainingSec),
        tspActive: true,
      };
    }

    return this._getDeterministicSignalState(resolved);
  }

  _detectApproachingTramAxis(gx, gy) {
    const cx = gx + 0.5;
    const cy = gy + 0.5;

    for (let i = 0; i < this._trams.length; i++) {
      const tr = this._trams[i];
      const dx = cx - tr.x;
      const dy = cy - tr.y;
      const dist = Math.hypot(dx, dy);
      if (dist > TSP_DETECT_TILES + 0.35) continue;

      const fx = Math.cos(tr.angle);
      const fy = Math.sin(tr.angle);
      // Tram is either on top of the intersection or moving toward it
      const dot = dx * fx + dy * fy;
      if (dist < 0.65 || (dist <= TSP_DETECT_TILES && dot > 0.15)) {
        return Math.abs(fy) > Math.abs(fx) ? 'ns' : 'ew';
      }
    }
    return null;
  }

  _updateSignalTsp(dt) {
    const intersections =
      typeof this.network.getIntersections === 'function'
        ? this.network.getIntersections()
        : [];
    const activeKeys = new Set();

    for (let i = 0; i < intersections.length; i++) {
      const tile = intersections[i];
      if (!tile || !tile.signal || !tile.signal.enabled) continue;

      const key = tileKey(tile.gx, tile.gy);
      activeKeys.add(key);

      const tspEnabled = Boolean(tile.signal.tsp || this.params.tspGlobal);
      const reqAxis = tspEnabled ? this._detectApproachingTramAxis(tile.gx, tile.gy) : null;
      const base = this._getDeterministicSignalState(tile);
      let st = this._signalTsp.get(key);

      if (!st) {
        if (!reqAxis) continue;
        st = {
          mode: 'idle',
          axis: reqAxis,
          ns: base.ns,
          ew: base.ew,
          timerSec: 0,
          holdSec: 0,
          remainingSec: 0,
        };
        this._signalTsp.set(key, st);
      }

      if (st.mode === 'idle') {
        if (!reqAxis) continue;
        st.axis = reqAxis;
        st.holdSec = 0;
        const other = reqAxis === 'ns' ? 'ew' : 'ns';

        if (base[reqAxis] === 'green') {
          st.mode = 'holding';
          st.ns = reqAxis === 'ns' ? 'green' : 'red';
          st.ew = reqAxis === 'ew' ? 'green' : 'red';
          st.remainingSec = Math.max(base.remainingSec, 3.0);
        } else if (base[other] === 'amber') {
          st.mode = 'clearing_to_tram';
          st.timerSec = Math.min(AMBER_SEC, Math.max(0.4, base.remainingSec));
          st.ns = base.ns;
          st.ew = base.ew;
          st.remainingSec = st.timerSec;
        } else {
          // Trigger realistic 2.2s amber clearance on opposing axis before giving green to tram
          st.mode = 'clearing_to_tram';
          st.timerSec = AMBER_SEC;
          st.ns = other === 'ns' ? 'amber' : 'red';
          st.ew = other === 'ew' ? 'amber' : 'red';
          st.remainingSec = st.timerSec;
        }
      } else if (st.mode === 'clearing_to_tram') {
        st.timerSec -= dt;
        st.remainingSec = Math.max(0, st.timerSec);
        if (st.timerSec <= 0) {
          st.mode = 'holding';
          st.holdSec = 0;
          st.ns = st.axis === 'ns' ? 'green' : 'red';
          st.ew = st.axis === 'ew' ? 'green' : 'red';
          st.remainingSec = 3.0;
        }
      } else if (st.mode === 'holding') {
        st.holdSec += dt;
        if (reqAxis === st.axis && st.holdSec < TSP_MAX_HOLD_SEC) {
          st.remainingSec = Math.max(1.5, TSP_MAX_HOLD_SEC - st.holdSec);
        } else {
          // Release cleanly back to deterministic cycle
          const baseNow = this._getDeterministicSignalState(tile);
          if (baseNow[st.axis] === 'green' || baseNow[st.axis] === 'amber') {
            st.mode = 'idle';
          } else {
            st.mode = 'clearing_release';
            st.timerSec = AMBER_SEC;
            st.ns = st.axis === 'ns' ? 'amber' : 'red';
            st.ew = st.axis === 'ew' ? 'amber' : 'red';
            st.remainingSec = st.timerSec;
          }
        }
      } else if (st.mode === 'clearing_release') {
        st.timerSec -= dt;
        st.remainingSec = Math.max(0, st.timerSec);
        if (st.timerSec <= 0) {
          st.mode = 'idle';
        }
      }
    }

    for (const key of Array.from(this._signalTsp.keys())) {
      if (!activeKeys.has(key)) {
        this._signalTsp.delete(key);
      }
    }
  }

  /* -------------------------------------------------------------------------- */
  /* Articulated VBZ Trams                                                      */
  /* -------------------------------------------------------------------------- */

  _isTerminalCycleSegment(cyclePath, segIndex) {
    const n = cyclePath.length;
    const cur = cyclePath[(segIndex % n + n) % n];
    const prev = cyclePath[((segIndex - 1) % n + n) % n];
    const next = cyclePath[((segIndex + 1) % n + n) % n];
    return cur.gx - prev.gx === -(next.gx - cur.gx) && cur.gy - prev.gy === -(next.gy - cur.gy);
  }

  _evalTramCycleSegment(cyclePath, segIndex, segT) {
    const n = cyclePath.length;
    const cur = cyclePath[(segIndex % n + n) % n];
    const prev = cyclePath[((segIndex - 1) % n + n) % n];
    const next = cyclePath[((segIndex + 1) % n + n) % n];

    const dxIn = cur.gx - prev.gx;
    const dyIn = cur.gy - prev.gy;
    const dxOut = next.gx - cur.gx;
    const dyOut = next.gy - cur.gy;

    const cx = cur.gx + 0.5;
    const cy = cur.gy + 0.5;
    const t = clamp(segT, 0, 1);

    // Terminal turnaround (prev === next on shuttle endpoint)
    if (dxOut === -dxIn && dyOut === -dyIn) {
      const p0x = cx - 0.5 * dxIn;
      const p0y = cy - 0.5 * dyIn;
      if (t <= 0.5) {
        const u = t * 2;
        return {
          x: p0x + (cx - p0x) * u,
          y: p0y + (cy - p0y) * u,
          angle: Math.atan2(dyIn, dxIn),
          lengthTiles: 1.0,
          isTerminal: true,
          dxIn,
          dyIn,
        };
      }
      const u = (t - 0.5) * 2;
      return {
        x: cx + (p0x - cx) * u,
        y: cy + (p0y - cy) * u,
        angle: Math.atan2(dyOut, dxOut),
        lengthTiles: 1.0,
        isTerminal: true,
        dxIn,
        dyIn,
      };
    }

    const rxIn = -dyIn;
    const ryIn = dxIn;
    const rxOut = -dyOut;
    const ryOut = dxOut;

    const p0x = cx - 0.5 * dxIn + TRAM_LANE_OFFSET * rxIn;
    const p0y = cy - 0.5 * dyIn + TRAM_LANE_OFFSET * ryIn;
    const p2x = cx + 0.5 * dxOut + TRAM_LANE_OFFSET * rxOut;
    const p2y = cy + 0.5 * dyOut + TRAM_LANE_OFFSET * ryOut;

    if (dxIn === dxOut && dyIn === dyOut) {
      return {
        x: p0x + (p2x - p0x) * t,
        y: p0y + (p2y - p0y) * t,
        angle: Math.atan2(dyIn, dxIn),
        lengthTiles: 1.0,
        isTerminal: false,
        dxIn,
        dyIn,
      };
    }

    // Smooth quadratic Bezier track curve
    const p1x = cx + TRAM_LANE_OFFSET * (rxIn + rxOut);
    const p1y = cy + TRAM_LANE_OFFSET * (ryIn + ryOut);
    const omt = 1 - t;
    const x = omt * omt * p0x + 2 * omt * t * p1x + t * t * p2x;
    const y = omt * omt * p0y + 2 * omt * t * p1y + t * t * p2y;
    const vx = 2 * omt * (p1x - p0x) + 2 * t * (p2x - p1x);
    const vy = 2 * omt * (p1y - p0y) + 2 * t * (p2y - p1y);

    return {
      x,
      y,
      angle: Math.atan2(vy, vx),
      lengthTiles: 0.785,
      isTerminal: false,
      dxIn,
      dyIn,
    };
  }

  _walkTramCycle(cycle, segIndex, segT, deltaTiles) {
    const n = cycle.length;
    let idx = segIndex;
    let t = segT;
    let rem = deltaTiles;
    let guard = 0;

    while (Math.abs(rem) > 1e-4 && guard < 6) {
      guard++;
      const seg = this._evalTramCycleSegment(cycle, idx, t);
      if (seg.isTerminal) {
        // Stay cleanly on the stub track without reversing past the terminal buffer stop
        const headingX = t <= 0.5 ? seg.dxIn : -seg.dxIn;
        const headingY = t <= 0.5 ? seg.dyIn : -seg.dyIn;
        const rawX = seg.x + headingX * rem;
        const rawY = seg.y + headingY * rem;
        const cur = cycle[(idx % n + n) % n];
        const cx = cur.gx + 0.5;
        const cy = cur.gy + 0.5;
        // Project onto incoming rail axis (from entry edge -0.5 to buffer +0.5)
        const along = (rawX - cx) * seg.dxIn + (rawY - cy) * seg.dyIn;
        if (along >= -0.5) {
          const clampedAlong = clamp(along, -0.5, 0.34);
          return {
            x: cx + seg.dxIn * clampedAlong,
            y: cy + seg.dyIn * clampedAlong,
            angle: Math.atan2(headingY, headingX),
          };
        }
        // Exited back onto the neighbor track tile
        const spill = -0.5 - along;
        if (t <= 0.5) {
          idx = (idx - 1 + n) % n;
          t = 1.0;
          rem = -spill;
        } else {
          idx = (idx + 1) % n;
          t = 0.0;
          rem = spill;
        }
        continue;
      }

      if (rem > 0) {
        const avail = (1 - t) * seg.lengthTiles;
        if (avail >= rem) {
          t += rem / seg.lengthTiles;
          rem = 0;
        } else {
          rem -= avail;
          idx = (idx + 1) % n;
          t = 0.0;
        }
      } else {
        const need = -rem;
        const avail = t * seg.lengthTiles;
        if (avail >= need) {
          t -= need / seg.lengthTiles;
          rem = 0;
        } else {
          rem += avail;
          idx = (idx - 1 + n) % n;
          t = 1.0;
        }
      }
    }

    const pt = this._evalTramCycleSegment(cycle, idx, t);
    return { x: pt.x, y: pt.y, angle: pt.angle };
  }

  _updateTramGeometry(tram) {
    const cycle = tram._cyclePath;
    if (!cycle || cycle.length < 2) return;

    const front = this._walkTramCycle(cycle, tram.segIndex, tram.segT, TRAM_HALF_SPACING_TILES);
    const rear = this._walkTramCycle(cycle, tram.segIndex, tram.segT, -TRAM_HALF_SPACING_TILES);

    tram.x = front.x;
    tram.y = front.y;
    tram.angle = front.angle;
    tram.trailX = rear.x;
    tram.trailY = rear.y;
    tram.trailAngle = rear.angle;
    tram.tailX = rear.x;
    tram.tailY = rear.y;
    tram.tailAngle = rear.angle;
    tram.segments = [
      { x: front.x, y: front.y, angle: front.angle },
      { x: rear.x, y: rear.y, angle: rear.angle },
    ];
  }

  _processTramStopExchange(tram, stopTile) {
    const sKey = tileKey(stopTile.gx, stopTile.gy);
    const corr = this._corridors.find((c) => c.id === tram.corridorId);

    // 1. Alight passengers bound for this stop (or orphaned from deleted stop)
    const remaining = [];
    for (let i = 0; i < tram._onboard.length; i++) {
      const pax = tram._onboard[i];
      if (pax.destKey === sKey || !corr || !corr.stopKeys.has(pax.destKey)) {
        const travelSec = Math.max(6, this.simTimeSec - pax.spawnTimeSec);
        this._recordCompletedTrip(true, travelSec);
      } else {
        remaining.push(pax);
      }
    }
    tram._onboard = remaining;

    // 2. Board waiting passengers at this stop whose destination is served by this corridor
    const queue = this._stopQueues.get(sKey);
    if (queue && queue.length > 0 && corr) {
      const kept = [];
      for (let i = 0; i < queue.length; i++) {
        const pax = queue[i];
        if (
          tram._onboard.length < tram.capacity &&
          corr.stopKeys.has(pax.destKey) &&
          pax.destKey !== sKey
        ) {
          tram._onboard.push(pax);
        } else {
          kept.push(pax);
        }
      }
      this._stopQueues.set(sKey, kept);
      stopTile.waitingPassengers = kept.length;
    } else {
      stopTile.waitingPassengers = queue ? queue.length : 0;
    }

    tram.passengers = tram._onboard.length;
  }

  _updateTrams(dt) {
    let topologyDirty = false;

    for (let i = 0; i < this._trams.length; i++) {
      const tram = this._trams[i];
      const cycle = tram._cyclePath;
      if (!cycle || cycle.length < 2) {
        topologyDirty = true;
        continue;
      }

      const n = cycle.length;
      const curPt = cycle[tram.segIndex];
      const nextIdx = (tram.segIndex + 1) % n;
      const nextPt = cycle[nextIdx];

      if (!this.network.isTramTrack(curPt.gx, curPt.gy) || !this.network.isTramTrack(nextPt.gx, nextPt.gy)) {
        topologyDirty = true;
        continue;
      }

      const curTile = this.network.getTile(curPt.gx, curPt.gy);
      const nextTile = this.network.getTile(nextPt.gx, nextPt.gy);
      const curKey = tileKey(curPt.gx, curPt.gy);

      // Handle stop dwell timer
      if (tram.dwellSec > 0) {
        tram.dwellSec = Math.max(0, tram.dwellSec - dt);
        tram.speedMps = 0;
        tram.accelMps2 = 0;
        tram.braking = false;
        tram.atStop = tram.dwellSec > 0;
        this._updateTramGeometry(tram);
        continue;
      }

      tram.atStop = false;
      const segInfo = this._evalTramCycleSegment(cycle, tram.segIndex, tram.segT);
      const segLenM = segInfo.lengthTiles * TILE_METERS;

      let bestAccel = computeIdmAccel(
        tram.speedMps,
        tram.maxSpeedMps,
        2.1,
        2.6,
        1.4,
        8.0,
        null,
        0
      );

      let mustHold = false;

      // 1. Brake smoothly for an upcoming tramstop (if not already served on this visit)
      if (curTile && curTile.type === 'tramstop' && tram._lastStopKey !== curKey) {
        const stopT = 0.5;
        const distToStopM = (stopT - tram.segT) * segLenM;
        if ((tram.segT >= 0.44 && tram.segT <= 0.66) || (distToStopM <= 3.5 && distToStopM >= -8.0)) {
          tram.segT = stopT;
          tram.speedMps = 0;
          tram.accelMps2 = 0;
          tram.braking = false;
          tram.dwellSec = TRAM_DWELL_SEC;
          tram.atStop = true;
          tram._lastStopKey = curKey;
          this._processTramStopExchange(tram, curTile);
          this._updateTramGeometry(tram);
          continue;
        }
        if (distToStopM > 0) {
          const aStop = computeIdmAccel(
            tram.speedMps,
            tram.maxSpeedMps,
            2.4,
            2.8,
            0.85,
            0.5,
            distToStopM + 2.5,
            tram.speedMps
          );
          if (aStop < bestAccel) bestAccel = aStop;
        }
      } else if (nextTile && nextTile.type === 'tramstop') {
        const distToStopM = (1.0 - tram.segT) * segLenM + 0.5 * TILE_METERS;
        if (distToStopM < 55) {
          const aStop = computeIdmAccel(
            tram.speedMps,
            tram.maxSpeedMps,
            2.4,
            2.8,
            0.9,
            0.5,
            distToStopM + 2.5,
            tram.speedMps
          );
          if (aStop < bestAccel) bestAccel = aStop;
        }
      }

      // 2. Respect traffic signals on next tile (unless TSP granted green)
      if (nextTile && nextTile.signal && nextTile.signal.enabled && tram.segT < STOP_LINE_T + 0.04) {
        const dx = nextPt.gx - curPt.gx;
        const dy = nextPt.gy - curPt.gy;
        const axis = dy !== 0 ? 'ns' : 'ew';
        const sigState = this.getSignalState(nextTile);
        const phase = sigState[axis];
        const distStopM = (STOP_LINE_T - tram.segT) * segLenM;

        if (phase === 'red' || (phase === 'amber' && distStopM > 4.5)) {
          if (distStopM <= 0.8) {
            mustHold = true;
            bestAccel = Math.min(bestAccel, -3.0);
          } else {
            const aSig = computeIdmAccel(
              tram.speedMps,
              tram.maxSpeedMps,
              2.1,
              2.8,
              1.1,
              1.5,
              distStopM,
              tram.speedMps
            );
            if (aSig < bestAccel) bestAccel = aSig;
          }
        }
      }

      // 3. Keep safe headway behind any same-direction tram on the same corridor
      for (let j = 0; j < this._trams.length; j++) {
        if (i === j) continue;
        const other = this._trams[j];
        if (other.corridorId !== tram.corridorId) continue;

        const segDelta = ((other.segIndex - tram.segIndex) % n + n) % n;
        if (segDelta === 0 && other.segT > tram.segT) {
          const gapM = (other.segT - tram.segT) * segLenM - 34;
          const aFollow = computeIdmAccel(
            tram.speedMps,
            tram.maxSpeedMps,
            2.1,
            2.6,
            1.5,
            10.0,
            Math.max(1.0, gapM),
            tram.speedMps - other.speedMps
          );
          if (aFollow < bestAccel) bestAccel = aFollow;
        } else if (segDelta === 1 || segDelta === 2) {
          const gapM = (1 - tram.segT + (segDelta - 1) + other.segT) * TILE_METERS - 34;
          if (gapM < 75) {
            const aFollow = computeIdmAccel(
              tram.speedMps,
              tram.maxSpeedMps,
              2.1,
              2.6,
              1.5,
              10.0,
              Math.max(1.0, gapM),
              tram.speedMps - other.speedMps
            );
            if (aFollow < bestAccel) bestAccel = aFollow;
          }
        }
      }

      const prevV = tram.speedMps;
      let nextV = mustHold ? 0 : clamp(prevV + bestAccel * dt, 0, tram.maxSpeedMps);
      const distM = 0.5 * (prevV + nextV) * dt;

      tram.accelMps2 = bestAccel;
      tram.speedMps = nextV;
      tram.braking = bestAccel < -1.2 || (mustHold && nextV < 0.3);

      let nextSegT = tram.segT + distM / Math.max(10, segLenM);
      if (mustHold && nextSegT > STOP_LINE_T) {
        nextSegT = STOP_LINE_T;
        tram.speedMps = 0;
      }

      if (nextSegT >= 1.0) {
        const overflowM = (nextSegT - 1.0) * segLenM;
        tram.segIndex = nextIdx;
        const newSeg = this._evalTramCycleSegment(cycle, tram.segIndex, 0);
        tram.segT = clamp(overflowM / Math.max(10, newSeg.lengthTiles * TILE_METERS), 0, 0.99);

        // Reset stop latch once we leave the previous stop tile
        const newKey = tileKey(cycle[tram.segIndex].gx, cycle[tram.segIndex].gy);
        if (newKey !== tram._lastStopKey) {
          tram._lastStopKey = '';
        }
      } else {
        tram.segT = nextSegT;
      }

      this._updateTramGeometry(tram);
    }

    if (topologyDirty) {
      this._refreshNetworkTopology(true);
    }
  }

  /* -------------------------------------------------------------------------- */
  /* Microscopic IDM Vehicles                                                   */
  /* -------------------------------------------------------------------------- */

  _buildTileBuckets() {
    const buckets = new Map();
    for (let i = 0; i < this._cars.length; i++) {
      const car = this._cars[i];
      const pt = car.path[car.segIndex];
      if (!pt) continue;
      const k = tileKey(pt.gx, pt.gy);
      let list = buckets.get(k);
      if (!list) {
        list = [];
        buckets.set(k, list);
      }
      list.push(car);
    }
    return buckets;
  }

  _findLeadingObstacle(car, segInfo, buckets) {
    const curPt = car.path[car.segIndex];
    const nextPt = car.segIndex + 1 < car.path.length ? car.path[car.segIndex + 1] : null;
    const segLenM = segInfo.lengthTiles * TILE_METERS;

    const fx = Math.cos(car.angle);
    const fy = Math.sin(car.angle);
    const rx = -fy;
    const ry = fx;

    let minGapM = Infinity;
    let leaderSpeed = 0;

    const checkCandidate = (other, otherLenM, isSameTile) => {
      if (other === car) return;
      const dx = other.x - car.x;
      const dy = other.y - car.y;
      const distTiles = Math.hypot(dx, dy);
      if (distTiles > 1.65) return;

      const angleDiff = angleDiffAbs(car.angle, other.angle);
      const sameHeading = angleDiff < 1.15;

      // Exact same segment path lane check
      if (
        isSameTile &&
        other.path &&
        other.segIndex < other.path.length &&
        car.path[car.segIndex].gx === other.path[other.segIndex].gx &&
        car.path[car.segIndex].gy === other.path[other.segIndex].gy
      ) {
        const carNext = nextPt;
        const otherNext = other.segIndex + 1 < other.path.length ? other.path[other.segIndex + 1] : null;
        if (
          carNext &&
          otherNext &&
          carNext.gx === otherNext.gx &&
          carNext.gy === otherNext.gy &&
          sameHeading
        ) {
          if (other.segT > car.segT + 0.001) {
            const centerDistM = (other.segT - car.segT) * segLenM;
            const netGap = centerDistM - 0.5 * (car._lengthM + otherLenM);
            if (netGap < minGapM) {
              minGapM = netGap;
              leaderSpeed = other.speedMps;
            }
          }
          return;
        }
      }

      // Transition from current tile to next tile (exact lane continuation)
      if (
        !isSameTile &&
        nextPt &&
        other.path &&
        other.segIndex > 0 &&
        other.path[other.segIndex - 1].gx === curPt.gx &&
        other.path[other.segIndex - 1].gy === curPt.gy &&
        other.path[other.segIndex].gx === nextPt.gx &&
        other.path[other.segIndex].gy === nextPt.gy
      ) {
        const otherSegInfo = evalVehicleSegment(this.network, other.path, other.segIndex, other.segT, LANE_OFFSET);
        const centerDistM =
          (1 - car.segT) * segLenM + other.segT * otherSegInfo.lengthTiles * TILE_METERS;
        const netGap = centerDistM - 0.5 * (car._lengthM + otherLenM);
        if (netGap < minGapM) {
          minGapM = netGap;
          leaderSpeed = other.speedMps;
        }
        return;
      }

      // General forward cone check (roundabout circulation, merges, shared tram tracks)
      const fwdTiles = dx * fx + dy * fy;
      const latTiles = Math.abs(dx * rx + dy * ry);
      if (fwdTiles <= 0.03) return;

      const latLimit = segInfo.isRoundabout ? 0.28 : 0.23;
      if (latTiles < latLimit && (sameHeading || (segInfo.isRoundabout && angleDiff < 1.55))) {
        const netGap = fwdTiles * TILE_METERS - 0.5 * (car._lengthM + otherLenM);
        if (netGap < minGapM) {
          minGapM = netGap;
          leaderSpeed = other.speedMps;
        }
      }
    };

    // 1. Check vehicles on current tile
    const curBucket = buckets.get(tileKey(curPt.gx, curPt.gy));
    if (curBucket) {
      for (let i = 0; i < curBucket.length; i++) {
        const other = curBucket[i];
        checkCandidate(other, other._lengthM, true);
      }
    }

    // 2. Check vehicles on next tile
    if (nextPt) {
      const nextBucket = buckets.get(tileKey(nextPt.gx, nextPt.gy));
      if (nextBucket) {
        for (let i = 0; i < nextBucket.length; i++) {
          const other = nextBucket[i];
          checkCandidate(other, other._lengthM, false);
        }
      }
    }

    // 3. Check VBZ Trams sharing road/tram tiles ahead in same direction
    for (let i = 0; i < this._trams.length; i++) {
      const tr = this._trams[i];
      const dx = tr.x - car.x;
      const dy = tr.y - car.y;
      if (dx * dx + dy * dy > 2.5) continue;

      const angleDiff = angleDiffAbs(car.angle, tr.angle);
      if (angleDiff < 0.75) {
        // Check both articulated rear and front segments of the tram
        const pts = [
          { x: tr.x, y: tr.y },
          { x: tr.trailX, y: tr.trailY },
        ];
        for (let s = 0; s < pts.length; s++) {
          const sdx = pts[s].x - car.x;
          const sdy = pts[s].y - car.y;
          const fwd = sdx * fx + sdy * fy;
          const lat = Math.abs(sdx * rx + sdy * ry);
          if (fwd > 0.05 && lat < 0.27) {
            const netGap = fwd * TILE_METERS - 0.5 * (car._lengthM + 18.0);
            if (netGap < minGapM) {
              minGapM = netGap;
              leaderSpeed = tr.speedMps;
            }
          }
        }
      }
    }

    if (!Number.isFinite(minGapM)) {
      return null;
    }
    return { gapM: minGapM, speedMps: leaderSpeed };
  }

  _hasRoundaboutConflict(car, nextPt, buckets) {
    const rbBucket = buckets.get(tileKey(nextPt.gx, nextPt.gy));
    if (!rbBucket || rbBucket.length === 0) return false;

    const curPt = car.path[car.segIndex];
    const dxIn = nextPt.gx - curPt.gx;
    const dyIn = nextPt.gy - curPt.gy;
    const rxIn = -dyIn;
    const ryIn = dxIn;

    const cx = nextPt.gx + 0.5;
    const cy = nextPt.gy + 0.5;
    const entryX = cx - 0.5 * dxIn + LANE_OFFSET * rxIn;
    const entryY = cy - 0.5 * dyIn + LANE_OFFSET * ryIn;
    const entryTheta = Math.atan2(entryY - cy, entryX - cx);

    for (let i = 0; i < rbBucket.length; i++) {
      const other = rbBucket[i];
      if (other === car) continue;
      // Only yield to vehicles actively circulating inside the roundabout (not already exiting)
      if (other.segT > 0.84) continue;

      // Check 65-degree counter-clockwise upstream sector approaching our entry point
      const otherTheta = Math.atan2(other.y - cy, other.x - cx);
      let upstreamDelta = otherTheta - entryTheta;
      while (upstreamDelta < 0) upstreamDelta += Math.PI * 2;
      while (upstreamDelta >= Math.PI * 2) upstreamDelta -= Math.PI * 2;

      // Since traffic circulates by decreasing theta, upstream vehicles have theta GREATER than entryTheta
      if (upstreamDelta > 0.03 && upstreamDelta < 1.15) {
        return true;
      }

      // Immediate safety bubble right at entry threshold
      const dEntry = Math.hypot(other.x - entryX, other.y - entryY);
      if (dEntry < 0.28) {
        return true;
      }
    }

    return false;
  }

  _tryRerouteVehicle(car) {
    const curPt = car.path[car.segIndex];
    if (!curPt || !this.network.isDrivable(curPt.gx, curPt.gy)) {
      return false;
    }

    let goalPt = car.goal;
    if (!goalPt || !this.network.isDrivable(goalPt.gx, goalPt.gy)) {
      // Pick any reachable work access tile if original destination was erased
      const workList = this._zoneCache.work;
      if (workList.length === 0) return false;
      const pick = workList[Math.floor(this._rng() * workList.length)];
      goalPt = pick.access[0];
    }

    const newPath = this.network.findPathAStar(curPt, goalPt, {
      mode: 'car',
      avoidCongestion: true,
    });
    if (!newPath || newPath.length < 2) {
      return false;
    }

    car.path = newPath;
    car.segIndex = 0;
    car.segT = clamp(car.segT, 0.05, 0.75);
    car.goal = goalPt;
    car.waitSec = 0;
    car._reroutes = (car._reroutes || 0) + 1;
    return true;
  }

  _updateVehicles(dt) {
    const buckets = this._buildTileBuckets();
    const survivors = [];

    for (let i = 0; i < this._cars.length; i++) {
      const car = this._cars[i];
      car.tripTimeSec += dt;

      const curPt = car.path[car.segIndex];
      const nextPt = car.segIndex + 1 < car.path.length ? car.path[car.segIndex + 1] : null;

      // Handle live road erasure gracefully
      if (!curPt || !this.network.isDrivable(curPt.gx, curPt.gy)) {
        continue;
      }
      if (nextPt && !this.network.isDrivable(nextPt.gx, nextPt.gy)) {
        if (!this._tryRerouteVehicle(car)) {
          continue;
        }
      }

      const safeCurPt = car.path[car.segIndex];
      const safeNextPt = car.segIndex + 1 < car.path.length ? car.path[car.segIndex + 1] : null;
      const segInfo = evalVehicleSegment(this.network, car.path, car.segIndex, car.segT, LANE_OFFSET);
      const segLenM = segInfo.lengthTiles * TILE_METERS;

      // Effective desired speed (slower inside roundabouts and sharp 90 degree turns)
      let desiredV0 = car.maxSpeedMps;
      if (segInfo.isRoundabout) {
        desiredV0 = Math.min(desiredV0, ROUNDABOUT_DESIGN_SPEED_MPS);
      } else if (segInfo.isTurn) {
        desiredV0 = Math.min(desiredV0, car.maxSpeedMps * 0.78);
      }

      const aMax = car._aMax;
      const b = car._b;
      const T = car._headwayT;
      const s0 = car._s0;

      // 1. Free-flow acceleration
      let accel = computeIdmAccel(car.speedMps, desiredV0, aMax, b, T, s0, null, 0);
      let blockedBySignal = false;
      let signalCycleSec = 22;
      let holdLineT = null;

      // 2. Leading vehicle or shared-track tram (true IDM)
      const leader = this._findLeadingObstacle(car, segInfo, buckets);
      if (leader) {
        const aLeader = computeIdmAccel(
          car.speedMps,
          desiredV0,
          aMax,
          b,
          T,
          s0,
          leader.gapM,
          car.speedMps - leader.speedMps
        );
        if (aLeader < accel) {
          accel = aLeader;
        }
      }

      // 3. Signalized intersection stop line
      if (safeNextPt && car.segT < STOP_LINE_T + 0.03) {
        const nextTile = this.network.getTile(safeNextPt.gx, safeNextPt.gy);
        if (nextTile && nextTile.signal && nextTile.signal.enabled) {
          const dx = safeNextPt.gx - safeCurPt.gx;
          const dy = safeNextPt.gy - safeCurPt.gy;
          const axis = dy !== 0 ? 'ns' : 'ew';
          const sigState = this.getSignalState(nextTile);
          const phase = sigState[axis];
          signalCycleSec = Math.max(8, Number(nextTile.signal.cycleSec) || 22);

          const distStopM = (STOP_LINE_T - car.segT) * segLenM;
          const comfortableStopDist = (car.speedMps * car.speedMps) / (2 * b);
          const mustStop =
            phase === 'red' ||
            (phase === 'amber' && distStopM > 4.0 && comfortableStopDist <= distStopM + 3.5);

          if (mustStop) {
            blockedBySignal = true;
            if (distStopM <= 0.6) {
              holdLineT = STOP_LINE_T;
              accel = Math.min(accel, -2.5);
            } else {
              const aSig = computeIdmAccel(
                car.speedMps,
                desiredV0,
                aMax,
                b,
                1.0,
                1.4,
                distStopM,
                car.speedMps
              );
              if (aSig < accel) accel = aSig;
              if (distStopM < 3.0) holdLineT = STOP_LINE_T;
            }
          }
        } else if (nextTile && nextTile.type === 'roundabout' && car.segT < YIELD_LINE_T + 0.03) {
          // 4. Swiss roundabout yield rule (Vortritt im Kreisel)
          if (this._hasRoundaboutConflict(car, safeNextPt, buckets)) {
            const distYieldM = (YIELD_LINE_T - car.segT) * segLenM;
            if (distYieldM <= 0.6) {
              holdLineT = YIELD_LINE_T;
              accel = Math.min(accel, -2.2);
            } else {
              const aYield = computeIdmAccel(
                car.speedMps,
                desiredV0,
                aMax,
                b,
                1.0,
                1.4,
                distYieldM,
                car.speedMps
              );
              if (aYield < accel) accel = aYield;
              if (distYieldM < 3.0) holdLineT = YIELD_LINE_T;
            }
          }
        }
      }

      // Integrate IDM kinematics
      const prevV = car.speedMps;
      let nextV = clamp(prevV + accel * dt, 0, desiredV0);
      if (holdLineT !== null && car.segT >= holdLineT - 0.01) {
        nextV = 0;
      }

      const distM = 0.5 * (prevV + nextV) * dt;
      car.accelMps2 = accel;
      car.speedMps = nextV;
      car.braking = accel < -1.2 || (nextV < 0.4 && (blockedBySignal || holdLineT !== null));

      if (nextV < 0.5) {
        car.waitSec += dt;
      } else if (nextV > 2.2) {
        car.waitSec = Math.max(0, car.waitSec - dt * 2.5);
      }

      // Anti-deadlock safeguard (> 18s non-signal gridlock)
      const deadlockThreshold = blockedBySignal ? Math.max(24, signalCycleSec + 6) : 18.0;
      if (car.waitSec > deadlockThreshold) {
        if ((car._reroutes || 0) < 1 && this._tryRerouteVehicle(car)) {
          const reroutedSeg = evalVehicleSegment(
            this.network,
            car.path,
            car.segIndex,
            car.segT,
            LANE_OFFSET
          );
          car.x = reroutedSeg.x;
          car.y = reroutedSeg.y;
          car.angle = reroutedSeg.angle;
          survivors.push(car);
        }
        // Otherwise cleanly despawn to guarantee zero permanent freeze
        continue;
      }

      // Advance along path
      let nextSegT = car.segT + distM / Math.max(10, segLenM);
      if (holdLineT !== null && nextSegT > holdLineT) {
        nextSegT = holdLineT;
        car.speedMps = 0;
      }

      let finished = false;
      while (nextSegT >= 1.0) {
        const overflowM = (nextSegT - 1.0) * segLenM;
        car.segIndex += 1;
        if (car.segIndex >= car.path.length) {
          finished = true;
          break;
        }
        const newSeg = evalVehicleSegment(this.network, car.path, car.segIndex, 0, LANE_OFFSET);
        nextSegT = overflowM / Math.max(10, newSeg.lengthTiles * TILE_METERS);
      }

      if (finished) {
        this._recordCompletedTrip(false, car.tripTimeSec);
        continue;
      }

      car.segT = clamp(nextSegT, 0, 0.999);
      const updated = evalVehicleSegment(this.network, car.path, car.segIndex, car.segT, LANE_OFFSET);
      car.x = updated.x;
      car.y = updated.y;
      car.angle = updated.angle;

      survivors.push(car);
    }

    this._cars = survivors;
  }

  /* -------------------------------------------------------------------------- */
  /* Multi-Modal Commuter Choice & Vehicle Spawning                             */
  /* -------------------------------------------------------------------------- */

  _findNearbyStopOnActiveCorridor(gx, gy) {
    const matches = [];
    for (let i = 0; i < this._corridors.length; i++) {
      const corr = this._corridors[i];
      const hasTram = this._trams.some((tr) => tr.corridorId === corr.id);
      if (!hasTram) continue;

      let bestStop = null;
      let bestDist = Infinity;
      for (let j = 0; j < corr.stops.length; j++) {
        const st = corr.stops[j];
        const dist = Math.abs(st.gx - gx) + Math.abs(st.gy - gy);
        if (dist <= TRAM_STOP_RADIUS_MANHATTAN && dist < bestDist) {
          bestDist = dist;
          bestStop = st;
        }
      }
      if (bestStop) {
        matches.push({ corridorId: corr.id, stop: bestStop, dist: bestDist });
      }
    }
    return matches;
  }

  _findConnectedTransitStops(resZone, workZone) {
    if (this._corridors.length === 0 || this._trams.length === 0) return null;

    const origMatches = this._findNearbyStopOnActiveCorridor(resZone.gx, resZone.gy);
    if (origMatches.length === 0) return null;

    const destMatches = this._findNearbyStopOnActiveCorridor(workZone.gx, workZone.gy);
    if (destMatches.length === 0) return null;

    let bestPair = null;
    let bestWalk = Infinity;

    for (let i = 0; i < origMatches.length; i++) {
      for (let j = 0; j < destMatches.length; j++) {
        if (origMatches[i].corridorId !== destMatches[j].corridorId) continue;
        if (origMatches[i].stop.key === destMatches[j].stop.key) continue;

        const walk = origMatches[i].dist + destMatches[j].dist;
        if (walk < bestWalk) {
          bestWalk = walk;
          bestPair = {
            corridorId: origMatches[i].corridorId,
            originStop: origMatches[i].stop,
            destStop: destMatches[j].stop,
            walkDist: walk,
          };
        }
      }
    }

    return bestPair;
  }

  _isSpawnTileClear(gx, gy) {
    const cx = gx + 0.5;
    const cy = gy + 0.5;
    for (let i = 0; i < this._cars.length; i++) {
      const c = this._cars[i];
      if (Math.hypot(c.x - cx, c.y - cy) < 0.52) {
        return false;
      }
    }
    return true;
  }

  _spawnCommuter(initialProgressFrac) {
    const pairs = this._zoneCache.reachablePairs;
    if (pairs.length === 0) return false;

    // Round-robin across residential zones for balanced benchmark demand
    const entry = pairs[this._resCursor % pairs.length];
    this._resCursor = (this._resCursor + 1) % pairs.length;

    const resZone = entry.res;
    const workZone = entry.targets[Math.floor(this._rng() * entry.targets.length)];

    // Multi-modal choice: check if a connected VBZ Tram corridor serves both origin and destination
    const transitOption = this._findConnectedTransitStops(resZone, workZone);
    if (transitOption && initialProgressFrac === 0) {
      const freqBonus = (this.params.tramFrequency - 1) * 0.085;
      const congestionBonus = clamp(this._congestionEma / 100, 0, 1) * 0.22;
      const tspBonus = this.params.tspGlobal ? 0.04 : 0;
      const transitProb = clamp(0.35 + freqBonus + congestionBonus + tspBonus, 0.35, 0.80);

      if (this._rng() < transitProb) {
        const stopTile = this.network.getTile(
          transitOption.originStop.gx,
          transitOption.originStop.gy
        );
        if (stopTile && stopTile.type === 'tramstop') {
          const sKey = transitOption.originStop.key;
          let queue = this._stopQueues.get(sKey);
          if (!queue) {
            queue = [];
            this._stopQueues.set(sKey, queue);
          }
          if (queue.length < MAX_WAITING_PER_STOP) {
            queue.push({
              destKey: transitOption.destStop.key,
              spawnTimeSec: this.simTimeSec,
            });
            stopTile.waitingPassengers = queue.length;
            return true;
          }
        }
      }
    }

    // Otherwise spawn an IDM road vehicle
    if (this._cars.length >= MAX_ACTIVE_VEHICLES) return false;

    const startRoad = resZone.access[Math.floor(this._rng() * resZone.access.length)];
    const goalRoad = workZone.access[Math.floor(this._rng() * workZone.access.length)];

    if (initialProgressFrac === 0 && !this._isSpawnTileClear(startRoad.gx, startRoad.gy)) {
      return false;
    }

    const path = this.network.findPathAStar(startRoad, goalRoad, {
      mode: 'car',
      avoidCongestion: true,
    });
    if (!path || path.length < 2) return false;

    const isDelivery = this._rng() < 0.12;
    const kind = isDelivery ? 'delivery' : 'car';
    const maxSpeedMps = isDelivery
      ? 16.5 + this._rng() * 2.5
      : 20.5 + this._rng() * 4.0;

    const segIndex = initialProgressFrac > 0
      ? clamp(Math.floor(initialProgressFrac * (path.length - 1)), 0, path.length - 2)
      : 0;
    const segT = initialProgressFrac > 0 ? 0.25 + this._rng() * 0.45 : 0.12;

    const initSeg = evalVehicleSegment(this.network, path, segIndex, segT, LANE_OFFSET);

    // Avoid overlapping an already-seeded vehicle
    if (initialProgressFrac > 0) {
      for (let i = 0; i < this._cars.length; i++) {
        if (Math.hypot(this._cars[i].x - initSeg.x, this._cars[i].y - initSeg.y) < 0.55) {
          return false;
        }
      }
    }

    const palette = isDelivery ? DELIVERY_COLORS : CAR_COLORS;
    const color = palette[Math.floor(this._rng() * palette.length)];

    const car = {
      id: `car-${this._nextVehicleId++}`,
      kind,
      path,
      segIndex,
      segT,
      x: initSeg.x,
      y: initSeg.y,
      angle: initSeg.angle,
      speedMps: initialProgressFrac > 0 ? maxSpeedMps * 0.55 : maxSpeedMps * 0.4,
      maxSpeedMps,
      accelMps2: 0,
      braking: false,
      waitSec: 0,
      tripTimeSec: initialProgressFrac > 0 ? segIndex * 2.8 : 0,
      color,
      origin: { gx: startRoad.gx, gy: startRoad.gy },
      goal: { gx: goalRoad.gx, gy: goalRoad.gy },
      _lengthM: isDelivery ? 16.5 : 14.0,
      _aMax: isDelivery ? 3.0 : 3.8,
      _b: isDelivery ? 3.4 : 4.0,
      _headwayT: isDelivery ? 1.3 : 1.15,
      _s0: 6.0,
      _reroutes: 0,
    };

    this._cars.push(car);
    return true;
  }

  _seedInitialTraffic() {
    const pairCount = this._zoneCache.reachablePairs.length;
    if (pairCount === 0) return;

    // Seed a light distributed initial wave across routes before the 26s physics pre-warm
    const seedCount = clamp(Math.round(pairCount * 1.4), 6, 16);
    for (let i = 0; i < seedCount; i++) {
      const progressFrac = 0.15 + (i / seedCount) * 0.55;
      this._spawnCommuter(progressFrac);
    }

    // Seed initial waiting passengers at stops on active tram corridors so first tram boards immediately
    for (let i = 0; i < this._corridors.length; i++) {
      const corr = this._corridors[i];
      if (corr.stops.length < 2) continue;
      for (let s = 0; s < corr.stops.length; s++) {
        const orig = corr.stops[s];
        const dest = corr.stops[(s + 1) % corr.stops.length];
        const tile = this.network.getTile(orig.gx, orig.gy);
        if (!tile) continue;

        const q = [];
        const initialPax = 3 + Math.floor(this._rng() * 4);
        for (let p = 0; p < initialPax; p++) {
          q.push({ destKey: dest.key, spawnTimeSec: 0 });
        }
        this._stopQueues.set(orig.key, q);
        tile.waitingPassengers = q.length;
      }
    }
  }

  _updateCommuterSpawning(dt) {
    if (this._zoneCache.reachablePairs.length === 0) return;

    const baseRate = Number(this.scenarioMeta && this.scenarioMeta.demandRate) || 1.0;
    const spawnsPerSec = baseRate * this.params.demandScale * 1.15;
    this._spawnAccum += spawnsPerSec * dt;

    let attempts = 0;
    while (this._spawnAccum >= 1.0 && attempts < 4) {
      this._spawnAccum -= 1.0;
      this._spawnCommuter(0);
      attempts++;
    }
    if (this._spawnAccum > 3.0) {
      this._spawnAccum = 3.0;
    }
  }

  /* -------------------------------------------------------------------------- */
  /* Congestion Field, Rolling Telemetry & History                              */
  /* -------------------------------------------------------------------------- */

  _updateCongestionField(dt) {
    const tileStats = new Map();

    for (let i = 0; i < this._cars.length; i++) {
      const car = this._cars[i];
      const pt = car.path[car.segIndex];
      if (!pt) continue;
      const tile = this.network.getTile(pt.gx, pt.gy);
      const k = tileKey(pt.gx, pt.gy);
      let entry = tileStats.get(k);
      if (!entry) {
        entry = { sumRatio: 0, count: 0 };
        tileStats.set(k, entry);
      }
      const refFreeSpeed =
        tile && tile.type === 'roundabout'
          ? Math.min(car.maxSpeedMps, ROUNDABOUT_DESIGN_SPEED_MPS)
          : car.maxSpeedMps;
      const ratio = clamp(car.speedMps / Math.max(1, refFreeSpeed), 0, 1);
      entry.sumRatio += ratio;
      entry.count += 1;
    }

    const alphaActive = 1 - Math.exp(-dt / 3.2);
    const decayEmpty = Math.exp(-dt / 5.5);
    const w = this.network.width || 24;
    const h = this.network.height || 16;

    for (let gy = 0; gy < h; gy++) {
      for (let gx = 0; gx < w; gx++) {
        const tile = this.network.getTile(gx, gy);
        if (!tile) continue;

        if (!this.network.isDrivable(gx, gy)) {
          tile.congestion = 0;
          continue;
        }

        const stat = tileStats.get(tileKey(gx, gy));
        if (stat && stat.count > 0) {
          const avgRatio = stat.sumRatio / stat.count;
          const densityBoost = tile.type !== 'roundabout' && stat.count >= 2 ? 0.12 : 0;
          const sample = clamp(1 - avgRatio + densityBoost, 0, 1);
          const prev = Number(tile.congestion) || 0;
          tile.congestion = clamp(prev + (sample - prev) * alphaActive, 0, 1);
        } else {
          tile.congestion = (Number(tile.congestion) || 0) * decayEmpty;
          if (tile.congestion < 0.004) tile.congestion = 0;
        }
      }
    }

    // Global live congestion percentage (1 - avgSpeed/freeSpeed across active vehicles)
    if (this._cars.length > 0) {
      let sumV = 0;
      let sumV0 = 0;
      for (let i = 0; i < this._cars.length; i++) {
        sumV += this._cars[i].speedMps;
        sumV0 += this._cars[i].maxSpeedMps;
      }
      const instPct = clamp((1 - sumV / Math.max(1, sumV0)) * 100, 0, 100);
      const alphaGlobal = 1 - Math.exp(-dt / 2.2);
      this._congestionEma =
        this.simTimeSec < 0.25
          ? instPct
          : this._congestionEma + (instPct - this._congestionEma) * alphaGlobal;
    } else {
      this._congestionEma *= Math.exp(-dt / 3.0);
    }
  }

  _recordCompletedTrip(isTransit, travelSec) {
    this._completedTrips += 1;
    if (isTransit) {
      this._transitTrips += 1;
    } else {
      this._carTrips += 1;
    }

    this._recentTrips.push({
      timeSec: this.simTimeSec,
      isTransit,
      travelSec,
    });

    if (this._avgTravelSec <= 0) {
      this._avgTravelSec = travelSec;
    } else {
      this._avgTravelSec = this._avgTravelSec * 0.92 + travelSec * 0.08;
    }
  }

  _pruneRecentTrips() {
    const cutoff = this.simTimeSec - 120;
    let firstKeep = 0;
    while (firstKeep < this._recentTrips.length && this._recentTrips[firstKeep].timeSec < cutoff) {
      firstKeep++;
    }
    if (firstKeep > 0) {
      this._recentTrips.splice(0, firstKeep);
    }
  }

  _computeMetricsSnapshot() {
    let waitingPassengers = 0;
    for (const tile of this._zoneCache.stopByKey.values()) {
      waitingPassengers += Number(tile.waitingPassengers) || 0;
    }

    // Rolling 60s throughput window
    const t60Cutoff = this.simTimeSec - 60;
    let count60 = 0;
    let transit120 = 0;
    let total120 = 0;

    for (let i = this._recentTrips.length - 1; i >= 0; i--) {
      const ev = this._recentTrips[i];
      total120++;
      if (ev.isTransit) transit120++;
      if (ev.timeSec >= t60Cutoff) {
        count60++;
      }
    }

    const windowSec = clamp(this.simTimeSec, 10, 60);
    const throughputPerMin = (count60 / windowSec) * 60;

    // Modal split transit percentage (rolling 120s window, smoothly blended if early)
    let modalSplitTransitPct = 0;
    if (total120 >= 4) {
      modalSplitTransitPct = (transit120 / total120) * 100;
    } else {
      let onboardTotal = 0;
      for (let i = 0; i < this._trams.length; i++) {
        onboardTotal += this._trams[i].passengers;
      }
      const transitDemand = transit120 + onboardTotal + waitingPassengers;
      const totalDemand = transitDemand + (total120 - transit120) + this._cars.length;
      modalSplitTransitPct = totalDemand > 0 ? (transitDemand / totalDemand) * 100 : 0;
    }

    const transitFrac = clamp(modalSplitTransitPct / 100, 0, 1);
    const hasActivity =
      this._completedTrips > 0 || this._cars.length > 0 || this._trams.length > 0;
    const co2PerCommuterG = hasActivity
      ? transitFrac * CO2_TRAM_G + (1 - transitFrac) * CO2_CAR_G
      : 0;

    return {
      waitingPassengers,
      throughputPerMin: Math.round(throughputPerMin * 10) / 10,
      avgTravelSec: Math.round(this._avgTravelSec * 10) / 10,
      congestionPct: Math.round(clamp(this._congestionEma, 0, 100) * 10) / 10,
      modalSplitTransitPct: Math.round(clamp(modalSplitTransitPct, 0, 100) * 10) / 10,
      co2PerCommuterG: Math.round(co2PerCommuterG),
    };
  }

  _updateHistory(dt) {
    this._historySampleAccum += dt;
    if (this._historySampleAccum < 1.0 - 1e-6) return;
    this._historySampleAccum = Math.max(0, this._historySampleAccum - 1.0);

    const snap = this._computeMetricsSnapshot();
    this._history.congestion.push(snap.congestionPct);
    this._history.throughput.push(snap.throughputPerMin);
    this._history.transitPct.push(snap.modalSplitTransitPct);
    this._history.timeSec.push(Math.round(this.simTimeSec));
    this._history.co2G.push(snap.co2PerCommuterG);

    if (this._history.congestion.length > HISTORY_MAX_LEN) {
      this._history.congestion.shift();
      this._history.throughput.shift();
      this._history.transitPct.shift();
      this._history.timeSec.shift();
      this._history.co2G.shift();
    }
  }

  /* -------------------------------------------------------------------------- */
  /* Public Read APIs & Inspector / Export                                      */
  /* -------------------------------------------------------------------------- */

  getAgents() {
    const cars = new Array(this._cars.length);
    for (let i = 0; i < this._cars.length; i++) {
      const c = this._cars[i];
      cars[i] = {
        id: c.id,
        kind: c.kind,
        path: c.path,
        segIndex: c.segIndex,
        segT: c.segT,
        x: c.x,
        y: c.y,
        angle: c.angle,
        speedMps: c.speedMps,
        maxSpeedMps: c.maxSpeedMps,
        accelMps2: c.accelMps2,
        braking: c.braking,
        waitSec: c.waitSec,
        tripTimeSec: c.tripTimeSec,
        color: c.color,
        origin: c.origin,
        goal: c.goal,
      };
    }

    const trams = new Array(this._trams.length);
    for (let i = 0; i < this._trams.length; i++) {
      const tr = this._trams[i];
      trams[i] = {
        id: tr.id,
        kind: tr.kind,
        corridorId: tr.corridorId,
        lineLabel: tr.lineLabel,
        path: tr.path,
        segIndex: tr.segIndex,
        segT: tr.segT,
        x: tr.x,
        y: tr.y,
        angle: tr.angle,
        trailX: tr.trailX,
        trailY: tr.trailY,
        trailAngle: tr.trailAngle,
        tailX: tr.tailX,
        tailY: tr.tailY,
        tailAngle: tr.tailAngle,
        segments: tr.segments,
        speedMps: tr.speedMps,
        maxSpeedMps: tr.maxSpeedMps,
        accelMps2: tr.accelMps2,
        braking: tr.braking,
        passengers: tr.passengers,
        capacity: tr.capacity,
        dwellSec: tr.dwellSec,
        atStop: tr.atStop,
        color: tr.color,
      };
    }

    return { cars, trams };
  }

  getTelemetry() {
    const snap = this._computeMetricsSnapshot();
    return {
      simTimeSec: Math.round(this.simTimeSec * 10) / 10,
      activeCars: this._cars.length,
      activeTrams: this._trams.length,
      waitingPassengers: snap.waitingPassengers,
      throughputPerMin: snap.throughputPerMin,
      avgTravelSec: snap.avgTravelSec,
      congestionPct: snap.congestionPct,
      modalSplitTransitPct: snap.modalSplitTransitPct,
      co2PerCommuterG: snap.co2PerCommuterG,
      completedTrips: this._completedTrips,
      transitTrips: this._transitTrips,
      carTrips: this._carTrips,
      history: {
        congestion: this._history.congestion.slice(),
        throughput: this._history.throughput.slice(),
        transitPct: this._history.transitPct.slice(),
      },
    };
  }

  pickEntityAtGrid(gx, gy) {
    if (!Number.isFinite(gx) || !Number.isFinite(gy)) return null;

    const tx = Math.floor(gx);
    const ty = Math.floor(gy);
    const px = Number.isInteger(gx) ? gx + 0.5 : gx;
    const py = Number.isInteger(gy) ? gy + 0.5 : gy;

    const tile = this.network.getTile(tx, ty);
    if (!tile) return null;

    const congestionPct = Math.round((Number(tile.congestion) || 0) * 100);

    // Find nearest tram or vehicle around the picked point
    let nearestTram = null;
    let bestTramDist = 0.72;
    for (let i = 0; i < this._trams.length; i++) {
      const tr = this._trams[i];
      const d = Math.min(
        Math.hypot(tr.x - px, tr.y - py),
        Math.hypot(tr.trailX - px, tr.trailY - py)
      );
      if (d < bestTramDist) {
        bestTramDist = d;
        nearestTram = tr;
      }
    }

    let nearestCar = null;
    let bestCarDist = 0.58;
    for (let i = 0; i < this._cars.length; i++) {
      const c = this._cars[i];
      const d = Math.hypot(c.x - px, c.y - py);
      if (d < bestCarDist) {
        bestCarDist = d;
        nearestCar = c;
      }
    }

    // Priority 1: Signalized intersection
    if (tile.signal && tile.signal.enabled) {
      return {
        kind: 'signal',
        gx: tx,
        gy: ty,
        tile,
        signalState: this.getSignalState(tile),
        congestionPct,
        tram: nearestTram,
        vehicle: nearestCar,
      };
    }

    // Priority 2: Tramstop with corridor status
    if (tile.type === 'tramstop') {
      const k = tileKey(tx, ty);
      const corrIds = this._zoneCache.stopCorridorMap.get(k) || [];
      const connectedCorridor =
        corrIds.length > 0
          ? this._corridors.find((c) => c.id === corrIds[0]) || null
          : null;
      const activeTramsOnLine = connectedCorridor
        ? this._trams.filter((tr) => tr.corridorId === connectedCorridor.id).length
        : 0;

      return {
        kind: 'tramstop',
        gx: tx,
        gy: ty,
        tile,
        waitingPassengers: Number(tile.waitingPassengers) || 0,
        corridorConnected: Boolean(connectedCorridor),
        corridorLine: connectedCorridor ? connectedCorridor.lineLabel : '',
        corridorStops: connectedCorridor ? connectedCorridor.stops.length : 0,
        activeTramsOnLine,
        congestionPct,
        tram: nearestTram,
        vehicle: nearestCar,
      };
    }

    // Priority 3: Roundabout
    if (tile.type === 'roundabout') {
      return {
        kind: 'roundabout',
        gx: tx,
        gy: ty,
        tile,
        congestionPct,
        tram: nearestTram,
        vehicle: nearestCar,
      };
    }

    // Priority 4: Active tram or vehicle directly under pointer
    if (nearestTram) {
      return {
        kind: 'tram',
        gx: tx,
        gy: ty,
        tile,
        agent: nearestTram,
        tram: nearestTram,
        congestionPct,
      };
    }

    if (nearestCar) {
      return {
        kind: 'vehicle',
        gx: tx,
        gy: ty,
        tile,
        agent: nearestCar,
        vehicle: nearestCar,
        congestionPct,
      };
    }

    // Fallback: general tile inspection
    return {
      kind: 'tile',
      gx: tx,
      gy: ty,
      tile,
      congestionPct,
    };
  }

  exportCSV() {
    const header = 'Zeit_s,Stau_Index_Prozent,Durchsatz_Fzg_Pro_Min,OeV_Anteil_Prozent,CO2_Pro_Pendler_g';
    const lines = [header];
    const len = this._history.congestion.length;

    for (let i = 0; i < len; i++) {
      const t = this._history.timeSec[i] !== undefined ? this._history.timeSec[i] : i;
      const cong = Number(this._history.congestion[i] || 0).toFixed(1);
      const thr = Number(this._history.throughput[i] || 0).toFixed(1);
      const transit = Number(this._history.transitPct[i] || 0).toFixed(1);
      const co2 = Number(this._history.co2G[i] || 0).toFixed(0);
      lines.push(`${t},${cong},${thr},${transit},${co2}`);
    }

    return lines.join('\n');
  }
}
