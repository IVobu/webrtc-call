// Session 34 : pont du lien OBS fixe. Quand la page overlay est ouverte depuis http://localhost:PORT (lien qui ne change jamais),
// on demande au serveur local s'il doit suivre le site d'un hôte (overlay-server.json). Sinon, le serveur local est utilisé.
(function () {
  window.__overlayServer = "";
  if (!/^(localhost|127\.0\.0\.1|\[::1\])$/.test(window.location.hostname)) return;
  try {
    const xhr = new XMLHttpRequest();
    xhr.open("GET", "/api/overlay-server?ts=" + Date.now(), false);
    xhr.send();
    if (xhr.status === 200) {
      const data = JSON.parse(xhr.responseText);
      if (data && typeof data.server === "string") window.__overlayServer = data.server;
    }
  } catch (error) { /* serveur local sans pont : on reste sur le serveur local */ }
})();
