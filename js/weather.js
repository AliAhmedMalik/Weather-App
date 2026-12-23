/** What the numbers mean: conditions, icons, sky moods, advice and scales. */
import { isNum } from './util.js';
import * as f from './format.js';

/** WMO weather codes → words, icon family and the sky mood that drives the background. */
const CODES = {
  0: ['Clear sky', 'clear', 'clear'],
  1: ['Mostly clear', 'clear', 'clear'],
  2: ['Partly cloudy', 'clouds', 'clouds'],
  3: ['Overcast', 'overcast', 'clouds'],
  45: ['Fog', 'mist', 'mist'],
  48: ['Freezing fog', 'mist', 'mist'],
  51: ['Light drizzle', 'drizzle', 'drizzle'],
  53: ['Drizzle', 'drizzle', 'drizzle'],
  55: ['Heavy drizzle', 'drizzle', 'drizzle'],
  56: ['Freezing drizzle', 'drizzle', 'drizzle'],
  57: ['Heavy freezing drizzle', 'drizzle', 'drizzle'],
  61: ['Light rain', 'rain', 'rain'],
  63: ['Rain', 'rain', 'rain'],
  65: ['Heavy rain', 'rain', 'rain'],
  66: ['Freezing rain', 'rain', 'rain'],
  67: ['Heavy freezing rain', 'rain', 'rain'],
  71: ['Light snow', 'snow', 'snow'],
  73: ['Snow', 'snow', 'snow'],
  75: ['Heavy snow', 'snow', 'snow'],
  77: ['Snow grains', 'snow', 'snow'],
  80: ['Light showers', 'rain', 'rain'],
  81: ['Showers', 'rain', 'rain'],
  82: ['Violent showers', 'rain', 'rain'],
  85: ['Snow showers', 'snow', 'snow'],
  86: ['Heavy snow showers', 'snow', 'snow'],
  95: ['Thunderstorm', 'storm', 'storm'],
  96: ['Thunderstorm with hail', 'storm', 'storm'],
  99: ['Thunderstorm with heavy hail', 'storm', 'storm'],
};

const NIGHT_ICONS = { clear: 'clear-night', clouds: 'clouds-night', mist: 'mist-night', drizzle: 'rain' };
const SVG_ICONS = new Set(['clear-night', 'clouds-night', 'mist-night', 'overcast', 'storm']);

export function condition(code, isDay = true) {
  const [label, family, sky] = CODES[code] ?? ['No description', 'overcast', 'clouds'];
  const icon = (!isDay && NIGHT_ICONS[family]) || family;
  return { label, family, sky, icon, src: `Images/${icon}.${SVG_ICONS.has(icon) ? 'svg' : 'png'}` };
}

const isWet = (h) => h.code >= 51 && (h.precip >= 0.1 || h.rainChance >= 50);
const wetWord = (h) => ({ snow: 'Snow', storm: 'Thunderstorms', drizzle: 'Drizzle' }[condition(h.code).sky] ?? 'Rain');

/** One plain sentence about the hours ahead, taken directly from the hourly forecast. */
export function outlook(hours, tz, s) {
  const next = hours.slice(0, 13);
  if (next.length < 2) return '';
  const wetNow = isWet(next[0]);
  const change = next.findIndex((h, i) => i > 0 && isWet(h) !== wetNow);
  if (wetNow) {
    return change > 0
      ? `${wetWord(next[0])} until about ${f.hour(next[change].t, tz, s)}.`
      : `${wetWord(next[0])} for at least the next 12 hours.`;
  }
  return change > 0 ? `${wetWord(next[change])} likely from about ${f.hour(next[change].t, tz, s)}.` : 'Staying dry for the next 12 hours.';
}

/**
 * Things worth noticing in the next 48 hours of the forecast.
 * These are readings of the forecast data, never official warnings, and the UI says so.
 */
export function forecastNotes(hours, tz, s) {
  const next = hours.slice(0, 48);
  const notes = [];
  const when = (h) => `${f.weekday(h.t, tz)} around ${f.hour(h.t, tz, s)}`;
  const peak = (key) => next.reduce((best, h) => (isNum(h[key]) && (!best || h[key] > best[key]) ? h : best), null);
  const low = next.reduce((best, h) => (isNum(h.feels) && (!best || h.feels < best.feels) ? h : best), null);

  const storm = next.find((h) => h.code >= 95);
  if (storm) notes.push({ kind: 'storm', title: 'Thunderstorms in the forecast', text: storm === next[0] ? 'Expected this hour.' : `First expected ${when(storm)}.` });

  let wettest = { total: 0 };
  for (let i = 0; i < next.length; i += 1) {
    const total = next.slice(i, i + 24).reduce((sum, h) => sum + (h.precip ?? 0), 0);
    if (total > wettest.total) wettest = { total, start: next[i] };
  }
  if (wettest.total >= 30) notes.push({ kind: 'rain', title: 'Heavy rain in the forecast', text: `About ${f.rain(wettest.total, s)} within 24 hours. Low ground can flood after this much rain.` });

  const gust = peak('gust');
  if (gust?.gust >= 62) notes.push({ kind: 'wind', title: 'Strong gusts in the forecast', text: `Up to ${f.wind(gust.gust, s)} ${when(gust)}.` });
  const hot = peak('feels');
  if (hot?.feels >= 38) notes.push({ kind: 'heat', title: 'Extreme heat in the forecast', text: `It will feel like ${f.temp(hot.feels, s)} ${when(hot)}.` });
  if (low?.feels <= -15) notes.push({ kind: 'cold', title: 'Extreme cold in the forecast', text: `It will feel like ${f.temp(low.feels, s)} ${when(low)}.` });
  return notes;
}

const pick = (value, steps) => (isNum(value) ? steps.find(([max]) => value <= max)[1] : null);

export const uvLevel = (uv) => pick(isNum(uv) ? Math.round(uv) : uv, [[2, 'Low'], [5, 'Moderate'], [7, 'High'], [10, 'Very high'], [Infinity, 'Extreme']]);
export const aqiLevel = (aqi) => pick(aqi, [[20, 'Good'], [40, 'Fair'], [60, 'Moderate'], [80, 'Poor'], [100, 'Very poor'], [Infinity, 'Extremely poor']]);
export const visibilityLevel = (m) => pick(m, [[1000, 'Fog-like, take care on the road'], [4000, 'Poor'], [10000, 'Moderate'], [20000, 'Good'], [Infinity, 'Very clear']]);
export const cloudLevel = (p) => pick(p, [[10, 'Open sky'], [40, 'A few clouds'], [70, 'Broken cloud'], [90, 'Mostly cloudy'], [Infinity, 'Fully covered']]);
export const dewLevel = (c) => pick(c, [[10, 'Air feels dry'], [16, 'Air feels comfortable'], [20, 'Air feels a bit sticky'], [Infinity, 'Air feels muggy']]);
export const windLevel = (kmh) => pick(kmh, [[5, 'Calm'], [19, 'Light breeze'], [38, 'Fresh breeze'], [61, 'Strong wind'], [88, 'Gale'], [Infinity, 'Storm force']]);

export function pressureTrend(hours) {
  const [a, b] = [hours[0]?.pressure, hours[3]?.pressure];
  if (!isNum(a) || !isNum(b)) return null;
  const change = b - a;
  if (Math.abs(change) < 1) return 'Steady over the next 3 hours';
  return `${change > 0 ? 'Rising' : 'Falling'} over the next 3 hours`;
}
