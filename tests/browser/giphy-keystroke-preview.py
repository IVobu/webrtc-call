import sys, json; sys.path.insert(0,"/tmp/bt"); from base import *
def go(pg,errs):
    reqs=[]
    def gif(route):
        reqs.append(route.request.url.split("/api/gifs/")[1])
        q=route.request.url.split("q=")[-1]
        route.fulfill(content_type="application/json",body=json.dumps({"success":True,"gifs":[{"id":"g%d"%i,"title":"t","preview":"data:image/gif;base64,R0lGODlhAQABAAAAACw=","previewLarge":"data:image/gif;base64,R0lGODlhAQABAAAAACw=","url":"https://media.giphy.com/media/%s%d/giphy.gif"%(q,i)} for i in range(3)]}))
    pg.route("**/api/gifs/**",gif)
    pg.fill("#name-input","Amé"); pg.fill("input[id*=join]","abc123"); pg.click("#join-btn"); pg.wait_for_timeout(1200)
    pg.click("#chat-gif-btn"); pg.wait_for_timeout(600)
    print("inputs du picker:", pg.evaluate("[...document.querySelectorAll('.emote-picker input')].map(i=>[i.type,i.placeholder,i.offsetParent!==null])"))
    reqs.clear()
    inp=[i for i in pg.query_selector_all(".emote-picker input") if i.is_visible()][0]
    inp.click(); pg.keyboard.type("chat",delay=150); pg.wait_for_timeout(800)
    print("requêtes pendant la frappe:", reqs)
    print("cellules:", pg.evaluate("document.querySelectorAll('.emote-grid .emote-cell').length"))
    # Taille des GIF dans un message
    pg.evaluate("window.__fire('chat-message',{id:'x1',from:'other',name:'Bob',text:'https://media.giphy.com/media/abc/giphy.gif',time:Date.now()})"); pg.wait_for_timeout(300)
    print("gif dans message:", pg.evaluate("(()=>{const i=document.querySelector('#chat-log img.chat-emote.chat-emote-solo');return i&&[i.getBoundingClientRect().height|0,i.className]})()"))
    # clic -> aperçu agrandi
    pg.evaluate("document.querySelector('#chat-log img.chat-emote').click()"); pg.wait_for_timeout(300)
    print("aperçu ouvert:", pg.evaluate("!!document.querySelector('.chat-lightbox')"), "| bouton bibliothèque:", pg.evaluate("!!document.querySelector('.chat-lightbox-save')"))
    pg.keyboard.press("Escape"); pg.wait_for_timeout(200)
    print("Echap ferme:", pg.evaluate("!document.querySelector('.chat-lightbox')"))
    print("ERRS:", [e for e in errs if "404" not in e and "NAME_NOT" not in e])
run(go)
