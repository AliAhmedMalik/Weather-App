/** Official alerts where a public feed exists, plus clearly separated forecast notes. */
import { state } from '../store.js';
import { forecastNotes } from '../weather.js';
import { $, html, render } from '../util.js';
import { icons } from '../icons.js';
import * as f from '../format.js';

const NOTE_ICONS = { storm: icons.warning, rain: icons.drop, wind: icons.air, heat: icons.thermometer, cold: icons.thermometer };

export function renderAlerts() {
  const el = $('#alerts');
  const { weather, alerts, settings: s } = state;
  if (!weather) { render(el, ''); return; }
  const day = (t) => `${f.weekday(t, weather.tz)} ${f.time(t, weather.tz, s)}`;
  const official = (alerts?.items ?? []).map((a) => html`
    <details class="alert alert-${a.severity.toLowerCase()}">
      <summary>${icons.warning}<span><b>${a.title}</b><small>${a.severity === 'Unknown' ? 'Official alert' : `Severity: ${a.severity.toLowerCase()}`}${a.until && `, until ${day(a.until)}`}</small></span></summary>
      <div class="alert-body"><p>${a.text}</p>${a.advice && html`<h4>What to do</h4><p>${a.advice}</p>`}<p class="fine">Issued by ${a.sender ?? 'the National Weather Service'}</p></div>
    </details>`);
  const notes = forecastNotes(weather.ahead, weather.tz, s);
  const coverage = alerts === null
    ? 'Official alerts could not be checked just now.'
    : alerts?.covered === false && html`These come from the forecast and are not official warnings. For those, see your <a href="https://severeweather.wmo.int/" target="_blank" rel="noopener">national weather service</a>.`;
  render(el, (official.length > 0 || notes.length > 0 || alerts === null) && html`
    <section class="alerts" aria-label="Weather alerts">
      ${official}
      ${notes.length > 0 && html`<ul class="notes">${notes.map((n) => html`<li>${NOTE_ICONS[n.kind]}<span><b>${n.title}</b>${n.text}</span></li>`)}</ul>`}
      ${(coverage || notes.length > 0) && html`<p class="fine">${coverage || 'Notes marked “in the forecast” are read from the forecast and are not official warnings.'}</p>`}
    </section>`);
}
