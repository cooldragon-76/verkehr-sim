/**
 * VERKEHR // Interactive Urban Traffic & VBZ Tram Control Center Controller
 * Schweizer Hochdeutsch (ss statt Eszett), zero external dependencies.
 */

import { CityNetwork, TILE_METERS } from '../sim/network.js';
import { SCENARIOS } from '../sim/scenarios.js';
import { TrafficSimulation } from '../sim/simulation.js';
import { CityMapCanvas } from './mapRenderer.js';
import { TrafficChart } from './telemetryChart.js';
import { icon } from './icons.js';

const STORAGE_THEME_KEY = 'verkehr-sim-theme';
const DEFAULT_SCENARIO_ID = 'quai-engpass';

const TOOL_ORDER = Object.freeze([
  'inspect',
  'road',
  'roundabout',
  'tram',
  'tramstop',
  'residential',
  'work',
  'erase',
]);

const TOOL_META = Object.freeze({
  inspect: Object.freeze({
    label: 'Inspektor',
    hint: 'Kreuzung, Haltestelle oder Kachel prüfen',
    tileType: null,
  }),
  road: Object.freeze({
    label: 'Strasse',
    hint: 'Zweispurige Strassen oder Brücken bauen',
    tileType: 'road',
  }),
  roundabout: Object.freeze({
    label: 'Kreisel',
    hint: 'Schweizer Kreisverkehr platzieren',
    tileType: 'roundabout',
  }),
  tram: Object.freeze({
    label: 'Tramgleis',
    hint: 'VBZ-Tramgleis zwischen Haltestellen ziehen',
    tileType: 'tram',
  }),
  tramstop: Object.freeze({
    label: 'Haltestelle',
    hint: 'Ab 2 verbundenen Halten startet Trambetrieb',
    tileType: 'tramstop',
  }),
  residential: Object.freeze({
    label: 'Wohnen',
    hint: 'Wohnquartier als Pendler-Quelle setzen',
    tileType: 'residential',
  }),
  work: Object.freeze({
    label: 'Zentrum',
    hint: 'Arbeits- oder Bahnhofszone als Ziel setzen',
    tileType: 'work',
  }),
  erase: Object.freeze({
    label: 'Löschen',
    hint: 'Strassen, Gleise oder Gebäude entfernen',
    tileType: 'empty',
  }),
});

const TILE_LABELS = Object.freeze({
  empty: 'Freifläche',
  water: 'Limmat',
  road: 'Stadtstrasse',
  roundabout: 'Kreisverkehr',
  tram: 'Tramtrassee',
  tramstop: 'Tramhaltestelle',
  residential: 'Wohnquartier',
  work: 'Arbeitszentrum',
});

function normalizeScenarioList(raw) {
  if (Array.isArray(raw)) {
    return raw.map((item, idx) => ({
      id: item.id || `scenario-${idx}`,
      name: item.name || item.id || `Szenario ${idx + 1}`,
      subtitle: item.subtitle || item.description || '',
      demandRate: item.demandRate,
      tramCount: item.tramCount,
      focusTile: item.focusTile || null,
    }));
  }
  if (raw && typeof raw === 'object') {
    return Object.entries(raw).map(([key, item]) => ({
      id: (item && item.id) || key,
      name: (item && item.name) || key,
      subtitle: (item && (item.subtitle || item.description)) || '',
      demandRate: item && item.demandRate,
      tramCount: item && item.tramCount,
      focusTile: (item && item.focusTile) || null,
    }));
  }
  return [];
}

function extractGridCoords(arg1, arg2) {
  if (arg1 === null || arg1 === undefined) return null;
  if (typeof arg1 === 'object') {
    const gx = Number(arg1.gx ?? arg1.x);
    const gy = Number(arg1.gy ?? arg1.y);
    if (Number.isInteger(gx) && Number.isInteger(gy)) {
      return { gx, gy };
    }
    return null;
  }
  const gx = Number(arg1);
  const gy = Number(arg2);
  if (Number.isInteger(gx) && Number.isInteger(gy)) {
    return { gx, gy };
  }
  return null;
}

function formatSimClock(simTimeSec) {
  const totalSec = Math.max(0, Math.floor(Number(simTimeSec) || 0));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function safeStorageGet(key) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeStorageSet(key, value) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Private browsing or disabled storage
  }
}

function triggerFileDownload(blobOrUrl, filename, isDataUrl = false) {
  const link = document.createElement('a');
  let objectUrl = null;
  if (isDataUrl) {
    link.href = blobOrUrl;
  } else {
    objectUrl = URL.createObjectURL(blobOrUrl);
    link.href = objectUrl;
  }
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  if (objectUrl) {
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
  }
}

function formatPhaseStatus(tile, signalState) {
  if (!tile || !tile.signal) {
    return { text: 'Ohne Ampel', tone: 'phase-neutral' };
  }
  if (tile.signal.enabled === false) {
    return { text: 'Inaktiv', tone: 'phase-neutral' };
  }
  if (!signalState) {
    return { text: 'Aktiv', tone: 'phase-green' };
  }
  const rem = Math.max(0, Math.ceil(Number(signalState.remainingSec) || 0));
  const tspSuffix = signalState.tspActive ? ' · ÖV' : ` · ${rem} s`;
  if (signalState.ns === 'green') {
    return { text: `N-S Grün${tspSuffix}`, tone: 'phase-green' };
  }
  if (signalState.ns === 'amber') {
    return { text: `N-S Gelb · ${rem} s`, tone: 'phase-amber' };
  }
  if (signalState.ew === 'green') {
    return { text: `O-W Grün${tspSuffix}`, tone: 'phase-green' };
  }
  if (signalState.ew === 'amber') {
    return { text: `O-W Gelb · ${rem} s`, tone: 'phase-amber' };
  }
  return { text: `Rotphase · ${rem} s`, tone: 'phase-red' };
}

function describeCongestionLevel(pct) {
  if (pct >= 55) return 'Überlastet';
  if (pct >= 28) return 'Dicht';
  return 'Flüssig';
}

class VerkehrApp {
  constructor() {
    this.isDisposed = false;
    this.rafLoopId = 0;
    this.resizeRafId = 0;
    this.drawerResizeRafId = 0;
    this.resizeObserver = null;
    this.lastFrameTime = 0;
    this.lastUiSyncTime = 0;
    this.lastDragKey = '';
    this.lastSelectionSig = '';

    this.scenarios = normalizeScenarioList(SCENARIOS);
    this.scenarioMeta = null;

    const savedTheme = safeStorageGet(STORAGE_THEME_KEY);
    this.state = {
      theme: savedTheme === 'dark' ? 'dark' : 'light',
      scenarioId: DEFAULT_SCENARIO_ID,
      isPlaying: true,
      speedScale: 1,
      showHeatmap: false,
      showRoutes: false,
      activeTool: 'inspect',
      selectedTile: null,
      hoveredTile: null,
      drawerOpen: false,
    };

    this.network = new CityNetwork();
    this.sim = new TrafficSimulation(this.network);

    this.dom = this._cacheDom();
    this._mountIcons();
    this._populateScenarioSelect();

    this.mapCanvas = new CityMapCanvas(this.dom.mapCanvas, {
      onHoverTile: (a, b) => this._handleHoverTile(a, b),
      onClickTile: (a, b) => this._handleClickTile(a, b),
      onDragTile: (a, b) => this._handleDragTile(a, b),
    });
    this.mapCanvas.setSimulation(this.sim, this.network);

    this.chart = new TrafficChart(this.dom.chartCanvas);

    this._applyTheme(this.state.theme, false);
    this._bindEvents();
    this._setupResizeObserver();

    const initialScenario = this.scenarios.some((s) => s.id === DEFAULT_SCENARIO_ID)
      ? DEFAULT_SCENARIO_ID
      : (this.scenarios[0] ? this.scenarios[0].id : DEFAULT_SCENARIO_ID);
    this._loadScenario(initialScenario);

    this._setTool('inspect');
    this._syncPlayPauseUi();
    this._syncSpeedUi();
    this._syncOverlayUi();

    this.lastFrameTime = performance.now();
    this._startLoop();
  }

  _cacheDom() {
    return {
      shell: document.getElementById('app-shell'),
      scenarioSelect: document.getElementById('scenario-select'),
      btnPlayPause: document.getElementById('btn-play-pause'),
      iconPlayPause: document.getElementById('icon-play-pause'),
      labelPlayPause: document.getElementById('label-play-pause'),
      speedButtons: Array.from(document.querySelectorAll('[data-speed]')),
      btnReset: document.getElementById('btn-reset'),
      iconReset: document.getElementById('icon-reset'),
      btnHeatmap: document.getElementById('btn-heatmap'),
      iconHeatmap: document.getElementById('icon-heatmap'),
      btnRoutes: document.getElementById('btn-routes'),
      iconRoutes: document.getElementById('icon-routes'),
      btnTheme: document.getElementById('btn-theme'),
      iconTheme: document.getElementById('icon-theme'),
      btnDrawerToggle: document.getElementById('btn-drawer-toggle'),
      iconDrawer: document.getElementById('icon-drawer'),
      btnDrawerClose: document.getElementById('btn-drawer-close'),
      iconClose: document.getElementById('icon-close'),
      drawerBackdrop: document.getElementById('drawer-backdrop'),
      kpiThroughput: document.getElementById('kpi-throughput'),
      kpiTravel: document.getElementById('kpi-travel'),
      kpiCongestion: document.getElementById('kpi-congestion'),
      kpiCongestionDot: document.getElementById('kpi-congestion-dot'),
      kpiTransit: document.getElementById('kpi-transit'),
      kpiCo2: document.getElementById('kpi-co2'),
      mapStage: document.getElementById('map-stage'),
      mapCanvas: document.getElementById('city-map-canvas'),
      hudScenarioName: document.getElementById('hud-scenario-name'),
      hudSimMeta: document.getElementById('hud-sim-meta'),
      hudScenarioSubtitle: document.getElementById('hud-scenario-subtitle'),
      hudHoverText: document.getElementById('hud-hover-text'),
      toolButtons: Array.from(document.querySelectorAll('.tool-btn[data-tool]')),
      toolHint: document.getElementById('tool-hint'),
      selectionCoords: document.getElementById('selection-coords'),
      selectionContent: document.getElementById('selection-content'),
      sliderDemand: document.getElementById('slider-demand'),
      valDemand: document.getElementById('val-demand'),
      tramFreqButtons: Array.from(document.querySelectorAll('[data-tram-freq]')),
      toggleTspGlobal: document.getElementById('toggle-tsp-global'),
      toggleRoutesMobile: document.getElementById('toggle-routes-mobile'),
      chartFrame: document.getElementById('chart-frame'),
      chartCanvas: document.getElementById('telemetry-chart-canvas'),
      btnExportCsv: document.getElementById('btn-export-csv'),
      iconExportCsv: document.getElementById('icon-export-csv'),
      btnExportPng: document.getElementById('btn-export-png'),
      iconExportPng: document.getElementById('icon-export-png'),
    };
  }

  _mountIcons() {
    this.dom.iconReset.innerHTML = icon('reset', 14);
    this.dom.iconHeatmap.innerHTML = icon('flame', 14);
    this.dom.iconRoutes.innerHTML = icon('route', 14);
    this.dom.iconDrawer.innerHTML = icon('sliders', 14);
    this.dom.iconClose.innerHTML = icon('close', 16);
    this.dom.iconExportCsv.innerHTML = icon('download', 14);
    this.dom.iconExportPng.innerHTML = icon('camera', 14);

    for (const btn of this.dom.toolButtons) {
      const iconEl = btn.querySelector('.tool-icon');
      const iconName = iconEl ? iconEl.dataset.icon : 'cursor';
      if (iconEl) {
        iconEl.innerHTML = icon(iconName, 16);
      }
    }
  }

  _populateScenarioSelect() {
    if (!this.scenarios.length) return;
    this.dom.scenarioSelect.textContent = '';
    for (const sc of this.scenarios) {
      const opt = document.createElement('option');
      opt.value = sc.id;
      opt.textContent = sc.name;
      this.dom.scenarioSelect.appendChild(opt);
    }
  }

  _setupResizeObserver() {
    if (typeof ResizeObserver === 'undefined' || !this.dom.mapStage) return;
    this.resizeObserver = new ResizeObserver(() => {
      if (this.isDisposed) return;
      if (this.resizeRafId) cancelAnimationFrame(this.resizeRafId);
      this.resizeRafId = requestAnimationFrame(() => {
        this.resizeRafId = 0;
        if (this.isDisposed) return;
        this.mapCanvas.resize();
        this.mapCanvas.render();
        this.chart.resize();
      });
    });
    this.resizeObserver.observe(this.dom.mapStage);
    if (this.dom.chartFrame) {
      this.resizeObserver.observe(this.dom.chartFrame);
    }
  }

  _bindEvents() {
    this.dom.scenarioSelect.addEventListener('change', (e) => {
      this._loadScenario(e.target.value);
    });

    this.dom.btnPlayPause.addEventListener('click', () => {
      this._togglePlayPause();
    });

    for (const btn of this.dom.speedButtons) {
      btn.addEventListener('click', () => {
        const speed = Number(btn.dataset.speed) || 1;
        this._setSpeed(speed);
      });
    }

    this.dom.btnReset.addEventListener('click', () => {
      this._loadScenario(this.state.scenarioId);
    });

    this.dom.btnHeatmap.addEventListener('click', () => {
      this._toggleHeatmap();
    });

    this.dom.btnRoutes.addEventListener('click', () => {
      this._toggleRoutes();
    });

    this.dom.toggleRoutesMobile.addEventListener('change', (e) => {
      this.state.showRoutes = Boolean(e.target.checked);
      this._syncOverlayUi();
      this._syncMapOptions();
      this.mapCanvas.render();
    });

    this.dom.btnTheme.addEventListener('click', () => {
      const next = this.state.theme === 'dark' ? 'light' : 'dark';
      this._applyTheme(next, true);
    });

    this.dom.btnDrawerToggle.addEventListener('click', () => {
      this._setDrawerOpen(!this.state.drawerOpen);
    });

    this.dom.btnDrawerClose.addEventListener('click', () => {
      this._setDrawerOpen(false);
    });

    this.dom.drawerBackdrop.addEventListener('click', () => {
      this._setDrawerOpen(false);
    });

    for (const btn of this.dom.toolButtons) {
      btn.addEventListener('click', () => {
        const tool = btn.dataset.tool;
        if (tool) this._setTool(tool);
      });
    }

    this.dom.sliderDemand.addEventListener('input', (e) => {
      const pct = clamp(Number(e.target.value) || 100, 40, 220);
      this.dom.valDemand.textContent = `${pct} %`;
      this.sim.setParams({ demandScale: pct / 100 });
    });

    for (const btn of this.dom.tramFreqButtons) {
      btn.addEventListener('click', () => {
        const freq = clamp(Number(btn.dataset.tramFreq) || 2, 1, 4);
        this.sim.setParams({ tramFrequency: freq });
        this._syncTramFreqUi(freq);
      });
    }

    this.dom.toggleTspGlobal.addEventListener('change', (e) => {
      this.sim.setParams({ tspGlobal: Boolean(e.target.checked) });
    });

    this.dom.btnExportCsv.addEventListener('click', () => {
      this._exportCsv();
    });

    this.dom.btnExportPng.addEventListener('click', () => {
      this._exportPng();
    });

    this._onPointerUpWindow = () => {
      this.lastDragKey = '';
    };
    window.addEventListener('pointerup', this._onPointerUpWindow);

    this._onKeyDown = (e) => this._handleKeyDown(e);
    window.addEventListener('keydown', this._onKeyDown);

    this._onBeforeUnload = () => this.destroy();
    window.addEventListener('beforeunload', this._onBeforeUnload);
  }

  _handleKeyDown(e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;

    const tag = e.target && e.target.tagName ? e.target.tagName.toUpperCase() : '';
    const isInputFocused =
      tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || Boolean(e.target && e.target.isContentEditable);

    if (e.key === 'Escape') {
      if (this.state.drawerOpen) {
        this._setDrawerOpen(false);
      } else if (this.state.activeTool !== 'inspect') {
        this._setTool('inspect');
      }
      return;
    }

    if (isInputFocused) return;

    if (e.code === 'Space' || e.key === ' ') {
      e.preventDefault();
      this._togglePlayPause();
      return;
    }

    if (e.key >= '1' && e.key <= '8') {
      const idx = Number(e.key) - 1;
      const tool = TOOL_ORDER[idx];
      if (tool) {
        e.preventDefault();
        this._setTool(tool);
      }
      return;
    }

    const lower = e.key.toLowerCase();
    if (lower === 'h') {
      e.preventDefault();
      this._toggleHeatmap();
    } else if (lower === 'r') {
      e.preventDefault();
      this._loadScenario(this.state.scenarioId);
    }
  }

  _loadScenario(scenarioId) {
    this.state.scenarioId = scenarioId;
    this.sim.setParams({ demandScale: 1.0, speedScale: this.state.speedScale });
    const loadedMeta = this.sim.loadScenario(scenarioId);
    const catalogMeta = this.scenarios.find((s) => s.id === scenarioId) || null;
    this.scenarioMeta = {
      id: scenarioId,
      name: (loadedMeta && loadedMeta.name) || (catalogMeta && catalogMeta.name) || scenarioId,
      subtitle: (loadedMeta && loadedMeta.subtitle) || (catalogMeta && catalogMeta.subtitle) || '',
      focusTile: (loadedMeta && loadedMeta.focusTile) || (catalogMeta && catalogMeta.focusTile) || null,
    };

    // Preserve user speed selection across scenario loads
    this.sim.setParams({ speedScale: this.state.speedScale });

    this.dom.scenarioSelect.value = scenarioId;
    this.dom.hudScenarioName.textContent = this.scenarioMeta.name;
    this.dom.hudScenarioSubtitle.textContent = this.scenarioMeta.subtitle;

    // Sync simulation controls from freshly loaded scenario
    const params = this.sim.getParams ? this.sim.getParams() : {};
    const demandPct = clamp(Math.round((Number(params.demandScale) || 1) * 100), 40, 220);
    this.dom.sliderDemand.value = String(demandPct);
    this.dom.valDemand.textContent = `${demandPct} %`;

    const tramFreq = clamp(Math.round(Number(params.tramFrequency) || 2), 1, 4);
    this._syncTramFreqUi(tramFreq);
    this.dom.toggleTspGlobal.checked = Boolean(params.tspGlobal);

    // Select focusTile (key signalized intersection on startup) or fallback to first intersection
    const focus = this._resolveInitialFocusTile(this.scenarioMeta.focusTile);
    this.state.selectedTile = focus;
    this.state.hoveredTile = null;
    this.lastSelectionSig = '';

    this._syncMapOptions();
    this._updateHoverBadge();
    this._renderSelectionPanel(true);
    this._syncTelemetryUi(true);
    this.mapCanvas.render();
  }

  _resolveInitialFocusTile(focusTile) {
    const parsed = extractGridCoords(focusTile);
    if (parsed) {
      const tile = this.network.getTile(parsed.gx, parsed.gy);
      if (tile) return { gx: tile.gx, gy: tile.gy };
    }
    const intersections = this.network.getIntersections ? this.network.getIntersections() : [];
    if (intersections.length > 0) {
      return { gx: intersections[0].gx, gy: intersections[0].gy };
    }
    return null;
  }

  _applyTheme(theme, persist = true) {
    const next = theme === 'dark' ? 'dark' : 'light';
    this.state.theme = next;
    document.documentElement.dataset.theme = next;
    if (persist) {
      safeStorageSet(STORAGE_THEME_KEY, next);
    }

    const isDark = next === 'dark';
    this.dom.iconTheme.innerHTML = icon(isDark ? 'sun' : 'moon', 15);
    this.dom.btnTheme.title = isDark ? 'Zum Tagmodus wechseln' : 'Zum Nachtmodus wechseln';
    this.dom.btnTheme.setAttribute(
      'aria-label',
      isDark ? 'Zum Tagmodus wechseln' : 'Zum Nachtmodus wechseln'
    );

    this.chart.setTheme(next);
    this._syncMapOptions();
    this.mapCanvas.render();
  }

  _togglePlayPause() {
    this.state.isPlaying = !this.state.isPlaying;
    this._syncPlayPauseUi();
  }

  _syncPlayPauseUi() {
    const playing = this.state.isPlaying;
    this.dom.btnPlayPause.setAttribute('aria-pressed', String(playing));
    this.dom.iconPlayPause.innerHTML = icon(playing ? 'pause' : 'play', 14);
    this.dom.labelPlayPause.textContent = playing ? 'Pause' : 'Start';
  }

  _setSpeed(speed) {
    this.state.speedScale = speed;
    this.sim.setParams({ speedScale: speed });
    this._syncSpeedUi();
  }

  _syncSpeedUi() {
    for (const btn of this.dom.speedButtons) {
      const active = Number(btn.dataset.speed) === this.state.speedScale;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    }
  }

  _syncTramFreqUi(freq) {
    for (const btn of this.dom.tramFreqButtons) {
      const active = Number(btn.dataset.tramFreq) === freq;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    }
  }

  _toggleHeatmap() {
    this.state.showHeatmap = !this.state.showHeatmap;
    this._syncOverlayUi();
    this._syncMapOptions();
    this.mapCanvas.render();
  }

  _toggleRoutes() {
    this.state.showRoutes = !this.state.showRoutes;
    this._syncOverlayUi();
    this._syncMapOptions();
    this.mapCanvas.render();
  }

  _syncOverlayUi() {
    this.dom.btnHeatmap.setAttribute('aria-pressed', String(this.state.showHeatmap));
    this.dom.btnRoutes.setAttribute('aria-pressed', String(this.state.showRoutes));
    this.dom.toggleRoutesMobile.checked = this.state.showRoutes;
  }

  _setTool(tool) {
    if (!TOOL_META[tool]) return;
    this.state.activeTool = tool;
    this.lastDragKey = '';

    for (const btn of this.dom.toolButtons) {
      const active = btn.dataset.tool === tool;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-checked', String(active));
    }

    this.dom.toolHint.textContent = TOOL_META[tool].hint;
    this.dom.mapStage.classList.toggle('tool-inspect', tool === 'inspect');
    this.dom.mapStage.classList.toggle('tool-build', tool !== 'inspect');

    this._syncMapOptions();
    this._updateHoverBadge();
    this.mapCanvas.render();
  }

  _setDrawerOpen(open) {
    this.state.drawerOpen = Boolean(open);
    this.dom.shell.classList.toggle('drawer-open', this.state.drawerOpen);
    this.dom.btnDrawerToggle.setAttribute('aria-expanded', String(this.state.drawerOpen));
    this.dom.drawerBackdrop.setAttribute('aria-hidden', String(!this.state.drawerOpen));

    if (this.state.drawerOpen && !this.isDisposed) {
      if (this.drawerResizeRafId) cancelAnimationFrame(this.drawerResizeRafId);
      this.drawerResizeRafId = requestAnimationFrame(() => {
        this.drawerResizeRafId = 0;
        if (this.isDisposed) return;
        this.chart.resize();
      });
    }
  }

  _syncMapOptions() {
    this.mapCanvas.setOptions({
      theme: this.state.theme,
      showHeatmap: this.state.showHeatmap,
      showRoutes: this.state.showRoutes,
      selectedTile: this.state.selectedTile,
      activeTool: this.state.activeTool,
    });
  }

  _handleHoverTile(arg1, arg2) {
    this.state.hoveredTile = extractGridCoords(arg1, arg2);
    this._updateHoverBadge();
  }

  _handleClickTile(arg1, arg2) {
    const coords = extractGridCoords(arg1, arg2);
    if (!coords) return;

    if (this.state.activeTool === 'inspect') {
      if (typeof this.sim.pickEntityAtGrid === 'function') {
        this.sim.pickEntityAtGrid(coords.gx, coords.gy);
      }
      this.state.selectedTile = { gx: coords.gx, gy: coords.gy };
      this._syncMapOptions();
      this._renderSelectionPanel(true);
      this.mapCanvas.render();
      return;
    }

    this.lastDragKey = `${coords.gx},${coords.gy}`;
    this._applyBuildTool(coords.gx, coords.gy, this.state.activeTool);
  }

  _handleDragTile(arg1, arg2) {
    if (this.state.activeTool === 'inspect') return;
    const coords = extractGridCoords(arg1, arg2);
    if (!coords) return;

    const key = `${coords.gx},${coords.gy}`;
    if (key === this.lastDragKey) return;
    this.lastDragKey = key;

    this._applyBuildTool(coords.gx, coords.gy, this.state.activeTool);
  }

  _applyBuildTool(gx, gy, tool) {
    const meta = TOOL_META[tool];
    if (!meta || !meta.tileType) return;

    const tile = this.network.getTile(gx, gy);
    if (!tile) return;

    const targetType = meta.tileType;
    if (targetType === 'empty' && (tile.type === 'empty' || tile.type === 'water')) {
      return;
    }
    if (tile.type === targetType) {
      return;
    }

    this.network.setTile(gx, gy, targetType);
    this.state.selectedTile = { gx, gy };
    this.lastSelectionSig = '';

    this._syncMapOptions();
    this._updateHoverBadge();
    this._renderSelectionPanel(true);
    this.mapCanvas.render();
  }

  _updateHoverBadge() {
    const toolLabel = TOOL_META[this.state.activeTool]?.label || 'Inspektor';

    if (!this.state.hoveredTile) {
      const actionHint =
        this.state.activeTool === 'inspect'
          ? 'Kreuzung oder Kachel wählen'
          : 'Klicken oder ziehen zum Bearbeiten';
      this.dom.hudHoverText.textContent = `Werkzeug: ${toolLabel} · ${actionHint}`;
      return;
    }

    const { gx, gy } = this.state.hoveredTile;
    const tile = this.network.getTile(gx, gy);
    if (!tile) {
      this.dom.hudHoverText.textContent = `Werkzeug: ${toolLabel}`;
      return;
    }

    const parts = [`(${gx}, ${gy})`];
    if (tile.signal) {
      parts.push(tile.label ? `Ampel ${tile.label}` : 'Lichtsignalanlage');
    } else if (tile.label) {
      parts.push(`${TILE_LABELS[tile.type] || tile.type} ${tile.label}`);
    } else {
      parts.push(TILE_LABELS[tile.type] || tile.type);
    }

    if (tile.isWater && tile.type !== 'water') {
      parts.push('Brücke');
    }

    if (tile.type === 'tramstop') {
      const waiting = Math.max(0, Math.round(Number(tile.waitingPassengers) || 0));
      parts.push(`${waiting} Wartende`);
    } else if (this.network.isDrivable && this.network.isDrivable(gx, gy)) {
      const congPct = clamp(Math.round((Number(tile.congestion) || 0) * 100), 0, 100);
      parts.push(`Stau ${congPct} %`);
    }

    this.dom.hudHoverText.textContent = parts.join(' · ');
  }

  _getSelectedTileObject() {
    if (!this.state.selectedTile) return null;
    return this.network.getTile(this.state.selectedTile.gx, this.state.selectedTile.gy) || null;
  }

  _findTramCorridorForStop(gx, gy) {
    if (typeof this.network.discoverTramCorridors !== 'function') return null;
    const corridors = this.network.discoverTramCorridors() || [];
    for (let i = 0; i < corridors.length; i++) {
      const corridor = corridors[i];
      const stops = Array.isArray(corridor.stops)
        ? corridor.stops
        : Array.isArray(corridor.path)
          ? corridor.path.filter((p) => {
              const t = this.network.getTile(p.gx, p.gy);
              return t && t.type === 'tramstop';
            })
          : [];
      const match = stops.some((s) => s.gx === gx && s.gy === gy);
      if (match) {
        return {
          index: i + 1,
          stopCount: stops.length,
        };
      }
    }
    return null;
  }

  _findNearestConnectedTramStopMeters(gx, gy) {
    if (typeof this.network.discoverTramCorridors !== 'function') return null;
    const corridors = this.network.discoverTramCorridors() || [];
    let bestTiles = Infinity;
    for (const corridor of corridors) {
      const nodes = Array.isArray(corridor.stops) ? corridor.stops : (corridor.path || []);
      for (const node of nodes) {
        const t = this.network.getTile(node.gx, node.gy);
        if (!t || t.type !== 'tramstop') continue;
        const dist = Math.abs(t.gx - gx) + Math.abs(t.gy - gy);
        if (dist < bestTiles) bestTiles = dist;
      }
    }
    if (!Number.isFinite(bestTiles) || bestTiles > 4) return null;
    return bestTiles * (TILE_METERS || 50);
  }

  _renderSelectionPanel(force = false) {
    const tile = this._getSelectedTileObject();
    const sig = tile
      ? `${tile.gx},${tile.gy},${tile.type},${Boolean(tile.signal)},${Boolean(tile.isWater)},${tile.label || ''}`
      : 'none';

    if (!force && sig === this.lastSelectionSig) {
      this._updateSelectionLiveReadouts();
      return;
    }
    this.lastSelectionSig = sig;

    const container = this.dom.selectionContent;
    container.textContent = '';

    if (!tile) {
      this.dom.selectionCoords.textContent = '—';
      const empty = document.createElement('p');
      empty.className = 'empty-note';
      empty.textContent = 'Wählen Sie eine Kreuzung, Haltestelle oder Strasse auf der Karte.';
      container.appendChild(empty);
      return;
    }

    this.dom.selectionCoords.textContent = `X ${tile.gx} · Y ${tile.gy}`;

    if (tile.signal) {
      this._buildSignalInspector(container, tile);
    } else if (tile.type === 'roundabout') {
      this._buildRoundaboutInspector(container, tile);
    } else if (tile.type === 'tramstop') {
      this._buildTramstopInspector(container, tile);
    } else if (tile.type === 'road' || tile.type === 'tram') {
      this._buildRoadInspector(container, tile);
    } else if (tile.type === 'residential' || tile.type === 'work') {
      this._buildZoneInspector(container, tile);
    } else {
      this._buildTerrainInspector(container, tile);
    }

    this._updateSelectionLiveReadouts();
  }

  _buildSignalInspector(container, tile) {
    const signal = tile.signal;
    const cycleSec = clamp(Math.round(Number(signal.cycleSec) || 22), 10, 44);
    const nsPct = clamp(Math.round((Number(signal.nsRatio) || 0.5) * 100), 25, 75);
    const offsetSec = clamp(Math.round(Number(signal.offsetSec) || 0), 0, Math.max(0, cycleSec - 1));

    const header = document.createElement('div');
    header.className = 'sel-header';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'sel-title-wrap';

    const title = document.createElement('span');
    title.className = 'sel-title';
    title.textContent = tile.label ? `Ampel ${tile.label}` : 'Lichtsignalanlage';
    titleWrap.appendChild(title);

    if (tile.isWater) {
      const tag = document.createElement('span');
      tag.className = 'sel-tag';
      tag.textContent = 'Brücke';
      titleWrap.appendChild(tag);
    }

    const phasePill = document.createElement('span');
    phasePill.className = 'phase-pill phase-neutral';
    phasePill.id = 'sel-phase-pill';
    header.append(titleWrap, phasePill);
    container.appendChild(header);

    const stats = document.createElement('div');
    stats.className = 'sel-stats-grid';
    stats.append(
      this._createStatCell('Stau lokal', '0 %', 'sel-congestion-val'),
      this._createStatCell('Anlage', signal.enabled !== false ? 'Aktiv' : 'Aus', 'sel-signal-enabled-val')
    );
    container.appendChild(stats);

    const stack = document.createElement('div');
    stack.className = 'control-stack';

    // Zykluszeit
    const cycleControl = this._createSliderControl({
      id: 'sel-signal-cycle',
      label: 'Zykluszeit',
      min: 10,
      max: 44,
      step: 1,
      value: cycleSec,
      format: (v) => `${v} s`,
      onInput: (val) => {
        this.network.updateSignal(tile.gx, tile.gy, { cycleSec: val });
        const maxOff = Math.max(1, val - 1);
        offsetControl.input.max = String(maxOff);
        if (Number(offsetControl.input.value) > maxOff) {
          offsetControl.input.value = String(maxOff);
          offsetControl.valueEl.textContent = `${maxOff} s`;
          this.network.updateSignal(tile.gx, tile.gy, { offsetSec: maxOff });
        }
        this._updateSelectionLiveReadouts();
        this.mapCanvas.render();
      },
    });
    stack.appendChild(cycleControl.root);

    // Grünphase N-S (%)
    const nsControl = this._createSliderControl({
      id: 'sel-signal-ns',
      label: 'Grünphase N-S',
      min: 25,
      max: 75,
      step: 5,
      value: nsPct,
      format: (v) => `${v} %`,
      onInput: (val) => {
        this.network.updateSignal(tile.gx, tile.gy, { nsRatio: val / 100 });
        this._updateSelectionLiveReadouts();
        this.mapCanvas.render();
      },
    });
    stack.appendChild(nsControl.root);

    // Grüne-Welle-Versatz (s)
    const offsetControl = this._createSliderControl({
      id: 'sel-signal-offset',
      label: 'Grüne-Welle-Versatz',
      min: 0,
      max: Math.max(1, cycleSec - 1),
      step: 1,
      value: offsetSec,
      format: (v) => `${v} s`,
      onInput: (val) => {
        this.network.updateSignal(tile.gx, tile.gy, { offsetSec: val });
        this._updateSelectionLiveReadouts();
        this.mapCanvas.render();
      },
    });
    stack.appendChild(offsetControl.root);

    // ÖV-Priorität (Lokal)
    stack.appendChild(
      this._createSwitchControl({
        id: 'sel-signal-tsp',
        label: 'ÖV-Priorität (Ampel)',
        checked: Boolean(signal.tsp),
        onChange: (checked) => {
          this.network.updateSignal(tile.gx, tile.gy, { tsp: checked });
          this.mapCanvas.render();
        },
      })
    );

    // Ampel aktiv / inaktiv
    stack.appendChild(
      this._createSwitchControl({
        id: 'sel-signal-active',
        label: 'Lichtsignal aktiv',
        checked: signal.enabled !== false,
        onChange: (checked) => {
          this.network.updateSignal(tile.gx, tile.gy, { enabled: checked });
          const enabledVal = document.getElementById('sel-signal-enabled-val');
          if (enabledVal) enabledVal.textContent = checked ? 'Aktiv' : 'Aus';
          this._updateSelectionLiveReadouts();
          this.mapCanvas.render();
        },
      })
    );

    container.appendChild(stack);

    // 1-Click: In Kreisel umwandeln
    const btnConvert = document.createElement('button');
    btnConvert.type = 'button';
    btnConvert.id = 'btn-convert-roundabout';
    btnConvert.className = 'btn btn-action';
    btnConvert.innerHTML = `<span class="btn-icon" aria-hidden="true">${icon('roundabout', 14)}</span><span>In Kreisel umwandeln</span>`;
    btnConvert.addEventListener('click', () => {
      if (typeof this.network.convertToRoundabout === 'function') {
        this.network.convertToRoundabout(tile.gx, tile.gy);
      } else {
        this.network.setTile(tile.gx, tile.gy, 'roundabout');
      }
      this.lastSelectionSig = '';
      this._renderSelectionPanel(true);
      this._updateHoverBadge();
      this.mapCanvas.render();
    });
    container.appendChild(btnConvert);
  }

  _buildRoundaboutInspector(container, tile) {
    const header = document.createElement('div');
    header.className = 'sel-header';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'sel-title-wrap';
    const title = document.createElement('span');
    title.className = 'sel-title';
    title.textContent = tile.label ? `Kreisel ${tile.label}` : 'Kreisverkehr';
    titleWrap.appendChild(title);
    if (tile.isWater) {
      const tag = document.createElement('span');
      tag.className = 'sel-tag';
      tag.textContent = 'Brücke';
      titleWrap.appendChild(tag);
    }

    const badge = document.createElement('span');
    badge.className = 'phase-pill phase-green';
    badge.textContent = 'Kein Halt';
    header.append(titleWrap, badge);
    container.appendChild(header);

    const stats = document.createElement('div');
    stats.className = 'sel-stats-grid';
    stats.append(
      this._createStatCell('Stau lokal', '0 %', 'sel-congestion-val'),
      this._createStatCell('Vorfahrt', 'Im Kreisel')
    );
    container.appendChild(stats);

    const note = document.createElement('p');
    note.className = 'sel-note';
    note.textContent = 'Stetiger Verkehrsfluss im Gegenuhrzeigersinn ohne Rotphasen.';
    container.appendChild(note);

    const btnRestore = document.createElement('button');
    btnRestore.type = 'button';
    btnRestore.id = 'btn-convert-signal';
    btnRestore.className = 'btn btn-secondary btn-block';
    btnRestore.innerHTML = `<span class="btn-icon" aria-hidden="true">${icon('trafficLight', 14)}</span><span>Zu Kreuzung mit Ampel umbauen</span>`;
    btnRestore.addEventListener('click', () => {
      this.network.setTile(tile.gx, tile.gy, 'road');
      this.lastSelectionSig = '';
      this._renderSelectionPanel(true);
      this._updateHoverBadge();
      this.mapCanvas.render();
    });
    container.appendChild(btnRestore);
  }

  _buildTramstopInspector(container, tile) {
    const header = document.createElement('div');
    header.className = 'sel-header';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'sel-title-wrap';
    const title = document.createElement('span');
    title.className = 'sel-title';
    title.textContent = tile.label ? `Haltestelle ${tile.label}` : 'Tramhaltestelle';
    titleWrap.appendChild(title);

    const badge = document.createElement('span');
    badge.className = 'phase-pill phase-neutral';
    badge.id = 'sel-corridor-badge';
    badge.textContent = 'ÖV';
    header.append(titleWrap, badge);
    container.appendChild(header);

    const stats = document.createElement('div');
    stats.className = 'sel-stats-grid';
    stats.append(
      this._createStatCell('Wartende Fahrgäste', '0', 'sel-waiting-val'),
      this._createStatCell('Korridor-Status', '—', 'sel-corridor-val'),
      this._createStatCell('Stau lokal', '0 %', 'sel-congestion-val'),
      this._createStatCell('Einzugsgebiet', `${4 * (TILE_METERS || 50)} m`)
    );
    container.appendChild(stats);

    const note = document.createElement('p');
    note.className = 'sel-note';
    note.textContent = 'Pendler im Umkreis von 200 m wechseln bei verbundenem Korridor auf das Tram.';
    container.appendChild(note);
  }

  _buildRoadInspector(container, tile) {
    const header = document.createElement('div');
    header.className = 'sel-header';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'sel-title-wrap';
    const title = document.createElement('span');
    title.className = 'sel-title';
    if (tile.type === 'tram') {
      title.textContent = tile.isWater ? 'Trambrücke' : 'Tramtrassee';
    } else {
      title.textContent = tile.isWater ? 'Strassenbrücke' : 'Stadtstrasse';
    }
    titleWrap.appendChild(title);

    const badge = document.createElement('span');
    badge.className = 'phase-pill phase-neutral';
    badge.id = 'sel-road-state-pill';
    badge.textContent = 'Flüssig';
    header.append(titleWrap, badge);
    container.appendChild(header);

    const stats = document.createElement('div');
    stats.className = 'sel-stats-grid';
    stats.append(
      this._createStatCell('Stau lokal', '0 %', 'sel-congestion-val'),
      this._createStatCell('Nutzung', tile.type === 'tram' ? 'Tram und MIV' : '2 Spuren MIV')
    );
    container.appendChild(stats);

    const note = document.createElement('p');
    note.className = 'sel-note';
    note.textContent =
      tile.type === 'tram'
        ? 'Gleisabschnitt für VBZ-Trams und kreuzenden Individualverkehr.'
        : 'Wählen Sie eine Kreuzung für Ampelphasen oder bauen Sie direkt ein Tramgleis.';
    container.appendChild(note);
  }

  _buildZoneInspector(container, tile) {
    const isRes = tile.type === 'residential';
    const header = document.createElement('div');
    header.className = 'sel-header';

    const title = document.createElement('span');
    title.className = 'sel-title';
    title.textContent = tile.label
      ? `${isRes ? 'Quartier' : 'Zentrum'} ${tile.label}`
      : isRes
        ? 'Wohnquartier'
        : 'Arbeitszentrum';
    header.appendChild(title);
    container.appendChild(header);

    const stats = document.createElement('div');
    stats.className = 'sel-stats-grid';
    stats.append(
      this._createStatCell('Funktion', isRes ? 'Pendler-Quelle' : 'Pendler-Ziel'),
      this._createStatCell('ÖV-Anbindung', '—', 'sel-transit-access-val')
    );
    container.appendChild(stats);

    const note = document.createElement('p');
    note.className = 'sel-note';
    note.textContent = isRes
      ? 'Erzeugt Pendlerfahrten in Richtung Arbeits- und Bahnhofszonen.'
      : 'Zielpunkt für Berufsverkehr und ÖV-Linien.';
    container.appendChild(note);
  }

  _buildTerrainInspector(container, tile) {
    const header = document.createElement('div');
    header.className = 'sel-header';
    const title = document.createElement('span');
    title.className = 'sel-title';
    title.textContent = tile.type === 'water' ? 'Limmat (Gewässer)' : 'Unbebaute Parzelle';
    header.appendChild(title);
    container.appendChild(header);

    const note = document.createElement('p');
    note.className = 'sel-note';
    note.textContent =
      tile.type === 'water'
        ? 'Mit den Werkzeugen Strasse oder Tramgleis entstehen automatisch Brücken.'
        : 'Wählen Sie oben ein Bau-Werkzeug, um Strassen, Gleise oder Quartiere anzulegen.';
    container.appendChild(note);
  }

  _createStatCell(label, initialValue, valueId = '') {
    const cell = document.createElement('div');
    cell.className = 'sel-stat';
    const labelEl = document.createElement('span');
    labelEl.className = 'sel-stat-label';
    labelEl.textContent = label;
    const valEl = document.createElement('span');
    valEl.className = 'sel-stat-val';
    if (valueId) valEl.id = valueId;
    valEl.textContent = initialValue;
    cell.append(labelEl, valEl);
    return cell;
  }

  _createSliderControl({ id, label, min, max, step, value, format, onInput }) {
    const root = document.createElement('div');
    root.className = 'slider-field';

    const row = document.createElement('div');
    row.className = 'field-row';

    const labelEl = document.createElement('label');
    labelEl.className = 'field-label';
    labelEl.htmlFor = id;
    labelEl.textContent = label;

    const valueEl = document.createElement('span');
    valueEl.className = 'field-value';
    valueEl.textContent = format(value);
    row.append(labelEl, valueEl);

    const input = document.createElement('input');
    input.type = 'range';
    input.id = id;
    input.className = 'range-input';
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    input.value = String(value);
    input.addEventListener('input', () => {
      const num = Number(input.value);
      valueEl.textContent = format(num);
      onInput(num);
    });

    root.append(row, input);
    return { root, input, valueEl };
  }

  _createSwitchControl({ id, label, checked, onChange }) {
    const row = document.createElement('label');
    row.className = 'switch-row';
    row.htmlFor = id;

    const text = document.createElement('span');
    text.className = 'switch-text';
    text.textContent = label;

    const input = document.createElement('input');
    input.type = 'checkbox';
    input.id = id;
    input.className = 'switch-input';
    input.checked = Boolean(checked);
    input.addEventListener('change', () => onChange(Boolean(input.checked)));

    const track = document.createElement('span');
    track.className = 'switch-track';
    track.setAttribute('aria-hidden', 'true');

    row.append(text, input, track);
    return row;
  }

  _updateSelectionLiveReadouts() {
    const tile = this._getSelectedTileObject();
    if (!tile) return;

    const congPct = clamp(Math.round((Number(tile.congestion) || 0) * 100), 0, 100);
    const congEl = document.getElementById('sel-congestion-val');
    if (congEl) {
      congEl.textContent = `${congPct} %`;
    }

    if (tile.signal) {
      const pill = document.getElementById('sel-phase-pill');
      if (pill) {
        const state = typeof this.sim.getSignalState === 'function'
          ? this.sim.getSignalState(tile)
          : null;
        const formatted = formatPhaseStatus(tile, state);
        pill.className = `phase-pill ${formatted.tone}`;
        pill.textContent = '';
        const dot = document.createElement('span');
        dot.className = 'phase-pill-dot';
        dot.setAttribute('aria-hidden', 'true');
        pill.append(dot, document.createTextNode(formatted.text));
      }
    }

    if (tile.type === 'tramstop') {
      const picked =
        typeof this.sim.pickEntityAtGrid === 'function'
          ? this.sim.pickEntityAtGrid(tile.gx, tile.gy)
          : null;
      const waitCount =
        picked && Number.isFinite(picked.waitingPassengers)
          ? picked.waitingPassengers
          : Number(tile.waitingPassengers) || 0;
      const waitEl = document.getElementById('sel-waiting-val');
      if (waitEl) {
        waitEl.textContent = String(Math.max(0, Math.round(waitCount)));
      }
      const corrEl = document.getElementById('sel-corridor-val');
      const badge = document.getElementById('sel-corridor-badge');
      if (picked && picked.kind === 'tramstop') {
        const connected = Boolean(picked.corridorConnected);
        if (corrEl) {
          corrEl.textContent = connected
            ? `${picked.corridorLine || 'Tram'} (${picked.corridorStops || 2} Halte)`
            : 'Nicht verbunden';
        }
        if (badge) {
          badge.className = `phase-pill ${connected ? 'phase-green' : 'phase-amber'}`;
          badge.textContent = connected ? `${picked.activeTramsOnLine || 0} Trams` : 'Isoliert';
        }
      } else {
        const corridorInfo = this._findTramCorridorForStop(tile.gx, tile.gy);
        if (corrEl) {
          corrEl.textContent = corridorInfo
            ? `Linie ${corridorInfo.index} (${corridorInfo.stopCount} Halte)`
            : 'Nicht verbunden';
        }
        if (badge) {
          badge.className = `phase-pill ${corridorInfo ? 'phase-green' : 'phase-amber'}`;
          badge.textContent = corridorInfo ? 'Aktiv' : 'Isoliert';
        }
      }
    }

    if (tile.type === 'road' || tile.type === 'tram') {
      const roadPill = document.getElementById('sel-road-state-pill');
      if (roadPill) {
        const label = describeCongestionLevel(congPct);
        const tone = congPct >= 55 ? 'phase-red' : congPct >= 28 ? 'phase-amber' : 'phase-green';
        roadPill.className = `phase-pill ${tone}`;
        roadPill.textContent = label;
      }
    }

    if (tile.type === 'residential' || tile.type === 'work') {
      const accessEl = document.getElementById('sel-transit-access-val');
      if (accessEl) {
        const meters = this._findNearestConnectedTramStopMeters(tile.gx, tile.gy);
        accessEl.textContent = meters !== null ? `Tram in ${meters} m` : 'Nur MIV';
      }
    }
  }

  _syncTelemetryUi(forceChart = false) {
    const t = this.sim.getTelemetry ? this.sim.getTelemetry() : null;
    if (!t) return;

    const throughput = Math.round(Math.max(0, Number(t.throughputPerMin) || 0));
    const avgTravel = Math.max(0, Number(t.avgTravelSec) || 0);
    const congestion = clamp(Math.round(Number(t.congestionPct) || 0), 0, 100);
    const transit = clamp(Math.round(Number(t.modalSplitTransitPct) || 0), 0, 100);
    const co2 = Math.round(Math.max(0, Number(t.co2PerCommuterG) || 0));

    this.dom.kpiThroughput.textContent = String(throughput);
    this.dom.kpiTravel.textContent = avgTravel.toFixed(1);
    this.dom.kpiCongestion.textContent = String(congestion);
    this.dom.kpiTransit.textContent = String(transit);
    this.dom.kpiCo2.textContent = String(co2);

    this.dom.kpiCongestionDot.classList.toggle('is-amber', congestion >= 28 && congestion < 55);
    this.dom.kpiCongestionDot.classList.toggle('is-red', congestion >= 55);

    const activeCars = Math.max(0, Math.round(Number(t.activeCars) || 0));
    const activeTrams = Math.max(0, Math.round(Number(t.activeTrams) || 0));
    const clock = formatSimClock(t.simTimeSec);
    this.dom.hudSimMeta.textContent = `${clock} · ${activeCars} Fzg · ${activeTrams} Trams`;

    if (forceChart || t.history) {
      this.chart.setData(t.history || t);
    }

    this._renderSelectionPanel(false);
    if (this.state.hoveredTile) {
      this._updateHoverBadge();
    }
  }

  _exportCsv() {
    if (typeof this.sim.exportCSV !== 'function') return;
    const csv = this.sim.exportCSV();
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    triggerFileDownload(blob, `verkehr-${this.state.scenarioId}-messdaten.csv`, false);
  }

  _exportPng() {
    let dataUrl = '';
    if (typeof this.mapCanvas.capturePNGDataUrl === 'function') {
      dataUrl = this.mapCanvas.capturePNGDataUrl();
    } else if (this.dom.mapCanvas && typeof this.dom.mapCanvas.toDataURL === 'function') {
      dataUrl = this.dom.mapCanvas.toDataURL('image/png');
    }
    if (!dataUrl) return;
    triggerFileDownload(dataUrl, `verkehr-${this.state.scenarioId}-karte.png`, true);
  }

  _startLoop() {
    const tick = (now) => {
      if (this.isDisposed) return;
      this.rafLoopId = requestAnimationFrame(tick);

      const dtSec = Math.min(0.05, Math.max(0, (now - this.lastFrameTime) / 1000));
      this.lastFrameTime = now;

      if (this.state.isPlaying && dtSec > 0) {
        this.sim.step(dtSec);
        this.mapCanvas.render();
      }

      if (now - this.lastUiSyncTime >= 220) {
        this.lastUiSyncTime = now;
        this._syncTelemetryUi(false);
      }
    };

    this.rafLoopId = requestAnimationFrame(tick);
  }

  destroy() {
    if (this.isDisposed) return;
    this.isDisposed = true;

    if (this.rafLoopId) {
      cancelAnimationFrame(this.rafLoopId);
      this.rafLoopId = 0;
    }
    if (this.resizeRafId) {
      cancelAnimationFrame(this.resizeRafId);
      this.resizeRafId = 0;
    }
    if (this.drawerResizeRafId) {
      cancelAnimationFrame(this.drawerResizeRafId);
      this.drawerResizeRafId = 0;
    }
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }

    window.removeEventListener('pointerup', this._onPointerUpWindow);
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('beforeunload', this._onBeforeUnload);

    if (this.mapCanvas && typeof this.mapCanvas.destroy === 'function') {
      this.mapCanvas.destroy();
    }
    if (this.chart && typeof this.chart.destroy === 'function') {
      this.chart.destroy();
    }
  }
}

function boot() {
  const app = new VerkehrApp();
  window.__verkehrApp = app;
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
