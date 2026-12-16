/* Phone notifications (b430, Gita 16 Dec: "Build in the phone notifications as well").

   Web Push, free: the phone makers' own push services (Google's for Android,
   Apple's for iPhone) carry the message; this server only signs and encrypts
   it. Nothing to pay and no account to open.

   - The server's own key pair (VAPID, P-256) is made the first time it is
     needed and kept in the database; the public half goes to the page, which
     hands it to the phone when it subscribes.
   - Each message is encrypted for that one phone (RFC 8291, aes128gcm), and
     the request is signed with the server's key (RFC 8292).
   Only WebCrypto is used, which Cloudflare Workers and Node both have. */

const te = new TextEncoder();
const b64u = buf => {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = ''; for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const unb64u = str => {
  const s = String(str || '').replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(s + '==='.slice((s.length + 3) % 4));
  const out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};
const cat = (...parts) => {
  const n = parts.reduce((t, p) => t + p.length, 0), out = new Uint8Array(n);
  let o = 0; parts.forEach(p => { out.set(p, o); o += p.length; });
  return out;
};
async function hmac(key, data) {
  const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, data));
}

export function makeWebPush({ kv, fetchImpl, subject }) {
  let keys = null;
  /* The server's key pair, made once. */
  async function vapid() {
    if (keys) return keys;
    let jwk = null; try { jwk = JSON.parse(kv.getProp('vapidJwk') || 'null'); } catch (e) {}
    if (!jwk || !jwk.d) {
      const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
      jwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
      kv.setProp('vapidJwk', JSON.stringify(jwk));
    }
    const priv = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
    const pub = cat(new Uint8Array([4]), unb64u(jwk.x), unb64u(jwk.y));
    keys = { priv, pub, pubText: b64u(pub) };
    return keys;
  }
  async function publicKey() { return (await vapid()).pubText; }

  /* The signed "who is sending" token for one push service. */
  async function authHeader(endpoint) {
    const K = await vapid();
    const aud = new URL(endpoint).origin;
    const head = b64u(te.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
    const body = b64u(te.encode(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subject })));
    const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, K.priv, te.encode(head + '.' + body));
    return 'vapid t=' + head + '.' + body + '.' + b64u(sig) + ', k=' + K.pubText;
  }

  /* The message, encrypted for this one phone (RFC 8291). */
  async function encrypt(sub, text) {
    const uaPub = unb64u(sub.keys.p256dh), authSecret = unb64u(sub.keys.auth);
    const mine = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
    const asPub = new Uint8Array(await crypto.subtle.exportKey('raw', mine.publicKey));
    const theirs = await crypto.subtle.importKey('raw', uaPub, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
    const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: theirs }, mine.privateKey, 256));
    const prkKey = await hmac(authSecret, shared);
    const ikm = await hmac(prkKey, cat(te.encode('WebPush: info\0'), uaPub, asPub, new Uint8Array([1])));
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const prk = await hmac(salt, ikm);
    const cek = (await hmac(prk, cat(te.encode('Content-Encoding: aes128gcm\0'), new Uint8Array([1])))).slice(0, 16);
    const nonce = (await hmac(prk, cat(te.encode('Content-Encoding: nonce\0'), new Uint8Array([1])))).slice(0, 12);
    const key = await crypto.subtle.importKey('raw', cek, { name: 'AES-GCM' }, false, ['encrypt']);
    const plain = cat(te.encode(text), new Uint8Array([2]));
    const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, plain));
    const rs = new Uint8Array([0, 0, 16, 0]);                          // record size 4096
    return cat(salt, rs, new Uint8Array([asPub.length]), asPub, sealed);
  }

  /* Send one message to one phone. Returns the push service's status (410/404 = that phone is gone). */
  async function send(sub, message) {
    const body = await encrypt(sub, JSON.stringify(message));
    const res = await fetchImpl(sub.endpoint, { method: 'POST', body,
      headers: { 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '86400', Urgency: 'normal',
                 Authorization: await authHeader(sub.endpoint) } });
    return res ? Number(res.status) || 0 : 0;
  }
  return { publicKey, send, encrypt, authHeader };
}
export { b64u, unb64u };
