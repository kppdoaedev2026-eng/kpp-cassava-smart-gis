/* หน้า "ปีหน้า" (v5 ระยะ 5, เจ้าหน้าที่) — จะเพิ่มหรือลด เท่าไร มั่นใจแค่ไหน
 * - ฉบับคาดการณ์ได้จากหลังบ้านผ่าน auth_ เท่านั้น (js/lib/forecast_api.js) ไม่มีตัวเลขคาดการณ์ในไฟล์นี้หรือไฟล์ใดที่ git ติดตาม
 * - ไม่สร้างสูตรใหม่: ค่ากลาง/ช่วง 80% มาจากฉบับ (ชั้นหลักฐาน CPIS) · แยกสาเหตุด้วย CASSAVA.explain · ฉากทัศน์ไกลกว่านั้น
 *   ใช้ CASSAVA.spread (การเปลี่ยนแปลงจริงในอดีต) · กองหัวมัน/น้ำตกใช้โมดูลร่วมกับหน้าเพราะอะไร
 */
import { KEYS, MONTH, MONTHS, QUARTERS, SOURCES, prov, answer, waterfallSvg, fmt, sg, pc, labSeason, labYear, vw } from './lib/why_core.js';
import { createPiles, webglOk } from './lib/piles3d.js';
import { session, login, logout, loadForecast, addForecast, DEV } from './lib/forecast_api.js';

const CS = window.CASSAVA, $ = (id) => document.getElementById(id);
const MOBILE = matchMedia('(max-width: 899px)').matches, reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const can3d = webglOk() && !reduced && !/[?&]2d\b/.test(location.search);
const ok = prov.filter((r) => !r.missing);
const st = { V: null, P: null, frame: 'season', piles: null };
const lab = () => (st.frame === 'year' ? labYear : labSeason);
const start = (s) => CS.seasonStart(s), seasonAfter = (s, k) => CS.officialSeason(start(s) + 1 + k);   // ฤดูที่อยู่ถัดจาก s ไป k ฤดู (สถิติทางการปี Y = ฤดู Y−1/Y, ป้ายจาก engine)
const mn = (v) => fmt(v / 1e6, 2) + ' ล้าน';

/* ---------- เข้าสู่ระบบ ---------- */
function gate(msg, s) {   // s = เข้าสู่ระบบแล้วแต่โหลดฉบับไม่ได้ (เช่นยังไม่มีฉบับ) — แอดมินต้องเพิ่มฉบับแรกได้
  $('gate').hidden = false; $('app').hidden = true; $('gateMsg').textContent = msg || '';
  $('loginForm').hidden = !!s;
  ['who', 'btnOut'].forEach((id) => { $(id).hidden = !s; }); $('btnPrint').hidden = true;
  if (s) $('who').textContent = `🔓 ${s.name || 'เจ้าหน้าที่'}`;
  $('adminBox').hidden = !(s && s.role === 'admin');
}
async function boot() {
  const s = session();
  if (!s && !DEV) return gate('');
  $('gateMsg').textContent = 'กำลังโหลดฉบับคาดการณ์…';
  const r = await loadForecast('CAS');
  if (!r.ok) return r.code === 401 ? gate('หมดเวลาการเข้าสู่ระบบ กรุณาเข้าสู่ระบบใหม่') : gate(r.error || 'โหลดไม่ได้', session());
  st.V = r.version;
  $('gate').hidden = true; $('app').hidden = false;
  $('who').hidden = false; $('who').textContent = DEV && r.dev ? '🧪 โหมดพัฒนา (ไฟล์ในเครื่อง)' : `🔓 ${(s && s.name) || 'เจ้าหน้าที่'}`;
  $('btnOut').hidden = !!(DEV && r.dev); $('btnPrint').hidden = false;
  $('adminBox').hidden = !(s && s.role === 'admin');
  render();
}

/* ---------- คำตอบ ---------- */
function pairFor(V) {
  const ra = prov.find((r) => r.season === V.base.season), n = V.next;
  if (!ra || ra.missing) return { err: `ไม่มีสถิติทางการของฤดู ${V.base.season}` };
  const rb = { season: n.season, planted: n.planted, harvested: n.harvested, prod: n.prod };
  try { return { a: ra.season, b: n.season, ra, rb, keys: KEYS, e: CS.explain(ra, rb) }; } catch (e) { return { err: e.message }; }
}
function renderAnswer() {
  const V = st.V, n = V.next, P = st.P, L = lab(), base = P.ra.prod, d = n.prod - base, up = d >= 0;
  $('kick').innerHTML = `${V.edition || 'ฉบับ ' + V.id} · <b>ค่าคาดการณ์ ยังไม่ใช่สถิติทางการ</b>`;
  $('headline').innerHTML = `${L(n.season)} ผลผลิตน่าจะ<span class="${up ? 'up' : 'down'}">${up ? 'เพิ่มขึ้น' : 'ลดลง'}ราว ${fmt(Math.abs(d))} ตัน</span> (${sg(pc(base, n.prod), 1)}%) จาก${L(P.a)}`;
  let sure;
  if (n.hi < base) sure = `<b>ค่อนข้างมั่นใจว่าลดลง</b> แม้ปลายบนของช่วง 80% (${mn(n.hi)} ตัน) ก็ยังต่ำกว่า${L(P.a)} (${mn(base)} ตัน)`;
  else if (n.lo > base) sure = `<b>ค่อนข้างมั่นใจว่าเพิ่มขึ้น</b> แม้ปลายล่างของช่วง 80% (${mn(n.lo)} ตัน) ก็ยังสูงกว่า${L(P.a)} (${mn(base)} ตัน)`;
  else sure = `<b>ยังบอกไม่ได้ชัดว่าเพิ่มหรือลด</b> ช่วง 80% (${mn(n.lo)}–${mn(n.hi)} ตัน) คร่อมผลผลิต${L(P.a)} (${mn(base)} ตัน)`;
  $('sure').innerHTML = `${sure} · ค่ากลาง ${fmt(n.prod)} ตัน ช่วง 80% ${fmt(n.lo)}–${fmt(n.hi)} ตัน (8 ใน 10 ครั้ง ค่าจริงควรอยู่ในช่วงนี้ ตามความคลาดของวิธีเดียวกันในอดีต)`;
  $('lead').innerHTML = 'ถ้าเป็นตามค่ากลาง ' + answer(P, '', L).lead;
}

/* ---------- ช่วงคาดการณ์ (ปีการผลิต/ปี พ.ศ.) ---------- */
function scenarios() {
  const V = st.V, from = V.ahead.length ? V.ahead[V.ahead.length - 1] : V.next, v = ok.map((r) => r.prod);
  return [1, 2].map((h) => { const s = CS.spread(v, h); return { h, season: seasonAfter(from.season, h), from, sp: s, low: s.enough ? from.prod * s.low : null, mid: s.enough ? from.prod * s.mid : null, high: s.enough ? from.prod * s.high : null }; });
}
function fanSvg() {
  const V = st.V, L = lab(), hist = ok.slice(innerWidth < 600 ? -5 : -10), fc = [V.next].concat(V.ahead), sc = scenarios().filter((s) => s.sp.enough);
  const cols = hist.map((r) => r.season).concat(fc.map((f) => f.season), sc.map((s) => s.season));
  const Wd = vw($('fan').parentElement), H = 330, l = 64, r = Wd - 70, x = (i) => l + (r - l) * i / (cols.length - 1);
  const vals = hist.map((h) => h.prod).concat(fc.flatMap((f) => [f.lo, f.hi]), sc.flatMap((s) => [s.low, s.high]));
  const lo = Math.min(...vals) * 0.95, hi = Math.max(...vals) * 1.03, y = (v) => 24 + (1 - (v - lo) / (hi - lo)) * 250;
  const base = st.P.ra.prod, ix = (s) => cols.indexOf(s);
  let s = `<rect x="${x(hist.length - 0.5)}" y="14" width="${r - x(hist.length - 0.5) + 30}" height="270" fill="#fef3c7" opacity=".45" rx="10"/>`
    + `<text x="${x(hist.length - 0.5) + 8}" y="30" font-size="12" fill="#92400e" font-weight="600">ค่าคาดการณ์ →</text>`
    + `<line x1="${l}" x2="${r}" y1="${y(base)}" y2="${y(base)}" stroke="#94a3b8" stroke-dasharray="5 4"/><text x="${l + 2}" y="${y(base) - 6}" font-size="11.5" fill="#64748b" paint-order="stroke" stroke="#fff" stroke-width="3">ระดับ${L(st.P.a)}</text>`;
  s += `<polyline points="${hist.map((h, i) => `${x(i)},${y(h.prod)}`).join(' ')}" fill="none" stroke="#065F46" stroke-width="3" stroke-linejoin="round"/>`;
  hist.forEach((h, i) => { s += `<circle cx="${x(i)}" cy="${y(h.prod)}" r="3.5" fill="#065F46"><title>${L(h.season)} ${fmt(h.prod)} ตัน (สถิติทางการ)</title></circle>`; });
  // ฉากทัศน์ (พัดสามเส้น)
  if (sc.length) {
    const f0 = sc[0].from, p0 = [x(ix(f0.season)), y(f0.prod)];
    const poly = [p0].concat(sc.map((q) => [x(ix(q.season)), y(q.high)]), sc.slice().reverse().map((q) => [x(ix(q.season)), y(q.low)]));
    s += `<polygon class="fanp" points="${poly.map((p) => p.join(',')).join(' ')}" fill="#c4b5fd" opacity=".35"/>`;
    [['high', 'ฟื้น', '#047857'], ['mid', 'ทรงตัว', '#6d28d9'], ['low', 'ลดต่อ', '#b42323']].forEach(([k, name, col]) => {
      s += `<polyline points="${[p0].concat(sc.map((q) => [x(ix(q.season)), y(q[k])])).map((p) => p.join(',')).join(' ')}" fill="none" stroke="${col}" stroke-width="2" stroke-dasharray="6 5"/>`;
      const q = sc[sc.length - 1]; s += `<text x="${x(ix(q.season)) + 8}" y="${y(q[k]) + 4}" font-size="12" font-weight="600" fill="${col}">${name}</text>`;
    });
  }
  // แถบช่วง 80% ของแต่ละฤดูที่คาด
  fc.forEach((f, k) => {
    const cx = x(ix(f.season)), w = 26;
    s += `<g class="band" style="--d:${300 + k * 250}ms"><rect x="${cx - w / 2}" y="${y(f.hi)}" width="${w}" height="${y(f.lo) - y(f.hi)}" rx="8" fill="${k ? '#fdba74' : '#f59e0b'}" opacity="${k ? 0.45 : 0.6}"><title>${L(f.season)} ช่วง 80% ${fmt(f.lo)}–${fmt(f.hi)} ตัน</title></rect>`
      + `<line x1="${cx - w / 2 - 4}" x2="${cx + w / 2 + 4}" y1="${y(f.prod)}" y2="${y(f.prod)}" stroke="#7c2d12" stroke-width="3"/>`
      + `<text x="${cx}" y="${y(f.hi) - 8}" text-anchor="middle" font-size="12" font-weight="600" fill="#7c2d12">${mn(f.prod)}</text></g>`;
  });
  const last = hist[hist.length - 1];
  s += `<line x1="${x(hist.length - 1)}" x2="${x(ix(V.next.season))}" y1="${y(last.prod)}" y2="${y(V.next.prod)}" stroke="#7c2d12" stroke-width="2" stroke-dasharray="3 4"/>`;
  cols.forEach((c, i) => { if (cols.length <= 12 || i % 2 === 0 || i >= hist.length - 1) s += `<text x="${x(i)}" y="${H - 14}" text-anchor="middle" font-size="11" fill="${i >= hist.length ? '#92400e' : '#64748b'}">${st.frame === 'year' ? labYear(c).replace('ปี ', '') : c.slice(2)}</text>`; });
  s += `<text x="${l - 4}" y="14" font-size="11.5" fill="#065F46" font-weight="600">ผลผลิต (ตัน)</text>`;
  return { viewBox: `0 0 ${Wd} ${H}`, inner: s };
}

/* ---------- รายเดือน/ไตรมาส ของฤดูที่คาด ---------- */
function shareAvg() {
  const S = Object.values(MONTH.seasons); if (!S.length) return null;
  return MONTHS.map((_, m) => S.reduce((a, v) => a + v[m], 0) / S.length);   // ร้อยละเฉลี่ยของ สศก. (แหล่งเดียว หลายฤดู)
}
function monthSvg(quarter) {
  const sh = shareAvg(); if (!sh) return null;
  const n = st.V.next, base = st.P.ra.prod, L = lab();
  let names = MONTHS, k = sh;
  if (quarter) { names = QUARTERS; k = [0, 1, 2, 3].map((q) => sh.slice(q * 3, q * 3 + 3).reduce((a, v) => a + v, 0)); }
  const Wd = vw($('fan').parentElement), H = 300, l = 40, r = Wd - 20, step = (r - l) / names.length, bw = step * 0.32;
  const mx = Math.max(...k) * n.hi / 100 * 1.12, y = (v) => 250 - v / mx * 220;
  let s = `<line x1="${l}" x2="${r}" y1="250" y2="250" stroke="#94a3b8"/>`;
  names.forEach((nm, i) => {
    const cx = l + step * (i + 0.5), b = base * k[i] / 100, m = n.prod * k[i] / 100, a = n.lo * k[i] / 100, z = n.hi * k[i] / 100;
    s += `<rect x="${cx - bw - 2}" y="${y(b)}" width="${bw}" height="${250 - y(b)}" rx="3" fill="#cbd5e1"><title>${L(st.P.a)} ${nm} ${fmt(b)} ตัน</title></rect>`
      + `<rect class="mb" style="--d:${i * 40}ms" x="${cx + 2}" y="${y(m)}" width="${bw}" height="${250 - y(m)}" rx="3" fill="#f59e0b"><title>${L(n.season)} ${nm} ค่ากลาง ${fmt(m)} ตัน (${fmt(a)}–${fmt(z)})</title></rect>`
      + `<line x1="${cx + 2 + bw / 2}" x2="${cx + 2 + bw / 2}" y1="${y(z)}" y2="${y(a)}" stroke="#7c2d12" stroke-width="1.6"/>`
      + `<text x="${cx}" y="268" text-anchor="middle" font-size="${quarter ? 12.5 : 11.5}" fill="#475569">${nm}</text>`;
    if (k[i] >= 5) s += `<text x="${cx + 2 + bw / 2}" y="${y(z) - 6}" text-anchor="middle" font-size="11" fill="#7c2d12">${fmt(m / 1000)}k</text>`;
  });
  return { viewBox: `0 0 ${Wd} ${H}`, inner: s };
}
function renderRange() {
  const svg = $('fan'), f = st.frame, n = st.V.next;
  const r = f === 'month' || f === 'quarter' ? monthSvg(f === 'quarter') : fanSvg();
  if (!r) { svg.innerHTML = ''; $('fanNote').textContent = 'ไม่มีร้อยละรายเดือนของ สศก.'; return; }
  svg.setAttribute('viewBox', r.viewBox); svg.innerHTML = r.inner;
  const ms = Object.keys(MONTH.seasons);
  $('fanNote').innerHTML = f === 'month' || f === 'quarter'
    ? `แท่งส้ม = ${lab()(n.season)} (ค่ากลาง ขีด = ช่วง 80%) · แท่งเทา = ${lab()(st.P.a)} · แบ่งตามร้อยละรายเดือนเฉลี่ยของ สศก. ฤดู ${ms.join(', ')} (ร้อยละของฤดูที่คาดยังไม่มี จึงใช้ค่าเฉลี่ย)`
    : `เส้นเขียว = สถิติทางการ · แถบส้ม = ช่วง 80% ขีด = ค่ากลาง · พัดสีม่วง = ฉากทัศน์ (ขอบจากการเปลี่ยนแปลงจริงในอดีต ไม่ใช่ตัวเลขคาดการณ์) · ปี พ.ศ. = ป้ายสถิติทางการ (ปี Y = ฤดู Y−1/Y)`;
}

/* ---------- แยกสาเหตุ (กองหัวมัน 3 มิติ / น้ำตก 2 มิติ) ---------- */
const labF = (s) => (s === st.V.next.season ? lab()(s) + ' (คาด)' : lab()(s));
async function renderSplit() {
  const svg = $('wf2d'), r = waterfallSvg(st.P, labF, vw(svg.parentElement)); svg.setAttribute('viewBox', r.viewBox); svg.innerHTML = r.inner;
  if (!can3d) { $('three').parentElement.classList.add('flat'); $('rootNote').textContent = 'สามส่วนรวมกันเท่าผลต่างพอดี'; return; }
  if (!st.piles) { try { st.piles = await createPiles($('three'), $('tags'), { small: MOBILE, touch: !MOBILE }); } catch (e) { console.warn('3 มิติไม่พร้อม ใช้ภาพ 2 มิติแทน', e); $('three').parentElement.classList.add('flat'); return; } }
  $('rootNote').textContent = st.piles.update(st.P, labF) + ' · ยุ้งขวาคือค่ากลางของค่าคาดการณ์';
}

/* ---------- หลักฐาน ---------- */
const DIR = { down: ['↘', 'ชี้ว่าลด', 'down'], up: ['↗', 'ชี้ว่าเพิ่ม', 'up'], flat: ['→', 'ชี้ว่าทรงตัว', 'flat'], info: ['ℹ', 'ข้อมูลประกอบ', 'info'] };
function card(cls, icon, title, sub, body, open) { return `<details class="ev ${cls}"${open ? ' open' : ''}><summary><span class="ic">${icon}</span><span class="tt"><b>${title}</b><small>${sub}</small></span></summary><div class="bd">${body}</div></details>`; }
function renderEvidence() {
  const V = st.V, n = V.next, L = lab(), out = [];
  out.push(card('use', '🧮', `ค่ากลาง${L(n.season)} มาจาก ${n.parts.length} หลักฐาน`, n.how,
    `<ul>${n.parts.map((p) => `<li>${p.name}: <b>${fmt(p.prod)}</b> ตัน</li>`).join('')}</ul><p>${V.method}</p><p class="mute">${V.rule}</p>`, true));
  V.tests.forEach((t) => {
    const tag = t.pass ? ['ผ่านเกณฑ์ ใช้ในสูตร', 'pass'] : !t.enough ? ['ข้อมูลยังไม่พอ (ต้อง 6 ฤดู)', 'wait'] : ['ไม่ผ่าน แสดงประกอบเท่านั้น', 'fail'];
    out.push(card('test ' + tag[1], t.pass ? '✅' : t.enough ? '✖' : '⏳', t.name, `${t.use} · <em class="badge ${tag[1]}">${tag[0]}</em>`,
      `<p>ทดสอบย้อนหลัง ${t.n} ฤดู คลาดเฉลี่ย <b>${fmt(t.err, 1)}%</b> เทียบกับใช้ค่าปีก่อน ${fmt(t.base, 1)}%</p><div class="bar2"><i style="width:${Math.min(100, t.err / Math.max(t.err, t.base) * 100)}%"></i><span>วิธีนี้</span></div><div class="bar2 b"><i style="width:${Math.min(100, t.base / Math.max(t.err, t.base) * 100)}%"></i><span>ใช้ค่าปีก่อน</span></div>`));
  });
  V.evidence.forEach((e) => {
    const D = DIR[e.dir] || DIR.info, ch = e.base ? (e.share ? `คิดเป็น ${fmt(e.val / e.base * 100, 1)}% ของ${e.baseName}` : `เทียบ${e.baseName} ${fmt(e.base)} ${e.unit} (${sg(pc(e.base, e.val), 1)}%)`) : '';
    out.push(card('item ' + D[2], D[0], `${e.what}: ${fmt(e.val, e.val < 100 ? 2 : 0)} ${e.unit}`, `${e.on} · <em class="badge ${D[2]}">${D[1]}</em>`, `${ch ? `<p>${ch}</p>` : ''}<p>${e.note}</p><p class="mute">ที่มา: ${e.src}</p>`));
  });
  V.ahead.forEach((a) => out.push(card('ahead', '🔭', `${L(a.season)}: ${mn(a.prod)} ตัน (${a.dir})`, `ช่วง 80% ${fmt(a.lo)}–${fmt(a.hi)} ตัน`,
    `<p>${a.how}</p><ul>${a.parts.map((p) => `<li>${p.name}: ${fmt(p.prod)} ตัน</li>`).join('')}</ul>`)));
  out.push(card('lim', '⚠️', 'ข้อจำกัดที่ต้องบอกผู้บริหาร', `${V.limits.length} ข้อ`, `<ul>${V.limits.map((x) => `<li>${x}</li>`).join('')}</ul>`));
  $('evid').innerHTML = out.join('');
}

/* ---------- ฉากทัศน์ ---------- */
function renderScen() {
  const sc = scenarios(), L = lab();
  if (!sc[0].sp.enough) { $('scen').innerHTML = '<p class="note">ข้อมูลย้อนหลังยังไม่พอสร้างฉากทัศน์ (ต้องมีการเปลี่ยนแปลงจริงอย่างน้อย 6 ครั้ง)</p>'; return; }
  const from = sc[0].from;
  $('scen').innerHTML = `<table class="sc"><thead><tr><th>ฤดู</th><th class="r1">ลดต่อ</th><th class="r2">ทรงตัว</th><th class="r3">ฟื้น</th></tr></thead><tbody>${sc.filter((q) => q.sp.enough).map((q) => `<tr><td>${L(q.season)}</td><td>${mn(q.low)}</td><td>${mn(q.mid)}</td><td>${mn(q.high)}</td></tr>`).join('')}</tbody></table>`
    + `<p class="note">นับต่อจากค่ากลาง${L(from.season)} (${mn(from.prod)} ตัน) ด้วยขอบที่ผลผลิตจังหวัดเคยเปลี่ยนจริงใน ${sc[0].sp.n} ครั้งที่ผ่านมา (เปอร์เซ็นไทล์ 10 / 50 / 90 ของการเปลี่ยนแปลง ${ok[0].season}–${ok[ok.length - 1].season}) ใช้คุยว่าถ้าเป็นแบบนั้นต้องเตรียมอะไร ไม่ใช่ตัวเลขคาดการณ์ · สมมติฐานพันธุ์ โรค ราคา ปรับเองได้ในหน้าห้องทดลอง (กำลังทำ)</p>`;
}

function renderSrc() {
  const V = st.V;
  $('src').innerHTML = `<p><b>ฉบับ</b> ${V.id} · สร้าง ${V.built} · ฐานทางการ ${V.base.season} ${fmt(V.base.prod)} ตัน${Math.abs(V.base.prod - st.P.ra.prod) > 1 ? ` <span class="down">(สถิติทางการปัจจุบัน ${fmt(st.P.ra.prod)} ตัน ต่างจากฐานของฉบับ ควรสร้างฉบับใหม่)</span>` : ''}</p>`
    + `<p class="mute">สถิติที่เกิดขึ้นแล้ว: ${SOURCES} · ค่าคาดการณ์เก็บในชีตส่วนตัว อ่านได้เมื่อเข้าสู่ระบบ ทุกการเปิดบันทึกใน audit · ทุกฉบับเก็บถาวรเพื่อให้คะแนนเมื่อ สศก. ออกยอดจริง</p>`;
}

function render() {
  st.P = pairFor(st.V);
  if (st.P.err) { $('headline').textContent = 'ฉบับนี้ใช้ไม่ได้: ' + st.P.err; return; }
  renderAnswer(); renderRange(); renderEvidence(); renderScen(); renderSrc(); renderSplit();
}

/* ---------- เหตุการณ์ ---------- */
$('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault(); $('btnIn').disabled = true; $('gateMsg').textContent = 'กำลังเข้าสู่ระบบ…';
  const r = await login($('code').value.trim(), $('pin').value); $('pin').value = ''; $('btnIn').disabled = false;
  if (!r.ok) { $('gateMsg').textContent = r.error || 'เข้าสู่ระบบไม่ได้'; return; }
  boot();
});
$('btnOut').addEventListener('click', async () => { await logout(); st.V = null; gate('ออกจากระบบแล้ว'); });
$('btnPrint').addEventListener('click', () => print());
$('frame').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-f]'); if (!b || !st.V) return;
  st.frame = b.dataset.f; $('frame').querySelectorAll('button').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
  renderAnswer(); renderRange(); renderEvidence(); renderScen(); renderSplit();
});
$('verFile').addEventListener('change', async (e) => {
  const f = e.target.files[0]; if (!f) return; $('verMsg').textContent = 'กำลังส่ง…';
  let v; try { v = JSON.parse(await f.text()); } catch (x) { $('verMsg').textContent = 'ไฟล์ไม่ใช่ JSON'; return; }
  const r = await addForecast(v); $('verMsg').textContent = r.ok ? `บันทึกฉบับ ${r.id} แล้ว` : r.error; if (r.ok) boot();
});
let rt = 0; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { if (st.V && st.P && !st.P.err) { renderRange(); renderSplit(); } }, 200); });
addEventListener('beforeprint', () => { if (st.V) $('evid').querySelectorAll('details').forEach((d) => { d.open = true; }); });
window.KPPNext = { get state() { return st; }, render };
boot();
