import sys, json; sys.path.insert(0,"/tmp/bt"); from base import *
def go(pg,errs):
    pg.fill("#name-input","Amé"); pg.fill("input[id*=join]","abc123"); pg.click("#join-btn"); pg.wait_for_timeout(1200)
    # tuile distante factice + ordre serveur
    pg.evaluate("""(()=>{const t=document.createElement('div');t.className='video-tile avatar-tile';t.id='tile-bob99';t.textContent='Bob';document.getElementById('local-tile').parentNode.append(t);
      window.__fire('avatar-order',{order:['bob99','me123']});})()""")
    pg.wait_for_timeout(200)
    print("ordre CSS:", pg.evaluate("[document.getElementById('tile-bob99').style.order, document.getElementById('local-tile').style.order]"))
    print("draggable (Amé):", pg.evaluate("(()=>{document.getElementById('local-tile').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));return document.getElementById('local-tile').draggable})()"))
    pg.evaluate("""(()=>{const dt=new DataTransfer();const local=document.getElementById('local-tile');
      local.dispatchEvent(new DragEvent('dragstart',{bubbles:true,dataTransfer:dt}));
      const target=document.getElementById('tile-bob99');
      target.dispatchEvent(new DragEvent('dragover',{bubbles:true,cancelable:true,dataTransfer:dt}));
      target.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:dt}));})()""")
    pg.wait_for_timeout(200)
    print("avatar-move émis:", pg.evaluate("window.__sent.filter(s=>s[0]==='avatar-move').map(s=>s[1])"))
    # un autre pseudo ne peut pas
    pg.evaluate("peerName='Bob'; nameInput.value='Bob'")
    print("draggable (Bob):", pg.evaluate("(()=>{document.getElementById('local-tile').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));return document.getElementById('local-tile').draggable})()"))
    print("liens OBS:", pg.evaluate("[makeOverlayLink(), makeOverlayLink('abc123','ov1'), makeOverlayLink('abc123','','window')]"))
    print("ERRS:", [e for e in errs if "404" not in e and "NAME_NOT" not in e])
run(go)
