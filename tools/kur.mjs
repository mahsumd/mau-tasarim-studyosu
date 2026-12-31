// MADi — Cloudflare'e tek seferde kurulum. KUR.bat (Windows) ya da "node tools/kur.mjs" ile çalışır.
// Yaptıkları: wrangler kurulumu, Cloudflare girişi, D1 veritabanı, R2 deposu, tablolar, yayın; sonunda adresi gösterir ve açar.
import { spawnSync } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'); process.chdir(ROOT);
const CFG = path.join(ROOT, 'wrangler.jsonc');
const say = (s) => console.log('\n=== ' + s + ' ===');
const sh = (cmd, o = {}) => { const r = spawnSync(cmd, { shell: true, encoding: 'utf8', stdio: o.show ? 'inherit' : ['inherit', 'pipe', 'pipe'], env: { ...process.env, ...(o.env || {}) } }); const out = (r.stdout || '') + (r.stderr || ''); if (!o.show && !o.quiet) process.stdout.write(out); return { ok: r.status === 0, out }; };
const stop = (msg) => { console.log('\n!!! ' + msg + '\n'); process.exit(1); };

say('1/6 Araç kuruluyor (wrangler)');
if (!fs.existsSync(path.join(ROOT, 'node_modules', 'wrangler'))) { if (!sh('npm install --no-audit --no-fund', { show: true }).ok) stop('npm install başarısız. İnternet bağlantısını kontrol edip KUR.bat dosyasını yeniden çalıştırın.'); }
else console.log('zaten kurulu');

say('2/6 Cloudflare hesabına giriş');
let w = sh('npx wrangler whoami', { quiet: true });
if (!/You are logged in|associated with the email/i.test(w.out)) {
  console.log('Tarayıcı açılacak: Cloudflare hesabınıza girip "Allow / İzin ver" düğmesine basın.');
  if (!sh('npx wrangler login', { show: true }).ok) stop('Cloudflare girişi tamamlanmadı.');
  w = sh('npx wrangler whoami', { quiet: true });
}
const acct = [...w.out.matchAll(/│\s*([^│\n]+?)\s*│\s*([0-9a-f]{32})\s*│/g)].map(m => ({ name: m[1].trim(), id: m[2] }));
if (acct.length > 1 && !process.env.CLOUDFLARE_ACCOUNT_ID) { process.env.CLOUDFLARE_ACCOUNT_ID = acct[0].id; console.log('Birden çok hesap var; "' + acct[0].name + '" kullanılıyor. Başkası için: set CLOUDFLARE_ACCOUNT_ID=<kimlik>'); }
console.log('giriş tamam');

say('3/6 Veritabanı (D1: madi)');
let cfg = fs.readFileSync(CFG, 'utf8');
if (cfg.includes('BURAYA-D1-KIMLIGI')) {
  let id = null; const c = sh('npx wrangler d1 create madi');
  id = (c.out.match(/"?database_id"?\s*[:=]\s*"([0-9a-f-]{36})"/) || [])[1];
  if (!id) { const l = sh('npx wrangler d1 list --json', { quiet: true }); try { const arr = JSON.parse(l.out.slice(l.out.indexOf('['))); const d = arr.find(x => x.name === 'madi'); if (d) id = d.uuid; } catch (e) { } }
  if (!id) stop('D1 veritabanı oluşturulamadı. Yukarıdaki mesajı Claude\'a gönderin.');
  cfg = cfg.replace('BURAYA-D1-KIMLIGI', id); fs.writeFileSync(CFG, cfg); console.log('veritabanı kimliği yazıldı: ' + id);
} else console.log('zaten ayarlı');

say('4/6 Dosya deposu (R2: madi-dosyalar)');
const r2 = sh('npx wrangler r2 bucket create madi-dosyalar');
if (!r2.ok && !/already exists|zaten|10004/i.test(r2.out)) {
  if (/enable R2|R2 is not enabled|10042|purchase|r2\/buckets/i.test(r2.out)) stop('R2 bu hesapta etkin değil. Cloudflare panelinde R2 Object Storage sayfasını açıp etkinleştirin (kart bilgisi isteyebilir, ücretsiz kotada ücret alınmaz), sonra KUR.bat\'ı yeniden çalıştırın: https://dash.cloudflare.com/?to=/:account/r2');
  stop('R2 deposu oluşturulamadı. Yukarıdaki mesajı Claude\'a gönderin.');
}

say('5/6 Tablolar oluşturuluyor');
if (!sh('npx wrangler d1 migrations apply madi --remote', { env: { CI: 'true' } }).ok) stop('Tablolar oluşturulamadı. Yukarıdaki mesajı Claude\'a gönderin.');

say('6/6 Yayınlanıyor');
const d = sh('npx wrangler deploy');
if (!d.ok) stop('Yayın başarısız. Yukarıdaki mesajı Claude\'a gönderin.');
const url = (d.out.match(/https:\/\/[a-z0-9.-]+\.workers\.dev/i) || [])[0];
const email = (cfg.match(/"ADMIN_EMAIL":\s*"([^"]+)"/) || [])[1];
const msg = 'MAU Tasarım Stüdyosu yayında: ' + (url || '(adres yukarıdaki çıktıda)') + '\n\nİLK İŞ: bu adreste "' + email + '" e-postasıyla KAYIT OLUN; şifreyi kendiniz belirleyin.\nBu e-postayla kayıt olan ilk hesap yönetici olur.\n';
fs.writeFileSync(path.join(ROOT, 'ADRES.txt'), msg); console.log('\n' + msg + '\n(Bu bilgi ADRES.txt dosyasına da yazıldı.)');
if (url) sh(process.platform === 'win32' ? 'start "" "' + url + '"' : (process.platform === 'darwin' ? 'open ' : 'xdg-open ') + url, { quiet: true });
