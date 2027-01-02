// İstemle düzenle: editördeki yapay zekâ çubuğu → /api/ai/edit → işlemler uygulanır, geri alınabilir. Kullanım: node tools/test_ai_edit.js
const { chromium } = require('playwright'); const { spawn } = require('child_process'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), PORT = 3379, U = `http://127.0.0.1:${PORT}`;
const res = []; const ok = (n, c, x) => { res.push(c); console.log(c ? 'GEÇTİ' : 'KALDI', n, c ? '' : '→ ' + String(x === undefined ? '' : x).slice(0, 300)); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const dir = fs.mkdtempSync('/tmp/cfE-');
  const srv = spawn('node', ['--disable-warning=ExperimentalWarning', path.join(ROOT, 'tools/devshim.mjs')], { cwd: ROOT, env: { ...process.env, PORT: String(PORT), DATA_DIR: dir, ADMIN_EMAIL: 'admin@test.com', ADMIN_PASSWORD: 'Admin12345', FAKE_AI: '1' } });
  for (let i = 0; i < 60; i++) { try { await fetch(U + '/api/me'); break; } catch (e) { await sleep(200); } }
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const errs = [];
  try {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
    const P = await ctx.newPage(); P.on('pageerror', e => errs.push(String(e)));
    await P.goto(U + '/'); await P.evaluate(async () => { localStorage.setItem('madi_tour_v1', '1'); await fetch('/api/login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-requested-with': 'studyo' }, body: JSON.stringify({ email: 'admin@test.com', password: 'Admin12345' }) }); });
    await P.reload(); await P.waitForSelector('#hv2Start', { timeout: 20000 }); await P.waitForTimeout(1500);
    ok('ana sayfada istem çubuğu görünmez', await P.evaluate(() => { const x = document.getElementById('aiEditBar'); return !x || x.hidden; }));
    // bir Premium şablonu editörde aç
    await P.evaluate(async () => { const L = await madiTplPro.buildAll({ only: ['konf-ed-1'] }); window.__madiHome.openProject({ id: 'p_test1', name: 'Test', d: L[0].d }); window.__madiHome.hide(); });
    await P.waitForFunction(() => !document.body.classList.contains('home-open'), null, { timeout: 10000 }); await P.waitForTimeout(1500);
    await P.evaluate(() => document.querySelectorAll('.mdu-tour').forEach(x => x.remove()));
    ok('editörde istem çubuğu görünür', await P.evaluate(() => { const x = document.getElementById('aiEditBar'); return !!x && !x.hidden && x.getBoundingClientRect().width > 300; }));
    await P.screenshot({ path: '/tmp/rend/aiedit0.png' }); await P.setViewportSize({ width: 1024, height: 768 }); await P.waitForTimeout(1200); await P.screenshot({ path: '/tmp/rend/aiedit_n.png' }); ok('dar ekranda çubuk üst çubuğun ve araç çubuğunun altında, onlarla çakışmaz', await P.evaluate(() => { const r = document.getElementById('aiEditBar').getBoundingClientRect(), h = document.querySelector('header').getBoundingClientRect(), c = document.getElementById('contextToolbar').getBoundingClientRect(); const lim = c.height > 0 && getComputedStyle(document.getElementById('contextToolbar')).display !== 'none' ? Math.max(h.bottom, c.bottom) : h.bottom; return r.top >= lim && r.top < lim + 30; })); await P.setViewportSize({ width: 1440, height: 900 }); await P.waitForTimeout(900);
    const before = await P.evaluate(() => { const t = state.elements.find(e => e.type === 'text'); return { id: t.id, fs: t.fontSize, text: t.text, fill: t.fill, len: state.history.length, n: state.elements.length, bg: state.canvas.background, hi: state.historyIndex }; });
    await P.click('#aiEditBar [data-p]'); ok('odaklanınca örnek istekler çıkar', await P.evaluate(() => getComputedStyle(document.querySelector('#aiEditBar .aie-s')).display !== 'none'));
    await P.fill('#aiEditBar [data-p]', 'Başlığı büyüt, zemini lacivert yap, altına ücretsiz katılım yaz'); await P.keyboard.press('Enter');
    await P.waitForSelector('#aiEditBar [data-undo]', { timeout: 20000 });
    const after = await P.evaluate(id => { const t = state.elements.find(e => e.id === id), a = state.elements.find(e => e.text === 'Ücretsiz katılım'); return { fs: t.fontSize, fw: t.fontWeight, text: t.text, fill: t.fill, x: t.x, w: t.width, cw: state.canvas.width, n: state.elements.length, bg: state.canvas.background, dom: document.getElementById('posterCanvas').style.background, add: a ? { y: a.y, h: a.height } : null, hi: state.historyIndex, note: document.querySelector('#aiEditBar [data-x]').textContent }; }, before.id);
    ok('başlık büyüdü, kalınlaştı, metni değişti', after.fs === Math.round(before.fs * 1.5) && after.fw === '800' && after.text === before.text + ' 2027', JSON.stringify(after));
    ok('geçersiz değerler uygulanmadı (tuval dışı x kırpıldı, "kırmızı" renk reddedildi, olmayan id yok sayıldı)', after.x + after.w / 2 <= after.cw * 1.02 + 1 && after.fill === before.fill, JSON.stringify(after));
    ok('zemin lacivert, yeni metin eklendi (yüksekliği hesaplandı)', /0b2d66|rgb\(11, 45, 102\)/.test(after.bg + after.dom) && after.n === before.n + 1 && after.add && after.add.h > 10, JSON.stringify(after));
    ok('tek geri alma adımı kaydedildi ve özet gösterildi', after.hi === before.hi + 1 && /lacivert/.test(after.note), JSON.stringify(after));
    await P.screenshot({ path: '/tmp/rend/aiedit1.png' });
    console.log('DBG', await P.evaluate(() => JSON.stringify({ hi: state.historyIndex, len: state.history.length, last: JSON.parse(state.history[state.history.length - 1]).background, prev: state.history.length > 1 ? JSON.parse(state.history[state.history.length - 2]).background : null })));
    await P.click('#aiEditBar [data-undo]'); await P.waitForTimeout(400);
    const un = await P.evaluate(id => { const t = state.elements.find(e => e.id === id); return { fs: t.fontSize, n: state.elements.length, bg: state.canvas.background }; }, before.id);
    ok('"Geri al" tüm yapay zekâ değişikliğini tek adımda geri alır', un.fs === before.fs && un.n === before.n && un.bg === before.bg, JSON.stringify(un));
    // fotoğraf değiştirme
    await P.fill('#aiEditBar [data-p]', 'Fotoğrafı gün batımında Mardin yap'); await P.keyboard.press('Enter');
    await P.waitForSelector('#aiEditBar [data-undo]', { timeout: 30000 });
    const ai = await P.evaluate(async () => (await fetch('/__ai')).json());
    ok('fotoğraf isteğinde FLUX.2 ile yeni görsel üretilip fotoğraf katmanına konur', ai.calls.some(c => /flux-2/.test(c)) && await P.evaluate(() => state.elements.some(e => e.type === 'photo' && /^data:image|^\/uploads/.test(e.src || ''))));
    // büyüyen yazı altındakileri iter
    const rf = await P.evaluate(async () => { const T = state.elements.filter(e => e.type === 'text'); const title = T.find(e => /Mezopotamya/.test(e.text)), sub = T.find(e => /Disiplinlerarası/.test(e.text));
      const s0 = sub.y - sub.height / 2; await madiAiEdit.apply([{ op: 'set', id: title.id, props: { fontSize: title.fontSize * 1.6 } }]);
      const t2 = state.elements.find(e => e.id === title.id), s2 = state.elements.find(e => e.id === sub.id); return { titleBottom: t2.y + t2.height / 2, subTop: s2.y - s2.height / 2, s0, H: state.canvas.height, maxBottom: Math.max(...state.elements.filter(e => !e.locked).map(e => e.y + e.height / 2)) }; });
    ok('büyüyen başlık alt başlığın üstüne binmez (alttakiler aşağı kayar), tuvalden taşmaz', rf.subTop >= rf.titleBottom - 1 && rf.subTop > rf.s0 && rf.maxBottom <= rf.H + 1, JSON.stringify(rf));
    const rc = await P.evaluate(async () => { const s = state.elements.find(e => e.type === 'svglayer' && /#[0-9a-f]{6}/i.test(e.markup || '')); const c = (s.markup.match(/#[0-9a-f]{6}/i) || [])[0]; const ref0 = s.ref; await madiAiEdit.apply([{ op: 'recolor', from: c, to: '#0b2d66' }]); const s2 = state.elements.find(e => e.id === s.id); const dom = document.getElementById('el-' + s.id); return { changed: /#0b2d66/i.test(s2.markup), newRef: s2.ref !== ref0, dom: dom ? /0b2d66|rgb\(11, ?45, ?102\)/i.test(dom.innerHTML) : null }; });
    ok('şekil katmanı yeniden renklendirilince ekranda da değişir (yeni referans)', rc.changed && rc.newRef && rc.dom !== false, JSON.stringify(rc));
    const sc = await P.evaluate(async () => { const T = state.elements.find(e => e.type === 'text' && e.fill); const c0 = T.fill; const big = state.elements.find(e => e.type === 'svglayer' && e.width * e.height > state.canvas.width * state.canvas.height * 0.2 && /#[0-9a-f]{6}/i.test(e.markup || '')); const bc = (big.markup.match(/#[0-9a-f]{6}/i) || [])[0];
      await madiAiEdit.apply([{ op: 'recolor', from: c0, to: '#0b2d66' }, { op: 'recolor', from: bc, to: '#0b2d66' }], null, 'zemini lacivert yap'); return { textKept: state.elements.find(e => e.id === T.id).fill === c0, bigChanged: /#0b2d66/i.test(state.elements.find(e => e.id === big.id).markup) }; });
    ok('"zemini lacivert yap": yalnız zemin katmanları değişir, yazı renkleri korunur', sc.textKept && sc.bigChanged, JSON.stringify(sc));
    await P.evaluate(async () => { const L = await madiTplPro.buildAll({ only: ['konf-ed-1'] }); window.__madiHome.openProject({ id: 'p_test3', name: 'Test3', d: L[0].d }); window.__madiHome.hide(); }); await P.waitForTimeout(1500);
    const ad = await P.evaluate(async () => { const sub = state.elements.find(e => e.type === 'text' && /Disiplinlerarası/.test(e.text)); await madiAiEdit.apply([{ op: 'add', props: { text: 'Prof. Dr. Ayşe Demir', x: sub.x, y: sub.y, width: sub.width, fontSize: 16, fill: '#ffffff' } }]); const n = state.elements.find(e => e.text === 'Prof. Dr. Ayşe Demir'), s2 = state.elements.find(e => e.id === sub.id);
      const ov = (a, b) => a.x + a.width / 2 > b.x - b.width / 2 && a.x - a.width / 2 < b.x + b.width / 2 && a.y + a.height / 2 > b.y - b.height / 2 + 1 && a.y - a.height / 2 < b.y + b.height / 2 - 1;
      return { clash: state.elements.filter(e => e !== n && e.type === 'text' && ov(e, n)).map(e => e.text.slice(0, 20)), belowSub: n.y - n.height / 2 >= s2.y + s2.height / 2 - 1 }; });
    ok('eklenen yazı başka yazının üstüne düşmez (altına yerleşir, alttakiler iner)', ad.clash.length === 0 && ad.belowSub, JSON.stringify(ad));
    await P.evaluate(async () => { const L = await madiTplPro.buildAll({ only: ['konf-ed-1'] }); window.__madiHome.openProject({ id: 'p_test2', name: 'Test2', d: L[0].d }); window.__madiHome.hide(); }); await P.waitForTimeout(1500);
    const two = await P.evaluate(async () => { const sub = state.elements.find(e => e.type === 'text' && /Disiplinlerarası/.test(e.text)); await madiAiEdit.apply([{ op: 'add', props: { text: 'Doç. Dr. Can Er', x: sub.x, y: sub.y, width: sub.width, fontSize: 16 } }, { op: 'add', props: { text: 'Felsefe Bölümü', x: sub.x, y: sub.y, width: sub.width, fontSize: 12 } }]);
      const a = state.elements.find(e => e.text === 'Doç. Dr. Can Er'), b = state.elements.find(e => e.text === 'Felsefe Bölümü'); const T = state.elements.filter(e => e.type === 'text' && e !== a && e !== b), gap = b.y - b.height / 2 - (a.y + a.height / 2), between = T.filter(e => e.y > a.y && e.y < b.y && Math.abs(e.x - a.x) < a.width / 2 + e.width / 2).map(e => e.text.slice(0, 15));
      return { ok: b.y - b.height / 2 >= a.y + a.height / 2 - 1 && gap < 16 && !between.length, gap, between, a: [a.y, a.height, a.fontSize], b: [b.y, b.height, b.fontSize], H: state.canvas.height, sub: [sub.y, sub.height] }; });
    ok('iki yeni satır (ad + birim) birbirinin üstüne binmez', two.ok, JSON.stringify(two));
    await P.evaluate(async () => { const L = await madiTplPro.buildAll({ only: ['soy-web-1'] }); window.__madiHome.openProject({ id: 'p_test4', name: 'Test4', d: L[0].d }); window.__madiHome.hide(); }); await P.waitForTimeout(1500);
    const pl = await P.evaluate(async () => { const sub = state.elements.find(e => e.type === 'text' && /Dergi/.test(e.text)), pt = state.elements.find(e => e.name === 'Tarih, saat, yer'), pb = state.elements.find(e => e.name === 'Bilgi zemini'); const d0 = pt.y - pb.y;
      await madiAiEdit.apply([{ op: 'add', props: { text: 'Prof. Dr. Ayşe Demir', x: sub.x, y: sub.y, width: sub.width, fontSize: 15, fill: '#ffffff' } }, { op: 'add', props: { text: 'Bilgi ve Belge Yönetimi', x: sub.x, y: sub.y, width: sub.width, fontSize: 11, fill: '#ffffff' } }]);
      return { same: Math.abs((pt.y - pb.y) - d0) < 0.5, moved: pb.y }; });
    ok('hap zemini ve içindeki yazı birlikte kayar', pl.same, JSON.stringify(pl));
    await P.evaluate(async () => { const L = await madiTplPro.buildAll({ only: ['konf-ed-1'] }); window.__madiHome.openProject({ id: 'p_test5', name: 'Test5', d: L[0].d }); window.__madiHome.hide(); }); await P.waitForTimeout(1500);
    // ---- öneriler ----
    ok('eski "MAU Asistan" düğmesi görünmez', await P.evaluate(() => { const d = document.getElementById('mdiLaunchDock'); return !d || getComputedStyle(d).display === 'none'; }));
    await P.evaluate(() => { try { deselect(); } catch (e) { } document.querySelector('#aiEditBar [data-x]').hidden = true; });
    await P.click('#aiEditBar [data-sug]'); await P.waitForTimeout(300);
    const sg = await P.evaluate(() => [...document.querySelectorAll('#aiEditBar [data-si]')].map(b => b.textContent));
    ok('tasarıma göre öneriler: konuşmacı, arka plan fotoğrafı, metin, not, QR (tarih zaten var → önerilmez)', ['Konuşmacı ekle', 'Arka plan fotoğrafını değiştir', 'Metin ekle', 'Not ekle'].every(x => sg.some(s => s.includes(x))) && sg.some(s => /QR/.test(s)) && !sg.some(s => /Tarih, saat/.test(s)), sg.join(' | '));
    await P.evaluate(() => [...document.querySelectorAll('#aiEditBar [data-si]')].find(b => /Konuşmacı ekle/.test(b.textContent)).click());
    ok('"Konuşmacı ekle" küçük form açar (ad soyad + birim)', await P.evaluate(() => !document.querySelector('#aiEditBar [data-m]').hidden && document.querySelectorAll('#aiEditBar [data-m] input').length === 2));
    await P.fill('#aiEditBar [data-fk="n"]', 'Prof. Dr. Ayşe Demir'); await P.fill('#aiEditBar [data-fk="r"]', 'Tarih Bölümü'); await P.click('#aiEditBar [data-mok]');
    await P.waitForFunction(() => /✓/.test(document.querySelector('#aiEditBar [data-x]').textContent), null, { timeout: 20000 });
    ok('form gönderilince yapay zekâ düzenlemesi uygulanır ve geri alınabilir', await P.evaluate(() => !!document.querySelector('#aiEditBar [data-undo]')));
    const n0 = await P.evaluate(() => state.notes.length);
    await P.click('#aiEditBar [data-sug]'); await P.evaluate(() => [...document.querySelectorAll('#aiEditBar [data-si]')].find(b => /Not ekle/.test(b.textContent)).click());
    await P.fill('#aiEditBar [data-fk="n"]', 'Tarih kesinleşince güncellenecek'); await P.click('#aiEditBar [data-mok]'); await P.waitForTimeout(300);
    ok('"Not ekle" ekip notu ekler (tasarıma basılmaz)', await P.evaluate(n => state.notes.length === n + 1 && /kesinleşince/.test(state.notes[state.notes.length - 1].text), n0));
    await P.click('#aiEditBar [data-sug]'); await P.evaluate(() => [...document.querySelectorAll('#aiEditBar [data-si]')].find(b => /QR/.test(b.textContent)).click());
    await P.fill('#aiEditBar [data-fk="u"]', 'kayit.artuklu.edu.tr'); await P.click('#aiEditBar [data-mok]'); await P.waitForFunction(() => state.elements.some(e => e.qr || e.type === 'qr'), null, { timeout: 8000 }).catch(() => { });
    ok('"QR ekle" şık QR kodu yazılara binmeden ekler', await P.evaluate(() => { const q = state.elements.find(e => e.qr || e.type === 'qr'); if (!q) return false; const over = state.elements.filter(t => t.type === 'text' && Math.abs(t.x - q.x) < (t.width + q.width) / 2 && Math.abs(t.y - q.y) < (t.height + q.height) / 2); return (q.qr || q.data) === 'https://kayit.artuklu.edu.tr' && !over.length && q.x + q.width / 2 <= state.canvas.width; }));
    // seçime göre
    await P.evaluate(() => { const t = state.elements.find(e => e.type === 'text' && /Mezopotamya/.test(e.text)); selectElement(t.id); });
    await P.click('#aiEditBar [data-sug]'); await P.waitForTimeout(300);
    const st = await P.evaluate(() => ({ h: document.querySelector('#aiEditBar .aie-h').textContent, b: [...document.querySelectorAll('#aiEditBar [data-si]')].map(b => b.textContent).join('|') }));
    ok('yazı seçiliyken: Kısalt, Daha çarpıcı yaz, İngilizceye çevir', /Seçili yazı/.test(st.h) && /Kısalt/.test(st.b) && /çarpıcı/.test(st.b) && /İngilizce/.test(st.b), JSON.stringify(st));
    await P.evaluate(() => { const ph = state.elements.find(e => e.type === 'photo'); selectElement(ph.id); }); await P.click('#aiEditBar [data-sug]'); await P.click('#aiEditBar [data-sug]'); await P.waitForTimeout(300);
    await P.evaluate(() => [...document.querySelectorAll('#aiEditBar [data-si]')].find(b => /Yuvarlak kırp/.test(b.textContent)).click()); await P.waitForTimeout(300);
    ok('fotoğraf seçiliyken "Yuvarlak kırp" çalışır', await P.evaluate(() => state.elements.some(e => e.type === 'photo' && e.shape === 'circle' && Math.abs(e.width - e.height) < 1)));
    await P.evaluate(() => { try { deselect(); } catch (e) { } }); await P.waitForTimeout(800); await P.evaluate(() => document.getElementById('aiEditBar').classList.remove('open')); await P.click('#aiEditBar [data-sug]'); await P.waitForTimeout(300);
    await P.click('#aiEditBar [data-ais]'); await P.waitForSelector('#aiEditBar [data-ai2]', { timeout: 15000 });
    const ais = await P.evaluate(() => [...document.querySelectorAll('#aiEditBar [data-ai2]')].map(b => b.textContent));
    ok('"Yapay zekâ önersin": tasarıma özel öneriler (geçersizler elenir)', ais.length === 2 && /Başlığı güçlendir/.test(ais[0]), ais.join('|'));
    await P.screenshot({ path: '/tmp/rend/aisug.png' });
    // sunucu güvenliği
    const bad = await P.evaluate(async () => [(await fetch('/api/ai/edit', { method: 'POST', headers: { 'content-type': 'application/json', 'x-requested-with': 'studyo' }, body: JSON.stringify({ prompt: '' }) })).status]);
    ok('boş istek 400', bad[0] === 400);
    const sv = await P.evaluate(async () => (await (await fetch('/api/ai/edit', { method: 'POST', headers: { 'content-type': 'application/json', 'x-requested-with': 'studyo' }, body: JSON.stringify({ prompt: 'başlığı büyüt', w: 500, h: 625, els: [{ id: 'a1', t: 'text', text: 'Merhaba', fontSize: 20 }] }) })).json()));
    ok('sunucu yalnızca var olan katmanlara ve geçerli değerlere izin verir', sv.ops.every(o => o.op !== 'set' || o.id === 'a1') && !sv.ops.some(o => o.props && o.props.fill && !/^#/.test(o.props.fill)) && sv.ops.find(o => o.op === 'set').props.x <= 1000, JSON.stringify(sv));
    ok('sayfa hatası yok', errs.length === 0, errs.join(' | '));
  } catch (e) { ok('beklenmeyen hata', false, e.stack); }
  await b.close(); srv.kill();
  console.log(`\nİSTEMLE DÜZENLE: ${res.filter(Boolean).length}/${res.length} geçti`); process.exit(res.every(Boolean) ? 0 : 1);
})();
