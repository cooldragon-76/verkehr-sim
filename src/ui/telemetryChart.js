/**
 * High-DPI multi-series Swiss telemetry chart for VERKEHR.
 * Plots Stau-Index (%), ÖV-Anteil (%), and normalized Durchsatz.
 * Schweizer Hochdeutsch, zero external dependencies.
 */

const PALETTES = Object.freeze({
  light: Object.freeze({
    bg: '#FFFFFF',
    plotBg: '#FAF9F5',
    gridMajor: 'rgba(22, 24, 28, 0.10)',
    gridMinor: 'rgba(22, 24, 28, 0.05)',
    axisText: '#55575E',
    legendLabel: '#45474D',
    legendValue: '#17181B',
    border: 'rgba(22, 24, 28, 0.12)',
    congestion: '#C83E2B',
    congestionFill: 'rgba(200, 62, 43, 0.10)',
    transit: '#1A56B0',
    transitFill: 'rgba(26, 86, 176, 0.08)',
    throughput: '#237A57',
    dotHalo: '#FFFFFF',
  }),
  dark: Object.freeze({
    bg: '#1E222A',
    plotBg: '#171A21',
    gridMajor: 'rgba(244, 244, 240, 0.11)',
    gridMinor: 'rgba(244, 244, 240, 0.05)',
    axisText: '#989DA6',
    legendLabel: '#B4B8C0',
    legendValue: '#F2F1EC',
    border: 'rgba(244, 244, 240, 0.12)',
    congestion: '#E8634F',
    congestionFill: 'rgba(232, 99, 79, 0.14)',
    transit: '#4482E8',
    transitFill: 'rgba(68, 130, 232, 0.12)',
    throughput: '#45B084',
    dotHalo: '#171A21',
  }),
});

const FONT_MONO =
  '"SFMono-Regular", ui-monospace, Menlo, Monaco, Consolas, "Liberation Mono", monospace';
const FONT_SANS =
  '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function toNumberArray(arr) {
  if (!Array.isArray(arr)) return [];
  const out = new Array(arr.length);
  for (let i = 0; i < arr.length; i++) {
    const n = Number(arr[i]);
    out[i] = Number.isFinite(n) ? n : 0;
  }
  return out;
}

export class TrafficChart {
  /**
   * @param {HTMLCanvasElement} canvas
   */
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas ? canvas.getContext('2d') : null;
    this._theme = 'light';
    this._history = {
      congestion: [],
      throughput: [],
      transitPct: [],
    };
    this._cssW = 280;
    this._cssH = 140;
    this._dpr = 1;
    this._isDisposed = false;
    this._resizeRafId = 0;
    this._resizeObserver = null;

    if (this.canvas && typeof ResizeObserver !== 'undefined') {
      this._resizeObserver = new ResizeObserver(() => {
        if (this._isDisposed) return;
        if (this._resizeRafId) cancelAnimationFrame(this._resizeRafId);
        this._resizeRafId = requestAnimationFrame(() => {
          this._resizeRafId = 0;
          if (this._isDisposed) return;
          this.resize();
        });
      });
      const observeTarget = this.canvas.parentElement || this.canvas;
      this._resizeObserver.observe(observeTarget);
    }

    this.resize();
  }

  /**
   * Update time-series telemetry history and redraw.
   * Accepts either `{ congestion, throughput, transitPct }` or a full telemetry object containing `.history`.
   * @param {object} history
   */
  setData(history) {
    if (this._isDisposed) return;
    const src = history && history.history ? history.history : history;
    if (!src || typeof src !== 'object') {
      this._history = { congestion: [], throughput: [], transitPct: [] };
    } else {
      this._history = {
        congestion: toNumberArray(src.congestion),
        throughput: toNumberArray(src.throughput),
        transitPct: toNumberArray(src.transitPct ?? src.modalSplitTransitPct),
      };
    }
    this._render();
  }

  /**
   * Switch between 'light' and 'dark' cartographic themes.
   * @param {'light' | 'dark'} theme
   */
  setTheme(theme) {
    if (this._isDisposed) return;
    const next = theme === 'dark' ? 'dark' : 'light';
    if (this._theme !== next) {
      this._theme = next;
    }
    this._render();
  }

  /**
   * Synchronize backing store dimensions with CSS layout size and redraw.
   */
  resize() {
    if (this._isDisposed || !this.canvas || !this.ctx) return;

    const rect = this.canvas.getBoundingClientRect();
    const parentRect = this.canvas.parentElement
      ? this.canvas.parentElement.getBoundingClientRect()
      : null;

    const width = Math.max(
      120,
      Math.round(rect.width || (parentRect ? parentRect.width : 0) || this._cssW)
    );
    const height = Math.max(
      96,
      Math.round(rect.height || this.canvas.clientHeight || this._cssH)
    );
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    this._cssW = width;
    this._cssH = height;
    this._dpr = dpr;

    const targetW = Math.round(width * dpr);
    const targetH = Math.round(height * dpr);
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }

    this._render();
  }

  /**
   * Clean up observers and pending animation frames.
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
  }

  _render() {
    if (this._isDisposed || !this.ctx) return;

    const ctx = this.ctx;
    const w = this._cssW;
    const h = this._cssH;
    const pal = PALETTES[this._theme] || PALETTES.light;

    ctx.save();
    ctx.setTransform(this._dpr, 0, 0, this._dpr, 0, 0);

    // Outer background
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, w, h);

    // Layout dimensions (strict 4px spacing multiples)
    const legendH = 22;
    const padLeft = 32;
    const padRight = 8;
    const padBottom = 16;
    const plotX = padLeft;
    const plotY = legendH + 2;
    const plotW = Math.max(40, w - padLeft - padRight);
    const plotH = Math.max(36, h - plotY - padBottom);

    // Plot area background
    ctx.fillStyle = pal.plotBg;
    ctx.fillRect(plotX, plotY, plotW, plotH);

    // Series extraction
    const cong = this._history.congestion;
    const transit = this._history.transitPct;
    const throughput = this._history.throughput;
    const sampleCount = Math.max(cong.length, transit.length, throughput.length);

    // Dynamic throughput ceiling with calm floor so normalized line stays legible
    let maxThroughput = 40;
    for (let i = 0; i < throughput.length; i++) {
      if (throughput[i] > maxThroughput) maxThroughput = throughput[i];
    }
    const throughputScale = Math.ceil((maxThroughput * 1.15) / 10) * 10;

    // Horizontal Swiss grid lines (0%, 25%, 50%, 75%, 100%)
    const yTicks = [0, 25, 50, 75, 100];
    ctx.font = `500 9.5px ${FONT_MONO}`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'right';

    for (let i = 0; i < yTicks.length; i++) {
      const pct = yTicks[i];
      const y = Math.round(plotY + plotH * (1 - pct / 100)) + 0.5;
      const isMajor = pct === 0 || pct === 50 || pct === 100;

      ctx.strokeStyle = isMajor ? pal.gridMajor : pal.gridMinor;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(plotX, y);
      ctx.lineTo(plotX + plotW, y);
      ctx.stroke();

      if (isMajor) {
        ctx.fillStyle = pal.axisText;
        ctx.fillText(String(pct), plotX - 5, y);
      }
    }

    // Vertical subtle guide lines (quarters of time window)
    ctx.strokeStyle = pal.gridMinor;
    ctx.lineWidth = 1;
    for (let q = 1; q <= 3; q++) {
      const vx = Math.round(plotX + (plotW * q) / 4) + 0.5;
      ctx.beginPath();
      ctx.moveTo(vx, plotY);
      ctx.lineTo(vx, plotY + plotH);
      ctx.stroke();
    }

    // Plot border
    ctx.strokeStyle = pal.border;
    ctx.lineWidth = 1;
    ctx.strokeRect(
      Math.round(plotX) + 0.5,
      Math.round(plotY) + 0.5,
      Math.round(plotW) - 1,
      Math.round(plotH) - 1
    );

    // X-axis quiet labels
    ctx.fillStyle = pal.axisText;
    ctx.font = `500 9px ${FONT_MONO}`;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    const windowSec = Math.max(10, sampleCount);
    ctx.fillText(`-${windowSec}s`, plotX, plotY + plotH + 4);
    ctx.textAlign = 'center';
    ctx.fillText('% / norm.', plotX + plotW * 0.5, plotY + plotH + 4);
    ctx.textAlign = 'right';
    ctx.fillText('Jetzt', plotX + plotW, plotY + plotH + 4);

    // Compact Swiss Legend Bar
    const latestCong = cong.length ? Math.round(clamp(cong[cong.length - 1], 0, 100)) : 0;
    const latestTransit = transit.length ? Math.round(clamp(transit[transit.length - 1], 0, 100)) : 0;
    const latestFlow = throughput.length ? Math.round(Math.max(0, throughput[throughput.length - 1])) : 0;

    this._drawLegend(ctx, w, legendH, pal, [
      { label: 'Stau', value: `${latestCong}%`, color: pal.congestion },
      { label: 'ÖV', value: `${latestTransit}%`, color: pal.transit },
      { label: 'Fluss', value: `${latestFlow}/m`, color: pal.throughput },
    ]);

    if (sampleCount < 2) {
      ctx.fillStyle = pal.axisText;
      ctx.font = `500 11px ${FONT_SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Messdaten werden erfasst', plotX + plotW * 0.5, plotY + plotH * 0.5);
      ctx.restore();
      return;
    }

    // Clip strictly to plot area for series drawing
    ctx.save();
    ctx.beginPath();
    ctx.rect(plotX + 1, plotY + 1, plotW - 2, plotH - 2);
    ctx.clip();

    // 1. Durchsatz (normalized 0..100, pine)
    if (throughput.length >= 2) {
      const normFlow = throughput.map((v) => clamp((v / throughputScale) * 100, 0, 100));
      this._drawSeries(ctx, normFlow, plotX, plotY, plotW, plotH, pal.throughput, null, 1.5, pal.dotHalo);
    }

    // 2. ÖV-Anteil (0..100%, VBZ cobalt)
    if (transit.length >= 2) {
      const normTransit = transit.map((v) => clamp(v, 0, 100));
      this._drawSeries(
        ctx,
        normTransit,
        plotX,
        plotY,
        plotW,
        plotH,
        pal.transit,
        pal.transitFill,
        1.75,
        pal.dotHalo
      );
    }

    // 3. Stau-Index (0..100%, warm vermilion, foreground)
    if (cong.length >= 2) {
      const normCong = cong.map((v) => clamp(v, 0, 100));
      this._drawSeries(
        ctx,
        normCong,
        plotX,
        plotY,
        plotW,
        plotH,
        pal.congestion,
        pal.congestionFill,
        1.85,
        pal.dotHalo
      );
    }

    ctx.restore();
    ctx.restore();
  }

  _drawLegend(ctx, totalW, legendH, pal, items) {
    const colW = (totalW - 8) / items.length;
    const midY = Math.round(legendH * 0.5);
    const compact = totalW < 235;

    ctx.textBaseline = 'middle';

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const baseX = 4 + i * colW;

      // Crisp 10px line swatch
      ctx.strokeStyle = item.color;
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(baseX + 2, midY);
      ctx.lineTo(baseX + 10, midY);
      ctx.stroke();

      // Label
      ctx.fillStyle = pal.legendLabel;
      ctx.font = `500 ${compact ? 9.5 : 10.5}px ${FONT_SANS}`;
      ctx.textAlign = 'left';
      ctx.fillText(item.label, baseX + 14, midY);

      // Value in tabular-nums monospace aligned inside column
      ctx.fillStyle = pal.legendValue;
      ctx.font = `600 ${compact ? 9.5 : 10.5}px ${FONT_MONO}`;
      ctx.textAlign = 'right';
      ctx.fillText(item.value, baseX + colW - 4, midY);
    }
  }

  _drawSeries(ctx, values, plotX, plotY, plotW, plotH, strokeColor, fillColor, lineWidth, dotHalo) {
    const n = values.length;
    if (n < 2) return;

    const stepX = plotW / (n - 1);
    const points = new Array(n);
    for (let i = 0; i < n; i++) {
      const x = plotX + i * stepX;
      const y = plotY + plotH * (1 - values[i] / 100);
      points[i] = { x, y };
    }

    // Subtle translucent area fill
    if (fillColor) {
      ctx.fillStyle = fillColor;
      ctx.beginPath();
      ctx.moveTo(points[0].x, plotY + plotH);
      for (let i = 0; i < n; i++) {
        ctx.lineTo(points[i].x, points[i].y);
      }
      ctx.lineTo(points[n - 1].x, plotY + plotH);
      ctx.closePath();
      ctx.fill();
    }

    // Crisp Swiss telemetry polyline
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = lineWidth;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < n; i++) {
      ctx.lineTo(points[i].x, points[i].y);
    }
    ctx.stroke();

    // Terminal live indicator dot
    const last = points[n - 1];
    ctx.fillStyle = dotHalo;
    ctx.beginPath();
    ctx.arc(last.x, last.y, 3.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = strokeColor;
    ctx.beginPath();
    ctx.arc(last.x, last.y, 2.3, 0, Math.PI * 2);
    ctx.fill();
  }
}
