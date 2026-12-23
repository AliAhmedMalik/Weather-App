/** Cities page: favorites as small weather cards, then a side-by-side comparison. */
import { getSummaries } from '../api.js';
import { SUGGESTED_PLACES, isFavorite, placeDetail, placeKey, samePlace, state } from '../store.js';
import { condition } from '../weather.js';
import { $, clamp, html, isNum, render } from '../util.js';
import { icons } from '../icons.js';
import * as f from '../format.js';

let request = 0;

export async function renderCities() {
  const root = $('#view-cities');
  const id = request += 1;
  const cities = state.favorites;
  const suggestions = SUGGESTED_PLACES.filter((p) => !isFavorite(p));
  let draw;

  if (!cities.length) {
    draw = () => render(root, html`<h1 class="page-title">Your cities</h1>
      <section class="card empty"><img src="Images/clouds.png" alt="" width="110" height="110"><h2>Keep the cities you care about here</h2>
        <p>Search for a city and tap the star beside its name, or start with one of these.</p>${addButtons(suggestions)}</section>`);
    draw();
    return;
  }

  draw = (data) => render(root, html`
    <h1 class="page-title">Your cities</h1>
    <div class="city-grid">${cities.map((p, i) => cityCard(p, data?.[i], data === null))}</div>
    ${cities.length > 1 && data && comparison(cities, data)}
    ${suggestions.length > 0 && html`<section class="add-more"><h2>Add another city</h2>${addButtons(suggestions)}</section>`}`);
  if (!root.querySelector('.city-grid')) draw(undefined);
  const data = await getSummaries(cities).catch(() => null);
  if (id === request) draw(data);
}

const addButtons = (places) => html`<div class="chips">${places.map((p) => html`<button class="chip" type="button" data-favorite="${JSON.stringify(p)}">${icons.star}${p.name}</button>`)}</div>`;

function cityCard(p, d, failed) {
  const s = state.settings;
  const cond = d && condition(d.code, d.isDay);
  return html`<article class="city-card" data-sky="${cond?.sky ?? 'clouds'}" data-time="${d?.isDay ? 'day' : 'night'}">
    <button class="city-open" type="button" data-place="${JSON.stringify(p)}" aria-label="Open ${p.name}"></button>
    <button class="icon-btn city-remove" type="button" data-favorite="${JSON.stringify(p)}" aria-label="Remove ${p.name} from favorites">${icons.close}</button>
    <h2>${p.name}</h2><p class="city-sub">${placeDetail(p)}</p>
    ${d ? html`<div class="city-now"><p>${f.temp(d.temp, s)}</p><img src="${cond.src}" alt="" width="84" height="84"></div>
      <p class="city-foot"><span>${cond.label}</span><span>${f.time(Date.now() / 1000, d.tz, s)}</span></p>`
    : failed || d === null ? html`<p class="city-failed">Weather unavailable right now.</p>` : html`<i class="sk" style="height:84px"></i>`}
    ${samePlace(p, state.place) && html`<span class="sr">Currently open</span>`}
  </article>`;
}

function comparison(cities, data) {
  const s = state.settings;
  const known = data.filter((d) => d && isNum(d.min) && isNum(d.max));
  if (!known.length) return '';
  const lo = Math.min(...known.map((d) => d.min));
  const hi = Math.max(...known.map((d) => d.max));
  const pos = (t) => clamp(((t - lo) / Math.max(hi - lo, 1)) * 100, 0, 100);
  return html`<section class="card compare"><div class="card-head"><h2>Compare today</h2></div>
    <div class="table-scroll" tabindex="0" role="group" aria-label="City comparison, scrolls sideways"><table>
      <thead><tr><th scope="col">City</th><th scope="col">Now</th><th scope="col" class="wide">Low to high</th><th scope="col">Feels like</th><th scope="col">Rain chance</th><th scope="col">Wind</th><th scope="col">Humidity</th></tr></thead>
      <tbody>${cities.map((p, i) => {
    const d = data[i];
    if (!d) return html`<tr><th scope="row">${p.name}</th><td colspan="6">Unavailable</td></tr>`;
    const cond = condition(d.code, d.isDay);
    return html`<tr data-key="${placeKey(p)}"><th scope="row"><img src="${cond.src}" alt="${cond.label}" width="30" height="30">${p.name}</th><td><b>${f.temp(d.temp, s)}</b></td>
          <td class="wide"><span class="range"><span>${f.temp(d.min, s)}</span><span class="day-bar"><i style="left:${pos(d.min)}%;right:${100 - pos(d.max)}%"></i>${isNum(d.temp) && html`<em style="left:${pos(d.temp)}%"></em>`}</span><span>${f.temp(d.max, s)}</span></span></td>
          <td>${f.temp(d.feels, s)}</td><td>${f.percent(d.rainChance)}</td><td>${f.wind(d.wind, s)} ${f.compass(d.windDir)}</td><td>${f.percent(d.humidity)}</td></tr>`;
  })}</tbody></table></div></section>`;
}
