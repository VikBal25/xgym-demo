// Особые дни: готовые шаблоны (иконка + название на трёх языках).
// Администратор выбирает шаблон или пишет свой текст — сайт и приложение показывают объявление.
export const PRESETS = {
  nye: { icon: '🎄', sr: 'Doček Nove godine', ru: 'Канун Нового года', en: "New Year's Eve" },
  ny: { icon: '🎉', sr: 'Nova godina', ru: 'Новый год', en: "New Year's Day" },
  xmas: { icon: '⭐', sr: 'Božić', ru: 'Рождество (Божич)', en: 'Orthodox Christmas' },
  statehood: { icon: '🇷🇸', sr: 'Dan državnosti', ru: 'День государственности', en: 'Statehood Day' },
  easter: { icon: '🥚', sr: 'Uskrs', ru: 'Пасха', en: 'Easter' },
  may: { icon: '🌷', sr: 'Praznik rada', ru: 'Праздник труда', en: 'Labour Day' },
  armistice: { icon: '🕊️', sr: 'Dan primirja', ru: 'День перемирия', en: 'Armistice Day' },
  clean: { icon: '🧽', sr: 'Sanitarni dan', ru: 'Санитарный день', en: 'Cleaning day' },
  repair: { icon: '🛠️', sr: 'Tehnički radovi', ru: 'Технические работы', en: 'Maintenance' },
  event: { icon: '🏆', sr: 'Takmičenje u teretani', ru: 'Соревнования в зале', en: 'Competition at the gym' },
  custom: { icon: '📌', sr: 'Obaveštenje', ru: 'Объявление', en: 'Notice' },
};
export const ICONS = ['🎄', '🎉', '⭐', '🇷🇸', '🥚', '🌷', '🕊️', '🧽', '🛠️', '🏆', '☀️', '❄️', '⚠️', '📌'];

const W = {
  sr: { closed: 'zatvoreno', open: (a, b) => `radimo ${a}–${b}`, today: 'Danas', tomorrow: 'Sutra' },
  ru: { closed: 'закрыто', open: (a, b) => `работаем ${a}–${b}`, today: 'Сегодня', tomorrow: 'Завтра' },
  en: { closed: 'closed', open: (a, b) => `open ${a}–${b}`, today: 'Today', tomorrow: 'Tomorrow' },
};
/** Название особого дня: свой текст администратора или шаблон на нужном языке */
export const specialTitle = (sp, lang) => (sp.preset === 'custom' && sp.text) ? sp.text : (PRESETS[sp.preset] || PRESETS.custom)[lang];
/** Дополнительный текст администратора (если выбран шаблон) */
export const specialNote = (sp) => sp.preset !== 'custom' && sp.text ? sp.text : '';
export const specialHours = (sp, lang) => sp.closed ? W[lang].closed : W[lang].open(sp.open, sp.close);
/** «Сегодня» / «Завтра» / «31.12.» */
export const specialWhen = (sp, lang, today) => {
  if (sp.date === today) return W[lang].today;
  const t = new Date(today + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + 1);
  if (sp.date === t.toISOString().slice(0, 10)) return W[lang].tomorrow;
  return `${sp.date.slice(8, 10)}.${sp.date.slice(5, 7)}.`;
};
