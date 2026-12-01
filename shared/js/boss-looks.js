'use strict';
/* ============================================================================
   Prism Phase — boss-looks.js   how Prism Core looks: a camera iris

   Dev only, like bosses.js, which loads after it and does all the moving and
   deciding. A look only draws. Every frame it is handed a pose and draws it
   at the origin (bosses.js has already moved, leaned and squashed the
   canvas):

     p.R        size: centre to a point of the body, in px
     p.t        seconds alive         p.spin   slow turning, radians
     p.breath   -1..1, a slow in and out
     p.pulse    1 on a beat, falling  p.charge 0..1 winding up to fire
     p.release  1 as it fires, falling
     p.turret   0..1 while its beam turret warms up, 1 while it turns
     p.hit      1 as a throw lands, falling
     p.hurt     0..1 health gone      p.low    true at a quarter left
     p.open     how open its slit is (blinks, squints on a hit)
     p.look     {x, y} -1..1 toward the player
     p.dying    0..1 through its overload, 0 until then
     p.implode  0..1 the moment before it bursts
     p.accent   the color it is firing now    p.set  the level's colors
     p.cracks   crack polylines in units of p.R

   pieces(p) is the look broken up for the death: polygons in the same space,
   each { pts, fill, stroke }, which bosses.js throws outward and lets fall.
   ========================================================================== */

const BL_INK = (a) => 'rgba(226,231,242,' + a + ')';

/* the dark the bodies are made of, washed toward white by a hit or the
   moment before it bursts */
function blBody(p, lift) {
  const w = clamp01(Math.max(p.hit * 0.75, p.implode * 0.95) + (p.flick || 0));
  const c = (v) => Math.round(v + (236 - v) * w);
  const b = lift || 0;
  return 'rgb(' + c(21 + b) + ',' + c(23 + b) + ',' + c(29 + b) + ')';
}

function blPoly(ctx, pts) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
}
const blPolar = (r, a) => [Math.cos(a) * r, Math.sin(a) * r];

/* how much it is lit from inside: winding up, its turret, its death */
const blGlow = (p) => clamp01(Math.max(p.charge, p.turret * 0.85, p.dying, p.release * 0.6));

/* THE SLIT, the player's face: a dark pill with a pale rim and a light in
   it that leans toward you, closes to blink and squint, and takes the color
   it is about to fire while it winds up. */
function blSlit(ctx, w, h, p) {
  const hh = Math.max(1.6, h * p.open);
  const ox = p.look.x * w * 0.2, oy = p.look.y * h * 0.45;
  ctx.save();
  roundRectPath(ctx, ox - w / 2, oy - hh / 2, w, hh, hh / 2);
  ctx.fillStyle = '#07080b'; ctx.fill();
  ctx.strokeStyle = BL_INK(0.85); ctx.lineWidth = 1.5 * VIEW_WEIGHT; ctx.stroke();
  const g = blGlow(p), lit = 0.55 + 0.45 * g;
  const tint = g > 0.25 && p.dying <= 0 ? col(p.accent, 1.35, lit) : 'rgba(250,252,255,' + lit.toFixed(3) + ')';
  ctx.shadowColor = g > 0.25 ? col(p.accent, 1.2, 0.9) : 'rgba(255,255,255,.7)';
  ctx.shadowBlur = 6 + 18 * g;
  roundRectPath(ctx, ox - w * 0.32, oy - hh * 0.2, w * 0.64, hh * 0.4, hh * 0.2);
  ctx.fillStyle = tint; ctx.fill();
  ctx.restore();
}

/* cracks, one more for every share of its health gone; during the death
   they burn in its colors */
function blCracks(ctx, p, scale) {
  const n = Math.floor(p.hurt * p.cracks.length + 0.001);
  if (!n) return;
  ctx.save();
  ctx.lineWidth = (1.2 + 1.8 * p.dying) * VIEW_WEIGHT;
  for (let c = 0; c < n; c++) {
    ctx.strokeStyle = p.dying > 0 ? col(p.set[c % p.set.length], 1.4, 0.5 + 0.5 * p.dying) : BL_INK(0.32);
    if (p.dying > 0) { ctx.shadowColor = ctx.strokeStyle; ctx.shadowBlur = 10 * p.dying; }
    ctx.beginPath();
    p.cracks[c].forEach(([x, y], j) => (j ? ctx.lineTo(x * p.R * scale, y * p.R * scale) : ctx.moveTo(x * p.R * scale, y * p.R * scale)));
    ctx.stroke();
  }
  ctx.restore();
}

/* a two-tone metal spike along +x, base at 0 */
function blBlade(ctx, L, W) {
  blPoly(ctx, [[-L * 0.3, 0], [0, -W], [L * 0.7, 0]]); ctx.fillStyle = 'rgba(204,211,226,.96)'; ctx.fill();
  blPoly(ctx, [[-L * 0.3, 0], [0, W], [L * 0.7, 0]]); ctx.fillStyle = 'rgba(108,116,134,.96)'; ctx.fill();
}

/* ------------------------------------------------------------- APERTURE --
   A camera iris. Six blades close as it winds up, snap open as it fires,
   and stand wide while its turret turns, showing the lens and the slit. */
function blApertureBlades(p) {
  const R = p.R * 1.06;
  const open = clamp(0.48 - 0.36 * p.charge + 0.32 * p.release + 0.28 * p.turret + 0.35 * p.dying, 0.1, 0.92);
  const o = R * open, rot = p.spin * 0.6 + p.charge * 0.9 - p.release * 0.5;
  const out = [];
  for (let i = 0; i < 6; i++) {
    const a = rot + i * Math.PI / 3;
    out.push([blPolar(R * 0.97, a), blPolar(R * 0.97, a + Math.PI / 3 + 0.06), blPolar(o, a + Math.PI / 3 + 0.78), blPolar(o, a + 0.72)]);
  }
  return { R, o, out };
}
const BL_APERTURE = {
  name: 'APERTURE',
  draw(ctx, p) {
    const { R, o, out } = blApertureBlades(p), g = blGlow(p);
    /* the housing, and a ring of ticks turning the other way round it */
    ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU);
    ctx.fillStyle = blBody(p); ctx.fill();
    for (let i = 0; i < 12; i++) {
      const a = -p.spin * 0.35 + i * TAU / 12, r0 = R * 1.12, r1 = R * (i % 3 ? 1.19 : 1.27);
      ctx.beginPath(); ctx.moveTo(...blPolar(r0, a)); ctx.lineTo(...blPolar(r1, a));
      ctx.strokeStyle = BL_INK(i % 3 ? 0.3 : 0.6); ctx.lineWidth = 2 * VIEW_WEIGHT; ctx.stroke();
    }
    /* the lens behind the blades */
    ctx.save();
    ctx.beginPath(); ctx.arc(0, 0, o * 1.08, 0, TAU);
    ctx.fillStyle = '#07080b'; ctx.fill();
    if (g > 0) {
      const gr = ctx.createRadialGradient(0, 0, 0, 0, 0, o * 1.08);
      gr.addColorStop(0, col(p.accent, 1.3, 0.55 * g)); gr.addColorStop(1, col(p.accent, 1, 0));
      ctx.fillStyle = gr; ctx.fill();
    }
    ctx.restore();
    blSlit(ctx, Math.max(R * 0.34, o * 1.1), R * 0.16, p);
    out.forEach((pts, i) => {
      blPoly(ctx, pts);
      ctx.fillStyle = blBody(p, i % 2 ? 6 : 12); ctx.fill();
      ctx.strokeStyle = BL_INK(0.34); ctx.lineWidth = 1.3 * VIEW_WEIGHT; ctx.stroke();
    });
    ctx.save(); ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.clip(); blCracks(ctx, p, 0.9); ctx.restore();
    ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU);
    ctx.strokeStyle = BL_INK(0.9); ctx.lineWidth = 2.5 * VIEW_WEIGHT; ctx.stroke();
  },
  pieces(p) {
    const { o, out } = blApertureBlades(p), body = blBody(p, 10);
    const pcs = out.map(pts => ({ pts, fill: body, stroke: BL_INK(0.6) }));
    pcs.push({ pts: Array.from({ length: 10 }, (_, i) => blPolar(o, i * TAU / 10)), fill: '#0b0c10', stroke: BL_INK(0.8) });
    return pcs;
  },
};

const BOSS_LOOKS = { aperture: BL_APERTURE };
