const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const src = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
const ctx = vm.createContext({});
vm.runInContext(src.slice(src.indexOf('// PRESTIGE-START'), src.indexOf('// PRESTIGE-END')) + '\nthis.prestigeCycles = prestigeCycles; this.prestigeRoute = prestigeRoute; this.CRIT = PRESTIGE_CRITERIA;', ctx);
const { prestigeCycles, prestigeRoute, CRIT } = ctx;
const plain = x => JSON.parse(JSON.stringify(x));

test('aucun prestige : boosters depuis le début du jeu', () => {
  const c = prestigeCycles([{ at: 1, total: 100, opened: 10 }, { at: 2, total: 120, opened: 14 }]);
  assert.deepEqual([c.level, c.since, c.openedSince], [0, null, 14]);
});
test('chute de 80 % : nouveau cycle, boosters comptés depuis le relevé d\'avant', () => {
  const c = prestigeCycles([{ at: 1, total: 30000, opened: 50 }, { at: 2, total: 31000, opened: 52 }, { at: 3, total: 1200, opened: 53 }, { at: 4, total: 4000, opened: 60 }]);
  assert.deepEqual([c.level, c.since, c.openedSince], [1, 3, 8]);
  assert.deepEqual(plain(c.resets), [{ at: 3, before: 31000, after: 1200, opened: 52 }]);
});
test('chute moindre ou petite collection : pas de prestige', () => {
  assert.equal(prestigeCycles([{ at: 1, total: 30000, opened: 1 }, { at: 2, total: 10000, opened: 2 }]).level, 0);
  assert.equal(prestigeCycles([{ at: 1, total: 2999, opened: 1 }, { at: 2, total: 100, opened: 2 }]).level, 0, 'moins de 3 000 cartes avant la chute');
  assert.equal(prestigeCycles([{ at: 1, total: 3000, opened: 1 }, { at: 2, total: 600, opened: 2 }]).level, 1, '3 000 cartes pile : prestige');
});
test('chute d\'exactement 80 % : prestige (pas d\'erreur d\'arrondi)', () => {
  assert.equal(prestigeCycles([{ at: 1, total: 10000, opened: 1 }, { at: 2, total: 2000, opened: 2 }]).level, 1);
  assert.equal(prestigeCycles([{ at: 1, total: 10000, opened: 1 }, { at: 2, total: 2001, opened: 2 }]).level, 0);
  assert.equal(prestigeCycles([{ at: 1, total: 31000, opened: 1 }, { at: 2, total: 6200, opened: 2 }]).level, 1);
});
test('deux prestiges, pic remis à zéro après chacun', () => {
  const c = prestigeCycles([{ at: 1, total: 20000, opened: 10 }, { at: 2, total: 500, opened: 11 }, { at: 3, total: 25000, opened: 40 }, { at: 4, total: 3000, opened: 41 }, { at: 5, total: 3500, opened: 45 }]);
  assert.deepEqual([c.level, c.since, c.openedSince], [2, 4, 5]);
});
test('pas de relevé : rien de connu', () => {
  assert.deepEqual(plain(prestigeCycles([])), { level: 0, since: null, resets: [], opened: null, openedSince: null });
});
test('chute des cartes uniques seule (doublons vendus) : pas de prestige, on suit le total', () => {
  assert.equal(prestigeCycles([{ at: 1, total: 5000, uniq: 300, opened: 1 }, { at: 2, total: 4500, uniq: 30, opened: 2 }]).level, 0);
});
test('route : rien sans conditions connues, sinon chaque condition avec le compte du joueur', () => {
  const saved = CRIT.splice(0);
  assert.equal(prestigeRoute(1, [1, 2, 3, 4, 5, 6], 10), null);
  CRIT.push({ key: 0, need: 5 }, { key: 5, need: 6 }, { key: 'opened', need: 20 });
  const r = plain(prestigeRoute(1, [10, 0, 0, 0, 0, 3], 25));
  assert.deepEqual([r.target, r.done, r.conds.map(c => c.ok)], [2, 2, [true, false, true]]);
  assert.equal(plain(prestigeRoute(1, null, null)).done, 0, 'collection pas lue : rien de rempli');
  assert.equal(plain(prestigeRoute(4, [10, 0, 0, 0, 0, 3], 25)).target, 5, 'mêmes conditions à chaque niveau');
  CRIT.splice(0, CRIT.length, ...saved);
});
test('seuils de Léo : 7 conditions, Mythiques Alternatives absentes', () => {
  const r = plain(prestigeRoute(1, [606, 362, 432, 151, 368, 106], 325));
  assert.deepEqual([r.conds.length, r.done, r.conds.map(c => c.key)], [7, 2, [0, 1, 2, 3, 4, 5, 'opened']]);
});
test('raretés lues avant le dernier prestige : conditions de rareté non remplies, boosters comptés', () => {
  const r = plain(prestigeRoute(1, [1600, 1300, 1400, 600, 100, 20], 1500, true));
  assert.deepEqual([r.done, r.conds.map(c => c.ok)], [1, [false, false, false, false, false, false, true]]);
  assert.equal(plain(prestigeRoute(1, [1600, 1300, 1400, 600, 100, 20], 1500)).done, 7);
});
