const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const src = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
const ctx = vm.createContext({});
vm.runInContext(src.slice(src.indexOf('// PRESTIGE-START'), src.indexOf('// PRESTIGE-END')) + '\nthis.prestigeCycles = prestigeCycles;', ctx);
const { prestigeCycles } = ctx;
const plain = x => JSON.parse(JSON.stringify(x));

test('aucun prestige : boosters depuis le début du jeu', () => {
  const c = prestigeCycles([{ at: 1, uniq: 100, opened: 10 }, { at: 2, uniq: 120, opened: 14 }]);
  assert.deepEqual([c.level, c.since, c.openedSince], [0, null, 14]);
});
test('chute de 80 % : nouveau cycle, boosters comptés depuis le relevé d\'avant', () => {
  const c = prestigeCycles([{ at: 1, uniq: 300, opened: 50 }, { at: 2, uniq: 310, opened: 52 }, { at: 3, uniq: 12, opened: 53 }, { at: 4, uniq: 40, opened: 60 }]);
  assert.deepEqual([c.level, c.since, c.openedSince], [1, 3, 8]);
  assert.deepEqual(plain(c.resets), [{ at: 3, before: 310, after: 12, opened: 52 }]);
});
test('chute moindre ou petite collection : pas de prestige', () => {
  assert.equal(prestigeCycles([{ at: 1, uniq: 300, opened: 1 }, { at: 2, uniq: 100, opened: 2 }]).level, 0);
  assert.equal(prestigeCycles([{ at: 1, uniq: 10, opened: 1 }, { at: 2, uniq: 1, opened: 2 }]).level, 0);
});
test('chute d\'exactement 80 % : prestige (pas d\'erreur d\'arrondi)', () => {
  assert.equal(prestigeCycles([{ at: 1, uniq: 100, opened: 1 }, { at: 2, uniq: 20, opened: 2 }]).level, 1);
  assert.equal(prestigeCycles([{ at: 1, uniq: 100, opened: 1 }, { at: 2, uniq: 21, opened: 2 }]).level, 0);
  assert.equal(prestigeCycles([{ at: 1, uniq: 310, opened: 1 }, { at: 2, uniq: 62, opened: 2 }]).level, 1);
});
test('deux prestiges, pic remis à zéro après chacun', () => {
  const c = prestigeCycles([{ at: 1, uniq: 200, opened: 10 }, { at: 2, uniq: 5, opened: 11 }, { at: 3, uniq: 250, opened: 40 }, { at: 4, uniq: 30, opened: 41 }, { at: 5, uniq: 35, opened: 45 }]);
  assert.deepEqual([c.level, c.since, c.openedSince], [2, 4, 5]);
});
test('pas de relevé : rien de connu', () => {
  assert.deepEqual(plain(prestigeCycles([])), { level: 0, since: null, resets: [], opened: null, openedSince: null });
});
