import * as G from './rules.js';
import { createView } from './view.js';
import * as A from './audio.js';

const $ = (q) => document.querySelector(q);
const ui = $('#ui'), modal = $('#modal'), labels = $('#labels'), canvas = $('#board');
const svg = (d, vb = 24) => `<svg viewBox="0 0 ${vb} ${vb}" aria-hidden="true"><path d="${d}"/></svg>`;
const I = {
  bolt: svg('M13.8 1.6 4.6 13.2c-.5.6 0 1.5.8 1.5h5l-1.3 7c-.2 1 1 1.5 1.7.7l8.7-11.5c.5-.7 0-1.5-.8-1.5h-4.8l1.5-7c.2-1-1-1.5-1.6-.8z'),
  star: svg('M12 1.8c.6 0 1 .3 1.3.9l2.5 5.2 5.7.8c1.2.2 1.7 1.6.8 2.5l-4.1 4 1 5.7c.2 1.2-1 2.1-2.1 1.5L12 19.7l-5.1 2.7c-1.1.6-2.3-.3-2.1-1.5l1-5.7-4.1-4c-.9-.9-.4-2.3.8-2.5l5.7-.8 2.5-5.2c.3-.6.7-.9 1.3-.9z'),
  menu: svg('M4 5h16a1.5 1.5 0 0 1 0 3H4a1.5 1.5 0 0 1 0-3zm0 5.5h16a1.5 1.5 0 0 1 0 3H4a1.5 1.5 0 0 1 0-3zM4 16h16a1.5 1.5 0 0 1 0 3H4a1.5 1.5 0 0 1 0-3z'),
  undo: svg('M9.7 3.4a1.5 1.5 0 0 1 0 2.1L7.7 7.5H14a6.5 6.5 0 0 1 0 13H8a1.5 1.5 0 0 1 0-3h6a3.5 3.5 0 0 0 0-7H7.7l2 2a1.5 1.5 0 1 1-2.1 2.1L3 10a1.5 1.5 0 0 1 0-2.1l4.6-4.5a1.5 1.5 0 0 1 2.1 0z'),
  next: svg('M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm-2 5.7c0-1.1 1.2-1.7 2.1-1.1l5 4.3c.7.6.7 1.6 0 2.2l-5 4.3c-.9.6-2.1 0-2.1-1.1z'),
  tech: svg('M9 2h6a1.3 1.3 0 0 1 0 2.6v4.2l5.2 8.9c1.1 1.9-.2 4.3-2.5 4.3H6.3c-2.3 0-3.6-2.4-2.5-4.3L9 8.8V4.6A1.3 1.3 0 0 1 9 2zm-.6 12h7.2l-2.5-4.3V5h-2.2v4.7z'),
  x: svg('M4.2 4.2a1.7 1.7 0 0 1 2.4 0L12 9.6l5.4-5.4a1.7 1.7 0 1 1 2.4 2.4L14.4 12l5.4 5.4a1.7 1.7 0 1 1-2.4 2.4L12 14.4l-5.4 5.4a1.7 1.7 0 1 1-2.4-2.4L9.6 12 4.2 6.6a1.7 1.7 0 0 1 0-2.4z'),
};

// ---------- storage ----------
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(`rustbloom.${k}`)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(`rustbloom.${k}`, JSON.stringify(v)); } catch { /* private mode: play on without saving */ } },
};
Object.assign(A.prefs, store.get('audio', {}));
let best = store.get('best', {}), diff = store.get('diff', 'standard'), tips = store.get('tips', { step: 0 });

const view = createView(canvas);
const pics = view.thumbs(['moss', 'ice', 'farm', 'grove', 'mine', 'mountain', 'seed', 'lake', 'solar', 'cache', 'dome', 'settlers', 'borders', ...Object.keys(G.UNITS).map((k) => `unit:${k}`)]);
const pic = (n) => `<img alt="" src="${pics[n] || pics[`unit:${n}`]}">`;

let S = null, past = [], sel = null, screen = 'home', busy = false, techSel = null, lastPanel = '';

// ---------- acting ----------
const fresh = () => G.newGame({ seed: Math.floor(Math.random() * 1e9), diff });
const save = () => store.set('save', S.over ? null : S);
const selUnit = () => (sel?.kind === 'unit' ? S.units.find((u) => u.id === sel.id) || null : null);

function act(a) {
  if (busy || S.over) return;
  const before = JSON.stringify(S), ev = G.act(S, a);
  if (!ev.length) { A.play('no'); return; }
  if (a.type === 'end') past = []; else past.push(before);
  save(); perform(ev, a.type === 'end');
}
function undo() {
  if (!past.length || busy) return;
  S = JSON.parse(past.pop()); save(); A.play('tap');
  if (sel?.kind === 'unit' && !selUnit()) sel = null;
  modal.className = ''; modal.innerHTML = '';
  view.sync(S); render();
}

const GREEN = ['#a6e35a', '#7ed04b', '#ffd84d', '#ff9ec4'], PINK = ['#ff4fa0', '#6d2a75', '#ffa3cf'], RUST = ['#e07a4b', '#fff3df'];
function perform(ev, ending) {
  const delays = new Map(); let t = 0;
  const cue = (ms, fn) => view.later(ms, fn), sound = (ms, n) => cue(ms, () => A.play(n));
  let lostAt = 0;
  for (const e of ev) {
    const i = e.i;
    switch (e.t) {
      case 'move': A.play('move'); break;
      case 'bloom': delays.set(i, t); cue(t, () => { A.play('bloom'); view.burst(i, GREEN, 14); }); t += ending ? 110 : 80; break;
      case 'built': delays.set(i, 0); A.play('build'); view.burst(i, GREEN, 12); break;
      case 'grow': cue(t, () => float(i, `+${e.n} growth`)); break;
      case 'level': cue(t + 250, () => { A.play('level'); view.burst(i, ['#ffcb3d', '#2f6bff', '#fff'], 30, { up: 3.6 }); }); break;
      case 'spawn': A.play('build'); view.burst(i, ['#fff', '#2f6bff'], 10); break;
      case 'found': A.play('level'); view.burst(i, ['#ffcb3d', '#fff', '#2f6bff'], 34, { up: 3.6 }); toast(`${e.name} founded`); break;
      case 'energy': float(i, `+${e.n} energy`); A.play('tech'); break;
      case 'reward': A.play('build'); view.burst(i, ['#ffcb3d', '#fff'], 18, { up: 3 }); break;
      case 'tech': A.play('tech'); toast(`${G.TECHS[e.id].name} learned`); break;
      case 'hit': if (e.ranged) view.beam(e.from, e.to); else view.snap(e.from, e.to); t = Math.max(t, 170); lostAt = 400; cue(t, () => { A.play('hit'); view.shake(e.to); view.burst(e.to, PINK, 14, { y: 0.3 }); float(e.to, `−${e.n}`); }); break;
      case 'clear': delays.set(i, t); sound(t, 'clear'); break;
      case 'nest': delays.set(i, t); cue(t, () => { A.play('nest'); view.burst(i, [...PINK, '#ffcb3d'], 60, { up: 5, spread: 3, size: 0.15 }); float(i, `+${e.n} energy`); toast('Nest destroyed'); }); t += 300; break;
      case 'wither': { const d = t + 120 + e.step * 70; delays.set(i, d); cue(d, () => { view.burst(i, ['#6d2a75', '#a0587a'], 8); if (e.step < 6) A.play('clear'); }); break; }
      case 'hurt': cue(t + 120, () => { A.play('hurt'); float(i, `−${e.n}`); }); break;
      case 'lost': lostAt = t + 250; cue(lostAt, () => { view.burst(i, ['#fff', '#2f6bff', '#3a2a4d'], 20); toast(`${G.UNITS[e.k].name} lost`, true); }); break;
      case 'heal': cue(t, () => float(i, `+${e.n}`)); break;
      case 'held': cue(t, () => { A.play('held'); view.burst(i, ['#fff', '#9fe8f5'], 12); float(i, 'Held'); }); t += 160; break;
      case 'warn': cue(t, () => view.shake(i, 0.04)); t += 100; break;
      case 'blight': delays.set(i, t); cue(t, () => { A.play('blight'); view.burst(i, PINK, 16); view.shake(i); }); t += 200; break;
      case 'cityLost': toast(`${e.name} was overrun. Clear the blight to settle it again.`, true); break;
      case 'turn': cue(t + 120, () => A.play('turn')); if (e.awaken) cue(t + 350, () => { A.play('awaken'); toast('The nests have woken. Each now grows two vines a turn.', true); }); break;
      default:
    }
  }
  view.sync(S, { delays, spare: lostAt });
  const levelled = S.pending.length > 0, over = S.over;
  if (sel?.kind === 'unit' && !selUnit()) sel = null;
  if (ending) {
    sel = null; busy = true; render();
    cue(Math.min(t + 150, 2400), () => { busy = false; render(); if (over) finish(); });
  } else {
    render();
    if (over) { busy = true; cue(t + 700, () => { busy = false; finish(); }); } else if (levelled && ev.some((e) => e.t === 'level' || e.t === 'reward')) { busy = true; cue(t + 550, () => { busy = false; rewardModal(); }); }
  }
}
function finish() {
  const o = S.over, b = best[S.diff];
  o.record = !b || o.pct > b.pct;
  if (o.record && o.win) { best[S.diff] = { pct: o.pct, stars: o.stars }; store.set('best', best); }
  store.set('save', null); sel = null; screen = 'over'; render(); overModal();
}

// ---------- selecting ----------
function select(n) { sel = n; if (n) A.play('tap'); render(); }
function tapTile(i) {
  if (busy || S.over || screen !== 'game') return;
  if (i < 0) return select(null);
  const u = selUnit();
  if (u) {
    if (G.attackTargets(S, u).includes(i)) { act({ type: 'attack', unit: u.id, i }); return settle(); }
    if (G.moveTargets(S, u).includes(i)) { act({ type: 'move', unit: u.id, i }); return settle(); }
  }
  const here = G.unitAt(S, i);
  if (here && !(sel?.kind === 'unit' && sel.id === here.id)) return select({ kind: 'unit', id: here.id });
  if (sel?.kind === 'tile' && sel.i === i) return select(null);
  select({ kind: 'tile', i });
}
function settle() { const u = selUnit(); if (u && !ready(u)) { sel = null; render(); } }
const ready = (u) => !u.acted && !u.fresh && (!u.moved || G.attackTargets(S, u).length > 0 || G.unitActions(S, u).some((a) => a.ok));
function nextUnit() {
  const l = S.units.filter(ready); if (!l.length) return;
  const u = l[(l.findIndex((x) => x.id === sel?.id) + 1) % l.length];
  select({ kind: 'unit', id: u.id }); view.focus(u.i);
}

// ---------- tutorial ----------
const TIPS = [
  { text: 'Tap the moss beside your city, then gather it.', hint: () => S.tiles.flatMap((t, i) => (t.r === 'moss' && t.city !== null ? [i] : [])).slice(0, 2), done: () => S.cities[0]?.pop > 0 || S.cities[0]?.level > 1 },
  { text: 'Now tap your Rover. Move it toward a crashed pod.', hint: () => (selUnit() ? S.tiles.flatMap((t, i) => (t.site ? [i] : [])) : [S.units[0]?.i].filter((x) => x != null)), done: () => S.units.some((u) => u.moved) || S.turn > 1 },
  { text: 'Pink marks show exactly where blight grows next. End your turn.', hint: () => [], done: () => S.turn > 1 },
  { text: 'Reach a pod, wait there one turn, then found a settlement.', hint: () => S.tiles.flatMap((t, i) => (t.site ? [i] : [])), done: () => S.cities.length > 1 },
  { text: 'Build a Warden. Tap your city, or its name.', hint: () => [], done: () => S.units.some((u) => u.k === 'warden') },
  { text: 'A unit on a pink mark holds it. Cut a vine and all beyond it withers.', hint: () => [], done: () => S.stats.held + S.stats.cleared > 0 },
  { text: 'Seed bare land in your borders. Reach 45% living land to win.', hint: () => [], done: () => S.turn > 11 },
];
function currentTip() { while (tips.step < TIPS.length && TIPS[tips.step].done()) { tips.step++; store.set('tips', tips); } return TIPS[tips.step] || null; }

// ---------- drawing the interface ----------
function render() {
  if (screen !== 'game') { ui.innerHTML = ''; labels.innerHTML = ''; tags = []; view.overlay({}); lastPanel = ''; return; }
  const pct = G.livingPct(S), goal = G.STARS[2], tip = currentTip(), left = S.units.filter(ready).length, can = Object.keys(G.TECHS).filter((t) => G.techState(S, t) === 'ready').length;
  const p = panel(), key = sel ? `${sel.kind}${sel.id ?? sel.i}` : '', scroll = ui.querySelector('.acts')?.scrollLeft || 0;
  const wake = G.DIFFS[S.diff].awaken - S.turn;
  ui.innerHTML = `
  <div class="hud"><div class="hud-row"><div class="stat num" aria-label="Energy">${I.bolt}${S.energy}<small>+${G.income(S)}</small></div><div class="turn num">Turn ${S.turn} of ${G.LAST_TURN}</div><div class="right"><button class="icon-btn" data-do="menu" aria-label="Menu">${I.menu}</button></div></div>
  <div class="life num"><i style="width:${Math.min(100, (pct / goal) * 100)}%"></i><b>${Math.floor(pct)}% living</b>${G.STARS.map((s) => `<span class="${pct >= s ? 'on' : ''}" style="left:${(s / goal) * 100}%">${I.star}</span>`).join('')}</div>
  ${tip && !sel ? `<div class="tip"><span>${tip.text}</span><button data-do="skiptip" aria-label="Hide tips">${I.x}</button></div>` : !sel && wake > 0 && wake <= 2 ? `<div class="tip" style="padding-block:9px;padding-right:14px">Nests wake in ${wake} turn${wake > 1 ? 's' : ''} and grow twice as fast.</div>` : ''}</div>
  <div class="bottom">${p ? `<div class="panel ${key === lastPanel ? 'still' : ''}">${p}</div>` : ''}
  <div class="dock"><button class="btn sq" data-do="undo" aria-label="Undo" ${past.length ? '' : 'disabled'}>${I.undo}</button><button class="btn sq" data-do="tech" aria-label="Technology">${I.tech}${can ? `<span class="badge sun">${can}</span>` : ''}</button><button class="btn sq" data-do="next" aria-label="Next ready unit" ${left ? '' : 'disabled'}>${I.next}${left ? `<span class="badge">${left}</span>` : ''}</button><button class="btn main" data-do="end" ${busy ? 'disabled style="color:#fff"' : ''}>${busy ? 'Blight grows' : S.turn === G.LAST_TURN ? 'Finish' : 'End turn'}</button></div></div>`;
  lastPanel = key; const ac = ui.querySelector('.acts'); if (ac) ac.scrollLeft = scroll;
  const u = selUnit(), attacks = u && !busy ? G.attackTargets(S, u) : [];
  view.overlay({ selected: u ? u.i : sel?.kind === 'tile' ? sel.i : null, moves: u && !busy ? G.moveTargets(S, u) : [], attacks, hints: tip && !busy ? tip.hint() : [] });
  drawLabels(u, attacks); A.setWarmth(pct / goal);
}
const cost = (n) => (n ? `${I.bolt}${n}` : 'Free');
const head = (img, title, sub, extra = '', warn = false) => `<div class="head">${img}<div class="grow"><h2>${title}</h2>${sub ? `<p class="${warn ? 'warn' : ''}">${sub}</p>` : ''}${extra}</div><button class="icon-btn" data-do="close" aria-label="Close" style="box-shadow:none;background:var(--paper-2)">${I.x}</button></div>`;
const pips = (n, of) => `<div class="pips">${Array.from({ length: of }, (_, k) => `<i class="${k < n ? 'on' : ''}"></i>`).join('')}</div>`;

function panel() {
  if (!sel || busy) return '';
  const u = selUnit();
  if (u) {
    const k = G.UNITS[u.k], acts = G.unitActions(S, u);
    const hits = G.attackTargets(S, u).some((i) => { const q = G.preview(S, u, i); return !q.kill && q.back; });
    const status = u.fresh ? 'Ready next turn.' : u.acted ? 'Done for this turn.' : hits ? 'Red is damage you deal. White is damage you take back.' : k.desc;
    return head(pic(u.k), k.name, status, `<div class="facts num"><span>Health <b>${u.hp}/${k.hp}</b></span>${k.loads ? `<span>Loads <b>${u.loads}</b></span>` : `<span>Attack <b>${k.atk}</b></span>`}<span>Moves <b>${k.move}</b></span></div>`)
      + (acts.length ? `<div class="acts">${acts.map((a) => `<button class="act ${a.ok ? '' : 'off'}" data-do="unit" data-id="${a.id}" data-why="${a.why || ''}">${pic(a.id === 'found' ? 'borders' : 'seed')}<strong>${a.name}</strong><span>${a.ok ? (a.id === 'found' ? 'New city' : `${u.loads} left`) : 'Not now'}</span></button>`).join('')}</div>` : '');
  }
  const i = sel.i, t = S.tiles[i], c = G.cityAt(S, i), m = S.marks.find((x) => x.i === i), f = m && G.markFate(S, m);
  const threat = !m || f === 'cut' ? '' : f === 'held' ? 'Your unit is holding back the blight here.' : m.left > 1 ? `Blight takes this in ${m.left} turns unless you hold it.` : 'Blight takes this when you end the turn.';
  if (c) {
    const mine = G.unitsOf(S, c).length, block = G.unitAt(S, c.i) ? 'Move the unit out to build another here.' : mine >= G.capOf(c) ? 'Full. Level up to support more units.' : '';
    return head('', c.name, threat && f !== 'held' ? threat : `Level ${c.level}${c.capital ? ' capital' : ' settlement'}. ${block || (G.thriving(S, c) ? 'Thriving: +2 energy a turn.' : c.capital ? 'Lose it and the game ends.' : '')}`, `${pips(c.pop, G.need(c))}<div class="facts num" style="margin-top:6px"><span>Growth <b>${c.pop}/${G.need(c)}</b></span><span>Energy <b>+${G.cityIncome(S, c)}</b></span><span>Units <b>${mine}/${G.capOf(c)}</b></span></div>`, !!threat && f !== 'held')
      + `<div class="acts">${G.buildOptions(S, c).map((o) => `<button class="act ${o.why ? 'off' : ''}" data-do="build" data-id="${o.k}" data-why="${o.why || ''}">${pic(o.k)}<strong>${G.UNITS[o.k].name}</strong><span>${o.locked ? G.TECHS[G.UNITS[o.k].tech].name : cost(G.UNITS[o.k].cost)}</span></button>`).join('')}</div>`;
  }
  if (t.b) {
    const nest = t.nest !== null, left = nest ? null : t.b.age;
    return head('', nest ? 'Blight nest' : G.isMature(t) ? 'Mature blight' : 'Young blight', nest ? `Destroy it and all its vines die. Hurts units touching it by 2 each turn. Worth 10 energy.` : G.isMature(t) ? 'Tough. Cut the vine anywhere and everything beyond withers.' : `Easy to clear now. It hardens in ${4 - left} turn${4 - left > 1 ? 's' : ''}.`, `<div class="facts num"><span>Health <b>${t.b.hp}/${G.maxHp(t)}</b></span></div>`);
  }
  const acts = G.tileActions(S, i);
  const name = t.site ? 'Crashed pod' : t.t === 'mountain' ? (t.imp === 'mine' ? 'Mine' : t.r ? 'Ore mountain' : 'Mountain') : t.t === 'basin' ? (t.live ? 'Lake' : 'Dry basin') : t.imp === 'farm' ? 'Greenhouse' : t.imp === 'grove' ? 'Grove' : t.r === 'moss' ? 'Moss' : t.r === 'ice' ? 'Buried ice' : t.r === 'soil' ? 'Rich soil' : t.live ? 'Living land' : 'Barren land';
  const guarded = G.immune(S, i) ? 'Blight can never take this.' : '';
  const sub = threat || (t.site ? 'Keep a unit here for a turn to found a settlement.' : t.city === null ? (t.live ? guarded || 'Alive, but outside your borders.' : 'Outside your borders. A Seeder can bring it to life.') : guarded || (acts.length ? 'Inside your borders.' : 'Alive and well.'));
  return head('', name, sub, '', !!threat && f !== 'held') + (acts.length ? `<div class="acts">${acts.map((a) => `<button class="act ${a.ok ? '' : 'off'}" data-do="tile" data-id="${a.id}" data-why="${a.locked ? `Needs ${G.TECHS[a.tech].name}` : a.ok ? '' : 'Not enough energy'}">${pic(a.id)}<strong>${a.name}</strong><span>${a.locked ? G.TECHS[a.tech].name : `${cost(a.cost)}${a.pop ? `<em>+${a.pop} growth</em>` : ''}`}</span></button>`).join('')}</div>` : '');
}

let tags = [];
function tag(i, y, html, cls, on) {
  const e = document.createElement(on ? 'button' : 'div'); e.className = 'lab'; e.innerHTML = `<div class="${cls}">${html}</div>`; if (on) e.onclick = on; labels.append(e); tags.push({ e, i, y }); return e;
}
function drawLabels(u, attacks) {
  labels.querySelectorAll('.lab:not(.float)').forEach((e) => e.remove()); tags = tags.filter((t) => t.e.isConnected);
  for (const c of S.cities) tag(c.i, -0.3, `<div class="name"><b>${c.level}</b><span>${c.name}</span></div>${pips(c.pop, G.need(c))}`, `city ${c.capital ? 'cap' : ''}`, () => { if (!busy) select({ kind: 'tile', i: c.i }); });
  for (const x of S.units) if (x.hp < G.UNITS[x.k].hp || x.id === u?.id) tag(x.i, x.k === 'colossus' ? 1.3 : 0.72, x.hp, 'hp');
  for (const i of attacks) { const p = G.preview(S, u, i); tag(i, 0.8, p.kill ? 'Clears' : `<b>${p.dmg}</b>${p.back ? `<i>${p.back}</i>` : ''}`, `hit ${p.kill ? 'kill' : ''}`); }
  S.tiles.forEach((t, i) => { if (t.b && !attacks.includes(i) && (t.b.hp < G.maxHp(t))) tag(i, 0.85, t.b.hp, 'hp foe'); });
  if (!busy) for (const m of S.marks) if (m.max > 1 && ['warn', 'take'].includes(G.markFate(S, m))) tag(m.i, 0.25, m.left, 'count');
  place();
}
function place() { labels.classList.toggle('far', view.isFar()); for (const t of tags) { const [x, y] = view.project(t.i, t.y); t.e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; } }
function float(i, text) { if (screen !== 'game') return; const e = document.createElement('div'); e.className = 'lab float'; e.innerHTML = `<span>${text}</span>`; labels.append(e); const t = { e, i, y: 0.6 }; tags.push(t); place(); setTimeout(() => { e.remove(); tags = tags.filter((x) => x !== t); }, 1100); }
let toastT; function toast(text, bad) { const t = $('#toast'); t.textContent = text; t.className = `on ${bad ? 'bad' : ''}`; clearTimeout(toastT); toastT = setTimeout(() => { t.className = bad ? 'bad' : ''; }, bad ? 3200 : 1700); }

// ---------- modals ----------
function show(html, cls = '') { modal.innerHTML = html; modal.className = `on ${cls}`; }
function hide() { modal.innerHTML = ''; modal.className = ''; }
function rewardModal() {
  const p = S.pending[0]; if (!p) return hide();
  const c = G.cityById(S, p.city); view.focus(c.i);
  show(`<div class="card center"><h1>${c.name} reached level ${p.level}</h1><p>Choose one.</p><div class="two">${G.rewardChoices(p.level).map((r) => `<button class="pick" data-do="reward" data-id="${r}">${pic(G.REWARDS[r].icon)}<strong>${G.REWARDS[r].name}</strong><span>${G.REWARDS[r].desc}</span></button>`).join('')}</div></div>`);
}
function techModal() {
  const ids = Object.keys(G.TECHS); techSel ??= ids.find((t) => G.techState(S, t) === 'ready') || 'hydrology';
  const cell = (t) => { const d = G.TECHS[t], st = G.techState(S, t); return `<button class="tech t${Math.max(1, d.tier)} ${st} ${t === techSel ? 'sel' : ''} ${d.req && G.has(S, d.req) ? 'link' : ''}" style="grid-column:${d.branch + 1};grid-row:${Math.max(1, d.tier)}" data-do="techsel" data-id="${t}">${pic(d.icon)}<strong>${d.name}</strong><span class="num">${st === 'known' ? 'Known' : `${I.bolt}${G.techCost(S, t)}`}</span></button>`; };
  const d = G.TECHS[techSel], st = G.techState(S, techSel);
  show(`<div class="card"><div class="top"><h1>Technology</h1><div class="stat num" style="min-width:0">${I.bolt}${S.energy}</div></div><p>Costs rise with each city you found.</p><div class="tree">${ids.filter((t) => t !== 'cultivation').map(cell).join('')}</div>
  <div class="detail"><div><strong>${d.name}</strong><p>${d.desc}</p></div>${st === 'ready' ? `<button class="btn go" data-do="learn">Learn</button>` : `<span class="note">${{ known: 'Known', locked: `After ${G.TECHS[d.req]?.name}`, poor: `${G.techCost(S, techSel) - S.energy} more energy` }[st]}</span>`}</div><button class="btn" style="width:100%;margin-top:10px" data-do="hide">Back to planet</button></div>`);
}
const switches = () => ['sound', 'music'].map((k) => `<button class="toggle" role="switch" aria-checked="${A.prefs[k]}" data-do="audio" data-id="${k}">${k === 'sound' ? 'Sound effects' : 'Music'}<i></i></button>`).join('');
function menuModal() { show(`<div class="card"><h1>Paused</h1><p>${G.DIFFS[S.diff].name} planet. Your game saves after every action.</p><div class="stack" style="gap:4px">${switches()}</div><div class="stack"><button class="btn main" data-do="hide">Resume</button><button class="btn" data-do="help">How to play</button><button class="btn" data-do="home">Leave to title</button></div></div>`); }
function helpModal() {
  const row = (p, t, d) => `<div>${pic(p)}<span><strong>${t}</strong><p>${d}</p></span></div>`;
  show(`<div class="card"><h1>How to play</h1><p>Bring 45% of the planet to life within 30 turns. Reach 65% and 80% for more stars.</p><div class="help">
  ${row('moss', 'Grow your cities', 'Gather and build inside your borders. Each action brings land to life and adds growth. Each new level gives you a choice of two rewards.')}
  ${row('borders', 'Settle crashed pods', 'Keep any unit on a pod for one turn, then found a new city.')}
  ${row('seed', 'Seed the rest', 'Seed bare land inside your borders, or send Seeders to bring land to life anywhere.')}
  ${row('bulwark', 'Hold the blight', 'Pink marks show where it grows when you end your turn. A unit on the mark stops it. Living land takes 2 turns to fall and cities take 3.')}
  ${row('warden', 'Cut it back', 'Attack a vine and everything cut off from its nest withers. Destroy the nest and all of its vines die.')}
  ${row('rover', 'Repair', 'Units that do nothing for a turn repair themselves, faster inside your borders.')}</div><button class="btn main" style="width:100%;margin-top:18px" data-do="helpback">Got it</button></div>`);
}
function homeModal() {
  screen = 'home'; sel = null; render(); view.showcase(true);
  const saved = store.get('save', null), b = best[diff], ios = /iPhone|iPad|iPod/.test(navigator.userAgent), app = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  show(`<div class="logo"><h1>Rustbloom</h1><p>Bring a dead planet to life</p></div><div class="card"><div class="stack" style="margin-top:0">${saved ? `<button class="btn go" data-do="continue">Continue, turn ${saved.turn}</button>` : ''}
  <div class="seg" role="group" aria-label="Difficulty">${Object.entries(G.DIFFS).map(([k, d]) => `<button class="${k === diff ? 'on' : ''}" aria-pressed="${k === diff}" data-do="diff" data-id="${k}">${d.name}</button>`).join('')}</div>
  <div class="note">${G.DIFFS[diff].blurb}${b ? ` Best: ${Math.floor(b.pct)}%, ${b.stars} star${b.stars > 1 ? 's' : ''}.` : ''}</div>
  <button class="btn ${saved ? '' : 'go'}" data-do="new">New planet</button><button class="btn" data-do="help">How to play</button>${ios && !app ? '<div class="note">To install, tap Share in Safari, then Add to Home Screen.</div>' : ''}</div></div>`, 'home');
}
function overModal() {
  const o = S.over, title = !o.win ? (o.reason === 'capital' ? 'Your capital was overrun' : 'The planet stays barren') : ['', 'Life takes hold', 'The planet thrives', 'A whole new world'][o.stars];
  view.showcase(true, 0.2); A.play(o.win ? 'level' : 'lose'); for (let k = 0; k < o.stars; k++) setTimeout(() => A.play('star'), 500 + k * 350);
  show(`<div class="card center"><div class="stars">${[0, 1, 2].map((k) => I.star.replace('<svg', `<svg class="${k < o.stars ? 'on' : ''}" style="animation-delay:${0.45 + k * 0.35}s"`)).join('')}</div><h1>${title}</h1><p>${o.win ? (o.record ? 'Your best result on this difficulty.' : `Your best is ${Math.floor(best[S.diff].pct)}%.`) : o.reason === 'capital' ? 'Keep a unit in the city when blight closes in.' : `You needed ${G.STARS[0]}% living land.`}</p>
  <div class="rows num"><div>Living land<b>${Math.floor(o.pct)}%</b></div><div>Turn<b>${o.turn} of ${G.LAST_TURN}</b></div><div>Cities<b>${S.cities.length}</b></div><div>Nests cleared<b>${S.stats.nests} of ${S.nests.length}</b></div></div>
  <div class="stack"><button class="btn go" data-do="new">New planet</button><div class="two" style="margin-top:0"><button class="btn" data-do="retry">Replay</button><button class="btn" data-do="home">Title</button></div></div></div>`, 'home');
}
function begin(s) {
  S = s; past = []; sel = null; techSel = null; busy = false; screen = 'game'; hide(); save();
  view.showcase(false); view.sync(S, { instant: true }); render();
  const home = S.cities.find((c) => c.capital) || S.cities[0]; view.focus(home.i, view.playDistance(), 1300);
  if (S.pending.length) rewardModal();
}

const DO = {
  menu: menuModal, hide, undo, next: nextUnit, tech: techModal, close: () => select(null), help: helpModal, home: homeModal,
  helpback: () => (screen === 'game' ? menuModal() : homeModal()),
  end: () => { if (S.pending.length) return rewardModal(); act({ type: 'end' }); },
  skiptip: () => { tips.step = TIPS.length; store.set('tips', tips); render(); },
  unit: (id) => { act({ type: id, unit: sel.id }); settle(); },
  build: (id) => { const c = G.cityAt(S, sel.i); act({ type: 'build', city: c.id, k: id }); },
  tile: (id) => act({ type: 'tile', i: sel.i, id }),
  techsel: (id) => { techSel = id; A.play('tap'); techModal(); },
  learn: () => { act({ type: 'tech', id: techSel }); techModal(); },
  reward: (id) => { hide(); act({ type: 'reward', id }); if (S.pending.length && !busy) rewardModal(); },
  audio: (id) => { A.prefs[id] = !A.prefs[id]; store.set('audio', A.prefs); A.apply(); menuModal(); },
  diff: (id) => { diff = id; store.set('diff', id); A.play('tap'); homeModal(); },
  new: () => begin(fresh()), retry: () => begin(G.newGame({ seed: S.seed, diff: S.diff })),
  continue: () => begin(store.get('save', null) || fresh()),
};
document.addEventListener('click', (e) => {
  A.unlock();
  const b = e.target.closest('[data-do]'); if (!b || b.disabled) return;
  if (b.dataset.why) { toast(b.dataset.why); A.play('no'); return; }
  DO[b.dataset.do](b.dataset.id);
});

// ---------- touch: drag to pan, pinch to zoom, tap to act ----------
const ptr = new Map(); let grab = null, moved = false, pinch = 0, trail = [];
canvas.addEventListener('pointerdown', (e) => {
  A.unlock(); canvas.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]);
  if (screen !== 'game') return;
  view.touch(true); if (ptr.size === 1) { moved = false; grab = [e.clientX, e.clientY]; trail = []; } else { moved = true; pinch = 0; }
});
canvas.addEventListener('pointermove', (e) => {
  const p = ptr.get(e.pointerId); if (!p || screen !== 'game') return;
  const prev = [...p], pts = [...ptr.values()], mid0 = pts.reduce((a, q) => [a[0] + q[0] / pts.length, a[1] + q[1] / pts.length], [0, 0]);
  if (!moved && Math.hypot(e.clientX - grab[0], e.clientY - grab[1]) < 9) return;
  moved = true; ptr.set(e.pointerId, [e.clientX, e.clientY]);
  const now = [...ptr.values()], mid1 = now.reduce((a, q) => [a[0] + q[0] / now.length, a[1] + q[1] / now.length], [0, 0]);
  if (now.length === 2) { const d = Math.hypot(now[0][0] - now[1][0], now[0][1] - now[1][1]); if (pinch) view.zoom(pinch / d); pinch = d; }
  const a = view.groundAt(...(now.length === 1 ? prev : mid0)), b = view.groundAt(...(now.length === 1 ? [e.clientX, e.clientY] : mid1));
  if (a && b) { view.pan(a.x - b.x, a.z - b.z); trail.push([performance.now(), a.x - b.x, a.z - b.z]); if (trail.length > 6) trail.shift(); }
});
const lift = (e) => {
  if (!ptr.delete(e.pointerId)) return; pinch = 0;
  if (ptr.size) return;
  view.touch(false); if (screen !== 'game') return;
  if (!moved && e.type === 'pointerup') return tapTile(view.pick(e.clientX, e.clientY));
  const t = trail.filter((x) => performance.now() - x[0] < 90); if (t.length > 1) { const dt = (t.at(-1)[0] - t[0][0]) / 1000 || 0.016; view.fling(t.reduce((a, x) => a + x[1], 0) / dt, t.reduce((a, x) => a + x[2], 0) / dt); }
};
canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift);
canvas.addEventListener('wheel', (e) => { e.preventDefault(); if (screen === 'game') view.zoom(1 + e.deltaY * 0.001); }, { passive: false });
for (const n of ['gesturestart', 'gesturechange', 'contextmenu', 'dblclick']) document.addEventListener(n, (e) => e.preventDefault(), { passive: false });

// ---------- start ----------
const backdrop = store.get('save', null);
S = backdrop?.v === 1 ? backdrop : fresh();
if (backdrop && backdrop.v !== 1) store.set('save', null);
view.sync(S, { instant: true });
homeModal();
view.start(place);
if (location.hash === '#dev') window.dev = { G, view, get S() { return S; }, set S(v) { S = v; view.sync(S, { instant: true }); render(); }, begin, act, render, select };

if ('serviceWorker' in navigator && location.protocol === 'https:' || location.hash === '#sw') {
  let had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && screen === 'home') location.reload(); had = true; });
}
