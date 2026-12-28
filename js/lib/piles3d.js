/* กองหัวมัน 3 มิติ ใช้ร่วมระหว่าง why.html และ present.html
 * หัวมันปั้นด้วย Blender (tools/3d/build_roots.py → assets/3d/cassava_root.glb) วางซ้ำแบบ instancing
 * จำนวนหัว = |ตันที่เปลี่ยน| ÷ ตันต่อหัว (plan ใน why_core.js) · ยุ้งไม้ = ผลผลิตฤดูก่อน/ฤดูนี้ (ตัดฐาน) · เขียว = เพิ่ม แดง = ลด
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { plan, PER_LAYER, fmt, sg } from './why_core.js';

const CAP = 420, COLW = 1.45, GAP = 2.25;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
export function webglOk() { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; } }
function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function slatTex() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128; const x = c.getContext('2d');
  x.fillStyle = '#c99a62'; x.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#b98a54' : '#d4a86f'; x.fillRect(0, i * 16, 128, 13); x.fillStyle = 'rgba(80,50,20,.35)'; x.fillRect(0, i * 16 + 13, 128, 3); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

/**
 * host: กล่องที่ใส่ canvas · tagsHost: กล่องป้าย (absolute ทับ host หรือพ่อของ host)
 * opts.touch: false = จอสัมผัส ปิดการลากกล้อง ให้ปัดเลื่อนหน้าได้
 * คืน { update(P, lab) → ข้อความหมายเหตุ, roots, pause(on) }
 */
export async function createPiles(host, tagsHost, opts = {}) {
  const small = opts.small;
  const renderer = new THREE.WebGLRenderer({ antialias: !small, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, small ? 1.5 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  host.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 200);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.enablePan = false; controls.enableZoom = false;   // ล้อเมาส์ใช้เลื่อนหน้า ไม่ซูม
  controls.minPolarAngle = 0.5; controls.maxPolarAngle = 1.42; controls.minAzimuthAngle = -1.0; controls.maxAzimuthAngle = 1.0;
  if (opts.touch === false) { controls.enabled = false; renderer.domElement.style.touchAction = 'pan-y'; }   // จอสัมผัส: กล้องส่ายเอง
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
  const tex = slatTex(), crate = () => { const m = new THREE.Mesh(new THREE.BoxGeometry(COLW, 1, 1.7), new THREE.MeshStandardMaterial({ map: tex.clone(), roughness: 0.85 })); m.material.map.needsUpdate = true; m.castShadow = true; m.receiveShadow = true; scene.add(m); return m; };
  const crates = [crate(), crate()];
  // กล่องแก้วบอกช่วงที่เปลี่ยน (เขียว = เพิ่ม แดง = ลด)
  const glass = [0, 1, 2].map(() => { const m = new THREE.Mesh(new THREE.BoxGeometry(COLW + 0.12, 1, 1.82), new THREE.MeshStandardMaterial({ color: 0x22c55e, transparent: true, opacity: 0.16, roughness: 0.2, depthWrite: false })); m.renderOrder = 2; scene.add(m); return m; });
  const links = new THREE.Group(); scene.add(links);
  // ชั้นวางไม้ใต้กองหัวมัน (แผ่นรอง + เสา 4 ต้น) ให้กองที่ลอยอยู่ตามระดับน้ำตกมีที่วาง
  const wood = new THREE.MeshStandardMaterial({ color: 0x8b6a45, roughness: 0.9 });
  const shelves = [0, 1, 2].map(() => {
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
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.frustumCulled = false; scene.add(im); im.setColorAt(0, new THREE.Color(1, 1, 1)); return im;
  });
  const R = { roots: [], clock: new THREE.Clock(), fitW: 10, fitH: 5, dist: 15, user: false, tagFn: null, paused: false };
  controls.addEventListener('start', () => { R.user = true; });

  function camPos(a) { const e = 0.3, d = R.dist, T = controls.target; camera.position.set(T.x + Math.sin(a) * Math.cos(e) * d, T.y + Math.sin(e) * d, T.z + Math.cos(a) * Math.cos(e) * d); }
  /* วางกล้องให้เห็นทั้งน้ำตกพอดีกรอบ ทั้งจอกว้างและจอแคบ */
  function fitCam() {
    const t = Math.tan(camera.fov * Math.PI / 360), w = R.fitW + 2.2, h = R.fitH + 1.6;
    R.dist = Math.min(34, Math.max(h / 2 / t, w / 2 / t / camera.aspect) * 1.1);
    controls.maxDistance = R.dist * 1.6; controls.minDistance = Math.min(8, R.dist * 0.5);
    controls.target.set(0, R.fitH * 0.45, 0);
    if (!R.user) camPos(0);
  }
  function size() {
    const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); fitCam();
  }
  new ResizeObserver(size).observe(host); size();

  function tags(P, W, X, y, lab) {
    tagsHost.innerHTML = ''; R.tagFn = null; if (!P) return;
    const items = [[0, W.L[0], lab(P.a), fmt(W.L[0]) + ' ตัน', '']].concat(W.v.map((v, k) => [k + 1, Math.max(W.L[k], W.L[k + 1]), P.keys[k].short, sg(v) + ' ตัน', v < 0 ? 'down' : 'up']), [[W.n + 1, W.L[W.n], lab(P.b), fmt(W.L[W.n]) + ' ตัน', '']]);
    const els = items.map(([i, t, n, val, c]) => { const el = document.createElement('div'); el.className = 'tag'; el.innerHTML = `${n}<b class="${c}">${val}</b>`; tagsHost.appendChild(el); return { el, p: new THREE.Vector3(X(i), y(t) + 0.25, 0) }; });
    const v = new THREE.Vector3(), same = tagsHost.parentElement === host.parentElement || tagsHost.parentElement === host;
    R.tagFn = () => {
      const w = host.clientWidth, h = host.clientHeight, ox = same && tagsHost.parentElement !== host ? host.offsetLeft : 0, oy = same && tagsHost.parentElement !== host ? host.offsetTop : 0;   // ป้ายวางเทียบกรอบ 3 มิติ
      els.forEach(({ el, p }) => { v.copy(p).project(camera); el.style.left = ox + ((v.x + 1) / 2) * w + 'px'; el.style.top = oy + ((1 - v.y) / 2) * h + 'px'; el.classList.toggle('hide', v.z > 1); });
    };
  }

  function update(P, lab) {
    while (links.children.length) links.remove(links.children[0]);
    glass.forEach((g) => { g.visible = false; }); shelves.forEach((g) => { g.visible = false; });
    if (P.err) { inst.forEach((im) => { im.count = 0; }); crates.forEach((c) => { c.visible = false; }); R.roots = []; tags(null); return '— ' + P.err; }
    const W = plan(P), y = (t) => (t - W.A) * W.s, X = (i) => (i - (W.n + 1) / 2) * GAP;
    R.fitW = (W.n + 1) * GAP + COLW; R.fitH = Math.max(...W.L.map(y)) + 0.6; fitCam();
    [[0, W.L[0]], [W.n + 1, W.L[W.n]]].forEach(([i, t], k) => {
      const c = crates[k], h = Math.max(0.05, y(t)); c.visible = true; c.scale.y = h; c.position.set(X(i), h / 2, 0);
      c.material.map.repeat.set(1, Math.max(1, h / 0.9)); c.material.map.needsUpdate = true;
    });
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
      const lv = y(W.L[k + 1]), m = new THREE.LineDashedMaterial({ color: 0x475569, dashSize: 0.12, gapSize: 0.08 });
      const ln = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(X(k) - COLW / 2, lv, 0.9), new THREE.Vector3(X(k + 2) + COLW / 2, lv, 0.9)]), m);
      ln.computeLineDistances(); links.add(ln);
    });
    const t0 = R.clock.getElapsedTime();
    R.roots = roots.map((r) => Object.assign(r, { t0: t0 + (reduced ? 0 : r.d) }));
    inst.forEach((im) => { im.count = roots.length; roots.forEach((r, i) => im.setColorAt(i, r.neg ? new THREE.Color(1.0, 0.62, 0.58) : new THREE.Color(1, 1, 1))); if (im.instanceColor) im.instanceColor.needsUpdate = true; });
    tags(P, W, X, y, lab);
    return `1 หัว = ${fmt(W.T)} ตัน · ${fmt(roots.length)} หัว · ยุ้งเริ่มนับที่ ${fmt(W.A)} ตัน (ตัดฐานให้เห็นส่วนที่เปลี่ยน)`;
  }

  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1);
  (function loop() {
    requestAnimationFrame(loop);
    if (document.hidden || R.paused || !host.clientWidth) return;
    const t = R.clock.getElapsedTime();
    if (!R.user && !reduced) camPos(Math.sin(t * 0.15) * 0.3);
    controls.update();
    R.roots.forEach((r, i) => {
      const k = Math.min(1, Math.max(0, (t - r.t0) / 0.7)), e = 1 - Math.pow(1 - k, 3);
      _p.set(r.x, r.y + (1 - e) * 4, r.z); _e.set(r.rx * (1 - e), r.ry, 0.25 * Math.sin(r.rx)); _q.setFromEuler(_e);
      _m.compose(_p, _q, _s); inst.forEach((im) => im.setMatrixAt(i, _m));
    });
    inst.forEach((im) => { im.instanceMatrix.needsUpdate = true; });
    if (R.tagFn) R.tagFn();
    renderer.render(scene, camera);
  })();

  return { update, get roots() { return R.roots; }, pause(on) { R.paused = on; }, replay() { const t0 = R.clock.getElapsedTime(); R.roots.forEach((r) => { r.t0 = t0 + (reduced ? 0 : r.d); }); } };
}
