import assert from 'node:assert/strict';
import { calculateChart } from '../src/server/astro-engine.js';

const input = {
  date: '1990-05-15',
  time: '14:30',
  utcOffset: 5.5,
  latitude: 19.076,
  longitude: 72.8777,
  nodeType: 'true'
};

const chart = await calculateChart(input);
assert.equal(chart.positions.length, 12);
assert.equal(chart.positions[0].name, 'Sun');
assert.equal(chart.positions.find(planet => planet.name === 'Ketu').longitude,
  (chart.positions.find(planet => planet.name === 'Rahu').longitude + 180) % 360);
assert.equal(chart.houses.length, 12);
assert.equal(chart.dashas.length, 9);
assert.equal(chart.vargas.length, 16);
assert.ok(Number.isFinite(chart.ascendantLongitude));

await assert.rejects(
  calculateChart({ ...input, date: '1990-02-30' }),
  /real calendar date/
);
await assert.rejects(
  calculateChart({ ...input, latitude: 91 }),
  /Latitude/
);

console.log('Astrology engine tests passed.');
