// Every model in the game, built from a handful of primitives with baked colours.
import * as T from '../vendor/three.js';
import { hash, isMature } from './rules.js';

export const PAL = {
  rust: ['#e07a4b', '#e58453', '#da7246'], rustSide: '#a94a3a', rustDeep: '#7d3344',
  rock: '#a0587a', rockLight: '#c97f8f', rockDark: '#74406a', snow: '#fff3df',
  grass: ['#7ed04b', '#8bd957', '#72c647'], grassSide: '#4fa045', soil: '#8a4a3c',
  leaf: '#3fae5a', leafDark: '#2c8f58', leafLight: '#a6e35a', trunk: '#8b5440',
  sea: '#2fc7c9', seabed: '#c2634c', seabedDark: '#a84f49',
  blight: '#45224f', blightSide: '#301640', vine: '#6d2a75', glow: '#ff4fa0', glowHot: '#ffa3cf',
  ice: '#bff1f7', iceDark: '#7fd6e8', ore: '#ffd24a', oreDark: '#e09a2b', soilRich: '#6d3340',
  white: '#fffaf0', hull: '#ece4da', cobalt: '#2f6bff', cobaltDark: '#1f49bd', dark: '#3a2a4d', glass: '#9fe8f5', sun: '#ffcb3d', orange: '#ff8a3d',
};

const memo = {};
const base = (key, make) => (memo[key] ??= (() => { const g = make(); return g.index ? g.toNonIndexed() : g; })());
const shapes = {
  box: () => base('box', () => new T.BoxGeometry(1, 1, 1)),
  cyl: (n = 8, top = 1) => base(`cyl${n},${top}`, () => new T.CylinderGeometry(0.5 * top, 0.5, 1, n)),
  cone: (n = 6) => base(`cone${n}`, () => new T.ConeGeometry(0.5, 1, n)),
  ico: (d = 0) => base(`ico${d}`, () => new T.IcosahedronGeometry(0.5, d)),
  ball: () => base('ball', () => new T.SphereGeometry(0.5, 16, 12)),
  dome: () => base('dome', () => new T.SphereGeometry(0.5, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2)),
  ring: (t = 0.12) => base(`ring${t}`, () => new T.TorusGeometry(0.5, t, 6, 16)),
};
const m4 = new T.Matrix4(), q4 = new T.Quaternion(), eu = new T.Euler(), v3 = new T.Vector3(), s3 = new T.Vector3(), col = new T.Color();

/** Accumulates coloured primitives into one geometry. */
export class Builder {
  constructor() { this.p = []; this.n = []; this.c = []; this.g = []; }
  add(geo, color, [x, y, z], scale = 1, rot = [0, 0, 0], glow = 0) {
    const [sx, sy, sz] = Array.isArray(scale) ? scale : [scale, scale, scale];
    m4.compose(v3.set(x, y, z), q4.setFromEuler(eu.set(...rot)), s3.set(sx, sy, sz));
    const smooth = geo === memo.ball || geo === memo.dome;
    const P = geo.attributes.position, Q = geo.attributes.normal, start = this.p.length;
    col.set(color);
    for (let i = 0; i < P.count; i++) {
      v3.fromBufferAttribute(P, i).applyMatrix4(m4); this.p.push(v3.x, v3.y, v3.z);
      this.c.push(col.r, col.g, col.b); this.g.push(glow);
      if (smooth) { v3.fromBufferAttribute(Q, i).divide(s3).normalize().applyQuaternion(q4); this.n.push(v3.x, v3.y, v3.z); }
    }
    if (!smooth) this.flat(start);
    return this;
  }
  flat(start) {
    const p = this.p, a = new T.Vector3(), b = new T.Vector3();
    for (let i = start; i < p.length; i += 9) {
      a.set(p[i + 3] - p[i], p[i + 4] - p[i + 1], p[i + 5] - p[i + 2]);
      b.set(p[i + 6] - p[i], p[i + 7] - p[i + 1], p[i + 8] - p[i + 2]);
      a.cross(b).normalize();
      for (let k = 0; k < 3; k++) this.n.push(a.x, a.y, a.z);
    }
  }
  quad(a, b, c, d, color) {
    const start = this.p.length; col.set(color);
    for (const v of [a, b, c, a, c, d]) { this.p.push(...v); this.c.push(col.r, col.g, col.b); this.g.push(0); }
    this.flat(start); return this;
  }
  box(c, p, s, r, g) { return this.add(shapes.box(), c, p, s, r, g); }
  cyl(c, p, s, r, n, top, g) { return this.add(shapes.cyl(n, top), c, p, s, r, g); }
  cone(c, p, s, r, n, g) { return this.add(shapes.cone(n), c, p, s, r, g); }
  ico(c, p, s, r, g, d) { return this.add(shapes.ico(d), c, p, s, r, g); }
  ball(c, p, s, g) { return this.add(shapes.ball(), c, p, s, undefined, g); }
  dome(c, p, s, g) { return this.add(shapes.dome(), c, p, s, undefined, g); }
  ring(c, p, s, r, g, t) { return this.add(shapes.ring(t), c, p, s, r, g); }
  build() {
    const g = new T.BufferGeometry();
    for (const [k, a, n] of [['position', this.p, 3], ['normal', this.n, 3], ['color', this.c, 3], ['glow', this.g, 1]]) g.setAttribute(k, new T.BufferAttribute(new Float32Array(a), n));
    g.computeBoundingSphere();
    return g;
  }
}

function randomFor(i, salt) { let k = 0; return () => hash(i * 131 + salt, k++) / 4294967296; }

/** The chunky ground block, with a bevelled lip that catches the light. */
export function ground(tile, i) {
  const b = new Builder(), v = hash(i, 7) % 3;
  let top = PAL.rust[v], side = PAL.rustSide, y = 0, lip = 0.05;
  if (tile.b) { top = PAL.blight; side = PAL.blightSide; }
  else if (tile.t === 'basin') { top = PAL.seabed; side = PAL.rustDeep; y = -0.3; lip = 0.02; }
  else if (tile.live) { top = PAL.grass[v]; side = PAL.grassSide; }
  const o = 0.5, n = 0.5 - lip, h = y - lip * 0.8, d = -0.75;
  b.quad([-n, y, n], [n, y, n], [n, y, -n], [-n, y, -n], top);
  const bevel = new T.Color(top).lerp(new T.Color(tile.live || tile.b ? side : PAL.rockLight), tile.live || tile.b ? 0.35 : 0.18);
  const c = [[-1, 1], [1, 1], [1, -1], [-1, -1]];
  for (let k = 0; k < 4; k++) {
    const [ax, az] = c[k], [bx, bz] = c[(k + 1) % 4];
    b.quad([ax * o, h, az * o], [bx * o, h, bz * o], [bx * n, y, bz * n], [ax * n, y, az * n], bevel);
    const mid = Math.min(h, -0.2);
    if (h > -0.2) b.quad([ax * o, mid, az * o], [bx * o, mid, bz * o], [bx * o, h, bz * o], [ax * o, h, az * o], side);
    b.quad([ax * o, d, az * o], [bx * o, d, bz * o], [bx * o, mid, bz * o], [ax * o, mid, az * o], tile.live && !tile.b ? PAL.soil : side);
  }
  return b.build();
}

function tree(b, x, z, s, r, kind) {
  b.cyl(PAL.trunk, [x, 0.08 * s, z], [0.07 * s, 0.18 * s, 0.07 * s], undefined, 5);
  if (kind) { b.cone(PAL.leafDark, [x, 0.28 * s, z], [0.34 * s, 0.3 * s, 0.34 * s], [0, r, 0], 6); b.cone(PAL.leaf, [x, 0.43 * s, z], [0.25 * s, 0.26 * s, 0.25 * s], [0, r + 1, 0], 6); }
  else { b.ico(PAL.leaf, [x, 0.32 * s, z], 0.34 * s, [r, r, 0]); b.ico(PAL.leafLight, [x + 0.05 * s, 0.42 * s, z - 0.04 * s], 0.2 * s, [0, r, r]); }
}
function tuft(b, x, z, s, c = PAL.leaf) { for (let k = 0; k < 3; k++) b.cone(c, [x + (k - 1) * 0.035, 0.05 * s, z + (k % 2) * 0.03], [0.04, 0.12 * s, 0.04], [0, k, (k - 1) * -0.35], 3); }
function flower(b, x, z, c) { b.cyl(PAL.leafDark, [x, 0.05, z], [0.015, 0.1, 0.015], undefined, 3); b.ico(c, [x, 0.11, z], [0.075, 0.05, 0.075]); b.ico(PAL.sun, [x, 0.135, z], 0.03); }

const k2 = (x) => (x > 0 ? PAL.rockDark : PAL.rock);

/** Everything standing on a tile. */
export function decor(tile, i) {
  const b = new Builder(), R = randomFor(i, 11), live = tile.live && !tile.b;
  const spot = (r = 0.38) => [(R() * 2 - 1) * r, (R() * 2 - 1) * r];
  if (tile.b) { blight(b, tile, R); return b.p.length ? b.build() : null; }
  if (tile.t === 'mountain') {
    const a = R() * 6;
    b.cyl(PAL.rock, [0, 0.16, 0], [0.96, 0.34, 0.96], [0, a, 0], 7, 0.72);
    b.cyl(live ? PAL.grass[1] : PAL.rockLight, [0.04, 0.335, 0.04], [0.68, 0.03, 0.68], [0, a, 0], 7, 0.95);
    const cap = live ? PAL.grass[0] : PAL.snow;
    for (const [x, z, w, h] of [[-0.14, -0.17, 0.74, 0.88], [0.22, -0.2, 0.52, 0.64], [-0.27, 0.17, 0.46, 0.52]]) { b.cone(k2(x), [x, h / 2, z], [w, h, w], [0, a + x * 9, 0], 5); b.cone(cap, [x, h * 0.845 + 0.012, z], [w * 0.36, h * 0.34, w * 0.36], [0, a + x * 9, 0], 5); }
    if (live) { tree(b, 0.36, 0.3, 0.6, a, 1); tree(b, -0.34, 0.34, 0.5, a, 1); tuft(b, 0.1, 0.42, 1); }
    if (tile.r === 'ore') for (const [x, y, z, s] of [[0.34, 0.2, 0.2, 0.17], [0.14, 0.18, 0.4, 0.14], [-0.22, 0.16, 0.38, 0.12]]) b.ico(PAL.ore, [x, y, z], [s, s * 1.3, s], [1, a, 0.4], 0.35);
    if (tile.imp === 'mine') { b.box(PAL.dark, [0.14, 0.16, 0.37], [0.2, 0.24, 0.08], [0, 0.35, 0]); b.box(PAL.sun, [0.14, 0.3, 0.38], [0.28, 0.05, 0.1], [0, 0.35, 0]); b.box(PAL.white, [-0.2, 0.12, 0.38], [0.16, 0.12, 0.13]); b.ico(PAL.ore, [-0.2, 0.2, 0.38], 0.12, [1, 1, 0], 0.4); }
    return b.build();
  }
  if (tile.t === 'basin') {
    if (!live) for (let k = 0; k < 4; k++) { const [x, z] = spot(); b.cyl(k % 2 ? PAL.seabedDark : PAL.rockLight, [x, -0.28, z], [0.2 + R() * 0.12, 0.04, 0.16 + R() * 0.1], [0, R() * 6, 0], 5, 0.8); }
    else if (R() < 0.6) for (let k = 0; k < 2; k++) { const [x, z] = spot(0.28); b.cyl(PAL.leaf, [x, -0.085, z], [0.17, 0.015, 0.17], [0, R() * 6, 0], 7); if (k) b.ico('#ffb3d1', [x, -0.05, z], [0.08, 0.07, 0.08], [0, 1, 0]); }
    return b.build();
  }
  if (tile.imp === 'farm') {
    b.box(PAL.soilRich, [0, 0.02, 0], [0.8, 0.05, 0.7]);
    for (const z of [-0.18, 0.18]) { b.cyl(PAL.glass, [0, 0.05, z], [0.32, 0.7, 0.32], [0, 0, Math.PI / 2], 10); for (const x of [-0.35, 0, 0.35]) b.ring(PAL.white, [x, 0.05, z], [0.33, 0.33, 0.3], [0, Math.PI / 2, 0], 0, 0.05); }
    for (let k = 0; k < 4; k++) b.ico(PAL.leafLight, [-0.3 + k * 0.2, 0.06, 0.4], 0.1, [k, k, 0]);
    return b.build();
  }
  if (tile.imp === 'grove') {
    for (const [x, z, s, k] of [[-0.25, -0.24, 1.15, 0], [0.22, -0.2, 1.3, 1], [-0.05, 0.1, 1, 1], [0.28, 0.24, 1.05, 0], [-0.3, 0.27, 0.95, 1]]) tree(b, x, z, s, R() * 6, k);
    return b.build();
  }
  if (tile.imp === 'pond') { b.cyl('#dff3a8', [0, 0.005, 0], [0.68, 0.02, 0.56], [0, 1, 0], 9); b.cyl(PAL.sea, [0, 0.015, 0], [0.58, 0.02, 0.46], [0, 1, 0], 9); b.cyl('#9df0e6', [0.06, 0.02, -0.05], [0.26, 0.02, 0.14], [0, 1, 0], 7); }
  if (tile.r === 'moss') {
    b.cyl('#4d9a6d', [0, 0.008, 0.02], [0.68, 0.025, 0.58], [0, R() * 6, 0], 9);
    for (const [x, z, s] of [[-0.13, -0.08, 0.32], [0.15, 0.02, 0.26], [-0.02, 0.18, 0.22], [0.12, -0.2, 0.17]]) b.ball(s > 0.3 ? '#5fc98c' : '#79dd96', [x, 0.03, z], [s, s * 0.85, s], 0.05);
    for (const [x, z, h] of [[-0.13, -0.08, 0.27], [0.15, 0.02, 0.22], [0.0, 0.19, 0.18]]) { b.cyl('#2f7f5c', [x, h * 0.75, z], [0.018, h * 0.6, 0.018], undefined, 3); b.ball('#eaffb0', [x, h * 1.1, z], 0.06, 0.5); }
  }
  if (tile.r === 'ice') for (const [x, z, s, r] of [[0, -0.05, 0.42, 0.1], [0.2, 0.1, 0.28, -0.35], [-0.2, 0.08, 0.3, 0.4]]) b.cyl(s > 0.4 ? PAL.ice : PAL.iceDark, [x, s * 0.45, z], [s * 0.5, s, s * 0.5], [0, x * 9, r], 5, 0.3, 0.12);
  if (tile.r === 'soil') { b.cyl(PAL.soilRich, [0, 0.01, 0], [0.76, 0.03, 0.66], [0, 0.5, 0], 9); for (let k = 0; k < 3; k++) { b.box('#8d4650', [0, 0.035, -0.18 + k * 0.18], [0.5, 0.04, 0.07]); for (let n = 0; n < 3; n++) b.cone(PAL.leafLight, [-0.17 + n * 0.17, 0.09, -0.18 + k * 0.18], [0.05, 0.09, 0.05], undefined, 4); } }
  if (tile.site) {
    b.cyl(PAL.rustDeep, [0, 0.01, 0], [0.8, 0.03, 0.8], undefined, 10, 0.9);
    b.cyl(PAL.white, [0.02, 0.18, 0], [0.36, 0.42, 0.36], [0.25, 0, -0.3], 8, 0.55); b.cyl(PAL.orange, [0.04, 0.12, 0], [0.38, 0.08, 0.38], [0.25, 0, -0.3], 8, 0.9);
    b.cyl(PAL.dark, [-0.27, 0.2, 0.16], [0.03, 0.4, 0.03], undefined, 4); b.ico(PAL.sun, [-0.27, 0.43, 0.16], 0.11, undefined, 1);
    b.box(PAL.hull, [0.28, 0.06, 0.24], [0.15, 0.12, 0.12], [0, 0.6, 0]);
  } else if (live && !tile.r) {
    const n = 2 + Math.floor(R() * 3), busy = tile.imp === 'pond';
    for (let k = 0; k < n; k++) { const t = R() * 6.3, d = busy ? 0.4 : 0.2 + R() * 0.2, x = Math.cos(t) * d, z = Math.sin(t) * d, w = R(); if (w < 0.32 && !busy) tree(b, x, z, 0.75 + R() * 0.35, R() * 6, R() > 0.5 ? 1 : 0); else if (w < 0.7) flower(b, x, z, ['#fff', '#ff9ec4', '#ffd84d'][Math.floor(R() * 3)]); else tuft(b, x, z, 1.1); }
  } else if (!tile.r && tile.t === 'plain') {
    const n = Math.floor(R() * 3);
    for (let k = 0; k < n; k++) { const [x, z] = spot(), s = 0.08 + R() * 0.13; b.ico(R() > 0.5 ? PAL.rockLight : '#c55f45', [x, s * 0.25, z], [s, s * 0.8, s], [R() * 3, R() * 3, 0]); }
    if (R() < 0.25) { const [x, z] = spot(0.25); b.cyl('#c9623f', [x, 0, z], [0.34, 0.05, 0.34], undefined, 9, 0.75); b.cyl('#b0523d', [x, 0.022, z], [0.22, 0.01, 0.22], undefined, 9); }
  }
  return b.p.length ? b.build() : null;
}

function blight(b, tile, R) {
  if (tile.nest !== null) {
    b.cyl(PAL.vine, [0, 0.08, 0], [0.95, 0.2, 0.95], undefined, 9, 0.75);
    b.ico('#8a2f86', [0, 0.36, 0], [0.62, 0.7, 0.62], [0.3, 0.4, 0], 0.05, 1);
    b.ico(PAL.glow, [0, 0.62, 0], [0.32, 0.34, 0.32], [0, 0.4, 0], 0.9, 1); b.ico(PAL.glowHot, [0, 0.76, 0], 0.15, undefined, 1);
    for (let k = 0; k < 6; k++) { const a = k * 1.047; b.cone(PAL.blightSide, [Math.cos(a) * 0.36, 0.27, Math.sin(a) * 0.36], [0.14, 0.48, 0.14], [Math.sin(a) * 0.45, 0, -Math.cos(a) * 0.45], 5); b.ico(PAL.glow, [Math.cos(a + 0.5) * 0.32, 0.22, Math.sin(a + 0.5) * 0.32], 0.1, undefined, 0.8); }
    return;
  }
  const big = isMature(tile), n = big ? 5 : 3;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * 6.28 + R(), d = 0.12 + R() * 0.22, x = Math.cos(a) * d, z = Math.sin(a) * d, h = (big ? 0.36 : 0.18) * (0.75 + R() * 0.6);
    b.cone(PAL.vine, [x, h / 2, z], [h * 0.42, h, h * 0.42], [z * 1.4, 0, -x * 1.4], 5);
    b.ico(PAL.glow, [x * 1.35, h * 0.97, z * 1.35], big ? 0.13 : 0.1, [a, a, 0], 0.85);
  }
  if (big) { b.ico('#8a2f86', [0, 0.13, 0], [0.4, 0.34, 0.4], [0, 1, 0]); b.ico(PAL.glowHot, [0, 0.29, 0], 0.13, undefined, 0.9); }
}

export function water() {
  const g = new T.PlaneGeometry(1, 1, 5, 5); g.rotateX(-Math.PI / 2); return g;
}

function wheel(b, x, z, s = 0.16) { b.cyl(PAL.dark, [x, s / 2, z], [s, 0.08, s], [0, 0, Math.PI / 2], 9); b.cyl(PAL.hull, [x + Math.sign(x) * 0.035, s / 2, z], [s * 0.5, 0.03, s * 0.5], [0, 0, Math.PI / 2], 6); }
const eye = (b, x, y, z, s = 0.055) => b.ball(PAL.glass, [x, y, z], s, 0.6);

/** Units face +z. */
export function unit(k) {
  const b = new Builder();
  if (k === 'rover') {
    for (const z of [-0.17, 0, 0.17]) { wheel(b, -0.17, z, 0.15); wheel(b, 0.17, z, 0.15); }
    b.box(PAL.white, [0, 0.18, 0], [0.28, 0.12, 0.44]); b.box(PAL.cobalt, [0, 0.25, -0.06], [0.24, 0.05, 0.3]); b.box(PAL.cobaltDark, [0, 0.285, -0.08], [0.32, 0.02, 0.22], [0.15, 0, 0]);
    b.cyl(PAL.hull, [0, 0.32, 0.13], [0.04, 0.16, 0.04], undefined, 6); b.box(PAL.white, [0, 0.42, 0.14], [0.2, 0.1, 0.1]); b.box(PAL.dark, [0, 0.42, 0.195], [0.17, 0.07, 0.01]); eye(b, -0.045, 0.42, 0.195); eye(b, 0.045, 0.42, 0.195);
  } else if (k === 'seeder') {
    for (const x of [-0.18, 0.18]) { b.box(PAL.dark, [x, 0.08, 0], [0.1, 0.14, 0.44]); b.box(PAL.cobalt, [x, 0.165, 0], [0.12, 0.03, 0.4]); }
    b.box(PAL.white, [0, 0.17, 0], [0.28, 0.14, 0.4]); b.ball(PAL.leafLight, [0, 0.35, -0.04], [0.32, 0.3, 0.32], 0.15); b.cyl(PAL.cobalt, [0, 0.24, -0.04], [0.32, 0.05, 0.32], undefined, 12); b.cyl(PAL.white, [0, 0.5, -0.04], [0.12, 0.05, 0.12], undefined, 8);
    b.cone(PAL.leaf, [-0.04, 0.57, -0.04], [0.06, 0.13, 0.04], [0, 0, 0.6], 4); b.cone(PAL.leaf, [0.04, 0.57, -0.04], [0.06, 0.13, 0.04], [0, 0, -0.6], 4); eye(b, -0.06, 0.19, 0.2); eye(b, 0.06, 0.19, 0.2);
  } else if (k === 'warden') {
    for (const x of [-0.1, 0.1]) { b.box(PAL.dark, [x, 0.06, 0.02], [0.11, 0.1, 0.18]); b.cyl(PAL.hull, [x, 0.14, 0], [0.07, 0.1, 0.07], undefined, 6); }
    b.cyl(PAL.white, [0, 0.29, 0], [0.34, 0.24, 0.3], undefined, 8, 0.85); b.cyl(PAL.cobalt, [0, 0.23, 0], [0.36, 0.06, 0.32], undefined, 8); b.ball(PAL.white, [0, 0.46, 0], [0.24, 0.2, 0.22]); b.box(PAL.dark, [0, 0.46, 0.09], [0.17, 0.07, 0.06]); eye(b, -0.04, 0.46, 0.12); eye(b, 0.04, 0.46, 0.12);
    b.cyl(PAL.orange, [0.09, 0.33, -0.17], [0.11, 0.26, 0.11], undefined, 8); b.cyl(PAL.orange, [-0.09, 0.33, -0.17], [0.11, 0.26, 0.11], undefined, 8);
    b.cyl(PAL.dark, [0.22, 0.28, 0.13], [0.06, 0.3, 0.06], [Math.PI / 2, 0, 0], 6); b.ico(PAL.sun, [0.22, 0.28, 0.31], [0.08, 0.08, 0.13], undefined, 1); b.box(PAL.cobalt, [-0.22, 0.27, 0.08], [0.05, 0.24, 0.2]);
  } else if (k === 'drone') {
    b.ball(PAL.white, [0, 0.42, 0], [0.28, 0.2, 0.32]); b.cyl(PAL.cobalt, [0, 0.43, 0], [0.3, 0.04, 0.34], undefined, 12); b.ball(PAL.dark, [0, 0.41, 0.12], [0.14, 0.1, 0.1]); eye(b, 0, 0.41, 0.165, 0.065);
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { b.box(PAL.hull, [x * 0.15, 0.46, z * 0.15], [0.2, 0.025, 0.04], [0, x * z * 0.785, 0]); b.cyl(PAL.cobalt, [x * 0.23, 0.48, z * 0.23], [0.05, 0.07, 0.05], undefined, 6); b.cyl(PAL.glass, [x * 0.23, 0.52, z * 0.23], [0.24, 0.01, 0.24], undefined, 12); }
    b.cone(PAL.orange, [0, 0.31, 0.04], [0.07, 0.1, 0.07], [Math.PI, 0, 0], 6);
  } else if (k === 'lance') {
    for (let n = 0; n < 3; n++) { const a = n * 2.09 + 0.52; b.box(PAL.hull, [Math.cos(a) * 0.15, 0.1, Math.sin(a) * 0.15], [0.05, 0.24, 0.05], [Math.sin(a) * -0.5, 0, Math.cos(a) * 0.5]); }
    b.cyl(PAL.cobalt, [0, 0.23, 0], [0.24, 0.1, 0.24], undefined, 8); b.cyl(PAL.white, [0, 0.36, -0.02], [0.44, 0.09, 0.44], [1.15, 0, 0], 12, 0.35); b.cyl(PAL.sun, [0, 0.38, 0.035], [0.36, 0.02, 0.36], [1.15, 0, 0], 12, 0.9, 0.3); b.cyl(PAL.dark, [0, 0.42, 0.13], [0.03, 0.2, 0.03], [1.15, 0, 0], 5); b.ico(PAL.sun, [0, 0.46, 0.23], 0.09, undefined, 1);
  } else if (k === 'bulwark') {
    for (const x of [-0.2, 0.2]) { b.box(PAL.dark, [x, 0.08, -0.03], [0.14, 0.16, 0.42]); }
    b.box(PAL.white, [0, 0.25, -0.05], [0.4, 0.24, 0.32]); b.box(PAL.cobalt, [0, 0.38, -0.05], [0.34, 0.05, 0.28]); b.ball(PAL.glass, [0, 0.42, -0.05], [0.22, 0.2, 0.2], 0.3);
    b.box(PAL.cobalt, [0, 0.26, 0.2], [0.58, 0.4, 0.06]); b.box(PAL.white, [0, 0.26, 0.235], [0.46, 0.06, 0.02]); b.box(PAL.white, [0, 0.26, 0.235], [0.06, 0.3, 0.02]); for (const x of [-0.31, 0.31]) b.box(PAL.cobaltDark, [x, 0.26, 0.16], [0.06, 0.36, 0.1], [0, x > 0 ? 0.5 : -0.5, 0]);
  } else {
    for (const x of [-0.17, 0.17]) { b.cyl(PAL.rockDark, [x, 0.12, 0], [0.2, 0.26, 0.22], undefined, 7, 0.8); b.cyl(PAL.rock, [x * 2, 0.4, 0.05], [0.17, 0.42, 0.18], [0, 0, x * 1.6], 6, 0.75); }
    b.ico(PAL.rock, [0, 0.45, 0], [0.56, 0.52, 0.46], [0, 0.3, 0], 0, 1); b.cyl(PAL.grass[1], [0, 0.67, 0], [0.46, 0.08, 0.4], undefined, 8, 0.8); b.ico(PAL.sun, [0, 0.45, 0.21], 0.13, undefined, 1); eye(b, -0.1, 0.57, 0.18, 0.07); eye(b, 0.1, 0.57, 0.18, 0.07);
    b.cyl(PAL.trunk, [0, 0.78, 0], [0.09, 0.2, 0.09], undefined, 5); b.ico(PAL.leaf, [0, 0.97, 0], 0.42, [1, 0, 0]); b.ico(PAL.leafLight, [0.08, 1.07, -0.04], 0.26); b.ico('#ff9ec4', [-0.14, 1.03, 0.1], 0.09); b.ico('#ff9ec4', [0.15, 0.95, 0.14], 0.08);
  }
  return b.build();
}

export function city(c) {
  const b = new Builder(), L = Math.min(c.level, 7);
  b.cyl('#f2d9b0', [0, 0.02, 0], [0.92, 0.05, 0.92], undefined, 12, 0.95); b.cyl(PAL.white, [0, 0.045, 0], [0.78, 0.03, 0.78], undefined, 12);
  const pod = (x, z, s) => { b.cyl(PAL.white, [x, 0.06 + s * 0.12, z], [s, s * 0.28, s], undefined, 10); b.cyl(PAL.cobalt, [x, 0.06 + s * 0.26, z], [s * 1.04, s * 0.07, s * 1.04], undefined, 10); b.dome(PAL.glass, [x, 0.06 + s * 0.29, z], [s * 0.96, s * 0.9, s * 0.96], 0.12); };
  const tower = (x, z, h, w = 0.15) => { b.box(PAL.white, [x, h / 2 + 0.05, z], [w, h, w]); for (let y = 0.12; y < h; y += 0.1) b.box(PAL.cobalt, [x, y + 0.04, z], [w * 1.03, 0.03, w * 1.03]); b.box(PAL.leaf, [x, h + 0.07, z], [w * 1.12, 0.04, w * 1.12]); b.ico(PAL.leafLight, [x, h + 0.12, z], w * 0.7); };
  pod(c.capital ? -0.06 : 0, c.capital ? -0.04 : 0, c.capital ? 0.42 : 0.36);
  if (c.capital) { b.cyl(PAL.hull, [0.24, 0.32, -0.2], [0.05, 0.6, 0.05], undefined, 6); b.ico(PAL.sun, [0.24, 0.65, -0.2], 0.1, undefined, 1); b.ring(PAL.sun, [0.24, 0.52, -0.2], [0.15, 0.15, 0.15], [Math.PI / 2, 0, 0], 0.3); }
  if (L >= 2) pod(0.26, 0.2, 0.2);
  if (L >= 3) tower(-0.3, 0.2, 0.34);
  if (L >= 4) tower(0.02, 0.33, 0.24, 0.13);
  if (L >= 5) tower(-0.27, -0.27, 0.52, 0.16);
  if (L >= 6) tower(c.capital ? 0.06 : 0.25, -0.32, 0.66, 0.15);
  if (L >= 7) pod(0.34, -0.03, 0.18);
  for (let k = 0; k < c.solar; k++) b.box(PAL.cobaltDark, [0.36, 0.11, 0.02], [0.14, 0.02, 0.18], [0, 0, 0.5]);
  return b.build();
}

/** The island's rocky underside. */
export function underside(n) {
  const b = new Builder(), R = randomFor(3, 5), h = n / 2;
  b.box(PAL.rustDeep, [0, -0.95, 0], [n, 0.42, n]); b.box('#6a2c46', [0, -1.35, 0], [n - 0.5, 0.45, n - 0.5]);
  for (let k = 0; k < 46; k++) { const x = (R() * 2 - 1) * (h - 0.9), z = (R() * 2 - 1) * (h - 0.9), d = 1 - Math.max(Math.abs(x), Math.abs(z)) / h, len = 0.8 + d * 5 + R(); b.cone(['#5c2745', '#6f3049', '#4f2142'][k % 3], [x, -1.4 - len / 2, z], [1.6 + R(), len, 1.6 + R()], [Math.PI, R() * 6, 0], 6); }
  return b.build();
}
export function cloud(seed) {
  const b = new Builder(), R = randomFor(seed, 9);
  for (const [x, y, z, r] of [[0, 0.25, 0, 1.3], [-0.75, 0.05, 0.1, 0.95], [0.7, 0.08, -0.15, 1], [0.2, 0.05, 0.6, 0.85], [-0.3, 0, -0.55, 0.8], [1.25, -0.08, 0.1, 0.6]]) b.ico('#fff6ea', [x + R() * 0.15, y, z], [r, r * 0.62, r], [0, R() * 6, 0], 0.22, 1);
  return b.build();
}

export function icon(name) {
  const b = new Builder();
  const plain = { t: 'plain', r: null, live: false, imp: null, b: null, nest: null, site: false };
  if (name === 'solar') { b.cyl(PAL.hull, [0, 0.15, 0], [0.06, 0.3, 0.06]); b.box(PAL.white, [0, 0.36, 0], [0.74, 0.04, 0.54], [0.6, 0, 0]); for (let x = 0; x < 3; x++) for (let z = 0; z < 2; z++) b.box(PAL.cobalt, [-0.23 + x * 0.23, 0.385 - (z - 0.5) * 0.14, (z - 0.5) * 0.2 + 0.015], [0.2, 0.03, 0.21], [0.6, 0, 0], 0.1); }
  else if (name === 'cache') { b.box(PAL.white, [0, 0.22, 0], [0.56, 0.4, 0.44]); b.box(PAL.cobalt, [0, 0.22, 0], [0.12, 0.42, 0.46]); b.box(PAL.sun, [0, 0.46, 0], [0.6, 0.08, 0.48]); }
  else if (name === 'dome') { b.cyl(PAL.white, [0, 0.03, 0], [0.86, 0.07, 0.86], undefined, 14); b.dome(PAL.glass, [0, 0.07, 0], [0.8, 0.95, 0.8], 0.2); b.ring(PAL.cobalt, [0, 0.08, 0], [0.82, 0.82, 0.7], [Math.PI / 2, 0, 0], 0, 0.05); }
  else if (name === 'settlers') { for (const [x, z, s, c] of [[-0.2, 0, 0.9, PAL.cobalt], [0.2, 0, 0.9, PAL.orange], [0, 0.18, 1.1, PAL.white]]) { b.cyl(c, [x, 0.16 * s, z], [0.24 * s, 0.32 * s, 0.24 * s], undefined, 8, 0.7); b.ball(PAL.white, [x, 0.42 * s, z], 0.24 * s); b.ball(PAL.dark, [x, 0.42 * s, z + 0.06 * s], [0.17 * s, 0.14 * s, 0.15 * s]); } }
  else if (name === 'borders') { for (let x = -1; x < 2; x++) for (let z = -1; z < 2; z++) b.box(x || z ? PAL.grass[1] : PAL.white, [x * 0.28, 0.08, z * 0.28], [0.25, x || z ? 0.12 : 0.24, 0.25]); }
  else { const t = { ...plain, ...({ moss: { r: 'moss' }, ice: { r: 'ice' }, farm: { imp: 'farm', live: true }, grove: { imp: 'grove', live: true }, mine: { t: 'mountain', imp: 'mine' }, mountain: { t: 'mountain', r: 'ore' }, seed: { live: true }, lake: { t: 'basin', live: true } }[name]) }; return { tile: t }; }
  return { geo: b.build() };
}
