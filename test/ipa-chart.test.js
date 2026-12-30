import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../ipa-chart.js';

const onChart = [
  ...C.PULMONIC.flatMap(([, cells]) => cells.flatMap(([a, b]) => [a, b])), ...C.NON_PULMONIC.flatMap(([, list]) => list.map(x => x[0])),
  ...C.OTHER.map(x => x[0]), ...C.VOWEL_SPOTS.flatMap(x => x[0]), ...C.SUPRASEGMENTALS.map(x => x[0]), ...C.DIACRITIC_KEYS.map(x => x[0]),
  ...C.TONES.flatMap(([, list]) => list.map(x => x[0])),
].filter(Boolean);

test('every row of consonants fills the eleven places', () => {
  for (const [manner, cells] of C.PULMONIC) assert.equal(cells.reduce((n, c) => n + c[2], 0), C.PLACES.length, manner);
});

test('every symbol a plain keyboard lacks has a shortcut', () => {
  for (const s of onChart.filter(s => [...s].length === 1 && s.codePointAt(0) > 127)) assert.ok(C.shortcutFor(s), `${s} U+${s.codePointAt(0).toString(16)}`);
});

test('no symbol has two shortcuts, and each shortcut is on the chart', () => {
  const all = Object.values(C.SHORTCUTS).flatMap(s => [...s]);
  assert.equal(new Set(all).size, all.length);
  for (const s of all) assert.ok(onChart.includes(s), s);
});

test('keys are read from the letter, or from the physical key on a Mac', () => {
  assert.equal(C.shortcutKey({ key: 'e', code: 'KeyE', shiftKey: false }), 'e');
  assert.equal(C.shortcutKey({ key: 'R', code: 'KeyR', shiftKey: true }), 'R');
  assert.equal(C.shortcutKey({ key: '´', code: 'KeyE', shiftKey: false }), 'e');
  assert.equal(C.shortcutKey({ key: '1', code: 'Digit1', shiftKey: false }), '1');
  assert.equal(C.shortcutKey({ key: 'ArrowLeft', code: 'ArrowLeft', shiftKey: false }), null);
});
