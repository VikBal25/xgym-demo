// Общие помощники: время по Белграду, пароли, токены.
import crypto from 'node:crypto';

export const TZ = 'Europe/Belgrade';
const fmt = new Intl.DateTimeFormat('sv-SE', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });

/** Текущее местное время зала: 'YYYY-MM-DD HH:MM:SS' */
export const nowLocal = (d = new Date()) => fmt.format(d).replace(',', '').replace('T', ' ');
export const today = () => nowLocal().slice(0, 10);
export function addDays(date, n) {
  const d = new Date(date.slice(0, 10) + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export const daysBetween = (a, b) => Math.round((Date.parse(b.slice(0, 10) + 'T12:00:00Z') - Date.parse(a.slice(0, 10) + 'T12:00:00Z')) / 86400000);
export const weekday = (date) => new Date(date.slice(0, 10) + 'T12:00:00Z').getUTCDay(); // 0 = воскресенье
/** Минуты между двумя локальными метками 'YYYY-MM-DD HH:MM:SS' */
export const minutesBetween = (a, b) => Math.round((Date.parse(b.replace(' ', 'T') + 'Z') - Date.parse(a.replace(' ', 'T') + 'Z')) / 60000);

export function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  return { salt, hash: crypto.scryptSync(password, salt, 32).toString('hex') };
}
export function checkPassword(password, salt, hash) {
  const h = crypto.scryptSync(password, salt, 32);
  return crypto.timingSafeEqual(h, Buffer.from(hash, 'hex'));
}
export const token = (bytes = 24) => crypto.randomBytes(bytes).toString('base64url');
export const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
/** Короткий код без похожих символов (0/O, 1/l) */
export function shortCode(n = 8) {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const b = crypto.randomBytes(n);
  return Array.from(b, x => abc[x % abc.length]).join('');
}
