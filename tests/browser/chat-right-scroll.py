# V34.10 : chat à droite = journal défilant et saisie toujours visible, même avec beaucoup de messages.
import sys; import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from base import *
def go(pg, errs):
    pg.fill("#name-input", "Nobu"); pg.fill("#join-code-input" if pg.query_selector("#join-code-input") else "input[id*=join]", "abc123")
    pg.evaluate("document.getElementById('join-btn').click()"); pg.wait_for_timeout(1500)
    ev = pg.evaluate
    ev("chatPrefs.set({chatSide:'right'})"); pg.wait_for_timeout(400)
    for i in range(80):
        ev("window.__fire('chat-message', {id:'x%d', from:'p2', name:'Bob', text:'Message numéro %d avec un peu de texte pour prendre de la place', time:Date.now()})" % (i, i))
    pg.wait_for_timeout(500)
    m = ev("""(() => { const r = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return [Math.round(b.top), Math.round(b.bottom), Math.round(b.height)]; };
      const log = document.getElementById('chat-log');
      return { vh: innerHeight, dock: r('#chat-dock'), section: r('#chat-dock .rail-chat'), panel: r('#chat-dock .chat-panel'), log: r('#chat-log'), form: r('#chat-form'),
               logScroll: [log.scrollHeight, log.clientHeight, log.scrollTop], docScroll: document.scrollingElement.scrollHeight }; })()""")
    print(m)
    ok_form = m["form"] and m["form"][1] <= m["vh"] + 1
    ok_scroll = m["logScroll"][0] > m["logScroll"][1] and m["log"][2] < m["vh"]
    ok_bottom = m["logScroll"][2] + m["logScroll"][1] >= m["logScroll"][0] - 2
    print("saisie visible:", ok_form, "| journal défilant:", ok_scroll, "| collé en bas:", ok_bottom)
    print("ERRS:", [e for e in errs if "404" not in e])
run(go)
