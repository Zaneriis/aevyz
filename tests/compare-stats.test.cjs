const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const ctx = vm.createContext({});
vm.runInContext(html.slice(html.indexOf('// COMPARE-START'), html.indexOf('// COMPARE-END')) + '\nthis.defaultCompare = defaultCompare; this.clipPoints = clipPoints; this.deltaPoints = deltaPoints; this.signed = signed;', ctx);
const { defaultCompare, clipPoints, deltaPoints, signed } = ctx;

test('Léo est le joueur comparé par défaut (accents et casse ignorés)', () => {
  assert.equal(defaultCompare([{ id: 'a', name: 'Zed' }, { id: 'b', name: 'LÉO' }], 'a'), 'b');
  assert.equal(defaultCompare([{ id: 'b', name: 'leo' }], 'x'), 'b');
});
test('pas de Léo, ou Léo déjà affiché : aucun défaut', () => {
  assert.equal(defaultCompare([{ id: 'a', name: 'Zed' }], 'x'), null);
  assert.equal(defaultCompare([{ id: 'b', name: 'Léo' }], 'b'), null);
});
test('clipPoints garde la valeur en vigueur au début de la période', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(clipPoints([[1, 5], [10, 7], [20, null], [30, 9]], 15))), [[15, 7], [30, 9]]);
  assert.equal(clipPoints([[1, 5]], 0).length, 1);
});
test('deltaPoints : instants fusionnés, début quand les deux ont une valeur, négatifs ok', () => {
  const d = deltaPoints([[10, 5], [30, 8]], [[20, 7], [40, null], [50, 9]]);
  assert.deepEqual(JSON.parse(JSON.stringify(d)), [[20, -2], [30, 1], [50, -1]]);
  assert.equal(deltaPoints([[1, 1]], []).length, 0);
});
test('signed affiche le signe', () => {
  assert.equal(signed(3), '+3'); assert.equal(signed(-3), '−3'); assert.equal(signed(0), '0');
});
