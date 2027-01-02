/* ===================== MAU Tasarım Stüdyosu · İstemle düzenle (yapay zekâ) =====================
   Editörde açık tasarıma doğal dille talimat verilir ("başlığı büyüt", "rengi laciverte çevir",
   "tarihi 15 Mart yap", "fotoğrafı gece Mardin yap"). Metin modeli katman listesini okur ve kesin
   düzenleme işlemleri döndürür (POST /api/ai/edit); istemci her işlemi yeniden doğrular, tek adımda
   uygular ve geri alınabilir kaydeder. Kapatmak için: localStorage.madiAiEdit = '0' */
(function () {
  'use strict';
  if (window.madiAiEdit) return;
  try { if (localStorage.getItem('madiAiEdit') === '0') return; } catch (e) { }
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const HM = () => window.__madiHome || {};
  const api = (m, u, b) => HM().api ? HM().api(m, u, b) : Promise.reject(new Error('Sunucuya bağlı değil'));
  const say = (m, ms) => { try { toast(m, ms); } catch (e) { console.log(m); } };
  const HEX = /^#[0-9a-f]{6}$/i;
  const EX = ['Başlığı büyüt ve kalınlaştır', 'Renkleri laciverte çevir', 'Tarihi 15 Mart 2027 yap', 'Daha sade ve ferah yap', 'Tüm yazıları ortala', 'Fotoğrafı gün batımında Mardin yap'];

  /* katmanların yapay zekâ için özeti (metinler kısaltılır, görseller gönderilmez) */
  const r1 = v => Math.round(v * 10) / 10;
  function layers() {
    return state.elements.filter(e => !e.hidden).slice(0, 90).map(e => {
      const o = { id: e.id, t: e.type === 'svglayer' ? 'sekil' : e.type === 'photo' || e.type === 'image' ? 'fotograf' : e.type, ad: e.name || undefined, x: r1(e.x), y: r1(e.y), w: r1(e.width), h: r1(e.height) };
      if (e.type === 'text') Object.assign(o, { text: String(e.text || '').slice(0, 240), fontSize: e.fontSize, fontFamily: e.fontFamily, fontWeight: e.fontWeight, fill: e.fill, textAlign: e.textAlign });
      if (e.type === 'shape') Object.assign(o, { sekil: e.shape, fill: e.fill, stroke: e.stroke });
      if (e.type === 'svglayer') { const cs = [...new Set((String(mk(e)).match(/#[0-9a-f]{6}\b/gi) || []).map(x => x.toLowerCase()))].slice(0, 5); if (cs.length) o.renkler = cs; }
      if (e.opacity != null && e.opacity !== 1) o.opacity = e.opacity; if (e.rotation) o.rotation = e.rotation; if (e.locked) o.kilitli = true;
      return o;
    });
  }

  const mk = e => e.markup || (typeof LAYER_STORE !== 'undefined' && LAYER_STORE[e.ref]) || '';
  /* metin yüksekliğini içeriğe göre yeniden hesaplar (üst kenar sabit kalır) */
  const mc = document.createElement('canvas').getContext('2d');
  function refit(e) {
    const fs = e.fontSize || 24, lh = e.lh || 1.2; mc.font = `${e.fontStyle === 'italic' ? 'italic ' : ''}${e.fontWeight || 400} ${fs}px "${e.fontFamily || 'Montserrat'}"`;
    const ls = parseFloat(e.letterSpacing) || 0, meas = s => mc.measureText(s).width + ls * Math.max(0, s.length - 1); let n = 0;
    String(e.text || '').split('\n').forEach(par => { const ws = par.split(/\s+/).filter(Boolean); if (!ws.length) { n++; return; } let line = ''; ws.forEach(w => { const t = line ? line + ' ' + w : w; if (meas(t) <= e.width || !line) line = t; else { n++; line = w; } }); n++; });
    const h = Math.ceil(n * fs * lh + fs * 0.12), top = e.y - e.height / 2; e.height = h; e.y = top + h / 2;
  }
  const clampIn = e => { const W = state.canvas.width, H = state.canvas.height; if (e.width > W) e.width = W; e.x = Math.max(e.width / 2 - W * 0.02, Math.min(W * 1.02 - e.width / 2, e.x)); e.y = Math.max(-e.height / 2 + 4, Math.min(H + e.height / 2 - 4, e.y)); };

  async function apply(ops, onPhoto, prompt) {
    const P = String(prompt || '').toLocaleLowerCase('tr-TR'), bgOnly = /zemin|arka ?plan|\bfon\b/.test(P) && !/yazı|metin|vurgu|tüm|bütün|hepsi|her şey|palet/.test(P), textOk = /yazı|metin|başlık|font|harf/.test(P);
    const byId = id => state.elements.find(e => e.id === id); let n = 0; const photos = [], fonts = new Set();
    for (const o of ops) {
      if (o.op === 'set') { const e = byId(o.id); if (!e || e.locked) continue; const p = o.props || {};
        const textish = e.type === 'text'; const keys = textish ? ['text', 'fontSize', 'fontFamily', 'fontWeight', 'fontStyle', 'fill', 'textAlign', 'x', 'y', 'width', 'height', 'opacity', 'rotation', 'lh'] : ['x', 'y', 'width', 'height', 'opacity', 'rotation'].concat(e.type === 'shape' ? ['fill'] : []);
        const W = state.canvas.width, H = state.canvas.height;
        keys.forEach(k => { if (p[k] === undefined) return; if (k === 'fill' && !HEX.test(p[k])) return; if (k === 'x' && (p.x < 0 || p.x > W)) return; if (k === 'y' && (p.y < 0 || p.y > H)) return; e[k] = p[k]; });
        if (textish && p.letterSpacing !== undefined) e.letterSpacing = (+p.letterSpacing || 0) + 'px';
        if (textish && p.fontFamily) fonts.add(`${e.fontWeight || 400} 20px "${e.fontFamily}"`);
        if (textish && (p.text !== undefined || p.fontSize !== undefined || p.fontFamily || p.fontWeight || p.width !== undefined || p.lh !== undefined || p.letterSpacing !== undefined) && p.height === undefined) e.__refit = 1;
        if (e.type === 'photo' && (p.width !== undefined || p.height !== undefined)) e.ar = e.width / e.height;
        clampIn(e); n++; }
      else if (o.op === 'recolor') { const f = o.from.toLowerCase(), t = o.to, re = new RegExp(f, 'gi'), Wc = state.canvas.width, Hc = state.canvas.height;
        // kapsam: yalnız zemin istendiyse büyük zemin katmanları; yazı rengi ancak istekte yazı geçiyorsa değişir
        const list = o.id ? [byId(o.id)].filter(Boolean) : state.elements.filter(e => (e.type !== 'text' || textOk) && (!bgOnly || (e.type !== 'text' && (e.width * e.height >= Wc * Hc * 0.2 || /zemin|panel|örtü|bant|arka/i.test(e.name || '')))));
        list.forEach(e => { let hit = 0; ['fill', 'stroke', 'borderColor'].forEach(k => { if (typeof e[k] === 'string' && e[k].toLowerCase() === f) { e[k] = t; hit = 1; } }); const src = e.type === 'svglayer' ? mk(e) : ''; if (src && re.test(src)) { re.lastIndex = 0; e.markup = src.replace(re, t); e.ref = 'X_ai_' + Math.random().toString(36).slice(2, 11); hit = 1; } re.lastIndex = 0; if (hit) n++; });
        if (!o.id && typeof state.canvas.background === 'string' && new RegExp(f, 'i').test(state.canvas.background)) { state.canvas.background = state.canvas.background.replace(new RegExp(f, 'gi'), t); n++; } }
      else if (o.op === 'bg') { state.canvas.background = o.value; n++; }
      else if (o.op === 'delete') { const i = state.elements.findIndex(e => e.id === o.id); if (i >= 0 && !state.elements[i].locked) { state.elements.splice(i, 1); n++; } }
      else if (o.op === 'front' || o.op === 'back') { const i = state.elements.findIndex(e => e.id === o.id); if (i >= 0) { const [e] = state.elements.splice(i, 1); if (o.op === 'front') state.elements.push(e); else state.elements.unshift(e); n++; } }
      else if (o.op === 'add') { const p = o.props; const e = { id: 'el_' + Math.random().toString(36).slice(2, 11), type: 'text', name: 'Yapay zekâ metni', text: p.text, x: p.x != null ? p.x : state.canvas.width / 2, y: p.y != null ? p.y : state.canvas.height / 2, width: Math.min(state.canvas.width * 0.9, p.width || state.canvas.width * 0.8), height: 40, rotation: 0, opacity: 1, fontSize: p.fontSize || 24, fontFamily: p.fontFamily || 'Montserrat', fontWeight: p.fontWeight || '600', fontStyle: p.fontStyle || 'normal', fill: HEX.test(p.fill || '') ? p.fill : '#ffffff', textAlign: p.textAlign || 'center', vAlign: 'flex-start', lh: p.lh || 1.2, letterSpacing: 'normal' };
        e.__refit = 1; e.__new = 1; clampIn(e); state.elements.push(e); fonts.add(`${e.fontWeight} 20px "${e.fontFamily}"`); n++; }
      else if (o.op === 'photo') { const e = byId(o.id); if (e && (e.type === 'photo' || e.type === 'image')) photos.push([e, o.prompt]); }
    }
    try { await Promise.all([...fonts].map(f => document.fonts.load(f))); } catch (er) { }
    const fix = state.elements.filter(e => e.__refit); fix.forEach(e => { delete e.__refit; e.__ob = e.y + e.height / 2; e.__top = e.y - e.height / 2; });
    const ys = new Map(state.elements.map(e => [e, e.y]));
    const Wc = state.canvas.width, Hc = state.canvas.height, movable = () => state.elements.filter(e => !e.locked && e.width * e.height < Wc * Hc * 0.5), lim = Math.max(Hc - 6, ...movable().map(e => e.y + e.height / 2));
    for (let k = 0; k < 14; k++) {   // büyüt → alttakileri it → taşarsa büyüyen yazıyı %5 küçültüp yeniden dene
      state.elements.forEach(e => { e.y = ys.get(e) != null ? ys.get(e) : e.y; });
      const grown = [], placed = new Set(); fix.forEach(e => { e.y = e.__top + e.height / 2; refit(e); clampIn(e);
        if (e.__new) {   // yeni öğe bir şeyin üstüne düştüyse onun altına yerleş; alttakiler reflow ile iner
          for (let z = 0; z < 8; z++) { const hit = movable().filter(o => o !== e && (!o.__new || placed.has(o)) && o.x + o.width / 2 > e.x - e.width / 2 && o.x - o.width / 2 < e.x + e.width / 2 && o.y - o.height / 2 < e.y + e.height / 2 - 0.5 && o.y + o.height / 2 > e.y - e.height / 2 + 0.5 && (z === 0 || placed.has(o)));
            if (!hit.length) break; e.y = Math.max(...hit.map(o => o.y + o.height / 2)) + 6 + e.height / 2; }
          placed.add(e); grown.push([e, e.y - e.height / 2, e.height]); return; }
        const d = e.y + e.height / 2 - e.__ob; if (d > 1) grown.push([e, e.__ob, d]); });
      const clash = reflow(grown);
      const over = Math.max(0, ...movable().map(e => e.y + e.height / 2 - lim));
      const shr = grown.filter(([e]) => !e.__new); if ((over <= 0 && !clash) || !shr.length) break; shr.forEach(([e]) => { e.fontSize = Math.round(e.fontSize * 0.95 * 10) / 10; });
    }
    fix.forEach(e => { delete e.__ob; delete e.__top; delete e.__new; });
    redraw();
    if (photos.length && onPhoto) { for (const [e, pr] of photos.slice(0, 2)) { try { onPhoto('Yeni fotoğraf üretiliyor…'); const ar = e.width / e.height, asp = ar > 1.5 ? '16:9' : ar > 1.15 ? '4:3' : ar < 0.62 ? '9:16' : ar < 0.85 ? '4:5' : '1:1'; const r = await api('POST', '/ai/image', { prompt: pr, aspect: asp, smart: true, brand: false, style: 'foto' }); e.src = r.src; e.zoom = 1; e.offX = 0; e.offY = 0; n++; redraw(); } catch (er) { say('Fotoğraf üretilemedi: ' + er.message, 5000); } } }
    return n;
  }
  /* büyüyen yazının altındaki öğeleri aşağı iter (kilitli zeminler ve onu kapsayan büyük paneller yerinde kalır) */
  function reflow(grown) {   // yalnızca gerçekten çakışan öğeler, çakışma kadar iner; alt kenara yaslı öğeler (imza, kurum adı) sabit kalır
    const W = state.canvas.width, H = state.canvas.height, top = e => e.y - e.height / 2, bot = e => e.y + e.height / 2;
    const free = state.elements.filter(e => !e.locked && e.width * e.height < W * H * 0.5), anch = e => bot(e) > H - 44 && e.height < 60;
    let conflict = false;
    grown.forEach(([g]) => { const q = [g], seen = new Set([g]);
      while (q.length) { const a = q.shift(), al = a.x - a.width / 2, ar = a.x + a.width / 2;
        free.forEach(e => { if (seen.has(e)) return; const l = e.x - e.width / 2, r = e.x + e.width / 2; if (r <= al || l >= ar) return; if (a.__new ? (e.__new || e.y < top(a)) : top(e) < top(a) + 2) return;
          const need = bot(a) + 6 - top(e); if (need <= 0) return; if (anch(e)) { conflict = true; return; }
          // iç içe öğeler (hap zemini + yazısı, kutu + içeriği) birlikte kayar
          const inn = (x, y) => x.x - x.width / 2 >= y.x - y.width / 2 - 2 && x.x + x.width / 2 <= y.x + y.width / 2 + 2 && top(x) >= top(y) - 2 && bot(x) <= bot(y) + 2;
          const grp = [e].concat(free.filter(c => c !== e && !seen.has(c) && c !== a && (inn(c, e) || inn(e, c))));
          grp.forEach(c => { c.y += need; seen.add(c); q.push(c); }); }); } });
    return conflict;
  }
  function redraw() {
    DOM.posterCanvas.style.background = state.canvas.background;
    try { renderAllElements(); } catch (e) { } try { renderLayersList(); } catch (e) { }
  }
  /* geçmiş: yapay zekânın yaptığı her şey TEK adım olur; "Geri al" tam olarak önceki hâle döner */
  const snap = () => JSON.stringify({ background: state.canvas.background, elements: state.elements, cw: state.canvas.width, ch: state.canvas.height, px: state.exportPx || null });
  function begin() { if (state.history[state.historyIndex] !== snap()) { try { recordState(); } catch (e) { } } return state.historyIndex; }
  function finish(base) { state.history = state.history.slice(0, base + 1); state.history.push(snap()); state.historyIndex = base + 1; try { DOM.btnUndo.disabled = false; DOM.btnRedo.disabled = true; } catch (e) { } }
  function undoTo(base) { if (state.history[base]) { state.historyIndex = base + 1; try { undo(); } catch (e) { } } }

  /* ----- istem çubuğu ----- */
  /* ----- bağlama göre öneriler: tasarımda ne var, ne eksik, ne seçili ----- */
  const RX = { event: /söyleşi|seminer|panel|konferans|sempozyum|kongre|atölye|çalıştay|webinar|eğitim|toplantı|tören|konser|gösterim|yarışma/i,
    date: /\b\d{1,2}\s*(ocak|şubat|mart|nisan|mayıs|haziran|temmuz|ağustos|eylül|ekim|kasım|aralık)|\b\d{1,2}[./]\d{1,2}[./]\d{2,4}/i, speaker: /\b(prof\.|doç\.|dr\.|öğr\.|arş\.|konuşmacı)/i };
  function context() {
    const els = state.elements, W = state.canvas.width, H = state.canvas.height, tx = els.filter(e => e.type === 'text').map(e => String(e.text || '')).join(' \n ');
    const photos = els.filter(e => (e.type === 'photo' || e.type === 'image') && !/logo/i.test(e.name || '') && !/^logo_/.test(e.id)).sort((a, b) => b.width * b.height - a.width * a.height);
    const lo = tx.toLocaleLowerCase('tr-TR');
    return { W, H, tx, event: RX.event.test(lo), date: RX.date.test(lo), speaker: RX.speaker.test(lo), qr: els.some(e => e.type === 'qr' || e.qr), logo: els.some(e => /logo/i.test(e.name || '') || /^logo_/.test(e.id)), photo: photos[0] || null, notes: (state.notes || []).length, title: (els.filter(e => e.type === 'text').sort((a, b) => b.fontSize - a.fontSize)[0] || {}).text || '' };
  }
  const F = (k, label, ph, v) => ({ k, label, ph, v });
  const MP = () => window.madiPro || null;
  function suggestions(sel) {
    const c = context(), L = [];
    if (sel && sel.type === 'text') {
      L.push({ i: '✂️', t: 'Kısalt', run: 'Seçili metni anlamını koruyarak kısalt' }, { i: '⚡', t: 'Daha çarpıcı yaz', run: 'Seçili metni daha çarpıcı ve akılda kalıcı yeniden yaz, uzunluğu koru' },
        { i: '🔠', t: 'Büyüt ve kalınlaştır', run: 'Seçili metni belirgin biçimde büyüt ve kalınlaştır' }, { i: '🌐', t: 'İngilizceye çevir', run: 'Seçili metni doğal İngilizceye çevir' },
        { i: '〰️', t: 'Metni kavisli yap', form: [F('k', 'Kavis (−100 aşağı … 100 yukarı)', 'örn. 40', '40')], act: v => { const k = Math.max(-100, Math.min(100, parseInt(v.k, 10) || 0)); sel.fx = Object.assign({}, sel.fx || {}, { curve: k }); commit(k ? 'Metin kavislendi (' + k + ')' : 'Kavis kaldırıldı'); } },
        { i: '🎨', t: 'Rengini değiştir', form: [F('c', 'Hangi renk?', 'örn. altın sarısı, MAÜ bordo')], run: v => 'Seçili metnin rengini ' + v.c + ' yap; zeminde okunur kalsın' });
    } else if (sel && (sel.type === 'photo' || sel.type === 'image')) {
      L.push({ i: '🖼️', t: 'Fotoğrafı yapay zekâyla değiştir', form: [F('p', 'Yeni fotoğrafta ne olsun?', 'örn. gün batımında Mardin taş evleri', '')], act: v => photoSwap(sel, v.p) },
        { i: '⭕', t: 'Yuvarlak kırp', act: () => { const s = Math.min(sel.width, sel.height); Object.assign(sel, { shape: 'circle', width: s, height: s, ar: 1 }); commit('Fotoğraf yuvarlak kırpıldı'); } },
        { i: '🔲', t: 'Köşeleri yuvarlat', act: () => { sel.shape = 'rounded'; commit('Köşeler yuvarlatıldı'); } });
      if (MP()) L.push({ i: '✂️', t: 'Arka planı kaldır', act: () => MP().removeBg(sel).catch(() => { }) }, { i: '🪄', t: 'Nesne sil (fırçayla)', act: () => MP().eraseDialog(sel) },
        { i: '🎯', t: 'Akıllı kırp', act: () => MP().smartCrop(sel).catch(() => { }) }, { i: '🔎', t: 'Yapay zekâyla büyüt (netleştir)', act: () => MP().upscale(sel).catch(() => { }) },
        { i: '🎨', t: 'Renkleri bu fotoğrafa uyarla', act: () => MP().paletteFromPhoto(sel).catch(() => { }) });
    } else if (sel && (sel.type === 'svglayer' || sel.type === 'shape')) {
      L.push({ i: '🎨', t: 'Rengini değiştir', form: [F('c', 'Hangi renk?', 'örn. lacivert, altın')], run: v => 'Seçili şeklin rengini ' + v.c + ' yap' });
    }
    const mark = g => L.forEach(x => { if (!x.g) x.g = g; }); mark('sel');   // gruplar: seçili öğe · tasarıma ekle · düzenle ve iyileştir
    if (c.event || c.speaker) L.push({ i: '🎤', t: c.speaker ? 'Konuşmacı ekle' : 'Konuşmacı ekle', form: [F('n', 'Ad soyad (unvanıyla)', 'örn. Prof. Dr. Ayşe Demir'), F('r', 'Birim / görev (isteğe bağlı)', 'örn. Tarih Bölümü')], run: v => 'Tasarıma konuşmacı bilgisini ekle: "' + v.n + '"' + (v.r ? ', altında küçük yazıyla "' + v.r + '"' : '') + '. Mevcut konuşmacı satırı varsa onun altına aynı stilde ekle; yoksa başlığın altına uygun boyutta yerleştir. Diğer öğelerle çakıştırma.' });
    if (c.photo) L.push({ i: '🖼️', t: 'Arka plan fotoğrafını değiştir', form: [F('p', 'Yeni fotoğrafta ne olsun?', 'örn. kampüste öğrenciler, gün batımı', '')], act: v => photoSwap(c.photo, v.p) });
    else L.push({ i: '🖼️', t: 'Fotoğraf ekle', act: () => { try { addPhoto('rect'); say('Fotoğraf çerçevesi eklendi: içine görsel sürükleyin ya da seçip “Fotoğrafı yapay zekâyla değiştir”i kullanın', 6000); } catch (e) { } } });
    L.push({ i: '✏️', t: 'Metin ekle', form: [F('x', 'Eklenecek metin', 'örn. Katılım ücretsizdir')], run: v => 'Şu metni tasarıma uygun yere, mevcut stile uyumlu ve okunur biçimde ekle: "' + v.x + '". Diğer öğelerle çakıştırma.' });
    if (!c.date && (c.event || c.speaker)) L.push({ i: '📅', t: 'Tarih, saat ve yer ekle', form: [F('d', 'Tarih', 'örn. 14 Mart 2027'), F('s', 'Saat', 'örn. 14.00'), F('y', 'Yer', 'örn. Kongre Merkezi')], run: v => 'Tasarıma etkinlik bilgisi ekle (ekle): ' + [v.d && 'tarih ' + v.d, v.s && 'saat ' + v.s, v.y && 'yer ' + v.y].filter(Boolean).join(', ') + '. Başlığın altına, okunur ve düzenli yerleştir.' });
    if (!c.qr) L.push({ i: '🔳', t: c.event ? 'Kayıt için QR ekle' : 'QR kod ekle', form: [F('u', 'Bağlantı', 'örn. kayit.artuklu.edu.tr', 'https://www.artuklu.edu.tr')], act: v => MP() ? MP().styledQr(v.u).catch(() => qr(v.u)) : qr(v.u) });
    if (!c.logo) L.push({ i: '🏛️', t: 'MAÜ logosunu ekle', act: () => logo() });
    L.push({ i: '📝', t: 'Not ekle', form: [F('n', 'Not (ekip için, tasarımda görünmez)', 'örn. Tarih kesinleşince güncellenecek')], act: v => note(v.n) });
    mark('ekle');
    if (MP()) { if (c.photo) L.push({ i: '🎨', t: 'Renkleri fotoğrafa uyarla', act: () => MP().paletteFromPhoto().catch(() => { }) });
      L.push({ i: '👁️', t: 'Okunurluğu düzelt (kontrast)', act: () => MP().fixContrast().catch(() => { }) }, { i: '🔤', t: 'Yazı tipi eşleştir', act: () => MP().fontPairDialog() });
      if (c.photo) L.push({ i: '🎯', t: 'Fotoğrafları akıllı kırp', act: () => MP().smartCropAll().catch(() => { }) }); }
    L.push({ i: '🔍', t: 'Tasarımı değerlendir', act: () => { const b = document.getElementById('v3Crit'); if (b) b.click(); else if (window.madiPlus && madiPlus.critiqueDialog) madiPlus.critiqueDialog(); } });
    mark('arac');
    return L;
  }
  /* yerel (yapay zekâsız) eylemler */
  function commit(msg) { try { recordState(); } catch (e) { } try { renderAllElements(); renderLayersList(); } catch (e) { } if (msg) say(msg); }
  function qr(u) {
    u = String(u || '').trim(); if (!u) return; if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
    addQr(u); const e = state.elements[state.elements.length - 1], s = Math.round(Math.min(state.canvas.width, state.canvas.height) * 0.2);
    Object.assign(e, { width: s, height: s, x: state.canvas.width - s / 2 - Math.round(state.canvas.width * 0.06), y: state.canvas.height - s / 2 - Math.round(state.canvas.height * 0.1) });
    commit('QR kod sağ alta eklendi; sürükleyerek yerini değiştirebilirsiniz');
  }
  function logo() { const b = document.getElementById('mkuBtn'); if (!b) return say('Kurum menüsü bulunamadı'); b.click(); setTimeout(() => { const x = document.querySelector('.mku-pop [data-a="logo"], .mku-menu [data-a="logo"]'); if (x) x.click(); else say('Kurum logosu menüden eklenemedi'); }, 120); }
  function note(n) { n = String(n || '').trim(); if (!n) return; const W = state.canvas.width, H = state.canvas.height; state.notes = state.notes || []; state.notes.push({ id: 'n' + Date.now(), x: W - 30, y: 30, text: n, author: (function () { try { return localStorage.getItem('afisAuthor') || 'Ben'; } catch (e) { return 'Ben'; } })(), t: Date.now(), done: false }); commit('Not eklendi (Yorumlar bölümünde görünür, tasarıma basılmaz)'); }
  async function photoSwap(e, pr) {
    pr = String(pr || '').trim() || ('Cinematic photo for: ' + context().title); if (!e) return;
    outMsg('<i class="aie-sp"></i> FLUX.2 yeni fotoğrafı üretiyor…', 'busy');
    const base = begin(); lastUndo = base;
    try { await apply([{ op: 'photo', id: e.id, prompt: pr }], m => outMsg('<i class="aie-sp"></i> ' + esc(m), 'busy')); finish(base); outMsg('✓ Fotoğraf değiştirildi <button type="button" data-undo>Geri al</button>', 'ok'); }
    catch (er) { outMsg('⚠️ ' + esc(er.message), 'w'); }
  }
  let outMsg = () => { };

  /* ----- istem çubuğu ----- */
  let bar = null, busy = false, lastUndo = null, selNow = null, sugFor = '', aiSug = null;
  function mount() {
    if (bar || !document.getElementById('posterCanvas')) return;
    bar = document.createElement('div'); bar.id = 'aiEditBar'; bar.className = 'aie';
    bar.innerHTML = `<form class="aie-f" autocomplete="off"><span class="aie-i" aria-hidden="true">✨</span><input data-p maxlength="800" placeholder="Yapay zekâ ile düzenle: ne değişsin?" aria-label="Yapay zekâ ile düzenle: isteğinizi yazın"><button type="button" class="aie-sb" data-sug aria-label="Öneriler" title="Öneriler">💡<span>Öneriler</span></button><button type="submit" data-go aria-label="Uygula">Uygula</button></form>
      <div class="aie-x" data-x hidden></div><div class="aie-s" data-s role="menu" aria-label="Öneriler"></div><div class="aie-m" data-m hidden></div>`;
    document.body.appendChild(bar);
    const inp = bar.querySelector('[data-p]'), out = bar.querySelector('[data-x]'), sg = bar.querySelector('[data-s]'), mf = bar.querySelector('[data-m]');
    outMsg = (h, k) => { out.hidden = false; out.className = 'aie-x' + (k === 'w' ? ' w' : ''); out.innerHTML = h; bar.classList.add('done'); clearTimeout(out.__t); if (k === 'ok') out.__t = setTimeout(() => { if (!bar.matches(':hover')) out.hidden = true; }, 12000); };
    let list = [];
    const render = () => {
      const sel = selNow ? state.elements.find(e => e.id === selNow) : null; list = suggestions(sel); sugFor = (sel ? sel.id : '') + ':' + state.elements.length;
      const head = sel ? `<div class="aie-h">${sel.type === 'text' ? 'Seçili yazı için' : sel.type === 'photo' || sel.type === 'image' ? 'Seçili fotoğraf için' : 'Seçili öğe için'}</div>` : '<div class="aie-h">Bu tasarım için öneriler</div>';
      const GH = { ekle: 'Tasarıma ekle', arac: 'Düzenle ve iyileştir' }; let lastG = sel ? 'sel' : '';
      sg.innerHTML = (sel ? head : '') + list.map((s, i) => { let h = ''; if (s.g !== lastG) { lastG = s.g; if (GH[s.g]) h = `<div class="aie-h aie-g">${GH[s.g]}</div>`; } return h + `<button type="button" data-si="${i}" role="menuitem"><span aria-hidden="true">${s.i}</span>${esc(s.t)}</button>`; }).join('') +
        `<button type="button" class="ai" data-ais role="menuitem"><span aria-hidden="true">✨</span>Yapay zekâ önersin</button>` + (aiSug && aiSug.for === sugFor ? aiSug.list.map((s, i) => `<button type="button" class="ai2" data-ai2="${i}" title="${esc(s.why)}"><span aria-hidden="true">✨</span>${esc(s.label)}</button>`).join('') : '');
    };
    const openSug = () => { bar.classList.add('open'); bar.classList.remove('done'); mf.hidden = true; render(); };
    bar.addEventListener('pointerdown', () => { if (!bar.classList.contains('open')) { try { const s = getSelectedElement(); selNow = s ? s.id : null; } catch (e) { } } }, true);
    inp.addEventListener('focus', openSug); inp.addEventListener('input', () => { bar.classList.remove('done'); });
    document.addEventListener('mousedown', e => { if (bar && !bar.contains(e.target) && !busy && !inp.value.trim() && mf.hidden) bar.classList.remove('open'); });
    inp.addEventListener('keydown', e => { if (e.key === 'Escape') { inp.blur(); bar.classList.remove('open'); } e.stopPropagation(); });
    const showForm = s => {
      mf.hidden = false; sg.classList.add('hid');
      mf.innerHTML = `<b>${s.i} ${esc(s.t)}</b>${s.form.map(f => `<label>${esc(f.label)}<input data-fk="${f.k}" placeholder="${esc(f.ph)}" value="${esc(f.v || '')}"></label>`).join('')}<div class="aie-mb"><button type="button" data-mx>Vazgeç</button><button type="button" class="p" data-mok>Uygula</button></div>`;
      const first = mf.querySelector('input'); first && first.focus(); mf.__s = s;
      mf.querySelectorAll('input').forEach(x => x.addEventListener('keydown', ev => { ev.stopPropagation(); if (ev.key === 'Enter') { ev.preventDefault(); mf.querySelector('[data-mok]').click(); } if (ev.key === 'Escape') mf.querySelector('[data-mx]').click(); }));
    };
    const exec = async (s, v) => {
      mf.hidden = true; sg.classList.remove('hid'); bar.classList.remove('open');
      if (s.act) { try { await s.act(v || {}); } catch (er) { say(er.message, 5000); } selNow = null; return; }
      const pr = typeof s.run === 'function' ? s.run(v || {}) : s.run; return run(pr, s.t);
    };
    bar.addEventListener('click', async e => {
      const si = e.target.closest('[data-si]'); if (si) { const s = list[+si.dataset.si]; if (!s) return; if (s.form) showForm(s); else exec(s); return; }
      if (e.target.closest('[data-sug]')) { if (bar.classList.contains('open') && mf.hidden) bar.classList.remove('open'); else openSug(); return; }
      if (e.target.closest('[data-mx]')) { mf.hidden = true; sg.classList.remove('hid'); return; }
      if (e.target.closest('[data-mok]')) { const s = mf.__s, v = {}; mf.querySelectorAll('[data-fk]').forEach(x => { v[x.dataset.fk] = x.value.trim(); }); const need = s.form[0]; if (!v[need.k] && !need.v && !/photo|fotoğraf/i.test(s.t)) { mf.querySelector('input').focus(); return; } exec(s, v); return; }
      if (e.target.closest('[data-ais]')) { const b = e.target.closest('[data-ais]'); b.disabled = true; b.innerHTML = '<i class="aie-sp"></i> Tasarım inceleniyor…'; let err = ''; try { const r = await api('POST', '/ai/suggest', { w: state.canvas.width, h: state.canvas.height, els: layers() }); aiSug = { for: sugFor, list: r.list }; } catch (er) { err = er.message; } render(); if (err) { const x = sg.querySelector('[data-ais]'); if (x) x.innerHTML = '<span aria-hidden="true">⚠️</span>' + esc(err) + ' — tekrar dene'; } return; }
      const a2 = e.target.closest('[data-ai2]'); if (a2 && aiSug) { const s = aiSug.list[+a2.dataset.ai2]; if (s) { bar.classList.remove('open'); run(s.prompt, s.label); } return; }
      const u = e.target.closest('[data-undo]'); if (u && lastUndo != null) { undoTo(lastUndo); lastUndo = null; say('Yapay zekâ değişikliği geri alındı'); out.hidden = true; }
    });
    async function run(pr, label) {
      if (!pr || busy) return; busy = true; bar.classList.add('busy'); bar.querySelector('[data-go]').textContent = 'Düzenleniyor…'; outMsg('<i class="aie-sp"></i> Yapay zekâ ' + (label ? '“' + esc(label) + '” için ' : '') + 'tasarımı inceliyor…', 'busy');
      try {
        let sel = null; try { sel = getSelectedElement() || (selNow && state.elements.find(e => e.id === selNow)) || null; } catch (e) { }
        const r = await api('POST', '/ai/edit', { prompt: pr, w: state.canvas.width, h: state.canvas.height, bg: typeof state.canvas.background === 'string' ? state.canvas.background : '', els: layers(), sel: sel ? sel.id : '' });
        if (!r.ops.length) outMsg(esc(r.note || 'Bu istek için değiştirilecek bir şey bulunamadı. Farklı ifade etmeyi deneyin.'), 'w');
        else {
          try { deselect(); } catch (er) { }
          const base = begin(); lastUndo = base;
          const n = await apply(r.ops, m => outMsg('<i class="aie-sp"></i> ' + esc(m), 'busy'), pr);
          finish(base); outMsg(`✓ ${esc(r.note || n + ' değişiklik uygulandı')} <button type="button" data-undo>Geri al</button>`, 'ok'); inp.value = '';
        }
      } catch (er) { outMsg('⚠️ ' + esc(er.message), 'w'); }
      busy = false; bar.classList.remove('busy'); bar.querySelector('[data-go]').textContent = 'Uygula'; selNow = null;
    }
    bar.querySelector('form').addEventListener('submit', e => { e.preventDefault(); run(inp.value.trim()); });
    bar.__render = () => { if (bar.classList.contains('open') && mf.hidden) { const sel = selNow; const k = (sel || '') + ':' + state.elements.length; if (k !== sugFor) render(); } };
    bar.__run = run;
  }
  /* yalnızca editörde ve yapay zekâ açıkken görünür */
  let AIOK = null;
  async function tick() {
    if (AIOK === null && HM().api) { try { const a = await api('GET', '/ai'); AIOK = !!a.on; } catch (e) { AIOK = false; } }
    if (!AIOK) { if (bar) bar.hidden = true; return; }
    mount(); if (!bar) return;
    const inEd = !document.body.classList.contains('home-open') && !document.querySelector('.aid-ov,.mdt-ai') && !document.body.classList.contains('presenting');
    if (bar.hidden === inEd) bar.hidden = !inEd;
    if (inEd) place();
    if (inEd && !busy) { try { const s = getSelectedElement(); if (s) selNow = s.id; else if (!bar.contains(document.activeElement)) selNow = null; } catch (e) { } if (bar.__render) bar.__render(); }
  }
  /* üst çubuğun boş ortasına yerleşir: proje adı ile geri al düğmesi arasına */
  function place() {
    const ti = DOM.projectTitleInput, un = DOM.btnUndo; if (!ti || !un) return;
    const ss = document.getElementById('saveStatus'), sr = ss && ss.offsetParent && ss.textContent ? ss.getBoundingClientRect() : null;
    const a0 = ti.getBoundingClientRect(), a = sr && sr.right > a0.right ? { right: sr.right, top: a0.top, height: a0.height, width: a0.width } : a0, b = un.getBoundingClientRect(), mob = innerWidth < 760;
    const narrow = !a.width || !b.width || b.left - a.right < 300;
    bar.classList.toggle('mob', mob); bar.classList.toggle('sub', !mob && narrow);
    if (mob) { bar.style.left = ''; bar.style.width = ''; bar.style.top = ''; return; }
    if (narrow) {   // üst çubukta yer yoksa: üst çubuğun hemen altında, tuval alanının ortasında
      let ws = DOM.posterCanvas.parentElement; while (ws && ws !== document.body && !/(auto|scroll|hidden)/.test(getComputedStyle(ws).overflow)) ws = ws.parentElement;
      const r = ws && ws !== document.body ? ws.getBoundingClientRect() : { left: 0, width: innerWidth }, hb = (un.closest('header') || un.parentElement).getBoundingClientRect().bottom;
      const ct = document.getElementById('contextToolbar'), cr = ct && getComputedStyle(ct).display !== 'none' && !ct.classList.contains('hidden') ? ct.getBoundingClientRect() : null, top = cr && cr.height > 0 && cr.bottom > hb ? cr.bottom : hb;   // seçim araç çubuğu açıksa onun altına
      const w = Math.min(560, r.width - 32), L = Math.round(r.left + r.width / 2 - w / 2) + 'px', T = Math.round(top + 6) + 'px';
      if (bar.style.left !== L) bar.style.left = L; if (bar.style.width !== w + 'px') bar.style.width = w + 'px'; if (bar.style.top !== T) bar.style.top = T; return;
    }
    const w = Math.min(600, b.left - a.right - 48), L = Math.round((a.right + b.left) / 2 - w / 2) + 'px', T = Math.round(a.top + a.height / 2 - 19) + 'px';
    if (bar.style.left !== L) bar.style.left = L; if (bar.style.width !== w + 'px') bar.style.width = w + 'px'; if (bar.style.top !== T) bar.style.top = T;
  }
  addEventListener('resize', () => { if (bar && !bar.hidden) place(); });
  (function again() { setTimeout(() => { tick(); again(); }, document.hidden ? 2000 : document.body.classList.contains('lite') ? 2000 : 700); })();   // hafif modda ve sekme arka plandayken seyrek setTimeout(tick, 1500);

  const css = document.createElement('style'); css.id = 'madiAiEditCss';
  css.textContent = `
.aie{position:fixed;z-index:880;left:50%;top:9px;width:560px;font:13px Inter,system-ui,sans-serif;color:#fafafa}
.aie-f{display:flex;align-items:center;gap:8px;height:38px;padding:0 4px 0 12px;border-radius:999px;background:#18181be6;border:1px solid #3f3f46;box-shadow:0 10px 30px #0006;backdrop-filter:blur(8px)}
.aie.open .aie-f{border-color:#8f1860;box-shadow:0 0 0 3px #8f186040,0 10px 30px #0006}
.aie-i{font-size:15px}.aie-f input{flex:1;min-width:0;background:none;border:0;outline:none;color:#fafafa;font:13.5px Inter,system-ui,sans-serif}.aie-f input::placeholder{color:#a1a1aa}
.aie-f button{height:30px;padding:0 14px;border:0;border-radius:999px;background:#8f1860;color:#fff;font:700 12.5px Inter,system-ui,sans-serif;cursor:pointer;flex:none}.aie-f button:hover{background:#a8236f}.aie.busy .aie-f button{opacity:.7;cursor:progress}
.aie-s{display:none;flex-wrap:wrap;gap:6px;margin-top:8px;padding:10px;border-radius:14px;background:#18181bf2;border:1px solid #3f3f46;box-shadow:0 12px 30px #0006;max-height:min(60vh,420px);overflow:auto}.aie.open .aie-s{display:flex}.aie.busy .aie-s,.aie.done .aie-s,.aie-s.hid{display:none!important}
.aie-h{flex-basis:100%;font-size:11px;font-weight:700;color:#a1a1aa;text-transform:uppercase;letter-spacing:.06em;margin:0 2px 2px}.aie-g{margin-top:8px;padding-top:9px;border-top:1px solid #27272a}
.aie-s button{display:inline-flex;align-items:center;gap:6px}.aie-s button span{font-size:13px}.aie-s button.ai{border-color:#8f1860;color:#fff;background:#8f186033}.aie-s button.ai2{border-color:#8f186099;background:#8f18601a}.aie-s button:disabled{opacity:.7}
.aie-sb{display:inline-flex!important;align-items:center;gap:5px;background:#27272a!important;border:1px solid #3f3f46!important;color:#fafafa!important;font-weight:600!important}.aie-sb:hover{border-color:#8f1860!important}
.aie-m{margin-top:8px;padding:12px 14px;border-radius:14px;background:#18181bf7;border:1px solid #8f1860;box-shadow:0 12px 30px #0006;display:flex;flex-direction:column;gap:8px}.aie-m[hidden]{display:none}
.aie-m b{font-size:13px}.aie-m label{display:flex;flex-direction:column;gap:4px;font-size:11.5px;color:#a1a1aa;font-weight:600}.aie-m input{height:34px;border-radius:9px;border:1px solid #3f3f46;background:#0f0f11;color:#fafafa;padding:0 10px;font:13px Inter,system-ui,sans-serif}.aie-m input:focus{outline:2px solid #8f1860;outline-offset:0}
.aie-mb{display:flex;justify-content:flex-end;gap:8px}.aie-mb button{height:32px;padding:0 14px;border-radius:9px;border:1px solid #3f3f46;background:#27272a;color:#fafafa;font:600 12.5px Inter,system-ui,sans-serif;cursor:pointer}.aie-mb button.p{background:#8f1860;border-color:#8f1860}
html:not(.dark) .aie-s,html:not(.dark) .aie-m{background:#fffffff7;border-color:#d4d4d8}html:not(.dark) .aie-m input{background:#fff;color:#18181b;border-color:#d4d4d8}html:not(.dark) .aie-sb{background:#f4f4f5!important;color:#18181b!important;border-color:#d4d4d8!important}
.aie-s button{height:28px;padding:0 11px;border-radius:999px;border:1px solid #3f3f46;background:#18181bf0;color:#e4e4e7;font:12px Inter,system-ui,sans-serif;cursor:pointer}.aie-s button:hover{border-color:#8f1860}
.aie-x[hidden]{display:none!important}.aie.sub .aie-f{height:34px}.aie.sub .aie-f button{height:26px}.aie-x{margin-top:8px;padding:7px 8px 7px 14px;flex-wrap:nowrap!important;border-radius:12px;background:#18181bf2;border:1px solid #3f3f46;color:#e4e4e7;display:flex;align-items:center;gap:8px;flex-wrap:wrap;box-shadow:0 8px 24px #0005}.aie-x.w{border-color:#a16207;color:#fde68a}
.aie-x button{margin-left:auto;white-space:nowrap;flex:none;height:26px;padding:0 10px;border-radius:8px;border:1px solid #52525b;background:#27272a;color:#fafafa;font:600 12px Inter,system-ui,sans-serif;cursor:pointer}
.aie-sp{display:inline-block;width:14px;height:14px;border-radius:50%;border:2px solid #52525b;border-top-color:#fafafa;animation:aiesp .8s linear infinite}@keyframes aiesp{to{transform:rotate(360deg)}}
html:not(.dark) .aie-f{background:#ffffffeb;border-color:#d4d4d8;color:#18181b}html:not(.dark) .aie-f input{color:#18181b}html:not(.dark) .aie-f input::placeholder{color:#71717a}
html:not(.dark) .aie-s button,html:not(.dark) .aie-x{background:#fffffff2;border-color:#d4d4d8;color:#27272a}
.aie.mob{left:50%!important;top:auto!important;bottom:74px;transform:translateX(-50%);width:min(560px,calc(100vw - 24px))!important}.aie.mob .aie-s,.aie.mob .aie-x{position:absolute;bottom:46px;left:0;right:0}.aie-s,.aie-x{position:relative}
@media (prefers-reduced-motion:reduce){.aie-sp{animation:none}}`;
  document.head.appendChild(css);
  window.madiAiEdit = { apply, layers, refit, mount, suggestions, context, run: (p, l) => bar && bar.__run && bar.__run(p, l) };
})();
