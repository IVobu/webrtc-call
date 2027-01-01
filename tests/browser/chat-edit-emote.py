import sys; from base import *
def go(pg,errs):
    pg.fill("#name-input","Amé")
    pg.fill("#join-code-input" if pg.query_selector("#join-code-input") else "input[id*=join]","abc123")
    pg.click("#join-btn"); pg.wait_for_timeout(1500)
    print("in call:", pg.evaluate("document.body.className"), "| order:", pg.evaluate("avatarOrder"))
    print("sent join:", pg.evaluate("window.__sent.filter(s=>s[0]==='join-room').map(s=>Object.keys(s[1]))"))
    # chat
    pg.fill("#chat-input","premier message"); pg.press("#chat-input","Enter"); pg.wait_for_timeout(300)
    pg.fill("#chat-input","<:ok:1034903209224966196> yo"); pg.press("#chat-input","Enter"); pg.wait_for_timeout(300)
    print("messages:", pg.evaluate("[...document.querySelectorAll('#chat-log .chat-message')].length"))
    print("emote discord img:", pg.evaluate("[...document.querySelectorAll('#chat-log img.chat-emote')].map(i=>i.src)"))
    # edit with ArrowUp
    pg.focus("#chat-input"); pg.press("#chat-input","ArrowUp"); pg.wait_for_timeout(100)
    print("edit mode input value:", pg.input_value("#chat-input"), "| editing class:", pg.evaluate("document.getElementById('chat-input').classList.contains('editing')"))
    pg.fill("#chat-input","<:ok:1034903209224966196> yo EDITE"); pg.press("#chat-input","Enter"); pg.wait_for_timeout(300)
    print("last text after edit:", pg.evaluate("[...document.querySelectorAll('#chat-log .chat-message')].pop().querySelector('.chat-text').textContent"))
    print("tag modifié:", pg.evaluate("!!document.querySelector('#chat-log .chat-edited-tag')"), "| sent chat-edit:", pg.evaluate("window.__sent.filter(s=>s[0]==='chat-edit').length"))
    # Escape cancel
    pg.focus("#chat-input"); pg.press("#chat-input","ArrowUp"); pg.press("#chat-input","Escape")
    print("après Echap input vide:", pg.input_value("#chat-input")=="" )
    print("ERRS:", [e for e in errs if "404" not in e])
run(go)
