#!/usr/bin/env python3
"""Büyük gömülü veri bloklarını (PowerPoint şablonlarının katman resimleri, hazır şablon görselleri) index.html'den
ayrı, içerik özetiyle sürümlenmiş ve tarayıcıda kalıcı önbelleğe alınan dosyalara taşır:
  public/data/layered.js  → window.__MAU_DATA.layered   (const LAYERED_DATA)
  public/data/refs.js     → window.__MAU_DATA.refa / .ra (const REFA, const RA)
Sayfa her girişte ~10 MB yerine ~3 MB iner; veri dosyaları bir kez iner. Davranış değişmez (aynı değişkenler, eşzamanlı yükleme).
Tekrar çalıştırmak güvenlidir: blok zaten taşınmışsa dokunmaz, yalnız sürüm etiketini günceller."""
import hashlib, json, os, re, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IDX = os.path.join(ROOT, 'public', 'index.html'); DATA = os.path.join(ROOT, 'public', 'data')
os.makedirs(DATA, exist_ok=True)
s = open(IDX, encoding='utf-8').read()

def take(name, key):
    """`const NAME = {...};` satırını bul, JSON'u döndür ve satırı window.__MAU_DATA okumasıyla değiştir."""
    global s
    m = re.search(r'^(\s*)const ' + name + r' = (\{.*\});\s*$', s, flags=re.M)
    if not m: return None
    s = s[:m.start()] + m.group(1) + 'const ' + name + ' = window.__MAU_DATA.' + key + ';   // ayrı dosyada: /data/ (tools/split_data.py)' + s[m.end():]
    return m.group(2)

lay = take('LAYERED_DATA', 'layered'); refa = take('REFA', 'refa'); ra = take('RA', 'ra')
def write(fn, body):
    p = os.path.join(DATA, fn); open(p, 'w', encoding='utf-8').write(body); return hashlib.sha256(body.encode('utf-8')).hexdigest()[:16]
if lay is not None:
    write('layered.js', '/* MAU Tasarım Stüdyosu · PowerPoint şablonlarının katmanları ve resimleri (index.html\'den ayrıldı) */\nwindow.__MAU_DATA=window.__MAU_DATA||{};window.__MAU_DATA.layered=' + lay + ';\n')
if refa is not None or ra is not None:
    write('refs.js', '/* MAU Tasarım Stüdyosu · hazır şablon görselleri (index.html\'den ayrıldı) */\nwindow.__MAU_DATA=window.__MAU_DATA||{};window.__MAU_DATA.refa=' + (refa or '{}') + ';window.__MAU_DATA.ra=' + (ra or '{}') + ';\n')

def ver(fn):
    p = os.path.join(DATA, fn); return hashlib.sha256(open(p, 'rb').read()).hexdigest()[:16] if os.path.exists(p) else None
tags = ''.join(f'<script src="/data/{fn}?v={ver(fn)}"></script>' for fn in ('layered.js', 'refs.js') if ver(fn))
mark_a, mark_b = '<!--mau-data-->', '<!--/mau-data-->'
if mark_a in s:
    s = re.sub(re.escape(mark_a) + r'.*?' + re.escape(mark_b), mark_a + tags + mark_b, s, flags=re.S)
else:
    # veriyi kullanan ilk betik bloğundan hemen önce (eşzamanlı, sıra korunur)
    i = s.index('window.__MAU_DATA.layered'); j = s.rfind('<script', 0, i)
    s = s[:j] + mark_a + tags + mark_b + '\n   ' + s[j:]
open(IDX, 'w', encoding='utf-8').write(s)
print('ok', os.path.getsize(IDX), {fn: os.path.getsize(os.path.join(DATA, fn)) for fn in ('layered.js', 'refs.js') if os.path.exists(os.path.join(DATA, fn))}, tags)
