/* หน้า "เพราะอะไร" (v5 ระยะ 5) — หน้าสาธารณะ ใช้เฉพาะสถิติทางการที่จบฤดูแล้ว ไม่มีค่าคาดการณ์
 * คำตอบเดียว: ผลผลิตฤดูนี้ต่างจากฤดูก่อนเพราะ พื้นที่ปลูก · สัดส่วนที่เก็บเกี่ยวได้ · ผลผลิตต่อไร่
 * - แยกสาเหตุด้วย CASSAVA.explain (engine/season.js) สามส่วนรวมเท่าผลต่างพอดี ไม่เขียนสูตรซ้ำ
 * - กองหัวมัน 3 มิติ (ปั้นด้วย Blender: tools/3d/build_roots.py): จำนวนหัวในกอง = ตันที่เปลี่ยนจริง ÷ ตันต่อหัว (แสดงบนหน้า)
 *   ความสูงยุ้งฤดูก่อน/ฤดูนี้ = ผลผลิต แกนตัดฐาน (ระบุบนหน้า)
 * - รายเดือน/ไตรมาส: ผลผลิตฤดู × ร้อยละรายเดือนของ สศก. มีเฉพาะฤดูที่ สศก. เผยแพร่ ฤดูอื่นแจ้งว่าไม่มี ไม่เดา
 * - ปี พ.ศ.: ป้ายสถิติทางการปี Y = ฤดู (Y−1)/Y ตามกติกา engine/season.js
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const CS = window.CASSAVA, OFF = window.KPP_OFFICIAL, ST = window.KPP_STATS;
const $ = (id) => document.getElementById(id);
const nf = new Intl.NumberFormat('en-US');
const fmt = (v, d = 0) => (Number.isFinite(v) ? nf.format(+v.toFixed(d)) : '–');
const sg = (v, d = 0) => (v < 0 ? '−' : '+') + fmt(Math.abs(v), d);
const pc = (a, b) => ((b / a - 1) * 100);
const MOBILE = matchMedia('(max-width: 899px)').matches;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const KEYS = [
  { k: 'planted', name: 'พื้นที่ปลูก', short: 'พื้นที่ปลูก', col: '#0e7490', ph: ['ปลูกมากขึ้น', 'ปลูกน้อยลง'] },
  { k: 'harvest', name: 'สัดส่วนที่เก็บเกี่ยวได้', short: 'สัดส่วนเก็บเกี่ยว', col: '#b45309', ph: ['เก็บเกี่ยวได้เต็มพื้นที่มากขึ้น', 'พื้นที่ที่เก็บเกี่ยวได้เทียบกับที่ปลูกน้อยลง'] },
  { k: 'yield', name: 'ผลผลิตต่อไร่', short: 'ต่อไร่', col: '#7c3aed', ph: ['ได้ผลผลิตต่อไร่มากขึ้น', 'ได้ผลผลิตต่อไร่น้อยลง'] },
];
// ฤดูเก่า (ก่อน 2559/60) สศก. ไม่มีพื้นที่ปลูก จึงแยกได้สองส่วน: พื้นที่เก็บเกี่ยว × ผลผลิตต่อไร่ (CASSAVA.explainHarvested)
const KEYS2 = [{ k: 'harvested', name: 'พื้นที่เก็บเกี่ยว', short: 'พื้นที่เก็บเกี่ยว', col: '#2563eb', ph: ['เก็บเกี่ยวได้หลายไร่ขึ้น', 'พื้นที่เก็บเกี่ยวน้อยลง'] }, KEYS[2]];
const phrase = (K, v) => K.ph[v >= 0 ? 0 : 1];
// ความกว้างภาพ SVG ตามจอจริง (หน่วยใกล้พิกเซล) ให้ตัวอักษรไม่เล็กเกินบนมือถือ
const vw = (el) => Math.round(Math.max(480, Math.min(1000, ((el && el.clientWidth) || 1000) * 1.3)));
const MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const QUARTERS = ['ม.ค.–มี.ค.', 'เม.ย.–มิ.ย.', 'ก.ค.–ก.ย.', 'ต.ค.–ธ.ค.'];

/* ---------- ข้อมูล: จังหวัด สศก. 17 ฤดู + รายอำเภอ (แหล่งเดียวต่อฤดู ไม่บวกข้ามแหล่ง) ---------- */
const prov = CS.fillGaps(OFF.province.map((r) => Object.assign({}, r)));
const dist = {};
ST.rows.forEach((r) => { (dist[CS.officialSeason(r.year)] = dist[CS.officialSeason(r.year)] || {})[r.district_code] = { planted: r.planted, harvested: r.harvested, prod: r.production, src: 'สถิติจังหวัด' }; });
OFF.districts.forEach((r) => { const o = (dist[r.season] = dist[r.season] || {}); if (!o[r.district_code]) o[r.district_code] = { planted: r.planted, harvested: r.harvested, prod: r.production, src: 'สศก.' }; });
const MONTH = OFF.month || { seasons: {} };

function pairOf(season, code) {
  const i = prov.findIndex((r) => r.season === season), b = prov[i], a = prov[i - 1];
  if (!b || b.missing || !a || a.missing) return { err: 'ไม่มีฤดูก่อนหน้าให้เทียบ' };
  let ra = a, rb = b;
  if (code) {
    ra = (dist[a.season] || {})[code]; rb = (dist[b.season] || {})[code];
    if (!ra || !rb) return { err: `ไม่มีสถิติรายอำเภอของฤดู ${a.season} และ ${b.season} ครบทั้งคู่ (รายอำเภอมีตั้งแต่ฤดู 2557/58)`, a: a.season, b: b.season };
  }
  try { const three = ra.planted > 0 && rb.planted > 0; return { a: a.season, b: b.season, ra, rb, keys: three ? KEYS : KEYS2, e: three ? CS.explain(ra, rb) : CS.explainHarvested(ra, rb) }; } catch (x) { return { err: 'ข้อมูลฤดูนี้ไม่ครบ (' + x.message + ')', a: a.season, b: b.season }; }
}
const seasons = prov.filter((r, i) => i > 0 && !pairOf(r.season).err).map((r) => r.season);
const state = { season: seasons[seasons.length - 1], code: null, frame: 'season' };
const lab = (s) => (state.frame === 'year' ? `ปี ${CS.seasonStart(s) + 1}` : `ฤดู ${s}`);
let META = null;
const dname = (c) => (META ? (META.districts.find((d) => d.code === c) || {}).name : c) || c;

/* ======================= คำตอบเป็นภาษาคน ======================= */
function renderAnswer(P) {
  const scope = state.code ? 'อ.' + dname(state.code) : 'ทั้งจังหวัด';
  $('scopeName').textContent = scope; $('scopeAll').hidden = !state.code;
  if (P.err) {
    $('headline').textContent = `${scope} · ${lab(state.season)}`; $('lead').textContent = P.err; $('parts').innerHTML = ''; return;
  }
  const e = P.e, d = e.change, up = d >= 0, pct = pc(P.ra.prod, P.rb.prod);
  $('headline').innerHTML = `${scope} ${lab(P.b)} ผลผลิต<span class="${up ? 'up' : 'down'}">${up ? 'เพิ่มขึ้น' : 'ลดลง'} ${fmt(Math.abs(d))} ตัน</span> (${sg(pct, 1)}%) จาก${lab(P.a)}`;
  const parts = P.keys.map((K) => ({ K, v: e[K.k] })), same = parts.filter((p) => Math.sign(p.v) === Math.sign(d) || d === 0).sort((x, y) => Math.abs(y.v) - Math.abs(x.v));
  const opp = parts.filter((p) => !same.includes(p)).sort((x, y) => Math.abs(y.v) - Math.abs(x.v)), main = same[0] || parts.slice().sort((x, y) => Math.abs(y.v) - Math.abs(x.v))[0];
  let t = `ส่วนใหญ่เพราะ<b>${phrase(main.K, main.v)}</b> (${sg(main.v)} ตัน)`;
  if (same[1] && Math.abs(same[1].v) > Math.abs(d) * 0.15) t += ` รองลงมาคือ${phrase(same[1].K, same[1].v)} (${sg(same[1].v)} ตัน)`;
  if (opp[0] && Math.abs(opp[0].v) > Math.abs(d) * 0.05) t += ` ส่วนที่${up ? 'ฉุดไว้' : 'ช่วยพยุงไว้'}คือ${phrase(opp[0].K, opp[0].v)} (${sg(opp[0].v)} ตัน)`;
  $('lead').innerHTML = t;
  const det = {
    planted: `${fmt(P.ra.planted)} → ${fmt(P.rb.planted)} ไร่ (${sg(pc(P.ra.planted, P.rb.planted), 1)}%)`,
    harvest: `${fmt(P.ra.harvested / P.ra.planted * 100, 1)}% → ${fmt(P.rb.harvested / P.rb.planted * 100, 1)}% ของพื้นที่ปลูก`,
    harvested: `${fmt(P.ra.harvested)} → ${fmt(P.rb.harvested)} ไร่ (${sg(pc(P.ra.harvested, P.rb.harvested), 1)}%) · ฤดูนี้ไม่มีพื้นที่ปลูกในสถิติ สศก. จึงแยกได้สองส่วน`,
    yield: `${fmt(P.ra.prod * 1000 / P.ra.harvested)} → ${fmt(P.rb.prod * 1000 / P.rb.harvested)} กก./ไร่ (${sg(pc(P.ra.prod / P.ra.harvested, P.rb.prod / P.rb.harvested), 1)}%)`,
  };
  $('parts').innerHTML = parts.map((p) => `<li class="${p === main ? 'main' : ''}"><i style="background:${p.K.col}"></i><span>จาก${p.K.name}<small>${det[p.K.k]}</small></span><b class="${p.v < 0 ? 'down' : 'up'}">${sg(p.v)} ตัน</b></li>`).join('')
    + `<li><i style="background:#334155"></i><span>รวม (เท่าผลต่างพอดี)<small>${fmt(P.ra.prod)} → ${fmt(P.rb.prod)} ตัน</small></span><b class="${d < 0 ? 'down' : 'up'}">${sg(d)} ตัน</b></li>`;
}

/* ======================= กองหัวมัน 3 มิติ ======================= */
let R3 = null;   // { renderer, scene, camera, controls, inst:[InstancedMesh], crates, ... }
const CAP = 420, PER_LAYER = 16, LAYER = 0.15, COLW = 1.45, GAP = 2.25;
const COLS = ['ฤดูก่อน', ...KEYS.map((K) => K.name), 'ฤดูนี้'];
function webglOk() { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; } }

function slatTex() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128; const x = c.getContext('2d');
  x.fillStyle = '#c99a62'; x.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#b98a54' : '#d4a86f'; x.fillRect(0, i * 16, 128, 13); x.fillStyle = 'rgba(80,50,20,.35)'; x.fillRect(0, i * 16 + 13, 128, 3); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
async function init3d() {
  const host = $('three');
  const renderer = new THREE.WebGLRenderer({ antialias: !MOBILE, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, MOBILE ? 1.5 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  host.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 200);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.enablePan = false; controls.enableZoom = false;   // ล้อเมาส์ใช้เลื่อนหน้า ไม่ซูม
  if (MOBILE) { controls.enabled = false; renderer.domElement.style.touchAction = 'pan-y'; }   // จอสัมผัส: ปัดนิ้วเลื่อนหน้าได้ กล้องส่ายเอง controls.minDistance = 8; controls.maxDistance = 30;
  controls.minPolarAngle = 0.5; controls.maxPolarAngle = 1.42; controls.minAzimuthAngle = -1.0; controls.maxAzimuthAngle = 1.0;
  scene.add(new THREE.HemisphereLight(0xf3fbff, 0x8a7350, 1.15));
  const sun = new THREE.DirectionalLight(0xfff0d0, 2.3); sun.position.set(6, 14, 9); sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 40 }); sun.shadow.bias = -0.0008;
  scene.add(sun);
  // ลานดินและแท่นไม้
  const ground = new THREE.Mesh(new THREE.CircleGeometry(16, 64), new THREE.MeshStandardMaterial({ color: 0xe8dcbc, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.02; ground.receiveShadow = true; scene.add(ground);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(GAP * 4 + COLW + 1.2, 0.18, 2.6), new THREE.MeshStandardMaterial({ color: 0x9c7a52, roughness: 0.9 }));
  deck.position.y = -0.09; deck.receiveShadow = true; scene.add(deck);
  // ยุ้งฤดูก่อน/ฤดูนี้ (กล่องไม้ระแนง)
  const tex = slatTex(), crate = () => { const m = new THREE.Mesh(new THREE.BoxGeometry(COLW, 1, 1.7), new THREE.MeshStandardMaterial({ map: tex.clone(), roughness: 0.85 })); m.castShadow = true; m.receiveShadow = true; scene.add(m); return m; };
  const crates = [crate(), crate()];
  crates.forEach((m) => { m.material.map.needsUpdate = true; });
  // กล่องแก้วบอกช่วงที่เปลี่ยน (เขียว = เพิ่ม แดง = ลด)
  const glass = KEYS.map(() => { const m = new THREE.Mesh(new THREE.BoxGeometry(COLW + 0.12, 1, 1.82), new THREE.MeshStandardMaterial({ color: 0x22c55e, transparent: true, opacity: 0.16, roughness: 0.2, depthWrite: false })); m.renderOrder = 2; scene.add(m); return m; });
  const links = new THREE.Group(); scene.add(links);
  // ชั้นวางไม้ใต้กองหัวมัน (แผ่นรอง + เสา 4 ต้น) ให้กองที่ลอยอยู่ตามระดับน้ำตกมีที่วาง
  const wood = new THREE.MeshStandardMaterial({ color: 0x8b6a45, roughness: 0.9 });
  const shelves = KEYS.map(() => {
    const g = new THREE.Group(), top = new THREE.Mesh(new THREE.BoxGeometry(COLW + 0.2, 0.07, 1.9), wood); top.castShadow = top.receiveShadow = true; g.add(top);
    const legs = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 1, 8), wood); l.position.set(sx * (COLW / 2 + 0.02), 0, sz * 0.86); l.castShadow = true; g.add(l); return l; });
    g.userData = { top, legs }; scene.add(g); return g;
  });
  // หัวมันจาก Blender → InstancedMesh ต่อวัสดุ
  const gl = await new GLTFLoader().loadAsync('assets/3d/cassava_root.glb');
  const parts = []; gl.scene.updateMatrixWorld(true);
  gl.scene.traverse((o) => { if (o.isMesh) { const g = o.geometry.clone(); g.applyMatrix4(o.matrixWorld); parts.push({ g, m: o.material }); } });
  const S = 0.55;   // ความยาวหัว ≈ 0.55 หน่วย
  const inst = parts.map(({ g, m }) => {
    g.scale(S, S, S);
    const im = new THREE.InstancedMesh(g, m, CAP); im.castShadow = true; im.receiveShadow = true; im.count = 0;
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.frustumCulled = false; scene.add(im); return im;
  });
  inst.forEach((im) => { im.setColorAt(0, new THREE.Color(1, 1, 1)); });
  R3 = { renderer, scene, camera, controls, inst, crates, glass, shelves, links, roots: [], clock: new THREE.Clock(), host, fitW: 10, fitH: 5, dist: 15 };
  new ResizeObserver(size3d).observe(host); size3d();
  controls.addEventListener('start', () => { R3.user = true; });
  loop();
}
function size3d() {
  const w = R3.host.clientWidth, h = R3.host.clientHeight; if (!w || !h) return;
  R3.renderer.setSize(w, h); R3.camera.aspect = w / h; R3.camera.updateProjectionMatrix(); fitCam();
}
/* วางกล้องให้เห็นทั้งน้ำตกพอดีกรอบ ทั้งจอกว้างและจอแคบ */
function fitCam() {
  const c = R3.camera, t = Math.tan(c.fov * Math.PI / 360), w = R3.fitW + 2.2, h = R3.fitH + 1.6;
  R3.dist = Math.min(34, Math.max(h / 2 / t, w / 2 / t / c.aspect) * 1.1);
  R3.controls.maxDistance = R3.dist * 1.6; R3.controls.minDistance = Math.min(8, R3.dist * 0.5);
  R3.controls.target.set(0, R3.fitH * 0.45, 0);
  if (!R3.user) camPos(0);
}
function camPos(a) { const e = 0.3, d = R3.dist, T = R3.controls.target; R3.camera.position.set(T.x + Math.sin(a) * Math.cos(e) * d, T.y + Math.sin(e) * d, T.z + Math.cos(a) * Math.cos(e) * d); }
const niceT = (tons, maxN) => [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000, 20000, 25000, 50000, 100000].find((t) => tons / t <= maxN) || 100000;

/* ผังน้ำตก: ระดับ ฤดูก่อน → +พื้นที่ → +สัดส่วนเก็บเกี่ยว → +ผลผลิตต่อไร่ = ฤดูนี้ ; ใช้ทั้ง 3 มิติและภาพ 2 มิติ/พิมพ์ */
function plan(P) {
  const v = P.keys.map((K) => P.e[K.k]), L = [P.ra.prod];
  v.forEach((x) => L.push(L[L.length - 1] + x));
  const tot = v.reduce((a, x) => a + Math.abs(x), 0), T = niceT(tot, 300);
  const s = LAYER / (T * PER_LAYER);                 // หน่วยต่อตัน ให้ 1 ชั้นหัวมันสูงเท่าตันจริง
  const lo = Math.min(...L), hi = Math.max(...L);
  const A = Math.max(0, Math.floor((hi - Math.max(4.2 / s, (hi - lo) * 1.6)) / 10000) * 10000);   // แกนตัดฐาน ปัดหลักหมื่น
  return { v, L, T, s: Math.min(s, 5 / (hi - A || 1)), A, n: v.length };
}
function update3d(P) {
  if (!R3) return;
  const { inst, crates, glass, shelves, links } = R3;
  while (links.children.length) links.remove(links.children[0]);
  if (P.err) { inst.forEach((im) => { im.count = 0; }); crates.forEach((c) => { c.visible = false; }); glass.forEach((g) => { g.visible = false; }); shelves.forEach((g) => { g.visible = false; }); tags(null); $('rootNote').textContent = '— ' + P.err; return; }
  const W = plan(P), y = (t) => (t - W.A) * W.s, X = (i) => (i - (W.n + 1) / 2) * GAP;
  R3.fitW = (W.n + 1) * GAP + COLW; R3.fitH = Math.max(...W.L.map(y)) + 0.6; fitCam();
  // ยุ้ง
  glass.forEach((g) => { g.visible = false; }); shelves.forEach((g) => { g.visible = false; });
  [[0, W.L[0]], [W.n + 1, W.L[W.n]]].forEach(([i, t], k) => {
    const c = crates[k], h = Math.max(0.05, y(t)); c.visible = true; c.scale.y = h; c.position.set(X(i), h / 2, 0);
    c.material.map.repeat.set(1, Math.max(1, h / 0.9)); c.material.map.needsUpdate = true;
  });
  // หัวมัน: จำนวน = |ตันที่เปลี่ยน| ÷ T วางเป็นชั้นในกล่องแก้ว
  const roots = [], rnd = mulberry(W.T + Math.round(P.e.change));
  W.v.forEach((v, k) => {
    const lo = Math.min(W.L[k], W.L[k + 1]), hi = Math.max(W.L[k], W.L[k + 1]), n = Math.round(Math.abs(v) / W.T), h = y(hi) - y(lo);
    const g = glass[k]; g.visible = h > 0.01; g.scale.y = Math.max(0.01, h); g.position.set(X(k + 1), y(lo) + h / 2, 0);
    g.material.color.set(v >= 0 ? 0x22c55e : 0xef4444);
    const sh = shelves[k], b = y(lo); sh.visible = true; sh.position.set(X(k + 1), 0, 0); sh.userData.top.position.y = b - 0.035;
    sh.userData.legs.forEach((l) => { l.scale.y = Math.max(0.01, b - 0.07); l.position.y = (b - 0.07) / 2; });
    const layers = Math.max(1, Math.ceil(n / PER_LAYER)), sp = h / layers;
    for (let j = 0; j < n && roots.length < CAP; j++) {
      const layer = Math.floor(j / PER_LAYER), q = j % PER_LAYER, col = q % 2, row = Math.floor(q / 2);
      roots.push({
        x: X(k + 1) + (col - 0.5) * 0.64 + (rnd() - 0.5) * 0.08, y: y(lo) + sp * (layer + 0.5), z: -0.72 + row * 0.205 + (rnd() - 0.5) * 0.04,
        ry: (rnd() - 0.5) * 0.35 + (layer % 2 ? Math.PI : 0), rx: rnd() * Math.PI * 2, neg: v < 0, d: (layer * 0.05 + rnd() * 0.25),
      });
    }
    // เส้นต่อระดับ
    const lv = y(W.L[k + 1]), m = new THREE.LineDashedMaterial({ color: 0x475569, dashSize: 0.12, gapSize: 0.08 });
    const ln = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(X(k) - COLW / 2, lv, 0.9), new THREE.Vector3(X(k + 2) + COLW / 2, lv, 0.9)]), m);
    ln.computeLineDistances(); links.add(ln);
  });
  const t0 = R3.clock.elapsedTime;
  R3.roots = roots.map((r) => Object.assign(r, { t0: t0 + (reduced ? 0 : r.d) }));
  inst.forEach((im) => { im.count = roots.length; roots.forEach((r, i) => im.setColorAt(i, r.neg ? new THREE.Color(1.0, 0.62, 0.58) : new THREE.Color(1, 1, 1))); im.instanceColor.needsUpdate = true; });
  $('rootNote').textContent = `1 หัว = ${fmt(W.T)} ตัน · ${fmt(roots.length)} หัว · ยุ้งเริ่มนับที่ ${fmt(W.A)} ตัน (ตัดฐานให้เห็นส่วนที่เปลี่ยน)`;
  tags(P, W, X, y);
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1);
function loop() {
  requestAnimationFrame(loop);
  if (document.hidden || !R3) return;
  const t = R3.clock.getElapsedTime();
  if (!R3.user && !reduced) camPos(Math.sin(t * 0.15) * 0.3);
  R3.controls.update();
  R3.roots.forEach((r, i) => {
    const k = Math.min(1, Math.max(0, (t - r.t0) / 0.7)), e = 1 - Math.pow(1 - k, 3), bounce = k < 1 ? 0 : 0;
    _p.set(r.x, r.y + (1 - e) * 4 + bounce, r.z); _e.set(r.rx * (1 - e) , r.ry, 0.25 * Math.sin(r.rx)); _q.setFromEuler(_e);
    _m.compose(_p, _q, _s); R3.inst.forEach((im) => im.setMatrixAt(i, _m));
  });
  R3.inst.forEach((im) => { im.instanceMatrix.needsUpdate = true; });
  if (R3.tagFn) R3.tagFn();
  R3.renderer.render(R3.scene, R3.camera);
}
function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function tags(P, W, X, y) {
  const host = $('tags'); host.innerHTML = ''; R3.tagFn = null; if (!P) return;
  const items = [[0, W.L[0], `${lab(P.a)}`, fmt(W.L[0]) + ' ตัน', '']].concat(W.v.map((v, k) => [k + 1, Math.max(W.L[k], W.L[k + 1]), P.keys[k].short, sg(v) + ' ตัน', v < 0 ? 'down' : 'up']), [[W.n + 1, W.L[W.n], `${lab(P.b)}`, fmt(W.L[W.n]) + ' ตัน', '']]);
  const els = items.map(([i, t, n, val, c]) => { const el = document.createElement('div'); el.className = 'tag'; el.innerHTML = `${n}<b class="${c}">${val}</b>`; host.appendChild(el); return { el, p: new THREE.Vector3(X(i), y(t) + 0.25, 0) }; });
  const v = new THREE.Vector3();
  R3.tagFn = () => {
    const w = R3.host.clientWidth, h = R3.host.clientHeight, ox = R3.host.offsetLeft, oy = R3.host.offsetTop;   // ป้ายวางเทียบกรอบ 3 มิติ ไม่ใช่ทั้งการ์ด
    els.forEach(({ el, p }) => { v.copy(p).project(R3.camera); el.style.left = ox + ((v.x + 1) / 2) * w + 'px'; el.style.top = oy + ((1 - v.y) / 2) * h + 'px'; el.classList.toggle('hide', v.z > 1); });
  };
}

/* ======================= ภาพ 2 มิติ (เครื่องไม่มี WebGL / ลดการเคลื่อนไหว / พิมพ์) ======================= */
function draw2d(P) {
  const svg = $('wf2d');
  if (P.err) { svg.innerHTML = ''; return; }
  const W = plan(P), Wd = vw(svg.parentElement), Hd = 360, top = 40, bot = 300, hi = Math.max(...W.L), sy = (t) => bot - (t - W.A) / (hi - W.A) * (bot - top), step = (Wd - 120) / (W.n + 2), bw = step * 0.6, gx = (i) => 70 + i * step + step * 0.2;
  let s = `<line x1="40" x2="${Wd - 20}" y1="${bot}" y2="${bot}" stroke="#94a3b8"/><text x="40" y="${bot + 16}" font-size="12" fill="#64748b">ฐาน ${fmt(W.A)} ตัน (ตัดฐาน)</text>`;
  const bars = [[0, W.A, W.L[0], '#a07a4e', lab(P.a), fmt(W.L[0])]].concat(W.v.map((v, k) => [k + 1, Math.min(W.L[k], W.L[k + 1]), Math.max(W.L[k], W.L[k + 1]), v < 0 ? '#dc2626' : '#16a34a', P.keys[k].short, sg(v)]), [[W.n + 1, W.A, W.L[W.n], '#a07a4e', lab(P.b), fmt(W.L[W.n])]]);
  bars.forEach(([i, a, b, col, n, val], j) => {
    const y1 = sy(b), y0 = sy(a);
    s += `<rect x="${gx(i)}" y="${y1}" width="${bw}" height="${Math.max(2, y0 - y1)}" rx="6" fill="${col}" opacity=".9"/>`;
    s += `<text x="${gx(i) + bw / 2}" y="${y1 - 8}" text-anchor="middle" font-size="${step < 110 ? 12 : 15}" font-weight="600" fill="#0f172a">${val}</text>`;
    s += `<text x="${gx(i) + bw / 2}" y="${bot + 34}" text-anchor="middle" font-size="${step < 110 ? 11 : 13}" fill="#475569">${n}</text>`;
    if (j <= W.n) { const ly = sy(W.L[j]); s += `<line x1="${gx(i) + bw}" x2="${gx(i + 1)}" y1="${ly}" y2="${ly}" stroke="#475569" stroke-dasharray="4 3"/>`; }
  });
  svg.setAttribute('viewBox', `0 0 ${Wd} ${Hd}`); svg.innerHTML = s;
}

/* ======================= รายเดือน / ไตรมาส (ร้อยละรายเดือนของ สศก.) ======================= */
function drawMonthly(P) {
  const box = $('monthBox'), on = state.frame === 'month' || state.frame === 'quarter';
  box.hidden = !on; $('three').parentElement.classList.toggle('monthly', on);
  $('stageTitle').textContent = on ? (state.frame === 'quarter' ? 'ผลผลิตรายไตรมาส' : 'ผลผลิตรายเดือน') : 'กองหัวมันแยกสาเหตุ'; $('rootNote').hidden = on;
  if (!on) return;
  const ok = (s) => !!MONTH.seasons[s], avail = seasons.filter((s) => ok(s) && ok(pairOf(s).a));
  if (P.err || !ok(P.a) || !ok(P.b) || state.code) {
    box.innerHTML = `<p><b>${state.code ? 'รายเดือนมีเฉพาะทั้งจังหวัด' : `ไม่มีข้อมูลรายเดือนของ${P.err ? 'ฤดูนี้' : ` ${!ok(P.a) ? P.a : P.b}`}`}</b> — สศก. เผยแพร่ร้อยละผลผลิตรายเดือนของจังหวัดเฉพาะฤดู ${Object.keys(MONTH.seasons).join(', ')} ระบบไม่เดาตัวเลขเดือนที่ไม่มี</p>`
      + `<div class="jump">${avail.map((s) => `<button type="button" data-s="${s}">ดู ${lab(s)} เทียบ${lab(pairOf(s).a)}</button>`).join('')}${state.code ? '<button type="button" data-all="1">ดูทั้งจังหวัด</button>' : ''}</div>`;
    box.querySelectorAll('[data-s]').forEach((b) => b.addEventListener('click', () => { state.code = null; go(b.dataset.s); }));
    box.querySelectorAll('[data-all]').forEach((b) => b.addEventListener('click', () => { state.code = null; render(); }));
    return;
  }
  const per = (s, r) => MONTH.seasons[s].map((x) => r.prod * x / 100);
  let A = per(P.a, P.ra), B = per(P.b, P.rb), names = MONTHS;
  if (state.frame === 'quarter') { const q = (v) => [0, 1, 2, 3].map((i) => v[i * 3] + v[i * 3 + 1] + v[i * 3 + 2]); A = q(A); B = q(B); names = QUARTERS; }
  const n = names.length, mx = Math.max(...A, ...B), Wd = vw(box), top = 26, bot = 200, bw = (Wd - 80) / n, sy = (v) => bot - v / mx * (bot - top);
  const diffs = B.map((b, i) => b - A[i]), big = diffs.reduce((m, d, i) => (Math.abs(d) > Math.abs(diffs[m]) ? i : m), 0);
  let s = `<line x1="40" x2="${Wd - 20}" y1="${bot}" y2="${bot}" stroke="#94a3b8"/>`;
  names.forEach((nm, i) => {
    const x = 50 + i * bw, w = bw * 0.36;
    s += `<rect x="${x + bw * 0.1}" y="${sy(A[i])}" width="${w}" height="${bot - sy(A[i])}" rx="3" fill="#cbd5e1"><title>${lab(P.a)} ${nm} ${fmt(A[i])} ตัน</title></rect>`;
    s += `<rect x="${x + bw * 0.1 + w}" y="${sy(B[i])}" width="${w}" height="${bot - sy(B[i])}" rx="3" fill="${diffs[i] < 0 ? '#dc2626' : '#16a34a'}"><title>${lab(P.b)} ${nm} ${fmt(B[i])} ตัน</title></rect>`;
    s += `<text x="${x + bw * 0.46}" y="${bot + 16}" text-anchor="middle" font-size="${n > 6 ? 12 : 14}" fill="#475569">${nm}</text>`;
    if (Math.abs(diffs[i]) > mx * 0.02) s += `<text x="${x + bw * 0.46}" y="${Math.min(sy(A[i]), sy(B[i])) - 6}" text-anchor="middle" font-size="${n > 6 ? 11 : 13}" fill="${diffs[i] < 0 ? '#b42323' : '#067a06'}">${sg(diffs[i] / 1000, 0)}k</text>`;
  });
  box.innerHTML = `<p>ผลผลิต${state.frame === 'quarter' ? 'รายไตรมาส' : 'รายเดือน'} = ผลผลิตทั้งฤดู × ร้อยละรายเดือนของ สศก. · <span style="color:#94a3b8">■</span> ${lab(P.a)} <span style="color:#16a34a">■</span>/<span style="color:#dc2626">■</span> ${lab(P.b)} · ต่างกันมากสุดช่วง <b>${names[big]}</b> (${sg(diffs[big])} ตัน)</p>`
    + `<svg viewBox="0 0 ${Wd} 230" role="img" aria-label="ผลผลิต${state.frame === 'quarter' ? 'รายไตรมาส' : 'รายเดือน'}เทียบสองฤดู">${s}</svg><p>${MONTH.note}</p>`;
}

/* ======================= แผนที่อำเภอ ======================= */
function drawMap() {
  const svg = $('mapSvg'); if (!META) return;
  const xs = META.province.map((p) => p[0]), ys = META.province.map((p) => -p[1]), pad = 0.6;
  const x0 = Math.min(...xs) - pad, y0 = Math.min(...ys) - pad - 1.8, w = Math.max(...xs) - x0 + pad, h = Math.max(...ys) - y0 + pad;
  const rows = META.districts.map((d) => ({ d, P: pairOf(state.season, d.code) })), mx = Math.max(1, ...rows.filter((r) => !r.P.err).map((r) => Math.abs(r.P.e.change)));
  let s = '';
  rows.forEach(({ d, P }) => {
    let fill = '#e5e7eb', title = `${d.name}: ${P.err || ''}`;
    if (!P.err) {
      const main = P.keys.slice().sort((a, b) => Math.abs(P.e[b.k]) - Math.abs(P.e[a.k]))[0];
      fill = main.col; title = `${d.name}: ${sg(P.e.change)} ตัน · ส่วนใหญ่เพราะ${phrase(main, P.e[main.k])}`;
      d._op = 0.28 + 0.62 * Math.abs(P.e.change) / mx;
    }
    s += `<path d="M${d.ring.map(([x, y]) => `${x},${-y}`).join('L')}Z" fill="${fill}" fill-opacity="${P.err ? 1 : d._op}" class="${state.code === d.code ? 'on' : ''}" data-c="${d.code}" tabindex="0" role="button" aria-label="${title}"><title>${title}</title></path>`;
  });
  rows.forEach(({ d, P }) => {
    const [lx, ly] = d.label, nm = `<text x="${lx}" y="${-ly + 0.8}" text-anchor="middle" font-size="0.78" font-weight="600" fill="#0f172a" paint-order="stroke" stroke="#fff" stroke-width="0.14">${d.name}</text>`;
    if (P.err) { s += nm; return; }
    const v = P.e.change, bh = Math.max(0.1, Math.abs(v) / mx * 2.8);
    s += `<rect class="bar" x="${lx - 0.26}" y="${v >= 0 ? -ly - bh : -ly}" width="0.52" height="${bh}" rx="0.08" fill="${v >= 0 ? '#16a34a' : '#dc2626'}" stroke="#fff" stroke-width="0.04"/>`
      + nm + `<text x="${lx}" y="${-ly + 1.55}" text-anchor="middle" font-size="0.66" font-weight="600" paint-order="stroke" stroke="#fff" stroke-width="0.12" fill="${v >= 0 ? '#067a06' : '#b42323'}">${sg(v)}</text>`;
  });
  svg.setAttribute('viewBox', `${x0} ${y0} ${w} ${h}`); svg.innerHTML = s;
  svg.querySelectorAll('path').forEach((p) => {
    const act = () => { state.code = state.code === p.dataset.c ? null : p.dataset.c; render(); };
    p.addEventListener('click', act); p.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); act(); } });
  });
  const anyErr = rows.every((r) => r.P.err);
  $('mapNote').textContent = anyErr ? `ฤดูนี้ไม่มีสถิติรายอำเภอครบสองฤดู (รายอำเภอมีตั้งแต่ฤดู 2557/58)` : 'สีบอกสาเหตุหลัก (เข้ม = เปลี่ยนมาก) แท่งบอกผลผลิตที่เปลี่ยน (ตัน) แตะอำเภอเพื่อดูกองหัวมันของอำเภอนั้น';
}

/* ======================= แถบทุกฤดู ======================= */
function drawStrip() {
  const svg = $('stripSvg'), P = seasons.map((s) => pairOf(s, state.code)), n = P.length, Wd = Math.max(300, Math.min(1000, svg.clientWidth || 1000)), mid = 88, sc = 70;
  const mx = Math.max(1, ...P.filter((p) => !p.err).map((p) => Math.max(p.keys.reduce((a, K) => a + Math.max(0, p.e[K.k]), 0), p.keys.reduce((a, K) => a - Math.min(0, p.e[K.k]), 0))));
  const bw = (Wd - 40) / n;
  let s = `<line x1="20" x2="${Wd - 20}" y1="${mid}" y2="${mid}" stroke="#94a3b8"/>`;
  P.forEach((p, i) => {
    const x = 20 + i * bw, on = seasons[i] === state.season, lbl = state.frame === 'year' || bw < 40 ? String(CS.seasonStart(seasons[i]) + 1).slice(2) : seasons[i].slice(2);
    s += `<g class="col" data-s="${seasons[i]}" tabindex="0" role="button" aria-label="${lab(seasons[i])}${p.err ? ' ไม่มีข้อมูล' : ' ' + sg(p.e.change) + ' ตัน'}"><rect class="hit" x="${x}" y="0" width="${bw}" height="178" rx="6" fill="${on ? 'rgba(217,119,6,.14)' : 'transparent'}"/>`;
    if (!p.err) {
      let up = mid, dn = mid;
      p.keys.forEach((K) => { const v = p.e[K.k], h = Math.abs(v) / mx * sc; if (v >= 0) { up -= h; s += `<rect x="${x + bw * 0.2}" y="${up}" width="${bw * 0.6}" height="${h}" fill="${K.col}"/>`; } else { s += `<rect x="${x + bw * 0.2}" y="${dn}" width="${bw * 0.6}" height="${h}" fill="${K.col}"/>`; dn += h; } });
      const ny = mid - p.e.change / mx * sc;
      s += `<circle cx="${x + bw / 2}" cy="${ny}" r="4" fill="#0f172a" stroke="#fff" stroke-width="1.5"><title>${lab(seasons[i])} รวม ${sg(p.e.change)} ตัน</title></circle>`;
    } else s += `<text x="${x + bw / 2}" y="${mid + 4}" text-anchor="middle" font-size="11" fill="#94a3b8">–</text>`;
    s += `<text x="${x + bw / 2}" y="172" text-anchor="middle" font-size="${bw < 30 ? 10 : n > 14 ? 11 : 12}" fill="${on ? '#065F46' : '#64748b'}" font-weight="${on ? 700 : 400}">${lbl}</text></g>`;
  });
  svg.setAttribute('viewBox', `0 0 ${Wd} 180`); svg.innerHTML = s;
  svg.querySelectorAll('.col').forEach((g) => { const a = () => go(g.dataset.s); g.addEventListener('click', a); g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); a(); } }); });
}

/* ======================= ควบคุม ======================= */
function fillSelect() {
  $('seasonSel').innerHTML = seasons.slice().reverse().map((s) => `<option value="${s}">${lab(s)} เทียบ${lab(pairOf(s).a)}</option>`).join('');
  $('seasonSel').value = state.season;
}
function go(s) { if (seasons.includes(s)) { state.season = s; render(); } }
function render() {
  const P = pairOf(state.season, state.code);
  $('seasonSel').value = state.season;
  const i = seasons.indexOf(state.season); $('prev').disabled = i <= 0; $('next').disabled = i >= seasons.length - 1;
  renderAnswer(P); update3d(P); draw2d(P); drawMonthly(P); drawMap(); drawStrip();
}
function setFrame(f) {
  state.frame = f;
  document.querySelectorAll('#frame button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.f === f)));
  fillSelect(); render();
}

async function main() {
  $('src').innerHTML = `ที่มา: ผลผลิต/พื้นที่ทั้งจังหวัด ${OFF.province_source} · รายอำเภอ ${ST.source} และ ${OFF.districts_source} (ฤดู 2567/68)`
    + (OFF.month ? ` · ร้อยละผลผลิตรายเดือน ${OFF.month.source}` : '') + ` · แยกสาเหตุด้วยวิธี LMDI (สามส่วนรวมเท่าผลต่างพอดี) · ปี พ.ศ. = ปีสถิติทางการ (ปี Y คือฤดู Y−1/Y) · หัวมันปั้นด้วย Blender · หน้านี้แสดงเฉพาะสถิติที่เกิดขึ้นแล้ว ไม่มีค่าคาดการณ์`;
  $('keys').innerHTML = KEYS.concat(KEYS2[0]).map((K) => `<span><i style="background:${K.col}"></i>${K.name}</span>`).join('') + '<span><i style="background:#e5e7eb"></i>ไม่มีข้อมูลรายอำเภอ</span>';
  document.querySelectorAll('#frame button').forEach((b) => b.addEventListener('click', () => setFrame(b.dataset.f)));
  $('seasonSel').addEventListener('change', (e) => go(e.target.value));
  $('prev').addEventListener('click', () => go(seasons[seasons.indexOf(state.season) - 1]));
  $('next').addEventListener('click', () => go(seasons[seasons.indexOf(state.season) + 1]));
  $('scopeAll').addEventListener('click', () => { state.code = null; render(); });
  $('btnPrint').addEventListener('click', () => print());
  const q = new URLSearchParams(location.search);
  if (q.get('s') && seasons.includes(q.get('s'))) state.season = q.get('s');
  try { META = await (await fetch('assets/3d/island_meta.json')).json(); } catch (e) { META = null; }
  if (q.get('d') && META && META.districts.some((d) => d.code === q.get('d'))) state.code = q.get('d');
  fillSelect();
  const flat = !webglOk() || reduced || q.has('2d');
  if (flat) $('three').parentElement.classList.add('flat');
  else { try { await init3d(); } catch (e) { console.warn('3 มิติไม่พร้อม ใช้ภาพ 2 มิติแทน', e); $('three').parentElement.classList.add('flat'); } }
  render();
  window.KPPWhy = { state, seasons, pairOf, plan, go, setFrame, get roots() { return R3 ? R3.roots : []; } };
}
main();
