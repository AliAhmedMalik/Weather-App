/**
 * Weather data. Everything comes from public, key-free services, so there is no
 * secret to protect in this static site.
 *   Open-Meteo          forecast, air quality, city search
 *   US National Weather Service   official alerts (United States only)
 */
import { load, save, placeKey } from './store.js';

const FORECAST = 'https://api.open-meteo.com/v1/forecast';
const AIR = 'https://air-quality-api.open-meteo.com/v1/air-quality';
const GEOCODE = 'https://geocoding-api.open-meteo.com/v1/search';
const NWS = 'https://api.weather.gov/alerts/active';

const FRESH_MS = 10 * 60 * 1000;
const KEEP_MS = 24 * 60 * 60 * 1000;
const TIMEOUT_MS = 12000;

/** Error whose message is ready to show to a person. */
export class WeatherError extends Error {}

async function getJson(url, params, signal) {
  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), TIMEOUT_MS);
  const cancel = () => timeout.abort();
  signal?.addEventListener('abort', cancel);
  try {
    if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
    const response = await fetch(`${url}?${new URLSearchParams(params)}`, { signal: timeout.signal });
    if (response.status === 429) {
      const { reason = '' } = await response.json().catch(() => ({}));
      throw new WeatherError(/daily/i.test(reason)
        ? 'The free weather service has reached its daily limit for your network. It resets at midnight UTC.'
        : 'The weather service is busy right now. Wait a minute, then try again.');
    }
    if (!response.ok) throw new WeatherError(`The weather service returned an error (${response.status}). Try again shortly.`);
    return await response.json();
  } catch (error) {
    if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
    if (error instanceof WeatherError) throw error;
    if (error.name === 'AbortError') throw new WeatherError('The weather service took too long to answer. Try again.');
    throw new WeatherError(navigator.onLine === false
      ? 'You are offline. Reconnect to get the latest weather.'
      : 'Could not reach the weather service. Check your connection and try again.');
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', cancel);
  }
}

/* ---------- small persistent cache ---------- */

const cache = load('cache', {});

function readCache(key) {
  const entry = cache[key];
  return entry && Date.now() - entry.at < KEEP_MS ? entry : null;
}

function writeCache(key, data) {
  cache[key] = { at: Date.now(), data };
  const keys = Object.keys(cache).sort((a, b) => cache[b].at - cache[a].at);
  keys.slice(12).forEach((k) => delete cache[k]);
  save('cache', cache);
}

/* ---------- forecast ---------- */

const CURRENT = 'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,cloud_cover,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m';
const HOURLY = 'temperature_2m,apparent_temperature,relative_humidity_2m,dew_point_2m,precipitation_probability,precipitation,weather_code,cloud_cover,pressure_msl,visibility,wind_speed_10m,wind_direction_10m,wind_gusts_10m,uv_index,is_day';
const DAILY = 'weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max,wind_direction_10m_dominant';

const rows = (table, map) => (table?.time ?? []).map((t, i) => {
  const row = { t };
  for (const [name, source] of Object.entries(map)) row[name] = table[source]?.[i] ?? null;
  return row;
});

/** Turn the API's parallel arrays into plain hour and day objects. */
export function normalise(raw) {
  const c = raw.current ?? {};
  return {
    tz: raw.timezone ?? 'UTC',
    current: {
      t: c.time ?? null,
      temp: c.temperature_2m ?? null,
      feels: c.apparent_temperature ?? null,
      humidity: c.relative_humidity_2m ?? null,
      isDay: c.is_day !== 0,
      precip: c.precipitation ?? null,
      code: c.weather_code ?? null,
      cloud: c.cloud_cover ?? null,
      pressure: c.pressure_msl ?? null,
      wind: c.wind_speed_10m ?? null,
      windDir: c.wind_direction_10m ?? null,
      gust: c.wind_gusts_10m ?? null,
    },
    hours: rows(raw.hourly, {
      temp: 'temperature_2m', feels: 'apparent_temperature', humidity: 'relative_humidity_2m', dew: 'dew_point_2m',
      rainChance: 'precipitation_probability', precip: 'precipitation', code: 'weather_code', cloud: 'cloud_cover',
      pressure: 'pressure_msl', visibility: 'visibility', wind: 'wind_speed_10m', windDir: 'wind_direction_10m',
      gust: 'wind_gusts_10m', uv: 'uv_index', isDay: 'is_day',
    }),
    days: rows(raw.daily, {
      code: 'weather_code', max: 'temperature_2m_max', min: 'temperature_2m_min', sunrise: 'sunrise', sunset: 'sunset',
      uv: 'uv_index_max', precip: 'precipitation_sum', rainChance: 'precipitation_probability_max',
      wind: 'wind_speed_10m_max', gust: 'wind_gusts_10m_max', windDir: 'wind_direction_10m_dominant',
    }),
  };
}

/** Drop hours and days that are already over (matters for cached copies). */
export function fromNow(weather, now = Date.now() / 1000) {
  const { hours, days } = weather;
  const today = Math.max(0, days.findLastIndex((d) => d.t <= now));
  const ahead = hours.findIndex((h) => h.t + 3600 > now);
  return {
    ...weather,
    days: days.slice(today, today + 7),
    ahead: ahead < 0 ? [] : hours.slice(ahead),
    hoursOfDay: (index) => {
      const day = days[today + index];
      const next = days[today + index + 1];
      return day ? hours.filter((h) => h.t >= day.t && (!next || h.t < next.t)) : [];
    },
  };
}

/** A saved forecast no more than two hours old, or null. */
export function recentWeather(place) {
  const saved = readCache(`forecast:${placeKey(place)}`);
  return saved && Date.now() - saved.at < 2 * 60 * 60 * 1000 ? { weather: saved.data, fetchedAt: saved.at } : null;
}

/** @returns {{ weather, fetchedAt, stale }}: `stale` when only an older saved copy was available. */
export async function getWeather(place, { signal, force = false } = {}) {
  const key = `forecast:${placeKey(place)}`;
  const saved = readCache(key);
  if (saved && !force && Date.now() - saved.at < FRESH_MS) return { weather: saved.data, fetchedAt: saved.at, stale: false };
  try {
    const raw = await getJson(FORECAST, {
      latitude: place.lat, longitude: place.lon, current: CURRENT, hourly: HOURLY, daily: DAILY,
      timezone: 'auto', timeformat: 'unixtime', forecast_days: 8,
    }, signal);
    const weather = normalise(raw);
    if (weather.current.temp === null || !weather.days.length) throw new WeatherError('The weather service has no data for this place.');
    writeCache(key, weather);
    return { weather, fetchedAt: Date.now(), stale: false };
  } catch (error) {
    if (error.name === 'AbortError' || !saved) throw error;
    return { weather: saved.data, fetchedAt: saved.at, stale: true };
  }
}

/* ---------- several cities at once ---------- */

const summaries = new Map();

/** Current conditions for a list of places, in the same order. */
export async function getSummaries(places) {
  const fresh = (p) => { const e = summaries.get(placeKey(p)); return e && Date.now() - e.at < FRESH_MS; };
  const missing = places.filter((p) => !fresh(p));
  if (missing.length) {
    const raw = await getJson(FORECAST, {
      latitude: missing.map((p) => p.lat).join(), longitude: missing.map((p) => p.lon).join(),
      current: 'temperature_2m,apparent_temperature,relative_humidity_2m,is_day,weather_code,wind_speed_10m,wind_direction_10m',
      daily: 'temperature_2m_max,temperature_2m_min,precipitation_probability_max',
      timezone: missing.map(() => 'auto').join(), timeformat: 'unixtime', forecast_days: 1,
    });
    (Array.isArray(raw) ? raw : [raw]).forEach((item, i) => {
      const c = item.current ?? {};
      summaries.set(placeKey(missing[i]), {
        at: Date.now(),
        data: {
          tz: item.timezone ?? 'UTC', temp: c.temperature_2m ?? null, feels: c.apparent_temperature ?? null,
          humidity: c.relative_humidity_2m ?? null, isDay: c.is_day !== 0, code: c.weather_code ?? null,
          wind: c.wind_speed_10m ?? null, windDir: c.wind_direction_10m ?? null,
          max: item.daily?.temperature_2m_max?.[0] ?? null, min: item.daily?.temperature_2m_min?.[0] ?? null,
          rainChance: item.daily?.precipitation_probability_max?.[0] ?? null,
        },
      });
    });
  }
  return places.map((p) => summaries.get(placeKey(p))?.data ?? null);
}

/** Temperature, cloud and wind at many points, for the map overlays. */
export async function getGrid(points, signal) {
  const raw = await getJson(FORECAST, {
    latitude: points.map((p) => p.lat.toFixed(2)).join(), longitude: points.map((p) => p.lon.toFixed(2)).join(),
    current: 'temperature_2m,cloud_cover,wind_speed_10m,wind_direction_10m', timeformat: 'unixtime',
  }, signal);
  return (Array.isArray(raw) ? raw : [raw]).map(({ current: c = {} }) => ({
    t: c.time, temp: c.temperature_2m, cloud: c.cloud_cover, wind: c.wind_speed_10m, windDir: c.wind_direction_10m,
  }));
}

/* ---------- air quality ---------- */

export async function getAir(place, signal) {
  const { current: c } = await getJson(AIR, {
    latitude: place.lat, longitude: place.lon, timezone: 'auto', timeformat: 'unixtime',
    current: 'european_aqi,pm2_5,pm10,ozone,nitrogen_dioxide',
  }, signal);
  if (!Number.isFinite(c?.european_aqi)) return null;
  return { aqi: c.european_aqi, pm25: c.pm2_5 ?? null, pm10: c.pm10 ?? null, ozone: c.ozone ?? null, no2: c.nitrogen_dioxide ?? null };
}

/* ---------- official alerts ---------- */

const NWS_COUNTRIES = new Set(['US', 'PR', 'GU', 'VI', 'AS', 'MP']);
const SEVERITY = ['Extreme', 'Severe', 'Moderate', 'Minor', 'Unknown'];

export async function getAlerts(place, signal) {
  const maybeUS = !place.countryCode && place.lat > 18 && place.lat < 72 && place.lon < -65; // device location, country unknown
  if (!NWS_COUNTRIES.has(place.countryCode) && !maybeUS) return { covered: false, items: [] };
  const request = getJson(NWS, { point: `${place.lat.toFixed(4)},${place.lon.toFixed(4)}` }, signal);
  const raw = await (maybeUS ? request.catch(() => null) : request);
  if (!raw) return { covered: false, items: [] };
  const epoch = (iso) => (iso ? Date.parse(iso) / 1000 : null);
  const items = (raw.features ?? [])
    .map(({ properties: p }) => ({
      title: p.event, severity: SEVERITY.includes(p.severity) ? p.severity : 'Unknown', headline: p.headline,
      text: p.description ?? '', advice: p.instruction ?? '', from: epoch(p.onset ?? p.effective), until: epoch(p.ends ?? p.expires), sender: p.senderName,
    }))
    .sort((a, b) => SEVERITY.indexOf(a.severity) - SEVERITY.indexOf(b.severity));
  return { covered: true, items };
}

/* ---------- city search ---------- */

const searches = new Map();
const fold = (text) => (text ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** "Paris, Texas" searches for Paris, then prefers matches whose region or country fits Texas. */
export async function searchCities(query, signal) {
  const key = fold(query.trim());
  if (searches.has(key)) return searches.get(key);
  const [name, ...rest] = query.split(',').map((part) => part.trim());
  const raw = await getJson(GEOCODE, { name, count: rest.length ? 30 : 8, language: 'en', format: 'json' }, signal);
  let results = (raw.results ?? []).map((r) => ({
    name: r.name, region: r.admin1 ?? '', country: r.country ?? '', countryCode: r.country_code ?? '', lat: r.latitude, lon: r.longitude,
  }));
  const hint = fold(rest.filter(Boolean).join(' '));
  if (hint) results = results.filter((r) => fold(`${r.region} ${r.country} ${r.countryCode}`).includes(hint));
  results = results.slice(0, 8);
  searches.set(key, results);
  return results;
}
