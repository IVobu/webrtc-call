import sys; import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from base import *
def go(pg,errs):
    pg.fill("#name-input","Nobu"); pg.fill("#join-code-input" if pg.query_selector("#join-code-input") else "input[id*=join]","abc123")
    pg.evaluate("document.getElementById('join-btn').click()"); pg.wait_for_timeout(1500)
    ev=lambda x: pg.evaluate(x)
    print("bouton rail présent:", ev("!!document.querySelector('#chat-section summary .chat-side-btn')"))
    ev("document.querySelector('#chat-section summary .chat-side-btn').click()"); pg.wait_for_timeout(300)
    print("chat à droite:", ev("document.querySelector('.call-layout').classList.contains('chat-right')"), "| dans le dock:", ev("document.getElementById('chat-section').parentNode.id"))
    print("details toujours ouvert:", ev("document.getElementById('chat-section').open"))
    ev("document.querySelector('#chat-dock .chat-side-btn').click()"); pg.wait_for_timeout(300)
    print("retour à gauche:", not ev("document.querySelector('.call-layout').classList.contains('chat-right')"))
    # téléphone + chat à droite
    ev("chatPrefs.set({chatSide:'right'})"); pg.set_viewport_size({"width":390,"height":844}); pg.wait_for_timeout(400)
    ev("document.getElementById('mobile-menu-btn').click()"); pg.wait_for_timeout(400)
    print("mobile: dock visible après menu:", pg.is_visible("#chat-dock"))
    print("ERRS:", [e for e in errs if "404" not in e])
run(go)
