import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as G from '../js/rules.js';
import { playTurn } from '../tools/bot.js';
import { version } from '../tools/stamp.js';

const game = (seed = 3) => G.newGame({ seed });
/** An empty plain with one nest at the left edge, so scenarios are easy to read. */
function arena() {
  const s = game();
  s.tiles.forEach((t) => Object.assign(t, { t: 'plain', r: null, live: false, imp: null, city: null, site: false, b: null, nest: null }));
  s.nests = [{ id: 0, i: G.at(0, 5), hp: 30, alive: true }];
  Object.assign(s.tiles[G.at(0, 5)], { nest: 0, b: { n: 0, hp: 30, age: 99 } });
  const c = s.cities[0]; c.i = G.at(8, 5); s.tiles[c.i].live = true;
  G.near8[c.i].concat(c.i).forEach((i) => { s.tiles[i].city = c.id; });
  s.units[0].i = G.at(9, 9); s.marks = []; s.energy = 50; s.turn = 1;
  return s;
}
const vine = (s, n, age = 0) => { for (let x = 1; x <= n; x++) s.tiles[G.at(x, 5)].b = { n: 0, hp: age >= 4 ? 14 : 5, age }; };
const mark = (s, i, left = 1) => { s.marks = [{ i, n: 0, left, max: left }]; };

test('same seed gives the same planet, and the start is fair', () => {
  for (let seed = 1; seed < 120; seed++) for (const diff of Object.keys(G.DIFFS)) {
    const s = G.newGame({ seed, diff }), cap = s.cities[0].i;
    assert.deepEqual(s, G.newGame({ seed, diff }));
    assert.equal(s.nests.length, G.DIFFS[diff].nests);
    assert.equal(s.tiles.filter((t) => t.site).length, 4);
    assert.ok(G.near8[cap].filter((i) => s.tiles[i].r === 'moss').length >= 2);
    assert.ok(s.nests.every((n) => G.dist(n.i, cap) >= 5));
  }
});
test('blight only ever takes tiles that were marked', () => {
  for (let seed = 1; seed < 25; seed++) {
    const s = game(seed);
    while (!s.over) {
      const marked = new Set(s.marks.filter((m) => G.markFate(s, m) === 'take').map((m) => m.i)), had = new Set(s.tiles.flatMap((t, i) => (t.b ? [i] : [])));
      G.act(s, { type: 'end' });
      s.tiles.forEach((t, i) => { if (t.b && !had.has(i)) assert.ok(marked.has(i)); });
    }
  }
});
test('a unit on a mark holds it, and living land gets a warning turn', () => {
  const s = arena(), i = G.at(1, 5); mark(s, i); s.units[0].i = i; s.units[0].hp = 10;
  assert.equal(G.markFate(s, s.marks[0]), 'held'); G.act(s, { type: 'end' }); assert.equal(s.tiles[i].b, null);
  const w = arena(); w.tiles[i].live = true; mark(w, i, 2);
  G.act(w, { type: 'end' }); assert.ok(w.tiles[i].live); assert.equal(w.marks[0].left, 1);
  G.act(w, { type: 'end' }); assert.ok(w.tiles[i].b); assert.ok(!w.tiles[i].live);
});
test('cutting a vine withers everything beyond it', () => {
  const s = arena(); vine(s, 5);
  const u = s.units[0]; u.k = 'warden'; u.hp = 14; u.i = G.at(2, 4);
  G.act(s, { type: 'attack', unit: u.id, i: G.at(2, 5) });
  assert.ok(s.tiles[G.at(1, 5)].b); for (let x = 2; x <= 5; x++) assert.equal(s.tiles[G.at(x, 5)].b, null);
});
test('the attack preview is exact, and killing a nest kills its vines', () => {
  const s = arena(); vine(s, 4, 6);
  const u = s.units[0]; u.k = 'warden'; u.hp = 14; u.i = G.at(0, 4);
  const p = G.preview(s, u, G.at(0, 5)); G.act(s, { type: 'attack', unit: u.id, i: G.at(0, 5) });
  assert.equal(s.tiles[G.at(0, 5)].b.hp, 30 - p.dmg); assert.equal(u.hp, 14 - p.back);
  s.tiles[G.at(0, 5)].b.hp = 1; u.acted = false; u.moved = false; const e = s.energy;
  G.act(s, { type: 'attack', unit: u.id, i: G.at(0, 5) });
  assert.ok(!s.nests[0].alive); assert.equal(s.energy, e + 10); assert.ok(s.tiles.every((t) => !t.b));
});
test('groves, lakes, mountains and domes are safe', () => {
  const s = arena(), i = G.at(4, 5);
  s.tiles[i].imp = 'grove'; assert.ok(G.immune(s, i)); s.tiles[i].imp = null; assert.ok(!G.immune(s, i));
  s.tiles[i].t = 'basin'; assert.ok(!G.immune(s, i)); s.tiles[i].live = true; assert.ok(G.immune(s, i));
  s.cities[0].dome = true; assert.ok(G.immune(s, G.at(7, 4)));
});
test('losing the capital ends the game, after three turns of warning', () => {
  const s = arena(); vine(s, 7); s.turn = 5; mark(s, s.cities[0].i, 3);
  G.act(s, { type: 'end' }); G.act(s, { type: 'end' }); assert.equal(s.over, null);
  G.act(s, { type: 'end' }); assert.equal(s.over.reason, 'capital'); assert.equal(s.over.stars, 0);
});
test('a pod becomes a city only after waiting there a turn', () => {
  const s = arena(), i = G.at(4, 1), u = s.units[0]; s.tiles[i].site = true; u.i = G.at(4, 2);
  G.act(s, { type: 'move', unit: u.id, i }); assert.equal(G.act(s, { type: 'found', unit: u.id }).length, 0);
  G.act(s, { type: 'end' }); assert.ok(G.act(s, { type: 'found', unit: u.id }).length); assert.equal(s.cities.length, 2);
});
test('illegal actions change nothing', () => {
  const s = game(), j = JSON.stringify(s);
  for (const a of [{ type: 'move', unit: s.units[0].id, i: 0 === s.units[0].i ? 120 : 0 }, { type: 'move', unit: 999, i: 1 }, { type: 'attack', unit: s.units[0].id, i: s.nests[0].i }, { type: 'tile', i: s.nests[0].i, id: 'seed' }, { type: 'build', city: s.cities[0].id, k: 'colossus' }, { type: 'tech', id: 'symbiosis' }, { type: 'reward', id: 'solar' }]) { assert.equal(G.act(s, a).length, 0); assert.equal(JSON.stringify(s), j); }
});
test('whole games stay consistent and always finish', () => {
  for (const diff of Object.keys(G.DIFFS)) for (let seed = 500; seed < 530; seed++) {
    let s = G.newGame({ seed, diff }), n = 0;
    while (!s.over) {
      playTurn(s, seed % 2); s = JSON.parse(JSON.stringify(s)); assert.ok(++n <= 30);
      assert.ok(s.energy >= 0); assert.equal(new Set(s.units.map((u) => u.i)).size, s.units.length, 'one unit per tile');
      s.units.forEach((u) => assert.ok(u.hp > 0 && !s.tiles[u.i].b)); s.tiles.forEach((t) => { assert.ok(!(t.live && t.b)); assert.ok(t.city === null || G.cityById(s, t.city)); });
    }
  }
});
test('the offline cache is stamped with the current files', () => {
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  assert.equal(sw.match(/VERSION = '([^']*)'/)[1], version(sw), 'run: npm run stamp');
});
