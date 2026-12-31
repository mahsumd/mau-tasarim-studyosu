#!/usr/bin/env python3
"""MAÜ kurumsal rengi (#8F1860, bordo) — arayüzdeki mor/indigo tonlarını bordo ölçeğine çevirir.
Yalnızca arayüz CSS'ine dokunur (index.html'deki <style> blokları ve client/*.js modülleri);
şablon/tasarım içeriğindeki renkler değişmez. Tekrar çalıştırılabilir (bordo tonu aralık dışında kaldığı için)."""
import re, colorsys, sys, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EXACT = {'7c3aed': '8f1860', '9333ea': '8f1860', '6d28d9': '74134e', '7e22ce': '74134e', '5b21b6': '5e0f40',
         '4f46e5': '74134e', '4338ca': '5e0f40', '6d4aff': '8f1860', '5b4bff': '74134e'}
H = 324 / 360

def conv(r, g, b):
    k = '%02x%02x%02x' % (r, g, b)
    if k in EXACT: e = EXACT[k]; return int(e[0:2], 16), int(e[2:4], 16), int(e[4:6], 16)
    h, l, s = colorsys.rgb_to_hls(r / 255, g / 255, b / 255)
    if not (236 / 360 <= h <= 292 / 360) or s < 0.35 or l < 0.12: return None
    if l < 0.40: nl = l * 0.8
    elif l <= 0.70: nl = 0.28 + (l - 0.40) * (0.22 / 0.30)
    else: nl = 0.58 + (l - 0.70) * (0.38 / 0.30)
    ns = 0.71 if nl <= 0.36 else 0.60 if nl <= 0.55 else 0.55
    rr, gg, bb = colorsys.hls_to_rgb(H, min(nl, 0.98), ns)
    return round(rr * 255), round(gg * 255), round(bb * 255)

def hexrep(m):
    v = m.group(1); a = ''
    if len(v) == 3: v = ''.join(c * 2 for c in v)
    elif len(v) == 4: a = v[3] * 2; v = ''.join(c * 2 for c in v[:3])
    elif len(v) == 8: a = v[6:]; v = v[:6]
    elif len(v) != 6: return m.group(0)
    n = conv(int(v[0:2], 16), int(v[2:4], 16), int(v[4:6], 16))
    return m.group(0) if n is None else '#%02x%02x%02x%s' % (*n, a)

RGB = re.compile(r'(rgba?)\(\s*(\d{1,3})(\s*,\s*|\s+)(\d{1,3})(\s*,\s*|\s+)(\d{1,3})')
def rgbrep(m):
    n = conv(int(m.group(2)), int(m.group(4)), int(m.group(6)))
    if n is None: return m.group(0)
    return '%s(%d%s%d%s%d' % (m.group(1), n[0], m.group(3), n[1], m.group(5), n[2])

def fix(t):
    t = re.sub(r'#([0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b', hexrep, t)
    return RGB.sub(rgbrep, t)

if __name__ == '__main__':
    p = os.path.join(ROOT, 'public/index.html'); s = open(p, encoding='utf-8').read(); n0 = s
    # tüm <style> blokları arayüz CSS'idir; şablon/tasarım renkleri JS verisinde durur ve değişmez
    s = re.sub(r'(<style[^>]*>)(.*?)(</style>)', lambda m: m.group(1) + fix(m.group(2)) + m.group(3), s, flags=re.S)
    open(p, 'w', encoding='utf-8').write(s)
    for f in ('home_v2.js', 'theme_v3.js', 'canva_plus.js'):
        q = os.path.join(ROOT, 'client', f); t = open(q, encoding='utf-8').read(); open(q, 'w', encoding='utf-8').write(fix(t))
    print('tamam', 'index değişti' if s != n0 else 'index aynı')
