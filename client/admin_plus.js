/* ===================== MAU Tasarım Stüdyosu · Yönetim Konsolu+ =====================
   Mevcut Yönetim Konsolu'na (window.madiAdmin) dokunmadan eklenir:
   1) "Yapay Zekâ" bölümü: kullanım (kişi/gün, model, tahmini Neuron), model seçimi, günlük haklar,
      üye bazında sınır/kapatma, bağlantı testi.
   2) "Özellikler" bölümü: modülleri üyeler için aç/kapat (yöneticiler her zaman kullanır).
   3) Tasarımlar: üyenin tasarımını editörde düzenleyip SAHİBİNE kaydetme, başka üyeye devretme/kopyalama.
   4) Konsol renkleri ana temayla (siyah zemin, MAÜ bordosu) uyumlu.
   Üyeler için kapatılan özellikler arayüzde gizlenir; yapay zekâ, çeviri, yükleme ve şablon kaydetme sunucuda da engellenir.
   Kapatmak için: localStorage.madiAdminPlus = '0' */
(function () {
  'use strict';
  if (window.madiAdminPlus) return;
  try { if (localStorage.getItem('madiAdminPlus') === '0') return; } catch (e) { }
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const H = () => window.__madiHome || {};
  const api = (m, u, b) => H().api ? H().api(m, u, b) : Promise.reject(new Error('Sunucuya bağlı değil'));
  const say = m => { try { toast(m); } catch (e) { console.log(m); } };
  const $id = id => document.getElementById(id);
  const fmt = n => Number(n || 0).toLocaleString('tr-TR');
  const sv = (d, w) => `<svg viewBox="0 0 24 24" width="${w || 18}" height="${w || 18}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const IC = {
    ai: sv('<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>'),
    feat: sv('<rect x="2" y="6" width="20" height="12" rx="6"/><circle cx="16" cy="12" r="3"/>')
  };

  /* ---------------- özellik anahtarları ---------------- */
  const FEAT = [
    ['ai', 'Yapay zekâ', 'Hızlı Başlat isteğini okuma, metin geliştirme, görsel stüdyosu, tasarım değerlendirme'],
    ['translate', 'Çok dilli çeviri', '“Yeniden boyutlandır › Çok dilli afiş” ve sunucu çevirisi'],
    ['bulk', 'Toplu üretim', 'Excel/CSV listesinden sertifika, yaka kartı'],
    ['pdf', 'PDF araçları', 'PDF Araçları Studio Pro'],
    ['video', 'Video ve animasyon', 'Hareket sekmesi, GIF/MP4 dışa aktarma, Video & Animasyon'],
    ['present', 'Sunum modu', 'Tam ekran sunum'],
    ['pptx', 'PowerPoint içe aktarma', '.pptx dosyasını tasarıma çevirme'],
    ['upload', 'Görsel yükleme', 'Üyenin kendi görsel/logo yüklemesi (bulut kaydı da engellenir)'],
    ['stock', 'Stok görseller', 'Ortak görsel kütüphanesi'],
    ['tplsave', 'Kişisel şablon kaydetme', 'Tasarımı kişisel şablon olarak saklama'],
    ['team', 'Ekip çalışması', 'Ekip paylaşım ekranı']
  ];
  let FE = null, ME = null;
  async function loadMe() { try { ME = await api('GET', '/me'); FE = ME.features || null; } catch (e) { } applyFeat(); }
  function applyFeat() {
    const adm = !!(H().CL && H().CL.admin), cl = document.documentElement.classList;
    FEAT.forEach(([k]) => cl.toggle('f-off-' + k, !!(FE && FE[k] === false && !adm)));
  }
  const guard = (k, fn) => function () { if (FE && FE[k] === false && !(H().CL && H().CL.admin)) { say('Bu özellik yönetici tarafından kapatıldı'); return; } return fn.apply(this, arguments); };
  function wrapPlus() {
    const P = window.madiPlus; if (!P || P.__fe) return; P.__fe = 1;
    if (P.bulkDialog) P.bulkDialog = guard('bulk', P.bulkDialog);
    if (P.imageDialog) P.imageDialog = guard('ai', P.imageDialog);
    if (P.textDialog) P.textDialog = guard('ai', P.textDialog);
    if (P.critiqueDialog) P.critiqueDialog = guard('ai', P.critiqueDialog);
    if (typeof window.translatePosterToNewPage === 'function' && !window.translatePosterToNewPage.__fe) { const o = window.translatePosterToNewPage; window.translatePosterToNewPage = guard('translate', o); window.translatePosterToNewPage.__fe = 1; }
    if (typeof window.startPresentationMode === 'function' && !window.startPresentationMode.__fe) { const o = window.startPresentationMode; window.startPresentationMode = guard('present', o); window.startPresentationMode.__fe = 1; }
  }

  /* ---------------- Yönetim Konsolu: yeni bölümler ---------------- */
  const XS = { ai: ['Yapay Zekâ', 'Modeller, günlük haklar, kullanım ve üye bazında sınırlar · Cloudflare Workers AI', IC.ai], feat: ['Özellikler', 'Modülleri üyeler için açın veya kapatın; yöneticiler her zaman kullanır', IC.feat] };
  function hookConsole() {
    const root = $id('mdAdm'); if (!root || root.dataset.xp) return; root.dataset.xp = '1';
    const nav = root.querySelector('.mda-nav'); if (!nav) return;
    const mk = k => { const b = document.createElement('button'); b.type = 'button'; b.dataset.xsec = k; b.innerHTML = `${XS[k][2]}<span>${XS[k][0]}</span><em></em>`; return b; };
    const afterK = nav.querySelector('[data-sec="kurum"]'), afterS = nav.querySelector('[data-sec="settings"]');
    const bAi = mk('ai'), bF = mk('feat');
    if (afterK) afterK.after(bAi); else nav.appendChild(bAi);
    if (afterS) afterS.after(bF); else nav.appendChild(bF);
    root.addEventListener('click', e => {
      const x = e.target.closest('[data-xsec]'); if (x) { e.preventDefault(); e.stopPropagation(); xgo(x.dataset.xsec); return; }
      if (e.target.closest('[data-sec]')) root.querySelectorAll('[data-xsec]').forEach(b => { b.classList.remove('on'); b.removeAttribute('aria-current'); });
      if (e.target.closest('[data-act="refresh"]') && root.dataset.xcur) { e.stopPropagation(); xgo(root.dataset.xcur); }
    }, true);
    root.addEventListener('click', e => { if (e.target.closest('[data-sec]')) delete root.dataset.xcur; });
    try { const s = sessionStorage.getItem('mdaXSec'); if (s && XS[s]) xgo(s); } catch (e) { }
  }
  async function xgo(k) {
    const root = $id('mdAdm'); if (!root) return;
    root.dataset.xcur = k; try { sessionStorage.setItem('mdaXSec', k); } catch (e) { }
    root.querySelectorAll('[data-sec]').forEach(b => { b.classList.remove('on'); b.removeAttribute('aria-current'); });
    root.querySelectorAll('[data-xsec]').forEach(b => { const on = b.dataset.xsec === k; b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    root.querySelector('[data-title]').textContent = XS[k][0]; root.querySelector('[data-sub]').textContent = XS[k][1];
    const B = root.querySelector('[data-body]'); B.innerHTML = '<div class="mda-load"><span></span>Yükleniyor…</div>'; B.scrollTop = 0; B.onclick = null;
    try { await (k === 'ai' ? secAi : secFeat)(B); } catch (er) { B.innerHTML = `<div class="mda-empty err"><b>Yüklenemedi</b><p>${esc(er.message)}</p></div>`; }
  }
  const kpi = (lab, val, sub, tone) => `<div class="mda-kpi ${tone || ''}"><div class="mda-kpi-i">${IC.ai}</div><div><small>${lab}</small><b>${val}</b>${sub ? `<span>${sub}</span>` : ''}</div></div>`;
  const sw = (name, on, lab, sub) => `<label class="mda-sw"><input type="checkbox" name="${name}" ${on ? 'checked' : ''}><span class="mda-sw-t" aria-hidden="true"></span><div><b>${esc(lab)}</b><small>${esc(sub)}</small></div></label>`;

  async function secAi(B) {
    const c = await api('GET', '/admin/ai'), lim = c.freeNeurons || 10000, pct = Math.min(100, Math.round((c.today.neurons || 0) / lim * 100));
    const days = Object.keys(c.days || {}).sort().slice(-14), mx = Math.max(1, ...days.map(d => (c.days[d].t || 0) + (c.days[d].i || 0)));
    const bars = days.map(d => { const v = c.days[d], t = v.t || 0, i = v.i || 0; return `<div class="xp-bar" title="${d}: ${t} metin, ${i} görsel, ~${fmt(v.n)} Neuron"><i style="height:${Math.round(i / mx * 100)}%" class="im"></i><i style="height:${Math.round(t / mx * 100)}%"></i><small>${d.slice(8)}</small></div>`; }).join('');
    const mu = c.modelUse || {}, MN = { pro: 'FLUX.2 [dev]', hizli: 'FLUX.2 [klein]', ekonomik: 'FLUX.1 [schnell]', tipografi: 'Lucid Origin', text: 'Metin', smart: 'Akıllı istem', critique: 'Değerlendirme' };
    B.innerHTML = `${c.connected ? '' : '<div class="mda-alert warn"><div><b>Workers AI bağlı değil.</b> wrangler.jsonc içinde <code>"ai": { "binding": "AI" }</code> olmalı.</div></div>'}
      <div class="mda-kpis">${kpi('Bugün metin isteği', fmt(c.today.text), 'başlık, düzeltme, değerlendirme')}${kpi('Bugün görsel', fmt(c.today.image), 'tüm modeller')}${kpi('Tahmini Neuron', fmt(c.today.neurons) + ' / ' + fmt(lim), '%' + pct + ' · her gün 03:00 (TSİ) yenilenir', pct > 85 ? 'bad' : pct > 60 ? 'wa' : '')}${kpi('Bugün kullanan', fmt(c.active), 'kişi')}</div>
      <div class="xp-grid">
        <div class="mda-card"><div class="mda-card-h"><b>Son 14 gün</b><span><i class="xp-lg im"></i>görsel <i class="xp-lg"></i>metin</span></div><div class="xp-bars">${bars || '<p class="mda-mu">Henüz kullanım yok.</p>'}</div>
          <div class="xp-mu">${Object.entries(mu).sort((a, b) => b[1] - a[1]).map(([k, n]) => `<span>${esc(MN[k] || k)} <b>${fmt(n)}</b></span>`).join('') || ''}</div></div>
        <div class="mda-card"><div class="mda-card-h"><b>Bağlantı</b><span>${c.connected ? 'Bağlı' : 'Bağlı değil'}</span></div><p class="mda-mu">Metin: ${esc(c.models.text)}<br>Görme (değerlendirme): ${esc(c.models.vision)}<br>Çeviri: ${esc(c.models.translate)}</p><button type="button" class="mda-btn ghost" data-xt>Bağlantıyı test et</button><span class="xp-tr" data-xtr></span></div>
      </div>
      <form class="mda-card xp-form" data-xf><div class="mda-card-h"><b>Ayarlar</b><span>Yöneticilere günlük sınır uygulanmaz</span></div>
        <div class="xp-sw">${sw('on', c.on, 'Yapay zekâ açık', 'Tüm yapay zekâ işlevleri')}${sw('image', c.image, 'Görsel üretimi', 'Görsel stüdyosu (FLUX.2)')}${sw('critique', c.critique, 'Tasarım değerlendirme', 'Görme modeliyle profesyonel geri bildirim')}${sw('translate', c.translate, 'Çok dilli afiş çevirisi', 'Ayrı çeviri sunucusu yoksa Workers AI')}${sw('smart', c.smart, 'Akıllı istem', 'Türkçe tarifi sanat yönetmeni gibi İngilizce profesyonel isteme çevirir')}${sw('brand', c.brand, 'Kurum renkleri', 'Görsellere MAÜ paletini önerir')}</div>
        <h4 class="xp-h">Görsel modelleri</h4><p class="mda-mu">Ücretsiz planda Cloudflare günde 10 000 Neuron verir. Tahminler 1024×1024 görsel içindir.</p>
        <div class="xp-models">${c.catalog.map(m => `<label class="xp-m ${c.allowed.includes(m.k) ? 'on' : ''}"><input type="checkbox" name="m_${m.k}" ${c.allowed.includes(m.k) ? 'checked' : ''}><div><b>${esc(m.label)}</b><small>${esc(m.model)} · ~${fmt(m.n)} Neuron/görsel · günde ~${fmt(Math.floor(lim / m.n))}${m.refs ? ' · referans görsel' : ''}${m.text ? ' · görselde yazı' : ''}</small></div><span class="xp-def"><input type="radio" name="def" value="${m.k}" ${c.imageModel === m.k ? 'checked' : ''}> varsayılan</span></label>`).join('')}</div>
        <div class="mpl-aig xp-lims"><label class="mda-fl">Üye başına günlük metin hakkı<input type="number" name="textDay" min="0" max="1000" value="${c.textDay}"></label><label class="mda-fl">Üye başına günlük görsel hakkı<input type="number" name="imageDay" min="0" max="200" value="${c.imageDay}"></label><label class="mda-fl">Günlük yazılı tasarım (Lucid Origin) hakkı<input type="number" name="typoDay" min="0" max="200" value="${c.typoDay}"></label></div>
        <div class="mda-savebar"><span></span><button class="mda-btn" type="submit">Kaydet</button></div></form>
      <div class="mda-card"><div class="mda-card-h"><b>Bugün kullananlar ve üye sınırları</b><span>${fmt(c.top.length)} kişi</span></div>
        <div class="mda-tw"><table class="mda-t"><thead><tr><th>Üye</th><th class="r">Metin</th><th class="r">Görsel</th><th class="r">Yazılı</th><th>Özel sınır</th><th></th></tr></thead><tbody>
        ${[...c.top, ...c.overrides.filter(o => !c.top.some(t => t.id === o.id)).map(o => ({ ...o, t: 0, i: 0, it: 0, limit: o }))].map(r => { const L = r.limit; return `<tr><td><b>${esc(r.name)}</b><br><small class="mda-mu">${esc(r.email)}</small></td><td class="r">${fmt(r.t)}</td><td class="r">${fmt(r.i)}</td><td class="r">${fmt(r.it)}</td><td>${L ? (L.ban ? '<span class="mda-bd bad">Kapalı</span>' : `<span class="mda-bd v">metin ${L.t === null ? 'varsayılan' : L.t} · görsel ${L.i === null ? 'varsayılan' : L.i}</span>`) : '<span class="mda-mu">varsayılan</span>'}</td><td class="r nw"><button type="button" class="mda-btn ghost sm" data-xl="${r.id}">Sınır</button><button type="button" class="mda-btn ghost sm ${L && L.ban ? '' : 'danger'}" data-xb="${r.id}|${L && L.ban ? 0 : 1}">${L && L.ban ? 'Aç' : 'Kapat'}</button>${L ? `<button type="button" class="mda-btn ghost sm" data-xc="${r.id}">Varsayılan</button>` : ''}</td></tr>`; }).join('') || '<tr><td colspan="6"><div class="mda-empty"><b>Bugün kullanan yok</b><p>Bir üyeye özel sınır vermek için Üyeler bölümünden kişiyi bulun ya da kullanım başladıktan sonra buradan ayarlayın.</p></div></td></tr>'}
        </tbody></table></div></div>`;
    const f = B.querySelector('[data-xf]');
    f.addEventListener('change', e => { const l = e.target.closest('.xp-m'); if (l && e.target.type === 'checkbox') l.classList.toggle('on', e.target.checked); });
    f.onsubmit = async e => {
      e.preventDefault();
      const models = c.catalog.map(m => m.k).filter(k => f['m_' + k].checked), def = (f.querySelector('[name=def]:checked') || {}).value;
      if (!models.length) { say('En az bir görsel modeli seçin'); return; }
      try { await api('PUT', '/admin/ai', { on: f.on.checked, image: f.image.checked, critique: f.critique.checked, translate: f.translate.checked, smart: f.smart.checked, brand: f.brand.checked, models, imageModel: models.includes(def) ? def : models[0], textDay: +f.textDay.value, imageDay: +f.imageDay.value, typoDay: +f.typoDay.value }); say('Yapay zekâ ayarları kaydedildi'); try { window.madiPlus && window.madiPlus.aiLoad(); } catch (x) { } xgo('ai'); } catch (x) { say(x.message); }
    };
    B.onclick = async e => {
      const g = s => e.target.closest(s); let x;
      try {
        if ((x = g('[data-xt]'))) { const o = B.querySelector('[data-xtr]'); o.textContent = 'Deneniyor…'; const r = await api('POST', '/admin/ai/test', {}); o.textContent = r.ok ? `✓ Yanıt ${r.ms} ms (${r.reply || 'tamam'})` : '✗ ' + r.error; o.className = 'xp-tr ' + (r.ok ? 'ok' : 'bad'); return; }
        if ((x = g('[data-xl]'))) {
          const id = x.dataset.xl, cur = (c.overrides.find(o => o.id === id) || {});
          const v = await ask('Üyeye özel günlük hak', `<label class="mda-fl">Metin hakkı (boş = varsayılan ${c.textDay})<input data-a value="${cur.t ?? ''}" inputmode="numeric"></label><label class="mda-fl">Görsel hakkı (boş = varsayılan ${c.imageDay})<input data-b value="${cur.i ?? ''}" inputmode="numeric"></label>`);
          if (!v) return; await api('PUT', '/admin/ai', { user: { id, t: v.a, i: v.b, ban: !!cur.ban } }); say('Üye sınırı kaydedildi'); return xgo('ai');
        }
        if ((x = g('[data-xb]'))) { const [id, on] = x.dataset.xb.split('|'), cur = (c.overrides.find(o => o.id === id) || {}); await api('PUT', '/admin/ai', { user: { id, ban: on === '1', t: cur.t ?? '', i: cur.i ?? '' } }); say(on === '1' ? 'Üyenin yapay zekâsı kapatıldı' : 'Üyenin yapay zekâsı açıldı'); return xgo('ai'); }
        if ((x = g('[data-xc]'))) { await api('PUT', '/admin/ai', { user: { id: x.dataset.xc, clear: true } }); say('Varsayılan sınırlara döndü'); return xgo('ai'); }
      } catch (er) { say(er.message); }
    };
  }

  async function secFeat(B) {
    const s = await api('GET', '/admin/settings'), F = s.features || {};
    B.innerHTML = `<div class="mda-alert info"><div>Kapattığınız özellik <b>üyelerde gizlenir</b>; siz ve diğer yöneticiler kullanmaya devam edersiniz. Yapay zekâ, çeviri, görsel yükleme ve kişisel şablon kaydetme sunucuda da engellenir.</div></div>
      <form class="mda-card xp-form" data-ff><div class="xp-sw two">${FEAT.map(([k, n, d]) => sw(k, F[k] !== false, n, d)).join('')}</div><div class="mda-savebar"><span data-fs></span><button class="mda-btn" type="submit">Kaydet</button></div></form>`;
    const f = B.querySelector('[data-ff]');
    f.onchange = () => { const off = FEAT.filter(([k]) => !f[k].checked).length; B.querySelector('[data-fs]').textContent = off ? off + ' özellik üyelere kapalı olacak' : 'Tüm özellikler açık'; }; f.onchange();
    f.onsubmit = async e => { e.preventDefault(); const features = {}; FEAT.forEach(([k]) => { features[k] = f[k].checked; }); try { await api('PUT', '/admin/settings', { features }); FE = features; applyFeat(); say('Özellikler kaydedildi'); } catch (x) { say(x.message); } };
  }

  /* küçük form penceresi */
  function ask(title, html) {
    return new Promise(res => {
      const m = document.createElement('div'); m.className = 'xp-ask'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true');
      m.innerHTML = `<form><b>${esc(title)}</b>${html}<div><button type="button" class="mda-btn ghost" data-n>Vazgeç</button><button type="submit" class="mda-btn">Kaydet</button></div></form>`;
      ($id('mdAdm') || document.body).appendChild(m);
      const done = v => { m.remove(); res(v); };
      m.querySelector('[data-n]').onclick = () => done(null);
      m.querySelector('form').onsubmit = e => { e.preventDefault(); const o = {}; m.querySelectorAll('input,select').forEach(x => { const k = Object.keys(x.dataset)[0]; if (k) o[k] = x.type === 'checkbox' ? x.checked : x.value; }); done(o); };
      m.addEventListener('mousedown', e => { if (e.target === m) done(null); });
      setTimeout(() => { const i = m.querySelector('input,select'); i && i.focus(); }, 20);
    });
  }

  /* ---------------- Tasarımlar: düzenle → sahibine kaydet, devret ---------------- */
  function hookDesigns() {
    const root = $id('mdAdm'); if (!root) return;
    root.querySelectorAll('[data-oc]').forEach(b => {
      if (b.dataset.xd) return; b.dataset.xd = '1';
      const [uid, id, owner] = b.dataset.oc.split('|');
      const e = document.createElement('button'); e.type = 'button'; e.className = 'mda-btn sm'; e.dataset.xe = b.dataset.oc; e.textContent = 'Düzenle'; e.title = 'Editörde açar; değişiklikleri üyenin hesabına kaydedersiniz';
      const t = document.createElement('button'); t.type = 'button'; t.className = 'mda-btn ghost sm'; t.dataset.xtr = uid + '|' + id + '|' + owner; t.textContent = 'Devret'; t.title = 'Başka bir üyeye devreder ya da kopyasını verir';
      b.before(e); b.after(t);
    });
    if (!root.dataset.xdh) {
      root.dataset.xdh = '1';
      root.addEventListener('click', async ev => {
        const e = ev.target.closest('[data-xe]'), t = ev.target.closest('[data-xtr]'); if (!e && !t) return; ev.stopPropagation();
        try {
          if (e) { const [uid, id, owner] = e.dataset.xe.split('|'); await adminEdit(uid, id, owner); }
          else {
            const [uid, id, owner] = t.dataset.xtr.split('|'), us = (await api('GET', '/admin/users')).filter(x => x.id !== uid);
            const v = await ask('Tasarımı devret', `<p class="mda-mu">${esc(owner)} adlı üyenin tasarımı</p><label class="mda-fl">Yeni sahip<select data-to>${us.map(x => `<option value="${x.id}">${esc(x.name)} · ${esc(x.email)}</option>`).join('')}</select></label><label class="xp-ck"><input type="checkbox" data-cp> Yalnızca kopyasını ver (asıl sahibinde de kalsın)</label>`);
            if (!v || !v.to) return; await api('POST', `/admin/users/${uid}/items/p/${encodeURIComponent(id)}/transfer`, { to: v.to, copy: !!v.cp }); say(v.cp ? 'Kopyası verildi' : 'Tasarım devredildi');
            const rf = $id('mdAdm') && $id('mdAdm').querySelector('[data-act="refresh"]'); rf && rf.click();
          }
        } catch (er) { say(er.message); }
      }, true);
    }
  }
  const AE = 'madiAdmEdit';
  async function adminEdit(uid, id, owner) {
    const h = H(), rec = await api('GET', '/admin/users/' + uid + '/items/p/' + encodeURIComponent(id));
    const local = { ...rec, id: 'p_adm_' + id.replace(/[^\w-]/g, '').slice(0, 40), owner: h.CL.uid, name: rec.name || 'Tasarım' }; delete local.trashed;
    await h.IDB.put(local);
    try { sessionStorage.setItem(AE, JSON.stringify({ uid, id, owner, name: rec.name || 'Tasarım', local: local.id, orig: { name: rec.name } })); } catch (e) { }
    try { window.madiAdmin.close(); } catch (e) { }
    h.hide(); h.openProject(local); bar();
  }
  function bar() {
    let st = null; try { st = JSON.parse(sessionStorage.getItem(AE) || 'null'); } catch (e) { }
    let b = $id('xpEditBar');
    if (!st || document.body.classList.contains('home-open')) { if (b) b.hidden = true; return; }
    if (!b) {
      b = document.createElement('div'); b.id = 'xpEditBar'; b.setAttribute('role', 'region'); b.setAttribute('aria-label', 'Yönetici düzenlemesi');
      b.innerHTML = `<span class="d" aria-hidden="true"></span><span data-t></span><button type="button" class="p" data-s>Sahibine kaydet</button><button type="button" data-q>Bitir</button>`;
      document.body.appendChild(b);
      b.querySelector('[data-s]').onclick = async () => {
        const s2 = JSON.parse(sessionStorage.getItem(AE) || 'null'); if (!s2) return; const btn = b.querySelector('[data-s]'); btn.disabled = true;
        try {
          let thumb = ''; try { const c = await renderPoster(170 / state.canvas.width, { keep: true }); thumb = c.toDataURL('image/jpeg', 0.7); } catch (e) { }
          const ti = $id('projectTitleInput'), name = (ti && ti.value.trim()) || s2.name;
          await api('PUT', '/admin/users/' + s2.uid + '/items/p/' + encodeURIComponent(s2.id), { id: s2.id, name, updated: Date.now(), d: captureDesign(), thumb });
          s2.saved = Date.now(); sessionStorage.setItem(AE, JSON.stringify(s2)); say('Değişiklikler ' + s2.owner + ' adlı üyenin hesabına kaydedildi'); paint();
        } catch (x) { say(x.message); }
        btn.disabled = false;
      };
      b.querySelector('[data-q]').onclick = () => { try { sessionStorage.removeItem(AE); } catch (e) { } b.remove(); };
    }
    b.hidden = false; paint();
    function paint() { const s3 = JSON.parse(sessionStorage.getItem(AE) || 'null'); if (!s3) return; b.querySelector('[data-t]').innerHTML = `Yönetici düzenlemesi · <b>${esc(s3.owner)}</b> adlı üyenin “${esc(s3.name)}” tasarımı${s3.saved ? ' · <em>kaydedildi ' + new Date(s3.saved).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }) + '</em>' : ''}`; }
  }

  /* ---------------- stil ---------------- */
  const css = document.createElement('style'); css.id = 'xpCss';
  css.textContent = `
#mdAdm.mda{--bg:#0a0a0b;--pn:#121214;--pn2:#18181b;--bd:#27272a;--tx:#fafafa;--mu:#a1a1aa;--ac:#d56eac;--ac2:#8f1860}
#mdAdm .mda-side{background:#0a0a0b}#mdAdm .mda-logo{background:#8f1860!important}
#mdAdm .mda-nav button.on{background:#ffffff0d!important;box-shadow:inset 3px 0 0 #8f1860!important}
#mdAdm .mda-nav [data-xsec]{display:flex;align-items:center;gap:10px;width:100%;padding:9px 12px;border:0;border-radius:10px;background:transparent;color:var(--mu);font:inherit;font-size:13.5px;cursor:pointer;text-align:left}
#mdAdm .mda-nav [data-xsec]:hover{background:#ffffff08;color:var(--tx)}#mdAdm .mda-nav [data-xsec].on{color:#fff}
#mdAdm .mda-btn:not(.ghost){background:#8f1860}
.xp-grid{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,1fr);gap:14px;margin:14px 0}
.xp-bars{display:flex;align-items:flex-end;gap:6px;height:130px;padding-top:8px}.xp-bar{flex:1;max-width:40px;display:flex;align-items:flex-end;justify-content:center;gap:2px;height:100%;position:relative}.xp-bar i{display:block;width:40%;min-height:1px;border-radius:3px 3px 0 0;background:#52525b}.xp-bar i.im{background:#d56eac}.xp-bar small{position:absolute;bottom:-18px;font-size:10px;color:var(--mu)}
.xp-lg{display:inline-block;width:9px;height:9px;border-radius:2px;background:#52525b;margin:0 4px 0 10px;vertical-align:-1px}.xp-lg.im{background:#d56eac}
.xp-mu{display:flex;flex-wrap:wrap;gap:6px 14px;margin-top:28px;font-size:12px;color:var(--mu)}.xp-mu b{color:var(--tx)}
.xp-tr{margin-left:10px;font-size:12.5px}.xp-tr.ok{color:#86efac}.xp-tr.bad{color:#fca5a5}
.xp-form{max-width:none!important}.xp-form .mda-savebar{position:static!important;background:transparent!important;box-shadow:none!important;border:0!important;padding:8px 0 0!important}
html.mda-open #mdiLaunchDock,html.mda-open #mdiAiLaunch{display:none!important}
#mdAdm .mda-top{background:#0a0a0b!important;border-bottom-color:#27272a!important}
.mda-card-h .xp-lg{display:inline-block!important;width:9px!important;height:9px!important;padding:0!important}.xp-sw{display:grid;grid-template-columns:1fr 1fr;gap:4px 18px}.xp-sw.two{grid-template-columns:1fr 1fr}
.xp-h{margin:18px 0 4px;font-size:13px}
.xp-models{display:grid;gap:8px;margin:10px 0 14px}.xp-m{display:flex;align-items:center;gap:12px;padding:10px 12px;border:1px solid var(--bd);border-radius:12px;cursor:pointer}.xp-m.on{border-color:#8f1860;background:#8f186014}.xp-m div{flex:1}.xp-m b{display:block;font-size:13.5px}.xp-m small{color:var(--mu);font-size:11.5px}.xp-m input{accent-color:#8f1860}.xp-def{font-size:12px;color:var(--mu);white-space:nowrap}
.xp-lims{grid-template-columns:repeat(3,minmax(0,1fr))!important}
.xp-ask{position:fixed;inset:0;z-index:9600;display:grid;place-items:center;background:#000a}.xp-ask form{width:min(420px,calc(100vw - 32px));display:flex;flex-direction:column;gap:12px;padding:18px;border-radius:16px;background:#121214;border:1px solid #27272a;color:#fafafa;font:14px Inter,system-ui,sans-serif}.xp-ask form>div{display:flex;justify-content:flex-end;gap:8px}.xp-ask select,.xp-ask input:not([type=checkbox]){width:100%}.xp-ck{display:flex;gap:8px;align-items:center;font-size:13px}
#xpEditBar{position:fixed;left:50%;top:66px;transform:translateX(-50%);z-index:60;display:flex;align-items:center;gap:10px;max-width:calc(100vw - 24px);padding:8px 8px 8px 14px;border-radius:12px;background:#18181bf2;border:1px solid #8f1860;color:#fafafa;font:500 13px Inter,system-ui,sans-serif;box-shadow:0 12px 32px #0008}
#xpEditBar[hidden]{display:none}#xpEditBar .d{width:8px;height:8px;border-radius:50%;background:#f59e0b;flex:none}#xpEditBar em{color:#86efac;font-style:normal}
#xpEditBar button{height:30px;padding:0 12px;border-radius:8px;border:1px solid #3f3f46;background:transparent;color:inherit;font:inherit;cursor:pointer;white-space:nowrap}#xpEditBar button.p{background:#8f1860;border-color:#8f1860}
@media (max-width:900px){.xp-grid,.xp-sw,.xp-sw.two{grid-template-columns:1fr}.xp-lims{grid-template-columns:1fr!important}#xpEditBar{top:auto;bottom:86px;flex-wrap:wrap}}
/* kapalı özellikler (üyeler) */
html.f-off-pdf #hSb [data-g=pdf],html.f-off-video #hSb [data-g=vid],html.f-off-video #dockNav [data-tab=motion],html.f-off-team #hSb [data-g=team],html.f-off-stock #hSb [data-g=stock],
html.f-off-present #v3Sunum,html.f-off-present #btnStartPresent,html.f-off-tplsave #tplNew,html.f-off-tplsave #v3TplTools,html.f-off-translate #v3RsM [data-r=tr],html.f-off-bulk #v3RsM [data-r=bulk],html.f-off-bulk #hv2Start [data-t=bulk],
html.f-off-ai #v3Crit,html.f-off-ai #hv2Start .hv2-ask .hv2-sp,html.f-off-ai #v3Qa [data-q=ai],html.f-off-ai #v3Qa [data-q=bg]+i,html.f-off-upload #imageUploadInput,html.f-off-upload label[for=imageUploadInput]{display:none!important}
`;
  document.head.appendChild(css);

  /* ---------------- döngü ---------------- */
  let meT = 0;
  function loop() {
    try {
      hookConsole(); hookDesigns(); wrapPlus(); bar();
      const h = H(); if (h.CL && h.CL.uid && Date.now() - meT > 60000) { meT = Date.now(); loadMe(); }
      applyFeat();
    } catch (e) { }
  }
  (function again() { setTimeout(() => { loop(); again(); }, document.hidden ? 2000 : document.body.classList.contains('lite') ? 1500 : 400); })();   // hafif modda ve sekme arka plandayken seyrek loop();
  window.madiAdminPlus = { xgo, adminEdit, FEAT, features: () => FE, loadMe, ask };
})();
