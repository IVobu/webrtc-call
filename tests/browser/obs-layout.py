# V34.10 : source OBS en groupe = une seule ligne (ou retour à la ligne si layout=wrap) ; participant seul = avatar qui remplit le cadre.
import sys, os, base64, struct, zlib; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from base import *
def png(w=64, h=64):
    raw = b"".join(b"\x00" + b"\xff\x00\x00\xff" * w for _ in range(h))
    chunk = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xffffffff)
    return "data:image/png;base64," + base64.b64encode(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b"")).decode()
IMG = png()
KEY = "a" * 24
def fake_io(n):
    peers = ",".join("{id:'p%d',name:'Pers%d',speaking:false,avatar:{idle:'%s',talking:'%s'}}" % (i, i, IMG, IMG) for i in range(n))
    return """(() => { const h = {}; const sock = { on(n,f){ (h[n] ||= []).push(f); return sock; }, emit(n,p,cb){ if(n==='overlay-watch') setTimeout(()=>cb({success:true,peers:[%s],order:[]}),5); }, disconnect(){} };
      window.io = () => sock; setTimeout(()=>(h.connect||[]).forEach(f=>f()),300); })();""" % peers
def measure(pg, hash_, w, h, n=6):
    pg.set_viewport_size({"width": w, "height": h})
    pg.add_init_script(fake_io(n))
    pg.goto("http://127.0.0.1:%d/overlay.html#%s" % (PORT, hash_)); pg.wait_for_timeout(700)
    return pg.evaluate("""() => { const t=[...document.querySelectorAll('.overlay-peer')].map(e=>{const b=e.getBoundingClientRect(); const i=e.querySelector('img').getBoundingClientRect(); return {top:Math.round(b.top), left:Math.round(b.left), right:Math.round(b.right), w:Math.round(b.width), iw:Math.round(i.width), ih:Math.round(i.height)}});
      return {tiles:t, cls:document.body.className, sx: document.documentElement.scrollWidth, sy: document.documentElement.scrollHeight}; }""")
srv = serve(); PORT = srv.server_address[1]
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    launch = {"args": ["--no-sandbox"]}
    if CHROME: launch["executable_path"] = CHROME
    b = p.chromium.launch(**launch)
    def page():
        pg = b.new_context().new_page(); errs = []
        pg.on("pageerror", lambda e: errs.append(str(e))); pg.route("**/vendor/socket.io.min.js", lambda r: r.fulfill(body="", content_type="application/javascript")); return pg, errs
    pg, errs = page(); r = measure(pg, "follow=" + KEY, 800, 600, 6)
    rows = {t["top"] for t in r["tiles"]}
    print("groupe 6 avatars, source 800x600 (défaut OBS):", r["cls"], "| lignes:", len(rows), "| largeur tuile:", r["tiles"][0]["w"], "| dépasse:", r["sx"] > 800)
    assert len(rows) == 1 and r["sx"] <= 800 and len(r["tiles"]) == 6, r
    pg, errs = page(); r = measure(pg, "follow=" + KEY, 800, 600, 3)
    print("groupe 3 avatars:", "lignes:", len({t['top'] for t in r['tiles']}), "| largeur tuile:", r["tiles"][0]["w"]); assert r["tiles"][0]["w"] == 180
    pg, errs = page(); r = measure(pg, "follow=" + KEY + "&layout=wrap", 800, 600, 6)
    print("layout=wrap:", r["cls"] or "(aucune classe)", "| lignes:", len({t['top'] for t in r['tiles']})); assert len({t['top'] for t in r['tiles']}) > 1
    pg, errs = page(); r = measure(pg, "follow=" + KEY + "&peer=p0", 500, 400, 1)
    t = r["tiles"][0]; print("participant seul, source 500x400:", r["cls"], "| image:", t["iw"], "x", t["ih"], "| défilement:", r["sx"], r["sy"])
    assert t["iw"] >= 380 and t["ih"] >= 300 and r["sy"] <= 400 and r["sx"] <= 500, r
    print("ERRS:", errs); assert not errs
srv.shutdown()
