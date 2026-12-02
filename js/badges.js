'use strict';
/* Prism Phase mobile — badges.js   the desktop's No Hit badge (game.js oneHitBadge), drawn the same way, once per size.
   (The Last Light badge was tried here as "every orb" and taken out: no last light on the phone.) */
(function () {
  const cache = {};
  const dpr = () => Math.min(devicePixelRatio || 1, 3);
  function canvas(px) {
    const cv = document.createElement('canvas'), d = dpr();
    cv.width = cv.height = Math.round(px * d);
    const ctx = cv.getContext('2d'); ctx.scale(d, d); ctx.translate(px / 2, px / 2);
    return [cv, ctx];
  }

  // an unbroken silver ring with a glint: the opposite of a crack
  function noHit(px) {
    const key = 'h@' + px; if (cache[key]) return cache[key];
    const [cv, ctx] = canvas(px);
    softGlow(ctx, 0, 0, px * 0.48, 210, 30, 92, 0.55);
    const r = px * 0.27, w = px * 0.12, g = ctx.createLinearGradient(-r, -r, r, r);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.45, '#cfd6e2'); g.addColorStop(0.55, '#eef2f8'); g.addColorStop(1, '#9aa3b4');
    ctx.lineWidth = w; ctx.strokeStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.stroke();
    ctx.lineWidth = Math.max(1, px / 26) * 0.8; ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath(); ctx.arc(0, 0, r + w / 2, 0, TAU); ctx.stroke();
    const x = r * 0.71, y = -r * 0.71, st = px * 0.17;
    ctx.fillStyle = '#fff'; ctx.beginPath();
    ctx.moveTo(x, y - st); ctx.quadraticCurveTo(x, y, x + st, y);
    ctx.quadraticCurveTo(x, y, x, y + st); ctx.quadraticCurveTo(x, y, x - st, y);
    ctx.quadraticCurveTo(x, y, x, y - st); ctx.fill();
    return (cache[key] = cv.toDataURL());
  }

  PM.badges = { noHit };
})();
