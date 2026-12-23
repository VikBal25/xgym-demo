import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { nowLocal, today, addDays, planEnd, hashPassword } from './util.js';

export const ALL_PERMS = ['checkin', 'clients', 'clients_delete', 'payments', 'term', 'payments_fix', 'payments_dates', 'payments_edit', 'bar_sell', 'bar_manage', 'stats', 'export', 'settings', 'gallery', 'admins'];

const SCHEMA = `
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS admins (
  id INTEGER PRIMARY KEY, username TEXT UNIQUE NOT NULL, name TEXT NOT NULL, role TEXT NOT NULL DEFAULT '',
  pass_hash TEXT NOT NULL, pass_salt TEXT NOT NULL, is_owner INTEGER NOT NULL DEFAULT 0,
  perms TEXT NOT NULL DEFAULT '[]', active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, admin_id INTEGER NOT NULL, expires_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS plans (
  id INTEGER PRIMARY KEY, code TEXT UNIQUE NOT NULL, kind TEXT NOT NULL DEFAULT 'membership',
  name_ru TEXT, name_sr TEXT, name_en TEXT, desc_ru TEXT, desc_sr TEXT, desc_en TEXT,
  tag_ru TEXT, tag_sr TEXT, tag_en TEXT, style TEXT DEFAULT '',
  price INTEGER NOT NULL, days INTEGER NOT NULL, sort INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS clients (
  id INTEGER PRIMARY KEY, first_name TEXT NOT NULL, last_name TEXT, phone TEXT NOT NULL, birthday TEXT,
  address TEXT, note TEXT, gender TEXT, has_photo INTEGER NOT NULL DEFAULT 0,
  consent_data INTEGER NOT NULL DEFAULT 0, consent_bday INTEGER NOT NULL DEFAULT 1,
  plan_id INTEGER, start_date TEXT, end_date TEXT, card_no TEXT, lang TEXT DEFAULT 'sr',
  created_at TEXT NOT NULL, created_by INTEGER);
CREATE INDEX IF NOT EXISTS clients_phone ON clients(phone);
CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY, client_id INTEGER, plan_id INTEGER, kind TEXT NOT NULL DEFAULT 'membership',
  amount INTEGER NOT NULL, method TEXT NOT NULL DEFAULT 'cash', start_date TEXT, end_date TEXT,
  created_at TEXT NOT NULL, admin_id INTEGER, note TEXT);
CREATE INDEX IF NOT EXISTS payments_date ON payments(created_at);
CREATE TABLE IF NOT EXISTS visits (
  id INTEGER PRIMARY KEY, client_id INTEGER, guest_name TEXT, status TEXT NOT NULL DEFAULT 'in',
  checkin_at TEXT NOT NULL, checkout_at TEXT, source TEXT NOT NULL DEFAULT 'door', auto_closed INTEGER NOT NULL DEFAULT 0, reason TEXT);
CREATE INDEX IF NOT EXISTS visits_client ON visits(client_id, checkin_at);
CREATE INDEX IF NOT EXISTS visits_date ON visits(checkin_at);
CREATE TABLE IF NOT EXISTS devices (
  token_hash TEXT PRIMARY KEY, client_id INTEGER NOT NULL, created_at TEXT NOT NULL, last_seen TEXT,
  user_agent TEXT, active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS access_codes (
  code TEXT PRIMARY KEY, client_id INTEGER NOT NULL, created_at TEXT NOT NULL, expires_at TEXT NOT NULL,
  used_at TEXT, admin_id INTEGER);
CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, price INTEGER NOT NULL, cost INTEGER NOT NULL DEFAULT 0,
  stock INTEGER NOT NULL DEFAULT 0, min_stock INTEGER NOT NULL DEFAULT 5, active INTEGER NOT NULL DEFAULT 1, sort INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS sales (
  id INTEGER PRIMARY KEY, created_at TEXT NOT NULL, admin_id INTEGER, client_id INTEGER, total INTEGER NOT NULL, method TEXT NOT NULL DEFAULT 'cash');
CREATE TABLE IF NOT EXISTS sale_items (
  sale_id INTEGER NOT NULL, product_id INTEGER NOT NULL, qty INTEGER NOT NULL, price INTEGER NOT NULL, cost INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS stock_moves (
  id INTEGER PRIMARY KEY, product_id INTEGER NOT NULL, qty INTEGER NOT NULL, created_at TEXT NOT NULL, admin_id INTEGER, note TEXT);
CREATE TABLE IF NOT EXISTS audit (
  id INTEGER PRIMARY KEY, created_at TEXT NOT NULL, admin_id INTEGER, action TEXT NOT NULL, details TEXT);
`;

export function openDb(file, { reset = false } = {}) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (reset) for (const f of [file, file + '-wal', file + '-shm']) if (fs.existsSync(f)) fs.rmSync(f);
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  db.exec(SCHEMA);
  const has = db.prepare('SELECT COUNT(*) n FROM plans').get().n;
  if (!has) seed(db);
  womenPlans(db);
  planTags(db);
  planMen(db);
  return db;
}

export const getSetting = (db, key, def = null) => {
  const r = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
  return r ? JSON.parse(r.value) : def;
};
export const setSetting = (db, key, value) =>
  db.prepare('INSERT INTO settings(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, JSON.stringify(value));

function womenPlans(db) {
  if (getSetting(db, 'mig_women')) return;
  const ins = db.prepare(`INSERT OR IGNORE INTO plans(code, kind, name_ru, name_sr, name_en, desc_ru, desc_sr, desc_en, tag_ru, tag_sr, tag_en, style, price, days, sort) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  db.exec('BEGIN');
  ins.run('kf', 'membership', 'Женский 3+1', 'Ženska 3+1', "Women's 3+1", 'Оплатите 3 месяца — четвёртый в подарок', 'Platite 3 meseca — četvrti gratis', 'Pay for 3 months — the 4th is free', 'Для женщин', 'Za žene', 'For women', 'lime', 6000, 120, 4);
  ins.run('gf', 'membership', 'Женский годовой', 'Ženska godišnja', "Women's yearly", 'Целый год тренировок по лучшей цене', 'Cela godina treninga po najboljoj ceni', 'A full year at the best price', 'Для женщин', 'Za žene', 'For women', 'orange', 12000, 365, 6);
  for (const [code, n] of [['m', 1], ['f', 2], ['k', 3], ['g', 5], ['d', 7]]) db.prepare('UPDATE plans SET sort = ? WHERE code = ?').run(n, code);
  setSetting(db, 'mig_women', 1);
  db.exec('COMMIT');
}

function planTags(db) {
  if (getSetting(db, 'mig_tags')) return;
  db.exec('BEGIN');
  db.prepare("UPDATE plans SET style = CASE code WHEN 'kf' THEN 'lime' WHEN 'gf' THEN 'orange' ELSE '' END WHERE style = 'pink'").run();
  db.prepare("UPDATE plans SET tag_ru = 'Для мужчин', tag_sr = 'Za muškarce', tag_en = 'For men' WHERE code IN ('k', 'g')").run();
  setSetting(db, 'mig_tags', 1);
  db.exec('COMMIT');
}

function planMen(db) {
  if (getSetting(db, 'mig_men')) return;
  db.exec('BEGIN');
  for (const [code, col, old, name] of [['k', 'name_ru', 'Комбо 3+1', 'Мужской 3+1'], ['k', 'name_sr', 'Kombo 3+1', 'Muška 3+1'], ['k', 'name_en', 'Combo 3+1', "Men's 3+1"], ['g', 'name_ru', 'Годовой', 'Мужской годовой'], ['g', 'name_sr', 'Godišnja', 'Muška godišnja'], ['g', 'name_en', 'Yearly', "Men's yearly"]]) db.prepare(`UPDATE plans SET ${col} = ? WHERE code = ? AND ${col} = ?`).run(name, code, old);
  setSetting(db, 'mig_men', 1);
  db.exec('COMMIT');
}

function rng(seed) {
  return () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const pw = (env, local) => process.env[env] || (process.env.RENDER ? crypto.randomBytes(18).toString('base64url') : local);
const prodOwner = () => {
  const p = process.env.ADMIN_PASSWORD;
  if (!p || p.length < 8) throw new Error('XGYM_PROD: set ADMIN_PASSWORD (at least 8 characters) for the first start');
  return [{ username: (process.env.ADMIN_USER || 'admin').toLowerCase(), password: p, name: process.env.ADMIN_NAME || 'Administrator', role: 'Glavni administrator', is_owner: 1, perms: ALL_PERMS }];
};
export const DEMO_ADMINS = [
  { username: 'admin', password: pw('ADMIN_PASSWORD', 'xgym-demo'), name: 'Admin', role: 'Glavni administrator', is_owner: 1, perms: ALL_PERMS },
  { username: 'ana', password: pw('ANA_PASSWORD', 'ana-demo'), name: 'Ana S.', role: 'Administrator smene', is_owner: 0, perms: ['checkin', 'clients', 'payments', 'term', 'bar_sell'] },
];

function seed(db) {
  const ADMINS = process.env.XGYM_PROD ? prodOwner() : DEMO_ADMINS;
  const r = rng(2008);
  const pick = (a) => a[Math.floor(r() * a.length)];
  const now = nowLocal();
  const td = today();
  const S = (k, v) => setSetting(db, k, v);
  S('gym', {
    name: 'X-GYM', phone: '065/807-32-72', phone_raw: '+381658073272',
    address_sr: 'Tozin sokak 8, Novi Sad', address_ru: 'Тозин сокак 8, Нови-Сад', address_en: 'Tozin sokak 8, Novi Sad',
    instagram: 'https://www.instagram.com/xgymnovisad/', facebook: 'https://www.facebook.com/xgymnovisad2008',
    maps: 'https://www.google.com/maps/place/X-Gym/@45.2544543,19.806055,17z/data=!4m6!3m5!1s0x475b11c9fba5f5b7:0x805fffc4b6535f77!8m2!3d45.2544543!4d19.806055!16s%2Fg%2F11bwqlcmvm',
    lat: 45.2544543, lng: 19.806055, since: 2008,
  });
  S('hours', { weekdays: ['08:00', '23:00'], weekend: ['08:00', '20:00'] });
  S('special_days', []);
  S('door', { mode: 'both', rotate_sec: 30 });
  S('secret', crypto.randomBytes(24).toString('hex'));
  S('google', { rating: 4.9, count: 274, dist: [258, 10, 4, 2, 0] });
  S('reviews', [
    { name: 'Luka L.', when_sr: 'pre 3 meseca', when_ru: '3 месяца назад', when_en: '3 months ago',
      sr: 'Odlična teretana, sa sjajnom atmosferom i veoma kvalitetnom opremom. Prostor je uredan, prijatan i lepo organizovan, a najveći plus je svakako odnos cene i kvaliteta.',
      ru: 'Отличный зал с прекрасной атмосферой и очень качественным оборудованием. Пространство аккуратное, приятное и хорошо организованное, а главный плюс — соотношение цены и качества.',
      en: 'Great gym with a great atmosphere and high-quality equipment. Clean, pleasant and well organised — and the biggest plus is value for money.' },
    { name: 'Miroslav D.', when_sr: 'pre 2 godine', when_ru: '2 года назад', when_en: '2 years ago',
      sr: 'Odlično mesto za trening u Novom Sadu. Za mene možda najbolja teretana u gradu. Toplo preporučujem.',
      ru: 'Отличное место для тренировок в Нови-Саде. Для меня, пожалуй, лучший зал в городе. Очень рекомендую.',
      en: 'Great place to train in Novi Sad. Maybe the best gym in town for me. Highly recommended.' },
    { name: 'Dijana M.', when_sr: 'pre 2 godine', when_ru: '2 года назад', when_en: '2 years ago',
      sr: 'Sjajna teretana, sve preporuke!', ru: 'Прекрасный зал, всем рекомендую!', en: 'Great gym, highly recommended!' },
  ]);

  const insPlan = db.prepare(`INSERT INTO plans(code, kind, name_ru, name_sr, name_en, desc_ru, desc_sr, desc_en, tag_ru, tag_sr, tag_en, style, price, days, sort)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  insPlan.run('m', 'membership', 'Мужской', 'Muška', "Men's", 'Безлимитное посещение в часы работы зала', 'Neograničeno u radnom vremenu', 'Unlimited during opening hours', '', '', '', '', 2500, 30, 1);
  insPlan.run('f', 'membership', 'Женский', 'Ženska', "Women's", 'Безлимитное посещение в часы работы зала', 'Neograničeno u radnom vremenu', 'Unlimited during opening hours', '', '', '', '', 2000, 30, 2);
  insPlan.run('k', 'membership', 'Мужской 3+1', 'Muška 3+1', "Men's 3+1", 'Оплатите 3 месяца — четвёртый в подарок', 'Platite 3 meseca — četvrti gratis', 'Pay for 3 months — the 4th is free', 'Выгодно', 'Isplativo', 'Best value', 'lime', 7500, 120, 3);
  insPlan.run('d', 'single', 'Разовая тренировка', 'Dnevni trening', 'Day pass', 'Один визит без абонемента', 'Jedan dolazak bez članarine', 'One visit, no membership', '', '', '', '', 300, 1, 4);
  insPlan.run('g', 'membership', 'Мужской годовой', 'Muška godišnja', "Men's yearly", 'Целый год тренировок по лучшей цене', 'Cela godina treninga po najboljoj ceni', 'A full year at the best price', 'Лучшая цена', 'Najbolja cena', 'Best price', 'orange', 16000, 365, 5);
  const plans = Object.fromEntries(db.prepare('SELECT * FROM plans').all().map(p => [p.code, p]));

  const insAdmin = db.prepare('INSERT INTO admins(username, name, role, pass_hash, pass_salt, is_owner, perms, created_at) VALUES(?,?,?,?,?,?,?,?)');
  for (const a of ADMINS) { const h = hashPassword(a.password); insAdmin.run(a.username, a.name, a.role, h.hash, h.salt, a.is_owner, JSON.stringify(a.perms), addDays(td, -40) + ' 09:03:00'); }

  const M = ['Marko', 'Nikola', 'Stefan', 'Luka', 'Milan', 'Nemanja', 'Aleksandar', 'Dušan', 'Filip', 'Vuk', 'Petar', 'Jovan', 'Miloš', 'Uroš', 'Lazar', 'Đorđe', 'Bojan', 'Dejan', 'Igor', 'Vladimir', 'Ognjen', 'Mihajlo', 'Strahinja', 'Andrej'];
  const F = ['Ivana', 'Jelena', 'Milica', 'Tamara', 'Ana', 'Jovana', 'Marija', 'Sara', 'Teodora', 'Katarina', 'Dragana', 'Nina', 'Tijana', 'Sanja', 'Mina', 'Anđela'];
  const L = ['Petrović', 'Jovanović', 'Nikolić', 'Marković', 'Đorđević', 'Stojanović', 'Ilić', 'Pavlović', 'Milić', 'Kovačević', 'Popović', 'Tomić', 'Savić', 'Lukić', 'Mitrović', 'Simić', 'Radović', 'Babić', 'Kostić', 'Vasić', 'Todorović', 'Stanković'];
  const insClient = db.prepare(`INSERT INTO clients(first_name, last_name, phone, birthday, gender, consent_data, consent_bday, plan_id, start_date, end_date, card_no, lang, created_at, created_by)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,1)`);
  const insPay = db.prepare('INSERT INTO payments(client_id, plan_id, kind, amount, method, start_date, end_date, created_at, admin_id) VALUES(?,?,?,?,?,?,?,?,?)');
  const insVisit = db.prepare('INSERT INTO visits(client_id, guest_name, status, checkin_at, checkout_at, source, auto_closed) VALUES(?,?,?,?,?,?,?)');
  const hm = (h, m) => String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') + ':00';
  const nowHour = +now.slice(11, 13), nowMin = +now.slice(14, 16);

  if (process.env.XGYM_PROD) return;
  db.exec('BEGIN');
  const N = 11;
  for (let i = 0; i < N; i++) {
    const female = r() < 0.38;
    const first = female ? pick(F) : pick(M);
    const last = r() < 0.85 ? pick(L) : null;
    const dd = (n) => String(Math.floor(r() * 10 ** n)).padStart(n, '0');
    const phone = '06' + pick(['0', '1', '2', '3', '4', '5', '6', '9']) + ' ' + dd(3) + ' ' + dd(2) + ' ' + dd(2);
    let bday = `${1975 + Math.floor(r() * 32)}-${String(1 + Math.floor(r() * 12)).padStart(2, '0')}-${String(1 + Math.floor(r() * 28)).padStart(2, '0')}`;
    if (i < 2) bday = (1990 + i * 7) + td.slice(4);
    else if (i < 5) bday = (1995 + i) + addDays(td, i).slice(4);
    const code = female ? (r() < 0.8 ? 'f' : pick(['k', 'g'])) : (r() < 0.78 ? 'm' : pick(['k', 'k', 'g']));
    const plan = plans[code];
    const createdDaysAgo = i < 2 ? Math.floor(r() * 25) : 60 + Math.floor(r() * 360);
    const created = addDays(td, -createdDaysAgo);
    let start = created, end = null, lastEnd = null;
    r(); const fate = i < 7 ? 0.3 : i < 9 ? 0.75 : 0.9;
    let guard = 0;
    while (guard++ < 30) {
      const p = guard === 1 ? plan : (r() < 0.85 ? plan : plans[female ? 'f' : 'm']);
      end = planEnd(start, p.days);
      insPay.run(i + 1, p.id, 'membership', p.price, r() < 0.75 ? 'cash' : 'card', start, end, start + ' ' + hm(9 + Math.floor(r() * 12), Math.floor(r() * 60)), r() < 0.7 ? 1 : 2);
      lastEnd = end;
      if (end >= td) break;
      const next = addDays(end, 1 + (r() < 0.25 ? Math.floor(r() * 20) : 0));
      if (next > td) break;
      if (fate > 0.8 && addDays(end, 40) > td) break;
      start = next;
    }
    if (fate > 0.68 && fate <= 0.8 && lastEnd >= td) {
      lastEnd = addDays(td, Math.floor(r() * 7));
      db.prepare('UPDATE payments SET end_date = ? WHERE id = (SELECT MAX(id) FROM payments WHERE client_id = ?)').run(lastEnd, i + 1);
    }
    const firstStart = db.prepare('SELECT MIN(start_date) s FROM payments WHERE client_id = ?').get(i + 1)?.s || created;
    const lastPay = db.prepare('SELECT * FROM payments WHERE client_id = ? ORDER BY id DESC LIMIT 1').get(i + 1);
    insClient.run(first, last, phone, bday, female ? 'f' : 'm', 1, r() < 0.9 ? 1 : 0, lastPay.plan_id, lastPay.start_date, lastPay.end_date,
      r() < 0.6 ? String(10000 + Math.floor(r() * 89999)) : null, r() < 0.15 ? 'ru' : 'sr', created + ' ' + hm(10, 0));
    const perWeek = 1.5 + r() * 3;
    const prefH = 7 + Math.floor(r() * 13);
    for (let d = 200; d >= 0; d--) {
      const day = addDays(td, -d);
      if (day < firstStart) continue;
      const pay = db.prepare('SELECT 1 FROM payments WHERE client_id = ? AND start_date <= ? AND end_date >= ?').get(i + 1, day, day);
      if (!pay) continue;
      if (r() > perWeek / 7) continue;
      const wd = new Date(day + 'T12:00:00Z').getUTCDay();
      const closeH = (wd === 0 || wd === 6) ? 20 : 23;
      let h = Math.min(closeH - 2, Math.max(8, prefH + Math.floor((r() - 0.5) * 4)));
      const m = Math.floor(r() * 60), dur = 45 + Math.floor(r() * 75);
      if (d === 0) {
        if (h > nowHour || (h === nowHour && m > nowMin)) continue;
        const inMin = (nowHour - h) * 60 + (nowMin - m);
        if (inMin < dur) { insVisit.run(i + 1, null, 'in', `${day} ${hm(h, m)}`, null, 'door', 0); continue; }
      }
      const outT = h * 60 + m + dur;
      const out = outT >= closeH * 60 ? hm(closeH, 0) : hm(Math.floor(outT / 60), outT % 60);
      insVisit.run(i + 1, null, 'in', `${day} ${hm(h, m)}`, `${day} ${out}`, r() < 0.93 ? 'door' : 'admin', outT >= closeH * 60 ? 1 : 0);
    }
  }
  for (let d = 200; d >= 1; d--) if (r() < 0.35) {
    const day = addDays(td, -d), h = 10 + Math.floor(r() * 9);
    insPay.run(null, plans.d.id, 'single', 300, 'cash', day, day, `${day} ${hm(h, 5)}`, 1);
    insVisit.run(null, pick(['Gost', 'Gost — turista', 'Gost — prijatelj člana']), 'in', `${day} ${hm(h, 5)}`, `${day} ${hm(h + 1, 20)}`, 'admin', 0);
  }

  const insProd = db.prepare('INSERT INTO products(name, price, cost, stock, min_stock, sort) VALUES(?,?,?,?,?,?)');
  const prods = [['Voda 0,5 l', 100, 45, 46, 12], ['Voda 1,5 l', 150, 70, 18, 6], ['Proteinska čokoladica', 250, 150, 22, 8], ['Energetsko piće', 200, 110, 4, 6],
    ['Izotonični napitak', 220, 120, 15, 6], ['Protein šejk', 350, 180, 9, 5], ['Kafa', 120, 40, 60, 10], ['Banana', 60, 30, 11, 5]];
  prods.forEach((p, k) => insProd.run(...p, k + 1));
  const insSale = db.prepare('INSERT INTO sales(created_at, admin_id, client_id, total, method) VALUES(?,?,?,?,?)');
  const insItem = db.prepare('INSERT INTO sale_items(sale_id, product_id, qty, price, cost) VALUES(?,?,?,?,?)');
  for (let d = 365; d >= 0; d--) {
    const day = addDays(td, -d), n = Math.floor(r() * 4);
    for (let k = 0; k < n; k++) {
      const h = 9 + Math.floor(r() * 12);
      if (d === 0 && h > nowHour) continue;
      const items = [];
      const cnt = 1 + Math.floor(r() * 2);
      for (let j = 0; j < cnt; j++) { const p = prods[Math.floor(r() * prods.length)]; items.push({ id: prods.indexOf(p) + 1, qty: 1 + (r() < 0.2 ? 1 : 0), price: p[1], cost: p[2] }); }
      const total = items.reduce((s, x) => s + x.qty * x.price, 0);
      const sid = insSale.run(`${day} ${hm(h, Math.floor(r() * 60))}`, r() < 0.6 ? 1 : 2, r() < 0.3 ? 1 + Math.floor(r() * N) : null, total, r() < 0.85 ? 'cash' : 'card').lastInsertRowid;
      items.forEach(x => insItem.run(sid, x.id, x.qty, x.price, x.cost));
    }
  }
  for (let c = 1; c <= N; c++) for (let k = 0; k < 2; k++) {
    const day = addDays(td, -(1 + Math.floor(r() * 10)));
    const i1 = Math.floor(r() * prods.length), i2 = (i1 + 1 + Math.floor(r() * (prods.length - 1))) % prods.length, p1 = prods[i1], p2 = prods[i2];
    const sid = insSale.run(`${day} ${hm(17 + Math.floor(r() * 3), Math.floor(r() * 60))}`, 1, c, p1[1] + p2[1], 'cash').lastInsertRowid;
    insItem.run(sid, prods.indexOf(p1) + 1, 1, p1[1], p1[2]); insItem.run(sid, prods.indexOf(p2) + 1, 1, p2[1], p2[2]);
  }
  const insAudit = db.prepare('INSERT INTO audit(created_at, admin_id, action, details) VALUES(?,?,?,?)');
  insAudit.run(addDays(td, -40) + ' 09:03:00', 1, 'admin.create', 'Ana S.');
  insAudit.run(addDays(td, -2) + ' 21:12:00', 2, 'bar.stock', 'Voda 0,5 l · +48');
  insAudit.run(addDays(td, -1) + ' 18:05:00', 2, 'payment.create', 'Tamara M. · 2.000 din');
  insAudit.run(addDays(td, -1) + ' 19:40:00', 2, 'client.term', 'Marko P. · +14 (bolest)');
  db.exec('COMMIT');
}
