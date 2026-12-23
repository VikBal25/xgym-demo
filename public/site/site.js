import { ic, FB, IG, STARS, $, $$, esc, din, api, GLOGO } from '/shared/ui.js';
import { specialTitle, specialHours, specialWhen, specialNote } from '/shared/special.js';

const L = {
  sr: {
    nav: ['Cene', 'O nama', 'Utisci', 'Galerija', 'Kontakt'], call: 'Pozovi',
    slogan: ['Ne čekaj', 'ponedeljak.'], sloganM: ['Budi jači', 'od juče!'],
    lead: 'Teretana u centru Novog Sada: slobodni tegovi, kardio, boks zona, čiste svlačionice i lounge. Bez zakazivanja — samo dođite.',
    cta1: 'Pogledaj cene', cta2: 'Kako do nas',
    openK: 'Danas radimo', closedK: 'Sada zatvoreno', todayClosed: 'Danas ne radimo', theme: 'Tema', gK: 'Ocena na Google-u', revs: 'recenzija', inK: 'Sada u teretani', people: 'ljudi',
    pricesH: '<em>Članarina</em>', pricesP: '',
    per: (d) => d === 1 ? 'za 1 dolazak' : d === 365 ? 'za godinu' : d % 30 === 0 ? `za ${d / 30 === 1 ? 'mesec dana' : d / 30 + ' meseca'}` : `za ${d} dana`,
    din: 'din', hrsK: 'Radno vreme', hrsT: 'Otvoreno svaki dan', wd: 'Pon – Pet', we: 'Sub – Ned',
    aboutH: 'Zašto <em>X-GYM</em>', aboutP: 'Više od teretane: zajednica, podrška i red u svakom detalju.',
    ab: [['Opremljenost', 'Slobodni tegovi, rekovi, sprave i kardio zona. Oprema je izabrana da trening bude efikasan i bezbedan.'], ['godina', 'Od 2008. pomažemo ljudima da budu jači i zdraviji. Naš uspeh je zasnovan na posvećenosti i zajedništvu.'], ['Stručni treneri', 'Iskusni treneri pokazuju tehniku i prave plan prema vašem cilju i nivou.'], ['Čistoća je ključna', 'Teretana se redovno čisti i dezinfikuje. Tuševi, svlačionice, peškiri sa logom kluba.']],
    appK: 'Novo', appH: 'Klupska kartica <em>u telefonu</em>', appP: 'Umesto plastične kartice — aplikacija. Ulaz i izlaz preko QR koda na vratima, trajanje članarine i istorija treninga uvek pri ruci. Pristup dobijate na recepciji — bez SMS-a i lozinki.',
    appL: ['Ulaz preko QR', 'Trajanje članarine', 'Istorija dolazaka', 'SR · RU · EN'], appBtn: 'Instaliraj aplikaciju', appSoon: 'Uskoro', appSoonP: 'Aplikacija je u pripremi — javićemo na recepciji kada bude spremna.', appHow: ['iPhone: uperite običnu kameru u QR na recepciji — otvara se u Safari-ju', 'Android: Chrome → ⋮ → „Instaliraj aplikaciju“'],
    appShot: ['Važi do', 'Skeniraj QR', 'Dolazaka', 'U teretani'],
    rvH: 'Šta <em>kažu</em>', rvP: 'Prave recenzije naših članova sa Google Maps.', rvDist: (a, b) => `ocena 5★ — ${a} od ${b}`, rvTr: '', rvBtn: (n) => `Svih ${n} recenzija na Google-u`,
    galH: 'Galerija', galMore: 'Cela galerija', galN: (n) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'fotografija' : n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14) ? 'fotografije' : 'fotografija'}`,
    ctH: 'Kako do <em>nas</em>', ctP: '', photoBtn: 'Pogledaj na mapi',
    ciAddr: 'Adresa', ciPhone: 'Telefon', ciHrs: 'Radno vreme', route: 'Otvori u Google Maps',
    mapNote: 'Interaktivna Google mapa se učitava tek na vaš klik — tako stranica radi brže i bez kolačića trećih strana.', mapBtn: 'Prikaži mapu',
    ftr: 'X-GYM Novi Sad', ftrDemo: 'Demo koncept — nije zvanični sajt X-GYM',
    galT: 'Galerija', galS: 'Kliknite na fotografiju za prikaz preko celog ekrana', back: '← Na početnu',
    chips: ['Sve', 'Teretana', 'Slobodni tegovi', 'Kardio', 'Boks', 'Svlačionice', 'Lounge'],
  },
  ru: {
    nav: ['Цены', 'О зале', 'Отзывы', 'Галерея', 'Контакты'], call: 'Позвонить',
    slogan: ['Не жди', 'понедельника.'], sloganM: ['Будь', 'сильнее,', 'чем вчера!'],
    lead: 'Тренажёрный зал в центре Нови-Сада: свободные веса, кардио, боксёрская зона, чистые раздевалки и лаунж. Без записи — просто приходите.',
    cta1: 'Посмотреть цены', cta2: 'Как добраться',
    openK: 'Сегодня открыто', closedK: 'Сейчас закрыто', todayClosed: 'Сегодня не работаем', theme: 'Тема', gK: 'Рейтинг в Google', revs: 'отзыва', inK: 'Сейчас в зале', people: 'чел.',
    pricesH: 'Членские <em>взносы</em>', pricesP: '',
    per: (d) => d === 1 ? 'за 1 посещение' : d === 365 ? 'за год' : d === 30 ? 'за месяц' : d % 30 === 0 ? `за ${d / 30} месяца` : `за ${d} дн.`,
    din: 'дин', hrsK: 'Время работы', hrsT: 'Открыто каждый день', wd: 'Пн – Пт', we: 'Сб – Вс',
    aboutH: 'Почему <em>X-GYM</em>', aboutP: 'Больше, чем тренажёрный зал: сообщество, поддержка и порядок в каждой детали.',
    ab: [['Оборудование', 'Свободные веса, силовые рамы, тренажёры и кардио-зона. Оборудование подобрано так, чтобы тренироваться эффективно и безопасно.'], ['лет', 'С 2008 года помогаем людям стать сильнее и здоровее. В основе — внимание к каждому и атмосфера сообщества.'], ['Тренеры', 'Опытные тренеры подскажут технику и составят план под вашу цель и уровень подготовки.'], ['Чистота', 'Зал регулярно убирается и дезинфицируется. Душевые, раздевалки, полотенца с логотипом клуба.']],
    appK: 'Новое', appH: 'Клубная карта <em>в телефоне</em>', appP: 'Вместо пластиковой карты — приложение. Вход и выход по QR-коду у двери, срок абонемента и история тренировок всегда под рукой. Доступ выдают на ресепшене — без SMS и паролей.',
    appL: ['Вход по QR', 'Срок абонемента', 'История посещений', 'SR · RU · EN'], appBtn: 'Установить приложение', appSoon: 'Скоро', appSoonP: 'Приложение готовится — сообщим на ресепшене, когда оно будет доступно.', appHow: ['iPhone: наведите обычную камеру на QR на ресепшене — откроется в Safari', 'Android: Chrome → ⋮ → «Установить приложение»'],
    appShot: ['Действует до', 'Сканировать QR', 'Визитов', 'В зале'],
    rvH: 'Что <em>говорят</em>', rvP: 'Настоящие отзывы посетителей из Google Maps.', rvDist: (a, b) => `оценок 5★ — ${a} из ${b}`, rvTr: 'перевод с сербского', rvBtn: (n) => `Все ${n} отзыва в Google`,
    galH: 'Галерея', galMore: 'Вся галерея', galN: (n) => `${n} фото зала`,
    ctH: 'Как нас <em>найти</em>', ctP: '', photoBtn: 'Смотреть на карте',
    ciAddr: 'Адрес', ciPhone: 'Телефон', ciHrs: 'Время работы', route: 'Открыть в Google Maps',
    mapNote: 'Живая карта Google загружается только по клику — так страница быстрее и без сторонних cookie.', mapBtn: 'Показать карту',
    ftr: 'X-GYM Нови-Сад', ftrDemo: 'Демо-концепт — не официальный сайт X-GYM',
    galT: 'Галерея', galS: 'Нажмите на фото — откроется на весь экран', back: '← На главную',
    chips: ['Все', 'Зал', 'Свободные веса', 'Кардио', 'Бокс', 'Раздевалки', 'Лаунж'],
  },
  en: {
    nav: ['Prices', 'About', 'Reviews', 'Gallery', 'Contact'], call: 'Call',
    slogan: ['Don’t wait', 'for Monday.'], sloganM: ['Be stronger', 'than', 'yesterday!'],
    lead: 'A gym in the centre of Novi Sad: free weights, cardio, boxing zone, clean locker rooms and a lounge. No booking — just come in.',
    cta1: 'See prices', cta2: 'Directions',
    openK: 'Open today', closedK: 'Closed now', todayClosed: 'Closed today', theme: 'Theme', gK: 'Google rating', revs: 'reviews', inK: 'In the gym now', people: 'people',
    pricesH: 'Member<em>ship</em>', pricesP: '',
    per: (d) => d === 1 ? 'per visit' : d === 365 ? 'per year' : d === 30 ? 'per month' : d % 30 === 0 ? `per ${d / 30} months` : `per ${d} days`,
    din: 'RSD', hrsK: 'Opening hours', hrsT: 'Open every day', wd: 'Mon – Fri', we: 'Sat – Sun',
    aboutH: 'Why <em>X-GYM</em>', aboutP: 'More than a gym: community, support and order in every detail.',
    ab: [['Equipment', 'Free weights, racks, machines and a cardio zone — chosen for effective and safe training.'], ['years', 'Since 2008 we have helped people get stronger and healthier, built on dedication and community.'], ['Coaches', 'Experienced coaches show the technique and build a plan for your goal and level.'], ['Clean', 'The gym is cleaned and disinfected regularly. Showers, locker rooms, club towels.']],
    appK: 'New', appH: 'Your club card <em>on the phone</em>', appP: 'Instead of a plastic card — an app. Check in and out with the QR code at the door, see your membership and training history. Access is given at reception — no SMS, no passwords.',
    appL: ['QR check-in', 'Membership', 'Visit history', 'SR · RU · EN'], appBtn: 'Install the app', appSoon: 'Coming soon', appSoonP: 'The app is on its way — we will let you know at reception when it is ready.', appHow: ['iPhone: point the regular camera at the QR at reception — opens in Safari', 'Android: Chrome → ⋮ → “Install app”'],
    appShot: ['Valid until', 'Scan QR', 'Visits', 'In gym'],
    rvH: 'What people <em>say</em>', rvP: 'Real reviews from our members on Google Maps.', rvDist: (a, b) => `5★ ratings — ${a} of ${b}`, rvTr: 'translated from Serbian', rvBtn: (n) => `All ${n} reviews on Google`,
    galH: 'Gallery', galMore: 'Full gallery', galN: (n) => `${n} photo${n === 1 ? '' : 's'}`,
    ctH: 'Find <em>us</em>', ctP: '', photoBtn: 'View on the map',
    ciAddr: 'Address', ciPhone: 'Phone', ciHrs: 'Opening hours', route: 'Open in Google Maps',
    mapNote: 'The interactive Google map loads only when you click — faster page, no third-party cookies.', mapBtn: 'Show map',
    ftr: 'X-GYM Novi Sad', ftrDemo: 'Demo concept — not the official X-GYM website',
    galT: 'Gallery', galS: 'Click a photo to view it full screen', back: '← Home',
    chips: ['All', 'Gym', 'Free weights', 'Cardio', 'Boxing', 'Locker rooms', 'Lounge'],
  },
};

const GAL0 = [['g15', 2], ['g7', 3], ['g10', 4], ['g14', 1], ['g6', 6], ['g5', 5], ['g16', 1], ['g3', 2], ['g11', 1], ['g9', 4], ['g1', 3], ['g20', 1], ['g13', 2], ['g12', 1], ['g2', 1], ['g8', 2], ['g17', 6]];
const gal = () => Array.isArray(info?.gallery) ? info.gallery : GAL0.map(([id, cat]) => ({ id, cat, src: `/shared/img/${id}.jpg`, text: {} }));
const cap = (x) => x.text?.[lang] || L[lang].chips[x.cat] || '';
const img = (g) => `/shared/img/${g}.jpg`;

let lang = (() => { try { return localStorage.xg_site_lang; } catch { return null; } })() || ((navigator.language || '').startsWith('ru') ? 'ru' : (navigator.language || '').startsWith('en') ? 'en' : 'sr');
let info = null;
const isGallery = location.pathname.includes('galerija');

const price = (n) => lang === 'sr' ? String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.') : din(n);

const SUN = '<svg class="ic" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4.5"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
const MOON = '<svg class="ic" viewBox="0 0 24 24"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>';
function theme() { let v = null; try { v = localStorage.xg_site_theme; } catch {} return v || (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'); }
function setTheme(v) { try { localStorage.xg_site_theme = v; } catch {} applyTheme(); }
function applyTheme() { const v = theme(); document.documentElement.dataset.theme = v; $('meta[name=theme-color]')?.setAttribute('content', v === 'light' ? '#f3f3ef' : '#0b0b0c'); }
applyTheme();
matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => { applyTheme(); if (info) render(); });

function notices(hero, compact) {
  const list = (info.specials || []).filter(x => !hero || x.date <= addDays(info.today, 7));
  if (!list.length) return '';
  return `<div class="spd">${list.map(x => `<div class="notice"><span class="em">${esc(x.icon || '📌')}</span><span><b>${specialWhen(x, lang, info.today)} · ${esc(specialTitle(x, lang))}</b><br>${esc(specialHours(x, lang))}${specialNote(x) ? ' · ' + esc(specialNote(x)) : ''}</span></div>`).join('')}</div>`;
}
const addDays = (d, n) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };

function header(solid) {
  const t = L[lang], g = info.gym;
  const ids = ['cene', 'o-nama', 'utisci', null, 'kontakt'];
  return `<header class="hdr ${solid ? 'solid' : ''}">
    <a href="/" aria-label="X-GYM" class="hlogo">${GLOGO()}</a>
    <nav class="nav">${t.nav.map((n, i) => ids[i] ? `<a href="${isGallery ? '/' : ''}#${ids[i]}">${n}</a>` : `<a href="/galerija.html" class="${isGallery ? 'on' : ''}">${n}</a>`).join('')}</nav>
    <span class="sp"></span>
    <div class="socs-h"><a href="${g.facebook}" target="_blank" rel="noopener" aria-label="Facebook">${FB}</a><a href="${g.instagram}" target="_blank" rel="noopener" aria-label="Instagram">${IG}</a></div>
    <div class="lsel"><button class="lcur" id="lcur" aria-haspopup="true" aria-label="Language"><svg class="ic" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg><b>${lang.toUpperCase()}</b></button>
    <div class="lsw">${['sr', 'ru', 'en'].map(l => `<button data-lang="${l}" class="${l === lang ? 'on' : ''}">${l.toUpperCase()}<span class="lnm">${{ sr: 'Srpski', ru: 'Русский', en: 'English' }[l]}</span></button>`).join('')}</div></div>
    <a class="callb" href="tel:${g.phone_raw}">${ic('phone')}${t.call}</a>
    <button class="thm" id="thm" aria-label="${t.theme}" title="${t.theme}">${theme() === 'light' ? MOON : SUN}</button>
  </header>`;
}

function footer() {
  const t = L[lang], g = info.gym;
  return `<footer class="ftr">${GLOGO()}<span>© ${new Date().getFullYear()} ${t.ftr}</span><span class="sp"></span>
    <a href="${g.instagram}" target="_blank" rel="noopener">Instagram</a><a href="${g.facebook}" target="_blank" rel="noopener">Facebook</a></footer>
    <div class="mbar"><a href="${g.instagram}" target="_blank" rel="noopener" aria-label="Instagram">${IG}</a><a href="${g.maps}" target="_blank" rel="noopener" aria-label="Maps">${ic('pin')}</a><a class="c" href="tel:${g.phone_raw}">${ic('phone')}${t.call}</a></div>`;
}

function home() {
  const t = L[lang], g = info.gym, h = info.hours, gg = info.google;
  const years = new Date().getFullYear() - g.since;
  const addr = g['address_' + lang];
  const abImg = ['g15', null, 'g10', 'g5'];
  const rating = String(gg.rating).replace('.', lang === 'en' ? '.' : ',');
  const short = { k: { ru: 'Комбо 3+1', sr: 'Kombo 3+1', en: 'Combo 3+1' }, g: { ru: 'Годовой', sr: 'Godišnja', en: 'Yearly' } };
  short.kf = short.k; short.gf = short.g;
  const plans = info.plans.map(p => `<div class="pc ${esc(p.style)}">
      ${p.tag[lang] ? `<span class="tag">${esc(p.tag[lang])}</span>` : ''}
      <div class="nm">${esc((p.tag[lang] && short[p.code]?.[lang]) || p.name[lang])}</div><div class="ds">${esc(p.desc[lang])}</div>
      <div class="pr">${price(p.price)}<small>${t.din}</small></div>
      <div class="per">${['g', 'gf'].includes(p.code) ? `≈ ${price(Math.round(p.price / 12))} ${t.din} / ${lang === 'ru' ? 'мес' : lang === 'en' ? 'mo' : 'mes'}` : t.per(p.days)}</div></div>`).join('');
  const dist = gg.dist.map((n, i) => `<div><span>${5 - i}★</span><i><b style="width:${(n / gg.count * 100).toFixed(1)}%"></b></i><em>${n}</em></div>`).join('');
  const rvs = info.reviews.map(r => `<div class="rv"><div class="who"><span class="av">${esc(r.name[0])}</span><div><b>${esc(r.name)}</b><small>${esc(r['when_' + lang])}</small></div><span class="gl">G</span></div>
      ${STARS(r.stars || 5)}<q>${esc(r[lang])}</q>${t.rvTr ? `<div class="tr">${t.rvTr}</div>` : ''}</div>`).join('');

  return header(false) + `
  <section class="hero"><div class="bg"></div><img class="hero-x" src="/shared/img/hero-x.png" alt="" aria-hidden="true">
    <div class="in"><h1 class="slogan2">${t.slogan.map(esc).join('<br>')}</h1><p>${t.lead}</p>
      <div class="cta"><a class="btn p" href="#cene">${t.cta1} ${ic('arrow')}</a><a class="btn g" href="${g.maps}" target="_blank" rel="noopener">${ic('pin')}${t.cta2}</a><a class="btn g inst" href="/app/?install">${ic('down')}${t.appBtn}</a></div>${notices(true)}</div>
    <div class="hero-side">
      <div class="glass"><div class="k"><span class="open-dot ${info.open_now ? '' : 'cl'}"></span>${info.open_now ? t.openK : info.today_hours ? t.closedK : t.todayClosed}</div><div class="v">${info.today_hours ? `${info.today_hours[0]} – ${info.today_hours[1]}` : '—'}</div></div>
      <div class="glass"><div class="k">${t.gK}</div><div class="v">${rating} <span style="color:#fbbc04;font-size:22px">★★★★★</span><small>${gg.count} ${t.revs}</small></div></div>
    </div>
  </section>

  <section class="sec" id="cene"><div class="sh"><h2>${t.pricesH}</h2></div>
    <div class="prices ${info.plans.length === 7 ? 'n7' : ''}">${plans}</div>
    <div class="pbar">${ic('clock')}<div><b>${t.hrsK}</b>${t.hrsT}</div>
      <div class="hrs"><div>${t.wd}<br><b>${h.weekdays[0]} – ${h.weekdays[1]}</b></div><div>${t.we}<br><b>${h.weekend[0]} – ${h.weekend[1]}</b></div></div></div>
    ${notices(false)}
  </section>

  <section class="sec" id="o-nama"><div class="sh"><h2>${t.aboutH}</h2><p>${t.aboutP}</p></div>
    <div class="about">${t.ab.map((a, i) => i === 1
      ? `<div class="ab txt"><div class="n">${years}</div><div><h3>${a[0]}</h3><p>${a[1]}</p></div></div>`
      : `<div class="ab ${i === 0 ? 'big' : ''}"><div class="ph" style="background-image:url(${img(abImg[i])})"></div><h3>${a[0]}</h3><p>${a[1]}</p></div>`).join('')}</div>
  </section>

  <section class="appb"><div class="tx"><h2>${t.appH}</h2><p>${t.appP}</p>
      <ul>${t.appL.map((l, i) => `<li>${ic(['scan', 'card', 'hist', 'globe'][i])}${l}</li>`).join('')}</ul>
      <a class="btn p" href="/app/?install" style="margin-top:28px">${t.appBtn} ${ic('down')}</a><div class="apphow">${t.appHow.map(h => `<small>${h}</small>`).join('')}</div></div>
    <div class="phones" aria-hidden="true"><div class="phone bk"><div class="scrn"><img src="/shared/img/app-hist-${lang}.jpg" alt="" loading="lazy"><i class="isl"></i></div></div><div class="phone fr"><div class="scrn"><img src="/shared/img/app-home-${lang}.jpg" alt="" loading="lazy"><i class="isl"></i></div></div></div>
  </section>

  <section class="sec" id="utisci"><div class="sh"><h2>${t.rvH}</h2><p>${t.rvP}</p></div>
    <div class="rv-top"><div class="gscore"><div class="g"><span>G</span><span>o</span><span>o</span><span>g</span><span>l</span><span>e</span></div>
      <div><div class="sc">${rating}</div>${STARS(5)}<small>${t.rvDist(gg.dist[0], gg.count)}</small></div></div>
      <div class="rv-dist">${dist}</div></div>
    <div class="rvs">${rvs}</div>
    <div style="margin-top:20px"><a class="btn g" href="${g.maps}" target="_blank" rel="noopener">${t.rvBtn(gg.count)} ${ic('arrow')}</a></div>
  </section>

  ${gal().length ? `<section class="sec" id="galerija"><div class="sh"><h2>${t.galH}</h2></div>
    <div class="gt ${gal().length < 5 ? 'few' : ''}">${gal().slice(0, 5).map((x, i, a) => i < a.length - 1 ? `<a href="/galerija.html" aria-label="${esc(cap(x))}" style="background-image:url(${esc(x.src)})"></a>` : `<a href="/galerija.html" class="more" style="background-image:url(${esc(x.src)})"><span>${t.galMore}<small>${t.galN(gal().length)}</small></span></a>`).join('')}</div>
  </section>` : ''}

  <section class="sec" id="kontakt"><div class="sh"><h2>${t.ctH}</h2></div>
    <div class="ct"><a class="gph" href="${g.maps}" target="_blank" rel="noopener"><span>${ic('pin')}${t.photoBtn}</span></a>
      <div class="cinfo">
        <div class="ci">${ic('pin')}<div><small>${t.ciAddr}</small><b>${esc(addr)}</b></div></div>
        <div class="ci">${ic('phone')}<div><small>${t.ciPhone}</small><b><a href="tel:${g.phone_raw}">${esc(g.phone)}</a></b></div></div>
        <div class="ci">${ic('clock')}<div><small>${t.ciHrs}</small><b>${t.wd} ${h.weekdays[0]}–${h.weekdays[1]}<br>${t.we} ${h.weekend[0]}–${h.weekend[1]}</b></div></div>
        <a class="btn p" href="${g.maps}" target="_blank" rel="noopener">${ic('pin')}${t.route}</a>
        <div class="socs2"><a href="${g.instagram}" target="_blank" rel="noopener">${IG} Instagram</a><a href="${g.facebook}" target="_blank" rel="noopener">${FB} Facebook</a></div>
      </div></div>
  </section>` + footer();
}

let galFilter = 0;
function gallery() {
  const t = L[lang];
  const all = gal();
  if (galFilter && !all.some(x => x.cat === galFilter)) galFilter = 0;
  const list = all.filter(x => !galFilter || x.cat === galFilter);
  return header(true) + `<div class="gal-h"><h1><small><a href="/">${t.back}</a></small>${t.galT}</h1>
      <div class="chips">${t.chips.map((c, i) => i && !all.some(x => x.cat === i) ? '' : `<button data-f="${i}" class="${i === galFilter ? 'on' : ''}">${c}</button>`).join('')}</div></div>
    <p style="padding:16px clamp(18px,5.5vw,80px) 0;max-width:1440px;margin:0 auto;color:var(--dm)">${t.galS}</p>
    <div class="mas">${list.map(x => `<a href="${esc(x.src)}" data-g="${esc(x.id)}"><img src="${esc(x.src)}" alt="X-GYM — ${esc(cap(x))}" loading="lazy"><span>${esc(cap(x))}</span></a>`).join('')}</div>` + footer();
}

function lightbox(g) {
  const all = gal(), list = $$('.mas a').map(a => all.find(x => x.id === a.dataset.g)).filter(Boolean);
  let i = list.findIndex(x => x.id === g);
  const d = document.createElement('div');
  d.className = 'lbx';
  const show = () => { d.innerHTML = `<figure><img src="${esc(list[i].src)}" alt="${esc(cap(list[i]))}"><figcaption>${esc(cap(list[i]))}</figcaption></figure><button class="x" aria-label="close">×</button><button class="pv" aria-label="prev">‹</button><button class="nx" aria-label="next">›</button>`; };
  const close = () => { d.remove(); document.removeEventListener('keydown', key); };
  const go = (s) => { i = (i + s + list.length) % list.length; show(); };
  const key = (e) => { if (e.key === 'Escape') close(); if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1); };
  d.addEventListener('click', (e) => { if (e.target.closest('.pv')) go(-1); else if (e.target.closest('.nx')) go(1); else if (e.target.tagName !== 'IMG') close(); });
  document.addEventListener('keydown', key);
  show(); document.body.appendChild(d);
}

function render() {
  document.documentElement.lang = lang;
  $('#site').innerHTML = isGallery ? gallery() : home();
  fitSlogan();
  stick(true);
}
function stick(fresh) {
  const h = $('.hdr'); if (!h) return;
  if (fresh) { h.dataset.solid = h.classList.contains('solid') ? '1' : ''; h.dataset.ph = String(h.offsetHeight); }
  const on = innerWidth > 760 && scrollY > 90;
  if (on === h.classList.contains('stuck')) return;
  h.classList.toggle('stuck', on);
  if (!h.dataset.solid) h.classList.toggle('solid', on);
  if (h.dataset.solid) document.body.style.paddingTop = on ? h.dataset.ph + 'px' : '';
  $('.lsel.open')?.classList.remove('open');
}
addEventListener('scroll', () => stick(), { passive: true });
addEventListener('resize', () => stick());
function fitSlogan() {
  const h = $('.hero h1.slogan2'); if (!h) return;
  h.style.fontSize = '';
  const box = h.parentElement.clientWidth;
  let fs = parseFloat(getComputedStyle(h).fontSize);
  while (h.scrollWidth > box && fs > 28) { fs -= 2; h.style.fontSize = fs + 'px'; }
}
addEventListener('resize', fitSlogan);
document.fonts?.ready.then(fitSlogan);


document.addEventListener('click', (e) => {
  if (e.target.closest('#lcur')) { e.target.closest('.lsel').classList.toggle('open'); return; }
  if (!e.target.closest('.lsel')) $('.lsel.open')?.classList.remove('open');
  const lb = e.target.closest('[data-lang]');
  if (lb) { lang = lb.dataset.lang; try { localStorage.xg_site_lang = lang; } catch {} render(); return; }
  const f = e.target.closest('[data-f]');
  if (f) { galFilter = +f.dataset.f; render(); return; }
  const ga = e.target.closest('.mas a');
  if (ga) { e.preventDefault(); lightbox(ga.dataset.g); return; }
  if (e.target.closest('#thm')) { setTheme(theme() === 'light' ? 'dark' : 'light'); render(); }
});

async function load() {
  try { info = await api('/api/public/info'); info.today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Belgrade' }).format(new Date()); }
  catch { $('#site').innerHTML = '<p style="padding:40px">X-GYM · 065/807-32-72</p>'; return; }
  render();
  if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
}
load();

