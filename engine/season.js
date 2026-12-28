/* เครื่องคำนวณมันสำปะหลัง : ฟังก์ชันล้วน ใช้ได้ทั้งในหน้าเว็บ Node และ Apps Script
 * ไม่มีตัวเลขคาดการณ์ฝังอยู่ในไฟล์นี้ จึงอยู่ใน repo สาธารณะได้ */
var CASSAVA = (function () {
  function pad(y) { return y + '/' + ('0' + (y + 1) % 100).slice(-2); }
  /** ป้ายปี -> ฤดู : สถิติทางการปี Y = (Y-1)/Y ; ทะเบียนเกษตรกรปี Y = Y/(Y+1) */
  function officialSeason(y) { return pad(+y - 1); }
  function registrySeason(y) { return pad(+y); }
  function seasonStart(s) { var m = /^(\d{4})\/(\d{2})$/.exec(s); if (!m || (+m[1] + 1) % 100 !== +m[2]) throw new Error('ฤดูต้องเป็นแบบ 2567/68: ' + s); return +m[1]; }
  /** เรียงฤดูต่อเนื่อง ฤดูที่ไม่มีข้อมูลเป็น null เพื่อให้กราฟเว้นช่อง ไม่ลากเส้นข้าม */
  function fillGaps(rows) {
    var by = {}, ys = rows.map(function (r) { var y = seasonStart(r.season); if (by[y]) throw new Error('ฤดูซ้ำ ' + r.season); by[y] = r; return y; }), out = [];
    if (!ys.length) return out; for (var y = Math.min.apply(null, ys); y <= Math.max.apply(null, ys); y++) out.push(by[y] || { season: pad(y), missing: true }); return out;
  }
  function mean(a) { return a.reduce(function (s, v) { return s + v; }, 0) / a.length; }
  function quantile(a, q) { var s = a.slice().sort(function (x, y) { return x - y; }), i = (s.length - 1) * q, f = Math.floor(i); return s[f] + (s[Math.min(f + 1, s.length - 1)] - s[f]) * (i - f); }
  function check(v) { if (!Array.isArray(v) || v.some(function (x) { return typeof x !== 'number' || !(x > 0) || !isFinite(x); })) throw new Error('ต้องเป็นชุดตัวเลขบวกต่อเนื่องไม่มีช่องว่าง'); }

  /* วิธีคาดการณ์ : (ข้อมูลในอดีต, ล่วงหน้ากี่ฤดู) -> ค่า */
  var METHODS = {
    last: function (v) { return v[v.length - 1]; },
    mean3: function (v) { return mean(v.slice(-3)); },
    drift: function (v, h) { return v[v.length - 1] + (v[v.length - 1] - v[0]) / (v.length - 1) * h; },
    trend: function (v, h) { var n = v.length, mx = (n - 1) / 2, my = mean(v), a = 0, b = 0; v.forEach(function (y, i) { a += (i - mx) * (y - my); b += (i - mx) * (i - mx); }); return my + a / b * (n - 1 + h - mx); }
  };
  /** ทดสอบย้อนหลังแยกตามระยะ : ใช้เฉพาะข้อมูลก่อนหน้าทำนาย แล้วเทียบค่าจริง คืนความคลาดเฉลี่ยเป็นร้อยละ */
  function backtest(v, maxH, min) {
    check(v); min = min || 6; var out = [];
    for (var h = 1; h <= (maxH || 5); h++) { var r = { h: h, n: 0, err: {} }; Object.keys(METHODS).forEach(function (m) { var e = []; for (var i = min; i <= v.length - h; i++) e.push(Math.abs(METHODS[m](v.slice(0, i), h) / v[i + h - 1] - 1) * 100); r.n = e.length; r.err[m] = e.length ? mean(e) : null; }); out.push(r); } return out;
  }
  /** วิธีอื่นถูกเลือกได้เมื่อชนะ "ใช้ค่าฤดูล่าสุด" อย่างน้อย 10% บนอย่างน้อย 6 ครั้ง */
  function choose(row) { var best = 'last'; if (row.n >= 6) Object.keys(row.err).forEach(function (m) { if (row.err[m] <= row.err.last * 0.9 && row.err[m] < row.err[best]) best = m; }); return best; }
  /** ในอดีต เมื่อผ่านไป h ฤดู ค่าเปลี่ยนไปกี่เท่า : ใช้กำหนดขอบฉากทัศน์จากของจริง ไม่ใช่ตัวเลขที่ตั้งเอง */
  function spread(v, h) { check(v); var r = []; for (var i = 0; i + h < v.length; i++) r.push(v[i + h] / v[i]); if (r.length < 6) return { n: r.length, enough: false }; return { n: r.length, enough: true, low: quantile(r, 0.1), mid: quantile(r, 0.5), high: quantile(r, 0.9) }; }
  /** ฉากทัศน์ : ค่าฐาน x ตัวคูณที่ระบุ ; ผลผลิตต้องเท่ากับ พื้นที่ x สัดส่วนเก็บเกี่ยว x ผลผลิตต่อไร่ เสมอ */
  function scenario(base, k) { k = k || {}; ['planted', 'harvest', 'yield'].forEach(function (f) { if (!(base[f] > 0)) throw new Error('ขาดค่าฐาน ' + f); }); var p = base.planted * (k.planted || 1), h = Math.min(1, base.harvest * (k.harvest || 1)), y = base.yield * (k.yield || 1); return { planted: p, harvest: h, yield: y, prod: p * h * y / 1000, assume: { planted: k.planted || 1, harvest: k.harvest || 1, yield: k.yield || 1 } }; }
  /** แยกว่าผลผลิตเปลี่ยนเพราะอะไร (LMDI) : สามส่วนรวมกันเท่ากับผลต่างพอดี หน่วยตัน */
  function explain(a, b) {
    [a, b].forEach(function (r) { if (!(r.planted > 0 && r.harvested > 0 && r.prod > 0)) throw new Error('ต้องมีพื้นที่ปลูก เก็บเกี่ยว และผลผลิต ครบทั้งสองฤดู'); });
    var L = a.prod === b.prod ? a.prod : (b.prod - a.prod) / Math.log(b.prod / a.prod), f = function (x, y) { return L * Math.log(y / x); };
    return { change: b.prod - a.prod, planted: f(a.planted, b.planted), harvest: f(a.harvested / a.planted, b.harvested / b.planted), yield: f(a.prod / a.harvested, b.prod / b.harvested) };
  }
  /** ให้คะแนนเมื่อยอดจริงออก */
  function score(fc, actual) { return { error: (fc.prod / actual - 1) * 100, inside: actual >= fc.lo && actual <= fc.hi, betterThanLast: Math.abs(fc.prod - actual) < Math.abs(fc.last - actual) }; }
  /** แยกสาเหตุแบบสองส่วน (LMDI) สำหรับฤดูที่ไม่มีพื้นที่ปลูก : พื้นที่เก็บเกี่ยว และผลผลิตต่อไร่ รวมกันเท่าผลต่างพอดี */
  function explainHarvested(a, b) {
    [a, b].forEach(function (r) { if (!(r.harvested > 0 && r.prod > 0)) throw new Error('ต้องมีพื้นที่เก็บเกี่ยวและผลผลิต ครบทั้งสองฤดู'); });
    var L = a.prod === b.prod ? a.prod : (b.prod - a.prod) / Math.log(b.prod / a.prod), f = function (x, y) { return L * Math.log(y / x); };
    return { change: b.prod - a.prod, harvested: f(a.harvested, b.harvested), yield: f(a.prod / a.harvested, b.prod / b.harvested) };
  }
  return { officialSeason: officialSeason, registrySeason: registrySeason, seasonStart: seasonStart, fillGaps: fillGaps, METHODS: METHODS, backtest: backtest, choose: choose, spread: spread, scenario: scenario, explain: explain, explainHarvested: explainHarvested, score: score };
})();
if (typeof module !== 'undefined') module.exports = CASSAVA;
