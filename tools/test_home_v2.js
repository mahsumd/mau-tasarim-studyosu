// Ana sayfa 2.0 + editör rehberi arayüz testleri. Kullanım: node tools/test_home_v2.js
const { chromium } = require('playwright'); const { spawn } = require('child_process'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), PORT = 3372, U = `http://127.0.0.1:${PORT}`;
const res = []; const ok = (n, c, x) => { res.push(c); console.log(c ? 'GEÇTİ' : 'KALDI', n, c ? '' : '→ ' + String(x === undefined ? '' : x).slice(0, 300)); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const dir = fs.mkdtempSync('/tmp/cfH-');
  const srv = spawn('node', ['--disable-warning=ExperimentalWarning', path.join(ROOT, 'tools/devshim.mjs')], { cwd: ROOT, env: { ...process.env, PORT: String(PORT), DATA_DIR: dir, ADMIN_EMAIL: 'admin@test.com', ADMIN_PASSWORD: 'Admin12345', FAKE_AI: '1' } });
  for (let i = 0; i < 60; i++) { try { await fetch(U + '/api/me'); break; } catch (e) { await sleep(200); } }
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const errs = [];
  const open = async (vp, mobile) => { const ctx = await b.newContext({ viewport: vp, isMobile: !!mobile, hasTouch: !!mobile }); await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort()); const p = await ctx.newPage(); p.on('pageerror', e => errs.push(String(e))); p.on('dialog', d => d.accept('Bahar şenliği afişi')); await p.goto(U + '/', { waitUntil: 'load' }); await p.evaluate(async () => (await fetch('/api/login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-requested-with': 'studyo' }, body: JSON.stringify({ email: 'admin@test.com', password: 'Admin12345' }) })).status); await p.reload({ waitUntil: 'load' }); await p.waitForSelector('#hv2Start', { timeout: 15000 }); await p.waitForTimeout(1500); return p; };
  try {
    const p = await open({ width: 1440, height: 900 });
    const v = await p.evaluate(() => { const vis = s => { const e = document.querySelector(s); return !!e && e.getBoundingClientRect().height > 0 && getComputedStyle(e).display !== 'none'; }; return { start: vis('#hv2Start'), hero: vis('#home section.hero'), qa: vis('#hQa'), aside: vis('#home aside.rc'), cats: vis('#hSb h6.ct'), day: vis('#hv2Day'), nav: vis('#hv2Nav'), core: document.querySelectorAll('#hv2Start .hv2-fm [data-fm]:not(.more)').length, newBtn: !!document.getElementById('hNew'), hAi: !!document.getElementById('hAi') }; });
    ok('masaüstü: yeni başlangıç alanı görünür; hero, hızlı kartlar, sağ sütun ve kategori listesi gizli', v.start && !v.hero && !v.qa && !v.aside && !v.cats && v.day && !v.nav, JSON.stringify(v));
    ok('eski öğeler DOM\'da korunur (#hNew, #hAi)', v.newBtn && v.hAi);
    ok('5 temel biçim kartı', v.core === 5, v.core);
    await p.click('#hv2Start [data-v="more"]'); ok('"Tüm biçimler" ek biçimleri açar', await p.evaluate(() => [...document.querySelectorAll('#hv2Start .more')].every(x => getComputedStyle(x).display !== 'none')));
    const order = await p.evaluate(() => ['#hv2Start', '#hv2Day', '#hPrj', '#hTpl'].map(s => Math.round(document.querySelector(s).getBoundingClientRect().top)));
    ok('sıra: başlangıç → özel gün → son projeler → şablonlar', order.every((y, i) => i === 0 || y > order[i - 1]), order);
    ok('boş projelerde davet kartı', await p.$('#hPg .hv2-pe') !== null);
    await p.click('#hv2Start [data-ex="1"]'); ok('örnek istek kutuyu doldurur', await p.evaluate(() => /Miraç Kandili/.test(document.getElementById('hv2Q').value)));
    const tp = await p.evaluate(() => { const g = document.getElementById('hTg'); const vis = () => [...g.children].filter(x => x.classList.contains('tc') && getComputedStyle(x).display !== 'none').length; const a = vis(); document.getElementById('hv2TplMore').click(); const b2 = vis(); document.getElementById('hv2TplMore').click(); return [a, b2, vis()]; });
    ok('şablonlar önce 12 kart, "daha fazla" ile tümü', tp[0] === 12 && tp[1] > 12 && tp[2] === 12, tp);
    ok('sol menü gruplu (Tasarım, Kurum, Araçlar) ve tüm bağlantılar duruyor', await p.evaluate(() => document.querySelectorAll('#hSb .hv2-sg').length === 3 && ['home','tpl','prj','brand','ai','stock','pdf','vid','team','cal','fav','bin','adm'].every(k => document.querySelector('#hSb [data-g="' + k + '"]'))));
    ok('alt bilgi', await p.$('#hv2Foot') !== null);
    // yapay zekâ isteği
    await p.fill('#hv2Q', '12 Mayıs 2027 saat 14:00 Kongre Merkezi yapay zekâ semineri'); await p.selectOption('#hv2F', 'a4'); await p.click('#hv2Start .hv2-go');
    await p.waitForSelector('.mdt-ai [data-f="title"]', { timeout: 10000 });
    const f = await p.evaluate(() => ({ raw: document.querySelector('.mdt-ai [data-f="raw"]').value, fmt: document.querySelector('.mdt-ai [data-f="fmt"]').value }));
    ok('"Tasarla" tasarım asistanını istek ve biçimle açar', /Kongre Merkezi/.test(f.raw) && f.fmt === 'a4', JSON.stringify(f));
    await p.waitForTimeout(800); await p.evaluate(() => document.querySelector('.mdt-ai [data-ai="close"]').click());
    // Enter ile gönder
    await p.fill('#hv2Q', 'Bahar şenliği'); await p.press('#hv2Q', 'Enter'); await p.waitForSelector('.mdt-ai', { timeout: 8000 });
    ok('Enter ile gönderilir', true); await p.waitForTimeout(600); await p.evaluate(() => document.querySelector('.mdt-ai [data-ai="close"]').click());
    // özel gün şeridi
    await p.click('#hv2Day .hv2-dp'); await p.waitForSelector('.mdt-ai [data-f="raw"]', { timeout: 8000 });
    ok('özel gün şeridi tebrik tasarımını başlatır', await p.evaluate(() => /Mardin Artuklu/.test(document.querySelector('.mdt-ai [data-f="raw"]').value)));
    await p.waitForTimeout(600); await p.evaluate(() => document.querySelector('.mdt-ai [data-ai="close"]').click());
    await p.click('#hv2Start [data-v="cal"]'); await p.waitForSelector('.mpl-cal'); ok('kısayol: özel günler takvimi', true); await p.evaluate(() => document.querySelector('.mpl-md').remove());
    // sol menü Hızlı Başlat → yeni kutu
    await p.click('#hSb [data-g="ai"]'); await p.waitForTimeout(500); ok('sol menü "Hızlı Başlat" yeni kutuya odaklanır', await p.evaluate(() => document.activeElement && document.activeElement.id === 'hv2Q'));
    // biçim kartı → boş tasarım
    await p.click('#hv2Start [data-fm="1"]'); await p.waitForTimeout(1500);
    const d = await p.evaluate(() => ({ w: state.canvas.width, h: state.canvas.height, home: document.body.classList.contains('home-open') }));
    ok('"Hikâye / Reels" kartı 9:16 boş tasarım açar', Math.abs(d.w / d.h - 1080 / 1920) < 0.01 && !d.home, JSON.stringify(d));
    await p.evaluate(() => document.querySelectorAll('.mdu-tour').forEach(x => x.remove()));
    await p.waitForSelector('#hv2Guide', { timeout: 5000 }).catch(() => { });
    ok('editör: boş tuvalde başlangıç rehberi', await p.$('#hv2Guide') !== null);
    await p.click('#hv2Guide [data-eg="text"]'); await p.waitForTimeout(400);
    ok('rehber › "Başlık ekle" metin ekler ve rehber kapanır', await p.evaluate(() => state.elements.length === 1 && state.elements[0].type === 'text' && !document.getElementById('hv2Guide')));
    await p.waitForTimeout(1200); ok('öğe varken rehber yeniden açılmaz', await p.$('#hv2Guide') === null);
    ok('MAÜ düğmesi açıklayıcı adla', await p.evaluate(() => /Kurum/.test(document.getElementById('mkuBtn').textContent)));
    ok('editör filtre çipleri alta kayar (kesilmez)', await p.evaluate(() => { const e = document.getElementById('tplFmts'); return !e || getComputedStyle(e).flexWrap === 'wrap'; }));
    // mobil
    const m = await open({ width: 390, height: 844 }, true);
    const mv = await m.evaluate(() => { const vis = s => { const e = document.querySelector(s); return !!e && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().height > 0; }; const q = document.getElementById('hQ').getBoundingClientRect(); return { nav: vis('#hv2Nav'), sb: vis('#hSb'), qW: Math.round(q.width), over: document.documentElement.scrollWidth > innerWidth + 1, fm: getComputedStyle(document.querySelector('.hv2-fm')).overflowX }; });
    ok('mobil: alt gezinme var, yan menü gizli, arama tam genişlik, yatay taşma yok', mv.nav && !mv.sb && mv.qW > 330 && !mv.over && mv.fm === 'auto', JSON.stringify(mv));
    await m.click('#hv2Nav [data-bn="new"]'); await m.waitForTimeout(700); ok('mobil "Yeni" isteğe odaklanır', await m.evaluate(() => document.activeElement && document.activeElement.id === 'hv2Q'));
    await m.click('#hv2Nav [data-bn="cal"]'); await m.waitForSelector('.mpl-cal'); ok('mobil "Takvim" özel günleri açar', true);
    ok('sayfa hatası yok', errs.length === 0, errs.join(' | '));
  } catch (e) { ok('TEST HATASI', false, e.stack); }
  await b.close(); srv.kill();
  const n = res.filter(Boolean).length; console.log(`ANA SAYFA 2.0: ${n}/${res.length} geçti`); process.exit(n === res.length ? 0 : 1);
})();
