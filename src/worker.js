// MADi — Cloudflare Workers sürümü (D1 veritabanı + R2 dosya deposu + statik dosyalar).
// Node sürümündeki (server.js) tüm uç noktalar aynı davranışla taşındı. Farklar dosyanın sonunda ve BENIOKU-CLOUDFLARE.md'de.
import SCHEMA from '../migrations/0001_init.sql';
import SCHEMA2 from '../migrations/0002_kurum.sql';

/* ---------- küçük yardımcılar ---------- */
const now = () => Date.now();
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const unhex = h => new Uint8Array((h.match(/../g) || []).map(x => parseInt(x, 16)));
const rid = (n = 12) => hex(crypto.getRandomValues(new Uint8Array(n)));
const enc = new TextEncoder();
const sha = async s => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
const b64 = s => { const u = enc.encode(s); let r = ''; for (let i = 0; i < u.length; i += 0x8000) r += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(r); };
const sameBytes = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i]; return d === 0; };
const fail = (code, msg) => { const e = new Error(msg); e.code = code; return e; };

/* Şifre: PBKDF2-SHA256 (Web Crypto). Biçim: "p2$<tur>$<hex>". Workers'ta en fazla 100000 tur desteklenir. */
const PW_ITER = 100000;
async function hashPw(pw, salt, iter = PW_ITER) {
  const k = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: iter }, k, 256);
  return 'p2$' + iter + '$' + hex(bits);
}
async function okPw(pw, salt, stored) {
  const m = /^p2\$(\d+)\$([0-9a-f]+)$/.exec(String(stored || '')); if (!m) { await hashPw(pw, salt); return false; }
  const h = await hashPw(pw, salt, +m[1]); return sameBytes(unhex(h.split('$')[2]), unhex(m[2]));
}

/* ---------- güvenlik: saklanan tasarım verisini temizle (server.js ile aynı) ---------- */
const SAFE_TAGS = new Set(['b', 'i', 'u', 'strong', 'em', 'span', 'br', 'div', 'p', 'font', 'sub', 'sup', 'ul', 'ol', 'li']);
const SAFE_ATTR = new Set(['style', 'color', 'face', 'size']);
const SAFE_URL = /^(data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+|https:\/\/[A-Za-z0-9._~:\/?#\[\]@!$&'()*+,;=%-]+|blob:[A-Za-z0-9-]+|\/[A-Za-z0-9._~:\/?#@!$&()*+,;=%-]*)$/;
function cleanHtml(h) {
  return String(h).replace(/<!--[\s\S]*?-->/g, '').replace(/<\/?([a-zA-Z][a-zA-Z0-9]*)\b([^>]*)>/g, (m, tag, attrs) => {
    tag = tag.toLowerCase(); if (!SAFE_TAGS.has(tag)) return '';
    if (m.startsWith('</')) return '</' + tag + '>';
    const keep = []; const re = /([a-zA-Z-]+)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/g; let a;
    while ((a = re.exec(attrs))) {
      const k = a[1].toLowerCase(); if (!SAFE_ATTR.has(k)) continue;
      const v = a[2].replace(/^["']|["']$/g, '');
      if (/expression|url\s*\(|javascript|@import|behavior|[<>"]/i.test(v)) continue;
      keep.push(k + '="' + v + '"');
    }
    return '<' + tag + (keep.length ? ' ' + keep.join(' ') : '') + '>';
  });
}
const BAD_MARKUP = /<\s*\/?\s*(script|iframe|frame|object|embed|foreignobject|img|style|link|meta|base|animate\w*|set|audio|video|math|form|input|a)\b|<[^>]*[\s"'\/]on[a-z]+\s*=|javascript:|vbscript:|data:text\/html/i;
function cleanTree(v, key) {
  if (typeof v === 'string') {
    if (key === 'html') return cleanHtml(v);
    if (key === 'markup') return BAD_MARKUP.test(v) ? undefined : v;
    if (key === 'name') return v.replace(/[<>]/g, '');
    if (/^(src|thumb|url|img|bg|bgImage|image)$/i.test(key || '')) return SAFE_URL.test(v) ? v : undefined;
    return v;
  }
  if (Array.isArray(v)) return v.map(x => cleanTree(x, key)).filter(x => x !== undefined);
  if (v && typeof v === 'object') { const o = {}; for (const k of Object.keys(v)) { const r = cleanTree(v[k], k); if (r !== undefined) o[k] = r; } return o; }
  return v;
}
const cleanJson = str => { try { return JSON.stringify(cleanTree(JSON.parse(str))); } catch (e) { return '{}'; } };
const validEmail = e => typeof e === 'string' && e.length <= 160 && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(e);
const cleanName = n => { n = String(n || '').trim(); if (n.length < 2 || n.length > 60) throw fail(400, 'Ad 2-60 karakter olmalı'); return n; };
const cleanPw = p => { p = String(p || ''); if (p.length < 8 || p.length > 200) throw fail(400, 'Şifre en az 8 karakter olmalı'); return p; };
const cleanEmail = e => { e = String(e || '').trim().toLowerCase(); if (!validEmail(e)) throw fail(400, 'Geçerli bir e-posta girin'); return e; };
const pub = u => ({ id: u.id, email: u.email, name: u.name, role: u.role });

/* ---------- yanıtlar ---------- */
const SEC = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'X-Frame-Options': 'SAMEORIGIN' };
const send = (code, body, h = {}) => new Response(code === 304 ? null : body, { status: code, headers: { ...SEC, ...h } });
const json = (code, obj, h = {}) => send(code, JSON.stringify(obj), { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...h });
const raw = s => send(200, s, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
async function readBody(req, limit) {
  const cl = +req.headers.get('content-length') || 0; if (cl > limit) throw fail(413, 'İçerik çok büyük');
  const buf = await req.arrayBuffer(); if (buf.byteLength > limit) throw fail(413, 'İçerik çok büyük');
  const s = new TextDecoder().decode(buf); if (!s) return {};
  try { const j = JSON.parse(s); if (j === null || typeof j !== 'object') throw 0; return j; } catch (e) { throw fail(400, 'Geçersiz JSON'); }
}
const getCookie = (req, n) => { const m = (req.headers.get('cookie') || '').split(/;\s*/).find(c => c.startsWith(n + '=')); return m ? decodeURIComponent(m.slice(n.length + 1)) : ''; };

/* ---------- uygulama (istek başına bağlam) ---------- */
let READY = null;   // şema + ilk yönetici: her yalıtım (isolate) için bir kez
async function ensure(env) {
  if (!READY) READY = (async () => {
    for (const SQL of [SCHEMA, SCHEMA2]) await env.DB.exec(SQL.split('\n').filter(l => l.trim() && !l.trim().startsWith('--')).join('\n'));   // D1 exec: satır başına bir komut
    const sc = ((await env.DB.prepare('PRAGMA table_info(sessions)').all()).results || []).map(c => c.name);   // sonradan eklenen sütunlar (oturum geçmişi)
    for (const [c, t] of [['created', 'INTEGER'], ['ip', 'TEXT'], ['ua', 'TEXT']]) if (!sc.includes(c)) await env.DB.prepare('ALTER TABLE sessions ADD COLUMN ' + c + ' ' + t).run();
    const adm = await env.DB.prepare("SELECT 1 AS x FROM users WHERE role='admin'").first();
    if (!adm && env.ADMIN_PASSWORD) {
      const email = String(env.ADMIN_EMAIL || 'admin@studyo.local').toLowerCase(), ex = await env.DB.prepare('SELECT id FROM users WHERE email=?').bind(email).first();
      if (ex) await env.DB.prepare("UPDATE users SET role='admin' WHERE id=?").bind(ex.id).run();
      else { const salt = rid(16); await env.DB.prepare('INSERT INTO users(id,email,name,salt,hash,role,created) VALUES(?,?,?,?,?,?,?)').bind(rid(), email, 'Yönetici', salt, await hashPw(env.ADMIN_PASSWORD, salt), 'admin', now()).run(); }
    }
  })().catch(e => { READY = null; throw e; });
  return READY;
}

function App(req, env, ctx, url) {
  const DB = env.DB, R2 = env.FILES;
  const one = (sql, ...a) => DB.prepare(sql).bind(...a).first();
  const all = async (sql, ...a) => (await DB.prepare(sql).bind(...a).all()).results || [];
  const run = (sql, ...a) => DB.prepare(sql).bind(...a).run();
  const MAIL = !!env.SMTP_HOST;
  const ENV_SIGNUP = String(env.ALLOW_SIGNUP ?? 'true') !== 'false', ENV_QUOTA = +env.USER_QUOTA_MB || 300;
  const TR_URL = String(env.TRANSLATE_URL || '').replace(/\/+$/, ''), TR_KEY = env.TRANSLATE_KEY || '';
  const ip = req.headers.get('cf-connecting-ip') || 'yerel';
  const https = url.protocol === 'https:' || env.COOKIE_SECURE === '1';
  const baseUrl = () => String(env.BASE_URL || url.origin).replace(/\/$/, '');
  const audit = (actor, action, target, detail) => run('INSERT INTO audit(ts,actor,action,target,detail) VALUES(?,?,?,?,?)', now(), actor || 'sistem', action, target || '', String(detail || '').slice(0, 300));
  async function settings() {
    let s = {}; try { const c = await one("SELECT v FROM config WHERE k='settings'"); if (c) s = JSON.parse(c.v); } catch (e) { }
    return { signup: s.signup === undefined ? ENV_SIGNUP : !!s.signup, quotaMB: +s.quotaMB > 0 ? +s.quotaMB : ENV_QUOTA, announce: String(s.announce || s.announcement || ''), annLevel: ['info', 'warn', 'ok'].includes(s.annLevel) ? s.annLevel : 'info', domains: Array.isArray(s.domains) ? s.domains : cleanDomains(env.ALLOWED_DOMAINS ?? 'artuklu.edu.tr'), maintenance: !!s.maintenance, mmsg: String(s.mmsg || ''), features: cleanFeat(s.features), guest: s.guest === undefined ? true : !!s.guest };
  }
  const DOWN = ST => fail(503, ST.mmsg || 'Sistem bakımda. Lütfen daha sonra tekrar deneyin.');
  /* Kurum profili (kuruma özel sürüm): ad, logo, renk paleti, yazı tipleri, marka kilidi, e-posta istisnaları */
  async function org() {
    let o = {}; try { const c = await one("SELECT v FROM config WHERE k='org'"); if (c) o = JSON.parse(c.v); } catch (e) { }
    return cleanOrg({ ...ORG0, ...o });
  }
  async function aiCfg() {
    let o = {}; try { const c = await one("SELECT v FROM config WHERE k='ai'"); if (c) o = JSON.parse(c.v); } catch (e) { }
    const num = (v, d) => Number.isFinite(+v) && v !== null && v !== '' ? +v : d;
    const models = Array.isArray(o.models) ? o.models.filter(k => IMG[k]) : Object.keys(IMG).filter(k => k !== 'tipografi');
    const users = {}; if (o.users && typeof o.users === 'object') for (const [k, v] of Object.entries(o.users).slice(0, 2000)) if (/^[a-f0-9]{24}$/.test(k) && v && typeof v === 'object') users[k] = { ban: !!v.ban, t: v.t === null || v.t === undefined || v.t === '' ? null : Math.max(0, Math.min(5000, Math.round(+v.t) || 0)), i: v.i === null || v.i === undefined || v.i === '' ? null : Math.max(0, Math.min(1000, Math.round(+v.i) || 0)) };
    return { on: o.on === undefined ? true : !!o.on, image: o.image === undefined ? true : !!o.image, translate: o.translate === undefined ? true : !!o.translate, critique: o.critique === undefined ? true : !!o.critique,
      textDay: num(o.textDay, 40), imageDay: num(o.imageDay, 5), typoDay: num(o.typoDay, 1), imageModel: IMG[o.imageModel] ? o.imageModel : 'pro', models: models.length ? models : ['pro'],
      smart: o.smart === undefined ? true : !!o.smart, brand: o.brand === undefined ? true : !!o.brand, users };
  }
  const exempt = async email => { if (env.ADMIN_EMAIL && email === String(env.ADMIN_EMAIL).trim().toLowerCase()) return true; return (await org()).exceptions.includes(email); };
  async function addUser(email, name, pw, role) { const salt = rid(16), id = rid(); await run('INSERT INTO users(id,email,name,salt,hash,role,created) VALUES(?,?,?,?,?,?,?)', id, email, name, salt, await hashPw(pw, salt), role, now()); return id; }
  async function setPw(id, pw) { const salt = rid(16), h = await hashPw(pw, salt); await DB.batch([DB.prepare('UPDATE users SET salt=?, hash=? WHERE id=?').bind(salt, h, id), DB.prepare('DELETE FROM sessions WHERE user_id=?').bind(id), DB.prepare('UPDATE resets SET handled=1 WHERE user_id=?').bind(id)]); }
  async function makeReset(userId) { const token = rid(32); await DB.batch([DB.prepare('DELETE FROM resets WHERE user_id=? AND used=0').bind(userId), DB.prepare('INSERT INTO resets(id,user_id,token,expires,requested) VALUES(?,?,?,?,?)').bind(rid(8), userId, await sha(token), now() + 864e5, now())]); return token; }
  async function authUser() {
    const t = getCookie(req, 'sid'); if (!t) return null;
    const s = await one('SELECT user_id, expires, imp_by FROM sessions WHERE token=?', await sha(t)); if (!s || s.expires < now()) return null;
    const u = await one('SELECT id,email,name,role,disabled,quota_mb FROM users WHERE id=?', s.user_id); if (!u || u.disabled) return null;
    if (s.imp_by) { const a = await one('SELECT name FROM users WHERE id=?', s.imp_by); u.imp = { admin: a ? a.name : 'Yönetici', by: s.imp_by }; }
    return u;
  }
  async function sessionCookie(uid, impBy) {
    const t = rid(32), ttl = impBy ? 2 * 3600 : 30 * 86400; await run('INSERT INTO sessions(token,user_id,expires,imp_by,created,ip,ua) VALUES(?,?,?,?,?,?,?)', await sha(t), uid, now() + ttl * 1000, impBy || null, now(), String(ip).slice(0, 64), String(req.headers.get('user-agent') || '').slice(0, 200));
    return `sid=${t}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${ttl}${https ? '; Secure' : ''}`;
  }
  /* Hız sınırı: D1'de tutulur (tüm sunucu kopyaları ortak görür, yeniden başlatmada sıfırlanmaz) */
  const W = 600000;
  const count = async k => (await one('SELECT COUNT(*) AS n FROM tries WHERE k=? AND ts>?', ip + '|' + k, now() - W)).n;
  const overLimit = async (k, max = 15) => (await count(k)) >= max;
  const bumpFail = k => { if (Math.random() < .02) ctx.waitUntil(run('DELETE FROM tries WHERE ts<?', now() - W)); return run('INSERT INTO tries(k,ts) VALUES(?,?)', ip + '|' + k, now()); };
  const limited = async (k, max = 15) => { await bumpFail(k); return (await count(k)) > max; };
  const usage = async uid => (await one('SELECT COALESCE(SUM(size),0) AS s FROM items WHERE user_id=?', uid)).s;
  const itemKey = (uid, kind, id) => `items/${uid}/${kind}/${encodeURIComponent(id)}`;
  const tplKey = key => 'tpl/' + encodeURIComponent(key);
  async function delPrefix(prefix) { let cur; do { const l = await R2.list({ prefix, cursor: cur }); if (l.objects.length) await R2.delete(l.objects.map(o => o.key)); cur = l.truncated ? l.cursor : null; } while (cur); }
  const asset = (p, keep) => env.ASSETS.fetch(new Request(new URL(p, url.origin), keep ? { headers: req.headers } : undefined));

  async function sendMail(to, subject, text) {
    const { connect } = await import('cloudflare:sockets');
    const host = env.SMTP_HOST, port = +(env.SMTP_PORT || 465), mode = env.SMTP_TLS || (port === 465 ? 'ssl' : 'starttls'), from = env.SMTP_FROM || env.SMTP_USER;
    let sock = connect({ hostname: host, port }, { secureTransport: mode === 'ssl' ? 'on' : mode === 'starttls' ? 'starttls' : 'off', allowHalfOpen: false });
    let rd = sock.readable.getReader(), wr = sock.writable.getWriter(), buf = ''; const dec = new TextDecoder();
    const reply = async () => { for (; ;) { const m = buf.match(/^(?:\d{3}-.*\r\n)*\d{3}[ \r].*\r\n/); if (m) { buf = buf.slice(m[0].length); return m[0]; } const { value, done } = await rd.read(); if (done) throw new Error('SMTP bağlantısı kapandı'); buf += dec.decode(value, { stream: true }); } };
    const cmd = async (c, ok) => { if (c !== null) await wr.write(enc.encode(c + '\r\n')); const r = await reply(); if (!r.startsWith(String(ok))) throw new Error('SMTP: ' + r.trim()); return r; };
    try {
      await cmd(null, 220); await cmd('EHLO madi', 250);
      if (mode === 'starttls') { await cmd('STARTTLS', 220); rd.releaseLock(); wr.releaseLock(); sock = sock.startTls(); rd = sock.readable.getReader(); wr = sock.writable.getWriter(); buf = ''; await cmd('EHLO madi', 250); }
      if (env.SMTP_USER) { await cmd('AUTH LOGIN', 334); await cmd(b64(env.SMTP_USER), 334); await cmd(b64(env.SMTP_PASS || ''), 235); }
      await cmd('MAIL FROM:<' + from + '>', 250); await cmd('RCPT TO:<' + to + '>', 250); await cmd('DATA', 354);
      const msg = ['From: MAU Tasarım Stüdyosu <' + from + '>', 'To: <' + to + '>', 'Subject: =?UTF-8?B?' + b64(subject) + '?=', 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', b64(text).replace(/(.{76})/g, '$1\r\n')].join('\r\n');
      await cmd(msg + '\r\n.', 250); try { await wr.write(enc.encode('QUIT\r\n')); } catch (e) { }
    } finally { try { await sock.close(); } catch (e) { } }
  }

  async function route() {
    const m = req.method === 'HEAD' ? 'GET' : req.method, p = url.pathname;
    if (m !== 'GET' && p.startsWith('/api/') && req.headers.get('x-requested-with') !== 'studyo') throw fail(403, 'İstek reddedildi');
    if (m === 'GET' && (p === '/' || p === '/index.html')) return page('/index.html');
    if (m === 'GET' && p === '/logo.png') return asset('/logo.png');
    if (m === 'GET' && (p === '/favicon.png' || p === '/favicon.ico')) return asset('/favicon.png');
    const libM = m === 'GET' ? p.match(/^\/lib\/([a-z.-]+\.(?:js|mjs))$/) : null;
    if (libM && LIBS.has(libM[1])) { const r = await asset('/lib/' + libM[1], true); const x = new Response(r.body, r); x.headers.set('Content-Type', 'text/javascript; charset=utf-8'); if (r.status === 200) x.headers.set('Cache-Control', 'public, max-age=604800'); return x; }
    const dataM = m === 'GET' ? p.match(/^\/data\/(layered|refs)\.js$/) : null;   // index.html'den ayrılmış büyük veri blokları (tools/split_data.py); sürüm etiketiyle kalıcı önbellek
    if (dataM) { const r = await asset('/data/' + dataM[1] + '.js', true); const x = new Response(r.body, r); x.headers.set('Content-Type', 'text/javascript; charset=utf-8'); if (r.status === 200) x.headers.set('Cache-Control', url.searchParams.get('v') ? 'public, max-age=31536000, immutable' : 'public, max-age=300'); return x; }
    const fontM = m === 'GET' ? p.match(/^\/fonts\/([a-z-]+-[0-9]{3}i?\.ttf|OFL\.txt)$/) : null;   // vektör PDF ve kavisli yazı için TTF (SIL OFL)
    if (fontM) { const r = await asset('/fonts/' + fontM[1], true); const x = new Response(r.body, r); x.headers.set('Content-Type', fontM[1].endsWith('.ttf') ? 'font/ttf' : 'text/plain; charset=utf-8'); if (r.status === 200) x.headers.set('Cache-Control', 'public, max-age=2592000, immutable'); return x; }
    if (m === 'GET' && p === '/pdf') { if (!(await authUser())) return send(302, '', { Location: '/' }); return page('/pdf.html'); }
    let r;
    if (m === 'GET' && (r = p.match(/^\/uploads\/([a-f0-9]{24}\.(jpg|png|webp))$/))) {
      const o = await R2.get('uploads/' + r[1]); if (!o) throw fail(404, 'Bulunamadı');
      return send(200, o.body, { 'Content-Type': { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }[r[2]], 'Cache-Control': 'public, max-age=31536000, immutable' });
    }
    if (m === 'GET' && p === '/org-logo') {
      const o = await R2.get('org/logo'); if (!o) throw fail(404, 'Bulunamadı');
      return send(200, o.body, { 'Content-Type': (o.httpMetadata && o.httpMetadata.contentType) || 'image/png', 'Cache-Control': 'public, max-age=300', 'Content-Security-Policy': "default-src 'none'" });
    }
    if (!p.startsWith('/api/')) throw fail(404, 'Bulunamadı');
    let u = await authUser(); const ST = await settings();
    if (m === 'GET' && p === '/api/me') { if (u) ctx.waitUntil(run('UPDATE users SET seen=? WHERE id=?', now(), u.id)); return json(200, { user: u ? pub(u) : null, guest: ST.guest, signup: ST.signup, announce: u ? ST.announce : '', annLevel: ST.annLevel, maintenance: ST.maintenance ? { msg: ST.mmsg || 'Sistem bakımda.' } : null, domains: ST.domains, imp: u && u.imp ? { admin: u.imp.admin } : null, mail: MAIL, features: ST.features }); }
    if (m === 'GET' && p === '/api/org') { const o = await org(); delete o.exceptions; return json(200, o); }
    if (m === 'POST' && p === '/api/register') {
      if (ST.maintenance) throw DOWN(ST); if (!ST.signup) throw fail(403, 'Üyelik şu an kapalı'); if (await limited('reg', 40)) throw fail(429, 'Çok fazla deneme, biraz bekleyin');
      const b = await readBody(req, 20000), email = cleanEmail(b.email), name = cleanName(b.name), pw = cleanPw(b.password);
      if (!domainOk(ST, email) && !(await exempt(email))) throw fail(403, 'Bu sisteme yalnızca ' + ST.domains.map(d => '@' + d).join(', ') + ' uzantılı e-postalarla üye olunabilir');
      if (await one('SELECT 1 AS x FROM users WHERE email=?', email)) throw fail(409, 'Bu e-posta zaten kayıtlı');
      // İlk kurulum: hiç yönetici yoksa ADMIN_EMAIL adresiyle kayıt olan hesap yönetici olur (şifreyi sahibi kendisi seçer)
      const first = !!env.ADMIN_EMAIL && email === String(env.ADMIN_EMAIL).trim().toLowerCase() && !(await one("SELECT 1 AS x FROM users WHERE role='admin'")), role = first ? 'admin' : 'user';
      const id = await addUser(email, name, pw, role); await audit(email, first ? 'ilk yönetici olarak kayıt oldu' : 'üye oldu', email); return json(200, { user: pub({ id, email, name, role }) }, { 'Set-Cookie': await sessionCookie(id) });
    }
    if (m === 'POST' && p === '/api/login') {
      const b = await readBody(req, 20000), em = String(b.email || '').trim().toLowerCase(), pw = String(b.password || '');
      const kIp = 'login', kEm = 'login|' + em.slice(0, 160);
      if (await overLimit(kEm, 10) || await overLimit(kIp, 100)) throw fail(429, 'Çok fazla hatalı deneme, 10 dakika sonra tekrar deneyin');
      const x = await one('SELECT * FROM users WHERE email=?', em), good = await okPw(pw, x ? x.salt : 'dummy-salt', x ? x.hash : 'p2$' + PW_ITER + '$00');
      if (!x || !good) { await DB.batch([DB.prepare('INSERT INTO tries(k,ts) VALUES(?,?)').bind(ip + '|' + kEm, now()), DB.prepare('INSERT INTO tries(k,ts) VALUES(?,?)').bind(ip + '|' + kIp, now())]); throw fail(401, 'E-posta veya şifre hatalı'); }
      if (x.disabled) throw fail(403, 'Hesap pasif durumda');
      if (ST.maintenance && x.role !== 'admin') throw DOWN(ST);
      return json(200, { user: pub(x) }, { 'Set-Cookie': await sessionCookie(x.id) });
    }
    if (m === 'POST' && p === '/api/logout') { const t = getCookie(req, 'sid'); if (t) await run('DELETE FROM sessions WHERE token=?', await sha(t)); return json(200, { ok: true }, { 'Set-Cookie': 'sid=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0' }); }
    if (m === 'POST' && p === '/api/forgot') {
      if (await limited('forgot', 20)) throw fail(429, 'Çok fazla deneme, biraz bekleyin');
      const b = await readBody(req, 20000), email = String(b.email || '').trim().toLowerCase(), x = validEmail(email) ? await one('SELECT * FROM users WHERE email=?', email) : null;
      if (x && !x.disabled) {
        const token = await makeReset(x.id); await audit(email, 'şifre sıfırlama talebi', email);
        if (MAIL) ctx.waitUntil(sendMail(x.email, 'MAU Tasarım Stüdyosu şifre sıfırlama', 'Merhaba ' + x.name + ',\n\nŞifrenizi sıfırlamak için bağlantı (24 saat geçerli):\n' + baseUrl() + '/#reset=' + token + '\n\nBu talebi siz yapmadıysanız bu e-postayı dikkate almayın.').catch(e => console.error('E-posta gönderilemedi:', e.message)));
      }
      return json(200, { ok: true, mail: MAIL });
    }
    if (m === 'POST' && p === '/api/reset') {
      if (await limited('reset', 20)) throw fail(429, 'Çok fazla deneme, biraz bekleyin');
      const b = await readBody(req, 20000), pw = cleanPw(b.password), x = await one('SELECT * FROM resets WHERE token=? AND used=0 AND expires>?', await sha(String(b.token || '')), now());
      if (!x) throw fail(400, 'Bağlantı geçersiz veya süresi dolmuş. Yeni bir talep oluşturun.');
      await setPw(x.user_id, pw); await run('UPDATE resets SET used=1 WHERE id=?', x.id); const t = await one('SELECT email FROM users WHERE id=?', x.user_id); await audit(t && t.email, 'şifresini sıfırladı', t && t.email); return json(200, { ok: true });
    }
    // Misafir kullanımı (yönetici ayarı "guest"; şimdilik açık): giriş yapmadan tasarım yapılır, tasarımlar tarayıcıda saklanır.
    // Misafire yalnızca okuma ve yapay zekâ/görsel araçları açıktır; hakları IP başına ve günlük toplamda sınırlıdır.
    if (!u) {
      const GOK = (m === 'GET' && (/^\/api\/(tpl|stock|ktpl|tags)(\/|$)/.test(p) || p === '/api/ai')) || (m === 'POST' && (/^\/api\/ai\/(text|image|design|critique|critique-batch|edit|suggest|brief|inpaint)$/.test(p) || p === '/api/img/fx' || p === '/api/translate'));
      if (!ST.guest || !GOK) throw fail(401, ST.guest ? 'Bu işlem için giriş yapın' : 'Giriş yapmalısınız');
      const ip = req.headers.get('cf-connecting-ip') || req.headers.get('x-forwarded-for') || '0';
      u = { id: 'g' + (await sha('misafir:' + ip)).slice(0, 23), email: 'misafir', name: 'Misafir', role: 'guest', guest: true };
    }
    // --- Yapay zekâ (Cloudflare Workers AI; ücretsiz planda günde 10 000 Neuron). Ayarlar: config 'ai' ---
    const AIC = await aiCfg(), AIOK = !!env.AI, isAdm = u.role === 'admin', day = new Date().toISOString().slice(0, 10);
    const aiKey = (kind, id) => 'ai:' + kind + ':' + id + ':' + day;
    const aiUsed = async (kind, id) => { const c = await one('SELECT n FROM counters WHERE k=?', aiKey(kind, id || u.id)); return c ? c.n : 0; };
    const UO = AIC.users[u.id] || {};
    const GLIM = { t: 20, i: 3, it: 3 }, GDAY = { t: 400, i: 60, it: 60 };   // misafir: kişi başı ve günlük toplam
    const aiLimit0 = kind => kind === 'it' ? (UO.i !== null && UO.i !== undefined ? Math.min(UO.i, AIC.typoDay) : AIC.typoDay) : kind === 'i' ? (UO.i !== null && UO.i !== undefined ? UO.i : AIC.imageDay) : (UO.t !== null && UO.t !== undefined ? UO.t : AIC.textDay);
    const aiLimit = kind => u.guest ? Math.min(aiLimit0(kind), GLIM[kind] || 3) : aiLimit0(kind);
    async function aiGate(kind) {
      if (!AIOK) throw fail(503, 'Yapay zekâ bağlantısı yok (Workers AI). Yönetici wrangler.jsonc içine "ai" bağlantısını ekleyip yeniden yayınlamalı.');
      if (!AIC.on) throw fail(403, 'Yapay zekâ yönetici tarafından kapatıldı');
      if (!isAdm && !ST.features.ai) throw fail(403, 'Yapay zekâ özelliği yönetici tarafından kapatıldı');
      if (!isAdm && UO.ban) throw fail(403, 'Hesabınız için yapay zekâ kullanımı yönetici tarafından kapatıldı');
      if ((kind === 'i' || kind === 'it') && !AIC.image) throw fail(403, 'Görsel üretimi yönetici tarafından kapatıldı');
      if (u.guest) { const g = await one('SELECT n FROM counters WHERE k=?', 'aig:' + kind + ':' + day); if (g && g.n >= (GDAY[kind] || 60)) throw fail(429, 'Misafirler için bugünkü yapay zekâ hakkı doldu. Giriş yaparak devam edebilirsiniz.'); }
      if (!isAdm) { const lim = aiLimit(kind); if (await aiUsed(kind) >= lim) throw fail(429, 'Bugünkü yapay zekâ ' + (kind === 'it' ? 'yazılı tasarım (tipografi) görseli' : kind === 'i' ? 'görsel' : 'metin') + ' hakkınız doldu (' + lim + '). Yarın yenilenir.'); }
    }
    const bump = async (k, by, ttl) => { const c = await one('SELECT n FROM counters WHERE k=?', k); await run('INSERT OR REPLACE INTO counters(k,n,exp) VALUES(?,?,?)', k, (c ? c.n : 0) + by, now() + ttl); };
    /* kullanım: kişi/gün (hak takibi) + günlük toplam ve model bazında istatistik (yönetici paneli, 35 gün) + yaklaşık Neuron */
    const aiCount = async (kind, model, neurons) => { await bump(aiKey(kind, u.id), 1, 3 * 864e5); if (u.guest) await bump('aig:' + kind + ':' + day, 1, 3 * 864e5); await bump('aist:' + day + ':' + kind, 1, 35 * 864e5); if (model) await bump('aism:' + day + ':' + model, 1, 35 * 864e5); if (neurons) await bump('aine:' + day, Math.round(neurons), 35 * 864e5); };
    async function aiRun(model, inp) {
      try { return await env.AI.run(model, inp); }
      catch (e) { const t = String(e && e.message || e); if (/3036|neuron|daily free|limit/i.test(t)) throw fail(503, 'Cloudflare yapay zekâ ücretsiz kotası doldu; her gün 03:00\'te (TSİ) yenilenir.'); console.error(e); throw fail(502, 'Yapay zekâ yanıt vermedi: ' + t.slice(0, 120)); }
    }
    const aiText = r => { let t = r == null ? '' : typeof r === 'string' ? r : typeof r.response === 'string' ? r.response : (r.response && typeof r.response === 'object') ? JSON.stringify(r.response) : (r.choices && r.choices[0] && r.choices[0].message && r.choices[0].message.content) || r.result || ''; return String(t).replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/^[\s\S]*?<\/think>/i, '').trim(); };
    const AI_MODELS = aiModels(env);
    const chat = async (sys, usr, max = 700, temp = 0.4) => {
      const inp = { messages: [{ role: 'system', content: sys }, { role: 'user', content: usr }], max_tokens: max, temperature: temp };
      try { const t = aiText(await aiRun(AI_MODELS.text, { ...inp, chat_template_kwargs: { enable_thinking: false } })); if (t) return t; }
      catch (e) { if (e.code === 503 || !AI_MODELS.text2) throw e; }
      return aiText(await aiRun(AI_MODELS.text2, inp));   // yedek model
    };
    const m2m = async (text, src, tgt) => { if (!text.trim()) return ''; const r = await aiRun(AI_MODELS.translate, { text, source_lang: src, target_lang: tgt }); return String((r && (r.translated_text || r.response)) || '').trim(); };
    const jsonOf = t => { const mm = String(t || '').replace(/```(?:json)?/gi, '').match(/\{[\s\S]*\}/); try { return JSON.parse(mm ? mm[0] : '{}'); } catch (e) { return null; } };
    const imgModels = () => AIC.models.map(k => ({ k, label: IMG[k].label, refs: IMG[k].refs || 0, text: !!IMG[k].text, n: IMG[k].n }));
    if (m === 'GET' && p === '/api/ai') return json(200, { on: AIOK && AIC.on && (isAdm || ST.features.ai) && !(UO.ban && !isAdm), connected: AIOK, image: AIOK && AIC.on && AIC.image, translate: AIOK && AIC.on && AIC.translate, critique: AIOK && AIC.on && AIC.critique,
      textDay: aiLimit('t'), imageDay: aiLimit('i'), typoDay: aiLimit('it'), admin: isAdm, used: { text: await aiUsed('t'), image: await aiUsed('i'), typo: await aiUsed('it') },
      models: imgModels(), imageModel: AIC.imageModel, smart: AIC.smart, brand: AIC.brand, aspects: Object.keys(ASPECT), styles: Object.keys(STYLES).map(k => ({ k, label: STYLES[k][0] })) });
    if (m === 'POST' && p === '/api/ai/brief') {
      await aiGate('t'); const b = await readBody(req, 20000), text = String(b.text || '').trim().slice(0, 1500); if (!text) throw fail(400, 'İstek metni boş');
      const out = await chat('Sen bir üniversite kurumsal iletişim asistanısın. Kullanıcının afiş/duyuru isteğinden alanları çıkar. YALNIZCA şu JSON nesnesini döndür, başka hiçbir şey yazma: {"title":"","sub":"","date":"","time":"","place":"","speakers":[],"org":"","mood":"","visual":""}. Kurallar: title kısa ve çarpıcı Türkçe başlık (en çok 8 kelime, metinde yoksa uygun bir başlık üret); sub tek cümlelik alt başlık; date "12 Mayıs 2027" biçiminde; time "14:00"; speakers unvanlarıyla en çok 4 kişi; mood tek kelime (resmi, enerjik, sakin, şık, akademik, kutlama, anma); visual: bu etkinliğin afiş arka planı için İngilizce, yazısız, 1 cümlelik görsel tarifi; bilinmeyen alanı boş bırak; uydurma tarih, yer veya kişi yazma.', text, 600);
      await aiCount('t', 'text'); const j = jsonOf(out); if (!j) throw fail(502, 'Yapay zekâ yanıtı anlaşılamadı');
      const cl = (v, n) => String(v == null ? '' : v).replace(/[<>"`]/g, '').replace(/\s+/g, ' ').trim().slice(0, n);
      return json(200, { title: cl(j.title, 120), sub: cl(j.sub, 200), date: cl(j.date, 60), time: cl(j.time, 30), place: cl(j.place, 120), speakers: (Array.isArray(j.speakers) ? j.speakers : []).map(x => cl(x, 80)).filter(Boolean).slice(0, 4), org: cl(j.org, 120), mood: cl(j.mood, 30), visual: cl(j.visual, 300) });
    }
    if (m === 'POST' && p === '/api/ai/inpaint') {   // nesne silme: fırçayla işaretlenen alan yeniden boyanır (önce SD 1.5 inpainting, olmazsa FLUX.2 başvuru görselleriyle)
      await aiGate('i'); const b = await readBody(req, 12 * 1048576);
      const im = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/=]+)$/.exec(String(b.image || '')), mk = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(String(b.mask || '')), mv = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/=]+)$/.exec(String(b.marked || ''));
      if (!im || !mk) throw fail(400, 'Görsel ya da maske gelmedi');
      const W = Math.max(256, Math.min(1024, Math.round(+b.w / 8) * 8 || 512)), H = Math.max(256, Math.min(1024, Math.round(+b.h / 8) * 8 || 512));
      const dec = x => Uint8Array.from(atob(x), c => c.charCodeAt(0)), what = String(b.prompt || '').replace(/[<>"`]/g, '').trim().slice(0, 200);
      let en = what; if (what && /[çğıöşüÇĞİÖŞÜ]|\b(ve|bir|ile|için)\b/i.test(what)) { try { en = (await m2m(what, 'tr', 'en')) || what; } catch (e) { if (e.code === 503) throw e; } }
      const toB64 = async r => { const buf = r instanceof ReadableStream ? await new Response(r).arrayBuffer() : r && r.image instanceof ReadableStream ? await new Response(r.image).arrayBuffer() : r && typeof r.image === 'string' ? null : r instanceof ArrayBuffer || ArrayBuffer.isView(r) ? r : null; if (!buf) return r && typeof r.image === 'string' ? r.image : ''; const a = new Uint8Array(buf); let s2 = ''; for (let i = 0; i < a.length; i += 0x8000) s2 += String.fromCharCode.apply(null, a.subarray(i, i + 0x8000)); return btoa(s2); };
      let out = '', used = 'sd15';
      try {
        const r = await aiRun('@cf/runwayml/stable-diffusion-v1-5-inpainting', { prompt: en ? 'replace with ' + en + ', seamless, photorealistic' : 'clean empty background, seamless continuation of the surroundings, photorealistic, no objects', negative_prompt: 'text, watermark, person, object, artifacts, blur', image: [...dec(im[2])], mask: [...dec(mk[1])], width: W, height: H, num_steps: 20, strength: 1, guidance: 7.5 });
        out = await toB64(r);
      } catch (e) { if (e.code === 503) throw e; console.error('SD inpainting kullanılamadı, FLUX.2 deneniyor', e.message); }
      if (!out) {
        used = 'pro'; const f = new FormData();
        f.append('prompt', (en ? 'Image 1 is the same photo as image 0 with a red marked area. Recreate image 0 exactly, but replace whatever is under the red marked area with: ' + en + '.' : 'Image 1 is the same photo as image 0 with a red marked area. Recreate image 0 exactly, but remove everything under the red marked area and fill it naturally with the surrounding background.') + ' Keep composition, colors, lighting and every other detail identical. No text, no watermark.');
        f.append('width', String(W)); f.append('height', String(H)); f.append('steps', '24');
        f.append('input_image_0', new Blob([dec(im[2])], { type: 'image/' + im[1] }), 'a.' + (im[1] === 'jpeg' ? 'jpg' : 'png'));
        if (mv) f.append('input_image_1', new Blob([dec(mv[2])], { type: 'image/' + mv[1] }), 'b.' + (mv[1] === 'jpeg' ? 'jpg' : 'png'));
        const rq = new Response(f); out = await toB64(await aiRun(IMG.pro.model, { multipart: { body: rq.body, contentType: rq.headers.get('content-type') } }));
      }
      if (!out) throw fail(502, 'Nesne silinemedi, tekrar deneyin');
      await aiCount('i', used === 'sd15' ? 'sd15-inpaint' : IMG.pro.model, used === 'sd15' ? 20 : IMG.pro.n);
      const mime = out.startsWith('/9j/') ? 'image/jpeg' : out.startsWith('UklG') ? 'image/webp' : 'image/png';
      return json(200, { src: 'data:' + mime + ';base64,' + out, model: used, w: W, h: H });
    }
    if (m === 'POST' && p === '/api/img/fx') {   // Cloudflare Images: arka plan kaldırma (BiRefNet) ve yapay zekâ ile büyütme (ESRGAN)
      if (!u) throw fail(401, 'Giriş yapın'); if (!env.IMAGES) throw fail(503, 'Görsel işleme bağlantısı (Images) yok');
      const b = await readBody(req, 16 * 1048576), op = String(b.op || ''); if (!['bg', 'upscale'].includes(op)) throw fail(400, 'Geçersiz işlem');
      const mt = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(b.image || '')); if (!mt) throw fail(400, 'Görsel gelmedi');
      if (!isAdm) { const c = await one('SELECT n FROM counters WHERE k=?', 'imfx:u:' + u.id + ':' + day); const lim = u.guest ? 10 : 30; if (c && c.n >= lim) throw fail(429, 'Bugünkü görsel işleme hakkınız doldu (' + lim + ').' + (u.guest ? ' Giriş yaparak devam edebilirsiniz.' : ' Yarın yenilenir.')); }
      if (u.guest) { const g = await one('SELECT n FROM counters WHERE k=?', 'imfx:g:' + day); if (g && g.n >= 200) throw fail(429, 'Misafirler için bugünkü görsel işleme hakkı doldu. Giriş yaparak devam edebilirsiniz.'); }
      const bytes = Uint8Array.from(atob(mt[2]), c => c.charCodeAt(0)); if (bytes.length > 15 * 1048576) throw fail(413, 'Görsel çok büyük (en çok 15 MB)');
      const mk = () => new Response(bytes).body;
      let info = null; try { info = await env.IMAGES.info(mk()); } catch (e) { throw fail(400, 'Görsel okunamadı'); }
      const fmt = op === 'bg' || mt[1] === 'png' ? 'image/png' : 'image/jpeg', k = Math.max(1, Math.min(4, Math.round(+b.scale) || 2));
      const once = () => { let h = env.IMAGES.input(mk()); h = op === 'bg' ? h.transform({ segment: 'foreground' }) : h.transform({ width: Math.min(6000, (info.width || 1000) * k), height: Math.min(6000, (info.height || 1000) * k), fit: { mode: 'contain', upscale: 'generate' } }); return h.output({ format: fmt, ...(fmt === 'image/jpeg' ? { quality: 92 } : {}) }); };
      let out; for (let i = 0; i < 3 && !out; i++) { try { out = (await once()).response(); } catch (e) { const msg = String(e && e.message || e); if (i < 2 && /9529|busy|meşgul|timeout/i.test(msg)) { await new Promise(r => setTimeout(r, 1200 * (i + 1))); continue; } throw fail(502, /9529|busy/i.test(msg) ? 'Görsel işleme hizmeti şu an yoğun, birazdan tekrar deneyin' : 'Görsel işlenemedi: ' + msg.slice(0, 160)); } }
      const buf = new Uint8Array(await out.arrayBuffer()); let bin = ''; for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
      await bump('imfx:' + day + ':' + op, 1, 35 * 864e5); await bump('imfx:u:' + u.id + ':' + day, 1, 3 * 864e5); if (u.guest) await bump('imfx:g:' + day, 1, 3 * 864e5);
      return json(200, { src: 'data:' + fmt + ';base64,' + btoa(bin), w: info.width, h: info.height, op });
    }
    if (m === 'POST' && p === '/api/ai/suggest') {   // açık tasarıma özel, uygulanabilir 5 öneri
      await aiGate('t'); const b = await readBody(req, 400000), els = (Array.isArray(b.els) ? b.els : []).slice(0, 90);
      const layer = JSON.stringify({ tuval: { w: Math.round(+b.w) || 500, h: Math.round(+b.h) || 500 }, katmanlar: els }).replace(/[<>`]/g, '').slice(0, 20000);
      const sys = 'Sen Mardin Artuklu Üniversitesi kurumsal iletişim biriminde kıdemli bir sanat yönetmenisin. Sana açık bir tasarımın katman listesi veriliyor. Bu tasarımı daha etkili, okunur ve profesyonel yapacak 5 SOMUT öneri üret. Her öneri tek tıkla bir tasarım yapay zekâsına verilecek bir düzenleme talimatı olsun (yazı değiştirme, boyut, renk, hizalama, yeni kısa metin ekleme, zemin rengi, fotoğrafı değiştirme gibi); genel tavsiye yazma. Tasarımda olmayan tarih, isim, rakam uydurma. Etiket en çok 5 kelime olsun. YALNIZCA şu JSON nesnesini döndür: {"oneriler":[{"etiket":"kısa düğme yazısı","istem":"yapay zekâya verilecek net Türkçe talimat","neden":"tek cümle gerekçe"}]}';
      const okj = o => { const jj = jsonOf(o); return jj && Array.isArray(jj.oneriler) && jj.oneriler.length ? jj : null; };
      let j = null; try { j = okj(await chat(sys, 'Tasarım: ' + layer, 1100, 0.6)); } catch (e) { if (e.code === 503) throw e; }
      if (!j && AI_MODELS.text2) { try { j = okj(aiText(await aiRun(AI_MODELS.text2, { messages: [{ role: 'system', content: sys }, { role: 'user', content: 'Tasarım: ' + layer }], max_tokens: 1100, temperature: 0.4 }))); } catch (e) { if (e.code === 503) throw e; } }
      await aiCount('t', 'suggest', 20); const arr = j ? j.oneriler : []; if (!arr.length) throw fail(502, 'Öneri üretilemedi, tekrar deneyin');
      const cl = (v, k) => String(v == null ? '' : v).replace(/[<>`]/g, '').replace(/\s+/g, ' ').trim().slice(0, k);
      return json(200, { list: arr.slice(0, 6).map(x => ({ label: cl(x && x.etiket, 50), prompt: cl(x && x.istem, 400), why: cl(x && x.neden, 200) })).filter(x => x.label && x.prompt) });
    }
    if (m === 'POST' && p === '/api/ai/edit') {   // istemle düzenleme: açık tasarımın katmanlarını okuyup işlem listesi döndürür
      await aiGate('t'); const b = await readBody(req, 400000), pr = String(b.prompt || '').trim().slice(0, 800); if (!pr) throw fail(400, 'Ne değişsin? İsteğinizi yazın');
      const W = Math.round(+b.w) || 500, H = Math.round(+b.h) || 500, els = (Array.isArray(b.els) ? b.els : []).slice(0, 90);
      const ids = new Set(els.map(e => String(e && e.id || '')));
      const layer = JSON.stringify({ tuval: { w: W, h: H, zemin: String(b.bg || '').slice(0, 200) }, secili: ids.has(String(b.sel || '')) ? String(b.sel) : null, katmanlar: els }).replace(/[<>`]/g, '').slice(0, 24000);
      const sys = 'Sen Mardin Artuklu Üniversitesi tasarım stüdyosunda çalışan uzman bir grafik tasarımcısın. Kullanıcı açık bir tasarımda değişiklik istiyor. Sana tasarımın katman listesi JSON olarak veriliyor (x,y öğenin MERKEZİ, w,h genişlik-yükseklik, birim piksel; tuval boyutu verilir). İsteği yerine getiren EN AZ sayıda, kesin düzenleme işlemi üret. Tasarım ilkelerine uy: hizayı ve kenar boşluklarını koru, öğeleri tuval dışına taşırma, kontrastı okunur tut, metinleri Türkçe yazım kurallarına uygun yaz. İstenmeyen şeyi değiştirme. "seçili" doluysa ve istek belirsizse o öğeye uygula. ZEMİN: görünen zemin çoğu zaman tuvali ya da büyük bir bölümünü kaplayan şekil katmanlarıdır (ad: Zemin, Renk paneli, Koyu örtü, Üst bant vb.); zemin/arka plan rengi istenirse YALNIZCA bu zemin katmanlarının rengini recolor ile (id vererek) değiştir; vurgu renklerine (altın vb.) ve yazı renklerine dokunma; yeni zeminde yazılar okunur kalsın, gerekirse bg de ekle. Yazıyı büyüttüğünde altındaki öğeler otomatik aşağı kayar.\n' +
        'İŞLEMLER:\n{"op":"set","id":"…","props":{…}} props: text, fontSize, fontFamily, fontWeight("400"-"800"), fontStyle("normal"|"italic"), fill("#hex"), textAlign("left"|"center"|"right"), x, y, width, height, opacity(0-1), rotation, letterSpacing(px sayı), lh(satır aralığı 0.8-2)\n' +
        '{"op":"recolor","from":"#hex","to":"#hex","id":"(isteğe bağlı, yoksa tüm tasarım)"} şekil ve yazı renklerini değiştirir\n{"op":"bg","value":"#hex ya da CSS linear-gradient(...)"} zemin\n{"op":"delete","id":"…"}\n{"op":"front","id":"…"} / {"op":"back","id":"…"} katman sırası\n' +
        '{"op":"add","props":{"text":"…","x":0,"y":0,"width":0,"fontSize":0,"fill":"#hex","fontWeight":"700","fontFamily":"Montserrat","textAlign":"center"}} yeni yazı\n{"op":"photo","id":"(fotoğraf katmanı)","prompt":"yeni fotoğrafın İngilizce, yazısız, tek cümlelik tarifi"} fotoğrafı yapay zekâyla yeniden üretir; yalnızca kullanıcı fotoğrafın değişmesini isterse kullan, gerçek bir kişinin yüzünü asla üretme\n' +
        'Kullanılabilir yazı tipleri: Montserrat, Playfair Display, Oswald, Cinzel, Cormorant Garamond, Great Vibes, Anton, Inter, Poppins, Bebas Neue, Lora, Merriweather, Raleway, Nunito. MAÜ kurumsal rengi bordo #8f1860.\n' +
        'YALNIZCA şu JSON nesnesini döndür: {"ops":[…],"note":"yaptığın değişikliklerin tek cümlelik Türkçe özeti"}. İstek bu tasarımda yapılamıyorsa ops boş olsun ve note nedenini söylesin.';
      /* yanıt bozuk ya da yarım kalsa bile içindeki geçerli işlem nesnelerini kurtarır */
      const salvage = t => { t = String(t || '').replace(/```(?:json)?/gi, ''); const k = t.indexOf('"ops"'); if (k < 0) return null; let i = t.indexOf('[', k); if (i < 0) return null; const ops = []; let d = 0, st = -1, q = false, esc = false;
        for (i++; i < t.length; i++) { const ch = t[i]; if (q) { if (esc) esc = false; else if (ch === '\\') esc = true; else if (ch === '"') q = false; continue; } if (ch === '"') { q = true; continue; }
          if (ch === '{') { if (d === 0) st = i; d++; } else if (ch === '}') { d--; if (d === 0 && st >= 0) { try { ops.push(JSON.parse(t.slice(st, i + 1))); } catch (e) { } st = -1; } } else if (ch === ']' && d === 0) break; }
        const nm = /"note"\s*:\s*"((?:[^"\\]|\\.)*)"/.exec(t); return ops.length ? { ops, note: nm ? nm[1] : '' } : null; };
      const um = 'İstek: ' + pr + '\nTasarım: ' + layer, good = o => { const jj = jsonOf(o); return jj && Array.isArray(jj.ops) ? jj : null; };
      let o1 = '', o2 = '', j = null;
      try { o1 = await chat(sys, um, 2600, 0.2); j = good(o1); } catch (e) { if (e.code === 503) throw e; }
      if (!j && AI_MODELS.text2) { try { o2 = aiText(await aiRun(AI_MODELS.text2, { messages: [{ role: 'system', content: sys }, { role: 'user', content: um }], max_tokens: 2600, temperature: 0.1 })); j = good(o2); } catch (e) { if (e.code === 503) throw e; } }
      if (!j) j = salvage(o2) || salvage(o1);
      await aiCount('t', 'edit', 30); if (!j) throw fail(502, 'Yapay zekâ yanıtı anlaşılamadı, isteği daha kısa adımlara bölüp tekrar deneyin');
      const HEXC = /^#[0-9a-f]{6}$/i, num = (v, a, z) => Number.isFinite(+v) ? Math.max(a, Math.min(z, +v)) : undefined, str = (v, k) => String(v == null ? '' : v).replace(/[<>`]/g, '').slice(0, k);
      const props = (o, add) => { o = o && typeof o === 'object' ? o : {}; const r = {};
        if (o.text != null) r.text = str(o.text, 600); if (o.fontSize != null) r.fontSize = num(o.fontSize, 4, 600); if (o.fontFamily && FONT_OK.test(String(o.fontFamily))) r.fontFamily = String(o.fontFamily);
        if (/^(100|200|300|400|500|600|700|800|900)$/.test(String(o.fontWeight))) r.fontWeight = String(o.fontWeight); if (o.fontStyle === 'italic' || o.fontStyle === 'normal') r.fontStyle = o.fontStyle;
        if (HEXC.test(String(o.fill))) r.fill = String(o.fill); if (['left', 'center', 'right'].includes(o.textAlign)) r.textAlign = o.textAlign;
        for (const [k, a, z] of [['x', -W, W * 2], ['y', -H, H * 2], ['width', 4, W * 2], ['height', 4, H * 2], ['opacity', 0, 1], ['rotation', -360, 360], ['letterSpacing', -10, 40], ['lh', 0.7, 2.5]]) if (o[k] != null && num(o[k], a, z) !== undefined) r[k] = num(o[k], a, z);
        Object.keys(r).forEach(k => r[k] === undefined && delete r[k]); return r; };
      const wantDel = /\b(sil|silin|kaldır|çıkar|at\b|yok et|gizle|temizle)/i.test(pr), wantAdd = /\b(ekle|yaz|koy|ilave|ekleyin|yerleştir|oluştur)/i.test(pr);
      const ops0 = (Array.isArray(j.ops) ? j.ops : []).slice(0, 60).map(o => { o = o || {}; const id = String(o.id || '');
        if (o.op === 'set' && ids.has(id)) { const pp = props(o.props); return Object.keys(pp).length ? { op: 'set', id, props: pp } : null; }
        if (o.op === 'recolor' && HEXC.test(String(o.from)) && HEXC.test(String(o.to))) return { op: 'recolor', from: String(o.from), to: String(o.to), id: ids.has(id) ? id : '' };
        if (o.op === 'bg') { const v = String(o.value || ''); if (HEXC.test(v) || /^linear-gradient\([#0-9a-zA-Z%,.\s()-]{4,300}\)$/.test(v)) return { op: 'bg', value: v }; return null; }
        if ((o.op === 'delete' || o.op === 'front' || o.op === 'back') && ids.has(id)) return { op: o.op, id };
        if (o.op === 'add') { const pp = props(o.props, true); return pp.text ? { op: 'add', props: pp } : null; }
        if (o.op === 'photo' && ids.has(id) && o.prompt) return { op: 'photo', id, prompt: str(o.prompt, 300) };
        return null; }).filter(Boolean);
      // tekrarları at, aynı katmana yönelik "set"leri birleştir, istenmeyen silme/ekleme yapma
      const seen = new Set(), setAt = {}, texts = new Set(els.map(e => String(e && e.text || '').trim()).filter(Boolean)), ops = []; let nAdd = 0, nPh = 0;
      for (const o of ops0) { const k = JSON.stringify(o); if (seen.has(k)) continue; seen.add(k);
        if (o.op === 'set') { if (setAt[o.id]) { Object.assign(setAt[o.id].props, o.props); continue; } setAt[o.id] = o; ops.push(o); continue; }
        if (o.op === 'delete' && !wantDel) continue;
        if (o.op === 'add') { if (!wantAdd || nAdd >= 3 || texts.has(o.props.text.trim())) continue; texts.add(o.props.text.trim()); nAdd++; }
        if (o.op === 'photo' && ++nPh > 2) continue;
        ops.push(o); }
      return json(200, { ops, note: str(j.note, 300) });
    }
    if (m === 'POST' && p === '/api/ai/design') {   // sanat yönetmeni: istekten 4 farklı tasarım konsepti
      await aiGate('t'); const b = await readBody(req, 60000), text = String(b.text || '').trim().slice(0, 2000); if (!text) throw fail(400, 'İstek metni boş');
      const fmt = DZ_FMT.includes(b.fmt) ? b.fmt : 'ig', n = b.revise ? 1 : Math.max(2, Math.min(10, Math.round(+b.n) || 4));
      const photos = (Array.isArray(b.photos) ? b.photos : []).slice(0, 90).map(x => [String(x && x.k || '').replace(/[^a-z0-9_]/g, '').slice(0, 24), String(x && x.d || '').replace(/[<>"`\n]/g, ' ').slice(0, 90)]).filter(x => x[0]);
      let lays = DZ_LAY.filter(l => !l[2] || l[2].includes(fmt));
      const grp = DZ_GRP[b.group]; if (grp) { const sub = lays.filter(l => grp.includes(l[0])); if (sub.length >= 3) lays = sub; }
      const rv = b.revise && typeof b.revise === 'object' ? { c: JSON.stringify(b.revise.concept || {}).replace(/[<>`]/g, '').slice(0, 2500), k: String(b.revise.critique || '').replace(/[<>`]/g, '').slice(0, 1500) } : null;
      const sys = 'Sen Mardin Artuklu Üniversitesi Kurumsal İletişim Koordinatörlüğü için çalışan, ödüllü bir sanat yönetmeni ve metin yazarısın. Kullanıcının isteğinden ' + n + (n > 1 ? ' FARKLI' : '') + ' tasarım konsepti üret. Her konsept farklı bir yerleşim, farklı bir renk paleti ve farklı bir yaratıcı yaklaşım kullansın (ör. biri fotoğraf ağırlıklı, biri tipografik, biri grafik/simge odaklı). Türkçe metinleri sen yaz: kısa, çarpıcı, kurumsal, yazım kurallarına uygun. İstekte olmayan tarih, saat, yer, kişi adı veya rakam UYDURMA; bilinmeyen alanı boş bırak (başlık, etiket ve alt başlık gibi yaratıcı metinleri ise sen üret).\n' +
        'YERLEŞİMLER (anahtar: ne zaman / kullandığı alanlar):\n' + lays.map(l => '- ' + l[0] + ': ' + l[1]).join('\n') +
        '\nPALETLER: bordo (MAÜ kurumsal bordo, varsayılan), lacivert, gece (siyah-altın), tas (krem Mardin taşı), beyaz (sade beyaz), zumrut (yeşil).' +
        '\nSİMGELER (icon yerleşimi için): ' + DZ_ICON.join(', ') + '.' +
        '\nFOTOĞRAF: fotoğraf kullanan yerleşimlerde "photo" alanına ya kütüphaneden bir anahtar yaz ("stock:anahtar") ya da yeni görsel için İngilizce, yazısız, 1 cümlelik sinematik bir tarif yaz ("new:..."). Kütüphane: ' + photos.map(x => x[0] + ' (' + x[1] + ')').join('; ') +
        '\nYALNIZCA şu biçimde geçerli JSON döndür, başka hiçbir şey yazma: {"concepts":[{"layout":"","palette":"","name":"2-4 kelimelik konsept adı","why":"tasarım kararının tek cümlelik gerekçesi","tag":"","title":"","sub":"","date":"","time":"","place":"","speaker":"","role":"","num":"","unitw":"","day":"","month":"","icon":"","big":false,"items":[],"photo":"","ts":1,"tw":""}]}. items: info/checklist için kısa metin dizisi; agenda için [["09:30","Oturum","ayrıntı"]]; stat için [["11","Fakülte"]]. Biçim: ' + fmt + '. Bugünün tarihi: ' + new Date().toLocaleDateString('tr-TR', { timeZone: 'Europe/Istanbul', day: 'numeric', month: 'long', year: 'numeric' }) + ' (geri sayımda num = etkinliğe/son başvuruya kalan gün sayısı, yalnızca rakam).' +
        '\nGERÇEK KİŞİLER: hiçbir zaman gerçek bir kişinin (konuşmacı, yönetici vb.) yüzünü veya portresini görsel olarak üretme; speaker ve badge yerleşimlerinde photo alanını boş bırak, kullanıcı gerçek fotoğrafı kendisi koyacak. İnsanlı sahnelerde yüzü tanınmayan kalabalık, silüet ya da arkadan çekim tarif et.' +
        (rv ? '\nGÖREV: Aşağıdaki mevcut konsepti, görme modelinin eleştirisine göre İYİLEŞTİR ve yalnızca 1 konsept döndür. Eleştirideki somut önerileri uygula: başlığı büyütmek için ts (0.8–1.5 arası çarpan), kalınlaştırmak için tw ("800") kullan; gerekirse yerleşimi ya da paleti değiştir, metni kısalt, hiyerarşiyi güçlendir; isteğin bilgilerine sadık kal. Mevcut konsept: ' + rv.c + ' Eleştiri: ' + rv.k : '');
      const out = await chat(sys, text, Math.min(6000, 700 + n * 520), 0.8);
      await aiCount('t', 'design', 40 + n * 6); const j = jsonOf(out);
      const arr = j && Array.isArray(j.concepts) ? j.concepts : []; if (!arr.length) throw fail(502, 'Yapay zekâ tasarım önerisi üretemedi, tekrar deneyin');
      const cl = (v, k) => String(v == null ? '' : v).replace(/[<>`]/g, '').replace(/\s+/g, ' ').trim().slice(0, k), LK = lays.map(l => l[0]), PK = ['bordo', 'lacivert', 'gece', 'tas', 'beyaz', 'zumrut'];
      const concepts = arr.slice(0, n).map(c => {
        c = c || {}; const lay = LK.includes(c.layout) ? c.layout : LK[0];
        const items = (Array.isArray(c.items) ? c.items : []).slice(0, 7).map(x => Array.isArray(x) ? x.slice(0, 3).map(y => cl(y, 90)) : cl(x, 120)).filter(x => Array.isArray(x) ? x[0] || x[1] : x);
        let photo = cl(c.photo, 400); if (lay === 'speaker' || lay === 'badge') photo = ''; if (/^stock:/.test(photo)) { const k = photo.slice(6).replace(/[^a-z0-9_]/g, ''); photo = photos.some(x => x[0] === k) ? 'stock:' + k : ''; } else if (/^new:/.test(photo)) photo = 'new:' + photo.slice(4).replace(/["]/g, '').trim().slice(0, 300); else photo = photo ? 'new:' + photo.slice(0, 300) : '';
        return { layout: lay, palette: PK.includes(c.palette) ? c.palette : 'bordo', name: cl(c.name, 60), why: cl(c.why, 240), tag: cl(c.tag, 80), title: cl(c.title, 140), sub: cl(c.sub, 260), date: cl(c.date, 60), time: cl(c.time, 30), place: cl(c.place, 120), speaker: cl(c.speaker, 90), role: cl(c.role, 90), num: cl(c.num, 12), unitw: cl(c.unitw, 12), day: cl(c.day, 4), month: cl(c.month, 14), icon: DZ_ICON.includes(c.icon) ? c.icon : '', big: !!c.big, items, photo, ts: Math.max(0.8, Math.min(1.5, +c.ts || 1)), tw: ['600', '700', '800'].includes(String(c.tw)) ? String(c.tw) : '' };
      }).filter(c => c.title || c.num);
      if (!concepts.length) throw fail(502, 'Yapay zekâ tasarım önerisi üretemedi, tekrar deneyin');
      return json(200, { concepts, fmt });
    }
    if (m === 'POST' && p === '/api/ai/text') {
      const b = await readBody(req, 40000), op = String(b.op || ''), text = String(b.text || '').trim().slice(0, 4000), tone = TONES[b.tone] || '';
      const OPS = { duzelt: 'Metindeki yazım, noktalama ve dil bilgisi hatalarını Türk Dil Kurumu kurallarına göre düzelt; anlamı ve üslubu değiştirme.', kisalt: 'Metni anlamını koruyarak yaklaşık yarı uzunluğa kısalt.', resmi: 'Metni bir üniversitenin resmî kurumsal diline uygun, saygılı ve akıcı biçimde yeniden yaz.', carpici: 'Metni sosyal medya için daha çarpıcı, enerjik ve akılda kalıcı yeniden yaz; abartma, emoji kullanma.', baslik: 'Bu metin için 3 farklı kısa ve çarpıcı Türkçe afiş başlığı öner (en çok 7 kelime). Her birini ayrı satıra yaz, açıklama ekleme.', slogan: 'Bu metin için 3 farklı kısa Türkçe slogan öner. Her birini ayrı satıra yaz, açıklama ekleme.', ingilizce: 'Metni doğal ve akıcı İngilizceye çevir.', aciklama: 'Bu afiş/duyuru için Instagram ve LinkedIn paylaşımına uygun, 2-3 cümlelik Türkçe açıklama metni ve sonunda 3-5 uygun hashtag yaz.',
        davet: 'Bu bilgilerden resmî bir davetiye metni yaz: hitap, davet cümlesi, tarih-saat-yer satırı ve kapanış. En çok 70 kelime.', basin: 'Bu bilgilerden kısa bir basın bülteni / haber metni yaz: başlık satırı, 2 paragraf, üçüncü tekil anlatım, kurumsal dil. En çok 140 kelime.', tebrik: 'Bu özel gün/olay için Mardin Artuklu Üniversitesi adına 2-3 cümlelik saygın bir tebrik veya anma mesajı yaz.', altmetin: 'Bu afiş/görsel için ekran okuyucular için 1-2 cümlelik Türkçe alternatif metin (alt metin) yaz.', hashtag: 'Bu metin için 8 adet uygun Türkçe ve İngilizce hashtag öner; tek satırda boşlukla ayır.' };
      if (!OPS[op]) throw fail(400, 'Geçersiz işlem'); if (!text) throw fail(400, 'Metin boş'); await aiGate('t');
      const multi = op === 'baslik' || op === 'slogan';
      const out = await chat('Sen Mardin Artuklu Üniversitesi kurumsal iletişim biriminin deneyimli Türkçe metin editörüsün. ' + (multi ? 'Bu metin için 3 farklı öneri üret. ' : '') + OPS[op] + (tone ? ' Üslup: ' + tone + '.' : '') + ' Yalnızca sonucu yaz; giriş cümlesi, tırnak veya açıklama ekleme. Uydurma tarih, isim veya rakam ekleme.', text, 900, multi ? 0.8 : 0.4);
      await aiCount('t', 'text');
      const list = multi ? out.split('\n').map(x => x.replace(/^\s*(?:\d+[.)]|[-*•])\s*/, '').replace(/^["“”'«»]+|["“”'«»]+$/g, '').replace(/\*\*/g, '').trim()).filter(Boolean).slice(0, 3) : [out.replace(/^["“”«»]+|["“”«»]+$/g, '').replace(/\*\*/g, '').trim()];
      return json(200, { list });
    }
    if (m === 'POST' && p === '/api/ai/image') {
      const b = await readBody(req, 6 * 1048576), pr = String(b.prompt || '').trim().slice(0, 800); if (!pr) throw fail(400, 'Görsel tarifi boş');
      const key = IMG[b.model] && (AIC.models.includes(b.model) || isAdm) ? b.model : AIC.imageModel, M = IMG[key], kind = M.text ? 'it' : 'i';
      await aiGate('i'); if (kind === 'it') await aiGate('it');
      const [W, Hh] = ASPECT[b.aspect] || ASPECT['1:1'], sty = STYLES[b.style] || STYLES.foto;
      const refs = (Array.isArray(b.refs) ? b.refs : []).slice(0, M.refs || 0).map(x => /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(x || ''))).filter(Boolean);
      const wantText = M.text && String(b.text || '').trim() ? String(b.text).replace(/["<>]/g, '').trim().slice(0, 60) : '';
      let pal = ''; if (AIC.brand && b.brand !== false) { try { const o = await org(); pal = o.palette.slice(0, 3).map(x => x.n ? x.n + ' ' + x.c : x.c).join(', '); } catch (e) { } }
      // istem: Türkçe → İngilizce; "akıllı istem" açıksa sanat yönetmeni gibi zenginleştirilir
      let en = pr, smart = AIC.smart && b.smart !== false;
      if (smart) {
        try {
          en = (await chat('You are a senior art director for a university communications office. Rewrite the user request (any language) into ONE vivid English prompt for a text-to-image model (FLUX). Describe subject, composition, camera/lens or medium, lighting, color palette, mood and quality cues in under 70 words. ' + (refs.length ? 'The user supplied reference image(s) indexed from 0; refer to them as "image 0", "image 1" and keep their subject/identity unless asked otherwise. ' : '') + (b.layout === 'bg' ? 'It will be a poster BACKGROUND: keep large calm negative space for headline text, no central clutter. ' : '') + (wantText ? 'The image must contain the exact text "' + wantText + '" rendered as clean, correctly spelled typography. ' : 'Absolutely no text, letters, logos or watermarks. ') + 'Output only the prompt.', pr, 220, 0.6)).replace(/^["'\s]+|["'\s]+$/g, '').slice(0, 1200) || pr;
          await bump('aist:' + day + ':s', 1, 35 * 864e5);
        } catch (e) { if (e.code === 503) throw e; smart = false; }
      }
      if (!smart) { try { if (/[çğıöşüÇĞİÖŞÜ]|\b(ve|bir|ile|için)\b/i.test(pr)) en = (await m2m(pr, 'tr', 'en')) || pr; } catch (e) { if (e.code === 503) throw e; } }
      const full = [en, sty[1], pal ? 'color palette: ' + pal : '', b.layout === 'bg' ? 'generous empty space for headline' : '', wantText ? 'the text "' + wantText + '" in clean bold typography' : 'no text, no letters, no watermark'].filter(Boolean).join(', ').slice(0, 2000);
      const run1 = async (MM, withRefs) => {
        if (MM.mp) {
          const f = new FormData(); f.append('prompt', full); f.append('width', String(W)); f.append('height', String(Hh)); if (MM.steps) f.append('steps', String(MM.steps));
          if (withRefs) refs.forEach((x, i) => { const bin = Uint8Array.from(atob(x[2]), c => c.charCodeAt(0)); f.append('input_image_' + i, new Blob([bin], { type: 'image/' + x[1] }), 'ref' + i + '.' + (x[1] === 'jpeg' ? 'jpg' : x[1])); });
          const rq = new Response(f); return aiRun(MM.model, { multipart: { body: rq.body, contentType: rq.headers.get('content-type') } });
        }
        if (MM.text) return aiRun(MM.model, { prompt: full, width: W, height: Hh, num_steps: MM.steps, guidance: 4.5 });
        return aiRun(MM.model, { prompt: full, steps: MM.steps });
      };
      let r, used = key;
      try { r = await run1(M, true); }
      catch (e) { if (e.code === 503 || key === 'ekonomik') throw e; console.error('görsel modeli hata verdi, ekonomik modele geçiliyor', e.message); r = await run1(IMG.ekonomik, false); used = 'ekonomik'; }
      let img = r && (typeof r.image === 'string' ? r.image : typeof r === 'string' ? r : '');
      if (!img && r) { try { const buf = r instanceof ReadableStream ? await new Response(r).arrayBuffer() : r.image instanceof ReadableStream ? await new Response(r.image).arrayBuffer() : r instanceof ArrayBuffer || ArrayBuffer.isView(r) ? r : null; if (buf) { const u8 = new Uint8Array(buf.buffer || buf); let bs = ''; for (let i = 0; i < u8.length; i += 0x8000) bs += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); img = btoa(bs); } } catch (e) { } }
      if (!img) throw fail(502, 'Görsel üretilemedi');
      const tiles = Math.ceil(W / 512) * Math.ceil(Hh / 512);
      await aiCount('i', used, IMG[used].n * tiles / 4); if (IMG[used].text) await bump(aiKey('it', u.id), 1, 3 * 864e5);
      const mime = img.startsWith('/9j/') ? 'image/jpeg' : img.startsWith('UklG') ? 'image/webp' : 'image/png';
      return json(200, { src: 'data:' + mime + ';base64,' + img, prompt: full, model: used, label: IMG[used].label, w: W, h: Hh, fallback: used !== key });
    }
    /* Tasarım değerlendirme: tuvalin görüntüsünü görme yetenekli modele gösterir; profesyonel grafik tasarım geri bildirimi */
    if (m === 'POST' && p === '/api/ai/critique-batch') {   // görme modeli: numaralı tasarım panosunu tek bakışta karşılaştırır
      if (!AIC.critique && !isAdm) throw fail(403, 'Tasarım değerlendirme yönetici tarafından kapatıldı');
      await aiGate('t'); const b = await readBody(req, 6 * 1048576); if (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(String(b.image || ''))) throw fail(400, 'Tasarım panosu gelmedi');
      const n = Math.max(2, Math.min(12, Math.round(+b.n) || 2)), purpose = String(b.purpose || '').replace(/[<>]/g, '').slice(0, 300);
      const sys = 'Sen ödüllü bir kıdemli grafik tasarımcı ve sanat yönetmenisin; Mardin Artuklu Üniversitesi kurumsal iletişimine danışmanlık yapıyorsun. Görselde 1\'den ' + n + '\'e kadar numaralandırılmış ' + n + ' afiş tasarımı yan yana duruyor. Her birini görsel hiyerarşi, tipografi, okunabilirlik, renk ve kontrast, boşluk kullanımı ve amaca uygunluk açısından birbirleriyle karşılaştırarak puanla; puanları gerçekten ayırt edici ver (hepsine aynı puanı verme). "FOTOĞRAF EKLEYİN" yazan gri siluetler bilerek bırakılmış yer tutuculardır, puanı düşürmesin. YALNIZCA şu JSON nesnesini döndür: {"tasarimlar":[{"no":1,"puan":0-100,"ozet":"tek cümle","oneri":"en önemli tek somut öneri"}]}';
      const usr = [{ type: 'text', text: (purpose ? 'Amaç: ' + purpose + '. ' : '') + n + ' tasarımı karşılaştır ve puanla.' }, { type: 'image_url', image_url: { url: String(b.image) } }];
      const inp = { messages: [{ role: 'system', content: sys }, { role: 'user', content: usr }], max_tokens: 200 + n * 110, temperature: 0.3 };
      let out = ''; try { out = aiText(await aiRun(AI_MODELS.vision, { ...inp, chat_template_kwargs: { enable_thinking: false } })); } catch (e) { if (e.code === 503) throw e; }
      if (!jsonOf(out)) { try { out = aiText(await aiRun(AI_MODELS.vision2, inp)); } catch (e) { if (e.code === 503) throw e; } }
      const j = jsonOf(out), arr = j && Array.isArray(j.tasarimlar) ? j.tasarimlar : []; if (!arr.length) throw fail(502, 'Değerlendirme alınamadı, tekrar deneyin');
      await aiCount('t', 'critique', 60 + n * 8);
      const cl = (v, k) => String(v == null ? '' : v).replace(/[<>`]/g, '').replace(/\s+/g, ' ').trim().slice(0, k);
      return json(200, { list: arr.map(x => ({ no: Math.round(+(x && x.no)) || 0, puan: Math.max(0, Math.min(100, Math.round(+(x && x.puan)) || 0)), ozet: cl(x && x.ozet, 240), oneri: cl(x && x.oneri, 240) })).filter(x => x.no >= 1 && x.no <= n) });
    }
    if (m === 'POST' && p === '/api/ai/critique') {
      if (!AIC.critique && !isAdm) throw fail(403, 'Tasarım değerlendirme yönetici tarafından kapatıldı');
      await aiGate('t'); const b = await readBody(req, 4 * 1048576), mt = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.exec(String(b.image || '')); if (!mt) throw fail(400, 'Tasarım görüntüsü gelmedi');
      const purpose = String(b.purpose || '').replace(/[<>]/g, '').slice(0, 200), texts = String(b.texts || '').replace(/[<>]/g, '').slice(0, 1500);
      const sys = 'Sen ödüllü bir kıdemli grafik tasarımcı ve sanat yönetmenisin; Mardin Artuklu Üniversitesi kurumsal iletişim birimine danışmanlık yapıyorsun. Görseldeki tasarımı profesyonel ölçütlerle (görsel hiyerarşi, tipografi, okunabilirlik, renk ve kontrast, hizalama ve ızgara, boşluk kullanımı, kurumsal tutarlılık, hedef mecraya uygunluk) değerlendir. Somut ve uygulanabilir ol; genel laf etme. YALNIZCA şu JSON nesnesini döndür: {"puan":0-100,"ozet":"tek cümle","guclu":["…"],"sorunlar":[{"alan":"hiyerarşi|tipografi|renk|hizalama|boşluk|içerik|marka","sorun":"…","oneri":"…","oncelik":"yüksek|orta|düşük"}],"renk":"renk önerisi tek cümle","baslik":"daha iyi bir başlık önerisi ya da boş"}. En çok 3 güçlü yön, en çok 5 sorun. Türkçe yaz.';
      const usr = [{ type: 'text', text: 'Tasarım: ' + (b.w || '?') + '×' + (b.h || '?') + ' piksel' + (purpose ? ', amaç: ' + purpose : '') + (texts ? '. Tasarımdaki metinler: ' + texts : '') + '. Değerlendir.' }, { type: 'image_url', image_url: { url: String(b.image) } }];
      const inp = { messages: [{ role: 'system', content: sys }, { role: 'user', content: usr }], max_tokens: 900, temperature: 0.3 };
      let out = '';
      try { out = aiText(await aiRun(AI_MODELS.vision, { ...inp, chat_template_kwargs: { enable_thinking: false } })); } catch (e) { if (e.code === 503) throw e; }
      if (!jsonOf(out)) { try { out = aiText(await aiRun(AI_MODELS.vision2, inp)); } catch (e) { if (e.code === 503) throw e; } }
      const j = jsonOf(out); if (!j) throw fail(502, 'Değerlendirme alınamadı, tekrar deneyin');
      await aiCount('t', 'critique', 60);
      const cl = (v, n) => String(v == null ? '' : v).replace(/[<>`]/g, '').replace(/\s+/g, ' ').trim().slice(0, n), arr = (a, n) => (Array.isArray(a) ? a : []).slice(0, n);
      return json(200, { puan: Math.max(0, Math.min(100, Math.round(+j.puan) || 0)), ozet: cl(j.ozet, 300), guclu: arr(j.guclu, 3).map(x => cl(x, 200)).filter(Boolean), sorunlar: arr(j.sorunlar, 5).map(x => ({ alan: cl(x && x.alan, 30), sorun: cl(x && x.sorun, 260), oneri: cl(x && x.oneri, 260), oncelik: ['yüksek', 'orta', 'düşük'].includes(x && x.oncelik) ? x.oncelik : 'orta' })).filter(x => x.sorun), renk: cl(j.renk, 260), baslik: cl(j.baslik, 120) });
    }
    const TR_AI = !TR_URL && AIOK && AIC.on && AIC.translate;
    if (m === 'GET' && p === '/api/translate') return json(200, { enabled: !!TR_URL || TR_AI, engine: TR_URL ? 'libretranslate' : TR_AI ? 'workers-ai' : null });
    if (m === 'POST' && p === '/api/translate') {
      if (!TR_URL && !TR_AI) throw fail(404, 'Sunucuda çeviri hizmeti tanımlı değil');
      if (u.role !== 'admin' && !ST.features.translate) throw fail(403, 'Çok dilli çeviri yönetici tarafından kapatıldı');
      const b = await readBody(req, 2e5), L = /^[a-z]{2,3}$/;
      const qs = Array.isArray(b.q) ? b.q.map(x => String(x || '').slice(0, 2000)).slice(0, 80) : [];
      if (!qs.length || !L.test(b.source || '') || !L.test(b.target || '')) throw fail(400, 'Geçersiz çeviri isteği');
      const key = 'tr:' + u.id + ':' + new Date().toISOString().slice(0, 10), c = await one('SELECT n FROM counters WHERE k=?', key), used = (c ? c.n : 0) + qs.join('').length;
      if (used > 200000) throw fail(429, 'Günlük çeviri sınırına ulaşıldı');
      await run('INSERT OR REPLACE INTO counters(k,n,exp) VALUES(?,?,?)', key, used, now() + 2 * 864e5);
      let out;
      if (!TR_URL) {
        out = []; for (const q of qs) out.push(q.trim() ? await m2m(q, b.source, b.target) : '');
        return json(200, { t: out });
      }
      try {
        const r = await fetch(TR_URL + '/translate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ q: qs, source: b.source, target: b.target, format: 'text', ...(TR_KEY ? { api_key: TR_KEY } : {}) }), signal: AbortSignal.timeout(20000) });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.error || ('HTTP ' + r.status));
        out = Array.isArray(d.translatedText) ? d.translatedText : [d.translatedText];
      } catch (e) { throw fail(502, 'Çeviri hizmetine ulaşılamadı: ' + String(e.message || e).slice(0, 120)); }
      return json(200, { t: qs.map((_, i) => String(out[i] == null ? '' : out[i])) });
    }
    if (m === 'POST' && p === '/api/stop-impersonate') {
      if (!u.imp) throw fail(400, 'Görüntüleme modunda değilsiniz'); const a = await one('SELECT id,email,disabled,role FROM users WHERE id=?', u.imp.by); await run('DELETE FROM sessions WHERE token=?', await sha(getCookie(req, 'sid')));
      if (!a || a.disabled || a.role !== 'admin') return json(200, { ok: true }, { 'Set-Cookie': 'sid=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0' });
      await audit(a.email, 'üye görüntülemeyi bitirdi', u.email); return json(200, { ok: true }, { 'Set-Cookie': await sessionCookie(a.id) });
    }
    const A = u.role === 'admin', adm = () => { if (!A) throw fail(403, 'Yalnızca yönetici'); };
    if (p === '/api/admin/ai' && (m === 'GET' || m === 'PUT')) {
      adm();
      if (m === 'GET') {
        const rows = await all("SELECT k,n FROM counters WHERE k LIKE ?", 'ai:%:' + day), per = {}; let tt = 0, ti = 0;
        rows.forEach(r => { const x = r.k.split(':'); if (x.length < 4) return; const o = per[x[2]] || (per[x[2]] = { t: 0, i: 0, it: 0 }); o[x[1]] = (o[x[1]] || 0) + r.n; if (x[1] === 'i') ti += r.n; else if (x[1] === 't') tt += r.n; });
        const ids = Object.keys(per), names = {}; for (let k = 0; k < ids.length; k += 90) (await all('SELECT id,name,email FROM users WHERE id IN (' + ids.slice(k, k + 90).map(() => '?').join(',') + ')', ...ids.slice(k, k + 90))).forEach(x => { names[x.id] = x; });
        const top = ids.map(id => ({ id, name: (names[id] || {}).name || '?', email: (names[id] || {}).email || '', ...per[id], limit: AIC.users[id] || null })).sort((a2, b3) => (b3.t + b3.i * 5) - (a2.t + a2.i * 5)).slice(0, 50);
        const hist = await all("SELECT k,n FROM counters WHERE k LIKE 'aist:%' OR k LIKE 'aism:%' OR k LIKE 'aine:%'"), days = {}, models = {};
        hist.forEach(r => { const x = r.k.split(':'); const d = days[x[1]] || (days[x[1]] = { t: 0, i: 0, it: 0, n: 0 }); if (x[0] === 'aist') d[x[2]] = (d[x[2]] || 0) + r.n; else if (x[0] === 'aine') d.n += r.n; else models[x[2]] = (models[x[2]] || 0) + r.n; });
        const ov = Object.entries(AIC.users).filter(([, v]) => v.ban || v.t !== null || v.i !== null).map(([id, v]) => ({ id, ...v }));
        const ovn = ov.map(x => x.id).filter(id => !names[id]); for (let k = 0; k < ovn.length; k += 90) (await all('SELECT id,name,email FROM users WHERE id IN (' + ovn.slice(k, k + 90).map(() => '?').join(',') + ')', ...ovn.slice(k, k + 90))).forEach(x => { names[x.id] = x; });
        return json(200, { ...AIC, allowed: AIC.models, users: ids.length, connected: AIOK, today: { text: tt, image: ti, neurons: (days[day] || {}).n || 0 }, active: ids.length, top, days, modelUse: models, overrides: ov.map(x => ({ ...x, name: (names[x.id] || {}).name || '?', email: (names[x.id] || {}).email || '' })),
          models: AI_MODELS, catalog: Object.entries(IMG).map(([k, v]) => ({ k, label: v.label, model: v.model, n: v.n, refs: v.refs || 0, text: !!v.text })), styles: Object.keys(STYLES).length, freeNeurons: 10000 });
      }
      const b = await readBody(req, 200000), nx = { ...AIC };
      ['on', 'image', 'translate', 'critique', 'smart', 'brand'].forEach(k => { if (b[k] !== undefined) nx[k] = !!b[k]; });
      ['textDay', 'imageDay', 'typoDay'].forEach(k => { if (b[k] !== undefined) { const v = Math.round(+b[k]); if (Number.isFinite(v) && v >= 0) nx[k] = Math.min(v, k === 'textDay' ? 1000 : 200); } });
      if (b.imageModel !== undefined && IMG[b.imageModel]) nx.imageModel = b.imageModel;
      if (Array.isArray(b.models)) { const ms = b.models.filter(k => IMG[k]); if (ms.length) nx.models = ms; }
      if (!nx.models.includes(nx.imageModel)) nx.models = [nx.imageModel, ...nx.models];
      if (b.user && /^[a-f0-9]{24}$/.test(b.user.id || '')) { const x = b.user; if (x.clear) delete nx.users[x.id]; else nx.users[x.id] = { ban: !!x.ban, t: x.t === '' || x.t === null || x.t === undefined ? null : Math.max(0, Math.round(+x.t) || 0), i: x.i === '' || x.i === null || x.i === undefined ? null : Math.max(0, Math.round(+x.i) || 0) }; }
      await run("INSERT OR REPLACE INTO config(k,v) VALUES('ai',?)", JSON.stringify(nx));
      await audit(u.email, 'yapay zekâ ayarlarını değiştirdi', b.user ? 'üye sınırı: ' + b.user.id : '', (nx.on ? 'açık' : 'kapalı') + ', görsel ' + (nx.image ? 'açık' : 'kapalı') + ', model ' + nx.imageModel + ', metin ' + nx.textDay + '/gün, görsel ' + nx.imageDay + '/gün');
      return json(200, { ok: true, ai: { ...nx, users: undefined } });
    }
    // --- Kurumsal şablonlar: yönetici yayınlar, tüm üyeler görür ve kopyasını açar ---
    if (m === 'GET' && p === '/api/ktpl') {
      // Liste büyük (190 şablon × küçük resim ≈ 3 MB): önce ucuz bir damga; değişmediyse tarayıcı önbelleği kullanılır (304)
      const st = await one('SELECT COUNT(*) AS n, MAX(ts) AS t, TOTAL(sort) AS s, TOTAL(length(name) + length(cat) + length(thumb) + w + h) AS z FROM ktpl'), stamp = [st.n, st.t || 0, st.s, st.z].join('-');
      if (url.searchParams.get('stamp')) return json(200, { stamp });
      const et = 'W/"kt-' + stamp + '"';
      if ((req.headers.get('if-none-match') || '').split(/\s*,\s*/).includes(et)) return new Response(null, { status: 304, headers: { ETag: et, 'Cache-Control': 'private, no-cache' } });
      // küçük resimler listeye gömülmez: ayrı, sürümlü ve kalıcı önbelleğe alınan adresten tembel yüklenir (liste ~3 MB → birkaç KB)
      const L = await all('SELECT id,name,cat,w,h,ts,sort, length(thumb) > 0 AS th FROM ktpl ORDER BY sort DESC, ts DESC');
      return json(200, L.map(x => ({ id: x.id, name: x.name, cat: x.cat, w: x.w, h: x.h, ts: x.ts, sort: x.sort, thumb: x.th ? '/api/ktpl/' + x.id + '/thumb?v=' + x.ts : '' })), { ETag: et, 'Cache-Control': 'private, no-cache', 'X-Ktpl-Stamp': stamp });
    }
    if (m === 'GET' && (r = p.match(/^\/api\/ktpl\/(k[a-f0-9]{16})\/thumb$/))) {
      const x = await one('SELECT thumb, ts FROM ktpl WHERE id=?', r[1]), mt = x && /^data:(image\/(?:png|jpeg|webp));base64,(.+)$/.exec(x.thumb || ''); if (!mt) throw fail(404, 'Bulunamadı');
      const etT = 'W/"kth-' + x.ts + '"'; if ((req.headers.get('if-none-match') || '') === etT) return new Response(null, { status: 304, headers: { ETag: etT } });
      return new Response(Uint8Array.from(atob(mt[2]), c => c.charCodeAt(0)), { headers: { ...SEC, 'Content-Type': mt[1], ETag: etT, 'Cache-Control': url.searchParams.get('v') ? 'public, max-age=31536000, immutable' : 'public, max-age=300' } });
    }
    if ((r = p.match(/^\/api\/ktpl\/(k[a-f0-9]{16})$/))) {
      if (m === 'GET') { const x = await one('SELECT 1 AS x FROM ktpl WHERE id=?', r[1]); const o = x && await R2.get('ktpl/' + r[1] + '.json'); if (!o) throw fail(404, 'Bulunamadı'); return raw(cleanJson(await o.text())); }
      adm();
      if (m === 'PUT') {
        const b = cleanTree(await readBody(req, 40 * 1048576)); if (!b.d || typeof b.d !== 'object') throw fail(400, 'Tasarım verisi eksik');
        const s = JSON.stringify({ d: b.d }), name = String(b.name || 'Kurumsal şablon').replace(/[<>]/g, '').trim().slice(0, 120) || 'Kurumsal şablon', cat = String(b.cat || 'Genel').replace(/[<>]/g, '').trim().slice(0, 60) || 'Genel';
        const thumb = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(String(b.thumb || '')) && String(b.thumb).length <= 200000 ? String(b.thumb) : '';
        const ex = await one('SELECT sort FROM ktpl WHERE id=?', r[1]);
        await R2.put('ktpl/' + r[1] + '.json', s, { httpMetadata: { contentType: 'application/json' } });
        await run('INSERT OR REPLACE INTO ktpl(id,name,cat,thumb,w,h,ts,size,sort) VALUES(?,?,?,?,?,?,?,?,?)', r[1], name, cat, thumb, Math.round(+b.w || 0), Math.round(+b.h || 0), now(), enc.encode(s).length, b.sort === undefined ? (ex ? ex.sort : 0) : Math.round(+b.sort || 0));
        await audit(u.email, ex ? 'kurumsal şablonu güncelledi' : 'kurumsal şablon yayınladı', r[1], name); return json(200, { ok: true, id: r[1] });
      }
      if (m === 'PATCH') { const b = await readBody(req, 20000), x = await one('SELECT name FROM ktpl WHERE id=?', r[1]); if (!x) throw fail(404, 'Bulunamadı'); await run('UPDATE ktpl SET name=COALESCE(?,name), cat=COALESCE(?,cat), sort=COALESCE(?,sort) WHERE id=?', b.name ? String(b.name).replace(/[<>]/g, '').slice(0, 120) : null, b.cat ? String(b.cat).replace(/[<>]/g, '').slice(0, 60) : null, b.sort === undefined ? null : Math.round(+b.sort || 0), r[1]); await audit(u.email, 'kurumsal şablonu düzenledi', r[1]); return json(200, { ok: true }); }
      if (m === 'DELETE') { const x = await one('SELECT name FROM ktpl WHERE id=?', r[1]); await run('DELETE FROM ktpl WHERE id=?', r[1]); await R2.delete('ktpl/' + r[1] + '.json'); await audit(u.email, 'kurumsal şablonu kaldırdı', r[1], x && x.name); return json(200, { ok: true }); }
    }
    if (m === 'POST' && p === '/api/password') {
      const b = await readBody(req, 20000), x = await one('SELECT * FROM users WHERE id=?', u.id), nw = cleanPw(b.new);
      if (!(await okPw(String(b.old || ''), x.salt, x.hash))) throw fail(400, 'Mevcut şifre hatalı');
      const salt = rid(16); await DB.batch([DB.prepare('UPDATE users SET salt=?, hash=? WHERE id=?').bind(salt, await hashPw(nw, salt), u.id), DB.prepare('DELETE FROM sessions WHERE user_id=? AND token<>?').bind(u.id, await sha(getCookie(req, 'sid')))]); return json(200, { ok: true });
    }
    // --- Canlı birlikte düzenleme: oda kodu ile aynı tasarımda çalışma (Durable Object: CollabRoom) ---
    if (p === '/api/collab' && m === 'POST') { if (!env.COLLAB) throw fail(503, 'Canlı ortak çalışma bu kurulumda açık değil'); const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', rb = crypto.getRandomValues(new Uint8Array(8)); return json(200, { room: [...rb].map(x => A[x % 32]).join('') }); }
    if ((r = p.match(/^\/api\/collab\/([A-Z2-9]{8})\/(ws|img)(?:\/([a-f0-9]{64}))?$/))) {
      if (!env.COLLAB) throw fail(503, 'Canlı ortak çalışma bu kurulumda açık değil');
      const [, room, what, hash] = r;
      if (what === 'ws') {
        if (req.headers.get('upgrade') !== 'websocket') throw fail(426, 'WebSocket bekleniyor');
        const og = req.headers.get('origin'); if (og && og !== url.origin) throw fail(403, 'İstek reddedildi');
        const h = new Headers(req.headers); h.set('x-collab-uid', u.id); h.set('x-collab-name', encodeURIComponent(u.name || u.email.split('@')[0]));
        return env.COLLAB.get(env.COLLAB.idFromName(room)).fetch(new Request(req.url, { headers: h }));
      }
      const key = 'collab/' + room + '/' + (hash || '');
      if (m === 'GET' && hash) { const o = await R2.get(key); if (!o) throw fail(404, 'Bulunamadı'); return new Response(o.body, { headers: { 'content-type': (o.httpMetadata && o.httpMetadata.contentType) || 'image/png', 'cache-control': 'private, max-age=604800, immutable' } }); }
      if (m === 'POST' && !hash) {
        const b = await readBody(req, 16 * 1048576), mt = /^data:(image\/(?:png|jpeg|webp|gif|svg\+xml));base64,([A-Za-z0-9+/=]+)$/.exec(String(b.src || '')); if (!mt) throw fail(400, 'Görsel gelmedi');
        const bytes = Uint8Array.from(atob(mt[2]), c => c.charCodeAt(0)); if (bytes.length > 12 * 1048576) throw fail(413, 'Görsel çok büyük');
        const hx = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(x => x.toString(16).padStart(2, '0')).join('');
        if (!(await R2.head(key + hx))) await R2.put(key + hx, bytes, { httpMetadata: { contentType: mt[1] }, customMetadata: { by: u.id, ts: String(now()) } });
        return json(200, { url: '/api/collab/' + room + '/img/' + hx });
      }
      throw fail(405, 'Desteklenmeyen işlem');
    }
    // --- Kişisel kayıtlar: yalnızca sahibi görür (gövde R2'de) ---
    if (m === 'GET' && p === '/api/items') return json(200, await all('SELECT kind,id,name,updated FROM items WHERE user_id=?', u.id));
    if ((r = p.match(/^\/api\/items\/([ptu])\/([\w.~:@+-]{1,200})$/))) {
      const [, kind, id] = r;
      if (m === 'GET') { const x = await one('SELECT 1 AS x FROM items WHERE user_id=? AND kind=? AND id=?', u.id, kind, id); const o = x && await R2.get(itemKey(u.id, kind, id)); if (!o) throw fail(404, 'Bulunamadı'); return raw(cleanJson(await o.text())); }
      if (m !== 'GET' && ST.maintenance && u.role !== 'admin') throw DOWN(ST);
      if (m === 'PUT') {
        if (u.role !== 'admin' && ((kind === 'u' && !ST.features.upload) || (kind === 't' && !ST.features.tplsave))) throw fail(403, (kind === 'u' ? 'Görsel yükleme' : 'Kişisel şablon kaydetme') + ' yönetici tarafından kapatıldı');
        const b = cleanTree(await readBody(req, 40 * 1048576)), s = JSON.stringify(b), size = enc.encode(s).length, old = await one('SELECT size AS n FROM items WHERE user_id=? AND kind=? AND id=?', u.id, kind, id), lim = (u.quota_mb || ST.quotaMB) * 1048576;
        if ((await usage(u.id)) - (old ? old.n : 0) + size > lim) throw fail(413, 'Depolama kotanız doldu');
        await R2.put(itemKey(u.id, kind, id), s, { httpMetadata: { contentType: 'application/json' } });
        await run('INSERT OR REPLACE INTO items(user_id,kind,id,name,updated,size) VALUES(?,?,?,?,?,?)', u.id, kind, id, String(b.name || '').slice(0, 200), +b.updated || +b.t || now(), size); return json(200, { ok: true });
      }
      if (m === 'DELETE') { await run('DELETE FROM items WHERE user_id=? AND kind=? AND id=?', u.id, kind, id); await R2.delete(itemKey(u.id, kind, id)); return json(200, { ok: true }); }
    }
    // --- Ortak hazır şablon düzenlemeleri ---
    if (m === 'GET' && p === '/api/tpl') { const c = await one("SELECT v FROM config WHERE k='tags'"); return json(200, { over: await all('SELECT key,updated FROM overrides'), tags: c ? JSON.parse(c.v) : null }); }
    if ((r = p.match(/^\/api\/tpl\/([^/]{1,200})$/))) {
      let key; try { key = decodeURIComponent(r[1]); } catch (e) { throw fail(400, 'Geçersiz anahtar'); }
      if (m === 'GET') { const x = await one('SELECT 1 AS x FROM overrides WHERE key=?', key); const o = x && await R2.get(tplKey(key)); if (!o) throw fail(404, 'Bulunamadı'); return raw(cleanJson(await o.text())); }
      adm();
      if (m === 'PUT') { const b = cleanTree(await readBody(req, 40 * 1048576)), s = JSON.stringify(b); await R2.put(tplKey(key), s, { httpMetadata: { contentType: 'application/json' } }); await run('INSERT OR REPLACE INTO overrides(key,updated,size) VALUES(?,?,?)', key, +b.t || now(), enc.encode(s).length); await audit(u.email, 'hazır şablonu güncelledi', key); return json(200, { ok: true }); }
      if (m === 'DELETE') { await run('DELETE FROM overrides WHERE key=?', key); await R2.delete(tplKey(key)); await audit(u.email, 'hazır şablonu orijinale döndürdü', key); return json(200, { ok: true }); }
    }
    if (m === 'PUT' && p === '/api/tags') { adm(); const b = await readBody(req, 2e6), v = JSON.stringify(b.map || {}); if (v.length > 1900000) throw fail(413, 'İçerik çok büyük'); await run("INSERT OR REPLACE INTO config(k,v) VALUES('tags',?)", v); return json(200, { ok: true }); }
    // --- Ortak stok görseller ---
    // stok listesi: küçük resimler ayrı ve kalıcı önbellekli adresten (liste ~1,5 MB → birkaç KB)
    if (m === 'GET' && p === '/api/stock') return json(200, (await all('SELECT id,cat,name,length(thumb) > 0 AS th,file,ts FROM stock ORDER BY ts DESC')).map(x => ({ id: x.id, cat: x.cat, name: x.name, thumb: x.th ? '/api/stock/' + x.id + '/thumb?v=' + x.ts : '/uploads/' + x.file, ts: x.ts, url: '/uploads/' + x.file })));
    if (m === 'GET' && (r = p.match(/^\/api\/stock\/([a-f0-9]{16})\/thumb$/))) {
      const x = await one('SELECT thumb, ts FROM stock WHERE id=?', r[1]), mt = x && /^data:(image\/(?:png|jpeg|webp));base64,(.+)$/.exec(x.thumb || ''); if (!mt) throw fail(404, 'Bulunamadı');
      return new Response(Uint8Array.from(atob(mt[2]), c => c.charCodeAt(0)), { headers: { ...SEC, 'Content-Type': mt[1], 'Cache-Control': url.searchParams.get('v') ? 'public, max-age=31536000, immutable' : 'public, max-age=300' } });
    }
    if (m === 'POST' && p === '/api/stock') {
      adm(); const b = await readBody(req, 16 * 1048576), mt = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(b.data || ''));
      if (!mt) throw fail(400, 'Geçersiz görsel'); let bin; try { bin = Uint8Array.from(atob(mt[2]), c => c.charCodeAt(0)); } catch (e) { throw fail(400, 'Geçersiz görsel'); } if (bin.length > 12 * 1048576) throw fail(413, 'Görsel çok büyük');
      const id = rid(8), ext = mt[1] === 'jpeg' ? 'jpg' : mt[1], file = rid(12) + '.' + ext; await R2.put('uploads/' + file, bin, { httpMetadata: { contentType: 'image/' + mt[1] } });
      await run('INSERT INTO stock(id,cat,name,thumb,file,ts) VALUES(?,?,?,?,?,?)', id, String(b.cat || 'Genel').slice(0, 60), String(b.name || 'Görsel').slice(0, 120), (/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(String(b.thumb || '')) && String(b.thumb).length <= 60000 ? String(b.thumb) : ''), file, now()); await audit(u.email, 'stok görsel ekledi', id, b.name); return json(200, { id });
    }
    if ((r = p.match(/^\/api\/stock\/([a-f0-9]{16})$/))) {
      adm(); const x = await one('SELECT file,name FROM stock WHERE id=?', r[1]); if (!x) throw fail(404, 'Bulunamadı');
      if (m === 'DELETE') { await run('DELETE FROM stock WHERE id=?', r[1]); await R2.delete('uploads/' + x.file); await audit(u.email, 'stok görsel sildi', r[1], x.name); return json(200, { ok: true }); }
      if (m === 'PATCH') { const b = await readBody(req, 20000); await run('UPDATE stock SET name=COALESCE(?,name), cat=COALESCE(?,cat) WHERE id=?', b.name ? String(b.name).slice(0, 120) : null, b.cat ? String(b.cat).slice(0, 60) : null, r[1]); await audit(u.email, 'stok görseli düzenledi', r[1]); return json(200, { ok: true }); }
    }
    // --- Yönetici ---
    if (p.startsWith('/api/admin/')) {
      adm();
      if (m === 'GET' && p === '/api/admin/overview') {
        const t = now(), tz = Math.max(-840, Math.min(840, +url.searchParams.get('tz') || 0)) * 6e4, day0 = Math.floor((t - tz) / 864e5) * 864e5 + tz - 29 * 864e5;
        const series = rows => { const a = new Array(30).fill(0); rows.forEach(r => { const k = Math.floor((r.t - day0) / 864e5); if (k >= 0 && k < 30) a[k]++; }); return a; };
        const C = (sql, ...a) => DB.prepare(sql).bind(...a);
        const R = await DB.batch([C('SELECT COUNT(*) AS n FROM users'), C("SELECT COUNT(*) AS n FROM users WHERE role='admin'"), C('SELECT COUNT(*) AS n FROM users WHERE disabled=1'), C('SELECT COUNT(*) AS n FROM users WHERE seen>?', t - 864e5), C('SELECT COUNT(*) AS n FROM users WHERE seen>?', t - 7 * 864e5), C('SELECT COUNT(*) AS n FROM users WHERE seen>?', t - 30 * 864e5),
          C('SELECT COUNT(*) AS n FROM users WHERE created>?', t - 7 * 864e5), C('SELECT COUNT(*) AS n FROM users WHERE created>?', t - 30 * 864e5), C("SELECT COUNT(*) AS n FROM items WHERE kind='p'"), C("SELECT COUNT(*) AS n FROM items WHERE kind='t'"), C("SELECT COUNT(*) AS n FROM items WHERE kind='u'"),
          C('SELECT COALESCE(SUM(size),0) AS n FROM items'), C('SELECT COUNT(*) AS n FROM stock'), C('SELECT COUNT(*) AS n FROM overrides'), C('SELECT COUNT(*) AS n FROM sessions WHERE expires>?', t),
          C("SELECT COUNT(*) AS n FROM tries WHERE k LIKE '%|login|%' AND ts>?", t - 600000), C("SELECT COUNT(*) AS n FROM (SELECT k FROM tries WHERE k LIKE '%|login|%' AND ts>? GROUP BY k HAVING COUNT(*)>=10)", t - 600000),
          C('SELECT created AS t FROM users WHERE created>=?', day0), C("SELECT updated AS t FROM items WHERE kind='p' AND updated>=?", day0), C('SELECT created AS t FROM sessions WHERE created>=?', day0),
          C("SELECT u.id AS id, u.name AS name, u.email AS email, COALESCE(SUM(i.size),0) AS bytes, SUM(CASE WHEN i.kind='p' THEN 1 ELSE 0 END) AS projects FROM users u JOIN items i ON i.user_id=u.id GROUP BY u.id ORDER BY bytes DESC LIMIT 5"),
          C('SELECT u.id AS id, u.name AS name, u.email AS email, r.requested AS ts FROM resets r JOIN users u ON u.id=r.user_id WHERE r.used=0 AND r.handled=0 AND r.expires>? ORDER BY r.requested DESC', t)]);
        const v = k => (R[k].results[0] || { n: 0 }).n, L = k => R[k].results || [];
        return json(200, { users: v(0), admins: v(1), disabled: v(2), active1: v(3), active7: v(4), active30: v(5), new7: v(6), new30: v(7), projects: v(8), usertpl: v(9), uploads: v(10), bytes: v(11), stock: v(12), templates: v(13), sessions: v(14), failed: v(15), locked: v(16),
          series: { day0, signups: series(L(17)), edits: series(L(18)), logins: series(L(19)) }, top: L(20), requests: L(21),
          signup: ST.signup, guest: ST.guest, announce: ST.announce, annLevel: ST.annLevel, maintenance: ST.maintenance, domains: ST.domains, quotaMB: ST.quotaMB, mail: MAIL, translate: !!TR_URL, runtime: 'cloudflare', version: APP_VERSION });
      }
      if (m === 'GET' && p === '/api/admin/settings') return json(200, { ...ST, mail: MAIL });
      if (m === 'GET' && p === '/api/admin/org') return json(200, { ...(await org()), adminEmail: String(env.ADMIN_EMAIL || '') });
      if (m === 'PUT' && p === '/api/admin/org') {
        const b = await readBody(req, 3 * 1048576), cur = await org(), nx = cleanOrg({ ...cur, ...b, logo: cur.logo });
        if (b.logoData !== undefined) {
          if (!b.logoData) { await R2.delete('org/logo'); nx.logo = 0; }
          else {
            const mt = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(b.logoData)); if (!mt) throw fail(400, 'Logo PNG, JPEG veya WEBP olmalı');
            let bin; try { bin = Uint8Array.from(atob(mt[2]), c => c.charCodeAt(0)); } catch (e) { throw fail(400, 'Geçersiz logo'); } if (bin.length > 2 * 1048576) throw fail(413, 'Logo en fazla 2 MB olabilir');
            await R2.put('org/logo', bin, { httpMetadata: { contentType: 'image/' + mt[1] } }); nx.logo = now();
          }
        }
        await run("INSERT OR REPLACE INTO config(k,v) VALUES('org',?)", JSON.stringify(nx)); await audit(u.email, 'kurum ve marka ayarlarını değiştirdi', nx.short || nx.name); return json(200, { ok: true, org: nx });
      }
      if (m === 'PUT' && p === '/api/admin/settings') {
        const b = await readBody(req, 20000), nx = { signup: b.signup === undefined ? ST.signup : !!b.signup, quotaMB: b.quotaMB === undefined ? ST.quotaMB : Math.max(1, Math.min(100000, +b.quotaMB || ST.quotaMB)), announce: b.announce === undefined ? ST.announce : String(b.announce).slice(0, 500),
          annLevel: ['info', 'warn', 'ok'].includes(b.annLevel) ? b.annLevel : ST.annLevel, domains: b.domains === undefined ? ST.domains : cleanDomains(b.domains), maintenance: b.maintenance === undefined ? ST.maintenance : !!b.maintenance, mmsg: b.mmsg === undefined ? ST.mmsg : String(b.mmsg).slice(0, 300), features: b.features === undefined ? ST.features : cleanFeat({ ...ST.features, ...b.features }), guest: b.guest === undefined ? ST.guest : !!b.guest };
        const ch = Object.keys(nx).filter(k => JSON.stringify(nx[k]) !== JSON.stringify(ST[k])), AD = { signup: 'üyelik ' + (nx.signup ? 'açık' : 'kapalı'), quotaMB: 'kota ' + nx.quotaMB + ' MB', announce: 'duyuru', annLevel: 'duyuru türü', domains: 'izinli alanlar: ' + (nx.domains.join(', ') || 'hepsi'), maintenance: 'bakım modu ' + (nx.maintenance ? 'açık' : 'kapalı'), mmsg: 'bakım mesajı', guest: 'giriş ' + (nx.guest ? 'zorunlu değil (misafir kullanımı açık)' : 'zorunlu'), features: 'özellikler: ' + FEAT.filter(k => !nx.features[k]).map(k => FEAT_TR[k] + ' kapalı').join(', ') };
        if (ch.includes('features') && !FEAT.some(k => !nx.features[k])) AD.features = 'tüm özellikler açık';
        await run("INSERT OR REPLACE INTO config(k,v) VALUES('settings',?)", JSON.stringify(nx)); if (ch.length) await audit(u.email, 'sistem ayarlarını değiştirdi', ch.map(k => AD[k]).join('; ')); return json(200, { ok: true, settings: nx });
      }
      if (m === 'GET' && p === '/api/admin/audit') {
        const sp = url.searchParams, lim = Math.max(1, Math.min(1000, +sp.get('limit') || 200)), off = Math.max(0, +sp.get('offset') || 0), qq = String(sp.get('q') || '').trim().slice(0, 100), like = '%' + qq.replace(/[%_\\]/g, '\\$&') + '%';
        const W = qq ? " WHERE actor LIKE ? ESCAPE '\\' OR action LIKE ? ESCAPE '\\' OR target LIKE ? ESCAPE '\\' OR detail LIKE ? ESCAPE '\\'" : '', A2 = qq ? [like, like, like, like] : [];
        return json(200, await all('SELECT id,ts,actor,action,target,detail FROM audit' + W + ' ORDER BY id DESC LIMIT ? OFFSET ?', ...A2, lim, off), { 'X-Total-Count': String((await one('SELECT COUNT(*) AS n FROM audit' + W, ...A2)).n) });
      }
      if (m === 'GET' && p === '/api/admin/health') {
        const meta = (await DB.prepare('SELECT 1 AS x').run()).meta || {}; let fb = 0, cur, pages = 0;
        do { const l = await R2.list({ cursor: cur }); for (const o of l.objects) fb += o.size || 0; cur = l.truncated ? l.cursor : null; } while (cur && ++pages < 20);
        const n = sql => DB.prepare(sql), R = await DB.batch(['users', 'items', 'sessions', 'stock', 'overrides', 'audit', 'resets'].map(t => n('SELECT COUNT(*) AS n FROM ' + t)));
        const K = ['users', 'items', 'sessions', 'stock', 'overrides', 'audit', 'resets'], counts = {}; K.forEach((k, i) => { counts[k] = R[i].results[0].n; });
        return json(200, { runtime: 'cloudflare', engine: 'Cloudflare Workers', version: APP_VERSION, uptime: null, time: now(), db: { bytes: +meta.size_after || 0, kind: 'Cloudflare D1' }, files: { bytes: fb, kind: 'Cloudflare R2' + (cur ? ' (ilk 20 000 dosya)' : '') }, memory: null, mail: MAIL, translate: !!TR_URL, counts, colo: (req.cf && req.cf.colo) || null });
      }
      if (m === 'POST' && p === '/api/admin/cleanup') {
        const t = now(), a = await run('DELETE FROM sessions WHERE expires<?', t), b2 = await run('DELETE FROM resets WHERE expires<? OR used=1', t), c = await run('DELETE FROM tries WHERE ts<?', t - 600000); await run('DELETE FROM counters WHERE exp<?', t);
        const ch = x => (x.meta && x.meta.changes) || 0; await audit(u.email, 'sistem temizliği yaptı', '', ch(a) + ' oturum, ' + ch(b2) + ' sıfırlama kaydı'); return json(200, { sessions: ch(a), resets: ch(b2), tries: ch(c) });
      }
      if (m === 'GET' && p === '/api/admin/items') {
        const sp = url.searchParams, lim = Math.max(1, Math.min(500, +sp.get('limit') || 50)), off = Math.max(0, +sp.get('offset') || 0), qq = String(sp.get('q') || '').trim().slice(0, 100), like = '%' + qq.replace(/[%_\\]/g, '\\$&') + '%';
        const kind = ['p', 't', 'u'].includes(sp.get('kind')) ? sp.get('kind') : '', so = { updated: 'i.updated', size: 'i.size', name: 'i.name', owner: 'u.name' }[sp.get('sort')] || 'i.updated', dir = sp.get('dir') === 'asc' ? 'ASC' : 'DESC';
        const W = ' WHERE 1=1' + (kind ? ' AND i.kind=?' : '') + (qq ? " AND (i.name LIKE ? ESCAPE '\\' OR u.name LIKE ? ESCAPE '\\' OR u.email LIKE ? ESCAPE '\\')" : ''), A2 = [...(kind ? [kind] : []), ...(qq ? [like, like, like] : [])];
        const rows = await all('SELECT i.user_id AS user_id, u.name AS owner, u.email AS email, i.kind AS kind, i.id AS id, i.name AS name, i.updated AS updated, i.size AS size FROM items i JOIN users u ON u.id=i.user_id' + W + ' ORDER BY ' + so + ' ' + dir + ' LIMIT ? OFFSET ?', ...A2, lim, off);
        return json(200, { total: (await one('SELECT COUNT(*) AS n FROM items i JOIN users u ON u.id=i.user_id' + W, ...A2)).n, rows });
      }
      if (m === 'GET' && p === '/api/admin/sessions') {
        const uid = url.searchParams.get('user'), cur = await sha(getCookie(req, 'sid'));
        const rows = await all('SELECT s.rowid AS sid, s.user_id AS user_id, u.name AS name, u.email AS email, u.role AS role, s.created AS created, s.expires AS expires, s.ip AS ip, s.ua AS ua, s.imp_by AS imp_by, (s.token=?) AS current FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.expires>?' + (uid ? ' AND s.user_id=?' : '') + ' ORDER BY COALESCE(s.created,0) DESC LIMIT 500', cur, now(), ...(uid ? [uid] : []));
        return json(200, rows.map(r => ({ ...r, current: !!r.current })));
      }
      if ((r = p.match(/^\/api\/admin\/sessions\/(\d{1,15})$/)) && m === 'DELETE') {
        const x = await one('SELECT s.token AS token, u.email AS email FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.rowid=?', +r[1]); if (!x) throw fail(404, 'Oturum bulunamadı');
        if (x.token === await sha(getCookie(req, 'sid'))) throw fail(400, 'Şu an kullandığınız oturumu buradan kapatamazsınız; çıkış yapın');
        await run('DELETE FROM sessions WHERE rowid=?', +r[1]); await audit(u.email, 'oturumu kapattı', x.email); return json(200, { ok: true });
      }
      if (m === 'POST' && p === '/api/admin/users/bulk') {
        const b = await readBody(req, 200000), ids = Array.isArray(b.ids) ? [...new Set(b.ids.map(String).filter(x => /^[a-f0-9]{24}$/.test(x)))].slice(0, 1000) : [], act = String(b.action || '');
        if (!ids.length) throw fail(400, 'Üye seçilmedi'); if (!['disable', 'enable', 'logout', 'delete', 'quota', 'role'].includes(act)) throw fail(400, 'Geçersiz işlem');
        if (act === 'role' && !['admin', 'user'].includes(b.value)) throw fail(400, 'Geçersiz rol');
        const ex = new Set((await all('SELECT id FROM users WHERE id IN (' + ids.map(() => '?').join(',') + ')', ...ids.slice(0, 90))).map(x => x.id));
        if (ids.length > 90) for (let k = 90; k < ids.length; k += 90) (await all('SELECT id FROM users WHERE id IN (' + ids.slice(k, k + 90).map(() => '?').join(',') + ')', ...ids.slice(k, k + 90))).forEach(x => ex.add(x.id));
        const st = [], del = []; let done = 0, skipped = 0;
        for (const id of ids) {
          if (!ex.has(id) || (id === u.id && act !== 'quota')) { skipped++; continue; }
          if (act === 'disable') st.push(DB.prepare('UPDATE users SET disabled=1 WHERE id=?').bind(id), DB.prepare('DELETE FROM sessions WHERE user_id=?').bind(id));
          else if (act === 'enable') st.push(DB.prepare('UPDATE users SET disabled=0 WHERE id=?').bind(id));
          else if (act === 'logout') st.push(DB.prepare('DELETE FROM sessions WHERE user_id=?').bind(id));
          else if (act === 'delete') { st.push(DB.prepare('DELETE FROM users WHERE id=?').bind(id)); del.push(id); }
          else if (act === 'quota') st.push(DB.prepare('UPDATE users SET quota_mb=? WHERE id=?').bind(b.value === null || b.value === '' ? null : Math.max(1, Math.min(100000, Math.floor(+b.value) || 1)), id));
          else if (act === 'role') st.push(DB.prepare('UPDATE users SET role=? WHERE id=?').bind(b.value, id));
          done++;
        }
        for (let k = 0; k < st.length; k += 100) await DB.batch(st.slice(k, k + 100));
        if (del.length) ctx.waitUntil(Promise.all(del.map(id => delPrefix('items/' + id + '/'))));
        await audit(u.email, 'toplu işlem: ' + ({ disable: 'pasifleştir', enable: 'aktifleştir', logout: 'oturumları kapat', delete: 'sil', quota: 'kota', role: 'rol' })[act], done + ' üye', act === 'quota' || act === 'role' ? String(b.value) : ''); return json(200, { done, skipped });
      }
      if ((r = p.match(/^\/api\/admin\/users\/([a-f0-9]{24})\/items\/([ptu])\/([\w.~:@+-]{1,200})\/transfer$/)) && m === 'POST') {   // tasarımı başka üyeye devret
        const b = await readBody(req, 20000), to = String(b.to || ''); if (!/^[a-f0-9]{24}$/.test(to) || to === r[1]) throw fail(400, 'Geçersiz hedef üye');
        const [fromU, toU, it] = [await one('SELECT email FROM users WHERE id=?', r[1]), await one('SELECT email FROM users WHERE id=?', to), await one('SELECT * FROM items WHERE user_id=? AND kind=? AND id=?', r[1], r[2], r[3])];
        if (!fromU || !toU) throw fail(404, 'Kullanıcı yok'); if (!it) throw fail(404, 'Kayıt bulunamadı');
        const o = await R2.get(itemKey(r[1], r[2], r[3])); if (!o) throw fail(404, 'Kayıt gövdesi bulunamadı');
        let body = cleanJson(await o.text()), nid = r[3]; if (await one('SELECT 1 AS x FROM items WHERE user_id=? AND kind=? AND id=?', to, r[2], nid)) nid = r[3] + '_' + rid(4);
        try { const j = JSON.parse(body); j.id = nid; j.owner = to; body = JSON.stringify(j); } catch (e) { }
        await R2.put(itemKey(to, r[2], nid), body, { httpMetadata: { contentType: 'application/json' } });
        await DB.batch([DB.prepare('INSERT OR REPLACE INTO items(user_id,kind,id,name,updated,size) VALUES(?,?,?,?,?,?)').bind(to, r[2], nid, it.name, now(), it.size), ...(b.copy ? [] : [DB.prepare('DELETE FROM items WHERE user_id=? AND kind=? AND id=?').bind(r[1], r[2], r[3])])]);
        if (!b.copy) await R2.delete(itemKey(r[1], r[2], r[3]));
        await audit(u.email, b.copy ? 'tasarımın kopyasını verdi' : 'tasarımı devretti', fromU.email + ' → ' + toU.email, it.name); return json(200, { ok: true, id: nid });
      }
      if (m === 'POST' && p === '/api/admin/ai/test') {   // yönetici: modeli dener (bağlantı/kota kontrolü)
        if (!env.AI) throw fail(503, 'Workers AI bağlı değil'); const b = await readBody(req, 20000), t0 = Date.now();
        try { const rr = await env.AI.run(aiModels(env).text, { messages: [{ role: 'user', content: 'Sadece "tamam" yaz.' }], max_tokens: 10, chat_template_kwargs: { enable_thinking: false } }); return json(200, { ok: true, ms: Date.now() - t0, model: aiModels(env).text, reply: String((rr && (rr.response || (rr.choices && rr.choices[0] && rr.choices[0].message && rr.choices[0].message.content))) || '').slice(0, 60) }); }
        catch (e) { return json(200, { ok: false, ms: Date.now() - t0, error: String(e.message || e).slice(0, 200) }); }
      }
      if (m === 'GET' && p === '/api/admin/backup') { await audit(u.email, 'yedek indirdi'); return backup(); }
      if (m === 'GET' && p === '/api/admin/users') return json(200, await all("SELECT id,email,name,role,disabled,created,seen,quota_mb,(SELECT COUNT(*) FROM items i WHERE i.user_id=users.id AND i.kind='p') AS projects,(SELECT COALESCE(SUM(size),0) FROM items i WHERE i.user_id=users.id) AS bytes FROM users ORDER BY created DESC"));
      if (m === 'POST' && p === '/api/admin/users') {
        const b = await readBody(req, 20000), email = cleanEmail(b.email), name = cleanName(b.name), pw = cleanPw(b.password), role = b.role === 'admin' ? 'admin' : 'user';
        if (await one('SELECT 1 AS x FROM users WHERE email=?', email)) throw fail(409, 'Bu e-posta zaten kayıtlı'); const id = await addUser(email, name, pw, role); await audit(u.email, 'üye ekledi', email, role); return json(200, { id });
      }
      if ((r = p.match(/^\/api\/admin\/users\/([a-f0-9]{24})$/))) {
        const t = await one('SELECT * FROM users WHERE id=?', r[1]); if (!t) throw fail(404, 'Kullanıcı yok');
        if (m === 'PATCH') {
          const b = await readBody(req, 20000), self = t.id === u.id; if (self && (b.role !== undefined || b.disabled !== undefined)) throw fail(400, 'Kendi rolünüzü/durumunuzu değiştiremezsiniz');
          if (b.name !== undefined) await run('UPDATE users SET name=? WHERE id=?', cleanName(b.name), t.id);
          if (b.email !== undefined) { const e = cleanEmail(b.email); if (e !== t.email) { if (await one('SELECT 1 AS x FROM users WHERE email=? AND id<>?', e, t.id)) throw fail(409, 'Bu e-posta başka bir üyede kayıtlı'); await run('UPDATE users SET email=? WHERE id=?', e, t.id); } }
          if (b.role === 'admin' || b.role === 'user') await run('UPDATE users SET role=? WHERE id=?', b.role, t.id);
          if (typeof b.disabled === 'boolean') { await run('UPDATE users SET disabled=? WHERE id=?', b.disabled ? 1 : 0, t.id); if (b.disabled) await run('DELETE FROM sessions WHERE user_id=?', t.id); }
          if (b.quota_mb !== undefined) await run('UPDATE users SET quota_mb=? WHERE id=?', b.quota_mb === null ? null : Math.max(1, Math.floor(+b.quota_mb) || 1), t.id);
          if (b.password) await setPw(t.id, cleanPw(b.password));
          if (b.revoke || b.logout) await run('DELETE FROM sessions WHERE user_id=?', t.id);
          await audit(u.email, 'üyeyi güncelledi', t.email, Object.keys(b).filter(k => k !== 'password').join(',') + (b.password ? ',şifre' : '')); return json(200, { ok: true });
        }
        if (m === 'DELETE') { if (t.id === u.id) throw fail(400, 'Kendi hesabınızı silemezsiniz'); await run('DELETE FROM users WHERE id=?', t.id); ctx.waitUntil(delPrefix('items/' + t.id + '/')); await audit(u.email, 'üyeyi sildi', t.email); return json(200, { ok: true }); }
      }
      if ((r = p.match(/^\/api\/admin\/users\/([a-f0-9]{24})\/impersonate$/)) && m === 'POST') {
        const t = await one('SELECT * FROM users WHERE id=?', r[1]); if (!t) throw fail(404, 'Kullanıcı yok'); if (t.disabled) throw fail(400, 'Pasif hesap görüntülenemez'); if (t.role === 'admin') throw fail(400, 'Yönetici hesapları bu şekilde görüntülenemez');
        await audit(u.email, 'üye hesabını görüntülemeye başladı', t.email); return json(200, { ok: true }, { 'Set-Cookie': await sessionCookie(t.id, u.id) });
      }
      if ((r = p.match(/^\/api\/admin\/users\/([a-f0-9]{24})\/reset-link$/)) && m === 'POST') {
        const t = await one('SELECT * FROM users WHERE id=?', r[1]); if (!t) throw fail(404, 'Kullanıcı yok'); const b = await readBody(req, 20000), token = await makeReset(t.id), link = baseUrl() + '/#reset=' + token;
        await run('UPDATE resets SET handled=1 WHERE user_id=?', t.id); let mailed = false;
        if (MAIL && b.mail) { try { await sendMail(t.email, 'MAU Tasarım Stüdyosu şifre sıfırlama', 'Merhaba ' + t.name + ',\n\nYönetici şifre sıfırlama bağlantısı oluşturdu (24 saat geçerli):\n' + link); mailed = true; } catch (e) { console.error(e.message); } }
        await audit(u.email, 'sıfırlama bağlantısı oluşturdu', t.email); return json(200, { link, mailed });
      }
      if ((r = p.match(/^\/api\/admin\/users\/([a-f0-9]{24})\/items(?:\/([ptu])\/([\w.~:@+-]{1,200}))?$/))) {
        if (!r[2]) { if (m === 'GET') return json(200, await all('SELECT kind,id,name,updated FROM items WHERE user_id=?', r[1])); }
        else if (m === 'GET') { const x = await one('SELECT 1 AS x FROM items WHERE user_id=? AND kind=? AND id=?', r[1], r[2], r[3]); const o = x && await R2.get(itemKey(r[1], r[2], r[3])); if (!o) throw fail(404, 'Bulunamadı'); return raw(cleanJson(await o.text())); }
        else if (m === 'DELETE') { await run('DELETE FROM items WHERE user_id=? AND kind=? AND id=?', r[1], r[2], r[3]); await R2.delete(itemKey(r[1], r[2], r[3])); await audit(u.email, 'üye kaydını sildi', r[1], r[2] + '/' + r[3]); return json(200, { ok: true }); }
        else if (m === 'PUT') {   // yönetici, üyenin tasarımını düzenleyip sahibinin hesabına kaydeder (kota uygulanmaz)
          const t = await one('SELECT email FROM users WHERE id=?', r[1]); if (!t) throw fail(404, 'Kullanıcı yok');
          const b = cleanTree(await readBody(req, 40 * 1048576)), s2 = JSON.stringify(b), size = enc.encode(s2).length;
          await R2.put(itemKey(r[1], r[2], r[3]), s2, { httpMetadata: { contentType: 'application/json' } });
          await run('INSERT OR REPLACE INTO items(user_id,kind,id,name,updated,size) VALUES(?,?,?,?,?,?)', r[1], r[2], r[3], String(b.name || '').slice(0, 200), +b.updated || +b.t || now(), size);
          await audit(u.email, 'üyenin tasarımını düzenledi', t.email, r[2] + '/' + r[3] + ' · ' + String(b.name || '').slice(0, 80)); return json(200, { ok: true });
        }
      }
    }
    throw fail(404, 'Bulunamadı');
  }
  /* HTML sayfaları: statik dosya deposundan; ETag/304 ve sıkıştırmayı Cloudflare yapar */
  async function page(file) {
    // Sayfa ~10 MB: içerik özeti (yayın başına bir kez hesaplanır) ile ETag; değişmediyse 304 → her girişte 5-6 MB indirilmez
    let et = PAGE_ET.get(file);
    if (!et) { const r0 = await asset(file); if (r0.ok) { const buf = await r0.arrayBuffer(); const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].slice(0, 12).map(b => b.toString(16).padStart(2, '0')).join(''); et = 'W/"p-' + h + '"'; PAGE_ET.set(file, et); } }
    if (et && (req.headers.get('if-none-match') || '').split(/\s*,\s*/).includes(et)) { const n = new Response(null, { status: 304 }); for (const [k, v] of Object.entries(SEC)) n.headers.set(k, v); n.headers.set('ETag', et); n.headers.set('Cache-Control', 'no-cache'); return n; }
    const r = await asset(file), x = new Response(r.body, r); if (et) x.headers.set('ETag', et);
    for (const [k, v] of Object.entries(SEC)) x.headers.set(k, v);
    x.headers.set('Cache-Control', 'no-cache'); x.headers.set('Content-Type', 'text/html; charset=utf-8'); return x;
  }
  /* Yedek: tüm tablolar + R2'deki tasarım gövdeleri ve görseller, akış hâlinde tek JSON dosyası */
  function backup() {
    const te = enc, { readable, writable } = new TransformStream(), w = writable.getWriter();
    ctx.waitUntil((async () => {
      try {
        await w.write(te.encode('{"madi_backup":1,"created":' + now() + ',"tables":{'));
        const T = ['users', 'sessions', 'items', 'overrides', 'config', 'stock', 'resets', 'audit', 'ktpl']; let first = true;
        for (const t of T) { const rows = await all('SELECT * FROM ' + t); await w.write(te.encode((first ? '' : ',') + JSON.stringify(t) + ':' + JSON.stringify(rows))); first = false; }
        await w.write(te.encode('},"files":{')); first = true; let cur;
        do {
          const l = await R2.list({ cursor: cur });
          for (const o of l.objects) {
            const ob = await R2.get(o.key); if (!ob) continue;
            const isTxt = o.key.startsWith('items/') || o.key.startsWith('tpl/') || o.key.startsWith('ktpl/'), val = isTxt ? await ob.text() : 'base64:' + (await (async () => { const u8 = new Uint8Array(await ob.arrayBuffer()); let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); })());
            await w.write(te.encode((first ? '' : ',') + JSON.stringify(o.key) + ':' + JSON.stringify(val))); first = false;
          }
          cur = l.truncated ? l.cursor : null;
        } while (cur);
        await w.write(te.encode('}}')); await w.close();
      } catch (e) { console.error('yedek hatası', e); try { await w.abort(e); } catch (x) { } }
    })());
    return send(200, readable, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': 'attachment; filename="madi-yedek-' + new Date().toISOString().slice(0, 10) + '.json"', 'Cache-Control': 'no-store' });
  }
  return { route };
}
const APP_VERSION = '1.15.0-mau';
// Workers AI modelleri (ücretsiz planda kullanılabilir; wrangler.jsonc › vars ile değiştirilebilir). Metin modeli çok dilli Gemma 4; yanıt vermezse yedek model denenir.
/* Yönetici özellik anahtarları: kapalı özellik üyelere gizlenir (yöneticiler her zaman kullanır).
   ai, translate, upload ve tplsave sunucuda da engellenir; diğerleri arayüzde gizlenir. */
const FEAT = ['ai', 'translate', 'pdf', 'video', 'bulk', 'pptx', 'upload', 'tplsave', 'present', 'team', 'stock'];
const FEAT_TR = { ai: 'yapay zekâ', translate: 'çok dilli çeviri', pdf: 'PDF araçları', video: 'video/animasyon', bulk: 'toplu üretim', pptx: 'PowerPoint içe aktarma', upload: 'görsel yükleme', tplsave: 'kişisel şablon kaydetme', present: 'sunum modu', team: 'ekip çalışması', stock: 'stok görseller' };
const cleanFeat = o => { const r = {}; FEAT.forEach(k => { r[k] = !(o && typeof o === 'object' && o[k] === false); }); return r; };
/* Görsel modelleri (Cloudflare Workers AI). n: 1 MP görsel için yaklaşık Neuron (ücretsiz plan günde 10 000).
   mp: çok parçalı form (FLUX.2 ailesi; referans görsel destekler). */
const IMG = {
  pro: { model: '@cf/black-forest-labs/flux-2-dev', label: 'FLUX.2 [dev] — profesyonel kalite', mp: true, steps: 24, refs: 4, n: 150 },
  hizli: { model: '@cf/black-forest-labs/flux-2-klein-4b', label: 'FLUX.2 [klein] — hızlı', mp: true, refs: 4, n: 520 },
  ekonomik: { model: '@cf/black-forest-labs/flux-1-schnell', label: 'FLUX.1 [schnell] — en ekonomik', steps: 8, n: 20 },
  tipografi: { model: '@cf/leonardo/lucid-origin', label: 'Leonardo Lucid Origin — yazılı tasarım', steps: 20, n: 2900, text: true }
};
const ASPECT = { '1:1': [1024, 1024], '4:5': [896, 1120], '9:16': [768, 1344], '16:9': [1344, 768], '3:4': [864, 1152], '4:3': [1152, 864] };
const STYLES = {
  foto: ['Fotoğraf', 'professional editorial photograph, natural light, shallow depth of field, high detail'],
  kurumsal: ['Kurumsal afiş zemini', 'premium corporate poster background, elegant abstract shapes, subtle depth, refined lighting'],
  minimal: ['Sade gradyan', 'minimalist abstract background, smooth soft gradients, lots of empty space, subtle grain'],
  ilustrasyon: ['Düz illüstrasyon', 'flat vector illustration, clean geometric shapes, modern editorial style, crisp edges'],
  izometrik: ['İzometrik 3B', 'isometric 3D illustration, soft clay render, studio lighting, pastel shading'],
  uc_boyut: ['3B nesne', 'high-end 3D render, glossy materials, soft global illumination, product shot'],
  suluboya: ['Suluboya', 'soft watercolor painting, delicate paper texture, gentle washes'],
  geleneksel: ['Mardin taş mimarisi', 'traditional Mardin limestone architecture, Artuqid stone carving motifs, warm golden hour light'],
  desen: ['Geometrik İslami desen', 'intricate Islamic geometric pattern, Seljuk star motif, ornamental, symmetrical, refined'],
  neon: ['Neon teknoloji', 'futuristic neon technology aesthetic, dark background, glowing lines, cyber grid'],
  kagit: ['Kâğıt kesik', 'layered paper cut art, soft shadows, handcrafted depth'],
  retro: ['Retro baskı', 'retro risograph print style, halftone texture, limited ink palette']
};
const TONES = { resmi: 'resmî ve saygılı', samimi: 'sıcak ve samimi', enerjik: 'enerjik ve heyecan verici', akademik: 'akademik ve bilgilendirici', kisa: 'çok kısa ve net' };
/* sanat yönetmeni kataloğu: yerleşim anahtarı, tarif, uygun biçimler (boşsa hepsi) */
const DZ_FMT = ['ig', 'kare', 'story', 'a4', 'sunum', 'belge', 'yt', 'kart', 'banner'];
const DZ_LAY = [
  ['editorial', 'tam sayfa fotoğraf + koyu örtü + büyük serif başlık; etkinlik, haber, kongre / tag,title,sub,date,time,place,photo', ['ig', 'kare', 'story', 'a4']],
  ['split', 'yarı fotoğraf yarı renk paneli, kurumsal duyuru / tag,title,sub,speaker,date,time,place,photo', ['ig', 'kare', 'story', 'a4']],
  ['typo', 'fotoğrafsız, dev dar büyük harf başlık (1-3 kelime) + tarih kutusu; kampanya, özel gün / tag,title,sub,date("12 Mayıs 2027"),time,place', ['ig', 'kare', 'story', 'a4']],
  ['elegant', 'krem zemin, altın çift çerçeve, zarif serif; davet, tören, tebrik / tag,title,sub,date,time,place,photo(isteğe bağlı)', ['ig', 'kare', 'story', 'a4']],
  ['pattern', 'Selçuklu yıldızı deseni ve ortada madalyon; resmî/geleneksel / tag,title,sub,date,time,place', ['ig', 'kare', 'story', 'a4']],
  ['speaker', 'yuvarlak konuşmacı portresi + ad-unvan + konu; söyleşi, seminer / tag,speaker,role,title,date,time,place', ['ig', 'kare', 'story', 'a4']],
  ['duotone', 'fotoğraf üstüne kurum rengi örtü, ortalı beyaz başlık ve bilgi hapı / tag,title,sub,date,time,place,photo', ['ig', 'kare', 'story', 'a4']],
  ['quote', 'büyük tırnak ve söz; alıntı paylaşımı / title(söz),speaker(söz sahibi),role,photo(isteğe bağlı)', ['ig', 'kare', 'story']],
  ['kandil', 'gece göğü, hilal ve yıldızlar; kandil, bayram, dinî gün / tag,title,sub,photo(isteğe bağlı gece)', ['ig', 'kare', 'story', 'a4']],
  ['announce', 'fotoğrafsız resmî duyuru, rozet ve bilgi kutusu / tag,title,sub,date,time,place', ['ig', 'kare', 'story', 'a4']],
  ['info', 'numaralı 3-4 maddelik bilgi kartı, rehber / tag,title,items', ['ig', 'kare', 'story', 'a4']],
  ['anma', 'siyah-beyaz sade anma / tag,title,sub,photo', ['ig', 'kare', 'story', 'a4']],
  ['arch', 'sivri Mardin kemeri biçimli fotoğraf penceresi; kültür, miras, zarif etkinlik / tag,title,sub,date,time,place,photo', ['ig', 'kare', 'story', 'a4', 'sunum', 'yt']],
  ['stat', 'dev rakam; başarı, istatistik, sıralama / tag,num,title,sub,items([["11","Fakülte"]]),photo(isteğe bağlı)', ['ig', 'kare', 'story', 'a4', 'sunum']],
  ['countdown', 'halka içinde geri sayım / tag("…e Son"),num,unitw("GÜN"/"SAAT"),title,date,place', ['ig', 'kare', 'story', 'a4']],
  ['agenda', 'saat saat program akışı / tag,title,date,place,items([["09:30","Oturum","ayrıntı"]])', ['ig', 'kare', 'story', 'a4']],
  ['bauhaus', 'modern geometrik şekiller, genç ve enerjik; topluluk, şenlik, atölye / tag,title,sub,date,time,place', ['ig', 'kare', 'story', 'a4']],
  ['checklist', 'onay işaretli şart listesi; başvuru, ilan / tag,title,items,date(son başvuru),place(bağlantı),photo(isteğe bağlı)', ['ig', 'kare', 'story', 'a4']],
  ['minimal', 'İsviçre tarzı sade ızgara, büyük başlık; akademik, seminer / num(ör. "04"),tag,title,sub,date,time,place,photo(isteğe bağlı)', ['ig', 'kare', 'story', 'a4']],
  ['calendar', 'takvim yaprağı ve dev gün numarası; önemli gün / day,month,tag,title,sub', ['ig', 'kare', 'story', 'a4']],
  ['burst', 'ışın demeti, konfeti ve madalyon; kutlama, bayram / tag,title,date,sub', ['ig', 'kare', 'story', 'a4']],
  ['icon', 'büyük vektör simge; farkındalık günü, kavramsal duyuru / icon,date,title,sub,big(true: dev köşe silueti)', ['ig', 'kare', 'story', 'a4']],
  ['slideCover', 'sunum kapağı: solda başlık sağda fotoğraf / tag,title,sub,speaker,photo', ['sunum']],
  ['slideSection', 'sunum bölüm sayfası / num("01"),title,sub', ['sunum']],
  ['thumb', 'YouTube küçük resmi, dev başlık / tag,title,speaker,photo', ['yt']],
  ['banner', 'web manşeti / tag,title,date,place,photo', ['banner']],
  ['certificate', 'katılım/başarı belgesi / tag(belge türü),title(etkinlik),sub,speaker(ad soyad),date', ['belge']],
  ['badge', 'yaka kartı / tag(rol),title(etkinlik),speaker,role,date,place', ['kart']]
];
const DZ_GRP = { foto: ['editorial', 'split', 'duotone', 'arch', 'speaker', 'elegant', 'anma', 'quote', 'stat', 'minimal', 'slideCover', 'thumb', 'banner', 'certificate', 'badge'], grafik: ['typo', 'pattern', 'bauhaus', 'calendar', 'burst', 'icon', 'countdown', 'agenda', 'info', 'checklist', 'announce', 'kandil', 'minimal', 'slideSection', 'thumb', 'banner', 'certificate', 'badge'] };
const DZ_ICON = ['globe', 'drop', 'book', 'note', 'olive', 'heart', 'pulse', 'tulip', 'nib', 'mic', 'radio', 'infinity', 'wheat', 'flame', 'paw', 'candle', 'ribbon', 'scales', 'pi', 'ring', 'balloon', 'care', 'ayyildiz', 'sun'];
const AI_DEF = { text: '@cf/google/gemma-4-26b-a4b-it', text2: '@cf/meta/llama-3.3-70b-instruct-fp8-fast', vision: '@cf/google/gemma-4-26b-a4b-it', vision2: '@cf/meta/llama-4-scout-17b-16e-instruct', image: '@cf/black-forest-labs/flux-2-dev', translate: '@cf/meta/m2m100-1.2b' };
const aiModels = env => ({ text: env.AI_TEXT_MODEL || AI_DEF.text, text2: env.AI_TEXT_MODEL2 || AI_DEF.text2, vision: env.AI_VISION_MODEL || AI_DEF.vision, vision2: env.AI_VISION_MODEL2 || AI_DEF.vision2, image: env.AI_IMAGE_MODEL || AI_DEF.image, translate: env.AI_TRANSLATE_MODEL || AI_DEF.translate });
const cleanDomains = v => [...new Set((Array.isArray(v) ? v : String(v || '').split(/[\s,;]+/)).map(d => String(d).trim().toLowerCase().replace(/^@/, '')).filter(d => /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(d)))].slice(0, 20);
const HEX = /^#[0-9a-f]{6}$/i, FONT_OK = /^[A-Za-z0-9 ]{2,40}$/;
const ORG0 = {
  name: 'Mardin Artuklu Üniversitesi', short: 'MAÜ', tagline: 'Kurumsal Tasarım Platformu', logo: 0,
  palette: [{ n: 'MAÜ Bordo', c: '#8f1860' }, { n: 'Lacivert', c: '#0b2d66' }, { n: 'Altın', c: '#c9a227' }, { n: 'Mardin Taşı', c: '#d8c3a5' }, { n: 'Antrasit', c: '#1f2937' }, { n: 'Beyaz', c: '#ffffff' }],
  fonts: ['Montserrat', 'Playfair Display', 'Poppins'], lock: true, lockLogo: true, exceptions: []
};
function cleanOrg(o) {
  const t = (v, n, d) => { v = String(v == null ? '' : v).replace(/[<>]/g, '').trim().slice(0, n); return v || d; };
  let pal = (Array.isArray(o.palette) ? o.palette : []).map(x => typeof x === 'string' ? { n: '', c: x } : x).filter(x => x && HEX.test(String(x.c))).map(x => ({ n: t(x.n, 30, ''), c: String(x.c).toLowerCase() }));
  pal = pal.filter((x, i) => pal.findIndex(y => y.c === x.c) === i).slice(0, 24); if (!pal.length) pal = ORG0.palette.map(x => ({ ...x }));
  let fonts = [...new Set((Array.isArray(o.fonts) ? o.fonts : []).map(f => String(f).trim()).filter(f => FONT_OK.test(f)))].slice(0, 12); if (!fonts.length) fonts = [...ORG0.fonts];
  const exceptions = [...new Set((Array.isArray(o.exceptions) ? o.exceptions : String(o.exceptions || '').split(/[\s,;]+/)).map(e => String(e).trim().toLowerCase()).filter(validEmail))].slice(0, 500);
  return { name: t(o.name, 120, ORG0.name), short: t(o.short, 20, ''), tagline: t(o.tagline, 120, ''), logo: +o.logo || 0, palette: pal, fonts, lock: o.lock === undefined ? ORG0.lock : !!o.lock, lockLogo: o.lockLogo === undefined ? ORG0.lockLogo : !!o.lockLogo, exceptions };
}
const domainOk = (ST, email) => !ST.domains.length || ST.domains.some(d => email.endsWith('@' + d) || email.endsWith('.' + d));
const LIBS = new Set(['pdf-lib.min.js', 'jszip.min.js', 'pdfjs.classic.js', 'pdf.worker.mjs', 'pptxgen.bundle.js', 'icons-fallback.js', 'smartcrop.js', 'colorthief.mjs', 'chroma.min.js', 'qr-code-styling.js', 'opentype.min.js', 'fontkit.umd.min.js']);

/* Canlı birlikte düzenleme odası. Her öğe kendi anahtarında saklanır (e:<id>); sıra, zemin ve tuval boyutu "meta"da.
   Çakışma kuralı: öğe düzeyinde "son yazan kazanır" — iki kişi aynı öğeyi aynı anda değiştirirse sunucuya son ulaşan kalır.
   WebSocket "hibernation" ile çalışır: kimse yazmazken oda uyur, ücret işlemez. */
const PAGE_ET = new Map();   // sayfa ETag'leri (yayın başına; yeni yayında yalıtım yenilenir)
export class CollabRoom {
  constructor(ctx, env) { this.ctx = ctx; this.env = env; }
  async fetch(req) {
    if (req.headers.get('upgrade') !== 'websocket') return new Response('WebSocket bekleniyor', { status: 426 });
    const uid = req.headers.get('x-collab-uid') || '', name = decodeURIComponent(req.headers.get('x-collab-name') || 'Misafir').slice(0, 60);
    if (!uid) return new Response('Giriş gerekli', { status: 401 });
    if (this.ctx.getWebSockets().length >= 24) return new Response('Oda dolu (en çok 24 kişi)', { status: 429 });
    const pair = new WebSocketPair(), [client, server] = Object.values(pair), peer = crypto.randomUUID().slice(0, 8);
    const COL = ['#e11d48', '#2563eb', '#16a34a', '#d97706', '#7c3aed', '#0891b2', '#db2777', '#65a30d'];
    const used = this.ctx.getWebSockets().map(w => (w.deserializeAttachment() || {}).color), color = COL.find(c => !used.includes(c)) || COL[Math.floor(Math.random() * COL.length)];
    this.ctx.acceptWebSocket(server); server.serializeAttachment({ uid, name, peer, color });
    return new Response(null, { status: 101, webSocket: client });
  }
  peers() { return this.ctx.getWebSockets().map(w => w.deserializeAttachment()).filter(Boolean).map(a => ({ peer: a.peer, name: a.name, color: a.color, uid: a.uid })); }
  send(ws, o) { try { ws.send(JSON.stringify(o)); } catch (e) { } }
  cast(o, except) { const s = JSON.stringify(o); for (const w of this.ctx.getWebSockets()) if (w !== except) { try { w.send(s); } catch (e) { } } }
  async doc() {
    const S = this.ctx.storage, meta = await S.get('meta'); if (!meta) return null;
    const m = await S.list({ prefix: 'e:' }), els = {}; for (const [k, v] of m) els[k.slice(2)] = v;
    return { ...meta, elements: (meta.order || []).map(id => els[id]).filter(Boolean) };
  }
  async apply(o) {
    const S = this.ctx.storage, meta = (await S.get('meta')) || { order: [], v: 0 }, put = {}, del = [];
    for (const e of (Array.isArray(o.els) ? o.els : []).slice(0, 400)) { if (!e || typeof e.id !== 'string' || e.id.length > 80) continue; const j = JSON.stringify(e); if (j.length > 1900000) continue; put['e:' + e.id] = e; }
    for (const id of (Array.isArray(o.del) ? o.del : []).slice(0, 400)) if (typeof id === 'string') del.push('e:' + id);
    if (Array.isArray(o.order)) meta.order = o.order.filter(x => typeof x === 'string').slice(0, 2000);
    else { for (const k of Object.keys(put)) { const id = k.slice(2); if (!meta.order.includes(id)) meta.order.push(id); } meta.order = meta.order.filter(id => !del.includes('e:' + id)); }
    if (typeof o.bg === 'string' && o.bg.length < 400000) meta.bg = o.bg;
    if (+o.cw > 0 && +o.cw < 20000) meta.cw = +o.cw; if (+o.ch > 0 && +o.ch < 20000) meta.ch = +o.ch; if (o.px !== undefined) meta.px = +o.px || null;
    if (typeof o.title === 'string') meta.title = o.title.slice(0, 120);
    meta.v = (meta.v || 0) + 1; meta.ts = Date.now();
    const keys = Object.keys(put); for (let i = 0; i < keys.length; i += 100) { const chunk = {}; keys.slice(i, i + 100).forEach(k => chunk[k] = put[k]); await S.put(chunk); }
    for (let i = 0; i < del.length; i += 100) await S.delete(del.slice(i, i + 100));
    await S.put('meta', meta); return meta.v;
  }
  async webSocketMessage(ws, raw) {
    let o; try { o = JSON.parse(typeof raw === 'string' ? raw : new TextDecoder().decode(raw)); } catch (e) { return; }
    const me = ws.deserializeAttachment() || {};
    if (o.t === 'hello') {
      let d = await this.doc(); if (!d && o.doc && Array.isArray(o.doc.elements)) { await this.apply({ els: o.doc.elements, order: o.doc.elements.map(e => e.id), bg: o.doc.bg, cw: o.doc.cw, ch: o.doc.ch, px: o.doc.px, title: o.doc.title }); d = await this.doc(); }
      this.send(ws, { t: 'init', doc: d, you: { peer: me.peer, color: me.color, name: me.name }, peers: this.peers() });
      this.cast({ t: 'join', peer: me.peer, name: me.name, color: me.color }, ws); return;
    }
    if (o.t === 'up') { const v = await this.apply(o); this.cast({ t: 'up', from: me.peer, v, els: o.els || [], del: o.del || [], order: o.order, bg: o.bg, cw: o.cw, ch: o.ch, px: o.px, title: o.title }, ws); this.send(ws, { t: 'ack', v, id: o.id }); return; }
    if (o.t === 'cur') { this.cast({ t: 'cur', from: me.peer, x: +o.x || 0, y: +o.y || 0, sel: typeof o.sel === 'string' ? o.sel.slice(0, 80) : null }, ws); return; }
    if (o.t === 'ping') this.send(ws, { t: 'pong' });
  }
  async webSocketClose(ws) { const me = ws.deserializeAttachment() || {}; try { ws.close(1000, 'bye'); } catch (e) { } this.cast({ t: 'leave', peer: me.peer }, ws); }
  async webSocketError(ws) { const me = ws.deserializeAttachment() || {}; this.cast({ t: 'leave', peer: me.peer }, ws); }
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    try {
      await ensure(env);
      let res = await App(req, env, ctx, url).route();
      if (req.method === 'HEAD') res = new Response(null, res);
      return res;
    } catch (e) {
      if (!e.code || (e.code >= 500 && e.code !== 503)) console.error(e);
      return json(e.code && e.code < 600 ? e.code : 500, { error: e.code && e.code < 600 ? e.message : 'Sunucu hatası' });
    }
  },
  // Günlük temizlik (wrangler.jsonc → triggers.crons): süresi dolmuş oturumlar, sıfırlama talepleri, hız sınırı kayıtları
  async scheduled(ev, env, ctx) {
    await ensure(env); const t = now();
    await env.DB.batch([env.DB.prepare('DELETE FROM sessions WHERE expires<?').bind(t), env.DB.prepare('DELETE FROM resets WHERE expires<?').bind(t - 864e5), env.DB.prepare('DELETE FROM tries WHERE ts<?').bind(t - 600000), env.DB.prepare('DELETE FROM counters WHERE exp<?').bind(t)]);
  }
};
