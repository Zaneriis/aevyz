const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

function loadTradeOffers(cards) {
  const source = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
  const modesStart = source.indexOf('const TRADE_MODES = ');
  const modesEnd = source.indexOf(';', modesStart);
  const fnStart = source.indexOf('function tradeOffers(');
  const fnEnd = source.indexOf('\n// Taille de l\'échange maximum', fnStart);
  assert.ok(modesStart >= 0 && modesEnd > modesStart, 'TRADE_MODES declaration exists');
  assert.ok(fnStart >= 0 && fnEnd > fnStart, 'tradeOffers function exists');

  const context = vm.createContext({
    db: { prepare: () => ({ all: () => cards }) },
  });
  vm.runInContext(`
    ${source.slice(modesStart, modesEnd + 1)}
    const TRADE_MAX = 50;
    const RISK_ORDER = { low: 0, medium: 1, high: 2 };
    const licenceEnvy = () => ({ licences: [] }); // aucune envie connue : l'ordre ne dépend que des exemplaires
    ${source.slice(fnStart, fnEnd)}
    this.tradeOffers = tradeOffers;
  `, context);
  return context.tradeOffers;
}

test('duplicate-only suggestions ignore wishlists and exclude cards already owned by the recipient', () => {
  const cards = [
    { id: 'mine-duplicate', name: 'My duplicate', licence: 'A', rarity: 4, art: null },
    { id: 'mine-single', name: 'My single', licence: 'A', rarity: 4, art: null },
    { id: 'mine-overlap', name: 'Mine, but already theirs', licence: 'A', rarity: 4, art: null },
    { id: 'their-duplicate', name: 'Their duplicate', licence: 'B', rarity: 4, art: null },
    { id: 'their-single', name: 'Their single', licence: 'B', rarity: 4, art: null },
    { id: 'their-overlap', name: 'Theirs, but already mine', licence: 'B', rarity: 4, art: null },
  ];
  const tradeOffers = loadTradeOffers(cards);
  const result = tradeOffers({
    owned: new Map([['mine-duplicate', 2], ['mine-single', 1], ['mine-overlap', 2], ['their-overlap', 1]]),
    wishes: new Set(['mine-single']),
    incoming: new Set(),
    outgoing: new Set(),
    theirs: {
      username: 'Other player',
      cards: { 'their-duplicate': 2, 'their-single': 1, 'mine-overlap': 1, 'their-overlap': 2 },
      wishes: ['their-single'],
    },
  }, 'dupes', '/profile', {});

  assert.equal(result.wishes, null);
  assert.deepEqual(Array.from(result.pack.give, card => card.id), ['mine-duplicate']);
  assert.deepEqual(Array.from(result.pack.get, card => card.id), ['their-duplicate']);
  assert.equal(result.pack.give.length, result.pack.get.length);
});

test('any rarity can be left out of a trade independently', () => {
  const cards = [];
  for (const [r, n] of [[3, 'epic'], [4, 'leg'], [5, 'myth'], [6, 'alt']]) {
    cards.push({ id: `mine-${n}`, name: n, licence: 'A', rarity: r, art: null }, { id: `his-${n}`, name: n, licence: 'B', rarity: r, art: null });
  }
  const tradeOffers = loadTradeOffers(cards);
  const data = {
    owned: new Map(cards.filter(c => c.id.startsWith('mine-')).map(c => [c.id, 2])),
    wishes: new Set(cards.filter(c => c.id.startsWith('his-')).map(c => c.id)),
    incoming: new Set(), outgoing: new Set(),
    theirs: { username: 'X', cards: Object.fromEntries(cards.filter(c => c.id.startsWith('his-')).map(c => [c.id, 2])), wishes: cards.filter(c => c.id.startsWith('mine-')).map(c => c.id) },
  };
  const rars = opts => Array.from(tradeOffers(data, 'classic', '/p', opts).rarities, r => r.rarity);
  assert.deepEqual(rars({}), [6, 5, 4, 3]);
  const ex = (...r) => ({ exclude: new Set(r) });
  assert.deepEqual(rars(ex(4)), [6, 5, 3]);
  assert.deepEqual(rars(ex(5, 6)), [4, 3]);
  assert.deepEqual(rars(ex(6)), [5, 4, 3]);
  assert.deepEqual(rars(ex(3)), [6, 5, 4]);
  assert.deepEqual(rars(ex(3, 4, 5, 6)), []);
});

test('excluding a rarity does not change the risk estimate of the other cards', () => {
  const cards = [
    { id: 'mine-r', name: 'r', licence: 'A', rarity: 2, art: null },
    { id: 'his-r', name: 'r', licence: 'X', rarity: 2, art: null },
    { id: 'his-c', name: 'c', licence: 'X', rarity: 0, art: null },
  ];
  const tradeOffers = loadTradeOffers(cards);
  const data = {
    owned: new Map([['mine-r', 1]]), wishes: new Set(['his-r']), incoming: new Set(), outgoing: new Set(),
    theirs: { username: 'X', cards: { 'his-r': 1 }, wishes: ['mine-r', 'his-c'] },
  };
  const level = ex => tradeOffers(data, 'classic', '/p', { exclude: new Set(ex) }).pack.get[0].risk.level;
  assert.equal(level([]), 'high');
  assert.equal(level([0]), 'high', 'its wish for a Common in licence X still counts');
});
