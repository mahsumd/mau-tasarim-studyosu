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
    return { signup: s.signup === undefined ? ENV_SIGNUP : !!s.signup, quotaMB: +s.quotaMB > 0 ? +s.quotaMB : ENV_QUOTA, announce: String(s.announce || s.announcement || ''), annLevel: ['info', 'warn', 'ok'].includes(s.annLevel) ? s.annLevel : 'info', domains: Array.isArray(s.domains) ? s.domains : cleanDomains(env.ALLOWED_DOMAINS ?? 'artuklu.edu.tr'), maintenance: !!s.maintenance, mmsg: String(s.mmsg || '') };
  }
  const DOWN = ST => fail(503, ST.mmsg || 'Sistem bakımda. Lütfen daha sonra tekrar deneyin.');
  /* Kurum profili (kuruma özel sürüm): ad, logo, renk paleti, yazı tipleri, marka kilidi, e-posta istisnaları */
  async function org() {
    let o = {}; try { const c = await one("SELECT v FROM config WHERE k='org'"); if (c) o = JSON.parse(c.v); } catch (e) { }
    return cleanOrg({ ...ORG0, ...o });
  }
  async function aiCfg() {
    let o = {}; try { const c = await one("SELECT v FROM config WHERE k='ai'"); if (c) o = JSON.parse(c.v); } catch (e) { }
    return { on: o.on === undefined ? true : !!o.on, image: o.image === undefined ? true : !!o.image, translate: o.translate === undefined ? true : !!o.translate, textDay: Number.isFinite(+o.textDay) && o.textDay !== null && o.textDay !== '' ? +o.textDay : 40, imageDay: Number.isFinite(+o.imageDay) && o.imageDay !== null && o.imageDay !== '' ? +o.imageDay : 5 };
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
    const u = await authUser(), ST = await settings();
    if (m === 'GET' && p === '/api/me') { if (u) ctx.waitUntil(run('UPDATE users SET seen=? WHERE id=?', now(), u.id)); return json(200, { user: u ? pub(u) : null, signup: ST.signup, announce: u ? ST.announce : '', annLevel: ST.annLevel, maintenance: ST.maintenance ? { msg: ST.mmsg || 'Sistem bakımda.' } : null, domains: ST.domains, imp: u && u.imp ? { admin: u.imp.admin } : null, mail: MAIL }); }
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
    if (!u) throw fail(401, 'Giriş yapmalısınız');
    // --- Yapay zekâ (Cloudflare Workers AI; ücretsiz planda günde 10 000 Neuron). Ayarlar: config 'ai' ---
    const AIC = await aiCfg(), AIOK = !!env.AI, isAdm = u.role === 'admin', day = new Date().toISOString().slice(0, 10);
    const aiKey = (kind, id) => 'ai:' + kind + ':' + id + ':' + day;
    const aiUsed = async kind => { const c = await one('SELECT n FROM counters WHERE k=?', aiKey(kind, u.id)); return c ? c.n : 0; };
    async function aiGate(kind) {
      if (!AIOK) throw fail(503, 'Yapay zekâ bağlantısı yok (Workers AI). Yönetici wrangler.jsonc içine "ai" bağlantısını ekleyip yeniden yayınlamalı.');
      if (!AIC.on) throw fail(403, 'Yapay zekâ yönetici tarafından kapatıldı');
      if (kind === 'i' && !AIC.image) throw fail(403, 'Görsel üretimi yönetici tarafından kapatıldı');
      if (!isAdm) { const lim = kind === 'i' ? AIC.imageDay : AIC.textDay; if (await aiUsed(kind) >= lim) throw fail(429, 'Bugünkü yapay zekâ ' + (kind === 'i' ? 'görsel' : 'metin') + ' hakkınız doldu (' + lim + '). Yarın yenilenir.'); }
    }
    const aiCount = async kind => { const k = aiKey(kind, u.id), c = await one('SELECT n FROM counters WHERE k=?', k); await run('INSERT OR REPLACE INTO counters(k,n,exp) VALUES(?,?,?)', k, (c ? c.n : 0) + 1, now() + 3 * 864e5); };
    async function aiRun(model, inp) {
      try { return await env.AI.run(model, inp); }
      catch (e) { const t = String(e && e.message || e); if (/3036|neuron|daily free|limit/i.test(t)) throw fail(503, 'Cloudflare yapay zekâ ücretsiz kotası doldu; her gün 03:00\'te (TSİ) yenilenir.'); console.error(e); throw fail(502, 'Yapay zekâ yanıt vermedi: ' + t.slice(0, 120)); }
    }
    const aiText = r => { let t = r == null ? '' : typeof r === 'string' ? r : typeof r.response === 'string' ? r.response : (r.response && typeof r.response === 'object') ? JSON.stringify(r.response) : (r.choices && r.choices[0] && r.choices[0].message && r.choices[0].message.content) || r.result || ''; return String(t).replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/^[\s\S]*?<\/think>/i, '').trim(); };
    const AI_MODELS = aiModels(env);
    const chat = async (sys, usr, max = 700) => {
      const inp = { messages: [{ role: 'system', content: sys }, { role: 'user', content: usr }], max_tokens: max, temperature: 0.4 };
      try { const t = aiText(await aiRun(AI_MODELS.text, { ...inp, chat_template_kwargs: { enable_thinking: false } })); if (t) return t; }
      catch (e) { if (e.code === 503 || !AI_MODELS.text2) throw e; }
      return aiText(await aiRun(AI_MODELS.text2, inp));   // yedek model
    };
    const m2m = async (text, src, tgt) => { if (!text.trim()) return ''; const r = await aiRun(AI_MODELS.translate, { text, source_lang: src, target_lang: tgt }); return String((r && (r.translated_text || r.response)) || '').trim(); };
    if (m === 'GET' && p === '/api/ai') return json(200, { on: AIOK && AIC.on, connected: AIOK, image: AIOK && AIC.on && AIC.image, translate: AIOK && AIC.on && AIC.translate, textDay: AIC.textDay, imageDay: AIC.imageDay, admin: isAdm, used: { text: await aiUsed('t'), image: await aiUsed('i') } });
    if (m === 'POST' && p === '/api/ai/brief') {
      await aiGate('t'); const b = await readBody(req, 20000), text = String(b.text || '').trim().slice(0, 1500); if (!text) throw fail(400, 'İstek metni boş');
      const out = await chat('Sen bir üniversite kurumsal iletişim asistanısın. Kullanıcının afiş/duyuru isteğinden alanları çıkar. YALNIZCA şu JSON nesnesini döndür, başka hiçbir şey yazma: {"title":"","sub":"","date":"","time":"","place":"","speakers":[],"org":""}. Kurallar: title kısa ve çarpıcı Türkçe başlık (en çok 8 kelime, metinde yoksa uygun bir başlık üret); sub tek cümlelik alt başlık; date "12 Mayıs 2027" biçiminde; time "14:00"; speakers unvanlarıyla en çok 4 kişi; bilinmeyen alanı boş bırak; uydurma tarih, yer veya kişi yazma.', text, 500);
      await aiCount('t'); let j = {}; const mm = out.match(/\{[\s\S]*\}/); try { j = JSON.parse(mm ? mm[0] : '{}'); } catch (e) { throw fail(502, 'Yapay zekâ yanıtı anlaşılamadı'); }
      const cl = (v, n) => String(v == null ? '' : v).replace(/[<>"`]/g, '').replace(/\s+/g, ' ').trim().slice(0, n);
      return json(200, { title: cl(j.title, 120), sub: cl(j.sub, 200), date: cl(j.date, 60), time: cl(j.time, 30), place: cl(j.place, 120), speakers: (Array.isArray(j.speakers) ? j.speakers : []).map(x => cl(x, 80)).filter(Boolean).slice(0, 4), org: cl(j.org, 120) });
    }
    if (m === 'POST' && p === '/api/ai/text') {
      const b = await readBody(req, 40000), op = String(b.op || ''), text = String(b.text || '').trim().slice(0, 4000);
      const OPS = { duzelt: 'Metindeki yazım, noktalama ve dil bilgisi hatalarını düzelt; anlamı ve üslubu değiştirme.', kisalt: 'Metni anlamını koruyarak yaklaşık yarı uzunluğa kısalt.', resmi: 'Metni bir üniversitenin resmî kurumsal diline uygun, saygılı ve akıcı biçimde yeniden yaz.', carpici: 'Metni sosyal medya için daha çarpıcı, enerjik ve akılda kalıcı yeniden yaz; abartma, emoji kullanma.', baslik: 'Bu metin için 3 farklı kısa ve çarpıcı Türkçe afiş başlığı öner. Her birini ayrı satıra yaz, açıklama ekleme.', slogan: 'Bu metin için 3 farklı kısa Türkçe slogan öner. Her birini ayrı satıra yaz, açıklama ekleme.', ingilizce: 'Metni doğal ve akıcı İngilizceye çevir.', aciklama: 'Bu afiş/duyuru için Instagram ve LinkedIn paylaşımına uygun, 2-3 cümlelik Türkçe açıklama metni ve sonunda 3-5 uygun hashtag yaz.' };
      if (!OPS[op]) throw fail(400, 'Geçersiz işlem'); if (!text) throw fail(400, 'Metin boş'); await aiGate('t');
      const multi = op === 'baslik' || op === 'slogan';
      const out = await chat('Sen Mardin Artuklu Üniversitesi kurumsal iletişim biriminin Türkçe metin editörüsün. ' + (multi ? 'Bu metin için 3 farklı öneri üret. ' : '') + OPS[op] + ' Yalnızca sonucu yaz; giriş cümlesi, tırnak veya açıklama ekleme.', text, 800);
      await aiCount('t');
      const list = multi ? out.split('\n').map(x => x.replace(/^\s*(?:\d+[.)]|[-*•])\s*/, '').replace(/^["“”'«»]+|["“”'«»]+$/g, '').replace(/\*\*/g, '').trim()).filter(Boolean).slice(0, 3) : [out.replace(/^["“”«»]+|["“”«»]+$/g, '').trim()];
      return json(200, { list });
    }
    if (m === 'POST' && p === '/api/ai/image') {
      await aiGate('i'); const b = await readBody(req, 20000), pr = String(b.prompt || '').trim().slice(0, 600); if (!pr) throw fail(400, 'Görsel tarifi boş');
      const STY = { foto: 'professional photograph, natural light, high detail', ilustrasyon: 'flat vector illustration, clean shapes, modern', suluboya: 'soft watercolor painting', minimal: 'minimalist abstract background, soft gradients, lots of empty space', geleneksel: 'traditional Anatolian and Mardin stone architecture motifs, ornamental' };
      let en = pr; try { if (/[çğıöşüÇĞİÖŞÜ]|\b(ve|bir|ile)\b/.test(pr)) en = (await m2m(pr, 'tr', 'en')) || pr; } catch (e) { if (e.code === 503) throw e; }
      const full = en + ', ' + (STY[b.style] || STY.foto) + ', no text, no letters, no watermark';
      const r = await aiRun(AI_MODELS.image, { prompt: full.slice(0, 2000), steps: 6 });
      await aiCount('i');
      const img = r && (r.image || (typeof r === 'string' ? r : '')); if (!img) throw fail(502, 'Görsel üretilemedi');
      const mime = img.startsWith('/9j/') ? 'image/jpeg' : 'image/png';
      return json(200, { src: 'data:' + mime + ';base64,' + img, prompt: en });
    }
    const TR_AI = !TR_URL && AIOK && AIC.on && AIC.translate;
    if (m === 'GET' && p === '/api/translate') return json(200, { enabled: !!TR_URL || TR_AI, engine: TR_URL ? 'libretranslate' : TR_AI ? 'workers-ai' : null });
    if (m === 'POST' && p === '/api/translate') {
      if (!TR_URL && !TR_AI) throw fail(404, 'Sunucuda çeviri hizmeti tanımlı değil');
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
        const rows = await all("SELECT k,n FROM counters WHERE k LIKE ?", 'ai:%:' + day), uids = new Set(); let tt = 0, ti = 0;
        rows.forEach(r => { const x = r.k.split(':'); uids.add(x[2]); if (x[1] === 'i') ti += r.n; else tt += r.n; });
        return json(200, { ...AIC, connected: AIOK, today: { text: tt, image: ti }, users: uids.size, models: AI_MODELS });
      }
      const b = await readBody(req, 20000), nx = { ...AIC };
      ['on', 'image', 'translate'].forEach(k => { if (b[k] !== undefined) nx[k] = !!b[k]; });
      ['textDay', 'imageDay'].forEach(k => { if (b[k] !== undefined) { const v = Math.round(+b[k]); if (Number.isFinite(v) && v >= 0) nx[k] = Math.min(v, k === 'textDay' ? 1000 : 200); } });
      await run("INSERT OR REPLACE INTO config(k,v) VALUES('ai',?)", JSON.stringify(nx));
      await audit(u.email, 'yapay zekâ ayarlarını değiştirdi', (nx.on ? 'açık' : 'kapalı') + ', görsel ' + (nx.image ? 'açık' : 'kapalı') + ', metin ' + nx.textDay + '/gün, görsel ' + nx.imageDay + '/gün');
      return json(200, { ok: true, ai: nx });
    }
    // --- Kurumsal şablonlar: yönetici yayınlar, tüm üyeler görür ve kopyasını açar ---
    if (m === 'GET' && p === '/api/ktpl') return json(200, await all('SELECT id,name,cat,thumb,w,h,ts,sort FROM ktpl ORDER BY sort DESC, ts DESC'));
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
    // --- Kişisel kayıtlar: yalnızca sahibi görür (gövde R2'de) ---
    if (m === 'GET' && p === '/api/items') return json(200, await all('SELECT kind,id,name,updated FROM items WHERE user_id=?', u.id));
    if ((r = p.match(/^\/api\/items\/([ptu])\/([\w.~:@+-]{1,200})$/))) {
      const [, kind, id] = r;
      if (m === 'GET') { const x = await one('SELECT 1 AS x FROM items WHERE user_id=? AND kind=? AND id=?', u.id, kind, id); const o = x && await R2.get(itemKey(u.id, kind, id)); if (!o) throw fail(404, 'Bulunamadı'); return raw(cleanJson(await o.text())); }
      if (m !== 'GET' && ST.maintenance && u.role !== 'admin') throw DOWN(ST);
      if (m === 'PUT') {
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
    if (m === 'GET' && p === '/api/stock') return json(200, (await all('SELECT id,cat,name,thumb,file,ts FROM stock ORDER BY ts DESC')).map(x => ({ id: x.id, cat: x.cat, name: x.name, thumb: x.thumb, ts: x.ts, url: '/uploads/' + x.file })));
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
          signup: ST.signup, announce: ST.announce, annLevel: ST.annLevel, maintenance: ST.maintenance, domains: ST.domains, quotaMB: ST.quotaMB, mail: MAIL, translate: !!TR_URL, runtime: 'cloudflare', version: APP_VERSION });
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
          annLevel: ['info', 'warn', 'ok'].includes(b.annLevel) ? b.annLevel : ST.annLevel, domains: b.domains === undefined ? ST.domains : cleanDomains(b.domains), maintenance: b.maintenance === undefined ? ST.maintenance : !!b.maintenance, mmsg: b.mmsg === undefined ? ST.mmsg : String(b.mmsg).slice(0, 300) };
        const ch = Object.keys(nx).filter(k => JSON.stringify(nx[k]) !== JSON.stringify(ST[k])), AD = { signup: 'üyelik ' + (nx.signup ? 'açık' : 'kapalı'), quotaMB: 'kota ' + nx.quotaMB + ' MB', announce: 'duyuru', annLevel: 'duyuru türü', domains: 'izinli alanlar: ' + (nx.domains.join(', ') || 'hepsi'), maintenance: 'bakım modu ' + (nx.maintenance ? 'açık' : 'kapalı'), mmsg: 'bakım mesajı' };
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
      }
    }
    throw fail(404, 'Bulunamadı');
  }
  /* HTML sayfaları: statik dosya deposundan; ETag/304 ve sıkıştırmayı Cloudflare yapar */
  async function page(file) {
    const r = await asset(file, true), x = new Response(r.body, r);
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
const APP_VERSION = '1.4.0-mau';
// Workers AI modelleri (ücretsiz planda kullanılabilir; wrangler.jsonc › vars ile değiştirilebilir). Metin modeli çok dilli Gemma 4; yanıt vermezse yedek model denenir.
const AI_DEF = { text: '@cf/google/gemma-4-26b-a4b-it', text2: '@cf/meta/llama-3.3-70b-instruct-fp8-fast', image: '@cf/black-forest-labs/flux-1-schnell', translate: '@cf/meta/m2m100-1.2b' };
const aiModels = env => ({ text: env.AI_TEXT_MODEL || AI_DEF.text, text2: env.AI_TEXT_MODEL2 || AI_DEF.text2, image: env.AI_IMAGE_MODEL || AI_DEF.image, translate: env.AI_TRANSLATE_MODEL || AI_DEF.translate });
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
const LIBS = new Set(['pdf-lib.min.js', 'jszip.min.js', 'pdfjs.classic.js', 'pdf.worker.mjs', 'pptxgen.bundle.js', 'icons-fallback.js']);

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
