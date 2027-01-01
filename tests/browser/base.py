import threading, http.server, socketserver, functools, json, sys, os
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=str(Path(__file__).resolve().parents[2] / "public")
CHROME=os.environ.get("CHROME_PATH", "")
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
    def __init__(self,*a,**k): super().__init__(*a,directory=ROOT,**k)
socketserver.TCPServer.allow_reuse_address=True
def serve(port=0):
    srv=socketserver.TCPServer(("127.0.0.1",port),H); srv.allow_reuse_address=True
    threading.Thread(target=srv.serve_forever,daemon=True).start(); return srv
FAKE_IO = r"""
(() => {
  const handlers = {}; const sent = [];
  const sock = { id: 'me123', connected: true,
    on(n,f){ (handlers[n] ||= []).push(f); return sock; }, off(){return sock;}, once(n,f){ return sock.on(n,f); },
    emit(n,p,cb){ sent.push([n,p]); window.__sent = sent;
      if(n==='join-room'){ setTimeout(()=>cb && cb({success:true,peerId:'me123',overlayId:'ov1',otherPeers:[],sharingPeers:[],roomName:'',locked:false,savedColor:'#4da3ff',savedColorDefined:false,messages:[],order:['me123'],isCreator:true,creatorId:'me123'}),5); }
      else if(n==='chat-message'){ setTimeout(()=>{ const m={id:'m'+sent.length,from:'me123',name:'Amé',text:p.text,image:p.image,style:p.style,time:Date.now()}; (handlers['chat-message']||[]).forEach(f=>f(m)); cb&&cb({success:true}); },5); }
      else if(n==='chat-edit'){ setTimeout(()=>{ (handlers['chat-edited']||[]).forEach(f=>f({id:p.id,text:p.text})); cb&&cb({success:true}); },5); }
      else if(typeof cb==='function'){ setTimeout(()=>cb({success:true}),5); } return sock; },
    disconnect(){}, connect(){}, io:{on(){},off(){}} };
  window.__fire = (n,p)=> (handlers[n]||[]).forEach(f=>f(p));
  window.io = () => sock;
  setTimeout(()=>{ (handlers['connect']||[]).forEach(f=>f()); },10);
})();
"""
def run(fn):
    srv=serve()
    with sync_playwright() as p:
        launch = {"args":["--no-sandbox","--use-fake-ui-for-media-stream","--use-fake-device-for-media-stream"]}
        if CHROME:
            launch["executable_path"] = CHROME
        b=p.chromium.launch(**launch)
        ctx=b.new_context(viewport={"width":1400,"height":850})
        pg=ctx.new_page(); errs=[]
        pg.on("pageerror",lambda e: errs.append("PAGEERROR "+str(e)))
        pg.on("console",lambda m: errs.append("CONSOLE "+m.text) if m.type=="error" else None)
        pg.route("**/vendor/socket.io.min.js",lambda r: r.fulfill(body="",content_type="application/javascript"))
        pg.add_init_script(FAKE_IO)
        pg.goto("http://127.0.0.1:%d/index.html"%srv.server_address[1]); pg.wait_for_timeout(800)
        try: fn(pg,errs)
        finally: b.close(); srv.shutdown()
