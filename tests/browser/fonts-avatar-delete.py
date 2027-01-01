import sys, json; sys.path.insert(0,"/tmp/bt")
from base import *
FONTS="window.queryLocalFonts=async()=>[{family:'Comic Neue'},{family:'Bad\"Name'},{family:'Segoe UI'},{family:'Comic Neue'}];"
def go(pg,errs):
    base_url=pg.url.split("/index.html")[0]
    pg.on("dialog",lambda d:d.accept())
    # --- polices locales (API simulée)
    pg.evaluate(FONTS)
    pg.evaluate("document.getElementById('chat-pref-load-fonts').click()"); pg.wait_for_timeout(300)
    print("options locales:", pg.evaluate("[...document.querySelectorAll('#chat-pref-font optgroup[data-local] option')].map(o=>o.value)"))
    pg.evaluate("(()=>{const s=document.getElementById('chat-pref-font');s.value='local:Comic Neue';s.dispatchEvent(new Event('change',{bubbles:true}))})()"); pg.wait_for_timeout(200)
    print("police prefs:", pg.evaluate("chatPrefs.get().font"), "| style envoyé:", pg.evaluate("chatPrefs.style()"))
    pg.fill("#name-input","Amé"); pg.fill("input[id*=join]","abc123"); pg.click("#join-btn"); pg.wait_for_timeout(1000)
    pg.fill("#chat-input","coucou"); pg.press("#chat-input","Enter"); pg.wait_for_timeout(300)
    print("font-family du message:", pg.evaluate("getComputedStyle([...document.querySelectorAll('#chat-log .chat-text')].pop()).fontFamily"))
    # --- avatars supprimés : tombstone écrit dans les métadonnées du profil
    pg.goto(base_url+"/avatar-presets.html"); pg.wait_for_timeout(1200)
    print("page:", pg.evaluate("[typeof AvatarStore, !!document.getElementById('ap-delete'), document.getElementById('ap-delete').offsetParent!==null]"))
    try:
      pg.evaluate("(async()=>{for (const n of ['A','B','C']) await AvatarStore.savePreset({id:AvatarStore.makeId(),name:'Av '+n,anim:{}});})()"); pg.wait_for_timeout(300)
    except Exception as e: print('ERR', str(e)[:300])
    pg.reload(); pg.wait_for_timeout(1200)
    ids=pg.evaluate("(async()=>{const p=await AvatarStore.listPresets();return p.map(x=>x.id)})()")
    print("presets avant:", len(ids))
    pg.evaluate("document.getElementById(\"ap-delete\").click()"); pg.wait_for_timeout(900)
    ids2=pg.evaluate("(async()=>{const p=await AvatarStore.listPresets();return p.map(x=>x.id)})()")
    meta=pg.evaluate("JSON.parse(localStorage.getItem('wrtc-profile-sync-meta-v1')||'{}')")
    print("presets après:", len(ids2), "| supprimés mémorisés:", meta.get("removedPresets"), "| id supprimé bien listé:", any(i in (meta.get("removedPresets") or []) for i in ids if i not in ids2))
    print("ERRS:", [e for e in errs if "404" not in e and "NAME_NOT" not in e])
run(go)
