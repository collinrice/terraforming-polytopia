// Pure game rules: no DOM, no rendering, no randomness after map generation.
// State is plain JSON, so saving and undo are just copies.

export const N = 11;
export const LAST_TURN = 30;

export const DIFFS = {
  calm: { name: 'Calm', nests: 2, awaken: 20, energy: 8, blurb: '2 nests. They wake late.' },
  standard: { name: 'Standard', nests: 3, awaken: 14, energy: 7, blurb: '3 nests. The intended challenge.' },
  harsh: { name: 'Harsh', nests: 4, awaken: 9, energy: 6, blurb: '4 nests. They wake early.' },
};
export const STARS = [45, 65, 80]; // living land %, for 1 / 2 / 3 stars

export const UNITS = {
  rover: { name: 'Rover', cost: 3, hp: 10, atk: 1.5, def: 1, move: 2, range: 1, tech: null, desc: 'Quick. Good for founding settlements and plugging gaps.' },
  seeder: { name: 'Seeder', cost: 5, hp: 8, atk: 0, def: 1, move: 1, range: 0, loads: 4, tech: null, desc: 'Brings any land to life, even far from your cities. Carries 4 loads.' },
  warden: { name: 'Warden', cost: 4, hp: 14, atk: 3, def: 1.5, move: 1, range: 1, tech: null, desc: 'Burns back blight up close.' },
  drone: { name: 'Drone', cost: 6, hp: 10, atk: 2, def: 1, move: 3, range: 1, fly: true, tech: 'robotics', desc: 'Flies over mountains, lakes and blight.' },
  lance: { name: 'Sunlance', cost: 7, hp: 10, atk: 3, def: 1, move: 1, range: 2, tech: 'optics', desc: 'Strikes from two tiles away, out of reach.' },
  bulwark: { name: 'Bulwark', cost: 6, hp: 22, atk: 1.5, def: 3, move: 1, range: 1, guard: true, tech: 'shielding', desc: 'Stops blight on its own tile and all 8 around it.' },
  colossus: { name: 'Colossus', cost: 0, hp: 40, atk: 5, def: 4, move: 1, range: 1, guard: true, tech: 'never', desc: 'A walking garden. Guards all 8 tiles around it.' },
};

export const TECHS = {
  cultivation: { name: 'Cultivation', tier: 0, branch: 0, req: null, icon: 'moss', desc: 'Gather moss for growth.' },
  greenhouses: { name: 'Greenhouses', tier: 1, branch: 0, req: 'cultivation', icon: 'farm', desc: 'Build greenhouses on rich soil: +2 growth.' },
  canopy: { name: 'Canopy', tier: 2, branch: 0, req: 'greenhouses', icon: 'grove', desc: 'Plant groves on living land: +1 growth, and blight can never take them.' },
  symbiosis: { name: 'Symbiosis', tier: 3, branch: 0, req: 'canopy', icon: 'seeder', desc: 'Seeders also bring the 4 touching tiles to life.' },
  hydrology: { name: 'Hydrology', tier: 1, branch: 1, req: null, icon: 'ice', desc: 'Melt ice for growth, and fill basins into lakes. Blight cannot cross lakes.' },
  rainmaking: { name: 'Rainmaking', tier: 2, branch: 1, req: 'hydrology', icon: 'seed', desc: 'Seeding land near a city costs 1 less.' },
  cloudworks: { name: 'Cloudworks', tier: 3, branch: 1, req: 'rainmaking', icon: 'lake', desc: 'Every lake brings one touching tile to life each turn.' },
  drilling: { name: 'Drilling', tier: 1, branch: 2, req: null, icon: 'mine', desc: 'Enter mountains, and mine ore for +2 growth.' },
  shielding: { name: 'Shielding', tier: 2, branch: 2, req: 'drilling', icon: 'bulwark', desc: 'Build Bulwarks, which guard every tile around them.' },
  geothermal: { name: 'Geothermal', tier: 3, branch: 2, req: 'shielding', icon: 'mountain', desc: 'Every mine makes 1 energy each turn.' },
  robotics: { name: 'Robotics', tier: 1, branch: 3, req: null, icon: 'drone', desc: 'Build Drones, which fly over anything.' },
  optics: { name: 'Optics', tier: 2, branch: 3, req: 'robotics', icon: 'lance', desc: 'Build Sunlances, which strike from two tiles away.' },
  purifier: { name: 'Purifier', tier: 3, branch: 3, req: 'optics', icon: 'warden', desc: 'Any blight your units destroy turns straight into living land.' },
};

export const REWARDS = {
  solar: { name: 'Solar array', desc: '+1 energy every turn', icon: 'solar' },
  rover: { name: 'Free Rover', desc: 'Joins you right away', icon: 'rover' },
  borders: { name: 'Wider borders', desc: 'Claim a ring of new land', icon: 'borders' },
  cache: { name: 'Supply cache', desc: '+8 energy now', icon: 'cache' },
  dome: { name: 'Shield dome', desc: 'Blight cannot take this city or the land touching it', icon: 'dome' },
  settlers: { name: 'New settlers', desc: '+3 growth', icon: 'settlers' },
  colossus: { name: 'Colossus', desc: 'A walking garden joins you', icon: 'colossus' },
  spring: { name: 'Great spring', desc: 'All land in the borders comes to life', icon: 'grove' },
};
export function rewardChoices(level) {
  if (level === 2) return ['solar', 'rover'];
  if (level === 3) return ['borders', 'cache'];
  if (level === 4) return ['dome', 'settlers'];
  return ['colossus', 'spring'];
}

const YOUNG_HP = 5, MATURE_HP = 14, MATURE_AGE = 4, NEST_HP = 30, NEST_BOUNTY = 10;
const LASH = 2;
const NAMES = ['Haven', 'Marrow', 'Ostara', 'Fennel', 'Juniper', 'Calla', 'Tansy', 'Wick', 'Sorrel', 'Larkspur', 'Bryony', 'Alder'];

// ---------- geometry ----------
export const xy = (i) => [i % N, Math.floor(i / N)];
export const at = (x, y) => (x >= 0 && y >= 0 && x < N && y < N ? y * N + x : -1);
export const dist = (a, b) => {
  const [ax, ay] = xy(a), [bx, by] = xy(b);
  return Math.max(Math.abs(ax - bx), Math.abs(ay - by));
};
const D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const D8 = [...D4, [1, 1], [1, -1], [-1, 1], [-1, -1]];
const nb = (dirs) => Array.from({ length: N * N }, (_, i) => {
  const [x, y] = xy(i);
  return dirs.map(([a, b]) => at(x + a, y + b)).filter((j) => j >= 0);
});
export const near4 = nb(D4);
export const near8 = nb(D8);

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hash(a, b) {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x1b873593, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 13), 0x5bd1e995);
  return (h ^ (h >>> 15)) >>> 0;
}

// ---------- map ----------
export function newGame({ seed, diff = 'standard' }) {
  for (let k = 0; k < 500; k++) {
    const s = tryMap(seed, k, diff);
    if (s) return s;
  }
  throw new Error('map generation failed');
}

function tryMap(seed, k, diff) {
  const R = rng(hash(seed, k)), D = DIFFS[diff];
  const pick = (a) => a[Math.floor(R() * a.length)];
  const tiles = Array.from({ length: N * N }, () => ({ t: 'plain', r: null, live: false, imp: null, city: null, site: false, b: null, nest: null }));
  const inner = [];
  for (let i = 0; i < N * N; i++) { const [x, y] = xy(i); if (x > 0 && y > 0 && x < N - 1 && y < N - 1) inner.push(i); }

  const cap = pick(inner.filter((i) => { const [x, y] = xy(i); return (x === 2 || x === N - 3) && y >= 2 && y <= N - 3 || (y === 2 || y === N - 3) && x >= 2 && x <= N - 3; }));
  const spots = [cap];
  while (spots.length < 5) {
    const c = inner.filter((i) => spots.every((j) => dist(i, j) >= 3) && (spots.length > 2 || dist(i, cap) <= 4));
    if (!c.length) return null;
    spots.push(pick(c));
  }
  const nests = [];
  while (nests.length < D.nests) {
    const c = [];
    for (let i = 0; i < N * N; i++) if (dist(i, cap) >= 5 && nests.every((j) => dist(i, j) >= 4) && spots.every((j) => dist(i, j) >= 2)) c.push(i);
    if (!c.length) return null;
    nests.push(pick(c));
  }
  const special = new Set([...spots, ...nests]);
  // basins grow as small clusters so lakes read as lakes
  for (let c = 0; c < 4; c++) {
    let i = Math.floor(R() * N * N);
    for (let n = 0; n < 4; n++) { if (!special.has(i)) tiles[i].t = 'basin'; i = pick(near4[i]); }
  }
  for (let c = 0; c < 9; c++) {
    let i = Math.floor(R() * N * N);
    for (let n = 0; n < 2; n++) { if (!special.has(i)) tiles[i].t = 'mountain'; i = pick(near8[i]); }
  }
  tiles.forEach((t, i) => {
    if (special.has(i)) return;
    const r = R();
    if (t.t === 'plain') t.r = r < 0.17 ? 'moss' : r < 0.29 ? 'ice' : r < 0.42 ? 'soil' : null;
    if (t.t === 'mountain') t.r = r < 0.55 ? 'ore' : null;
  });
  // a fair start: the capital always has something to do
  const ring = near8[cap].slice().sort((a, b) => hash(seed + k, a) - hash(seed + k, b));
  [['plain', 'moss'], ['plain', 'moss'], ['plain', 'ice'], ['plain', 'soil'], ['mountain', 'ore'], ['plain', null], ['plain', null]]
    .forEach(([t, r], n) => { tiles[ring[n]].t = t; tiles[ring[n]].r = r; });

  // every site must be reachable without Drilling
  const seen = new Set([cap]), q = [cap];
  while (q.length) for (const j of near8[q.shift()]) if (!seen.has(j) && tiles[j].t !== 'mountain' && !nests.includes(j)) { seen.add(j); q.push(j); }
  if (!spots.every((i) => seen.has(i))) return null;
  if (!nests.every((i) => near4[i].filter((j) => tiles[j].t !== 'mountain').length >= 2)) return null;

  const s = {
    v: 1, seed, diff, turn: 1, energy: D.energy, tiles, cities: [], units: [], nests: [], marks: [],
    techs: ['cultivation'], pending: [], over: null, nextId: 1, founded: 0, nameOffset: seed % NAMES.length,
    stats: { nests: 0, cleared: 0, held: 0 },
  };
  spots.slice(1).forEach((i) => { tiles[i].site = true; });
  nests.forEach((i, id) => { s.nests.push({ id, i, hp: NEST_HP, alive: true }); tiles[i].nest = id; tiles[i].b = { n: id, hp: NEST_HP, age: 99 }; });
  foundCity(s, cap, true);
  addUnit(s, 'rover', cap, s.cities[0].id).fresh = false;
  planMarks(s);
  return s;
}

// ---------- queries ----------
export const has = (s, tech) => s.techs.includes(tech);
export const unitAt = (s, i) => s.units.find((u) => u.i === i) || null;
export const cityAt = (s, i) => s.cities.find((c) => c.i === i) || null;
export const cityById = (s, id) => s.cities.find((c) => c.id === id) || null;
export const territory = (s, c) => s.tiles.reduce((a, t, i) => (t.city === c.id && a.push(i), a), []);
export const capOf = (c) => c.level + 1;
export const unitsOf = (s, c) => s.units.filter((u) => u.home === c.id);
export const need = (c) => c.level + 1;
export const livingPct = (s) => (s.tiles.filter((t) => t.live).length / s.tiles.length) * 100;
export const starsFor = (p) => STARS.filter((x) => p >= x).length;
export const strands = (s) => (s.turn >= DIFFS[s.diff].awaken ? 2 : 1);
export const maxHp = (tile) => (tile.nest !== null ? NEST_HP : tile.b.age >= MATURE_AGE ? MATURE_HP : YOUNG_HP);
export const isMature = (tile) => tile.b && tile.b.age >= MATURE_AGE;
export const thriving = (s, c) => territory(s, c).every((i) => s.tiles[i].live);

export function cityIncome(s, c) {
  let e = c.level + c.solar + (c.capital ? 1 : 0);
  if (thriving(s, c)) e += 2;
  if (has(s, 'geothermal')) e += territory(s, c).filter((i) => s.tiles[i].imp === 'mine').length;
  return e;
}
export const income = (s) => s.cities.reduce((a, c) => a + cityIncome(s, c), 0);

export function techCost(s, id) { return TECHS[id].tier * s.cities.length + 4; }
export function techState(s, id) {
  if (has(s, id)) return 'known';
  const r = TECHS[id].req;
  if (r && !has(s, r)) return 'locked';
  return s.energy >= techCost(s, id) ? 'ready' : 'poor';
}

export function tileActions(s, i) {
  const t = s.tiles[i];
  if (t.city === null || t.b || cityAt(s, i)) return [];
  const out = [];
  const add = (id, name, cost, pop, tech, desc) => out.push({ id, name, cost, pop, tech, desc, locked: !!tech && !has(s, tech), ok: (!tech || has(s, tech)) && s.energy >= cost });
  if (t.r === 'moss') add('moss', 'Gather moss', 2, 1, 'cultivation', 'Land comes to life');
  if (t.r === 'ice') add('ice', 'Melt ice', 2, 1, 'hydrology', 'Land comes to life');
  if (t.r === 'soil') add('farm', 'Greenhouse', 5, 2, 'greenhouses', 'Land comes to life');
  if (t.r === 'ore') add('mine', 'Mine ore', 5, 2, 'drilling', 'Land comes to life');
  if (t.t === 'basin' && !t.live) add('lake', 'Fill lake', 3, 1, 'hydrology', 'Blight cannot cross it');
  if (!t.live && t.t !== 'basin') add('seed', 'Seed land', has(s, 'rainmaking') ? 1 : 2, 0, t.t === 'mountain' ? 'drilling' : null, 'Land comes to life');
  if (t.live && t.t === 'plain' && !t.imp && !t.r && !t.site) add('grove', 'Plant grove', 3, 1, 'canopy', 'Blight can never take it');
  return out;
}

export function buildOptions(s, c) {
  const full = unitsOf(s, c).length >= capOf(c), busy = !!unitAt(s, c.i);
  return Object.entries(UNITS).filter(([, u]) => u.tech !== 'never').map(([k, u]) => {
    const locked = !!u.tech && !has(s, u.tech);
    return { k, locked, why: locked ? `Needs ${TECHS[u.tech].name}` : busy ? 'Move the unit out of the city first' : full ? 'Level up the city to support more units' : s.energy < u.cost ? 'Not enough energy' : null };
  });
}

const canStand = (s, u, i) => {
  const t = s.tiles[i], k = UNITS[u.k];
  return !t.b && (k.fly || t.t !== 'mountain' || has(s, 'drilling'));
};
export function moveTargets(s, u) {
  if (u.moved || u.acted || u.fresh || s.over) return [];
  const k = UNITS[u.k], best = new Map([[u.i, k.move]]), q = [u.i], out = [];
  while (q.length) {
    const i = q.shift(), left = best.get(i);
    if (left <= 0) continue;
    for (const j of near8[i]) {
      const t = s.tiles[j], pass = canStand(s, u, j);
      if (!pass && !k.fly) continue;
      const rough = !k.fly && (t.t === 'mountain' || (t.t === 'basin' && t.live));
      const l = rough ? 0 : left - 1;
      if (best.has(j) && best.get(j) >= l) continue;
      if (!best.has(j) && pass && !unitAt(s, j)) out.push(j);
      best.set(j, l); q.push(j);
    }
  }
  return out;
}

export function preview(s, u, i) {
  const t = s.tiles[i], k = UNITS[u.k];
  const def = t.nest !== null ? 2 : isMature(t) ? 1.5 : 1;
  const a = k.atk * (0.5 + 0.5 * u.hp / k.hp), d = def * (0.5 + 0.5 * t.b.hp / maxHp(t));
  const dmg = Math.min(t.b.hp, Math.round((a / (a + d)) * k.atk * 4.5));
  const kill = dmg >= t.b.hp;
  const back = kill || dist(u.i, i) > 1 ? 0 : Math.min(u.hp, Math.max(1, Math.round((d / (a + d)) * def * 4.5)));
  return { dmg, kill, back, dies: back >= u.hp };
}
export function attackTargets(s, u) {
  const k = UNITS[u.k];
  if (u.acted || u.fresh || !k.range || s.over) return [];
  const out = [];
  s.tiles.forEach((t, i) => { if (t.b && dist(u.i, i) <= k.range) out.push(i); });
  return out;
}

export function unitActions(s, u) {
  const t = s.tiles[u.i], out = [];
  if (u.acted || u.fresh) return out;
  if (u.k === 'seeder') {
    const any = seedSpots(s, u).length > 0;
    out.push({ id: 'seedhere', name: 'Seed here', ok: any, why: any ? null : t.t === 'basin' ? 'Basins must be filled by a city' : 'This land is already alive' });
  }
  if (t.site) out.push({ id: 'found', name: 'Found settlement', ok: !u.moved, why: u.moved ? 'Stay here until next turn' : null });
  return out;
}
function seedSpots(s, u) {
  const c = [u.i, ...(has(s, 'symbiosis') ? near4[u.i] : [])];
  return c.filter((i) => { const t = s.tiles[i]; return !t.live && !t.b && t.t !== 'basin'; });
}

// ---------- blight ----------
const domed = (s, i) => s.cities.some((c) => c.dome && dist(c.i, i) <= 1);
/** Terrain blight can never take. */
export function immune(s, i) {
  const t = s.tiles[i];
  return t.t === 'mountain' || t.imp === 'grove' || (t.t === 'basin' && t.live) || domed(s, i);
}
export function guardOf(s, i) {
  return s.units.find((u) => u.i === i) || s.units.find((u) => UNITS[u.k].guard && dist(u.i, i) <= 1) || null;
}
function network(s, nest) {
  const seen = new Set([nest.i]), q = [nest.i];
  while (q.length) for (const j of near4[q.shift()]) if (!seen.has(j) && s.tiles[j].b && s.tiles[j].b.n === nest.id && s.tiles[j].nest === null) { seen.add(j); q.push(j); }
  return seen;
}
/** What happens to a marked tile if you end the turn now: 'take', 'warn' (time left), 'held' or 'cut'. */
export function markFate(s, m) {
  const nest = s.nests[m.n];
  if (!nest.alive) return 'cut';
  const net = network(s, nest);
  if (!near4[m.i].some((j) => net.has(j))) return 'cut';
  if (immune(s, m.i) || guardOf(s, m.i)) return 'held';
  return m.left > 1 ? 'warn' : 'take';
}
const holdFor = (s, i) => (cityAt(s, i) ? 3 : s.tiles[i].live ? 2 : 1);

function planMarks(s) {
  const goal = new Map(), q = [];
  s.tiles.forEach((t, i) => { if (t.live && !t.b && !immune(s, i)) { goal.set(i, 0); q.push(i); } });
  while (q.length) { const i = q.shift(); for (const j of near4[i]) if (!goal.has(j) && !immune(s, j)) { goal.set(j, goal.get(i) + 1); q.push(j); } }
  const old = s.marks, marks = [], used = new Set();
  for (const nest of s.nests) {
    if (!nest.alive) continue;
    const net = network(s, nest), cand = new Set();
    for (const i of net) for (const j of near4[i]) if (!s.tiles[j].b && !immune(s, j) && !used.has(j) && !guardOf(s, j)) cand.add(j);
    let room = strands(s);
    for (const m of old) if (m.n === nest.id && cand.has(m.i) && room > 0 && m.left < m.max) { marks.push(m); used.add(m.i); cand.delete(m.i); room--; }
    const order = [...cand].sort((a, b) => (goal.get(a) ?? 99) - (goal.get(b) ?? 99) || hash(s.seed, a) - hash(s.seed, b));
    for (const i of order.slice(0, room)) { const h = holdFor(s, i); marks.push({ i, n: nest.id, left: h, max: h }); used.add(i); }
  }
  s.marks = marks;
}

function wither(s, ev) {
  const keep = new Set();
  for (const n of s.nests) if (n.alive) network(s, n).forEach((i) => keep.add(i));
  let step = 0;
  s.tiles.forEach((t, i) => { if (t.b && !keep.has(i)) { t.b = null; s.stats.cleared++; if (has(s, 'purifier')) bloom(s, i, ev, true); else ev.push({ t: 'wither', i, step: step++ }); } });
}

function bloom(s, i, ev, quiet) {
  const t = s.tiles[i];
  if (t.live || t.b || t.t === 'basin') return false;
  t.live = true;
  ev.push({ t: 'bloom', i, quiet });
  return true;
}

// ---------- mutations (each returns a list of events for the view) ----------
function addUnit(s, k, i, home) {
  const u = { id: s.nextId++, k, i, hp: UNITS[k].hp, moved: false, acted: false, fresh: true, home };
  if (UNITS[k].loads) u.loads = UNITS[k].loads;
  s.units.push(u);
  return u;
}
function claim(s, c, r) { s.tiles.forEach((t, i) => { if (t.city === null && dist(i, c.i) <= r) t.city = c.id; }); }
function foundCity(s, i, capital) {
  const id = s.nextId++;
  const c = { id, i, name: NAMES[(s.nameOffset + s.founded++) % NAMES.length], level: 1, pop: 0, solar: 0, dome: false, capital, r: 1 };
  s.cities.push(c);
  Object.assign(s.tiles[i], { site: false, live: true, t: 'plain', r: null, imp: null });
  claim(s, c, 1);
  s.tiles[i].city = id;
  return c;
}
function grow(s, c, n, ev) {
  c.pop += n;
  ev.push({ t: 'grow', i: c.i, n });
  while (c.pop >= need(c)) { c.pop -= need(c); c.level++; s.pending.push({ city: c.id, level: c.level }); ev.push({ t: 'level', i: c.i, level: c.level }); }
}
function freeSpot(s, i) {
  const probe = { k: 'rover' };
  if (!unitAt(s, i)) return i;
  const seen = new Set([i]), q = [i];
  while (q.length) for (const j of near8[q.shift()]) {
    if (seen.has(j)) continue;
    seen.add(j); q.push(j);
    if (!unitAt(s, j) && canStand(s, probe, j)) return j;
  }
  return -1;
}
function killUnit(s, u, ev) { s.units = s.units.filter((x) => x !== u); ev.push({ t: 'lost', i: u.i, k: u.k }); }
function checkGoal(s, ev) {
  if (!s.over && livingPct(s) >= STARS[2]) { finish(s, ev, 'full'); }
}
function finish(s, ev, reason) {
  const pct = livingPct(s), stars = reason === 'capital' ? 0 : starsFor(pct);
  s.over = { win: stars > 0, stars, pct, reason, turn: Math.min(s.turn, LAST_TURN) };
  ev.push({ t: 'over' });
}

export function act(s, a) {
  const ev = [];
  if (s.over) return ev;
  const u = a.unit != null ? s.units.find((x) => x.id === a.unit) : null;
  switch (a.type) {
    case 'move': {
      if (!u || !moveTargets(s, u).includes(a.i)) return ev;
      ev.push({ t: 'move', id: u.id, from: u.i, to: a.i });
      u.i = a.i; u.moved = true;
      break;
    }
    case 'attack': {
      if (!u || !attackTargets(s, u).includes(a.i)) return ev;
      const t = s.tiles[a.i], p = preview(s, u, a.i);
      t.b.hp -= p.dmg; u.acted = true; u.moved = true;
      ev.push({ t: 'hit', id: u.id, from: u.i, to: a.i, n: p.dmg, ranged: dist(u.i, a.i) > 1 });
      if (p.kill) {
        s.stats.cleared++;
        if (t.nest !== null) {
          s.nests[t.nest].alive = false; t.nest = null; s.stats.nests++; s.energy += NEST_BOUNTY;
          ev.push({ t: 'nest', i: a.i, n: NEST_BOUNTY });
        } else ev.push({ t: 'clear', i: a.i });
        t.b = null;
        if (has(s, 'purifier')) bloom(s, a.i, ev);
        wither(s, ev);
        s.marks = s.marks.filter((m) => s.nests[m.n].alive);
      } else {
        if (t.nest !== null) s.nests[t.nest].hp = t.b.hp;
        if (p.back) { u.hp -= p.back; ev.push({ t: 'hurt', i: u.i, id: u.id, n: p.back }); if (u.hp <= 0) killUnit(s, u, ev); }
      }
      break;
    }
    case 'seedhere': {
      if (!u || u.k !== 'seeder' || u.acted || u.fresh) return ev;
      const spots = seedSpots(s, u);
      if (!spots.length) return ev;
      spots.forEach((i) => bloom(s, i, ev));
      u.acted = u.moved = true;
      if (--u.loads <= 0) { s.units = s.units.filter((x) => x !== u); ev.push({ t: 'spent', i: u.i }); }
      break;
    }
    case 'found': {
      if (!u || u.acted || u.moved || u.fresh || !s.tiles[u.i].site) return ev;
      const c = foundCity(s, u.i, false);
      u.acted = u.moved = true;
      ev.push({ t: 'found', i: u.i, name: c.name });
      break;
    }
    case 'tile': {
      const o = tileActions(s, a.i).find((x) => x.id === a.id);
      if (!o || !o.ok) return ev;
      const t = s.tiles[a.i];
      s.energy -= o.cost;
      if (a.id === 'lake') { t.live = true; ev.push({ t: 'bloom', i: a.i }); }
      else if (a.id === 'grove') { t.imp = 'grove'; ev.push({ t: 'built', i: a.i }); }
      else {
        if (a.id !== 'seed') { t.r = null; if (a.id !== 'moss') t.imp = a.id === 'ice' ? 'pond' : a.id; }
        if (!bloom(s, a.i, ev)) ev.push({ t: 'built', i: a.i });
      }
      if (o.pop) grow(s, cityById(s, t.city), o.pop, ev);
      break;
    }
    case 'build': {
      const c = cityById(s, a.city), o = c && buildOptions(s, c).find((x) => x.k === a.k);
      if (!o || o.why) return ev;
      s.energy -= UNITS[a.k].cost;
      addUnit(s, a.k, c.i, c.id);
      ev.push({ t: 'spawn', i: c.i });
      break;
    }
    case 'tech': {
      if (techState(s, a.id) !== 'ready') return ev;
      s.energy -= techCost(s, a.id);
      s.techs.push(a.id);
      ev.push({ t: 'tech', id: a.id });
      break;
    }
    case 'reward': {
      const p = s.pending[0];
      if (!p || !rewardChoices(p.level).includes(a.id)) return ev;
      s.pending.shift();
      const c = cityById(s, p.city);
      if (!c) return ev;
      if (a.id === 'solar') c.solar++;
      if (a.id === 'cache') { s.energy += 8; ev.push({ t: 'energy', i: c.i, n: 8 }); }
      if (a.id === 'borders') { c.r++; claim(s, c, c.r); }
      if (a.id === 'dome') c.dome = true;
      if (a.id === 'settlers') grow(s, c, 3, ev);
      if (a.id === 'rover' || a.id === 'colossus') { const i = freeSpot(s, c.i); if (i >= 0) { addUnit(s, a.id, i, c.id); ev.push({ t: 'spawn', i }); } }
      if (a.id === 'spring') territory(s, c).forEach((i) => { const t = s.tiles[i]; if (t.b || t.live) return; if (t.t === 'basin') { t.live = true; ev.push({ t: 'bloom', i }); } else bloom(s, i, ev); });
      ev.push({ t: 'reward', i: c.i, id: a.id });
      break;
    }
    case 'end': return endTurn(s);
    default: return ev;
  }
  checkGoal(s, ev);
  return ev;
}

function endTurn(s) {
  const ev = [];
  if (s.pending.length) return ev;
  // 1. idle units repair
  for (const u of s.units) if (!u.moved && !u.acted && !u.fresh && u.hp < UNITS[u.k].hp) {
    const n = Math.min(UNITS[u.k].hp - u.hp, s.tiles[u.i].city !== null ? 5 : 3);
    u.hp += n; ev.push({ t: 'heal', i: u.i, id: u.id, n });
  }
  // 2. lakes spread life
  if (has(s, 'cloudworks')) s.tiles.forEach((t, i) => {
    if (t.t !== 'basin' || !t.live) return;
    const j = near4[i].find((k) => !s.tiles[k].live && !s.tiles[k].b && s.tiles[k].t !== 'basin');
    if (j !== undefined) bloom(s, j, ev);
  });
  // 3. marked tiles resolve, exactly as shown
  const fates = s.marks.map((m) => [m, markFate(s, m)]);
  s.marks = [];
  for (const [m, f] of fates) {
    const t = s.tiles[m.i];
    if (f === 'held') { s.stats.held++; ev.push({ t: 'held', i: m.i }); }
    else if (f === 'warn') { m.left--; s.marks.push(m); ev.push({ t: 'warn', i: m.i, left: m.left }); }
    else if (f === 'take') {
      const c = cityAt(s, m.i);
      if (c) {
        s.cities = s.cities.filter((x) => x !== c);
        s.tiles.forEach((x) => { if (x.city === c.id) x.city = null; });
        s.units.forEach((u) => { if (u.home === c.id) u.home = null; });
        t.site = true;
        ev.push({ t: 'cityLost', i: m.i, name: c.name });
      }
      Object.assign(t, { live: false, imp: null, r: null, b: { n: m.n, hp: YOUNG_HP, age: 0 } });
      ev.push({ t: 'blight', i: m.i });
      if (c && c.capital) { finish(s, ev, 'capital'); return ev; }
    }
  }
  // 4. blight ages; nests lash out at anything touching them
  s.tiles.forEach((t, i) => {
    if (!t.b) return;
    if (t.nest === null) {
      const was = maxHp(t); t.b.age++; const now = maxHp(t);
      t.b.hp = Math.min(now, t.b.hp + (now > was ? now - was : 2));
    } else for (const u of s.units.filter((x) => dist(x.i, i) <= 1)) { u.hp -= LASH; ev.push({ t: 'hurt', i: u.i, id: u.id, n: LASH, lash: i }); if (u.hp <= 0) killUnit(s, u, ev); }
  });
  // 5. next turn
  if (livingPct(s) >= STARS[2]) { finish(s, ev, 'full'); return ev; }
  if (s.turn >= LAST_TURN) { finish(s, ev, 'time'); return ev; }
  s.turn++;
  const e = income(s);
  s.energy += e;
  s.units.forEach((u) => { u.moved = u.acted = u.fresh = false; });
  ev.push({ t: 'turn', n: s.turn, e, awaken: s.turn === DIFFS[s.diff].awaken });
  planMarks(s);
  return ev;
}
