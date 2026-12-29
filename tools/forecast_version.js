#!/usr/bin/env node
/* สร้าง "ฉบับคาดการณ์" สำหรับหน้า ปีหน้า (v5 ระยะ 5) จากผลของระบบ CPIS
 *
 *   node tools/forecast_version.js            → _private/forecasts/<id>.json และ _private/forecasts/latest.json
 *
 * - ไม่คำนวณสูตรใหม่ : ใช้ค่าประเมินที่ชั้นหลักฐานของ CPIS คำนวณไว้แล้ว (_private/cpis/internal/data/latest.json
 *   วิธีอยู่ใน _private/cpis/docs/4_METHOD.md) แล้วจัดรูปให้หน้าเว็บอ่าน · ป้ายฤดูใช้ engine/season.js
 * - ผลลัพธ์อยู่ใน _private/ เท่านั้น (git ไม่ติดตาม) ห้ามคัดลอกไปไฟล์ที่ git ติดตาม
 *   นำขึ้นระบบ: แอดมินเข้าสู่ระบบในหน้า next.html แล้วกด "เพิ่มฉบับคาดการณ์" เลือกไฟล์นี้ (บันทึกในชีตส่วนตัวผ่าน auth_)
 * - ไฟล์นี้ไม่มีตัวเลขคาดการณ์ มีแต่โค้ด
 */
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..');
const C = require(path.join(R, 'engine/season.js'));
const SRC = path.join(R, '_private/cpis/internal/data/latest.json'), OUT = path.join(R, '_private/forecasts');

function fail(m) { console.error('ไม่สร้างฉบับ: ' + m); process.exit(1); }
if (!fs.existsSync(SRC)) fail('ไม่พบ ' + path.relative(R, SRC) + ' (รัน CPIS ก่อน)');
const L = JSON.parse(fs.readFileSync(SRC, 'utf8'));
const est = (L.est || {}).CAS;
if (!Array.isArray(est) || !est.length) fail('ไม่มีค่าประเมินมันสำปะหลังใน CPIS');

const season = (y) => C.officialSeason(+y + 1);            // ปีเริ่มฤดู y (แบบ CPIS) = สถิติทางการปี y+1 = ฤดู y/(y+1)
const r = (v, d = 0) => (typeof v === 'number' ? +v.toFixed(d) : v);
function row(o) {
  if (!(o.lo > 0 && o.lo <= o.prod && o.prod <= o.hi)) fail(`ค่ากลางของปี ${o.y} ไม่อยู่ในช่วง`);
  if (!(o.planted > 0 && o.harvested > 0 && o.harvested <= o.planted)) fail(`พื้นที่ของปี ${o.y} ไม่ครบ`);
  return { season: season(o.y), planted: r(o.planted), harvest: r(o.harvest, 4), harvested: r(o.harvested), yield: r(o.yield, 1),
    prod: r(o.prod), lo: r(o.lo), hi: r(o.hi), how: o.how, dir: o.dir, err: o.err != null ? r(o.err, 2) : null,
    parts: (o.parts || []).map((p) => ({ name: p.name, prod: r(p.prod) })),
    survey: Array.isArray(o.survey) ? { planted: o.survey[0], prod: o.survey[1] } : null };
}
const first = est[0], built = String(L.built || '').replace(/-/g, '');
if (!/^\d{8}$/.test(built)) fail('CPIS ไม่มีวันที่สร้าง (built)');
const version = {
  schema: 1,
  id: `CAS-${first.y}-${built}`,
  crop: 'CAS', cropName: 'มันสำปะหลังโรงงาน',
  edition: L.edition || '', built: L.built,
  method: 'ชั้นหลักฐานของ CPIS: พื้นที่ปลูก × สัดส่วนเก็บเกี่ยว × ผลผลิตต่อไร่ ค่ากลางจากหลักฐานที่ไม่ขึ้นต่อกัน ช่วง 80% รวมความคลาดของวิธีในอดีต',
  rule: 'ปัจจัยเข้าสูตรได้เมื่อคลาดน้อยกว่า "ใช้ค่าปีก่อน" อย่างน้อย 10% บนอย่างน้อย 6 ฤดู',
  base: { season: season(first.lastY), prod: first.lastProd },
  next: row(first),
  ahead: est.slice(1).map(row),
  tests: (L.tests || []).filter((t) => t.crop === 'CAS').map((t) => ({ name: t.name, use: t.use, n: t.n, err: r(t.err, 2), base: r(t.base, 2), pass: !!t.pass, enough: !!t.enough })),
  evidence: (L.evidence || []).filter((e) => e.crop === 'CAS').map((e) => ({ id: e.id, on: e.on, dir: e.dir, what: e.what, val: e.val, unit: e.unit, base: e.base, baseName: e.baseName, share: !!e.share, src: e.src, note: e.note })),
  limits: [
    'สศก. ยังปรับยอดทั้งประเทศย้อนหลังได้หลังจบฤดู ค่าประเมินจะเปลี่ยนตาม',
    'โรคใบด่างยังไม่เข้าสูตร เพราะยังไม่มีข้อมูลในจังหวัดว่าระบาด 1 ไร่ทำให้ผลผลิตหายเท่าไร',
    'ฤดูที่ยังไม่จบยังไม่มีวิธีใดผ่านเกณฑ์ ค่ากลางเป็นค่าเฉลี่ยของหลักฐานน้ำหนักเท่ากัน',
    'พื้นที่ยืนต้นในรายงานใบด่างสวนทางกับยอดทะเบียน ต้องสอบทานกับกลุ่มอารักขาพืช',
  ],
};
if (C.seasonStart(version.next.season) !== C.seasonStart(version.base.season) + 1) fail('ฤดูคาดการณ์ต้องต่อจากฤดูทางการล่าสุด');
if (!version.tests.some((t) => t.pass)) fail('ไม่มีหลักฐานใดผ่านเกณฑ์');

fs.mkdirSync(OUT, { recursive: true });
const js = JSON.stringify(version, null, 1);
fs.writeFileSync(path.join(OUT, version.id + '.json'), js);
fs.writeFileSync(path.join(OUT, 'latest.json'), js);
console.log(`สร้างฉบับ ${version.id} (${version.next.season}${version.ahead.length ? ' + ' + version.ahead.map((a) => a.season).join(', ') : ''}) → ${path.relative(R, OUT)}/`);
