// MAÜ Premium şablonlar: motor, yayınlama (yer tutucu fotoğrafla) ve galeri testleri. Kullanım: node tools/test_tplpro_ui.js
const { chromium } = require('playwright'); const { spawn } = require('child_process'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), PORT = 3375, U = `http://127.0.0.1:${PORT}`;
const res = []; const ok = (n, c, x) => { res.push(c); console.log(c ? 'GEÇTİ' : 'KALDI', n, c ? '' : '→ ' + String(x === undefined ? '' : x).slice(0, 300)); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const dir = fs.mkdtempSync('/tmp/cfP-');
  const srv = spawn('node', ['--disable-warning=ExperimentalWarning', path.join(ROOT, 'tools/devshim.mjs')], { cwd: ROOT, env: { ...process.env, PORT: String(PORT), DATA_DIR: dir, ADMIN_EMAIL: 'admin@test.com', ADMIN_PASSWORD: 'Admin12345', FAKE_AI: '1' } });
  for (let i = 0; i < 60; i++) { try { await fetch(U + '/api/me'); break; } catch (e) { await sleep(200); } }
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const errs = [];
  const open = async (email, pw) => { const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort()); const p = await ctx.newPage(); p.on('pageerror', e => errs.push(String(e))); await p.goto(U + '/', { waitUntil: 'load' }); await p.evaluate(async ([e, w]) => { localStorage.setItem('madi_tour_v1', '1'); return (await fetch('/api/login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-requested-with': 'studyo' }, body: JSON.stringify({ email: e, password: w }) })).status; }, [email, pw]); await p.reload({ waitUntil: 'load' }); await p.waitForSelector('#hv2Start', { timeout: 15000 }); await p.waitForTimeout(1500); return p; };
  try {
    const A = await open('admin@test.com', 'Admin12345');
    const st = await A.evaluate(async () => { const L = await madiTplPro.buildAll(); const fmts = new Set(L.map(x => x.fmt)), cats = new Set(L.map(x => x.cat)); const bad = L.filter(x => x.d.els.some(e => e.type === 'text' && (!e.text || e.fontSize < 5 || e.x - e.width / 2 < -1 || e.x + e.width / 2 > x.d.cw + 1))); const ids = new Set(L.map(x => x.id)); return { n: L.length, fmts: fmts.size, cats: cats.size, bad: bad.map(x => x.key), uniq: ids.size === L.length, kid: L.every(x => /^k[a-f0-9]{16}$/.test(x.id)) }; });
    ok('motor: 190 şablon, 9 biçim, 14 kategori; kimlikler benzersiz ve geçerli', st.n === 190 && st.fmts === 9 && st.cats === 14 && st.uniq && st.kid, JSON.stringify(st));
    ok('metinler tuval dışına taşmaz, boş metin yok', st.bad.length === 0, st.bad.join(','));
    // üye yayınlayamaz
    await A.evaluate(async () => fetch('/api/admin/users', { method: 'POST', headers: { 'content-type': 'application/json', 'x-requested-with': 'studyo' }, body: JSON.stringify({ email: 'uye@artuklu.edu.tr', name: 'Ayşe Üye', password: 'Parola12345', role: 'user' }) }));
    // yönetici kartından yayınla (yer tutucu fotoğraflarla)
    await A.evaluate(() => window.madiAdmin.open('kurum')); await A.waitForSelector('#tpAdm [data-tp]', { timeout: 10000 });
    await A.check('#tpAdm [data-tpn]'); await A.click('#tpAdm [data-tp]');
    await A.waitForFunction(() => /Tamamlandı/.test((document.querySelector('#tpAdm [data-tl]') || {}).textContent || ''), null, { timeout: 600000 });
    const kt = await A.evaluate(async () => (await fetch('/api/ktpl', { headers: { 'x-requested-with': 'studyo' } })).json());
    ok('yönetim kartı 190 şablonu kurumsal şablon olarak yayınlar (küçük resimli)', kt.length === 190 && kt.every(x => x.thumb && /^\/api\/ktpl\/k[a-f0-9]{16}\/thumb\?v=\d+$/.test(x.thumb)), kt.length);
    { const th = await A.evaluate(async u => { const r = await fetch(u); const b = await r.arrayBuffer(); return [r.status, r.headers.get('content-type'), r.headers.get('cache-control'), b.byteLength]; }, kt[0].thumb); ok('küçük resim ayrı adresten JPEG olarak, kalıcı önbellekle gelir', th[0] === 200 && th[1] === 'image/jpeg' && /immutable/.test(th[2]) && th[3] > 1000, JSON.stringify(th)); }
    await A.evaluate(() => window.madiAdmin.close());
    // galeri
    const P = await open('uye@artuklu.edu.tr', 'Parola12345'); await P.waitForSelector('#tpPro .tp-k', { timeout: 15000 });
    const g = await P.evaluate(() => ({ n: document.querySelectorAll('#tpPro .tp-k').length, cats: document.querySelectorAll('#tpPro [data-tc]').length, fm: document.querySelectorAll('#tpPro [data-tf]').length, kt: getComputedStyle(document.getElementById('hKt') || document.body).display, before: document.getElementById('tpPro').compareDocumentPosition(document.getElementById('hTpl')) & 4 }));
    ok('üye ana sayfada Premium galeriyi görür (190 kart, 14 kategori + Tümü, biçim filtresi)', g.n === 190 && g.cats === 15 && g.fm >= 6 && !!g.before, JSON.stringify(g));
    const up = await P.evaluate(() => { const L = madiTplPro.upcoming(30, new Date(2027, 0, 1)), a = madiTplPro.upcoming(366, new Date(2027, 0, 1)); const f = x => x.dt.getMonth() + 1 + '-' + x.dt.getDate(); return { l: L.map(x => f(x) + ':' + x.label + ':' + x.dd), ann: a.filter(x => x.label === 'Anneler Günü').map(f), bab: a.filter(x => x.label === 'Babalar Günü').map(f), kur: a.filter(x => x.label === 'Kurban Bayramı').map(f), dom: !!document.querySelector('#tpPro .tp-up .tp-uk') }; });
    ok('yaklaşan günler: 1 Ocak 2027 için Yeni Yıl (bugün), Miraç 4 Ocak, Gazeteciler 10 Ocak, Berat 22 Ocak', up.l.join('|').includes('1-1:Yeni Yıl:0') && up.l.includes('1-4:Miraç Kandili:3') && up.l.some(x => x.startsWith('1-10:Çalışan')) && up.l.includes('1-22:Berat Kandili:21'), up.l.join(' | '));
    ok('hareketli günler: Anneler 9 Mayıs, Babalar 20 Haziran, Kurban 16 Mayıs 2027', up.ann[0] === '5-9' && up.bab[0] === '6-20' && up.kur[0] === '5-16', JSON.stringify(up));
    ok('ana sayfada "Yaklaşan önemli günler" şeridi ve şablon kartları', up.dom);
    await P.click('#tpPro [data-tc="Özel Gün ve Kandil"]'); const nk = await P.evaluate(() => document.querySelectorAll('#tpPro .tp-k').length);
    ok('kategori filtresi', nk === 14, nk);
    await P.click('#tpPro [data-tc=""]'); await P.click('#tpPro [data-tf="yatay"]'); const ny = await P.evaluate(() => document.querySelectorAll('#tpPro .tp-k').length);
    ok('biçim filtresi (yatay: sunum, sertifika, YouTube)', ny === 20, ny);
    await P.click('#tpPro [data-tf=""]'); await P.fill('#tpPro [data-tq]', 'yaka'); await P.waitForTimeout(500);
    ok('arama (ad ve kategoride)', await P.evaluate(() => document.querySelectorAll('#tpPro .tp-k').length) === 3);
    await P.fill('#tpPro [data-tq]', 'kandil'); await P.waitForTimeout(500);
    await P.click('#tpPro .tp-k'); await P.waitForSelector('.tp-pv [data-use]');
    ok('karta tıklayınca önizleme ve 6 renk teması', await P.evaluate(() => document.querySelectorAll('.tp-pv [data-pal]').length === 6 && !!document.querySelector('.tp-pv [data-pal].on')));
    const s0 = await P.evaluate(() => document.querySelector('.tp-pv [data-im]').src.length);
    await P.click('.tp-pv [data-pal="zumrut"]'); await P.waitForFunction(s => document.querySelector('.tp-pv [data-im]').src.length !== s && !document.querySelector('.tp-pv .tp-pi.ld'), s0, { timeout: 30000 });
    ok('renk teması değişince önizleme yeniden çizilir', true);
    await P.click('.tp-pv [data-use]'); await P.waitForFunction(() => !document.body.classList.contains('home-open'), null, { timeout: 10000 }); await P.waitForTimeout(800);
    ok('seçilen renkle açılır (zümrüt zemin)', await P.evaluate(() => JSON.stringify(captureDesign()).includes('#0f4c45')));
    const ed = await P.evaluate(() => ({ els: state.elements.length, title: document.getElementById('projectTitleInput').value }));
    ok('karta tıklayınca şablon editörde açılır', ed.els > 5 && /Kandil|Kadir/.test(ed.title), JSON.stringify(ed));
    await P.evaluate(() => document.querySelector('#dockNav [data-tab=templates]').click()); await P.waitForSelector('#tpProEd .tp-ek', { timeout: 8000 });
    ok('editör Şablonlar panelinde Premium bölümü (8 kart + tümünü gör)', await P.evaluate(() => document.querySelectorAll('#tpProEd .tp-ek').length === 8 && !!document.querySelector('#tpProEd [data-ea]')));
    await P.selectOption('#tpProEd [data-ec]', 'Sunum'); ok('editör panelinde kategori seçimi', await P.evaluate(() => document.querySelectorAll('#tpProEd .tp-ek').length === 8));
    ok('sayfa hatası yok', errs.length === 0, errs.join(' | '));
  } catch (e) { ok('beklenmeyen hata', false, e.stack); }
  await b.close(); srv.kill();
  const g = res.filter(Boolean).length; console.log(`\nPREMIUM ŞABLON: ${g}/${res.length} geçti`); process.exit(g === res.length ? 0 : 1);
})();
