// Giriş yapmadan (misafir) kullanım ve yöneticinin "giriş zorunlu" ayarı. Kullanım: node tools/test_guest.js
const { chromium } = require('playwright'); const { spawn } = require('child_process'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), PORT = 3385, U = `http://127.0.0.1:${PORT}`;
const res = []; const ok = (n, c, x) => { res.push(c); console.log(c ? 'GEÇTİ' : 'KALDI', n, c ? '' : '→ ' + String(x === undefined ? '' : x).slice(0, 400)); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const H = { 'content-type': 'application/json', 'x-requested-with': 'studyo' };
(async () => {
  const dir = fs.mkdtempSync('/tmp/cfG-');
  const srv = spawn('node', ['--disable-warning=ExperimentalWarning', path.join(ROOT, 'tools/devshim.mjs')], { cwd: ROOT, env: { ...process.env, PORT: String(PORT), DATA_DIR: dir, ADMIN_EMAIL: 'admin@test.com', ADMIN_PASSWORD: 'Test12345!', FAKE_AI: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let slog = ''; srv.stdout.on('data', d => slog += d); srv.stderr.on('data', d => slog += d);
  for (let i = 0; i < 60; i++) { try { await fetch(U + '/api/me'); break; } catch (e) { await sleep(200); } }
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }); const errs = [];
  try {
    // sunucu: misafir kuralları
    const me = await (await fetch(U + '/api/me')).json();
    ok('varsayılan: giriş zorunlu değil (guest: true)', me.guest === true && me.user === null, JSON.stringify(me).slice(0, 200));
    const ed = await fetch(U + '/api/ai/suggest', { method: 'POST', headers: H, body: JSON.stringify({ ctx: 'konferans afişi', els: [] }) });
    ok('misafir yapay zekâ önerilerini kullanabilir', ed.status === 200, ed.status + ' ' + (await ed.text()).slice(0, 200));
    const tp = await fetch(U + '/api/tpl'); ok('misafir ortak şablonları okuyabilir', tp.status === 200, tp.status);
    const it = await fetch(U + '/api/items/p/x1', { method: 'PUT', headers: H, body: JSON.stringify({ id: 'x1', name: 'a' }) });
    ok('misafir sunucuya kayıt yazamaz (401)', it.status === 401, it.status);
    const co = await fetch(U + '/api/collab', { method: 'POST', headers: H, body: '{}' }); ok('canlı birlikte düzenleme giriş ister (401)', co.status === 401, co.status);
    const ad = await fetch(U + '/api/admin/overview'); ok('yönetim uçları misafire kapalı', ad.status === 401 || ad.status === 403, ad.status);
    // yönetici bir kurumsal (premium) şablon yayınlar → misafir görmeli
    const lg = await fetch(U + '/api/login', { method: 'POST', headers: H, body: JSON.stringify({ email: 'admin@test.com', password: 'Test12345!' }) }); const ck = (lg.headers.get('set-cookie') || '').split(';')[0];
    const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    const pk = await fetch(U + '/api/ktpl/k0123456789abcdef', { method: 'PUT', headers: { ...H, cookie: ck }, body: JSON.stringify({ name: 'Misafir Görsün Şablonu', cat: 'Duyuru', w: 1080, h: 1350, thumb: PNG, d: { els: [{ id: 'a', type: 'text', text: 'Merhaba' }], bg: '#fff' } }) });
    ok('yönetici kurumsal şablon yayınladı', pk.status === 200, pk.status);
    const kl = await (await fetch(U + '/api/ktpl')).json(); ok('misafir kurumsal şablon listesini alır', Array.isArray(kl) && kl.length === 1, JSON.stringify(kl).slice(0, 120));
    // arayüz: giriş ekranı zorla açılmaz
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
    const P = await ctx.newPage(); P.on('pageerror', e => errs.push(String(e)));
    await P.goto(U + '/'); await P.evaluate(() => localStorage.setItem('madi_tour_v1', '1')); await P.reload();
    await P.waitForSelector('#hv2Start', { timeout: 20000 }); await P.waitForTimeout(1500);
    ok('giriş ekranı zorla açılmaz, ana sayfa görünür', await P.evaluate(() => !document.getElementById('hAuth') && document.body.classList.contains('home-open')));
    await P.waitForSelector('#tpPro', { timeout: 8000 }).catch(() => { });
    ok('misafir ana sayfada kurumsal/premium şablonları görür', await P.evaluate(() => !!document.getElementById('tpPro') && /Misafir Görsün Şablonu/.test(document.getElementById('tpPro').textContent)));
    ok('kullanıcı köşesinde "Misafir · Giriş yap"', await P.evaluate(() => { const h = document.querySelector('.hu'); return h && /Misafir/.test(h.textContent) && /Giriş yap/.test(h.textContent); }));
    await P.screenshot({ path: '/tmp/rend/guest_home.png' });
    // misafir tasarım yapar, kaydedilir
    await P.evaluate(async () => { const L = await madiTplPro.buildAll({ only: ['konf-ed-1'] }); window.__madiHome.openProject({ id: 'p_misafir1', name: 'Misafir tasarımı', d: L[0].d }); window.__madiHome.hide(); });
    await P.waitForTimeout(1500);
    await P.evaluate(async () => { const t = state.elements.find(e => e.type === 'text'); t.text = 'Misafir değişikliği'; renderAllElements(); recordState(); });
    await P.waitForTimeout(2500);
    const saved = await P.evaluate(async () => (await window.__madiHome.IDB.all()).some(r => r.id === 'p_misafir1'));
    ok('misafirin tasarımı tarayıcıda saklanır', saved);
    ok('istemle düzenleme misafirde çalışır', await P.evaluate(async () => { try { const r = await window.__madiHome.api('POST', '/ai/edit', { prompt: 'başlığı büyüt', els: state.elements.slice(0, 5).map(e => ({ id: e.id, type: e.type, text: e.text })), cw: 1080, ch: 1350 }); return !!r; } catch (e) { return e.message; } }));
    // giriş penceresi: "giriş yapmadan devam et"
    await P.evaluate(() => window.__madiHome.CL && 1); await P.evaluate(() => { document.body.classList.add('home-open'); });
    await P.evaluate(() => document.querySelector('.hu').click()); await P.waitForSelector('#hAuth [data-skip]', { timeout: 5000 });
    await P.screenshot({ path: '/tmp/rend/guest_auth.png' });
    await P.click('#hAuth [data-skip]'); await P.waitForTimeout(300);
    ok('giriş penceresi "Giriş yapmadan devam et" ile kapanır', await P.evaluate(() => !document.getElementById('hAuth')));
    // giriş yapınca misafir tasarımı hesaba aktarılır
    await P.evaluate(async () => { await fetch('/api/login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-requested-with': 'studyo' }, body: JSON.stringify({ email: 'admin@test.com', password: 'Test12345!' }) }); });
    await P.reload(); await P.waitForSelector('#hv2Start', { timeout: 20000 }); await P.waitForTimeout(4000);
    const mine = await P.evaluate(async () => { const r = (await window.__madiHome.IDB.all()).find(x => x.id === 'p_misafir1'); return r && r.owner; });
    ok('giriş yapınca misafir tasarımı hesaba geçer', !!mine && mine === await P.evaluate(() => window.__madiHome.CL.uid), mine);
    // yönetici giriş zorunluluğunu açar
    await P.evaluate(() => document.querySelectorAll('.mdu-tour').forEach(x => x.remove()));
    const st = await P.evaluate(async () => (await window.__madiHome.api('GET', '/admin/settings')).guest);
    ok('yönetim ayarlarında guest alanı var', st === true, st);
    await P.evaluate(async () => window.__madiHome.api('PUT', '/admin/settings', { guest: false }));
    const me2 = await (await fetch(U + '/api/me')).json(), ai2 = await fetch(U + '/api/ai/suggest', { method: 'POST', headers: H, body: '{}' });
    ok('kapatınca misafir yapay zekâ kullanamaz (401)', me2.guest === false && ai2.status === 401, JSON.stringify([me2.guest, ai2.status]));
    const P2 = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage(); P2.on('pageerror', e => errs.push(String(e)));
    await P2.goto(U + '/'); await P2.waitForSelector('#hAuth', { timeout: 20000 }); await P2.waitForTimeout(500);
    ok('kapatınca giriş ekranı zorunlu ve "giriş yapmadan devam" yok', await P2.evaluate(() => !!document.getElementById('hAuth') && !document.querySelector('#hAuth [data-skip]')));
    await P.evaluate(async () => window.__madiHome.api('PUT', '/admin/settings', { guest: true }));
    ok('tekrar açılabiliyor', (await (await fetch(U + '/api/me')).json()).guest === true);
    ok('sayfa hatası yok', errs.length === 0, errs.join(' | '));
  } catch (e) { ok('beklenmeyen hata', false, e.stack); } finally { await b.close(); srv.kill(); }
  const n = res.filter(Boolean).length; console.log(`\nMİSAFİR: ${n}/${res.length} geçti`); if (n !== res.length) { console.log(slog.slice(-1500)); process.exit(1); }
})();
