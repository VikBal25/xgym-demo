import net from 'node:net';
import tls from 'node:tls';
import os from 'node:os';
import crypto from 'node:crypto';

export const smtpConf = () => {
  const host = process.env.SMTP_HOST, user = process.env.SMTP_USER, pass = process.env.SMTP_PASS;
  if (!host || !user || !pass) return null;
  const port = +process.env.SMTP_PORT || 465;
  return { host, port, user, pass, from: process.env.SMTP_FROM || user, secure: port === 465 || process.env.SMTP_SECURE === '1', insecure: process.env.SMTP_INSECURE === '1' };
};

const b64 = (s) => Buffer.from(s, 'utf8').toString('base64');
const hdr = (s) => /^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${b64(s)}?=`;
const wrap = (s) => s.replace(/.{1,76}/g, '$&\r\n');

function buildMessage({ from, to, subject, text, attachments = [] }) {
  const bnd = 'xg' + crypto.randomBytes(12).toString('hex');
  const dom = String(from).split('@')[1] || 'localhost';
  const lines = [
    `From: X-GYM <${from}>`, `To: ${to}`, `Subject: ${hdr(subject)}`, `Date: ${new Date().toUTCString().replace('GMT', '+0000')}`,
    `Message-ID: <${crypto.randomUUID()}@${dom}>`, 'MIME-Version: 1.0', `Content-Type: multipart/mixed; boundary="${bnd}"`, '',
    `--${bnd}`, 'Content-Type: text/plain; charset=utf-8', 'Content-Transfer-Encoding: base64', '', wrap(b64(text)).trimEnd(),
  ];
  for (const a of attachments) {
    lines.push(`--${bnd}`, `Content-Type: ${a.type || 'application/octet-stream'}; name="${a.name}"`, 'Content-Transfer-Encoding: base64', `Content-Disposition: attachment; filename="${a.name}"`, '', wrap(a.data.toString('base64')).trimEnd());
  }
  lines.push(`--${bnd}--`, '');
  return lines.join('\r\n').replace(/\r\n\./g, '\r\n..');
}

export function sendMail(msg, conf = smtpConf()) {
  if (!conf) return Promise.reject(Object.assign(new Error('smtp_off'), { code: 'smtp_off' }));
  return new Promise((resolve, reject) => {
    let sock, buf = '', waiter = null, done = false;
    const finish = (err, v) => { if (done) return; done = true; try { sock.end(); } catch {} err ? reject(err) : resolve(v); };
    const timer = setTimeout(() => finish(Object.assign(new Error('smtp_timeout'), { code: 'smtp_timeout' })), 30000);
    const check = () => {
      const m = /(?:^|\r\n)(\d{3}) [^\r\n]*\r\n$/.exec(buf);
      if (m && waiter) { const w = waiter, text = buf; waiter = null; buf = ''; w(+m[1], text); }
    };
    const onData = (d) => { buf += d.toString('utf8'); check(); };
    const expect = (codes) => new Promise((res, rej) => { waiter = (c, t) => codes.includes(c) ? res(t) : rej(Object.assign(new Error('smtp ' + t.trim().slice(0, 200)), { code: 'smtp_error' })); check(); });
    const cmd = (line, codes) => { const p = expect(codes); sock.write(line + '\r\n'); return p; };
    const attach = (s) => { sock = s; s.on('data', onData); s.on('error', (e) => finish(Object.assign(e, { code: 'smtp_conn' }))); };
    const name = os.hostname() || 'xgym';
    const opts = { host: conf.host, port: conf.port, servername: conf.host, rejectUnauthorized: !conf.insecure };
    const run = async () => {
      await expect([220]);
      let ehlo = await cmd(`EHLO ${name}`, [250]);
      if (!conf.secure && /STARTTLS/i.test(ehlo)) {
        await cmd('STARTTLS', [220]);
        sock.removeListener('data', onData);
        await new Promise((res, rej) => { const t = tls.connect({ socket: sock, ...opts }, res); t.on('error', rej); attach(t); });
        ehlo = await cmd(`EHLO ${name}`, [250]);
      }
      await cmd('AUTH LOGIN', [334]);
      await cmd(b64(conf.user), [334]);
      await cmd(b64(conf.pass), [235]);
      await cmd(`MAIL FROM:<${conf.from}>`, [250]);
      await cmd(`RCPT TO:<${msg.to}>`, [250, 251]);
      await cmd('DATA', [354]);
      const r = await cmd(buildMessage({ ...msg, from: conf.from }) + '\r\n.', [250]);
      try { sock.write('QUIT\r\n'); } catch {}
      return r.trim();
    };
    const start = () => run().then(v => { clearTimeout(timer); finish(null, v); }, e => { clearTimeout(timer); finish(e); });
    if (conf.secure) attach(tls.connect(opts, start));
    else attach(net.connect({ host: conf.host, port: conf.port }, start));
  });
}
