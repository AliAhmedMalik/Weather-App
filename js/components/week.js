/** Seven days with range bars on one shared temperature scale. Used on Today and Forecast. */
import { state } from '../store.js';
import { condition } from '../weather.js';
import { clamp, html, isNum, render } from '../util.js';
import { icons } from '../icons.js';
import * as f from '../format.js';

export function renderWeek(el, { selected = null } = {}) {
  const { weather, settings: s, status } = state;
  el.hidden = status === 'error';
  if (!weather) {
    render(el, html`<div class="card-head"><h2>7-day forecast</h2></div>${Array.from({ length: 7 }, () => html`<i class="sk sk-line"></i>`)}`);
    return;
  }
  const { days, current, tz } = weather;
  const lo = Math.min(...days.map((d) => d.min).filter(isNum));
  const hi = Math.max(...days.map((d) => d.max).filter(isNum));
  const pos = (t) => clamp(((t - lo) / Math.max(hi - lo, 1)) * 100, 0, 100);

  render(el, html`
    <div class="card-head"><h2>7-day forecast</h2></div>
    <ol class="days">${days.map((d, i) => {
    const cond = condition(d.code);
    const known = isNum(d.min) && isNum(d.max);
    return html`<li><button type="button" class="day" data-day="${i}" ${selected !== null && html`aria-pressed="${selected === i}"`}>
        <span class="day-name"><b>${f.dayName(d.t, tz, i)}</b><small>${f.shortDate(d.t, tz)}</small></span>
        <img src="${cond.src}" alt="${cond.label}" title="${cond.label}" width="38" height="38">
        <span class="day-rain" data-wet="${d.rainChance >= 30}">${icons.drop}<span class="sr">Rain chance </span>${f.percent(d.rainChance)}</span>
        <span class="day-min"><span class="sr">Low </span>${f.temp(d.min, s)}</span>
        <span class="day-bar">${known && html`<i style="left:${pos(d.min)}%;right:${100 - pos(d.max)}%"></i>`}${i === 0 && isNum(current.temp) && html`<em style="left:${pos(current.temp)}%"></em>`}</span>
        <span class="day-max"><span class="sr">High </span>${f.temp(d.max, s)}</span>
      </button></li>`;
  })}</ol>`);
}
