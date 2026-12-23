/** The next 24 hours as one scrolling strip with a continuous temperature line. */
import { state } from '../store.js';
import { condition } from '../weather.js';
import { $, html, isNum, prefersReducedMotion, render } from '../util.js';
import { icons } from '../icons.js';
import { smoothPath } from './chart.js';
import * as f from '../format.js';

const COL = 78;
const PLOT = 84;
const PAD_TOP = 34;
const PAD_BOTTOM = 14;

export function renderHourly() {
  const el = $('#hourly');
  const { weather, settings: s, status } = state;
  el.hidden = status === 'error';
  if (!weather) {
    render(el, html`<div class="card-head"><h2>Next 24 hours</h2></div><div class="sk-row">${Array.from({ length: 12 }, () => html`<i class="sk"></i>`)}</div>`);
    return;
  }
  const keep = $('.hour-scroll', el)?.scrollLeft ?? 0;
  const hours = weather.ahead.slice(0, 24);
  const temps = hours.map((h) => h.temp).filter(isNum);
  const lo = Math.min(...temps);
  const span = Math.max(Math.max(...temps) - lo, 3);
  const y = (t) => PAD_TOP + (1 - (t - lo) / span) * (PLOT - PAD_TOP - PAD_BOTTOM);
  const points = hours.flatMap((h, i) => (isNum(h.temp) ? [[i * COL + COL / 2, Number(y(h.temp).toFixed(1))]] : []));
  const width = hours.length * COL;
  const line = smoothPath(points);

  render(el, html`
    <div class="card-head"><h2>Next 24 hours</h2>
      <div class="scroll-btns"><button class="icon-btn" type="button" data-scroll="-1" aria-label="Earlier hours">${icons.left}</button>
      <button class="icon-btn" type="button" data-scroll="1" aria-label="Later hours">${icons.right}</button></div></div>
    <div class="hour-scroll" tabindex="0" role="group" aria-label="Hourly forecast, scrolls sideways">
      <ol class="hours" style="width:${width}px;--col:${COL}px;--plot:${PLOT}px">
        <svg class="hour-line" width="${width}" height="${PLOT}" aria-hidden="true">
          ${points.length > 1 && html`<path class="area" d="${line}L${points.at(-1)[0]} ${PLOT}L${points[0][0]} ${PLOT}Z"/><path class="line" pathLength="1" d="${line}"/>`}
          ${points.map(([x, py], i) => html`<circle cx="${x}" cy="${py}" r="${i ? 3 : 5}"/>`)}
        </svg>
        ${hours.map((h, i) => {
    const cond = condition(h.code, h.isDay !== 0);
    const newDay = i > 0 && f.weekday(h.t, weather.tz) !== f.weekday(hours[i - 1].t, weather.tz);
    return html`<li class="${newDay ? 'new-day' : ''}">
          <span class="hour-time">${i === 0 ? 'Now' : newDay ? f.weekday(h.t, weather.tz, 'short') : f.hour(h.t, weather.tz, s)}</span>
          <img src="${cond.src}" alt="${cond.label}" title="${cond.label}" width="42" height="42">
          <span class="hour-plot"><b style="top:${isNum(h.temp) ? y(h.temp) - 32 : 20}px">${f.temp(h.temp, s)}</b></span>
          <span class="hour-rain" data-wet="${h.rainChance >= 30}">${icons.drop}<span class="sr">Rain chance </span>${f.percent(h.rainChance)}</span>
          <span class="hour-wind"><span class="arrow" style="rotate:${h.windDir ?? 0}deg">${icons.windArrow}</span><span class="sr">Wind from ${f.compass(h.windDir)} </span>${f.wind(h.wind, s)}</span>
        </li>`;
  })}
      </ol>
    </div>`);

  const scroller = $('.hour-scroll', el);
  const [back, forward] = el.querySelectorAll('[data-scroll]');
  const sync = () => {
    back.disabled = scroller.scrollLeft < 4;
    forward.disabled = scroller.scrollLeft > scroller.scrollWidth - scroller.clientWidth - 4;
  };
  scroller.scrollLeft = keep;
  scroller.addEventListener('scroll', sync, { passive: true });
  [back, forward].forEach((btn) => btn.addEventListener('click', () => scroller.scrollBy({
    left: Number(btn.dataset.scroll) * scroller.clientWidth * 0.7, behavior: prefersReducedMotion() ? 'auto' : 'smooth',
  })));
  sync();
}
