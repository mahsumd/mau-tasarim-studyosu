/* ===================== 16) Ana sayfa 2.0 + editör kolaylıkları =====================
   ChatGPT, Gemini ve Claude beyin fırtınasının ortak sonucu:
   - Tek ve belirgin başlangıç: "Bugün ne hazırlıyoruz?" + yapay zekâ isteği + biçim kartları (hero, 4 hızlı kart, sağdaki
     Hızlı Başlat ve Hızlı İşlemler bunun içinde birleşti).
   - Sağ sütun kalktı, içerik genişledi; özel günler ince bir şeride, son projeler yukarı taşındı.
   - Boş "kurumsal şablonlar" bölümü üyelere gizlenir; sol menüdeki kategori listesi kalktı (şablon filtreleri aynı işi görüyor).
   - Mobilde alt gezinme çubuğu, kısa başlık, yatay kaydırılan biçim kartları.
   - Editörde boş tuval rehberi.
   Mevcut öğeler silinmez (CSS ile gizlenir), tüm eski kimlikler ve işleyiciler çalışmaya devam eder. Kapatmak için:
   localStorage.setItem('madiHomeV2','0') */
(function () {
  'use strict';
  if (window.madiHomeV2) return;
  let off = false; try { off = localStorage.getItem('madiHomeV2') === '0'; } catch (e) { }
  if (off) return;
  const setT = (el, t) => { if (el.textContent !== t) el.textContent = t; };
  const $ = s => document.querySelector(s), esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const HM = () => window.__madiHome || {}, say = m => { try { toast(m); } catch (e) { } };
  const P = () => window.madiPlus || {};
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  const FM = [
    { k: 'ig', n: 'Instagram gönderisi', s: '1080 × 1350', w: 1080, h: 1350, r: [4, 5] },
    { k: 'story', n: 'Hikâye / Reels', s: '1080 × 1920', w: 1080, h: 1920, r: [9, 16] },
    { k: 'kare', n: 'Kare gönderi', s: '1080 × 1080', w: 1080, h: 1080, r: [1, 1] },
    { k: 'a4', n: 'Afiş (A4)', s: '210 × 297 mm', w: 1240, h: 1754, r: [5, 7] },
    { k: 'sunum', n: 'Sunum 16:9', s: '1920 × 1080', w: 1920, h: 1080, r: [16, 9] },
    { k: 'belge', n: 'Sertifika / Belge', s: 'A4 yatay', w: 1754, h: 1240, r: [7, 5] },
    { k: 'banner', n: 'Web manşet', s: '1920 × 1080', w: 1920, h: 1080, r: [16, 9], ai: 'banner' },
    { k: 'davetiye', n: 'Davetiye', s: '127 × 178 mm', w: 1000, h: 1402, r: [5, 7], ai: 'davetiye' }
  ];
  const EX = [['Panel duyurusu', "Edebiyat Fakültesi 14 Mart 2027 Pazar saat 10.00'da Kongre Merkezi'nde 'Mezopotamya'da Diller' paneli düzenliyor. Konuşmacılar: Prof. Dr. Ayşe Demir, Doç. Dr. Mehmet Kaya.", 'ig'],
    ['Kandil tebriği', 'Miraç Kandili tebrik gönderisi, Mardin Artuklu Üniversitesi, geleneksel ve zarif', 'ig'],
    ['Mezuniyet töreni', '2027 Mezuniyet Töreni, 25 Haziran 2027 saat 17.00, Kampüs Açık Hava Tiyatrosu, tüm mezunlarımız ve aileleri davetlidir', 'a4'],
    ['Webinar', "Çevrim içi webinar: 'Yapay Zekâ ile Akademik Yazım', 20 Şubat 2027 saat 20.00, Zoom, konuşmacı Dr. Öğr. Üyesi Elif Arslan", 'story'],
    ['Katılım belgesi', 'Uluslararası Mardin Sempozyumu katılım belgesi', 'belge']];
  const CORE = ['ig', 'story', 'a4', 'sunum', 'belge'];
  const sv = d => `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICO = { news: sv('<path d="M4 5h13v14H6a2 2 0 0 1-2-2z"/><path d="M17 8h3v9a2 2 0 0 1-2 2"/><path d="M7 9h7M7 13h7M7 16h4"/>'), bulk: sv('<rect x="3" y="7" width="13" height="13" rx="2"/><path d="M8 7V4h13v13h-5"/><path d="M6 12h7M6 15h5"/>'), cal: sv('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>'), grid: '<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/></svg>' };
  const hello = () => { const h = new Date().getHours(); return h < 6 ? 'İyi geceler' : h < 12 ? 'Günaydın' : h < 18 ? 'İyi günler' : 'İyi akşamlar'; };
  const firstName = () => { const CL = HM().CL || {}; const n = String(CL.name || CL.ad || '').trim(); return n && !/yönetici|admin/i.test(n) ? n.split(/\s+/)[0] : ''; };

  async function blank(f) {
    try { await startNewDesign({ w: f.w, h: f.h }, { title: f.n }); } catch (e) { say('Tasarım açılamadı'); return; }
    try { HM().hide(); } catch (e) { document.body.classList.remove('home-open'); }
  }
  function ask(text, fmt) {
    const t = String(text || '').trim();
    if (t.length < 4) { say('Ne tasarlamak istediğinizi birkaç kelimeyle yazın'); $('#hv2Q') && $('#hv2Q').focus(); return; }
    if (window.madiAiDesign) window.madiAiDesign.open(t, fmt || 'ig'); else say('Tasarım asistanı yüklenmedi');
  }

  function build() {
    const mn = $('#home main.mn'); if (!mn || $('#hv2Start')) return !!$('#hv2Start');
    const st = document.createElement('section'); st.id = 'hv2Start'; st.className = 'hv2-start';
    const nm = firstName();
    st.innerHTML = `
      <div class="hv2-hd"><small>Mardin Artuklu Üniversitesi · Kurumsal İletişim</small>
        <h1>${hello()}${nm ? ', ' + esc(nm) : ''}. <span>Bugün ne hazırlıyoruz?</span></h1></div>
      <form class="hv2-ask" autocomplete="off">
        <span class="hv2-sp" aria-hidden="true">✦</span>
        <textarea id="hv2Q" rows="2" aria-label="Ne tasarlamak istiyorsunuz?" placeholder="Etkinliğinizi anlatın, tasarımınızı hazırlayalım… Örn: 12 Mayıs 14:00, Kongre Merkezi'nde Yapay Zekâ ve Eğitim semineri, konuşmacı Prof. Dr. …"></textarea>
        <select id="hv2F" aria-label="Biçim">${FM.slice(0, 6).map(f => `<option value="${f.k}">${f.n}</option>`).join('')}</select>
        <button type="submit" class="hv2-go">Tasarla <span aria-hidden="true">→</span></button>
      </form>
      <div class="hv2-ex" aria-label="Örnek istekler"><span>Örnekler:</span>${EX.map((x, i) => `<button type="button" data-ex="${i}">${esc(x[0])}</button>`).join('')}</div>
      <p class="hv2-tip"><b class="hv2-ai">Yapay zekâ</b> metninizden başlık, tarih, yer ve konuşmacıları çıkarır; kurumsal kimliğe uygun 6 tasarım önerir. Tasarım bilgisi gerekmez.</p>
      <div class="hv2-tools"><span>Kısayollar</span>
        <button type="button" data-v="news">${ICO.news}Haber metninden afiş</button>
        <button type="button" data-v="bulk">${ICO.bulk}Toplu sertifika / yaka kartı</button>
        <button type="button" data-v="cal">${ICO.cal}Özel günler takvimi</button></div>
      <div class="hv2-fl"><h2>Ya da biçimle başlayın</h2><button type="button" class="hv2-lk" data-v="custom">Özel ölçü →</button></div>
      <div class="hv2-fm" role="group" aria-label="Biçimle başla">
        ${FM.map((f, i) => `<button type="button" data-fm="${i}" class="${CORE.includes(f.k) ? '' : 'more'}"><i style="aspect-ratio:${f.r[0]}/${f.r[1]}"></i><b>${f.n}</b><small>${f.s}</small></button>`).join('')}
        <button type="button" class="hv2-mt" data-v="more" aria-expanded="false"><i class="ic">${ICO.grid}</i><b>Tüm biçimler</b><small>+${FM.length - CORE.length} biçim</small></button>
      </div>`;
    mn.prepend(st);

    const day = document.createElement('section'); day.id = 'hv2Day'; day.className = 'hv2-day';
    st.after(day); renderDay();

    const q = st.querySelector('#hv2Q');
    const grow = () => { q.style.height = 'auto'; q.style.height = Math.min(140, q.scrollHeight) + 'px'; };
    q.addEventListener('input', grow);
    q.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(q.value, $('#hv2F').value); } });
    st.querySelector('form').addEventListener('submit', e => { e.preventDefault(); ask(q.value, $('#hv2F').value); });
    st.addEventListener('click', e => {
      const f = e.target.closest('[data-fm]'), v = e.target.closest('[data-v]');
      if (f) { blank(FM[+f.dataset.fm]); return; }
      const x = e.target.closest('[data-ex]'); if (x) { const it = EX[+x.dataset.ex]; q.value = it[1]; $('#hv2F').value = it[2]; grow(); q.focus(); q.setSelectionRange(q.value.length, q.value.length); return; }
      if (!v) return;
      if (v.dataset.v === 'news') P().newsDialog ? P().newsDialog() : say('Yükleniyor…');
      else if (v.dataset.v === 'custom') { const b = $('#hNew'); if (b) b.click(); }
      else if (v.dataset.v === 'cal') P().calendarDialog && P().calendarDialog();
      else if (v.dataset.v === 'more') { const o = st.classList.toggle('hv2-all'); v.setAttribute('aria-expanded', o); v.querySelector('b').textContent = o ? 'Daha az' : 'Tüm biçimler'; }
      else if (v.dataset.v === 'bulk') blankThen({ w: 1754, h: 1240, n: 'Toplu sertifika' }, () => P().bulkDialog && P().bulkDialog());
    });
    return true;
  }
  async function blankThen(f, fn) { await blank(f); await sleep(500); fn(); }

  function renderDay() {
    const el = $('#hv2Day'); if (!el || !P().upcoming) return;
    const L = P().upcoming(new Date(), 45); if (!L.length) { el.hidden = true; return; }
    const x = L[0], AY = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
    const next = L.slice(1, 4).map(y => `<button type="button" data-dn="${L.indexOf(y)}">${y.d.getDate()} ${AY[y.d.getMonth()].slice(0, 3)} · ${esc(y.n)}</button>`).join('');
    el.innerHTML = `<div class="hv2-dm"><span class="hv2-dd"><b>${x.d.getDate()}</b>${AY[x.d.getMonth()].slice(0, 3)}</span>
      <div><small>${x.left === 0 ? 'Bugün' : x.left === 1 ? 'Yarın' : x.left + ' gün sonra'}</small><b>${esc(x.n)}</b></div>
      <button type="button" class="hv2-dp" data-dn="0">${x.t === 'anma' ? 'Anma' : 'Tebrik'} gönderisi hazırla</button></div>
      <div class="hv2-dx"><span>Sırada:</span>${next}<button type="button" class="hv2-lk" data-dall>Tüm takvim →</button></div>`;
    el.onclick = e => {
      const d = e.target.closest('[data-dn]'); if (d) { const y = L[+d.dataset.dn]; const k = y.t === 'anma' ? 'anma' : y.t === 'gun' ? 'kutlama' : 'tebrik'; ask(`"${y.n}" ${k} gönderisi, ${y.d.getDate()} ${AY[y.d.getMonth()]} ${y.d.getFullYear()}, Mardin Artuklu Üniversitesi`, 'ig'); return; }
      if (e.target.closest('[data-dall]')) P().calendarDialog && P().calendarDialog();
    };
  }

  /* Kurumsal şablonlar boşsa üyelere gizle; yöneticiye ince bir not bırak */
  function tidy() {
    const kt = $('#hKt'); if (kt) {
      const n = kt.querySelector('.mku-n'), empty = !kt.querySelector('.tc, button.tc, [data-k]') && /^\s*0\b/.test(n ? n.textContent : '0');
      const admin = !!(HM().CL || {}).admin;
      kt.classList.toggle('hv2-hide', empty && !admin); kt.classList.toggle('hv2-empty', empty && admin);
    }
    const lite = $('#btnLite'); if (lite && !lite.dataset.v2) { lite.dataset.v2 = '1'; lite.setAttribute('aria-label', 'Hafif mod'); }
    if (lite) { const on = document.body.classList.contains('lite'); setT(lite, '⚡ Hafif mod: ' + (on ? 'açık' : 'kapalı')); lite.classList.toggle('on', on); const tt = (on ? 'Hafif mod açık' : 'Hafif mod kapalı') + ' — animasyon ve gölgeleri kapatıp uygulamayı hızlandırır'; if (lite.title !== tt) lite.title = tt; }
    const pg = $('#hPg'); if (pg && pg.querySelector('p.mu') && !pg.querySelector('.hv2-pe')) {
      pg.querySelector('p.mu').outerHTML = '<div class="hv2-pe"><span>Henüz tasarımınız yok. Yukarıya etkinliğinizi yazın ya da bir şablon seçin; çalışmalarınız otomatik kaydedilir.</span><button type="button" class="hv2-pb">İlk tasarımımı oluştur</button></div>';
      pg.querySelector('.hv2-pb').onclick = () => { $('#hv2Start').scrollIntoView({ behavior: 'smooth' }); setTimeout(() => $('#hv2Q').focus(), 300); };
    }
    const sb = $('#hSb'), lt = $('#btnLite'), stg = $('#hSt'); if (sb && lt && stg && lt.parentElement !== sb) { sb.insertBefore(lt, stg); }
    const tg = $('#hTg'); if (tg) {
      const n = tg.querySelectorAll(':scope > .tc').length; let mb = $('#hv2TplMore');
      if (!mb) { mb = document.createElement('button'); mb.type = 'button'; mb.id = 'hv2TplMore'; mb.className = 'hv2-more'; tg.after(mb); mb.onclick = () => { const o = tg.classList.toggle('hv2-open'); mb.dataset.o = o ? '1' : ''; tidy(); if (!o) $('#hTpl').scrollIntoView({ behavior: 'smooth' }); }; }
      if (mb.hidden !== (n <= 12)) mb.hidden = n <= 12; setT(mb, tg.classList.contains('hv2-open') ? 'Daha az göster' : `${n - 12} şablon daha göster`);
    }
    if (sb && !sb.dataset.v2g && sb.querySelector('[data-g=bin]')) {
      sb.dataset.v2g = '1';
      const G = [['', ['home', 'ai']], ['TASARIM', ['tpl', 'prj', 'fav', 'cal']], ['KURUM', ['brand', 'stock', 'team']], ['ARAÇLAR', ['pdf', 'vid']], ['', ['bin', 'adm']]];
      const anchor = sb.querySelector('h6.ct') || sb.querySelector('#hSt');
      G.forEach(([t, ks]) => { if (t) { const h = document.createElement('h6'); h.className = 'hv2-sg'; h.textContent = t; sb.insertBefore(h, anchor); } ks.forEach(k => { const el = sb.querySelector(`[data-g="${k}"]`); if (el) sb.insertBefore(el, anchor); }); });
    } else if (sb && sb.dataset.v2g && sb.querySelector('[data-g=adm]') && sb.querySelector('[data-g=adm]').nextElementSibling !== (sb.querySelector('h6.ct') || sb.querySelector('#btnLite') || sb.querySelector('#hSt'))) {
      const anchor = sb.querySelector('h6.ct') || sb.querySelector('#hSt'); sb.insertBefore(sb.querySelector('[data-g=bin]'), anchor); sb.insertBefore(sb.querySelector('[data-g=adm]'), anchor);
    }
    const mn = $('#home main.mn'); if (mn && !$('#hv2Foot')) { const f = document.createElement('footer'); f.id = 'hv2Foot'; f.innerHTML = `<span>© ${new Date().getFullYear()} Mardin Artuklu Üniversitesi · Kurumsal İletişim Koordinatörlüğü</span><span><kbd>Ctrl</kbd> <kbd>K</kbd> tüm araçlar · <button type="button" data-help>Yardım</button></span>`; mn.appendChild(f); f.querySelector('[data-help]').onclick = () => { const h = $('#hHelp'); if (h) h.click(); }; }
    const hq = $('#hQ'); if (hq && !hq.dataset.v2) { hq.dataset.v2 = '1'; hq.placeholder = 'Şablon veya proje ara…'; }
  }

  /* Mobil alt gezinme */
  function bottomNav() {
    if ($('#hv2Nav')) return;
    const n = document.createElement('nav'); n.id = 'hv2Nav'; n.setAttribute('aria-label', 'Alt gezinme');
    const it = [['home', 'Ana sayfa', '⌂'], ['tpl', 'Şablonlar', '▦'], ['new', 'Yeni', '+'], ['prj', 'Projeler', '▤'], ['cal', 'Takvim', '◷']];
    n.innerHTML = it.map(([k, t, i]) => `<button type="button" data-bn="${k}" class="${k === 'new' ? 'nw' : ''}"><span aria-hidden="true">${i}</span>${t}</button>`).join('');
    document.getElementById('home').appendChild(n);
    n.onclick = e => {
      const b = e.target.closest('[data-bn]'); if (!b) return; const k = b.dataset.bn;
      if (k === 'new') { const s = $('#hv2Start'); if (s) { s.scrollIntoView({ behavior: 'smooth', block: 'start' }); setTimeout(() => $('#hv2Q') && $('#hv2Q').focus(), 350); } return; }
      if (k === 'cal') { P().calendarDialog && P().calendarDialog(); return; }
      const g = $(`#hSb [data-g="${k}"]`); if (g) g.click();
      if (k === 'home') { const mn = $('#home main.mn'); if (mn) mn.scrollTo({ top: 0, behavior: 'smooth' }); }
    };
  }

  /* Sol menüdeki "Hızlı Başlat" artık yeni başlangıç kutusuna odaklanır */
  document.addEventListener('click', e => {
    const g = e.target.closest && e.target.closest('#hSb [data-g="ai"]'); if (!g || !$('#hv2Q')) return;
    e.preventDefault(); e.stopPropagation(); const s = $('#hv2Start'); s.scrollIntoView({ behavior: 'smooth', block: 'start' }); setTimeout(() => $('#hv2Q').focus(), 300);
  }, true);

  /* ---------- Editör: boş tuval rehberi ---------- */
  const EG = [['tpl', '▦', 'Şablon seç', 'Hazır kurumsal tasarımlardan başlayın'], ['ai', '✦', 'Yapay zekâyla başla', 'Etkinliği yazın, 6 öneri gelsin'], ['text', 'T', 'Başlık ekle', 'Boş sayfaya metin yazın'], ['img', '⬆', 'Görsel yükle', 'Fotoğraf ya da logo ekleyin']];
  function editorGuide() {
    const st = typeof state !== 'undefined' ? state : null; let g = $('#hv2Guide');
    const show = st && !document.body.classList.contains('home-open') && (st.elements || []).length === 0 && !document.querySelector('.mdt-ai,.mpl-md,#mdAdm');
    if (!show) { if (g) g.remove(); return; }
    if (g) return;
    const host = document.getElementById('canvasArea') || document.querySelector('.canvas-area, #canvasWrap, main');
    if (!host) return;
    g = document.createElement('div'); g.id = 'hv2Guide'; g.setAttribute('role', 'dialog'); g.setAttribute('aria-label', 'Boş tuval rehberi');
    g.innerHTML = `<b>Boş bir sayfa. Nasıl başlamak istersiniz?</b><div>${EG.map(([k, i, t, s]) => `<button type="button" data-eg="${k}"><span aria-hidden="true">${i}</span><em>${t}</em><small>${s}</small></button>`).join('')}</div><button type="button" class="x" data-eg="x" aria-label="Rehberi kapat" title="Kapat">✕</button>`;
    document.body.appendChild(g);
    const pc = document.getElementById('posterCanvas'); if (pc) { const r = pc.getBoundingClientRect(); if (r.width > 200) { g.style.left = (r.left + r.width / 2) + 'px'; g.style.top = (r.top + Math.min(r.height, innerHeight - r.top) / 2) + 'px'; g.style.width = Math.min(560, Math.max(320, r.width - 32)) + 'px'; } }
    g.onclick = e => {
      const b = e.target.closest('[data-eg]'); if (!b) return; const k = b.dataset.eg; g.remove(); g.dataset.closed = '1'; guideOff = true;
      const dock = t => { const d = document.querySelector('#dockNav [data-tab="' + t + '"]'); if (d) d.click(); };
      if (k === 'tpl') dock('templates');
      else if (k === 'ai') { const t = prompt('Ne tasarlayalım? (tür, başlık, tarih, yer…)'); if (t && window.madiAiDesign) window.madiAiDesign.open(t); }
      else if (k === 'text') { try { addTextElement('Başlığınızı yazın', Math.round(((state.canvas || {}).width || 1080) / 14), '700', 'Montserrat', '#111827'); recordState(); } catch (z) { dock('text'); } }
      else if (k === 'img') { dock('uploads'); const i = document.getElementById('imageUploadInput'); if (i) i.click(); }
    };
  }
  let guideOff = false;
  const renameMau = () => { const b = document.getElementById('mkuBtn'); if (b && b.textContent.trim() === 'MAÜ') { const sp = b.querySelector('span') || b; sp.textContent = 'MAÜ Kurum ▾'; b.title = 'Kurum menüsü: logo, kurumsal renk ve yazı tipleri, araçlar, yapay zekâ'; } };
  setInterval(() => { renameMau(); if (!guideOff) editorGuide(); else { const g = $('#hv2Guide'); if (g && (typeof state === 'undefined' || state.elements.length)) g.remove(); } }, 800);
  // yeni bir tasarım açıldığında rehber yeniden gösterilebilir
  document.addEventListener('click', e => { if (e.target.closest && e.target.closest('[data-fm],#hNew,.tc,[data-p]')) guideOff = false; }, true);

  /* ---------- stil ---------- */
  const css = document.createElement('style'); css.id = 'madiHomeV2Css'; css.textContent = `
#home aside.rc{display:none!important}
#home .hb{grid-template-columns:232px minmax(0,1fr)!important}
#home main.mn{display:flex!important;flex-direction:column;gap:0;max-width:none}
#home main.mn>*{flex-shrink:0}#home main.mn>#hPrj,#home main.mn>#hKt,#home main.mn>#hTpl,#home main.mn>section:not(.hv2-start):not(.hv2-day){margin-top:30px!important}#home main.mn>section{order:10}
#home #hv2Start{order:1}#home #hv2Day{order:2}#home #hPrj{order:3}#home #hKt{order:4}#home #hTpl{order:5}#home #hKt.hv2-empty{order:6}
#home section.hero,#home #hQa{display:none!important}
#home #hKt.hv2-hide{display:none!important}
#home #hKt.hv2-empty .sh h2{font-size:15px}#home #hKt.hv2-empty .mu{font-size:12px;opacity:.7;margin-top:2px}
#home #hPg>p.mu{max-width:none!important;grid-column:1/-1}
#home #hSb h6.ct,#home #hSb button.ct{display:none!important}
#home #hCh{flex-wrap:nowrap!important;overflow-x:auto;scrollbar-width:none;padding-bottom:2px}#home #hCh::-webkit-scrollbar{display:none}#home #hCh>button{flex:0 0 auto}
#hSb #btnLite{display:block;width:calc(100% - 0px);margin:auto 0 8px;text-align:left;padding:8px 12px!important;border-radius:10px!important;font:500 12px Inter,system-ui,sans-serif!important;color:#9aa2d4!important}#hSb #btnLite.on{color:#86efac!important;border-color:#22c55e88!important}
.hv2-start{position:relative;margin:18px 0 8px;padding:34px 36px 26px;border-radius:22px;background:radial-gradient(120% 140% at 100% 0%,#7b155255 0%,transparent 55%),linear-gradient(180deg,#121a45,#0d1334);border:1px solid rgba(125,135,255,.18);overflow:hidden}
.hv2-start::after{content:"";position:absolute;inset:0;background:var(--hi) right center/auto 100% no-repeat;opacity:.16;pointer-events:none;height:190px;bottom:auto;-webkit-mask:linear-gradient(90deg,transparent 40%,#000 90%),linear-gradient(180deg,#000 40%,transparent);-webkit-mask-composite:source-in;mask:linear-gradient(90deg,transparent 40%,#000 90%) intersect,linear-gradient(180deg,#000 40%,transparent)}
.hv2-start>*{position:relative;z-index:1}
.hv2-hd small{display:block;font:600 11px/1 Inter,system-ui,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:#a5adff;margin-bottom:12px}
.hv2-hd h1{margin:0 0 20px;font:700 30px/1.2 Inter,system-ui,sans-serif;letter-spacing:-.02em;color:#fff}
.hv2-hd h1 span{color:#e5a5cb}
.hv2-ask{display:flex;align-items:flex-end;gap:10px;background:#070b24;border:1.5px solid rgba(165,173,255,.35);border-radius:16px;padding:10px 10px 10px 16px;box-shadow:0 10px 40px #0007;transition:border-color .15s,box-shadow .15s}
.hv2-ask:focus-within{border-color:#d878b2;box-shadow:0 0 0 4px #8f186033,0 10px 40px #0007}
.hv2-sp{color:#e5a5cb;font-size:18px;line-height:40px}
.hv2-ask textarea{flex:1;min-width:0;min-height:48px;resize:none;border:0;outline:0;background:transparent;color:#fff;font:400 15px/1.5 Inter,system-ui,sans-serif;padding:6px 0;max-height:140px;-webkit-user-select:text;user-select:text}
.hv2-ask textarea::placeholder{color:#7e86b8}
.hv2-ask select{height:44px;border-radius:10px;border:1px solid rgba(125,135,255,.25);background:#11173d;color:#dfe3ff;padding:0 10px;font:500 13px Inter,system-ui,sans-serif;max-width:190px}
.hv2-go{height:44px;min-width:118px;padding:0 18px;border:0;border-radius:10px;background:linear-gradient(135deg,#8f1860,#74134e);color:#fff;font:600 14px Inter,system-ui,sans-serif;cursor:pointer;white-space:nowrap}
.hv2-go:hover{filter:brightness(1.1)}.hv2-go:focus-visible,.hv2-fm button:focus-visible,.hv2-day button:focus-visible{outline:2px solid #e5a5cb;outline-offset:2px}
.hv2-tip{margin:10px 4px 0;color:#7f88b8;font:400 12px/1.5 Inter,system-ui,sans-serif}.hv2-ai{color:#e5a5cb;font-weight:600}
.hv2-fl{display:flex;justify-content:space-between;align-items:baseline;margin:26px 0 12px}
.hv2-fl h2{margin:0;font:600 15px Inter,system-ui,sans-serif;color:#e8ebff}
.hv2-lk{border:0;background:none;color:#a5adff;font:500 13px Inter,system-ui,sans-serif;cursor:pointer;padding:4px 0}.hv2-lk:hover{color:#fff}
.hv2-fm{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:10px}.hv2-fm .more{display:none}.hv2-all .hv2-fm .more{display:flex}
.hv2-tools{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:16px 0 0}.hv2-tools>span{color:#7f88b8;font:500 12px Inter,system-ui,sans-serif;margin-right:2px}
.hv2-tools button{display:inline-flex;align-items:center;gap:7px;height:34px;padding:0 13px;border-radius:999px;border:1px solid rgba(216,120,178,.35);background:#8f186014;color:#eec6de;font:500 13px Inter,system-ui,sans-serif;cursor:pointer}.hv2-tools button:hover{background:#8f18602e;border-color:#d878b2}
.hv2-pe{display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;grid-column:1/-1;padding:16px 18px;border-radius:14px;border:1px dashed rgba(125,135,255,.3);background:#ffffff05;color:#aab1d6;font:400 13px Inter,system-ui,sans-serif}
.hv2-pb{height:36px;padding:0 14px;border-radius:10px;border:1px solid #d878b288;background:#8f186022;color:#f4d9e9;font:600 13px Inter,system-ui,sans-serif;cursor:pointer}
.hv2-fm button{display:flex;flex-direction:column;align-items:center;gap:5px;padding:16px 8px 12px;border-radius:14px;border:1px solid rgba(125,135,255,.16);background:#ffffff08;color:#e8ebff;cursor:pointer;transition:transform .15s,background .15s,border-color .15s;min-height:118px;justify-content:flex-end}
.hv2-fm button:hover{transform:translateY(-2px);background:#8f18601f;border-color:#d878b288}
.hv2-fm i{display:block;height:40px;max-width:70px;border-radius:4px;border:1.6px solid #a5adff;background:linear-gradient(180deg,#a5adff33,#a5adff0d);margin-bottom:6px}
.hv2-fm i.ic{border:0;background:none;height:40px;color:#a5adff;display:grid;place-items:center}
.hv2-fm b{font:600 13.5px/1.25 Inter,system-ui,sans-serif;text-align:center}.hv2-fm small{font:400 11px Inter,system-ui,sans-serif;color:#8d94c4}
.hv2-fm .hv2-mt{border-style:dashed}
.hv2-day{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;margin:12px 0 8px;padding:12px 14px;border-radius:16px;background:linear-gradient(90deg,#fbbf240d,#ffffff04);border:1px solid rgba(251,191,36,.22)}
.hv2-dm{display:flex;align-items:center;gap:14px}
.hv2-dd{display:grid;place-items:center;width:50px;height:50px;border-radius:12px;background:#c9a22722;color:#f3d67a;font:600 11px/1.1 Inter,system-ui,sans-serif;text-transform:uppercase}.hv2-dd b{font-size:19px;color:#fff}
.hv2-dm small{display:block;color:#d9c27a;font:500 12px Inter,system-ui,sans-serif}.hv2-dm>div b{color:#fff;font:600 15px Inter,system-ui,sans-serif}
.hv2-dp{height:32px;padding:0 13px;border-radius:9px;border:0;background:#f59e0b;color:#0f172a;font:600 12.5px Inter,system-ui,sans-serif;cursor:pointer;margin-left:6px}.hv2-dp:hover{background:#fbbf24}
.hv2-dx{display:flex;align-items:center;gap:6px;flex-wrap:wrap;color:#8d94c4;font:400 12px Inter,system-ui,sans-serif}
.hv2-dx>button:not(.hv2-lk){border:1px solid rgba(125,135,255,.18);background:#ffffff08;color:#c9cdf5;border-radius:999px;padding:5px 10px;font:500 12px Inter,system-ui,sans-serif;cursor:pointer}.hv2-dx>button:not(.hv2-lk):hover{border-color:#a5adff}
#hv2Nav{display:none}
.hv2-ex{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:10px 2px 0}.hv2-ex>span{color:#7f88b8;font:500 12px Inter,system-ui,sans-serif;margin-right:2px}
.hv2-ex button{border:1px solid rgba(125,135,255,.2);background:transparent;color:#b9bfe6;border-radius:999px;padding:4px 11px;font:500 12px Inter,system-ui,sans-serif;cursor:pointer}.hv2-ex button:hover{color:#fff;border-color:#d878b2;background:#8f18601a}
.hv2-fm i:not(.ic){background:linear-gradient(#e5a5cb,#e5a5cb) 50% 20%/56% 8% no-repeat,linear-gradient(#a5adff70,#a5adff70) 50% 34%/40% 5% no-repeat,linear-gradient(135deg,#8f186055,#74134e33) 50% 72%/72% 36% no-repeat,#151b46!important}
.hv2-fm button:hover i:not(.ic){border-color:#e5a5cb}
#home #hTg:not(.hv2-open)>.tc:nth-child(n+13){display:none!important}
.hv2-more{display:block;margin:18px auto 0;height:40px;padding:0 20px;border-radius:999px;border:1px solid rgba(125,135,255,.3);background:#ffffff08;color:#dfe3ff;font:600 13px Inter,system-ui,sans-serif;cursor:pointer}.hv2-more:hover{border-color:#d878b2;background:#8f18601a}
#home #hTg .tc .im{background-color:#0b1030!important}
#home #hCg .pc{box-shadow:inset 0 -70px 50px -12px #070b22f0;transition:transform .15s}#home #hCg .pc:hover{transform:translateY(-2px)}
#home #hSb .hv2-sg{margin:16px 12px 6px;color:#6f78a8;font:600 10.5px Inter,system-ui,sans-serif;letter-spacing:.12em}
#home #hSb [data-g=bin]{margin-top:12px}
#hv2Foot{order:99;position:static!important;inset:auto!important;transform:none!important;background:none!important;z-index:auto!important;height:auto!important;display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;margin:40px 0 10px;padding-top:16px;border-top:1px solid rgba(125,135,255,.12);color:#6f78a8;font:400 12px Inter,system-ui,sans-serif}
#hv2Foot kbd{border:1px solid rgba(125,135,255,.3);border-radius:4px;padding:0 5px;font:500 11px Inter,system-ui,sans-serif;color:#aab1d6}
#hv2Foot button{border:0;background:none;color:#a5adff;cursor:pointer;font:inherit;padding:0}
#hv2Guide{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:60;width:min(540px,88vw);padding:18px 20px 16px;border-radius:16px;background:#ffffffeb;backdrop-filter:blur(6px);border:1px solid #e2e5f3;box-shadow:0 12px 36px #0f172a26;color:#1e293b;color:#e8ebff;font:14px Inter,system-ui,sans-serif;text-align:center}
#hv2Guide>b{display:block;font-size:15px;margin:0 22px 14px;color:#0f172a!important}
#hv2Guide>div{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}
#hv2Guide [data-eg]:not(.x){display:flex;flex-direction:column;align-items:center;gap:4px;padding:12px 6px;border-radius:12px;border:1px solid #e2e5f3;background:#f7f8fc;color:#1e293b;cursor:pointer}
#hv2Guide [data-eg]:not(.x):hover{background:#f6dfed;border-color:#d878b2}
#hv2Guide span{font-size:19px;color:#8f1860}#hv2Guide em{font-style:normal;font-weight:600;font-size:13px}#hv2Guide small{font-size:11px;color:#64748b;line-height:1.3}
#hv2Guide .x{position:absolute;top:10px;right:10px;width:28px;height:28px;border-radius:50%;border:0;background:#eef0f7;color:#475569;cursor:pointer;font:600 14px/28px Inter,system-ui,sans-serif;padding:0}#hv2Guide .x:hover{background:#e2e5f3}
#tplFmts,#tplCats,.mdt-chips{flex-wrap:wrap!important}
#mdiLaunchDock{bottom:92px!important}
@media (max-width:1180px){.hv2-fm{grid-template-columns:repeat(3,minmax(0,1fr))}.hv2-ask textarea{min-height:68px}}
@media (max-width:820px){
  #home .hb{grid-template-columns:1fr!important}
  .hv2-start{margin:10px 0 6px;padding:16px 16px 16px;border-radius:18px}.hv2-start::after{display:none}
  .hv2-tools{overflow-x:auto;flex-wrap:nowrap;margin:12px -16px 0;padding:0 16px;scrollbar-width:none}.hv2-tools::-webkit-scrollbar{display:none}.hv2-tools>span{display:none}.hv2-tools button{flex:0 0 auto}
  .hv2-ex{flex-wrap:nowrap;overflow-x:auto;margin:10px -16px 0;padding:0 16px;scrollbar-width:none}.hv2-ex::-webkit-scrollbar{display:none}.hv2-ex>*{flex:0 0 auto}
  .hv2-fm .more,.hv2-fm .hv2-mt{display:none!important}.hv2-all .hv2-fm .more{display:flex!important}.hv2-fm .more{display:flex!important}
  .hv2-hd h1{font-size:22px;margin-bottom:14px}.hv2-hd h1 span{display:block}
  .hv2-ask{flex-wrap:wrap;padding:10px}.hv2-sp{display:none}.hv2-ask textarea{flex-basis:100%;padding:4px 2px;min-height:64px}.hv2-ask select{flex:1 1 55%;max-width:none;min-width:0}.hv2-go{flex:1 1 40%;min-width:0}
  .hv2-fm{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;gap:8px;margin:0 -16px;padding:0 16px 4px;scrollbar-width:none}.hv2-fm::-webkit-scrollbar{display:none}
  .hv2-fm button{flex:0 0 118px;min-height:118px;scroll-snap-align:start}
  .hv2-day{flex-direction:column;align-items:stretch}.hv2-dm{flex-wrap:wrap}.hv2-dp{margin:6px 0 0;width:100%;height:40px}.hv2-dx{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none}.hv2-dx::-webkit-scrollbar{display:none}.hv2-dx>*{flex:0 0 auto}
  #home #hSb{display:none!important}
  #home main.mn{padding-bottom:84px!important}
  #hv2Nav{display:flex;position:fixed;left:0;right:0;bottom:0;z-index:50;height:64px;padding:0 6px env(safe-area-inset-bottom);background:#0b1030f5;backdrop-filter:blur(10px);border-top:1px solid rgba(125,135,255,.18)}
  #hv2Nav button{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;border:0;background:none;color:#aab1d6;font:500 11px Inter,system-ui,sans-serif;cursor:pointer}
  #hv2Nav button span{font-size:19px;line-height:1}
  #hv2Nav .nw span{width:40px;height:40px;margin-top:-18px;border-radius:50%;background:linear-gradient(135deg,#8f1860,#74134e);color:#fff;display:grid;place-items:center;font-size:24px;box-shadow:0 6px 18px #8f186066}
  body:not(.home-open) #hv2Nav{display:none}
  #home .ht{flex-wrap:wrap;height:auto!important;row-gap:10px;padding-bottom:10px}#home .ht .hs{order:5;flex:1 1 100%!important;width:100%!important;max-width:none!important;min-width:0}#home #hHelp{display:none}
  #home .hb{height:auto}
  #hv2Guide>div{grid-template-columns:repeat(2,1fr)}
}
`;
  document.head.appendChild(css);

  function tick() { if (build()) { tidy(); renderDayOnce(); } bottomNav(); }
  let dayDone = false; const renderDayOnce = () => { if (!dayDone && P().upcoming) { renderDay(); dayDone = true; } };
  new MutationObserver(() => tick()).observe(document.body, { childList: true, subtree: false });
  const iv = setInterval(() => { tick(); tidy(); }, 1200); setTimeout(() => clearInterval(iv), 20000);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', tick); else tick();
  window.madiHomeV2 = { FM, blank, ask, renderDay };
})();
