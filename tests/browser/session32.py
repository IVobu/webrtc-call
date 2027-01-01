# Session 32 : mute casque / partages séparés, emote par défaut locale, barre téléphone, emote comme avatar.
import base64, struct, zlib
from base import *

def png_1x1():
    def chunk(t, d): return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xffffffff)
    raw = b"\x00\xff\x00\x00\xff"
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", 1, 1, 8, 6, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b"")

EMOTE = "https://cdn.7tv.app/emote/01ABCDEFGHJKMNPQRSTVWXYZ12/2x.webp"
results = []
def check(name, ok, extra=""):
    results.append(ok); print(("OK   " if ok else "FAIL ") + name + (" -> " + str(extra) if extra != "" else ""))

def go(pg, errs):
    png = png_1x1()
    pg.route("https://cdn.7tv.app/**", lambda r: r.fulfill(body=png, content_type="image/png", headers={"access-control-allow-origin": "*"}))
    pg.fill("#name-input", "Nobu")
    pg.fill("#join-code-input" if pg.query_selector("#join-code-input") else "input[id*=join]", "abc123")
    pg.click("#join-btn"); pg.wait_for_timeout(1500)

    # 1. emote par défaut visible pour soi (et non le texte « Avatar »)
    txt = pg.evaluate("document.getElementById('local-avatar-fallback').textContent")
    flag = pg.evaluate("document.getElementById('local-avatar-fallback').dataset.defaultAvatar")
    check("avatar local par défaut = emote (pas « Avatar »)", txt != "Avatar" and flag == "true", txt)
    expected = pg.evaluate("getDefaultAvatar('Nobu').emoji")
    check("même emote que celle vue par les autres (graine = pseudo)", txt == expected, expected)

    # 2. casque et partages indépendants
    r = pg.evaluate("""() => {
      const voice = document.createElement('audio'); remoteAudio.set('p1', voice);
      const share = document.createElement('audio'); shareAudioEls.add(share); remoteShareAudio.set('p1', new Map([[0, { audio: share }]]));
      const out = {};
      setDeafened(true);  out.casque = [voice.muted, share.muted];
      setDeafened(false); out.rien = [voice.muted, share.muted];
      setSharesMuted(true); out.partages = [voice.muted, share.muted];
      setDeafened(true);  out.les2 = [voice.muted, share.muted];
      setSharesMuted(false); out.casqueSeul = [voice.muted, share.muted];
      setDeafened(false); out.fin = [voice.muted, share.muted];
      out.badge = deafened;
      return out; }""")
    check("casque : voix coupées, partages audibles", r["casque"] == [True, False], r["casque"])
    check("aucun : tout audible", r["rien"] == [False, False], r["rien"])
    check("partages coupés : voix audibles", r["partages"] == [False, True], r["partages"])
    check("les deux : tout coupé", r["les2"] == [True, True], r["les2"])
    check("partages réactivés, casque gardé", r["casqueSeul"] == [True, False], r["casqueSeul"])
    check("retour à la normale", r["fin"] == [False, False], r["fin"])
    pg.evaluate("document.getElementById('shares-btn').click()")
    check("bouton partages : état danger + aria", pg.evaluate("sharesMuted") is True and "danger" in pg.get_attribute("#shares-btn", "class") and pg.get_attribute("#shares-btn", "aria-pressed") == "true")
    pg.evaluate("document.getElementById('shares-btn').click()")

    # 3. emote comme avatar (même chemin qu'un fichier importé)
    pg.evaluate("localStorage.setItem('webrtc-call-emotes-v1', JSON.stringify({mine:['%s'], recent:[]}))" % EMOTE)
    pg.evaluate("document.getElementById('call-avatar-idle-emote').click()")
    pg.wait_for_selector(".ea-cell", timeout=3000)
    check("sélecteur d'emote ouvert avec la bibliothèque", pg.evaluate("document.querySelectorAll('.ea-cell').length") == 1)
    pg.click(".ea-cell"); pg.wait_for_timeout(1500)
    idle = pg.evaluate("localAvatarProfile.idle")
    check("l'emote est devenue l'image de repos de l'avatar", isinstance(idle, str) and idle.startswith("data:image/"), (idle or "")[:30])
    shown = pg.evaluate("!document.getElementById('local-avatar').classList.contains('hidden')")
    check("l'avatar local affiche cette image", shown)
    pg.evaluate("document.getElementById('call-avatar-talking-emote').click()")
    pg.wait_for_selector(".ea-cell", timeout=3000)
    pg.fill(".ea-add input", "7tv:01ABCDEFGHJKMNPQRSTVWXYZ12"); pg.press(".ea-add input", "Enter"); pg.wait_for_timeout(1500)
    check("emote collée par ID → image « parle »", (pg.evaluate("localAvatarProfile.talking") or "").startswith("data:image/"))

def mobile(pg, errs):
    pg.set_viewport_size({"width": 390, "height": 844})
    pg.fill("#name-input", "Nobu")
    pg.fill("#join-code-input" if pg.query_selector("#join-code-input") else "input[id*=join]", "abc123")
    pg.evaluate("document.getElementById('join-btn').click()"); pg.wait_for_timeout(1500)
    check("mobile : classe is-phone", pg.evaluate("document.body.classList.contains('is-phone')"))
    check("mobile : barre du bas visible", pg.is_visible("#mobile-bar"))
    check("mobile : volet latéral fermé", not pg.is_visible("#call-rail"))
    box = pg.evaluate("(() => { const r = document.getElementById('mobile-bar').getBoundingClientRect(); return [r.bottom, innerHeight]; })()")
    check("mobile : barre collée en bas", abs(box[0] - box[1]) < 2, box)
    check("mobile : pas de défilement horizontal", pg.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"))
    pg.evaluate("document.getElementById('mobile-menu-btn').click()"); pg.wait_for_timeout(300)
    check("mobile : le bouton menu ouvre le volet", pg.is_visible("#call-rail") and pg.get_attribute("#mobile-menu-btn", "aria-expanded") == "true")
    pg.evaluate("document.getElementById('mobile-menu-btn').click()"); pg.wait_for_timeout(300)
    pg.evaluate("document.getElementById('mobile-mic-btn').click()"); pg.wait_for_timeout(200)
    check("mobile : micro coupé depuis la barre (et miroir de l'état)", pg.evaluate("micEnabled") is False and "danger" in pg.get_attribute("#mobile-mic-btn", "class"))
    pg.evaluate("document.getElementById('mobile-shares-btn').click()"); pg.wait_for_timeout(200)
    check("mobile : partages coupés depuis la barre", pg.evaluate("sharesMuted") is True and pg.evaluate("deafened") is False)
    check("mobile : capture d'écran masquée si non supportée", pg.evaluate("document.body.classList.contains('no-display-capture') === !(navigator.mediaDevices && typeof navigator.mediaDevices.getDisplayMedia === 'function')"))
    check("mobile : Media Session / hook présents", pg.evaluate("typeof window.CallBackground.recoverMic") == "function")
    pg.wait_for_timeout(1800)
    check("mobile : session de fond démarrée (Wake Lock / micro)", pg.evaluate("window.CallBackground.inCall()") is True)

import sys
run(go)
run(mobile)
print("RESULT:", sum(results), "/", len(results))
sys.exit(0 if all(results) else 1)
