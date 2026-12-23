/** Detail cards. Each reading gets the visual that suits it, not the same box twelve times. */
import { state } from '../store.js';
import * as w from '../weather.js';
import { $, clamp, html, isNum, render } from '../util.js';
import { art, icons } from '../icons.js';
import * as f from '../format.js';

const card = (name, icon, title, body, wide = false) => html`
  <article class="card detail detail-${name} ${wide ? 'is-wide' : ''}"><h3>${icon}${title}</h3>${body}</article>`;

const scale = (value, max, kind) => html`<div class="scale scale-${kind}" aria-hidden="true">${isNum(value) && html`<i style="left:${clamp((value / max) * 100, 0, 100)}%"></i>`}</div>`;

function windCard({ current: c }, s) {
  const ticks = Array.from({ length: 36 }, (_, i) => html`<line x1="60" y1="7" x2="60" y2="${i % 9 ? 11 : 15}" transform="rotate(${i * 10} 60 60)"/>`);
  return card('wind', art('wind'), 'Wind', html`
    <div class="wind-body">
      <div><p class="value">${f.wind(c.wind, s)}</p><p class="note">${w.windLevel(c.wind)}</p>
        <dl><div><dt>Direction</dt><dd>From ${f.compass(c.windDir)}${isNum(c.windDir) && html` (${Math.round(c.windDir)}°)`}</dd></div><div><dt>Gusts</dt><dd>${f.wind(c.gust, s)}</dd></div></dl></div>
      <svg class="compass" viewBox="0 0 120 120" role="img" aria-label="Wind from ${f.compass(c.windDir)}">
        ${ticks}<text x="60" y="28">N</text><text x="98" y="64">E</text><text x="60" y="101">S</text><text x="22" y="64">W</text>
        ${isNum(c.windDir) && html`<g class="needle" style="--deg:${c.windDir}deg"><path d="M60 88V36" /><path class="head" d="m60 92-8-14h16z"/><circle cx="60" cy="33" r="4"/></g>`}
      </svg>
    </div>`, true);
}

function sunCard({ days, tz }, s) {
  const { sunrise, sunset } = days[0];
  if (!sunrise || !sunset || sunset <= sunrise) return card('sun', icons.sunset, 'Sunrise and sunset', html`<p class="note">The sun does not rise and set here today.</p>`, true);
  const progress = (Date.now() / 1000 - sunrise) / (sunset - sunrise);
  const up = progress >= 0 && progress <= 1;
  // The sun rides the same quadratic curve that is drawn: x is linear in time, y peaks at noon.
  const x = 20 + clamp(progress, 0, 1) * 260;
  const p = clamp(progress, 0, 1);
  const y = 84 - 4 * p * (1 - p) * 66;
  const left = sunset - Date.now() / 1000;
  return card('sun', icons.sunset, 'Sunrise and sunset', html`
    <svg class="sun-arc" viewBox="0 0 300 100" role="img" aria-label="${up ? `${Math.round(p * 100)} percent of daylight has passed` : 'The sun is down'}">
      <defs><clipPath id="sun-done"><rect x="0" y="0" width="${up ? x : progress > 1 ? 300 : 0}" height="100"/></clipPath></defs>
      <path class="track" d="M20 84Q150 -48 280 84"/><path class="done" clip-path="url(#sun-done)" d="M20 84Q150 -48 280 84"/>
      <line x1="4" y1="84" x2="296" y2="84"/>${up && html`<circle class="glow" cx="${x}" cy="${y}" r="13"/><circle cx="${x}" cy="${y}" r="7"/>`}
    </svg>
    <dl class="sun-times"><div><dt>Sunrise</dt><dd>${f.time(sunrise, tz, s)}</dd></div>
      <div><dt>${up ? 'Daylight left' : 'Day length'}</dt><dd>${f.duration(up ? left : sunset - sunrise)}</dd></div>
      <div><dt>Sunset</dt><dd>${f.time(sunset, tz, s)}</dd></div></dl>`, true);
}

function pressureCard({ current: c, ahead }) {
  const turn = clamp(((c.pressure ?? 1013) - 970) / 80, 0, 1) * 240 - 120;
  return card('pressure', icons.gauge, 'Pressure', html`
    <svg class="dial" viewBox="0 0 120 84" aria-hidden="true"><path class="track" pathLength="100" d="M21.900 78A44 44 0 1 1 98.100 78"/>
      ${isNum(c.pressure) && html`<g class="hand" style="--deg:${turn}deg"><path d="M60 12v12"/></g>`}</svg>
    <p class="value dial-value">${isNum(c.pressure) ? Math.round(c.pressure) : f.EMPTY}<small>hPa</small></p>
    <p class="note">${w.pressureTrend(ahead)}</p>`);
}

function airCard(air) {
  if (air === undefined) return card('air', icons.air, 'Air quality', html`<i class="sk sk-line"></i><i class="sk sk-line"></i>`, true);
  if (air === null) return card('air', icons.air, 'Air quality', html`<p class="value">${f.EMPTY}</p><p class="note">No air quality data for this place right now.</p>`, true);
  const parts = [['PM2.5', air.pm25], ['PM10', air.pm10], ['Ozone', air.ozone], ['NO₂', air.no2]];
  return card('air', icons.air, 'Air quality', html`
    <p class="value">${Math.round(air.aqi)}<small>${w.aqiLevel(air.aqi)}</small></p>${scale(air.aqi, 100, 'air')}
    <dl class="parts">${parts.map(([name, v]) => html`<div><dt>${name}</dt><dd>${isNum(v) ? Math.round(v) : f.EMPTY}</dd></div>`)}</dl>
    <p class="fine">European index, lower is better. Pollutants in µg/m³.</p>`, true);
}

export function renderDetails() {
  const el = $('#details');
  const { weather, air, settings: s, status } = state;
  el.hidden = status === 'error';
  el.classList.toggle('no-air', !s.airQuality);
  if (!weather) { render(el, Array.from({ length: 6 }, (_, i) => html`<div class="card sk-card ${i % 4 ? '' : 'is-wide'}"><i class="sk sk-line"></i><i class="sk sk-line"></i></div>`)); return; }
  const { current: c, ahead, days } = weather;
  const now = ahead[0] ?? {};
  const today = days[0];
  render(el, [
    windCard(weather, s),
    card('uv', icons.sun, 'UV index', html`<p class="value">${isNum(now.uv) ? Math.round(now.uv) : f.EMPTY}<small>${w.uvLevel(now.uv)}</small></p>${scale(now.uv, 11, 'uv')}
      <p class="note">Peaks at ${isNum(today.uv) ? Math.round(today.uv) : f.EMPTY} today</p>`),
    pressureCard(weather),
    sunCard(weather, s),
    card('humidity', art('humidity'), 'Humidity', html`<p class="value">${f.percent(c.humidity)}</p><p class="note">Dew point ${f.temp(now.dew, s)}. ${w.dewLevel(now.dew)}</p>`),
    card('visibility', icons.eye, 'Visibility', html`<p class="value">${f.distance(now.visibility, s)}</p><p class="note">${w.visibilityLevel(now.visibility)}</p>`),
    card('cloud', icons.cloud, 'Cloud cover', html`<p class="value">${f.percent(c.cloud)}</p><div class="meter" aria-hidden="true"><i style="width:${c.cloud ?? 0}%"></i></div><p class="note">${w.cloudLevel(c.cloud)}</p>`),
    card('rain', icons.drop, 'Rain and snow', html`<p class="value">${f.percent(today.rainChance)}</p><p class="note">Highest chance today. ${f.rain(today.precip, s)} expected in total</p>`),
    s.airQuality ? airCard(air) : '',
  ]);
}
