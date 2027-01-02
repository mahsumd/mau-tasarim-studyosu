# client/*.js modüllerini public/index.html'in sonuna (madiKurumJs'ten sonra) ekler; yeniden çalıştırılırsa eskisini değiştirir.
import re, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
p = root / 'public' / 'index.html'; s = p.read_text(encoding='utf-8')
for sid, fn in [('madiCanvaPlus', 'canva_plus.js'), ('madiHomeV2Js', 'home_v2.js'), ('madiThemeV3Js', 'theme_v3.js'), ('madiAdminPlusJs', 'admin_plus.js'), ('madiTplProJs', 'templates_pro.js'), ('madiAiStudioJs', 'ai_design.js'), ('madiAiEditJs', 'ai_edit.js'), ('madiProToolsJs', 'pro_tools.js'), ('madiCollabJs', 'collab.js'), ('madiPolishJs', 'polish.js'), ('madiLightJs', 'theme_light.js')]:
    js = (root / 'client' / fn).read_text(encoding='utf-8')
    assert '</script' not in js
    s = re.sub(r'<script id="' + sid + r'">.*?</script>\n', '', s, flags=re.S)
    i = s.rindex('</body>'); s = s[:i] + '<script id="' + sid + '">\n' + js + '\n</script>\n' + s[i:]
p.write_text(s, encoding='utf-8'); print('ok', len(s))
