// V36.34 : murs, portes et champ de vision (plateau 1600×900), partagé entre le serveur et la page.
(function (root) {
  "use strict";
  const W = 1600, H = 900;
  const solid = (walls) => walls.filter((w) => !(w.door && w.open));
  // Distance le long du rayon p + t·d jusqu'au mur, ou Infinity.
  function hit(px, py, dx, dy, w) {
    const sx = w.x2 - w.x1, sy = w.y2 - w.y1, den = dx * sy - dy * sx;
    if (!den) return Infinity;
    const t = ((w.x1 - px) * sy - (w.y1 - py) * sx) / den, u = ((w.x1 - px) * dy - (w.y1 - py) * dx) / den;
    return t > 1e-9 && u >= 0 && u <= 1 ? t : Infinity;
  }
  const crosses = (a, b, walls) => solid(walls).some((w) => hit(a.x, a.y, b.x - a.x, b.y - a.y, w) <= 1);
  function polygon(o, walls) {
    const edges = [...solid(walls), { x1: 0, y1: 0, x2: W, y2: 0 }, { x1: W, y1: 0, x2: W, y2: H }, { x1: W, y1: H, x2: 0, y2: H }, { x1: 0, y1: H, x2: 0, y2: 0 }];
    const angles = [];
    for (const e of edges) for (const [x, y] of [[e.x1, e.y1], [e.x2, e.y2]]) {
      const a = Math.atan2(y - o.y, x - o.x);
      angles.push(a - 1e-4, a, a + 1e-4);
    }
    return angles.sort((a, b) => a - b).map((a) => {
      const dx = Math.cos(a), dy = Math.sin(a);
      let t = 2000;
      for (const e of edges) t = Math.min(t, hit(o.x, o.y, dx, dy, e));
      return { x: o.x + dx * t, y: o.y + dy * t };
    });
  }
  const clean = (list) => (Array.isArray(list) ? list.slice(0, 300) : [])
    .filter((w) => w && ["x1", "y1", "x2", "y2"].every((k) => Number.isFinite(w[k]) && w[k] >= 0 && w[k] <= W))
    .map(({ x1, y1, x2, y2, door, open }) => ({ x1, y1, x2, y2, door: door === true, open: open === true }));
  const api = { crosses, polygon, clean };
  if (typeof module === "object") module.exports = api; else root.JdrVision = api;
})(this);
