/** Small responsive SVG chart: lines or columns, crosshair tooltip, keyboard, table view. */
import { clamp, html, isNum, render } from '../util.js';

const HEIGHT = 250;
const M = { top: 20, right: 16, bottom: 30, left: 46 };

/** Smooth curve through evenly spaced points. Monotone cubic, so it never invents peaks between readings. */
export function smoothPath(points) {
  if (points.length < 2) return points.length ? `M${points[0].join(' ')}` : '';
  const slope = points.slice(1).map(([x, y], i) => (y - points[i][1]) / (x - points[i][0]));
  const tangent = points.map((_, i) => {
    if (i === 0) return slope[0];
    if (i === points.length - 1) return slope.at(-1);
    const [a, b] = [slope[i - 1], slope[i]];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  return points.slice(1).reduce((d, [x, y], i) => {
    const [px, py] = points[i];
    const third = (x - px) / 3;
    return `${d}C${[px + third, py + tangent[i] * third, x - third, y - tangent[i + 1] * third, x, y].map((n) => Number(n.toFixed(1))).join(' ')}`;
  }, `M${points[0].join(' ')}`);
}

function niceTicks(lo, hi, minStep, count = 4) {
  const raw = Math.max((hi - lo) / count, minStep) || 1;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((k) => k * pow).find((k) => k >= raw);
  const ticks = [];
  for (let v = Math.floor(lo / step) * step; v < hi + step * 0.999; v += step) ticks.push(Number(v.toFixed(6)));
  return ticks;
}

/** Column with a rounded top and a square base. */
const column = (x, y, w, h) => {
  const r = Math.min(4, h, w / 2);
  return `M${x} ${y + h}V${y + r}Q${x} ${y} ${x + r} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + r}V${y + h}Z`;
};

const observers = new WeakMap();

/**
 * @param el container
 * @param {{ title: string, labels: string[], tipLabels?: string[], type: 'line'|'column',
 *   series: { name: string, color: string, values: (number|null)[] }[], format: (n:number)=>string,
 *   axis?: (n:number)=>string, min?: number, max?: number, minStep?: number }} options
 */
export function drawChart(el, options) {
  observers.get(el)?.disconnect();
  let width = 0;
  const observer = new ResizeObserver(([entry]) => {
    const next = Math.round(entry.contentRect.width);
    if (next > 0 && next !== width) { const first = width === 0; width = next; paint(el, options, width, first); }
  });
  observer.observe(el);
  observers.set(el, observer);
}

function paint(el, { title, labels, tipLabels = labels, type, series, format, axis = format, min, max, minStep = 0 }, width, animate) {
  const all = series.flatMap((s) => s.values).filter(isNum);
  if (!all.length) { render(el, html`<p class="empty-line">No data for this period.</p>`); return; }
  let ticks = niceTicks(min ?? Math.min(...all), Math.max(max ?? Math.max(...all), (min ?? Math.min(...all)) + (minStep || 0.1)), minStep);
  if (isNum(max)) ticks = ticks.filter((t) => t <= max);
  const [lo, hi] = [ticks[0], ticks.at(-1)];
  const plotW = width - M.left - M.right;
  const plotH = HEIGHT - M.top - M.bottom;
  const band = plotW / labels.length;
  const x = (i) => M.left + band * (i + 0.5);
  const y = (v) => M.top + (1 - (v - lo) / (hi - lo)) * plotH;
  const every = Math.ceil(labels.length / Math.max(2, Math.floor(plotW / 58)));
  const barW = Math.min(24, Math.max(2, band - 2));
  const peak = series[0].values.reduce((best, v, i, list) => (isNum(v) && (best < 0 || v > list[best]) ? i : best), -1);

  const marks = series.map((s) => {
    if (type === 'column') return s.values.map((v, i) => isNum(v) && v > lo && html`<path class="bar" style="fill:${s.color};--i:${i}" d="${column(x(i) - barW / 2, y(v), barW, y(lo) - y(v))}"/>`);
    const points = s.values.flatMap((v, i) => (isNum(v) ? [[Number(x(i).toFixed(1)), Number(y(v).toFixed(1))]] : []));
    const d = smoothPath(points);
    return html`${series.length === 1 && html`<path class="area" style="fill:${s.color}" d="${d}L${points.at(-1)[0]} ${y(lo)}L${points[0][0]} ${y(lo)}Z"/>`}
      <path class="line" style="stroke:${s.color}" pathLength="1" d="${d}"/>${labels.length <= 8 && points.map(([px, py]) => html`<circle class="dot" cx="${px}" cy="${py}" r="4.5" style="fill:${s.color}"/>`)}`;
  });

  render(el, html`
    ${series.length > 1 && html`<ul class="legend">${series.map((s) => html`<li><i style="background:${s.color}"></i>${s.name}</li>`)}</ul>`}
    <div class="chart ${animate ? 'is-new' : ''}" tabindex="0" role="group" aria-label="${title}. Use the left and right arrow keys to read values.">
      <svg width="${width}" height="${HEIGHT}" aria-hidden="true">
        ${ticks.map((t) => html`<line class="grid" x1="${M.left}" x2="${width - M.right}" y1="${y(t)}" y2="${y(t)}"/><text class="tick" x="${M.left - 10}" y="${y(t) + 4}" text-anchor="end">${axis(t)}</text>`)}
        ${labels.map((l, i) => i % every === 0 && html`<text class="tick" x="${x(i)}" y="${HEIGHT - 8}" text-anchor="middle">${l}</text>`)}
        <line class="cross" y1="${M.top}" y2="${M.top + plotH}" visibility="hidden"/>
        ${marks}
        ${peak >= 0 && series[0].values[peak] > lo && html`<text class="peak" x="${clamp(x(peak), M.left + 18, width - M.right - 18)}" y="${y(series[0].values[peak]) - 9}" text-anchor="middle">${format(series[0].values[peak])}</text>`}
        ${series.map((s) => html`<circle class="focus" r="5" style="fill:${s.color}" visibility="hidden"/>`)}
      </svg>
      <div class="tip" role="status" hidden></div>
    </div>
    <details class="table-view"><summary>Show as a table</summary><div><table><thead><tr><th scope="col">When</th>${series.map((s) => html`<th scope="col">${s.name}</th>`)}</tr></thead>
      <tbody>${tipLabels.map((l, i) => html`<tr><th scope="row">${l}</th>${series.map((s) => html`<td>${isNum(s.values[i]) ? format(s.values[i]) : '–'}</td>`)}</tr>`)}</tbody></table></div></details>`);

  const chart = el.querySelector('.chart');
  const tip = el.querySelector('.tip');
  const cross = el.querySelector('.cross');
  const dots = [...el.querySelectorAll('.focus')];
  let index = -1;

  function point(i) {
    index = i;
    const on = i >= 0;
    tip.hidden = !on;
    cross.setAttribute('visibility', on ? 'visible' : 'hidden');
    chart.querySelectorAll('.bar').forEach((bar) => bar.classList.toggle('is-dim', on && Number(bar.style.getPropertyValue('--i')) !== i));
    dots.forEach((dot, k) => {
      const v = series[k].values[i];
      const visible = on && type === 'line' && isNum(v);
      dot.setAttribute('visibility', visible ? 'visible' : 'hidden');
      if (visible) { dot.setAttribute('cx', x(i)); dot.setAttribute('cy', y(v)); }
    });
    if (!on) return;
    cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i));
    render(tip, html`<span>${tipLabels[i]}</span>${series.map((s) => html`<b><i style="background:${s.color}"></i>${isNum(s.values[i]) ? format(s.values[i]) : '–'}${series.length > 1 && html`<small>${s.name}</small>`}</b>`)}`);
    const half = tip.offsetWidth / 2;
    tip.style.left = `${clamp(x(i), half + 2, width - half - 2)}px`;
  }

  const fromEvent = (e) => point(clamp(Math.floor((e.clientX - chart.getBoundingClientRect().left - M.left) / band), 0, labels.length - 1));
  chart.addEventListener('pointermove', fromEvent);
  chart.addEventListener('pointerdown', fromEvent);
  chart.addEventListener('pointerleave', () => point(-1));
  chart.addEventListener('blur', () => point(-1));
  chart.addEventListener('keydown', (e) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (step) { e.preventDefault(); point(index < 0 ? 0 : clamp(index + step, 0, labels.length - 1)); }
    if (e.key === 'Escape') point(-1);
  });
}
