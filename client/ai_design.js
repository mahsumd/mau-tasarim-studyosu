/* ===================== MAU Tasarım Stüdyosu · Yapay Zekâ Tasarım Stüdyosu =====================
   Gerçek yapay zekâ akışı (Cloudflare Workers AI):
   1) Sanat yönetmeni (metin modeli) isteği okur, 4 farklı konsept seçer: yerleşim, palet, fotoğraf ve
      Türkçe metinleri (başlık, etiket, program maddeleri, rakamlar) kendisi yazar  → POST /api/ai/design
   2) Konseptler MAÜ Premium şablon motoruyla kurulur; fotoğraf gereken konseptlere kütüphaneden uygun
      fotoğraf konur, gerekirse FLUX.2 ile o tasarıma özel görsel üretilir      → POST /api/ai/image
   3) Görme modeli bitmiş her tasarımı görüp puanlar ve yorumlar                 → POST /api/ai/critique
   Yapay zekâ kapalıysa eski kural tabanlı asistan açılır.  Kapatmak için: localStorage.madiAiStudio = '0' */
(function () {
  'use strict';
  if (window.madiAiStudio) return;
  try { if (localStorage.getItem('madiAiStudio') === '0') return; } catch (e) { }
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const HM = () => window.__madiHome || {};
  const api = (m, u, b) => HM().api ? HM().api(m, u, b) : Promise.reject(new Error('Sunucuya bağlı değil'));
  const say = (m, ms) => { try { toast(m, ms); } catch (e) { console.log(m); } };
  const TP = () => window.madiTplPro;

  const FMTS = [['ig', 'Instagram gönderisi (4:5)'], ['kare', 'Kare gönderi (1:1)'], ['story', 'Hikâye (9:16)'], ['a4', 'Afiş (A4)'], ['sunum', 'Sunum kapağı (16:9)'], ['yt', 'YouTube küçük resmi'], ['banner', 'Web manşeti (3:1)'], ['belge', 'Sertifika (A4 yatay)'], ['kart', 'Yaka kartı']];
  const mapFmt = f => ({ logo: 'kare', post: 'ig', instagram: 'ig', hikaye: 'story', afis: 'a4', sertifika: 'belge', yaka: 'kart', manset: 'banner' })[f] || (FMTS.some(x => x[0] === f) ? f : 'ig');
  const ASP = { ig: '4:5', kare: '1:1', story: '9:16', a4: '3:4', sunum: '16:9', yt: '16:9', banner: '16:9', belge: '4:3', kart: '1:1' };
  const PHOTO_NEED = ['editorial', 'split', 'speaker', 'duotone', 'anma', 'arch', 'slideCover', 'thumb', 'banner', 'badge'];
  const PHOTO_OPT = ['elegant', 'quote', 'kandil', 'stat', 'checklist', 'minimal'];
  const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  const MAX_NEW = 3;   // bir turda en çok kaç özgün FLUX görseli üretilir (kota dostu)
  const PEOPLE = ['speaker', 'badge'];   // gerçek kişi yüzü asla üretilmez: yer tutucu siluet konur
  const AVATAR = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 600 600"><rect width="600" height="600" fill="#d4d4d8"/><circle cx="300" cy="235" r="110" fill="#a1a1aa"/><path d="M90,600 C100,440 190,375 300,375 C410,375 500,440 510,600 Z" fill="#a1a1aa"/><text x="300" y="540" font-family="Arial, sans-serif" font-size="34" font-weight="700" fill="#52525b" text-anchor="middle">FOTOĞRAF EKLEYİN</text></svg>');   // bir turda en çok kaç özgün FLUX görseli üretilir (kota dostu)

  let AIST = null; const aiOn = async () => { if (!AIST) { try { AIST = await api('GET', '/ai'); } catch (e) { AIST = { on: false }; } } return !!AIST.on; };

  /* kütüphane fotoğrafları: anahtar → kısa İngilizce tarif */
  const lib = () => Object.entries(TP().IMGS).map(([k, v]) => ({ k, d: String(v[0]).split(',')[0].slice(0, 80) }));
  const words = s => new Set(String(s || '').toLowerCase().split(/[^a-zçğıöşü0-9]+/).filter(w => w.length > 3));
  function nearestStock(text) { const w = words(text); let best = 'kampus', sc = -1; Object.entries(TP().IMGS).forEach(([k, v]) => { if (/^portre/.test(k)) return; const x = [...words(v[0])].filter(t => w.has(t)).length; if (x > sc) { sc = x; best = k; } }); return best; }

  /* konsepti şablon motorunun anlayacağı içeriğe çevirir; eksik alanlarda güvenli yerleşime geçer */
  function normalize(cn) {
    let lay = cn.layout; const c = { tag: cn.tag, title: cn.title, sub: cn.sub, date: cn.date, time: cn.time, place: cn.place, speaker: cn.speaker, role: cn.role, num: cn.num, unitw: cn.unitw, day: cn.day, month: cn.month, icon: cn.icon, big: cn.big, ts: cn.ts, tw: cn.tw };
    const it = cn.items || [];
    if (lay === 'calendar' && !c.day) { const mm = /(\d{1,2})\s+([A-Za-zÇĞİÖŞÜçğıöşü]+)/.exec(cn.date || ''); if (mm && MONTHS.some(x => x.toLowerCase() === mm[2].toLowerCase())) { c.day = mm[1]; c.month = mm[2]; } else lay = 'burst'; }
    if (lay === 'countdown' && !/^\d{1,3}$/.test(String(c.num || '').trim())) {   // kalan günü tarihten hesapla
      const mm = /(\d{1,2})\s+([A-Za-zÇĞİÖŞÜçğıöşü]+)(?:\s+(\d{4}))?/.exec(cn.date || ''), mi = mm ? MONTHS.findIndex(x => x.toLocaleLowerCase('tr-TR') === mm[2].toLocaleLowerCase('tr-TR')) : -1;
      if (mi >= 0) { const now = new Date(), t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()); let d = new Date(mm[3] ? +mm[3] : now.getFullYear(), mi, +mm[1]); if (!mm[3] && d < t0) d = new Date(now.getFullYear() + 1, mi, +mm[1]); const k = Math.round((d - t0) / 864e5); if (k > 0 && k < 1000) { c.num = String(k); c.unitw = 'GÜN'; } else c.num = ''; } else c.num = '';
      if (!c.num) lay = 'typo';
    }
    if ((lay === 'countdown' || lay === 'stat') && !c.num) lay = lay === 'stat' ? 'typo' : 'burst';
    if (lay === 'icon' && !c.icon) c.icon = 'sun';
    if (lay === 'info' || lay === 'checklist') { c.items = it.map(x => Array.isArray(x) ? x.filter(Boolean).join(' — ') : x).filter(Boolean).slice(0, lay === 'info' ? 4 : 5); if (!c.items.length) lay = 'announce'; }
    if (lay === 'agenda') { c.items = it.map(x => Array.isArray(x) ? [x[0] || '', x[1] || '', x[2] || ''] : ['', String(x), '']).filter(x => x[1]).slice(0, 7); if (!c.items.length) lay = 'announce'; }
    if (lay === 'stat') c.items = it.filter(x => Array.isArray(x) && x[0]).map(x => [x[0], x[1] || '']).slice(0, 3);
    if (lay === 'certificate') c.dlabel = '';
    if (lay === 'minimal' && !c.num) c.num = '';
    return { lay, c };
  }

  const btns = it => (PHOTO_NEED.concat(PHOTO_OPT).includes(it.lay) && !PEOPLE.includes(it.lay) ? `<button type="button" data-new="${it.i}">↻ Yeni özel fotoğraf</button>` : '') + `<button type="button" data-imp="${it.i}" hidden>✨ Önerilere göre iyileştir</button>`;
  /* ----- pencere ----- */
  let cur = null;
  async function open(text, fmtHint) {
    if (!TP()) return fallback(text, fmtHint);
    if (!(await aiOn())) return fallback(text, fmtHint);
    if (cur) cur.remove();
    const fmt0 = mapFmt(fmtHint);
    const m = document.createElement('div'); m.className = 'aid-ov'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); m.setAttribute('aria-label', 'Yapay Zekâ Tasarım Stüdyosu');
    m.innerHTML = `<div class="aid"><header><div><b>✨ Yapay Zekâ Tasarım Stüdyosu</b><span>Sanat yönetmeni yapay zekâ isteğinizi okur, 10 farklı konsept tasarlar; görme modeli tasarımları karşılaştırıp puanlar.</span></div><button type="button" data-x aria-label="Kapat">✕</button></header>
      <div class="aid-b"><form class="aid-f" onsubmit="return false">
        <label>Ne tasarlayalım?<textarea data-t rows="6" placeholder="Örn: 14 Mart'ta saat 14.00'te Kongre Merkezi'nde Prof. Dr. Ayşe Demir'in konuşmacı olduğu 'Yapay Zekâ ve Etik' konulu söyleşi için Instagram afişi"></textarea></label>
        <label>Biçim<select data-fm>${FMTS.map(([k, n]) => `<option value="${k}"${k === fmt0 ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
        <label>Konsept sayısı<select data-n><option value="4">4 konsept (hızlı)</option><option value="6">6 konsept</option><option value="10" selected>10 konsept</option></select></label>
        <label class="aid-ck"><input type="checkbox" data-nw checked> Gerekirse bu tasarıma özel fotoğraf üret (FLUX.2)</label>
        <label class="aid-ck"><input type="checkbox" data-cr checked> Tasarımları görme modeliyle puanla</label>
        <button type="button" class="aid-go" data-go>Tasarla</button>
        <p class="aid-q" data-q></p>
        <button type="button" class="aid-cl" data-classic>Kural tabanlı klasik asistanı aç</button>
      </form><section class="aid-r"><div class="aid-st" data-st>İsteğinizi yazıp “Tasarla”ya basın.</div><div class="aid-g" data-g></div></section></div></div>`;
    document.body.appendChild(m); cur = m;
    const $ = s => m.querySelector(s), close = () => { m.remove(); cur = null; document.removeEventListener('keydown', kd, true); };
    const kd = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } }; document.addEventListener('keydown', kd, true);
    $('[data-t]').value = String(text || '').trim();
    const quota = () => { if (!AIST) return; const u = AIST.used || {}; $('[data-q]').textContent = AIST.admin ? `Bugün: metin ${u.text || 0} · görsel ${u.image || 0} (yönetici: sınırsız)` : `Bugün kalan: metin ${Math.max(0, AIST.textDay - (u.text || 0))}/${AIST.textDay} · görsel ${Math.max(0, AIST.imageDay - (u.image || 0))}/${AIST.imageDay}`; };
    quota();
    let run = 0, items = [];
    m.addEventListener('mousedown', e => { if (e.target === m) close(); });
    m.addEventListener('click', async e => {
      if (e.target.closest('[data-x]')) return close();
      if (e.target.closest('[data-classic]')) { const t = $('[data-t]').value, f = $('[data-fm]').value; close(); return fallback(t, f); }
      if (e.target.closest('[data-go]')) return go();
      const op = e.target.closest('[data-op]'), nw = e.target.closest('[data-new]');
      if (nw) { const it = items[+nw.dataset.new]; if (it) { nw.disabled = true; nw.textContent = 'Fotoğraf üretiliyor…'; try { await newPhoto(it); await draw(it); } catch (er) { say(er.message, 5000); } nw.disabled = false; nw.textContent = '↻ Yeni özel fotoğraf'; refreshQuota(); } return; }
      const imp = e.target.closest('[data-imp]');
      if (imp) { const it = items[+imp.dataset.imp]; if (it) { imp.disabled = true; imp.textContent = 'Sanat yönetmeni iyileştiriyor…'; try { await improve(it); } catch (er) { say(er.message, 5000); } imp.disabled = false; imp.textContent = '✨ Önerilere göre iyileştir'; refreshQuota(); } return; }
      if (op) { const it = items[+op.dataset.op]; if (it && it.d) { close(); openInEditor(it); } }
    });
    const refreshQuota = async () => { try { AIST = await api('GET', '/ai'); quota(); } catch (e) { } };
    async function go() {
      const t = $('[data-t]').value.trim(); if (t.length < 6) { say('Ne tasarlamak istediğinizi biraz daha ayrıntılı yazın'); $('[data-t]').focus(); return; }
      const fmt = $('[data-fm]').value, my = ++run, g = $('[data-g]'), st = $('[data-st]'); $('[data-go]').disabled = true;
      g.innerHTML = ''; g.className = 'aid-g f-' + fmt; st.innerHTML = '<i class="aid-sp"></i> Sanat yönetmeni isteğinizi okuyor ve konseptleri tasarlıyor…';
      const N = +$('[data-n]').value || 10, ph = lib(); let r;
      try {
        if (N > 5) {   // iki paralel tur: fotoğraf ağırlıklı + tipografik/grafik → konseptler birbirini tekrarlamaz
          const h = Math.ceil(N / 2), rs = await Promise.allSettled([api('POST', '/ai/design', { text: t, fmt, n: h, photos: ph, group: 'foto' }), api('POST', '/ai/design', { text: t, fmt, n: N - h, photos: ph, group: 'grafik' })]);
          const ok = rs.filter(x => x.status === 'fulfilled').map(x => x.value); if (!ok.length) throw rs[0].reason;
          const a = ok[0].concepts, b2 = ok[1] ? ok[1].concepts : []; r = { concepts: [] }; for (let i = 0; i < Math.max(a.length, b2.length); i++) { if (a[i]) r.concepts.push(a[i]); if (b2[i]) r.concepts.push(b2[i]); }
        } else r = await api('POST', '/ai/design', { text: t, fmt, n: N, photos: ph });
      }
      catch (er) { st.innerHTML = '⚠️ ' + esc(er.message) + ' <button type="button" class="aid-lnk" data-classic>Klasik asistanla dene</button>'; $('[data-go]').disabled = false; return; }
      if (my !== run) return;
      await TP().fontsReady(); let stock = {}; try { stock = await TP().stockMap(); } catch (e) { }
      items = r.concepts.map((cn, i) => ({ i, cn, fmt, ...normalize(cn), src: null, stock, brief: t }));
      g.innerHTML = items.map(it => `<article class="aid-c" data-i="${it.i}"><button type="button" class="aid-pv" data-op="${it.i}" aria-label="${esc(it.cn.name || it.cn.title)} tasarımını editörde aç"><span class="aid-ph"><i class="aid-sp"></i></span></button>
        <div class="aid-m"><b>${esc(it.cn.name || 'Konsept ' + (it.i + 1))}</b><em data-sc></em></div><p class="aid-w">${esc(it.cn.why || '')}</p><p class="aid-cr" data-cr></p>
        <div class="aid-a"><button type="button" class="p" data-op="${it.i}">Editörde aç</button>${btns(it)}</div></article>`).join('');
      st.innerHTML = '<i class="aid-sp"></i> Konseptler kuruluyor…';
      // fotoğrafları çöz: kütüphane → anında; "new:" → en çok MAX_NEW tanesi FLUX.2 ile
      let nNew = 0; const wantNew = $('[data-nw]').checked;
      items.forEach(it => { const ph = it.cn.photo || ''; const need = PHOTO_NEED.includes(it.lay), opt = PHOTO_OPT.includes(it.lay); if (!need && !(opt && ph)) return; it.usesPhoto = true;
        if (/^stock:/.test(ph) && stock[ph.slice(6)]) it.src = stock[ph.slice(6)];
        else if (/^new:/.test(ph) && wantNew && nNew < MAX_NEW && !PEOPLE.includes(it.lay)) { it.newPrompt = ph.slice(4); nNew++; it.src = stock[nearestStock(ph + ' ' + it.cn.title)] || null; }
        else { const k = nearestStock(ph + ' ' + it.cn.title + ' ' + it.brief); it.src = stock[k] || null; }
        if (PEOPLE.includes(it.lay)) { it.src = AVATAR; it.newPrompt = null; } });
      for (const it of items) { if (my !== run) return; await draw(it); }
      st.innerHTML = nNew ? `<i class="aid-sp"></i> ${nNew} konsept için FLUX.2 ile özel fotoğraf üretiliyor…` : '';
      const jobs = [];
      items.filter(it => it.newPrompt).forEach(it => jobs.push(newPhoto(it, it.newPrompt).then(() => my === run && draw(it)).catch(er => { const c = card(it); if (c) c.querySelector('[data-cr]').textContent = 'Özel fotoğraf üretilemedi (' + er.message + '); kütüphane fotoğrafı kullanıldı.'; })));
      await Promise.all(jobs); if (my !== run) return;
      if ($('[data-cr]').checked) {
        st.innerHTML = `<i class="aid-sp"></i> Görme modeli ${items.length} tasarımı yan yana koyup karşılaştırıyor…`;
        try { await critiqueAll(items.filter(x => x.thumb)); } catch (er) { st.textContent = '⚠️ Puanlama yapılamadı: ' + er.message; }
        m.querySelectorAll('.aid-c.best').forEach(x => x.classList.remove('best')); const sc = items.filter(x => x.score != null); if (sc.length) { const best = sc.reduce((a, b) => (b.score > a.score ? b : a)); const c = card(best); c && c.classList.add('best'); }
      }
      st.innerHTML = `✔ ${items.length} konsept hazır. Beğendiğinizi editörde açın; tüm metin, renk ve fotoğraflar düzenlenebilir.`;
      $('[data-go]').disabled = false; $('[data-go]').textContent = 'Yeni konseptler'; refreshQuota();
    }
    const card = it => m.querySelector(`.aid-c[data-i="${it.i}"]`);
    async function newPhoto(it, prompt) {
      const pr = prompt || it.newPrompt || (it.cn.title + '. ' + (it.cn.sub || '') + '. ' + it.brief);
      const r = await api('POST', '/ai/image', { prompt: pr, aspect: it.lay === 'speaker' || it.lay === 'badge' ? '1:1' : ASP[it.fmt] || '4:5', smart: true, brand: false, style: 'foto', layout: PHOTO_NEED.includes(it.lay) && !['speaker', 'badge'].includes(it.lay) ? 'bg' : '' });
      it.src = r.src; it.usesPhoto = true; it.score = null;
    }
    async function draw(it) {
      const imgOf = () => it.src || TP().placeholder('kampus');
      const t = ['ai_' + it.i, it.cn.name || it.cn.title, 'sos', it.fmt, it.lay, it.cn.palette, it.usesPhoto ? 'x' : '', it.c];
      try { it.d = TP().buildOne(t, imgOf).d; it.d.title = (it.cn.title || 'Tasarım').slice(0, 60); }
      catch (er) { console.warn(er); const c = card(it); if (c) c.querySelector('.aid-ph').textContent = 'Bu konsept kurulamadı'; return; }
      it.thumb = await TP().renderThumb(it.d, 560);
      const c = card(it); if (!c) return; const pv = c.querySelector('.aid-pv'); pv.innerHTML = `<img src="${it.thumb}" alt="${esc(it.cn.title)} önizleme">`;
    }
    async function improve(it) {
      const prevScore = it.score, r = await api('POST', '/ai/design', { text: it.brief, fmt: it.fmt, photos: lib(), revise: { concept: it.cn, critique: it.critText || '' } });
      const cn = r.concepts[0]; if (!cn) throw new Error('İyileştirme alınamadı');
      const keepSrc = it.src; Object.assign(it, { cn, ...normalize(cn), score: null, prev: prevScore, v: (it.v || 1) + 1 });
      it.usesPhoto = PHOTO_NEED.includes(it.lay) || (PHOTO_OPT.includes(it.lay) && !!cn.photo);
      it.src = PEOPLE.includes(it.lay) ? AVATAR : (/^stock:/.test(cn.photo || '') && it.stock[cn.photo.slice(6)]) || (keepSrc !== AVATAR && keepSrc) || it.stock[nearestStock((cn.photo || '') + ' ' + cn.title)] || null;
      const c = card(it); c.querySelector('.aid-m b').textContent = (cn.name || 'Konsept') + ' · sürüm ' + it.v; c.querySelector('.aid-w').textContent = cn.why || ''; c.querySelector('[data-cr]').textContent = '';
      await draw(it); if ($('[data-cr]').checked) await critique(it);
    }
    /* numaralı pano: tüm tasarımlar tek görüntüde, görme modeli tek çağrıda karşılaştırır */
    async function board(list) {
      const ims = await Promise.all(list.map(it => new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = it.thumb; })));
      const land = ims[0] && ims[0].width > ims[0].height * 1.2, cols = list.length <= 4 ? list.length : land ? 3 : 5, cw = land ? 400 : 300, gap = 14;
      const chs = ims.map(im => im ? Math.round(cw * im.height / im.width) : cw), rh = Math.max(...chs), rows = Math.ceil(list.length / cols);
      const c = document.createElement('canvas'); c.width = cols * cw + (cols + 1) * gap; c.height = rows * rh + (rows + 1) * gap; const x = c.getContext('2d'); x.fillStyle = '#ffffff'; x.fillRect(0, 0, c.width, c.height);
      ims.forEach((im, i) => { const cx = gap + (i % cols) * (cw + gap), cy = gap + Math.floor(i / cols) * (rh + gap); if (im) x.drawImage(im, cx, cy, cw, chs[i]); x.fillStyle = '#111111'; x.beginPath(); x.arc(cx + 24, cy + 24, 19, 0, 7); x.fill(); x.fillStyle = '#ffffff'; x.font = 'bold 22px Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(i + 1), cx + 24, cy + 25); });
      return c.toDataURL('image/jpeg', 0.82);
    }
    async function critiqueAll(list) {
      list.forEach(it => { const c = card(it); if (c) c.querySelector('[data-sc]').innerHTML = '<i class="aid-sp s"></i>'; });
      const r = await api('POST', '/ai/critique-batch', { image: await board(list), n: list.length, purpose: list[0].brief.slice(0, 280) });
      r.list.forEach(x => { const it = list[x.no - 1]; if (!it) return; const c = card(it); it.score = x.puan; it.critText = [x.ozet, x.oneri].filter(Boolean).join(' | Öneri: ');
        c.querySelector('[data-sc]').textContent = x.puan; c.querySelector('[data-sc]').title = 'Görme modelinin karşılaştırmalı puanı (100 üzerinden)';
        c.querySelector('[data-cr]').innerHTML = esc(x.ozet) + (x.oneri ? `<span>Öneri: ${esc(x.oneri)}</span>` : ''); const ib = c.querySelector('[data-imp]'); if (ib) ib.hidden = !x.oneri; });
      list.forEach(it => { if (it.score == null) { const c = card(it); if (c) c.querySelector('[data-sc]').textContent = ''; } });
    }
    async function critique(it) {
      if (!it.thumb) return; const c = card(it); c.querySelector('[data-sc]').innerHTML = '<i class="aid-sp s"></i>';
      const texts = it.d.els.filter(e => e.type === 'text').map(e => e.text).join(' | ').slice(0, 1400);
      const r = await api('POST', '/ai/critique', { image: it.thumb, w: Math.round(it.d.cw), h: Math.round(it.d.ch), purpose: it.brief.slice(0, 150) + (PEOPLE.includes(it.lay) ? ' (konuşmacı fotoğrafı bilerek boş bırakılmış yer tutucudur; değerlendirme dışı tut)' : ''), texts });
      it.score = r.puan; it.critText = [r.ozet].concat((r.sorunlar || []).map(x => x.sorun + ' → ' + x.oneri)).join(' | '); c.querySelector('[data-sc]').textContent = (it.prev != null ? it.prev + ' → ' : '') + r.puan; c.querySelector('[data-sc]').title = 'Görme modelinin puanı (100 üzerinden)';
      const top = (r.sorunlar || [])[0]; c.querySelector('[data-cr]').innerHTML = esc(r.ozet || '') + (top ? `<span>Öneri: ${esc(top.oneri || top.sorun)}</span>` : ''); const ib = c.querySelector('[data-imp]'); if (ib) ib.hidden = !(r.sorunlar || []).length;
    }
    setTimeout(() => { const ta = $('[data-t]'); ta.focus(); if (ta.value.trim().length >= 6) go(); }, 30);
    return m;
  }
  function openInEditor(it) {
    const id = 'p_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    try { HM().openProject({ id, name: it.d.title, d: JSON.parse(JSON.stringify(it.d)) }); try { HM().hide && HM().hide(); } catch (e) { } say('Tasarım açıldı — tüm metinler, renkler ve fotoğraflar düzenlenebilir', 4000); }
    catch (er) { say('Tasarım açılamadı: ' + er.message, 5000); }
  }
  let ORIG = null;
  function fallback(text, fmt) { if (ORIG) return ORIG.call(window.madiAiDesign, text, fmt); say('Tasarım asistanı yüklenmedi'); }

  /* eski asistanın yerine geçer (eski hâli "klasik" olarak kalır) */
  function hook() {
    const A = window.madiAiDesign; if (!A || A.__studio) return !!A; A.__studio = 1;
    ORIG = A.open; A.open = function (text, fmt) { return open(text, fmt); }; A.classic = ORIG; return true;
  }
  if (!hook()) { let n = 0; const t = setInterval(() => { if (hook() || ++n > 100) clearInterval(t); }, 100); }

  const css = document.createElement('style'); css.id = 'madiAiStudioCss';
  css.textContent = `
.aid-ov{position:fixed;inset:0;z-index:9400;display:grid;place-items:center;background:#000b;backdrop-filter:blur(4px)}
.aid{width:min(1320px,calc(100vw - 24px));max-height:calc(100vh - 24px);display:flex;flex-direction:column;background:#111113;border:1px solid #27272a;border-radius:18px;color:#fafafa;font:14px Inter,system-ui,sans-serif;overflow:hidden}
.aid header{display:flex;justify-content:space-between;gap:16px;align-items:flex-start;padding:18px 20px;border-bottom:1px solid #27272a;background:radial-gradient(600px 120px at 0 0,#8f186033,transparent)}
.aid header b{display:block;font-size:17px;font-weight:800}.aid header span{display:block;color:#a1a1aa;font-size:12.5px;margin-top:3px}
.aid header [data-x]{width:34px;height:34px;border-radius:10px;border:1px solid #3f3f46;background:#18181b;color:#fafafa;cursor:pointer;flex:none}
.aid-b{display:grid;grid-template-columns:300px 1fr;min-height:0;flex:1}
.aid-f{padding:18px;border-right:1px solid #27272a;display:flex;flex-direction:column;gap:12px;overflow:auto}
.aid-f label{display:flex;flex-direction:column;gap:6px;font-size:12px;color:#a1a1aa;font-weight:600}
.aid-f textarea,.aid-f select{background:#18181b;border:1px solid #3f3f46;border-radius:10px;color:#fafafa;font:13.5px/1.45 Inter,system-ui,sans-serif;padding:10px;resize:vertical}
.aid-f textarea:focus,.aid-f select:focus{outline:2px solid #8f1860;outline-offset:1px}
.aid-f .aid-ck{flex-direction:row;align-items:center;gap:8px;font-weight:500;color:#d4d4d8}.aid-ck input{accent-color:#8f1860;width:16px;height:16px}
.aid-go{height:46px;border:0;border-radius:12px;background:#8f1860;color:#fff;font:700 14.5px Inter,system-ui,sans-serif;cursor:pointer}.aid-go:hover{background:#a8236f}.aid-go:disabled{opacity:.6;cursor:progress}
.aid-q{margin:0;font-size:11.5px;color:#71717a}.aid-cl,.aid-lnk{background:none;border:0;color:#a1a1aa;text-decoration:underline;cursor:pointer;font:inherit;font-size:12px;padding:0;text-align:left}
.aid-r{padding:18px;overflow:auto;min-height:420px}.aid-st{color:#d4d4d8;font-size:13px;margin-bottom:14px;display:flex;align-items:center;gap:8px;min-height:20px}
.aid-g{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:14px}.aid-g.f-sunum,.aid-g.f-yt,.aid-g.f-banner,.aid-g.f-belge{grid-template-columns:repeat(auto-fill,minmax(330px,1fr))}
.aid-c{background:#18181b;border:1px solid #27272a;border-radius:14px;padding:10px;display:flex;flex-direction:column;gap:6px}.aid-c.best{border-color:#8f1860;box-shadow:0 0 0 1px #8f1860}
.aid-c{position:relative}.aid-c.best::before{content:"★ En yüksek puan";position:absolute;z-index:1;top:18px;left:18px;font-size:11px;font-weight:700;color:#fff;background:#8f1860;border-radius:999px;padding:4px 10px;box-shadow:0 4px 12px #0006}
.aid-pv{display:block;border:0;padding:0;background:#0a0a0b;border-radius:10px;overflow:hidden;cursor:pointer;min-height:180px}.aid-pv img{display:block;width:100%;height:auto}
.aid-pv:focus-visible{outline:2px solid #8f1860;outline-offset:2px}.aid-ph{display:grid;place-items:center;min-height:240px;color:#71717a;font-size:12px}
.aid-m{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:4px}.aid-m b{font-size:13.5px}.aid-m em{font-style:normal;font-weight:800;font-size:13px;color:#fafafa;background:#27272a;border-radius:8px;padding:2px 8px;min-width:24px;text-align:center}
.aid-m em:empty{display:none}.aid-w{margin:0;font-size:12px;color:#a1a1aa;line-height:1.45}.aid-cr{margin:0;font-size:12px;color:#d4d4d8;line-height:1.45}.aid-cr:empty{display:none}.aid-cr span{display:block;color:#a1a1aa;margin-top:3px}
.aid-a{display:flex;gap:6px;flex-wrap:wrap;margin-top:auto;padding-top:4px}.aid-a button{height:32px;border-radius:9px;border:1px solid #3f3f46;background:#18181b;color:#fafafa;font:600 12px Inter,system-ui,sans-serif;padding:0 10px;cursor:pointer}.aid-a button.p{background:#8f1860;border-color:#8f1860}.aid-a button:disabled{opacity:.6}
.aid-sp{display:inline-block;width:16px;height:16px;border-radius:50%;border:2px solid #3f3f46;border-top-color:#d4d4d8;animation:aidspin .8s linear infinite;flex:none}.aid-sp.s{width:12px;height:12px}
@keyframes aidspin{to{transform:rotate(360deg)}}
@media (max-width:820px){.aid-b{grid-template-columns:1fr}.aid-f{border-right:0;border-bottom:1px solid #27272a}.aid-r{min-height:0}}
@media (prefers-reduced-motion:reduce){.aid-sp{animation:none}}`;
  document.head.appendChild(css);
  window.madiAiStudio = { open, normalize, classic: (t, f) => fallback(t, f) };
})();
