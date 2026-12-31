// Tema 3 (zinc) + Canva uyarlamaları testleri. Kullanım: node tools/test_theme_v3.js
const { chromium } = require('playwright'); const { spawn } = require('child_process'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), PORT = 3373, U = `http://127.0.0.1:${PORT}`;
const res = []; const ok = (n, c, x) => { res.push(c); console.log(c ? 'GEÇTİ' : 'KALDI', n, c ? '' : '→ ' + String(x === undefined ? '' : x).slice(0, 300)); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const dir = fs.mkdtempSync('/tmp/cfT-');
  const srv = spawn('node', ['--disable-warning=ExperimentalWarning', path.join(ROOT, 'tools/devshim.mjs')], { cwd: ROOT, env: { ...process.env, PORT: String(PORT), DATA_DIR: dir, ADMIN_EMAIL: 'admin@test.com', ADMIN_PASSWORD: 'Admin12345', FAKE_AI: '1' } });
  for (let i = 0; i < 60; i++) { try { await fetch(U + '/api/me'); break; } catch (e) { await sleep(200); } }
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const errs = [];
  const open = async (vp, mobile) => { const ctx = await b.newContext({ viewport: vp, isMobile: !!mobile, hasTouch: !!mobile }); await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort()); const p = await ctx.newPage(); p.on('pageerror', e => errs.push(String(e))); p.on('dialog', d => d.accept()); await p.goto(U + '/', { waitUntil: 'load' }); await p.evaluate(async () => { localStorage.setItem('madi_tour_v1', '1'); return (await fetch('/api/login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-requested-with': 'studyo' }, body: JSON.stringify({ email: 'admin@test.com', password: 'Admin12345' }) })).status; }); await p.reload({ waitUntil: 'load' }); await p.waitForSelector('#hv2Start', { timeout: 15000 }); await p.waitForTimeout(1200); await p.evaluate(() => document.querySelectorAll('.mdu-tour').forEach(x => x.remove())); return p; };
  const edit = async p => { await p.evaluate(async () => { await startNewDesign({ w: 1080, h: 1350 }, { title: 'T' }); window.__madiHome.hide(); }); await p.waitForTimeout(900); await p.evaluate(() => document.querySelectorAll('.mdu-tour').forEach(x => x.remove())); };
  const sel = async p => { await p.evaluate(() => { addTextElement(); }); await p.waitForTimeout(700); };
  try {
    const p = await open({ width: 1440, height: 900 });
    ok('modül yüklü', await p.evaluate(() => !!window.madiThemeV3));
    ok('ana sayfa koyu kabuk + Firefly esintili panel', await p.evaluate(() => document.body.classList.contains('v3-ff') && getComputedStyle(document.getElementById('home')).backgroundColor === 'rgb(10, 10, 11)' && parseFloat(getComputedStyle(document.querySelector('#home main.mn')).borderTopLeftRadius) >= 12), await p.evaluate(() => getComputedStyle(document.getElementById('home')).backgroundColor));
    await edit(p);
    let s = await p.evaluate(() => ({ nosel: document.body.classList.contains('v3-nosel'), bar: getComputedStyle(document.getElementById('contextToolbar')).opacity + '/' + getComputedStyle(document.getElementById('contextToolbar')).pointerEvents, ap: !!document.getElementById('v3AddPage'), rs: !!document.getElementById('v3Rs') }));
    ok('seçim yokken bağlam çubuğu gizli', s.nosel && s.bar === '0/none', JSON.stringify(s));
    ok('"+ Sayfa ekle" ve "Yeniden boyutlandır" görünür', s.ap && s.rs, JSON.stringify(s));
    await sel(p);
    s = await p.evaluate(() => { const t = document.getElementById('contextToolbar').getBoundingClientRect(), v = document.getElementById('canvasViewport').getBoundingClientRect(), q = document.getElementById('v3Qa'), sb = document.getElementById('selectionBox').getBoundingClientRect(), qr = q.getBoundingClientRect(); return { float: document.body.classList.contains('v3-float'), inVp: t.left >= v.left - 1 && t.right <= v.right + 1, qa: getComputedStyle(q).display !== 'none', below: qr.top >= sb.bottom - 2 || qr.bottom <= sb.top + 2 }; });
    ok('seçimde bağlam çubuğu tuvalin üstünde yüzer', s.float && s.inVp, JSON.stringify(s));
    ok('seçimin altında/üstünde hızlı eylem çubuğu (üst üste binmez)', s.qa && s.below, JSON.stringify(s));
    const n0 = await p.evaluate(() => state.elements.length);
    await p.click('#v3Qa [data-q="dup"]'); await p.waitForTimeout(400);
    ok('hızlı eylem: çoğalt', await p.evaluate(() => state.elements.length) === n0 + 1);
    await p.click('#v3Qa [data-q="lock"]'); await p.waitForTimeout(300);
    ok('hızlı eylem: kilitle', await p.evaluate(() => !!(getSelectedElement() || {}).locked));
    await p.click('#v3Qa [data-q="lock"]'); await p.waitForTimeout(300);
    await p.click('#v3Qa [data-q="del"]'); await p.waitForTimeout(400);
    ok('hızlı eylem: sil', await p.evaluate(() => state.elements.length) === n0, await p.evaluate(() => state.elements.length));
    await sel(p); await p.click('#v3Qa [data-q="ai"]'); await p.waitForTimeout(600);
    ok('hızlı eylem: yapay zekâ metin penceresi', await p.evaluate(() => !!document.querySelector('.mpl-ov, .mpl-md, [data-mpl]')));
    await p.keyboard.press('Escape'); await p.evaluate(() => document.querySelectorAll('.mpl-ov').forEach(x => x.remove()));
    await p.click('#v3Rs'); await p.waitForTimeout(250);
    ok('yeniden boyutlandır menüsü 4 seçenek', await p.evaluate(() => document.querySelectorAll('#v3RsM [data-r]').length) === 4);
    await p.click('#v3RsM [data-r="size"]'); await p.waitForTimeout(500);
    ok('"Boyut" bölmesini açar', await p.evaluate(() => { const x = document.getElementById('pane-size'); return !!x && getComputedStyle(x).display !== 'none' && x.getBoundingClientRect().height > 0; }));
    await p.evaluate(() => { try { deselectAll && deselectAll(); } catch (e) { } try { state.selectedId = null; renderAllElements(); } catch (e) { } }); await p.mouse.click(1400, 450); const pg = await p.evaluate(() => allPages().length); await p.evaluate(() => { const z = document.getElementById('btnZoomOut'); for (let i = 0; i < 4; i++) z && z.click(); }); await p.waitForTimeout(500); await p.click('#v3AddPage'); await p.waitForTimeout(700);
    ok('"+ Sayfa ekle" sayfa ekler', await p.evaluate(() => allPages().length) === pg + 1);
    await p.click('[data-tab="templates"]').catch(() => {}); await p.waitForTimeout(400);
    ok('şablon araçları kapalı açılır kutuda; açınca düğmeler görünür', await p.evaluate(() => { const a = document.getElementById('tplActions'), b = document.getElementById('v3TplTools'); const c0 = a.getBoundingClientRect().height === 0; b.click(); const c1 = ['tplBlank', 'tplNew', 'tplCat'].every(i => document.getElementById(i).getBoundingClientRect().height > 0); b.click(); return c0 && c1; }));
    ok('başlıkta yinelenen düğmeler gizli, ⋯ menüsünde var', await p.evaluate(() => ['btnNewDesign', 'btnToggleTheme', 'btnHelp'].every(i => !document.getElementById(i) || getComputedStyle(document.getElementById(i)).display === 'none') && document.querySelectorAll('#mdiMoreMenu .mo').length >= 3));
    ok('MAÜ Kurum başlıkta yok, ⋯ menüsünden açılır', await p.evaluate(() => getComputedStyle(document.getElementById('mkuBtn')).display === 'none'));
    await p.click('#mdiMoreBtn'); await p.waitForTimeout(250); await p.click('#v3Kurum'); await p.waitForTimeout(300);
    ok('⋯ › Kurum menüsü ⋯ düğmesinin altında açılır', await p.evaluate(() => { const pp = document.querySelector('.mku-pop.mku-menu'), r = document.getElementById('mdiMoreBtn').getBoundingClientRect(); if (!pp) return false; const q = pp.getBoundingClientRect(); return q.top >= r.bottom && q.top < r.bottom + 20 && pp.querySelectorAll('.mku-sw button').length >= 3; }));
    await p.mouse.click(1380, 500); await p.waitForTimeout(250);
    ok('Sunum başlıkta yok', await p.evaluate(() => getComputedStyle(document.getElementById('btnStartPresent')).display === 'none'));
    await p.click('#mdiMoreBtn'); await p.waitForTimeout(250); await p.click('#v3Sunum'); await p.waitForTimeout(800);
    await p.waitForSelector('#presSlideImg', { timeout: 8000 }).catch(() => { }); const pr = await p.evaluate(() => !!document.getElementById('presSlideImg'));
    ok('⋯ › Sunum modu sunumu açar', pr);
    await p.keyboard.press('Escape'); await p.waitForTimeout(500);
    await p.click('#mdiMoreBtn'); await p.waitForTimeout(250); const th0 = await p.evaluate(() => document.documentElement.classList.contains('dark'));
    await p.evaluate(() => [...document.querySelectorAll('#mdiMoreMenu button')].find(b => /tema/i.test(b.textContent)).click()); await p.waitForTimeout(300);
    ok('⋯ menüsünden tema değişir', await p.evaluate(() => document.documentElement.classList.contains('dark')) !== th0);
    await p.evaluate(() => { if (!document.documentElement.classList.contains('dark')) document.getElementById('btnToggleTheme').click(); });
    await p.evaluate(() => { const e = state.elements.find(x => x.type === 'text'); if (e) selectElement(e.id); });
    await p.waitForTimeout(400); await p.mouse.click(1380, 500); await p.waitForTimeout(500);
    ok('boşluğa tıklayınca bağlam çubuğu kapanır', await p.evaluate(() => document.body.classList.contains('v3-nosel')));
    // kapatma anahtarı
    await p.evaluate(() => localStorage.setItem('madiThemeV3', '0')); await p.reload({ waitUntil: 'load' }); await p.waitForTimeout(1500);
    ok('localStorage madiThemeV3=0 ile kapanır', await p.evaluate(() => !document.getElementById('v3Css') && !document.getElementById('v3Rs')));
    await p.evaluate(() => localStorage.removeItem('madiThemeV3'));
    // mobil
    const m = await open({ width: 390, height: 844 }, true); await edit(m); await sel(m);
    const mm = await m.evaluate(() => { const t = document.getElementById('contextToolbar').getBoundingClientRect(); return { w: t.width, sw: document.documentElement.scrollWidth }; });
    ok('mobil: yatay taşma yok', mm.sw <= 392, JSON.stringify(mm));
    ok('sayfa hatası yok', errs.length === 0, errs.join(' | '));
  } catch (e) { ok('beklenmeyen hata', false, e.stack); }
  await b.close(); srv.kill();
  const g = res.filter(Boolean).length; console.log(`\nSonuç: ${g}/${res.length}`); process.exit(g === res.length ? 0 : 1);
})();
