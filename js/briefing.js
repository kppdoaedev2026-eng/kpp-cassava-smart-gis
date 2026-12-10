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
  const SRC_REG = `ทะเบียน/ผังแปลงเกษตรกร ณ ${regAsOf}`;

  /* ---------- ส่วนประกอบสไลด์ ---------- */
  let N = 0;
  const slides = [];
  const logo = '<img src="assets/img/logo-doae.png" alt=""><img src="assets/img/seal-kpp.png" alt="">';
  function slide(cls, kicker, title, body, src) {
    slides.push({ cls, html: `${kicker ? `<div class="kicker">${kicker}</div>` : ''}${title ? `<h1 class="t">${title}</h1>` : ''}<div class="content">${body}</div>`, src });
  }
  const seg = (v, color) => (v > 0 ? `<i style="width:${v}%;background:${color}"></i>` : '');

  /* 1 ปก */
  slides.push({ cls: 'cover', html: `
    <div class="logos">${logo}</div>
    <div class="eyebrow">ประชุมคณะกรรมการแก้ไขปัญหาโรคใบด่างมันสำปะหลังและขับเคลื่อน SANDBOX อย่างครบวงจร ครั้งที่ 3/2569</div>
    <h1>ดัชนีความเร่งด่วน<br>การจัดการโรคใบด่างมันสำปะหลัง</h1>
    <h2>เครื่องมือชี้เป้า “ท่อนพันธุ์ต้านทานควรไปที่ไหนก่อน”<br>จังหวัดกำแพงเพชร · พื้นที่นำร่อง SANDBOX ${fmt(SANDBOX.rai)} ไร่</h2>
    <div class="meta">สำนักงานเกษตรจังหวัดกำแพงเพชร · ข้อมูล ${esc(SRC_CMD)} และ${esc(SRC_REG)}</div>`, src: 'ระบบส่งเสริมและจัดการมันสำปะหลังจังหวัดกำแพงเพชร' });

  /* 2 สถานการณ์ */
  slide('', 'สถานการณ์ปัจจุบัน', `โรคใบด่างระบาด <em>${pct(P.cmdPct)}</em> ของพื้นที่ปลูก แต่มีพันธุ์ทนโรคเพียง <em>${pct(P.resistPct)}</em>`, `
    <div class="kpis">
      <div class="kpi"><span>พื้นที่ปลูกมันสำปะหลัง</span><b>${fmt(P.standing)}<small>ไร่</small></b><i>ตามรายงานสำรวจโรค</i></div>
      <div class="kpi crit"><span>พื้นที่เป็นโรคใบด่าง</span><b>${fmt(P.cmd)}<small>ไร่</small></b><i>${pct(P.cmdPct)} ของพื้นที่ปลูก</i></div>
      <div class="kpi warn"><span>ปลูกพันธุ์ต้านทาน/ทนทาน</span><b>${pct(P.resistPct)}</b><i>${fmt(P.resist)} ไร่ จากทะเบียน ${fmt(P.regPlanted)} ไร่</i></div>
      <div class="kpi crit"><span>ดัชนีความเร่งด่วน ทั้งจังหวัด</span><b>${P.cmdIndex}<small>/ 100</small></b><i>ระดับ ${lv(P.cmdLevel)}</i></div>
    </div>
    <div class="msg red">ประมาณ 1 ใน ${Math.round(1 / P.cmdPct)} ไร่เป็นโรค · ประมาณ ${Math.round(100 * PP.susOnly)} ใน 100 ไร่ปลูกพันธุ์อ่อนแอ · พันธุ์ทนโรคมีเพียง ${Math.max(1, Math.round(100 * P.resistPct))} ใน 100 ไร่</div>
    <p class="lead">ท่อนพันธุ์ต้านทานมีจำกัด (SANDBOX ปีแรก ${fmt(SANDBOX.rai)} ไร่) จึงต้องมีเกณฑ์กลางที่โปร่งใสในการตัดสินว่า <b>อำเภอใดควรได้ก่อน</b> → ดัชนีความเร่งด่วน</p>`,
    `${SRC_CMD} · ${SRC_REG}`);

  /* 3 ดัชนีคืออะไร */
  slide('', 'ดัชนีความเร่งด่วนคืออะไร', 'คะแนน 0–100 จาก 3 คำถาม · <i>ยิ่งสูง ยิ่งต้องได้พันธุ์ต้านทานก่อน</i>', `
    <div class="parts">
      <div class="part a"><div class="q">คำถามที่ 1 · เหมือนดูว่า “ไข้สูงแค่ไหน”</div><h3><span class="sw" style="background:var(--cA)"></span>โรคระบาดแล้วมากแค่ไหน</h3><div class="w">50<small>คะแนน</small></div><p>สัดส่วนพื้นที่เป็นโรคต่อพื้นที่ปลูก · ระบาดถึง 30% ได้เต็ม 50</p></div>
      <div class="part b"><div class="q">คำถามที่ 2 · “ร่างกายอ่อนแอแค่ไหน”</div><h3><span class="sw" style="background:var(--cB)"></span>ปลูกพันธุ์ที่ไม่ทนโรคมากแค่ไหน</h3><div class="w">30<small>คะแนน</small></div><p>สัดส่วนพันธุ์อ่อนแอ (พันธุ์ทั่วไปนับครึ่ง) · บอกโอกาสระบาดต่อในรอบถัดไป</p></div>
      <div class="part c"><div class="q">คำถามที่ 3 · “มีภูมิคุ้มกันหรือยัง”</div><h3><span class="sw" style="background:var(--cC)"></span>ยังขาดพันธุ์ต้านทาน/ทนทานเท่าไร</h3><div class="w">20<small>คะแนน</small></div><p>ถ้าพันธุ์ต้านทาน+ทนทานถึง 30% ของพื้นที่ ส่วนนี้เป็น 0</p></div>
    </div>
    <div class="scale">${LV_TXT.map(([k, l, r]) => `<div class="lv-${k}" style="flex:${k === 'critical' ? 41 : 20};background:var(--lv-${{ good: 'good', warning: 'warn', serious: 'high', critical: 'crit' }[k]})">${l}<small>${r} คะแนน</small></div>`).join('')}</div>
    <p class="note">ดัชนีใช้ <b>จัดลำดับพื้นที่</b> เพื่อวางท่อนพันธุ์และกำลังคน ไม่ใช่ผลวินิจฉัยโรค · คำนวณใหม่อัตโนมัติทุกครั้งที่มีรายงานสำรวจรอบใหม่</p>`,
    'ระบบส่งเสริมและจัดการมันสำปะหลังจังหวัดกำแพงเพชร · สูตรเดียวกันทุกอำเภอ');

  /* 4 วิธีคำนวณ + ตัวอย่างจริง */
  const tp = top.p;
  slide('', 'วิธีคำนวณ · ตัวอย่างจริง', `อ.${esc(top.name)} ได้ <em>${top.cmdIndex}</em> คะแนน สูงสุดของจังหวัด`, `
    <div class="formula">
      <span class="box" style="border-color:var(--cA)">50 × (ระบาด ÷ 30%)</span><span class="op">+</span>
      <span class="box" style="border-color:var(--cB)">30 × สัดส่วนพันธุ์อ่อนแอ</span><span class="op">+</span>
      <span class="box" style="border-color:var(--cC)">20 × (1 − ต้านทาน ÷ 30%)</span><span class="op">=</span>
      <span class="box res">ดัชนี 0–100</span>
    </div>
    <table class="t lft">
      <thead><tr><th>ส่วน</th><th>ข้อมูลของ อ.${esc(top.name)}</th><th>คิดเป็น</th><th>คะแนน</th></tr></thead>
      <tbody>
        <tr><td><span class="sw" style="background:var(--cA)"></span>โรคระบาด</td><td>${fmt(top.cmd)} ไร่ = ${pct(top.cmdPct)} ของพื้นที่ปลูก</td><td>${top.cmdPct >= 0.3 ? 'ถึงเพดาน 30% → เต็ม' : pct(top.cmdPct) + ' ÷ 30% × 50'}</td><td class="hl">${tp.a}</td></tr>
        <tr><td><span class="sw" style="background:var(--cB)"></span>พันธุ์อ่อนแอ</td><td>อ่อนแอ ${pct(tp.susOnly)} + ทั่วไป ${pct(tp.gen)} × ½</td><td>= ${pct(tp.sus)} × 30</td><td class="hl">${tp.b}</td></tr>
        <tr><td><span class="sw" style="background:var(--cC)"></span>ขาดพันธุ์ต้านทาน</td><td>ต้านทาน+ทนทาน ${pct(top.resistPct)}</td><td>ห่างเป้า 30% อีก ${pct(Math.max(0, 0.3 - top.resistPct))}</td><td class="hl">${tp.c}</td></tr>
        <tr class="tot"><td>รวม</td><td></td><td>ระดับ ${lv(top.cmdLevel)}</td><td class="hl">${top.cmdIndex}</td></tr>
      </tbody>
    </table>
    <p class="note">ทำไมน้ำหนัก 50 : 30 : 20 — ระบาดปัจจุบันคือความเสียหายที่เกิดแล้วและเป็นตัวชี้วัดเป้าหมายลดระบาด 30% จึงหนักสุด · พันธุ์อ่อนแอคือความเสี่ยงรอบถัดไป · การขาดพันธุ์ต้านทานคือช่องว่างที่ SANDBOX เข้าไปปิด</p>`,
    `${SRC_CMD} · ${SRC_REG}`);

  /* 5 ผลรายอำเภอ */
  const tick = (v) => `<span class="tick" style="left:${v}%"></span>`;
  slide('', 'ผลรายอำเภอ', `${crit.length} อำเภอระดับ<em>วิกฤต</em> รวมพื้นที่ระบาด ${pct(critCmd / P.cmd, 0)} ของทั้งจังหวัด`, `
    <div class="legend"><span><span class="sw" style="background:var(--cA)"></span>โรคระบาด (เต็ม 50)</span><span><span class="sw" style="background:var(--cB)"></span>พันธุ์อ่อนแอ (เต็ม 30)</span><span><span class="sw" style="background:var(--cC)"></span>ขาดพันธุ์ต้านทาน (เต็ม 20)</span><span style="color:var(--ink3)">เส้นประ = เกณฑ์ระดับ 20 / 40 / 60</span></div>
    <div class="bar-head"><span></span><div class="axis">${[0, 20, 40, 60, 80, 100].map((v) => `<span style="left:${v}%">${v}</span>`).join('')}</div><span>ดัชนี</span><span style="text-align:right">พื้นที่ระบาด (ไร่)</span></div>
    <div class="bars">${rows.map((r) => `<div class="bar-row${r.small ? ' small' : ''}"><span class="nm">${esc(r.name)}</span>
      <div class="track">${seg(r.p.a, 'var(--cA)')}${seg(r.p.b, 'var(--cB)')}${seg(r.p.c, 'var(--cC)')}${tick(20)}${tick(40)}${tick(60)}</div>
      <span class="val"><b>${r.cmdIndex ?? '–'}</b>${lv(r.cmdLevel)}</span><span class="area">${fmt(r.cmd)}</span></div>`).join('')}</div>
    <p class="note">ตัวอักษรสีจาง = อำเภอที่มีพื้นที่ปลูกในทะเบียนไม่ถึง ${fmt(SMALL_RAI)} ไร่ ดัชนีขึ้นลงง่ายเมื่อข้อมูลเปลี่ยนเล็กน้อย จึงไม่ใช้จัดลำดับหลัก</p>`,
    `${SRC_CMD} · ${SRC_REG}`);

  /* 6 จัดกลุ่มลำดับความสำคัญ: ดัชนี (ความรุนแรง) + พื้นที่ระบาด (ปริมาณงาน) */
  const g1 = big.filter((r) => r.cmdLevel.key === 'critical' && (r.cmd || 0) >= BIG_CMD);
  const g2 = big.filter((r) => !g1.includes(r) && (r.cmdLevel.key === 'critical' || (r.cmd || 0) >= BIG_CMD));
  const g3 = rows.filter((r) => !g1.includes(r) && !g2.includes(r));
  const sumCmd = (a) => a.reduce((s, r) => s + (r.cmd || 0), 0);
  const li = (r, extra) => `<li><b>${esc(r.name)}</b><span>ดัชนี ${r.cmdIndex ?? '–'} · ระบาด ${fmt(r.cmd)} ไร่${extra ? '<br>' + extra : ''}</span></li>`;
  const g3note = (r) => (r.p.susOnly >= 0.3 ? `พันธุ์อ่อนแอ ${pct(r.p.susOnly, 0)} → ป้องกันก่อนระบาด` : '');
  const g3s = g3.filter((r) => r.small), g3b = g3.filter((r) => !r.small);
  slide('', 'จัดลำดับความสำคัญ', 'ดัชนีบอก “รุนแรงแค่ไหน” พื้นที่ระบาดบอก “งานมากแค่ไหน” — <i>ใช้คู่กัน</i>', `
    <div class="groups">
      <div class="grp g1"><h3><span class="n">1</span>เร่งด่วนสูงสุด</h3><p class="why">ระดับวิกฤต และระบาดตั้งแต่ ${fmt(BIG_CMD)} ไร่</p><ul>${g1.map((r) => li(r)).join('')}</ul><div class="sum">รวมระบาด ${fmt(sumCmd(g1))} ไร่ (${pct(sumCmd(g1) / P.cmd, 0)})</div></div>
      <div class="grp g2"><h3><span class="n">2</span>เร่งด่วน</h3><p class="why">วิกฤตแต่พื้นที่เล็ก หรือ ระบาดมากแต่ดัชนียังไม่ถึงวิกฤต</p><ul>${g2.map((r) => li(r)).join('')}</ul><div class="sum">รวมระบาด ${fmt(sumCmd(g2))} ไร่ (${pct(sumCmd(g2) / P.cmd, 0)})</div></div>
      <div class="grp g3"><h3><span class="n">3</span>ป้องกัน / เฝ้าระวัง</h3><p class="why">ระบาดน้อย ใช้มาตรการกันโรคเข้า</p><ul>${g3b.map((r) => li(r, g3note(r))).join('')}${g3s.length ? `<li><b style="font-weight:600">พื้นที่ปลูกน้อย</b><span>${g3s.map((r) => esc(r.name)).join(' · ')}<br>ระบาดรวม ${fmt(sumCmd(g3s))} ไร่</span></li>` : ''}</ul><div class="sum">รวมระบาด ${fmt(sumCmd(g3))} ไร่ (${pct(sumCmd(g3) / P.cmd, 0)})</div></div>
    </div>`,
    `${SRC_CMD} · ${SRC_REG}`);

  /* 7 ช่องว่างเป้าหมาย 30% กับกำลังของ SANDBOX */
  const sbCum = SANDBOX.years.reduce((s, [, r]) => s + r, 0);
  const need = PG ? PG.replant : 0;
  const w = (v) => Math.max(0, Math.min(100, (100 * v) / need)).toFixed(2);
  const short = Math.max(0, need - PDONE - sbCum);
  slide('', 'เป้าหมายลดพื้นที่ระบาด 30%', `ต้องเปลี่ยนพันธุ์ <em>${fmt(need)}</em> ไร่ · SANDBOX ถึงปี ${SANDBOX.years[SANDBOX.years.length - 1][0]} ปิดได้ราว <i>${pct((PDONE + sbCum) / need, 0)}</i>`, `
    <div class="gap-wrap">
      <div class="gap-row"><span class="lb">ต้องเปลี่ยนพันธุ์ทั้งหมด<small>ระบาด ${fmt(PG.now)} → เป้า ≤ ${fmt(PG.target)} ไร่</small></span><div class="tr"><i style="width:100%;background:#fecaca"></i></div><span class="v">${fmt(need)} ไร่<small>100%</small></span></div>
      <div class="gap-row"><span class="lb">ส่งเสริมแล้ว<small>แจกพันธุ์ + แปลงส่งเสริม (ตัดซ้ำ)</small></span><div class="tr"><i style="width:${w(PDONE)}%;background:var(--brand)"></i></div><span class="v">${fmt(PDONE)} ไร่<small>${pct(PDONE / need)}</small></span></div>
      ${SANDBOX.years.map(([y, r], i) => { const cum = SANDBOX.years.slice(0, i + 1).reduce((s, [, x]) => s + x, 0); return `<div class="gap-row"><span class="lb">SANDBOX ปี ${y}<small>${i ? 'ขยายผล 1 : 4 ผ่านธนาคารท่อนพันธุ์' : 'ท่อนพันธุ์อิทธิจากกรมวิชาการเกษตร'}</small></span><div class="tr"><i style="width:${w(PDONE)}%;background:var(--brand)"></i><i style="width:${w(cum - r)}%;background:#6ee7b7"></i><i style="width:${w(r)}%;background:#10b981"></i></div><span class="v">${fmt(r)} ไร่<small>สะสม ${pct((PDONE + cum) / need, 0)}</small></span></div>`; }).join('')}
    </div>
    <div class="msg">${short > 0 ? `ถึงปี ${SANDBOX.years[SANDBOX.years.length - 1][0]} ถ้าใช้ SANDBOX อย่างเดียว ยังขาดอีกประมาณ <b>${fmt(Math.round(short / 100) * 100)} ไร่</b> (≈ ${U.fmtCompact(short * SANDBOX.stalksPerRai)} ลำ) — ดัชนีช่วยให้ท่อนพันธุ์ทุกล็อตลงพื้นที่ที่ลดระบาดได้มากที่สุดก่อน` : 'SANDBOX ร่วมกับที่ส่งเสริมแล้วเพียงพอต่อเป้าหมายภายในปีสุดท้ายของแผน'}</div>`,
    `${SRC_CMD} · ขยายผล 1 : 4 ตามมติครั้งที่ 2/2569 · สมมติฐาน: ปลูกพันธุ์ทนโรคแทน 1 ไร่ ลดระบาด 1 ไร่`);

  /* 8 ข้อเสนอการวาง SANDBOX 500 ไร่ */
  const elig = big.filter((r) => (r.cmdLevel.key === 'critical' || r.cmdLevel.key === 'serious') && r.g && r.g.replant > 0);
  const wt = (r) => r.g.replant * r.cmdIndex;   // ขนาดงาน × ความรุนแรง
  const wsum = elig.reduce((s, r) => s + wt(r), 0);
  const alloc = elig.map((r) => { const x = (SANDBOX.rai * wt(r)) / wsum / 10; return { r, base: Math.floor(x), rem: x - Math.floor(x) }; });
  let left = SANDBOX.rai / 10 - alloc.reduce((s, a) => s + a.base, 0);
  alloc.slice().sort((a, b) => b.rem - a.rem).forEach((a) => { if (left > 0) { a.base++; left--; } });
  alloc.sort((a, b) => b.base - a.base);
  const allocOn = alloc.filter((a) => a.base > 0);
  slide('', 'ทางเลือกการวาง SANDBOX ปีแรก (เพื่อพิจารณา)', `กระจาย ${fmt(SANDBOX.rai)} ไร่ ตาม <i>ขนาดงาน × ความรุนแรง</i> ของอำเภอระดับวิกฤต/สูง`, `
    <table class="t">
      <thead><tr><th>อำเภอ</th><th>ดัชนี</th><th>ต้องเปลี่ยนพันธุ์ (ไร่)</th><th>น้ำหนัก (ไร่ × ดัชนี)</th><th>SANDBOX (ไร่)</th><th>เกษตรกร อย่างน้อย (ราย)</th><th>ท่อนพันธุ์ (ลำ)</th></tr></thead>
      <tbody>${allocOn.map(({ r, base }) => `<tr><td><b>${esc(r.name)}</b></td><td>${r.cmdIndex} ${lv(r.cmdLevel)}</td><td>${fmt(r.g.replant)}</td><td>${pct(wt(r) / wsum, 0)}</td><td class="hl">${fmt(base * 10)}</td><td>${fmt(Math.ceil((base * 10) / SANDBOX.maxRaiPerFarmer))}</td><td>${fmt(base * 10 * SANDBOX.stalksPerRai)}</td></tr>`).join('')}
        <tr class="tot"><td>รวม</td><td></td><td>${fmt(allocOn.reduce((s, a) => s + a.r.g.replant, 0))}</td><td>100%</td><td class="hl">${fmt(SANDBOX.rai)}</td><td>${fmt(allocOn.reduce((s, a) => s + Math.ceil((a.base * 10) / SANDBOX.maxRaiPerFarmer), 0))}</td><td>${fmt(SANDBOX.rai * SANDBOX.stalksPerRai)}</td></tr></tbody>
    </table>
    <p class="note">น้ำหนัก = พื้นที่ที่ต้องเปลี่ยนพันธุ์ × ดัชนี (อำเภอใหญ่และรุนแรงได้มาก) · เงื่อนไขตามมติครั้งที่ 2/2569: เกษตรกรมีระบบน้ำ รายละไม่เกิน ${SANDBOX.maxRaiPerFarmer} ไร่ ไร่ละ ${fmt(SANDBOX.stalksPerRai)} ลำ ห้ามเก็บเกี่ยวก่อน 8 เดือน คืนท่อนพันธุ์ 50% เข้าธนาคารท่อนพันธุ์ · ตัวเลขนี้เป็นกรอบตั้งต้น ปรับได้ตามรายชื่อเกษตรกรที่พร้อมจริง (วาระ 3.1) · ปัดเป็นหลักสิบไร่</p>`,
    `${SRC_CMD} · ${SANDBOX.src}`);

  /* 9 ดัชนีลดลงได้อย่างไร / ใช้ติดตามผล */
  slide('', 'ใช้ติดตามผล', `ดัชนีลดลงได้ 3 ทาง — <i>ทุกทางวัดผลได้ในระบบทุกรอบรายงาน</i>`, `
    <div class="steps">
      <div class="step" style="border-top:6px solid var(--cA)"><b>ลดการระบาด (ส่วน 50 คะแนน)</b><p>ถอน/ทำลายต้นเป็นโรค ควบคุมแมลงหวี่ขาว งดเคลื่อนย้ายท่อนพันธุ์จากแปลงเป็นโรค · ระบาดลดลงทุก 6 จุดเปอร์เซ็นต์ = ดัชนีลด 10 คะแนน</p></div>
      <div class="step" style="border-top:6px solid var(--cB)"><b>เลิกพันธุ์อ่อนแอ (ส่วน 30 คะแนน)</b><p>รอบปลูกใหม่เปลี่ยนจากพันธุ์อ่อนแอเป็นพันธุ์ต้านทาน/ทนทาน · เปลี่ยนได้ทุก 10% ของพื้นที่ = ลด 3 คะแนน</p></div>
      <div class="step" style="border-top:6px solid var(--cC)"><b>เพิ่มพันธุ์ต้านทานให้ถึง 30% (ส่วน 20 คะแนน)</b><p>ส่วนนี้ลดเป็น 0 เมื่อพันธุ์ต้านทาน+ทนทานถึง 30% · เพิ่มทุก 3 จุดเปอร์เซ็นต์ = ลด 2 คะแนน</p></div>
    </div>
    <div class="msg">ตัวอย่าง อ.${esc(top.name)} (${top.cmdIndex} คะแนน): ถ้าพันธุ์ต้านทาน/ทนทานเพิ่มจาก ${pct(top.resistPct)} เป็น 30% ดัชนีลดทันทีอย่างน้อย <b>${tp.c} คะแนน</b> และลดเพิ่มอีกเมื่อพันธุ์อ่อนแอลดลงและการระบาดลดตาม</div>
    <p class="note">เป้าหมายติดตาม: อำเภอระดับวิกฤตลดลงเป็นระดับสูงภายในรอบการปลูกถัดไป · ระบบแสดงดัชนีล่าสุดในแท็บ “การจัดการโรคใบด่าง” และแผนที่</p>`,
    'ระบบส่งเสริมและจัดการมันสำปะหลังจังหวัดกำแพงเพชร');

  /* 10 ความน่าเชื่อถือและข้อจำกัดของข้อมูล */
  const cov = P.regPlanted && P.standing ? P.regPlanted / P.standing : null;
  slide('', 'ความน่าเชื่อถือของข้อมูล', 'รู้ข้อจำกัด และมีวิธีจัดการทุกข้อ', `
    <ul class="limits">
      <li><b>รายงานระบาดมีระดับอำเภอ ${hist.length} รอบ</b>รอบล่าสุด ${thDate(asOf, true)} · ยังไม่มีรายตำบล → เสนอให้อำเภอรายงานรายตำบลทุกเดือน เพื่อชี้เป้าละเอียดถึงตำบล</li>
      <li><b>ข้อมูลพันธุ์จากทะเบียนเกษตรกร ${cov ? pct(cov, 0) : '–'} ของพื้นที่ปลูก</b>ใช้เป็น “สัดส่วน” ไม่ใช่ยอดรวม จึงเทียบระหว่างอำเภอได้ · สัดส่วนจะแม่นขึ้นเมื่อขึ้นทะเบียนครบ</li>
      <li><b>อำเภอพื้นที่ปลูกน้อย</b>${rows.filter((r) => r.small).map((r) => esc(r.name)).join(' ')} ปลูกในทะเบียนไม่ถึง ${fmt(SMALL_RAI)} ไร่ ดัชนีแกว่งง่าย → แสดงแต่ไม่ใช้จัดลำดับหลัก</li>
      <li><b>ดัชนีเป็นเครื่องมือจัดลำดับ ไม่ใช่ผลตรวจโรค</b>การยืนยันโรครายแปลงยังใช้การตรวจแปลง/ชุดตรวจ Strip Test ตามแผนงานปี 2571 และเชื่อมพิกัดแปลงกับ Agri-Map</li>
    </ul>
    <p class="note">สูตร น้ำหนัก และเกณฑ์เปิดเผยในระบบ (ปุ่ม ⓘ ข้างตัวเลข) ทุกอำเภอใช้สูตรเดียวกัน คำนวณซ้ำได้จากข้อมูลต้นทาง</p>`,
    `${SRC_CMD} · ${SRC_REG}`);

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
    <h2>ดูดัชนีล่าสุดรายอำเภอได้ตลอดเวลา<br><b>kppdoaedev2026-eng.github.io/kpp-cassava-smart-gis</b> → แท็บ “การจัดการโรคใบด่าง”</h2>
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
  window.KPP_BRIEFING = { N, rows, P, PG, PDONE, alloc: allocOn.map((a) => ({ name: a.r.name, rai: a.base * 10 })), groups: [g1, g2, g3].map((g) => g.map((r) => r.name)), short };
})();
