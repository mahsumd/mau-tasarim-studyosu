// Yapay zekâ stüdyosu, tasarım değerlendirme ve Yönetim Konsolu+ arayüz testleri. Kullanım: node tools/test_admin_ai_ui.js
const { chromium } = require('playwright'); const { spawn } = require('child_process'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), PORT = 3374, U = `http://127.0.0.1:${PORT}`;
const res = []; const ok = (n, c, x) => { res.push(c); console.log(c ? 'GEÇTİ' : 'KALDI', n, c ? '' : '→ ' + String(x === undefined ? '' : x).slice(0, 300)); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const dir = fs.mkdtempSync('/tmp/cfX-');
  const srv = spawn('node', ['--disable-warning=ExperimentalWarning', path.join(ROOT, 'tools/devshim.mjs')], { cwd: ROOT, env: { ...process.env, PORT: String(PORT), DATA_DIR: dir, ADMIN_EMAIL: 'admin@test.com', ADMIN_PASSWORD: 'Admin12345', FAKE_AI: '1' } });
  for (let i = 0; i < 60; i++) { try { await fetch(U + '/api/me'); break; } catch (e) { await sleep(200); } }
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const errs = [];
  const open = async (email, pw) => { const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort()); const p = await ctx.newPage(); p.on('pageerror', e => errs.push(String(e))); p.on('dialog', d => d.accept()); await p.goto(U + '/', { waitUntil: 'load' }); await p.evaluate(async ([e, w]) => { localStorage.setItem('madi_tour_v1', '1'); return (await fetch('/api/login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-requested-with': 'studyo' }, body: JSON.stringify({ email: e, password: w }) })).status; }, [email, pw]); await p.reload({ waitUntil: 'load' }); await p.waitForSelector('#hv2Start', { timeout: 15000 }); await p.waitForTimeout(1500); return p; };
  const edit = async p => { await p.evaluate(async () => { await startNewDesign({ w: 1080, h: 1350 }, { title: 'Panel duyurusu' }); window.__madiHome.hide(); document.querySelectorAll('#hv2Guide,.mdu-tour').forEach(x => x.remove()); }); await p.waitForTimeout(700); };
  try {
    // üye hesabı oluştur (yönetici API'si)
    const A = await open('admin@test.com', 'Admin12345');
    await A.evaluate(async () => fetch('/api/admin/users', { method: 'POST', headers: { 'content-type': 'application/json', 'x-requested-with': 'studyo' }, body: JSON.stringify({ email: 'uye@artuklu.edu.tr', name: 'Ayşe Üye', password: 'Parola12345', role: 'user' }) }));
    await edit(A); await A.evaluate(async () => { await window.madiPlus.aiLoad(); });
    // görsel stüdyosu
    await A.evaluate(() => madiPlus.imageDialog());
    const g = await A.evaluate(() => ({ models: document.querySelectorAll('.mpl-md [data-m] option').length, asp: document.querySelectorAll('.mpl-md [data-ak]').length, sty: document.querySelectorAll('.mpl-md [data-sk]').length, on: (document.querySelector('.mpl-md [data-ak].on') || {}).dataset.ak }));
    ok('görsel stüdyosu: 3 model, 6 oran, 12 stil; oran tuvale göre (4:5) seçili', g.models === 3 && g.asp === 6 && g.sty === 12 && g.on === '4:5', JSON.stringify(g));
    await A.click('.mpl-md [data-sk="geleneksel"]'); await A.click('.mpl-md [data-ak="16:9"]'); await A.fill('.mpl-md [data-p]', 'Mardin taş evleri'); await A.click('.mpl-md [data-go]');
    await A.waitForSelector('.mpl-md [data-add]', { timeout: 15000 });
    const meta = await A.evaluate(() => document.querySelector('.mpl-gs-meta').textContent);
    ok('üretim: model adı, boyut (1344×768) ve kullanılan istem gösterilir', /FLUX\.2 \[dev\]/.test(meta) && /1344×768/.test(meta) && /Kullanılan istem/.test(meta), meta);
    const n0 = await A.evaluate(() => state.elements.length); await A.click('.mpl-md [data-add]'); await A.waitForTimeout(400);
    ok('tuvale ekle', await A.evaluate(n => state.elements.length === n + 1 && state.elements[state.elements.length - 1].type === 'photo', n0));
    // seçili görsel → referans seçeneği
    await A.evaluate(() => madiPlus.imageDialog());
    ok('seçili görsel varken "referans al" seçeneği görünür', await A.evaluate(() => !document.querySelector('.mpl-md [data-rf]').hidden));
    await A.check('.mpl-md [data-ref]'); await A.fill('.mpl-md [data-p]', 'aynı manzarayı suluboya yap'); await A.click('.mpl-md [data-go]'); await A.waitForSelector('.mpl-md [data-var]', { timeout: 15000 });
    let d = await (await fetch(U + '/__ai')).json(); ok('referans görsel sunucuya FLUX.2 input_image_0 olarak gider', d.lastForm && d.lastForm.refs === 1, JSON.stringify(d.lastForm));
    await A.click('.mpl-md [data-var]'); await A.waitForSelector('.mpl-md [data-dl]', { timeout: 15000 }); await A.waitForTimeout(300);
    d = await (await fetch(U + '/__ai')).json(); ok('"Benzerini üret" sonucu referans alıp yeniden üretir', d.lastForm && d.lastForm.refs === 1);
    await A.keyboard.press('Escape');
    // değerlendirme
    await A.evaluate(() => { addTextElement(); }); await A.waitForTimeout(300);
    await A.click('#mdiMoreBtn'); await A.waitForTimeout(250); await A.click('#v3Crit'); await A.waitForSelector('.mpl-md [data-pu]');
    await A.fill('.mpl-md [data-pu]', 'Instagram duyurusu'); await A.click('.mpl-md [data-go]'); await A.waitForSelector('.mpl-cq-s', { timeout: 15000 });
    const cq = await A.evaluate(() => ({ s: document.querySelector('.mpl-cq-s b').textContent, n: document.querySelectorAll('.mpl-cq-i li').length, g: document.querySelectorAll('.mpl-cq-g li').length }));
    ok('⋯ › Tasarımı değerlendir: puan 72, 2 güçlü yön, 1 öncelikli öneri', cq.s === '72' && cq.g === 2 && cq.n === 1, JSON.stringify(cq));
    await A.keyboard.press('Escape');
    // metin: yeni işlemler + üslup
    await A.evaluate(() => madiPlus.textDialog()); ok('metin: 13 işlem ve üslup seçimi', await A.evaluate(() => document.querySelectorAll('.mpl-md [data-op]').length === 13 && document.querySelectorAll('.mpl-md [data-tone] option').length === 6)); await A.keyboard.press('Escape');
    // yönetim konsolu: yapay zekâ bölümü
    await A.evaluate(() => window.madiAdmin.open('overview')); await A.waitForSelector('#mdAdm [data-xsec="ai"]', { timeout: 8000 });
    await A.click('#mdAdm [data-xsec="ai"]'); await A.waitForSelector('#mdAdm [data-xf]', { timeout: 8000 });
    const ai = await A.evaluate(() => ({ t: document.querySelector('#mdAdm [data-title]').textContent, m: document.querySelectorAll('#mdAdm .xp-m').length, k: document.querySelectorAll('#mdAdm .mda-kpi').length, rows: document.querySelectorAll('#mdAdm .mda-t tbody tr').length }));
    ok('konsol › Yapay Zekâ: 4 gösterge, 4 model kartı, kullanım tablosu', ai.t === 'Yapay Zekâ' && ai.m === 4 && ai.k === 4 && ai.rows >= 1, JSON.stringify(ai));
    await A.check('#mdAdm [name=m_tipografi]'); await A.check('#mdAdm [name=def][value=ekonomik]'); await A.fill('#mdAdm [name=imageDay]', '7'); await A.click('#mdAdm [data-xf] [type=submit]'); await A.waitForTimeout(800);
    const cfg = await A.evaluate(async () => (await fetch('/api/admin/ai', { headers: { 'x-requested-with': 'studyo' } })).json());
    ok('model izinleri, varsayılan model ve hak kaydedilir', cfg.allowed.includes('tipografi') && cfg.imageModel === 'ekonomik' && cfg.imageDay === 7, JSON.stringify([cfg.allowed, cfg.imageModel, cfg.imageDay]));
    await A.click('#mdAdm [data-xt]'); await A.waitForTimeout(600); ok('bağlantı testi sonucu gösterilir', await A.evaluate(() => /Yanıt/.test(document.querySelector('#mdAdm [data-xtr]').textContent)));
    await A.click('#mdAdm [data-sec="users"]'); await A.waitForTimeout(600);
    ok('normal bölüme geçince yeni bölüm seçimi kalkar', await A.evaluate(() => !document.querySelector('#mdAdm [data-xsec].on') && document.querySelector('#mdAdm [data-sec="users"]').classList.contains('on')));
    // özellikler
    await A.click('#mdAdm [data-xsec="feat"]'); await A.waitForSelector('#mdAdm [data-ff]');
    ok('konsol › Özellikler: 11 anahtar', await A.evaluate(() => document.querySelectorAll('#mdAdm [data-ff] .mda-sw').length === 11));
    for (const k of ['pdf', 'present', 'ai']) await A.click(`#mdAdm [data-ff] label:has(input[name=${k}])`);
    ok('anahtarlar etiketten çalışır, özet güncellenir', await A.evaluate(() => /3 özellik/.test(document.querySelector('#mdAdm [data-fs]').textContent))); await A.click('#mdAdm [data-ff] [type=submit]'); await A.waitForTimeout(700);
    ok('yönetici kapalı özellikleri yine görür', await A.evaluate(() => !document.documentElement.classList.contains('f-off-pdf')));
    // üye: kapalı özellikler gizli
    const P = await open('uye@artuklu.edu.tr', 'Parola12345'); await P.waitForTimeout(1200);
    const hid = await P.evaluate(() => ({ cls: document.documentElement.classList.contains('f-off-pdf') && document.documentElement.classList.contains('f-off-ai'), pdf: getComputedStyle(document.querySelector('#hSb [data-g=pdf]')).display }));
    ok('üyede PDF araçları ve yapay zekâ gizli', hid.cls && hid.pdf === 'none', JSON.stringify(hid));
    await edit(P); await P.click('#mdiMoreBtn'); await P.waitForTimeout(250);
    ok('üyede ⋯ menüsünde Sunum ve Değerlendirme gizli', await P.evaluate(() => getComputedStyle(document.getElementById('v3Sunum')).display === 'none' && getComputedStyle(document.getElementById('v3Crit')).display === 'none'));
    await P.keyboard.press('Escape');
    // üye bir tasarım kaydeder → yönetici düzenleyip sahibine kaydeder
    await P.evaluate(async () => { const r = await fetch('/api/items/p/p_uye1', { method: 'PUT', headers: { 'content-type': 'application/json', 'x-requested-with': 'studyo' }, body: JSON.stringify({ id: 'p_uye1', name: 'Üyenin afişi', updated: Date.now(), d: captureDesign() }) }); return r.status; });
    await A.click('#mdAdm [data-sec="designs"]'); await A.waitForSelector('#mdAdm [data-xe]', { timeout: 8000 });
    ok('Tasarımlar: Düzenle ve Devret düğmeleri', await A.evaluate(() => !!document.querySelector('#mdAdm [data-xe]') && !!document.querySelector('#mdAdm [data-xtr]')));
    await A.click('#mdAdm [data-xe]'); await A.waitForSelector('#xpEditBar:not([hidden])', { timeout: 8000 });
    ok('düzenleme çubuğu üyenin adını gösterir', await A.evaluate(() => /Ayşe Üye/.test(document.getElementById('xpEditBar').textContent)));
    await A.evaluate(() => { addTextElement(); const e = getSelectedElement(); setText(e, 'Yönetici düzeltmesi'); renderAllElements(); });
    await A.click('#xpEditBar [data-s]'); await A.waitForTimeout(1000);
    const back = await P.evaluate(async () => (await fetch('/api/items/p/p_uye1', { headers: { 'x-requested-with': 'studyo' } })).json());
    ok('"Sahibine kaydet" üyenin hesabındaki tasarımı günceller', JSON.stringify(back.d || {}).includes('Yönetici düzeltmesi'), JSON.stringify(back).slice(0, 200));
    await A.click('#xpEditBar [data-q]'); ok('"Bitir" çubuğu kaldırır', await A.evaluate(() => !document.getElementById('xpEditBar')));
    ok('sayfa hatası yok', errs.length === 0, errs.join(' | '));
  } catch (e) { ok('beklenmeyen hata', false, e.stack); }
  await b.close(); srv.kill();
  const g = res.filter(Boolean).length; console.log(`\nAI+YÖNETİM ARAYÜZ: ${g}/${res.length} geçti`); process.exit(g === res.length ? 0 : 1);
})();
