/* หน้า "เพราะอะไร" (v5 ระยะ 5) — หน้าสาธารณะ ใช้เฉพาะสถิติทางการที่จบฤดูแล้ว ไม่มีค่าคาดการณ์
 * คำตอบเดียว: ผลผลิตฤดูนี้ต่างจากฤดูก่อนเพราะ พื้นที่ปลูก · สัดส่วนที่เก็บเกี่ยวได้ · ผลผลิตต่อไร่
 * - ข้อมูล คำตอบ และภาพ อยู่ใน js/lib/why_core.js (ใช้ร่วมกับหน้านำเสนอ) แยกสาเหตุด้วย engine/season.js ไม่เขียนสูตรซ้ำ
 * - กองหัวมัน 3 มิติ อยู่ใน js/lib/piles3d.js (หัวมันปั้นด้วย Blender: tools/3d/build_roots.py)
 * - รายเดือน/ไตรมาส: ผลผลิตฤดู × ร้อยละรายเดือนของ สศก. มีเฉพาะฤดูที่ สศก. เผยแพร่ ฤดูอื่นแจ้งว่าไม่มี ไม่เดา
 * - ปี พ.ศ.: ป้ายสถิติทางการปี Y = ฤดู (Y−1)/Y ตามกติกา engine/season.js
 */
import { KEYS, KEYS2, MONTH, SOURCES, seasons, pairOf, plan, answer, waterfallSvg, monthlySvg, hasMonth, mapSvg, stripSvg, labSeason, labYear, vw } from './lib/why_core.js';
import { createPiles, webglOk } from './lib/piles3d.js';

const $ = (id) => document.getElementById(id);
const MOBILE = matchMedia('(max-width: 899px)').matches;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const state = { season: seasons[seasons.length - 1], code: null, frame: 'season' };
const lab = (s) => (state.frame === 'year' ? labYear(s) : labSeason(s));
let META = null, piles = null;
const dname = (c) => (META ? (META.districts.find((d) => d.code === c) || {}).name : c) || c;
const onKey = (el, fn) => { el.addEventListener('click', fn); el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(); } }); };

function renderAnswer(P) {
  const scope = state.code ? 'อ.' + dname(state.code) : 'ทั้งจังหวัด';
  $('scopeName').textContent = scope; $('scopeAll').hidden = !state.code;
  const A = answer(P, scope, lab);
  $('headline').innerHTML = A.headline; $('lead').innerHTML = A.lead; $('parts').innerHTML = A.parts;
}
function draw2d(P) { const svg = $('wf2d'), r = waterfallSvg(P, lab, vw(svg.parentElement)); svg.setAttribute('viewBox', r.viewBox); svg.innerHTML = r.inner; }
function drawMonthly(P) {
  const box = $('monthBox'), on = state.frame === 'month' || state.frame === 'quarter';
  box.hidden = !on; $('three').parentElement.classList.toggle('monthly', on);
  $('stageTitle').textContent = on ? (state.frame === 'quarter' ? 'ผลผลิตรายไตรมาส' : 'ผลผลิตรายเดือน') : 'กองหัวมันแยกสาเหตุ'; $('rootNote').hidden = on;
  if (!on) return;
  const r = state.code ? { ok: false } : monthlySvg(P, state.frame === 'quarter', lab, vw(box));
  if (!r.ok) {
    const avail = seasons.filter((s) => hasMonth(s) && hasMonth(pairOf(s).a));
    box.innerHTML = `<p><b>${state.code ? 'รายเดือนมีเฉพาะทั้งจังหวัด' : `ไม่มีข้อมูลรายเดือนของ${P.err ? 'ฤดูนี้' : ` ${!hasMonth(P.a) ? P.a : P.b}`}`}</b> — สศก. เผยแพร่ร้อยละผลผลิตรายเดือนของจังหวัดเฉพาะฤดู ${Object.keys(MONTH.seasons).join(', ')} ระบบไม่เดาตัวเลขเดือนที่ไม่มี</p>`
      + `<div class="jump">${avail.map((s) => `<button type="button" data-s="${s}">ดู ${lab(s)} เทียบ${lab(pairOf(s).a)}</button>`).join('')}${state.code ? '<button type="button" data-all="1">ดูทั้งจังหวัด</button>' : ''}</div>`;
    box.querySelectorAll('[data-s]').forEach((b) => b.addEventListener('click', () => { state.code = null; go(b.dataset.s); }));
    box.querySelectorAll('[data-all]').forEach((b) => b.addEventListener('click', () => { state.code = null; render(); }));
    return;
  }
  const q = state.frame === 'quarter' ? 'รายไตรมาส' : 'รายเดือน';
  box.innerHTML = `<p>ผลผลิต${q} = ผลผลิตทั้งฤดู × ร้อยละรายเดือนของ สศก. · <span style="color:#94a3b8">■</span> ${lab(P.a)} <span style="color:#16a34a">■</span>/<span style="color:#dc2626">■</span> ${lab(P.b)} · ต่างกันมากสุดช่วง <b>${r.names[r.big]}</b> (${r.diffs[r.big] < 0 ? '−' : '+'}${Math.abs(Math.round(r.diffs[r.big])).toLocaleString('en-US')} ตัน)</p>`
    + `<svg viewBox="${r.viewBox}" role="img" aria-label="ผลผลิต${q}เทียบสองฤดู">${r.inner}</svg><p>${MONTH.note}</p>`;
}
function drawMap() {
  const svg = $('mapSvg'); if (!META) return;
  const r = mapSvg(META, state.season, state.code);
  svg.setAttribute('viewBox', r.viewBox); svg.innerHTML = r.inner;
  svg.querySelectorAll('path').forEach((p) => onKey(p, () => { state.code = state.code === p.dataset.c ? null : p.dataset.c; render(); }));
  $('mapNote').textContent = r.anyErr ? 'ฤดูนี้ไม่มีสถิติรายอำเภอครบสองฤดู (รายอำเภอมีตั้งแต่ฤดู 2557/58)' : 'สีบอกสาเหตุหลัก (เข้ม = เปลี่ยนมาก) แท่งบอกผลผลิตที่เปลี่ยน (ตัน) แตะอำเภอเพื่อดูกองหัวมันของอำเภอนั้น';
}
function drawStrip() {
  const svg = $('stripSvg'), r = stripSvg(state.code, state.season, lab, state.frame === 'year', Math.max(300, Math.min(1000, svg.clientWidth || 1000)));
  svg.setAttribute('viewBox', r.viewBox); svg.innerHTML = r.inner;
  svg.querySelectorAll('.col').forEach((g) => onKey(g, () => go(g.dataset.s)));
}

function fillSelect() {
  $('seasonSel').innerHTML = seasons.slice().reverse().map((s) => `<option value="${s}">${lab(s)} เทียบ${lab(pairOf(s).a)}</option>`).join('');
  $('seasonSel').value = state.season;
}
function go(s) { if (seasons.includes(s)) { state.season = s; render(); } }
function render() {
  const P = pairOf(state.season, state.code);
  $('seasonSel').value = state.season;
  const i = seasons.indexOf(state.season); $('prev').disabled = i <= 0; $('next').disabled = i >= seasons.length - 1;
  renderAnswer(P);
  if (piles) $('rootNote').textContent = piles.update(P, lab);
  draw2d(P); drawMonthly(P); drawMap(); drawStrip();
}
function setFrame(f) {
  state.frame = f;
  document.querySelectorAll('#frame button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.f === f)));
  fillSelect(); render();
}

async function main() {
  $('src').innerHTML = `ที่มา: ${SOURCES} · แยกสาเหตุด้วยวิธี LMDI (สามส่วนรวมเท่าผลต่างพอดี) · ปี พ.ศ. = ปีสถิติทางการ (ปี Y คือฤดู Y−1/Y) · หัวมันปั้นด้วย Blender · หน้านี้แสดงเฉพาะสถิติที่เกิดขึ้นแล้ว ไม่มีค่าคาดการณ์`;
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
  else { try { piles = await createPiles($('three'), $('tags'), { small: MOBILE, touch: !MOBILE }); } catch (e) { console.warn('3 มิติไม่พร้อม ใช้ภาพ 2 มิติแทน', e); $('three').parentElement.classList.add('flat'); } }
  render();
  window.KPPWhy = { state, seasons, pairOf, plan, go, setFrame, get roots() { return piles ? piles.roots : []; } };
}
main();
