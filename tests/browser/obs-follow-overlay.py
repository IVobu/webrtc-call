import sys, json, threading; sys.path.insert(0,"/tmp/bt")
import base
from base import *
OV = r"""
(() => { const h={}; const sock={id:'o1',connected:true,on(n,f){(h[n] ||= []).push(f);return sock},off(){return sock},
 emit(n,p,cb){ window.__sent=(window.__sent||[]).concat([[n,p]]); if(n==='overlay-watch'&&cb) setTimeout(()=>cb({success:true,waiting:true,peers:[]}),5); return sock}, io:{on(){},off(){}}};
 window.__fire=(n,p)=>(h[n]||[]).forEach(f=>f(p)); window.io=()=>sock; setTimeout(()=>(h.connect||[]).forEach(f=>f()),10); })();
"""
base.FAKE_IO = OV
def go(pg,errs):
    pg.goto(pg.url.split("/index.html")[0]+"/overlay.html#follow=0123456789abcdef01234567"); pg.reload(); pg.wait_for_timeout(700)
    pg.evaluate("window.__fire('connect')"); pg.wait_for_timeout(200)
    print("watch envoyé:", pg.evaluate("(window.__sent||[]).filter(s=>s[0]=='overlay-watch').map(s=>s[1])"))
    print("statut attente:", pg.evaluate("document.body.innerText.trim().slice(0,60)"))
    px="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII="
    peers=[{"id":"idA","name":"Alice","avatar":{"idle":px,"talking":px},"speaking":False},{"id":"idB","name":"Bob","avatar":{"idle":px,"talking":px},"speaking":False}]
    pg.evaluate("p=>window.__fire('overlay-sync',{peers:p,selfId:'idA',order:['idB','idA']})",peers); pg.wait_for_timeout(300)
    print("tuiles:", pg.evaluate("[...document.querySelectorAll('.overlay-peer')].map(t=>[t.textContent.trim().slice(0,8),t.style.order])"))
    pg.evaluate("window.__fire('overlay-order',{order:['idA','idB']})"); pg.wait_for_timeout(100)
    print("après overlay-order:", pg.evaluate("[...document.querySelectorAll('.overlay-peer')].map(t=>[t.textContent.trim().slice(0,8),t.style.order])"))
    pg.evaluate("window.__fire('overlay-waiting')"); pg.wait_for_timeout(200)
    print("retour attente:", pg.evaluate("[document.querySelectorAll('.overlay-peer').length, document.body.innerText.trim().slice(0,40)]"))
    print("ERRS:", [e for e in errs if "404" not in e])
run(go)
