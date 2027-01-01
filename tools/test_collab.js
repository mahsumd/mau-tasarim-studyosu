// Canlı birlikte düzenleme: iki tarayıcı aynı odada. Sunucu tarafı, src/worker.js'teki gerçek CollabRoom sınıfıdır
// (Durable Object depolaması ve WebSocket'ler burada taklit edilir; tarayıcıların WebSocket'i Playwright ile bu odaya bağlanır).
// Kullanım: node tools/test_collab.js
const { chromium } = require('playwright'); const { spawn } = require('child_process'); const fs = require('fs'), path = require('path'), { pathToFileURL } = require('url');
const ROOT = path.resolve(__dirname, '..'), PORT = 3383, U = `http://127.0.0.1:${PORT}`;
const res = []; const ok = (n, c, x) => { res.push(c); console.log(c ? 'GEÇTİ' : 'KALDI', n, c ? '' : '→ ' + String(x === undefined ? '' : x).slice(0, 400)); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const dir = fs.mkdtempSync('/tmp/cfC-');
  let src = fs.readFileSync(path.join(ROOT, 'src/worker.js'), 'utf8').replace(/^import .*$/gm, '');
  fs.writeFileSync(path.join(dir, 'w.mjs'), src); const { CollabRoom } = await import(pathToFileURL(path.join(dir, 'w.mjs')).href);
  // sahte Durable Object ortamı
  const rooms = new Map(); let frames = 0;
  function roomOf(code) {
    if (rooms.has(code)) return rooms.get(code);
    const mem = new Map(), socks = new Set();
    const storage = { async get(k) { return mem.has(k) ? JSON.parse(mem.get(k)) : undefined; }, async put(k, v) { if (typeof k === 'object') { for (const [a, b] of Object.entries(k)) mem.set(a, JSON.stringify(b)); } else mem.set(k, JSON.stringify(v)); },
      async list({ prefix }) { return new Map([...mem].filter(([k]) => k.startsWith(prefix)).map(([k, v]) => [k, JSON.parse(v)])); }, async delete(k) { (Array.isArray(k) ? k : [k]).forEach(x => mem.delete(x)); } };
    const room = new CollabRoom({ storage, getWebSockets: () => [...socks] }, {}); const r = { room, socks, mem }; rooms.set(code, r); return r;
  }
  let cols = ['#e11d48', '#2563eb'], ci = 0;
  async function route(ws) {
    const code = ws.url().match(/collab\/([A-Z2-9]{8})\/ws/)[1], R = roomOf(code); let att = null;
    const fake = { send: s => { frames++; try { ws.send(s); } catch (e) { } }, serializeAttachment: a => att = a, deserializeAttachment: () => att, close: () => { } };
    fake.serializeAttachment({ uid: 'u' + ci, name: ci === 0 ? 'Ayşe Demir' : 'Can Er', peer: 'p' + ci, color: cols[ci % 2] }); ci++;
    R.socks.add(fake);
    ws.onMessage(m => R.room.webSocketMessage(fake, m)); ws.onClose(() => { R.socks.delete(fake); R.room.webSocketClose(fake); });
  }
  const srv = spawn('node', ['--disable-warning=ExperimentalWarning', path.join(ROOT, 'tools/devshim.mjs')], { cwd: ROOT, env: { ...process.env, PORT: String(PORT), DATA_DIR: dir, ADMIN_EMAIL: 'admin@test.com', ADMIN_PASSWORD: 'Test12345!', FAKE_AI: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let slog = ''; srv.stdout.on('data', d => slog += d); srv.stderr.on('data', d => slog += d);
  for (let i = 0; i < 60; i++) { try { await fetch(U + '/api/me'); break; } catch (e) { await sleep(200); } }
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const errs = [];
  const mk = async () => { const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort()); await ctx.routeWebSocket(/\/api\/collab\/[A-Z2-9]{8}\/ws/, route);
    const P = await ctx.newPage(); P.on('pageerror', e => errs.push(String(e))); await P.goto(U + '/');
    await P.evaluate(async () => { localStorage.setItem('madi_tour_v1', '1'); await fetch('/api/login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-requested-with': 'studyo' }, body: JSON.stringify({ email: 'admin@test.com', password: 'Test12345!' }) }); });
    return P; };
  try {
    const A = await mk(); await A.reload(); await A.waitForSelector('#hv2Start', { timeout: 20000 }); await A.waitForTimeout(1200);
    await A.evaluate(async () => { const L = await madiTplPro.buildAll({ only: ['konf-ed-1'] }); window.__madiHome.openProject({ id: 'p_col1', name: 'Ortak Test', d: L[0].d }); window.__madiHome.hide(); });
    await A.waitForFunction(() => !document.body.classList.contains('home-open'), null, { timeout: 10000 }); await A.waitForTimeout(1200); await A.evaluate(() => document.querySelectorAll('.mdu-tour').forEach(x => x.remove()));
    ok('başlıkta "Birlikte" düğmesi var', await A.evaluate(() => !!document.getElementById('colBtn') && document.getElementById('colBtn').getBoundingClientRect().width > 20));
    // fotoğrafa büyük bir data: görsel koy (odaya yüklenmeli)
    await A.evaluate(() => { const c = document.createElement('canvas'); c.width = 900; c.height = 600; const x = c.getContext('2d'); for (let i = 0; i < 3000; i++) { x.fillStyle = `hsl(${i % 360},70%,${30 + i % 40}%)`; x.fillRect(Math.random() * 900, Math.random() * 600, 14, 14); } const p = state.elements.find(e => e.type === 'photo'); p.src = c.toDataURL('image/png'); renderAllElements(); recordState(); });
    await A.click('#colBtn'); await A.waitForSelector('.col-ov [data-start]'); await A.screenshot({ path: '/tmp/rend/col_dlg0.png' });
    await A.click('.col-ov [data-start]'); await A.waitForSelector('.col-ov [data-code]', { timeout: 10000 });
    const code = await A.evaluate(() => madiCollab.room); await A.screenshot({ path: '/tmp/rend/col_dlg1.png' });
    ok('oturum başladı: 8 karakterlik oda kodu ve paylaşım bağlantısı', /^[A-Z2-9]{8}$/.test(code) && await A.evaluate(c => document.querySelector('.col-ov [data-link]').value.endsWith('/?ortak=' + c), code), code);
    await A.click('.col-ov [data-close]'); await A.waitForFunction(() => madiCollab.live, null, { timeout: 5000 }); await sleep(600);
    const R = rooms.get(code), meta = R && JSON.parse(R.mem.get('meta') || 'null');
    const nA = await A.evaluate(() => state.elements.length);
    ok('tasarım odaya tohumlandı (tüm katmanlar sunucuda)', meta && meta.order.length === nA, JSON.stringify({ n: meta && meta.order.length, nA }));
    const ph = meta && [...R.mem.values()].map(v => JSON.parse(v)).find(e => e.type === 'photo');
    ok('büyük fotoğraf odaya yüklendi, katmana adresi yazıldı', ph && /^\/api\/collab\/[A-Z2-9]{8}\/img\/[a-f0-9]{64}$/.test(ph.src), ph && ph.src.slice(0, 80));
    // ikinci kişi bağlantıyla katılır
    const B = await mk(); await B.goto(U + '/?ortak=' + code); await B.waitForFunction(() => window.madiCollab && madiCollab.live && state.elements.length > 3, null, { timeout: 20000 }); await B.waitForTimeout(800);
    const same = await Promise.all([A, B].map(P => P.evaluate(() => ({ n: state.elements.length, ids: state.elements.map(e => e.id).join(','), bg: state.canvas.background, w: state.canvas.width, t: (state.elements.find(e => e.type === 'text') || {}).text }))));
    ok('bağlantıyla gelen kişi aynı tasarımı görür (katmanlar, sıra, zemin, boyut)', same[0].ids === same[1].ids && same[0].bg === same[1].bg && same[0].w === same[1].w && same[0].t === same[1].t, JSON.stringify(same));
    ok('katılınca herkes diğerini görür (düğmede baş harfler)', await A.evaluate(() => madiCollab.peers.length === 1 && !!document.querySelector('#colBtn .col-av i')) && await B.evaluate(() => madiCollab.peers.length === 1));
    ok('ortak fotoğraf karşı tarafta yükleniyor', await B.evaluate(async () => { const p = state.elements.find(e => e.type === 'photo'); const r = await fetch(p.src); return r.ok && /image\/png/.test(r.headers.get('content-type')); }));
    // A başlığı değiştirir → B'de görünür
    const tid = await A.evaluate(() => { const t = state.elements.filter(e => e.type === 'text').sort((a, b) => b.fontSize - a.fontSize)[0]; t.text = 'Ortak Başlık 2027'; t.fill = '#ffd166'; renderAllElements(); recordState(); return t.id; });
    await B.waitForFunction(id => { const t = state.elements.find(e => e.id === id); return t && t.text === 'Ortak Başlık 2027'; }, tid, { timeout: 5000 }).catch(() => { });
    ok('A\'nın yazı değişikliği B\'ye anında yansır (metin + renk, ekranda da)', await B.evaluate(id => { const t = state.elements.find(e => e.id === id); return t.text === 'Ortak Başlık 2027' && t.fill === '#ffd166' && document.getElementById('canvasObjects').textContent.includes('Ortak Başlık 2027'); }, tid));
    // B bir katmanı siler ve zemini değiştirir → A'da görünür
    const did = await B.evaluate(() => { const e = state.elements.find(x => x.type === 'text' && x.fontSize < 20); state.elements = state.elements.filter(x => x !== e); state.canvas.background = '#102030'; DOM.posterCanvas.style.background = '#102030'; renderAllElements(); recordState(); return e.id; });
    await A.waitForFunction(id => !state.elements.some(e => e.id === id), did, { timeout: 5000 }).catch(() => { });
    ok('B\'nin sildiği katman ve değiştirdiği zemin A\'da da değişir', await A.evaluate(id => !state.elements.some(e => e.id === id) && state.canvas.background === '#102030', did));
    // kayıt adımı olmadan yapılan değişiklik de (güvenlik ağı) gider
    await A.evaluate(id => { const t = state.elements.find(e => e.id === id); t.x += 17; }, tid);
    await B.waitForFunction(([id, x]) => state.elements.find(e => e.id === id).x === x, [tid, await A.evaluate(id => state.elements.find(e => e.id === id).x, tid)], { timeout: 5000 }).then(() => ok('geçmişe yazılmayan taşıma da 1 sn içinde eşitlenir', true)).catch(() => ok('geçmişe yazılmayan taşıma da 1 sn içinde eşitlenir', false));
    // aynı katmana iki kişi aynı anda: son yazan kazanır, iki taraf da aynı sonuca varır
    await Promise.all([A.evaluate(id => { const t = state.elements.find(e => e.id === id); t.fontSize = 61; recordState(); }, tid), B.evaluate(id => { const t = state.elements.find(e => e.id === id); t.fontSize = 72; recordState(); }, tid)]);
    await sleep(1800);
    const fs2 = await Promise.all([A, B].map(P => P.evaluate(id => state.elements.find(e => e.id === id).fontSize, tid))), srvFs = JSON.parse(R.mem.get('e:' + tid)).fontSize;
    ok('çakışmada iki taraf da sunucudaki son değerde birleşir', fs2[0] === fs2[1] && fs2[0] === srvFs, JSON.stringify({ fs2, srvFs }));
    // imleç ve seçim
    const rect = await B.evaluate(() => { const r = DOM.posterCanvas.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
    await B.evaluate(id => selectElement(id), tid);
    await B.mouse.move(rect.x + rect.w * 0.3, rect.y + rect.h * 0.4); await B.mouse.move(rect.x + rect.w * 0.35, rect.y + rect.h * 0.45, { steps: 5 }); await sleep(700);
    const cur = await A.evaluate(() => ({ cur: document.querySelectorAll('#colLayer .col-cur').length, sel: document.querySelectorAll('#colLayer .col-sel').length, name: (document.querySelector('#colLayer .col-cur b') || {}).textContent }));
    ok('karşı tarafın imleci ve seçtiği katman renkli çerçeveyle görünür', cur.cur === 1 && cur.sel === 1 && cur.name === 'Can Er', JSON.stringify(cur));
    await A.screenshot({ path: '/tmp/rend/col_live.png' }); console.log('BTN', await A.evaluate(() => { const a = document.getElementById('colBtn').getBoundingClientRect(), b = document.getElementById('v3Rs').getBoundingClientRect(); return JSON.stringify({ a: [a.x, a.y, a.width, a.height], b: [b.x, b.y, b.width, b.height] }); }));
    // geri al: A'nın geri alması B'ye de yansır
    const before = await B.evaluate(() => state.elements.length);
    await A.evaluate(() => { const L = state.elements.find(e => e.type === 'text'); const n = JSON.parse(JSON.stringify(L)); n.id = 'yeni_' + Date.now(); n.text = 'Eklenen satır'; n.y += 40; state.elements.push(n); renderAllElements(); recordState(); });
    await B.waitForFunction(n => state.elements.length === n + 1, before, { timeout: 5000 }).catch(() => { });
    ok('yeni katman karşı tarafa eklenir', await B.evaluate(n => state.elements.length === n + 1 && state.elements.some(e => e.text === 'Eklenen satır'), before));
    await A.evaluate(() => undo()); await B.waitForFunction(n => state.elements.length === n, before, { timeout: 5000 }).catch(() => { });
    ok('A geri alınca (Ctrl+Z) B\'de de geri alınır', await B.evaluate(n => state.elements.length === n && !state.elements.some(e => e.text === 'Eklenen satır'), before));
    // B ayrılır
    await B.evaluate(() => madiCollab.leave()); await sleep(600);
    ok('ayrılan kişi listeden düşer', await A.evaluate(() => madiCollab.peers.length === 0 && !document.querySelector('#colLayer .col-cur')));
    ok('ayrılan kişinin tasarımı yerinde kalır', await B.evaluate(() => !madiCollab.live && state.elements.length > 3));
    ok('sayfa hatası yok', errs.length === 0, errs.join(' | '));
  } catch (e) { ok('beklenmeyen hata', false, e.stack); } finally { await b.close(); srv.kill(); }
  const n = res.filter(Boolean).length; console.log(`\nORTAK ÇALIŞMA: ${n}/${res.length} geçti`); if (n !== res.length) { console.log(slog.slice(-1500)); process.exit(1); }
})();
