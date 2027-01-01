// Yapay zekâ (Cloudflare Workers AI) uç noktalarının testleri — sahte AI ile (FAKE_AI=1)
const { spawn } = require('child_process');
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), SHIM = path.join(ROOT, 'tools/devshim.mjs');
const res = []; const ok = (n, c, x) => { res.push(c); console.log(c ? 'GEÇTİ' : 'KALDI', n, c ? '' : '→ ' + String(x === undefined ? '' : x).slice(0, 300)); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const H = { 'content-type': 'application/json', 'x-requested-with': 'studyo' };
async function server(port, fake) {
  const dir = fs.mkdtempSync('/tmp/cfAI-');
  const s = spawn('node', ['--disable-warning=ExperimentalWarning', SHIM], { env: { ...process.env, PORT: String(port), DATA_DIR: dir, ADMIN_EMAIL: 'yonetici@ornek.com', ...(fake ? { FAKE_AI: fake } : {}) }, cwd: ROOT });
  for (let i = 0; i < 60; i++) { try { await fetch(`http://127.0.0.1:${port}/api/me`); break; } catch (e) { await sleep(200); } }
  const call = (m, p, b, ck) => fetch(`http://127.0.0.1:${port}${p}`, { method: m, headers: { ...H, ...(ck ? { cookie: ck } : {}) }, body: b ? JSON.stringify(b) : undefined });
  const reg = async (email) => { const r = await call('POST', '/api/register', { email, name: 'Kişi Bir', password: 'Parola12345' }); return (r.headers.getSetCookie()[0] || '').split(';')[0]; };
  return { s, call, reg };
}
(async () => {
  const S = await server(3361, '1');
  try {
    const { call, reg } = S; const ckA = await reg('yonetici@ornek.com'), ckU = await reg('hoca@artuklu.edu.tr');
    let r = await call('GET', '/api/ai', null, ckU), j = await r.json();
    ok('AI durumu: bağlı ve açık, varsayılan sınırlar', j.on && j.connected && j.image && j.textDay === 40 && j.imageDay === 5 && j.used.text === 0, JSON.stringify(j));
    r = await call('GET', '/api/ai'); ok('misafir (giriş yapmadan) AI durumunu görür', r.status === 200, r.status);
    await call('PUT', '/api/admin/settings', { guest: false }, ckA); r = await call('GET', '/api/ai'); ok('giriş zorunluyken giriş yapmayan AI kullanamaz', r.status === 401, r.status);
    await call('PUT', '/api/admin/settings', { guest: true }, ckA);
    r = await call('POST', '/api/ai/brief', { text: '12 Mayıs 2027 saat 14:00 Kongre Merkezi yapay zeka semineri' }, ckU); j = await r.json();
    ok('Hızlı Başlat isteği alanlara ayrılır (düşünme bölümü ve HTML temizlenir)', r.status === 200 && j.title === 'Yapay Zekâ ve Eğitim Semineri' && j.time === '14:00' && j.speakers[0] === 'Prof. Dr. Ali Yılmaz' && j.org === 'Mardin Artuklu Üniversitesi b', JSON.stringify(j));
    r = await call('POST', '/api/ai/text', { op: 'kisalt', text: 'Uzun bir duyuru metni' }, ckU); j = await r.json(); ok('metin kısaltma', r.status === 200 && j.list.length === 1 && j.list[0].startsWith('Düzenlendi'), JSON.stringify(j));
    r = await call('POST', '/api/ai/text', { op: 'baslik', text: 'Seminer' }, ckU); j = await r.json(); ok('3 başlık önerisi, numara ve tırnaklar temizlenir', j.list.join('|') === 'Birinci Başlık|İkinci Başlık|Üçüncü Başlık', JSON.stringify(j));
    r = await call('POST', '/api/ai/text', { op: 'sil', text: 'x' }, ckU); ok('geçersiz işlem reddedilir', r.status === 400, r.status);
    r = await call('POST', '/api/ai/image', { prompt: 'Mardin taş evleri gün batımında', style: 'foto' }, ckU); j = await r.json();
    ok('görsel üretimi; Türkçe istem İngilizce profesyonel isteme dönüşür', r.status === 200 && j.src.startsWith('data:image/png;base64,') && (j.prompt.startsWith('[en]') || /cinematic/.test(j.prompt)) && j.model === 'pro', JSON.stringify(j).slice(0, 200));
    r = await call('GET', '/api/translate', null, ckU); j = await r.json(); ok('çok dilli afiş çevirisi Workers AI ile açılır', j.enabled && j.engine === 'workers-ai', JSON.stringify(j));
    r = await call('POST', '/api/translate', { q: ['Merhaba', ''], source: 'tr', target: 'en' }, ckU); j = await r.json(); ok('çeviri çalışır', j.t[0] === '[en] Merhaba' && j.t[1] === '', JSON.stringify(j));
    // kota
    for (let i = 0; i < 4; i++) await call('POST', '/api/ai/image', { prompt: 'deniz kenarı manzara' }, ckU);
    r = await call('POST', '/api/ai/image', { prompt: 'deniz kenarı manzara' }, ckU); j = await r.json(); ok('üyenin günlük görsel hakkı (5) dolunca 429', r.status === 429 && /hakkınız doldu/.test(j.error || ''), r.status + JSON.stringify(j));
    r = await call('POST', '/api/ai/image', { prompt: 'deniz kenarı manzara' }, ckA); ok('yöneticiye günlük sınır uygulanmaz', r.status === 200, r.status);
    // yönetici ayarları
    r = await call('PUT', '/api/admin/ai', { textDay: 2 }, ckU); ok('üye AI ayarlarını değiştiremez', r.status === 403, r.status);
    r = await call('GET', '/api/admin/ai', null, ckA); j = await r.json(); ok('yönetici bugünkü kullanımı görür', j.today.image === 6 && j.today.text >= 3 && j.users === 2 && j.models.image.includes('flux'), JSON.stringify(j));
    r = await call('PUT', '/api/admin/ai', { image: false, textDay: 4, imageDay: 9999 }, ckA); j = await r.json(); ok('yönetici sınırları ayarlar (üst sınır 200)', j.ai.textDay === 4 && j.ai.imageDay === 200 && j.ai.image === false, JSON.stringify(j));
    r = await call('POST', '/api/ai/image', { prompt: 'deniz kenarı manzara' }, ckA); ok('görsel üretimi kapatılınca 403', r.status === 403, r.status);
    r = await call('POST', '/api/ai/text', { op: 'duzelt', text: 'yazim hatasi' }, ckU); ok('metin hakkı 4: 4. istek geçer', r.status === 200, r.status);
    r = await call('POST', '/api/ai/text', { op: 'duzelt', text: 'yazim hatasi' }, ckU); ok('metin hakkı dolunca 429', r.status === 429, r.status);
    r = await call('PUT', '/api/admin/ai', { on: false }, ckA); r = await call('GET', '/api/ai', null, ckU); j = await r.json(); ok('yapay zekâ tamamen kapatılabilir', !j.on, JSON.stringify(j));
    r = await call('POST', '/api/ai/brief', { text: 'seminer duyurusu' }, ckA); ok('kapalıyken istek 403', r.status === 403, r.status);
    r = await call('GET', '/api/translate', null, ckU); j = await r.json(); ok('kapalıyken çeviri de kapanır', !j.enabled, JSON.stringify(j));
    r = await call('GET', '/api/admin/audit', null, ckA); ok('ayar değişikliği işlem kaydına düşer', /yapay zekâ ayarlarını değiştirdi/.test(JSON.stringify(await r.json())));
  } catch (e) { ok('TEST HATASI', false, e.stack); }
  S.s.kill();
  // AI bağlı değil
  const N = await server(3362, '');
  try {
    const ck = await N.reg('hoca2@artuklu.edu.tr');
    let r = await N.call('GET', '/api/ai', null, ck), j = await r.json(); ok('Workers AI bağlı değilse kapalı görünür', !j.on && !j.connected, JSON.stringify(j));
    r = await N.call('POST', '/api/ai/brief', { text: 'seminer duyurusu' }, ck); ok('bağlı değilken 503', r.status === 503, r.status);
  } catch (e) { ok('TEST HATASI 2', false, e.stack); }
  N.s.kill();
  // kota dolu
  const Q = await server(3363, 'quota');
  try {
    const ck = await Q.reg('hoca3@artuklu.edu.tr');
    let r = await Q.call('POST', '/api/ai/text', { op: 'kisalt', text: 'deneme metni' }, ck), j = await r.json();
    ok('Cloudflare ücretsiz kotası dolunca anlaşılır Türkçe hata (503)', r.status === 503 && /ücretsiz kotası doldu/.test(j.error), r.status + JSON.stringify(j));
  } catch (e) { ok('TEST HATASI 3', false, e.stack); }
  Q.s.kill();
  const n = res.filter(Boolean).length; console.log(`AI ÖZET: ${n}/${res.length} geçti, ${res.length - n} kaldı`); process.exit(n === res.length ? 0 : 1);
})();
