import sys, json; sys.path.insert(0,"/tmp/bt"); from base import *
def go(pg,errs):
    reqs=[]
    def gif(route):
        reqs.append(route.request.url.split("/api/gifs/")[1])
        q=route.request.url.split("q=")[-1]
        route.fulfill(content_type="application/json",body=json.dumps({"success":True,"gifs":[{"id":"g%d"%i,"title":"t","preview":"data:image/gif;base64,R0lGODlhAQABAAAAACw=","previewLarge":"data:image/gif;base64,R0lGODlhAQABAAAAACw=","url":"https://media.giphy.com/media/%s%d/giphy.gif"%(q,i)} for i in range(3)]}))
    pg.route("**/api/gifs/**",gif)
    pg.fill("#name-input","Amé"); pg.fill("input[id*=join]","abc123"); pg.click("#join-btn"); pg.wait_for_timeout(1200)
    pg.evaluate("document.getElementById('chat-section').open=true")
    # ouvre l'onglet GIF
    pg.click("#chat-image-btn") if False else None
    print("boutons chat:", pg.evaluate("[...document.querySelectorAll('#chat-form button, .chat-tool-icon')].map(b=>b.id+'|'+(b.title||'')).slice(0,10)"))
    pg.evaluate("document.querySelector('.emote-picker') && 0")
    # clique l'icône emote puis l'onglet GIF
    pg.click("#chat-emote-btn"); pg.wait_for_timeout(200)
    pg.click(".emote-tab[data-tab=gif]"); pg.wait_for_timeout(500)
    reqs.clear()
    pg.focus(".gif-search-form input, .emote-picker input[type=search], .emote-picker form input")
    pg.keyboard.type("chat",delay=120); pg.wait_for_timeout(700)
    print("requêtes pendant la frappe:", reqs)
    print("cellules:", pg.evaluate("document.querySelectorAll('.emote-grid .emote-cell').length"), "| min cell:", pg.evaluate("getComputedStyle(document.querySelector('.emote-grid')).gridTemplateColumns"))
    print("picker height:", pg.evaluate("document.querySelector('.emote-picker').getBoundingClientRect().height|0"))
    # --- fenêtre Alt+C
    pg.keyboard.press("Escape")
    pg.evaluate("document.activeElement && document.activeElement.blur()")
    pg.keyboard.press("Alt+c"); pg.wait_for_timeout(600)
    print("overlay:", pg.evaluate("(()=>{const o=document.getElementById('chat-overlay');if(!o)return null;const b=o.getBoundingClientRect();return [o.classList.contains('hidden'),o.classList.contains('opening'),b.x|0,b.y|0,b.width|0,b.height|0,o.querySelectorAll('.chat-overlay-corner').length]})()"))
    for corner in ["se","nw","ne","sw"]:
        b=pg.evaluate("(()=>{const b=document.getElementById('chat-overlay').getBoundingClientRect();return [b.x,b.y,b.width,b.height]})()")
        h=pg.evaluate("(c=>{const e=document.querySelector('.chat-overlay-corner.corner-'+c).getBoundingClientRect();return [e.x+e.width/2,e.y+e.height/2]})('%s')"%corner)
        pg.mouse.move(h[0],h[1]); pg.mouse.down(); pg.mouse.move(h[0]+(40 if 'e' in corner else -40),h[1]+(40 if 's' in corner else -40),steps=4); pg.mouse.up(); pg.wait_for_timeout(150)
        a=pg.evaluate("(()=>{const b=document.getElementById('chat-overlay').getBoundingClientRect();return [b.x|0,b.y|0,b.width|0,b.height|0]})()")
        print("coin",corner,"avant",[int(v) for v in b],"après",a)
    print("ERRS:", [e for e in errs if "404" not in e and "NAME_NOT" not in e])
run(go)
