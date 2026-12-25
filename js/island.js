/* เกาะมันสำปะหลัง 3 มิติ (v5 ระยะ 5) — หน้าสาธารณะ ใช้เฉพาะสถิติทางการที่เกิดขึ้นแล้ว ไม่มีค่าคาดการณ์
 * - เกาะ ภูเขา ต้นมัน: ปั้นด้วย Blender (tools/3d/build_island.py) → assets/3d/*.glb
 * - จำนวนต้นมันบนแต่ละอำเภอ = พื้นที่เก็บเกี่ยวจริงของฤดูนั้น ÷ ไร่ต่อต้น (แสดงในคำอธิบาย)
 * - สีท้องฟ้า/ภูเขา/ผืนดิน = ผลผลิตต่อไร่ทั้งจังหวัดของฤดูนั้น เทียบช่วงต่ำสุด–สูงสุดของ 17 ฤดู
 * - สันเขาด้านล่าง = ผลผลิตทั้งจังหวัดรายฤดู (สศก.) ลากเพื่อย้อนดู
 * - แม่น้ำปิง: แนวจาก OpenStreetMap (ODbL)
 * ป้ายฤดูใช้ engine/season.js (CASSAVA) เท่านั้น
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const CS = window.CASSAVA, OFF = window.KPP_OFFICIAL, ST = window.KPP_STATS;
const $ = (id) => document.getElementById(id);
const nf = new Intl.NumberFormat('en-US');
const fmt = (v, d = 0) => (Number.isFinite(v) ? nf.format(+v.toFixed(d)) : '–');
const sg = (v) => (v < 0 ? '−' : '+') + fmt(Math.abs(v));
const yieldOf = (p, h) => (p > 0 && h > 0 ? (p * 1000) / h : null);
const MOBILE = matchMedia('(max-width: 767px)').matches;
const RAI_PER_PLANT = MOBILE ? 800 : 400;           // 1 ต้นบนเกาะ = กี่ไร่ที่เก็บเกี่ยวได้จริง
const H = 0.42;                                     // ความสูงแท่งอำเภอ (ตรงกับ build_island.py)
const LIFT = 0.75;

/* ---------- ข้อมูล: ทั้งจังหวัด สศก. 17 ฤดู + รายอำเภอ (แหล่งเดียวต่อฤดู ไม่บวกข้ามแหล่ง) ---------- */
const prov = CS.fillGaps(OFF.province.map((r) => Object.assign({}, r)));
prov.forEach((r) => { if (!r.missing) r.yield = yieldOf(r.prod, r.harvested); });
const dist = {};
ST.rows.forEach((r) => { (dist[CS.officialSeason(r.year)] = dist[CS.officialSeason(r.year)] || {})[r.district_code] = { planted: r.planted, harvested: r.harvested, production: r.production, src: 'สถิติจังหวัด' }; });
OFF.districts.forEach((r) => { const o = (dist[r.season] = dist[r.season] || {}); if (!o[r.district_code]) o[r.district_code] = { planted: r.planted, harvested: r.harvested, production: r.production, src: 'สศก.' }; });
const ys = prov.filter((r) => !r.missing).map((r) => r.yield), Y0 = Math.min(...ys), Y1 = Math.max(...ys);

const state = { idx: prov.length - 1, sel: null, story: -1, spin: true, ready: false, mode: '3d' };
let META = null, districts = {}, labelEls = {};

/* ---------- ตัวช่วยสี ---------- */
const C = (h) => new THREE.Color(h);
const PALETTE = { // [ผลผลิตต่อไร่ต่ำ, สูง]
  skyTop: [C('#b9c6cf'), C('#3f97e8')], horizon: [C('#f2dcae'), C('#d6efff')], mountain: [C('#a39a6b'), C('#4c8a5a')],
  land: [C('#b9bd78'), C('#8fc463')], sea: [C('#7fa9b3'), C('#3aa3c9')],
};
const mix = (k, t) => PALETTE[k][0].clone().lerp(PALETTE[k][1], t);

/* ---------- WebGL หรือ 2 มิติ ---------- */
function webglOk() {
  try { const c = document.createElement('canvas'); return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl'))); } catch (e) { return false; }
}
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ======================= ฉาก 3 มิติ ======================= */
let renderer, scene, camera, controls, sky, sea, river, sun, mtnMats = [], landMats = [], plants = [], clock = new THREE.Clock();
const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();

function initScene() {
  renderer = new THREE.WebGLRenderer({ antialias: !MOBILE, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, MOBILE ? 1.5 : 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  $('stage').appendChild(renderer.domElement);

  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(MOBILE ? 50 : 38, innerWidth / innerHeight, 0.1, 500);
  camera.position.set(0, 24, MOBILE ? 40 : 33);
  controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 0, 0);
  controls.enableDamping = true;
  controls.minDistance = 12; controls.maxDistance = 70;
  controls.maxPolarAngle = Math.PI * 0.44; controls.minPolarAngle = 0.25;
  controls.autoRotate = !reduced; controls.autoRotateSpeed = 0.45;
  controls.enablePan = false;
  controls.addEventListener('start', () => setSpin(false));

  // ท้องฟ้าไล่สี
  sky = new THREE.Mesh(new THREE.SphereGeometry(240, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: C('#3f97e8') }, horizon: { value: C('#d6efff') } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 horizon; varying vec3 vP; void main(){ float t = clamp(vP.y*1.6+0.05,0.0,1.0); gl_FragColor = vec4(mix(horizon, top, pow(t,0.8)),1.0); }',
  }));
  scene.add(sky);
  scene.fog = new THREE.Fog(0xd6efff, 50, 150);

  scene.add(new THREE.HemisphereLight(0xeaf6ff, 0x6b5a3e, 1.1));
  sun = new THREE.DirectionalLight(0xfff1d6, 2.2);
  sun.position.set(-14, 22, 12);
  sun.castShadow = true;
  sun.shadow.mapSize.set(MOBILE ? 1024 : 2048, MOBILE ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 70 });
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02;
  scene.add(sun);

  // ทะเลรอบเกาะ คลื่นเบา ๆ
  sea = new THREE.Mesh(new THREE.CircleGeometry(170, 96), new THREE.ShaderMaterial({
    transparent: true, fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { t: { value: 0 }, col: { value: C('#3aa3c9') } }]),
    vertexShader: '#include <fog_pars_vertex>\nvarying vec2 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xz; vec4 mvPosition = viewMatrix*w; gl_Position = projectionMatrix*mvPosition;\n#include <fog_vertex>\n}',
    fragmentShader: '#include <fog_pars_fragment>\nuniform float t; uniform vec3 col; varying vec2 vW; void main(){ float r = length(vW); float wv = sin(vW.x*0.9+t*1.2)*sin(vW.y*0.8-t*0.9)*0.5+0.5; float shore = smoothstep(15.0, 11.0, r); vec3 c = mix(col*0.82, col*1.12, wv*0.5) + shore*vec3(0.18,0.22,0.2); gl_FragColor = vec4(c, 0.92);\n#include <fog_fragment>\n}',
  }));
  sea.rotation.x = -Math.PI / 2; sea.position.y = -0.45; sea.receiveShadow = false;
  scene.add(sea);

  addEventListener('resize', onResize);
  renderer.domElement.addEventListener('pointerdown', (e) => { ptr.down = [e.clientX, e.clientY]; });
  renderer.domElement.addEventListener('pointerup', onPick);
  renderer.domElement.addEventListener('pointermove', onHover);
}

function layoutVars() {
  const r = document.documentElement.style, h = document.querySelector('.ihead'), f = document.querySelector('.ridge-wrap');
  r.setProperty('--head', h.offsetHeight + 'px'); r.setProperty('--foot', f.offsetHeight + 'px');
}
function onResize() {
  layoutVars();
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight); drawRidge();
}

/* พิกัด Blender (x ตะวันออก, y เหนือ) → three (x, ขึ้น, -y) */
const P3 = (x, y, h = 0) => new THREE.Vector3(x, h, -y);

async function loadModels() {
  const gl = new GLTFLoader();
  const [isl, cas] = await Promise.all([gl.loadAsync('assets/3d/island.glb'), gl.loadAsync('assets/3d/cassava.glb')]);
  isl.scene.traverse((o) => {
    if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
    if (o.isMesh && o.material && o.material.name === 'Mountain') { o.castShadow = false; mtnMats.push(o.material); }
  });
  scene.add(isl.scene);
  META.districts.forEach((d) => {
    const node = isl.scene.getObjectByName('D_' + d.code);
    if (!node) throw new Error('ไม่พบอำเภอ ' + d.code + ' ในโมเดล');
    const mats = [];
    node.traverse((o) => { if (o.isMesh) { o.userData.code = d.code; if (o.material.name === 'Land') { o.material = o.material.clone(); mats.push(o.material); landMats.push(o.material); } } });
    districts[d.code] = { node, d, mats, y: 0, ty: 0, base: node.position.clone() };
  });
  buildRiver();
  buildPlants(cas.scene);
}

/* ---------- แม่น้ำปิง: ริบบอนไหลตามแนว OSM ---------- */
function buildRiver() {
  if (!META.river) return;
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { t: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: 'uniform float t; varying vec2 vUv; void main(){ float flow = fract(vUv.x*0.9 - t*0.35); float s = smoothstep(0.0,0.08,flow)*smoothstep(0.35,0.12,flow); float edge = 1.0-abs(vUv.y-0.5)*2.0; vec3 c = mix(vec3(0.16,0.52,0.78), vec3(0.75,0.92,1.0), s*0.55*edge); gl_FragColor = vec4(c, 0.55+0.4*smoothstep(0.0,0.35,edge)); }',
  });
  river = new THREE.Group(); river.name = 'PingRiver';
  META.river.lines.forEach((line) => {
    const pts = line.map(([x, y]) => P3(x, y, H + 0.02));
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    const N = Math.max(60, pts.length * 3), pos = [], uv = [], idx = [];
    let len = 0, prev = null;
    for (let i = 0; i <= N; i++) {
      const p = curve.getPoint(i / N), tg = curve.getTangent(i / N);
      const side = new THREE.Vector3(-tg.z, 0, tg.x).normalize().multiplyScalar(0.11 + 0.03 * Math.sin(i * 0.37));
      if (prev) len += p.distanceTo(prev); prev = p;
      pos.push(p.x - side.x, p.y, p.z - side.z, p.x + side.x, p.y, p.z + side.z);
      uv.push(len, 0, len, 1);
      if (i < N) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    const m = new THREE.Mesh(g, mat); m.renderOrder = 2;
    river.add(m);
  });
  river.userData.mat = mat;
  scene.add(river);
}

/* ---------- ต้นมัน: InstancedMesh ต่ออำเภอ จำนวน = พื้นที่เก็บเกี่ยวจริง ÷ RAI_PER_PLANT ---------- */
function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
function inside(p, ring) {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > p[1]) !== (yj > p[1]) && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
function edgeDist(p, ring) {
  let m = 1e9;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[j], [bx, by] = ring[i], dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((p[0] - ax) * dx + (p[1] - ay) * dy) / L));
    m = Math.min(m, Math.hypot(p[0] - ax - t * dx, p[1] - ay - t * dy));
  }
  return m;
}
function buildPlants(casScene) {
  const parts = [];
  casScene.updateMatrixWorld(true);
  casScene.traverse((o) => { if (o.isMesh) { const g = o.geometry.clone(); g.applyMatrix4(o.matrixWorld); parts.push({ g, m: o.material }); } });
  parts.forEach((p) => { p.m.side = p.m.name === 'CassavaLeaf' ? THREE.DoubleSide : THREE.FrontSide; });
  const maxBy = {};
  Object.values(dist).forEach((o) => Object.entries(o).forEach(([c, r]) => { maxBy[c] = Math.max(maxBy[c] || 0, r.harvested || 0); }));
  META.districts.forEach((d, k) => {
    const D = districts[d.code], max = Math.ceil((maxBy[d.code] || 0) / RAI_PER_PLANT);
    if (!max) return;
    const ring = d.ring, xs = ring.map((p) => p[0]), yv = ring.map((p) => p[1]);
    const area = Math.abs(ring.reduce((a, p, i) => { const q = ring[(i + 1) % ring.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0) / 2);
    const step = Math.sqrt(area / (max * 1.15)), R = rng(6200 + k * 97), pts = [];
    for (let x = Math.min(...xs); x < Math.max(...xs); x += step) for (let y = Math.min(...yv); y < Math.max(...yv); y += step) {
      const p = [x + (R() - 0.5) * step * 0.9, y + (R() - 0.5) * step * 0.9];
      if (inside(p, ring) && edgeDist(p, ring) > 0.09) pts.push(p);
    }
    for (let i = pts.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [pts[i], pts[j]] = [pts[j], pts[i]]; }
    const use = pts.slice(0, max), [cx, cy] = d.label;
    const inst = use.map((p) => ({ x: p[0] - cx, z: -(p[1] - cy), r: R() * Math.PI * 2, s: 0.26 + R() * 0.1, g: 0, tg: 0, delay: R() * 0.5 }));
    const meshes = parts.map(({ g, m }) => {
      const im = new THREE.InstancedMesh(g, m, Math.max(1, inst.length));
      im.castShadow = true; im.receiveShadow = false; im.count = inst.length; im.frustumCulled = false;
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      D.node.add(im);
      return im;
    });
    // ชิ้นอำเภอใน GLB อาจมีการหมุนจาก Y-up ให้ต้นตั้งตรงในพิกัดโลก
    meshes.forEach((im) => { im.quaternion.copy(D.node.quaternion).invert(); });
    plants.push({ code: d.code, inst, meshes, dirty: true });
  });
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
function updatePlants(dt) {
  plants.forEach((P) => {
    let moving = P.dirty;
    P.inst.forEach((it) => {
      if (it.wait > 0) { it.wait -= dt; moving = true; return; }
      const d = it.tg - it.g;
      if (Math.abs(d) > 0.002) { it.g += d * Math.min(1, dt * 4.5); moving = true; } else it.g = it.tg;
    });
    if (!moving) return;
    P.dirty = false;
    P.inst.forEach((it, i) => {
      const s = it.s * Math.max(0.0001, it.g);
      _p.set(it.x, H - 0.01, it.z); _q.setFromAxisAngle(UP, it.r + (1 - it.g) * 1.5); _s.set(s, s, s);
      _m.compose(_p, _q, _s);
      P.meshes.forEach((im) => im.setMatrixAt(i, _m));
    });
    P.meshes.forEach((im) => { im.instanceMatrix.needsUpdate = true; });
  });
}

/* ---------- เลือกอำเภอ ---------- */
function pickCode(e) {
  const r = renderer.domElement.getBoundingClientRect();
  ptr.x = ((e.clientX - r.left) / r.width) * 2 - 1; ptr.y = -((e.clientY - r.top) / r.height) * 2 + 1;
  ray.setFromCamera(ptr, camera);
  const objs = Object.values(districts).map((D) => D.node);
  const hit = ray.intersectObjects(objs, true).find((h) => { let o = h.object; while (o && !o.userData.code) o = o.parent; return !!o; });
  if (!hit) return null;
  let o = hit.object; while (o && !o.userData.code) o = o.parent;
  return o.userData.code;
}
function onPick(e) {
  if (!ptr.down || Math.hypot(e.clientX - ptr.down[0], e.clientY - ptr.down[1]) > 6) return;
  const c = pickCode(e);
  select(c && c !== state.sel ? c : null);
}
let hoverCode = null;
function onHover(e) {
  if (e.pointerType === 'touch') return;
  const c = pickCode(e);
  if (c === hoverCode) return;
  hoverCode = c;
  renderer.domElement.style.cursor = c ? 'pointer' : 'grab';
  Object.entries(districts).forEach(([k, D]) => D.mats.forEach((m) => { m.emissive.set(k === c || k === state.sel ? 0x2f5a1a : 0x000000); m.emissiveIntensity = k === state.sel ? 0.55 : 0.3; }));
}
function select(code) {
  state.sel = code || null;
  Object.entries(districts).forEach(([k, D]) => {
    D.ty = k === state.sel ? LIFT : 0;
    D.mats.forEach((m) => { m.emissive.set(k === state.sel ? 0x2f5a1a : 0x000000); m.emissiveIntensity = 0.55; });
  });
  if (state.mode === '2d') draw2d();
  Object.entries(labelEls).forEach(([k, el]) => el.classList.toggle('on', k === state.sel));
  renderInfo();
}

/* ---------- ป้ายชื่อ ---------- */
function buildLabels() {
  const host = $('labels');
  META.districts.forEach((d) => { const el = document.createElement('div'); el.className = 'lbl'; el.textContent = d.name; host.appendChild(el); labelEls[d.code] = el; });
}
const _v = new THREE.Vector3();
function placeLabels() {
  META.districts.forEach((d) => {
    const D = districts[d.code], el = labelEls[d.code];
    _v.copy(P3(d.label[0], d.label[1], H + 0.45 + D.y)).project(camera);
    const hide = _v.z > 1 || (MOBILE && !state.sel && (d.area_sqkm || 0) < 330 && camera.position.length() > 38);
    el.classList.toggle('hide', hide);
    el.style.left = ((_v.x + 1) / 2) * innerWidth + 'px';
    el.style.top = ((1 - _v.y) / 2) * innerHeight + 'px';
  });
}

/* ---------- สีตามผลผลิตต่อไร่ ---------- */
let tone = { t: 0.5, tt: 0.5 };
function applyTone(t) {
  sky.material.uniforms.top.value.copy(mix('skyTop', t));
  const hz = mix('horizon', t);
  sky.material.uniforms.horizon.value.copy(hz); scene.fog.color.copy(hz);
  mtnMats.forEach((m) => m.color.copy(mix('mountain', t)));
  landMats.forEach((m) => m.color.copy(mix('land', t)));
  sea.material.uniforms.col.value.copy(mix('sea', t));
}

/* ---------- วนเฟรม ---------- */
function loop() {
  requestAnimationFrame(loop);
  if (document.hidden) return;
  const dt = Math.min(0.05, clock.getDelta()), t = clock.elapsedTime;
  controls.update();
  Object.values(districts).forEach((D) => {
    D.y += (D.ty - D.y) * Math.min(1, dt * 6);
    D.node.position.y = D.base.y + D.y + (D.ty > 0 ? Math.sin(t * 2) * 0.04 : 0);
  });
  if (Math.abs(tone.tt - tone.t) > 0.001) { tone.t += (tone.tt - tone.t) * Math.min(1, dt * 2.5); applyTone(tone.t); }
  updatePlants(dt);
  if (river) river.userData.mat.uniforms.t.value = t;
  sea.material.uniforms.t.value = t;
  placeLabels();
  renderer.render(scene, camera);
}

/* ======================= ฤดู ข้อมูล การ์ด ======================= */
function setSeason(i) {
  i = Math.max(0, Math.min(prov.length - 1, i));
  state.idx = i;
  const r = prov[i], ds = dist[r.season] || {};
  plants.forEach((P) => {
    const row = ds[P.code], n = row ? Math.round((row.harvested || 0) / RAI_PER_PLANT) : 0;
    P.inst.forEach((it, k) => { const tg = k < n ? 1 : 0; if (tg !== it.tg) { it.tg = tg; it.wait = tg ? it.delay : 0; } });
    P.dirty = true;
  });
  if (r.yield) tone.tt = (r.yield - Y0) / (Y1 - Y0 || 1);
  $('seasonLine').textContent = `ฤดู ${r.season} · สถิติทางการ${Object.keys(ds).length ? '' : ' · ฤดูนี้มีเฉพาะยอดทั้งจังหวัด'}`;
  if (state.mode === '2d') draw2d();
  renderInfo(); drawRidge();
}

function rowsHtml(rows) { return rows.map(([k, v]) => `<div class="row"><span>${k}</span><b>${v}</b></div>`).join(''); }
function renderInfo() {
  const r = prov[state.idx], ds = dist[r.season] || {}, prev = prov[state.idx - 1];
  let h;
  if (state.sel) {
    const d = META.districts.find((x) => x.code === state.sel), x = ds[state.sel];
    h = `<h3>อ.${d.name} · ฤดู ${r.season}</h3>` + (x ? rowsHtml([
      ['พื้นที่เก็บเกี่ยว', fmt(x.harvested) + ' ไร่'], ['พื้นที่ปลูก', fmt(x.planted) + ' ไร่'], ['ผลผลิต', fmt(x.production) + ' ตัน'],
      ['ผลผลิตต่อไร่', fmt(yieldOf(x.production, x.harvested)) + ' กก.'], ['ต้นบนเกาะ', fmt(Math.round(x.harvested / RAI_PER_PLANT)) + ' ต้น'],
    ]) + `<div class="delta">ที่มา: ${x.src} · แตะอำเภอเดิมอีกครั้งเพื่อวางลง</div>` : `<div class="delta">ฤดูนี้ไม่มีสถิติรายอำเภอ (มีเฉพาะยอดทั้งจังหวัดจาก สศก.)</div>`);
  } else if (r.missing) {
    h = `<h3>ฤดู ${r.season}</h3><div class="delta">ยังไม่มีสถิติทางการ</div>`;
  } else {
    let delta = '';
    if (prev && !prev.missing) {
      const e = CS.explain(prev, r), parts = [['พื้นที่ปลูก', e.planted], ['สัดส่วนที่เก็บเกี่ยวได้', e.harvest], ['ผลผลิตต่อไร่', e.yield]];
      const main = parts.slice().sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0];
      delta = `<div class="delta">เทียบฤดู ${prev.season}: <b class="${e.change < 0 ? 'down' : 'up'}">${sg(e.change)} ตัน</b> · มาจาก${main[0]}มากที่สุด (${sg(main[1])} ตัน)</div>`;
    }
    h = `<h3>ทั้งจังหวัด · ฤดู ${r.season}</h3>` + rowsHtml([
      ['ผลผลิต', fmt(r.prod) + ' ตัน'], ['พื้นที่เก็บเกี่ยว', fmt(r.harvested) + ' ไร่'], ['พื้นที่ปลูก', fmt(r.planted) + ' ไร่'], ['ผลผลิตต่อไร่', fmt(r.yield) + ' กก.'],
    ]) + delta;
  }
  $('kv').innerHTML = h;
  $('legend').innerHTML = `🌿 1 ต้น = พื้นที่เก็บเกี่ยวจริง ${fmt(RAI_PER_PLANT)} ไร่ (รายอำเภอ) · 🎨 ฟ้า/ภูเขา/ผืนดินเขียวสด = ผลผลิตต่อไร่สูง เหลืองแห้ง = ต่ำ เทียบ ${ys.length} ฤดู (${fmt(Y0)}–${fmt(Y1)} กก./ไร่) · 🌊 แม่น้ำปิง · แตะอำเภอเพื่อยกขึ้นดูตัวเลข`;
}

/* ---------- สันเขาผลผลิต (SVG) ---------- */
function drawRidge() {
  const el = $('ridge'), W = el.clientWidth || 600, Hh = el.clientHeight || 110, pad = 18, top = 22, base = Hh - 18;
  const vals = prov.map((r) => (r.missing ? null : r.prod)), have = vals.filter((v) => v != null), mx = Math.max(...have), lo = Math.min(...have), mn = lo - (mx - lo) * 0.35;   // ฐานสันเขาต่ำกว่าค่าต่ำสุดเล็กน้อยให้เห็นขึ้นลง (ระบุในคำอธิบาย)
  const X = (i) => pad + ((W - pad * 2) * i) / (prov.length - 1), Yv = (v) => base - ((v - mn) / (mx - mn)) * (base - top);
  // เส้นโค้งผ่านทุกฤดูที่มีค่า ช่วงไม่มีข้อมูลตัดเส้น
  let segs = [], cur = [];
  vals.forEach((v, i) => { if (v == null) { if (cur.length) segs.push(cur); cur = []; } else cur.push([X(i), Yv(v)]); });
  if (cur.length) segs.push(cur);
  const smooth = (pts) => pts.map((p, i) => { if (!i) return `M${p[0]},${p[1]}`; const q = pts[i - 1], cx = (q[0] + p[0]) / 2; return `C${cx},${q[1]} ${cx},${p[1]} ${p[0]},${p[1]}`; }).join('');
  const areas = segs.map((s) => `<path d="${smooth(s)} L${s[s.length - 1][0]},${base} L${s[0][0]},${base} Z" fill="url(#rg)"/>` + `<path d="${smooth(s)}" fill="none" stroke="#065F46" stroke-width="2"/>`).join('');
  const i = state.idx, r = prov[i];
  const ticks = prov.map((p, k) => ((k % (W < 520 ? 4 : 2) === 0 || k === prov.length - 1) ? `<text class="tick" x="${X(k)}" y="${Hh - 3}" text-anchor="middle">${p.season}</text>` : '')).join('');
  const dots = vals.map((v, k) => (v == null ? '' : `<circle cx="${X(k)}" cy="${Yv(v)}" r="${k === i ? 5 : 2.2}" fill="${k === i ? '#D97706' : '#065F46'}"/>`)).join('');
  const lx = Math.max(60, Math.min(W - 60, X(i)));
  el.innerHTML = `<svg viewBox="0 0 ${W} ${Hh}" preserveAspectRatio="none"><defs><linearGradient id="rg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7fbf6a"/><stop offset=".55" stop-color="#4c8a5a"/><stop offset="1" stop-color="#2c5a3d" stop-opacity=".85"/></linearGradient></defs>
    ${areas}${dots}<line x1="${X(i)}" x2="${X(i)}" y1="${top - 6}" y2="${base}" stroke="#D97706" stroke-width="1.5" stroke-dasharray="3 3"/>
    <text class="now" x="${lx}" y="${top - 9}" text-anchor="middle">${r.season} · ${r.missing ? 'ไม่มีข้อมูล' : fmt(r.prod) + ' ตัน'}</text>${ticks}</svg>`;
  el.setAttribute('aria-valuenow', i); el.setAttribute('aria-valuetext', `ฤดู ${r.season}`);
  el._X = X; el._W = W;
}
function ridgeEvents() {
  const el = $('ridge');
  const at = (e) => { const r = el.getBoundingClientRect(), x = e.clientX - r.left, n = prov.length - 1, pad = 18; return Math.round(((x - pad) / (r.width - pad * 2)) * n); };
  let drag = false;
  el.addEventListener('pointerdown', (e) => { drag = true; el.setPointerCapture(e.pointerId); stopStory(); setSeason(at(e)); });
  el.addEventListener('pointermove', (e) => { if (drag) { const k = at(e); if (k !== state.idx) setSeason(k); } });
  el.addEventListener('pointerup', () => { drag = false; });
  el.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') { setSeason(state.idx - 1); e.preventDefault(); }
    if (e.key === 'ArrowRight') { setSeason(state.idx + 1); e.preventDefault(); }
    if (e.key === 'Home') setSeason(0); if (e.key === 'End') setSeason(prov.length - 1);
  });
}

/* ======================= โหมดเล่าเรื่อง 5 ฉาก (คำนวณจากข้อมูลจริงทั้งหมด) ======================= */
function scenes() {
  const ok = prov.map((r, i) => ({ r, i })).filter((x) => !x.r.missing);
  const hi = ok.reduce((a, b) => (b.r.prod > a.r.prod ? b : a)), lo = ok.reduce((a, b) => (b.r.prod < a.r.prod ? b : a));
  const L = ok[ok.length - 1], Pv = prov[L.i - 1];
  const S = [
    { i: L.i, sel: null, az: 0, t: `${ok.length} ฤดูบนเกาะเดียว`,
      x: `สันเขาด้านล่างคือผลผลิตมันสำปะหลังทั้งจังหวัดจาก สศก. ฤดู ${ok[0].r.season} ถึง ${L.r.season} อยู่ระหว่าง ${fmt(lo.r.prod)} ถึง ${fmt(hi.r.prod)} ตัน ต้นมันบนเกาะแต่ละต้นแทนพื้นที่เก็บเกี่ยวจริง ${fmt(RAI_PER_PLANT)} ไร่` },
    { i: hi.i, sel: null, az: 0.9, t: `ฤดูที่ผลผลิตสูงสุด ${hi.r.season}`,
      x: `ผลผลิต ${fmt(hi.r.prod)} ตัน จากพื้นที่เก็บเกี่ยว ${fmt(hi.r.harvested)} ไร่ ผลผลิตต่อไร่ ${fmt(hi.r.yield)} กก.${dist[hi.r.season] ? '' : ' · ฤดูนี้ยังไม่มีสถิติรายอำเภอ จึงไม่มีต้นมันบนเกาะ'}` },
    { i: lo.i, sel: null, az: 1.8, t: `ฤดูที่ผลผลิตต่ำสุด ${lo.r.season}`,
      x: `ผลผลิต ${fmt(lo.r.prod)} ตัน พื้นที่เก็บเกี่ยว ${fmt(lo.r.harvested)} ไร่ ผลผลิตต่อไร่ ${fmt(lo.r.yield)} กก. สังเกตสีท้องฟ้าและภูเขาที่เปลี่ยนตามผลผลิตต่อไร่` },
  ];
  if (Pv && !Pv.missing) {
    const e = CS.explain(Pv, L.r), parts = [['พื้นที่ปลูก', e.planted], ['สัดส่วนที่เก็บเกี่ยวได้', e.harvest], ['ผลผลิตต่อไร่', e.yield]];
    const main = parts.slice().sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0];
    S.push({ i: L.i, sel: null, az: 2.7, t: `ฤดูล่าสุด ${L.r.season} ${e.change < 0 ? 'ลดลง' : 'เพิ่มขึ้น'} เพราะอะไร`,
      x: `ผลผลิต${e.change < 0 ? 'ลดลง' : 'เพิ่มขึ้น'} ${fmt(Math.abs(e.change))} ตันจากฤดู ${Pv.season} แยกได้เป็น ${parts.map(([k, v]) => `${k} ${sg(v)}`).join(' · ')} ตัน ส่วนที่มากที่สุดคือ${main[0]}` });
  }
  const ds = dist[L.r.season] || {}, top = Object.entries(ds).sort((a, b) => b[1].harvested - a[1].harvested)[0];
  if (top) {
    const tot = Object.values(ds).reduce((a, x) => a + x.harvested, 0), d = META.districts.find((x) => x.code === top[0]);
    S.push({ i: L.i, sel: top[0], az: 3.6, t: `อ.${d.name} เก็บเกี่ยวมากที่สุด`,
      x: `ฤดู ${L.r.season} อ.${d.name} มีพื้นที่เก็บเกี่ยว ${fmt(top[1].harvested)} ไร่ คิดเป็น ${fmt((100 * top[1].harvested) / tot, 1)}% ของผลรวม 11 อำเภอ (แหล่ง: ${top[1].src}) แตะอำเภออื่นเพื่อเทียบได้` });
  }
  return S.slice(0, 5);
}
let SC = [];
function showScene(k) {
  SC = SC.length ? SC : scenes();
  state.story = Math.max(0, Math.min(SC.length - 1, k));
  const s = SC[state.story];
  $('story').hidden = false; $('btnStory').setAttribute('aria-pressed', 'true');
  $('storyStep').textContent = `${state.story + 1} / ${SC.length}`;
  $('storyTitle').textContent = s.t; $('storyText').textContent = s.x;
  $('storyPrev').disabled = state.story === 0; $('storyNext').textContent = state.story === SC.length - 1 ? 'จบ ✓' : 'ถัดไป ›';
  setSeason(s.i); select(s.sel);
  if (camera && !reduced) { setSpin(false); flyTo(s.az); }
}
function stopStory() { if (state.story < 0) return; state.story = -1; $('story').hidden = true; $('btnStory').setAttribute('aria-pressed', 'false'); }
let fly = null;
function flyTo(az) {
  const r = Math.hypot(camera.position.x, camera.position.z), from = Math.atan2(camera.position.x, camera.position.z);
  let to = az; while (to - from > Math.PI) to -= 2 * Math.PI; while (to - from < -Math.PI) to += 2 * Math.PI;
  const t0 = performance.now();
  cancelAnimationFrame(fly);
  const step = (now) => { const k = Math.min(1, (now - t0) / 1400), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2, a = from + (to - from) * e;
    camera.position.x = Math.sin(a) * r; camera.position.z = Math.cos(a) * r; if (k < 1) fly = requestAnimationFrame(step); };
  fly = requestAnimationFrame(step);
}
function setSpin(on) { state.spin = on && !reduced; if (controls) controls.autoRotate = state.spin; $('btnSpin').setAttribute('aria-pressed', String(state.spin)); }

/* ======================= แผนที่ 2 มิติ (ไม่มี WebGL / ลดการเคลื่อนไหว) ======================= */
function draw2d() {
  const r = prov[state.idx], ds = dist[r.season] || {}, all = META.districts.flatMap((d) => d.ring);
  const xs = all.map((p) => p[0]), yv = all.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...yv), y1 = Math.max(...yv);
  const mxh = Math.max(1, ...Object.values(ds).map((x) => x.harvested || 0));
  const paths = META.districts.map((d) => {
    const v = ds[d.code] ? ds[d.code].harvested / mxh : 0, col = ds[d.code] ? `hsl(${95 + 20 * v}, ${35 + 35 * v}%, ${80 - 38 * v}%)` : '#e5e7eb';
    return `<path data-code="${d.code}" class="${state.sel === d.code ? 'on' : ''}" fill="${col}" d="M${d.ring.map((p) => `${p[0]},${-p[1]}`).join('L')}Z"><title>${d.name}</title></path>`;
  }).join('');
  const river2 = META.river ? META.river.lines.map((l) => `<path d="M${l.map((p) => `${p[0]},${-p[1]}`).join('L')}" fill="none" stroke="#3a8fc7" stroke-width=".18" stroke-linecap="round"/>`).join('') : '';
  const lbl = META.districts.map((d) => `<text x="${d.label[0]}" y="${-d.label[1]}" font-size=".7" text-anchor="middle" fill="#12301f">${d.name}</text>`).join('');
  $('fbMap').innerHTML = `<svg viewBox="${x0 - 0.5} ${-y1 - 0.5} ${x1 - x0 + 1} ${y1 - y0 + 1}">${paths}${river2}${lbl}</svg>`;
}
function start2d(why) {
  state.mode = '2d';
  $('fallback').hidden = false; $('fbWhy').textContent = why + ' · สีเข้ม = พื้นที่เก็บเกี่ยวมาก (รายอำเภอ) · เส้นฟ้า = แม่น้ำปิง · แตะอำเภอเพื่อดูตัวเลข';
  $('btnSpin').hidden = true;
  $('fbMap').addEventListener('click', (e) => { const p = e.target.closest('path[data-code]'); if (p) select(p.dataset.code === state.sel ? null : p.dataset.code); });
  draw2d();
}

/* ======================= เริ่ม ======================= */
async function main() {
  $('src').textContent = `ที่มา: ผลผลิต/พื้นที่ทั้งจังหวัด ${OFF.province_source} · รายอำเภอ ${ST.source} และ ${OFF.districts_source} (ฤดู 2567/68) · แนวแม่น้ำปิง © OpenStreetMap contributors (ODbL) · โมเดล 3 มิติปั้นด้วย Blender · หน้านี้แสดงเฉพาะสถิติที่เกิดขึ้นแล้ว ไม่มีค่าคาดการณ์`;
  layoutVars(); addEventListener('resize', layoutVars);
  $('src').addEventListener('click', () => { $('src').classList.toggle('open'); layoutVars(); });
  META = await (await fetch('assets/3d/island_meta.json')).json();
  ridgeEvents();
  $('btnStory').addEventListener('click', () => (state.story >= 0 ? stopStory() : showScene(0)));
  $('storyClose').addEventListener('click', stopStory);
  $('storyPrev').addEventListener('click', () => showScene(state.story - 1));
  $('storyNext').addEventListener('click', () => (state.story >= SC.length - 1 ? stopStory() : showScene(state.story + 1)));
  $('btnSpin').addEventListener('click', () => setSpin(!state.spin));
  const why = !webglOk() ? 'เครื่องนี้ไม่รองรับ WebGL จึงแสดงแผนที่ 2 มิติแทน' : reduced ? 'อุปกรณ์ตั้งค่าลดการเคลื่อนไหว จึงแสดงแผนที่ 2 มิติแทน' : '';
  if (why || /[?&]2d\b/.test(location.search)) { start2d(why || 'แสดงแผนที่ 2 มิติ'); setSeason(state.idx); state.ready = true; return; }
  initScene(); buildLabels();
  try { await loadModels(); }
  catch (e) { console.error(e); renderer.domElement.remove(); $('labels').innerHTML = ''; start2d('โหลดโมเดล 3 มิติไม่สำเร็จ จึงแสดงแผนที่ 2 มิติแทน'); setSeason(state.idx); state.ready = true; return; }
  applyTone(0.5);
  setSeason(state.idx);
  loop();
  state.ready = true;
}
window.KPPIsland = { state, prov, dist, setSeason, select, showScene, stopStory, get plants() { return plants; }, get rpp() { return RAI_PER_PLANT; } };
main().catch((e) => { console.error(e); $('seasonLine').textContent = 'เกิดข้อผิดพลาด: ' + e.message; });
