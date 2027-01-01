// Fenêtre « OBS » : copie en direct du seul contenu du cadre de scène, sans son.
(function () {
  "use strict";
  let win = null, timer = 0;
  function sync(from, to) {
    if (from.nodeType === 3) { if (to.nodeValue !== from.nodeValue) to.nodeValue = from.nodeValue; return; }
    [...from.attributes].forEach((a) => { if (to.getAttribute(a.name) !== a.value) to.setAttribute(a.name, a.value); });
    [...to.attributes].forEach((a) => { if (!from.hasAttribute(a.name)) to.removeAttribute(a.name); });
    if (from.tagName === "VIDEO") {
      to.muted = true;
      if (to.srcObject !== from.srcObject) { to.srcObject = from.srcObject; to.play().catch(() => {}); }
    }
    if (from.tagName === "CANVAS" && from.width && from.height) {
      if (to.width !== from.width) to.width = from.width;
      if (to.height !== from.height) to.height = from.height;
      const g = to.getContext("2d"); g.clearRect(0, 0, to.width, to.height); g.drawImage(from, 0, 0);
    }
    const a = from.childNodes, b = to.childNodes;
    for (let i = 0; i < a.length; i += 1) {
      if (!b[i]) to.append(to.ownerDocument.importNode(a[i], false));
      else if (b[i].nodeName !== a[i].nodeName) to.replaceChild(to.ownerDocument.importNode(a[i], false), b[i]);
      if (a[i].nodeType === 1 || a[i].nodeType === 3) sync(a[i], b[i]);
    }
    while (b.length > a.length) to.lastChild.remove();
  }
  window.openSceneOutput = () => {
    win = window.open("", "scene-obs", "width=1280,height=720");
    if (!win) return setMediaStatus("Autorise les fenêtres pop-up pour la fenêtre OBS.");
    const doc = win.document;
    doc.head.innerHTML = '<title>Scène — OBS</title>';
    document.querySelectorAll('link[rel="stylesheet"], style').forEach((n) => { const c = doc.importNode(n, true); if (c.href) c.href = n.href; doc.head.append(c); });
    const style = doc.createElement("style");
    style.textContent = "html,body{margin:0!important;padding:0!important;overflow:hidden;background:#000;height:100%}.share-stage{position:fixed!important;left:0;top:0;transform-origin:0 0;border:0!important;margin:0!important;overflow:hidden!important}#video-grid{outline:0!important}.sbx-grip,.sbx-web-load,.sbx-web-use{display:none!important}.sbx-obj,.share-tile,.local-share-tile{outline:0!important}";
    doc.head.append(style);
    doc.body.innerHTML = "";
    const root = doc.body.appendChild(doc.createElement("div"));
    clearInterval(timer);
    timer = setInterval(() => {
      if (win.closed) return clearInterval(timer);
      const grid = document.getElementById("video-grid"), w = grid.clientWidth, h = grid.clientHeight;
      if (!w || !h) return;
      root.className = "share-stage scene-shared has-shares";
      const k = Math.min(win.innerWidth / w, win.innerHeight / h);
      root.style.cssText = `width:${w}px;height:${h}px;transform:scale(${k});--scene-x:0px;--scene-y:0px;--scene-w:${w}px;--scene-h:${h}px`;
      ["video-grid", "local-shares"].forEach((id, i) => {
        const from = document.getElementById(id);
        if (!from) return;
        if (!root.children[i]) root.append(doc.importNode(from, false));
        sync(from, root.children[i]);
      });
    }, 100);
  };
})();
