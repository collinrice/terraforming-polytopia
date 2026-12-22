// Does careful placement matter, and does the game have a tipping point?
import * as G from './rules.js';
function rand(seed) { return () => (seed = (seed * 48271) % 2147483647) / 2147483647; }
export function play(seed, mode, careful) {
  const s = G.newGame(seed, mode), R = rand(seed + 9), pick = (a) => a[Math.floor(R() * a.length)];
  while (!s.over) {
    // scouting: step toward the most fog
    const order = mode === 'five' && s.rest.explore < 3 && s.turn > 2 ? [] : s.scouts;
    for (const u of order) for (let k = 0; k < 4; k++) {
      const m = [...G.steps(s, u)].filter(([i]) => i !== u.i).map(([i, d]) => ({ i, d, v: G.near[i].filter((j) => !s.tiles[j].seen).length / d })).sort((a, b) => b.v - a.v)[0];
      if (!m) break;
      if (m.v === 0 && s.tiles.every((t) => t.seen)) break;
      if (m.v === 0) { const f = s.tiles.findIndex((t) => !t.seen); m.i = [...G.steps(s, u).keys()].sort((a, b) => G.dist(a, f) - G.dist(b, f))[0]; }
      G.act(s, { type: 'explore', id: u.id, i: m.i });
      if (G.canSettle(s, u) && s.cities.length < 4) G.act(s, { type: 'settle', id: u.id });
    }
    for (let guard = 0; guard < 30 && !s.over; guard++) {
      const site = s.scouts.find((u) => G.canSettle(s, u) && s.cities.length < 4);
      if (site && G.act(s, { type: 'settle', id: site.id })) continue;
      const l = [];
      s.tiles.forEach((t, i) => {
        if (G.canThaw(s, i) && G.canAfford(s, 'thaw', G.thawCost(s, i))) l.push({ type: 'thaw', i, c: G.thawCost(s, i) });
        for (const b in G.BUILDINGS) if (G.canBuild(s, b, i) && (careful !== 'spam' || b === 'heater' || b === 'mine') && G.canAfford(s, 'build', G.buildCost(s, b))) l.push({ type: 'build', b, i, c: G.buildCost(s, b) });
      });
      if (s.turn > 1 && s.tech.length < 4 && s.turn % 2 === 0) { const o = Object.keys(G.BUILDINGS).filter((b) => G.BUILDINGS[b].tech && !s.tech.includes(b)); if (G.act(s, { type: 'research', b: careful ? ['mine', 'mirror', 'pump', 'beacon', 'hub'].find((b) => o.includes(b)) : pick(o) })) continue; }
      if (!l.length) break;
      if (!careful) { G.act(s, pick(l)); continue; }
      l.forEach((a) => { const p = G.preview(s, a); a.v = p ? (p.gain + (a.b === 'mine' ? Math.max(0, 12 - s.turn) : 0)) / (a.c + 0.5) : -9; });
      l.sort((a, b) => b.v - a.v); if (l[0].v < 0.25) { const t = l.filter((a) => a.type === 'thaw').sort((a, b) => a.c - b.c)[0]; if (!t) break; G.act(s, t); continue; } const same = l.filter((a) => a.type === l[0].type && a.b === l[0].b); G.act(s, careful === 'anywhere' && l[0].type === 'build' ? pick(same) : l[0]);
    }
    if (!s.over) G.act(s, { type: 'end' });
  }
  return s;
}
if (process.argv[1]?.endsWith('balance.js')) {
  Object.assign(G.T, JSON.parse(process.argv[2] || '{}'));
  const n = +process.argv[3] || 150;
  for (const mode of ['energy', 'five']) for (const careful of [true, 'anywhere', 'spam', false]) {
    const built = {}; let win = 0, turn = 0, frozen = 0, time = 0, big = 0; const curve = Array(G.TURNS).fill(0), cnt = Array(G.TURNS).fill(0);
    for (let k = 1; k <= n; k++) { const s = play(k * 77, mode, careful); if (s.over.win) { win++; turn += s.turn; } else if (s.over.why === 'frozen') frozen++; else time++; s.tiles.forEach((t) => { if (t.b) built[t.b] = (built[t.b] || 0) + 1 / n; }); s.log.forEach((w, i) => { curve[i] += w; cnt[i]++; }); big += Math.max(0, ...s.log.map((w, i) => w - (s.log[i - 1] ?? w))); }
    console.log(mode.padEnd(6), ({ true: 'plans', anywhere: 'random spots', spam: 'heater spam', false: 'careless' })[careful].padEnd(12), `win ${Math.round((win / n) * 100)}%`, `avg win turn ${(turn / win).toFixed(1)}`, `frozen ${frozen} time ${time}`, `biggest jump ${(big / n).toFixed(0)}`, '| warmth', curve.map((w, i) => (cnt[i] ? Math.round(w / cnt[i]) : '-')).join(' '), '|', Object.entries(built).map(([k, v]) => k + ' ' + v.toFixed(1)).join(', '));
  }
}
