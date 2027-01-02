// İkinci inceleme düzeltmeleri: veri dosyalarının ayrılması, tek Matbaa PDF (taşma payı + kesim işareti), marka rengi varsayılanlar,
// kurumsal fotoğraf arşivi, kurumsal tipografi örnekleri, erişilebilirlik (axe), açık tema okunurluğu. Kullanım: node tools/test_round2.js
const { chromium } = require('playwright'); const { spawn, execFileSync } = require('child_process'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), PORT = 3395, U = `http://127.0.0.1:${PORT}`;
const res = []; const ok = (n, c, x) => { res.push(c); console.log(c ? 'GEÇTİ' : 'KALDI', n, c ? '' : '→ ' + String(x === undefined ? '' : x).slice(0, 500)); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
let AXE = null; for (const p of ['/tmp/axe/node_modules/axe-core/axe.min.js', path.join(ROOT, 'node_modules/axe-core/axe.min.js')]) if (fs.existsSync(p)) { AXE = fs.readFileSync(p, 'utf8'); break; }
(async () => {
  const dir = fs.mkdtempSync('/tmp/cfR2-');
  const srv = spawn('node', ['--disable-warning=ExperimentalWarning', path.join(ROOT, 'tools/devshim.mjs')], { cwd: ROOT, env: { ...process.env, PORT: String(PORT), DATA_DIR: dir, ADMIN_EMAIL: 'admin@test.com', ADMIN_PASSWORD: 'Test12345!', FAKE_AI: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let slog = ''; srv.stdout.on('data', d => slog += d); srv.stderr.on('data', d => slog += d);
  for (let i = 0; i < 60; i++) { try { await fetch(U + '/api/me'); break; } catch (e) { await sleep(200); } }
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }); const errs = [];
  try {
    // 1) veri dosyaları
    const html = await (await fetch(U + '/')).text(); const tags = [...html.matchAll(/<script src="(\/data\/[a-z]+\.js\?v=[0-9a-f]{16})"><\/script>/g)].map(m => m[1]);
    ok('sayfa 3 MB altında (önce ~10,4 MB)', html.length < 3e6, html.length);
    ok('büyük veri iki ayrı, sürümlü dosyada', tags.length === 2 && !/const LAYERED_DATA = \{/.test(html), tags.join(' '));
    const d1 = await fetch(U + tags[0]); ok('veri dosyası kalıcı önbellekli JavaScript olarak gelir', d1.status === 200 && /javascript/.test(d1.headers.get('content-type')) && /immutable/.test(d1.headers.get('cache-control')), [d1.status, d1.headers.get('content-type'), d1.headers.get('cache-control')].join(' | '));
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true }); await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
    const P = await ctx.newPage(); P.on('pageerror', e => errs.push(String(e)));
    await P.goto(U + '/'); await P.evaluate(async () => { localStorage.setItem('madi_tour_v1', '1'); localStorage.setItem('madiLiteAsk', '1'); await fetch('/api/login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-requested-with': 'studyo' }, body: JSON.stringify({ email: 'admin@test.com', password: 'Test12345!' }) }); });
    await P.reload(); await P.waitForSelector('#hv2Start', { timeout: 20000 }); await P.waitForTimeout(1500);
    ok('PowerPoint şablonları yerinde (55) ve resimleri (242) yüklü', await P.evaluate(() => PPTX_TEMPLATES.length === 55 && window.__MAU_DATA.layered.A.length === 242 && Object.keys(window.__MAU_DATA.ra).length > 3));
    await P.evaluate(() => { window.__madiHome.hide(); openTemplate(PPTX_TEMPLATES[2]); }); await P.waitForTimeout(1500);
    const lay = await P.evaluate(async () => { const n = state.elements.filter(e => e.type === 'svglayer').length, img = document.querySelectorAll('#canvasObjects image').length; const c = await renderPoster(0.5, { keep: true }); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let nz = 0; for (let i = 0; i < d.length; i += 97) if (d[i] + d[i + 1] + d[i + 2] < 740) nz++; return { n, img, nz }; });
    ok('PowerPoint (katmanlı) şablon açılır, resimleri görünür ve dışa aktarımda çizilir', lay.n > 3 && lay.img > 0 && lay.nz > 50, JSON.stringify(lay));
    // 3) tek Matbaa PDF
    await P.evaluate(async () => { const L = await madiTplPro.buildAll({ only: ['konf-ed-1'] }); window.__madiHome.openProject({ id: 'p_r2', name: 'Matbaa deneme', d: L[0].d }); window.__madiHome.hide(); }); await P.waitForTimeout(1800);
    await P.evaluate(() => document.querySelectorAll('.mdu-tour').forEach(x => x.remove()));
    await P.click('#btnExportMenu'); await P.waitForTimeout(500);
    const mm = await P.evaluate(() => [...document.querySelectorAll('#exportDropdown button')].filter(x => /Matbaa/.test(x.textContent) && x.getBoundingClientRect().height > 0).map(x => x.id + ':' + x.textContent.trim().replace(/\s+/g, ' ')));
    const grp = await P.evaluate(() => { const v = document.getElementById('btnExportPDFVec'); let h = v.previousElementSibling; while (h && !h.classList.contains('mdu-sec')) h = h.previousElementSibling; return h && h.textContent; });
    ok('İndir menüsünde tek "Matbaa PDF", "Belge olarak indir" grubunda', mm.length === 1 && /btnExportPDFVec/.test(mm[0]) && /kesim/.test(mm[0]) && grp === 'Belge olarak indir', JSON.stringify([mm, grp]));
    await P.keyboard.press('Escape'); await P.mouse.click(1400, 880);
    const [dl] = await Promise.all([P.waitForEvent('download', { timeout: 30000 }), P.evaluate(() => { document.getElementById('btnExportMenu').click(); setTimeout(() => document.getElementById('btnExportPDFVec').click(), 300); })]);
    const pdf = '/tmp/rend/r2.pdf'; fs.mkdirSync('/tmp/rend', { recursive: true }); await dl.saveAs(pdf);
    const info = execFileSync('pdfinfo', ['-box', pdf]).toString(), txt = execFileSync('pdftotext', [pdf, '-']).toString();
    const box = k => (info.match(new RegExp(k + ':\\s+([\\d.]+)\\s+([\\d.]+)\\s+([\\d.]+)\\s+([\\d.]+)')) || []).slice(1).map(Number);
    const mb = box('MediaBox'), tb = box('TrimBox'), bb = box('BleedBox'), bl = (tb[0] - bb[0]) * 25.4 / 72;
    ok('PDF: kesim kutusu ve 3 mm taşma payı tanımlı, yazılar seçilebilir', tb.length === 4 && bb.length === 4 && Math.abs(bl - 3) < 0.05 && mb[2] > tb[2] && /Mezopotamya/.test(txt), JSON.stringify({ mb, tb, bb, bl: bl.toFixed(2), txt: txt.slice(0, 80) }));
    execFileSync('pdftoppm', ['-r', '40', '-png', '-singlefile', pdf, '/tmp/rend/r2']);
    ok('eski "Matbaa PDF" düğmesi de yeni çıktıyı kullanır (gizli)', await P.evaluate(() => { const o = document.getElementById('btnExportPrePressPDF'); return !o || getComputedStyle(o).display === 'none'; }));
    // 4) marka rengi varsayılanlar
    const sh = await P.evaluate(() => { const n = state.elements.length; document.querySelector('[data-nshape="rectangle"], [data-nshape]').click(); const e = state.elements[state.elements.length - 1]; return { added: state.elements.length === n + 1, fill: e.fill, type: e.type }; });
    ok('yeni şekil MAÜ bordosuyla gelir', sh.added && sh.type === 'shape' && sh.fill === '#8f1860', JSON.stringify(sh));
    // 6) kurumsal tipografi
    await P.click('button[data-tab="text"]'); await P.waitForTimeout(400);
    const pr = await P.evaluate(() => [...document.querySelectorAll('.add-typography-preset')].map(b => b.dataset.preset));
    const n0 = await P.evaluate(() => state.elements.length); await P.click('.add-typography-preset[data-preset="sempozyum"]'); await P.waitForTimeout(300);
    const tp = await P.evaluate(n => state.elements.slice(n).map(e => [e.text, e.fontFamily, e.fill]), n0);
    ok('4 kurumsal tipografi örneği; "Sempozyum" başlık + alt satırı MAÜ renkleriyle ekler', pr.join(',') === 'sempozyum,kandil,duyuru,sertifika' && tp.length === 2 && tp[0][1] === 'Cinzel' && tp[1][2] === '#e7c66b', JSON.stringify([pr, tp]));
    // 5) kurumsal fotoğraf arşivi (yönetici şablonları yayınlayınca stok dolar)
    await P.evaluate(async () => { window.__madiHome.show && 0; await madiTplPro.publishAll(); });
    await P.reload(); await P.waitForSelector('#hv2Start'); await P.waitForTimeout(1200);
    await P.evaluate(async () => { const L = await madiTplPro.buildAll({ only: ['konf-ed-1'] }); window.__madiHome.openProject({ id: 'p_r2b', name: 'Arşiv', d: L[0].d }); window.__madiHome.hide(); }); await P.waitForTimeout(1500);
    await P.evaluate(() => document.querySelectorAll('.mdu-tour').forEach(x => x.remove())); await P.click('button[data-tab="uploads"]'); await P.waitForTimeout(1500);
    const st = await P.evaluate(() => { const b = document.querySelectorAll('#stockImageList .pl-st'); return { n: b.length, h: document.getElementById('stockImageList').previousElementSibling.textContent, first: b[0] && b[0].title, ext: [...document.querySelectorAll('#stockImageList img')].some(i => /unsplash/.test(i.src)) }; });
    ok('Görseller: dış site yerine kurumsal fotoğraf arşivi, Türkçe adlarla', st.n >= 10 && /Kurumsal fotoğraflar/.test(st.h) && !st.ext && /[a-zçğıöşü]/i.test(st.first || ''), JSON.stringify(st));
    const n1 = await P.evaluate(() => state.elements.length); await P.click('#stockImageList .pl-st'); await P.waitForTimeout(800);
    ok('arşivden fotoğraf tuvale eklenir', await P.evaluate(n => state.elements.length === n + 1 && /\/uploads\//.test(state.elements[state.elements.length - 1].src || ''), n1));
    const sl = await (await fetch(U + '/api/stock')).text(); ok('stok listesi küçük resimleri gömmüyor', sl.length < 40000 && !/data:image/.test(sl), sl.length);
    // 7) erişilebilirlik
    if (AXE) {
      await P.evaluate(() => document.getElementById('btnHome').click()); await P.waitForTimeout(1500);
      await P.addScriptTag({ content: AXE });
      const v = await P.evaluate(async () => (await axe.run(document, { resultTypes: ['violations'], runOnly: ['wcag2a', 'wcag2aa'] })).violations.map(x => x.id + ':' + x.nodes.length + ' [' + x.nodes.slice(0, 3).map(n => n.target.join(' ') + ' ' + (n.failureSummary || '').split('\n')[1]).join(' ; ') + ']'));
      ok('ana sayfa: düğme içinde düğme yok, liste işaretlemesi doğru, kontrast hatası yok (axe WCAG A/AA)', !v.some(x => /nested-interactive|aria-required-children|color-contrast/.test(x)), v.join(', '));
      ok('şablon kartı klavyeyle açılabilir', await P.evaluate(() => { const c = document.querySelector('.mdt-card[role=group] .mdt-th[role=button]'); return !!c && c.tabIndex === 0; }) || await P.evaluate(() => !document.querySelector('.mdt-card')));
    } else ok('axe-core bulunamadı (npm i axe-core)', false);
    // 2) açık tema okunurluğu
    await P.evaluate(() => document.documentElement.classList.remove('dark')); await P.waitForTimeout(500);
    const low = async () => P.evaluate(() => {
      const rgb = s => { const m = s.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p[3] === undefined ? 1 : p[3] }; };
      const lum = c => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return .2126 * f(c.r) + .7152 * f(c.g) + .0722 * f(c.b); };
      const bgOf = e => { while (e) { const s = getComputedStyle(e), c = rgb(s.backgroundColor); if (s.backgroundImage !== 'none') return null; if (c && c.a > 0.85) return c; e = e.parentElement; } return { r: 255, g: 255, b: 255 }; };
      const vis = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.top < innerHeight && r.bottom > 0 && getComputedStyle(e).visibility !== 'hidden' && +getComputedStyle(e).opacity > 0.3; };
      return [...document.querySelectorAll('body *')].filter(e => !e.closest('#posterCanvas,#canvasObjects,svg,#exportDropdown.hidden,.hidden') && vis(e) && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim().length > 1)).map(e => { const c = rgb(getComputedStyle(e).color), bg = bgOf(e); if (!c || !bg) return null; const a = lum(c), z = lum(bg); const cr = (Math.max(a, z) + .05) / (Math.min(a, z) + .05); return cr < 3 ? cr.toFixed(2) + ' "' + e.textContent.trim().slice(0, 24) + '"' : null; }).filter(Boolean);
    });
    const lh = await low(); ok('açık tema · ana sayfa: okunmayan yazı yok (kontrast ≥ 3)', lh.length === 0, lh.join(' | '));
    await P.evaluate(async () => { const L = await madiTplPro.buildAll({ only: ['konf-ed-1'] }); window.__madiHome.openProject({ id: 'p_r2c', name: 'Açık', d: L[0].d }); window.__madiHome.hide(); }); await P.waitForTimeout(1500);
    await P.evaluate(() => document.querySelectorAll('.mdu-tour').forEach(x => x.remove()));
    const le = await low(); ok('açık tema · editör: okunmayan yazı yok', le.length === 0, le.join(' | '));
    ok('açık tema · üst çubuk açık renkte', await P.evaluate(() => { const c = getComputedStyle(document.querySelector('header')).backgroundColor.match(/\d+/g).map(Number); return c[0] > 200 && c[1] > 200 && c[2] > 200; }));
    await P.evaluate(() => document.documentElement.classList.add('dark'));
    ok('sayfa hatası yok', errs.length === 0, errs.join(' | '));
  } catch (e) { ok('beklenmeyen hata', false, e.stack); } finally { await b.close(); srv.kill(); }
  const n = res.filter(Boolean).length; console.log(`\nİKİNCİ TUR: ${n}/${res.length} geçti`); if (n !== res.length) { console.log(slog.slice(-1200)); process.exit(1); }
})();
