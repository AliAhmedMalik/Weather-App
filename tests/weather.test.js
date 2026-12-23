import test from 'node:test';
import assert from 'node:assert/strict';
import * as f from '../js/format.js';
import { condition, forecastNotes, outlook } from '../js/weather.js';
import { fromNow, normalise } from '../js/api.js';
import { html } from '../js/util.js';

const metric = { temp: 'c', wind: 'kmh', clock: '24' };
const us = { temp: 'f', wind: 'mph', clock: '12' };
const hour = (i, extra = {}) => ({ t: 1700000000 + i * 3600, code: 1, precip: 0, rainChance: 0, feels: 15, gust: 10, ...extra });

test('converts units and never shows minus zero', () => {
  assert.equal(f.temp(-0.3, metric), '0°');
  assert.equal(f.temp(100, us), '212°');
  assert.equal(f.wind(100, us), '62 mph');
  assert.equal(f.rain(25.4, us), '1.00 in');
  assert.equal(f.distance(16093, us), '10 mi');
});

test('missing readings show a dash, not a number', () => {
  for (const out of [f.temp(null, metric), f.wind(undefined, metric), f.percent(null), f.rain(null, metric), f.time(null, 'UTC', metric)]) assert.equal(out, f.EMPTY);
});

test('formats time in the city, not on this computer', () => {
  assert.equal(f.time(1700000000, 'Asia/Tokyo', metric), '07:13');
  assert.equal(f.time(1700000000, 'America/New_York', metric), '17:13');
});

test('compass wraps around north', () => {
  assert.equal(f.compass(359), 'N');
  assert.equal(f.compass(225), 'SW');
});

test('night uses night artwork', () => {
  assert.equal(condition(0, true).src, 'Images/clear.png');
  assert.equal(condition(0, false).src, 'Images/clear-night.svg');
  assert.equal(condition(null).label, 'No description');
});

test('outlook names the change that is actually in the forecast', () => {
  const dry = Array.from({ length: 13 }, (_, i) => hour(i));
  assert.match(outlook(dry, 'UTC', metric), /Staying dry/);
  dry[4] = hour(4, { code: 71, precip: 1 });
  assert.match(outlook(dry, 'UTC', metric), /^Snow likely from about/);
});

test('forecast notes appear only when thresholds are crossed', () => {
  const calm = Array.from({ length: 48 }, (_, i) => hour(i));
  assert.deepEqual(forecastNotes(calm, 'UTC', metric), []);
  calm[10] = hour(10, { gust: 90, code: 95, feels: 40, precip: 40 });
  assert.deepEqual(forecastNotes(calm, 'UTC', metric).map((n) => n.kind), ['storm', 'rain', 'wind', 'heat']);
});

test('old hours and days are dropped from a saved forecast', () => {
  const day = 86400;
  const raw = { timezone: 'UTC', hourly: { time: Array.from({ length: 192 }, (_, i) => i * 3600) }, daily: { time: Array.from({ length: 8 }, (_, i) => i * day) } };
  const w = fromNow(normalise(raw), day + 5400);
  assert.equal(w.ahead[0].t, day + 3600);
  assert.equal(w.days[0].t, day);
  assert.equal(w.days.length, 7);
  assert.equal(w.hoursOfDay(0).length, 24);
});

test('html escapes values', () => {
  assert.equal(String(html`<b>${'<img onerror=x>'}</b>`), '<b>&lt;img onerror=x&gt;</b>');
});
