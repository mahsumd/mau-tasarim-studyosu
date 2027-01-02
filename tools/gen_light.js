// Açık tema üretici: sayfanın koyu tasarım sistemindeki (theme_v3 ve diğer modüller) renk kurallarını okuyup
// her biri için "html:not(.dark)" altında açık tema karşılığını üretir → client/theme_light.css.js
// Nötr renkler açık/koyu tersine çevrilir, marka renkleri korunur, açık zemin üstünde okunmayacak açık vurgu renkleri koyulaştırılır.
// Kullanım: node tools/gen_light.js   (CSS modülleri değişince yeniden çalıştırın; sonra python3 tools/inject_plus.py)
const { chromium } = require('playwright'); const { spawn } = require('child_process'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), PORT = 3391, U = `http://127.0.0.1:${PORT}`; const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const dir = fs.mkdtempSync('/tmp/cfL-');
  const srv = spawn('node', ['--disable-warning=ExperimentalWarning', path.join(ROOT, 'tools/devshim.mjs')], { cwd: ROOT, env: { ...process.env, PORT: String(PORT), DATA_DIR: dir, ADMIN_EMAIL: 'admin@test.com', ADMIN_PASSWORD: 'Test12345!', FAKE_AI: '1' }, stdio: 'ignore' });
  for (let i = 0; i < 60; i++) { try { await fetch(U + '/api/me'); break; } catch (e) { await sleep(200); } }
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const P = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); await P.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await P.goto(U + '/'); await P.evaluate(() => { localStorage.setItem('madi_tour_v1', '1'); localStorage.setItem('madiLiteAsk', '1'); localStorage.setItem('madiLight', '0'); }); await P.reload(); await P.waitForSelector('#hv2Start'); await P.waitForTimeout(1500);
  await P.evaluate(async () => { const L = await madiTplPro.buildAll({ only: ['konf-ed-1'] }); window.__madiHome.openProject({ id: 'p_l', name: 'L', d: L[0].d }); window.__madiHome.hide(); }); await P.waitForTimeout(2000);
  // dinamik açılan pencerelerin stilleri de yüklensin
  await P.evaluate(() => { try { madiCollab.dialog(); } catch (e) { } try { madiPro.fontPairDialog(); } catch (e) { } document.querySelectorAll('.col-ov,.mpro-ov').forEach(x => x.remove()); });
  const css = await P.evaluate(() => {
    const SKIP_IDS = new Set(['tw-static', 'madiLightCss', 'mauBoot']);
    const PROPS = { color: 't', fill: 't', stroke: 't', 'caret-color': 't', 'background': 'b', 'background-color': 'b', 'background-image': 'b', 'border-color': 'l', 'border': 'l', 'border-top': 'l', 'border-bottom': 'l', 'border-left': 'l', 'border-right': 'l', 'border-top-color': 'l', 'border-bottom-color': 'l', 'border-left-color': 'l', 'border-right-color': 'l', 'outline-color': 'l', 'box-shadow': 's', 'text-decoration-color': 't' };
    const hex = h => { h = h.slice(1); if (h.length <= 4) h = [...h].map(c => c + c).join(''); const a = h.length === 8 ? parseInt(h.slice(6), 16) / 255 : 1; return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), a]; };
    const toHsl = ([r, g, b]) => { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; let h = 0, s = 0; if (mx !== mn) { const d = mx - mn; s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h /= 6; } return [h, s, l]; };
    const fromHsl = (h, s, l) => { const f = n => { const k = (n + h * 12) % 12, a = s * Math.min(l, 1 - l); return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); }; return [f(0), f(8), f(4)]; };
    const out = (rgb, a) => a >= 0.999 ? '#' + rgb.map(v => v.toString(16).padStart(2, '0')).join('') : `rgba(${rgb.join(',')},${+a.toFixed(3)})`;
    let CTX = { sel: '', bg: null };   // o an işlenen kural: seçici ve aynı kuraldaki zemin rengi (metin kararları için)
    const ACTIVE = /\.(on|active|p|go|acc|nw|sel|primary|cur)\b|\[aria-(selected|pressed|current)|:checked|\.bp\b|\.hv2-go|\.aie-f button\.p|#btnExport/;
    const map = (c, role) => {
      let r, g, bl, a;
      if (c[0] === '#') [r, g, bl, a] = hex(c); else { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return c; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); [r, g, bl] = p; a = p[3] === undefined ? 1 : p[3]; }
      const [h, s, l] = toHsl([r, g, bl]); const neutral = s < 0.14 || l < 0.09 || l > 0.9 || (s < 0.35 && l > 0.6);
      if (neutral) {
        if (a < 0.6 && l > 0.9) return out([0, 0, 0], Math.min(1, a * 0.9));   // beyaz yarı saydam çizgi/zemin → siyah yarı saydam
        if (a < 0.6 && l < 0.1) return out([0, 0, 0], a * 0.35);                 // koyu yarı saydam (gölge/perde) → hafif
        let L;
        if (role === 't') {
          const bgc = CTX.bg, bgSat = bgc && bgc.s >= 0.14 && bgc.l > 0.09 && bgc.l < 0.9, bgLight = bgc && bgc.s < 0.14 && bgc.l > 0.85;
          if (l > 0.93 && (bgSat || ACTIVE.test(CTX.sel))) return c;                 // renkli/etkin düğme üstündeki beyaz yazı beyaz kalır
          if (l <= 0.55) { if (l < 0.3 && bgLight) L = 0.96; else return c; }          // orta/koyu gri zaten açık zeminde okunur; açık çip üstündeki koyu yazı ters döner
          else L = Math.max(0.07, Math.min(0.40, 1.02 - l));
        }
        else if (role === 'l') { if (l > 0.7) return c; L = Math.max(0.80, Math.min(0.92, 1 - l)); }
        else { if (l > 0.85) return c; L = l < 0.5 ? Math.min(1, 0.955 + (0.12 - Math.min(l, 0.12)) * 0.375) : Math.max(0.1, 1 - l); }
        if (role === 'b' && l >= 0.12 && l < 0.5) L = Math.max(0.90, 1 - l * 0.55);   // koyu yüzeyler (kartlar, düğmeler) → açık gri
        return out(fromHsl(h, s * 0.6, L), a);
      }
      // renkli: metin/çizgi ve açık vurgular açık zeminde okunmaz → koyulaştır; zeminler korunur
      if (role === 't' && (CTX.bg && CTX.bg.s >= 0.14 && CTX.bg.l > 0.09 && CTX.bg.l < 0.9)) return c;   // renkli zemin üstündeki renkli yazı korunur
      if ((role === 't' && l > 0.5) || (role === 'l' && l > 0.6)) return out(fromHsl(h, Math.min(1, s * 1.05), 0.34), a);
      if (role === 'b' && l < 0.18) return out(fromHsl(h, s * 0.5, 0.95), a);   // çok koyu renkli zemin (ör. #1a0a13) → açık renkli
      return c;
    };
    const conv = (v, role) => v.replace(/#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)/g, c => map(c, role));
    const prefix = sel => sel.split(',').map(x => x.trim()).filter(Boolean).map(x => { if (/html\.dark|:not\(\.dark\)|^:root/.test(x)) return null; if (/^html\b/.test(x)) return x.replace(/^html/, 'html:not(.dark)'); return 'html:not(.dark) ' + x; }).filter(Boolean).join(',');
    const rules = [];
    const walk = (list, media) => { for (const r of list) {
      if (r.type === 4) { walk(r.cssRules, r.conditionText || r.media.mediaText); continue; }
      if (r.type !== 1) continue; const sel = prefix(r.selectorText); if (!sel) continue;
      if (/#mdAdm|\.mda-|#hAuth|\.page-bar|#pageBar|\.mpl-/.test(r.selectorText)) continue;   // yönetim konsolu ve giriş ekranı kendi temasında kalır
      const decl = []; { const bv = r.style.getPropertyValue('background-color') || r.style.getPropertyValue('background'); const m = bv && bv.match(/#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)/); let bg = null; if (m) { const c = m[0]; let rr, gg, bb, aa; if (c[0] === '#') [rr, gg, bb, aa] = hex(c); else { const q = c.match(/\(([^)]+)\)/)[1].split(/[ ,/]+/).filter(Boolean).map(Number); [rr, gg, bb] = q; aa = q[3] === undefined ? 1 : q[3]; } if (aa > 0.6) { const [hh, ss, ll] = toHsl([rr, gg, bb]); bg = { h: hh, s: ss, l: ll }; } } CTX = { sel: r.selectorText, bg }; if (bg && bg.l > 0.85 && bg.s < 0.35) continue; }   // zaten açık tema kuralı (ör. html.dark karşılığı olan eski stiller) → dokunma
      for (const [p, role] of Object.entries(PROPS)) { const v = r.style.getPropertyValue(p); if (!v || /var\(/.test(v)) continue; if (p === 'background' && !/#|rgb/.test(v)) continue; const nv = role === 's' ? v.replace(/rgba?\([^)]*\)|#[0-9a-fA-F]{3,8}\b/g, c => { const [, , , al] = c[0] === '#' ? hex(c) : [0, 0, 0, 1]; return /0,\s*0,\s*0|#000/.test(c) || c[0] === '#' && hex(c)[0] < 30 ? 'rgba(15,23,42,' + Math.min(.16, (al || .5) * .3).toFixed(2) + ')' : c; }) : conv(v, role); if (nv !== v) decl.push(p + ':' + nv + (r.style.getPropertyPriority(p) ? '!important' : '')); }
      if (decl.length) rules.push([media, sel + '{' + decl.join(';') + '}']);
    } };
    for (const sh of document.styleSheets) { const n = sh.ownerNode; if (!n || n.tagName !== 'STYLE' || SKIP_IDS.has(n.id)) continue; try { walk(sh.cssRules, null); } catch (e) { } }
    const plain = rules.filter(r => !r[0]).map(r => r[1]), med = {}; rules.filter(r => r[0]).forEach(([m, t]) => (med[m] = med[m] || []).push(t));
    return plain.join('\n') + '\n' + Object.entries(med).map(([m, L]) => `@media ${m}{\n${L.join('\n')}\n}`).join('\n');
  });
  // elle ayarlanan birkaç istisna (otomatik dönüşümün çözemediği durumlar)
  const EXTRA = `
html:not(.dark) #home .ch button.on{background:#18181b!important;border-color:#18181b!important;color:#fafafa!important}
html:not(.dark) #home .hu .av{color:#fff!important}
html:not(.dark) #home #hSt,html:not(.dark) #home #hSt *{color:#52525b!important}
html:not(.dark) .text-gray-400{color:#6b7280}
html:not(.dark) #saveStatus.pl-ok{color:#047857!important;background:rgba(16,185,129,.14)!important}
html:not(.dark) .adv-toast{background:#18181b;color:#fafafa}
html:not(.dark) #plBrand button{border-color:#0000001f}
html:not(.dark) .hv2-dp{background:#18181b!important;color:#fafafa!important}
html:not(.dark) .hv2-dp:hover{background:#8f1860!important}`;
  const js = `/* OTOMATİK ÜRETİLDİ — elle düzenlemeyin: node tools/gen_light.js
   MAU Tasarım Stüdyosu · açık tema: koyu tasarım sisteminin her renk kuralının açık karşılığı (html:not(.dark) altında). */
(function () { if (document.getElementById('madiLightCss')) return; const s = document.createElement('style'); s.id = 'madiLightCss'; s.textContent = ${JSON.stringify(css + EXTRA)}; document.head.appendChild(s); })();
`;
  fs.writeFileSync(path.join(ROOT, 'client/theme_light.js'), js);
  console.log('ok', css.split('\n').length, 'kural satırı,', Math.round(css.length / 1024), 'KB');
  await b.close(); srv.kill();
})();
