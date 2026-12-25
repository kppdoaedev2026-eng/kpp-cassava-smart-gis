// node tools/build_official.js
// สร้าง data/official.js (หน้าเว็บ) จากสถิติทางการใน data/source เท่านั้น ไม่อ่านไฟล์ Excel และไม่มีค่าประเมิน
//  - province: ผลผลิตจังหวัดรายฤดูจาก สศก. (data/source/province_official.json)
//  - districts: สถิติรายอำเภอฤดูที่ยังไม่มีใน data/stats.js (data/source/district_official_*.csv)
//  - labels: ป้ายฤดูของรหัสปีภายในทุกปีที่ระบบใช้ คำนวณด้วย engine/season.js (สูตรเดียว ใช้ซ้ำใน tools/build_api.py)
const fs = require('fs'), path = require('path'), CASSAVA = require('../engine/season.js');
const ROOT = path.join(__dirname, '..'), rd = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const fail = (m) => { throw new Error('build_official: ' + m); };

const P = JSON.parse(rd('data/source/province_official.json'));
CASSAVA.fillGaps(P.rows).forEach((r) => { if (r.missing) fail('ฤดูจังหวัดขาดช่วง ' + r.season); });
const province = P.rows.map((r) => ({ season: r.season, planted: r.planted, harvested: r.harvested, prod: r.prod }));
const pBy = Object.fromEntries(province.map((r) => [r.season, r]));

const districts = [], csvs = fs.readdirSync(path.join(ROOT, 'data/source')).filter((f) => /^district_official_.*\.csv$/.test(f)).sort();
csvs.forEach((f) => {
  const [head, ...lines] = rd('data/source/' + f).trim().split(/\r?\n/), H = head.split(',');
  ['season', 'district_code', 'district', 'planted', 'harvested', 'production', 'source'].forEach((k) => { if (!H.includes(k)) fail(f + ' ไม่มีคอลัมน์ ' + k); });
  const rows = lines.map((l) => Object.fromEntries(l.split(',').map((v, i) => [H[i], v])));
  const season = rows[0].season, year = CASSAVA.seasonStart(season) + 1;   // สถิติทางการปี Y = ฤดู (Y−1)/Y
  if (CASSAVA.officialSeason(year) !== season) fail(f + ' ป้ายฤดูไม่ตรง');
  if (rows.length !== 11 || new Set(rows.map((r) => r.district_code)).size !== 11) fail(f + ' ต้องมีครบ 11 อำเภอ ไม่ซ้ำ');
  rows.forEach((r) => {
    if (r.season !== season) fail(f + ' มีหลายฤดูในไฟล์เดียว');
    ['planted', 'harvested', 'production'].forEach((k) => { if (!(+r[k] > 0)) fail(f + ` ${r.district} ${k} ต้องเป็นตัวเลขบวก`); });
    districts.push({ year, season, district_code: r.district_code, district: r.district, planted: +r.planted, harvested: +r.harvested, production: +r.production, source: r.source });
  });
  const pv = pBy[season]; if (!pv) fail(f + ' ไม่มียอดจังหวัดฤดู ' + season + ' ให้ตรวจ');
  [['planted', 'planted'], ['harvested', 'harvested'], ['production', 'prod']].forEach(([k, pk]) => {
    const s = rows.reduce((a, r) => a + +r[k], 0); if (s !== pv[pk]) fail(`${f} ผลรวมอำเภอ ${k} ${s} ≠ จังหวัด ${pv[pk]}`);
  });
});

const W = {}; new Function('window', rd('data/stats.js'))(W);
const years = [...new Set([...W.KPP_STATS.rows.map((r) => r.year), ...districts.map((r) => r.year)])].sort();
districts.forEach((r) => { if (W.KPP_STATS.rows.some((s) => s.year === r.year)) fail(`data/stats.js มีปี ${r.year} แล้ว ให้ลบไฟล์ CSV ฤดู ${r.season} ออก`); });
const cfg = rd('js/config.js'), reg = (cfg.match(/REGISTRY_YEARS:\s*\[([^\]]*)\]/) || [, ''])[1].split(',').map(Number).filter(Boolean);
if (!reg.length) fail('js/config.js ไม่มี REGISTRY_YEARS');
const labels = { official: Object.fromEntries(years.map((y) => [y, CASSAVA.officialSeason(y)])), registry: Object.fromEntries(reg.map((y) => [y, CASSAVA.registrySeason(y)])) };

const out = { province_source: P.source, province_url: P.url, province_note: P.note, province, districts_source: 'สำนักงานเศรษฐกิจการเกษตร (ข้อมูลเอกภาพ) รายอำเภอ', districts, labels };
fs.writeFileSync(path.join(ROOT, 'data/official.js'), '/* สร้างโดย tools/build_official.js จาก data/source — อย่าแก้มือ */\nwindow.KPP_OFFICIAL=' + JSON.stringify(out) + ';\n');
console.log(`data/official.js: จังหวัด ${province.length} ฤดู (${province[0].season}–${province[province.length - 1].season}) · อำเภอ ${districts.length} แถว · ป้ายฤดู ${years.length + reg.length} ปี`);
