/** Forecast page: pick a day on the left, read its hours on the right, then the week in charts. */
import { state } from '../store.js';
import { condition, uvLevel } from '../weather.js';
import { $, html, render } from '../util.js';
import { drawChart } from './chart.js';
import { renderWeek } from './week.js';
import * as f from '../format.js';

const METRICS = {
  temp: { tab: 'Temperature', type: 'line', color: 'var(--c-warm)', value: (h, s) => f.toTemp(h.temp, s), format: (n) => `${Math.round(n) || 0}°` },
  rain: { tab: 'Rain chance', type: 'column', color: 'var(--c-rain)', value: (h) => h.rainChance, format: (n) => `${Math.round(n)}%`, min: 0, max: 100 },
  wind: { tab: 'Wind', type: 'line', color: 'var(--c-wind)', value: (h, s) => f.toWind(h.wind, s), format: (n, s) => `${Math.round(n)} ${f.windUnit(s)}`, axis: (n) => String(n), min: 0 },
  humidity: { tab: 'Humidity', type: 'line', color: 'var(--c-humid)', value: (h) => h.humidity, format: (n) => `${Math.round(n)}%`, min: 0, max: 100 },
};
let metric = 'temp';

export function mountForecast() {
  const root = $('#view-forecast');
  render(root, html`
    <h1 class="page-title" id="forecast-title"></h1>
    <div class="forecast-grid">
      <section class="card week" id="forecast-week" aria-label="Choose a day"></section>
      <section class="card day-panel" aria-label="Selected day">
        <div id="day-summary"></div>
        <div class="tabs" role="group" aria-label="Chart shows">${Object.entries(METRICS).map(([key, m]) => html`<button type="button" data-metric="${key}" aria-pressed="${key === metric}">${m.tab}</button>`)}</div>
        <div class="chart-box" id="day-chart"></div>
      </section>
    </div>
    <div class="week-charts" id="week-charts">
      <section class="card"><div class="card-head"><h2>Highs and lows this week</h2></div><div class="chart-box" id="week-temp"></div></section>
      <section class="card"><div class="card-head"><h2>Rain and snow this week</h2></div><div class="chart-box" id="week-rain"></div></section>
    </div>`);
  $('.tabs', root).addEventListener('click', (e) => {
    const next = e.target.closest('[data-metric]')?.dataset.metric;
    if (!next || next === metric) return;
    metric = next;
    root.querySelectorAll('[data-metric]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.metric === metric)));
    renderDay();
  });
}

function renderDay() {
  const { weather, settings: s, day } = state;
  const d = weather.days[day];
  if (!d) return;
  const { tz } = weather;
  const hours = weather.hoursOfDay(day);
  const cond = condition(d.code);
  render($('#day-summary'), html`<div class="day-summary">
    <img src="${cond.src}" alt="" width="84" height="84">
    <div><h2>${day === 0 ? 'Today' : f.fullDate(d.t, tz)}</h2><p>${cond.label}</p></div>
    <p class="day-temps"><b>${f.temp(d.max, s)}</b><span>${f.temp(d.min, s)}</span></p></div>
    <dl class="facts">
      <div><dt>Rain chance</dt><dd>${f.percent(d.rainChance)}</dd></div><div><dt>Rain and snow</dt><dd>${f.rain(d.precip, s)}</dd></div>
      <div><dt>Wind up to</dt><dd>${f.wind(d.wind, s)}</dd></div><div><dt>UV peak</dt><dd>${d.uv === null ? f.EMPTY : `${Math.round(d.uv)}, ${uvLevel(d.uv).toLowerCase()}`}</dd></div>
      <div><dt>Sunrise</dt><dd>${f.time(d.sunrise, tz, s)}</dd></div><div><dt>Sunset</dt><dd>${f.time(d.sunset, tz, s)}</dd></div>
    </dl>`);
  const m = METRICS[metric];
  drawChart($('#day-chart'), {
    title: `${m.tab} by hour, ${f.dayName(d.t, tz, day)}`,
    labels: hours.map((h) => f.hour(h.t, tz, s)),
    type: m.type,
    series: [{ name: m.tab, color: m.color, values: hours.map((h) => m.value(h, s)) }],
    format: (n) => m.format(n, s),
    axis: m.axis,
    min: m.min,
    max: m.max,
    minStep: 1,
  });
}

export function renderForecast() {
  const { weather, settings: s, place, status, error } = state;
  $('#forecast-title').textContent = place ? `${place.name}, next 7 days` : 'Forecast';
  renderWeek($('#forecast-week'), { selected: state.day });
  const panel = $('.day-panel');
  const charts = $('#week-charts');
  panel.classList.toggle('is-loading', !weather);
  charts.hidden = !weather || !s.outlook;
  $('.tabs', panel).hidden = !weather;
  if (!weather) {
    $('#day-chart').replaceChildren();
    render($('#day-summary'), status === 'error'
      ? html`<div class="empty"><h2>No forecast to show</h2><p>${error}</p><button class="btn" type="button" data-act="retry">Try again</button></div>`
      : html`<i class="sk" style="height:84px"></i><i class="sk" style="height:300px"></i>`);
    return;
  }
  renderDay();
  if (!s.outlook) return;
  const labels = weather.days.map((d, i) => (i === 0 ? 'Today' : f.weekday(d.t, weather.tz, 'short')));
  const tipLabels = weather.days.map((d, i) => f.dayName(d.t, weather.tz, i));
  drawChart($('#week-temp'), {
    title: 'High and low temperature by day', labels, tipLabels, type: 'line', minStep: 1, format: (n) => `${Math.round(n) || 0}°`,
    series: [
      { name: 'High', color: 'var(--c-warm)', values: weather.days.map((d) => f.toTemp(d.max, s)) },
      { name: 'Low', color: 'var(--c-rain)', values: weather.days.map((d) => f.toTemp(d.min, s)) },
    ],
  });
  const inches = s.temp === 'f';
  drawChart($('#week-rain'), {
    title: 'Total rain and snow by day', labels, tipLabels, type: 'column', min: 0, format: (n) => `${Number(n.toFixed(inches ? 2 : 1))} ${inches ? 'in' : 'mm'}`,
    axis: (n) => String(n),
    series: [{ name: 'Rain and snow', color: 'var(--c-rain)', values: weather.days.map((d) => (d.precip === null ? null : inches ? d.precip / 25.4 : d.precip)) }],
  });
}
