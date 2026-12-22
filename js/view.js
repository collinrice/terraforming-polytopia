// The 3D diorama. Reads game state and animates the differences; never changes it.
import * as T from '../vendor/three.js';
import * as M from './models.js';
import { N, xy, at, near4, livingPct, isMature, markFate, STARS } from './rules.js';

const H = (N - 1) / 2;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lerp = (a, b, t) => a + (b - a) * t;
const ease = { out: (t) => 1 - (1 - t) ** 3, inOut: (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2), back: (t) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2 };
const wx = (i) => xy(i)[0] - H, wz = (i) => xy(i)[1] - H;

// ---------- materials ----------
const uTime = { value: 0 };
function litMaterial(color = 0xffffff) {
  const m = new T.MeshLambertMaterial({ vertexColors: true, color });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float glow; varying float vGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGlow;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vGlow;');
  };
  return m;
}
function waterMaterial() {
  const m = new T.MeshLambertMaterial({ color: M.PAL.sea });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = uTime;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; varying vec2 vW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvec4 wp = modelMatrix * vec4(position, 1.0); vW = wp.xz; transformed.y += sin(wp.x * 3.0 + uTime * 1.3) * cos(wp.z * 2.6 + uTime) * 0.018;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime; varying vec2 vW;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 q = vW * 3.2; q += 0.55 * sin(q.yx * 1.7 + uTime * vec2(0.7, 0.9));
        float l = abs(sin(q.x + uTime * 0.4) * cos(q.y - uTime * 0.3));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.72, 1.0, 0.94), smoothstep(0.075, 0.03, l) * 0.6);
        diffuseColor.rgb *= 0.92 + 0.14 * sin(vW.x * 1.3 + vW.y * 1.7 + uTime * 0.5);`);
  };
  return m;
}
const lit = litMaterial(), spent = litMaterial(0xa39db4), seaMat = waterMaterial();

function decal(draw) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'); g.translate(64, 64); g.lineCap = g.lineJoin = 'round'; draw(g);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
  return new T.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
}
const ring = (g, r, w, c, dash) => { g.beginPath(); g.setLineDash(dash || []); g.arc(0, 0, r, 0, 7); g.lineWidth = w; g.strokeStyle = c; g.stroke(); g.setLineDash([]); };
const DECALS = {
  move: (g) => { g.fillStyle = 'rgba(255,250,240,.95)'; g.beginPath(); g.arc(0, 0, 17, 0, 7); g.fill(); ring(g, 30, 5, 'rgba(255,250,240,.55)'); },
  attack: (g) => { ring(g, 50, 11, '#fffaf0'); ring(g, 50, 5, '#ff5a36'); g.strokeStyle = '#ff5a36'; g.lineWidth = 9; for (let k = 0; k < 4; k++) { g.rotate(Math.PI / 2); g.beginPath(); g.moveTo(40, 0); g.lineTo(58, 0); g.stroke(); } },
  select: (g) => { for (const [c, w] of [['rgba(58,42,77,.35)', 15], ['#fffaf0', 9]]) for (let k = 0; k < 4; k++) { g.rotate(Math.PI / 2); g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(54, 26); g.lineTo(54, 54); g.lineTo(26, 54); g.stroke(); } },
  mark: (g) => { g.fillStyle = 'rgba(255,79,160,.28)'; g.beginPath(); g.arc(0, 0, 50, 0, 7); g.fill(); ring(g, 50, 8, '#ff4fa0', [17, 14]); },
  held: (g) => { g.fillStyle = 'rgba(255,250,240,.25)'; g.beginPath(); g.arc(0, 0, 50, 0, 7); g.fill(); ring(g, 50, 6, '#fffaf0', [17, 14]); },
  arrow: (g) => { g.fillStyle = '#ff4fa0'; g.strokeStyle = '#fffaf0'; g.lineWidth = 8; g.beginPath(); g.moveTo(-20, -34); g.lineTo(30, 0); g.lineTo(-20, 34); g.closePath(); g.stroke(); g.fill(); },
  hint: (g) => { ring(g, 50, 10, '#ffcb3d'); },
};

export function createView(canvas) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(20, 1, 1, 200);
  const hemi = new T.HemisphereLight(0xfff0e0, 0xb06a80, 1.75), sun = new T.DirectionalLight(0xfff1d6, 2.35);
  sun.position.set(-5, 11, 4.5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 2.5; sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.025;
  Object.assign(sun.shadow.camera, { left: -8.6, right: 8.6, top: 8.6, bottom: -8.6, near: 1, far: 30 });
  scene.add(hemi, sun);
  const board = new T.Group(); scene.add(board);
  const under = new T.Mesh(M.underside(N), lit); board.add(under);

  const tiles = Array.from({ length: N * N }, (_, i) => { const g = new T.Group(); g.position.set(wx(i), 0, wz(i)); board.add(g); return { g, key: '', ground: null, decor: null, water: null }; });
  const units = new Map(), geoCache = {}, overlays = [], planeGeo = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), waterGeo = M.water();
  const mats = Object.fromEntries(Object.entries(DECALS).map(([k, d]) => [k, decal(d)]));
  const domeMat = new T.MeshLambertMaterial({ color: '#9fe8f5', transparent: true, opacity: 0.28, depthWrite: false, emissive: '#2a8fb0', emissiveIntensity: 0.4 });
  const domeGeo = new T.SphereGeometry(1.45, 24, 10, 0, 7, 0, Math.PI / 2);
  const domes = new Map(); let borders = null, borderKey = '';

  const clouds = [0, 1, 2, 3, 4, 5].map((k) => { const m = new T.Mesh(M.cloud(k), lit); const a = k * 1.05; m.userData = { a, r: 9.5 + (k % 3) * 1.4, y: -2.2 - (k % 2) * 1.4 }; m.scale.setScalar(0.9 + (k % 3) * 0.25); scene.add(m); return m; });

  // ---------- particles ----------
  const PN = 260, parts = Array.from({ length: PN }, () => ({ life: 0 })), dummy = new T.Object3D(), pcol = new T.Color();
  const pmesh = new T.InstancedMesh(new T.IcosahedronGeometry(0.5, 0), new T.MeshBasicMaterial(), PN); pmesh.frustumCulled = false; scene.add(pmesh);
  for (let k = 0; k < PN; k++) { dummy.scale.setScalar(0); dummy.updateMatrix(); pmesh.setMatrixAt(k, dummy.matrix); pmesh.setColorAt(k, pcol.set('#fff')); }
  let pi = 0;
  function burst(i, colors, n = 12, { up = 2.4, spread = 1.4, y = 0.15, size = 0.1 } = {}) {
    if (reduced) n = Math.ceil(n / 4);
    for (let k = 0; k < n; k++) {
      const a = Math.random() * 6.28, r = Math.random() * spread, id = pi++ % PN;
      parts[id] = { life: 1, d: 0.6 + Math.random() * 0.6, x: wx(i) + Math.cos(a) * 0.2, y, z: wz(i) + Math.sin(a) * 0.2, vx: Math.cos(a) * r, vz: Math.sin(a) * r, vy: up * (0.5 + Math.random() * 0.6), s: size * (0.6 + Math.random() * 0.8), g: 5 };
      pmesh.setColorAt(id, pcol.set(colors[k % colors.length]));
    }
    pmesh.instanceColor.needsUpdate = true;
  }
  let alive = false;
  function stepParts(dt) {
    let any = false;
    parts.forEach((p, k) => {
      if (p.life <= 0) return;
      p.life -= dt / p.d; p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; any = true;
      dummy.position.set(p.x, p.y, p.z); dummy.rotation.set(p.x * 5, p.y * 6, 0); dummy.scale.setScalar(Math.max(0, p.life) ** 0.5 * p.s); dummy.updateMatrix(); pmesh.setMatrixAt(k, dummy.matrix);
    });
    if (any || alive) pmesh.instanceMatrix.needsUpdate = true;
    alive = any;
  }

  // ---------- tweens ----------
  const tweens = new Set();
  const tween = (ms, fn, { delay = 0, e = ease.out, done } = {}) => { const t = { t: -delay, ms: reduced ? Math.min(ms, 120) : ms, fn, e, done }; tweens.add(t); return t; };
  const later = (ms, fn) => tween(1, () => {}, { delay: ms, done: fn });

  // ---------- state sync ----------
  let S = null, skyT = 0, skyGoal = 0;
  const cityOf = (s, i) => s.cities.find((c) => c.i === i);
  const keyOf = (s, i) => { const t = s.tiles[i], c = cityOf(s, i); return [t.t, t.r, t.live, t.imp, t.site, t.b ? `${t.nest !== null}${isMature(t)}` : '', c ? `${c.level},${c.solar},${c.capital}` : ''].join(); };
  function drawTile(i, pop) {
    const v = tiles[i], t = S.tiles[i], c = cityOf(S, i);
    for (const k of ['ground', 'decor']) if (v[k]) { v.g.remove(v[k]); v[k].geometry.dispose(); v[k] = null; }
    v.ground = new T.Mesh(M.ground(t, i), lit); v.ground.receiveShadow = true; v.g.add(v.ground);
    const g = c ? M.city(c) : M.decor(t, i);
    if (g) { v.decor = new T.Mesh(g, lit); v.decor.castShadow = v.decor.receiveShadow = true; v.g.add(v.decor); if (c) v.decor.rotation.y = 0; }
    const wet = t.t === 'basin' && t.live && !t.b;
    if (wet && !v.water) { v.water = new T.Mesh(waterGeo, seaMat); v.water.receiveShadow = true; v.g.add(v.water); }
    if (v.water) { v.water.visible = wet; v.water.position.y = -0.1; if (wet && pop) tween(700, (k) => { v.water.position.y = lerp(-0.3, -0.1, k); }); }
    if (pop) {
      const d = v.decor;
      tween(420, (k) => { v.g.position.y = Math.sin(k * Math.PI) * 0.16; });
      if (d) tween(620, (k) => { d.scale.set(k, lerp(0.2, 1, k), k); }, { e: ease.back });
    }
    renderer.shadowMap.needsUpdate = true;
  }
  const unitY = (i) => { const t = S.tiles[i]; return t.t === 'mountain' ? 0.35 : t.t === 'basin' ? (t.live ? -0.08 : -0.3) : cityOf(S, i) ? 0.06 : 0; };

  /** Bring the scene in line with the state. `delays` maps tile index to ms. */
  function sync(s, { instant = false, delays = new Map(), spare = 0 } = {}) {
    S = s;
    s.tiles.forEach((_, i) => {
      const k = keyOf(s, i), v = tiles[i];
      if (v.key === k) return;
      v.key = k;
      if (instant) drawTile(i, false); else later(delays.get(i) || 0, () => drawTile(i, true));
    });
    const seen = new Set();
    for (const u of s.units) {
      seen.add(u.id);
      let v = units.get(u.id);
      if (!v) {
        geoCache[u.k] ??= M.unit(u.k);
        const m = new T.Mesh(geoCache[u.k], lit); m.castShadow = true; m.rotation.y = Math.PI / 4;
        m.position.set(wx(u.i), unitY(u.i), wz(u.i)); board.add(m); v = { m, i: u.i, y: unitY(u.i), hop: 0, k: u.k, face: Math.PI / 4 };
        units.set(u.id, v);
        if (!instant) tween(460, (k) => m.scale.setScalar(Math.max(0.01, k)), { e: ease.back });
      } else if (v.i !== u.i) {
        const a = { x: v.m.position.x, z: v.m.position.z, y: v.y }, b = { x: wx(u.i), z: wz(u.i), y: unitY(u.i) }, r0 = v.m.rotation.y;
        let turn = Math.atan2(b.x - a.x, b.z - a.z) - r0; turn = Math.atan2(Math.sin(turn), Math.cos(turn));
        v.i = u.i;
        const hops = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.z - a.z)));
        tween(instant ? 1 : 170 + 130 * hops, (k) => { v.m.position.x = lerp(a.x, b.x, k); v.m.position.z = lerp(a.z, b.z, k); v.y = lerp(a.y, b.y, k); v.hop = Math.abs(Math.sin(k * Math.PI * hops)) * 0.16; v.m.rotation.y = r0 + turn * Math.min(1, k * 3); }, { e: ease.inOut });
      } else v.y = unitY(u.i);
      v.m.material = (u.acted || u.fresh) && !s.over ? spent : lit;
    }
    for (const [id, v] of units) if (!seen.has(id)) { units.delete(id); if (instant) board.remove(v.m); else tween(320, (k) => v.m.scale.setScalar(1 - k), { delay: spare, done: () => board.remove(v.m) }); }
    for (const c of s.cities) if (c.dome && !domes.has(c.id)) { const d = new T.Mesh(domeGeo, domeMat); d.position.set(wx(c.i), 0, wz(c.i)); d.renderOrder = 3; board.add(d); domes.set(c.id, d); if (!instant) tween(700, (k) => d.scale.setScalar(Math.max(0.01, k)), { e: ease.back }); }
    for (const [id, d] of domes) if (!s.cities.some((c) => c.id === id && c.dome)) { board.remove(d); domes.delete(id); }
    drawBorders(s);
    skyGoal = Math.min(1, livingPct(s) / STARS[2]); if (instant) skyT = skyGoal - 0.001;
    renderer.shadowMap.needsUpdate = true;
  }
  function drawBorders(s) {
    const key = s.tiles.map((t) => t.city ?? '-').join();
    if (key === borderKey) return; borderKey = key;
    if (borders) { board.remove(borders); borders.geometry.dispose(); borders = null; }
    const b = new M.Builder();
    s.tiles.forEach((t, i) => {
      if (t.city === null) return;
      const [x, y] = xy(i);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const j = at(x + dx, y + dy);
        if (j >= 0 && s.tiles[j].city === t.city) continue;
        for (const o of [-0.33, 0, 0.33]) b.box(M.PAL.white, [wx(i) + dx * 0.465 + (dy ? o : 0), 0.012, wz(i) + dy * 0.465 + (dx ? o : 0)], [dx ? 0.035 : 0.2, 0.02, dy ? 0.035 : 0.2], undefined, 0.35);
      }
    });
    if (b.p.length) { borders = new T.Mesh(b.build(), lit); board.add(borders); }
  }

  // ---------- overlays ----------
  let used = 0;
  function put(kind, i, { size = 1, y = 0.03, dx = 0, dz = 0, rot = 0, pulse = 0 } = {}) {
    let m = overlays[used];
    if (!m) { m = new T.Mesh(planeGeo, mats.move); m.renderOrder = 2; board.add(m); overlays.push(m); }
    used++;
    const t = S.tiles[i], h = t.t === 'basin' ? (t.live ? -0.07 : -0.27) : 0;
    m.visible = true; m.material = mats[kind]; m.position.set(wx(i) + dx, h + y, wz(i) + dz); m.rotation.y = rot; m.scale.setScalar(size); m.userData = { size, pulse, kind, x: m.position.x, z: m.position.z, dx, dz };
  }
  function overlay({ selected = null, moves = [], attacks = [], hints = [] }) {
    used = 0;
    for (const m of S.over ? [] : S.marks) {
      const f = markFate(S, m); if (f === 'cut') continue;
      put(f === 'held' ? 'held' : 'mark', m.i, { size: 0.95, y: 0.02, pulse: f === 'held' ? 0 : 1 });
      const j = near4[m.i].find((k) => S.tiles[k].b && S.tiles[k].b.n === m.n);
      if (j !== undefined && f !== 'held') { const dx = wx(m.i) - wx(j), dz = wz(m.i) - wz(j); put('arrow', m.i, { size: 0.32, y: 0.035, dx: -dx * 0.42, dz: -dz * 0.42, rot: Math.atan2(-dz, dx) }); }
    }
    hints.forEach((i) => put('hint', i, { size: 1, pulse: 1 }));
    moves.forEach((i) => put('move', i, { size: 0.8, y: S.tiles[i].t === 'mountain' ? 0.37 : 0.04 }));
    attacks.forEach((i) => put('attack', i, { size: 1, y: 0.045, pulse: 1 }));
    if (selected !== null) put('select', selected, { size: 1.02, y: 0.05 });
    for (let k = used; k < overlays.length; k++) overlays[k].visible = false;
  }

  // ---------- camera ----------
  const cam = { x: 0, z: 0, d: 30, yaw: Math.PI / 4, vx: 0, vz: 0, spin: false, lift: 0.11 };
  let W = 1, Hh = 1, minD = 12, maxD = 60;
  const ndc = new T.Vector2(), ray = new T.Raycaster(), plane = new T.Plane(new T.Vector3(0, 1, 0), -0.12), hit = new T.Vector3(), pv = new T.Vector3();
  function placeCamera() {
    const pitch = 0.86, r = Math.cos(pitch) * cam.d;
    camera.position.set(cam.x + Math.sin(cam.yaw) * r, Math.sin(pitch) * cam.d, cam.z + Math.cos(cam.yaw) * r);
    camera.lookAt(cam.x, 0, cam.z); camera.updateMatrixWorld();
  }
  // on the title and result screens the planet sits above the card
  function frameBoard() { if (cam.spin) { if (W > Hh) camera.setViewOffset(W, Hh, W * 0.24, 0, W, Hh); else camera.setViewOffset(W, Hh, 0, Hh * cam.lift, W, Hh); } else camera.clearViewOffset(); camera.updateProjectionMatrix(); }
  const forWidth = (w) => w / (2 * Math.tan((camera.fov * Math.PI) / 360) * camera.aspect);
  function resize() {
    W = innerWidth; Hh = innerHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2.5)); renderer.setSize(W, Hh, false);
    camera.aspect = W / Hh; frameBoard();
    minD = forWidth(4.2); maxD = Math.max(forWidth(17.5), 34); cam.d = Math.min(maxD, Math.max(minD, cam.d));
  }
  const clampCam = () => { cam.x = Math.max(-H, Math.min(H, cam.x)); cam.z = Math.max(-H, Math.min(H, cam.z)); };
  const groundAt = (sx, sy) => { ndc.set((sx / W) * 2 - 1, -(sy / Hh) * 2 + 1); ray.setFromCamera(ndc, camera); return ray.ray.intersectPlane(plane, hit); };
  let glide = null;
  function focus(i, d, ms = 550) {
    // aim a little below the tile so it sits clear of the bottom panel
    const s = 0.9, x1 = Math.max(-H, Math.min(H, wx(i) + s)), z1 = Math.max(-H, Math.min(H, wz(i) + s)), a = { ...cam }, d1 = d ? Math.min(maxD, Math.max(minD, d)) : cam.d;
    if (glide) tweens.delete(glide); cam.vx = cam.vz = 0;
    glide = tween(ms, (k) => { cam.x = lerp(a.x, x1, k); cam.z = lerp(a.z, z1, k); cam.d = lerp(a.d, d1, k); cam.yaw = lerp(a.yaw, Math.PI / 4, k); }, { e: ease.inOut });
  }

  // ---------- loop ----------
  const skyA = ['#ffb07c', '#f4738a', '#7a4a94'].map((c) => new T.Color(c)), skyB = ['#d9f6d2', '#7fdbe6', '#3f8fe0'].map((c) => new T.Color(c)), sky = document.getElementById('sky'), meta = document.querySelector('meta[name=theme-color]');
  function paintSky() {
    const c = skyA.map((a, k) => `#${a.clone().lerp(skyB[k], skyT).getHexString()}`);
    sky.style.background = `linear-gradient(to top, ${c[0]}, ${c[1]} 52%, ${c[2]})`; if (meta) meta.content = c[2];
    hemi.color.set('#ffe9dc').lerp(pcol.set('#f2fbff'), skyT); hemi.groundColor.set('#a85a78').lerp(pcol.set('#7fae8a'), skyT);
  }
  let last = 0, acc = 0, onFrame = () => {}, touching = false;
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now; acc += dt;
    const active = tweens.size || alive || touching || Math.abs(cam.vx) + Math.abs(cam.vz) > 0.01 || Math.abs(skyT - skyGoal) > 0.002;
    if (!active && acc < 1 / 32) return; // rest at about 30fps to spare the battery
    const step = Math.min(0.06, acc); acc = 0;
    uTime.value += step;
    for (const t of [...tweens]) { t.t += step * 1000; if (t.t < 0) continue; const k = Math.min(1, t.t / t.ms); t.fn(k >= 1 ? 1 : t.e(k)); if (k >= 1) { tweens.delete(t); t.done?.(); } }
    if (tweens.size) renderer.shadowMap.needsUpdate = true;
    if (!touching) { cam.x += cam.vx * step; cam.z += cam.vz * step; const f = Math.exp(-5 * step); cam.vx *= f; cam.vz *= f; clampCam(); }
    if (cam.spin && !reduced) cam.yaw += step * 0.07;
    const time = uTime.value;
    for (const v of units.values()) { const fly = v.k === 'drone'; v.m.position.y = v.y + v.hop + (fly ? 0.14 + Math.sin(time * 2.4 + v.i) * 0.04 : v.m.material === lit && !reduced ? Math.max(0, Math.sin(time * 3 + v.i)) * 0.018 : 0); }
    for (let k = 0; k < used; k++) { const m = overlays[k], u = m.userData; if (u.pulse) m.scale.setScalar(u.size * (1 + Math.sin(time * 4.5) * 0.045)); else if (u.kind === 'arrow') { const o = Math.sin(time * 4.5) * 0.12; m.position.x = u.x - u.dx * o; m.position.z = u.z - u.dz * o; } }
    clouds.forEach((c) => { const u = c.userData; u.a += step * 0.012; c.position.set(Math.cos(u.a) * u.r, u.y, Math.sin(u.a) * u.r); });
    if (skyT !== skyGoal) { skyT += (skyGoal - skyT) * Math.min(1, step * 1.5); if (Math.abs(skyT - skyGoal) < 0.002) skyT = skyGoal; paintSky(); }
    stepParts(step); placeCamera(); renderer.render(scene, camera); onFrame();
  }
  addEventListener('resize', resize); resize();
  canvas.addEventListener('webglcontextrestored', () => { renderer.shadowMap.needsUpdate = true; });

  return {
    sync, overlay, burst, focus, later,
    start(cb) { onFrame = cb; requestAnimationFrame((t) => { last = t; frame(t); }); },
    snap: (from, to) => { // a quick lunge toward the target
      for (const v of units.values()) if (v.i === from) { const x = wx(from), z = wz(from), dx = wx(to) - x, dz = wz(to) - z, l = Math.hypot(dx, dz) || 1; v.m.rotation.y = Math.atan2(dx, dz); tween(320, (k) => { const o = Math.sin(k * Math.PI) * 0.38; v.m.position.x = x + (dx / l) * o; v.m.position.z = z + (dz / l) * o; }); }
    },
    beam: (from, to) => { for (let k = 1; k < 9; k++) later(k * 18, () => { const id = pi++ % PN; const f = k / 9; parts[id] = { life: 1, d: 0.35, x: lerp(wx(from), wx(to), f), y: 0.5 - f * 0.2, z: lerp(wz(from), wz(to), f), vx: 0, vy: 0, vz: 0, g: 0, s: 0.17 }; pmesh.setColorAt(id, pcol.set('#ffcb3d')); pmesh.instanceColor.needsUpdate = true; }); },
    shake: (i, amt = 0.07) => { const g = tiles[i].g; tween(300, (k) => { g.position.x = wx(i) + Math.sin(k * 30) * amt * (1 - k); }); },
    project(i, y = 0) { const v = [...units.values()].find((u) => u.i === i && y > 0.3); if (v) pv.set(v.m.position.x, v.m.position.y + y, v.m.position.z); else pv.set(wx(i), y, wz(i)); pv.project(camera); return [(pv.x * 0.5 + 0.5) * W, (-pv.y * 0.5 + 0.5) * Hh]; },
    pick(sx, sy) { const p = groundAt(sx, sy); return p ? at(Math.round(p.x + H), Math.round(p.z + H)) : -1; },
    groundAt(sx, sy) { const p = groundAt(sx, sy); return p ? { x: p.x, z: p.z } : null; },
    pan(dx, dz) { cam.x += dx; cam.z += dz; clampCam(); placeCamera(); },
    fling(vx, vz) { const l = Math.hypot(vx, vz), m = l > 14 ? 14 / l : 1; cam.vx = vx * m; cam.vz = vz * m; },
    touch(on) { touching = on; if (on) { cam.vx = cam.vz = 0; if (glide) { tweens.delete(glide); glide = null; } } },
    zoom(f) { cam.d = Math.max(minD, Math.min(maxD, cam.d * f)); placeCamera(); },
    playDistance: () => forWidth(7.2), farDistance: () => forWidth(17),
    showcase(on, lift = 0.11) { cam.spin = on; cam.lift = lift; frameBoard(); if (on) { if (glide) tweens.delete(glide); cam.x = cam.z = 0; cam.d = Math.min(maxD, forWidth(17.5)); } else cam.yaw = Math.atan2(Math.sin(cam.yaw), Math.cos(cam.yaw)); },
    isFar: () => cam.d > forWidth(11),
    info: () => renderer.info.render,
    /** Small rendered pictures for buttons, drawn from the same models. */
    thumbs(names) {
      const c = document.createElement('canvas'), r = new T.WebGLRenderer({ canvas: c, antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setSize(144, 144, false);
      const sc = new T.Scene(), k = new T.DirectionalLight(0xfff1d6, 2.4); k.position.set(-3, 8, 5); sc.add(k, new T.HemisphereLight(0xffffff, 0xc090a0, 1.9));
      const cm = new T.PerspectiveCamera(22, 1, 0.1, 50), out = {}, m = litMaterial();
      for (const n of names) {
        const g = new T.Group(); let ty = 0.24, d = 2.5;
        if (n.startsWith('unit:')) { const key = n.slice(5); g.add(new T.Mesh(M.unit(key), m)); g.rotation.y = 0.45; if (key === 'colossus') { ty = 0.55; d = 4; } if (key === 'drone') ty = 0.42; }
        else { const ic = M.icon(n); if (ic.geo) { g.add(new T.Mesh(ic.geo, m)); g.rotation.y = 0.4; d = 2.9; } else { g.add(new T.Mesh(M.ground(ic.tile, 4), m)); const de = M.decor(ic.tile, 4); if (de) g.add(new T.Mesh(de, m)); if (ic.tile.t === 'basin') { const w = new T.Mesh(waterGeo, seaMat); w.position.y = -0.1; g.add(w); } g.rotation.y = Math.PI / 4; ty = -0.05; d = 4.4; } }
        sc.add(g); cm.position.set(0, ty + d * 0.55, d * 0.85); cm.lookAt(0, ty, 0); r.render(sc, cm); out[n] = c.toDataURL(); sc.remove(g);
      }
      r.dispose(); r.forceContextLoss(); return out;
    },
  };
}
