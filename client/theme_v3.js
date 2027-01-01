/* ===================== 17) Tasarım dili 3.0 (shadcn/ui esinli) + editör kolaylıkları =====================
   Referans: GitHub'da en çok yıldız alan arayüz tasarım sistemi shadcn/ui (MIT). Kod kopyalanmadı; tasarım dili uyarlandı:
   nötr çinko tonları, 1 px ince çizgiler, gradyansız düz düğmeler, tutarlı 10–12 px köşe, rengi yalnız vurguda kullanma.
   MAÜ moru (#8f1860) birincil vurgu rengi olarak korunur. Yalnızca koyu tema yeniden renklendirilir; açık tema olduğu gibi kalır.
   Canva'dan uyarlanan editör kolaylıkları:
   1) Bağlamsal araç çubuğu yalnızca seçim varken, tuvalin üstünde yüzer (boşken yer kaplamaz).
   2) Seçilen öğenin altında hızlı işlem şeridi: çoğalt, kilitle, sil + metinde "Yapay zekâ", fotoğrafta "Arka plan".
   3) Üst çubukta "Yeniden boyutlandır ▾": yeni ölçü, çok dilli afiş, toplu üretim, tüm biçimlerde dışa aktarma.
   4) Şablon panelinin üstündeki büyük kutu tek satıra iner.
   5) Sayfanın altında geniş "+ Sayfa ekle" düğmesi.
   Kapatmak için: localStorage.setItem('madiThemeV3','0') */
(function () {
  'use strict';
  if (window.madiThemeV3) return;
  let off = false; try { off = localStorage.getItem('madiThemeV3') === '0'; } catch (e) { }
  if (off) return;
  const $ = s => document.querySelector(s), $id = id => document.getElementById(id);
  const P = () => window.madiPlus || {};
  const say = m => { try { toast(m); } catch (e) { } };
  const S = () => (typeof state !== 'undefined' ? state : null);
  const sel = () => { const st = S(); return st && st.selectedId ? (st.elements || []).find(e => e.id === st.selectedId) : null; };
  const inEditor = () => !document.body.classList.contains('home-open');
  const dock = id => { const b = document.querySelector('#dockNav [data-tab="' + id + '"]'); if (!b) return false; try { b.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); } catch (e) { b.click(); } return true; };

  /* ---------- 2) hızlı işlem şeridi ---------- */
  const qa = document.createElement('div'); qa.id = 'v3Qa'; qa.setAttribute('role', 'toolbar'); qa.setAttribute('aria-label', 'Hızlı işlemler'); qa.hidden = true;
  const sv = d => `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const IC = { dup: sv('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>'), lock: sv('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'), unlock: sv('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.5-2"/>'), del: sv('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'), ai: sv('<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>'), cut: sv('<circle cx="6" cy="7" r="3"/><circle cx="6" cy="17" r="3"/><path d="M8.6 8.6L20 20M8.6 15.4L20 4"/>') };
  document.body.appendChild(qa);
  function drawQa() {
    const e = sel(), box = $id('selectionBox');
    const editing = document.activeElement && document.activeElement.isContentEditable;
    const r = box && getComputedStyle(box).display !== 'none' ? box.getBoundingClientRect() : null;
    if (!e || !r || r.width < 4 || editing || !inEditor() || document.querySelector('.mpl-md,.mdt-ai,#mdAdm') || window.__v3Drag) { if (!qa.hidden) qa.hidden = true; return; }
    const kind = e.type === 'text' ? 'text' : (e.type === 'photo' || e.type === 'image') && e.src ? 'img' : '';
    const sig = e.id + '|' + kind + '|' + !!e.locked;
    if (qa.dataset.sig !== sig) {
      qa.dataset.sig = sig;
      qa.innerHTML = (kind === 'text' ? `<button type="button" data-q="ai" class="acc">${IC.ai}Yapay zekâ</button><i></i>` : kind === 'img' ? `<button type="button" data-q="bg" class="acc">${IC.cut}Arka plan</button><i></i>` : '')
        + `<button type="button" data-q="dup" title="Çoğalt (Ctrl+D)" aria-label="Çoğalt">${IC.dup}</button><button type="button" data-q="lock" title="${e.locked ? 'Kilidi aç' : 'Kilitle'}" aria-label="${e.locked ? 'Kilidi aç' : 'Kilitle'}" class="${e.locked ? 'on' : ''}">${e.locked ? IC.lock : IC.unlock}</button><button type="button" data-q="del" title="Sil (Delete)" aria-label="Sil" class="dg">${IC.del}</button>`;
    }
    if (qa.hidden) qa.hidden = false;
    const w = qa.offsetWidth || 200, h = qa.offsetHeight || 36;
    let top = r.bottom + 12; if (top + h > innerHeight - 70) top = Math.max(70, r.top - h - 12);
    const left = Math.min(innerWidth - w - 8, Math.max(8, r.left + r.width / 2 - w / 2));
    qa.style.transform = `translate(${Math.round(left)}px,${Math.round(top)}px)`;
  }
  qa.addEventListener('mousedown', e => e.preventDefault());
  qa.addEventListener('click', e => {
    const b = e.target.closest('[data-q]'); if (!b) return; const k = b.dataset.q, el = sel(); if (!el) return;
    if (k === 'dup') { const d = $id('btnDuplicate'); d ? d.click() : say('Çoğaltılamadı'); }
    else if (k === 'del') { const d = $id('btnDeleteItem'); d ? d.click() : say('Silinemedi'); }
    else if (k === 'lock') { el.locked = !el.locked; try { renderAllElements(); renderLayersList(); updateContextToolbar(); recordState(); } catch (z) { } say(el.locked ? 'Kilitlendi 🔒' : 'Kilit açıldı'); qa.dataset.sig = ''; }
    else if (k === 'ai') P().textDialog ? P().textDialog() : say('Yapay zekâ yüklenmedi');
    else if (k === 'bg') P().smartRemoveBg ? P().smartRemoveBg() : say('Araç yüklenmedi');
    setTimeout(drawQa, 60);
  });
  document.addEventListener('pointerdown', e => { if (e.target.closest && e.target.closest('#canvasObjects,#selectionBox')) window.__v3Drag = true; }, true);
  document.addEventListener('pointerup', () => { window.__v3Drag = false; setTimeout(drawQa, 30); }, true);

  /* ---------- 1) yüzen bağlamsal çubuk ---------- */
  function ctxBar() {
    const c = $id('contextToolbar'), vp = $id('canvasViewport'); if (!c || !vp) return;
    document.body.classList.add('v3-float');
    const none = !!(sel() == null && !(S() && S().multiSel && S().multiSel.length));
    const ns = $id('noSelectionText'); const empty = ns ? !ns.classList.contains('hidden') && getComputedStyle(ns).display !== 'none' : none;
    document.body.classList.toggle('v3-nosel', empty && !document.querySelector('.mdu-tour'));
    const r = vp.getBoundingClientRect();
    c.style.setProperty('--v3l', Math.round(r.left + 12) + 'px'); c.style.setProperty('--v3w', Math.max(320, Math.round(r.width - 24)) + 'px'); c.style.setProperty('--v3t', Math.round(r.top + 10) + 'px');
  }

  /* ---------- 3) Yeniden boyutlandır menüsü ---------- */
  function resizeMenu() {
    if ($id('v3Rs')) return; const ref = $id('mkuBtn') || $id('btnToggleTheme'); if (!ref) return;
    const b = document.createElement('button'); b.id = 'v3Rs'; b.type = 'button'; b.className = 'v3-hb'; b.innerHTML = `${sv('<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>')}<span>Yeniden boyutlandır</span><em aria-hidden="true">▾</em>`;
    b.setAttribute('aria-haspopup', 'menu'); b.title = 'Yeniden boyutlandır, çevir, toplu üret'; ref.parentNode.insertBefore(b, ref);
    b.onclick = e => {
      e.stopPropagation(); let m = $id('v3RsM'); if (m) { m.remove(); return; }
      m = document.createElement('div'); m.id = 'v3RsM'; m.setAttribute('role', 'menu');
      const it = [['size', 'Yeni ölçüye uyarla', 'Instagram, hikâye, A4, sunum… öğeler oranla yeniden yerleşir'], ['tr', 'Çok dilli afiş', 'Tasarımı İngilizce, Arapça, Kürtçe… yeni sayfaya çevir'], ['bulk', 'Toplu üretim', 'Excel/CSV listesinden kişiye özel çıktılar'], ['all', 'Tüm biçimlerde indir', 'Seçtiğiniz ölçülerin hepsini tek ZIP olarak']];
      m.innerHTML = it.map(([k, t, s]) => `<button type="button" role="menuitem" data-r="${k}"><b>${t}</b><small>${s}</small></button>`).join('');
      document.body.appendChild(m); const r = b.getBoundingClientRect(); m.style.left = Math.min(innerWidth - 330, r.left) + 'px'; m.style.top = (r.bottom + 6) + 'px';
      const close = ev => { if (!m.contains(ev.target)) { m.remove(); document.removeEventListener('mousedown', close, true); } }; setTimeout(() => document.addEventListener('mousedown', close, true), 0);
      m.onclick = ev => {
        const x = ev.target.closest('[data-r]'); if (!x) return; m.remove(); document.removeEventListener('mousedown', close, true);
        const k = x.dataset.r;
        if (k === 'size' || k === 'all') { if (!dock('size')) say('Boyut paneli bulunamadı'); else if (k === 'all') setTimeout(() => { const t = $id('btnBatch'); if (t) t.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 300); }
        else if (k === 'tr') { try { translatePosterToNewPage('en'); } catch (z) { say('Çeviri açılamadı'); } }
        else if (k === 'bulk') P().bulkDialog ? P().bulkDialog() : say('Yükleniyor…');
      };
    };
  }

  /* ---------- 5) + Sayfa ekle ---------- */
  const ap = document.createElement('button'); ap.id = 'v3AddPage'; ap.type = 'button'; ap.hidden = true; ap.innerHTML = '<span aria-hidden="true">＋</span> Sayfa ekle';
  document.body.appendChild(ap);
  ap.onclick = () => { try { addPage(false); } catch (e) { say('Sayfa eklenemedi'); } };
  function drawAp() {
    const pc = $id('posterCanvas'), vp = $id('canvasViewport');
    if (!pc || !vp || !inEditor() || typeof addPage !== 'function' || innerWidth < 768) { if (!ap.hidden) ap.hidden = true; return; }
    const r = pc.getBoundingClientRect(), v = vp.getBoundingClientRect();
    const top = r.bottom + 14;
    // Sayfanın altında yer yoksa gösterilmez: sayfa çubuğundaki ＋ aynı işi yapar (yinelenen düğme olmasın)
    if (r.width < 80 || top + 40 > v.bottom - 54 || top < v.top) { if (!ap.hidden) ap.hidden = true; return; }
    if (ap.hidden) ap.hidden = false; ap.style.left = Math.round(r.left) + 'px'; ap.style.top = Math.round(top) + 'px'; ap.style.width = Math.round(r.width) + 'px';
  }

  /* ---------- 6) sadeleştirme: şablon araçları açılır kutuda ---------- */
  function tplTools() {
    const a = $id('tplActions'); if (!a || a.dataset.v3t) return; a.dataset.v3t = '1';
    const b = document.createElement('button'); b.type = 'button'; b.id = 'v3TplTools'; b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-controls', 'tplActions');
    b.innerHTML = '<span>Şablon araçları</span><em aria-hidden="true">▾</em>';
    b.onclick = () => { const o = a.classList.toggle('v3-open'); b.setAttribute('aria-expanded', String(o)); };
    a.before(b);
    const ex = $id('tplExport'); const g = ex && ex.parentElement; if (g && g !== a && !a.contains(g)) { g.classList.add('v3-tg'); a.appendChild(g); }
  }
  /* ---------- 11) MAÜ Kurum başlık düğmesi yerine "⋯" menüsünde tek satır ---------- */
  function kurumItem() {
    const m = $id('mdiMoreMenu'), kb = $id('mkuBtn'); if (!m || !kb || $id('v3Kurum')) return;
    const it = document.createElement('button'); it.type = 'button'; it.id = 'v3Kurum'; it.setAttribute('role', 'menuitem');
    it.innerHTML = '<span class="ic" aria-hidden="true">🏛️</span><span>Kurum: logo, palet, yazı tipi</span>';
    const hr = m.querySelector('hr'); m.insertBefore(it, hr || null);
    if (!$id('v3Crit')) {
      const c2 = document.createElement('button'); c2.type = 'button'; c2.id = 'v3Crit'; c2.setAttribute('role', 'menuitem');
      c2.innerHTML = '<span class="ic" aria-hidden="true">🧑‍🎨</span><span>Tasarımı yapay zekâyla değerlendir</span>';
      m.insertBefore(c2, it);
      c2.addEventListener('click', e => { e.stopPropagation(); m.classList.add('hidden'); const mb = $id('mdiMoreBtn'); if (mb) mb.setAttribute('aria-expanded', 'false'); const P = window.madiPlus; if (P && P.critiqueDialog) P.critiqueDialog(); else say('Yapay zekâ yüklenmedi'); });
    }
    const sp = $id('btnStartPresent');
    if (sp && !$id('v3Sunum')) {
      const s2 = document.createElement('button'); s2.type = 'button'; s2.id = 'v3Sunum'; s2.setAttribute('role', 'menuitem');
      s2.innerHTML = '<span class="ic" aria-hidden="true">▶️</span><span>Sunum modu</span>';
      m.insertBefore(s2, it);
      s2.addEventListener('click', e => { e.stopPropagation(); m.classList.add('hidden'); const mb = $id('mdiMoreBtn'); if (mb) mb.setAttribute('aria-expanded', 'false'); sp.click(); });
    }
    it.addEventListener('click', e => {
      e.stopPropagation(); const mb = $id('mdiMoreBtn'), r = mb ? mb.getBoundingClientRect() : { bottom: 56, right: innerWidth - 8 };
      m.classList.add('hidden'); if (mb) mb.setAttribute('aria-expanded', 'false');
      kb.click();
      const pop = document.querySelector('.mku-pop.mku-menu'); if (pop) { pop.style.top = Math.round(r.bottom + 6) + 'px'; pop.style.left = Math.round(Math.max(8, Math.min(innerWidth - pop.offsetWidth - 8, r.right - pop.offsetWidth))) + 'px'; }
    });
  }
  try { if (localStorage.getItem('madiFF') !== '0') document.body.classList.add('v3-ff'); } catch (e) { document.body.classList.add('v3-ff'); }
  /* başlık: sağ öğeleri tek grupta topla; ad ile rol aynıysa rolü gizle */
  function headerTidy() {
    const h = document.querySelector('#home .ht'); if (!h) return;
    const help = $id('hHelp'), hu = h.querySelector('.hu');
    if (help && !help.dataset.v3) { help.dataset.v3 = '1'; help.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><path d="M9.4 9.2a2.7 2.7 0 0 1 5.2 1c0 1.8-2.6 2.4-2.6 3.9"/><circle cx="12" cy="17.2" r=".6" fill="currentColor"/></svg>'; if (!help.getAttribute('aria-label')) help.setAttribute('aria-label', 'Yardım ve kısayollar'); }
    if (help && hu && !h.querySelector('.v3-hr')) { const g = document.createElement('div'); g.className = 'v3-hr'; h.appendChild(g); g.appendChild(help); g.appendChild(hu); }
    if (hu) { const b = hu.querySelector('b'), s = hu.querySelector('small'); const same = !!(b && s && b.textContent.trim() === s.textContent.trim()); if (hu.classList.contains('v3-same') !== same) hu.classList.toggle('v3-same', same); }
  }
  function loop() { try { ctxBar(); resizeMenu(); drawQa(); drawAp(); tplTools(); kurumItem(); headerTidy(); } catch (e) { } }
  (function again() { setTimeout(() => { loop(); again(); }, document.hidden ? 2000 : document.body.classList.contains('lite') ? 600 : 160); })();   // hafif modda ve sekme arka plandayken seyrek
  addEventListener('resize', loop); document.addEventListener('scroll', loop, true);

  /* ---------- stil ---------- */
  const css = document.createElement('style'); css.id = 'madiThemeV3Css'; css.textContent = `
/* --- ana sayfa: çinko tonları --- */
#home{--b:#27272a!important;--p:#0f0f12!important;--m:#a1a1aa!important;background:#09090b!important;color:#fafafa!important}
#home .ht{background:#09090bf2!important;backdrop-filter:blur(8px);border-bottom:1px solid #27272a!important}
#home .hs input{background:#18181b!important;border-color:#27272a!important;border-radius:10px!important;color:#fafafa}
#home .hs input:focus{border-color:#8f1860!important;box-shadow:0 0 0 3px #8f186033}
#home .av{background:#8f1860!important}
#home .sb{border-right:1px solid #27272a!important}
#home .sb button{color:#d4d4d8!important;border-radius:8px!important;padding:8px 12px!important}
#home .sb button:hover{background:#18181b!important;color:#fafafa!important}
#home .sb button.on{background:#18181b!important;color:#fafafa!important;box-shadow:inset 2px 0 0 #8f1860}
#home .sb svg{color:#a1a1aa}#home .sb button.on svg{color:#e5a5cb}
#home .nw{background:#8f186026!important;color:#e5a5cb!important}
#home .st{background:#0f0f12!important;border-color:#27272a!important}#home .st b{background:#8f1860!important}
#home .ch button{border-color:#27272a!important;color:#d4d4d8!important;background:transparent}
#home .ch button:hover{background:#18181b!important}
#home .ch button.on{background:#fafafa!important;border-color:#fafafa!important;color:#09090b!important}
#home .tc,#home .pj,#home .pc{border-color:#27272a!important;background:#0f0f12!important;border-radius:12px!important}
#home .tc:hover,#home .pj:hover,#home .pc:hover{border-color:#3f3f46!important;transform:translateY(-2px)}
#home #hTg .tc .im{background-color:#18181b!important}
#home .sh h2{font-size:16px!important;font-weight:600!important;letter-spacing:-.01em}
#home .sh a{color:#a1a1aa!important}#home .sh a:hover{color:#fafafa!important}
#home .mt b,#home .tc .mt{color:#fafafa}#home .tc small,#home .mu{color:#a1a1aa!important}
#home .hmc{background:#0c0c0f!important;border-color:#27272a!important}
#home .bp{background:#8f1860!important;box-shadow:none!important}
#hv2Nav{background:#09090bf5!important;border-top-color:#27272a!important}#hv2Nav .nw span{background:#8f1860!important;box-shadow:none!important}
/* başlangıç alanı */
.hv2-start{background:#0c0c0f!important;border:1px solid #27272a!important;border-radius:16px!important}
.hv2-start::after{opacity:.09!important}
.hv2-hd small{color:#a1a1aa!important;letter-spacing:.12em!important}
.hv2-hd h1{font-weight:650!important;letter-spacing:-.025em!important}.hv2-hd h1 span{color:#a1a1aa!important}
.hv2-ask{background:#09090b!important;border:1px solid #3f3f46!important;border-radius:14px!important;box-shadow:0 1px 2px #0006!important}
.hv2-ask:focus-within{border-color:#8f1860!important;box-shadow:0 0 0 3px #8f18602e!important}
.hv2-sp{color:#d878b2!important}.hv2-ask textarea::placeholder{color:#71717a!important}
.hv2-ask select{background:#18181b!important;border-color:#27272a!important;border-radius:9px!important;color:#e4e4e7!important}
.hv2-go{background:#8f1860!important;border-radius:9px!important}.hv2-go:hover{background:#74134e!important;filter:none!important}
.hv2-tip,.hv2-ex>span,.hv2-tools>span{color:#71717a!important}.hv2-ai{color:#e5a5cb!important}
.hv2-ex button,.hv2-tools button{border-color:#27272a!important;background:transparent!important;color:#d4d4d8!important;border-radius:8px!important}
.hv2-ex button:hover,.hv2-tools button:hover{background:#18181b!important;border-color:#3f3f46!important;color:#fafafa!important}
.hv2-tools button svg{color:#a1a1aa}
.hv2-fl h2{font-weight:600!important;color:#fafafa!important}.hv2-lk{color:#a1a1aa!important}.hv2-lk:hover{color:#fafafa!important}
.hv2-fm button{background:transparent!important;border-color:#27272a!important;border-radius:12px!important}
.hv2-fm button:hover{background:#18181b!important;border-color:#3f3f46!important}
.hv2-fm i:not(.ic){border-color:#52525b!important;background:linear-gradient(#a1a1aa,#a1a1aa) 50% 20%/56% 8% no-repeat,linear-gradient(#52525b,#52525b) 50% 34%/40% 5% no-repeat,linear-gradient(#8f186066,#8f186066) 50% 72%/72% 36% no-repeat,#18181b!important}
.hv2-fm button:hover i:not(.ic){border-color:#d878b2!important}
.hv2-fm i.ic{color:#a1a1aa!important}.hv2-fm small{color:#71717a!important}
.hv2-day{background:#0c0c0f!important;border:1px solid #27272a!important;border-radius:14px!important}
.hv2-dd{background:#18181b!important;color:#fbbf24!important;border:1px solid #27272a}.hv2-dm small{color:#fbbf24!important}
.hv2-dp{background:#fafafa!important;color:#09090b!important;border-radius:8px!important}.hv2-dp:hover{background:#e4e4e7!important}
.hv2-dx{color:#71717a!important}.hv2-dx>button:not(.hv2-lk){border-color:#27272a!important;background:transparent!important;color:#d4d4d8!important;border-radius:8px!important}
.hv2-pe{border-color:#27272a!important;background:transparent!important;color:#a1a1aa!important}
.hv2-pb,.hv2-more{background:#fafafa!important;color:#09090b!important;border:0!important;border-radius:8px!important}.hv2-pb:hover,.hv2-more:hover{background:#e4e4e7!important}
#home #hSb .hv2-sg{color:#71717a!important}
#hSb #btnLite{background:transparent!important;border-color:#27272a!important;color:#a1a1aa!important;border-radius:8px!important}
#hv2Foot{border-top-color:#27272a!important;color:#71717a!important}#hv2Foot kbd{border-color:#3f3f46!important;color:#a1a1aa!important}#hv2Foot button{color:#d4d4d8!important}
/* --- Canva+ pencereleri --- */
.mpl-md{background:#000000b3!important;backdrop-filter:blur(2px)}
.mpl-mc{background:#0c0c0f!important;border:1px solid #27272a!important;border-radius:14px!important;box-shadow:0 24px 64px #000c!important}
.mpl-h,.mpl-f{background:#0c0c0f!important;border-color:#27272a!important}.mpl-h small{color:#a1a1aa!important}
.mpl-md button:not(.p):not([data-i]),.mpl-file{background:transparent!important;border-color:#27272a!important;border-radius:8px!important;color:#e4e4e7!important}
.mpl-md button:not(.p):not([data-i]):hover{background:#18181b!important}
.mpl-md .p{background:#8f1860!important;border-radius:8px!important}
.mpl-md textarea,.mpl-md select,.mpl-md input:not([type=checkbox]):not([type=radio]){background:#09090b!important;border-color:#27272a!important;border-radius:8px!important}
.mpl-day,.mpl-it,.mpl-au{background:#111113!important;border:1px solid #1f1f23}.mpl-cl button.on,.mpl-cl button:hover{background:#18181b!important}
.mpl-hint{color:#71717a!important}
/* --- editör: koyu temada çinko tonları --- */
html.dark{--mdu-bg:#0c0c0f;--mdu-bd:#27272a;--mdu-hov:#18181b;--mdu-mute:#a1a1aa;--mdu-acc:#c13087}
html.dark .dark\\:bg-canva-panel{background-color:#09090b!important}
html.dark .dark\\:bg-canva-surface{background-color:#0f0f12!important}
html.dark .dark\\:bg-canva-darker,html.dark body.dark\\:bg-canva-darker{background-color:#0a0a0c!important}
html.dark .dark\\:border-canva-border{border-color:#27272a!important}
html.dark .dark\\:bg-canva-border{background-color:#27272a!important}
html.dark .dark\\:hover\\:bg-canva-surface:hover,html.dark .dark\\:hover\\:bg-canva-panel:hover{background-color:#18181b!important}
html.dark .bg-gradient-to-r.from-purple-600,html.dark .bg-gradient-to-r.from-purple-500{background:#8f1860!important}
html.dark #pageBar{background:#0c0c0fe6!important;border:1px solid #27272a}
html.dark footer.absolute.bottom-4{background:#0c0c0fe6!important}
/* 1) yüzen bağlamsal çubuk */
body.v3-float #contextToolbar{position:fixed!important;left:var(--v3l);top:var(--v3t);max-width:var(--v3w);width:max-content!important;height:46px!important;padding:0 8px!important;border:1px solid #27272a!important;border-radius:12px!important;box-shadow:0 10px 30px #0008;z-index:45!important;transition:opacity .15s,transform .15s;gap:10px}
html:not(.dark) body.v3-float #contextToolbar{border-color:#e4e4e7!important;box-shadow:0 10px 30px #0f172a1f}
body.v3-float.v3-nosel #contextToolbar{opacity:0;pointer-events:none;transform:translateY(-6px)}
body.v3-float #contextToolbar #universalItemControls{margin-left:14px}
/* 2) hızlı işlem şeridi */
#v3Qa{position:fixed;left:0;top:0;z-index:46;display:flex;align-items:center;gap:2px;padding:4px;border-radius:12px;background:#0c0c0f;border:1px solid #27272a;box-shadow:0 10px 28px #000a;font:500 12.5px Inter,system-ui,sans-serif;color:#e4e4e7;will-change:transform}
#v3Qa[hidden]{display:none}
#v3Qa button{display:inline-flex;align-items:center;gap:6px;height:30px;min-width:30px;justify-content:center;padding:0 8px;border:0;border-radius:8px;background:transparent;color:inherit;cursor:pointer;font:inherit}
#v3Qa button:hover{background:#18181b}#v3Qa .acc{color:#e5a5cb}#v3Qa .on{color:#fbbf24}#v3Qa .dg:hover{color:#f87171}
#v3Qa i{width:1px;height:18px;background:#27272a;margin:0 2px}
html:not(.dark) #v3Qa{background:#fff;border-color:#e4e4e7;color:#18181b;box-shadow:0 10px 28px #0f172a22}html:not(.dark) #v3Qa button:hover{background:#f4f4f5}html:not(.dark) #v3Qa .acc{color:#74134e}
/* 3) Yeniden boyutlandır */
.v3-hb{display:inline-flex;align-items:center;gap:6px;height:34px;padding:0 11px;margin-right:6px;border-radius:9px;border:1px solid #27272a;background:transparent;color:#e4e4e7;font:500 13px Inter,system-ui,sans-serif;cursor:pointer;white-space:nowrap}
.v3-hb:hover{background:#18181b}.v3-hb em{font-style:normal;font-size:10px;opacity:.6}
html:not(.dark) .v3-hb{border-color:#e4e4e7;color:#18181b}html:not(.dark) .v3-hb:hover{background:#f4f4f5}
#v3RsM{position:fixed;z-index:99995;width:320px;padding:6px;border-radius:12px;background:#0c0c0f;border:1px solid #27272a;box-shadow:0 18px 50px #000c}
#v3RsM button{display:block;width:100%;text-align:left;padding:9px 10px;border:0;border-radius:8px;background:transparent;color:#fafafa;cursor:pointer;font:500 13px Inter,system-ui,sans-serif}
#v3RsM button:hover{background:#18181b}#v3RsM small{display:block;color:#a1a1aa;font-size:11.5px;font-weight:400;margin-top:2px}
html:not(.dark) #v3RsM{background:#fff;border-color:#e4e4e7}html:not(.dark) #v3RsM button{color:#18181b}html:not(.dark) #v3RsM button:hover{background:#f4f4f5}
/* MAÜ kurumsal rengi: JS içinde tanımlı arayüz parçaları */
:root,html,html.dark,body,.dark{--ac2:#8f1860!important}
.mdt-chip.on{background:#8f1860!important;border-color:#8f1860!important;color:#fff!important}
.mdi-launch{background:#8f1860!important;background-image:none!important;border-color:#a8236f!important}
.mdi-launch:hover{background:#74134e!important}
/* 12) Firefly esintili ana sayfa kabuğu: siyah çerçeve + içeride yuvarlatılmış çalışma paneli,
   ortalanmış büyük başlık ve istem kutusu, kurum renklerinde hafif ışık + nokta ızgara, görsel üstü başlıklı kartlar */
body.v3-ff #home{background:#0a0a0b!important}
body.v3-ff #home .ht{background:#0a0a0b!important;border-bottom-color:transparent!important;box-shadow:none!important}
body.v3-ff #home nav#hSb{background:#0a0a0b!important;border-right:0!important}
body.v3-ff #home main.mn{margin:0 10px 10px 2px;border:1px solid #ffffff10;border-radius:16px;background:#121214!important;padding:0 0 28px!important}
body.v3-ff #home main.mn>section:not(#hv2Start),body.v3-ff #home main.mn>footer{width:calc(100% - 56px);max-width:1180px;margin-left:auto!important;margin-right:auto!important}
body.v3-ff #hv2Start{position:relative;margin:0 0 22px!important;border:0!important;border-radius:15px 15px 0 0!important;padding:58px 28px 40px!important;text-align:center;overflow:hidden;
  background:radial-gradient(55% 85% at 0% 0%,#8f186052,transparent 62%),radial-gradient(50% 80% at 100% 0%,#0b2d6670,transparent 62%),radial-gradient(#ffffff16 1px,transparent 1.2px) 0 0/18px 18px,#121214!important}
body.v3-ff #hv2Start::after{content:"";position:absolute;left:0;right:0;bottom:0;height:90px;background:linear-gradient(transparent,#121214);pointer-events:none}
body.v3-ff #hv2Start>*{position:relative;z-index:1}
body.v3-ff #hv2Start .hv2-hd small{display:block;text-align:center;letter-spacing:.14em}
body.v3-ff #hv2Start .hv2-hd h1{font-size:clamp(28px,3vw,44px)!important;line-height:1.08!important;font-weight:800!important;letter-spacing:-.025em!important;margin-top:10px!important}
body.v3-ff #hv2Start .hv2-hd h1 span{color:#a1a1aa!important;font-weight:700}
body.v3-ff #hv2Start .hv2-ask textarea{min-height:70px!important;line-height:1.45!important;resize:none}
body.v3-ff #hv2Start .hv2-ask{max-width:780px;margin:26px auto 0!important;background:#1b1b1e!important;border:1px solid #ffffff1c!important;border-radius:18px!important;box-shadow:0 24px 60px #0009!important;text-align:left}
body.v3-ff #hv2Start .hv2-ex,body.v3-ff #hv2Start .hv2-tools{justify-content:center!important}
body.v3-ff #hv2Start .hv2-tip{text-align:center}
body.v3-ff #hv2Start .hv2-fl,body.v3-ff #hv2Start .hv2-fm{max-width:1180px;margin-left:auto!important;margin-right:auto!important;text-align:left}
body.v3-ff #hv2Start .hv2-fm>button{background:#18181bcc!important;border-color:#ffffff12!important;border-radius:14px!important;backdrop-filter:blur(6px)}
body.v3-ff #hv2Start .hv2-fm>button:hover{border-color:#8f1860!important;transform:translateY(-2px)}
/* kategori çipleri: Firefly'daki gibi tek kapsayıcıda bölümlü sekme */
body.v3-ff #hCh{display:inline-flex!important;flex-wrap:wrap;gap:4px!important;padding:6px!important;border:1px solid #ffffff10;border-radius:16px;background:#ffffff08}
body.v3-ff #hCh>button{border-color:transparent!important;background:transparent!important;border-radius:11px!important}
body.v3-ff #hCh>button.on{background:#ffffff12!important;border-color:#ffffff24!important;color:#fafafa!important}
body.v3-ff #hTpl>.sh h2,body.v3-ff #hPrj>.sh h2,body.v3-ff #home main.mn>section>.sh h2{font-size:26px!important;font-weight:800!important;letter-spacing:-.02em}
/* şablon kartları: yuvarlak, çerçevesiz döşeme; afiş metniyle karışmasın diye başlık görselin altında */
body.v3-ff #hTg .tc{overflow:hidden;border-radius:14px!important;border:1px solid #ffffff10!important;background:#18181b!important;padding:0 0 10px!important}
body.v3-ff #hTg .tc .im{border-radius:0!important;margin:0 0 10px!important;transition:transform .35s ease}
body.v3-ff #hTg .tc .mt{padding:0 12px!important}
body.v3-ff #hTg .tc:hover{border-color:#ffffff30!important}
body.v3-ff #hTg .tc:hover .im{transform:scale(1.03)}
body.v3-ff #hPg .pc,body.v3-ff #hPg>button,body.v3-ff #hPg>div{border-radius:14px!important}
@media (max-width:760px){body.v3-ff #hv2Start .hv2-ex,body.v3-ff #hv2Start .hv2-tools{justify-content:flex-start!important}body.v3-ff #home main.mn{margin:0;border-radius:0;border:0}body.v3-ff #hv2Start{padding:36px 16px 28px!important;border-radius:0!important}body.v3-ff #home main.mn>section:not(#hv2Start),body.v3-ff #home main.mn>footer{width:calc(100% - 24px)}}
html:not(.dark) body.v3-ff #home,html:not(.dark) body.v3-ff #home .ht,html:not(.dark) body.v3-ff #home nav#hSb{background:#f4f4f5!important}
html:not(.dark) body.v3-ff #home main.mn{background:#fff!important;border-color:#e4e4e7}
html:not(.dark) body.v3-ff #hv2Start{background:radial-gradient(55% 85% at 0% 0%,#8f186024,transparent 62%),radial-gradient(50% 80% at 100% 0%,#0b2d6624,transparent 62%),radial-gradient(#00000012 1px,transparent 1.2px) 0 0/18px 18px,#fff!important}
html:not(.dark) body.v3-ff #hv2Start::after{background:linear-gradient(transparent,#fff)}
html:not(.dark) body.v3-ff #hv2Start .hv2-ask{background:#fff!important;border-color:#e4e4e7!important;box-shadow:0 18px 50px #0000001a!important}
/* 13) Üst başlık (ana sayfa): logo sol menü hizasında, arama ortada, sağda yalın simge + profil */
body.v3-ff #home .ht{display:grid!important;grid-template-columns:232px minmax(0,1fr) auto;gap:16px!important;height:60px!important;padding:0 14px 0 18px!important;align-items:center}
body.v3-ff #home .ht .lg{gap:10px!important;min-width:0}
body.v3-ff #home .ht .lg img{height:26px!important;width:auto!important}
body.v3-ff #home .ht .lg .bn b{font-size:14px!important;font-weight:700!important;letter-spacing:-.01em;color:#fafafa!important;white-space:nowrap}
body.v3-ff #home .ht .lg .bn span{font-size:11px!important;color:#71717a!important;white-space:nowrap}
body.v3-ff #home .ht .hs{justify-self:center;width:100%;max-width:560px!important;margin:0!important;position:relative}
body.v3-ff #home .ht .hs input{height:38px!important;border-radius:12px!important;background:#ffffff0a!important;border:1px solid #ffffff14!important;color:#fafafa!important;font-size:13.5px!important;padding-left:40px!important;transition:border-color .15s,background .15s,box-shadow .15s}
body.v3-ff #home .ht .hs input::placeholder{color:#71717a!important}
body.v3-ff #home .ht .hs input:hover{background:#ffffff0f!important}
body.v3-ff #home .ht .hs input:focus{outline:0!important;background:#18181b!important;border-color:#8f1860!important;box-shadow:0 0 0 3px #8f186040!important}
body.v3-ff #home .ht .hs svg{color:#71717a!important;opacity:1}
body.v3-ff #home .ht .hs kbd{background:transparent!important;border:1px solid #ffffff1f!important;color:#a1a1aa!important;border-radius:6px!important;font:500 10.5px Inter,system-ui,sans-serif!important;padding:2px 6px!important}
body.v3-ff #home .ht .v3-hr{display:flex;align-items:center;gap:6px;justify-self:end}
body.v3-ff #home .ht #hHelp{width:36px!important;height:36px!important;border-radius:10px!important;border:0!important;background:transparent!important;color:#a1a1aa!important;font-weight:600!important;display:grid;place-items:center}
body.v3-ff #home .ht #hHelp:hover{background:#ffffff0f!important;color:#fafafa!important}
body.v3-ff #home .ht .hu{gap:9px!important;padding:4px 10px 4px 4px!important;border-radius:999px!important;border:1px solid transparent!important;background:transparent!important;cursor:pointer;transition:background .15s,border-color .15s}
body.v3-ff #home .ht .hu:hover{background:#ffffff0a!important;border-color:#ffffff14!important}
body.v3-ff #home .ht .hu .av{width:32px!important;height:32px!important;font-size:12.5px!important;background:#8f1860!important;box-shadow:0 0 0 2px #0a0a0b,0 0 0 3px #8f186080}
body.v3-ff #home .ht .hu b{font-size:13px!important;font-weight:600!important;color:#fafafa!important;line-height:1.2}
body.v3-ff #home .ht .hu small{font-size:11px!important;color:#71717a!important}
body.v3-ff #home .ht .hu.v3-same small{display:none!important}
@media (max-width:1100px){body.v3-ff #home .ht{grid-template-columns:auto minmax(0,1fr) auto}body.v3-ff #home .ht .lg .bn span{display:none}}
@media (max-width:760px){body.v3-ff #home .ht{grid-template-columns:auto 1fr;height:auto!important;padding:10px 12px!important;row-gap:10px}body.v3-ff #home .ht .hs{grid-column:1/-1;grid-row:2;max-width:none!important}body.v3-ff #home .ht .v3-hr{grid-column:2;grid-row:1}body.v3-ff #home .ht .hu div{display:none}body.v3-ff #home .ht .hu{padding:2px!important}}
html:not(.dark) body.v3-ff #home .ht .hs input{background:#f4f4f5!important;border-color:#e4e4e7!important;color:#18181b!important}
html:not(.dark) body.v3-ff #home .ht .lg .bn b,html:not(.dark) body.v3-ff #home .ht .hu b{color:#18181b!important}
/* 14) Editör üst çubuğu: aynı siyah kabuk, ince ayırıcı, yalın düğmeler */
body.v3-ff:not(.home-open) header.h-14{background:#0a0a0b!important;border-bottom:1px solid #ffffff0d!important;box-shadow:none!important}
body.v3-ff:not(.home-open) header.h-14 #btnUndo,body.v3-ff:not(.home-open) header.h-14 #btnRedo,body.v3-ff:not(.home-open) header.h-14 #mdiMoreBtn{border-radius:10px!important;border:0!important;background:transparent!important}
body.v3-ff:not(.home-open) header.h-14 #btnUndo:hover,body.v3-ff:not(.home-open) header.h-14 #btnRedo:hover,body.v3-ff:not(.home-open) header.h-14 #mdiMoreBtn:hover{background:#ffffff0f!important}
body.v3-ff:not(.home-open) header.h-14 #v3Rs{border-color:#ffffff14!important;background:#ffffff08!important;border-radius:10px!important}
body.v3-ff:not(.home-open) header.h-14 #btnExportMenu{border-radius:10px!important;box-shadow:none!important}
body.v3-ff:not(.home-open) header.h-14 #btnHome{width:36px;height:36px;justify-content:center;padding:0!important;border-radius:10px!important;background:transparent!important;border:0!important;color:#a1a1aa!important}
body.v3-ff:not(.home-open) header.h-14 #btnHome:hover{background:#ffffff0f!important;color:#fafafa!important}
body.v3-ff:not(.home-open) header.h-14 #btnHome .hb-l{display:none!important}
body.v3-ff:not(.home-open) header.h-14 .font-bold.text-lg>span{display:none!important}
body.v3-ff:not(.home-open) header.h-14 .font-bold.text-lg>img{height:24px!important}
body.v3-ff:not(.home-open) header.h-14 #projectTitleInput{font-size:14px!important;font-weight:600!important;color:#fafafa!important;border-radius:8px!important}
body.v3-ff:not(.home-open) header.h-14 #saveStatus{color:#71717a!important;font-weight:500!important}
/* 4) şablon paneli: araçlar tek açılır kutuda (Boş tasarım, şablon kaydet/güncelle, numaralar, yedek) */
#v3TplTools{display:flex;align-items:center;justify-content:space-between;width:100%;height:34px;padding:0 12px;border:1px solid #27272a;border-radius:9px;background:transparent;color:#a1a1aa;font:500 12.5px Inter,system-ui,sans-serif;cursor:pointer}
#v3TplTools:hover{color:#fafafa;border-color:#3f3f46}#v3TplTools[aria-expanded=true] em{transform:rotate(180deg)}#v3TplTools em{font-style:normal;transition:transform .15s}
html:not(.dark) #v3TplTools{border-color:#e4e4e7;color:#52525b}
#tplActions{display:none!important}
#tplActions.v3-open{display:flex!important;flex-direction:column;gap:6px;padding:8px!important;margin-top:-8px;border-radius:10px!important;background:transparent!important;border-color:#27272a!important}
#tplActions>div.text-\\[11px\\]{display:none!important}
#tplActions .grid{display:flex!important;flex-direction:column;gap:6px;margin:0!important}
#tplActions button{width:100%!important;margin:0!important;padding:7px 10px!important;font-size:12px!important;border-radius:8px!important;text-align:left;justify-content:flex-start}
html.dark #tplActions #tplNew{background:#8f1860!important;border-color:#8f1860!important}
/* 7) yinelenen başlık düğmeleri: Yeni tasarım, Tema ve Yardım "⋯" menüsünde (mobilde zaten öyleydi) */
body:not(.home-open) header #btnNewDesign,body:not(.home-open) header #btnToggleTheme,body:not(.home-open) header #btnHelp{display:none!important}
#mdiMoreMenu .mo{display:flex!important}
/* 8) Düzenle paneli: "Sayfa boyutu" iki kez görünmesin (aşağıdaki bölüm aynı işi yapıyor) */
#pane-arrange [data-act="go-size"]{display:none!important}
#pane-arrange .grid:has(>[data-act="go-size"]){grid-template-columns:1fr!important}
/* 9) Akıllı araçlar: hızlı araç şeritleri kesilmesin */
#pane-magic .flex.overflow-x-auto,#pane-magic .mdt-chips{flex-wrap:wrap!important;overflow:visible!important}
html.dark .mdu-menu{background:#0c0c0f!important;border-color:#27272a!important}
html.dark .mdu-menu button:hover{background:#18181b!important}
html.dark .mdu-menu hr{border-color:#27272a!important}
/* 10) MAÜ Kurum menüsü tema renklerinde; başlıktaki düğme gizli (⋯ menüsünden açılır) */
body:not(.home-open) header #mkuBtn,body:not(.home-open) header #btnStartPresent{display:none!important}
.mku-eb{border:1px solid #3f3f46!important;background:transparent!important;background-image:none!important;color:#e4e4e7!important;box-shadow:none!important}
.mku-eb:hover{border-color:#8f1860!important;color:#fff!important}
html:not(.dark) .mku-eb{border-color:#d4d4d8!important;color:#27272a!important}
html.dark .mku-pop{background:#0c0c0f!important;border-color:#27272a!important;color:#fafafa!important}
html.dark .mku-pop .mku-sw button,html.dark .mku-pop .mku-fn button{background:#18181b!important;border-color:#27272a!important;color:#e4e4e7!important}
html.dark .mku-pop .mku-sw button:hover,html.dark .mku-pop .mku-fn button:hover{border-color:#8f1860!important}
html.dark .mku-pop>button:hover,html.dark .mku-pop .mku-menu>button:hover{background:#18181b!important}
@media (max-width:880px){.v3-hb span{display:none}}
/* 5) + Sayfa ekle */
#v3AddPage{position:fixed;z-index:20;height:38px;border-radius:10px;border:1px dashed #3f3f46;background:#0c0c0f99;color:#a1a1aa;font:500 13px Inter,system-ui,sans-serif;cursor:pointer;backdrop-filter:blur(4px)}
#v3AddPage:hover{border-style:solid;border-color:#8f1860;color:#fafafa;background:#18181b}
#v3AddPage[hidden]{display:none}
html:not(.dark) #v3AddPage{background:#ffffffcc;border-color:#d4d4d8;color:#52525b}
`;
  document.head.appendChild(css);
  window.madiThemeV3 = { drawQa, ctxBar };
})();
/* eski kural tabanlı "MAU Asistan" düğmesi kaldırıldı: yerini editördeki Yapay Zekâ ile düzenle + Öneriler aldı */
(function () { try { const st = document.createElement('style'); st.id = 'v3NoMdi'; st.textContent = '#mdiLaunchDock,#mdiAiLaunch{display:none!important}'; document.head.appendChild(st); } catch (e) { } })();
