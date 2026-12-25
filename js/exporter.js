KPP.Exporter = (function () {
  const U = KPP.U, C = KPP.CONFIG, DA = KPP.Data;
  const busy = (on, t) => KPP.Importer.busy(on, t);
  const stamp = () => new Date().toISOString().slice(0, 10);
  const scopeName = (S) => (S.tambon ? 'ต.' + DA.D.tambons[S.tambon].name + ' ' : '') + (S.district ? 'อ.' + DA.D.dByCode[S.district].name : 'จังหวัดกำแพงเพชร');
  const fontsReady = () => (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve());

  async function png() {
    busy(true, 'กำลังสร้างภาพแดชบอร์ด…');
    try {
      await KPP.U.lib('html2canvas');
      await fontsReady();
      const mapEl = document.getElementById('map');
      const staticUrl = KPP.Map.renderStatic(mapEl.clientWidth, mapEl.clientHeight).toDataURL('image/png');
      const c = await html2canvas(document.getElementById('app'), {
        useCORS: true, logging: false, scale: Math.min(2, window.devicePixelRatio || 1), backgroundColor: getComputedStyle(document.body).backgroundColor,
        onclone: (doc) => { doc.getElementById('map').innerHTML = `<img src="${staticUrl}" style="width:100%;height:100%;object-fit:contain;background:#fff">`; }
      });
      c.toBlob((b) => U.download(`KPP-Cassava-Dashboard_${stamp()}.png`, b));
    } catch (e) { console.error(e); U.toast('สร้างภาพไม่สำเร็จ: ' + e.message, 'err'); }
    finally { busy(false); }
  }

  function canvasToPdf(canvas, name, orientation = 'landscape') {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation, unit: 'mm', format: 'a4' });
    const pw = orientation === 'landscape' ? 297 : 210, ph = orientation === 'landscape' ? 210 : 297, m = 8;
    const r = Math.min((pw - 2 * m) / canvas.width, (ph - 2 * m) / canvas.height);
    doc.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', (pw - canvas.width * r) / 2, (ph - canvas.height * r) / 2, canvas.width * r, canvas.height * r);
    doc.save(name);
  }

  async function atlas(fmt) {
    const S = KPP.App.state;
    busy(true, 'กำลังจัดทำชุดแผนที่…');
    try {
      await KPP.U.lib('jspdf');
      await fontsReady();
      const cv = KPP.Map.renderAtlasCanvas({ year: S.year, district: S.district, tambon: null });
      const base = `ชุดแผนที่โรคใบด่าง_${S.district ? DA.D.dByCode[S.district].name + '_' : ''}${S.year}_${stamp()}`;
      if (fmt === 'pdf') canvasToPdf(cv, base + '.pdf');
      else cv.toBlob((b) => U.download(base + '.png', b));
    } catch (e) { console.error(e); U.toast('สร้างชุดแผนที่ไม่สำเร็จ: ' + e.message, 'err'); }
    finally { busy(false); }
  }

  const tbl = (head, rows) => `<table><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</table>`;

  /* แบ่งตารางยาวเป็นช่วงละไม่เกิน per แถว แต่ละช่วงมีหัวข้อ + หัวตารางซ้ำ — ไม่ให้ตารางถูกตัดกลางแถวข้ามหน้า */
  function tblBlocks(title, head, rows, after, per = 26) {
    if (!rows.length) return [];
    const out = [];
    for (let i = 0; i < rows.length; i += per) {
      const last = i + per >= rows.length;
      out.push(`<h2>${title}${i ? ' (ต่อ)' : ''}</h2>${tbl(head, rows.slice(i, i + per))}${last && after ? after : ''}`);
    }
    return out;
  }

  /* การ์ดตัวเลขในรายงาน: แบบเดียวกับหน้าเว็บ (1 การ์ด = 1 ตัวเลข) · รายละเอียด/ที่มาที่บนเว็บอยู่ในปุ่ม ⓘ ย้ายมาเป็นเชิงอรรถใต้การ์ด */
  function kpiBlock(S, a, yo, hasCmd, goal) {
    const notes = [], cards = [];
    const sup = (t) => { notes.push(t); return `<sup>${notes.length}</sup>`; };
    const chip = (cls, t) => `<em class="r-chip ${cls}">${t}</em>`;
    const lvc = (lv) => (lv ? chip({ critical: 'crit', serious: 'crit', warning: 'warn', good: 'ok' }[lv.key] || 'warn', lv.label) : '');
    const k = (color, label, value, unit, line, ch, note) => cards.push(`<div class="r-kpi" style="border-left-color:${color}"><span class="r-kl">${label}${note ? sup(note) : ''}</span>
      <b>${value}<small>${unit || ''}</small></b><span class="r-ks">${ch || ''}${line || ''}</span></div>`);
    const reg = S.year === 2569 && a.hh, ly = Math.max(...Object.keys(DA.D.official).map(Number)), F = { district: S.district, tambon: S.tambon };
    k('#065F46', reg ? 'พื้นที่ปลูกที่ขึ้นทะเบียน' : 'พื้นที่ปลูกมันสำปะหลัง', U.fmt(a.planted), 'ไร่',
      reg ? `${U.fmt(a.hh)} ครัวเรือน` : (yo.comparable && U.isNum(yo.value) ? `${yo.value >= 0 ? '▲ +' : '▼ '}${U.pct(yo.value)} จากฤดู ${DA.season(S.year - 1)}` : ''), '',
      reg ? `พื้นที่ตามทะเบียนเกษตรกร ปี 2569 ซึ่งขึ้นทะเบียนแล้ว ${U.pct(a.coverage, 0)} ของพื้นที่ปลูก จึงไม่เทียบกับสถิติทางการของปีก่อน` : 'สถิติทางการ (สำนักงานเศรษฐกิจการเกษตร)');
    const now = U.isNum(a.production), o = now ? a : DA.agg(ly, F);
    k('#b7791f', now ? 'ผลผลิตรวม' : `ผลผลิตล่าสุด (ฤดู ${DA.season(ly)})`, U.fmt(o.production), 'ตัน', `เฉลี่ย ${U.fmt(o.yield)} กก./ไร่`, '',
      `ผลผลิตต่อไร่ = ผลผลิตรวม ÷ พื้นที่เก็บเกี่ยว${now ? '' : ` · ฤดู ${DA.season(S.year)} ยังไม่มีสถิติผลผลิตทางการ จึงแสดงฤดู ${DA.season(ly)}`}`);
    k('#b2182b', 'พื้นที่เป็นโรคใบด่าง', U.fmt(a.cmd), 'ไร่', hasCmd ? `${U.pct(a.cmdPct)} ของพื้นที่ปลูก` : 'ไม่มีรายงานในปีนี้', hasCmd ? lvc(a.cmdSeverity) : '',
      hasCmd ? `ร้อยละ = พื้นที่ระบาด ÷ พื้นที่ปลูกตามรายงานสำรวจโรค${a.cmdFarmers ? ` · เกษตรกรที่พบโรค ${U.fmt(a.cmdFarmers)} ราย` : ''}` : '');
    k('#1a7f37', 'ปลูกพันธุ์ทนโรคแล้ว', U.fmt(a.resist), 'ไร่', U.isNum(a.resist) ? `${U.pct(a.resistPct)} ของพื้นที่ขึ้นทะเบียน` : 'มีข้อมูลเฉพาะปี 2569', '',
      U.isNum(a.resist) ? `พันธุ์ต้านทาน (อิทธิ 1–3) ${U.fmt(a.resistant)} ไร่ + พันธุ์ทนทาน ${U.fmt(a.tolerant)} ไร่ · พื้นที่ที่ปลูกอยู่จริงในทะเบียน ไม่ได้บวกยอดแจก` : '');
    if (goal) {
      const dn = KPP.App.doneTotal(S.district), sh = goal.replant > 0 ? Math.min(1, U.safeDiv(dn.lo, goal.replant) || 0) : 1;
      k('#0f766e', `เป้าลดโรคใบด่าง ${U.pct(C.CMD_GOAL.reduce, 0)}: เปลี่ยนพันธุ์แล้ว`, goal.replant > 0 ? U.pct(sh, 1) : 'ถึงเป้า', '', goal.replant > 0 ? `${U.fmt(dn.lo)} จาก ${U.fmt(goal.replant)} ไร่` : '',
        sh >= 0.75 ? chip('ok', 'ใกล้ถึงเป้า') : sh >= 0.25 ? chip('warn', 'กำลังดำเนินการ') : chip('crit', 'ยังห่างเป้า'),
        `เป้า: ระบาดไม่เกิน ${U.fmt(goal.target)} ไร่ (ลดจากฐาน ${U.fmt(goal.base)} ไร่) ต้องปลูกพันธุ์ทนโรคแทน ${U.fmt(goal.replant)} ไร่ · ดำเนินการแล้ว = แจกพันธุ์ต้านทาน/ทนทานทุกปี รวมแปลงส่งเสริม ตัดซ้ำรายอำเภอ`);
    }
    if (U.isNum(a.flood)) k('#1d4ed8', 'พื้นที่ปลูกเสี่ยงน้ำท่วม', U.fmt(a.flood), 'ไร่', `${U.pct(a.floodPct)} ของพื้นที่ขึ้นทะเบียน`, '',
      `แปลงในตำบลที่มีประวัติน้ำท่วม 2563–2569 (ถ่วงตามสัดส่วนพื้นที่ที่ท่วม)${U.isNum(a.lossValue) ? ` · มูลค่าผลผลิตที่เสี่ยงเสียหาย ≈ ${U.fmtCompact(a.lossValue)} บาท` : ''}`);
    if (a.rrLevel) k('#9a3412', 'ความเสี่ยงรากเน่าโคนเน่า', a.rrLevel.label, '', U.isNum(a.rrIndex) ? `คะแนน ${a.rrIndex}/100` : '', '',
      'คะแนนรวมจาก น้ำท่วม 45% · ดินไม่เหมาะ 35% · ปลูกช่วงฤดูฝน 20% ใช้จัดลำดับพื้นที่ ไม่ใช่ผลตรวจโรค');
    return `<div class="r-kpis">${cards.join('')}</div>
      <ol class="r-fn">${notes.map((n) => `<li>${n}</li>`).join('')}</ol>`;
  }

  async function pdf() {
    const S = KPP.App.state;
    busy(true, 'กำลังจัดทำรายงานผู้บริหาร…');
    const host = document.getElementById('reportHost');
    try {
      await KPP.U.lib('html2canvas', 'jspdf');
      await fontsReady();
      const mapCanvas = KPP.Map.renderStatic();
      const legendHtml = document.getElementById('legend').innerHTML;
      const a = DA.agg(S.year, { district: S.district, tambon: S.tambon });
      const yo = DA.yoy(S.year, { district: S.district, tambon: S.tambon });
      const uw = S.district ? 'ตำบล' : 'อำเภอ';
      const rm = DA.riskMatrix(S.year, S.district).filter((r) => !r.minor);
      const cm = DA.cmdMatrix(S.year, S.district).filter((r) => !r.minor);
      const hasCmd = cm.some((r) => U.isNum(r.cmd)) || U.isNum(a.cmd);
      const rr = DA.rootRotMatrix(S.district).slice(0, 12);
      const t7 = (window.KPP_LDD ? window.KPP_LDD.table7.rows : []).filter((r) => !S.district || r.district_code === S.district);
      const goal = S.year === 2569 ? KPP.App.cmdGoal(S.district) : null;
      const goalRows = S.year === 2569 ? DA.D.districts.filter((d) => !S.district || d.code === S.district).map((d) => Object.assign({ name: d.name }, KPP.App.cmdGoal(d.code) || {})).filter((r) => r.base > 0).sort((x, y) => y.replant - x.replant) : [];
      const blocks = [];
      blocks.push(`<div style="display:flex;gap:12px;align-items:center;margin-bottom:6px"><img src="assets/img/logo-doae.png" style="width:56px;border:0"><img src="assets/img/seal-kpp.png" style="width:56px;border:0">
          <div><h1>รายงานสรุปสถานการณ์มันสำปะหลัง ${U.esc(scopeName(S))} · ${DA.yearLabel(S.year)}</h1>
          <div class="r-sub" style="margin:0">${U.esc(C.TITLE)} · จัดทำเมื่อ ${U.thaiDate()}<br>จัดทำโดย ${U.esc(C.DEVELOPER)} ${U.esc(C.DEVELOPER_TITLE)} ${U.esc(C.DEVELOPER_UNIT)}</div></div></div>
        ${kpiBlock(S, a, yo, hasCmd, goal)}`);
      blocks.push(KPP.App.summaryHtml(true));
      blocks.push(`<h2>แผนที่ ${U.esc(scopeName(S))} · ${DA.yearLabel(S.year)}</h2><div style="position:relative"><img src="${mapCanvas.toDataURL('image/jpeg', 0.9)}" alt="แผนที่">
          <div class="legend" style="position:absolute;left:10px;bottom:10px;max-height:none;background:#fff;color:#0f172a;border-color:#e2e8f0">${legendHtml}</div></div>`);
      if (hasCmd) {
        const atlasCanvas = KPP.Map.renderAtlasCanvas({ year: S.year, district: S.district, tambon: null });
        blocks.push(`<h2>ชุดแผนที่วิเคราะห์พื้นที่การจัดการโรคใบด่างมันสำปะหลัง</h2><img src="${atlasCanvas.toDataURL('image/jpeg', 0.9)}" alt="ชุดแผนที่">`);
        blocks.push(...tblBlocks(`เป้าหมายลดพื้นที่ระบาดโรคใบด่าง ${U.pct(C.CMD_GOAL.reduce, 0)} ด้วยพันธุ์ต้านทาน/ทนทาน`, ['อำเภอ', 'ระบาดฐาน (ไร่)', 'เป้าหมาย ≤ (ไร่)', 'ระบาดล่าสุด (ไร่)', 'ปลูกทดแทน (ไร่)', 'ต้นพันธุ์ (ลำ)', 'แปลงขยาย (ไร่)', 'สนับสนุนแล้ว (ไร่)', '% ของเป้า'],
          goalRows.map((r) => [U.esc(r.name), U.fmt(r.base), U.fmt(r.target), U.fmt(r.now), U.fmt(r.replant), U.fmtCompact(r.stalks), U.fmt(r.nursery), U.fmt(r.sup.goalRai, 1), U.pct(r.supShare, 1)])));
        blocks.push(...tblBlocks(`ตารางการจัดการโรคใบด่างราย${uw}`, [uw, 'พื้นที่ปลูก', 'ระบาด', '% ระบาด', 'ต้านทาน', 'ทนทาน', 'ทั่วไป', 'อ่อนแอ', 'คะแนนเสี่ยง', 'ระดับ'],
          cm.map((r) => [U.esc(r.name), U.fmt(r.standing ?? r.planted), U.fmt(r.cmd), U.pct(r.cmdPct), U.fmt(r.resistant), U.fmt(r.tolerant), U.fmt(r.general), U.fmt(r.susceptible), r.cmdIndex ?? '–', r.cmdLevel.icon + ' ' + r.cmdLevel.label])));
      } else {
        blocks.push(`<h2>โรคใบด่างมันสำปะหลัง</h2><p class="r-note" style="font-size:13px">ฤดู ${DA.season(S.year)} ไม่มีรายงานพื้นที่ระบาด จึงไม่แสดงชุดแผนที่และตารางการจัดการโรค — ดูรายงานฤดู ${DA.season(2569)} (${U.esc(DA.D.rep.cmd ? DA.D.rep.cmd.period : '')})</p>`);
      }
      blocks.push(...tblBlocks('ตารางวิเคราะห์ความเสี่ยงรวมและข้อเสนอแนะ', [uw, 'พื้นที่ขึ้นทะเบียน', 'ใบด่าง*', 'ต้านทาน+ทนทาน', 'เสี่ยงน้ำท่วม (ไร่)', 'ศจช. ใกล้สุด (กม.)', 'คะแนนเสี่ยง', 'ระดับ'],
        rm.map((r) => [U.esc(r.name), U.fmt(r.planted), U.pct(r.cmdPct), U.pct(r.resistPct), U.fmt(r.flood), r.nearestPest ? U.fmt(r.nearestPest.km, 1) : '–', r.score ?? '–', r.level.icon + ' ' + r.level.label]),
        `<ul>${rm.slice(0, 5).map((r) => `<li><b>${uw}${U.esc(r.name)}</b> (${r.level.label}): ${r.actions.map(U.esc).join(' · ')}</li>`).join('')}</ul>`));
      blocks.push(...tblBlocks('ตำบลเสี่ยงโรครากเน่าโคนเน่าสูงสุด', ['ตำบล', 'อำเภอ', 'ปลูก (ไร่)', 'จำนวนปีที่ท่วม', 'ปลูกบนดินไม่เหมาะ', 'ปลูกฤดูฝน', 'คะแนนเสี่ยง', 'ระดับ'],
        rr.map((r) => [U.esc(r.name), U.esc(DA.D.dByCode[r.code.slice(0, 4)].name), U.fmt(r.regPlanted), r.flood ? r.flood.nYears : 0, U.pct(r.soilPoorPct), U.pct(r.rainyPct), r.rrIndex, r.rrLevel.icon + ' ' + r.rrLevel.label])));
      blocks.push(...tblBlocks('ความเหมาะสมของที่ดินสำหรับมันสำปะหลัง (กรมพัฒนาที่ดิน)', ['อำเภอ', 'เหมาะสมสูง (S1)', 'ปานกลาง (S2)', 'น้อย (S3)', 'ไม่เหมาะ (N)', 'ปลูกบนดินเหมาะ', 'ปลูกบนดินไม่เหมาะ', 'ดินเหมาะที่ยังว่าง'],
        t7.map((r) => [U.esc(r.district), U.fmt(r.potential.S1), U.fmt(r.potential.S2), U.fmt(r.potential.S3), U.fmt(r.potential.N), U.fmt(r.planted.S1 + r.planted.S2), U.fmt(r.planted.S3 + r.planted.N), U.fmt(r.remaining.S1 + r.remaining.S2)])));
      blocks.push(`<div class="r-note">แหล่งข้อมูล: ${U.esc(C.SOURCES.OFFICIAL.note)} · ${U.esc(DA.D.P.source)} · ${U.esc(C.SOURCES.LDD.note)} · ${U.esc(C.SOURCES.FLOOD.note)} · ${U.esc(C.SOURCES.NETWORK.note)}<br>
        * พื้นที่ระบาดใบด่าง: ${U.esc(C.SOURCES.REPORT.note)} ${U.esc(DA.D.rep.cmd ? DA.D.rep.cmd.period : '')} (มีเฉพาะระดับอำเภอ ไม่ประมาณค่ารายตำบล) · พื้นที่ปลูก 2569: ${U.esc(C.SOURCES.REGISTRY.note)} · ผลผลิตเฉลี่ย = ผลผลิตรวม ÷ เนื้อที่เก็บเกี่ยว × 1,000 · กลุ่มพันธุ์: ต้านทาน/ทนทาน/ทั่วไป/อ่อนแอ ตามการตั้งค่าในระบบ · หลักการคำนวณทั้งหมด: เมนู ⓘ เกี่ยวกับระบบ</div>`);

      host.innerHTML = `<div class="report" id="rep">${blocks.map((b) => `<section class="r-blk">${b}</section>`).join('')}</div>`;
      await Promise.all([...host.querySelectorAll('img')].map((im) => (im.complete ? 0 : new Promise((r) => { im.onload = im.onerror = r; }))));
      /* จัดหน้า: เรนเดอร์ทีละส่วน แล้ววางต่อกันบนหน้า A4 — ส่วนที่ไม่พอที่ว่างในหน้าปัจจุบันขึ้นหน้าใหม่ทั้งส่วน (หัวข้อ ตาราง แผนที่ไม่ถูกแยกจากกัน) */
      const { jsPDF } = window.jspdf;
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const m = 10, w = 210 - 2 * m, top = m, bottom = 297 - m - 4, gap = 2.5;
      const secs = [...host.querySelectorAll('.r-blk')];
      let y = top;
      for (const sec of secs) {
        const cv = await html2canvas(sec, { scale: 2, backgroundColor: '#ffffff', useCORS: true, logging: false });
        let h = cv.height * w / cv.width, ww = w;
        if (h > bottom - top) { ww = w * (bottom - top) / h; h = bottom - top; }   // ส่วนที่สูงเกินหนึ่งหน้า: ย่อให้พอดีหน้า
        if (y + h > bottom && y > top) { doc.addPage(); y = top; }
        doc.addImage(cv.toDataURL('image/jpeg', 0.9), 'JPEG', m + (w - ww) / 2, y, ww, h);
        y += h + gap;
      }
      const n = doc.getNumberOfPages();
      for (let i = 1; i <= n; i++) { doc.setPage(i); doc.setFontSize(8); doc.setTextColor(120); doc.text(`${i} / ${n}`, 210 - m, 297 - 4, { align: 'right' }); }
      window.KPP_LAST_PDF = { pages: n, blocks: secs.length };
      doc.save(`รายงานผู้บริหาร_มันสำปะหลัง_${S.year}_${stamp()}.pdf`);
      U.toast(`สร้างรายงาน PDF แล้ว (${n} หน้า)`, 'ok');
    } catch (e) { console.error(e); U.toast('สร้าง PDF ไม่สำเร็จ: ' + e.message, 'err', 6000); }
    finally { host.innerHTML = ''; busy(false); }
  }

  const r0 = (v) => (U.isNum(v) ? Math.round(v) : null);
  const r4 = (v) => (U.isNum(v) ? +v.toFixed(4) : null);

  /** ชีตประมาณการผลผลิต: มีเฉพาะเจ้าหน้าที่ที่เข้าสู่ระบบ */
  const estimateRows = () => KPP.App.prodEstimate().map((r) => ({ 'พื้นที่': r.scope, 'รหัส': r.code, 'ฤดู': r.season, 'พื้นที่ขึ้นทะเบียนคงเหลือ (ไร่)': r0(r.remain), 'ผลผลิตเฉลี่ยอ้างอิง (กก./ไร่)': r0(r.refYield), 'ฤดูอ้างอิง': r.refSeasons, 'ประมาณการผลผลิต (ตัน)': r0(r.production), 'ช่วงต่ำ (ตัน)': r0(r.prodLo), 'ช่วงสูง (ตัน)': r0(r.prodHi), 'หมายเหตุ': 'ค่าประมาณ ไม่ใช่สถิติทางการ · ใช้ภายในเจ้าหน้าที่' }));

  async function xlsx() {
    await KPP.U.lib('xlsx');
    const S = KPP.App.state;
    const wb = XLSX.utils.book_new();
    const srcL = (k) => (C.SOURCES[k] || {}).label || '';
    const add = (rows, name) => XLSX.utils.book_append_sheet(wb, Array.isArray(rows[0]) ? XLSX.utils.aoa_to_sheet(rows) : XLSX.utils.json_to_sheet(rows), name);
    add(DA.byDistrict(S.year).map((u) => ({
      'รหัส': u.code, 'อำเภอ': u.name, 'พื้นที่ปลูก (ไร่)': r0(u.planted), 'พื้นที่เก็บเกี่ยว (ไร่)': r0(u.harvested), 'ผลผลิต (ตัน)': r0(u.production), 'ผลผลิตเฉลี่ย (กก./ไร่)': r0(u.yield),
      'ระบาดใบด่าง (ไร่)': r0(u.cmd), '% ใบด่าง': r4(u.cmdPct), 'ต้านทาน (ไร่)': r0(u.resistant), 'ทนทาน (ไร่)': r0(u.tolerant), 'ทั่วไป (ไร่)': r0(u.general), 'อ่อนแอ (ไร่)': r0(u.susceptible),
      'ทับซ้อนน้ำท่วมซ้ำซาก (ไร่)': r0(u.flood), 'มูลค่าผลผลิตเสี่ยง (บาท)': r0(u.lossValue), 'แหล่งพื้นที่': srcL(u.src.area), 'แหล่งข้อมูลโรค': srcL(u.src.disease)
    })), 'สรุปรายอำเภอ ' + S.year);
    add(DA.cmdMatrix(S.year).map((r) => ({ 'อำเภอ': r.name, 'พื้นที่ปลูก': r0(r.planted), 'ระบาด (ไร่)': r0(r.cmd), '% ระบาด': r4(r.cmdPct), 'ต้านทาน': r0(r.resistant), 'ทนทาน': r0(r.tolerant), 'ทั่วไป': r0(r.general), 'อ่อนแอ': r0(r.susceptible), 'ดัชนีจัดการ': r.cmdIndex, 'ระดับ': r.cmdLevel.label, 'แนวทาง': r.actions.join(' | ') })), 'จัดการโรคใบด่าง');
    add(DA.riskMatrix(S.year).map((r) => ({ 'อำเภอ': r.name, 'คะแนนเสี่ยง': r.score, 'ระดับ': r.level.label, '% ใบด่าง': r4(r.cmdPct), '% ต้านทาน+ทนทาน': r4(r.resistPct), '% ทับซ้อนน้ำท่วม': r4(r.floodPct), 'ศจช. ใกล้สุด': r.nearestPest ? r.nearestPest.row.name : '', 'ระยะ (กม.)': r.nearestPest ? +r.nearestPest.km.toFixed(1) : null, 'ข้อเสนอแนะ': r.actions.join(' | ') })), 'ตารางความเสี่ยงรวม');
    add(DA.rootRotMatrix().map((r) => ({ 'อำเภอ': DA.D.dByCode[r.code.slice(0, 4)].name, 'ตำบล': r.name, 'รหัสตำบล': r.code, 'พื้นที่ปลูก 2569': r0(r.regPlanted), 'ดัชนีรากเน่าโคนเน่า': r.rrIndex, 'ระดับ': r.rrLevel.label, 'คะแนนน้ำท่วม': r.rrParts ? +r.rrParts.flood.toFixed(1) : null, 'คะแนนดิน': r.rrParts ? +r.rrParts.soil.toFixed(1) : null, 'คะแนนฤดูฝน': r.rrParts ? +r.rrParts.rain.toFixed(1) : null, 'ปีที่ท่วม': r.flood ? r.flood.yearList.join(', ') : '', '% ดิน S3+N': r4(r.soilPoorPct), 'แนวทาง': r.actions.join(' | ') })), 'รากเน่าโคนเน่ารายตำบล');
    const tRows = [];
    DA.D.districts.forEach((d) => DA.byTambon(2569, d.code).forEach((u) => tRows.push({ 'อำเภอ': d.name, 'ตำบล': u.name, 'รหัสตำบล': u.code, 'แปลง': u.parcels, 'พื้นที่ปลูก (ไร่)': r0(u.planted), 'ต้านทาน': r0(u.resistant), 'ทนทาน': r0(u.tolerant), 'ทั่วไป': r0(u.general), 'อ่อนแอ': r0(u.susceptible), 'ดิน S1': r0(u.soil_S1), 'ดิน S2': r0(u.soil_S2), 'ดิน S3': r0(u.soil_S3), 'ดิน N': r0(u.soil_N), 'ระบาดใบด่าง*': r0(u.cmd), 'ทับซ้อนน้ำท่วม': r0(u.flood) })));
    add(tRows, 'รายตำบล 2569');
    if (window.KPP_LDD) add(window.KPP_LDD.table7.rows.map((r) => ({ 'อำเภอ': r.district, 'ศักยภาพ S1': r.potential.S1, 'ศักยภาพ S2': r.potential.S2, 'ศักยภาพ S3': r.potential.S3, 'ศักยภาพ N': r.potential.N, 'ปลูก S1': r.planted.S1, 'ปลูก S2': r.planted.S2, 'ปลูก S3': r.planted.S3, 'ปลูก N': r.planted.N, 'คงเหลือ S1': r.remaining.S1, 'คงเหลือ S2': r.remaining.S2 })), 'LDD ความเหมาะสมดิน');
    add(DA.trend({}).filter((x) => !x.missing).map((x) => ({ 'ฤดู': x.season, 'ชนิดข้อมูล': x.kind === 'registry' ? 'ทะเบียนเกษตรกร' : 'สถิติทางการ', 'พื้นที่ปลูก': r0(x.planted), 'ผลผลิต (ตัน)': r0(x.production), 'ผลผลิตเฉลี่ย': r0(x.yield), '% ระบาดใบด่าง*': r4(x.cmdPct), 'แหล่งข้อมูล': srcL(x.src.area) })), 'แนวโน้มรายฤดู');
    { const er = estimateRows(); if (er.length) add(er, 'ประมาณการผลผลิต (จนท.)'); }
    add([['กลุ่มพันธุ์', 'พันธุ์'], ...C.VARIETY_CLASSES.map((v) => [v.label, DA.allVarieties().filter((n) => DA.varietyClass(n) === v.key).join(', ')])], 'กลุ่มพันธุ์');
    add([['แหล่งข้อมูล', 'คำอธิบาย'], ...Object.values(C.SOURCES).map((s) => [s.label, s.note]), ['สูตร', 'ผลผลิตเฉลี่ย (กก./ไร่) = ผลผลิตรวม (ตัน) ÷ เนื้อที่เก็บเกี่ยว (ไร่) × 1,000'], ['ผู้พัฒนา', C.DEVELOPER + ' ' + C.DEVELOPER_TITLE + ' ' + C.DEVELOPER_UNIT]], 'แหล่งข้อมูล');
    XLSX.writeFile(wb, `สรุปมันสำปะหลังกำแพงเพชร_${S.year}_${stamp()}.xlsx`);
  }

  function geojson() {
    const S = KPP.App.state;
    const by = {}; DA.riskMatrix(S.year).forEach((r) => { by[r.code] = r; });
    const cm = {}; DA.cmdMatrix(S.year).forEach((r) => { cm[r.code] = r; });
    const fc = { type: 'FeatureCollection', name: 'kpp_cassava_districts_' + S.year, features: DA.D.districts.map((d) => {
      const r = by[d.code], c = cm[d.code];
      return { type: 'Feature', geometry: d.feature.geometry, properties: { code: d.code, name: d.name, year: S.year, planted_rai: r0(r.planted), production_ton: r0(r.production), yield_kg_rai: r0(r.yield), cmd_rai: r0(r.cmd), resistant_rai: r0(r.resistant), tolerant_rai: r0(r.tolerant), susceptible_rai: r0(r.susceptible), cmd_index: c.cmdIndex, cmd_level: c.cmdLevel.label, rootrot_index: r.rrIndex, flood_overlap_rai: r0(r.flood), risk_score: r.score, risk_level: r.level.label } };
    }) };
    U.download(`kpp_cassava_districts_${S.year}.geojson`, JSON.stringify(fc), 'application/geo+json');
  }

  return { png, pdf, xlsx, geojson, atlas, estimateRows };
})();
