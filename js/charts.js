KPP.Charts = (function () {
  const U = KPP.U, C = KPP.CONFIG, DA = KPP.Data;
  const charts = {};
  const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  const dark = () => document.documentElement.getAttribute('data-theme') === 'dark';
  // ชุดสีที่ผ่านการตรวจ (validate_palette.js): น้ำเงิน=พื้นที่ปลูก เขียว=ต้านทาน เขียวลายเฉียง=ทนทาน แดง=ระบาด
  const PAL = () => (dark() ? { planted: '#3987e5', green: '#0ca30c', red: '#e66767', s1: '#3987e5', s2: '#d95926', s3: '#199e70' }
    : { planted: '#2a78d6', green: '#008300', red: '#e34948', s1: '#2a78d6', s2: '#eb6834', s3: '#1baf7a' });

  function hatch(color) {
    const c = document.createElement('canvas'); c.width = c.height = 8;
    const g = c.getContext('2d');
    g.fillStyle = dark() ? 'rgba(12,163,12,.18)' : 'rgba(0,131,0,.14)'; g.fillRect(0, 0, 8, 8);
    g.strokeStyle = color; g.lineWidth = 2.2;
    g.beginPath(); g.moveTo(0, 8); g.lineTo(8, 0); g.moveTo(-2, 2); g.lineTo(2, -2); g.moveTo(6, 10); g.lineTo(10, 6); g.stroke();
    return g.createPattern(c, 'repeat');
  }
  const hatchSw = (color) => `<i class="sw" style="background:repeating-linear-gradient(45deg, ${color} 0 2px, transparent 2px 4px);border:1px solid ${color}"></i>`;

  function baseOpts() {
    const text = css('--text-2'), grid = css('--border');
    Chart.defaults.font.family = 'Prompt, Sarabun, sans-serif';
    Chart.defaults.color = text;
    return {
      responsive: true, maintainAspectRatio: false, animation: { duration: 300 },
      interaction: { mode: 'nearest', intersect: true },
      plugins: {
        legend: { display: false },
        tooltip: { backgroundColor: css('--surface'), titleColor: css('--text'), bodyColor: css('--text-2'), borderColor: css('--border-strong'), borderWidth: 1, padding: 10, boxPadding: 4, usePointStyle: true }
      },
      scales: {
        x: { grid: { color: grid, drawTicks: false }, border: { display: false }, ticks: { color: text, font: { size: 11 } } },
        y: { grid: { color: grid, drawTicks: false }, border: { display: false }, ticks: { color: text, font: { size: 11 } } }
      }
    };
  }
  function make(id, cfg) {
    if (charts[id]) { charts[id].destroy(); delete charts[id]; }
    const el = document.getElementById(id);
    if (!el) return null;
    charts[id] = new Chart(el, cfg);
    return charts[id];
  }
  function destroyAll() { Object.keys(charts).forEach((k) => { charts[k].destroy(); delete charts[k]; }); }
  const legendHtml = (items) => items.map(([c, l]) => `<span>${c.startsWith('<') ? c : `<i class="sw" style="background:${c}"></i>`}${l}</span>`).join('');
  const setHtml = (id, h) => { const e = document.getElementById(id); if (e) e.innerHTML = h; };
  const hBar = (o) => { o.indexAxis = 'y'; o.interaction = { mode: 'index', intersect: false, axis: 'y' }; o.scales.x.ticks.callback = (v) => U.fmtCompact(v); o.scales.x.ticks.maxRotation = 0; o.scales.x.ticks.maxTicksLimit = 6; o.scales.y.grid.display = false; return o; };
  const clickUnit = (S, list) => (e, els) => {
    if (!els.length) return;
    const u = list[els[0].index];
    if (u.code.length === 6) KPP.App.selectTambon(u.code); else KPP.App.selectDistrict(u.code);
  };
  const pointer = (e, els) => { e.native.target.style.cursor = els.length ? 'pointer' : 'default'; };
  const unitsFor = (S, top = 16) => (S.district ? DA.byTambon(S.year, S.district) : DA.byDistrict(S.year))
    .filter((u) => U.isNum(u.planted) && u.planted > 0).sort((a, b) => b.planted - a.planted).slice(0, top);

  /* ================= Overview ================= */
  function overview(S) {
    const units = unitsFor(S, 11);
    const P = PAL();
    setHtml('cmpLegend', legendHtml([[P.planted, 'พื้นที่ปลูก (ทะเบียน)'], [P.green, 'ต้านทาน+ทนทาน'], [P.red, 'ระบาดใบด่าง (รายงานรายอำเภอ)']]));
    const o = hBar(baseOpts());
    o.plugins.tooltip.callbacks = { label: (ctx) => ` ${ctx.dataset.label}: ${U.fmt(ctx.raw)} ไร่`, afterBody: (it) => { const u = units[it[0].dataIndex]; return [`ระบาด ${U.pct(u.cmdPct)} · ต้านทาน+ทนทาน ${U.pct(u.resistPct)}`, 'คลิกเพื่อเจาะลึก']; } };
    o.onClick = clickUnit(S, units); o.onHover = pointer;
    const ds = (label, data, color) => ({ label, data, backgroundColor: color, borderRadius: 4, borderSkipped: 'start', barPercentage: 0.86, categoryPercentage: 0.8, borderColor: css('--surface'), borderWidth: { top: 1, bottom: 1 }, minBarLength: 2 });
    make('chCompare', { type: 'bar', data: { labels: units.map((u) => u.name), datasets: [ds('พื้นที่ปลูก', units.map((u) => u.planted), P.planted), ds('ต้านทาน+ทนทาน', units.map((u) => u.resist), P.green), ds('ระบาดใบด่าง', units.map((u) => u.cmd), P.red)] }, options: o });
    cmdAge(S, 'chDonut'); varietyClasses(S, 'chVariety', 'varLegend'); trend(S);
  }

  const AGES = [['lt3', '< 3 เดือน'], ['m3_5', '3–5 เดือน'], ['m6_8', '6–8 เดือน'], ['gt8', '> 8 เดือน']];
  const AGECOL = ['#fdd49e', '#fc8d59', '#d7301f', '#7f0000'];
  /** พื้นที่ระบาดใบด่างตามอายุพืช (รายงานจริง) ของจังหวัด/อำเภอที่เลือก */
  function cmdAge(S, id) {
    const rep = DA.D.rep.cmd;
    if (!rep) return;
    const r = S.district ? rep.districts[S.district] : rep.province;
    if (!r) return;
    setHtml('ageSub', (S.district ? 'อ.' + DA.D.dByCode[S.district].name : 'ทั้งจังหวัด') + ' · ' + rep.period.replace(/วัน\S+ที่ /g, ''));
    setHtml('ageLegend', legendHtml([[AGECOL[2], 'พื้นที่ระบาด'], ['#cbd5e1', 'พื้นที่ปลูกไม่พบการระบาด']]));
    const o = hBar(baseOpts());
    o.scales.x.stacked = true; o.scales.y.stacked = true;
    o.plugins.tooltip.callbacks = {
      label: (ctx) => ` ${ctx.dataset.label}: ${U.fmt(ctx.raw)} ไร่`,
      afterBody: (it) => { const k = AGES[it[0].dataIndex][0]; return [`ระบาด ${U.pct(U.safeDiv(r.now[k].rai, r.standing[k].rai))} ของพื้นที่ปลูกช่วงอายุนี้`, `เกษตรกรได้รับผลกระทบ ${U.fmt(r.now[k].farmers)} ราย`]; }
    };
    make(id, { type: 'bar', data: { labels: AGES.map((x) => x[1]), datasets: [
      { label: 'พื้นที่ระบาด', data: AGES.map((x) => r.now[x[0]].rai), backgroundColor: AGECOL[2], borderColor: css('--surface'), borderWidth: { right: 2 }, barPercentage: 0.72 },
      { label: 'พื้นที่ปลูกไม่พบการระบาด', data: AGES.map((x) => Math.max(0, r.standing[x[0]].rai - r.now[x[0]].rai)), backgroundColor: dark() ? '#334766' : '#cbd5e1', barPercentage: 0.72 }
    ] }, options: o });
  }

  /** แนวโน้มการระบาดตามรอบรายงาน (ทุก 2 สัปดาห์ / รายเดือน) */
  function cmdHistory(S) {
    const h = DA.D.rep.cmd_history || [];
    const pick = (x) => (S.district ? x.districts[S.district] : x);
    const pts = h.map((x) => { const v = pick(x); return v ? { end: x.end, cmd: v.cmd, pct: v.standing ? (100 * v.cmd) / v.standing : null, farmers: v.farmers } : null; }).filter(Boolean);
    setHtml('histNote', (S.district ? 'อ.' + DA.D.dByCode[S.district].name : 'ทั้งจังหวัด') + ` · ${pts.length} รอบรายงาน` + (pts.length < 2 ? ' — กราฟแนวโน้มจะแสดงเมื่อมีรายงานตั้งแต่ 2 รอบขึ้นไป' : ''));
    const o = baseOpts(); o.interaction = { mode: 'index', intersect: false };
    o.scales.y.ticks.callback = (v) => U.fmt(v, 0) + '%'; o.scales.y.beginAtZero = true; o.scales.x.grid.display = false;
    o.plugins.tooltip.callbacks = { label: (ctx) => { const p = pts[ctx.dataIndex]; return ` ${U.fmt(p.pct, 1)}% · ${U.fmt(p.cmd)} ไร่ · ${U.fmt(p.farmers)} ราย`; } };
    const lab = (d) => new Date(d).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit' });
    make('chCmdHist', { type: 'line', data: { labels: pts.map((p) => lab(p.end)), datasets: [{ data: pts.map((p) => p.pct), borderColor: PAL().red, backgroundColor: PAL().red, borderWidth: 2, pointRadius: 5, pointHoverRadius: 7, tension: 0.25 }] }, options: o });
  }

  /** เส้นแนวโน้ม: ข้อมูลจริงย้อนหลัง (พื้นหลังเทา) → ปัจจุบัน → คาดการณ์ (เส้นประ = หลังแผน SANDBOX) */
  function cmdPath(p) {
    if (!p) return;
    const c = PAL(), gray = css('--text-3') || '#94a3b8';
    const lastPlan = p.pts.map((x) => x.kind).lastIndexOf('plan');
    const dash = (ctx) => (ctx.p1DataIndex > lastPlan ? [6, 5] : undefined);
    const histN = p.nowIdx;
    setHtml('pathLegend', legendHtml([[c.red, 'พื้นที่ระบาด (จริง → คาดการณ์)'], [c.green, 'พื้นที่พันธุ์ต้านทาน/ทนทาน (จริง → คาดการณ์)'], [gray, `เป้าหมาย ≤ ${U.fmt(p.target)} ไร่`], ['<i class="sw" style="background:none;border-top:2px dashed ' + gray + ';height:0"></i>', 'หลังแผน SANDBOX (ขยายผลต่อ)']]));
    const o = baseOpts(); o.interaction = { mode: 'index', intersect: false };
    o.scales.y.beginAtZero = true; o.scales.y.ticks.callback = (v) => U.fmtCompact(v); o.scales.x.grid.display = false;
    o.plugins.tooltip.callbacks = { title: (it) => { const x = p.pts[it[0].dataIndex]; return `${x.year} · ${x.kind === 'hist' ? 'ข้อมูลจริง' : x.kind === 'now' ? 'ปัจจุบัน' : 'คาดการณ์'}`; },
      afterBody: (it) => { const x = p.pts[it[0].dataIndex]; return x.kind === 'hist' ? (x.incomplete ? ['ข้อมูลผังแปลงปีนี้ไม่ครบ'] : [`สัดส่วน ${U.pct(x.share, 1)} ของพื้นที่ปลูก`]) : x.kind === 'now' ? [`ส่งเสริมแล้ว ${U.fmt(x.cum)} ไร่`] : [`สะสมปีก่อน ${U.fmt(x.prevCum)} + กระจายปีนี้ ${U.fmt(x.plant)} = ${U.fmt(x.cum)} ไร่`]; },
      label: (ctx) => (ctx.raw == null ? null : ` ${ctx.dataset.label}: ${U.fmt(ctx.raw)} ไร่`) };
    // พื้นหลังช่วงข้อมูลจริง
    const band = { id: 'histBand', beforeDraw(ch) { if (histN < 1) return; const xs = ch.scales.x, a = ch.chartArea, x1 = (xs.getPixelForValue(histN - 1) + xs.getPixelForValue(histN)) / 2, cx = ch.ctx;
      cx.save(); cx.fillStyle = dark() ? 'rgba(148,163,184,.10)' : 'rgba(100,116,139,.08)'; cx.fillRect(a.left, a.top, x1 - a.left, a.bottom - a.top);
      cx.fillStyle = gray; cx.font = '12px sans-serif'; cx.fillText('ข้อมูลจริง', a.left + 6, a.top + 14); cx.fillText('คาดการณ์ →', x1 + 6, a.top + 14); cx.restore(); } };
    make('chCmdPath', { type: 'line', plugins: [band], data: { labels: p.pts.map((x) => String(x.year)), datasets: [
      { label: 'พื้นที่ระบาด', data: p.pts.map((x) => x.cmd), borderColor: c.red, backgroundColor: c.red, borderWidth: 3, pointRadius: 5, tension: 0.2, segment: { borderDash: dash } },
      { label: 'พันธุ์ต้านทาน/ทนทาน', data: p.pts.map((x) => x.resist), borderColor: c.green, backgroundColor: c.green + '22', fill: true, spanGaps: true, borderWidth: 3, pointRadius: 5, tension: 0.2, segment: { borderDash: dash } },
      { label: 'เป้าหมาย', data: p.pts.map(() => p.target), borderColor: gray, borderDash: [4, 4], borderWidth: 2, pointRadius: 0 }
    ] }, options: o });
  }

  /** พื้นที่ระบาดรายอำเภอ แยกช่วงอายุพืช (รายงานจริง) */
  function cmdAgeStack(S) {
    const rep = DA.D.rep.cmd;
    if (!rep) return;
    const rows = Object.entries(rep.districts).map(([c, r]) => ({ code: c, name: DA.D.dByCode[c].name, r })).filter((x) => x.r.standing.total.rai > 0)
      .sort((a, b) => b.r.now.total.rai - a.r.now.total.rai);
    setHtml('ageStackLegend', legendHtml(AGES.map((x, i) => [AGECOL[i], 'อายุ ' + x[1]])));
    const o = hBar(baseOpts());
    o.scales.x.stacked = true; o.scales.y.stacked = true;
    o.plugins.tooltip.callbacks = { label: (ctx) => ` ${ctx.dataset.label}: ${U.fmt(ctx.raw)} ไร่`, footer: (it) => { const x = rows[it[0].dataIndex].r; return `รวม ${U.fmt(x.now.total.rai)} ไร่ (${U.pct(U.safeDiv(x.now.total.rai, x.standing.total.rai))} ของพื้นที่ปลูก) · ${U.fmt(x.now.total.farmers)} ราย`; } };
    o.onClick = (e, els) => { if (els.length) KPP.App.selectDistrict(rows[els[0].index].code); }; o.onHover = pointer;
    make('chAgeStack', { type: 'bar', data: { labels: rows.map((x) => (S.district === x.code ? '▶ ' : '') + x.name), datasets: AGES.map((a, i) => ({ label: 'อายุ ' + a[1], data: rows.map((x) => x.r.now[a[0]].rai), backgroundColor: AGECOL[i], borderColor: css('--surface'), borderWidth: { right: 2 }, barPercentage: 0.78 })) }, options: o });
  }

  /** สัดส่วน 4 กลุ่มพันธุ์ของพื้นที่ที่เลือก (แท่งพันธุ์ เรียงตามพื้นที่ สีตามกลุ่ม) */
  function varietyClasses(S, id, legendId) {
    const all = DA.varietyBreakdown({ district: S.district, tambon: S.tambon });
    const top = all.slice(0, 9);
    const rest = all.slice(9);
    if (rest.length) top.push({ name: `อื่นๆ (${rest.length} พันธุ์)`, rai: rest.reduce((s, x) => s + x.rai, 0), cls: 'general' });
    const total = all.reduce((s, x) => s + x.rai, 0);
    const col = Object.fromEntries(C.VARIETY_CLASSES.map((v) => [v.key, v.color]));
    setHtml(legendId, legendHtml(C.VARIETY_CLASSES.map((v) => [v.color, v.label])));
    const o = hBar(baseOpts());
    o.scales.y.ticks.font = { size: 10 };
    o.plugins.tooltip.callbacks = { label: (ctx) => ` ${U.fmt(ctx.raw)} ไร่ (${U.pct(U.safeDiv(ctx.raw, total))}) · ${C.VARIETY_CLASSES.find((v) => v.key === top[ctx.dataIndex].cls).label}` };
    make(id, { type: 'bar', data: { labels: top.map((x) => x.name.replace(/^พันธุ์\s*|^มันสำปะหลัง/g, '')), datasets: [{ data: top.map((x) => x.rai), backgroundColor: top.map((x) => col[x.cls]), borderRadius: 4, borderSkipped: 'start', barPercentage: 0.82, minBarLength: 2 }] }, options: o });
  }

  function trend(S) {
    const f = { district: S.district, tambon: S.tambon };
    const t = DA.trend(f);
    const scope = S.tambon ? 'ต.' + DA.D.tambons[S.tambon].name : S.district ? 'อ.' + DA.D.dByCode[S.district].name : 'ทั้งจังหวัด';
    setHtml('trendSub', scope + ' · รายฤดู · ช่องว่าง = ไม่มีข้อมูล · จุดกลวง = ทะเบียนเกษตรกร (คนละนิยาม ไม่ต่อเส้น)');
    const labels = t.map((x) => x.season);
    const srcOf = (x, k) => (C.SOURCES[x.src[k]] || {}).label || '–';
    // สถิติทางการกับทะเบียนเป็นคนละชุดข้อมูล: แยก dataset และไม่เชื่อมข้ามช่องว่าง (spanGaps: false)
    const line = (data, color, label, reg) => ({ label, data, borderColor: color, backgroundColor: reg ? css('--surface') : color, borderWidth: 2, tension: 0.25,
      pointRadius: reg ? 6 : 3, pointHoverRadius: 7, pointBorderColor: color, pointBorderWidth: 2, spanGaps: false, showLine: !reg });
    const pick = (k, kind) => t.map((x) => (x.kind === kind && U.isNum(x[k]) ? x[k] : null));
    const o1 = baseOpts(); o1.interaction = { mode: 'index', intersect: false };
    o1.plugins.tooltip.callbacks = { label: (ctx) => (ctx.raw == null ? null : ` ${U.fmt(ctx.raw)} กก./ไร่`), afterLabel: (ctx) => `แหล่ง: ${srcOf(t[ctx.dataIndex], 'prod')}` };
    o1.scales.y.ticks.callback = (v) => U.fmt(v); o1.scales.x.grid.display = false;
    make('chTrendYield', { type: 'line', data: { labels, datasets: [line(pick('yield', 'official'), css('--brand'), 'ผลผลิตเฉลี่ย (สถิติทางการ)')] }, options: o1 });
    const o2 = baseOpts(); o2.interaction = { mode: 'index', intersect: false };
    o2.plugins.tooltip.callbacks = { label: (ctx) => (ctx.raw == null ? null : ` ${ctx.dataset.label}: ${U.fmt(ctx.raw)} ไร่`), afterLabel: (ctx) => `แหล่ง: ${srcOf(t[ctx.dataIndex], 'area')}` };
    o2.scales.y.ticks.callback = (v) => U.fmtCompact(v); o2.scales.y.beginAtZero = true; o2.scales.x.grid.display = false;
    make('chTrendCmd', { type: 'line', data: { labels, datasets: [line(pick('planted', 'official'), PAL().planted, 'พื้นที่ปลูก (สถิติทางการ)'), line(pick('planted', 'registry'), PAL().planted, 'พื้นที่ขึ้นทะเบียน', true)] }, options: o2 });
  }

  /* ================= CMD management ================= */
  function cmdCompare(S, mode) {
    const units = unitsFor(S, S.district ? 16 : 11);
    const P = PAL();
    const pct = mode === 'pct';
    setHtml('cmdLegend', legendHtml([...(pct ? [] : [[P.planted, 'พื้นที่ปลูก']]), [P.green, 'พันธุ์ต้านทาน'], [hatchSw(P.green), 'พันธุ์ทนทาน'], [P.red, 'พื้นที่ระบาดใบด่าง']]));
    units.forEach((u) => { u.base = u.standing || u.planted; });
    const val = (u, k) => (pct ? (U.isNum(u[k]) && u.base ? (u[k] / (k === 'cmd' ? u.base : u.planted)) * 100 : null) : u[k]);
    const ds = (label, key, color, border) => ({ label, data: units.map((u) => val(u, key)), backgroundColor: color, borderColor: border || css('--surface'), borderWidth: border ? 1.2 : { top: 1, bottom: 1 }, borderRadius: 4, borderSkipped: 'start', barPercentage: 0.9, categoryPercentage: 0.82, minBarLength: 2 });
    const sets = [];
    if (!pct) sets.push(ds('พื้นที่ปลูก', 'base', P.planted));
    sets.push(ds('พันธุ์ต้านทาน', 'resistant', P.green), ds('พันธุ์ทนทาน', 'tolerant', hatch(P.green), P.green), ds('พื้นที่ระบาดใบด่าง', 'cmd', P.red));
    const o = hBar(baseOpts());
    if (pct) o.scales.x.ticks.callback = (v) => U.fmt(v, 0) + '%';
    o.plugins.tooltip.callbacks = {
      label: (ctx) => ` ${ctx.dataset.label}: ${pct ? U.fmt(ctx.raw, 2) + '%' : U.fmt(ctx.raw) + ' ไร่'}`,
      afterBody: (it) => { const u = units[it[0].dataIndex]; return [`ดัชนีการจัดการ ${u.cmdIndex ?? '–'} (${u.cmdLevel.label})`, 'คลิกเพื่อเจาะลึก']; }
    };
    o.onClick = clickUnit(S, units); o.onHover = pointer;
    make('chCmdCompare', { type: 'bar', data: { labels: units.map((u) => u.name), datasets: sets }, options: o });
  }

  function cmdVarietyStack(S) {
    const units = unitsFor(S, S.district ? 16 : 11);
    setHtml('cmdVarLegend', legendHtml(C.VARIETY_CLASSES.map((v) => [v.color, v.label])));
    const o = hBar(baseOpts());
    o.scales.x.stacked = true; o.scales.y.stacked = true; o.scales.x.max = 100;
    o.scales.x.ticks.callback = (v) => v + '%';
    o.plugins.tooltip.callbacks = { label: (ctx) => ` ${ctx.dataset.label}: ${U.fmt(ctx.raw, 1)}% (${U.fmt(units[ctx.dataIndex][C.VARIETY_CLASSES[ctx.datasetIndex].key])} ไร่)` };
    o.onClick = clickUnit(S, units); o.onHover = pointer;
    const reg = (u) => (u.resistant || 0) + (u.tolerant || 0) + (u.general || 0) + (u.susceptible || 0);
    make('chCmdVar', { type: 'bar', data: { labels: units.map((u) => u.name), datasets: C.VARIETY_CLASSES.map((v) => ({ label: v.label, data: units.map((u) => (reg(u) ? (100 * (u[v.key] || 0)) / reg(u) : 0)), backgroundColor: v.color, borderColor: css('--surface'), borderWidth: { right: 2 }, barPercentage: 0.8 })) }, options: o });
  }

  /* ================= Root rot ================= */
  function rrFactors(S, list) {
    const top = list.slice(0, 15);
    const P = PAL();
    setHtml('rrLegend', legendHtml([[P.s1, 'ประวัติน้ำท่วมซ้ำซาก'], [P.s2, 'ข้อจำกัดดิน (LDD S3/N)'], [P.s3, 'ปลูกช่วงฤดูฝน']]));
    const o = hBar(baseOpts());
    o.scales.x.stacked = true; o.scales.y.stacked = true; o.scales.x.max = 100;
    o.scales.x.ticks.callback = (v) => v;
    o.scales.y.ticks.font = { size: 10 };
    o.plugins.tooltip.callbacks = { label: (ctx) => ` ${ctx.dataset.label}: ${U.fmt(ctx.raw, 1)} คะแนน`, footer: (it) => { const u = top[it[0].dataIndex]; return `รวม ${u.rrIndex}/100 · ระดับ${u.rrLevel.label}`; } };
    o.onClick = clickUnit(S, top); o.onHover = pointer;
    const lab = (u) => `${u.name} (${DA.D.dByCode[u.code.slice(0, 4)].name.replace('กำแพงเพชร', '')})`;
    const ds = (label, key, color) => ({ label, data: top.map((u) => (u.rrParts ? u.rrParts[key] : 0)), backgroundColor: color, borderColor: css('--surface'), borderWidth: { right: 2 }, barPercentage: 0.8 });
    make('chRR', { type: 'bar', data: { labels: top.map(lab), datasets: [ds('น้ำท่วมซ้ำซาก', 'flood', P.s1), ds('ดิน S3/N', 'soil', P.s2), ds('ปลูกฤดูฝน', 'rain', P.s3)] }, options: o });
  }

  /* ================= Soil (LDD) ================= */
  function soilCharts(S) {
    const rows = (window.KPP_LDD ? window.KPP_LDD.table7.rows : []).filter((r) => !S.district || r.district_code === S.district)
      .slice().sort((a, b) => (b.planted.S1 + b.planted.S2 + b.planted.S3 + b.planted.N) - (a.planted.S1 + a.planted.S2 + a.planted.S3 + a.planted.N));
    const cls = C.SOIL_CLASSES;
    setHtml('soilLegend', legendHtml(cls.map((c) => [c.color, c.label])));
    const mk = (id, field) => {
      const o = hBar(baseOpts());
      o.scales.x.stacked = true; o.scales.y.stacked = true;
      o.plugins.tooltip.callbacks = { label: (ctx) => ` ${ctx.dataset.label}: ${U.fmt(ctx.raw)} ไร่` };
      o.onClick = (e, els) => { if (els.length) KPP.App.selectDistrict(rows[els[0].index].district_code); }; o.onHover = pointer;
      make(id, { type: 'bar', data: { labels: rows.map((r) => r.district), datasets: cls.map((c) => ({ label: c.label, data: rows.map((r) => r[field][c.key] || 0), backgroundColor: c.color, borderColor: css('--surface'), borderWidth: { right: 2 }, barPercentage: 0.82 })) }, options: o });
    };
    mk('chSoilPlanted', 'planted');
    mk('chSoilPotential', 'potential');
  }

  /* ================= สถานการณ์การผลิต ================= */
  const TH_MON = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  function prod(S, series, cal) {
    const P = PAL(), gold = dark() ? '#f59e0b' : '#D97706';
    // 1) พื้นที่ปลูก/เก็บเกี่ยว (แท่ง) + ผลผลิต (เส้น แกนขวา)
    const o = baseOpts();
    o.interaction = { mode: 'index', intersect: false };
    o.scales.y.ticks.callback = (v) => U.fmtCompact(v); o.scales.y.title = { display: true, text: 'ไร่' };
    o.scales.y2 = { position: 'right', grid: { display: false }, border: { display: false }, ticks: { callback: (v) => U.fmtCompact(v), color: css('--text-2'), font: { size: 11 } }, title: { display: true, text: 'ตัน' } };
    o.plugins.tooltip.callbacks = { label: (c) => ` ${c.dataset.label}: ${U.fmt(c.raw)} ${c.dataset.yAxisID === 'y2' ? 'ตัน' : 'ไร่'}` };
    // สถิติทางการกับทะเบียน/ประมาณการเป็นคนละชุด: แยก dataset ฤดูที่ไม่มีข้อมูลเป็นช่องว่าง (ไม่ลากเส้นข้าม)
    const labels = series.map((r) => r.season), off = (k) => series.map((r) => (!r.missing && !r.reg && U.isNum(r[k]) ? r[k] : null)), reg = (k) => series.map((r) => (r.reg && U.isNum(r[k]) ? r[k] : null));
    o.plugins.tooltip.callbacks.label = (c) => (c.raw == null ? null : ` ${c.dataset.label}: ${U.fmt(c.raw)} ${c.dataset.yAxisID === 'y2' ? 'ตัน' : 'ไร่'}`);
    make('chProdTrend', { type: 'bar', options: o, data: { labels, datasets: [
      { label: 'พื้นที่ปลูก', data: off('planted'), backgroundColor: P.planted, borderRadius: 3, order: 2, grouped: true },
      { label: 'พื้นที่ขึ้นทะเบียน', data: reg('planted'), backgroundColor: hatch(P.planted), borderColor: P.planted, borderWidth: 1.5, borderRadius: 3, order: 2 },
      { label: 'พื้นที่เก็บเกี่ยว', data: off('harvested'), backgroundColor: dark() ? '#334766' : '#9ec5f0', borderRadius: 3, order: 3 },
      { type: 'line', label: 'ผลผลิต', yAxisID: 'y2', data: off('production'), borderColor: gold, backgroundColor: gold, borderWidth: 2.5, tension: 0.25, pointRadius: 3, spanGaps: false, order: 1 },
      { type: 'line', label: 'ผลผลิตประมาณการ', yAxisID: 'y2', data: reg('production'), borderColor: gold, backgroundColor: css('--surface'), borderWidth: 2, pointRadius: 6, pointBorderWidth: 2, showLine: false, spanGaps: false, order: 1 }
    ] } });
    setHtml('prodTrendLegend', legendHtml([[P.planted, 'พื้นที่ปลูก'], [dark() ? '#334766' : '#9ec5f0', 'พื้นที่เก็บเกี่ยว'], [gold, 'ผลผลิต (ตัน) · จุดกลวง = ประมาณการ'], [hatchSw(P.planted), 'พื้นที่ขึ้นทะเบียนเกษตรกร']]));
    // 2) ผลผลิตต่อไร่ (เฉพาะสถิติทางการ)
    const o2 = baseOpts();
    o2.interaction = { mode: 'index', intersect: false };
    o2.scales.y.ticks.callback = (v) => U.fmt(v); o2.scales.y.title = { display: true, text: 'กก./ไร่' };
    o2.plugins.tooltip.callbacks = { label: (c) => (c.raw == null ? null : ` ${c.dataset.label}: ${U.fmt(c.raw)} กก./ไร่`) };
    const yv = off('yield'), ys = yv.filter((v) => v != null);
    const mean = ys.length ? ys.reduce((a, v) => a + v, 0) / ys.length : null;
    make('chProdYield', { type: 'line', options: o2, data: { labels, datasets: [
      { label: 'ผลผลิตต่อไร่', data: yv, borderColor: P.green, backgroundColor: P.green, borderWidth: 2.5, tension: 0.25, pointRadius: 3, spanGaps: false },
      { label: `เฉลี่ย ${ys.length} ฤดู`, data: labels.map(() => mean), borderColor: css('--text-3'), borderDash: [4, 4], borderWidth: 1.2, pointRadius: 0 }
    ] } });
    // 3) ปฏิทินการผลิต: ร้อยละพื้นที่ปลูก/เก็บเกี่ยวรายเดือน
    if (cal) {
      const o3 = baseOpts();
      o3.interaction = { mode: 'index', intersect: false };
      o3.scales.y.ticks.callback = (v) => v + '%';
      o3.plugins.tooltip.callbacks = { label: (c) => ` ${c.dataset.label}: ${c.raw.toFixed(1)}% ของพื้นที่` };
      make('chProdCal', { type: 'bar', options: o3, data: { labels: TH_MON, datasets: [
        { label: 'ปลูก', data: cal.plant, backgroundColor: P.green, borderRadius: 3 },
        { label: 'เก็บเกี่ยว', data: cal.harvest, backgroundColor: gold, borderRadius: 3 }
      ] } });
      setHtml('prodCalLegend', legendHtml([[P.green, 'ร้อยละพื้นที่ปลูกในเดือน'], [gold, 'ร้อยละพื้นที่เก็บเกี่ยวในเดือน (ตามแผนที่แจ้ง)']]));
      const o4 = baseOpts();
      o4.scales.y.ticks.callback = (v) => v + '%';
      o4.plugins.tooltip.callbacks = { label: (c) => ` ${c.raw.toFixed(1)}% ของพื้นที่` };
      make('chProdGrowth', { type: 'bar', options: o4, data: { labels: cal.growthLabels, datasets: [{ label: 'อายุเก็บเกี่ยว', data: cal.growth, backgroundColor: P.planted, borderRadius: 3 }] } });
    }
  }

  /** เพราะอะไร: แท่งแยกผลต่างผลผลิต (ตัน) เป็น พื้นที่ปลูก / สัดส่วนเก็บเกี่ยว / ผลผลิตต่อไร่ และรวม */
  function why(w) {
    const P = PAL(), e = w.e, ks = [['planted', 'พื้นที่ปลูก'], ['harvest', 'สัดส่วนเก็บเกี่ยว'], ['yield', 'ผลผลิตต่อไร่'], ['change', 'รวม']];
    const v = ks.map(([k]) => Math.round(e[k])), col = v.map((x, i) => (i === 3 ? css('--text-2') : x < 0 ? P.red : P.green));
    const o = hBar(baseOpts());
    o.plugins.legend = { display: false };
    o.plugins.tooltip.callbacks = { label: (c) => ` ${c.raw < 0 ? '−' : '+'}${U.fmt(Math.abs(c.raw))} ตัน` };
    make('chWhy', { type: 'bar', options: o, data: { labels: ks.map(([, l]) => l), datasets: [{ label: `${w.a.season} → ${w.b.season}`, data: v, backgroundColor: col, borderRadius: 4, borderSkipped: false, barPercentage: 0.7, minBarLength: 2 }] } });
  }

  const images = () => Object.fromEntries(Object.entries(charts).map(([k, c]) => [k, c.toBase64Image('image/png', 1)]));

  return { cmdPath, prod, why, overview, cmdAge, cmdAgeStack, cmdHistory, cmdCompare, cmdVarietyStack, rrFactors, soilCharts, varietyClasses, destroyAll, images, charts, legendHtml, hatchSw, PAL };
})();
