# V34.10 : « Affichage » ne contient plus que de l'affichage ; chat, PiP, volume de partage et OBS sont dans leurs panneaux.
import sys; import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from base import *
def go(pg, errs):
    ev = pg.evaluate
    res = ev("""(() => { const out = {}; document.querySelectorAll('[data-settings-section]').forEach(p => { if (!p.matches('.screen-settings')) return;
      out[p.dataset.settingsSection] = [...p.querySelectorAll('input[id], select[id], button[id], a[id]')].map(e => e.id); }); return out; })()""")
    for k in ["display", "pip", "tools", "sounds", "chat-look", "share-quality"]:
        ids = res.get(k, [])
        print(k, len(ids), [i for i in ids if not i.startswith("chat-pref-") and not i.startswith("pip-avatars")][:20])
    d = res["display"]
    for bad in ["show-chat-overlay", "show-chat-btn", "show-rail-chat", "show-pip-btn", "share-level-stabilize", "open-pip-quick", "open-shortcuts-menu", "open-obs-import"] + [i for i in d if i.startswith("pip-")]:
        assert bad not in d, bad + " encore dans Affichage"
    for good in ["show-pseudonyms", "show-speaking-outline", "show-share-borders", "show-own-share", "show-avatar-strip", "show-shares", "show-main-avatars", "share-tools-above", "local-anim-speech-off", "local-anim-idle-off", "eco-mode"]:
        assert good in d, good + " manque dans Affichage"
    assert {"show-chat-overlay", "show-chat-btn", "show-rail-chat"} <= set(res["chat-look"]), res["chat-look"]
    assert {"show-pip-btn", "pip-avatars-mode", "open-pip-quick"} <= set(res["pip"]), res["pip"]
    assert "share-level-stabilize" in res["share-quality"], res["share-quality"]
    assert {"open-shortcuts-menu", "open-obs-import", "obs-layout"} <= set(res["tools"]), res["tools"]
    dup = ev("(() => { const ids = [...document.querySelectorAll('[id]')].map(e => e.id); return ids.filter((x, i) => ids.indexOf(x) !== i); })()")
    print("ids en double:", dup); assert not dup
    print("ERRS:", [e for e in errs if "404" not in e and "501" not in e])
run(go)
