import sys, json, base64; sys.path.insert(0,"/tmp/bt")
from base import *
PNG=base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=")
open("/tmp/bt/a.png","wb").write(PNG)
def go(pg,errs):
    posts=[]
    def api(route):
        req=route.request
        if req.method=="POST": posts.append(json.loads(req.post_data)); route.fulfill(content_type="application/json",body=json.dumps({"success":True,"avatar":{}}))
        else: route.fulfill(content_type="application/json",body=json.dumps({"success":True,"avatar":None}))
    pg.route("**/api/obs-avatar/**",api)
    base_url=pg.url.split("/index.html")[0]
    pg.goto(base_url+"/obs-import.html#follow=0123456789abcdef01234567"); pg.wait_for_timeout(400)
    print("lien affiché:", pg.inner_text("#link"))
    pg.set_input_files("#zone-idle input","/tmp/bt/a.png"); pg.wait_for_timeout(500)
    print("aperçu repos:", pg.evaluate("!document.getElementById('img-idle').hidden"))
    pg.click("#send"); pg.wait_for_timeout(300)
    print("POST:", [list(p.keys()) for p in posts], posts and posts[0].get("idle","")[:22])
    print("statut:", pg.inner_text("#status"))
    pg.click("#clear"); pg.wait_for_timeout(300)
    print("clear:", posts[-1])
    # clé depuis localStorage quand pas de hash
    pg.goto(base_url+"/index.html"); pg.evaluate("localStorage.setItem('webrtc-call-obs-id-v1','abcdef0123456789abcdef01')")
    pg.goto(base_url+"/obs-import.html"); pg.wait_for_timeout(300)
    print("clé via localStorage:", pg.inner_text("#link"))
    print("ERRS:", [e for e in errs if "404" not in e])
run(go)
