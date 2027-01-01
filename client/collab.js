/* ===================== MAU Tasarım Stüdyosu · Canlı birlikte düzenleme =====================
   Oda kodu ya da bağlantıyla aynı tasarımda aynı anda çalışma. Sunucu: Cloudflare Durable Object (CollabRoom), WebSocket.
   Eşitleme öğe düzeyindedir: her değişiklikte yalnız değişen katmanlar gönderilir; aynı katmanı iki kişi aynı anda
   değiştirirse sunucuya son ulaşan kalır ("son yazan kazanır"). Diğer kişilerin imleci ve seçtiği katman renkli görünür.
   Büyük fotoğraflar (data:) önce odaya yüklenir, katmana adresi yazılır. Kapatmak için: localStorage.madiCollab = '0' */
(function () {
  'use strict';
  if (window.madiCollab) return;
  try { if (localStorage.getItem('madiCollab') === '0') return; } catch (e) { }
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const say = (m, ms) => { try { toast(m, ms); } catch (e) { console.log(m); } };
  const HM = () => window.__madiHome || {};
  const api = (m, u, b) => HM().api ? HM().api(m, u, b) : fetch('/api' + u, { method: m, headers: { 'content-type': 'application/json', 'x-requested-with': 'studyo' }, body: b ? JSON.stringify(b) : undefined }).then(async r => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Hata ' + r.status); return j; });
  const CODE = /^[A-Z2-9]{8}$/;
  const S = { ws: null, room: null, you: null, peers: new Map(), sig: new Map(), meta: {}, order: '', up: new Map(), pend: new Map(), applying: false, retry: 0, closed: true, page: 0, timer: 0, lastCur: 0, seq: 0 };

  /* ----- katman imzası: fotoğraf verisinin tamamını karşılaştırmak yerine uzunluk + uçlar ----- */
  const srcSig = v => typeof v === 'string' && v.length > 200 ? v.length + ':' + v.slice(0, 60) + v.slice(-60) : v;
  const sigOf = e => JSON.stringify(e, (k, v) => k === 'srcOrig' ? undefined : (k === 'src' || k === 'markup') ? srcSig(v) : v);
  const markupOf = e => (typeof LAYER_STORE !== 'undefined' && LAYER_STORE[e.ref]) || e.markup || '';
  async function outEl(e) {
    const o = JSON.parse(JSON.stringify(e, (k, v) => k === 'srcOrig' ? undefined : v));
    if (o.type === 'svglayer') o.markup = markupOf(e);
    if (typeof o.src === 'string' && o.src.startsWith('data:') && o.src.length > 60000) {
      const key = srcSig(o.src); let u = S.up.get(key);
      if (!u) { u = (await api('POST', '/collab/' + S.room + '/img', { src: o.src })).url; S.up.set(key, u); }
      o.src = u; if (o.src !== e.src && !e.srcOrig) { /* yereldeki veri kalır; karşı tarafa adres gider */ }
    }
    return o;
  }
  const onPage = () => !state.pages || (state.pageIndex || 0) === S.page;
  function snapshotSigs() { S.sig = new Map(state.elements.map(e => [e.id, sigOf(e)])); S.order = state.elements.map(e => e.id).join('|'); S.meta = { bg: state.canvas.background, cw: state.canvas.width, ch: state.canvas.height, px: state.exportPx || null }; }

  /* ----- yerel değişiklikleri gönder ----- */
  function schedule() { if (!live() || S.applying) return; clearTimeout(S.timer); S.timer = setTimeout(() => flush().catch(er => say('⚠️ Ortak çalışma: ' + er.message, 5000)), 90); }
  const live = () => S.ws && S.ws.readyState === 1 && S.room;
  let flushing = false, again = false;
  async function flush() {
    if (!live() || S.applying || !onPage()) return; if (flushing) { again = true; return; } flushing = true;
    try {
      const els = [], seen = new Set();
      for (const e of state.elements) { seen.add(e.id); const g = sigOf(e); if (S.sig.get(e.id) !== g) { els.push(await outEl(e)); S.sig.set(e.id, g); } }
      const del = [...S.sig.keys()].filter(id => !seen.has(id)); del.forEach(id => S.sig.delete(id));
      const ord = state.elements.map(e => e.id).join('|'), msg = { t: 'up', id: ++S.seq, els, del };
      if (ord !== S.order) { msg.order = state.elements.map(e => e.id); S.order = ord; }
      const m = { bg: state.canvas.background, cw: state.canvas.width, ch: state.canvas.height, px: state.exportPx || null };
      if (m.bg !== S.meta.bg) msg.bg = m.bg; if (m.cw !== S.meta.cw || m.ch !== S.meta.ch) { msg.cw = m.cw; msg.ch = m.ch; msg.px = m.px; } S.meta = m;
      if (els.length || del.length || msg.order || msg.bg !== undefined || msg.cw) { els.forEach(e => S.pend.set(e.id, msg.id)); del.forEach(id => S.pend.set(id, msg.id)); S.ws.send(JSON.stringify(msg)); }
    } finally { flushing = false; if (again) { again = false; schedule(); } }
  }
  /* ----- uzaktan gelen değişikliği uygula (geçmişe yazılmaz, geri gönderilmez) ----- */
  function applyRemote(o) {
    if (!onPage()) return; S.applying = true;
    try {
      const byId = new Map(state.elements.map(e => [e.id, e]));
      // henüz sunucudan onayı gelmemiş kendi değişikliğimiz varsa, sunucuda bizimki sonra işleneceği için karşı tarafınki atlanır (herkes aynı sonuca varır)
      for (const e of o.els || []) { if (!e || !e.id || S.pend.has(e.id)) continue; if (e.type === 'svglayer' && e.markup && typeof LAYER_STORE !== 'undefined') { if (LAYER_STORE[e.ref] !== e.markup) { LAYER_STORE[e.ref] = e.markup; try { if (typeof LAYER_PROTO !== 'undefined') delete LAYER_PROTO[e.ref]; } catch (x) { } } }
        const cur = byId.get(e.id); if (cur) { Object.keys(cur).forEach(k => { if (!(k in e) && k !== 'srcOrig') delete cur[k]; }); Object.assign(cur, e); } else { state.elements.push(e); byId.set(e.id, e); } }
      if (o.del && o.del.length) { const d = new Set(o.del.filter(id => !S.pend.has(id))); state.elements = state.elements.filter(e => !d.has(e.id)); if (d.has(state.selectedId)) state.selectedId = null; }
      if (Array.isArray(o.order)) { const pos = new Map(o.order.map((id, i) => [id, i])); state.elements.sort((a, b) => (pos.has(a.id) ? pos.get(a.id) : 1e9) - (pos.has(b.id) ? pos.get(b.id) : 1e9)); }
      if (typeof o.bg === 'string') { state.canvas.background = o.bg; DOM.posterCanvas.style.background = o.bg; }
      if (+o.cw > 0) { state.canvas.width = +o.cw; state.canvas.height = +o.ch; state.exportPx = o.px || null; DOM.posterCanvas.style.width = o.cw + 'px'; DOM.posterCanvas.style.height = o.ch + 'px'; try { if (typeof fitToScreen === 'function') fitToScreen(); } catch (x) { } }
      const sel = state.selectedId; try { renderAllElements(); renderLayersList(); } catch (x) { } if (sel && state.elements.some(e => e.id === sel)) { try { selectElement(sel); } catch (x) { } }
      for (const e of state.elements) if (!S.pend.has(e.id)) S.sig.set(e.id, sigOf(e)); [...S.sig.keys()].forEach(id => { if (!state.elements.some(e => e.id === id)) S.sig.delete(id); });
      S.order = state.elements.map(e => e.id).join('|'); S.meta = { bg: state.canvas.background, cw: state.canvas.width, ch: state.canvas.height, px: state.exportPx || null }; drawPeers();
    } finally { S.applying = false; }
  }

  /* ----- bağlantı ----- */
  function connect(room, seed) {
    S.room = room; S.closed = false; S.page = state.pageIndex || 0;
    const ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/api/collab/' + room + '/ws'); S.ws = ws;
    ws.onopen = async () => { S.retry = 0; S.pend.clear(); let doc = null; if (seed) { try { doc = { elements: await Promise.all(state.elements.map(outEl)), bg: state.canvas.background, cw: state.canvas.width, ch: state.canvas.height, px: state.exportPx || null, title: DOM.projectTitleInput ? DOM.projectTitleInput.value : '' }; } catch (er) { say('⚠️ Görseller odaya yüklenemedi: ' + er.message, 6000); } }
      ws.send(JSON.stringify({ t: 'hello', doc })); ui(); };
    ws.onmessage = ev => { let o; try { o = JSON.parse(ev.data); } catch (e) { return; }
      if (o.t === 'init') { S.you = o.you; S.peers = new Map((o.peers || []).filter(p => p.peer !== o.you.peer).map(p => [p.peer, p])); if (o.doc) loadDoc(o.doc); else snapshotSigs(); ui(); if (S.onInit) { const f = S.onInit; S.onInit = null; f(); } }
      else if (o.t === 'up') applyRemote(o);
      else if (o.t === 'ack') { for (const [k, v] of S.pend) if (v <= o.id) S.pend.delete(k); }
      else if (o.t === 'join') { S.peers.set(o.peer, { peer: o.peer, name: o.name, color: o.color }); ui(); say('👥 ' + o.name + ' tasarıma katıldı', 3500); }
      else if (o.t === 'leave') { const p = S.peers.get(o.peer); S.peers.delete(o.peer); ui(); drawPeers(); if (p) say(p.name + ' ayrıldı', 2500); }
      else if (o.t === 'cur') { const p = S.peers.get(o.from); if (p) { p.x = o.x; p.y = o.y; p.sel = o.sel; p.ts = Date.now(); drawPeers(); } } };
    ws.onclose = ev => { if (S.ws !== ws) return; S.ws = null; ui();
      if (S.closed) return; if (ev.code === 4403 || S.retry > 8) { say('Ortak çalışma bağlantısı kesildi', 5000); leave(); return; }
      const d = Math.min(15000, 800 * 2 ** S.retry++); say('Bağlantı koptu, yeniden bağlanılıyor…', 2500); setTimeout(() => { if (!S.closed) connect(S.room, false); }, d); };
    ws.onerror = () => { };
  }
  function loadDoc(d) {
    S.applying = true;
    try {
      (d.elements || []).forEach(e => { if (e.type === 'svglayer' && e.markup && typeof LAYER_STORE !== 'undefined') LAYER_STORE[e.ref] = e.markup; });
      restoreSnapshot(JSON.stringify({ background: d.bg || state.canvas.background, elements: d.elements || [], cw: d.cw || state.canvas.width, ch: d.ch || state.canvas.height, px: d.px || null }));
      try { if (typeof fitToScreen === 'function') fitToScreen(); } catch (x) { } try { recordState(); } catch (x) { }
      snapshotSigs();
    } finally { S.applying = false; }
  }
  function leave() { S.closed = true; const w = S.ws; S.ws = null; try { w && w.close(1000); } catch (e) { } S.room = null; S.peers.clear(); drawPeers(); ui(); try { const u = new URL(location.href); if (u.searchParams.has('ortak')) { u.searchParams.delete('ortak'); history.replaceState(null, '', u); } } catch (e) { } }
  async function start() {
    if (live()) return dialog(); const r = await api('POST', '/collab');
    connect(r.room, true); try { const u = new URL(location.href); u.searchParams.set('ortak', r.room); history.replaceState(null, '', u); } catch (e) { }
    return r.room;
  }
  function join(code) {
    code = String(code || '').toUpperCase().replace(/[^A-Z2-9]/g, ''); if (!CODE.test(code)) { say('Oda kodu 8 karakter olmalı'); return Promise.resolve(false); }
    if (live() && S.room === code) return Promise.resolve(true); if (S.room) leave();
    return new Promise(res => {
      const go = () => { S.onInit = () => { say('✓ Ortak tasarıma katıldınız — değişiklikler herkese anında yansır', 5000); res(true); }; connect(code, false); };
      if (document.body.classList.contains('home-open') && HM().openProject) { HM().openProject({ id: 'p_ortak_' + code.toLowerCase(), name: 'Ortak tasarım ' + code, d: { cw: 1080, ch: 1350, bg: '#ffffff', px: null, els: [], title: 'Ortak tasarım ' + code } }); try { HM().hide(); } catch (e) { } setTimeout(go, 700); }
      else go();
    });
  }

  /* ----- sarmalayıcılar: her kaydedilen adım eşitlenir ----- */
  function wrap(name, after) { const f = window[name]; if (typeof f !== 'function' || f.__col) return false; const g = function () { const r = f.apply(this, arguments); try { after(); } catch (e) { } return r; }; g.__col = true; window[name] = g; return true; }
  function hook() { const a = wrap('recordState', schedule), b = wrap('undo', schedule), c = wrap('redo', schedule); return a || b || c || (window.recordState && window.recordState.__col); }
  if (!hook()) { let n = 0; const t = setInterval(() => { if (hook() || ++n > 80) clearInterval(t); }, 250); }
  // güvenlik ağı: kayıt adımı atlayan değişiklikler (sürükleme sonu vb.) de kısa sürede eşitlenir
  setInterval(() => { if (!live() || S.applying || !onPage()) return; const dirty = state.elements.length !== S.sig.size || state.elements.some(e => S.sig.get(e.id) !== sigOf(e)) || state.canvas.background !== S.meta.bg; if (dirty) schedule(); }, 900);
  setInterval(() => { if (live()) S.ws.send('{"t":"ping"}'); }, 25000);

  /* ----- imleç ve seçim ----- */
  function canvasRect() { const c = DOM && DOM.posterCanvas; return c ? c.getBoundingClientRect() : null; }
  document.addEventListener('pointermove', ev => {
    if (!live() || Date.now() - S.lastCur < 60) return; const r = canvasRect(); if (!r || !r.width) return;
    const x = (ev.clientX - r.left) / r.width * state.canvas.width, y = (ev.clientY - r.top) / r.height * state.canvas.height;
    if (x < -40 || y < -40 || x > state.canvas.width + 40 || y > state.canvas.height + 40) return; S.lastCur = Date.now();
    S.ws.send(JSON.stringify({ t: 'cur', x: Math.round(x), y: Math.round(y), sel: state.selectedId || null }));
  }, { passive: true });
  let layer = null;
  function drawPeers() {
    if (!layer) { layer = document.createElement('div'); layer.id = 'colLayer'; document.body.appendChild(layer); }
    const r = canvasRect(), on = live() && r && r.width && !document.body.classList.contains('home-open') && onPage();
    if (!on || !S.peers.size) { layer.innerHTML = ''; return; }
    const k = r.width / state.canvas.width; let h = '';
    for (const p of S.peers.values()) {
      if (p.sel) { const e = state.elements.find(x => x.id === p.sel); if (e) h += `<div class="col-sel" style="left:${r.left + (e.x - e.width / 2) * k}px;top:${r.top + (e.y - e.height / 2) * k}px;width:${e.width * k}px;height:${e.height * k}px;border-color:${p.color};transform:rotate(${e.rotation || 0}deg)"><i style="background:${p.color}">${esc(p.name)}</i></div>`; }
      if (p.ts && Date.now() - p.ts < 30000) h += `<div class="col-cur" style="left:${r.left + p.x * k}px;top:${r.top + p.y * k}px"><svg width="18" height="18" viewBox="0 0 18 18"><path d="M2 2l5.5 13 2-5.5L15 7.5z" fill="${p.color}" stroke="#fff" stroke-width="1.3"/></svg><b style="background:${p.color}">${esc(p.name)}</b></div>`;
    }
    layer.innerHTML = h;
  }
  addEventListener('resize', drawPeers); document.addEventListener('scroll', drawPeers, true); setInterval(() => { if (S.peers.size) drawPeers(); }, 1500);

  /* ----- arayüz ----- */
  let uiTry = 0;
  const ini = n => String(n || '?').split(/\s+/).map(w => w[0] || '').join('').slice(0, 2).toLocaleUpperCase('tr-TR');
  function ui() {
    let b = document.getElementById('colBtn');
    if (!b) { let ref = document.getElementById('v3Rs'); if (!ref) { if (++uiTry < 25) return false; const x = document.getElementById('btnExportMenu'); ref = x && (x.parentElement.querySelector('#btnExportMenu') === x && x.parentElement.children.length > 1 ? x.parentElement : x); } if (!ref) return false;
      b = document.createElement('button'); b.id = 'colBtn'; b.type = 'button'; b.title = 'Canlı birlikte düzenle';
      b.addEventListener('click', e => { e.stopPropagation(); dialog(); }); ref.parentNode.insertBefore(b, ref); }
    const L = live(), P = [...S.peers.values()];
    b.classList.toggle('on', !!S.room); b.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="9" cy="8" r="3.2"/><path d="M3 19c.6-3.4 3-5 6-5s5.4 1.6 6 5"/><circle cx="17" cy="9" r="2.5"/><path d="M16.5 14c2.4.2 4 1.6 4.5 4.5"/></svg><span>${S.room ? (L ? 'Canlı' : 'Bağlanıyor…') : 'Birlikte'}</span>${P.length ? `<em class="col-av">${P.slice(0, 4).map(p => `<i style="background:${p.color}" title="${esc(p.name)}">${esc(ini(p.name))}</i>`).join('')}${P.length > 4 ? `<i>+${P.length - 4}</i>` : ''}</em>` : ''}`;
    return true;
  }
  if (!ui()) { let n = 0; const t = setInterval(() => { if (ui() || ++n > 80) clearInterval(t); }, 300); }
  function dialog() {
    const old = document.querySelector('.col-ov'); if (old) old.remove();
    const el = document.createElement('div'); el.className = 'col-ov'; const link = S.room ? location.origin + '/?ortak=' + S.room : '';
    const P = [...S.peers.values()];
    el.innerHTML = `<div class="col-m" role="dialog" aria-modal="true" aria-label="Canlı birlikte düzenle"><button type="button" class="col-x" aria-label="Kapat">✕</button><h3>👥 Canlı birlikte düzenle</h3>
      ${S.room ? `<p class="col-d">Bu bağlantıyı ya da kodu paylaşın. Kurum hesabıyla giriş yapan herkes aynı tasarımda sizinle birlikte çalışır; değişiklikler anında herkese yansır.</p>
        <div class="col-code"><b data-code>${esc(S.room)}</b><button type="button" data-cp>Bağlantıyı kopyala</button></div><input class="col-in" readonly value="${esc(link)}" data-link>
        <div class="col-pp"><span style="background:${S.you ? S.you.color : '#8f1860'}">${esc(ini(S.you && S.you.name))}</span> Siz${P.map(p => `<span style="background:${p.color}">${esc(ini(p.name))}</span> ${esc(p.name)}`).join('')}</div>
        <p class="col-n">Aynı katmanı iki kişi aynı anda değiştirirse son kaydedilen geçerli olur. Geri al (Ctrl+Z) tuvalin önceki hâline döner; başkalarının o arada yaptığı değişiklikleri de geri alabilir. ${state.pages && state.pages.length > 1 ? 'Çok sayfalı tasarımlarda yalnız oturumu başlattığınız sayfa eşitlenir.' : ''}</p>
        <div class="col-f"><button type="button" data-leave>Oturumdan ayrıl</button><button type="button" class="p" data-close>Tamam</button></div>`
      : `<p class="col-d">Açık tasarımı bir oturuma dönüştürün ya da bir arkadaşınızın oda koduyla onun tasarımına katılın.</p>
        <button type="button" class="col-big" data-start><b>Oturum başlat</b><small>Bu tasarım için paylaşılabilir bir bağlantı ve kod oluşur</small></button>
        <label class="col-l">Oda koduyla katıl<div><input class="col-in" data-jc maxlength="9" placeholder="örn. K7M2QX9A" autocomplete="off" spellcheck="false"><button type="button" class="p" data-join>Katıl</button></div></label>
        <p class="col-n">Katıldığınızda açık tasarımınızın yerine ortak tasarım gelir; kendi tasarımınız kayıtlı projelerinizde kalır.</p>`}</div>`;
    document.body.appendChild(el);
    const close = () => { el.remove(); document.removeEventListener('keydown', kd, true); }, kd = ev => { if (ev.key === 'Escape') { ev.stopPropagation(); close(); } };
    document.addEventListener('keydown', kd, true); el.addEventListener('mousedown', ev => { if (ev.target === el) close(); });
    el.addEventListener('click', async ev => {
      const t = ev.target.closest('button'); if (!t) return;
      if (t.classList.contains('col-x') || t.hasAttribute('data-close')) return close();
      if (t.hasAttribute('data-cp')) { const v = el.querySelector('[data-link]').value; try { await navigator.clipboard.writeText(v); say('Bağlantı kopyalandı'); } catch (e) { el.querySelector('[data-link]').select(); document.execCommand('copy'); say('Bağlantı kopyalandı'); } return; }
      if (t.hasAttribute('data-leave')) { leave(); close(); say('Ortak oturumdan ayrıldınız; tasarım sizde kalır'); return; }
      if (t.hasAttribute('data-start')) { t.disabled = true; try { await start(); close(); setTimeout(dialog, 500); } catch (e) { say('⚠️ ' + e.message, 5000); t.disabled = false; } return; }
      if (t.hasAttribute('data-join')) { const ok = await join(el.querySelector('[data-jc]').value); if (ok !== false) close(); }
    });
    const jc = el.querySelector('[data-jc]'); if (jc) { jc.addEventListener('keydown', e => { if (e.key === 'Enter') el.querySelector('[data-join]').click(); }); setTimeout(() => jc.focus(), 50); }
  }
  // bağlantıyla gelindiyse (/?ortak=KOD) giriş yapılmışsa otomatik katıl
  (function auto() { let code = ''; try { code = (new URL(location.href).searchParams.get('ortak') || '').toUpperCase(); } catch (e) { } if (!CODE.test(code)) return;
    let n = 0; const t = setInterval(async () => { n++; if (n > 120) return clearInterval(t); if (!HM().openProject || typeof restoreSnapshot !== 'function') return;
      try { const me = await fetch('/api/me').then(r => r.json()); if (!me.user) { if (n > 20) { clearInterval(t); say('Ortak tasarıma katılmak için önce giriş yapın', 6000); } return; } } catch (e) { return; }
      clearInterval(t); join(code); }, 500); })();

  const css = document.createElement('style'); css.id = 'madiCollabCss';
  css.textContent = `#colBtn{display:inline-flex;align-items:center;gap:6px;height:34px;padding:0 11px;margin-right:6px;border-radius:9px;border:1px solid #27272a;background:transparent;color:inherit;font:600 12.5px Inter,system-ui,sans-serif;cursor:pointer;white-space:nowrap}
#colBtn:hover{background:#ffffff14}html:not(.dark) #colBtn{border-color:#e4e4e7;color:#18181b}html:not(.dark) #colBtn:hover{background:#f4f4f5}html:not(.dark) #colBtn.on{border-color:#16a34a;color:#15803d}#colBtn.on{border-color:#16a34a;color:#4ade80}#colBtn .col-av{display:inline-flex;margin-left:2px}#colBtn .col-av i{width:20px;height:20px;border-radius:50%;margin-left:-5px;border:2px solid #0c0c0f;display:grid;place-items:center;font:700 9px Inter,sans-serif;color:#fff;font-style:normal;background:#52525b}
.col-ov{position:fixed;inset:0;z-index:9700;display:grid;place-items:center;background:#000a;backdrop-filter:blur(3px)}
.col-m{position:relative;width:min(480px,calc(100vw - 24px));padding:20px;border-radius:16px;background:#121214;border:1px solid #27272a;color:#fafafa;font:13.5px Inter,system-ui,sans-serif}.col-m h3{margin:0 0 6px;font-size:17px}
.col-x{position:absolute;right:12px;top:12px;width:32px;height:32px;border-radius:9px;border:1px solid #3f3f46;background:#18181b;color:#fafafa;cursor:pointer}
.col-d{margin:0 0 14px;color:#a1a1aa;font-size:12.5px;line-height:1.5}.col-n{margin:12px 0 0;color:#71717a;font-size:11.5px;line-height:1.5}
.col-code{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 14px;border-radius:12px;background:#0a0a0b;border:1px dashed #8f1860;margin-bottom:8px}.col-code b{font:800 24px/1 ui-monospace,Menlo,monospace;letter-spacing:.18em;color:#f0abfc}
.col-m button{height:34px;padding:0 14px;border-radius:9px;border:1px solid #3f3f46;background:#18181b;color:#fafafa;font:600 12.5px Inter,system-ui,sans-serif;cursor:pointer}.col-m button.p{background:#8f1860;border-color:#8f1860}.col-m button:disabled{opacity:.6}
.col-in{width:100%;height:36px;border-radius:9px;border:1px solid #3f3f46;background:#0f0f11;color:#fafafa;padding:0 10px;font:13px Inter,system-ui,sans-serif;box-sizing:border-box}
.col-pp{display:flex;flex-wrap:wrap;align-items:center;gap:6px 8px;margin-top:12px;font-size:12px;color:#d4d4d8}.col-pp span{width:22px;height:22px;border-radius:50%;display:inline-grid;place-items:center;font:700 9.5px Inter,sans-serif;color:#fff}
.col-f{display:flex;justify-content:flex-end;gap:8px;margin-top:14px}
.col-big{display:flex!important;flex-direction:column;align-items:flex-start;gap:3px;width:100%;height:auto!important;padding:14px!important;text-align:left;border-color:#8f1860!important;background:#8f186022!important;margin-bottom:14px}.col-big small{color:#d4d4d8;font-weight:500}
.col-l{display:flex;flex-direction:column;gap:6px;font-size:12px;color:#a1a1aa}.col-l div{display:flex;gap:8px}.col-l .col-in{text-transform:uppercase;letter-spacing:.12em;font-family:ui-monospace,Menlo,monospace}
#colLayer{position:fixed;inset:0;pointer-events:none;z-index:60}.col-cur{position:fixed;transition:left .08s linear,top .08s linear}.col-cur svg{display:block}.col-cur b{position:absolute;left:14px;top:14px;padding:2px 7px;border-radius:7px;color:#fff;font:600 11px Inter,sans-serif;white-space:nowrap}
.col-sel{position:fixed;border:2px solid;border-radius:3px;box-sizing:border-box;transform-origin:center}.col-sel i{position:absolute;left:-2px;top:-19px;padding:1px 6px;border-radius:5px 5px 5px 0;color:#fff;font:600 10.5px Inter,sans-serif;font-style:normal;white-space:nowrap}
@media (max-width:700px){#colBtn span{display:none}}`;
  document.head.appendChild(css);
  window.madiCollab = { start, join, leave, dialog, flush, get room() { return S.room; }, get live() { return !!live(); }, get peers() { return [...S.peers.values()]; }, _S: S };
})();
