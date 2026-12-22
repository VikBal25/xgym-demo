import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const TZ = 'Europe/Belgrade';
const fmt = new Intl.DateTimeFormat('sv-SE', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });

export const nowLocal = (d = new Date()) => fmt.format(d).replace(',', '').replace('T', ' ');
export const today = () => nowLocal().slice(0, 10);
export function addDays(date, n) {
  const d = new Date(date.slice(0, 10) + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export function addMonths(date, n) {
  const [y, m, d] = date.slice(0, 10).split('-').map(Number), last = new Date(Date.UTC(y, m + n, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last), 12)).toISOString().slice(0, 10);
}
export const planMonths = (days) => days === 365 ? 12 : days % 30 === 0 ? days / 30 : 0;
export const planEnd = (start, days) => planMonths(days) ? addMonths(start, planMonths(days)) : addDays(start, days - 1);
export const daysBetween = (a, b) => Math.round((Date.parse(b.slice(0, 10) + 'T12:00:00Z') - Date.parse(a.slice(0, 10) + 'T12:00:00Z')) / 86400000);
export const weekday = (date) => new Date(date.slice(0, 10) + 'T12:00:00Z').getUTCDay();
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
function fileSecret() {
  const dir = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data');
  const f = path.join(dir, '.secret');
  try { const s = fs.readFileSync(f, 'utf8').trim(); if (s.length >= 32) return s; } catch {}
  const s = crypto.randomBytes(32).toString('hex');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(f, s, { mode: 0o600 });
  return s;
}
const SECRET = crypto.createHash('sha256').update(process.env.XGYM_PROD
  ? 'xgym-prod|' + (process.env.SESSION_SECRET || fileSecret())
  : 'xgym|' + (process.env.SESSION_SECRET || process.env.ADMIN_PASSWORD || 'local-demo') + '|' + (process.env.ANA_PASSWORD || '')).digest();
export const derive = (label) => crypto.createHmac('sha256', SECRET).update(label).digest();
export function signToken(data) {
  const body = Buffer.from(JSON.stringify(data)).toString('base64url');
  return body + '.' + crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
}
export function readToken(t) {
  const [body, sig] = String(t || '').split('.');
  if (!body || !sig) return null;
  const want = crypto.createHmac('sha256', SECRET).update(body).digest();
  const got = Buffer.from(sig, 'base64url');
  if (got.length !== want.length || !crypto.timingSafeEqual(got, want)) return null;
  try { return JSON.parse(Buffer.from(body, 'base64url').toString()); } catch { return null; }
}
export function shortCode(n = 8) {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const b = crypto.randomBytes(n);
  return Array.from(b, x => abc[x % abc.length]).join('');
}
