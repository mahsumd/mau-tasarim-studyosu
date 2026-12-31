/* ===================== 15) MAU Tasarım Stüdyosu · Canva+ katmanı =====================
   Hiçbir mevcut özellik silinmez; yeni özellikler mevcut işlevlerin (state, renderPoster, makePDFMulti, makeZip, addPage,
   madiAiDesign, madiKurum) üstüne eklenir.
   1) Yapay zekâ (Cloudflare Workers AI): Hızlı Başlat isteğini okur, metin geliştirir, görsel üretir; yönetici ayar kartı.
   2) Haber metninden afiş: haberi yapıştırın, yapay zekâ alanları çıkarır, tasarım asistanı 6 öneri üretir.
   3) Toplu üretim: {{ALAN}} yer tutuculu tasarım + Excel/CSV → tek PDF, ZIP (PNG/PDF) ya da yeni sayfalar.
   4) Özel günler takvimi: resmî günler + Diyanet 2027 dinî günler; tek tıkla tebrik/anma afişi.
   5) Akıllı arka plan kaldırma: tarayıcıda çalışan açık kaynak model (MODNet, Apache-2.0); olmazsa renk tabanlı yöntem.
   6) Yayın öncesi kurumsal denetim: tarih–gün uyumu, unvan ve kurum adı yazımı, unutulan örnek metin/yer tutucu, logo, çözünürlük.
   7) Komut paleti (Ctrl+K): tüm araçları adıyla arayıp çalıştırma. */
(function () {
  'use strict';
  if (window.madiPlus) return;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const HM = () => window.__madiHome || {};
  const CL = () => HM().CL || {};
  const api = (m, u, b) => HM().api ? HM().api(m, u, b) : Promise.reject(new Error('Sunucuya bağlı değil'));
  const say = (m, ms) => { try { toast(m, ms); } catch (e) { console.log(m); } };
  const S = () => (typeof state !== 'undefined' ? state : null);
  const inEditor = () => !document.body.classList.contains('home-open');
  const low = s => String(s || '').toLocaleLowerCase('tr-TR');
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const sel = () => { const st = S(); return st && st.selectedId ? (st.elements || []).find(e => e.id === st.selectedId) : null; };
  const commit = msg => { try { renderAllElements(); renderLayersList(); updateContextToolbar(); } catch (e) { } try { recordState(); } catch (e) { } if (msg) say(msg); };

  /* ---------- ortak pencere ---------- */
  function modal(html, cls) {
    const m = document.createElement('div'); m.className = 'mpl-md'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true');
    m.innerHTML = `<div class="mpl-mc ${cls || ''}">${html}</div>`; document.body.appendChild(m);
    const close = () => { m.remove(); document.removeEventListener('keydown', k, true); };
    const k = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    document.addEventListener('keydown', k, true);
    m.addEventListener('mousedown', e => { if (e.target === m) close(); });
    m.addEventListener('click', e => { if (e.target.closest('[data-x]')) close(); });
    try { if (window.lucide) lucide.createIcons(); } catch (e) { }
    return { m, card: m.firstElementChild, close, $: s => m.querySelector(s), $$: s => [...m.querySelectorAll(s)] };
  }
  const head = (t, sub) => `<div class="mpl-h"><div><b>${t}</b>${sub ? `<small>${sub}</small>` : ''}</div><button type="button" data-x aria-label="Kapat">✕</button></div>`;

  /* =========================================================================================
     1) YAPAY ZEKÂ
     ========================================================================================= */
  const AI = { on: false, connected: false, image: false, translate: false, loaded: false };
  async function aiLoad() {
    try { Object.assign(AI, await api('GET', '/ai'), { loaded: true }); } catch (e) { AI.on = false; AI.loaded = true; }
    document.documentElement.classList.toggle('mpl-ai-on', !!AI.on);
    return AI;
  }
  const needAi = () => { if (AI.on) return true; say(AI.connected ? 'Yapay zekâ yönetici tarafından kapatılmış' : 'Yapay zekâ bu sunucuda etkin değil'); return false; };

  /* Akademik unvan sıralaması (protokol) */
  const RANK = [[/^prof\.?\s*dr/i, 1], [/^doç\.?\s*dr/i, 2], [/^dr\.?\s*öğr\.?\s*üyesi/i, 3], [/^öğr\.?\s*gör\.?\s*dr/i, 4], [/^dr\b/i, 5], [/^öğr\.?\s*gör/i, 6], [/^arş\.?\s*gör\.?\s*dr/i, 7], [/^arş\.?\s*gör/i, 8], [/^uzm/i, 9]];
  const rankOf = n => { const t = String(n).trim(); for (const [re, r] of RANK) if (re.test(t)) return r; return 20; };
  const sortSpeakers = list => list.map((n, i) => ({ n, i, r: rankOf(n) })).sort((a, b) => a.r - b.r || a.i - b.i).map(x => x.n);

  /* Hızlı Başlat: kural tabanlı asistan açılır; yapay zekâ isteği okuyup alanları doldurur ve yeniden tasarlatır */
  function hookAssistant() {
    const A = window.madiAiDesign; if (!A || A.__plus) return; A.__plus = 1;
    const orig = A.open;
    A.open = function (text, fmt) {
      const r = orig.apply(this, arguments);
      if (AI.on && String(text || '').trim().length > 6) enhance(String(text)).catch(e => console.warn(e));
      return r;
    };
  }
  async function enhance(text) {
    let card = null; for (let i = 0; i < 40 && !(card = document.querySelector('.mdt-ai')); i++) await sleep(50);
    if (!card) return;
    const $f = k => card.querySelector(`[data-f="${k}"]`), sum = card.querySelector('[data-ai="sum"]'), note = card.querySelector('.mdt-ai-x span');
    const before = {}; ['title', 'tag', 'date', 'time', 'place', 'speakers', 'org'].forEach(k => { before[k] = $f(k) ? $f(k).value : ''; });
    const badge = document.createElement('div'); badge.className = 'mpl-aib'; badge.textContent = '✨ Yapay zekâ isteğinizi okuyor…'; card.querySelector('.mdt-ai-f') && card.querySelector('.mdt-ai-f').prepend(badge);
    let j; try { j = await api('POST', '/ai/brief', { text }); } catch (e) { badge.textContent = 'Yapay zekâ kullanılamadı: ' + e.message + ' — kural tabanlı sonuçlar gösteriliyor.'; badge.classList.add('w'); return; }
    if (!document.body.contains(card) || $f('raw').value.trim() !== text.trim()) { badge.remove(); return; }
    const set = (k, v) => { const el = $f(k); if (!el || !v) return 0; if (el.value !== before[k]) return 0; if (el.value.trim() === String(v).trim()) return 0; el.value = v; el.classList.add('mpl-filled'); return 1; };
    let n = 0;
    n += set('title', j.title); n += set('tag', j.sub); n += set('date', j.date); n += set('time', j.time); n += set('place', j.place); n += set('org', j.org);
    const sp = sortSpeakers((j.speakers && j.speakers.length ? j.speakers : String(before.speakers || '').split(',').map(x => x.trim()).filter(Boolean)));
    n += set('speakers', sp.join(', '));
    if (note) note.textContent = 'Alanları Cloudflare Workers AI okudu; tasarımlar cihazınızda kural tabanlı tasarım motoruyla üretilir. Yanlış alanı düzeltip “Yeniden tasarla”ya basın.';
    if (n) { badge.textContent = '✨ Yapay zekâ ' + n + ' alanı doldurdu (yeşil). Kontrol edip düzeltebilirsiniz.'; const g = card.querySelector('[data-ai="regen"]'); if (g) g.click(); }
    else badge.textContent = '✨ Yapay zekâ ile kontrol edildi — alanlar zaten doğru görünüyor.';
  }

  /* Haber metninden afiş */
  function newsDialog() {
    const M = modal(head('📰 Haber metninden afiş', 'Haberi ya da duyuru metnini yapıştırın; başlık, tarih, yer ve konuşmacılar çıkarılır, 6 tasarım önerilir.') + `
      <div class="mpl-b"><textarea data-n rows="10" placeholder="Örn: Üniversitemiz Edebiyat Fakültesi tarafından 14 Mart 2027 Pazar günü saat 10.00'da Kongre Merkezi'nde 'Mezopotamya'da Diller' konulu panel düzenlenecek. Panele Prof. Dr. …"></textarea>
      <div class="mpl-row"><label>Biçim<select data-fm><option value="ig">Instagram gönderi (4:5)</option><option value="story">Hikâye (9:16)</option><option value="kare">Kare (1:1)</option><option value="a4">Afiş (A4)</option><option value="banner">Web manşet (16:9)</option></select></label></div>
      ${AI.on ? '' : '<p class="mpl-hint">Yapay zekâ kapalı: metin kural tabanlı asistanla okunur.</p>'}</div>
      <div class="mpl-f"><button type="button" data-x>Vazgeç</button><button type="button" class="p" data-go>Tasarımları üret</button></div>`);
    M.$('[data-n]').focus();
    M.$('[data-go]').onclick = () => {
      const t = M.$('[data-n]').value.trim(); if (t.length < 15) { say('Biraz daha uzun bir metin yapıştırın'); return; }
      const fm = M.$('[data-fm]').value; M.close();
      const words = { ig: 'instagram gönderisi', story: 'hikâye', kare: 'kare gönderi', a4: 'afiş', banner: 'banner' };
      if (window.madiAiDesign) window.madiAiDesign.open(t.slice(0, 1400) + ' — ' + words[fm], fm); else say('Tasarım asistanı yüklenmedi');
    };
  }

  /* Metni yapay zekâyla geliştir */
  const OPS = [['duzelt', 'Yazımı düzelt'], ['kisalt', 'Kısalt'], ['resmi', 'Resmî dile çevir'], ['carpici', 'Daha çarpıcı'], ['baslik', '3 başlık öner'], ['slogan', '3 slogan öner'], ['ingilizce', 'İngilizceye çevir'], ['aciklama', 'Paylaşım metni + etiket'], ['davet', 'Davetiye metni'], ['basin', 'Basın bülteni'], ['tebrik', 'Tebrik / anma mesajı'], ['altmetin', 'Erişilebilir alt metin'], ['hashtag', 'Hashtag öner']];
  const TONE = [['', 'Üslup: otomatik'], ['resmi', 'Resmî'], ['samimi', 'Samimi'], ['enerjik', 'Enerjik'], ['akademik', 'Akademik'], ['kisa', 'Çok kısa']];
  function textDialog() {
    if (!needAi()) return;
    const e = sel(), isT = e && e.type === 'text';
    const src = isT ? String(e.text || '').trim() : '';
    const M = modal(head('✨ Metni yapay zekâyla geliştir', isT ? 'Seçili metin üzerinde çalışılır; sonucu “Uygula” ile tuvale yazarsınız.' : 'Tuvalde bir metin seçerseniz sonucu doğrudan uygulayabilirsiniz.') + `
      <div class="mpl-b"><textarea data-t rows="4">${esc(src)}</textarea><div class="mpl-row"><select data-tone aria-label="Üslup">${TONE.map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select></div><div class="mpl-ops">${OPS.map(([k, n]) => `<button type="button" data-op="${k}">${n}</button>`).join('')}</div><div class="mpl-res" data-r></div>
      <p class="mpl-hint" data-q></p></div>`, 'w');
    const q = M.$('[data-q]'); const showQ = () => { q.textContent = AI.admin ? 'Yöneticilere günlük sınır uygulanmaz.' : `Bugünkü hakkınız: ${Math.max(0, AI.textDay - (AI.used ? AI.used.text : 0))} / ${AI.textDay}`; }; showQ();
    M.card.addEventListener('click', async ev => {
      const b = ev.target.closest('[data-op]'), ap = ev.target.closest('[data-ap]'), cp = ev.target.closest('[data-cp]');
      if (ap) {
        const v = ap.closest('.mpl-it').querySelector('p').textContent, t = sel();
        if (!t || t.type !== 'text') { say('Önce tuvalde bir metin seçin'); return; }
        if (t.locked) { say('Katman kilitli 🔒'); return; }
        setText(t, v); commit('Metin güncellendi'); M.close(); return;
      }
      if (cp) { const v = cp.closest('.mpl-it').querySelector('p').textContent; try { await navigator.clipboard.writeText(v); say('Kopyalandı'); } catch (x) { say('Kopyalanamadı'); } return; }
      if (!b) return;
      const text = M.$('[data-t]').value.trim(); if (!text) { say('Metin boş'); return; }
      M.$$('[data-op]').forEach(x => x.disabled = true); M.$('[data-r]').innerHTML = '<p class="mpl-wait">Yapay zekâ yazıyor…</p>';
      try {
        const r = await api('POST', '/ai/text', { op: b.dataset.op, text, tone: M.$('[data-tone]') ? M.$('[data-tone]').value : '' });
        if (AI.used) AI.used.text++; showQ();
        M.$('[data-r]').innerHTML = r.list.map(v => `<div class="mpl-it"><p>${esc(v)}</p><div><button type="button" data-ap ${isT ? '' : 'disabled'}>Uygula</button><button type="button" data-cp>Kopyala</button></div></div>`).join('') || '<p class="mpl-wait">Sonuç boş döndü.</p>';
      } catch (x) { M.$('[data-r]').innerHTML = `<p class="mpl-err">${esc(x.message)}</p>`; }
      M.$$('[data-op]').forEach(x => x.disabled = false);
    });
  }

  /* Yapay zekâ görsel stüdyosu: model, en/boy oranı, 12 profesyonel stil, akıllı istem, kurum renkleri,
     referans görsel (FLUX.2 ile seçili görseli düzenleme/stil aktarma), yazılı tasarım (tipografi modeli) */
  const ASP = [['1:1', 'Kare'], ['4:5', 'Instagram'], ['9:16', 'Hikâye'], ['16:9', 'Manşet'], ['3:4', 'Afiş'], ['4:3', 'Yatay']];
  const STY_IC = { foto: '📷', kurumsal: '🏛️', minimal: '🌫️', ilustrasyon: '🖍️', izometrik: '🧊', uc_boyut: '💎', suluboya: '🎨', geleneksel: '🕌', desen: '✴️', neon: '⚡', kagit: '✂️', retro: '📰' };
  const fitAspect = () => { const st = S(); if (!st || !st.canvas) return '4:5'; const r = st.canvas.width / st.canvas.height; let best = '1:1', d = 9; ASP.forEach(([k]) => { const [a, b] = k.split(':').map(Number), x = Math.abs(a / b - r); if (x < d) { d = x; best = k; } }); return best; };
  const shrink = (src, max) => new Promise((res, rej) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => { const k = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(im.width * k)); c.height = Math.max(1, Math.round(im.height * k)); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height); try { res(c.toDataURL('image/jpeg', 0.88)); } catch (e) { rej(e); } }; im.onerror = () => rej(new Error('Görsel okunamadı')); im.src = src; });
  function imageDialog(opts) {
    if (!needAi()) return; if (!AI.image) { say('Görsel üretimi yönetici tarafından kapatılmış'); return; }
    opts = opts || {};
    const models = AI.models && AI.models.length ? AI.models : [{ k: 'pro', label: 'FLUX.2 [dev] — profesyonel kalite', refs: 4 }];
    const styles = AI.styles && AI.styles.length ? AI.styles : [{ k: 'foto', label: 'Fotoğraf' }];
    const cur = sel(), refOk = !!(cur && (cur.type === 'photo' || cur.type === 'image') && cur.src);
    const M = modal(head('🖼️ Yapay zekâ görsel stüdyosu', 'Türkçe anlatın; sanat yönetmeni gibi profesyonel bir isteme dönüştürülür. Cloudflare Workers AI · FLUX.2') + `
      <div class="mpl-b mpl-gs"><textarea data-p rows="3" placeholder="Örn: Gün batımında Mardin taş evleri ve Mezopotamya ovası, afişin üst kısmında başlık için sade gökyüzü">${esc(opts.prompt || '')}</textarea>
      <div class="mpl-gs-r"><span>Model</span><select data-m aria-label="Model">${models.map(m => `<option value="${m.k}" ${m.k === AI.imageModel ? 'selected' : ''} data-refs="${m.refs || 0}" data-text="${m.text ? 1 : ''}">${esc(m.label)}</option>`).join('')}</select></div>
      <div class="mpl-gs-r"><span>Oran</span><div class="mpl-chips" data-a>${ASP.map(([k, n]) => `<button type="button" data-ak="${k}" class="${k === (opts.aspect || fitAspect()) ? 'on' : ''}">${n}<small>${k}</small></button>`).join('')}</div></div>
      <div class="mpl-gs-r top"><span>Stil</span><div class="mpl-sty" data-sg>${styles.map((x, i) => `<button type="button" data-sk="${x.k}" class="${(opts.style ? x.k === opts.style : i === 0) ? 'on' : ''}"><i aria-hidden="true">${STY_IC[x.k] || '✦'}</i>${esc(x.label)}</button>`).join('')}</div></div>
      <select data-s hidden>${styles.map(x => `<option value="${x.k}">${esc(x.label)}</option>`).join('')}</select>
      <div class="mpl-gs-t" data-tx hidden><label>Görselde yazacak metin (tipografi modeli)<input data-txt maxlength="60" placeholder="Örn: BAHAR ŞENLİĞİ 2027"></label></div>
      <div class="mpl-gs-o"><label><input type="checkbox" data-sm ${AI.smart === false ? '' : 'checked'}> Akıllı istem <small>tarifinizi profesyonel isteme çevirir</small></label>
        <label><input type="checkbox" data-br ${AI.brand === false ? '' : 'checked'}> Kurum renkleri <small>MAÜ paletini kullanır</small></label>
        <label><input type="checkbox" data-ly ${opts.layout === 'bg' ? 'checked' : ''}> Afiş zemini <small>başlık için boş alan bırakır</small></label>
        <label data-rf ${refOk ? '' : 'hidden'}><input type="checkbox" data-ref ${opts.ref ? 'checked' : ''}> Seçili görseli referans al <small>düzenle, stilini değiştir ya da aynı konuyu yeniden çiz</small></label></div>
      <div class="mpl-row"><span class="mpl-hint" data-q></span><button type="button" class="p" data-go>✨ Üret</button></div>
      <div class="mpl-img" data-i></div></div>`, 'w');
    const q = M.$('[data-q]'), $m = M.$('[data-m]');
    const syncModel = () => { const o = $m.selectedOptions[0]; M.$('[data-tx]').hidden = !o.dataset.text; M.$('[data-rf]').hidden = !(refOk && +o.dataset.refs > 0) && !M.__var; };
    const showQ = () => { const typo = $m.selectedOptions[0].dataset.text; q.textContent = AI.admin ? 'Yöneticilere günlük sınır uygulanmaz.' : typo ? `Yazılı tasarım hakkı: ${Math.max(0, AI.typoDay - (AI.used ? AI.used.typo || 0 : 0))} / ${AI.typoDay} · görsel: ${Math.max(0, AI.imageDay - (AI.used ? AI.used.image : 0))} / ${AI.imageDay}` : `Bugünkü görsel hakkınız: ${Math.max(0, AI.imageDay - (AI.used ? AI.used.image : 0))} / ${AI.imageDay}`; };
    $m.onchange = () => { syncModel(); showQ(); }; syncModel(); showQ();
    M.$('[data-a]').onclick = e => { const b = e.target.closest('[data-ak]'); if (!b) return; M.$$('[data-ak]').forEach(x => x.classList.toggle('on', x === b)); };
    M.$('[data-sg]').onclick = e => { const b = e.target.closest('[data-sk]'); if (!b) return; M.$$('[data-sk]').forEach(x => x.classList.toggle('on', x === b)); M.$('[data-s]').value = b.dataset.sk; };
    M.$('[data-s]').value = (M.$('[data-sk].on') || {}).dataset ? M.$('[data-sk].on').dataset.sk : 'foto';
    let src = '', lastRef = '';
    const go = async () => {
      const p = M.$('[data-p]').value.trim(); if (!p) { say('Görsel tarifini yazın'); M.$('[data-p]').focus(); return; }
      const g = M.$('[data-go]'); g.disabled = true; M.$('[data-i]').innerHTML = '<div class="mpl-gs-w"><span></span><p>Görsel üretiliyor… FLUX.2 [dev] en yüksek kalitede 15–40 sn sürebilir.</p></div>';
      try {
        const o = $m.selectedOptions[0], refs = [];
        if (M.$('[data-ref]').checked && +o.dataset.refs > 0) { const rs = M.__var || (cur && cur.src); if (rs) refs.push(await shrink(rs, 512)); }
        const r = await api('POST', '/ai/image', { prompt: p, style: M.$('[data-s]').value, model: o.value, aspect: (M.$('[data-ak].on') || {}).dataset.ak, smart: M.$('[data-sm]').checked, brand: M.$('[data-br]').checked, layout: M.$('[data-ly]').checked ? 'bg' : '', refs, text: M.$('[data-txt]') ? M.$('[data-txt]').value : '' });
        src = r.src; lastRef = refs[0] || ''; if (AI.used) { AI.used.image++; if (o.dataset.text) AI.used.typo = (AI.used.typo || 0) + 1; } showQ();
        M.$('[data-i]').innerHTML = `<img src="${src}" alt="Yapay zekâ ile üretilen görsel"><div class="mpl-gs-meta">${esc(r.label || '')}${r.fallback ? ' · <b>seçilen model yanıt vermedi, ekonomik modelle üretildi</b>' : ''} · ${r.w}×${r.h}<details><summary>Kullanılan istem</summary><p>${esc(r.prompt || '')}</p></details></div>
          <div class="mpl-row"><button type="button" class="p" data-add>Tuvale ekle</button><button type="button" data-bg>Zemin yap</button><button type="button" data-var title="Bu görseli referans alıp yeni bir sürüm üretir">Benzerini üret</button><button type="button" data-re>Yeniden üret</button><button type="button" data-dl>İndir</button></div>`;
      } catch (x) { M.$('[data-i]').innerHTML = `<p class="mpl-err">${esc(x.message)}</p>`; }
      g.disabled = false;
    };
    M.$('[data-go]').onclick = go;
    M.$('[data-p]').addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); go(); } });
    M.card.addEventListener('click', ev => {
      if (ev.target.closest('[data-re]')) { go(); return; }
      if (!src) return;
      if (ev.target.closest('[data-add]')) { placeImage(src, false); M.close(); }
      else if (ev.target.closest('[data-bg]')) { placeImage(src, true); M.close(); }
      else if (ev.target.closest('[data-var]')) { const pro = [...$m.options].find(o => +o.dataset.refs > 0); if (!pro) { say('Referans görsel destekleyen model izinli değil'); return; } $m.value = pro.value; M.__var = src; M.$('[data-rf]').hidden = false; M.$('[data-ref]').checked = true; syncModel(); go(); }
      else if (ev.target.closest('[data-dl]')) { fetch(src).then(r => r.blob()).then(b => downloadBlob(b, 'yapay-zeka-gorsel.' + (b.type.includes('png') ? 'png' : 'jpg'))); }
    });
    setTimeout(() => M.$('[data-p]').focus(), 30);
    return M;
  }

  /* Tasarımı yapay zekâyla değerlendir: tuval görüntüsü görme yetenekli modele gösterilir */
  const textsOf = () => { const st = S(); return st ? (st.elements || []).filter(e => e.type === 'text' && e.text).map(e => String(e.text).replace(/\s+/g, ' ')).join(' | ').slice(0, 1400) : ''; };
  async function critiqueDialog() {
    if (!needAi()) return; if (AI.critique === false && !AI.admin) { say('Tasarım değerlendirme yönetici tarafından kapatılmış'); return; }
    const st = S(); if (!st || !st.canvas) { say('Önce bir tasarım açın'); return; }
    const M = modal(head('🧑‍🎨 Tasarımı yapay zekâyla değerlendir', 'Kıdemli grafik tasarımcı gözüyle: hiyerarşi, tipografi, renk, hizalama, boşluk ve kurumsal uyum') + `
      <div class="mpl-b"><div class="mpl-row"><label style="flex:1">Bu tasarım ne için?<input data-pu placeholder="Örn: Instagram duyurusu, kongre afişi, sertifika" value=""></label><button type="button" class="p" data-go>Değerlendir</button></div><div data-r class="mpl-cq"><p class="mpl-hint">Tasarımınızın görüntüsü yalnızca değerlendirme için Cloudflare Workers AI'ya gönderilir; saklanmaz.</p></div></div>`, 'w');
    M.$('[data-go]').onclick = async () => {
      const g = M.$('[data-go]'); g.disabled = true; M.$('[data-r]').innerHTML = '<div class="mpl-gs-w"><span></span><p>Tasarım inceleniyor…</p></div>';
      try {
        const sc = Math.min(1, 900 / Math.max(st.canvas.width, st.canvas.height)), c = await renderPoster(sc, { keep: true });
        const r = await api('POST', '/ai/critique', { image: c.toDataURL('image/jpeg', 0.85), w: Math.round(st.canvas.width), h: Math.round(st.canvas.height), purpose: M.$('[data-pu]').value, texts: textsOf() });
        if (AI.used) AI.used.text++;
        const tone = r.puan >= 80 ? 'ok' : r.puan >= 60 ? 'mid' : 'low', pr = { 'yüksek': 'h', orta: 'm', 'düşük': 'l' };
        M.$('[data-r]').innerHTML = `<div class="mpl-cq-h ${tone}"><div class="mpl-cq-s" style="--v:${r.puan}"><b>${r.puan}</b><small>/100</small></div><p>${esc(r.ozet)}</p></div>
          ${r.guclu.length ? `<h6>Güçlü yönler</h6><ul class="mpl-cq-g">${r.guclu.map(x => `<li>✓ ${esc(x)}</li>`).join('')}</ul>` : ''}
          ${r.sorunlar.length ? `<h6>İyileştirme önerileri</h6><ol class="mpl-cq-i">${r.sorunlar.map(x => `<li><span class="pr ${pr[x.oncelik] || 'm'}">${esc(x.oncelik)}</span><b>${esc(x.alan)}</b> ${esc(x.sorun)}<em>→ ${esc(x.oneri)}</em></li>`).join('')}</ol>` : ''}
          ${r.renk ? `<h6>Renk</h6><p>${esc(r.renk)}</p>` : ''}
          ${r.baslik ? `<h6>Başlık önerisi</h6><div class="mpl-it"><p>${esc(r.baslik)}</p><div><button type="button" data-tt>Başlığa uygula</button></div></div>` : ''}`;
        const tt = M.$('[data-tt]'); if (tt) tt.onclick = () => { const big = (st.elements || []).filter(e => e.type === 'text' && !e.locked).sort((a, b) => (b.fontSize || 0) - (a.fontSize || 0))[0]; if (!big) { say('Başlık metni bulunamadı'); return; } setText(big, r.baslik); commit('Başlık güncellendi'); };
      } catch (x) { M.$('[data-r]').innerHTML = `<p class="mpl-err">${esc(x.message)}</p>`; }
      g.disabled = false;
    };
    return M;
  }
  function placeImage(src, asBg) {
    const st = S(); if (!st) return;
    const im = new Image(); im.onload = () => {
      const W = st.canvas.width, H = st.canvas.height, ar = im.width / im.height;
      let w, h; if (asBg) { w = W; h = H; } else { w = Math.min(W, H) * 0.6; h = w / ar; }
      const el = { id: 'ai_' + Date.now().toString(36), type: 'photo', name: asBg ? 'YZ zemin görseli' : 'YZ görseli', shape: 'rect', src, zoom: 1, offX: 0, offY: 0, borderWidth: 0, borderColor: '#ffffff', x: W / 2, y: H / 2, width: w, height: h, rotation: 0, opacity: 1, ar };
      if (asBg) st.elements.unshift(el); else st.elements.push(el);
      try { selectElement(el.id); } catch (e) { }
      commit(asBg ? 'Görsel zemine yerleştirildi' : 'Görsel tuvale eklendi');
    };
    im.onerror = () => say('Görsel yüklenemedi'); im.src = src;
  }

  /* Yönetim Konsolu › Kurum & Marka › Yapay zekâ kartı */
  function hookAdmin() {
    const K = window.madiKurum; if (!K || K.__plus) return; K.__plus = 1;
    const orig = K.admin;
    K.admin = async function (B, h) { const r = await orig.apply(this, arguments); try { await aiCard(B, h); } catch (e) { console.warn(e); } return r; };
  }
  async function aiCard(B, h) {
    let c; try { c = await api('GET', '/admin/ai'); } catch (e) { return; }
    const card = document.createElement('div'); card.className = 'mda-card mpl-aic';
    const sw = (name, on, lab, sub) => `<label class="mda-sw"><input type="checkbox" name="${name}" ${on ? 'checked' : ''}><span class="mda-sw-t" aria-hidden="true"></span><div><b>${lab}</b><small>${sub}</small></div></label>`;
    card.innerHTML = `<div class="mda-card-h"><b><i data-lucide="sparkles"></i>Yapay zekâ (Cloudflare Workers AI)</b><span>${c.connected ? 'Bağlı' : 'Bağlı değil'}</span></div>
      ${c.connected ? '' : '<p class="mpl-hint">Workers AI bağlantısı yok: wrangler.jsonc içindeki <code>"ai": { "binding": "AI" }</code> satırıyla yeniden yayınlayın (KUR.bat).</p>'}
      <form data-aif>${sw('on', c.on, 'Yapay zekâ açık', 'Hızlı Başlat isteğini okuma, haber metninden afiş, metin geliştirme.')}
      ${sw('image', c.image, 'Görsel üretimi', 'Editörde “Yapay zekâyla görsel üret” (FLUX). Ücretsiz kotayı en çok bu tüketir.')}
      ${sw('translate', c.translate, 'Çok dilli afiş çevirisi', 'Ayrı bir çeviri sunucusu tanımlı değilse Workers AI kullanılır.')}
      <div class="mpl-aig"><label class="mda-fl">Üye başına günlük metin hakkı<input type="number" name="textDay" min="0" max="1000" value="${c.textDay}"></label><label class="mda-fl">Üye başına günlük görsel hakkı<input type="number" name="imageDay" min="0" max="200" value="${c.imageDay}"></label></div>
      <p class="mpl-hint">Bugün: ${c.today.text} metin, ${c.today.image} görsel isteği · ${c.users} kişi kullandı. Yöneticilere sınır uygulanmaz.<br>Ücretsiz planda Cloudflare günde 10 000 Neuron verir, her gün 03:00'te (TSİ) yenilenir; dolarsa istekler ertesi güne kadar “kota doldu” uyarısı verir, ücret çıkmaz. Modeller: ${esc(c.models.text)}, ${esc(c.models.image)}, ${esc(c.models.translate)}.</p>
      <div class="mda-savebar"><span></span><button class="mda-btn" type="submit"><i data-lucide="save"></i>Yapay zekâ ayarlarını kaydet</button></div></form>`;
    const anchor = B.querySelector('[data-kf]'); if (anchor && anchor.parentNode === B && anchor.nextSibling) B.insertBefore(card, anchor.nextSibling); else B.appendChild(card);
    try { if (window.lucide) lucide.createIcons(); } catch (e) { }
    card.querySelector('[data-aif]').onsubmit = async e => {
      e.preventDefault(); const f = e.target;
      try { await api('PUT', '/admin/ai', { on: f.on.checked, image: f.image.checked, translate: f.translate.checked, textDay: +f.textDay.value, imageDay: +f.imageDay.value }); say('Yapay zekâ ayarları kaydedildi'); await aiLoad(); h && h.go && h.go(); } catch (x) { say(x.message); }
    };
  }

  /* =========================================================================================
     2) TOPLU ÜRETİM ({{ALAN}} + Excel/CSV)
     ========================================================================================= */
  const PH = /\{\{\s*([^{}]{1,40}?)\s*\}\}/g;
  const keyOf = s => low(s).replace(/[^a-z0-9çğıöşü]+/g, '');
  function fieldsIn(pages) {
    const out = []; pages.forEach(p => (p.els || []).forEach(e => { if (e.type !== 'text') return; for (const m of String(e.text || '').matchAll(PH)) if (!out.some(x => keyOf(x) === keyOf(m[1]))) out.push(m[1].trim()); }));
    return out;
  }
  function parseCSV(text) {
    text = String(text || '').replace(/^\uFEFF/, ''); const first = text.split(/\r?\n/)[0] || '';
    const cnt = ch => (first.match(new RegExp(ch === '|' ? '\\|' : ch, 'g')) || []).length;
    const d = ['\t', ';', ','].sort((a, b) => cnt(b) - cnt(a))[0];
    const rows = []; let row = [], f = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; continue; }
      if (c === '"' && f === '') q = true; else if (c === d) { row.push(f); f = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; } else f += c;
    }
    if (f !== '' || row.length) { row.push(f); rows.push(row); }
    return rows.filter(r => r.some(x => String(x).trim() !== ''));
  }
  async function parseXLSX(buf) {
    if (typeof JSZip === 'undefined') throw new Error('Excel okuyucu yüklenmedi; dosyayı CSV olarak kaydedin');
    const z = await JSZip.loadAsync(buf), dp = new DOMParser();
    const ss = []; const sx = z.file('xl/sharedStrings.xml'); if (sx) dp.parseFromString(await sx.async('string'), 'application/xml').querySelectorAll('si').forEach(si => ss.push([...si.querySelectorAll('t')].map(t => t.textContent).join('')));
    let sheet = 'xl/worksheets/sheet1.xml';
    try { const wb = dp.parseFromString(await z.file('xl/workbook.xml').async('string'), 'application/xml'), rel = dp.parseFromString(await z.file('xl/_rels/workbook.xml.rels').async('string'), 'application/xml'); const s0 = wb.querySelector('sheet'); const rid = s0 && (s0.getAttribute('r:id') || s0.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id')); const r = rid && [...rel.querySelectorAll('Relationship')].find(x => x.getAttribute('Id') === rid); if (r) { const t = r.getAttribute('Target').replace(/^\/?xl\//, '').replace(/^\//, ''); sheet = 'xl/' + t; } } catch (e) { }
    const sf = z.file(sheet) || z.file(/xl\/worksheets\/sheet\d+\.xml/)[0]; if (!sf) throw new Error('Excel sayfası bulunamadı');
    const doc = dp.parseFromString(await sf.async('string'), 'application/xml'), rows = [];
    const col = ref => { const m = /^([A-Z]+)/.exec(ref || ''); let n = 0; if (m) for (const ch of m[1]) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
    doc.querySelectorAll('sheetData row').forEach(r => {
      const out = []; r.querySelectorAll('c').forEach(c => {
        const t = c.getAttribute('t'), v = c.querySelector('v'), is = c.querySelector('is'); let val = '';
        if (t === 's' && v) val = ss[+v.textContent] || ''; else if (t === 'inlineStr' && is) val = [...is.querySelectorAll('t')].map(x => x.textContent).join(''); else if (v) val = v.textContent;
        out[col(c.getAttribute('r'))] = val;
      });
      for (let i = 0; i < out.length; i++) if (out[i] === undefined) out[i] = '';
      rows.push(out);
    });
    return rows.filter(r => r.some(x => String(x).trim() !== ''));
  }
  const fill = (s, map) => String(s || '').replace(PH, (m, k) => { const v = map[keyOf(k)]; return v === undefined ? m : v; });
  const escH2 = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  function fillPages(pages, map) {
    return pages.map(p => ({ bg: p.bg, els: JSON.parse(JSON.stringify(p.els || [])).map(e => {
      if (e.type === 'text') { e.text = fill(e.text, map); if (e.html) e.html = String(e.html).replace(PH, (m, k) => { const v = map[keyOf(k)]; return v === undefined ? m : escH2(v); }); }
      return e;
    }) }));
  }
  const fileSafe = s => String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i').replace(/İ/g, 'I').replace(/[^A-Za-z0-9._-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60) || 'tasarim';
  function makeField() {
    const e = sel(); if (!e || e.type !== 'text') { say('Önce tuvalde alan yapılacak metni seçin (ör. katılımcı adı)'); return null; }
    if (e.locked) { say('Katman kilitli 🔒'); return null; }
    const nm = prompt('Alan adı (Excel sütun başlığıyla aynı olmalı):', /ad|isim|name/i.test(e.text || '') ? 'AD_SOYAD' : 'ALAN');
    if (!nm || !nm.trim()) return null; setText(e, '{{' + nm.trim() + '}}'); commit('Alan yapıldı: {{' + nm.trim() + '}}'); return nm.trim();
  }
  function bulkDialog() {
    const st = S(); if (!st || !inEditor()) { say('Önce bir tasarım açın'); return; }
    let rows = [], hdr = [];
    const M = modal(head0() + `<div class="mpl-b mpl-bulk">
      <ol class="mpl-steps"><li><b>Tasarımda alanları işaretleyin.</b> Değişecek metinlere <code>{{AD_SOYAD}}</code>, <code>{{UNVAN}}</code> gibi yer tutucu yazın ya da metni seçip “Seçili metni alan yap”a basın.<div class="mpl-row"><span data-fl class="mpl-chips"></span><button type="button" data-mk>Seçili metni alan yap</button></div></li>
      <li><b>Veriyi ekleyin.</b> İlk satır sütun başlıkları olmalı. Excel (.xlsx) ya da CSV dosyası seçin veya Excel'den kopyalayıp yapıştırın.<div class="mpl-row"><label class="mpl-file">📄 Dosya seç<input type="file" accept=".xlsx,.csv,.tsv,.txt" data-file hidden></label><span data-fn class="mpl-hint"></span></div><textarea data-paste rows="4" placeholder="AD_SOYAD&#9;UNVAN&#10;Ayşe Yılmaz&#9;Öğr. Gör.&#10;…"></textarea></li>
      <li><b>Önizleyin ve üretin.</b><div data-pv class="mpl-pv"><p class="mpl-hint">Veri bekleniyor…</p></div>
      <div class="mpl-row"><label>Çıktı<select data-out><option value="pdf">Tek PDF (her satır ayrı sayfa — baskı için)</option><option value="zpng">ZIP: her satır ayrı PNG</option><option value="zpdf">ZIP: her satır ayrı PDF</option><option value="pages">Tasarıma yeni sayfalar olarak ekle</option></select></label>
      <label>Dosya adı sütunu<select data-nm></select></label></div></li></ol></div>
      <div class="mpl-f"><span data-pg class="mpl-hint"></span><button type="button" data-x>Kapat</button><button type="button" class="p" data-go disabled>Üret</button></div>`, 'w');
    function head0() { return head('📋 Toplu üretim', 'Sertifika, yaka kartı, davetiye, kapı isimliği… Tek tasarım + Excel listesi = yüzlerce kişiye özel çıktı.'); }
    const pagesNow = () => { try { return allPages(); } catch (e) { return [{ els: st.elements, bg: st.canvas.background }]; } };
    const refreshFields = () => { const F = fieldsIn(pagesNow()); M.$('[data-fl]').innerHTML = F.length ? F.map(f => `<code>{{${esc(f)}}}</code>`).join(' ') : '<em>Tasarımda henüz {{ALAN}} yok</em>'; return F; };
    const preview = () => {
      const F = refreshFields(), pv = M.$('[data-pv]');
      if (!rows.length) { pv.innerHTML = '<p class="mpl-hint">Veri bekleniyor…</p>'; M.$('[data-go]').disabled = true; return; }
      hdr = rows[0].map(x => String(x).trim()); const data = rows.slice(1);
      const hk = hdr.map(keyOf), miss = F.filter(f => !hk.includes(keyOf(f))), unused = hdr.filter(h => h && !F.some(f => keyOf(f) === keyOf(h)));
      M.$('[data-nm]').innerHTML = '<option value="-1">Sıra numarası</option>' + hdr.map((h, i) => `<option value="${i}" ${F.length && keyOf(F[0]) === keyOf(h) ? 'selected' : ''}>${esc(h)}</option>`).join('');
      pv.innerHTML = `<p><b>${data.length}</b> satır · ${hdr.length} sütun${data.length > 500 ? ' — <span class="mpl-err">en fazla 500 satır üretilir</span>' : ''}</p>
        ${miss.length ? `<p class="mpl-err">Veride karşılığı olmayan alan: ${miss.map(f => '{{' + esc(f) + '}}').join(', ')} (boş değil, olduğu gibi kalır)</p>` : ''}
        ${!F.length ? '<p class="mpl-err">Tasarımda {{ALAN}} yok; bütün çıktılar aynı olur.</p>' : ''}
        ${unused.length ? `<p class="mpl-hint">Kullanılmayan sütun: ${unused.map(esc).join(', ')}</p>` : ''}
        <div class="mpl-tb"><table><tr>${hdr.map(h => `<th>${esc(h)}</th>`).join('')}</tr>${data.slice(0, 5).map(r => `<tr>${hdr.map((_, i) => `<td>${esc(r[i] || '')}</td>`).join('')}</tr>`).join('')}</table></div>`;
      M.$('[data-go]').disabled = !data.length;
    };
    refreshFields();
    M.$('[data-mk]').onclick = () => { M.m.style.display = 'none'; setTimeout(() => { makeField(); M.m.style.display = ''; preview(); }, 30); };
    M.$('[data-paste]').addEventListener('input', () => { rows = parseCSV(M.$('[data-paste]').value); M.$('[data-fn]').textContent = ''; preview(); });
    M.$('[data-file]').onchange = async ev => {
      const f = ev.target.files[0]; if (!f) return; M.$('[data-fn]').textContent = f.name;
      try { rows = /\.xlsx$/i.test(f.name) ? await parseXLSX(await f.arrayBuffer()) : parseCSV(await readText(f)); M.$('[data-paste]').value = ''; preview(); }
      catch (x) { rows = []; preview(); say('Dosya okunamadı: ' + x.message); }
    };
    let busy = false;
    M.$('[data-go]').onclick = async () => {
      if (busy) return; busy = true; const g = M.$('[data-go]'); g.disabled = true;
      try { await runBulk(M, rows, M.$('[data-out]').value, +M.$('[data-nm]').value); } catch (x) { console.error(x); say('Üretim durdu: ' + x.message); }
      busy = false; g.disabled = false;
    };
  }
  async function readText(f) {
    const buf = await f.arrayBuffer(); let t = new TextDecoder('utf-8').decode(buf);
    if (t.includes('\uFFFD')) t = new TextDecoder('windows-1254').decode(buf);   // Türkçe Excel CSV'leri çoğunlukla Windows-1254 kaydeder
    return t;
  }
  async function runBulk(M, rows, out, nameCol) {
    const st = S(), head = rows[0].map(x => String(x).trim()), data = rows.slice(1, 501), base = JSON.parse(JSON.stringify(allPages())), hk = head.map(keyOf);
    const pg = M.$('[data-pg]'), scale = (() => { try { return exportScale(); } catch (e) { return 2; } })();
    if (out === 'pages') {
      ensurePages(); flushPage(); const add = [];
      data.forEach(r => { const map = {}; hk.forEach((k, i) => { if (k) map[k] = String(r[i] == null ? '' : r[i]); }); fillPages(base, map).forEach(p => add.push(p)); });
      st.pages.push(...add); loadPage(st.pages.length - add.length); renderPageBar();
      say(add.length + ' sayfa eklendi'); M.close(); return;
    }
    const files = [], pdfItems = [], used = new Set(); let n = 0;
    for (const r of data) {
      const map = {}; hk.forEach((k, i) => { if (k) map[k] = String(r[i] == null ? '' : r[i]); });
      const pages = fillPages(base, map); n++;
      let nm = nameCol >= 0 ? fileSafe(r[nameCol]) : String(n).padStart(3, '0'); if (used.has(nm)) nm += '_' + n; used.add(nm);
      const items = [];
      for (let i = 0; i < pages.length; i++) {
        const c = await renderPoster(scale, { keep: true, elements: pages[i].els, bg: pages[i].bg });
        if (out === 'zpng') files.push({ name: nm + (pages.length > 1 ? '_s' + (i + 1) : '') + '.png', data: await canvasBytes(c, 'png') });
        else items.push({ w: c.width, h: c.height, jpg: await jpegBytes(c) });
      }
      if (out === 'pdf') pdfItems.push(...items);
      else if (out === 'zpdf') files.push({ name: nm + '.pdf', data: new Uint8Array(await makePDFMulti(items).arrayBuffer()) });
      pg.textContent = `${n} / ${data.length} hazırlandı…`;
      if (n % 5 === 0) await sleep(0);
    }
    const bn = fileSafe(DOM.projectTitleInput && DOM.projectTitleInput.value || 'toplu');
    if (out === 'pdf') downloadBlob(makePDFMulti(pdfItems), bn + '_toplu.pdf');
    else downloadBlob(makeZip(files), bn + '_toplu.zip');
    pg.textContent = `${n} kayıt üretildi ✓`; say(n + ' kişiye özel çıktı indirildi');
  }

  /* =========================================================================================
     3) ÖZEL GÜNLER TAKVİMİ
     ========================================================================================= */
  // t: tür → kandil/bayram: tebrik · anma: anma · gun: kutlama/farkındalık. Dinî günler: Diyanet İşleri Başkanlığı 2027 takvimi.
  const FIXED = [['01-01', 'Yeni Yıl', 'gun'], ['01-10', 'Çalışan Gazeteciler Günü', 'gun'], ['02-06', '6 Şubat Depremleri Anma Günü', 'anma'], ['02-21', 'Dünya Anadil Günü', 'gun'], ['03-08', 'Dünya Kadınlar Günü', 'gun'],
    ['03-12', "İstiklal Marşı'nın Kabulü ve Mehmet Akif Ersoy'u Anma Günü", 'anma'], ['03-14', 'Tıp Bayramı', 'gun'], ['03-18', 'Çanakkale Zaferi ve Şehitleri Anma Günü', 'anma'], ['03-21', 'Nevruz', 'gun'],
    ['04-23', 'Ulusal Egemenlik ve Çocuk Bayramı', 'bayram'], ['05-01', 'Emek ve Dayanışma Günü', 'gun'], ['05-19', "Atatürk'ü Anma, Gençlik ve Spor Bayramı", 'bayram'], ['06-05', 'Dünya Çevre Günü', 'gun'],
    ['07-15', 'Demokrasi ve Milli Birlik Günü', 'anma'], ['08-30', 'Zafer Bayramı', 'bayram'], ['10-29', 'Cumhuriyet Bayramı', 'bayram'], ['11-10', "Atatürk'ü Anma Günü", 'anma'], ['11-24', 'Öğretmenler Günü', 'gun'],
    ['12-03', 'Dünya Engelliler Günü', 'gun'], ['12-18', 'Dünya Arapça Günü', 'gun']];
  const nthDow = (y, mo, dow, n) => { const d = new Date(y, mo, 1); let c = 0; while (true) { if (d.getDay() === dow && ++c === n) return d; d.setDate(d.getDate() + 1); } };
  const MOVING = y => [[nthDow(y, 4, 0, 2), 'Anneler Günü', 'gun'], [nthDow(y, 5, 0, 3), 'Babalar Günü', 'gun'], [nthDow(y, 10, 4, 2), 'Dünya Kalite Günü', 'gun']];
  const RELIGIOUS = [['2027-01-04', 'Miraç Kandili', 'kandil'], ['2027-01-22', 'Berat Kandili', 'kandil'], ['2027-02-08', 'Ramazan Ayının Başlangıcı', 'kandil'], ['2027-03-05', 'Kadir Gecesi', 'kandil'],
    ['2027-03-09', 'Ramazan Bayramı', 'bayram'], ['2027-05-16', 'Kurban Bayramı', 'bayram'], ['2027-06-06', 'Hicri Yılbaşı (1449)', 'kandil'], ['2027-06-15', 'Aşure Günü', 'kandil'],
    ['2027-08-13', 'Mevlid Kandili', 'kandil'], ['2027-11-29', 'Üç Ayların Başlangıcı', 'kandil'], ['2027-12-02', 'Regaip Kandili', 'kandil'], ['2027-12-24', 'Miraç Kandili', 'kandil']];
  const AY = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'], GUN = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
  const trDate = d => `${d.getDate()} ${AY[d.getMonth()]} ${d.getFullYear()}`;
  function upcoming(from, days) {
    const t0 = new Date(from.getFullYear(), from.getMonth(), from.getDate()), end = new Date(t0.getTime() + days * 864e5), out = [];
    for (const y of [t0.getFullYear(), t0.getFullYear() + 1]) {
      FIXED.forEach(([md, n, t]) => out.push({ d: new Date(y + '-' + md + 'T00:00:00'), n, t }));
      MOVING(y).forEach(([d, n, t]) => out.push({ d, n, t }));
    }
    RELIGIOUS.forEach(([ds, n, t]) => out.push({ d: new Date(ds + 'T00:00:00'), n, t, dini: 1 }));
    return out.filter(x => x.d >= t0 && x.d < end).sort((a, b) => a.d - b.d).map(x => ({ ...x, left: Math.round((x.d - t0) / 864e5) }));
  }
  const briefFor = (x, fmt) => {
    const k = x.t === 'anma' ? 'anma' : x.t === 'gun' ? 'kutlama' : 'tebrik';
    const w = { ig: 'instagram gönderisi', story: 'hikâye', a4: 'afiş', banner: 'banner' }[fmt] || 'gönderi';
    return `"${x.n}" ${k} ${w}, ${trDate(x.d)}, Mardin Artuklu Üniversitesi` + (x.t === 'anma' ? ', sade ve saygılı' : x.t === 'kandil' ? ', geleneksel ve zarif' : x.t === 'bayram' ? ', kutlama havasında' : '');
  };
  function calendarDialog() {
    const L = upcoming(new Date(), 400);
    const tag = { kandil: ['Dinî gün', '#c9a227'], bayram: ['Bayram', '#16a34a'], anma: ['Anma', '#64748b'], gun: ['Özel gün', '#3b82f6'] };
    let cur = '', h = '';
    L.forEach((x, i) => {
      const mk = AY[x.d.getMonth()] + ' ' + x.d.getFullYear(); if (mk !== cur) { cur = mk; h += `<h6>${mk}</h6>`; }
      const tg = tag[x.t];
      h += `<div class="mpl-day ${x.left <= 14 ? 'soon' : ''}"><div class="dt"><b>${x.d.getDate()}</b><small>${GUN[x.d.getDay()].slice(0, 3)}</small></div><div class="nm"><b>${esc(x.n)}</b><small><i style="background:${tg[1]}"></i>${tg[0]} · ${x.left === 0 ? 'bugün' : x.left + ' gün kaldı'}</small></div>
        <div class="ac"><button type="button" data-d="${i}" data-f="ig">Gönderi</button><button type="button" data-d="${i}" data-f="story">Hikâye</button><button type="button" data-d="${i}" data-f="a4">Afiş</button></div></div>`;
    });
    const M = modal(head('🗓️ Özel günler ve kandiller', 'Önümüzdeki 13 ay · tek tıkla kurumsal tebrik/anma tasarımı. Dinî günler Diyanet İşleri Başkanlığı 2027 takvimine göredir.') + `<div class="mpl-b mpl-cal">${h || '<p>Liste boş.</p>'}</div>`, 'w');
    M.card.addEventListener('click', e => {
      const b = e.target.closest('[data-d]'); if (!b) return; const x = L[+b.dataset.d]; M.close();
      if (window.madiAiDesign) window.madiAiDesign.open(briefFor(x, b.dataset.f), b.dataset.f); else say('Tasarım asistanı yüklenmedi');
    });
  }
  function homeCard() {
    const rc = document.querySelector('#home aside.rc'); if (!rc || document.getElementById('mplDays')) return;
    const L = upcoming(new Date(), 60).slice(0, 4); if (!L.length) return;
    const c = document.createElement('div'); c.className = 'cd mpl-hc'; c.id = 'mplDays';
    c.innerHTML = `<h3>Yaklaşan özel günler</h3>${L.map((x, i) => `<button type="button" data-hd="${i}"><b>${x.d.getDate()} ${AY[x.d.getMonth()].slice(0, 3)}</b><span>${esc(x.n)}</span><em>${x.left === 0 ? 'bugün' : x.left + ' gün'}</em></button>`).join('')}<button type="button" class="all" data-hall>Tüm takvim →</button>
      <div class="mpl-hq"><button type="button" data-hn>📰 Haberden afiş</button><button type="button" data-hb>📋 Toplu üretim</button></div>`;
    const ai = rc.querySelector('.cd.ai'); if (ai && ai.nextSibling) rc.insertBefore(c, ai.nextSibling); else rc.appendChild(c);
    c.addEventListener('click', e => {
      const d = e.target.closest('[data-hd]'); if (d) { const x = L[+d.dataset.hd]; if (window.madiAiDesign) window.madiAiDesign.open(briefFor(x, 'ig'), 'ig'); return; }
      if (e.target.closest('[data-hall]')) calendarDialog(); else if (e.target.closest('[data-hn]')) newsDialog();
      else if (e.target.closest('[data-hb]')) say('Toplu üretim için önce bir şablon ya da tasarım açın, sonra Ctrl+K › “Toplu üretim”');
    });
  }

  /* =========================================================================================
     4) AKILLI ARKA PLAN KALDIRMA (tarayıcıda, ücretsiz)
     ========================================================================================= */
  const TJS = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.1';
  let segP = null;
  function segmenter() {
    if (!segP) segP = (async () => {
      const T = await import(/* webpackIgnore: true */ TJS);
      T.env.allowLocalModels = false;
      const model = await T.AutoModel.from_pretrained('Xenova/modnet', { dtype: 'fp32' });
      const proc = await T.AutoProcessor.from_pretrained('Xenova/modnet');
      return { T, model, proc };
    })().catch(e => { segP = null; throw e; });
    return segP;
  }
  async function smartRemoveBg() {
    const e = sel(); if (!e || !e.src || !(e.type === 'image' || e.type === 'photo')) { say('Önce tuvalde bir fotoğraf seçin'); return; }
    if (e.locked) { say('Katman kilitli 🔒'); return; }
    say('Yapay zekâ modeli hazırlanıyor (ilk seferde ~25 MB indirilir)…', 0);
    try {
      const { T, model, proc } = await segmenter(); say('Arka plan ayrılıyor…', 0);
      const srcU = e.srcOrig || e.src, img = await T.RawImage.fromURL(srcU);
      const { pixel_values } = await proc(img), { output } = await model({ input: pixel_values });
      const mask = await T.RawImage.fromTensor(output[0].mul(255).to('uint8')).resize(img.width, img.height);
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d');
      x.drawImage(img.toCanvas(), 0, 0); const id = x.getImageData(0, 0, c.width, c.height);
      for (let i = 0; i < mask.data.length; i++) id.data[i * 4 + 3] = mask.data[i * mask.channels] ?? mask.data[i];
      x.putImageData(id, 0, 0);
      if (!e.srcOrig) e.srcOrig = e.src; e.src = c.toDataURL('image/png');
      try { liveRefresh(e); } catch (z) { } commit('Arka plan kaldırıldı ✓ (geri almak için Ctrl+Z)');
    } catch (err) {
      console.warn(err);
      say('Yapay zekâ modeli yüklenemedi; düz renkli arka planlar için hızlı yöntem kullanılıyor…', 0);
      try { if (!e.srcOrig) e.srcOrig = e.src; e.src = await removeBg(e, e.bgTol || 40); try { liveRefresh(e); } catch (z) { } commit('Arka plan silindi (renk tabanlı)'); } catch (x2) { say('Arka plan kaldırılamadı'); }
    }
  }


  /* =========================================================================================
     6) KURUMSAL İÇERİK DENETİMİ (yayın öncesi "hata avcısı")
     Tarih–gün uyumu, geçmiş tarih, akademik unvan yazımı, kurum adı, unutulmuş yer tutucu, kurum logosu, düşük çözünürlüklü görsel.
     ========================================================================================= */
  const AYRE = AY.map(a => a.toLocaleLowerCase('tr-TR')).join('|'), GUNRE = GUN.map(g => g.toLocaleLowerCase('tr-TR')).sort((a, b) => b.length - a.length).join('|');
  const TITLE_FIX = [[/\bProf\.\s*Dr\./g, 'Prof. Dr.'], [/\bDoç\.\s*Dr\./g, 'Doç. Dr.'], [/\bDr\.\s*Öğr\.\s*Üyesi\b/g, 'Dr. Öğr. Üyesi'], [/\bÖğr\.\s*Gör\.\s*Dr\./g, 'Öğr. Gör. Dr.'], [/\bÖğr\.\s*Gör\./g, 'Öğr. Gör.'], [/\bArş\.\s*Gör\.\s*Dr\./g, 'Arş. Gör. Dr.'], [/\bArş\.\s*Gör\./g, 'Arş. Gör.'], [/\bDoc\.\s*Dr\./g, 'Doç. Dr.'], [/\bYrd\.\s*Doç\.\s*Dr\./g, 'Dr. Öğr. Üyesi']];
  const ORG_FIX = [[/Mardin Artuklu Universitesi/g, 'Mardin Artuklu Üniversitesi'], [/MARDİN ARTUKLU UNIVERSITESI/g, 'MARDİN ARTUKLU ÜNİVERSİTESİ'], [/Mardin Artuklu Ünv\.?/g, 'Mardin Artuklu Üniversitesi'], [/\bMAU\b(?![\w.-])/g, 'MAÜ']];
  const PLACE = /\b(Gün Ay Yıl|Etkinlik yeri|Day Month Year|Venue|Lorem ipsum|Başlık buraya|Metin buraya|XX\.XX\.XXXX)\b/i;
  function checkText(t, today) {
    const out = [], L = low(t);
    // tarih + gün
    const re = new RegExp(`(\\d{1,2})\\s+(${AYRE})(?:\\s+(\\d{4}))?(?:[\\s,]+(${GUNRE})(?![\\p{L}]))?`, 'giu'); let m;
    while ((m = re.exec(L))) {
      const day = +m[1], mo = AY.findIndex(a => a.toLocaleLowerCase('tr-TR') === m[2]); let yr = m[3] ? +m[3] : null;
      if (!yr) { yr = today.getFullYear(); if (new Date(yr, mo, day) < new Date(today.getFullYear(), today.getMonth(), today.getDate() - 30)) yr++; }
      const d = new Date(yr, mo, day); if (d.getMonth() !== mo) { out.push({ sev: 'err', msg: `Geçersiz tarih: “${m[0]}”` }); continue; }
      const wk = m[4]; if (wk) { const real = GUN[d.getDay()]; if (real.toLocaleLowerCase('tr-TR') !== wk) { const raw = t.substr(m.index, m[0].length), dayW = raw.slice(raw.length - wk.length); out.push({ sev: 'err', msg: `${day} ${AY[mo]} ${yr} bir ${real} günüdür, metinde “${dayW}” yazıyor.`, fix: s => s.split(raw).join(raw.slice(0, raw.length - wk.length) + (dayW[0] === dayW[0].toLocaleUpperCase('tr-TR') ? (dayW === dayW.toLocaleUpperCase('tr-TR') ? real.toLocaleUpperCase('tr-TR') : real) : real.toLocaleLowerCase('tr-TR'))) }); } }
      if (m[3] && d < new Date(today.getFullYear(), today.getMonth(), today.getDate())) out.push({ sev: 'warn', msg: `Geçmiş tarih: ${day} ${AY[mo]} ${yr} — eski bir tasarımdan mı kaldı?` });
    }
    TITLE_FIX.forEach(([r, v]) => { const mm = t.match(r); if (mm && mm.some(x => x !== v)) out.push({ sev: 'warn', msg: `Unvan yazımı: “${mm.find(x => x !== v)}” → “${v}”`, fix: s => s.replace(r, v) }); });
    ORG_FIX.forEach(([r, v]) => { const mm = t.match(r); if (mm) out.push({ sev: 'warn', msg: `Kurum adı: “${mm[0]}” → “${v}”`, fix: s => s.replace(r, v) }); });
    if (/ {2,}|\s+[,.;:!?](?!\d)/.test(t.replace(/\n/g, ' ').replace(/\.{2,}/g, ''))) out.push({ sev: 'info', msg: 'Fazla boşluk ya da noktalamadan önce boşluk var', fix: s => s.replace(/[ \t]{2,}/g, ' ').replace(/[ \t]+([,.;:!?])(?!\d)/g, '$1') });
    if (PH.test(t)) { PH.lastIndex = 0; out.push({ sev: 'err', msg: 'Doldurulmamış yer tutucu: ' + (t.match(PH) || []).join(', ') }); } PH.lastIndex = 0;
    if (PLACE.test(t)) out.push({ sev: 'err', msg: `Örnek metin unutulmuş: “${t.match(PLACE)[0]}”` });
    return out;
  }
  async function auditContent() {
    const st = S(); if (!st) return [];
    const pages = (() => { try { return allPages(); } catch (e) { return [{ els: st.elements }]; } })(), today = new Date(), out = [];
    pages.forEach((p, pi) => (p.els || []).forEach(e => {
      if (e.type === 'text' && e.text && !e.hidden) checkText(String(e.text), today).forEach(x => out.push({ ...x, pi, id: e.id, snip: String(e.text).replace(/\s+/g, ' ').slice(0, 50) }));
    }));
    const allEls = pages.flatMap(p => p.els || []);
    if (!allEls.some(e => e.orgLogo || /\/org-logo/.test(e.src || '') || /logo/i.test(e.name || ''))) out.push({ sev: 'warn', msg: 'Tasarımda kurum logosu görünmüyor', act: 'logo' });
    const sc = (() => { try { return exportScale(); } catch (e) { return 2; } })();
    for (const [pi, p] of pages.entries()) for (const e of (p.els || [])) {
      if (!(e.type === 'image' || e.type === 'photo') || !e.src || e.hidden) continue;
      const im = await new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = e.src; });
      if (!im || !im.naturalWidth) continue;
      const need = e.width * sc * (e.zoom || 1), q = im.naturalWidth / need;
      if (q < 0.55) out.push({ sev: 'warn', pi, id: e.id, msg: `Düşük çözünürlüklü görsel (${im.naturalWidth}px, baskıda ~${Math.round(need)}px gerekiyor) — bulanık çıkabilir`, snip: e.name || 'görsel' });
    }
    return out;
  }
  async function auditDialog() {
    const st = S(); if (!st || !inEditor()) { say('Önce bir tasarım açın'); return; }
    const M = modal(head('🛡️ Yayın öncesi kurumsal denetim', 'Tarih–gün uyumu, akademik unvanlar, kurum adı, unutulan örnek metinler, logo ve görsel çözünürlüğü. Tüm sayfalar taranır.') + `<div class="mpl-b" data-a><p class="mpl-wait">Taranıyor…</p></div><div class="mpl-f"><button type="button" data-lay>Düzen denetimi (kenar, kontrast)</button><button type="button" data-x>Kapat</button><button type="button" class="p" data-all>Düzeltilebilenlerin tümünü düzelt</button></div>`, 'w');
    let L = [];
    const draw = async () => {
      L = await auditContent(); const ic = { err: '⛔', warn: '⚠️', info: 'ℹ️' };
      M.$('[data-a]').innerHTML = L.length ? L.map((x, i) => `<div class="mpl-au ${x.sev}"><span>${ic[x.sev]}</span><div><b>${esc(x.msg)}</b>${x.snip ? `<small>${st.pages && st.pages.length > 1 ? 'Sayfa ' + (x.pi + 1) + ' · ' : ''}“${esc(x.snip)}”</small>` : ''}</div>${x.fix ? `<button type="button" data-fx="${i}">Düzelt</button>` : x.act === 'logo' ? '<button type="button" data-lg>Logo ekle</button>' : x.id ? `<button type="button" data-go="${i}">Göster</button>` : ''}</div>`).join('')
        : '<p class="mpl-ok">✓ Kurumsal içerik denetiminden geçti. Tarih, unvan ve kurum adı yazımında sorun bulunmadı.</p>';
      M.$('[data-all]').disabled = !L.some(x => x.fix);
    };
    const apply = x => {
      const pages = st.pages; let el = null;
      if (pages && x.pi !== st.pageIndex) { el = (pages[x.pi].els || []).find(e => e.id === x.id); if (el) el.text = x.fix(el.text); el && (el.html = null); return !!el; }
      el = st.elements.find(e => e.id === x.id); if (!el) return false; if (el.locked) return false; setText(el, x.fix(String(el.text))); return true;
    };
    M.card.addEventListener('click', async e => {
      const f = e.target.closest('[data-fx]'), g = e.target.closest('[data-go]');
      if (f) { if (apply(L[+f.dataset.fx])) commit('Düzeltildi'); else say('Düzeltilemedi (kilitli katman)'); await draw(); }
      else if (g) { const x = L[+g.dataset.go]; M.close(); try { if (st.pages && x.pi !== st.pageIndex) gotoPage(x.pi); selectElement(x.id); } catch (z) { } }
      else if (e.target.closest('[data-lg]')) { M.close(); const b = document.getElementById('mkuBtn'); if (b) b.click(); }
      else if (e.target.closest('[data-all]')) { let n = 0; for (let k = 0; k < 5; k++) { const fx = (await auditContent()).filter(x => x.fix); if (!fx.length) break; fx.forEach(x => { if (apply(x)) n++; }); } commit(n + ' düzeltme yapıldı'); await draw(); }
      else if (e.target.closest('[data-lay]')) { M.close(); try { runDesignAudit(); } catch (z) { say('Düzen denetimi açılamadı'); } }
    });
    draw();
  }

  /* =========================================================================================
     5) KOMUT PALETİ (Ctrl+K)
     ========================================================================================= */
  const click = id => () => { const b = document.getElementById(id); if (b) b.click(); else say('Bu araç şu an kullanılamıyor'); };
  const CMDS = [
    ['Toplu üretim (Excel/CSV → sertifika, yaka kartı)', '📋', bulkDialog, 'toplu sertifika excel csv liste yaka kartı davetiye'],
    ['Özel günler ve kandiller takvimi', '🗓️', calendarDialog, 'takvim bayram kandil anma özel gün'],
    ['Haber metninden afiş', '📰', newsDialog, 'haber duyuru metin otomatik'],
    ['Hızlı Başlat — fikirden tasarım', '✨', () => { const t = prompt('Ne tasarlayalım? (tür, başlık, tarih, yer…)'); if (t && window.madiAiDesign) window.madiAiDesign.open(t); }, 'yapay zeka asistan hızlı başlat'],
    ['Metni yapay zekâyla geliştir', '✍️', textDialog, 'yazım düzelt kısalt başlık slogan çeviri ai'],
    ['Yapay zekâyla görsel üret', '🖼️', imageDialog, 'görsel resim üret flux ai stüdyo'],
    ['Tasarımı yapay zekâyla değerlendir', '🧑‍🎨', critiqueDialog, 'değerlendir eleştiri puan geri bildirim tasarım ai'],
    ['Akıllı arka plan kaldır (seçili fotoğraf)', '✂️', smartRemoveBg, 'arka plan sil dekupe remove background'],
    ['Yayın öncesi kurumsal denetim (tarih, unvan, logo)', '🛡️', auditDialog, 'denetim kontrol hata tarih unvan yazım yayın'],
    ['Seçili metni toplu üretim alanı yap', '🏷️', makeField, 'alan yer tutucu placeholder'],
    ['Geri al', '↶', () => { try { undo(); } catch (e) { } }, 'undo ctrl z'], ['Yinele', '↷', () => { try { redo(); } catch (e) { } }, 'redo'],
    ['Yeni boş sayfa ekle', '＋', () => { try { addPage(false); } catch (e) { } }, 'sayfa ekle'], ['Sayfayı çoğalt', '⧉', () => { try { addPage(true); } catch (e) { } }, 'sayfa kopya'],
    ['PDF indir (tüm sayfalar)', '⬇️', () => { try { exportPDF(); } catch (e) { } }, 'pdf indir dışa aktar'], ['PNG indir', '⬇️', () => { try { exportCanvasImage('image/png', 'png'); } catch (e) { } }, 'png indir görsel'],
    ['Sayfaları ZIP indir', '🗜️', () => { try { exportPagesZip(); } catch (e) { } }, 'zip sayfalar'], ['Tasarımı denetle (okunabilirlik, taşma)', '🔍', () => { try { runDesignAudit(); } catch (e) { say('Denetim aracı bulunamadı'); } }, 'denetim kontrol wcag kontrast'],
    ['Kurum menüsü (logo, palet, yazı tipleri)', '🏛️', click('mkuBtn'), 'kurum logo palet marka'],
    ['Yönetim Konsolu', '⚙️', () => { try { window.madiAdmin.open(); } catch (e) { } }, 'yönetici admin konsol', 1]
  ];
  let palette = null;
  function openPalette() {
    if (palette) { palette.close(); return; }
    const M = modal(`<div class="mpl-cp"><input data-q placeholder="Ne yapmak istersiniz? (ör. toplu, kandil, pdf, arka plan)" autocomplete="off"><div data-l class="mpl-cl"></div><small>↑↓ seç · Enter çalıştır · Esc kapat</small></div>`, 'cp');
    palette = M; const oc = M.close; M.close = () => { oc(); palette = null; };
    M.m.addEventListener('mousedown', e => { if (e.target === M.m) palette = null; });
    let idx = 0, list = [];
    const extra = () => { const seen = new Set(CMDS.map(c => low(c[0]))), out = []; if (!inEditor()) return out; document.querySelectorAll('button[title]').forEach(b => { const t = (b.title || '').trim(); if (!t || t.length > 60 || t.includes('${') || seen.has(low(t)) || !b.offsetParent) return; seen.add(low(t)); out.push([t, '•', () => b.click(), '']); }); return out.slice(0, 150); };
    const all = CMDS.filter(c => !c[4] || CL().admin).concat(extra());
    const render = () => {
      const q = low(M.$('[data-q]').value).trim(), ws = q.split(/\s+/).filter(Boolean);
      list = all.filter(c => ws.every(w => low(c[0] + ' ' + c[3]).includes(w))).slice(0, 40); idx = Math.min(idx, Math.max(0, list.length - 1));
      M.$('[data-l]').innerHTML = list.map((c, i) => `<button type="button" data-i="${i}" class="${i === idx ? 'on' : ''}"><span>${c[1]}</span>${esc(c[0])}</button>`).join('') || '<p class="mpl-hint">Sonuç yok</p>';
    };
    const run = i => { const c = list[i]; if (!c) return; M.close(); setTimeout(() => { try { c[2](); } catch (e) { console.error(e); say('Çalıştırılamadı'); } }, 20); };
    M.$('[data-q]').addEventListener('input', () => { idx = 0; render(); });
    // Editörün kendi kısayolları tuşları yakalamasın: palet açıkken ok/Enter tuşlarını en önce burada ele al
    const keys = e => {
      if (!palette || palette !== M) { window.removeEventListener('keydown', keys, true); return; }
      if (e.key === 'ArrowDown') { idx = Math.min(list.length - 1, idx + 1); render(); }
      else if (e.key === 'ArrowUp') { idx = Math.max(0, idx - 1); render(); }
      else if (e.key === 'Enter') run(idx);
      else return;
      e.preventDefault(); e.stopPropagation();
    };
    window.addEventListener('keydown', keys, true);
    M.$('[data-l]').addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) run(+b.dataset.i); });
    render(); M.$('[data-q]').focus();
  }
  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === 'k' || e.key === 'K')) { e.preventDefault(); e.stopPropagation(); openPalette(); }
  }, true);

  /* ---------- kurum menüsüne ve ana sayfaya bağlama ---------- */
  function extendMenu(pop) {
    if (pop.dataset.plus) return; pop.dataset.plus = '1';
    const h = document.createElement('div'); h.className = 'mpl-mn';
    h.innerHTML = `<h6>ARAÇLAR</h6><button type="button" data-p="bulk">📋 Toplu üretim (Excel/CSV)</button><button type="button" data-p="bg">✂️ Akıllı arka plan kaldır</button><button type="button" data-p="cal">🗓️ Özel günler takvimi</button><button type="button" data-p="aud">🛡️ Yayın öncesi denetim</button>
      ${AI.on ? `<h6>YAPAY ZEKÂ</h6><button type="button" data-p="txt">✍️ Metni yapay zekâyla geliştir</button>${AI.image ? '<button type="button" data-p="img">🖼️ Yapay zekâyla görsel üret</button>' : ''}<button type="button" data-p="news">📰 Haber metninden afiş</button>` : ''}
      <button type="button" data-p="cmd">⌘ Tüm araçlar <kbd>Ctrl K</kbd></button>`;
    pop.appendChild(h);
    h.addEventListener('click', e => {
      const b = e.target.closest('[data-p]'); if (!b) return; e.stopPropagation(); pop.remove();
      ({ bulk: bulkDialog, aud: auditDialog, bg: smartRemoveBg, cal: calendarDialog, txt: textDialog, img: imageDialog, news: newsDialog, cmd: openPalette })[b.dataset.p]();
    });
  }
  new MutationObserver(ms => {
    for (const m of ms) for (const n of m.addedNodes) {
      if (n.nodeType !== 1) continue;
      if (n.classList && n.classList.contains('mku-menu')) extendMenu(n);
    }
    homeCard();
  }).observe(document.body, { childList: true });
  // ana sayfadaki "Takvim" bölümü artık özel günler takvimini açar
  document.addEventListener('click', e => { const g = e.target.closest && e.target.closest('#hSb [data-g="cal"]'); if (g) { e.preventDefault(); e.stopPropagation(); calendarDialog(); } }, true);

  /* ---------- stil ---------- */
  const st = document.createElement('style'); st.id = 'madiPlusCss'; st.textContent = `
.mpl-md{position:fixed;inset:0;z-index:9700;background:#0009;display:grid;place-items:center;padding:16px;font:13px/1.45 Inter,system-ui,sans-serif}
.mpl-mc{width:min(94vw,520px);max-height:92vh;overflow:auto;background:#0e1330;color:#e8ebff;border:1px solid #7d87ff33;border-radius:16px;box-shadow:0 24px 70px #000b}
.mpl-mc.w{width:min(96vw,760px)}.mpl-mc.cp{width:min(94vw,600px);align-self:start;margin-top:12vh}
.mpl-h{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;padding:16px 18px 10px;border-bottom:1px solid #ffffff14;position:sticky;top:0;background:#0e1330;z-index:1}
.mpl-h b{font-size:16px;display:block}.mpl-h small{display:block;color:#aab1d6;margin-top:3px}
.mpl-h button,.mpl-f button,.mpl-row button,.mpl-ops button,.mpl-it button,.mpl-day button,.mpl-file{background:#1b2150;color:#e8ebff;border:1px solid #7d87ff40;border-radius:9px;padding:7px 12px;cursor:pointer;font:inherit}
.mpl-h button{padding:4px 10px}.mpl-md button:hover:not(:disabled),.mpl-file:hover{border-color:#a5adff}.mpl-md button:disabled{opacity:.45;cursor:default}
.mpl-md .p{background:linear-gradient(135deg,#8f1860,#74134e);border-color:transparent;font-weight:600}
.mpl-b{padding:14px 18px}.mpl-f{display:flex;justify-content:flex-end;align-items:center;gap:8px;padding:12px 18px;border-top:1px solid #ffffff14;position:sticky;bottom:0;background:#0e1330}.mpl-f .mpl-hint{margin-right:auto}
.mpl-md textarea,.mpl-md select,.mpl-md input:not([type=checkbox]):not([type=radio]){width:100%;box-sizing:border-box;background:#070a1f;color:#e8ebff;border:1px solid #7d87ff33;border-radius:9px;padding:8px 10px;font:inherit}
.mpl-row{display:flex;flex-wrap:wrap;gap:8px;align-items:flex-end;margin-top:8px}.mpl-row label{flex:1;min-width:180px;color:#aab1d6;font-size:12px}.mpl-row label.mpl-file{flex:0 0 auto;min-width:0;color:#e8ebff;font-size:13px}
.mpl-hint{color:#97a0cc;font-size:12px;margin:8px 0 0}.mpl-err{color:#fda4af;margin:6px 0}.mpl-wait{color:#c7cbff}
.mpl-ops{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0}.mpl-it{background:#151b44;border:1px solid #ffffff12;border-radius:10px;padding:10px;margin-top:8px}.mpl-it p{margin:0 0 8px;white-space:pre-wrap}.mpl-it div{display:flex;gap:6px}
.mpl-img img{max-width:100%;border-radius:10px;margin-top:10px;display:block}
.mpl-gs-r{display:grid;grid-template-columns:52px 1fr;align-items:center;gap:10px;margin-top:10px}.mpl-gs-r.top{align-items:start}.mpl-gs-r>span{font-size:12px;color:#a1a1aa;font-weight:600}
.mpl-gs-r select{width:100%}
.mpl-chips{display:flex;flex-wrap:wrap;gap:6px}.mpl-chips button{display:flex;flex-direction:column;align-items:center;padding:6px 10px;border-radius:10px;border:1px solid #3f3f46;background:transparent;color:inherit;font:600 12px Inter,system-ui,sans-serif;cursor:pointer;line-height:1.15}.mpl-chips button small{font-weight:500;opacity:.6;font-size:10.5px}
.mpl-chips button.on,.mpl-sty button.on{border-color:#8f1860;background:#8f186026;color:#fff}
.mpl-sty{display:grid;grid-template-columns:repeat(auto-fill,minmax(118px,1fr));gap:6px}.mpl-sty button{display:flex;align-items:center;gap:7px;padding:7px 9px;border-radius:10px;border:1px solid #3f3f46;background:transparent;color:inherit;font:500 12px Inter,system-ui,sans-serif;cursor:pointer;text-align:left}.mpl-sty button i{font-style:normal}
.mpl-sty button:hover,.mpl-chips button:hover{border-color:#71717a}
.mpl-gs-t{margin-top:10px}.mpl-gs-t label{display:block;font-size:12px;color:#a1a1aa}.mpl-gs-t input{width:100%;margin-top:4px}
.mpl-gs-o{display:grid;grid-template-columns:1fr 1fr;gap:6px 14px;margin:12px 0 4px}.mpl-gs-o label{display:flex;gap:7px;align-items:flex-start;font-size:12.5px;cursor:pointer}.mpl-gs-o label small{display:block;color:#a1a1aa;font-size:11px}.mpl-gs-o label[hidden]{display:none}
.mpl-gs-o label>input{margin-top:3px;accent-color:#8f1860}
.mpl-gs-w{display:flex;flex-direction:column;align-items:center;gap:10px;padding:26px 0;color:#a1a1aa;font-size:12.5px;text-align:center}.mpl-gs-w span{width:28px;height:28px;border-radius:50%;border:3px solid #3f3f46;border-top-color:#8f1860;animation:mplspin .8s linear infinite}@keyframes mplspin{to{transform:rotate(360deg)}}
.mpl-gs-meta{font-size:11.5px;color:#a1a1aa;margin:8px 0}.mpl-gs-meta details{margin-top:4px}.mpl-gs-meta summary{cursor:pointer}.mpl-gs-meta p{margin:4px 0 0;font-size:11px;line-height:1.45}
.mpl-cq h6{margin:14px 0 6px;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:#a1a1aa}
.mpl-cq-h{display:flex;align-items:center;gap:14px;padding:12px;border-radius:12px;background:#ffffff08;border:1px solid #ffffff12}.mpl-cq-h p{margin:0;font-size:13.5px;line-height:1.45}
.mpl-cq-s{flex:none;width:64px;height:64px;border-radius:50%;display:grid;place-items:center;align-content:center;background:conic-gradient(var(--c,#8f1860) calc(var(--v)*1%),#27272a 0);position:relative}.mpl-cq-s::before{content:"";position:absolute;inset:6px;border-radius:50%;background:#18181b}.mpl-cq-s b,.mpl-cq-s small{position:relative;line-height:1}.mpl-cq-s b{font-size:19px}.mpl-cq-s small{font-size:10px;color:#a1a1aa}
.mpl-cq-h.ok .mpl-cq-s{--c:#22c55e}.mpl-cq-h.mid .mpl-cq-s{--c:#eab308}.mpl-cq-h.low .mpl-cq-s{--c:#ef4444}
.mpl-cq-g,.mpl-cq-i{margin:0;padding-left:0;list-style:none;display:flex;flex-direction:column;gap:6px;font-size:12.5px}.mpl-cq-g li{color:#bbf7d0}
.mpl-cq-i li{padding:8px 10px;border-radius:10px;background:#ffffff06;border:1px solid #ffffff10;line-height:1.45}.mpl-cq-i b{margin-right:4px;text-transform:capitalize}.mpl-cq-i em{display:block;font-style:normal;color:#e4e4e7;margin-top:3px}
.mpl-cq-i .pr{float:right;font-size:10.5px;padding:1px 7px;border-radius:99px;margin-left:6px}.pr.h{background:#ef444426;color:#fca5a5}.pr.m{background:#eab30826;color:#fde68a}.pr.l{background:#22c55e22;color:#bbf7d0}
@media (max-width:600px){.mpl-gs-o{grid-template-columns:1fr}.mpl-gs-r{grid-template-columns:1fr}}
.mpl-steps{margin:0;padding-left:20px}.mpl-steps li{margin-bottom:14px}.mpl-steps code,.mpl-chips code{background:#1b2150;border-radius:5px;padding:1px 5px;color:#e5a5cb}.mpl-chips{flex:1}
.mpl-tb{overflow:auto;max-height:180px;border:1px solid #ffffff14;border-radius:8px;margin-top:6px}.mpl-tb table{border-collapse:collapse;width:100%;font-size:12px}.mpl-tb th,.mpl-tb td{padding:4px 8px;border-bottom:1px solid #ffffff10;text-align:left;white-space:nowrap}.mpl-tb th{background:#151b44;position:sticky;top:0}
.mpl-cal h6{margin:14px 0 6px;color:#a5adff;font-size:11px;letter-spacing:.08em;text-transform:uppercase}.mpl-cal h6:first-child{margin-top:0}
.mpl-day{display:flex;align-items:center;gap:12px;padding:8px 10px;border-radius:10px;background:#141a42;margin-bottom:6px}.mpl-day.soon{outline:1px solid #c9a22766}
.mpl-day .dt{width:42px;text-align:center}.mpl-day .dt b{display:block;font-size:18px}.mpl-day .dt small{color:#97a0cc}.mpl-day .nm{flex:1;min-width:0}.mpl-day .nm b{display:block}.mpl-day .nm small{color:#97a0cc}.mpl-day .nm i{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:5px}
.mpl-day .ac{display:flex;gap:4px}.mpl-day .ac button{padding:5px 9px;font-size:12px}
.mpl-cp{padding:12px}.mpl-cp input{font-size:15px!important;padding:12px 14px!important}.mpl-cl{max-height:52vh;overflow:auto;margin:8px 0}.mpl-cl button{display:flex;gap:10px;width:100%;text-align:left;background:transparent;border:0;color:#e8ebff;padding:9px 10px;border-radius:9px;cursor:pointer;font:inherit}.mpl-cl button.on,.mpl-cl button:hover{background:#262d6b}.mpl-cl span{width:20px;text-align:center}.mpl-cp small{color:#7f88b8}
.mpl-mn{border-top:1px solid #ffffff18;margin-top:8px;padding-top:4px}.mpl-mn>button{display:block;width:100%;text-align:left;padding:8px 10px;border-radius:9px;border:0;background:transparent;color:#e8ebff;font-size:13px;cursor:pointer}.mpl-mn>button:hover{background:#ffffff12}.mpl-mn kbd{float:right;font-size:10px;opacity:.6}
.mpl-aib{grid-column:1/-1;background:#1d2b5a;border:1px solid #6d7dff55;color:#dfe3ff;border-radius:9px;padding:7px 10px;font-size:12px}.mpl-aib.w{background:#3b1d2a;border-color:#fb718555}
.mpl-filled{box-shadow:0 0 0 2px #22c55e88 inset!important}
.mpl-au{display:flex;gap:10px;align-items:center;padding:9px 10px;border-radius:10px;background:#141a42;margin-bottom:6px;border-left:3px solid #64748b}.mpl-au.err{border-color:#f43f5e}.mpl-au.warn{border-color:#f59e0b}.mpl-au div{flex:1;min-width:0}.mpl-au small{display:block;color:#97a0cc;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.mpl-ok{color:#86efac}
.mpl-aig{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.mpl-hc{display:flex;flex-direction:column;gap:4px}.mpl-hc>button{display:flex;gap:8px;align-items:center;text-align:left;background:transparent;border:0;border-radius:8px;padding:6px 6px;cursor:pointer;color:inherit;font:inherit}.mpl-hc>button:hover{background:#8f186014}
.mpl-hc>button b{min-width:46px;font-size:12px;color:#8f1860}.mpl-hc>button span{flex:1;font-size:13px}.mpl-hc>button em{font-style:normal;font-size:11px;opacity:.65}.mpl-hc .all{justify-content:flex-end;font-size:12px;color:#8f1860}
.mpl-hq{display:flex;gap:6px;margin-top:6px}.mpl-hq button{flex:1;border:1px solid #8f186044;background:#8f186010;border-radius:9px;padding:7px;cursor:pointer;color:inherit;font:inherit;font-size:12px}
`;
  document.head.appendChild(st);

  async function init() {
    hookAssistant(); hookAdmin();
    try { await (CL().ready || Promise.resolve()); } catch (e) { }
    for (let i = 0; i < 60 && !CL().uid; i++) await sleep(250);
    if (CL().uid) await aiLoad();
    hookAssistant(); hookAdmin(); homeCard();
  }
  window.madiPlus = { AI, aiLoad, critiqueDialog, auditDialog, auditContent, checkText, bulkDialog, calendarDialog, newsDialog, textDialog, imageDialog, smartRemoveBg, openPalette, upcoming, parseCSV, parseXLSX, fieldsIn, fillPages, sortSpeakers, makeField, runBulk };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
