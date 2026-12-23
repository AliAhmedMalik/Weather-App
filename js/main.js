/** App entry: routing, loading and connecting the pieces. */
import { getAir, getAlerts, getWeather, fromNow, recentWeather } from './api.js';
import { setAtmosphere, startAtmosphere, sync as syncAtmosphere } from './atmosphere.js';
import { DEFAULT_PLACE, addRecent, isFavorite, load, save, samePlace, state, subscribe, toggleFavorite, update, updateSettings } from './store.js';
import { condition } from './weather.js';
import { $, $$, html, prefersReducedMotion, render } from './util.js';
import { icons } from './icons.js';
import * as f from './format.js';
import { renderAlerts } from './components/alerts.js';
import { renderCities } from './components/cities.js';
import { renderDetails } from './components/details.js';
import { mountForecast, renderForecast } from './components/forecast.js';
import { renderClock, renderHero, renderQuickCities } from './components/hero.js';
import { renderHourly } from './components/hourly.js';
import { createSearch } from './components/search.js';
import { mountSettings } from './components/settings.js';
import { renderWeek } from './components/week.js';

const VIEWS = ['today', 'forecast', 'map', 'cities'];
const REFRESH_MS = 10 * 60 * 1000;
const root = document.documentElement;
let view = '';
let map = null; // map code is fetched the first time the map is opened
let loading = null;
let raw = null;
let fetchedAt = 0;
let triedAt = 0;

/* ---------- loading ---------- */

async function openPlace(place, { force = false } = {}) {
  loading?.abort();
  loading = new AbortController();
  const { signal } = loading;
  const sameCity = samePlace(place, state.place) && state.weather;
  save('place', place);
  triedAt = Date.now();
  update({ ...(samePlace(place, state.place) ? {} : { place }), error: null, ...(sameCity ? {} : { weather: null, air: undefined, alerts: undefined, status: 'loading', stale: false, day: 0 }) });

  const optional = (request, key) => request
    .then((value) => { if (!signal.aborted) update({ [key]: value }); })
    .catch((error) => { if (error.name !== 'AbortError') update({ [key]: null }); });
  optional(getAir(place, signal), 'air');
  optional(getAlerts(place, signal), 'alerts');

  // Show a recent saved forecast at once, then replace it when the fresh one arrives.
  const saved = !sameCity && recentWeather(place);
  if (saved) {
    raw = saved.weather;
    fetchedAt = saved.fetchedAt;
    update({ weather: fromNow(raw), status: 'ready', stale: false });
  }

  try {
    const result = await getWeather(place, { signal, force });
    if (signal.aborted) return;
    raw = result.weather;
    if (saved && result.fetchedAt === fetchedAt && !result.stale) return; // already on screen
    fetchedAt = result.fetchedAt;
    update({ weather: fromNow(raw), status: 'ready', stale: result.stale });
  } catch (error) {
    if (error.name === 'AbortError') return;
    update({ weather: null, status: 'error', error: error.message });
  }
}

const refresh = (force = false) => state.place && openPlace(state.place, { force });

function locate({ quiet = false } = {}) {
  const fallback = (message) => { if (quiet) openPlace(load('place', null) ?? DEFAULT_PLACE); toast(message); };
  if (!navigator.geolocation) { fallback('This browser cannot share your location. Search for your city instead.'); return; }
  toast('Finding your location');
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => { toast(''); openPlace({ name: 'My location', region: '', country: '', countryCode: '', lat: Number(coords.latitude.toFixed(3)), lon: Number(coords.longitude.toFixed(3)), here: true }); },
    (error) => fallback(error.code === 1 ? 'Location access is off. Allow it in your browser, or search for your city.' : 'Your location could not be found. Search for your city instead.'),
    { timeout: 10000, maximumAge: 300000 },
  );
}

/* ---------- routing ---------- */

function route() {
  const next = VIEWS.find((v) => location.hash === `#/${v}`) ?? 'today';
  if (next === view) return;
  const first = !view;
  const swap = () => {
    view = next;
    root.dataset.view = next;
    VIEWS.forEach((v) => { $(`#view-${v}`).hidden = v !== next; });
    $$('.nav a').forEach((a) => (a.dataset.view === next ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
    scrollTo(0, 0);
    syncAtmosphere();
    if (state.place) renderView();
    setTitle();
  };
  if (!first && document.startViewTransition && !prefersReducedMotion()) document.startViewTransition(swap); else swap();
  if (!first) $('#main').focus({ preventScroll: true });
}

async function openMap(change) {
  map ??= await import('./components/map.js');
  await map.showMap();
  if (change) map.renderMap(change);
}

function renderView() {
  if (view === 'forecast') renderForecast();
  if (view === 'cities') renderCities();
  if (view === 'map') openMap();
}

/* ---------- drawing ---------- */

function setTitle() {
  const { place, weather, settings } = state;
  document.title = place && weather ? `${f.temp(weather.current.temp, settings)} ${place.name} | Weather City` : 'Weather City';
}

function applyTheme() {
  const { theme } = state.settings;
  const light = theme === 'light' || (theme === 'system' && matchMedia('(prefers-color-scheme: light)').matches);
  root.dataset.theme = light ? 'light' : 'dark';
  $('meta[name=theme-color]').content = light ? '#efeafa' : '#1d1638';
  const button = $('#theme-btn');
  render(button, light ? icons.moon : icons.sun);
  button.setAttribute('aria-label', light ? 'Switch to dark theme' : 'Switch to light theme');
}

function applySky() {
  const c = state.weather?.current;
  if (c) {
    root.dataset.sky = condition(c.code).sky;
    root.dataset.time = c.isDay ? 'day' : 'night';
  }
  setAtmosphere({ sky: root.dataset.sky, night: root.dataset.time === 'night', wind: c?.wind, windDir: c?.windDir, enabled: state.settings.effects });
}

function renderStatus() {
  const { weather, stale, settings } = state;
  const local = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const at = f.time(fetchedAt / 1000, local, settings);
  render($('#banner'), weather && stale && html`<div class="banner">${icons.warning}<span>Could not refresh. Showing the weather saved at ${at}, ${f.shortDate(fetchedAt / 1000, local)}.</span><button class="btn" type="button" data-act="retry">Try again</button></div>`);
  render($('#updated'), weather && html`Last updated at ${at} <button class="link-btn" type="button" data-act="retry">Refresh</button>`);
}

subscribe((keys) => {
  const any = (...names) => names.some((n) => keys.has(n));
  if (any('settings')) applyTheme();
  if (any('weather', 'settings')) { applySky(); renderClock(); renderHourly(); renderWeek($('#today-week')); setTitle(); }
  if (any('weather', 'settings', 'status', 'favorites')) renderHero();
  if (any('weather', 'settings', 'air', 'status')) renderDetails();
  if (any('weather', 'settings', 'alerts')) renderAlerts();
  if (any('weather', 'settings', 'stale')) renderStatus();
  if (any('place', 'settings', 'favorites')) renderQuickCities();
  if (view === 'forecast' && any('weather', 'settings', 'status', 'day')) renderForecast();
  if (view === 'cities' && any('place', 'favorites', 'settings')) renderCities();
  if (view === 'map' && keys.has('place')) openMap({ recentre: true });
  else if (view === 'map' && any('favorites', 'settings')) openMap({});
});

let toastTimer;
function toast(text) {
  const el = $('#toast');
  clearTimeout(toastTimer);
  if (text) el.textContent = text;
  el.classList.toggle('is-on', Boolean(text));
  if (text) toastTimer = setTimeout(() => el.classList.remove('is-on'), 5000);
}

/* ---------- events ---------- */

function favorite(place) {
  const removing = isFavorite(place);
  toggleFavorite(place);
  toast(removing ? `Removed ${place.name} from favorites` : `Added ${place.name} to favorites`);
}

function visit(place) {
  addRecent(place);
  openPlace(place);
}

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act],[data-place],[data-favorite],[data-day]');
  if (!el) return;
  const { act, place, favorite: fav, day } = el.dataset;
  if (act === 'retry') refresh(true);
  if (act === 'favorite') { favorite(state.place); $('.fav-btn')?.focus(); }
  if (fav) favorite(JSON.parse(fav));
  if (place) { visit(JSON.parse(place)); location.hash = '#/today'; scrollTo({ top: 0 }); }
  if (day) {
    update({ day: Number(day) });
    if (view === 'today') location.hash = '#/forecast';
    else {
      $(`#forecast-week [data-day="${day}"]`)?.focus({ preventScroll: true });
      // On narrow screens the chosen day opens below the list, so bring it into view.
      const panel = $('.day-panel');
      if (panel.getBoundingClientRect().top > innerHeight * 0.6) panel.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
    }
  }
});
document.addEventListener('open-place', (e) => { visit(e.detail); location.hash = '#/today'; });
$('#theme-btn').addEventListener('click', () => updateSettings({ theme: root.dataset.theme === 'light' ? 'dark' : 'light' }));
matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => { if (state.settings.theme === 'system') updateSettings({}); });
addEventListener('hashchange', route);
addEventListener('online', () => { if (state.stale || state.status === 'error') refresh(true); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - triedAt > REFRESH_MS) refresh(); });

/* ---------- start ---------- */

mountForecast();
mountSettings();
$$('[data-search]').forEach((el) => createSearch(el, { onSelect: openPlace, onLocate: locate }));
applyTheme();
startAtmosphere();
route();
const last = load('place', null);
if (state.settings.start === 'here') locate({ quiet: true });
else openPlace(Number.isFinite(last?.lat) && Number.isFinite(last?.lon) ? last : DEFAULT_PLACE);

// Keep the clock, the current hour and the data itself moving while the page is open.
let hourShown = new Date().getHours();
setInterval(() => {
  if (document.hidden) return;
  renderClock();
  if (new Date().getHours() !== hourShown && raw) { hourShown = new Date().getHours(); update({ weather: fromNow(raw) }); }
  if (Date.now() - triedAt > REFRESH_MS) refresh();
}, 20000);
