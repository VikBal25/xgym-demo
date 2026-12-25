import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { openDb, getSetting, setSetting, ALL_PERMS } from './db.js';
import { makeVapid, sendPush } from './push.js';
import { Pdf, textWidth } from './pdf.js';
import { sendMail, smtpConf } from './mail.js';
import { nowLocal, today, addDays, addMonths, planEnd, daysBetween, weekday, minutesBetween, hashPassword, checkPassword, token, sha, shortCode, signToken, readToken, derive } from './util.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUB = path.join(ROOT, 'public');
const DATA = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(ROOT, 'data');
const PHOTOS = path.join(DATA, 'photos');
const PORT = +process.env.PORT || 3000;
const ADMIN_PATH = (process.env.ADMIN_PATH || 'admin').replace(/^\/+|\/+$/g, '');
const PUBLIC_URL = process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || '';
const db = openDb(path.join(DATA, 'xgym.db'), { reset: process.argv.includes('--reset') });
{
  const g = getSetting(db, 'gym');
  if (g && !String(g.maps).includes('0x475b11c9fba5f5b7')) setSetting(db, 'gym', { ...g, maps: 'https://www.google.com/maps/place/X-Gym/@45.2544543,19.806055,17z/data=!4m6!3m5!1s0x475b11c9fba5f5b7:0x805fffc4b6535f77!8m2!3d45.2544543!4d19.806055!16s%2Fg%2F11bwqlcmvm' });
  if (getSetting(db, 'special_days') == null || getSetting(db, 'specials_clear_v1') == null) { setSetting(db, 'special_days', []); setSetting(db, 'specials_clear_v1', 1); }
}
fs.mkdirSync(PHOTOS, { recursive: true });
if (process.argv.includes('--reset')) for (const f of fs.readdirSync(PHOTOS)) fs.rmSync(path.join(PHOTOS, f));

class HttpError extends Error { constructor(status, code, msg, data) { super(msg || code); this.status = status; this.code = code; this.data = data; } }
const fail = (status, code, msg, data) => { throw new HttpError(status, code, msg, data); };
const q1 = (sql, ...a) => db.prepare(sql).get(...a);
const qa = (sql, ...a) => db.prepare(sql).all(...a);
const run = (sql, ...a) => db.prepare(sql).run(...a);
try { db.exec('ALTER TABLE admins ADD COLUMN deleted INTEGER NOT NULL DEFAULT 0'); } catch {}
const audit = (adminId, action, details) => run('INSERT INTO audit(created_at, admin_id, action, details) VALUES(?,?,?,?)', nowLocal(), adminId, action, details);
const tx = (fn) => { db.exec('BEGIN'); try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } };
const fmtDin = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ' din';
const clientName = (c) => c ? `${c.first_name}${c.last_name ? ' ' + c.last_name : ''}` : '';
const CYR = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', ђ: 'dj', е: 'e', ё: 'e', ж: 'z', з: 'z', и: 'i', й: 'j', ј: 'j', к: 'k', л: 'l', љ: 'lj', м: 'm', н: 'n', њ: 'nj', о: 'o', п: 'p', р: 'r', с: 's', т: 't', ћ: 'c', у: 'u', ф: 'f', х: 'h', ц: 'c', ч: 'c', џ: 'dz', ш: 's', щ: 's', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'ju', я: 'ja' };
const fold = (s, dj = true) => [...String(s || '').toLowerCase()].map(ch => ch === 'đ' ? (dj ? 'dj' : 'd') : CYR[ch] ?? ch).join('').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
const fhas = (text, w) => fold(text).includes(w) || fold(text, false).includes(w);
const nameMatch = (c, q) => { const ws = fold(q).split(/[\s,]+/).filter(Boolean); const n = clientName(c); return ws.length > 0 && ws.every(w => fhas(n, w)); };
const shortName = (c) => c ? `${c.first_name}${c.last_name ? ' ' + c.last_name[0] + '.' : ''}` : '';
const normPhone = (p) => String(p || '').replace(/[^\d+]/g, '').replace(/^00/, '+').replace(/^\+381/, '0').replace(/^381/, '0');
const phoneOk = (p) => { const n = normPhone(p); return /^0\d{8,9}$/.test(n) || /^\+\d{8,15}$/.test(n); };

const specialDays = () => getSetting(db, 'special_days') || [];
const specialFor = (date) => specialDays().find(s => s.date === date) || null;
const upcomingSpecials = (td = today()) => specialDays().filter(s => s.date >= td && s.date <= addDays(td, 30)).sort((a, b) => a.date.localeCompare(b.date));
function hoursFor(date) {
  const sp = specialFor(date);
  if (sp) return sp.closed ? null : [sp.open, sp.close];
  const h = getSetting(db, 'hours');
  const wd = weekday(date);
  return (wd === 0 || wd === 6) ? h.weekend : h.weekdays;
}
const isOpen = (h, now) => !!h && now >= h[0] && now < h[1];
const secondsBetween = (a, b) => Math.max(0, Math.round((Date.parse(b.replace(' ', 'T') + 'Z') - Date.parse(a.replace(' ', 'T') + 'Z')) / 1000));
db.exec('CREATE TABLE IF NOT EXISTS freezes (id INTEGER PRIMARY KEY, client_id INTEGER NOT NULL, from_date TEXT NOT NULL, to_date TEXT NOT NULL, days INTEGER NOT NULL, reason TEXT, by_client INTEGER NOT NULL DEFAULT 0, admin_id INTEGER, created_at TEXT NOT NULL, cancelled INTEGER NOT NULL DEFAULT 0)');
const freezeOf = (cid, td = today()) => q1('SELECT * FROM freezes WHERE client_id = ? AND cancelled = 0 AND to_date >= ? ORDER BY from_date LIMIT 1', cid, td);
const freezeDto = (f, td = today()) => f ? { id: f.id, from: f.from_date, to: f.to_date, days: f.days, reason: f.reason, by_client: !!f.by_client, active: f.from_date <= td } : null;
function addFreeze(c, from, to, reason, adminId, byClient) {
  const td = today();
  if (!c.end_date || c.end_date < td) fail(400, 'no_membership');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || from < td || to < from) fail(400, 'freeze_dates');
  if (from > c.end_date) fail(400, 'freeze_after_end');
  if (freezeOf(c.id, td)) fail(400, 'freeze_exists');
  const days = daysBetween(from, to) + 1;
  if (days > 90) fail(400, 'freeze_too_long');
  const end = addDays(c.end_date, days);
  tx(() => {
    run('INSERT INTO freezes(client_id, from_date, to_date, days, reason, by_client, admin_id, created_at) VALUES(?,?,?,?,?,?,?,?)', c.id, from, to, days, String(reason || '').trim().slice(0, 120) || null, byClient ? 1 : 0, adminId || null, nowLocal());
    run('UPDATE clients SET end_date = ? WHERE id = ?', end, c.id);
    audit(adminId || null, 'client.freeze', `${clientName(c)} #${c.id} · ${from} → ${to} · ${days} · ${c.end_date} → ${end}${reason ? ' · ' + String(reason).trim().slice(0, 60) : ''}${byClient ? ' · app' : ''}`);
  });
  broadcast('freeze', { client_id: c.id, name: shortName(c) });
}
function endFreeze(c, adminId, why) {
  const td = today(), f = freezeOf(c.id, td);
  if (!f) fail(400, 'no_freeze');
  const unused = f.from_date > td ? f.days : daysBetween(td, f.to_date) + 1;
  const end = addDays(c.end_date, -unused);
  tx(() => {
    if (f.from_date >= td) run('UPDATE freezes SET cancelled = 1 WHERE id = ?', f.id);
    else run('UPDATE freezes SET to_date = ?, days = ? WHERE id = ?', addDays(td, -1), f.days - unused, f.id);
    run('UPDATE clients SET end_date = ? WHERE id = ?', end, c.id);
    audit(adminId || null, 'client.unfreeze', `${clientName(c)} #${c.id} · −${unused} · ${c.end_date} → ${end}${why ? ' · ' + why : ''}`);
  });
  broadcast('freeze', { client_id: c.id, name: shortName(c) });
}
function membership(c, td = today()) {
  if (c.staff) return { status: 'staff', days_left: null };
  if (!c.end_date) return { status: 'none', days_left: 0 };
  const fr = freezeDto(freezeOf(c.id, td), td);
  const r = membershipBase(c, td);
  return fr ? { ...r, freeze: fr } : r;
}
function membershipBase(c, td) {
  if (c.start_date && c.start_date > td) return { status: 'future', days_left: daysBetween(td, c.end_date) + 1 };
  const left = daysBetween(td, c.end_date) + 1;
  if (left <= 0) return { status: 'expired', days_left: 0, expired_days: -left + 1 };
  return { status: left <= 7 ? 'expiring' : 'active', days_left: left };
}
const nowReason = (v, end, start, day = today()) => v.status === 'in' && (v.reason === 'unpaid' || v.reason === 'expired') && (v.staff || (end && end >= day && !(start && start > day))) ? null : v.reason;
const planName = (p, lang) => p ? (p[`name_${lang}`] || p.name_sr) : '';

const listeners = new Set();
function broadcast(type, data) {
  const msg = `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of listeners) res.write(msg);
}
setInterval(() => { for (const res of listeners) res.write(': ping\n\n'); }, 25000);

const secret = () => getSetting(db, 'secret');
const hmac = (s) => crypto.createHmac('sha256', derive('door')).update(s).digest('base64url').slice(0, 16);
const staticDoorKey = () => 'S' + hmac('door-static');
function rotatingDoorKey(offset = 0) {
  const sec = getSetting(db, 'door').rotate_sec || 30;
  const w = Math.floor(Date.now() / 1000 / sec) + offset;
  return 'R' + w.toString(36) + '.' + hmac('door-' + w);
}
function validDoorKey(k) {
  const mode = getSetting(db, 'door').mode;
  if (!k) return false;
  if (k[0] === 'S' && mode !== 'rotating') return k === staticDoorKey();
  if (k[0] === 'R' && mode !== 'static') return [0, -1, -2, -3].some(o => rotatingDoorKey(o) === k);
  return false;
}

try { db.exec('ALTER TABLE clients ADD COLUMN staff INTEGER NOT NULL DEFAULT 0'); } catch {}
const AUTO_OUT_H = 3;
const shiftH = (at, h) => new Date(Date.parse(at.replace(' ', 'T') + 'Z') + h * 3600e3).toISOString().slice(0, 19).replace('T', ' ');
function autoClose() {
  const now = nowLocal();
  for (const v of qa("SELECT v.*, COALESCE(c.staff, 0) stf FROM visits v LEFT JOIN clients c ON c.id = v.client_id WHERE v.status = 'in' AND v.checkout_at IS NULL")) {
    const day = v.checkin_at.slice(0, 10);
    let close = `${day} ${(hoursFor(day) || ['00:00', '23:59'])[1]}:00`;
    if (v.checkin_at >= close) { const late = new Date(Date.parse(v.checkin_at.replace(' ', 'T') + 'Z') + 2 * 3600e3).toISOString().slice(0, 19).replace('T', ' '); close = late < `${day} 23:59:00` ? late : `${day} 23:59:00`; }
    if (!v.stf) { const lim = shiftH(v.checkin_at, AUTO_OUT_H); if (lim < close) close = lim; }
    if (now >= close) {
      run('UPDATE visits SET checkout_at = ?, auto_closed = 1, key_ok = 1 WHERE id = ?', close, v.id);
      broadcast('visit', { id: v.id, type: 'auto_out' });
    }
  }
}
autoClose();
setInterval(autoClose, 60000);

db.exec('DROP INDEX IF EXISTS visits_last; CREATE INDEX IF NOT EXISTS visits_cl_last ON visits(client_id, status, checkin_at); CREATE INDEX IF NOT EXISTS freezes_client ON freezes(client_id); CREATE INDEX IF NOT EXISTS visits_open ON visits(checkout_at) WHERE checkout_at IS NULL;');
try { db.exec('ALTER TABLE visits ADD COLUMN locker INTEGER'); } catch {}
try { db.exec('ALTER TABLE visits ADD COLUMN key_ok INTEGER NOT NULL DEFAULT 0'); } catch {}
let keysCol = true;
try { db.exec('ALTER TABLE visits ADD COLUMN keys TEXT'); } catch { keysCol = false; }
const LOCKERS = () => { const s = getSetting(db, 'lockers'); return s && typeof s === 'object' ? { m: +s.m || 32, f: +s.f || 16 } : { m: 32, f: 16 }; };
const keysOf = (v) => { try { const k = v && v.keys ? JSON.parse(v.keys) : []; return Array.isArray(k) ? k : []; } catch { return []; } };
const keysTaken = (exceptId) => qa("SELECT id, keys FROM visits WHERE status = 'in' AND checkout_at IS NULL AND keys IS NOT NULL").filter(v => v.id !== exceptId).flatMap(keysOf);
const keySide = (g) => g === 'f' ? 'F' : 'M';
const brokenKeys = () => { const b = getSetting(db, 'broken_keys'); return Array.isArray(b) ? b : []; };
const brokenSet = () => new Set(brokenKeys().map(b => b.key));
function normKeys(list, exceptId) {
  if (list == null) return [];
  if (!Array.isArray(list)) fail(400, 'locker_invalid');
  if (list.length > 3) fail(400, 'locker_many');
  const max = LOCKERS(), out = [];
  for (const raw of list) {
    const m = /^([MF])(\d{1,3})$/.exec(String(raw).toUpperCase().trim());
    if (!m || +m[2] < 1 || +m[2] > max[m[1].toLowerCase()]) fail(400, 'locker_invalid', 'locker_invalid', { key: String(raw) });
    const k = m[1] + (+m[2]);
    if (out.includes(k)) fail(400, 'locker_dup', 'locker_dup', { key: k });
    out.push(k);
  }
  const br = brokenSet(), bad = out.find(k => br.has(k));
  if (bad) fail(409, 'locker_broken', 'locker_broken', { key: bad });
  const taken = new Set(keysTaken(exceptId));
  const busy = out.find(k => taken.has(k));
  if (busy) fail(409, 'locker_taken', 'locker_taken', { key: busy });
  return out;
}
const lockTok = (cid, o = 0) => crypto.createHmac('sha256', derive('locker')).update(`${cid}:${Math.floor(Date.now() / 600000) + o}`).digest('base64url').slice(0, 20);
if (keysCol) {
  const used = new Set(), mx = LOCKERS();
  const pick = (g) => { const sd = keySide(g); let k; do k = sd + (1 + Math.floor(Math.random() * mx[sd.toLowerCase()])); while (used.has(k)); used.add(k); return k; };
  for (const v of qa("SELECT v.id, c.gender FROM visits v LEFT JOIN clients c ON c.id = v.client_id WHERE v.status = 'in' AND v.checkout_at IS NULL")) {
    run('UPDATE visits SET keys = ? WHERE id = ?', JSON.stringify(Math.random() < 0.25 ? [pick(v.gender), pick(v.gender)] : [pick(v.gender)]), v.id);
  }
  for (const v of qa("SELECT v.id, v.auto_closed, c.gender FROM visits v LEFT JOIN clients c ON c.id = v.client_id WHERE v.status = 'in' AND v.checkout_at IS NOT NULL AND v.checkin_at >= ?", addDays(today(), -10))) {
    const sd = keySide(v.gender);
    run('UPDATE visits SET keys = ?, key_ok = 1 WHERE id = ?', JSON.stringify([sd + (1 + Math.floor(Math.random() * mx[sd.toLowerCase()]))]), v.id);
  }
}

db.exec(`CREATE TABLE IF NOT EXISTS push_subs (id INTEGER PRIMARY KEY, client_id INTEGER NOT NULL, endpoint TEXT NOT NULL UNIQUE, p256dh TEXT NOT NULL, auth TEXT NOT NULL, created_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS push_log (key TEXT PRIMARY KEY, sent_at TEXT NOT NULL);`);
for (const col of ['push_expiry', 'push_bday', 'push_close', 'push_sched']) { try { db.exec(`ALTER TABLE clients ADD COLUMN ${col} INTEGER NOT NULL DEFAULT 1`); } catch {} }
try { db.exec('ALTER TABLE clients ADD COLUMN staff INTEGER NOT NULL DEFAULT 0'); } catch {}
try { db.exec('ALTER TABLE clients ADD COLUMN staff_role TEXT'); } catch {}
try { db.exec('ALTER TABLE clients ADD COLUMN custom_price INTEGER'); } catch {}
if (!getSetting(db, 'mig_payfix')) { for (const a of db.prepare('SELECT id, perms FROM admins').all()) { let p = []; try { p = JSON.parse(a.perms || '[]'); } catch {} if (p.includes('payments') && !p.includes('payments_fix')) db.prepare('UPDATE admins SET perms = ? WHERE id = ?').run(JSON.stringify([...p, 'payments_fix']), a.id); } setSetting(db, 'mig_payfix', 1); }
const VAPID = makeVapid(derive('vapid'));
const PUSH_HOUR = '10:00';
const PUSH_TXT = {
  expiry: {
    sr: (c, d) => ({ title: 'Članarina ističe za 3 dana', body: `${c.first_name}, članarina važi do ${d}. Produžite je na recepciji — vidimo se na treningu!` }),
    ru: (c, d) => ({ title: 'Абонемент заканчивается через 3 дня', body: `${c.first_name}, абонемент действует до ${d}. Продлите его на ресепшене — ждём на тренировке!` }),
    en: (c, d) => ({ title: 'Membership ends in 3 days', body: `${c.first_name}, your membership is valid until ${d}. Renew it at the front desk — see you at training!` }),
  },
  last: {
    sr: (c, d) => ({ title: 'Danas je poslednji dan članarine', body: `${c.first_name}, članarina važi još danas (${d}). Produžite je na recepciji da trening ne stane.` }),
    ru: (c, d) => ({ title: 'Сегодня последний день абонемента', body: `${c.first_name}, абонемент действует только сегодня (${d}). Продлите его на ресепшене, чтобы не прерывать тренировки.` }),
    en: (c, d) => ({ title: 'Today is the last day of your membership', body: `${c.first_name}, your membership is valid only today (${d}). Renew it at the front desk to keep training.` }),
  },
  ended: {
    sr: (c, d) => ({ title: 'Članarina je istekla', body: `${c.first_name}, članarina je važila do ${d}. Produžite je na recepciji — čekamo vas!` }),
    ru: (c, d) => ({ title: 'Абонемент закончился', body: `${c.first_name}, абонемент действовал до ${d}. Продлите его на ресепшене — ждём вас!` }),
    en: (c, d) => ({ title: 'Your membership has ended', body: `${c.first_name}, it was valid until ${d}. Renew it at the front desk — we are waiting for you!` }),
  },
  close: {
    sr: (c, d, n) => ({ title: `Teretana se zatvara za ${n} min`, body: `${c.first_name}, imate vremena da se presvučete i istuširate. Ne zaboravite da skenirate izlaz.` }),
    ru: (c, d, n) => ({ title: `Зал закроется через ${n} мин`, body: `${c.first_name}, успейте переодеться и принять душ. Не забудьте отсканировать выход.` }),
    en: (c, d, n) => ({ title: `The gym closes in ${n} min`, body: `${c.first_name}, there is time to change and shower. Don't forget to scan out.` }),
  },
  sched: {
    sr: (c, d, n) => ({ title: 'X-GYM: promena radnog vremena', body: n.sr }),
    ru: (c, d, n) => ({ title: 'X-GYM: изменился график работы', body: n.ru }),
    en: (c, d, n) => ({ title: 'X-GYM: opening hours changed', body: n.en }),
  },
  bday: {
    sr: (c) => ({ title: `Srećan rođendan, ${c.first_name}! 🎉`, body: 'Ceo X-GYM tim vam želi zdravlje, snagu i nove lične rekorde.' }),
    ru: (c) => ({ title: `С днём рождения, ${c.first_name}! 🎉`, body: 'Вся команда X-GYM желает здоровья, силы и новых личных рекордов.' }),
    en: (c) => ({ title: `Happy birthday, ${c.first_name}! 🎉`, body: 'The whole X-GYM team wishes you health, strength and new personal records.' }),
  },
};
const dm = (d) => d ? `${d.slice(8, 10)}.${d.slice(5, 7)}.` : '';
function pushText(type, c, lang, n = 30) { const L = PUSH_TXT[type][lang] ? lang : 'sr'; return { ...PUSH_TXT[type][L](c, dm(c.end_date), n), type, url: '/app/' }; }
async function pushToClient(c, data) {
  let sent = 0;
  for (const sub of qa('SELECT * FROM push_subs WHERE client_id = ?', c.id)) {
    try {
      const st = await sendPush(sub, data, VAPID);
      if (st === 404 || st === 410) run('DELETE FROM push_subs WHERE id = ?', sub.id);
      else if (st < 300) sent++;
      else console.log(`[push] ${st} client ${c.id}`);
    } catch (e) { console.log('[push] error:', e.message); }
  }
  return sent;
}
const schedQ = { hours: false, days: new Set(), timer: null };
const dmShort = (d) => `${d.slice(8, 10)}.${d.slice(5, 7)}.`;
function schedMsg(hours, days) {
  const h = getSetting(db, 'hours'), sp = new Map(specialDays().map(x => [x.date, x]));
  const parts = { sr: [], ru: [], en: [] };
  if (hours) {
    parts.sr.push(`Novo radno vreme: radnim danima ${h.weekdays[0]}–${h.weekdays[1]}, vikendom ${h.weekend[0]}–${h.weekend[1]}.`);
    parts.ru.push(`Новый график: будни ${h.weekdays[0]}–${h.weekdays[1]}, выходные ${h.weekend[0]}–${h.weekend[1]}.`);
    parts.en.push(`New hours: weekdays ${h.weekdays[0]}–${h.weekdays[1]}, weekends ${h.weekend[0]}–${h.weekend[1]}.`);
  }
  for (const d of [...days].sort()) {
    const x = sp.get(d), dd = dmShort(d), tx = x?.text ? ` (${x.text})` : '';
    if (!x) { parts.sr.push(`${dd} radimo po redovnom rasporedu.`); parts.ru.push(`${dd} работаем по обычному графику.`); parts.en.push(`${dd} regular hours.`); }
    else if (x.closed) { parts.sr.push(`${dd} teretana ne radi${tx}.`); parts.ru.push(`${dd} зал не работает${tx}.`); parts.en.push(`${dd} the gym is closed${tx}.`); }
    else { parts.sr.push(`${dd} radimo ${x.open}–${x.close}${tx}.`); parts.ru.push(`${dd} работаем ${x.open}–${x.close}${tx}.`); parts.en.push(`${dd} open ${x.open}–${x.close}${tx}.`); }
  }
  return { sr: parts.sr.join(' '), ru: parts.ru.join(' '), en: parts.en.join(' ') };
}
function queueSched(hours, days) {
  if (hours) schedQ.hours = true;
  for (const d of days) schedQ.days.add(d);
  if (!schedQ.hours && !schedQ.days.size) return;
  clearTimeout(schedQ.timer);
  schedQ.timer = setTimeout(async () => {
    const n = schedMsg(schedQ.hours, schedQ.days);
    schedQ.hours = false; schedQ.days.clear();
    if (!n.sr) return;
    const rows = qa("SELECT DISTINCT c.* FROM clients c JOIN push_subs s ON s.client_id = c.id WHERE c.push_sched = 1 AND (c.end_date IS NULL OR c.end_date >= ?)", addDays(today(), -30));
    let sent = 0;
    for (const c of rows) sent += await pushToClient(c, pushText('sched', c, c.lang, n));
    console.log(`[push] schedule change → ${sent}`);
  }, +process.env.SCHED_PUSH_DELAY || 90000);
}
async function pushDaily() {
  const now = nowLocal(), td = today();
  if (now.slice(11, 16) < PUSH_HOUR) return;
  const jobs = [
    ...qa('SELECT * FROM clients WHERE push_expiry = 1 AND end_date = ?', addDays(td, 3)).map(c => ['expiry', c]),
    ...qa('SELECT * FROM clients WHERE push_expiry = 1 AND end_date = ?', td).map(c => ['last', c]),
    ...qa('SELECT * FROM clients WHERE push_expiry = 1 AND end_date = ?', addDays(td, -1)).map(c => ['ended', c]),
    ...qa("SELECT * FROM clients WHERE push_bday = 1 AND consent_bday = 1 AND substr(birthday, 6) = ?", td.slice(5)).map(c => ['bday', c]),
  ];
  for (const [type, c] of jobs) {
    const key = `${type}:${c.id}:${td}`;
    if (!q1('SELECT 1 FROM push_subs WHERE client_id = ?', c.id)) continue;
    if (!run('INSERT OR IGNORE INTO push_log(key, sent_at) VALUES(?, ?)', key, now).changes) continue;
    await pushToClient(c, pushText(type, c, c.lang));
  }
}
setTimeout(pushDaily, 5000);
setInterval(pushDaily, 60000);
const CLOSE_WARN = 30;
async function pushClosing() {
  const now = nowLocal(), td = today(), h = hoursFor(td);
  if (!h) return;
  const left = minutesBetween(now, `${td} ${h[1]}:00`);
  if (left <= 0 || left > CLOSE_WARN) return;
  const rows = qa("SELECT c.* FROM visits v JOIN clients c ON c.id = v.client_id WHERE v.status = 'in' AND v.checkout_at IS NULL AND v.checkin_at >= ? AND c.push_close = 1", td);
  for (const c of rows) {
    const key = `close:${c.id}:${td}`;
    if (!q1('SELECT 1 FROM push_subs WHERE client_id = ?', c.id)) continue;
    if (!run('INSERT OR IGNORE INTO push_log(key, sent_at) VALUES(?, ?)', key, now).changes) continue;
    await pushToClient(c, pushText('close', c, c.lang, left));
  }
}
setInterval(pushClosing, 60000);

function parseCookies(req) {
  return Object.fromEntries((req.headers.cookie || '').split(';').map(s => s.trim().split('=')).filter(x => x[0]).map(([k, ...v]) => [k, decodeURIComponent(v.join('='))]));
}
for (const [tb, col] of [['admins', 'sess_ver'], ['clients', 'app_gen']]) { try { db.exec(`ALTER TABLE ${tb} ADD COLUMN ${col} INTEGER NOT NULL DEFAULT 0`); } catch {} }
db.exec('CREATE TABLE IF NOT EXISTS revoked (hash TEXT PRIMARY KEY, at TEXT NOT NULL)');
const ADMIN_DAYS = 365;
const adminCookie = (req, a) => `xg_admin=${signToken({ k: 'a', id: a.id, u: a.username, v: a.sess_ver || 0, at: Date.now() })}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${ADMIN_DAYS * 86400}${req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : ''}`;
const OWNER_PERMS = ['term', 'payments_dates'];
function adminFromReq(req) {
  const t = parseCookies(req).xg_admin;
  const p = readToken(t);
  if (!p || p.k !== 'a' || Date.now() - p.at > ADMIN_DAYS * 864e5) return null;
  if (q1('SELECT 1 FROM revoked WHERE hash = ?', sha(t))) return null;
  const a = q1('SELECT * FROM admins WHERE id = ? AND active = 1 AND deleted = 0', p.id);
  if (!a || a.username !== p.u || (a.sess_ver || 0) > p.v) return null;
  a.permList = a.is_owner ? ALL_PERMS : JSON.parse(a.perms).filter(p => !OWNER_PERMS.includes(p));
  return a;
}
const can = (a, p) => a.is_owner || a.permList.includes(p);
const need = (a, p) => { if (!can(a, p)) fail(403, 'forbidden', 'forbidden: ' + p); };
function clientFromReq(req) {
  const h = req.headers.authorization || '';
  const t = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!t) return null;
  const p = readToken(t);
  if (!p || p.k !== 'c') return null;
  const c = q1('SELECT * FROM clients WHERE id = ?', p.id);
  if (!c || p.g < (c.app_gen || 0) || q1('SELECT 1 FROM revoked WHERE hash = ?', sha(t))) return null;
  if (p.g > (c.app_gen || 0)) { run('UPDATE clients SET app_gen = ? WHERE id = ?', p.g, c.id); c.app_gen = p.g; }
  const th = sha(t);
  if (q1('SELECT 1 FROM devices WHERE token_hash = ?', th)) run('UPDATE devices SET last_seen = ?, active = 1 WHERE token_hash = ?', nowLocal(), th);
  else { run('UPDATE devices SET active = 0 WHERE client_id = ?', c.id); run('INSERT INTO devices(token_hash, client_id, created_at, last_seen, user_agent) VALUES(?,?,?,?,?)', th, c.id, nowLocal(), nowLocal(), String(req.headers['user-agent'] || '').slice(0, 200)); }
  return c;
}
const baseUrl = (req) => PUBLIC_URL || `${req.headers['x-forwarded-proto'] || 'http'}://${req.headers['x-forwarded-host'] || req.headers.host}`;

function clientDto(c, lang = 'sr') {
  const plan = c.plan_id ? q1('SELECT * FROM plans WHERE id = ?', c.plan_id) : null;
  const open = q1("SELECT * FROM visits WHERE client_id = ? AND status = 'in' AND checkout_at IS NULL ORDER BY id DESC LIMIT 1", c.id);
  const per0 = c.end_date ? q1("SELECT MIN(start_date) s FROM payments WHERE client_id = ? AND kind = 'membership' AND end_date >= ? AND start_date IS NOT NULL", c.id, today())?.s : null;
  return {
    id: c.id, first_name: c.first_name, last_name: c.last_name, name: clientName(c), phone: c.phone, birthday: c.birthday,
    address: c.address, note: c.note, gender: c.gender, has_photo: !!c.has_photo, card_no: c.card_no, lang: c.lang, staff: !!c.staff, staff_role: c.staff_role || null, custom_price: c.custom_price || null,
    consent_data: !!c.consent_data, consent_bday: !!c.consent_bday,
    plan_id: c.plan_id, plan: plan ? { id: plan.id, code: plan.code, name: planName(plan, lang), days: plan.days, price: plan.price } : null,
    start_date: c.start_date, end_date: c.end_date, period_days: per0 && per0 <= c.end_date ? daysBetween(per0, c.end_date) + 1 : null, created_at: c.created_at, ...membership(c),
    in_gym: open ? { visit_id: open.id, since: open.checkin_at, keys: keysOf(open), unpaid: nowReason({ ...open, staff: c.staff }, c.end_date, c.start_date) === 'unpaid' } : null,
  };
}

try { db.exec('ALTER TABLE sales ADD COLUMN paid_at TEXT'); } catch {}
try { db.exec('ALTER TABLE sales ADD COLUMN paid_by INTEGER'); } catch {}
try { db.exec('ALTER TABLE sales ADD COLUMN paid_part INTEGER NOT NULL DEFAULT 0'); } catch {}
try { db.exec('ALTER TABLE payments ADD COLUMN due INTEGER'); } catch {}
try { db.exec('ALTER TABLE payments ADD COLUMN ref_id INTEGER'); } catch {}
db.exec('CREATE INDEX IF NOT EXISTS payments_ref ON payments(ref_id)');
db.exec('CREATE TABLE IF NOT EXISTS sale_pays (id INTEGER PRIMARY KEY, sale_id INTEGER NOT NULL, amount INTEGER NOT NULL, method TEXT NOT NULL, created_at TEXT NOT NULL, admin_id INTEGER)');
db.exec('CREATE INDEX IF NOT EXISTS payments_due ON payments(client_id) WHERE due IS NOT NULL');
const FEE_SQL = `SELECT p.id, p.client_id, p.created_at, p.amount AS "first", p.due, p.start_date, p.end_date, pl.name_sr, pl.name_ru, pl.name_en, p.amount + COALESCE((SELECT SUM(x.amount) FROM payments x WHERE x.ref_id = p.id), 0) paid FROM payments p LEFT JOIN plans pl ON pl.id = p.plan_id WHERE p.kind = 'membership' AND p.due IS NOT NULL AND p.client_id IS NOT NULL`;
const feeOf = (cid) => {
  const list = cid ? qa(FEE_SQL + ' AND p.client_id = ? ORDER BY p.created_at, p.id', cid).map(x => ({ ...x, left: x.due - x.paid })).filter(x => x.left > 0) : [];
  return { total: list.reduce((a, x) => a + x.left, 0), taken: list.reduce((a, x) => a + x.due, 0), paid: list.reduce((a, x) => a + x.paid, 0), list };
};
const debtOf = (cid) => {
  const list = cid ? qa(`SELECT s.id, s.created_at, s.total - s.paid_part total, s.total AS "full", s.paid_part paid, (SELECT group_concat(p.name || ' ×' || i.qty, ', ') FROM sale_items i JOIN products p ON p.id = i.product_id WHERE i.sale_id = s.id) items FROM sales s WHERE s.client_id = ? AND s.method = 'debt' ORDER BY s.created_at, s.id`, cid) : [];
  const lines = list.length ? qa("SELECT s.id sale_id, s.created_at at, p.name, i.qty, i.price, i.qty * i.price sum FROM sales s JOIN sale_items i ON i.sale_id = s.id JOIN products p ON p.id = i.product_id WHERE s.client_id = ? AND s.method = 'debt' ORDER BY s.created_at, i.rowid", cid) : [];
  const total = list.reduce((a, x) => a + x.total, 0), fee = feeOf(cid);
  return { total, taken: list.reduce((a, x) => a + x.full, 0), paid: list.reduce((a, x) => a + x.paid, 0), list, lines, fee, all: total + fee.total };
};
const debtMap = () => {
  const m = new Map(qa("SELECT client_id id, SUM(total - paid_part) t FROM sales WHERE method = 'debt' AND client_id IS NOT NULL GROUP BY client_id HAVING SUM(total - paid_part) > 0").map(x => [x.id, x.t]));
  for (const x of qa(FEE_SQL)) if (x.due > x.paid) m.set(x.client_id, (m.get(x.client_id) || 0) + x.due - x.paid);
  return m;
};
const debtors = () => [...debtMap()].map(([id, total]) => {
  const c = q1('SELECT * FROM clients WHERE id = ?', id);
  if (!c) return null;
  const d = debtOf(id);
  const lines = [
    ...d.fee.list.map(x => ({ at: x.created_at, name: `Članarina ${x.name_sr || ''}`.trim(), qty: 1, price: x.due, sum: x.due })),
    ...(d.fee.paid ? [{ at: '', name: 'Plaćeno za članarinu', qty: '', price: '', sum: -d.fee.paid }] : []),
    ...d.lines,
    ...(d.paid ? [{ at: '', name: 'Plaćeno za mini-bar', qty: '', price: '', sum: -d.paid }] : []),
  ];
  const sales = [
    ...d.fee.list.map(x => ({ created_at: x.created_at, total: x.left, items: x.paid ? `Članarina ${nf(x.paid)} / ${nf(x.due)}` : 'Članarina' })),
    ...d.list.map(x => ({ created_at: x.created_at, total: x.total, items: (x.paid ? `${nf(x.paid)} / ${nf(x.full)} · ` : '') + (x.items || '') })),
  ];
  return { id, name: clientName(c), phone: c.phone, total, fee: d.fee.total, bar: d.total, since: sales.map(x => x.created_at).sort()[0], lines, sales };
}).filter(Boolean).sort((a, b) => b.total - a.total);
function toggleVisit(client, source, adminId, keys) {
  const now = nowLocal();
  const lastV = source === 'door' && keys === undefined ? q1("SELECT * FROM visits WHERE client_id = ? AND status = 'in' ORDER BY id DESC LIMIT 1", client.id) : null;
  const late = lastV && lastV.auto_closed && lastV.checkout_at && lastV.checkout_at > shiftH(now, -2) ? lastV : null;
  const open = q1("SELECT * FROM visits WHERE client_id = ? AND status = 'in' AND checkout_at IS NULL ORDER BY id DESC LIMIT 1", client.id) || late;
  if (open) {
    const dbt = debtOf(client.id);
    if (source === 'door' && Date.parse(now.replace(' ', 'T') + 'Z') - Date.parse(open.checkin_at.replace(' ', 'T') + 'Z') < 5000) return { result: 'already_in', visit: open };
    run('UPDATE visits SET checkout_at = ?, key_ok = 1, auto_closed = 0 WHERE id = ?', now, open.id);
    const v = q1('SELECT * FROM visits WHERE id = ?', open.id);
    broadcast('visit', { id: v.id, type: 'out', client_id: client.id, name: shortName(client), at: now, source, keys: keysOf(v), debt: dbt.all });
    const mo = now.slice(0, 7);
    const month = q1("SELECT COUNT(*) n FROM visits WHERE client_id = ? AND status = 'in' AND substr(checkin_at, 1, 7) = ?", client.id, mo).n;
    return { result: 'out', visit: v, minutes: minutesBetween(v.checkin_at, now), keys: keysOf(v), month_visits: month, fee_debt: dbt.fee.total, debt: dbt.total, debt_items: dbt.list.map(x => x.items).filter(Boolean).join(', ') };
  }
  const fz = freezeOf(client.id);
  if (fz && fz.from_date <= today()) { endFreeze(client, adminId, 'visit'); client = q1('SELECT * FROM clients WHERE id = ?', client.id); }
  const m = membership(client);
  if (m.status === 'none' || m.status === 'future') {
    const id = run("INSERT INTO visits(client_id, status, checkin_at, checkout_at, source, reason) VALUES(?, 'denied', ?, ?, ?, ?)", client.id, now, now, source, m.status).lastInsertRowid;
    broadcast('visit', { id, type: 'denied', client_id: client.id, name: shortName(client), at: now, reason: m.status, source });
    return { result: 'denied', reason: m.status, end_date: client.end_date };
  }
  if (keys === undefined && source === 'door' && !client.staff) return { result: 'need_locker', max: LOCKERS(), taken: keysTaken(), broken: [...brokenSet()], lt: lockTok(client.id), days_left: m.days_left, gender: client.gender || null };
  const ks = normKeys(keys);
  const exp = m.status === 'expired';
  const id = run("INSERT INTO visits(client_id, status, checkin_at, source, keys, reason) VALUES(?, 'in', ?, ?, ?, ?)", client.id, now, source, ks.length ? JSON.stringify(ks) : null, exp ? 'expired' : null).lastInsertRowid;
  broadcast('visit', { id, type: 'in', client_id: client.id, name: shortName(client), at: now, source, days_left: m.days_left, keys: ks, expired: exp });
  if (adminId) audit(adminId, 'visit.manual', clientName(client));
  return { result: 'in', visit: q1('SELECT * FROM visits WHERE id = ?', id), days_left: m.days_left, keys: ks, expired: exp, end_date: exp ? client.end_date : undefined };
}

const routes = [];
const route = (method, pattern, handler, opts = {}) => {
  const keys = [];
  const re = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '$');
  routes.push({ method, re, keys, handler, ...opts });
};
const A = (method, pattern, perm, handler) => route(method, pattern, handler, { admin: true, perm });

route('GET', '/api/public/info', () => {
  const td = today();
  const plans = qa('SELECT * FROM plans WHERE active = 1 ORDER BY sort');
  const h = hoursFor(td);
  const now = nowLocal().slice(11, 16);
  return {
    gym: getSetting(db, 'gym'), hours: getSetting(db, 'hours'), open_now: isOpen(h, now), today_hours: h, today_special: specialFor(td), specials: upcomingSpecials(td),
    plans: plans.map(p => ({ id: p.id, code: p.code, kind: p.kind, price: p.price, days: p.days, style: p.style,
      name: { ru: p.name_ru, sr: p.name_sr, en: p.name_en }, desc: { ru: p.desc_ru, sr: p.desc_sr, en: p.desc_en }, tag: { ru: p.tag_ru, sr: p.tag_sr, en: p.tag_en } })),
    google: getSetting(db, 'google'), reviews: getSetting(db, 'reviews'), gallery: galDto(),
  };
});

route('POST', '/api/app/activate', ({ body, req }) => {
  const code = String(body.code || '').toUpperCase().trim();
  const a = q1('SELECT * FROM access_codes WHERE code = ?', code);
  if (!a) fail(404, 'code_invalid');
  if (a.used_at) fail(410, 'code_used');
  if (a.expires_at < nowLocal()) fail(410, 'code_expired');
  const gen = (q1('SELECT app_gen FROM clients WHERE id = ?', a.client_id)?.app_gen || 0) + 1;
  const t = signToken({ k: 'c', id: a.client_id, g: gen, at: Date.now() });
  tx(() => {
    run('UPDATE clients SET app_gen = ? WHERE id = ?', gen, a.client_id);
    run('UPDATE access_codes SET used_at = ? WHERE code = ?', nowLocal(), code);
    run('UPDATE devices SET active = 0 WHERE client_id = ?', a.client_id);
    run('INSERT INTO devices(token_hash, client_id, created_at, last_seen, user_agent) VALUES(?,?,?,?,?)', sha(t), a.client_id, nowLocal(), nowLocal(), String(req.headers['user-agent'] || '').slice(0, 200));
  });
  const c = q1('SELECT * FROM clients WHERE id = ?', a.client_id);
  broadcast('activated', { client_id: c.id, name: shortName(c), code });
  return { token: t, client: clientDto(c, c.lang) };
});

const C = (method, pattern, handler) => route(method, pattern, handler, { client: true });
const hallNow = () => {
  const r = { total: 0, m: 0, f: 0 };
  for (const v of qa("SELECT v.keys, c.gender FROM visits v LEFT JOIN clients c ON c.id = v.client_id WHERE v.status = 'in' AND v.checkout_at IS NULL AND COALESCE(c.staff, 0) = 0")) {
    r.total++;
    const k = keysOf(v)[0], g = v.gender || (k ? (String(k)[0] === 'F' ? 'f' : 'm') : null);
    if (g) r[g]++;
  }
  return r;
};
C('GET', '/api/app/hall', () => hallNow());
C('GET', '/api/app/me', ({ client, query }) => {
  const lang = query.lang || client.lang;
  const td = today();
  const month = td.slice(0, 7);
  const st = q1("SELECT COUNT(*) n, SUM((julianday(checkout_at) - julianday(checkin_at)) * 1440) mins FROM visits WHERE client_id = ? AND status = 'in' AND substr(checkin_at, 1, 7) = ?", client.id, month);
  const last = qa("SELECT checkin_at, checkout_at, auto_closed, keys FROM visits WHERE client_id = ? AND status = 'in' ORDER BY checkin_at DESC LIMIT 5", client.id);
  const week = q1("SELECT COUNT(*) n FROM visits WHERE client_id = ? AND status = 'in' AND checkin_at >= ?", client.id, addDays(td, -((weekday(td) + 6) % 7))).n;
  const dbt = debtOf(client.id);
  return { hall: hallNow(), debt: dbt.total, debt_paid: dbt.paid, debt_list: dbt.lines.map(({ at, name, qty, price, sum }) => ({ at, name, qty, price, sum })), fee_debt: dbt.fee.total, fee_list: dbt.fee.list.map(x => ({ at: x.created_at, name: x['name_' + (['sr', 'ru', 'en'].includes(lang) ? lang : 'sr')] || x.name_sr, start: x.start_date, end: x.end_date, due: x.due, paid: x.paid, left: x.left })), client: clientDto(client, lang), month_visits: st.n, month_minutes: Math.round(st.mins || 0), week_visits: week, last, gym: getSetting(db, 'gym'), hours: getSetting(db, 'hours'), today_hours: hoursFor(td), specials: upcomingSpecials(td), now: nowLocal() };
});
C('GET', '/api/app/history', ({ client, query }) => {
  const month = /^\d{4}-\d{2}$/.test(query.month || '') ? query.month : today().slice(0, 7);
  return {
    month,
    visits: qa("SELECT checkin_at, checkout_at, auto_closed, keys FROM visits WHERE client_id = ? AND status = 'in' AND substr(checkin_at, 1, 7) = ? ORDER BY checkin_at DESC", client.id, month),
    periods: (() => { const a = month + '-01', b = month + '-31'; const ps = qa("SELECT start_date s, end_date e FROM payments WHERE client_id = ? AND kind = 'membership' AND start_date IS NOT NULL AND end_date IS NOT NULL AND start_date <= ? AND end_date >= ?", client.id, b, a); const c = q1('SELECT start_date, end_date FROM clients WHERE id = ?', client.id); if (c?.start_date && c?.end_date && c.start_date <= b && c.end_date >= a && !ps.some(p => p.s === c.start_date && p.e === c.end_date)) ps.push({ s: c.start_date, e: c.end_date }); return ps; })(),
  };
});
C('POST', '/api/app/scan', ({ client, body }) => {
  const lt = String(body.lt || '');
  const okLt = lt && (lt === lockTok(client.id) || lt === lockTok(client.id, -1));
  if (!okLt && !validDoorKey(String(body.k || ''))) fail(400, 'door_invalid');
  const lk = okLt ? (Array.isArray(body.keys) ? body.keys : body.locker ? [keySide(client.gender) + Math.round(+body.locker)] : []) : undefined;
  const r = toggleVisit(client, 'door', null, lk);
  return { ...r, client: clientDto(client, client.lang) };
});
C('POST', '/api/app/lang', ({ client, body }) => { if (['ru', 'sr', 'en'].includes(body.lang)) run('UPDATE clients SET lang = ? WHERE id = ?', body.lang, client.id); return { ok: true }; });
C('POST', '/api/app/logout', ({ req, client }) => { const h = sha(req.headers.authorization.slice(7)); run('UPDATE devices SET active = 0 WHERE token_hash = ?', h); run('INSERT OR IGNORE INTO revoked(hash, at) VALUES(?, ?)', h, nowLocal()); run('DELETE FROM push_subs WHERE client_id = ?', client.id); return { ok: true }; });
C('GET', '/api/app/push', ({ client }) => ({ key: VAPID.pub, expiry: !!client.push_expiry, bday: !!client.push_bday, close: !!client.push_close, sched: client.push_sched !== 0, devices: q1('SELECT COUNT(*) n FROM push_subs WHERE client_id = ?', client.id).n }));
C('POST', '/api/app/push/subscribe', ({ client, body }) => {
  const s = body.sub || {};
  if (!/^https:\/\//.test(String(s.endpoint || '')) || !s.keys?.p256dh || !s.keys?.auth) fail(400, 'bad_subscription');
  run(`INSERT INTO push_subs(client_id, endpoint, p256dh, auth, created_at) VALUES(?,?,?,?,?)
    ON CONFLICT(endpoint) DO UPDATE SET client_id = excluded.client_id, p256dh = excluded.p256dh, auth = excluded.auth`, client.id, s.endpoint, s.keys.p256dh, s.keys.auth, nowLocal());
  return { ok: true };
});
C('POST', '/api/app/push/unsubscribe', ({ client, body }) => { run('DELETE FROM push_subs WHERE client_id = ? AND endpoint = ?', client.id, String(body.endpoint || '')); return { ok: true }; });
C('POST', '/api/app/push/prefs', ({ client, body }) => {
  run('UPDATE clients SET push_expiry = ?, push_bday = ?, push_close = ?, push_sched = ? WHERE id = ?', body.expiry ? 1 : 0, body.bday ? 1 : 0, body.close === false ? 0 : 1, body.sched === false ? 0 : 1, client.id);
  return { ok: true };
});
C('POST', '/api/app/push/test', async ({ client, query }) => {
  const type = body_type(query);
  const c = type === 'expiry' ? { ...client, end_date: client.end_date || addDays(today(), 3) } : client;
  const n = type === 'sched' ? schedMsg(false, [addDays(today(), 7)]) : 30;
  return { sent: await pushToClient(client, pushText(type, c, query.lang || client.lang, n)) };
});
const body_type = (q) => (['bday', 'close', 'sched'].includes(q.type) ? q.type : 'expiry');
C('GET', '/api/app/photo', ({ client }) => ({ __file: path.join(PHOTOS, client.id + '.jpg') }));

const loginFails = new Map();
const clientIp = (req) => String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
route('POST', '/api/admin/login', ({ body, req }) => {
  const ip = clientIp(req), now = Date.now();
  const f = (loginFails.get(ip) || []).filter(t => now - t < 10 * 60e3);
  if (f.length >= 10) { console.log(`[login] blocked: ${ip}`); fail(429, 'too_many_attempts'); }
  const a = q1('SELECT * FROM admins WHERE username = ? AND active = 1', String(body.username || '').trim().toLowerCase());
  if (!a || !checkPassword(String(body.password || ''), a.pass_salt, a.pass_hash)) { f.push(now); loginFails.set(ip, f); console.log(`[login] failed ${f.length}/10 · ${ip}`); fail(401, 'bad_login'); }
  loginFails.delete(ip); console.log(`[login] ok: ${a.username}`);
  audit(a.id, 'login', a.name);
  return { __cookie: adminCookie(req, a), ok: true };
});
A('POST', '/api/admin/logout', null, ({ req, admin }) => {
  run('INSERT OR IGNORE INTO revoked(hash, at) VALUES(?, ?)', sha(parseCookies(req).xg_admin || ''), nowLocal());
  audit(admin.id, 'logout', admin.name);
  return { __cookie: 'xg_admin=; HttpOnly; Path=/; Max-Age=0', ok: true };
});
A('GET', '/api/admin/me', null, ({ admin }) => ({ id: admin.id, name: admin.name, username: admin.username, role: admin.role, is_owner: !!admin.is_owner, perms: admin.permList }));
A('GET', '/api/admin/events', null, ({ res }) => {
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  res.write('retry: 3000\n\n');
  listeners.add(res);
  res.on('close', () => listeners.delete(res));
  return { __handled: true };
});

function cashOf(from, to) {
  const pays = qa("SELECT p.id, p.kind, p.amount, p.due, (SELECT COALESCE(SUM(x.amount), 0) FROM payments x WHERE x.ref_id = p.id) parts, p.method, p.created_at, p.note, p.client_id, c.created_at c_at, c.first_name, c.last_name, pl.name_sr plan, a.name admin_name FROM payments p LEFT JOIN clients c ON c.id = p.client_id LEFT JOIN plans pl ON pl.id = p.plan_id LEFT JOIN admins a ON a.id = p.admin_id WHERE p.created_at > ? AND p.created_at <= ? ORDER BY p.created_at DESC, p.id DESC", from, to);
  const isNew = (x) => !['single', 'part'].includes(x.kind) && x.c_at && x.c_at.slice(0, 10) === x.created_at.slice(0, 10);
  const sh = shiftFinder();
  const list = pays.map(x => ({ at: x.created_at, client_id: x.client_id, name: x.client_id ? [x.first_name, x.last_name].filter(Boolean).join(' ') : (x.note || 'Gost'), type: x.kind === 'single' ? 'guest' : x.kind === 'part' ? 'part' : isNew(x) ? 'new' : 'renew', plan: x.kind === 'single' ? null : x.plan, amount: x.amount, due: x.due > x.amount ? x.due : null, method: x.method, by: sh.worker(x.created_at) || x.admin_name || null }));
  const grp = (f) => { const r = pays.filter(f); return { n: r.length, sum: r.reduce((a, x) => a + x.amount, 0) }; };
  const guests = grp(x => x.kind === 'single'), newm = grp(isNew), part = grp(x => x.kind === 'part'), renew = grp(x => !['single', 'part'].includes(x.kind) && !isNew(x));
  const gm = (m) => pays.filter(x => (m === 'card') === (x.method === 'card')).reduce((a, x) => a + x.amount, 0);
  const sales = qa("SELECT total, method FROM sales WHERE COALESCE(paid_at, created_at) > ? AND COALESCE(paid_at, created_at) <= ? AND method != 'debt' AND paid_part = 0", from, to);
  const parts = qa('SELECT amount total, method FROM sale_pays WHERE created_at > ? AND created_at <= ?', from, to);
  sales.push(...parts);
  const items = qa("SELECT pr.name, SUM(si.qty) qty, SUM(si.qty * si.price) sum FROM sale_items si JOIN sales s ON s.id = si.sale_id JOIN products pr ON pr.id = si.product_id WHERE COALESCE(s.paid_at, s.created_at) > ? AND COALESCE(s.paid_at, s.created_at) <= ? AND s.method NOT IN ('free', 'debt') AND s.paid_part = 0 GROUP BY si.product_id ORDER BY sum DESC, pr.name", from, to);
  const debts = qa("SELECT s.id, s.created_at, s.total - s.paid_part total, s.client_id, c.first_name, c.last_name FROM sales s LEFT JOIN clients c ON c.id = s.client_id WHERE s.created_at > ? AND s.created_at <= ? AND s.method = 'debt' ORDER BY s.created_at", from, to);
  const freeQty = q1("SELECT COALESCE(SUM(si.qty), 0) n FROM sale_items si JOIN sales s ON s.id = si.sale_id WHERE s.created_at > ? AND s.created_at <= ? AND s.method = 'free'", from, to).n;
  return {
    gym: { visits: q1("SELECT COUNT(*) n FROM visits v LEFT JOIN clients c ON c.id = v.client_id WHERE v.status = 'in' AND v.checkin_at > ? AND v.checkin_at <= ? AND COALESCE(c.staff, 0) = 0", from, to).n,
      guests, renew, newm, part, list, total: guests.sum + renew.sum + newm.sum + part.sum, cash: gm('cash'), card: gm('card'), debt: pays.reduce((a, x) => a + (x.due > x.amount ? Math.max(0, x.due - x.amount - x.parts) : 0), 0) },
    bar: { debt: { total: debts.reduce((a, x) => a + x.total, 0), list: debts.map(x => ({ at: x.created_at, client_id: x.client_id, name: [x.first_name, x.last_name].filter(Boolean).join(' '), total: x.total })) },
      items, part: { n: parts.length, sum: parts.reduce((a, x) => a + x.total, 0) }, qty: items.reduce((a, x) => a + x.qty, 0), free_qty: freeQty, total: sales.reduce((a, x) => a + x.total, 0),
      cash: sales.filter(x => x.method === 'cash').reduce((a, x) => a + x.total, 0), card: sales.filter(x => x.method === 'card').reduce((a, x) => a + x.total, 0) },
  };
}
db.exec('CREATE TABLE IF NOT EXISTS cash_shifts (id INTEGER PRIMARY KEY, opened_at TEXT NOT NULL, opened_by INTEGER, closed_at TEXT, closed_by INTEGER)');
for (const c of ['open_cash INTEGER', 'close_cash INTEGER', 'close_note TEXT', 'counts TEXT', 'worker TEXT', 'close_card INTEGER']) { try { db.exec(`ALTER TABLE cash_shifts ADD COLUMN ${c}`); } catch {} }
const cashNum = (v) => { if (v === undefined || v === null || v === '') return null; const n = Math.round(+v); if (!(n >= 0 && n <= 1e8)) fail(400, 'bad_amount'); return n; };
const workerName = (v) => { const s = String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, 40); if (s && !/\p{L}{2}/u.test(s)) fail(400, 'worker_bad'); return s; };
const dayStart = (td) => addDays(td, -1) + ' 99';
if ((process.env.RENDER || process.env.XGYM_DEMO) && !process.env.XGYM_PROD && !q1('SELECT 1 FROM cash_shifts WHERE closed_at < ?', today())) {
  const ads = qa('SELECT id FROM admins WHERE deleted = 0 ORDER BY id LIMIT 2').map(a => a.id);
  const a1 = ads[0] || null, a2 = ads[1] || a1;
  for (let k = 62; k >= 1; k--) {
    const d = addDays(today(), -k);
    run('INSERT INTO cash_shifts(opened_at, opened_by, closed_at, closed_by) VALUES(?,?,?,?)', d + ' 08:00:00', a1, d + ' 14:00:00', a1);
    run('INSERT INTO cash_shifts(opened_at, opened_by, closed_at, closed_by) VALUES(?,?,?,?)', d + ' 14:00:00', a2, d + ' 22:00:00', a2);
  }
}
const cashOpenRow = () => q1('SELECT s.*, a.name ob FROM cash_shifts s LEFT JOIN admins a ON a.id = s.opened_by WHERE s.closed_at IS NULL ORDER BY s.id DESC LIMIT 1');
const closeAt = (d) => { const h = hoursFor(d); return d + ' ' + (h ? h[1] : '23:59') + ':00'; };
const implicitOpen = (td, rows) => { if (rows.length) return false; const h = hoursFor(td), n = nowLocal().slice(11, 16); return !!h && n >= h[0] && n < h[1]; };
const cashClosedToday = (td) => qa('SELECT s.*, a.name ob, b.name cb FROM cash_shifts s LEFT JOIN admins a ON a.id = s.opened_by LEFT JOIN admins b ON b.id = s.closed_by WHERE s.closed_at IS NOT NULL AND substr(s.closed_at, 1, 10) = ? ORDER BY s.closed_at', td);
const shiftIsOpen = () => { const td = today(); return !!cashOpenRow() || implicitOpen(td, cashClosedToday(td)); };
const needShift = () => { if (!shiftIsOpen()) fail(409, 'shift_closed_pay'); };
A('GET', '/api/admin/shift-state', null, () => { const open = shiftIsOpen(), op = cashOpenRow(); return { open, need_cash: open && (op?.open_cash ?? null) === null, need_name: open && !op?.worker, key: op ? 's' + op.id : today() }; });
A('GET', '/api/admin/day-cash', null, ({ query }) => {
  const now = today(), min = addDays(now, -92);
  let td = /^\d{4}-\d{2}-\d{2}$/.test(query?.date || '') ? query.date : now;
  if (td < min) td = min;
  if (td > now) td = now;
  const isToday = td === now, END = td + ' 99';
  const rows = cashClosedToday(td);
  let prev = dayStart(td);
  const closed = rows.map(r => { const x = { id: r.id, opened_at: r.opened_at.slice(0, 10) === td ? r.opened_at : null, closed_at: r.closed_at, opened_by: r.ob || null, closed_by: r.cb || null, worker: r.worker || null, open_cash: r.open_cash, close_cash: r.close_cash, close_card: r.close_card, close_note: r.close_note || null, counts: r.counts ? JSON.parse(r.counts) : null, ...cashOf(prev, r.closed_at) }; prev = r.closed_at; return x; }).reverse();
  const op = isToday ? cashOpenRow() : null;
  const cur = { open: isToday && (!!op || implicitOpen(td, rows)), opened_at: op && op.opened_at.slice(0, 10) === td ? op.opened_at : null, opened_by: op?.ob || null, n: rows.length + 1, worker: op?.worker || null, since_close: !op && rows.length ? prev : null, open_cash: op ? op.open_cash : null, ...cashOf(prev, END) };
  const day = cashOf(dayStart(td), END);
  const workers = isToday ? qa('SELECT worker w, MAX(id) m FROM cash_shifts WHERE worker IS NOT NULL AND opened_at >= ? GROUP BY worker ORDER BY m DESC LIMIT 12', addDays(now, -60)).map(x => x.w) : [];
  return { date: td, today: now, min, is_today: isToday, workers, gym: cur.gym, bar: cur.bar, cur, closed, day_total: day.gym.total + day.bar.total };
});
const outAll = (admin, now) => {
  const l = qa("SELECT id, keys FROM visits WHERE status = 'in' AND checkout_at IS NULL"), keys = l.reduce((a, v) => a + keysOf(v).length, 0);
  if (!l.length) return { n: 0, keys: 0 };
  run("UPDATE visits SET checkout_at = ?, key_ok = 1 WHERE status = 'in' AND checkout_at IS NULL", now);
  audit(admin.id, 'visit.out_all', `${l.length} · ključeva ${keys}`);
  return { n: l.length, keys };
};
A('POST', '/api/admin/visits/checkout-all', 'checkin', ({ admin }) => {
  const now = nowLocal(), r = tx(() => outAll(admin, now));
  if (r.n) broadcast('visit', { type: 'out_all', at: now });
  return { ok: true, ...r };
});
A('POST', '/api/admin/cash-shift/open-cash', null, ({ body, admin }) => {
  const td = today(), v = cashNum(body?.cash), op = cashOpenRow(), nw = workerName(body?.worker), w = op?.worker || nw || null;
  if (v === null) fail(400, 'bad_amount');
  if (!op && !implicitOpen(td, cashClosedToday(td))) fail(400, 'shift_closed');
  if (op?.worker && nw && nw !== op.worker) fail(400, 'worker_locked');
  if (!admin.is_owner && op && op.open_cash !== null && v !== op.open_cash) fail(403, 'cash_owner');
  if (op) run('UPDATE cash_shifts SET open_cash = ?, worker = ? WHERE id = ?', v, w, op.id);
  else run('INSERT INTO cash_shifts(opened_at, opened_by, open_cash, worker) VALUES(?, NULL, ?, ?)', td + ' 00:00:00', v, w);
  audit(admin.id, 'cash.start', [w, fmtDin(v)].filter(Boolean).join(' · '));
  broadcast('cash', { start: v });
  return { ok: true, open_cash: v };
});
A('POST', '/api/admin/cash-shift/close', null, ({ body, admin }) => {
  const td = today(), now = nowLocal(), b = body || {};
  const real = cashNum(b.cash), card = cashNum(b.card), wk = workerName(b.worker) || null, note = String(b.note || '').trim().slice(0, 160) || null;
  const cnt = (Array.isArray(b.counts) ? b.counts : []).map(x => ({ id: +x.id, was: Math.round(+x.was), real: Math.round(+x.real) }));
  if (cnt.length && !can(admin, 'bar_sell') && !can(admin, 'bar_manage')) fail(403, 'forbidden');
  if (cnt.some(x => !Number.isFinite(x.was) || !(x.real >= 0 && x.real <= 100000))) fail(400, 'stock_invalid');
  if (b.out_all && !can(admin, 'checkin')) fail(403, 'forbidden');
  const op = cashOpenRow(), rows = cashClosedToday(td);
  if (!op && !implicitOpen(td, rows)) fail(400, 'shift_closed');
  const c = cashOf(rows.length ? rows[rows.length - 1].closed_at : dayStart(td), now);
  const bs = shiftNow(), start = op ? op.open_cash : null, diff = [];
  const need = (start ?? 0) + c.gym.cash + c.bar.cash;
  if (real === null) fail(400, 'bad_amount');
  if (real !== need && !/\p{L}{2}/u.test(note || '')) fail(400, 'note_diff', null, { need });
  let out = null;
  tx(() => {
    for (const x of cnt) {
      const p = q1('SELECT id, name, stock FROM products WHERE id = ?', x.id), d = x.real - x.was;
      if (!p || !d) continue;
      const to = Math.max(0, p.stock + d);
      diff.push({ name: p.name, was: x.was, real: x.real });
      if (to === p.stock) continue;
      if (!admin.is_owner) { audit(admin.id, 'bar.count', `${p.name} · ${x.was} ≠ ${x.real} · zatvaranje smene, stanje nije menjano`); continue; }
      run('UPDATE products SET stock = ? WHERE id = ?', to, p.id);
      run('INSERT INTO stock_moves(product_id, qty, created_at, admin_id, note) VALUES(?,?,?,?,?)', p.id, to - p.stock, now, admin.id, 'smena');
      audit(admin.id, 'bar.count', `${p.name} · ${p.stock} → ${to} · zatvaranje smene`);
    }
    const cj = cnt.length ? JSON.stringify({ n: cnt.length, diff, ...(admin.is_owner ? {} : { only: 1 }) }) : null;
    if (op) run('UPDATE cash_shifts SET closed_at = ?, closed_by = ?, close_cash = ?, close_note = ?, counts = ?, close_card = ?, worker = COALESCE(worker, ?) WHERE id = ?', now, admin.id, real, note, cj, card, wk, op.id);
    else run('INSERT INTO cash_shifts(opened_at, opened_by, closed_at, closed_by, open_cash, close_cash, close_note, counts, close_card, worker) VALUES(?, NULL, ?, ?, ?, ?, ?, ?, ?, ?)', td + ' 00:00:00', now, admin.id, start, real, note, cj, card, wk);
    if (b.out_all) out = outAll(admin, now);
    if (bs.n) run('INSERT INTO shifts(admin_id, opened_at, closed_at, n, qty, total, sellers) VALUES(?,?,?,?,?,?,?)', admin.id, bs.first || bs.from, now, bs.n, bs.qty, bs.total, JSON.stringify(bs.sellers.map(x => ({ name: x.name, n: x.n, total: x.total }))));
  });
  const must = start === null ? null : start + c.gym.cash + c.bar.cash, mustCard = c.gym.card + c.bar.card;
  audit(admin.id, 'cash.close', `gotovina ${fmtDin(c.gym.cash + c.bar.cash)}${real === null ? '' : ` · u kasi ${fmtDin(real)}${must === null || must === real ? '' : ` · razlika ${real > must ? '+' : '−'}${fmtDin(Math.abs(real - must))}`}`}${card === null ? '' : ` · kartica ${fmtDin(card)}${card === mustCard ? '' : ` · razlika ${card > mustCard ? '+' : '−'}${fmtDin(Math.abs(card - mustCard))}`}`}${note ? ` · ${note}` : ''}`);
  broadcast('cash', { closed: now });
  if (out?.n) broadcast('visit', { type: 'out_all', at: now });
  return { ok: true, closed_at: now, open_cash: start, close_cash: real, close_card: card, must, must_card: mustCard, out, ...c };
});
function cashAuto() {
  const now = nowLocal(), td = today();
  const op = cashOpenRow();
  if (op) { const ca = closeAt(op.opened_at.slice(0, 10)); if (now >= ca && ca > op.opened_at) { run('UPDATE cash_shifts SET closed_at = ? WHERE id = ?', ca, op.id); broadcast('cash', { closed: ca }); } }
  for (const d of [addDays(td, -1), td]) {
    const ca = closeAt(d);
    if (now < ca || cashOpenRow() || cashClosedToday(d).length) continue;
    const c = cashOf(dayStart(d), d + ' 99');
    if (!c.gym.list.length && !c.bar.qty && !c.bar.part.n) continue;
    run('INSERT INTO cash_shifts(opened_at, opened_by, closed_at, closed_by) VALUES(?, NULL, ?, NULL)', d + ' 00:00:00', ca);
    broadcast('cash', { closed: ca });
  }
}
A('POST', '/api/admin/cash-shift/open', null, ({ body, admin }) => {
  const td = today(), cash = cashNum(body?.cash), w = workerName(body?.worker);
  if (cashOpenRow() || implicitOpen(td, cashClosedToday(td))) fail(400, 'shift_open');
  if (!w) fail(400, 'worker_required');
  if (cash === null) fail(400, 'bad_amount');
  const now = nowLocal();
  run('INSERT INTO cash_shifts(opened_at, opened_by, open_cash, worker) VALUES(?, ?, ?, ?)', now, admin.id, cash, w);
  audit(admin.id, 'cash.open', now.slice(11, 16) + ` · ${w}` + (cash === null ? '' : ` · ${fmtDin(cash)}`));
  broadcast('cash', { opened: now });
  return { ok: true, opened_at: now };
});
if (process.env.XGYM_PROD && !getSetting(db, 'mig_del8824')) {
  const dv = qa("SELECT id, checkin_at FROM visits WHERE client_id = 8824 AND checkin_at LIKE '2026-12-21 00:17%' AND checkout_at LIKE '2026-12-21 00:18%'");
  if (dv.length === 1) { run('DELETE FROM visits WHERE id = ?', dv[0].id); audit(null, 'visit.delete', 'Viktor Balanev ' + dv[0].checkin_at.slice(0, 16)); }
  setSetting(db, 'mig_del8824', 1);
}
const GFIX = path.join(DATA, 'gender-fix.json');
if (!getSetting(db, 'mig_gender') && fs.existsSync(GFIX)) {
  const list = JSON.parse(fs.readFileSync(GFIX, 'utf8')), P = Object.fromEntries(qa("SELECT id, code, price FROM plans WHERE code IN ('m', 'f')").map(p => [p.code, p])), was = [], skip = [];
  let plans = 0;
  tx(() => {
    for (const [id, name] of list) {
      const c = q1('SELECT id, first_name, gender, plan_id, staff FROM clients WHERE id = ?', id);
      if (!c || c.staff || c.gender === 'f' || c.first_name !== name) { skip.push(id); continue; }
      const np = c.plan_id === P.m.id;
      was.push([c.id, c.gender, c.plan_id]);
      run("UPDATE clients SET gender = 'f', plan_id = ? WHERE id = ?", np ? P.f.id : c.plan_id, c.id);
      if (np) plans++;
    }
    fs.mkdirSync(path.join(DATA, 'backups'), { recursive: true });
    fs.writeFileSync(path.join(DATA, 'backups', 'gender-before.json'), JSON.stringify(was));
    audit(null, 'client.update', `Ispravljen pol: ${was.length}, članarina: ${plans}`);
    setSetting(db, 'mig_gender', { done: was.length, plans, skip });
  });
  console.log(`[gender] ${was.length} / ${plans} / ${skip.length}`);
}
if (process.env.XGYM_PROD && !getSetting(db, 'mig_gplan')) {
  tx(() => {
    const ids = qa("SELECT c.id FROM clients c JOIN plans p ON p.id = c.plan_id WHERE c.gender = 'f' AND c.staff = 0 AND p.code = 'm'").map(x => x.id);
    for (const id of ids) run("UPDATE clients SET plan_id = (SELECT id FROM plans WHERE code = 'f') WHERE id = ?", id);
    if (ids.length) audit(null, 'client.update', `Ispravljena članarina: ${ids.length}`);
    setSetting(db, 'mig_gplan', { ids });
  });
}
if (process.env.XGYM_PROD && !getSetting(db, 'mig_gpays')) {
  tx(() => {
    const ids = qa("SELECT p.id FROM payments p JOIN clients c ON c.id = p.client_id JOIN plans l ON l.id = p.plan_id WHERE c.gender = 'f' AND l.code = 'm'").map(x => x.id);
    fs.mkdirSync(path.join(DATA, 'backups'), { recursive: true });
    fs.writeFileSync(path.join(DATA, 'backups', 'gpays-before.json'), JSON.stringify(ids));
    run("UPDATE payments SET plan_id = (SELECT id FROM plans WHERE code = 'f') WHERE plan_id = (SELECT id FROM plans WHERE code = 'm') AND client_id IN (SELECT id FROM clients WHERE gender = 'f')");
    if (ids.length) audit(null, 'client.update', `Ispravljen naziv članarine u uplatama: ${ids.length}`);
    setSetting(db, 'mig_gpays', { n: ids.length });
  });
}
if (process.env.XGYM_PROD && !getSetting(db, 'mig_sale100')) {
  try {
    const sl = q1("SELECT * FROM sales WHERE id = 100 AND client_id = 8824 AND created_at = '2026-12-24 14:46:43' AND total = 100");
    const it = sl ? qa('SELECT i.*, p.name FROM sale_items i JOIN products p ON p.id = i.product_id WHERE i.sale_id = 100') : [];
    if (it.length === 1 && it[0].qty === 1 && it[0].name === 'Kafe') {
      const f = path.join(DATA, 'backups', 'before-1.49.0.db');
      fs.mkdirSync(path.dirname(f), { recursive: true });
      if (!fs.existsSync(f)) db.exec(`VACUUM INTO '${f.replace(/'/g, "''")}'`);
      tx(() => {
        const pays = qa('SELECT * FROM sale_pays WHERE sale_id = 100');
        run('DELETE FROM sale_pays WHERE sale_id = 100');
        run('DELETE FROM sale_items WHERE sale_id = 100');
        run('DELETE FROM sales WHERE id = 100');
        run('UPDATE products SET stock = stock + 1 WHERE id = ?', it[0].product_id);
        audit(null, 'sale.delete', `${clientName(q1('SELECT * FROM clients WHERE id = 8824'))} #8824 · Kafe ×1 · ${fmtDin(100)} · 24.12.2026 14:46`);
        setSetting(db, 'mig_sale100', { sale: sl, items: it, pays });
      });
    } else setSetting(db, 'mig_sale100', { skip: true });
  } catch (e) { console.error('[sale100]', e.message); }
}
const moneyOf = (from, to) => {
  const a = dayStart(from), b = to + ' 99', inn = (x) => x > a && x <= b;
  const o = { gym: { sold: 0, got: 0, own: 0 }, bar: { sold: 0, got: 0, own: 0 }, cash: 0, card: 0 };
  const add = (k, x, at) => { o[k].got += x.amount; if (inn(at)) o[k].own += x.amount; o[x.method === 'card' ? 'card' : 'cash'] += x.amount; };
  for (const p of qa('SELECT p.kind, p.amount, p.due, p.method, p.created_at, r.created_at r_at FROM payments p LEFT JOIN payments r ON r.id = p.ref_id WHERE p.created_at > ? AND p.created_at <= ?', a, b)) {
    if (p.kind !== 'part') o.gym.sold += Math.max(p.due || 0, p.amount);
    add('gym', p, p.kind === 'part' ? p.r_at || '' : p.created_at);
  }
  o.bar.sold = q1("SELECT COALESCE(SUM(total), 0) s FROM sales WHERE created_at > ? AND created_at <= ? AND method != 'free'", a, b).s;
  for (const s of qa("SELECT total amount, method, created_at FROM sales WHERE COALESCE(paid_at, created_at) > ? AND COALESCE(paid_at, created_at) <= ? AND method NOT IN ('debt', 'free') AND paid_part = 0", a, b)) add('bar', s, s.created_at);
  for (const s of qa('SELECT sp.amount, sp.method, s.created_at FROM sale_pays sp JOIN sales s ON s.id = sp.sale_id WHERE sp.created_at > ? AND sp.created_at <= ?', a, b)) add('bar', s, s.created_at);
  for (const k of ['gym', 'bar']) { o[k].debt = Math.max(0, o[k].sold - o[k].own); o[k].back = o[k].got - o[k].own; }
  return { ...o, sold: o.gym.sold + o.bar.sold, got: o.gym.got + o.bar.got, debt: o.gym.debt + o.bar.debt, back: o.gym.back + o.bar.back };
};
const MKS = ['gym', 'bar'], MFS = ['sold', 'got', 'debt', 'back'];
const moneyMonths = (from, to) => {
  const out = [];
  for (let m = from.slice(0, 7); m <= to.slice(0, 7);) {
    const [y, n] = m.split('-').map(Number), nx = n === 12 ? `${y + 1}-01` : `${y}-${String(n + 1).padStart(2, '0')}`, f = m + '-01', l = addDays(nx + '-01', -1);
    out.push({ m, ...moneyOf(f < from ? from : f, l > to ? to : l) });
    m = nx;
  }
  return out;
};
const oweList = () => {
  const td = today(), a = dayStart(td), names = Object.fromEntries(qa('SELECT id, name FROM admins').map(x => [x.id, x.name]));
  return debtors().map(({ id, name, phone, total, fee, bar, since }) => {
    const d = debtOf(id), c = q1('SELECT * FROM clients WHERE id = ?', id);
    const items = [
      ...d.fee.list.map(x => ({ k: 'fee', at: x.created_at, plan: { ru: x.name_ru, sr: x.name_sr, en: x.name_en }, full: x.due, paid: x.paid, left: x.left, by: names[q1('SELECT admin_id a FROM payments WHERE id = ?', x.id)?.a] || '' })),
      ...d.list.map(x => ({ k: 'bar', at: x.created_at, items: x.items || '', full: x.full, paid: x.paid, left: x.total, by: names[q1('SELECT admin_id a FROM sales WHERE id = ?', x.id)?.a] || '' })),
    ].sort((p, q) => q.at.localeCompare(p.at));
    return { id, name, phone, has_photo: !!c.has_photo, in_gym: !!q1("SELECT 1 FROM visits WHERE client_id = ? AND status = 'in' AND checkout_at IS NULL", id), total, fee, bar, since, items, today: items.filter(x => x.at > a).reduce((p, x) => p + x.left, 0) };
  });
};
A('GET', '/api/admin/money', null, ({ query, admin }) => {
  const td = today(), okD = (x) => /^\d{4}-\d{2}-\d{2}$/.test(String(x || '')) && !Number.isNaN(Date.parse(x));
  const back = (n) => { const d = new Date(td.slice(0, 7) + '-01T12:00:00Z'); d.setUTCMonth(d.getUTCMonth() - n); return d.toISOString().slice(0, 10); };
  const min = (q1('SELECT MIN(d) d FROM (SELECT MIN(created_at) d FROM payments UNION ALL SELECT MIN(created_at) d FROM sales)').d || td).slice(0, 10);
  let p = can(admin, 'stats') && ['month', 'm3', 'm6', 'y', 'c'].includes(query?.p) ? query.p : 'day', from = td, to = td;
  if (p === 'c' && !(okD(query.from) && okD(query.to))) p = 'month';
  if (p === 'c') { [from, to] = [query.from, query.to].sort(); if (to > td) to = td; if (from > to) from = to; if (from < min) from = min < to ? min : to; }
  else if (p !== 'day') from = back({ month: 0, m3: 2, m6: 5, y: 11 }[p]);
  const months = p === 'day' || p === 'month' ? [] : moneyMonths(from, to);
  let tot;
  if (months.length > 1) {
    const sum = (f) => months.reduce((a, x) => a + f(x), 0);
    tot = { cash: sum(x => x.cash), card: sum(x => x.card) };
    for (const f of MFS) tot[f] = sum(x => x[f]);
    for (const k of MKS) tot[k] = Object.fromEntries(MFS.map(f => [f, sum(x => x[k][f])]));
  } else tot = moneyOf(from, to);
  const list = oweList(), sum = (k) => list.reduce((a, x) => a + x[k], 0);
  return { p, from, to, min, ...tot, months: months.length > 1 ? months.map(x => ({ m: x.m, sold: x.sold, debt: x.debt, back: x.back, got: x.got })) : [], owe: { total: sum('total'), fee: sum('fee'), bar: sum('bar'), today: sum('today'), n: list.length, n_today: list.filter(x => x.today > 0).length, list } };
});
if (!process.env.XGYM_PROD && (process.env.RENDER || process.env.XGYM_DEMO) && !getSetting(db, 'mig_demo_people')) demoPeople();
function demoPeople() {
  const td = today(), now = nowLocal(), PL = Object.fromEntries(qa('SELECT * FROM plans').map(p => [p.code, p])), PR = Object.fromEntries(qa('SELECT * FROM products').map(p => [p.name, p]));
  const ads = qa('SELECT id FROM admins WHERE deleted = 0 ORDER BY id LIMIT 2').map(a => a.id), a1 = ads[0], a2 = ads[1] || a1;
  const ago = (min) => { const m = +now.slice(11, 13) * 60 + +now.slice(14, 16) - min, x = Math.max(1, m); return `${td} ${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}:00`; };
  let z = 77; const rnd = () => (z = (z * 16807) % 2147483647) / 2147483647;
  const person = (first, last, phone, g, bday, days) => +run('INSERT INTO clients(first_name, last_name, phone, birthday, gender, consent_data, consent_bday, lang, created_at, created_by) VALUES(?,?,?,?,?,1,1,?,?,?)', first, last, phone, bday, g, 'sr', addDays(td, -days) + ' 10:00:00', a1).lastInsertRowid;
  const pay = (cid, code, start, amount, due = null, at = start + ' 17:20:00') => {
    const p = PL[code], end = planEnd(start, p.days);
    const id = +run("INSERT INTO payments(client_id, plan_id, kind, amount, due, method, start_date, end_date, created_at, admin_id) VALUES(?,?,'membership',?,?,'cash',?,?,?,?)", cid, p.id, amount, due, start, end, at, a1).lastInsertRowid;
    run('UPDATE clients SET plan_id = ?, start_date = ?, end_date = ? WHERE id = ?', p.id, start, end, cid);
    return { id, end };
  };
  const visits = (cid, from, perWeek, h0) => {
    for (let d = from; d < td; d = addDays(d, 1)) {
      if (rnd() > perWeek / 7 || !q1('SELECT 1 FROM payments WHERE client_id = ? AND start_date <= ? AND end_date >= ?', cid, d, d)) continue;
      const m = String(Math.floor(rnd() * 60)).padStart(2, '0'), h = h0 + Math.floor(rnd() * 3);
      run("INSERT INTO visits(client_id, status, checkin_at, checkout_at, source, auto_closed) VALUES(?,'in',?,?,'door',0)", cid, `${d} ${String(h).padStart(2, '0')}:${m}:00`, `${d} ${String(h + 1).padStart(2, '0')}:${m}:00`);
    }
  };
  const veteran = (cid, days, codes, pause) => {
    let s = addDays(td, -days), i = 0;
    while (s <= td) { const c = codes[i++ % codes.length], e = pay(cid, c, s, PL[c].price).end; if (e >= td) break; s = addDays(e, i % pause === 0 ? 24 : 1); }
  };
  const sale = (cid, at, items, method = 'debt', by = a1) => {
    const it = items.filter(x => PR[x[0]]), total = it.reduce((a, [n, q]) => a + PR[n].price * q, 0);
    const id = +run('INSERT INTO sales(created_at, admin_id, client_id, total, method) VALUES(?,?,?,?,?)', at, by, cid, total, method).lastInsertRowid;
    for (const [n, q] of it) { run('INSERT INTO sale_items(sale_id, product_id, qty, price, cost) VALUES(?,?,?,?,?)', id, PR[n].id, q, PR[n].price, PR[n].cost); if (at >= td) run('UPDATE products SET stock = MAX(0, stock - ?) WHERE id = ?', q, PR[n].id); }
    return id;
  };
  const salePart = (id, amount, at) => { run("INSERT INTO sale_pays(sale_id, amount, method, created_at, admin_id) VALUES(?,?,'cash',?,?)", id, amount, at, a1); run('UPDATE sales SET paid_part = paid_part + ? WHERE id = ?', amount, id); };
  const feePart = (id, amount, at) => run("INSERT INTO payments(client_id, plan_id, kind, amount, method, created_at, admin_id, ref_id) SELECT client_id, plan_id, 'part', ?, 'cash', ?, ?, id FROM payments WHERE id = ?", amount, at, a1, id);
  tx(() => {
    const dragan = person('Dragan', 'Veselinović', '063 210 33 01', 'm', '1984-05-17', 1090);
    veteran(dragan, 1090, ['m'], 7); visits(dragan, addDays(td, -1090), 3.4, 17);
    const milena = person('Milena', 'Stojković', '064 210 33 02', 'f', '1991-09-03', 740);
    veteran(milena, 740, ['f', 'f', 'f', 'kf'], 5); visits(milena, addDays(td, -740), 2.6, 9);
    const zoran = person('Zoran', 'Ristić', '065 210 33 03', 'm', '1979-02-21', 1000);
    veteran(zoran, 1000, ['k', 'k', 'g'], 3); visits(zoran, addDays(td, -1000), 2.9, 19);

    const goran = person('Goran', 'Perić', '061 210 33 04', 'm', '1996-07-11', 200);
    let s = addDays(td, -200); while (addDays(s, 33) < addDays(td, -6)) { pay(goran, 'm', s, 2500); s = addDays(s, 33); }
    pay(goran, 'm', addDays(td, -6), 1800, 2500); visits(goran, addDays(td, -200), 3, 18);

    const snezana = person('Snežana', 'Vuković', '062 210 33 05', 'f', '1988-11-30', 100);
    pay(snezana, 'f', addDays(td, -100), 2000); pay(snezana, 'f', addDays(td, -45), 1000, 2000); pay(snezana, 'f', addDays(td, -12), 0, 2000); visits(snezana, addDays(td, -100), 2.5, 10);

    const nenad = person('Nenad', 'Aleksić', '069 210 33 06', 'm', '1993-03-08', 150);
    pay(nenad, 'm', addDays(td, -150), 2500);
    const n1 = pay(nenad, 'm', addDays(td, -50), 500, 2500).id; pay(nenad, 'm', addDays(td, -18), 0, 2500);
    feePart(n1, 700, addDays(td, -20) + ' 18:40:00'); visits(nenad, addDays(td, -150), 3, 16);
    sale(nenad, addDays(td, -9) + ' 18:10:00', [['Protein šejk', 1], ['Voda 0,5 l', 2]]);

    const vesna = person('Vesna', 'Đukić', '060 210 33 07', 'f', '1999-01-25', 80);
    pay(vesna, 'f', addDays(td, -80), 2000); pay(vesna, 'f', addDays(td, -20), 2000); visits(vesna, addDays(td, -80), 3, 12);
    const v1 = sale(vesna, addDays(td, -7) + ' 13:15:00', [['Protein šejk', 2], ['Proteinska čokoladica', 1]]);
    salePart(v1, 300, addDays(td, -4) + ' 12:50:00'); sale(vesna, addDays(td, -2) + ' 13:05:00', [['Energetsko piće', 1]]);

    const radovan = person('Radovan', 'Krstić', '063 210 33 08', 'm', '1986-06-14', 60);
    pay(radovan, 'm', addDays(td, -60), 2500);
    const r1 = pay(radovan, 'm', addDays(td, -27), 1500, 2500).id; visits(radovan, addDays(td, -60), 3, 18);
    const early = +now.slice(11, 13) >= 15;
    if (early && !cashClosedToday(td).length && !cashOpenRow()) {
      run('INSERT INTO cash_shifts(opened_at, opened_by, closed_at, closed_by) VALUES(?,?,?,?)', td + ' 08:00:00', a1, td + ' 14:00:00', a1);
      run('INSERT INTO cash_shifts(opened_at, opened_by) VALUES(?,?)', td + ' 14:00:00', a2);
      sale(null, td + ' 09:40:00', [['Kafa', 2], ['Voda 0,5 l', 1]], 'cash', a1);
      sale(null, td + ' 12:10:00', [['Izotonični napitak', 1]], 'card', a1);
    }
    feePart(r1, 600, ago(35));
    sale(radovan, ago(30), [['Voda 1,5 l', 1], ['Banana', 2]], 'debt', a2);
    sale(null, ago(20), [['Kafa', 1], ['Proteinska čokoladica', 1]], 'cash', a2);
    const by = (y, n) => y + addDays(td, n).slice(4);
    for (const [cid, y, n] of [[goran, '1996', 0], [snezana, '1988', 0], [milena, '1991', 1], [vesna, '1999', 1], [zoran, '1979', 1]]) run('UPDATE clients SET birthday = ? WHERE id = ?', by(y, n), cid);
    qa("SELECT id FROM clients WHERE staff = 0 AND id NOT IN (?, ?, ?, ?, ?) AND end_date >= ? ORDER BY id LIMIT 4", goran, snezana, milena, vesna, zoran, td).forEach((c, i) => run('UPDATE clients SET birthday = ? WHERE id = ?', by(String(1984 + i * 4), [2, 2, 3, 4][i]), c.id));
    const jasna = person('Jasna', 'Obradović', '064 210 33 09', 'f', '1997-04-19', 0);
    pay(jasna, 'kf', td, 3500, 6000, ago(15));
    const yd = addDays(td, -1), rec = (d, h, nm, q, by) => { const p = q1('SELECT id FROM products WHERE name = ?', nm); if (!p) return; run('UPDATE products SET stock = stock + ? WHERE id = ?', q, p.id); run('INSERT INTO stock_moves(product_id, qty, created_at, admin_id) VALUES(?,?,?,?)', p.id, q, `${d} ${h}:00`, by); };
    rec(yd, '09:10', 'Voda 0,5 l', 24, a1); rec(yd, '16:20', 'Banana', 12, a2);
    if (now.slice(11, 16) > '09:30') rec(td, '09:15', 'Izotonični napitak', 12, a1);
    let start = 5000, from = dayStart(yd);
    for (const s of [...cashClosedToday(yd), ...cashClosedToday(td)]) {
      const c = cashOf(from, s.closed_at), real = start + c.gym.cash + c.bar.cash - (s.id % 2 ? 0 : 200);
      run('UPDATE cash_shifts SET open_cash = ?, close_cash = ?, close_card = ? WHERE id = ?', start, real, c.gym.card + c.bar.card, s.id);
      start = real; from = s.closed_at;
    }
    if (!cashOpenRow()) run('UPDATE cash_shifts SET close_cash = NULL WHERE id = (SELECT id FROM cash_shifts ORDER BY closed_at DESC LIMIT 1)');
    qa('SELECT id, opened_at FROM cash_shifts WHERE worker IS NULL').forEach(s => run('UPDATE cash_shifts SET worker = ? WHERE id = ?', +s.opened_at.slice(11, 13) < 12 ? 'Marko' : 'Jelena', s.id));
    setSetting(db, 'mig_demo_people', 1);
  });
}
setTimeout(cashAuto, 5000).unref?.();
setInterval(cashAuto, 60000).unref?.();
A('DELETE', '/api/admin/visits/:id', 'payments_edit', ({ params, admin }) => {
  const vv = q1('SELECT * FROM visits WHERE id = ?', +params.id);
  if (!vv) fail(404, 'not_found');
  vv.nm = vv.client_id ? clientName(q1('SELECT * FROM clients WHERE id = ?', vv.client_id) || {}) : vv.guest_name;
  run('DELETE FROM visits WHERE id = ?', vv.id);
  audit(admin.id, 'visit.delete', `${vv.nm || ''} ${vv.checkin_at.slice(0, 16)}`);
  broadcast('visit', { id: vv.id, type: 'delete' });
  return { ok: true };
});
A('GET', '/api/admin/dashboard', null, ({ admin }) => {
  const td = today();
  const mo = moneyOf(td, td), pay = mo.gym.got, bar = mo.bar.got;
  const md = td.slice(5);
  return {
    in_gym: q1("SELECT COUNT(*) n FROM visits v JOIN clients c ON c.id = v.client_id WHERE v.status = 'in' AND v.checkout_at IS NULL AND c.staff = 0").n + q1("SELECT COUNT(*) n FROM visits WHERE status = 'in' AND checkout_at IS NULL AND client_id IS NULL").n,
    visits_today: q1("SELECT COUNT(*) n FROM visits v LEFT JOIN clients c ON c.id = v.client_id WHERE v.status = 'in' AND v.checkin_at >= ? AND COALESCE(c.staff, 0) = 0", td).n,
    staff_at_work: q1("SELECT COUNT(*) n FROM visits v JOIN clients c ON c.id = v.client_id WHERE v.status = 'in' AND v.checkout_at IS NULL AND c.staff = 1").n,
    ...(can(admin, 'stats') ? { revenue_today: pay + bar, revenue_fees: pay, revenue_bar: bar } : {}),
    expiring: q1('SELECT COUNT(*) n FROM clients WHERE end_date >= ? AND end_date <= ?', td, addDays(td, 6)).n,
    expired_recent: q1('SELECT COUNT(*) n FROM clients WHERE end_date < ? AND end_date >= ?', td, addDays(td, -30)).n,
    active: q1('SELECT COUNT(*) n FROM clients WHERE end_date >= ?', td).n,
    total_clients: q1('SELECT COUNT(*) n FROM clients').n,
    birthdays_today: qa("SELECT id, first_name, last_name, birthday FROM clients WHERE substr(birthday, 6) = ?", md),
    birthdays_tomorrow: q1('SELECT COUNT(*) n FROM clients WHERE substr(birthday, 6) = ?', addDays(td, 1).slice(5)).n,
    low_stock: q1('SELECT COUNT(*) n FROM products WHERE active = 1 AND stock <= min_stock').n,
    today_hours: hoursFor(td),
  };
});

A('GET', '/api/admin/visits/live', 'checkin', () => {
  const td = today(), dm = debtMap();
  const now = nowLocal();
  const map = (v) => ({ ...v, keys: keysOf(v), name: v.client_id ? clientName(v) : v.guest_name, minutes: minutesBetween(v.checkin_at, v.checkout_at || now), seconds: secondsBetween(v.checkin_at, v.checkout_at || now) });
  return {
    in_gym: qa(`SELECT v.*, c.first_name, c.last_name, c.has_photo, c.start_date, c.end_date, c.plan_id, c.card_no, c.gender, c.staff, c.staff_role, 0 debt FROM visits v LEFT JOIN clients c ON c.id = v.client_id
      WHERE v.status = 'in' AND v.checkout_at IS NULL ORDER BY v.checkin_at DESC`).map(v => ({ ...map(v), debt: dm.get(v.client_id) || 0, reason: nowReason(v, v.end_date, v.start_date), days_left: v.end_date ? daysBetween(td, v.end_date) + 1 : null })),
    events: qa(`SELECT v.*, c.first_name, c.last_name, c.has_photo FROM visits v LEFT JOIN clients c ON c.id = v.client_id
      WHERE v.checkin_at >= ? AND (substr(v.checkin_at, 1, 10) = ? OR substr(v.checkout_at, 1, 10) = ?) ORDER BY COALESCE(v.checkout_at, v.checkin_at) DESC LIMIT 60`, addDays(td, -1), td, td).map(map),
    visits_today: q1("SELECT COUNT(*) n FROM visits WHERE status = 'in' AND checkin_at >= ?", td).n,
    peak_hours: qa("SELECT CAST(substr(checkin_at, 12, 2) AS INTEGER) h, COUNT(*) n FROM visits WHERE status = 'in' AND checkin_at >= ? GROUP BY h", td),
  };
});
A('POST', '/api/admin/visits/toggle', 'checkin', ({ body, admin }) => {
  const c = q1('SELECT * FROM clients WHERE id = ?', +body.client_id);
  if (!c) fail(404, 'not_found');
  if (body.unpaid && !q1("SELECT 1 FROM visits WHERE client_id = ? AND status = 'in' AND checkout_at IS NULL", c.id)) {
    const m = membership(c);
    if (m.status === 'expired' || m.status === 'none' || m.status === 'future') {
      const now = nowLocal();
      const id = run("INSERT INTO visits(client_id, status, checkin_at, source, reason) VALUES(?, 'in', ?, 'admin', 'unpaid')", c.id, now).lastInsertRowid;
      broadcast('visit', { id, type: 'in', client_id: c.id, name: shortName(c), at: now, source: 'admin', keys: [] });
      audit(admin.id, 'visit.unpaid', `${clientName(c)} #${c.id}`);
      return { result: 'in', unpaid: true, visit: q1('SELECT * FROM visits WHERE id = ?', id), days_left: m.days_left, keys: [] };
    }
  }
  return toggleVisit(c, 'admin', admin.id, Array.isArray(body.keys) ? body.keys : []);
});
A('POST', '/api/admin/lockers/broken', 'checkin', ({ body, admin }) => {
  const m = /^([MF])(\d{1,3})$/.exec(String(body.key || '').toUpperCase().trim());
  if (!m || +m[2] < 1 || +m[2] > LOCKERS()[m[1].toLowerCase()]) fail(400, 'locker_invalid');
  const key = m[1] + (+m[2]);
  const reason = body.reason === 'lost' ? 'lost' : 'lock';
  const note = String(body.note || '').trim().slice(0, 120);
  const list = brokenKeys().filter(b => b.key !== key);
  list.push({ key, reason, note, at: nowLocal(), by: admin.name || admin.username });
  setSetting(db, 'broken_keys', list);
  broadcast('lockers', { key, broken: true });
  audit(admin.id, 'locker.broken', `${key} · ${reason === 'lost' ? 'izgubljen ključ' : 'pokvarena brava'}${note ? ' · ' + note : ''}`);
  return { ok: true, key };
});
A('DELETE', '/api/admin/lockers/broken/:key', 'checkin', ({ params, admin }) => {
  const key = String(params.key || '').toUpperCase();
  const list = brokenKeys();
  if (!list.some(b => b.key === key)) fail(404, 'not_found');
  setSetting(db, 'broken_keys', list.filter(b => b.key !== key));
  broadcast('lockers', { key, broken: false });
  audit(admin.id, 'locker.fixed', key);
  return { ok: true };
});
A('GET', '/api/admin/lockers', 'checkin', () => {
  const td = today();
  return {
    max: LOCKERS(),
    broken: brokenKeys(),
    used: qa(`SELECT v.id, v.keys, v.checkin_at, v.client_id, v.guest_name, c.first_name, c.last_name FROM visits v LEFT JOIN clients c ON c.id = v.client_id
      WHERE v.status = 'in' AND v.checkout_at IS NULL AND v.keys IS NOT NULL`).flatMap(v => keysOf(v).map(k => ({ id: v.id, cid: v.client_id, key: k, since: v.checkin_at, name: v.client_id ? clientName(v) : v.guest_name, minutes: minutesBetween(v.checkin_at, nowLocal()) }))),
    missing: qa(`SELECT v.id, v.keys, v.checkin_at, v.checkout_at, v.client_id, c.first_name, c.last_name, c.phone FROM visits v LEFT JOIN clients c ON c.id = v.client_id
      WHERE v.auto_closed = 1 AND v.key_ok = 0 AND v.keys IS NOT NULL AND v.checkin_at >= ? ORDER BY v.checkin_at DESC`, addDays(td, -30)).map(v => ({ id: v.id, keys: keysOf(v), day: v.checkin_at.slice(0, 10), since: v.checkin_at, name: v.client_id ? clientName(v) : '—', phone: v.phone })),
  };
});
A('POST', '/api/admin/visits/:id/locker', 'checkin', ({ params, body, admin }) => {
  const v = q1('SELECT * FROM visits WHERE id = ?', +params.id);
  if (!v) fail(404, 'not_found');
  if (body.key_ok) { run('UPDATE visits SET key_ok = 1 WHERE id = ?', v.id); audit(admin.id, 'locker.back', keysOf(v).join(', ')); return { ok: true }; }
  if (v.checkout_at) fail(400, 'not_open');
  const ks = normKeys(Array.isArray(body.keys) ? body.keys : [], v.id);
  run('UPDATE visits SET keys = ? WHERE id = ?', ks.length ? JSON.stringify(ks) : null, v.id);
  broadcast('visit', { id: v.id, type: 'locker', keys: ks });
  audit(admin.id, 'locker.set', ks.join(', ') || '—');
  return { ok: true };
});
A('POST', '/api/admin/visits/:id/checkout', 'checkin', ({ params, admin }) => {
  const v = q1('SELECT * FROM visits WHERE id = ?', +params.id);
  if (!v || v.checkout_at) fail(400, 'not_open');
  run('UPDATE visits SET checkout_at = ?, key_ok = 1 WHERE id = ?', nowLocal(), v.id);
  broadcast('visit', { id: v.id, type: 'out', client_id: v.client_id, at: nowLocal(), source: 'admin' });
  audit(admin.id, 'visit.checkout', v.client_id ? clientName(q1('SELECT * FROM clients WHERE id = ?', v.client_id)) : v.guest_name);
  return { ok: true };
});
A('POST', '/api/admin/guest', 'payments', ({ body, admin }) => {
  needShift();
  const p = q1("SELECT * FROM plans WHERE kind = 'single' AND active = 1 ORDER BY sort LIMIT 1");
  const name = String(body.name || '').trim().slice(0, 80) || 'Gost';
  const now = nowLocal();
  const ks = body.keys ? normKeys(body.keys, 0) : [];
  const id = tx(() => {
    run("INSERT INTO payments(client_id, plan_id, kind, amount, method, start_date, end_date, created_at, admin_id, note) VALUES(NULL, ?, 'single', ?, ?, ?, ?, ?, ?, ?)",
      p.id, p.price, body.method === 'card' ? 'card' : 'cash', today(), today(), now, admin.id, name);
    return run("INSERT INTO visits(guest_name, status, checkin_at, source, keys) VALUES(?, 'in', ?, 'admin', ?)", name, now, ks.length ? JSON.stringify(ks) : null).lastInsertRowid;
  });
  broadcast('visit', { id, type: 'in', name, at: now, source: 'admin', guest: true });
  audit(admin.id, 'guest', `${name} · ${fmtDin(p.price)}${ks.length ? ' · ' + ks.join(', ') : ''}`);
  return { ok: true, id };
});
A('GET', '/api/admin/clients/next-id', 'clients', ({ query }) => {
  const id = Math.round(+query.id || 0);
  return { next: nextClientId(), taken: id > 0 ? !!q1('SELECT 1 FROM clients WHERE id = ?', id) : false };
});
A('GET', '/api/admin/clients/find', null, ({ query, admin }) => {
  if (!can(admin, 'checkin') && !can(admin, 'payments')) fail(403, 'forbidden');
  const id = +query.id || 0, no = String(query.no || '').replace(/\D/g, ''), fn = fold(query.fn), ln = fold(query.ln), ph = normPhone(query.ph || '');
  if (!id && !no && fn.length < 2 && ln.length < 2 && ph.length < 3) return { clients: [] };
  const coll = new Intl.Collator('sr-Latn', { sensitivity: 'base' });
  const rows = id ? qa('SELECT * FROM clients WHERE id = ?', id) : qa('SELECT * FROM clients').filter(c => (!no || String(c.id).startsWith(no)) && (!fn || fhas(c.first_name, fn)) && (!ln || fhas(c.last_name, ln)) && (ph.length < 3 || normPhone(c.phone).includes(ph)))
    .sort((a, b) => (String(b.id) === no) - (String(a.id) === no) || coll.compare(clientName(a), clientName(b))).slice(0, 8);
  const td = today(), pay = can(admin, 'payments') || can(admin, 'stats');
  return {
    clients: rows.map(c => {
      const open = q1("SELECT * FROM visits WHERE client_id = ? AND status = 'in' AND checkout_at IS NULL ORDER BY id DESC LIMIT 1", c.id);
      return { ...clientDto(c), keys: keysOf(open), visits_today: qa("SELECT id, status, checkin_at, checkout_at, reason FROM visits WHERE client_id = ? AND substr(checkin_at, 1, 10) = ? ORDER BY id", c.id, td),
        last_payment: pay ? q1('SELECT amount, method, created_at, start_date, end_date, plan_id, kind FROM payments WHERE client_id = ? ORDER BY created_at DESC LIMIT 1', c.id) || null : null };
    }),
  };
});
const WD_SR = ['nedelja', 'ponedeljak', 'utorak', 'sreda', 'četvrtak', 'petak', 'subota'];
const dmyS = (d) => `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}`;
const nf = (n) => String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
function reportData(day) {
  const pays = qa(`SELECT p.*, c.first_name, c.last_name, pl.name_sr plan FROM payments p LEFT JOIN clients c ON c.id = p.client_id LEFT JOIN plans pl ON pl.id = p.plan_id WHERE substr(p.created_at, 1, 10) = ? ORDER BY p.created_at`, day);
  const items = qa(`SELECT p.id, p.name, p.stock, s.method, SUM(i.qty) q, SUM(i.qty * i.price) s FROM sale_items i JOIN sales s ON s.id = i.sale_id JOIN products p ON p.id = i.product_id WHERE substr(s.created_at, 1, 10) = ? GROUP BY p.id, s.method = 'free'`, day);
  const prods = {};
  for (const r of items) { const x = prods[r.id] ||= { name: r.name, stock: r.stock, q: 0, s: 0, free: 0 }; if (r.method === 'free') x.free += r.q; else { x.q += r.q; x.s += r.s; } }
  const sales = q1(`SELECT COUNT(*) n, COALESCE(SUM(CASE WHEN method = 'card' AND paid_part = 0 THEN total END), 0) card, COALESCE(SUM(CASE WHEN method = 'cash' AND paid_part = 0 THEN total END), 0) cash, COALESCE(SUM(CASE WHEN method = 'debt' THEN total - paid_part END), 0) debt, COALESCE(SUM(total), 0) t FROM sales WHERE substr(created_at, 1, 10) = ? AND method != 'free'`, day);
  for (const x of qa('SELECT sp.method, SUM(sp.amount) t FROM sale_pays sp JOIN sales s ON s.id = sp.sale_id WHERE substr(s.created_at, 1, 10) = ? GROUP BY sp.method', day)) sales[x.method === 'card' ? 'card' : 'cash'] += x.t;
  const low = qa('SELECT name, stock, min_stock FROM products WHERE active = 1 AND stock <= min_stock ORDER BY stock');
  const visits = qa(`SELECT v.*, c.first_name, c.last_name, c.end_date c_end FROM visits v LEFT JOIN clients c ON c.id = v.client_id WHERE substr(v.checkin_at, 1, 10) = ?`, day);
  const inn = visits.filter(v => v.status === 'in');
  const keyMiss = inn.filter(v => v.keys && v.keys !== '[]' && (v.checkout_at == null || (v.auto_closed && !v.key_ok)));
  const hours = {}; for (const v of inn) { const h = v.checkin_at.slice(11, 13); hours[h] = (hours[h] || 0) + 1; }
  const peak = Object.entries(hours).sort((a, b) => b[1] - a[1])[0];
  const durs = inn.filter(v => v.checkout_at && !v.auto_closed).map(v => minutesBetween(v.checkin_at, v.checkout_at)).filter(m => m > 0 && m < 600);
  const fees = pays.reduce((a, p) => a + p.amount, 0);
  const owe = debtors();
  const back = debtPays(null, day);
  return {
    debtors: owe, debtTotal: owe.reduce((a, c) => a + c.total, 0), back,
    day, hours: hoursFor(day), pays, fees, feesCash: pays.filter(p => p.method !== 'card').reduce((a, p) => a + p.amount, 0), feesCard: pays.filter(p => p.method === 'card').reduce((a, p) => a + p.amount, 0),
    prods: Object.values(prods).sort((a, b) => b.s - a.s), sales, low,
    visits: inn.length, members: new Set(inn.filter(v => v.client_id).map(v => v.client_id)).size, guests: inn.filter(v => !v.client_id).length, denied: visits.filter(v => v.status === 'denied').length,
    keysTaken: inn.filter(v => v.keys && v.keys !== '[]').length, keyMiss: keyMiss.map(v => ({ keys: keysOf(v), name: v.client_id ? clientName(v) : (v.guest_name || 'Gost'), at: v.checkin_at, open: v.checkout_at == null })),
    debts: qa("SELECT s.created_at, s.total, s.paid_part, s.method, s.paid_at, c.id cid, c.first_name, c.last_name, (SELECT group_concat(p.name || ' ×' || i.qty, ', ') FROM sale_items i JOIN products p ON p.id = i.product_id WHERE i.sale_id = s.id) items FROM sales s LEFT JOIN clients c ON c.id = s.client_id WHERE substr(s.created_at, 1, 10) = ? AND (s.method = 'debt' OR s.paid_at IS NOT NULL) ORDER BY s.created_at", day).map(x => ({ name: clientName(x), id: x.cid, at: x.created_at, total: x.total, part: x.paid_part, items: x.items || '', paid: x.method !== 'debt', paid_at: x.paid_at, method: x.method })),
    expired: inn.filter(v => ['expired', 'unpaid'].includes(nowReason(v, v.c_end, null, day))).map(v => ({ id: v.client_id, name: clientName(v), at: v.checkin_at, end: v.c_end, unpaid: v.reason === 'unpaid' })),
    broken: brokenKeys(), peak: peak ? { h: peak[0], n: peak[1] } : null, avg: durs.length ? Math.round(durs.reduce((a, b) => a + b, 0) / durs.length) : 0,
  };
}
function reportPdf(day) {
  const d = reportData(day);
  const pdf = new Pdf();
  const L0 = 40, R0 = pdf.W - 40, CW = R0 - L0;
  const OR = '#ff6a1a', INK = '#111111', MUT = '#77777a', LINE = '#e6e6e0';
  const gym = getSetting(db, 'gym') || {};
  pdf.rect(0, 0, pdf.W, 92, '#111111');
  pdf.rect(0, 92, pdf.W, 4, OR);
  pdf.text(L0, 44, 'X-GYM', { size: 26, bold: true, color: '#ffffff' });
  pdf.text(L0 + textWidth('X-GYM', 26, true) + 10, 44, 'Dnevni izveštaj', { size: 15, color: '#d8ff3a', bold: true });
  pdf.text(L0, 68, `${WD_SR[weekday(day)]}, ${dmyS(day)}${d.hours ? ` · radno vreme ${d.hours[0]}–${d.hours[1]}` : ' · neradni dan'}`, { size: 10.5, color: '#cfcfcf' });
  pdf.text(R0, 44, nf(d.fees + d.sales.t) + ' din', { size: 20, bold: true, color: '#ffffff', align: 'right' });
  pdf.text(R0, 66, 'ukupan prihod dana', { size: 9.5, color: '#9a9a9a', align: 'right' });
  let y = 118;
  const kp = [['Članarine', nf(d.fees) + ' din', `${d.pays.length} uplata`], ['Mini-bar', nf(d.sales.t) + ' din', `${d.sales.n} računa`], ['Posetioci', String(d.members + d.guests), `${d.visits} ulazaka`], ['Ključevi', d.keyMiss.length ? `${d.keyMiss.length} nije vraćeno` : 'svi vraćeni', `${d.keysTaken} izdato`]];
  const kw = (CW - 3 * 10) / 4;
  kp.forEach(([a, b, c], i) => {
    const x = L0 + i * (kw + 10), warn = i === 3 && d.keyMiss.length;
    pdf.rect(x, y, kw, 62, warn ? '#fdecea' : i === 0 ? '#111111' : '#f4f4ef', 10);
    pdf.text(x + 12, y + 19, a, { size: 9, color: i === 0 ? '#bdbdbd' : MUT });
    pdf.text(x + 12, y + 39, b, { size: i === 3 && d.keyMiss.length ? 12 : 14, bold: true, color: warn ? '#b3261e' : i === 0 ? '#ffffff' : i === 3 ? '#1d7a46' : INK, maxW: kw - 20 });
    pdf.text(x + 12, y + 54, c, { size: 8.5, color: i === 0 ? '#d8ff3a' : MUT });
  });
  y += 88;
  const head = (t, sub) => { pdf.need(70); pdf.y = Math.max(pdf.y, 0); pdf.rect(L0, y, 4, 16, OR); pdf.text(L0 + 12, y + 13, t, { size: 13, bold: true }); if (sub) pdf.text(R0, y + 13, sub, { size: 9.5, color: MUT, align: 'right' }); y += 26; };
  const brk = (h) => { if (y + h > pdf.H - 50) { pdf.add(); y = 50; } };
  const table = (cols, rows, foot) => {
    const hdrRow = () => { pdf.rect(L0, y, CW, 20, '#f4f4ef', 4); cols.forEach(c => pdf.text(c.a === 'r' ? c.x : c.x + (c.x === L0 ? 8 : 0), y + 13.5, c.t, { size: 8.5, bold: true, color: MUT, align: c.a === 'r' ? 'right' : 'left' })); y += 24; };
    brk(44); hdrRow();
    for (const r of rows) {
      if (y + 18 > pdf.H - 50) { pdf.add(); y = 50; hdrRow(); }
      cols.forEach((c, i) => pdf.text(c.a === 'r' ? c.x : c.x + (c.x === L0 ? 8 : 0), y + 11, r[i] ?? '', { size: 9.5, color: r.color?.[i] || INK, bold: !!r.bold, align: c.a === 'r' ? 'right' : 'left', maxW: c.w || 0 }));
      y += 17; pdf.line(L0, y - 3, R0, y - 3, LINE);
    }
    if (foot) { brk(22); foot.forEach((v, i) => v != null && pdf.text(cols[i].a === 'r' ? cols[i].x : cols[i].x + 8, y + 12, v, { size: 10, bold: true, align: cols[i].a === 'r' ? 'right' : 'left' })); y += 22; }
    y += 10;
  };
  const empty = (t) => { brk(30); pdf.rect(L0, y, CW, 26, '#f7f7f3', 6); pdf.text(L0 + 12, y + 17, t, { size: 9.5, color: MUT }); y += 38; };

  brk(80); head('Članarine', `gotovina ${nf(d.feesCash)} · kartica ${nf(d.feesCard)} din`);
  if (d.pays.length) table([{ x: L0, t: 'Vreme' }, { x: L0 + 58, t: 'Član', w: 170 }, { x: L0 + 236, t: 'Članarina', w: 130 }, { x: L0 + 380, t: 'Plaćanje' }, { x: R0, t: 'Iznos', a: 'r' }],
    d.pays.map(p => [p.created_at.slice(11, 16), p.client_id ? clientName(p) : (p.note || 'Gost'), p.kind === 'part' ? `Dug: ${p.plan || 'članarina'}` : p.plan || (p.kind === 'single' ? 'Jednokratni' : '—'), p.method === 'card' ? 'kartica' : 'gotovina', nf(p.amount) + ' din']), ['Ukupno', null, null, null, nf(d.fees) + ' din']);
  else empty('Danas nije bilo uplata članarina.');

  brk(80); head('Mini-bar', `gotovina ${nf(d.sales.cash)} · kartica ${nf(d.sales.card)} din`);
  if (d.prods.length) table([{ x: L0, t: 'Artikal', w: 220 }, { x: L0 + 290, t: 'Prodato', a: 'r' }, { x: L0 + 360, t: 'Besplatno', a: 'r' }, { x: L0 + 430, t: 'Ostalo', a: 'r' }, { x: R0, t: 'Iznos', a: 'r' }],
    d.prods.map(p => Object.assign([p.name, String(p.q), p.free ? String(p.free) : '—', String(p.stock), nf(p.s) + ' din'], { color: [null, null, p.free ? '#6d28d9' : MUT, p.stock <= 5 ? '#b3261e' : null] })), ['Ukupno', String(d.prods.reduce((a, p) => a + p.q, 0)), String(d.prods.reduce((a, p) => a + p.free, 0) || '—'), null, nf(d.sales.t) + ' din']);
  else empty('Danas nije bilo prodaje na mini-baru.');
  if (d.low.length) { brk(30); pdf.rect(L0, y, CW, 24, '#fff4e5', 6); pdf.text(L0 + 12, y + 16, 'Treba dopuniti: ' + d.low.map(p => `${p.name} (${p.stock})`).join(', '), { size: 9, color: '#8a4b00', maxW: CW - 24 }); y += 36; }

  brk(80); head('Ključevi od ormarića', `izdato ${d.keysTaken}`);
  if (d.keyMiss.length) table([{ x: L0, t: 'Ključ' }, { x: L0 + 90, t: 'Član', w: 230 }, { x: L0 + 330, t: 'Ulaz' }, { x: R0, t: 'Status', a: 'r' }],
    d.keyMiss.map(k => Object.assign([k.keys.map(x => (x[0] === 'F' ? 'Ž' : 'M') + x.slice(1)).join(', '), k.name, k.at.slice(11, 16), k.open ? 'još u teretani' : 'nije vraćen'], { color: [OR, null, null, '#b3261e'] })));
  else { brk(30); pdf.rect(L0, y, CW, 26, '#e3f4e8', 6); pdf.text(L0 + 12, y + 17, 'Svi ključevi su vraćeni.', { size: 10, bold: true, color: '#1d7a46' }); y += 38; }
  if (d.broken.length) { brk(26); pdf.text(L0, y + 10, 'Ne rade (pokvarena brava / izgubljen ključ): ' + d.broken.map(b => (b.key[0] === 'F' ? 'Ž' : 'M') + b.key.slice(1)).join(', '), { size: 9, color: MUT, maxW: CW }); y += 24; }

  brk(80); head('Dužnici — ukupan neplaćen dug', `članova: ${d.debtors.length} · ${nf(d.debtTotal)} din`);
  if (d.debtors.length) table([{ x: L0, t: 'Član', w: 165 }, { x: L0 + 180, t: 'Telefon', w: 85 }, { x: L0 + 270, t: 'Uzeo', w: 120 }, { x: L0 + 400, t: 'Datum' }, { x: R0, t: 'Dug', a: 'r' }],
    d.debtors.flatMap(c => c.sales.map((x, i) => Object.assign([i ? '' : `${c.name} · br. ${c.id}`, i ? '' : c.phone || '', x.items || '—', dmyS(x.created_at.slice(0, 10)), nf(x.total) + ' din'], { color: [null, MUT, null, MUT, '#b3261e'] }))), ['Ukupno', null, null, null, nf(d.debtTotal) + ' din']);
  else { brk(30); pdf.rect(L0, y, CW, 26, '#e3f4e8', 6); pdf.text(L0 + 12, y + 17, 'Nema dužnika — svi su platili.', { size: 10, bold: true, color: '#1d7a46' }); y += 38; }

  if (d.back.length) {
    brk(80); head('Danas naplaćeni dugovi', `${nf(d.back.reduce((a, x) => a + x.amount, 0))} din`);
    table([{ x: L0, t: 'Član', w: 190 }, { x: L0 + 210, t: 'Za' }, { x: L0 + 300, t: 'Vreme' }, { x: R0 - 90, t: 'Plaćanje', a: 'r' }, { x: R0, t: 'Iznos', a: 'r' }],
      d.back.map(x => [x.name || '—', x.kind === 'fee' ? 'članarina' : 'mini-bar', x.at.slice(11, 16), x.method === 'card' ? 'kartica' : 'gotovina', nf(x.amount) + ' din']));
  }

  brk(80); head('Danas uzeto na dug', `${d.debts.filter(x => !x.paid).length} neplaćeno · ${nf(d.debts.filter(x => !x.paid).reduce((a, x) => a + x.total - x.part, 0))} din`);
  if (d.debts.length) table([{ x: L0, t: 'Član', w: 170 }, { x: L0 + 180, t: 'Uzeo', w: 170 }, { x: L0 + 360, t: 'Vreme' }, { x: R0 - 90, t: 'Iznos', a: 'r' }, { x: R0, t: 'Status', a: 'r' }],
    d.debts.map(x => Object.assign([x.name || '—', x.items, x.at.slice(11, 16), nf(x.total) + ' din', x.paid ? 'plaćeno ' + (x.method === 'card' ? 'karticom' : 'gotovinom') : x.part ? `ostalo ${nf(x.total - x.part)} din` : 'NIJE PLAĆENO'], { color: [null, MUT, null, null, x.paid ? '#1d7a46' : '#b3261e'] })));
  else { brk(30); pdf.rect(L0, y, CW, 26, '#e3f4e8', 6); pdf.text(L0 + 12, y + 17, 'Danas niko nije uzimao na dug.', { size: 10, bold: true, color: '#1d7a46' }); y += 38; }

  brk(80); head('Dolasci bez važeće članarine', `${d.expired.length} ${d.expired.length === 1 ? 'dolazak' : 'dolazaka'}`);
  if (d.expired.length) table([{ x: L0, t: 'Član', w: 230 }, { x: L0 + 250, t: 'Br.' }, { x: L0 + 310, t: 'Ulaz' }, { x: R0, t: 'Članarina', a: 'r' }],
    d.expired.map(e => Object.assign([e.name, String(e.id || ''), e.at.slice(11, 16), e.end ? 'istekla ' + dmyS(e.end) : 'nema članarine'], { color: [null, MUT, null, '#b3261e'] })));
  else { brk(30); pdf.rect(L0, y, CW, 26, '#e3f4e8', 6); pdf.text(L0 + 12, y + 17, 'Svi današnji posetioci su imali važeću članarinu.', { size: 10, bold: true, color: '#1d7a46' }); y += 38; }

  brk(110); head('Posećenost');
  const st = [['Ulazaka', d.visits], ['Članova', d.members], ['Gostiju', d.guests], ['Odbijeno', d.denied], ['Najviše ljudi', d.peak ? `${d.peak.h}:00 (${d.peak.n})` : '—'], ['Prosečno u teretani', d.avg ? `${Math.floor(d.avg / 60)} h ${d.avg % 60} min` : '—']];
  const sw = (CW - 2 * 10) / 3;
  st.forEach(([a, b], i) => { const x = L0 + (i % 3) * (sw + 10), yy = y + Math.floor(i / 3) * 46; pdf.rect(x, yy, sw, 38, '#f4f4ef', 8); pdf.text(x + 10, yy + 15, a, { size: 8.5, color: MUT }); pdf.text(x + 10, yy + 31, String(b), { size: 12, bold: true }); });
  y += 100;
  brk(20); pdf.text(L0, y, `${gym.name || 'X-GYM'} · izveštaj je napravljen automatski ${dmyS(today())} u ${nowLocal().slice(11, 16)}`, { size: 8, color: '#aaaaaa' });
  return { pdf: pdf.build(`X-GYM izveštaj ${dmyS(day)}`), data: d, name: `X-GYM_izvestaj_${day}.pdf` };
}
const MES_SR = ['januar', 'februar', 'mart', 'april', 'maj', 'jun', 'jul', 'avgust', 'septembar', 'oktobar', 'novembar', 'decembar'];
const mesSr = (mo) => `${MES_SR[+mo.slice(5, 7) - 1]} ${mo.slice(0, 4)}.`;
function debtsPdf(mo) {
  const list = debtors(), total = list.reduce((a, x) => a + x.total, 0), pdf = new Pdf();
  const L0 = 40, R0 = pdf.W - 40, CW = R0 - L0, MUT = '#77777a';
  pdf.rect(0, 0, pdf.W, 92, '#111111');
  pdf.rect(0, 92, pdf.W, 4, '#ff6a1a');
  pdf.text(L0, 44, 'X-GYM', { size: 26, bold: true, color: '#ffffff' });
  pdf.text(L0 + textWidth('X-GYM', 26, true) + 10, 44, 'Dužnici', { size: 15, color: '#d8ff3a', bold: true });
  pdf.text(L0, 68, `${mesSr(mo)} · stanje ${dmyS(today())} u ${nowLocal().slice(11, 16)}`, { size: 10.5, color: '#cfcfcf' });
  pdf.text(R0, 44, nf(total) + ' din', { size: 20, bold: true, color: '#ffffff', align: 'right' });
  pdf.text(R0, 66, `ukupan dug · članova: ${list.length}`, { size: 9.5, color: '#9a9a9a', align: 'right' });
  let y = 118;
  const X = { at: L0 + 8, name: L0 + 120, qty: R0 - 190, price: R0 - 95, sum: R0 - 8 };
  const brk = (h) => { if (y + h > pdf.H - 50) { pdf.add(); y = 50; } };
  if (!list.length) { pdf.rect(L0, y, CW, 28, '#e3f4e8', 6); pdf.text(L0 + 12, y + 18, 'Nema dužnika — svi su platili.', { size: 11, bold: true, color: '#1d7a46' }); }
  for (const c of list) {
    brk(66);
    pdf.rect(L0, y, CW, 26, '#f4f4ef', 6);
    pdf.text(L0 + 8, y + 17, `${c.name} · br. ${c.id}`, { size: 11, bold: true, maxW: 270 });
    pdf.text(L0 + 290, y + 17, c.phone || '', { size: 9.5, color: MUT });
    pdf.text(R0 - 8, y + 17, nf(c.total) + ' din', { size: 11.5, bold: true, color: '#b3261e', align: 'right' });
    y += 40;
    [['at', 'Datum i vreme'], ['name', 'Artikal'], ['qty', 'Kol.'], ['price', 'Cena'], ['sum', 'Iznos']].forEach(([k, t]) => pdf.text(X[k], y, t, { size: 8.5, bold: true, color: MUT, align: ['at', 'name'].includes(k) ? 'left' : 'right' }));
    y += 6;
    for (const l of c.lines) {
      brk(20);
      pdf.text(X.at, y + 11, l.at ? `${dmyS(l.at.slice(0, 10))} ${l.at.slice(11, 16)}` : '', { size: 9.5 });
      pdf.text(X.name, y + 11, l.name, { size: 9.5, maxW: 200 });
      pdf.text(X.qty, y + 11, String(l.qty), { size: 9.5, align: 'right' });
      pdf.text(X.price, y + 11, l.price === '' ? '' : nf(l.price), { size: 9.5, align: 'right' });
      pdf.text(X.sum, y + 11, l.sum < 0 ? '-' + nf(-l.sum) : nf(l.sum), { size: 9.5, bold: true, align: 'right' });
      y += 17; pdf.line(L0, y - 2, R0, y - 2, '#e6e6e0');
    }
    y += 16;
  }
  return { pdf: pdf.build(`X-GYM dužnici ${mo}`), name: `X-GYM_duznici_${mo}.pdf`, list, total };
}
async function sendDebts(mo, to) {
  const r = debtsPdf(mo);
  const text = r.list.length ? `X-GYM · dužnici za ${mesSr(mo)}\n\nUkupan dug: ${nf(r.total)} din\nČlanova: ${r.list.length}\n\n${r.list.map(c => `${c.name} (br. ${c.id}) — ${nf(c.total)} din`).join('\n')}\n\nDetaljan spisak je u PDF prilogu.` : `X-GYM · dužnici za ${mesSr(mo)}\n\nNema dužnika — svi su platili.`;
  await sendMail({ to, subject: `X-GYM dužnici — ${mesSr(mo)}`, text, attachments: [{ name: r.name, type: 'application/pdf', data: r.pdf }] });
}
let debtBusy = false;
async function debtsTick() {
  if (debtBusy) return;
  const c = repCfg();
  if (!c.confirmed || !c.email || !smtpConf()) return;
  const td = today(), now = nowLocal(), lastDay = addDays(td, 1).slice(8) === '01', close = hoursFor(td)?.[1] || '20:00';
  const mins = (x) => +x.slice(0, 2) * 60 + +x.slice(3, 5);
  const mo = lastDay && mins(now.slice(11, 16)) >= Math.min(mins(close) + 15, 1439) ? td.slice(0, 7) : +td.slice(8) <= 3 ? addMonths(td.slice(0, 7) + '-01', -1).slice(0, 7) : null;
  if (!mo || c.debt_last === mo || (c.debt_try && c.debt_try > nowLocal(new Date(Date.now() - 30 * 60000)))) return;
  debtBusy = true;
  try { await sendDebts(mo, c.email); setSetting(db, 'report_mail', { ...repCfg(), debt_last: mo, debt_try: null }); }
  catch (e) { setSetting(db, 'report_mail', { ...repCfg(), debt_try: nowLocal(), last_err: String(e.message || e).slice(0, 200) }); }
  finally { debtBusy = false; }
}
setInterval(() => { debtsTick().catch(() => {}); }, 60000).unref?.();
A('GET', '/api/admin/debts/pdf', 'bar_sell', () => { const r = debtsPdf(today().slice(0, 7)); return { __download: { name: r.name, type: 'application/pdf', body: r.pdf } }; });
const repCfg = () => { const r = getSetting(db, 'report_mail'); return r && typeof r === 'object' ? r : { email: '', confirmed: false }; };
const validMail = (e) => /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,}$/i.test(e);
async function sendReport(day, to) {
  const { pdf, data, name } = reportPdf(day);
  const text = `X-GYM · dnevni izveštaj za ${dmyS(day)}\n\nČlanarine: ${nf(data.fees)} din (${data.pays.length} uplata)\nMini-bar: ${nf(data.sales.t)} din (${data.sales.n} računa)\nUkupno: ${nf(data.fees + data.sales.t)} din\nPosetioci: ${data.members + data.guests} (${data.visits} ulazaka)\nKljučevi: ${data.keyMiss.length ? data.keyMiss.length + ' nije vraćeno' : 'svi vraćeni'}\nDužnici: ${data.debtors.length ? `${data.debtors.length} · ukupno ${nf(data.debtTotal)} din\n${data.debtors.map(c => `  – ${c.name} (br. ${c.id}): ${nf(c.total)} din`).join('\n')}` : 'nema'}\n\nDetaljan izveštaj je u PDF prilogu.`;
  await sendMail({ to, subject: `X-GYM izveštaj ${dmyS(day)}`, text, attachments: [{ name, type: 'application/pdf', data: pdf }] });
}
let repBusy = false;
async function reportTick() {
  if (repBusy) return;
  const c = repCfg();
  if (!c.confirmed || !c.email || !smtpConf()) return;
  const td = today(), h = hoursFor(td);
  if (!h || c.last === td) return;
  const [hh, mm] = h[1].split(':').map(Number), t = hh * 60 + mm + 15;
  const due = t >= 24 * 60 ? `${td} 23:59` : `${td} ${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
  if (nowLocal().slice(0, 16) < due) return;
  repBusy = true;
  try { await sendReport(td, c.email); setSetting(db, 'report_mail', { ...repCfg(), last: td, last_at: nowLocal(), last_err: null }); }
  catch (e) { setSetting(db, 'report_mail', { ...repCfg(), last_err: String(e.message || e).slice(0, 200), last_try: nowLocal() }); }
  finally { repBusy = false; }
}
setInterval(() => { reportTick().catch(() => {}); }, 60000).unref?.();
const repOut = () => { const c = repCfg(); return { email: c.email || '', confirmed: !!c.confirmed, pending: !!c.code && !c.confirmed, smtp: !!smtpConf(), last: c.last || null, last_at: c.last_at || null, last_err: c.last_err || null }; };
A('GET', '/api/admin/report-mail', 'settings', () => repOut());
A('PUT', '/api/admin/report-mail', 'settings', async ({ body, admin }) => {
  const email = String(body.email || '').trim().toLowerCase();
  if (!email) { setSetting(db, 'report_mail', { email: '', confirmed: false }); audit(admin.id, 'report.mail', '—'); return repOut(); }
  if (!validMail(email)) fail(400, 'bad_email');
  const c = repCfg();
  if (c.email === email && c.confirmed) return repOut();
  const code = String(crypto.randomInt(100000, 1000000));
  setSetting(db, 'report_mail', { email, confirmed: false, code: sha(code), code_at: nowLocal(), tries: 0 });
  audit(admin.id, 'report.mail', email);
  if (!smtpConf()) return { ...repOut(), sent: false };
  try { await sendMail({ to: email, subject: `X-GYM: kod za potvrdu ${code}`, text: `Zdravo!\n\nOva adresa je upisana u programu X-GYM za dnevni izveštaj posle zatvaranja teretane.\n\nKod za potvrdu: ${code}\n\nUpišite ovaj kod u Podešavanjima programa i pritisnite „Potvrdi“.\nAko niste vi tražili ovo, samo zanemarite poruku.` }); }
  catch (e) { fail(502, 'mail_failed', String(e.message || e).slice(0, 160)); }
  return { ...repOut(), sent: true };
});
A('POST', '/api/admin/report-mail/confirm', 'settings', ({ body, admin }) => {
  const c = repCfg();
  if (!c.code || !c.email) fail(400, 'no_code');
  if ((c.tries || 0) >= 5) fail(429, 'too_many');
  if (sha(String(body.code || '').trim()) !== c.code) { setSetting(db, 'report_mail', { ...c, tries: (c.tries || 0) + 1 }); fail(400, 'bad_code'); }
  setSetting(db, 'report_mail', { email: c.email, confirmed: true, confirmed_at: nowLocal(), debt_last: +today().slice(8) <= 3 ? addMonths(today().slice(0, 7) + '-01', -1).slice(0, 7) : null });
  audit(admin.id, 'report.confirm', c.email);
  return repOut();
});
A('GET', '/api/admin/report-mail/pdf', 'settings', ({ query }) => {
  const day = /^\d{4}-\d{2}-\d{2}$/.test(query.date || '') ? query.date : today();
  const r = reportPdf(day);
  return { __download: { name: r.name, type: 'application/pdf', body: r.pdf } };
});
A('POST', '/api/admin/report-mail/test', 'settings', async ({ admin }) => {
  const c = repCfg();
  if (!c.confirmed) fail(400, 'not_confirmed');
  try { await sendReport(today(), c.email); } catch (e) { fail(502, 'mail_failed', String(e.message || e).slice(0, 160)); }
  audit(admin.id, 'report.test', c.email);
  return { ok: true };
});
const STATS_KEYS = ['k_rev', 'k_act', 'k_new', 'k_avg', 'rev', 'cat', 'att', 'export', 'bdays', 'exp', 'top'];
const statsLayout = () => { const h = getSetting(db, 'stats_layout'); return { hidden: Array.isArray(h?.hidden) ? h.hidden.filter(k => STATS_KEYS.includes(k)) : [] }; };
A('GET', '/api/admin/stats-layout', null, () => statsLayout());
A('PUT', '/api/admin/stats-layout', 'settings', ({ body }) => {
  const next = { hidden: [...new Set((Array.isArray(body.hidden) ? body.hidden : []).filter(k => STATS_KEYS.includes(k)))] };
  setSetting(db, 'stats_layout', next);
  broadcast('stats_layout', next);
  return next;
});
const HB_MONEY = ['m_sold', 'm_got', 'm_unpaid', 'm_owe'];
const HB_KEYS = ['actions', ...HB_MONEY, 'owes', 'bdays', 'cash', 's_in', 's_vis', 's_rev', 's_exp'];
const CPOS = ['top', 'left', 'right', 'low'];
const ownSet = (key, admin) => getSetting(db, `${key}_${admin.id}`) || getSetting(db, key);
const homeBlocks = (admin) => { const h = ownSet('home_blocks', admin); return { hidden: Array.isArray(h?.hidden) ? h.hidden.flatMap(k => k === 'money' ? HB_MONEY : [k]).filter(k => HB_KEYS.includes(k)) : ['s_in', 's_vis', 's_rev', 's_exp'], cash_pos: CPOS.includes(h?.cash_pos) ? h.cash_pos : 'top' }; };
A('GET', '/api/admin/home-blocks', null, ({ admin }) => homeBlocks(admin));
A('PUT', '/api/admin/home-blocks', null, ({ body, admin }) => {
  const cur = homeBlocks(admin);
  const next = { hidden: body.hidden !== undefined ? [...new Set((Array.isArray(body.hidden) ? body.hidden : []).flatMap(k => k === 'money' ? HB_MONEY : [k]).filter(k => HB_KEYS.includes(k)))] : cur.hidden, cash_pos: CPOS.includes(body.cash_pos) ? body.cash_pos : cur.cash_pos };
  setSetting(db, `home_blocks_${admin.id}`, next);
  broadcast('home_blocks', { ...next, by: admin.id });
  return next;
});
const HOME_KEYS = ['a_arrive', 'a_guest', 'a_pay', 'visits', 'new', 'clients', 'exp', 'bday', 'bar', 'stats', 'door', 'admins', 'settings'];
const TSZ = ['s', 'sw', 'n', 'w', 'n3', 'w3', 't', 'b'];
const cleanSizes = (o) => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).filter(([k, x]) => HOME_KEYS.includes(k) && TSZ.includes(x)));
const homeLayout = (admin) => { const h = ownSet('home_layout', admin); return { order: Array.isArray(h?.order) ? h.order : [], hidden: Array.isArray(h?.hidden) ? h.hidden : [], sizes: cleanSizes(h?.sizes) }; };
A('GET', '/api/admin/home-layout', null, ({ admin }) => homeLayout(admin));
A('PUT', '/api/admin/home-layout', null, ({ body, admin }) => {
  const cur = homeLayout(admin), clean = (a) => [...new Set((Array.isArray(a) ? a : []).filter(k => HOME_KEYS.includes(k)))];
  const next = { order: body.order !== undefined ? clean(body.order) : cur.order, hidden: body.hidden !== undefined ? clean(body.hidden) : cur.hidden, sizes: body.sizes !== undefined ? cleanSizes(body.sizes) : cur.sizes };
  setSetting(db, `home_layout_${admin.id}`, next);
  broadcast('home', { ...next, by: admin.id });
  return next;
});
const curState = () => { const c = getSetting(db, 'currency') || {}, r = getSetting(db, 'eur_rate') || {}; return { cur: c.cur === 'EUR' ? 'EUR' : 'RSD', rate: r.rate || null, date: r.date || null, at: r.at || null }; };
async function refreshRate() {
  try {
    const res = await fetch('https://kurs.resenje.org/api/v1/currencies/eur/rates/today', { signal: AbortSignal.timeout(10000) });
    if (!res.ok) return false;
    const j = await res.json();
    const rate = +j.exchange_middle;
    if (!(rate > 50 && rate < 500)) return false;
    setSetting(db, 'eur_rate', { rate, date: String(j.date || today()).slice(0, 10), at: nowLocal() });
    broadcast('currency', curState());
    return true;
  } catch { return false; }
}
refreshRate();
setInterval(refreshRate, 3 * 3600 * 1000).unref?.();
A('GET', '/api/admin/currency', null, () => curState());
A('PUT', '/api/admin/currency', 'settings', ({ body, admin }) => {
  const cur = body.cur === 'EUR' ? 'EUR' : 'RSD';
  setSetting(db, 'currency', { cur });
  audit(admin.id, 'settings.currency', cur);
  broadcast('currency', curState());
  return curState();
});
A('POST', '/api/admin/currency/refresh', 'settings', async () => { const ok = await refreshRate(); return { ok, ...curState() }; });
A('GET', '/api/admin/door', 'checkin', ({ req }) => {
  const door = getSetting(db, 'door');
  const sec = door.rotate_sec || 30;
  const left = sec - Math.floor(Date.now() / 1000) % sec;
  return { mode: door.mode, rotate_sec: sec, expires_in: left, static_url: `${baseUrl(req)}/app/?d=${staticDoorKey()}`, rotating_url: `${baseUrl(req)}/app/?d=${rotatingDoorKey()}` };
});

const ST_ORDER = { staff: -1, active: 0, expiring: 1, future: 2, frozen: 3, expired: 4, none: 5 };
function listClients(query) {
  const td = today();
  const qs = String(query.q || '').trim().toLowerCase();
  const digits = normPhone(qs);
  let rows = qa('SELECT * FROM clients');
  const qn = qs.replace(/^[№#]\s*/, '');
  const cardOf = (c) => String(c.card_no || '').trim().toLowerCase();
  const rank = (c) => String(c.id) === qn ? 0 : cardOf(c) && cardOf(c) === qn ? 1 : /\d/.test(qn) && String(c.id).startsWith(qn) ? 2 : /\d/.test(qn) && cardOf(c).startsWith(qn) ? 3 : 4;
  if (qs) rows = rows.filter(c => nameMatch(c, qs) || String(c.id) === qn || (digits.length >= 3 && normPhone(c.phone).includes(digits)) || (cardOf(c) && (cardOf(c) === qn || (/\d/.test(qn) && qn.length >= 2 && cardOf(c).startsWith(qn)))));
  const ms = new Map(rows.map(c => [c.id, membership(c, td)]));
  const stOf = (c) => { const m = ms.get(c.id); return m.freeze?.active ? 'frozen' : m.status; };
  const f = query.filter || 'all';
  const bdD = /^\d{4}-\d{2}-\d{2}$/.test(query.date || '') && !Number.isNaN(Date.parse(query.date)) ? query.date : '', bdN = bdD ? 1 : Math.max(2, Math.min(7, Math.round(+query.days) || 2)), bdDays = Array.from({ length: bdN }, (_, i) => addDays(bdD || td, i).slice(5)), bdayIn = (c) => bdDays.indexOf(c.birthday.slice(5));
  const debts = debtMap();
  rows = rows.filter(c => {
    const m = ms.get(c.id).status;
    if (f === 'active') return m === 'active' || m === 'expiring';
    if (f === 'expiring') return m === 'expiring';
    if (f === 'expired') return m === 'expired' || m === 'none';
    if (f === 'staff') return !!c.staff;
    if (f === 'debt') return debts.has(c.id);
    if (f === 'birthday') return c.birthday && bdayIn(c) >= 0;
    return true;
  });
  if (query.status && ST_ORDER[query.status] !== undefined) rows = rows.filter(c => stOf(c) === query.status);
  if (query.plan === 'none') rows = rows.filter(c => !c.plan_id);
  else if (+query.plan) rows = rows.filter(c => c.plan_id === +query.plan);
  const lastVisit = Object.fromEntries(qa("SELECT client_id, MAX(checkin_at) t FROM visits WHERE status = 'in' GROUP BY client_id").map(r => [r.client_id, r.t]));
  const plans = Object.fromEntries(qa('SELECT id, name_sr, sort FROM plans').map(p => [p.id, p]));
  const coll = new Intl.Collator('sr-Latn', { sensitivity: 'base', numeric: true });
  const nm = (c) => clientName(c);
  const dir = query.dir === 'desc' ? -1 : 1;
  const key = {
    no: (a, b) => a.id - b.id,
    name: (a, b) => coll.compare(nm(a), nm(b)),
    phone: (a, b) => normPhone(a.phone).localeCompare(normPhone(b.phone)),
    end: (a, b) => (a.end_date || '').localeCompare(b.end_date || ''),
    last: (a, b) => (lastVisit[a.id] || '').localeCompare(lastVisit[b.id] || ''),
    plan: (a, b) => ((plans[a.plan_id]?.sort ?? 999) - (plans[b.plan_id]?.sort ?? 999)) || coll.compare(plans[a.plan_id]?.name_sr || '', plans[b.plan_id]?.name_sr || ''),
    status: (a, b) => ST_ORDER[stOf(a)] - ST_ORDER[stOf(b)],
  }[query.sort];
  const empty = { end: (c) => !c.end_date, last: (c) => !lastVisit[c.id], phone: (c) => !normPhone(c.phone) }[query.sort];
  rows.sort((a, b) => {
    if (f === 'birthday' && bdayIn(a) !== bdayIn(b)) return bdayIn(a) - bdayIn(b);
    if (qs && rank(a) !== rank(b)) return rank(a) - rank(b);
    if (empty) { const ea = empty(a), eb = empty(b); if (ea !== eb) return ea ? 1 : -1; }
    return (key ? dir * key(a, b) : 0) || coll.compare(nm(a), nm(b)) || a.id - b.id;
  });
  return { rows, lastVisit, ms, stOf };
}
A('GET', '/api/admin/clients', null, ({ query, admin }) => {
  if (!can(admin, 'clients') && !can(admin, 'checkin') && !can(admin, 'payments')) fail(403, 'forbidden');
  const { rows, lastVisit } = listClients(query), dm = debtMap();
  const total = rows.length;
  const limit = Math.max(1, Math.min(+query.limit || 200, 500));
  const offset = Math.max(0, Math.min(+query.offset || 0, Math.max(0, total - 1)));
  return { total, offset, limit, debt_total: [...dm.values()].reduce((a, x) => a + x, 0), clients: rows.slice(offset, offset + limit).map(c => ({ ...clientDto(c), debt: dm.get(c.id) || 0, last_visit: lastVisit[c.id] || null })) };
});
A('POST', '/api/admin/clients/check-dup', null, ({ body }) => {
  const p = normPhone(body.phone);
  const name = `${body.first_name || ''} ${body.last_name || ''}`.trim().toLowerCase();
  const rows = qa('SELECT * FROM clients').filter(c => (p.length >= 6 && normPhone(c.phone) === p) || (name.length > 3 && clientName(c).toLowerCase() === name));
  return { matches: rows.map(c => ({ id: c.id, name: clientName(c), phone: c.phone })) };
});
A('GET', '/api/admin/clients/:id', null, ({ params, admin }) => {
  const c = q1('SELECT * FROM clients WHERE id = ?', +params.id);
  if (!c) fail(404, 'not_found');
  const st = q1("SELECT COUNT(*) n, SUM((julianday(checkout_at) - julianday(checkin_at)) * 1440) mins FROM visits WHERE client_id = ? AND status = 'in' AND checkout_at IS NOT NULL", c.id);
  const month = q1("SELECT COUNT(*) n FROM visits WHERE client_id = ? AND status = 'in' AND substr(checkin_at, 1, 7) = ?", c.id, today().slice(0, 7)).n;
  return {
    client: clientDto(c), debt: debtOf(c.id),
    payments: can(admin, 'stats') ? qa('SELECT p.*, pl.name_sr, pl.name_ru, pl.name_en, (SELECT COALESCE(SUM(x.amount), 0) FROM payments x WHERE x.ref_id = p.id) parts, a.name admin_name FROM payments p LEFT JOIN plans pl ON pl.id = p.plan_id LEFT JOIN admins a ON a.id = p.admin_id WHERE client_id = ? ORDER BY p.created_at DESC', c.id).map((x, i, l) => ({ ...x, admin_name: (l.sh ||= shiftFinder()).worker(x.created_at) || x.admin_name })) : null,
    visits: qa("SELECT * FROM visits WHERE client_id = ? ORDER BY checkin_at DESC LIMIT 40", c.id),
    visit_days: qa("SELECT DISTINCT substr(checkin_at, 1, 10) d FROM visits WHERE client_id = ? AND status = 'in' AND checkin_at >= ?", c.id, addDays(today(), -125)).map(r => r.d),
    stats: { visits: st.n, avg_minutes: st.n ? Math.round(st.mins / st.n) : 0, month },
    device: q1('SELECT created_at, last_seen, user_agent FROM devices WHERE client_id = ? AND active = 1', c.id) || null,
    log: qa("SELECT au.*, a.name admin_name FROM audit au LEFT JOIN admins a ON a.id = au.admin_id WHERE details LIKE ? ORDER BY au.id DESC LIMIT 60", `%#${c.id}%`).filter(l => can(admin, 'stats') || !/^payment\./.test(l.action))
      .filter(l => new RegExp(`#${c.id}(\\D|$)`).test(l.details)).slice(0, 20),
  };
});
function savePhoto(id, dataUrl) {
  const m = /^data:image\/(jpeg|png|webp);base64,(.+)$/.exec(dataUrl || '');
  if (!m) return false;
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > 3e6) fail(413, 'photo_too_big');
  fs.writeFileSync(path.join(PHOTOS, id + '.jpg'), buf);
  run('UPDATE clients SET has_photo = 1 WHERE id = ?', id);
  return true;
}
function validateClient(b) {
  const first = String(b.first_name || '').trim();
  const phone = String(b.phone || '').trim();
  if (!first) fail(400, 'first_name_required');
  if (!phoneOk(phone)) fail(400, 'phone_invalid');
  const bday = b.birthday && /^\d{4}-\d{2}-\d{2}$/.test(b.birthday) ? b.birthday : null;
  return { first, last: String(b.last_name || '').trim() || null, phone, bday, address: String(b.address || '').trim() || null, note: String(b.note || '').trim() || null };
}
function clearUnpaid(cid) {
  const c = q1('SELECT * FROM clients WHERE id = ?', cid);
  if (c && ['active', 'expiring', 'staff'].includes(membership(c).status)) run("UPDATE visits SET reason = NULL WHERE client_id = ? AND status = 'in' AND checkout_at IS NULL AND reason IN ('unpaid', 'expired')", cid);
}
function applyPlan(clientId, planId, method, adminId, amountOverride, onDebt) {
  needShift();
  const p = q1("SELECT * FROM plans WHERE id = ? AND kind = 'membership'", +planId);
  if (!p) fail(400, 'plan_invalid');
  const c = q1('SELECT * FROM clients WHERE id = ?', clientId);
  const td = today();
  const start = c.end_date && c.end_date >= td ? c.end_date : td;
  const end = planEnd(start, p.days);
  const amount = Number.isFinite(+amountOverride) && amountOverride !== '' && amountOverride != null ? Math.max(0, Math.round(+amountOverride)) : p.price;
  const full = c.custom_price && p.days <= 31 ? c.custom_price : p.price, due = onDebt && amount < full ? full : null;
  const pid = run('INSERT INTO payments(client_id, plan_id, kind, amount, due, method, start_date, end_date, created_at, admin_id) VALUES(?,?,?,?,?,?,?,?,?,?)',
    clientId, p.id, 'membership', amount, due, method === 'card' ? 'card' : 'cash', start, end, nowLocal(), adminId).lastInsertRowid;
  run('UPDATE clients SET plan_id = ?, start_date = CASE WHEN end_date IS NULL OR end_date < ? THEN ? ELSE start_date END, end_date = ? WHERE id = ?', p.id, td, start, end, clientId);
  clearUnpaid(clientId);
  audit(adminId, 'payment.create', `${clientName(c)} #${clientId} · ${p.name_sr} · ${fmtDin(amount)}${due ? ` / ${fmtDin(due)} · dug ${fmtDin(due - amount)}` : ''} · ${start} → ${end}`);
  return { payment_id: pid, start, end, amount, debt: due ? due - amount : 0 };
}
A('POST', '/api/admin/clients', 'clients', ({ body, admin }) => {
  const v = validateClient(body);
  if (!v.last) fail(400, 'last_required');
  if (!['m', 'f'].includes(body.gender)) fail(400, 'gender_required');
  if (!v.bday || v.bday > today() || v.bday < '1900' || Number.isNaN(Date.parse(v.bday))) fail(400, 'bday_required');
  if (!body.consent_data) fail(400, 'consent_required');
  let own = null;
  if (body.id !== undefined && body.id !== null && body.id !== '') {
    if (!admin.is_owner) fail(403, 'forbidden');
    own = +body.id;
    if (!Number.isInteger(own) || own < 1 || own > 999999) fail(400, 'id_bad');
    if (q1('SELECT 1 FROM clients WHERE id = ?', own)) fail(400, 'id_taken');
  }
  const id = tx(() => {
    const id = run(`INSERT INTO clients(id, first_name, last_name, phone, birthday, address, note, gender, consent_data, consent_bday, lang, card_no, created_at, created_by)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, own || nextClientId(), v.first, v.last, v.phone, v.bday, v.address, v.note, ['m', 'f'].includes(body.gender) ? body.gender : null, 1, body.consent_bday === false ? 0 : 1,
      ['ru', 'sr', 'en'].includes(body.lang) ? body.lang : 'sr', body.card_no || null, nowLocal(), admin.id).lastInsertRowid;
    audit(admin.id, 'client.create', `${v.first}${v.last ? ' ' + v.last : ''} #${id}`);
    if (body.staff) {
      if (!can(admin, 'admins')) fail(403, 'forbidden');
      const role = String(body.staff_role || '').trim().slice(0, 40) || null;
      run('UPDATE clients SET staff = 1, staff_role = ? WHERE id = ?', role, id);
      audit(admin.id, 'client.staff', `${v.first}${v.last ? ' ' + v.last : ''} #${id}${role ? ' · ' + role : ''}`);
    } else if (body.plan_id) { if (!can(admin, 'payments')) fail(403, 'forbidden'); applyPlan(id, body.plan_id, body.method, admin.id, body.amount, body.on_debt === true); }
    return id;
  });
  if (body.photo) savePhoto(id, body.photo);
  return { id, client: clientDto(q1('SELECT * FROM clients WHERE id = ?', id)) };
});
A('PUT', '/api/admin/clients/:id', 'clients', ({ params, body, admin }) => {
  const c = q1('SELECT * FROM clients WHERE id = ?', +params.id);
  if (!c) fail(404, 'not_found');
  const v = validateClient({ ...c, ...body });
  run('UPDATE clients SET first_name = ?, last_name = ?, phone = ?, birthday = ?, address = ?, note = ?, consent_bday = ?, lang = ? WHERE id = ?',
    v.first, v.last, v.phone, v.bday, v.address, v.note, body.consent_bday === undefined ? c.consent_bday : (body.consent_bday ? 1 : 0), body.lang || c.lang, c.id);
  if (body.gender !== undefined) run('UPDATE clients SET gender = ? WHERE id = ?', ['m', 'f'].includes(body.gender) ? body.gender : null, c.id);
  if (['m', 'f'].includes(body.gender) && body.gender !== c.gender && c.plan_id) {
    const code = q1('SELECT code FROM plans WHERE id = ?', c.plan_id)?.code, to = (body.gender === 'f' ? { m: 'f', k: 'kf', g: 'gf' } : { f: 'm', kf: 'k', gf: 'g' })[code], np = to && q1('SELECT id FROM plans WHERE code = ? AND active = 1', to);
    if (np) run('UPDATE clients SET plan_id = ? WHERE id = ?', np.id, c.id);
  }
  if (body.custom_price !== undefined && can(admin, 'payments_edit')) {
    const cp = body.custom_price === null || body.custom_price === '' ? null : Math.round(+body.custom_price);
    if (cp !== null && !(cp > 0 && cp < 1e7)) fail(400, 'bad_price');
    if (cp !== (c.custom_price || null)) { run('UPDATE clients SET custom_price = ? WHERE id = ?', cp, c.id); audit(admin.id, 'client.price', `${clientName(c)} #${c.id} · ${cp === null ? 'standard' : fmtDin(cp)}`); }
  }
  if (body.photo) savePhoto(c.id, body.photo);
  audit(admin.id, 'client.update', `${v.first}${v.last ? ' ' + v.last : ''} #${c.id}`);
  return { client: clientDto(q1('SELECT * FROM clients WHERE id = ?', c.id)) };
});
A('POST', '/api/admin/clients/:id/staff', 'admins', ({ params, body, admin }) => {
  const c = q1('SELECT * FROM clients WHERE id = ?', +params.id);
  if (!c) fail(404, 'not_found');
  const on = !!body.staff, role = String(body.role || '').trim().slice(0, 40) || null;
  run('UPDATE clients SET staff = ?, staff_role = ? WHERE id = ?', on ? 1 : 0, on ? role : null, c.id);
  audit(admin.id, on ? 'client.staff' : 'client.unstaff', `${clientName(c)} #${c.id}${on && role ? ' · ' + role : ''}`);
  return { client: clientDto(q1('SELECT * FROM clients WHERE id = ?', c.id)) };
});
function staffReport(month) {
  const now = nowLocal();
  const staff = qa('SELECT * FROM clients WHERE staff = 1 ORDER BY first_name, last_name');
  return staff.map(c => {
    const vs = qa("SELECT checkin_at, checkout_at, auto_closed FROM visits WHERE client_id = ? AND status = 'in' AND substr(checkin_at, 1, 7) = ? ORDER BY checkin_at", c.id, month);
    const byDay = new Map();
    for (const v of vs) {
      const d = v.checkin_at.slice(0, 10);
      const mins = minutesBetween(v.checkin_at, v.checkout_at || now);
      const r = byDay.get(d) || { date: d, from: v.checkin_at, to: null, minutes: 0, open: false, auto: false };
      r.to = v.checkout_at || null; r.open = !v.checkout_at; r.auto = r.auto || !!v.auto_closed; r.minutes += mins;
      byDay.set(d, r);
    }
    const days = [...byDay.values()];
    const open = q1("SELECT checkin_at FROM visits WHERE client_id = ? AND status = 'in' AND checkout_at IS NULL ORDER BY id DESC LIMIT 1", c.id);
    return { id: c.id, name: clientName(c), first_name: c.first_name, last_name: c.last_name, has_photo: !!c.has_photo, role: c.staff_role || null, phone: c.phone,
      at_work: open ? open.checkin_at : null, days_count: days.length, minutes: days.reduce((s, d) => s + d.minutes, 0), days };
  });
}
A('GET', '/api/admin/staff', 'stats', ({ query }) => {
  const month = /^\d{4}-\d{2}$/.test(String(query.month || '')) ? query.month : today().slice(0, 7);
  return { month, staff: staffReport(month) };
});
const nextClientId = () => Math.max(q1('SELECT COALESCE(MAX(id), 0) m FROM clients').m, +(getSetting(db, 'client_hi') || 0)) + 1;
function deleteClient(c, admin) {
  const name = clientName(c);
  tx(() => {
    setSetting(db, 'client_hi', Math.max(+(getSetting(db, 'client_hi') || 0), c.id));
    run('INSERT OR IGNORE INTO revoked(hash, at) SELECT token_hash, ? FROM devices WHERE client_id = ?', nowLocal(), c.id);
    run('UPDATE visits SET guest_name = ?, client_id = NULL WHERE client_id = ?', name, c.id);
    run(`UPDATE payments SET note = COALESCE(NULLIF(note, ''), ?), client_id = NULL WHERE client_id = ?`, name, c.id);
    run('UPDATE sales SET client_id = NULL WHERE client_id = ?', c.id);
    for (const tb of ['freezes', 'devices', 'access_codes', 'push_subs']) run(`DELETE FROM ${tb} WHERE client_id = ?`, c.id);
    const re = new RegExp(`#${c.id}(?=\\D|$)`, 'g');
    for (const l of qa('SELECT id, details FROM audit WHERE details LIKE ?', `%#${c.id}%`)) if (re.test(l.details)) run('UPDATE audit SET details = ? WHERE id = ?', l.details.replace(re, ''), l.id);
    run('DELETE FROM clients WHERE id = ?', c.id);
    audit(admin.id, 'client.delete', name);
  });
  try { fs.rmSync(path.join(PHOTOS, c.id + '.jpg'), { force: true }); } catch {}
}
const inGymNow = (id) => !!q1("SELECT 1 FROM visits WHERE client_id = ? AND status = 'in' AND checkout_at IS NULL", id);
A('DELETE', '/api/admin/clients/:id', 'clients_delete', ({ params, admin }) => {
  const c = q1('SELECT * FROM clients WHERE id = ?', +params.id);
  if (!c) fail(404, 'not_found');
  if (inGymNow(c.id)) fail(409, 'client_in_gym');
  deleteClient(c, admin);
  return { ok: true };
});
A('POST', '/api/admin/clients-bulk/delete', 'clients_delete', ({ body, admin }) => {
  const ids = [...new Set((Array.isArray(body.ids) ? body.ids : []).map(Number).filter(n => n > 0))];
  if (!ids.length || ids.length > 500) fail(400, 'bad_ids');
  const deleted = [], skipped = [];
  for (const id of ids) {
    const c = q1('SELECT * FROM clients WHERE id = ?', id);
    if (!c) continue;
    if (inGymNow(id)) { skipped.push({ id, name: clientName(c) }); continue; }
    deleteClient(c, admin); deleted.push(id);
  }
  return { deleted, skipped };
});
A('GET', '/api/admin/clients/:id/photo', null, ({ params }) => ({ __file: path.join(PHOTOS, (+params.id) + '.jpg') }));
A('POST', '/api/admin/clients/:id/renew', 'payments', ({ params, body, admin }) => {
  if (!q1('SELECT id FROM clients WHERE id = ?', +params.id)) fail(404, 'not_found');
  const r = tx(() => applyPlan(+params.id, body.plan_id, body.method, admin.id, body.amount, body.on_debt === true));
  broadcast('client', { id: +params.id });
  return { ...r, client: clientDto(q1('SELECT * FROM clients WHERE id = ?', +params.id)) };
});
A('POST', '/api/admin/clients/:id/term', 'term', ({ params, body, admin }) => {
  if (!admin.is_owner) fail(403, 'term_owner');
  const c = q1('SELECT * FROM clients WHERE id = ?', +params.id);
  if (!c || !c.end_date) fail(400, 'no_membership');
  const reason = String(body.reason || '').trim();
  if (!reason) fail(400, 'reason_required');
  const end = body.end_date && /^\d{4}-\d{2}-\d{2}$/.test(body.end_date) ? body.end_date : addDays(c.end_date, +body.days || 0);
  const diff = daysBetween(c.end_date, end);
  run('UPDATE clients SET end_date = ? WHERE id = ?', end, c.id);
  clearUnpaid(c.id);
  broadcast('client', { id: c.id });
  audit(admin.id, 'client.term', `${clientName(c)} #${c.id} · ${diff >= 0 ? '+' : ''}${diff} · ${c.end_date} → ${end} · ${reason}`);
  return { client: clientDto(q1('SELECT * FROM clients WHERE id = ?', c.id)) };
});
A('POST', '/api/admin/clients/:id/freeze', 'term', ({ params, body, admin }) => {
  if (!admin.is_owner) fail(403, 'forbidden');
  const c = q1('SELECT * FROM clients WHERE id = ?', +params.id);
  if (!c) fail(404, 'not_found');
  addFreeze(c, String(body.from || ''), String(body.to || ''), body.reason, admin.id, false);
  return { client: clientDto(q1('SELECT * FROM clients WHERE id = ?', c.id)) };
});
A('POST', '/api/admin/clients/:id/unfreeze', 'term', ({ params, admin }) => {
  if (!admin.is_owner) fail(403, 'forbidden');
  const c = q1('SELECT * FROM clients WHERE id = ?', +params.id);
  if (!c) fail(404, 'not_found');
  endFreeze(c, admin.id);
  return { client: clientDto(q1('SELECT * FROM clients WHERE id = ?', c.id)) };
});
A('POST', '/api/admin/clients/:id/access', 'clients', ({ params, admin, req }) => {
  const c = q1('SELECT * FROM clients WHERE id = ?', +params.id);
  if (!c) fail(404, 'not_found');
  run('UPDATE access_codes SET expires_at = ? WHERE client_id = ? AND used_at IS NULL', nowLocal(), c.id);
  const code = shortCode(10);
  const exp = nowLocal(new Date(Date.now() + 10 * 60000));
  run('INSERT INTO access_codes(code, client_id, created_at, expires_at, admin_id) VALUES(?,?,?,?,?)', code, c.id, nowLocal(), exp, admin.id);
  audit(admin.id, 'client.access', `${clientName(c)} #${c.id}`);
  return { code, url: `${baseUrl(req)}/app/?a=${code}`, expires_at: exp, ttl_sec: 600 };
});
A('PUT', '/api/admin/payments/:id', null, ({ params, body, admin }) => {
  if (!can(admin, 'payments_fix') && !can(admin, 'payments_edit')) fail(403, 'forbidden');
  const p = q1('SELECT * FROM payments WHERE id = ?', +params.id);
  if (!p) fail(404, 'not_found');
  const amount = body.amount === undefined ? p.amount : Math.round(+body.amount);
  if (!(amount >= 0 && amount < 1e7)) fail(400, 'bad_amount');
  const parent = p.ref_id ? q1(FEE_SQL + ' AND p.id = ?', p.ref_id) : null;
  if (parent && amount > parent.due - parent.paid + p.amount) fail(400, 'debt_over');
  const due = body.due === undefined || p.kind !== 'membership' ? p.due : Math.round(+body.due);
  if (due !== null && !(due >= 0 && due < 1e7)) fail(400, 'bad_amount');
  const method = body.method === 'card' ? 'card' : body.method === 'cash' ? 'cash' : p.method;
  const isD = (x) => /^\d{4}-\d{2}-\d{2}$/.test(x || '') && !isNaN(Date.parse(x + 'T12:00:00Z'));
  const sd = body.start_date === undefined || !p.start_date ? p.start_date : body.start_date, ed = body.end_date === undefined || !p.end_date ? p.end_date : body.end_date;
  const datesCh = sd !== p.start_date || ed !== p.end_date;
  if (datesCh) {
    if (!admin.is_owner) fail(403, 'term_owner');
    if (!isD(sd) || !isD(ed) || ed < sd) fail(400, 'bad_dates');
  }
  if (amount === p.amount && method === p.method && due === p.due && !datesCh) return { ok: true };
  const c = p.client_id ? q1('SELECT * FROM clients WHERE id = ?', p.client_id) : null;
  tx(() => {
    run('UPDATE payments SET amount = ?, due = ?, method = ?, start_date = ?, end_date = ? WHERE id = ?', amount, due, method, sd, ed, p.id);
    if (datesCh && c && p.kind === 'membership' && c.end_date === p.end_date) run('UPDATE clients SET end_date = ?, start_date = CASE WHEN start_date = ? OR start_date IS NULL THEN ? ELSE start_date END WHERE id = ?', ed, p.start_date, sd, c.id);
    if (c) clearUnpaid(c.id);
  });
  const parts = [];
  if (amount !== p.amount || method !== p.method) parts.push(`${fmtDin(p.amount)}${p.method !== method ? ' ' + p.method : ''} → ${fmtDin(amount)}${p.method !== method ? ' ' + method : ''}`);
  if (due !== p.due) parts.push(`puna cena ${p.due === null ? '—' : fmtDin(p.due)} → ${fmtDin(due)}`);
  if (datesCh) parts.push(`${p.start_date} – ${p.end_date} → ${sd} – ${ed}`);
  audit(admin.id, 'payment.edit', `${c ? clientName(c) + ' #' + c.id : (p.note || 'gost')} · ${p.created_at.slice(0, 10)} · ${parts.join(' · ')}`);
  if (c) broadcast('client', { id: c.id });
  return { ok: true };
});
A('GET', '/api/admin/visits/feed', 'checkin', ({ query }) => {
  const td = today(), min = addDays(td, -92);
  let day = /^\d{4}-\d{2}-\d{2}$/.test(query.date || '') ? query.date : td;
  if (day < min) day = min;
  if (day > td) day = td;
  const now = nowLocal();
  const rows = qa('SELECT v.*, c.first_name, c.last_name, c.has_photo, c.staff, c.start_date c_start, c.end_date c_end FROM visits v LEFT JOIN clients c ON c.id = v.client_id WHERE substr(v.checkin_at, 1, 10) = ? ORDER BY v.checkin_at DESC, v.id DESC', day);
  return { day, min, today: td, rows: rows.map(v => ({ id: v.id, client_id: v.client_id, name: v.client_id ? clientName(v) : (v.guest_name || 'Gost'), has_photo: !!v.has_photo, staff: !!v.staff, status: v.status, reason: nowReason(v, v.c_end, null, day), source: v.source,
    checkin_at: v.checkin_at, checkout_at: v.checkout_at, auto_closed: !!v.auto_closed, key_ok: !!v.key_ok, keys: keysOf(v), minutes: v.status === 'denied' ? null : minutesBetween(v.checkin_at, v.checkout_at || now) })) };
});
const feeRows = (from, to, sh = shiftFinder()) => qa(`SELECT p.id, p.created_at at, p.kind, p.client_id, p.amount, p.due, p.method, p.start_date, p.end_date, p.note, p.plan_id, pl.name_ru, pl.name_sr, pl.name_en, a.name by_name, c.id cid, c.first_name, c.last_name, c.has_photo, c.created_at c_at,
  (SELECT COALESCE(SUM(x.amount), 0) FROM payments x WHERE x.ref_id = p.id) parts
  FROM payments p LEFT JOIN clients c ON c.id = p.client_id LEFT JOIN plans pl ON pl.id = p.plan_id LEFT JOIN admins a ON a.id = p.admin_id
  WHERE p.kind != 'single' AND substr(p.created_at, 1, 10) BETWEEN ? AND ? ORDER BY p.created_at DESC, p.id DESC`, from, to).map(p => ({
  id: p.id, at: p.at, client_id: p.cid || null, no: p.client_id, name: p.cid ? clientName(p) : p.note || '—', has_photo: !!p.has_photo, plan: { ru: p.name_ru, sr: p.name_sr, en: p.name_en },
  type: p.kind === 'part' ? 'part' : p.c_at && p.c_at.slice(0, 10) === p.at.slice(0, 10) ? 'new' : 'renew', amount: p.amount, method: p.method === 'card' ? 'card' : 'cash', start: p.start_date, end: p.end_date,
  left: p.due > p.amount ? Math.max(0, p.due - p.amount - p.parts) : 0, by: sh.worker(p.at) || p.by_name || '' }));
A('GET', '/api/admin/fees', null, ({ query }) => {
  const isD = (x) => /^\d{4}-\d{2}-\d{2}$/.test(x || ''), td = today();
  let from = isD(query.from) ? query.from : td, to = isD(query.to) ? query.to : td;
  if (from > to) [from, to] = [to, from];
  const rows = feeRows(from, to), sum = (l) => l.reduce((a, x) => a + x.amount, 0);
  const g = q1("SELECT COUNT(*) n, COALESCE(SUM(amount), 0) s FROM payments WHERE kind = 'single' AND substr(created_at, 1, 10) BETWEEN ? AND ?", from, to);
  return { from, to, today: td, rows, total: sum(rows), cash: sum(rows.filter(x => x.method === 'cash')), card: sum(rows.filter(x => x.method === 'card')), guests: { n: g.n, sum: g.s } };
});
A('GET', '/api/admin/fees/calendar', null, ({ query }) => {
  const month = /^\d{4}-\d{2}$/.test(query.month || '') ? query.month : today().slice(0, 7);
  const days = qa("SELECT substr(created_at, 1, 10) d, COUNT(*) n, SUM(amount) total FROM payments WHERE kind != 'single' AND substr(created_at, 1, 7) = ? GROUP BY d", month);
  return { month, days, total: days.reduce((a, x) => a + x.total, 0), n: days.reduce((a, x) => a + x.n, 0), first: q1("SELECT MIN(substr(created_at, 1, 4)) y FROM payments WHERE kind != 'single'").y };
});
A('DELETE', '/api/admin/payments/:id', 'payments_edit', ({ params, admin }) => {
  const p = q1('SELECT * FROM payments WHERE id = ?', +params.id);
  if (!p) fail(404, 'not_found');
  if (!admin.is_owner && p.client_id && p.kind === 'membership' && p.end_date && q1('SELECT end_date e FROM clients WHERE id = ?', p.client_id)?.e === p.end_date) fail(403, 'term_owner');
  tx(() => {
    run('DELETE FROM payments WHERE id = ? OR ref_id = ?', p.id, p.id);
    if (p.client_id && p.kind === 'membership') {
      const c = q1('SELECT * FROM clients WHERE id = ?', p.client_id);
      if (c.end_date === p.end_date) {
        const prev = q1("SELECT * FROM payments WHERE client_id = ? AND kind = 'membership' ORDER BY end_date DESC LIMIT 1", c.id);
        run('UPDATE clients SET end_date = ?, start_date = ?, plan_id = ? WHERE id = ?', prev ? prev.end_date : null, prev ? prev.start_date : null, prev ? prev.plan_id : null, c.id);
      }
      audit(admin.id, 'payment.delete', `${clientName(c)} #${c.id} · ${fmtDin(p.amount)} · ${p.created_at.slice(0, 10)}`);
    } else audit(admin.id, 'payment.delete', `${p.note || 'gost'} · ${fmtDin(p.amount)}`);
  });
  return { ok: true };
});

A('GET', '/api/admin/products', null, ({ admin }) => {
  if (!can(admin, 'bar_sell') && !can(admin, 'bar_manage')) fail(403, 'forbidden');
  const td = today(), fin = can(admin, 'stats');
  return {
    shift_open: shiftIsOpen(),
    products: qa('SELECT * FROM products WHERE active = 1 ORDER BY sort, name'),
    today: q1(`SELECT COUNT(*) n, COALESCE(SUM(amount), 0) s FROM (${BAR_GOT}) WHERE substr(at, 1, 10) = ?`, td),
    recent: (() => { const sh = shiftFinder(); return (fin
      ? qa("SELECT s.*, a.name admin_name, c.first_name, c.last_name, c.has_photo, (SELECT SUM(i.qty) FROM sale_items i WHERE i.sale_id = s.id) pcs, (SELECT group_concat(p.name || ' ×' || i.qty, ', ') FROM sale_items i JOIN products p ON p.id = i.product_id WHERE i.sale_id = s.id) items FROM sales s LEFT JOIN admins a ON a.id = s.admin_id LEFT JOIN clients c ON c.id = s.client_id ORDER BY s.created_at DESC, s.id DESC LIMIT 100")
      : qa("SELECT s.*, a.name admin_name, c.first_name, c.last_name, c.has_photo, (SELECT SUM(i.qty) FROM sale_items i WHERE i.sale_id = s.id) pcs, (SELECT group_concat(p.name || ' ×' || i.qty, ', ') FROM sale_items i JOIN products p ON p.id = i.product_id WHERE i.sale_id = s.id) items FROM sales s LEFT JOIN admins a ON a.id = s.admin_id LEFT JOIN clients c ON c.id = s.client_id WHERE substr(s.created_at, 1, 10) = ? ORDER BY s.created_at DESC, s.id DESC", td)).map(x => ({ ...x, sh: sh(x.created_at), admin_name: sh.worker(x.created_at) || x.admin_name, login: x.admin_name })); })(),
    ...(fin ? { month: q1(`SELECT COALESCE(SUM(amount), 0) revenue, COUNT(*) n FROM (${BAR_GOT}) WHERE substr(at, 1, 7) = ?`, td.slice(0, 7)) } : {}),
  };
});
A('GET', '/api/admin/bar/calendar', 'stats', ({ query }) => {
  const month = /^\d{4}-\d{2}$/.test(query.month || '') ? query.month : today().slice(0, 7);
  const days = qa(`SELECT substr(at, 1, 10) d, COUNT(*) n, SUM(amount) total FROM (${BAR_GOT}) WHERE substr(at, 1, 7) = ? GROUP BY d`, month);
  return { month, days, total: days.reduce((a, x) => a + x.total, 0), n: days.reduce((a, x) => a + x.n, 0) };
});
A('GET', '/api/admin/bar/day', 'stats', ({ query }) => {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(query.date || '') ? query.date : today();
  const sh = shiftFinder(), IT = "(SELECT group_concat(p.name || ' ×' || i.qty, ', ') FROM sale_items i JOIN products p ON p.id = i.product_id WHERE i.sale_id = s.id) items", CL = 'c.id client_id, c.first_name, c.last_name, a.name admin_name';
  const sales = [
    ...qa(`SELECT s.id, COALESCE(s.paid_at, s.created_at) created_at, s.total, s.method, s.buyer, CASE WHEN s.paid_at IS NULL THEN NULL ELSE s.created_at END since, ${CL}, ${IT} FROM sales s LEFT JOIN clients c ON c.id = s.client_id LEFT JOIN admins a ON a.id = COALESCE(s.paid_by, s.admin_id) WHERE s.method NOT IN ('debt', 'free') AND s.paid_part = 0 AND substr(COALESCE(s.paid_at, s.created_at), 1, 10) = ?`, date),
    ...qa(`SELECT s.id, y.created_at, y.amount total, y.method, s.buyer, s.created_at since, ${CL}, ${IT} FROM sale_pays y JOIN sales s ON s.id = y.sale_id LEFT JOIN clients c ON c.id = s.client_id LEFT JOIN admins a ON a.id = y.admin_id WHERE substr(y.created_at, 1, 10) = ?`, date),
  ].sort((x, y) => y.created_at.localeCompare(x.created_at));
  return { date, sales: sales.map(x => ({ ...x, admin_name: sh.worker(x.created_at) || x.admin_name })) };
});
try { db.exec('ALTER TABLE sales ADD COLUMN note TEXT'); } catch {}
try { db.exec('ALTER TABLE sales ADD COLUMN buyer TEXT'); } catch {}
A('POST', '/api/admin/sales', 'bar_sell', ({ body, admin }) => {
  needShift();
  const free = body.free === true, note = free ? String(body.note || '').trim().slice(0, 80) : '';
  if (free && !note) fail(400, 'note_required');
  const items = (body.items || []).map(x => ({ p: q1('SELECT * FROM products WHERE id = ? AND active = 1', +x.id), qty: Math.max(1, Math.round(+x.qty || 1)) })).filter(x => x.p);
  if (!items.length) fail(400, 'empty');
  const need = new Map();
  for (const x of items) need.set(x.p.id, (need.get(x.p.id) || 0) + x.qty);
  for (const [pid, n] of need) { const p = q1('SELECT name, stock FROM products WHERE id = ?', pid); if (n > p.stock) fail(400, 'out_of_stock', null, { product: p.name, stock: Math.max(0, p.stock) }); }
  const total = free ? 0 : items.reduce((s, x) => s + x.qty * x.p.price, 0);
  const meth = free ? 'free' : ['card', 'debt'].includes(body.method) ? body.method : 'cash';
  const cl = body.client_id ? q1('SELECT * FROM clients WHERE id = ?', +body.client_id) : null;
  if (meth === 'debt' && !cl) fail(400, 'debt_client');
  const buyer = cl ? null : String(body.buyer || '').trim().replace(/\s+/g, ' ').slice(0, 80) || null;
  const id = tx(() => {
    const id = run('INSERT INTO sales(created_at, admin_id, client_id, total, method, note, buyer) VALUES(?,?,?,?,?,?,?)', nowLocal(), admin.id, cl ? cl.id : null, total, meth, note || null, buyer).lastInsertRowid;
    for (const x of items) {
      run('INSERT INTO sale_items(sale_id, product_id, qty, price, cost) VALUES(?,?,?,?,?)', id, x.p.id, x.qty, free ? 0 : x.p.price, x.p.cost);
      if (run('UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ?', x.qty, x.p.id, x.qty).changes !== 1) fail(400, 'out_of_stock', null, { product: x.p.name, stock: 0 });
    }
    return id;
  });
  if (free) audit(admin.id, 'bar.free', items.map(x => `${x.p.name} ×${x.qty}`).join(', ') + (note ? ` · ${note}` : ''));
  if (meth === 'debt') { audit(admin.id, 'bar.debt', `${clientName(cl)} · ${fmtDin(total)} · ` + items.map(x => `${x.p.name} ×${x.qty}`).join(', ')); broadcast('visit', { type: 'debt', client_id: cl.id }); }
  return { id, total, free, method: meth };
});
A('GET', '/api/admin/clients/:id/debt', null, ({ params }) => debtOf(+params.id));
A('POST', '/api/admin/clients/:id/debt/pay', null, ({ params, body, admin }) => {
  const all = body.kind === 'all', fee = body.kind === 'fee';
  if (all ? !can(admin, 'payments') || !can(admin, 'bar_sell') : !can(admin, fee ? 'payments' : 'bar_sell')) fail(403, 'forbidden');
  const c = q1('SELECT * FROM clients WHERE id = ?', +params.id);
  if (!c) fail(404, 'not_found');
  const d0 = debtOf(c.id), parts = [...(fee || all ? d0.fee.list.map(x => ({ ...x, f: 1, rem: x.left })) : []), ...(fee ? [] : d0.list.map(x => ({ ...x, f: 0, rem: x.total })))];
  const dbt = { total: parts.reduce((a, x) => a + x.rem, 0) };
  if (!dbt.total) return { ok: true, paid: 0, left: 0 };
  const amount = body.amount === undefined || body.amount === null || body.amount === '' ? dbt.total : Math.round(+body.amount);
  if (!(amount > 0)) fail(400, 'bad_amount');
  if (amount > dbt.total) fail(400, 'debt_over');
  needShift();
  const m = body.method === 'card' ? 'card' : 'cash', now = nowLocal();
  tx(() => {
    let rest = amount;
    const got = [0, 0];
    for (const x of parts) {
      if (!rest) break;
      const left = x.rem, take = Math.min(rest, left);
      rest -= take; got[x.f] += take;
      if (x.f) run("INSERT INTO payments(client_id, plan_id, kind, amount, method, created_at, admin_id, ref_id) SELECT client_id, plan_id, 'part', ?, ?, ?, ?, id FROM payments WHERE id = ?", take, m, now, admin.id, x.id);
      else if (take === left && !x.paid) run('UPDATE sales SET method = ?, paid_at = ?, paid_by = ? WHERE id = ?', m, now, admin.id, x.id);
      else {
        run('INSERT INTO sale_pays(sale_id, amount, method, created_at, admin_id) VALUES(?,?,?,?,?)', x.id, take, m, now, admin.id);
        run('UPDATE sales SET paid_part = paid_part + ? WHERE id = ?', take, x.id);
        if (take === left) run('UPDATE sales SET method = ?, paid_at = ?, paid_by = ? WHERE id = ?', m, now, admin.id, x.id);
      }
    }
    for (const f of [1, 0]) if (got[f]) audit(admin.id, f ? 'fee.debt_paid' : 'bar.debt_paid', `${clientName(c)} #${c.id} · ${fmtDin(got[f])} · ${m === 'card' ? 'kartica' : 'gotovina'}${amount < dbt.total ? ` · ostalo ${fmtDin(dbt.total - amount)}` : ''}`);
  });
  broadcast('visit', { type: 'debt_paid', client_id: c.id });
  broadcast('cash', { paid: now });
  return { ok: true, paid: amount, left: dbt.total - amount };
});
const debtPays = (cid, day) => {
  const w = [], a = [];
  if (cid) { w.push('X.client_id = ?'); a.push(cid); }
  if (day) { w.push('substr(T, 1, 10) = ?'); a.push(day); }
  const wh = (t, x) => w.map(z => ' AND ' + z.replace('X', x).replace('T,', t + ',')).join('');
  const nm = 'c.first_name, c.last_name, c.id cid, ad.name by_name';
  const jn = (who) => `LEFT JOIN clients c ON c.id = s.client_id LEFT JOIN admins ad ON ad.id = ${who}`;
  const rows = [
    ...qa(`SELECT s.created_at at, s.amount, s.method, 'fee' kind, ${nm} FROM payments s ${jn('s.admin_id')} WHERE s.kind = 'part'${wh('s.created_at', 's')}`, ...a),
    ...qa(`SELECT s.paid_at at, s.total amount, s.method, 'bar' kind, ${nm} FROM sales s ${jn('s.paid_by')} WHERE s.paid_at IS NOT NULL AND s.paid_part = 0${wh('s.paid_at', 's')}`, ...a),
    ...qa(`SELECT sp.created_at at, sp.amount, sp.method, 'bar' kind, ${nm} FROM sale_pays sp JOIN sales s ON s.id = sp.sale_id ${jn('sp.admin_id')} WHERE 1 = 1${wh('sp.created_at', 's')}`, ...a),
  ];
  const by = new Map(), sh = shiftFinder();
  for (const x of rows) { const k = [x.at, x.kind, x.cid, x.method].join('|'), e = by.get(k); if (e) e.amount += x.amount; else by.set(k, { at: x.at, amount: x.amount, method: x.method, kind: x.kind, name: clientName(x), by: sh.worker(x.at) || x.by_name || null }); }
  return [...by.values()].sort((p, q) => p.at.localeCompare(q.at));
};
A('GET', '/api/admin/clients/:id/debt-log', null, ({ params }) => {
  const cid = +params.id;
  const ev = [
    ...qa(FEE_SQL + ' AND p.client_id = ?', cid).filter(x => x.due > x.first).map(x => ({ at: x.created_at, type: 'take', kind: 'fee', amount: x.due - x.first, due: x.due, first: x.first, plan: { sr: x.name_sr, ru: x.name_ru, en: x.name_en } })),
    ...qa("SELECT s.created_at at, s.total amount, (SELECT group_concat(p.name || ' ×' || i.qty, ', ') FROM sale_items i JOIN products p ON p.id = i.product_id WHERE i.sale_id = s.id) items FROM sales s WHERE s.client_id = ? AND (s.method = 'debt' OR s.paid_at IS NOT NULL)", cid).map(x => ({ ...x, type: 'take', kind: 'bar' })),
    ...debtPays(cid).map(x => ({ ...x, type: 'pay' })),
  ].sort((a, b) => a.at.localeCompare(b.at) || (a.type === 'take' ? -1 : 1));
  const bal = { fee: 0, bar: 0 };
  for (const e of ev) { bal[e.kind] += e.type === 'take' ? e.amount : -e.amount; e.left = bal[e.kind]; }
  return { events: ev.reverse(), left: bal };
});
A('GET', '/api/admin/clients/:id/year', null, ({ params, query }) => {
  const c = q1('SELECT * FROM clients WHERE id = ?', +params.id);
  if (!c) fail(404, 'not_found');
  const cy = +today().slice(0, 4), y = /^\d{4}$/.test(query.y || '') ? +query.y : cy;
  const pers = qa("SELECT start_date s, end_date e FROM payments WHERE client_id = ? AND kind = 'membership' AND start_date IS NOT NULL AND end_date IS NOT NULL ORDER BY start_date", c.id);
  if (c.start_date && c.end_date && !pers.some(p => p.s === c.start_date && p.e === c.end_date)) pers.push({ s: c.start_date, e: c.end_date });
  const f = q1("SELECT MIN(checkin_at) m FROM visits WHERE client_id = ? AND status = 'in'", c.id).m;
  const ys = [f, ...pers.map(p => p.s)].filter(Boolean).map(x => +x.slice(0, 4)).filter(n => n > 2000);
  return { y, min: Math.min(cy, ...ys), max: Math.max(cy, ...pers.map(p => +p.e.slice(0, 4)).filter(n => n < cy + 3)), periods: pers.filter(p => p.s <= `${y}-12-31` && p.e >= `${y}-01-01`),
    days: qa("SELECT DISTINCT substr(checkin_at, 1, 10) d FROM visits WHERE client_id = ? AND status = 'in' AND substr(checkin_at, 1, 4) = ? ORDER BY d", c.id, String(y)).map(r => r.d) };
});
A('GET', '/api/admin/bar/shifts', null, ({ query, admin }) => {
  if (!can(admin, 'bar_sell') && !can(admin, 'bar_manage')) fail(403, 'forbidden');
  const now = today(), min = addDays(now, -92);
  let day = /^\d{4}-\d{2}-\d{2}$/.test(query.date || '') ? query.date : now;
  if (day < min) day = min;
  if (day > now) day = now;
  const END = day + ' 99', rows = cashClosedToday(day), op = day === now ? cashOpenRow() : null;
  const sold = qa("SELECT s.created_at at, s.method, COALESCE(a.name, '—') who, i.product_id pid, i.qty, CASE WHEN s.method = 'free' THEN 0 ELSE i.qty * i.price END sum FROM sales s JOIN sale_items i ON i.sale_id = s.id LEFT JOIN admins a ON a.id = s.admin_id WHERE s.created_at > ? AND s.created_at <= ? ORDER BY s.created_at, s.id", dayStart(day), END);
  const moves = qa("SELECT m.created_at at, m.product_id pid, m.qty, m.note, COALESCE(a.name, '—') who FROM stock_moves m LEFT JOIN admins a ON a.id = m.admin_id WHERE m.created_at > ? AND m.created_at <= ? ORDER BY m.created_at, m.id", dayStart(day), END);
  const span = [];
  let prev = dayStart(day);
  for (const x of rows) { span.push({ from: prev, to: x.closed_at, start: x.opened_at.slice(0, 10) === day && x.opened_at.slice(11) !== '00:00:00' ? x.opened_at : null, end: x.closed_at, opener: x.ob || x.cb || null, worker: x.worker || null, cash: x.open_cash }); prev = x.closed_at; }
  const tail = sold.some(x => x.at > prev) || moves.some(x => x.at > prev);
  if (tail || op || (day === now && implicitOpen(day, rows))) span.push({ from: prev, to: END, start: op && op.opened_at.slice(0, 10) === day ? op.opened_at : null, end: null, open: day === now && shiftIsOpen(), opener: op?.ob || null, worker: op?.worker || null, cash: op ? op.open_cash : null });
  const cells = {};
  const shifts = span.map((sp, i) => {
    const list = sold.filter(x => x.at > sp.from && x.at <= sp.to), ppl = new Map();
    for (const x of list) {
      const c = ((cells[x.pid] ||= {})[i] ||= { qty: 0, free: 0, sum: 0, by: {} });
      c.qty += x.qty; c.sum += x.sum; if (x.method === 'free') c.free += x.qty; c.by[x.who] = (c.by[x.who] || 0) + x.qty;
      const w = ppl.get(x.who) || { name: x.who, qty: 0, sum: 0 }; w.qty += x.qty; w.sum += x.sum; ppl.set(x.who, w);
    }
    return { n: i + 1, start: sp.start, end: sp.end, open: !!sp.open, opener: sp.opener, worker: sp.worker, ...Object.fromEntries(['cash', 'card', 'debt'].map(m => ['s_' + m, list.reduce((a, x) => a + (x.method === m ? x.sum : 0), 0)])), cash: sp.cash ?? null, who: [...ppl.values()].sort((a, b) => b.sum - a.sum), qty: list.reduce((a, x) => a + x.qty, 0), sum: list.reduce((a, x) => a + x.sum, 0) };
  });
  const map = (sql, ...a) => Object.fromEntries(qa(sql, ...a).map(x => [x.id, x.q]));
  const inn = map('SELECT product_id id, SUM(qty) q FROM stock_moves WHERE created_at > ? AND created_at <= ? GROUP BY product_id', dayStart(day), END);
  const laterIn = map('SELECT product_id id, SUM(qty) q FROM stock_moves WHERE created_at > ? GROUP BY product_id', END);
  const laterOut = map('SELECT i.product_id id, SUM(i.qty) q FROM sale_items i JOIN sales s ON s.id = i.sale_id WHERE s.created_at > ? GROUP BY i.product_id', END);
  const products = qa('SELECT id, name, price, stock, min_stock, active FROM products ORDER BY sort, name').filter(p => p.active || cells[p.id]).map(p => {
    const end = p.stock - (laterIn[p.id] || 0) + (laterOut[p.id] || 0), out = Object.values(cells[p.id] || {}).reduce((a, x) => a + x.qty, 0), add = inn[p.id] || 0;
    const begin = end - add + out, mv = moves.filter(m => m.pid === p.id), rc = mv.filter(m => m.qty > 0 && !m.note);
    const opens = rows.map(r => begin + mv.reduce((a, m) => a + (m.at <= r.closed_at ? m.qty : 0), 0) - sold.reduce((a, x) => a + (x.pid === p.id && x.at <= r.closed_at ? x.qty : 0), 0));
    const recv = rc.map(m => ({ at: m.at, qty: m.qty, who: m.who, sh: span.findIndex(s => m.at > s.from && m.at <= s.to) + 1 })), got = rc.reduce((a, m) => a + m.qty, 0);
    return { id: p.id, name: p.name, price: p.price, min_stock: p.min_stock, begin, add, got, fix: add - got, recv, opens, cells: shifts.map((_, i) => cells[p.id]?.[i] || null), out, sum: Object.values(cells[p.id] || {}).reduce((a, x) => a + x.sum, 0), end };
  });
  return { date: day, today: now, min, is_today: day === now, next_cash: null, shifts, products };
});
db.exec('CREATE TABLE IF NOT EXISTS shifts (id INTEGER PRIMARY KEY, admin_id INTEGER NOT NULL, opened_at TEXT NOT NULL, closed_at TEXT NOT NULL, n INTEGER NOT NULL, qty INTEGER NOT NULL, total INTEGER NOT NULL)');
try { db.exec('ALTER TABLE shifts ADD COLUMN sellers TEXT'); } catch {}
function shiftNow() {
  const td = today();
  const last = q1('SELECT closed_at FROM shifts WHERE substr(closed_at, 1, 10) = ? ORDER BY closed_at DESC LIMIT 1', td);
  const from = last ? last.closed_at : td + ' 00:00:00';
  const first = q1('SELECT MIN(created_at) f FROM sales WHERE created_at > ?', from).f;
  const items = qa('SELECT p.name, SUM(i.qty) q, SUM(i.qty * i.price) s FROM sales s JOIN sale_items i ON i.sale_id = s.id JOIN products p ON p.id = i.product_id WHERE s.created_at > ? GROUP BY p.id ORDER BY s DESC', from);
  const n = q1('SELECT COUNT(*) n FROM sales WHERE created_at > ?', from).n;
  const sellers = qa("SELECT s.admin_id id, COALESCE(a.name, '—') name, COUNT(DISTINCT s.id) n, SUM(i.qty) q, SUM(i.qty * i.price) total FROM sales s JOIN sale_items i ON i.sale_id = s.id LEFT JOIN admins a ON a.id = s.admin_id WHERE s.created_at > ? GROUP BY s.admin_id ORDER BY total DESC", from);
  return { from, first, n, items, sellers, qty: items.reduce((a, x) => a + x.q, 0), total: items.reduce((a, x) => a + x.s, 0) };
}
A('GET', '/api/admin/shift', null, () => shiftNow());
A('POST', '/api/admin/shift/close', null, ({ admin }) => {
  const s = shiftNow();
  if (!s.n) fail(400, 'shift_empty');
  const at = nowLocal();
  const id = run('INSERT INTO shifts(admin_id, opened_at, closed_at, n, qty, total, sellers) VALUES(?,?,?,?,?,?,?)', admin.id, s.first || s.from, at, s.n, s.qty, s.total, JSON.stringify(s.sellers.map(x => ({ name: x.name, n: x.n, total: x.total })))).lastInsertRowid;
  audit(admin.id, 'bar.shift', `${s.n} · ${s.qty} · ${s.total} din`);
  return { id, closed_at: at, ...s };
});
A('GET', '/api/admin/notifications', null, ({ admin }) => {
  const bm = can(admin, 'bar_manage'), ck = can(admin, 'checkin');
  if (!bm && !ck) fail(403, 'forbidden');
  return {
    low: bm ? qa('SELECT id, name, stock, min_stock FROM products WHERE active = 1 AND stock <= min_stock ORDER BY stock * 1.0 / MAX(min_stock, 1), name') : null,
    shifts: bm ? qa("SELECT s.*, a.name admin_name FROM shifts s LEFT JOIN admins a ON a.id = s.admin_id WHERE s.closed_at >= ? ORDER BY s.closed_at DESC LIMIT 20", addDays(today(), -7)).map(x => { let sl = []; try { sl = JSON.parse(x.sellers || '[]'); } catch {} const by = Object.fromEntries(qa('SELECT method, SUM(total) t FROM sales WHERE created_at >= ? AND created_at <= ? GROUP BY method', x.opened_at, x.closed_at).map(r => [r.method, r.t])); return { ...x, sellers: sl, worker: q1('SELECT worker w FROM cash_shifts WHERE closed_at = ?', x.closed_at)?.w || null, cash: by.cash || 0, card: by.card || 0, debt: by.debt || 0 }; }) : null,
    keys: ck ? qa(`SELECT v.id, v.keys, v.checkin_at, v.checkout_at, c.first_name, c.last_name FROM visits v LEFT JOIN clients c ON c.id = v.client_id
      WHERE v.auto_closed = 1 AND v.key_ok = 0 AND v.keys IS NOT NULL AND v.checkin_at >= ? ORDER BY v.checkin_at DESC LIMIT 20`, addDays(today(), -30)).map(v => ({ id: v.id, keys: keysOf(v), day: v.checkin_at.slice(0, 10), name: v.first_name ? clientName(v) : "—" })) : null,
  };
});
A('POST', '/api/admin/products', 'bar_manage', ({ body, admin }) => {
  const name = String(body.name || '').trim();
  if (!name || !(+body.price > 0)) fail(400, 'invalid');
  const id = run('INSERT INTO products(name, price, cost, stock, min_stock, sort) VALUES(?,?,?,?,?,?)', name, Math.round(+body.price), Math.round(+body.cost || 0), Math.round(+body.stock || 0), Math.round(+body.min_stock || 5), 99).lastInsertRowid;
  audit(admin.id, 'bar.product', `+ ${name}`);
  return { id };
});
A('PUT', '/api/admin/products/:id', 'bar_manage', ({ params, body, admin }) => {
  const p = q1('SELECT * FROM products WHERE id = ?', +params.id);
  if (!p) fail(404, 'not_found');
  run('UPDATE products SET name = ?, price = ?, cost = ?, min_stock = ? WHERE id = ?', String(body.name ?? p.name).trim() || p.name, Math.round(+(body.price ?? p.price)), Math.round(+(body.cost ?? p.cost)), Math.round(+(body.min_stock ?? p.min_stock)), p.id);
  audit(admin.id, 'bar.product', `${p.name} · ${body.price ?? p.price} din`);
  return { ok: true };
});
A('DELETE', '/api/admin/products/:id', 'bar_manage', ({ params, admin }) => {
  const p = q1('SELECT * FROM products WHERE id = ?', +params.id);
  if (!p) fail(404, 'not_found');
  run('UPDATE products SET active = 0 WHERE id = ?', p.id);
  audit(admin.id, 'bar.product', `− ${p.name}`);
  return { ok: true };
});
A('POST', '/api/admin/products/:id/stock', 'bar_manage', ({ params, body, admin }) => {
  const p = q1('SELECT * FROM products WHERE id = ?', +params.id);
  if (!p) fail(400, 'invalid');
  if (body.set !== undefined && body.set !== null && body.set !== '') {
    if (!admin.is_owner) fail(403, 'forbidden');
    const to = Math.round(+body.set);
    if (!Number.isFinite(to) || to < 0 || to > 100000) fail(400, 'stock_invalid');
    const diff = to - p.stock;
    if (!diff) return { ok: true, stock: to };
    run('UPDATE products SET stock = ? WHERE id = ?', to, p.id);
    run('INSERT INTO stock_moves(product_id, qty, created_at, admin_id, note) VALUES(?,?,?,?,?)', p.id, diff, nowLocal(), admin.id, String(body.note || 'count').slice(0, 80));
    audit(admin.id, 'bar.count', `${p.name} · ${p.stock} → ${to}${body.note ? ' · ' + String(body.note).slice(0, 60) : ''}`);
    return { ok: true, stock: to };
  }
  const qty = Math.round(+body.qty || 0);
  if (!qty || qty > 100000) fail(400, 'invalid');
  if (qty < 0 && !admin.is_owner) fail(403, 'forbidden');
  if (p.stock + qty < 0) fail(400, 'stock_invalid');
  run('UPDATE products SET stock = stock + ? WHERE id = ?', qty, p.id);
  run('INSERT INTO stock_moves(product_id, qty, created_at, admin_id, note) VALUES(?,?,?,?,?)', p.id, qty, nowLocal(), admin.id, body.note || null);
  audit(admin.id, 'bar.stock', `${p.name} · ${qty > 0 ? '+' : ''}${qty}`);
  return { ok: true };
});

const BAR_GOT = "SELECT COALESCE(paid_at, created_at) at, total amount FROM sales WHERE method NOT IN ('debt', 'free') AND paid_part = 0 UNION ALL SELECT created_at at, amount FROM sale_pays";
function shiftFinder() {
  let op;
  const td = today(), memo = new Map();
  const rows = (d) => { if (!memo.has(d)) memo.set(d, cashClosedToday(d)); return memo.get(d); };
  const f = (at) => {
    const d = at.slice(0, 10), w = rows(d);
    if (!w.length) return d === td ? 1 : 0;
    const i = w.findIndex(x => at <= x.closed_at);
    return i < 0 ? w.length + 1 : i + 1;
  };
  f.rows = rows;
  let min;
  f.worker = (at) => { const d = at.slice(0, 10); if (min === undefined) min = q1('SELECT MIN(substr(opened_at, 1, 10)) d FROM cash_shifts WHERE worker IS NOT NULL').d || '9999'; if (d < min) return null; const w = rows(d), i = w.findIndex(x => at <= x.closed_at); if (i >= 0) return w[i].worker || null; if (d !== td) return null; if (op === undefined) op = cashOpenRow() || null; return op?.worker || null; };
  return f;
}
A('GET', '/api/admin/revenue', 'stats', ({ query }) => {
  const td = today(), okD = (x) => /^\d{4}-\d{2}-\d{2}$/.test(String(x || '')) && !Number.isNaN(Date.parse(x));
  const p = ['m', 'w', 'd'].includes(query?.p) ? query.p : 'd';
  const min = (q1('SELECT MIN(d) d FROM (SELECT MIN(created_at) d FROM payments UNION ALL SELECT MIN(created_at) d FROM sales)').d || td).slice(0, 10);
  let at = okD(query.at) ? query.at : td;
  if (at > td) at = td;
  if (at < min) at = min;
  const from = p === 'm' ? at.slice(0, 7) + '-01' : p === 'w' ? addDays(at, -((weekday(at) + 6) % 7)) : at;
  const last = p === 'm' ? addDays(addDays(from, 32).slice(0, 7) + '-01', -1) : p === 'w' ? addDays(from, 6) : at;
  const to = last > td ? td : last, a = dayStart(from), b = to + ' 99', shOf = shiftFinder();
  const nm = (x) => x.client_id ? clientName(x) : (x.buyer || x.note || ''), ev = [], took = [];
  const put = (x, o) => ev.push({ at: x.at, id: x.client_id || null, name: nm(x), sum: x.amount, card: x.method === 'card', by: shOf.worker(x.at) || x.by || '', sh: shOf(x.at), ...o });
  const JN = 'LEFT JOIN clients c ON c.id = z.client_id LEFT JOIN admins a ON a.id = z.admin_id';
  for (const x of qa(`SELECT z.*, z.created_at at, c.first_name, c.last_name, c.created_at c_at, a.name "by", pl.name_sr, pl.name_ru, pl.name_en, r.created_at r_at, z.amount + COALESCE((SELECT SUM(y.amount) FROM payments y WHERE y.ref_id = z.id), 0) paid FROM payments z ${JN} LEFT JOIN plans pl ON pl.id = z.plan_id LEFT JOIN payments r ON r.id = z.ref_id WHERE z.created_at > ? AND z.created_at <= ?`, a, b)) {
    const plan = { sr: x.name_sr, ru: x.name_ru, en: x.name_en };
    const debt = x.kind === 'membership' && x.due > x.amount ? x.due - x.amount : 0;
    if (x.kind === 'part') put(x, { t: 'back', k: 'gym', plan, since: x.r_at || null });
    else if (x.amount > 0) put(x, { t: x.kind === 'single' ? 'guest' : x.c_at && x.c_at.slice(0, 10) === x.at.slice(0, 10) ? 'new' : 'renew', k: 'gym', plan, debt });
    if (debt) took.push({ at: x.at, id: x.client_id, name: nm(x), k: 'gym', plan, sum: debt, left: Math.max(0, x.due - x.paid), by: shOf.worker(x.at) || x.by || '', sh: shOf(x.at) });
  }
  const IT = "(SELECT group_concat(p.name || ' ×' || i.qty, ', ') FROM sale_items i JOIN products p ON p.id = i.product_id WHERE i.sale_id = z.id) items";
  for (const x of qa(`SELECT z.*, z.created_at at, z.total amount, c.first_name, c.last_name, a.name "by", ${IT} FROM sales z ${JN} WHERE z.created_at > ? AND z.created_at <= ? AND z.method != 'free'`, a, b)) {
    const debt = x.method === 'debt' || x.paid_at || x.paid_part > 0;
    if (debt) took.push({ at: x.at, id: x.client_id, name: nm(x), k: 'bar', items: x.items, sum: x.total, left: x.method === 'debt' ? x.total - x.paid_part : 0, by: shOf.worker(x.at) || x.by || '', sh: shOf(x.at) });
    else put(x, { t: 'bar', k: 'bar', items: x.items, debt: 0 });
  }
  for (const x of qa(`SELECT z.id, z.client_id, z.method, z.paid_at at, z.total amount, z.created_at since, c.first_name, c.last_name, a.name "by", ${IT} FROM sales z LEFT JOIN clients c ON c.id = z.client_id LEFT JOIN admins a ON a.id = COALESCE(z.paid_by, z.admin_id) WHERE z.paid_at > ? AND z.paid_at <= ? AND z.method NOT IN ('debt', 'free') AND z.paid_part = 0`, a, b)) put(x, { t: 'back', k: 'bar', items: x.items, since: x.since });
  for (const x of qa(`SELECT z.id, z.client_id, y.method, y.created_at at, y.amount, z.created_at since, c.first_name, c.last_name, a.name "by", ${IT} FROM sale_pays y JOIN sales z ON z.id = y.sale_id LEFT JOIN clients c ON c.id = z.client_id LEFT JOIN admins a ON a.id = y.admin_id WHERE y.created_at > ? AND y.created_at <= ?`, a, b)) put(x, { t: 'back', k: 'bar', items: x.items, since: x.since });
  ev.sort((x, y) => y.at.localeCompare(x.at)); took.sort((x, y) => y.at.localeCompare(x.at));
  const sum = (l, f = (x) => x.sum) => l.reduce((q, x) => q + f(x), 0);
  const cut = (l) => ({ got: sum(l), gym: sum(l.filter(x => x.t !== 'back' && x.k === 'gym')), bar: sum(l.filter(x => x.t === 'bar')), back: sum(l.filter(x => x.t === 'back')), card: sum(l.filter(x => x.card)), cash: sum(l.filter(x => !x.card)) });
  const hf = (x) => +x.at.slice(11, 13), keys = [];
  if (p === 'd') {
    const h = hoursFor(from), hs = ev.map(hf), lo = Math.min(h ? +h[0].slice(0, 2) : 23, ...hs), hi = Math.max(h ? Math.ceil(+h[1].slice(0, 2) + +h[1].slice(3, 5) / 60) - 1 : 0, ...hs);
    for (let i = Math.min(lo, hi); i <= hi; i++) keys.push(String(i).padStart(2, '0'));
  } else for (let d = from; d <= to; d = addDays(d, 1)) keys.push(d);
  const kOf = p === 'd' ? (x) => x.at.slice(11, 13) : (x) => x.at.slice(0, 10), byK = new Map(keys.map(k => [k, []]));
  for (const x of ev) byK.get(kOf(x))?.push(x);
  const nums = [...new Set([...ev, ...took].map(x => x.sh))];
  if (p === 'd') shOf.rows(from).forEach((_, i) => { if (!nums.includes(i + 1)) nums.push(i + 1); });
  nums.sort((x, y) => (x || 99) - (y || 99));
  const series = keys.map(k => { const l = byK.get(k); return { k, ...cut(l), n: l.length, sh: Object.fromEntries(nums.map(n => [n, sum(l.filter(x => x.sh === n))])) }; });
  const op = p === 'd' && from === td ? cashOpenRow() : null, dr = p === 'd' ? shOf.rows(from) : [];
  const shifts = nums.map(n => {
    const l = ev.filter(x => x.sh === n), who = new Map(), r = dr[n - 1];
    for (const x of l) who.set(x.by || '—', (who.get(x.by || '—') || 0) + x.sum);
    return { n, ...cut(l), cnt: l.length, took: sum(took.filter(x => x.sh === n)), who: [...who].map(([name, s]) => ({ name, s })).sort((x, y) => y.s - x.s),
      start: r ? (r.opened_at.slice(0, 10) === from && r.opened_at.slice(11) !== '00:00:00' ? r.opened_at : null) : op && op.opened_at.slice(0, 10) === from ? op.opened_at : null, end: r ? r.closed_at : null, open: !!op && !r, opener: r ? r.worker || r.ob || r.cb || null : op?.worker || op?.ob || null };
  });
  const flows = {};
  for (const x of ev) { const k = `${x.t}|${x.sh}|${x.card ? 'card' : 'cash'}`; flows[k] = (flows[k] || 0) + x.sum; }
  const owe = oweList().map(x => ({ id: x.id, name: x.name, phone: x.phone, total: x.total, fee: x.fee, bar: x.bar, since: x.since, per: sum(x.items.filter(i => i.at > a && i.at <= b), i => i.left) })).sort((x, y) => y.per - x.per || y.total - x.total);
  return { p, from, to, last, min, today: td, ...cut(ev), back_old: sum(ev.filter(x => x.t === 'back' && (x.since || '') <= a)), took: sum(took), took_left: sum(took, x => x.left), sold: sum(ev.filter(x => x.t !== 'back')) + sum(took), series, shifts, flows, events: ev, credits: took, owe };
});
A('GET', '/api/admin/stats', 'stats', () => {
  const td = today();
  const months = [];
  for (let i = 11; i >= 0; i--) { const d = new Date(td.slice(0, 7) + '-15T12:00:00Z'); d.setUTCMonth(d.getUTCMonth() - i); months.push(d.toISOString().slice(0, 7)); }
  const byMonth = (sql) => Object.fromEntries(qa(sql, months[0]).map(r => [r.m, r.s]));
  const fees = byMonth("SELECT substr(created_at, 1, 7) m, SUM(amount) s FROM payments WHERE substr(created_at, 1, 7) >= ? GROUP BY m");
  const barGot = (len, since) => Object.fromEntries(qa(`SELECT substr(at, 1, ${len}) k, SUM(amount) s FROM (${BAR_GOT}) WHERE at >= ? GROUP BY k`, since).map(r => [r.k, r.s]));
  const bar = barGot(7, months[0]);
  const newc = byMonth("SELECT substr(created_at, 1, 7) m, COUNT(*) s FROM clients WHERE substr(created_at, 1, 7) >= ? GROUP BY m");
  const visitsM = byMonth("SELECT substr(checkin_at, 1, 7) m, COUNT(*) s FROM visits WHERE status = 'in' AND checkin_at >= ? GROUP BY m");
  const from = addDays(td, -28);
  const heat = Array.from({ length: 7 }, () => Array(24).fill(0));
  for (const v of qa("SELECT checkin_at, checkout_at FROM visits WHERE status = 'in' AND checkin_at >= ? AND checkout_at IS NOT NULL", from)) {
    const wd = (weekday(v.checkin_at) + 6) % 7;
    const a = +v.checkin_at.slice(11, 13), b = +v.checkout_at.slice(11, 13);
    for (let h = a; h <= Math.min(23, b); h++) heat[wd][h] += 1 / 4;
  }
  const days = [];
  for (let i = 29; i >= 0; i--) days.push(addDays(td, -i));
  const perDay = Object.fromEntries(qa("SELECT substr(checkin_at, 1, 10) d, COUNT(*) n FROM visits WHERE status = 'in' AND checkin_at >= ? GROUP BY d", days[0]).map(r => [r.d, r.n]));
  const plans = qa("SELECT pl.name_sr, pl.name_ru, COUNT(*) n, SUM(p.amount) s FROM payments p JOIN plans pl ON pl.id = p.plan_id WHERE substr(p.created_at, 1, 7) = ? GROUP BY pl.id ORDER BY s DESC", td.slice(0, 7));
  const avg = q1("SELECT AVG((julianday(checkout_at) - julianday(checkin_at)) * 1440) m FROM visits WHERE status = 'in' AND checkout_at IS NOT NULL AND checkin_at >= ?", from).m;
  const bdays = qa('SELECT id, first_name, last_name, birthday, phone FROM clients WHERE birthday IS NOT NULL AND consent_bday = 1')
    .map(c => { const k = [0, 1].find(d => addDays(td, d).slice(5) === c.birthday.slice(5)); return k === undefined ? null : { ...c, in_days: k, age: +addDays(td, k).slice(0, 4) - +c.birthday.slice(0, 4) }; })
    .filter(Boolean).sort((a, b) => a.in_days - b.in_days);
  const top = qa("SELECT p.name, SUM(i.qty) q, SUM(i.qty * i.price) s FROM sale_items i JOIN sales s ON s.id = i.sale_id JOIN products p ON p.id = i.product_id WHERE substr(s.created_at, 1, 7) = ? GROUP BY p.id ORDER BY s DESC LIMIT 5", td.slice(0, 7));
  const wk0 = (d) => addDays(d, -((weekday(d) + 6) % 7));
  const wStart = addDays(wk0(td), -7 * 11);
  const dFees = Object.fromEntries(qa("SELECT substr(created_at, 1, 10) d, SUM(amount) s FROM payments WHERE created_at >= ? GROUP BY d", wStart).map(r => [r.d, r.s]));
  const dBar = barGot(10, wStart);
  const weeks = Array.from({ length: 12 }, (_, i) => { const w = addDays(wStart, 7 * i); let fees = 0, bar = 0; for (let k = 0; k < 7; k++) { const d = addDays(w, k); fees += dFees[d] || 0; bar += dBar[d] || 0; } return { w, fees, bar }; });
  const rdays = days.map(x => ({ d: x, fees: dFees[x] || 0, bar: dBar[x] || 0 }));
  const catFor = (from) => ({
    plans: qa("SELECT COALESCE(pl.name_sr, 'Ostalo') sr, COALESCE(pl.name_ru, 'Прочее') ru, COALESCE(pl.name_en, 'Other') en, pl.kind, COUNT(*) n, SUM(p.amount) s FROM payments p LEFT JOIN plans pl ON pl.id = p.plan_id WHERE substr(p.created_at, 1, 10) >= ? GROUP BY p.plan_id ORDER BY s DESC", from),
    bar: q1(`SELECT COUNT(*) n, COALESCE(SUM(amount), 0) s FROM (${BAR_GOT}) WHERE at >= ?`, from),
    free: q1("SELECT COALESCE(SUM(i.qty), 0) q FROM sale_items i JOIN sales s ON s.id = i.sale_id WHERE s.method = 'free' AND substr(s.created_at, 1, 10) >= ?", from).q,
  });
  const cats = { d: catFor(td), w: catFor(wk0(td)), m: catFor(td.slice(0, 7) + '-01') };
  return {
    months: months.map(m => ({ m, fees: fees[m] || 0, bar: bar[m] || 0, new_clients: newc[m] || 0, visits: visitsM[m] || 0 })),
    weeks, rdays, cats,
    heat, per_day: days.map(d => ({ d, n: perDay[d] || 0 })), plans, avg_minutes: Math.round(avg || 0), birthdays: bdays, top_products: top,
    active: q1('SELECT COUNT(*) n FROM clients WHERE end_date >= ?', td).n,
    expiring: qa('SELECT id, first_name, last_name, phone, end_date FROM clients WHERE end_date >= ? AND end_date <= ? ORDER BY end_date', td, addDays(td, 6)),
  };
});

A('GET', '/api/admin/report/bar', null, ({ query, admin }) => {
  const td = today();
  let from = /^\d{4}-\d{2}-\d{2}$/.test(query.from || '') ? query.from : td;
  let to = /^\d{4}-\d{2}-\d{2}$/.test(query.to || '') ? query.to : td;
  if (from > to) [from, to] = [to, from];
  if (!can(admin, 'export')) { if (!can(admin, 'bar_sell')) fail(403, 'forbidden'); from = to = td; }
  const items = qa("SELECT p.name, p.stock, p.min_stock, p.active, SUM(i.qty) q, SUM(i.qty * i.price) s FROM sale_items i JOIN sales s ON s.id = i.sale_id JOIN products p ON p.id = i.product_id WHERE substr(s.created_at, 1, 10) BETWEEN ? AND ? GROUP BY p.id ORDER BY s DESC", from, to);
  const free = qa("SELECT p.name, SUM(i.qty) q, SUM(i.qty * i.cost) c, group_concat(DISTINCT s.note) notes FROM sale_items i JOIN sales s ON s.id = i.sale_id JOIN products p ON p.id = i.product_id WHERE s.method = 'free' AND substr(s.created_at, 1, 10) BETWEEN ? AND ? GROUP BY p.id ORDER BY q DESC", from, to);
  const sh = shiftFinder();
  const sales = qa("SELECT s.created_at, s.total, s.method, s.note, s.buyer, c.first_name, c.last_name, a.name admin_name, (SELECT group_concat(p.name || ' ×' || i.qty, ', ') FROM sale_items i JOIN products p ON p.id = i.product_id WHERE i.sale_id = s.id) items FROM sales s LEFT JOIN admins a ON a.id = s.admin_id LEFT JOIN clients c ON c.id = s.client_id WHERE substr(s.created_at, 1, 10) BETWEEN ? AND ? ORDER BY s.created_at DESC LIMIT 1000", from, to).map(x => ({ ...x, admin_name: sh.worker(x.created_at) || x.admin_name }));
  const n = q1("SELECT COUNT(*) n FROM sales WHERE substr(created_at, 1, 10) BETWEEN ? AND ?", from, to).n;
  return { from, to, items, sales, n, free, freeQty: free.reduce((a, x) => a + x.q, 0), total: items.reduce((a, x) => a + x.s, 0), qty: items.reduce((a, x) => a + x.q, 0) };
});
const xesc = (v) => String(v).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch])).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '');
function zipStore(files) {
  const parts = [], cen = []; let off = 0;
  for (const [nameS, data] of files) {
    const nm = Buffer.from(nameS), buf = Buffer.isBuffer(data) ? data : Buffer.from(data), crc = zlib.crc32(buf);
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt32LE(crc, 14); h.writeUInt32LE(buf.length, 18); h.writeUInt32LE(buf.length, 22); h.writeUInt16LE(nm.length, 26);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8); c.writeUInt32LE(crc, 16); c.writeUInt32LE(buf.length, 20); c.writeUInt32LE(buf.length, 24); c.writeUInt16LE(nm.length, 28); c.writeUInt32LE(off, 42);
    parts.push(h, nm, buf); cen.push(c, nm); off += 30 + nm.length + buf.length;
  }
  const cd = Buffer.concat(cen), e = Buffer.alloc(22);
  e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(files.length, 8); e.writeUInt16LE(files.length, 10); e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(off, 16);
  return Buffer.concat([...parts, cd, e]);
}
function xlsx(rows, sheet) {
  const col = (i) => { let n = i + 1, s = ''; while (n) { s = String.fromCharCode(65 + (n - 1) % 26) + s; n = Math.floor((n - 1) / 26); } return s; };
  const hi = rows.findIndex(r => r.length > 1);
  const w = (rows[hi] || []).map((_, i) => Math.min(40, Math.max(8, ...rows.map(r => String(r[i] ?? '').length + 2))));
  const cell = (v, ref, bold) => {
    if (v == null || v === '') return '';
    if (typeof v === 'number') return `<c r="${ref}"${bold ? ' s="1"' : ''}><v>${v}</v></c>`;
    return `<c r="${ref}" t="inlineStr"${bold ? ' s="1"' : ''}><is><t xml:space="preserve">${xesc(v)}</t></is></c>`;
  };
  const data = rows.map((r, y) => `<row r="${y + 1}">${r.map((v, x) => cell(v, col(x) + (y + 1), y === hi)).join('')}</row>`).join('');
  const ws = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0">${hi >= 0 ? `<pane ySplit="${hi + 1}" topLeftCell="A${hi + 2}" activePane="bottomLeft" state="frozen"/>` : ''}</sheetView></sheetViews><cols>${w.map((x, i) => `<col min="${i + 1}" max="${i + 1}" width="${x}" customWidth="1"/>`).join('')}</cols><sheetData>${data}</sheetData></worksheet>`;
  const nm = xesc(String(sheet || 'X-GYM').slice(0, 31));
  return zipStore([
    ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>'],
    ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
    ['xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${nm}" sheetId="1" r:id="rId1"/></sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'],
    ['xl/styles.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf xfId="0"/><xf fontId="1" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'],
    ['xl/worksheets/sheet1.xml', ws],
  ]);
}
const vline = (v) => String(v ?? '').replace(/\\/g, '\\\\').replace(/[,;]/g, (m) => '\\' + m).replace(/\r?\n/g, '\\n');
const vcf = (list) => list.map(c => ['BEGIN:VCARD', 'VERSION:3.0', `N:${vline(c.last_name)};${vline(c.first_name)};;;`, `FN:${vline(clientName(c))}`, 'ORG:X-GYM', c.phone ? `TEL;TYPE=CELL:${String(c.phone).replace(/[^\d+]/g, '')}` : '', c.birthday ? `BDAY:${c.birthday}` : '', `NOTE:X-GYM № ${c.id}`, 'END:VCARD'].filter(Boolean).join('\r\n')).join('\r\n') + '\r\n';
const csv = (rows) => '﻿' + rows.map(r => r.map(v => { const s = v == null ? '' : String(v); return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(';')).join('\r\n');
A('GET', '/api/admin/export/:what', 'export', ({ params, query, admin }) => {
  const from = /^\d{4}-\d{2}-\d{2}$/.test(query.from || '') ? query.from : addDays(today(), -365);
  const to = /^\d{4}-\d{2}-\d{2}$/.test(query.to || '') ? query.to : today();
  let rows, name, vcards = null;
  switch (params.what) {
    case 'clients':
      name = 'clanovi';
      {
        const L = listClients(query), pn = Object.fromEntries(qa('SELECT id, name_sr FROM plans').map(p => [p.id, p.name_sr]));
        const ST = { active: 'aktivna', expiring: 'ističe', expired: 'istekla', none: 'nema članarine', future: 'počinje', frozen: 'zamrznuta' };
        rows = [['Br. člana', 'Ime', 'Prezime', 'Telefon', 'Datum rođenja', 'Adresa', 'Članarina', 'Od', 'Do', 'Status', 'Poslednji dolazak', 'Registrovan', 'Stara kartica'],
          ...L.rows.map(c => [c.id, c.first_name, c.last_name, c.phone, c.birthday, c.address, pn[c.plan_id] || '', c.start_date, c.end_date, ST[L.stOf(c)] || '', (L.lastVisit[c.id] || '').slice(0, 10), c.created_at.slice(0, 10), c.card_no])];
        vcards = L.rows;
      }
      break;
    case 'payments':
      name = 'uplate';
      const sh = shiftFinder();
      rows = [['Datum', 'Br. člana', 'Član', 'Telefon', 'Paket', 'Iznos (din)', 'Puna cena', 'Od', 'Do', 'Administrator'],
        ...qa("SELECT p.*, c.first_name, c.last_name, c.phone, pl.name_sr, a.name admin_name FROM payments p LEFT JOIN clients c ON c.id = p.client_id LEFT JOIN plans pl ON pl.id = p.plan_id LEFT JOIN admins a ON a.id = p.admin_id WHERE substr(p.created_at, 1, 10) BETWEEN ? AND ?" + (query.only === 'fee' ? " AND p.kind != 'single'" : '') + ' ORDER BY p.created_at', from, to)
          .map(p => [p.created_at, p.client_id || '', p.client_id ? clientName(p) : (p.note || 'Gost'), p.phone, p.kind === 'part' ? `Dug: ${p.name_sr || 'članarina'}` : p.name_sr, p.amount, p.due, p.start_date, p.end_date, sh.worker(p.created_at) || p.admin_name])];
      break;
    case 'visits':
      name = 'dolasci';
      rows = [['Br. člana', 'Član', 'Ulaz', 'Izlaz', 'Minuta', 'Izvor', 'Ključevi', 'Automatski zatvoreno'],
        ...qa("SELECT v.*, c.first_name, c.last_name FROM visits v LEFT JOIN clients c ON c.id = v.client_id WHERE v.status = 'in' AND substr(v.checkin_at, 1, 10) BETWEEN ? AND ? ORDER BY v.checkin_at", from, to)
          .map(v => [v.client_id || '', v.client_id ? clientName(v) : v.guest_name, v.checkin_at, v.checkout_at, v.checkout_at ? minutesBetween(v.checkin_at, v.checkout_at) : '', v.source === 'door' ? 'QR' : 'administrator', keysOf(v).map(k => (k[0] === 'F' ? 'Ž' : 'M') + k.slice(1)).join(', '), v.auto_closed ? 'da' : ''])];
      break;
    case 'bar':
      name = 'mini-bar';
      {
        const it = qa("SELECT s.created_at, s.method, s.note, s.buyer, s.client_id, c.first_name, c.last_name, p.name, i.qty, i.price, a.name admin_name FROM sale_items i JOIN sales s ON s.id = i.sale_id JOIN products p ON p.id = i.product_id LEFT JOIN admins a ON a.id = s.admin_id LEFT JOIN clients c ON c.id = s.client_id WHERE substr(s.created_at, 1, 10) BETWEEN ? AND ? ORDER BY s.created_at", from, to), sh = shiftFinder();
        it.forEach(x => { x.admin_name = sh.worker(x.created_at) || x.admin_name; });
        rows = [[`Mini-bar · ${from} – ${to}`], [], ['Datum', 'Vreme', 'Artikal', 'Količina', 'Cena', 'Iznos', 'Plaćanje', 'Napomena', 'Administrator', 'Kupac'],
          ...it.map(r => [r.created_at.slice(0, 10), r.created_at.slice(11, 16), r.name, r.qty, r.price, r.qty * r.price, r.method === 'free' ? 'besplatno' : r.method === 'card' ? 'kartica' : r.method === 'debt' ? 'na dug' : 'gotovina', r.note || '', r.admin_name, r.client_id ? `${clientName(r)} #${r.client_id}` : r.buyer || '']),
          [], ['Besplatno (bez naplate)', '', '', it.filter(r => r.method === 'free').reduce((a, r) => a + r.qty, 0), '', 0, '', '', ''],
          ['Ukupno', '', '', it.reduce((a, r) => a + r.qty, 0), '', it.reduce((a, r) => a + r.qty * r.price, 0), '', '', '']];
      }
      break;
    case 'stock':
      name = 'magacin';
      rows = [['Artikal', 'Cena', 'Na stanju', 'Minimum'], ...qa('SELECT * FROM products WHERE active = 1 ORDER BY sort').map(p => [p.name, p.price, p.stock, p.min_stock])];
      break;
    default: fail(404, 'not_found');
  }
  audit(admin.id, 'export', name);
  if (query.fmt === 'json') return { name, rows };
  const base = params.what === 'bar' ? `x-gym_${name}_${from}_${to}` : `x-gym_${name}_${today()}`;
  if (query.fmt === 'xlsx') return { __download: { name: base + '.xlsx', type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', body: xlsx(rows, name) } };
  if (query.fmt === 'jsonfile') {
    const [head, ...body] = rows;
    return { __download: { name: base + '.json', type: 'application/json; charset=utf-8', body: JSON.stringify({ export: name, created: nowLocal(), count: body.length, rows: body.map(r => Object.fromEntries(head.map((h, i) => [h, r[i] ?? null]))) }, null, 2) } };
  }
  if (query.fmt === 'vcf' && vcards) return { __download: { name: base + '.vcf', type: 'text/vcard; charset=utf-8', body: vcf(vcards) } };
  return { __download: { name: base + '.csv', type: 'text/csv; charset=utf-8', body: csv(rows) } };
});

A('GET', '/api/admin/admins', 'admins', () => ({
  perms: ALL_PERMS.filter(p => !OWNER_PERMS.includes(p)),
  admins: qa('SELECT id, username, name, role, is_owner, perms, active, created_at FROM admins WHERE deleted = 0 ORDER BY is_owner DESC, id').map(a => ({ ...a, perms: a.is_owner ? ALL_PERMS : JSON.parse(a.perms).filter(p => !OWNER_PERMS.includes(p)), is_owner: !!a.is_owner, active: !!a.active })),
}));
const AUDIT_DAYS = 92;
const pruneAudit = () => run('DELETE FROM audit WHERE created_at < ?', addDays(today(), -AUDIT_DAYS));
pruneAudit();
setInterval(pruneAudit, 3600e3);
A('GET', '/api/admin/audit', 'admins', ({ query }) => {
  const w = Math.max(0, Math.min(20, +query.week || 0)), td = today();
  const mon = addDays(td, -((weekday(td) + 6) % 7) - 7 * w), sun = addDays(mon, 6), limit = addDays(td, -AUDIT_DAYS);
  return {
    week: w, from: mon, to: sun,
    items: qa('SELECT au.*, a.name admin_name FROM audit au LEFT JOIN admins a ON a.id = au.admin_id WHERE au.created_at >= ? AND au.created_at < ? ORDER BY au.id DESC', mon, addDays(sun, 1)),
    more: mon > limit && !!q1('SELECT 1 FROM audit WHERE created_at < ? LIMIT 1', mon),
    prev: { from: addDays(mon, -7), to: addDays(mon, -1) },
  };
});
A('POST', '/api/admin/admins', 'admins', ({ body, admin }) => {
  const username = String(body.username || '').trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,30}$/.test(username)) fail(400, 'username_invalid');
  if (String(body.password || '').length < 6) fail(400, 'password_short');
  if (q1('SELECT id FROM admins WHERE username = ?', username)) fail(409, 'username_taken');
  const h = hashPassword(String(body.password));
  const perms = (body.perms || []).filter(p => ALL_PERMS.includes(p) && p !== 'admins' && !OWNER_PERMS.includes(p));
  const id = run('INSERT INTO admins(username, name, role, pass_hash, pass_salt, perms, created_at) VALUES(?,?,?,?,?,?,?)', username, String(body.name || username).trim(), String(body.role || '').trim(), h.hash, h.salt, JSON.stringify(perms), nowLocal()).lastInsertRowid;
  audit(admin.id, 'admin.create', String(body.name || username));
  return { id };
});
A('PUT', '/api/admin/admins/:id', 'admins', ({ params, body, admin }) => {
  const a = q1('SELECT * FROM admins WHERE id = ?', +params.id);
  if (!a) fail(404, 'not_found');
  if (a.is_owner && (body.active === false)) fail(400, 'owner_locked');
  if (a.is_owner && !admin.is_owner && (body.name !== undefined || body.role !== undefined || body.password)) fail(403, 'forbidden');
  if (body.name !== undefined && !String(body.name).trim()) fail(400, 'name_required');
  const perms = body.perms ? body.perms.filter(p => ALL_PERMS.includes(p) && !OWNER_PERMS.includes(p)) : JSON.parse(a.perms);
  run('UPDATE admins SET name = ?, role = ?, perms = ?, active = ? WHERE id = ?', String(body.name ?? a.name).trim().slice(0, 60), String(body.role ?? a.role).trim().slice(0, 60), JSON.stringify(perms), body.active === undefined ? a.active : (body.active ? 1 : 0), a.id);
  if (body.password) { if (String(body.password).length < 6) fail(400, 'password_short'); const h = hashPassword(String(body.password)); run('UPDATE admins SET pass_hash = ?, pass_salt = ? WHERE id = ?', h.hash, h.salt, a.id); }
  if (body.active === false) run('UPDATE admins SET sess_ver = sess_ver + 1 WHERE id = ?', a.id);
  audit(admin.id, 'admin.update', `${a.name}${body.perms ? ' · prava' : ''}${body.password ? ' · lozinka' : ''}${body.active === false ? ' · isključen' : ''}`);
  return { ok: true };
});

A('DELETE', '/api/admin/admins/:id', 'admins', ({ params, admin }) => {
  if (!admin.is_owner) fail(403, 'forbidden');
  const a = q1('SELECT * FROM admins WHERE id = ? AND deleted = 0', +params.id);
  if (!a) fail(404, 'not_found');
  if (a.is_owner || a.id === admin.id) fail(400, 'owner_locked');
  tx(() => {
    run("UPDATE admins SET deleted = 1, active = 0, username = ? WHERE id = ?", `${a.username}#del${a.id}`, a.id);
    run('UPDATE admins SET sess_ver = sess_ver + 1 WHERE id = ?', a.id);
    audit(admin.id, 'admin.delete', a.name);
  });
  return { ok: true };
});

A('POST', '/api/admin/clients/import', 'clients', ({ body, admin }) => {
  if (!can(admin, 'export')) fail(403, 'forbidden');
  const rows = Array.isArray(body.rows) ? body.rows.slice(0, 20000) : [];
  const dry = !!body.dry;
  if (!admin.is_owner && rows.some(r => String(r.end_date || r.start_date || '').trim())) fail(403, 'term_owner');
  const plans = qa("SELECT * FROM plans WHERE kind = 'membership'");
  const known = new Set(qa('SELECT phone FROM clients').map(c => normPhone(c.phone)));
  const seen = new Set();
  const res = { total: rows.length, added: 0, dup: 0, bad: 0, errors: [] };
  const dateOf = (v) => {
    v = String(v || '').trim(); if (!v) return null;
    let m = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/); if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
    m = v.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})/); if (m) { const y = m[3].length === 2 ? (+m[3] > 40 ? '19' : '20') + m[3] : m[3]; return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; }
    return null;
  };
  const work = () => rows.forEach((r, i) => {
    let first = String(r.first_name || '').trim(), last = String(r.last_name || '').trim();
    if (!last && first.includes(' ') && !r.last_name) { const p = first.split(/\s+/); first = p.shift(); last = p.join(' '); }
    const phone = String(r.phone || '').trim(), np = normPhone(phone);
    if (!first || np.length < 6) { res.bad++; if (res.errors.length < 30) res.errors.push({ row: i + 2, reason: !first ? 'name' : 'phone' }); return; }
    if (known.has(np) || seen.has(np)) { res.dup++; return; }
    seen.add(np); res.added++;
    if (dry) return;
    const end = dateOf(r.end_date), start = dateOf(r.start_date);
    const plan = r.plan ? plans.find(p => [p.name_sr, p.name_ru, p.name_en].some(n => n && n.toLowerCase() === String(r.plan).trim().toLowerCase())) || (/^(комбо|kombo|combo)\s*3\s*\+\s*1$/i.test(String(r.plan).trim()) ? plans.find(p => p.code === 'k') : /^(годовой|godi[sš]nja|yearly)$/i.test(String(r.plan).trim()) ? plans.find(p => p.code === 'g') : null) : null;
    run(`INSERT INTO clients(id, first_name, last_name, phone, birthday, address, note, consent_data, consent_bday, lang, card_no, plan_id, start_date, end_date, created_at, created_by)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, nextClientId(), first, last || null, phone, dateOf(r.birthday), String(r.address || '').trim() || null, String(r.note || '').trim() || null,
      1, 1, 'sr', String(r.card_no || '').trim() || null, plan ? plan.id : null, end ? (start || null) : null, end, nowLocal(), admin.id);
  });
  if (dry) work(); else tx(work);
  if (!dry && res.added) audit(admin.id, 'client.import', `${res.added} / ${res.total}`);
  return res;
});

A('GET', '/api/admin/settings', 'settings', () => ({ special_days: specialDays().filter(x => x.date >= addDays(today(), -1)).sort((a, b) => a.date.localeCompare(b.date)), hours: getSetting(db, 'hours'), door: getSetting(db, 'door'), gym: getSetting(db, 'gym'), plans: qa('SELECT * FROM plans ORDER BY sort') }));
const GAL_DEF = [['g16', 1], ['g15', 2], ['g10', 4], ['g6', 6], ['g7', 3], ['g14', 1], ['g5', 5], ['g3', 2], ['g11', 1], ['g9', 4], ['g1', 3], ['g20', 1], ['g13', 2], ['g12', 1], ['g2', 1], ['g8', 2], ['g17', 6]].map(([id, cat]) => ({ id, cat }));
const GAL_DIR = path.join(DATA, 'gallery'), GAL_MAX = 80;
const galList = () => { const g = getSetting(db, 'gallery'); return Array.isArray(g) ? g : GAL_DEF; };
const galSrc = (x) => x.up ? `/gallery/${x.id}.jpg` : `/shared/img/${x.id}.jpg`;
const galDto = () => galList().map(x => ({ id: x.id, src: galSrc(x), cat: x.cat, text: { ru: x.ru || '', sr: x.sr || '', en: x.en || '' } }));
const galText = (b) => Object.fromEntries(['ru', 'sr', 'en'].map(k => [k, String(b[k] || '').trim().slice(0, 60)]).filter(x => x[1]));
const galCat = (v) => Math.min(6, Math.max(1, Math.round(+v) || 1));
const galSave = (list, admin, what) => { setSetting(db, 'gallery', list); if (what) audit(admin.id, 'settings.gallery', what); broadcast('settings', {}); return { list: galDto(), missing: GAL_DEF.filter(d => !list.some(x => x.id === d.id)).length, max: GAL_MAX }; };
A('GET', '/api/admin/gallery', 'gallery', () => { const l = galList(); return { list: galDto(), missing: GAL_DEF.filter(d => !l.some(x => x.id === d.id)).length, max: GAL_MAX }; });
A('POST', '/api/admin/gallery', 'gallery', ({ body, admin }) => {
  const list = galList();
  if (list.length >= GAL_MAX) fail(400, 'gallery_full');
  const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(String(body.image || '')), buf = m && Buffer.from(m[1], 'base64');
  if (!buf || buf.length < 500 || buf[0] !== 0xff || buf[1] !== 0xd8 || buf[2] !== 0xff) fail(400, 'photo_bad');
  if (buf.length > 3e6) fail(413, 'photo_too_big');
  const id = 'u' + crypto.randomBytes(8).toString('hex');
  fs.mkdirSync(GAL_DIR, { recursive: true });
  fs.writeFileSync(path.join(GAL_DIR, id + '.jpg'), buf);
  return { id, ...galSave([...list, { id, up: 1, cat: galCat(body.cat), ...galText(body) }], admin, 'nova fotografija') };
});
A('POST', '/api/admin/gallery/restore', 'gallery', ({ admin }) => { const l = galList(); return galSave([...l, ...GAL_DEF.filter(d => !l.some(x => x.id === d.id))], admin, 'vraćene početne fotografije'); });
A('PUT', '/api/admin/gallery', 'gallery', ({ body, admin }) => {
  const l = galList(), order = Array.isArray(body.order) ? body.order : [], rk = (x) => { const i = order.indexOf(x.id); return i < 0 ? 1e6 : i; };
  return galSave(l.slice().sort((a, b) => rk(a) - rk(b)), admin);
});
A('PUT', '/api/admin/gallery/:id', 'gallery', ({ params, body, admin }) => {
  const l = galList();
  if (!l.some(x => x.id === params.id)) fail(404, 'not_found');
  return galSave(l.map(x => x.id === params.id ? { id: x.id, ...(x.up ? { up: 1 } : {}), cat: galCat(body.cat), ...galText(body) } : x), admin, 'izmenjen potpis');
});
A('DELETE', '/api/admin/gallery/:id', 'gallery', ({ params, admin }) => {
  const l = galList(), x = l.find(z => z.id === params.id);
  if (!x) fail(404, 'not_found');
  const r = galSave(l.filter(z => z.id !== x.id), admin, 'obrisana fotografija');
  if (x.up) fs.rmSync(path.join(GAL_DIR, x.id + '.jpg'), { force: true });
  return r;
});
A('PUT', '/api/admin/settings', 'settings', ({ body, admin }) => {
  const okT = (t) => /^\d{2}:\d{2}$/.test(t);
  if (body.hours) {
    const h = body.hours;
    if (![...h.weekdays, ...h.weekend].every(okT)) fail(400, 'hours_invalid');
    const oldH = JSON.stringify(getSetting(db, 'hours'));
    setSetting(db, 'hours', { weekdays: h.weekdays, weekend: h.weekend });
    if (oldH !== JSON.stringify({ weekdays: h.weekdays, weekend: h.weekend })) queueSched(true, []);
    audit(admin.id, 'settings.hours', `${h.weekdays.join('–')} / ${h.weekend.join('–')}`);
  }
  if (Array.isArray(body.special_days)) {
    const okD = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d);
    const list = body.special_days.filter(x => okD(x.date)).map(x => ({ date: x.date, closed: !!x.closed, open: okT(x.open) ? x.open : '08:00', close: okT(x.close) ? x.close : '20:00',
      icon: String(x.icon || '').slice(0, 8), preset: String(x.preset || '').slice(0, 20), text: String(x.text || '').trim().slice(0, 120) }));
    const uniq = [...new Map(list.map(x => [x.date, x])).values()].sort((a, b) => a.date.localeCompare(b.date));
    const before = JSON.stringify(specialDays());
    const oldM = new Map(specialDays().map(x => [x.date, JSON.stringify(x)])), newM = new Map(uniq.map(x => [x.date, JSON.stringify(x)])), td0 = today();
    const changed = [...new Set([...oldM.keys(), ...newM.keys()])].filter(d => d >= td0 && d <= addDays(td0, 60) && oldM.get(d) !== newM.get(d));
    setSetting(db, 'special_days', uniq);
    if (changed.length) queueSched(false, changed);
    if (before !== JSON.stringify(uniq)) audit(admin.id, 'settings.special', uniq.map(x => `${x.date} ${x.closed ? 'zatvoreno' : x.open + '–' + x.close}`).join(', ') || '—');
  }
  if (body.door && ['static', 'rotating', 'both'].includes(body.door.mode)) setSetting(db, 'door', { ...getSetting(db, 'door'), mode: body.door.mode });
  if (body.gym) { const g = getSetting(db, 'gym'); setSetting(db, 'gym', { ...g, phone: String(body.gym.phone ?? g.phone) }); }
  for (const p of body.plans || []) {
    const old = q1('SELECT * FROM plans WHERE id = ?', +p.id);
    if (!old || !(+p.price > 0)) continue;
    run('UPDATE plans SET price = ?, days = ?, active = ? WHERE id = ?', Math.round(+p.price), Math.max(1, Math.round(+p.days || old.days)), p.active === false ? 0 : 1, old.id);
    if (old.price !== Math.round(+p.price) || old.days !== Math.round(+p.days || old.days)) audit(admin.id, 'settings.price', `${old.name_sr}: ${fmtDin(old.price)} → ${fmtDin(Math.round(+p.price))}`);
  }
  broadcast('settings', {});
  return { ok: true };
});

const MIME = { '.txt': 'text/plain; charset=utf-8', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };
function serveStatic(req, res, pathname) {
  let p = decodeURIComponent(pathname);
  if (p === '/' + ADMIN_PATH) { res.writeHead(301, { Location: p + '/' }).end(); return; }
  if (p.startsWith('/' + ADMIN_PATH + '/')) p = '/admin/' + p.slice(ADMIN_PATH.length + 2);
  else if (ADMIN_PATH !== 'admin' && /^\/admin(\/|$)/.test(p)) p = '/site/404';
  const gm = /^\/gallery\/(u[0-9a-f]{16}\.jpg)$/.exec(p);
  if (gm) {
    fs.stat(path.join(GAL_DIR, gm[1]), (err, st) => {
      if (err || !st.isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('404'); return; }
      res.writeHead(200, { 'X-Robots-Tag': 'noindex, nofollow', 'Content-Type': 'image/jpeg', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'public, max-age=86400' });
      fs.createReadStream(path.join(GAL_DIR, gm[1])).pipe(res);
    });
    return;
  }
  if (p === '/' || p === '') p = '/site/index.html';
  else if (/^\/(admin|app)\/?$/.test(p)) p = p.replace(/\/?$/, '/index.html');
  else if (!/^\/(site|admin|app|shared|vendor)\//.test(p)) p = '/site' + p;
  const file = path.normalize(path.join(PUB, p));
  if (!file.startsWith(PUB)) { res.writeHead(403).end(); return; }
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('404'); return; }
    const ext = path.extname(file);
    res.writeHead(200, { 'X-Robots-Tag': 'noindex, nofollow', 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': /\.(jpg|png|svg|webp|woff2)$/.test(ext) ? 'public, max-age=86400' : 'no-cache' });
    fs.createReadStream(file).pipe(res);
  });
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > 5e6) { reject(new HttpError(413, 'too_big')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { if (!chunks.length) return resolve({}); try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch { reject(new HttpError(400, 'bad_json')); } });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  { const ip = (req.socket.remoteAddress || '').replace('::ffff:', ''); if (ip && ip !== '127.0.0.1' && ip !== '::1' && !/\.(js|css|png|jpe?g|svg|webp|woff2?|ico)(\?|$)/.test(req.url)) console.log(`[net] ${ip} ${req.method} ${req.url.split('?')[0]} · ${(req.headers['user-agent'] || '').match(/iPhone|iPad|Android|Macintosh|Windows/)?.[0] || '?'}`); }
  const url = new URL(req.url, 'http://x');
  if (!url.pathname.startsWith('/api/')) return serveStatic(req, res, url.pathname);
  try {
    const r = routes.find(r => r.method === req.method && r.re.test(url.pathname));
    if (!r) fail(404, 'not_found');
    const m = r.re.exec(url.pathname);
    const ctx = { req, res, query: Object.fromEntries(url.searchParams), params: Object.fromEntries(r.keys.map((k, i) => [k, m[i + 1]])) };
    if (req.method !== 'GET' && req.method !== 'DELETE') ctx.body = await readBody(req); else ctx.body = {};
    if (r.admin) {
      ctx.admin = adminFromReq(req);
      if (!ctx.admin) fail(401, 'auth_required');
      if (r.perm) need(ctx.admin, r.perm);
      if (req.method !== 'GET' && req.headers['x-requested-with'] !== 'xgym') fail(403, 'csrf');
    }
    if (r.client) { ctx.client = clientFromReq(req); if (!ctx.client) fail(401, 'auth_required'); }
    const out = await r.handler(ctx);
    if (out?.__handled) return;
    if (out?.__file) {
      if (!fs.existsSync(out.__file)) fail(404, 'not_found');
      res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=60' });
      return fs.createReadStream(out.__file).pipe(res);
    }
    if (out?.__download) {
      res.writeHead(200, { 'Content-Type': out.__download.type, 'Content-Disposition': `attachment; filename="${out.__download.name}"` });
      return res.end(out.__download.body);
    }
    const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
    if (out?.__cookie) { headers['Set-Cookie'] = out.__cookie; delete out.__cookie; }
    res.writeHead(200, headers).end(JSON.stringify(out));
  } catch (e) {
    const status = e.status || 500;
    if (status === 500) console.error(e);
    if (!res.headersSent) res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: e.code || 'server_error', message: e.message, ...(e.data ? { data: e.data } : {}) }));
  }
});

const BACKUPS = path.join(DATA, 'backups');
function dailyBackup() {
  const f = path.join(BACKUPS, `xgym-${today()}.db`);
  if (fs.existsSync(f)) return;
  try {
    fs.mkdirSync(BACKUPS, { recursive: true });
    db.exec(`VACUUM INTO '${f.replace(/'/g, "''")}'`);
    const keep = +process.env.BACKUP_DAYS || 14;
    const all = fs.readdirSync(BACKUPS).filter(x => /^xgym-\d{4}-\d{2}-\d{2}\.db$/.test(x)).sort();
    for (const x of all.slice(0, Math.max(0, all.length - keep))) fs.rmSync(path.join(BACKUPS, x));
    console.log(`[backup] ${f}`);
  } catch (e) { console.error('[backup] failed:', e.message); }
}
if (process.env.XGYM_PROD) { setTimeout(dailyBackup, 30000).unref?.(); setInterval(dailyBackup, 3600000).unref?.(); }

server.listen(PORT, () => {
  const lan = Object.values(os.networkInterfaces()).flat().find(i => i && i.family === 'IPv4' && !i.internal)?.address;
  console.log(`X-GYM · http://localhost:${PORT}  site: /  admin: /${ADMIN_PATH}/  app: /app/`);
  if (lan) console.log(`LAN: http://${lan}:${PORT}`);
  if (PUBLIC_URL) console.log(`PUBLIC_URL: ${PUBLIC_URL}`);
});
