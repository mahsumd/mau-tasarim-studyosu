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
        e.__refit = 1; clampIn(e); state.elements.push(e); fonts.add(`${e.fontWeight} 20px "${e.fontFamily}"`); n++; }
      else if (o.op === 'photo') { const e = byId(o.id); if (e && (e.type === 'photo' || e.type === 'image')) photos.push([e, o.prompt]); }
    }
    try { await Promise.all([...fonts].map(f => document.fonts.load(f))); } catch (er) { }
    const fix = state.elements.filter(e => e.__refit); fix.forEach(e => { delete e.__refit; e.__ob = e.y + e.height / 2; e.__top = e.y - e.height / 2; });
    const ys = new Map(state.elements.map(e => [e, e.y]));
    const Wc = state.canvas.width, Hc = state.canvas.height, movable = () => state.elements.filter(e => !e.locked && e.width * e.height < Wc * Hc * 0.5), lim = Math.max(Hc - 6, ...movable().map(e => e.y + e.height / 2));
    for (let k = 0; k < 14; k++) {   // büyüt → alttakileri it → taşarsa büyüyen yazıyı %5 küçültüp yeniden dene
      state.elements.forEach(e => { e.y = ys.get(e) != null ? ys.get(e) : e.y; });
      const grown = []; fix.forEach(e => { e.y = e.__top + e.height / 2; refit(e); clampIn(e); const d = e.y + e.height / 2 - e.__ob; if (d > 1) grown.push([e, e.__ob, d]); });
      const clash = reflow(grown);
      const over = Math.max(0, ...movable().map(e => e.y + e.height / 2 - lim));
      if ((over <= 0 && !clash) || !grown.length) break; grown.forEach(([e]) => { e.fontSize = Math.round(e.fontSize * 0.95 * 10) / 10; });
    }
    fix.forEach(e => { delete e.__ob; delete e.__top; });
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
        free.forEach(e => { if (seen.has(e)) return; const l = e.x - e.width / 2, r = e.x + e.width / 2; if (r <= al || l >= ar) return; if (top(e) < top(a) + 2) return;
          const need = bot(a) + 6 - top(e); if (need <= 0) return; if (anch(e)) { conflict = true; return; } e.y += need; seen.add(e); q.push(e); }); } });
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
  let bar = null, busy = false, lastUndo = null;
  function mount() {
    if (bar || !document.getElementById('posterCanvas')) return;
    bar = document.createElement('div'); bar.id = 'aiEditBar'; bar.className = 'aie';
    bar.innerHTML = `<form class="aie-f" autocomplete="off"><span class="aie-i" aria-hidden="true">✨</span><input data-p maxlength="800" placeholder="Yapay zekâ ile düzenle: başlığı büyüt, rengi değiştir…" aria-label="Yapay zekâ ile düzenle: isteğinizi yazın"><button type="submit" data-go aria-label="Uygula">Uygula</button></form>
      <div class="aie-x" data-x hidden></div><div class="aie-s">${EX.map(x => `<button type="button" data-ex>${esc(x)}</button>`).join('')}</div>`;
    document.body.appendChild(bar);
    const inp = bar.querySelector('[data-p]'), out = bar.querySelector('[data-x]');
    inp.addEventListener('focus', () => bar.classList.add('open')); inp.addEventListener('input', () => bar.classList.remove('done'));
    document.addEventListener('mousedown', e => { if (bar && !bar.contains(e.target) && !busy && !inp.value.trim()) bar.classList.remove('open'); });
    inp.addEventListener('keydown', e => { if (e.key === 'Escape') { inp.blur(); bar.classList.remove('open'); } e.stopPropagation(); });
    bar.addEventListener('click', e => { const x = e.target.closest('[data-ex]'); if (x) { inp.value = x.textContent; inp.focus(); } const u = e.target.closest('[data-undo]'); if (u && lastUndo != null) { undoTo(lastUndo); lastUndo = null; say('Yapay zekâ değişikliği geri alındı'); out.hidden = true; } });
    bar.querySelector('form').addEventListener('submit', async e => {
      e.preventDefault(); const pr = inp.value.trim(); if (!pr || busy) return; busy = true; bar.classList.add('busy'); bar.querySelector('[data-go]').textContent = 'Düzenleniyor…'; out.hidden = false; out.className = 'aie-x'; bar.classList.add('done'); out.innerHTML = '<i class="aie-sp"></i> Yapay zekâ tasarımı inceliyor…';
      try {
        const sel = (typeof getSelectedElement === 'function' && getSelectedElement()) || null;
        const r = await api('POST', '/ai/edit', { prompt: pr, w: state.canvas.width, h: state.canvas.height, bg: typeof state.canvas.background === 'string' ? state.canvas.background : '', els: layers(), sel: sel ? sel.id : '' });
        if (!r.ops.length) { out.className = 'aie-x w'; out.innerHTML = esc(r.note || 'Bu istek için değiştirilecek bir şey bulunamadı. Farklı ifade etmeyi deneyin.'); }
        else {
          try { deselect(); } catch (er) { }
          const base = begin(); lastUndo = base;
          const n = await apply(r.ops, m => { out.innerHTML = '<i class="aie-sp"></i> ' + esc(m); }, pr);
          finish(base);
          out.innerHTML = `✓ ${esc(r.note || n + ' değişiklik uygulandı')} <button type="button" data-undo>Geri al</button>`; inp.value = ''; clearTimeout(out.__t); out.__t = setTimeout(() => { if (!bar.matches(':hover')) out.hidden = true; }, 12000);
        }
      } catch (er) { out.className = 'aie-x w'; out.textContent = '⚠️ ' + er.message; }
      busy = false; bar.classList.remove('busy'); bar.querySelector('[data-go]').textContent = 'Uygula';
    });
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
      const w = Math.min(560, r.width - 32), L = Math.round(r.left + r.width / 2 - w / 2) + 'px', T = Math.round(hb + 6) + 'px';
      if (bar.style.left !== L) bar.style.left = L; if (bar.style.width !== w + 'px') bar.style.width = w + 'px'; if (bar.style.top !== T) bar.style.top = T; return;
    }
    const w = Math.min(600, b.left - a.right - 48), L = Math.round((a.right + b.left) / 2 - w / 2) + 'px', T = Math.round(a.top + a.height / 2 - 19) + 'px';
    if (bar.style.left !== L) bar.style.left = L; if (bar.style.width !== w + 'px') bar.style.width = w + 'px'; if (bar.style.top !== T) bar.style.top = T;
  }
  addEventListener('resize', () => { if (bar && !bar.hidden) place(); });
  setInterval(tick, 700); setTimeout(tick, 1500);

  const css = document.createElement('style'); css.id = 'madiAiEditCss';
  css.textContent = `
.aie{position:fixed;z-index:880;left:50%;top:9px;width:560px;font:13px Inter,system-ui,sans-serif;color:#fafafa}
.aie-f{display:flex;align-items:center;gap:8px;height:38px;padding:0 4px 0 12px;border-radius:999px;background:#18181be6;border:1px solid #3f3f46;box-shadow:0 10px 30px #0006;backdrop-filter:blur(8px)}
.aie.open .aie-f{border-color:#8f1860;box-shadow:0 0 0 3px #8f186040,0 10px 30px #0006}
.aie-i{font-size:15px}.aie-f input{flex:1;min-width:0;background:none;border:0;outline:none;color:#fafafa;font:13.5px Inter,system-ui,sans-serif}.aie-f input::placeholder{color:#a1a1aa}
.aie-f button{height:30px;padding:0 14px;border:0;border-radius:999px;background:#8f1860;color:#fff;font:700 12.5px Inter,system-ui,sans-serif;cursor:pointer;flex:none}.aie-f button:hover{background:#a8236f}.aie.busy .aie-f button{opacity:.7;cursor:progress}
.aie-s{display:none;flex-wrap:wrap;gap:6px;margin-top:8px;justify-content:center}.aie.open .aie-s{display:flex}.aie.busy .aie-s,.aie.done .aie-s{display:none}
.aie-s button{height:28px;padding:0 11px;border-radius:999px;border:1px solid #3f3f46;background:#18181bf0;color:#e4e4e7;font:12px Inter,system-ui,sans-serif;cursor:pointer}.aie-s button:hover{border-color:#8f1860}
.aie-x[hidden]{display:none!important}.aie.sub .aie-f{height:34px}.aie.sub .aie-f button{height:26px}.aie-x{margin-top:8px;padding:7px 8px 7px 14px;flex-wrap:nowrap!important;border-radius:12px;background:#18181bf2;border:1px solid #3f3f46;color:#e4e4e7;display:flex;align-items:center;gap:8px;flex-wrap:wrap;box-shadow:0 8px 24px #0005}.aie-x.w{border-color:#a16207;color:#fde68a}
.aie-x button{margin-left:auto;height:26px;padding:0 10px;border-radius:8px;border:1px solid #52525b;background:#27272a;color:#fafafa;font:600 12px Inter,system-ui,sans-serif;cursor:pointer}
.aie-sp{display:inline-block;width:14px;height:14px;border-radius:50%;border:2px solid #52525b;border-top-color:#fafafa;animation:aiesp .8s linear infinite}@keyframes aiesp{to{transform:rotate(360deg)}}
html:not(.dark) .aie-f{background:#ffffffeb;border-color:#d4d4d8;color:#18181b}html:not(.dark) .aie-f input{color:#18181b}html:not(.dark) .aie-f input::placeholder{color:#71717a}
html:not(.dark) .aie-s button,html:not(.dark) .aie-x{background:#fffffff2;border-color:#d4d4d8;color:#27272a}
.aie.mob{left:50%!important;top:auto!important;bottom:74px;transform:translateX(-50%);width:min(560px,calc(100vw - 24px))!important}.aie.mob .aie-s,.aie.mob .aie-x{position:absolute;bottom:46px;left:0;right:0}.aie-s,.aie-x{position:relative}
@media (prefers-reduced-motion:reduce){.aie-sp{animation:none}}`;
  document.head.appendChild(css);
  window.madiAiEdit = { apply, layers, refit, mount };
})();
