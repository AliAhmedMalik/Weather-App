/** The first screen: the original weather card with local time and quick cities beside it. */
import { getSummaries } from '../api.js';
import { SUGGESTED_PLACES, isFavorite, placeDetail, samePlace, state } from '../store.js';
import { condition, outlook } from '../weather.js';
import { $, html, render } from '../util.js';
import { art, icons } from '../icons.js';
import * as f from '../format.js';

/** Falling parts of the rain, drizzle and snow artwork start at this height (in %). */
const FALL_LINE = { rain: 63, drizzle: 80, snow: 63 };

/** Large artwork. Precipitation icons are split in two so the drops can fall. */
export function bigIcon(cond) {
  const split = FALL_LINE[cond.icon];
  return html`<div class="big-icon is-${cond.icon}" style="--fall:${split ?? 100}%">
    <img src="${cond.src}" alt="" width="190" height="190">
    ${split && html`<img class="falling" src="${cond.src}" alt="" width="190" height="190">`}
  </div>`;
}

const skeleton = html`<div class="hero-skeleton" aria-label="Loading weather">
  <i class="sk" style="width:150px;height:150px;border-radius:50%"></i><i class="sk" style="width:180px;height:84px"></i>
  <i class="sk" style="width:220px;height:36px"></i><i class="sk" style="width:260px;height:20px"></i></div>`;

export function renderHero() {
  const el = $('#hero-weather');
  const { place, weather, settings: s, status, error } = state;
  if (status === 'error') {
    render(el, html`<div class="hero-error">${icons.warning}<h2>No weather for ${place.name}</h2><p>${error}</p>
      <button class="btn" type="button" data-act="retry">Try again</button></div>`);
    return;
  }
  if (!weather) { render(el, skeleton); return; }
  const { current: c, days } = weather;
  const cond = condition(c.code, c.isDay);
  const fav = isFavorite(place);
  render(el, html`
    ${bigIcon(cond)}
    <p class="hero-temp">${f.temp(c.temp, s).replace('°', '')}<sup>${f.tempUnit(s)}</sup></p>
    <h1 class="hero-city">${place.name}
      <button class="fav-btn" type="button" data-act="favorite" aria-pressed="${fav}" aria-label="${fav ? 'Remove from' : 'Add to'} favorites">${icons.star}</button></h1>
    <p class="hero-country">${placeDetail(place)}</p>
    <p class="hero-cond">${cond.label}</p>
    <p class="hero-range"><span>Feels like <b>${f.temp(c.feels, s)}</b></span><span>High <b>${f.temp(days[0]?.max, s)}</b></span><span>Low <b>${f.temp(days[0]?.min, s)}</b></span></p>
    <div class="hero-details">
      <div><img src="Images/humidity.png" alt="" width="40" height="33"><p><b>${f.percent(c.humidity)}</b>Humidity</p></div>
      <div><img src="Images/wind.png" alt="" width="40" height="40"><p><b>${f.wind(c.wind, s)}</b>Wind speed</p></div>
    </div>`);
}

export function renderClock() {
  const el = $('#hero-now');
  const { weather, settings: s, status } = state;
  if (!weather) {
    render(el, status === 'error' ? '' : html`<i class="sk" style="width:190px;height:64px"></i><i class="sk" style="width:230px;height:22px"></i>`);
    return;
  }
  const now = Date.now() / 1000;
  render(el, html`
    <p class="hero-time">${f.time(now, weather.tz, s)}</p>
    <p class="hero-date">${f.fullDate(now, weather.tz)}</p>
    <p class="hero-outlook">${outlook(weather.ahead, weather.tz, s)}</p>`);
}

let request = 0;

export async function renderQuickCities() {
  const el = $('#hero-cities');
  const own = state.favorites.length > 0;
  const places = (own ? state.favorites : SUGGESTED_PLACES).slice(0, 6);
  const draw = (data) => render(el, html`
    <h2>${own ? 'Favorites' : 'Popular cities'}</h2>
    <ul>${places.map((p, i) => {
    const d = data?.[i];
    const cond = d && condition(d.code, d.isDay);
    return html`<li><button type="button" class="quick" data-place="${JSON.stringify(p)}" aria-current="${samePlace(p, state.place)}">
        ${cond ? html`<img src="${cond.src}" alt="${cond.label}" width="34" height="34">` : data === undefined ? html`<i class="sk"></i>` : ""}
        <span>${p.name}</span><b>${d ? f.temp(d.temp, state.settings) : data === null ? f.EMPTY : ''}</b></button></li>`;
  })}</ul>
    ${!own && html`<p class="hint">${art('clear')} Tap the star beside a city to keep it here.</p>`}`);
  const id = request += 1;
  if (!el.children.length) draw(undefined);
  const data = await getSummaries(places).catch(() => null);
  if (id === request) draw(data);
}
