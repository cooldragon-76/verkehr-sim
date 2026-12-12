/**
 * Crisp 1.5px stroke SVG icon set (24x24 grid) for VERKEHR.
 * Schweizer Hochdeutsch, zero external dependencies, zero emojis.
 */

const ICON_PATHS = Object.freeze({
  play: '<polygon points="7 5 19 12 7 19 7 5"/>',
  pause: '<rect x="6.5" y="5" width="3.5" height="14" rx="0.75"/><rect x="14" y="5" width="3.5" height="14" rx="0.75"/>',
  reset: '<path d="M4.5 11a7.5 7.5 0 1 1 2.2 5.3"/><polyline points="4.5 6 4.5 11 9.5 11"/>',
  cursor: '<path d="M5.5 4.5 11.2 19.5l2.2-5.4 5.4-2.2L5.5 4.5z"/>',
  road: '<path d="M5.5 20 8.5 4"/><path d="M18.5 20 15.5 4"/><line x1="12" y1="6" x2="12" y2="8.5"/><line x1="12" y1="11.5" x2="12" y2="14"/><line x1="12" y1="17" x2="12" y2="19.5"/>',
  roundabout: '<circle cx="12" cy="12" r="5.5"/><circle cx="12" cy="12" r="2"/><line x1="12" y1="2.5" x2="12" y2="6.5"/><line x1="12" y1="17.5" x2="12" y2="21.5"/><line x1="2.5" y1="12" x2="6.5" y2="12"/><line x1="17.5" y1="12" x2="21.5" y2="12"/>',
  tram: '<path d="M9 3h6"/><line x1="12" y1="3" x2="12" y2="6"/><rect x="6" y="6" width="12" height="12" rx="2.5"/><line x1="6" y1="12" x2="18" y2="12"/><circle cx="9.25" cy="15.25" r="0.85" fill="currentColor" stroke="none"/><circle cx="14.75" cy="15.25" r="0.85" fill="currentColor" stroke="none"/><line x1="8.5" y1="18" x2="6.5" y2="21"/><line x1="15.5" y1="18" x2="17.5" y2="21"/>',
  tramstop: '<circle cx="12" cy="9" r="5.5"/><line x1="10" y1="6.75" x2="10" y2="11.25"/><line x1="14" y1="6.75" x2="14" y2="11.25"/><line x1="10" y1="9" x2="14" y2="9"/><line x1="12" y1="14.5" x2="12" y2="21"/><line x1="8.5" y1="21" x2="15.5" y2="21"/>',
  home: '<path d="M4 10.75 12 4.5l8 6.25"/><path d="M6.25 9.5v9.5a1 1 0 0 0 1 1h9.5a1 1 0 0 0 1-1v-9.5"/><path d="M10 20v-5.5h4V20"/>',
  building: '<rect x="5" y="4" width="14" height="16" rx="1"/><line x1="3" y1="20" x2="21" y2="20"/><line x1="9" y1="8" x2="10.5" y2="8"/><line x1="13.5" y1="8" x2="15" y2="8"/><line x1="9" y1="11.5" x2="10.5" y2="11.5"/><line x1="13.5" y1="11.5" x2="15" y2="11.5"/><path d="M10.5 20v-4.5h3V20"/>',
  eraser: '<path d="m7.5 19.5-3.25-3.25a1.5 1.5 0 0 1 0-2.12l8.38-8.38a1.5 1.5 0 0 1 2.12 0l4.5 4.5a1.5 1.5 0 0 1 0 2.12L12.12 19.5H7.5z"/><line x1="10.5" y1="9.5" x2="15.5" y2="14.5"/><line x1="4" y1="19.5" x2="20" y2="19.5"/>',
  flame: '<path d="M12.2 3.5c.6 3.1-1.9 4.7-1.9 7.2 0 1.3.9 2.3 2.1 2.3 1.4 0 2.2-1.1 2.2-2.6 2.3 1.7 3.4 4.1 3.4 6.2a6 6 0 1 1-12 0c0-2.7 1.6-5.2 3.4-7.1.3 1.4 1.1 2.2 1.8 2.4-.5-2.6-.1-5.8 1-8.4z"/>',
  route: '<circle cx="6" cy="18" r="2.25"/><circle cx="18" cy="6" r="2.25"/><path d="M8.25 18H13a3 3 0 0 0 0-6h-2a3 3 0 0 1 0-6h4.75"/>',
  sun: '<circle cx="12" cy="12" r="4"/><line x1="12" y1="3" x2="12" y2="5.25"/><line x1="12" y1="18.75" x2="12" y2="21"/><line x1="3" y1="12" x2="5.25" y2="12"/><line x1="18.75" y1="12" x2="21" y2="12"/><line x1="5.64" y1="5.64" x2="7.22" y2="7.22"/><line x1="16.78" y1="16.78" x2="18.36" y2="18.36"/><line x1="18.36" y1="5.64" x2="16.78" y2="7.22"/><line x1="7.22" y1="16.78" x2="5.64" y2="18.36"/>',
  moon: '<path d="M19.5 14.5A7.5 7.5 0 0 1 9.5 4.5a7.5 7.5 0 1 0 10 10z"/>',
  sliders: '<line x1="4" y1="7" x2="7" y2="7"/><circle cx="9" cy="7" r="2"/><line x1="11" y1="7" x2="20" y2="7"/><line x1="4" y1="12" x2="13" y2="12"/><circle cx="15" cy="12" r="2"/><line x1="17" y1="12" x2="20" y2="12"/><line x1="4" y1="17" x2="8" y2="17"/><circle cx="10" cy="17" r="2"/><line x1="12" y1="17" x2="20" y2="17"/>',
  download: '<path d="M12 4.5v10.5"/><polyline points="8 11.25 12 15.25 16 11.25"/><path d="M5 17.5v1.5a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-1.5"/>',
  camera: '<path d="M4.5 8.5a1.5 1.5 0 0 1 1.5-1.5h2l1.25-2h5.5L16 7h2a1.5 1.5 0 0 1 1.5 1.5v9.5a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 18V8.5z"/><circle cx="12" cy="13" r="3.25"/>',
  close: '<line x1="6" y1="6" x2="18" y2="18"/><line x1="18" y1="6" x2="6" y2="18"/>',
  check: '<polyline points="5.25 12.5 9.75 17 18.75 7.5"/>',
  trafficLight: '<rect x="8" y="3" width="8" height="15" rx="2"/><circle cx="12" cy="6.75" r="1.25"/><circle cx="12" cy="10.5" r="1.25"/><circle cx="12" cy="14.25" r="1.25"/><line x1="12" y1="18" x2="12" y2="21.25"/>',
  zap: '<polygon points="13.25 3.5 6 13.25 11.5 13.25 10.75 20.5 18 10.75 12.5 10.75 13.25 3.5"/>',
  activity: '<polyline points="3.5 12.5 7.5 12.5 10 6 14 18 16.5 12.5 20.5 12.5"/>',
});

const ICON_ALIASES = Object.freeze({
  inspect: 'cursor',
  erase: 'eraser',
  delete: 'eraser',
  x: 'close',
  'tram-stop': 'tramstop',
  'traffic-light': 'trafficLight',
  signal: 'trafficLight',
  residential: 'home',
  work: 'building',
  heatmap: 'flame',
  routes: 'route',
  export: 'download',
  photo: 'camera',
  snapshot: 'camera',
});

export const ICON_NAMES = Object.freeze(Object.keys(ICON_PATHS));

function escapeAttr(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Render an inline 1.5px stroke SVG icon string.
 * @param {string} name
 * @param {number} [size=16]
 * @param {string} [className='']
 * @returns {string}
 */
export function icon(name, size = 16, className = '') {
  const key = ICON_PATHS[name] ? name : (ICON_ALIASES[name] || 'activity');
  const body = ICON_PATHS[key] || ICON_PATHS.activity;
  const px = Number.isFinite(Number(size)) && Number(size) > 0 ? Number(size) : 16;
  const cls = className ? ` class="icon ${escapeAttr(className)}"` : ' class="icon"';

  return (
    `<svg${cls} width="${px}" height="${px}" viewBox="0 0 24 24" ` +
    'fill="none" stroke="currentColor" stroke-width="1.5" ' +
    'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +
    `${body}</svg>`
  );
}
