// Cloudflare Workers sürümüne özel sistem testleri (yerel taklit ortamında: tools/devshim.mjs)
const { spawn } = require('child_process');
const fs = require('fs'), net = require('net');
const { DatabaseSync } = require('node:sqlite');
const res = []; const ok = (n, c, x) => { res.push([c ? 'GEÇTİ' : 'KALDI', n]); console.log(c ? 'GEÇTİ' : 'KALDI', n, c ? '' : '→ ' + String(x === undefined ? '' : x).slice(0, 300)); };
const SHIM = '/home/claude/w/madi-cf/tools/devshim.mjs';
const sleep = ms => new Promise(r => setTimeout(r, ms));
function start(port, dir, env = {}) {
  const pr = spawn('node', ['--disable-warning=ExperimentalWarning', SHIM], { env: { ...process.env, PORT: String(port), DATA_DIR: dir, ADMIN_EMAIL: 'admin@test.com', ADMIN_PASSWORD: 'Admin12345', ALLOWED_DOMAINS: '', ...env }, cwd: '/home/claude/w/madi-cf' });
  let out = ''; pr.stdout.on('data', d => out += d); pr.stderr.on('data', d => out += d); pr.getOut = () => out; return pr;
}
const stop = s => new Promise(r => { s.on('exit', r); s.kill('SIGTERM'); });
async function wait(port) { for (let i = 0; i < 60; i++) { try { const r = await fetch(`http://127.0.0.1:${port}/api/me`); if (r.ok) return true; } catch (e) { } await sleep(150); } return false; }
const H = { 'content-type': 'application/json', 'x-requested-with': 'studyo' };
const call = (port, m, p, b, ck, extra = {}) => fetch(`http://127.0.0.1:${port}${p}`, { method: m, headers: { ...H, ...(ck ? { cookie: ck } : {}), ...extra }, body: b ? JSON.stringify(b) : undefined, redirect: 'manual' });
const cookieOf = r => (r.headers.getSetCookie()[0] || '').split(';')[0];
(async () => {
  /* 1) Hız sınırı (D1'de) */
  const dirA = fs.mkdtempSync('/tmp/cfA-'); let s = start(3311, dirA, { SHIM_TRUST_XFF: '1' }); ok('Workers sürümü açılıyor', await wait(3311), s.getOut());
  let r = await call(3311, 'POST', '/api/register', { email: 'u1@t.com', name: 'Ali Veli', password: 'Parola12345' }); ok('kayıt', r.status === 200);
  const codes = []; for (let i = 0; i < 12; i++) { r = await call(3311, 'POST', '/api/login', { email: 'u1@t.com', password: 'yanlis' + i }); codes.push(r.status); }
  ok('10 hatalı denemeden sonra aynı hesap için 429', codes.slice(0, 10).every(c => c === 401) && codes[10] === 429 && codes[11] === 429, codes.join(','));
  r = await call(3311, 'POST', '/api/login', { email: 'u1@t.com', password: 'Parola12345' }); ok('kilit sırasında doğru şifre de 429', r.status === 429, r.status);
  r = await call(3311, 'POST', '/api/register', { email: 'u2@t.com', name: 'Ayşe Demir', password: 'Parola12345' }); const ck2 = cookieOf(r);
  r = await call(3311, 'POST', '/api/login', { email: 'u2@t.com', password: 'Parola12345' }); ok('başka hesap aynı adresten etkilenmez', r.status === 200, r.status);
  const c100 = []; for (let i = 0; i < 110; i++) { r = await call(3311, 'POST', '/api/login', { email: `x${i}@t.com`, password: 'yanlis' }); c100.push(r.status); }
  ok('farklı hesaplara 100 hatalı denemeden sonra adres bloklanır', c100.slice(0, 85).every(c => c === 401) && c100[109] === 429, c100.slice(80).join(','));
  const rc = []; for (let i = 0; i < 45; i++) { r = await call(3311, 'POST', '/api/register', { email: `reg${i}@t.com`, name: 'Kayıt ' + i, password: 'Parola12345' }); rc.push(r.status); }
  ok('kayıt: 40 deneme/10 dk sonra 429', rc.filter(c => c === 200).length <= 40 && rc[44] === 429, rc.join(','));
  /* 2) Büyük tasarım: D1 satır sınırı (2 MB) aşılır ama R2'de saklanır */
  const big = { name: 'Büyük', updated: Date.now(), d: { els: [{ id: 'i', type: 'image', src: 'data:image/png;base64,' + 'A'.repeat(8 * 1048576) }] } };
  r = await call(3311, 'PUT', '/api/items/p/buyuk', big, ck2); ok('8 MB\'lık proje kaydedildi (D1 2 MB sınırına takılmadan, R2)', r.status === 200, r.status + ' ' + (await r.text()).slice(0, 200));
  r = await call(3311, 'GET', '/api/items/p/buyuk', null, ck2); const bj = r.status === 200 ? await r.json() : null; ok('8 MB proje geri okundu, içerik bozulmadı', bj && bj.d.els[0].src.length === big.d.els[0].src.length, r.status);
  r = await call(3311, 'GET', '/api/items', null, ck2); ok('proje listesi D1\'den (gövde yok, ad var)', r.status === 200 && (await r.json()).some(x => x.id === 'buyuk' && x.name === 'Büyük'));
  /* 3) Kalıcılık: yeniden başlat */
  const t0 = Date.now(); const code = await stop(s); ok('SIGTERM ile kapanış', code === 0 && Date.now() - t0 < 7000, code);
  s = start(3311, dirA, { SHIM_TRUST_XFF: '1' }); ok('yeniden açıldı', await wait(3311));
  r = await call(3311, 'GET', '/api/items/p/buyuk', null, ck2); ok('yeniden başlatmadan sonra oturum geçerli ve proje duruyor', r.status === 200, r.status);
  r = await call(3311, 'POST', '/api/login', { email: 'admin@test.com', password: 'Admin12345' }, null, { 'x-forwarded-for': '10.7.7.7' }); const adm = cookieOf(r); ok('yönetici duruyor (PBKDF2 şifre doğrulama)', r.status === 200, r.status);
  r = await call(3311, 'POST', '/api/login', { email: 'u1@t.com', password: 'Parola12345' }); ok('hız sınırı yeniden başlatmada SIFIRLANMAZ (D1\'de, tüm kopyalar ortak)', r.status === 429, r.status);
  /* 4) Kota (R2 boyutu D1'de sayılır) */
  r = await call(3311, 'PATCH', '/api/admin/users/' + (await (await call(3311, 'GET', '/api/admin/users', null, adm)).json()).find(x => x.email === 'u2@t.com').id, { quota_mb: 5 }, adm); ok('yönetici kota atadı (5 MB)', r.status === 200);
  r = await call(3311, 'PUT', '/api/items/p/ikinci', { name: 'x', d: { s: 'B'.repeat(1048576) } }, ck2); ok('kota aşımı 413 (8 MB + 1 MB > 5 MB)', r.status === 413, r.status);
  /* 5) Stok görsel: R2'ye yazılır, /uploads ile sunulur, silinince R2'den de gider */
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  r = await call(3311, 'POST', '/api/stock', { data: 'data:image/png;base64,' + png, name: 'Nokta', cat: 'Genel' }, adm); const sid = r.status === 200 ? (await r.json()).id : null; ok('stok görsel eklendi', !!sid, r.status);
  r = await call(3311, 'GET', '/api/stock', null, adm); const st = (await r.json()).find(x => x.id === sid);
  r = await fetch('http://127.0.0.1:3311' + st.url); const pb = Buffer.from(await r.arrayBuffer()); ok('görsel /uploads adresinden PNG olarak geliyor, kalıcı önbellek', r.status === 200 && r.headers.get('content-type') === 'image/png' && pb.slice(1, 4).toString() === 'PNG' && /immutable/.test(r.headers.get('cache-control')), r.status);
  r = await call(3311, 'GET', '/api/admin/backup', null, adm); const bk = await r.json();
  ok('yedek: tablolar + 8 MB proje + stok görsel (base64) tek JSON', bk.madi_backup === 1 && bk.tables.users.length >= 40 && bk.files['items/' + bk.tables.users.find(x => x.email === 'u2@t.com').id + '/p/buyuk'].length > 8e6 && Object.entries(bk.files).some(([k, v]) => k.startsWith('uploads/') && v.startsWith('base64:iVBOR')), Object.keys(bk.files || {}).join(','));
  ok('yedekte şifreler yalnız PBKDF2 özeti olarak', bk.tables.users.every(u => /^p2\$100000\$[0-9a-f]{64}$/.test(u.hash)));
  r = await call(3311, 'DELETE', '/api/stock/' + sid, null, adm); r = await fetch('http://127.0.0.1:3311' + st.url); ok('stok silinince dosya da gider (404)', r.status === 404, r.status);
  /* 6) Üye silinince R2'deki tasarımları da silinir */
  const u2id = bk.tables.users.find(x => x.email === 'u2@t.com').id;
  r = await call(3311, 'DELETE', '/api/admin/users/' + u2id, null, adm); await sleep(400);
  ok('üye silindi, R2\'deki projeleri de temizlendi', r.status === 200 && !fs.readdirSync(dirA + '/r2').some(f => decodeURIComponent(f).startsWith('items/' + u2id + '/')), fs.readdirSync(dirA + '/r2').join(','));
  /* 7) Günlük zamanlanmış temizlik */
  { const d = new DatabaseSync(dirA + '/d1.sqlite'); d.exec("UPDATE sessions SET expires=1 WHERE user_id IN (SELECT id FROM users WHERE email='reg0@t.com')"); const n0 = d.prepare('SELECT COUNT(*) n FROM sessions WHERE expires=1').get().n; d.close();
    r = await fetch('http://127.0.0.1:3311/__scheduled'); const d2 = new DatabaseSync(dirA + '/d1.sqlite'); const n1 = d2.prepare('SELECT COUNT(*) n FROM sessions WHERE expires=1').get().n, t1 = d2.prepare('SELECT COUNT(*) n FROM tries').get().n; d2.close();
    ok('zamanlanmış görev süresi dolmuş oturumları siler', n0 > 0 && n1 === 0 && r.status === 200, n0 + '→' + n1); }
  /* 8) Statik dosyalar, ETag/304, gzip, HEAD, /pdf, /lib izin listesi */
  r = await fetch('http://127.0.0.1:3311/', { headers: { 'accept-encoding': 'gzip' } }); const et = r.headers.get('etag'); await r.arrayBuffer();
  ok('ana sayfa: no-cache + ETag + güvenlik başlıkları', r.status === 200 && et && r.headers.get('cache-control') === 'no-cache' && r.headers.get('x-frame-options') === 'SAMEORIGIN' && /text\/html/.test(r.headers.get('content-type')), [r.status, et, r.headers.get('cache-control')]);
  r = await fetch('http://127.0.0.1:3311/', { headers: { 'if-none-match': et } }); ok('tekrar ziyarette 304 (10 MB yeniden inmez)', r.status === 304, r.status);
  r = await fetch('http://127.0.0.1:3311/', { method: 'HEAD' }); ok('HEAD / → 200, gövdesiz', r.status === 200 && (await r.text()) === '');
  r = await fetch('http://127.0.0.1:3311/pdf', { redirect: 'manual' }); ok('/pdf girişsiz → ana sayfaya yönlendirme', r.status === 302 && r.headers.get('location') === '/', r.status);
  r = await fetch('http://127.0.0.1:3311/pdf', { headers: { cookie: adm } }); ok('/pdf girişli → PDF Araçları sayfası', r.status === 200 && /<html/i.test((await r.text()).slice(0, 400)));
  r = await fetch('http://127.0.0.1:3311/pdf.html'); ok('pdf.html doğrudan erişilemez (giriş denetimi atlanamaz)', r.status === 404, r.status);
  r = await fetch('http://127.0.0.1:3311/lib/pdf.mjs'); ok('/lib izin listesi dışındaki dosya 404', r.status === 404, r.status);
  r = await fetch('http://127.0.0.1:3311/lib/jszip.min.js'); ok('/lib/jszip.min.js → JavaScript, 7 gün önbellek', r.status === 200 && /javascript/.test(r.headers.get('content-type')) && /604800/.test(r.headers.get('cache-control')) && (await r.text()).length > 50000);
  r = await fetch('http://127.0.0.1:3311/../server.js'); ok('yol dışına çıkma denemesi 404', r.status === 404, r.status);
  await stop(s);
  /* 9) Çerez bayrakları (Cloudflare'de site https'tir) */
  s = start(3312, fs.mkdtempSync('/tmp/cfB-')); await wait(3312);
  r = await call(3312, 'POST', '/api/register', { email: 'c1@t.com', name: 'Cem Can', password: 'Parola12345' }, null, { 'x-forwarded-proto': 'https' }); ok('https adreste oturum çerezi Secure + HttpOnly + SameSite=Lax', /; Secure/.test(r.headers.getSetCookie()[0]) && /HttpOnly/.test(r.headers.getSetCookie()[0]) && /SameSite=Lax/.test(r.headers.getSetCookie()[0]), r.headers.getSetCookie()[0]);
  r = await call(3312, 'POST', '/api/register', { email: 'c2@t.com', name: 'Cem Can', password: 'Parola12345' }); ok('yerel http (wrangler dev) → Secure yok', !/; Secure/.test(r.headers.getSetCookie()[0]));
  r = await fetch('http://127.0.0.1:3312/api/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }); ok('CSRF başlığı olmadan yazma isteği 403', r.status === 403, r.status);
  await stop(s);
  /* 10) İstemci adresi: Cloudflare'in CF-Connecting-IP başlığı (istemci taklit edemez) */
  s = start(3313, fs.mkdtempSync('/tmp/cfC-'), { SHIM_TRUST_XFF: '1' }); await wait(3313);
  await call(3313, 'POST', '/api/register', { email: 'p1@t.com', name: 'Pelin Pek', password: 'Parola12345' });
  for (let i = 0; i < 11; i++) await call(3313, 'POST', '/api/login', { email: 'p1@t.com', password: 'yanlis' }, null, { 'x-forwarded-for': '10.0.0.1' });
  r = await call(3313, 'POST', '/api/login', { email: 'p1@t.com', password: 'Parola12345' }, null, { 'x-forwarded-for': '10.0.0.1' }); ok('engellenen istemci adresi 429', r.status === 429, r.status);
  r = await call(3313, 'POST', '/api/login', { email: 'p1@t.com', password: 'Parola12345' }, null, { 'x-forwarded-for': '10.0.0.2' }); ok('başka istemci adresi etkilenmez', r.status === 200, r.status);
  r = await call(3313, 'POST', '/api/login', { email: 'p1@t.com', password: 'Parola12345' }, null, { 'x-forwarded-for': '10.0.0.1', 'cf-connecting-ip': '9.9.9.9' }); ok('istemcinin gönderdiği CF-Connecting-IP yok sayılır (kilit atlatılamaz)', r.status === 429, r.status);
  await stop(s);
  /* 11) ADMIN_PASSWORD gizli değeri yoksa yönetici oluşturulmaz (rastgele şifre günlüğe yazılmaz) */
  s = start(3314, fs.mkdtempSync('/tmp/cfD-'), { ADMIN_PASSWORD: '' }); await wait(3314);
  r = await call(3314, 'POST', '/api/login', { email: 'admin@test.com', password: 'Admin12345' }); ok('ADMIN_PASSWORD yoksa yönetici hesabı yok, uygulama yine açılır', r.status === 401 && !/Şifre\s*:/.test(s.getOut()), r.status);
  r = await call(3314, 'POST', '/api/register', { email: 'baska@t.com', name: 'Başka Kişi', password: 'Parola12345' }); ok('ilk kurulum: başka e-postayla kayıt olan yönetici olmaz', r.status === 200 && (await r.json()).user.role === 'user');
  r = await call(3314, 'POST', '/api/register', { email: 'ADMIN@test.com', name: 'Yönetici Kişi', password: 'KendiSifrem99' }); ok('ilk kurulum: ADMIN_EMAIL ile kayıt olan hesap yönetici olur (şifreyi kendisi seçer)', r.status === 200 && (await r.json()).user.role === 'admin');
  const ack = cookieOf(r); r = await call(3314, 'GET', '/api/admin/overview', null, ack); ok('ilk yönetici panele erişir', r.status === 200, r.status);
  r = await call(3314, 'PATCH', '/api/admin/users/' + (await (await call(3314, 'GET', '/api/admin/users', null, ack)).json()).find(x => x.email === 'admin@test.com').id, { email: 'eski@test.com' }, ack);
  r = await call(3314, 'POST', '/api/register', { email: 'admin@test.com', name: 'Saldırgan', password: 'Parola12345' }); ok('yönetici varken ADMIN_EMAIL ile yeni kayıt yönetici olamaz', r.status === 200 && (await r.json()).user.role === 'user');
  await stop(s);
  /* 12) E-posta: Cloudflare TCP soketleriyle SMTP (sahte SMTP sunucusuna) */
  const mails = []; const smtp = net.createServer(c => { let data = false, buf = ''; c.write('220 sahte ESMTP\r\n'); c.on('data', d => { buf += d; let i; while ((i = buf.indexOf('\r\n')) >= 0) { const line = buf.slice(0, i); buf = buf.slice(i + 2); if (data) { if (line === '.') { data = false; c.write('250 tamam\r\n'); } else mails[mails.length - 1].push(line); continue; } const u = line.toUpperCase(); if (u.startsWith('EHLO')) c.write('250-sahte\r\n250 AUTH LOGIN\r\n'); else if (u === 'AUTH LOGIN') c.write('334 VXNlcm5hbWU6\r\n'); else if (/^[A-Za-z0-9+/=]+$/.test(line) && mails.auth !== 2) { mails.auth = (mails.auth || 0) + 1; c.write(mails.auth === 1 ? '334 UGFzc3dvcmQ6\r\n' : '235 ok\r\n'); } else if (u.startsWith('MAIL') || u.startsWith('RCPT')) c.write('250 ok\r\n'); else if (u === 'DATA') { data = true; mails.push([]); c.write('354 go\r\n'); } else if (u === 'QUIT') { c.write('221 bye\r\n'); c.end(); } } }); });
  await new Promise(rr => smtp.listen(2525, rr));
  s = start(3315, fs.mkdtempSync('/tmp/cfE-'), { SMTP_HOST: '127.0.0.1', SMTP_PORT: '2525', SMTP_TLS: 'none', SMTP_USER: 'madi@test.com', SMTP_PASS: 'x', SMTP_FROM: 'madi@test.com', BASE_URL: 'https://madi.example.edu.tr' }); await wait(3315);
  await call(3315, 'POST', '/api/register', { email: 'm1@t.com', name: 'Mail Kişi', password: 'Parola12345' });
  r = await call(3315, 'POST', '/api/forgot', { email: 'm1@t.com' }); const fj = await r.json(); for (let i = 0; i < 30 && !mails.length; i++) await sleep(100); await sleep(200);
  const body = mails[0] ? Buffer.from(mails[0].slice(mails[0].indexOf('') + 1).join(''), 'base64').toString() : '';
  ok('şifremi unuttum: e-posta SMTP ile gitti, bağlantı BASE_URL ile', fj.mail === true && /https:\/\/madi\.example\.edu\.tr\/#reset=[0-9a-f]{64}/.test(body) && mails[0].some(l => /^Subject: =\?UTF-8\?B\?/.test(l)), body.slice(0, 200) || s.getOut().slice(-300));
  const tok = (body.match(/#reset=([0-9a-f]{64})/) || [])[1];
  r = await call(3315, 'POST', '/api/reset', { token: tok, password: 'YeniParola99' }); ok('e-postadaki bağlantıyla şifre sıfırlandı', r.status === 200, r.status);
  r = await call(3315, 'POST', '/api/login', { email: 'm1@t.com', password: 'YeniParola99' }); ok('yeni şifreyle giriş', r.status === 200, r.status);
  r = await call(3315, 'POST', '/api/reset', { token: tok, password: 'BaskaParola9' }); ok('aynı bağlantı ikinci kez kullanılamaz', r.status === 400, r.status);
  await stop(s); smtp.close();
  const f = res.filter(x => x[0] === 'KALDI'); console.log(`\nSİSTEM ÖZET: ${res.length - f.length}/${res.length} geçti, ${f.length} kaldı`); process.exit(f.length ? 1 : 0);
})().catch(e => { console.error('TEST HATASI', e); process.exit(1); });
