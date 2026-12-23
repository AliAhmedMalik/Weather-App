/** App state, preferences and everything that is remembered between visits. */

const PREFIX = 'weather-city:';

export const DEFAULT_PLACE = {
  name: 'New York', region: 'New York', country: 'United States', countryCode: 'US', lat: 40.7143, lon: -74.006,
};

export const SUGGESTED_PLACES = [
  DEFAULT_PLACE,
  { name: 'Antalya', region: 'Antalya', country: 'Türkiye', countryCode: 'TR', lat: 36.9081, lon: 30.6956 },
  { name: 'London', region: 'England', country: 'United Kingdom', countryCode: 'GB', lat: 51.5085, lon: -0.1257 },
  { name: 'Tokyo', region: 'Tokyo', country: 'Japan', countryCode: 'JP', lat: 35.6895, lon: 139.6917 },
];

export const DEFAULT_SETTINGS = {
  theme: 'dark', // dark | light | system
  temp: 'c', // c | f
  wind: 'kmh', // kmh | mph | ms | kn
  clock: '24', // 24 | 12
  start: 'last', // last | here
  effects: true,
  airQuality: true,
  outlook: true,
};

export function load(key, fallback) {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw === null ? fallback : JSON.parse(raw);
  } catch { return fallback; }
}

export function save(key, value) {
  try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); } catch { /* storage full or blocked */ }
}

const asPlaces = (value) => (Array.isArray(value) ? value.filter((p) => p && p.name && Number.isFinite(p.lat) && Number.isFinite(p.lon)) : []);

export const placeKey = (p) => `${p.lat.toFixed(2)},${p.lon.toFixed(2)}`;
export const samePlace = (a, b) => Boolean(a && b) && placeKey(a) === placeKey(b);
/** "New York, United States": skips the region when it only repeats the city. */
export const placeDetail = (p) => [p.region !== p.name && p.region, p.country].filter(Boolean).join(', ');

export const state = {
  place: null,
  weather: null, // normalised forecast, see api.js
  air: undefined, // undefined = loading, null = unavailable
  alerts: undefined, // undefined = loading, null = could not check, { covered, items }
  status: 'loading', // loading | ready | error
  error: null,
  stale: false,
  day: 0,
  settings: { ...DEFAULT_SETTINGS, ...load('settings', {}) },
  favorites: asPlaces(load('favorites', [])),
  recents: asPlaces(load('recents', [])),
};

const listeners = new Set();
export const subscribe = (fn) => { listeners.add(fn); };

/** Merge a change and tell every component which keys moved. */
export function update(change) {
  Object.assign(state, change);
  const keys = new Set(Object.keys(change));
  listeners.forEach((fn) => fn(keys));
}

export function updateSettings(change) {
  const settings = { ...state.settings, ...change };
  save('settings', settings);
  update({ settings });
}

export const isFavorite = (place) => state.favorites.some((p) => samePlace(p, place));

export function toggleFavorite(place) {
  const favorites = isFavorite(place)
    ? state.favorites.filter((p) => !samePlace(p, place))
    : [...state.favorites, place];
  save('favorites', favorites);
  update({ favorites });
}

export function addRecent(place) {
  if (place.here) return;
  const recents = [place, ...state.recents.filter((p) => !samePlace(p, place))].slice(0, 5);
  save('recents', recents);
  update({ recents });
}

export function clearRecents() {
  save('recents', []);
  update({ recents: [] });
}
