# V34.11 : sons de salle imposés par le créateur : envoi, réception, lecture à la place des sons d'origine.
import sys; import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from base import *
def go(pg, errs):
    pg.fill("#name-input", "Nobu"); pg.fill("#join-code-input" if pg.query_selector("#join-code-input") else "input[id*=join]", "abc123")
    pg.evaluate("document.getElementById('join-btn').click()"); pg.wait_for_timeout(1500)
    ev = pg.evaluate
    ev("window.__played = []; window.Audio = function (src) { this.src = src; this.volume = 1; this.play = () => { window.__played.push([src.slice(0, 22), this.volume]); return Promise.resolve(); }; };")
    rows = ev("[...document.querySelectorAll('.room-sound-row')].map(r => [r.dataset.kind, r.querySelector('[data-act=choose]').disabled, r.querySelector('[data-act=test]').disabled])")
    print("lignes:", rows); assert len(rows) == 3 and all(not r[1] and r[2] for r in rows), rows
    # choix d'un fichier (créateur)
    pg.evaluate("document.getElementById('room-sounds-box').closest('details').open = true")
    pg.evaluate("document.querySelector('.room-sound-row[data-kind=join] [data-act=choose]').click()")
    pg.set_input_files("#room-sound-file", files=[{"name": "ding.mp3", "mimeType": "audio/mpeg", "buffer": b"ID3\x03\x00\x00\x00\x00\x00\x00" + b"\x00" * 300}])
    pg.wait_for_timeout(400)
    sent = ev("window.__sent.filter(e => e[0] === 'room-sound-set').map(e => [e[1].kind, e[1].data.slice(0, 27)])")
    print("envoyé:", sent); assert sent == [["join", "data:audio/mpeg;base64,SUQz"]], sent
    print("statut:", ev("document.getElementById('room-sounds-status').textContent"))
    # le serveur diffuse -> lecture à la place du son d'origine
    ev("window.__fire('room-sounds', {sounds: {join: 'data:audio/mpeg;base64,SUQzAAAA', leave: '', notify: 'data:audio/ogg;base64,T2dnUw=='}, by: 'Nobu', kind: 'join'})")
    pg.wait_for_timeout(200)
    st = ev("[...document.querySelectorAll('.room-sound-row')].map(r => [r.dataset.kind, r.querySelector('.room-sound-state').textContent, r.querySelector('[data-act=reset]').disabled])")
    print("états:", st); assert st == [["join", "personnalisé", False], ["leave", "d'origine", True], ["notify", "personnalisé", False]], st
    print("arrivée:", ev("playPresenceSound('join')"), "| départ (d'origine, synthèse):", ev("playPresenceSound('leave')"), "| notification:", ev("playRoomSound('notify', 40)"))
    played = ev("window.__played"); print("lu:", played)
    assert played[0][0].startswith("data:audio/mpeg") and played[1][0].startswith("data:audio/ogg") and abs(played[1][1] - 0.4) < 1e-9, played
    # refus : fichier non audio
    ev("window.__sent.length = 0")
    pg.evaluate("document.querySelector('.room-sound-row[data-kind=leave] [data-act=choose]').click()")
    pg.set_input_files("#room-sound-file", files=[{"name": "x.txt", "mimeType": "text/plain", "buffer": b"hello"}]); pg.wait_for_timeout(300)
    print("refus:", ev("document.getElementById('room-sounds-status').textContent"), "| envoyé:", ev("window.__sent.filter(e => e[0] === 'room-sound-set').length"))
    assert ev("window.__sent.filter(e => e[0] === 'room-sound-set').length") == 0
    # plus créateur : boutons de choix désactivés
    ev("window.__fire('room-owner', {id: 'autre'})"); pg.wait_for_timeout(200)
    print("non créateur, choisir désactivé:", ev("[...document.querySelectorAll('[data-act=choose]')].every(b => b.disabled)")); assert ev("[...document.querySelectorAll('[data-act=choose]')].every(b => b.disabled)")
    # profil V34.14 : le son est dans IndexedDB et dans le champ dédié « roomSounds », JAMAIS dans localStorage
    kept = ev("RoomSoundsStore.readAll()"); print("IndexedDB:", {k: v[:24] for k, v in kept.items()}); assert kept["join"].startswith("data:audio/mpeg") and kept["leave"] == ""
    big = ev("Object.entries(localStorage).filter(([k, v]) => v.length > 50000).map(([k]) => k)"); print("grosses valeurs dans localStorage:", big); assert big == []
    assert not ev("Object.keys(localStorage).some(k => k.includes('room-sounds'))"), "aucune clé de sons dans localStorage"
    payload = ev("""(async () => { const core = ProfileSync.createCore({ storage: localStorage, getAvatarStore: () => window.AvatarStore || null, getSoundStore: () => window.RoomSoundsStore, sanitizeSounds: RoomSounds.sanitize });
      const p = core.buildPayload(await core.readLocalPresets()); return { sounds: p.roomSounds, settingsHasSound: Object.keys(p.settings).some(k => k.includes('sound') && p.settings[k].length > 1000) }; })()""")
    print("champ du profil:", {k: v[:24] for k, v in payload["sounds"].items()}, "| dans settings:", payload["settingsHasSound"])
    assert payload["sounds"]["join"].startswith("data:audio/mpeg") and not payload["settingsHasSound"]
    meta_before = ev("JSON.parse(localStorage.getItem('wrtc-profile-sync-meta-v1') || '{}').updatedAt || 0"); print("date du profil:", meta_before); assert meta_before > 0
    # rechargement : le créateur réapplique son son enregistré dans la nouvelle salle
    pg.reload(); pg.wait_for_timeout(800)
    pg.fill("#name-input", "Nobu"); pg.fill("#join-code-input" if pg.query_selector("#join-code-input") else "input[id*=join]", "abc123")
    pg.evaluate("document.getElementById('join-btn').click()"); pg.wait_for_timeout(1800)
    again = ev("window.__sent.filter(e => e[0] === 'room-sound-set').map(e => e[1].kind)")
    print("réappliqué à l'entrée:", again); assert again == ["join"], again
    # « Son d'origine » : retiré partout et retenu comme suppression volontaire
    ev("window.__fire('room-sounds', {sounds: {join: 'data:audio/mpeg;base64,SUQzAAAA', leave: '', notify: ''}})"); pg.wait_for_timeout(200)
    ev("document.querySelector('.room-sound-row[data-kind=join] [data-act=reset]').click()"); pg.wait_for_timeout(600)
    print("après reset:", ev("RoomSoundsStore.readAll()"), "| supprimés:", ev("JSON.parse(localStorage.getItem('wrtc-profile-sync-meta-v1')).removedSounds"))
    assert ev("RoomSoundsStore.readAll()")["join"] == "" and ev("JSON.parse(localStorage.getItem('wrtc-profile-sync-meta-v1')).removedSounds") == ["join"]
    # restauration depuis un fichier de profil dans la VRAIE base IndexedDB
    res = ev("""(async () => { const core = ProfileSync.createCore({ storage: localStorage, getAvatarStore: () => window.AvatarStore || null, getSoundStore: () => window.RoomSoundsStore, sanitizeSounds: RoomSounds.sanitize });
      const text = JSON.stringify({ app: 'webrtc-call-profile', version: 2, updatedAt: 9, settings: {}, presets: [], presetsComplete: false, roomSounds: { join: 'data:audio/mpeg;base64,SUQzAAAA', leave: '', notify: 'data:audio/ogg;base64,T2dnUwAA' } });
      const result = await core.apply(core.parse(text), { mirror: false }); const after = await RoomSoundsStore.readAll();
      return { changed: result.soundsChanged, join: after.join.slice(0, 15), notify: after.notify.slice(0, 15) }; })()""")
    print("restauration:", res); assert res == {"changed": 2, "join": "data:audio/mpeg", "notify": "data:audio/ogg;"}, res
    print("ERRS:", [e for e in errs if "404" not in e and "501" not in e])
run(go)
