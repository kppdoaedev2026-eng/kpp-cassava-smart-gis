/* ชุดทดสอบหน้าเว็บ (รันในเบราว์เซอร์) — เปิดทุกโมดูล × ทุกแท็บ × ทุกอำเภอ (+ตำบลตัวอย่าง) แล้วตรวจว่า
   1) หน้าไม่ว่าง  2) ไม่มีการ์ด "แสดงผลไม่สำเร็จ"  3) ไม่มี NaN/undefined/Infinity  4) ไม่มี console error  5) ตัวเลขหลักสอดคล้องกัน
   ใช้งาน: เปิด tests.html (รันอัตโนมัติ) หรือใน console ของหน้าเว็บ: await KPPSmoke.run(window) */
window.KPPSmoke = (function () {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  async function run(win, progress) {
    const doc = win.document, K = win.KPP, App = K.App, DA = K.Data;
    const fails = [], errs = [];
    let n = 0;
    const origErr = win.console.error;
    win.console.error = function () { errs.push([...arguments].map(String).join(' ').slice(0, 200)); return origErr.apply(this, arguments); };
    win.addEventListener('error', (e) => errs.push('onerror: ' + e.message));
    win.addEventListener('unhandledrejection', (e) => errs.push('rejection: ' + (e.reason && e.reason.message)));
    const fail = (where, what) => fails.push(where + ' → ' + what);
    const stk = (e) => String(e.stack).split(String.fromCharCode(10)).slice(1, 3).join(' | ').slice(0, 220);
    const setSel = (id, v) => { const el = doc.getElementById(id); el.value = v; el.dispatchEvent(new win.Event('change', { bubbles: true })); };
    const goMod = (m) => doc.querySelector('.modbar .mod[data-mod="' + m + '"]').click();
    const goTab = (t) => doc.querySelector('#sideTabs .tab[data-tab="' + t + '"]').click();
    const BAD = /\bNaN\b|\bundefined\b|\bInfinity\b|\[object Object\]/;

    function check(where) {
      n++;
      const body = doc.getElementById('sideBody'), text = body.innerText || '';
      if (text.trim().length < 80) fail(where, 'หน้าว่าง/สั้นผิดปกติ (' + text.trim().length + ' ตัวอักษร)');
      if (/แสดงผลไม่สำเร็จ|เริ่มระบบไม่สำเร็จ/.test(text)) fail(where, 'มีการ์ดข้อผิดพลาด');
      const bad = text.match(BAD); if (bad) fail(where, 'พบค่าผิดปกติใน body: ' + bad[0]);
      const kp = [...doc.querySelectorAll('.kpi')]; if (!kp.length) fail(where, 'ไม่มี KPI');
      kp.forEach((k) => { const b = k.innerText.match(BAD); if (b) fail(where, 'KPI มี ' + b[0] + ': ' + k.innerText.replace(/\n+/g, ' ').slice(0, 60)); });
      const sum = doc.querySelectorAll('canvas').length; // ตรวจกราฟมี canvas แต่ไม่ตรวจพิกเซล
      return sum;
    }

    const mods = [...doc.querySelectorAll('.modbar .mod')].map((b) => b.dataset.mod);
    const districts = [...doc.getElementById('fDistrict').options].map((o) => o.value);   // '' = ทั้งจังหวัด
    for (const m of mods) {
      for (const d of districts) {
        try { setSel('fDistrict', d || ''); goMod(m); } catch (e) { fail(`${m}/${d || 'ทั้งจังหวัด'}`, 'เปลี่ยนขอบเขตแล้วเกิดข้อผิดพลาด: ' + e.message + ' @ ' + stk(e)); continue; }
        await sleep(120);
        const tabs = [...doc.querySelectorAll('#sideTabs .tab')].map((b) => b.dataset.tab);
        for (const t of tabs) {
          try { goTab(t); } catch (e) { fail(`${m}/${t}/${d || 'ทั้งจังหวัด'}`, 'เปิดแท็บแล้วเกิดข้อผิดพลาด: ' + e.message); continue; }
          await sleep(60);
          check(`${m}/${t}/${d || 'ทั้งจังหวัด'}`);
        }
        // ตำบลตัวอย่าง 2 ตำบลแรกของอำเภอ
        if (d) {
          const tb = [...doc.getElementById('fTambon').options].map((o) => o.value).filter(Boolean).slice(0, 2);
          for (const tcode of tb) {
            try { setSel('fTambon', tcode); } catch (e) { fail(`${m}/${d}/ต.${tcode}`, 'เลือกตำบลแล้วเกิดข้อผิดพลาด: ' + e.message + ' @ ' + stk(e)); continue; }
            await sleep(100);
            const cur = doc.querySelector('#sideTabs .tab.active'); check(`${m}/${cur ? cur.dataset.tab : '?'}/${d}/ต.${tcode}`);
          }
          setSel('fTambon', '');
        }
        if (progress) progress(m, d, n);
      }
    }
    setSel('fDistrict', ''); goMod('overview'); await sleep(200);

    /* ตัวเลขหลักต้องสอดคล้องกัน */
    const y = 2569, tot = DA.agg(y, {}), ds = DA.D.districts.map((d) => DA.agg(y, { district: d.code }));
    const sumOf = (k) => ds.reduce((a, r) => a + (r[k] || 0), 0);
    [['planted', 0.005], ['cmd', 0.005], ['resist', 0.005], ['flood', 0.005]].forEach(([k, tol]) => {
      if (tot[k] > 0 && Math.abs(sumOf(k) - tot[k]) / tot[k] > tol) fail('สอดคล้อง', `Σอำเภอ ${k} = ${Math.round(sumOf(k))} ≠ จังหวัด ${Math.round(tot[k])}`);
    });
    if (tot.resistPct > 1 || tot.resistPct < 0) fail('สอดคล้อง', 'resistPct นอกช่วง 0–1: ' + tot.resistPct);
    if (tot.cmd > tot.standing * 1.001) fail('สอดคล้อง', 'พื้นที่ระบาด > พื้นที่ปลูก');
    const g = App.cmdGoal(null); if (g) {
      if (Math.abs(g.target - g.base * 0.7) > 1) fail('สอดคล้อง', 'เป้า ≠ ฐาน×0.7');
      if (g.replant < 0) fail('สอดคล้อง', 'พื้นที่ทดแทนติดลบ');
    }
    const S = DA.D.rep.support; if (S) {
      const bad = S.records.filter((r) => !(r.rai > 0) || (r.d && !DA.D.dByCode[r.d]));
      if (bad.length) fail('ทะเบียนสนับสนุน', bad.length + ' แถวไม่มีไร่หรือรหัสอำเภอไม่ถูกต้อง');
    }
    /* ระยะ 1: ป้ายฤดู · ฤดูที่ขาดเว้นช่อง · ทะเบียนไม่ต่อเส้นกับสถิติ · ยอดทางการ · แท็บเพราะอะไร */
    const CHS = K.Charts.charts, SEAS = ['2566/67', '2567/68', '2568/69', '2569/70'];
    const axisOk = (id) => {
      const c = CHS[id]; if (!c) return fail('ฤดู', `ไม่มีกราฟ ${id}`);
      const L = c.data.labels.map(String), i = L.indexOf(SEAS[0]);
      if (i < 0 || SEAS.some((s, k) => L[i + k] !== s)) return fail('ฤดู', `${id} แกนต้องมี ${SEAS.join(', ')} ติดกัน ได้ ${L.slice(-6).join(', ')}`);
      c.data.datasets.forEach((ds) => {
        if (ds.spanGaps) fail('ฤดู', `${id} "${ds.label}" ต้องไม่เชื่อมข้ามช่องว่าง (spanGaps)`);
        if (ds.data[i + 2] != null) fail('ฤดู', `${id} "${ds.label}" ฤดู 2568/69 ต้องเว้นว่าง`);
        if (ds.data[i + 1] != null && ds.data[i + 3] != null) fail('ฤดู', `${id} "${ds.label}" มีทั้งสถิติ 2567/68 และทะเบียน 2569/70 ในเส้นเดียว`);
      });
      return { L, c };
    };
    [...doc.getElementById('fYear').options].forEach((o) => { if (!/^ฤดู \d{4}\/\d{2} · (สถิติทางการ|ทะเบียนเกษตรกร)$/.test(o.textContent)) fail('ฤดู', 'ตัวเลือกปีต้องเป็น "ฤดู 2567/68 · สถิติทางการ" ได้ ' + o.textContent); });
    goTab('ov'); await sleep(150); axisOk('chTrendCmd'); axisOk('chTrendYield');
    goMod('prod'); await sleep(150); goTab('dash'); await sleep(150);
    const pt = axisOk('chProdTrend');
    if (pt) {
      const prodDs = pt.c.data.datasets.find((d) => d.yAxisID === 'y2'), v = (s) => prodDs && prodDs.data[pt.L.indexOf(s)];
      if (pt.L[0] !== '2551/52') fail('ฤดู', 'กราฟทั้งจังหวัดต้องเริ่มฤดู 2551/52 (สศก. 17 ฤดู) ได้ ' + pt.L[0]);
      if (v('2566/67') !== 2159618 || v('2567/68') !== 1977653) fail('ยอดทางการ', `กราฟ 2566/67 = ${v('2566/67')} 2567/68 = ${v('2567/68')}`);
    }
    const kpiText = [...doc.querySelectorAll('.kpi')].map((k) => k.innerText).join(' ');
    if (!/1,977,653/.test(kpiText) || !/ฤดู 2567\/68/.test(kpiText)) fail('ยอดทางการ', 'การ์ดผลผลิตต้องแสดง ฤดู 2567/68 = 1,977,653 ตัน');
    goTab('tbl'); await sleep(100);
    { const tx = doc.getElementById('sideBody').innerText; if (!/ฤดู 2567\/68/.test(tx) || !/1,977,653/.test(tx)) fail('ยอดทางการ', 'ตารางรายอำเภอต้องเป็นฤดู 2567/68 รวม 1,977,653 ตัน'); }
    const why = doc.querySelector('#sideTabs .tab[data-tab="why"]');
    if (!why) fail('เพราะอะไร', 'ไม่มีแท็บ "เพราะอะไร" ในโมดูลการผลิต');
    else {
      why.click(); await sleep(150);
      const tx = doc.getElementById('sideBody').innerText;
      ['2566/67', '2567/68', '−181,965', '−152,960', '+25,843', '−54,848'].forEach((s) => { if (!tx.includes(s)) fail('เพราะอะไร', 'ทั้งจังหวัด 2566/67 → 2567/68 ต้องแสดง ' + s); });
      if (!CHS.chWhy) fail('เพราะอะไร', 'ไม่มีกราฟแยกสาเหตุ chWhy');
    }
    /* ค่าประมาณการผลผลิต: หน้าสาธารณะต้องไม่มี · เจ้าหน้าที่ (เข้าสู่ระบบ) เห็นและส่งออกได้ */
    const estText = () => doc.getElementById('sideBody').innerText + ' ' + [...doc.querySelectorAll('.kpi')].map((k) => k.innerText).join(' ');
    const estDs = () => ((CHS.chProdTrend || { data: { datasets: [] } }).data.datasets.find((d) => d.label === 'ผลผลิตประมาณการ') || { data: [] }).data.filter((v) => v != null);
    const pubCheck = async (who) => {
      for (const t of ['dash', 'price']) {
        goTab(t); await sleep(150);
        if (/ประมาณการผลผลิต|มูลค่าประมาณการ|ผลผลิตประมาณการ/.test(estText())) fail('ประมาณการ', `${who}: แท็บ ${t} หน้าสาธารณะต้องไม่แสดงค่าประมาณการผลผลิต`);
        if (t === 'dash' && estDs().length) fail('ประมาณการ', `${who}: กราฟหน้าสาธารณะต้องไม่มีจุดผลผลิตประมาณการ`);
      }
      if (K.App.prodEstimate().length) fail('ประมาณการ', `${who}: prodEstimate() ต้องว่างเมื่อไม่ได้เข้าสู่ระบบ`);
    };
    goMod('prod'); await sleep(150);
    if (K.Admin) fail('ประมาณการ', 'หน้าสาธารณะต้องไม่โหลด admin.js');
    await pubCheck('ทั้งจังหวัด');
    K.App.selectDistrict('6201'); await sleep(200); await pubCheck('รายอำเภอ'); K.App.selectDistrict(null); await sleep(200);
    const goalCheck = async (staffOn) => {
      goMod('cmd'); await sleep(150); goTab('goal'); await sleep(200);
      const has = !!CHS.chCmdPath && !!doc.getElementById('chCmdPath'), tx = doc.getElementById('sideBody').innerText;
      if (!staffOn && (has || /ขยายผลต่อ|ลดระบาดถึงเป้า .* ได้ใน/.test(tx))) fail('ฉากทัศน์ใบด่าง', 'หน้าสาธารณะต้องไม่มีเส้นคาดการณ์พื้นที่ระบาดถึงปี 2573');
      if (staffOn && !has) fail('ฉากทัศน์ใบด่าง', 'เจ้าหน้าที่ต้องเห็นกราฟเส้นทางสู่เป้า (chCmdPath)');
      goMod('prod'); await sleep(150);
    };
    if (CHS.chCmdPath) { CHS.chCmdPath.destroy(); delete CHS.chCmdPath; }
    await goalCheck(false);
    K.Admin = { loggedIn: () => true, refresh() {} };       // จำลองเจ้าหน้าที่ที่เข้าสู่ระบบแล้ว
    try {
      K.App.update(); await sleep(250); await goalCheck(true); goTab('dash'); await sleep(150);
      if (!/ประมาณการผลผลิต ฤดู 2569\/70/.test(estText())) fail('ประมาณการ', 'เจ้าหน้าที่ต้องเห็นการ์ดประมาณการผลผลิต ฤดู 2569/70');
      if (estDs().length !== 1) fail('ประมาณการ', 'เจ้าหน้าที่ต้องเห็นจุดผลผลิตประมาณการ 1 จุดในกราฟ');
      const er = K.App.prodEstimate();
      if (er.length !== 12 || er[0].scope !== 'ทั้งจังหวัด' || er.some((r) => !(r.production > 0) || r.season !== '2569/70' || !(r.prodLo <= r.production && r.production <= r.prodHi)))
        fail('ประมาณการ', `prodEstimate() เจ้าหน้าที่ต้องได้ 12 แถว (จังหวัด + 11 อำเภอ) ฤดู 2569/70 ได้ ${er.length}`);
      if (!K.Exporter || typeof K.Exporter.estimateRows !== 'function' || !K.Exporter.estimateRows().length) fail('ประมาณการ', 'ส่งออก: ไม่มีชีตประมาณการสำหรับเจ้าหน้าที่');
    } finally { delete K.Admin; K.App.update(); await sleep(250); }
    if (K.Exporter && K.Exporter.estimateRows && K.Exporter.estimateRows().length) fail('ประมาณการ', 'ส่งออกหน้าสาธารณะต้องไม่มีชีตประมาณการ');
    goMod('overview'); await sleep(150);

    win.console.error = origErr;
    errs.forEach((e) => fail('console', e));
    return { checked: n, failures: fails, ok: !fails.length };
  }
  return { run };
})();
