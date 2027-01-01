// Kuruma özel sürüm (Mardin Artuklu Üniversitesi) sunucu testleri — yerel Workers taklidinde (tools/devshim.mjs)
const { spawn } = require('child_process');
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), SHIM = path.join(ROOT, 'tools/devshim.mjs');
const res = []; const ok = (n, c, x) => { res.push(c); console.log(c ? 'GEÇTİ' : 'KALDI', n, c ? '' : '→ ' + String(x === undefined ? '' : x).slice(0, 300)); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PORT = 3341, H = { 'content-type': 'application/json', 'x-requested-with': 'studyo' };
const call = (m, p, b, ck) => fetch(`http://127.0.0.1:${PORT}${p}`, { method: m, headers: { ...H, ...(ck ? { cookie: ck } : {}) }, body: b ? JSON.stringify(b) : undefined, redirect: 'manual' });
const cookieOf = r => (r.headers.getSetCookie()[0] || '').split(';')[0];
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
(async () => {
  const dir = fs.mkdtempSync('/tmp/cfK-');
  const s = spawn('node', ['--disable-warning=ExperimentalWarning', SHIM], { env: { ...process.env, PORT: String(PORT), DATA_DIR: dir, ADMIN_EMAIL: 'yonetici@ornek.com' }, cwd: ROOT });
  let out = ''; s.stdout.on('data', d => out += d); s.stderr.on('data', d => out += d);
  for (let i = 0; i < 60; i++) { try { await fetch(`http://127.0.0.1:${PORT}/api/me`); break; } catch (e) { await sleep(200); } }
  try {
    let r = await call('GET', '/api/org'), o = await r.json();
    ok('kurum profili herkese açık, varsayılan MAÜ', r.status === 200 && o.name === 'Mardin Artuklu Üniversitesi' && o.short === 'MAÜ' && o.lock === true && o.palette.length === 6, JSON.stringify(o));
    ok('kurum profili istisna listesini dışarı vermez', !('exceptions' in o));
    r = await call('GET', '/api/me'); o = await r.json(); ok('varsayılan izinli alan artuklu.edu.tr', JSON.stringify(o.domains) === '["artuklu.edu.tr"]', JSON.stringify(o.domains));
    r = await call('POST', '/api/register', { email: 'dis@gmail.com', name: 'Dış Kişi', password: 'Parola12345' }); ok('kurum dışı e-postayla kayıt reddedilir (403)', r.status === 403, r.status);
    r = await call('POST', '/api/register', { email: 'hoca@artuklu.edu.tr', name: 'Akademisyen', password: 'Parola12345' }); const ckU = cookieOf(r); ok('@artuklu.edu.tr ile kayıt olur', r.status === 200, r.status);
    r = await call('POST', '/api/register', { email: 'ogr1@ogr.artuklu.edu.tr', name: 'Öğrenci', password: 'Parola12345' }); ok('öğrenci alt alan adıyla (@ogr.artuklu.edu.tr) kayıt olur', r.status === 200, r.status);
    r = await call('POST', '/api/register', { email: 'x@artuklu.edu.tr.kotu.com', name: 'Sahte', password: 'Parola12345' }); ok('benzer görünen sahte alan reddedilir', r.status === 403, r.status);
    r = await call('POST', '/api/register', { email: 'yonetici@ornek.com', name: 'Yonetici', password: 'Parola12345' }); const ckA = cookieOf(r), ja = await r.json();
    ok('ilk yönetici (ADMIN_EMAIL, gmail) alan kuralından muaf ve yönetici olur', r.status === 200 && ja.user.role === 'admin', JSON.stringify(ja));
    r = await call('GET', '/api/admin/org', null, ckU); ok('üye kurum ayarlarını okuyamaz', r.status === 403, r.status);
    r = await call('PUT', '/api/admin/org', { lock: false }, ckU); ok('üye kurum ayarlarını değiştiremez', r.status === 403, r.status);
    r = await call('PUT', '/api/admin/org', { name: 'Mardin Artuklu Üniversitesi <b>', palette: [{ n: 'Lacivert', c: '#0B2D66' }, { n: 'x', c: 'kırmızı' }, '#7a1631', { n: 'tekrar', c: '#0b2d66' }], fonts: ['Montserrat', 'Bad<font>', 'Poppins'], exceptions: 'misafir@gmail.com, gecersiz', logoData: PNG }, ckA);
    o = await r.json(); ok('yönetici kurum ayarlarını kaydeder; değerler temizlenir', r.status === 200 && o.org.name === 'Mardin Artuklu Üniversitesi b' && o.org.palette.length === 2 && o.org.palette[0].c === '#0b2d66' && o.org.fonts.join() === 'Montserrat,Poppins' && o.org.exceptions.join() === 'misafir@gmail.com' && o.org.logo > 0, JSON.stringify(o).slice(0, 300));
    r = await fetch(`http://127.0.0.1:${PORT}/org-logo`); const buf = Buffer.from(await r.arrayBuffer());
    ok('kurum logosu /org-logo adresinden sunulur (PNG, CSP ile)', r.status === 200 && r.headers.get('content-type') === 'image/png' && buf[1] === 0x50 && /default-src 'none'/.test(r.headers.get('content-security-policy') || ''), r.status);
    r = await call('PUT', '/api/admin/org', { logoData: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=' }, ckA); ok('SVG logo reddedilir (betik riski)', r.status === 400, r.status);
    r = await call('POST', '/api/register', { email: 'misafir@gmail.com', name: 'Misafir', password: 'Parola12345' }); ok('istisna listesindeki e-posta kayıt olabilir', r.status === 200, r.status);
    r = await call('PUT', '/api/admin/org', { logoData: '' }, ckA); o = await r.json(); r = await fetch(`http://127.0.0.1:${PORT}/org-logo`); ok('logo kaldırılır', o.org.logo === 0 && r.status === 404, r.status);
    r = await call('PUT', '/api/admin/org', { lock: false, lockLogo: false }, ckA); o = await (await call('GET', '/api/org')).json(); ok('marka kilidi kapatılabilir', o.lock === false && o.lockLogo === false && o.fonts.join() === 'Montserrat,Poppins');
    /* kurumsal şablonlar */
    const id = 'k0123456789abcdef', tpl = { name: 'Rektörlük Duyurusu', cat: 'Duyuru', w: 1080, h: 1350, thumb: PNG, d: { els: [{ id: 'a', type: 'text', text: 'Merhaba' }, { id: 'b', type: 'photo', src: 'javascript:alert(1)' }], bg: '#fff' } };
    r = await call('PUT', '/api/ktpl/' + id, tpl, ckU); ok('üye kurumsal şablon yayınlayamaz', r.status === 403, r.status);
    r = await call('PUT', '/api/ktpl/' + id, tpl, ckA); ok('yönetici kurumsal şablon yayınlar', r.status === 200, r.status);
    r = await call('GET', '/api/ktpl', null, ckU); let L = await r.json(); ok('üye kurumsal şablon listesini görür', r.status === 200 && L.length === 1 && L[0].name === 'Rektörlük Duyurusu' && L[0].w === 1080 && /^\/api\/ktpl\/k0123456789abcdef\/thumb\?v=\d+$/.test(L[0].thumb) && (await (await fetch('http://127.0.0.1:' + PORT + L[0].thumb)).arrayBuffer()).byteLength > 20, JSON.stringify(L).slice(0, 200));
    r = await call('GET', '/api/ktpl'); ok('misafir kurumsal şablonları kullanabilir (giriş zorunlu değilken)', r.status === 200, r.status);
    const ckA2 = ckA; await call('PUT', '/api/admin/settings', { guest: false }, ckA2); r = await call('GET', '/api/ktpl'); ok('giriş zorunluyken giriş yapmamış kişi kurumsal şablonları göremez', r.status === 401, r.status); await call('PUT', '/api/admin/settings', { guest: true }, ckA2);
    r = await call('GET', '/api/ktpl/' + id, null, ckU); let d = await r.json(); ok('şablon gövdesi okunur, tehlikeli adres temizlenir', d.d.els.length === 2 && d.d.els[0].text === 'Merhaba' && !('src' in d.d.els[1]), JSON.stringify(d));
    r = await call('PATCH', '/api/ktpl/' + id, { name: 'Rektörlük Duyurusu (yeni)', sort: 5 }, ckA); L = await (await call('GET', '/api/ktpl', null, ckU)).json(); ok('yönetici şablon adını ve sırasını düzenler', L[0].name === 'Rektörlük Duyurusu (yeni)' && L[0].sort === 5);
    r = await call('GET', '/api/ktpl/kzzzz', null, ckU); ok('geçersiz şablon kimliği 404', r.status === 404, r.status);
    r = await call('GET', '/api/admin/backup', null, ckA); const bk = await r.json(); ok('yedek kurumsal şablonları ve kurum profilini içerir', bk.tables.ktpl.length === 1 && Object.keys(bk.files).some(k => k.startsWith('ktpl/')) && bk.tables.config.some(c => c.k === 'org'));
    r = await call('DELETE', '/api/ktpl/' + id, null, ckA); L = await (await call('GET', '/api/ktpl', null, ckU)).json(); r = await call('GET', '/api/ktpl/' + id, null, ckU); ok('yönetici kurumsal şablonu kaldırır', L.length === 0 && r.status === 404);
    r = await call('GET', '/api/admin/audit', null, ckA); const au = JSON.stringify(await r.json()); ok('işlem kaydına kurum ve şablon işlemleri düşer', /kurum ve marka ayarlarını değiştirdi/.test(au) && /kurumsal şablon yayınladı/.test(au) && /kurumsal şablonu kaldırdı/.test(au), au.slice(0, 200));
  } catch (e) { ok('TEST HATASI', false, e.stack); console.log(out.slice(-2000)); }
  s.kill('SIGTERM');
  const n = res.filter(Boolean).length; console.log(`KURUM ÖZET: ${n}/${res.length} geçti, ${res.length - n} kaldı`); process.exit(n === res.length ? 0 : 1);
})();
