import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from base import *
def go(pg,errs):
    pg.fill("#name-input","Nobu"); pg.fill("#join-code-input" if pg.query_selector("#join-code-input") else "input[id*=join]","abc123")
    pg.evaluate("document.getElementById('join-btn').click()"); pg.wait_for_timeout(1500)
    ev=pg.evaluate
    ev("document.getElementById('chat-pref-right').click()"); pg.wait_for_timeout(300)
    print("case cochée -> chat à droite:", ev("document.querySelector('.call-layout').classList.contains('chat-right')"), "| select:", ev("document.getElementById('chat-pref-side').value"))
    ev("document.querySelector('#chat-dock .chat-side-btn').click()"); pg.wait_for_timeout(300)
    print("bouton ⇤ -> case décochée:", not ev("document.getElementById('chat-pref-right').checked"))
    ev("document.getElementById('chat-pref-right').click()"); ev("document.getElementById('chat-pref-right').click()"); pg.wait_for_timeout(300)
    print("décochée -> retour à gauche:", ev("document.getElementById('chat-pref-side').value"))
    print("ERRS:", [e for e in errs if "404" not in e])
run(go)
