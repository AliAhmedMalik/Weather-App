/** Units, dates and words. All data is metric until it reaches this file. */
import { isNum } from './util.js';

export const EMPTY = '–';

const WIND = {
  kmh: { factor: 1, label: 'km/h' },
  mph: { factor: 0.621371, label: 'mph' },
  ms: { factor: 1 / 3.6, label: 'm/s' },
  kn: { factor: 0.539957, label: 'kn' },
};

export const toTemp = (c, s) => (isNum(c) ? (s.temp === 'f' ? c * 1.8 + 32 : c) : null);
export const toWind = (kmh, s) => (isNum(kmh) ? kmh * WIND[s.wind].factor : null);
export const windUnit = (s) => WIND[s.wind].label;

const round = (n) => Math.round(n) || 0; // avoids "-0"
export const temp = (c, s) => (isNum(c) ? `${round(toTemp(c, s))}°` : EMPTY);
export const tempUnit = (s) => (s.temp === 'f' ? '°F' : '°C');
export const wind = (kmh, s) => (isNum(kmh) ? `${round(toWind(kmh, s))} ${windUnit(s)}` : EMPTY);
export const percent = (n) => (isNum(n) ? `${Math.round(n)}%` : EMPTY);
export const rain = (mm, s) => {
  if (!isNum(mm)) return EMPTY;
  if (s.temp === 'f') return `${(mm / 25.4).toFixed(2)} in`;
  return `${mm < 10 ? Number(mm.toFixed(1)) : Math.round(mm)} mm`;
};
export const distance = (m, s) => {
  if (!isNum(m)) return EMPTY;
  const d = s.wind === 'mph' ? m / 1609.344 : m / 1000;
  return `${d < 10 ? Number(d.toFixed(1)) : Math.round(d)} ${s.wind === 'mph' ? 'mi' : 'km'}`;
};

const formatters = new Map();
function dateFormat(tz, options) {
  const key = tz + JSON.stringify(options);
  if (!formatters.has(key)) formatters.set(key, new Intl.DateTimeFormat('en-GB', { timeZone: tz, ...options }));
  return formatters.get(key);
}

/** `t` is always epoch seconds. */
const at = (t, tz, options) => (isNum(t) ? dateFormat(tz, options).format(t * 1000) : EMPTY);
const clock = (s) => (s.clock === '12' ? { hour: 'numeric', hour12: true } : { hour: '2-digit', hourCycle: 'h23' });

export const time = (t, tz, s) => at(t, tz, { ...clock(s), minute: '2-digit' });
export const hour = (t, tz, s) => (s.clock === '12' ? at(t, tz, clock(s)) : at(t, tz, { ...clock(s), minute: '2-digit' }));
export const weekday = (t, tz, width = 'long') => at(t, tz, { weekday: width });
export const fullDate = (t, tz) => at(t, tz, { weekday: 'long', day: 'numeric', month: 'long' });
export const shortDate = (t, tz) => at(t, tz, { day: 'numeric', month: 'short' });
export const dayName = (t, tz, index) => (index === 0 ? 'Today' : weekday(t, tz));

const COMPASS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
export const compass = (deg) => (isNum(deg) ? COMPASS[Math.round(deg / 22.5) % 16] : EMPTY);

export function duration(seconds) {
  const minutes = Math.round(seconds / 60);
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}
