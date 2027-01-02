/* ===================== MAU Tasarım Stüdyosu · Arayüz cilası =====================
   2 Ocak 2027 incelemesinin düzeltmeleri (yalnız görünüm ve yerleşim; işlev değişmez):
   mobilde taşan satırlar ve sıkışık üst çubuk, tek satırlı seçim araç çubuğu, dokunma alanları, bildirim konumu,
   ana sayfa boşlukları ve bölüm sırası, "Kaydedildi" göstergesi, kısa ipucu metni, zeminde kurumsal renkler.
   Kapatmak için: localStorage.madiPolish = '0' */
(function () {
  'use strict';
  if (window.madiPolish) return;
  try { if (localStorage.getItem('madiPolish') === '0') return; } catch (e) { }
  const $ = s => document.querySelector(s), MOB = () => innerWidth <= 640;

  const css = document.createElement('style'); css.id = 'madiPolishCss';
  css.textContent = `
/* --- ana sayfa: boşluklar ve bölüm başlıkları --- */
#home #hv2Start{padding-bottom:26px!important;margin-bottom:0!important}#home #hv2Day{margin-top:18px!important}
#home main.mn>section>h2,#home main.mn>section .hh>h2,#home #hPrj h2,#home #hTpl h2,#home #tpPro h2{font-size:20px!important;line-height:1.25!important;font-weight:700!important;letter-spacing:-.01em!important}
#home.pl-noprj #hPrj{order:7!important}
/* --- kayıt göstergesi --- */
#saveStatus.pl-ok{color:#34d399!important;background:rgba(16,185,129,.1)}#saveStatus.pl-ok::before{content:"";width:6px;height:6px;border-radius:50%;background:currentColor;margin-right:2px}
/* --- öneriler: gruplu liste sığsın (yine de kaydırılabilir) --- */
#aiEditBar .aie-s{max-height:min(72vh,560px)!important}@media (max-width:640px){#aiEditBar .aie-s{max-height:min(58vh,520px)!important}}
/* --- zemin: kurumsal renkler --- */
#plBrand{margin-bottom:14px}#plBrand .pl-sw{display:grid;grid-template-columns:repeat(8,minmax(0,1fr));gap:6px}
#plBrand button{aspect-ratio:1;border-radius:50%;border:1px solid #ffffff30;cursor:pointer;transition:transform .12s;box-shadow:inset 0 0 0 1px #0002}#plBrand button:hover{transform:scale(1.1)}#plBrand button:focus-visible{outline:2px solid #f0abfc;outline-offset:2px}
#plBrand .pl-h{display:flex;align-items:center;gap:6px;margin-bottom:8px;font-size:12px;font-weight:600;color:#9ca3af;text-transform:uppercase;letter-spacing:.06em}#plBrand .pl-h i{width:8px;height:8px;border-radius:2px;background:#8f1860;font-style:normal}
/* --- Görseller: kurumsal fotoğraf arşivi --- */
#stockImageList.pl-stg{max-height:460px;overflow:auto;padding-right:2px}
.pl-st{position:relative;display:block;aspect-ratio:4/3;border-radius:10px;overflow:hidden;border:1px solid #27272a;background:#18181b;cursor:pointer;padding:0}.pl-st:hover{border-color:#b3206f}.pl-st:focus-visible{outline:2px solid #f0abfc;outline-offset:2px}
.pl-st img{width:100%;height:100%;object-fit:cover;display:block;transition:transform .2s}.pl-st:hover img{transform:scale(1.05)}
.pl-st span{position:absolute;left:6px;bottom:6px;max-width:calc(100% - 12px);padding:2px 7px;border-radius:6px;background:#000a;color:#fff;font:600 10.5px Inter,system-ui,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
/* --- erişilebilirlik: küçük gri yazılarda yeterli kontrast (WCAG AA) --- */
html.dark #home .bn>span,html.dark #saveStatus:not(.pl-ok):not([data-s=err]){color:#8e8e98!important}
.mdt-card .mdt-th[role=button]:focus-visible{outline:2px solid #f0abfc;outline-offset:2px;border-radius:10px}
/* --- mobil --- */
@media (max-width:640px){
  #home .hv2-hd small{font-size:10px!important;letter-spacing:.05em!important;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  #home .hv2-ex,#home .hv2-tools{justify-content:flex-start!important;-webkit-mask-image:linear-gradient(90deg,#000 86%,transparent);mask-image:linear-gradient(90deg,#000 86%,transparent);padding-right:40px!important}
  #home .hv2-ex button,#home .hv2-tools button{min-height:36px!important;padding:0 13px!important}
  #home .hv2-fl a,#home .hv2-fl button{min-height:36px;display:inline-flex;align-items:center}
  /* üst çubuk: ad okunur olsun; Yinele, Birlikte ve Yeniden boyutlandır "⋯" menüsüne geçer */
  body:not(.home-open) header #btnRedo,body:not(.home-open) header #colBtn:not(.on),body:not(.home-open) header #v3Rs{display:none!important}
  header #projectTitleInput{flex:1 1 auto!important;min-width:64px!important;width:auto!important;max-width:none!important;text-overflow:ellipsis}
  header #projectTitleInput{font-size:13px!important}
  header #btnExportMenu{min-height:36px}
  #mdiMoreMenu .pl-mo{display:flex!important}
  /* seçim araç çubuğu: tek satır, yatay kaydırılır */
  #contextToolbar{flex-wrap:nowrap!important;overflow-x:auto!important;overflow-y:hidden!important;justify-content:flex-start!important;gap:6px!important;padding:0 10px!important;height:52px!important;scrollbar-width:none;-webkit-mask-image:linear-gradient(90deg,#000 90%,transparent);mask-image:linear-gradient(90deg,#000 90%,transparent)}
  #contextToolbar::-webkit-scrollbar{display:none}#contextToolbar>*{flex:0 0 auto!important}#contextToolbar *{flex-wrap:nowrap!important}
  #contextToolbar button,#contextToolbar select,#contextToolbar input:not([type=range]){min-height:36px!important}#contextToolbar button{min-width:36px!important}
  #contextToolbar #mobileQuickBar{display:flex!important;flex-wrap:nowrap!important;gap:6px!important;padding:0 8px 0 0!important;margin-right:4px;border:0!important;border-right:1px solid #3f3f46!important;background:transparent!important}
  #contextToolbar #mobileQuickBar.hidden{display:none!important}
  #contextToolbar #mobileQuickBar button{min-height:36px!important;min-width:36px!important;padding:0 10px!important;border-radius:9px!important}
  #contextToolbar #mobileQuickBar [data-mq=lock],#contextToolbar #mobileQuickBar [data-mq=dup],#contextToolbar #mobileQuickBar [data-mq=del]{display:none!important}
  #mobileQuickBar:not(.pl-in) button{min-height:36px!important;min-width:36px!important}
  #aiEditBar button{min-height:36px}
  #v3Qa button{min-height:38px!important;min-width:38px!important}
  #pageBar button{min-height:36px!important;min-width:36px!important}
  #home .hu,#home [aria-label='Ana Sayfa']{min-height:36px}
  body:has(#aiEditBar.mob) .adv-toast{bottom:138px!important;max-width:calc(100vw - 32px)}
}
@media (max-width:820px){#home .hv2-dx button,#home .hv2-dx a{min-height:34px}}`;
  document.head.appendChild(css);

  /* ----- ana sayfa: proje yoksa "Son Projelerim" şablonların altına iner ----- */
  function homeOrder() {
    const H = $('#home'), P = $('#hPrj'); if (!H || !P) return;
    const g = $('#hPg'), empty = !g || !g.children.length || /Henüz tasarımınız yok/.test(g.textContent);
    H.classList.toggle('pl-noprj', empty);
  }

  /* ----- kayıt göstergesi: "Açıldı" yerine durum ----- */
  let stBusy = false;
  function status() {
    const s = $('#saveStatus'); if (!s || stBusy) return; const t = (s.textContent || '').trim();
    let n = null; const guest = !(window.__madiHome && __madiHome.CL && __madiHome.CL.uid);
    if (t === 'Açıldı' || t === 'Kaydedildi ✓') n = 'Kaydedildi';
    if (n && t !== n) { stBusy = true; s.textContent = n; s.classList.add('pl-ok'); s.title = guest ? 'Bu tarayıcıda otomatik kaydedildi' : 'Hesabınızda otomatik kaydedildi'; stBusy = false; }
    else if (!n && t !== 'Kaydedildi') s.classList.remove('pl-ok');
  }
  function watchStatus() { const s = $('#saveStatus'); if (!s || s.__pl) return; s.__pl = 1; new MutationObserver(status).observe(s, { childList: true, characterData: true, subtree: true }); status(); }

  /* ----- yapay zekâ kutusu: dar alanda kısa ipucu ----- */
  function hint() {
    const i = $('#aiEditBar [data-p]'); if (!i) return; const full = 'Yapay zekâ ile düzenle: ne değişsin?', short = 'Ne değişsin?';
    const want = i.clientWidth && i.clientWidth < 250 ? short : full; if (i.placeholder !== want) i.placeholder = want;
  }

  /* ----- mobil: "⋯" menüsüne Yinele, Birlikte düzenle, Yeniden boyutlandır ----- */
  function moreMenu() {
    const m = $('#mdiMoreMenu'); if (!m || m.querySelector('.pl-mo')) return !!m;
    const mk = (ic, t, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'pl-mo'; b.style.display = 'none'; b.setAttribute('role', 'menuitem'); b.innerHTML = `<span class="ic" aria-hidden="true">${ic}</span><span>${t}</span>`; b.addEventListener('click', e => { e.stopPropagation(); m.classList.add('hidden'); const mb = $('#mdiMoreBtn'); if (mb) mb.setAttribute('aria-expanded', 'false'); fn(); }); return b; };
    const items = [mk('↪️', 'Yinele', () => { const r = $('#btnRedo'); r && r.click(); }), mk('👥', 'Birlikte düzenle', () => { if (window.madiCollab) madiCollab.dialog(); }), mk('📐', 'Yeniden boyutlandır', () => { const r = $('#v3Rs'); if (r) { r.style.setProperty('display', 'inline-flex', 'important'); r.click(); setTimeout(() => r.style.removeProperty('display'), 0); } })];
    const first = m.firstElementChild; items.forEach(b => m.insertBefore(b, first));
    return true;
  }

  /* ----- mobil: hızlı kontrol çubuğu seçim araç çubuğunun başına taşınır (tek satır) ----- */
  function quickBar() {
    const q = $('#mobileQuickBar'), t = $('#contextToolbar'); if (!q || !t) return;
    const tVis = getComputedStyle(t).display !== 'none' && !t.classList.contains('hidden') && t.getBoundingClientRect().height > 0;
    if (MOB() && tVis) { if (q.parentNode !== t) { t.insertBefore(q, t.firstChild); q.classList.add('pl-in'); } }
    else if (q.parentNode === t) { t.parentNode.insertBefore(q, t.nextSibling); q.classList.remove('pl-in'); }
  }

  /* ----- zemin paneli: kurumsal renkler en üstte ----- */
  function brandColors() {
    const pal = $('#solidColorPalette'); if (!pal || $('#plBrand')) return !!pal;
    const org = (window.madiKurum && madiKurum.ORG) || {}, NM = {};
    const op = (Array.isArray(org.palette) ? org.palette : []).map(x => typeof x === 'string' ? { c: x } : x).filter(x => x && /^#[0-9a-f]{6}$/i.test(x.c || ''));
    op.forEach(x => { NM[x.c.toLowerCase()] = x.n || x.c; });
    const base = [['#8f1860', 'MAÜ Bordo'], ['#5e0f40', 'Koyu bordo'], ['#0b2d66', 'Lacivert'], ['#c9a227', 'Altın'], ['#f3e3ec', 'Bordo açığı'], ['#d8c3a5', 'Mardin Taşı'], ['#ffffff', 'Beyaz'], ['#14141a', 'Gece']];
    base.forEach(([c, n]) => { if (!NM[c]) NM[c] = n; });
    const cols = [...new Set([...op.map(x => x.c.toLowerCase()), ...base.map(x => x[0])])].slice(0, 8);
    const box = document.createElement('div'); box.id = 'plBrand';
    box.innerHTML = `<div class="pl-h"><i></i>Kurumsal renkler</div><div class="pl-sw">${cols.map(c => `<button type="button" data-c="${c}" style="background:${c}" title="${NM[c]}" aria-label="Zemin: ${NM[c]}"></button>`).join('')}</div>`;
    box.addEventListener('click', e => { const b = e.target.closest('[data-c]'); if (!b) return; const c = b.dataset.c; state.canvas.background = c; try { DOM.posterCanvas.style.background = c; } catch (x) { } try { recordState(); } catch (x) { } try { toast('Zemin: ' + (NM[c] || c)); } catch (x) { } });
    const wrap = pal.parentNode; wrap.parentNode.insertBefore(box, wrap);
    return true;
  }

  /* ----- Görseller paneli: dış siteden 4 rastgele fotoğraf yerine kurumsal fotoğraf arşivi (FLUX.2 ile üretilmiş, sunucuda) ----- */
  const TP_AD = { kampus: 'Kampüs', salon: 'Konferans salonu', kutuphane: 'Kütüphane', lab: 'Laboratuvar', yz: 'Yapay zekâ', mardin: 'Mardin panorama', tas: 'Mardin taşı', gece: 'Mardin gece', mezuniyet: 'Mezuniyet', ogrenci: 'Öğrenciler',
    konser: 'Konser', bahar: 'Bahar', kitap: 'Kitap ve kalem', teknoloji: 'Teknoloji', elyazma: 'El yazması', saglik: 'Sağlık', soylesi: 'Söyleşi sahnesi', webinar: 'Webinar', sanat: 'Sanat atölyesi', spor: 'Spor',
    portre1: 'Portre 1', portre2: 'Portre 2', portre3: 'Portre 3', portre4: 'Portre 4', cami: 'Tarihî cami', kis: 'Kış', kongre: 'Kongre', mezun2: 'Mezun', tercih: 'Tercih dönemi', kariyer: 'Kariyer günleri',
    fener: 'Fenerler', muze: 'Müze', kod: 'Kodlama', gonullu: 'Gönüllülük', kahve: 'Türk kahvesi', tiyatro: 'Tiyatro', ova: 'Mezopotamya ovası', bayrak: 'Türk bayrağı', anne: 'Anneler Günü', baba: 'Babalar Günü',
    fetih: 'İstanbul', ud: 'Ud', lale: 'Lale', su: 'Su', dunya: 'Dünya', nevruz: 'Nevruz', hayvan: 'Hayvanları koruma', mum: 'Anma', gida: 'Buğday' };
  let stockDone = false;
  async function stockPanel() {
    const box = $('#stockImageList'); if (!box || stockDone) return; if (!box.offsetParent) return;   // panel açılınca bir kez
    stockDone = true; let L = [];
    try { L = await fetch('/api/stock', { credentials: 'same-origin', headers: { 'X-Requested-With': 'studyo' } }).then(r => r.ok ? r.json() : []); } catch (e) { }
    const tp = L.filter(x => /^tp:[a-z0-9_]+$/.test(x.name || '')); if (!tp.length) return;   // arşiv yoksa eski örnekler kalır
    const h = box.previousElementSibling; if (h && /Örnek Stok/i.test(h.textContent)) h.textContent = 'Kurumsal fotoğraflar (' + tp.length + ')';
    box.innerHTML = tp.map(x => { const k = x.name.slice(3); return `<button type="button" class="pl-st" data-u="${x.url}" title="${TP_AD[k] || k}"><img src="${x.thumb}" alt="" loading="lazy" decoding="async"><span>${TP_AD[k] || k}</span></button>`; }).join('');
    box.classList.add('pl-stg');
    box.addEventListener('click', e => { const b = e.target.closest('.pl-st'); if (!b) return; try { addImageToCanvas(b.dataset.u); } catch (er) { try { toast('Görsel eklenemedi'); } catch (x) { } } });
  }

  /* ----- erişilebilirlik: düğme içinde düğme olmasın (şablon kartları) — kart grup olur, küçük resim düğme görevini üstlenir ----- */
  function cardsA11y() {
    document.querySelectorAll('.mdt-card[role=button]').forEach(c => {
      if (!c.querySelector('button, a[href], [tabindex]:not(.mdt-card)')) return;
      const th = c.querySelector('.mdt-th') || c.firstElementChild; if (!th) return;
      const lab = c.getAttribute('aria-label') || ''; c.setAttribute('role', 'group'); c.removeAttribute('tabindex'); if (lab) c.setAttribute('aria-label', lab.replace(/ şablonunu aç$/, ''));
      th.setAttribute('role', 'button'); th.tabIndex = 0; th.setAttribute('aria-label', lab || 'Şablonu aç');
      th.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); th.click(); } });
    });
  }

  let t0 = 0;
  function tick() { try { homeOrder(); watchStatus(); hint(); moreMenu(); quickBar(); brandColors(); stockPanel(); cardsA11y(); } catch (e) { } }
  (function loop() { tick(); setTimeout(loop, document.hidden ? 2000 : document.body && document.body.classList.contains('lite') ? 1500 : 500); })();
  addEventListener('resize', () => { clearTimeout(t0); t0 = setTimeout(tick, 120); });
  window.madiPolish = { tick };
})();
