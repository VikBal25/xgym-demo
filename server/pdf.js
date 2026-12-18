const W_REG = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
const W_BOLD = [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584];
const EXTRA = { 'Č': 127, 'č': 129, 'Ć': 141, 'ć': 143, 'Đ': 144, 'đ': 157, 'Š': 138, 'š': 154, 'Ž': 142, 'ž': 158, '€': 128, '–': 150, '—': 151, '·': 183, '•': 149, '“': 147, '”': 148, '„': 132, '’': 146, '×': 215, 'é': 233, 'ü': 252, 'ö': 246, 'ä': 228 };
const EXTRA_W = { 'Č': 722, 'č': 500, 'Ć': 722, 'ć': 500, 'Đ': 722, 'đ': 556, 'Š': 667, 'š': 500, 'Ž': 611, 'ž': 500, '€': 556, '–': 556, '—': 1000, '·': 278, '•': 350, '×': 584 };
const CYR = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', ђ: 'đ', е: 'e', ё: 'e', ж: 'ž', з: 'z', и: 'i', й: 'j', ј: 'j', к: 'k', л: 'l', љ: 'lj', м: 'm', н: 'n', њ: 'nj', о: 'o', п: 'p', р: 'r', с: 's', т: 't', ћ: 'ć', у: 'u', ф: 'f', х: 'h', ц: 'c', ч: 'č', џ: 'dž', ш: 'š', щ: 'š', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'ju', я: 'ja' };

const latin = (s) => [...String(s ?? '')].map(ch => { const l = ch.toLowerCase(); if (CYR[l] == null) return ch; const r = CYR[l]; return ch === l ? r : r.charAt(0).toUpperCase() + r.slice(1); }).join('');
function enc(s) {
  const out = [];
  for (const ch of latin(s)) {
    const c = ch.charCodeAt(0);
    if (EXTRA[ch] != null) out.push(EXTRA[ch]);
    else if (c >= 32 && c < 127) out.push(c);
    else {
      const base = ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      const b = base.charCodeAt(0);
      out.push(base.length === 1 && b >= 32 && b < 127 ? b : 63);
    }
  }
  return out;
}
export function textWidth(s, size, bold = false) {
  const t = bold ? W_BOLD : W_REG;
  let w = 0;
  for (const ch of latin(s)) { const c = ch.charCodeAt(0); w += c >= 32 && c < 127 ? t[c - 32] : EXTRA_W[ch] || 556; }
  return w * size / 1000;
}
const esc = (bytes) => bytes.map(b => b === 40 || b === 41 || b === 92 ? '\\' + String.fromCharCode(b) : String.fromCharCode(b)).join('');
const rgb = (hex) => { const n = parseInt(hex.replace('#', ''), 16); return [(n >> 16) / 255, (n >> 8 & 255) / 255, (n & 255) / 255].map(v => v.toFixed(3)).join(' '); };

export class Pdf {
  constructor() { this.pages = []; this.W = 595.28; this.H = 841.89; this.add(); }
  add() { this.cur = []; this.pages.push(this.cur); this.y = 50; return this; }
  text(x, y, s, { size = 10, bold = false, color = '#111111', align = 'left', maxW = 0 } = {}) {
    let str = latin(s);
    if (maxW) while (str.length > 1 && textWidth(str, size, bold) > maxW) str = str.slice(0, -2) + '…'.replace('…', '.');
    const w = textWidth(str, size, bold);
    const xx = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x;
    this.cur.push(`BT /${bold ? 'F2' : 'F1'} ${size} Tf ${rgb(color)} rg ${xx.toFixed(2)} ${(this.H - y).toFixed(2)} Td (${esc(enc(str))}) Tj ET`);
    return w;
  }
  rect(x, y, w, h, color, r = 0) {
    const Y = this.H - y - h;
    if (!r) { this.cur.push(`${rgb(color)} rg ${x.toFixed(2)} ${Y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`); return; }
    const k = 0.5523 * r, x2 = x + w, y2 = Y + h;
    this.cur.push(`${rgb(color)} rg ${(x + r).toFixed(2)} ${Y.toFixed(2)} m ${(x2 - r).toFixed(2)} ${Y.toFixed(2)} l ${(x2 - r + k).toFixed(2)} ${Y.toFixed(2)} ${x2.toFixed(2)} ${(Y + r - k).toFixed(2)} ${x2.toFixed(2)} ${(Y + r).toFixed(2)} c ${x2.toFixed(2)} ${(y2 - r).toFixed(2)} l ${x2.toFixed(2)} ${(y2 - r + k).toFixed(2)} ${(x2 - r + k).toFixed(2)} ${y2.toFixed(2)} ${(x2 - r).toFixed(2)} ${y2.toFixed(2)} c ${(x + r).toFixed(2)} ${y2.toFixed(2)} l ${(x + r - k).toFixed(2)} ${y2.toFixed(2)} ${x.toFixed(2)} ${(y2 - r + k).toFixed(2)} ${x.toFixed(2)} ${(y2 - r).toFixed(2)} c ${x.toFixed(2)} ${(Y + r).toFixed(2)} l ${x.toFixed(2)} ${(Y + r - k).toFixed(2)} ${(x + r - k).toFixed(2)} ${Y.toFixed(2)} ${(x + r).toFixed(2)} ${Y.toFixed(2)} c f`);
  }
  line(x1, y1, x2, y2, color = '#dddddd', w = 0.6) { this.cur.push(`${rgb(color)} RG ${w} w ${x1.toFixed(2)} ${(this.H - y1).toFixed(2)} m ${x2.toFixed(2)} ${(this.H - y2).toFixed(2)} l S`); }
  need(h) { if (this.y + h > this.H - 50) this.add(); }
  build(title = 'X-GYM') {
    const objs = [];
    const add = (s) => { objs.push(s); return objs.length; };
    const encDict = '/Type /Encoding /BaseEncoding /WinAnsiEncoding /Differences [127 /Ccaron 129 /ccaron 141 /Cacute 143 /cacute 144 /Dcroat 157 /dcroat]';
    const f1 = add(`<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding << ${encDict} >> >>`);
    const f2 = add(`<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding << ${encDict} >> >>`);
    const pagesId = objs.length + 1;
    add('PAGES');
    const kids = [];
    this.pages.forEach((ops, i) => {
      const body = ops.join('\n') + `\nBT /F1 8 Tf ${rgb('#999999')} rg ${(this.W - 40 - textWidth(`${i + 1} / ${this.pages.length}`, 8)).toFixed(2)} 24 Td (${i + 1} / ${this.pages.length}) Tj ET`;
      const raw = Buffer.from(body, 'latin1');
      const c = add(`<< /Length ${raw.length} >>\nstream\n${body}\nendstream`);
      kids.push(add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${this.W} ${this.H}] /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >> >> /Contents ${c} 0 R >>`));
    });
    objs[pagesId - 1] = `<< /Type /Pages /Kids [${kids.map(k => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`;
    const cat = add(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`);
    const info = add(`<< /Title (${esc(enc(title))}) /Producer (X-GYM) >>`);
    let out = '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n';
    const offs = [];
    objs.forEach((o, i) => { offs.push(Buffer.byteLength(out, 'latin1')); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
    const xref = Buffer.byteLength(out, 'latin1');
    out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offs.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${objs.length + 1} /Root ${cat} 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    return Buffer.from(out, 'latin1');
  }
}
