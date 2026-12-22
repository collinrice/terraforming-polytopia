import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../proto/rules.js';
import { play } from '../proto/balance.js';

test('prototype: anything visible is awake once Warmth has reached it', () => {
  for (let seed = 1; seed < 40; seed++) for (const mode of ['energy', 'five']) {
    const s = play(seed, mode, true), w = G.warmth(s);
    assert.ok(s.energy >= 0); s.tiles.forEach((t) => assert.ok(!t.seen || t.awake || t.k === 'rock' || t.n > w));
  }
});
test('prototype: a preview never counts what is hidden, and never changes the game', () => {
  for (let seed = 1; seed < 40; seed++) {
    const s = G.newGame(seed); s.energy = 99; const j = JSON.stringify(s);
    s.tiles.forEach((t, i) => { if (!G.canBuild(s, 'heater', i)) return; const p = G.preview(s, { type: 'build', b: 'heater', i }); assert.ok(p.woke.every((x) => s.tiles[x.i].seen)); const c = G.clone(s); G.act(c, { type: 'build', b: 'heater', i }); assert.ok(G.warmth(c) - G.warmth(s) >= p.gain); });
    assert.equal(JSON.stringify(s), j);
  }
});
test('prototype: five actions allows two kinds a turn, and rest pays toward the cost', () => {
  const s = G.newGame(5, 'five'); s.energy = 50; s.rest.research = 5;
  G.act(s, { type: 'research', b: 'mirror' }); assert.equal(s.energy, 50);
  G.act(s, { type: 'research', b: 'pump' }); assert.equal(s.energy, 43); assert.equal(s.acts, 1);
  const i = s.tiles.findIndex((_, k) => G.canBuild(s, 'heater', k)); assert.ok(G.act(s, { type: 'build', b: 'heater', i })); assert.equal(s.acts, 0);
  assert.equal(G.act(s, { type: 'explore', id: 0, i: [...G.near[s.scouts[0].i]][0] }), null);
  G.act(s, { type: 'end' }); assert.equal(s.acts, 2); assert.equal(s.rest.research, 1); assert.equal(s.rest.thaw, 3);
});
test('prototype: layout rules', () => {
  const s = G.newGame(5); s.cities = []; s.tiles.forEach((t) => Object.assign(t, { k: 'seed', awake: false, b: null }));
  [10, 11, 12].forEach((i) => { s.tiles[i].b = 'mirror'; }); assert.equal(G.heatOf(s, 11), 3);
  s.tiles[40].b = 'beacon'; assert.equal(G.heatOf(s, 40), 6); s.tiles[41].b = 'heater'; assert.equal(G.heatOf(s, 40), 1);
  s.tiles[50].b = 'hub'; assert.equal(G.heatOf(s, 50), 4);
  s.tiles[70].b = 'pump'; Object.assign(s.tiles[71], { k: 'ice', awake: true }); assert.equal(G.heatOf(s, 70), 2);
});
test('prototype: where you build matters, and spamming one building never wins', () => {
  const wins = (how) => { let n = 0; for (let k = 1; k <= 25; k++) n += play(k * 77, 'energy', how).over.win; return n; };
  const plan = wins(true), random = wins('anywhere'), spam = wins('spam');
  assert.ok(plan >= 18, `planner ${plan}`); assert.ok(plan - random >= 5, `planner ${plan}, random ${random}`); assert.equal(spam, 0);
});
