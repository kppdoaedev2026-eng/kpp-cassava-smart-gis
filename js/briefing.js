/* โหมดนำเสนอระดับนโยบาย (briefing.html): ดัชนีความเร่งด่วนการจัดการโรคใบด่างมันสำปะหลัง
   ทุกตัวเลขคำนวณสดจากข้อมูลชุดเดียวกับหน้าระบบ (KPP.Data) — อัปเดตรายงานโรค/ทะเบียนแล้วสไลด์เปลี่ยนตาม
   ตัวเลข SANDBOX (500 ไร่, 400 ลำ/ไร่, ขยาย 1:4) มาจากรายงานการประชุมคณะกรรมการฯ ครั้งที่ 2/2569 วาระ 3.1 และ 5.2
   ?print = แสดงทุกสไลด์ต่อกัน (ใช้สร้าง PDF) */
(function () {
  const U = KPP.U, C = KPP.CONFIG, DA = KPP.Data;
  DA.init();
  const Y = 2569;
  const SANDBOX = { rai: 500, stalksPerRai: 400, maxRaiPerFarmer: 10, years: [[2570, 500], [2571, 2000], [2572, 8000]], src: 'รายงานการประชุมคณะกรรมการแก้ไขปัญหาโรคใบด่างฯ ครั้งที่ 2/2569 (วาระ 3.1, 5.2)' };
  const SMALL_RAI = 1000;      // พื้นที่ปลูกในทะเบียนน้อยกว่านี้ = อำเภอพื้นที่ปลูกน้อย (ดัชนีไม่เสถียร)
  const BIG_CMD = 10000;       // ระบาดตั้งแต่นี้ = ปริมาณงานมาก
  const fmt = (v, d) => U.fmt(v, d), pct = (v, d = 1) => U.pct(v, d), esc = U.esc;
  const thDate = (d, long) => (d ? new Date(d).toLocaleDateString('th-TH', { day: 'numeric', month: long ? 'long' : 'short', year: long ? 'numeric' : '2-digit' }) : '–');
  const lv = (l) => `<span class="lv ${l.key}">${l.label}</span>`;
  const LV_TXT = [['good', 'ต่ำ', '0–19'], ['warning', 'ปานกลาง', '20–39'], ['serious', 'สูง', '40–59'], ['critical', 'วิกฤต', '60–100']];

  /* ---------- ข้อมูล ---------- */
  const hist = DA.D.rep.cmd_history || [];
  const P = DA.agg(Y, {});
  const isRT = (v) => { const k = DA.varietyClass(v); return k === 'resistant' || k === 'tolerant'; };
  // แยกคะแนน 3 ส่วนให้รวมกันเท่ากับดัชนีที่ระบบแสดง (ปัดเศษส่วนที่ 3 ให้ลงตัว)
  function parts(u) {
    const reg = u.regPlanted || 0;
    const sus = reg ? ((u.susceptible || 0) + 0.5 * (u.general || 0)) / reg : 0;
    const A = 50 * Math.min((u.cmdPct || 0) / 0.3, 1), B = 30 * Math.min(sus, 1), Cc = 20 * (1 - Math.min((u.resistPct || 0) / 0.3, 1));
    const a = Math.round(A), b = Math.round(B), c = U.isNum(u.cmdIndex) ? u.cmdIndex - a - b : Math.round(Cc);
    return { a, b, c, A, B, C: Cc, sus, gen: reg ? (u.general || 0) / reg : 0, susOnly: reg ? (u.susceptible || 0) / reg : 0 };
  }
  // เป้าหมายลดพื้นที่ระบาด 30% (ตรรกะเดียวกับ cmdGoal ใน js/app.js)
  function goal(code) {
    const pick = (x) => (x ? (code ? (x.districts[code] || {}).cmd : x.cmd) : null);
    const cur = code ? DA.agg(Y, { district: code }) : P;
    const now = U.isNum(cur.cmd) ? cur.cmd : pick(hist[hist.length - 1]);
    const base = U.isNum(pick(hist[0])) ? pick(hist[0]) : now;
    if (!U.isNum(base) || !U.isNum(now)) return null;
    const target = base * (1 - C.CMD_GOAL.reduce);
    return { base, now, target, replant: Math.max(0, now - target) };
  }
  // พื้นที่พันธุ์ต้านทาน/ทนทานที่ส่งเสริมแล้ว (ตรรกะเดียวกับ doneTotal ใน js/app.js: แจกพันธุ์ทุกปี vs แปลงส่งเสริม เอาค่ามากกว่ารายอำเภอ)
  function done(code) {
    const S = DA.D.rep.support, rp = DA.D.rep.resist_plots, sup = {}, pl = {};
    ((S && S.records) || []).forEach((r) => { if (isRT(r.variety)) { const k = r.d || '_'; sup[k] = (sup[k] || 0) + r.rai; } });
    if (rp) Object.entries(rp.tambons).forEach(([t, v]) => { const k = t.slice(0, 4); pl[k] = (pl[k] || 0) + v.rai; });
    const ks = code ? [code] : [...new Set([...Object.keys(sup), ...Object.keys(pl)])];
    return ks.reduce((s, k) => s + Math.max(sup[k] || 0, pl[k] || 0), 0);
  }

  const rows = DA.cmdMatrix(Y, null).map((r) => Object.assign({}, r, { p: parts(r), g: goal(r.code), small: (r.regPlanted || r.planted || 0) < SMALL_RAI }));
  const PP = parts(P), PG = goal(null), PDONE = done(null);
  const big = rows.filter((r) => !r.small);
  const crit = big.filter((r) => r.cmdLevel.key === 'critical');
  const critCmd = crit.reduce((s, r) => s + (r.cmd || 0), 0);
  const top = rows[0];
  const asOf = hist.length ? hist[hist.length - 1].end : null;
  const regAsOf = (window.KPP_PARCELS || {}).asof || '';
  const SRC_CMD = `รายงานสำรวจโรคใบด่าง ณ ${thDate(asOf, true)}`;
  // ระบาดลดลงจากรอบฐาน (รายงานฉบับแรก) — แสดงเมื่อมีอย่างน้อย 2 รอบ
  const DROP = hist.length > 1 && U.isNum(P.cmd) ? Math.round(hist[0].cmd - P.cmd) : 0;
  const SRC_REG = `ทะเบียน/ผังแปลงเกษตรกร ณ ${regAsOf}`;

  /* ---------- ส่วนประกอบสไลด์ ---------- */
  let N = 0;
  const slides = [];
  const logo = '<img src="assets/img/logo-doae.png" alt=""><img src="assets/img/seal-kpp.png" alt="">';
  function slide(cls, kicker, title, body, src) {
    slides.push({ cls: '', html: `${kicker ? `<div class="kicker">${kicker}</div>` : ''}${title ? `<h1 class="t">${title}</h1>` : ''}<div class="content ${cls}">${body}</div>`, src });
  }
  const seg = (v, color) => (v > 0 ? `<i style="width:${v}%;background:${color}"></i>` : '');

  /* 1 ปก */
  slides.push({ cls: 'cover', html: `
    <div class="logos">${logo}</div>
    <div class="eyebrow">ประชุมคณะกรรมการแก้ไขปัญหาโรคใบด่างมันสำปะหลังและขับเคลื่อน SANDBOX อย่างครบวงจร ครั้งที่ 3/2569</div>
    <h1>ชี้เป้าพื้นที่เร่งด่วน<br>แก้ปัญหาโรคใบด่างมันสำปะหลัง</h1>
    <h2>วางท่อนพันธุ์ต้านทานให้ตรงจุด<br>จังหวัดกำแพงเพชร · พื้นที่นำร่อง SANDBOX ${fmt(SANDBOX.rai)} ไร่</h2>
    <div class="meta">สำนักงานเกษตรจังหวัดกำแพงเพชร · ข้อมูล ${esc(SRC_CMD)} และ${esc(SRC_REG)}</div>`, src: 'ระบบส่งเสริมและจัดการมันสำปะหลังจังหวัดกำแพงเพชร' });

  /* ---------- แผนที่ SVG รายอำเภอ (จาก KPP_GEO ชุดเดียวกับระบบ) ---------- */
  const FEATS = window.KPP_GEO.districts.features;
  const BB = FEATS.reduce((b, f) => { f.geometry.coordinates[0].forEach(([x, y]) => { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); }); return b; }, [180, 90, -180, -90]);
  const KX = Math.cos(((BB[1] + BB[3]) / 2) * Math.PI / 180);
  function centroid(ring) {
    let a = 0, cx = 0, cy = 0;
    for (let i = 0, n = ring.length - 1; i < n; i++) { const [x0, y0] = ring[i], [x1, y1] = ring[i + 1], k = x0 * y1 - x1 * y0; a += k; cx += (x0 + x1) * k; cy += (y0 + y1) * k; }
    return [cx / (3 * a), cy / (3 * a)];
  }
  // ตำแหน่งป้ายที่ปรับด้วยมือ (ไร่/องศา) สำหรับอำเภอรูปร่างเว้า — ค่าว่าง = ใช้จุดศูนย์ถ่วง
  const LABEL_NUDGE = { 6210: [-16, 8], 6208: [-8, -6] };
  const rowBy = {}; rows.forEach((r) => { rowBy[r.code] = r; });
  function mapSvg(W, H, o) {
    const pad = 8, s = Math.min((W - 2 * pad) / ((BB[2] - BB[0]) * KX), (H - 2 * pad) / (BB[3] - BB[1]));
    const ox = (W - s * (BB[2] - BB[0]) * KX) / 2, oy = (H - s * (BB[3] - BB[1])) / 2;
    const pj = ([x, y]) => [ox + (x - BB[0]) * KX * s, oy + (BB[3] - y) * s];
    const paths = FEATS.map((f) => { const c = f.properties.code; return `<path d="M${f.geometry.coordinates[0].map((p) => pj(p).map((v) => v.toFixed(1)).join(',')).join('L')}Z" fill="${o.fill(c)}" stroke="#fff" stroke-width="2" stroke-linejoin="round"/>`; }).join('');
    const labels = FEATS.map((f) => { const c = f.properties.code, d = LABEL_NUDGE[c] || [0, 0], [x, y] = pj(centroid(f.geometry.coordinates[0])); return `<g class="ml" transform="translate(${(x + d[0]).toFixed(1)},${(y + d[1]).toFixed(1)})">${o.label(c, f.properties.name)}</g>`; }).join('');
    return `<svg class="map" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img">${paths}${o.extra ? o.extra(pj) : ''}${labels}</svg>`;
  }
  const LVC = { good: 'var(--lv-good)', warning: 'var(--lv-warn)', serious: 'var(--lv-high)', critical: 'var(--lv-crit)', na: '#cbd5e1' };
  const nm = (n) => `<text class="nm" y="-4">${esc(n)}</text>`;
  const legend = (items) => `<div class="mlegend">${items.map(([c, t]) => `<span><i style="background:${c}"></i>${t}</span>`).join('')}</div>`;

  /* 2 สถานการณ์: แผนที่ % ระบาด */
  const CMDC = (p) => (!U.isNum(p) ? '#e2e8f0' : p >= 0.3 ? '#7f1d1d' : p >= 0.15 ? '#dc2626' : p >= 0.05 ? '#f87171' : '#fde2e2');
  slide('split', 'สถานการณ์โรคใบด่าง', `ระบาดแล้ว <em>${fmt(P.cmd)}</em> ไร่ (≈ 1 ใน ${Math.round(1 / P.cmdPct)} ไร่) แต่พันธุ์ทนโรคมีเพียง <em>${pct(P.resistPct)}</em>`, `
    <div class="mapcol">${mapSvg(470, 520, { fill: (c) => CMDC((rowBy[c] || {}).cmdPct), label: (c, n) => { const r = rowBy[c] || {}; return nm(n) + (U.isNum(r.cmdPct) && r.cmdPct >= 0.01 ? `<text class="vl" y="20">${pct(r.cmdPct, 0)}</text>` : ''); } })}
      ${legend([['#7f1d1d', '≥ 30%'], ['#dc2626', '15–30%'], ['#f87171', '5–15%'], ['#fde2e2', '< 5%']])}<div class="mcap">% พื้นที่ปลูกที่เป็นโรค รายอำเภอ</div></div>
    <div class="side">
      <div class="kpis k2">
        <div class="kpi"><span>พื้นที่ปลูก</span><b>${fmt(P.standing)}<small>ไร่</small></b></div>
        <div class="kpi crit"><span>เป็นโรคใบด่าง</span><b>${pct(P.cmdPct)}</b><i>${fmt(P.cmd)} ไร่${DROP > 0 ? ` · ▼ ${fmt(DROP)} ไร่จาก ${thDate(hist[0].end)}` : ''}</i></div>
        <div class="kpi warn"><span>พันธุ์ต้านทาน/ทนทาน</span><b>${pct(P.resistPct)}</b><i>ของพื้นที่ในทะเบียน</i></div>
        <div class="kpi crit"><span>ดัชนีความเร่งด่วน จังหวัด</span><b>${P.cmdIndex}<small>/ 100</small></b><i>${lv(P.cmdLevel)}</i></div>
      </div>
      <div class="msg red">โรคหนักในแนวตะวันตกถึงตอนใต้ของจังหวัด · ท่อนพันธุ์ปีแรกมีเพียง ${fmt(SANDBOX.rai)} ไร่ จึงต้องเลือกให้ตรงจุด</div>
    </div>`, `${SRC_CMD} · ${SRC_REG}`);

  /* 3 แผนที่ดัชนีความเร่งด่วน */
  slide('split', 'ดัชนีความเร่งด่วน', `<em>${crit.length} อำเภอระดับวิกฤต</em> ต้องได้พันธุ์ต้านทานก่อน`, `
    <div class="mapcol">${mapSvg(470, 520, { fill: (c) => { const r = rowBy[c]; return r ? (r.small ? '#e2e8f0' : LVC[r.cmdLevel.key]) : '#e2e8f0'; }, label: (c, n) => { const r = rowBy[c] || {}; return nm(n) + (U.isNum(r.cmdIndex) && !r.small ? `<text class="vl big" y="24">${r.cmdIndex}</text>` : ''); } })}
      ${legend([[LVC.critical, 'วิกฤต 60+'], [LVC.serious, 'สูง 40–59'], [LVC.warning, 'ปานกลาง 20–39'], ['#e2e8f0', 'พื้นที่ปลูกน้อย']])}<div class="mcap">ตัวเลข = คะแนนดัชนี 0–100</div></div>
    <div class="side">
      <div class="def"><b>ดัชนีความเร่งด่วน</b> คือคะแนน 0–100 ที่บอกว่า <b>อำเภอใดควรได้ท่อนพันธุ์ต้านทานก่อน</b> พิจารณาร่วมกัน 3 ด้าน
        <div class="trio"><span style="--c:var(--cA)">🦠 ระบาดแล้วมากแค่ไหน</span><span style="--c:var(--cB)">🌱 ปลูกพันธุ์อ่อนแอมากแค่ไหน</span><span style="--c:var(--cC)">🛡 ยังขาดพันธุ์ต้านทานแค่ไหน</span></div></div>
      <ol class="rank">${big.slice(0, 6).map((r) => `<li><b>${esc(r.name)}</b><span class="sc" style="background:${LVC[r.cmdLevel.key]}">${r.cmdIndex}</span><small>ระบาด ${fmt(r.cmd)} ไร่ · ${pct(r.cmdPct, 0)}</small></li>`).join('')}</ol>
    </div>`, `${SRC_CMD} · ${SRC_REG}`);

  /* 4 จัดลำดับความสำคัญ: ดัชนี (ความรุนแรง) + พื้นที่ระบาด (ปริมาณงาน) */
  const g1 = big.filter((r) => r.cmdLevel.key === 'critical' && (r.cmd || 0) >= BIG_CMD);
  const g2 = big.filter((r) => !g1.includes(r) && (r.cmdLevel.key === 'critical' || (r.cmd || 0) >= BIG_CMD));
  const g3 = rows.filter((r) => !g1.includes(r) && !g2.includes(r));
  const sumCmd = (a) => a.reduce((s, r) => s + (r.cmd || 0), 0);
  const GC = ['#991b1b', '#f97316', '#d1d5db'];
  const grpOf = (c) => { const r = rowBy[c]; return !r ? 2 : g1.includes(r) ? 0 : g2.includes(r) ? 1 : 2; };
  const top5 = g1.length + g2.length;
  slide('split', 'จัดลำดับความสำคัญ', `${top5} อำเภอ ครอบคลุม <em>${pct(sumCmd([...g1, ...g2]) / P.cmd, 0)}</em> ของพื้นที่ระบาดทั้งจังหวัด`, `
    <div class="mapcol">${mapSvg(470, 520, { fill: (c) => GC[grpOf(c)], label: (c, n) => { const r = rowBy[c] || {}, g = grpOf(c); return nm(n) + (g < 2 ? `<text class="vl" y="20">${fmt(r.cmd)} ไร่</text>` : ''); } })}
      ${legend([[GC[0], 'กลุ่ม 1'], [GC[1], 'กลุ่ม 2'], [GC[2], 'กลุ่ม 3 ป้องกัน']])}<div class="mcap">ตัวเลข = พื้นที่ระบาด (ไร่)</div></div>
    <div class="side gl">
      <div class="g" style="--c:${GC[0]}"><h3>1 · เร่งด่วนสูงสุด</h3><p>${g1.map((r) => esc(r.name)).join(' · ')}</p><small>ระดับวิกฤต และระบาดเกิน ${fmt(BIG_CMD)} ไร่ · รวม ${fmt(sumCmd(g1))} ไร่ (${pct(sumCmd(g1) / P.cmd, 0)})</small></div>
      <div class="g" style="--c:${GC[1]}"><h3>2 · เร่งด่วน</h3><p>${g2.map((r) => esc(r.name)).join(' · ')}</p><small>${g2.map((r) => r.cmdLevel.key === 'critical' ? `${esc(r.name)} รุนแรงสุดแต่พื้นที่เล็ก` : `${esc(r.name)} ระบาดมาก ดัชนีใกล้วิกฤต`).join(' · ')} · รวม ${fmt(sumCmd(g2))} ไร่ (${pct(sumCmd(g2) / P.cmd, 0)})</small></div>
      <div class="g" style="--c:#94a3b8"><h3>3 · ป้องกัน / เฝ้าระวัง</h3><p>อำเภออื่น ${g3.length} อำเภอ</p><small>ระบาดรวม ${fmt(sumCmd(g3))} ไร่ (${pct(sumCmd(g3) / P.cmd, 0)}) · กันโรคเข้า งดนำท่อนพันธุ์จากพื้นที่ระบาด${g3.filter((r) => !r.small && r.p.susOnly >= 0.3).map((r) => ` · ${esc(r.name)} ปลูกพันธุ์อ่อนแอ ${pct(r.p.susOnly, 0)}`).join('')}</small></div>
    </div>`, `${SRC_CMD} · ${SRC_REG}`);

  /* 7 ช่องว่างเป้าหมาย 30% กับกำลังของ SANDBOX */
  const sbCum = SANDBOX.years.reduce((s, [, r]) => s + r, 0);
  const need = PG ? PG.replant : 0;
  const w = (v) => Math.max(0, Math.min(100, (100 * v) / need)).toFixed(2);
  const short = Math.max(0, need - PDONE - sbCum);
  // เส้นทางสู่เป้า: พันธุ์ต้านทาน/ทนทานเพิ่ม → ระบาดลด (DA.cmdPath ใช้ร่วมกับแท็บเป้าหมายในระบบ)
  const PATH = PG ? DA.cmdPath({ now: PG.now, target: PG.target, done: PDONE, resistNow: U.isNum(P.resistPct) && U.isNum(P.standing) ? P.resistPct * P.standing : null, standing: P.standing }) : null;
  const pathSvg = (p) => {
    const W = 760, H = 410, L = 64, R = 26, T = 34, B = 44, n = p.pts.length;
    const lastPlan = p.pts.map((x) => x.kind).lastIndexOf('plan'), h = p.nowIdx;
    const ymax = Math.ceil((p.now * 1.08) / 20000) * 20000;
    const X = (i) => L + 18 + (i * (W - L - R - 36)) / (n - 1), Yv = (v) => T + (H - T - B) * (1 - v / ymax);
    // เส้นจากจุดที่มีค่า (ข้ามปีที่ไม่มีข้อมูล) แยกช่วงทึบ/ประ
    const line = (key, from, to) => { const ix = []; for (let i = from; i <= to; i++) if (U.isNum(p.pts[i][key])) ix.push(i); return ix.length > 1 ? ix.map((i, j) => `${j ? 'L' : 'M'}${X(i).toFixed(1)},${Yv(p.pts[i][key]).toFixed(1)}`).join('') : ''; };
    const grid = Array.from({ length: ymax / 20000 + 1 }, (_, k) => k * 20000).map((v) => `<line x1="${L}" x2="${W - R}" y1="${Yv(v)}" y2="${Yv(v)}" stroke="#e5e7eb"/><text x="${L - 8}" y="${Yv(v) + 5}" text-anchor="end" class="ax">${v ? fmt(v / 1000) + 'k' : '0'}</text>`).join('');
    const rIdx = p.pts.map((x, i) => (U.isNum(x.resist) ? i : -1)).filter((i) => i >= 0);
    const area = `M${X(rIdx[0])},${Yv(0)}` + rIdx.map((i) => `L${X(i)},${Yv(p.pts[i].resist)}`).join('') + `L${X(rIdx[rIdx.length - 1])},${Yv(0)}Z`;
    const xb = h > 0 ? (X(h - 1) + X(h)) / 2 : L;
    const anc = (i) => (i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'), dx = (i) => (i === 0 ? -6 : i === n - 1 ? 6 : 0);
    const dots = p.pts.map((x, i) => {
      const open = x.kind === 'ext';
      return `${U.isNum(x.cmd) ? `<circle cx="${X(i)}" cy="${Yv(x.cmd)}" r="7" fill="${open ? '#fff' : '#dc2626'}" stroke="#dc2626" stroke-width="3"/>
        <text x="${X(i) + dx(i)}" y="${Yv(x.cmd) - 14}" text-anchor="${anc(i)}" class="pv red">${fmt(x.cmd)}</text>` : ''}
      ${U.isNum(x.resist) ? `<circle cx="${X(i)}" cy="${Yv(x.resist)}" r="6" fill="${open ? '#fff' : '#059669'}" stroke="#059669" stroke-width="3"/>
        <text x="${X(i) + dx(i)}" y="${Yv(x.resist) + 26}" text-anchor="${anc(i)}" class="pv grn">${fmt(x.resist)}</text>` : ''}
      ${x.kind === 'hist' && x.incomplete ? `<text x="${X(i)}" y="${Yv(0) - 10}" text-anchor="middle" class="tg">ข้อมูลไม่ครบ</text>` : ''}
      <text x="${X(i)}" y="${H - 14}" text-anchor="middle" class="yr">${x.year}</text>`;
    }).join('');
    return `<svg class="pathc" viewBox="0 0 ${W} ${H}">
      ${h > 0 ? `<rect x="${L}" y="${T - 22}" width="${xb - L}" height="${Yv(0) - T + 22}" fill="#f1f5f9"/><text x="${L + 8}" y="${T - 6}" class="tg">ข้อมูลจริง</text>` : ''}
      <text x="${xb + 8}" y="${T - 6}" class="tg">ปัจจุบัน → คาดการณ์</text>${grid}
      <path d="${area}" fill="#10b981" opacity=".12"/>
      <line x1="${L}" x2="${W - R}" y1="${Yv(p.target)}" y2="${Yv(p.target)}" stroke="#64748b" stroke-width="2" stroke-dasharray="7 6"/>
      <text x="${xb + 8}" y="${Yv(p.target) + 22}" text-anchor="start" class="tg">เป้าหมาย ≤ ${fmt(p.target)} ไร่</text>
      <path d="${line('cmd', 0, lastPlan)}" fill="none" stroke="#dc2626" stroke-width="4"/>
      <path d="${line('cmd', lastPlan, n - 1)}" fill="none" stroke="#dc2626" stroke-width="4" stroke-dasharray="9 7"/>
      <path d="${line('resist', 0, lastPlan)}" fill="none" stroke="#059669" stroke-width="4"/>
      <path d="${line('resist', lastPlan, n - 1)}" fill="none" stroke="#059669" stroke-width="4" stroke-dasharray="9 7"/>
      ${dots}</svg>`;
  };
  if (PATH) {
    const last = PATH.pts[PATH.pts.length - 1], plan = PATH.pts.filter((x) => x.plan), pe = plan[plan.length - 1];
    slide('split path', 'เส้นทางสู่เป้าลดพื้นที่ระบาด 30%', PATH.reachYear
      ? `เพิ่มพันธุ์ต้านทาน/ทนทานต่อเนื่อง <em>ลดระบาดถึงเป้าได้ในปี ${PATH.reachYear}</em>`
      : `SANDBOX ถึงปี ${PATH.planEnd} ปิดได้ราว <i>${pct((PDONE + sbCum) / need, 0)}</i> ของงานที่ต้องทำ`, `
      <div class="mapcol">${pathSvg(PATH)}
        <div class="mlegend"><span><i style="background:#dc2626"></i>พื้นที่ระบาด</span><span><i style="background:#059669"></i>พันธุ์ต้านทาน/ทนทาน (ประมาณ)</span><span><i style="background:none;border-top:3px dashed #64748b;height:0;border-radius:0"></i>ขยายผลต่อหลังแผน SANDBOX</span></div></div>
      <div class="side steps">
        <div class="st"><b>${fmt(need)} ไร่</b><span>ต้องเปลี่ยนเป็นพันธุ์ทนโรค<small>ระบาด ${fmt(PG.now)} → เป้า ≤ ${fmt(PG.target)} ไร่</small></span></div>
        <div class="st"><b>${fmt(PDONE)} ไร่</b><span>ส่งเสริมแล้ว (ถึงปี ${PATH.pts[PATH.nowIdx].year})</span></div>
        <div class="st grn"><b>${fmt(sbCum)} ไร่</b><span>SANDBOX ${SANDBOX.years.map(([, r]) => fmt(r)).join(' → ')}<small>ปี ${SANDBOX.years[0][0]}–${PATH.planEnd} · ปิดได้ ${pct((PDONE + sbCum) / need, 0)}</small></span></div>
        ${PATH.planShort > 0 ? `<div class="st red"><b>${fmt(Math.round(PATH.planShort))} ไร่</b><span>ยังขาดเมื่อจบแผน (≈ ${U.fmtCompact(PATH.planShort * SANDBOX.stalksPerRai)} ลำ)<small>${PATH.reachYear ? `ปี ${PATH.reachYear} ขยาย 1 : ${C.CMD_PLAN.multiply} อีก ${fmt(last.plant)} ไร่ สะสม ${fmt(last.cum)} → ถึงเป้า` : 'ต้องเพิ่มแหล่งท่อนพันธุ์'}</small></span></div>` : ''}
        <div class="st"><b>${PATH.firstShare ? pct(PATH.firstShare.share) + ' → ' : ''}${pct(PATH.pts[PATH.nowIdx].share)} → ${pct(last.share)}</b><span>สัดส่วนพันธุ์ต้านทาน/ทนทาน<small>${PATH.firstShare ? `ปี ${PATH.firstShare.year} → ` : ''}ปี ${PATH.pts[PATH.nowIdx].year} → ปี ${last.year} (ของพื้นที่ปลูก)</small></span></div>
      </div>`,
      `${SRC_CMD} · ปี ${PATH.pts[0].year}–${PATH.pts[PATH.nowIdx].year - 1}: สัดส่วนพันธุ์จากผังแปลงดิจิทัล กสก. · SANDBOX มติครั้งที่ 2/2569 · สมมติฐาน: ปลูกพันธุ์ทนโรคแทน 1 ไร่ ลดระบาด 1 ไร่`);
  }

  /* 8 ข้อเสนอการวาง SANDBOX 500 ไร่ */
  const elig = big.filter((r) => (r.cmdLevel.key === 'critical' || r.cmdLevel.key === 'serious') && r.g && r.g.replant > 0);
  const wt = (r) => r.g.replant * r.cmdIndex;   // ขนาดงาน × ความรุนแรง
  const wsum = elig.reduce((s, r) => s + wt(r), 0);
  const alloc = elig.map((r) => { const x = (SANDBOX.rai * wt(r)) / wsum / 10; return { r, base: Math.floor(x), rem: x - Math.floor(x) }; });
  let left = SANDBOX.rai / 10 - alloc.reduce((s, a) => s + a.base, 0);
  alloc.slice().sort((a, b) => b.rem - a.rem).forEach((a) => { if (left > 0) { a.base++; left--; } });
  alloc.sort((a, b) => b.base - a.base);
  const allocOn = alloc.filter((a) => a.base > 0);
  // เป้าหมาย SANDBOX ปีแรกตามรายชื่อจริง (v4.18.2): ยอดรวมรายอำเภอจากชีต "เกษตรกร ปี 2570" ในไฟล์ Excel ของผู้ใช้
  // (รายชื่อเบื้องต้นจากอำเภอ ณ 8 ธ.ค. 2569 · 135 ราย 500 ไร่ · มีพิกัด 119 ราย) — ใช้เฉพาะยอดรวม ห้ามใส่ชื่อ/เบอร์โทรเกษตรกร
  const SANDBOX_TARGET = { asof: '8 ธ.ค. 2569', d: { 6201: [125, 23], 6204: [100, 13], 6203: [70, 21], 6205: [60, 26], 6206: [50, 10], 6209: [42, 21], 6211: [15, 7], 6208: [14, 4], 6202: [12, 4], 6210: [10, 5], 6207: [2, 1] } };
  const allocBy = {}; allocOn.forEach((a) => { allocBy[a.r.code] = a.base * 10; });
  const tgt = Object.entries(SANDBOX_TARGET.d).map(([c, [rai, n]]) => ({ r: rowBy[c], rai, n, idxRai: allocBy[c] || 0 })).filter((t) => t.r).sort((a, b) => b.rai - a.rai);
  const tRai = tgt.reduce((s, t) => s + t.rai, 0), tN = tgt.reduce((s, t) => s + t.n, 0);
  const tTop = tgt.filter((t) => [...g1, ...g2].includes(t.r)).reduce((s, t) => s + t.rai, 0);
  const tgtBy = {}; tgt.forEach((t) => { tgtBy[t.r.code] = t.rai; });
  const maxRai = Math.max(...tgt.map((t) => t.rai));
  const rad = (v) => 8 + 30 * Math.sqrt(v / maxRai);
  slide('split', `เป้าหมาย SANDBOX ปีแรก (รายชื่อเบื้องต้นจากอำเภอ)`, `${fmt(tRai)} ไร่ · ${fmt(tN)} ราย — <em>${pct(tTop / tRai, 0)}</em> ลงอำเภอระดับวิกฤต/สูง`, `
    <div class="mapcol">${mapSvg(470, 520, { fill: (c) => { const r = rowBy[c]; return r && !r.small ? `color-mix(in srgb, ${LVC[r.cmdLevel.key]} 30%, white)` : '#eef2f7'; },
      label: (c, n) => { const v = tgtBy[c]; return v ? `<circle r="${rad(v).toFixed(1)}" class="dot"/><text class="dv" y="6">${v}</text><text class="nm" y="${(-6 - rad(v)).toFixed(0)}">${esc(n)}</text>` : `<text class="nm dim" y="4">${esc(n)}</text>`; } })}
      ${legend([['#059669', 'วงกลม = ไร่ตามรายชื่อ'], [`color-mix(in srgb, ${LVC.critical} 30%, white)`, 'พื้นสี = ระดับดัชนี']])}</div>
    <div class="side">
      <table class="t sm">
        <thead><tr><th>อำเภอ</th><th>ดัชนี</th><th>ไร่</th><th>ราย</th><th>ท่อนพันธุ์ (ลำ)</th><th>กรอบดัชนี</th></tr></thead>
        <tbody>${tgt.filter((t) => !t.r.small).map((t) => `<tr><td><b>${esc(t.r.name)}</b></td><td>${t.r.cmdIndex} ${lv(t.r.cmdLevel)}</td><td class="hl">${fmt(t.rai)}</td><td>${fmt(t.n)}</td><td>${fmt(t.rai * SANDBOX.stalksPerRai)}</td><td>${t.idxRai ? fmt(t.idxRai) : '–'}</td></tr>`).join('')}${(() => { const sm = tgt.filter((t) => t.r.small), r = sm.reduce((x, t) => x + t.rai, 0), n = sm.reduce((x, t) => x + t.n, 0); return sm.length ? `<tr class="dimr"><td><b>พื้นที่ปลูกน้อย ${sm.length} อำเภอ</b><br><small>${sm.map((t) => esc(t.r.name)).join(' · ')}</small></td><td></td><td class="hl">${fmt(r)}</td><td>${fmt(n)}</td><td>${fmt(r * SANDBOX.stalksPerRai)}</td><td>–</td></tr>` : ''; })()}
          <tr class="tot"><td>รวม</td><td></td><td class="hl">${fmt(tRai)}</td><td>${fmt(tN)}</td><td>${fmt(tRai * SANDBOX.stalksPerRai)}</td><td>${fmt(SANDBOX.rai)}</td></tr></tbody>
      </table>
      <p class="note">ไร่/ราย = ตามรายชื่อเบื้องต้นจากอำเภอ ณ ${SANDBOX_TARGET.asof} · ปรับตามความพร้อมระบบน้ำ · กรอบดัชนี = การแบ่งตามงาน × ความรุนแรง · ปีที่ 2 (${fmt(SANDBOX.years[1][1])} ไร่) ใช้ดัชนีเพิ่มสัดส่วนอำเภอวิกฤต</p>
    </div>`,
    `รายชื่อเป้าหมาย SANDBOX ปี 2570 จากอำเภอ · ${SRC_CMD}`);

  /* 7 ติดตามผลในระบบ */
  const PRES_URL = 'index.html?m=cmd&metric=cmdIndex&present';
  slide('', 'ติดตามผล', 'ทุกรอบรายงาน ดูความคืบหน้าได้ทันทีใน<i>ระบบของจังหวัด</i>', `
    <div class="steps">
      <div class="step" style="border-top:6px solid var(--cA)"><b>พื้นที่ระบาดลดลง</b><p>เป้าหมาย: ลด 30% จาก ${fmt(PG.base)} ไร่ เหลือไม่เกิน ${fmt(PG.target)} ไร่</p></div>
      <div class="step" style="border-top:6px solid #10b981"><b>พันธุ์ต้านทานเพิ่มขึ้น</b><p>เป้าหมาย: ถึง 30% ของพื้นที่ปลูกในอำเภอวิกฤต (ปัจจุบันทั้งจังหวัด ${pct(P.resistPct)})</p></div>
      <div class="step" style="border-top:6px solid var(--lv-crit)"><b>ดัชนีลดระดับ</b><p>เป้าหมาย: อำเภอวิกฤตลดเป็นระดับสูงภายในรอบการปลูกถัดไป</p></div>
    </div>
    <a class="golive" href="${PRES_URL}" target="_blank" rel="noopener">▶ เปิดระบบโหมดนำเสนอ · แผนที่ดัชนีล่าสุด</a>`,
    'ระบบส่งเสริมและจัดการมันสำปะหลังจังหวัดกำแพงเพชร');

  /* 11 ข้อเสนอต่อที่ประชุม */
  slide('', 'ข้อเสนอต่อที่ประชุม', 'ขอความเห็นชอบ 4 เรื่อง', `
    <ol class="asks">
      <li><div>ใช้ <b>ดัชนีความเร่งด่วน</b> เป็นเกณฑ์ประกอบการวางพื้นที่และคัดเลือกเกษตรกร SANDBOX จังหวัดกำแพงเพชร<small>เริ่มจากกลุ่มเร่งด่วนสูงสุด ${g1.map((r) => esc(r.name)).join(' · ')} ควบคู่เงื่อนไขระบบน้ำ</small></div></li>
      <li><div>ให้อำเภอรายงานพื้นที่ระบาด <b>รายตำบลทุกเดือน</b> ผ่านระบบ<small>เพื่อคำนวณดัชนีระดับตำบลและติดตามผลหลังปลูกพันธุ์ต้านทาน</small></div></li>
      <li><div>เชื่อมพิกัดแปลง SANDBOX กับ <b>Agri-Map</b> (กรมพัฒนาที่ดิน) และระบบติดตามแปลง<small>ติดตามการคืนท่อนพันธุ์ 50% และการขยายผล 1 : 4 รายแปลง</small></div></li>
      <li><div>จัดหา <b>แหล่งท่อนพันธุ์เพิ่ม</b> ให้สอดคล้องกับช่องว่าง ≈ ${fmt(Math.round(short / 100) * 100)} ไร่<small>ผ่านโครงการบริหารจัดการพันธุ์ฯ (นบมส.) และกลไก “เพื่อนช่วยเพื่อน”</small></div></li>
    </ol>`,
    'สำนักงานเกษตรจังหวัดกำแพงเพชร');

  /* 12 ปิด */
  slides.push({ cls: 'cover', html: `
    <div class="logos">${logo}</div>
    <h1>ขอบคุณครับ/ค่ะ</h1>
    <h2>ดูดัชนีล่าสุดรายอำเภอได้ตลอดเวลา<br><b>kppdoaedev2026-eng.github.io/kpp-cassava-smart-gis</b> → ปุ่ม “โหมดนำเสนอ”</h2>
    <div class="meta">สำนักงานเกษตรจังหวัดกำแพงเพชร · กรมส่งเสริมการเกษตร</div>`, src: 'ระบบส่งเสริมและจัดการมันสำปะหลังจังหวัดกำแพงเพชร' });

  /* ---------- แสดงผล ---------- */
  N = slides.length;
  const deck = document.getElementById('deck');
  deck.innerHTML = slides.map((s, i) => `<section class="slide ${s.cls}" data-i="${i}">${s.html}<div class="foot">${s.cls === 'cover' ? '' : logo}<span class="src">ที่มา: ${esc(s.src || '')}</span><span class="pg">${i + 1} / ${N}</span></div></section>`).join('');
  const printAll = /[?&]print\b/.test(location.search);
  if (printAll) document.body.classList.add('print-all');
  let cur = Math.min(N - 1, Math.max(0, (+(location.hash.slice(1)) || 1) - 1));
  const els = [...deck.children];
  function show(i) {
    cur = Math.max(0, Math.min(N - 1, i));
    els.forEach((e, k) => e.classList.toggle('on', printAll || k === cur));
    document.getElementById('count').textContent = `${cur + 1} / ${N}`;
    if (!printAll) history.replaceState(null, '', '#' + (cur + 1));
  }
  function fit() {
    if (printAll) { deck.style.transform = 'none'; return; }
    const s = Math.min(window.innerWidth / 1280, window.innerHeight / 720);
    deck.style.transform = `scale(${s})`;
  }
  window.addEventListener('resize', fit);
  document.addEventListener('keydown', (e) => {
    if (['ArrowRight', 'PageDown', ' ', 'Enter'].includes(e.key)) { e.preventDefault(); show(cur + 1); }
    else if (['ArrowLeft', 'PageUp', 'Backspace'].includes(e.key)) { e.preventDefault(); show(cur - 1); }
    else if (e.key === 'Home') show(0); else if (e.key === 'End') show(N - 1);
    else if (e.key === 'f' || e.key === 'F') toggleFull();
    else if (e.key === 'p' || e.key === 'P') window.print();
  });
  deck.addEventListener('click', (e) => { if (!e.target.closest('a')) show(cur + (e.clientX < window.innerWidth / 3 ? -1 : 1)); });
  function toggleFull() { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); }
  document.getElementById('prev').onclick = () => show(cur - 1);
  document.getElementById('next').onclick = () => show(cur + 1);
  document.getElementById('full').onclick = toggleFull;
  document.getElementById('print').onclick = () => window.print();
  show(cur); fit();
  if (printAll) { const st = document.getElementById('stage'); st.style.position = 'static'; st.style.display = 'block'; document.body.style.background = '#fff'; }
  window.KPP_BRIEFING = { N, rows, P, PG, PDONE, alloc: allocOn.map((a) => ({ name: a.r.name, rai: a.base * 10 })), target: { rai: tRai, farmers: tN, topShare: tTop / tRai }, groups: [g1, g2, g3].map((g) => g.map((r) => r.name)), short };
})();
