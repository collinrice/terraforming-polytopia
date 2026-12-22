// Grey-box rules for the Warmth prototype. Pure logic; the only hidden thing is the fog.
export const T = { goal: 120, cold: 1, base: -8, slope: 16, noise: 12, patch: 22, start: 8, inc: 7, div: 12, five: 3 }; // tuning numbers
export const N = 9, TURNS = 20, MAX_REST = 5, ACTS = 2;
export const BUILDINGS = {
  heater: { name: 'Heater', cost: 3, tech: false, rule: '+2 anywhere.' },
  green: { name: 'Greenhouse', cost: 4, tech: false, rule: '+1 for each open meadow touching it.' },
  mirror: { name: 'Mirror', cost: 3, tech: true, rule: '+1 for each mirror in its unbroken straight line, itself included.' },
  pump: { name: 'Pump', cost: 5, tech: true, rule: '+2 for each lake touching it.' },
  beacon: { name: 'Beacon', cost: 5, tech: true, rule: '+6 if no other building or city touches it. Otherwise +1.' },
  hub: { name: 'Hub', cost: 6, tech: true, rule: '+2 for each different kind of building touching it.' },
  mine: { name: 'Mine', cost: 4, tech: true, rule: 'Only on rock. No Warmth, but +2 energy each turn.' },
};
export const ACTIONS = ['explore', 'thaw', 'build', 'settle', 'research'];

export const xy = (i) => [i % N, Math.floor(i / N)];
export const at = (x, y) => (x >= 0 && y >= 0 && x < N && y < N ? y * N + x : -1);
export const dist = (a, b) => { const [x, y] = xy(a), [u, v] = xy(b); return Math.max(Math.abs(x - u), Math.abs(y - v)); };
export const near = Array.from({ length: N * N }, (_, i) => Array.from({ length: N * N }, (_, j) => j).filter((j) => j !== i && dist(i, j) === 1));
const rng = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

export function newGame(seed, mode = 'energy') {
  const R = rng(seed), pick = (a) => a[Math.floor(R() * a.length)];
  const cap = at(2 + Math.floor(R() * 5), 2 + Math.floor(R() * 5));
  // patches of similar numbers, so there are pockets worth finding
  const hot = Array.from({ length: 7 }, () => ({ i: Math.floor(R() * N * N), v: (R() - 0.6) * T.patch }));
  const tiles = Array.from({ length: N * N }, (_, i) => {
    const patch = hot.reduce((a, h) => a + h.v * Math.max(0, 1 - dist(i, h.i) / 3), 0);
    return { k: 'seed', n: Math.round(Math.max(6, Math.min(T.goal - 4, T.base + dist(i, cap) * T.slope + patch + R() * T.noise))), seen: false, awake: false, b: null, city: null };
  });
  for (let c = 0; c < 6; c++) { let i = Math.floor(R() * N * N); for (let k = 0; k < 3; k++) { tiles[i].k = 'ice'; i = pick(near[i]); } }
  for (let c = 0; c < 10; c++) { const i = Math.floor(R() * N * N); if (dist(i, cap) > 0) tiles[i].k = 'rock'; }
  const ring = near[cap].slice().sort(() => R() - 0.5);
  ring.forEach((i, k) => { tiles[i].k = k < 5 ? 'seed' : k === 5 ? 'ice' : k === 6 ? 'rock' : tiles[i].k; if (k < 4) tiles[i].awake = true; });
  const s = { v: 1, seed, mode, turn: 1, energy: T.start, cold: 0, tiles, cities: [], scouts: [{ id: 0, i: cap, left: 2 }, { id: 1, i: ring[0], left: 2 }], tech: [], rest: Object.fromEntries(ACTIONS.map((a) => [a, 2])), acts: ACTS, open: null, over: null, nextId: 1, log: [] };
  addCity(s, cap); s.scouts.forEach((u) => reveal(s, u.i)); near[cap].forEach((i) => { s.tiles[i].seen = true; }); reveal(s, cap, 2);
  wake(s, []);
  return s;
}
export const clone = (s) => ({ ...s, tiles: s.tiles.map((t) => ({ ...t })), cities: s.cities.map((c) => ({ ...c })), scouts: s.scouts.map((u) => ({ ...u })), tech: [...s.tech], rest: { ...s.rest }, open: s.open && { ...s.open }, log: [...s.log] });

// ---------- Warmth ----------
export function heatOf(s, i) {
  const t = s.tiles[i];
  switch (t.b) {
    case 'heater': return 2;
    case 'green': return near[i].filter((j) => { const o = s.tiles[j]; return o.awake && o.k === 'seed' && !o.b && !cityAt(s, j); }).length;
    case 'pump': return 2 * near[i].filter((j) => s.tiles[j].awake && s.tiles[j].k === 'ice').length;
    case 'beacon': return near[i].some((j) => s.tiles[j].b || cityAt(s, j)) ? 1 : 6;
    case 'hub': return 2 * new Set(near[i].map((j) => s.tiles[j].b).filter((b) => b)).size;
    case 'mirror': {
      const [x, y] = xy(i), run = (dx, dy) => { let n = 0; for (let k = 1; ; k++) { const j = at(x + dx * k, y + dy * k); if (j < 0 || s.tiles[j].b !== 'mirror') return n; n++; } };
      return 1 + Math.max(run(1, 0) + run(-1, 0), run(0, 1) + run(0, -1));
    }
    default: return 0;
  }
}
export const warmth = (s) => s.tiles.reduce((a, t, i) => a + (t.awake ? 1 : 0) + (t.b ? heatOf(s, i) : 0), 0) - s.cold;
/** One rule: anything you can see wakes when Warmth reaches its number. Returns the waves. */
function wake(s, ev) {
  for (let wave = 0; ; wave++) {
    s.cities.forEach((c) => claim(s, c));
    const w = warmth(s), l = s.tiles.flatMap((t, i) => (t.seen && !t.awake && t.k !== 'rock' && t.n <= w ? [i] : []));
    if (!l.length) return ev;
    l.forEach((i) => { s.tiles[i].awake = true; ev.push({ i, wave }); });
  }
}
function reveal(s, i, r = 1) { s.tiles.forEach((t, j) => { if (dist(i, j) <= r) t.seen = true; }); }

// ---------- cities ----------
export const cityAt = (s, i) => s.cities.find((c) => c.i === i) || null;
export const developed = (s, c) => s.tiles.reduce((a, t) => a + (t.city === c.id ? (t.awake ? 1 : 0) + (t.b ? 1 : 0) : 0), 0);
export const sizeOf = (s, c) => { const d = developed(s, c); return d >= 18 ? 3 : d >= 8 ? 2 : 1; };
export const nextSize = (s, c) => ({ 1: 8, 2: 18 }[sizeOf(s, c)] || null);
function claim(s, c) { const r = Math.max(c.r, sizeOf(s, c) > 1 ? 2 : 1); c.r = r; s.tiles.forEach((t, i) => { if (t.city === null && dist(i, c.i) <= r) { t.city = c.id; if (!s.peek) t.seen = true; } }); }
function addCity(s, i) { const c = { id: s.nextId++, i, r: 1 }; s.cities.push(c); Object.assign(s.tiles[i], { k: 'seed', awake: true, seen: true, city: c.id }); claim(s, c); }
export const income = (s) => T.inc - (s.mode === 'five' ? T.five : 0) + s.cities.reduce((a, c) => a + sizeOf(s, c), 0) + Math.max(0, Math.floor(warmth(s) / T.div)) + 2 * s.tiles.filter((t) => t.b === 'mine').length;

// ---------- paying ----------
/** Strength available for an action type: what a rested action takes off the price. */
export function credit(s, type) {
  if (s.mode !== 'five') return 0;
  if (s.open?.type === type) return s.open.credit;
  return s.acts > 0 ? (s.open && s.rest[type] === 0 ? 1 : s.rest[type]) : -1; // -1: no actions left
}
export const canAfford = (s, type, cost) => { const c = credit(s, type); return c >= 0 && s.energy + c >= cost; };
function pay(s, type, cost) {
  if (s.mode === 'five') {
    if (s.open?.type !== type) { s.open = { type, credit: credit(s, type) }; s.acts--; s.rest[type] = 0; }
    const c = Math.min(s.open.credit, cost); s.open.credit -= c; cost -= c;
  }
  s.energy -= cost;
}
export const settleCost = (s) => 5 + 3 * (s.cities.length - 1);
export const techCost = (s) => 5 + 2 * s.tech.length;
export const thawCost = (s, i) => Math.max(1, s.tiles[i].n - warmth(s));
/** Each copy of a building costs 1 more than the last. */
export const buildCost = (s, b) => BUILDINGS[b].cost + s.tiles.filter((t) => t.b === b).length;
const known = (s, b) => !BUILDINGS[b].tech || s.tech.includes(b);

// ---------- what is legal ----------
export function steps(s, u) { // reachable tiles and their distance
  const max = s.mode === 'five' ? Math.max(0, credit(s, 'explore')) : u.left, d = new Map([[u.i, 0]]), q = [u.i];
  while (q.length) { const i = q.shift(); if (d.get(i) >= max) continue; for (const j of near[i]) if (!d.has(j) && s.tiles[j].seen && s.tiles[j].k !== 'rock') { d.set(j, d.get(i) + 1); q.push(j); } }
  d.delete(u.i); s.scouts.forEach((o) => d.delete(o.i)); return d;
}
export const canBuild = (s, b, i) => { const t = s.tiles[i]; return known(s, b) && t.seen && t.city !== null && !t.b && !cityAt(s, i) && (b === 'mine' ? t.k === 'rock' : t.awake && t.k === 'seed'); };
export const canThaw = (s, i) => { const t = s.tiles[i]; return t.seen && !t.awake && t.k !== 'rock' && t.city !== null; };
export const canSettle = (s, u) => s.tiles[u.i].k !== 'rock' && !s.tiles[u.i].b && s.cities.every((c) => dist(c.i, u.i) >= 3);

/** Applies an action in place. Returns null if illegal, else { woke: [{i, wave}] }. */
export function act(s, a) {
  if (s.over) return null;
  const ev = [];
  if (a.type === 'explore') {
    const u = s.scouts[a.id], d = u && steps(s, u).get(a.i); if (!d) return null;
    if (s.mode === 'five') { const e = s.energy; pay(s, 'explore', d); s.energy = e; } else u.left -= d;
    u.i = a.i; reveal(s, a.i);
  } else if (a.type === 'thaw') {
    if (!canThaw(s, a.i)) return null; const c = thawCost(s, a.i); if (!canAfford(s, 'thaw', c)) return null;
    pay(s, 'thaw', c); s.tiles[a.i].awake = true; ev.push({ i: a.i, wave: 0 });
  } else if (a.type === 'build') {
    if (!BUILDINGS[a.b] || !canBuild(s, a.b, a.i) || !canAfford(s, 'build', buildCost(s, a.b))) return null;
    pay(s, 'build', buildCost(s, a.b)); s.tiles[a.i].b = a.b;
  } else if (a.type === 'settle') {
    const u = s.scouts[a.id]; if (!u || !canSettle(s, u) || !canAfford(s, 'settle', settleCost(s))) return null;
    pay(s, 'settle', settleCost(s)); addCity(s, u.i);
  } else if (a.type === 'research') {
    if (!BUILDINGS[a.b]?.tech || known(s, a.b) || !canAfford(s, 'research', techCost(s))) return null;
    pay(s, 'research', techCost(s)); s.tech.push(a.b);
  } else if (a.type === 'end') {
    s.log.push(warmth(s));
    s.cold += coldStep(s); s.energy += income(s);
    if (warmth(s) <= 0) { s.over = { win: false, why: 'frozen' }; return { woke: ev }; }
    if (s.turn >= TURNS) { s.over = { win: false, why: 'time' }; return { woke: ev }; }
    s.turn++; s.acts = ACTS; s.open = null;
    ACTIONS.forEach((k) => { s.rest[k] = Math.min(MAX_REST, s.rest[k] + 1); });
    s.scouts.forEach((u) => { u.left = 2; });
    return { woke: ev };
  } else return null;
  wake(s, ev);
  if (warmth(s) >= T.goal) s.over = { win: true, why: 'goal', turn: s.turn };
  return { woke: ev };
}
export const coldStep = () => T.cold;
/** What an action would do, without giving away anything still in fog. */
export function preview(s, a) { const c = clone(s); c.peek = true; const before = warmth(s), r = act(c, a); return r && { gain: warmth(c) - before, woke: r.woke, after: warmth(c) }; }
