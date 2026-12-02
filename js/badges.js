'use strict';
/* Prism Phase mobile — badges.js   the desktop's two badges (game.js lastLightBadge / oneHitBadge), drawn the same way.
   On the phone the light one means every orb collected (there is no last-light rule here). Each size drawn once. */
(function () {
  const cache = {};
  const dpr = () => Math.min(devicePixelRatio || 1, 3);
  function canvas(px) {
    const cv = document.createElement('canvas'), d = dpr();
    cv.width = cv.height = Math.round(px * d);
    const ctx = cv.getContext('2d'); ctx.scale(d, d); ctx.translate(px / 2, px / 2);
    return [cv, ctx];
  }

  function light(ci, px) {
    const key = 'l' + ci + '@' + px; if (cache[key]) return cache[key];
    const [cv, ctx] = canvas(px);
    const r = px / 7.2, t = 2.35, lit = 0.8, swell = 0.5 + 0.5 * Math.sin(t * 3.1);   // a moment where the rays sit unevenly
    softGlow(ctx, 0, 0, px * 0.48, hueOf(ci), 92, 70, 0.5);
    ctx.save(); ctx.rotate(t * 0.4);
    for (let i = 0, N = 10; i < N; i++) {
      const a = i / N * TAU, wob = 0.55 + 0.45 * Math.sin(t * 2.1 + i * 1.9), len = r * (1.5 + 1.9 * wob), w = 0.075;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * len, Math.sin(a) * len);
      ctx.lineTo(Math.cos(a + w) * r * 1.05, Math.sin(a + w) * r * 1.05);
      ctx.lineTo(Math.cos(a - w) * r * 1.05, Math.sin(a - w) * r * 1.05);
      ctx.closePath(); ctx.fillStyle = col(ci, 1.5, 0.3 + 0.4 * wob); ctx.fill();
    }
    ctx.restore();
    ctx.strokeStyle = col(ci, 1.6, 0.2 + swell * 0.22); ctx.lineWidth = 1.1 + swell * 1.1;
    ctx.beginPath(); ctx.arc(0, 0, r * 2.05, 0, TAU); ctx.stroke();
    ctx.fillStyle = col(ci, 1, 0.95); polyPath(ctx, 0, 0, r, 6, 0); ctx.fill();
    ctx.strokeStyle = col(ci, 1.45, 1); ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = 'rgba(250,252,255,' + clamp01(0.85 + lit * 0.45) + ')';
    polyPath(ctx, 0, 0, r * (0.42 + lit * 0.22), 6, 0); ctx.fill();
    return (cache[key] = cv.toDataURL('image/png'));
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

  PM.badges = { light, noHit };
})();
