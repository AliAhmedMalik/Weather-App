/** Interactive map: live rain radar tiles plus temperature, cloud and wind sampled from the forecast. */
import { getGrid, getSummaries } from '../api.js';
import { SUGGESTED_PLACES, samePlace, state } from '../store.js';
import { condition } from '../weather.js';
import { $, clamp, debounce, html, isNum, prefersReducedMotion, render } from '../util.js';
import { icons } from '../icons.js';
import * as f from '../format.js';

const LAYERS = { radar: 'Rain radar', temp: 'Temperature', cloud: 'Clouds', wind: 'Wind' };
/** Temperature colours by °C: indigo cold, neutral mild, lamp-gold to neon-red heat. */
const TEMP_STOPS = [[-30, [96, 60, 190]], [-15, [70, 90, 215]], [0, [90, 160, 235]], [10, [150, 205, 215]], [18, [240, 220, 160]], [26, [245, 165, 75]], [34, [235, 85, 75]], [44, [190, 25, 85]]];
const COLS = 8;
const ROWS = 6;
const RADAR_FRAMES = 7;
const RADAR_API = 'https://api.rainviewer.com/public/weather-maps.json';

let L;
let map;
let layer = 'radar';
let base;
let baseTheme;
let markers;
let overlay;
let labels;
let gridCache = new Map();
let gridRequest;
let grid;
let radar = { frames: [], index: 0, timer: 0 };
let windFrame = 0;
let mounting;

const status = (text) => { $('#map-status').textContent = text; };
const theme = () => document.documentElement.dataset.theme;

function loadLeaflet() {
  return new Promise((resolve, reject) => {
    document.head.prepend(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: 'vendor/leaflet/leaflet.css' }));
    document.head.append(Object.assign(document.createElement('script'), {
      src: 'vendor/leaflet/leaflet.js', onload: () => resolve(window.L), onerror: () => reject(new Error('Map code failed to load')),
    }));
  });
}

export function showMap() {
  mounting ??= mount().catch(() => {
    mounting = null;
    render($('#view-map'), html`<section class="card empty"><h2>The map could not load</h2><p>Check your connection, then open this page again.</p></section>`);
  });
  return mounting.then(() => { if (map) { map.invalidateSize(); renderMap(); } });
}

async function mount() {
  render($('#view-map'), html`
    <h1 class="sr">Weather map</h1>
    <div class="map-frame">
      <div class="map" id="map"></div><canvas class="map-wind" id="map-wind" aria-hidden="true"></canvas>
      <div class="tabs map-layers" role="group" aria-label="Map layer">${Object.entries(LAYERS).map(([key, name]) => html`<button type="button" data-layer="${key}" aria-pressed="${key === layer}">${name}</button>`)}</div>
      <div class="map-panel"><div class="map-controls" id="map-controls"></div><p id="map-status" role="status"></p></div>
    </div>`);
  L = await loadLeaflet();
  const { lat, lon } = state.place;
  map = L.map('map', { zoomControl: false, minZoom: 3, maxZoom: 12, worldCopyJump: true, maxBounds: [[-85, -Infinity], [85, Infinity]], zoomAnimation: !prefersReducedMotion() }).setView([lat, lon], 6);
  L.control.zoom({ position: 'topright' }).addTo(map);
  map.createPane('weather').style.zIndex = 300;
  map.createPane('names').style.zIndex = 350;
  map.getPane('names').style.pointerEvents = 'none';
  markers = L.layerGroup().addTo(map);
  labels = L.layerGroup().addTo(map);
  map.on('movestart zoomstart', stopWind);
  map.on('moveend', debounce(() => { if (layer !== 'radar') loadGrid(); }, 450));
  $('.map-layers').addEventListener('click', (e) => {
    const next = e.target.closest('[data-layer]')?.dataset.layer;
    if (!next || next === layer) return;
    layer = next;
    $('.map-layers').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.layer === layer)));
    drawLayer();
  });
  drawLayer();
}

export function renderMap({ recentre = false } = {}) {
  if (!map) return;
  if (baseTheme !== theme()) {
    baseTheme = theme();
    base?.remove();
    const tiles = (style, pane) => L.tileLayer(`https://{s}.basemaps.cartocdn.com/${baseTheme}_${style}/{z}/{x}/{y}{r}.png`, {
      pane, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>',
    });
    base = L.layerGroup([tiles('nolabels', 'tilePane'), tiles('only_labels', 'names')]).addTo(map);
  }
  if (recentre) map.setView([state.place.lat, state.place.lon], Math.max(map.getZoom(), 6));
  drawMarkers();
  if (layer !== 'radar' && grid) drawGrid();
}

async function drawMarkers() {
  const own = state.favorites.length ? state.favorites : SUGGESTED_PLACES;
  const places = [state.place, ...own.filter((p) => !samePlace(p, state.place))];
  const data = await getSummaries(places).catch(() => places.map(() => null));
  markers.clearLayers();
  places.forEach((p, i) => {
    const d = data[i];
    const cond = d && condition(d.code, d.isDay);
    const icon = L.divIcon({
      className: '', iconSize: null,
      html: String(html`<span class="pin ${i === 0 ? 'is-current' : ''}">${cond && html`<img src="${cond.src}" alt="" width="24" height="24">`}<b>${d ? f.temp(d.temp, state.settings) : p.name}</b></span>`),
    });
    const label = d ? `${p.name}: ${f.temp(d.temp, state.settings)}, ${cond.label}` : p.name;
    L.marker([p.lat, p.lon], { icon, title: label, alt: label, zIndexOffset: i === 0 ? 1000 : 0 })
      .on('click keypress', (e) => {
        if (e.type === 'keypress' && e.originalEvent.key !== 'Enter') return;
        document.dispatchEvent(new CustomEvent('open-place', { detail: p }));
      }).addTo(markers);
  });
}

function drawLayer() {
  stopRadar();
  stopWind();
  overlay?.remove(); overlay = null;
  labels.clearLayers();
  gridRequest?.abort();
  render($('#map-controls'), '');
  status('Loading');
  if (layer === 'radar') loadRadar(); else loadGrid();
}

/* ---------- radar ---------- */

function stopRadar() {
  clearInterval(radar.timer);
  radar.frames.forEach((fr) => fr.layer?.remove());
  radar = { frames: [], index: 0, timer: 0 };
}

async function loadRadar() {
  try {
    const response = await fetch(RADAR_API);
    if (!response.ok) throw new Error('radar');
    const { host, radar: { past } } = await response.json();
    if (layer !== 'radar') return;
    stopRadar();
    radar.frames = past.slice(-RADAR_FRAMES).map((fr) => ({ t: fr.time, url: `${host}${fr.path}/256/{z}/{x}/{y}/2/1_1.png` }));
    if (!radar.frames.length) throw new Error('radar');
    render($('#map-controls'), html`<button class="icon-btn" type="button" id="radar-play" aria-label="Play radar">${icons.play}</button>
      <input type="range" id="radar-time" min="0" max="${radar.frames.length - 1}" value="${radar.frames.length - 1}" aria-label="Radar time">
      <span class="ramp ramp-radar"><small>Light</small><i></i><small>Heavy</small></span>`);
    $('#radar-time').addEventListener('input', (e) => { pauseRadar(); showFrame(Number(e.target.value)); });
    $('#radar-play').addEventListener('click', () => (radar.timer ? pauseRadar() : playRadar()));
    showFrame(radar.frames.length - 1);
  } catch {
    if (layer === 'radar') status('Rain radar is unavailable right now. The other layers still work.');
  }
}

function frameLayer(i) {
  const fr = radar.frames[i];
  fr.layer ??= L.tileLayer(fr.url, { pane: 'weather', opacity: 0, maxNativeZoom: 7, attribution: '<a href="https://www.rainviewer.com/">RainViewer</a>' }).addTo(map);
  return fr.layer;
}

function showFrame(i) {
  radar.index = i;
  frameLayer(i);
  radar.frames.forEach((fr, k) => fr.layer?.setOpacity(k === i ? 0.75 : 0));
  $('#radar-time').value = i;
  const local = Intl.DateTimeFormat().resolvedOptions().timeZone;
  status(`${i === radar.frames.length - 1 ? 'Latest radar' : 'Radar at'} ${f.time(radar.frames[i].t, local, state.settings)}, your time. Empty areas may have no radar coverage.`);
}

function playRadar() {
  radar.frames.forEach((_, i) => frameLayer(i));
  radar.timer = setInterval(() => showFrame((radar.index + 1) % radar.frames.length), 700);
  render($('#radar-play'), icons.pause);
  $('#radar-play').setAttribute('aria-label', 'Pause radar');
}

function pauseRadar() {
  clearInterval(radar.timer);
  radar.timer = 0;
  render($('#radar-play'), icons.play);
  $('#radar-play').setAttribute('aria-label', 'Play radar');
}

/* ---------- sampled layers ---------- */

/** Sample an even grid of screen points, so the picture lines up with the map projection. */
async function loadGrid() {
  gridRequest?.abort();
  gridRequest = new AbortController();
  const { signal } = gridRequest;
  const size = map.getSize();
  const points = [];
  for (let r = 0; r < ROWS; r += 1) {
    for (let c = 0; c < COLS; c += 1) {
      const p = map.containerPointToLatLng([(c / (COLS - 1)) * size.x, (r / (ROWS - 1)) * size.y]);
      points.push({ lat: clamp(p.lat, -85, 85), lon: p.wrap().lng, raw: p });
    }
  }
  const bounds = map.getBounds();
  const key = `${map.getZoom()}:${bounds.toBBoxString()}`;
  try {
    let cells = gridCache.get(key);
    if (!cells) {
      status('Loading');
      cells = await getGrid(points, signal);
      gridCache.set(key, cells);
      if (gridCache.size > 20) gridCache.delete(gridCache.keys().next().value);
    }
    if (signal.aborted) return;
    grid = { cells, points, bounds };
    drawGrid();
  } catch (error) {
    if (error.name !== 'AbortError') status(error.message);
  }
}

const mix = (a, b, t) => a + (b - a) * t;

function tempColor(t) {
  const i = TEMP_STOPS.findIndex(([v]) => t <= v);
  if (i === 0) return TEMP_STOPS[0][1];
  if (i < 0) return TEMP_STOPS.at(-1)[1];
  const [[v0, c0], [v1, c1]] = [TEMP_STOPS[i - 1], TEMP_STOPS[i]];
  return c0.map((c, k) => mix(c, c1[k], (t - v0) / (v1 - v0)));
}

/** Read a value anywhere in the grid; u and v run from 0 to 1. */
function sample(read, u, v) {
  const x = clamp(u, 0, 1) * (COLS - 1);
  const y = clamp(v, 0, 1) * (ROWS - 1);
  const [c, r] = [Math.min(Math.floor(x), COLS - 2), Math.min(Math.floor(y), ROWS - 2)];
  const [a, b, d, e] = [r * COLS + c, r * COLS + c + 1, (r + 1) * COLS + c, (r + 1) * COLS + c + 1].map((i) => read(grid.cells[i]) ?? 0);
  return mix(mix(a, b, x - c), mix(d, e, x - c), y - r);
}

function drawGrid() {
  const s = state.settings;
  overlay?.remove(); overlay = null;
  labels.clearLayers();
  stopWind();
  if (layer !== 'wind') {
    const canvas = Object.assign(document.createElement('canvas'), { width: 160, height: 120 });
    const ctx = canvas.getContext('2d');
    const image = ctx.createImageData(160, 120);
    for (let y = 0; y < 120; y += 1) {
      for (let x = 0; x < 160; x += 1) {
        const value = sample((cell) => cell[layer], x / 159, y / 119);
        const [r, g, b, a] = layer === 'temp' ? [...tempColor(value), 150] : [...(theme() === 'light' ? [122, 106, 168] : [235, 230, 250]), value * 2];
        image.data.set([r, g, b, a], (y * 160 + x) * 4);
      }
    }
    ctx.putImageData(image, 0, 0);
    overlay = L.imageOverlay(canvas.toDataURL(), grid.bounds, { pane: 'weather', interactive: false, className: 'map-overlay' }).addTo(map);
  }
  grid.points.forEach((p, i) => {
    const [r, c] = [Math.floor(i / COLS), i % COLS];
    if (r % 2 === 0 || c % 2 === 0 || r === ROWS - 1 || c === COLS - 1) return;
    const cell = grid.cells[i];
    if (!cell || !isNum(cell[layer])) return;
    const text = { temp: () => f.temp(cell.temp, s), cloud: () => f.percent(cell.cloud), wind: () => f.wind(cell.wind, s) }[layer]();
    L.marker(p.raw, { interactive: false, keyboard: false, icon: L.divIcon({ className: '', iconSize: null, html: String(html`<span class="grid-label">${layer === 'wind' && html`<span class="arrow" style="rotate:${cell.windDir}deg">${icons.windArrow}</span>`}${text}</span>`) }) }).addTo(labels);
  });
  const ramps = {
    temp: () => html`<span class="ramp"><small>${f.temp(-30, s)}</small><i style="background:linear-gradient(90deg,${TEMP_STOPS.map(([v, c]) => `rgb(${c}) ${((v + 30) / 74) * 100}%`).join()})"></i><small>${f.temp(44, s)}</small></span>`,
    cloud: () => html`<span class="ramp ramp-cloud"><small>Clear</small><i></i><small>Cloudy</small></span>`,
    wind: () => html`<span class="ramp-text">Streaks move with the wind. Faster streaks mean stronger wind.</span>`,
  };
  render($('#map-controls'), ramps[layer]());
  const local = Intl.DateTimeFormat().resolvedOptions().timeZone;
  status(`Conditions at ${f.time(grid.cells[0]?.t, local, s)}, your time. ${layer === 'wind' ? 'Movement' : 'Shading'} is estimated between ${COLS * ROWS} forecast points.`);
  if (layer === 'wind' && !prefersReducedMotion()) startWind();
}

function stopWind() {
  cancelAnimationFrame(windFrame);
  windFrame = 0;
  const canvas = $('#map-wind');
  canvas?.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
}

function startWind() {
  const canvas = $('#map-wind');
  const { x: w, y: h } = map.getSize();
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  // Direction is where the wind comes from, so the movement is the opposite way.
  const u = (cell) => -cell.wind * Math.sin((cell.windDir * Math.PI) / 180);
  const v = (cell) => cell.wind * Math.cos((cell.windDir * Math.PI) / 180);
  const reset = (p) => Object.assign(p, { x: Math.random() * w, y: Math.random() * h, age: Math.random() * 90 });
  const dots = Array.from({ length: Math.round(clamp((w * h) / 1600, 150, 650)) }, () => reset({}));
  const color = theme() === 'light' ? 'rgba(60,35,120,.75)' : 'rgba(235,255,252,.8)';
  const step = () => {
    windFrame = document.hidden || $('#view-map').hidden ? 0 : requestAnimationFrame(step);
    ctx.globalCompositeOperation = 'destination-in';
    ctx.fillStyle = 'rgba(0,0,0,.94)';
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = color; ctx.lineWidth = 1.3;
    ctx.beginPath();
    for (const p of dots) {
      const dx = sample(u, p.x / w, p.y / h) * 0.055;
      const dy = sample(v, p.x / w, p.y / h) * 0.055;
      ctx.moveTo(p.x, p.y); p.x += dx; p.y += dy; ctx.lineTo(p.x, p.y);
      p.age += 1;
      if (p.age > 110 || p.x < 0 || p.y < 0 || p.x > w || p.y > h) { reset(p); p.age = 0; }
    }
    ctx.stroke();
  };
  step();
}

document.addEventListener('visibilitychange', () => { if (!document.hidden && layer === 'wind' && grid && !windFrame && map && !$('#view-map').hidden && !prefersReducedMotion()) startWind(); });
