import { ic, $, $$, esc, din as dinR, initials, hm, dmy, api, qrSvg, toast, LOGO, PERSON, hl, roleName } from '/shared/ui.js';
import { VERSION } from '/shared/version.js';
import { T } from './i18n.js';
import { PRESETS, ICONS } from '/shared/special.js';

const L = (ru, sr, en) => (lang === 'sr' ? sr : lang === 'en' ? (en ?? ru) : ru);
let lang = ['ru', 'sr', 'en'].includes(localStorage.xg_admin_lang) ? localStorage.xg_admin_lang : 'ru';
let t = T[lang];
const eurOn = () => S.cur?.cur === 'EUR' && S.cur?.rate > 0;
const din = (n) => { if (!eurOn()) return dinR(n); const v = (n || 0) / S.cur.rate, big = Math.abs(v) >= 1000; const [i, f] = v.toFixed(big ? 0 : 2).split('.'); return i.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + (f ? ',' + f : ''); };
const cu = () => eurOn() ? '€' : 'din';
globalThis.xgCu = cu;
const S = { me: null, info: null, live: false, es: null, pageId: 0, timers: [], accessFor: null, photoVer: Date.now() };
const can = (p) => S.me && (S.me.is_owner || S.me.perms.includes(p));
const root = $('#root');

const avatar = (c, cls = '') => c.has_photo
  ? `<span class="av ${cls}" style="background-image:url(/api/admin/clients/${c.id}/photo?v=${S.photoVer})"></span>`
  : `<span class="av ${cls}">${esc(initials(c.name || `${c.first_name} ${c.last_name || ''}`))}</span>`;
const statusPill = (c) => {
  if (c.freeze?.active) return `<span class="pill frz">${ic('snow', 'ic tiny')}${esc(t.st.frozen(dmy(c.freeze.to).slice(0, 5)))}</span>`;
  if (c.status === 'staff') return `<span class="pill stf">${ic('user', 'ic tiny')}${esc(t.st.staff + (c.staff_role ? ' · ' + roleName(c.staff_role, lang) : ''))}</span>`;
  const cls = { active: 'ok', expiring: 'warn', expired: 'bad', none: 'bad', future: 'frz' }[c.status];
  const txt = c.status === 'active' || c.status === 'expiring' ? `${t.st[c.status]} · ${t.daysLeft(c.days_left)}` : c.status === 'future' ? t.st.future + dmy(c.start_date) : t.st[c.status];
  return `<span class="pill ${cls}">${esc(txt)}</span>`;
};
const planNameById = (id) => { const p = S.info?.plans.find(p => p.id === id); return p ? p.name[lang] || p.name.sr : ''; };
const longDate = (d) => `${+d.slice(8, 10)} ${t.months[+d.slice(5, 7) - 1]}`;
const hms = (s) => { s = Math.max(0, s | 0); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return `${h}:${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
const dur = (m) => m == null ? '—' : (m >= 60 ? `${Math.floor(m / 60)} ${t.vis.h} ${String(m % 60).padStart(2, '0')}` : `${m} ${t.vis.mins}`);
const errMsg = (e) => e.status === 403 ? t.err.forbidden : e.status ? (typeof t.err[e.code] === 'string' ? t.err[e.code] : `${t.err.generic}: ${e.code}`) : t.err.net;
const later = (fn, ms) => { const id = setTimeout(fn, ms); S.timers.push(id); return id; };
const every = (fn, ms) => { const id = setInterval(fn, ms); S.timers.push(id); return id; };
const keySide = (k) => String(k)[0] === 'F' ? 'F' : 'M';
const keyTxt = (k) => (keySide(k) === 'F' ? t.lk.fL : t.lk.mL) + String(k).slice(1);
const keyChip = (k) => `<span class="kc ${keySide(k) === 'F' ? 'f' : 'm'}">${PERSON[keySide(k)]}${esc(String(k).slice(1))}</span>`;
const keyErr = (e) => e.data?.key && ['locker_broken', 'locker_taken', 'locker_invalid', 'locker_dup'].includes(e.code) ? t.lk.errK[e.code](keyTxt(e.data.key)) : errMsg(e);
function localToday() { return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Belgrade' }).format(new Date()); }
let HRS = null;
async function loadHours() { try { HRS = await api('/api/public/info'); } catch {} drawGh(); }
const hMin = (s) => +s.slice(0, 2) * 60 + +s.slice(3, 5);
function hoursOn(d) {
  const sp = (HRS.specials || []).find(x => x.date === d);
  if (sp) return sp.closed ? null : [sp.open, sp.close];
  const wd = new Date(d + 'T12:00:00Z').getUTCDay();
  return (wd === 0 || wd === 6) ? HRS.hours.weekend : HRS.hours.weekdays;
}
const plusDays = (d, n) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
function drawGh() {
  const el = document.getElementById('gh'); if (!el || !HRS?.hours) return;
  const td = localToday(), now = hMin(localNow()), h = hoursOn(td);
  const dur = (m) => m < 60 ? `${m} ${L('мин', 'min', 'min')}` : `${Math.floor(m / 60)} ${L('ч', 'h', 'h')}${m % 60 ? ` ${m % 60} ${L('мин', 'min', 'min')}` : ''}`;
  let cls, main, sub;
  if (h && now >= hMin(h[0]) && now < hMin(h[1])) {
    const left = hMin(h[1]) - now;
    cls = left <= 15 ? 'r' : left <= 60 ? 'o' : 'g';
    main = dur(left);
    sub = `${L('до закрытия', 'do zatvaranja', 'until closing')} · ${h[1]}`;
  } else {
    let when = null;
    if (h && now < hMin(h[0])) when = `${L('сегодня', 'danas', 'today')} ${h[0]}`;
    else for (let i = 1; i <= 14 && !when; i++) { const d = plusDays(td, i), x = hoursOn(d); if (x) when = `${i === 1 ? L('завтра', 'sutra', 'tomorrow') : t.days[new Date(d + 'T12:00:00Z').getUTCDay()].toLowerCase()} ${x[0]}`; }
    cls = 'c'; main = L('Закрыто', 'Zatvoreno', 'Closed');
    sub = when ? `${L('откроется', 'otvara se', 'opens')} ${when}` : '';
  }
  el.hidden = false;
  el.className = `gh ${cls}`;
  el.title = `${L('Время работы сегодня', 'Radno vreme danas', 'Opening hours today')}: ${h ? h.join(' – ') : L('закрыто', 'zatvoreno', 'closed')}`;
  el.innerHTML = `${ic('clock')}<span><b>${main}</b><small>${sub}</small></span>`;
}
function localNow() { return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Belgrade', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date()); }

async function loadNotif() {
  if (!$('#ntb')) return;
  let d; try { d = await api('/api/admin/notifications'); } catch { return; }
  d.low = d.low || []; d.keys = d.keys || [];
  S.nt = d; S.ntLow = d.low.length + d.keys.length; S.ntLast = d.shifts?.[0]?.closed_at || '';
  let seen = ''; try { seen = localStorage.xg_nt_seen || ''; } catch {}
  const fresh = (d.shifts || []).filter(x => x.closed_at > seen).length;
  const n = d.low.length + d.keys.length + fresh;
  $('#nbg').hidden = !n; $('#nbg').textContent = n > 9 ? '9+' : n;
  $('#nbg').classList.toggle('hot', fresh > 0);
  if (!$('#ntm').hidden) drawNotif();
}
function drawNotif() {
  const d = S.nt, m = $('#ntm'); if (!d || !m) return;
  let seen = ''; try { seen = localStorage.xg_nt_seen || ''; } catch {}
  const low = d.low.map(p => `<a class="ni lw ${p.stock <= 0 ? 'out' : 'low'}" href="#/bar"><span class="nic">${ic('box')}</span><span><b>${esc(p.name)}</b><small>${p.stock <= 0 ? t.nt.out : t.nt.left(p.stock, p.min_stock)}</small></span></a>`).join('');
  const ky = d.keys.map(k => `<a class="ni ky" href="#/visits"><span class="nic">${ic('key')}</span><span><b>${t.nt.key(k.keys.map(keyTxt).join(', '))}</b><small>${esc(k.name)} · ${dmy(k.day)}</small></span></a>`).join('');
  const sh = (d.shifts || []).map(s => `<div class="ni sh ${s.closed_at > seen ? 'new' : ''}"><span class="nic">${ic('check')}</span><span><b>${t.nt.closed(esc(s.admin_name || '—'))}</b><small>${dmy(s.closed_at.slice(0, 10))} · ${hm(s.opened_at)}–${hm(s.closed_at)} · ${s.n} ${t.nt.sales} · ${s.qty} ${t.nt.pcs}</small>${s.sellers?.length ? `<small class="nsl">${s.sellers.map(x => `${esc(x.name)} <b>${din(x.total)}</b>`).join(' · ')}</small>` : ''}</span><em>${din(s.total)}</em></div>`).join('');
  m.innerHTML = `<div class="nh">${t.nt.title}</div>
    ${S.nt.keys ? `<div class="ns">${t.nt.keys}${d.keys.length ? `<span>${d.keys.length}</span>` : ''}</div>${ky || `<div class="ne">${t.nt.keysOk}</div>`}` : ''}
    ${d.shifts ? `<div class="ns">${t.nt.stock}${d.low.length ? `<span>${d.low.length}</span>` : ''}</div>${low || `<div class="ne">${t.nt.stockOk}</div>`}
    <div class="ns">${t.nt.shifts}</div>${sh || `<div class="ne">${t.nt.noShifts}</div>`}` : ''}`;
}
async function shiftDialog() {
  let s; try { s = await api('/api/admin/shift'); } catch (e) { toast(errMsg(e), 'bad'); return; }
  const dlg = modal(`<div class="mh"><div><h2>${t.sh.title}</h2><small>${L('Закрывает', 'Zatvara', 'Closed by')}: ${esc(S.me.name)} · ${s.first ? hm(s.first) : '—'} – ${localNow()}</small></div><button class="x" data-close>${ic('x')}</button></div>
    <div class="mb"><div class="xv"><div class="xsum"><div><small>${t.nt.salesN}</small><b>${s.n}</b></div><div><small>${t.bar.total}</small><b>${din(s.total)} ${cu()}</b></div><div><small>${t.bar.pcs}</small><b>${s.qty}</b></div></div>
      ${s.sellers?.length ? `<div class="xsel"><div class="xslh">${L('Кто продавал', 'Ko je prodavao', 'Who sold')}</div>${s.sellers.map(x => `<div class="xsl"><span class="xav">${esc(initials(x.name))}</span><b>${esc(x.name)}</b><small>${x.n} ${t.nt.sales} · ${x.q} ${t.nt.pcs}</small><em class="mono">${din(x.total)} ${cu()}</em></div>`).join('')}</div>` : ''}
      ${s.items.length ? `<div class="xt"><div class="xr xh"><span>${t.bar.name}</span><span>${t.bar.qty}</span><span>${t.bar.sumT}</span></div>${s.items.map(x => `<div class="xr"><span>${esc(x.name)}</span><span class="mono">${x.q}</span><b class="mono">${din(x.s)} ${cu()}</b></div>`).join('')}</div>` : `<div class="empty">${t.sh.empty}</div>`}</div>
      <p class="muted" style="font-size:13px;margin-top:14px">${t.sh.note}</p>
      <div class="acts"><button class="b w big" data-close style="margin-left:auto">${t.reg.cancel}</button><button class="b o big" id="shc" ${s.n ? '' : 'disabled'}>${ic('check')}${t.sh.close}</button></div></div>`, { cls: 'xmod' });
  $('#shc', dlg).onclick = async () => {
    try { await api('/api/admin/shift/close', { method: 'POST' }); dlg.close(); toast(t.sh.done(din(s.total))); render(); loadNotif(); } catch (e) { toast(errMsg(e), 'bad'); }
  };
}

function modal(html, { wide = false, cls = '' } = {}) {
  const d = document.createElement('div');
  d.className = 'dim';
  d.innerHTML = `<div class="modal ${wide ? 'wide' : ''} ${cls}">${html}</div>`;
  const close = () => { d.remove(); document.removeEventListener('keydown', onKey); d.onclose?.(); };
  const onKey = (e) => { if (e.key === 'Escape' && d === [...document.querySelectorAll('.dim')].pop()) { e.stopImmediatePropagation(); close(); } };
  d.addEventListener('mousedown', (e) => { if (e.target === d) close(); });
  document.addEventListener('keydown', onKey);
  window.addEventListener('hashchange', () => d.isConnected && close(), { once: true });
  document.body.appendChild(d);
  $$('[data-close]', d).forEach(b => b.onclick = close);
  d.close = close;
  return d;
}

const NAV = [
  ['', 'home', 'home', null], ['visits', 'scan', 'visits', 'checkin'], ['new', 'add', 'new', 'clients'], ['clients', 'users', 'clients', null], ['fees', 'card', 'fees', null], ['bdays', 'gift', 'bdays', null],
  ['bar', 'cup', 'bar', 'bar_sell|bar_manage'], ['stats', 'chart', 'stats', 'stats'], ['staff', 'user', 'staff', 'stats'], ['site', 'globe', 'site', 'settings|gallery'],
];
const fileIc = (c, lb, fs = 6.4) => `<svg class="ic fic" viewBox="0 0 24 24" stroke="none"><path d="M5.2 1.5h9.3l5.8 5.8v13.4a1.8 1.8 0 0 1-1.8 1.8H5.2a1.8 1.8 0 0 1-1.8-1.8V3.3a1.8 1.8 0 0 1 1.8-1.8z" fill="${c}"/><path d="M14.5 1.5v4a1.8 1.8 0 0 0 1.8 1.8h4z" fill="#fff" fill-opacity=".5"/><text x="11.85" y="18.6" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-size="${fs}" font-weight="900" fill="#fff" stroke="none" letter-spacing="-.15">${lb}</text></svg>`;
const XLS_IC = fileIc('#1d7a46', 'XLS');
const PDF_IC = fileIc('#d93025', 'PDF');
const RAIL_TOG = '<svg class="ic" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9 4v16M14 10l2 2-2 2"/></svg>';
const railLbl = () => { try { return localStorage.xg_rail_lbl !== '0'; } catch { return true; } };
const applyRail = () => document.documentElement.classList.toggle('rl', railLbl());
applyRail();
let tipEl = null, tipT = 0;
document.addEventListener('mouseover', (e) => {
  const el = e.target.closest('[title],[data-tt]');
  if (!el || el.closest('.rail a')) return;
  if (el.hasAttribute('title')) { el.dataset.tt = el.getAttribute('title'); el.removeAttribute('title'); }
  const txt = el.dataset.tt; if (!txt) return;
  clearTimeout(tipT);
  tipT = setTimeout(() => {
    if (!el.isConnected || !el.matches(':hover')) return;
    tipEl = tipEl || Object.assign(document.createElement('div'), { className: 'ftip' });
    tipEl.textContent = txt; document.body.appendChild(tipEl);
    const r = el.getBoundingClientRect(), w = tipEl.offsetWidth, h = tipEl.offsetHeight;
    let x = r.left + r.width / 2 - w / 2, y = r.bottom + 8;
    if (y + h > innerHeight - 6) y = r.top - h - 8;
    tipEl.style.left = Math.max(6, Math.min(innerWidth - w - 6, x)) + 'px'; tipEl.style.top = y + 'px';
    tipEl.classList.add('on');
  }, 120);
});
document.addEventListener('mouseout', (e) => { if (e.target.closest('[data-tt]')) { clearTimeout(tipT); tipEl?.classList.remove('on'); } });
document.addEventListener('mousedown', () => { clearTimeout(tipT); tipEl?.classList.remove('on'); });
const SUN = '<svg class="ic" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4.5"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
const MOON = '<svg class="ic" viewBox="0 0 24 24"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>';
const admTheme = () => { try { return localStorage.xg_admin_theme || 'light'; } catch { return 'light'; } };
const applyAdmTheme = () => { document.documentElement.dataset.theme = admTheme(); const b = document.getElementById('athm'); if (b) b.innerHTML = admTheme() === 'dark' ? SUN : MOON; };
applyAdmTheme();
const FS_IN = '<svg class="ic" viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>';
const FS_OUT = '<svg class="ic" viewBox="0 0 24 24"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg>';
const ZOOMS = ['auto', 80, 90, 100, 110, 125];
const zoomPref = () => { try { const v = localStorage.xg_admin_zoom; return v && v !== 'auto' ? +v : 'auto'; } catch { return 'auto'; } };
function autoZoom() { const w = innerWidth, h = innerHeight; return Math.max(0.72, Math.min(1.3, Math.min(w / 1440, h / 820))); }
const isPh = () => Math.min(innerWidth, screen.width || innerWidth) <= 720;
function applyZoom() {
  const ph = isPh(); document.documentElement.classList.toggle('ph', ph);
  const p = zoomPref(), z = ph ? 1 : p === 'auto' ? autoZoom() : p / 100;
  const de = document.documentElement, ew = innerWidth / z;
  de.style.setProperty('--z', z.toFixed(3));
  for (const n of [1500, 1300, 1280, 1250, 1100, 1050, 980]) de.classList.toggle('w' + n, ew <= n);
  const b = document.getElementById('azm'); if (b) b.textContent = `${Math.round(z * 100)}%`;
}
applyZoom();
addEventListener('resize', () => { if (zoomPref() === 'auto' || isPh() !== document.documentElement.classList.contains('ph')) applyZoom(); });
const fsOn = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
function toggleFs() {
  if (fsOn()) (document.exitFullscreen || document.webkitExitFullscreen)?.call(document);
  else (document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen)?.call(document.documentElement);
}
document.addEventListener('fullscreenchange', () => { const b = document.getElementById('afs'); if (b) b.innerHTML = fsOn() ? FS_OUT : FS_IN; applyZoom(); });
const navOk = (perm) => !perm || perm.split('|').some(can);
const PH_MAIN = ['', 'visits', 'clients', 'bar'];
const MORE_IC = '<svg class="ic" viewBox="0 0 24 24"><rect x="4" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6"/></svg>';
function navBtns() {
  const n = window.navigation;
  const b = $('#hbk'), f = $('#hfw');
  if (!b || !f || !n || n.canGoBack === undefined) return;
  b.disabled = !n.canGoBack; f.disabled = !n.canGoForward;
}
window.addEventListener('hashchange', () => setTimeout(navBtns, 0));
const updSafe = () => {
  const a = document.activeElement, h = location.hash;
  return !document.querySelector('.dim') && !S.homeEdit && !/^#\/(new|edit|site|settings)/.test(h) && !/\/edit/.test(h) && !(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.value) && !document.querySelector('.cart .it');
};
const updCheck = async () => {
  try {
    const tx = await fetch('/shared/version.js?t=' + Date.now(), { cache: 'no-store' }).then(r => r.text());
    const nv = (tx.match(/admin:\s*'([^']+)'/) || [])[1];
    const b = $('#hrf');
    if (nv && nv !== VERSION.admin && updSafe()) {
      let was = ''; try { was = sessionStorage.xg_upd || ''; sessionStorage.xg_upd = nv; } catch { was = nv; }
      if (was !== nv) return location.reload();
    }
    if (nv && nv !== VERSION.admin && b && !b.classList.contains('upd')) { b.classList.add('upd'); b.title = L(`Вышло обновление ${nv} — нажмите, чтобы обновить`, `Dostupna je nova verzija ${nv} — kliknite da osvežite`, `Update ${nv} is out — click to reload`); }
  } catch {}
};
setInterval(updCheck, 60 * 1000);
setTimeout(() => { try { if (sessionStorage.xg_upd === VERSION.admin) { delete sessionStorage.xg_upd; toast(L(`Программа обновлена до ${VERSION.admin}`, `Program je ažuriran na ${VERSION.admin}`, `Updated to ${VERSION.admin}`), 'ok'); } } catch {} updCheck(); }, 2500);
document.addEventListener('visibilitychange', () => { if (!document.hidden) updCheck(); });
function shell() {
  root.innerHTML = `
  <header class="tb">
    ${LOGO()}<span class="role">${esc(S.me.role || t.admin)}</span>
    <div class="hnav"><button class="athm" id="hbk" title="${esc(L('Назад', 'Nazad', 'Back'))}" aria-label="${esc(L('Назад', 'Nazad', 'Back'))}"><svg class="ic" viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button><button class="athm" id="hfw" title="${esc(L('Вперёд', 'Napred', 'Forward'))}" aria-label="${esc(L('Вперёд', 'Napred', 'Forward'))}"><svg class="ic" viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></button><button class="athm" id="hrf" title="${esc(L('Обновить программу', 'Osveži program', 'Reload the program'))}" aria-label="${esc(L('Обновить программу', 'Osveži program', 'Reload the program'))}"><svg class="ic" viewBox="0 0 24 24"><path d="M20 12a8 8 0 1 1-2.34-5.66"/><path d="M20 4v5h-5"/></svg></button></div>
    <div class="srch">${ic('search')}<input id="gs" placeholder="${esc(t.search)}" autocomplete="off"><kbd>F2</kbd><div class="sres" id="gsr" hidden></div></div>
    <span class="sp"></span>
    <span class="live ${S.live ? '' : 'off'}" id="live"><i></i>${S.live ? t.live : t.offline}</span>
    <span class="clk" id="clk"></span><span class="gh" id="gh" hidden></span>
    <div class="lsw">${['sr', 'ru'].map(l => `<button data-l="${l}" class="${l === lang ? 'on' : ''}">${l.toUpperCase()}</button>`).join('')}</div>
    <div class="zmw"><button class="athm zm" id="azm" title="${L('Масштаб программы', 'Veličina prikaza', 'Display scale')}"></button><div class="zmm" id="zmm" hidden>${ZOOMS.map(z => `<button data-z="${z}">${z === 'auto' ? L('Авто', 'Auto', 'Auto') : z + '%'}</button>`).join('')}</div></div>
    ${can('bar_manage') || can('checkin') ? `<div class="ntw"><button class="athm" id="ntb" title="${esc(t.nt.title)}">${ic('bell')}<span class="nbg" id="nbg" hidden></span></button><div class="ntm" id="ntm" hidden></div></div>` : ''}
    <button class="athm" id="afs" title="${L('Полный экран', 'Ceo ekran', 'Full screen')}">${fsOn() ? FS_OUT : FS_IN}</button>
    <button class="athm" id="athm" title="${L('Светлая / тёмная тема', 'Svetla / tamna tema', 'Light / dark theme')}">${admTheme() === 'dark' ? SUN : MOON}</button>
    <button class="athm phb" id="gsb" aria-label="${esc(t.search)}">${ic('search')}</button>
    <div class="me"><button class="av" id="mav">${esc(initials(S.me.name))}</button><span>${esc(S.me.name)}</span><button id="logout" title="${esc(t.nav.logout)}">${ic('logout')}</button></div>
    <div class="pmn" id="pmn" hidden><div class="pmh"><span class="av">${esc(initials(S.me.name))}</span><span><b>${esc(S.me.name)}</b><small>${esc(S.me.role || t.admin)}</small></span></div>
      <div class="pml">${['sr', 'ru'].map(l => `<button data-l="${l}" class="${l === lang ? 'on' : ''}">${l === 'sr' ? 'Srpski' : 'Русский'}</button>`).join('')}</div>
      <button class="pmi" id="pmt">${admTheme() === 'dark' ? SUN : MOON}<span>${L('Светлая / тёмная тема', 'Svetla / tamna tema', 'Light / dark theme')}</span></button>
      <button class="pmi" id="pmo">${ic('logout')}<span>${esc(t.nav.logout)}</span></button><span class="pmv">X-GYM Admin · v${VERSION.admin}</span></div>
  </header>
  <div class="body">
    <nav class="rail">${NAV.filter(n => navOk(n[3])).map(n => `<a href="#/${n[0]}" data-r="${n[0]}" class="${PH_MAIN.includes(n[0]) ? '' : 'ps'}">${ic(n[1])}<span class="lbl">${esc(t.nav[n[2]])}</span><span class="pl">${esc(n[0] === 'visits' ? L('Посещения', 'Dolasci', 'Visits') : n[0] ? t.nav[n[2]] : L('Главная', 'Početna', 'Home'))}</span><span class="tip">${esc(t.nav[n[2]])}</span></a>`).join('')}
      <button class="rmr" id="rmr">${MORE_IC}<span class="pl">${L('Ещё', 'Još', 'More')}</span></button>
      <span class="gap"></span><a href="#/settings" data-r="settings" class="ps">${ic('gear')}<span class="lbl">${esc(t.nav.settings)}</span><span class="tip">${esc(t.nav.settings)}</span></a>
      <button class="rtg" id="rtg" data-tt="${esc(railLbl() ? t.nav.hideL : t.nav.showL)}">${RAIL_TOG}<span class="lbl">${esc(t.nav.hideL)}</span></button><span class="ver" title="${L('Версия программы', 'Verzija programa', 'Program version')} · ${VERSION.date}">v${VERSION.admin}</span></nav>
    <main class="main" id="main"></main>
  </div>
  <div class="rms" id="rms" hidden><div class="rmsb">${NAV.filter(n => navOk(n[3]) && !PH_MAIN.includes(n[0])).concat([['settings', 'gear', 'settings']]).map(n => `<a href="#/${n[0]}" data-r="${n[0]}">${ic(n[1])}<span>${esc(t.nav[n[2]])}</span></a>`).join('')}</div></div>`;
  $$('.lsw button,.pml button').forEach(b => b.onclick = () => { lang = b.dataset.l; localStorage.xg_admin_lang = lang; t = T[lang]; shell(); render(); });
  $('#athm').onclick = () => { try { localStorage.xg_admin_theme = admTheme() === 'dark' ? 'light' : 'dark'; } catch {} applyAdmTheme(); };
  $('#afs').onclick = toggleFs;
  $('#hbk').onclick = () => history.back();
  $('#hfw').onclick = () => history.forward();
  $('#hrf').onclick = () => { $('#hrf').classList.add('spin'); location.reload(); };
  navBtns();
  const rms = $('#rms');
  $('#rmr').onclick = (e) => { e.stopPropagation(); rms.hidden = !rms.hidden; $('#rmr').classList.toggle('on', !rms.hidden); };
  rms.onclick = () => { rms.hidden = true; $('#rmr').classList.remove('on'); };
  $('#mav').onclick = (e) => { if (!isPh()) return; e.stopPropagation(); $('#pmn').hidden = !$('#pmn').hidden; };
  document.addEventListener('click', (e) => { const m = $('#pmn'); if (m && !m.hidden && !e.target.closest('.pmn')) m.hidden = true; });
  $('#pmt').onclick = () => { try { localStorage.xg_admin_theme = admTheme() === 'dark' ? 'light' : 'dark'; } catch {} applyAdmTheme(); $('#pmt').firstElementChild.outerHTML = admTheme() === 'dark' ? SUN : MOON; };
  $('#pmo').onclick = () => $('#logout').click();
  $('#gsb').onclick = () => { $('.tb').classList.add('so'); $('#gs').focus(); };
  $('#gs').addEventListener('blur', () => setTimeout(() => $('.tb')?.classList.remove('so'), 220));
  $('#rtg').onclick = () => { try { localStorage.xg_rail_lbl = railLbl() ? '0' : '1'; } catch {} applyRail(); $('#rtg').dataset.tt = railLbl() ? t.nav.hideL : t.nav.showL; tipEl?.classList.remove('on'); };
  if ($('#ntb')) {
    $('#ntb').onclick = (e) => { e.stopPropagation(); const m = $('#ntm'); m.hidden = !m.hidden; if (!m.hidden) { drawNotif(); try { localStorage.xg_nt_seen = S.ntLast || ''; } catch {} $('#nbg').hidden = !S.ntLow; $('#nbg').textContent = S.ntLow || ''; } };
    document.addEventListener('click', (e) => { const m = $('#ntm'); if (m && !m.hidden && !e.target.closest('.ntw')) m.hidden = true; });
    loadNotif(); clearInterval(S.ntIv); S.ntIv = setInterval(loadNotif, 60000);
  }
  S.needCash = false; S.nagOb?.disconnect(); S.nagOb = new MutationObserver(nagPut); S.nagOb.observe($('#main'), { childList: true }); setTimeout(nagCheck, 1500); clearInterval(S.nagIv); S.nagIv = setInterval(nagCheck, 60000);
  applyZoom();
  const zmm = $('#zmm');
  const zdraw = () => { const p = zoomPref(); $$('[data-z]', zmm).forEach(b => b.classList.toggle('on', String(p) === b.dataset.z)); };
  $('#azm').onclick = (e) => { e.stopPropagation(); zmm.hidden = !zmm.hidden; zdraw(); };
  $$('[data-z]', zmm).forEach(b => b.onclick = () => { try { localStorage.xg_admin_zoom = b.dataset.z; } catch {} applyZoom(); zdraw(); zmm.hidden = true; });
  document.addEventListener('click', (e) => { if (!e.target.closest('.zmw')) zmm.hidden = true; });
  $('#logout').onclick = async () => { await api('/api/admin/logout', { method: 'POST' }).catch(() => {}); S.es?.close(); S.me = null; location.hash = '#/'; boot(); };
  const tick = () => { drawGh(); const d = new Date(); const td = localToday(); $('#clk') && ($('#clk').innerHTML = `<small>${t.days[new Date(td + 'T12:00:00Z').getUTCDay()]}, ${longDate(td)}</small>${localNow()}`); };
  tick(); setInterval(tick, 15000);
  loadHours(); clearInterval(S.ghIv); S.ghIv = setInterval(loadHours, 300000);
  globalSearch();
}
function setLive(v) { S.live = v; const el = $('#live'); if (el) { el.className = 'live ' + (v ? '' : 'off'); el.innerHTML = `<i></i>${v ? t.live : t.offline}`; } }

function globalSearch() {
  const inp = $('#gs'), box = $('#gsr');
  let timer, items = [], sel = 0;
  const draw = () => {
    box.hidden = !items.length;
    box.innerHTML = items.map((c, i) => `<a href="#/client/${c.id}" class="${i === sel ? 'on' : ''}">${avatar(c)}<span><b>${hl(c.name, inp.value)}</b><small>№ ${hl(String(c.id), inp.value, true)} · ${hl(c.phone, inp.value, true)}${c.card_no ? ` · ${L('стар. карта', 'stara kartica', 'old card')} ${hl(String(c.card_no), inp.value, true)}` : ''}</small></span>${statusPill(c)}</a>`).join('');
  };
  inp.oninput = () => {
    clearTimeout(timer);
    const q = inp.value.trim();
    if (!q) { items = []; draw(); return; }
    timer = setTimeout(async () => { const r = await api(`/api/admin/clients?q=${encodeURIComponent(q)}&limit=8`).catch(() => ({ clients: [] })); items = r.clients; sel = 0; draw(); }, 150);
  };
  inp.onkeydown = (e) => {
    if (e.key === 'ArrowDown') { sel = Math.min(sel + 1, items.length - 1); draw(); e.preventDefault(); }
    if (e.key === 'ArrowUp') { sel = Math.max(sel - 1, 0); draw(); e.preventDefault(); }
    if (e.key === 'Enter' && items[sel]) { location.hash = `#/client/${items[sel].id}`; inp.value = ''; items = []; draw(); inp.blur(); }
    if (e.key === 'Escape') { inp.value = ''; items = []; draw(); inp.blur(); }
  };
  inp.onblur = () => setTimeout(() => { items = []; draw(); }, 200);
}
const CLR_SEL = '#gs, #ms, #cq:not([type=number]), #a_q, #pf_q, #bc';
const clrPlace = (inp) => { const b = inp._clr; if (!b) return; const p = inp.offsetParent; if (!p) return; b.hidden = !inp.value; inp.parentElement.classList.toggle('hasv', !!inp.value); const ir = inp.getBoundingClientRect(), pr = p.getBoundingClientRect(), k = pr.width / (p.offsetWidth || pr.width) || 1; b.style.top = ((ir.top - pr.top) / k + (inp.offsetHeight - 28) / 2) + 'px'; b.style.left = ((ir.right - pr.left) / k - 34) + 'px'; };
const clrAttach = (inp) => {
  if (inp._clr) return;
  const b = document.createElement('button'); b.type = 'button'; b.className = 'sclr'; b.hidden = true; b.tabIndex = -1;
  b.setAttribute('aria-label', L('Очистить', 'Obriši', 'Clear')); b.title = L('Очистить поиск', 'Obriši pretragu', 'Clear search');
  b.innerHTML = '<svg viewBox="0 0 24 24" class="ic"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  b.addEventListener('mousedown', (e) => e.preventDefault());
  b.onclick = (e) => { e.preventDefault(); e.stopPropagation(); inp.value = ''; inp.dispatchEvent(new Event('input', { bubbles: true })); inp.focus(); clrPlace(inp); };
  inp._clr = b; inp.insertAdjacentElement('afterend', b);
  if (getComputedStyle(inp.offsetParent || inp.parentElement).position === 'static') inp.parentElement.style.position = 'relative';
  inp.classList.add('hclr');
  inp.addEventListener('input', () => clrPlace(inp));
  requestAnimationFrame(() => clrPlace(inp));
};
new MutationObserver(() => { document.querySelectorAll(CLR_SEL).forEach(i => { clrAttach(i); clrPlace(i); }); }).observe(document.body, { childList: true, subtree: true });
addEventListener('resize', () => document.querySelectorAll(CLR_SEL).forEach(clrPlace));
document.addEventListener('keydown', (e) => { if (e.key === 'F2') { e.preventDefault(); $('#gs')?.focus(); } });

function connectEvents() {
  S.es?.close();
  const es = new EventSource('/api/admin/events');
  S.es = es;
  es.onopen = () => { setLive(true); setTimeout(updCheck, 1500); };
  es.onerror = () => setLive(false);
  es.addEventListener('visit', (e) => {
    const d = JSON.parse(e.data);
    if (d.source === 'door' && d.name) {
      if (d.type === 'in') toast(t.ev.in(esc(d.name)));
      if (d.type === 'denied') toast(t.ev.denied(esc(d.name)), 'bad');
    }
    if (d.type === 'out' && d.name && d.debt > 0) toast(L(`${esc(d.name)}: ушёл(а) с долгом ${din(d.debt)} ${cu()}`, `${esc(d.name)}: izašao/la sa dugom ${din(d.debt)} ${cu()}`, `${esc(d.name)}: left with a debt of ${din(d.debt)} ${cu()}`), 'bad');
    else if (d.type === 'out' && d.source === 'door' && d.name) toast(t.ev.out(esc(d.name)));
    S.lastEventId = d.id;
    onLive?.(d);
  });
  es.addEventListener('activated', (e) => {
    const d = JSON.parse(e.data);
    toast(t.ev.act(esc(d.name)));
    if (S.accessFor === d.client_id) $('#accOk')?.removeAttribute('hidden');
  });
  es.addEventListener('home', (e) => { const d = JSON.parse(e.data); if (d.by !== S.me?.id) return; S.home = { order: d.order, hidden: d.hidden, sizes: d.sizes }; if (!S.homeEdit) S.homeLive?.(); });
  es.addEventListener('lockers', () => { if (location.hash.startsWith('#/visits')) S.lkReload && S.lkReload(); });
  es.addEventListener('cash', () => { const b = $('#dayc'); if (b) dayCash(b); moneyBox(); nagCheck(); });
  es.addEventListener('client', (e) => { onLive?.({ type: 'client', client_id: JSON.parse(e.data).id }); });
  es.addEventListener('home_blocks', (e) => { const d = JSON.parse(e.data); if (d.by !== S.me?.id) return; S.homeBlk = d; if (S.homeEdit) return; if (location.hash === '#/' || location.hash === '' ) render(); });
  es.addEventListener('stats_layout', (e) => { S.statsLay = JSON.parse(e.data); if (location.hash.startsWith('#/stats')) render(); });
  es.addEventListener('currency', (e) => { const d = JSON.parse(e.data), ch = d.cur !== S.cur?.cur || d.rate !== S.cur?.rate; S.cur = d; if (ch) render(); });
  es.addEventListener('settings', () => api('/api/public/info').then(i => S.info = i).catch(() => {}));
}
let onLive = null;

async function render() {
  S.timers.forEach(id => { clearTimeout(id); clearInterval(id); });
  S.timers = []; onLive = null;
  const id = ++S.pageId;
  const h = location.hash.replace(/^#\/?/, '').split('?')[0];
  const [p, a, b] = h.split('/');
  const cur = p === 'client' ? 'clients' : p === 'door' ? 'visits' : p || '';
  $$('.rail a,.rmsb a').forEach(el => el.classList.toggle('on', el.dataset.r === cur));
  $('#rmr')?.classList.toggle('cur', !PH_MAIN.includes(cur));
  const main = $('#main');
  main.scrollTop = 0;
  const pages = { '': pageHome, visits: pageVisits, door: pageDoor, clients: pageClients, fees: pageFees, bdays: pageClients, new: () => pageForm(null), client: () => (b === 'edit' ? pageForm(+a) : pageClient(+a)), bar: pageBar, stats: pageStats, staff: pageStaff, admins: () => { location.replace('#/settings/admins' + (a ? '/' + a : '')); }, site: pageSettings, settings: () => pageAppSettings(main, a, +b || null) };
  const fn = pages[p] || pageHome;
  try { await fn(main, () => id === S.pageId); }
  catch (e) { if (id === S.pageId) main.innerHTML = `<div class="empty">${esc(errMsg(e))}</div>`; console.error(e); }
}
window.addEventListener('hashchange', () => S.me && render());

const OWN = document.documentElement.dataset.own === '1';
const inApp = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
let instEv = null;
window.addEventListener('beforeinstallprompt', (e) => { if (!OWN) return; e.preventDefault(); instEv = e; $$('.oinst').forEach(b => { b.hidden = false; }); });
window.addEventListener('appinstalled', () => { instEv = null; $$('.oinst').forEach(b => { b.hidden = true; }); });
const ownSteps = () => `<div class="osteps"><span><b>iPhone</b>${L('Safari → «Поделиться» → «На экран „Домой“»', 'Safari → „Podeli“ → „Dodaj na početni ekran“', 'Safari → Share → Add to Home Screen')}</span><span><b>Android</b>${L('Chrome → меню ⋮ → «Установить приложение»', 'Chrome → meni ⋮ → „Instaliraj aplikaciju“', 'Chrome → menu ⋮ → Install app')}</span></div>`;
const instBtn = () => `<button type="button" class="b lm oinst" ${instEv ? '' : 'hidden'}>${ic('phone')}${L('Установить приложение', 'Instaliraj aplikaciju', 'Install the app')}</button>`;
const bindInst = (el) => $$('.oinst', el).forEach(b => b.onclick = async () => { const e = instEv; if (!e) return; instEv = null; b.hidden = true; e.prompt(); await e.userChoice.catch(() => {}); });
const ownCard = () => {
  if (!S.me.is_owner && !can('stats')) return '';
  const url = new URL('vlasnik.html', location.origin + location.pathname).href, here = OWN && inApp();
  return `<div class="cardw sset" id="ownc"><div class="ch"><div><h3>${L('Приложение для хозяина', 'Aplikacija za vlasnika', 'Owner app')}</h3><small>${here ? L('Вы сейчас в приложении', 'Trenutno ste u aplikaciji', 'You are in the app now') : L('Эта же программа отдельной иконкой на телефоне', 'Isti program kao posebna ikonica na telefonu', 'The same program as its own icon on the phone')}</small></div></div>
    <div class="obox"><div class="oqr">${qrSvg(url, { margin: 1 })}</div><div class="otx"><p>${L('Наведите камеру телефона на код, откройте ссылку и добавьте её на экран:', 'Usmerite kameru telefona na kod, otvorite link i dodajte ga na ekran:', 'Point the phone camera at the code, open the link and add it to the home screen:')}</p>${ownSteps()}<div class="oact">${here ? '' : instBtn()}<button type="button" class="b w sm" id="ocp" data-u="${esc(url)}">${L('Скопировать ссылку', 'Kopiraj link', 'Copy link')}</button></div></div></div>
    <div class="htn">${L('Войти могут хозяин и те, кому открыты статистика и выручка. Не пересылайте ссылку посторонним.', 'Prijaviti se mogu vlasnik i oni kojima su otvoreni statistika i prihod. Ne šaljite link drugima.', 'The owner and those with access to statistics and revenue can sign in. Do not share the link.')}</div></div>`;
};
const bindOwn = () => {
  const c = $('#ownc'); if (!c) return;
  bindInst(c);
  $('#ocp', c).onclick = async (e) => { try { await navigator.clipboard.writeText(e.currentTarget.dataset.u); toast(L('Ссылка скопирована', 'Link je kopiran', 'Link copied'), 'ok'); } catch { toast(L('Не удалось скопировать', 'Kopiranje nije uspelo', 'Could not copy'), 'bad'); } };
};
function pageLogin(note = '') {
  root.innerHTML = `<div class="login"><div class="pic"></div><form class="f" id="lf">
    ${LOGO()}<h1>${t.login.title}</h1><p>${OWN ? L('Приложение хозяина X-GYM', 'Aplikacija vlasnika X-GYM', 'X-GYM owner app') : t.login.sub}</p>
    <label class="fld">${t.login.user}<input class="inp" name="u" autocomplete="username" autofocus></label>
    <label class="fld">${t.login.pass}<span class="pwb"><input class="inp" name="p" type="password" autocomplete="current-password"><button type="button" class="pwe" id="pwe" aria-label="${esc(L('Показать пароль', 'Prikaži lozinku', 'Show password'))}" title="${esc(L('Показать пароль', 'Prikaži lozinku', 'Show password'))}"><svg class="ic" viewBox="0 0 24 24"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg></button></span></label>
    <div class="er" id="le"></div>
    <button class="b lm big">${ic('login')}${t.login.btn}</button>
    <div class="lsw" style="align-self:flex-start">${['sr', 'ru', 'en'].map(l => `<button type="button" data-l="${l}" class="${l === lang ? 'on' : ''}">${l.toUpperCase()}</button>`).join('')}</div>
    ${OWN && !inApp() ? `<div class="oins"><b>${L('Добавьте программу на экран телефона', 'Dodajte program na ekran telefona', 'Add the program to your home screen')}</b>${ownSteps()}${instBtn()}</div>` : ''}
  </form></div>`;
  bindInst(root); if (note) $('#le').textContent = note;
  $$('.lsw button').forEach(b => b.onclick = () => { lang = b.dataset.l; localStorage.xg_admin_lang = lang; t = T[lang]; pageLogin(); });
  $('#pwe').onclick = () => { const p = $('#lf').p, show = p.type === 'password'; p.type = show ? 'text' : 'password'; $('#pwe').innerHTML = show ? '<svg class="ic" viewBox="0 0 24 24"><path d="M3 3l18 18M10.6 5.1A10.8 10.8 0 0 1 12 5c6.4 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.1M6.6 6.6C3.7 8.5 2 12 2 12s3.6 7 10 7c1.9 0 3.6-.6 5-1.5M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>' : '<svg class="ic" viewBox="0 0 24 24"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>'; $('#pwe').classList.toggle('on', show); const L0 = show ? L('Скрыть пароль', 'Sakrij lozinku', 'Hide password') : L('Показать пароль', 'Prikaži lozinku', 'Show password'); $('#pwe').title = L0; $('#pwe').setAttribute('aria-label', L0); p.focus(); };
  $('#lf').onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target;
    try { await api('/api/admin/login', { method: 'POST', body: { username: f.u.value, password: f.p.value } }); boot(); }
    catch (err) { $('#le').textContent = err.status === 401 ? t.login.bad : err.status === 429 ? L('Слишком много попыток. Попробуйте через 10 минут.', 'Previše pokušaja. Pokušajte za 10 minuta.', 'Too many attempts. Try again in 10 minutes.') : errMsg(err); }
  };
}

async function pageHome(main, alive) {
  const d = await api('/api/admin/dashboard');
  if (!alive()) return;
  const td = localToday(), now = localNow();
  const open = now >= d.today_hours[0] && now < d.today_hours[1];
  const tile = (href, icn, key, cls = '', cnt = '', perm = null) => perm && !navOk(perm) ? '' : `<a href="${href}" data-k="${key}" class="dk tile ${cls} ${perm && !navOk(perm) ? 'lock' : ''}" draggable="false"><i class="tgrip">${MOVE_IC}</i><span class="thd" role="button" data-hide="${key}" data-tt="${esc(L('Скрыть блок', 'Sakrij pločicu', 'Hide tile'))}" aria-label="${esc(L('Скрыть блок', 'Sakrij pločicu', 'Hide tile'))}">${EYE_OFF}</span>${cnt !== '' ? `<span class="cnt">${cnt}</span>` : ''}${ic(icn)}<span><b>${t.tiles[key][0]}</b><small>${t.tiles[key][1]}</small></span></a>`;
  const hid = homeHidden();
  const defs = homeTileDefs().filter(x => !hid.includes(x[0]));
  const others = defs.filter(x => x[0] !== 'visits' && !x[0].startsWith('a_')).length;
  const bigCls = (4 + others) % 4 !== 0 && (2 + others) % 4 === 0 ? 'big low' : 'big';
  const gp = din(S.info.plans.find(p => p.kind === 'single')?.price || 300);
  const TL = { a_arrive: ['#/', 'login', 'a_arrive', 'act g', '', 'checkin'], a_guest: ['#/', 'cash', 'a_guest', 'act gu', '', 'payments'], a_pay: ['#/', 'card', 'a_pay', 'act pm', '', 'payments'], visits: ['#/visits', 'scan', 'visits', bigCls, d.in_gym, 'checkin'], new: ['#/new', 'add', 'new', 'or', '', 'clients'], clients: ['#/clients', 'users', 'clients', '', d.total_clients], exp: ['#/clients?f=expiring', 'clock', 'exp', '', d.expiring], bday: ['#/bdays', 'gift', 'bday', '', d.birthdays_today.length + (d.birthdays_tomorrow || 0) || ''], bar: ['#/bar', 'cup', can('export') ? 'bar' : 'barS', '', d.low_stock ? '!' : '', 'bar_sell|bar_manage'], stats: ['#/stats', 'chart', 'stats', '', '', 'stats'], door: ['#/door', 'qr', 'door', '', '', 'checkin'], admins: ['#/settings/admins', 'lock', 'admins'], settings: ['#/site', 'globe', 'settings'] };
  const hkStats = [
    hbOn('s_in') && `<div class="dk" data-bk="s_in"><div class="k">${t.hk.in}</div><div class="v">${d.in_gym}</div><div class="d">${d.active} ${t.hk.act}</div></div>`,
    hbOn('s_vis') && `<div class="dk" data-bk="s_vis"><div class="k">${t.hk.visits}</div><div class="v">${d.visits_today}</div><div class="d">&nbsp;</div></div>`,
    hbOn('s_rev') && can('stats') && d.revenue_today != null && `<div class="dk" data-bk="s_rev"><div class="k">${t.hk.rev}</div><div class="v">${din(d.revenue_today)} <small style="font-size:15px">${cu()}</small></div><div class="d">${t.hk.fees} ${din(d.revenue_fees)} · ${t.hk.bar} ${din(d.revenue_bar)}</div></div>`,
    hbOn('s_exp') && `<div class="dk w" data-bk="s_exp"><div class="k">${t.hk.exp}</div><div class="v">${d.expiring}</div><div class="d">${t.hk.renew}</div></div>`,
  ].filter(Boolean);
  main.innerHTML = `<div class="home">
    <div class="hello"><div class="hl"><p>${t.days[new Date(td + 'T12:00:00Z').getUTCDay()]}, ${longDate(td)} · ${open ? t.open(...d.today_hours) : t.closed}</p><h1>${esc(t.hello(S.me.name.split(' ')[0]))}</h1></div>
      <div class="hed"><span class="hlay"><button class="hib" id="hed">${MOVE_IC}</button></span></div></div>
    ${hkStats.length ? `<div class="hk hks" style="--n:${hkStats.length}">${hkStats.join('')}</div>` : ''}
    ${(() => { const cp = S.homeBlk?.cash_pos || 'top', side = hbOn('cash') && (cp === 'left' || cp === 'right');
      const mny = MCELLS().some(x => hbOn(x[0])) ? '<div id="mny" class="mny"></div>' : '', ow = hbOn('owes') ? '<div class="hblk" data-bk="owes"><div id="owt"></div></div>' : '';
      const QA = { a_arrive: 'arrive', a_guest: 'guest', a_pay: 'pay' };
      const tl = `<div class="tiles" id="tiles">${defs.map(([k]) => { let h = tile(...TL[k]).replace('data-k="barS"', 'data-k="bar"'); if (QA[k]) h = h.replace(`data-k="${k}"`, `data-k="${k}" data-qa="${QA[k]}"`); if (k === 'a_guest') h = h.replace(`<small>${t.tiles.a_guest[1]}</small>`, `<small>${t.tiles.a_guest[1]} · ${gp} ${cu()}</small>`); return h; }).join('')}</div>`;
      const pb = true ? `<div class="cposb"><span>${MOVE_IC}${L('Где показывать «Кассу за сегодня»', 'Gde prikazati „Kasu za danas“', 'Where to show “Today’s takings”')}</span><div class="segl">${[['left', L('Слева', 'Levo', 'Left')], ['top', L('Сверху', 'Gore', 'Top')], ['right', L('Справа', 'Desno', 'Right')], ['low', L('Под кнопками', 'Ispod dugmadi', 'Below the buttons')]].map(([k, n]) => `<button type="button" data-cp="${k}" class="${cp === k ? 'on' : ''}">${n}</button>`).join('')}</div></div>` : '';
      const bd = hbOn('bdays') ? '<div class="hblk" data-bk="bdays"><div id="bdt"></div></div>' : '';
      const dc = hbOn('cash') ? `<div class="dcwrap ${side ? 'vert' : ''}" data-bk="cash">${pb}<div class="dayc" id="dayc"></div></div>` : '';
      if (side) { const mn = `<div class="hmain">${ow}${bd}${tl}</div>`; return `${mny}<div class="hbody cp-${cp}">${dc + mn}</div>`; }
      return cp === 'low' ? mny + tl + dc + ow + bd : mny + dc + ow + bd + tl; })()}</div>`;
  dayCash($('#dayc', main));
  moneyBox();
  bdayBox($('#bdt', main));
  $$('[data-cp]', main).forEach(b => b.onclick = async () => { const cp = b.dataset.cp; try { S.homeBlk = await api('/api/admin/home-blocks', { method: 'PUT', body: { cash_pos: cp } }); const ed = S.homeEdit; S.homeEdit = false; await pageHome(main, alive); if (ed) $('#hed', main)?.click(); } catch (e) { toast(errMsg(e), 'bad'); } });
  bindQuick(main);
  homeTiles(main);
  onLive = () => later(() => alive() && !S.homeEdit && pageHome(main, alive), 300);
  S.homeLive = () => alive() && !S.homeEdit && pageHome(main, alive);
}
const mnyIn = (d) => L(`нал. ${din(d.cash)} · карта ${din(d.card)}`, `got. ${din(d.cash)} · kartica ${din(d.card)}`, `cash ${din(d.cash)} · card ${din(d.card)}`);
const MCELLS = () => [
  ['m_sold', 'cup', L('Продано сегодня', 'Prodato danas', 'Sold today')], ['m_got', 'cash', L('Должно быть денег', 'Treba da bude novca', 'Money you should have')],
  ['m_unpaid', 'clock', L('Не заплатили сегодня', 'Danas nije plaćeno', 'Unpaid today')], ['m_owe', 'users', L('Всего должны клиенты', 'Ukupan dug članova', 'Owed by members in total')]];
async function moneyBox() {
  const box = $('#mny'), ow = $('#owt');
  if (!box && !ow) return;
  const d = await api('/api/admin/money').catch(() => null);
  if (!d) return;
  if (box?.isConnected) {
    const two = (g, b) => `${L('зал', 'teretana', 'gym')} ${din(g)} · ${L('мини-бар', 'mini-bar', 'mini-bar')} ${din(b)}`;
    const V = { m_sold: ['', d.sold, two(d.gym.sold, d.bar.sold)], m_got: ['gr', d.got, mnyIn(d)], m_unpaid: [d.debt ? 'rd' : '', d.debt, two(d.gym.debt, d.bar.debt)], m_owe: [d.owe.total ? 'rd' : '', d.owe.total, `${L('должников', 'dužnika', 'debtors')}: ${d.owe.n}`] };
    const list = MCELLS().filter(x => hbOn(x[0]));
    box.style.setProperty('--n', list.length);
    box.dataset.n = list.length;
    box.innerHTML = list.map(([k, icn, nm]) => `<button type="button" class="mc ${V[k][0]}" data-bk="${k}">${ic(icn)}<span><small>${nm}</small><b>${din(V[k][1])} <i>${cu()}</i></b><em>${V[k][2]}</em></span></button>`).join('');
    bkEyes(box);
    $$('.mc', box).forEach(b => b.onclick = () => {
      if (S.homeEdit) return;
      const k = b.dataset.bk, t0 = $('#owt');
      if ((k === 'm_unpaid' || k === 'm_owe') && t0 && d.owe.n) { S.owTab = k === 'm_unpaid' && d.owe.n_today ? 'today' : 'all'; S.owAll = true; oweTable(t0, d); t0.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); return; }
      moneyDialog();
    });
  }
  if (ow?.isConnected) oweTable(ow, d);
}
function oweTable(box, d) {
  const tab = S.owTab === 'today' ? 'today' : 'all';
  if (!d.owe.n) { box.innerHTML = `<div class="hcard owc"><div class="hch"><h3>${ic('users')}${L('Кто не заплатил', 'Ko nije platio', 'Who has not paid')}</h3><span class="hok">${ic('check')}${L('Никто не должен', 'Niko ne duguje', 'Nobody owes anything')}</span></div></div>`; return; }
  const src = tab === 'today' ? d.owe.list.filter(x => x.today > 0) : d.owe.list, lim = 3, rows = S.owAll ? src : src.slice(0, lim);
  const td = localToday(), its = (x) => tab === 'today' ? x.items.filter(i => i.at.slice(0, 10) >= td) : x.items;
  const what = (i) => `<span class="owi"><b>${i.k === 'fee' ? L('Абонемент', 'Članarina', 'Membership') : L('Мини-бар', 'Mini-bar', 'Mini-bar')}</b> ${esc(i.k === 'fee' ? i.plan[lang] || i.plan.sr || '' : i.items)}<small>${dmy(i.at.slice(0, 10))} ${hm(i.at)}${i.by ? ` · ${L('записал(а)', 'upisao/la', 'recorded by')} ${esc(i.by)}` : ''}</small></span>`;
  const row = (x) => {
    const l = its(x), sum = (k) => l.reduce((a, i) => a + i[k], 0);
    return `<div class="owr"><a class="owp" href="#/client/${x.id}" title="${esc(L('Открыть карточку клиента', 'Otvori karton člana', 'Open the member card'))}">${avatar(x)}<span><b>${esc(x.name)}</b><small>№ ${x.id}${x.in_gym ? ` · <em>${L('в зале', 'u teretani', 'in the gym')}</em>` : ''}</small></span></a>
      <span class="owf">${x.phone ? `<a href="tel:${esc(x.phone.replace(/[^\d+]/g, ''))}">${esc(x.phone)}</a>` : '—'}</span>
      <span class="oww">${l.slice(0, 2).map(what).join('')}${l.length > 2 ? `<a href="#/client/${x.id}" class="owm">${L('и ещё', 'i još', 'and')} ${l.length - 2}${lang === 'en' ? ' more' : ''}</a>` : ''}</span>
      <span class="owz"><i>${L('Взял на', 'Uzeo za', 'Taken')}</i><b class="mono">${din(sum('full'))}</b></span>
      <span class="owz"><i>${L('Оплатил', 'Platio', 'Paid')}</i><b class="mono">${din(sum('paid'))}</b></span>
      <span class="owz rd"><i>${L('Должен', 'Duguje', 'Owes')}</i><b class="mono">${din(sum('left'))}</b></span>
      <span class="owb"><button type="button" class="b o sm" data-op="full" data-id="${x.id}">${L('Полностью', 'U celosti', 'In full')}</button><button type="button" class="b w sm" data-op="part" data-id="${x.id}">${L('Частично', 'Delimično', 'Part')}</button></span></div>`;
  };
  const eq = (s, k, v, c = '') => `<span class="${c}">${s ? `<i>${s}</i>` : ''}<small>${k}</small><b>${din(v)}</b></span>`;
  box.innerHTML = `<div class="hcard owc"><div class="hch"><h3>${ic('users')}${L('Кто не заплатил', 'Ko nije platio', 'Who has not paid')}</h3>
      <div class="segl">${[['all', L('Все', 'Svi', 'All'), d.owe.n, d.owe.total], ['today', L('Сегодня', 'Danas', 'Today'), d.owe.n_today, d.owe.today]].map(([k, n, c, v]) => `<button type="button" data-ot="${k}" class="${k === tab ? 'on' : ''}">${n} · ${c}<span class="mono"> · ${din(v)} ${cu()}</span></button>`).join('')}</div>
      <button type="button" class="b w sm" id="owd">${ic('chart')}${L('Расчёт и периоды', 'Obračun i periodi', 'Breakdown and periods')}</button></div>
    <div class="owq"><strong>${L('Сегодня', 'Danas', 'Today')}:</strong>${eq('', L('продано', 'prodato', 'sold'), d.sold)}${eq('−', L('не заплатили', 'nije plaćeno', 'not paid'), d.debt, 'rd')}${eq('+', L('вернули старые долги', 'vraćeni stari dugovi', 'old debts paid back'), d.back, 'gn')}${eq('=', L('должно быть денег', 'treba da bude novca', 'money you should have'), d.got, 'eq')}</div>
    <div class="owr h"><span>${L('Клиент', 'Član', 'Member')}</span><span>${L('Телефон', 'Telefon', 'Phone')}</span><span>${L('За что', 'Za šta', 'What for')}</span><span>${L('Взял на', 'Uzeo za', 'Taken')}</span><span>${L('Оплатил', 'Platio', 'Paid')}</span><span>${L('Должен', 'Duguje', 'Owes')}</span><span>${L('Принять оплату', 'Naplati dug', 'Take payment')}</span></div>
    ${rows.map(row).join('') || `<div class="empty">${L('Сегодня в долг никто не брал', 'Danas niko nije uzeo na dug', 'Nobody took anything on credit today')}</div>`}
    ${src.length > lim ? `<button type="button" class="hmore" id="owa">${S.owAll ? L('Свернуть', 'Skupi', 'Show less') : `${L('Показать всех', 'Prikaži sve', 'Show all')} · ${src.length}`}</button>` : ''}</div>`;
  $$('[data-ot]', box).forEach(b => b.onclick = () => { if (S.homeEdit) return; S.owTab = b.dataset.ot; oweTable(box, d); });
  $('#owd', box).onclick = () => { if (!S.homeEdit) moneyDialog(); };
  $('#owa', box) && ($('#owa', box).onclick = () => { S.owAll = !S.owAll; oweTable(box, d); });
  $$('[data-op]', box).forEach(b => b.onclick = () => { if (S.homeEdit) return; const x = d.owe.list.find(z => z.id === +b.dataset.id); debtPay(x.id, x.name, () => { moneyBox(); }, 'all', b.dataset.op); });
}
const bdNav = (id, date, one) => { const td = localToday(), x = date || td; return `<div class="dcnav bdn" id="${id}"><button type="button" class="b w sm" data-bd="-1" aria-label="${L('День назад', 'Dan ranije', 'Previous day')}">‹</button><input type="date" class="inp" value="${x}" aria-label="${L('Выбрать дату', 'Izaberite datum', 'Pick a date')}"><button type="button" class="b w sm" data-bd="1" aria-label="${L('День вперёд', 'Dan kasnije', 'Next day')}">›</button>${date ? `<button type="button" class="b w sm" data-bd="0">${one ? L('Сегодня', 'Danas', 'Today') : L('Сегодня и завтра', 'Danas i sutra', 'Today and tomorrow')}</button>` : ''}</div>`; };
const bdNavBind = (el, date, fn) => {
  if (!el) return;
  onDate($('input', el), fn);
  $$('[data-bd]', el).forEach(b => b.onclick = () => fn(+b.dataset.bd ? addDaysLocal(date || localToday(), +b.dataset.bd) : ''));
};
async function bdayBox(box) {
  if (!box) return;
  const pick = S.bdDate || localToday(), r = await api(`/api/admin/clients?filter=birthday&limit=500&date=${pick}`).catch(() => null);
  if (!r || !box.isConnected || pick !== (S.bdDate || localToday())) return;
  const td = localToday(), lim = 4;
  const rk = (c) => c.in_gym ? 0 : ['staff', 'active', 'expiring'].includes(c.status) ? 1 : 2;
  const day = (k) => {
    const ds = pick || addDaysLocal(td, k), all = r.clients.filter(c => c.birthday?.slice(5) === ds.slice(5)).sort((a, b) => rk(a) - rk(b)), list = S.bdAll ? all : all.slice(0, lim);
    return { n: all.length, html: `<div class="bdsep ${k ? 'tm' : 'td'}"><b>${bdDayName(ds)}</b><span>${dmy(ds)}</span><i></i><em>${all.length || L('нет', 'nema', 'none')}</em></div>` + list.map(c => {
      const y = +c.birthday.slice(0, 4), age = +ds.slice(0, 4) - y;
      return `<div class="bdr"><a class="owp" href="#/client/${c.id}">${avatar(c)}<span><b>${esc(c.name)}</b><small>№ ${c.id}${c.in_gym ? ` · <em>${L('в зале', 'u teretani', 'in the gym')}</em>` : ''}</small></span></a>
        <span class="bda"><b>${y > 1920 && age > 0 ? `${L('исполняется', 'puni', 'turns')} ${t.stt.years(age)}` : '—'}</b><small>${dmy(c.birthday)}</small></span>
        <span class="owf">${c.phone ? `<a href="tel:${esc(c.phone.replace(/[^\d+]/g, ''))}">${esc(c.phone)}</a>` : '—'}</span>
        <span class="bdp">${statusPill(c)}<small>${c.plan_id && c.status !== 'staff' ? `${esc(planNameById(c.plan_id))}${c.end_date ? ` · ${L('до', 'do', 'until')} ${dmy(c.end_date)}` : ''}` : ''}</small></span>
        <span class="bdv"><i>${L('Последний визит', 'Poslednji dolazak', 'Last visit')}</i><b>${c.last_visit ? dmy(c.last_visit.slice(0, 10)) : '—'}</b></span></div>`; }).join('') };
  };
  const dd = [0].map(day), bn = dd.reduce((q, x) => q + x.n, 0), more = dd.some(x => x.n > lim);
  box.innerHTML = `<div class="hcard"><div class="hch"><h3>${ic('gift')}${L('Дни рождения', 'Rođendani', 'Birthdays')}</h3>${bdNav('bdhn', S.bdDate || '', 1)}<a class="b w sm" href="#/bdays?d=${S.bdDate || ''}">${L('Открыть списком', 'Otvori spisak', 'Open the list')}</a></div>
    ${bn ? `<div class="bdr h"><span>${L('Клиент', 'Član', 'Member')}</span><span>${L('Возраст', 'Godine', 'Age')}</span><span>${L('Телефон', 'Telefon', 'Phone')}</span><span>${L('Абонемент', 'Članarina', 'Membership')}</span><span>${L('Последний визит', 'Poslednji dolazak', 'Last visit')}</span></div>` : ''}${dd.map(x => x.html).join('')}
    ${more ? `<button type="button" class="hmore" id="bda">${S.bdAll ? L('Свернуть', 'Skupi', 'Show less') : `${L('Показать всех', 'Prikaži sve', 'Show all')} · ${bn}`}</button>` : ''}</div>`;
  bdNavBind($('#bdhn', box), S.bdDate || '', (x) => { S.bdDate = x === localToday() ? '' : x; S.bdAll = false; bdayBox(box); });
  $('#bda', box) && ($('#bda', box).onclick = () => { S.bdAll = !S.bdAll; bdayBox(box); });
}
function moneyDialog() {
  const dlg = modal(`<div class="mh"><div><h2>${L('Деньги и долги', 'Novac i dugovi', 'Money and debts')}</h2><small>${L('Сколько продано, сколько денег должно быть и кто не заплатил', 'Koliko je prodato, koliko novca treba da bude i ko nije platio', 'What was sold, how much money there should be and who has not paid')}</small></div><button class="x" data-close>${ic('x')}</button></div><div class="mb" id="mdb"></div>`, { cls: 'mnym' });
  const box = $('#mdb', dlg);
  let p = 'day', from = '', to = '', seq = 0;
  const my = (m) => { const x = new Intl.DateTimeFormat(LOC[lang], { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(m + '-15T12:00:00Z')); return x[0].toUpperCase() + x.slice(1).replace(/\s*г\.$/, ''); };
  const load = async () => {
    const n0 = ++seq;
    let d; try { d = await api(`/api/admin/money?p=${p}${p === 'c' ? `&from=${from}&to=${to}` : ''}`); } catch (e) { toast(errMsg(e), 'bad'); return; }
    if (!dlg.isConnected || n0 !== seq) return;
    from = d.from; to = d.to;
    const row = (c, s, k, h, g, b, v) => `<div class="mr ${c}"><span><b>${s ? `<i>${s}</i>` : ''}${k}</b>${h ? `<small>${h}</small>` : ''}</span><span class="mono">${din(g)}</span><span class="mono">${din(b)}</span><span class="mono"><b>${din(v)}</b></span></div>`;
    const PS = [['day', L('Сегодня', 'Danas', 'Today')], ['month', L('Этот месяц', 'Ovaj mesec', 'This month')], ['m3', L('3 месяца', '3 meseca', '3 months')], ['m6', L('6 месяцев', '6 meseci', '6 months')], ['y', L('12 месяцев', '12 meseci', '12 months')], ['c', L('Свои даты', 'Svoji datumi', 'Own dates')]];
    const top = Math.max(1, ...d.months.map(x => x.sold)), one = d.p === 'day';
    box.innerHTML = `${can('stats') ? `<div class="segl mps">${PS.map(([k, n]) => `<button type="button" data-mp="${k}" class="${k === d.p ? 'on' : ''}">${n}</button>`).join('')}</div>
      ${one ? '' : `<div class="mpd">${d.p === 'c' ? `<label>${L('С', 'Od', 'From')}<input type="date" class="inp" id="mpf" min="${d.min}" max="${localToday()}" value="${d.from}"></label><label>${L('По', 'Do', 'To')}<input type="date" class="inp" id="mpt" min="${d.min}" max="${localToday()}" value="${d.to}"></label>` : `<span>${ic('cal')}${dmy(d.from)} – ${dmy(d.to)}</span>`}</div>`}` : ''}
      <div class="mt"><div class="mr h"><span></span><span>${L('Зал', 'Teretana', 'Gym')}</span><span>${L('Мини-бар', 'Mini-bar', 'Mini-bar')}</span><span>${L('Всего', 'Ukupno', 'Total')}</span></div>
        ${row('', '', L('Продано', 'Prodato', 'Sold'), L('по полной цене', 'po punoj ceni', 'at full price'), d.gym.sold, d.bar.sold, d.sold)}
        ${row('rd', '−', L('Взяли и не заплатили', 'Uzeli, a nisu platili', 'Taken but not paid'), L('ушло в долг', 'otišlo na dug', 'went on credit'), d.gym.debt, d.bar.debt, d.debt)}
        ${row('gn', '+', L('Вернули старые долги', 'Vraćeni stari dugovi', 'Old debts paid back'), '', d.gym.back, d.bar.back, d.back)}
        ${row('mtt', '=', L('Должно быть денег', 'Treba da bude novca', 'Money you should have'), '', d.gym.got, d.bar.got, d.got)}</div>
      <div class="mw"><div>${ic('cash')}<span><small>${one ? L('Наличными в кассе', 'Gotovina u kasi', 'Cash in the till') : L('Получено наличными', 'Primljeno u gotovini', 'Received in cash')}</small><b>${din(d.cash)} ${cu()}</b></span></div><div>${ic('card')}<span><small>${one ? L('Картой на счёте', 'Karticom na računu', 'By card on the account') : L('Получено картой', 'Primljeno karticom', 'Received by card')}</small><b>${din(d.card)} ${cu()}</b></span></div></div>
      ${d.months.length ? `<div class="mdh"><h3>${L('По месяцам', 'Po mesecima', 'By month')}</h3><span>${L('нажмите на месяц, чтобы открыть его', 'kliknite na mesec da ga otvorite', 'click a month to open it')}</span></div>
      <div class="mt mmt"><div class="mmr h"><span>${L('Месяц', 'Mesec', 'Month')}</span><span>${L('Продано', 'Prodato', 'Sold')}</span><span>${L('В долг', 'Na dug', 'On credit')}</span><span>${L('Вернули', 'Vraćeno', 'Paid back')}</span><span>${L('Получено', 'Primljeno', 'Received')}</span></div>
        ${d.months.slice().reverse().map(x => `<button type="button" class="mmr" data-mm="${x.m}"><span><b>${esc(my(x.m))}</b><u><s style="width:${(x.sold / top * 100).toFixed(1)}%"></s></u></span><span class="mono">${din(x.sold)}</span><span class="mono rd">${din(x.debt)}</span><span class="mono gn">${din(x.back)}</span><span class="mono"><b>${din(x.got)}</b></span></button>`).join('')}</div>` : ''}
      <div class="mdh"><h3>${L('Кто должен сейчас', 'Ko trenutno duguje', 'Who owes now')} · ${d.owe.n}</h3><span>${L('абонемент', 'članarina', 'membership')} <b>${din(d.owe.fee)}</b> · ${L('мини-бар', 'mini-bar', 'mini-bar')} <b>${din(d.owe.bar)}</b></span></div>
      <div class="mdl">${d.owe.list.map(x => `<div class="md"><a href="#/client/${x.id}"><b>${esc(x.name)}</b><small>${[x.fee ? `${L('абонемент', 'članarina', 'membership')} ${din(x.fee)}` : '', x.bar ? `${L('мини-бар', 'mini-bar', 'mini-bar')} ${din(x.bar)}` : ''].filter(Boolean).join(' · ')} · ${L('с', 'od', 'since')} ${dmy(x.since.slice(0, 10))}</small></a><strong class="mono">${din(x.total)}</strong><button type="button" class="b w sm" data-mpay="${x.id}">${L('Оплатить', 'Naplati', 'Take payment')}</button></div>`).join('') || `<div class="empty">${L('Никто не должен', 'Niko ne duguje', 'Nobody owes anything')}</div>`}</div>`;
    $$('[data-mp]', box).forEach(b => b.onclick = () => { p = b.dataset.mp; load(); });
    $$('[data-mm]', box).forEach(b => b.onclick = () => { const m = b.dataset.mm; p = 'c'; from = m + '-01'; to = addDaysLocal(addDaysLocal(from, 32).slice(0, 7) + '-01', -1); load(); box.closest('.modal').scrollTop = 0; });
    if ($('#mpf', box)) { onDate($('#mpf', box), (v) => { from = v; if (to < from) to = from; load(); }); onDate($('#mpt', box), (v) => { to = v; if (from > to) from = to; load(); }); }
    $$('.md a', box).forEach(a => a.addEventListener('click', () => dlg.close()));
    $$('[data-mpay]', box).forEach(b => b.onclick = () => { const x = d.owe.list.find(z => z.id === +b.dataset.mpay); debtPay(x.id, x.name, () => { load(); moneyBox(); }); });
  };
  load();
}
const bkEyes = (root) => $$('[data-bk]', root).forEach(el => { if (el.querySelector(':scope>.hbe')) return; const x = document.createElement('span'); x.className = 'hbe'; x.setAttribute('role', 'button'); x.dataset.tt = L('Убрать с главной', 'Ukloni sa početne', 'Remove from the home screen'); x.innerHTML = EYE_OFF; el.appendChild(x); });
const hbSave = async (hidden) => { S.homeBlk = { ...(S.homeBlk || {}), hidden }; try { S.homeBlk = await api('/api/admin/home-blocks', { method: 'PUT', body: { hidden } }); } catch (e) { toast(errMsg(e), 'bad'); } };
const hbHidden = () => S.homeBlk?.hidden || ['s_in', 's_vis', 's_rev', 's_exp'];
const canBar = () => can('bar_sell') || can('bar_manage');
const cashMust = (x) => x.open_cash == null ? null : x.open_cash + x.gym.cash + x.bar.cash;
const diffTag = (d) => d === 0 ? `<em class="dfok">${L('сходится', 'slaže se', 'matches')}</em>` : d < 0 ? `<em class="dfno">${L('не хватает', 'manjak', 'short')} ${din(-d)} ${cu()}</em>` : `<em class="dfup">${L('лишние', 'višak', 'over')} ${din(d)} ${cu()}</em>`;
const cfgCol = (cls, icn, name, rows, foot = '') => `<div class="cfg ${cls}"><h5>${ic(icn, 'ic tiny')}${name}</h5>${rows.map(([k, v, c]) => `<div class="cfl ${c || ''}"><span>${k}</span><b class="mono">${v}</b></div>`).join('')}${foot}</div>`;
const shName = (n, w) => `${L('Смена', 'Smena', 'Shift')} ${n}${w ? `<em class="shw">${esc(w)}</em>` : ''}`;
function cashFlow(x, live) {
  const must = cashMust(x), m = (v) => v == null ? '—' : `${din(v)} ${cu()}`, card = x.gym.card + x.bar.card, debt = (x.gym.debt || 0) + (x.bar.debt?.total || 0), ct = x.counts;
  const got = (v, need) => [[L('Посчитали', 'Izbrojano', 'Counted'), v == null ? L('не вводили', 'nije upisano', 'not entered') : m(v), 'cnt']].concat(need != null && v != null ? [['', diffTag(v - need), 'df']] : []);
  return `<div class="cflow">${cfgCol('ca', 'cash', L('Наличные (кэш)', 'Gotovina (keš)', 'Cash'), [[L('Начальная сумма', 'Početno stanje', 'Opening cash'), x.open_cash == null ? L('не указана', 'nije upisano', 'not set') : m(x.open_cash)], [L('+ за смену', '+ u smeni', '+ in the shift'), m(x.gym.cash + x.bar.cash)], [L('Должно быть в кассе', 'Treba da bude u kasi', 'Should be in the till'), m(must), 'tt'], ...(live ? [] : got(x.close_cash, must))], live ? `<button type="button" class="b w sm" id="dcst">${ic('edit', 'ic tiny')}${x.worker ? L('Изменить сумму', 'Izmeni iznos', 'Edit amount') : L('Ввести имя и сумму', 'Upiši ime i iznos', 'Enter name and amount')}</button>` : '')}
    ${cfgCol('cb', 'card', L('Банковская карта', 'Platna kartica', 'Bank card'), [[L('Зал', 'Teretana', 'Gym'), m(x.gym.card)], [L('Мини-бар', 'Mini-bar', 'Mini-bar'), m(x.bar.card)], [L('Всего по карте', 'Ukupno karticom', 'Card total'), m(card), 'tt'], ...(live ? [] : got(x.close_card, card))])}
    ${cfgCol('cd', 'clock', L('В долг', 'Na dug', 'On credit'), [[L('Зал', 'Teretana', 'Gym'), m(x.gym.debt || 0)], [L('Мини-бар', 'Mini-bar', 'Mini-bar'), m(x.bar.debt?.total || 0)], [L('Всего в долг', 'Ukupno na dug', 'Credit total'), m(debt), 'tt']], `<small>${L('в кассу и в итог не входит', 'ne ulazi u kasu ni u ukupno', 'not part of the till or the total')}</small>`)}
    ${x.close_note ? `<span class="cfn">${esc(x.close_note)}</span>` : ''}${ct ? `<span class="cfn">${L('Товар пересчитан', 'Roba prebrojana', 'Stock counted')} (${ct.n}): ${ct.diff.length ? ct.diff.map(z => `<b>${esc(z.name)} ${z.was} → ${z.real}</b>`).join(', ') : L('всё сходится', 'sve se slaže', 'all matches')}${ct.only && ct.diff.length ? ` · ${L('остаток не изменён', 'stanje nije menjano', 'stock not changed')}` : ''}</span>` : ''}</div>`;
}
const wkField = (d, v = '') => `<label class="fld"><span>${L('Имя сотрудника на смене', 'Ime zaposlenog u smeni', 'Name of the person on shift')} <em class="req">${t.reg.req}</em></span><input class="inp big" id="oswk" maxlength="40" autocomplete="off" list="oswl" placeholder="${esc(L('Например: Марко', 'Npr.: Marko', 'E.g. Marko'))}" value="${esc(v)}"><datalist id="oswl">${(d.workers || []).map(w => `<option value="${esc(w)}"></option>`).join('')}</datalist></label>`;
const wkOk = (inp) => { if (/\p{L}{2}/u.test(inp.value)) return true; inp.classList.add('err'); inp.focus(); toast(t.err[inp.value.trim() ? 'worker_bad' : 'worker_required'], 'bad'); return false; };
async function openShiftDlg(done, edit) {
  const d = await api('/api/admin/day-cash').catch(e => { toast(errMsg(e), 'bad'); return null; });
  if (!d) return;
  const v = d.cur.open_cash, lock = edit && d.cur.worker;
  const m = modal(`<div class="mh"><div><h2>${edit ? `${L('Смена', 'Smena', 'Shift')} ${d.cur.n}` : L('Открыть смену', 'Otvori smenu', 'Open shift')}</h2><small>${lock ? L('Начальная сумма', 'Početno stanje', 'Opening cash') : edit ? L('Кто на смене и начальная сумма', 'Ko je u smeni i početno stanje', 'Who is on shift and the opening cash') : `${L('Смена', 'Smena', 'Shift')} ${d.cur.n}`} · ${localNow()}</small></div><button class="x" data-close>${ic('x')}</button></div>
    <div class="mb">${lock ? `<div class="wkl">${ic('lock')}<span><b>${esc(lock)}</b><small>${L('Смену открыл этот сотрудник. Имя нельзя менять, пока смена открыта.', 'Ovaj zaposleni je otvorio smenu. Ime se ne može menjati dok je smena otvorena.', 'This person opened the shift. The name cannot be changed while the shift is open.')}</small></span></div>` : wkField(d)}<label class="fld"><span>${L('Сколько наличных в кассе в начале смены', 'Koliko gotovine je u kasi na početku smene', 'Cash in the till at the start of the shift')}, ${cu()} <em class="req">${t.reg.req}</em></span><input class="inp big" id="osc" type="number" min="0" step="1" inputmode="numeric" value="${v ?? ''}"></label>
      <p class="muted" style="font-size:13px;margin:0">${edit && v == null ? L('Смена идёт, а сумма на начало не указана. Посчитайте наличные и введите: без этого программа не сможет сверить кассу в конце смены.', 'Smena je u toku, a početno stanje nije upisano. Izbrojte gotovinu i upišite: bez toga program ne može da uporedi kasu na kraju smene.', 'The shift is running without an opening amount. Count the cash and enter it, otherwise the till cannot be checked at the end.') : edit ? L('С этой суммой программа сравнит деньги при закрытии смены.', 'Sa ovim iznosom program poredi novac pri zatvaranju smene.', 'The program compares the money with this amount when the shift closes.') : v == null ? L('Прошлую смену закрыли без подсчёта денег — посчитайте и введите.', 'Prošla smena je zatvorena bez brojanja — izbrojte i upišite.', 'The last shift was closed without counting — count and enter it.') : L('Подставлена сумма, которую посчитали при закрытии прошлой смены.', 'Upisan je iznos izbrojan pri zatvaranju prošle smene.', 'This is the amount counted when the last shift was closed.')}</p>
      <div class="osi"><div class="ca">${ic('cash')}<span><b>${L('Наличные считаются отдельно', 'Gotovina se računa posebno', 'Cash is counted separately')}</b><small>${L('В кассу входят только деньги, которые оплатили наличными.', 'U kasu ulazi samo novac koji je plaćen gotovinom.', 'Only money paid in cash goes into the till.')}</small></span></div>
        <div class="cd">${ic('clock')}<span><b>${L('Оплата в долг не входит в наличные', 'Dug ne ulazi u gotovinu', 'Credit is not part of the cash')}</b><small>${L('Долг не добавляйте к сумме, которую оплатили наличными.', 'Dug ne dodajte iznosu koji je plaćen gotovinom.', 'Do not add credit to the amount paid in cash.')}</small></span></div>
        <div class="cb">${ic('card')}<span><b>${L('Банковская карта не входит в общую сумму', 'Platna kartica ne ulazi u ukupan iznos', 'Card payments are not part of the total')}</b><small>${L('Оплату картой не добавляйте к наличным, её вводят отдельно при закрытии смены.', 'Plaćanje karticom ne dodajte gotovini, upisuje se posebno pri zatvaranju smene.', 'Do not add card payments to the cash, they are entered separately when closing the shift.')}</small></span></div></div>
      <div class="acts"><button class="b w big" data-close style="margin-left:auto">${t.reg.cancel}</button><button class="b g big" id="osok">${ic('check')}${edit ? t.bar.save : L('Открыть смену', 'Otvori smenu', 'Open shift')}</button></div></div>`, { cls: 'sm osm' });
  const inp = $('#osc', m), wk = $('#oswk', m), first = wk || inp; first.focus(); first.select();
  if (wk) wk.oninput = () => wk.classList.remove('err'); inp.oninput = () => inp.classList.remove('err');
  $('#osok', m).onclick = async () => {
    const x = inp.value.trim();
    if (wk && !wkOk(wk)) return;
    if (!/^\d+$/.test(x)) { inp.classList.add('err'); inp.focus(); toast(L('Введите, сколько наличных в кассе', 'Upišite koliko gotovine ima u kasi', 'Enter the cash in the till'), 'bad'); return; }
    const b = $('#osok', m); b.disabled = true;
    try { await api(`/api/admin/cash-shift/${edit ? 'open-cash' : 'open'}`, { method: 'POST', body: { cash: +x, worker: wk ? wk.value : undefined } }); m.close(); toast(edit ? L('Сохранено', 'Sačuvano', 'Saved') : L('Смена открыта', 'Smena je otvorena', 'Shift opened'), 'ok'); done(); } catch (e) { toast(errMsg(e), 'bad'); b.disabled = false; }
  };
}
const nagPut = () => {
  const main = $('#main'), old = $('#cnag'), want = S.needCash && !location.hash.startsWith('#/door');
  if (!main) return;
  if (!want) { old?.remove(); return; }
  if (old && old === main.firstElementChild && old.dataset.k === (S.needName ? 'n' : 'c')) return;
  old?.remove();
  const nm = S.needName;
  main.insertAdjacentHTML('afterbegin', `<div class="cnag" id="cnag" role="alert" data-k="${nm ? 'n' : 'c'}">${ic(nm ? 'user' : 'cash')}<div><b>${nm ? L('Введите имя сотрудника на смене', 'Upišite ime zaposlenog u smeni', 'Enter who is on shift') : L('Введите начальную сумму в кассе', 'Upišite početno stanje kase', 'Enter the opening cash')}</b><small>${nm ? L('Смена идёт, а имя не указано. Впишите имя и сколько наличных было в начале.', 'Smena je u toku, a ime nije upisano. Upišite ime i koliko je gotovine bilo na početku.', 'The shift is running without a name. Enter the name and the opening cash.') : L('Смена идёт, а сумма на начало не указана. Посчитайте наличные и впишите.', 'Smena je u toku, a početno stanje nije upisano. Izbrojte gotovinu i upišite.', 'The shift is running without an opening amount. Count the cash and enter it.')}</small></div><button type="button" class="b k" id="cnagb">${ic('edit')}${nm ? L('Ввести имя', 'Upiši ime', 'Enter name') : L('Ввести сумму', 'Upiši iznos', 'Enter amount')}</button></div>`);
  $('#cnagb').onclick = () => openShiftDlg(nagDone, true);
};
const nagDone = () => { nagCheck(); const b = $('#dayc'); if (b) dayCash(b); };
async function nagCheck() {
  if (!S.me || !(can('bar_sell') || can('payments'))) return;
  const r = await api('/api/admin/shift-state').catch(() => null);
  if (!r) return;
  S.needName = !!r.need_name; S.needCash = !!r.need_cash || S.needName; nagPut();
  if (!S.needCash || location.hash.startsWith('#/door') || document.querySelector('.dim')) return;
  const a = document.activeElement;
  if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.value) return;
  const k = `xgnag:${r.key}`, last = +(sessionStorage.getItem(k) || 0);
  if (Date.now() - last < 30 * 60000) return;
  sessionStorage.setItem(k, Date.now());
  openShiftDlg(nagDone, true);
}
async function closeShiftDlg(done) {
  let d, pr, lv;
  try { [d, pr, lv] = await Promise.all([api('/api/admin/day-cash'), canBar() ? api('/api/admin/products') : null, can('checkin') ? api('/api/admin/visits/live') : null]); } catch (e) { toast(errMsg(e), 'bad'); return; }
  const c = d.cur, tot = c.gym.total + c.bar.total, must = cashMust(c), cash = c.gym.cash + c.bar.cash, card = c.gym.card + c.bar.card, debt = (c.gym.debt || 0) + (c.bar.debt?.total || 0), inn = lv?.in_gym || [], nk = inn.reduce((a, v) => a + v.keys.length, 0);
  if (!c.open) { toast(t.err.shift_closed || L('Смена уже закрыта', 'Smena je već zatvorena', 'The shift is already closed'), 'bad'); done(); return; }
  const dlg = modal(`<div class="mh"><div><h2>${L('Закрыть смену', 'Zatvori smenu', 'Close shift')} ${d.cur.n}</h2><small>${esc(c.worker || S.me.name)} · ${c.opened_at ? hm(c.opened_at) : '00:00'} – ${localNow()}</small></div><button class="x" data-close>${ic('x')}</button></div>
    <div class="mb"><div class="xsum"><div><small>${L('Зал', 'Teretana', 'Gym')}</small><b>${din(c.gym.total)} ${cu()}</b></div><div><small>${L('Мини-бар', 'Mini-bar', 'Mini-bar')}</small><b>${din(c.bar.total)} ${cu()}</b></div><div><small>${L('Итого', 'Ukupno', 'Total')}</small><b>${din(tot)} ${cu()}</b></div></div>
      ${c.worker ? '' : `<div class="csb">${wkField(d)}</div>`}
      <div class="csg"><div class="csb cb"><h4>${ic('card')}${L('Банковская карта', 'Platna kartica', 'Bank card')}</h4>
        <div class="csl"><span>${L('Зал', 'Teretana', 'Gym')}</span><b class="mono">${din(c.gym.card)} ${cu()}</b></div>
        <div class="csl"><span>${L('Мини-бар', 'Mini-bar', 'Mini-bar')}</span><b class="mono">${din(c.bar.card)} ${cu()}</b></div>
        <div class="csl tt"><span>${L('Должно быть по карте', 'Treba da bude karticom', 'Should be by card')}</span><b class="mono">${din(card)} ${cu()}</b></div>
        <label class="fld"><span>${L('1. Сумма по карте', '1. Iznos karticom', '1. Card amount')} <em class="req">${t.reg.req}</em></span><input class="inp big" id="csk" type="number" min="0" step="1" inputmode="numeric" placeholder="0" value="${card ? '' : 0}"></label><div id="cskd" class="csd"></div></div>
      <div class="csb ca"><h4>${ic('cash')}${L('Наличные (кэш)', 'Gotovina (keš)', 'Cash')}</h4>
        <div class="csl"><span>${L('Начальная сумма', 'Početno stanje', 'Opening cash')}</span><b class="mono">${c.open_cash == null ? L('не указана', 'nije upisano', 'not set') : `${din(c.open_cash)} ${cu()}`}</b></div>
        <div class="csl"><span>${L('+ наличные за смену', '+ gotovina u smeni', '+ cash in the shift')}</span><b class="mono">${din(cash)} ${cu()}</b></div>
        <div class="csl tt"><span>${L('Должно быть в кассе', 'Treba da bude u kasi', 'Should be in the till')}</span><b class="mono">${must == null ? '—' : `${din(must)} ${cu()}`}</b></div>
        <label class="fld"><span>${L('2. Сколько наличных в кассе', '2. Koliko gotovine ima u kasi', '2. Cash in the till')} <em class="req">${t.reg.req}</em></span><input class="inp big" id="csc" type="number" min="0" step="1" inputmode="numeric" placeholder="0"></label><div id="csd" class="csd"></div></div></div>
      <div class="csx">${ic('clock')}<span><b>${L('В долг за смену', 'Na dug u smeni', 'On credit in the shift')}: ${din(debt)} ${cu()}</b><small>${L('Долг при закрытии не учитывается: не добавляйте его ни к карте, ни к наличным.', 'Dug se pri zatvaranju ne računa: ne dodajte ga ni kartici ni gotovini.', 'Credit is not counted at closing: do not add it to the card or the cash.')}</small></span></div>
      <label class="fld csnt"><span>${L('Комментарий', 'Komentar', 'Comment')} <em>${t.reg.opt}</em></span><input class="inp" id="csn" maxlength="160" placeholder="${esc(L('Например: 5 000 отдали владельцу', 'Npr.: 5.000 predato vlasniku', 'E.g. 5,000 handed to the owner'))}"></label>
      ${pr?.products.length ? `<details class="csb"><summary><h4>${L('Остаток товара', 'Stanje robe', 'Stock on hand')}</h4><small>${!S.me.is_owner ? L('Введите, сколько на самом деле. Разницу увидит главный администратор, остаток на складе не изменится. Пустые строки не записываются.', 'Upišite koliko stvarno ima. Razliku vidi glavni administrator, stanje u magacinu se ne menja. Prazni redovi se ne beleže.', 'Enter what is really there. The main administrator will see the difference, the stock itself does not change. Empty rows are not saved.') : L('Введите, сколько на самом деле. Разница запишется как пересчёт, добавлять продажу не нужно. Пустые строки не меняются.', 'Upišite koliko stvarno ima. Razlika se beleži kao popis, ne treba dodavati prodaju. Prazni redovi se ne menjaju.', 'Enter what is really there. The difference is saved as a count, no need to add a sale. Empty rows do not change.')}</small>${CARET}</summary>
        <div class="cst th"><span>${t.bar.name}</span><span>${L('В программе', 'U programu', 'In program')}</span><span>${L('На деле', 'Stvarno', 'Actual')}</span><span></span></div>${pr.products.map(p => `<div class="cst"><span>${esc(p.name)}</span><b class="mono">${p.stock}</b><input class="inp" type="number" min="0" step="1" inputmode="numeric" data-csp="${p.id}" data-was="${p.stock}" aria-label="${esc(p.name)}"><em></em></div>`).join('')}</details>` : ''}
      ${inn.length ? `<label class="csb cso"><input type="checkbox" id="cso"><span><b>${L(`Вывести всех из зала: ${inn.length}`, `Odjavi sve iz teretane: ${inn.length}`, `Check everyone out: ${inn.length}`)}</b><small>${L(`Все визиты закроются сейчас, ключи (${nk}) отметятся как возвращённые`, `Sve posete se zatvaraju sada, ključevi (${nk}) se beleže kao vraćeni`, `All visits close now, keys (${nk}) are marked as returned`)}</small></span></label>` : ''}
      <div class="acts"><button class="b w big" data-close style="margin-left:auto">${t.reg.cancel}</button><button class="b o big" id="dcok">${ic('check')}${L('Закрыть смену', 'Zatvori smenu', 'Close shift')}</button></div></div>`, { cls: 'csm' });
  const inp = $('#csc', dlg), crd = $('#csk', dlg), wk = $('#oswk', dlg), ok = (v) => /^\d+$/.test(v.trim());
  (wk || (crd.value ? inp : crd)).focus();
  crd.oninput = () => { crd.classList.remove('err'); $('#cskd', dlg).innerHTML = ok(crd.value) ? diffTag(+crd.value - card) : ''; };
  if (crd.value) crd.oninput();
  if (wk) wk.oninput = () => wk.classList.remove('err');
  inp.oninput = () => { inp.classList.remove('err'); $('#csd', dlg).innerHTML = ok(inp.value) && must != null ? diffTag(+inp.value - must) : ''; };
  $$('[data-csp]', dlg).forEach(i => i.oninput = () => { i.classList.remove('err'); const df = +i.value - +i.dataset.was, e = i.nextElementSibling; e.className = i.value.trim() === '' || !df ? '' : df < 0 ? 'dfno' : 'dfup'; e.textContent = i.value.trim() === '' ? '' : df ? (df > 0 ? '+' : '−') + Math.abs(df) : '✓'; });
  $('#dcok', dlg).onclick = async () => {
    if (wk && !wkOk(wk)) return;
    if (!ok(crd.value)) { crd.classList.add('err'); crd.focus(); toast(L('Введите сумму по банковской карте. Если картой не платили, введите 0', 'Upišite iznos karticom. Ako nije bilo kartice, upišite 0', 'Enter the card amount. If there were no card payments, enter 0'), 'bad'); return; }
    if (!ok(inp.value)) { inp.classList.add('err'); inp.focus(); toast(L('Введите, сколько наличных в кассе', 'Upišite koliko gotovine ima u kasi', 'Enter the cash in the till'), 'bad'); return; }
    const f = $$('[data-csp]', dlg).filter(i => i.value.trim() !== '' || i.validity.badInput), wrong = f.find(i => !ok(i.value));
    if (wrong) { wrong.classList.add('err'); wrong.focus(); return; }
    const b = $('#dcok', dlg); b.disabled = true;
    try { const r = await api('/api/admin/cash-shift/close', { method: 'POST', body: { cash: +inp.value, card: +crd.value, worker: wk ? wk.value : undefined, note: $('#csn', dlg).value, counts: f.map(i => ({ id: +i.dataset.csp, was: +i.dataset.was, real: +i.value })), out_all: !!$('#cso', dlg)?.checked } }); dlg.close(); toast(L(`Смена закрыта · ${din(tot)} ${cu()}`, `Smena zatvorena · ${din(tot)} ${cu()}`, `Shift closed · ${din(tot)} ${cu()}`) + (r.out?.n ? ' · ' + L(`вышли: ${r.out.n}`, `odjavljeno: ${r.out.n}`, `checked out: ${r.out.n}`) : ''), 'ok'); done(); loadNotif?.(); } catch (e) { toast(errMsg(e), 'bad'); b.disabled = false; }
  };
}
function outAllDlg(done) {
  api('/api/admin/visits/live').then(d => {
    const n = d.in_gym.length, k = d.in_gym.reduce((a, v) => a + v.keys.length, 0);
    if (!n) return done();
    const m = modal(`<div class="mh"><div><h2>${L('Вывести всех?', 'Odjaviti sve?', 'Check everyone out?')}</h2><small>${L('Сейчас в зале', 'Sada u teretani', 'In the gym now')}: ${n}</small></div><button class="x" data-close>${ic('x')}</button></div>
      <div class="mb"><p>${L(`Все визиты закроются текущим временем, ключи (${k}) отметятся как возвращённые, шкафчики освободятся.`, `Sve posete se zatvaraju sada, ključevi (${k}) se beleže kao vraćeni, ormarići su slobodni.`, `All visits close now, keys (${k}) are marked as returned, lockers become free.`)}</p>
      <div class="acts"><button class="b w big" data-close style="margin-left:auto">${t.reg.cancel}</button><button class="b o big" id="oaok">${ic('logout')}${L('Вывести всех', 'Odjavi sve', 'Check out all')}</button></div></div>`, { cls: 'sm' });
    $('#oaok', m).onclick = async () => { try { const r = await api('/api/admin/visits/checkout-all', { method: 'POST' }); m.close(); toast(L(`Вышли: ${r.n} · ключей возвращено: ${r.keys}`, `Odjavljeno: ${r.n} · vraćeno ključeva: ${r.keys}`, `Checked out: ${r.n} · keys returned: ${r.keys}`), 'ok'); done(); } catch (e) { toast(errMsg(e), 'bad'); } };
  }).catch(e => toast(errMsg(e), 'bad'));
}
async function dayCash(box) {
  if (!box) return;
  if (!S.cashDay || S.cashDay > localToday()) S.cashDay = localToday();
  const d = await api(`/api/admin/day-cash?date=${S.cashDay}`).catch(() => null);
  if (!d || !box.isConnected) return;
  S.cashDay = d.date;
  const shOpen = S.cashOpen || (S.cashOpen = new Set());
  const n = (v) => `${din(v)} <small>${cu()}</small>`;
  const split = (x) => `<span class="dcm">${L('нал.', 'got.', 'cash')} ${din(x.cash)} · ${L('карта', 'kartica', 'card')} ${din(x.card)}</span>`;
  const block = (g, b) => {
    const gRows = [
      [L('Посещений зала', 'Dolazaka u teretanu', 'Gym visits'), g.visits, null],
      [L('Гости · разовая оплата', 'Gosti · jednokratno', 'Guests · single visit'), g.guests.n, g.guests.sum],
      [L('Продления абонементов', 'Produženja članarina', 'Membership renewals'), g.renew.n, g.renew.sum],
      [L('Членские взносы новых клиентов', 'Članarine novih članova', 'New members’ fees'), g.newm.n, g.newm.sum],
      ...(g.part?.n ? [[L('Погашение долгов за абонемент', 'Naplaćeni dugovi za članarinu', 'Membership debts paid'), g.part.n, g.part.sum]] : []),
    ];
    return `<div class="dcg">
      <div class="dcb"><div class="dcbh"><b>${L('Зал', 'Teretana', 'Gym')}</b>${split(g)}</div>
        <div class="dctr dcth"><span></span><span>${L('Кол-во', 'Broj', 'Qty')}</span><span>${L('Сумма', 'Iznos', 'Amount')}</span></div>
        ${gRows.map(([k, q, v]) => `<div class="dctr"><span>${k}</span><span class="mono">${q}</span><span class="mono">${v == null ? '—' : n(v)}</span></div>`).join('')}
        <div class="dctr dctot"><span>${L('Итого зал', 'Ukupno teretana', 'Gym total')}</span><span></span><span class="mono">${n(g.total)}</span></div>
        ${g.list.length ? `<div class="dcl"><div class="dclh">${L('Кто оплатил', 'Ko je platio', 'Who paid')}</div>${g.list.map(p => `<div class="dcp"><span class="mono muted">${hm(p.at)}</span><span class="dcpn">${p.client_id ? `<a href="#/client/${p.client_id}">${esc(p.name)}</a>` : esc(p.name)}<small>${p.type === 'guest' ? L('Гость', 'Gost', 'Guest') : p.type === 'part' ? L('Погашение долга', 'Naplata duga', 'Debt payment') : p.type === 'new' ? L('Новый клиент', 'Novi član', 'New member') : L('Продление', 'Produženje', 'Renewal')}${p.plan ? ' · ' + esc(p.plan) : ''} · ${p.method === 'card' ? L('карта', 'kartica', 'card') : L('нал.', 'got.', 'cash')}${p.by ? ' · ' + esc(p.by) : ''}${p.due ? `<em class="owt">${L('цена', 'cena', 'price')} ${din(p.due)} · ${L('в долг', 'na dug', 'on credit')} ${din(p.due - p.amount)}</em>` : ''}</small></span><span class="mono">${n(p.amount)}</span></div>`).join('')}</div>` : ''}</div>
      <div class="dcb"><div class="dcbh"><b>${L('Мини-бар', 'Mini-bar', 'Mini-bar')}</b></div>
        <div class="dctr dcth"><span>${L('Товар', 'Artikal', 'Product')}</span><span>${L('Шт.', 'Kom.', 'Pcs')}</span><span>${L('Сумма', 'Iznos', 'Amount')}</span></div>
        ${b.part?.n ? `<div class="dctr"><span>${L('Частичная оплата долгов', 'Delimične uplate dugova', 'Partial debt payments')}</span><span class="mono">${b.part.n}</span><span class="mono">${n(b.part.sum)}</span></div>` : ''}${b.items.length ? b.items.map(x => `<div class="dctr"><span>${esc(x.name)}</span><span class="mono">${x.qty}</span><span class="mono">${n(x.sum)}</span></div>`).join('') : `<div class="dctr dce"><span>${L('Продаж ещё не было', 'Još nema prodaje', 'No sales yet')}</span></div>`}
        ${b.free_qty ? `<div class="dctr dcfr"><span>${ic('gift', 'ic tiny')}${L('Бесплатно', 'Besplatno', 'Free')}</span><span class="mono">${b.free_qty}</span><span class="mono">0</span></div>` : ''}
        ${b.debt?.total ? `<div class="dctr dcdb"><span>${L('В долг — ещё не оплачено', 'Na dug — još nije plaćeno', 'On credit — not paid yet')}<small>${b.debt.list.map(x => `${x.client_id ? `<a href="#/client/${x.client_id}">${esc(x.name)}</a>` : esc(x.name)} ${din(x.total)}`).join(' · ')}</small></span><span class="mono">${b.debt.list.length}</span><span class="mono">${n(b.debt.total)}</span></div>` : ''}
        <div class="dctr dctot"><span>${L('Итого мини-бар', 'Ukupno mini-bar', 'Mini-bar total')}</span><span class="mono">${b.qty}</span><span class="mono">${n(b.total)}</span></div>
        <div class="dcsp"><div class="ca"><small>${ic('cash', 'ic tiny')}${L('Наличные', 'Gotovina', 'Cash')}</small><b>${n(b.cash)}</b></div><div class="cb"><small>${ic('card', 'ic tiny')}${L('Карта', 'Kartica', 'Card')}</small><b>${n(b.card)}</b></div><div class="cd"><small>${ic('clock', 'ic tiny')}${L('В долг', 'Na dug', 'On credit')}</small><b>${n(b.debt?.total || 0)}</b></div></div><p class="dcspn">${L('Итого = наличные + карта. Долг в итог не входит.', 'Ukupno = gotovina + kartica. Dug ne ulazi u ukupno.', 'Total = cash + card. Credit is not included.')}</p></div>
    </div>`;
  };
  const c = d.cur, empty = !c.gym.list.length && !c.bar.items.length && !c.bar.part?.n && !c.bar.free_qty && !c.gym.visits;
  const tm = (x) => x ? hm(x) : '00:00';
  const past = !d.is_today;
  box.innerHTML = `<div class="dch"><h3>${ic('cash')}${past ? L('Касса за', 'Kasa za', 'Takings for') + ' ' + dmy(d.date) : L('Касса за сегодня', 'Kasa za danas', 'Today’s takings')}</h3>
      <div class="dcnav"><button type="button" class="b w sm" id="dcp" ${d.date <= d.min ? 'disabled' : ''} aria-label="prev">‹</button><input type="date" class="inp" id="dcd" min="${d.min}" max="${d.today}" value="${d.date}"><button type="button" class="b w sm" id="dcn" ${past ? '' : 'disabled'} aria-label="next">›</button>${past ? `<button type="button" class="b w sm" id="dct0">${L('Сегодня', 'Danas', 'Today')}</button>` : ''}</div>
      ${past ? '' : `<span class="dcbtns"><button class="b k sm dcbtn" id="dcsc" ${c.open ? '' : 'disabled'}>${ic('lock')}${L('Закрыть смену', 'Zatvori smenu', 'Close shift')}</button><button class="b g sm dcbtn" id="dcso" ${c.open ? 'disabled' : ''}>${ic('check')}${L('Открыть смену', 'Otvori smenu', 'Open shift')}</button></span>`}
      <span class="dcdt ${past ? 'pst' : ''}"><small>${L('за день', 'za dan', 'for the day')}</small><b class="dct">${n(d.day_total)}</b></span></div>
    ${past ? `<div class="dcsh off"><i></i><span><b>${L('Смен за день', 'Smena za dan', 'Shifts that day')}: ${d.closed.length}</b><small>${d.closed.length ? L('Нажмите на смену, чтобы посмотреть её таблицу', 'Kliknite na smenu da vidite tabelu', 'Click a shift to see its table') : L('В этот день смены не закрывали', 'Tog dana smene nisu zatvarane', 'No shifts were closed that day')}</small></span></div>
    ${empty ? '' : `<div class="dcnote">${d.closed.length ? L('После закрытия последней смены', 'Posle zatvaranja poslednje smene', 'After the last shift was closed') : L('Весь день без закрытия смены', 'Ceo dan bez zatvaranja smene', 'The whole day without closing a shift')}</div>` + block(c.gym, c.bar)}` : `<div class="dcsh ${c.open ? 'on' : 'off'}"><i></i><span><b>${c.open ? shName(c.n, c.worker) : L('Смена закрыта', 'Smena je zatvorena', 'Shift is closed')}</b><small>${c.open ? L('Смена открыта', 'Smena je otvorena', 'Shift is open') + (c.opened_at && c.opened_at.slice(11) !== '00:00:00' ? ` ${L('с', 'od', 'since')} ${hm(c.opened_at)}` : '') + (c.worker ? '' : ` · ${L('имя не указано', 'ime nije upisano', 'no name')}`) : L('Нажмите «Открыть смену», чтобы начать новую', 'Kliknite „Otvori smenu“ da započnete novu', 'Press “Open shift” to start a new one')}</small></span><span class="dcss">${L('Итого смены', 'Ukupno smene', 'Shift total')}<b>${n(c.gym.total + c.bar.total)}</b></span></div>${c.open ? cashFlow(c, true) : ''}
    ${c.open || !empty ? (!c.open ? `<div class="dcnote">${L('Оплаты после закрытия смены — они войдут в следующую смену', 'Uplate posle zatvaranja smene — ulaze u sledeću smenu', 'Payments after the shift was closed — they go to the next shift')}</div>` : '') + block(c.gym, c.bar) : ''}`}
    ${d.closed.length ? `<div class="dcold"><div class="dcoh">${past ? L('Закрытые смены', 'Zatvorene smene', 'Closed shifts') + ' · ' + dmy(d.date) : L('Закрытые смены за сегодня', 'Zatvorene smene danas', 'Shifts closed today')}</div>${d.closed.map((x, i) => `<details class="dcs" data-sid="${x.id}" ${shOpen.has(x.id) ? 'open' : ''}><summary><span class="dcsn">${shName(d.closed.length - i, x.worker)}</span><span class="mono">${tm(x.opened_at)} – ${hm(x.closed_at)}</span><small>${[x.opened_by ? L('открыл(а)', 'otvorio/la', 'opened by') + ' ' + esc(x.opened_by) : '', x.closed_by ? L('закрыл(а)', 'zatvorio/la', 'closed by') + ' ' + esc(x.closed_by) : ''].filter(Boolean).join(' · ')}</small><b class="mono">${n(x.gym.total + x.bar.total)}</b>${CARET}${cashFlow(x)}</summary>${block(x.gym, x.bar)}</details>`).join('')}</div>` : ''}`;
  $$('details.dcs', box).forEach(el => el.addEventListener('toggle', () => { const id = +el.dataset.sid; if (el.open) shOpen.add(id); else shOpen.delete(id); }));
  const goDay = (x) => { S.cashDay = x; dayCash(box); };
  onDate($('#dcd', box), goDay);
  $('#dcp', box).onclick = () => goDay(addDaysLocal(d.date, -1));
  $('#dcn', box).onclick = () => goDay(addDaysLocal(d.date, 1));
  $('#dct0', box) && ($('#dct0', box).onclick = () => goDay(localToday()));
  $('#dcsc', box) && ($('#dcsc', box).onclick = () => closeShiftDlg(() => dayCash(box)));
  $('#dcso', box) && ($('#dcso', box).onclick = () => openShiftDlg(() => dayCash(box)));
  $('#dcst', box) && ($('#dcst', box).onclick = () => openShiftDlg(() => dayCash(box), true));
}
const MOVE_IC = '<svg class="ic" viewBox="0 0 24 24"><path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"/></svg>';
const EYE_OFF = '<svg viewBox="0 0 24 24" class="ic" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3l18 18"/><path d="M10.6 5.1A10.4 10.4 0 0 1 12 5c5.5 0 9 5.5 9.5 7-.3.9-1.2 2.4-2.7 3.8M6.6 6.6C4.4 8 3 10.3 2.5 12c.6 1.8 4 7 9.5 7 1.8 0 3.3-.5 4.6-1.3"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>';
const homeHidden = () => S.home?.hidden || [];
const homeSave = (patch) => { S.home = { ...(S.home || { order: [], hidden: [] }), ...patch }; return api('/api/admin/home-layout', { method: 'PUT', body: patch }).then(h => { S.home = h; }).catch(e => toast(errMsg(e), 'bad')); };
const homeTileDefs = () => [...(hbOn('actions') ? [['a_arrive', 'login', 'checkin'], ['a_guest', 'cash', 'payments'], ['a_pay', 'card', 'payments']] : []), ['visits', 'scan', 'checkin'], ['new', 'add', 'clients'], ['clients', 'users'], ['exp', 'clock'], ['bday', 'gift'], ['bar', 'cup', 'bar_sell|bar_manage'], ['stats', 'chart', 'stats'], ['door', 'qr', 'checkin'], ...(can('admins') ? [['admins', 'lock']] : navOk('settings|gallery') ? [['settings', 'globe']] : [])].filter(x => !x[2] || navOk(x[2]));
function homeTiles(main) {
  S.homeOff?.();
  const box = $('#tiles', main);
  if (!box) return;
  const saved = S.home?.order || [];
  const all = [...box.children];
  const def = all.map(el => el.dataset.k);
  const rk = (k) => { const i = saved.indexOf(k); return i >= 0 ? i : k.startsWith('a_') ? -10 + def.indexOf(k) : 99 + def.indexOf(k); };
  if (saved.length) all.slice().sort((a, b) => rk(a.dataset.k) - rk(b.dataset.k)).forEach(el => box.appendChild(el));
  const SZ = { s: [1, 1], sw: [2, 1], n: [1, 2], w: [2, 2], n3: [1, 3], w3: [2, 3], t: [1, 4], b: [2, 4] }, SZN = Object.keys(SZ);
  const SZT = { n: L('Обычный', 'Običan', 'Normal'), w: L('Широкий ×2', 'Širok ×2', 'Wide ×2'), t: L('Высокий ×2', 'Visok ×2', 'Tall ×2'), b: L('Большой 2×2', 'Veliki 2×2', 'Large 2×2') };
  const szIc = (z) => `<svg class="ic" viewBox="0 0 24 24"><rect x="3" y="3" width="${z === 'w' || z === 'b' ? 18 : 9}" height="${z === 't' || z === 'b' ? 18 : 9}" rx="2"/></svg>`;
  const szOf = (el) => (S.home?.sizes || {})[el.dataset.k];
  const szDraw = (el) => { if (el.querySelector('.trs')) return; const b = document.createElement('span'); b.className = 'trs'; b.dataset.rs = el.dataset.k; b.dataset.tt = L('Потяните за угол, чтобы изменить размер', 'Povucite ugao da promenite veličinu', 'Drag the corner to resize'); b.innerHTML = '<svg class="ic" viewBox="0 0 24 24"><path d="M21 11v10H11M21 21L13 13M21 3v4M3 21h4"/></svg>'; el.appendChild(b); };
  [...box.children].forEach(szDraw);
  const fit = () => {
    const cols = getComputedStyle(box).gridTemplateColumns.split(' ').filter(Boolean).length || 4;
    const ph = document.documentElement.classList.contains('ph');
    for (const el of box.children) {
      const big = el.classList.contains('big'), z = szOf(el) || (big ? 'b' : 'n');
      let [w, h] = SZ[z] || SZ.n; w = Math.min(w, cols); if (ph) h = Math.min(h, 2);
      el.style.gridColumn = `span ${w}`; el.style.gridRow = `span ${h}`;
      el.classList.toggle('half', h === 1);
      el.classList.toggle('low', big && (h === 2 || (h === 3 && w === 2)));
      el.classList.toggle('tall', big && h >= 3 && w === 1);
      el.classList.toggle('szb', !big && h >= 3 && w === 2);
    }
  };
  fit();
  if (S.homeFit) removeEventListener('resize', S.homeFit);
  S.homeFit = () => box.isConnected ? fit() : removeEventListener('resize', S.homeFit);
  addEventListener('resize', S.homeFit);
  const btn = $('#hed', main), mayEdit = !!btn;
  if (!mayEdit) S.homeEdit = false;
  const drawRest = () => {
    $('#hrs', main)?.remove();
    if (!S.homeEdit) return;
    const h = homeHidden(), all = homeTileDefs().filter(x => h.includes(x[0])), blk = HB_DEFS().filter(x => !hbOn(x[0]));
    if (!all.length && !blk.length) return;
    const el = document.createElement('div'); el.id = 'hrs'; el.className = 'hrs';
    el.innerHTML = `<span>${L('Скрыто — нажмите, чтобы вернуть', 'Sakriveno — kliknite da vratite', 'Hidden — click to bring back')}:</span>${blk.map(([k, icn, nm, , sh]) => `<button type="button" class="b w sm" data-br="${k}">${ic('add', 'ic tiny')}${esc(sh || nm)}</button>`).join('')}${all.map(([k, icn]) => `<button type="button" class="b w sm" data-hr="${k}">${ic('add', 'ic tiny')}${esc(t.tiles[k === 'bar' && !can('export') ? 'barS' : k][0])}</button>`).join('')}`;
    $('#hen', main).after(el);
    $$('[data-br]', el).forEach(b => b.onclick = () => hbSave(hbHidden().filter(x => x !== b.dataset.br)).then(() => render()));
    $$('[data-hr]', el).forEach(b => b.onclick = () => homeSave({ hidden: homeHidden().filter(x => x !== b.dataset.hr) }).then(() => render()));
  };
  const label = () => { if (!mayEdit) return; btn.innerHTML = S.homeEdit ? `${ic('check')}<span>${L('Готово', 'Gotovo', 'Done')}</span>` : MOVE_IC; let hn = $('#hen', main); if (S.homeEdit && !hn) { hn = document.createElement('div'); hn.id = 'hen'; hn.className = 'hen'; hn.innerHTML = `${MOVE_IC}<span>${L('Перетаскивайте плитки, перечёркнутый глаз убирает любую плитку, отчёт или таблицу', 'Prevlačite pločice; precrtano oko uklanja pločicu, izveštaj ili tabelu', 'Drag the tiles; the crossed eye removes any tile, report or table')}</span><span class="hea"><button type="button" class="b w sm" id="heh">${L('Убрать все плитки', 'Ukloni sve pločice', 'Remove all tiles')}</button><button type="button" class="b w sm" id="hev">${L('Вернуть всё', 'Vrati sve', 'Bring all back')}</button><b>${ic('check')}${L('Готово', 'Gotovo', 'Done')}</b></span>`; $('.hello', main).after(hn); hn.querySelector('b').onclick = () => setEdit(false); $('#heh', hn).onclick = () => homeSave({ hidden: [...new Set([...homeHidden(), ...homeTileDefs().map(x => x[0])])] }).then(() => render()); $('#hev', hn).onclick = async () => { await hbSave([]); await homeSave({ hidden: [] }); render(); }; } else if (!S.homeEdit && hn) hn.remove(); drawRest(); btn.dataset.tt = S.homeEdit ? L('Готово — сохранить порядок', 'Gotovo — sačuvaj raspored', 'Done — save order') : L('Изменить порядок плиток', 'Promeni raspored pločica', 'Rearrange tiles'); btn.setAttribute('aria-label', btn.dataset.tt); btn.classList.toggle('on', !!S.homeEdit); };
  const save = () => { if (!mayEdit) return; const o = [...box.children].map(el => el.dataset.k); const full = [...o, ...(S.home?.order || []).filter(k => !o.includes(k))]; if (JSON.stringify(full) !== JSON.stringify(S.home?.order || [])) homeSave({ order: full }); };
  const setEdit = (on) => { S.homeEdit = on; box.classList.toggle('edit', on); $('.home', main)?.classList.toggle('hedit', on); [...box.children].forEach((el, i) => el.style.setProperty('--jd', `${(i % 3) * -0.09}s`)); label(); if (!on) { save(); S.hbT = 0; }
    $('#hem', main)?.remove();
    if (!on && !box.children.length && !$('[data-bk]', main)) { const e = document.createElement('div'); e.id = 'hem'; e.className = 'cardw hem'; e.innerHTML = `<b>${L('Главный экран пуст', 'Početni ekran je prazan', 'The home screen is empty')}</b><span>${L('Все плитки, отчёты и таблицы скрыты.', 'Sve pločice, izveštaji i tabele su sakriveni.', 'All tiles, reports and tables are hidden.')}</span>${mayEdit ? `<button type="button" class="b k">${ic('add')}${L('Добавить', 'Dodaj', 'Add')}</button>` : ''}`; $('.hello', main).after(e); const b = $('button', e); if (b) b.onclick = () => setEdit(true); }
  };
  setEdit(!!S.homeEdit);
  bkEyes(main);
  $('.home', main).addEventListener('click', (e) => {
    const x = S.homeEdit && e.target.closest('.hbe');
    if (!x) return;
    e.preventDefault(); e.stopPropagation();
    const el = x.closest('[data-bk]'), k = el.dataset.bk, par = el.parentElement;
    hbSave([...hbHidden().filter(z => z !== k), k]).then(() => {
      S.hbT || toast(L('Убрано с главной. Вернуть можно здесь же или в Настройках → Главный экран', 'Uklonjeno sa početne. Vratite ovde ili u Podešavanja → Početni ekran', 'Removed. Bring it back here or in Settings → Home screen'), 'ok');
      S.hbT = 1;
      if (k === 'cash') return render();
      el.remove();
      if (par.matches('.mny,.hks')) { const n = par.children.length; if (n) { par.style.setProperty('--n', n); par.dataset.n = n; } else par.remove(); }
      drawRest();
    });
  }, true);
  if (mayEdit) {
    btn.onclick = () => setEdit(!S.homeEdit);
  }
  const rects = () => new Map([...box.children].map(el => [el, el.getBoundingClientRect()]));
  const flip = (first, skip) => {
    for (const el of box.children) {
      if (el === skip) continue;
      const a = first.get(el), b = el.getBoundingClientRect();
      if (!a) continue;
      const dx = a.left - b.left, dy = a.top - b.top;
      if (!dx && !dy) continue;
      el.style.transition = 'none'; el.style.translate = `${dx}px ${dy}px`;
      requestAnimationFrame(() => requestAnimationFrame(() => { el.style.transition = 'translate .28s cubic-bezier(.2,.8,.2,1)'; el.style.translate = '0 0'; }));
    }
  };
  let hold = null, drag = null, suppress = false;
  box.addEventListener('click', (e) => {
    const hb = S.homeEdit && e.target.closest('[data-hide]');
    if (S.homeEdit || suppress) { e.preventDefault(); e.stopPropagation(); suppress = false; }
    const zb = S.homeEdit && e.target.closest('[data-sz]');
    if (zb) {
      const el = zb.closest('.tile'), k = el.dataset.k, cur = szOf(el) || (el.classList.contains('big') ? 'b' : 'n');
      const nx = SZN[(SZN.indexOf(cur) + 1) % SZN.length], first = rects();
      S.home = { ...(S.home || { order: [], hidden: [] }), sizes: { ...(S.home?.sizes || {}), [k]: nx } };
      szDraw(el); fit(); flip(first);
      homeSave({ sizes: S.home.sizes });
      return;
    }
    if (!hb) return;
    const k = hb.dataset.hide, h = homeHidden();
    const el = hb.closest('.tile'), first = rects();
    el.remove(); fit(); flip(first);
    homeSave({ hidden: [...h.filter(x => x !== k), k] }); drawRest();
    S.hbT || toast(L('Кнопка скрыта. Вернуть можно здесь же или в Настройках → Главный экран', 'Dugme je sakriveno. Vratite ga ovde ili u Podešavanja → Početni ekran', 'Button hidden. Bring it back here or in Settings → Home screen'), 'ok');
    S.hbT = 1;
  }, true);
  box.addEventListener('contextmenu', (e) => { if (S.homeEdit || hold) e.preventDefault(); });
  const place = (cx, cy) => {
    const { el, gx, gy } = drag;
    const r = el.getBoundingClientRect(), sc = r.width / el.offsetWidth || 1;
    const bl = r.left - drag.tx * sc, bt = r.top - drag.ty * sc;
    drag.tx = (cx - gx - bl) / sc; drag.ty = (cy - gy - bt) / sc;
    el.style.translate = `${drag.tx}px ${drag.ty}px`;
  };
  const start = (el, e) => {
    const r = el.getBoundingClientRect();
    el.style.transition = 'none'; el.style.translate = '0 0';
    drag = { el, gx: e.clientX - r.left, gy: e.clientY - r.top, tx: 0, ty: 0, last: 0 };
    el.classList.add('tdrag'); box.classList.add('dragging');
    try { navigator.vibrate?.(15); } catch {}
  };
  const move = (e) => {
    if (!drag) return;
    e.preventDefault();
    place(e.clientX, e.clientY);
    const now = performance.now();
    if (now - drag.last < 110) return;
    const over = document.elementFromPoint(e.clientX, e.clientY)?.closest('#tiles > .tile');
    const el = drag.el;
    if (!over || over === el) return;
    const kids = [...box.children], from = kids.indexOf(el), to = kids.indexOf(over);
    const first = rects();
    if (from < to) over.after(el); else over.before(el);
    drag.last = now;
    fit();
    flip(first, el);
    place(e.clientX, e.clientY);
  };
  const end = () => {
    clearTimeout(hold); hold = null;
    if (!drag) return;
    const { el } = drag;
    drag = null;
    el.style.transition = 'translate .22s cubic-bezier(.2,.8,.2,1), scale .22s, box-shadow .22s';
    el.style.translate = '0 0';
    el.classList.remove('tdrag'); box.classList.remove('dragging');
    setTimeout(() => { el.style.transition = ''; el.style.translate = ''; }, 260);
    suppress = true; setTimeout(() => { suppress = false; }, 350);
    save();
  };
  let rsz = null;
  const rsMove = (e) => {
    if (!rsz) return;
    e.preventDefault();
    const { el, left, top, cw, unit, gap, cols } = rsz;
    const w = Math.min(cols, e.clientX - left > cw * 1.45 ? 2 : 1);
    const n = Math.max(1, Math.min(4, Math.round((e.clientY - top + gap) / unit))), h = document.documentElement.classList.contains('ph') ? Math.min(n, 2) : n;
    const z = Object.keys(SZ).find(k => SZ[k][0] === w && SZ[k][1] === h) || 'n';
    if (z === rsz.z) return;
    rsz.z = z;
    const first = rects();
    S.home = { ...(S.home || { order: [], hidden: [] }), sizes: { ...(S.home?.sizes || {}), [el.dataset.k]: z } };
    fit(); flip(first);
  };
  const rsEnd = () => {
    if (!rsz) return;
    rsz.el.classList.remove('trsz'); box.classList.remove('resizing');
    removeEventListener('pointermove', rsMove); removeEventListener('pointerup', rsEnd); removeEventListener('pointercancel', rsEnd);
    rsz = null; suppress = true; setTimeout(() => { suppress = false; }, 350);
    homeSave({ sizes: S.home?.sizes || {} });
  };
  box.addEventListener('pointerdown', (e) => {
    const el = e.target.closest('#tiles > .tile');
    if (el && S.homeEdit && e.target.closest('[data-rs]') && e.button === 0) {
      e.preventDefault(); e.stopPropagation();
      const r = el.getBoundingClientRect(), br = box.getBoundingClientRect(), sc = br.width / box.offsetWidth || 1;
      const cols = getComputedStyle(box).gridTemplateColumns.split(' ').filter(Boolean).length || 4, gap = (parseFloat(getComputedStyle(box).columnGap) || 12) * sc;
      const cw = (br.width - gap * (cols - 1)) / cols;
      const unit = ((parseFloat(getComputedStyle(box).gridAutoRows) || 69) + (parseFloat(getComputedStyle(box).rowGap) || 12)) * sc;
      rsz = { el, left: r.left, top: r.top, cw, unit, gap, cols, z: szOf(el) || null };
      el.classList.add('trsz'); box.classList.add('resizing');
      addEventListener('pointermove', rsMove, { passive: false }); addEventListener('pointerup', rsEnd); addEventListener('pointercancel', rsEnd);
      return;
    }
    if (!el || e.button > 0 || !mayEdit || e.target.closest('[data-hide]')) return;
    const sx = e.clientX, sy = e.clientY;
    const cancel = () => { clearTimeout(hold); hold = null; removeEventListener('pointermove', pre); };
    const pre = (ev) => { if (Math.hypot(ev.clientX - sx, ev.clientY - sy) > 8) { if (S.homeEdit && !drag) { cancel(); start(el, e); move(ev); } else if (!drag) cancel(); } };
    addEventListener('pointermove', pre);
    addEventListener('pointerup', cancel, { once: true });
    hold = setTimeout(() => { removeEventListener('pointermove', pre); if (!S.homeEdit) setEdit(true); suppress = true; start(el, e); }, S.homeEdit ? 160 : 550);
  });
  addEventListener('pointermove', move, { passive: false });
  addEventListener('pointerup', end);
  addEventListener('pointercancel', end);
  const detach = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end); removeEventListener('hashchange', off); };
  const off = () => { detach(); if (S.homeEdit) { save(); S.homeEdit = false; } };
  S.homeOff = detach;
  addEventListener('hashchange', off);
}

async function pageVisits(main, alive) {
  if (!can('checkin')) { main.innerHTML = `<div class="empty">${t.err.forbidden}</div>`; return; }
  main.innerHTML = `<div class="ph1"><h1><small>${t.vis.sub}, ${longDate(localToday())}</small>${t.vis.title}</h1>
      <div class="acts">${quickBtns()}<span class="pill ok" style="padding:9px 14px;font-size:13px" id="vc"></span></div></div>
    <div class="g12">
      <div style="display:flex;flex-direction:column;gap:16px">
        <div class="cardw"><div class="ch"><h3>${t.vis.manualT}</h3><small>${t.vis.manualS}</small></div>
          <div style="padding:0 20px 14px;position:relative"><input class="inp" id="ms" placeholder="${esc(t.search)}" style="padding-left:44px" autocomplete="off"><span style="position:absolute;left:34px;top:12px;color:#8b8b93">${ic('search')}</span></div>
          <div class="tbl" id="mr"></div></div>
        <div class="cardw tbl"><div class="ch ingh"><div><h3>${t.vis.inGym} · <span id="ic"></span></h3><small>${t.vis.autoNote}</small></div><span class="inb"><button type="button" class="b w sm" id="outall" disabled>${ic('logout')}${L('Вывести всех', 'Odjavi sve', 'Check out all')}</button><button type="button" class="b w sm colb" id="vcolb" data-tt="${esc(L('Выбрать, какие столбцы видно в таблице', 'Izaberi koje kolone se vide u tabeli', 'Choose which columns are visible'))}"><svg viewBox="0 0 24 24" class="ic" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16M15 4v16"/></svg><span>${L('Столбцы', 'Kolone', 'Columns')}</span><em></em></button></span></div><div id="ing"></div></div>
        <div class="cardw lkc"><div class="ch"><div><h3>${ic('key')} ${t.lk.title}</h3><small id="lks"></small></div><button type="button" class="b w sm lkmode" id="lkmode" data-tt="${esc(L('Нажмите, затем выберите номер шкафчика, у которого сломан замок или потерян ключ', 'Pritisnite, pa izaberite broj ormarića sa pokvarenom bravom ili izgubljenim ključem', 'Press, then pick the locker whose lock is broken or key is lost'))}"><img src="/shared/img/lock-broken.png" alt="">${L('Сломан / потерян', 'Pokvaren / izgubljen', 'Broken / lost')}</button></div><div id="lkm"></div><div class="lkg" id="lkg"></div></div>
      </div>
      <div style="display:flex;flex-direction:column;gap:16px">
        <div class="door"><div class="qr" id="dq"></div><div><b>${t.vis.door}</b><p>${t.vis.doorText}</p><div class="acts"><a class="b lm sm" href="#/door">${ic('qr')}${t.vis.doorOpen}</a><a class="b w sm" href="#/door?print">${t.vis.doorPrint}</a><a class="b w sm" href="#/door?install">${ic('phone')}${L('QR установки (печать)', 'QR za instalaciju (štampa)', 'Install QR (print)')}</a></div></div></div>
        ${can('payments') ? `<div class="cardw" style="padding:16px 20px;display:flex;flex-direction:column;gap:10px"><h3 style="font:600 19px var(--head);text-transform:uppercase">${t.vis.guest}</h3>
          <input class="inp" id="gn" placeholder="${esc(t.vis.guestName)}"><button class="b k" id="gb" style="height:46px">${ic('cash')}${t.vis.guestBtn(din(S.info.plans.find(p => p.kind === 'single')?.price || 300))}</button></div>` : ''}
      </div></div>
    <div class="cardw tbl feedc"><div class="ch ingh"><div><h3>${t.vis.feed}</h3><small>${L('Все входы и выходы за день · хранится 3 месяца', 'Svi ulasci i izlasci za dan · čuva se 3 meseca', 'All check-ins and check-outs of the day · kept for 3 months')}</small></div>
          <div class="fdt"><button type="button" class="b w sm" id="fdp" aria-label="prev">‹</button><input type="date" class="inp" id="fdd"><button type="button" class="b w sm" id="fdn" aria-label="next">›</button><button type="button" class="b w sm colb" id="fcolb" data-tt="${esc(L('Выбрать, какие столбцы видно в таблице', 'Izaberi koje kolone se vide u tabeli', 'Choose which columns are visible'))}"><svg viewBox="0 0 24 24" class="ic" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16M15 4v16"/></svg><span>${L('Столбцы', 'Kolone', 'Columns')}</span><em></em></button></div></div>
          <div class="fsum" id="fsum"></div><div id="feed"></div></div>`;
  bindQuick(main);
  let fresh = new Set();
  const VCW = { name: 'minmax(120px,1fr)', key: '90px', in: '58px', time: '84px', plan: 'minmax(102px,120px)', end: '84px', status: 'minmax(96px,auto)' };
  const VCK = ['name', 'key', 'in', 'time', 'plan', 'end', 'status'];
  const vhid = new Set((() => { try { return JSON.parse(localStorage.xg_vis_hide || '[]'); } catch { return []; } })().filter(k => k !== 'name' && VCW[k]));
  const vColName = (k) => ({ name: t.cl.name, key: t.lk.col, in: t.vis.in, time: t.vis.time, plan: t.cl.plan, end: t.cl.until, status: t.cl.status })[k];
  const vCols = () => `grid-template-columns:${VCK.filter(k => !vhid.has(k)).map(k => VCW[k]).join(' ')} 40px`;
  const vColsMenu = (anchor) => ddMenu(anchor, `<div class="ddt">${L('Что показывать в таблице', 'Šta prikazati u tabeli', 'Show in table')}</div>` + VCK.map(k => `<button data-v="${k}" class="colo" ${k === 'name' ? 'disabled' : ''}><span class="ckb ${vhid.has(k) ? '' : 'on'}">${ic('check')}</span>${esc(vColName(k))}${k === 'name' ? `<small>${L('всегда', 'uvek', 'always')}</small>` : ''}</button>`).join('') + (vhid.size ? `<button data-v="all" class="colr">${L('Показать все столбцы', 'Prikaži sve kolone', 'Show all columns')}</button>` : ''), (k) => {
    if (k === 'all') vhid.clear(); else if (k !== 'name') { if (vhid.has(k)) vhid.delete(k); else vhid.add(k); }
    try { localStorage.xg_vis_hide = JSON.stringify([...vhid]); } catch {}
    load().then(() => { const b = $('#vcolb'); if (b) vColsMenu(b); });
  }, 'cols');
  const FCW = { in: '64px', name: 'minmax(200px,1fr)', out: '76px', dur: '90px', keys: '130px', kret: '170px', ev: '170px', src: '96px' };
  const FCK = ['name', 'in', 'out', 'dur', 'keys', 'kret', 'ev', 'src'];
  const fhid = new Set((() => { try { return JSON.parse(localStorage.xg_feed_hide || '[]'); } catch { return []; } })().filter(k => k !== 'name' && FCW[k]));
  const fName = (k) => ({ in: L('Вход', 'Ulaz', 'In'), name: t.cl.name, out: L('Выход', 'Izlaz', 'Out'), dur: L('В зале', 'U teretani', 'Time'), keys: L('Ключи', 'Ključevi', 'Keys'), kret: L('Возврат ключа', 'Povrat ključa', 'Key return'), ev: L('Статус', 'Status', 'Status'), src: L('Как', 'Kako', 'How') })[k];
  const fs = S.fsort || (S.fsort = (() => { try { return JSON.parse(localStorage.xg_fsort || 'null'); } catch { return null; } })() || { k: 'in', dir: 'desc' });
  if (!S.fday || S.fday > localToday()) S.fday = localToday();
  let fseq = 0;
  const kState = (v) => !v.keys.length ? 'none' : !v.checkout_at ? 'hold' : v.auto_closed ? (v.key_ok ? 'auto' : 'miss') : 'back';
  const evState = (v) => v.status === 'denied' ? 'denied' : !v.checkout_at ? 'in' : v.auto_closed ? 'auto' : 'out';
  const loadFeed = async () => {
    const my = ++fseq;
    const r = await api(`/api/admin/visits/feed?date=${S.fday}`).catch(() => null);
    if (!r || my !== fseq || !alive() || !$('#feed')) return;
    const fd = $('#fdd'); fd.min = r.min; fd.max = r.today; fd.value = r.day; S.fday = r.day;
    $('#fdp').disabled = r.day <= r.min; $('#fdn').disabled = r.day >= r.today;
    const coll = new Intl.Collator('sr-Latn', { sensitivity: 'base', numeric: true });
    const KR = { miss: 0, hold: 1, auto: 2, back: 3, none: 4 }, ER = { denied: 0, in: 1, auto: 2, out: 3 };
    const kv = { in: (v) => v.checkin_at, name: (v) => v.name || '', out: (v) => v.checkout_at || '~', dur: (v) => v.minutes ?? -1, keys: (v) => v.keys.length ? (keySide(v.keys[0]) === 'F' ? 1000 : 0) + +String(v.keys[0]).slice(1) : 1e6, kret: (v) => KR[kState(v)], ev: (v) => ER[evState(v)], src: (v) => v.source || '' };
    const rows = [...r.rows].sort((a, b) => { const x = kv[fs.k](a), y = kv[fs.k](b); return (typeof x === 'string' ? coll.compare(x, y) : x - y) * (fs.dir === 'desc' ? -1 : 1); });
    const vis = FCK.filter(k => !fhid.has(k)), gc = `grid-template-columns:${vis.map(k => FCW[k]).join(' ')}`;
    const fh = (k) => `<button class="sth ${fs.k === k ? 'on' : ''}" data-fs="${k}">${esc(fName(k))}${SORT_IC[fs.k === k ? fs.dir : '']}</button>`;
    const reasonTxt = (v) => t.vis['reason' + (v.reason === 'none' ? 'None' : v.reason === 'future' ? 'Future' : 'Expired')];
    const cell = {
      in: (v) => `<span class="mono">${hm(v.checkin_at)}</span>`,
      name: (v) => `<a class="who" href="${v.client_id ? '#/client/' + v.client_id : '#/visits'}">${v.client_id ? avatar({ id: v.client_id, has_photo: v.has_photo, name: v.name }) : `<span class="av o">${ic('user', 'ic tiny')}</span>`}<span><b>${esc(v.name)}</b><small>${v.client_id ? '№ ' + v.client_id : L('гость', 'gost', 'guest')}${v.reason === 'expired' && v.status === 'in' ? ' · ' + L('просрочен', 'istekla', 'expired') : v.reason === 'unpaid' ? ' · ' + L('без оплаты', 'bez uplate', 'unpaid') : ''}</small></span></a>`,
      out: (v) => `<span class="mono">${v.status === 'denied' ? '—' : v.checkout_at ? hm(v.checkout_at) + (v.auto_closed ? `<small class="muted" style="display:block;font-size:10.5px">${L('авто', 'auto', 'auto')}</small>` : '') : '—'}</span>`,
      dur: (v) => `<span class="mono">${v.minutes == null ? '—' : dur(v.minutes)}</span>`,
      keys: (v) => `<span>${v.keys.length ? v.keys.map(keyChip).join('') : '<span class="muted">—</span>'}</span>`,
      kret: (v) => { const k = kState(v); return `<span class="fkr">${k === 'none' ? '<span class="muted">—</span>' : k === 'hold' ? `<span class="pill warn">${L('У клиента', 'Kod člana', 'With member')}</span>` : k === 'miss' ? `<span class="pill bad">${L('Не вернул', 'Nije vratio', 'Not returned')}</span> <button class="b w sm fkb" data-fkb="${v.id}" title="${esc(L('Отметить, что ключ вернули', 'Označi da je ključ vraćen', 'Mark the key as returned'))}">${ic('check', 'ic tiny')}</button>` : `<span class="pill ok">${k === 'auto' ? L('Сдан · авто', 'Vraćen · auto', 'Returned · auto') : L('Вернул', 'Vratio', 'Returned')}</span>`}</span>`; },
      ev: (v) => { const e = evState(v); return `<span>${e === 'denied' ? `<span class="pill bad">${t.vis.denied} · ${esc(reasonTxt(v))}</span>` : e === 'in' ? `<span class="pill ok">${L('В зале', 'U teretani', 'In the gym')}</span>` : e === 'auto' ? `<span class="pill" style="background:var(--pill0)">${L('Закрыт авто', 'Automatski zatvoreno', 'Auto-closed')}</span>` : `<span class="pill" style="background:var(--pill0)">${t.vis.out}</span>`}</span>`; },
      src: (v) => `<span class="muted">${v.source === 'door' ? 'QR' : L('вручную', 'ručno', 'manual')}</span>`,
    };
    const nIn = r.rows.filter(v => v.status === 'in').length, nMiss = r.rows.filter(v => kState(v) === 'miss').length, nHold = r.rows.filter(v => kState(v) === 'hold').length;
    $('#fsum').innerHTML = `<span>${L('Входов', 'Ulazaka', 'Check-ins')}: <b>${nIn}</b></span><span>${L('С ключом', 'Sa ključem', 'With a key')}: <b>${r.rows.filter(v => v.keys.length).length}</b></span>${nHold ? `<span>${L('Ключ у клиента', 'Ključ kod člana', 'Key with member')}: <b>${nHold}</b></span>` : ''}${nMiss ? `<span class="bad">${L('Не вернули ключ', 'Nisu vratili ključ', 'Keys not returned')}: <b>${nMiss}</b></span>` : ''}${r.rows.length - nIn ? `<span>${L('Отказов', 'Odbijeno', 'Denied')}: <b>${r.rows.length - nIn}</b></span>` : ''}`;
    const fdel = can('payments_edit'), gcx = fdel ? gc + ' 34px' : gc;
    $('#feed').innerHTML = r.rows.length ? `<div class="tr th" style="${gcx}">${vis.map(fh).join('')}${fdel ? '<span></span>' : ''}</div>` + rows.map(v => `<div class="tr hv fev ${evState(v)} ${fresh.has(v.id) ? 'new' : ''}" style="${gcx}">${vis.map(k => cell[k](v)).join('')}${fdel ? `<button class="b w sm fdel" data-fdel="${v.id}" title="${esc(L('Удалить запись', 'Obriši zapis', 'Delete entry'))}">${ic('trash')}</button>` : ''}</div>`).join('') : `<div class="empty">${t.vis.emptyFeed}</div>`;
    fresh = new Set();
    const fb = $('#fcolb'); if (fb) { fb.classList.toggle('on', fhid.size > 0); fb.querySelector('em').textContent = fhid.size ? `${FCK.length - fhid.size}/${FCK.length}` : ''; }
    $$('[data-fs]').forEach(b => b.onclick = () => { const k = b.dataset.fs, d0 = ['in', 'out', 'dur'].includes(k) ? 'desc' : 'asc'; S.fsort = fs.k !== k ? { k, dir: d0 } : { k, dir: fs.dir === 'asc' ? 'desc' : 'asc' }; Object.assign(fs, S.fsort); try { localStorage.xg_fsort = JSON.stringify(S.fsort); } catch {} loadFeed(); });
    $$('[data-fdel]').forEach(b => b.onclick = () => {
      const v = r.rows.find(x => x.id === +b.dataset.fdel); if (!v) return;
      const dlg = modal(`<div class="mh"><h2>${L('Удалить запись?', 'Obrisati zapis?', 'Delete entry?')}</h2><button class="x" data-close>${ic('x')}</button></div>
        <div class="mb"><p><b>${esc(v.name)}</b> · ${hm(v.checkin_at)}${v.checkout_at ? ' – ' + hm(v.checkout_at) : ''}</p><p class="muted">${L('Запись исчезнет из ленты, отчётов и истории посещений клиента. Оплаты не затрагиваются.', 'Zapis nestaje iz trake, izveštaja i istorije dolazaka. Uplate se ne menjaju.', 'The entry disappears from the feed, reports and visit history. Payments are not affected.')}</p></div>
        <div class="mf"><button class="b w" data-close>${t.reg.cancel}</button><button class="b rd" id="fdok">${ic('trash')}${L('Удалить', 'Obriši', 'Delete')}</button></div>`, { cls: 'sm' });
      $('#fdok', dlg).onclick = async () => { try { await api(`/api/admin/visits/${v.id}`, { method: 'DELETE' }); dlg.close(); toast(L('Запись удалена', 'Zapis obrisan', 'Entry deleted'), 'ok'); load(); } catch (e) { toast(errMsg(e), 'bad'); } };
    });
    $$('[data-fkb]').forEach(b => b.onclick = async () => { await api(`/api/admin/visits/${b.dataset.fkb}/locker`, { method: 'POST', body: { key_ok: 1 } }).catch(e => toast(errMsg(e), 'bad')); toast(t.lk.backDone, 'ok'); load(); loadNotif(); });
  };
  const fColsMenu = (anchor) => ddMenu(anchor, `<div class="ddt">${L('Что показывать в таблице', 'Šta prikazati u tabeli', 'Show in table')}</div>` + FCK.map(k => `<button data-v="${k}" class="colo" ${k === 'name' ? 'disabled' : ''}><span class="ckb ${fhid.has(k) ? '' : 'on'}">${ic('check')}</span>${esc(fName(k))}${k === 'name' ? `<small>${L('всегда', 'uvek', 'always')}</small>` : ''}</button>`).join('') + (fhid.size ? `<button data-v="all" class="colr">${L('Показать все столбцы', 'Prikaži sve kolone', 'Show all columns')}</button>` : ''), (k) => {
    if (k === 'all') fhid.clear(); else if (k !== 'name') { if (fhid.has(k)) fhid.delete(k); else fhid.add(k); }
    try { localStorage.xg_feed_hide = JSON.stringify([...fhid]); } catch {}
    loadFeed().then(() => { const b = $('#fcolb'); if (b) fColsMenu(b); });
  }, 'cols');
  $('#fcolb').onclick = (e) => { e.preventDefault(); if (document.querySelector('.ddm.cols')) { document.querySelector('.ddm.cols').remove(); return; } fColsMenu($('#fcolb')); };
  onDate($('#fdd'), (x) => { S.fday = x; loadFeed(); });
  $('#fdp').onclick = () => { S.fday = addDaysLocal(S.fday, -1); loadFeed(); };
  $('#fdn').onclick = () => { S.fday = addDaysLocal(S.fday, 1); loadFeed(); };
  $('#vcolb').onclick = (e) => { e.preventDefault(); if (document.querySelector('.ddm.cols')) { document.querySelector('.ddm.cols').remove(); return; } vColsMenu($('#vcolb')); };
  const load = async () => {
    const d = await api('/api/admin/visits/live');
    if (!alive()) return;
    $('#vc').textContent = `${t.hk.visits}: ${d.visits_today}`;
    $('#ic').textContent = d.in_gym.length; $('#outall').disabled = !d.in_gym.length; $('#outall').onclick = () => outAllDlg(load);
    const vs = S.vsort || (S.vsort = (() => { try { return JSON.parse(localStorage.xg_vsort || 'null'); } catch { return null; } })() || { k: '', dir: 'asc' });
    const coll = new Intl.Collator('sr-Latn', { sensitivity: 'base', numeric: true });
    const kv = { name: (v) => v.name || '', key: (v) => v.keys.length ? (keySide(v.keys[0]) === 'F' ? 1000 : 0) + +String(v.keys[0]).slice(1) : 1e6, in: (v) => v.checkin_at, time: (v) => v.seconds, plan: (v) => v.client_id ? planNameById(v.plan_id) || '~' : '~~', end: (v) => v.end_date || '9999-99-99', status: (v) => v.reason === 'unpaid' || v.reason === 'expired' ? -1e6 : v.staff ? 1e5 : v.days_left ?? 1e6 };
    const rows = vs.k && kv[vs.k] ? [...d.in_gym].sort((a, b) => { const x = kv[vs.k](a), y = kv[vs.k](b); return (typeof x === 'string' ? coll.compare(x, y) : x - y) * (vs.dir === 'desc' ? -1 : 1); }) : d.in_gym;
    const vh = (k, label) => `<button class="sth ${vs.k === k ? 'on' : ''}" data-vs="${k}">${esc(label)}${SORT_IC[vs.k === k ? vs.dir : '']}</button>`;
    const vis = VCK.filter(k => !vhid.has(k)), cols = vCols();
    const cell = {
      name: (v) => `<a class="who" href="${v.client_id ? '#/client/' + v.client_id : '#/visits'}">${v.client_id ? avatar({ id: v.client_id, has_photo: v.has_photo, name: v.name }) : `<span class="av o">${ic('user', 'ic tiny')}</span>`}<span><b>${esc(v.name)}</b>${v.client_id || v.source === 'admin' ? `<small>${[v.client_id ? '№ ' + v.client_id : '', v.source === 'admin' ? t.vis.manual : ''].filter(Boolean).join(' · ')}</small>` : ''}</span></a>`,
      key: (v) => `<span><button class="kch ${v.keys.length ? (new Set(v.keys.map(keySide)).size > 1 ? 'mx' : keySide(v.keys[0]) === 'F' ? 'f' : '') : 'no'}" data-lk="${v.id}" data-k="${esc(JSON.stringify(v.keys))}" data-g="${esc(v.gender || '')}" title="${esc(t.lk.set)}">${v.keys.length ? v.keys.map(keyChip).join('') : '+'}</button></span>`,
      in: (v) => `<span class="mono">${hm(v.checkin_at)}</span>`,
      time: (v) => `<span class="mono tmr" data-s="${v.seconds}" data-t="${Date.now()}">${hms(v.seconds)}</span>`,
      plan: (v) => `<span class="vpl">${esc(v.client_id ? planNameById(v.plan_id) || '—' : t.vis.guest.split('·')[0].trim())}</span>`,
      end: (v) => `<span class="mono ${v.days_left != null && v.days_left < 1 ? 'vexp' : ''}">${v.end_date ? dmy(v.end_date) : '—'}</span>`,
      status: (v) => `<span class="vst">${v.debt ? `<button type="button" class="pill bad dbp" data-debt="${v.client_id}" data-dn="${esc(v.name)}" title="${esc(L('Нажмите, когда клиент оплатит', 'Kliknite kada član plati', 'Click when the member pays'))}">${L('Долг', 'Dug', 'Debt')} ${din(v.debt)}</button>` : ''}${v.reason === 'unpaid' ? `<span class="pill bad">${L('Без оплаты', 'Bez uplate', 'Unpaid')}</span>` : v.reason === 'expired' ? `<span class="pill bad">${L('Просрочен', 'Istekla', 'Expired')}</span>` : v.staff ? `<span class="pill stf">${esc(v.staff_role || t.st.staff)}</span>` : v.days_left != null ? `<span class="pill ${v.days_left <= 7 ? 'warn' : 'ok'}">${t.daysLeft(v.days_left)}</span>` : `<span class="pill frz">${t.vis.guest.split('·')[0]}</span>`}</span>`,
    };
    $('#ing').innerHTML = d.in_gym.length ? `<div class="tr th vsh" style="${cols}">${vis.map(k => vh(k, vColName(k))).join('')}<span></span></div>` + rows.map(v => `
      <div class="tr hv" style="${cols}">${vis.map(k => cell[k](v)).join('')}
        <span style="text-align:right"><button class="b w sm" data-out="${v.id}" title="${esc(t.vis.checkout)}" aria-label="${esc(t.vis.checkout)}">${ic('logout')}</button></span></div>`).join('') : `<div class="empty">${t.vis.empty}</div>`;
    const vb = $('#vcolb'); if (vb) { vb.classList.toggle('on', vhid.size > 0); vb.querySelector('em').textContent = vhid.size ? `${VCK.length - vhid.size}/${VCK.length}` : ''; }
    loadFeed();
    $$('[data-vs]').forEach(b => b.onclick = () => { const k = b.dataset.vs, d0 = k === 'time' || k === 'end' ? 'desc' : 'asc'; S.vsort = vs.k !== k ? { k, dir: d0 } : vs.dir === d0 ? { k, dir: d0 === 'asc' ? 'desc' : 'asc' } : { k: '', dir: 'asc' }; try { localStorage.xg_vsort = JSON.stringify(S.vsort); } catch {} load(); });
    $$('[data-debt]').forEach(b => b.onclick = () => debtPay(+b.dataset.debt, b.dataset.dn, load));
    $$('[data-out]').forEach(b => b.onclick = async () => { await api(`/api/admin/visits/${b.dataset.out}/checkout`, { method: 'POST' }).catch(e => toast(errMsg(e), 'bad')); load(); });
    $$('[data-lk]').forEach(b => b.onclick = () => lockerDialog(+b.dataset.lk, JSON.parse(b.dataset.k || '[]'), b.dataset.g, load));
    const lk = await api('/api/admin/lockers').catch(() => null);
    if (!lk || !alive()) return;
    S.lkMax = lk.max;
    const busy = Object.fromEntries(lk.used.map(u => [u.key, u]));
    const brk = Object.fromEntries((lk.broken || []).map(b => [b.key, b]));
    S.brokenKeys = new Set(Object.keys(brk));
    $('#lks').textContent = t.lk.sum(lk.used.length, lk.max.m + lk.max.f) + (lk.broken?.length ? ' · ' + L('не работают', 'ne rade', 'out of order') + ': ' + lk.broken.length : '');
    $('#lkmode')?.classList.toggle('on', !!S.lkBreak);
    $('#lkg').classList.toggle('brk', !!S.lkBreak);
    $('#lkg').innerHTML = ['M', 'F'].map(sd => {
      const max = lk.max[sd.toLowerCase()], n = lk.used.filter(u => keySide(u.key) === sd).length, nb = (lk.broken || []).filter(b => keySide(b.key) === sd).length;
      return `<div class="lkz ${sd === 'F' ? 'f' : 'm'}"><div class="lkzh"><span class="lkav">${PERSON[sd]}</span><span class="lkzt"><b>${sd === 'F' ? t.lk.women : t.lk.men}</b><small>${t.lk.sum(n, max)}</small></span><span class="lkfree"><b>${max - n - nb}</b><small>${t.lk.free}</small></span></div>
        <i class="lkbar"><i style="width:${Math.round(n / max * 100)}%"></i></i>
        <div class="lkcells">${Array.from({ length: max }, (_, i) => i + 1).map(i => { const u = busy[sd + i], bk = brk[sd + i]; return bk ? `<button type="button" class="lb bk" data-lb="${sd + i}" data-tt="${esc((bk.reason === 'lost' ? L('Ключ потерян', 'Ključ izgubljen', 'Key lost') : L('Замок сломан', 'Brava pokvarena', 'Lock broken')) + (bk.note ? ' · ' + bk.note : '') + ' · ' + dmy(bk.at.slice(0, 10)))}">${i}</button>` : u ? `<button type="button" class="lb on" data-lc="${u.cid || ''}" data-tt="${esc(u.name + ' · ' + hm(u.since))}">${i}</button>` : `<button type="button" class="lb fr" data-lf="${sd + i}" data-tt="${esc(L('Отметить клиента с этим ключом', 'Evidentiraj člana sa ovim ključem', 'Check in a member with this key'))}">${i}</button>`; }).join('')}</div></div>`;
    }).join('');
    $$('[data-lf]').forEach(b => b.onclick = () => S.lkBreak ? brokenDialog(b.dataset.lf, null, load) : openArrive({ key: b.dataset.lf, done: load }));
    $$('[data-lb]').forEach(b => b.onclick = () => brokenDialog(b.dataset.lb, brk[b.dataset.lb], load));
    $$('[data-lc]').forEach(b => b.onclick = () => { if (+b.dataset.lc) openArrive({ id: +b.dataset.lc, done: load }); });
    $('#lkm').innerHTML = lk.missing.length ? `<div class="lkw"><b>${ic('bell', 'ic tiny')} ${t.lk.miss}</b>${lk.missing.map(m => `<div class="lkr"><span class="lt">${m.keys.map(keyChip).join('')}</span><span><b>${esc(m.name)}</b><small>${dmy(m.day)} · ${hm(m.since)}${m.phone ? ' · ' + esc(m.phone) : ''}</small></span><button class="b w sm" data-kb="${m.id}">${ic('check')}${t.lk.back}</button></div>`).join('')}</div>` : '';
    $$('[data-kb]').forEach(b => b.onclick = async () => { await api(`/api/admin/visits/${b.dataset.kb}/locker`, { method: 'POST', body: { key_ok: 1 } }).catch(e => toast(errMsg(e), 'bad')); toast(t.lk.backDone, 'ok'); load(); loadNotif(); });
  };
  await load();
  onLive = (d) => { if (d.id) fresh.add(d.id); load(); };
  $('#lkmode') && ($('#lkmode').onclick = () => { S.lkBreak = !S.lkBreak; load(); if (S.lkBreak) toast(L('Выберите номер шкафчика', 'Izaberite broj ormarića', 'Pick the locker number'), 'ok'); });
  S.lkReload = load;
  every(() => $$('#ing .tmr').forEach(el => { el.textContent = hms(+el.dataset.s + Math.floor((Date.now() - +el.dataset.t) / 1000)); }), 1000);
  every(load, 60000);
  const door = async () => {
    const d = await api('/api/admin/door').catch(() => null);
    if (!alive() || !d) return;
    $('#dq').innerHTML = qrSvg(d.mode === 'static' ? d.static_url : d.rotating_url);
    later(door, (d.mode === 'static' ? 300 : d.expires_in) * 1000 + 200);
  };
  door();
  let tm;
  $('#ms').onkeydown = (e) => { if (e.key === 'Enter') { const b = $('#mr [data-tg]'); if (b) b.click(); } };
  $('#ms').oninput = () => {
    clearTimeout(tm);
    const q = $('#ms').value.trim();
    if (!q) { $('#mr').innerHTML = ''; return; }
    tm = setTimeout(async () => {
      const r = await api(`/api/admin/clients?q=${encodeURIComponent(q)}&limit=60`);
      if ($('#ms').value.trim() !== q) return;
      $('#mr').innerHTML = (r.total > 1 ? `<div class="mrc">${L('Найдено', 'Pronađeno', 'Found')}: <b>${r.total}</b>${r.total > r.clients.length ? ` · ${L('показаны первые', 'prikazano prvih', 'showing first')} ${r.clients.length}` : ''}</div>` : '') + r.clients.map(c => `<div class="tr hv" style="grid-template-columns:minmax(0,1fr) auto 130px">
        <a class="who" href="#/client/${c.id}">${avatar(c)}<span><b>${hl(c.name, q)}</b><small>№ ${hl(String(c.id), q, true)} · ${hl(c.phone || '', q, true)}${c.card_no ? ` · ${L('стар. карта', 'stara kartica', 'old card')} ${hl(String(c.card_no), q, true)}` : ''}</small></span></a>${statusPill(c)}
        <span style="text-align:right">${c.in_gym ? `<button class="b w sm" data-tg="${c.id}">${ic('logout')}${t.vis.out}</button>` : `<button class="b ${c.status === 'expired' || c.status === 'none' ? 'r' : 'k'} sm" data-tg="${c.id}">${ic('login')}${t.vis.in}</button>`}</span></div>`).join('') || `<div class="empty">—</div>`;
      const found = r.clients;
      $$('[data-tg]').forEach(b => b.onclick = async () => {
        const c = found.find(x => x.id === +b.dataset.tg);
        if (c && !c.in_gym && !['active', 'expiring', 'staff'].includes(c.status) && !c.freeze?.active) { $('#ms').value = ''; $('#mr').innerHTML = ''; openArrive({ id: c.id, done: load }); return; }
        const r = await api('/api/admin/visits/toggle', { method: 'POST', body: { client_id: +b.dataset.tg } }).catch(e => { toast(errMsg(e), 'bad'); return null; });
        if (!r) return;
        if (r.result === 'denied') toast(`${t.vis.denied}: ${t.vis['reason' + (r.reason === 'none' ? 'None' : r.reason === 'future' ? 'Future' : 'Expired')]}`, 'bad');
        $('#ms').value = ''; $('#mr').innerHTML = ''; load();
        if (r.result === 'in' && r.visit && !(r.keys || []).length) lockerDialog(r.visit.id, [], c?.gender, load);
      });
    }, 150);
  };
  $('#gb') && ($('#gb').onclick = async () => {
    await api('/api/admin/guest', { method: 'POST', body: { name: $('#gn').value } }).then((r) => { $('#gn').value = ''; load(); if (r?.id) lockerDialog(r.id, [], '', load); }).catch(e => toast(errMsg(e), 'bad'));
  });
}

function brokenDialog(key, info, done) {
  const n = keyTxt(key);
  if (info) {
    const dlg = modal(`<div class="mh"><div><h2>${L('Шкафчик', 'Ormarić', 'Locker')} ${esc(n)}</h2><small>${info.reason === 'lost' ? L('Ключ потерян', 'Ključ izgubljen', 'Key lost') : L('Замок сломан', 'Brava pokvarena', 'Lock broken')} · ${dmy(info.at.slice(0, 10))} ${hm(info.at)}${info.by ? ' · ' + esc(info.by) : ''}</small></div><button class="x" data-close>${ic('x')}</button></div>
      <div class="mb brkd"><div class="brki"><img src="/shared/img/lock-broken.png" alt=""><b class="brkn">${esc(n)}</b></div>
      ${info.note ? `<p class="brknote">${esc(info.note)}</p>` : ''}
      <p class="muted">${L('Пока номер закрыт крестиком, клиенты и администраторы не смогут его выбрать. Когда замок починят или ключ найдётся — снимите крестик.', 'Dok je broj precrtan, ni članovi ni administratori ne mogu da ga izaberu. Kada se brava popravi ili ključ nađe — uklonite krstić.', 'While the number is crossed out, nobody can pick it. When the lock is fixed or the key is found, remove the cross.')}</p>
      <div class="acts"><button class="b w" data-close>${L('Закрыть', 'Zatvori', 'Close')}</button><button class="b o" id="brfix">${ic('check')}${L('Починили — снять крестик', 'Popravljeno — ukloni krstić', 'Fixed — remove the cross')}</button></div></div>`, { cls: 'sm' });
    $('#brfix', dlg).onclick = async () => { try { await api(`/api/admin/lockers/broken/${key}`, { method: 'DELETE' }); dlg.close(); toast(L(`Шкафчик ${n} снова работает`, `Ormarić ${n} ponovo radi`, `Locker ${n} works again`), 'ok'); done && done(); } catch (e) { toast(errMsg(e), 'bad'); } };
    return;
  }
  let reason = 'lock';
  const dlg = modal(`<div class="mh"><div><h2>${L('Отметить неисправный', 'Označi neispravan', 'Mark out of order')}</h2><small>${L('Шкафчик', 'Ormarić', 'Locker')} ${esc(n)}</small></div><button class="x" data-close>${ic('x')}</button></div>
    <div class="mb brkd"><div class="brki"><img src="/shared/img/lock-broken.png" alt=""><b class="brkn">${esc(n)}</b></div>
    <div class="segl" id="brr"><button type="button" data-r="lock" class="on">${L('Сломан замок', 'Pokvarena brava', 'Broken lock')}</button><button type="button" data-r="lost">${L('Потерян ключ', 'Izgubljen ključ', 'Lost key')}</button></div>
    <label class="fld">${L('Комментарий (необязательно)', 'Napomena (nije obavezno)', 'Note (optional)')}<input class="inp" id="brn" maxlength="120" placeholder="${esc(L('Например: заедает, вызвали мастера', 'Npr.: zaglavljuje se, pozvan majstor', 'E.g. jams, repair called'))}"></label>
    <div class="acts"><button class="b w" data-close>${L('Отмена', 'Otkaži', 'Cancel')}</button><button class="b red" id="brok">${ic('x')}${L('Закрыть номер', 'Zatvori broj', 'Block the number')}</button></div></div>`, { cls: 'sm' });
  $$('#brr button', dlg).forEach(b => b.onclick = () => { reason = b.dataset.r; $$('#brr button', dlg).forEach(x => x.classList.toggle('on', x === b)); });
  $('#brok', dlg).onclick = async () => {
    try {
      await api('/api/admin/lockers/broken', { method: 'POST', body: { key, reason, note: $('#brn', dlg).value } });
      dlg.close(); S.lkBreak = false;
      toast(L(`Шкафчик ${n} закрыт крестиком`, `Ormarić ${n} je precrtan`, `Locker ${n} is crossed out`), 'ok');
      done && done();
    } catch (e) { toast(keyErr(e), 'bad'); }
  };
}
function lockerDialog(id, cur, gender, done) {
  const def = gender === 'f' ? 'F' : 'M';
  let sides = cur.map(keySide);
  let nums = cur.map(k => String(k).slice(1));
  let cnt = Math.max(1, nums.length), act = 0;
  let info = { max: S.lkMax || { m: 32, f: 16 }, used: new Set(), broken: new Set() };
  const own = new Set(cur.map(String));
  const dlg = modal(`<div class="mh"><div><h2>${t.lk.set}</h2><small>${L('Выберите раздевалку и нажмите на свободный номер', 'Izaberite svlačionicu i kliknite na slobodan broj', 'Pick the locker room and tap a free number')}</small></div><button class="x" data-close>${ic('x')}</button></div>
    <div class="mb lkd"><div class="lks2" id="lkside">${['M', 'F'].map(sd => `<button type="button" data-sd="${sd}" class="${sd === 'F' ? 'f' : 'm'}">${PERSON[sd]}<span><b>${sd === 'F' ? t.lk.women : t.lk.men}</b><small id="lkf${sd}">1 – ${(S.lkMax || {})[sd.toLowerCase()] || (sd === 'F' ? 16 : 32)}</small></span></button>`).join('')}</div>
    <div class="lkcnt"><span>${t.lk.count}</span><div class="segl" id="lkc">${[1, 2, 3].map(n => `<button type="button" data-c="${n}">${n}</button>`).join('')}</div></div>
    <div class="lkslots" id="lkin"></div>
    <div class="lkgrid" id="lkg2"></div>
    <div class="lklg"><span><i class="fr"></i>${L('свободен', 'slobodan', 'free')}</span><span><i class="bz"></i>${L('занят', 'zauzet', 'taken')}</span><span><i class="bk"></i>${L('не работает', 'ne radi', 'out of order')}</span></div>
    <div class="lkerr" id="lke"></div>
    <div class="lkbt">${cur.length ? `<button class="b w" id="lkx">${t.lk.clear}</button>` : ''}<button class="b o" id="lkok">${ic('check')}${t.lk.save}</button></div></div>`, { cls: 'sm lkdlg' });
  const sideOf = (i) => sides[i] || sides[i - 1] || sides[0] || def;
  const keyOf = (i) => nums[i] ? sideOf(i) + (+nums[i]) : '';
  const grid = () => {
    const sd = sideOf(act), max = info.max[sd.toLowerCase()] || (sd === 'F' ? 16 : 32);
    const mine = new Map(); for (let i = 0; i < cnt; i++) if (nums[i]) mine.set(keyOf(i), i);
    $('#lkg2', dlg).className = 'lkgrid ' + (sd === 'F' ? 'f' : 'm');
    $('#lkg2', dlg).innerHTML = Array.from({ length: max }, (_, k) => k + 1).map(n => {
      const key = sd + n, sel = mine.has(key), bk = info.broken.has(key), bz = info.used.has(key) && !own.has(key);
      return `<button type="button" data-n="${n}" class="${sel ? 'on' : bk ? 'bk' : bz ? 'bz' : ''}" ${!sel && (bk || bz) ? 'disabled' : ''}>${n}</button>`;
    }).join('');
    $$('#lkg2 [data-n]', dlg).forEach(b => b.onclick = () => {
      const n = b.dataset.n, key = sd + n;
      if (mine.has(key)) { nums[mine.get(key)] = ''; act = mine.get(key); }
      else { sides[act] = sd; nums[act] = n; const nx = Array.from({ length: cnt }, (_, i) => i).find(i => !nums[i]); if (nx !== undefined) act = nx; }
      $('#lke', dlg).textContent = '';
      draw();
    });
    ['M', 'F'].forEach(x => { const el = $('#lkf' + x, dlg); if (!el) return; const mx = info.max[x.toLowerCase()] || 0; let fr = 0; for (let n = 1; n <= mx; n++) { const k = x + n; if (!info.broken.has(k) && (!info.used.has(k) || own.has(k))) fr++; } el.textContent = `${L('свободно', 'slobodno', 'free')}: ${fr} ${L('из', 'od', 'of')} ${mx}`; });
  };
  const draw = () => {
    $$('#lkc button', dlg).forEach(b => b.classList.toggle('on', +b.dataset.c === cnt));
    nums = nums.slice(0, cnt);
    for (let i = 0; i < cnt; i++) sides[i] = sideOf(i);
    sides = sides.slice(0, cnt);
    if (act >= cnt) act = cnt - 1;
    $('#lkin', dlg).hidden = cnt < 2;
    $('#lkin', dlg).innerHTML = cnt < 2 ? '' : Array.from({ length: cnt }, (_, i) => `<button type="button" data-i="${i}" class="lkslot ${sides[i] === 'F' ? 'f' : 'm'} ${i === act ? 'act' : ''} ${nums[i] ? 'has' : ''}">${PERSON[sides[i]]}<span><small>${cnt > 1 ? `${L('Ключ', 'Ključ', 'Key')} ${i + 1}` : L('Ключ', 'Ključ', 'Key')}</small><b>${nums[i] ? (sides[i] === 'F' ? t.lk.fL : t.lk.mL) + nums[i] : '—'}</b></span></button>`).join('');
    $$('#lkin [data-i]', dlg).forEach(b => b.onclick = () => { act = +b.dataset.i; draw(); });
    $$('#lkside button', dlg).forEach(b => b.classList.toggle('on', b.dataset.sd === sideOf(act)));
    grid();
  };
  const save = async (clear) => {
    const keys = clear ? [] : nums.slice(0, cnt).map((n, i) => n ? sides[i] + (+n) : '').filter(Boolean);
    try { await api(`/api/admin/visits/${id}/locker`, { method: 'POST', body: { keys } }); dlg.close(); done(); }
    catch (e) { $('#lke', dlg).textContent = keyErr(e); }
  };
  $$('#lkside button', dlg).forEach(b => b.onclick = () => { if (sides[act] !== b.dataset.sd) { sides[act] = b.dataset.sd; nums[act] = ''; } if (cnt === 1) sides = [b.dataset.sd]; $('#lke', dlg).textContent = ''; draw(); });
  $$('#lkc button', dlg).forEach(b => b.onclick = () => { const was = cnt; cnt = +b.dataset.c; if (cnt > was) act = cnt - 1; draw(); });
  draw();
  api('/api/admin/lockers').then(lk => { if (!lk || !dlg.isConnected) return; S.lkMax = lk.max; info = { max: lk.max, used: new Set(lk.used.map(u => u.key)), broken: new Set((lk.broken || []).map(b => b.key)) }; draw(); }).catch(() => {});
  $('#lkok', dlg).onclick = () => save();
  $('#lkx', dlg) && ($('#lkx', dlg).onclick = () => save(true));
}

function bulkDeleteDialog(list, after) {
  const n = list.length, shown = list.slice(0, 8);
  const dlg = modal(`<div class="mh"><div><h2>${L(`Удалить клиентов: ${n}?`, `Obrisati članove: ${n}?`, `Delete ${n} members?`)}</h2><small>${L('Выбранные клиенты будут удалены', 'Izabrani članovi biće obrisani', 'The selected members will be deleted')}</small></div><button class="x" data-close>${ic('x')}</button></div>
    <div class="mb cdel"><div class="bkl">${shown.map(c => `<div>${avatar(c)}<span><b>${esc(c.name)}</b><small>№ ${c.id}${c.phone ? ' · ' + esc(c.phone) : ''}</small></span></div>`).join('')}${n > shown.length ? `<p class="muted">${L(`и ещё ${n - shown.length}`, `i još ${n - shown.length}`, `and ${n - shown.length} more`)}</p>` : ''}</div>
    <div class="cdw">${ic('trash')}<span>${L('Карточки, фото и доступ в приложение будут удалены навсегда. Отменить нельзя.', 'Kartoni, slike i pristup aplikaciji biće trajno obrisani. Ovo se ne može poništiti.', 'Cards, photos and app access will be deleted for good. This cannot be undone.')}</span></div>
    <ul><li>${t.cl.delA}</li><li>${L('Клиенты, которые сейчас в зале, не удаляются.', 'Članovi koji su sada u teretani neće biti obrisani.', 'Members who are in the gym now are not deleted.')}</li></ul>
    <div class="lkerr" id="bde"></div>
    <div class="lkbt"><button class="b w" data-close>${t.reg.cancel}</button><button class="b rd" id="bdgo">${ic('trash')}${L(`Удалить (${n})`, `Obriši (${n})`, `Delete (${n})`)}</button></div></div>`, { cls: 'sm' });
  $$('[data-close]', dlg).forEach(b => b.onclick = () => dlg.close());
  $('#bdgo', dlg).onclick = async () => {
    $('#bdgo', dlg).disabled = true;
    try {
      const r = await api('/api/admin/clients-bulk/delete', { method: 'POST', body: { ids: list.map(c => c.id) } });
      dlg.close();
      toast(L(`Удалено клиентов: ${r.deleted.length}`, `Obrisano članova: ${r.deleted.length}`, `Members deleted: ${r.deleted.length}`), 'ok');
      if (r.skipped.length) toast(L(`Не удалены (в зале): ${r.skipped.map(x => x.name).join(', ')}`, `Nisu obrisani (u teretani): ${r.skipped.map(x => x.name).join(', ')}`, `Not deleted (in the gym): ${r.skipped.map(x => x.name).join(', ')}`), 'warn');
      after(r.deleted);
    } catch (e) { $('#bde', dlg).textContent = errMsg(e); $('#bdgo', dlg).disabled = false; }
  };
}

function deleteClientDialog(c, after) {
  const dlg = modal(`<div class="mh"><div><h2>${t.cl.delT}</h2><small>${esc(c.name)}${c.phone ? ' · ' + esc(c.phone) : ''}</small></div><button class="x" data-close>${ic('x')}</button></div>
    <div class="mb cdel"><div class="cdw">${ic('trash')}<span>${t.cl.delS}</span></div>
    <ul><li>${t.cl.delA}</li><li>${t.cl.delB}</li></ul>
    <div class="lkerr" id="cde"></div>
    <div class="lkbt"><button class="b w" data-close>${t.reg.cancel}</button><button class="b rd" id="cdgo">${ic('trash')}${t.cl.delGo}</button></div></div>`, { cls: 'sm' });
  $$('[data-close]', dlg).forEach(b => b.onclick = () => dlg.close());
  $('#cdgo', dlg).onclick = async () => {
    $('#cdgo', dlg).disabled = true;
    try { await api(`/api/admin/clients/${c.id}`, { method: 'DELETE' }); dlg.close(); toast(t.cl.delDone(c.name), 'ok'); after(); }
    catch (e) { $('#cde', dlg).textContent = errMsg(e); $('#cdgo', dlg).disabled = false; }
  };
}

async function pageDoor(main, alive) {
  const print = location.hash.includes('print');
  const el = document.createElement('div');
  el.className = 'doorfs';
  document.body.appendChild(el);
  const cleanup = () => el.remove();
  window.addEventListener('hashchange', cleanup, { once: true });
  if (location.hash.includes('install')) { el.className = 'doorpr'; return installPrint(el, alive, cleanup); }
  if (print) { el.className = 'doorpr'; return doorPrint(el, alive, cleanup); }
  const draw = async () => {
    const d = await api('/api/admin/door');
    if (!alive()) return cleanup();
    const sec = d.mode === 'static' || print ? null : d.expires_in;
    el.innerHTML = `<a class="close b w sm" href="#/visits">${ic('x')}</a>${LOGO()}<h1>${t.doorfs.title}</h1>
      <div class="q">${qrSvg(print || d.mode === 'static' ? d.static_url : d.rotating_url)}</div>
      ${sec ? `<div class="bar"><i id="pb" style="width:${sec / d.rotate_sec * 100}%"></i></div><p>${t.doorfs.sub} · ${t.doorfs.next} <b id="sc">${sec}</b> ${t.doorfs.sec}</p>` : `<p>${print ? t.doorfs.print : t.doorfs.sub}</p>`}`;
    if (sec) {
      let s = sec;
      const iv = setInterval(() => { s--; if (!alive() || s < 0) return clearInterval(iv); $('#sc', el) && ($('#sc', el).textContent = s); $('#pb', el) && ($('#pb', el).style.width = `${s / d.rotate_sec * 100}%`); }, 1000);
      S.timers.push(iv);
      later(draw, sec * 1000 + 150);
    }
  };
  main.innerHTML = '';
  await draw();
}

const DP = {
  sr: { t: 'Skenirajte u aplikaciji', s: 'Prvo skeniranje — ulaz, drugo — izlaz', st: ['Otvorite aplikaciju X-GYM', 'Pritisnite „Skeniraj QR“', 'Usmerite kameru na ovaj kod'], f: 'Nemate aplikaciju? Pitajte na recepciji.', n: 'Srpski' },
  ru: { t: 'Отсканируйте в приложении', s: 'Первый скан — вход, второй — выход', st: ['Откройте приложение X-GYM', 'Нажмите «Сканировать QR»', 'Наведите камеру на этот код'], f: 'Нет приложения? Спросите на ресепшене.', n: 'Русский' },
  en: { t: 'Scan in the app', s: 'First scan — check-in, second — check-out', st: ['Open the X-GYM app', 'Tap “Scan QR”', 'Point the camera at this code'], f: 'No app? Ask at reception.', n: 'English' },
};
const IP = {
  sr: { t: 'Instalirajte aplikaciju X-GYM', s: 'Članska kartica u telefonu — besplatno, bez SMS-a i lozinki', q: 'Skenirajte kamerom telefona',
    st: ['Skenirajte ovaj QR kamerom telefona', 'Dodajte na početni ekran. iPhone: Podeli → „Dodaj na početni ekran“. Android: „Instaliraj“', 'Na recepciji vas upisujemo — skenirajte QR sa ekrana administratora', 'Gotovo! Ulaz i izlaz — QR kodom na vratima'],
    ph: ['Prijava', 'Vaša kartica'], f: 'Pitanja? Obratite se recepciji.' },
  ru: { t: 'Установите приложение X-GYM', s: 'Клубная карта в телефоне — бесплатно, без SMS и паролей', q: 'Наведите камеру телефона',
    st: ['Отсканируйте этот QR камерой телефона', 'Добавьте на главный экран. iPhone: «Поделиться» → «На экран „Домой“». Android: «Установить»', 'На ресепшене вас заведут в базу — отсканируйте QR с экрана администратора', 'Готово! Вход и выход — по QR-коду на двери'],
    ph: ['Вход', 'Ваша карта'], f: 'Вопросы? Обратитесь на ресепшен.' },
  en: { t: 'Install the X-GYM app', s: 'Your membership card on your phone — free, no SMS or passwords', q: 'Point your phone camera',
    st: ['Scan this QR with your phone camera', 'Add it to your home screen. iPhone: Share → “Add to Home Screen”. Android: “Install”', 'At reception we register you — scan the QR on the administrator’s screen', 'Done! Check in and out with the QR code at the door'],
    ph: ['Sign in', 'Your card'], f: 'Questions? Ask at reception.' },
};
async function installPrint(el, alive, cleanup) {
  if (!alive()) return cleanup();
  let mode = (() => { try { return localStorage.xg_inst_print || 'all'; } catch { return 'all'; } })();
  const url = `${location.origin}/app/`;
  const logo = `<span class="dplogo"><img src="/shared/xgym-emblem-black.svg" alt=""><b>GYM</b></span>`;
  const draw = () => {
    const main = mode === 'all' ? 'sr' : mode, rest = mode === 'all' ? ['ru', 'en'] : [];
    const L1 = IP[main];
    el.innerHTML = `<div class="dpbar"><a class="b w sm" href="#/visits">${ic('x')}</a>
        <div class="segl">${[['all', 'SR · RU · EN'], ['sr', 'SR'], ['ru', 'RU'], ['en', 'EN']].map(([k, n]) => `<button data-pm="${k}" class="${mode === k ? 'on' : ''}">${n}</button>`).join('')}</div>
        <button class="b k" id="dpgo">${ic('down')}${L('Печать / PDF', 'Štampa / PDF', 'Print / PDF')}</button>
        <span class="dphint">${L('A4 · белый фон · QR ведёт на установку приложения', 'A4 · bela pozadina · QR vodi na instalaciju aplikacije', 'A4 · white background · the QR opens the app install page')}</span></div>
      <div class="dppage ippage">
        <div class="dphead">${logo}<span>Novi Sad · Tozin sokak 8</span></div>
        <div class="dpmain"><h1>${esc(L1.t)}</h1><p class="dpsub">${esc(L1.s)}</p>
          ${rest.map(l => `<p class="dpalt"><b>${esc(IP[l].t)}</b> · ${esc(IP[l].s)}</p>`).join('')}</div>
        <div class="iprow">
          <div class="ipq"><div class="dpqr"><i></i><i></i><i></i><i></i>${qrSvg(url, { margin: 1 })}</div><span class="ipql">${ic('phone')}${[main, ...rest].map(l => esc(IP[l].q)).join(' · ')}</span></div>
          <div class="ipph">${['login', 'home'].map((k, i) => `<figure><div class="ipf"><img src="/shared/img/scr-${k}-${main}.jpg" alt=""></div><figcaption>${esc(L1.ph[i])}</figcaption></figure>`).join('')}</div>
        </div>
        <div class="ipsteps">${[0, 1, 2, 3].map(i => `<div class="dpst"><span class="dpn">${i + 1}</span><div><b>${esc(L1.st[i])}</b>${rest.map(l => `<small>${esc(IP[l].st[i])}</small>`).join('')}</div></div>`).join('')}</div>
        <div class="dpfoot">${[main, ...rest].map(l => esc(IP[l].f)).join(' · ')}</div>
      </div>`;
    $$('[data-pm]', el).forEach(b => b.onclick = () => { mode = b.dataset.pm; try { localStorage.xg_inst_print = mode; } catch {} draw(); });
    $('#dpgo', el).onclick = () => window.print();
  };
  draw();
}
async function doorPrint(el, alive, cleanup) {
  const d = await api('/api/admin/door');
  if (!alive()) return cleanup();
  let mode = (() => { try { return localStorage.xg_door_print || 'all'; } catch { return 'all'; } })();
  const logo = `<span class="dplogo"><img src="/shared/xgym-emblem-black.svg" alt=""><b>GYM</b></span>`;
  const draw = () => {
    const main = mode === 'all' ? 'sr' : mode, rest = mode === 'all' ? ['ru', 'en'] : [];
    const L1 = DP[main];
    const steps = [0, 1, 2].map(i => `<div class="dpst"><span class="dpn">${i + 1}</span><div><b>${esc(L1.st[i])}</b>${rest.map(l => `<small>${esc(DP[l].st[i])}</small>`).join('')}</div></div>`).join('');
    el.innerHTML = `<div class="dpbar"><a class="b w sm" href="#/visits">${ic('x')}</a>
        <div class="segl">${[['all', 'SR · RU · EN'], ['sr', 'SR'], ['ru', 'RU'], ['en', 'EN']].map(([k, n]) => `<button data-pm="${k}" class="${mode === k ? 'on' : ''}">${n}</button>`).join('')}</div>
        <button class="b k" id="dpgo">${ic('down')}${L('Печать / PDF', 'Štampa / PDF', 'Print / PDF')}</button>
        <span class="dphint">${L('A4 · белый фон · код не меняется', 'A4 · bela pozadina · kod se ne menja', 'A4 · white background · the code never changes')}</span></div>
      <div class="dppage">
        <div class="dphead">${logo}<span>Novi Sad · Tozin sokak 8</span></div>
        <div class="dpmain"><h1>${esc(L1.t)}</h1><p class="dpsub">${esc(L1.s)}</p>
          ${rest.map(l => `<p class="dpalt"><b>${esc(DP[l].t)}</b> · ${esc(DP[l].s)}</p>`).join('')}</div>
        <div class="dpqr"><i></i><i></i><i></i><i></i>${qrSvg(d.static_url, { margin: 1 })}</div>
        <div class="dpio"><span><b>1×</b> ${mode === 'all' ? 'ULAZ · ВХОД · IN' : { sr: 'ULAZ', ru: 'ВХОД', en: 'IN' }[main]}</span><span><b>2×</b> ${mode === 'all' ? 'IZLAZ · ВЫХОД · OUT' : { sr: 'IZLAZ', ru: 'ВЫХОД', en: 'OUT' }[main]}</span></div>
        <div class="dpsteps">${steps}</div>
        <div class="dpfoot">${[main, ...rest].map(l => esc(DP[l].f)).join(' · ')}</div>
      </div>`;
    $$('[data-pm]', el).forEach(b => b.onclick = () => { mode = b.dataset.pm; try { localStorage.xg_door_print = mode; } catch {} draw(); });
    $('#dpgo', el).onclick = () => window.print();
  };
  draw();
}

const CSV_IC = fileIc('#1f6fc5', 'CSV');
const JSON_IC = fileIc('#7b3fd0', 'JSON', 5.1);
const VCF_IC = '<svg class="ic fic" viewBox="0 0 24 24" stroke="none"><rect x="2" y="4" width="20" height="16" rx="3" fill="#ea6a1f"/><circle cx="8.4" cy="10.3" r="2.5" fill="#fff"/><path d="M4.6 16.8c.5-2.2 2-3.4 3.8-3.4s3.3 1.2 3.8 3.4z" fill="#fff"/><rect x="13.4" y="8.6" width="5.8" height="1.7" rx=".85" fill="#fff"/><rect x="13.4" y="11.7" width="5.8" height="1.7" rx=".85" fill="#fff" fill-opacity=".8"/><rect x="13.4" y="14.8" width="3.8" height="1.7" rx=".85" fill="#fff" fill-opacity=".6"/></svg>';
const sortRows = (rows, key, dir) => { const coll = new Intl.Collator('sr-Latn', { sensitivity: 'base', numeric: true }); return rows.slice().sort((a, b) => { const x = key(a), y = key(b); const r = typeof x === 'string' || typeof y === 'string' ? coll.compare(String(x ?? ''), String(y ?? '')) : (x ?? -Infinity) - (y ?? -Infinity); return dir === 'desc' ? -r : r; }); };
const sortHdr = (stt, attr) => (k, label) => `<button class="sth ${stt.k === k ? 'on' : ''}" ${attr}="${k}">${esc(label)}${SORT_IC[stt.k === k ? stt.dir : '']}</button>`;
const sortBind = (root, stt, attr, numeric, redraw) => $$(`[${attr}]`, root).forEach(b => b.onclick = (e) => { e.stopPropagation(); const k = b.getAttribute(attr); if (stt.k === k) stt.dir = stt.dir === 'asc' ? 'desc' : 'asc'; else { stt.k = k; stt.dir = numeric.includes(k) ? 'desc' : 'asc'; } redraw(); });
const SORT_IC = { '': '<svg class="ic so" viewBox="0 0 24 24"><path d="M8 9l4-4 4 4M8 15l4 4 4-4"/></svg>', asc: '<svg class="ic so on" viewBox="0 0 24 24"><path d="M12 19V5M6 11l6-6 6 6"/></svg>', desc: '<svg class="ic so on" viewBox="0 0 24 24"><path d="M12 5v14M6 13l6 6 6-6"/></svg>' };
const CARET = '<svg class="ic cr" viewBox="0 0 24 24"><path d="M7 10l5 5 5-5"/></svg>';
function ddMenu(anchor, html, onPick, cls = '') {
  document.querySelector('.ddm')?.remove();
  const m = document.createElement('div');
  m.className = 'ddm ' + cls;
  m.innerHTML = html;
  document.body.appendChild(m);
  const z = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--z')) || 1;
  const r = anchor.getBoundingClientRect(), w = m.offsetWidth, h = m.offsetHeight;
  let x = r.left * z, y = r.bottom * z + 6;
  if (x + w > innerWidth - 8) x = Math.max(8, r.right * z - w);
  if (y + h > innerHeight - 8) y = Math.max(8, r.top * z - h - 6);
  m.style.left = x + 'px'; m.style.top = y + 'px';
  const off = (e) => { if (!m.contains(e.target) && !anchor.contains(e.target)) close(); };
  const close = () => { m.remove(); document.removeEventListener('pointerdown', off, true); removeEventListener('hashchange', close); };
  setTimeout(() => document.addEventListener('pointerdown', off, true));
  addEventListener('hashchange', close);
  $$('[data-v]', m).forEach(b => b.onclick = () => { close(); onPick(b.dataset.v, b); });
  return m;
}
const expFmts = (what) => [['pdf', PDF_IC, 'PDF', L('печать', 'štampa', 'print'), L('Готовый к печати документ, сохранить как PDF', 'Dokument spreman za štampu, sačuvaj kao PDF', 'Print-ready document, save as PDF')],
  ['xlsx', XLS_IC, 'Excel', '.xlsx', L('Таблица для Excel, Numbers, Google Таблиц', 'Tabela za Excel, Numbers, Google Tabele', 'Spreadsheet for Excel, Numbers, Google Sheets')],
  ['csv', CSV_IC, 'CSV', '.csv', L('Простой текст с разделителями — для любых программ', 'Običan tekst sa razdvajačima — za sve programe', 'Plain text with separators — for any program')],
  ['jsonfile', JSON_IC, 'JSON', '.json', L('Для программистов и переноса в другие системы', 'Za programere i prenos u druge sisteme', 'For developers and moving to other systems')],
  ...(what === 'clients' ? [['vcf', VCF_IC, L('Контакты', 'Kontakti', 'Contacts'), '.vcf', L('Визитки vCard — импорт в телефон или Google Контакты', 'vCard vizitke — uvoz u telefon ili Google kontakte', 'vCard — import into phone or Google Contacts')]] : [])];
function exportMenu(anchor, what, { query = '', title = '', from = localToday(), to = localToday(), head = '' } = {}) {
  ddMenu(anchor, (head ? `<div class="ddt">${esc(head)}</div>` : '') + expFmts(what).map(([k, icn, nm, ext, sub]) => `<button data-v="${k}" class="exi">${icn}<span><b>${esc(nm)} <em>${esc(ext)}</em></b><small>${esc(sub)}</small></span></button>`).join(''), (k) => {
    const qs = [what === 'clients' ? '' : `from=${from}&to=${to}`, query].filter(Boolean).join('&');
    if (k === 'pdf') return exportPdf(what, title, from, to, query);
    const a = document.createElement('a'); a.href = `/api/admin/export/${what}?${qs ? qs + '&' : ''}fmt=${k}`; a.download = ''; document.body.appendChild(a); a.click(); a.remove();
  }, 'ex');
}
async function pageClients(main, alive) {
  const params = new URLSearchParams(location.hash.split('?')[1] || ''), bdp = location.hash.startsWith('#/bdays'), sk = bdp ? 'bdl' : 'cl';
  const st = S[sk] || (S[sk] = { sort: '', dir: 'asc', plan: '', status: '', page: 0, per: (() => { try { return +localStorage.xg_cl_per || 25; } catch { return 25; } })() });
  let filter = bdp ? 'birthday' : params.get('f') || st.filter || 'all', q = st.q || '';
  if (bdp && params.has('d')) st.bday = /^\d{4}-\d{2}-\d{2}$/.test(params.get('d')) ? params.get('d') : '';
  if (!bdp && params.get('f')) { st.filter = filter; st.page = 0; if (filter === 'birthday') st.bday = /^\d{4}-\d{2}-\d{2}$/.test(params.get('d') || '') ? params.get('d') : ''; }
  const PERS = [25, 45, 65, 100];
  main.innerHTML = `<div class="ph1"><h1><small>${t.cl.sub}</small>${bdp ? t.nav.bdays : t.cl.title}</h1>
    <div class="acts"><div class="segl" id="fl" ${bdp ? 'hidden' : ''}>${['all', 'active', 'expiring', 'expired', 'debt', 'birthday', 'staff'].map(f => `<button data-f="${f}">${t.cl[f]}</button>`).join('')}</div>
    <input class="inp" id="cq" placeholder="${esc(t.search)}" style="width:260px;height:42px" value="${esc(q)}">${can('clients') ? `<a class="b o" href="#/new">${ic('add')}${t.nav.new}</a>` : ''}</div></div>
    <div class="cardw tbl" id="ct"></div>`;
  const act = can('clients') || can('clients_delete');
  const CW = { no: '44px', name: 'minmax(0,1.6fr)', phone: '150px', plan: '150px', end: '112px', status: '176px', last: '152px' };
  const CWN = { no: '40px', name: 'minmax(150px,1fr)', phone: '104px', plan: 'minmax(96px,.6fr)', end: '84px', status: '148px' };
  const tight = () => { if (isPh()) return false; const w = $('#ct')?.clientWidth || 0, on = COLK.filter(k => k !== 'name' && !hid.has(k)); return document.documentElement.classList.contains('w1100') || (w > 0 && w - 40 - on.reduce((s, k) => s + parseInt(CW[k]) + 12, 0) - (act ? 96 : 0) < 180); };
  const COLK = ['no', 'name', 'phone', 'plan', 'end', 'status', 'last'];
  const hid = new Set((() => { try { return JSON.parse(localStorage.xg_cl_hide || '[]'); } catch { return []; } })().filter(k => k !== 'name' && CW[k]));
  const colsCss = () => { const tg = tight(); $('#ct')?.classList.toggle('tg', tg); return `grid-template-columns:${COLK.filter(k => !hid.has(k) && (!tg || CWN[k])).map(k => (tg ? CWN : CW)[k]).join(' ')}${act ? ' 84px' : ''}`; };
  let cols = colsCss();
  const onRs = () => { if (!alive()) return removeEventListener('resize', onRs); applyCols(); };
  addEventListener('resize', onRs);
  let ctW = 0; const ctRo = new ResizeObserver(() => { const ct = $('#ct'); if (!alive() || !ct) return ctRo.disconnect(); if (ct.clientWidth !== ctW) { ctW = ct.clientWidth; applyCols(); } });
  const COLS_IC = '<svg viewBox="0 0 24 24" class="ic" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16M15 4v16"/></svg>';
  const colName = (k) => ({ no: t.cl.no, name: t.cl.name, phone: t.cl.phone, plan: t.cl.plan, end: t.cl.until, status: t.cl.status, last: t.cl.last })[k];
  const applyCols = () => {
    cols = colsCss();
    const ct = $('#ct'); if (!ct) return;
    COLK.forEach(k => ct.classList.toggle('hc-' + k, hid.has(k)));
    $$('#ct .tr:not(.audr)').forEach(r => r.setAttribute('style', cols));
    const cb = $('#colb'); if (cb) { cb.classList.toggle('on', hid.size > 0); cb.querySelector('em').textContent = hid.size ? `${COLK.length - hid.size}/${COLK.length}` : ''; }
  };
  ctRo.observe($('#ct'));
  const colsMenu = (anchor) => ddMenu(anchor, `<div class="ddt">${L('Что показывать в таблице', 'Šta prikazati u tabeli', 'Show in table')}</div>` + COLK.map(k => `<button data-v="${k}" class="colo" ${k === 'name' ? 'disabled' : ''}><span class="ckb ${hid.has(k) ? '' : 'on'}">${ic('check')}</span>${esc(colName(k))}${k === 'name' ? `<small>${L('всегда', 'uvek', 'always')}</small>` : ''}</button>`).join('') + `<div class="ddn">${L('Поиск ищет по всем данным, даже по скрытым столбцам', 'Pretraga traži po svim podacima, i u skrivenim kolonama', 'Search looks through all data, hidden columns too')}</div>` + (hid.size ? `<button data-v="all" class="colr">${L('Показать все столбцы', 'Prikaži sve kolone', 'Show all columns')}</button>` : ''), (k) => {
    if (k === 'all') hid.clear(); else if (k !== 'name') { if (hid.has(k)) hid.delete(k); else hid.add(k); }
    try { localStorage.xg_cl_hide = JSON.stringify([...hid]); } catch {}
    load().then(() => { const b = $('#colb'); if (b) colsMenu(b); });
  }, 'cols');
  const qDig = () => { const d = q.replace(/[^\d+]/g, '').replace(/^00/, '+').replace(/^\+381/, '0').replace(/^381/, '0'); return d.length >= 3 ? d : ''; };
  const hitHint = (c) => {
    if (!q) return '';
    const out = [], qi = q.trim().replace(/^№\s*/, '');
    if (hid.has('no') && String(c.id) === qi) out.push(`№ ${hl(String(c.id), q, true)}`);
    if (hid.has('phone') && qDig() && String(c.phone || '').replace(/[^\d+]/g, '').replace(/^00/, '+').replace(/^\+381/, '0').replace(/^381/, '0').includes(qDig())) out.push(`${ic('phone', 'ic tiny')}${hl(c.phone, q, true)}`);
    if (c.card_no && c.card_no.toLowerCase() === q.trim().toLowerCase() && String(c.id) !== qi) out.push(`${L('Карта', 'Kartica', 'Card')} ${esc(c.card_no)}`);
    return out.length ? `<small class="mhit">${L('Найдено', 'Pronađeno', 'Match')}: ${out.join(' · ')}</small>` : '';
  };
  const plans = S.info?.plans || [];
  const STS = ['active', 'expiring', 'future', 'frozen', 'expired', 'none'];
  const stName = (k) => k === 'frozen' ? L('Заморожен', 'Zamrznuta', 'Frozen') : k === 'future' ? L('Начнётся позже', 'Počinje kasnije', 'Starts later') : t.st[k];
  const qs = (extra = {}) => new URLSearchParams(Object.entries({ filter, q, status: st.status, plan: st.plan, sort: st.sort, dir: st.dir, date: filter === 'birthday' ? st.bday || localToday() : '', ...extra }).filter(([, v]) => v !== '' && v != null)).toString();
  const hdr = (k, label) => `<button class="sth ${st.sort === k ? 'on' : ''}" data-s="${k}">${esc(label)}${SORT_IC[st.sort === k ? st.dir : '']}</button>`;
  const ddh = (k, label, cur) => `<button class="sth dd ${st.sort === k ? 'on' : ''} ${cur ? 'fl' : ''}" data-dd="${k}"><span>${esc(cur || label)}</span>${st.sort === k ? SORT_IC[st.dir] : ''}${CARET}</button>`;
  let last = null, seq = 0;
  const canDel = can('clients_delete'), sel = new Map();
  let selMode = false;
  const SEL_IC = '<svg viewBox="0 0 24 24" class="ic" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="8" height="8" rx="2"/><path d="M5 7l1.5 1.5L9 6"/><rect x="3" y="13" width="8" height="8" rx="2"/><path d="M14 7h7M14 17h7"/></svg>';
  const bulk = document.createElement('div'); bulk.className = 'bulk'; bulk.hidden = true; main.appendChild(bulk);
  const drawBulk = () => {
    bulk.hidden = !selMode;
    if (!selMode) return;
    if (!sel.size) { bulk.innerHTML = `<span class="bn bh">${ic('check')}${L('Отмечайте клиентов галочкой или нажатием на строку', 'Označite članove kvačicom ili klikom na red', 'Tick members or tap their row')}</span><button class="b w sm" id="bkx">${L('Готово', 'Gotovo', 'Done')}</button>`; $('#bkx', bulk).onclick = () => { selMode = false; load(); }; return; }
    bulk.innerHTML = `<span class="bn">${ic('check')}${L('Выбрано', 'Izabrano', 'Selected')}: <b>${sel.size}</b></span><button class="b w sm" id="bkc">${ic('x', 'ic tiny')}<span class="bt">${L('Снять выделение', 'Poništi izbor', 'Clear selection')}</span></button><button class="b rd sm" id="bkd">${ic('trash')}${L('Удалить', 'Obriši', 'Delete')} (${sel.size})</button>`;
    $('#bkc', bulk).onclick = () => { sel.clear(); paintSel(); };
    $('#bkd', bulk).onclick = () => bulkDeleteDialog([...sel.values()], (done) => { done.forEach(id => sel.delete(id)); paintSel(); load(); });
  };
  const paintSel = () => {
    $$('#ct [data-ck]').forEach(b => { const on = sel.has(+b.dataset.ck); b.classList.toggle('on', on); b.setAttribute('aria-checked', on); b.closest('.tr')?.classList.toggle('sel', on); });
    const ids = (last?.clients || []).map(c => c.id), n = ids.filter(id => sel.has(id)).length, all = $('#ckall');
    if (all) { all.querySelector('.ckb').className = `ckb ${n && n === ids.length ? 'on' : n ? 'part' : ''}`; all.querySelector('em').textContent = n && n === ids.length ? L('Снять выделение', 'Poništi izbor', 'Unselect all') : L(`Выбрать всех на странице (${ids.length})`, `Izaberi sve na strani (${ids.length})`, `Select all on page (${ids.length})`); }
    drawBulk();
  };
  const load = async () => {
    const my = ++seq;
    const bd = filter === 'birthday', per = bd ? 500 : st.per;
    const r = await api(`/api/admin/clients?${qs({ limit: per, offset: bd ? 0 : st.page * per })}`);
    if (!alive() || my !== seq) return;
    last = r;
    if (bd) st.page = 0; else if (r.offset !== st.page * per) st.page = Math.floor(r.offset / per);
    $$('#fl button').forEach(b => b.classList.toggle('on', b.dataset.f === filter));
    const pages = Math.max(1, Math.ceil(r.total / per));
    const planCur = st.plan === 'none' ? L('Без абонемента', 'Bez članarine', 'No membership') : st.plan ? planNameById(+st.plan) : '';
    const from = r.total ? st.page * st.per + 1 : 0, to = Math.min(r.total, (st.page + 1) * st.per);
    const pg = () => { const out = [], cur = st.page; for (let i = 0; i < pages; i++) { if (i === 0 || i === pages - 1 || Math.abs(i - cur) <= 1) out.push(i); else if (out[out.length - 1] !== '…') out.push('…'); } return out; };
    $('#ct').innerHTML = `<div class="ch"><h3>${t.cl.found(r.total)}</h3>${bd ? bdNav('bdln', st.bday || '', 1) : ''}${filter === 'debt' && r.debt_total ? `<span class="dtot">${L('Всего долгов', 'Ukupan dug', 'Total debt')}: <b>${din(r.debt_total)} ${cu()}</b></span>${can('bar_sell') ? `<a class="b w sm" href="/api/admin/debts/pdf"><span class="xi">${PDF_IC}</span>${L('Список должников', 'Spisak dužnika', 'Debtors list')}</a>` : ''}` : ''}${canDel && r.clients.length ? `<button type="button" class="b sm selm ${selMode ? 'k' : 'w'}" id="selm" data-tt="${esc(selMode ? L('Выйти из режима выбора', 'Izađi iz režima izbora', 'Leave selection mode') : L('Включите, чтобы отметить нескольких клиентов и удалить их одной кнопкой', 'Uključite da označite više članova i obrišete ih jednim klikom', 'Turn on to mark several members and delete them at once'))}">${selMode ? ic('x', 'ic tiny') : SEL_IC}<span>${selMode ? L('Готово', 'Gotovo', 'Done') : L('Выбрать несколько', 'Izaberi više', 'Select several')}</span></button>${selMode ? `<button type="button" class="ckall" id="ckall"><span class="ckb">${ic('check')}</span><em></em></button>` : ''}` : ''}<div class="clr">${st.sort || st.plan || st.status ? `<button class="b w sm" id="clrs">${ic('x', 'ic tiny')}${L('Сбросить', 'Poništi', 'Reset')}</button>` : ''}<button type="button" class="b w sm colb" id="colb" data-tt="${esc(L('Выбрать, какие столбцы видно в таблице', 'Izaberi koje kolone se vide u tabeli', 'Choose which columns are visible'))}">${COLS_IC}<span>${L('Столбцы', 'Kolone', 'Columns')}</span><em></em></button><label class="perw"><span>${L('Показывать', 'Prikaži', 'Show')}</span><button class="b w sm" id="perb">${st.per}${CARET}</button></label></div></div>
      <div class="tr th" style="${cols}">${hdr('no', t.cl.no)}${hdr('name', t.cl.name)}${hdr('phone', t.cl.phone)}${ddh('plan', t.cl.plan, planCur)}${hdr('end', t.cl.until)}${ddh('status', t.cl.status, st.status ? stName(st.status) : '')}${hdr('last', t.cl.last)}${act ? '<span></span>' : ''}</div>` +
      ((bd ? (a, f) => bdGroups(a, f, undefined, st.bday || localToday()) : (a, f) => a.map(f).join(''))(r.clients, c => `<a class="tr" href="#/client/${c.id}" style="${cols}"><span class="cno">${q ? hl(String(c.id), q, true) : c.id}</span><span class="who">${canDel ? `<span class="ckb" data-ck="${c.id}" role="checkbox" aria-checked="false" aria-label="${esc(c.name)}">${ic('check')}</span>` : ''}${avatar(c)}<span><b>${q ? hl(c.name, q) : esc(c.name)}</b>${c.in_gym ? `<small style="color:#15803d;font-weight:700">● ${t.cc.inGym(hm(c.in_gym.since))}</small>` : ''}${c.debt ? `<small class="cdebt">${L('Долг', 'Dug', 'Debt')} ${din(c.debt)} ${cu()}</small>` : ''}${hitHint(c)}</span></span>
        <span class="mono pcl" data-n="№ ${c.id}"><i class="pv">${q ? hl(c.phone, q, true) : esc(c.phone)}</i></span><span>${esc(c.plan ? planNameById(c.plan_id) : '—')}</span><span class="mono">${dmy(c.end_date)}</span><span>${statusPill(c)}</span><span class="mono muted">${c.last_visit ? dmy(c.last_visit) : '—'}</span>${act ? `<span class="cact">${can('clients') ? `<button class="ib" data-ced="${c.id}" data-tt="${esc(t.cl.edit)}" aria-label="${esc(t.cl.edit)}">${ic('edit')}</button>` : ''}${can('clients_delete') ? `<button class="ib del" data-cdl="${c.id}" data-tt="${esc(t.cl.del)}" aria-label="${esc(t.cl.del)}">${ic('trash')}</button>` : ''}</span>` : ''}</a>`) || `<div class="empty">${L('Никого не найдено', 'Nema rezultata', 'Nothing found')}</div>`) +
      (r.total > per ? `<div class="pgn"><span>${from}–${to} ${L('из', 'od', 'of')} ${r.total}</span><div class="pgb"><button class="b w sm" data-pg="${st.page - 1}" ${st.page ? '' : 'disabled'} aria-label="prev">‹</button>${pg().map(i => i === '…' ? '<i>…</i>' : `<button class="b sm ${i === st.page ? 'k' : 'w'}" data-pg="${i}">${i + 1}</button>`).join('')}<button class="b w sm" data-pg="${st.page + 1}" ${st.page < pages - 1 ? '' : 'disabled'} aria-label="next">›</button></div></div>` : '');
    const byId = Object.fromEntries(r.clients.map(c => [c.id, c]));
    $$('[data-ced]').forEach(b => b.onclick = (e) => { e.preventDefault(); e.stopPropagation(); location.hash = `#/client/${b.dataset.ced}/edit`; });
    $$('[data-cdl]').forEach(b => b.onclick = (e) => { e.preventDefault(); e.stopPropagation(); deleteClientDialog(byId[b.dataset.cdl], () => { sel.delete(+b.dataset.cdl); paintSel(); load(); }); });
    $$('#ct [data-ck]').forEach(b => b.onclick = (e) => { e.preventDefault(); e.stopPropagation(); const id = +b.dataset.ck; if (sel.has(id)) sel.delete(id); else sel.set(id, byId[id]); paintSel(); });
    $('#ct').classList.toggle('selm', selMode);
    applyCols();
    $('#colb') && ($('#colb').onclick = (e) => { e.preventDefault(); if (document.querySelector('.ddm.cols')) { document.querySelector('.ddm.cols').remove(); return; } colsMenu($('#colb')); });
    $('#selm') && ($('#selm').onclick = () => { selMode = !selMode; if (!selMode) sel.clear(); load(); });
    if (selMode) $$('#ct a.tr').forEach(a => a.addEventListener('click', (e) => { const b = a.querySelector('[data-ck]'); if (!b || e.target.closest('.cact')) return; e.preventDefault(); b.click(); }));
    $('#ckall') && ($('#ckall').onclick = () => { const all = r.clients.every(c => sel.has(c.id)); r.clients.forEach(c => all ? sel.delete(c.id) : sel.set(c.id, c)); paintSel(); });
    paintSel();
    bdNavBind($('#bdln'), st.bday || '', (x) => { st.bday = x === localToday() ? '' : x; load(); });
    $$('#ct [data-s]').forEach(b => b.onclick = () => {
      const k = b.dataset.s;
      if (st.sort !== k) { st.sort = k; st.dir = k === 'last' || k === 'end' ? 'desc' : 'asc'; }
      else if ((st.dir === 'asc') === !(k === 'last' || k === 'end')) st.dir = st.dir === 'asc' ? 'desc' : 'asc';
      else { st.sort = ''; st.dir = 'asc'; }
      st.page = 0; load();
    });
    const sortItems = (k, a, d) => `<div class="ddt">${L('Сортировка', 'Sortiranje', 'Sort')}</div><button data-v="s:asc" class="${st.sort === k && st.dir === 'asc' ? 'on' : ''}">${SORT_IC.asc}${esc(a)}</button><button data-v="s:desc" class="${st.sort === k && st.dir === 'desc' ? 'on' : ''}">${SORT_IC.desc}${esc(d)}</button>${st.sort === k ? `<button data-v="s:">${SORT_IC['']}${L('Без сортировки', 'Bez sortiranja', 'No sorting')}</button>` : ''}`;
    $$('#ct [data-dd]').forEach(b => b.onclick = () => {
      const k = b.dataset.dd;
      const html = k === 'plan'
        ? sortItems('plan', L('По абонементу: А → Я', 'Po članarini: A → Ž', 'By membership: A → Z'), L('По абонементу: Я → А', 'Po članarini: Ž → A', 'By membership: Z → A')) + `<div class="ddt">${L('Показать', 'Prikaži', 'Show')}</div><button data-v="f:" class="${st.plan ? '' : 'on'}">${L('Все абонементы', 'Sve članarine', 'All memberships')}</button>${plans.map(p => `<button data-v="f:${p.id}" class="${String(st.plan) === String(p.id) ? 'on' : ''}">${esc(p.name[lang] || p.name.sr)}</button>`).join('')}<button data-v="f:none" class="${st.plan === 'none' ? 'on' : ''}">${L('Без абонемента', 'Bez članarine', 'No membership')}</button>`
        : sortItems('status', L('Сначала активные', 'Prvo aktivne', 'Active first'), L('Сначала истёкшие', 'Prvo istekle', 'Expired first')) + `<div class="ddt">${L('Показать', 'Prikaži', 'Show')}</div><button data-v="f:" class="${st.status ? '' : 'on'}">${L('Все статусы', 'Svi statusi', 'All statuses')}</button>${STS.map(x => `<button data-v="f:${x}" class="${st.status === x ? 'on' : ''}"><i class="dot ${x}"></i>${esc(stName(x))}</button>`).join('')}`;
      ddMenu(b, html, (v) => {
        const [kind, val] = v.split(':');
        if (kind === 's') { st.sort = val ? k : ''; st.dir = val || 'asc'; }
        else st[k] = val;
        st.page = 0; load();
      });
    });
    $('#perb').onclick = () => ddMenu($('#perb'), PERS.map(n => `<button data-v="${n}" class="${n === st.per ? 'on' : ''}">${n} ${L('клиентов', 'članova', 'members')}</button>`).join(''), (v) => { st.per = +v; st.page = 0; try { localStorage.xg_cl_per = v; } catch {} load(); }, 'sm');
    $('#clrs') && ($('#clrs').onclick = () => { Object.assign(st, { sort: '', dir: 'asc', plan: '', status: '', page: 0 }); load(); });
    $$('#ct [data-pg]').forEach(b => b.onclick = () => { st.page = +b.dataset.pg; load().then(() => $('#ct').scrollIntoView({ block: 'start', behavior: 'smooth' })); });
  };
  $$('#fl button').forEach(b => b.onclick = () => { filter = st.filter = b.dataset.f; st.page = 0; load(); });
  let tm; $('#cq').oninput = () => { clearTimeout(tm); tm = setTimeout(() => { q = st.q = $('#cq').value.trim(); st.page = 0; load(); }, 180); };
  await load();
}

const IMP_FIELDS = ['first_name', 'last_name', 'phone', 'birthday', 'end_date', 'start_date', 'plan', 'card_no', 'address', 'note'];
const IMP_LBL = { first_name: ['Имя (или имя и фамилия)', 'Ime (ili ime i prezime)', 'First name (or full name)'], last_name: ['Фамилия', 'Prezime', 'Last name'], phone: ['Телефон', 'Telefon', 'Phone'], birthday: ['Дата рождения', 'Datum rođenja', 'Date of birth'], end_date: ['Абонемент до', 'Članarina do', 'Membership until'], start_date: ['Абонемент с', 'Članarina od', 'Membership from'], plan: ['Абонемент (название)', 'Članarina (naziv)', 'Membership (name)'], card_no: ['Номер карты', 'Broj kartice', 'Card number'], address: ['Адрес', 'Adresa', 'Address'], note: ['Заметка', 'Napomena', 'Note'] };
const IMP_GUESS = { first_name: /^(ime|имя|first|name|фио|клиент|član|clan)/i, last_name: /^(prezime|фамилия|last|surname)/i, phone: /(tel|phone|телеф|mob)/i, birthday: /(rođ|rod|рожд|birth|dob)/i, end_date: /(\bdo$|\bдо$|ističe|istice|end|оконч|действ|važi|vazi|expir)/i, start_date: /(\bod$|^с$|start|начал|počet)/i, plan: /(članarin|clanarin|абонем|plan|tip|тип|paket)/i, card_no: /(kartic|карт|card)/i, address: /(adres|адрес|address)/i, note: /(napom|замет|прим|note|коммент)/i };
function parseCSV(text) {
  text = text.replace(/^﻿/, '');
  const first = text.split(/\r?\n/)[0] || '';
  const d = [';', '\t', ','].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
    else if (ch === '"') q = true;
    else if (ch === d) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); if (row.some(c => c.trim())) rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  row.push(cell); if (row.some(c => c.trim())) rows.push(row);
  return rows;
}
function importDialog(reload) {
  const m = modal(`<div class="mh"><div><h2>${L('Импорт клиентов', 'Uvoz članova', 'Import members')}</h2><small>${L('Файл CSV или Excel, сохранённый как CSV (в том числе выгрузка из старой программы Access)', 'CSV fajl ili Excel sačuvan kao CSV (i izvoz iz stare Access baze)', 'A CSV file or Excel saved as CSV (including an export from the old Access database)')}</small></div><button class="x" data-close>${ic('x')}</button></div>
    <div class="mb" id="imb"><label class="b w big" style="cursor:pointer">${ic('down')}${L('Выбрать файл', 'Izaberi fajl', 'Choose file')}<input type="file" accept=".csv,.txt,text/csv" hidden id="impf"></label>
      <div class="mnote">${L('Первая строка — названия колонок. Телефон обязателен. Клиенты с уже существующим телефоном пропускаются, чтобы не было дублей.', 'Prvi red — nazivi kolona. Telefon je obavezan. Članovi sa već postojećim telefonom se preskaču, da ne bude duplikata.', 'The first row holds column names. Phone is required. Members whose phone already exists are skipped to avoid duplicates.')}</div></div>`, { wide: true });
  $('#impf', m).onchange = async (ev) => {
    const f = ev.target.files[0]; if (!f) return;
    const buf = await f.arrayBuffer();
    let text = new TextDecoder('utf-8').decode(buf);
    if (text.includes('�')) text = new TextDecoder('windows-1250').decode(buf);
    const rows = parseCSV(text);
    if (rows.length < 2) { toast(L('В файле нет данных', 'Fajl je prazan', 'The file is empty'), 'bad'); return; }
    const head = rows[0].map(h => h.trim()), data = rows.slice(1);
    const map = {}; IMP_FIELDS.forEach(k => { map[k] = head.findIndex((h, j) => IMP_GUESS[k].test(h) && !Object.values(map).includes(j)); });
    const opts = (k) => `<option value="-1">—</option>` + head.map((h, i) => `<option value="${i}" ${map[k] === i ? 'selected' : ''}>${esc(h || '#' + (i + 1))}</option>`).join('');
    const build = () => data.map(r => Object.fromEntries(IMP_FIELDS.map(k => [k, map[k] >= 0 ? (r[map[k]] || '').trim() : ''])));
    $('#imb', m).innerHTML = `<div class="mnote"><b>${esc(f.name)}</b> · ${L('строк', 'redova', 'rows')}: ${data.length}</div>
      <div class="grid-f">${IMP_FIELDS.map(k => `<label class="fld">${IMP_LBL[k][{ ru: 0, sr: 1, en: 2 }[lang]]}<select class="inp" data-map="${k}">${opts(k)}</select></label>`).join('')}</div>
      <div class="cardw tbl" style="max-height:220px;overflow:auto" id="impv"></div>
      <div class="mnote" id="impr"></div>
      <button class="b o big" id="impgo">${ic('check')}${L('Импортировать', 'Uvezi', 'Import')}</button>`;
    const preview = async () => {
      const b = build();
      $('#impv', m).innerHTML = b.slice(0, 5).map(r => `<div class="tr" style="grid-template-columns:1.4fr 1fr 1fr 1fr;min-height:38px;font-size:13px"><b>${esc(r.first_name)} ${esc(r.last_name)}</b><span class="mono">${esc(r.phone)}</span><span class="mono">${esc(r.birthday)}</span><span class="mono">${esc(r.end_date)}</span></div>`).join('');
      try {
        const r = await api('/api/admin/clients/import', { method: 'POST', body: { rows: b, dry: true } });
        $('#impr', m).innerHTML = L(`Будет добавлено: <b>${r.added}</b> · уже есть в базе: ${r.dup} · без имени или телефона: ${r.bad}`, `Biće dodato: <b>${r.added}</b> · već postoji: ${r.dup} · bez imena ili telefona: ${r.bad}`, `Will be added: <b>${r.added}</b> · already in the database: ${r.dup} · without name or phone: ${r.bad}`);
        $('#impgo', m).disabled = !r.added;
      } catch (e) { $('#impr', m).textContent = errMsg(e); }
    };
    $$('[data-map]', m).forEach(s => s.onchange = () => { map[s.dataset.map] = +s.value; preview(); });
    $('#impgo', m).onclick = async () => {
      $('#impgo', m).disabled = true;
      try { const r = await api('/api/admin/clients/import', { method: 'POST', body: { rows: build() } }); toast(L(`Добавлено клиентов: ${r.added}`, `Dodato članova: ${r.added}`, `Members added: ${r.added}`)); m.close(); reload(); }
      catch (e) { toast(errMsg(e), 'bad'); $('#impgo', m).disabled = false; }
    };
    preview();
  };
}

async function pageForm(id, main = $('#main')) {
  if (!can('clients')) { main.innerHTML = `<div class="empty">${t.err.forbidden}</div>`; return; }
  const c = id ? (await api(`/api/admin/clients/${id}`)).client : null;
  const memPlans = S.info.plans.filter(p => p.kind === 'membership');
  const st = { plan: c ? null : memPlans[0]?.id, method: 'cash', photo: null, stream: null };
  const td = localToday();
  main.innerHTML = `<div class="ph1"><h1><small>${c ? `<a href="#/client/${c.id}">${esc(c.name)}</a>` : t.reg.crumb}</small>${c ? t.reg.edit : t.reg.title}</h1>
    <div class="acts">${c && can('clients_delete') ? `<button class="b r" id="cdel" type="button">${ic('trash')}${t.cl.del}</button>` : ''}<a class="b w" href="${c ? '#/client/' + c.id : '#/clients'}">${t.reg.cancel}</a><button class="b o big" id="save">${ic('check')}${c ? t.reg.saveEdit : t.reg.save}</button></div></div>
    <div class="regg ${c ? 'ed' : ''}">
      <div class="cam"><div class="ch"><h3>${t.reg.photo}</h3>${ic('cam')}</div>
        <div class="view" id="cv">${c?.has_photo ? `<img src="/api/admin/clients/${c.id}/photo?v=${S.photoVer}">` : `<div class="hint">${ic('cam')}<br>${t.reg.camHint}</div>`}</div>
        <button class="b lm" id="cb">${ic('cam')}${t.reg.camStart}</button>
        <label class="b w" style="background:#1c1c1f;border-color:#26262a;color:#fff;cursor:pointer">${ic('img')}${t.reg.upload}<input type="file" accept="image/*" id="cf" hidden></label>
      </div>
      <div class="cardw" style="padding:20px"><div class="rgh"><h3>${t.reg.data}</h3>${c ? `<span class="rgno"><small>№</small><b>${c.id}</b></span>` : S.me.is_owner ? `<label class="rgno ed" title="${esc(L('Номер клиента. Можно изменить', 'Broj člana. Može se promeniti', 'Member number. Can be changed'))}"><small>№</small><input id="cno" size="4" inputmode="numeric" maxlength="6" autocomplete="off" aria-label="${esc(L('Номер клиента', 'Broj člana', 'Member number'))}">${ic('edit')}</label>` : `<span class="rgno"><small>№</small><b id="cno">…</b></span>`}</div>
        ${c ? '' : '<div class="rgnm" id="cnom" hidden></div>'}
        <form class="grid-f" id="rf" autocomplete="off">
          <label class="fld"><span>${t.reg.first} <em class="req">${t.reg.req}</em></span><input class="inp" name="first_name" value="${esc(c?.first_name || '')}"></label>
          <label class="fld"><span>${t.reg.last} ${c ? `<em>${t.reg.opt}</em>` : `<em class="req">${t.reg.req}</em>`}</span><input class="inp" name="last_name" value="${esc(c?.last_name || '')}"></label>
          <label class="fld"><span>${t.reg.phone} <em class="req">${t.reg.req}</em></span><input class="inp" name="phone" type="tel" inputmode="tel" maxlength="20" placeholder="064 123 45 67" value="${esc(c?.phone || '')}"></label>
          <label class="fld"><span>${t.reg.bday} ${c ? `<em>${t.reg.opt}</em>` : `<em class="req">${t.reg.req}</em>`}</span><input class="inp" name="birthday" type="date" max="${td}" value="${esc(c?.birthday || '')}"></label>
          <label class="fld"><span>${L('Пол', 'Pol', 'Gender')} ${c ? `<em>${L('для раздевалки', 'za svlačionicu', 'for the locker room')}</em>` : `<em class="req">${t.reg.req}</em>`}</span><select class="inp" name="gender"><option value="">${L('не указан', 'nije navedeno', 'not set')}</option><option value="m" ${c?.gender === 'm' ? 'selected' : ''}>${L('Мужской', 'Muški', 'Male')}</option><option value="f" ${c?.gender === 'f' ? 'selected' : ''}>${L('Женский', 'Ženski', 'Female')}</option></select></label>
          <label class="fld full adr"><span>${t.reg.addr} <em>${t.reg.opt}</em></span><input class="inp" name="address" autocomplete="off" value="${esc(c?.address || '')}"><div class="sres" id="adr" hidden></div></label>
          ${c && can('payments_edit') ? `<label class="fld cpf"><span>${L('Индивидуальная цена в месяц', 'Individualna mesečna cena', 'Individual monthly price')} <em>${t.reg.opt}</em></span><input class="inp" name="custom_price" type="number" min="1" step="50" inputmode="numeric" placeholder="${esc(L(`обычная: ${din(S.info.plans.find(p => p.id === c.plan_id)?.price || S.info.plans.find(p => p.kind === 'membership')?.price || 0)}`, `standardna: ${din(S.info.plans.find(p => p.id === c.plan_id)?.price || S.info.plans.find(p => p.kind === 'membership')?.price || 0)}`, `standard: ${din(S.info.plans.find(p => p.id === c.plan_id)?.price || S.info.plans.find(p => p.kind === 'membership')?.price || 0)}`))}" value="${c.custom_price || ''}"><small class="muted">${L('По договорённости. Пусто — обычная цена. Новые клиенты платят обычную цену.', 'Po dogovoru. Prazno — standardna cena. Novi članovi plaćaju standardnu cenu.', 'By agreement. Empty — standard price. New members pay the standard price.')}</small></label>` : ''}
          <label class="fld"><span>${t.reg.regDate} <em>${t.reg.auto}</em></span><input class="inp" value="${dmy(c?.created_at?.slice(0, 10) || td)}" disabled style="background:var(--dis0)"></label>
          <label class="fld">${t.reg.lang}<select class="inp" name="lang">${[['sr', 'Srpski'], ['ru', 'Русский'], ['en', 'English']].map(([v, n]) => `<option value="${v}" ${(c?.lang || 'sr') === v ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
          ${c ? '' : `<label class="fld full"><span>${t.reg.card} <em>${t.reg.opt}</em></span><input class="inp" name="card_no"></label>`}
          <label class="fld full"><span>${t.reg.note} <em>${t.reg.opt}</em></span><textarea class="inp" name="note">${esc(c?.note || '')}</textarea></label>
          <div class="full" style="display:flex;flex-direction:column;gap:10px;margin-top:4px">
            ${c ? '' : `<label class="chk" id="cdl"><input type="checkbox" name="consent_data">${t.reg.c1}</label>`}
            <label class="chk"><input type="checkbox" name="consent_bday" ${c ? (c.consent_bday ? 'checked' : '') : 'checked'}>${t.reg.c3}</label>
            ${c ? '' : `<label class="chk"><input type="checkbox" name="give_access" checked>${t.reg.c2}</label>`}
          </div>
          <div class="full" id="dup"></div>
          <div class="full er" id="fe" style="color:#c62828;font-weight:600;font-size:14px"></div>
        </form></div>
      ${c ? '' : `<div class="cardw" style="padding:20px;display:flex;flex-direction:column;gap:12px"><h3 style="font:600 19px var(--head);text-transform:uppercase">${t.reg.plan}</h3>
        <div class="plans" id="pl">${memPlans.map(p => `<button class="plan" data-p="${p.id}"><span><b>${esc(p.name[lang])}</b><small>${termLbl(p.days)}</small></span><span class="pr">${din(p.price)} ${cu()}</span></button>`).join('')}
          <button class="plan" data-p=""><span><b style="font-size:15px">${t.reg.noPlan}</b></span></button>
          ${can('admins') ? `<button class="plan stfp" data-p="staff"><span><b style="font-size:15px">${ic('user', 'ic tiny')} ${L('Сотрудник', 'Zaposleni', 'Staff')}</b><small>${L('Вход без абонемента, учёт рабочего времени', 'Ulaz bez članarine, evidencija radnog vremena', 'Entry without membership, working time tracked')}</small></span></button>
          <div class="ncstf" id="ncstf" hidden><label class="fld">${L('Должность', 'Pozicija', 'Position')}<input class="inp" id="nc_role" maxlength="40" placeholder="${esc(L('Тренер', 'Trener', 'Coach'))}"></label>
            <div class="fzq r4">${[L('Тренер', 'Trener', 'Coach'), L('Администратор', 'Administrator', 'Receptionist'), L('Уборка', 'Higijena', 'Cleaning'), L('Владелец', 'Vlasnik', 'Owner')].map(r => `<button type="button" class="b w sm" data-nr="${esc(r)}">${esc(r)}</button>`).join('')}</div></div>` : ''}</div>
        ${can('payments') ? `<div class="sum" id="ps"></div><label class="fld" id="npf">${L('Сколько заплатил', 'Koliko je platio', 'Amount paid')}, din<input class="inp" id="npa" type="number" min="0" step="50" inputmode="numeric"></label>` : ''}</div>`}
    </div>`;
  const form = $('#rf');
  const now0 = $('#npa') ? oweBox($('#npa'), () => memPlans.find(p => p.id === st.plan)?.price) : null;
  if (now0) $('#npf').after(now0.el);
  const drawPlan = () => {
    if (now0) { const p = memPlans.find(p => p.id === st.plan); $('#npf').hidden = !p; $('#npa').value = p ? p.price : ''; now0.draw(); }
    $$('#pl .plan').forEach(b => b.classList.toggle('on', String(st.plan || '') === b.dataset.p));
    const p = memPlans.find(p => p.id === st.plan);
    if ($("#ncstf")) $("#ncstf").hidden = st.plan !== 'staff';
    if ($('#ps') && st.plan === 'staff') { $('#ps').innerHTML = `<div><span>${L('Тариф «Сотрудник»', 'Tarifa „Zaposleni“', 'Staff rate')}</span></div><b>0</b>`; return; }
    if ($('#ps')) $('#ps').innerHTML = p ? `<div><span>${t.reg.toPay}</span><br><span>${t.reg.from}: ${dmy(td)} → ${dmy(planEndLocal(td, p.days))}</span></div><b>${din(p.price)} ${cu()}</b>` : `<div><span>${t.reg.noPlan}</span></div><b>0</b>`;
  };
  $$('#pl .plan').forEach(b => b.onclick = (e) => { e.preventDefault(); st.plan = b.dataset.p === 'staff' ? 'staff' : b.dataset.p ? +b.dataset.p : null; drawPlan(); });
  $$('[data-nr]').forEach(b => b.onclick = () => { $('#nc_role').value = b.dataset.nr; });
  if (!c) drawPlan();
  const no = c ? null : $('#cno'), noEd = no?.tagName === 'INPUT';
  let next = null, noTm;
  const noOwn = () => noEd && next && no.value !== '' && +no.value !== next ? +no.value : null;
  const noMsg = (m, bad) => { const b = $('#cnom'); if (!b) return; b.hidden = !m; b.textContent = m || ''; b.classList.toggle('bad', !!bad); no.closest('.rgno').classList.toggle('bad', !!bad); };
  const noLoad = async () => {
    const r = await api('/api/admin/clients/next-id').catch(() => null);
    if (!r || !no.isConnected) return;
    const keep = noOwn(); next = r.next;
    if (noEd) { if (!keep && document.activeElement !== no) no.value = next; } else no.textContent = next;
  };
  const noCheck = async () => {
    const v = noOwn();
    if (!v) return noMsg('');
    const r = await api(`/api/admin/clients/next-id?id=${v}`).catch(() => null);
    if (!r || noOwn() !== v) return;
    if (r.taken) noMsg(L(`Номер ${v} уже занят`, `Broj ${v} je zauzet`, `Number ${v} is taken`), true);
    else noMsg(v > r.next ? L(`Свободен. Следующие клиенты получат номера с ${v + 1}`, `Slobodan. Sledeći članovi dobijaju brojeve od ${v + 1}`, `Free. The next members will get numbers from ${v + 1}`) : L('Номер свободен', 'Broj je slobodan', 'The number is free'));
  };
  if (no) { noLoad(); every(noLoad, 20000); }
  if (noEd) {
    no.addEventListener('input', () => { const w = no.value.replace(/\D/g, '').replace(/^0+/, ''); if (w !== no.value) no.value = w; clearTimeout(noTm); noTm = setTimeout(noCheck, 250); });
    no.addEventListener('blur', () => { if (!no.value && next) { no.value = next; noMsg(''); } });
    no.addEventListener('focus', () => no.select());
    no.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); no.blur(); } });
  }
  const stopCam = () => { st.stream?.getTracks().forEach(tr => tr.stop()); st.stream = null; };
  window.addEventListener('hashchange', stopCam, { once: true });
  const setPhoto = (url) => { st.photo = url; $('#cv').classList.add('done'); $('#cv').innerHTML = `<img src="${url}">`; $('#cb').innerHTML = `${ic('cam')}${t.reg.retake}`; };
  $('#cb').onclick = async () => {
    if (st.stream) {
      const v = $('#cv video'); const s = Math.min(v.videoWidth, v.videoHeight); const cnv = document.createElement('canvas'); cnv.width = cnv.height = 480;
      cnv.getContext('2d').drawImage(v, (v.videoWidth - s) / 2, (v.videoHeight - s) / 2, s, s, 0, 0, 480, 480);
      stopCam(); setPhoto(cnv.toDataURL('image/jpeg', 0.86)); return;
    }
    try {
      st.stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' }, audio: false });
      $('#cv').classList.remove('done');
      $('#cv').innerHTML = '<video autoplay playsinline muted></video>';
      $('#cv video').srcObject = st.stream;
      $('#cb').innerHTML = `${ic('cam')}${t.reg.shot}`;
    } catch { $('#cv').innerHTML = `<div class="hint">${t.reg.camNo}</div>`; }
  };
  $('#cf').onchange = (e) => {
    const f = e.target.files[0]; if (!f) return;
    const img = new Image(); img.onload = () => { const s = Math.min(img.width, img.height); const cnv = document.createElement('canvas'); cnv.width = cnv.height = 480; cnv.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 480, 480); setPhoto(cnv.toDataURL('image/jpeg', 0.86)); URL.revokeObjectURL(img.src); };
    img.src = URL.createObjectURL(f);
  };
  let dt;
  const dupCheck = () => { clearTimeout(dt); dt = setTimeout(async () => {
    const b = { phone: form.phone.value, first_name: form.first_name.value, last_name: form.last_name.value };
    if (!b.phone && !b.first_name) { $('#dup').innerHTML = ''; return; }
    const r = await api('/api/admin/clients/check-dup', { method: 'POST', body: b }).catch(() => ({ matches: [] }));
    const m = r.matches.filter(x => x.id !== c?.id);
    $('#dup').innerHTML = m.length ? `<div class="dup wb">${ic('bell')}<span>${t.reg.dupWarn} ${m.map(x => `<a href="#/client/${x.id}">${esc(x.name)} · ${esc(x.phone)}</a>`).join(', ')}</span></div>` : `<div class="dup okb">${ic('check')}<span>${t.reg.dupOk}</span></div>`;
  }, 300); };
  ['phone', 'first_name', 'last_name'].forEach(n => form[n].addEventListener('input', dupCheck));
  form.phone.addEventListener('input', () => { const v = form.phone.value, w = v.replace(/[^\d+\s()-]/g, '').replace(/(?!^)\+/g, ''); if (v !== w) form.phone.value = w; });
  form.phone.addEventListener('blur', () => { form.phone.value = fmtPhone(form.phone.value); });
  const clearErr = (el) => { el.classList.remove('err'); const ch = el.closest('.chk'); if (ch) { ch.classList.remove('err'); if (ch.nextElementSibling?.classList.contains('ferr')) ch.nextElementSibling.remove(); } else el.closest('.fld')?.querySelector('.ferr')?.remove(); };
  $$('.inp, input[type=checkbox]', form).forEach(i => i.addEventListener(i.type === 'checkbox' || i.tagName === 'SELECT' ? 'change' : 'input', () => clearErr(i)));
  addrSuggest(form.address, $('#adr'));
  $('#cdel') && ($('#cdel').onclick = () => deleteClientDialog(c, () => { location.hash = '#/clients'; }));
  $('#save').onclick = async () => {
    const f = form; $$('.inp, input[type=checkbox]', f).forEach(clearErr); $('#fe').textContent = '';
    const bad = [];
    const e = (n, m) => { const el = f[n]; if (!el) return; bad.push(el); const box = el.closest('.chk') || el.closest('.fld'); if (el.type === 'checkbox') box.classList.add('err'); else el.classList.add('err'); box.insertAdjacentHTML(el.type === 'checkbox' ? 'afterend' : 'beforeend', `<small class="ferr">${esc(m)}</small>`); };
    if (!f.first_name.value.trim()) e('first_name', t.reg.errFirst);
    if (!c && !f.last_name.value.trim()) e('last_name', L('Укажите фамилию', 'Unesite prezime', 'Enter the surname'));
    if (!phoneValid(f.phone.value)) e('phone', t.reg.errPhone);
    if (!c && (!f.birthday.value || f.birthday.value > localToday() || f.birthday.value < '1900')) e('birthday', L('Укажите дату рождения', 'Unesite datum rođenja', 'Enter the date of birth'));
    if (!c && !f.gender.value) e('gender', L('Укажите пол', 'Izaberite pol', 'Select the gender'));
    if (!c && !f.consent_data.checked) e('consent_data', t.reg.errConsent);
    if (bad.length) { $('#fe').textContent = t.reg.errForm; bad[0].scrollIntoView({ block: 'center', behavior: 'smooth' }); if (bad[0].type !== 'checkbox') bad[0].focus({ preventScroll: true }); return; }
    f.phone.value = fmtPhone(f.phone.value);
    const body = { first_name: f.first_name.value, last_name: f.last_name.value, phone: f.phone.value, birthday: f.birthday.value || null, address: f.address.value, note: f.note.value,
      lang: f.lang.value, consent_bday: f.consent_bday.checked, photo: st.photo || undefined };
    if (f.custom_price) body.custom_price = f.custom_price.value.trim() === '' ? null : +f.custom_price.value;
    if (f.gender) body.gender = f.gender.value || null;
    $('#save').disabled = true;
    try {
      if (c) { await api(`/api/admin/clients/${c.id}`, { method: 'PUT', body }); S.photoVer = Date.now(); toast(t.reg.saved); location.hash = `#/client/${c.id}`; return; }
      Object.assign(body, { consent_data: true, card_no: f.card_no.value || null, plan_id: can('payments') && st.plan !== 'staff' ? st.plan : null, method: st.method, amount: now0 && typeof st.plan === 'number' ? $('#npa').value : undefined, on_debt: !!now0?.on, staff: st.plan === 'staff', staff_role: st.plan === 'staff' ? $('#nc_role').value : undefined, id: noOwn() || undefined });
      const r = await api('/api/admin/clients', { method: 'POST', body });
      stopCam(); toast(`${t.reg.saved} · № ${r.id}`);
      location.hash = `#/client/${r.id}`;
      if (f.give_access.checked) setTimeout(() => openAccess(r.client), 400);
    } catch (err) { $('#fe').textContent = errMsg(err); $('#save').disabled = false; if (err.code === 'id_taken' && no) { noMsg(errMsg(err), true); no.scrollIntoView({ block: 'center', behavior: 'smooth' }); } }
  };
}
const normPhoneJs = (p) => String(p || '').replace(/[^\d+]/g, '').replace(/^00/, '+').replace(/^\+381/, '0').replace(/^381/, '0');
const phoneValid = (p) => { const n = normPhoneJs(p); return /^0\d{8,9}$/.test(n) || /^\+\d{8,15}$/.test(n); };
function fmtPhone(p) {
  const n = normPhoneJs(p);
  if (/^0\d{9}$/.test(n)) return `${n.slice(0, 3)} ${n.slice(3, 6)} ${n.slice(6, 8)} ${n.slice(8)}`;
  if (/^0\d{8}$/.test(n)) return `${n.slice(0, 3)} ${n.slice(3, 6)} ${n.slice(6)}`;
  return String(p || '').trim();
}
const CYR = { А: 'A', Б: 'B', В: 'V', Г: 'G', Д: 'D', Ђ: 'Đ', Е: 'E', Ж: 'Ž', З: 'Z', И: 'I', Ј: 'J', К: 'K', Л: 'L', Љ: 'Lj', М: 'M', Н: 'N', Њ: 'Nj', О: 'O', П: 'P', Р: 'R', С: 'S', Т: 'T', Ћ: 'Ć', У: 'U', Ф: 'F', Х: 'H', Ц: 'C', Ч: 'Č', Џ: 'Dž', Ш: 'Š' };
const toLat = (s) => String(s || '').replace(/[\u0400-\u04FF]/g, (ch) => { const u = ch.toUpperCase(), r = CYR[u]; if (!r) return ch; return ch === u ? r : r.toLowerCase(); });
function addrSuggest(inp, box) {
  if (!inp || !box) return;
  let tm, items = [], sel = -1, ctl;
  const draw = () => { box.hidden = !items.length; box.innerHTML = items.map((x, i) => `<a class="${i === sel ? 'on' : ''}" data-i="${i}">${ic('pin')}<span><b>${esc(x.a)}</b><small>${esc(x.b)}</small></span></a>`).join('') + (items.length ? `<div class="sres-f">${t.reg.addrHint}</div>` : ''); $$('a', box).forEach(a => a.onmousedown = (ev) => { ev.preventDefault(); pick(+a.dataset.i); }); };
  const pick = (i) => { const x = items[i]; if (!x) return; inp.value = x.a + (x.city ? ', ' + x.city : ''); items = []; draw(); inp.dispatchEvent(new Event('change')); };
  inp.addEventListener('input', () => {
    clearTimeout(tm); const q = inp.value.trim();
    if (q.length < 3) { items = []; draw(); return; }
    tm = setTimeout(async () => {
      try {
        ctl?.abort(); ctl = new AbortController();
        const r = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=8&bbox=19.55,45.12,20.05,45.38&layer=street&layer=house`, { signal: ctl.signal }).then(r => r.json());
        const num = (q.match(/\b(\d+[a-zA-Z]?)\s*$/) || [])[1];
        const seen = new Set();
        items = r.features.map(f => f.properties).map(p => {
          const street = toLat(p.street || p.name || ''), hn = p.housenumber || (num && !p.housenumber ? num : '');
          const city = toLat(p.city || p.town || p.village || '');
          return { a: `${street}${hn ? ' ' + hn : ''}`, b: [toLat(p.district || p.locality || ''), city, p.postcode].filter(Boolean).join(' · '), city };
        }).filter(x => x.a.trim() && !seen.has(x.a + x.city) && seen.add(x.a + x.city)).slice(0, 6);
        sel = -1; if (document.activeElement === inp) draw();
      } catch {}
    }, 300);
  });
  inp.addEventListener('keydown', (ev) => {
    if (box.hidden) return;
    if (ev.key === 'ArrowDown') { sel = Math.min(items.length - 1, sel + 1); draw(); ev.preventDefault(); }
    else if (ev.key === 'ArrowUp') { sel = Math.max(0, sel - 1); draw(); ev.preventDefault(); }
    else if (ev.key === 'Enter' && sel >= 0) { pick(sel); ev.preventDefault(); }
    else if (ev.key === 'Escape') { items = []; draw(); }
  });
  inp.addEventListener('blur', () => setTimeout(() => { items = []; draw(); }, 150));
}
async function auditWeeks(box, w = 0) {
  if (!box) return;
  const r = await api(`/api/admin/audit?week=${w}`).catch(() => null);
  if (!r || !box.isConnected) return;
  box.querySelector('.audm')?.remove();
  const short = (d) => dmy(d).slice(0, 5);
  box.insertAdjacentHTML('beforeend', `<div class="audwk"><span>${short(r.from)} – ${dmy(r.to)}</span><b>${r.items.length}</b></div>` +
    (r.items.length ? r.items.map(l => `<div class="tr audr" style="grid-template-columns:120px 100px 170px minmax(0,1fr);min-height:40px;font-size:13px"><span class="mono muted">${short(l.created_at.slice(0, 10))} ${hm(l.created_at)}</span><b>${l.admin_name ? esc(l.admin_name) : `<span class="muted">${L('Клиент', 'Član', 'Member')}</span>`}</b><span>${esc(AUD[lang][l.action] || l.action)}</span><span class="muted" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc((l.details || '').replace(/ #\d+/, ''))}</span></div>`).join('') : `<div class="audempty">${t.adm.logEmpty}</div>`) +
    (r.more ? `<button class="audm" type="button">${ic('down')}${t.adm.logMore(short(r.prev.from), dmy(r.prev.to))}</button>` : `<div class="audempty audm">${t.adm.logEnd}</div>`));
  const m = box.querySelector('button.audm');
  if (m) m.onclick = () => { m.disabled = true; auditWeeks(box, w + 1); };
}
const planMon = (n) => n === 365 ? 12 : n % 30 === 0 ? n / 30 : 0;
const planEndLocal = (start, days) => { const k = planMon(days); if (!k) return addDaysLocal(start, days - 1); const [y, m, d] = start.split('-').map(Number), last = new Date(Date.UTC(y, m + k, 0)).getUTCDate(); return new Date(Date.UTC(y, m - 1 + k, Math.min(d, last), 12)).toISOString().slice(0, 10); };
const termLbl = (n) => { const k = planMon(n); return k ? `${k} ${L(k % 10 === 1 && k !== 11 ? 'месяц' : [2, 3, 4].includes(k % 10) && !(k > 10 && k < 20) ? 'месяца' : 'месяцев', k === 1 ? 'mesec' : k < 5 ? 'meseca' : 'meseci', k === 1 ? 'month' : 'months')}` : `${n} ${t.set.days}`; };
const onDate = (inp, fn) => {
  let typed = false;
  const fire = () => { typed = false; const x = inp.value; if (!x || +x.slice(0, 4) < 2000 || (inp.min && x < inp.min) || (inp.max && x > inp.max)) return; fn(x); };
  inp.onmousedown = () => { typed = false; };
  inp.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); fire(); } else if (e.key !== 'Tab') typed = true; };
  inp.onchange = () => { if (!typed) fire(); };
  inp.onblur = () => { if (typed) fire(); };
};
const bdDayName = (ds) => { const td = localToday(); return ds === td ? L('Сегодня', 'Danas', 'Today') : ds === addDaysLocal(td, 1) ? L('Завтра', 'Sutra', 'Tomorrow') : t.daysFull[new Date(ds + 'T12:00:00Z').getUTCDay()]; };
const bdGroups = (list, fn, day = (c) => c.birthday?.slice(5) === localToday().slice(5) ? 0 : 1, pick = '') => (pick ? [0] : [0, 1]).map(k => {
  const g = pick ? list : list.filter(c => day(c) === k), ds = pick || addDaysLocal(localToday(), k);
  return `<div class="bdsep ${k ? 'tm' : 'td'}"><b>${bdDayName(ds)}</b><span>${dmy(ds)}</span><i></i><em>${g.length || L('нет', 'nema', 'none')}</em></div>` + g.map(fn).join('');
}).join('');
function addDaysLocal(d, n) { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }

const AUD = {
  ru: { 'sale.delete': 'Продажа удалена', 'visit.out_all': 'Вывели всех из зала', 'cash.start': 'Начальная сумма кассы', 'payment.create': 'Оплата', 'payment.delete': 'Оплата удалена', 'client.term': 'Изменён срок', 'client.freeze': 'Заморозка', 'client.unfreeze': 'Разморозка', 'client.create': 'Регистрация', 'client.update': 'Изменены данные', 'client.delete': 'Клиент удалён', 'locker.set': 'Ключи', 'locker.back': 'Ключ вернули', 'client.access': 'Выдан QR для приложения', 'visit.manual': 'Вход вручную', 'visit.unpaid': 'Вход без оплаты', 'visit.checkout': 'Выход вручную', 'client.staff': 'Назначен сотрудником', 'client.unstaff': 'Снят тариф «Сотрудник»',
    'fee.debt_paid': 'Оплачен долг за абонемент', login: 'Вход в программу', 'settings.gallery': 'Галерея сайта', 'payment.edit': 'Исправлена оплата', 'bar.debt': 'Мини-бар в долг', 'bar.debt_paid': 'Оплачен долг мини-бара', 'visit.delete': 'Удалена запись посещения', 'cash.open': 'Открыта смена', 'cash.close': 'Закрыта смена', logout: 'Выход из программы', 'admin.create': 'Создан администратор', 'admin.update': 'Изменён администратор', 'admin.delete': 'Удалён администратор', 'client.import': 'Импорт клиентов', 'bar.stock': 'Приход товара', 'bar.count': 'Пересчёт остатка', 'bar.product': 'Товар', 'bar.free': 'Бесплатно (угощение)', guest: 'Гость', export: 'Экспорт в Excel', 'settings.price': 'Цена', 'settings.hours': 'Время работы', 'settings.special': 'Особые дни', 'settings.currency': 'Валюта' },
  sr: { 'sale.delete': 'Prodaja obrisana', 'visit.out_all': 'Odjavljeni svi', 'cash.start': 'Početno stanje kase', 'payment.create': 'Uplata', 'payment.delete': 'Uplata obrisana', 'client.term': 'Promenjen rok', 'client.freeze': 'Zamrzavanje', 'client.unfreeze': 'Odmrzavanje', 'client.create': 'Registracija', 'client.update': 'Izmenjeni podaci', 'client.delete': 'Član obrisan', 'locker.set': 'Ključevi', 'locker.back': 'Ključ vraćen', 'client.access': 'QR za aplikaciju', 'visit.manual': 'Ručni ulaz', 'visit.unpaid': 'Ulaz bez uplate', 'visit.checkout': 'Ručni izlaz', 'client.staff': 'Postavljen kao zaposleni', 'client.unstaff': 'Uklonjena tarifa „Zaposleni“',
    'fee.debt_paid': 'Plaćen dug za članarinu', login: 'Prijava', 'settings.gallery': 'Galerija sajta', 'payment.edit': 'Ispravljena uplata', 'bar.debt': 'Mini-bar na dug', 'bar.debt_paid': 'Plaćen dug za mini-bar', 'visit.delete': 'Obrisan dolazak', 'cash.open': 'Otvorena smena', 'cash.close': 'Zatvorena smena', logout: 'Odjava', 'admin.create': 'Novi administrator', 'admin.update': 'Izmena administratora', 'admin.delete': 'Obrisan administrator', 'client.import': 'Uvoz članova', 'bar.stock': 'Prijem robe', 'bar.count': 'Ispravka stanja', 'bar.product': 'Artikal', 'bar.free': 'Besplatno (častimo)', guest: 'Gost', export: 'Izvoz u Excel', 'settings.price': 'Cena', 'settings.hours': 'Radno vreme', 'settings.special': 'Posebni dani', 'settings.currency': 'Valuta' },
  en: { 'sale.delete': 'Sale deleted', 'visit.out_all': 'Everyone checked out', 'cash.start': 'Opening cash', 'payment.create': 'Payment', 'payment.delete': 'Payment deleted', 'client.term': 'Term changed', 'client.freeze': 'Freeze', 'client.unfreeze': 'Unfreeze', 'client.create': 'Registration', 'client.update': 'Details changed', 'client.delete': 'Member deleted', 'locker.set': 'Keys', 'locker.back': 'Key returned', 'client.access': 'App QR issued', 'visit.manual': 'Manual check-in', 'visit.unpaid': 'Unpaid check-in', 'visit.checkout': 'Manual check-out', 'client.staff': 'Set as staff', 'client.unstaff': 'Staff rate removed',
    'fee.debt_paid': 'Membership debt paid', login: 'Sign in', 'settings.gallery': 'Website gallery', 'payment.edit': 'Payment corrected', 'bar.debt': 'Mini-bar on credit', 'bar.debt_paid': 'Mini-bar debt paid', 'visit.delete': 'Visit entry deleted', 'cash.open': 'Shift opened', 'cash.close': 'Shift closed', logout: 'Sign out', 'admin.create': 'Administrator created', 'admin.update': 'Administrator changed', 'admin.delete': 'Administrator deleted', 'client.import': 'Members imported', 'bar.stock': 'Stock delivery', 'bar.count': 'Stock corrected', 'bar.product': 'Product', 'bar.free': 'Free (treat)', guest: 'Guest', export: 'Export to Excel', 'settings.price': 'Price', 'settings.hours': 'Opening hours', 'settings.special': 'Special days', 'settings.currency': 'Currency' },
};
function addStaff(done) {
  const m = modal(`<div class="mh"><div><h2>${L('Добавить сотрудника', 'Dodaj zaposlenog', 'Add an employee')}</h2><small>${L('Найдите человека в общей базе клиентов', 'Pronađite osobu u zajedničkoj bazi članova', 'Find the person in the member database')}</small></div><button class="x" data-close>${ic('x')}</button></div>
    <div class="mb"><div class="srchw"><input class="inp" id="as_q" type="search" autocomplete="off" placeholder="${L('№, имя, фамилия или телефон', 'Broj, ime, prezime ili telefon', 'Number, name, surname or phone')}"></div><div id="as_r" class="asr"></div>
      <div class="asn">${L('Человека ещё нет в базе?', 'Osoba još nije u bazi?', 'Not in the database yet?')} <a href="#/new">${L('Сначала зарегистрируйте его', 'Prvo je registrujte', 'Register them first')}</a></div></div>`, { cls: 'asm' });
  const inp = $('#as_q', m), box = $('#as_r', m);
  let tm;
  const hint = () => { box.innerHTML = `<div class="empty">${L('Начните вводить имя, номер или телефон', 'Počnite da kucate ime, broj ili telefon', 'Start typing a name, number or phone')}</div>`; };
  const find = async () => {
    const q = inp.value.trim();
    if (!q) return hint();
    let r; try { r = await api(`/api/admin/clients?q=${encodeURIComponent(q)}&limit=30`); } catch (e) { return toast(errMsg(e), 'bad'); }
    if (!m.isConnected || inp.value.trim() !== q) return;
    box.innerHTML = r.clients.map(c => `<button type="button" class="asi" data-as="${c.id}"><span class="who">${avatar(c)}<span><b>${hl(c.name, q)}</b><small>№ ${hl(String(c.id), q, true)} · ${hl(c.phone || '', q, true)}</small></span></span>${statusPill(c)}</button>`).join('') || `<div class="empty">${L('Никого не найдено', 'Nema rezultata', 'Nothing found')}</div>`;
    $$('[data-as]', box).forEach(b => b.onclick = () => { const c = r.clients.find(x => x.id === +b.dataset.as); m.close(); openStaff(c, done); });
  };
  inp.oninput = () => { clearTimeout(tm); tm = setTimeout(find, 180); };
  inp.onkeydown = (e) => { if (e.key === 'Enter') { const b = $('[data-as]', box); if (b) b.click(); } };
  hint(); inp.focus();
}
function openStaff(c, done) {
  const sf = c.status === 'staff';
  const roles = [L('Тренер', 'Trener', 'Coach'), L('Администратор', 'Administrator', 'Receptionist'), L('Уборка', 'Higijena', 'Cleaning'), L('Владелец', 'Vlasnik', 'Owner')];
  const m = modal(`<div class="mh"><div><h2>${L('Тариф «Сотрудник»', 'Tarifa „Zaposleni“', 'Staff rate')}</h2><small>${esc(c.name)} · № ${c.id}</small></div><button class="x" data-close>${ic('x')}</button></div>
    <div class="mb"><div class="muted" style="font-size:13px;line-height:1.45">${L('Сотрудник входит по QR-коду у двери без абонемента и без выбора шкафчика. Каждый приход и уход записывается как рабочее время — смотрите на странице «Сотрудники».', 'Zaposleni ulazi preko QR koda na vratima bez članarine i bez izbora ormarića. Svaki dolazak i odlazak beleži se kao radno vreme — pogledajte stranu „Zaposleni“.', 'Staff enter with the QR code at the door without a membership and without picking a locker. Every check-in and check-out is recorded as working time — see the “Staff” page.')}</div>
      <label class="fld">${L('Должность', 'Pozicija', 'Position')}<input class="inp" id="sr_role" maxlength="40" value="${esc(roleName(c.staff_role, lang))}" placeholder="${esc(roles[0])}"></label>
      <div class="fzq r4">${roles.map(r => `<button class="b w" data-r="${esc(r)}">${esc(r)}</button>`).join('')}</div>
      ${sf ? `<button class="b w big" id="sr_off">${ic('x')}${L('Снять тариф «Сотрудник»', 'Ukloni tarifu „Zaposleni“', 'Remove staff rate')}</button>` : ''}
      <button class="b k big" id="sr_on">${ic('check')}${sf ? L('Сохранить', 'Sačuvaj', 'Save') : L('Сделать сотрудником', 'Postavi kao zaposlenog', 'Make staff')}</button></div>`);
  $$('[data-r]', m).forEach(b => b.onclick = () => { $('#sr_role', m).value = b.dataset.r; });
  const send = async (staff) => {
    try { await api(`/api/admin/clients/${c.id}/staff`, { method: 'POST', body: { staff, role: $('#sr_role', m).value } }); m.close(); toast(staff ? L('Готово: сотрудник', 'Sačuvano: zaposleni', 'Saved: staff') : L('Тариф «Сотрудник» снят', 'Tarifa uklonjena', 'Staff rate removed')); done(); }
    catch (e) { toast(errMsg(e), 'bad'); }
  };
  $('#sr_on', m).onclick = () => send(true);
  $('#sr_off', m) && ($('#sr_off', m).onclick = () => { if (confirm(L('Снять тариф «Сотрудник»? Вход снова будет только по абонементу.', 'Ukloniti tarifu? Ulaz će ponovo biti samo uz članarinu.', 'Remove the staff rate? Entry will again require a membership.'))) send(false); });
}
async function pageStaff(main, alive) {
  const st = S.stf || (S.stf = { month: localToday().slice(0, 7), open: null });
  const d = await api(`/api/admin/staff?month=${st.month}`);
  if (!alive()) return;
  const mName = (ym) => new Intl.DateTimeFormat(LOC[lang], { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7) - 1, 15))).replace(/\s*г\.$/, '');
  const shift = (k) => { const x = new Date(Date.UTC(+st.month.slice(0, 4), +st.month.slice(5, 7) - 1 + k, 1)); st.month = `${x.getUTCFullYear()}-${String(x.getUTCMonth() + 1).padStart(2, '0')}`; render(); };
  const hh = (m) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
  const now = d.staff.filter(s => s.at_work);
  const total = d.staff.reduce((a, s) => a + s.minutes, 0);
  const cols = 'grid-template-columns:minmax(0,1.6fr) 150px 170px 90px 90px 76px';
  const sst = S.stfSort || (S.stfSort = { k: 'name', dir: 'asc' }), sh = sortHdr(sst, 'data-ss');
  const SK = { name: s => s.name, role: s => roleName(s.role, lang), now: s => s.at_work || '', days: s => s.days_count, hours: s => s.minutes };
  const staffRows = sortRows(d.staff, SK[sst.k] || SK.name, sst.dir);
  main.innerHTML = `<div class="ph1"><h1><small>${L('Учёт рабочего времени', 'Evidencija radnog vremena', 'Working time')}</small>${t.nav.staff}</h1>
    <div class="acts stfa">${can('admins') ? `<button class="b k" id="sadd">${ic('add')}${L('Добавить сотрудника', 'Dodaj zaposlenog', 'Add an employee')}</button>` : ''}<button class="b w" id="pm">‹</button><b style="min-width:170px;text-align:center;text-transform:capitalize">${esc(mName(st.month))}</b><button class="b w" id="nm" ${st.month >= localToday().slice(0, 7) ? 'disabled' : ''}>›</button></div></div>
    <div class="kp"><div class="kpi lm"><div class="k">${L('Сейчас на работе', 'Sada na poslu', 'At work now')}</div><div class="v">${now.length}</div><div class="d">${esc(now.map(s => s.first_name).join(', ') || '—')}</div></div>
      <div class="kpi"><div class="k">${L('Сотрудников', 'Zaposlenih', 'Staff')}</div><div class="v">${d.staff.length}</div></div>
      <div class="kpi"><div class="k">${L('Часов за месяц', 'Sati ovog meseca', 'Hours this month')}</div><div class="v">${hh(total)}</div></div></div>
    <div class="cardw tbl">${d.staff.length ? `<div class="tr th stfh" style="${cols}">${sh('name', L('Сотрудник', 'Zaposleni', 'Employee'))}${sh('role', L('Должность', 'Pozicija', 'Position'))}${sh('now', L('Сейчас', 'Sada', 'Now'))}${sh('days', L('Дней', 'Dana', 'Days'))}${sh('hours', L('Часов', 'Sati', 'Hours'))}<span></span></div>` +
      staffRows.map(s => `<div class="tr stfr" data-id="${s.id}" style="${cols};cursor:pointer"><span class="who">${avatar(s)}<span><b>${esc(s.name)}</b><small>№ ${s.id} · ${esc(s.phone || '')}${s.role ? `<span class="phr"> · ${esc(roleName(s.role, lang))}</span>` : ''}</small></span></span><span class="muted">${esc(roleName(s.role, lang) || '—')}</span>
        <span>${s.at_work ? `<span class="pill ok">● ${L('на работе с', 'na poslu od', 'at work since')} ${hm(s.at_work)}</span>` : '<span class="muted">—</span>'}</span><span class="mono">${s.days_count}</span><span class="mono"><b>${hh(s.minutes)}</b></span><span class="stfe">${can('admins') ? `<button type="button" class="b w sm" data-se="${s.id}" title="${esc(L('Изменить должность', 'Izmeni poziciju', 'Change the position'))}">${ic('edit', 'ic tiny')}</button>` : ''}${ic(st.open === s.id ? 'x' : 'arrow', 'ic tiny')}</span></div>
        ${st.open === s.id ? `<div class="stfd">${s.days.length ? `<div class="tr th stfdr" style="grid-template-columns:150px 110px 110px 110px minmax(0,1fr)"><span>${L('Дата', 'Datum', 'Date')}</span><span>${L('Пришёл', 'Došao', 'In')}</span><span>${L('Ушёл', 'Otišao', 'Out')}</span><span>${L('Часов', 'Sati', 'Hours')}</span><span></span></div>` + s.days.map(x => `<div class="tr stfdr" style="grid-template-columns:150px 110px 110px 110px minmax(0,1fr);min-height:40px"><span class="mono">${dmy(x.date)} <span class="muted">${t.days[new Date(x.date + 'T12:00:00Z').getUTCDay()]}</span></span><span class="mono">${hm(x.from)}</span><span class="mono">${x.open ? `<span class="pill ok">${L('на работе', 'na poslu', 'at work')}</span>` : x.to ? hm(x.to) : '—'}</span><span class="mono"><b>${hh(x.minutes)}</b></span><span class="muted">${x.auto ? L('уход не отмечен — закрыто автоматически', 'odlazak nije zabeležen — zatvoreno automatski', 'no check-out — closed automatically') : ''}</span></div>`).join('') : `<div class="empty">${L('В этом месяце не приходил', 'Ovog meseca nije dolazio', 'No days this month')}</div>`}</div>` : ''}`).join('')
      : `<div class="empty" style="padding:28px;line-height:1.6">${L('Сотрудников пока нет. Нажмите «Добавить сотрудника» и выберите человека из базы. После этого он отмечает приход и уход тем же QR-кодом на двери.', 'Još nema zaposlenih. Kliknite „Dodaj zaposlenog“ i izaberite osobu iz baze. Posle toga dolazak i odlazak beleži istim QR kodom na vratima.', 'No staff yet. Press “Add an employee” and pick a person from the database. They then check in and out with the same QR code at the door.')}</div>`}</div>`;
  $('#sadd', main) && ($('#sadd', main).onclick = () => addStaff(render));
  $$('[data-se]', main).forEach(b => b.onclick = (e) => { e.stopPropagation(); const x = d.staff.find(z => z.id === +b.dataset.se); openStaff({ id: x.id, name: x.name, status: 'staff', staff_role: x.role }, render); });
  $('#pm').onclick = () => shift(-1);
  $('#nm').onclick = () => shift(1);
  $$('.stfr', main).forEach(r => r.onclick = () => { st.open = st.open === +r.dataset.id ? null : +r.dataset.id; render(); });
  sortBind(main, sst, 'data-ss', ['now', 'days', 'hours'], render);
  onLive = (d) => { if (d.type !== 'client') render(); };
}
const mName = (y, m) => new Intl.DateTimeFormat(LOC[lang], { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, 15)));
function monthCard(y, m, vd, inPer) {
  const td = localToday(), wdh = [1, 2, 3, 4, 5, 6, 0].map(i => `<span>${t.days[i]}</span>`).join('');
  const mo = `${y}-${String(m).padStart(2, '0')}`, first = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7, dim = new Date(Date.UTC(y, m, 0)).getUTCDate();
  let n = 0, cells = '';
  for (let k = 0; k < first; k++) cells += '<i class="e"></i>';
  for (let k = 1; k <= dim; k++) { const ds = `${mo}-${String(k).padStart(2, '0')}`, v = vd.has(ds), pr = inPer(ds); if (v) n++; cells += `<i class="${v ? 'v' : ds > td ? 'f' : ''}${pr ? ' p' + (pr.s === ds ? ' ps' : '') + (pr.e === ds ? ' pe' : '') : ''} ${ds === td ? 't' : ''}" title="${dmy(ds)}${v ? ' · ' + t.cc.vWas : ''}${pr ? ' · ' + L('абонемент', 'članarina', 'membership') + ' ' + dmy(pr.s) + ' – ' + dmy(pr.e) : ''}">${k}</i>`; }
  return { n, html: `<div class="vm"><div class="vmh"><b>${mName(y, m)}</b><span class="${n ? 'on' : ''}">${n}</span></div><div class="vmw">${wdh}</div><div class="vmd">${cells}</div></div>` };
}
function yearDialog(c) {
  const dlg = modal(`<div class="mh"><div><h2>${L('Посещения за год', 'Dolasci u godini', 'Visits by year')}</h2><small>${esc(c.name)} · № ${c.id}</small></div><button class="x" data-close>${ic('x')}</button></div><div class="mb" id="yb"></div>`, { cls: 'yrm' });
  const box = $('#yb', dlg);
  let seq = 0;
  const load = async (y) => {
    const my = ++seq;
    let r; try { r = await api(`/api/admin/clients/${c.id}/year?y=${y}`); } catch (e) { toast(errMsg(e), 'bad'); return; }
    if (my !== seq || !dlg.isConnected) return;
    const vd = new Set(r.days), inPer = (ds) => r.periods.find(p => ds >= p.s && ds <= p.e) || null;
    const ms = Array.from({ length: 12 }, (_, i) => monthCard(r.y, i + 1, vd, inPer));
    const best = Math.max(...ms.map(x => x.n)), bi = ms.findIndex(x => x.n === best);
    const ys = Array.from({ length: r.max - r.min + 1 }, (_, i) => r.min + i);
    box.innerHTML = `<div class="yrh"><div class="yrn"><button type="button" class="b w sm" data-y="${r.y - 1}" ${r.y <= r.min ? 'disabled' : ''} aria-label="prev">‹</button><select class="inp" id="yrs">${ys.map(n => `<option ${n === r.y ? 'selected' : ''}>${n}</option>`).join('')}</select><button type="button" class="b w sm" data-y="${r.y + 1}" ${r.y >= r.max ? 'disabled' : ''} aria-label="next">›</button></div>
      <span><small>${L('Посещений за год', 'Dolazaka u godini', 'Visits in the year')}</small><b>${r.days.length}</b></span><span><small>${L('Самый активный месяц', 'Najaktivniji mesec', 'Busiest month')}</small><b>${best ? `${esc(mName(r.y, bi + 1))} · ${best}` : '—'}</b></span>
      <span class="vlg"><i class="v"></i>${t.cc.vWas}<i class="p"></i>${L('Абонемент', 'Članarina', 'Membership')}<i class="t"></i>${t.cc.vToday}</span></div><div class="vcal yr">${ms.map(x => x.html).join('')}</div>`;
    $$('[data-y]', box).forEach(b => b.onclick = () => load(+b.dataset.y));
    $('#yrs', box).onchange = (e) => load(+e.target.value);
  };
  load(+localToday().slice(0, 4));
}
function debtLog(c, kind0) {
  const dlg = modal(`<div class="mh"><div><h2>${L('История долгов', 'Istorija dugova', 'Debt history')}</h2><small>${esc(c.name)} · № ${c.id}</small></div><button class="x" data-close>${ic('x')}</button></div><div class="mb" id="dg"></div>`, { cls: 'dlgm' });
  const box = $('#dg', dlg), KN = { fee: L('Абонемент', 'Članarina', 'Membership'), bar: L('Мини-бар', 'Mini-bar', 'Mini-bar') };
  api(`/api/admin/clients/${c.id}/debt-log`).then(r => {
    let kind = kind0 || '', month = '', day = '';
    const evs = () => r.events.filter(e => !kind || e.kind === kind);
    const cls = (e) => e.type === 'take' ? 'tk' : e.left > 0 ? 'pt' : 'ok';
    const draw = () => {
      const E = evs(); if (!month) month = (E[0]?.at || localToday()).slice(0, 7);
      const [y, m] = month.split('-').map(Number), first = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7, dim = new Date(Date.UTC(y, m, 0)).getUTCDate();
      const by = {}; for (const e of E) (by[e.at.slice(0, 10)] ||= new Set()).add(cls(e));
      const cells = '<i class="e"></i>'.repeat(first) + Array.from({ length: dim }, (_, i) => { const ds = `${month}-${String(i + 1).padStart(2, '0')}`, x = by[ds]; return `<button type="button" class="${x ? 'has' : ''} ${ds === day ? 'on' : ''} ${ds === localToday() ? 't' : ''}" ${x ? `data-d="${ds}"` : 'disabled'}>${i + 1}<span>${x ? [...x].map(k => `<u class="${k}"></u>`).join('') : ''}</span></button>`; }).join('');
      const list = E.filter(e => day ? e.at.slice(0, 10) === day : e.at.slice(0, 7) === month);
      const mv = (k) => { const x = new Date(Date.UTC(y, m - 1 + k, 1)); month = x.toISOString().slice(0, 7); day = ''; draw(); };
      box.innerHTML = `<div class="segl">${[['', L('Всё', 'Sve', 'All')], ['fee', KN.fee], ['bar', KN.bar]].map(([k, n]) => `<button type="button" data-k="${k}" class="${k === kind ? 'on' : ''}">${n}</button>`).join('')}</div>
        <div class="dgn"><button type="button" class="b w sm" data-mv="-1" aria-label="prev">‹</button><b>${esc(mName(y, m))} ${y}</b><button type="button" class="b w sm" data-mv="1" aria-label="next">›</button></div>
        <div class="dgw">${[1, 2, 3, 4, 5, 6, 0].map(i => `<span>${t.days[i]}</span>`).join('')}</div><div class="dgd">${cells}</div>
        <div class="dgl"><span><u class="tk"></u>${L('взял в долг', 'uzeo na dug', 'taken on credit')}</span><span><u class="pt"></u>${L('оплатил частично', 'platio delimično', 'paid partly')}</span><span><u class="ok"></u>${L('долг погашен', 'dug izmiren', 'fully paid')}</span></div>
        <div class="dge">${list.map(e => `<div class="dgr ${cls(e)}"><u class="${cls(e)}"></u><span><b>${e.type === 'take' ? L('Взял в долг', 'Uzeo na dug', 'Taken on credit') : e.left > 0 ? L('Частичная оплата', 'Delimična uplata', 'Partial payment') : L('Долг погашен', 'Dug izmiren', 'Debt fully paid')} · ${KN[e.kind]}</b><small>${dmy(e.at.slice(0, 10))} ${hm(e.at)}${e.type === 'take' ? (e.kind === 'fee' ? ` · ${esc(e.plan[lang] || e.plan.sr || '')} · ${L('уплачено сразу', 'odmah plaćeno', 'paid at once')} ${din(e.first)} ${L('из', 'od', 'of')} ${din(e.due)}` : ` · ${esc(e.items || '')}`) : ` · ${e.method === 'card' ? L('карта', 'kartica', 'card') : L('наличные', 'gotovina', 'cash')}${e.by ? ' · ' + esc(e.by) : ''}`}</small></span><span class="mono"><b>${e.type === 'take' ? '+' : '−'}${din(e.amount)}</b><small>${L('долг', 'dug', 'debt')}: ${din(e.left)}</small></span></div>`).join('') || `<div class="empty">${E.length ? L('В этом месяце записей нет', 'Nema zapisa u ovom mesecu', 'Nothing in this month') : L('Долгов не было', 'Nije bilo dugova', 'There were no debts')}</div>`}</div>`;
      $$('[data-k]', box).forEach(b => b.onclick = () => { kind = b.dataset.k; month = ''; day = ''; draw(); });
      $$('[data-mv]', box).forEach(b => b.onclick = () => mv(+b.dataset.mv));
      $$('[data-d]', box).forEach(b => b.onclick = () => { day = day === b.dataset.d ? '' : b.dataset.d; draw(); });
    };
    draw();
  }).catch(e => { box.innerHTML = `<div class="empty">${esc(errMsg(e))}</div>`; });
}
async function pageClient(id, main = $('#main')) {
  const d = await api(`/api/admin/clients/${id}`);
  if (location.hash.split('?')[0] !== `#/client/${id}`) return;
  const c = d.client;
  const td = localToday();
  const sf = c.status === 'staff';
  const mcls = sf ? 'stf' : c.freeze?.active ? 'fz' : c.status === 'expired' || c.status === 'none' ? 'exp' : c.status === 'expiring' ? 'wn' : '';
  const canFrz = S.me.is_owner && c.end_date && (c.status === 'active' || c.status === 'expiring');
  const total = c.period_days || c.plan?.days || 30;
  const pct = Math.max(0, Math.min(100, (c.days_left / total) * 100));
  const vd = new Set(d.visit_days);
  const months = [3, 2, 1, 0].map(k => { const x = new Date(Date.UTC(+td.slice(0, 4), +td.slice(5, 7) - 1 - k, 1)); return [x.getUTCFullYear(), x.getUTCMonth() + 1]; });
  let vTotal = 0;
  const pers = [...(d.payments || []).filter(p => p.start_date && p.end_date && p.kind === 'membership').map(p => ({ s: p.start_date, e: p.end_date }))];
  if (c.start_date && c.end_date && !pers.some(p => p.s === c.start_date && p.e === c.end_date)) pers.push({ s: c.start_date, e: c.end_date });
  const inPer = (ds) => pers.find(p => ds >= p.s && ds <= p.e) || null;
  const cal = months.map(([y, m]) => { const x = monthCard(y, m, vd, inPer); vTotal += x.n; return x.html; }).join('');
  const lastV = d.visit_days.length ? d.visit_days.slice().sort().pop() : null;
  const from0 = `${months[0][0]}-${String(months[0][1]).padStart(2, '0')}-01`, since = c.created_at ? c.created_at.slice(0, 10) : from0;
  const weeks = Math.max(1, (new Date(td + 'T12:00:00Z') - new Date((since > from0 ? since : from0) + 'T12:00:00Z')) / 6048e5);
  const vSum = `<div class="vsum"><span><small>${t.cc.vTot}</small><b>${vTotal}</b></span><span><small>${t.cc.vWeek}</small><b>${(vTotal / weeks).toFixed(1).replace('.', lang === 'en' ? '.' : ',')}</b></span><span><small>${t.cc.vLast}</small><b>${lastV ? dmy(lastV) : '—'}</b></span><span class="vlg"><i class="v"></i>${t.cc.vWas}<i class="p"></i>${L('Абонемент', 'Članarina', 'Membership')}<i class="t"></i>${t.cc.vToday}</span></div>`;
  main.innerHTML = `<div class="ph1"><h1><small><a href="#/clients">${t.cc.crumb}</a> › ${esc(c.name)}</small>${esc(c.name)}</h1>
    <div class="acts">${can('clients') ? `<a class="b w" href="#/client/${c.id}/edit">${ic('edit')}${t.cc.edit}</a><button class="b w" id="acc">${ic('qr')}${t.cc.access}</button>` : ''}
      ${can('checkin') ? `<button class="b ${c.in_gym ? 'w' : 'k'}" id="tg">${ic(c.in_gym ? 'logout' : 'login')}${c.in_gym ? t.cc.checkout : t.cc.checkin}</button>` : ''}
      ${can('payments') ? `<button class="b o" id="rn">${ic('cash')}${t.cc.renew}</button>` : ''}</div></div>
    <div class="g21">
      <div class="lcol"><div class="cardw"><div class="prof"><div class="ph" style="${c.has_photo ? `background-image:url(/api/admin/clients/${c.id}/photo?v=${S.photoVer});color:transparent` : ''}">${esc(initials(c.name))}</div>
        <h2>${esc(c.name)}</h2>${statusPill(c)}${c.in_gym ? `<span class="pill ok">● ${t.cc.inGym(hm(c.in_gym.since))}</span>` : ''}</div>
        <dl class="kv"><dt>${t.cc.no}</dt><dd><b class="cno">№ ${c.id}</b></dd><dt>${t.cc.phone}</dt><dd><a href="tel:${esc(c.phone)}">${esc(c.phone)}</a></dd>
          <dt>${t.cc.bday}</dt><dd>${c.birthday ? dmy(c.birthday) : '—'}</dd>
          ${c.address ? `<dt>${t.cc.addr}</dt><dd>${esc(c.address)}</dd>` : ''}
          <dt>${t.cc.since}</dt><dd>${dmy(c.created_at.slice(0, 10))}</dd>
          ${c.card_no ? `<dt>${t.cc.card}</dt><dd>#${esc(c.card_no)}</dd>` : ''}
          ${c.gender ? `<dt>${L('Пол', 'Pol', 'Gender')}</dt><dd>${c.gender === 'f' ? L('Женский', 'Ženski', 'Female') : L('Мужской', 'Muški', 'Male')}</dd>` : ''}
          ${c.custom_price ? `<dt>${L('Цена в месяц', 'Mesečna cena', 'Monthly price')}</dt><dd><b>${din(c.custom_price)} ${cu()}</b> <span class="muted">· ${L('индивидуальная', 'individualna', 'individual')}</span></dd>` : ''}
          <dt>${t.cc.app}</dt><dd>${d.device ? `<span class="pill ok">${t.cc.appOn}</span>` : `<span class="pill" style="background:var(--pill0)">${t.cc.appOff}</span>`}</dd>
          ${c.note ? `<dt>${t.cc.note}</dt><dd style="font-weight:500">${esc(c.note)}</dd>` : ''}</dl></div>
        ${debtCard('fee', d.debt.fee)}${debtCard('bar', d.debt)}</div>
      <div style="display:flex;flex-direction:column;gap:16px;min-width:0">
        <div class="mem ${mcls}"><div class="type">${esc(sf ? L('Тариф «Сотрудник»', 'Tarifa „Zaposleni“', 'Staff rate') + (c.staff_role ? ' · ' + roleName(c.staff_role, lang) : '') : c.plan ? planNameById(c.plan_id) : t.cc.noMem)}</div>
          <div class="until">${sf ? L('Вход без абонемента. Приход и уход записываются как рабочее время.', 'Ulaz bez članarine. Dolazak i odlazak se beleže kao radno vreme.', 'Entry without membership. Check-in and check-out are recorded as working time.') : `${c.end_date ? `${t.cc.until} ${dmy(c.end_date)}` : ''}${c.status === 'expired' ? ' · ' + t.cc.expiredAgo(c.expired_days) : ''}`}</div>
          ${c.status === 'active' || c.status === 'expiring' ? `<div class="big">${c.days_left}<small>${t.cc.left}</small></div><div class="bar"><i style="width:${pct}%"></i></div>` : ''}
          <div class="acts" style="margin-top:16px">${can('payments') ? `<button class="b k sm" id="rn2">${ic('cash')}${t.cc.renew}</button>` : ''}${can('term') && c.end_date ? `<button class="b w sm" id="tm">${ic('cal')}${t.cc.term}</button>` : ''}${canFrz && !c.freeze ? `<button class="b w sm" id="fzb">${ic('snow')}${t.cc.frz}</button>` : ''}${can('admins') ? `<button class="b w sm" id="stf">${ic('user')}${sf ? L('Сотрудник: изменить', 'Zaposleni: izmeni', 'Staff: change') : L('Тариф «Сотрудник»', 'Tarifa „Zaposleni“', 'Staff rate')}</button>` : ''}${sf && can('stats') ? `<a class="b w sm" href="#/staff">${ic('clock')}${L('Рабочее время', 'Radno vreme', 'Working time')}</a>` : ''}</div>
          ${c.freeze ? `<div class="fzr">${ic('snow')}<span><b>${(c.freeze.active ? t.cc.frzOn : t.cc.frzPlan)(dmy(c.freeze.from), dmy(c.freeze.to))}</b><small>${c.freeze.days} ${L('дн.', 'd.', 'd')} · ${esc([c.freeze.reason, c.freeze.by_client ? t.cc.frzApp : ''].filter(Boolean).join(' · '))}</small></span>${S.me.is_owner ? `<button class="b w sm" id="ufz">${t.cc.unfrz}</button>` : ''}</div>` : ''}</div>
        <div class="kp" style="margin:0"><div class="kpi"><div class="k">${t.cc.month}</div><div class="v">${d.stats.month}</div></div><div class="kpi"><div class="k">${t.cc.total}</div><div class="v">${d.stats.visits}</div></div><div class="kpi"><div class="k">${t.cc.avg}</div><div class="v">${dur(d.stats.avg_minutes)}</div></div></div>
        <div class="cardw"><div class="ch"><h3>${t.cc.visits}</h3><button type="button" class="b w sm" id="yrb">${ic('cal')}${L('Календарь за год', 'Kalendar za godinu', 'Year calendar')}</button></div>${vSum}<div class="vcal">${cal}</div></div>
        ${d.payments ? `<div class="cardw tbl pays" id="pays"></div>` : ''}
      </div></div>`;
  const reload = () => pageClient(id, main);
  const canFix = can('payments_fix') || can('payments_edit');
  const drawPays = () => {
    const box = $('#pays'); if (!box) return;
    const ps = S.psort || (S.psort = { k: 'date', dir: 'desc' });
    const pk = { date: (p) => p.created_at, plan: (p) => p['name_' + lang] || p.name_sr || '', period: (p) => p.start_date || '', sum: (p) => p.amount, who: (p) => p.admin_name || '' };
    const coll = new Intl.Collator('sr-Latn', { sensitivity: 'base', numeric: true });
    const rows = [...d.payments].sort((a, b) => { const x = pk[ps.k](a), y = pk[ps.k](b); return (typeof x === 'string' ? coll.compare(x, y) : x - y) * (ps.dir === 'desc' ? -1 : 1); });
    const gc = 'grid-template-columns:104px minmax(0,1fr) 180px 140px 100px 76px';
    const ph = (k, label) => `<button class="sth ${ps.k === k ? 'on' : ''}" data-ps="${k}">${esc(label)}${SORT_IC[ps.k === k ? ps.dir : '']}</button>`;
    box.innerHTML = `<div class="ch"><h3>${t.cc.pays}</h3></div>` + (d.payments.length ? `<div class="tr th" style="${gc}">${ph('date', t.cc.date)}${ph('plan', t.cc.plan)}${ph('period', t.cc.period)}${ph('sum', t.cc.sum)}${ph('who', t.cc.who)}<span></span></div>` +
      rows.map(p => `<div class="tr" style="${gc}"><span class="mono">${dmy(p.created_at.slice(0, 10))}<small class="muted" style="display:block;font-size:11px">${hm(p.created_at)}</small></span><b>${p.kind === 'part' ? `<small class="muted" style="display:block;font-size:11px;font-weight:600">${L('погашение долга', 'naplata duga', 'debt payment')}</small>` : ''}${esc(p['name_' + lang] || p.name_sr || '—')}</b><span class="mono muted">${p.start_date ? `${dmy(p.start_date)} → ${dmy(p.end_date)}` : '—'}</span><span class="mono"><b>${din(p.amount)}</b> ${cu()}<small class="muted" style="display:block;font-size:11px">${p.method === 'card' ? L('карта', 'kartica', 'card') : L('наличные', 'gotovina', 'cash')}</small>${p.due > p.amount ? `<small class="owt ${p.due - p.amount - p.parts > 0 ? '' : 'ok'}">${L('цена', 'cena', 'price')} ${din(p.due)} · ${p.due - p.amount - p.parts > 0 ? `${L('долг', 'dug', 'debt')} ${din(p.due - p.amount - p.parts)}` : L('погашено', 'izmireno', 'settled')}</small>` : ''}</span><span class="muted">${esc(p.admin_name || '')}</span>
        <span class="pact">${canFix ? `<button class="b w sm" style="width:32px;padding:0" data-pe="${p.id}" title="${esc(can('payments_dates') ? L('Исправить сумму и даты', 'Ispravi iznos i datume', 'Correct amount and dates') : L('Исправить сумму', 'Ispravi iznos', 'Correct the amount'))}">${ic('edit', 'ic tiny')}</button>` : ''}${can('payments_edit') ? `<button class="b w sm" style="width:32px;padding:0" data-del="${p.id}" title="${t.cc.del}">${ic('trash', 'ic tiny')}</button>` : ''}</span></div>`).join('') : `<div class="empty">${t.cc.noPays}</div>`);
    $$('[data-ps]', box).forEach(b => b.onclick = () => { const k = b.dataset.ps, d0 = k === 'date' || k === 'sum' ? 'desc' : 'asc'; S.psort = ps.k !== k ? { k, dir: d0 } : { k, dir: ps.dir === 'asc' ? 'desc' : 'asc' }; drawPays(); });
    $$('[data-pe]', box).forEach(b => b.onclick = () => {
      const p = d.payments.find(x => x.id === +b.dataset.pe); if (!p) return;
      let mt = p.method === 'card' ? 'card' : 'cash';
      const dOk = can('payments_dates') && p.start_date && p.end_date;
      const rng = { s: p.start_date, e: p.end_date };
      const dlg = modal(`<div class="mh"><div><h2>${L('Исправить оплату', 'Ispravi uplatu', 'Correct payment')}</h2><small>${esc(c.name)} · ${dmy(p.created_at.slice(0, 10))} ${hm(p.created_at)} · ${esc(p['name_' + lang] || p.name_sr || '')}</small></div><button class="x" data-close>${ic('x')}</button></div>
        <div class="mb"><div class="pear"><label class="fld">${L('Сумма', 'Iznos', 'Amount')}, ${cu()}<input class="inp" id="pe_a" type="number" min="0" step="50" inputmode="numeric" value="${p.amount}"></label>${p.kind === 'membership' ? `<label class="fld">${L('Полная цена', 'Puna cena', 'Full price')}, ${cu()}<input class="inp" id="pe_d" type="number" min="0" step="50" inputmode="numeric" value="${p.due ?? ''}" placeholder="${S.info.plans.find(x => x.id === p.plan_id)?.price ?? ''}"></label><div class="peo" id="pe_o"></div>` : ''}
          <div class="segl" id="pe_m"><button type="button" data-m="cash" class="${mt === 'cash' ? 'on' : ''}">${L('Наличные', 'Gotovina', 'Cash')}</button><button type="button" data-m="card" class="${mt === 'card' ? 'on' : ''}">${L('Карта', 'Kartica', 'Card')}</button></div></div>
          ${dOk ? `<div class="ped"><div class="pedh"><b>${L('Срок абонемента', 'Period članarine', 'Membership period')}</b><span class="pedn" id="pe_n"></span><button type="button" class="b w sm" id="pe_td">${L('Сегодня', 'Danas', 'Today')}</button></div>
            <div class="grid-f"><label class="fld">${L('От', 'Od', 'From')}<input class="inp" id="pe_s" type="date" value="${p.start_date}"></label><label class="fld">${L('До', 'Do', 'To')}<input class="inp" id="pe_e" type="date" value="${p.end_date}"></label></div>
            <div class="rcal" id="pe_cal"></div>
            <small class="muted pehint">${L('Нажмите в календаре дату начала, затем дату окончания — или впишите даты вручную.', 'Kliknite u kalendaru datum početka, pa datum završetka — ili upišite datume ručno.', 'Click the start date in the calendar, then the end date — or type the dates.')}</small></div>` : p.start_date ? `<p class="muted" style="font-size:12.5px;margin-top:12px">${L('Срок', 'Period', 'Period')}: <b>${dmy(p.start_date)} → ${dmy(p.end_date)}</b>${can('payments_dates') ? '' : ' · ' + L('менять даты может главный администратор или тот, кому он дал доступ', 'datume može menjati glavni administrator ili onaj kome on da pristup', 'dates can be changed by the main administrator or someone they grant access')}</p>` : ''}
          <p class="muted pewas">${L('Было', 'Bilo je', 'Was')}: <b>${din(p.amount)} ${cu()}</b>${p.start_date ? ` · ${dmy(p.start_date)} → ${dmy(p.end_date)}` : ''} · ${L('Изменение записывается в журнал.', 'Izmena se upisuje u dnevnik.', 'The change is logged.')}</p>
          <div class="acts"><button class="b w big" data-close style="margin-left:auto">${t.reg.cancel}</button><button class="b o big" id="pe_ok">${ic('check')}${L('Сохранить', 'Sačuvaj', 'Save')}</button></div></div>`, { cls: dOk ? 'pedm' : 'sm' });
      $$('#pe_m button', dlg).forEach(x => x.onclick = () => { mt = x.dataset.m; $$('#pe_m button', dlg).forEach(y => y.classList.toggle('on', y === x)); });
      if (dOk) {
        let view = rng.s.slice(0, 7), pick = 0;
        const days = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5) + 1;
        const MN = (y, m) => new Date(Date.UTC(y, m, 1)).toLocaleDateString(lang === 'sr' ? 'sr-Latn' : lang === 'ru' ? 'ru-RU' : 'en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
        const WD = lang === 'ru' ? ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'] : lang === 'sr' ? ['Po', 'Ut', 'Sr', 'Če', 'Pe', 'Su', 'Ne'] : ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
        const month = (ym) => {
          const [y, m] = ym.split('-').map(Number), first = new Date(Date.UTC(y, m - 1, 1)), off = (first.getUTCDay() + 6) % 7, n = new Date(Date.UTC(y, m, 0)).getUTCDate();
          let h = `<div class="rcm"><div class="rct">${esc(MN(y, m - 1))}</div><div class="rcg">${WD.map(w => `<span class="rcw">${w}</span>`).join('')}${'<span></span>'.repeat(off)}`;
          for (let i = 1; i <= n; i++) {
            const ds = `${ym}-${String(i).padStart(2, '0')}`, ok = rng.s && rng.e && ds >= rng.s && ds <= rng.e;
            h += `<button type="button" class="rcd${ok ? ' in' : ''}${ds === rng.s ? ' s' : ''}${ds === rng.e ? ' e' : ''}${ds === localToday() ? ' td' : ''}" data-d="${ds}">${i}</button>`;
          }
          return h + '</div></div>';
        };
        const nextM = (ym, k) => { const [y, m] = ym.split('-').map(Number), x = new Date(Date.UTC(y, m - 1 + k, 1)); return x.toISOString().slice(0, 7); };
        const draw = () => {
          const ok = rng.s && rng.e && rng.e >= rng.s;
          $('#pe_n', dlg).innerHTML = ok ? `${days(rng.s, rng.e)} ${L('дн.', 'dana', 'days')} · ${dmy(rng.s)} → ${dmy(rng.e)}` : `<span style="color:var(--red)">${L('Выберите дату окончания', 'Izaberite datum završetka', 'Pick the end date')}</span>`;
          $('#pe_cal', dlg).innerHTML = `<button type="button" class="rcn" data-nv="-1">‹</button>${month(view)}${month(nextM(view, 1))}<button type="button" class="rcn" data-nv="1">›</button>`;
          $$('[data-nv]', dlg).forEach(b => b.onclick = () => { view = nextM(view, +b.dataset.nv); draw(); });
          $$('.rcd', dlg).forEach(b => b.onclick = () => {
            const ds = b.dataset.d;
            if (pick === 0) { rng.s = ds; rng.e = null; pick = 1; }
            else { if (ds < rng.s) { rng.e = rng.s; rng.s = ds; } else rng.e = ds; pick = 0; }
            $('#pe_s', dlg).value = rng.s || ''; $('#pe_e', dlg).value = rng.e || ''; draw();
          });
        };
        const fromInp = () => { const a = $('#pe_s', dlg).value, b = $('#pe_e', dlg).value; if (a) rng.s = a; if (b) rng.e = b; pick = 0; if (a && !(view <= a.slice(0, 7) && a.slice(0, 7) <= nextM(view, 1))) view = a.slice(0, 7); draw(); };
        $('#pe_s', dlg).addEventListener('input', fromInp); $('#pe_e', dlg).addEventListener('input', fromInp);
        $('#pe_td', dlg).onclick = () => { const td = localToday(), tm = td.slice(0, 7); view = tm === nextM(view, 1) || tm === view ? view : tm; draw(); $('.rcd.td', dlg)?.animate([{ transform: 'scale(1.35)' }, { transform: 'scale(1)' }], { duration: 450 }); };
        draw();
      }
      setTimeout(() => { const a = $('#pe_a', dlg); a.focus(); a.select(); }, 30);
      if ($('#pe_d', dlg)) {
        const pd = $('#pe_d', dlg), pa = $('#pe_a', dlg), full = S.info.plans.find(x => x.id === p.plan_id)?.price || 0;
        const drawO = () => {
          const paid = (+pa.value || 0) + (p.parts || 0), left = (+pd.value || 0) - paid, box = $('#pe_o', dlg);
          box.innerHTML = pd.value !== '' ? `${L('Останется долг', 'Ostaje dug', 'Debt left')}: <b class="${left > 0 ? 'rd' : ''}">${din(Math.max(0, left))} ${cu()}</b>` : full > paid ? `<button type="button" class="b w sm">${ic('cash', 'ic tiny')}${L('Записать остаток в долг', 'Upiši ostatak kao dug', 'Record the rest as debt')}: ${din(full - paid)} ${cu()}</button>` : '';
          const b = $('button', box); if (b) b.onclick = () => { pd.value = full; drawO(); };
        };
        pd.addEventListener('input', drawO); pa.addEventListener('input', drawO); drawO();
      }
      $('#pe_ok', dlg).onclick = async () => {
        const body = { amount: +$('#pe_a', dlg).value, method: mt };
        const pd = $('#pe_d', dlg); if (pd && pd.value !== '') body.due = +pd.value; else if (pd && p.due != null) body.due = body.amount;
        if (dOk) { if (!rng.s || !rng.e || rng.e < rng.s) { toast(t.err.bad_dates, 'bad'); return; } body.start_date = rng.s; body.end_date = rng.e; }
        try { await api(`/api/admin/payments/${p.id}`, { method: 'PUT', body }); dlg.close(); toast(L('Оплата исправлена', 'Uplata je ispravljena', 'Payment corrected'), 'ok'); reload(); } catch (e) { toast(errMsg(e), 'bad'); }
      };
    });
    $$('[data-del]', box).forEach(b => b.onclick = async () => { if (!confirm(t.cc.delQ)) return; await api(`/api/admin/payments/${b.dataset.del}`, { method: 'DELETE' }).catch(e => toast(errMsg(e), 'bad')); reload(); });
  };
  drawPays();
  $$('[data-dpk]', main).forEach(b => b.onclick = () => debtPay(c.id, c.name, reload, b.dataset.dpk));
  $$('[data-dhk]', main).forEach(b => b.onclick = () => debtLog(c, b.dataset.dhk));
  $('#yrb').onclick = () => yearDialog(c);
  let ltm;
  onLive = (x) => { if (x.client_id !== c.id) return; clearTimeout(ltm); ltm = setTimeout(async () => { if (location.hash !== `#/client/${id}` || !main.isConnected) return; const y = main.scrollTop; await reload(); main.scrollTop = y; }, 300); };
  $('#acc') && ($('#acc').onclick = () => openAccess(c));
  $('#tg') && ($('#tg').onclick = async () => { const r = await api('/api/admin/visits/toggle', { method: 'POST', body: { client_id: c.id } }).catch(e => (toast(errMsg(e), 'bad'), null)); if (r?.result === 'denied') toast(`${t.vis.denied}: ${t.vis.reasonExpired}`, 'bad'); reload(); });
  [$('#rn'), $('#rn2')].forEach(b => b && (b.onclick = () => openRenew(c, reload)));
  $('#tm') && ($('#tm').onclick = () => openTerm(c, reload));
  $('#stf') && ($('#stf').onclick = () => openStaff(c, reload));
  $('#fzb') && ($('#fzb').onclick = () => openFreeze(c, reload));
  $('#ufz') && ($('#ufz').onclick = async () => { if (!confirm(t.cc.unfrzQ)) return; try { await api(`/api/admin/clients/${c.id}/unfreeze`, { method: 'POST' }); toast(t.cc.unfrzDone); reload(); } catch (e) { toast(errMsg(e), 'bad'); } });
}

function oweBox(inp, full) {
  const el = document.createElement('div'); el.className = 'owe'; el.hidden = true;
  let onDebt = true;
  const draw = () => {
    const f = full() || 0, a = inp.value === '' ? f : Math.max(0, +inp.value || 0), rest = f - a;
    el.hidden = !(rest > 0);
    if (el.hidden) return;
    el.innerHTML = `<div class="owt1"><span>${L('Цена', 'Cena', 'Price')} <b>${din(f)}</b></span><span>${L('Платит', 'Plaća', 'Pays')} <b>${din(a)}</b></span><span class="${onDebt ? 'rd' : ''}">${onDebt ? L('Остаток в долг', 'Ostatak na dug', 'Left as debt') : L('Скидка', 'Popust', 'Discount')} <b>${din(rest)} ${cu()}</b></span></div><div class="segl"><button type="button" data-ow="1" class="${onDebt ? 'on' : ''}">${L('Записать в долг', 'Upiši kao dug', 'Record as debt')}</button><button type="button" data-ow="" class="${onDebt ? '' : 'on'}">${L('Скидка, без долга', 'Popust, bez duga', 'Discount, no debt')}</button></div>`;
    $$('[data-ow]', el).forEach(b => b.onclick = (e) => { e.preventDefault(); onDebt = !!b.dataset.ow; draw(); });
  };
  inp.addEventListener('input', draw);
  return { el, draw, get on() { return !el.hidden && onDebt; } };
}
const cPrice = (c, p) => c?.custom_price && p && p.days <= 31 ? c.custom_price : p?.price;
function openRenew(c, done) {
  const plans = S.info.plans.filter(p => p.kind === 'membership');
  let plan = plans.find(p => p.id === c.plan_id) || plans[0], method = 'cash';
  const td = localToday();
  const start = c.end_date && c.end_date >= td ? c.end_date : td;
  const m = modal(`<div class="mh"><div><h2>${t.cc.renewT}</h2><small>${esc(c.name)} · ${t.cc.renewS(dmy(start))}</small></div><button class="x" data-close>${ic('x')}</button></div>
    <div class="mb"><div class="plans">${plans.map(p => `<button class="plan" data-p="${p.id}"><span><b>${esc(p.name[lang])}</b><small>${termLbl(p.days)} · ${dmy(start)} → ${dmy(planEndLocal(start, p.days))}</small></span><span class="pr">${cPrice(c, p) !== p.price ? `<s class="muted" style="font-size:.75em;margin-right:6px">${din(p.price)}</s>` : ''}${din(cPrice(c, p))} ${cu()}</span></button>`).join('')}</div>
      ${c.custom_price ? `<div class="amh cpn">${ic('star', 'ic tiny')}${L(`Индивидуальная цена клиента: ${din(c.custom_price)} ${cu()} в месяц`, `Individualna cena člana: ${din(c.custom_price)} ${cu()} mesečno`, `Member’s individual price: ${din(c.custom_price)} ${cu()} a month`)}</div>` : ''}
      <div style="display:flex;gap:10px;align-items:end"><label class="fld" style="flex:1">${t.reg.amount}<span class="amh">${ic('edit', 'ic tiny')}${L('Сумму можно изменить — впишите вручную нужную', 'Iznos možete promeniti — upišite ručno željeni', 'You can change the amount — type the one you need')}</span><input class="inp" id="ra" type="number" min="0"></label><button type="button" class="b w" id="r0" style="height:46px">${L('Всё в долг', 'Sve na dug', 'All as debt')}</button></div>
      <button class="b o big" id="rok">${ic('check')}${t.cc.pay}</button></div>`);
  const draw = () => { $$('.plan', m).forEach(b => b.classList.toggle('on', +b.dataset.p === plan.id)); $('#ra', m).value = cPrice(c, plan); ow.draw(); };
  const ow = oweBox($('#ra', m), () => cPrice(c, plan)); $('#rok', m).before(ow.el);
  $$('.plan', m).forEach(b => b.onclick = () => { plan = plans.find(p => p.id === +b.dataset.p); draw(); });
  draw();
  $('#r0', m).onclick = () => { $('#ra', m).value = 0; ow.draw(); };
  $('#rok', m).onclick = async () => {
    try { const r = await api(`/api/admin/clients/${c.id}/renew`, { method: 'POST', body: { plan_id: plan.id, method, amount: $('#ra', m).value, on_debt: ow.on } }); toast(`${esc(c.name)} · ${dmy(r.start)} → ${dmy(r.end)} · ${din(r.amount)} ${cu()}${r.debt ? ` · ${L('долг', 'dug', 'debt')} ${din(r.debt)}` : ''}`); m.close(); done(); }
    catch (e) { toast(errMsg(e), 'bad'); }
  };
}
function openArrive(opt = {}) {
  const pk = opt.key || null;
  const m = modal(`<div class="mh"><div><h2>${L('Отметить клиента', 'Evidentiraj člana', 'Check in member')}</h2><small>${L('Клиент без телефона: найдите по номеру, имени или телефону', 'Član bez telefona: pronađite po broju, imenu ili telefonu', 'Member without a phone: find by number, name or phone')}</small>${pk ? `<div class="arkey ${keySide(pk) === 'F' ? 'f' : ''}">${ic('key', 'ic tiny')}${L('Ключ', 'Ključ', 'Key')} ${keyChip(pk)}<span>${keySide(pk) === 'F' ? t.lk.women : t.lk.men}</span></div>` : ''}</div><button class="x" data-close>${ic('x')}</button></div>
    <div class="mb arv"><div class="arq">${ic('search')}<input class="inp" id="a_q" autocomplete="off" placeholder="${esc(L('№, имя, фамилия или телефон', 'Broj, ime, prezime ili telefon', 'Number, name, surname or phone'))}"></div>
      <div class="arl" id="a_res"></div><div id="a_card"></div></div>`, { cls: 'arm' });
  const Q = $('#a_q', m);
  let cur = null, seq = 0, tm, list = [];
  const pName = (id) => { const p = S.info.plans.find(x => x.id === id); return p ? p.name[lang] : ''; };
  const card = () => {
    const box = $('#a_card', m);
    if (!cur) { box.innerHTML = ''; return; }
    const c = cur, inG = c.in_gym, lp = c.last_payment, ok = ['active', 'expiring', 'staff'].includes(c.status) || c.freeze?.active;
    const mPlans = S.info.plans.filter(p => p.kind === 'membership'), pp = mPlans.find(p => p.id === c.plan_id) || mPlans[0] || { id: 0, price: 0 };
    const vt = (c.visits_today || []).filter(v => v.status === 'in').slice(-3).map(v => `<span class="arv1">${ic('login', 'ic tiny')}${hm(v.checkin_at)}${v.checkout_at ? ` <i>→</i> ${ic('logout', 'ic tiny')}${hm(v.checkout_at)} <small>${dur(Math.round((new Date(v.checkout_at.replace(' ', 'T')) - new Date(v.checkin_at.replace(' ', 'T'))) / 60000))}</small>` : ` <small>· ${L('в зале', 'u teretani', 'in the gym')}</small>`}</span>`).join('');
    box.innerHTML = `<div class="arc ${inG ? 'in' : ''}">
      <div class="arh">${avatar(c)}<span><b>${esc(c.name)}</b><small>№ ${c.id} · ${esc(c.phone || '')}</small></span>${statusPill(c)}</div>
      <div class="ari">
        <div><small>${t.cl.plan}</small><b>${esc(c.plan ? pName(c.plan.id) || c.plan.name : '—')}</b></div>
        <div><small>${L('Действует до', 'Važi do', 'Valid until')}</small><b>${c.end_date ? dmy(c.end_date) : '—'}${c.end_date && c.days_left != null && c.days_left >= 0 ? ` <span class="muted">· ${t.daysLeft(c.days_left)}</span>` : ''}</b></div>
        ${lp ? `<div><small>${L('Последняя оплата', 'Poslednja uplata', 'Last payment')}</small><b>${dmy(lp.created_at.slice(0, 10))} · ${din(lp.amount)} ${cu()}${lp.plan_id && pName(lp.plan_id) ? ` <span class="muted">· ${esc(pName(lp.plan_id))}</span>` : ''}</b></div>` : c.last_payment === null && can('payments') ? `<div><small>${L('Последняя оплата', 'Poslednja uplata', 'Last payment')}</small><b class="muted">—</b></div>` : ''}
        <div><small>${L('Сегодня', 'Danas', 'Today')}</small><b class="arvt">${vt || `<span class="muted">${L('ещё не приходил', 'još nije dolazio', 'not here yet')}</span>`}</b></div>
      </div>
      ${!ok && !inG && can('checkin') ? `<div class="arp">
        <div class="arph">${ic('cash')}<span><b>${L('К оплате', 'Za uplatu', 'To pay')}: <span id="a_sum">${din(cPrice(c, pp))}</span> ${cu()}</b><small>${L('Абонемент не активен — примите оплату или отметьте без оплаты', 'Članarina nije aktivna — naplatite ili evidentirajte bez uplate', 'Membership is not active — take payment or check in unpaid')}</small></span></div>
        ${can('payments') ? `<div class="amh">${ic('edit', 'ic tiny')}${L('Сумму можно изменить — впишите вручную нужную', 'Iznos možete promeniti — upišite ručno željeni', 'You can change the amount — type the one you need')}</div><div class="arpf"><select class="inp" id="a_pl">${mPlans.map(p => `<option value="${p.id}" ${p.id === pp.id ? 'selected' : ''}>${esc(p.name[lang])} · ${termLbl(p.days)}</option>`).join('')}</select><label class="arpa"><input class="inp" id="a_am" type="number" min="0" value="${cPrice(c, pp)}"><span>din</span></label>
          <div class="segl" id="a_mt"><button type="button" data-m="cash" class="on">${L('Наличные', 'Gotovina', 'Cash')}</button><button type="button" data-m="card">${L('Карта', 'Kartica', 'Card')}</button></div></div>` : ''}
        <div class="arb">${can('payments') ? `<button class="b g" id="a_pin">${ic('check')}${L('Оплатить и отметить', 'Naplati i evidentiraj', 'Pay & check in')}</button>` : ''}<button class="b w" id="a_np">${ic('login')}${L('Без оплаты сейчас', 'Bez uplate sada', 'No payment now')}</button></div></div>` : ''}
      ${inG && can('checkin') ? `<div class="ark"><span>${ic('key', 'ic tiny')} ${t.lk.col}:</span>${c.keys?.length ? c.keys.map(keyChip).join('') : `<span class="muted">—</span>`}${pk && !c.keys?.includes(pk) && (c.keys?.length || 0) < 3 ? `<button class="b g sm" id="a_pk">${ic('add', 'ic tiny')}${L('Выдать', 'Daj', 'Give')} ${keyChip(pk)}</button>` : ''}<button class="b w sm" id="a_key">${c.keys?.length ? L('Изменить', 'Izmeni', 'Change') : L('Выдать ключ', 'Daj ključ', 'Give key')}</button></div>` : ''}
      ${inG && c.in_gym.unpaid ? `<div class="arw">${ic('bell', 'ic tiny')}${L('Отмечен без оплаты', 'Evidentiran bez uplate', 'Checked in without payment')}</div>` : ''}
      <div class="arb">
        ${can('checkin') && (ok || inG) ? `<button class="b g" id="a_in" ${inG ? 'disabled' : ''}>${ic('login')}${L('Пришёл', 'Došao', 'Arrived')}</button><button class="b w" id="a_out" ${inG ? '' : 'disabled'}>${ic('logout')}${L('Ушёл', 'Otišao', 'Left')}</button>` : ''}
        ${can('payments') && (ok || inG) ? `<button class="b o" id="a_pay">${ic('cash')}${L('Добавить оплату', 'Dodaj uplatu', 'Add payment')}</button>` : ''}
      </div></div>`;
    const refresh = async () => { const r = await api(`/api/admin/clients/find?id=${c.id}`).catch(() => null); if (r?.clients[0] && m.isConnected) { cur = r.clients[0]; card(); } };
    const checkIn = async (extra = {}) => {
      const r = await api('/api/admin/visits/toggle', { method: 'POST', body: { client_id: c.id, keys: pk ? [pk] : [], ...extra } }).catch(e => (toast(errMsg(e), 'bad'), null));
      if (!r) return;
      if (r.result === 'denied') { toast(`${t.vis.denied}: ${t.vis['reason' + (r.reason === 'none' ? 'None' : r.reason === 'future' ? 'Future' : 'Expired')]}`, 'bad'); return refresh(); }
      toast(`${esc(c.name)} · ${L('пришёл', 'došao', 'arrived')} ${hm(r.visit.checkin_at)}${r.unpaid ? ' · ' + L('без оплаты', 'bez uplate', 'unpaid') : ''}`, 'ok');
      m.close();
      if (r.result === 'in' && !pk) lockerDialog(r.visit.id, [], c.gender, () => {});
      opt.done?.();
    };
    $('#a_in', box) && ($('#a_in', box).onclick = () => checkIn());
    $('#a_np', box) && ($('#a_np', box).onclick = () => checkIn({ unpaid: 1 }));
    let mt = 'cash';
    const aP = () => cPrice(c, mPlans.find(x => x.id === +$('#a_pl', box).value)), ow = $('#a_am', box) ? oweBox($('#a_am', box), aP) : null;
    if (ow) $('.arpf', box).after(ow.el);
    $$('#a_mt button', box).forEach(b => b.onclick = () => { mt = b.dataset.m; $$('#a_mt button', box).forEach(x => x.classList.toggle('on', x === b)); });
    $('#a_pl', box) && ($('#a_pl', box).onchange = () => { const p = mPlans.find(x => x.id === +$('#a_pl', box).value); $('#a_am', box).value = cPrice(c, p); $('#a_sum', box).textContent = din(cPrice(c, p)); ow.draw(); });
    $('#a_am', box) && ($('#a_am', box).oninput = () => { $('#a_sum', box).textContent = din(+$('#a_am', box).value || 0); });
    $('#a_pin', box) && ($('#a_pin', box).onclick = async (e) => {
      e.currentTarget.disabled = true;
      try { const r = await api(`/api/admin/clients/${c.id}/renew`, { method: 'POST', body: { plan_id: +$('#a_pl', box).value, method: mt, amount: $('#a_am', box).value, on_debt: ow.on } }); toast(`${esc(c.name)} · ${din(r.amount)} ${cu()}${r.debt ? ` · ${L('долг', 'dug', 'debt')} ${din(r.debt)}` : ''} · ${dmy(r.start)} → ${dmy(r.end)}`); await checkIn(); }
      catch (err) { toast(errMsg(err), 'bad'); e.currentTarget.disabled = false; }
    });
    $('#a_out', box) && ($('#a_out', box).onclick = async () => {
      const r = await api(`/api/admin/visits/${inG.visit_id}/checkout`, { method: 'POST' }).catch(e => (toast(errMsg(e), 'bad'), null));
      if (r) toast(`${esc(c.name)} · ${L('ушёл', 'otišao', 'left')} ${localNow()}`, 'ok');
      refresh();
    });
    $('#a_key', box) && ($('#a_key', box).onclick = () => lockerDialog(inG.visit_id, c.keys || [], c.gender, refresh));
    $('#a_pk', box) && ($('#a_pk', box).onclick = async () => { try { await api(`/api/admin/visits/${inG.visit_id}/locker`, { method: 'POST', body: { keys: [...(c.keys || []), pk] } }); toast(`${esc(c.name)} · ${L('ключ', 'ključ', 'key')} ${keySide(pk) === 'F' ? t.lk.fL : t.lk.mL}${pk.slice(1)}`, 'ok'); m.close(); opt.done?.(); } catch (e) { toast(keyErr(e), 'bad'); } });
    $('#a_pay', box) && ($('#a_pay', box).onclick = () => openRenew(c, refresh));
  };
  const pick = async (c) => {
    const my = ++seq;
    list = []; $('#a_res', m).innerHTML = '';
    const r = await api(`/api/admin/clients/find?id=${c.id}`).catch(() => null);
    if (my !== seq || !m.isConnected) return;
    cur = r?.clients?.[0] || c; card();
  };
  const search = async () => {
    const q = Q.value.trim();
    if (cur) { cur = null; card(); }
    const box = $('#a_res', m);
    if (!q) { ++seq; list = []; box.innerHTML = ''; return; }
    const my = ++seq;
    const r = await api(`/api/admin/clients?q=${encodeURIComponent(q)}&limit=8`).catch(() => null);
    if (my !== seq || !r || !m.isConnected) return;
    list = r.clients;
    const ex = /^\d+$/.test(q) ? list.find(c => String(c.id) === q) : null;
    if (ex && list.length === 1) return pick(ex);
    box.innerHTML = list.length ? list.map((c, i) => `<button type="button" data-i="${i}">${avatar(c)}<span><b>${hl(c.name, q)}</b><small>№ ${hl(String(c.id), q, true)} · ${hl(c.phone || '', q, true)}${c.card_no ? ` · ${L('стар. карта', 'stara kartica', 'old card')} ${hl(String(c.card_no), q, true)}` : ''}</small></span>${c.in_gym ? `<span class="pill ok">${L('в зале', 'u teretani', 'in gym')}</span>` : statusPill(c)}</button>`).join('') : `<div class="empty">${L('Клиент не найден', 'Član nije pronađen', 'No member found')}</div>`;
    $$('[data-i]', box).forEach(b => b.onclick = () => pick(list[+b.dataset.i]));
  };
  Q.oninput = () => { clearTimeout(tm); tm = setTimeout(search, 180); };
  Q.onkeydown = (e) => { if (e.key === 'Enter' && list.length) pick(list[0]); };
  setTimeout(() => Q.focus(), 30);
  if (opt.id) pick({ id: opt.id });
}
function openGuest() {
  const pr = S.info.plans.find(p => p.kind === 'single')?.price || 300;
  let method = 'cash';
  const m = modal(`<div class="mh"><div><h2>${L('Гость с оплатой', 'Gost sa uplatom', 'Paying guest')}</h2><small>${L('Разовое посещение', 'Jednokratni dolazak', 'Single visit')} · ${din(pr)} ${cu()}</small></div><button class="x" data-close>${ic('x')}</button></div>
    <div class="mb"><label class="fld">${esc(t.vis.guestName)}<input class="inp" id="g_n" autocomplete="off"></label>
      <div class="segl gmth" id="g_m"><button type="button" data-m="cash" class="on">${ic('cash')}${L('Наличные', 'Gotovina', 'Cash')}</button><button type="button" data-m="card">${ic('card')}${L('Карта', 'Kartica', 'Card')}</button></div>
      <button class="b o big" id="g_ok">${ic('check')}${t.vis.guestBtn(din(pr))}</button></div>`, { cls: 'sm' });
  $$('#g_m button', m).forEach(b => b.onclick = () => { method = b.dataset.m; $$('#g_m button', m).forEach(x => x.classList.toggle('on', x === b)); });
  const go = async () => {
    const name = $('#g_n', m).value.trim();
    try { const r = await api('/api/admin/guest', { method: 'POST', body: { name, method } }); toast(`${esc(name || L('Гость', 'Gost', 'Guest'))} · ${din(pr)} ${cu()}`, 'ok'); m.close(); S.lkReload?.(); if (r?.id) lockerDialog(r.id, [], '', () => S.lkReload?.()); }
    catch (e) { toast(errMsg(e), 'bad'); }
  };
  $('#g_ok', m).onclick = go;
  $('#g_n', m).onkeydown = (e) => { if (e.key === 'Enter') go(); };
  setTimeout(() => $('#g_n', m).focus(), 30);
}
const quickBtns = () => `${can('checkin') ? `<button class="b g sm" data-qa="arrive">${ic('login')}<span>${L('Отметить клиента', 'Evidentiraj člana', 'Check in member')}</span></button>` : ''}${can('payments') ? `<button class="b o sm" data-qa="guest">${ic('cash')}<span>${L('Гость с оплатой', 'Gost sa uplatom', 'Paying guest')}</span></button>` : ''}`;
const bindQuick = (root) => $$('[data-qa]', root).forEach(b => b.onclick = () => b.dataset.qa === 'arrive' ? openArrive() : b.dataset.qa === 'pay' ? openPayFind() : openGuest());
function openPayFind() {
  const m = modal(`<div class="mh"><div><h2>${L('Оплата абонемента', 'Uplata članarine', 'Membership payment')}</h2><small>${L('Найдите клиента по номеру, имени или телефону', 'Pronađite člana po broju, imenu ili telefonu', 'Find the member by number, name or phone')}</small></div><button class="x" data-close>${ic('x')}</button></div>
    <div class="mb"><div style="position:relative"><input class="inp" id="pf_q" placeholder="${esc(t.search)}" style="padding-left:44px" autocomplete="off"><span style="position:absolute;left:14px;top:12px;color:#8b8b93">${ic('search')}</span></div><div class="tbl" id="pf_r"></div></div>`);
  const inp = $('#pf_q', m), box = $('#pf_r', m);
  let tm, seq = 0;
  inp.oninput = () => {
    clearTimeout(tm);
    const q = inp.value.trim();
    if (!q) { box.innerHTML = ''; return; }
    tm = setTimeout(async () => {
      const my = ++seq;
      const r = await api(`/api/admin/clients?q=${encodeURIComponent(q)}&limit=6`).catch(() => null);
      if (!r || my !== seq || !m.isConnected) return;
      box.innerHTML = r.clients.map((c, i) => `<div class="tr hv" style="grid-template-columns:minmax(0,1fr) auto auto"><span class="who">${avatar(c)}<span><b>${esc(c.name)}</b><small>№ ${c.id} · ${esc(c.phone || '')}${c.card_no ? ` · ${L('стар. карта', 'stara kartica', 'old card')} ${esc(c.card_no)}` : ''}${c.end_date ? ' · ' + L('до', 'do', 'until') + ' ' + dmy(c.end_date) : ''}</small></span></span>${statusPill(c)}<button class="b o sm" data-pi="${i}">${ic('cash')}${L('Оплатить', 'Naplati', 'Pay')}</button></div>`).join('') || `<div class="empty">${L('Клиент не найден', 'Član nije pronađen', 'No member found')}</div>`;
      $$('[data-pi]', box).forEach(b => b.onclick = () => { const c = r.clients[+b.dataset.pi]; m.close(); openRenew(c, () => { S.homeLive?.(); }); });
    }, 160);
  };
  setTimeout(() => inp.focus(), 30);
}
function openFreeze(c, done) {
  const td = localToday();
  const m = modal(`<div class="mh"><div><h2>${t.cc.frzT}</h2><small>${esc(c.name)} · ${t.cc.until} ${dmy(c.end_date)}</small></div><button class="x" data-close>${ic('x')}</button></div>
    <div class="mb"><div class="muted" style="font-size:13px;line-height:1.45">${t.cc.frzS}</div>
      <div class="fzq">${[7, 14, 30].map((n, i) => `<button class="b w" data-q="${n}">${t.cc.frzQ[i]}</button>`).join('')}</div>
      <div class="grid-f"><label class="fld">${t.cc.frzFrom}<input class="inp" id="ff" type="date" min="${td}" max="${c.end_date}" value="${td}"></label>
        <label class="fld">${t.cc.frzTo}<input class="inp" id="ft" type="date" min="${td}" value="${addDaysLocal(td, 6)}"></label></div>
      <div class="fzsum" id="fs"></div>
      <label class="fld">${t.cc.frzReason}<input class="inp" id="fr" maxlength="60" placeholder="${esc(t.cc.frzReasonPh)}"></label>
      <button class="b k big" id="fok">${ic('snow')}${t.cc.frz}</button></div>`);
  const f = $('#ff', m), to = $('#ft', m);
  const days = () => f.value && to.value && to.value >= f.value ? Math.round((Date.parse(to.value) - Date.parse(f.value)) / 864e5) + 1 : 0;
  const upd = () => {
    to.min = f.value || td; const n = days();
    $$('[data-q]', m).forEach(b => b.classList.toggle('on', +b.dataset.q === n));
    $('#fs', m).innerHTML = n ? t.cc.frzNew(`<b>${dmy(addDaysLocal(c.end_date, n))}</b>`, n) : `<span style="color:#c62828">${t.err.freeze_dates}</span>`;
    $('#fok', m).disabled = !n || n > 90;
  };
  $$('[data-q]', m).forEach(b => b.onclick = () => { to.value = addDaysLocal(f.value || td, +b.dataset.q - 1); upd(); });
  f.oninput = () => { if (to.value < f.value) to.value = f.value; upd(); }; to.oninput = upd; upd();
  $('#fok', m).onclick = async () => {
    $('#fok', m).disabled = true;
    try { await api(`/api/admin/clients/${c.id}/freeze`, { method: 'POST', body: { from: f.value, to: to.value, reason: $('#fr', m).value } }); toast(t.cc.frzDone); m.close(); done(); }
    catch (e) { toast(errMsg(e), 'bad'); $('#fok', m).disabled = false; }
  };
}
function openTerm(c, done) {
  const m = modal(`<div class="mh"><div><h2>${t.cc.termT}</h2><small>${t.cc.termS}</small></div><button class="x" data-close>${ic('x')}</button></div>
    <div class="mb"><div class="grid-f"><label class="fld">${t.cc.termDays}<input class="inp" id="td" type="number" value="7"></label>
      <label class="fld">${t.cc.termEnd}<input class="inp" id="te" type="date" value=""></label></div>
      <div class="muted" style="font-size:13px">${t.cc.until}: <b>${dmy(c.end_date)}</b> → <b id="tn"></b></div>
      <label class="fld">${t.cc.reason}<input class="inp" id="tr" placeholder="${esc(t.cc.reasonPh)}"></label>
      <button class="b k big" id="tok">${ic('check')}${t.cc.apply}</button></div>`);
  const upd = () => { $('#tn', m).textContent = dmy($('#te', m).value || addDaysLocal(c.end_date, +$('#td', m).value || 0)); };
  $('#td', m).oninput = () => { $('#te', m).value = ''; upd(); }; $('#te', m).oninput = upd; upd();
  $('#tok', m).onclick = async () => {
    if (!$('#tr', m).value.trim()) { $('#tr', m).classList.add('err'); $('#tr', m).focus(); return; }
    try { await api(`/api/admin/clients/${c.id}/term`, { method: 'POST', body: { days: +$('#td', m).value || 0, end_date: $('#te', m).value || undefined, reason: $('#tr', m).value } }); m.close(); done(); }
    catch (e) { toast(errMsg(e), 'bad'); }
  };
}

async function openAccess(c) {
  const m = modal(`<div class="acc"><div class="l"><h2>${t.acc.title}</h2><small>${esc(c.name)}</small><div class="qr" id="aq"><span class="spin" style="color:#111;margin:120px auto;display:block"></span></div><div class="tmr" id="at"></div></div>
    <div class="r"><h3>${t.acc.show}</h3>
      ${[t.acc.s1, t.acc.s2, t.acc.s3].map((s, i) => `<div class="stp"><b>${i + 1}</b><span>${s}</span></div>`).join('')}
      <div class="done-ok" id="accOk" hidden>${ic('check')}${t.acc.ok}</div>
      <div class="mnote">${ic('shield')}<span>${t.acc.note}</span></div>
      <div class="muted" style="font-size:12px;word-break:break-all">${t.acc.link}: <a id="al" target="_blank" style="text-decoration:underline"></a></div>
      <div class="acts" style="margin-top:auto"><button class="b w" id="an">${ic('qr')}${t.acc.newCode}</button><button class="b k" style="margin-left:auto" data-close>${ic('check')}${t.acc.done}</button></div></div></div>`, { wide: true });
  S.accessFor = c.id;
  let iv;
  m.onclose = () => { S.accessFor = null; clearInterval(iv); };
  const issue = async () => {
    clearInterval(iv);
    const r = await api(`/api/admin/clients/${c.id}/access`, { method: 'POST' }).catch(e => (toast(errMsg(e), 'bad'), null));
    if (!r) return;
    $('#aq', m).innerHTML = qrSvg(r.url);
    $('#al', m).href = r.url; $('#al', m).textContent = r.url;
    let left = r.ttl_sec;
    const tick = () => { const el = $('#at', m); if (!el) return clearInterval(iv); el.className = 'tmr ' + (left <= 0 ? 'exp' : ''); el.innerHTML = left > 0 ? `${ic('clock', 'ic tiny')} ${t.acc.left} ${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}` : t.acc.expired; left--; };
    tick(); iv = setInterval(tick, 1000);
  };
  $('#an', m).onclick = issue;
  issue();
}

const saleTag = (s) => s.method === 'free' ? (s.note ? `<small class="stg fr" title="${esc(s.note)}">${esc(s.note)}</small>` : '') : s.method === 'debt' ? `<small class="stg db">${L('в долг', 'na dug', 'on credit')}</small>` : `<small class="stg ${s.method}">${s.paid_at ? L('долг оплачен · ', 'dug plaćen · ', 'debt paid · ') : ''}${s.method === 'card' ? L('карта', 'kartica', 'card') : L('наличные', 'gotovina', 'cash')}</small>`;
const debtLines = (d) => `<div class="dls"><div class="dl dlh"><span>${L('Товар', 'Artikal', 'Item')}</span><span>${L('Кол-во × цена', 'Kol. × cena', 'Qty × price')}</span><span>${L('Сумма', 'Iznos', 'Sum')}</span></div>${d.lines.map(x => `<div class="dl"><span><b>${esc(x.name)}</b><small>${dmy(x.at.slice(0, 10))} · ${hm(x.at)}</small></span><span class="mono">${x.qty} × ${din(x.price)}</span><b class="mono">${din(x.sum)}</b></div>`).join('')}</div>`;
const feeLines = (f) => `<div class="dls"><div class="dl dlh"><span>${L('Абонемент', 'Članarina', 'Membership')}</span><span>${L('Уплачено из', 'Plaćeno od', 'Paid of')}</span><span>${L('Остаток', 'Ostatak', 'Left')}</span></div>${f.list.map(x => `<div class="dl"><span><b>${esc(x['name_' + lang] || x.name_sr || '—')}</b><small>${dmy(x.start_date)} → ${dmy(x.end_date)}</small></span><span class="mono">${din(x.paid)} / ${din(x.due)}</span><b class="mono">${din(x.left)}</b></div>`).join('')}</div>`;
const debtSums = (x) => x.paid ? `<div class="dsm"><span>${L('Всего', 'Ukupno', 'Total')} <b>${din(x.taken)}</b></span><span class="ok">${L('Уплачено', 'Plaćeno', 'Paid')} <b>${din(x.paid)}</b></span><span class="rd">${L('Остаток', 'Ostatak', 'Left')} <b>${din(x.total)} ${cu()}</b></span></div>` : '';
function debtCard(kind, x) {
  const fee = kind === 'fee';
  return `<div class="cardw dcard ${x.total ? 'has' : ''}"><div class="dcardh"><span class="dci">${ic(fee ? 'card' : 'cash')}</span><span><b>${fee ? L('Долг за абонемент', 'Dug za članarinu', 'Membership debt') : L('Долг за мини-бар', 'Dug za mini-bar', 'Mini-bar debt')}</b><small>${x.total ? (x.paid ? L('Оплачен частично', 'Delimično plaćen', 'Partly paid') : L('Не оплачено', 'Nije plaćeno', 'Unpaid')) : L('Долгов нет', 'Nema duga', 'No debt')}</small></span>${x.total ? `<strong class="mono">${din(x.total)} ${cu()}</strong>` : ''}<button type="button" class="b w sm dhb" data-dhk="${kind}" data-tt="${esc(L('История: когда взял и когда оплатил', 'Istorija: kada je uzeo i kada je platio', 'History: when taken and when paid'))}" aria-label="${esc(L('История долгов', 'Istorija dugova', 'Debt history'))}">${ic('cal', 'ic tiny')}</button></div>
    ${x.total ? (fee ? feeLines(x) : debtLines(x)) + debtSums(x) + (can(fee ? 'payments' : 'bar_sell') ? `<button class="b o big" data-dpk="${kind}">${ic('check')}${L('Оплатить долг', 'Naplati dug', 'Take payment')}</button>` : '') : ''}</div>`;
}
function debtPay(cid, name, done, kind, mode = 'full') {
  api(`/api/admin/clients/${cid}/debt`).then(d => {
    const ks = [['fee', d.fee, L('Абонемент', 'Članarina', 'Membership')], ['bar', d, L('Мини-бар', 'Mini-bar', 'Mini-bar')]].filter(k => k[1].total);
    if (!ks.length) { toast(L('Долгов нет', 'Nema duga', 'No debt'), 'ok'); return done?.(); }
    if (ks.length > 1 && can('payments') && can('bar_sell')) ks.unshift(['all', { total: d.all, taken: d.fee.taken + d.taken, paid: d.fee.paid + d.paid }, L('Всё вместе', 'Sve zajedno', 'Everything')]);
    if (!ks.some(k => k[0] === kind)) kind = ks[0][0];
    const dlg = modal(`<div class="mh"><div><h2>${L('Оплата долга', 'Naplata duga', 'Debt payment')}</h2><small>${esc(name)}</small></div><button class="x" data-close>${ic('x')}</button></div><div class="mb" id="dpb"></div>`, { cls: 'dbm' });
    const box = $('#dpb', dlg);
    const draw = () => {
      const x = ks.find(k => k[0] === kind)[1], ok = kind === 'all' || can(kind === 'fee' ? 'payments' : 'bar_sell');
      box.innerHTML = `${ks.length > 1 ? `<div class="segl dbk">${ks.map(k => `<button type="button" data-kd="${k[0]}" class="${k[0] === kind ? 'on' : ''}">${k[2]} · <span class="nw">${din(k[1].total)}</span></button>`).join('')}</div>` : ''}
        ${kind === 'all' ? feeLines(d.fee) + debtLines(d) : kind === 'fee' ? feeLines(x) : debtLines(x)}${debtSums(x)}
        <div class="segl dpm">${[['full', `${L('Полностью', 'U celosti', 'In full')} · ${din(x.total)}`], ['part', L('Частично', 'Delimično', 'Part')]].map(([k, n]) => `<button type="button" data-dm2="${k}" class="${mode === k ? 'on' : ''}">${n}</button>`).join('')}</div>
        <div class="dpa"><label class="fld">${L('Сколько платит сейчас', 'Koliko plaća sada', 'Paying now')}, din<input class="inp" id="dpi" type="number" min="1" max="${x.total}" step="1" inputmode="numeric" value="${mode === 'part' ? '' : x.total}" placeholder="${L('введите сумму', 'upišite iznos', 'enter the amount')}"></label><div class="dpl" id="dpl"></div></div>
        <div class="dbacts"><button class="b w big" data-close>${t.reg.cancel}</button><button class="b w big" data-dp="card" ${ok ? '' : 'disabled'}>${ic('card')}${L('Оплатил картой', 'Platio karticom', 'Paid by card')}</button><button class="b o big" data-dp="cash" ${ok ? '' : 'disabled'}>${ic('cash')}${L('Оплатил наличными', 'Platio gotovinom', 'Paid in cash')}</button></div>`;
      const inp = $('#dpi', box), upd = () => {
        const v = Math.round(+inp.value || 0), bad = !(v > 0) || v > x.total;
        inp.classList.toggle('err', bad && inp.value !== '');
        $('#dpl', box).innerHTML = `<small>${v > x.total ? L('Больше, чем долг', 'Više od duga', 'More than the debt') : L('Останется долг', 'Ostaje dug', 'Debt left')}</small><b class="${!bad && v === x.total ? 'ok' : 'rd'}">${bad ? din(x.total) : din(x.total - v)} ${cu()}</b>`;
        $$('[data-dp]', box).forEach(b => { b.disabled = bad || !ok; });
      };
      inp.oninput = () => { const m0 = Math.round(+inp.value || 0) === x.total ? 'full' : 'part'; if (m0 !== mode) { mode = m0; $$('[data-dm2]', box).forEach(b => b.classList.toggle('on', b.dataset.dm2 === mode)); } upd(); }; upd();
      if (mode === 'part') inp.focus();
      $$('[data-dm2]', box).forEach(b => b.onclick = () => { mode = b.dataset.dm2; inp.value = mode === 'full' ? x.total : ''; $$('[data-dm2]', box).forEach(z => z.classList.toggle('on', z === b)); upd(); if (mode === 'part') inp.focus(); });
      $$('[data-close]', box).forEach(b => b.onclick = dlg.close);
      $$('[data-kd]', box).forEach(b => b.onclick = () => { kind = b.dataset.kd; draw(); });
      $$('[data-dp]', box).forEach(b => b.onclick = async () => {
        $$('[data-dp]', box).forEach(z => { z.disabled = true; });
        try { const r = await api(`/api/admin/clients/${cid}/debt/pay`, { method: 'POST', body: { kind, method: b.dataset.dp, amount: Math.round(+inp.value) } }); dlg.close(); toast(r.left ? L(`Оплачено ${din(r.paid)} · осталось ${din(r.left)} ${cu()}`, `Plaćeno ${din(r.paid)} · ostaje ${din(r.left)} ${cu()}`, `Paid ${din(r.paid)} · ${din(r.left)} ${cu()} left`) : L('Долг полностью погашен', 'Dug je u potpunosti izmiren', 'Debt fully paid'), 'ok'); done?.(); }
        catch (e) { toast(errMsg(e), 'bad'); upd(); }
      });
    };
    draw();
  }).catch(e => toast(errMsg(e), 'bad'));
}
function stockCard(sh, act, kh, sorted) {
  const past = !sh.is_today, cols = [...sh.shifts]; while (cols.length < 2) cols.push(null);
  const tm = (x) => x.start && x.end ? `${hm(x.start)} – ${hm(x.end)}` : x.start ? `${L('с', 'od', 'from')} ${hm(x.start)}` : x.end ? `${L('до', 'do', 'until')} ${hm(x.end)}` : '';
  const cell = (p, i) => { const c = p.cells[i]; if (!c) return `<td class="n z ${i ? '' : 'gl'}">—</td>`; const by = cols[i].worker ? [] : Object.entries(c.by); return `<td class="n ${i ? '' : 'gl'}"><b>${c.qty}</b>${c.free ? `<small>${L('беспл.', 'bespl.', 'free')} ${c.free}</small>` : ''}${by.length > 1 ? `<small>${by.map(([w, q]) => `${esc(w.split(' ')[0])} ${q}`).join(' · ')}</small>` : ''}</td>`; };
  const opn = (i) => i > 0 && i <= (sh.products[0]?.opens.length || 0), ocash = (i) => cols[i] && !cols[i].open && cols[i].cash == null ? null : cols[i]?.cash ?? sh.next_cash;
  const rcv = (p) => p.recv.length ? p.recv.map(r => `<div class="rcv"><b>${esc(r.who)}</b><small>${r.sh ? `${L('смена', 'smena', 'shift')} ${r.sh} · ` : ''}${p.recv.length > 1 ? `+${r.qty} · ` : ''}${hm(r.at)}</small></div>`).join('') : '<span class="z">—</span>';
  const tq = sh.shifts.reduce((a, x) => a + x.qty, 0), ts = sh.shifts.reduce((a, x) => a + x.sum, 0);
  return `<div class="cardw stkc"><div class="ch"><div><h3>${t.bar.stock}</h3><small>${L('Было + приход − продано по сменам = осталось', 'Bilo + prijem − prodato po smenama = ostalo', 'Opening + received − sold per shift = left')}</small></div>
      <div class="dcnav"><button type="button" class="b w sm" id="skp" ${sh.date <= sh.min ? 'disabled' : ''} aria-label="prev">‹</button><input type="date" class="inp" id="skd" min="${sh.min}" max="${sh.today}" value="${sh.date}"><button type="button" class="b w sm" id="skn" ${past ? '' : 'disabled'} aria-label="next">›</button>${past ? `<button type="button" class="b w sm" id="sk0">${L('Сегодня', 'Danas', 'Today')}</button>` : ''}</div></div>
    <div class="skw"><table class="skt skg"><thead><tr><th class="nm">${kh('name', t.bar.name)}</th><th class="n">${kh('price', t.bar.price)}</th><th class="n">${L('Было утром', 'Bilo ujutru', 'Opening')}</th><th class="n">${L('Приход', 'Prijem', 'Received')}</th><th>${L('Кто принял', 'Ko je primio', 'Received by')}</th>
      ${cols.map((x, i) => (i ? `<th class="n ops gl"><b>${L('Начало смены', 'Početak smene', 'Start of shift')} ${i + 1}</b><small>${opn(i) && ocash(i) != null ? `${L('в кассе', 'u kasi', 'till')} ${din(ocash(i))} ${cu()}` : L('остаток товара', 'stanje robe', 'stock')}</small></th>` : '') + `<th class="n sh ${i ? '' : 'gl'} ${x?.open ? 'op' : ''}"><b>${L('Смена', 'Smena', 'Shift')} ${i + 1}</b><small class="${x ? 'wn' : ''}">${x ? esc(x.worker || (x.who.length ? x.who.map(w => w.name).join(', ') : x.opener || '—')) : past ? '—' : L('ещё не было', 'još nije bila', 'not yet')}</small>${x && tm(x) ? `<small>${tm(x)}</small>` : ''}</th>`).join('')}
      <th class="n sdn">${L('Продано', 'Prodato', 'Sold')}</th><th class="n le">${kh('left', L('Осталось', 'Ostalo', 'Left'))}</th>${act && !past ? '<th></th>' : ''}</tr></thead>
      <tbody>${sorted.map(p => `<tr class="${p.end <= 0 ? 'zero' : ''}"><td class="nm"><b>${esc(p.name)}</b></td><td class="n">${din(p.price)}</td><td class="n">${p.begin}</td><td class="n ${p.got ? 'up' : p.fix ? '' : 'z'}">${p.got ? `+${p.got}` : p.fix ? '' : '—'}${p.fix ? `<small class="${p.fix < 0 ? 'dn' : 'up'}">${L('пересчёт', 'popis', 'count')} ${p.fix > 0 ? '+' : '−'}${Math.abs(p.fix)}</small>` : ''}</td><td class="rcc">${rcv(p)}</td>${cols.map((x, i) => (i ? `<td class="n ops gl">${opn(i) ? `<b>${p.opens[i - 1]}</b>` : '<span class="z">—</span>'}</td>` : '') + (x ? cell(p, i) : `<td class="n z ${i ? '' : 'gl'}">—</td>`)).join('')}<td class="n sdn">${p.out ? `<b>${p.out}</b><small>${din(p.sum)} ${cu()}</small>` : '<span class="z">—</span>'}</td><td class="n le">${p.end <= p.min_stock ? `<span class="pill bad">${p.end}</span>` : `<b>${p.end}</b>`}</td>
        ${act && !past ? `<td class="ac"><span class="acts"><button class="b w sm" data-rc="${p.id}">${ic('box', 'ic tiny')}${t.bar.recv}</button>${S.me.is_owner ? `<button class="b w sm" data-ct="${p.id}" title="${esc(t.bar.countT)}">${t.bar.countBtn}</button>` : ''}<button class="b w sm" style="width:34px;padding:0" data-ed="${p.id}" aria-label="${esc(t.cl.edit)}">${ic('edit', 'ic tiny')}</button></span></td>` : ''}</tr>`).join('')}</tbody>
      <tfoot><tr><td class="nm">${L('Итого за день', 'Ukupno za dan', 'Day total')}</td><td></td><td></td><td></td><td></td>${cols.map((x, i) => (i ? `<td class="n ops gl">${opn(i) ? `<b>${sh.products.reduce((a, p) => a + p.opens[i - 1], 0)} ${L('шт.', 'kom', 'pcs')}</b>` : ''}</td>` : '') + `<td class="n ${i ? '' : 'gl'}">${x ? `<b>${x.qty} ${L('шт.', 'kom', 'pcs')}</b><small>${din(x.sum)} ${cu()}</small>${!x.worker && x.who.length > 1 ? x.who.map(w => `<small>${esc(w.name)}: ${w.qty} · ${din(w.sum)}</small>`).join('') : ''}` : '—'}</td>`).join('')}<td class="n sdn"><b>${tq} ${L('шт.', 'kom', 'pcs')}</b><small>${din(ts)} ${cu()}</small></td><td class="le"></td>${act && !past ? '<td></td>' : ''}</tr></tfoot></table></div></div>`;
}
const BRC = () => [['at', L('Дата и время', 'Datum i vreme', 'Date and time')], ['items', L('Что продали', 'Šta je prodato', 'What was sold')], ['pcs', L('Штук', 'Komada', 'Pieces')], ['client', L('Покупатель', 'Kupac', 'Buyer')], ['pay', L('Оплата', 'Plaćanje', 'Payment')], ['sh', L('Смена', 'Smena', 'Shift')], ['by', L('Кто продал', 'Prodao/la', 'Sold by')], ['sum', L('Сумма', 'Iznos', 'Amount')]];
const barHid = () => { try { return new Set(JSON.parse(localStorage.xg_bar_hide || '[]').filter(k => k !== 'items')); } catch { return new Set(); } };
function recentCard(box, d) {
  if (!box) return;
  const st = S.brc || (S.brc = { f: 'all', all: false, sort: { k: 'at', dir: 'desc' } }), hid = barHid(), cols = BRC().filter(([k]) => !hid.has(k)), fin = !!d.month;
  const isDebt = (s) => s.method === 'debt', F = { all: () => true, cash: s => s.method === 'cash', card: s => s.method === 'card', debt: isDebt, free: s => s.method === 'free' };
  const nameOf = (s) => [s.first_name, s.last_name].filter(Boolean).join(' ') || s.buyer || '', KEY = { at: s => s.created_at, items: s => s.items || '', pcs: s => s.pcs || 0, client: nameOf, pay: s => s.method, sh: s => s.sh, by: s => s.admin_name || '', sum: s => s.total };
  const base = d.recent, list = sortRows(base.filter(F[st.f] || F.all), KEY[st.sort.k] || KEY.at, st.sort.dir), LIM = 12, show = st.all ? list : list.slice(0, LIM);
  const sum = list.reduce((a, s) => a + s.total, 0), pcs = list.reduce((a, s) => a + (s.pcs || 0), 0), h = sortHdr(st.sort, 'data-bs'), left = (s) => s.total - (s.paid_part || 0);
  const payC = (s) => s.method === 'free' ? `<span class="pill bpf">${L('Бесплатно', 'Besplatno', 'Free')}</span>${s.note ? `<small>${esc(s.note)}</small>` : ''}` : isDebt(s) ? `<span class="pill bad">${L('В долг', 'Na dug', 'On credit')}</span><small>${s.paid_part ? `${L('осталось', 'ostalo', 'left')} ${din(left(s))}` : L('не оплачено', 'nije plaćeno', 'not paid')}</small>` : `<span class="pill bpn">${s.method === 'card' ? L('Карта', 'Kartica', 'Card') : L('Наличные', 'Gotovina', 'Cash')}</span>${s.paid_at ? `<small>${L('долг оплачен', 'dug plaćen', 'debt paid')} ${dmy(s.paid_at.slice(0, 10)).slice(0, 5)}</small>` : ''}`;
  const cell = { at: s => `<td class="mono"><b>${hm(s.created_at)}</b><small>${s.created_at.slice(0, 10) === localToday() ? L('сегодня', 'danas', 'today') : dmy(s.created_at.slice(0, 10))}</small></td>`, items: s => `<td class="bit">${(s.items || '—').split(', ').map(x => { const m = /^(.*) ×(\d+)$/.exec(x); return m ? `<span>${esc(m[1])}<b>×${m[2]}</b></span>` : `<span>${esc(x)}</span>`; }).join('')}</td>`, pcs: s => `<td class="n">${s.pcs || 0}</td>`,
    client: s => `<td>${s.client_id ? `<a class="clink" href="#/client/${s.client_id}">${esc(nameOf(s))}</a><small>№ ${s.client_id}</small>` : s.buyer ? `${esc(s.buyer)}<small>${L('гость', 'gost', 'guest')}</small>` : `<span class="muted">${L('без клиента', 'bez člana', 'no member')}</span>`}</td>`, pay: s => `<td>${payC(s)}</td>`, sh: s => `<td class="n">${s.sh ? s.sh : '<span class="z">—</span>'}</td>`, by: s => `<td title="${esc(s.login && s.login !== s.admin_name ? `${L('Логин', 'Nalog', 'Login')}: ${s.login}` : '')}">${esc(s.admin_name || '—')}</td>`, sum: s => `<td class="r"><b>${din(s.total)}</b></td>` };
  const cnt = (k) => base.filter(F[k]).length;
  box.innerHTML = `<div class="ch"><div><h3>${fin ? t.bar.recent : t.bar.shift}</h3><small>${fin ? L('последние 100 продаж', 'poslednjih 100 prodaja', 'the last 100 sales') : longDate(localToday())}</small></div>
      <div class="brh"><div class="segl sm brf">${[['all', L('Все', 'Sve', 'All')], ['cash', L('Наличные', 'Gotovina', 'Cash')], ['card', L('Карта', 'Kartica', 'Card')], ['debt', L('В долг', 'Na dug', 'On credit')], ['free', L('Бесплатно', 'Besplatno', 'Free')]].map(([k, n]) => `<button type="button" data-bf="${k}" class="${st.f === k ? 'on' : ''}">${n} <em>${cnt(k)}</em></button>`).join('')}</div>
      <button type="button" class="b w sm colb ${hid.size ? 'on' : ''}" id="bcols"><svg viewBox="0 0 24 24" class="ic" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16M15 4v16"/></svg><span>${L('Столбцы', 'Kolone', 'Columns')}</span><em>${hid.size ? `${cols.length}/${BRC().length}` : ''}</em></button></div></div>
    ${list.length ? `<div class="skw"><table class="skt brt"><thead><tr>${cols.map(([k, n]) => `<th class="${k === 'sum' ? 'r' : k === 'pcs' || k === 'sh' ? 'n' : ''}">${h(k, n)}</th>`).join('')}</tr></thead><tbody>${show.map(s => `<tr>${cols.map(([k]) => cell[k](s)).join('')}</tr>`).join('')}</tbody></table></div>
    <div class="brs"><span>${L('Чеков', 'Računa', 'Sales')} <b>${list.length}</b></span><span>${L('Штук', 'Komada', 'Pieces')} <b>${pcs}</b></span><span>${L('Средний чек', 'Prosečan račun', 'Average sale')} <b>${din(Math.round(sum / Math.max(1, list.filter(s => s.method !== 'free').length)))} ${cu()}</b></span><span class="brt2">${L('Итого', 'Ukupno', 'Total')} <b>${din(sum)} ${cu()}</b></span></div>` : `<div class="empty">${base.length ? L('Таких продаж нет', 'Nema takvih prodaja', 'No such sales') : t.bar.noShift}</div>`}
    ${list.length > LIM ? `<button type="button" class="hmore" id="bmore">${st.all ? L('Свернуть', 'Skupi', 'Show less') : `${L('Показать все', 'Prikaži sve', 'Show all')} · ${list.length}`}</button>` : ''}`;
  const re = () => recentCard(box, d);
  $$('[data-bf]', box).forEach(b => b.onclick = () => { st.f = b.dataset.bf; re(); });
  sortBind(box, st.sort, 'data-bs', ['at', 'pcs', 'sum'], re);
  $('#bmore', box) && ($('#bmore', box).onclick = () => { st.all = !st.all; re(); });
  const menu = (a) => ddMenu(a, `<div class="ddt">${L('Что показывать в таблице', 'Šta prikazati u tabeli', 'Show in table')}</div>` + BRC().map(([k, n]) => `<button data-v="${k}" class="colo" ${k === 'items' ? 'disabled' : ''}><span class="ckb ${hid.has(k) ? '' : 'on'}">${ic('check')}</span>${esc(n)}${k === 'items' ? `<small>${L('всегда', 'uvek', 'always')}</small>` : ''}</button>`).join('') + (hid.size ? `<button data-v="all" class="colr">${L('Показать все столбцы', 'Prikaži sve kolone', 'Show all columns')}</button>` : ''), (k) => {
    if (k === 'all') hid.clear(); else if (hid.has(k)) hid.delete(k); else hid.add(k);
    try { localStorage.xg_bar_hide = JSON.stringify([...hid]); } catch {}
    re(); const b = $('#bcols', box); if (b) recentMenu(b);
  }, 'cols');
  const recentMenu = menu;
  $('#bcols', box).onclick = () => { const m = document.querySelector('.ddm.cols'); if (m) { m.remove(); return; } menu($('#bcols', box)); };
}
async function pageBar(main, alive) {
  const cart = new Map();
  const cal = { month: localToday().slice(0, 7), sel: localToday() };
  let client = null, buyer = '', pm = 'cash', skDay = '';
  const load = async () => {
    const [d, sh] = await Promise.all([api('/api/admin/products'), api(`/api/admin/bar/shifts?date=${skDay || localToday()}`)]);
    if (!alive()) return;
    const sum = [...cart.values()].reduce((s, x) => s + x.qty * x.p.price, 0);
    const kst = S.stkSort || (S.stkSort = { k: 'name', dir: 'asc' }), kh = sortHdr(kst, 'data-ks');
    const KK = { name: p => p.name, price: p => p.price, left: p => p.end };
    main.innerHTML = `<div class="ph1"><h1><small>${t.bar.sub}</small>${t.bar.title}</h1>
      <div class="acts">${can('export') ? `<button class="b xsel" id="bxl" title="${esc(t.bar.repT)}">${PDF_IC}<span class="xl">${t.bar.rep}</span><span class="xcr">${CARET}</span></button>` : can('bar_sell') ? `<button class="b fp" id="bpdf" title="${esc(t.bar.pdfT)}">${PDF_IC}${t.bar.pdf}</button>` : ''}${can('bar_manage') ? `<button class="b o np" id="np">${ic('add')}${t.bar.add}</button>` : ''}</div></div>
      ${d.shift_open === false ? `<div class="shcl">${ic('lock')}<div><b>${L('Смена закрыта', 'Smena je zatvorena', 'The shift is closed')}</b><small>${L('Продавать и принимать оплату нельзя, пока смена не открыта', 'Prodaja i naplata nisu mogući dok smena nije otvorena', 'You can’t sell or take payments until the shift is open')}</small></div><button class="b g sm" id="bso">${ic('check')}${L('Открыть смену', 'Otvori smenu', 'Open shift')}</button></div>` : ''}
      <div class="kp bkp"><div class="kpi bk"><div class="v">${din(d.today.s)}<small>${cu()}</small></div><div class="k kn"><span>${t.bar.today}</span><b title="${esc(t.bar.nT)}">${d.today.n}</b></div></div>
        ${d.month ? `<div class="kpi"><div class="v">${din(d.month.revenue)}<small>${cu()}</small></div><div class="k kn"><span>${t.bar.month}</span><b title="${esc(t.bar.nT)}">${d.month.n}</b></div></div>` : ''}</div>
      <div class="g12" ${can('bar_sell') ? '' : 'hidden'}>
        <div style="display:flex;flex-direction:column;gap:16px">
          ${can('bar_sell') ? `<div class="prods">${d.products.map(p => `<button class="prod ${p.stock <= 0 ? 'out' : ''}" data-p="${p.id}" ${p.stock <= 0 || (cart.get(p.id)?.qty || 0) >= p.stock ? 'disabled' : ''}>${cart.get(p.id) ? `<span class="q">${cart.get(p.id).qty}</span>` : ''}<b>${esc(p.name)}</b><span class="st ${p.stock <= p.min_stock ? 'low' : ''}">${p.stock <= 0 ? t.bar.outSt : `${t.bar.left}: ${p.stock}${p.stock <= p.min_stock ? ' · ' + t.bar.low : ''}`}</span><span class="pr">${din(p.price)} ${cu()}</span></button>`).join('')}</div>` : ''}
        </div>
        <div style="display:flex;flex-direction:column;gap:16px;position:sticky;top:0">
          ${can('bar_sell') ? `<div class="cardw cart"><div class="ch"><h3>${t.bar.cart}</h3>${cart.size ? `<button class="b w sm" id="clr">${ic('x', 'ic tiny')}</button>` : ''}</div>
            ${cart.size ? [...cart.values()].map(x => `<div class="it"><span class="n">${esc(x.p.name)}</span><span class="qty"><button data-m="${x.p.id}">−</button><b>${x.qty}</b><button data-pl="${x.p.id}" ${x.qty >= x.p.stock ? `disabled title="${esc(t.bar.maxQ(x.p.stock))}"` : ''}>+</button></span><b class="mono" style="width:70px;text-align:right">${din(x.qty * x.p.price)}</b></div>`).join('') : `<div class="empty">${t.bar.empty}</div>`}
            <div style="padding:14px 20px;display:flex;flex-direction:column;gap:10px;border-top:1px solid #efefea">
              <div style="position:relative"><input class="inp" id="bc" placeholder="${esc(t.bar.client)}" value="${esc(client?.name || buyer)}" maxlength="80" autocomplete="off"><div class="sres" id="bcr" hidden style="top:50px"></div></div><div class="bgh" id="bch" ${!client && buyer ? '' : 'hidden'}>${L('Не член клуба: имя сохранится в чеке', 'Nije član: ime se čuva uz račun', 'Not a member: the name is saved with the sale')}</div>
              <div class="segl pms">${[['cash', L('Наличные', 'Gotovina', 'Cash')], ['card', L('Карта', 'Kartica', 'Card')], ['debt', L('В долг', 'Na dug', 'On credit')]].map(([k, n]) => `<button type="button" data-pmt="${k}" class="${pm === k ? 'on' : ''} ${k === 'debt' ? 'dbt' : ''}">${n}</button>`).join('')}</div>
              ${pm === 'debt' && !client ? `<div class="pmhint">${L('Выберите клиента — долг запишется в его профиль', 'Izaberite člana — dug se upisuje u njegov profil', 'Pick the member — the debt goes to their profile')}</div>` : ''}
              <div class="sum"><span>${t.bar.total}</span><b>${din(sum)} ${cu()}</b></div>
              <div class="sellr"><button class="b o big" id="sell" ${cart.size ? '' : 'disabled'}>${ic('check')}${t.bar.sell(din(sum))}</button><button class="b w big frb" id="free" ${cart.size ? '' : 'disabled'} data-tt="${esc(L('Отдать без оплаты — угощение. Остаток на складе уменьшится, выручка нет', 'Dati bez naplate — častimo. Stanje se smanjuje, prihod ne', 'Give away without payment — stock goes down, revenue does not'))}">${ic('gift')}<span>${L('Бесплатно с комментарием', 'Besplatno uz komentar', 'Free with a comment')}</span></button></div></div></div>` : ''}
        </div></div>
      ${stockCard(sh, can('bar_manage'), kh, sortRows(sh.products, KK[kst.k] || KK.name, kst.dir))}
      <div class="cardw brc" id="brc"></div>
      ${can('stats') ? '<div class="cardw bcal" id="bcal"></div>' : ''}`;
    const goSk = (x) => { skDay = x >= localToday() ? '' : x; load(); };
    onDate($('#skd'), goSk);
    $('#skp').onclick = () => goSk(addDaysLocal(sh.date, -1));
    $('#skn').onclick = () => goSk(addDaysLocal(sh.date, 1));
    $('#sk0') && ($('#sk0').onclick = () => goSk(localToday()));
    recentCard($('#brc'), d);
    barCal($('#bcal'), cal);
    $('#bxl') && ($('#bxl').onclick = () => barReport());
    $('#bso') && ($('#bso').onclick = () => openShiftDlg(load));
    if (d.shift_open === false) { ['#sell', '#free'].forEach(x => { const b = $(x); if (b) b.disabled = true; }); }
    $('#free') && ($('#free').onclick = () => freeSale([...cart.values()], () => { cart.clear(); client = null; buyer = ''; load(); }, { client_id: client?.id, buyer: client ? '' : buyer }));
    $('#bpdf') && ($('#bpdf').onclick = () => barPdf(localToday(), localToday()));
    $('#bsh') && ($('#bsh').onclick = shiftDialog);
    const prods = Object.fromEntries(d.products.map(p => [p.id, p]));
    $$('[data-p]').forEach(b => b.onclick = () => { const p = prods[b.dataset.p]; const x = cart.get(p.id) || { p, qty: 0 }; if (x.qty >= p.stock) return toast(t.bar.maxQ(Math.max(0, p.stock)), 'bad'); x.qty++; x.p = p; cart.set(p.id, x); load(); });
    $$('[data-pl]').forEach(b => b.onclick = () => { const x = cart.get(+b.dataset.pl); const p = prods[x.p.id] || x.p; if (x.qty >= p.stock) return toast(t.bar.maxQ(Math.max(0, p.stock)), 'bad'); x.qty++; load(); });
    $$('[data-m]').forEach(b => b.onclick = () => { const x = cart.get(+b.dataset.m); if (--x.qty <= 0) cart.delete(x.p.id); load(); });
    $('#clr') && ($('#clr').onclick = () => { cart.clear(); client = null; buyer = ''; load(); });
    $$('[data-pmt]').forEach(b => b.onclick = () => { pm = b.dataset.pmt; load(); });
    $('#sell') && ($('#sell').onclick = async () => {
      if (pm === 'debt' && !client) { toast(t.err.debt_client, 'bad'); $('#bc')?.focus(); return; }
      try { const r = await api('/api/admin/sales', { method: 'POST', body: { items: [...cart.values()].map(x => ({ id: x.p.id, qty: x.qty })), client_id: client?.id, buyer: client ? '' : buyer, method: pm } }); toast(pm === 'debt' ? L(`В долг: ${client.name} · ${din(r.total)} ${cu()}`, `Na dug: ${client.name} · ${din(r.total)} ${cu()}`, `On credit: ${client.name} · ${din(r.total)} ${cu()}`) : t.bar.sold(din(r.total))); cart.clear(); client = null; buyer = ''; pm = 'cash'; load(); }
      catch (e) { toast(e.code === 'out_of_stock' && e.data?.product ? `${e.data.product}: ${t.bar.maxQ(e.data.stock)}` : errMsg(e), 'bad'); load(); }
    });
    const bc = $('#bc');
    if (bc) { let tm; bc.onblur = () => setTimeout(() => { const b = $('#bcr'); if (b) b.hidden = true; }, 150); bc.oninput = () => { client = null; buyer = bc.value.trim(); $('#bch').hidden = !buyer; clearTimeout(tm); tm = setTimeout(async () => {
      const q = bc.value.trim(); const box = $('#bcr'); if (!q) { box.hidden = true; return; }
      const r = await api(`/api/admin/clients?q=${encodeURIComponent(q)}&limit=5`); if (bc.value.trim() !== q) return; box.hidden = !r.clients.length || document.activeElement !== bc;
      box.innerHTML = r.clients.map(c => `<a data-c="${c.id}" data-n="${esc(c.name)}">${avatar(c)}<span><b>${esc(c.name)}</b><small>${esc(c.phone)}</small></span></a>`).join('');
      $$('#bcr a').forEach(a => a.onmousedown = () => { client = { id: +a.dataset.c, name: a.dataset.n }; buyer = ''; $('#bch').hidden = true; bc.value = client.name; box.hidden = true; if (pm === 'debt') load(); });
    }, 150); }; }
    $('#np') && ($('#np').onclick = () => productModal(null, load));
    sortBind(main, kst, 'data-ks', ['price', 'left'], load);
    $$('[data-ed]').forEach(b => b.onclick = () => productModal(prods[b.dataset.ed], load));
    $$('[data-ct]').forEach(b => b.onclick = () => {
      const p = prods[b.dataset.ct];
      const m = modal(`<div class="mh"><div><h2>${t.bar.countT}</h2><small>${esc(p.name)} · ${t.bar.left}: ${p.stock}</small></div><button class="x" data-close>${ic('x')}</button></div>
        <div class="mb"><div class="muted" style="font-size:13px">${t.bar.countS}</div><label class="fld">${t.bar.countL}<input class="inp" id="cq" type="number" min="0" step="1" inputmode="numeric" value="${Math.max(0, p.stock)}"></label>
          <label class="fld">${t.bar.countNote}<input class="inp" id="cn" maxlength="60" placeholder="${esc(t.bar.countPh)}"></label><button class="b k big" id="cok">${ic('check')}${t.bar.save}</button></div>`);
      const q = $('#cq', m); q.select();
      $('#cok', m).onclick = async () => {
        const v = q.value.trim();
        if (!/^\d+$/.test(v)) { q.classList.add('err'); q.focus(); return; }
        try { await api(`/api/admin/products/${p.id}/stock`, { method: 'POST', body: { set: +v, note: $('#cn', m).value } }); m.close(); load(); } catch (e) { toast(errMsg(e), 'bad'); }
      };
    });
    $$('[data-rc]').forEach(b => b.onclick = () => {
      const p = prods[b.dataset.rc];
      const m = modal(`<div class="mh"><div><h2>${t.bar.recvT}</h2><small>${esc(p.name)} · ${t.bar.left}: ${p.stock}</small></div><button class="x" data-close>${ic('x')}</button></div>
        <div class="mb"><label class="fld">${t.bar.qty}<input class="inp" id="rq" type="number" min="1" step="1" value="24"></label><button class="b k big" id="rok">${ic('check')}${t.bar.save}</button></div>`);
      $('#rok', m).onclick = async () => { const v = Math.round(+$('#rq', m).value); if (!(v > 0)) { $('#rq', m).classList.add('err'); return; } await api(`/api/admin/products/${p.id}/stock`, { method: 'POST', body: { qty: v } }).catch(e => toast(errMsg(e), 'bad')); m.close(); load(); };
    });
  };
  await load();
}
const LOC = { ru: 'ru-RU', sr: 'sr-Latn-RS', en: 'en-GB' };
const BAR_CAL = {
  title: () => t.bar.cal, sub: () => t.bar.calS, day: (d) => t.bar.dayT(d), none: () => t.bar.noSales, unit: () => t.bar.checks,
  load: (cal) => Promise.all([api(`/api/admin/bar/calendar?month=${cal.month}`), api(`/api/admin/bar/day?date=${cal.sel}`).then(r => r.sales)]),
  sum: (s) => s.total,
  row: (s) => `<div class="cdr"><span class="mono muted">${hm(s.created_at)}</span><span>${esc(s.items || '')}${s.first_name ? ` · <a class="clink" href="#/client/${s.client_id}">${esc(s.first_name)} ${esc(s.last_name || '')}</a>` : s.buyer ? ` · ${esc(s.buyer)}` : ''}<small>${payLbl(s.method)} · ${esc(s.admin_name || '')}</small></span><b class="mono">${din(s.total)}</b></div>`,
};
const FEE_CAL = {
  title: () => L('Календарь оплат', 'Kalendar uplata', 'Payments calendar'), sub: () => L('Членские взносы по дням · нажмите на день, чтобы увидеть, кто платил', 'Članarine po danima · kliknite na dan da vidite ko je platio', 'Membership fees by day · click a day to see who paid'),
  day: (d) => L(`Оплаты за ${d}`, `Uplate za ${d}`, `Payments on ${d}`), none: () => L('В этот день оплат не было', 'Tog dana nije bilo uplata', 'No payments on this day'), unit: () => L('оплат', 'uplata', 'payments'),
  load: (cal) => Promise.all([api(`/api/admin/fees/calendar?month=${cal.month}`), api(`/api/admin/fees?from=${cal.sel}&to=${cal.sel}`).then(r => r.rows)]),
  sum: (p) => p.amount,
  row: (p) => `<div class="cdr"><span class="mono muted">${hm(p.at)}</span><span>${p.client_id ? `<a class="clink" href="#/client/${p.client_id}">${esc(p.name)}</a>` : esc(p.name)}<small>${esc(p.plan[lang] || p.plan.sr || '—')} · ${payLbl(p.method)}${p.by ? ' · ' + esc(p.by) : ''}</small></span><b class="mono">${din(p.amount)}</b></div>`,
};
async function pageFees(main, alive) {
  const td = localToday(), ym = td.slice(0, 7), prev = new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5) - 2, 1)).toISOString().slice(0, 7);
  const last = `${prev}-${String(new Date(Date.UTC(+prev.slice(0, 4), +prev.slice(5), 0)).getUTCDate()).padStart(2, '0')}`;
  const P = [[td, td], [addDaysLocal(td, -1), addDaysLocal(td, -1)], [addDaysLocal(td, -6), td], [ym + '-01', td], [prev + '-01', last]];
  const st = S.fee && S.fee.day === td ? S.fee : (S.fee = { day: td, from: td, to: td, page: 0, k: 'at', dir: 'desc', cal: { month: ym, sel: td } });
  main.innerHTML = `<div class="ph1"><h1><small>${L('Членские взносы', 'Članarine', 'Membership fees')}</small>${t.nav.fees}</h1></div>
    <div class="cardw tbl feec"><div class="feeh"><div class="xpr">${P.map((x, i) => `<button type="button" class="b w sm" data-fp="${i}">${t.bar.pr[i]}</button>`).join('')}</div>
      <div class="feer"><label>${t.bar.from}<input class="inp" type="date" id="fef" max="${td}"></label><label>${t.bar.to}<input class="inp" type="date" id="fet" max="${td}"></label>${can('export') ? `<button type="button" class="b w sm" id="fex">${XLS_IC}${L('Выгрузить', 'Izvezi', 'Export')}${CARET}</button>` : ''}</div></div>
      <div class="fees" id="fes"></div><div id="fel"></div></div>
    <div class="cardw bcal" id="fcal"></div>`;
  const PER = 50, coll = new Intl.Collator('sr-Latn', { sensitivity: 'base', numeric: true });
  const plan = (p) => p.plan[lang] || p.plan.sr || '—';
  const TP = { new: L('Новый', 'Novi', 'New'), renew: L('Продление', 'Produženje', 'Renewal'), part: L('Погашение долга', 'Naplata duga', 'Debt payment') };
  const COL = [['at', L('Дата', 'Datum', 'Date'), p => p.at], ['no', '№', p => p.no || 0], ['name', L('Клиент', 'Član', 'Member'), p => p.name], ['plan', L('Абонемент', 'Članarina', 'Membership'), plan], ['type', L('Вид', 'Vrsta', 'Type'), p => TP[p.type]],
    ['end', L('Срок', 'Period', 'Period'), p => p.end || ''], ['amount', L('Сумма', 'Iznos', 'Amount'), p => p.amount], ['method', L('Оплата', 'Plaćanje', 'Paid by'), p => p.method], ['by', L('Администратор', 'Administrator', 'Administrator'), p => p.by]];
  const DESC = ['at', 'amount', 'end'];
  let r = null, seq = 0;
  const draw = () => {
    const key = COL.find(c => c[0] === st.k)[2], sg = st.dir === 'desc' ? -1 : 1;
    const rows = [...r.rows].sort((a, b) => { const x = key(a), y = key(b); return (typeof x === 'string' ? coll.compare(x, y) : x - y) * sg || (a.at < b.at ? 1 : a.at > b.at ? -1 : b.id - a.id); });
    const pages = Math.max(1, Math.ceil(rows.length / PER)); if (st.page >= pages) st.page = pages - 1;
    const a = st.page * PER, one = r.from === r.to, nCash = rows.filter(p => p.method === 'cash').length;
    $('#fef').value = r.from; $('#fet').value = r.to;
    $$('[data-fp]').forEach((b, i) => b.classList.toggle('on', P[i][0] === r.from && P[i][1] === r.to && P.findIndex(x => x[0] === r.from && x[1] === r.to) === i));
    $('#fes').innerHTML = `<div class="m"><small>${one ? dmy(r.from) : `${dmy(r.from)} – ${dmy(r.to)}`}</small><b>${din(r.total)} ${cu()}</b></div><div><small>${L('Оплат', 'Uplata', 'Payments')}</small><b>${rows.length}</b></div><div><small>${L('Наличные', 'Gotovina', 'Cash')} · ${nCash}</small><b>${din(r.cash)} ${cu()}</b></div><div><small>${L('Карта', 'Kartica', 'Card')} · ${rows.length - nCash}</small><b>${din(r.card)} ${cu()}</b></div>`;
    $('#fel').innerHTML = (rows.length ? `<div class="tr th">${COL.map(([k, n]) => `<button type="button" class="sth ${st.k === k ? 'on' : ''}" data-fk="${k}">${esc(n)}${SORT_IC[st.k === k ? st.dir : '']}</button>`).join('')}</div>` + rows.slice(a, a + PER).map(p => `<${p.client_id ? `a href="#/client/${p.client_id}"` : 'div'} class="tr">
      <span class="mono f-at">${dmy(p.at.slice(0, 10))}<small>${hm(p.at)}</small></span><span class="cno f-no">${p.no || '—'}</span><b class="f-nm">${esc(p.name)}</b><span class="f-pl">${esc(plan(p))}</span><span class="f-tp"><i class="ftp ${p.type}">${TP[p.type]}</i></span>
      <span class="mono muted f-en">${p.start ? `${dmy(p.start)}<s> – </s><br>${dmy(p.end)}` : '—'}</span><span class="mono f-am"><b>${din(p.amount)}</b> ${cu()}${p.left ? `<small class="owt">${L('долг', 'dug', 'debt')} ${din(p.left)}</small>` : ''}</span><span class="f-mt">${payLbl(p.method)}</span><span class="muted f-by">${esc(p.by || '—')}</span></${p.client_id ? 'a' : 'div'}>`).join('') : `<div class="empty">${L('За этот период оплат не было', 'U ovom periodu nije bilo uplata', 'No payments in this period')}</div>`) +
      (pages > 1 ? `<div class="pgn"><span>${a + 1}–${Math.min(rows.length, a + PER)} ${L('из', 'od', 'of')} ${rows.length}</span><div class="pgb"><button type="button" class="b w sm" data-fg="${st.page - 1}" ${st.page ? '' : 'disabled'} aria-label="prev">‹</button><button type="button" class="b sm k">${st.page + 1} / ${pages}</button><button type="button" class="b w sm" data-fg="${st.page + 1}" ${st.page < pages - 1 ? '' : 'disabled'} aria-label="next">›</button></div></div>` : '') +
      (r.guests.n ? `<div class="feeg">${L('Разовые посещения гостей сюда не входят', 'Pojedinačne posete gostiju nisu uračunate', 'Single guest visits are not included')}: ${r.guests.n} · ${din(r.guests.sum)} ${cu()}</div>` : '');
    $$('[data-fk]').forEach(b => b.onclick = () => { const k = b.dataset.fk; st.dir = st.k === k ? (st.dir === 'asc' ? 'desc' : 'asc') : DESC.includes(k) ? 'desc' : 'asc'; st.k = k; st.page = 0; draw(); });
    $$('[data-fg]').forEach(b => b.onclick = () => { st.page = +b.dataset.fg; draw(); $('#fel').scrollIntoView({ block: 'start', behavior: 'smooth' }); });
  };
  const load = async () => {
    const my = ++seq, x = await api(`/api/admin/fees?from=${st.from}&to=${st.to}`);
    if (my !== seq || !alive()) return;
    r = x; draw();
  };
  const go = (f, to) => { st.from = f; st.to = to; st.page = 0; load().catch(e => toast(errMsg(e), 'bad')); };
  $$('[data-fp]').forEach(b => b.onclick = () => go(...P[+b.dataset.fp]));
  onDate($('#fef'), (v) => go(v, v > st.to ? v : st.to));
  onDate($('#fet'), (v) => go(v < st.from ? v : st.from, v));
  $('#fex') && ($('#fex').onclick = () => exportMenu($('#fex'), 'payments', { title: t.nav.fees, from: st.from, to: st.to, query: 'only=fee', head: st.from === st.to ? dmy(st.from) : `${dmy(st.from)} – ${dmy(st.to)}` }));
  await Promise.all([load(), barCal($('#fcal'), st.cal, FEE_CAL)]);
  let tm;
  onLive = (d) => { if (d.type !== 'client' && d.type !== 'pay') return; clearTimeout(tm); tm = setTimeout(() => { if (!alive()) return; load().catch(() => {}); barCal($('#fcal'), st.cal, FEE_CAL).catch(() => {}); }, 400); };
}
async function barCal(box, cal, C = BAR_CAL) {
  if (!box) return;
  const [y, m] = cal.month.split('-').map(Number);
  const my = box._cs = (box._cs || 0) + 1, [d, rows] = await C.load(cal);
  if (!box.isConnected || my !== box._cs) return;
  const by = Object.fromEntries(d.days.map(x => [x.d, x]));
  const max = Math.max(1, ...d.days.map(x => x.total));
  const first = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7, dim = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const td = localToday(), mName = (i) => new Intl.DateTimeFormat(LOC[lang], { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2020, i, 15)));
  const years = []; for (let k = Math.max(2000, Math.min(2024, +d.first || 2024)); k <= +td.slice(0, 4); k++) years.push(k);
  const cells = [];
  for (let k = 0; k < first; k++) cells.push('<i></i>');
  for (let k = 1; k <= dim; k++) {
    const ds = `${cal.month}-${String(k).padStart(2, '0')}`, x = by[ds];
    cells.push(`<button class="dc ${ds === cal.sel ? 'sel' : ''} ${ds === td ? 'td' : ''} ${x ? 'has' : ''}" data-d="${ds}" ${ds > td ? 'disabled' : ''} style="${x ? `--a:${(0.18 + 0.62 * x.total / max).toFixed(2)}` : ''}"><small>${x ? din(x.total) : ''}</small><b>${k}</b></button>`);
  }
  const wd = [1, 2, 3, 4, 5, 6, 0].map(i => `<span>${t.days[i]}</span>`).join('');
  const dayTotal = rows.reduce((a, s) => a + C.sum(s), 0);
  box.innerHTML = `<div class="ch"><div><h3>${C.title()}</h3><small>${C.sub()}</small></div>
    <div class="calnav"><button class="b w sm" id="cpv">‹</button><select class="inp" id="cmo">${Array.from({ length: 12 }, (_, i) => `<option value="${i + 1}" ${i + 1 === m ? 'selected' : ''}>${mName(i)}</option>`).join('')}</select><select class="inp" id="cye">${years.map(v => `<option ${v === y ? 'selected' : ''}>${v}</option>`).join('')}</select><button class="b w sm" id="cnx" ${cal.month >= td.slice(0, 7) ? 'disabled' : ''}>›</button></div></div>
    <div class="calb"><div class="calg"><div class="calw">${wd}</div><div class="cald">${cells.join('')}</div>
      <div class="calt"><span>${t.bar.month.split(' ')[0]} · ${mName(m - 1)} ${y}</span><b>${din(d.total)} ${cu()}</b><small>${d.n} ${C.unit()}</small></div></div>
    <div class="cdl"><div class="cdh"><b>${C.day(dmy(cal.sel))}</b><span class="mono">${din(dayTotal)} ${cu()}</span></div>
      ${rows.length ? rows.map(C.row).join('') : `<div class="empty">${C.none()}</div>`}</div></div>`;
  const go = (mo) => { cal.month = mo; cal.sel = mo === td.slice(0, 7) ? td : `${mo}-01`; barCal(box, cal, C); };
  const shift = (k) => { const x = new Date(Date.UTC(y, m - 1 + k, 1)); go(x.toISOString().slice(0, 7)); };
  $('#cpv', box).onclick = () => shift(-1);
  $('#cnx', box).onclick = () => shift(1);
  const pick = () => { let mo = `${$('#cye', box).value}-${String($('#cmo', box).value).padStart(2, '0')}`; if (mo > td.slice(0, 7)) mo = td.slice(0, 7); go(mo); };
  $('#cmo', box).onchange = pick; $('#cye', box).onchange = pick;
  $$('.dc[data-d]', box).forEach(b => b.onclick = () => { cal.sel = b.dataset.d; barCal(box, cal, C); });
}
function payLbl(m) { return m === 'free' ? `<em class="frt">${L('Бесплатно', 'Besplatno', 'Free')}</em>` : m === 'card' ? t.reg.card2 : t.reg.cash; }
const buyerTx = (x) => { const n = [x.first_name, x.last_name].filter(Boolean).join(' ') || x.buyer; return n ? `<br><span class="mut">${esc(n)}</span>` : ''; };
function freeHtml(r) {
  if (!r.free?.length) return '';
  return `<h2>${L('Бесплатно', 'Besplatno', 'Free')} · ${r.freeQty} ${t.nt.pcs}</h2><table><thead><tr><th>${t.bar.name}</th><th class="r">${t.bar.pcs}</th><th>${L('Кому / за что', 'Kome / zašto', 'To whom / why')}</th></tr></thead><tbody>${r.free.map(x => `<tr><td>${esc(x.name)}</td><td class="r">${x.q}</td><td class="mut">${esc(x.notes || '—')}</td></tr>`).join('')}</tbody></table>`;
}
function freeSale(items, done, who = {}) {
  if (!items.length) return;
  const m = modal(`<div class="mh"><div><h2>${L('Бесплатно', 'Besplatno', 'Free')}</h2><small>${L('Без оплаты: остаток на складе уменьшится, в выручку не войдёт', 'Bez naplate: stanje se smanjuje, ne ulazi u prihod', 'No payment: stock goes down, not counted as revenue')}</small></div><button class="x" data-close>${ic('x')}</button></div>
    <div class="mb"><div class="frl">${items.map(x => `<div><b>${esc(x.p.name)}</b><span class="mono">×${x.qty}</span></div>`).join('')}</div>
      <label class="fld"><span>${L('За что бесплатно', 'Zašto besplatno', 'Why free')} <em class="req">${t.reg.req}</em></span><textarea class="inp" id="frn" maxlength="80" rows="2" placeholder="${esc(L('Например: угостили гостя, бонус за продление', 'Npr.: častili gosta, bonus za produženje', 'E.g. treat for a guest, renewal bonus'))}"></textarea></label>
      <div class="acts"><button class="b w" data-close>${L('Отмена', 'Otkaži', 'Cancel')}</button><button class="b o" id="frok">${ic('gift')}${L('Отдать бесплатно', 'Daj besplatno', 'Give for free')}</button></div></div>`, { cls: 'sm' });
  setTimeout(() => $('#frn', m)?.focus(), 30);
  $('#frn', m).oninput = () => $('#frn', m).classList.remove('err');
  $('#frok', m).onclick = async () => {
    if (!$('#frn', m).value.trim()) { $('#frn', m).classList.add('err'); $('#frn', m).focus(); toast(L('Напишите, за что бесплатно', 'Upišite zašto besplatno', 'Write why it is free'), 'bad'); return; }
    const b = $('#frok', m); b.disabled = true;
    try { await api('/api/admin/sales', { method: 'POST', body: { ...who, free: true, note: $('#frn', m).value, items: items.map(x => ({ id: x.p.id, qty: x.qty })) } }); toast(`${L('Бесплатно', 'Besplatno', 'Free')} · ${items.map(x => `${esc(x.p.name)} ×${x.qty}`).join(', ')}`, 'ok'); m.close(); done(); }
    catch (e) { toast(e.code === 'out_of_stock' && e.data?.product ? `${e.data.product}: ${t.bar.maxQ(e.data.stock)}` : errMsg(e), 'bad'); b.disabled = false; }
  };
}
function barReport(kind = 'menu') {
  const td = localToday(), ym = td.slice(0, 7);
  const prev = new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5) - 2, 1)).toISOString().slice(0, 7);
  const last = (mo) => `${mo}-${String(new Date(Date.UTC(+mo.slice(0, 4), +mo.slice(5), 0)).getUTCDate()).padStart(2, '0')}`;
  const P = [[t.bar.pr[0], td, td], [t.bar.pr[1], addDaysLocal(td, -1), addDaysLocal(td, -1)], [t.bar.pr[2], addDaysLocal(td, -6), td], [t.bar.pr[3], ym + '-01', td], [t.bar.pr[4], prev + '-01', last(prev)]];
  const m = modal(`<div class="mh"><div><h2>${t.bar.rep}</h2><small>${t.bar.repS}</small></div><button class="x" data-close>${ic('x')}</button></div>
    <div class="mb"><div class="xpr">${P.map(([n], i) => `<button class="b w sm ${i === 0 ? 'on' : ''}" data-xp="${i}">${n}</button>`).join('')}</div>
      <div class="grid-f"><label class="fld">${t.bar.from}<input class="inp" id="xf" type="date" max="${td}" value="${td}"></label><label class="fld">${t.bar.to}<input class="inp" id="xt" type="date" max="${td}" value="${td}"></label></div>
      <div id="xv" class="xv"></div>
      <div class="acts">${kind === 'pdf' ? `<button class="b fp big" id="xpd" style="margin-left:auto">${PDF_IC}${L('Скачать PDF', 'Preuzmi PDF', 'Download PDF')}</button>` : `<button class="b xsel big" id="xok" style="margin-left:auto">${PDF_IC}<span class="xl">${t.bar.repGo}</span><span class="xcr">${CARET}</span></button>`}</div></div>`, { cls: 'xmod' });
  const rng = () => { let f = $('#xf', m).value || td, to = $('#xt', m).value || td; if (f > to) [f, to] = [to, f]; return [f, to]; };
  let seq = 0;
  const show = async () => {
    const [f, to] = rng(), my = ++seq, box = $('#xv', m);
    box.innerHTML = `<div class="empty">…</div>`;
    try {
      const r = await api(`/api/admin/report/bar?from=${f}&to=${to}`);
      if (my !== seq || !box.isConnected) return;
      const per = f === to ? dmy(f) : `${dmy(f)} – ${dmy(to)}`;
      box.innerHTML = `<div class="xsum"><div><small>${t.bar.period}</small><b>${per}</b></div><div><small>${t.bar.total}</small><b>${din(r.total)} ${cu()}</b></div><div><small>${t.bar.pcs}</small><b>${r.qty}</b></div></div>
        ${r.items.length ? `<div class="xt"><div class="xr xh"><span>${t.bar.name}</span><span>${t.bar.qty}</span><span>${t.bar.sumT}</span></div>${r.items.map(x => `<div class="xr"><span>${esc(x.name)}</span><span class="mono">${x.q}</span><b class="mono">${din(x.s)} ${cu()}</b></div>`).join('')}</div>
        ${r.free?.length ? `<div class="xfr">${ic('gift')}<span><b>${L('Бесплатно', 'Besplatno', 'Free')} · ${r.freeQty} ${t.nt.pcs}</b><small>${r.free.map(x => `${esc(x.name)} ×${x.q}`).join(', ')}</small></span></div>` : ''}<details class="xd"><summary>${t.bar.allSales} (${r.sales.length})</summary>${r.sales.map(x => `<div class="xr xs"><span class="mono muted">${f === to ? '' : dmy(x.created_at.slice(0, 10)).slice(0, 5) + ' '}${hm(x.created_at)}</span><span>${esc(x.items || '')}<small>${payLbl(x.method)} · ${esc(x.admin_name || '')}</small></span><b class="mono">${din(x.total)}</b></div>`).join('')}</details>` : `<div class="empty">${t.bar.noSales}</div>`}`;
    } catch (e) { if (my === seq) box.innerHTML = `<div class="empty">${esc(errMsg(e))}</div>`; }
  };
  $$('[data-xp]', m).forEach(b => b.onclick = () => { const x = P[+b.dataset.xp]; $('#xf', m).value = x[1]; $('#xt', m).value = x[2]; $$('[data-xp]', m).forEach(o => o.classList.toggle('on', o === b)); show(); });
  ['#xf', '#xt'].forEach(sel => $(sel, m).onchange = () => { $$('[data-xp]', m).forEach(o => o.classList.remove('on')); show(); });
  if ($('#xok', m)) $('#xok', m).onclick = () => { const [f, to] = rng(); exportMenu($('#xok', m), 'bar', { title: L('Мини-бар', 'Mini-bar', 'Mini bar'), from: f, to, head: f === to ? dmy(f) : `${dmy(f)} – ${dmy(to)}` }); };
  if ($('#xpd', m)) $('#xpd', m).onclick = () => { const [f, to] = rng(); barPdfFull(f, to); };
  show();
}
async function barPdf(f, to) {
  let r;
  try { r = await api(`/api/admin/report/bar?from=${f}&to=${to}`); } catch (e) { toast(errMsg(e), 'bad'); return; }
  const P = t.bar.P, one = r.from === r.to, per = one ? dmy(r.from) : `${dmy(r.from)} – ${dmy(r.to)}`;
  const now = new Date(), stamp = `${dmy(localToday())} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const day = one ? new Intl.DateTimeFormat(LOC[lang], { weekday: 'long', timeZone: 'UTC' }).format(new Date(r.from + 'T12:00:00Z')) : '';
  const css = `@page{size:A4;margin:14mm}*{box-sizing:border-box;margin:0;padding:0}body{font:11.5px/1.4 -apple-system,'Segoe UI',Roboto,Arial,sans-serif;color:#111}
    .hd{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2.5px solid #111;padding-bottom:4mm}
    h1{font-size:24px;line-height:1;text-transform:uppercase;letter-spacing:.01em}.dt{text-align:right}.dt b{display:block;font-size:18px}.dt small{color:#666;font-size:12px}
    .meta{display:grid;grid-template-columns:repeat(2,1fr);border-bottom:1px solid #ccc}.meta div{padding:2.5mm 0}.meta div+div{padding-left:4mm;border-left:1px solid #e3e3e3}
    small.l{display:block;font-size:9.5px;color:#777;text-transform:uppercase;letter-spacing:.07em;margin-bottom:.5mm}.meta b{font-size:12.5px}
    .tot{display:grid;grid-template-columns:1fr 1fr;gap:3mm;margin:4mm 0 5mm}.tot div{border:1.5px solid #111;border-radius:2.5mm;padding:2.5mm 4mm;display:flex;justify-content:space-between;align-items:baseline}
    .tot div:first-child{background:#111;color:#fff}.tot div:first-child small.l{color:#bbb}.tot b{font-size:19px}
    h2{font-size:11.5px;text-transform:uppercase;letter-spacing:.06em;margin:0 0 1.5mm}
    table{width:100%;border-collapse:collapse;margin-bottom:5mm}th{text-align:left;font-size:9.5px;text-transform:uppercase;letter-spacing:.05em;color:#666;border-bottom:1.5px solid #111;padding:1.4mm 2mm}
    td{padding:1.4mm 2mm;border-bottom:1px solid #e6e6e6;vertical-align:top}tbody tr:nth-child(even) td{background:#fafaf8}
    .r{text-align:right;white-space:nowrap}tfoot td{font-weight:800;border-top:1.5px solid #111;border-bottom:0;background:none}.mut{color:#777}.low{color:#c62828;font-weight:700}
    .ft{font-size:9px;color:#999;text-align:right;margin-top:2mm}`;
  const rows = r.items.map(x => `<tr><td>${esc(x.name)}</td><td class="r">${x.q}</td><td class="r">${din(x.s)} ${cu()}</td><td class="r ${x.stock <= x.min_stock ? 'low' : ''}">${x.active ? x.stock : '—'}</td></tr>`).join('');
  const sales = r.sales.map(x => `<tr><td class="mut">${one ? '' : dmy(x.created_at.slice(0, 10)).slice(0, 5) + ' '}${hm(x.created_at)}</td><td>${esc(x.items || '')}${buyerTx(x)}</td><td>${esc(x.admin_name || '')}</td><td class="r">${din(x.total)} ${cu()}</td></tr>`).join('');
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${P.title} · ${per}</title><style>${css}</style></head><body>
    <div class="hd"><h1>${P.title}</h1><div class="dt"><b>${per}</b>${day ? `<small>${day}</small>` : ''}</div></div>
    <div class="meta"><div><small class="l">${P.admin}</small><b>${esc(S.me.name)}</b></div><div><small class="l">${P.made}</small><b>${stamp}</b></div></div>
    <div class="tot"><div><small class="l">${t.bar.total}</small><b>${din(r.total)} ${cu()}</b></div><div><small class="l">${t.bar.pcs}</small><b>${r.qty}</b></div></div>
    <h2>${P.byItem}</h2><table><thead><tr><th>${t.bar.name}</th><th class="r">${t.bar.pcs}</th><th class="r">${t.bar.sumT}</th><th class="r">${P.stock}</th></tr></thead><tbody>${rows || `<tr><td colspan="4" class="mut">${t.bar.noSales}</td></tr>`}</tbody>
      <tfoot><tr><td>${t.bar.total}</td><td class="r">${r.qty}</td><td class="r">${din(r.total)} ${cu()}</td><td></td></tr></tfoot></table>
    ${freeHtml(r)}${r.sales.length ? `<h2>${t.bar.allSales} · ${r.sales.length}</h2><table><thead><tr><th style="width:${one ? 16 : 26}mm">${P.time}</th><th>${t.bar.name}</th><th>${P.admin}</th><th class="r">${t.bar.sumT}</th></tr></thead><tbody>${sales}</tbody></table>` : ''}
    <div class="ft">${stamp}</div></body></html>`;
  const fr = document.createElement('iframe');
  fr.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
  document.body.appendChild(fr);
  const doc = fr.contentDocument; doc.open(); doc.write(html); doc.close();
  setTimeout(() => { fr.contentWindow.focus(); fr.contentWindow.print(); setTimeout(() => fr.remove(), 60000); }, 150);
}
async function barPdfFull(f, to) {
  let r;
  try { r = await api(`/api/admin/report/bar?from=${f}&to=${to}`); } catch (e) { toast(errMsg(e), 'bad'); return; }
  const P = t.bar.PF, per = r.from === r.to ? dmy(r.from) : `${dmy(r.from)} – ${dmy(r.to)}`;
  const now = new Date(), stamp = `${dmy(localToday())} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const day = r.from === r.to ? new Intl.DateTimeFormat(LOC[lang], { weekday: 'long', timeZone: 'UTC' }).format(new Date(r.from + 'T12:00:00Z')) : '';
  const css = `@page{size:A4;margin:16mm}*{box-sizing:border-box;margin:0;padding:0}body{font:13px/1.45 -apple-system,'Segoe UI',Roboto,Arial,sans-serif;color:#111}
    .cover{height:258mm;display:flex;flex-direction:column;justify-content:space-between;page-break-after:always;border:2px solid #111;border-radius:6mm;padding:16mm}
    .cover img{width:42mm}.cover .k{font-size:12px;letter-spacing:.18em;text-transform:uppercase;color:#ff5a1f;font-weight:800}
    .cover h1{font-size:32px;line-height:1.1;text-transform:uppercase;margin:6mm 0 4mm;letter-spacing:-.01em}.cover .per{font-size:24px;font-weight:700}.cover .dw{font-size:15px;color:#555;margin-top:1mm}
    .cover .bar{height:3mm;background:linear-gradient(90deg,#ff5a1f,#ffb21f);border-radius:2mm;margin:10mm 0}
    .meta{display:grid;grid-template-columns:1fr 1fr;gap:5mm}.meta div{border-top:1px solid #ddd;padding-top:2.5mm}.meta small{display:block;color:#777;font-size:11px;text-transform:uppercase;letter-spacing:.08em}.meta b{font-size:15px}
    .tot{display:grid;grid-template-columns:2fr 1fr 1fr;gap:4mm;margin-top:8mm}.tot div{background:#111;color:#fff;border-radius:4mm;padding:5mm}.tot div:not(:first-child){background:#f3f3f0;color:#111}.tot small{display:block;font-size:11px;opacity:.7;text-transform:uppercase;letter-spacing:.06em}.tot b{font-size:24px}
    h2{font-size:17px;text-transform:uppercase;margin:0 0 3mm;letter-spacing:.02em}h2+table{margin-bottom:8mm}
    table{width:100%;border-collapse:collapse}th{text-align:left;font-size:11px;text-transform:uppercase;color:#777;border-bottom:2px solid #111;padding:2mm}td{padding:2mm;border-bottom:1px solid #e6e6e6;vertical-align:top}
    .r{text-align:right;white-space:nowrap}tfoot td{font-weight:800;border-top:2px solid #111;border-bottom:0}.mut{color:#777}
    .sig{display:grid;grid-template-columns:1fr 1fr;gap:20mm;margin-top:16mm}.sig div{border-top:1px solid #111;padding-top:2mm;font-size:11px;color:#555}
    .ft{margin-top:8mm;font-size:10px;color:#999;text-align:center}`;
  const rows = r.items.map(x => `<tr><td>${esc(x.name)}</td><td class="r">${x.q}</td><td class="r">${din(x.s)} ${cu()}</td></tr>`).join('');
  const sales = r.sales.map(x => `<tr><td class="mut">${r.from === r.to ? '' : dmy(x.created_at.slice(0, 10)) + ' '}${hm(x.created_at)}</td><td>${esc(x.items || '')}${buyerTx(x)}</td><td>${payLbl(x.method)}</td><td>${esc(x.admin_name || '')}</td><td class="r">${din(x.total)} ${cu()}</td></tr>`).join('');
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>X-GYM · ${P.title} · ${per}</title><style>${css}</style></head><body>
    <section class="cover"><div><img src="${location.origin}/shared/xgym-emblem-black.svg" alt="X-GYM"><div class="bar"></div><div class="k">X-GYM · Mini-bar</div><h1>${P.title}</h1><div class="per">${per}</div>${day ? `<div class="dw">${day}</div>` : ''}
      <div class="tot"><div><small>${t.bar.total}</small><b>${din(r.total)} ${cu()}</b></div><div><small>${t.bar.pcs}</small><b>${r.qty}</b></div></div></div>
      <div class="meta"><div><small>${P.admin}</small><b>${esc(S.me.name)}</b></div><div><small>${P.made}</small><b>${stamp}</b></div><div><small>${P.gym}</small><b>X-GYM · Tozin sokak 8, Novi Sad</b></div><div><small>${t.bar.period}</small><b>${per}</b></div></div></section>
    <section><h2>${P.byItem}</h2><table><thead><tr><th>${t.bar.name}</th><th class="r">${t.bar.qty}</th><th class="r">${t.bar.sumT}</th></tr></thead><tbody>${rows || `<tr><td colspan="3" class="mut">${t.bar.noSales}</td></tr>`}</tbody>
      <tfoot><tr><td>${t.bar.total}</td><td class="r">${r.qty}</td><td class="r">${din(r.total)} ${cu()}</td></tr></tfoot></table>
      ${freeHtml(r)}${r.sales.length ? `<h2>${t.bar.allSales} · ${r.sales.length}</h2><table><thead><tr><th>${P.time}</th><th>${t.bar.name}</th><th>${P.pay}</th><th>${P.admin}</th><th class="r">${t.bar.sumT}</th></tr></thead><tbody>${sales}</tbody></table>` : ''}
      <div class="sig"><div>${P.handed}</div><div>${P.taken}</div></div><div class="ft">X-GYM · ${P.title} · ${per} · ${stamp}</div></section></body></html>`;
  const fr = document.createElement('iframe');
  fr.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
  document.body.appendChild(fr);
  const doc = fr.contentDocument; doc.open(); doc.write(html); doc.close();
  const go = () => { fr.contentWindow.focus(); fr.contentWindow.print(); setTimeout(() => fr.remove(), 60000); };
  const im = doc.images[0];
  if (im && !im.complete) { im.onload = im.onerror = go; setTimeout(() => { if (fr.isConnected && !im.complete) go(); }, 3000); } else go();
}
function productModal(p, done) {
  const m = modal(`<div class="mh"><div><h2>${p ? esc(p.name) : t.bar.add}</h2></div><button class="x" data-close>${ic('x')}</button></div>
    <div class="mb"><label class="fld">${t.bar.name}<input class="inp" id="pn" value="${esc(p?.name || '')}"></label>
      <div class="grid-f"><label class="fld">${t.bar.price}<input class="inp" id="pp" type="number" value="${p?.price ?? ''}"></label>
      ${p ? '' : `<label class="fld">${t.bar.qty}<input class="inp" id="ps" type="number" value="0"></label>`}<label class="fld">${t.bar.min}<input class="inp" id="pm" type="number" value="${p?.min_stock ?? 5}"></label></div>
      <div class="acts">${p ? `<button class="b r" id="pd">${ic('trash')}${t.bar.delete}</button>` : ''}<button class="b k big" id="pok" style="margin-left:auto">${ic('check')}${t.bar.save}</button></div></div>`);
  $('#pok', m).onclick = async () => {
    const body = { name: $('#pn', m).value, price: +$('#pp', m).value, min_stock: +$('#pm', m).value, stock: +($('#ps', m)?.value || 0) };
    try { await api(p ? `/api/admin/products/${p.id}` : '/api/admin/products', { method: p ? 'PUT' : 'POST', body }); m.close(); done(); } catch (e) { toast(errMsg(e), 'bad'); }
  };
  $('#pd', m) && ($('#pd', m).onclick = async () => { await api(`/api/admin/products/${p.id}`, { method: 'DELETE' }); m.close(); done(); });
}

async function pageStats(main, alive) {
  const [d, lay] = await Promise.all([api('/api/admin/stats'), api('/api/admin/stats-layout').catch(() => ({ hidden: [] }))]);
  if (!alive()) return;
  S.statsLay = lay;
  const hid = new Set(lay.hidden || []), on = (k) => !hid.has(k);
  const cur = d.months[d.months.length - 1];
  const maxDay = Math.max(...d.per_day.map(x => x.n), 1);
  const kpis = [['k_rev', `<div class="kpi bk"><div class="k">${t.stt.mrev}</div><div class="v">${din(cur.fees + cur.bar)}<small>${cu()}</small></div><div class="d">${t.stt.fees} ${din(cur.fees)} · ${t.stt.bar} ${din(cur.bar)}</div></div>`], ['k_act', `<div class="kpi lm"><div class="k">${t.stt.active}</div><div class="v">${d.active}</div><div class="d">${t.stt.expiring}: ${d.expiring.length}</div></div>`], ['k_new', `<div class="kpi"><div class="k">${t.stt.newc}</div><div class="v">${cur.new_clients}</div></div>`], ['k_avg', `<div class="kpi"><div class="k">${t.stt.avg}</div><div class="v">${dur(d.avg_minutes)}</div></div>`]].filter(([k]) => on(k)).map(x => x[1]);
  const left = [on('rev') ? `<div class="cardw" id="revc"></div>` : '', on('cat') ? `<div class="cardw" id="catc"></div>` : '', on('att') ? `<div class="cardw"><div class="ch"><h3>${t.stt.perDay}</h3><small>${d.per_day.reduce((s, x) => s + x.n, 0)}</small></div>
          <div class="spk">${d.per_day.map(x => { const wd = new Date(x.d + 'T12:00:00Z').getUTCDay(), h = x.n / maxDay * 100; return `<div class="sd ${wd === 0 || wd === 6 ? 'we' : ''} ${x.d === localToday() ? 't' : ''}" title="${dmy(x.d)} · ${x.n}"><div class="sb"><i class="${h < 24 ? 'lo' : ''}" style="height:${Math.max(h, x.n ? 4 : 0)}%">${x.n ? `<b>${x.n}</b>` : ''}</i></div><small>${+x.d.slice(8)}</small></div>`; }).join('')}</div>
          <div class="lg"><span><i style="background:#111"></i>${t.stt.wdays}</span><span><i style="background:#b9b9b2"></i>${t.stt.wends}</span><span style="margin-left:auto">${t.stt.avgD}: <b>${(d.per_day.reduce((s, x) => s + x.n, 0) / Math.max(1, d.per_day.length)).toFixed(1).replace('.', lang === 'en' ? '.' : ',')}</b></span></div></div>` : ''].filter(Boolean);
  const right = [on('bdays') ? `<div class="cardw tbl"><button type="button" class="ch stog" data-tog="bd"><span class="stt">${ic('gift')}<h3>${t.stt.bdays}</h3><span class="stc">${d.birthdays.length}</span></span>${ic('down', 'ic stv')}</button><div class="stl" data-tl="bd" hidden>${d.birthdays.length ? bdGroups(d.birthdays, b => `<a class="tr" href="#/client/${b.id}" style="grid-template-columns:minmax(0,1fr) auto;min-height:48px"><span class="who"><span class="av ${b.in_days === 0 ? 'o' : ''}">${esc(initials(b.first_name + ' ' + (b.last_name || '')))}</span><span><b>${esc(b.first_name)} ${esc(b.last_name || '')}</b><small>${t.stt.years(b.age)} · ${esc(b.phone)}</small></span></span><span class="pill ${b.in_days === 0 ? 'bad' : ''}" style="${b.in_days ? 'background:var(--pill0);color:var(--lm)' : ''}">${b.in_days === 0 ? t.stt.today : t.stt.inDays(b.in_days)}</span></a>`, b => b.in_days) : '<div class="empty">—</div>'}</div></div>` : '', on('exp') ? `<div class="cardw tbl"><button type="button" class="ch stog" data-tog="ex"><span class="stt">${ic('clock')}<h3>${t.stt.expiring}</h3><span class="stc">${d.expiring.length}</span></span>${ic('down', 'ic stv')}</button><div class="stl" data-tl="ex" hidden>${d.expiring.map(c => `<a class="tr" href="#/client/${c.id}" style="grid-template-columns:minmax(0,1fr) auto;min-height:46px"><span><b>${esc(c.first_name)} ${esc(c.last_name || '')}</b> <span class="muted">· ${esc(c.phone)}</span></span><span class="pill warn">${dmy(c.end_date)}</span></a>`).join('') || '<div class="empty">—</div>'}</div></div>` : '', on('top') ? `<div class="cardw tbl"><div class="ch"><h3>${t.stt.top}</h3></div>${d.top_products.map(p => `<div class="tr" style="grid-template-columns:minmax(0,1fr) 50px 80px;min-height:44px"><b>${esc(p.name)}</b><span class="mono muted">×${p.q}</span><span class="mono" style="text-align:right">${din(p.s)}</span></div>`).join('') || '<div class="empty">—</div>'}</div>` : ''].filter(Boolean);
  main.innerHTML = `<div class="ph1"><h1><small>${t.stt.sub}</small>${t.stt.title}</h1><div class="acts">${can('export') ? `<a class="b w sm" href="#/settings" id="s_rep">${ic('down')}${L('Отчёты Excel и PDF', 'Izveštaji Excel i PDF', 'Excel and PDF reports')}</a>` : ''}${can('settings') ? `<a class="b w sm" href="#/settings" data-tt="${esc(L('Какие блоки показывать на этой странице', 'Koje blokove prikazati na ovoj strani', 'Which blocks to show on this page'))}">${ic('gear')}${L('Настроить', 'Podesi', 'Customize')}</a>` : ''}</div></div>
    ${kpis.length ? `<div class="kp">${kpis.join('')}</div>` : ''}
    ${left.length || right.length ? `<div class="${left.length && right.length ? 'g12' : ''}">
      ${left.length ? `<div style="display:flex;flex-direction:column;gap:16px;min-width:0">${left.join('')}</div>` : ''}
      ${right.length ? `<div style="display:flex;flex-direction:column;gap:16px;min-width:0">${right.join('')}</div>` : ''}</div>` : `<div class="empty">${L('Все блоки статистики скрыты в настройках', 'Svi blokovi statistike su skriveni u podešavanjima', 'All statistics blocks are hidden in settings')}</div>`}`;
  const so = S.stOpen || (S.stOpen = {});
  $$('[data-tog]', main).forEach(b => { const l = $(`[data-tl="${b.dataset.tog}"]`, main); const set = () => { l.hidden = !so[b.dataset.tog]; b.classList.toggle('on', !!so[b.dataset.tog]); }; set(); b.onclick = () => { so[b.dataset.tog] = !so[b.dataset.tog]; set(); }; });
  $('#s_rep') && ($('#s_rep').onclick = () => { S.toRep = true; });
  if (on('rev')) revChart($('#revc'), d);
  if (on('cat')) catChart($('#catc'), d);
}
const kfmt = (v) => { const x = eurOn() ? v / S.cur.rate : v; return x >= 1000 ? Math.round(x / 1000) + 'k' : x >= 1 ? String(Math.round(x)) : ''; };
const RV_IC = { bars: '<path d="M5 20v-7M12 20V5M19 20v-11"/>', combo: '<path d="M5 20v-5M12 20v-8M19 20v-6"/><path d="M3 9l6-4 5 3 7-5"/>', area: '<path d="M3 18l5-6 5 3 8-10v15H3z"/>', fall: '<path d="M3 20h4v-8H3zM10 12h4V7h-4zM17 7h4v5h-4z"/>', donut: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3.5"/><path d="M12 3.5v5M15 14l4.5 3.5"/>', flow: '<path d="M3 5c9 0 9 6 18 6M3 19c9 0 9-6 18-6M3 12h18"/>' };
const rvIc = (k) => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${RV_IC[k]}</svg>`;
function revDialog(p0, at0) {
  const dlg = modal('<div class="rvw" id="rvw"><div class="empty" style="padding:80px 0">…</div></div>', { cls: 'rvm' });
  const box = $('#rvw', dlg), up = [];
  let p = p0, at = at0, d = null, seq = 0, sh = null, tab = 'ev', all = false;
  const CH = [['bars', L('Столбцы', 'Stubići', 'Bars')], ['combo', L('Столбцы и среднее', 'Stubići i prosek', 'Bars and average')], ['area', L('Накопление', 'Kumulativno', 'Running total')], ['fall', L('Водопад', 'Vodopad', 'Waterfall')], ['donut', L('Доли', 'Udeli', 'Shares')], ['flow', L('Потоки', 'Tokovi', 'Flows')]];
  let ch = CH.some(x => x[0] === localStorage.xg_rv_ch) ? localStorage.xg_rv_ch : 'bars', by = localStorage.xg_rv_by === 'sh' ? 'sh' : 'k';
  const keep = (k, v) => { try { localStorage[k] = v; } catch {} };
  const shN = (n) => n ? `${L('Смена', 'Smena', 'Shift')} ${n}` : L('Смена не отмечена', 'Bez smene', 'No shift');
  const shC = (n) => n ? `var(--rs${Math.min(n, 3)})` : 'var(--rs0)';
  const TN = { renew: L('Продления', 'Produženja', 'Renewals'), new: L('Новые клиенты', 'Novi članovi', 'New members'), guest: L('Гости', 'Gosti', 'Guests'), bar: L('Мини-бар', 'Mini-bar', 'Mini-bar'), back: L('Вернули долги', 'Vraćeni dugovi', 'Debts paid back') };
  const TC = { renew: 'var(--rg)', new: 'var(--rg2)', guest: 'var(--rg3)', bar: 'var(--rb)', back: 'var(--rk)' };
  const GN = [['gym', L('Зал', 'Teretana', 'Gym'), 'var(--rg)'], ['bar', TN.bar, 'var(--rb)'], ['back', TN.back, 'var(--rk)']];
  const cap = (s) => s[0].toUpperCase() + s.slice(1);
  const fD = (x, o) => new Intl.DateTimeFormat(LOC[lang], { timeZone: 'UTC', ...o }).format(new Date(x + 'T12:00:00Z'));
  const title = () => d.p === 'm' ? cap(fD(d.from, { month: 'long', year: 'numeric' }).replace(/\s*г\.$/, '')) : d.p === 'w' ? `${L('Неделя', 'Nedelja', 'Week')} ${dmy(d.from).slice(0, 5)} – ${dmy(d.last)}` : `${cap(fD(d.from, { weekday: 'long' }))}, ${dmy(d.from)}`;
  const kLab = (k) => d.p === 'd' ? `${+k}:00` : d.p === 'w' ? `${fD(k, { weekday: 'short' })} ${+k.slice(8)}` : String(+k.slice(8));
  const kFull = (k) => d.p === 'd' ? `${k}:00 – ${k}:59` : `${cap(fD(k, { weekday: 'long' }))}, ${dmy(k)}`;
  const parts = () => by === 'sh' ? d.shifts.map(x => ({ k: x.n, n: shN(x.n), c: shC(x.n), v: (s) => s.sh[x.n] || 0, tot: x.got })) : GN.map(([k, n, c]) => ({ k, n, c, v: (s) => s[k], tot: d[k] }));
  const load = async () => {
    const my = ++seq; box.classList.add('ld');
    let r; try { r = await api(`/api/admin/revenue?p=${p}&at=${at}`); } catch (e) { box.classList.remove('ld'); toast(errMsg(e), 'bad'); return; }
    if (my !== seq || !dlg.isConnected) return;
    d = r; sh = null; all = false; box.classList.remove('ld'); draw();
  };
  const go = (np, nat) => { p = np; at = nat; load(); };
  const draw = () => {
    const old = d.back_old, tl = (c, k, v, s) => `<div class="rvt ${c}"><small>${k}</small><b>${din(v)} <i>${cu()}</i></b><span>${s}</span></div>`;
    const prevAt = addDaysLocal(d.from, -1), nextAt = addDaysLocal(d.last, 1);
    box.innerHTML = `<div class="mh"><div class="rvh">${up.length ? `<button type="button" class="b w sm" id="rvup">‹ ${esc(up[up.length - 1].t)}</button>` : ''}<h2>${esc(title())}</h2><div class="dcnav"><button type="button" class="b w sm" id="rvp" ${prevAt < d.min ? 'disabled' : ''} aria-label="prev">‹</button><button type="button" class="b w sm" id="rvn" ${nextAt > d.today ? 'disabled' : ''} aria-label="next">›</button></div></div><button class="x" data-close>${ic('x')}</button></div>
      <div class="mb"><div class="rvts">
        ${tl('mn', L('Получено денег', 'Primljeno novca', 'Money received'), d.got, `${L('нал.', 'got.', 'cash')} ${din(d.cash)} · ${L('карта', 'kartica', 'card')} ${din(d.card)}`)}
        ${tl('', L('Продано', 'Prodato', 'Sold'), d.sold, L('по полной цене', 'po punoj ceni', 'at full price'))}
        ${tl('rd', L('Взяли в долг', 'Uzeto na dug', 'Taken on credit'), d.took, d.took ? `${L('ещё не вернули', 'još nije vraćeno', 'not returned yet')} ${din(d.took_left)}` : L('никто не брал', 'niko nije uzeo', 'nobody did'))}
        ${tl('bl', TN.back, d.back, d.back ? (old === d.back ? L('всё — старые долги', 'sve su stari dugovi', 'all are old debts') : !old ? L('взятые в этом же периоде', 'uzeti u istom periodu', 'taken in the same period') : `${L('из них старые', 'od toga stari', 'of which old')} ${din(old)}`) : '—')}</div>
      <div class="rvc"><div class="rvsw" role="tablist">${CH.map(([k, n]) => `<button type="button" role="tab" data-ch="${k}" class="${k === ch ? 'on' : ''}" aria-selected="${k === ch}">${rvIc(k)}<span>${n}</span></button>`).join('')}</div>
        <div class="rvby"><small id="rvd"></small><div class="segl sm" id="rvb">${[['k', L('По видам', 'Po vrstama', 'By type')], ['sh', L('По сменам', 'Po smenama', 'By shift')]].map(([k, n]) => `<button type="button" data-by="${k}" class="${k === by ? 'on' : ''}">${n}</button>`).join('')}</div></div>
        <div class="rvg" id="rvg"></div><div class="rvl" id="rvl"></div></div>
      ${d.shifts.length ? `<div class="mdh"><h3>${L('Смены', 'Smene', 'Shifts')}</h3><span>${L('нажмите на смену — список ниже покажет только её', 'kliknite na smenu — spisak ispod prikazuje samo nju', 'click a shift to filter the list below')}</span></div>
      <div class="rvs">${d.shifts.map(x => `<button type="button" class="rvsh" data-sh="${x.n}"><span class="rvsn"><i style="background:${shC(x.n)}"></i><b>${shN(x.n)}</b>${d.p === 'd' && (x.start || x.end) ? `<small>${x.start ? hm(x.start) : '…'} – ${x.end ? hm(x.end) : L('сейчас', 'sada', 'now')}</small>` : ''}<strong>${din(x.got)} <i>${cu()}</i></strong></span>
        <span class="rvsb">${x.got ? GN.map(([k, , c]) => x[k] ? `<i style="flex:${x[k]};background:${c}"></i>` : '').join('') : ''}</span>
        <span class="rvsk">${GN.map(([k, n, c]) => `<span><i style="background:${c}"></i>${n}<b>${din(x[k])}</b></span>`).join('')}<span>${L('Наличные', 'Gotovina', 'Cash')}<b>${din(x.cash)}</b></span><span>${L('Карта', 'Kartica', 'Card')}<b>${din(x.card)}</b></span>${x.took ? `<span class="rd">${L('Отдано в долг', 'Dato na dug', 'Given on credit')}<b>${din(x.took)}</b></span>` : ''}</span>
        <span class="rvsw2">${x.who.map(w => `<span>${esc(w.name)} <b>${din(w.s)}</b></span>`).join('') || esc(x.opener || '—')}</span></button>`).join('')}</div>` : ''}
      <div id="rvx"></div></div>`;
    $('[data-close]', box).onclick = dlg.close;
    $('#rvp', box).onclick = () => go(d.p, prevAt);
    $('#rvn', box).onclick = () => go(d.p, nextAt);
    $('#rvup', box) && ($('#rvup', box).onclick = () => { const x = up.pop(); go(x.p, x.at); });
    $$('[data-ch]', box).forEach(b => b.onclick = () => { if (ch === b.dataset.ch) return; ch = b.dataset.ch; keep('xg_rv_ch', ch); $$('[data-ch]', box).forEach(o => { o.classList.toggle('on', o === b); o.setAttribute('aria-selected', o === b); }); swap(); });
    $$('[data-by]', box).forEach(b => b.onclick = () => { if (by === b.dataset.by) return; by = b.dataset.by; keep('xg_rv_by', by); $$('[data-by]', box).forEach(o => o.classList.toggle('on', o === b)); swap(); });
    $$('[data-sh]', box).forEach(b => b.onclick = () => { const n = +b.dataset.sh; sh = sh === n ? null : n; all = false; $$('[data-sh]', box).forEach(o => o.classList.toggle('on', +o.dataset.sh === sh)); lists(); });
    chart(); lists();
  };
  let tmr = 0;
  const swap = () => { const g = $('#rvg', box); g.classList.add('out'); clearTimeout(tmr); tmr = setTimeout(() => { g.classList.remove('out'); chart(); }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 170); };
  const chart = (still) => {
    const g = $('#rvg', box); if (!g) return;
    const W = Math.max(280, Math.round(g.clientWidth)), H = W < 520 ? 250 : 300, TXT = { bars: L('Сколько денег пришло', 'Koliko je novca stiglo', 'How much money came in'), combo: L('Линия — средняя выручка с начала периода', 'Linija je prosek od početka perioda', 'The line is the average since the start of the period'), area: L('Как росла сумма с начала периода', 'Kako je iznos rastao od početka perioda', 'How the total grew since the start of the period'), fall: L('Из чего сложились полученные деньги', 'Od čega se sastoji primljeni novac', 'What the received money is made of'), donut: L('Что принесло больше всего', 'Šta je donelo najviše', 'What brought the most'), flow: L('За что платили → в какую смену → чем', 'Za šta → u kojoj smeni → kako', 'What for → which shift → how paid') };
    $('#rvd', box).textContent = TXT[ch];
    $('#rvb', box).style.visibility = ch === 'fall' || ch === 'flow' ? 'hidden' : '';
    const ps = parts().filter(x => x.tot > 0), S0 = d.series, lg = $('#rvl', box);
    lg.innerHTML = '';
    g.classList.toggle('still', !!still);
    if (!d.got && ch !== 'fall' || !d.got && !d.sold) { g.innerHTML = `<div class="empty" style="padding:70px 0">${L('За этот период оплат не было', 'U ovom periodu nije bilo uplata', 'No payments in this period')}</div>`; return; }
    const m = { l: W < 520 ? 34 : 44, r: 8, t: 16, b: 26 }, iw = W - m.l - m.r, ih = H - m.t - m.b;
    const nice = (v) => { const r = 10 ** Math.floor(Math.log10(Math.max(v, 1))); return [1, 1.2, 1.6, 2, 2.4, 3, 4, 5, 6, 8, 10].map(k => k * r).find(k => k >= v); };
    const grid = (mx, y) => [0, .25, .5, .75, 1].map(k => `<line x1="${m.l}" x2="${W - m.r}" y1="${y(mx * k)}" y2="${y(mx * k)}" class="gl ${k ? '' : 'z'}"/><text x="${m.l - 7}" y="${y(mx * k) + 4}" text-anchor="end">${axF(mx * k)}</text>`).join('');
    const axF = (v) => { const x = eurOn() ? v / S.cur.rate : v, f = (n, q) => String(+n.toFixed(q)).replace('.', lang === 'en' ? '.' : ','); return x >= 1000 ? f(x / 1000, x >= 1e5 ? 0 : x >= 1e4 ? 1 : 2) + 'k' : f(x, 0); };
    const legend = (l, line) => { lg.innerHTML = l.map(x => `<span><i style="background:${x.c}"></i>${esc(x.n)} <b>${din(x.tot)}</b></span>`).join('') + (line ? `<span><i class="ln"></i>${line}</span>` : ''); };
    const tipT = (s) => `<b>${esc(kFull(s.k))}</b>${ps.map(x => x.v(s) ? `<span><i style="background:${x.c}"></i>${esc(x.n)}<em>${din(x.v(s))}</em></span>` : '').join('')}<span class="tt">${L('Всего', 'Ukupno', 'Total')}<em>${din(s.got)} ${cu()}</em></span>`;
    const tips = [];
    let svg = '';
    const N = S0.length, step = iw / N, cx = (i) => m.l + step * (i + .5), every = Math.ceil((d.p === 'm' ? 24 : 44) / step);
    const xl = () => S0.map((s, i) => i % every ? '' : `<text x="${cx(i)}" y="${H - 7}" text-anchor="middle">${esc(kLab(s.k))}</text>`).join('');
    const hits = (f) => S0.map((s, i) => { tips.push([cx(i), f(s, i), tipT(s)]); return `<rect class="hit ${d.p !== 'd' && s.got ? 'go' : ''}" data-t="${tips.length - 1}" data-day="${d.p !== 'd' && s.got ? s.k : ''}" x="${m.l + step * i}" y="${m.t}" width="${step}" height="${ih}"/>`; }).join('');
    const sz = `viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"`;
    if (ch === 'bars' || ch === 'combo') {
      const mx = nice(Math.max(...S0.map(s => s.got))), y = (v) => m.t + ih - v / mx * ih, bw = Math.min(34, step * .68);
      svg = grid(mx, y) + S0.map((s, i) => {
        let acc = 0; const live = ps.filter(x => x.v(s));
        return `<g class="bar" style="--i:${i}">${live.map((x, j) => { const v = x.v(s), y1 = y(acc + v), h = Math.max(1, y(acc) - y1 - (j ? 2 : 0)); acc += v; const top = j === live.length - 1, q = Math.min(4, bw / 2, h), x0 = cx(i) - bw / 2; return `<path style="fill:${x.c}" d="M${x0} ${y1 + h}V${top ? y1 + q : y1}${top ? `Q${x0} ${y1} ${x0 + q} ${y1}` : ''}H${x0 + bw - (top ? q : 0)}${top ? `Q${x0 + bw} ${y1} ${x0 + bw} ${y1 + q}` : ''}V${y1 + h}Z"/>`; }).join('')}</g>`; }).join('') + xl();
      if (ch === 'combo') { let a = 0; const pt = S0.map((s, i) => [cx(i), y((a += s.got) / (i + 1))]); svg += `<path class="ln2" pathLength="1" d="M${pt.map(q => q.join(' ')).join('L')}"/>${N < 16 ? pt.map((q, i) => `<circle class="dt" style="--i:${i}" cx="${q[0]}" cy="${q[1]}" r="4"/>`).join('') : ''}`; }
      svg += hits((s) => y(s.got));
      legend(ps, ch === 'combo' ? `${L('Среднее', 'Prosek', 'Average')} <b>${din(Math.round(d.got / N))}</b>` : '');
    } else if (ch === 'area') {
      const mx = nice(d.got), y = (v) => m.t + ih - v / mx * ih, cum = ps.map(x => { let a = 0; return S0.map(s => a += x.v(s)); });
      const X = (i) => N === 1 ? m.l + iw * i : cx(i), base = S0.map(() => 0);
      svg = grid(mx, y) + `<g class="wipe">` + ps.map((x, j) => {
        const lo = base.slice(), hi = lo.map((v, i) => v + cum[j][i]); hi.forEach((v, i) => { base[i] = v; });
        const P = (a) => N === 1 ? [[m.l, y(0)], [W - m.r, y(a[0])]] : a.map((v, i) => [X(i), y(v)]);
        return `<path style="fill:${x.c};opacity:.28" d="M${P(hi).map(q => q.join(' ')).join('L')}L${P(lo).reverse().map(q => q.join(' ')).join('L')}Z"/><path style="stroke:${x.c}" class="ln3" d="M${P(hi).map(q => q.join(' ')).join('L')}"/>`; }).join('') + '</g>' + xl();
      const tot = S0.map((s, i) => cum.reduce((q, c) => q + c[i], 0));
      svg += S0.map((s, i) => { tips.push([cx(i), y(tot[i]), `<b>${d.p === 'd' ? L('К', 'Do', 'By') + ` ${+s.k + 1}:00` : L('На', 'Do', 'By') + ' ' + dmy(s.k)}</b>${ps.map((x, j) => cum[j][i] ? `<span><i style="background:${x.c}"></i>${esc(x.n)}<em>${din(cum[j][i])}</em></span>` : '').join('')}<span class="tt">${L('Всего', 'Ukupno', 'Total')}<em>${din(tot[i])} ${cu()}</em></span>`]); return `<rect class="hit ${d.p !== 'd' && s.got ? 'go' : ''}" data-t="${tips.length - 1}" data-day="${d.p !== 'd' && s.got ? s.k : ''}" x="${m.l + step * i}" y="${m.t}" width="${step}" height="${ih}"/>`; }).join('');
      legend(ps);
    } else if (ch === 'fall') {
      const g2 = d.credits.filter(x => x.k === 'gym').reduce((a, x) => a + x.sum, 0), st = [[L('Зал продано', 'Teretana prodato', 'Gym sold'), d.gym + g2, 'var(--rg)'], [L('Мини-бар продано', 'Mini-bar prodato', 'Mini-bar sold'), d.sold - d.gym - g2, 'var(--rb)'], [L('Взяли в долг', 'Uzeto na dug', 'On credit'), -d.took, 'var(--rr)'], [TN.back, d.back, 'var(--rk)'], [L('Получено', 'Primljeno', 'Received'), d.got, 'var(--rt)', 1]];
      const mx = nice(Math.max(d.sold, d.got, d.sold - d.took + d.back)), y = (v) => m.t + ih - v / mx * ih, sw = iw / st.length, bw = Math.min(84, sw * .62);
      let a = 0; svg = grid(mx, y);
      st.forEach(([n, v, c, end], i) => { const f = end ? 0 : a, to = end ? v : a + v, x0 = m.l + sw * i + (sw - bw) / 2, y1 = y(Math.max(f, to)), h = Math.max(1.5, Math.abs(y(f) - y(to))); a = to;
        const ws = n.split(' '), two = W < 720 && ws.length > 1;
        svg += `<g class="fl" style="--i:${i}"><rect x="${x0}" y="${y1}" width="${bw}" height="${h}" rx="4" style="fill:${c}"/>${end ? '' : `<line class="cn" x1="${x0 + bw}" x2="${x0 + sw}" y1="${y(to)}" y2="${y(to)}"/>`}<text class="vl" x="${x0 + bw / 2}" y="${y1 - 6}" text-anchor="middle">${v < 0 ? '−' : i && !end ? '+' : ''}${W < 520 ? kfmt(Math.abs(v)) || 0 : din(Math.abs(v))}</text></g><text x="${x0 + bw / 2}" y="${H - (two ? 14 : 7)}" text-anchor="middle">${two ? `${esc(ws[0])}<tspan x="${x0 + bw / 2}" dy="11">${esc(ws.slice(1).join(' '))}</tspan>` : esc(n)}</text>`;
        tips.push([x0 + bw / 2, y1 - 14, `<b>${esc(n)}</b><span class="tt"><em>${v < 0 ? '−' : ''}${din(Math.abs(v))} ${cu()}</em></span>`]); svg += `<rect class="hit" data-t="${i}" x="${m.l + sw * i}" y="${m.t}" width="${sw}" height="${ih}"/>`; });
    } else if (ch === 'donut') {
      const it = by === 'sh' ? ps.map(x => ({ n: x.n, c: x.c, tot: x.tot })) : Object.keys(TN).map(k => ({ n: TN[k], c: TC[k], tot: d.events.filter(e => e.t === k).reduce((a, e) => a + e.sum, 0) })).filter(x => x.tot);
      const R = Math.min(W, H) / 2 - 12, r = R * .64, c0 = W / 2, c1 = H / 2, rm = (R + r) / 2, C = 2 * Math.PI * rm, gap = it.length > 1 ? 2.5 : 0;
      let a = 0; svg = it.map((x, i) => { const f = x.tot / d.got, len = Math.max(1, f * C - gap), an = a * 360 - 90, mid = (a + f / 2) * 2 * Math.PI - Math.PI / 2; a += f; tips.push([c0 + rm * Math.cos(mid), c1 + rm * Math.sin(mid), `<b>${esc(x.n)}</b><span class="tt">${(f * 100).toFixed(f < .1 ? 1 : 0)}%<em>${din(x.tot)} ${cu()}</em></span>`]);
        return `<circle class="arc" data-t="${i}" style="stroke:${x.c};--l:${len};--c:${C};--i:${i}" stroke-width="${R - r}" cx="${c0}" cy="${c1}" r="${rm}" transform="rotate(${an} ${c0} ${c1})"/>`; }).join('') + `<text class="dc1" x="${c0}" y="${c1 + 4}" text-anchor="middle">${din(d.got)}</text><text x="${c0}" y="${c1 + 24}" text-anchor="middle">${L('получено', 'primljeno', 'received')}, ${cu()}</text>`;
      lg.innerHTML = it.map(x => `<span><i style="background:${x.c}"></i>${esc(x.n)} <b>${din(x.tot)}</b> <small>${Math.round(x.tot / d.got * 100)}%</small></span>`).join('');
    } else {
      const F = Object.entries(d.flows).map(([k, v]) => { const [t1, s, c] = k.split('|'); return { t: t1, s: +s, c, v }; }), lw = W < 520 ? 74 : 150, nw = 12, gp = 12;
      const col = (ids) => { const l = ids.map(([id, n, c, f]) => ({ id, n, c, v: F.filter(f).reduce((a, x) => a + x.v, 0), i: 0, o: 0 })).filter(x => x.v); return l; };
      const A = col(Object.keys(TN).map(k => [k, TN[k], TC[k], x => x.t === k])), B = col(d.shifts.map(s => [s.n, s.n || W >= 520 ? shN(s.n) : L('Без смены', 'Bez smene', 'No shift'), shC(s.n), x => x.s === s.n])), D = col([['cash', L('Наличные', 'Gotovina', 'Cash'), 'var(--rc1)', x => x.c === 'cash'], ['card', L('Карта', 'Kartica', 'Card'), 'var(--rc2)', x => x.c === 'card']]);
      const mg = Math.max(A.length, B.length, D.length) - 1, sc = (H - 24 - mg * (gp + 14)) / d.got;
      for (const l of [A, B, D]) { const h = l.reduce((a, x) => a + x.v * sc, 0), g3 = l.length > 1 ? Math.min(60, (H - 24 - h) / (l.length - 1)) : 0; let y0 = (H - h - g3 * (l.length - 1)) / 2; for (const x of l) { x.y = y0; x.h = Math.max(2, x.v * sc); y0 += x.v * sc + g3; } }
      const X = [lw, W / 2 - nw / 2, W - lw - nw], link = (a, b, v, x1, x2, c) => { const h = Math.max(1, v * sc), y1 = a.y + a.o + h / 2, y2 = b.y + b.i + h / 2, q = (x1 + x2) / 2; a.o += v * sc; b.i += v * sc; tips.push([q, (y1 + y2) / 2 - h / 2, `<b>${esc(a.n)} → ${esc(b.n)}</b><span class="tt"><em>${din(v)} ${cu()}</em></span>`]); return `<path class="lk" data-t="${tips.length - 1}" style="stroke:${c}" stroke-width="${h}" d="M${x1} ${y1}C${q} ${y1} ${q} ${y2} ${x2} ${y2}"/>`; };
      const sumF = (f) => F.filter(f).reduce((a, x) => a + x.v, 0);
      svg = '<g class="wipe">' + A.map(a => B.map(b => { const v = sumF(x => x.t === a.id && x.s === b.id); return v ? link(a, b, v, X[0] + nw, X[1], a.c) : ''; }).join('')).join('') + B.map(b => D.map(c => { const v = sumF(x => x.s === b.id && x.c === c.id); return v ? link(b, c, v, X[1] + nw, X[2], b.c) : ''; }).join('')).join('') + '</g>';
      const lab = (x, X0, anc) => { const y0 = x.y + x.h / 2; return `<text class="sn" x="${X0}" y="${y0 - 2}" text-anchor="${anc}">${esc(W < 520 && x.n.length > 11 ? x.n.split(' ')[0] : x.n)}</text><text x="${X0}" y="${y0 + 12}" text-anchor="${anc}">${W < 520 ? kfmt(x.v) : din(x.v)}</text>`; };
      [A, B, D].forEach((l, i) => l.forEach(x => { svg += `<rect x="${X[i]}" y="${x.y}" width="${nw}" height="${x.h}" rx="3" style="fill:${x.c}"/>` + (i === 0 ? lab(x, X[0] - 8, 'end') : i === 2 ? lab(x, X[2] + nw + 8, 'start') : `<text class="sn ha" x="${W / 2}" y="${x.y - 5}" text-anchor="middle">${esc(x.n)} · ${W < 520 ? kfmt(x.v) : din(x.v)}</text>`); }));
    }
    g.innerHTML = `<svg ${sz} class="rvsvg c-${ch}" role="img" aria-label="${esc(CH.find(x => x[0] === ch)[1] + ' · ' + title())}">${svg}</svg><div class="rvtip" hidden></div>`;
    const tip = $('.rvtip', g);
    const show = (el) => { const [x, y, h] = tips[+el.dataset.t]; tip.innerHTML = h + (el.dataset.day ? `<small>${L('нажмите, чтобы открыть день', 'kliknite da otvorite dan', 'click to open the day')}</small>` : ''); tip.hidden = false; const w = tip.offsetWidth, th = tip.offsetHeight; tip.style.left = Math.max(0, Math.min(W - w, x - w / 2)) + 'px'; tip.style.top = (y - th - 10 < -30 ? y + 14 : y - th - 10) + 'px'; };
    $$('[data-t]', g).forEach(el => { el.addEventListener('pointerenter', () => { show(el); g.classList.add('hv'); el.classList.add('hv'); }); el.addEventListener('pointerleave', () => { tip.hidden = true; g.classList.remove('hv'); el.classList.remove('hv'); });
      el.addEventListener('click', () => { if (el.dataset.day) { up.push({ p: d.p, at: d.from, t: title() }); go('d', el.dataset.day); } }); });
  };
  const lists = () => {
    const el = $('#rvx', box), f = (l) => sh === null ? l : l.filter(x => x.sh === sh), pay = f(d.events.filter(x => x.t !== 'back')), back = f(d.events.filter(x => x.t === 'back')), took = f(d.credits), owe = d.owe;
    const T = { ev: [L('Кто платил', 'Ko je platio', 'Who paid'), pay], back: [L('Кто вернул долги', 'Ko je vratio dug', 'Who paid back'), back], took: [L('Кто взял в долг', 'Ko je uzeo na dug', 'Who took on credit'), took], owe: [L('Кто ещё должен', 'Ko još duguje', 'Who still owes'), owe] };
    const list = T[tab][1], LIM = 25, show = all ? list : list.slice(0, LIM), sum = list.reduce((a, x) => a + (tab === 'owe' ? x.total : x.sum), 0);
    const when = (s) => d.p === 'd' ? hm(s) : `${dmy(s.slice(0, 10)).slice(0, 5)} ${hm(s)}`, pl = (x) => x.plan ? x.plan[lang] || x.plan.sr || '' : '';
    const nm = (x) => x.id ? `<a class="clink" href="#/client/${x.id}">${esc(x.name)}</a>` : esc(x.name || (x.k === 'bar' ? L('Без клиента', 'Bez člana', 'No member') : L('Гость', 'Gost', 'Guest')));
    const wh = (x) => x.k === 'bar' ? `${TN.bar}: ${esc(x.items || '')}` : x.t === 'guest' ? L('Разовое посещение', 'Jednokratna poseta', 'Single visit') : `${x.t === 'new' ? L('Новый клиент', 'Novi član', 'New member') : x.t === 'renew' ? L('Продление', 'Produženje', 'Renewal') : L('Абонемент', 'Članarina', 'Membership')}${pl(x) ? ' · ' + esc(pl(x)) : ''}`;
    const row = (x) => tab === 'owe' ? `<div class="rvr ow"><span class="rvn2"><b>${nm({ ...x, k: 'gym' })}</b><small>${[x.fee ? `${L('абонемент', 'članarina', 'membership')} ${din(x.fee)}` : '', x.bar ? `${L('мини-бар', 'mini-bar', 'mini-bar')} ${din(x.bar)}` : ''].filter(Boolean).join(' · ')} · ${L('с', 'od', 'since')} ${dmy(x.since.slice(0, 10))}</small></span><span class="rvm2">${x.per ? `<em class="pill warn">${L('за этот период', 'iz ovog perioda', 'from this period')} ${din(x.per)}</em>` : `<small>${L('старый долг', 'stari dug', 'old debt')}</small>`}</span><b class="mono rd">${din(x.total)}</b></div>`
      : `<div class="rvr"><span class="mono muted">${when(x.at)}</span><span class="rvn2"><b>${nm(x)}</b><small>${wh(x)}${x.since ? ` · ${L('долг от', 'dug od', 'debt of')} ${dmy(x.since.slice(0, 10))}` : ''}</small></span><span class="rvm2"><small><i style="background:${shC(x.sh)}"></i>${shN(x.sh)}${tab === 'took' ? '' : ` · ${x.card ? L('карта', 'kartica', 'card') : L('наличные', 'gotovina', 'cash')}`}</small>${x.by ? `<small>${esc(x.by)}</small>` : ''}</span><b class="mono">${din(x.sum)}${x.debt ? `<small class="rd">${L('в долг', 'na dug', 'on credit')} ${din(x.debt)}</small>` : ''}${tab === 'took' ? (x.left ? `<small class="rd">${L('осталось', 'ostalo', 'left')} ${din(x.left)}</small>` : `<small class="okk">${L('вернули', 'vraćeno', 'returned')}</small>`) : ''}</b></div>`;
    el.innerHTML = `<div class="rvtabs">${Object.entries(T).map(([k, [n, l]]) => `<button type="button" data-tb="${k}" class="${k === tab ? 'on' : ''}">${n}<em>${l.length}</em></button>`).join('')}</div>
      <div class="rvls"><div class="rvsum"><span>${sh !== null && tab !== 'owe' ? shN(sh) : tab === 'owe' ? L('Долги на сейчас', 'Dugovi trenutno', 'Debts as of now') : L('За весь период', 'Za ceo period', 'Whole period')}</span><b>${din(sum)} ${cu()}</b></div>${show.map(row).join('') || `<div class="empty">${{ ev: L('Оплат не было', 'Nije bilo uplata', 'No payments'), back: L('Долги не возвращали', 'Nije bilo vraćanja dugova', 'No debts were paid back'), took: L('В долг никто не брал', 'Niko nije uzeo na dug', 'Nobody took on credit'), owe: L('Никто не должен', 'Niko ne duguje', 'Nobody owes anything') }[tab]}</div>`}
      ${list.length > LIM ? `<button type="button" class="hmore" id="rvall">${all ? L('Свернуть', 'Skupi', 'Show less') : `${L('Показать всех', 'Prikaži sve', 'Show all')} · ${list.length}`}</button>` : ''}</div>`;
    $$('[data-tb]', el).forEach(b => b.onclick = () => { tab = b.dataset.tb; all = false; lists(); });
    $('#rvall', el) && ($('#rvall', el).onclick = () => { all = !all; lists(); });
    $$('a.clink', el).forEach(a => a.addEventListener('click', () => dlg.close()));
  };
  let lw = 0;
  const ro = new ResizeObserver(() => { const g = $('#rvg', box); if (!dlg.isConnected) { ro.disconnect(); return; } if (g && d && Math.abs(g.clientWidth - lw) > 4) { const first = !lw; lw = g.clientWidth; if (!first) chart(true); } });
  ro.observe(box);
  load();
}
function revChart(box, d) {
  const P = [['m', L('Месяцы', 'Meseci', 'Months')], ['w', L('Недели', 'Nedelje', 'Weeks')], ['d', L('Дни', 'Dani', 'Days')]];
  let p = ['m', 'w', 'd'].includes(localStorage.xg_rev_p) ? localStorage.xg_rev_p : 'm';
  const draw = () => {
    const td = localToday();
    const list = p === 'm' ? d.months.map((m, i, a) => ({ ...m, lb: t.monthsShort[+m.m.slice(5) - 1], tt: `${t.monthsShort[+m.m.slice(5) - 1]} ${m.m.slice(0, 4)}`, cur: i === a.length - 1 }))
      : p === 'w' ? d.weeks.map((w, i, a) => ({ ...w, lb: dmy(w.w).slice(0, 5), tt: `${dmy(w.w)} – ${dmy(addDaysLocal(w.w, 6))}`, cur: i === a.length - 1 }))
      : d.rdays.map(x => ({ ...x, lb: String(+x.d.slice(8)), tt: dmy(x.d), cur: x.d === td, we: [0, 6].includes(new Date(x.d + 'T12:00:00Z').getUTCDay()) }));
    const mx = Math.max(...list.map(x => x.fees + x.bar), 1), tot = list.reduce((a, x) => a + x.fees + x.bar, 0), many = list.length > 14;
    const ttl = { m: t.stt.rev, w: L('Выручка по неделям', 'Prihod po nedeljama', 'Revenue by week'), d: L('Выручка по дням', 'Prihod po danima', 'Revenue by day') }[p];
    box.innerHTML = `<div class="ch"><div><h3>${ttl}</h3><small>${L('Всего', 'Ukupno', 'Total')}: ${din(tot)} ${cu()}</small></div><div class="segl sm" id="revp">${P.map(([k, n]) => `<button data-rp="${k}" class="${k === p ? 'on' : ''}">${n}</button>`).join('')}</div></div>
      <div class="bars ${many ? 'many' : ''}">${list.map(x => `<button type="button" data-at="${x.d || x.w || x.m + '-15'}" class="c ${x.cur ? 'cur' : ''} ${x.we ? 'we' : ''}" title="${esc(x.tt)} · ${t.stt.fees} ${din(x.fees)} · ${t.stt.bar} ${din(x.bar)} ${cu()}">${many ? '' : `<em>${kfmt(x.fees + x.bar)}</em>`}<div class="s" style="height:${(x.fees + x.bar) / mx * 100}%">${x.bar ? `<i class="xb" style="flex:${x.bar}"></i>` : ''}${x.fees ? `<i class="xf" style="flex:${x.fees}"></i>` : ''}</div><small>${x.lb}</small></button>`).join('')}</div>
      <div class="lg"><span><i class="lf"></i>${t.stt.fees}</span><span><i class="lb"></i>${t.stt.bar}</span><span class="rvhint">${ic('chart')}${{ m: L('Нажмите на месяц — откроется расшифровка', 'Kliknite na mesec za detalje', 'Click a month for the breakdown'), w: L('Нажмите на неделю — откроется расшифровка', 'Kliknite na nedelju za detalje', 'Click a week for the breakdown'), d: L('Нажмите на день — откроется расшифровка', 'Kliknite na dan za detalje', 'Click a day for the breakdown') }[p]}</span></div>`;
    $$('[data-at]', box).forEach(b => b.onclick = () => revDialog(p, b.dataset.at));
    $$('[data-rp]', box).forEach(b => b.onclick = () => { p = b.dataset.rp; try { localStorage.xg_rev_p = p; } catch {} draw(); });
  };
  draw();
}
function catChart(box, d) {
  const P = [['d', L('Сегодня', 'Danas', 'Today')], ['w', L('Неделя', 'Nedelja', 'Week')], ['m', L('Месяц', 'Mesec', 'Month')]];
  let p = ['d', 'w', 'm'].includes(localStorage.xg_cat_p) ? localStorage.xg_cat_p : 'm';
  const draw = () => {
    const c = d.cats[p];
    const rows = [...c.plans.map(x => ({ n: x[lang] || x.sr, s: x.s, q: x.n, k: 'xf' })), ...(c.bar.n ? [{ n: t.stt.bar, s: c.bar.s, q: c.bar.n, k: 'xb' }] : [])].sort((a, b) => b.s - a.s);
    const mx = Math.max(...rows.map(r => r.s), 1), tot = rows.reduce((a, r) => a + r.s, 0);
    box.innerHTML = `<div class="ch"><div><h3>${L('Выручка по категориям', 'Prihod po kategorijama', 'Revenue by category')}</h3><small>${L('Членские взносы по видам и мини-бар', 'Članarine po vrstama i mini-bar', 'Membership fees by type and mini bar')}</small></div><div class="segl sm">${P.map(([k, n]) => `<button data-cp="${k}" class="${k === p ? 'on' : ''}">${n}</button>`).join('')}</div></div>
      <div class="cats">${rows.length ? rows.map(r => `<div class="cr"><span class="cn"><i class="${r.k}"></i>${esc(r.n)}<small>${r.q} ${r.k === 'xb' ? L('чек.', 'rač.', 'sales') : L('опл.', 'upl.', 'pay.')}</small></span><span class="cb"><i class="${r.k}" style="width:${Math.max(2, r.s / mx * 100)}%"></i></span><b class="mono">${din(r.s)}</b></div>`).join('') : `<div class="empty">${L('За этот период оплат не было', 'U ovom periodu nije bilo uplata', 'No payments in this period')}</div>`}</div>
      <div class="lg"><span>${L('Итого', 'Ukupno', 'Total')}: <b>${din(tot)} ${cu()}</b></span>${c.free ? `<span style="margin-left:auto"><em class="frt">${L('Бесплатно', 'Besplatno', 'Free')}</em> ${c.free} ${t.nt.pcs}</span>` : ''}</div>`;
    $$('[data-cp]', box).forEach(b => b.onclick = () => { p = b.dataset.cp; try { localStorage.xg_cat_p = p; } catch {} draw(); });
  };
  draw();
}
const hbOn = (k) => !(S.homeBlk?.hidden || ['s_in', 's_vis', 's_rev', 's_exp']).includes(k);
const HB_DEFS = () => [
  ['actions', 'login', L('Кнопки «Отметить клиента», «Гость с оплатой», «Оплата абонемента»', 'Dugmad „Evidentiraj člana“, „Gost sa uplatom“, „Uplata članarine“', 'Buttons “Check in”, “Paying guest”, “Membership payment”'), L('Действия', 'Radnje', 'Actions'), L('Быстрые кнопки', 'Brza dugmad', 'Quick buttons')],
  ...MCELLS().map(([k, icn, nm]) => [k, icn, nm, L('Деньги и долги', 'Novac i dugovi', 'Money and debts')]),
  ['owes', 'users', L('Таблица «Кто не заплатил»', 'Tabela „Ko nije platio“', 'Table “Who has not paid”'), L('Таблицы и касса', 'Tabele i kasa', 'Tables and takings')],
  ['bdays', 'gift', L('Таблица «Дни рождения»', 'Tabela „Rođendani“', 'Table “Birthdays”'), L('Таблицы и касса', 'Tabele i kasa', 'Tables and takings')],
  ['cash', 'cash', L('Касса за сегодня', 'Kasa za danas', 'Today’s takings'), L('Таблицы и касса', 'Tabele i kasa', 'Tables and takings')],
  ['s_in', 'users', t.hk.in, L('Сводка за день', 'Dnevni pregled', 'Daily summary')],
  ['s_vis', 'scan', t.hk.visits, L('Сводка за день', 'Dnevni pregled', 'Daily summary')],
  ['s_rev', 'chart', t.hk.rev, L('Сводка за день', 'Dnevni pregled', 'Daily summary')],
  ['s_exp', 'clock', t.hk.exp, L('Сводка за день', 'Dnevni pregled', 'Daily summary')]].filter(x => x[0] !== 's_rev' || can('stats'));
function homeCard() {
  return HB_DEFS().map(([k, icn, nm, grp], i, a) => `${i === 0 || a[i - 1][3] !== grp ? `<div class="sgh">${esc(grp)}</div>` : ''}<div class="sr htl"><span class="hti">${ic(icn)}</span><span><b>${esc(nm)}</b></span><button class="tgl ${hbOn(k) ? 'on' : ''}" data-hb="${k}" aria-label="${esc(nm)}"></button></div>`).join('') + `<div class="sgh">${L('Плитки разделов', 'Pločice odeljaka', 'Section tiles')}</div>`;
}
const STATS_DEFS = () => [
  ['k_rev', 'cash', t.stt.mrev, L('Верхняя панель', 'Gornja traka', 'Top bar')], ['k_act', 'users', t.stt.active, L('Верхняя панель', 'Gornja traka', 'Top bar')], ['k_new', 'add', t.stt.newc, L('Верхняя панель', 'Gornja traka', 'Top bar')], ['k_avg', 'clock', t.stt.avg, L('Верхняя панель', 'Gornja traka', 'Top bar')],
  ['rev', 'chart', L('Выручка: месяцы, недели, дни', 'Prihod: meseci, nedelje, dani', 'Revenue: months, weeks, days'), L('График', 'Grafikon', 'Chart')], ['cat', 'chart', L('Выручка по категориям', 'Prihod po kategorijama', 'Revenue by category'), L('График', 'Grafikon', 'Chart')], ['att', 'scan', t.stt.perDay, L('График', 'Grafikon', 'Chart')],
  ['bdays', 'gift', t.stt.bdays, L('Блок', 'Blok', 'Block')], ['exp', 'clock', t.stt.expiring, L('Блок', 'Blok', 'Block')], ['top', 'cup', t.stt.top, L('Блок', 'Blok', 'Block')]];
function statsCard() {
  const h = new Set(S.statsLay?.hidden || []);
  return `<div class="cardw sset" id="stc"><div class="ch"><div><h3>${t.stt.title}</h3><small>${L('Какие блоки и графики показывать на странице «Статистика»', 'Koje blokove i grafikone prikazati na strani „Statistika“', 'Which blocks and charts to show on the Statistics page')}</small></div></div>
    ${STATS_DEFS().map(([k, icn, nm, grp], i, a) => `${i === 0 || a[i - 1][3] !== grp ? `<div class="sgh">${esc(grp)}</div>` : ''}<div class="sr htl"><span class="hti">${ic(icn)}</span><span><b>${esc(nm)}</b></span><button class="tgl ${h.has(k) ? '' : 'on'}" data-st="${k}" aria-label="${esc(nm)}"></button></div>`).join('')}
    <div class="htn">${L('Настройка общая для всех администраторов. Скрытые данные никуда не пропадают — блок можно снова включить.', 'Podešavanje je zajedničko za sve administratore. Skriveni podaci ne nestaju — blok se može ponovo uključiti.', 'This setting is shared by all administrators. Hidden data is not lost — turn the block back on any time.')}</div></div>`;
}
async function exportPdf(k, title, f, to, extra = '') {
  let r;
  try { r = await api(`/api/admin/export/${k}?from=${f}&to=${to}&fmt=json${extra ? '&' + extra : ''}`); } catch (e) { toast(errMsg(e), 'bad'); return; }
  const rows = r.rows.filter(x => x.length && x.some(v => v !== '' && v != null));
  const hi = rows.findIndex(x => x.length > 1);
  const head = rows[hi] || [], body = rows.slice(hi + 1);
  const foot = body.length && /^(Ukupno|Итого|Total)$/.test(String(body[body.length - 1][0])) ? body.pop() : null;
  const per = k === 'clients' ? dmy(localToday()) : f === to ? dmy(f) : `${dmy(f)} – ${dmy(to)}`;
  const wide = head.length > 7;
  const now = new Date(), stamp = `${dmy(localToday())} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const num = (v) => typeof v === 'number' || /^-?\d[\d\s]*$/.test(String(v ?? ''));
  const cell = (v) => { if (typeof v === 'number') return v >= 1000 ? din(v) : String(v); const s = v == null ? '' : String(v); return /^\d{4}-\d{2}-\d{2}( \d{2}:\d{2}(:\d{2})?)?$/.test(s) ? dmy(s.slice(0, 10)) + (s.length > 10 ? ' ' + s.slice(11, 16) : '') : esc(s); };
  const css = `@page{size:A4 ${wide ? 'landscape' : 'portrait'};margin:12mm}*{box-sizing:border-box;margin:0;padding:0}body{font:${wide ? 9.5 : 10.5}px/1.35 -apple-system,'Segoe UI',Roboto,Arial,sans-serif;color:#111}
    .hd{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2.5px solid #111;padding-bottom:3mm;margin-bottom:4mm}h1{font-size:22px;line-height:1;text-transform:uppercase}
    .dt{text-align:right}.dt b{display:block;font-size:15px}.dt small{color:#666;font-size:11px}
    table{width:100%;border-collapse:collapse}th{text-align:left;font-size:8.5px;text-transform:uppercase;letter-spacing:.04em;color:#666;border-bottom:1.5px solid #111;padding:1.3mm 1.6mm;white-space:nowrap}
    td{padding:1.2mm 1.6mm;border-bottom:1px solid #e6e6e6;vertical-align:top}tbody tr:nth-child(even) td{background:#fafaf8}.r{text-align:right;white-space:nowrap}
    tfoot td{font-weight:800;border-top:1.5px solid #111;border-bottom:0}thead{display:table-header-group}tr{page-break-inside:avoid}.ft{font-size:8.5px;color:#999;text-align:right;margin-top:2mm}`;
  const rc = head.map((_, i) => body.length && body.every(x => x[i] === '' || x[i] == null || num(x[i])));
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)} · ${per}</title><style>${css}</style></head><body>
    <div class="hd"><h1>${esc(title)}</h1><div class="dt"><b>${per}</b><small>${body.length} ${t.stt.rowsN}</small></div></div>
    <table><thead><tr>${head.map((h, i) => `<th class="${rc[i] ? 'r' : ''}">${esc(h)}</th>`).join('')}</tr></thead>
    <tbody>${body.map(x => `<tr>${head.map((_, i) => `<td class="${rc[i] ? 'r' : ''}">${cell(x[i])}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${head.length}">—</td></tr>`}</tbody>
    ${foot ? `<tfoot><tr>${head.map((_, i) => `<td class="${rc[i] ? 'r' : ''}">${cell(foot[i])}</td>`).join('')}</tr></tfoot>` : ''}</table><div class="ft">${stamp}</div></body></html>`;
  const fr = document.createElement('iframe');
  fr.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
  document.body.appendChild(fr);
  const doc = fr.contentDocument; doc.open(); doc.write(html); doc.close();
  setTimeout(() => { fr.contentWindow.focus(); fr.contentWindow.print(); setTimeout(() => fr.remove(), 60000); }, 150);
}
function repCard() {
  return `<div class="cardw sset rpw" id="rpw"><div class="ch"><div><h3>${L('Отчёты в Excel и PDF', 'Izveštaji u Excel i PDF', 'Excel and PDF reports')}</h3><small>${L('Выберите период и скачайте нужный отчёт: PDF, Excel, CSV или JSON', 'Izaberite period i preuzmite izveštaj: PDF, Excel, CSV ili JSON', 'Pick a period and download a report: PDF, Excel, CSV or JSON')}</small><small class="rpn" id="rp_per"></small></div>
    <div class="rpp"><div class="segl" id="xp">${Object.entries(t.stt.pr).map(([k, n]) => `<button data-xp="${k}">${n}</button>`).join('')}</div>
    <div class="rpd" id="xdd" hidden><label>${t.stt.from}<input class="inp" type="date" id="xf"></label><label>${t.stt.to}<input class="inp" type="date" id="xt"></label></div></div></div>
    <div class="rpg" id="xl"></div></div>`;
}
function exportPeriod() {
  if (!$('#xp')) return;
  const td = localToday();
  const set = (k) => {
    const y = +td.slice(0, 4), m = +td.slice(5, 7);
    const ms = (yy, mm) => { const d = new Date(Date.UTC(yy, mm - 1, 1)); return d.toISOString().slice(0, 10); };
    const wd = (new Date(td + 'T12:00:00Z').getUTCDay() + 6) % 7;
    const r = { d: [td, td], w: [addDaysLocal(td, -wd), td], m: [ms(y, m), td], m3: [ms(y, m - 2), td], y: [`${y}-01-01`, td] }[k];
    $('#xdd').hidden = k !== 'c';
    if (k === 'c' && !$('#xf').value) { $('#xf').value = ms(y, m); $('#xt').value = td; }
    if (r) { $('#xf').value = r[0]; $('#xt').value = r[1]; }
    $$('#xp button').forEach(b => b.classList.toggle('on', b.dataset.xp === k));
    draw();
  };
  const draw = () => {
    const f = $('#xf').value, to = $('#xt').value;
    const per = f === to ? dmy(f) : `${dmy(f)} – ${dmy(to)}`;
    const ICN = { clients: 'users', payments: 'card', visits: 'scan', bar: 'cup', stock: 'box' };
    const list = [...t.stt.ex, ['stock', L('Склад мини-бара', 'Magacin mini-bara', 'Mini-bar stock'), L('цены и остатки на сейчас', 'cene i stanje trenutno', 'prices and stock as of now')]], now = (k) => k === 'clients' || k === 'stock';
    $('#xl').innerHTML = list.map(([k, n, s]) => `<div class="rpc"><span class="hti">${ic(ICN[k])}</span><span><b>${n}</b><small>${s}</small></span><button class="b xsel sm" data-xq="${k}" data-n="${esc(n)}">${PDF_IC}<span class="xl">${L('Выгрузить', 'Izvezi', 'Export')}</span><span class="xcr">${CARET}</span></button></div>`).join('')
      + `<div class="rpc"><span class="hti">${ic('chart')}</span><span><b>${L('Подробный отчёт мини-бара', 'Detaljan izveštaj mini-bara', 'Detailed mini-bar report')}</b><small>${L('товары, чеки и бесплатно — с просмотром', 'artikli, računi i besplatno — sa pregledom', 'products, sales and free items, with preview')}</small></span><button class="b w sm" id="rp_bar">${L('Открыть', 'Otvori', 'Open')}</button></div>`
      + (can('bar_sell') ? `<div class="rpc"><span class="hti">${ic('cash')}</span><span><b>${L('Список должников', 'Spisak dužnika', 'List of debtors')}</b><small>${L('все долги на сейчас, готовый PDF', 'svi dugovi trenutno, gotov PDF', 'all debts as of now, ready PDF')}</small></span><a class="b fp sm" href="/api/admin/debts/pdf">${PDF_IC}PDF</a></div>` : '');
    $('#rp_per').textContent = `${L('Период', 'Period', 'Period')}: ${per}`;
    $('#rp_bar').onclick = () => barReport();
    $$('[data-xq]').forEach(b => b.onclick = () => exportMenu(b, b.dataset.xq, { title: b.dataset.n, from: now(b.dataset.xq) ? td : f, to: now(b.dataset.xq) ? td : to, head: now(b.dataset.xq) ? b.dataset.n : `${b.dataset.n} · ${per}` }));
  };
  $$('#xp button').forEach(b => b.onclick = () => set(b.dataset.xp));
  ['#xf', '#xt'].forEach(id => $(id).onchange = () => { if ($('#xf').value && $('#xt').value && $('#xf').value > $('#xt').value) [$('#xf').value, $('#xt').value] = [$('#xt').value, $('#xf').value]; draw(); });
  set('m');
}

async function pageAdmins(selId, main = $('#main')) {
  if (!can('admins')) { main.innerHTML = `<div class="empty">${t.err.forbidden}</div>`; return; }
  const d = await api('/api/admin/admins');
  const sel = d.admins.find(a => a.id === selId) || d.admins.find(a => !a.is_owner) || d.admins[0];
  main.innerHTML = `<div class="ph1"><h1><small>${t.adm.sub}</small>${t.adm.title}</h1><div class="acts"><button class="b k" id="na">${ic('add')}${t.adm.add}</button></div></div>
    <div class="g12 admg">
      <div style="display:flex;flex-direction:column;gap:16px;min-width:0">
        <div class="cardw adl">${d.admins.map(a => `<a href="#/settings/admins/${a.id}" class="${a.id === sel.id ? 'on' : ''}"><span class="av ${a.is_owner ? 'k' : a.id === sel.id ? 'l' : ''}" style="width:46px;height:46px;font-size:16px">${esc(initials(a.name))}</span>
          <span class="x"><b>${esc(a.name)}${a.is_owner ? `<span class="own">${t.adm.owner}</span>` : ''}${a.active ? '' : ` <span class="pill bad">${t.adm.disabled}</span>`}</b><small>${esc(roleName(a.role, lang))} · ${esc(a.username)}</small><small>${a.is_owner ? t.adm.ownerAll : a.perms.map(p => t.adm.P[p]).join(', ') || '—'}</small></span></a>`).join('')}</div>
        <div class="cardw" style="padding:14px 18px;display:flex;gap:12px;align-items:center;font-size:13px;color:var(--lm)">${ic('lock')}<span>${t.adm.pwd}</span></div>
        <div class="cardw tbl"><div class="ch"><h3>${t.adm.log}</h3><small>${t.adm.logS}</small></div>
          <div id="audw"></div></div>
      </div>
      <div class="cardw pcard"><div class="ch" style="align-items:flex-start"><div><h3>${t.adm.perms(esc(sel.name))}</h3><small>${sel.is_owner ? t.adm.ownerAll : t.adm.permsS}</small></div></div>
        <div class="pgrid">${d.perms.map(p => `<div class="perm"><span>${t.adm.P[p]}</span><button class="tgl ${sel.perms.includes(p) ? 'on' : ''}" data-pm="${p}" ${sel.is_owner ? 'disabled' : ''}></button></div>`).join('')}</div>
        <div style="padding:16px 20px;display:flex;gap:10px;flex-wrap:wrap;border-top:1px solid #efefea">
          ${!sel.is_owner || S.me.is_owner ? `<button class="b w" id="aed">${ic('edit')}${L('Изменить имя', 'Izmeni ime', 'Edit name')}</button>` : ''}<button class="b w" id="pw">${ic('lock')}${t.adm.setPass}</button>${sel.is_owner ? '' : `<button class="b ${sel.active ? 'r' : 'k'}" id="ao">${sel.active ? t.adm.off : t.adm.on}</button>`}${S.me.is_owner && !sel.is_owner && sel.id !== S.me.id ? `<button class="b r" id="adel">${ic('trash')}${L('Удалить', 'Obriši', 'Delete')}</button>` : ''}</div></div>
    </div>`;
  auditWeeks($('#audw'));
  $$('[data-pm]').forEach(b => b.onclick = async () => {
    b.classList.toggle('on');
    const perms = $$('[data-pm]').filter(x => x.classList.contains('on')).map(x => x.dataset.pm);
    await api(`/api/admin/admins/${sel.id}`, { method: 'PUT', body: { perms } }).then(() => toast(t.adm.saved)).catch(e => toast(errMsg(e), 'bad'));
  });
  $('#ao') && ($('#ao').onclick = async () => { await api(`/api/admin/admins/${sel.id}`, { method: 'PUT', body: { active: !sel.active } }); pageAdmins(sel.id, main); });
  $('#adel') && ($('#adel').onclick = async () => {
    if (!confirm(L(`Удалить администратора «${sel.name}»? Он больше не сможет войти. История его действий и оплат сохранится.`, `Obrisati administratora „${sel.name}“? Više neće moći da se prijavi. Istorija njegovih radnji i uplata ostaje.`, `Delete administrator “${sel.name}”? They will no longer be able to sign in. Their action and payment history is kept.`))) return;
    try { await api(`/api/admin/admins/${sel.id}`, { method: 'DELETE' }); toast(L('Администратор удалён', 'Administrator obrisan', 'Administrator deleted')); location.hash = '#/settings/admins'; } catch (e) { toast(errMsg(e), 'bad'); }
  });
  $('#aed') && ($('#aed').onclick = () => {
    const m = modal(`<div class="mh"><div><h2>${L('Изменить имя', 'Izmeni ime', 'Edit name')}</h2><small>${esc(sel.username)}</small></div><button class="x" data-close>${ic('x')}</button></div>
      <div class="mb"><div class="grid-f"><label class="fld">${t.adm.name}<input class="inp" id="en" value="${esc(sel.name)}"></label><label class="fld">${t.adm.role}<input class="inp" id="er" value="${esc(roleName(sel.role, lang))}"></label></div><button class="b k big" id="eok">${ic('check')}${t.bar.save}</button></div>`);
    $('#eok', m).onclick = async () => {
      const name = $('#en', m).value.trim(); if (!name) return $('#en', m).focus();
      try {
        await api(`/api/admin/admins/${sel.id}`, { method: 'PUT', body: { name, role: $('#er', m).value.trim() } });
        if (sel.id === S.me.id) { S.me = await api('/api/admin/me'); const me = $('.me'); if (me) { me.children[0].textContent = initials(S.me.name); me.children[1].textContent = S.me.name; } }
        toast(t.adm.saved); m.close(); pageAdmins(sel.id, main);
      } catch (e) { toast(errMsg(e), 'bad'); }
    };
  });
  $('#pw').onclick = () => {
    const m = modal(`<div class="mh"><div><h2>${t.adm.setPass}</h2><small>${esc(sel.name)}</small></div><button class="x" data-close>${ic('x')}</button></div>
      <div class="mb"><label class="fld">${t.adm.newPass}<input class="inp" id="np2" type="password" autocomplete="new-password"></label><button class="b k big" id="pok">${ic('check')}${t.bar.save}</button></div>`);
    $('#pok', m).onclick = async () => { try { await api(`/api/admin/admins/${sel.id}`, { method: 'PUT', body: { password: $('#np2', m).value } }); toast(t.adm.saved); m.close(); } catch (e) { toast(errMsg(e), 'bad'); } };
  };
  $('#na').onclick = () => {
    const m = modal(`<div class="mh"><div><h2>${t.adm.add}</h2><small>${t.adm.permsS}</small></div><button class="x" data-close>${ic('x')}</button></div>
      <div class="mb"><div class="grid-f"><label class="fld">${t.adm.name}<input class="inp" id="an"></label><label class="fld">${t.adm.role}<input class="inp" id="ar"></label>
        <label class="fld">${t.adm.user}<input class="inp" id="au" autocomplete="off"></label><label class="fld">${t.adm.pass}<input class="inp" id="ap" type="password" autocomplete="new-password"></label></div>
        <div class="cardw" style="border-radius:14px">${d.perms.filter(p => p !== 'admins').map(p => `<div class="perm"><span>${t.adm.P[p]}</span><button class="tgl ${['checkin', 'clients', 'payments', 'payments_fix', 'bar_sell'].includes(p) ? 'on' : ''}" data-np="${p}"></button></div>`).join('')}</div>
        <button class="b k big" id="aok">${ic('check')}${t.adm.create}</button></div>`);
    $$('[data-np]', m).forEach(b => b.onclick = () => b.classList.toggle('on'));
    $('#aok', m).onclick = async () => {
      try { const r = await api('/api/admin/admins', { method: 'POST', body: { name: $('#an', m).value, role: $('#ar', m).value, username: $('#au', m).value, password: $('#ap', m).value, perms: $$('[data-np].on', m).map(b => b.dataset.np) } }); m.close(); location.hash = `#/settings/admins/${r.id}`; }
      catch (e) { toast(errMsg(e), 'bad'); }
    };
  };
}

function curCard() {
  const c = S.cur || { cur: 'RSD' }, ed = can('settings'), rt = c.rate ? String(c.rate.toFixed(4)).replace('.', ',') : '—';
  const upd = c.at ? `${dmy(c.at.slice(0, 10))} ${L('в', 'u', 'at')} ${c.at.slice(11, 16)}` : '—';
  return `<div class="cardw sset"><div class="ch"><div><h3>${L('Валюта', 'Valuta', 'Currency')}</h3><small>${L('В чём показывать суммы в программе', 'U kojoj valuti prikazivati iznose u programu', 'Which currency to show amounts in')}</small></div></div>
    <div class="sr"><span><b>${L('Показывать суммы в', 'Prikazuj iznose u', 'Show amounts in')}</b><small>${L('По умолчанию — динары. Цены и оплаты всегда хранятся в динарах, евро — только для показа по курсу.', 'Podrazumevano — dinari. Cene i uplate se uvek čuvaju u dinarima, evro je samo za prikaz po kursu.', 'Default is dinars. Prices and payments are always stored in dinars; euros are only shown at the rate.')}</small></span>
      <div class="segl">${[['RSD', 'RSD'], ['EUR', 'EUR €']].map(([k, n]) => `<button data-cu="${k}" class="${c.cur === k ? 'on' : ''}" ${ed && (k === 'RSD' || c.rate) ? '' : 'disabled'}>${n}</button>`).join('')}</div></div>
    <div class="sr cur"><span><b>1 € = ${rt} din</b><small>${L('Средний курс Народного банка Сербии (NBS), данные через kurs.resenje.org. Обновляется автоматически каждые 3 часа.', 'Srednji kurs Narodne banke Srbije (NBS), podaci preko kurs.resenje.org. Ažurira se automatski na svaka 3 sata.', 'Middle rate of the National Bank of Serbia (NBS), data via kurs.resenje.org. Updates automatically every 3 hours.')}</small><small>${L('Курс на', 'Kurs na dan', 'Rate for')} ${c.date ? dmy(c.date) : '—'} · ${L('обновлено', 'ažurirano', 'updated')} ${upd}</small></span>
      ${ed ? `<button class="b w sm" id="s_cr"><svg class="ic" viewBox="0 0 24 24"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>${L('Обновить', 'Osveži', 'Refresh')}</button>` : ''}</div></div>`;
}
function ioCard() {
  return `<div class="cardw sset ioc"><div class="ch"><div><h3>${L('Импорт и экспорт клиентов', 'Uvoz i izvoz članova', 'Import and export of members')}</h3><small>${L('Перенос базы клиентов из файла и выгрузка всей базы', 'Prenos baze članova iz fajla i preuzimanje cele baze', 'Load members from a file and download the whole base')}</small></div></div>
    ${can('clients') ? `<div class="sr"><span class="hti">${ic('down')}</span><span><b>${L('Импорт из Excel', 'Uvoz iz Excel-a', 'Import from Excel')}</b><small>${L('Загрузить список клиентов из таблицы (.xlsx или .csv): имя, телефон, дата рождения, абонемент. Программа сначала покажет, что будет добавлено, и только потом сохранит.', 'Učitajte spisak članova iz tabele (.xlsx ili .csv): ime, telefon, datum rođenja, članarina. Program prvo pokaže šta će biti dodato, pa tek onda sačuva.', 'Load a member list from a spreadsheet (.xlsx or .csv): name, phone, birthday, membership. The program first shows what will be added and only then saves.')}</small></span><button class="b w" id="io_imp">${ic('down')}${L('Импорт', 'Uvoz', 'Import')}</button></div>` : ''}
    ${can('export') ? `<div class="sr"><span class="hti">${ic('users')}</span><span><b>${L('Экспорт всей базы', 'Izvoz cele baze', 'Export the whole base')}</b><small>${L('Скачать всех клиентов: PDF для печати, Excel для таблиц, контакты для телефона. Пригодится как резервная копия или для бухгалтерии.', 'Preuzmite sve članove: PDF za štampu, Excel za tabele, kontakti za telefon. Korisno kao rezervna kopija ili za knjigovodstvo.', 'Download all members: PDF to print, Excel for spreadsheets, contacts for the phone. Useful as a backup or for accounting.')}</small></span><button class="b xsel" id="io_exp">${PDF_IC}<span class="xl">${L('Выгрузить', 'Izvezi', 'Export')}</span><span class="xcr">${CARET}</span></button></div>` : ''}</div>`;
}
function mailCard(box) {
  const draw = (r) => {
    const st = !r.email ? ['', L('Не указан', 'Nije upisan', 'Not set')] : r.confirmed ? ['ok', L('Подтверждён', 'Potvrđen', 'Confirmed')] : ['wait', L('Ждёт подтверждения', 'Čeka potvrdu', 'Waiting for confirmation')];
    box.innerHTML = `<div class="ch"><div><h3>${L('Отчёт владельцу на почту', 'Izveštaj vlasniku na mejl', 'Owner report by email')}</h3><small>${L('Каждый день через 15 минут после закрытия зала программа сама отправляет PDF-отчёт за день', 'Svaki dan 15 minuta posle zatvaranja program sam šalje PDF izveštaj za dan', 'Every day, 15 minutes after closing, the program emails a PDF report for the day')}</small></div></div>
      <div class="rmi"><div class="rmimg">${ic('down')}<b>PDF</b></div><ul>
        <li>${L('Выручка: членские взносы и мини-бар (наличные / карта)', 'Prihod: članarine i mini-bar (gotovina / kartica)', 'Revenue: memberships and mini bar (cash / card)')}</li>
        <li>${L('Мини-бар: что продано, что отдано бесплатно, остатки на складе', 'Mini-bar: šta je prodato, šta dato besplatno, stanje', 'Mini bar: sold, given free, stock left')}</li>
        <li>${L('Должники: кто, что взял, когда и сколько должен', 'Dužnici: ko, šta je uzeo, kada i koliko duguje', 'Debtors: who, what they took, when and how much')}</li>
        <li>${L('Ключи: все ли вернули, какие шкафчики не работают', 'Ključevi: da li su svi vraćeni, koji ormarići ne rade', 'Keys: all returned or not, lockers out of order')}</li>
        <li>${L('Посещаемость: сколько было клиентов и гостей, пик, среднее время', 'Posećenost: koliko članova i gostiju, špic, prosečno vreme', 'Attendance: members and guests, peak hour, average time')}</li>
        <li>${L('В последний день месяца отдельным письмом — список должников: кто, что, когда и сколько', 'Poslednjeg dana u mesecu posebnim mejlom — spisak dužnika: ko, šta, kada i koliko', 'On the last day of the month, a separate email with the debtors: who, what, when and how much')}</li></ul></div>
      <div class="rmf"><label class="fld">${L('Почта владельца', 'Mejl vlasnika', 'Owner email')}<span class="rmst ${st[0]}">${st[1]}</span>
        <input class="inp" id="rme" type="email" autocomplete="email" maxlength="120" placeholder="owner@example.com" value="${esc(r.email)}"></label>
        <button class="b o" id="rms">${ic('check')}${L('Сохранить', 'Sačuvaj', 'Save')}</button></div>
      ${r.pending ? `<div class="rmf rmc2"><label class="fld">${L('Код из письма', 'Kod iz poruke', 'Code from the email')}<input class="inp mono" id="rmk" inputmode="numeric" maxlength="6" placeholder="000000"></label><button class="b o" id="rmok">${ic('check')}${L('Подтвердить', 'Potvrdi', 'Confirm')}</button></div>
        <div class="htn">${L('На этот адрес отправлено письмо с 6-значным кодом. Введите его, чтобы отчёты начали приходить. Нет письма — проверьте «Спам» или нажмите «Сохранить» ещё раз.', 'Na ovu adresu je poslat mejl sa šestocifrenim kodom. Upišite ga da bi izveštaji počeli da stižu. Nema mejla — proverite „Spam“ ili ponovo pritisnite „Sačuvaj“.', 'An email with a 6-digit code was sent to this address. Enter it to start receiving reports. No email? Check spam or press Save again.')}</div>` : ''}
      ${!r.smtp ? `<div class="rmw">${ic('bell', 'ic tiny')} ${L('Почтовый ящик для отправки на сервере ещё не подключён — письма пока не уходят. Отчёт можно скачать вручную кнопкой ниже.', 'Poštansko sanduče za slanje još nije povezano na serveru — mejlovi se za sada ne šalju. Izveštaj možete preuzeti ručno dugmetom ispod.', 'The sending mailbox is not connected on the server yet — emails are not sent. You can download the report manually below.')}</div>` : ''}
      ${r.last_err ? `<div class="rmw bad">${L('Последняя отправка не удалась', 'Poslednje slanje nije uspelo', 'The last sending failed')}: ${esc(r.last_err)}</div>` : ''}
      <div class="rmb"><button class="b w sm" id="rmp"><span class="xi">${PDF_IC}</span>${L('Отчёт за сегодня', 'Izveštaj za danas', 'Today’s report')}</button><a class="b w sm" href="/api/admin/debts/pdf"><span class="xi">${PDF_IC}</span>${L('Должники', 'Dužnici', 'Debtors')}</a>${r.confirmed && r.smtp ? `<button class="b w sm" id="rmt">${ic('arrow')}${L('Отправить сейчас', 'Pošalji sada', 'Send now')}</button>` : ''}
        <small>${r.last_at ? L('Последний отчёт отправлен', 'Poslednji izveštaj poslat', 'Last report sent') + ' ' + dmy(r.last_at.slice(0, 10)) + ' ' + r.last_at.slice(11, 16) : ''}</small></div>`;
    $('#rms', box).onclick = async () => {
      const b = $('#rms', box); b.disabled = true;
      try { const x = await api('/api/admin/report-mail', { method: 'PUT', body: { email: $('#rme', box).value } }); toast(x.sent ? L('Код отправлен на почту', 'Kod je poslat na mejl', 'Code sent by email') : x.email ? L('Почта сохранена', 'Mejl sačuvan', 'Email saved') : L('Почта удалена', 'Mejl uklonjen', 'Email removed'), 'ok'); draw(x); }
      catch (e) { b.disabled = false; toast(e.code === 'bad_email' ? L('Проверьте адрес почты', 'Proverite adresu', 'Check the email address') : errMsg(e), 'bad'); }
    };
    $('#rmok', box) && ($('#rmok', box).onclick = async () => {
      try { const x = await api('/api/admin/report-mail/confirm', { method: 'POST', body: { code: $('#rmk', box).value } }); toast(L('Почта подтверждена — отчёты будут приходить каждый день', 'Mejl je potvrđen — izveštaji će stizati svaki dan', 'Email confirmed — reports will arrive daily'), 'ok'); draw(x); }
      catch (e) { toast(e.code === 'bad_code' ? L('Неверный код', 'Pogrešan kod', 'Wrong code') : e.code === 'too_many' ? L('Слишком много попыток — нажмите «Сохранить» ещё раз', 'Previše pokušaja — ponovo pritisnite „Sačuvaj“', 'Too many attempts — press Save again') : errMsg(e), 'bad'); }
    });
    $('#rmp', box).onclick = () => { location.href = '/api/admin/report-mail/pdf?date=' + localToday(); };
    $('#rmt', box) && ($('#rmt', box).onclick = async () => { const b = $('#rmt', box); b.disabled = true; try { await api('/api/admin/report-mail/test', { method: 'POST' }); toast(L('Отчёт отправлен', 'Izveštaj je poslat', 'Report sent'), 'ok'); } catch (e) { toast(errMsg(e), 'bad'); } b.disabled = false; });
  };
  api('/api/admin/report-mail').then(draw).catch(() => { box.remove(); });
}
function pageAppSettings(main, tab, selId) {
  const adm = tab === 'admins' && can('admins');
  const head = `<div class="ph1"><h1><small>${adm ? t.aset.admS : t.aset.sub}</small>${t.nav.settings}</h1></div>
    ${can('admins') ? `<div class="stab"><a href="#/settings" class="${adm ? '' : 'on'}">${ic('gear')}<span><b>${t.aset.tMain}</b><small>${t.aset.tMainS}</small></span></a><a href="#/settings/admins" class="${adm ? 'on' : ''}">${ic('lock')}<span><b>${t.aset.tAdm}</b><small>${t.aset.tAdmS}</small></span></a></div>` : ''}`;
  if (adm) {
    main.innerHTML = head + '<div class="sbody" id="sbody"></div>';
    return pageAdmins(selId, $('#sbody'));
  }
  const row = (title, sub, ctl) => `<div class="sr"><span><b>${title}</b><small>${sub}</small></span>${ctl}</div>`;
  const draw = () => {
    main.innerHTML = head + `${can('export') ? repCard() : ''}
      <div class="g12"><div class="scol"><div class="cardw sset"><div class="ch"><h3>${t.aset.look}</h3></div>
        ${isPh() ? '' : row(t.aset.rail, t.aset.railS, `<button class="tgl ${railLbl() ? 'on' : ''}" id="s_rl"></button>`)}
        ${row(t.aset.theme, t.aset.themeS, `<div class="segl"><button data-th="light" class="${admTheme() === 'light' ? 'on' : ''}">${t.aset.light}</button><button data-th="dark" class="${admTheme() === 'dark' ? 'on' : ''}">${t.aset.dark}</button></div>`)}
        ${row(t.aset.lang, t.aset.langS, `<div class="segl">${['sr', 'ru', 'en'].map(l => `<button data-lg="${l}" class="${l === lang ? 'on' : ''}">${{ sr: 'Srpski', ru: 'Русский', en: 'English' }[l]}</button>`).join('')}</div>`)}
      </div>${ownCard()}${curCard()}${can('settings') && can('stats') ? statsCard() : ''}</div>
      <div class="scol"><div class="cardw sset"><div class="ch"><div><h3>${L('Главный экран', 'Početni ekran', 'Home screen')}</h3><small>${L('Какие блоки и плитки показывать на главной', 'Koje blokove i pločice prikazati na početnoj', 'Which blocks and tiles to show on the home screen')}</small></div><a class="b w sm" href="#/" id="s_ho">${MOVE_IC}${L('Изменить порядок', 'Promeni raspored', 'Rearrange')}</a></div>
        ${homeCard()}${homeTileDefs().map(([k, icn]) => { const nm = t.tiles[k === 'bar' && !can('export') ? 'barS' : k]; return `<div class="sr htl"><span class="hti">${ic(icn)}</span><span><b>${esc(nm[0])}</b><small>${esc(nm[1])}</small></span><button class="tgl ${homeHidden().includes(k) ? '' : 'on'}" data-ht="${k}" aria-label="${esc(nm[0])}"></button></div>`; }).join('')}
        <div class="htn">${L('У каждого администратора своя главная: порядок, размер и видимость плиток меняются только в вашем профиле. Скрытые плитки остаются доступны через меню слева.', 'Svaki administrator ima svoju početnu: raspored, veličina i vidljivost pločica menjaju se samo u vašem profilu. Skrivene pločice ostaju dostupne iz menija levo.', 'Every administrator has their own home screen: tile order, size and visibility change only in your profile. Hidden tiles stay available in the left menu.')}</div></div>${can('settings') ? `<div class="cardw sset rmc" id="rmc"></div>` : ''}${can('clients') || can('export') ? ioCard() : ''}</div></div>`;
    exportPeriod(); bindOwn();
    if (S.toRep) { S.toRep = false; $('#rpw')?.scrollIntoView({ block: 'start' }); }
    if ($('#rmc')) mailCard($('#rmc'));
    $('#io_imp') && ($('#io_imp').onclick = () => importDialog(() => toast(L('Клиенты загружены', 'Članovi su učitani', 'Members loaded'), 'ok')));
    $('#io_exp') && ($('#io_exp').onclick = () => exportMenu($('#io_exp'), 'clients', { title: t.cl.title, head: L('Все клиенты', 'Svi članovi', 'All members') }));
    $$('[data-hb]').forEach(b => b.onclick = async () => { const k = b.dataset.hb, h = new Set(S.homeBlk?.hidden || ['s_in', 's_vis', 's_rev', 's_exp']); h.has(k) ? h.delete(k) : h.add(k); b.classList.toggle('on', !h.has(k)); try { S.homeBlk = await api('/api/admin/home-blocks', { method: 'PUT', body: { hidden: [...h] } }); } catch (e) { toast(errMsg(e), 'bad'); } });
    $$('[data-st]').forEach(b => b.onclick = async () => { const k = b.dataset.st, h = new Set(S.statsLay?.hidden || []); h.has(k) ? h.delete(k) : h.add(k); b.classList.toggle('on', !h.has(k)); try { S.statsLay = await api('/api/admin/stats-layout', { method: 'PUT', body: { hidden: [...h] } }); } catch (e) { toast(errMsg(e), 'bad'); } });
    $$('[data-cu]').forEach(b => b.onclick = async () => { try { S.cur = await api('/api/admin/currency', { method: 'PUT', body: { cur: b.dataset.cu } }); draw(); } catch (e) { toast(errMsg(e), 'bad'); } });
    if ($('#s_cr')) $('#s_cr').onclick = async () => { const b = $('#s_cr'); b.disabled = true; try { const r = await api('/api/admin/currency/refresh', { method: 'POST' }); S.cur = r; toast(r.ok ? L('Курс обновлён', 'Kurs ažuriran', 'Rate updated') : L('Не удалось получить курс, оставлен прежний', 'Kurs nije preuzet, ostaje prethodni', 'Could not get the rate, keeping the previous one'), r.ok ? 'ok' : 'bad'); draw(); } catch (e) { toast(errMsg(e), 'bad'); b.disabled = false; } };
    $$('[data-ht]').forEach(b => b.onclick = () => { const k = b.dataset.ht, h = homeHidden(), n = h.includes(k) ? h.filter(x => x !== k) : [...h, k]; homeSave({ hidden: n }); b.classList.toggle('on', !n.includes(k)); });
    if ($('#s_ho')) $('#s_ho').onclick = () => { S.homeEdit = true; };
    if ($('#s_rl')) $('#s_rl').onclick = () => { try { localStorage.xg_rail_lbl = railLbl() ? '0' : '1'; } catch {} applyRail(); draw(); };
    $$('[data-th]').forEach(b => b.onclick = () => { try { localStorage.xg_admin_theme = b.dataset.th; } catch {} applyAdmTheme(); draw(); });
    $$('[data-lg]').forEach(b => b.onclick = () => { lang = b.dataset.lg; localStorage.xg_admin_lang = lang; t = T[lang]; shell(); render(); });
  };
  draw();
}

const GAL_CATS = [['', '', ''], ['Зал', 'Teretana', 'Gym'], ['Свободные веса', 'Slobodni tegovi', 'Free weights'], ['Кардио', 'Kardio', 'Cardio'], ['Бокс', 'Boks', 'Boxing'], ['Раздевалки', 'Svlačionice', 'Locker rooms'], ['Лаунж', 'Lounge', 'Lounge']];
const galCap = (x) => x.text[lang] || L(...GAL_CATS[x.cat]);
const shrink = (file) => new Promise((ok, no) => {
  const u = URL.createObjectURL(file), im = new Image();
  im.onerror = () => { URL.revokeObjectURL(u); no(new Error('img')); };
  im.onload = () => {
    const k = Math.min(1, 1600 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k));
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
    URL.revokeObjectURL(u); ok(c.toDataURL('image/jpeg', 0.84));
  };
  im.src = u;
});
async function galleryCard(box) {
  let d; try { d = await api('/api/admin/gallery'); } catch (e) { box.innerHTML = `<div class="empty">${esc(errMsg(e))}</div>`; return; }
  const act = async (url, opt, msg) => { try { d = await api(url, opt); draw(); if (msg) toast(msg, 'ok'); return true; } catch (e) { toast(errMsg(e), 'bad'); return false; } };
  const order = (ids) => { d.list = ids.map(id => d.list.find(x => x.id === id)); draw(); act('/api/admin/gallery', { method: 'PUT', body: { order: ids } }); };
  const edit = (x) => {
    let cat = x.cat;
    const m = modal(`<div class="mh"><div><h2>${L('Подпись к фото', 'Potpis fotografije', 'Photo caption')}</h2><small>${L('Видна на сайте в разделе «Галерея»', 'Vidi se na sajtu u odeljku „Galerija“', 'Shown on the website in the Gallery section')}</small></div><button class="x" data-close>${ic('x')}</button></div>
      <div class="mb"><img class="gepv" src="${esc(x.src)}" alt=""><div class="fld">${L('Раздел галереи', 'Odeljak galerije', 'Gallery section')}<div class="gec">${GAL_CATS.slice(1).map((c, i) => `<button type="button" class="b w sm ${cat === i + 1 ? 'on' : ''}" data-gc="${i + 1}">${esc(L(...c))}</button>`).join('')}</div></div>
        <div class="muted gen">${L('Своя подпись необязательна. Если поле пустое, на сайте будет название раздела.', 'Sopstveni potpis nije obavezan. Ako je polje prazno, na sajtu stoji naziv odeljka.', 'Your own caption is optional. If empty, the section name is shown.')}</div>
        <div class="get">${[['sr', 'Srpski'], ['ru', 'Русский'], ['en', 'English']].map(([k, n], i) => `<label class="fld">${n}<input class="inp" maxlength="60" data-gt="${k}" value="${esc(x.text[k])}" placeholder="${esc(GAL_CATS[cat][{ ru: 0, sr: 1, en: 2 }[k]])}"></label>`).join('')}</div>
        <button class="b k big" id="geok">${ic('check')}${L('Сохранить', 'Sačuvaj', 'Save')}</button></div>`, { cls: 'gem' });
    $$('[data-gc]', m).forEach(b => b.onclick = () => { cat = +b.dataset.gc; $$('[data-gc]', m).forEach(z => z.classList.toggle('on', z === b)); $$('[data-gt]', m).forEach(i => { i.placeholder = GAL_CATS[cat][{ ru: 0, sr: 1, en: 2 }[i.dataset.gt]]; }); });
    $('#geok', m).onclick = async () => { if (await act(`/api/admin/gallery/${x.id}`, { method: 'PUT', body: { cat, ...Object.fromEntries($$('[data-gt]', m).map(i => [i.dataset.gt, i.value])) } }, L('Сохранено — уже на сайте', 'Sačuvano — već je na sajtu', 'Saved — already on the website'))) m.close(); };
  };
  const del = (x) => {
    const m = modal(`<div class="mh"><div><h2>${L('Удалить фото?', 'Obrisati fotografiju?', 'Delete the photo?')}</h2><small>${esc(galCap(x))}</small></div><button class="x" data-close>${ic('x')}</button></div>
      <div class="mb"><img class="gepv" src="${esc(x.src)}" alt=""><p class="muted" style="margin:0;font-size:13.5px">${/^u/.test(x.id) ? L('Фото исчезнет с сайта. Вернуть его можно будет, только загрузив заново.', 'Fotografija nestaje sa sajta. Možete je vratiti samo ponovnim učitavanjem.', 'The photo disappears from the website. To bring it back you will have to upload it again.') : L('Фото исчезнет с сайта. Исходные фото можно вернуть кнопкой «Вернуть исходные».', 'Fotografija nestaje sa sajta. Početne fotografije možete vratiti dugmetom „Vrati početne“.', 'The photo disappears from the website. Original photos can be brought back with “Restore originals”.')}</p>
      <div class="acts"><button class="b w big" data-close style="margin-left:auto">${t.reg.cancel}</button><button class="b r big" id="gdok">${ic('trash')}${L('Удалить', 'Obriši', 'Delete')}</button></div></div>`, { cls: 'gem' });
    $('#gdok', m).onclick = async () => { if (await act(`/api/admin/gallery/${x.id}`, { method: 'DELETE' }, L('Фото удалено', 'Fotografija je obrisana', 'Photo deleted'))) m.close(); };
  };
  const upload = async (files) => {
    const b = $('#gup', box); if (b) b.classList.add('busy');
    let n = 0, last = null;
    for (const f of files) {
      let img; try { img = await shrink(f); } catch { toast(L(`Не удалось открыть «${esc(f.name)}». Подойдут JPG, PNG или WebP`, `Fajl „${esc(f.name)}“ nije moguće otvoriti. Koristite JPG, PNG ili WebP`, `Could not open “${esc(f.name)}”. Use JPG, PNG or WebP`), 'bad'); continue; }
      try { d = await api('/api/admin/gallery', { method: 'POST', body: { image: img, cat: 1 } }); last = d.id; n++; } catch (e) { toast(errMsg(e), 'bad'); break; }
    }
    if (!box.isConnected) return;
    draw();
    if (n) toast(L(`Добавлено фото: ${n}`, `Dodato fotografija: ${n}`, `Photos added: ${n}`), 'ok');
    if (n === 1) edit(d.list.find(x => x.id === last));
  };
  const draw = () => {
    if (!box.isConnected) return;
    box.innerHTML = `<div class="ch"><div><h3>${L('Галерея на сайте', 'Galerija na sajtu', 'Website gallery')} · ${d.list.length}</h3><small>${L('Добавляйте, удаляйте, подписывайте. Изменения видны на сайте сразу. Первые 5 фото показаны на главной странице сайта.', 'Dodajte, brišite, potpisujte. Izmene se odmah vide na sajtu. Prvih 5 fotografija je na početnoj strani sajta.', 'Add, delete, caption. Changes appear on the website at once. The first 5 photos are on the website’s home page.')}</small></div>
        <div class="acts">${d.missing ? `<button type="button" class="b w sm" id="gres">${L('Вернуть исходные', 'Vrati početne', 'Restore originals')} · ${d.missing}</button>` : ''}<a class="b w sm" href="/galerija.html" target="_blank">${ic('globe')}${L('Открыть галерею', 'Otvori galeriju', 'Open the gallery')}</a></div></div>
      <div class="gal"><label class="gadd" id="gup">${ic('add')}<b>${L('Добавить фото', 'Dodaj fotografiju', 'Add a photo')}</b><small>${L('JPG, PNG, WebP · можно несколько сразу', 'JPG, PNG, WebP · može više odjednom', 'JPG, PNG, WebP · several at once')}</small><input type="file" accept="image/*" multiple hidden></label>
        ${d.list.map((x, i) => `<div class="gi" draggable="true" data-gi="${x.id}"><img src="${esc(x.src)}" alt="" loading="lazy" draggable="false">${i < 5 ? `<em>${L('на главной', 'na početnoj', 'home page')}</em>` : ''}<span class="gcap">${esc(galCap(x))}</span>
          <span class="gbt"><button type="button" data-ga="l" ${i ? '' : 'disabled'} aria-label="${L('Левее', 'Levo', 'Move left')}">‹</button><button type="button" data-ga="r" ${i < d.list.length - 1 ? '' : 'disabled'} aria-label="${L('Правее', 'Desno', 'Move right')}">›</button><button type="button" data-ga="e" title="${L('Подписать', 'Potpiši', 'Caption')}">${ic('edit')}</button><button type="button" data-ga="d" class="r" title="${L('Удалить', 'Obriši', 'Delete')}">${ic('trash')}</button></span></div>`).join('')}</div>`;
    $('#gup input', box).onchange = (e) => { const f = [...e.target.files]; if (f.length) upload(f); };
    $('#gres', box) && ($('#gres', box).onclick = () => act('/api/admin/gallery/restore', { method: 'POST' }, L('Исходные фото возвращены', 'Početne fotografije su vraćene', 'Original photos restored')));
    const ids = d.list.map(x => x.id);
    let from = null;
    $$('.gi', box).forEach(el => {
      const id = el.dataset.gi, i = ids.indexOf(id), x = d.list[i];
      $$('[data-ga]', el).forEach(b => b.onclick = () => {
        const a = b.dataset.ga;
        if (a === 'e') return edit(x);
        if (a === 'd') return del(x);
        const n = ids.slice(), j = i + (a === 'l' ? -1 : 1); [n[i], n[j]] = [n[j], n[i]]; order(n);
      });
      el.ondragstart = (e) => { from = id; el.classList.add('dr'); e.dataTransfer.effectAllowed = 'move'; };
      el.ondragend = () => { from = null; el.classList.remove('dr'); $$('.gi.ov', box).forEach(z => z.classList.remove('ov')); };
      el.ondragover = (e) => { if (from && from !== id) { e.preventDefault(); el.classList.add('ov'); } };
      el.ondragleave = () => el.classList.remove('ov');
      el.ondrop = (e) => { e.preventDefault(); if (!from || from === id) return; const n = ids.filter(z => z !== from); n.splice(i, 0, from); order(n); };
    });
  };
  draw();
}
async function pageSettings(main) {
  if (!can('settings') && can('gallery')) { main.innerHTML = `<div class="ph1"><h1><small>${L('Фотографии на сайте', 'Fotografije na sajtu', 'Website photos')}</small>${t.set.title}</h1></div><div class="cardw" id="glc"></div>`; return galleryCard($('#glc', main)); }
  if (!can('settings')) { main.innerHTML = `<div class="empty">${t.err.forbidden}</div>`; return; }
  const d = await api('/api/admin/settings');
  main.innerHTML = `<div class="ph1"><h1><small>${t.set.sub}</small>${t.set.title}</h1><div class="acts"><a class="b w" href="/" target="_blank">${ic('globe')}${t.set.site}</a><button class="b o big" id="ss">${ic('check')}${t.set.save}</button></div></div>
    <div class="g12">
      <div class="cardw tbl"><div class="ch"><h3>${t.set.prices}</h3></div>
        ${d.plans.map(p => `<div class="tr" style="grid-template-columns:minmax(0,1fr) 150px 120px"><b>${esc(p['name_' + lang] || p.name_sr)}</b><label class="fld" style="flex-direction:row;align-items:center"><input class="inp" type="number" data-pp="${p.id}" value="${p.price}" style="height:40px"> din</label>
          <label class="fld" style="flex-direction:row;align-items:center"><input class="inp" type="number" data-pd="${p.id}" value="${p.days}" style="height:40px" ${p.kind === 'single' ? 'disabled' : ''}> ${t.set.days}</label></div>`).join('')}<div class="htn">${L('30 дней считаются как 1 месяц, 120 — как 4 месяца, 365 — как год: оплата 22 числа действует до 22 числа включительно.', '30 dana se računa kao 1 mesec, 120 kao 4 meseca, 365 kao godina: uplata 22. važi zaključno sa 22.', '30 days count as 1 month, 120 as 4 months, 365 as a year: a payment on the 22nd is valid through the 22nd.')}</div></div>
      <div style="display:flex;flex-direction:column;gap:16px">
        <div class="cardw" style="padding:18px 20px;display:flex;flex-direction:column;gap:12px"><h3 style="font:600 19px var(--head);text-transform:uppercase">${t.set.hours}</h3>
          ${[['weekdays', t.set.wd], ['weekend', t.set.we]].map(([k, n]) => `<div style="display:flex;gap:10px;align-items:center"><span style="width:100px;font-weight:600;white-space:nowrap">${n}</span><input class="inp" type="time" data-h="${k}0" value="${d.hours[k][0]}"><span>–</span><input class="inp" type="time" data-h="${k}1" value="${d.hours[k][1]}"></div>`).join('')}
          <label class="fld">${t.set.phone}<input class="inp" id="gp" value="${esc(d.gym.phone)}"></label></div>
      </div></div>
    <div class="cardw spc" style="margin-top:16px"><div class="ch" style="padding:0;border:0;align-items:flex-start"><div><h3>${t.set.spT}</h3><small>${t.set.spS}</small></div></div>
          <div id="spl"></div>
          <div class="spq"><span>${t.set.spQuick}:</span>${['nye', 'ny', 'xmas', 'easter', 'clean', 'repair'].map(k => `<button class="b w sm" data-q="${k}">${PRESETS[k].icon} ${esc(PRESETS[k][lang])}</button>`).join('')}<button class="b k sm" data-q="custom">${ic('add', 'ic tiny')}${t.set.spAdd}</button></div></div>
    <div class="cardw drc"><div class="drh"><span class="dri">${ic('qr')}</span><div><h3>${t.set.door}</h3><small>${L('Какой QR-код клиенты сканируют на входе в зал', 'Koji QR kod članovi skeniraju na ulazu', 'Which QR code members scan at the entrance')}</small></div></div>
      <div class="drm" id="dm">${[['both', L('Печатный на двери и сменяющийся на планшете', 'Štampani na vratima i promenljivi na tabletu', 'Printed on the door and rotating on the tablet')], ['static', L('Распечатанный лист на двери, не меняется', 'Odštampan list na vratima, ne menja se', 'A printed sheet on the door, never changes')], ['rotating', L('Код на планшете меняется каждые 30 секунд', 'Kod na tabletu se menja na 30 sekundi', 'The tablet code changes every 30 seconds')]].map(([k, sub]) => `<button data-dm="${k}" class="${d.door.mode === k ? 'on' : ''}"><i></i><span><b>${t.set.dm[k]}</b><small>${sub}</small></span></button>`).join('')}</div></div>${can('gallery') ? '<div class="cardw" id="glc" style="margin-top:16px"></div>' : ''}`;
  $('#glc', main) && galleryCard($('#glc', main));
  let mode = d.door.mode;
  const td = localToday();
  const sp = d.special_days.map(x => ({ ...x }));
  const nextDate = (k) => {
    const y = +td.slice(0, 4), cand = { nye: '12-31', ny: '01-01', xmas: '01-07' }[k];
    if (!cand) return addDaysLocal(td, 1);
    const d1 = `${y}-${cand}`; return d1 >= td ? d1 : `${y + 1}-${cand}`;
  };
  const drawSp = () => {
    $('#spl').innerHTML = sp.length ? sp.map((x, i) => `<div class="spr ${x.date < td ? 'past' : ''}">
      <select class="inp ico" data-i="${i}" data-k="icon">${ICONS.map(e => `<option ${e === x.icon ? 'selected' : ''}>${e}</option>`).join('')}</select>
      <input class="inp" type="date" data-i="${i}" data-k="date" value="${x.date}">
      <select class="inp" data-i="${i}" data-k="preset">${Object.entries(PRESETS).map(([k, p]) => `<option value="${k}" ${k === x.preset ? 'selected' : ''}>${esc(p[lang])}</option>`).join('')}</select>
      <div class="segl"><button data-i="${i}" data-cl="1" class="${x.closed ? 'on' : ''}">${t.set.spClosed}</button><button data-i="${i}" data-cl="0" class="${x.closed ? '' : 'on'}">${t.set.spHours}</button></div>
      <span class="tm ${x.closed ? 'off' : ''}"><input class="inp" type="time" data-i="${i}" data-k="open" value="${x.open}"><span>–</span><input class="inp" type="time" data-i="${i}" data-k="close" value="${x.close}"></span>
      <button class="b w sm del" data-del="${i}" aria-label="delete">${ic('x', 'ic tiny')}</button>
      <input class="inp txt" data-i="${i}" data-k="text" value="${esc(x.text || '')}" placeholder="${esc(t.set.spText)} — ${esc(t.set.spTextPh)}"></div>`).join('') : `<div class="empty" style="padding:14px">${t.set.spEmpty}</div>`;
    $$('#spl [data-k]').forEach(el => el.onchange = () => {
      const x = sp[+el.dataset.i], k = el.dataset.k;
      if (k === 'date') { if (el.value && +el.value.slice(0, 4) >= 2000) { x.date = el.value; el.closest('.spr').classList.toggle('past', x.date < td); } return; }
      x[k] = el.value;
      if (k === 'preset') { x.icon = PRESETS[el.value].icon; drawSp(); }
    });
    $$('#spl input[type=date]').forEach(el => el.onblur = () => {
      el.value = sp[+el.dataset.i]?.date || el.value;
      setTimeout(() => {
        const a = document.activeElement;
        if (!$('#spl') || (a !== document.body && $('#spl').contains(a))) return;
        if (sp.some((x, i) => i && sp[i - 1].date > x.date)) { sp.sort((p, q) => p.date.localeCompare(q.date)); drawSp(); }
      }, 200);
    });
    $$('#spl [data-cl]').forEach(b => b.onclick = () => { sp[+b.dataset.i].closed = b.dataset.cl === '1'; drawSp(); });
    $$('#spl [data-del]').forEach(b => b.onclick = () => { sp.splice(+b.dataset.del, 1); drawSp(); });
  };
  $$('[data-q]').forEach(b => b.onclick = () => {
    const k = b.dataset.q;
    sp.push({ date: nextDate(k), preset: k, icon: PRESETS[k].icon, closed: !['nye', 'repair', 'custom'].includes(k), open: '08:00', close: k === 'nye' ? '16:00' : '20:00', text: '' });
    sp.sort((a, b) => a.date.localeCompare(b.date)); drawSp();
  });
  drawSp();
  $$('[data-dm]').forEach(b => b.onclick = () => { mode = b.dataset.dm; $$('[data-dm]').forEach(x => x.classList.toggle('on', x === b)); });
  $('#ss').onclick = async () => {
    const body = { plans: d.plans.map(p => ({ id: p.id, price: +$(`[data-pp="${p.id}"]`).value, days: +$(`[data-pd="${p.id}"]`).value })),
      hours: { weekdays: [$('[data-h=weekdays0]').value, $('[data-h=weekdays1]').value], weekend: [$('[data-h=weekend0]').value, $('[data-h=weekend1]').value] }, door: { mode }, gym: { phone: $('#gp').value }, special_days: sp };
    try { await api('/api/admin/settings', { method: 'PUT', body }); S.info = await api('/api/public/info'); toast(t.set.saved); } catch (e) { toast(errMsg(e), 'bad'); }
  };
}

async function boot() {
  try { S.me = await api('/api/admin/me'); } catch { S.me = null; }
  if (!S.me) return pageLogin();
  if (OWN && !S.me.is_owner && !can('stats')) return pageLogin(L('Это приложение для хозяина. Войдите под его логином.', 'Ovo je aplikacija za vlasnika. Prijavite se njegovim nalogom.', 'This app is for the owner. Sign in with the owner account.'));
  S.info = await api('/api/public/info');
  S.cur = await api('/api/admin/currency').catch(() => null);
  S.statsLay = await api('/api/admin/stats-layout').catch(() => ({ hidden: [] }));
  S.homeBlk = await api('/api/admin/home-blocks').catch(() => null);
  S.home = await api('/api/admin/home-layout').catch(() => ({ order: [], hidden: [] }));
  shell();
  connectEvents();
  render();
}
boot();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js', { scope: './' }).catch(() => {});
