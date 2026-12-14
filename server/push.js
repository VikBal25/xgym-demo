// Web Push без сторонних библиотек: VAPID (RFC 8292) + шифрование aes128gcm (RFC 8291).
// Уведомления приходят на телефон, даже когда приложение закрыто. Работает в Chrome/Android,
// Firefox, Edge и на iPhone (iOS 16.4+, если приложение добавлено на экран «Домой»). Нужен HTTPS
// (или localhost при разработке).
import crypto from 'node:crypto';

const b64u = (buf) => Buffer.from(buf).toString('base64url');
const fromB64u = (s) => Buffer.from(String(s), 'base64url');
const hmac = (key, data) => crypto.createHmac('sha256', key).update(data).digest();

/** Ключи VAPID: создаются один раз и хранятся в настройках базы. */
export function makeVapid(seed) {
  if (seed) {
    const ecdh = crypto.createECDH('prime256v1');
    ecdh.setPrivateKey(seed);
    const p = ecdh.getPublicKey();
    return { pub: b64u(p), priv: { kty: 'EC', crv: 'P-256', d: b64u(ecdh.getPrivateKey()), x: b64u(p.subarray(1, 33)), y: b64u(p.subarray(33, 65)) } };
  }
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const jwk = publicKey.export({ format: 'jwk' });
  const pub = b64u(Buffer.concat([Buffer.from([4]), fromB64u(jwk.x), fromB64u(jwk.y)]));
  return { pub, priv: privateKey.export({ format: 'jwk' }) };
}

function vapidHeader(endpoint, vapid, subject) {
  const aud = new URL(endpoint).origin;
  const head = b64u(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const body = b64u(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subject }));
  const key = crypto.createPrivateKey({ key: vapid.priv, format: 'jwk' });
  const sig = crypto.sign('sha256', Buffer.from(`${head}.${body}`), { key, dsaEncoding: 'ieee-p1363' });
  return `vapid t=${head}.${body}.${b64u(sig)}, k=${vapid.pub}`;
}

function encrypt(payload, p256dh, auth) {
  const uaPub = fromB64u(p256dh), authSecret = fromB64u(auth);
  const ecdh = crypto.createECDH('prime256v1'); ecdh.generateKeys();
  const asPub = ecdh.getPublicKey();
  const secret = ecdh.computeSecret(uaPub);
  const ikm = hmac(hmac(authSecret, secret), Buffer.concat([Buffer.from('WebPush: info\0'), uaPub, asPub, Buffer.from([1])]));
  const salt = crypto.randomBytes(16);
  const prk = hmac(salt, ikm);
  const cek = hmac(prk, Buffer.from('Content-Encoding: aes128gcm\0\x01')).subarray(0, 16);
  const nonce = hmac(prk, Buffer.from('Content-Encoding: nonce\0\x01')).subarray(0, 12);
  const c = crypto.createCipheriv('aes-128-gcm', cek, nonce);
  const ct = Buffer.concat([c.update(Buffer.concat([Buffer.from(payload), Buffer.from([2])])), c.final(), c.getAuthTag()]);
  const rs = Buffer.alloc(4); rs.writeUInt32BE(4096);
  return Buffer.concat([salt, rs, Buffer.from([asPub.length]), asPub, ct]);
}

/** Отправить одно уведомление. Возвращает HTTP-статус сервиса push (201 — доставлено в очередь, 404/410 — подписки больше нет). */
export async function sendPush(sub, data, vapid, subject = 'https://www.x-gym.rs') {
  const res = await fetch(sub.endpoint, {
    method: 'POST',
    headers: { Authorization: vapidHeader(sub.endpoint, vapid, subject), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '86400', Urgency: 'normal' },
    body: encrypt(JSON.stringify(data), sub.p256dh, sub.auth),
  });
  return res.status;
}
