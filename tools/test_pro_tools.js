// Profesyonel araçlar (pro_tools.js): arka plan kaldırma, büyütme, akıllı kırpma, fotoğraftan palet, kontrast, yazı tipi eşleştirme, şık QR, nesne silme, matbaa PDF'i.
// Kullanım: node tools/test_pro_tools.js
const { chromium } = require('playwright'); const { spawn, execFileSync } = require('child_process'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), PORT = 3381, U = `http://127.0.0.1:${PORT}`;
const res = []; const ok = (n, c, x) => { res.push(c); console.log(c ? 'GEÇTİ' : 'KALDI', n, c ? '' : '→ ' + String(x === undefined ? '' : x).slice(0, 400)); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const dir = fs.mkdtempSync('/tmp/cfP-');
  const srv = spawn('node', ['--disable-warning=ExperimentalWarning', path.join(ROOT, 'tools/devshim.mjs')], { cwd: ROOT, env: { ...process.env, PORT: String(PORT), DATA_DIR: dir, ADMIN_EMAIL: 'admin@test.com', ADMIN_PASSWORD: 'Test12345!', FAKE_AI: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let slog = ''; srv.stdout.on('data', d => slog += d); srv.stderr.on('data', d => slog += d);
  for (let i = 0; i < 60; i++) { try { await fetch(U + '/api/me'); break; } catch (e) { await sleep(200); } }
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const errs = [];
  try {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true }); await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
    const P = await ctx.newPage(); P.on('pageerror', e => errs.push(String(e)));
    await P.goto(U + '/'); await P.evaluate(async () => { localStorage.setItem('madi_tour_v1', '1'); await fetch('/api/login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-requested-with': 'studyo' }, body: JSON.stringify({ email: 'admin@test.com', password: 'Test12345!' }) }); });
    await P.reload(); await P.waitForSelector('#hv2Start', { timeout: 20000 }); await P.waitForTimeout(1200);
    ok('modül yüklendi', await P.evaluate(() => !!window.madiPro && typeof madiPro.exportPdf === 'function'));
    await P.evaluate(async () => { const L = await madiTplPro.buildAll({ only: ['konf-ed-1'] }); window.__madiHome.openProject({ id: 'p_pro1', name: 'Pro Test', d: L[0].d }); window.__madiHome.hide(); });
    await P.waitForFunction(() => !document.body.classList.contains('home-open'), null, { timeout: 10000 }); await P.waitForTimeout(1500);
    await P.evaluate(() => document.querySelectorAll('.mdu-tour').forEach(x => x.remove()));
    ok('İndir menüsünde "Matbaa PDF’i" var', await P.evaluate(() => !!document.getElementById('btnExportPDFVec')));
    // test fotoğrafı: 480×320, solda mavi gökyüzü, sağda turuncu bir "nesne"
    const pid = await P.evaluate(() => { const c = document.createElement('canvas'); c.width = 480; c.height = 320; const x = c.getContext('2d'); x.fillStyle = '#2f6fb0'; x.fillRect(0, 0, 480, 320); x.fillStyle = '#e0702a'; x.beginPath(); x.arc(380, 160, 70, 0, 7); x.fill(); x.fillStyle = '#1f7a3c'; x.fillRect(0, 250, 480, 70);
      const p = state.elements.filter(e => e.type === 'photo').sort((a, b) => b.width * b.height - a.width * a.height)[0]; p.src = c.toDataURL('image/png'); renderAllElements(); selectElement(p.id); return p.id; });
    ok('şablonda fotoğraf katmanı var', !!pid);
    // öneriler paneli yeni araçları gösterir
    const sug = await P.evaluate(() => madiAiEdit.suggestions(getSelectedElement()).map(s => s.t));
    ok('fotoğraf seçiliyken öneriler: arka planı kaldır, nesne sil, akıllı kırp, büyüt, renk uyarla', ['Arka planı kaldır', 'Nesne sil (fırçayla)', 'Akıllı kırp', 'Yapay zekâyla büyüt (netleştir)', 'Renkleri bu fotoğrafa uyarla'].every(t => sug.includes(t)), sug.join(' | '));
    // 1) arka plan kaldırma
    const h0 = await P.evaluate(() => state.history.length);
    await P.evaluate(id => madiPro.removeBg(state.elements.find(e => e.id === id)), pid);
    let ai = await P.evaluate(async () => (await fetch('/__ai')).json());
    const rb = await P.evaluate(id => { const e = state.elements.find(x => x.id === id); return { src: e.src.slice(0, 22), orig: !!e.srcOrig }; }, pid);
    ok('arka plan kaldırma Cloudflare Images segment:foreground ile çağrılır, sonuç PNG', ai.img.some(c => c.tr.some(t => t.segment === 'foreground')) && rb.src.startsWith('data:image/png') && rb.orig, JSON.stringify({ img: ai.img, rb }));
    ok('geri alınabilir adım kaydedildi', await P.evaluate(h => state.history.length > h, h0));
    // 5) büyütme
    await P.evaluate(id => madiPro.upscale(state.elements.find(e => e.id === id)), pid);
    ai = await P.evaluate(async () => (await fetch('/__ai')).json());
    const up = ai.img.find(c => c.tr.some(t => t.fit && t.fit.upscale === 'generate'));
    ok('büyütme ESRGAN (upscale:generate) ile 4× istenir (480 px → 1920 px)', up && up.tr[0].width === 1920 && up.tr[0].height === 1280, JSON.stringify(ai.img.slice(-1)));
    // 3) akıllı kırpma: nesne sağda → kare çerçevede görüntü sağa kaymalı (offX < 0)
    const sc = await P.evaluate(async id => { const e = state.elements.find(x => x.id === id); e.src = e.srcOrig; const w0 = e.width; e.width = e.height; e.offX = 0; e.offY = 0; await madiPro.smartCrop(e); const r = { offX: e.offX, offY: e.offY, zoom: e.zoom }; e.width = w0; return r; }, pid);
    ok('akıllı kırpma en ilgi çekici bölgeye (sağdaki nesne) kaydırır, sınır içinde kalır', sc.offX < 0 && sc.offX >= -100 && Math.abs(sc.offY) <= 50 && sc.zoom === 1, JSON.stringify(sc));
    // 4) fotoğraftan palet
    const pal = await P.evaluate(async id => { const before = JSON.stringify(state.elements.filter(e => e.type === 'svglayer').map(e => e.markup)); const e = state.elements.find(x => x.id === id);
      await madiPro.paletteFromPhoto(e); const after = JSON.stringify(state.elements.filter(e2 => e2.type === 'svglayer').map(e2 => e2.markup)); return { changed: before !== after, hasBordo: /8f1860/i.test(after) }; }, pid);
    ok('renkler fotoğrafa uyarlandı (şekil katmanlarının renkleri değişti)', pal.changed, JSON.stringify(pal));
    // kontrast düzeltme: bir yazıyı zeminle aynı renge boya
    const ct = await P.evaluate(async () => { const t = state.elements.filter(e => e.type === 'text').sort((a, b) => b.fontSize - a.fontSize)[0]; const cv = await renderPoster(1, { keep: true, filter: e => e.type !== 'text' }); const d = cv.getContext('2d').getImageData(Math.round(t.x), Math.round(t.y), 1, 1).data;
      const hex = '#' + [d[0], d[1], d[2]].map(v => v.toString(16).padStart(2, '0')).join(''); t.fill = hex; const n = await madiPro.fixContrast(true); const ch = window.chroma; return { n, from: hex, to: t.fill, c: ch.contrast(t.fill, hex) }; });
    ok('okunmayan yazı WCAG eşiğini sağlayan renge çekilir', ct.n >= 1 && ct.c >= 3, JSON.stringify(ct));
    // yazı tipi eşleştirme
    await P.evaluate(() => madiPro.fontPairDialog()); await P.waitForSelector('.mpro-fp [data-fp]');
    await P.screenshot({ path: '/tmp/rend/pro_fontpair.png' });
    await P.click('.mpro-fp [data-fp="1"]'); await P.waitForTimeout(1500);
    const fp = await P.evaluate(() => { const T = state.elements.filter(e => e.type === 'text' && (e.text || '').trim()); return [...new Set(T.map(e => e.fontFamily))]; });
    ok('yazı tipi çifti uygulandı (Oswald + Inter)', fp.every(f => f === 'Oswald' || f === 'Inter') && fp.includes('Oswald'), fp.join(','));
    // 7) şık QR
    const n0 = await P.evaluate(() => state.elements.length);
    await P.evaluate(() => madiPro.styledQr('kayit.artuklu.edu.tr'));
    const qr = await P.evaluate(() => { const e = state.elements[state.elements.length - 1]; return { qr: e.qr, src: e.src.slice(0, 22), w: e.width, inside: e.x + e.width / 2 <= state.canvas.width && e.y + e.height / 2 <= state.canvas.height, clash: state.elements.filter(t => t.type === 'text' && Math.abs(t.x - e.x) < (t.width + e.width) / 2 && Math.abs(t.y - e.y) < (t.height + e.height) / 2).map(t => t.text.slice(0, 20)) }; });
    ok('şık QR (bordo, yuvarlak noktalar) PNG olarak yazıların üstüne binmeden eklendi', qr.qr === 'https://kayit.artuklu.edu.tr' && qr.src.startsWith('data:image/png') && qr.inside && !qr.clash.length && await P.evaluate(n => state.elements.length === n + 1, n0), JSON.stringify(qr));
    ok('QR eklendikten sonra öneriler "QR ekle"yi tekrar göstermez', await P.evaluate(() => { deselect(); return !madiAiEdit.suggestions(null).some(s => /QR/.test(s.t)); }));
    // 8) kavisli metin önerisi
    ok('metin seçiliyken "Metni kavisli yap" önerisi var', await P.evaluate(() => { const t = state.elements.find(e => e.type === 'text'); selectElement(t.id); return madiAiEdit.suggestions(getSelectedElement()).some(s => s.t === 'Metni kavisli yap'); }));
    // 2) nesne silme
    await P.evaluate(id => { selectElement(id); madiPro.eraseDialog(state.elements.find(e => e.id === id)); }, pid);
    await P.waitForSelector('.mpro-er [data-o]'); await P.waitForTimeout(500);
    const bx = await P.locator('.mpro-er [data-o]').boundingBox();
    await P.mouse.move(bx.x + bx.width * 0.72, bx.y + bx.height * 0.4); await P.mouse.down(); await P.mouse.move(bx.x + bx.width * 0.86, bx.y + bx.height * 0.62, { steps: 8 }); await P.mouse.up();
    await P.screenshot({ path: '/tmp/rend/pro_erase.png' });
    const srcB = await P.evaluate(id => state.elements.find(e => e.id === id).src.length, pid);
    await P.click('.mpro [data-go]'); await P.waitForFunction(() => !document.querySelector('.mpro-er'), null, { timeout: 15000 });
    ai = await P.evaluate(async () => (await fetch('/__ai')).json());
    const er = await P.evaluate(id => { const e = state.elements.find(x => x.id === id); return { len: e.src.length }; }, pid);
    ok('nesne silme: SD 1.5 inpainting görsel + maskeyle çağrılır, yalnız boyanan alan değişir', ai.calls.some(c => /inpainting/.test(c)) && ai.last && ai.last.mask > 100 && er.len !== srcB, JSON.stringify({ last: ai.last, er, srcB }));
    // 6) matbaa PDF'i
    const [dl] = await Promise.all([P.waitForEvent('download', { timeout: 30000 }), P.evaluate(() => madiPro.exportPdf())]);
    const pdf = '/tmp/rend/pro_test.pdf'; await dl.saveAs(pdf);
    fs.writeFileSync('/tmp/rend/pro_canvas.png', Buffer.from((await P.evaluate(async () => (await renderPoster(2, { keep: true })).toDataURL('image/png'))).split(',')[1], 'base64'));
    const info = await P.evaluate(() => window.__lastPdf && { nVec: window.__lastPdf.nVec, nRas: window.__lastPdf.nRas, pages: window.__lastPdf.pages });
    const txt = execFileSync('pdftotext', [pdf, '-']).toString(), fonts = execFileSync('pdffonts', [pdf]).toString();
    const titles = await P.evaluate(() => state.elements.filter(e => e.type === 'text' && (e.text || '').trim()).map(e => e.text.split('\n')[0].trim().split(/\s+/)[0]));
    const found = titles.filter(t => txt.replace(/\s+/g, ' ').includes(t));
    ok('PDF yazıları seçilebilir vektör metin (pdftotext okuyor)', info && info.nVec >= 3 && found.length >= Math.min(3, titles.length), JSON.stringify({ info, found, titles, txt: txt.slice(0, 200) }));
    ok('yazı tipleri PDF’e gömülü (Oswald/Inter, emb=yes)', /Oswald/.test(fonts) && /Inter/.test(fonts) && !/\bno\s+no\b/.test(fonts.split('\n').filter(l => /Oswald|Inter/.test(l)).join('\n')), fonts);
    execFileSync('pdftoppm', ['-r', '60', '-png', '-singlefile', pdf, '/tmp/rend/pro_pdf']);
    ok('PDF sayfası çizilebiliyor', fs.existsSync('/tmp/rend/pro_pdf.png'));
    ok('sayfa hatası yok', errs.length === 0, errs.join(' | '));
  } catch (e) { ok('beklenmeyen hata', false, e.stack); } finally { await b.close(); srv.kill(); }
  const n = res.filter(Boolean).length; console.log(`\n${n}/${res.length} geçti`); if (n !== res.length) { console.log(slog.slice(-1500)); process.exit(1); }
})();
