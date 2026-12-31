// Canva+ katmanı arayüz testleri (Playwright + Chrome, sahte Workers AI ile). Kullanım: node tools/test_plus_ui.js
const { chromium } = require('playwright'); const { spawn } = require('child_process'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), PORT = 3371, U = `http://127.0.0.1:${PORT}`;
const res = []; const ok = (n, c, x) => { res.push(c); console.log(c ? 'GEÇTİ' : 'KALDI', n, c ? '' : '→ ' + String(x === undefined ? '' : x).slice(0, 300)); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const dir = fs.mkdtempSync('/tmp/cfP-');
  const srv = spawn('node', ['--disable-warning=ExperimentalWarning', path.join(ROOT, 'tools/devshim.mjs')], { cwd: ROOT, env: { ...process.env, PORT: String(PORT), DATA_DIR: dir, ADMIN_EMAIL: 'admin@test.com', ADMIN_PASSWORD: 'Admin12345', FAKE_AI: '1' } });
  for (let i = 0; i < 60; i++) { try { await fetch(U + '/api/me'); break; } catch (e) { await sleep(200); } }
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const ctx = await b.newContext({ acceptDownloads: true, viewport: { width: 1400, height: 900 } }); const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(String(e))); p.on('dialog', d => d.accept('AD_SOYAD'));
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  try {
    await p.goto(U + '/', { waitUntil: 'load' });
    const lg = await p.evaluate(async () => (await fetch('/api/login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-requested-with': 'studyo' }, body: JSON.stringify({ email: 'admin@test.com', password: 'Admin12345' }) })).status);
    ok('yönetici girişi', lg === 200, lg);
    await p.reload({ waitUntil: 'load' }); await p.waitForFunction(() => window.madiPlus && window.madiPlus.AI.loaded, null, { timeout: 20000 });
    ok('Canva+ yüklendi, yapay zekâ açık', await p.evaluate(() => madiPlus.AI.on && madiPlus.AI.image));
    await p.waitForSelector('#mplDays', { timeout: 8000 }).catch(() => { });
    ok('ana sayfada "Yaklaşan özel günler" kartı', await p.$('#mplDays') !== null);
    // takvim
    const up = await p.evaluate(() => { const L = madiPlus.upcoming(new Date('2026-12-31T10:00:00'), 400); return { n: L.length, first: L[0] && L[0].n, d0: L[0] && L[0].d.toISOString(), mirac: L.filter(x => x.n === 'Miraç Kandili').length, rb: (L.find(x => x.n === 'Ramazan Bayramı') || {}).left, anne: (L.find(x => x.n === 'Anneler Günü') || {}).d }; });
    ok('takvim: 31 Aralık 2026 → ilk gün Yeni Yıl, 2027\'de iki Miraç Kandili', up.first === 'Yeni Yıl' && up.mirac === 2 && up.n > 30, JSON.stringify(up));
    ok('takvim: Ramazan Bayramı 68 gün sonra, Anneler Günü 9 Mayıs 2027', up.rb === 68 && new Date(up.anne).getDate() === 9 && new Date(up.anne).getMonth() === 4, JSON.stringify(up));
    await p.click('#hSb [data-g="cal"]'); await p.waitForSelector('.mpl-cal .mpl-day');
    ok('kenar çubuğundaki Takvim özel günler takvimini açar', (await p.$$('.mpl-cal .mpl-day')).length > 30);
    await p.click('.mpl-cal [data-d="1"][data-f="ig"]');
    await p.waitForSelector('.mdt-ai [data-f="title"]');
    await p.waitForFunction(() => /doldurdu/.test((document.querySelector('.mpl-aib') || {}).textContent || ''), null, { timeout: 10000 }).catch(() => { });
    const f = await p.evaluate(() => ({ t: document.querySelector('.mdt-ai [data-f="title"]').value, raw: document.querySelector('.mdt-ai [data-f="raw"]').value, b: (document.querySelector('.mpl-aib') || {}).textContent, sp: document.querySelector('.mdt-ai [data-f="speakers"]').value, n: document.querySelectorAll('.mpl-filled').length }));
    ok('özel günden tasarım asistanı açılır, yapay zekâ alanları doldurur', /Mardin Artuklu/.test(f.raw) && f.t === 'Yapay Zekâ ve Eğitim Semineri' && /doldurdu/.test(f.b) && f.n >= 3, JSON.stringify(f));
    await p.waitForFunction(() => document.querySelectorAll('.mdt-ai [data-ai="grid"] > *').length > 0, null, { timeout: 30000 }).catch(() => { });
    ok('asistan önerileri üretildi', await p.evaluate(() => document.querySelectorAll('.mdt-ai [data-ai="grid"] > *').length > 0));
    await p.evaluate(() => document.querySelector('.mdt-ai [data-ai="close"]').click());
    ok('unvan sıralayıcı (protokol)', await p.evaluate(() => madiPlus.sortSpeakers(['Arş. Gör. Ali Kaya', 'Doç. Dr. Can Er', 'Prof. Dr. Ece Ak', 'Dr. Öğr. Üyesi Su Al']).join('|') === 'Prof. Dr. Ece Ak|Doç. Dr. Can Er|Dr. Öğr. Üyesi Su Al|Arş. Gör. Ali Kaya'));
    // haberden afiş
    await p.evaluate(() => madiPlus.newsDialog()); await p.fill('.mpl-md [data-n]', "Üniversitemiz Edebiyat Fakültesi tarafından 14 Mart 2027 saat 10.00'da Kongre Merkezi'nde panel düzenlenecek. Konuşmacı Prof. Dr. Ali Yılmaz.");
    await p.click('.mpl-md [data-go]'); await p.waitForSelector('.mdt-ai [data-f="title"]');
    const nf = await p.evaluate(() => document.querySelector('.mdt-ai [data-f="fmt"]').value); ok('haber metninden afiş: asistan seçilen biçimde açılır', nf === 'ig', nf);
    await p.waitForTimeout(800); await p.evaluate(() => document.querySelector('.mdt-ai [data-ai="close"]').click());
    // editör
    await p.evaluate(async () => { await startNewDesign({ w: 1080, h: 1350 }, { title: 'Sertifika' }); try { window.__madiHome.hide(); } catch (e) { } });
    await p.waitForTimeout(1500); await p.evaluate(() => document.querySelectorAll('.mdu-tour').forEach(x => x.remove()));   // ilk açılış turu
    await p.evaluate(() => { addTextElement('Katılım Belgesi', 48, 700, 'Montserrat', '#111111'); addTextElement('{{AD_SOYAD}}', 36, 600, 'Montserrat', '#111111'); addTextElement('{{UNVAN}} olarak katıldı', 20, 400, 'Montserrat', '#333333'); });
    ok('tasarımdaki {{ALAN}}lar bulunur', await p.evaluate(() => madiPlus.fieldsIn(allPages()).join('|') === 'AD_SOYAD|UNVAN'));
    ok('CSV ayrıştırma (; ayraç, tırnak, boş satır)', await p.evaluate(() => JSON.stringify(madiPlus.parseCSV('AD;NOT\n"Yılmaz; Ayşe";"çift ""tırnak"""\n\nBora;x\n')) === JSON.stringify([['AD', 'NOT'], ['Yılmaz; Ayşe', 'çift "tırnak"'], ['Bora', 'x']])));
    // toplu → tek PDF
    await p.keyboard.press('Control+k'); await p.waitForSelector('.mpl-cp [data-q]'); await p.fill('.mpl-cp [data-q]', 'toplu sertifika');
    const cl = await p.$$eval('.mpl-cl button', bs => bs.map(x => x.textContent)); ok('Ctrl+K komut paleti arar', cl.length >= 1 && /Toplu üretim/.test(cl[0]), JSON.stringify(cl));
    await p.keyboard.press('Enter'); await p.waitForSelector('.mpl-bulk');
    await p.fill('.mpl-bulk [data-paste]', 'AD_SOYAD\tUNVAN\tE-POSTA\nAyşe Yılmaz\tÖğr. Gör.\ta@x\nMehmet Şahin\tDoç. Dr.\tm@x\nZeynep Ak\tArş. Gör.\tz@x\n');
    const pv = await p.textContent('.mpl-bulk [data-pv]'); ok('toplu üretim önizlemesi: 3 satır, kullanılmayan sütun bildirilir', /3 satır/.test(pv) && /E-POSTA/.test(pv), pv);
    let [dl] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), p.click('.mpl-md [data-go]')]);
    let fp = await dl.path(), pdf = fs.readFileSync(fp, 'latin1');
    ok('tek PDF: 3 kişi = 3 sayfa', (pdf.match(/\/Type \/Page /g) || []).length === 3 && dl.suggestedFilename().endsWith('_toplu.pdf'), (pdf.match(/\/Type \/Page /g) || []).length + ' ' + dl.suggestedFilename());
    // ZIP PNG, dosya adı sütunu
    await p.selectOption('.mpl-bulk [data-out]', 'zpng'); await p.selectOption('.mpl-bulk [data-nm]', '0');
    [dl] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), p.click('.mpl-md [data-go]')]);
    const zip = fs.readFileSync(await dl.path(), 'latin1'); ok('ZIP: kişi adlarıyla 3 PNG', /Ayse_Yilmaz\.png/.test(zip) && /Mehmet_Sahin\.png/.test(zip) && /Zeynep_Ak\.png/.test(zip), zip.match(/[\w_]+\.png/g));
    // çıktının gerçekten farklı olduğu: iki kişinin görüntüsü farklı
    const diff = await p.evaluate(async () => { const base = allPages(); const a = madiPlus.fillPages(base, { adsoyad: 'Ayşe' }), c = madiPlus.fillPages(base, { adsoyad: 'Bora' }); const r1 = (await renderPoster(1, { keep: true, elements: a[0].els, bg: a[0].bg })).toDataURL(); const r2 = (await renderPoster(1, { keep: true, elements: c[0].els, bg: c[0].bg })).toDataURL(); return [r1 !== r2, a[0].els.some(e => e.text === 'Ayşe'), state.elements.some(e => e.text === '{{AD_SOYAD}}')]; });
    ok('kişiye özel metin çizilir, özgün tasarım değişmez', diff.every(Boolean), JSON.stringify(diff));
    // Excel dosyası
    await p.setInputFiles('.mpl-bulk [data-file]', '/tmp/ui/liste.xlsx'); await p.waitForTimeout(500);
    const pv2 = await p.textContent('.mpl-bulk [data-pv]'); ok('Excel (.xlsx) dosyası okunur (2 satır, Türkçe karakter)', /2 satır/.test(pv2) && /Mehmet Şahin/.test(pv2), pv2);
    await p.selectOption('.mpl-bulk [data-out]', 'pages'); const n0 = await p.evaluate(() => (state.pages || [1]).length);
    await p.click('.mpl-md [data-go]'); await p.waitForTimeout(500);
    const pg = await p.evaluate(() => ({ n: state.pages.length, t: state.pages[state.pages.length - 1].els.map(e => e.text).join('|') }));
    ok('yeni sayfalar olarak eklenir', pg.n === n0 + 2 && /Mehmet Şahin/.test(pg.t) && /Doç\. Dr\. olarak katıldı/.test(pg.t), JSON.stringify(pg));
    await p.evaluate(() => gotoPage(0));
    // seçili metni alan yap
    await p.evaluate(() => { addTextElement('Ali Veli', 30, 600, 'Montserrat', '#000'); }); await p.evaluate(() => madiPlus.makeField());
    ok('seçili metni alan yap', await p.evaluate(() => getSelectedElement() && getSelectedElement().text === '{{AD_SOYAD}}'));
    // yapay zekâ metin
    await p.evaluate(() => { addTextElement('Uzun bir duyuru metni burada', 30, 600, 'Montserrat', '#000'); madiPlus.textDialog(); });
    await p.click('.mpl-md [data-op="kisalt"]'); await p.waitForSelector('.mpl-md .mpl-it [data-ap]');
    await p.click('.mpl-md .mpl-it [data-ap]');
    ok('metni yapay zekâyla geliştir → uygula', await p.evaluate(() => /^Düzenlendi/.test(getSelectedElement().text)), await p.evaluate(() => getSelectedElement().text));
    // görsel
    await p.evaluate(() => madiPlus.imageDialog()); await p.fill('.mpl-md [data-p]', 'Mardin taş evleri'); await p.click('.mpl-md [data-go]');
    await p.waitForSelector('.mpl-md [data-bg]'); const ne = await p.evaluate(() => state.elements.length); await p.click('.mpl-md [data-bg]'); await p.waitForTimeout(400);
    ok('görsel üret → zemin yap (en alta, tam sayfa)', await p.evaluate(n => state.elements.length === n + 1 && state.elements[0].type === 'photo' && state.elements[0].width === state.canvas.width, ne));
    // arka plan kaldırma: model indirilemez → renk tabanlı yedek
    await p.evaluate(async () => { const c = document.createElement('canvas'); c.width = 60; c.height = 60; const x = c.getContext('2d'); x.fillStyle = '#ffffff'; x.fillRect(0, 0, 60, 60); x.fillStyle = '#ff0000'; x.fillRect(20, 20, 20, 20); addImageToCanvas(c.toDataURL()); });
    const before = await p.evaluate(() => getSelectedElement().src.length); await p.evaluate(() => madiPlus.smartRemoveBg()); await p.waitForTimeout(2500);
    ok('akıllı arka plan: model yoksa renk tabanlı yönteme düşer', await p.evaluate(b => { const e = getSelectedElement(); return !!e.srcOrig && e.src.length !== b; }, before));
    // kurumsal denetim
    const ck = await p.evaluate(() => { const T = new Date('2026-12-31T10:00:00'), f = (t) => madiPlus.checkText(t, T); const a = f('14 Mart 2027 Pazar'), b = f('12 Mayıs 2027 Pazartesi saat 14:00'), c = f('Konuşmacı: Prof.Dr. Ali Kaya, Doç.Dr. Ece'), d = f('3 Mart 2025'), e = f('Mardin Artuklu Universitesi'), g = f('Tarih: Gün Ay Yıl');
      return { a: a.length, b: b[0] && b[0].fix ? b[0].fix('12 Mayıs 2027 Pazartesi saat 14:00') : '-', c: c.reduce((s, x) => x.fix ? x.fix(s) : s, 'Konuşmacı: Prof.Dr. Ali Kaya, Doç.Dr. Ece'), d: d.map(x => x.sev).join(), e: e[0] && e[0].fix('Mardin Artuklu Universitesi'), g: g.map(x => x.sev).join() }; });
    ok('denetim: doğru tarih–gün sorunsuz, yanlış gün düzeltilir', ck.a === 0 && ck.b === '12 Mayıs 2027 Çarşamba saat 14:00', JSON.stringify(ck));
    ok('denetim: unvan yazımı, kurum adı, geçmiş tarih, örnek metin', ck.c === 'Konuşmacı: Prof. Dr. Ali Kaya, Doç. Dr. Ece' && ck.e === 'Mardin Artuklu Üniversitesi' && ck.d === 'warn' && ck.g === 'err', JSON.stringify(ck));
    await p.evaluate(() => { addTextElement('Prof.Dr. Ayşe Kaya · 12 Mayıs 2027 Pazartesi', 24, 600, 'Montserrat', '#000'); madiPlus.auditDialog(); });
    await p.waitForSelector('.mpl-md .mpl-au'); await p.click('.mpl-md [data-all]'); await p.waitForTimeout(600);
    ok('denetim penceresi: tümünü düzelt', await p.evaluate(() => state.elements.some(e => e.text === 'Prof. Dr. Ayşe Kaya · 12 Mayıs 2027 Çarşamba')), await p.evaluate(() => state.elements.map(e => e.text).join(' | ')));
    await p.evaluate(() => document.querySelector('.mpl-md [data-x]').click());
    // kurum menüsü
    await p.evaluate(() => document.getElementById('mkuBtn').click()); await p.waitForSelector('.mku-menu .mpl-mn'); ok('kurum menüsünde Araçlar + Yapay zekâ bölümü', await p.evaluate(() => /Toplu üretim/.test(document.querySelector('.mpl-mn').textContent) && /görsel üret/.test(document.querySelector('.mpl-mn').textContent)));
    await p.keyboard.press('Escape'); await p.evaluate(() => { const m = document.querySelector('.mku-pop'); if (m) m.remove(); });
    // yönetim konsolu AI kartı
    await p.evaluate(() => window.madiAdmin.open('kurum')); await p.waitForSelector('.mpl-aic', { timeout: 10000 });
    await p.fill('.mpl-aic [name=textDay]', '25'); await p.click('.mpl-aic [type=submit]'); await p.waitForTimeout(800);
    const ai = await p.evaluate(async () => (await fetch('/api/admin/ai', { headers: { 'x-requested-with': 'studyo' } })).json());
    ok('Yönetim Konsolu › Kurum & Marka › Yapay zekâ kartı kaydeder', ai.textDay === 25 && ai.connected, JSON.stringify(ai));
    ok('Kurum & Marka formu korunur', await p.$('#mdAdm [data-kf]') !== null);
    ok('sayfa hatası yok', errs.length === 0, errs.join(' | '));
  } catch (e) { ok('TEST HATASI', false, e.stack); }
  await b.close(); srv.kill();
  const n = res.filter(Boolean).length; console.log(`CANVA+ ARAYÜZ: ${n}/${res.length} geçti`); process.exit(n === res.length ? 0 : 1);
})();
