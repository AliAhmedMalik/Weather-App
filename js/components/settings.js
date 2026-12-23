/** Settings dialog. Changes apply immediately and are remembered. */
import { state, updateSettings } from '../store.js';
import { $, html, render } from '../util.js';
import { icons } from '../icons.js';

const CHOICES = [
  ['theme', 'Theme', [['dark', 'Dark'], ['light', 'Light'], ['system', 'Match device']]],
  ['temp', 'Temperature and rain', [['c', '°C, mm'], ['f', '°F, in']]],
  ['wind', 'Wind speed', [['kmh', 'km/h'], ['mph', 'mph'], ['ms', 'm/s'], ['kn', 'knots']]],
  ['clock', 'Clock', [['24', '24-hour'], ['12', '12-hour']]],
  ['start', 'When the app opens, show', [['last', 'Last city'], ['here', 'My location']]],
];
const SWITCHES = [
  ['effects', 'Animated weather', 'Rain, snow, mist and stars over the skyline'],
  ['airQuality', 'Air quality', 'Show the air quality card on Today'],
  ['outlook', 'Weekly charts', 'Show temperature and rain charts on Forecast'],
];

export function mountSettings() {
  const dialog = $('#settings');
  render(dialog, html`<form method="dialog">
    <header><h2 id="settings-title">Settings</h2><button class="icon-btn" aria-label="Close settings">${icons.close}</button></header>
    ${CHOICES.map(([key, label, options]) => html`<fieldset><legend>${label}</legend><div class="segmented">
      ${options.map(([value, text]) => html`<label><input type="radio" name="${key}" value="${value}"><span>${text}</span></label>`)}</div></fieldset>`)}
    <div class="switches">${SWITCHES.map(([key, label, hint]) => html`<label class="switch"><span><b>${label}</b><small>${hint}</small></span><input type="checkbox" role="switch" name="${key}"><i></i></label>`)}</div>
  </form>`);
  const form = $('form', dialog);
  form.addEventListener('change', ({ target }) => updateSettings({ [target.name]: target.type === 'checkbox' ? target.checked : target.value }));
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  $('#settings-btn').addEventListener('click', () => {
    for (const [key, value] of Object.entries(state.settings)) {
      const field = form.elements[key];
      if (!field) continue;
      if (field.type === 'checkbox') field.checked = value; else field.value = value;
    }
    dialog.showModal();
  });
}
