/* หน้า "นำเสนอ" (v5 ระยะ 5) — เล่าเรื่องให้ผู้บริหารในหน้าเดียว เล่นทีละฉาก พิมพ์ A4 ได้
 * - ตัวเลขทุกตัวคำนวณสดจากสถิติทางการ (KPP_OFFICIAL, KPP_STATS) ผ่าน js/lib/why_core.js และ engine/season.js ไม่พิมพ์ตายตัว
 * - กองหัวมัน = js/lib/piles3d.js (ร่วมกับหน้าเพราะอะไร) · ปก = หน้าเกาะ 3 มิติแบบฝัง (island.html?embed) ใช้โค้ดเดียวกัน ไม่คัดลอก
 * - ทุกฉากมีป้าย who: 'public' | 'staff' หน้าสาธารณะเล่นเฉพาะ public ; ฉากคาดการณ์ (ปีหน้า ห้องทดลอง สมุดคะแนน) จองช่องไว้
 *   จะเปิดเฉพาะเจ้าหน้าที่ที่เข้าสู่ระบบ เมื่อหน้าเหล่านั้นทำเสร็จ หน้านี้ไม่โหลดข้อมูลคาดการณ์ใด ๆ
 * - ?s=1,3,4 เลือกฉาก · #3 เปิดที่ฉาก 3 · ← → เว้นวรรค เปลี่ยนฉาก · ปัดซ้ายขวาบนมือถือ
 */
import { KEYS, KEYS2, MONTH, SOURCES, prov, seasons, pairOf, answer, waterfallSvg, monthlySvg, hasMonth, mapSvg, mainCause, phrase, fmt, sg, pc, labSeason, vw } from './lib/why_core.js';
import { createPiles, webglOk } from './lib/piles3d.js';
import { session, loadForecast, DEV } from './lib/forecast_api.js';

const $ = (id) => document.getElementById(id);
const MOBILE = matchMedia('(max-width: 899px)').matches;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lab = labSeason, AUTO_MS = 9000;
// กว้างของ viewBox ให้ภาพเต็มกล่องพอดีสัดส่วน (ตัวอักษรใหญ่ขึ้นบนจอใหญ่) : H = ความสูง viewBox ของภาพนั้น
const fitW = (el, H) => { const w = el.clientWidth || 800, h = el.clientHeight || 400; return Math.round(Math.max(480, Math.min(1400, w / Math.max(1, h - 24) * H))); };
const latest = seasons[seasons.length - 1], P = pairOf(latest), L = prov.find((r) => r.season === latest);
const ok = prov.filter((r) => !r.missing);
let META = null, piles = null;

/* ---------- ข้อเท็จจริงที่ใช้หลายฉาก (คำนวณสด) ---------- */
const hi = ok.reduce((a, r) => (r.prod > a.prod ? r : a)), lo = ok.reduce((a, r) => (r.prod < a.prod ? r : a));
const avg = ok.reduce((a, r) => a + r.prod, 0) / ok.length;
const monthSeasons = Object.keys(MONTH.seasons).sort(), mLatest = monthSeasons[monthSeasons.length - 1];
const mPair = mLatest ? pairOf(mLatest) : { err: 'ไม่มีข้อมูลรายเดือน' };
const share = (s, from, to) => MONTH.seasons[s].slice(from, to).reduce((a, x) => a + x, 0);

/* ---------- ฉาก ---------- */
const SCENES = [
  { id: 'cover', who: 'public', title: 'ภาพรวมฤดูล่าสุด' },
  { id: 'history', who: 'public', title: `${ok.length} ฤดูที่ผ่านมา` },
  { id: 'why', who: 'public', title: 'ฤดูล่าสุดเปลี่ยนเพราะอะไร' },
  { id: 'map', who: 'public', title: 'อำเภอไหนเปลี่ยนมาก' },
  { id: 'month', who: 'public', title: 'จังหวะเก็บเกี่ยวรายเดือน' },
  { id: 'sum', who: 'public', title: 'สรุป 3 ข้อ' },
  // ช่องจองสำหรับฉากเจ้าหน้าที่ (ยังไม่เปิด ไม่มีข้อมูล ไม่ถูกเล่นบนหน้าสาธารณะ)
  { id: 'next', who: 'staff', title: 'ปีหน้า (คาดการณ์)', at: 5.5 },   // เล่นได้เมื่อเข้าสู่ระบบและโหลดฉบับคาดการณ์จากหลังบ้านได้
  { id: 'lab', who: 'staff', title: 'ห้องทดลองสมมติฐาน', ready: false },
  { id: 'score', who: 'staff', title: 'สมุดคะแนนความแม่น', ready: false },
];
let FC = null;   // ฉบับคาดการณ์ (มีเฉพาะเมื่อเข้าสู่ระบบ ผ่าน js/lib/forecast_api.js)
const ALL = SCENES.map((s, i) => ({ ...s, n: i + 1 }));
const canPlay = (s) => (s.who === 'public' ? s.ready !== false : s.id === 'next' && !!FC);   // ฉากเจ้าหน้าที่เล่นได้เฉพาะเมื่อมีข้อมูลจากการเข้าสู่ระบบ
const q = new URLSearchParams(location.search);
let PLAYABLE = [], chosen = [];
function settle() {
  PLAYABLE = ALL.filter(canPlay).sort((a, b) => (a.at || a.n) - (b.at || b.n));
  chosen = (q.get('s') || '').split(',').map(Number).filter((n) => PLAYABLE.some((s) => s.n === n));
  if (!chosen.length) chosen = PLAYABLE.map((s) => s.n);
}
settle();
const st = { i: 0, playing: false, t0: 0 };
const list = () => PLAYABLE.filter((s) => chosen.includes(s.n));

function sceneHtml(s) {
  const head = (kicker, h, lead) => `<div class="s-text"><p class="kick">${kicker}</p><h2>${h}</h2>${lead ? `<p class="lead">${lead}</p>` : ''}</div>`;
  if (s.id === 'cover') {
    const y = L.prod * 1000 / L.harvested;
    return head('มันสำปะหลังโรงงาน · จังหวัดกำแพงเพชร', `ฤดู ${latest} ผลผลิต <span class="big">${fmt(L.prod)}</span> ตัน`,
      `จากพื้นที่เก็บเกี่ยว <b>${fmt(L.harvested)}</b> ไร่ ได้เฉลี่ย <b>${fmt(y)}</b> กก./ไร่ · ${P.e.change < 0 ? 'ลดลง' : 'เพิ่มขึ้น'} <b class="${P.e.change < 0 ? 'down' : 'up'}">${fmt(Math.abs(P.e.change))} ตัน</b> (${sg(pc(P.ra.prod, P.rb.prod), 1)}%) จากฤดูก่อน`)
      + `<div class="s-vis cover" id="coverVis"><div class="cover-2d" id="cover2d"></div></div>`
      + `<p class="note">เกาะ 3 มิติ: ต้นมันบนเกาะขึ้นตามพื้นที่เก็บเกี่ยวจริงรายอำเภอ · <a href="island.html">เปิดเกาะเต็มจอ</a></p>`;
  }
  if (s.id === 'history') {
    return head(`ย้อนหลัง ${ok.length} ฤดู (${ok[0].season}–${latest})`, `สูงสุดฤดู ${hi.season} <span class="up">${fmt(hi.prod)}</span> ตัน · ต่ำสุดฤดู ${lo.season} <span class="down">${fmt(lo.prod)}</span> ตัน`,
      `ฤดูล่าสุด ${fmt(L.prod)} ตัน ${L.prod < avg ? 'ต่ำกว่า' : 'สูงกว่า'}ค่าเฉลี่ย ${ok.length} ฤดู (${fmt(avg)} ตัน) อยู่ ${fmt(Math.abs(pc(avg, L.prod)), 1)}%`)
      + `<div class="s-vis"><svg id="histSvg" role="img" aria-label="ผลผลิตและพื้นที่เก็บเกี่ยวรายฤดู"></svg></div>`
      + `<p class="note">เส้นบน = ผลผลิต (ตัน) · แท่งล่าง = พื้นที่เก็บเกี่ยว (ไร่) · แกนไม่เริ่มที่ศูนย์ เพื่อให้เห็นขึ้นลง · <a href="island.html">ย้อนดูบนเกาะ 3 มิติ</a></p>`;
  }
  if (s.id === 'why') {
    const A = answer(P, 'ทั้งจังหวัด', lab);
    return head(`เทียบ ${lab(P.a)} → ${lab(P.b)}`, A.headline, A.lead)
      + `<div class="s-vis why"><div class="pile3d" id="pile3d"></div><div class="tags" id="pileTags"></div><svg class="wf2d" id="wf2d" role="img" aria-label="แผนภูมิแยกสาเหตุ"></svg></div>`
      + `<p class="note" id="pileNote">สามส่วนรวมกันเท่าผลต่างพอดี · <a href="why.html">ดูทุกฤดูและรายอำเภอ</a></p>`;
  }
  if (s.id === 'map') {
    return head(`รายอำเภอ · ${lab(P.a)} → ${lab(P.b)}`, '<span id="mapHead"></span>', '<span id="mapLead"></span>')
      + `<div class="s-vis"><svg id="pMap" role="img" aria-label="แผนที่อำเภอ สีตามสาเหตุหลัก"></svg></div>`
      + `<p class="note">${KEYS.map((K) => `<i class="sw" style="background:${K.col}"></i>${K.name}`).join(' ')} = สาเหตุหลัก (เข้ม = เปลี่ยนมาก) · แท่งเขียว/แดง = ผลผลิตเพิ่ม/ลด (ตัน) · <a href="why.html">แตะดูรายอำเภอ</a></p>`;
  }
  if (s.id === 'month') {
    if (!mLatest || mPair.err) return head('รายเดือน', 'ไม่มีข้อมูลรายเดือน', 'สศก. ยังไม่เผยแพร่ร้อยละผลผลิตรายเดือนของจังหวัด');
    const jm = share(mLatest, 0, 3), od = share(mLatest, 9, 12);
    return head(`ร้อยละผลผลิตรายเดือนของ สศก. (มีถึงฤดู ${mLatest})`, `ผลผลิตออกมากช่วง ต.ค.–มี.ค. รวม <span class="big">${fmt(jm + od, 0)}%</span>`,
      `ฤดู ${mLatest}: ม.ค.–มี.ค. ${fmt(jm, 1)}% · ต.ค.–ธ.ค. ${fmt(od, 1)}% · เม.ย.–ก.ย. เหลือเพียง ${fmt(100 - jm - od, 1)}% เทียบ${lab(mPair.a)} (แท่งเทา)`)
      + `<div class="s-vis"><svg id="pMonth" role="img" aria-label="ผลผลิตรายเดือนเทียบสองฤดู"></svg></div>`
      + `<p class="note">ผลผลิตรายเดือน = ผลผลิตทั้งฤดู × ร้อยละรายเดือนของ สศก. · ฤดูหลัง ${mLatest} สศก. ยังไม่เผยแพร่รายเดือน จึงไม่แสดง (ไม่เดา)</p>`;
  }
  if (s.id === 'next' && FC) {
    const n = FC.next, b = prov.find((r) => r.season === FC.base.season) || L, d = n.prod - b.prod;
    const sure = n.hi < b.prod ? 'ค่อนข้างมั่นใจว่าลดลง: แม้ปลายบนของช่วงก็ยังต่ำกว่าฤดูก่อน' : n.lo > b.prod ? 'ค่อนข้างมั่นใจว่าเพิ่มขึ้น: แม้ปลายล่างของช่วงก็ยังสูงกว่าฤดูก่อน' : 'ยังบอกไม่ได้ชัด: ช่วงคร่อมผลผลิตฤดูก่อน';
    return head(`ค่าคาดการณ์ · เฉพาะเจ้าหน้าที่ · ${FC.edition || FC.id}`, `ฤดู ${n.season} ผลผลิตน่าจะ<span class="${d < 0 ? 'down' : 'up'}">${d < 0 ? 'ลดลง' : 'เพิ่มขึ้น'}ราว ${fmt(Math.abs(d))} ตัน</span>`,
      `${sure} · ค่ากลาง <b>${fmt(n.prod)}</b> ตัน ช่วง 80% ${fmt(n.lo)}–${fmt(n.hi)} ตัน · ${n.how}`)
      + `<div class="s-vis"><svg id="pNext" role="img" aria-label="ช่วงคาดการณ์เทียบผลผลิตฤดูก่อน"></svg></div>`
      + `<p class="note">ยังไม่ใช่สถิติทางการ · หลักฐานและฉากทัศน์ไกลกว่านั้นอยู่ใน <a href="next.html">หน้าปีหน้า</a></p>`;
  }
  if (s.id === 'sum') {
    const m = mainCause(P), r = META ? mapSvg(META, latest).rank : [];
    const top = r[0], jm = mLatest ? share(mLatest, 0, 3) + share(mLatest, 9, 12) : null;
    const items = [
      `ฤดู ${latest} ผลผลิต${P.e.change < 0 ? 'ลดลง' : 'เพิ่มขึ้น'} <b>${fmt(Math.abs(P.e.change))} ตัน</b> ส่วนใหญ่เพราะ<b>${phrase(m, P.e[m.k])}</b> (${sg(P.e[m.k])} ตัน)`,
      top ? `อำเภอที่เปลี่ยนมากที่สุดคือ <b>อ.${top.name}</b> (${sg(top.P.e.change)} ตัน) ส่วนใหญ่เพราะ${phrase(mainCause(top.P), top.P.e[mainCause(top.P).k])}` : 'ยังไม่มีสถิติรายอำเภอครบสองฤดู',
      jm != null ? `ผลผลิตกว่า <b>${fmt(jm, 0)}%</b> ออกช่วง ต.ค.–มี.ค. (สศก. ฤดู ${mLatest}) เป็นช่วงที่ควรติดตามการเก็บเกี่ยวและการรับซื้อใกล้ชิด` : 'ยังไม่มีข้อมูลรายเดือน',
    ];
    return head('สรุปสำหรับผู้บริหาร', 'สรุป 3 ข้อ', '')
      + `<ol class="sum">${items.map((t) => `<li>${t}</li>`).join('')}</ol>`
      + `<div class="more"><a class="pill" href="why.html">🔍 เพราะอะไร ทุกฤดู</a><a class="pill" href="island.html">🏝️ เกาะ 3 มิติ</a><a class="pill" href="briefing.html">📽 ชี้เป้าพื้นที่เร่งด่วนใบด่าง</a></div>`
      + `<p class="note src">ที่มา: ${SOURCES} · แยกสาเหตุด้วยวิธี LMDI (รวมเท่าผลต่างพอดี) · หน้านี้แสดงเฉพาะสถิติที่เกิดขึ้นแล้ว ไม่มีค่าคาดการณ์</p>`;
  }
  return '';
}

/* ---------- ภาพแต่ละฉาก ---------- */
function drawHistory(animate) {
  const svg = $('histSvg'); if (!svg) return;
  const H = 330, Wd = fitW(svg.parentElement, H), l = 60, r = Wd - 56, n = ok.length, x = (i) => l + (r - l) * i / (n - 1);
  const pmin = Math.min(...ok.map((d) => d.prod)), pmax = Math.max(...ok.map((d) => d.prod)), py = (v) => 30 + (1 - (v - pmin * 0.95) / (pmax * 1.02 - pmin * 0.95)) * 170;
  const hs = ok.map((d) => d.harvested), hmin = Math.min(...hs), hmax = Math.max(...hs), hy = (v) => 300 - (v - hmin * 0.9) / (hmax - hmin * 0.9) * 70;
  const pts = ok.map((d, i) => `${x(i)},${py(d.prod)}`).join(' ');
  let s = `<line x1="${l}" x2="${r}" y1="${py(avg)}" y2="${py(avg)}" stroke="#94a3b8" stroke-dasharray="5 4"/><text x="${l + 4}" y="${py(avg) - 6}" font-size="12" fill="#64748b" paint-order="stroke" stroke="#fff" stroke-width="3">เฉลี่ย ${fmt(avg)} ตัน</text>`;
  ok.forEach((d, i) => { const bw = (r - l) / n * 0.6; s += `<rect class="hb" x="${x(i) - bw / 2}" y="${hy(d.harvested)}" width="${bw}" height="${300 - hy(d.harvested)}" rx="3" fill="${d.season === latest ? '#d97706' : '#a7c4b5'}" style="--d:${i * 60}ms"><title>${d.season} เก็บเกี่ยว ${fmt(d.harvested)} ไร่</title></rect>`; });
  s += `<polyline class="pl${animate ? ' anim' : ''}" points="${pts}" fill="none" stroke="#065F46" stroke-width="3.5" stroke-linejoin="round" pathLength="1"/>`;
  ok.forEach((d, i) => {
    const mark = d === hi || d === lo || d.season === latest;
    s += `<circle cx="${x(i)}" cy="${py(d.prod)}" r="${mark ? 6 : 3.5}" fill="${d === hi ? '#067a06' : d === lo ? '#b42323' : d.season === latest ? '#d97706' : '#065F46'}" stroke="#fff" stroke-width="1.5"><title>${d.season} ${fmt(d.prod)} ตัน</title></circle>`;
    if (mark) s += `<text x="${x(i)}" y="${py(d.prod) - 12}" text-anchor="middle" font-size="13" font-weight="600" fill="#0f172a">${fmt(d.prod / 1e6, 2)} ล้าน</text>`;
    if (n <= 12 || i % 2 === 0 || i === n - 1) s += `<text x="${x(i)}" y="320" text-anchor="middle" font-size="11" fill="#64748b">${d.season.slice(2)}</text>`;
  });
  s += `<text x="${l - 6}" y="24" font-size="12" fill="#065F46" font-weight="600">ผลผลิต (ตัน)</text><text x="${l - 6}" y="222" font-size="12" fill="#5b7f6d" font-weight="600">พื้นที่เก็บเกี่ยว (ไร่)</text>`;
  svg.setAttribute('viewBox', `0 0 ${Wd} ${H}`); svg.innerHTML = s;
}
function drawMap() {
  const svg = $('pMap'); if (!svg || !META) return;
  const r = mapSvg(META, latest); svg.setAttribute('viewBox', r.viewBox); svg.innerHTML = r.inner;
  const up = r.rank.filter((x) => x.P.e.change > 0).length, top = r.rank.slice(0, 3);
  $('mapHead').innerHTML = `${r.rank.length - up} อำเภอผลผลิตลด · ${up} อำเภอเพิ่ม`;
  $('mapLead').innerHTML = 'เปลี่ยนมากสุด: ' + top.map((t) => `อ.${t.name} <b class="${t.P.e.change < 0 ? 'down' : 'up'}">${sg(t.P.e.change)}</b> ตัน`).join(' · ');
}
function drawNext() {
  const svg = $('pNext'); if (!svg || !FC) return;
  const n = FC.next, b = prov.find((r) => r.season === FC.base.season) || L, Wd = 760, H = 260, v = [n.lo, n.hi, b.prod], lo = Math.min(...v) * 0.92, hi = Math.max(...v) * 1.05, x = (t) => 40 + (t - lo) / (hi - lo) * (Wd - 80);
  let s = `<line x1="40" x2="${Wd - 40}" y1="190" y2="190" stroke="#94a3b8"/>`;
  [lo, (lo + hi) / 2, hi].forEach((t) => { s += `<text x="${x(t)}" y="212" text-anchor="middle" font-size="13" fill="#64748b">${fmt(t / 1e6, 2)} ล้าน</text>`; });
  s += `<rect class="hb" x="${x(n.lo)}" y="96" width="${x(n.hi) - x(n.lo)}" height="64" rx="14" fill="#f59e0b" opacity=".55"/><line x1="${x(n.prod)}" x2="${x(n.prod)}" y1="86" y2="170" stroke="#7c2d12" stroke-width="4"/>`
    + `<text x="${x(n.prod)}" y="74" text-anchor="middle" font-size="16" font-weight="600" fill="#7c2d12">ฤดู ${n.season} (คาด) ${fmt(n.prod / 1e6, 2)} ล้านตัน</text>`
    + `<text x="${x(n.lo)}" y="182" text-anchor="middle" font-size="12" fill="#92400e">ปลายล่าง 80%</text><text x="${x(n.hi)}" y="182" text-anchor="middle" font-size="12" fill="#92400e">ปลายบน 80%</text>`
    + `<line x1="${x(b.prod)}" x2="${x(b.prod)}" y1="40" y2="190" stroke="#065F46" stroke-width="3" stroke-dasharray="6 4"/><text x="${x(b.prod)}" y="32" text-anchor="middle" font-size="14" font-weight="600" fill="#065F46">ฤดู ${b.season} จริง ${fmt(b.prod / 1e6, 2)} ล้าน</text>`;
  svg.setAttribute('viewBox', `0 0 ${Wd} ${H}`); svg.innerHTML = s;
}
function drawMonth() {
  const svg = $('pMonth'); if (!svg || mPair.err) return;
  const r = monthlySvg(mPair, false, lab, fitW(svg.parentElement, 230)); if (!r.ok) return;
  svg.setAttribute('viewBox', r.viewBox); svg.innerHTML = r.inner;
}
function drawWf() { const svg = $('wf2d'); if (!svg) return; const r = waterfallSvg(P, lab, fitW(svg.parentElement, 360)); svg.setAttribute('viewBox', r.viewBox); svg.innerHTML = r.inner; }
function cover2d() {
  const el = $('cover2d'); if (!el || !META) return;
  // ภาพ 2 มิติของปก (พิมพ์ / ไม่มี WebGL): แผนที่อำเภอ สีเข้มตามพื้นที่เก็บเกี่ยวฤดูล่าสุด
  const rows = META.districts.map((d) => ({ d, P: pairOf(latest, d.code) }));
  const mx = Math.max(1, ...rows.filter((r) => !r.P.err).map((r) => r.P.rb.harvested));
  const xs = META.province.map((p) => p[0]), ys = META.province.map((p) => -p[1]), pad = 0.5;
  const x0 = Math.min(...xs) - pad, y0 = Math.min(...ys) - pad, w = Math.max(...xs) - x0 + pad, h = Math.max(...ys) - y0 + pad;
  let s = '';
  rows.forEach(({ d, P: p }) => { const v = p.err ? 0 : p.rb.harvested / mx; s += `<path d="M${d.ring.map(([x, y]) => `${x},${-y}`).join('L')}Z" fill="#2f7d4f" fill-opacity="${0.15 + 0.8 * v}" stroke="#fff" stroke-width="0.08"><title>${d.name} ${p.err ? '' : fmt(p.rb.harvested) + ' ไร่'}</title></path>`; });
  rows.forEach(({ d, P: p }) => { s += `<text x="${d.label[0]}" y="${-d.label[1] + 0.3}" text-anchor="middle" font-size="0.72" font-weight="600" fill="#0f172a" paint-order="stroke" stroke="#fff" stroke-width="0.12">${d.name}</text>${p.err ? '' : `<text x="${d.label[0]}" y="${-d.label[1] + 1.1}" text-anchor="middle" font-size="0.58" fill="#14532d" paint-order="stroke" stroke="#fff" stroke-width="0.1">${fmt(p.rb.harvested / 1000)}k ไร่</text>`}`; });
  el.innerHTML = `<svg viewBox="${x0} ${y0} ${w} ${h}" role="img" aria-label="พื้นที่เก็บเกี่ยวรายอำเภอ ฤดู ${latest}">${s}</svg><p class="cap">สีเข้ม = พื้นที่เก็บเกี่ยวมาก (ฤดู ${latest})</p>`;
}

/* ---------- 3 มิติ (สร้างเมื่อเข้าฉากครั้งแรก) ---------- */
const can3d = webglOk() && !reduced && !q.has('2d');
function coverIsland() {
  const v = $('coverVis'); if (!v || !can3d || v.querySelector('iframe')) return;
  const f = document.createElement('iframe');
  f.src = 'island.html?embed'; f.title = 'เกาะมันสำปะหลัง 3 มิติ'; f.loading = 'eager'; f.setAttribute('tabindex', '-1');
  v.classList.add('has3d'); v.appendChild(f);
}
async function whyPiles() {
  if (piles || !can3d || !$('pile3d')) return;
  try {
    piles = await createPiles($('pile3d'), $('pileTags'), { small: MOBILE, touch: !MOBILE });
    $('pile3d').parentElement.classList.add('has3d');
    $('pileNote').innerHTML = piles.update(P, lab) + ' · สามส่วนรวมกันเท่าผลต่างพอดี · <a href="why.html">ดูทุกฤดูและรายอำเภอ</a>';
  } catch (e) { console.warn('3 มิติไม่พร้อม ใช้ภาพ 2 มิติแทน', e); }
}

/* ---------- เล่นทีละฉาก ---------- */
function build() {
  const L2 = list();
  $('deck').innerHTML = L2.map((s, k) => `<section class="scene s-${s.id}" id="sc-${s.n}" data-k="${k}" aria-roledescription="ฉาก" aria-label="ฉาก ${k + 1}: ${s.title}" ${k ? 'hidden' : ''}>${sceneHtml(s)}</section>`).join('');
  $('dots').innerHTML = L2.map((s, k) => `<button type="button" role="tab" aria-label="ฉาก ${k + 1}: ${s.title}" data-k="${k}"><span>${s.title}</span></button>`).join('');
  $('dots').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => show(+b.dataset.k)));
  piles = null;
  drawHistory(false); drawMap(); drawMonth(); drawWf(); drawNext(); cover2d();
  coverIsland();
}
function show(k) {
  const L2 = list(); k = Math.max(0, Math.min(L2.length - 1, k));
  const prevEl = document.querySelector('.scene:not([hidden])');
  st.i = k; st.t0 = performance.now();
  document.querySelectorAll('.scene').forEach((el) => { const on = +el.dataset.k === k; el.hidden = !on; el.classList.toggle('enter', on && el !== prevEl); });
  $('dots').querySelectorAll('button').forEach((b) => b.setAttribute('aria-selected', String(+b.dataset.k === k)));
  $('pStep').textContent = `ฉาก ${k + 1} / ${L2.length} · ${L2[k].title}`;
  $('prev').disabled = k === 0; $('next').disabled = k === L2.length - 1 && !st.playing;
  const id = L2[k].id;
  if (id === 'history') drawHistory(!reduced);
  if (id === 'why') { whyPiles(); if (piles) piles.replay(); }
  if (piles) piles.pause(id !== 'why');
  history.replaceState(null, '', location.pathname + location.search + '#' + L2[k].n);
}
function setPlay(on) {
  st.playing = on; st.t0 = performance.now();
  $('play').setAttribute('aria-pressed', String(on)); $('play').textContent = on ? '❚❚' : '▶'; $('play').setAttribute('aria-label', on ? 'หยุดเล่นอัตโนมัติ' : 'เล่นอัตโนมัติ');
  $('next').disabled = st.i === list().length - 1 && !on;
}
function tick(now) {
  requestAnimationFrame(tick);
  const f = st.playing ? Math.min(1, (now - st.t0) / AUTO_MS) : 0;
  $('progBar').style.transform = `scaleX(${st.playing ? f : (st.i + 1) / list().length})`;
  if (st.playing && f >= 1) { if (st.i < list().length - 1) show(st.i + 1); else setPlay(false); }
}
function pickUi() {
  $('pickList').innerHTML = SCENES.map((s, i) => {
    const n = i + 1, play = PLAYABLE.some((p) => p.n === n);
    const tag = s.who === 'staff' ? '<em class="who staff">เจ้าหน้าที่</em>' : '<em class="who">สาธารณะ</em>';
    return `<li class="${play ? '' : 'off'}"><label><input type="checkbox" value="${n}" ${play && chosen.includes(n) ? 'checked' : ''} ${play ? '' : 'disabled'}> ${n}. ${s.title} ${tag}${play ? '' : '<small>เปิดเฉพาะเจ้าหน้าที่ที่เข้าสู่ระบบ เมื่อหน้านั้นพร้อม</small>'}</label></li>`;
  }).join('');
  $('pickList').querySelectorAll('input:not([disabled])').forEach((c) => c.addEventListener('change', () => {
    const sel = [...$('pickList').querySelectorAll('input:checked')].map((x) => +x.value);
    if (!sel.length) { c.checked = true; return; }   // ต้องเหลืออย่างน้อย 1 ฉาก
    chosen = sel; const all = sel.length === PLAYABLE.length;
    history.replaceState(null, '', location.pathname + (all ? '' : '?s=' + sel.join(',')));
    build(); show(0);
  }));
}

async function main() {
  try { META = await (await fetch('assets/3d/island_meta.json')).json(); } catch (e) { META = null; }
  if (session() || DEV) { const r = await loadForecast('CAS'); if (r.ok) { FC = r.version; settle(); } }   // ไม่มีการเข้าสู่ระบบ = ไม่เรียกข้อมูลคาดการณ์
  build();
  const h = +location.hash.slice(1), k0 = list().findIndex((s) => s.n === h);
  show(k0 >= 0 ? k0 : 0);
  pickUi();
  $('prev').addEventListener('click', () => show(st.i - 1));
  $('next').addEventListener('click', () => show(st.i + 1));
  $('play').addEventListener('click', () => setPlay(!st.playing));
  $('btnPrint').addEventListener('click', () => print());
  const toggle = (on) => { $('pick').hidden = !on; $('btnPick').setAttribute('aria-expanded', String(on)); };
  $('btnPick').addEventListener('click', () => toggle($('pick').hidden));
  $('pickClose').addEventListener('click', () => toggle(false));
  $('pickAll').addEventListener('click', () => { $('pickList').querySelectorAll('input:not([disabled])').forEach((c) => { c.checked = true; }); chosen = PLAYABLE.map((s) => s.n); history.replaceState(null, '', location.pathname); build(); show(0); });
  addEventListener('keydown', (e) => {
    if (e.target.closest('input, select, textarea')) return;
    if (e.key === 'ArrowRight' || e.key === 'PageDown' || (e.key === ' ' && !e.target.closest('button'))) { e.preventDefault(); show(st.i + 1); }
    else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); show(st.i - 1); }
    else if (e.key === 'Home') show(0); else if (e.key === 'End') show(list().length - 1);
    else if (e.key === 'Escape') toggle(false);
  });
  let sx = null; // ปัดซ้าย/ขวาเปลี่ยนฉาก (ไม่รวมบนภาพ 3 มิติที่ลากหมุนได้)
  $('deck').addEventListener('touchstart', (e) => { sx = e.target.closest('canvas, iframe') ? null : e.touches[0].clientX; }, { passive: true });
  $('deck').addEventListener('touchend', (e) => { if (sx == null) return; const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 60) show(st.i + (dx < 0 ? 1 : -1)); sx = null; });
  addEventListener('beforeprint', () => { document.querySelectorAll('.scene').forEach((el) => { el.hidden = false; }); drawHistory(false); });
  addEventListener('afterprint', () => show(st.i));
  let rt = 0; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { drawHistory(false); drawMonth(); drawWf(); }, 200); });
  requestAnimationFrame(tick);
  window.KPPPresent = { SCENES, get PLAYABLE() { return PLAYABLE; }, list, show, setPlay, get state() { return st; }, get piles() { return piles; } };
}
main();
