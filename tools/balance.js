import * as G from '../js/rules.js';
import { playTurn } from './bot.js';
const games = 200;
for (const diff of Object.keys(G.DIFFS)) for (const skill of [0, 1]) {
  const stars = [0, 0, 0, 0], at = {}; let pct = 0, cities = 0, lost = 0, nests = 0, turns = 0, inc = {};
  for (let seed = 1; seed <= games; seed++) {
    const s = G.newGame({ seed, diff });
    while (!s.over) { playTurn(s, skill); if ([5, 10, 15, 20, 25].includes(s.turn)) { at[s.turn] = (at[s.turn] || 0) + G.livingPct(s) / games; inc[s.turn] = (inc[s.turn] || 0) + G.income(s) / games; } }
    stars[s.over.stars]++; pct += s.over.pct / games; cities += s.cities.length / games; lost += s.over.reason === 'capital'; nests += s.stats.nests / games; turns += s.over.turn / games;
  }
  const f = (o) => Object.entries(o).map(([k, v]) => `${k}:${v.toFixed(0)}`).join(' ');
  console.log(diff.padEnd(9), skill ? 'defends' : 'ignores', '| stars 0-3', stars.join('/'), '| pct', pct.toFixed(0), '| cities', cities.toFixed(1), '| capital lost', lost, '| nests', nests.toFixed(1), '| len', turns.toFixed(1), '| living', f(at), '| income', f(inc));
}
