// Yapay Zekâ Tasarım Stüdyosu: sanat yönetmeni → şablon motoru → FLUX → görme modeli. Kullanım: node tools/test_ai_studio.js
const { chromium } = require('playwright'); const { spawn } = require('child_process'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), PORT = 3377, U = `http://127.0.0.1:${PORT}`;
const res = []; const ok = (n, c, x) => { res.push(c); console.log(c ? 'GEÇTİ' : 'KALDI', n, c ? '' : '→ ' + String(x === undefined ? '' : x).slice(0, 300)); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const dir = fs.mkdtempSync('/tmp/cfS-');
  const srv = spawn('node', ['--disable-warning=ExperimentalWarning', path.join(ROOT, 'tools/devshim.mjs')], { cwd: ROOT, env: { ...process.env, PORT: String(PORT), DATA_DIR: dir, ADMIN_EMAIL: 'admin@test.com', ADMIN_PASSWORD: 'Admin12345', FAKE_AI: '1' } });
  for (let i = 0; i < 60; i++) { try { await fetch(U + '/api/me'); break; } catch (e) { await sleep(200); } }
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const errs = [];
  try {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
    const P = await ctx.newPage(); P.on('pageerror', e => errs.push(String(e)));
    await P.goto(U + '/'); await P.evaluate(async () => { localStorage.setItem('madi_tour_v1', '1'); await fetch('/api/login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-requested-with': 'studyo' }, body: JSON.stringify({ email: 'admin@test.com', password: 'Admin12345' }) }); });
    await P.reload(); await P.waitForSelector('#hv2Start', { timeout: 20000 }); await P.waitForTimeout(1500);
    // sunucu: sanat yönetmeni ucu temizler ve doğrular
    const r = await P.evaluate(async () => (await fetch('/api/ai/design', { method: 'POST', headers: { 'content-type': 'application/json', 'x-requested-with': 'studyo' }, body: JSON.stringify({ text: 'Yapay zekâ ve etik söyleşisi', fmt: 'ig', n: 6, photos: [{ k: 'salon', d: 'auditorium' }] }) })).json());
    ok('sunucu 4+ konsept döndürür, yerleşim/palet beyaz listede', r.concepts && r.concepts.length === 5 && r.concepts.every(c => c.layout && c.palette), JSON.stringify(r).slice(0, 300));
    const bad = r.concepts[4];
    ok('geçersiz yerleşim/palet/HTML/fotoğraf temizlenir', bad.layout === 'editorial' && bad.palette === 'bordo' && !/[<>]/.test(bad.title) && bad.photo === '', JSON.stringify(bad));
    ok('yeni görsel tarifi korunur; konuşmacı portresi asla istenmez (photo boş)', /^new:cinematic/.test(r.concepts[0].photo) && r.concepts[2].layout === 'speaker' && r.concepts[2].photo === '', JSON.stringify(r.concepts[2]));
    const e400 = await P.evaluate(async () => (await fetch('/api/ai/design', { method: 'POST', headers: { 'content-type': 'application/json', 'x-requested-with': 'studyo' }, body: JSON.stringify({ text: '' }) })).status);
    ok('boş istek 400', e400 === 400);
    // arayüz: Hızlı Başlat → yeni stüdyo
    await P.evaluate(() => window.madiAiDesign.open('14 Mart 14.00 Kongre Merkezi, Prof. Dr. Ayşe Demir ile Yapay Zekâ ve Etik söyleşisi', 'ig'));
    await P.waitForSelector('.aid-ov', { timeout: 5000 });
    ok('madiAiDesign.open yapay zekâ stüdyosunu açar', await P.evaluate(() => !!document.querySelector('.aid-ov') && !document.querySelector('.mdt-ai')));
    await P.waitForFunction(() => /konsept hazır/.test(document.querySelector('.aid-st').textContent), null, { timeout: 120000 });
    const g = await P.evaluate(() => ({ n: document.querySelectorAll('.aid-c').length, img: document.querySelectorAll('.aid-c .aid-pv img').length, sc: [...document.querySelectorAll('.aid-c [data-sc]')].map(x => x.textContent), best: document.querySelectorAll('.aid-c.best').length, cr: document.querySelector('.aid-c [data-cr]').textContent, names: [...document.querySelectorAll('.aid-m b')].map(x => x.textContent) }));
    ok('10 konsept kartı (iki paralel tur), hepsinin önizlemesi çizildi', g.n === 10 && g.img === 10, JSON.stringify(g));
    ok('görme modeli 10 tasarımı tek panoda karşılaştırıp farklı puanlar verdi', g.sc.every(x => /^\d+$/.test(x)) && new Set(g.sc).size > 3 && /dengeli/.test(g.cr) && g.best === 1, JSON.stringify(g));
    const ai0 = await P.evaluate(async () => (await fetch('/__ai')).json());
    ok('tek turda 2 tasarım + 1 fotoğraf istemi + 1 pano değerlendirmesi (10 ayrı puanlama yerine)', ai0.calls.filter(c => /gemma|llama/.test(c)).length === 1 + 4, JSON.stringify(ai0.calls));
    await P.screenshot({ path: '/tmp/rend/aistudio.png' });
    const ai = await P.evaluate(async () => (await fetch('/__ai')).json());
    ok('FLUX.2 yalnızca "new:" isteyen konseptler için çağrıldı (en çok 3)', ai.calls.filter(c => /flux-2/.test(c)).length === 1, JSON.stringify(ai.calls));
    const kinds = await P.evaluate(() => window.madiAiStudio && [...document.querySelectorAll('.aid-c')].length);
    // yeni özel fotoğraf düğmesi
    await P.click('.aid-c[data-i="0"] [data-new]'); await P.waitForFunction(() => !document.querySelector('.aid-c[data-i="0"] [data-new]').disabled, null, { timeout: 30000 });
    const ai2 = await P.evaluate(async () => (await fetch('/__ai')).json());
    ok('"Yeni özel fotoğraf" FLUX.2 ile o konsepte görsel üretir', ai2.calls.filter(c => /flux-2/.test(c)).length === 2);
    ok('konuşmacı konseptinde yer tutucu siluet, yüz üretilmez; "yeni fotoğraf" düğmesi yok', await P.evaluate(() => { const c = document.querySelector('.aid-c[data-i="4"]'); return /Konuşmacı/.test(c.textContent) && !c.querySelector('[data-new]'); }));
    // eleştiriye göre iyileştir
    await P.waitForSelector('.aid-c[data-i="1"] [data-imp]:not([hidden])');
    const aiB = (await P.evaluate(async () => (await fetch('/__ai')).json())).calls.length;
    await P.click('.aid-c[data-i="1"] [data-imp]'); await P.waitForFunction(() => /sürüm 2/.test(document.querySelector('.aid-c[data-i="1"] .aid-m b').textContent) && /→/.test(document.querySelector('.aid-c[data-i="1"] [data-sc]').textContent), null, { timeout: 30000 });
    const iv = await P.evaluate(async () => ({ t: document.querySelector('.aid-c[data-i="1"] .aid-m b').textContent, sc: document.querySelector('.aid-c[data-i="1"] [data-sc]').textContent, calls: (await (await fetch('/__ai')).json()).calls }));
    ok('"Önerilere göre iyileştir": eleştiri sanat yönetmenine gider, yeni sürüm çizilir ve yeniden puanlanır', /sürüm 2/.test(iv.t) && /\d+ → 72/.test(iv.sc) && iv.calls.length >= aiB + 2, JSON.stringify(iv).slice(0, 300));
    // editörde aç
    await P.evaluate(() => [...document.querySelectorAll('.aid-c')].reverse().find(c => /Program akışı/.test(c.querySelector('.aid-m b').textContent)).querySelector('.aid-a .p').click()); await P.waitForFunction(() => !document.body.classList.contains('home-open'), null, { timeout: 10000 }); await P.waitForTimeout(800);
    const ed = await P.evaluate(() => { const d = captureDesign(); return { title: d.title, n: d.els.length, txt: d.els.filter(e => e.type === 'text').map(e => e.text).join('|') }; });
    ok('seçilen konsept editörde açılır (program akışı, AI metinleriyle)', ed.n > 8 && /Soru-cevap/.test(ed.txt) && /Ayşe Demir/.test(ed.txt), JSON.stringify(ed).slice(0, 300));
    // yapay zekâ kapalıysa klasik asistan
    await P.evaluate(async () => { await fetch('/api/admin/ai', { method: 'PUT', headers: { 'content-type': 'application/json', 'x-requested-with': 'studyo' }, body: JSON.stringify({ on: false }) }); });
    const P2 = await ctx.newPage(); await P2.goto(U + '/'); await P2.waitForSelector('#hv2Start', { timeout: 20000 }); await P2.waitForTimeout(1200);
    await P2.evaluate(() => window.madiAiDesign.open('Bahar şenliği afişi', 'ig')); await P2.waitForTimeout(1500);
    ok('yapay zekâ kapalıyken klasik kural tabanlı asistan açılır', await P2.evaluate(() => !!document.querySelector('.mdt-ai') && !document.querySelector('.aid-ov')));
    ok('sayfa hatası yok', errs.length === 0, errs.join(' | '));
  } catch (e) { ok('beklenmeyen hata', false, e.stack); }
  await b.close(); srv.kill();
  console.log(`\nYZ STÜDYO: ${res.filter(Boolean).length}/${res.length} geçti`); process.exit(res.every(Boolean) ? 0 : 1);
})();
