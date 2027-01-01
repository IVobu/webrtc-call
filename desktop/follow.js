// Injecté dans la page : remplace l'image d'un partage sans le couper (le son d'origine reste).
window.__followTrack = () => [...shareSources.values()].at(-1)?.track.id || "";
window.__followAlive = (id) => [...shareSources.values()].some((s) => s.track.id === id);
window.__followSwitch = async (id) => {
  const source = [...shareSources.values()].find((s) => s.track.id === id);
  if (!source) return "";
  const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
  const track = stream.getVideoTracks()[0], old = source.track;
  old.onended = null;
  await replaceSenderTracks(Array.from(shareSenders.values(), (s) => s[source.slot]).filter(Boolean), track, old);
  source.stream.removeTrack(old); source.stream.addTrack(track); source.track = track; old.stop();
  if (source.returnTrack) { source.returnTrack.stop(); source.returnTrack = null; }
  applyReturnPreview(source);
  // Fenêtre fermée (fin de partie) : on garde le partage, l'appli revient au launcher.
  track.onended = () => {};
  return track.id;
};
