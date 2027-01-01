# V34.10 : une carte d'avatar glissée sur « Avatar → OBS » envoie ses deux images, à leur taille d'origine, vers /api/obs-avatar/<clé>.
import sys; import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from base import *
def go(pg, errs):
    pg.fill("#name-input", "Nobu"); pg.fill("#join-code-input" if pg.query_selector("#join-code-input") else "input[id*=join]", "abc123")
    pg.evaluate("document.getElementById('join-btn').click()"); pg.wait_for_timeout(1500)
    ev = pg.evaluate
    ev("""window.__posts = []; const realFetch = window.fetch; window.fetch = (url, opts) => { if (String(url).includes('/api/obs-avatar/') && opts && opts.method === 'POST') { window.__posts.push({url: String(url), body: JSON.parse(opts.body)}); return Promise.resolve(new Response(JSON.stringify({success:true}), {status:200})); } return realFetch(url, opts); };""")
    cards = ev("[...document.querySelectorAll('.avatar-preset-card')].filter(c => c.draggable).length")
    print("cartes d'avatar déplaçables:", cards)
    res = ev("""(async () => {
      const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
      const dt = new DataTransfer();
      const ok = window.ObsAvatarDrop.writePayload(dt, { name: 'Test', idle: png, talking: png });
      const zone = document.getElementById('obs-drop-zone');
      const over = new DragEvent('dragover', { dataTransfer: dt, bubbles: true, cancelable: true }); zone.dispatchEvent(over);
      zone.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
      await new Promise(r => setTimeout(r, 400));
      return { ok, overPrevented: over.defaultPrevented, status: document.getElementById('obs-drop-status').textContent, posts: window.__posts.map(p => ({url: p.url.replace(/^https?:\\/\\/[^/]+/, ''), keys: Object.keys(p.body), same: p.body.idle === png && p.body.talking === png })) };
    })()""")
    print(res)
    assert res["ok"] and res["overPrevented"] and len(res["posts"]) == 1 and res["posts"][0]["same"], res
    assert "Taille d'origine conservée" in res["status"], res["status"]
    # layout du groupe -> lien copié
    ev("document.getElementById('obs-layout').value='wrap'; document.getElementById('obs-layout').dispatchEvent(new Event('change'))")
    link = ev("makeOverlayLink()"); print("lien groupe (wrap):", link); assert "layout=wrap" in link
    ev("document.getElementById('obs-layout').value='row'; document.getElementById('obs-layout').dispatchEvent(new Event('change'))")
    link = ev("makeOverlayLink()"); print("lien groupe (ligne):", link); assert "layout" not in link
    link = ev("makeOverlayLink('abc123','ov1')"); assert "layout" not in link and "peer=ov1" in link
    print("ERRS:", [e for e in errs if "404" not in e and "501" not in e])
run(go)
