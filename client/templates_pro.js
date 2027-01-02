/* ===================== MAU Tasarım Stüdyosu · MAÜ Premium şablonlar =====================
   Özgün, kuruma özel şablon motoru: tipografi ölçeği, ızgara, kurum paleti ve FLUX.2 ile üretilmiş özgün
   fotoğraflarla onlarca hazır tasarım üretir. Hiçbir dış şablon kopyalanmaz.
   - Yönetici "Premium şablonları yayınla" der: eksik fotoğraflar Workers AI ile üretilip ortak stok görsellere
     yüklenir, tasarımlar kurulur, küçük resimleri çizilir ve kurumsal şablon olarak (/api/ktpl) yayınlanır.
   - Galeri: ana sayfada "MAÜ Premium Şablonlar" (gerçek oranlı döşeme, kategori/biçim filtresi, arama) ve
     editörün Şablonlar panelinde ayrı bölüm.
   Kapatmak için: localStorage.madiTplPro = '0' */
(function () {
  'use strict';
  if (window.madiTplPro) return;
  try { if (localStorage.getItem('madiTplPro') === '0') return; } catch (e) { }
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const HM = () => window.__madiHome || {};
  const api = (m, u, b) => HM().api ? HM().api(m, u, b) : Promise.reject(new Error('Sunucuya bağlı değil'));
  const say = (m, ms) => { try { toast(m, ms); } catch (e) { console.log(m); } };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const $id = id => document.getElementById(id);
  const isAdmin = () => !!(HM().CL && HM().CL.admin);
  let UID = 0; const uid = () => (Date.now().toString(36) + (UID++).toString(36) + Math.random().toString(36).slice(2, 5));

  /* ---------------- biçimler, paletler ---------------- */
  const F = {
    ig: { w: 500, h: 625, px: 1080, n: 'Instagram gönderisi' }, kare: { w: 500, h: 500, px: 1080, n: 'Kare gönderi' }, story: { w: 500, h: 889, px: 1080, n: 'Hikâye 9:16' },
    sunum: { w: 500, h: 281.25, px: 1920, n: 'Sunum 16:9' }, a4: { w: 500, h: 707, px: 2480, n: 'Afiş A4' }, belge: { w: 500, h: 353.6, px: 3508, n: 'Sertifika A4 yatay' },
    yt: { w: 500, h: 281.25, px: 1280, n: 'YouTube küçük resmi' }, kart: { w: 500, h: 714, px: 1050, n: 'Yaka kartı' }, banner: { w: 500, h: 166.7, px: 1500, n: 'Web manşet 3:1' }
  };
  const P = {
    bordo: { bg: '#8f1860', deep: '#5e0f40', ink: '#ffffff', mute: '#f3d6e4', acc: '#d4af37', soft: '#a8236f' },
    lacivert: { bg: '#0b2d66', deep: '#071d44', ink: '#ffffff', mute: '#c9d6f0', acc: '#d4af37', soft: '#163f85' },
    gece: { bg: '#0e0e14', deep: '#050508', ink: '#ffffff', mute: '#a1a1aa', acc: '#d4af37', soft: '#1b1b24' },
    tas: { bg: '#f4ecdf', deep: '#e6d7bf', ink: '#2b2118', mute: '#6f5f4e', acc: '#8f1860', soft: '#ebdfcb' },
    beyaz: { bg: '#ffffff', deep: '#f3eef0', ink: '#14141a', mute: '#55555f', acc: '#8f1860', soft: '#f7f2f4' },
    zumrut: { bg: '#0f4c45', deep: '#0a332e', ink: '#ffffff', mute: '#cfe7e2', acc: '#e0b84f', soft: '#16625a' }
  };
  const ORG = 'MARDİN ARTUKLU ÜNİVERSİTESİ';

  /* ---------------- öğe kurucu ---------------- */
  const mctx = document.createElement('canvas').getContext('2d');
  function wrap(text, font, size, weight, italic, maxW, ls) {
    mctx.font = `${italic ? 'italic ' : ''}${weight} ${size}px "${font}"`;
    const meas = s => mctx.measureText(s).width + (ls || 0) * Math.max(0, s.length - 1);
    const out = []; let widest = 0;
    String(text).split('\n').forEach(par => {
      const words = par.split(/\s+/).filter(Boolean); let line = '';
      if (!words.length) { out.push(''); return; }
      words.forEach(w => { const t = line ? line + ' ' + w : w; if (meas(t) <= maxW || !line) line = t; else { out.push(line); line = w; } widest = Math.max(widest, meas(w)); });
      out.push(line);
    });
    return { lines: out.length, widest, fits: widest <= maxW + 0.5, w: Math.max(...out.map(meas)) };
  }
  function Builder(fmt, pal) {
    const f = F[fmt]; this.fmt = fmt; this.w = f.w; this.h = f.h; this.px = f.px; this.p = pal; this.els = []; this.bg = pal.bg;
  }
  Builder.prototype.svg = function (x, y, w, h, markup, name, o) {
    o = o || {}; const id = uid();
    this.els.push({ id: 'sv_' + id, type: 'svglayer', ref: 'X_tp_' + id, name: name || 'Şekil', markup, vb: [0, 0, o.vbw || w, o.vbh || h], x: x + w / 2, y: y + h / 2, width: w, height: h, rotation: o.rot || 0, opacity: o.op == null ? 1 : o.op, fill: null, stroke: null, locked: !!o.lock });
    return this;
  };
  Builder.prototype.rect = function (x, y, w, h, fill, o) {
    o = o || {}; let defs = '', fl = fill;
    if (o.grad) { const gid = 'g' + uid(), a = (o.grad[2] || 90) * Math.PI / 180, x2 = 0.5 + Math.cos(a) / 2, y2 = 0.5 + Math.sin(a) / 2; defs = `<defs><linearGradient id="${gid}" x1="${(1 - x2).toFixed(3)}" y1="${(1 - y2).toFixed(3)}" x2="${x2.toFixed(3)}" y2="${y2.toFixed(3)}">${o.grad.slice(3).length ? o.grad.slice(3).map(s => `<stop offset="${s[0]}" stop-color="${s[1]}" stop-opacity="${s[2] == null ? 1 : s[2]}"/>`).join('') : `<stop offset="0" stop-color="${o.grad[0]}" stop-opacity="${o.ga == null ? 1 : o.ga}"/><stop offset="1" stop-color="${o.grad[1]}" stop-opacity="${o.gb == null ? 1 : o.gb}"/>`}</linearGradient></defs>`; fl = `url(#${gid})`; }
    const st = o.stroke ? ` stroke="${o.stroke}" stroke-width="${o.sw || 1}"` : '';
    const sw = o.stroke ? (o.sw || 1) / 2 : 0;
    return this.svg(x, y, w, h, `${defs}<rect x="${sw}" y="${sw}" width="${Math.max(0, w - sw * 2)}" height="${Math.max(0, h - sw * 2)}" rx="${o.rx || 0}" fill="${o.stroke && !fill ? 'none' : fl}"${st}/>`, o.name || 'Kutu', { op: o.op, lock: o.lock });
  };
  Builder.prototype.circle = function (cx, cy, r, fill, o) { o = o || {}; const st = o.stroke ? ` stroke="${o.stroke}" stroke-width="${o.sw || 1}"` : ''; const sw = o.stroke ? (o.sw || 1) / 2 : 0; return this.svg(cx - r, cy - r, r * 2, r * 2, `<circle cx="${r}" cy="${r}" r="${r - sw}" fill="${fill || 'none'}"${st}/>`, o.name || 'Daire', { op: o.op }); };
  Builder.prototype.text = function (s, o) {
    const isT = o.name === 'Başlık', font = o.font || 'Montserrat', weight = (isT && this.tw) || o.weight || '400', lh = o.lh || 1.2, ls = o.ls || 0, txt = o.upper ? String(s).toLocaleUpperCase('tr-TR') : String(s);
    let size = (o.size || 16) * (isT && this.ts ? this.ts : 1); const min = o.min || Math.max(6, size * 0.45), maxH = o.maxH || 1e9;
    let m = wrap(txt, font, size, weight, o.italic, o.w, ls);
    while (size > min && (!m.fits || m.lines * size * lh > maxH || (o.lines && m.lines > o.lines))) { size = Math.max(min, size * 0.95); m = wrap(txt, font, size, weight, o.italic, o.w, ls); }
    const h = Math.ceil(m.lines * size * lh + size * 0.12);
    const y = o.vc ? o.y - h / 2 : o.bottom ? o.y - h : o.y;
    this.els.push({ id: 'el_' + uid(), type: 'text', text: txt, x: o.x + o.w / 2, y: y + h / 2, width: o.w, height: h, rotation: 0, opacity: o.op == null ? 1 : o.op, fontSize: +size.toFixed(1), fontFamily: font, fontWeight: String(weight), fontStyle: o.italic ? 'italic' : 'normal', fill: o.color || this.p.ink, textAlign: o.align || 'left', vAlign: 'flex-start', lh, letterSpacing: ls ? ls.toFixed(2) + 'px' : 'normal', name: o.name || 'Metin' });
    this.lastH = h; this.lastY = y; this.lastSize = size; this.lastW = m.w;
    return y + h;   // alt kenar
  };
  Builder.prototype.photo = function (src, x, y, w, h, o) {
    o = o || {};
    this.els.push({ id: 'ph_' + uid(), type: 'photo', name: o.name || 'Fotoğraf', shape: o.shape || 'rect', src, zoom: 1, offX: 0, offY: 0, borderWidth: o.bw || 0, borderColor: o.bc || '#ffffff', x: x + w / 2, y: y + h / 2, width: w, height: h, rotation: 0, opacity: o.op == null ? 1 : o.op, ar: w / h });
    return this;
  };
  /* süs öğeleri */
  const star8 = (cx, cy, r, ri) => { const pts = []; for (let i = 0; i < 16; i++) { const a = Math.PI / 8 * i - Math.PI / 2, rr = i % 2 ? ri : r; pts.push((cx + rr * Math.cos(a)).toFixed(2) + ',' + (cy + rr * Math.sin(a)).toFixed(2)); } return pts.join(' '); };
  Builder.prototype.star = function (cx, cy, r, fill, o) { o = o || {}; return this.svg(cx - r, cy - r, r * 2, r * 2, `<polygon points="${star8(r, r, r, r * (o.ri || 0.72))}" fill="${o.stroke ? 'none' : fill}"${o.stroke ? ` stroke="${fill}" stroke-width="${o.sw || 1}"` : ''}/>`, 'Selçuklu yıldızı', { op: o.op }); };
  Builder.prototype.pattern = function (x, y, w, h, color, o) {
    o = o || {}; const s = o.s || 40, k = []; for (let yy = 0; yy < h + s; yy += s) for (let xx = 0; xx < w + s; xx += s) { k.push(`<polygon points="${star8(xx, yy, s * 0.42, s * 0.3)}"/>`); k.push(`<rect x="${(xx + s / 2 - s * 0.12).toFixed(1)}" y="${(yy + s / 2 - s * 0.12).toFixed(1)}" width="${(s * 0.24).toFixed(1)}" height="${(s * 0.24).toFixed(1)}" transform="rotate(45 ${(xx + s / 2).toFixed(1)} ${(yy + s / 2).toFixed(1)})"/>`); }
    return this.svg(x, y, w, h, `<g fill="none" stroke="${color}" stroke-width="${o.sw || 0.8}">${k.join('')}</g>`, 'Geometrik desen', { op: o.op == null ? 0.25 : o.op, lock: true });
  };
  Builder.prototype.crescent = function (cx, cy, r, fill, o) { o = o || {}; const mid = 'm' + uid(); return this.svg(cx - r, cy - r, r * 2, r * 2, `<defs><mask id="${mid}"><rect width="${r * 2}" height="${r * 2}" fill="#fff"/><circle cx="${r * 1.38}" cy="${r * 0.78}" r="${r * 0.86}" fill="#000"/></mask></defs><circle cx="${r}" cy="${r}" r="${r}" fill="${fill}" mask="url(#${mid})"/>`, 'Hilal', { op: o.op }); };
  Builder.prototype.sparkles = function (x, y, w, h, color, n, seed) { let s = seed || 7; const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280; const k = []; for (let i = 0; i < n; i++) { const cx = rnd() * w, cy = rnd() * h, r = 0.6 + rnd() * 1.6; k.push(`<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r.toFixed(2)}" opacity="${(0.35 + rnd() * 0.65).toFixed(2)}"/>`); } return this.svg(x, y, w, h, `<g fill="${color}">${k.join('')}</g>`, 'Yıldızlar', { lock: true }); };
  Builder.prototype.foot = function (o) {   // kurum imzası
    o = o || {}; const c = o.color || this.p.mute, y = o.y || this.h - 28, x = o.x == null ? 28 : o.x, w = o.w || this.w - 56;
    if (o.line !== false) this.rect(x, y - 10, w, 0.8, c, { op: 0.45, name: 'Ayırıcı çizgi' });
    this.text(ORG, { x, y, w: o.unit ? w * 0.62 : w, size: o.size || 8.6, weight: '700', font: o.font || 'Montserrat', ls: 1.6, color: c, align: o.align || 'left', name: 'Kurum adı', lines: 1, min: 6 });
    if (o.unit) this.text(o.unit, { x: x + w * 0.62, y, w: w * 0.38, size: (o.size || 8.6) * 0.95, weight: '500', font: 'Montserrat', color: c, align: 'right', name: 'Birim', lines: 1, min: 5.5 });
    return this;
  };
  Builder.prototype.mark = function () { return this.els.length; };
  /* idx'ten sonraki öğeleri [top, bottom] aralığında dikey ortalar (kilitli zeminler hariç) */
  Builder.prototype.center = function (idx, top, bottom, bias) {
    const g = this.els.slice(idx).filter(e => !e.locked); if (!g.length) return;
    const t = Math.min(...g.map(e => e.y - e.height / 2)), b = Math.max(...g.map(e => e.y + e.height / 2));
    const dy = top + Math.max(0, (bottom - top) - (b - t)) * (bias == null ? 0.5 : bias) - t; g.forEach(e => { e.y += dy; });
  };
  Builder.prototype.design = function (title) { return { cw: this.w, ch: Math.round(this.h * 100) / 100, bg: this.bg, px: this.px, els: this.els, title, pages: null, pi: 0, guides: { v: [], h: [] }, notes: [], tpl: null }; };

  /* ---------------- yerleşimler ---------------- */
  const M = b => Math.round(Math.min(b.w, b.h) * 0.075);   // kenar boşluğu
  const light = c => { const n = parseInt(String(c).slice(1), 16); return ((n >> 16) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114) / 255 > 0.62; };
  const L = {};
  // 1) Editoryal: tam sayfa fotoğraf, alttan koyulaşan örtü, büyük başlık
  L.editorial = (b, c, img) => {
    const m = M(b), W = b.w - m * 2; b.photo(img, 0, 0, b.w, b.h, { name: 'Ana fotoğraf' });
    b.rect(0, b.h * 0.28, b.w, b.h * 0.72, null, { grad: [0, 0, 90, [0, b.p.deep, 0], [0.55, b.p.deep, 0.72], [1, b.p.deep, 0.96]], name: 'Koyu örtü', lock: true });
    b.rect(m, m, 54, 3, b.p.acc, { name: 'Vurgu' });
    b.text(c.tag, { x: m, y: m + 10, w: W, size: 10, weight: '700', ls: 2.4, upper: true, color: b.p.ink, name: 'Etiket' });
    const big = b.fmt === 'story' ? 52 : b.fmt === 'sunum' || b.fmt === 'yt' ? 34 : 46;
    const yT = b.h * (b.fmt === 'story' ? 0.52 : 0.47);
    let y = b.text(c.title, { x: m, y: yT, w: W * 0.94, size: big, weight: '700', font: c.font || 'Playfair Display', lh: 1.04, maxH: b.h * 0.3, name: 'Başlık' });
    if (c.sub) y = b.text(c.sub, { x: m, y: y + 10, w: W * 0.86, size: big * 0.31, weight: '400', color: b.p.mute, lh: 1.4, maxH: b.h * 0.12, name: 'Alt başlık' });
    meta(b, c, m, y + 18, W);
    b.foot({ color: b.p.mute, unit: c.unit });
  };
  function meta(b, c, x, y, W, o) {   // tarih · saat · yer satırı
    o = o || {}; const items = [['TARİH', c.date], ['SAAT', c.time], ['YER', c.place]].filter(i => i[1]); if (!items.length) return y;
    const cw = W / items.length; let bot = y;
    items.forEach(([k, v], i) => { b.text(k, { x: x + i * cw, y, w: cw - 8, size: 7.6, weight: '700', ls: 1.4, color: o.acc || b.p.acc, name: k.toLowerCase() + ' etiketi' }); bot = Math.max(bot, b.text(v, { x: x + i * cw, y: y + 12, w: cw - 10, size: o.size || 12, weight: '600', color: o.ink || b.p.ink, lh: 1.25, maxH: 34, name: k.toLowerCase() })); });
    return bot;
  }
  // 2) Kurumsal bölünmüş: renk paneli + fotoğraf
  L.split = (b, c, img) => {
    const m = M(b), land = b.w / b.h > 1.2, pw = land ? b.w * 0.5 : b.w, ph = land ? b.h : b.h * 0.5;
    if (land) b.photo(img, pw, 0, b.w - pw, b.h, { name: 'Fotoğraf' }); else b.photo(img, 0, 0, b.w, b.h * 0.5, { name: 'Fotoğraf' });
    const px = land ? 0 : 0, py = land ? 0 : b.h * 0.5;
    b.rect(px, py, pw, ph, b.p.bg, { name: 'Renk paneli' });
    b.pattern(px, py, pw, ph, b.p.acc, { s: 46, op: 0.09 });
    const x = px + m, W = pw - m * 2; let y = py + m * (land ? 1.2 : 0.9);
    b.text(c.tag, { x, y, w: W, size: 9.5, weight: '700', ls: 2.2, upper: true, color: b.p.acc, name: 'Etiket' });
    y = b.text(c.title, { x, y: y + 18, w: W, size: land ? 30 : 38, weight: '800', font: c.font || 'Montserrat', lh: 1.05, maxH: ph * 0.42, name: 'Başlık' });
    if (c.sub) y = b.text(c.sub, { x, y: y + 8, w: W, size: land ? 10.5 : 12.5, color: b.p.mute, lh: 1.4, maxH: ph * 0.18, name: 'Alt başlık' });
    if (c.speaker) y = b.text(c.speaker, { x, y: y + 10, w: W, size: land ? 10 : 11.5, weight: '700', color: b.p.ink, lh: 1.3, maxH: 40, name: 'Konuşmacı' });
    meta(b, c, x, Math.min(y + 14, py + ph - 76), W, { size: land ? 10 : 11 });
    b.foot({ y: py + ph - 24, x, w: W, color: b.p.mute, unit: land ? '' : c.unit });
    if (!land) b.rect(0, b.h * 0.5 - 2, b.w, 4, b.p.acc, { name: 'Vurgu şeridi' });
  };
  // 3) Tipografik: büyük dar başlık, tarih bloğu, desen yok
  L.typo = (b, c) => {
    const m = M(b), W = b.w - m * 2;
    b.rect(0, 0, b.w, b.h, null, { grad: [b.p.bg, b.p.deep, 120], name: 'Zemin', lock: true });
    b.circle(b.w * 0.92, b.h * 0.08, b.w * 0.34, b.p.soft, { op: 0.55, name: 'Işık' });
    const g0 = b.mark();
    b.text(c.tag, { x: m, y: m, w: W, size: 10, weight: '700', ls: 2.6, upper: true, color: b.p.acc, name: 'Etiket' });
    let y = b.text(c.title, { x: m, y: m + 26, w: W, size: b.fmt === 'story' ? 110 : 82, weight: '700', font: 'Oswald', upper: true, lh: 0.96, maxH: b.h * 0.5, name: 'Başlık' });
    b.rect(m, y + 14, 6, Math.max(40, b.h * 0.09), b.p.acc, { rx: 3, name: 'Vurgu çubuğu' });
    if (c.sub) y = b.text(c.sub, { x: m + 18, y: y + 12, w: W - 18, size: 14, color: b.p.mute, lh: 1.35, maxH: b.h * 0.12, name: 'Alt başlık' });
    if (c.date) {
      const bx = m, by = b.fmt === 'story' ? y + 34 : Math.max(y + 26, b.h - m - 112), bw = 92;
      b.rect(bx, by, bw, 72, b.p.acc, { rx: 10, name: 'Tarih kutusu' });
      const [d, ...rest] = String(c.date).split(' ');
      b.text(d, { x: bx, y: by + 6, w: bw, size: 34, weight: '700', font: 'Oswald', color: b.p.deep, align: 'center', lines: 1, name: 'Gün' });
      b.text(rest.join(' '), { x: bx, y: by + 46, w: bw, size: 10, weight: '700', color: b.p.deep, align: 'center', lines: 1, name: 'Ay yıl' });
      if (c.time || c.place) b.text([c.time, c.place].filter(Boolean).join('\n'), { x: bx + bw + 16, y: by + 10, w: W - bw - 16, size: 13, weight: '600', lh: 1.45, maxH: 60, name: 'Saat ve yer' });
    }
    if (b.fmt === 'story') { b.center(g0, m, b.h - m - 40, 0.36); b.star(b.w * 0.78, b.h * 0.8, b.w * 0.36, b.p.acc, { stroke: true, sw: 1.2, op: 0.35 }); b.star(b.w * 0.78, b.h * 0.8, b.w * 0.24, b.p.acc, { stroke: true, sw: 0.8, op: 0.25 }); }
    b.foot({ color: b.p.mute, unit: c.unit });
  };
  // 4) Zarif çerçeve: krem zemin, altın çift çerçeve, serif
  L.elegant = (b, c, img) => {
    const m = M(b) * 0.8, W = b.w - m * 2;
    b.bg = b.p.bg; b.rect(m * 0.5, m * 0.5, b.w - m, b.h - m, null, { stroke: b.p.acc, sw: 1.4, name: 'Dış çerçeve' });
    b.rect(m * 0.5 + 6, m * 0.5 + 6, b.w - m - 12, b.h - m - 12, null, { stroke: b.p.acc, sw: 0.6, op: 0.8, name: 'İç çerçeve' });
    let y = m + 18; const g0 = b.mark();
    b.star(b.w / 2, y + 10, 12, b.p.acc, { name: 'Yıldız' }); y += 34;
    b.text(c.tag, { x: m, y, w: W, size: 9.5, weight: '700', ls: 3, upper: true, color: b.p.acc, align: 'center', name: 'Etiket' }); y += 22;
    if (img) { const pw = Math.min(W * 0.7, b.h * 0.36), ph = pw * 0.75; b.photo(img, (b.w - pw) / 2, y, pw, ph, { name: 'Fotoğraf', shape: 'rect', bw: 3, bc: b.p.acc }); y += ph + 18; }
    y = b.text(c.title, { x: m + 10, y, w: W - 20, size: img ? 34 : 46, weight: '700', font: 'Playfair Display', align: 'center', lh: 1.1, maxH: b.h * 0.28, name: 'Başlık' });
    if (c.sub) y = b.text(c.sub, { x: m + 20, y: y + 8, w: W - 40, size: 12, italic: true, font: 'Cormorant Garamond', weight: '500', color: b.p.mute, align: 'center', lh: 1.35, maxH: 60, name: 'Alt başlık' });
    b.rect(b.w / 2 - 30, y + 14, 60, 0.9, b.p.acc, { name: 'Çizgi' });
    const line = [c.date, c.time, c.place].filter(Boolean).join('  ·  ');
    if (line) b.text(line, { x: m + 10, y: y + 26, w: W - 20, size: 11, weight: '600', align: 'center', color: b.p.ink, lh: 1.4, maxH: 40, name: 'Tarih, saat, yer' });
    b.center(g0, m + 6, b.h - m - 34, 0.45);
    b.foot({ color: b.p.mute, align: 'center', line: false, y: b.h - m - 16, x: m, w: W });
  };
  // 5) Geometrik desen: Selçuklu yıldızı deseni, ortada madalyon
  L.pattern = (b, c) => {
    const m = M(b), W = b.w - m * 2;
    b.rect(0, 0, b.w, b.h, null, { grad: [b.p.bg, b.p.deep, 90], name: 'Zemin', lock: true });
    b.pattern(0, 0, b.w, b.h, b.p.acc, { s: Math.round(b.w / 7), op: 0.2, sw: 0.9 });
    const r = Math.min(b.w, b.h) * 0.36, cx = b.w / 2, cy = b.h * 0.44;
    b.circle(cx, cy, r, b.p.deep, { op: 0.92, name: 'Madalyon' }); b.circle(cx, cy, r - 6, null, { stroke: b.p.acc, sw: 1.2, name: 'Madalyon çerçevesi' });
    b.text(c.tag, { x: cx - r * 0.8, y: cy - r * 0.62, w: r * 1.6, size: 9, weight: '700', ls: 2.6, upper: true, color: b.p.acc, align: 'center', name: 'Etiket' });
    b.text(c.title, { x: cx - r * 0.78, y: cy, w: r * 1.56, size: 34, weight: '700', font: 'Cinzel', align: 'center', lh: 1.08, maxH: r * 0.9, vc: true, name: 'Başlık' });
    if (c.sub) b.text(c.sub, { x: cx - r * 0.7, y: cy + r * 0.5, w: r * 1.4, size: 10.5, color: b.p.mute, align: 'center', lh: 1.3, maxH: r * 0.34, name: 'Alt başlık' });
    const line = [c.date, c.time, c.place].filter(Boolean).join('  ·  ');
    if (line) b.text(line, { x: m, y: cy + r + 18, w: W, size: 12, weight: '600', align: 'center', lh: 1.35, maxH: 44, name: 'Tarih, saat, yer' });
    b.foot({ color: b.p.mute, align: 'center', line: false, unit: '' });
  };
  // 6) Konuşmacı kartı: daire fotoğraf, ad-unvan, konu
  L.speaker = (b, c, img) => {
    const m = M(b), W = b.w - m * 2, land = b.w / b.h > 1.2;
    b.rect(0, 0, b.w, b.h, null, { grad: [b.p.bg, b.p.deep, 135], name: 'Zemin', lock: true });
    b.rect(0, 0, b.w, b.h, null, { grad: [b.p.acc, b.p.acc, 90], ga: 0, gb: 0.08, name: 'Işıltı', lock: true });
    const r = land ? b.h * 0.3 : b.w * 0.22, cx = land ? b.w * 0.74 : b.w / 2, cy = land ? b.h / 2 : m + 60 + r;
    b.circle(cx, cy, r + 10, null, { stroke: b.p.acc, sw: 1.4, name: 'Halka' });
    b.photo(img, cx - r, cy - r, r * 2, r * 2, { shape: 'circle', name: 'Konuşmacı fotoğrafı' });
    const tx = land ? m : m, tw = land ? b.w * 0.52 : W; let y = land ? m + 4 : m;
    b.text(c.tag, { x: tx, y, w: tw, size: 9.5, weight: '700', ls: 2.4, upper: true, color: b.p.acc, align: land ? 'left' : 'center', name: 'Etiket' });
    if (!land) y = cy + r + 26; else y = m + 30;
    y = b.text(c.speaker || 'Prof. Dr. Ad Soyad', { x: tx, y, w: tw, size: land ? 22 : 26, weight: '700', font: 'Playfair Display', align: land ? 'left' : 'center', lh: 1.1, maxH: 70, name: 'Konuşmacı' });
    if (c.role) y = b.text(c.role, { x: tx, y: y + 4, w: tw, size: 10.5, color: b.p.mute, align: land ? 'left' : 'center', lh: 1.3, maxH: 30, name: 'Unvan / birim' });
    b.rect(land ? tx : b.w / 2 - 24, y + 12, 48, 2, b.p.acc, { name: 'Çizgi' });
    y = b.text(c.title, { x: tx, y: y + 24, w: tw, size: land ? 18 : 20, weight: '700', align: land ? 'left' : 'center', lh: 1.15, maxH: b.h * 0.18, name: 'Konu' });
    const line = [c.date, c.time, c.place].filter(Boolean).join('  ·  ');
    if (line) b.text(line, { x: tx, y: y + 12, w: tw, size: 11, weight: '600', color: b.p.mute, align: land ? 'left' : 'center', lh: 1.4, maxH: 40, name: 'Tarih, saat, yer' });
    b.foot({ color: b.p.mute, align: land ? 'left' : 'center', unit: land ? '' : '' });
  };
  // 7) Duotone: fotoğraf + kurum rengi örtü, ortalı beyaz başlık
  L.duotone = (b, c, img) => {
    const m = M(b), W = b.w - m * 2;
    b.photo(img, 0, 0, b.w, b.h, { name: 'Ana fotoğraf' });
    b.rect(0, 0, b.w, b.h, b.p.bg, { op: 0.78, name: 'Renk örtüsü', lock: true });
    b.rect(m, m, W, b.h - m * 2, null, { stroke: b.p.ink, sw: 0.8, op: 0.5, name: 'İnce çerçeve' });
    b.text(c.tag, { x: m, y: b.h * 0.2, w: W, size: 10, weight: '700', ls: 3, upper: true, align: 'center', color: b.p.acc, name: 'Etiket' });
    let y = b.text(c.title, { x: m + 16, y: b.h * 0.42, w: W - 32, size: b.fmt === 'story' ? 50 : 42, weight: '800', font: 'Montserrat', align: 'center', lh: 1.05, maxH: b.h * 0.3, vc: true, name: 'Başlık' });
    if (c.sub) y = b.text(c.sub, { x: m + 30, y: y + 10, w: W - 60, size: 12.5, align: 'center', color: b.p.mute, lh: 1.4, maxH: b.h * 0.12, name: 'Alt başlık' });
    const line = [c.date, c.time, c.place].filter(Boolean).join('  |  ');
    if (line) { mctx.font = '700 10.5px "Montserrat"'; const lw = Math.min(W - 20, mctx.measureText(line).width + 44); b.rect(b.w / 2 - lw / 2, y + 18, lw, 30, b.p.ink, { rx: 15, name: 'Bilgi zemini' }); b.text(line, { x: b.w / 2 - lw / 2 + 10, y: y + 25.5, w: lw - 20, size: 10.5, weight: '700', color: b.p.deep, align: 'center', lines: 1, min: 7, name: 'Tarih, saat, yer' }); }
    b.foot({ color: b.p.ink, align: 'center', line: false, y: b.h - m - 18 });
  };
  // 8) Alıntı / söz
  L.quote = (b, c, img) => {
    const m = M(b), W = b.w - m * 2;
    b.bg = b.p.bg; if (img) { b.photo(img, b.w * 0.6, 0, b.w * 0.4, b.h, { name: 'Fotoğraf' }); b.rect(b.w * 0.6, 0, b.w * 0.4, b.h, null, { grad: [b.p.bg, b.p.bg, 0], ga: 1, gb: 0, name: 'Geçiş', lock: true }); }
    b.text('“', { x: m - 6, y: m - 10, w: 120, size: 150, weight: '700', font: 'Playfair Display', color: b.p.acc, lh: 1, name: 'Tırnak' });
    let y = b.text(c.title, { x: m, y: b.h * 0.3, w: img ? W * 0.68 : W, size: 30, weight: '500', italic: true, font: 'Cormorant Garamond', lh: 1.22, maxH: b.h * 0.42, name: 'Söz' });
    b.rect(m, y + 18, 40, 2, b.p.acc, { name: 'Çizgi' });
    y = b.text(c.speaker || '', { x: m, y: y + 30, w: img ? W * 0.68 : W, size: 13, weight: '700', name: 'Söz sahibi' });
    if (c.role) b.text(c.role, { x: m, y: y + 2, w: img ? W * 0.68 : W, size: 10, color: b.p.mute, name: 'Unvan' });
    b.foot({ color: b.p.mute, w: img ? W * 0.68 : W });
  };
  // 9) Kandil / dinî gün: gece gökyüzü, hilal, yıldızlar
  L.kandil = (b, c, img) => {
    const m = M(b), W = b.w - m * 2;
    if (img) { b.photo(img, 0, 0, b.w, b.h, { name: 'Gece fotoğrafı' }); b.rect(0, 0, b.w, b.h, null, { grad: [0, 0, 90, [0, b.p.deep, 0.92], [0.5, b.p.deep, 0.35], [1, b.p.deep, 0.9]], name: 'Gece örtüsü', lock: true }); }
    else b.rect(0, 0, b.w, b.h, null, { grad: [b.p.deep, b.p.bg, 90], name: 'Zemin', lock: true });
    b.sparkles(0, 0, b.w, b.h * 0.5, '#fff6d8', 60, 11);
    const r = Math.min(b.w, b.h) * 0.11; b.crescent(b.w / 2 - r, m + 8, r, b.p.acc, { name: 'Hilal' }); b.star(b.w / 2 + r * 0.9, m + 8 + r * 0.7, r * 0.28, b.p.acc);
    let y = m + r * 2 + 30;
    b.text(c.tag || 'Hayırlı Kandiller', { x: m, y, w: W, size: 12, weight: '600', ls: 3.2, upper: true, align: 'center', color: b.p.acc, name: 'Etiket' }); y += 26;
    y = b.text(c.title, { x: m, y, w: W, size: b.fmt === 'story' ? 58 : 50, weight: '700', font: 'Playfair Display', align: 'center', lh: 1.06, maxH: b.h * 0.26, name: 'Başlık' });
    b.star(b.w / 2, y + 18, 7, b.p.acc, { op: 0.9 });
    if (c.sub) b.text(c.sub, { x: m + 14, y: y + 36, w: W - 28, size: 13, italic: true, font: 'Cormorant Garamond', weight: '500', align: 'center', color: b.p.mute, lh: 1.4, maxH: b.h * 0.18, name: 'Mesaj' });
    b.foot({ color: b.p.mute, align: 'center', line: false, unit: '' });
  };
  // 10) Sertifika (A4 yatay)
  L.certificate = (b, c) => {
    const m = 18, W = b.w - m * 2;
    b.bg = b.p.bg; b.rect(m, m, W, b.h - m * 2, null, { stroke: b.p.acc, sw: 2, name: 'Çerçeve' }); b.rect(m + 6, m + 6, W - 12, b.h - m * 2 - 12, null, { stroke: b.p.acc, sw: 0.6, name: 'İç çerçeve' });
    b.pattern(m + 8, m + 8, 46, b.h - m * 2 - 16, b.p.acc, { s: 23, op: 0.35 }); b.pattern(b.w - m - 54, m + 8, 46, b.h - m * 2 - 16, b.p.acc, { s: 23, op: 0.35 });
    const x = m + 70, w = W - 140; let y = m + 26;
    b.text(ORG, { x, y, w, size: 9, weight: '700', ls: 2.6, align: 'center', color: b.p.acc, name: 'Kurum adı' }); y += 22;
    y = b.text(c.tag || 'KATILIM BELGESİ', { x, y, w, size: 30, weight: '700', font: 'Cinzel', align: 'center', lh: 1.05, maxH: 40, name: 'Belge türü' });
    y = b.text('Sayın', { x, y: y + 12, w, size: 10, italic: true, font: 'Cormorant Garamond', align: 'center', color: b.p.mute, name: 'Hitap' });
    y = b.text(c.speaker || 'Ad SOYAD', { x, y: y + 2, w, size: 30, font: 'Great Vibes', weight: '400', align: 'center', lh: 1.1, maxH: 44, name: 'Ad soyad' });
    b.rect(b.w / 2 - 110, y + 2, 220, 0.8, b.p.acc, { name: 'Ad çizgisi' });
    y = b.text(c.sub || ('“' + c.title + '” etkinliğine katılımınız için teşekkür ederiz.'), { x: x + 20, y: y + 12, w: w - 40, size: 10, align: 'center', color: b.p.ink, lh: 1.45, maxH: 44, name: 'Açıklama' });
    const sy = b.h - m - 66;
    [[b.w * 0.28, c.sign1 || 'Prof. Dr. Ad Soyad', c.sign1r || 'Rektör'], [b.w * 0.72, c.sign2 || 'Ad Soyad', c.sign2r || 'Etkinlik Koordinatörü']].forEach(([cx, n, r]) => { b.rect(cx - 60, sy + 14, 120, 0.8, b.p.ink, { op: 0.6, name: 'İmza çizgisi' }); b.text(n, { x: cx - 70, y: sy + 20, w: 140, size: 9.5, weight: '700', align: 'center', lines: 1, name: 'İmza adı' }); b.text(r, { x: cx - 70, y: sy + 33, w: 140, size: 8, color: b.p.mute, align: 'center', lines: 1, name: 'İmza unvanı' }); });
    b.circle(b.w / 2, sy + 22, 22, b.p.acc, { name: 'Mühür' }); b.star(b.w / 2, sy + 22, 14, b.p.bg, { op: 0.9 });
    b.text(c.date || '', { x: b.w / 2 - 60, y: sy - 14, w: 120, size: 8.5, align: 'center', color: b.p.mute, name: 'Tarih' });
  };
  // 11) Sunum kapağı (16:9)
  L.slideCover = (b, c, img) => {
    const m = 26, tw = b.w * 0.55;
    b.rect(0, 0, b.w, b.h, b.p.bg, { name: 'Zemin', lock: true });
    b.photo(img, b.w * 0.55, 0, b.w * 0.45, b.h, { name: 'Fotoğraf' });
    b.svg(b.w * 0.5, 0, b.w * 0.1, b.h, `<polygon points="0,0 ${b.w * 0.1},0 0,${b.h}" fill="${b.p.bg}"/>`, 'Eğik geçiş', { lock: true });
    b.rect(m, m, 34, 2.5, b.p.acc, { name: 'Vurgu' });
    b.text(c.tag, { x: m, y: m + 8, w: tw - m, size: 7.5, weight: '700', ls: 2, upper: true, color: b.p.acc, name: 'Etiket' });
    let y = b.text(c.title, { x: m, y: b.h * 0.3, w: tw - m - 8, size: 26, weight: '800', font: c.font || 'Montserrat', lh: 1.05, maxH: b.h * 0.38, name: 'Başlık' });
    if (c.sub) y = b.text(c.sub, { x: m, y: y + 6, w: tw - m - 14, size: 9, color: b.p.mute, lh: 1.4, maxH: 40, name: 'Alt başlık' });
    if (c.speaker) b.text(c.speaker, { x: m, y: y + 12, w: tw - m - 14, size: 8.5, weight: '700', lh: 1.3, name: 'Sunan' });
    b.foot({ y: b.h - 18, x: m, w: tw - m - 10, size: 6.5, color: b.p.mute, line: false });
  };
  // 12) Sunum bölüm/içerik
  L.slideSection = (b, c) => {
    const m = 28; b.rect(0, 0, b.w, b.h, null, { grad: [b.p.bg, b.p.deep, 0], name: 'Zemin', lock: true });
    b.pattern(b.w * 0.62, 0, b.w * 0.38, b.h, b.p.acc, { s: 34, op: 0.12 });
    b.text(c.num || '01', { x: m, y: b.h * 0.18, w: 160, size: 74, weight: '700', font: 'Oswald', color: b.p.acc, lh: 1, name: 'Bölüm numarası' });
    let y = b.text(c.title, { x: m, y: b.h * 0.5, w: b.w * 0.6, size: 24, weight: '700', lh: 1.1, maxH: b.h * 0.26, name: 'Başlık' });
    if (c.sub) b.text(c.sub, { x: m, y: y + 6, w: b.w * 0.55, size: 9, color: b.p.mute, lh: 1.4, maxH: 40, name: 'Açıklama' });
    b.foot({ y: b.h - 18, x: m, w: b.w - m * 2, size: 6.5, color: b.p.mute, line: false });
  };
  // 13) Bilgi kartı (carousel/infografik)
  L.info = (b, c) => {
    const m = M(b), W = b.w - m * 2; b.bg = b.p.bg;
    b.rect(0, 0, b.w, b.h * 0.36, b.p.deep, { name: 'Üst bant' }); b.pattern(0, 0, b.w, b.h * 0.36, b.p.acc, { s: 42, op: 0.1 });
    b.text(c.tag, { x: m, y: m, w: W, size: 9.5, weight: '700', ls: 2.4, upper: true, color: b.p.acc, name: 'Etiket' });
    b.text(c.title, { x: m, y: m + 22, w: W, size: 34, weight: '800', lh: 1.08, maxH: b.h * 0.36 - m - 30, color: light(b.p.deep) ? b.p.ink : '#ffffff', name: 'Başlık' });
    let y = b.h * 0.36 + m * 0.9; const g0 = b.mark();
    (c.items || []).slice(0, 4).forEach((it, i) => {
      b.circle(m + 18, y + 18, 18, b.p.acc, { name: 'Numara zemini' });
      b.text(String(i + 1), { x: m, y: y + 8, w: 36, size: 16, weight: '800', color: light(b.p.acc) ? b.p.deep : '#ffffff', align: 'center', lines: 1, name: 'Numara' });
      y = Math.max(y + 40, b.text(it, { x: m + 52, y: y + 6, w: W - 52, size: 16, weight: '600', color: b.p.ink, lh: 1.32, maxH: 64, name: 'Madde ' + (i + 1) })) + 18;
    });
    b.center(g0, b.h * 0.36 + m * 0.7, b.h - m - 34, 0.4);
    b.foot({ color: b.p.mute, unit: c.unit });
  };
  // 14) Yaka kartı
  L.badge = (b, c, img) => {
    const m = 30, W = b.w - m * 2; b.bg = '#ffffff';
    b.rect(0, 0, b.w, b.h * 0.34, b.p.bg, { name: 'Üst bant' }); b.pattern(0, 0, b.w, b.h * 0.34, b.p.acc, { s: 40, op: 0.14 });
    b.rect(b.w / 2 - 40, 18, 80, 10, '#ffffff', { rx: 5, op: 0.85, name: 'Askı deliği' });
    b.text(c.tag || 'KATILIMCI', { x: m, y: 48, w: W, size: 12, weight: '700', ls: 3, align: 'center', color: '#ffffff', name: 'Rol' });
    b.text(c.title, { x: m, y: 70, w: W, size: 20, weight: '700', align: 'center', color: '#ffffff', lh: 1.15, maxH: b.h * 0.34 - 80, name: 'Etkinlik' });
    const r = 104, cy = b.h * 0.34 + 36; b.circle(b.w / 2, cy, r + 7, '#ffffff', { name: 'Foto halkası' }); b.circle(b.w / 2, cy, r + 7, null, { stroke: b.p.acc, sw: 2, name: 'Altın halka' });
    b.photo(img, b.w / 2 - r, cy - r, r * 2, r * 2, { shape: 'circle', name: 'Katılımcı fotoğrafı' });
    let y = cy + r + 34;
    y = b.text(c.speaker || 'Ad SOYAD', { x: m, y, w: W, size: 36, weight: '800', align: 'center', color: '#14141a', lh: 1.1, maxH: 80, name: 'Ad soyad' });
    b.rect(b.w / 2 - 30, y + 12, 60, 3, b.p.acc, { rx: 1.5, name: 'Çizgi' }); b.text(c.role || 'Birim / Kurum', { x: m, y: y + 26, w: W, size: 17, align: 'center', color: '#55555f', lh: 1.3, maxH: 40, name: 'Birim' });
    b.rect(0, b.h - 64, b.w, 64, b.p.deep, { name: 'Alt bant' });
    b.text([c.date, c.place].filter(Boolean).join('  ·  '), { x: m, y: b.h - 52, w: W, size: 11, weight: '600', align: 'center', color: '#ffffff', lines: 1, min: 7, name: 'Tarih ve yer' });
    b.text(ORG, { x: m, y: b.h - 30, w: W, size: 9, weight: '700', ls: 2, align: 'center', color: b.p.acc, lines: 1, min: 6, name: 'Kurum adı' });
  };
  // 15) YouTube küçük resmi
  L.thumb = (b, c, img) => {
    b.photo(img, b.w * 0.42, 0, b.w * 0.58, b.h, { name: 'Fotoğraf' });
    b.rect(0, 0, b.w * 0.62, b.h, null, { grad: [b.p.bg, b.p.bg, 0], ga: 1, gb: 0, name: 'Geçiş', lock: true }); b.rect(0, 0, b.w * 0.46, b.h, b.p.bg, { name: 'Renk alanı', lock: true });
    b.rect(18, 18, 60, 18, b.p.acc, { rx: 4, name: 'Rozet' }); b.text(c.tag || 'CANLI', { x: 18, y: 21, w: 60, size: 9, weight: '800', align: 'center', color: b.p.deep, lines: 1, name: 'Rozet metni' });
    b.text(c.title, { x: 18, y: 48, w: b.w * 0.5, size: 40, weight: '400', font: 'Anton', upper: true, lh: 1.08, maxH: b.h - 90, name: 'Başlık' });
    if (c.speaker) b.text(c.speaker, { x: 18, y: b.h - 34, w: b.w * 0.48, size: 10, weight: '700', color: b.p.acc, lines: 1, min: 6, name: 'Konuşmacı' });
  };
  // 16) Duyuru: büyük tarih rozeti, başlık, metin
  L.announce = (b, c) => {
    const m = M(b), W = b.w - m * 2; b.bg = b.p.bg;
    b.rect(0, 0, 10, b.h, b.p.acc, { name: 'Kenar şeridi' });
    b.rect(m, m, 74, 22, b.p.acc, { rx: 11, name: 'Duyuru rozeti' }); b.text(c.tag || 'DUYURU', { x: m, y: m + 4.5, w: 74, size: 9.5, weight: '800', ls: 1.4, align: 'center', color: b.p.bg === '#ffffff' || b.p.bg === '#f4ecdf' ? '#ffffff' : b.p.deep, lines: 1, name: 'Rozet metni' });
    const g0 = b.mark();
    let y = b.text(c.title, { x: m, y: m + 48, w: W, size: 50, weight: '800', lh: 1.04, maxH: b.h * 0.36, name: 'Başlık' });
    b.rect(m, y + 14, 56, 4, b.p.acc, { rx: 2, name: 'Vurgu' });
    if (c.sub) y = b.text(c.sub, { x: m, y: y + 32, w: W * 0.94, size: 15, color: b.p.mute, lh: 1.5, maxH: b.h * 0.24, name: 'Açıklama' });
    if (c.date) {
      const by = y + 26;
      b.rect(m, by, W, 74, b.p.soft, { rx: 12, name: 'Bilgi kutusu' });
      meta(b, c, m + 16, by + 16, W - 32, { acc: b.p.acc, ink: b.p.ink, size: 12.5 });
    }
    b.center(g0, m + 40, b.h - m - 36, 0.42);
    b.star(b.w - m - 6, m + 18, 34, b.p.acc, { op: 0.14 });
    b.foot({ color: b.p.mute, unit: c.unit });
  };
  // 17) Anma (siyah-beyaz, sade)
  L.anma = (b, c, img) => {
    const m = M(b), W = b.w - m * 2; b.bg = '#111114';
    if (img) { b.photo(img, 0, 0, b.w, b.h * 0.56, { name: 'Fotoğraf', op: 0.9 }); b.rect(0, b.h * 0.2, b.w, b.h * 0.36, null, { grad: ['#111114', '#111114', 90], ga: 0, gb: 1, name: 'Geçiş', lock: true }); }
    b.rect(b.w / 2 - 0.5, b.h * 0.58, 1, 28, '#e5e5e5', { op: 0.6, name: 'Çizgi' });
    let y = b.text(c.tag || 'SAYGI VE RAHMETLE ANIYORUZ', { x: m, y: b.h * 0.58 + 40, w: W, size: 10, weight: '600', ls: 3, align: 'center', color: '#bdbdbd', name: 'Etiket' });
    y = b.text(c.title, { x: m, y: y + 12, w: W, size: 38, weight: '700', font: 'Playfair Display', align: 'center', color: '#ffffff', lh: 1.08, maxH: b.h * 0.2, name: 'Başlık' });
    if (c.sub) b.text(c.sub, { x: m + 10, y: y + 12, w: W - 20, size: 12, italic: true, font: 'Cormorant Garamond', weight: '500', align: 'center', color: '#c8c8c8', lh: 1.4, maxH: b.h * 0.14, name: 'Mesaj' });
    b.foot({ color: '#9a9a9a', align: 'center', line: false });
  };
  // 18) Manşet / banner (3:1)
  L.banner = (b, c, img) => {
    b.photo(img, b.w * 0.4, 0, b.w * 0.6, b.h, { name: 'Fotoğraf' });
    b.rect(b.w * 0.3, 0, b.w * 0.3, b.h, null, { grad: [b.p.bg, b.p.bg, 0], ga: 1, gb: 0, name: 'Geçiş', lock: true }); b.rect(0, 0, b.w * 0.42, b.h, b.p.bg, { name: 'Renk alanı', lock: true });
    b.text(c.tag, { x: 20, y: 22, w: b.w * 0.5, size: 7.5, weight: '700', ls: 2, upper: true, color: b.p.acc, name: 'Etiket' });
    const y = b.text(c.title, { x: 20, y: 38, w: b.w * 0.5, size: 22, weight: '800', lh: 1.05, maxH: 70, name: 'Başlık' });
    const line = [c.date, c.place].filter(Boolean).join('  ·  '); if (line) b.text(line, { x: 20, y: y + 6, w: b.w * 0.5, size: 8.5, weight: '600', color: b.p.mute, lines: 1, min: 6, name: 'Tarih ve yer' });
  };

  /* ölçülü bilgi hapı: metne göre genişler */
  function pill(b, txt, cx, y, maxW) { mctx.font = '700 10.5px "Montserrat"'; const lw = Math.min(maxW, mctx.measureText(txt).width + 44); b.rect(cx - lw / 2, y, lw, 30, b.p.acc, { rx: 15, name: 'Bilgi zemini' }); b.text(txt, { x: cx - lw / 2 + 10, y: y + 7.5, w: lw - 20, size: 10.5, weight: '700', align: 'center', color: light(b.p.acc) ? b.p.deep : '#ffffff', lines: 1, min: 7, name: 'Bilgi' }); return y + 30; }
  // 19) Mardin kemeri: sivri kemer biçimli fotoğraf penceresi
  const archPath = (x0, ys, aw, yb) => { const R = aw * 0.86, top = ys - Math.sqrt(R * R - (R - aw / 2) ** 2); return { d: `M${x0.toFixed(1)},${yb.toFixed(1)} L${x0.toFixed(1)},${ys.toFixed(1)} A${R.toFixed(1)},${R.toFixed(1)} 0 0 1 ${(x0 + aw / 2).toFixed(1)},${top.toFixed(1)} A${R.toFixed(1)},${R.toFixed(1)} 0 0 1 ${(x0 + aw).toFixed(1)},${ys.toFixed(1)} L${(x0 + aw).toFixed(1)},${yb.toFixed(1)} Z`, top }; };
  L.arch = (b, c, img) => {
    const m = M(b), W = b.w - m * 2, land = b.w / b.h > 1.2; b.bg = b.p.bg;
    const aw = land ? b.w * 0.34 : W * 0.78, ax = land ? b.w - m - aw : (b.w - aw) / 2, ys = land ? b.h * 0.42 : m + aw * 0.62, yb = land ? b.h - m : ys + (b.fmt === 'story' ? b.h * 0.3 : b.fmt === 'kare' ? b.h * 0.2 : b.h * 0.26);
    const a = archPath(ax, ys, aw, yb);
    b.photo(img, ax, a.top, aw, yb - a.top, { name: 'Kemer fotoğrafı' });
    b.svg(0, 0, b.w, b.h, `<path fill-rule="evenodd" fill="${b.p.bg}" d="M0,0 H${b.w} V${b.h} H0 Z ${a.d}"/>`, 'Kemer maskesi', { lock: true });
    b.pattern(0, 0, b.w, b.h, b.p.acc, { s: Math.round(b.w / 9), op: 0.07 });
    b.svg(0, 0, b.w, b.h, `<path fill="none" stroke="${b.p.acc}" stroke-width="1.4" d="${a.d}"/>`, 'Kemer çizgisi', { lock: true });
    const x = land ? m : m, tw = land ? b.w - aw - m * 3 : W; let y = land ? m + 6 : yb + 22; const g0 = b.mark();
    b.text(c.tag, { x, y, w: tw, size: 9.5, weight: '700', ls: 2.6, upper: true, color: b.p.acc, align: land ? 'left' : 'center', name: 'Etiket' });
    y = b.text(c.title, { x, y: y + 20, w: tw, size: land ? 28 : b.fmt === 'story' ? 40 : 34, weight: '700', font: 'Playfair Display', align: land ? 'left' : 'center', lh: 1.08, maxH: land ? b.h * 0.45 : b.h * 0.2, name: 'Başlık' });
    if (c.sub) y = b.text(c.sub, { x, y: y + 8, w: tw, size: land ? 10 : 12, color: b.p.mute, align: land ? 'left' : 'center', lh: 1.4, maxH: b.h * 0.12, name: 'Alt başlık' });
    const line = [c.date, c.time, c.place].filter(Boolean).join('  ·  ');
    if (line) b.text(line, { x, y: y + 12, w: tw, size: land ? 9.5 : 11, weight: '600', align: land ? 'left' : 'center', lh: 1.4, maxH: 40, name: 'Tarih, saat, yer' });
    if (!land) b.center(g0, yb + 14, b.h - m - 30, 0.4);
    b.foot({ color: b.p.mute, align: land ? 'left' : 'center', line: false, w: land ? tw : W });
  };
  // 20) Büyük rakam: başarı, istatistik
  L.stat = (b, c, img) => {
    const m = M(b), W = b.w - m * 2, land = b.w / b.h > 1.2;
    b.rect(0, 0, b.w, b.h, null, { grad: [b.p.bg, b.p.deep, 110], name: 'Zemin', lock: true });
    if (land) {
      b.pattern(0, 0, b.w * 0.5, b.h, b.p.acc, { s: 34, op: 0.08 });
      b.text(c.num, { x: m, y: b.h / 2 - 6, w: b.w * 0.46 - m, size: b.h * 0.4, weight: '400', font: 'Anton', color: b.p.acc, lh: 1.08, lines: 1, vc: true, name: 'Büyük rakam' });
      const x = b.w * 0.52, tw = b.w - x - m, g0 = b.mark();
      b.text(c.tag, { x, y: 0, w: tw, size: 7.5, weight: '700', ls: 2, upper: true, color: b.p.acc, name: 'Etiket' });
      let y = b.text(c.title, { x, y: 16, w: tw, size: 20, weight: '800', lh: 1.1, maxH: b.h * 0.34, name: 'Başlık' });
      if (c.sub) b.text(c.sub, { x, y: y + 6, w: tw, size: 9, color: b.p.mute, lh: 1.4, maxH: b.h * 0.26, name: 'Açıklama' });
      b.center(g0, m, b.h - m - 20, 0.5);
      b.foot({ y: b.h - 18, x: m, w: W, size: 6.5, color: b.p.mute, line: false }); return;
    }
    const top = img ? b.h * 0.62 : b.h;
    if (img) { b.photo(img, 0, b.h * 0.62, b.w, b.h * 0.38, { name: 'Fotoğraf' }); b.rect(0, b.h * 0.62, b.w, b.h * 0.38, null, { grad: [0, 0, 90, [0, b.p.deep, 1], [0.6, b.p.deep, 0.35], [1, b.p.deep, 0.1]], name: 'Geçiş', lock: true }); }
    const g0 = b.mark();
    b.text(c.tag, { x: m, y: m, w: W, size: 10, weight: '700', ls: 2.6, upper: true, color: b.p.acc, name: 'Etiket' });
    let y = b.text(c.num, { x: m - 3, y: m + 46, w: W, size: b.fmt === 'story' ? 180 : 140, weight: '400', font: 'Anton', color: b.p.acc, lh: 1.08, lines: 1, name: 'Büyük rakam' });
    y = b.text(c.title, { x: m, y: y + 2, w: W * 0.9, size: 30, weight: '800', lh: 1.08, maxH: b.h * 0.2, name: 'Başlık' });
    if (c.sub) y = b.text(c.sub, { x: m, y: y + 10, w: W * 0.85, size: 12.5, color: b.p.mute, lh: 1.45, maxH: b.h * 0.12, name: 'Açıklama' });
    if (c.items) { const n = c.items.length, gw = (W - (n - 1) * 10) / n, by = y + 22; c.items.forEach(([k, v], i) => { const bx = m + i * (gw + 10); b.rect(bx, by, gw, 62, b.p.ink, { rx: 10, op: 0.08, name: 'Kutu' }); b.text(k, { x: bx + 10, y: by + 8, w: gw - 20, size: 24, weight: '400', font: 'Anton', color: b.p.ink, lh: 1.08, lines: 1, name: 'Rakam' }); b.text(v, { x: bx + 10, y: by + 40, w: gw - 20, size: 9, weight: '600', color: b.p.mute, lines: 1, min: 6, name: 'Açıklama' }); }); }
    b.center(g0, m, (img ? top - 16 : b.h - m - 30), img ? 0.5 : 0.42);
    b.foot({ color: b.p.mute, unit: c.unit });
  };
  // 21) Geri sayım
  L.countdown = (b, c, img) => {
    const m = M(b), W = b.w - m * 2;
    if (img) { b.photo(img, 0, 0, b.w, b.h, { name: 'Fotoğraf' }); b.rect(0, 0, b.w, b.h, b.p.deep, { op: 0.84, name: 'Örtü', lock: true }); } else b.rect(0, 0, b.w, b.h, null, { grad: [b.p.bg, b.p.deep, 90], name: 'Zemin', lock: true });
    const r = Math.min(b.w * 0.3, b.h * 0.19), cx = b.w / 2, cy = b.h * 0.42; const g0 = b.mark();
    b.circle(cx, cy, r + 14, null, { stroke: b.p.acc, sw: 0.8, op: 0.5, name: 'Dış halka' }); b.circle(cx, cy, r, null, { stroke: b.p.acc, sw: 3, name: 'Halka' });
    b.text(c.tag || 'SON', { x: m, y: cy - r - 46, w: W, size: 11, weight: '700', ls: 3, upper: true, align: 'center', color: b.p.acc, name: 'Etiket' });
    b.text(c.num, { x: cx - r, y: cy - r * 0.12, w: r * 2, size: r * 1.15, weight: '700', font: 'Oswald', align: 'center', lh: 1, vc: true, lines: 1, name: 'Sayı' });
    b.text(c.unitw || 'GÜN', { x: cx - r, y: cy + r * 0.42, w: r * 2, size: 14, weight: '700', ls: 4, align: 'center', color: b.p.acc, lines: 1, name: 'Birim' });
    let y = b.text(c.title, { x: m, y: cy + r + 30, w: W, size: b.fmt === 'kare' ? 26 : 30, weight: '800', align: 'center', lh: 1.08, maxH: b.h * 0.16, name: 'Başlık' });
    const line = [c.date, c.place].filter(Boolean).join('  ·  ');
    if (line) pill(b, line, cx, y + 16, W);
    b.center(g0, m, b.h - m - 34, b.fmt === 'story' ? 0.44 : 0.5);
    b.foot({ color: b.p.mute, align: 'center', line: false });
  };
  // 22) Program akışı
  L.agenda = (b, c) => {
    const m = M(b), W = b.w - m * 2; b.bg = b.p.bg; const hb = b.h * 0.27;
    b.rect(0, 0, b.w, hb, b.p.deep, { name: 'Üst bant' }); b.pattern(0, 0, b.w, hb, b.p.acc, { s: 40, op: 0.1 });
    const hc = light(b.p.deep) ? b.p.ink : '#ffffff';
    b.text(c.tag || 'PROGRAM', { x: m, y: m * 0.8, w: W, size: 9.5, weight: '700', ls: 2.6, upper: true, color: b.p.acc, name: 'Etiket' });
    let y = b.text(c.title, { x: m, y: m * 0.8 + 20, w: W, size: 28, weight: '800', lh: 1.08, color: hc, maxH: hb - m * 0.8 - 46, name: 'Başlık' });
    b.text([c.date, c.place].filter(Boolean).join('  ·  '), { x: m, y: Math.min(y + 8, hb - 24), w: W, size: 10.5, weight: '600', color: hc, op: 0.85, lines: 1, min: 7, name: 'Tarih ve yer' });
    const items = (c.items || []).slice(0, 7), top = hb + m * 0.7, bot = b.h - m - 34, rh = Math.min(58, (bot - top) / items.length);
    items.forEach(([t, s, d], i) => {
      const ry = top + i * rh;
      if (i) b.rect(m, ry - 1, W, 0.8, b.p.mute, { op: 0.3, name: 'Ayırıcı' });
      b.text(t, { x: m, y: ry + rh * 0.18, w: 74, size: Math.min(18, rh * 0.36), weight: '700', font: 'Oswald', color: b.p.acc, lines: 1, name: 'Saat' });
      const e = b.text(s, { x: m + 86, y: ry + rh * (d ? 0.14 : 0.2), w: W - 86, size: Math.min(13.5, rh * 0.28), weight: '700', lh: 1.2, lines: d ? 1 : 2, name: 'Oturum' });
      if (d) b.text(d, { x: m + 86, y: e + 2, w: W - 86, size: Math.min(10.5, rh * 0.21), color: b.p.mute, lines: 1, min: 6, name: 'Ayrıntı' });
    });
    b.foot({ color: b.p.mute, unit: c.unit });
  };
  // 23) Panel: üç konuşmacı
  L.panel = (b, c, img, imgOf) => {
    const m = M(b), W = b.w - m * 2;
    b.rect(0, 0, b.w, b.h, null, { grad: [b.p.bg, b.p.deep, 135], name: 'Zemin', lock: true });
    b.pattern(0, 0, b.w, b.h * 0.4, b.p.acc, { s: 44, op: 0.08 });
    const g0 = b.mark();
    b.text(c.tag || 'PANEL', { x: m, y: m, w: W, size: 10, weight: '700', ls: 2.8, upper: true, color: b.p.acc, align: 'center', name: 'Etiket' });
    let y = b.text(c.title, { x: m, y: m + 22, w: W, size: 32, weight: '700', font: 'Playfair Display', align: 'center', lh: 1.08, maxH: b.h * 0.22, name: 'Başlık' });
    const ps = (c.people || []).slice(0, 3), n = ps.length, cw = W / n, r = Math.min(cw * 0.36, 52), py = y + 26;
    let lowest = py;
    ps.forEach(([k, nm, rl], i) => {
      const cx = m + cw * i + cw / 2;
      b.circle(cx, py + r, r + 5, null, { stroke: b.p.acc, sw: 1.4, name: 'Halka' });
      b.photo(imgOf(k), cx - r, py, r * 2, r * 2, { shape: 'circle', name: 'Konuşmacı ' + (i + 1) });
      const e = b.text(nm, { x: cx - cw / 2 + 4, y: py + r * 2 + 14, w: cw - 8, size: 12, weight: '700', align: 'center', lh: 1.2, maxH: 32, name: 'Ad ' + (i + 1) });
      lowest = Math.max(lowest, b.text(rl, { x: cx - cw / 2 + 4, y: e + 2, w: cw - 8, size: 9, color: b.p.mute, align: 'center', lh: 1.25, maxH: 24, name: 'Unvan ' + (i + 1) }));
    });
    if (c.mod) lowest = b.text('Moderatör: ' + c.mod, { x: m, y: lowest + 14, w: W, size: 10.5, italic: true, font: 'Cormorant Garamond', weight: '500', align: 'center', color: b.p.mute, lines: 1, min: 7, name: 'Moderatör' });
    const line = [c.date, c.time, c.place].filter(Boolean).join('  ·  ');
    if (line) pill(b, line, b.w / 2, lowest + 16, W);
    b.center(g0, m, b.h - m - 30, 0.45);
    b.foot({ color: b.p.mute, align: 'center', line: false });
  };
  // 24) Modern geometrik (öğrenci toplulukları, şenlik)
  L.bauhaus = (b, c) => {
    const m = M(b), W = b.w - m * 2; b.bg = b.p.bg; const s = Math.min(b.w, b.h);
    b.circle(b.w * 0.82, b.h * 0.2, s * 0.32, b.p.acc, { name: 'Daire' });
    b.svg(0, b.h * 0.16, s * 0.5, s * 0.5, `<path d="M0,0 A${s * 0.5},${s * 0.5} 0 0 1 ${s * 0.5},${s * 0.5} L0,${s * 0.5} Z" fill="${b.p.soft}"/>`, 'Çeyrek daire');
    b.rect(b.w * 0.5, b.h * 0.34, s * 0.2, s * 0.2, b.p.ink, { op: 0.9, name: 'Kare' });
    b.svg(b.w * 0.2, b.h * 0.04, s * 0.18, s * 0.18, `<polygon points="0,${s * 0.18} ${s * 0.09},0 ${s * 0.18},${s * 0.18}" fill="${b.p.deep}"/>`, 'Üçgen');
    const y0 = b.h * 0.56, g0 = b.mark();
    const tg = String(c.tag || '').toLocaleUpperCase('tr-TR');
    if (tg) { mctx.font = '800 10px "Montserrat"'; const tw = Math.min(W, mctx.measureText(tg).width + tg.length * 1.8 + 24); b.rect(m, y0, tw, 22, b.p.acc, { rx: 11, name: 'Etiket zemini' }); b.text(tg, { x: m, y: y0 + 5.5, w: tw, size: 10, weight: '800', ls: 1.8, align: 'center', color: light(b.p.acc) ? b.p.deep : '#ffffff', lines: 1, min: 6, name: 'Etiket' }); }
    let y = b.text(c.title, { x: m, y: y0 + 34, w: W, size: b.fmt === 'story' ? 58 : 50, weight: '800', lh: 0.98, ls: -1, maxH: b.h * 0.24, name: 'Başlık' });
    if (c.sub) y = b.text(c.sub, { x: m, y: y + 10, w: W * 0.9, size: 13, color: b.p.mute, lh: 1.4, maxH: b.h * 0.1, name: 'Alt başlık' });
    meta(b, c, m, y + 14, W);
    b.center(g0, b.h * 0.46, b.h - m - 36, 1);
    b.foot({ color: b.p.mute, unit: c.unit });
  };
  // 25) Kolaj: bir büyük, iki küçük fotoğraf
  L.collage = (b, c, img, imgOf) => {
    const m = M(b) * 0.6, g = 6, land = b.w / b.h > 1.2; b.bg = b.p.bg;
    const more = (c.more || []).map(imgOf); const gh = land ? b.h - m * 2 : b.h * 0.58;
    if (land) { const w1 = b.w * 0.42; b.photo(img, m, m, w1, gh, { name: 'Fotoğraf 1', shape: 'rounded' }); b.photo(more[0], m + w1 + g, m, b.w * 0.2, (gh - g) / 2, { name: 'Fotoğraf 2', shape: 'rounded' }); b.photo(more[1], m + w1 + g, m + (gh + g) / 2, b.w * 0.2, (gh - g) / 2, { name: 'Fotoğraf 3', shape: 'rounded' }); }
    else { const w1 = (b.w - m * 2 - g) * 0.6, w2 = b.w - m * 2 - g - w1; b.photo(img, m, m, w1, gh, { name: 'Fotoğraf 1', shape: 'rounded' }); b.photo(more[0], m + w1 + g, m, w2, (gh - g) / 2, { name: 'Fotoğraf 2', shape: 'rounded' }); b.photo(more[1], m + w1 + g, m + (gh + g) / 2, w2, (gh - g) / 2, { name: 'Fotoğraf 3', shape: 'rounded' }); }
    const x = land ? b.w * 0.66 + m : M(b), tw = land ? b.w - x - M(b) * 0.7 : b.w - M(b) * 2; let y = land ? M(b) : m + gh + 20; const g0 = b.mark();
    b.text(c.tag, { x, y, w: tw, size: 9.5, weight: '700', ls: 2.4, upper: true, color: b.p.acc, name: 'Etiket' });
    y = b.text(c.title, { x, y: y + 18, w: tw, size: land ? 22 : 32, weight: '800', lh: 1.06, maxH: land ? b.h * 0.5 : b.h * 0.16, name: 'Başlık' });
    if (c.sub) b.text(c.sub, { x, y: y + 8, w: tw, size: land ? 9.5 : 12, color: b.p.mute, lh: 1.4, maxH: land ? b.h * 0.3 : b.h * 0.1, name: 'Alt başlık' });
    if (!land) b.center(g0, m + gh + 14, b.h - M(b) - 30, 0.4);
    b.foot({ color: b.p.mute, x, w: tw, line: !land, unit: land ? '' : c.unit, size: land ? 6.5 : 8.6 });
  };
  // 26) Kontrol listesi (başvuru, ilan)
  L.checklist = (b, c, img) => {
    const m = M(b), W = b.w - m * 2; b.bg = b.p.bg;
    if (img) { b.photo(img, 0, 0, b.w, b.h * 0.3, { name: 'Fotoğraf' }); b.rect(0, 0, b.w, b.h * 0.3, b.p.deep, { op: 0.35, name: 'Örtü', lock: true }); }
    let y = img ? b.h * 0.3 + m * 0.8 : m; const g0 = b.mark();
    b.text(c.tag, { x: m, y, w: W, size: 10, weight: '700', ls: 2.6, upper: true, color: b.p.acc, name: 'Etiket' });
    y = b.text(c.title, { x: m, y: y + 20, w: W, size: 34, weight: '800', lh: 1.06, maxH: b.h * 0.2, name: 'Başlık' }) + 16;
    (c.items || []).slice(0, 5).forEach((it, i) => {
      b.circle(m + 11, y + 11, 11, b.p.acc, { name: 'Onay zemini' });
      b.svg(m + 4, y + 4, 14, 14, `<path d="M2.5,7.5 L6,11 L12,3.5" fill="none" stroke="${light(b.p.acc) ? b.p.deep : '#ffffff'}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`, 'Onay işareti');
      y = Math.max(y + 24, b.text(it, { x: m + 34, y: y + 2, w: W - 34, size: 13.5, weight: '600', lh: 1.32, maxH: 40, name: 'Madde ' + (i + 1) })) + 12;
    });
    if (c.date) { b.rect(m, y + 4, W, 44, b.p.soft, { rx: 10, name: 'Son tarih kutusu' }); b.text((c.dlabel || 'Son başvuru') + ':  ' + c.date, { x: m + 14, y: y + 17, w: W - 28, size: 13, weight: '700', color: b.p.ink, lines: 1, min: 7, name: 'Son tarih' }); if (c.place) b.text(c.place, { x: m, y: y + 56, w: W, size: 11, weight: '600', color: b.p.acc, lines: 1, min: 7, name: 'Bağlantı' }); }
    b.center(g0, img ? b.h * 0.3 + m * 0.6 : m, b.h - m - 34, 0.38);
    b.foot({ color: b.p.mute, unit: c.unit });
  };
  // 27) İsviçre minimal
  L.minimal = (b, c, img) => {
    const m = M(b), W = b.w - m * 2; b.bg = b.p.bg;
    for (let i = 1; i < 4; i++) b.rect(m + W * i / 4, 0, 0.6, b.h, b.p.mute, { op: 0.16, name: 'Izgara', lock: true });
    b.text(c.num || '01', { x: b.w - m - 90, y: m, w: 90, size: 11, weight: '700', align: 'right', color: b.p.acc, lines: 1, name: 'Numara' });
    b.text(c.tag, { x: m, y: m, w: W * 0.6, size: 10, weight: '700', ls: 1.6, upper: true, color: b.p.ink, name: 'Etiket' });
    let y = b.text(c.title, { x: m, y: b.h * 0.2, w: W * 0.92, size: b.fmt === 'story' ? 56 : 46, weight: '700', lh: 1.0, ls: -1.2, maxH: b.h * 0.34, name: 'Başlık' });
    b.rect(m, y + 14, W * 0.25, 3, b.p.acc, { name: 'Vurgu' });
    if (c.sub) y = b.text(c.sub, { x: m, y: y + 30, w: W * 0.5 - 8, size: 11.5, color: b.p.mute, lh: 1.45, maxH: b.h * 0.2, name: 'Açıklama' });
    if (img) { const s = W * 0.5 - 4; b.photo(img, m + W * 0.5 + 4, b.h - m - 40 - s, s, s, { name: 'Fotoğraf' }); }
    const line = [c.date, c.time, c.place].filter(Boolean).join('\n');
    if (line) b.text(line, { x: m, y: b.h - m - 100, w: W * 0.5 - 8, size: 11, weight: '700', lh: 1.45, maxH: 60, bottom: false, name: 'Tarih, saat, yer' });
    b.foot({ color: b.p.mute, unit: c.unit });
  };

  /* ---------------- özel gün simgeleri (100×100 vektör) ---------------- */
  const star5 = (cx, cy, r, rot) => { const p = []; for (let i = 0; i < 10; i++) { const a = (rot || -90) * Math.PI / 180 + Math.PI / 5 * i, rr = i % 2 ? r * 0.4 : r; p.push((cx + rr * Math.cos(a)).toFixed(2) + ',' + (cy + rr * Math.sin(a)).toFixed(2)); } return p.join(' '); };
  const ICON = {
    globe: (s, f) => `<circle cx="50" cy="50" r="40" fill="${f}" opacity=".18"/><circle cx="50" cy="50" r="40" fill="none" stroke="${f}" stroke-width="3.2"/><ellipse cx="50" cy="50" rx="17" ry="40" fill="none" stroke="${f}" stroke-width="2.4"/><path d="M10,50 H90 M15,31 H85 M15,69 H85 M50,10 V90" stroke="${f}" stroke-width="2.4" fill="none"/>`,
    drop: (s, f) => `<path d="M50,6 C50,6 17,45 17,64 A33,33 0 0 0 83,64 C83,45 50,6 50,6 Z" fill="${f}"/><path d="M33,66 A17,17 0 0 0 47,83" fill="none" stroke="${s}" stroke-width="4.5" stroke-linecap="round" opacity=".85"/>`,
    book: (s, f) => `<path d="M50,26 C40,18 24,16 8,18 V80 C24,78 40,80 50,88 Z" fill="${f}"/><path d="M50,26 C60,18 76,16 92,18 V80 C76,78 60,80 50,88 Z" fill="${f}" opacity=".72"/><path d="M18,32 C30,31 38,33 44,37 M18,44 C30,43 38,45 44,49 M18,56 C30,55 38,57 44,61 M56,37 C62,33 70,31 82,32 M56,49 C62,45 70,43 82,44 M56,61 C62,57 70,55 82,56" stroke="${s}" stroke-width="2.2" fill="none" stroke-linecap="round"/>`,
    note: (s, f) => `<path d="M38,72 V24 L80,13 V61" fill="none" stroke="${f}" stroke-width="5.5" stroke-linejoin="round"/><path d="M38,24 L80,13 V25 L38,36 Z" fill="${f}"/><ellipse cx="29" cy="73" rx="12" ry="9" fill="${f}" transform="rotate(-20 29 73)"/><ellipse cx="71" cy="62" rx="12" ry="9" fill="${f}" transform="rotate(-20 71 62)"/>`,
    olive: (s, f) => `<path d="M16,88 C38,66 58,42 84,12" stroke="${s}" stroke-width="3.2" fill="none" stroke-linecap="round"/>` + [[26,70,-95],[36,82,-15],[40,54,-95],[52,64,-15],[54,38,-100],[66,46,-20],[68,22,-105],[80,28,-25]].map(([x, y, a]) => `<ellipse cx="${x}" cy="${y}" rx="11" ry="4.6" fill="${f}" transform="rotate(${a + 60} ${x} ${y})"/>`).join('') + `<circle cx="47" cy="76" r="4.5" fill="${s}"/><circle cx="73" cy="36" r="4" fill="${s}"/>`,
    heart: (s, f) => `<path d="M50,88 C20,66 7,48 7,31 A21,21 0 0 1 50,22 A21,21 0 0 1 93,31 C93,48 80,66 50,88 Z" fill="${f}"/>`,
    pulse: (s, f) => `<path d="M50,88 C20,66 7,48 7,31 A21,21 0 0 1 50,22 A21,21 0 0 1 93,31 C93,48 80,66 50,88 Z" fill="${f}"/><path d="M10,50 H33 L40,36 L48,66 L56,28 L62,50 H90" fill="none" stroke="${s}" stroke-width="4.5" stroke-linejoin="round" stroke-linecap="round"/>`,
    tulip: (s, f) => `<path d="M50,70 C29,65 22,44 28,20 C37,31 44,33 50,12 C56,33 63,31 72,20 C78,44 71,65 50,70 Z" fill="${f}"/><path d="M50,70 V95" stroke="${s}" stroke-width="3.2"/><path d="M50,90 C40,84 30,83 20,72 C34,72 44,77 50,86 Z M50,92 C58,82 68,79 80,80 C72,89 61,92 50,94 Z" fill="${s}"/>`,
    nib: (s, f) => `<path d="M50,6 L80,46 L64,94 H36 L20,46 Z" fill="${f}"/><path d="M50,6 V40" stroke="${s}" stroke-width="3"/><circle cx="50" cy="46" r="7" fill="${s}"/><path d="M36,94 H64" stroke="${s}" stroke-width="4"/>`,
    mic: (s, f) => `<rect x="35" y="6" width="30" height="50" rx="15" fill="${f}"/><path d="M40,20 H60 M40,30 H60 M40,40 H60" stroke="${s}" stroke-width="2" opacity=".6"/><path d="M22,44 A28,28 0 0 0 78,44" fill="none" stroke="${f}" stroke-width="4.5" stroke-linecap="round"/><path d="M50,72 V88 M33,91 H67" stroke="${f}" stroke-width="4.5" stroke-linecap="round"/>`,
    radio: (s, f) => `<path d="M24,34 L72,10" stroke="${f}" stroke-width="4" stroke-linecap="round"/><rect x="8" y="32" width="84" height="56" rx="9" fill="${f}"/><circle cx="33" cy="60" r="15" fill="none" stroke="${s}" stroke-width="3.5"/><circle cx="33" cy="60" r="5" fill="${s}"/><path d="M58,48 H82 M58,59 H82 M58,70 H82" stroke="${s}" stroke-width="3.5" stroke-linecap="round"/>`,
    infinity: (s, f) => `<path d="M50,50 C38,30 12,30 12,50 C12,70 38,70 50,50 C62,30 88,30 88,50 C88,70 62,70 50,50 Z" fill="none" stroke="${f}" stroke-width="10" stroke-linejoin="round"/>`,
    wheat: (s, f) => `<path d="M50,96 V18" stroke="${f}" stroke-width="3"/>` + [26, 38, 50, 62].map(y => `<ellipse cx="41" cy="${y}" rx="7" ry="12" fill="${f}" transform="rotate(-32 41 ${y})"/><ellipse cx="59" cy="${y}" rx="7" ry="12" fill="${f}" transform="rotate(32 59 ${y})"/>`).join('') + `<ellipse cx="50" cy="12" rx="6" ry="11" fill="${f}"/>`,
    flame: (s, f) => `<path d="M50,4 C62,24 82,38 82,60 A32,32 0 0 1 18,60 C18,44 30,34 34,20 C41,32 44,38 50,42 C55,30 51,18 50,4 Z" fill="${f}"/><path d="M50,92 A16,16 0 0 1 34,76 C34,66 44,60 50,50 C56,60 66,66 66,76 A16,16 0 0 1 50,92 Z" fill="${s}" opacity=".92"/>`,
    paw: (s, f) => `<path d="M50,50 C64,50 76,64 74,76 C72,88 60,86 50,84 C40,86 28,88 26,76 C24,64 36,50 50,50 Z" fill="${f}"/><ellipse cx="22" cy="44" rx="8.5" ry="11.5" fill="${f}" transform="rotate(-22 22 44)"/><ellipse cx="39" cy="26" rx="8.5" ry="12" fill="${f}" transform="rotate(-8 39 26)"/><ellipse cx="61" cy="26" rx="8.5" ry="12" fill="${f}" transform="rotate(8 61 26)"/><ellipse cx="78" cy="44" rx="8.5" ry="11.5" fill="${f}" transform="rotate(22 78 44)"/>`,
    candle: (s, f) => `<ellipse cx="50" cy="30" rx="22" ry="26" fill="${s}" opacity=".16"/><path d="M50,8 C59,20 61,29 50,38 C39,29 41,20 50,8 Z" fill="${s}"/><path d="M50,38 V44" stroke="${f}" stroke-width="2"/><rect x="37" y="44" width="26" height="50" rx="3" fill="${f}"/>`,
    ribbon: (s, f) => `<path d="M50,12 C66,12 68,30 61,43 L34,92 L22,84 L44,46 C37,33 35,12 50,12 Z" fill="${f}"/><path d="M50,12 C34,12 32,30 39,43 L66,92 L78,84 L56,46 C63,33 65,12 50,12 Z" fill="${f}" opacity=".78"/><path d="M42,30 C44,22 56,22 58,30" fill="none" stroke="${s}" stroke-width="3" opacity=".5"/>`,
    scales: (s, f) => `<path d="M50,14 V86 M30,90 H70 M16,26 H84" stroke="${f}" stroke-width="4.5" stroke-linecap="round"/><path d="M16,26 L5,56 M16,26 L27,56 M84,26 L73,56 M84,26 L95,56" stroke="${f}" stroke-width="2.4"/><path d="M4,56 A12,9 0 0 0 28,56 Z M72,56 A12,9 0 0 0 96,56 Z" fill="${f}"/><circle cx="50" cy="12" r="6" fill="${f}"/>`,
    pi: (s, f) => `<path d="M14,26 C20,18 28,16 40,16 H88 V30 H70 V74 C70,80 74,83 82,81 L86,92 C72,98 56,94 56,76 V30 H42 V62 C42,80 34,90 24,94 L18,84 C26,78 28,70 28,60 V30 C22,30 20,32 18,36 Z" fill="${f}"/>`,
    ring: (s, f) => `<circle cx="50" cy="50" r="33" fill="none" stroke="${f}" stroke-width="13"/>`,
    balloon: (s, f) => `<ellipse cx="50" cy="38" rx="25" ry="29" fill="${f}"/><path d="M50,67 L45,74 H55 Z" fill="${f}"/><path d="M50,74 C43,82 57,88 50,97" stroke="${s}" stroke-width="2.2" fill="none"/><ellipse cx="40" cy="26" rx="6" ry="9" fill="${s}" opacity=".35" transform="rotate(-25 40 26)"/>`,
    care: (s, f) => `<path d="M50,62 C36,52 28,44 28,36 A11,11 0 0 1 50,31 A11,11 0 0 1 72,36 C72,44 64,52 50,62 Z" fill="${f}"/><path d="M6,56 C20,58 30,66 42,86 M94,56 C80,58 70,66 58,86" stroke="${s}" stroke-width="6" fill="none" stroke-linecap="round"/><path d="M6,56 C14,46 24,46 34,56 M94,56 C86,46 76,46 66,56" stroke="${s}" stroke-width="6" fill="none" stroke-linecap="round"/>`,
    ayyildiz: (s, f) => { const id = 'ay' + uid(); return `<defs><mask id="${id}"><rect width="100" height="100" fill="#fff"/><circle cx="52" cy="50" r="30" fill="#000"/></mask></defs><circle cx="40" cy="50" r="37" fill="${f}" mask="url(#${id})"/><polygon points="${star5(78, 50, 13, 180)}" fill="${f}"/>`; },
    sun: (s, f) => `<circle cx="50" cy="50" r="20" fill="${f}"/>` + Array.from({ length: 12 }, (_, i) => { const a = i * Math.PI / 6; return `<path d="M${(50 + 28 * Math.cos(a)).toFixed(1)},${(50 + 28 * Math.sin(a)).toFixed(1)} L${(50 + 42 * Math.cos(a)).toFixed(1)},${(50 + 42 * Math.sin(a)).toFixed(1)}" stroke="${f}" stroke-width="5" stroke-linecap="round"/>`; }).join('')
  };
  // 28) Takvim yaprağı: büyük gün numarası
  L.calendar = (b, c, img) => {
    const m = M(b), W = b.w - m * 2, lp = light(b.p.bg);
    b.rect(0, 0, b.w, b.h, null, { grad: [b.p.bg, b.p.deep, 120], name: 'Zemin', lock: true });
    b.pattern(0, 0, b.w, b.h, b.p.acc, { s: Math.round(b.w / 8), op: 0.07 });
    const g0 = b.mark();
    const cw = Math.min(W * 0.58, b.h * 0.34), ch = cw * 1.08, cx = (b.w - cw) / 2, cy = m + 16, hb = ch * 0.27;
    const cf = lp ? b.p.deep === '#f3eef0' ? '#8f1860' : b.p.acc : '#ffffff', ci = lp ? '#ffffff' : '#1a1418';
    b.rect(cx + 7, cy + 12, cw, ch, '#000000', { rx: 18, op: 0.22, name: 'Gölge' });
    b.rect(cx, cy, cw, ch, cf, { rx: 18, name: 'Takvim yaprağı' });
    b.svg(cx, cy, cw, hb, `<path d="M0,18 A18,18 0 0 1 18,0 H${(cw - 18).toFixed(1)} A18,18 0 0 1 ${cw.toFixed(1)},18 V${hb.toFixed(1)} H0 Z" fill="${lp ? b.p.ink : b.p.acc}"/>`, 'Takvim başlığı');
    [0.28, 0.72].forEach(k => { b.circle(cx + cw * k, cy + 6, 5, lp ? b.p.bg : b.p.deep, { name: 'Halka deliği' }); b.rect(cx + cw * k - 2.5, cy - 12, 5, 21, '#d4d4d8', { rx: 2.5, name: 'Halka' }); });
    b.text(String(c.month || '').toLocaleUpperCase('tr-TR'), { x: cx, y: cy + hb / 2 + 3, w: cw, size: cw * 0.11, weight: '800', ls: 3, align: 'center', vc: true, lines: 1, color: lp ? b.p.bg : light(b.p.acc) ? b.p.deep : '#ffffff', name: 'Ay' });
    b.text(c.day, { x: cx, y: cy + hb + (ch - hb) / 2 - 2, w: cw, size: (ch - hb) * 0.74, weight: '700', font: 'Oswald', align: 'center', vc: true, lh: 1.05, lines: 1, color: ci, name: 'Gün' });
    let y = cy + ch + 34;
    if (c.tag) y = b.text(c.tag, { x: m, y, w: W, size: 10, weight: '700', ls: 2.8, upper: true, align: 'center', color: b.p.acc, name: 'Etiket' }) + 10;
    y = b.text(c.title, { x: m, y, w: W, size: b.fmt === 'story' ? 40 : 34, weight: '700', font: 'Playfair Display', align: 'center', lh: 1.1, maxH: b.h * 0.22, name: 'Başlık' });
    if (c.sub) b.text(c.sub, { x: m + 10, y: y + 10, w: W - 20, size: 12, color: b.p.mute, align: 'center', lh: 1.45, maxH: b.h * 0.14, name: 'Alt metin' });
    b.center(g0, m, b.h - m - 30, 0.45);
    b.foot({ color: b.p.mute, align: 'center', line: false, unit: '' });
  };
  // 29) Kutlama: ışın demeti, konfeti, madalyon
  L.burst = (b, c) => {
    const m = M(b), W = b.w - m * 2; b.bg = b.p.bg;
    const cx = b.w / 2, cy = b.h * (b.fmt === 'story' ? 0.42 : 0.44), R = Math.hypot(b.w, b.h), n = 32, rays = [];
    for (let i = 0; i < n; i += 2) { const a1 = i * 2 * Math.PI / n, a2 = (i + 1) * 2 * Math.PI / n; rays.push(`<polygon points="${cx},${cy} ${(cx + R * Math.cos(a1)).toFixed(1)},${(cy + R * Math.sin(a1)).toFixed(1)} ${(cx + R * Math.cos(a2)).toFixed(1)},${(cy + R * Math.sin(a2)).toFixed(1)}"/>`); }
    b.svg(0, 0, b.w, b.h, `<g fill="${b.p.ink}" opacity=".06">${rays.join('')}</g>`, 'Işınlar', { lock: true });
    const r = Math.min(W * 0.46, b.h * 0.27);
    let sd = c.seed || 17; const rnd = () => (sd = (sd * 9301 + 49297) % 233280) / 233280, cols = [b.p.acc, b.p.ink, b.p.soft, b.p.mute], k = [];
    for (let i = 0; i < 70; i++) { const x = rnd() * b.w, y = rnd() * b.h; if (Math.hypot(x - cx, y - cy) < r + 26 || y > b.h - 60 || (c.sub && y > cy + r + 20 && y < cy + r + 100)) continue; const w = 3 + rnd() * 5, h = 7 + rnd() * 8; k.push(rnd() > 0.35 ? `<rect x="${(x - w / 2).toFixed(1)}" y="${(y - h / 2).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="1" fill="${cols[i % 4]}" transform="rotate(${Math.round(rnd() * 180)} ${x.toFixed(1)} ${y.toFixed(1)})"/>` : `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(2 + rnd() * 2.5).toFixed(1)}" fill="${cols[(i + 1) % 4]}"/>`); }
    b.svg(0, 0, b.w, b.h, k.join(''), 'Konfeti', { lock: true, op: 0.9 });
    b.circle(cx, cy, r + 16, null, { stroke: b.p.acc, sw: 1, op: 0.6, name: 'Dış halka' });
    b.circle(cx, cy, r, b.p.deep, { name: 'Madalyon' });
    b.svg(cx - r + 8, cy - r + 8, (r - 8) * 2, (r - 8) * 2, `<circle cx="${r - 8}" cy="${r - 8}" r="${r - 9}" fill="none" stroke="${b.p.acc}" stroke-width="1.4" stroke-dasharray="2 5" stroke-linecap="round"/>`, 'Noktalı halka');
    b.text(c.tag || '', { x: cx - r * 0.8, y: cy - r * 0.56, w: r * 1.6, size: 9.5, weight: '700', ls: 2.6, upper: true, color: b.p.acc, align: 'center', lines: 2, name: 'Etiket' });
    b.text(c.title, { x: cx - r * 0.8, y: cy + 2, w: r * 1.6, size: 38, weight: '700', font: 'Playfair Display', align: 'center', lh: 1.06, maxH: r * 0.9, vc: true, name: 'Başlık' });
    if (c.date) b.text(c.date, { x: cx - r * 0.7, y: cy + r * 0.5, w: r * 1.4, size: 11, weight: '700', ls: 1.5, upper: true, align: 'center', color: b.p.acc, lines: 1, name: 'Tarih' });
    if (c.sub) b.text(c.sub, { x: m + 10, y: cy + r + 34, w: W - 20, size: 13, color: b.p.ink, align: 'center', lh: 1.45, maxH: b.h - (cy + r + 34) - 50, name: 'Mesaj' });
    b.foot({ color: b.p.mute, align: 'center', line: false, unit: '' });
  };
  // 30) Sembol: büyük vektör simge (ortada ya da dev köşe silueti)
  L.icon = (b, c) => {
    const m = M(b), W = b.w - m * 2, s = Math.min(b.w, b.h), f = c.ic || b.p.acc, sk = c.ic2 || (light(b.p.bg) ? b.p.bg : b.p.deep);
    b.rect(0, 0, b.w, b.h, null, { grad: [b.p.bg, b.p.deep, 150], name: 'Zemin', lock: true });
    const mk = k => ICON[c.icon](k, f);
    if (c.big) {
      const z = s * 0.98; b.svg(b.w - z * 0.72, b.h - z * 0.78, z, z, ICON[c.icon](b.p.bg, b.p.acc), 'Dev simge', { vbw: 100, vbh: 100, op: 0.16, lock: true });
      const z2 = s * 0.2; b.svg(m, m, z2, z2, mk(sk), 'Simge', { vbw: 100, vbh: 100 });
      let y = m + z2 + 24; const g0 = b.mark();
      if (c.date) y = b.text(c.date, { x: m, y, w: W, size: 12, weight: '800', ls: 2.6, upper: true, color: b.p.acc, name: 'Tarih' }) + 10;
      y = b.text(c.title, { x: m, y, w: W * 0.92, size: b.fmt === 'story' ? 54 : 44, weight: '800', lh: 1.02, ls: -0.6, maxH: b.h * 0.4, name: 'Başlık' });
      b.rect(m, y + 16, 56, 4, b.p.acc, { rx: 2, name: 'Vurgu' });
      if (c.sub) b.text(c.sub, { x: m, y: y + 34, w: W * 0.8, size: 13, color: b.p.mute, lh: 1.5, maxH: b.h * 0.2, name: 'Alt metin' });
      b.center(g0, m + z2 + 18, b.h - m - 60, b.fmt === 'story' ? 0.42 : 0.32);
    } else {
      const g0 = b.mark(), r = s * (b.fmt === 'story' ? 0.27 : 0.22), cx = b.w / 2;
      b.circle(cx, m + r + 6, r, b.p.ink, { op: 0.07, name: 'Hale' }); b.circle(cx, m + r + 6, r + 12, null, { stroke: b.p.acc, sw: 1, op: 0.45, name: 'Halka' });
      const z = r * 1.3; b.svg(cx - z / 2, m + r + 6 - z / 2, z, z, mk(sk), 'Simge', { vbw: 100, vbh: 100 });
      let y = m + r * 2 + 36;
      if (c.date) y = pill(b, String(c.date).toLocaleUpperCase('tr-TR'), cx, y, W) + 16;
      y = b.text(c.title, { x: m, y, w: W, size: b.fmt === 'story' ? 44 : 36, weight: '800', align: 'center', lh: 1.06, maxH: b.h * 0.24, name: 'Başlık' });
      if (c.sub) b.text(c.sub, { x: m + 12, y: y + 10, w: W - 24, size: 12.5, color: b.p.mute, align: 'center', lh: 1.45, maxH: b.h * 0.16, name: 'Alt metin' });
      b.center(g0, m, b.h - m - 30, 0.45);
    }
    b.foot({ color: b.p.mute, align: c.big ? 'left' : 'center', line: !!c.big, unit: c.unit });
  };

  /* ---------------- fotoğraflar (FLUX.2 ile özgün; ortak stok görsellere kaydedilir) ---------------- */
  const IMGS = {
    kampus: ['modern university campus building with large glass facade and limestone details at golden hour, students walking, architectural photography, wide angle', '16:9'],
    salon: ['empty modern conference auditorium with stage lights and rows of seats, warm cinematic lighting, depth', '16:9'],
    kutuphane: ['grand university library interior with tall wooden bookshelves and warm reading lamps, soft light, depth of field', '4:5'],
    lab: ['bright modern science laboratory with glassware and microscope, clean blue and white tones, professional photography', '4:5'],
    yz: ['abstract visualization of artificial intelligence neural network, glowing burgundy and gold particles and lines on deep dark background, elegant', '4:5'],
    mardin: ['panoramic view of historic Mardin old town stone houses at sunset over the Mesopotamian plain, warm golden light, travel photography', '16:9'],
    tas: ['close-up texture of carved Mardin limestone with Artuqid geometric ornament, warm sunlight, macro architectural detail', '1:1'],
    gece: ['Mardin old city skyline at night with mosque minaret silhouettes under a deep starry sky and a thin crescent moon, serene, cinematic', '9:16'],
    mezuniyet: ['graduation caps thrown into a clear blue sky above a university campus, joyful moment, bright daylight, celebratory', '4:5'],
    ogrenci: ['diverse university students studying together at a wooden table with laptops and books in a bright modern library, candid, natural light', '4:5'],
    konser: ['concert stage with dramatic purple and warm spotlights and haze, silhouettes of musicians, live music atmosphere', '16:9'],
    bahar: ['blooming almond tree branches with soft pink and white blossoms against a pale blue sky, spring, delicate, shallow depth of field', '4:5'],
    kitap: ['flat lay of open books, notebook, fountain pen and coffee cup on a warm wooden desk, academic still life, soft daylight', '1:1'],
    teknoloji: ['futuristic technology circuit board macro with glowing lines in deep navy and gold, abstract, high detail', '16:9'],
    elyazma: ['ancient illuminated manuscript pages with Arabic calligraphy and gold ornament on an old wooden table, museum lighting', '4:5'],
    saglik: ['modern medical research concept, doctor hands with stethoscope and tablet showing heart scan, clean bright hospital, soft light', '4:5'],
    soylesi: ['cozy conversation stage with two armchairs, a small table with tea glasses and warm lamps, intimate talk show setting', '16:9'],
    webinar: ['clean modern desk with a laptop showing a video conference, headphones and a plant, soft window light, minimal', '16:9'],
    sanat: ['artist studio with paint brushes, colorful palette and canvas, creative workshop, warm natural light', '4:5'],
    spor: ['university athletics running track at sunrise with long shadows, sporty energetic atmosphere, wide angle', '16:9'],
    portre1: ['professional studio portrait of a confident middle-aged academic man in a navy suit, neutral background, soft light, friendly smile', '1:1'],
    portre2: ['professional studio portrait of a confident academic woman in a burgundy blazer, neutral background, soft light, friendly smile', '1:1'],
    cami: ['interior of a historic Seljuk era mosque with stone arches and intricate geometric tile patterns, soft daylight, peaceful', '4:5'],
    kis: ['snow covered historic Mardin stone houses on a quiet winter morning, soft blue light, peaceful', '4:5'],
    portre3: ['professional studio portrait of a young smiling academic man with glasses in a grey blazer, neutral background, soft light', '1:1'],
    portre4: ['professional studio portrait of a young academic woman with a light headscarf in a navy blazer, neutral background, soft light, warm smile', '1:1'],
    kongre: ['large international academic conference hall with audience seen from behind looking at a big screen on stage, blue ambient light, professional event photography', '16:9'],
    mezun2: ['smiling university graduate in black gown and cap holding a rolled diploma in front of historic stone buildings, golden hour, shallow depth of field', '4:5'],
    tercih: ['happy young university students walking and talking together on a sunny campus plaza with stone architecture, lively, candid photography', '4:5'],
    kariyer: ['university career fair with students talking to company representatives at booths, bright modern hall, professional event photography', '16:9'],
    fener: ['traditional ornate metal lanterns glowing warmly at night in a historic stone courtyard, ramadan atmosphere, bokeh lights', '4:5'],
    muze: ['inside a historic stone museum hall with ancient artifacts in glass vitrines, warm spotlights, quiet atmosphere', '4:5'],
    kod: ['students coding on laptops in a modern computer lab with code on screens, blue and warm light, focused teamwork', '16:9'],
    gonullu: ['young volunteers planting tree saplings together in a green field on a sunny day, community, hopeful', '4:5'],
    kahve: ['traditional Turkish coffee in ornate copper cup with Mardin stone wall and soft window light, still life, warm tones', '1:1'],
    tiyatro: ['theatre stage with red velvet curtains half open and a single warm spotlight, empty stage, dramatic', '16:9'],
    ova: ['vast green Mesopotamian plain in spring seen from Mardin hills with wildflowers in the foreground, soft morning light, landscape photography', '16:9'],
    bayrak: ['Turkish flag waving against a clear blue sky, low angle, bright sunlight, patriotic, crisp', '4:5'],
    anne: ['mother and young daughter hugging warmly and smiling at home, soft natural window light, tender moment, lifestyle photography', '4:5'],
    baba: ['father carrying his young son on his shoulders in a green park at sunset, joyful, warm backlight, lifestyle photography', '4:5'],
    fetih: ['Istanbul historic peninsula skyline with Hagia Sophia and Ottoman mosque domes and minarets at sunrise over the Bosphorus, golden light, cinematic', '4:5'],
    ud: ['traditional oud musical instrument resting on carved Mardin limestone with warm window light, still life, rich tones', '4:5'],
    lale: ['field of red and pink tulips in soft spring sunlight, shallow depth of field, dreamy', '9:16'],
    su: ['clear fresh water splash with droplets, blue water macro, high speed photography, clean bright', '9:16'],
    dunya: ['planet Earth seen from space showing continents and clouds with a sunrise glow over the horizon, realistic', '4:5'],
    nevruz: ['spring celebration still life with green wheat sprouts in a clay pot, colorful painted eggs and fresh spring flowers on a wooden table, warm festive light', '4:5'],
    hayvan: ['cute kitten and puppy lying together on a soft blanket, warm light, adorable, pet photography', '1:1'],
    mum: ['a single lit candle glowing softly in darkness, remembrance, calm, minimal', '4:5'],
    gida: ['golden wheat field at sunset with ripe ears close-up, abundance, warm light', '4:5']
  };
  let STOCK = null;
  async function stockMap() { const L = await api('GET', '/stock'); STOCK = {}; L.forEach(x => { const m = /^tp:([a-z0-9_]+)$/.exec(x.name || ''); if (m) STOCK[m[1]] = x.url; }); return STOCK; }
  const thumbOf = (src, max) => new Promise(res => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => { const k = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); try { res(c.toDataURL('image/jpeg', 0.72)); } catch (e) { res(''); } }; im.onerror = () => res(''); im.src = src; });
  async function ensureImage(key, log) {
    if (STOCK[key]) return STOCK[key];
    const [prompt, aspect] = IMGS[key]; log && log('Fotoğraf üretiliyor: ' + key);
    const r = await api('POST', '/ai/image', { prompt, aspect, model: 'pro', smart: false, brand: false, style: 'foto' });
    const thumb = await thumbOf(r.src, 360);
    const j = await api('POST', '/stock', { data: r.src, name: 'tp:' + key, cat: 'Şablon fotoğrafları', thumb });
    await stockMap(); return STOCK[key] || ('/uploads/' + j.id);
  }
  /* yer tutucu (yerelde / yapay zekâ yokken): degrade + etiket */
  function placeholder(key) {
    const [pr, asp] = IMGS[key] || ['', '1:1'], [a, b2] = asp.split(':').map(Number), W = 600, Hh = Math.round(600 * b2 / a);
    const c = document.createElement('canvas'); c.width = W; c.height = Hh; const x = c.getContext('2d'); let h = 0; for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) % 360;
    const g = x.createLinearGradient(0, 0, W, Hh); g.addColorStop(0, `hsl(${h} 45% 42%)`); g.addColorStop(1, `hsl(${(h + 60) % 360} 50% 22%)`); x.fillStyle = g; x.fillRect(0, 0, W, Hh);
    x.fillStyle = 'rgba(255,255,255,.18)'; for (let i = 0; i < 9; i++) { x.beginPath(); x.arc((i * 97) % W, (i * 61) % Hh, 30 + i * 9, 0, 7); x.fill(); }
    return c.toDataURL('image/jpeg', 0.8);
  }

  /* ---------------- katalog (özgün içerik, Türkçe, kurumsal) ---------------- */
  const CAT = { konf: 'Konferans ve Sempozyum', soy: 'Söyleşi, Seminer ve Atölye', duy: 'Duyuru ve Haber', gun: 'Özel Gün ve Kandil', tor: 'Mezuniyet ve Tören', sun: 'Sunum', sos: 'Sosyal Medya', bel: 'Belge ve Sertifika', kart: 'Kart ve Davetiye', web: 'Web ve Video', kar: 'Kariyer ve Öğrenci', ter: 'Tercih ve Tanıtım', mil: 'Millî ve Resmî Günler', dun: 'Dünya Günleri' };
  const T = [
    ['konf-ed-1', 'Uluslararası Sempozyum — Editoryal', 'konf', 'ig', 'editorial', 'gece', 'salon', { tag: 'Uluslararası Sempozyum', title: 'Mezopotamya’da Bilim ve Kültür', sub: 'Disiplinlerarası bir buluşma: tarih, dil, sanat ve bilim', date: '12–14 Mayıs 2027', time: '09:30', place: 'Kongre ve Kültür Merkezi', unit: 'Edebiyat Fakültesi' }],
    ['konf-split-1', 'Kongre Duyurusu — Kurumsal Panel', 'konf', 'ig', 'split', 'bordo', 'kampus', { tag: 'Ulusal Kongre', title: 'Sürdürülebilir Kentler ve Mimari Miras', sub: 'Bildiri özetleri için son tarih: 15 Mart 2027', speaker: 'Açılış konuşması: Prof. Dr. Ad Soyad', date: '22 Nisan 2027', time: '10:00', place: 'Kongre Merkezi A Salonu', unit: 'Mimarlık Bölümü' }],
    ['konf-typo-1', 'Yapay Zekâ Zirvesi — Tipografik', 'konf', 'story', 'typo', 'lacivert', '', { tag: 'Teknoloji Zirvesi', title: 'Yapay Zekâ ve Gelecek', sub: 'Eğitimde, sağlıkta ve kamuda yapay zekâ uygulamaları', date: '18 Mart 2027', time: '13:30', place: 'Mühendislik Fakültesi Konferans Salonu', unit: 'Bilgisayar Mühendisliği' }],
    ['konf-duo-1', 'Çalıştay — Duotone', 'konf', 'ig', 'duotone', 'zumrut', 'lab', { tag: 'Bilimsel Çalıştay', title: 'Biyoteknolojide Yeni Ufuklar', sub: 'Genç araştırmacılar için uygulamalı oturumlar', date: '5 Haziran 2027', time: '09:00', place: 'Merkezi Araştırma Laboratuvarı' }],
    ['konf-pat-1', 'Sempozyum — Selçuklu Deseni', 'konf', 'kare', 'pattern', 'bordo', '', { tag: 'Uluslararası Sempozyum', title: 'Artuklu Mirası', sub: 'Mimari, sanat ve kent kimliği', date: '3 Ekim 2027', place: 'Kasımiye Medresesi' }],
    ['konf-a4-1', 'Kongre Afişi A4 — Editoryal', 'konf', 'a4', 'editorial', 'lacivert', 'mardin', { tag: 'IV. Uluslararası Kongre', title: 'Dil, Kültür ve Medeniyet Kongresi', sub: 'Yaşayan Diller Enstitüsü ev sahipliğinde', date: '8–10 Kasım 2027', time: '09:00', place: 'Mardin Artuklu Üniversitesi', unit: 'Yaşayan Diller Enstitüsü' }],
    ['soy-spk-1', 'Söyleşi — Konuşmacı Kartı', 'soy', 'ig', 'speaker', 'bordo', 'portre1', { tag: 'Söyleşi', speaker: 'Prof. Dr. Ad Soyad', role: 'Tarih Bölümü', title: 'Mardin’in Bin Yıllık Hafızası', date: '14 Nisan 2027', time: '14:00', place: 'Rektörlük Konferans Salonu' }],
    ['soy-spk-2', 'Seminer — Konuşmacı (kare)', 'soy', 'kare', 'speaker', 'lacivert', 'portre2', { tag: 'Bilim Semineri', speaker: 'Doç. Dr. Ad Soyad', role: 'Moleküler Biyoloji ve Genetik', title: 'Genom Düzenlemede Etik Sınırlar', date: '28 Nisan 2027', time: '15:30', place: 'Fen Fakültesi B-104' }],
    ['soy-split-1', 'Atölye — Kurumsal Panel', 'soy', 'ig', 'split', 'tas', 'sanat', { tag: 'Uygulamalı Atölye', title: 'Ebru Sanatına Giriş', sub: 'Kontenjan 20 kişi · Malzemeler üniversiteden', speaker: 'Eğitmen: Öğr. Gör. Ad Soyad', date: '10 Mayıs 2027', time: '10:00', place: 'Güzel Sanatlar Atölyesi' }],
    ['soy-ed-1', 'Söyleşi — Sahne Editoryal', 'soy', 'story', 'editorial', 'gece', 'soylesi', { tag: 'Kitap Söyleşisi', title: 'Bir Şehri Yazmak', sub: 'Yazar okurlarıyla buluşuyor; söyleşi sonrası imza', date: '21 Mart 2027', time: '17:00', place: 'Merkez Kütüphane' }],
    ['soy-yt-1', 'Seminer Kaydı — YouTube Küçük Resmi', 'soy', 'yt', 'thumb', 'bordo', 'portre1', { tag: 'Kayıt', title: 'Akademik Yazım Teknikleri', speaker: 'Prof. Dr. Ad Soyad' }],
    ['soy-web-1', 'Webinar — Duotone', 'soy', 'ig', 'duotone', 'lacivert', 'webinar', { tag: 'Çevrim İçi Seminer', title: 'Akademik Yayın Süreçleri', sub: 'Dergi seçimi, hakem süreci ve açık erişim', date: '7 Nisan 2027', time: '20:00', place: 'Zoom · kayıt bağlantısı biyografide' }],
    ['duy-an-1', 'Duyuru — Kurumsal Beyaz', 'duy', 'ig', 'announce', 'beyaz', '', { tag: 'Duyuru', title: 'Bahar Dönemi Ders Kayıtları Başladı', sub: 'Öğrenci bilgi sistemi üzerinden ders seçimlerinizi yapabilir, danışman onayınızı alabilirsiniz.', date: '3–7 Şubat 2027', time: '09:00–23:59', place: 'obs.artuklu.edu.tr' }],
    ['duy-an-2', 'Duyuru — Bordo', 'duy', 'kare', 'announce', 'bordo', '', { tag: 'Önemli', title: 'Burs Başvuruları İçin Son Gün', sub: 'Başvuru belgelerinizi Sağlık, Kültür ve Spor Daire Başkanlığına teslim ediniz.', date: '28 Şubat 2027', time: '17:00', place: 'SKS Daire Başkanlığı' }],
    ['duy-info-1', 'Bilgi Kartı — 4 Adım', 'duy', 'ig', 'info', 'lacivert', '', { tag: 'Rehber', title: 'Erasmus+ Başvurusu 4 Adımda', items: ['Dil sınavına kayıt ol ve başvuru formunu doldur', 'Not dökümünü ve dil belgeni sisteme yükle', 'Mülakat tarihini takip et', 'Sonuçlar ilan edilince öğrenim anlaşmanı hazırla'], unit: 'Uluslararası İlişkiler Ofisi' }],
    ['duy-info-2', 'Bilgi Kartı — Taş', 'duy', 'kare', 'info', 'tas', '', { tag: 'Biliyor muydunuz?', title: 'Kütüphanemizde Neler Var?', items: ['120 binden fazla basılı kitap', '7/24 açık çalışma salonu', 'E-kitap ve veri tabanlarına kampüs dışından erişim'], unit: 'Kütüphane ve Dokümantasyon' }],
    ['duy-ed-1', 'Haber — Başarı Duyurusu', 'duy', 'ig', 'editorial', 'bordo', 'ogrenci', { tag: 'Gururla Duyuruyoruz', title: 'Öğrencilerimiz TEKNOFEST Finalinde', sub: 'Mühendislik Fakültesi takımımız ulusal finale kaldı', font: 'Montserrat', unit: 'Kurumsal İletişim' }],
    ['duy-typo-1', 'Kampanya — Tipografik Kare', 'duy', 'kare', 'typo', 'bordo', '', { tag: 'Kan Bağışı Kampanyası', title: 'Bir Ünite Bir Hayat', sub: 'Kızılay mobil aracı kampüste', date: '15 Mart 2027', time: '10:00–16:00', place: 'Merkez Kampüs Meydanı' }],
    ['gun-kan-1', 'Kandil Tebriği — Gece Mardin', 'gun', 'ig', 'kandil', 'gece', 'gece', { tag: 'Hayırlı Kandiller', title: 'Miraç Kandili', sub: 'Mübarek Miraç Kandilinizi tebrik eder; huzur ve bereket dileriz.' }],
    ['gun-kan-2', 'Kandil Tebriği — Hikâye', 'gun', 'story', 'kandil', 'lacivert', 'gece', { tag: 'Hayırlı Kandiller', title: 'Berat Kandili', sub: 'Bu mübarek gecenin tüm insanlığa hayır getirmesini dileriz.' }],
    ['gun-kan-3', 'Kadir Gecesi — Desensiz Sade', 'gun', 'kare', 'kandil', 'bordo', '', { tag: 'Bin Aydan Hayırlı', title: 'Kadir Geceniz Mübarek Olsun', sub: 'Mardin Artuklu Üniversitesi ailesi olarak tebrik ederiz.' }],
    ['gun-bay-1', 'Bayram Tebriği — Selçuklu Deseni', 'gun', 'ig', 'pattern', 'zumrut', '', { tag: 'Bayramınız Mübarek Olsun', title: 'Ramazan Bayramı', sub: 'Sevgi, kardeşlik ve huzur dolu nice bayramlara' }],
    ['gun-bay-2', 'Kurban Bayramı — Zarif', 'gun', 'ig', 'elegant', 'tas', 'cami', { tag: 'Bayram Tebriği', title: 'Kurban Bayramınız Mübarek Olsun', sub: 'Paylaşmanın ve dayanışmanın bereketi daim olsun.' }],
    ['gun-anma-1', 'Anma — 18 Mart', 'mil', 'ig', 'anma', 'gece', 'kis', { tag: 'Saygı ve Minnetle', title: '18 Mart Çanakkale Zaferi ve Şehitleri Anma Günü', sub: 'Aziz şehitlerimizi rahmetle anıyoruz.' }],
    ['gun-kut-1', '23 Nisan — Duotone', 'mil', 'ig', 'duotone', 'bordo', 'bahar', { tag: '23 Nisan', title: 'Ulusal Egemenlik ve Çocuk Bayramı', sub: 'Kutlu olsun' }],
    ['gun-kut-2', '19 Mayıs — Tipografik', 'mil', 'story', 'typo', 'bordo', '', { tag: 'Kutlu Olsun', title: '19 Mayıs', sub: 'Atatürk’ü Anma, Gençlik ve Spor Bayramı', date: '19 Mayıs 2027' }],
    ['gun-kut-3', 'Öğretmenler Günü — Zarif', 'mil', 'kare', 'elegant', 'beyaz', 'kitap', { tag: '24 Kasım', title: 'Öğretmenler Günü Kutlu Olsun', sub: 'Bilgiyi ve emeği paylaşan tüm öğretmenlerimize teşekkürler.' }],
    ['gun-kut-4', 'Yeni Yıl — Gece', 'gun', 'ig', 'kandil', 'lacivert', 'mardin', { tag: 'Mutlu Yıllar', title: '2027', sub: 'Yeni yılın sağlık, huzur ve başarı getirmesini dileriz.' }],
    ['tor-mez-1', 'Mezuniyet Töreni — Editoryal', 'tor', 'ig', 'editorial', 'lacivert', 'mezuniyet', { tag: 'Mezuniyet Töreni 2027', title: 'Geleceğe Bir Adım', sub: 'Mezunlarımızı ve ailelerini törene davet ediyoruz', date: '25 Haziran 2027', time: '17:00', place: 'Merkez Kampüs Açık Hava Alanı' }],
    ['tor-mez-2', 'Mezuniyet — Zarif Davet', 'tor', 'a4', 'elegant', 'tas', 'mezuniyet', { tag: 'Davet', title: '2026–2027 Akademik Yılı Mezuniyet Töreni', sub: 'Onurlu bu günde sizleri aramızda görmekten mutluluk duyarız.', date: '25 Haziran 2027', time: '17:00', place: 'Merkez Kampüs' }],
    ['tor-acl-1', 'Akademik Yılı Açılış — Desen', 'tor', 'ig', 'pattern', 'lacivert', '', { tag: 'Akademik Yılı Açılış Töreni', title: '2027–2028', sub: 'Yeni akademik yıl hayırlı olsun', date: '27 Eylül 2027', place: 'Kongre Merkezi' }],
    ['tor-kut-1', 'Ödül Töreni — Duotone', 'tor', 'story', 'duotone', 'gece', 'salon', { tag: 'Ödül Töreni', title: 'Yılın Akademik Başarı Ödülleri', sub: 'Bilim, sanat ve toplumsal katkı kategorilerinde', date: '12 Haziran 2027', time: '19:00', place: 'Kongre Merkezi Büyük Salon' }],
    ['sun-cov-1', 'Sunum Kapağı — Kampüs', 'sun', 'sunum', 'slideCover', 'bordo', 'kampus', { tag: 'Stratejik Plan 2027–2031', title: 'Geleceği Birlikte Tasarlıyoruz', sub: 'Öz değerlendirme ve hedefler', speaker: 'Rektörlük · Strateji Geliştirme' }],
    ['sun-cov-2', 'Sunum Kapağı — Bilim', 'sun', 'sunum', 'slideCover', 'lacivert', 'yz', { tag: 'Araştırma Sunumu', title: 'Yapay Zekâ Destekli Tıbbi Görüntüleme', sub: 'Proje ara raporu', speaker: 'Dr. Öğr. Üyesi Ad Soyad' }],
    ['sun-cov-3', 'Sunum Kapağı — Miras', 'sun', 'sunum', 'slideCover', 'tas', 'tas', { tag: 'Kültürel Miras', title: 'Mardin Taş İşçiliği Belgeleme Projesi', sub: 'Saha çalışması bulguları', font: 'Playfair Display' }],
    ['sun-sec-1', 'Sunum Bölüm Sayfası — Bordo', 'sun', 'sunum', 'slideSection', 'bordo', '', { num: '01', title: 'Kurumsal Hedefler', sub: 'Eğitim, araştırma ve toplumsal katkı' }],
    ['sun-sec-2', 'Sunum Bölüm Sayfası — Lacivert', 'sun', 'sunum', 'slideSection', 'lacivert', '', { num: '02', title: 'Araştırma Altyapısı', sub: 'Laboratuvarlar, merkezler ve projeler' }],
    ['sos-quote-1', 'Söz Kartı — Fotoğraflı', 'sos', 'kare', 'quote', 'tas', 'elyazma', { title: 'İlim, Çin’de de olsa gidip alınız.', speaker: 'Hadis-i Şerif', role: '' }],
    ['sos-quote-2', 'Söz Kartı — Bordo', 'sos', 'ig', 'quote', 'bordo', '', { title: 'Hayatta en hakiki mürşit ilimdir.', speaker: 'Mustafa Kemal Atatürk', role: '' }],
    ['sos-story-1', 'Hikâye — Kampüs Tanıtım', 'sos', 'story', 'editorial', 'bordo', 'kampus', { tag: 'Kampüste Bir Gün', title: 'Artuklu’da Öğrenci Olmak', sub: 'Tercih döneminde kampüsümüzü yakından tanıyın', unit: 'Tanıtım Ofisi' }],
    ['sos-ig-1', 'Konser Duyurusu — Editoryal', 'sos', 'ig', 'editorial', 'gece', 'konser', { tag: 'Bahar Şenliği', title: 'Kampüs Konseri', sub: 'Öğrenci toplulukları sahnede', date: '20 Mayıs 2027', time: '20:30', place: 'Açık Hava Tiyatrosu', font: 'Montserrat' }],
    ['sos-ig-2', 'Spor Etkinliği — Duotone', 'sos', 'kare', 'duotone', 'zumrut', 'spor', { tag: 'Spor Şenliği', title: 'Kampüs Koşusu 5K', sub: 'Kayıtlar SKS’de', date: '9 Mayıs 2027', time: '08:30', place: 'Merkez Kampüs' }],
    ['sos-ig-3', 'Sağlık Günü — Kurumsal Panel', 'sos', 'ig', 'split', 'zumrut', 'saglik', { tag: 'Sağlık Taraması', title: 'Ücretsiz Sağlık Kontrolü', sub: 'Tansiyon, şeker ve göz taraması', date: '14 Nisan 2027', time: '10:00–15:00', place: 'Sağlık Kültür Merkezi' }],
    ['bel-cert-1', 'Katılım Belgesi — Altın Çerçeve', 'bel', 'belge', 'certificate', 'tas', '', { tag: 'KATILIM BELGESİ', title: 'Yapay Zekâ ve Eğitim Semineri', speaker: 'Ad SOYAD', date: '12 Mayıs 2027' }],
    ['bel-cert-2', 'Başarı Belgesi — Beyaz', 'bel', 'belge', 'certificate', 'beyaz', '', { tag: 'BAŞARI BELGESİ', title: 'Proje Yarışması', sub: 'Üniversitemizce düzenlenen Proje Yarışması’nda birincilik elde ettiğiniz için bu belge verilmiştir.', speaker: 'Ad SOYAD', date: '1 Haziran 2027' }],
    ['bel-cert-3', 'Teşekkür Belgesi — Bordo', 'bel', 'belge', 'certificate', 'tas', '', { tag: 'TEŞEKKÜR BELGESİ', title: 'Bahar Şenliği', sub: 'Bahar Şenliği’nin düzenlenmesine verdiğiniz değerli katkılardan dolayı teşekkür ederiz.', speaker: 'Ad SOYAD', date: '25 Mayıs 2027', sign2: 'Ad Soyad', sign2r: 'SKS Daire Başkanı' }],
    ['kart-yaka-1', 'Yaka Kartı — Katılımcı', 'kart', 'kart', 'badge', 'bordo', 'portre2', { tag: 'KATILIMCI', title: 'Uluslararası Sempozyum 2027', speaker: 'Ad SOYAD', role: 'Kurum / Üniversite', date: '12–14 Mayıs 2027', place: 'Mardin' }],
    ['kart-yaka-2', 'Yaka Kartı — Konuşmacı', 'kart', 'kart', 'badge', 'lacivert', 'portre1', { tag: 'KONUŞMACI', title: 'Yapay Zekâ Zirvesi', speaker: 'Prof. Dr. Ad SOYAD', role: 'Bilgisayar Mühendisliği', date: '18 Mart 2027', place: 'Kongre Merkezi' }],
    ['kart-dav-1', 'Davetiye — Zarif Krem', 'kart', 'a4', 'elegant', 'tas', 'cami', { tag: 'Davetiye', title: 'Restorasyonu Tamamlanan Tarihî Medresenin Açılış Töreni', sub: 'Onurlu bu günde sizleri aramızda görmekten mutluluk duyarız.', date: '15 Ekim 2027', time: '11:00', place: 'Kasımiye Medresesi' }],
    ['kart-dav-2', 'Davetiye — Lacivert Desen', 'kart', 'kare', 'pattern', 'lacivert', '', { tag: 'Davet', title: 'İftar Programı', sub: 'Üniversite ailesi olarak birlikte iftar ediyoruz', date: '10 Mart 2027', time: '18:45', place: 'Merkez Yemekhane' }],
    ['web-ban-1', 'Web Manşeti — Kongre', 'web', 'banner', 'banner', 'bordo', 'mardin', { tag: 'Uluslararası Kongre', title: 'Dil, Kültür ve Medeniyet Kongresi', date: '8–10 Kasım 2027', place: 'Mardin' }],
    ['web-ban-2', 'Web Manşeti — Tercih Dönemi', 'web', 'banner', 'banner', 'lacivert', 'ogrenci', { tag: 'Tercih Dönemi', title: 'Geleceğini Artuklu’da Kur', date: 'YKS Tercih Dönemi', place: 'tercih.artuklu.edu.tr' }],
    ['web-yt-1', 'YouTube — Canlı Yayın', 'web', 'yt', 'thumb', 'lacivert', 'webinar', { tag: 'CANLI', title: 'Kariyer Günleri Canlı Yayını', speaker: 'Sektörden konuklar · Soru-cevap' }],
    // ——— 2. seri ———
    ['konf-arch-1', 'Sempozyum — Mardin Kemeri', 'konf', 'ig', 'arch', 'tas', 'mardin', { tag: 'Uluslararası Sempozyum', title: 'Taşın Hafızası: Mardin Mimarisi', sub: 'Kültürel miras, restorasyon ve kent', date: '20–21 Mayıs 2027', place: 'Kongre Merkezi' }],
    ['konf-arch-2', 'Kongre Hikâyesi — Kemer', 'konf', 'story', 'arch', 'bordo', 'kongre', { tag: 'Ulusal Kongre', title: 'Dijital Dönüşüm ve Toplum', sub: 'Bildiri özetleri: 1 Mart 2027’ye kadar', date: '15 Nisan 2027', time: '09:30', place: 'Rektörlük Konferans Salonu' }],
    ['konf-ag-1', 'Kongre Programı — Akış', 'konf', 'a4', 'agenda', 'lacivert', '', { tag: 'Kongre Programı · 1. Gün', title: 'Dil, Kültür ve Medeniyet Kongresi', date: '8 Kasım 2027', place: 'Kongre Merkezi', items: [['09:00', 'Kayıt ve karşılama', 'Fuaye'], ['09:45', 'Açılış konuşmaları', 'Rektör ve davetli konuşmacılar'], ['10:30', 'Açılış paneli', 'Mezopotamya’da diller ve yazı'], ['12:00', 'Öğle arası', ''], ['13:30', 'Paralel oturumlar I', 'A, B ve C salonları'], ['15:30', 'Paralel oturumlar II', 'A, B ve C salonları'], ['17:00', 'Kapanış ve kültür gezisi', 'Eski Mardin'] ], unit: 'Yaşayan Diller Enstitüsü' }],
    ['konf-ag-2', 'Çalıştay Akışı — Kare', 'konf', 'kare', 'agenda', 'bordo', '', { tag: 'Çalıştay Akışı', title: 'Akademik Yayıncılık Çalıştayı', date: '3 Mart 2027', place: 'Senato Salonu', items: [['10:00', 'Açılış'], ['10:30', 'Dergi editörleri paneli'], ['13:30', 'Uygulama grupları'], ['16:00', 'Sonuç bildirgesi']] }],
    ['konf-pan-1', 'Panel — Üç Konuşmacı', 'konf', 'ig', 'panel', 'lacivert', '', { tag: 'Panel', title: 'Yükseköğretimde Yapay Zekâ', people: [['portre1', 'Prof. Dr. Ad Soyad', 'Bilgisayar Müh.'], ['portre2', 'Doç. Dr. Ad Soyad', 'Eğitim Bilimleri'], ['portre3', 'Dr. Öğr. Üyesi Ad Soyad', 'Hukuk Fakültesi']], mod: 'Prof. Dr. Ad Soyad', date: '24 Mart 2027', time: '14:00', place: 'Kongre Merkezi B Salonu' }],
    ['konf-pan-2', 'Panel — Bordo Hikâye', 'konf', 'story', 'panel', 'bordo', '', { tag: 'Panel', title: 'Kadın ve Bilim', people: [['portre2', 'Prof. Dr. Ad Soyad', 'Tıp Fakültesi'], ['portre4', 'Doç. Dr. Ad Soyad', 'Fen Fakültesi'], ['portre3', 'Dr. Ad Soyad', 'Sosyoloji']], mod: 'Doç. Dr. Ad Soyad', date: '8 Mart 2027', time: '13:30', place: 'Rektörlük Konferans Salonu' }],
    ['konf-col-1', 'Kongre Kolajı — Fotoğraflı', 'konf', 'ig', 'collage', 'beyaz', 'kongre', { tag: 'Geride Bıraktık', title: 'Kongremiz 600 Katılımcıyla Tamamlandı', sub: '3 gün, 48 oturum, 12 ülke', more: ['salon', 'mardin'], unit: 'Kurumsal İletişim' }],
    ['konf-min-1', 'Sempozyum — Minimal', 'konf', 'a4', 'minimal', 'beyaz', 'tas', { num: 'V.', tag: 'Uluslararası Artuklu Sempozyumu', title: 'Kent, Kimlik ve Miras', sub: 'Tarih, sanat tarihi, mimarlık ve arkeoloji alanlarından araştırmacıları Mardin’e davet ediyoruz.', date: '6–8 Ekim 2027', time: '09:00', place: 'Kasımiye Medresesi' }],
    ['soy-arch-1', 'Söyleşi — Kemer Portre', 'soy', 'ig', 'arch', 'bordo', 'portre4', { tag: 'Söyleşi', title: 'Bilim İnsanı Olmak', sub: 'Konuk: Doç. Dr. Ad Soyad', date: '17 Nisan 2027', time: '14:00', place: 'Merkez Kütüphane' }],
    ['soy-min-1', 'Seminer — Minimal Beyaz', 'soy', 'ig', 'minimal', 'beyaz', 'kitap', { num: '04', tag: 'Seminer Dizisi', title: 'Nitel Araştırma Yöntemleri', sub: 'Lisansüstü öğrenciler için uygulamalı seminer', date: '12 Mart 2027', time: '13:30', place: 'Sosyal Bilimler Enstitüsü' }],
    ['soy-bau-1', 'Atölye — Modern Geometrik', 'soy', 'ig', 'bauhaus', 'lacivert', '', { tag: 'Atölye', title: 'Tasarım Düşüncesi Atölyesi', sub: 'Fikirden prototipe bir günlük yolculuk', date: '2 Nisan 2027', time: '10:00', place: 'Girişimcilik Merkezi' }],
    ['soy-kod-1', 'Kodlama Kampı — Duotone', 'soy', 'ig', 'duotone', 'lacivert', 'kod', { tag: 'Kodlama Kampı', title: 'Python ile Veri Bilimi', sub: 'Başlangıç seviyesi · 5 gün · Sertifikalı', date: '1–5 Temmuz 2027', time: '10:00', place: 'Bilgisayar Laboratuvarı' }],
    ['soy-tiy-1', 'Tiyatro Gösterimi — Editoryal', 'soy', 'story', 'editorial', 'gece', 'tiyatro', { tag: 'Tiyatro Topluluğu Sunar', title: 'Kerbela’dan Mardin’e', sub: 'Öğrenci tiyatrosunun yeni oyunu', date: '28 Nisan 2027', time: '19:30', place: 'Kültür Merkezi Sahnesi' }],
    ['duy-cd-1', 'Geri Sayım — Kongre', 'duy', 'ig', 'countdown', 'bordo', '', { tag: 'Kongreye Son', num: '7', title: 'Dil, Kültür ve Medeniyet Kongresi', date: '8 Kasım 2027', place: 'Mardin' }],
    ['duy-cd-2', 'Geri Sayım — Başvuru (hikâye)', 'duy', 'story', 'countdown', 'lacivert', 'kampus', { tag: 'Başvurulara Son', num: '3', title: 'Erasmus+ Başvuruları Kapanıyor', date: '14 Şubat 2027', place: 'erasmus.artuklu.edu.tr' }],
    ['duy-stat-1', 'Başarı — Büyük Rakam', 'duy', 'ig', 'stat', 'bordo', 'lab', { tag: 'Araştırmada Rekor', num: '128', title: 'Destekli Araştırma Projesi', sub: 'TÜBİTAK, AB ve BAP destekli projelerimizle araştırma üniversitesi olma yolunda.', unit: 'Proje Ofisi' }],
    ['duy-stat-2', 'Sayılarla Üniversitemiz', 'duy', 'kare', 'stat', 'lacivert', '', { tag: 'Sayılarla Artuklu', num: '20.000+', title: 'Öğrenci', items: [['11', 'Fakülte'], ['4', 'Enstitü'], ['900+', 'Akademisyen']] }],
    ['duy-stat-3', 'Sıralama Haberi — Hikâye', 'duy', 'story', 'stat', 'gece', 'kampus', { tag: 'Uluslararası Sıralama', num: 'İLK 500', title: 'Genç Üniversiteler Arasında', sub: 'Üniversitemiz bu yıl ilk kez listeye girdi.' }],
    ['duy-chk-1', 'Burs İlanı — Kontrol Listesi', 'duy', 'ig', 'checklist', 'beyaz', 'ogrenci', { tag: 'Burs Başvurusu', title: 'Başarı Bursu Başvuru Şartları', items: ['Genel not ortalaması en az 3.00', 'Disiplin cezası almamış olmak', 'Başka bir kurumdan burs almıyor olmak', 'Gelir belgesi ve öğrenci belgesi'], date: '28 Şubat 2027', place: 'sks.artuklu.edu.tr', unit: 'SKS Daire Başkanlığı' }],
    ['duy-min-1', 'Haber — Minimal', 'duy', 'ig', 'minimal', 'tas', 'muze', { num: 'HABER', tag: 'Kültür Mirası', title: 'Kampüs Müzesi Ziyarete Açıldı', sub: 'Bölgenin arkeolojik buluntuları, öğrencilerimizin hazırladığı sergiyle ilk kez bir arada.', date: 'Hafta içi her gün', time: '09:00–17:00', place: 'Merkez Kampüs' }],
    ['duy-col-1', 'Etkinlik Kolajı — Bahar Şenliği', 'duy', 'ig', 'collage', 'bordo', 'konser', { tag: 'Bahar Şenliği 2027', title: 'Üç Gün Boyunca Kampüs Sizin', sub: 'Konserler, yarışmalar, topluluk stantları', more: ['spor', 'sanat'] }],
    ['gun-bay-3', 'Ramazan Bayramı — Fenerler', 'gun', 'ig', 'kandil', 'gece', 'fener', { tag: 'Bayram Tebriği', title: 'Ramazan Bayramınız Mübarek Olsun', sub: 'Sevdiklerinizle birlikte huzurlu, sağlıklı ve bereketli bir bayram dileriz.' }],
    ['gun-bay-4', 'Bayram — Mardin Kemeri', 'gun', 'story', 'arch', 'zumrut', 'mardin', { tag: 'Bayramınız Mübarek Olsun', title: 'Kurban Bayramı', sub: 'Paylaşmanın, kardeşliğin ve dayanışmanın bayramı' }],
    ['gun-ram-1', 'Ramazan — Hoş Geldin', 'gun', 'kare', 'kandil', 'bordo', 'fener', { tag: 'On Bir Ayın Sultanı', title: 'Hoş Geldin Ya Şehr-i Ramazan', sub: 'Rahmet ve bereket dolu bir Ramazan dileriz.' }],
    ['gun-kan-4', 'Regaip Kandili — Kemer', 'gun', 'ig', 'arch', 'lacivert', 'cami', { tag: 'Hayırlı Kandiller', title: 'Regaip Kandili', sub: 'Mübarek üç ayların ilk kandilini tebrik ederiz.' }],
    ['gun-mev-1', 'Mevlid Kandili — Desen', 'gun', 'kare', 'pattern', 'gece', '', { tag: 'Hayırlı Kandiller', title: 'Mevlid Kandili', sub: 'Rahmet ve huzur dolu bir gece dileriz' }],
    ['gun-29-1', '29 Ekim — Bayrak', 'mil', 'ig', 'duotone', 'bordo', 'bayrak', { tag: '29 Ekim', title: 'Cumhuriyet Bayramımız Kutlu Olsun', sub: 'Cumhuriyetimizin 104. yılı' }],
    ['gun-29-2', '29 Ekim — Tipografik Hikâye', 'mil', 'story', 'typo', 'bordo', '', { tag: 'Cumhuriyet Bayramı', title: '104. Yıl', sub: 'Cumhuriyetimizin kuruluş yıl dönümü kutlu olsun', date: '29 Ekim 2027' }],
    ['gun-30-1', '30 Ağustos — Zafer', 'mil', 'ig', 'typo', 'lacivert', '', { tag: 'Zafer Bayramı', title: '30 Ağustos', sub: 'Büyük Taarruz’un yıl dönümü kutlu olsun', date: '30 Ağustos 2027' }],
    ['gun-10-1', '10 Kasım — Anma', 'mil', 'ig', 'anma', 'gece', 'bayrak', { tag: 'Saygı, Minnet ve Özlemle', title: '10 Kasım', sub: 'Cumhuriyetimizin kurucusu Gazi Mustafa Kemal Atatürk’ü vefatının yıl dönümünde anıyoruz.' }],
    ['gun-15-1', '15 Temmuz — Anma', 'mil', 'kare', 'anma', 'gece', 'bayrak', { tag: 'Demokrasi ve Millî Birlik Günü', title: '15 Temmuz', sub: 'Şehitlerimizi rahmet ve minnetle anıyoruz.' }],
    ['gun-8m-1', '8 Mart — Modern', 'dun', 'ig', 'bauhaus', 'bordo', '', { tag: '8 Mart', title: 'Dünya Kadınlar Günü', sub: 'Bilimde, sanatta ve hayatın her alanında emeği olan tüm kadınlara' }],
    ['gun-cev-1', 'Çevre Günü — Gönüllüler', 'dun', 'ig', 'editorial', 'zumrut', 'gonullu', { tag: '5 Haziran Dünya Çevre Günü', title: 'Bir Fidan, Bir Gelecek', sub: 'Kampüste 1.000 fidan dikiyoruz — sen de katıl', font: 'Montserrat', date: '5 Haziran 2027', time: '10:00', place: 'Merkez Kampüs' }],
    ['gun-kah-1', 'Dünya Kahve Günü — Sosyal', 'dun', 'kare', 'quote', 'tas', 'kahve', { title: 'Gönül ne kahve ister ne kahvehane, gönül sohbet ister kahve bahane.', speaker: 'Türk atasözü', role: '1 Ekim Dünya Kahve Günü' }],
    ['tor-mez-3', 'Mezuniyet — Kemer Portre', 'tor', 'story', 'arch', 'lacivert', 'mezun2', { tag: 'Mezuniyet Töreni 2027', title: 'Tebrikler Mezunlarımız', sub: 'Yolunuz açık, başarınız daim olsun.', date: '25 Haziran 2027', time: '17:00', place: 'Merkez Kampüs' }],
    ['tor-mez-4', 'Mezuniyet — Geri Sayım', 'tor', 'ig', 'countdown', 'bordo', 'mezuniyet', { tag: 'Mezuniyete Son', num: '10', title: 'Mezuniyet Töreni 2027', date: '25 Haziran 2027', place: 'Merkez Kampüs' }],
    ['tor-mez-5', 'Mezuniyet Programı — Akış', 'tor', 'ig', 'agenda', 'tas', '', { tag: 'Tören Programı', title: 'Mezuniyet Töreni', date: '25 Haziran 2027', place: 'Merkez Kampüs Açık Hava Alanı', items: [['16:00', 'Mezunların toplanması', 'Fakülte alanları'], ['17:00', 'Saygı duruşu ve İstiklal Marşı'], ['17:15', 'Rektörün konuşması'], ['17:45', 'Dereceye girenlere ödül'], ['18:30', 'Kep atma ve fotoğraf']] }],
    ['tor-mez-6', 'Mezuniyet Kolajı', 'tor', 'kare', 'collage', 'lacivert', 'mezun2', { tag: 'Mezuniyet 2027', title: 'Anılarla Dolu Bir Gün', more: ['mezuniyet', 'kampus'] }],
    ['tor-acl-2', 'Açılış Dersi — Zarif', 'tor', 'ig', 'elegant', 'beyaz', 'kutuphane', { tag: 'Akademik Yılı Açılış Dersi', title: 'Bilginin Yolculuğu', sub: 'Prof. Dr. Ad Soyad', date: '27 Eylül 2027', time: '10:00', place: 'Kongre Merkezi' }],
    ['sun-cov-4', 'Sunum Kapağı — Mardin', 'sun', 'sunum', 'slideCover', 'gece', 'ova', { tag: 'Bölgesel Kalkınma', title: 'Mezopotamya Ovası Tarım Stratejisi', sub: 'Saha verileri ve öneriler', speaker: 'Prof. Dr. Ad Soyad' }],
    ['sun-cov-5', 'Sunum Kapağı — Kemer', 'sun', 'sunum', 'arch', 'tas', 'mardin', { tag: 'Faaliyet Raporu', title: '2026 Yılı Kurumsal Faaliyet Raporu', sub: 'Rektörlük · Strateji Geliştirme Daire Başkanlığı' }],
    ['sun-stat-1', 'Sunum — Rakam Slaytı', 'sun', 'sunum', 'stat', 'bordo', '', { tag: 'Öne Çıkan', num: '%42', title: 'Yayın sayısında artış', sub: 'Son iki yılda uluslararası indeksli yayınlarımız' }],
    ['sun-ag-1', 'Sunum — Gündem Slaytı', 'sun', 'sunum', 'collage', 'lacivert', 'kampus', { tag: 'Tanıtım Sunumu', title: 'Mardin Artuklu Üniversitesi', sub: 'Eğitim, araştırma ve toplumsal katkı', more: ['kutuphane', 'lab'] }],
    ['sun-min-1', 'Sunum — Minimal Başlık', 'sun', 'sunum', 'minimal', 'beyaz', '', { num: '03', tag: 'Bölüm', title: 'Araştırma ve Geliştirme', sub: 'Merkezler, laboratuvarlar ve projeler' }],
    ['sos-bau-1', 'Topluluk Tanıtımı — Geometrik', 'sos', 'story', 'bauhaus', 'zumrut', '', { tag: 'Öğrenci Topluluğu', title: 'Fotoğraf Topluluğu Yeni Üyelerini Arıyor', sub: 'Tanışma toplantısı', date: '6 Ekim 2027', time: '15:00', place: 'Öğrenci Yaşam Merkezi' }],
    ['sos-bau-2', 'Şenlik — Geometrik Kare', 'sos', 'kare', 'bauhaus', 'bordo', '', { tag: 'Bahar Şenliği', title: 'Kampüste Festival Var', date: '18–20 Mayıs 2027', place: 'Merkez Kampüs' }],
    ['sos-quote-3', 'Söz Kartı — Kemer', 'sos', 'ig', 'arch', 'gece', 'elyazma', { tag: 'Günün Sözü', title: 'Bilgi, paylaşıldıkça çoğalan tek hazinedir.', sub: '' }],
    ['sos-muze-1', 'Müze Haftası — Editoryal', 'sos', 'ig', 'editorial', 'tas', 'muze', { tag: '18–24 Mayıs Müzeler Haftası', title: 'Geçmişe Açılan Kapı', sub: 'Kampüs müzesi hafta boyunca ücretsiz', font: 'Playfair Display', unit: 'Arkeoloji Bölümü' }],
    ['kar-fuar-1', 'Kariyer Fuarı — Editoryal', 'kar', 'ig', 'editorial', 'lacivert', 'kariyer', { tag: 'Kariyer Fuarı 2027', title: 'Geleceğinle Tanış', sub: '40’tan fazla kurum, staj ve iş olanakları', font: 'Montserrat', date: '16–17 Nisan 2027', time: '10:00', place: 'Kongre Merkezi Fuaye', unit: 'Kariyer Merkezi' }],
    ['kar-staj-1', 'Staj İlanı — Kontrol Listesi', 'kar', 'ig', 'checklist', 'bordo', 'kod', { tag: 'Staj İlanı', title: 'Yazılım Stajyeri Arıyoruz', items: ['Bilgisayar veya yazılım mühendisliği 3. ya da 4. sınıf', 'Temel Python veya JavaScript bilgisi', 'Haftada en az 3 gün çalışabilmek'], date: '20 Mart 2027', place: 'kariyer.artuklu.edu.tr', unit: 'Kariyer Merkezi' }],
    ['kar-cv-1', 'CV Atölyesi — Bilgi Kartı', 'kar', 'kare', 'info', 'zumrut', '', { tag: 'Kariyer İpucu', title: 'Etkili Bir CV İçin', items: ['Tek sayfada, sade ve okunaklı tut', 'Her deneyimi sonuçlarıyla anlat', 'İlana göre anahtar kelimeleri uyarla'], unit: 'Kariyer Merkezi' }],
    ['kar-spk-1', 'Kariyer Söyleşisi — Konuşmacı', 'kar', 'ig', 'speaker', 'gece', 'portre3', { tag: 'Mezun Buluşması', speaker: 'Ad Soyad', role: 'Mezunumuz · Yazılım Mühendisi', title: 'Kampüsten Sektöre: İlk Beş Yılım', date: '9 Nisan 2027', time: '15:00', place: 'Mühendislik Fakültesi Amfi 1' }],
    ['kar-gon-1', 'Gönüllülük Çağrısı — Bölünmüş', 'kar', 'ig', 'split', 'zumrut', 'gonullu', { tag: 'Gönüllü Ol', title: 'Toplumsal Katkı Projelerine Katıl', sub: 'Eğitim, çevre ve sağlık projelerinde gönüllü öğrencilerimizi bekliyoruz.', date: 'Başvuru: 1–15 Mart', place: 'Öğrenci Toplulukları Ofisi' }],
    ['kar-kod-1', 'Hackathon — Geri Sayım', 'kar', 'story', 'countdown', 'gece', 'kod', { tag: 'Hackathon’a', num: '48', unitw: 'SAAT', title: 'Artuklu Hackathon 2027', date: '12–13 Mayıs 2027', place: 'Teknokent' }],
    ['ter-ban-1', 'Tercih — Kemer Tanıtım', 'ter', 'ig', 'arch', 'bordo', 'tercih', { tag: 'Tercih Dönemi 2027', title: 'Geleceğini Artuklu’da Kur', sub: 'Tarihin ve bilimin buluştuğu kampüste yerini al.', place: 'tercih.artuklu.edu.tr' }],
    ['ter-stat-1', 'Tercih — Sayılarla', 'ter', 'story', 'stat', 'bordo', 'tercih', { tag: 'Neden Artuklu?', num: '90+', title: 'Lisans ve Ön Lisans Programı', sub: 'Modern kampüs, uygun yaşam maliyeti, tarihî bir şehir.', items: [['%100', 'Erasmus+'], ['7/24', 'Kütüphane'], ['40+', 'Topluluk']] }],
    ['ter-chk-1', 'Tercih — Neden Biz', 'ter', 'ig', 'checklist', 'lacivert', 'kampus', { tag: 'Tercih Rehberi', title: 'Artuklu’yu Tercih Etmen İçin 5 Neden', items: ['Alanında uzman akademik kadro', 'Erasmus+ ve Mevlana değişim olanakları', 'Kampüs içi yurt ve burs imkânları', 'Güçlü kültür, sanat ve spor hayatı', 'UNESCO geçici listesindeki tarihî Mardin'], date: 'YKS tercih dönemi', dlabel: 'Tercih', place: 'tercih.artuklu.edu.tr' }],
    ['ter-col-1', 'Kampüs Hayatı — Kolaj', 'ter', 'ig', 'collage', 'tas', 'tercih', { tag: 'Kampüs Hayatı', title: 'Burada Öğrenmek Başka', sub: 'Dersler, topluluklar, şenlikler ve Mardin’in eşsiz atmosferi', more: ['kutuphane', 'konser'] }],
    ['ter-cd-1', 'Tercih — Geri Sayım', 'ter', 'kare', 'countdown', 'lacivert', '', { tag: 'Tercihlerin Bitmesine', num: '5', title: 'Tercih Listene Artuklu’yu Ekle', date: 'Son gün: 4 Ağustos', place: 'tercih.artuklu.edu.tr' }],
    ['ter-yt-1', 'Tercih — YouTube Tanıtım', 'ter', 'yt', 'thumb', 'bordo', 'tercih', { tag: 'TANITIM', title: 'Artuklu’da Bir Gün', speaker: 'Kampüs turu · Öğrenci gözünden' }],
    ['ter-ban-2', 'Tercih — Web Manşeti (Kemer)', 'ter', 'banner', 'banner', 'bordo', 'mardin', { tag: 'Tercih Dönemi 2027', title: 'Tarihin Kalbinde Bilim', date: 'Tercih rehberi', place: 'tercih.artuklu.edu.tr' }],
    ['bel-cert-4', 'Sertifika — Lacivert Kurs', 'bel', 'belge', 'certificate', 'beyaz', '', { tag: 'SERTİFİKA', title: 'Python ile Veri Bilimi Kursu', sub: 'Sürekli Eğitim Merkezi tarafından düzenlenen 40 saatlik “Python ile Veri Bilimi” kursunu başarıyla tamamlamıştır.', speaker: 'Ad SOYAD', date: '5 Temmuz 2027', sign2: 'Ad Soyad', sign2r: 'MAUSEM Müdürü' }],
    ['bel-cert-5', 'Onur Belgesi — Taş', 'bel', 'belge', 'certificate', 'tas', '', { tag: 'ONUR BELGESİ', title: 'Akademik Başarı', sub: '2026–2027 akademik yılını bölüm birincisi olarak tamamladığınız için bu belge verilmiştir.', speaker: 'Ad SOYAD', date: '25 Haziran 2027' }],
    ['kart-dav-3', 'Davetiye — Kemer', 'kart', 'a4', 'arch', 'tas', 'cami', { tag: 'Davetiye', title: 'Kültür Mirası Ödül Töreni', sub: 'Onurlu bu gecede sizleri aramızda görmekten mutluluk duyarız.', date: '18 Nisan 2027', time: '19:00', place: 'Zinciriye Medresesi' }],
    ['kart-dav-4', 'İftar Davetiyesi — Fener', 'kart', 'ig', 'elegant', 'gece', 'fener', { tag: 'Davet', title: 'Geleneksel İftar Programı', sub: 'Üniversite ailemizle aynı sofrada buluşalım.', date: '2 Mart 2027', time: '18:40', place: 'Merkez Yemekhane' }],
    ['kart-yaka-3', 'Yaka Kartı — Görevli', 'kart', 'kart', 'badge', 'zumrut', 'portre4', { tag: 'GÖREVLİ', title: 'Kariyer Fuarı 2027', speaker: 'Ad SOYAD', role: 'Organizasyon Ekibi', date: '16–17 Nisan 2027', place: 'Kongre Merkezi' }],
    ['web-ban-3', 'Web Manşeti — Kariyer', 'web', 'banner', 'banner', 'lacivert', 'kariyer', { tag: 'Kariyer Fuarı', title: 'Geleceğinle Tanış', date: '16–17 Nisan 2027', place: 'Kongre Merkezi' }],
    ['web-ban-4', 'Web Manşeti — Müze', 'web', 'banner', 'banner', 'tas', 'muze', { tag: 'Kampüs Müzesi', title: 'Geçmişe Açılan Kapı', date: 'Hafta içi 09:00–17:00', place: 'Merkez Kampüs' }],
    ['web-yt-2', 'YouTube — Panel Kaydı', 'web', 'yt', 'thumb', 'gece', 'kongre', { tag: 'PANEL', title: 'Yükseköğretimde Yapay Zekâ', speaker: 'Tam kayıt · 3 konuşmacı' }],
    ['web-yt-3', 'YouTube — Söyleşi (Kemer)', 'web', 'yt', 'arch', 'bordo', 'soylesi', { tag: 'Söyleşi Kaydı', title: 'Bir Şehri Yazmak', sub: 'Yazar söyleşisinin tamamı' }],
    // ——— 3. seri: Türkiye ve dünyada önemli günler ———
    ['mil-ist-1', '12 Mart — İstiklal Marşı (Takvim)', 'mil', 'ig', 'calendar', 'bordo', '', { day: '12', month: 'Mart', tag: 'İstiklal Marşı’nın Kabulünün 106. Yılı', title: 'İstiklal Marşı’nın Kabulü', sub: 'Millî Şairimiz Mehmet Akif Ersoy’u rahmet ve minnetle anıyoruz.' }],
    ['mil-ist-2', '12 Mart — İstiklal Marşı (Kalem)', 'mil', 'story', 'icon', 'gece', '', { icon: 'nib', big: true, date: '12 Mart 1921', title: 'Korkma, sönmez bu şafaklarda yüzen al sancak', sub: 'İstiklal Marşı’nın kabulünün ve Mehmet Akif Ersoy’u Anma Günü’nün 106. yılı' }],
    ['mil-tip-1', '14 Mart — Tıp Bayramı (Sembol)', 'mil', 'ig', 'icon', 'lacivert', '', { icon: 'pulse', ic: '#ffffff', ic2: '#0b2d66', date: '14 Mart', title: 'Tıp Bayramı Kutlu Olsun', sub: 'Sağlığımız için gece gündüz emek veren tüm sağlık çalışanlarına teşekkürler.' }],
    ['mil-tip-2', '14 Mart — Tıp Bayramı (Kutlama)', 'mil', 'kare', 'burst', 'zumrut', '', { tag: '14 Mart', title: 'Tıp Bayramı', date: 'Kutlu olsun', sub: 'Tüm hekimlerimizin ve sağlık çalışanlarımızın bayramını kutlarız.', seed: 31 }],
    ['mil-fet-1', '29 Mayıs — İstanbul’un Fethi', 'mil', 'ig', 'editorial', 'gece', 'fetih', { tag: '29 Mayıs 1453', title: 'İstanbul’un Fethi', sub: 'Fethin 574. yıl dönümü kutlu olsun', unit: 'Kurumsal İletişim' }],
    ['mil-fet-2', '29 Mayıs — Fetih (Kemer)', 'mil', 'story', 'arch', 'lacivert', 'fetih', { tag: '29 Mayıs', title: 'Bir Çağ Kapandı, Bir Çağ Açıldı', sub: 'İstanbul’un Fethi’nin 574. yıl dönümü' }],
    ['mil-dil-1', '26 Eylül — Türk Dil Bayramı', 'mil', 'ig', 'icon', 'tas', '', { icon: 'nib', date: '26 Eylül', title: 'Türk Dil Bayramı', sub: 'Dilimiz kimliğimizdir; güzel ve doğru Türkçe için.' }],
    ['mil-bas-1', '24 Temmuz — Basın Bayramı', 'mil', 'kare', 'icon', 'gece', '', { icon: 'mic', date: '24 Temmuz', title: 'Gazeteciler ve Basın Bayramı', sub: 'Doğru ve özgür haberciliğin emekçilerine' }],
    ['mil-gaz-1', '10 Ocak — Çalışan Gazeteciler Günü', 'mil', 'ig', 'calendar', 'lacivert', '', { day: '10', month: 'Ocak', tag: 'Çalışan Gazeteciler Günü', title: 'Haberin Emekçilerine Teşekkürler', sub: 'Kamuoyunu doğru bilgilendiren tüm basın mensuplarının gününü kutlarız.' }],
    ['mil-ann-1', 'Anneler Günü — Editoryal', 'mil', 'ig', 'editorial', 'bordo', 'anne', { tag: 'Anneler Günü', title: 'Sevginin En Güzel Hâli', sub: 'Tüm annelerimizin Anneler Günü kutlu olsun', unit: 'Kurumsal İletişim' }],
    ['mil-ann-2', 'Anneler Günü — Lale Kemer', 'mil', 'story', 'arch', 'tas', 'lale', { tag: 'Anneler Günü', title: 'İyi ki Varsın Anne', sub: 'Emeği, sabrı ve sevgisiyle hayatımızı güzelleştiren tüm annelere' }],
    ['mil-ann-3', 'Anneler Günü — Kalp', 'mil', 'kare', 'icon', 'beyaz', '', { icon: 'heart', date: 'Mayıs’ın ikinci pazarı', title: 'Anneler Günü Kutlu Olsun', sub: 'Dünyanın en güzel mesleği: annelik' }],
    ['mil-bab-1', 'Babalar Günü — Duotone', 'mil', 'ig', 'duotone', 'lacivert', 'baba', { tag: 'Babalar Günü', title: 'Güçlü Omuzlar, Sonsuz Sevgi', sub: 'Tüm babalarımızın Babalar Günü kutlu olsun' }],
    ['mil-nev-1', 'Nevruz — Editoryal', 'mil', 'ig', 'editorial', 'zumrut', 'nevruz', { tag: '21 Mart', title: 'Nevruz Bayramınız Kutlu Olsun', sub: 'Baharın, bereketin ve yeniden doğuşun bayramı', unit: 'Kurumsal İletişim' }],
    ['mil-nev-2', 'Nevruz — Ateş Sembolü', 'mil', 'kare', 'icon', 'bordo', '', { icon: 'flame', ic2: '#f7c948', date: '21 Mart', title: 'Nevruz', sub: 'Baharın müjdecisi, kardeşliğin sofrası' }],
    ['mil-dep-1', '6 Şubat — Depremde Kaybettiklerimiz', 'mil', 'ig', 'anma', 'gece', 'mum', { tag: '6 Şubat', title: 'Unutmadık, Unutmayacağız', sub: 'Depremlerde hayatını kaybeden canlarımızı rahmetle anıyoruz.' }],
    ['mil-may-1', '1 Mayıs — Emek ve Dayanışma', 'mil', 'ig', 'bauhaus', 'bordo', '', { tag: '1 Mayıs', title: 'Emek ve Dayanışma Günü', sub: 'Alın terinin ve emeğin değer bulduğu nice yıllara' }],
    ['mil-ogr-2', '24 Kasım — Öğretmenler Günü (Takvim)', 'mil', 'ig', 'calendar', 'tas', '', { day: '24', month: 'Kasım', tag: 'Öğretmenler Günü', title: 'Bilgiyle Yol Gösterenlere', sub: 'Başöğretmen Atatürk başta olmak üzere tüm öğretmenlerimizi saygıyla anıyoruz.' }],
    ['mil-ogr-3', '24 Kasım — Öğretmenler Günü (Kitap)', 'mil', 'story', 'icon', 'lacivert', '', { icon: 'book', big: true, date: '24 Kasım', title: 'Öğretmenler Günü Kutlu Olsun', sub: 'Bir harf öğretenin emeği ödenmez.' }],
    ['mil-29-3', '29 Ekim — Ay Yıldız', 'mil', 'story', 'icon', 'bordo', '', { icon: 'ayyildiz', ic: '#ffffff', big: true, date: '29 Ekim 1923', title: 'Cumhuriyet Bayramımız Kutlu Olsun', sub: 'Cumhuriyetimizin 104. yılında Gazi Mustafa Kemal Atatürk ve silah arkadaşlarını minnetle anıyoruz.' }],
    ['mil-29-4', '29 Ekim — Kutlama', 'mil', 'ig', 'burst', 'bordo', '', { tag: 'Cumhuriyetimizin 104. Yılı', title: 'Cumhuriyet Bayramı', date: '29 Ekim', sub: 'Nice yüz yıllara!', seed: 29 }],
    ['mil-23-2', '23 Nisan — Kutlama', 'mil', 'kare', 'burst', 'lacivert', '', { tag: '23 Nisan', title: 'Ulusal Egemenlik ve Çocuk Bayramı', date: 'Kutlu olsun', seed: 23 }],
    ['mil-19-2', '19 Mayıs — Takvim', 'mil', 'ig', 'calendar', 'lacivert', '', { day: '19', month: 'Mayıs', tag: 'Atatürk’ü Anma, Gençlik ve Spor Bayramı', title: 'Gençliğe Hitabe’nin Işığında', sub: 'Bayramımız kutlu olsun' }],
    ['mil-30-2', '30 Ağustos — Takvim', 'mil', 'kare', 'calendar', 'gece', '', { day: '30', month: 'Ağustos', tag: 'Zafer Bayramı', title: 'Büyük Zafer’in 105. Yılı', sub: '' }],
    ['mil-18-2', '18 Mart — Takvim', 'mil', 'story', 'calendar', 'bordo', '', { day: '18', month: 'Mart', tag: 'Çanakkale Zaferi ve Şehitleri Anma Günü', title: 'Çanakkale Geçilmez', sub: 'Zaferin 112. yıl dönümünde aziz şehitlerimizi rahmet ve minnetle anıyoruz.' }],
    ['mil-10-2', '10 Kasım — Mum', 'mil', 'kare', 'anma', 'gece', 'mum', { tag: '10 Kasım · 09.05', title: 'Özlemle Anıyoruz', sub: 'Gazi Mustafa Kemal Atatürk’ü ebediyete intikalinin yıl dönümünde saygıyla anıyoruz.' }],
    ['dun-anadil-1', '21 Şubat — Anadili Günü (Minimal)', 'dun', 'ig', 'minimal', 'beyaz', 'elyazma', { num: '21.02', tag: 'Uluslararası Anadili Günü', title: 'Her Dil Bir Dünya', sub: 'Türkçe · Kurmancî · Zazakî · Arapça · Süryanice — Mardin’in dilleri ortak hazinemiz.', unit: 'Yaşayan Diller Enstitüsü' }],
    ['dun-anadil-2', '21 Şubat — Anadili Günü (Takvim)', 'dun', 'kare', 'calendar', 'bordo', '', { day: '21', month: 'Şubat', tag: 'Uluslararası Anadili Günü', title: 'Dilimiz, Hafızamız', sub: '' }],
    ['dun-kadbil-1', '11 Şubat — Bilimde Kadınlar', 'dun', 'ig', 'arch', 'lacivert', 'lab', { tag: '11 Şubat', title: 'Bilimde Kadınlar ve Kız Çocukları Günü', sub: 'Bilimin geleceği, fırsat eşitliğiyle güçlenir.' }],
    ['dun-rad-1', '13 Şubat — Dünya Radyo Günü', 'dun', 'kare', 'icon', 'bordo', '', { icon: 'radio', date: '13 Şubat', title: 'Dünya Radyo Günü', sub: 'Sesini dinle, frekansını paylaş.' }],
    ['dun-kan-1', '4 Şubat — Dünya Kanser Günü', 'dun', 'ig', 'icon', 'beyaz', '', { icon: 'ribbon', date: '4 Şubat', title: 'Dünya Kanser Günü', sub: 'Erken tanı hayat kurtarır. Taramalarınızı ihmal etmeyin.' }],
    ['dun-pi-1', '14 Mart — Pi ve Matematik Günü', 'dun', 'kare', 'icon', 'lacivert', '', { icon: 'pi', date: '14 Mart', title: 'Uluslararası Matematik Günü', sub: 'π ≈ 3,14159… Sonsuza uzanan bir merak.' }],
    ['dun-su-1', '22 Mart — Dünya Su Günü (Damla)', 'dun', 'ig', 'icon', 'lacivert', '', { icon: 'drop', ic: '#6cc3f0', ic2: '#ffffff', date: '22 Mart', title: 'Dünya Su Günü', sub: 'Her damla bir gelecek. Suyu koru, tasarruflu kullan.' }],
    ['dun-su-2', '22 Mart — Dünya Su Günü (Fotoğraf)', 'dun', 'story', 'duotone', 'lacivert', 'su', { tag: '22 Mart Dünya Su Günü', title: 'Su Hayattır', sub: 'Gelecek nesillere temiz su bırakalım' }],
    ['dun-siir-1', '21 Mart — Dünya Şiir Günü', 'dun', 'ig', 'quote', 'tas', 'elyazma', { title: 'Gelin tanış olalım, işi kolay kılalım; sevelim sevilelim, dünya kimseye kalmaz.', speaker: 'Yunus Emre', role: '21 Mart Dünya Şiir Günü' }],
    ['dun-tiy-1', '27 Mart — Dünya Tiyatro Günü', 'dun', 'kare', 'duotone', 'bordo', 'tiyatro', { tag: '27 Mart', title: 'Dünya Tiyatro Günü', sub: 'Perde açılıyor; sahne sizin' }],
    ['dun-otz-1', '2 Nisan — Otizm Farkındalık Günü', 'dun', 'ig', 'icon', 'lacivert', '', { icon: 'infinity', ic: '#7cc4ff', date: '2 Nisan', title: 'Dünya Otizm Farkındalık Günü', sub: 'Farklılıklarımızla birlikte, anlayarak ve kapsayarak.' }],
    ['dun-sag-1', '7 Nisan — Dünya Sağlık Günü', 'dun', 'kare', 'icon', 'zumrut', '', { icon: 'pulse', ic: '#ffffff', ic2: '#0f4c45', date: '7 Nisan', title: 'Dünya Sağlık Günü', sub: 'Sağlıklı bir gelecek, bugünkü alışkanlıklarla başlar.' }],
    ['dun-dun-1', '22 Nisan — Dünya Günü (Fotoğraf)', 'dun', 'ig', 'editorial', 'gece', 'dunya', { tag: '22 Nisan', title: 'Tek Bir Gezegenimiz Var', sub: 'Dünya Günü’nde doğayı korumak için harekete geç', unit: 'Sürdürülebilirlik Ofisi' }],
    ['dun-dun-2', '22 Nisan — Dünya Günü (Küre)', 'dun', 'story', 'icon', 'zumrut', '', { icon: 'globe', big: true, date: '22 Nisan', title: 'Dünya Günü', sub: 'Geri dönüştür, tasarruf et, ağaç dik.' }],
    ['dun-kit-1', '23 Nisan — Dünya Kitap Günü', 'dun', 'ig', 'icon', 'tas', '', { icon: 'book', date: '23 Nisan', title: 'Dünya Kitap ve Telif Hakları Günü', sub: 'Bir kitap, bin hayat. Kütüphanemiz sizi bekliyor.', unit: 'Kütüphane ve Dokümantasyon' }],
    ['dun-kit-2', '23 Nisan — Kitap Kolajı', 'dun', 'ig', 'collage', 'beyaz', 'kutuphane', { tag: '23 Nisan Dünya Kitap Günü', title: 'Sayfalar Arasında Bir Dünya', sub: 'Okumak, düşünmenin en güzel yolu', more: ['kitap', 'elyazma'], unit: 'Kütüphane ve Dokümantasyon' }],
    ['dun-bas-1', '3 Mayıs — Basın Özgürlüğü Günü', 'dun', 'kare', 'icon', 'gece', '', { icon: 'nib', date: '3 Mayıs', title: 'Dünya Basın Özgürlüğü Günü', sub: 'Doğru bilgi, özgür toplum' }],
    ['dun-avr-1', '9 Mayıs — Avrupa Günü', 'dun', 'ig', 'bauhaus', 'lacivert', '', { tag: '9 Mayıs Avrupa Günü', title: 'Erasmus+ ile Sınırları Aş', sub: 'Değişim programlarımızla Avrupa’da okuma fırsatı', unit: 'Uluslararası İlişkiler Ofisi' }],
    ['dun-kul-1', '21 Mayıs — Kültürel Çeşitlilik Günü', 'dun', 'kare', 'collage', 'tas', 'mardin', { tag: '21 Mayıs', title: 'Kültürel Çeşitlilik Günü', sub: 'Farklılıklarımız zenginliğimiz', more: ['cami', 'muze'] }],
    ['dun-muz-1', '21 Haziran — Dünya Müzik Günü (Ud)', 'dun', 'ig', 'editorial', 'gece', 'ud', { tag: '21 Haziran', title: 'Dünya Müzik Günü', sub: 'Mezopotamya’nın ezgileri kampüste', unit: 'Türk Müziği Bölümü' }],
    ['dun-muz-2', '21 Haziran — Dünya Müzik Günü (Nota)', 'dun', 'kare', 'icon', 'bordo', '', { icon: 'note', date: '21 Haziran', title: 'Dünya Müzik Günü', sub: 'Müziğin evrensel dilinde buluşalım' }],
    ['dun-gen-1', '12 Ağustos — Gençlik Günü', 'dun', 'story', 'bauhaus', 'zumrut', '', { tag: '12 Ağustos', title: 'Uluslararası Gençlik Günü', sub: 'Geleceği gençler yazar' }],
    ['dun-oku-1', '8 Eylül — Okuryazarlık Günü', 'dun', 'ig', 'calendar', 'zumrut', '', { day: '8', month: 'Eylül', tag: 'Dünya Okuryazarlık Günü', title: 'Okumak Özgürleştirir', sub: 'Herkes için nitelikli eğitim ve okuma kültürü' }],
    ['dun-bar-1', '21 Eylül — Dünya Barış Günü', 'dun', 'ig', 'icon', 'beyaz', '', { icon: 'olive', ic: '#5c7a3a', ic2: '#8f1860', date: '21 Eylül', title: 'Dünya Barış Günü', sub: 'Yurtta sulh, cihanda sulh.' }],
    ['dun-tur-1', '27 Eylül — Dünya Turizm Günü', 'dun', 'story', 'editorial', 'lacivert', 'ova', { tag: '27 Eylül Dünya Turizm Günü', title: 'Mardin’i Keşfet', sub: 'Taşın, tarihin ve ovanın şehri', font: 'Playfair Display' }],
    ['dun-hay-1', '4 Ekim — Hayvanları Koruma Günü (Fotoğraf)', 'dun', 'kare', 'split', 'zumrut', 'hayvan', { tag: '4 Ekim', title: 'Hayvanları Koruma Günü', sub: 'Onlar da bu dünyanın sakini. Kampüsteki dostlarımızı koruyalım.' }],
    ['dun-hay-2', '4 Ekim — Hayvanları Koruma Günü (Pati)', 'dun', 'ig', 'icon', 'tas', '', { icon: 'paw', date: '4 Ekim', title: 'Hayvanları Koruma Günü', sub: 'Bir kap su, bir avuç mama, bir dünya sevgi.' }],
    ['dun-ruh-1', '10 Ekim — Ruh Sağlığı Günü', 'dun', 'ig', 'icon', 'zumrut', '', { icon: 'care', ic: '#f4b6c8', ic2: '#ffffff', date: '10 Ekim', title: 'Dünya Ruh Sağlığı Günü', sub: 'Kendine iyi bak, yardım istemek güçtür. Psikolojik danışmanlık birimimiz yanınızda.', unit: 'Psikolojik Danışmanlık Birimi' }],
    ['dun-gid-1', '16 Ekim — Dünya Gıda Günü', 'dun', 'ig', 'editorial', 'zumrut', 'gida', { tag: '16 Ekim', title: 'Dünya Gıda Günü', sub: 'İsrafı önle, bereketi paylaş', unit: 'Ziraat Fakültesi' }],
    ['dun-gid-2', '16 Ekim — Buğday Başağı', 'dun', 'kare', 'icon', 'tas', '', { icon: 'wheat', ic: '#b8860b', date: '16 Ekim', title: 'Ekmeğini İsraf Etme', sub: 'Dünya Gıda Günü' }],
    ['dun-diy-1', '14 Kasım — Dünya Diyabet Günü', 'dun', 'kare', 'icon', 'beyaz', '', { icon: 'ring', ic: '#2f7de1', date: '14 Kasım', title: 'Dünya Diyabet Günü', sub: 'Düzenli hareket, dengeli beslenme, erken tanı.' }],
    ['dun-coc-1', '20 Kasım — Dünya Çocuk Hakları Günü', 'dun', 'ig', 'icon', 'bordo', '', { icon: 'balloon', ic: '#f7c948', ic2: '#ffffff', date: '20 Kasım', title: 'Dünya Çocuk Hakları Günü', sub: 'Her çocuk güvenle büyümeyi, oynamayı ve öğrenmeyi hak eder.' }],
    ['dun-kad-1', '25 Kasım — Kadına Şiddete Karşı', 'dun', 'ig', 'icon', 'gece', '', { icon: 'ribbon', ic: '#f08a24', big: true, date: '25 Kasım', title: 'Kadına Yönelik Şiddete Karşı Uluslararası Mücadele Günü', sub: 'Sessiz kalma. Şiddetin her türlüsüne karşıyız.' }],
    ['dun-eng-1', '3 Aralık — Engelliler Günü', 'dun', 'ig', 'icon', 'lacivert', '', { icon: 'care', ic: '#f7c948', ic2: '#ffffff', date: '3 Aralık', title: 'Dünya Engelliler Günü', sub: 'Engelsiz bir kampüs, engelsiz bir gelecek.', unit: 'Engelsiz Üniversite Birimi' }],
    ['dun-gon-1', '5 Aralık — Dünya Gönüllüler Günü', 'dun', 'kare', 'burst', 'zumrut', '', { tag: '5 Aralık', title: 'Dünya Gönüllüler Günü', date: 'Teşekkürler', sub: 'Zamanını ve emeğini paylaşan tüm gönüllülerimize', seed: 5 }],
    ['dun-ih-1', '10 Aralık — İnsan Hakları Günü', 'dun', 'ig', 'icon', 'lacivert', '', { icon: 'scales', ic: '#e7c66a', date: '10 Aralık', title: 'İnsan Hakları Günü', sub: 'Onur ve haklar bakımından herkes eşit doğar.' }],
    ['dun-arp-1', '18 Aralık — Dünya Arapça Günü', 'dun', 'ig', 'elegant', 'tas', 'elyazma', { tag: '18 Aralık', title: 'Dünya Arapça Günü', sub: 'اليوم العالمي للغة العربية' }],
    ['dun-gun-1', 'Yaz Gündönümü — Güneş', 'dun', 'kare', 'icon', 'bordo', '', { icon: 'sun', ic: '#f7c948', date: '21 Haziran', title: 'Yaz Gündönümü', sub: 'Yılın en uzun gününde güneş kampüste' }],
    ['gun-hic-1', 'Hicri Yılbaşı', 'gun', 'ig', 'kandil', 'lacivert', '', { tag: 'Hicri Yeni Yıl', title: 'Hicri Yılbaşınız Mübarek Olsun', sub: 'Yeni yılın tüm insanlığa huzur ve barış getirmesini dileriz.' }],
    ['gun-asr-1', 'Aşure Günü — Kutlama', 'gun', 'kare', 'burst', 'tas', '', { tag: 'Bereket ve Paylaşma', title: 'Aşure Günü', date: 'Hayırlı olsun', sub: 'Komşuluğun, paylaşmanın ve dayanışmanın tatlı günü', seed: 8 }],
    ['gun-yil-2', 'Yeni Yıl — Kutlama', 'gun', 'ig', 'burst', 'gece', '', { tag: 'Mutlu Yıllar', title: 'Yeni Yılınız Kutlu Olsun', date: '1 Ocak', sub: 'Sağlık, huzur ve başarı dolu bir yıl dileriz.', seed: 101 }]
  ];
  const kid = s => { let h1 = 0x811c9dc5, h2 = 0x1b873593; for (let i = 0; i < s.length; i++) { h1 = Math.imul(h1 ^ s.charCodeAt(i), 16777619) >>> 0; h2 = Math.imul(h2 ^ s.charCodeAt(i), 2246822519) >>> 0; } return 'k' + h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0'); };
  const FONTS = ['Montserrat', 'Playfair Display', 'Oswald', 'Cinzel', 'Cormorant Garamond', 'Great Vibes', 'Anton'];
  /* yazı tipleri gerçekten yüklenene kadar bekler: ölçüm, yedek yazı tipiyle yapılırsa şablon taşar */
  async function fontsReady() {
    try { await Promise.all(FONTS.flatMap(f => ['400', '500', '600', '700', '800'].map(w => document.fonts.load(`${w} 40px "${f}"`)).concat([document.fonts.load(`italic 500 40px "${f}"`)]))); await document.fonts.ready; } catch (e) { }
    const c = document.createElement('canvas').getContext('2d'), probe = 'Mardin Artuklu ÜĞİŞÇÖ 2027';
    const ok = f => { c.font = `700 40px monospace`; const a = c.measureText(probe).width; c.font = `700 40px "${f}", monospace`; return Math.abs(c.measureText(probe).width - a) > 0.5; };
    for (let i = 0; i < 75; i++) { const miss = FONTS.filter(f => !ok(f)); if (!miss.length) return true; if (i % 10 === 0) try { await Promise.all(miss.map(f => document.fonts.load(`700 40px "${f}"`))); } catch (e) { } await sleep(200); }
    console.warn('Bazı yazı tipleri yüklenemedi; şablon ölçüleri yaklaşık olabilir'); return false;
  }
  function buildOne(t, imgOf) {
    const [id, name, cat, fmt, lay, pal, img, c] = t; const b = new Builder(fmt, P[pal]); if (c.ts) b.ts = Math.max(0.75, Math.min(1.5, +c.ts || 1)); if (/^(600|700|800)$/.test(c.tw || '')) b.tw = c.tw;
    L[lay](b, c, img ? imgOf(img) : null, imgOf);
    return { id: kid('tp:' + id), key: id, name, cat: CAT[cat], fmt, w: b.w, h: b.h, d: b.design(name) };
  }
  async function buildAll(o) {
    o = o || {}; await fontsReady(); const imgOf = o.imgOf || placeholder;
    return (o.only ? T.filter(t => o.only.includes(t[0])) : T).map(t => buildOne(t, imgOf));
  }
  /* küçük resim: tasarımı geçici olarak tuvale uygulayıp çizer, sonra eski tasarımı geri koyar */
  async function renderThumb(d, maxW) {
    const prev = captureDesign(); let out = '';
    try { applyDesign(JSON.parse(JSON.stringify(d))); await sleep(60); const c = await renderPoster((maxW || 360) / state.canvas.width, { keep: true }); out = c.toDataURL('image/jpeg', 0.8); }
    finally { try { applyDesign(prev); } catch (e) { } }
    return out;
  }
  async function publishAll(o) {
    o = o || {}; if (!isAdmin()) throw new Error('Yalnızca yöneticiler yayınlayabilir');
    const log = o.log || (m => console.log(m)); await stockMap();
    const need = [...new Set(T.flatMap(t => [t[6]].concat(t[7].more || [], (t[7].people || []).map(p => p[0]))).filter(Boolean))];
    const imgs = {};
    for (const k of need) { if (o.noImages) { imgs[k] = STOCK[k] || placeholder(k); continue; } try { imgs[k] = await ensureImage(k, log); } catch (e) { log('Fotoğraf üretilemedi (' + k + '): ' + e.message + ' — yer tutucu kullanılıyor'); imgs[k] = placeholder(k); if (/kota/i.test(e.message)) o.noImages = true; } }
    const list = await buildAll({ imgOf: k => imgs[k], only: o.only }); let n = 0;
    for (const it of list) {
      log('Yayınlanıyor: ' + it.name);
      const thumb = await renderThumb(it.d, 360);
      await api('PUT', '/ktpl/' + it.id, { name: it.name, cat: it.cat, w: Math.round(it.w), h: Math.round(it.h), thumb, d: it.d, sort: 1000 - (++n) });
    }
    log('Tamamlandı: ' + n + ' şablon'); try { window.__mtpLoaded = 0; KC = null; loadGallery(true); } catch (e) { }
    return n;
  }

  /* ---------------- galeri ---------------- */
  let KT = null, loading = null;
  const FILT = { cat: '', fmt: '', q: '' };
  const fmtOf = t => { const r = t.w / Math.max(1, t.h); return r > 2.2 ? 'banner' : r > 1.25 ? 'yatay' : r > 0.95 ? 'kare' : r > 0.66 ? 'dikey' : 'hikaye'; };
  const FMTN = { '': 'Tüm biçimler', dikey: 'Dikey', kare: 'Kare', hikaye: 'Hikâye', yatay: 'Yatay', banner: 'Manşet' };
  async function loadGallery(force) {
    if (!HM().CL || (!HM().CL.uid && !HM().CL.guest)) return; if (KT && !force) return render();
    if (loading) return loading;
    loading = (async () => { let ch = true; try { const r = await ktplGet(!!force); ch = r.changed || !KT; KT = r.list; } catch (e) { if (!KT) KT = []; } loading = null; if (ch) { render(); renderEditor(); } })();
    return loading;
  }
  /* Kurumsal şablon listesi tek yerden: önce küçük bir damga sorulur, liste yalnız değiştiyse yeniden indirilir (≈3 MB).
     Ana sayfa, editör paneli ve kurum modülü aynı önbelleği kullanır. */
  let KC = null, KS = '', KP = null;
  function ktplGet(force) {
    if (KP) return KP;
    KP = (async () => {
      try {
        if (KC && !force) return { list: KC, changed: false };
        if (KC) { const s = await api('GET', '/ktpl?stamp=1'); if (s && s.stamp === KS) return { list: KC, changed: false }; }
        const r = await fetch('/api/ktpl', { credentials: 'same-origin', headers: { 'X-Requested-With': 'studyo' } }); if (!r.ok) throw new Error('Şablonlar alınamadı');
        KS = r.headers.get('X-Ktpl-Stamp') || ''; KC = await r.json(); return { list: KC, changed: true };
      } finally { KP = null; }
    })();
    return KP;
  }
  window.madiKtpl = { get: f => ktplGet(f).then(r => r.list), invalidate: () => { KC = null; KS = ''; } };
  async function openK(t) {
    try { say('Şablon açılıyor…'); const rec = await api('GET', '/ktpl/' + t.id); if (!rec || !rec.d) throw new Error('Şablon okunamadı'); const d = rec.d; d.tpl = null; HM().openProject({ id: 'p_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: t.name, d }); try { if (window.__madiHome && window.__madiHome.hide) window.__madiHome.hide(); } catch (e) { } }
    catch (e) { say(e.message); }
  }
  const PALN = { bordo: 'MAÜ Bordo', lacivert: 'Lacivert', gece: 'Gece', tas: 'Mardin Taşı', beyaz: 'Beyaz', zumrut: 'Zümrüt' };
  const byId = () => { const m = {}; T.forEach(t => { m[kid('tp:' + t[0])] = t; }); return m; };
  async function preview(t) {
    const src = byId()[t.id], m = document.createElement('div'); m.className = 'tp-pv'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); m.setAttribute('aria-label', t.name);
    m.innerHTML = `<div class="tp-pc"><button type="button" class="tp-x" data-x aria-label="Kapat">✕</button><div class="tp-pi"><img data-im src="${esc(t.thumb || '')}" alt="${esc(t.name)} önizleme"></div><div class="tp-pr"><small>${esc(t.cat || 'Genel')} · ${esc((F[src && src[3]] || {}).n || '')}</small><h3>${esc(t.name)}</h3>
      ${src ? `<p class="tp-pl">Renk teması</p><div class="tp-pp">${Object.keys(P).map(k => `<button type="button" data-pal="${k}" class="${k === src[5] ? 'on' : ''}" title="${PALN[k]}"><i style="background:${P[k].bg};box-shadow:inset 0 0 0 3px ${P[k].acc}"></i><span>${PALN[k]}</span></button>`).join('')}</div><p class="tp-ph">Renk değiştirince önizleme yenilenir; şablon seçtiğiniz renkle açılır.</p>` : ''}
      <button type="button" class="tp-use" data-use>Bu şablonla başla</button><p class="tp-ph">Tüm metinler, fotoğraflar ve renkler editörde değiştirilebilir.</p></div></div>`;
    document.body.appendChild(m);
    const close = () => { m.remove(); document.removeEventListener('keydown', kd, true); }, kd = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    document.addEventListener('keydown', kd, true);
    let pal = src ? src[5] : null, built = null, stock = null;
    const imgFor = async () => { if (!stock) { try { stock = await stockMap(); } catch (e) { stock = {}; } } return k => stock[k] || placeholder(k); };
    m.addEventListener('mousedown', e => { if (e.target === m) close(); });
    m.addEventListener('click', async e => {
      if (e.target.closest('[data-x]')) return close();
      const pb = e.target.closest('[data-pal]');
      if (pb && src) {
        pal = pb.dataset.pal; m.querySelectorAll('[data-pal]').forEach(x => x.classList.toggle('on', x === pb));
        if (pal === src[5]) { built = null; m.querySelector('[data-im]').src = t.thumb; return; }
        m.querySelector('.tp-pi').classList.add('ld');
        try { await fontsReady(); const io = await imgFor(), x = src.slice(); x[5] = pal; built = buildOne(x, io); m.querySelector('[data-im]').src = await renderThumb(built.d, 520); } catch (er) { say(er.message); }
        m.querySelector('.tp-pi').classList.remove('ld'); return;
      }
      if (e.target.closest('[data-use]')) {
        if (built) { const d = JSON.parse(JSON.stringify(built.d)); close(); HM().openProject({ id: 'p_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: t.name, d }); try { HM().hide && HM().hide(); } catch (er) { } }
        else { close(); openK(t); }
      }
    });
    setTimeout(() => { const u = m.querySelector('[data-use]'); u && u.focus(); }, 30);
  }

  /* ---------------- yaklaşan önemli günler ---------------- */
  // sabit günler: ay-gün → şablon anahtarları
  const FIXED = { '1-1': ['gun-yil-2', 'gun-kut-4'], '1-10': ['mil-gaz-1'], '2-4': ['dun-kan-1'], '2-6': ['mil-dep-1'], '2-11': ['dun-kadbil-1'], '2-13': ['dun-rad-1'], '2-21': ['dun-anadil-1', 'dun-anadil-2'],
    '3-8': ['gun-8m-1'], '3-12': ['mil-ist-1', 'mil-ist-2'], '3-14': ['mil-tip-1', 'mil-tip-2', 'dun-pi-1'], '3-18': ['mil-18-2', 'gun-anma-1'], '3-21': ['mil-nev-1', 'mil-nev-2', 'dun-siir-1'], '3-22': ['dun-su-1', 'dun-su-2'], '3-27': ['dun-tiy-1'],
    '4-2': ['dun-otz-1'], '4-7': ['dun-sag-1'], '4-22': ['dun-dun-1', 'dun-dun-2'], '4-23': ['mil-23-2', 'gun-kut-1', 'dun-kit-1', 'dun-kit-2'], '5-1': ['mil-may-1'], '5-3': ['dun-bas-1'], '5-9': ['dun-avr-1'], '5-18': ['sos-muze-1'],
    '5-19': ['mil-19-2', 'gun-kut-2'], '5-21': ['dun-kul-1'], '5-29': ['mil-fet-1', 'mil-fet-2'], '6-5': ['gun-cev-1'], '6-21': ['dun-muz-1', 'dun-muz-2', 'dun-gun-1'], '7-15': ['gun-15-1'], '7-24': ['mil-bas-1'],
    '8-12': ['dun-gen-1'], '8-30': ['mil-30-2', 'gun-30-1'], '9-8': ['dun-oku-1'], '9-21': ['dun-bar-1'], '9-26': ['mil-dil-1'], '9-27': ['dun-tur-1'], '10-1': ['gun-kah-1'], '10-4': ['dun-hay-1', 'dun-hay-2'],
    '10-10': ['dun-ruh-1'], '10-16': ['dun-gid-1', 'dun-gid-2'], '10-29': ['mil-29-3', 'mil-29-4', 'gun-29-1', 'gun-29-2'], '11-10': ['mil-10-2', 'gun-10-1'], '11-14': ['dun-diy-1'], '11-20': ['dun-coc-1'],
    '11-24': ['mil-ogr-2', 'mil-ogr-3', 'gun-kut-3'], '11-25': ['dun-kad-1'], '12-3': ['dun-eng-1'], '12-5': ['dun-gon-1'], '12-10': ['dun-ih-1'], '12-18': ['dun-arp-1'] };
  const FLBL = { '1-1': 'Yeni Yıl', '1-10': 'Çalışan Gazeteciler Günü', '2-4': 'Dünya Kanser Günü', '2-6': 'Depremde kaybettiklerimizi anma', '2-11': 'Bilimde Kadınlar ve Kız Çocukları Günü', '2-13': 'Dünya Radyo Günü', '2-21': 'Uluslararası Anadili Günü',
    '3-8': 'Dünya Kadınlar Günü', '3-12': 'İstiklal Marşı’nın Kabulü', '3-14': 'Tıp Bayramı · Matematik Günü', '3-18': 'Çanakkale Zaferi', '3-21': 'Nevruz · Dünya Şiir Günü', '3-22': 'Dünya Su Günü', '3-27': 'Dünya Tiyatro Günü',
    '4-2': 'Otizm Farkındalık Günü', '4-7': 'Dünya Sağlık Günü', '4-22': 'Dünya Günü', '4-23': 'Ulusal Egemenlik ve Çocuk Bayramı · Kitap Günü', '5-1': 'Emek ve Dayanışma Günü', '5-3': 'Basın Özgürlüğü Günü', '5-9': 'Avrupa Günü', '5-18': 'Müzeler Günü',
    '5-19': 'Gençlik ve Spor Bayramı', '5-21': 'Kültürel Çeşitlilik Günü', '5-29': 'İstanbul’un Fethi', '6-5': 'Dünya Çevre Günü', '6-21': 'Dünya Müzik Günü · Yaz Gündönümü', '7-15': 'Demokrasi ve Millî Birlik Günü', '7-24': 'Gazeteciler ve Basın Bayramı',
    '8-12': 'Uluslararası Gençlik Günü', '8-30': 'Zafer Bayramı', '9-8': 'Dünya Okuryazarlık Günü', '9-21': 'Dünya Barış Günü', '9-26': 'Türk Dil Bayramı', '9-27': 'Dünya Turizm Günü', '10-1': 'Dünya Kahve Günü', '10-4': 'Hayvanları Koruma Günü',
    '10-10': 'Dünya Ruh Sağlığı Günü', '10-16': 'Dünya Gıda Günü', '10-29': 'Cumhuriyet Bayramı', '11-10': 'Atatürk’ü Anma Günü', '11-14': 'Dünya Diyabet Günü', '11-20': 'Dünya Çocuk Hakları Günü',
    '11-24': 'Öğretmenler Günü', '11-25': 'Kadına Yönelik Şiddete Karşı Mücadele Günü', '12-3': 'Dünya Engelliler Günü', '12-5': 'Dünya Gönüllüler Günü', '12-10': 'İnsan Hakları Günü', '12-18': 'Dünya Arapça Günü' };
  // hicrî takvime bağlı günler (Diyanet dinî günler takvimi); yeni yıl eklendikçe genişletilir
  const REL = { 2027: [['1-4', 'Miraç Kandili', ['gun-kan-1']], ['1-22', 'Berat Kandili', ['gun-kan-2']], ['2-8', 'Ramazan başlangıcı', ['gun-ram-1', 'kart-dav-4', 'kart-dav-2']], ['3-5', 'Kadir Gecesi', ['gun-kan-3']],
    ['3-9', 'Ramazan Bayramı', ['gun-bay-1', 'gun-bay-3']], ['5-16', 'Kurban Bayramı', ['gun-bay-2', 'gun-bay-4']], ['6-6', 'Hicrî Yılbaşı', ['gun-hic-1']], ['6-15', 'Aşure Günü', ['gun-asr-1']], ['8-13', 'Mevlid Kandili', ['gun-mev-1']],
    ['12-2', 'Regaip Kandili', ['gun-kan-4']], ['12-24', 'Miraç Kandili', ['gun-kan-1']]] };
  const nthSunday = (y, mo, n) => { const d = new Date(y, mo - 1, 1); const first = 1 + ((7 - d.getDay()) % 7); return new Date(y, mo - 1, first + 7 * (n - 1)); };
  const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  function upcoming(days, now) {
    now = now || new Date(); const t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()), out = [], names = {};
    T.forEach(t => { names[t[0]] = t; });
    const add = (dt, label, keys) => { const dd = Math.round((dt - t0) / 864e5); if (dd < 0 || dd > days) return; const ks = keys.filter(k => names[k]); if (ks.length) out.push({ dt, dd, label, keys: ks }); };
    for (const y of [t0.getFullYear(), t0.getFullYear() + 1]) {
      Object.entries(FIXED).forEach(([md, keys]) => { const [mo, d] = md.split('-').map(Number); add(new Date(y, mo - 1, d), FLBL[md] || '', keys); });
      add(nthSunday(y, 5, 2), 'Anneler Günü', ['mil-ann-1', 'mil-ann-2', 'mil-ann-3']); add(nthSunday(y, 6, 3), 'Babalar Günü', ['mil-bab-1']);
      (REL[y] || []).forEach(([md, lbl, keys]) => { const [mo, d] = md.split('-').map(Number); add(new Date(y, mo - 1, d), lbl, keys); });
    }
    return out.sort((a, b) => a.dt - b.dt);
  }
  function upcomingHtml() {
    if (FILT.cat || FILT.q || FILT.fmt) return '';
    const up = upcoming(30); if (!up.length) return '';
    const byId = {}; KT.forEach(t => { byId[t.id] = t; });
    const rows = up.map(u => { const list = u.keys.map(k => byId[kid('tp:' + k)]).filter(Boolean); if (!list.length) return ''; const when = u.dd === 0 ? 'Bugün' : u.dd === 1 ? 'Yarın' : u.dd + ' gün sonra';
      return `<div class="tp-u"><div class="tp-ud"><b>${u.dt.getDate()}</b><span>${AYLAR[u.dt.getMonth()]}</span></div><div class="tp-ui"><strong>${esc(u.label)}</strong><em class="${u.dd <= 3 ? 'soon' : ''}">${when}</em><div class="tp-ul">${cards(list.slice(0, 4), 'tp-uk')}</div></div></div>`; }).filter(Boolean);
    if (!rows.length) return '';
    return `<div class="tp-up" aria-label="Yaklaşan önemli günler"><div class="tp-uh"><b>📅 Yaklaşan önemli günler</b><span>Önümüzdeki 30 gün · paylaşımınızı şimdiden hazırlayın</span></div><div class="tp-us">${rows.slice(0, 8).join('')}</div></div>`;
  }
  function cards(list, cls) {
    return list.map(t => `<button type="button" class="${cls}" data-kt="${t.id}" title="${esc(t.name)}"><span class="im" style="aspect-ratio:${Math.round(t.w)}/${Math.round(t.h)}">${t.thumb ? `<img src="${esc(t.thumb)}" alt="" loading="lazy" decoding="async">` : ''}</span><b>${esc(t.name)}</b><small>${esc(t.cat || 'Genel')}</small></button>`).join('');
  }
  function render() {
    const H = $id('home'), tpl = H && H.querySelector('#hTpl'); if (!tpl || !KT) return;
    let sec = $id('tpPro');
    if (!KT.length) { if (sec) sec.remove(); document.documentElement.classList.remove('tp-has'); return; }
    document.documentElement.classList.add('tp-has');
    if (!sec) { sec = document.createElement('section'); sec.id = 'tpPro'; tpl.parentNode.insertBefore(sec, tpl); }
    const cats = [...new Set(KT.map(t => t.cat || 'Genel'))], q = FILT.q.toLocaleLowerCase('tr-TR');
    const list = KT.filter(t => (!FILT.cat || (t.cat || 'Genel') === FILT.cat) && (!FILT.fmt || fmtOf(t) === FILT.fmt) && (!q || (t.name + ' ' + t.cat).toLocaleLowerCase('tr-TR').includes(q)));
    const fmts = [...new Set(KT.map(fmtOf))];
    sec.innerHTML = `<div class="tp-h"><div><h2>MAÜ Premium Şablonlar</h2><p>Kurum kimliğine uygun, özgün fotoğraflı ${KT.length} şablon · yapay zekâ fotoğrafları FLUX.2 ile üretildi</p></div><label class="tp-s"><input data-tq placeholder="Şablon ara…" value="${esc(FILT.q)}" aria-label="Premium şablonlarda ara"></label></div>
      ${upcomingHtml()}
      <div class="tp-c" role="group" aria-label="Kategoriler"><button type="button" data-tc="" class="${FILT.cat ? '' : 'on'}">Tümü <i>${KT.length}</i></button>${cats.map(c => `<button type="button" data-tc="${esc(c)}" class="${FILT.cat === c ? 'on' : ''}">${esc(c)} <i>${KT.filter(t => (t.cat || 'Genel') === c).length}</i></button>`).join('')}</div>
      <div class="tp-f">${['', ...fmts].map(f => `<button type="button" data-tf="${f}" class="${FILT.fmt === f ? 'on' : ''}">${FMTN[f] || f}</button>`).join('')}</div>
      <div class="tp-g">${cards(list, 'tp-k') || '<p class="tp-e">Bu filtreyle şablon yok.</p>'}</div>`;
    const qi = sec.querySelector('[data-tq]'); let tq; qi.oninput = () => { clearTimeout(tq); tq = setTimeout(() => { FILT.q = qi.value; const pos = qi.selectionStart; render(); const n = $id('tpPro').querySelector('[data-tq]'); n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) { } }, 200); };
    sec.onclick = e => { const a = e.target.closest('[data-tc]'), f = e.target.closest('[data-tf]'), k = e.target.closest('[data-kt]'); if (a) { FILT.cat = a.dataset.tc; render(); } else if (f) { FILT.fmt = f.dataset.tf; render(); } else if (k) { const t = KT.find(x => x.id === k.dataset.kt); if (t) preview(t); } };
  }
  function renderEditor() {
    const pane = $id('pane-templates'); if (!pane || !KT || !KT.length) return;
    let box = $id('tpProEd'); const anchor = pane.querySelector('#v3TplTools') ? pane.querySelector('#tplActions') : pane.firstElementChild;
    if (!box) { box = document.createElement('div'); box.id = 'tpProEd'; (anchor && anchor.nextSibling) ? pane.insertBefore(box, anchor.nextSibling) : pane.prepend(box); }
    const cats = [...new Set(KT.map(t => t.cat || 'Genel'))], cur = box.dataset.c || '';
    const list = KT.filter(t => !cur || (t.cat || 'Genel') === cur);
    box.innerHTML = `<div class="tp-eh"><b>MAÜ Premium</b><select data-ec aria-label="Premium kategori"><option value="">Tümü (${KT.length})</option>${cats.map(c => `<option ${c === cur ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></div><div class="tp-eg">${cards(list.slice(0, box.dataset.all ? 999 : 8), 'tp-ek')}</div>${list.length > 8 && !box.dataset.all ? `<button type="button" class="tp-more" data-ea>Tümünü gör (${list.length}) →</button>` : ''}`;
    box.querySelector('[data-ec]').onchange = e => { box.dataset.c = e.target.value; delete box.dataset.all; renderEditor(); };
    box.onclick = e => { const k = e.target.closest('[data-kt]'); if (e.target.closest('[data-ea]')) { box.dataset.all = '1'; renderEditor(); return; } if (k) { const t = KT.find(x => x.id === k.dataset.kt); if (t) openK(t); } };
  }
  /* yönetici: Kurum & Marka bölümüne "Premium şablonları yayınla" kartı */
  function adminCard() {
    const root = $id('mdAdm'); if (!root) return; const B = root.querySelector('[data-body]'); if (!B || B.querySelector('#tpAdm') || !B.querySelector('[data-kf]')) return;
    const c = document.createElement('div'); c.id = 'tpAdm'; c.className = 'mda-card';
    c.innerHTML = `<div class="mda-card-h"><b>MAÜ Premium şablonlar</b><span>${T.length} şablon · ${Object.keys(IMGS).length} özgün fotoğraf</span></div><p class="mda-mu">Şablon motoru, kurum paleti ve tipografi kurallarıyla tasarımları kurar; eksik fotoğrafları FLUX.2 [dev] ile üretip ortak stok görsellere kaydeder (fotoğraf başına ~150–225 Neuron, bir kez), ardından hepsini kurumsal şablon olarak yayınlar. Tekrar çalıştırmak mevcutları günceller.</p><div class="mpl-row"><button type="button" class="mda-btn" data-tp>Premium şablonları yayınla / güncelle</button><label class="xp-ck"><input type="checkbox" data-tpn> Fotoğraf üretme (yer tutucu kullan)</label></div><pre class="tp-log" data-tl hidden></pre>`;
    B.appendChild(c);
    c.querySelector('[data-tp]').onclick = async () => {
      const lg = c.querySelector('[data-tl]'), bt = c.querySelector('[data-tp]'); lg.hidden = false; lg.textContent = ''; bt.disabled = true;
      const log = m => { lg.textContent += m + '\n'; lg.scrollTop = 1e9; };
      try { await publishAll({ log, noImages: c.querySelector('[data-tpn]').checked }); say('Premium şablonlar yayınlandı'); } catch (e) { log('Hata: ' + e.message); say(e.message); }
      bt.disabled = false;
    };
  }

  const css = document.createElement('style'); css.id = 'tpCss';
  css.textContent = `
#tpPro{margin:0 0 30px}#tpPro .tp-h{display:flex;align-items:flex-end;justify-content:space-between;gap:16px;margin-bottom:14px}
#tpPro h2{margin:0;font:800 26px/1.15 Inter,system-ui,sans-serif;letter-spacing:-.02em;color:#fafafa}#tpPro .tp-h p{margin:4px 0 0;font-size:12.5px;color:#a1a1aa}
#tpPro .tp-s input{height:38px;width:240px;padding:0 14px;border-radius:12px;border:1px solid #ffffff14;background:#ffffff0a;color:#fafafa;font:13px Inter,system-ui,sans-serif}#tpPro .tp-s input:focus{outline:0;border-color:#8f1860;box-shadow:0 0 0 3px #8f186040}
#tpPro .tp-c{display:inline-flex;flex-wrap:wrap;gap:4px;padding:6px;border:1px solid #ffffff10;border-radius:16px;background:#ffffff08;margin-bottom:10px}
#tpPro .tp-c button,#tpPro .tp-f button{height:32px;padding:0 12px;border-radius:11px;border:1px solid transparent;background:transparent;color:#d4d4d8;font:500 12.5px Inter,system-ui,sans-serif;cursor:pointer}
#tpPro .tp-c button i{font-style:normal;color:#71717a;margin-left:3px}#tpPro .tp-c button.on{background:#ffffff12;border-color:#ffffff24;color:#fff}
#tpPro .tp-f{display:flex;gap:6px;margin-bottom:14px}#tpPro .tp-f button{height:28px;border-color:#ffffff14;font-size:12px}#tpPro .tp-f button.on{background:#8f1860;border-color:#8f1860;color:#fff}
#tpPro .tp-g{columns:5 210px;column-gap:14px}
.tp-k,.tp-ek{display:block;width:100%;break-inside:avoid;margin:0 0 14px;padding:0;border:1px solid #ffffff10;border-radius:14px;background:#18181b;overflow:hidden;cursor:pointer;text-align:left;color:inherit;font:inherit;transition:border-color .15s,transform .15s}
.tp-k:hover,.tp-ek:hover{border-color:#ffffff30;transform:translateY(-2px)}
.tp-k .im,.tp-ek .im{display:block;width:100%;background:#27272a center/cover no-repeat}.tp-k .im img,.tp-ek .im img,.tp-uk .im img{display:block;width:100%;height:100%;object-fit:cover;object-position:center top}.tp-k .im,.tp-ek .im,.tp-uk .im{overflow:hidden}
.tp-k b{display:block;padding:10px 12px 0;font:600 13px/1.3 Inter,system-ui,sans-serif;color:#fafafa}.tp-k small{display:block;padding:2px 12px 11px;font-size:11.5px;color:#a1a1aa}
.tp-e{color:#a1a1aa;font-size:13px}
html.tp-has #home #hKt{display:none!important}
.tp-pv{position:fixed;inset:0;z-index:9500;display:grid;place-items:center;background:#000b;backdrop-filter:blur(4px)}
.tp-pc{position:relative;display:grid;grid-template-columns:minmax(0,1.25fr) minmax(260px,1fr);gap:22px;width:min(980px,calc(100vw - 32px));max-height:calc(100vh - 40px);padding:22px;border-radius:18px;background:#121214;border:1px solid #27272a;color:#fafafa;font:14px Inter,system-ui,sans-serif;overflow:auto}
.tp-pi{display:grid;place-items:center;background:#0a0a0b;border-radius:12px;padding:14px;min-height:320px;position:relative}.tp-pi img{max-width:100%;max-height:calc(100vh - 120px);border-radius:8px;box-shadow:0 18px 40px #0008}
.tp-pi.ld::after{content:"";position:absolute;width:30px;height:30px;border-radius:50%;border:3px solid #3f3f46;border-top-color:#8f1860;animation:mplspin .8s linear infinite}
.tp-pr small{color:#a1a1aa;font-size:12px}.tp-pr h3{margin:6px 0 16px;font:800 22px/1.2 Inter,system-ui,sans-serif;letter-spacing:-.01em}
.tp-pl{margin:0 0 8px;font-size:12px;color:#a1a1aa;text-transform:uppercase;letter-spacing:.08em}.tp-pp{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.tp-pp button{display:flex;align-items:center;gap:8px;padding:8px;border-radius:10px;border:1px solid #27272a;background:transparent;color:inherit;font:inherit;font-size:12.5px;cursor:pointer}.tp-pp button.on{border-color:#8f1860;background:#8f186020}.tp-pp i{width:22px;height:22px;border-radius:50%;flex:none}
.tp-ph{font-size:11.5px;color:#71717a;margin:8px 0 0}.tp-use{width:100%;height:46px;margin-top:20px;border:0;border-radius:12px;background:#8f1860;color:#fff;font:700 14.5px Inter,system-ui,sans-serif;cursor:pointer}.tp-use:hover{background:#a8236f}
.tp-x{position:absolute;right:12px;top:12px;width:32px;height:32px;border-radius:9px;border:1px solid #3f3f46;background:#18181b;color:#fafafa;cursor:pointer;z-index:1}
@media (max-width:760px){.tp-pc{grid-template-columns:1fr}.tp-pi{min-height:0}}
#tpProEd{margin:0 0 14px;padding:10px;border:1px solid #27272a;border-radius:12px;background:#0c0c0f}
#tpProEd .tp-eh{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px}#tpProEd .tp-eh b{font-size:12.5px;color:#fafafa}#tpProEd select{max-width:150px;font-size:11.5px;background:#18181b;color:#fafafa;border:1px solid #3f3f46;border-radius:8px;padding:3px 6px}
#tpProEd .tp-eg{columns:2;column-gap:8px}.tp-ek{margin-bottom:8px;border-radius:10px}.tp-ek b,.tp-ek small{display:none}
#tpProEd .tp-more{width:100%;height:30px;border:1px solid #27272a;border-radius:9px;background:transparent;color:#d4d4d8;font-size:12px;cursor:pointer}
.tp-log{max-height:180px;overflow:auto;background:#0a0a0b;border:1px solid #27272a;border-radius:10px;padding:10px;font:11.5px/1.5 ui-monospace,monospace;color:#a1a1aa;white-space:pre-wrap}
.tp-up{margin:0 0 18px;padding:14px;border:1px solid #27272a;border-radius:16px;background:linear-gradient(135deg,#8f18601f,transparent 60%)}
.tp-uh{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;margin-bottom:10px}.tp-uh b{font-size:14.5px}.tp-uh span{font-size:12px;color:#a1a1aa}
.tp-us{display:flex;gap:12px;overflow-x:auto;padding-bottom:6px;scroll-snap-type:x proximity}
.tp-u{display:flex;gap:10px;flex:none;scroll-snap-align:start;background:#18181b;border:1px solid #27272a;border-radius:14px;padding:10px;max-width:520px}
.tp-ud{display:flex;flex-direction:column;align-items:center;justify-content:center;width:54px;flex:none;border-radius:10px;background:#8f1860;color:#fff}.tp-ud b{font:700 24px/1 Oswald,Inter,sans-serif}.tp-ud span{font-size:10.5px;font-weight:700;text-transform:uppercase;letter-spacing:.06em}
.tp-ui{display:flex;flex-direction:column;gap:4px;min-width:0}.tp-ui strong{font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.tp-ui em{font-style:normal;font-size:11.5px;color:#a1a1aa}.tp-ui em.soon{color:#f0abcb;font-weight:700}
.tp-ul{display:flex;gap:6px;margin-top:2px}.tp-uk{display:block;border:0;padding:0;background:none;cursor:pointer;width:78px;text-align:left;color:inherit}.tp-uk .im{display:block;width:78px;max-height:110px;border-radius:8px;background-size:cover;background-position:center top;background-color:#0a0a0b}
.tp-uk b,.tp-uk small{display:none}.tp-uk:hover .im,.tp-uk:focus-visible .im{outline:2px solid #8f1860;outline-offset:1px}
html:not(.dark) .tp-up{border-color:#e4e4e7}html:not(.dark) .tp-u{background:#fff;border-color:#e4e4e7}html:not(.dark) .tp-ui em{color:#71717a}
html:not(.dark) #tpPro h2{color:#18181b}html:not(.dark) .tp-k{background:#fff;border-color:#e4e4e7}html:not(.dark) .tp-k b{color:#18181b}
@media (max-width:760px){#tpPro .tp-h{flex-direction:column;align-items:stretch}#tpPro .tp-s input{width:100%}#tpPro .tp-g{columns:2;column-gap:10px}}
`;
  document.head.appendChild(css);

  let last = 0;
  function loop() {
    try {
      const c = HM().CL; if (c && (c.uid || c.guest) && !document.hidden && Date.now() - last > (document.body.classList.contains('lite') ? 600000 : 120000)) { last = Date.now(); loadGallery(true); }
      if (KT) { if (!$id('tpPro') && document.body.classList.contains('home-open')) render(); if (!$id('tpProEd') && $id('pane-templates')) renderEditor(); }
      adminCard();
    } catch (e) { }
  }
  (function again() { setTimeout(() => { loop(); again(); }, document.hidden ? 2000 : document.body.classList.contains('lite') ? 2000 : 700); })();   // hafif modda ve sekme arka plandayken seyrek loop();
  window.madiTplPro = { upcoming, T, IMGS, F, P, L, Builder, buildAll, buildOne, publishAll, renderThumb, loadGallery, placeholder, kid, fontsReady, stockMap };
})();
