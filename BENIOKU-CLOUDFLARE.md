# MAU Tasarım Stüdyosu — Cloudflare'e kurulum

Bu klasör MAU Tasarım Stüdyosu'nun **Cloudflare Workers** sürümüdür. Uygulamanın kendisi (index.html, PDF Araçları, şablonlar, Tasarım Asistanı) Node sürümüyle aynıdır; yalnızca sunucu tarafı Cloudflare'e çevrildi:

| Node sürümü | Cloudflare sürümü |
|---|---|
| `server.js` (Node 22) | `src/worker.js` (Workers) |
| SQLite dosyası `data/studyo.db` | **D1** veritabanı (`madi`) |
| Tasarımlar veritabanında | Tasarım gövdeleri, şablon düzenlemeleri ve stok görseller **R2**'de (`madi-dosyalar`); D1'de yalnızca ad, tarih, boyut |
| `public/` klasöründen dosya sunumu | Workers **statik dosyaları** (`public/`) |
| Hız sınırı bellekte | Hız sınırı D1'de (tüm sunucu kopyaları ortak görür, yeniden başlatmada sıfırlanmaz) |
| Şifre: scrypt | Şifre: PBKDF2-SHA256, 100 000 tur (Workers'ın desteklediği en yüksek değer) |
| Yedek: `.db` dosyası | Yedek: tek **JSON** dosyası (tüm tablolar + R2'deki tasarımlar ve görseller) |
| Saatlik temizlik | Günlük zamanlanmış görev (03:17 UTC) |

Kurulum bir kez yapılır, yaklaşık 15 dakika sürer.

## En kolay yol: KUR.bat
Windows'ta klasördeki **KUR.bat** dosyasına çift tıklayın. Node.js yoksa kurar; ardından aşağıdaki adımların hepsini kendisi yapar. Sizden yalnızca, açılan tarayıcıda Cloudflare'e girip **İzin ver (Allow)** demenizi ister. Sonunda sitenin adresini gösterir, tarayıcıda açar ve `ADRES.txt` dosyasına yazar. R2 hesabınızda etkin değilse durur ve ne yapacağınızı söyler.

Aşağıdaki bölümler aynı işin elle yapılışıdır.

## 1. Hazırlık
1. Cloudflare hesabınıza girin (MADi +Collage'ı yüklediğiniz hesap olabilir).
2. **R2'yi etkinleştirin:** Panel › R2 Object Storage › "Purchase R2 / Etkinleştir". Cloudflare kart bilgisi isteyebilir; ücretsiz kotanın (10 GB depolama) içinde ücret alınmaz.
3. Bilgisayarınıza **Node.js LTS** kurun (nodejs.org). Sunucuya kurulmaz; yalnızca yükleme aracını (wrangler) çalıştırmak için gereklidir.

## 2. Kurulum komutları
Bu klasörü açın; klasörde bir terminal (Windows'ta "Terminalde aç" / PowerShell) açıp sırayla çalıştırın:

```bash
npm install                                   # wrangler aracını indirir
npx wrangler login                            # tarayıcı açılır, Cloudflare hesabına izin verin
npx wrangler d1 create madi                   # çıktıdaki database_id değerini kopyalayın
```

`wrangler.jsonc` dosyasını açın:
- `"database_id": "BURAYA-D1-KIMLIGI"` satırına kopyaladığınız kimliği yazın.
- `"ADMIN_EMAIL"` değerini yönetici e-postanızla değiştirin.

```bash
npx wrangler r2 bucket create madi-dosyalar   # dosya deposu
npx wrangler d1 migrations apply madi --remote   # tabloları oluşturur ("y" ile onaylayın)
npx wrangler deploy                           # yayınlar
```

Son komut adresi yazar: `https://madi.<hesap-adınız>.workers.dev`.

**İlk yönetici:** siteyi açıp `ADMIN_EMAIL` adresiyle **Kayıt ol**; şifreyi kendiniz belirleyin. Hiç yönetici yokken bu e-postayla kayıt olan hesap yönetici olur; yönetici oluştuktan sonra bu kural bir daha çalışmaz. Yayından hemen sonra kayıt olun (o ana kadar adresi bilen biri bu e-postayla kayıt olmayı deneyebilir). İsterseniz bunun yerine `npx wrangler secret put ADMIN_PASSWORD` ile yönetici şifresini önceden de tanımlayabilirsiniz.

## 3. Kendi alan adınız (isteğe bağlı)
Panel › Workers & Pages › **madi** › Settings › Domains & Routes › Add › Custom domain (ör. `tasarim.artuklu.edu.tr`). Alan adının DNS'i Cloudflare'de olmalıdır; değilse üniversite bilgi işlem birimiyle konuşun ya da `workers.dev` adresini kullanın.
Alan adını bağladıktan sonra `wrangler.jsonc` içindeki `vars` bölümüne `"BASE_URL": "https://tasarim.artuklu.edu.tr"` ekleyip yeniden `npx wrangler deploy` yapın. Böylece şifre sıfırlama bağlantıları doğru adresle oluşur.

## 4. E-posta (isteğe bağlı) — şifremi unuttum
`vars` bölümüne ekleyin: `"SMTP_HOST"`, `"SMTP_PORT"` (465 veya 587), `"SMTP_USER"`, `"SMTP_FROM"`, gerekirse `"SMTP_TLS"` (`ssl` | `starttls`). Şifreyi ayrıca girin:

```bash
npx wrangler secret put SMTP_PASS
```

Cloudflare 25 numaralı bağlantı noktasını engeller; 465 veya 587 kullanın. E-posta ayarlanmazsa şifre talepleri, eskisi gibi yönetici panelinde görünür.

## 5. Çeviri sunucusu (isteğe bağlı) — Çok dilli afiş
`"TRANSLATE_URL": "https://ceviri.kurum.edu.tr"` (LibreTranslate uyumlu). Anahtar gerekiyorsa `npx wrangler secret put TRANSLATE_KEY` ile girin.

## 6. Güncelleme
Yeni bir MAU Tasarım Stüdyosu sürümü geldiğinde `public/` klasörünü yenisiyle değiştirip `npx wrangler deploy` yapın. Veriler (D1 ve R2) korunur.

## 7. Yedek
- **Uygulama içinden:** Yönetici paneli › Veritabanı yedeğini indir. Tek bir `madi-yedek-TARİH.json` dosyası iner; tüm tabloları, tasarımları ve görselleri içerir.
- **Cloudflare tarafında:** D1'in "Time Travel" özelliği ücretsiz planda 7 gün, ücretli planda 30 gün geriye dönmenizi sağlar (`npx wrangler d1 time-travel restore madi --timestamp=...`).

## 8. Plan ve sınırlar — önemli
Cloudflare'in **ücretsiz Workers planında istek başına işlemci süresi 10 ms** ile sınırlıdır. MAU Tasarım Stüdyosu'nda bunu aşabilecek işler:

| İş | Ölçülen işlemci süresi (yaklaşık) |
|---|---|
| Giriş / kayıt / şifre değiştirme (PBKDF2) | 16 ms |
| 1 MB'lık proje kaydı | 8 ms |
| 5 MB'lık proje kaydı (fotoğraflı) | 47 ms |

Cloudflare ara sıra aşımlara tolerans gösterir, ama süreklileşen aşımlarda istek **1102 hatasıyla** kesilir. Bu yüzden:
- **Deneme ve küçük kullanım:** ücretsiz plan yeterli olabilir.
- **Üniversite geneli kullanım:** **Workers Paid** (aylık 5 $) önerilir. İstek başına 30 sn işlemci süresi verir; D1 10 GB'a, günlük istek sınırı da çok daha yükseğe çıkar.

- **Bellek:** Workers'ta istek başına bellek 128 MB'dır (iki planda da). Tek bir proje kaydı ~25 MB'ı aşarsa (çok sayıda büyük fotoğraf) kayıt başarısız olabilir; Node sürümündeki 40 MB sınırı burada pratikte daha düşüktür.

Diğer ücretsiz plan sınırları: günde 100 000 istek, D1 500 MB (tasarımlar R2'de olduğu için yeterli), R2 10 GB, istek başına 100 MB yükleme.

## Yönetim Konsolu
Node sürümüyle birebir aynıdır (sol menü › Yönetim): genel bakış grafikleri, üye tablosu ve toplu işlemler, CSV, üye çekmecesi, tüm tasarımlar, stok yükleme, açık oturumlar (cihaz ve IP — Cloudflare'in `CF-Connecting-IP` başlığından), işlem kaydı, ayarlar (izinli e-posta alanları, duyuru türü, **bakım modu**) ve sistem (D1 ve R2 boyutu, tam yedek, anında temizlik). Var olan bir kuruluma güncelleme yüklediğinizde yeni oturum sütunları ilk istekte kendiliğinden eklenir; ek komut gerekmez.

## 9. Yerel deneme (isteğe bağlı)
`.dev.vars` adlı bir dosya oluşturun, içine `ADMIN_PASSWORD=Deneme12345` yazın, ardından:

```bash
npx wrangler d1 migrations apply madi --local
npx wrangler dev
```

Uygulama http://localhost:8787 adresinde açılır.

## Klasör yapısı
```
wrangler.jsonc        Cloudflare yapılandırması (D1, R2, statik dosyalar, cron)
src/worker.js         sunucu (tüm /api uç noktaları)
migrations/0001_init.sql   veritabanı şeması
public/               uygulama (index.html, pdf.html, lib/, logo)
tools/devshim.mjs     yalnızca geliştirme: Workers ortamının Node taklidi (testler için)
```

## Kuruma özel sürüm: Mardin Artuklu Üniversitesi
Bu paket MAU Tasarım Stüdyosu'nun (eski adı MADi) **yalnızca Mardin Artuklu Üniversitesi için** ayarlanmış sürümüdür (sürüm 1.2.0-mau).

**Kurum e-postasıyla üyelik.** Siteye yalnızca `@artuklu.edu.tr` ile biten adreslerle üye olunabilir. Alt alan adları da kabul edilir (örn. `@ogr.artuklu.edu.tr`). Bu kuraldan muaf olanlar şunlardır:
- `ADMIN_EMAIL` adresi (ilk yönetici)
- Yöneticinin "Üyeler › Yeni üye" ile açtığı hesaplar
- Yönetim Konsolu › Kurum & Marka › "İstisna e-postalar" listesindeki adresler

Varsayılan alan `wrangler.jsonc` içindeki `ALLOWED_DOMAINS` değeridir. Panelden değiştirilen değer bunun yerine geçer.

**Kurum & Marka (Yönetim Konsolu).** Bu bölümden şunlar ayarlanır:
- Kurum adı, kısa ad ve logo. Logo PNG, JPEG veya WEBP olmalı ve en fazla 2 MB olabilir; SVG güvenlik nedeniyle kabul edilmez.
- Renk paleti ve kurum yazı tipleri
- Marka kilidi ve logo kilidi
- E-posta kuralları

**Marka kilidi (üyeler için).**
- Renk seçicilerde yalnızca kurum paleti görünür. Kurum dışı bir renk girilirse en yakın palet rengine çevrilir.
- Yazı tipi listeleri kurum yazı tipleriyle sınırlıdır.
- Bir tasarım açıldığında içinde bulunan renkler ve yazı tipleri korunur; hazır şablonlar bozulmaz.
- Yöneticiler bu kilitten etkilenmez.

**Logo kilidi.** Yönetici, editördeki **MAÜ** menüsünden "Şablon logosu ekle" ya da "Seçili görseli şablon logosu yap" seçeneğiyle bir logoyu kilitleyebilir. Kilitli logoyu üyeler silemez, taşıyamaz, boyutunu ya da görselini değiştiremez.

**Kurumsal şablonlar.**
- Yönetici bir tasarımı editördeki **MAÜ › Kurumsal şablon olarak yayınla** seçeneğiyle yayınlar.
- Yayınlanan şablon, giriş yapmış tüm üyelerin ana sayfasındaki "MAÜ Kurumsal Şablonları" bölümünde görünür. Üye şablona tıklayınca kendine ait bir kopya açılır.
- Yönetici şablonları Kurum & Marka bölümünden yeniden adlandırabilir ya da kaldırabilir.
- Şablon gövdeleri R2'de (`ktpl/`) saklanır. Yedek dosyası bunları da içerir.

**Testler.** `node tools/test_kurum_cf.js` (kurum API testleri) ve `node tools/test_sistem_cf.js` (genel sistem testleri) komutlarıyla çalıştırılır.

**Ad ve adres.** Sistemin görünen adı "MAU Tasarım Stüdyosu"dur. Teknik adlar (Worker adı `madi`, D1 veritabanı `madi`, R2 deposu `madi-dosyalar`, `.madi` proje dosyası uzantısı) eski kurulumlarla ve eski proje dosyalarıyla uyum için değiştirilmedi. Bu yüzden varsayılan adres `https://madi.<hesap-adınız>.workers.dev` olur. Kendi alan adınızı (örn. `tasarim.artuklu.edu.tr`) 3. bölümdeki gibi bağlayabilirsiniz.

## Üretken yapay zekâ (Cloudflare Workers AI)
`wrangler.jsonc` içindeki `"ai": { "binding": "AI" }` satırı siteyi Cloudflare Workers AI'a bağlar. Ayrı bir anahtar ya da sunucu gerekmez. Ücretsiz planda Cloudflare günde 10 000 Neuron verir; bu kota her gün 03:00'te (TSİ) yenilenir.

**Kullanıldığı yerler:**
- **Hızlı Başlat:** Kullanıcının yazdığı isteği yapay zekâ okur; başlık, alt başlık, tarih, saat, yer, konuşmacı ve kurum alanlarını doldurur. Tasarımlar yine tarayıcıdaki tasarım motoruyla üretilir. Yapay zekâ kullanılamazsa eski kural tabanlı okuma devreye girer.
- **Editör › MAÜ › Metni yapay zekâyla geliştir:** Yazım düzeltme, kısaltma, resmîleştirme, daha çarpıcı hâle getirme, 3 başlık ya da 3 slogan önerme, İngilizceye çeviri, sosyal medya paylaşım metni + etiket.
- **Haber metninden afiş:** Haber ya da duyuru metni yapıştırılır; yapay zekâ alanları çıkarır, konuşmacıları akademik unvan sırasına koyar, asistan 6 tasarım önerir.
- **Editör › MAÜ › Yapay zekâyla görsel üret:** FLUX modeliyle görsel üretilir. Görsel tuvale eklenebilir, arka plan yapılabilir ya da indirilebilir.
- **Çok dilli afiş:** `TRANSLATE_URL` tanımlı değilse çeviri Workers AI ile yapılır.

**Yönetim Konsolu › Kurum & Marka › Yapay zekâ:** Bu bölümden yapay zekâ, görsel üretimi ve çeviri ayrı ayrı açılıp kapatılır. Üye başına günlük metin hakkı (varsayılan 40) ve görsel hakkı (varsayılan 5) da buradan ayarlanır. Bölüm bugünkü kullanımı da gösterir. Yöneticilere sınır uygulanmaz.

**Modeller** (`vars` ile değiştirilebilir):
- `AI_TEXT_MODEL`: varsayılan `@cf/google/gemma-4-26b-a4b-it` (düşünme modu kapalı); yanıt vermezse yedek model `AI_TEXT_MODEL2`: `@cf/meta/llama-3.3-70b-instruct-fp8-fast`
- `AI_IMAGE_MODEL`: `@cf/black-forest-labs/flux-1-schnell`
- `AI_TRANSLATE_MODEL`: `@cf/meta/m2m100-1.2b`

Günlük ücretsiz kota dolarsa kullanıcı "kota doldu" uyarısı görür; site çalışmaya devam eder.

Test: `node tools/test_ai_cf.js` (sahte yapay zekâyla).

## Canva+ araçları (1.3.0)
Editörde **Ctrl+K** (komut paleti) ya da üst çubuktaki **MAÜ** menüsü › *Araçlar* bölümünden açılır. Kodu `client/canva_plus.js`; `python3 tools/inject_plus.py` ile `public/index.html` sonuna eklenir.
- **Toplu üretim:** Tasarımdaki değişecek metinlere `{{AD_SOYAD}}`, `{{UNVAN}}` gibi yer tutucular yazılır (ya da metni seçip “Seçili metni alan yap”). Excel (.xlsx), CSV/TSV dosyası ya da Excel'den kopyala-yapıştır ile liste verilir; ilk satır sütun başlıklarıdır. Çıktı: tek PDF (her kişi bir sayfa), ZIP içinde kişi adlarıyla PNG ya da PDF, veya tasarıma yeni sayfalar. En fazla 500 satır. İşlem tarayıcıda yapılır, sunucu kotası harcanmaz.
- **Özel günler ve kandiller:** Ana sayfadaki *Takvim* ve *Yaklaşan özel günler* kartı. Resmî/anma günleri her yıl otomatik; dinî günler Diyanet İşleri Başkanlığı 2027 takvimine göre elle girilmiştir (`RELIGIOUS` listesi) — 2028 için yıl sonunda güncellenmelidir. Tek tıkla gönderi, hikâye ya da afiş önerileri açılır.
- **Yayın öncesi kurumsal denetim:** Tarih–gün uyumu (ör. “12 Mayıs 2027 Pazartesi” → Çarşamba), geçmiş tarih, akademik unvan yazımı (Prof.Dr. → Prof. Dr.), kurum adı yazımı, unutulan örnek metin ve `{{ALAN}}`, kurum logosu, düşük çözünürlüklü görsel. Düzeltilebilenler tek tıkla düzeltilir.
- **Akıllı arka plan kaldırma:** Tarayıcıda açık kaynak MODNet modeli (Apache-2.0, ilk kullanımda ~25 MB `huggingface.co`'dan indirilir, sonra tarayıcı önbelleğinde kalır; fotoğraf sunucuya gönderilmez). Model yüklenemezse eski renk tabanlı yöntem kullanılır. MODNet insan/portre fotoğraflarında iyi sonuç verir.
- **Komut paleti (Ctrl+K):** Tüm araçlar ve editördeki adı olan düğmeler adla aranıp çalıştırılır.

Test: `node tools/test_plus_ui.js` (Playwright + Chrome, sahte yapay zekâ ile).

## 1.4 — Ana sayfa 2.0 ve Tema 3 (shadcn/ui tasarım dili)
- `client/home_v2.js`: sade ana sayfa (yapay zekâ isteği + 5 temel biçim, özel gün şeridi, gruplu sol menü, mobil alt menü, boş tuval rehberi). Kapatmak için: `localStorage.madiHomeV2='0'`.
- `client/theme_v3.js`: GitHub'daki shadcn/ui (MIT) "zinc" renk dilinde koyu tema; MAÜ moru vurgu rengi. Canva'dan uyarlananlar: seçimde yüzen bağlam çubuğu, seçimin altında hızlı eylem çubuğu (yapay zekâ / arka plan / çoğalt / kilitle / sil), "Yeniden boyutlandır ▾" menüsü (ölçü, çok dilli, toplu üretim, tüm biçimler), "+ Sayfa ekle", sade şablon üst kutusu. Kapatmak için: `localStorage.madiThemeV3='0'`.
- Modüller `python3 tools/inject_plus.py` ile `public/index.html`'e eklenir. Testler: `tools/test_home_v2.js`, `tools/test_theme_v3.js`.
- Kurumsal renk: MAÜ bordosu **#8F1860**. `python3 tools/brand_color.py` arayüzdeki mor/indigo tonlarını bordo ölçeğine çevirir (yalnızca `<style>` blokları ve `client/*.js`; şablon renkleri değişmez). Kurum paletinin varsayılan ilk rengi "MAÜ Bordo #8f1860" (src/worker.js). Sürüm 1.4.0-mau.

## 1.5 — Yapay zekâ 2.0 ve Yönetim Konsolu+
- **Görsel stüdyosu** (Cloudflare Workers AI, ücretsiz plan): varsayılan **FLUX.2 [dev]** (en yüksek kalite, ~150 Neuron/görsel), FLUX.2 [klein] (hızlı), FLUX.1 [schnell] (en ekonomik, yedek), isteğe bağlı Leonardo **Lucid Origin** (görselde yazı; pahalı, yöneticinin açması gerekir). 6 en/boy oranı, 12 profesyonel stil, akıllı istem (Türkçe tarif → sanat yönetmeni İngilizce istemi), kurum renkleri, afiş zemini (başlık boşluğu), seçili görseli referans alma ve "Benzerini üret" (FLUX.2 çoklu referans). Model hata verirse otomatik olarak FLUX.1 [schnell] ile üretilir.
- **Tasarım değerlendirme** (`POST /api/ai/critique`): tuval görüntüsü görme modeline (Gemma 4, yedek Llama 4 Scout) gösterilir; puan, güçlü yönler, öncelikli öneriler, renk ve başlık önerisi. ⋯ menüsü ve Ctrl+K.
- **Metin**: davetiye, basın bülteni, tebrik/anma, erişilebilir alt metin, hashtag işlemleri ve üslup seçimi.
- **Yönetim Konsolu › Yapay Zekâ**: günlük kullanım, 14 günlük grafik, model bazında kullanım, tahmini Neuron, izinli/varsayılan model, günlük haklar, üye bazında sınır ve kapatma, bağlantı testi.
- **Yönetim Konsolu › Özellikler**: 11 modül üyeler için açılıp kapatılır (yapay zekâ, çeviri, görsel yükleme, kişisel şablon sunucuda da engellenir).
- **Tasarımlar**: "Düzenle" ile üyenin tasarımını editörde açıp **sahibinin hesabına kaydetme**, "Devret" ile başka üyeye devretme ya da kopyasını verme (işlem kaydına yazılır).
- Dosyalar: `client/admin_plus.js` (yeni), `client/canva_plus.js`, `client/theme_v3.js`, `src/worker.js`, `tools/devshim.mjs`. Testler: `tools/test_ai2_cf.js`, `tools/test_admin_ai_ui.js`. Sürüm 1.5.0-mau.

## 1.6 — MAÜ Premium şablonlar
- `client/templates_pro.js`: özgün şablon motoru (9 biçim, 18 yerleşim, 6 kurum paleti, Selçuklu yıldızı deseni, hilal, çerçeve, otomatik metin sığdırma ve dikey ortalama) ve 53 Türkçe, kuruma özel şablon (10 kategori: konferans, söyleşi, duyuru, özel gün/kandil, mezuniyet/tören, sunum, sosyal medya, belge/sertifika, kart/davetiye, web/video).
- Fotoğraflar FLUX.2 [dev] ile özgün üretilir ve ortak stok görsellere `tp:<anahtar>` adıyla kaydedilir (bir kez). Yönetim Konsolu › Kurum & Marka › "Premium şablonları yayınla / güncelle" hepsini kurumsal şablon olarak yayınlar; tekrar çalıştırmak günceller.
- Galeri: ana sayfada "MAÜ Premium Şablonlar" (gerçek oranlı döşeme, kategori/biçim filtresi, arama), editörün Şablonlar panelinde "MAÜ Premium" bölümü. Test: `tools/test_tplpro_ui.js`.
