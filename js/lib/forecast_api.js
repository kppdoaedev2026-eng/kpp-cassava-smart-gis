/* ทางเดียวที่หน้าเว็บได้ฉบับคาดการณ์ (v5) — ผ่านหลังบ้าน tools/apps_script_kpp_backend.gs ด้วย token ที่ได้จากการเข้าสู่ระบบ (auth_)
 * - ใช้ session เดียวกับปุ่ม 🔐 เจ้าหน้าที่ ในหน้าหลัก (sessionStorage 'kpp.admin.session')
 * - ไม่มี token = ไม่เรียกข้อมูลคาดการณ์เลย
 * - พัฒนาในเครื่อง: เปิดจาก localhost/127.0.0.1 พร้อม ?dev จะอ่าน _private/forecasts/latest.json (โฟลเดอร์ที่ git ไม่ติดตาม
 *   บนเว็บจริงไม่มีไฟล์นี้) ใช้ตรวจหน้าจอก่อนติดตั้งหลังบ้าน
 */
const KEY = 'kpp.admin.session';
const CFG = (window.KPP && window.KPP.CONFIG) || {};
export const DEV = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) && /[?&]dev\b/.test(location.search);

export function session() {
  try { const o = JSON.parse(sessionStorage.getItem(KEY) || 'null'); return o && o.t ? { token: o.t, role: o.r, name: o.n } : null; } catch (e) { return null; }
}
function save(s) {
  try { const o = JSON.parse(sessionStorage.getItem(KEY) || 'null') || {}; if (s) Object.assign(o, { t: s.token, r: s.role, n: s.name }); sessionStorage.setItem(KEY, JSON.stringify(s ? o : {})); if (!s) sessionStorage.removeItem(KEY); } catch (e) { /* ไม่เก็บ */ }
}
async function call(body) {
  if (!CFG.BACKEND_URL) return { ok: false, error: 'ยังไม่ได้ตั้งค่า BACKEND_URL ใน js/config.js' };
  try { const r = await fetch(CFG.BACKEND_URL, { method: 'POST', body: JSON.stringify(body) }); return await r.json(); }
  catch (e) { return { ok: false, error: 'เชื่อมต่อหลังบ้านไม่ได้' }; }
}

export async function login(code, pin) {
  const r = await call({ action: 'login', code, pin });
  if (r.ok) save({ token: r.token, role: r.role, name: r.name });
  return r;
}
export async function logout() { const s = session(); if (s) await call({ action: 'logout', token: s.token }); save(null); }

/** ฉบับคาดการณ์ล่าสุด : { ok, version } | { ok:false, error, code } */
export async function loadForecast(crop = 'CAS') {
  if (DEV) {
    try { const r = await fetch('_private/forecasts/latest.json', { cache: 'no-store' }); if (r.ok) return { ok: true, version: await r.json(), dev: true }; } catch (e) { /* ไม่มีไฟล์ */ }
    return { ok: false, error: 'โหมดพัฒนา: ไม่พบ _private/forecasts/latest.json (รัน node tools/forecast_version.js)' };
  }
  const s = session(); if (!s) return { ok: false, error: 'ต้องเข้าสู่ระบบ', code: 401 };
  const r = await call({ action: 'forecast', token: s.token, crop });
  if (r.code === 401) save(null);
  return r;
}
/** แอดมินเพิ่มฉบับใหม่ (หลังบ้านตรวจโครงและไม่ให้เขียนทับฉบับเดิม) */
export async function addForecast(version) {
  const s = session(); if (!s) return { ok: false, error: 'ต้องเข้าสู่ระบบ' };
  return call({ action: 'add_forecast', token: s.token, version });
}
