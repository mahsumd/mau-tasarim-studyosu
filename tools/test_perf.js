// Hız: sayfa ve şablon listesi için ETag/304, şablon listesinin gereksiz yere yeniden indirilmemesi, hafif mod. Kullanım: node tools/test_perf.js
const { chromium } = require('playwright'); const { spawn } = require('child_process'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), PORT = 3387, U = `http://127.0.0.1:${PORT}`;
const res = []; const ok = (n, c, x) => { res.push(c); console.log(c ? 'GEÇTİ' : 'KALDI', n, c ? '' : '→ ' + String(x === undefined ? '' : x).slice(0, 400)); };
const sleep = ms => new Promise(r => setTimeout(r, ms)); const H = { 'content-type': 'application/json', 'x-requested-with': 'studyo' };
(async () => {
  const dir = fs.mkdtempSync('/tmp/cfF-');
  const srv = spawn('node', ['--disable-warning=ExperimentalWarning', path.join(ROOT, 'tools/devshim.mjs')], { cwd: ROOT, env: { ...process.env, PORT: String(PORT), DATA_DIR: dir, ADMIN_EMAIL: 'admin@test.com', ADMIN_PASSWORD: 'Test12345!', FAKE_AI: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let slog = ''; srv.stdout.on('data', d => slog += d); srv.stderr.on('data', d => slog += d);
  for (let i = 0; i < 60; i++) { try { await fetch(U + '/api/me'); break; } catch (e) { await sleep(200); } }
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }); const errs = [];
  try {
    const r1 = await fetch(U + '/'), et = r1.headers.get('etag'), body = await r1.text();
    ok('sayfa ETag ile gelir', !!et && /^W\/"p-[0-9a-f]{24}"$/.test(et) && body.length > 1e6, et);
    const r2 = await fetch(U + '/', { headers: { 'if-none-match': et } });
    ok('değişmemiş sayfa 304 döner (yeniden indirilmez)', r2.status === 304 && (await r2.text()).length === 0 && /default-src|frame-ancestors|nosniff/.test([...r2.headers].join(' ')), r2.status);
    // şablon listesi
    const lg = await fetch(U + '/api/login', { method: 'POST', headers: H, body: JSON.stringify({ email: 'admin@test.com', password: 'Test12345!' }) }); const ck = (lg.headers.get('set-cookie') || '').split(';')[0];
    const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    const put = (id, name) => fetch(U + '/api/ktpl/' + id, { method: 'PUT', headers: { ...H, cookie: ck }, body: JSON.stringify({ name, cat: 'Duyuru', w: 1080, h: 1350, thumb: PNG, d: { els: [{ id: 'a', type: 'text', text: 'x' }], bg: '#fff' } }) });
    await put('k0000000000000001', 'Birinci'); await put('k0000000000000002', 'İkinci');
    const k1 = await fetch(U + '/api/ktpl'), ke = k1.headers.get('etag'), s1 = (await (await fetch(U + '/api/ktpl?stamp=1')).json()).stamp;
    ok('şablon listesi ETag ve damga taşır', !!ke && !!s1 && k1.headers.get('x-ktpl-stamp') === s1, [ke, s1]);
    const k2 = await fetch(U + '/api/ktpl', { headers: { 'if-none-match': ke } }); ok('değişmemiş şablon listesi 304', k2.status === 304, k2.status);
    await fetch(U + '/api/ktpl/k0000000000000002', { method: 'PATCH', headers: { ...H, cookie: ck }, body: JSON.stringify({ name: 'İkinci şablon yeni ad' }) });
    const s2 = (await (await fetch(U + '/api/ktpl?stamp=1')).json()).stamp, k3 = await fetch(U + '/api/ktpl', { headers: { 'if-none-match': ke } });
    ok('ad değişince damga değişir ve liste yeniden gelir', s2 !== s1 && k3.status === 200, [s1, s2, k3.status]);
    // tarayıcı: liste bir kez indirilir; yenilemede yalnız damga sorulur
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
    const P = await ctx.newPage(); P.on('pageerror', e => errs.push(String(e)));
    const hits = []; P.on('request', q => { const u = q.url(); if (u.includes('/api/ktpl')) hits.push(u.replace(U, '')); });
    await P.goto(U + '/'); await P.evaluate(() => { localStorage.setItem('madi_tour_v1', '1'); localStorage.setItem('madiLiteAsk', '1'); }); hits.length = 0; await P.reload();
    await P.waitForSelector('#tpPro', { timeout: 15000 }); await P.waitForTimeout(2500);
    const full0 = hits.filter(h => h === '/api/ktpl').length;
    ok('açılışta tam liste yalnız bir kez indirilir (ana sayfa + kurum modülü ortak)', full0 === 1, JSON.stringify(hits));
    hits.length = 0; await P.evaluate(() => window.madiKtpl.get(true)); await P.evaluate(() => window.madiKtpl.get(true));
    ok('yenileme kontrolü yalnız küçük damgayı sorar, liste tekrar inmez', hits.length === 2 && hits.every(h => h === '/api/ktpl?stamp=1'), JSON.stringify(hits));
    await put('k0000000000000003', 'Üçüncü'); hits.length = 0; const n3 = await P.evaluate(async () => (await window.madiKtpl.get(true)).length);
    ok('yeni şablon yayınlanınca liste yenilenir', n3 === 3 && hits.includes('/api/ktpl'), JSON.stringify([n3, hits]));
    // hafif mod
    await P.click('#btnLite'); await P.waitForTimeout(400);
    const lite = await P.evaluate(() => ({ on: document.body.classList.contains('lite'), saved: localStorage.getItem('madiLite'), toast: document.body.innerText.includes('Hafif mod açık'), cv: getComputedStyle(document.querySelector('#tpPro .tp-k')).contentVisibility, sh: getComputedStyle(document.querySelector('#hv2Start .hv2-go') || document.body).boxShadow }));
    ok('hafif mod açılır, kaydedilir ve ne yaptığını söyler', lite.on && lite.saved === '1' && lite.toast, JSON.stringify(lite));
    ok('hafif modda uzun şablon listesi yalnız görünen kartları çizer (content-visibility)', lite.cv === 'auto', lite.cv);
    ok('hafif modda gölgeler kapalı', lite.sh === 'none', lite.sh);
    // arka plan döngüleri: hafif modda seyrekleşir (theme_v3 döngüsü 160 ms → 600 ms)
    const cnt = async () => P.evaluate(async () => { let n = 0; const o = HTMLElement.prototype.querySelector; const orig = document.querySelector.bind(document); document.querySelector = s => { n++; return orig(s); }; await new Promise(r => setTimeout(r, 3000)); document.querySelector = orig; return n; });
    const onN = await cnt(); await P.click('#btnLite'); await P.waitForTimeout(300); const offN = await cnt();
    ok('hafif modda arka plan işleri belirgin biçimde azalır', onN < offN * 0.8, JSON.stringify({ hafif: onN, normal: offN }));
    ok('sayfa hatası yok', errs.length === 0, errs.join(' | '));
  } catch (e) { ok('beklenmeyen hata', false, e.stack); } finally { await b.close(); srv.kill(); }
  const n = res.filter(Boolean).length; console.log(`\nHIZ: ${n}/${res.length} geçti`); if (n !== res.length) { console.log(slog.slice(-1500)); process.exit(1); }
})();
