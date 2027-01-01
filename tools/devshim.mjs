// Yerel test ortamı: Cloudflare Workers çalışma ortamını (D1, R2, statik dosyalar, cron, TCP soket) Node 22 üzerinde taklit eder.
// Amaç: src/worker.js'i Cloudflare'e yüklemeden önce mevcut tüm testlerle denemek. Gerçek workerd değildir; Cloudflare kısıtlarından
// testi etkileyenler uygulanır: D1 satır/dizge 2 MB, 100 bağlı parametre, undefined bağlanamaz, istek başına 50 sorgu (ücretsiz plan),
// istek gövdesi 100 MB, istemcinin gönderdiği CF-Connecting-IP yok sayılır.
// Kullanım: PORT=3300 DATA_DIR=/tmp/x ADMIN_EMAIL=.. ADMIN_PASSWORD=.. node tools/devshim.mjs
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import zlib from 'node:zlib';
import net from 'node:net'; import tls from 'node:tls'; import { Readable } from 'node:stream'; import { AsyncLocalStorage } from 'node:async_hooks';
import { DatabaseSync } from 'node:sqlite'; import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = process.env.DATA_DIR || path.join(ROOT, '.yerel'); fs.mkdirSync(path.join(DATA, 'r2'), { recursive: true });
const PORT = +process.env.PORT || 8787, QMAX = +(process.env.D1_QUERY_LIMIT || 50);
const als = new AsyncLocalStorage();

/* ---- D1 ---- */
const db = new DatabaseSync(path.join(DATA, 'd1.sqlite')); db.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL;');
const D1E = m => { const e = new Error('D1_ERROR: ' + m); e.d1 = 1; return e; };
function guard(sql, args, cnt = true) {
  const st = als.getStore(); if (cnt && st && ++st.q > QMAX) throw D1E('Too many API requests by single worker invocation (sınır ' + QMAX + ')');
  if (args.length > 100) throw D1E('too many SQL variables');
  for (const a of args) { if (a === undefined) throw D1E("D1_TYPE_ERROR: Type 'undefined' not supported for value 'undefined'"); if (typeof a === 'string' && Buffer.byteLength(a) > 2e6) throw D1E('string or blob too big: SQLITE_TOOBIG'); }
  if (Buffer.byteLength(sql) > 1e5) throw D1E('statement too long');
}
const conv = a => typeof a === 'boolean' ? (a ? 1 : 0) : a;
class Stmt {
  constructor(sql, args = []) { this.sql = sql; this.args = args; }
  bind(...a) { return new Stmt(this.sql, a.map(conv)); }
  _run(mode) { const s = db.prepare(this.sql); if (mode === 'all') return s.all(...this.args).map(r => ({ ...r })); if (mode === 'first') { const r = s.get(...this.args); return r ? { ...r } : null; } return s.run(...this.args); }
  async first(col) { guard(this.sql, this.args); const r = this._run('first'); return r && col ? r[col] : r; }
  async all() { guard(this.sql, this.args); return { results: this._run('all'), success: true, meta: {} }; }
  async run() { guard(this.sql, this.args); const r = this._run('run'); let sz = 0; try { sz = fs.statSync(path.join(DATA, 'd1.sqlite')).size; } catch (e) { } return { success: true, meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid), size_after: sz } }; }
}
const D1 = {
  prepare: sql => new Stmt(sql),
  async batch(list) { const st = als.getStore(); if (st && ++st.q > QMAX) throw D1E('Too many API requests'); db.exec('BEGIN'); try { const out = list.map(s => { guard(s.sql, s.args, false); return /^\s*select/i.test(s.sql) ? { results: s._run('all') } : (s._run('run'), { success: true }); }); db.exec('COMMIT'); return out; } catch (e) { db.exec('ROLLBACK'); throw e; } },
  async exec(sql) { const st = als.getStore(); if (st) st.q++; for (const line of sql.split('\n').filter(l => l.trim())) db.exec(line); return { count: 1 }; }
};

/* ---- R2 ---- */
const R2D = path.join(DATA, 'r2'), fk = k => path.join(R2D, encodeURIComponent(k));
const obj = (k, buf) => ({ key: k, size: buf.length, body: Readable.toWeb(Readable.from([buf])), text: async () => buf.toString('utf8'), arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), json: async () => JSON.parse(buf.toString('utf8')) });
const R2 = {
  async put(k, v) { let b; if (typeof v === 'string') b = Buffer.from(v); else if (v instanceof ArrayBuffer) b = Buffer.from(v); else if (ArrayBuffer.isView(v)) b = Buffer.from(v.buffer, v.byteOffset, v.byteLength); else b = Buffer.from(await new Response(v).arrayBuffer()); fs.writeFileSync(fk(k), b); return { key: k, size: b.length }; },
  async get(k) { try { return obj(k, fs.readFileSync(fk(k))); } catch (e) { return null; } },
  async head(k) { try { const s = fs.statSync(fk(k)); return { key: k, size: s.size }; } catch (e) { return null; } },
  async delete(k) { for (const x of [].concat(k)) try { fs.unlinkSync(fk(x)); } catch (e) { } },
  async list(o = {}) { const all = fs.readdirSync(R2D).map(decodeURIComponent).filter(k => !o.prefix || k.startsWith(o.prefix)).sort(); const st = +(o.cursor || 0), lim = Math.min(o.limit || 1000, 1000), sl = all.slice(st, st + lim); return { objects: sl.map(k => ({ key: k, size: fs.statSync(fk(k)).size })), truncated: st + lim < all.length, cursor: String(st + lim) }; }
};

/* ---- Statik dosyalar (ASSETS) ---- */
const PUB = path.join(ROOT, 'public'), ET = new Map();
const CT = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.png': 'image/png', '.json': 'application/json', '.css': 'text/css' };
const ASSETS = { async fetch(req) {
  const p = decodeURIComponent(new URL(req.url).pathname), f = path.join(PUB, p);
  if (!f.startsWith(PUB) || !fs.existsSync(f) || !fs.statSync(f).isFile()) return new Response('Not found', { status: 404 });
  let e = ET.get(f); const st = fs.statSync(f); if (!e || e.m !== st.mtimeMs) { e = { m: st.mtimeMs, t: '"' + crypto.createHash('sha1').update(fs.readFileSync(f)).digest('hex').slice(0, 32) + '"' }; ET.set(f, e); }
  const h = { 'Content-Type': CT[path.extname(f)] || 'application/octet-stream', ETag: e.t, 'Cache-Control': 'public, max-age=0, must-revalidate' };
  if ((req.headers.get('if-none-match') || '').split(',').some(x => x.trim().replace(/^W\//, '') === e.t)) return new Response(null, { status: 304, headers: h });
  return new Response(fs.readFileSync(f), { status: 200, headers: h });
} };

/* ---- cloudflare:sockets (SMTP için) ---- */
function wrapSock(s) {
  return {
    readable: new ReadableStream({ start(c) { s.on('data', d => c.enqueue(new Uint8Array(d))); s.on('end', () => { try { c.close(); } catch (e) { } }); s.on('error', e => { try { c.error(e); } catch (x) { } }); } }),
    writable: new WritableStream({ write(ch) { return new Promise((r, j) => s.write(Buffer.from(ch), e => e ? j(e) : r())); } }),
    startTls() { s.removeAllListeners('data'); s.removeAllListeners('end'); return wrapSock(tls.connect({ socket: s, servername: s._h, rejectUnauthorized: process.env.SMTP_INSECURE !== '1' })); },
    close: async () => s.end()
  };
}
globalThis.__cfSockets = { connect({ hostname, port }, o = {}) { const s = o.secureTransport === 'on' ? tls.connect({ host: hostname, port, servername: hostname, rejectUnauthorized: process.env.SMTP_INSECURE !== '1' }) : net.connect({ host: hostname, port }); s._h = hostname; return wrapSock(s); } };

/* ---- Worker'ı yükle (.sql içe aktarımı ve cloudflare:sockets çözülerek) ---- */
let src = fs.readFileSync(path.join(ROOT, 'src/worker.js'), 'utf8');
src = src.replace(/import SCHEMA from '\.\.\/migrations\/0001_init\.sql';/, 'const SCHEMA = ' + JSON.stringify(fs.readFileSync(path.join(ROOT, 'migrations/0001_init.sql'), 'utf8')) + ';')
  .replace(/import SCHEMA2 from '\.\.\/migrations\/0002_kurum\.sql';/, 'const SCHEMA2 = ' + JSON.stringify(fs.readFileSync(path.join(ROOT, 'migrations/0002_kurum.sql'), 'utf8')) + ';')
  .replace("await import('cloudflare:sockets')", 'globalThis.__cfSockets');
const tmp = path.join(DATA, 'worker.build.mjs'); fs.writeFileSync(tmp, src);
const worker = (await import(pathToFileURL(tmp).href + '?v=' + Date.now())).default;
const env = { DB: D1, FILES: R2, ASSETS }; for (const [k, v] of Object.entries(process.env)) if (/^(ADMIN_|ALLOW_SIGNUP|ALLOWED_DOMAINS|USER_QUOTA_MB|SMTP_|TRANSLATE_|BASE_URL|COOKIE_SECURE)/.test(k)) env[k] = v;
// Canlı ortak çalışma: WebSocket burada taklit edilmez (testler tarayıcı tarafında CollabRoom sınıfını doğrudan çalıştırır)
env.COLLAB = { idFromName: n => n, get: () => ({ fetch: async () => new Response("yerel taklitte WebSocket yok", { status: 501 }) }) };
/* Test için sahte Workers AI (FAKE_AI=1). Gerçek modeller yalnızca Cloudflare'de çalışır. */
/* Test için sahte Cloudflare Images bağlantısı: dönüşümleri kaydeder, görseli aynen geri verir */
if (process.env.FAKE_AI) env.IMAGES = { calls: [], async info(st) { const b = new Uint8Array(await new Response(st).arrayBuffer()); return { width: b[16] * 16777216 + b[17] * 65536 + b[18] * 256 + b[19] || 100, height: b[20] * 16777216 + b[21] * 65536 + b[22] * 256 + b[23] || 100, format: 'image/png' }; },
  input(st) { const self = this, tr = []; const h = { transform(o) { tr.push(o); return h; }, async output(o) { self.calls.push({ tr, out: o }); const buf = await new Response(st).arrayBuffer(); return { response: () => new Response(buf, { headers: { 'content-type': o.format } }) }; } }; return h; } };
if (process.env.FAKE_AI) env.AI = { calls: [], async run(model, inp) {
  this.calls.push(model); if (process.env.FAKE_AI === 'quota') throw new Error('3036: Account limited to 10000 neurons per day');
  const PX = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  if (/inpainting/.test(model)) { this.last = { prompt: inp.prompt, w: inp.width, h: inp.height, img: inp.image && inp.image.length, mask: inp.mask && inp.mask.length }; if (process.env.FAKE_AI === 'sdfail') throw new Error('5007: model deprecated'); return { image: PX }; }
  if (/flux-2|lucid|phoenix/.test(model)) { this.last = inp; if (process.env.FAKE_AI === 'flux2fail' && /flux-2/.test(model)) throw new Error('model hatası'); if (inp.multipart) { const t = await new Response(inp.multipart.body, { headers: { 'content-type': inp.multipart.contentType } }).formData(); this.lastForm = { prompt: t.get('prompt'), width: t.get('width'), height: t.get('height'), refs: [...t.keys()].filter(k => k.startsWith('input_image_')).length }; } return { image: PX }; }
  if (/flux/.test(model)) { this.last = inp; return { image: PX }; }
  if (/m2m100/.test(model)) return { translated_text: '[' + inp.target_lang + '] ' + inp.text };
  const sys = inp.messages[0].content, u0 = inp.messages[inp.messages.length - 1].content, u = typeof u0 === 'string' ? u0 : u0.map(x => x.text || '').join(' ');
  if (/5 SOMUT öneri/.test(sys)) return { choices: [{ message: { content: '{"oneriler":[{"etiket":"Başlığı güçlendir","istem":"Başlığı büyüt ve kalınlaştır","neden":"Hiyerarşi zayıf"},{"etiket":"Kayıt çağrısı ekle","istem":"Alt kısma kısa bir kayıt çağrısı ekle: Kayıt için QR kodu okutun","neden":"Eylem çağrısı yok"},{"etiket":"<b>","istem":""}]}' } }] };
  if (/açık bir tasarımda değişiklik/.test(sys)) { const js = JSON.parse(u.slice(u.indexOf('Tasarım: ') + 9)); const tx = js.katmanlar.filter(k => k.t === 'text'), ph = js.katmanlar.find(k => k.t === 'fotograf'); const ops = [];
    if (tx[0]) ops.push({ op: 'set', id: tx[0].id, props: { fontSize: Math.round(tx[0].fontSize * 1.5), fontWeight: '800', text: tx[0].text + ' 2027', x: 99999 } });
    ops.push({ op: 'bg', value: '#0b2d66' }, { op: 'add', props: { text: 'Ücretsiz katılım', y: js.tuval.h - 60, fontSize: 18, fill: '#ffffff' } }, { op: 'set', id: 'yok_boyle_id', props: { fill: '#ff0000' } }, { op: 'set', id: tx[0] ? tx[0].id : 'x', props: { fill: 'kırmızı' } });
    if (ph && /fotoğraf/i.test(u)) ops.push({ op: 'photo', id: ph.id, prompt: 'sunset over Mardin' });
    return { choices: [{ message: { content: JSON.stringify({ ops, note: 'Başlık büyütüldü, zemin lacivert yapıldı ve alt bilgi eklendi.' }) } }] }; }
  if (/numaralandırılmış/.test(sys)) { const n = +((/(\d+) afiş/.exec(sys) || [])[1] || 2); return { choices: [{ message: { content: JSON.stringify({ tasarimlar: Array.from({ length: n }, (_, i) => ({ no: i + 1, puan: 50 + ((i * 7) % 40), ozet: 'Tasarım ' + (i + 1) + ' dengeli.', oneri: 'Başlığı büyütün' })) }) } }] }; }
  if (/grafik tasarımcı/.test(sys)) return { choices: [{ message: { content: '```json\n{"puan":72,"ozet":"Hiyerarşi iyi, alt bilgi sıkışık.","guclu":["Başlık güçlü","Renk uyumu"],"sorunlar":[{"alan":"boşluk","sorun":"Alt kısım sıkışık","oneri":"Kenar boşluğunu 48 px yapın","oncelik":"yüksek"}],"renk":"Bordo + altın vurgu","baslik":""}\n```' } }] };
  if (/sanat yönetmeni ve metin yazarı/.test(sys)) return { choices: [{ message: { content: 'Tamam: {"concepts":[' +
    '{"layout":"editorial","palette":"gece","name":"Sinematik sahne","why":"Fotoğraf atmosferi etkinliği çekici kılar.","tag":"Söyleşi","title":"Yapay Zekâ ve Etik","sub":"Makinelerin vicdanı olur mu?","date":"14 Mart 2027","time":"14:00","place":"Kongre Merkezi","photo":"new:cinematic auditorium stage at dusk"},' +
    '{"layout":"typo","palette":"bordo","name":"Cesur tipografi","why":"Kısa başlık dev harflerle akılda kalır.","tag":"Söyleşi","title":"Etik","sub":"Yapay zekâ çağında sorumluluk","date":"14 Mart 2027","time":"14:00","place":"Kongre Merkezi"},' +
    '{"layout":"speaker","palette":"lacivert","name":"Konuşmacı odaklı","why":"Konuşmacının yüzü güven verir.","tag":"Söyleşi","speaker":"Prof. Dr. Ayşe Demir","role":"Felsefe Bölümü","title":"Yapay Zekâ ve Etik","date":"14 Mart 2027","time":"14:00","place":"Kongre Merkezi","photo":"new:portrait of a smiling female professor"},' +
    '{"layout":"agenda","palette":"tas","name":"Program akışı","why":"Oturumları net gösterir.","tag":"Program","title":"Yapay Zekâ ve Etik","date":"14 Mart 2027","place":"Kongre Merkezi","items":[["14:00","Açılış",""],["14:15","Söyleşi","Prof. Dr. Ayşe Demir"],["15:15","Soru-cevap",""]]},' +
    '{"layout":"hacker<script>","palette":"mor","name":"Bozuk","title":"<b>x</b>","photo":"stock:yok"}]}' } }] };
  if (/art director/.test(sys)) return { response: 'A cinematic view of Mardin stone houses at golden hour, wide composition' };
  if (/JSON/.test(sys)) return { choices: [{ message: { content: '<think>düşünüyorum</think>İşte: {"title":"Yapay Zekâ ve Eğitim Semineri","sub":"Geleceğin sınıflarını birlikte konuşuyoruz","date":"12 Mayıs 2027","time":"14:00","place":"Kongre Merkezi","speakers":["Prof. Dr. Ali Yılmaz"],"org":"Mardin Artuklu Üniversitesi <b>"}' } }] };
  if (/3 farklı/.test(sys)) return { choices: [{ message: { content: '1. Birinci Başlık\n2. "İkinci Başlık"\n3. Üçüncü Başlık' } }] };
  return { response: 'Düzenlendi: ' + u.slice(0, 40) };
} };

/* ---- HTTP (Cloudflare kenar sunucusu gibi: istemci IP'si, 100 MB sınırı, metin yanıtlarında gzip) ---- */
const pend = new Set();
const server = http.createServer(async (q, s) => {
  try {
    const ch = []; let n = 0; for await (const c of q) { n += c.length; if (n > 100 * 1048576) { s.writeHead(413); return s.end('Payload Too Large'); } ch.push(c); }
    const proto = q.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http', hdr = new Headers();
    for (const [k, v] of Object.entries(q.headers)) if (k !== 'cf-connecting-ip' && k !== 'host') hdr.set(k, Array.isArray(v) ? v.join(', ') : v);
    const xff = process.env.SHIM_TRUST_XFF === '1' && q.headers['x-forwarded-for'];
    hdr.set('cf-connecting-ip', xff ? String(xff).split(',')[0].trim() : (q.socket.remoteAddress || '').replace(/^::ffff:/, ''));
    const url = proto + '://' + (q.headers.host || 'localhost') + q.url;
    if (q.url === '/__ai' && env.AI) { s.writeHead(200, { 'content-type': 'application/json' }); return s.end(JSON.stringify({ calls: env.AI.calls.slice(-20), lastForm: env.AI.lastForm || null, img: env.IMAGES ? env.IMAGES.calls.slice(-10) : [], last: env.AI.last && !env.AI.last.multipart ? env.AI.last : null })); }
    if (q.url === '/__scheduled') { await worker.scheduled({ cron: 'test', scheduledTime: Date.now() }, env, { waitUntil: p => pend.add(p) }); s.writeHead(200); return s.end('ok'); }
    const req = new Request(url, { method: q.method, headers: hdr, body: ['GET', 'HEAD'].includes(q.method) ? undefined : Buffer.concat(ch), duplex: 'half', redirect: 'manual' });
    const ctx = { waitUntil: p => { const x = Promise.resolve(p).catch(e => console.error('waitUntil:', e)).finally(() => pend.delete(x)); pend.add(x); }, passThroughOnException() { } };
    const res = await als.run({ q: 0 }, () => worker.fetch(req, env, ctx));
    const h = {}; res.headers.forEach((v, k) => { if (k !== 'set-cookie') h[k] = v; }); const sc = res.headers.getSetCookie(); if (sc.length) h['set-cookie'] = sc;
    const ct = res.headers.get('content-type') || '', gz = /\bgzip\b/.test(q.headers['accept-encoding'] || '') && /text|json|javascript/.test(ct) && !res.headers.get('content-encoding') && res.body && q.method !== 'HEAD';
    if (gz) { h['content-encoding'] = 'gzip'; delete h['content-length']; h.vary = 'Accept-Encoding'; }
    s.writeHead(res.status, h);
    if (!res.body || q.method === 'HEAD') return s.end();
    const rs = Readable.fromWeb(res.body); (gz ? rs.pipe(zlib.createGzip({ level: 6 })) : rs).pipe(s);
  } catch (e) { console.error('shim:', e); if (!s.headersSent) { s.writeHead(500); s.end('shim hatası'); } else s.end(); }
});
server.on('error', e => { console.error('Sunucu başlatılamadı:', e.message); process.exit(1); });
server.listen(PORT, () => console.log('MADi (Workers yerel taklit) çalışıyor: http://localhost:' + PORT));
const stop = sig => { console.log(sig + ' alındı, kapatılıyor…'); server.close(); Promise.allSettled([...pend]).then(() => { try { db.close(); } catch (e) { } process.exit(0); }); setTimeout(() => process.exit(0), 5000).unref(); };
process.on('SIGTERM', () => stop('SIGTERM')); process.on('SIGINT', () => stop('SIGINT'));
