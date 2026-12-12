/**
 * High-DPI Swiss Urban Cartography Map Canvas Renderer (SBB / VBZ Aesthetic).
 * Renders river & stone bridges, courtyard residential & commercial complexes,
 * connected asphalt roads, Swiss roundabouts, parallel tram rails & VBZ stops,
 * live traffic signals, IDM vehicles with brake lights, articulated VBZ trams,
 * congestion heatmap, A* route preview, selection reticle, and build tool ghost.
 *
 * Schweizer Hochdeutsch, zero external dependencies, RAF-guarded ResizeObserver.
 */

const PALETTES = Object.freeze({
  light: Object.freeze({
    outerBg: '#E9E6DD',
    paperBg: '#F2F0E9',
    paperFrame: '#C8C3B6',
    paperShadow: 'rgba(22, 24, 28, 0.08)',
    gridMinor: 'rgba(22, 24, 28, 0.055)',
    gridMajor: 'rgba(22, 24, 28, 0.10)',
    coordInk: '#6B6D73',

    waterBase: '#BDD1DE',
    waterDeep: '#AEC6D6',
    waterShore: '#91AEC0',
    waterRippleLight: 'rgba(255, 255, 255, 0.42)',
    waterRippleDark: 'rgba(92, 128, 152, 0.24)',

    bridgeShadow: 'rgba(26, 40, 52, 0.20)',
    bridgeStone: '#DDD8CB',
    bridgeStroke: '#9A9486',

    resLot: '#E7E2D6',
    resRoof: '#D7B5A5',
    resRoofShade: '#C8A08E',
    resCourtyard: '#DDDAD0',
    resCourtyardGreen: '#C7D1BE',
    resStroke: '#9D7B6B',
    buildingShadow: 'rgba(22, 24, 28, 0.10)',

    workLot: '#E2E4E6',
    workRoof: '#BDC6CF',
    workRoofShade: '#AAB6C2',
    workSkylight: 'rgba(255, 255, 255, 0.36)',
    workStroke: '#7B8794',

    curb: '#CCC7BA',
    asphalt: '#5C6068',
    asphaltRoundabout: '#565A62',
    laneDash: 'rgba(245, 243, 236, 0.72)',
    crosswalk: 'rgba(247, 245, 240, 0.86)',
    stopLine: 'rgba(248, 247, 242, 0.92)',

    islandStone: '#D9D4C8',
    islandStroke: '#9D978A',
    islandPark: '#B5C5AC',
    islandCenter: '#91A38A',

    railTie: 'rgba(30, 36, 44, 0.26)',
    railSteel: '#2E3947',
    railGlint: '#9EB0C4',

    vbzBlue: '#1A56B0',
    vbzBlueDark: '#123F84',
    vbzStripe: '#F6F8FB',
    stopPlatform: '#DCE6F5',
    stopBorder: '#1A56B0',
    stopCanopy: 'rgba(26, 86, 176, 0.18)',
    commuterFill: '#24354C',
    commuterHalo: '#FFFFFF',

    signalHousing: '#1A1D22',
    signalRim: 'rgba(255, 255, 255, 0.22)',
    signalGreen: '#209E58',
    signalAmber: '#DF9A1D',
    signalRed: '#D43A2C',

    carShadow: 'rgba(16, 18, 22, 0.24)',
    carStroke: 'rgba(18, 20, 24, 0.40)',
    carGlass: 'rgba(26, 34, 44, 0.62)',
    carHeadlight: '#FFF9DF',
    carBrake: '#E8362B',

    routeLine: 'rgba(26, 86, 176, 0.24)',
    routeHighlight: '#1A56B0',
    routeTram: 'rgba(26, 86, 176, 0.38)',

    labelInk: '#25272C',
    labelHalo: 'rgba(242, 240, 233, 0.92)',

    accent: '#1A56B0',
    accentSoft: 'rgba(26, 86, 176, 0.11)',
    eraseStroke: '#C2392B',
    eraseSoft: 'rgba(194, 57, 43, 0.14)',
    hoverInspect: 'rgba(22, 24, 28, 0.26)',

    hudBg: 'rgba(245, 243, 236, 0.90)',
    hudBorder: 'rgba(22, 24, 28, 0.16)',
    hudInk: '#3D3F45',
  }),

  dark: Object.freeze({
    outerBg: '#101216',
    paperBg: '#13161A',
    paperFrame: '#2A303A',
    paperShadow: 'rgba(0, 0, 0, 0.34)',
    gridMinor: 'rgba(244, 244, 240, 0.045)',
    gridMajor: 'rgba(244, 244, 240, 0.085)',
    coordInk: '#7E8490',

    waterBase: '#182A3B',
    waterDeep: '#132230',
    waterShore: '#2B455C',
    waterRippleLight: 'rgba(168, 204, 230, 0.17)',
    waterRippleDark: 'rgba(10, 18, 26, 0.32)',

    bridgeShadow: 'rgba(4, 8, 12, 0.44)',
    bridgeStone: '#383F4B',
    bridgeStroke: '#596374',

    resLot: '#1C1F25',
    resRoof: '#46342D',
    resRoofShade: '#392A24',
    resCourtyard: '#22262E',
    resCourtyardGreen: '#23312A',
    resStroke: '#6E5348',
    buildingShadow: 'rgba(0, 0, 0, 0.32)',

    workLot: '#1B2027',
    workRoof: '#2A3340',
    workRoofShade: '#222A35',
    workSkylight: 'rgba(196, 214, 235, 0.14)',
    workStroke: '#4B596C',

    curb: '#353C47',
    asphalt: '#242932',
    asphaltRoundabout: '#20252E',
    laneDash: 'rgba(220, 224, 232, 0.36)',
    crosswalk: 'rgba(226, 230, 238, 0.48)',
    stopLine: 'rgba(232, 235, 242, 0.62)',

    islandStone: '#313844',
    islandStroke: '#4D5768',
    islandPark: '#23362C',
    islandCenter: '#334D3F',

    railTie: 'rgba(10, 12, 16, 0.45)',
    railSteel: '#5F7492',
    railGlint: '#9CB4D4',

    vbzBlue: '#2E70DB',
    vbzBlueDark: '#1C4E9E',
    vbzStripe: '#EFF4FB',
    stopPlatform: '#1C2C45',
    stopBorder: '#4482E8',
    stopCanopy: 'rgba(68, 130, 232, 0.22)',
    commuterFill: '#D4E2F6',
    commuterHalo: '#13161A',

    signalHousing: '#0D1014',
    signalRim: 'rgba(244, 244, 240, 0.18)',
    signalGreen: '#43C47E',
    signalAmber: '#F0AE3A',
    signalRed: '#EF5B4C',

    carShadow: 'rgba(0, 0, 0, 0.44)',
    carStroke: 'rgba(8, 10, 14, 0.65)',
    carGlass: 'rgba(12, 16, 22, 0.72)',
    carHeadlight: '#FFF3C4',
    carBrake: '#FF564A',

    routeLine: 'rgba(68, 130, 232, 0.28)',
    routeHighlight: '#5A94F2',
    routeTram: 'rgba(68, 130, 232, 0.42)',

    labelInk: '#D8DCE3',
    labelHalo: 'rgba(19, 22, 26, 0.90)',

    accent: '#4482E8',
    accentSoft: 'rgba(68, 130, 232, 0.16)',
    eraseStroke: '#E36455',
    eraseSoft: 'rgba(227, 100, 85, 0.18)',
    hoverInspect: 'rgba(244, 244, 240, 0.30)',

    hudBg: 'rgba(22, 25, 31, 0.88)',
    hudBorder: 'rgba(244, 244, 240, 0.15)',
    hudInk: '#B4B8C0',
  }),
});

const SWISS_FLEET_LIGHT = Object.freeze([
  '#D9DDE2',
  '#424852',
  '#EAE7DE',
  '#6E7987',
  '#565F6C',
  '#C2C6CC',
]);

const SWISS_FLEET_DARK = Object.freeze([
  '#C5CBD4',
  '#6E7785',
  '#DDD9CF',
  '#8C99AB',
  '#9BA4B0',
  '#B0B7C2',
]);

const DELIVERY_LIGHT = '#B86A52';
const DELIVERY_DARK = '#C97B62';

const FONT_SANS =
  '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", "Helvetica Neue", Arial, sans-serif';
const FONT_MONO =
  '"SFMono-Regular", ui-monospace, Menlo, Monaco, Consolas, "Liberation Mono", monospace';

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function tileHash(gx, gy) {
  let h = (gx * 374761393 + gy * 668265263) | 0;
  h = ((h ^ (h >>> 13)) * 1274126177) | 0;
  return (h ^ (h >>> 16)) >>> 0;
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function congestionFillColor(congestion, theme) {
  const c = clamp(congestion || 0, 0, 1);
  const dark = theme === 'dark';
  if (c < 0.08) {
    return dark ? 'rgba(67, 196, 126, 0.11)' : 'rgba(31, 118, 72, 0.09)';
  }
  if (c < 0.45) {
    const t = (c - 0.08) / 0.37;
    const r = Math.round(lerp(dark ? 67 : 31, dark ? 236 : 210, t));
    const g = Math.round(lerp(dark ? 196 : 118, dark ? 164 : 138, t));
    const b = Math.round(lerp(dark ? 126 : 72, dark ? 44 : 24, t));
    const a = lerp(0.14, dark ? 0.42 : 0.36, t);
    return `rgba(${r}, ${g}, ${b}, ${a.toFixed(3)})`;
  }
  const t = (c - 0.45) / 0.55;
  const r = Math.round(lerp(dark ? 236 : 210, dark ? 238 : 196, t));
  const g = Math.round(lerp(dark ? 164 : 138, dark ? 76 : 48, t));
  const b = Math.round(lerp(dark ? 44 : 24, dark ? 64 : 36, t));
  const a = lerp(dark ? 0.42 : 0.36, dark ? 0.64 : 0.58, t);
  return `rgba(${r}, ${g}, ${b}, ${a.toFixed(3)})`;
}

export class CityMapCanvas {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {{ onHoverTile?: Function, onClickTile?: Function, onDragTile?: Function }} [callbacks]
   */
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.ctx = canvas ? canvas.getContext('2d') : null;
    this._callbacks = {
      onHoverTile: typeof callbacks.onHoverTile === 'function' ? callbacks.onHoverTile : null,
      onClickTile: typeof callbacks.onClickTile === 'function' ? callbacks.onClickTile : null,
      onDragTile: typeof callbacks.onDragTile === 'function' ? callbacks.onDragTile : null,
    };

    this.sim = null;
    this.network = null;

    this._options = {
      theme: 'light',
      showHeatmap: false,
      showRoutes: false,
      selectedTile: null,
      activeTool: 'inspect',
    };

    this._cssW = 960;
    this._cssH = 640;
    this._dpr = 1;
    this._gridW = 24;
    this._gridH = 16;
    this._tileSize = 36;
    this._originX = 24;
    this._originY = 20;
    this._mapW = 864;
    this._mapH = 576;

    this._hoverTile = null;
    this._isDragging = false;
    this._activePointerId = null;
    this._lastDragKey = null;

    this._isDisposed = false;
    this._resizeRafId = 0;
    this._resizeObserver = null;

    this._onPointerDown = this._handlePointerDown.bind(this);
    this._onPointerMove = this._handlePointerMove.bind(this);
    this._onPointerUp = this._handlePointerUp.bind(this);
    this._onPointerLeave = this._handlePointerLeave.bind(this);

    if (this.canvas) {
      this.canvas.style.touchAction = 'none';
      this.canvas.addEventListener('pointerdown', this._onPointerDown);
      this.canvas.addEventListener('pointermove', this._onPointerMove);
      this.canvas.addEventListener('pointerup', this._onPointerUp);
      this.canvas.addEventListener('pointercancel', this._onPointerUp);
      this.canvas.addEventListener('pointerleave', this._onPointerLeave);

      if (typeof ResizeObserver !== 'undefined') {
        this._resizeObserver = new ResizeObserver(() => {
          if (this._isDisposed) return;
          if (this._resizeRafId) cancelAnimationFrame(this._resizeRafId);
          this._resizeRafId = requestAnimationFrame(() => {
            this._resizeRafId = 0;
            if (this._isDisposed) return;
            this.resize();
            this.render();
          });
        });
        const target = this.canvas.parentElement || this.canvas;
        this._resizeObserver.observe(target);
      }
    }

    this.resize();
  }

  /**
   * Bind simulation and city network instances.
   * @param {object} sim
   * @param {object} [network]
   */
  setSimulation(sim, network) {
    this.sim = sim || null;
    this.network = network || (sim && sim.network) || null;
    if (this.network) {
      this._gridW = this.network.width || 24;
      this._gridH = this.network.height || 16;
    }
    this._computeLayout();
    this.render();
  }

  /**
   * Merge visual and interaction options without clearing unspecified keys.
   * @param {{ theme?: string, showHeatmap?: boolean, showRoutes?: boolean, selectedTile?: object|null, activeTool?: string }} opts
   */
  setOptions(opts = {}) {
    if (!opts || typeof opts !== 'object') return;
    if ('theme' in opts && opts.theme) {
      this._options.theme = opts.theme === 'dark' ? 'dark' : 'light';
    }
    if ('showHeatmap' in opts) {
      this._options.showHeatmap = Boolean(opts.showHeatmap);
    }
    if ('showRoutes' in opts) {
      this._options.showRoutes = Boolean(opts.showRoutes);
    }
    if ('selectedTile' in opts) {
      this._options.selectedTile = opts.selectedTile || null;
    }
    if ('activeTool' in opts && opts.activeTool) {
      this._options.activeTool = String(opts.activeTool);
      this._updateCursorStyle();
    }
    this.render();
  }

  /**
   * Update backing store size for crisp HiDPI display and letterboxed 24x16 framing.
   */
  resize() {
    if (this._isDisposed || !this.canvas || !this.ctx) return;

    const parent = this.canvas.parentElement;
    const rect = this.canvas.getBoundingClientRect();
    const pRect = parent ? parent.getBoundingClientRect() : null;

    const cssW = Math.max(200, Math.round(rect.width || (pRect ? pRect.width : 0) || this._cssW));
    const cssH = Math.max(160, Math.round(rect.height || (pRect ? pRect.height : 0) || this._cssH));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    this._cssW = cssW;
    this._cssH = cssH;
    this._dpr = dpr;

    const targetW = Math.round(cssW * dpr);
    const targetH = Math.round(cssH * dpr);
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }

    this._computeLayout();
  }

  /**
   * Render a crisp PNG snapshot of the current cartographic map.
   * @returns {string}
   */
  capturePNGDataUrl() {
    if (this._isDisposed || !this.canvas) return '';
    this.render();
    try {
      return this.canvas.toDataURL('image/png');
    } catch {
      return '';
    }
  }

  /**
   * Dispose observers, pending frames, and pointer event listeners.
   */
  destroy() {
    this._isDisposed = true;
    if (this._resizeRafId) {
      cancelAnimationFrame(this._resizeRafId);
      this._resizeRafId = 0;
    }
    if (this._resizeObserver) {
      this._resizeObserver.disconnect();
      this._resizeObserver = null;
    }
    if (this.canvas) {
      this.canvas.removeEventListener('pointerdown', this._onPointerDown);
      this.canvas.removeEventListener('pointermove', this._onPointerMove);
      this.canvas.removeEventListener('pointerup', this._onPointerUp);
      this.canvas.removeEventListener('pointercancel', this._onPointerUp);
      this.canvas.removeEventListener('pointerleave', this._onPointerLeave);
    }
  }

  /**
   * Render complete cartographic scene layer by layer.
   */
  render() {
    if (this._isDisposed || !this.ctx) return;

    const ctx = this.ctx;
    const pal = PALETTES[this._options.theme] || PALETTES.light;
    const w = this._cssW;
    const h = this._cssH;

    ctx.save();
    ctx.setTransform(this._dpr, 0, 0, this._dpr, 0, 0);

    // Outer desk / letterbox canvas background
    ctx.fillStyle = pal.outerBg;
    ctx.fillRect(0, 0, w, h);

    if (!this.network) {
      ctx.restore();
      return;
    }

    const ox = this._originX;
    const oy = this._originY;
    const mw = this._mapW;
    const mh = this._mapH;
    const ts = this._tileSize;
    const gw = this._gridW;
    const gh = this._gridH;

    // Subtle paper plate shadow & Swiss map sheet
    ctx.fillStyle = pal.paperShadow;
    ctx.fillRect(ox + 2, oy + 3, mw, mh);

    ctx.fillStyle = pal.paperBg;
    ctx.fillRect(ox, oy, mw, mh);

    // Clip map layers cleanly to the 24x16 cartographic sheet
    ctx.save();
    ctx.beginPath();
    ctx.rect(ox, oy, mw, mh);
    ctx.clip();

    const simTimeSec = this._getSimTime();

    // Layer 1: 50m survey block grid + Limmat river + bridge abutments
    this._drawSurveyGrid(ctx, pal, ox, oy, mw, mh, ts, gw, gh);
    this._drawWaterLayer(ctx, pal, ox, oy, ts, gw, gh, simTimeSec);
    this._drawBridgeAbutments(ctx, pal, ox, oy, ts, gw, gh);

    // Layer 2: Architectural residential & commercial building blocks
    this._drawBuildingBlocks(ctx, pal, ox, oy, ts, gw, gh);

    // Layer 3: Continuous connected asphalt road network & Kreisverkehr
    this._drawRoadNetwork(ctx, pal, ox, oy, ts, gw, gh);

    // Layer 4: Parallel steel tram rails & VBZ Cobalt Haltestellen
    this._drawTramInfrastructure(ctx, pal, ox, oy, ts, gw, gh);

    // Layer 5: Optional translucent Stau-Heatmap overlay
    if (this._options.showHeatmap) {
      this._drawHeatmapOverlay(ctx, ox, oy, ts, gw, gh);
    }

    // Layer 6: Optional A* route preview lines
    if (this._options.showRoutes) {
      this._drawRoutePreview(ctx, pal, ox, oy, ts);
    }

    // Layer 7: Traffic signal heads at signalized intersections
    this._drawTrafficSignals(ctx, pal, ox, oy, ts, gw, gh);

    // Layer 8: Vehicles & articulated 2-segment VBZ trams
    this._drawAgents(ctx, pal, ox, oy, ts);

    // Layer 9: Swiss district micro-labels (haloed for crisp legibility)
    this._drawDistrictLabels(ctx, pal, ox, oy, ts, gw, gh);

    // Layer 10: Selection frame & hover build-tool footprint preview
    this._drawSelectionAndHover(ctx, pal, ox, oy, ts);

    // Quiet embedded Swisstopo 100m scale bar & optional heatmap mini-key
    this._drawCartographicChrome(ctx, pal, ox, oy, mw, mh, ts);

    ctx.restore();

    // Crisp 1px outer map plate hairline frame + coordinate margin ticks
    ctx.strokeStyle = pal.paperFrame;
    ctx.lineWidth = 1;
    ctx.strokeRect(Math.round(ox) + 0.5, Math.round(oy) + 0.5, Math.round(mw) - 1, Math.round(mh) - 1);
    this._drawCoordinateTicks(ctx, pal, ox, oy, mw, mh, ts, gw, gh);

    ctx.restore();
  }

  /* -------------------------------------------------------------------------- */
  /* Layout & Pointer Coordinate Conversion                                     */
  /* -------------------------------------------------------------------------- */

  _computeLayout() {
    const gw = this._gridW || 24;
    const gh = this._gridH || 16;
    const compact = this._cssW < 520 || this._cssH < 360;
    const padX = compact ? 10 : clamp(Math.round(this._cssW * 0.022), 14, 26);
    const padY = compact ? 10 : clamp(Math.round(this._cssH * 0.024), 14, 24);

    const availW = Math.max(120, this._cssW - padX * 2);
    const availH = Math.max(80, this._cssH - padY * 2);

    const ts = Math.min(availW / gw, availH / gh);
    this._tileSize = ts;
    this._mapW = ts * gw;
    this._mapH = ts * gh;
    this._originX = Math.floor((this._cssW - this._mapW) * 0.5);
    const extraY = this._cssH - this._mapH;
    const hudBias = extraY > 40 ? Math.min(18, Math.floor((extraY - 28) * 0.35)) : 0;
    this._originY = Math.max(padY, Math.floor(extraY * 0.5) - hudBias);
  }

  _clientToGrid(clientX, clientY) {
    if (!this.canvas) return null;
    const rect = this.canvas.getBoundingClientRect();
    const lx = clientX - rect.left;
    const ly = clientY - rect.top;

    const gx = Math.floor((lx - this._originX) / this._tileSize);
    const gy = Math.floor((ly - this._originY) / this._tileSize);

    if (gx < 0 || gx >= this._gridW || gy < 0 || gy >= this._gridH) {
      return null;
    }
    return { gx, gy };
  }

  _updateCursorStyle() {
    if (!this.canvas) return;
    const tool = this._options.activeTool;
    if (tool === 'inspect' || tool === 'cursor') {
      this.canvas.style.cursor = 'pointer';
    } else {
      this.canvas.style.cursor = 'crosshair';
    }
  }

  _emitTileCallback(fn, cell) {
    if (!fn) return;
    if (!cell) {
      if (fn.length === 1) {
        fn(null);
      } else {
        fn(null, null, null);
      }
      return;
    }
    const tile = this._getTile(cell.gx, cell.gy) || { gx: cell.gx, gy: cell.gy };
    if (fn.length === 1) {
      fn(tile);
    } else {
      fn(cell.gx, cell.gy, tile);
    }
  }

  _handlePointerDown(e) {
    if (this._isDisposed) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    const cell = this._clientToGrid(e.clientX, e.clientY);
    this._hoverTile = cell;
    this._activePointerId = e.pointerId;

    if (cell) {
      this._isDragging = true;
      this._lastDragKey = `${cell.gx},${cell.gy}`;
      try {
        this.canvas.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture failures on synthetic events
      }
      this._emitTileCallback(this._callbacks.onClickTile, cell);
    }
    this.render();
  }

  _handlePointerMove(e) {
    if (this._isDisposed) return;
    const cell = this._clientToGrid(e.clientX, e.clientY);
    const prev = this._hoverTile;
    const changed =
      (prev === null) !== (cell === null) ||
      (prev && cell && (prev.gx !== cell.gx || prev.gy !== cell.gy));

    if (changed) {
      this._hoverTile = cell;
      this._emitTileCallback(this._callbacks.onHoverTile, cell);
    }

    if (this._isDragging && cell) {
      const key = `${cell.gx},${cell.gy}`;
      if (key !== this._lastDragKey) {
        this._lastDragKey = key;
        const tool = this._options.activeTool;
        const isInspect = tool === 'inspect' || tool === 'cursor';
        if (!isInspect && this._callbacks.onDragTile) {
          this._emitTileCallback(this._callbacks.onDragTile, cell);
        }
      }
    }

    if (changed) {
      this.render();
    }
  }

  _handlePointerUp(e) {
    if (this._isDisposed) return;
    if (this._activePointerId !== null && e.pointerId === this._activePointerId) {
      try {
        if (this.canvas.hasPointerCapture(e.pointerId)) {
          this.canvas.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore release errors
      }
      this._activePointerId = null;
    }
    this._isDragging = false;
    this._lastDragKey = null;
  }

  _handlePointerLeave() {
    if (this._isDisposed || this._isDragging) return;
    if (this._hoverTile !== null) {
      this._hoverTile = null;
      this._emitTileCallback(this._callbacks.onHoverTile, null);
      this.render();
    }
  }

  /* -------------------------------------------------------------------------- */
  /* Network Helpers                                                            */
  /* -------------------------------------------------------------------------- */

  _getTile(gx, gy) {
    if (!this.network || gx < 0 || gy < 0 || gx >= this._gridW || gy >= this._gridH) {
      return null;
    }
    return this.network.getTile(gx, gy);
  }

  _isDrivable(gx, gy) {
    if (!this.network || gx < 0 || gy < 0 || gx >= this._gridW || gy >= this._gridH) {
      return false;
    }
    if (typeof this.network.isDrivable === 'function') {
      return this.network.isDrivable(gx, gy);
    }
    const t = this._getTile(gx, gy);
    return Boolean(
      t &&
        (t.type === 'road' ||
          t.type === 'roundabout' ||
          t.type === 'tram' ||
          t.type === 'tramstop')
    );
  }

  _isTrack(gx, gy) {
    if (!this.network || gx < 0 || gy < 0 || gx >= this._gridW || gy >= this._gridH) {
      return false;
    }
    if (typeof this.network.isTramTrack === 'function') {
      return this.network.isTramTrack(gx, gy);
    }
    const t = this._getTile(gx, gy);
    return Boolean(t && (t.type === 'tram' || t.type === 'tramstop'));
  }

  _isWaterTile(gx, gy) {
    const t = this._getTile(gx, gy);
    return Boolean(t && (t.type === 'water' || t.isWater || t.bridge));
  }

  _getSimTime() {
    if (!this.sim) return 0;
    if (typeof this.sim.simTimeSec === 'number') return this.sim.simTimeSec;
    if (typeof this.sim.getTelemetry === 'function') {
      const tel = this.sim.getTelemetry();
      if (tel && typeof tel.simTimeSec === 'number') return tel.simTimeSec;
    }
    return 0;
  }

  /* -------------------------------------------------------------------------- */
  /* Layer 1: Survey Grid, Limmat River & Stone Bridges                         */
  /* -------------------------------------------------------------------------- */

  _drawSurveyGrid(ctx, pal, ox, oy, mw, mh, ts, gw, gh) {
    ctx.lineWidth = 1;

    for (let x = 1; x < gw; x++) {
      const px = Math.round(ox + x * ts) + 0.5;
      ctx.strokeStyle = x % 4 === 0 ? pal.gridMajor : pal.gridMinor;
      ctx.beginPath();
      ctx.moveTo(px, oy);
      ctx.lineTo(px, oy + mh);
      ctx.stroke();
    }

    for (let y = 1; y < gh; y++) {
      const py = Math.round(oy + y * ts) + 0.5;
      ctx.strokeStyle = y % 4 === 0 ? pal.gridMajor : pal.gridMinor;
      ctx.beginPath();
      ctx.moveTo(ox, py);
      ctx.lineTo(ox + mw, py);
      ctx.stroke();
    }
  }

  _drawWaterLayer(ctx, pal, ox, oy, ts, gw, gh, simTimeSec) {
    const flowShift = (simTimeSec * 0.14) % 1;

    // Pass 1A: Continuous water body
    ctx.fillStyle = pal.waterBase;
    for (let gy = 0; gy < gh; gy++) {
      for (let gx = 0; gx < gw; gx++) {
        if (!this._isWaterTile(gx, gy)) continue;
        const x = ox + gx * ts;
        const y = oy + gy * ts;
        // Slight +0.6 overlap prevents hairline subpixel gaps between adjacent water tiles
        ctx.fillRect(x - 0.3, y - 0.3, ts + 0.6, ts + 0.6);
      }
    }

    // Pass 1B: Inner shore shading, calm embankment edge & gentle river currents
    for (let gy = 0; gy < gh; gy++) {
      for (let gx = 0; gx < gw; gx++) {
        if (!this._isWaterTile(gx, gy)) continue;
        const x = ox + gx * ts;
        const y = oy + gy * ts;

        const wN = this._isWaterTile(gx, gy - 1);
        const wS = this._isWaterTile(gx, gy + 1);
        const wW = this._isWaterTile(gx - 1, gy);
        const wE = this._isWaterTile(gx + 1, gy);

        const bankDepth = Math.max(2, ts * 0.12);
        ctx.fillStyle = pal.waterDeep;
        if (!wW) ctx.fillRect(x, y, bankDepth, ts);
        if (!wE) ctx.fillRect(x + ts - bankDepth, y, bankDepth, ts);
        if (!wN) ctx.fillRect(x, y, ts, bankDepth);
        if (!wS) ctx.fillRect(x, y + ts - bankDepth, ts, bankDepth);

        // Crisp stone river embankment shore line
        ctx.strokeStyle = pal.waterShore;
        ctx.lineWidth = Math.max(1.2, ts * 0.045);
        ctx.beginPath();
        if (!wW) {
          ctx.moveTo(x + 0.5, y);
          ctx.lineTo(x + 0.5, y + ts);
        }
        if (!wE) {
          ctx.moveTo(x + ts - 0.5, y);
          ctx.lineTo(x + ts - 0.5, y + ts);
        }
        if (!wN) {
          ctx.moveTo(x, y + 0.5);
          ctx.lineTo(x + ts, y + 0.5);
        }
        if (!wS) {
          ctx.moveTo(x, y + ts - 0.5);
          ctx.lineTo(x + ts, y + ts - 0.5);
        }
        ctx.stroke();

        // Gentle deterministic Limmat current strokes (flowing N->S)
        const h = tileHash(gx, gy);
        if ((h & 3) !== 0 && ts >= 16) {
          const rx = x + ts * (0.24 + ((h >> 4) % 52) / 100);
          const phase = (((h >> 10) % 100) / 100 + flowShift) % 1;
          const ry = y + phase * ts * 0.72 + ts * 0.12;
          const rLen = ts * 0.24;

          ctx.strokeStyle = (h & 4) ? pal.waterRippleLight : pal.waterRippleDark;
          ctx.lineWidth = Math.max(1, ts * 0.032);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(rx, ry);
          ctx.quadraticCurveTo(rx + ts * 0.035, ry + rLen * 0.5, rx - ts * 0.015, ry + rLen);
          ctx.stroke();
        }
      }
    }
  }

  _drawBridgeAbutments(ctx, pal, ox, oy, ts, gw, gh) {
    const roadW = ts * 0.62;
    const parapet = Math.max(2.5, ts * 0.11);
    const bridgeW = roadW + parapet * 2;
    const shadowOff = Math.max(2, ts * 0.09);

    for (let gy = 0; gy < gh; gy++) {
      for (let gx = 0; gx < gw; gx++) {
        const tile = this._getTile(gx, gy);
        if (!tile) continue;
        const isBridge = (tile.isWater || tile.bridge) && this._isDrivable(gx, gy);
        if (!isBridge) continue;

        const x = ox + gx * ts;
        const y = oy + gy * ts;
        const cx = x + ts * 0.5;
        const cy = y + ts * 0.5;

        const nD = this._isDrivable(gx, gy - 1);
        const sD = this._isDrivable(gx, gy + 1);
        const wD = this._isDrivable(gx - 1, gy);
        const eD = this._isDrivable(gx + 1, gy);
        const horizontal = eD || wD || !(nD || sD);
        const vertical = (nD || sD) && !(eD || wD);

        // Cast shadow on water below bridge deck
        ctx.fillStyle = pal.bridgeShadow;
        if (vertical) {
          ctx.fillRect(cx - bridgeW * 0.5 + shadowOff, y, bridgeW, ts);
        } else {
          ctx.fillRect(x, cy - bridgeW * 0.5 + shadowOff, ts, bridgeW);
        }

        // Stone bridge deck & parapets
        ctx.fillStyle = pal.bridgeStone;
        ctx.strokeStyle = pal.bridgeStroke;
        ctx.lineWidth = Math.max(1, ts * 0.035);

        if (vertical) {
          const bx = cx - bridgeW * 0.5;
          ctx.fillRect(bx, y - 0.5, bridgeW, ts + 1);
          ctx.beginPath();
          ctx.moveTo(bx, y);
          ctx.lineTo(bx, y + ts);
          ctx.moveTo(bx + bridgeW, y);
          ctx.lineTo(bx + bridgeW, y + ts);
          ctx.stroke();

          // Stone pier buttresses on outer side
          const pierW = Math.max(2, ts * 0.07);
          const pierH = Math.max(2.5, ts * 0.14);
          ctx.fillRect(bx - pierW * 0.6, cy - pierH * 0.5, pierW, pierH);
          ctx.fillRect(bx + bridgeW - pierW * 0.4, cy - pierH * 0.5, pierW, pierH);
        } else if (horizontal) {
          const by = cy - bridgeW * 0.5;
          ctx.fillRect(x - 0.5, by, ts + 1, bridgeW);
          ctx.beginPath();
          ctx.moveTo(x, by);
          ctx.lineTo(x + ts, by);
          ctx.moveTo(x, by + bridgeW);
          ctx.lineTo(x + ts, by + bridgeW);
          ctx.stroke();

          // Stone pier buttresses along bridge edge
          const pierW = Math.max(2.5, ts * 0.14);
          const pierH = Math.max(2, ts * 0.07);
          ctx.fillRect(cx - pierW * 0.5, by - pierH * 0.6, pierW, pierH);
          ctx.fillRect(cx - pierW * 0.5, by + bridgeW - pierH * 0.4, pierW, pierH);
        }
      }
    }
  }

  /* -------------------------------------------------------------------------- */
  /* Layer 2: Architectural Residential & Work Blocks                           */
  /* -------------------------------------------------------------------------- */

  _drawBuildingBlocks(ctx, pal, ox, oy, ts, gw, gh) {
    const pad = ts * 0.07;
    const shadowD = Math.max(1.2, ts * 0.055);

    for (let gy = 0; gy < gh; gy++) {
      for (let gx = 0; gx < gw; gx++) {
        const tile = this._getTile(gx, gy);
        if (!tile) continue;
        if (tile.type !== 'residential' && tile.type !== 'work') continue;

        const x = ox + gx * ts;
        const y = oy + gy * ts;
        const h = tileHash(gx, gy);

        if (tile.type === 'residential') {
          this._drawResidentialTile(ctx, pal, x, y, ts, pad, shadowD, h);
        } else {
          this._drawWorkTile(ctx, pal, x, y, ts, pad, shadowD, h);
        }
      }
    }
  }

  _drawResidentialTile(ctx, pal, x, y, ts, pad, shadowD, hash) {
    // Parcel ground
    ctx.fillStyle = pal.resLot;
    ctx.fillRect(x + pad * 0.5, y + pad * 0.5, ts - pad, ts - pad);

    const bx = x + pad * 1.45;
    const by = y + pad * 1.45;
    const bw = ts - pad * 2.9;
    const bh = ts - pad * 2.9;
    const variant = hash % 3;

    if (variant === 0) {
      // Classic Swiss Blockrandbebauung (perimeter block with inner courtyard)
      ctx.fillStyle = pal.buildingShadow;
      ctx.fillRect(bx + shadowD, by + shadowD, bw, bh);

      ctx.fillStyle = pal.resRoof;
      ctx.fillRect(bx, by, bw, bh);

      // Subtle shaded SE roof slope facet
      ctx.fillStyle = pal.resRoofShade;
      ctx.beginPath();
      ctx.moveTo(bx + bw, by);
      ctx.lineTo(bx + bw, by + bh);
      ctx.lineTo(bx, by + bh);
      ctx.lineTo(bx + bw * 0.25, by + bh * 0.75);
      ctx.lineTo(bx + bw * 0.75, by + bh * 0.75);
      ctx.lineTo(bx + bw * 0.75, by + bh * 0.25);
      ctx.closePath();
      ctx.fill();

      // Inner courtyard cutout
      const cw = bw * 0.42;
      const ch = bh * 0.42;
      const cx = bx + (bw - cw) * 0.5;
      const cy = by + (bh - ch) * 0.5;
      ctx.fillStyle = (hash & 8) ? pal.resCourtyardGreen : pal.resCourtyard;
      ctx.fillRect(cx, cy, cw, ch);

      ctx.strokeStyle = pal.resStroke;
      ctx.lineWidth = Math.max(0.8, ts * 0.028);
      ctx.strokeRect(bx, by, bw, bh);
      ctx.strokeRect(cx, cy, cw, ch);
    } else if (variant === 1) {
      // Twin parallel Swiss apartment gabled wings
      const gap = Math.max(2, bw * 0.14);
      const wingW = (bw - gap) * 0.5;
      const horiz = (hash & 4) !== 0;

      for (let i = 0; i < 2; i++) {
        const wx = horiz ? bx : bx + i * (wingW + gap);
        const wy = horiz ? by + i * (wingW + gap) : by;
        const ww = horiz ? bw : wingW;
        const wh = horiz ? wingW : bh;

        ctx.fillStyle = pal.buildingShadow;
        ctx.fillRect(wx + shadowD, wy + shadowD, ww, wh);

        ctx.fillStyle = pal.resRoof;
        ctx.fillRect(wx, wy, ww, wh);

        // Pitched roof ridge shading
        ctx.fillStyle = pal.resRoofShade;
        if (horiz) {
          ctx.fillRect(wx, wy + wh * 0.5, ww, wh * 0.5);
        } else {
          ctx.fillRect(wx + ww * 0.5, wy, ww * 0.5, wh);
        }

        ctx.strokeStyle = pal.resStroke;
        ctx.lineWidth = Math.max(0.8, ts * 0.026);
        ctx.strokeRect(wx, wy, ww, wh);
      }
    } else {
      // L-shaped Zurich residential block with small garden pocket
      const thick = bw * 0.44;
      ctx.fillStyle = pal.buildingShadow;
      ctx.fillRect(bx + shadowD, by + shadowD, bw, thick);
      ctx.fillRect(bx + shadowD, by + shadowD, thick, bh);

      ctx.fillStyle = pal.resCourtyardGreen;
      ctx.fillRect(bx + thick + 1, by + thick + 1, bw - thick - 1, bh - thick - 1);

      ctx.fillStyle = pal.resRoof;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + bw, by);
      ctx.lineTo(bx + bw, by + thick);
      ctx.lineTo(bx + thick, by + thick);
      ctx.lineTo(bx + thick, by + bh);
      ctx.lineTo(bx, by + bh);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = pal.resStroke;
      ctx.lineWidth = Math.max(0.8, ts * 0.028);
      ctx.stroke();
    }
  }

  _drawWorkTile(ctx, pal, x, y, ts, pad, shadowD, hash) {
    // Cool urban station / commercial plaza parcel
    ctx.fillStyle = pal.workLot;
    ctx.fillRect(x + pad * 0.4, y + pad * 0.4, ts - pad * 0.8, ts - pad * 0.8);

    const bx = x + pad * 1.3;
    const by = y + pad * 1.3;
    const bw = ts - pad * 2.6;
    const bh = ts - pad * 2.6;
    const variant = hash % 3;

    ctx.fillStyle = pal.buildingShadow;
    ctx.fillRect(bx + shadowD, by + shadowD, bw, bh);

    ctx.fillStyle = pal.workRoof;
    ctx.fillRect(bx, by, bw, bh);

    if (variant === 0) {
      // Swiss Hauptbahnhof / commercial hall with skylight roof ribs
      ctx.fillStyle = pal.workRoofShade;
      ctx.fillRect(bx + bw * 0.12, by + bh * 0.16, bw * 0.76, bh * 0.68);

      ctx.strokeStyle = pal.workSkylight;
      ctx.lineWidth = Math.max(1, ts * 0.045);
      const ribs = 3;
      for (let i = 1; i <= ribs; i++) {
        const ry = by + (bh * i) / (ribs + 1);
        ctx.beginPath();
        ctx.moveTo(bx + bw * 0.15, ry);
        ctx.lineTo(bx + bw * 0.85, ry);
        ctx.stroke();
      }
    } else if (variant === 1) {
      // Stepped modern Zurich office tower podium + core
      const coreW = bw * 0.54;
      const coreH = bh * 0.54;
      const cx = bx + (bw - coreW) * 0.5;
      const cy = by + (bh - coreH) * 0.5;
      ctx.fillStyle = pal.workRoofShade;
      ctx.fillRect(cx + shadowD * 0.5, cy + shadowD * 0.5, coreW, coreH);
      ctx.fillStyle = pal.workRoof;
      ctx.fillRect(cx, cy, coreW, coreH);
      ctx.strokeStyle = pal.workStroke;
      ctx.lineWidth = Math.max(0.75, ts * 0.024);
      ctx.strokeRect(cx, cy, coreW, coreH);
    } else {
      // Dual parallel modernist commercial wings with central atrium
      const wingH = bh * 0.36;
      ctx.fillStyle = pal.workRoofShade;
      ctx.fillRect(bx + bw * 0.1, by + wingH, bw * 0.8, bh - wingH * 2);
      ctx.fillStyle = pal.workSkylight;
      ctx.fillRect(bx + bw * 0.16, by + wingH + bh * 0.05, bw * 0.68, bh - wingH * 2 - bh * 0.1);
    }

    ctx.strokeStyle = pal.workStroke;
    ctx.lineWidth = Math.max(0.85, ts * 0.03);
    ctx.strokeRect(bx, by, bw, bh);
  }

  /* -------------------------------------------------------------------------- */
  /* Layer 3: Continuous Connected Asphalt Road Network & Swiss Kreisverkehr    */
  /* -------------------------------------------------------------------------- */

  _drawRoadNetwork(ctx, pal, ox, oy, ts, gw, gh) {
    const roadW = ts * 0.62;
    const curbPad = Math.max(1.5, ts * 0.06);
    const outerW = roadW + curbPad * 2;

    // Pass 3A: Continuous curb / sidewalk border envelope
    ctx.fillStyle = pal.curb;
    for (let gy = 0; gy < gh; gy++) {
      for (let gx = 0; gx < gw; gx++) {
        const tile = this._getTile(gx, gy);
        if (!tile || !this._isDrivable(gx, gy)) continue;

        const x = ox + gx * ts;
        const y = oy + gy * ts;
        const cx = x + ts * 0.5;
        const cy = y + ts * 0.5;
        const half = outerW * 0.5;

        if (tile.type === 'roundabout') {
          ctx.beginPath();
          ctx.arc(cx, cy, ts * 0.49, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(cx - half, cy - half, outerW, outerW);
        }

        if (this._isDrivable(gx, gy - 1)) ctx.fillRect(cx - half, y, outerW, ts * 0.5);
        if (this._isDrivable(gx, gy + 1)) ctx.fillRect(cx - half, cy, outerW, ts * 0.5);
        if (this._isDrivable(gx - 1, gy)) ctx.fillRect(x, cy - half, ts * 0.5, outerW);
        if (this._isDrivable(gx + 1, gy)) ctx.fillRect(cx, cy - half, ts * 0.5, outerW);
      }
    }

    // Pass 3B: Continuous connected asphalt surface
    for (let gy = 0; gy < gh; gy++) {
      for (let gx = 0; gx < gw; gx++) {
        const tile = this._getTile(gx, gy);
        if (!tile || !this._isDrivable(gx, gy)) continue;

        const x = ox + gx * ts;
        const y = oy + gy * ts;
        const cx = x + ts * 0.5;
        const cy = y + ts * 0.5;
        const half = roadW * 0.5;

        ctx.fillStyle = tile.type === 'roundabout' ? pal.asphaltRoundabout : pal.asphalt;
        if (tile.type === 'roundabout') {
          ctx.beginPath();
          ctx.arc(cx, cy, ts * 0.45, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(cx - half, cy - half, roadW, roadW);
        }

        // Extend slightly by +0.5px to prevent anti-alias hairlines between adjacent tiles
        if (this._isDrivable(gx, gy - 1)) ctx.fillRect(cx - half, y - 0.4, roadW, ts * 0.5 + 0.5);
        if (this._isDrivable(gx, gy + 1)) ctx.fillRect(cx - half, cy - 0.1, roadW, ts * 0.5 + 0.5);
        if (this._isDrivable(gx - 1, gy)) ctx.fillRect(x - 0.4, cy - half, ts * 0.5 + 0.5, roadW);
        if (this._isDrivable(gx + 1, gy)) ctx.fillRect(cx - 0.1, cy - half, ts * 0.5 + 0.5, roadW);
      }
    }

    // Pass 3C: Lane dividers, zebra crosswalks, stop lines & Swiss roundabouts
    for (let gy = 0; gy < gh; gy++) {
      for (let gx = 0; gx < gw; gx++) {
        const tile = this._getTile(gx, gy);
        if (!tile || !this._isDrivable(gx, gy)) continue;

        const x = ox + gx * ts;
        const y = oy + gy * ts;
        const cx = x + ts * 0.5;
        const cy = y + ts * 0.5;

        if (tile.type === 'roundabout') {
          this._drawRoundaboutDetail(ctx, pal, cx, cy, ts);
          continue;
        }

        const nD = this._isDrivable(gx, gy - 1);
        const sD = this._isDrivable(gx, gy + 1);
        const wD = this._isDrivable(gx - 1, gy);
        const eD = this._isDrivable(gx + 1, gy);
        const deg = (nD ? 1 : 0) + (sD ? 1 : 0) + (wD ? 1 : 0) + (eD ? 1 : 0);
        const isTrack = tile.type === 'tram' || tile.type === 'tramstop';

        // Dashed center lane dividers (omit on pure tram tracks so steel rails read cleanly)
        if (!isTrack && deg > 0) {
          ctx.save();
          ctx.strokeStyle = pal.laneDash;
          ctx.lineWidth = Math.max(1, ts * 0.032);
          ctx.setLineDash([Math.max(2.5, ts * 0.11), Math.max(2.5, ts * 0.10)]);

          const innerGap = deg >= 3 ? roadW * 0.52 : 0;

          if (nD && sD && !wD && !eD) {
            ctx.beginPath();
            ctx.moveTo(cx, y);
            ctx.lineTo(cx, y + ts);
            ctx.stroke();
          } else if (wD && eD && !nD && !sD) {
            ctx.beginPath();
            ctx.moveTo(x, cy);
            ctx.lineTo(x + ts, cy);
            ctx.stroke();
          } else {
            ctx.beginPath();
            if (nD) {
              ctx.moveTo(cx, y);
              ctx.lineTo(cx, cy - innerGap);
            }
            if (sD) {
              ctx.moveTo(cx, y + ts);
              ctx.lineTo(cx, cy + innerGap);
            }
            if (wD) {
              ctx.moveTo(x, cy);
              ctx.lineTo(cx - innerGap, cy);
            }
            if (eD) {
              ctx.moveTo(x + ts, cy);
              ctx.lineTo(cx + innerGap, cy);
            }
            ctx.stroke();
          }
          ctx.restore();
        }

        // Zebra crosswalk stripes & stop lines at intersections
        if (deg >= 3 && ts >= 18) {
          const hasSignal = Boolean(tile.signal && tile.signal.enabled);
          this._drawIntersectionMarkings(ctx, pal, x, y, cx, cy, ts, roadW, {
            nD,
            sD,
            wD,
            eD,
            hasSignal,
          });
        }
      }
    }
  }

  _drawIntersectionMarkings(ctx, pal, x, y, cx, cy, ts, roadW, flags) {
    const { nD, sD, wD, eD, hasSignal } = flags;
    const stripeLen = Math.max(2.5, ts * 0.105);
    const stripeW = Math.max(1.2, ts * 0.042);
    const margin = ts * 0.06;
    const half = roadW * 0.44;
    const stripes = 5;

    ctx.fillStyle = pal.crosswalk;

    if (nD) {
      for (let i = 0; i < stripes; i++) {
        const sx = cx - half + (i + 0.25) * ((half * 2) / stripes);
        ctx.fillRect(sx, y + margin, stripeW, stripeLen);
      }
    }
    if (sD) {
      for (let i = 0; i < stripes; i++) {
        const sx = cx - half + (i + 0.25) * ((half * 2) / stripes);
        ctx.fillRect(sx, y + ts - margin - stripeLen, stripeW, stripeLen);
      }
    }
    if (wD) {
      for (let i = 0; i < stripes; i++) {
        const sy = cy - half + (i + 0.25) * ((half * 2) / stripes);
        ctx.fillRect(x + margin, sy, stripeLen, stripeW);
      }
    }
    if (eD) {
      for (let i = 0; i < stripes; i++) {
        const sy = cy - half + (i + 0.25) * ((half * 2) / stripes);
        ctx.fillRect(x + ts - margin - stripeLen, sy, stripeLen, stripeW);
      }
    }

    // Crisp right-hand approach stop bars on signalized intersections
    if (hasSignal) {
      ctx.strokeStyle = pal.stopLine;
      ctx.lineWidth = Math.max(1.2, ts * 0.038);
      ctx.beginPath();
      const barOff = margin + stripeLen + Math.max(1.5, ts * 0.045);
      // North approach southbound drives on right-hand side (west half: cx - half .. cx)
      if (nD) {
        ctx.moveTo(cx - half, y + barOff);
        ctx.lineTo(cx - ts * 0.03, y + barOff);
      }
      // South approach northbound drives on right-hand side (east half: cx .. cx + half)
      if (sD) {
        ctx.moveTo(cx + ts * 0.03, y + ts - barOff);
        ctx.lineTo(cx + half, y + ts - barOff);
      }
      // West approach eastbound drives on right-hand side (south half: cy .. cy + half)
      if (wD) {
        ctx.moveTo(x + barOff, cy + ts * 0.03);
        ctx.lineTo(x + barOff, cy + half);
      }
      // East approach westbound drives on right-hand side (north half: cy - half .. cy)
      if (eD) {
        ctx.moveTo(x + ts - barOff, cy - half);
        ctx.lineTo(x + ts - barOff, cy - ts * 0.03);
      }
      ctx.stroke();
    }
  }

  _drawRoundaboutDetail(ctx, pal, cx, cy, ts) {
    // Crisp white directional dashed circular ring
    ctx.save();
    ctx.strokeStyle = pal.crosswalk;
    ctx.lineWidth = Math.max(1.1, ts * 0.036);
    ctx.setLineDash([Math.max(2.5, ts * 0.11), Math.max(2, ts * 0.085)]);
    ctx.beginPath();
    ctx.arc(cx, cy, ts * 0.325, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Sculpted Swiss circular stone central island
    const stoneR = ts * 0.22;
    const parkR = ts * 0.145;

    ctx.fillStyle = pal.islandStone;
    ctx.strokeStyle = pal.islandStroke;
    ctx.lineWidth = Math.max(1, ts * 0.032);
    ctx.beginPath();
    ctx.arc(cx, cy, stoneR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Calm landscaped Swiss park core
    ctx.fillStyle = pal.islandPark;
    ctx.beginPath();
    ctx.arc(cx, cy, parkR, 0, Math.PI * 2);
    ctx.fill();

    // Central architectural stone plinth dot
    ctx.fillStyle = pal.islandCenter;
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(1.5, ts * 0.048), 0, Math.PI * 2);
    ctx.fill();
  }

  /* -------------------------------------------------------------------------- */
  /* Layer 4: Parallel Steel Tram Rails & VBZ Cobalt Haltestellen               */
  /* -------------------------------------------------------------------------- */

  _drawTramInfrastructure(ctx, pal, ox, oy, ts, gw, gh) {
    const halfGauge = ts * 0.085;
    const railW = Math.max(1.15, ts * 0.038);

    // Pass 4A: Crossties & parallel steel rails
    for (let gy = 0; gy < gh; gy++) {
      for (let gx = 0; gx < gw; gx++) {
        if (!this._isTrack(gx, gy)) continue;

        const x = ox + gx * ts;
        const y = oy + gy * ts;
        const cx = x + ts * 0.5;
        const cy = y + ts * 0.5;

        const tN = this._isTrack(gx, gy - 1);
        const tS = this._isTrack(gx, gy + 1);
        const tW = this._isTrack(gx - 1, gy);
        const tE = this._isTrack(gx + 1, gy);
        const count = (tN ? 1 : 0) + (tS ? 1 : 0) + (tW ? 1 : 0) + (tE ? 1 : 0);

        const isCurve =
          count === 2 && ((tN && tE) || (tE && tS) || (tS && tW) || (tW && tN));

        if (isCurve) {
          this._drawCurvedRails(ctx, pal, x, y, ts, halfGauge, railW, { tN, tE, tS, tW });
        } else {
          // Draw straight or junction arms
          const drawVert = tN || tS || count === 0;
          const drawHoriz = tW || tE || count === 0;

          if (count === 0) {
            // Isolated track preview tile: short horizontal steel track
            this._drawStraightRailSegment(
              ctx,
              pal,
              x + ts * 0.12,
              cy,
              x + ts * 0.88,
              cy,
              halfGauge,
              railW,
              true
            );
          } else {
            if (drawVert) {
              const y0 = tN ? y : cy;
              const y1 = tS ? y + ts : cy;
              this._drawStraightRailSegment(ctx, pal, cx, y0, cx, y1, halfGauge, railW, false);
            }
            if (drawHoriz) {
              const x0 = tW ? x : cx;
              const x1 = tE ? x + ts : cx;
              this._drawStraightRailSegment(ctx, pal, x0, cy, x1, cy, halfGauge, railW, true);
            }

            // Dead-end buffer stop (Prellbock)
            if (count === 1) {
              ctx.strokeStyle = pal.vbzBlue;
              ctx.lineWidth = Math.max(1.8, ts * 0.06);
              ctx.beginPath();
              if (tN || tS) {
                ctx.moveTo(cx - halfGauge * 1.4, cy);
                ctx.lineTo(cx + halfGauge * 1.4, cy);
              } else {
                ctx.moveTo(cx, cy - halfGauge * 1.4);
                ctx.lineTo(cx, cy + halfGauge * 1.4);
              }
              ctx.stroke();
            }
          }
        }
      }
    }

    // Pass 4B: VBZ Cobalt Haltestellen platforms & live waiting commuter dots
    for (let gy = 0; gy < gh; gy++) {
      for (let gx = 0; gx < gw; gx++) {
        const tile = this._getTile(gx, gy);
        if (!tile || tile.type !== 'tramstop') continue;

        const x = ox + gx * ts;
        const y = oy + gy * ts;
        const tN = this._isTrack(gx, gy - 1);
        const tS = this._isTrack(gx, gy + 1);
        const tW = this._isTrack(gx - 1, gy);
        const tE = this._isTrack(gx + 1, gy);
        const vertical = (tN || tS) && !(tW || tE);

        this._drawTramStopPlatform(ctx, pal, x, y, ts, vertical, tile.waitingPassengers || 0);
      }
    }
  }

  _drawStraightRailSegment(ctx, pal, x0, y0, x1, y1, halfGauge, railW, horizontal) {
    const len = Math.hypot(x1 - x0, y1 - y0);
    if (len < 1) return;

    // Subtle concrete crossties
    const tieStep = Math.max(4, halfGauge * 2.1);
    const tieHalf = halfGauge * 1.45;
    ctx.strokeStyle = pal.railTie;
    ctx.lineWidth = Math.max(1, railW * 0.72);
    ctx.beginPath();
    for (let d = tieStep * 0.5; d < len; d += tieStep) {
      const t = d / len;
      const px = x0 + (x1 - x0) * t;
      const py = y0 + (y1 - y0) * t;
      if (horizontal) {
        ctx.moveTo(px, py - tieHalf);
        ctx.lineTo(px, py + tieHalf);
      } else {
        ctx.moveTo(px - tieHalf, py);
        ctx.lineTo(px + tieHalf, py);
      }
    }
    ctx.stroke();

    // Twin parallel steel rails
    const offsets = [-halfGauge, halfGauge];
    for (let i = 0; i < offsets.length; i++) {
      const off = offsets[i];
      ctx.strokeStyle = pal.railSteel;
      ctx.lineWidth = railW;
      ctx.beginPath();
      if (horizontal) {
        ctx.moveTo(x0, y0 + off);
        ctx.lineTo(x1, y1 + off);
      } else {
        ctx.moveTo(x0 + off, y0);
        ctx.lineTo(x1 + off, y1);
      }
      ctx.stroke();

      // Subtle crisp steel highlight
      ctx.strokeStyle = pal.railGlint;
      ctx.lineWidth = Math.max(0.55, railW * 0.36);
      ctx.beginPath();
      if (horizontal) {
        ctx.moveTo(x0, y0 + off);
        ctx.lineTo(x1, y1 + off);
      } else {
        ctx.moveTo(x0 + off, y0);
        ctx.lineTo(x1 + off, y1);
      }
      ctx.stroke();
    }
  }

  _drawCurvedRails(ctx, pal, x, y, ts, halfGauge, railW, dirs) {
    let pivotX = x;
    let pivotY = y;
    let startA = 0;
    let endA = Math.PI * 0.5;

    if (dirs.tN && dirs.tE) {
      pivotX = x + ts;
      pivotY = y;
      startA = Math.PI * 0.5;
      endA = Math.PI;
    } else if (dirs.tE && dirs.tS) {
      pivotX = x + ts;
      pivotY = y + ts;
      startA = Math.PI;
      endA = Math.PI * 1.5;
    } else if (dirs.tS && dirs.tW) {
      pivotX = x;
      pivotY = y + ts;
      startA = Math.PI * 1.5;
      endA = Math.PI * 2;
    } else {
      // tW && tN
      pivotX = x;
      pivotY = y;
      startA = 0;
      endA = Math.PI * 0.5;
    }

    const baseR = ts * 0.5;

    // Crossties along curve
    ctx.strokeStyle = pal.railTie;
    ctx.lineWidth = Math.max(1, railW * 0.72);
    ctx.beginPath();
    const steps = 5;
    for (let i = 1; i < steps; i++) {
      const a = startA + ((endA - startA) * i) / steps;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      ctx.moveTo(pivotX + ca * (baseR - halfGauge * 1.45), pivotY + sa * (baseR - halfGauge * 1.45));
      ctx.lineTo(pivotX + ca * (baseR + halfGauge * 1.45), pivotY + sa * (baseR + halfGauge * 1.45));
    }
    ctx.stroke();

    const radii = [baseR - halfGauge, baseR + halfGauge];
    for (let i = 0; i < radii.length; i++) {
      ctx.strokeStyle = pal.railSteel;
      ctx.lineWidth = railW;
      ctx.beginPath();
      ctx.arc(pivotX, pivotY, radii[i], startA, endA);
      ctx.stroke();

      ctx.strokeStyle = pal.railGlint;
      ctx.lineWidth = Math.max(0.55, railW * 0.36);
      ctx.beginPath();
      ctx.arc(pivotX, pivotY, radii[i], startA, endA);
      ctx.stroke();
    }
  }

  _drawTramStopPlatform(ctx, pal, x, y, ts, vertical, waitingCount) {
    const platThick = Math.max(4, ts * 0.175);
    const platLen = ts * 0.82;
    const platOff = ts * 0.09;
    const edgeBar = Math.max(1.8, ts * 0.058);

    // Draw platforms flanking both sides of the rail corridor
    if (vertical) {
      const leftX = x + ts * 0.06;
      const rightX = x + ts - ts * 0.06 - platThick;

      ctx.fillStyle = pal.stopPlatform;
      ctx.fillRect(leftX, y + platOff, platThick, platLen);
      ctx.fillRect(rightX, y + platOff, platThick, platLen);

      // Bold VBZ Cobalt platform edge markings
      ctx.fillStyle = pal.stopBorder;
      ctx.fillRect(leftX + platThick - edgeBar, y + platOff, edgeBar, platLen);
      ctx.fillRect(rightX, y + platOff, edgeBar, platLen);

      // Subtle shelter roof highlight
      ctx.fillStyle = pal.stopCanopy;
      ctx.fillRect(leftX + 1, y + ts * 0.24, platThick - edgeBar - 1, ts * 0.52);
    } else {
      const topY = y + ts * 0.06;
      const botY = y + ts - ts * 0.06 - platThick;

      ctx.fillStyle = pal.stopPlatform;
      ctx.fillRect(x + platOff, topY, platLen, platThick);
      ctx.fillRect(x + platOff, botY, platLen, platThick);

      // Bold VBZ Cobalt platform edge markings
      ctx.fillStyle = pal.stopBorder;
      ctx.fillRect(x + platOff, topY + platThick - edgeBar, platLen, edgeBar);
      ctx.fillRect(x + platOff, botY, platLen, edgeBar);

      // Subtle shelter roof highlight
      ctx.fillStyle = pal.stopCanopy;
      ctx.fillRect(x + ts * 0.24, topY + 1, ts * 0.52, platThick - edgeBar - 1);
    }

    // Live waiting commuter dots along platforms
    const waiting = Math.max(0, Math.round(waitingCount));
    if (waiting > 0) {
      const dotCount = Math.min(waiting, 14);
      const dotR = Math.max(1.25, ts * 0.042);

      for (let i = 0; i < dotCount; i++) {
        const side = i % 2;
        const slot = Math.floor(i / 2);
        const t = (slot + 0.5) / Math.max(1, Math.ceil(dotCount / 2));
        let dx;
        let dy;
        if (vertical) {
          dx = side === 0 ? x + ts * 0.06 + platThick * 0.42 : x + ts - ts * 0.06 - platThick * 0.42;
          dy = y + platOff + platLen * (0.14 + t * 0.72);
        } else {
          dx = x + platOff + platLen * (0.14 + t * 0.72);
          dy = side === 0 ? y + ts * 0.06 + platThick * 0.42 : y + ts - ts * 0.06 - platThick * 0.42;
        }

        ctx.fillStyle = pal.commuterHalo;
        ctx.beginPath();
        ctx.arc(dx, dy, dotR + 0.75, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = pal.commuterFill;
        ctx.beginPath();
        ctx.arc(dx, dy, dotR, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Miniature iconic Swiss Haltestelle "H" cobalt disc badge
    if (ts >= 18) {
      const badgeR = clamp(ts * 0.145, 4.5, 6.8);
      const bx = x + ts - badgeR - 1.5;
      const by = y + badgeR + 1.5;

      ctx.fillStyle = pal.commuterHalo;
      ctx.beginPath();
      ctx.arc(bx, by, badgeR + 1, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = pal.vbzBlue;
      ctx.beginPath();
      ctx.arc(bx, by, badgeR, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.font = `700 ${Math.round(badgeR * 1.38)}px ${FONT_SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('H', bx, by + 0.4);
    }

    // Quiet waiting passenger count badge when commuters are queued
    if (waiting >= 4 && ts >= 22) {
      const label = String(waiting);
      ctx.font = `600 ${clamp(Math.round(ts * 0.22), 8, 10)}px ${FONT_MONO}`;
      const tw = ctx.measureText(label).width;
      const pw = tw + 6;
      const ph = clamp(Math.round(ts * 0.30), 11, 13);
      const px = x + 2;
      const py = y + ts - ph - 2;

      drawRoundedRect(ctx, px, py, pw, ph, 3);
      ctx.fillStyle = pal.hudBg;
      ctx.fill();
      ctx.strokeStyle = pal.stopBorder;
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = pal.stopBorder;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, px + pw * 0.5, py + ph * 0.5 + 0.3);
    }
  }

  /* -------------------------------------------------------------------------- */
  /* Layer 5: Optional Translucent Stau-Heatmap Overlay                         */
  /* -------------------------------------------------------------------------- */

  _drawHeatmapOverlay(ctx, ox, oy, ts, gw, gh) {
    const roadW = ts * 0.62;
    const half = roadW * 0.5;
    const theme = this._options.theme;

    for (let gy = 0; gy < gh; gy++) {
      for (let gx = 0; gx < gw; gx++) {
        const tile = this._getTile(gx, gy);
        if (!tile || !this._isDrivable(gx, gy)) continue;

        const x = ox + gx * ts;
        const y = oy + gy * ts;
        const cx = x + ts * 0.5;
        const cy = y + ts * 0.5;

        ctx.fillStyle = congestionFillColor(tile.congestion || 0, theme);

        if (tile.type === 'roundabout') {
          ctx.beginPath();
          ctx.arc(cx, cy, ts * 0.45, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(cx - half, cy - half, roadW, roadW);
        }

        if (this._isDrivable(gx, gy - 1)) ctx.fillRect(cx - half, y, roadW, cy - half - y);
        if (this._isDrivable(gx, gy + 1)) ctx.fillRect(cx - half, cy + half, roadW, y + ts - (cy + half));
        if (this._isDrivable(gx - 1, gy)) ctx.fillRect(x, cy - half, cx - half - x, roadW);
        if (this._isDrivable(gx + 1, gy)) ctx.fillRect(cx + half, cy - half, x + ts - (cx + half), roadW);
      }
    }
  }

  /* -------------------------------------------------------------------------- */
  /* Layer 6: Optional A* Route Preview                                         */
  /* -------------------------------------------------------------------------- */

  _drawRoutePreview(ctx, pal, ox, oy, ts) {
    if (!this.sim || typeof this.sim.getAgents !== 'function') return;
    const agents = this.sim.getAgents();
    if (!agents) return;

    const cars = Array.isArray(agents.cars) ? agents.cars : [];
    const trams = Array.isArray(agents.trams) ? agents.trams : [];
    const sel = this._options.selectedTile;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Subtle tram corridor routes
    ctx.strokeStyle = pal.routeTram;
    ctx.lineWidth = Math.max(1.5, ts * 0.055);
    ctx.setLineDash([4, 4]);
    for (let i = 0; i < trams.length; i++) {
      const tram = trams[i];
      if (!Array.isArray(tram.path) || tram.path.length < 2) continue;
      ctx.beginPath();
      for (let p = 0; p < tram.path.length; p++) {
        const pt = tram.path[p];
        const px = ox + (pt.gx + 0.5) * ts;
        const py = oy + (pt.gy + 0.5) * ts;
        if (p === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Active car A* routes (up to 32 for uncluttered legibility)
    let highlightedCar = null;
    const maxRoutes = Math.min(cars.length, 32);

    for (let i = 0; i < maxRoutes; i++) {
      const car = cars[i];
      if (!Array.isArray(car.path) || car.path.length < 2) continue;

      if (sel && !highlightedCar) {
        for (let p = 0; p < car.path.length; p++) {
          if (car.path[p].gx === sel.gx && car.path[p].gy === sel.gy) {
            highlightedCar = car;
            break;
          }
        }
      }

      this._strokeCarRoute(ctx, car, ox, oy, ts, pal.routeLine, Math.max(1.15, ts * 0.04), false);
    }

    // Highlighted route passing through selected tile
    if (highlightedCar) {
      this._strokeCarRoute(
        ctx,
        highlightedCar,
        ox,
        oy,
        ts,
        pal.routeHighlight,
        Math.max(2, ts * 0.068),
        true
      );
    }

    ctx.restore();
  }

  _strokeCarRoute(ctx, car, ox, oy, ts, color, width, showEndpoints) {
    const path = car.path;
    const startIdx = clamp(
      typeof car.segIndex === 'number' ? car.segIndex + 1 : 0,
      0,
      path.length - 1
    );

    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();

    const startX = Number.isFinite(car.x) ? ox + car.x * ts : ox + (path[0].gx + 0.5) * ts;
    const startY = Number.isFinite(car.y) ? oy + car.y * ts : oy + (path[0].gy + 0.5) * ts;
    ctx.moveTo(startX, startY);

    for (let i = startIdx; i < path.length; i++) {
      const node = path[i];
      ctx.lineTo(ox + (node.gx + 0.5) * ts, oy + (node.gy + 0.5) * ts);
    }
    ctx.stroke();

    const last = path[path.length - 1];
    const ex = ox + (last.gx + 0.5) * ts;
    const ey = oy + (last.gy + 0.5) * ts;

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(ex, ey, showEndpoints ? Math.max(3, ts * 0.1) : Math.max(1.6, ts * 0.055), 0, Math.PI * 2);
    ctx.fill();

    if (showEndpoints) {
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.25;
      ctx.stroke();
    }
  }

  /* -------------------------------------------------------------------------- */
  /* Layer 7: Traffic Signal Heads                                              */
  /* -------------------------------------------------------------------------- */

  _drawTrafficSignals(ctx, pal, ox, oy, ts, gw, gh) {
    const roadHalf = ts * 0.31;
    const headR = clamp(ts * 0.092, 2.3, 4.2);
    const housingR = headR + Math.max(1.2, ts * 0.036);
    const params = this.sim && typeof this.sim.getParams === 'function' ? this.sim.getParams() : null;
    const globalTsp = Boolean(params && params.tspGlobal);

    for (let gy = 0; gy < gh; gy++) {
      for (let gx = 0; gx < gw; gx++) {
        const tile = this._getTile(gx, gy);
        if (!tile || !tile.signal || !tile.signal.enabled) continue;

        const state =
          this.sim && typeof this.sim.getSignalState === 'function'
            ? this.sim.getSignalState(tile)
            : { ns: 'green', ew: 'red' };

        const nsColor = this._signalColor(pal, state ? state.ns : 'green');
        const ewColor = this._signalColor(pal, state ? state.ew : 'red');
        const tspLive = Boolean(state && state.tspActive);

        const x = ox + gx * ts;
        const y = oy + gy * ts;
        const cx = x + ts * 0.5;
        const cy = y + ts * 0.5;
        const offset = roadHalf + housingR * 0.85;

        const nD = this._isDrivable(gx, gy - 1);
        const sD = this._isDrivable(gx, gy + 1);
        const wD = this._isDrivable(gx - 1, gy);
        const eD = this._isDrivable(gx + 1, gy);

        // Place miniature signal heads cleanly at each active right-hand approach corner
        if (nD) this._drawSignalHead(ctx, pal, cx - offset, y + housingR + 1.5, housingR, headR, nsColor, tspLive);
        if (sD) this._drawSignalHead(ctx, pal, cx + offset, y + ts - housingR - 1.5, housingR, headR, nsColor, tspLive);
        if (wD) this._drawSignalHead(ctx, pal, x + housingR + 1.5, cy + offset, housingR, headR, ewColor, tspLive);
        if (eD) this._drawSignalHead(ctx, pal, x + ts - housingR - 1.5, cy - offset, housingR, headR, ewColor, tspLive);

        // Subtle VBZ ÖV-Priorität (TSP) diamond marker when active on this intersection
        if ((tile.signal.tsp || globalTsp) && ts >= 20) {
          const tx = cx + offset;
          const ty = cy - offset;
          const d = clamp(ts * 0.075, 2.2, 3.6);
          ctx.fillStyle = pal.vbzBlue;
          ctx.beginPath();
          ctx.moveTo(tx, ty - d);
          ctx.lineTo(tx + d, ty);
          ctx.lineTo(tx, ty + d);
          ctx.lineTo(tx - d, ty);
          ctx.closePath();
          ctx.fill();
        }
      }
    }
  }

  _signalColor(pal, phase) {
    if (phase === 'green') return pal.signalGreen;
    if (phase === 'amber' || phase === 'yellow') return pal.signalAmber;
    return pal.signalRed;
  }

  _drawSignalHead(ctx, pal, hx, hy, housingR, lensR, lensColor, tspActive = false) {
    ctx.fillStyle = pal.signalHousing;
    ctx.beginPath();
    ctx.arc(hx, hy, housingR, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = tspActive ? pal.vbzBlue : pal.signalRim;
    ctx.lineWidth = tspActive ? 1.4 : 0.75;
    ctx.stroke();

    ctx.fillStyle = lensColor;
    ctx.beginPath();
    ctx.arc(hx, hy, lensR, 0, Math.PI * 2);
    ctx.fill();
  }

  /* -------------------------------------------------------------------------- */
  /* Layer 8: Vehicles & Articulated 2-Segment VBZ Trams                        */
  /* -------------------------------------------------------------------------- */

  _drawAgents(ctx, pal, ox, oy, ts) {
    if (!this.sim || typeof this.sim.getAgents !== 'function') return;
    const agents = this.sim.getAgents();
    if (!agents) return;

    const cars = Array.isArray(agents.cars) ? agents.cars : [];
    const trams = Array.isArray(agents.trams) ? agents.trams : [];

    for (let i = 0; i < cars.length; i++) {
      this._drawCar(ctx, pal, cars[i], ox, oy, ts);
    }

    for (let i = 0; i < trams.length; i++) {
      this._drawArticulatedTram(ctx, pal, trams[i], ox, oy, ts);
    }
  }

  _pickCarColor(car, theme) {
    const isDelivery = car.kind === 'delivery' || car.kind === 'van';
    if (typeof car.color === 'string' && car.color.startsWith('#')) {
      return car.color;
    }
    if (isDelivery) {
      return theme === 'dark' ? DELIVERY_DARK : DELIVERY_LIGHT;
    }
    const fleet = theme === 'dark' ? SWISS_FLEET_DARK : SWISS_FLEET_LIGHT;
    const idSeed = typeof car.id === 'number' ? car.id : String(car.id || '').length * 7;
    return fleet[Math.abs(idSeed) % fleet.length];
  }

  _drawCar(ctx, pal, car, ox, oy, ts) {
    if (!car || !Number.isFinite(car.x) || !Number.isFinite(car.y)) return;

    const px = ox + car.x * ts;
    const py = oy + car.y * ts;
    const angle = Number.isFinite(car.angle) ? car.angle : 0;
    const isDelivery = car.kind === 'delivery' || car.kind === 'van';
    const isDark = this._options.theme === 'dark';

    const len = ts * (isDelivery ? 0.34 : 0.27);
    const wid = ts * (isDelivery ? 0.165 : 0.148);
    const halfL = len * 0.5;
    const halfW = wid * 0.5;
    const bodyColor = this._pickCarColor(car, this._options.theme);

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(angle);

    // Subtle dark-mode headlight cone (strictly restrained, zero neon)
    if (isDark && ts >= 18) {
      ctx.fillStyle = 'rgba(255, 244, 206, 0.10)';
      ctx.beginPath();
      ctx.moveTo(halfL, -halfW * 0.55);
      ctx.lineTo(halfL + len * 0.85, -halfW * 1.45);
      ctx.lineTo(halfL + len * 0.85, halfW * 1.45);
      ctx.lineTo(halfL, halfW * 0.55);
      ctx.closePath();
      ctx.fill();
    }

    // Grounded contact shadow
    drawRoundedRect(ctx, -halfL + 1, -halfW + 1.2, len, wid, Math.max(1.5, wid * 0.32));
    ctx.fillStyle = pal.carShadow;
    ctx.fill();

    // Main sculpted chassis
    drawRoundedRect(ctx, -halfL, -halfW, len, wid, Math.max(1.5, wid * 0.30));
    ctx.fillStyle = bodyColor;
    ctx.fill();
    ctx.strokeStyle = pal.carStroke;
    ctx.lineWidth = Math.max(0.75, ts * 0.022);
    ctx.stroke();

    // Windshield & cabin glass
    ctx.fillStyle = pal.carGlass;
    if (isDelivery) {
      ctx.fillRect(halfL * 0.26, -halfW * 0.72, len * 0.18, wid * 0.72);
    } else {
      ctx.fillRect(halfL * 0.12, -halfW * 0.72, len * 0.22, wid * 0.72);
      ctx.fillRect(-halfL * 0.62, -halfW * 0.68, len * 0.14, wid * 0.68);
    }

    // Front headlights
    const lampR = Math.max(0.9, wid * 0.14);
    ctx.fillStyle = pal.carHeadlight;
    ctx.fillRect(halfL - lampR * 0.9, -halfW * 0.74, lampR, lampR * 1.25);
    ctx.fillRect(halfL - lampR * 0.9, halfW * 0.74 - lampR * 1.25, lampR, lampR * 1.25);

    // Subtle crisp red brake lights when decelerating (car.braking === true)
    if (car.braking) {
      const bW = Math.max(1.3, len * 0.13);
      const bH = Math.max(1.4, wid * 0.32);
      ctx.fillStyle = pal.carBrake;
      ctx.fillRect(-halfL - 0.5, -halfW * 0.84, bW, bH);
      ctx.fillRect(-halfL - 0.5, halfW * 0.84 - bH, bW, bH);
    }

    ctx.restore();
  }

  _resolveTramRearSegment(tram) {
    if (Array.isArray(tram.segments) && tram.segments.length >= 2) {
      const rear = tram.segments[1];
      if (rear && Number.isFinite(rear.x) && Number.isFinite(rear.y)) {
        return {
          x: rear.x,
          y: rear.y,
          angle: Number.isFinite(rear.angle) ? rear.angle : tram.angle || 0,
        };
      }
    }
    if (Number.isFinite(tram.trailX) && Number.isFinite(tram.trailY)) {
      const ang = Number.isFinite(tram.trailAngle)
        ? tram.trailAngle
        : Math.atan2(tram.y - tram.trailY, tram.x - tram.trailX);
      return { x: tram.trailX, y: tram.trailY, angle: ang };
    }
    if (Number.isFinite(tram.tailX) && Number.isFinite(tram.tailY)) {
      const ang = Number.isFinite(tram.tailAngle)
        ? tram.tailAngle
        : Math.atan2(tram.y - tram.tailY, tram.x - tram.tailX);
      return { x: tram.tailX, y: tram.tailY, angle: ang };
    }

    // Step 0.44 tiles backward along tram.path so the articulated rear car follows bends cleanly
    const spacing = 0.44;
    const fAng = Number.isFinite(tram.angle) ? tram.angle : 0;

    if (Array.isArray(tram.path) && tram.path.length >= 2 && Number.isFinite(tram.segIndex)) {
      const dir = tram.direction === -1 ? -1 : 1;
      let curX = tram.x;
      let curY = tram.y;
      let remaining = spacing;
      let idx = clamp(Math.floor(tram.segIndex), 0, tram.path.length - 1);

      for (let step = 0; step < 3 && remaining > 0.001; step++) {
        const node = tram.path[idx];
        if (!node) break;
        const tx = node.gx + 0.5;
        const ty = node.gy + 0.5;
        const dx = tx - curX;
        const dy = ty - curY;
        const dist = Math.hypot(dx, dy);

        if (dist >= remaining && dist > 0.0001) {
          const rx = curX + (dx / dist) * remaining;
          const ry = curY + (dy / dist) * remaining;
          const rAng = Math.atan2(curY - ry, curX - rx);
          return { x: rx, y: ry, angle: rAng };
        }
        remaining -= dist;
        curX = tx;
        curY = ty;
        idx -= dir;
        if (idx < 0 || idx >= tram.path.length) break;
      }
    }

    return {
      x: tram.x - Math.cos(fAng) * spacing,
      y: tram.y - Math.sin(fAng) * spacing,
      angle: fAng,
    };
  }

  _drawArticulatedTram(ctx, pal, tram, ox, oy, ts) {
    if (!tram || !Number.isFinite(tram.x) || !Number.isFinite(tram.y)) return;

    const frontAngle = Number.isFinite(tram.angle) ? tram.angle : 0;
    const fx = ox + tram.x * ts;
    const fy = oy + tram.y * ts;

    const rear = this._resolveTramRearSegment(tram);
    const rx = ox + rear.x * ts;
    const ry = oy + rear.y * ts;

    const segLen = ts * 0.41;
    const segW = ts * 0.205;

    // Articulated flexible bellows joint between front & rear carriages
    ctx.save();
    ctx.strokeStyle = '#1E242E';
    ctx.lineWidth = Math.max(3, segW * 0.72);
    ctx.lineCap = 'butt';
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.lineTo(fx, fy);
    ctx.stroke();
    ctx.restore();

    // Draw rear carriage then front carriage
    const boarding = Boolean(tram.atStop);
    this._drawTramCarriage(ctx, pal, rx, ry, rear.angle, segLen, segW, false, boarding);
    this._drawTramCarriage(ctx, pal, fx, fy, frontAngle, segLen, segW, true, boarding);

    // Crisp passenger count pill
    if (ts >= 18) {
      const pax = Math.max(0, Math.round(tram.passengers ?? tram.passengerCount ?? 0));
      const label = String(pax);
      const midX = (fx + rx) * 0.5;
      const midY = Math.min(fy, ry) - segW * 0.85 - 6;

      ctx.save();
      ctx.font = `700 ${clamp(Math.round(ts * 0.24), 8.5, 10.5)}px ${FONT_MONO}`;
      const textW = ctx.measureText(label).width;
      const pillW = Math.max(16, textW + 8);
      const pillH = clamp(Math.round(ts * 0.34), 12, 14);
      const px = midX - pillW * 0.5;
      const py = midY - pillH * 0.5;

      drawRoundedRect(ctx, px, py, pillW, pillH, pillH * 0.5);
      ctx.fillStyle = pal.vbzBlue;
      ctx.fill();
      ctx.strokeStyle = pal.vbzStripe;
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, midX, midY + 0.4);
      ctx.restore();
    }
  }

  _drawTramCarriage(ctx, pal, cx, cy, angle, len, wid, isFront, boarding = false) {
    const halfL = len * 0.5;
    const halfW = wid * 0.5;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);

    // Subtle ground contact shadow
    drawRoundedRect(ctx, -halfL + 1.2, -halfW + 1.4, len, wid, Math.max(2, wid * 0.28));
    ctx.fillStyle = pal.carShadow;
    ctx.fill();

    // Iconic VBZ Cobalt Blue carriage body
    drawRoundedRect(ctx, -halfL, -halfW, len, wid, Math.max(2, wid * 0.26));
    ctx.fillStyle = pal.vbzBlue;
    ctx.fill();
    ctx.strokeStyle = pal.vbzBlueDark;
    ctx.lineWidth = 1;
    ctx.stroke();

    // Crisp VBZ white longitudinal roof stripe
    const stripeH = Math.max(1.6, wid * 0.26);
    ctx.fillStyle = pal.vbzStripe;
    ctx.fillRect(-halfL * 0.78, -stripeH * 0.5, len * 0.78, stripeH);

    // Subtle white door-open markers along platform flanks while boarding at Haltestelle
    if (boarding) {
      ctx.fillStyle = pal.vbzStripe;
      ctx.fillRect(-len * 0.16, -halfW - 0.8, len * 0.32, 1.4);
      ctx.fillRect(-len * 0.16, halfW - 0.6, len * 0.32, 1.4);
    }

    // Panoramic cab windshield
    ctx.fillStyle = pal.carGlass;
    if (isFront) {
      ctx.fillRect(halfL * 0.56, -halfW * 0.72, len * 0.18, wid * 0.72);
      // Warm twin front tram lamps
      ctx.fillStyle = pal.carHeadlight;
      const lSz = Math.max(1.2, wid * 0.17);
      ctx.fillRect(halfL - lSz * 0.8, -halfW * 0.66, lSz, lSz);
      ctx.fillRect(halfL - lSz * 0.8, halfW * 0.66 - lSz, lSz, lSz);

      // Minimalist roof pantograph crossbar
      ctx.strokeStyle = pal.vbzBlueDark;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, -halfW * 0.45);
      ctx.lineTo(0, halfW * 0.45);
      ctx.stroke();
    } else {
      ctx.fillRect(-halfL * 0.90, -halfW * 0.72, len * 0.16, wid * 0.72);
    }

    ctx.restore();
  }

  /* -------------------------------------------------------------------------- */
  /* Layer 9: Swiss District Micro-Labels                                       */
  /* -------------------------------------------------------------------------- */

  _drawDistrictLabels(ctx, pal, ox, oy, ts, gw, gh) {
    if (ts < 15) return;

    const fontSize = clamp(ts * 0.265, 9, 11.5);
    ctx.save();
    ctx.font = `600 ${fontSize.toFixed(1)}px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3;

    for (let gy = 0; gy < gh; gy++) {
      for (let gx = 0; gx < gw; gx++) {
        const tile = this._getTile(gx, gy);
        if (!tile || !tile.label) continue;

        const cx = ox + (gx + 0.5) * ts;
        const cy =
          tile.type === 'tramstop'
            ? oy + gy * ts - fontSize * 0.45
            : oy + (gy + 0.5) * ts;

        const clampedY = clamp(cy, oy + fontSize, oy + this._mapH - fontSize);
        ctx.strokeStyle = pal.labelHalo;
        ctx.strokeText(tile.label, cx, clampedY);

        ctx.fillStyle = pal.labelInk;
        ctx.fillText(tile.label, cx, clampedY);
      }
    }

    ctx.restore();
  }

  /* -------------------------------------------------------------------------- */
  /* Layer 10: Selection Reticle & Hover Build-Tool Footprint Preview           */
  /* -------------------------------------------------------------------------- */

  _drawSelectionAndHover(ctx, pal, ox, oy, ts) {
    // Crisp architectural selection brackets around selectedTile
    const sel = this._options.selectedTile;
    if (sel && Number.isInteger(sel.gx) && Number.isInteger(sel.gy)) {
      const x = ox + sel.gx * ts;
      const y = oy + sel.gy * ts;
      const bracket = Math.max(5, ts * 0.26);

      ctx.save();
      ctx.fillStyle = pal.accentSoft;
      ctx.fillRect(x, y, ts, ts);

      ctx.strokeStyle = pal.accent;
      ctx.lineWidth = 2;
      ctx.lineCap = 'square';
      ctx.beginPath();
      // Top-left
      ctx.moveTo(x + 1, y + bracket);
      ctx.lineTo(x + 1, y + 1);
      ctx.lineTo(x + bracket, y + 1);
      // Top-right
      ctx.moveTo(x + ts - bracket, y + 1);
      ctx.lineTo(x + ts - 1, y + 1);
      ctx.lineTo(x + ts - 1, y + bracket);
      // Bottom-right
      ctx.moveTo(x + ts - 1, y + ts - bracket);
      ctx.lineTo(x + ts - 1, y + ts - 1);
      ctx.lineTo(x + ts - bracket, y + ts - 1);
      // Bottom-left
      ctx.moveTo(x + bracket, y + ts - 1);
      ctx.lineTo(x + 1, y + ts - 1);
      ctx.lineTo(x + 1, y + ts - bracket);
      ctx.stroke();
      ctx.restore();
    }

    // Subtle hover footprint preview showing active build tool
    const hov = this._hoverTile;
    if (!hov) return;

    const hx = ox + hov.gx * ts;
    const hy = oy + hov.gy * ts;
    const tool = this._options.activeTool;

    ctx.save();

    if (tool === 'inspect' || tool === 'cursor') {
      ctx.strokeStyle = pal.hoverInspect;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(hx + 1, hy + 1, ts - 2, ts - 2);
      ctx.restore();
      return;
    }

    if (tool === 'erase' || tool === 'eraser') {
      ctx.fillStyle = pal.eraseSoft;
      ctx.fillRect(hx, hy, ts, ts);
      ctx.strokeStyle = pal.eraseStroke;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(hx + 1, hy + 1, ts - 2, ts - 2);
      const inset = ts * 0.28;
      ctx.beginPath();
      ctx.moveTo(hx + inset, hy + inset);
      ctx.lineTo(hx + ts - inset, hy + ts - inset);
      ctx.moveTo(hx + ts - inset, hy + inset);
      ctx.lineTo(hx + inset, hy + ts - inset);
      ctx.stroke();
      ctx.restore();
      return;
    }

    // Build tool translucent architectural ghost preview
    ctx.fillStyle = pal.accentSoft;
    ctx.fillRect(hx, hy, ts, ts);

    ctx.globalAlpha = 0.62;
    const roadW = ts * 0.62;
    const half = roadW * 0.5;
    const cx = hx + ts * 0.5;
    const cy = hy + ts * 0.5;

    if (tool === 'road') {
      ctx.fillStyle = pal.asphalt;
      ctx.fillRect(cx - half, hy, roadW, ts);
      ctx.fillRect(hx, cy - half, ts, roadW);
    } else if (tool === 'roundabout') {
      ctx.fillStyle = pal.asphaltRoundabout;
      ctx.beginPath();
      ctx.arc(cx, cy, ts * 0.44, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = pal.islandStone;
      ctx.beginPath();
      ctx.arc(cx, cy, ts * 0.20, 0, Math.PI * 2);
      ctx.fill();
    } else if (tool === 'tram') {
      ctx.fillStyle = pal.asphalt;
      ctx.fillRect(hx, cy - half, ts, roadW);
      this._drawStraightRailSegment(ctx, pal, hx, cy, hx + ts, cy, ts * 0.085, Math.max(1.2, ts * 0.04), true);
    } else if (tool === 'tramstop') {
      ctx.fillStyle = pal.asphalt;
      ctx.fillRect(hx, cy - half, ts, roadW);
      this._drawTramStopPlatform(ctx, pal, hx, hy, ts, false, 0);
    } else if (tool === 'residential') {
      ctx.fillStyle = pal.resRoof;
      ctx.fillRect(hx + ts * 0.12, hy + ts * 0.12, ts * 0.76, ts * 0.76);
    } else if (tool === 'work') {
      ctx.fillStyle = pal.workRoof;
      ctx.fillRect(hx + ts * 0.12, hy + ts * 0.12, ts * 0.76, ts * 0.76);
    }

    ctx.globalAlpha = 1;
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(hx + 0.75, hy + 0.75, ts - 1.5, ts - 1.5);
    ctx.restore();
  }

  /* -------------------------------------------------------------------------- */
  /* Quiet Cartographic Scale Bar, Heatmap Key & Margin Coordinate Ticks        */
  /* -------------------------------------------------------------------------- */

  _drawCartographicChrome(ctx, pal, ox, oy, mw, mh, ts) {
    if (mw < 260) return;

    // Swisstopo 100m scale bar (2 tiles = 100 m): bottom-right on desktop, top-left on narrow viewports
    const barW = Math.round(ts * 2);
    const boxW = barW + 16;
    const boxH = 22;
    const narrow = mw < 480;
    const bx = narrow ? ox + 8 : ox + mw - boxW - 8;
    const by = narrow ? oy + 8 : oy + mh - boxH - 8;

    drawRoundedRect(ctx, bx, by, boxW, boxH, 4);
    ctx.fillStyle = pal.hudBg;
    ctx.fill();
    ctx.strokeStyle = pal.hudBorder;
    ctx.lineWidth = 1;
    ctx.stroke();

    const sx = bx + 8;
    const sy = by + 13;
    const segW = barW * 0.5;
    ctx.fillStyle = pal.hudInk;
    ctx.fillRect(sx, sy, segW, 3);
    ctx.strokeStyle = pal.hudInk;
    ctx.lineWidth = 1;
    ctx.strokeRect(sx + 0.5, sy + 0.5, barW - 1, 2.5);

    ctx.fillStyle = pal.hudInk;
    ctx.font = `600 8.5px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('0', sx, by + 3);
    ctx.textAlign = 'right';
    ctx.fillText('100 m', sx + barW, by + 3);

    // Quiet top-right Stau-Heatmap scale legend when heatmap is active
    if (this._options.showHeatmap) {
      const lw = 114;
      const lh = 22;
      const lx = ox + mw - lw - 8;
      const ly = oy + 8;

      drawRoundedRect(ctx, lx, ly, lw, lh, 4);
      ctx.fillStyle = pal.hudBg;
      ctx.fill();
      ctx.strokeStyle = pal.hudBorder;
      ctx.lineWidth = 1;
      ctx.stroke();

      const steps = [
        { label: 'Frei', color: pal.signalGreen },
        { label: 'Dicht', color: pal.signalAmber },
        { label: 'Stau', color: pal.signalRed },
      ];
      const colW = (lw - 8) / 3;
      ctx.font = `500 8.5px ${FONT_SANS}`;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';

      for (let i = 0; i < steps.length; i++) {
        const ix = lx + 6 + i * colW;
        const iy = ly + lh * 0.5;
        ctx.fillStyle = steps[i].color;
        ctx.fillRect(ix, iy - 3, 6, 6);
        ctx.fillStyle = pal.hudInk;
        ctx.fillText(steps[i].label, ix + 9, iy + 0.5);
      }
    }
  }

  _drawCoordinateTicks(ctx, pal, ox, oy, mw, mh, ts, gw, gh) {
    if (oy < 13 || ox < 14) return;
    ctx.save();
    ctx.fillStyle = pal.coordInk;
    ctx.font = `500 8.5px ${FONT_MONO}`;

    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    for (let gx = 0; gx < gw; gx += 4) {
      ctx.fillText(String(gx).padStart(2, '0'), ox + (gx + 0.5) * ts, oy - 3);
    }

    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let gy = 0; gy < gh; gy += 4) {
      ctx.fillText(String(gy).padStart(2, '0'), ox - 4, oy + (gy + 0.5) * ts);
    }

    ctx.restore();
  }
}
