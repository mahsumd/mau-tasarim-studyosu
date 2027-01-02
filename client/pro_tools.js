/* ===================== MAU Tasarım Stüdyosu · Profesyonel araçlar =====================
   GitHub ve Cloudflare'den alınan, lisansı uygun (MIT / Apache / BSD / SIL OFL) yetenekler:
   - Arka plan kaldırma (Cloudflare Images · BiRefNet) ve yapay zekâ ile büyütme (ESRGAN)   → /api/img/fx
   - Nesne silme: fırçayla işaretle, yapay zekâ doldursun (SD 1.5 inpainting / FLUX.2)       → /api/ai/inpaint
   - Akıllı kırpma: smartcrop.js (jwagner, MIT)
   - Fotoğraftan palet: color-thief (lokesh, MIT) + chroma.js (gka, BSD) · otomatik kontrast (WCAG)
   - Yazı tipi eşleştirme (kendi seçkimiz), şık QR: qr-code-styling (kozakdenys, MIT)
   - Matbaa PDF'i: pdf-lib + @pdf-lib/fontkit (MIT), gömülü TTF yazı tipleri (SIL OFL)
   Kütüphaneler yalnızca kullanıldığında /lib/… adresinden yüklenir. Kapatmak için: localStorage.madiPro = '0' */
(function () {
  'use strict';
  if (window.madiPro) return;
  try { if (localStorage.getItem('madiPro') === '0') return; } catch (e) { }
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const HM = () => window.__madiHome || {};
  const api = (m, u, b) => HM().api ? HM().api(m, u, b) : Promise.reject(new Error('Sunucuya bağlı değil'));
  const say = (m, ms) => { try { toast(m, ms); } catch (e) { console.log(m); } };
  const sel = () => { try { return getSelectedElement() || null; } catch (e) { return null; } };
  const isPhoto = e => e && (e.type === 'photo' || e.type === 'image') && e.src;
  function commit(msg) { try { renderAllElements(); } catch (e) { } try { renderLayersList(); } catch (e) { } try { recordState(); } catch (e) { } if (msg) say(msg, 4000); }

  /* ----- yardımcılar ----- */
  const scripts = {};
  const loadScript = src => scripts[src] || (scripts[src] = new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => { delete scripts[src]; rej(new Error(src + ' yüklenemedi')); }; document.head.appendChild(s); }));
  const loadImg = src => new Promise((res, rej) => { const im = new Image(); if (/^https?:/i.test(src) && !src.startsWith(location.origin)) im.crossOrigin = 'anonymous'; im.onload = () => res(im); im.onerror = () => rej(new Error('Görsel açılamadı')); im.src = src; });
  async function toData(src, maxSide, type, q) {
    const im = await loadImg(src), k = Math.min(1, (maxSide || 4096) / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k)); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    return { url: c.toDataURL(type || 'image/png', q || 0.92), w: c.width, h: c.height, im, canvas: c };
  }
  const hasAlpha = src => /^data:image\/(png|webp)/.test(src) || /\.png(\?|$)/i.test(src);
  async function busy(msg, fn) { say(msg, 0); try { const r = await fn(); return r; } catch (er) { say('⚠️ ' + er.message, 6000); throw er; } }

  /* ===== 1) Arka plan kaldırma + 5) yapay zekâ ile büyütme (Cloudflare Images) ===== */
  async function removeBg(e) {
    e = e || sel(); if (!isPhoto(e)) return say('Önce tuvalde bir fotoğraf seçin');
    if (e.locked) return say('Katman kilitli 🔒');
    return busy('Arka plan kaldırılıyor (Cloudflare Images · BiRefNet)…', async () => {
      const src = e.srcOrig || e.src, d = await toData(src, 2500, hasAlpha(src) ? 'image/png' : 'image/jpeg', 0.93);
      let r; try { r = await api('POST', '/img/fx', { op: 'bg', image: d.url }); }
      catch (er) { if (window.madiPlus && madiPlus.smartRemoveBg && /bağlantı|503|Images/i.test(er.message)) { say('Sunucu işleyemedi, tarayıcıdaki modelle deneniyor…', 0); try { selectElement(e.id); } catch (x) { } return madiPlus.smartRemoveBg(); } throw er; }
      e.srcOrig = e.srcOrig || e.src; e.src = r.src; commit('✓ Arka plan kaldırıldı (geri almak için Ctrl+Z)');
    });
  }
  async function upscale(e) {
    e = e || sel(); if (!isPhoto(e)) return say('Önce tuvalde bir fotoğraf seçin');
    const im = await loadImg(e.src), L = Math.max(im.naturalWidth, im.naturalHeight);
    if (L >= 3000) return say('Bu fotoğraf zaten yüksek çözünürlükte (' + im.naturalWidth + '×' + im.naturalHeight + ')');
    const k = L < 700 ? 4 : 2;
    return busy('Yapay zekâ ile büyütülüyor (ESRGAN, ' + k + '×)…', async () => {
      const d = await toData(e.src, 2000, hasAlpha(e.src) ? 'image/png' : 'image/jpeg', 0.95);
      const r = await api('POST', '/img/fx', { op: 'upscale', image: d.url, scale: Math.min(k, Math.floor(3000 / Math.max(d.w, d.h)) || 1) });
      e.srcOrig = e.srcOrig || e.src; e.src = r.src; commit('✓ Fotoğraf yapay zekâyla büyütüldü — baskıda daha keskin çıkar');
    });
  }

  /* ===== 3) Akıllı kırpma (smartcrop.js) ===== */
  async function smartCrop(e, quiet) {
    e = e || sel(); if (!isPhoto(e)) { if (!quiet) say('Önce tuvalde bir fotoğraf seçin'); return false; }
    await loadScript('/lib/smartcrop.js');
    const im = await loadImg(e.src), iw = im.naturalWidth, ih = im.naturalHeight, W = e.width, H = e.height;
    const k = Math.min(1, 640 / Math.max(iw, ih)), c = document.createElement('canvas'); c.width = Math.round(iw * k); c.height = Math.round(ih * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    const res = await window.smartcrop.crop(c, { width: W, height: H, minScale: 1 }), cr = res.topCrop;
    const cx = (cr.x + cr.width / 2) / k, cy = (cr.y + cr.height / 2) / k, r = Math.max(W / iw, H / ih), dw = iw * r, dh = ih * r;
    const ox = Math.max(-(dw - W) / 2, Math.min((dw - W) / 2, (iw / 2 - cx) * r)), oy = Math.max(-(dh - H) / 2, Math.min((dh - H) / 2, (ih / 2 - cy) * r));
    e.zoom = 1; e.offX = Math.round(ox / W * 1000) / 10; e.offY = Math.round(oy / H * 1000) / 10;
    if (!quiet) commit('✓ Fotoğraf en önemli bölgesine göre kırpıldı');
    return true;
  }
  async function smartCropAll() {
    const ph = state.elements.filter(x => isPhoto(x) && !/logo|qr/i.test(x.name || '') && x.width * x.height > 900); if (!ph.length) return say('Tasarımda fotoğraf yok');
    return busy('Fotoğraflar akıllı kırpılıyor…', async () => { let n = 0; for (const e of ph) { try { if (await smartCrop(e, true)) n++; } catch (er) { } } commit('✓ ' + n + ' fotoğraf akıllı kırpıldı'); });
  }

  /* ===== 4) Fotoğraftan palet + otomatik kontrast (color-thief + chroma.js) ===== */
  let CT = null; const colorthief = async () => CT || (CT = await import('/lib/colorthief.mjs'));
  const chromaL = () => loadScript('/lib/chroma.min.js').then(() => window.chroma);
  async function photoPalette(e) {
    const T = await colorthief(), im = await loadImg(e.src); const p = await T.getPalette(im, { colorCount: 6 }); return (p || []).map(c => ({ hex: c.hex(), p: c.proportion || 0 }));
  }
  function designColors(ch) {   // şekil/zemin renkleri, kapladıkları alana göre
    const W = state.canvas.width, H = state.canvas.height, acc = {};
    const add = (c, a) => { if (!/^#[0-9a-f]{6}$/i.test(c)) return; const x = ch(c); if (x.luminance() > 0.88 || x.luminance() < 0.012) return; c = c.toLowerCase(); acc[c] = (acc[c] || 0) + a; };
    state.elements.forEach(e => { const a = Math.max(1, e.width * e.height); if (e.type === 'svglayer') (String(e.markup || (typeof LAYER_STORE !== 'undefined' && LAYER_STORE[e.ref]) || '').match(/#[0-9a-f]{6}\b/gi) || []).forEach(c => add(c, a)); if (e.type === 'shape') add(e.fill, a); if (e.type === 'text') add(e.fill, a * 0.15); });
    (String(state.canvas.background || '').match(/#[0-9a-f]{6}\b/gi) || []).forEach(c => add(c, W * H));
    return Object.entries(acc).sort((a, b) => b[1] - a[1]).map(x => x[0]);
  }
  async function paletteFromPhoto(e) {
    e = e || state.elements.filter(isPhoto).sort((a, b) => b.width * b.height - a.width * a.height)[0]; if (!isPhoto(e)) return say('Tasarımda fotoğraf yok');
    return busy('Fotoğrafın renkleri çıkarılıyor…', async () => {
      const ch = await chromaL(), pal = await photoPalette(e), cols = designColors(ch); if (!pal.length || !cols.length) return say('Uyarlanacak renk bulunamadı');
      // ana renk: yeterince koyu ve doygun olan (beyaz yazıyla okunur), vurgu: en canlı açık renk
      const cand = pal.map(x => ({ ...x, c: ch(x.hex) })).filter(x => x.c.get('lch.c') > 12);
      const pick = (cand.length ? cand : pal.map(x => ({ ...x, c: ch(x.hex) }))).sort((a, b) => (b.c.get('lch.c') * (1 - b.c.luminance()) + b.p * 20) - (a.c.get('lch.c') * (1 - a.c.luminance()) + a.p * 20))[0];
      let P = pick.c; for (let i = 0; i < 12 && ch.contrast(P, '#ffffff') < 4.6; i++) P = P.darken(0.35);
      const accC = cand.filter(x => x !== pick && Math.abs(x.c.get('lch.h') - P.get('lch.h')) > 25).sort((a, b) => b.c.get('lch.c') - a.c.get('lch.c'))[0];
      let A = accC ? accC.c : P.set('lch.h', (P.get('lch.h') + 40) % 360).brighten(1.6); for (let i = 0; i < 10 && ch.contrast(A, P) < 3; i++) A = A.brighten(0.4);
      const prim = ch(cols[0]), ops = [];
      cols.forEach(c => { const x = ch(c), dP = ch.deltaE(x, prim); const isAcc = x.get('lch.h') && Math.abs(x.get('lch.h') - prim.get('lch.h')) > 35 && x.get('lch.c') > 25;
        const base = isAcc ? A : P, ref = isAcc ? ch(cols.find(cc => Math.abs(ch(cc).get('lch.h') - prim.get('lch.h')) > 35) || c) : prim;
        const nl = Math.max(4, Math.min(96, x.get('lch.l') - ref.get('lch.l') + base.get('lch.l')));
        const to = ch.lch(nl, base.get('lch.c') * (x.get('lch.c') / Math.max(1, ref.get('lch.c'))), base.get('lch.h') || 0).hex();
        if (to.toLowerCase() !== c && (dP < 60 || isAcc)) ops.push({ op: 'recolor', from: c, to }); });
      if (!ops.length) return say('Renkler zaten uyumlu');
      await window.madiAiEdit.apply(ops, null, 'tüm renk paleti yazı'); await fixContrast(true); try { recordState(); } catch (er) { }
      say('✓ Renkler fotoğrafa uyarlandı (' + ops.length + ' renk) — geri almak için Ctrl+Z', 5000);
    });
  }
  /* yazı ile arkasındaki zemin arasındaki kontrastı ölçer; WCAG eşiğinin altındaysa en yakın okunur rengi seçer */
  async function fixContrast(quiet) {
    const ch = await chromaL(); let cv;
    try { cv = await renderPoster(1, { keep: true, filter: e => e.type !== 'text' }); } catch (er) { if (!quiet) say('Tasarım çizilemedi'); return 0; }
    const ctx = cv.getContext('2d'), sx = cv.width / state.canvas.width; let n = 0;
    state.elements.forEach(e => {
      if (e.type !== 'text' || e.hidden || e.locked || !/^#[0-9a-f]{6}$/i.test(e.fill || '') || (e.fx && e.fx.gr)) return;
      const x0 = Math.max(0, Math.round((e.x - e.width / 2) * sx)), y0 = Math.max(0, Math.round((e.y - e.height / 2) * sx)), w = Math.min(cv.width - x0, Math.round(e.width * sx)), h = Math.min(cv.height - y0, Math.round(e.height * sx)); if (w < 2 || h < 2) return;
      const d = ctx.getImageData(x0, y0, w, h).data; let r = 0, g = 0, b = 0, k = 0; for (let i = 0; i < d.length; i += 16) { if (d[i + 3] < 10) continue; r += d[i]; g += d[i + 1]; b += d[i + 2]; k++; } if (!k) return;
      const bg = ch(r / k, g / k, b / k), need = (e.fontSize >= 24 || (e.fontSize >= 18.5 && +e.fontWeight >= 700)) ? 3 : 4.5; if (ch.contrast(e.fill, bg) >= need) return;
      const f = ch(e.fill), tries = []; for (let s = 0.3; s <= 3.6; s += 0.3) { tries.push(f.brighten(s), f.darken(s)); } tries.push(ch('#ffffff'), ch('#14141a'));
      const ok = tries.filter(t => ch.contrast(t, bg) >= need).sort((a, b2) => ch.deltaE(a, f) - ch.deltaE(b2, f))[0]; if (ok) { e.fill = ok.hex(); n++; }
    });
    if (!quiet) { if (n) commit('✓ ' + n + ' yazının rengi okunurluk için ayarlandı (WCAG)'); else say('✓ Tüm yazılar zaten okunur (WCAG kontrast eşiği sağlanıyor)'); }
    else if (n) { try { renderAllElements(); } catch (er) { } }
    return n;
  }

  /* ===== 10) Yazı tipi eşleştirme ===== */
  const PAIRS = [['Klasik zarif', 'Playfair Display', 'Montserrat'], ['Güçlü modern', 'Oswald', 'Inter'], ['Anıtsal', 'Cinzel', 'Cormorant Garamond'], ['Dinamik', 'Bebas Neue', 'Poppins'], ['Kurumsal sade', 'Montserrat', 'Inter'], ['Çarpıcı', 'Anton', 'Montserrat'], ['Tören ve davet', 'Great Vibes', 'Cormorant Garamond'], ['Edebî', 'Cormorant Garamond', 'Montserrat']];
  const WTS = { 'Montserrat': [400, 600, 700, 800], 'Playfair Display': [600, 800], 'Oswald': [500, 700], 'Cinzel': [600, 800], 'Cormorant Garamond': [400, 700], 'Inter': [400, 500, 600, 700], 'Poppins': [400, 500, 600, 700], 'Bebas Neue': [400], 'Anton': [400], 'Great Vibes': [400] };
  const nearW = (f, w) => { const L = WTS[f] || [400, 700]; w = +w || 400; return String(L.reduce((a, b) => Math.abs(b - w) < Math.abs(a - w) ? b : a, L[0])); };
  function fontPairDialog() {
    const T = state.elements.filter(e => e.type === 'text' && !e.locked && (e.text || '').trim()); if (!T.length) return say('Tasarımda yazı yok');
    const max = Math.max(...T.map(e => e.fontSize)), title = (T.find(e => e.fontSize === max).text || 'Başlık').split('\n')[0].slice(0, 28), body = (T.find(e => e.fontSize < max * 0.55) || {}).text || 'Mardin Artuklu Üniversitesi';
    const m = modal(`<h3>🔤 Yazı tipi eşleştir</h3><p class="mpro-d">Başlıklar ve metinler uyumlu bir yazı tipi çiftine geçer; boyutlar korunur, taşan satırlar yeniden yerleşir.</p><div class="mpro-fp">${PAIRS.map((p, i) => `<button type="button" data-fp="${i}"><span style="font-family:'${p[1]}';font-weight:${nearW(p[1], 700)}">${esc(title)}</span><small style="font-family:'${p[2]}'">${esc(String(body).slice(0, 48))}</small><em>${esc(p[0])} · ${esc(p[1])} + ${esc(p[2])}</em></button>`).join('')}</div>`);
    PAIRS.forEach(p => [p[1], p[2]].forEach(f => { try { document.fonts.load(`${nearW(f, 700)} 20px "${f}"`); document.fonts.load(`400 12px "${f}"`); } catch (er) { } }));
    m.el.addEventListener('click', async ev => { const b = ev.target.closest('[data-fp]'); if (!b) return; const [, h, bd] = PAIRS[+b.dataset.fp]; m.close();
      const ops = T.map(e => { const head = e.fontSize >= max * 0.55; const f = head ? h : bd; return { op: 'set', id: e.id, props: { fontFamily: f, fontWeight: nearW(f, head ? Math.max(600, +e.fontWeight || 700) : e.fontWeight) } }; });
      try { await Promise.all([h, bd].map(f => document.fonts.load(`700 20px "${f}"`))); } catch (er) { }
      await window.madiAiEdit.apply(ops, null, 'yazı tipi'); try { recordState(); } catch (er) { } say('✓ Yazı tipleri değişti: ' + h + ' + ' + bd, 4000); });
  }

  /* ===== 7) Şık QR (qr-code-styling) ===== */
  async function styledQr(url, opt) {
    url = String(url || '').trim(); if (!url) return; if (!/^[a-z]+:/i.test(url)) url = 'https://' + url; opt = opt || {};
    return busy('QR kod hazırlanıyor…', async () => {
      await loadScript('/lib/qr-code-styling.js');
      const org = window.madiKurum && madiKurum.ORG, logo = opt.logo === false ? '' : org && org.logo ? '/org-logo?v=' + org.logo : '';
      const col = opt.color || '#8f1860', q = new window.QRCodeStyling({ width: 720, height: 720, type: 'canvas', data: url, margin: 24, qrOptions: { errorCorrectionLevel: logo ? 'H' : 'Q' },
        dotsOptions: { type: 'rounded', color: col }, cornersSquareOptions: { type: 'extra-rounded', color: opt.color2 || '#5e0f40' }, cornersDotOptions: { type: 'dot', color: col }, backgroundOptions: { color: '#ffffff' },
        ...(logo ? { image: logo, imageOptions: { margin: 8, imageSize: 0.32, hideBackgroundDots: true, crossOrigin: 'anonymous' } } : {}) });
      const blob = await q.getRawData('png'), src = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(blob); });
      const W = state.canvas.width, H = state.canvas.height, s = Math.round(Math.min(W, H) * 0.22);
      // en az yazı/logo örten köşeyi seç; hepsi doluysa küçült
      const mx = Math.round(W * 0.06), my = Math.round(H * 0.06), busyEls = state.elements.filter(e => !e.hidden && (e.type === 'text' || e.type === 'qr' || e.qr || /logo/i.test(e.name || '')));
      const hit = (x, y, z) => busyEls.reduce((a, e) => { const ox = Math.max(0, Math.min(x + z / 2, e.x + e.width / 2) - Math.max(x - z / 2, e.x - e.width / 2)), oy = Math.max(0, Math.min(y + z / 2, e.y + e.height / 2) - Math.max(y - z / 2, e.y - e.height / 2)); return a + ox * oy; }, 0);
      let best = null; for (const z of [s, Math.round(s * 0.82), Math.round(s * 0.66), Math.round(s * 0.52)]) { const st = Math.max(6, Math.round(z / 5));   // ızgarada tara: örtüşmesiz ve sağ alta en yakın yer
        for (let y = H - my - z / 2; y >= my + z / 2; y -= st) for (let x = W - mx - z / 2; x >= mx + z / 2; x -= st) { const o = hit(x, y, z) / (z * z), d = Math.hypot(W - x, H - y) / Math.hypot(W, H), sc = o * 50 + d + (s - z) / s * 0.6; if (!best || sc < best.sc) best = { x, y, z, o, sc }; }
        if (best && best.o === 0) break; }
      const el = { id: 'qr_' + Date.now().toString(36), type: 'photo', name: 'QR kod · ' + url.replace(/^https?:\/\//, '').slice(0, 30), shape: 'rounded', src, zoom: 1, offX: 0, offY: 0, borderWidth: 0, borderColor: '#ffffff', x: Math.round(best.x), y: Math.round(best.y), width: best.z, height: best.z, rotation: 0, opacity: 1, ar: 1, qr: url };
      state.elements.push(el); commit('✓ Şık QR kod boş bir köşeye eklendi' + (logo ? ' (ortasında kurum logosu)' : '')); try { selectElement(el.id); } catch (er) { }
    });
  }

  /* ===== 2) Nesne silme (fırça maskesi → yapay zekâ) ===== */
  function eraseDialog(e) {
    e = e || sel(); if (!isPhoto(e)) return say('Önce tuvalde bir fotoğraf seçin'); if (e.locked) return say('Katman kilitli 🔒');
    const m = modal(`<h3>🪄 Nesne sil</h3><p class="mpro-d">Silmek istediğiniz şeyin üzerini fırçayla boyayın. Yapay zekâ o alanı çevresine uygun biçimde doldurur; fotoğrafın geri kalanı olduğu gibi kalır.</p>
      <div class="mpro-er"><canvas data-c></canvas><canvas data-o></canvas></div>
      <div class="mpro-row"><label>Fırça <input type="range" data-bs min="8" max="90" value="34"></label><button type="button" data-clr>Temizle</button></div>
      <label class="mpro-l">Yerine ne gelsin? <i>(boş bırakırsanız çevresiyle doldurulur)</i><input data-pr placeholder="örn. mavi gökyüzü"></label>
      <div class="mpro-f"><button type="button" data-x>Vazgeç</button><button type="button" class="p" data-go>Sil</button></div>`, true);
    const cv = m.el.querySelector('[data-c]'), ov = m.el.querySelector('[data-o]'), bs = m.el.querySelector('[data-bs]');
    let im, scale = 1, drawing = false, painted = false;
    loadImg(e.src).then(x => { im = x; const maxW = Math.min(760, innerWidth - 80), maxH = Math.min(520, innerHeight - 330); scale = Math.min(maxW / im.naturalWidth, maxH / im.naturalHeight, 1); cv.width = ov.width = Math.round(im.naturalWidth * scale); cv.height = ov.height = Math.round(im.naturalHeight * scale); cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height); }).catch(er => { say(er.message); m.close(); });
    const o = ov.getContext('2d'), pt = ev => { const r = ov.getBoundingClientRect(); return [(ev.clientX - r.left) * ov.width / r.width, (ev.clientY - r.top) * ov.height / r.height]; };
    const dot = (x, y) => { o.fillStyle = 'rgba(255,40,80,.55)'; o.beginPath(); o.arc(x, y, +bs.value / 2, 0, 7); o.fill(); painted = true; };
    let last = null; const line = (a, b) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(d / 3)); for (let i = 0; i <= n; i++) dot(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n); };
    ov.addEventListener('pointerdown', ev => { drawing = true; ov.setPointerCapture(ev.pointerId); last = pt(ev); dot(...last); });
    ov.addEventListener('pointermove', ev => { if (!drawing) return; const p = pt(ev); line(last, p); last = p; });
    ov.addEventListener('pointerup', () => { drawing = false; });
    m.el.addEventListener('click', async ev => {
      if (ev.target.closest('[data-x]')) return m.close();
      if (ev.target.closest('[data-clr]')) { o.clearRect(0, 0, ov.width, ov.height); painted = false; return; }
      if (!ev.target.closest('[data-go]')) return; if (!painted) return say('Önce silinecek alanı boyayın');
      const go = m.el.querySelector('[data-go]'); go.disabled = true; go.textContent = 'Yapay zekâ dolduruyor…';
      try {
        const iw = im.naturalWidth, ih = im.naturalHeight, k = Math.min(1, 768 / Math.max(iw, ih)), W8 = Math.max(256, Math.round(iw * k / 8) * 8), H8 = Math.max(256, Math.round(ih * k / 8) * 8);
        const c1 = document.createElement('canvas'); c1.width = W8; c1.height = H8; c1.getContext('2d').drawImage(im, 0, 0, W8, H8);
        const mk = document.createElement('canvas'); mk.width = W8; mk.height = H8; const mx = mk.getContext('2d'); mx.fillStyle = '#000'; mx.fillRect(0, 0, W8, H8); mx.filter = 'blur(2px)'; mx.drawImage(ov, 0, 0, W8, H8);
        const md = mx.getImageData(0, 0, W8, H8), dd = md.data; for (let i = 0; i < dd.length; i += 4) { const v = dd[i] > 20 ? 255 : 0; dd[i] = dd[i + 1] = dd[i + 2] = v; dd[i + 3] = 255; } mx.putImageData(md, 0, 0);
        const mv = document.createElement('canvas'); mv.width = W8; mv.height = H8; const vx = mv.getContext('2d'); vx.drawImage(c1, 0, 0); vx.globalAlpha = 0.85; vx.fillStyle = '#ff0000'; vx.drawImage(ov, 0, 0, W8, H8);
        const r = await api('POST', '/ai/inpaint', { image: c1.toDataURL('image/jpeg', 0.93), mask: mk.toDataURL('image/png'), marked: mv.toDataURL('image/jpeg', 0.9), w: W8, h: H8, prompt: m.el.querySelector('[data-pr]').value.trim() });
        // yalnızca boyanan alan (yumuşak kenarla) sonuçtan alınır; geri kalan piksel piksel aynı kalır
        const res = await loadImg(r.src), out = document.createElement('canvas'); out.width = iw; out.height = ih; const ox = out.getContext('2d'); ox.drawImage(im, 0, 0);
        const t = document.createElement('canvas'); t.width = iw; t.height = ih; const tx = t.getContext('2d'); tx.drawImage(res, 0, 0, iw, ih);
        const fm = document.createElement('canvas'); fm.width = iw; fm.height = ih; const fx = fm.getContext('2d'); fx.filter = `blur(${Math.max(3, Math.round(Math.max(iw, ih) / 160))}px)`; fx.drawImage(mk, 0, 0, iw, ih);
        const fd = fx.getImageData(0, 0, iw, ih), f2 = fd.data; for (let i = 0; i < f2.length; i += 4) { f2[i + 3] = f2[i]; } fx.putImageData(fd, 0, 0);
        tx.globalCompositeOperation = 'destination-in'; tx.drawImage(fm, 0, 0); ox.drawImage(t, 0, 0);
        e.srcOrig = e.srcOrig || e.src; e.src = out.toDataURL(hasAlpha(e.src) ? 'image/png' : 'image/jpeg', 0.93); m.close(); commit('✓ Nesne silindi' + (r.model === 'pro' ? ' (FLUX.2)' : '') + ' — geri almak için Ctrl+Z');
      } catch (er) { say('⚠️ ' + er.message, 6000); go.disabled = false; go.textContent = 'Sil'; }
    });
  }

  /* ===== 6) Matbaa PDF'i: yazılar vektör (gömülü TTF), diğer her şey yüksek çözünürlüklü zemin ===== */
  const SLUG = { 'Montserrat': 'montserrat', 'Playfair Display': 'playfair-display', 'Oswald': 'oswald', 'Cinzel': 'cinzel', 'Cormorant Garamond': 'cormorant-garamond', 'Great Vibes': 'great-vibes', 'Anton': 'anton', 'Inter': 'inter', 'Poppins': 'poppins', 'Bebas Neue': 'bebas-neue' };
  const TTF = { 'montserrat': [400, 500, 600, 700, 800], 'playfair-display': [400, 500, 600, 700, 800], 'oswald': [400, 500, 600, 700], 'cinzel': [400, 500, 600, 700, 800], 'cormorant-garamond': [400, 500, 600, 700], 'great-vibes': [400], 'anton': [400], 'inter': [400, 500, 600, 700, 800], 'poppins': [400, 500, 600, 700, 800], 'bebas-neue': [400] };
  const ITAL = { 'montserrat': [400, 500], 'playfair-display': [400, 500], 'cormorant-garamond': [400, 500], 'inter': [400, 500], 'poppins': [400, 500] };
  function ttfFor(e) {
    const s = SLUG[e.fontFamily]; if (!s) return null; const w = +e.fontWeight || 400, it = e.fontStyle === 'italic' && ITAL[s];
    const L = it ? ITAL[s] : TTF[s], ww = L.reduce((a, b) => Math.abs(b - w) < Math.abs(a - w) ? b : a, L[0]); return '/fonts/' + s + '-' + ww + (it ? 'i' : '') + '.ttf';
  }
  const mc = document.createElement('canvas').getContext('2d');
  function lines(e) {   // editörle aynı satır kırma (wrapPlain) ve harf aralığı
    mc.font = `${e.fontStyle || 'normal'} ${e.fontWeight || '600'} ${e.fontSize || 24}px "${e.fontFamily || 'Montserrat'}"`; if ('letterSpacing' in mc) mc.letterSpacing = e.letterSpacing && e.letterSpacing !== 'normal' ? e.letterSpacing : '0px';
    if (typeof wrapPlain === 'function') return wrapPlain(mc, e.text, e.width);
    const out = []; String(e.text || '').split('\n').forEach(p => { let l = ''; p.split(/\s+/).forEach(w => { const t = l ? l + ' ' + w : w; if (mc.measureText(t).width <= e.width || !l) l = t; else { out.push(l); l = w; } }); out.push(l); }); return out;
  }
  async function exportPdf(opt) {
    opt = Object.assign({ print: true }, opt || {});   // print: 3 mm taşma payı (kenar uzatma) + kesim işaretleri + TrimBox/BleedBox
    return busy('Matbaa PDF’i hazırlanıyor (yazılar vektör, 3 mm taşma payı, kesim işaretleri)…', async () => {
      await loadScript('/lib/pdf-lib.min.js'); await loadScript('/lib/fontkit.umd.min.js');
      const PL = window.PDFLib, doc = await PL.PDFDocument.create(); doc.registerFontkit(window.fontkit);
      doc.setTitle(DOM.projectTitleInput ? DOM.projectTitleInput.value || 'Tasarım' : 'Tasarım'); doc.setAuthor('Mardin Artuklu Üniversitesi'); doc.setCreator('MAU Tasarım Stüdyosu');
      const cw = state.canvas.width, chh = state.canvas.height, px = state.exportPx || 0, k = px ? px / 300 * 72 / cw : 1.5, rs = Math.min(4, Math.max(2, px ? px / cw : 3));
      const pages = state.pages && state.pages.length ? state.pages.map((p, i) => i === state.pageIndex ? { els: state.elements, bg: state.canvas.background } : p) : [{ els: state.elements, bg: state.canvas.background }];
      const fcache = {}, font = async u => fcache[u] || (fcache[u] = fetch(u).then(r => { if (!r.ok) throw new Error('yazı tipi'); return r.arrayBuffer(); }).then(b => doc.embedFont(b, { subset: false })));
      let nVec = 0, nRas = 0;
      for (const pg of pages) {
        const vec = new Map();
        for (const e of pg.els) {
          if (e.type !== 'text' || e.hidden || !(e.text || '').trim() || (e.rotation || 0) % 360 || (e.fx && (e.fx.curve || e.fx.gr || e.fx.sh || e.fx.st)) || (e.html && /<[a-z]/i.test(e.html)) || e.textDecoration === 'underline') continue;
          const u = ttfFor(e); if (!u) continue; let f; try { f = await font(u); } catch (er) { continue; }
          const fk = f.embedder && f.embedder.font; if (fk && [...String(e.text)].some(ch => ch.trim() && !fk.hasGlyphForCodePoint(ch.codePointAt(0)))) continue;   // glifi olmayan yazı (ör. Arapça) zeminde kalır
          vec.set(e, { f, fk });
        }
        const bgc0 = await renderPoster(rs, { keep: true, elements: pg.els, bg: pg.bg, filter: el => !vec.has(el) });
        // taşma payı: tasarımın kenar pikselleri dışarı uzatılır (tasarım kaymaz/büyümez; vektör yazılarla birebir hizalı kalır)
        const BL = opt.print ? 8.504 : 0, MG = opt.print ? 28.35 : 0, O = BL + MG, bpx = Math.round(BL / k * (bgc0.width / cw));
        let bgc = bgc0;
        if (bpx > 0) { const W = bgc0.width, H = bgc0.height, c = document.createElement('canvas'); c.width = W + 2 * bpx; c.height = H + 2 * bpx; const x = c.getContext('2d');
          x.drawImage(bgc0, bpx, bpx);
          x.drawImage(bgc0, 0, 0, 1, H, 0, bpx, bpx, H); x.drawImage(bgc0, W - 1, 0, 1, H, W + bpx, bpx, bpx, H); x.drawImage(bgc0, 0, 0, W, 1, bpx, 0, W, bpx); x.drawImage(bgc0, 0, H - 1, W, 1, bpx, H + bpx, W, bpx);
          x.drawImage(bgc0, 0, 0, 1, 1, 0, 0, bpx, bpx); x.drawImage(bgc0, W - 1, 0, 1, 1, W + bpx, 0, bpx, bpx); x.drawImage(bgc0, 0, H - 1, 1, 1, 0, H + bpx, bpx, bpx); x.drawImage(bgc0, W - 1, H - 1, 1, 1, W + bpx, H + bpx, bpx, bpx);
          bgc = c; }
        const TW = cw * k, TH = chh * k, page = doc.addPage([TW + 2 * O, TH + 2 * O]);
        const jpg = await doc.embedJpg(await new Promise(r => bgc.toBlob(b => b.arrayBuffer().then(r), 'image/jpeg', 0.94)));
        page.drawImage(jpg, { x: MG, y: MG, width: TW + 2 * BL, height: TH + 2 * BL });
        if (opt.print) {
          page.setTrimBox(O, O, TW, TH); page.setBleedBox(MG, MG, TW + 2 * BL, TH + 2 * BL);
          const K = PL.rgb(0, 0, 0), L = 18, G = BL + 3;   // kesim işaretleri taşma payının dışında
          [[O, O, -1, -1], [O + TW, O, 1, -1], [O, O + TH, -1, 1], [O + TW, O + TH, 1, 1]].forEach(([x, y, dx, dy]) => {
            page.drawLine({ start: { x: x + dx * G, y }, end: { x: x + dx * (G + L), y }, thickness: 0.5, color: K });
            page.drawLine({ start: { x, y: y + dy * G }, end: { x, y: y + dy * (G + L) }, thickness: 0.5, color: K }); });
          try { const inf = await font('/fonts/inter-400.ttf'); page.drawText(`${(DOM.projectTitleInput && DOM.projectTitleInput.value) || 'Tasarım'} · kesim ${Math.round(TW / 72 * 25.4)}×${Math.round(TH / 72 * 25.4)} mm · taşma 3 mm · ${new Date().toLocaleDateString('tr-TR')}`, { x: O, y: 9, size: 6.5, font: inf, color: PL.rgb(0.3, 0.3, 0.3) }); } catch (er) { }
        }
        for (const [e, { f, fk }] of vec) {
          const fs = e.fontSize || 24, lh = fs * (e.lh || 1.2), L = lines(e), n = L.length, ls = parseFloat(e.letterSpacing) || 0;
          let y0 = e.y - ((n - 1) * lh) / 2; if (e.vAlign === 'flex-start') y0 = e.y - e.height / 2 + lh / 2; if (e.vAlign === 'flex-end') y0 = e.y + e.height / 2 - lh * (n - 0.5);
          const A = fk ? fk.ascent / fk.unitsPerEm : 0.9, D = fk ? Math.abs(fk.descent) / fk.unitsPerEm : 0.25, base = (A / (A + D) - 0.5) * fs;   // tuvaldeki "middle" taban çizgisi
          const hex = /^#[0-9a-f]{6}$/i.test(e.fill || '') ? e.fill : '#000000', col = PL.rgb(parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255);
          if (ls) page.pushOperators(PL.setCharacterSpacing(ls * k));
          L.forEach((t, i) => { if (!t) return; const w = f.widthOfTextAtSize(t, fs) + ls * Math.max(0, [...t].length - 1); const xl = e.textAlign === 'left' ? e.x - e.width / 2 : e.textAlign === 'right' ? e.x + e.width / 2 - w : e.x - w / 2;
            page.drawText(t, { x: O + xl * k, y: O + (chh - (y0 + i * lh + base)) * k, size: fs * k, font: f, color: col, opacity: e.opacity == null ? 1 : e.opacity }); });
          if (ls) page.pushOperators(PL.setCharacterSpacing(0));
          nVec++;
        }
        nRas += pg.els.filter(e => e.type === 'text' && !vec.has(e) && !e.hidden).length;
      }
      const bytes = await doc.save(), a = document.createElement('a'), name = (DOM.projectTitleInput && DOM.projectTitleInput.value || 'tasarim').replace(/[^\wçğıöşüÇĞİÖŞÜ -]+/g, '').trim().slice(0, 60) || 'tasarim';
      a.href = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' })); a.download = name + (opt.print ? ' (matbaa, kesim payli).pdf' : ' (vektor).pdf'); document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
      say(`✓ Matbaa PDF’i indirildi${opt.print ? ' (3 mm taşma payı + kesim işaretleri)' : ''}: ${nVec} yazı vektör (gömülü yazı tipi)${nRas ? ', ' + nRas + ' efektli/özel yazı yüksek çözünürlüklü görsel' : ''} · ${pages.length} sayfa`, 7000);
      window.__lastPdf = { bytes, nVec, nRas, pages: pages.length, print: opt.print };
    });
  }
  function hookExport() {
    const dd = document.getElementById('exportDropdown'), ref = document.getElementById('btnExportPDF'); if (!dd || !ref || document.getElementById('btnExportPDFVec')) return !!dd;
    const bt = document.createElement('button'); bt.id = 'btnExportPDFVec'; bt.className = ref.className;
    bt.innerHTML = '<span class="font-medium text-gray-700 dark:text-gray-200 group-hover:text-purple-600">🖨️ Matbaa PDF</span><span class="text-[11px] px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300">Vektör · kesim payı</span>';
    bt.title = 'Baskıya hazır PDF: yazılar vektör ve yazı tipleri gömülü, 3 mm taşma payı, kesim işaretleri';
    bt.addEventListener('click', () => { dd.classList.add('hidden'); exportPdf().catch(() => { }); }); ref.after(bt);
    // eski "Matbaa PDF" (tümü resim, gerilmiş taşma payı) tek seçenekte birleşti: eski düğmeler yenisini çalıştırır
    const old = () => { const o = document.getElementById('btnExportPrePressPDF'); if (o && !o.__mp) { o.__mp = 1; o.style.display = 'none'; } };
    old(); setTimeout(old, 1500); setTimeout(old, 5000);
    document.addEventListener('click', ev => { const o = ev.target.closest && ev.target.closest('#btnExportPrePressPDF, #btnMagicPrePress'); if (!o) return; ev.preventDefault(); ev.stopImmediatePropagation(); try { dd.classList.add('hidden'); } catch (er) { } exportPdf().catch(() => { }); }, true);
    return true;
  }
  if (!hookExport()) { let n = 0; const t = setInterval(() => { if (hookExport() || ++n > 60) clearInterval(t); }, 500); }

  /* ----- küçük modal ----- */
  function modal(html, wide) {
    const el = document.createElement('div'); el.className = 'mpro-ov'; el.innerHTML = `<div class="mpro${wide ? ' w' : ''}" role="dialog" aria-modal="true"><button type="button" class="mpro-xx" aria-label="Kapat">✕</button>${html}</div>`;
    document.body.appendChild(el); const close = () => { el.remove(); document.removeEventListener('keydown', kd, true); }, kd = ev => { if (ev.key === 'Escape') { ev.stopPropagation(); close(); } };
    document.addEventListener('keydown', kd, true); el.addEventListener('mousedown', ev => { if (ev.target === el) close(); }); el.querySelector('.mpro-xx').onclick = close; return { el, close };
  }
  const css = document.createElement('style'); css.id = 'madiProCss';
  css.textContent = `.mpro-ov{position:fixed;inset:0;z-index:9600;display:grid;place-items:center;background:#000a;backdrop-filter:blur(3px)}
.mpro{position:relative;width:min(560px,calc(100vw - 24px));max-height:calc(100vh - 24px);overflow:auto;padding:20px;border-radius:16px;background:#121214;border:1px solid #27272a;color:#fafafa;font:13.5px Inter,system-ui,sans-serif}.mpro.w{width:min(820px,calc(100vw - 24px))}
.mpro h3{margin:0 0 6px;font-size:17px}.mpro-d{margin:0 0 14px;color:#a1a1aa;font-size:12.5px;line-height:1.5}.mpro-xx{position:absolute;right:12px;top:12px;width:32px;height:32px;border-radius:9px;border:1px solid #3f3f46;background:#18181b;color:#fafafa;cursor:pointer}
.mpro-fp{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.mpro-fp button{min-width:0;display:flex;flex-direction:column;gap:4px;text-align:left;padding:12px;border-radius:12px;border:1px solid #27272a;background:#18181b;color:#fafafa;cursor:pointer}.mpro-fp button:hover{border-color:#8f1860}
.mpro-fp span{font-size:20px;line-height:1.15;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.mpro-fp small{font-size:12px;color:#d4d4d8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.mpro-fp em{font-style:normal;font-size:11px;color:#a1a1aa;margin-top:4px}
.mpro-er{position:relative;display:grid;place-items:center;background:#0a0a0b;border-radius:10px;padding:8px;margin-bottom:10px}.mpro-er canvas{grid-area:1/1;max-width:100%;border-radius:6px}.mpro-er [data-o]{cursor:crosshair;touch-action:none}
.mpro-row{display:flex;align-items:center;gap:12px;margin-bottom:10px}.mpro-row label{display:flex;align-items:center;gap:8px;font-size:12px;color:#a1a1aa}.mpro-row input[type=range]{accent-color:#8f1860}
.mpro-row button,.mpro-f button{height:34px;padding:0 14px;border-radius:9px;border:1px solid #3f3f46;background:#18181b;color:#fafafa;font:600 12.5px Inter,system-ui,sans-serif;cursor:pointer}
.mpro-l{display:flex;flex-direction:column;gap:5px;font-size:12px;color:#a1a1aa;margin-bottom:12px}.mpro-l i{font-style:normal;color:#71717a}.mpro-l input{height:36px;border-radius:9px;border:1px solid #3f3f46;background:#0f0f11;color:#fafafa;padding:0 10px;font:13px Inter,system-ui,sans-serif}
.mpro-f{display:flex;justify-content:flex-end;gap:8px}.mpro-f button.p{background:#8f1860;border-color:#8f1860}.mpro-f button:disabled{opacity:.6;cursor:progress}
@media (max-width:560px){.mpro-fp{grid-template-columns:1fr}}`;
  document.head.appendChild(css);
  window.madiPro = { removeBg, upscale, smartCrop, smartCropAll, paletteFromPhoto, fixContrast, fontPairDialog, styledQr, eraseDialog, exportPdf, PAIRS, ttfFor, lines };
})();
