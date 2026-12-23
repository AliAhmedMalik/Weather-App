/** Thin line icons drawn to sit beside the original humidity and wind artwork. */
import { html } from './util.js';

const svg = (body) => html`<svg viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;

export const icons = {
  star: svg(html`<path d="m12 3.500 2.600 5.400 5.900.8-4.300 4.100 1 5.900-5.200-2.800-5.200 2.800 1-5.900L3.500 9.700l5.900-.8z"/>`),
  sun: svg(html`<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600 7 7M17 17l1.400 1.400M18.400 5.600 17 7M7 17l-1.400 1.400"/>`),
  moon: svg(html`<path d="M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500z"/>`),
  sunset: svg(html`<path d="M3 18h18M7 18a5 5 0 0 1 10 0M12 4v5M9.500 6.800 12 9.300l2.500-2.500M4.500 11.500l1.500 1M19.500 11.500l-1.500 1"/>`),
  pin: svg(html`<path d="M12 21s7-6.200 7-11.500a7 7 0 0 0-14 0C5 14.800 12 21 12 21z"/><circle cx="12" cy="9.500" r="2.500"/>`),
  clock: svg(html`<circle cx="12" cy="12" r="8.500"/><path d="M12 7v5l3.500 2"/>`),
  close: svg(html`<path d="m6 6 12 12M18 6 6 18"/>`),
  left: svg(html`<path d="m14.500 5-7 7 7 7"/>`),
  right: svg(html`<path d="m9.500 5 7 7-7 7"/>`),
  play: svg(html`<path d="M8 5v14l11-7z"/>`),
  pause: svg(html`<path d="M8.500 5v14M15.500 5v14"/>`),
  warning: svg(html`<path d="M12 4 2.800 19.500h18.400zM12 10v4.500M12 17v.01"/>`),
  eye: svg(html`<path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="3"/>`),
  cloud: svg(html`<path d="M7 18.500a4.300 4.300 0 0 1-.5-8.600 6 6 0 0 1 11.500 1 3.900 3.900 0 0 1-.5 7.600z"/>`),
  drop: svg(html`<path d="M12 3.500s6 6.500 6 10.700a6 6 0 0 1-12 0C6 10 12 3.500 12 3.500z"/>`),
  gauge: svg(html`<path d="M4.500 17.500a9 9 0 1 1 15 0M12 13.500l4-5"/><circle cx="12" cy="14" r="1.200"/>`),
  air: svg(html`<circle cx="7" cy="8" r="2.500"/><circle cx="16" cy="6.500" r="1.500"/><circle cx="15.500" cy="14.500" r="3.500"/><circle cx="7" cy="17" r="1.500"/>`),
  thermometer: svg(html`<path d="M14 14.200V6a2 2 0 0 0-4 0v8.200a4 4 0 1 0 4 0zM12 10v7"/>`),
  windArrow: svg(html`<path d="M12 3v18M12 21l-5-6M12 21l5-6"/>`),
};

/** The original PNG artwork, reused as an inline icon. */
export const art = (name) => html`<img class="art" src="Images/${name}.png" alt="" width="22" height="22">`;
