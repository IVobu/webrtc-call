import sys, json; sys.path.insert(0,"/tmp/bt"); from base import *
def go(pg,errs):
    reqs=[]
    def gif(route):
        reqs.append(route.request.url)
        q=route.request.url.split("q=")[-1]
        route.fulfill(content_type="application/json",body=json.dumps({"success":True,"gifs":[{"id":"g%d"%i,"title":"t","preview":"data:image/gif;base64,R0lGODlhAQABAAAAACw=","previewLarge":"data:image/gif;base64,R0lGODlhAQABAAAAACw=","url":"https://media.giphy.com/media/%s%d/giphy.gif"%(q,i)} for i in range(3)]}))
    pg.route("**/api/gifs/**",gif)
    pg.fill("#name-input","Amé"); pg.fill("input[id*=join]","abc123"); pg.click("#join-btn"); pg.wait_for_timeout(1200)
    # --- réglages par défaut
    print("qualité partage défaut:", pg.evaluate("[document.getElementById('screen-resolution').value,document.getElementById('screen-frame-rate').value]"))
    print("anim défauts:", pg.evaluate("(()=>{const n=AvatarAnim.normalize({});return [n.spring,n.springMode,n.springOn]})()"))
    print("bouton PiP visible:", pg.evaluate("(()=>{const b=document.querySelector('#pip-btn, [id*=pip-btn], .share-tool-btn[title*=ip]');return b?[b.id,!b.classList.contains('hidden')]:null})()"))
    # --- rail de droite
    pg.evaluate("chatPrefs.set({chatSide:'right'})"); pg.evaluate("window.dispatchEvent(new Event('chat:prefs-changed'))"); pg.wait_for_timeout(300)
    print("dock droite:", pg.evaluate("(()=>{const d=document.getElementById('chat-dock');return d?[!d.hidden,d.getBoundingClientRect().width|0,d.contains(document.getElementById('chat-section'))]:null})()"))
    pg.click(".chat-dock-toggle"); pg.wait_for_timeout(300)
    print("replié:", pg.evaluate("(()=>{const d=document.getElementById('chat-dock');return [d.classList.contains('collapsed'),d.getBoundingClientRect().width|0]})()"))
    pg.click(".chat-dock-toggle"); pg.wait_for_timeout(300)
    print("déplié:", pg.evaluate("document.getElementById('chat-dock').getBoundingClientRect().width|0"))
    pg.evaluate("chatPrefs.set({chatSide:'off'}); window.dispatchEvent(new Event('chat:prefs-changed'))"); pg.wait_for_timeout(300)
    print("off => chat caché:", pg.evaluate("[document.body.classList.contains('chat-hidden'), getComputedStyle(document.getElementById('chat-section')).display, (document.getElementById('chat-dock')||{hidden:true}).hidden || getComputedStyle(document.getElementById('chat-dock')).display]"))
    pg.evaluate("chatPrefs.set({chatSide:'left'}); window.dispatchEvent(new Event('chat:prefs-changed'))"); pg.wait_for_timeout(200)
    # --- tailles
    pg.evaluate("chatPrefs.set({gifSize:'xlarge',nameSize:16,avatarSize:40}); window.dispatchEvent(new Event('chat:prefs-changed'))"); pg.wait_for_timeout(200)
    print("vars CSS:", pg.evaluate("['--chat-gif-size','--chat-name-size','--chat-avatar-size','--chat-gif-cell'].map(v=>document.documentElement.style.getPropertyValue(v))"))
    # --- Giphy à chaque lettre
    pg.evaluate("document.getElementById('chat-section').open=true")
    btn=pg.query_selector(".emote-toggle, #chat-emote-btn, [data-emote-toggle], button[title*='moji'], button[title*='GIF']")
    print("bouton picker:", btn and btn.get_attribute("class"))
    print("ERRS:", [e for e in errs if "404" not in e and "NAME_NOT" not in e])
run(go)
