import { VERSION } from '/shared/version.js';
import { ic, IG, FB, $, $$, esc, hm, dmy, api, toast, GLOGO, PERSON, roleName } from '/shared/ui.js';
import { specialTitle, specialHours, specialWhen, specialNote } from '/shared/special.js';

const NATIVE = !!(window.XGYM_NATIVE && window.webkit?.messageHandlers?.xgym);
const native = (msg) => { try { window.webkit.messageHandlers.xgym.postMessage(msg); } catch {} };

const L = {
  sr: {
    iosTip: 'Savet: kod na vratima skenirajte običnom kamerom iPhone-a i dodirnite link X-GYM — bez pitanja za dozvolu.', insTi: 'X-GYM na iPhone-u', insSi: 'Na iPhone-u X-GYM radi direktno u Safari-ju — ništa ne treba instalirati.', insIi: ['Na recepciji zatražite QR za prijavu, uperite u njega običnu kameru iPhone-a i dodirnite link.', 'Na ulazu uperite kameru u kod na vratima i dodirnite link X-GYM — dolazak je zabeležen.', 'Sačuvajte x-gym.rs/app u obeleživače Safari-ja.'], insGo: 'Nastavi', scanIos: 'Ili uperite u kod običnu kameru iPhone-a',
    loginT: 'Prijava u klupsku karticu', loginS: 'Skenirajte QR kod koji će vam administrator pokazati na ekranu recepcije.',
    steps: ['Administrator klikne „Daj pristup“', 'Skenirate QR sa njegovog ekrana', 'Kartica ostaje u telefonu'], loginBtn: 'Skeniraj QR za prijavu',
    loginNote: 'Bez SMS-a i lozinki. Kod je jednokratan i važi 10 minuta. Novi telefon — administrator daje novi kod.',
    hi: ['Dobro jutro,', 'Dobar dan,', 'Dobro veče,'], active: 'Aktivna', expired: 'Istekla', expiring: 'Ističe', until: (d) => `Važi do ${d}`, left: (n) => `Ostalo ${n} ${pl(n, 'dan', 'dana', 'dana')}`, of: (n) => `od ${n}`,
    staff: 'Zaposleni', wDays: 'Radnih dana ovog meseca', wTime: 'Radno vreme', atWork: 'Na poslu', staffS: 'Dolazak i odlazak preko QR koda beleže se kao radno vreme.',
    noMem: 'Nema aktivne članarine', expS: 'Produžite članarinu na recepciji', scanIn: 'Skeniraj QR — ulaz', scanOut: 'Skeniraj QR — izlaz',
    frzBtn: 'Zamrzni članarinu', frzT: 'Zamrzavanje', frzS: (n) => `Bolest ili put? Pauzirajte članarinu — dani pauze se dodaju na kraj, ništa ne gubite.`, frzRule: (n) => `Sami možete zamrznuti najviše ${n / 7} nedelje po članarini, bez produžavanja. Duža pauza (duža bolest, dugo putovanje) moguća je samo uz dogovor sa vlasnikom teretane — javite se na recepciju.`, frzDays: (n) => `${n} dana`, frzStart: ['Od danas', 'Od sutra'], frzWhy: ['Bolest', 'Putovanje', 'Drugo'], frzEnd: (d) => `Članarina će važiti do ${d}`, frzOk: 'Zamrzni', frzLeft: (n) => `Preostalo: ${n} d.`, frzNone: 'Iskoristili ste 2 nedelje zamrzavanja za ovu članarinu. Za dužu pauzu dogovorite se sa vlasnikom na recepciji.', frozen: 'Zamrznuta', frzOn: (d) => `Zamrznuta do ${d}`, frzOnS: 'Kada dođete u teretanu, zamrzavanje se samo skida.', frzPlan: (d) => `Zamrzavanje od ${d}`, unfrz: 'Odmrzni', unfrzQ: 'Skinuti zamrzavanje? Neiskorišćeni dani se vraćaju.', frzDone: 'Članarina je zamrznuta', unfrzDone: 'Zamrzavanje je skinuto', frzErr: 'Nije moguće zamrznuti', inGym: 'U teretani', since: (t) => `od ${t} · ne zaboravite izlaz`, mVisits: 'Dolazaka ovog meseca', mTime: 'Vreme u teretani', h: 'h', min: 'min',
    last: 'Poslednji dolasci', all: 'Sve', noVisits: 'Još nema dolazaka', calV: 'Bio u teretani', calP: 'Članarina', tabs: ['Kartica', 'Istorija', 'Profil', 'Teretana'],
    scanT: 'Usmerite kameru na QR kod na ulazu', scanS: 'Kod visi pored recepcije i na vratima', scanLoginT: 'Usmerite kameru na QR kod', scanLoginS: 'Kod je na ekranu administratora',
    camOn: 'Uključi kameru', camDen: 'Pristup kameri je zabranjen. U Chrome-u pritisnite ikonicu levo od adrese → Dozvole → Kamera → Dozvoli, pa pritisnite „Uključi kameru“.', camBusy: 'Kamera je zauzeta drugom aplikacijom ili karticom. Zatvorite je i pritisnite „Uključi kameru“.', photo: 'Fotografiši QR kod', photoT: 'Skeniranje preko fotografije', photoS: 'Pritisnite dugme, uperite kameru u QR kod i snimite fotografiju — kod se prepoznaje automatski.', photoErr: 'Kod nije prepoznat. Fotografišite ga bliže i ravno, da ceo kvadrat stane u kadar.', photoWait: 'Prepoznajem kod…',
    camNo: 'Kamera nije dostupna', camNoS: 'Dozvolite pristup kameri u podešavanjima pregledača. Ili otvorite običnu kameru telefona i skenirajte kod — link će se otvoriti sam.', manual: 'Ili nalepite link iz koda', go: 'Potvrdi',
    debtL: 'Moj dug za mini-bar', feeL: 'Moj dug za članarinu', feeB: (s) => `Članarina: ${s} din za plaćanje`, paidL: 'Plaćeno', ofL: 'od', debtTot: 'Ukupno za plaćanje', debtSee: 'Spisak u profilu', pcs: 'kom.', debtB: (s) => `Mini-bar: ${s} din za plaćanje`, debtBS: 'Platite na recepciji danas ili pri sledećem dolasku.',
    inT: 'Ulaz upisan', inExp: (d) => `Članarina je istekla${d ? ' ' + d : ''}. Produžite je na recepciji.`, inS: (n) => `Dobar trening! Članarina važi još ${n} ${pl(n, 'dan', 'dana', 'dana')}.`, outT: 'Izlaz upisan', outS: 'Vreme u teretani danas', already: 'Već ste u teretani', alreadyS: 'Ulaz je upisan pre manje od 2 minuta.',
    deniedT: 'Članarina je istekla', deniedS: (d) => `Važila je do ${d}. Produžite je na recepciji — administrator vidi vaš dolazak.`, noneS: 'Obratite se recepciji za članarinu.',
    badDoorT: 'Kod nije prihvaćen', badDoor: 'Ovo nije X-GYM kod sa vrata, ili je kod istekao. Pokušajte ponovo.', ok: 'U redu',
    kbT: (n) => n > 1 ? 'Vaši ključevi' : 'Vaš ključ', kbS: 'Uzeto za ovaj trening · vratite na recepciju pri izlasku', kbM: 'Muška svlačionica', kbF: 'Ženska svlačionica',
    keyT: 'Ključevi ormarića', keyS: 'Koliko ključeva ste uzeli i brojevi sa privezaka. Za svaki privezak možete izabrati svlačionicu.', keyM: 'Muška', keyF: 'Ženska', keyCnt: 'Koliko ključeva', mL: 'M', fL: 'Ž', keyDup: 'Isti broj je upisan dva puta.', keyGo: 'Potvrdi ulaz', keyNone: 'Danas bez ormarića', keyTaken: (n) => `Ormarić ${n} je zauzet — uzmite drugi ključ.`, keyBrokenT: (n) => `Ormarić ${n} ne radi`, keyBrokenS: 'Brava je pokvarena ili je ključ izgubljen. Uzmite drugi ključ na recepciji.', keyBrokenB: 'Uneću drugi broj', keyBad: (m) => `Upišite broj od 1 do ${m}.`, keyIn: (l) => l.length > 1 ? `Ključevi ${l.join(', ')}` : `Ključ ${l[0]}`,
    byeDay: 'Prijatan dan!', byeEve: 'Prijatno veče!', byeNight: 'Laku noć!', byeKey: (k) => k > 1 ? 'Vratite ključeve na mesto' : 'Vratite ključ na mesto', byeKeyS: (l) => l.length > 1 ? `Okačite ključeve ${l.join(', ')} na tablu kod recepcije` : `Okačite ključ ${l[0]} na tablu kod recepcije`, byeTime: 'Trening danas', byeMonth: 'Dolazaka ovog meseca',
    byeMot: ['Odličan posao. Vidimo se sledeći put!', 'Svaki trening se računa.', 'Telo pamti svaki dolazak.', 'Danas jači nego juče.', 'Odmorite se — mišići rastu u odmoru.'],
    actT: 'Dobrodošli u X‑GYM!', actS: 'Kartica je sačuvana u telefonu. Sledeći put samo skenirajte kod na ulazu.', codeUsed: 'Ovaj kod je već iskorišćen. Zamolite administratora za novi.', codeExp: 'Kod je istekao. Zamolite administratora za novi.', codeBad: 'Kod nije ispravan.',
    needLogin: 'Prvo se prijavite: administrator će vam pokazati QR kod.',
    histT: 'Istorija', visitsM: (n) => `Dolazaka: ${n}`, wd: ['Pon', 'Uto', 'Sre', 'Čet', 'Pet', 'Sub', 'Ned'],
    months: ['januar', 'februar', 'mart', 'april', 'maj', 'jun', 'jul', 'avgust', 'septembar', 'oktobar', 'novembar', 'decembar'], auto: 'auto-izlaz',
    rmSoon: (n) => `Do isteka članarine još ${n} ${pl(n, 'dan', 'dana', 'dana')}`, rmToday: 'Danas je poslednji dan članarine', rmEnded: (d) => `Članarina je istekla ${d}`, rmS: 'Produžite je na recepciji — dovoljno je da kažete ime.',
    nT: 'Obaveštenja', nOn: 'Uključi obaveštenja', nOnS: 'Telefon će pitati za dozvolu', nExp: 'Članarina ističe za 3 dana', nClose: 'Teretana se zatvara za 30 min (ako ste u sali)', nSched: 'Promene radnog vremena i praznici', nBday: 'Čestitka za rođendan', nTest: 'Pošalji primer', nSent: 'Primer je poslat — pogledajte obaveštenja', nDenied: 'Obaveštenja su blokirana u podešavanjima telefona za ovaj sajt', nIos: 'Na iPhone-u obaveštenja rade kada je aplikacija dodata na početni ekran', nNo: 'Ovaj pregledač ne podržava obaveštenja (potreban je HTTPS)', nOff: 'Obaveštenja su isključena',
    insT: 'Instalirajte aplikaciju', insS: 'Prvo instalirajte X-GYM na telefon, pa ga otvorite sa ekrana i skenirajte QR — prijavljujete se samo jednom.', insBtn: 'Instaliraj', insA: 'Android: Chrome → ⋮ → „Instaliraj aplikaciju“', insI: 'iPhone: Safari → „Deli“ → „Dodaj na početni ekran“', insSkip: 'Nastavi u pregledaču',
    profT: 'Profil', lang: 'Jezik', phone: 'Telefon', bday: 'Rođendan', gym: 'Teretana', hours: 'Radno vreme', wdH: 'Pon – Pet', weH: 'Sub – Ned', call: 'Pozovi', map: 'Kako do nas', logout: 'Odjava sa ovog telefona',
    logoutQ: 'Odjaviti se? Za ponovnu prijavu treba vam novi QR kod od administratora.', install: 'Dodajte X-GYM na početni ekran — otvara se kao aplikacija.', installBtn: 'Dodaj', iosInstall: 'Safari: Podeli → „Dodaj na početni ekran“',
    netT: 'Nema veze', net: 'Nema interneta. Povežite se na Wi-Fi teretane.', theme: 'Tema', th: { system: 'Sistem', light: 'Svetla', dark: 'Tamna' }, rot: 'Okrenite telefon uspravno',
  },
  ru: {
    iosTip: 'Совет: код на двери сканируйте обычной камерой iPhone и нажмите ссылку X-GYM — без запроса разрешения.', insTi: 'X-GYM на iPhone', insSi: 'На iPhone X-GYM работает прямо в Safari — ничего устанавливать не нужно.', insIi: ['На ресепшене попросите QR для входа, наведите на него обычную камеру iPhone и нажмите ссылку.', 'У входа наведите камеру на код на двери и нажмите ссылку X-GYM — приход отмечен.', 'Сохраните x-gym.rs/app в закладки Safari.'], insGo: 'Продолжить', scanIos: 'Или наведите на код обычную камеру iPhone',
    loginT: 'Вход в клубную карту', loginS: 'Отсканируйте QR-код, который администратор покажет на экране ресепшена.',
    steps: ['Администратор нажимает «Выдать доступ»', 'Вы сканируете QR с его экрана', 'Карта сохраняется в телефоне'], loginBtn: 'Сканировать QR для входа',
    loginNote: 'Без SMS и паролей. Код одноразовый и действует 10 минут. Новый телефон — администратор выдаст новый код.',
    hi: ['Доброе утро,', 'Добрый день,', 'Добрый вечер,'], active: 'Активен', expired: 'Истёк', expiring: 'Истекает', until: (d) => `Действует до ${d}`, left: (n) => `Осталось ${n} ${pl(n, 'день', 'дня', 'дней')}`, of: (n) => `из ${n}`,
    staff: 'Сотрудник', wDays: 'Рабочих дней в этом месяце', wTime: 'Рабочее время', atWork: 'На работе', staffS: 'Приход и уход по QR-коду записываются как рабочее время.',
    noMem: 'Нет активного абонемента', expS: 'Продлите абонемент на ресепшене', scanIn: 'Сканировать QR — вход', scanOut: 'Сканировать QR — выход',
    frzBtn: 'Заморозить абонемент', frzT: 'Заморозка', frzS: (n) => `Заболели или уезжаете? Поставьте абонемент на паузу — дни паузы добавятся в конец, вы ничего не теряете.`, frzRule: (n) => `Самостоятельно можно заморозить не больше ${n / 7} недель на один абонемент, без продления. Дольше (долгая болезнь, длительная поездка) — только по согласованию с владельцем зала: обратитесь на ресепшен.`, frzDays: (n) => `${n} дней`, frzStart: ['С сегодня', 'С завтра'], frzWhy: ['Болезнь', 'Поездка', 'Другое'], frzEnd: (d) => `Абонемент продлится до ${d}`, frzOk: 'Заморозить', frzLeft: (n) => `Осталось: ${n} дн.`, frzNone: 'Две недели заморозки по этому абонементу уже использованы. Дольше — по согласованию с владельцем, на ресепшене.', frozen: 'Заморожен', frzOn: (d) => `Заморожен до ${d}`, frzOnS: 'Когда придёте в зал, заморозка снимется сама.', frzPlan: (d) => `Заморозка с ${d}`, unfrz: 'Разморозить', unfrzQ: 'Снять заморозку? Неиспользованные дни вернутся.', frzDone: 'Абонемент заморожен', unfrzDone: 'Заморозка снята', frzErr: 'Не удалось заморозить', inGym: 'Вы в зале', since: (t) => `с ${t} · не забудьте отметить выход`, mVisits: 'Посещений в этом месяце', mTime: 'Время в зале', h: 'ч', min: 'мин',
    last: 'Последние посещения', all: 'Все', noVisits: 'Посещений пока нет', calV: 'Был в зале', calP: 'Абонемент', tabs: ['Карта', 'История', 'Профиль', 'Зал'],
    scanT: 'Наведите камеру на QR-код у входа', scanS: 'Код висит на стойке ресепшена и на двери', scanLoginT: 'Наведите камеру на QR-код', scanLoginS: 'Код на экране администратора',
    camOn: 'Включить камеру', camDen: 'Доступ к камере запрещён. В Chrome нажмите значок слева от адреса → Разрешения → Камера → Разрешить, затем «Включить камеру».', camBusy: 'Камера занята другим приложением или вкладкой. Закройте её и нажмите «Включить камеру».', photo: 'Сфотографировать QR-код', photoT: 'Сканирование через фото', photoS: 'Нажмите кнопку, наведите камеру на QR-код и сделайте снимок — код распознается автоматически.', photoErr: 'Код не распознан. Сфотографируйте ближе и ровнее, чтобы весь квадрат попал в кадр.', photoWait: 'Распознаю код…',
    camNo: 'Камера недоступна', camNoS: 'Разрешите доступ к камере в настройках браузера. Или откройте обычную камеру телефона и отсканируйте код — ссылка откроется сама.', manual: 'Или вставьте ссылку из кода', go: 'Готово',
    debtL: 'Мой долг за мини-бар', feeL: 'Мой долг за абонемент', feeB: (s) => `Абонемент: ${s} din к оплате`, paidL: 'Уплачено', ofL: 'из', debtTot: 'Итого к оплате', debtSee: 'Список в профиле', pcs: 'шт.', debtB: (s) => `Мини-бар: ${s} din к оплате`, debtBS: 'Оплатите на ресепшене сегодня или в следующий визит.',
    inT: 'Вход отмечен', inExp: (d) => `Абонемент закончился${d ? ' ' + d : ''}. Продлите его на ресепшене.`, inS: (n) => `Хорошей тренировки! Абонемент действует ещё ${n} ${pl(n, 'день', 'дня', 'дней')}.`, outT: 'Выход отмечен', outS: 'Время в зале сегодня', already: 'Вы уже в зале', alreadyS: 'Вход отмечен меньше 2 минут назад.',
    deniedT: 'Абонемент истёк', deniedS: (d) => `Он действовал до ${d}. Продлите его на ресепшене — администратор видит ваш приход.`, noneS: 'Обратитесь на ресепшен, чтобы оформить абонемент.',
    badDoorT: 'Код не подошёл', badDoor: 'Это не код X-GYM с двери, или код устарел. Попробуйте ещё раз.', ok: 'Понятно',
    kbT: (n) => n > 1 ? 'Ваши ключи' : 'Ваш ключ', kbS: 'Взяты на эту тренировку · верните на ресепшен при выходе', kbM: 'Мужская раздевалка', kbF: 'Женская раздевалка',
    keyT: 'Ключи от шкафчика', keyS: 'Сколько ключей взяли и номера с бирок. Для каждой бирки можно выбрать свою раздевалку.', keyM: 'Мужская', keyF: 'Женская', keyCnt: 'Сколько ключей', mL: 'М', fL: 'Ж', keyDup: 'Один и тот же номер введён дважды.', keyGo: 'Подтвердить вход', keyNone: 'Сегодня без шкафчика', keyTaken: (n) => `Шкафчик ${n} занят — возьмите другой ключ.`, keyBrokenT: (n) => `Шкафчик ${n} не работает`, keyBrokenS: 'Замок сломан или ключ потерян. Возьмите, пожалуйста, другой ключ на ресепшене.', keyBrokenB: 'Ввести другой номер', keyBad: (m) => `Введите номер от 1 до ${m}.`, keyIn: (l) => l.length > 1 ? `Ключи ${l.join(', ')}` : `Ключ ${l[0]}`,
    byeDay: 'Хорошего дня!', byeEve: 'Хорошего вечера!', byeNight: 'Спокойной ночи!', byeKey: (k) => k > 1 ? 'Верните ключи на место' : 'Верните ключ на место', byeKeyS: (l) => l.length > 1 ? `Повесьте ключи ${l.join(', ')} на доску у ресепшена` : `Повесьте ключ ${l[0]} на доску у ресепшена`, byeTime: 'Тренировка сегодня', byeMonth: 'Посещений в этом месяце',
    byeMot: ['Отличная работа. До встречи!', 'Каждая тренировка на счету.', 'Тело помнит каждый приход.', 'Сегодня сильнее, чем вчера.', 'Отдыхайте — мышцы растут во время отдыха.'],
    actT: 'Добро пожаловать в X‑GYM!', actS: 'Карта сохранена в телефоне. В следующий раз просто сканируйте код у входа.', codeUsed: 'Этот код уже использован. Попросите администратора выдать новый.', codeExp: 'Код истёк. Попросите администратора выдать новый.', codeBad: 'Код не подходит.',
    needLogin: 'Сначала войдите: администратор покажет вам QR-код.',
    histT: 'История', visitsM: (n) => `Посещений: ${n}`, wd: ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'],
    months: ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'], auto: 'авто-выход',
    rmSoon: (n) => `Абонементу осталось ${n} ${pl(n, 'день', 'дня', 'дней')}`, rmToday: 'Сегодня последний день абонемента', rmEnded: (d) => `Абонемент закончился ${d}`, rmS: 'Продлите его на ресепшене — достаточно назвать имя.',
    nT: 'Уведомления', nOn: 'Включить уведомления', nOnS: 'Телефон спросит разрешение', nExp: 'Абонемент заканчивается через 3 дня', nClose: 'Зал закроется через 30 минут (если вы в зале)', nSched: 'Изменения графика работы и праздники', nBday: 'Поздравление с днём рождения', nTest: 'Прислать пример', nSent: 'Пример отправлен — посмотрите уведомления', nDenied: 'Уведомления запрещены в настройках телефона для этого сайта', nIos: 'На iPhone уведомления работают, когда приложение добавлено на экран «Домой»', nNo: 'Этот браузер не поддерживает уведомления (нужен HTTPS)', nOff: 'Уведомления выключены',
    insT: 'Установите приложение', insS: 'Сначала установите X-GYM на телефон, откройте его с экрана и отсканируйте QR — войти нужно только один раз.', insBtn: 'Установить', insA: 'Android: Chrome → ⋮ → «Установить приложение»', insI: 'iPhone: Safari → «Поделиться» → «На экран Домой»', insSkip: 'Продолжить в браузере',
    profT: 'Профиль', lang: 'Язык', phone: 'Телефон', bday: 'День рождения', gym: 'Зал', hours: 'Время работы', wdH: 'Пн – Пт', weH: 'Сб – Вс', call: 'Позвонить', map: 'Как добраться', logout: 'Выйти на этом телефоне',
    logoutQ: 'Выйти? Чтобы войти снова, понадобится новый QR-код от администратора.', install: 'Добавьте X-GYM на экран телефона — откроется как приложение.', installBtn: 'Добавить', iosInstall: 'Safari: Поделиться → «На экран Домой»',
    netT: 'Нет связи', net: 'Нет интернета. Подключитесь к Wi-Fi зала.', theme: 'Тема', th: { system: 'Системная', light: 'Светлая', dark: 'Тёмная' }, rot: 'Поверните телефон вертикально',
  },
  en: {
    iosTip: 'Tip: scan the code on the door with the regular iPhone camera and tap the X-GYM link — no permission prompt.', insTi: 'X-GYM on iPhone', insSi: 'On iPhone X-GYM works right in Safari — nothing to install.', insIi: ['At reception ask for the sign-in QR, point the regular iPhone camera at it and tap the link.', 'At the entrance point the camera at the code on the door and tap the X-GYM link — your visit is recorded.', 'Bookmark x-gym.rs/app in Safari.'], insGo: 'Continue', scanIos: 'Or point the regular iPhone camera at the code',
    loginT: 'Sign in to your club card', loginS: 'Scan the QR code the receptionist shows you on their screen.',
    steps: ['Reception clicks “Give access”', 'You scan the QR on their screen', 'Your card stays on the phone'], loginBtn: 'Scan QR to sign in',
    loginNote: 'No SMS, no passwords. The code is single-use and valid for 10 minutes. New phone — reception gives you a new code.',
    hi: ['Good morning,', 'Good afternoon,', 'Good evening,'], active: 'Active', expired: 'Expired', expiring: 'Expiring', until: (d) => `Valid until ${d}`, left: (n) => `${n} day${n === 1 ? '' : 's'} left`, of: (n) => `of ${n}`,
    staff: 'Staff', wDays: 'Working days this month', wTime: 'Working time', atWork: 'At work', staffS: 'Check-in and check-out with the QR code are recorded as working time.',
    noMem: 'No active membership', expS: 'Renew your membership at reception', scanIn: 'Scan QR — check in', scanOut: 'Scan QR — check out',
    frzBtn: 'Freeze membership', frzT: 'Freeze', frzS: (n) => `Ill or travelling? Pause your membership — the paused days are added at the end, you lose nothing.`, frzRule: (n) => `You can freeze on your own for up to ${n / 7} weeks per membership, with no extension. A longer pause (long illness, long trip) is only possible by agreement with the gym owner — please ask at reception.`, frzDays: (n) => `${n} days`, frzStart: ['From today', 'From tomorrow'], frzWhy: ['Illness', 'Travel', 'Other'], frzEnd: (d) => `Membership valid until ${d}`, frzOk: 'Freeze', frzLeft: (n) => `Left: ${n} d`, frzNone: 'You have used the 2 weeks of freeze for this membership. For a longer pause, agree with the owner at reception.', frozen: 'Frozen', frzOn: (d) => `Frozen until ${d}`, frzOnS: 'When you come to the gym, the freeze ends automatically.', frzPlan: (d) => `Freeze from ${d}`, unfrz: 'Unfreeze', unfrzQ: 'End the freeze? Unused days come back.', frzDone: 'Membership frozen', unfrzDone: 'Freeze ended', frzErr: 'Could not freeze', inGym: 'You are in the gym', since: (t) => `since ${t} · don't forget to check out`, mVisits: 'Visits this month', mTime: 'Time in the gym', h: 'h', min: 'min',
    last: 'Recent visits', all: 'All', noVisits: 'No visits yet', calV: 'Visited', calP: 'Membership', tabs: ['Card', 'History', 'Profile', 'Gym'],
    scanT: 'Point the camera at the QR code at the entrance', scanS: 'The code is at reception and on the door', scanLoginT: 'Point the camera at the QR code', scanLoginS: 'The code is on the receptionist’s screen',
    camOn: 'Turn on camera', camDen: 'Camera access is blocked. In Chrome tap the icon left of the address → Permissions → Camera → Allow, then tap “Turn on camera”.', camBusy: 'The camera is busy in another app or tab. Close it and tap “Turn on camera”.', photo: 'Take a photo of the QR code', photoT: 'Scan with a photo', photoS: 'Tap the button, point the camera at the QR code and take a photo — the code is read automatically.', photoErr: 'Code not recognised. Take the photo closer and straighter so the whole square fits in the frame.', photoWait: 'Reading the code…',
    camNo: 'Camera unavailable', camNoS: 'Allow camera access in your browser settings. Or open the regular phone camera and scan the code — the link opens by itself.', manual: 'Or paste the link from the code', go: 'Done',
    debtL: 'My mini-bar debt', feeL: 'My membership debt', feeB: (s) => `Membership: ${s} din to pay`, paidL: 'Paid', ofL: 'of', debtTot: 'Total to pay', debtSee: 'See the list in Profile', pcs: 'pcs', debtB: (s) => `Mini-bar: ${s} din to pay`, debtBS: 'Pay at reception today or on your next visit.',
    inT: 'Checked in', inExp: (d) => `Your membership ended${d ? ' on ' + d : ''}. Please renew it at reception.`, inS: (n) => `Have a great workout! Membership valid for ${n} more day${n === 1 ? '' : 's'}.`, outT: 'Checked out', outS: 'Time in the gym today', already: 'Already checked in', alreadyS: 'You checked in less than 2 minutes ago.',
    deniedT: 'Membership expired', deniedS: (d) => `It was valid until ${d}. Renew it at reception — they can see you arrived.`, noneS: 'Please ask reception about a membership.',
    badDoorT: 'Code not accepted', badDoor: 'This is not the X-GYM door code, or it has expired. Please try again.', ok: 'OK',
    kbT: (n) => n > 1 ? 'Your keys' : 'Your key', kbS: 'Taken for this workout · return them to reception when you leave', kbM: "Men's locker room", kbF: "Women's locker room",
    keyT: 'Locker keys', keyS: 'How many keys you took and the tag numbers. Each tag can have its own locker room.', keyM: 'Men', keyF: 'Women', keyCnt: 'How many keys', mL: 'M', fL: 'W', keyDup: 'The same number is entered twice.', keyGo: 'Confirm check-in', keyNone: 'No locker today', keyTaken: (n) => `Locker ${n} is taken — please take another key.`, keyBrokenT: (n) => `Locker ${n} is out of order`, keyBrokenS: 'The lock is broken or the key is lost. Please take another key at the reception.', keyBrokenB: 'Enter another number', keyBad: (m) => `Enter a number from 1 to ${m}.`, keyIn: (l) => l.length > 1 ? `Keys ${l.join(', ')}` : `Key ${l[0]}`,
    byeDay: 'Have a great day!', byeEve: 'Have a great evening!', byeNight: 'Good night!', byeKey: (k) => k > 1 ? 'Return your keys' : 'Return your key', byeKeyS: (l) => l.length > 1 ? `Hang keys ${l.join(', ')} back on the board at reception` : `Hang key ${l[0]} back on the board at reception`, byeTime: 'Workout today', byeMonth: 'Visits this month',
    byeMot: ['Great work. See you next time!', 'Every workout counts.', 'Your body remembers every visit.', 'Stronger today than yesterday.', 'Rest up — muscles grow while you rest.'],
    actT: 'Welcome to X‑GYM!', actS: 'Your card is saved on this phone. Next time just scan the code at the entrance.', codeUsed: 'This code was already used. Ask reception for a new one.', codeExp: 'The code has expired. Ask reception for a new one.', codeBad: 'Invalid code.',
    needLogin: 'Please sign in first: reception will show you a QR code.',
    histT: 'History', visitsM: (n) => `Visits: ${n}`, wd: ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'],
    months: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], auto: 'auto check-out',
    rmSoon: (n) => `Only ${n} day${n === 1 ? '' : 's'} of membership left`, rmToday: 'Today is the last day of your membership', rmEnded: (d) => `Membership ended on ${d}`, rmS: 'Renew it at the front desk — just tell them your name.',
    nT: 'Notifications', nOn: 'Turn on notifications', nOnS: 'Your phone will ask for permission', nExp: 'Membership ends in 3 days', nClose: 'The gym closes in 30 min (if you are inside)', nSched: 'Opening hours changes and holidays', nBday: 'Birthday greeting', nTest: 'Send a sample', nSent: 'Sample sent — check your notifications', nDenied: 'Notifications are blocked for this site in your phone settings', nIos: 'On iPhone notifications work when the app is added to the Home Screen', nNo: 'This browser does not support notifications (HTTPS required)', nOff: 'Notifications are off',
    insT: 'Install the app', insS: 'Install X-GYM on your phone first, open it from the home screen and scan the QR — you sign in once.', insBtn: 'Install', insA: 'Android: Chrome → ⋮ → “Install app”', insI: 'iPhone: Safari → “Share” → “Add to Home Screen”', insSkip: 'Continue in the browser',
    profT: 'Profile', lang: 'Language', phone: 'Phone', bday: 'Birthday', gym: 'Gym', hours: 'Opening hours', wdH: 'Mon – Fri', weH: 'Sat – Sun', call: 'Call', map: 'Directions', logout: 'Sign out on this phone',
    logoutQ: 'Sign out? To sign in again you will need a new QR code from reception.', install: 'Add X-GYM to your home screen — it opens like an app.', installBtn: 'Add', iosInstall: 'Safari: Share → “Add to Home Screen”',
    netT: 'No connection', net: 'No internet. Connect to the gym Wi-Fi.', theme: 'Theme', th: { system: 'System', light: 'Light', dark: 'Dark' }, rot: 'Turn your phone upright',
  },
};
function pl(n, one, few, many) { const a = Math.abs(n) % 100, b = a % 10; if (a > 10 && a < 20) return many; if (b > 1 && b < 5) return few; if (b === 1) return one; return many; }
const guessLang = () => { const n = (navigator.language || 'sr').slice(0, 2); return n === 'ru' || n === 'uk' || n === 'be' ? 'ru' : n === 'sr' || n === 'hr' || n === 'bs' ? 'sr' : 'en'; };
let lang = L[localStorage.xg_lang] ? localStorage.xg_lang : guessLang();
let t = L[lang];
const app = $('#app');
const st = { token: localStorage.xg_token || null, me: null, tab: 'home', month: null, deferredInstall: null };
const call = (path, opts = {}) => api(path, { ...opts, token: st.token });
const dur = (m) => m >= 60 ? `${Math.floor(m / 60)} ${t.h} ${String(m % 60).padStart(2, '0')}` : `${m} ${t.min}`;
const minsSince = (ts) => { const now = new Date(new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Belgrade', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).format(new Date()).replace(' ', 'T') + 'Z'); return Math.max(0, Math.round((now - new Date(ts.replace(' ', 'T') + 'Z')) / 60000)); };
const setLang = (l) => { lang = l; t = L[l]; localStorage.xg_lang = l; document.documentElement.lang = l; drawRot(); if (NATIVE) native({ type: 'lang', lang: l }); if (st.token) call('/api/app/lang', { method: 'POST', body: { lang: l } }).catch(() => {}); };
document.documentElement.lang = lang;

const themePref = () => { try { return localStorage.xg_theme || 'system'; } catch { return 'system'; } };
const sysLight = matchMedia('(prefers-color-scheme: light)');
function applyTheme() {
  const p = themePref(), v = p === 'system' ? (sysLight.matches ? 'light' : 'dark') : p;
  document.documentElement.dataset.theme = v;
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', v === 'light' ? '#f3f3ef' : '#0b0b0c');
  if (NATIVE) native({ type: 'theme', dark: v !== 'light' });
}
applyTheme();
sysLight.addEventListener('change', applyTheme);

const isPhone = !NATIVE && matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 740;
const ROT_IC = '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><rect x="20" y="8" width="24" height="44" rx="5"/><path d="M29 46h6"/><path d="M52 22a20 20 0 0 1 0 20"/><path d="M52 42l-4-1 1 4"/></svg>';
const ROT_CSS = '#rot{position:fixed;inset:0;z-index:2147483000;display:none;align-items:center;justify-content:center;background:#0b0b0c;color:#fff;text-align:center;padding:24px;font-family:inherit}#rot.on{display:flex}#rot>div{display:flex;flex-direction:column;align-items:center;gap:16px;max-width:320px}#rot svg{width:64px;height:64px;color:#d4f53c;animation:rotnudge 2.4s ease-in-out infinite}#rot b{font-size:19px;line-height:1.3;font-weight:700}html.rot-on,html.rot-on body{overflow:hidden}@keyframes rotnudge{0%,35%{transform:rotate(-90deg)}60%,100%{transform:rotate(0)}}';
function drawRot() {
  let el = document.getElementById('rot');
  if (!isPhone) { el?.remove(); document.getElementById('rot-css')?.remove(); return; }
  if (!document.getElementById('rot-css')) { const cs = document.createElement('style'); cs.id = 'rot-css'; cs.textContent = ROT_CSS; document.head.appendChild(cs); }
  if (!el) { el = document.createElement('div'); el.id = 'rot'; el.style.display = 'none'; el.setAttribute('aria-live', 'polite'); document.body.appendChild(el); }
  el.innerHTML = `<div>${ROT_IC}<b>${t.rot}</b></div>`;
  syncRot();
}
function syncRot() {
  const el = document.getElementById('rot'); if (!el) return;
  const o = screen.orientation?.type;
  const land = o ? o.startsWith('landscape') : Math.abs(window.orientation || 0) === 90;
  el.classList.toggle('on', land); el.style.display = land ? 'flex' : 'none';
  document.documentElement.classList.toggle('rot-on', land);
}
try { screen.orientation?.lock?.('portrait').catch(() => {}); } catch {}
drawRot();
if (NATIVE) native({ type: 'lang', lang });
addEventListener('resize', syncRot);
screen.orientation?.addEventListener?.('change', syncRot);
addEventListener('orientationchange', () => setTimeout(syncRot, 200));

const hms = (s) => { s = Math.max(0, s | 0); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return `${h}:${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
const belgradeNowMs = () => Date.parse(new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Belgrade', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).format(new Date()).replace(' ', 'T') + 'Z');
const secsSince = (ts) => Math.max(0, Math.floor((belgradeNowMs() - Date.parse(ts.replace(' ', 'T') + 'Z')) / 1000));
const todayStr = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Belgrade' }).format(new Date());
const notices = (list) => (list || []).map(x => `<div class="notice"><span class="em">${esc(x.icon || '📌')}</span><span><b>${specialWhen(x, lang, todayStr())} · ${esc(specialTitle(x, lang))}</b><br>${esc(specialHours(x, lang))}${specialNote(x) ? ' · ' + esc(specialNote(x)) : ''}</span></div>`).join('');

const isStandalone = () => NATIVE || matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIosDev = () => !/android/i.test(navigator.userAgent) && (/iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
const iosWeb = () => !NATIVE && isIosDev() && !isStandalone();
function installScreen() {
  const ios = isIosDev();
  if (ios) {
    app.innerHTML = `<div class="scr login"><div class="hero"></div><div class="body">
    ${GLOGO('glow')}
    <h1>${t.insTi}</h1><p>${t.insSi}</p>
    <div class="insteps">${t.insIi.map((x, i) => `<div><b class="insn">${i + 1}</b><span>${x}</span></div>`).join('')}</div>
    <button class="bigbtn" id="isk">${t.insGo}</button>
    <div class="lsw">${['sr', 'ru', 'en'].map(l => `<button data-l="${l}" class="${l === lang ? 'on' : ''}">${l.toUpperCase()}</button>`).join('')}</div>
  </div></div>`;
    $$('.lsw button').forEach(b => b.onclick = () => { setLang(b.dataset.l); installScreen(); });
    $('#isk').onclick = () => { st.skipInstall = true; loginScreen(); };
    return;
  }
  app.innerHTML = `<div class="scr login"><div class="hero"></div><div class="body">
    ${GLOGO('glow')}
    <h1>${t.insT}</h1><p>${t.insS}</p>
    ${!ios && st.deferredInstall ? `<button class="bigbtn" id="ib">${ic('down')}${t.insBtn}</button>` : ''}
    <div class="insteps"><div>${ic('phone')}<span>${ios ? t.insI : t.insA}</span></div></div>
    <button class="bigbtn out" id="isk">${t.insSkip}</button>
    <div class="lsw">${['sr', 'ru', 'en'].map(l => `<button data-l="${l}" class="${l === lang ? 'on' : ''}">${l.toUpperCase()}</button>`).join('')}</div>
  </div></div>`;
  $$('.lsw button').forEach(b => b.onclick = () => { setLang(b.dataset.l); installScreen(); });
  $('#ib') && ($('#ib').onclick = async () => { const d = st.deferredInstall; st.deferredInstall = null; d.prompt(); const r = await d.userChoice.catch(() => ({})); if (r.outcome !== 'accepted') installScreen(); });
  $('#isk').onclick = () => { st.skipInstall = true; loginScreen(); };
}
const FIRST_Q = location.search;
function loginScreen(msg) {
  if (!isStandalone() && !st.skipInstall && (/[?&]install\b/.test(FIRST_Q) || !FIRST_Q)) return installScreen();
  app.innerHTML = `<div class="scr login"><div class="hero"></div><div class="body">
    ${GLOGO('glow')}
    <h1>${t.loginT}</h1><p>${t.loginS}</p>
    ${msg ? `<div class="note" style="color:var(--red)">${ic('bell')}<span>${esc(msg)}</span></div>` : ''}
    <button class="bigbtn" id="sc">${ic('scan')}${t.loginBtn}</button>
    ${iosWeb() ? `<div class="install">${ic('scan')}<span>${t.scanIos}</span></div>` : ''}
    <div class="lsw">${['sr', 'ru', 'en'].map(l => `<button data-l="${l}" class="${l === lang ? 'on' : ''}">${l.toUpperCase()}</button>`).join('')}</div>
  </div></div>`;
  $('#sc').onclick = () => scanner('login');
  $$('.lsw button').forEach(b => b.onclick = () => { setLang(b.dataset.l); loginScreen(msg); });
}

function tabbar() {
  return `<nav class="tabbar">
    <a href="#home" class="${st.tab === 'home' ? 'on' : ''}">${ic('card')}${t.tabs[0]}</a>
    <a href="#history" class="${st.tab === 'history' ? 'on' : ''}">${ic('hist')}${t.tabs[1]}</a>
    <a class="fab" id="fab" aria-label="QR">${ic('scan')}</a>
    <a href="#gym" class="${st.tab === 'gym' ? 'on' : ''}">${ic('pin')}${t.tabs[3]}</a>
    <a href="#profile" class="${st.tab === 'profile' ? 'on' : ''}">${ic('user')}${t.tabs[2]}</a></nav>`;
}
const avaHtml = (c, cls = '') => `<span class="ava ${cls}" ${c.has_photo ? `style="background-image:url(${st.photo || ''})"` : ''}>${c.has_photo ? '' : esc((c.first_name[0] + (c.last_name?.[0] || '')).toUpperCase())}</span>`;
async function loadPhoto() {
  if (!st.me?.client.has_photo || st.photo) return;
  const r = await fetch('/api/app/photo', { headers: { Authorization: 'Bearer ' + st.token } }).catch(() => null);
  if (r?.ok) { st.photo = URL.createObjectURL(await r.blob()); $$('.ava').forEach(a => { a.style.backgroundImage = `url(${st.photo})`; a.textContent = ''; }); }
}

function rmd(c, ok, fza) {
  if (fza || !c.end_date || c.staff) return '';
  const dl = c.days_left;
  if (ok && dl > 3) return '';
  const k = !ok ? 'bad' : 'wn';
  const title = !ok ? t.rmEnded(dmy(c.end_date)) : dl <= 1 ? t.rmToday : t.rmSoon(dl);
  return `<div class="rmd ${k}">${ic(!ok ? 'lock' : 'clock')}<div><b>${title}</b><small>${t.rmS}</small></div>${pushOk() && Notification.permission !== 'granted' ? `<a href="#profile" class="rmb">${ic('bell')}</a>` : ''}</div>`;
}

const fmtN = (n) => String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
async function home() {
  const d = st.me;
  const c = d.client;
  const hour = +new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Belgrade', hour: '2-digit', hour12: false }).format(new Date());
  const hi = t.hi[hour < 12 ? 0 : hour < 18 ? 1 : 2];
  const sf = c.status === 'staff';
  const ok = sf || c.status === 'active' || c.status === 'expiring';
  const fz = c.freeze, fza = fz?.active;
  const cls = fza ? 'fz' : ok ? (c.status === 'expiring' ? 'wn' : '') : 'exp';
  const pct = ok ? Math.max(3, Math.min(100, c.days_left / (c.period_days || c.plan?.days || 30) * 100)) : 0;
  const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const standalone = isStandalone();
  app.innerHTML = `<div class="scr">
    <div class="top"><div><div class="hi">${hi}</div><h2>${esc(c.first_name)}</h2></div>${avaHtml(c)}</div>
    <div class="mcard ${cls}"><div class="r1"><span class="club">${GLOGO()}<span>Novi Sad</span></span><span class="st">● ${fza ? t.frozen : ok ? t[c.status] : t.expired}</span></div>
      <div class="type">${esc(sf ? (roleName(c.staff_role, lang) || t.staff) : c.plan?.name || t.noMem)}</div>
      <div class="until">${sf ? t.staffS : `${c.end_date ? t.until(dmy(c.end_date)) : ''}${ok ? '' : `<br>${t.expS}`}`}</div>
      ${ok && !sf ? `<div class="bar"><i style="width:${pct}%"></i></div><div class="lr"><span>${t.left(c.days_left)}</span><span>${fz ? `❄ +${fz.days}` : t.of(c.period_days || c.plan?.days || '')}</span></div>` : ''}</div>
    ${fz ? `<div class="fzb">${ic('snow')}<div><b>${fza ? t.frzOn(dmy(fz.to)) : t.frzPlan(dmy(fz.from))}</b><small>${t.frzOnS}</small></div><button id="ufz">${t.unfrz}</button></div>` : ''}
    ${d.fee_debt ? `<a class="dbtb" href="#profile">${ic('cash')}<div><b>${esc(t.feeB(fmtN(d.fee_debt)))}</b><small>${t.debtBS}</small><small class="dsee">${t.debtSee} ›</small></div></a>` : ''}
    ${d.debt ? `<a class="dbtb" href="#profile">${ic('cash')}<div><b>${esc(t.debtB(fmtN(d.debt)))}</b><small>${t.debtBS}</small><small class="dsee">${t.debtSee} ›</small></div></a>` : ''}
    ${rmd(c, ok, fza)}
    ${c.in_gym ? `<div class="ingym"><span class="dot"></span><div><b id="tmr">${hms(secsSince(c.in_gym.since))}</b><small>${sf ? t.atWork : t.inGym} · ${t.since(hm(c.in_gym.since))}</small></div></div>` : ''}
    ${c.in_gym?.keys?.length ? `<div class="kbx"><div class="kbh"><span class="kbi">${KEY_IC}</span><div><b>${esc(t.kbT(c.in_gym.keys.length))}</b><small>${esc(t.kbS)}</small></div></div><div class="kbl">${c.in_gym.keys.map(k => `<div class="kbk ${String(k)[0] === 'F' ? 'f' : ''}"><div class="ktg"><img src="/shared/img/key-tag.jpg" alt=""><b>${esc(String(k).slice(1))}</b></div><small>${esc(String(k)[0] === 'F' ? t.kbF : t.kbM)}</small></div>`).join('')}</div></div>` : ''}
    ${notices((d.specials || []).filter(x => x.date <= new Date(Date.parse(todayStr()) + 7 * 864e5).toISOString().slice(0, 10)))}
    <button class="bigbtn ${c.in_gym ? 'exit' : ''}" id="sb">${ic(c.in_gym ? 'logout' : 'scan')}${c.in_gym ? t.scanOut : t.scanIn}</button>
    <div class="row2"><div class="box"><div class="k">${sf ? t.wDays : t.mVisits}</div><div class="v">${d.month_visits}</div></div><div class="box"><div class="k">${sf ? t.wTime : t.mTime}</div><div class="v">${Math.floor(d.month_minutes / 60)}<small>${t.h}</small> ${d.month_minutes % 60}<small>${t.min}</small></div></div></div>
    ${iosWeb() ? `<div class="install">${ic('scan')}<span>${t.iosTip}</span></div>` : !standalone ? `<div class="install">${ic('phone')}<span>${t.install}</span>${st.deferredInstall ? `<button id="inst">${t.installBtn}</button>` : ''}</div>` : ''}
    ${!fz && ok && !sf && !c.in_gym ? `<button class="fzlink" id="fzb">${ic('snow')}<span>${t.frzBtn}</span></button>` : ''}
    <div class="sec-h"><h3>${t.last}</h3><a href="#history">${t.all} →</a></div>
    <div class="vl">${d.last.length ? d.last.map(visitRow).join('') : `<div class="empty">${t.noVisits}</div>`}</div>
  </div>${tabbar()}`;
  $('#sb').onclick = () => scanner('door');
  $('#fab').onclick = () => scanner('door');
  $('#fzb') && ($('#fzb').onclick = freezeSheet);
  $('#ufz') && ($('#ufz').onclick = async () => { if (!confirm(t.unfrzQ)) return; try { await call('/api/app/unfreeze', { method: 'POST' }); toast(t.unfrzDone); await refresh(); home(); } catch { toast(t.frzErr, 'bad'); } });
  $('#inst') && ($('#inst').onclick = async () => { st.deferredInstall.prompt(); st.deferredInstall = null; });
  if (c.in_gym) {
    let n = 0;
    const iv = setInterval(async () => {
      const el = $('#tmr'); if (!el) return clearInterval(iv);
      el.textContent = hms(secsSince(c.in_gym.since));
      if (++n % 20 === 0 && document.visibilityState === 'visible') {
        try { await refresh(); const now = st.me.client || st.me; if (!now.in_gym || now.in_gym.visit_id !== c.in_gym.visit_id || st.me.debt !== d.debt || st.me.fee_debt !== d.fee_debt || now.end_date !== c.end_date) { clearInterval(iv); route(); } } catch {}
      }
    }, 1000);
  }
  loadPhoto();
}
async function freezeSheet() {
  const c = st.me.client;
  const f = await call('/api/app/freeze').catch(() => null);
  if (!f) return toast(t.net, 'bad');
  const left = f.max - f.used;
  const sel = { days: left >= 7 ? 7 : 0, from: 0, why: 0 };
  const ov = document.createElement('div'); ov.className = 'shov';
  document.body.appendChild(ov);
  const close = () => { ov.classList.remove('on'); setTimeout(() => ov.remove(), 220); };
  const draw = () => {
    const end = sel.days ? new Date(Date.parse(c.end_date) + sel.days * 864e5).toISOString().slice(0, 10) : c.end_date;
    ov.innerHTML = `<div class="sheet"><i class="grab"></i><div class="shh">${ic('snow')}<h3>${t.frzT}</h3><button class="shx" id="shx">${ic('x')}</button></div>
      <p class="shs">${t.frzS(f.max)}</p><div class="shrule">${ic('shield')}<span>${t.frzRule(f.max)}</span></div>
      ${left < 7 ? `<div class="shn">${t.frzNone}</div>` : `
      <div class="seg">${[7, 14].map(n => `<button data-d="${n}" class="${sel.days === n ? 'on' : ''}" ${n > left ? 'disabled' : ''}>${t.frzDays(n)}</button>`).join('')}</div>
      <div class="seg sm">${t.frzStart.map((x, i) => `<button data-f="${i}" class="${sel.from === i ? 'on' : ''}">${x}</button>`).join('')}</div>
      <div class="chips">${t.frzWhy.map((x, i) => `<button data-w="${i}" class="${sel.why === i ? 'on' : ''}">${x}</button>`).join('')}</div>
      <div class="shsum">${t.frzEnd(`<b>${dmy(end)}</b>`)}${f.used ? `<small>${t.frzLeft(left)}</small>` : ''}</div>
      <button class="bigbtn" id="fok" ${sel.days ? '' : 'disabled'}>${ic('snow')}${t.frzOk}</button>`}</div>`;
    $('#shx', ov).onclick = close;
    $$('[data-d]', ov).forEach(b => b.onclick = () => { sel.days = +b.dataset.d; draw(); });
    $$('[data-f]', ov).forEach(b => b.onclick = () => { sel.from = +b.dataset.f; draw(); });
    $$('[data-w]', ov).forEach(b => b.onclick = () => { sel.why = +b.dataset.w; draw(); });
    $('#fok', ov) && ($('#fok', ov).onclick = async (e) => {
      e.currentTarget.disabled = true;
      try { await call('/api/app/freeze', { method: 'POST', body: { days: sel.days, from: sel.from ? 'tomorrow' : 'today', reason: ['ill', 'trip', 'other'][sel.why] } }); close(); toast(t.frzDone); await refresh(); home(); }
      catch { toast(t.frzErr, 'bad'); e.currentTarget.disabled = false; }
    });
  };
  draw();
  ov.onclick = (e) => { if (e.target === ov) close(); };
  requestAnimationFrame(() => ov.classList.add('on'));
}
function visitRow(v) {
  const d = v.checkin_at.slice(0, 10);
  const wd = (new Date(d + 'T12:00:00Z').getUTCDay() + 6) % 7;
  const m = v.checkout_at ? Math.round((new Date(v.checkout_at.replace(' ', 'T')) - new Date(v.checkin_at.replace(' ', 'T'))) / 60000) : null;
  return `<div class="vi"><span class="d"><b>${+d.slice(8)}</b><small>${t.wd[wd]}</small></span><span class="t">${hm(v.checkin_at)} → ${v.checkout_at ? hm(v.checkout_at) : '…'}${v.auto_closed ? ` <small style="color:var(--dm)">· ${t.auto}</small>` : ''}${(() => { let k = []; try { k = JSON.parse(v.keys || '[]') || []; } catch {} return k.map(x => ` <span class="vk ${String(x)[0] === 'F' ? 'f' : ''}">${KEY_IC}${esc(keyLbl(x))}</span>`).join(''); })()}</span><span class="m">${m != null ? dur(m) : '●'}</span></div>`;
}

async function history() {
  const month = st.month || new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Belgrade' }).format(new Date()).slice(0, 7);
  st.month = month;
  const d = await call(`/api/app/history?month=${month}`);
  const [y, m] = month.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1)), days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const off = (first.getUTCDay() + 6) % 7;
  const vd = new Set(d.visits.map(v => +v.checkin_at.slice(8, 10)));
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Belgrade' }).format(new Date());
  const shift = (k) => { const x = new Date(Date.UTC(y, m - 1 + k, 15)); st.month = x.toISOString().slice(0, 7); history(); };
  app.innerHTML = `<div class="scr"><div class="top"><h2>${t.histT}</h2><span class="pill ok" style="background:rgba(212,245,60,.14);color:var(--acc)">${t.visitsM(d.visits.length)}</span></div>
    <div class="mon"><button id="pm">‹</button><b>${t.months[m - 1]} ${y}</b><button id="nm" ${month >= today.slice(0, 7) ? 'disabled style="opacity:.3"' : ''}>›</button></div>
    <div class="calm">${t.wd.map(w => `<span>${w}</span>`).join('')}${'<i class="e"></i>'.repeat(off)}${Array.from({ length: days }, (_, i) => { const ds = `${month}-${String(i + 1).padStart(2, '0')}`; return `<i class="${vd.has(i + 1) ? 'v' : ''} ${ds === today ? 't' : ''}">${i + 1}</i>`; }).join('')}</div>
    <div class="vl">${d.visits.length ? d.visits.map(visitRow).join('') : `<div class="empty">${t.noVisits}</div>`}</div>
  </div>${tabbar()}`;
  $('#pm').onclick = () => shift(-1);
  $('#nm').onclick = () => month < today.slice(0, 7) && shift(1);
  $('#fab').onclick = () => scanner('door');
}

function gym() {
  const g = st.me.gym, h = st.me.hours;
  app.innerHTML = `<div class="scr"><div class="top">${GLOGO('app-b glow')}<span class="ns">Novi Sad</span></div>
    <div style="border-radius:22px;height:200px;background:url(/shared/img/g1.jpg) center/cover"></div>
    ${notices(st.me.specials)}
    <div class="list">
      <div class="li">${ic('pin')}<span>${esc(g['address_' + lang] || g.address_sr)}</span></div>
      <div class="li">${ic('clock')}<span>${t.hours}<small>${t.wdH} ${h.weekdays.join(' – ')} · ${t.weH} ${h.weekend.join(' – ')}</small></span></div>
      <a href="tel:${esc(g.phone_raw)}">${ic('phone')}<span>${t.call}<small>${esc(g.phone)}</small></span><span class="end">›</span></a>
      <a href="${esc(g.maps)}" target="_blank" rel="noopener">${ic('arrow')}<span>${t.map}<small>Google Maps</small></span><span class="end">›</span></a></div>
    <div class="soc2"><a href="${esc(g.instagram)}" target="_blank" rel="noopener">${IG} Instagram</a><a href="${esc(g.facebook)}" target="_blank" rel="noopener">${FB} Facebook</a></div>
  </div>${tabbar()}`;
  $('#fab').onclick = () => scanner('door');
}

function profile() {
  const c = st.me.client;
  app.innerHTML = `<div class="scr"><div class="prof">${avaHtml(c)}<h2>${esc(c.name)}</h2></div>
    ${st.me.fee_debt ? `<h3 class="sec">${t.feeL}</h3><div class="dlist">${(st.me.fee_list || []).map(x => `<div class="dli"><div><b>${esc(x.name || '')}</b><small>${dmy(x.start)} – ${dmy(x.end)} · ${t.paidL} ${fmtN(x.paid)} ${t.ofL} ${fmtN(x.due)} din</small></div><strong>${fmtN(x.left)} din</strong></div>`).join('')}<div class="dli tot"><b>${t.debtTot}</b><strong>${fmtN(st.me.fee_debt)} din</strong></div></div>` : ''}
    ${st.me.debt ? `<h3 class="sec">${t.debtL}</h3><div class="dlist">${(st.me.debt_list || []).map(x => `<div class="dli"><div><b>${esc(x.name)}</b><small>${dmy(x.at.slice(0, 10))} · ${hm(x.at)} · ${x.qty} ${t.pcs} × ${fmtN(x.price)} din</small></div><strong>${fmtN(x.sum)} din</strong></div>`).join('')}${st.me.debt_paid ? `<div class="dli"><b>${t.paidL}</b><strong>−${fmtN(st.me.debt_paid)} din</strong></div>` : ''}<div class="dli tot"><b>${t.debtTot}</b><strong>${fmtN(st.me.debt)} din</strong></div></div>` : ''}
    <div class="list"><div class="li">${ic('phone')}<span>${t.phone}<small>${esc(c.phone)}</small></span></div>
      ${c.birthday ? `<div class="li">${ic('gift')}<span>${t.bday}<small>${dmy(c.birthday)}</small></span></div>` : ''}
      <div class="li">${ic('globe')}<span>${t.lang}</span><span class="end"><span class="lsw">${['sr', 'ru', 'en'].map(l => `<button data-l="${l}" class="${l === lang ? 'on' : ''}">${l.toUpperCase()}</button>`).join('')}</span></span></div>
      <div class="li col">${ic('sun')}<span>${t.theme}</span><span class="end"><span class="thsw">${['system', 'light', 'dark'].map(k => `<button data-th="${k}" class="${k === themePref() ? 'on' : ''}">${t.th[k]}</button>`).join('')}</span></span></div></div>
    ${NATIVE || !pushOk() ? '' : `<h3 class="sec">${t.nT}</h3><div class="list" id="ntf"><div class="li">${ic('bell')}<span>${t.nT}<small>…</small></span></div></div>`}
    <div class="list"><a id="lo" style="color:var(--red)">${ic('logout')}<span>${t.logout}</span></a></div>
    <p class="ver">X-GYM · ${{ sr: 'verzija', ru: 'версия', en: 'version' }[lang]} ${VERSION.app}</p>
  </div>${tabbar()}`;
  $$('.lsw button').forEach(b => b.onclick = async () => { setLang(b.dataset.l); await refresh(); profile(); });
  $$('.thsw button').forEach(b => b.onclick = () => { try { localStorage.xg_theme = b.dataset.th; } catch {} applyTheme(); profile(); });
  notifBlock();
  $('#lo').onclick = async () => { if (!confirm(t.logoutQ)) return; await call('/api/app/logout', { method: 'POST' }).catch(() => {}); localStorage.removeItem('xg_token'); st.token = null; st.me = null; loginScreen(); };
  $('#fab').onclick = () => scanner('door');
  loadPhoto();
}

const pushOk = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && isSecureContext;
const b64ToU8 = (s) => { const b = atob((s + '='.repeat((4 - s.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(b, ch => ch.charCodeAt(0)); };
async function pushSync() {
  try {
    if (!pushOk() || Notification.permission !== 'granted') return;
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) return;
    const p = await call('/api/app/push');
    const key = b64ToU8(p.key), cur = sub.options?.applicationServerKey ? new Uint8Array(sub.options.applicationServerKey) : null;
    if (cur && (cur.length !== key.length || cur.some((v, i) => v !== key[i]))) { await sub.unsubscribe(); sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }); }
    await call('/api/app/push/subscribe', { method: 'POST', body: { sub: sub.toJSON() } });
  } catch {}
}
async function pushSub() { const reg = await navigator.serviceWorker.ready; return reg.pushManager.getSubscription(); }
async function notifBlock() {
  const box = $('#ntf'); if (!box) return;
  if (NATIVE || !pushOk()) { box.remove(); return; }
  const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const standalone = isStandalone();
  if (!pushOk()) { box.innerHTML = `<div class="li">${ic('bell')}<span>${t.nT}<small>${isIos && !standalone ? t.nIos : t.nNo}</small></span></div>`; return; }
  const [p, sub] = await Promise.all([call('/api/app/push').catch(() => null), pushSub().catch(() => null)]);
  if (!p) return;
  const perm = Notification.permission;
  const on = !!sub && perm === 'granted';
  const tg = (id, v, dis) => `<button class="tg ${v ? 'on' : ''}" id="${id}" role="switch" aria-checked="${v}" ${dis ? 'disabled' : ''}><i></i></button>`;
  box.innerHTML = `<div class="li">${ic('bell')}<span>${t.nOn}<small>${perm === 'denied' ? t.nDenied : on ? '' : t.nOnS}</small></span><span class="end">${tg('n0', on, perm === 'denied')}</span></div>
    ${on ? `<div class="li">${ic('card')}<span>${t.nExp}</span><span class="end">${tg('n1', p.expiry)}</span></div>
    <div class="li">${ic('gift')}<span>${t.nBday}</span><span class="end">${tg('n2', p.bday)}</span></div>
    <div class="li">${ic('clock')}<span>${t.nClose}</span><span class="end">${tg('n4', p.close)}</span></div>
    <div class="li">${ic('cal')}<span>${t.nSched}</span><span class="end">${tg('n5', p.sched !== false)}</span></div>
    <a id="n3">${ic('arrow')}<span>${t.nTest}</span></a>` : ''}`;
  $('#n0').onclick = async (e) => {
    const b = e.currentTarget; b.disabled = true;
    try {
      if (on) { await call('/api/app/push/unsubscribe', { method: 'POST', body: { endpoint: sub.endpoint } }); await sub.unsubscribe(); toast(t.nOff); }
      else {
        if (await Notification.requestPermission() !== 'granted') return notifBlock();
        const reg = await navigator.serviceWorker.ready;
        const s = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToU8(p.key) });
        await call('/api/app/push/subscribe', { method: 'POST', body: { sub: s.toJSON() } });
      }
    } catch (err) { toast(t.nNo, 'bad'); }
    notifBlock();
  };
  const save = () => call('/api/app/push/prefs', { method: 'POST', body: { expiry: $('#n1').classList.contains('on'), bday: $('#n2').classList.contains('on'), close: $('#n4').classList.contains('on'), sched: $('#n5').classList.contains('on') } }).catch(() => {});
  ['#n1', '#n2', '#n4', '#n5'].forEach(id => $(id) && ($(id).onclick = (e) => { const b = e.currentTarget; b.classList.toggle('on'); b.setAttribute('aria-checked', b.classList.contains('on')); save(); }));
  $('#n3') && ($('#n3').onclick = async () => {
    const types = [$('#n1').classList.contains('on') && 'expiry', $('#n2').classList.contains('on') && 'bday', $('#n4').classList.contains('on') && 'close', $('#n5').classList.contains('on') && 'sched'].filter(Boolean);
    for (const ty of (types.length ? types : ['expiry'])) await call(`/api/app/push/test?type=${ty}&lang=${lang}`, { method: 'POST' }).catch(() => {});
    toast(t.nSent);
  });
}

let stream = null, scanGen = 0;
function stopScan() {
  scanGen++;
  stream?.getTracks().forEach(tr => tr.stop());
  stream = null;
  const v = $('.scan video');
  if (v) { try { v.pause(); } catch {} v.srcObject = null; v.removeAttribute('src'); }
  document.querySelectorAll('.scan').forEach(x => x.remove());
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && stream) stopScan(); });
window.addEventListener('pagehide', () => { if (stream) stopScan(); });
let nativeMode = null;
window.xgymScanResult = (text) => { const m = nativeMode; nativeMode = null; if (text) handleCode(String(text), m); };
window.xgymScanCancel = () => { nativeMode = null; };
async function scanner(mode) {
  stopScan();
  if (NATIVE) { nativeMode = mode; native({ type: 'scan', lang, title: mode === 'login' ? t.scanLoginT : t.scanT, hint: mode === 'login' ? t.scanLoginS : t.scanS }); return; }
  const my = scanGen;
  const el = document.createElement('div');
  el.className = 'scan';
  el.innerHTML = `<video playsinline webkit-playsinline muted autoplay disablepictureinpicture disableremoteplayback></video><div class="shade"></div><div class="frame"><i></i><i></i><i></i><i></i><i class="line"></i></div>
    <div class="cap"><b>${mode === 'login' ? t.scanLoginT : t.scanT}</b><small>${mode === 'login' ? t.scanLoginS : t.scanS}</small>${iosWeb() ? `<small class="ios">${t.scanIos}</small>` : ''}</div><button class="x" aria-label="close">${ic('x')}</button>`;
  document.body.appendChild(el);
  $('.x', el).onclick = stopScan;
  const fallback = (why) => {
    if (!el.isConnected || my !== scanGen) return;
    const live = window.isSecureContext && !!navigator.mediaDevices?.getUserMedia;
    el.classList.add('fb');
    el.insertAdjacentHTML('beforeend', `<div class="err"><h2>${t.photoT}</h2>${why ? `<p class="camwhy">${why === 'denied' ? t.camDen : t.camBusy}</p>` : ''}<p>${t.photoS}</p>
      <label class="bigbtn" id="ph">${ic('scan')}<span>${t.photo}</span><input type="file" accept="image/*" capture="environment" hidden></label>
      <p class="pherr" id="phm" hidden></p><label style="font-size:13px;color:var(--dm)">${t.manual}</label><input class="inp" id="mu" placeholder="https://…" autocomplete="off"><button class="bigbtn lime" id="mg">${t.go}</button>${live ? `<button class="bigbtn out" id="mc">${ic('scan')}${t.camOn}</button>` : ''}<button class="bigbtn out" id="mx">${ic('x')}</button></div>`);
    $('#mc', el) && ($('#mc', el).onclick = () => scanner(mode));
    $('#mg', el).onclick = () => { const v = $('#mu', el).value.trim(); if (v) { stopScan(); handleCode(v, mode); } };
    $('#mx', el).onclick = stopScan;
    $('#ph input', el).onchange = async (e) => {
      const f = e.target.files?.[0]; e.target.value = ''; if (!f) return;
      const m = $('#phm', el); m.hidden = false; m.classList.remove('bad'); m.textContent = t.photoWait;
      const text = await qrFromPhoto(f).catch(() => null);
      if (text) { navigator.vibrate?.(60); stopScan(); return handleCode(text, mode); }
      m.classList.add('bad'); m.textContent = t.photoErr;
    };
  };
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) return fallback();
  let s, err;
  const tries = [{ facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 1280 } }, { facingMode: { ideal: 'environment' } }, true];
  for (let i = 0; i < tries.length && !s; i++) {
    if (i) await new Promise(r => setTimeout(r, 700));
    if (my !== scanGen || !el.isConnected) return;
    try { s = await navigator.mediaDevices.getUserMedia({ video: tries[i], audio: false }); }
    catch (e) { err = e; if (e && (e.name === 'NotAllowedError' || e.name === 'SecurityError')) break; }
  }
  if (!s) { if (my === scanGen) { const denied = err && (err.name === 'NotAllowedError' || err.name === 'SecurityError'); if (denied) localStorage.removeItem('xg_cam'); fallback(denied ? 'denied' : 'busy'); } return; }
  if (my !== scanGen || !el.isConnected) { s.getTracks().forEach(tr => tr.stop()); return; }
  stream = s;
  try { localStorage.xg_cam = '1'; } catch {}
  const v = $('video', el);
  v.muted = true; v.defaultMuted = true; v.playsInline = true; v.controls = false; v.disablePictureInPicture = true;
  v.setAttribute('playsinline', ''); v.setAttribute('webkit-playsinline', ''); v.setAttribute('muted', '');
  v.srcObject = stream;
  await v.play().catch(() => {});
  const cnv = document.createElement('canvas');
  const ctx = cnv.getContext('2d', { willReadFrequently: true });
  const detector = 'BarcodeDetector' in window ? new window.BarcodeDetector({ formats: ['qr_code'] }) : null;
  const loop = async () => {
    if (!stream || my !== scanGen) return;
    if (v.readyState >= 2) {
      let text = null;
      try {
        if (detector) { const r = await detector.detect(v); text = r[0]?.rawValue; }
        else {
          const s = Math.min(v.videoWidth, v.videoHeight), w = Math.min(640, s);
          cnv.width = cnv.height = w;
          ctx.drawImage(v, (v.videoWidth - s) / 2, (v.videoHeight - s) / 2, s, s, 0, 0, w, w);
          text = window.jsQR(ctx.getImageData(0, 0, w, w).data, w, w, { inversionAttempts: 'dontInvert' })?.data;
        }
      } catch {}
      if (text) { navigator.vibrate?.(60); stopScan(); return handleCode(text, mode); }
    }
    requestAnimationFrame(loop);
  };
  loop();
}
async function qrFromPhoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });
    const cnv = document.createElement('canvas'), ctx = cnv.getContext('2d', { willReadFrequently: true });
    const W = img.naturalWidth, H = img.naturalHeight;
    for (const [crop, max] of [[1, 1000], [0.6, 1000], [1, 700], [0.4, 900], [1, 1400], [0.6, 600], [1, 500]]) {
      const cw = W * crop, ch = H * crop, sx = (W - cw) / 2, sy = (H - ch) / 2;
      const k = Math.min(1, max / Math.max(cw, ch));
      const w = Math.round(cw * k), h = Math.round(ch * k);
      cnv.width = w; cnv.height = h; ctx.drawImage(img, sx, sy, cw, ch, 0, 0, w, h);
      const r = window.jsQR(ctx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: 'attemptBoth' });
      if (r?.data) return r.data;
    }
    return null;
  } finally { URL.revokeObjectURL(url); }
}
function parseCode(text) {
  try { const u = new URL(text, location.origin); return { a: u.searchParams.get('a'), d: u.searchParams.get('d') }; } catch { return {}; }
}
async function handleCode(text, mode) {
  const { a, d } = parseCode(text);
  let ext = null; try { const u = new URL(text, location.origin); if (u.origin !== location.origin && /^https?:$/.test(u.protocol) && u.pathname.startsWith('/app')) ext = u.href; } catch {}
  if (a && ext) { location.href = ext; return; }
  if (a) return activate(a);
  if (d) { if (!st.token) return loginScreen(t.needLogin); return doorScan(d); }
  result('bad', ic('x'), t.badDoorT, t.badDoor);
}

async function activate(code) {
  try {
    const r = await api('/api/app/activate', { method: 'POST', body: { code } });
    st.token = r.token; localStorage.xg_token = r.token;
    if (r.client.lang && L[r.client.lang] && !localStorage.xg_lang) setLang(r.client.lang);
    await refresh();
    result('ok', ic('check'), t.actT, t.actS);
  } catch (e) {
    const msg = e.code === 'code_used' ? t.codeUsed : e.code === 'code_expired' ? t.codeExp : e.status ? t.codeBad : t.net;
    if (st.token) result('bad', ic('x'), t.codeBad, msg); else loginScreen(msg);
  }
}
async function doorScan(k, extra) {
  try {
    const r = await call('/api/app/scan', { method: 'POST', body: extra || { k } });
    if (r.result === 'need_locker') return lockerPick(r);
    $('.lkp')?.remove();
    await refresh();
    if (r.result === 'in') result('ok', ic('check'), t.inT, r.expired ? t.inExp(r.end_date ? dmy(r.end_date) : '') : t.inS(r.days_left), r.keys?.length ? `<span class="kchip">${KEY_IC}${esc(t.keyIn(r.keys.map(keyLbl)))}</span>` : '');
    else if (r.result === 'out') bye(r);
    else if (r.result === 'already_in') result('ok', ic('check'), t.already, t.alreadyS);
    else result('bad', ic('lock'), t.deniedT, r.reason === 'expired' ? t.deniedS(dmy(r.end_date)) : t.noneS);
  } catch (e) {
    if (e.status === 401) { localStorage.removeItem('xg_token'); st.token = null; return loginScreen(t.needLogin); }
    if (extra && /^locker_/.test(e.code || '') && $('.lkp')) { $('.lkp').dispatchEvent(new CustomEvent('kerr', { detail: { code: e.code, key: e.data?.key } })); return; }
    $('.lkp')?.remove();
    result('bad', ic('x'), e.code === 'door_invalid' ? t.badDoorT : t.netT, e.code === 'door_invalid' ? t.badDoor : t.net);
  }
}
const KEY_IC = '<svg class="ic" viewBox="0 0 24 24"><circle cx="8" cy="15" r="4"/><path d="M10.8 12.2L19 4M16 7l2.5 2.5M14 9l2 2"/></svg>';
const keyLbl = (k) => (String(k)[0] === 'F' ? t.fL : t.mL) + String(k).slice(1);
function lockerPick(r) {
  $('.lkp')?.remove();
  const el = document.createElement('div');
  el.className = 'lkp';
  const max = r.max && typeof r.max === 'object' ? r.max : { m: +r.max || 32, f: 16 };
  const taken = new Set(r.taken || []);
  const broken = new Set(r.broken || []);
  let shown = '', bTimer = 0;
  const brokenPop = (k) => {
    if (shown === k) return;
    shown = k;
    $('.brkp', el)?.remove();
    const p = document.createElement('div');
    p.className = 'brkp';
    p.innerHTML = `<div class="brkc"><div class="brki"><img src="/shared/img/lock-broken.png" alt=""><b>${keyLbl(k)}</b></div><h2>${t.keyBrokenT(keyLbl(k))}</h2><p>${t.keyBrokenS}</p><button class="bigbtn lime">${t.keyBrokenB}</button></div>`;
    el.appendChild(p);
    try { navigator.vibrate && navigator.vibrate([60, 40, 60]); } catch {}
    const close = () => { p.remove(); vals[act] = ''; shown = ''; draw(); };
    $('button', p).onclick = close;
    p.onclick = (e) => { if (e.target === p) close(); };
  };
  const def = r.gender === 'f' ? 'F' : 'M';
  let sides = [def], cnt = 1, act = 0, vals = [''], srv = null;
  el.innerHTML = `<div class="lkh"><h1>${t.keyT}</h1><p>${t.keyS}</p></div>
    <div class="lksd">${['M', 'F'].map(sd => `<button data-sd="${sd}" class="${sd === 'F' ? 'f' : 'm'}">${PERSON[sd]}<span><b>${sd === 'F' ? t.keyF : t.keyM}</b><small>1 – ${max[sd.toLowerCase()]}</small></span></button>`).join('')}</div>
    <div class="lkn"><span>${t.keyCnt}</span><div>${[1, 2, 3].map(n => `<button data-c="${n}">${n}</button>`).join('')}</div></div>
    <div class="ktgs" id="ktgs"></div>
    <div class="msg"></div>
    <div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button data-n="${n}">${n}</button>`).join('')}<button data-n="c" class="fn">C</button><button data-n="0">0</button><button data-n="b" class="fn">${ic('arrow')}</button></div>
    <button class="bigbtn lime" id="lkgo" disabled>${t.keyGo}</button>
    <button class="lknone" id="lkno">${t.keyNone}</button>`;
  document.body.appendChild(el);
  const lim = (i = act) => max[sides[i].toLowerCase()];
  const issue = (i) => {
    const v = vals[i]; if (!v) return null;
    const n = +v, sd = sides[i];
    if (n < 1 || n > lim(i)) return 'bad';
    if (broken.has(sd + n)) return 'broken';
    if (taken.has(sd + n)) return 'busy';
    if (vals.some((x, j) => j < i && x && +x === n && sides[j] === sd)) return 'dup';
    if (srv && srv.key === sd + n) return srv.code === 'locker_broken' ? 'broken' : 'busy';
    return null;
  };
  const draw = () => {
    $$('.lksd button', el).forEach(b => b.classList.toggle('on', b.dataset.sd === sides[act]));
    $$('.lkn button', el).forEach(b => b.classList.toggle('on', +b.dataset.c === cnt));
    const box = $('#ktgs', el);
    box.style.setProperty('--n', cnt);
    box.innerHTML = vals.map((v, i) => `<button class="ktg ${sides[i] === 'F' ? 'f' : ''} ${cnt > 1 && i === act ? 'act' : ''} ${cnt > 1 && i !== act ? 'dim' : ''} ${issue(i) ? 'bad' : ''}" data-i="${i}"><img src="/shared/img/key-tag.jpg" alt=""><b>${v || '—'}</b>${cnt > 1 ? `<i class="ksd">${sides[i] === 'F' ? t.fL : t.mL}</i>` : ''}</button>`).join('');
    $$('#ktgs .ktg', el).forEach(b => b.onclick = () => { act = +b.dataset.i; draw(); });
    const k = vals.map((_, i) => [i, issue(i)]).find(x => x[1]);
    const m = $('.msg', el);
    m.textContent = !k ? '' : k[1] === 'bad' ? t.keyBad(lim(k[0])) : k[1] === 'dup' ? t.keyDup : k[1] === 'broken' ? t.keyBrokenT(keyLbl(sides[k[0]] + (+vals[k[0]]))) : t.keyTaken(keyLbl(sides[k[0]] + (+vals[k[0]])));
    m.classList.toggle('on', !!k);
    el.classList.toggle('err', !!k);
    $('#lkgo', el).disabled = !!k || vals.some(v => !v);
    clearTimeout(bTimer);
    const bi = vals.map((_, i) => i).find(i => issue(i) === 'broken');
    if (bi != null) {
      const full = vals[bi].length >= String(lim(bi)).length || +vals[bi] * 10 > lim(bi) || (srv && srv.code === 'locker_broken');
      const go = () => { act = bi; brokenPop(sides[bi] + (+vals[bi])); };
      if (full) go(); else bTimer = setTimeout(go, 1300);
    }
  };
  $$('.lksd button', el).forEach(b => b.onclick = () => { if (cnt === 1) sides = [b.dataset.sd]; else sides[act] = b.dataset.sd; srv = null; draw(); });
  $$('.lkn button', el).forEach(b => b.onclick = () => {
    cnt = +b.dataset.c;
    vals = Array.from({ length: cnt }, (_, i) => vals[i] || '');
    sides = Array.from({ length: cnt }, (_, i) => sides[i] || sides[i - 1] || def);
    const e = vals.findIndex(v => !v); act = e >= 0 ? e : Math.min(act, cnt - 1);
    srv = null; draw();
  });
  $$('.pad button', el).forEach(b => b.onclick = () => {
    const k = b.dataset.n, L = String(lim()).length;
    let v = vals[act];
    if (k === 'c') v = '';
    else if (k === 'b') { if (!v && act > 0) { act--; v = vals[act].slice(0, -1); } else v = v.slice(0, -1); }
    else if (v.length < L) v = (v + k).replace(/^0+/, '');
    vals[act] = v; srv = null;
    if (/\d/.test(k) && v && act < cnt - 1 && (v.length >= L || +v * 10 > lim())) act++;
    draw();
  });
  el.addEventListener('kerr', (ev) => { srv = ev.detail; if (ev.detail.key) (ev.detail.code === 'locker_broken' ? broken : taken).add(ev.detail.key); $('#lkgo', el).disabled = false; draw(); });
  $('#lkgo', el).onclick = () => { $('#lkgo', el).disabled = true; doorScan(null, { lt: r.lt, keys: vals.map((v, i) => sides[i] + (+v)) }); };
  $('#lkno', el).onclick = () => doorScan(null, { lt: r.lt, keys: [] });
  draw();
}
function bye(r) {
  const h = new Date().getHours();
  const greet = h < 17 ? t.byeDay : h < 22 ? t.byeEve : t.byeNight;
  const mot = t.byeMot[Math.floor(Math.random() * t.byeMot.length)];
  const el = document.createElement('div');
  el.className = 'bye';
  el.innerHTML = `<div class="byc">
      <h1>${esc(greet)}</h1><p class="mot">${esc(mot)}</p>
      ${r.keys?.length ? `<div class="ktgs sw" style="--n:${r.keys.length}">${r.keys.map((k, i) => `<div class="ktg sw ${k[0] === 'F' ? 'f' : ''}" style="animation-delay:${-i * 0.55}s"><img src="/shared/img/key-tag.jpg" alt=""><b>${esc(k.slice(1))}</b></div>`).join('')}</div><div class="bkey"><b>${esc(t.byeKey(r.keys.length))}</b><small>${esc(t.byeKeyS(r.keys.map(keyLbl)))}</small></div>` : `<img class="byx" src="/shared/img/hero-x.png" alt="">`}
      <div class="bst"><div><small>${t.byeTime}</small><b>${dur(r.minutes)}</b></div><div><small>${t.byeMonth}</small><b>${r.month_visits ?? '—'}</b></div></div>
      ${r.fee_debt ? `<div class="bdb">${ic('cash')}<div><b>${esc(t.feeB(fmtN(r.fee_debt)))}</b><small>${t.debtBS}</small></div></div>` : ''}
      ${r.debt ? `<div class="bdb">${ic('cash')}<div><b>${esc(t.debtB(fmtN(r.debt)))}</b><small>${esc(r.debt_items || '')}</small><small>${t.debtBS}</small></div></div>` : ''}
      <button class="bigbtn lime">${t.ok}</button>
    </div>`;
  document.body.appendChild(el);
  const close = () => { el.remove(); route(); };
  $('button', el).onclick = close;
}
function result(kind, icon, title, text, big, extra = '') {
  const el = document.createElement('div');
  el.className = 'res r-' + kind;
  el.innerHTML = `<div class="ring">${icon}</div><h1>${esc(title)}</h1>${big ? `<div class="big">${big}</div>` : ''}<p>${esc(text)}</p>${extra}<button class="bigbtn lime">${t.ok}</button>`;
  document.body.appendChild(el);
  const close = () => { el.remove(); route(); };
  $('button', el).onclick = close;
  if (kind !== 'bad') setTimeout(() => el.isConnected && close(), 6000);
}

async function refresh() { st.me = await call(`/api/app/me?lang=${lang}`); }
async function route() {
  if (!st.token) return loginScreen();
  st.tab = (location.hash.slice(1) || 'home');
  try { if (!st.me) { await refresh(); pushSync(); } }
  catch (e) { if (e.status === 401) { localStorage.removeItem('xg_token'); st.token = null; return loginScreen(); } app.innerHTML = `<div class="scr"><div class="empty">${t.net}</div></div>`; return; }
  ({ home, history, profile, gym }[st.tab] || home)();
}
window.addEventListener('hashchange', route);
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); st.deferredInstall = e; if (st.tab === 'home' && st.me) home(); else if (!st.token && $('.insteps')) installScreen(); });
window.addEventListener('appinstalled', () => { st.deferredInstall = null; if (!st.token && $('.insteps')) installScreen(); });
document.addEventListener('visibilitychange', async () => { if (document.visibilityState === 'visible' && st.token && st.me) { await refresh().catch(() => {}); route(); } });

(async function start() {
  const q = new URLSearchParams(location.search);
  const a = q.get('a'), d = q.get('d');
  if (a || d) history_clean();
  if (a) return activate(a);
  if (d) { if (!st.token) return loginScreen(t.needLogin); await route(); return doorScan(d); }
  route();
})();
function history_clean() { window.history.replaceState(null, '', location.pathname + location.hash); }
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/app/sw.js', { scope: '/app/' }).catch(() => {});
