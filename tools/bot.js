// A deliberately ordinary player, used to balance the game and to fuzz the rules.
import * as G from '../js/rules.js';

export function playTurn(s, skill = 1) {
  const reward = () => { while (s.pending.length && !s.over) { const L = s.pending[0].level; G.act(s, { type: 'reward', id: { 2: 'solar', 3: 'borders', 4: 'settlers' }[L] || 'spring' }); } };
  reward();
  const sites = () => s.tiles.map((t, i) => (t.site && !t.b ? i : -1)).filter((i) => i >= 0);
  const go = (u, goals) => {
    if (!goals.length) return;
    const field = new Map(goals.map((g) => [g, 0])), q = [...goals];
    while (q.length) { const i = q.shift(); for (const j of G.near8[i]) if (!field.has(j) && !s.tiles[j].b && (s.tiles[j].t !== 'mountain' || G.has(s, 'drilling'))) { field.set(j, field.get(i) + 1); q.push(j); } }
    const m = G.moveTargets(s, u).filter((i) => field.has(i)).sort((a, b) => field.get(a) - field.get(b))[0];
    if (m !== undefined && field.get(m) < (field.get(u.i) ?? 99)) G.act(s, { type: 'move', unit: u.id, i: m });
  };
  for (const u of [...s.units]) {
    if (s.over) return;
    if (G.unitActions(s, u).some((a) => a.id === 'found' && a.ok)) { G.act(s, { type: 'found', unit: u.id }); continue; }
    if (u.k === 'seeder') {
      const open = s.tiles.map((t, i) => (!t.live && !t.b && t.t === 'plain' && t.city === null && !G.unitAt(s, i) ? i : -1)).filter((i) => i >= 0);
      if (!G.unitActions(s, u)[0]?.ok || s.tiles[u.i].city !== null) go(u, open);
      G.act(s, { type: 'seedhere', unit: u.id });
      continue;
    }
    const strike = () => {
      const best = G.attackTargets(s, u).map((i) => ({ i, p: G.preview(s, u, i) })).filter((x) => !x.p.dies && (u.hp > 5 || x.p.kill)).sort((a, b) => b.p.kill - a.p.kill || b.p.dmg - a.p.dmg)[0];
      if (best) G.act(s, { type: 'attack', unit: u.id, i: best.i });
      return !!best;
    };
    if (strike()) continue;
    const free = sites().filter((i) => !G.unitAt(s, i) || G.unitAt(s, i) === u);
    if (free.includes(u.i)) continue;
    if (u.k === 'rover' && free.length) go(u, free);
    else if (skill > 0 && u.hp > 5) go(u, s.marks.filter((m) => G.markFate(s, m) !== 'cut').flatMap((m) => [m.i, ...G.near8[m.i]]).filter((i) => !G.unitAt(s, i) && !s.tiles[i].b));
    else if (G.cityAt(s, u.i)) { const m = G.moveTargets(s, u)[0]; if (m !== undefined) G.act(s, { type: 'move', unit: u.id, i: m }); }
    if (s.units.includes(u)) strike();
  }
  const count = (k) => s.units.filter((u) => u.k === k).length;
  for (let guard = 0; guard < 60 && !s.over; guard++) {
    reward();
    const acts = s.tiles.flatMap((_, i) => G.tileActions(s, i).filter((a) => a.ok).map((a) => ({ ...a, i })));
    const pop = acts.filter((a) => a.pop).sort((a, b) => a.cost / a.pop - b.cost / b.pop)[0];
    if (pop) { G.act(s, { type: 'tile', i: pop.i, id: pop.id }); continue; }
    const city = s.cities.find((c) => G.buildOptions(s, c).some((o) => !o.why));
    const want = count('rover') < Math.min(2, sites().length) ? 'rover' : skill > 0 && count('warden') < 1 + s.turn / 7 ? 'warden' : count('seeder') < 2 && s.turn > 7 && s.turn < 27 ? 'seeder' : null;
    if (city && want && s.energy >= G.UNITS[want].cost) { G.act(s, { type: 'build', city: city.id, k: want }); continue; }
    if (want && city && s.turn < 6) break;
    const tech = ['hydrology', 'greenhouses', 'drilling', 'canopy', 'rainmaking', 'cloudworks'].find((t) => !G.has(s, t) && G.techState(s, t) !== 'locked');
    if (tech && s.turn < 24) { if (G.techState(s, tech) === 'ready') { G.act(s, { type: 'tech', id: tech }); continue; } if (s.turn % 3) break; }
    const seed = acts.find((a) => a.id === 'seed');
    if (seed && s.turn > 5) { G.act(s, { type: 'tile', i: seed.i, id: 'seed' }); continue; }
    break;
  }
  if (!s.over) { reward(); G.act(s, { type: 'end' }); }
}
