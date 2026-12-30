// node tests/season.test.js
const fs = require('fs'), path = require('path'), assert = require('assert'), C = require('../engine/season.js');
const O = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/source/province_official.json'), 'utf8')).rows, by = Object.fromEntries(O.map(r => [r.season, r])), prod = O.map(r => r.prod);
const S = {}; new Function('window', fs.readFileSync(path.join(__dirname, '../data/stats.js'), 'utf8'))(S);
let n = 0; const t = (a, f) => { f(); n++; console.log('ผ่าน', a); }, near = (a, b, e) => assert(Math.abs(a - b) <= e, a + ' ไม่ใกล้ ' + b);
t('ป้ายปี: สถิติ 2567 = 2566/67, ทะเบียน 2569 = 2569/70 ห่างกัน 3 ฤดู', () => { assert.equal(C.officialSeason(2567), '2566/67'); assert.equal(C.registrySeason(2569), '2569/70'); assert.equal(C.seasonStart('2569/70') - C.seasonStart('2566/67'), 3); assert.equal(C.officialSeason(2600), '2599/00'); assert.throws(() => C.seasonStart('2567/69')); });
t('ฤดูที่ขาดต้องเว้นช่อง', () => { const r = C.fillGaps([{ season: '2566/67' }, { season: '2569/70' }]); assert.deepEqual(r.map(x => [x.season, !!x.missing]), [['2566/67', false], ['2567/68', true], ['2568/69', true], ['2569/70', false]]); assert.throws(() => C.fillGaps([{ season: '2566/67' }, { season: '2566/67' }]), /ซ้ำ/); });
t('ข้อมูลจังหวัด 17 ฤดูต่อเนื่อง ค่าสำคัญตรง สศก.', () => { assert.equal(O.length, 17); assert(!C.fillGaps(O).some(r => r.missing)); assert.equal(by['2566/67'].prod, 2159618); assert.equal(by['2567/68'].prod, 1977653); });
t('ยอดรวมอำเภอในระบบเดิม เทียบ สศก. ต่างไม่เกิน 1% ทุกฤดูที่มีคู่', () => { let k = 0; const g = {}; S.KPP_STATS.rows.forEach(r => g[r.year] = (g[r.year] || 0) + r.production); Object.keys(g).forEach(y => { const o = by[C.officialSeason(y)]; if (!o) return; k++; assert(Math.abs(g[y] / o.prod - 1) < 0.01, y + ' ' + g[y] + ' ' + o.prod); }); assert(k >= 9, k); });
t('ทดสอบย้อนหลัง: ตรงกับที่คำนวณอิสระด้วย Python', () => { const b = C.backtest(prod, 5); [6.2, 6.8, 8.5, 8.0, 9.0].forEach((v, i) => near(b[i].err.last, v, .051)); [13.0, 18.6, 23.4, 29.1, 35.4].forEach((v, i) => near(b[i].err.trend, v, .051)); assert.deepEqual(b.map(r => r.n), [11, 10, 9, 8, 7]); });
t('ห้ามเห็นอนาคต: แก้ค่าฤดูสุดท้ายแล้วคำทำนายก่อนหน้านั้นไม่เปลี่ยน', () => { const v = prod.slice(); v[16] *= 3; const f = x => C.METHODS.trend(x.slice(0, 16), 1); assert.equal(f(v), f(prod)); });
t('เลือกวิธี: ชนะไม่ถึง 10% หรือทดสอบไม่ถึง 6 ครั้ง ให้ใช้ค่าฤดูล่าสุด', () => { assert.equal(C.choose({ n: 10, err: { last: 10, mean3: 9.5 } }), 'last'); assert.equal(C.choose({ n: 5, err: { last: 10, mean3: 1 } }), 'last'); assert.equal(C.choose({ n: 6, err: { last: 10, mean3: 8.9 } }), 'mean3'); });
t('ขอบฉากทัศน์มาจากอดีต และข้อมูลน้อยต้องบอกว่าไม่พอ', () => { const s = C.spread(prod, 3); assert(s.enough && s.low < s.mid && s.mid < s.high && s.low > .5 && s.high < 2); assert.equal(C.spread([1, 2, 3], 1).enough, false); });
t('ฉากทัศน์: ผลผลิตเท่ากับผลคูณเสมอ และเก็บเกี่ยวไม่เกินพื้นที่ปลูก', () => { const r = C.scenario({ planted: 1000, harvest: .97, yield: 3000 }, { planted: .9, harvest: 1.2 }); assert.equal(r.harvest, 1); near(r.prod, 2700, 1e-9); assert.throws(() => C.scenario({ planted: 1 })); });
t('แยกสาเหตุสองส่วน (ฤดูไม่มีพื้นที่ปลูก): รวมเท่าผลต่างพอดี', () => { const e = C.explainHarvested(by['2551/52'], by['2552/53']); assert.equal(e.change, by['2552/53'].prod - by['2551/52'].prod); near(e.harvested + e.yield, e.change, 1e-6); assert.throws(() => C.explainHarvested({ harvested: 0, prod: 1 }, by['2552/53'])); });
t('แยกสาเหตุ: สามส่วนรวมเท่าผลต่างพอดี', () => { const e = C.explain(by['2566/67'], by['2567/68']); assert.equal(e.change, 1977653 - 2159618); near(e.planted + e.harvest + e.yield, e.change, 1e-6); console.log('   2566/67→2567/68 ตัน:', Object.fromEntries(Object.entries(e).map(([k, v]) => [k, Math.round(v)]))); assert.throws(() => C.explain(by['2551/52'], by['2567/68'])); });
t('ให้คะแนนถูกทั้งในและนอกช่วง', () => { const s = C.score({ prod: 110, lo: 90, hi: 120, last: 130 }, 100); near(s.error, 10, 1e-9); assert(s.inside && s.betterThanLast); assert(!C.score({ prod: 110, lo: 105, hi: 120, last: 100 }, 100).inside); });
t('ข้อมูลมีช่องว่างหรือศูนย์ต้องหยุด', () => { assert.throws(() => C.backtest([1, null, 3])); assert.throws(() => C.spread([1, 0, 3], 1)); });
t('ไฟล์ที่ขึ้น GitHub ไม่มีคาดการณ์ผลผลิตหรือเอกสารภายใน', () => { const g = fs.readFileSync(path.join(__dirname, '../.gitignore'), 'utf8'); assert(/^_private\/$/m.test(g) && /^\/CLAUDE\.md$/m.test(g)); const tr = require('child_process').execSync('git ls-files -co --exclude-standard', { cwd: path.join(__dirname, '..'), encoding: 'utf8' }).split('\n'); assert(!tr.some(f => /^_private\/|^CLAUDE\.md$/.test(f))); });
// ระยะ 1: ข้อมูลทางการที่หน้าเว็บและ API ใช้ ต้องตรงกับแหล่งใน data/source
const loadJs = (f) => { const w = {}; new Function('window', fs.readFileSync(path.join(__dirname, '..', f), 'utf8'))(w); return w; };
const DC = fs.readFileSync(path.join(__dirname, '../data/source/district_official_2567_68.csv'), 'utf8').trim().split(/\r?\n/).slice(1).map(l => l.split(','));
t('หน้าเว็บใช้ข้อมูลทางการชุดเดียวกับแหล่ง: จังหวัด 17 ฤดู และอำเภอ 2567/68 รวมเท่ายอดจังหวัด', () => {
  const W = loadJs('data/official.js').KPP_OFFICIAL; assert(W, 'ไม่มี data/official.js');
  assert.deepEqual(W.province.map(r => [r.season, r.planted, r.harvested, r.prod]), O.map(r => [r.season, r.planted, r.harvested, r.prod]));
  const d = W.districts.filter(r => r.season === '2567/68'); assert.equal(d.length, 11);
  assert.deepEqual(d.map(r => [r.district_code, r.planted, r.harvested, r.production]), DC.map(r => [r[1], +r[3], +r[4], +r[5]]));
  ['planted', 'harvested'].forEach(k => assert.equal(d.reduce((s, r) => s + r[k], 0), by['2567/68'][k], k));
  assert.equal(d.reduce((s, r) => s + r.production, 0), 1977653);
  d.forEach(r => assert.equal(r.year, 2568)); // รหัสปีภายใน: สถิติปี 2568 = ฤดู 2567/68
  Object.entries(W.labels.official).forEach(([y, s]) => assert.equal(s, C.officialSeason(+y))); Object.entries(W.labels.registry).forEach(([y, s]) => assert.equal(s, C.registrySeason(+y)));
});
t('API: production.json มีช่อง season ครบทุกแถว ช่องเดิมไม่หาย และ province.json ตรงแหล่ง 17 ฤดู', () => {
  const P = JSON.parse(fs.readFileSync(path.join(__dirname, '../api/v1/production.json'), 'utf8')), V = JSON.parse(fs.readFileSync(path.join(__dirname, '../api/v1/province.json'), 'utf8'));
  P.rows.forEach(r => { ['year', 'district_code', 'district', 'planted_rai', 'harvested_rai', 'production_ton', 'yield_kg_per_rai'].forEach(k => assert(k in r, k)); assert.equal(r.season, C.officialSeason(r.year)); });
  const s = y => P.rows.filter(r => r.season === y).reduce((a, r) => a + r.production_ton, 0); assert.equal(s('2566/67'), 2159618); assert.equal(s('2567/68'), 1977653);
  assert.deepEqual(V.rows.map(r => [r.season, r.planted_rai, r.harvested_rai, r.production_ton]), O.map(r => [r.season, r.planted, r.harvested, r.prod]));
  assert(!/คาดการณ์|ประมาณการ|forecast/i.test(JSON.stringify(V)), 'province.json ต้องมีแต่สถิติที่จบฤดูแล้ว');
});

// ระยะ 5: หน้า "เพราะอะไร" (สาธารณะ) โหลดเฉพาะสถิติทางการ ไม่มีคาดการณ์ ทุกฤดูแยกสาเหตุได้ครบ และรายเดือนมาจาก สศก. ครบ 100%
t('หน้าเพราะอะไร: ไม่มีคาดการณ์ ทุกฤดูแยกสาเหตุรวมเท่าผลต่าง รายเดือนมีแหล่ง', () => {
  const fs = require('fs'), path = require('path'), R = path.join(__dirname, '..');
  const html = fs.readFileSync(path.join(R, 'why.html'), 'utf8');
  const js = ['js/why.js', 'js/lib/why_core.js', 'js/lib/piles3d.js'].map((f) => fs.readFileSync(path.join(R, f), 'utf8')).join('\n');
  const srcs = [...html.matchAll(/src="([^"?]+)/g)].map((m) => m[1]);
  assert.deepStrictEqual(srcs.filter((s) => s.startsWith('data/')).sort(), ['data/official.js', 'data/stats.js']);
  ['data/reports.js', 'js/admin.js', 'js/app.js', 'js/data.js'].forEach((f) => assert.ok(!srcs.includes(f), 'why.html ต้องไม่โหลด ' + f));
  assert.ok(!/ประมาณการ|คาดการณ์ผลผลิต|cmdPath|prodEstimate|registry|backtest|scenario\(/.test(js.replace(/ไม่มีค่าคาดการณ์/g, '')), 'why.js ต้องไม่มีค่าประมาณ/คาดการณ์');
  assert.ok(!/Math\.log/.test(js), 'why.js ต้องไม่เขียนสูตรแยกสาเหตุซ้ำ ใช้ engine/season.js');
  const W = {}; new Function('window', fs.readFileSync(path.join(R, 'data/official.js'), 'utf8'))(W);
  const P = W.KPP_OFFICIAL.province; let n3 = 0, n2 = 0;
  P.forEach((b, i) => { const a = P[i - 1]; if (!a) return;
    if (a.planted > 0 && b.planted > 0) { const e = C.explain(a, b); near(e.planted + e.harvest + e.yield, e.change, 1e-6); n3++; }
    else { const e = C.explainHarvested(a, b); near(e.harvested + e.yield, e.change, 1e-6); n2++; } });
  assert.strictEqual(n3 + n2, P.length - 1, 'ทุกคู่ฤดูต้องแยกสาเหตุได้');
  const M = W.KPP_OFFICIAL.month; assert.ok(M && /catalog\.oae\.go\.th/.test(M.url), 'รายเดือนต้องมีแหล่ง สศก.');
  Object.entries(M.seasons).forEach(([s, v]) => { assert.strictEqual(v.length, 12); near(v.reduce((a, x) => a + x, 0), 100, 0.1); assert.ok(P.some((r) => r.season === s)); });
  assert.ok(fs.existsSync(path.join(R, 'assets/3d/cassava_root.glb')), 'ต้องมีโมเดลหัวมันจาก Blender');
  console.log(`   แยกสามส่วน ${n3} คู่ · สองส่วน ${n2} คู่ · รายเดือน ${Object.keys(M.seasons).join(', ')}`);
});

// ระยะ 5: หน้านำเสนอ (สาธารณะ) ใช้โมดูลร่วม ไม่โหลดคาดการณ์ ฉากเจ้าหน้าที่ยังไม่เปิด
t('หน้านำเสนอ: ไม่มีคาดการณ์ ใช้โมดูลร่วม ฉากเจ้าหน้าที่ปิดไว้', () => {
  const fs = require('fs'), path = require('path'), R = path.join(__dirname, '..');
  const html = fs.readFileSync(path.join(R, 'present.html'), 'utf8'), js = fs.readFileSync(path.join(R, 'js/present.js'), 'utf8');
  const srcs = [...html.matchAll(/src="([^"?]+)/g)].map((m) => m[1]);
  assert.deepStrictEqual(srcs.filter((s) => s.startsWith('data/')).sort(), ['data/official.js', 'data/stats.js']);
  ['data/reports.js', 'js/admin.js', 'js/app.js', 'js/data.js'].forEach((f) => assert.ok(!srcs.includes(f), 'present.html ต้องไม่โหลด ' + f));
  assert.ok(!/ประมาณการ|คาดการณ์ผลผลิต|cmdPath|prodEstimate|registry|backtest|scenario\(|apps_script|fetch\([^)]*(exec|script\.google)/.test(js.replace(/ไม่มีค่าคาดการณ์/g, '')), 'present.js ต้องไม่มีค่าประมาณ/คาดการณ์');
  assert.ok(!/Math\.log/.test(js), 'present.js ต้องไม่เขียนสูตรแยกสาเหตุซ้ำ');
  assert.ok(/from '\.\/lib\/why_core\.js'/.test(js) && /from '\.\/lib\/piles3d\.js'/.test(js), 'ต้องใช้โมดูลร่วมกับหน้าเพราะอะไร');
  assert.ok(/island\.html\?embed/.test(js), 'ปกใช้หน้าเกาะแบบฝัง ไม่คัดลอกโค้ด');
  const staff = [...js.matchAll(/\{ id: '(\w+)', who: 'staff'[^}]*/g)].map((m) => m[0]);
  assert.ok(staff.length >= 3 && staff.filter((s) => !/id: 'next'/.test(s)).every((s) => /ready: false/.test(s)), 'ฉากเจ้าหน้าที่ที่หน้ายังไม่เสร็จต้องปิดไว้');
  assert.ok(/canPlay = \(s\) => \(s\.who === 'public' \? s\.ready !== false : s\.id === 'next' && !!FC\)/.test(js), 'ฉากเจ้าหน้าที่เล่นได้เฉพาะเมื่อโหลดฉบับคาดการณ์ได้');
  assert.ok(/if \(session\(\) \|\| DEV\) \{ const r = await loadForecast/.test(js) && !/fetch\([^)]*(_private|forecast)/.test(js), 'ไม่มีการเข้าสู่ระบบต้องไม่เรียกข้อมูลคาดการณ์ และเรียกผ่าน forecast_api เท่านั้น');
  assert.ok(!/\d{6,}/.test(js.replace(/#[0-9a-fA-F]{6}\b/g, '')), 'present.js ต้องไม่มีตัวเลขคาดการณ์ฝังในโค้ด');
  assert.ok(/@page\s*\{\s*size:\s*A4/.test(fs.readFileSync(path.join(R, 'css/present.css'), 'utf8')), 'ต้องพิมพ์ A4 ได้');
});

// ระยะ 5: หน้าปีหน้า (เจ้าหน้าที่) — ค่าคาดการณ์ผ่าน auth_ เท่านั้น ไม่มีตัวเลขในไฟล์ที่ git ติดตาม
t('หน้าปีหน้า: คาดการณ์ผ่านการเข้าสู่ระบบเท่านั้น ไม่มีตัวเลขในโค้ด ไม่มีสูตรซ้ำ', () => {
  const fs = require('fs'), path = require('path'), R = path.join(__dirname, '..');
  const rd = (f) => fs.readFileSync(path.join(R, f), 'utf8');
  const html = rd('next.html'), js = rd('js/next.js'), api = rd('js/lib/forecast_api.js'), tool = rd('tools/forecast_version.js');
  const srcs = [...html.matchAll(/src="([^"?]+)/g)].map((m) => m[1]);
  assert.deepStrictEqual(srcs.filter((s) => s.startsWith('data/')).sort(), ['data/official.js', 'data/stats.js'], 'next.html ต้องไม่โหลดไฟล์ข้อมูลคาดการณ์โดยตรง');
  assert.ok(!/(src|href)="[^"]*(_private|\.json)/.test(html), 'next.html ต้องไม่โหลดไฟล์ใน _private หรือไฟล์ข้อมูลคาดการณ์');
  [['js/next.js', js], ['js/lib/forecast_api.js', api], ['tools/forecast_version.js', tool]].forEach(([f, x]) => {
    assert.ok(!/\d{6,}|\b1\.\d{2}\s*ล้าน/.test(x.replace(/\/\*[\s\S]*?\*\//g, '').replace(/#[0-9a-fA-F]{6}\b/g, '')), f + ' ต้องไม่มีตัวเลขคาดการณ์ฝังในโค้ด');
    assert.ok(!/Math\.log/.test(x), f + ' ต้องไม่เขียนสูตรใหม่');
  });
  assert.ok(!/fetch\(/.test(js) && /from '\.\/lib\/forecast_api\.js'/.test(js), 'next.js ได้ข้อมูลคาดการณ์ผ่าน forecast_api เท่านั้น');
  assert.ok(/CS\.explain\(/.test(js) && /CS\.spread\(/.test(js), 'แยกสาเหตุและฉากทัศน์ใช้ engine/season.js');
  assert.ok(/export const DEV = \/\^\(localhost\|127\\\.0\\\.0\\\.1\|\\\[::1\\\]\)\$\/\.test\(location\.hostname\) && /.test(api), 'ไฟล์ในเครื่องอ่านได้เฉพาะ localhost พร้อม ?dev');
  const lf = api.slice(api.indexOf('export async function loadForecast'));
  assert.ok(lf.indexOf("if (!s) return { ok: false, error: 'ต้องเข้าสู่ระบบ', code: 401 }") < lf.indexOf("action: 'forecast'"), 'ไม่มี token ต้องไม่เรียกหลังบ้าน');
  assert.ok(/path\.join\(R, '_private\/forecasts'\)/.test(tool) && !/writeFileSync\((?!path\.join\(OUT)/.test(tool), 'ฉบับคาดการณ์เขียนลง _private เท่านั้น');
  assert.ok(/staff-only" href="next\.html"/.test(rd('index.html')) && /body\.is-staff \.staff-only/.test(rd('css/app.css')), 'ลิงก์หน้าปีหน้าแสดงเฉพาะเมื่อเข้าสู่ระบบ');
});

// หลังบ้าน: จำลอง Apps Script ด้วยชีตในหน่วยความจำ ตรวจสิทธิ์ของ action คาดการณ์
t('หลังบ้าน: คาดการณ์ต้องเข้าสู่ระบบ แอดมินเพิ่มได้อย่างเดียว ฉบับผิดรูปถูกปฏิเสธ', () => {
  const fs = require('fs'), path = require('path'), src = fs.readFileSync(path.join(__dirname, '../tools/apps_script_kpp_backend.gs'), 'utf8');
  const sheets = {};
  const mk = (name) => { const d = []; const sh = { name, d, appendRow: (r) => d.push(r.slice()), getDataRange: () => ({ getValues: () => d.map((r) => r.slice()) }), getLastRow: () => d.length, getLastColumn: () => Math.max(...d.map((r) => r.length)),
    getRange: (r, c, nr, nc) => ({ getValues: () => d.slice(r - 1, r - 1 + (nr || 1)).map((x) => x.slice(c - 1, c - 1 + (nc || 1))), setValue: (v) => { d[r - 1][c - 1] = v; }, setValues: (vs) => vs.forEach((row, i) => row.forEach((v, j) => { d[r - 1 + i][c - 1 + j] = v; })), setNumberFormat() {} }),
    deleteRow: (r) => d.splice(r - 1, 1), setFrozenRows() {}, clearContents: () => d.splice(0) }; sheets[name] = sh; return sh; };
  const ss = { getSheetByName: (n) => sheets[n] || null, insertSheet: (n) => mk(n), getSheets: () => [mk('first')], getId: () => 'x', getUrl: () => 'x' };
  const props = { p: { SHEET_ID: 'x', PEPPER: 'p' }, getProperty(k) { return this.p[k] || null; }, setProperty(k, v) { this.p[k] = v; }, deleteProperty(k) { delete this.p[k]; } };
  let uid = 0;
  const G = { PropertiesService: { getScriptProperties: () => props }, SpreadsheetApp: { openById: () => ss }, Logger: { log() {} },
    Utilities: { getUuid: () => 'u' + (++uid) + '-0000', base64Encode: (b) => Buffer.from(b).toString('base64'), computeDigest: (a, s) => [...require('crypto').createHash('sha256').update(s).digest()], DigestAlgorithm: { SHA_256: 1 }, Charset: { UTF_8: 1 } },
    ContentService: { createTextOutput: (x) => ({ setMimeType: () => x }), MimeType: { JSON: 1 } } };
  const api = new Function(...Object.keys(G), src + '\nreturn { handle_, hash_, SHEETS, kppUpgrade };')(...Object.values(G));
  Object.keys(api.SHEETS).filter((n) => n !== 'forecasts').forEach((n) => mk(n).appendRow(api.SHEETS[n]));
  sheets.staff.d.splice(0); sheets.staff.appendRow(['code', 'name', 'role', 'active', 'pin_hash', 'salt', 'last_login']);   // หัวตารางแบบระบบจริงรุ่นเก่า (ยังไม่มี districts)
  const add = (code, role, pin) => sheets.staff.appendRow([code, code, role, true, api.hash_(pin, 's-' + code), 's-' + code, '', '']);
  add('boss', 'admin', 'adminpass1'); add('field', 'staff', 'staffpass1');
  const H = (b) => api.handle_(b), tok = (c, p) => H({ action: 'login', code: c, pin: p }).token;
  assert.strictEqual(H({ action: 'forecast' }).code, 401, 'ไม่มี token ต้องถูกปฏิเสธ');
  assert.ok(!sheets.forecasts, 'ไม่เข้าสู่ระบบต้องไม่แตะชีต');
  assert.strictEqual(H({ action: 'forecast', token: 'ปลอม' }).code, 401);
  const ta = tok('boss', 'adminpass1'), tsf = tok('field', 'staffpass1'); assert.ok(ta && tsf);
  H({ action: 'whoami', token: tsf });
  assert.ok(sheets.forecasts && sheets.staff.d[0].includes('districts'), 'เข้าสู่ระบบครั้งแรกต้องอัปเกรดเอง: แท็บ forecasts + คอลัมน์ districts');
  const nf = sheets.forecasts.d.length; H({ action: 'whoami', token: tsf }); assert.strictEqual(sheets.forecasts.d.length, nf, 'อัปเกรดครั้งเดียว');
  assert.strictEqual(H({ action: 'forecast', token: tsf }).code, 404, 'ยังไม่มีฉบับ');
  const v = { schema: 1, id: 'CAS-2500-20000101', crop: 'CAS', edition: 'ทดสอบ', next: { season: '2500/01', planted: 100, harvested: 90, prod: 50, lo: 40, hi: 60, parts: [{ name: 'a', prod: 50 }] }, tests: [], evidence: [], ahead: [] };
  assert.strictEqual(H({ action: 'add_forecast', token: tsf, version: v }).code, 403, 'เจ้าหน้าที่เพิ่มฉบับไม่ได้');
  assert.ok(!H({ action: 'add_forecast', token: ta, version: Object.assign({}, v, { next: Object.assign({}, v.next, { prod: 70 }) }) }).ok, 'ค่ากลางนอกช่วงต้องถูกปฏิเสธ');
  assert.ok(!H({ action: 'add_forecast', token: ta, version: Object.assign({}, v, { id: 'x' }) }).ok, 'รหัสฉบับผิดรูปต้องถูกปฏิเสธ');
  assert.ok(H({ action: 'add_forecast', token: ta, version: v }).ok);
  assert.ok(!H({ action: 'add_forecast', token: ta, version: v }).ok, 'ฉบับเดิมห้ามเขียนทับ');
  const r = H({ action: 'forecast', token: tsf }); assert.ok(r.ok && r.version.id === v.id);
  const v2 = Object.assign({}, v, { id: 'CAS-2500-20000202' }); assert.ok(H({ action: 'add_forecast', token: ta, version: v2 }).ok);
  assert.strictEqual(H({ action: 'forecast', token: tsf }).version.id, v2.id, 'ต้องได้ฉบับล่าสุด');
  assert.strictEqual(H({ action: 'forecast', token: tsf, all: true }).versions.length, 2, 'ทุกฉบับเก็บถาวร');
  assert.ok(sheets.audit.d.some((x) => x[2] === 'forecast' && x[1] === 'field'), 'การเปิดคาดการณ์ต้องบันทึก audit');
  H({ action: 'logout', token: tsf }); assert.strictEqual(H({ action: 'forecast', token: tsf }).code, 401, 'ออกจากระบบแล้วต้องเรียกไม่ได้');
});

// ระยะ 5: หน้าเกาะ 3 มิติ (สาธารณะ) ต้องไม่โหลดข้อมูลคาดการณ์/รายงานเจ้าหน้าที่ และโมเดล+ข้อมูลรูปทรงครบ
t('หน้าเกาะ 3 มิติ: ไม่มีคาดการณ์ โมเดลครบ ขนาดไม่เกินงบ', () => {
  const fs = require('fs'), path = require('path'), R = path.join(__dirname, '..');
  const html = fs.readFileSync(path.join(R, 'island.html'), 'utf8'), js = fs.readFileSync(path.join(R, 'js/island.js'), 'utf8');
  const srcs = [...html.matchAll(/src="([^"?]+)/g)].map((m) => m[1]);
  ['data/reports.js', 'js/admin.js', 'js/app.js', 'js/data.js'].forEach((f) => assert.ok(!srcs.includes(f), 'island.html ต้องไม่โหลด ' + f));
  assert.deepStrictEqual(srcs.filter((s) => s.startsWith('data/')).sort(), ['data/official.js', 'data/stats.js']);
  assert.ok(!/ประมาณการ|คาดการณ์ผลผลิต|cmdPath|prodEstimate|registry/.test(js.replace(/ไม่มีค่าคาดการณ์/g, '')), 'island.js ต้องไม่มีค่าประมาณ/คาดการณ์');
  const meta = JSON.parse(fs.readFileSync(path.join(R, 'assets/3d/island_meta.json'), 'utf8'));
  assert.strictEqual(meta.districts.length, 11);
  assert.ok(meta.river && meta.river.lines.length >= 1 && /OpenStreetMap/.test(meta.river.source), 'แม่น้ำปิงต้องมีแหล่งที่มา');
  assert.ok(meta.terrain && /Terrain Tiles/.test(meta.terrain.source) && meta.terrain.elev.length === meta.terrain.nx * meta.terrain.ny && meta.terrain.exag > 1, 'ภูมิประเทศต้องมีแหล่งที่มาและตารางครบ');
  const lm = meta.landmarks.items;
  assert.ok(/OpenStreetMap/.test(meta.landmarks.source) && lm.some((l) => l.main && l.name === 'น้ำตกคลองลาน' && l.code === '6203') && lm.every((l) => /^node\/\d+$/.test(l.osm)), 'น้ำตกคลองลานและจุดสำคัญต้องมาจาก OSM พร้อมรหัสอ้างอิง');
  ['loaders/DRACOLoader.js', 'libs/draco/draco_decoder.wasm', 'libs/draco/draco_wasm_wrapper.js'].forEach((f) => assert.ok(fs.existsSync(path.join(R, 'vendor/three/addons', f)), 'ต้องมี ' + f));
  assert.ok(meta.map && /Natural Earth/.test(meta.map.source) && meta.map.countries.some((c) => c.iso === 'THA') && meta.map.kpp.length > 10, 'แผนที่ประเทศไทยด้านล่างต้องมีแหล่งที่มาและตำแหน่งจังหวัด');
  const glb = ['island.glb', 'cassava.glb'].map((f) => fs.statSync(path.join(R, 'assets/3d', f)).size);
  assert.ok(glb[0] + glb[1] < 3 * 1024 * 1024, 'GLB รวมต้องไม่เกิน 3 MB ได้ ' + (glb[0] + glb[1]));
  const bin = fs.readFileSync(path.join(R, 'assets/3d/island.glb')).toString('latin1');
  meta.districts.forEach((d) => assert.ok(bin.includes('D_' + d.code), 'island.glb ต้องมีชิ้น D_' + d.code));
});
console.log('รวม', n, 'ข้อผ่านทั้งหมด');
