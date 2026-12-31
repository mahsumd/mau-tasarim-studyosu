// Yapay zekâ 2.0 + yönetici tam yetki testleri (sahte AI ile). Kullanım: node tools/test_ai2_cf.js
const { spawn } = require('child_process');
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), SHIM = path.join(ROOT, 'tools/devshim.mjs');
const res = []; const ok = (n, c, x) => { res.push(c); console.log(c ? 'GEÇTİ' : 'KALDI', n, c ? '' : '→ ' + String(x === undefined ? '' : x).slice(0, 300)); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const H = { 'content-type': 'application/json', 'x-requested-with': 'studyo' };
const PX = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
async function server(port, fake) {
  const dir = fs.mkdtempSync('/tmp/cfAI2-');
  const s = spawn('node', ['--disable-warning=ExperimentalWarning', SHIM], { env: { ...process.env, PORT: String(port), DATA_DIR: dir, ADMIN_EMAIL: 'yonetici@ornek.com', ...(fake ? { FAKE_AI: fake } : {}) }, cwd: ROOT });
  for (let i = 0; i < 60; i++) { try { await fetch(`http://127.0.0.1:${port}/api/me`); break; } catch (e) { await sleep(200); } }
  const call = (m, p, b, ck) => fetch(`http://127.0.0.1:${port}${p}`, { method: m, headers: { ...H, ...(ck ? { cookie: ck } : {}) }, body: b ? JSON.stringify(b) : undefined });
  const reg = async (email, name) => { const r = await call('POST', '/api/register', { email, name: name || 'Kişi Bir', password: 'Parola12345' }); return (r.headers.getSetCookie()[0] || '').split(';')[0]; };
  const dbg = async () => (await fetch(`http://127.0.0.1:${port}/__ai`)).json();
  return { s, call, reg, dbg };
}
(async () => {
  const S = await server(3367, '1'), S2 = await server(3368, 'flux2fail');
  try {
    const { call, reg, dbg } = S; const ckA = await reg('yonetici@ornek.com', 'Yönetici'), ckU = await reg('hoca@artuklu.edu.tr', 'Hoca'), ckV = await reg('asistan@artuklu.edu.tr', 'Asistan');
    let r = await call('GET', '/api/ai', null, ckU), j = await r.json();
    ok('AI durumu: model listesi, en/boy oranları ve 12 stil', j.models.map(x => x.k).join(',') === 'pro,hizli,ekonomik' && j.imageModel === 'pro' && j.aspects.includes('9:16') && j.styles.length === 12, JSON.stringify(j).slice(0, 300));
    // varsayılan: FLUX.2 [dev], çok parçalı form, oran 4:5, referans görsel
    r = await call('POST', '/api/ai/image', { prompt: 'Mardin taş evleri', style: 'geleneksel', aspect: '4:5', refs: [PX, PX] }, ckU); j = await r.json(); let d = await dbg();
    ok('FLUX.2 [dev] çok parçalı form: 896×1120, 2 referans görsel', r.status === 200 && j.model === 'pro' && d.lastForm && d.lastForm.width === '896' && d.lastForm.height === '1120' && d.lastForm.refs === 2 && d.calls.includes('@cf/black-forest-labs/flux-2-dev'), JSON.stringify([j.model, d.lastForm]));
    ok('akıllı istem: sanat yönetmeni İngilizce istem + stil + kurum renkleri + yazısız', /cinematic/.test(j.prompt) && /Mardin limestone/.test(j.prompt) && /color palette: MAÜ Bordo #8f1860/.test(j.prompt) && /no text/.test(j.prompt), j.prompt);
    r = await call('POST', '/api/ai/image', { prompt: 'Soyut arka plan', model: 'ekonomik', smart: false, brand: false, layout: 'bg' }, ckU); j = await r.json(); d = await dbg();
    ok('ekonomik model (FLUX.1 schnell), akıllı istem ve kurum rengi kapalı', j.model === 'ekonomik' && d.last && d.last.steps === 8 && !/color palette/.test(j.prompt) && /empty space/.test(j.prompt), JSON.stringify([j.model, j.prompt]));
    r = await call('POST', '/api/ai/image', { prompt: 'x', model: 'tipografi' }, ckU); j = await r.json();
    ok('izin verilmeyen model (tipografi) varsayılana düşer', j.model === 'pro', j.model);
    // yedek model
    r = await S2.call('POST', '/api/ai/image', { prompt: 'deneme' }, await S2.reg('a@artuklu.edu.tr')); j = await r.json();
    ok('FLUX.2 hata verirse ekonomik modele otomatik geçer', r.status === 200 && j.model === 'ekonomik' && j.fallback === true, JSON.stringify(j).slice(0, 200));
    // değerlendirme
    r = await call('POST', '/api/ai/critique', { image: PX, w: 1080, h: 1350, purpose: 'Instagram duyurusu', texts: 'Panel 2027' }, ckU); j = await r.json();
    ok('tasarım değerlendirme: puan, güçlü yönler, öncelikli sorunlar', r.status === 200 && j.puan === 72 && j.guclu.length === 2 && j.sorunlar[0].oncelik === 'yüksek' && j.sorunlar[0].oneri, JSON.stringify(j));
    r = await call('POST', '/api/ai/critique', { image: 'xx' }, ckU); ok('görüntüsüz değerlendirme reddedilir', r.status === 400, r.status);
    r = await call('POST', '/api/ai/text', { op: 'davet', text: 'Panel 12 Mayıs', tone: 'resmi' }, ckU); ok('yeni metin işlemi: davetiye', r.status === 200, r.status);
    r = await call('POST', '/api/ai/text', { op: 'basin', text: 'Panel' }, ckU); ok('yeni metin işlemi: basın bülteni', r.status === 200, r.status);
    // yönetici AI paneli
    r = await call('GET', '/api/admin/ai', null, ckA); j = await r.json();
    ok('yönetici: kullanım (kişi/gün), model kullanımı, katalog, Neuron tahmini', j.top.length >= 1 && j.top[0].email && j.modelUse.pro >= 1 && j.catalog.length === 4 && j.today.neurons > 0 && j.allowed.includes('pro'), JSON.stringify(j).slice(0, 400));
    r = await call('GET', '/api/admin/ai', null, ckU); ok('üye yönetici AI paneline giremez', r.status === 403, r.status);
    const users = await (await call('GET', '/api/admin/users', null, ckA)).json(), uid = users.find(x => x.email === 'hoca@artuklu.edu.tr').id, vid = users.find(x => x.email === 'asistan@artuklu.edu.tr').id;
    r = await call('PUT', '/api/admin/ai', { models: ['pro', 'ekonomik', 'tipografi'], imageModel: 'ekonomik', typoDay: 2, user: { id: vid, ban: true } }, ckA); j = await r.json();
    ok('yönetici: varsayılan model, izinli modeller, tipografi hakkı', j.ai.imageModel === 'ekonomik' && j.ai.models.join() === 'pro,ekonomik,tipografi' && j.ai.typoDay === 2, JSON.stringify(j));
    r = await call('POST', '/api/ai/text', { op: 'kisalt', text: 'deneme' }, ckV); ok('yönetici bir üyenin yapay zekâsını kapatabilir', r.status === 403, r.status);
    r = await call('PUT', '/api/admin/ai', { user: { id: uid, i: 1 } }, ckA);
    r = await call('POST', '/api/ai/image', { prompt: 'x' }, ckU); ok('üyeye özel görsel hakkı (1) dolunca reddedilir', r.status === 429, r.status);
    r = await call('PUT', '/api/admin/ai', { user: { id: uid, clear: true } }, ckA);
    r = await call('POST', '/api/ai/image', { prompt: 'x', model: 'tipografi', text: 'PANEL 2027' }, ckU); j = await r.json();
    ok('özel sınır kaldırılınca varsayılana döner; tipografi modeli yazıyı istemde taşır', r.status === 200 && j.model === 'tipografi' && /PANEL 2027/.test(j.prompt), JSON.stringify(j).slice(0, 200));
    j = await (await call('GET', '/api/admin/ai', null, ckA)).json(); ok('yönetici özel sınırları listede görür', j.overrides.some(x => x.email === 'asistan@artuklu.edu.tr' && x.ban), JSON.stringify(j.overrides));
    r = await call('POST', '/api/admin/ai/test', {}, ckA); j = await r.json(); ok('yönetici AI bağlantı testi', j.ok === true && j.ms >= 0, JSON.stringify(j));
    // özellik anahtarları
    r = await call('PUT', '/api/admin/settings', { features: { ai: false, upload: false, tplsave: false, translate: false, pdf: false } }, ckA); j = await r.json();
    ok('yönetici özellikleri kapatır', j.settings.features.ai === false && j.settings.features.pdf === false && j.settings.features.video === true, JSON.stringify(j.settings.features));
    j = await (await call('GET', '/api/me', null, ckU)).json(); ok('üye özellik durumunu /api/me ile alır', j.features && j.features.pdf === false && j.features.bulk === true, JSON.stringify(j.features));
    r = await call('POST', '/api/ai/text', { op: 'kisalt', text: 'x' }, ckU); ok('AI özelliği kapalıyken üye kullanamaz', r.status === 403, r.status);
    r = await call('POST', '/api/ai/text', { op: 'kisalt', text: 'x' }, ckA); ok('yönetici kapalı özelliği yine kullanır', r.status === 200, r.status);
    r = await call('PUT', '/api/items/u/gorsel1', { name: 'g', data: 'x' }, ckU); ok('görsel yükleme kapalıyken reddedilir', r.status === 403, r.status);
    r = await call('PUT', '/api/items/t/s1', { name: 's' }, ckU); ok('kişisel şablon kaydetme kapalıyken reddedilir', r.status === 403, r.status);
    r = await call('PUT', '/api/items/p/p1', { name: 'Afişim', updated: 1 }, ckU); ok('tasarım kaydetme açık kalır', r.status === 200, r.status);
    r = await call('POST', '/api/translate', { q: ['merhaba'], source: 'tr', target: 'en' }, ckU); ok('çeviri kapalıyken reddedilir', r.status === 403, r.status);
    j = await (await call('GET', '/api/admin/audit', null, ckA)).json(); ok('özellik değişikliği işlem kaydında', j.some(x => /özellikler: yapay zekâ kapalı/.test(x.target + x.detail)), JSON.stringify(j.slice(0, 2)));
    await call('PUT', '/api/admin/settings', { features: { ai: true, upload: true, tplsave: true, translate: true, pdf: true } }, ckA);
    // yönetici tasarıma tam müdahale
    r = await call('PUT', '/api/admin/users/' + uid + '/items/p/p1', { name: 'Afişim (yönetici düzeltti)', updated: 2, els: [1] }, ckA); ok('yönetici üyenin tasarımını düzenleyip sahibine kaydeder', r.status === 200, r.status);
    j = await (await call('GET', '/api/items/p/p1', null, ckU)).json(); ok('üye düzeltilmiş tasarımı görür', j.name === 'Afişim (yönetici düzeltti)', JSON.stringify(j));
    r = await call('PUT', '/api/admin/users/' + uid + '/items/p/p1', { name: 'x' }, ckU); ok('üye başkasının kaydına yönetici yolundan yazamaz', r.status === 403, r.status);
    r = await call('POST', '/api/admin/users/' + uid + '/items/p/p1/transfer', { to: vid, copy: true }, ckA); j = await r.json(); ok('kopyasını başka üyeye verir', r.status === 200, JSON.stringify(j));
    let lv = await (await call('GET', '/api/items', null, ckV)).json(), lu = await (await call('GET', '/api/items', null, ckU)).json();
    ok('kopyada iki üyede de kayıt var', lv.some(x => x.id === 'p1') && lu.some(x => x.id === 'p1'), JSON.stringify([lv, lu]));
    r = await call('POST', '/api/admin/users/' + uid + '/items/p/p1/transfer', { to: vid }, ckA); j = await r.json();
    lv = await (await call('GET', '/api/items', null, ckV)).json(); lu = await (await call('GET', '/api/items', null, ckU)).json();
    ok('devredince eski sahipten kalkar, ad çakışırsa yeni kimlik alır', r.status === 200 && j.id !== 'p1' && !lu.some(x => x.kind === 'p') && lv.filter(x => x.kind === 'p').length === 2, JSON.stringify([j, lv, lu]));
    j = await (await call('GET', '/api/admin/audit', null, ckA)).json(); ok('düzenleme ve devir işlem kaydında', j.some(x => x.action === 'üyenin tasarımını düzenledi') && j.some(x => x.action === 'tasarımı devretti'), '');
  } catch (e) { ok('beklenmeyen hata', false, e.stack); }
  S.s.kill(); S2.s.kill();
  const g = res.filter(Boolean).length; console.log(`\nAI2 ÖZET: ${g}/${res.length} geçti, ${res.length - g} kaldı`); process.exit(g === res.length ? 0 : 1);
})();
