// Arayüz cilası (polish.js): mobil üst çubuk, tek satır seçim araç çubuğu, dokunma alanları, bildirim konumu,
// ana sayfa sırası, "Kaydedildi" göstergesi, kısa ipucu, öneri grupları, zeminde kurumsal renkler. Kullanım: node tools/test_polish.js
const { chromium } = require('playwright'); const { spawn } = require('child_process'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), PORT = 3389, U = `http://127.0.0.1:${PORT}`;
const res = []; const ok = (n, c, x) => { res.push(c); console.log(c ? 'GEÇTİ' : 'KALDI', n, c ? '' : '→ ' + String(x === undefined ? '' : x).slice(0, 400)); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const dir = fs.mkdtempSync('/tmp/cfPl-');
  const srv = spawn('node', ['--disable-warning=ExperimentalWarning', path.join(ROOT, 'tools/devshim.mjs')], { cwd: ROOT, env: { ...process.env, PORT: String(PORT), DATA_DIR: dir, ADMIN_EMAIL: 'admin@test.com', ADMIN_PASSWORD: 'Test12345!', FAKE_AI: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let slog = ''; srv.stdout.on('data', d => slog += d); srv.stderr.on('data', d => slog += d);
  for (let i = 0; i < 60; i++) { try { await fetch(U + '/api/me'); break; } catch (e) { await sleep(200); } }
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }); const errs = [];
  const open = async (vp, mob) => { const ctx = await b.newContext({ viewport: vp, isMobile: !!mob, hasTouch: !!mob }); await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
    const P = await ctx.newPage(); P.on('pageerror', e => errs.push(String(e))); await P.goto(U + '/'); await P.evaluate(() => { localStorage.setItem('madi_tour_v1', '1'); localStorage.setItem('madiLiteAsk', '1'); }); await P.reload(); await P.waitForSelector('#hv2Start'); await P.waitForTimeout(1500); return P; };
  const edit = async P => { await P.evaluate(async () => { const L = await madiTplPro.buildAll({ only: ['konf-ed-1'] }); window.__madiHome.openProject({ id: 'p_pol', name: 'Cila testi tasarımı', d: L[0].d }); window.__madiHome.hide(); }); await P.waitForTimeout(1800); await P.evaluate(() => document.querySelectorAll('.mdu-tour').forEach(x => x.remove())); };
  try {
    // ---- masaüstü
    const D = await open({ width: 1440, height: 900 });
    ok('modül yüklendi', await D.evaluate(() => !!window.madiPolish));
    const gap = await D.evaluate(() => Math.round(document.querySelector('#hv2Day').getBoundingClientRect().top - document.querySelector('.hv2-fm').getBoundingClientRect().bottom));
    ok('biçim kartları ile özel gün kartı arası daraldı (74 → ≤50 px)', gap <= 50 && gap >= 24, gap);
    ok('bölüm başlıkları aynı boyda (20 px)', await D.evaluate(() => ['#hPrj h2', '#hTpl h2'].map(s => document.querySelector(s)).filter(Boolean).every(h => getComputedStyle(h).fontSize === '20px')));
    await edit(D);
    ok('"Açıldı" yerine "Kaydedildi" göstergesi', await D.evaluate(() => { const s = document.getElementById('saveStatus'); return s.textContent === 'Kaydedildi' && s.classList.contains('pl-ok') && /kaydedildi/i.test(s.title); }));
    ok('dar yapay zekâ kutusunda kısa ipucu (kesilmez)', await D.evaluate(() => { const i = document.querySelector('#aiEditBar [data-p]'); return i.clientWidth >= 250 ? i.placeholder.startsWith('Yapay zekâ ile') : i.placeholder === 'Ne değişsin?'; }));
    await D.evaluate(() => { const t = state.elements.find(e => e.type === 'text'); selectElement(t.id); }); await D.click('#aiEditBar [data-sug]'); await D.waitForTimeout(300);
    const gr = await D.evaluate(() => [...document.querySelectorAll('#aiEditBar .aie-s .aie-h')].map(h => h.textContent));
    ok('öneriler üç grupta: seçili yazı · tasarıma ekle · düzenle ve iyileştir', gr.length === 3 && /Seçili yazı/.test(gr[0]) && gr[1] === 'Tasarıma ekle' && gr[2] === 'Düzenle ve iyileştir', gr.join(' | '));
    ok('tüm öneriler panele sığar', await D.evaluate(() => { const s = document.querySelector('#aiEditBar .aie-s'); return s.scrollHeight <= s.clientHeight + 2; }));
    await D.keyboard.press('Escape'); await D.mouse.click(1400, 880);
    await D.click('button[data-tab="background"]'); await D.waitForTimeout(500);
    ok('zemin panelinde "Kurumsal renkler" en üstte, MAÜ bordo ilk sırada', await D.evaluate(() => { const b = document.getElementById('plBrand'); return !!b && b.querySelector('[data-c]').dataset.c === '#8f1860' && b.compareDocumentPosition(document.getElementById('solidColorPalette')) & Node.DOCUMENT_POSITION_FOLLOWING; }));
    const bg0 = await D.evaluate(() => state.canvas.background); await D.click('#plBrand [data-c="#c9a227"]'); await D.waitForTimeout(200);
    const bg1 = await D.evaluate(() => state.canvas.background); await D.evaluate(() => undo()); await D.waitForTimeout(200); const bg2 = await D.evaluate(() => state.canvas.background);
    ok('kurumsal renk zemine uygulanır ve geri alınabilir', bg1 === "#c9a227" && bg2 === bg0, JSON.stringify([bg0, bg1, bg2]));
    // proje varken: son projeler şablonların üstünde
    await D.click('#btnHome'); await D.waitForTimeout(2000);
    const ord = await D.evaluate(() => ['#hv2Day', '#hPrj', '#hTpl'].map(s => Math.round(document.querySelector(s).getBoundingClientRect().top)));
    ok('proje varken sıra: özel gün → son projeler → şablonlar', ord[0] < ord[1] && ord[1] < ord[2], ord);
    // ---- mobil
    const M = await open({ width: 390, height: 844 }, true);
    const chips = await M.evaluate(() => [...document.querySelectorAll('#home .hv2-ex button, #home .hv2-tools button')].map(b => Math.round(b.getBoundingClientRect().height)));
    ok('mobil örnek/kısayol düğmeleri ≥36 px', chips.length > 4 && chips.every(h => h >= 36), chips.join(','));
    ok('mobil üst yazı tek satır', await M.evaluate(() => { const s = document.querySelector('#home .hv2-hd small'); return s.getBoundingClientRect().height < 18; }));
    ok('mobil örnek satırı soldan başlar ve kaydırılabilir', await M.evaluate(() => { const r = document.querySelector('#home .hv2-ex'); return r.scrollWidth > r.clientWidth && r.firstElementChild.getBoundingClientRect().left >= 0; }));
    await edit(M);
    const hd = await M.evaluate(() => { const v = s => { const e = document.querySelector(s); return !!e && getComputedStyle(e).display !== 'none'; }; const t = document.getElementById('projectTitleInput'); return { redo: v('#btnRedo'), col: v('#colBtn'), rs: v('#v3Rs'), undo: v('#btnUndo'), tw: Math.round(t.getBoundingClientRect().width) }; });
    ok('mobil üst çubuk: Yinele/Birlikte/Boyutlandır gizli, Geri al kalır, ad okunur (≥120 px)', !hd.redo && !hd.col && !hd.rs && hd.undo && hd.tw >= 120, JSON.stringify(hd));
    await M.click('#mdiMoreBtn'); await M.waitForTimeout(250);
    const mo = await M.evaluate(() => [...document.querySelectorAll('#mdiMoreMenu .pl-mo')].filter(b => getComputedStyle(b).display !== 'none').map(b => b.textContent.trim()));
    ok('"⋯" menüsünde Yinele, Birlikte düzenle, Yeniden boyutlandır', mo.length === 3 && /Yinele/.test(mo[0]) && /Birlikte/.test(mo[1]) && /boyutlandır/.test(mo[2]), mo.join(' | '));
    await M.evaluate(() => [...document.querySelectorAll('#mdiMoreMenu .pl-mo')][1].click()); await M.waitForTimeout(300);
    ok('menüden "Birlikte düzenle" oturum penceresini açar', await M.evaluate(() => !!document.querySelector('.col-ov')));
    await M.evaluate(() => document.querySelector('.col-ov').remove());
    await M.evaluate(() => { const t = state.elements.find(e => e.type === 'text'); selectElement(t.id); }); await M.waitForTimeout(1200);
    const tb = await M.evaluate(() => { const t = document.getElementById('contextToolbar'), q = document.getElementById('mobileQuickBar'); const r = t.getBoundingClientRect(); return { inside: !!q && q.parentNode === t, h: Math.round(r.height), scroll: t.scrollWidth > t.clientWidth, font: !!t.querySelector('select'), rows: [...document.querySelectorAll('#mobileQuickBar, #contextToolbar')].filter(e => e.getBoundingClientRect().height > 0).length }; });
    ok('metin seçilince tek satır araç çubuğu (hızlı kontroller içinde, yazı tipi kaydırınca erişilir)', tb.inside && tb.h <= 56 && tb.scroll && tb.font, JSON.stringify(tb));
    const small = await M.evaluate(() => [...document.querySelectorAll('#contextToolbar button, #v3Qa button, #pageBar button, #aiEditBar button')].filter(b => { const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (r.height < 35.5); }).map(b => (b.title || b.textContent).trim().slice(0, 16) + ':' + Math.round(b.getBoundingClientRect().height)));
    ok('mobil editör düğmeleri ≥36 px', small.length === 0, small.join(', '));
    await M.evaluate(() => toast('Deneme bildirimi', 4000)); await M.waitForTimeout(350);
    const tp = await M.evaluate(() => { const t = document.getElementById('advToast').getBoundingClientRect(), a = document.getElementById('aiEditBar').getBoundingClientRect(); return { tb: Math.round(t.bottom), at: Math.round(a.top) }; });
    ok('mobilde bildirim yapay zekâ kutusunun üstünde kalır', tp.tb <= tp.at, JSON.stringify(tp));
    ok('mobil dar kutuda kısa ipucu', await M.evaluate(() => document.querySelector('#aiEditBar [data-p]').placeholder === 'Ne değişsin?'));
    await M.evaluate(() => deselect()); await M.waitForTimeout(900);
    ok('seçim kalkınca hızlı kontroller de gizlenir', await M.evaluate(() => { const q = document.getElementById('mobileQuickBar'); return !q || q.classList.contains('hidden') || q.getBoundingClientRect().height === 0; }));
    ok('sayfa hatası yok', errs.length === 0, errs.join(' | '));
  } catch (e) { ok('beklenmeyen hata', false, e.stack); } finally { await b.close(); srv.kill(); }
  const n = res.filter(Boolean).length; console.log(`\nCİLA: ${n}/${res.length} geçti`); if (n !== res.length) { console.log(slog.slice(-1200)); process.exit(1); }
})();
