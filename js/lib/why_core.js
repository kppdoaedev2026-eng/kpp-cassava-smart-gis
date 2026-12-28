/* แกนกลาง "เพราะอะไร" ใช้ร่วมระหว่าง why.html และ present.html — สถิติทางการเท่านั้น ไม่มีค่าคาดการณ์
 * - ข้อมูล: จังหวัด สศก. (KPP_OFFICIAL.province) + รายอำเภอ (KPP_STATS / KPP_OFFICIAL.districts) แหล่งเดียวต่อฤดู ไม่บวกข้ามแหล่ง
 * - แยกสาเหตุ: CASSAVA.explain (สามส่วน) / CASSAVA.explainHarvested (สองส่วน ฤดูไม่มีพื้นที่ปลูก) จาก engine/season.js ไม่เขียนสูตรเอง
 * - ฟังก์ชันวาดคืนข้อความ SVG/HTML ให้หน้าเรียกใส่เอง จึงไม่ผูกกับ id ของหน้าใดหน้าหนึ่ง
 */
const CS = window.CASSAVA, OFF = window.KPP_OFFICIAL, ST = window.KPP_STATS;
const nf = new Intl.NumberFormat('en-US');
export const fmt = (v, d = 0) => (Number.isFinite(v) ? nf.format(+v.toFixed(d)) : '–');
export const sg = (v, d = 0) => (v < 0 ? '−' : '+') + fmt(Math.abs(v), d);
export const pc = (a, b) => ((b / a - 1) * 100);
export const KEYS = [
  { k: 'planted', name: 'พื้นที่ปลูก', short: 'พื้นที่ปลูก', col: '#0e7490', ph: ['ปลูกมากขึ้น', 'ปลูกน้อยลง'] },
  { k: 'harvest', name: 'สัดส่วนที่เก็บเกี่ยวได้', short: 'สัดส่วนเก็บเกี่ยว', col: '#b45309', ph: ['เก็บเกี่ยวได้เต็มพื้นที่มากขึ้น', 'พื้นที่ที่เก็บเกี่ยวได้เทียบกับที่ปลูกน้อยลง'] },
  { k: 'yield', name: 'ผลผลิตต่อไร่', short: 'ต่อไร่', col: '#7c3aed', ph: ['ได้ผลผลิตต่อไร่มากขึ้น', 'ได้ผลผลิตต่อไร่น้อยลง'] },
];
// ฤดูเก่า (ก่อน 2559/60) สศก. ไม่มีพื้นที่ปลูก จึงแยกได้สองส่วน: พื้นที่เก็บเกี่ยว × ผลผลิตต่อไร่
export const KEYS2 = [{ k: 'harvested', name: 'พื้นที่เก็บเกี่ยว', short: 'พื้นที่เก็บเกี่ยว', col: '#2563eb', ph: ['เก็บเกี่ยวได้หลายไร่ขึ้น', 'พื้นที่เก็บเกี่ยวน้อยลง'] }, KEYS[2]];
export const phrase = (K, v) => K.ph[v >= 0 ? 0 : 1];
export const MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
export const QUARTERS = ['ม.ค.–มี.ค.', 'เม.ย.–มิ.ย.', 'ก.ค.–ก.ย.', 'ต.ค.–ธ.ค.'];
// ความกว้างภาพ SVG ตามจอจริง (หน่วยใกล้พิกเซล) ให้ตัวอักษรไม่เล็กเกินบนมือถือ
export const vw = (el) => Math.round(Math.max(480, Math.min(1000, ((el && el.clientWidth) || 1000) * 1.3)));

/* ---------- ข้อมูล ---------- */
export const prov = CS.fillGaps(OFF.province.map((r) => Object.assign({}, r)));
export const dist = {};
ST.rows.forEach((r) => { (dist[CS.officialSeason(r.year)] = dist[CS.officialSeason(r.year)] || {})[r.district_code] = { planted: r.planted, harvested: r.harvested, prod: r.production, src: 'สถิติจังหวัด' }; });
OFF.districts.forEach((r) => { const o = (dist[r.season] = dist[r.season] || {}); if (!o[r.district_code]) o[r.district_code] = { planted: r.planted, harvested: r.harvested, prod: r.production, src: 'สศก.' }; });
export const MONTH = OFF.month || { seasons: {} };
export const SOURCES = `ผลผลิต/พื้นที่ทั้งจังหวัด ${OFF.province_source} · รายอำเภอ ${ST.source} และ ${OFF.districts_source} (ฤดู 2567/68)`
  + (OFF.month ? ` · ร้อยละผลผลิตรายเดือน ${OFF.month.source}` : '');

export function pairOf(season, code) {
  const i = prov.findIndex((r) => r.season === season), b = prov[i], a = prov[i - 1];
  if (!b || b.missing || !a || a.missing) return { err: 'ไม่มีฤดูก่อนหน้าให้เทียบ' };
  let ra = a, rb = b;
  if (code) {
    ra = (dist[a.season] || {})[code]; rb = (dist[b.season] || {})[code];
    if (!ra || !rb) return { err: `ไม่มีสถิติรายอำเภอของฤดู ${a.season} และ ${b.season} ครบทั้งคู่ (รายอำเภอมีตั้งแต่ฤดู 2557/58)`, a: a.season, b: b.season };
  }
  try { const three = ra.planted > 0 && rb.planted > 0; return { a: a.season, b: b.season, ra, rb, keys: three ? KEYS : KEYS2, e: three ? CS.explain(ra, rb) : CS.explainHarvested(ra, rb) }; } catch (x) { return { err: 'ข้อมูลฤดูนี้ไม่ครบ (' + x.message + ')', a: a.season, b: b.season }; }
}
export const seasons = prov.filter((r, i) => i > 0 && !pairOf(r.season).err).map((r) => r.season);
export const labSeason = (s) => `ฤดู ${s}`;
export const labYear = (s) => `ปี ${CS.seasonStart(s) + 1}`;
export const mainCause = (P) => P.keys.slice().sort((a, b) => Math.abs(P.e[b.k]) - Math.abs(P.e[a.k]))[0];

/* ---------- คำตอบเป็นภาษาคน: { headline, lead, parts } เป็น HTML ---------- */
export function answer(P, scope, lab = labSeason) {
  if (P.err) return { headline: `${scope} · ${P.b ? lab(P.b) : ''}`, lead: P.err, parts: '' };
  const e = P.e, d = e.change, up = d >= 0, pct = pc(P.ra.prod, P.rb.prod);
  const headline = `${scope} ${lab(P.b)} ผลผลิต<span class="${up ? 'up' : 'down'}">${up ? 'เพิ่มขึ้น' : 'ลดลง'} ${fmt(Math.abs(d))} ตัน</span> (${sg(pct, 1)}%) จาก${lab(P.a)}`;
  const parts = P.keys.map((K) => ({ K, v: e[K.k] })), same = parts.filter((p) => Math.sign(p.v) === Math.sign(d) || d === 0).sort((x, y) => Math.abs(y.v) - Math.abs(x.v));
  const opp = parts.filter((p) => !same.includes(p)).sort((x, y) => Math.abs(y.v) - Math.abs(x.v)), main = same[0] || parts.slice().sort((x, y) => Math.abs(y.v) - Math.abs(x.v))[0];
  let lead = `ส่วนใหญ่เพราะ<b>${phrase(main.K, main.v)}</b> (${sg(main.v)} ตัน)`;
  if (same[1] && Math.abs(same[1].v) > Math.abs(d) * 0.15) lead += ` รองลงมาคือ${phrase(same[1].K, same[1].v)} (${sg(same[1].v)} ตัน)`;
  if (opp[0] && Math.abs(opp[0].v) > Math.abs(d) * 0.05) lead += ` ส่วนที่${up ? 'ฉุดไว้' : 'ช่วยพยุงไว้'}คือ${phrase(opp[0].K, opp[0].v)} (${sg(opp[0].v)} ตัน)`;
  const det = {
    planted: `${fmt(P.ra.planted)} → ${fmt(P.rb.planted)} ไร่ (${sg(pc(P.ra.planted, P.rb.planted), 1)}%)`,
    harvest: `${fmt(P.ra.harvested / P.ra.planted * 100, 1)}% → ${fmt(P.rb.harvested / P.rb.planted * 100, 1)}% ของพื้นที่ปลูก`,
    harvested: `${fmt(P.ra.harvested)} → ${fmt(P.rb.harvested)} ไร่ (${sg(pc(P.ra.harvested, P.rb.harvested), 1)}%) · ฤดูนี้ไม่มีพื้นที่ปลูกในสถิติ สศก. จึงแยกได้สองส่วน`,
    yield: `${fmt(P.ra.prod * 1000 / P.ra.harvested)} → ${fmt(P.rb.prod * 1000 / P.rb.harvested)} กก./ไร่ (${sg(pc(P.ra.prod / P.ra.harvested, P.rb.prod / P.rb.harvested), 1)}%)`,
  };
  const partsHtml = parts.map((p) => `<li class="${p === main ? 'main' : ''}"><i style="background:${p.K.col}"></i><span>จาก${p.K.name}<small>${det[p.K.k]}</small></span><b class="${p.v < 0 ? 'down' : 'up'}">${sg(p.v)} ตัน</b></li>`).join('')
    + `<li><i style="background:#334155"></i><span>รวม (เท่าผลต่างพอดี)<small>${fmt(P.ra.prod)} → ${fmt(P.rb.prod)} ตัน</small></span><b class="${d < 0 ? 'down' : 'up'}">${sg(d)} ตัน</b></li>`;
  return { headline, lead, parts: partsHtml, main, up };
}

/* ---------- ผังน้ำตก: ฤดูก่อน → +แต่ละสาเหตุ → ฤดูนี้ ; ใช้ทั้ง 3 มิติและ 2 มิติ ---------- */
export const PER_LAYER = 16, LAYER = 0.15;
const niceT = (tons, maxN) => [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000, 20000, 25000, 50000, 100000].find((t) => tons / t <= maxN) || 100000;
export function plan(P) {
  const v = P.keys.map((K) => P.e[K.k]), L = [P.ra.prod];
  v.forEach((x) => L.push(L[L.length - 1] + x));
  const tot = v.reduce((a, x) => a + Math.abs(x), 0), T = niceT(tot, 300);   // 1 หัว = T ตัน (เลขกลม) ไม่เกิน ~300 หัว
  const s = LAYER / (T * PER_LAYER);                 // หน่วยต่อตัน ให้ 1 ชั้นหัวมันสูงเท่าตันจริง
  const lo = Math.min(...L), hi = Math.max(...L);
  const A = Math.max(0, Math.floor((hi - Math.max(4.2 / s, (hi - lo) * 1.6)) / 10000) * 10000);   // แกนตัดฐาน ปัดหลักหมื่น
  return { v, L, T, s: Math.min(s, 5 / (hi - A || 1)), A, n: v.length };
}
export function waterfallSvg(P, lab, Wd) {
  if (P.err) return { viewBox: '0 0 10 10', inner: '' };
  const W = plan(P), Hd = 360, top = 40, bot = 300, hi = Math.max(...W.L), sy = (t) => bot - (t - W.A) / (hi - W.A) * (bot - top), step = (Wd - 120) / (W.n + 2), bw = step * 0.6, gx = (i) => 70 + i * step + step * 0.2;
  let s = `<line x1="40" x2="${Wd - 20}" y1="${bot}" y2="${bot}" stroke="#94a3b8"/><text x="40" y="${bot + 16}" font-size="12" fill="#64748b">ฐาน ${fmt(W.A)} ตัน (ตัดฐาน)</text>`;
  const bars = [[0, W.A, W.L[0], '#a07a4e', lab(P.a), fmt(W.L[0])]].concat(W.v.map((v, k) => [k + 1, Math.min(W.L[k], W.L[k + 1]), Math.max(W.L[k], W.L[k + 1]), v < 0 ? '#dc2626' : '#16a34a', P.keys[k].short, sg(v)]), [[W.n + 1, W.A, W.L[W.n], '#a07a4e', lab(P.b), fmt(W.L[W.n])]]);
  bars.forEach(([i, a, b, col, n, val], j) => {
    const y1 = sy(b), y0 = sy(a);
    s += `<rect x="${gx(i)}" y="${y1}" width="${bw}" height="${Math.max(2, y0 - y1)}" rx="6" fill="${col}" opacity=".9"/>`;
    s += `<text x="${gx(i) + bw / 2}" y="${y1 - 8}" text-anchor="middle" font-size="${step < 110 ? 12 : 15}" font-weight="600" fill="#0f172a">${val}</text>`;
    s += `<text x="${gx(i) + bw / 2}" y="${bot + 34}" text-anchor="middle" font-size="${step < 110 ? 11 : 13}" fill="#475569">${n}</text>`;
    if (j <= W.n) { const ly = sy(W.L[j]); s += `<line x1="${gx(i) + bw}" x2="${gx(i + 1)}" y1="${ly}" y2="${ly}" stroke="#475569" stroke-dasharray="4 3"/>`; }
  });
  return { viewBox: `0 0 ${Wd} ${Hd}`, inner: s };
}

/* ---------- รายเดือน/ไตรมาส: ผลผลิตฤดู × ร้อยละรายเดือนของ สศก. ; ไม่มีข้อมูล → ok:false ---------- */
export const hasMonth = (s) => !!MONTH.seasons[s];
export function monthlySvg(P, quarter, lab, Wd) {
  if (P.err || !hasMonth(P.a) || !hasMonth(P.b)) return { ok: false };
  const per = (s, r) => MONTH.seasons[s].map((x) => r.prod * x / 100);
  let A = per(P.a, P.ra), B = per(P.b, P.rb), names = MONTHS;
  if (quarter) { const q = (v) => [0, 1, 2, 3].map((i) => v[i * 3] + v[i * 3 + 1] + v[i * 3 + 2]); A = q(A); B = q(B); names = QUARTERS; }
  const n = names.length, mx = Math.max(...A, ...B), top = 26, bot = 200, bw = (Wd - 80) / n, sy = (v) => bot - v / mx * (bot - top);
  const diffs = B.map((b, i) => b - A[i]), big = diffs.reduce((m, d, i) => (Math.abs(d) > Math.abs(diffs[m]) ? i : m), 0);
  let s = `<line x1="40" x2="${Wd - 20}" y1="${bot}" y2="${bot}" stroke="#94a3b8"/>`;
  names.forEach((nm, i) => {
    const x = 50 + i * bw, w = bw * 0.36;
    s += `<rect x="${x + bw * 0.1}" y="${sy(A[i])}" width="${w}" height="${bot - sy(A[i])}" rx="3" fill="#cbd5e1"><title>${lab(P.a)} ${nm} ${fmt(A[i])} ตัน</title></rect>`;
    s += `<rect x="${x + bw * 0.1 + w}" y="${sy(B[i])}" width="${w}" height="${bot - sy(B[i])}" rx="3" fill="${diffs[i] < 0 ? '#dc2626' : '#16a34a'}"><title>${lab(P.b)} ${nm} ${fmt(B[i])} ตัน</title></rect>`;
    s += `<text x="${x + bw * 0.46}" y="${bot + 16}" text-anchor="middle" font-size="${n > 6 ? 12 : 14}" fill="#475569">${nm}</text>`;
    if (Math.abs(diffs[i]) > mx * 0.02) s += `<text x="${x + bw * 0.46}" y="${Math.min(sy(A[i]), sy(B[i])) - 6}" text-anchor="middle" font-size="${n > 6 ? 11 : 13}" fill="${diffs[i] < 0 ? '#b42323' : '#067a06'}">${sg(diffs[i] / 1000, 0)}k</text>`;
  });
  return { ok: true, viewBox: `0 0 ${Wd} 230`, inner: s, names, A, B, diffs, big };
}

/* ---------- แผนที่อำเภอ: สีตามสาเหตุหลัก ความเข้มตามขนาด แท่ง +/− ตัน ---------- */
export function mapSvg(META, season, sel) {
  const xs = META.province.map((p) => p[0]), ys = META.province.map((p) => -p[1]), pad = 0.6;
  const x0 = Math.min(...xs) - pad, y0 = Math.min(...ys) - pad - 1.8, w = Math.max(...xs) - x0 + pad, h = Math.max(...ys) - y0 + pad;
  const rows = META.districts.map((d) => ({ d, P: pairOf(season, d.code) })), ok = rows.filter((r) => !r.P.err), mx = Math.max(1, ...ok.map((r) => Math.abs(r.P.e.change)));
  let s = '';
  rows.forEach(({ d, P }) => {
    let fill = '#e5e7eb', title = `${d.name}: ${P.err || ''}`, op = 1;
    if (!P.err) {
      const main = mainCause(P);
      fill = main.col; title = `${d.name}: ${sg(P.e.change)} ตัน · ส่วนใหญ่เพราะ${phrase(main, P.e[main.k])}`;
      op = 0.28 + 0.62 * Math.abs(P.e.change) / mx;
    }
    s += `<path d="M${d.ring.map(([x, y]) => `${x},${-y}`).join('L')}Z" fill="${fill}" fill-opacity="${op}" class="${sel === d.code ? 'on' : ''}" data-c="${d.code}" tabindex="0" role="button" aria-label="${title}"><title>${title}</title></path>`;
  });
  rows.forEach(({ d, P }) => {
    const [lx, ly] = d.label, nm = `<text x="${lx}" y="${-ly + 0.8}" text-anchor="middle" font-size="0.78" font-weight="600" fill="#0f172a" paint-order="stroke" stroke="#fff" stroke-width="0.14">${d.name}</text>`;
    if (P.err) { s += nm; return; }
    const v = P.e.change, bh = Math.max(0.1, Math.abs(v) / mx * 2.8);
    s += `<rect class="bar" x="${lx - 0.26}" y="${v >= 0 ? -ly - bh : -ly}" width="0.52" height="${bh}" rx="0.08" fill="${v >= 0 ? '#16a34a' : '#dc2626'}" stroke="#fff" stroke-width="0.04"/>`
      + nm + `<text x="${lx}" y="${-ly + 1.55}" text-anchor="middle" font-size="0.66" font-weight="600" paint-order="stroke" stroke="#fff" stroke-width="0.12" fill="${v >= 0 ? '#067a06' : '#b42323'}">${sg(v)}</text>`;
  });
  // อันดับอำเภอที่เปลี่ยนมากสุด (ใช้ในคำบรรยาย)
  const rank = ok.slice().sort((a, b) => Math.abs(b.P.e.change) - Math.abs(a.P.e.change)).map((r) => ({ code: r.d.code, name: r.d.name, P: r.P }));
  return { viewBox: `${x0} ${y0} ${w} ${h}`, inner: s, anyErr: !ok.length, rank };
}

/* ---------- แถบทุกฤดู: แท่งซ้อนสาเหตุ จุดดำ = ผลต่างรวม ---------- */
export function stripSvg(code, current, lab, short, Wd) {
  const P = seasons.map((s) => pairOf(s, code)), n = P.length, mid = 88, sc = 70;
  const mx = Math.max(1, ...P.filter((p) => !p.err).map((p) => Math.max(p.keys.reduce((a, K) => a + Math.max(0, p.e[K.k]), 0), p.keys.reduce((a, K) => a - Math.min(0, p.e[K.k]), 0))));
  const bw = (Wd - 40) / n;
  let s = `<line x1="20" x2="${Wd - 20}" y1="${mid}" y2="${mid}" stroke="#94a3b8"/>`;
  P.forEach((p, i) => {
    const x = 20 + i * bw, on = seasons[i] === current, lbl = short || bw < 40 ? String(CS.seasonStart(seasons[i]) + 1).slice(2) : seasons[i].slice(2);
    s += `<g class="col" data-s="${seasons[i]}" tabindex="0" role="button" aria-label="${lab(seasons[i])}${p.err ? ' ไม่มีข้อมูล' : ' ' + sg(p.e.change) + ' ตัน'}"><rect class="hit" x="${x}" y="0" width="${bw}" height="178" rx="6" fill="${on ? 'rgba(217,119,6,.14)' : 'transparent'}"/>`;
    if (!p.err) {
      let up = mid, dn = mid;
      p.keys.forEach((K) => { const v = p.e[K.k], h = Math.abs(v) / mx * sc; if (v >= 0) { up -= h; s += `<rect x="${x + bw * 0.2}" y="${up}" width="${bw * 0.6}" height="${h}" fill="${K.col}"/>`; } else { s += `<rect x="${x + bw * 0.2}" y="${dn}" width="${bw * 0.6}" height="${h}" fill="${K.col}"/>`; dn += h; } });
      const ny = mid - p.e.change / mx * sc;
      s += `<circle cx="${x + bw / 2}" cy="${ny}" r="4" fill="#0f172a" stroke="#fff" stroke-width="1.5"><title>${lab(seasons[i])} รวม ${sg(p.e.change)} ตัน</title></circle>`;
    } else s += `<text x="${x + bw / 2}" y="${mid + 4}" text-anchor="middle" font-size="11" fill="#94a3b8">–</text>`;
    s += `<text x="${x + bw / 2}" y="172" text-anchor="middle" font-size="${bw < 30 ? 10 : n > 14 ? 11 : 12}" fill="${on ? '#065F46' : '#64748b'}" font-weight="${on ? 700 : 400}">${lbl}</text></g>`;
  });
  return { viewBox: `0 0 ${Wd} 180`, inner: s };
}
