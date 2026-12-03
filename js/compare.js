/* ---------- หน้าตาแบบใหม่ (ตัวอย่าง) + เปรียบเทียบอำเภอ ----------
   เป็นค่าเริ่มต้นแล้ว (v4.16) · ?ui=1 กลับแบบเดิม · ?ui=2 กลับมาแบบใหม่
   การเปรียบเทียบใช้เฉพาะข้อมูลปีเดียวกัน (2569) และผลผลิตต่อไร่จากสถิติทางการปีล่าสุด — ไม่เทียบทะเบียน 2569 กับสถิติทางการ */
window.KPP = window.KPP || {};
KPP.UI2 = (function () {
  // หน้าตาใหม่เป็นค่าเริ่มต้นตั้งแต่ v4.16 · ?ui=1 = กลับแบบเดิม (จำไว้) · ?ui=2 = กลับมาแบบใหม่
  try {
    const q = new URLSearchParams(location.search).get('ui');
    if (q === '1') localStorage.setItem('kpp.ui', '1');
    if (q === '2') localStorage.removeItem('kpp.ui');
    return q === '2' || (q !== '1' && localStorage.getItem('kpp.ui') !== '1');
  } catch (e) { return new URLSearchParams(location.search).get('ui') !== '1'; }
})();

KPP.Compare = (function () {
  const MAX = 4;
  const S = { sel: null, rank: 'cmdPct' };
  const $ = (id) => document.getElementById(id);
  const ICONS = {
    overview: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
    prod: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
    cmd: '<path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.5 19 2c1 2 2 4.2 2 8 0 5.5-4.8 10-10 10Z"/><path d="M2 21c0-3 1.9-5.5 5.1-6.1 2.4-.5 4.9-2 5.9-3.9"/>',
    rootrot: '<path d="M7 16.3c2.2 0 4-1.8 4-4 0-1.2-.6-2.3-1.7-3.1S7.4 7.2 7 5.9c-.3 1.3-1.1 2.6-2.3 3.3S3 11.1 3 12.3c0 2.2 1.8 4 4 4z"/><path d="M12.6 6.6A11 11 0 0 0 14 3c.5 2.5 2 4.9 4 6.5s3 3.5 3 5.5a6.98 6.98 0 0 1-11.9 5"/>',
    soil: '<path d="m12 2 10 5-10 5L2 7l10-5z"/><path d="m2 17 10 5 10-5"/><path d="m2 12 10 5 10-5"/>',
    compare: '<path d="M3 3v18h18"/><rect x="7" y="12" width="3" height="6" rx=".5"/><rect x="12" y="8" width="3" height="10" rx=".5"/><rect x="17" y="5" width="3" height="13" rx=".5"/>'
  };
  const svg = (k) => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[k]}</svg>`;

  function metrics() {
    const DA = KPP.Data, A = KPP.App, ly = Math.max(...Object.keys(DA.D.official).map(Number));
    return [
      { k: 'planted', l: 'พื้นที่ปลูกขึ้นทะเบียน', u: 'ไร่', good: 0, total: true, get: (d) => DA.agg(2569, { district: d }).planted },
      { k: 'coverage', l: 'ขึ้นทะเบียนแล้ว', pct: true, good: 1, get: (d) => DA.agg(2569, { district: d }).coverage },
      { k: 'cmdPct', l: 'พื้นที่เป็นโรคใบด่าง', pct: true, good: -1, get: (d) => DA.agg(2569, { district: d }).cmdPct },
      { k: 'resistPct', l: 'ปลูกพันธุ์ทนโรค', pct: true, good: 1, get: (d) => DA.agg(2569, { district: d }).resistPct },
      { k: 'floodPct', l: 'พื้นที่เสี่ยงน้ำท่วม', pct: true, good: -1, get: (d) => DA.agg(2569, { district: d }).floodPct },
      { k: 'rrIndex', l: 'คะแนนเสี่ยงรากเน่า', u: '/100', good: -1, get: (d) => DA.agg(2569, { district: d }).rrIndex },
      { k: 'yield', l: `ผลผลิตต่อไร่ (ปี ${ly})`, u: 'กก./ไร่', good: 1, get: (d) => DA.agg(ly, { district: d }).yield },
      { k: 'prog', l: 'ส่งเสริม/แจกพันธุ์ ปี 2569', u: 'ไร่', good: 0, total: true, get: (d) => A.programYear(d).tot.rai },
      { k: 'goal', l: 'เป้าลดโรค 30%: เปลี่ยนพันธุ์แล้ว', pct: true, good: 1, get: (d) => { const g = A.cmdGoal(d); return g && g.replant > 0 ? Math.min(1, U().safeDiv(A.doneTotal(d).lo, g.replant) || 0) : null; } }
    ];
  }
  const U = () => KPP.U;
  const fmt = (m, v) => (!U().isNum(v) ? '–' : m.pct ? U().pct(v) + (m.k === 'coverage' && v > 1 ? '*' : '') : U().fmt(v)) + (U().isNum(v) && m.u && !m.pct ? ` <small>${m.u}</small>` : '');

  function build() {
    const DA = KPP.Data, M = metrics(), dists = DA.D.districts;
    const all = {}; dists.forEach((d) => { all[d.code] = {}; M.forEach((m) => { all[d.code][m.k] = m.get(d.code); }); });
    const prov = {}; M.forEach((m) => { prov[m.k] = m.get(null); });
    if (!S.sel) {
      const st = KPP.App.state;
      S.sel = dists.slice().sort((a, b) => (all[b.code].planted || 0) - (all[a.code].planted || 0)).slice(0, MAX).map((d) => d.code);
      if (st.district && !S.sel.includes(st.district)) S.sel = [st.district, ...S.sel.slice(0, MAX - 1)];
    }
    return { M, dists, all, prov };
  }

  function render() {
    const { M, dists, all, prov } = build(), u = U(), name = (c) => (KPP.Data.D.dByCode[c] || {}).name || c;
    const picks = dists.map((d) => `<button type="button" class="cmp-pick ${S.sel.includes(d.code) ? 'on' : ''}" data-d="${d.code}" aria-pressed="${S.sel.includes(d.code)}">${u.esc(d.name)}</button>`).join('');
    const rows = M.map((m) => {
      const cv = (v) => (m.k === 'coverage' && u.isNum(v) ? Math.min(1, v) : v), vals = S.sel.map((c) => cv(all[c][m.k])).filter(u.isNum);
      const max = Math.max(...dists.map((d) => all[d.code][m.k]).filter(u.isNum), 1e-9);
      const best = m.good && vals.length > 1 ? (m.good > 0 ? Math.max(...vals) : Math.min(...vals)) : null;
      const worst = m.good && vals.length > 1 ? (m.good > 0 ? Math.min(...vals) : Math.max(...vals)) : null;
      const cell = (c) => {
        const v = all[c][m.k], w = cv(v), cls = !u.isNum(v) || best === worst ? '' : w === best ? 'best' : w === worst ? 'worst' : '';
        return `<td class="${cls}"><div class="cmp-v">${fmt(m, v)}</div><div class="cmp-bar"><i style="width:${u.isNum(v) ? Math.max(2, 100 * v / max).toFixed(1) : 0}%"></i></div></td>`;
      };
      return `<tr><th scope="row">${m.l}</th>${S.sel.map(cell).join('')}<td class="prov">${m.total ? `<span title="ผลรวมทั้งจังหวัด">รวม ${fmt(m, prov[m.k])}</span>` : fmt(m, prov[m.k])}</td></tr>`;
    }).join('');
    const rm = M.find((m) => m.k === S.rank) || M[2];
    const ranked = dists.map((d) => ({ c: d.code, n: d.name, v: all[d.code][rm.k] })).filter((r) => u.isNum(r.v)).sort((a, b) => b.v - a.v);
    const rmax = Math.max(...ranked.map((r) => r.v), 1e-9), pv = prov[rm.k];
    const pline = !rm.total && u.isNum(pv) ? `<i class="cmp-avg" style="left:${(100 * pv / rmax).toFixed(1)}%" title="ทั้งจังหวัด ${rm.pct ? u.pct(pv) : u.fmt(pv)}"></i>` : '';
    $('cmpBody').innerHTML = `
      <p class="cmp-hint">เลือกได้ไม่เกิน ${MAX} อำเภอ · <b class="g">สีเขียว</b> = ดีที่สุด <b class="r">สีแดง</b> = ต้องเร่งแก้ ในกลุ่มที่เลือก · แถบสีเทียบกับอำเภอที่ค่าสูงสุดในจังหวัด</p>
      <div class="cmp-picks" role="group" aria-label="เลือกอำเภอ">${picks}</div>
      <div class="table-wrap"><table class="cmp-table"><thead><tr><th></th>${S.sel.map((c) => `<th><button type="button" class="cmp-go" data-go="${c}" title="ดูอำเภอนี้บนแผนที่">${u.esc(name(c))} ›</button></th>`).join('')}<th class="prov">ทั้งจังหวัด</th></tr></thead><tbody>${rows}</tbody></table></div>
      <h3 class="cmp-h">จัดอันดับทั้ง 11 อำเภอ</h3>
      <div class="cmp-seg" role="tablist">${M.filter((m) => !m.total).map((m) => `<button type="button" role="tab" data-rank="${m.k}" class="${m.k === rm.k ? 'on' : ''}">${m.l}</button>`).join('')}</div>
      <div class="cmp-rank">${ranked.map((r) => `<div class="cmp-r ${S.sel.includes(r.c) ? 'on' : ''}"><span>${u.esc(r.n)}</span><div class="cmp-track"><i style="width:${(100 * r.v / rmax).toFixed(1)}%"></i>${pline}</div><b>${rm.pct ? u.pct(r.v) : u.fmt(r.v)}</b></div>`).join('')}</div>
      ${pline ? `<p class="cmp-hint">เส้นประ = ค่าของทั้งจังหวัด (${rm.pct ? u.pct(pv) : u.fmt(pv)})</p>` : ''}
      <p class="cmp-note">* ทะเบียนมากกว่าพื้นที่ปลูกตามรายงานสำรวจ (ตัวเลขสองแหล่งเก็บต่างเวลา) · แถวที่เป็นยอดรวม (ไร่) ไม่ระบายสีดี/แย่ เพราะอำเภอใหญ่ย่อมมีตัวเลขมากกว่า<br>ทุกตัวเลขเป็นปี 2569 จากทะเบียนเกษตรกรและรายงานของจังหวัด ยกเว้นผลผลิตต่อไร่ใช้สถิติทางการปีล่าสุด · ทะเบียนยังไม่ครบทุกอำเภอเท่ากัน ควรอ่านคู่กับแถว "ขึ้นทะเบียนแล้ว"</p>`;
  }

  function open() { $('cmpModal').hidden = false; render(); }
  function init() {
    if (!KPP.UI2) return;
    document.body.classList.add('ui2');
    const f = document.createElement('link'); f.rel = 'stylesheet'; f.href = 'https://fonts.googleapis.com/css2?family=Noto+Sans+Thai:wght@400;500;600;700&display=swap'; document.head.appendChild(f);
    document.querySelectorAll('.mod[data-mod]').forEach((b) => { const s = b.querySelector('span'); if (s && ICONS[b.dataset.mod]) s.innerHTML = svg(b.dataset.mod); });
    const btn = document.createElement('button'); btn.className = 'btn sm cmp-open'; btn.id = 'btnCompare'; btn.type = 'button';
    btn.setAttribute('aria-label', 'เปรียบเทียบอำเภอ'); btn.innerHTML = `${svg('compare')}<span>เปรียบเทียบอำเภอ</span>`;
    const reset = $('btnReset'); if (reset) reset.before(btn);
    const m = document.createElement('div'); m.className = 'modal'; m.id = 'cmpModal'; m.hidden = true; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); m.setAttribute('aria-labelledby', 'cmpTitle');
    m.innerHTML = '<div class="modal-card"><div class="modal-h"><h2 id="cmpTitle">เปรียบเทียบอำเภอ <small>ปี 2569</small></h2><button class="btn icon" data-close aria-label="ปิด">✕</button></div><div class="modal-b" id="cmpBody"></div></div>';
    document.body.appendChild(m);
    btn.addEventListener('click', open);
    m.addEventListener('click', (e) => {
      if (e.target === m || e.target.closest('[data-close]')) { m.hidden = true; return; }
      const p = e.target.closest('.cmp-pick');
      if (p) {
        const c = p.dataset.d, i = S.sel.indexOf(c);
        if (i >= 0) { if (S.sel.length > 1) S.sel.splice(i, 1); } else { if (S.sel.length >= MAX) S.sel.shift(); S.sel.push(c); }
        render(); return;
      }
      const r = e.target.closest('[data-rank]'); if (r) { S.rank = r.dataset.rank; render(); return; }
      const g = e.target.closest('[data-go]'); if (g) { m.hidden = true; if (KPP.App.state.district !== g.dataset.go || KPP.App.state.tambon) KPP.App.selectDistrict(g.dataset.go); }
    });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') m.hidden = true; });
  }
  return { init, open, render, svg };
})();
