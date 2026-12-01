'use strict';
/* THE ORB, POLISHED (tools: orb-lab.html). Still a hexagon and still spinning; on top of that a faceted
   gem body lit from the top left, a hot core, a second shell turning the other way, a sweeping glint,
   sparks in orbit, rays, and a choice of timer ring. PM.ORB0 is the look; draw.js uses it when
   LK.orbStyle is 'polished' (prismM.orbLook, written by the lab's "Use in game", overrides it). */
(function () {
  const ORB0 = {
    size: 1, spin: 1.2, breathe: 0.05, round: 0,
    fill: 0.95, facets: 0.55, light: 0.5, edge: 1, edgeW: 2.4, rim: 0.5,
    core: 0.85, coreSize: 0.42, coreShape: 'hex', coreGlow: 0.4,
    shell: 0, shellSize: 1.35, shellSpin: -0.8, shellW: 1.6,
    glint: 0.5, glintSpeed: 0.6,
    sparks: 0, sparkR: 1.7, sparkSpeed: 1.6, sparkSize: 2.2,
    rays: 0, rayLen: 2.6, raySpin: 0.25,
    glow: 1, glowSize: 4.4, pulse: 0,
    ring: 'arc', ringW: 4, ringR: 1.9, ringTrack: 0.16, ringA: 0.9,
    halo: true, lastFlicker: 0.6,
  };
  PM.ORB0 = ORB0;
  PM.orbLook = Object.assign({}, ORB0);
  try { const o = JSON.parse(localStorage.getItem('prismM.orbLook') || 'null'); if (o) Object.assign(PM.orbLook, o); } catch (e) {}
  try { const st = localStorage.getItem('prismM.orbStyle'); if (st && PM.LOOK) PM.LOOK.orbStyle = st; } catch (e) {}

  const TAU = Math.PI * 2;
  const hexPts = (r, rot, round) => { const v = []; for (let i = 0; i < 6; i++) { const a = rot + i * TAU / 6; v.push([Math.cos(a) * r, Math.sin(a) * r]); } return v; };
  function shape(g, v, round) {
    g.beginPath();
    if (round <= 0) { v.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); return; }
    const n = v.length, m = i => [(v[i % n][0] + v[(i + 1) % n][0]) / 2, (v[i % n][1] + v[(i + 1) % n][1]) / 2], s = Math.hypot(v[1][0] - v[0][0], v[1][1] - v[0][1]);
    const m0 = m(n - 1); g.moveTo(m0[0], m0[1]);
    for (let i = 0; i < n; i++) { const q = m(i); g.arcTo(v[i][0], v[i][1], q[0], q[1], round * s * 0.45); }
    g.closePath();
  }
  function glowAt(g, r, ci, a) {
    if (a <= 0.003) return;
    const h = hueAt(ci).h, gr = g.createRadialGradient(0, 0, 0, 0, 0, r);
    gr.addColorStop(0, `hsla(${h},74%,58%,${a})`); gr.addColorStop(0.4, `hsla(${h},74%,58%,${a * 0.42})`); gr.addColorStop(1, `hsla(${h},74%,58%,0)`);
    g.fillStyle = gr; g.fillRect(-r, -r, r * 2, r * 2);
  }
  const W = a => `rgba(255,255,255,${Math.max(0, Math.min(1, a)).toFixed(3)})`;

  /* one orb at (x, y), radius r. s: { t, seed, match, frac (1 full .. 0 gone), light (in its last light), noTimer, lw (1 line unit) } */
  PM.drawOrb = function (g, x, y, r0, ci, O, s) {
    const t = s.t, lw = s.lw || 1, frac = s.noTimer ? 1 : Math.max(0, s.frac);
    const fl = s.light ? 1 - O.lastFlicker * 0.5 * (1 + Math.sin(t * 26)) * 0.5 : 1;   // the last light flickers
    const r = r0 * O.size * (1 + Math.sin(t * 4.2 + s.seed) * O.breathe) * (1 + O.pulse * 0.12 * Math.pow(Math.max(0, Math.sin(t * Math.PI * 2 * 1.1)), 8));
    g.save(); g.translate(x, y);
    glowAt(g, r * O.glowSize, ci, 0.24 * glowGain(ci) * O.glow * fl);
    // rays behind it
    if (O.rays > 0) {
      g.save(); g.rotate(t * O.raySpin + s.seed); g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 6; i++) {
        const a = i * TAU / 6, L = r * O.rayLen, gr = g.createLinearGradient(0, 0, Math.cos(a) * L, Math.sin(a) * L);
        gr.addColorStop(0, col(ci, 1.3, 0.5 * O.rays * fl)); gr.addColorStop(1, col(ci, 1.3, 0));
        g.fillStyle = gr; g.beginPath(); g.moveTo(Math.cos(a - 0.09) * r * 0.6, Math.sin(a - 0.09) * r * 0.6); g.lineTo(Math.cos(a) * L, Math.sin(a) * L); g.lineTo(Math.cos(a + 0.09) * r * 0.6, Math.sin(a + 0.09) * r * 0.6); g.closePath(); g.fill();
      }
      g.restore();
    }
    // the timer ring
    if (O.ring !== 'none') {
      const R = r * O.ringR, w = lw * O.ringW;
      g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round';
      if (O.ring === 'arc') {
        g.strokeStyle = col(ci, 1, O.ringTrack); g.beginPath(); g.arc(0, 0, R, 0, TAU); g.stroke();
        g.strokeStyle = col(ci, 1.25, O.ringA * fl); g.beginPath(); g.arc(0, 0, R, -Math.PI / 2, -Math.PI / 2 + TAU * frac); g.stroke();
      } else if (O.ring === 'hex') {   // a hexagon traced round it, emptying
        const v = hexPts(R, -Math.PI / 2, 0); g.strokeStyle = col(ci, 1, O.ringTrack); shape(g, v, 0); g.stroke();
        g.strokeStyle = col(ci, 1.25, O.ringA * fl); g.beginPath(); g.moveTo(v[0][0], v[0][1]);
        const n = frac * 6; for (let i = 1; i <= 6; i++) { const k = Math.min(1, n - (i - 1)); if (k <= 0) break; const a = v[i - 1], b = v[i % 6]; g.lineTo(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k); }
        g.stroke();
      } else if (O.ring === 'segments') {   // six pieces, going out one by one
        for (let i = 0; i < 6; i++) {
          const a0 = -Math.PI / 2 + i * TAU / 6 + 0.12, a1 = a0 + TAU / 6 - 0.24, on = frac * 6 - i;
          g.strokeStyle = on >= 1 ? col(ci, 1.25, O.ringA * fl) : on > 0 ? col(ci, 1.25, O.ringA * on * fl) : col(ci, 1, O.ringTrack);
          g.beginPath(); g.arc(0, 0, R, a0, a1); g.stroke();
        }
      } else if (O.ring === 'dots') {
        const n = 18;
        for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + i * TAU / n, on = i / n < frac; g.fillStyle = on ? col(ci, 1.3, O.ringA * fl) : col(ci, 1, O.ringTrack); g.beginPath(); g.arc(Math.cos(a) * R, Math.sin(a) * R, w * (on ? 0.55 : 0.4), 0, TAU); g.fill(); }
      }
      g.lineCap = 'butt';
    }
    // a second shell, turning the other way
    if (O.shell > 0) {
      g.save(); g.rotate(t * O.shellSpin + s.seed * 2); g.strokeStyle = col(ci, 1.35, O.shell * fl); g.lineWidth = lw * O.shellW;
      const v = hexPts(r * O.shellSize, 0, 0); g.beginPath();
      for (let i = 0; i < 6; i++) { const a = v[i], b = v[(i + 1) % 6]; g.moveTo(a[0] + (b[0] - a[0]) * 0.18, a[1] + (b[1] - a[1]) * 0.18); g.lineTo(a[0] + (b[0] - a[0]) * 0.82, a[1] + (b[1] - a[1]) * 0.82); }   // broken at the corners
      g.stroke(); g.restore();
    }
    // the body
    const rot = t * O.spin + s.seed, v = hexPts(r, rot, O.round);
    shape(g, v, O.round); g.fillStyle = col(ci, 1, O.fill * fl); g.fill();
    g.save(); shape(g, v, O.round); g.clip();
    if (O.facets > 0) for (let i = 0; i < 6; i++) {   // each face lit by the way it faces the light (top left)
      const a = v[i], b = v[(i + 1) % 6], nx = (a[0] + b[0]) / 2, ny = (a[1] + b[1]) / 2, d = (nx * -0.6 + ny * -0.8) / (Math.hypot(nx, ny) || 1);
      g.fillStyle = d > 0 ? W(d * 0.35 * O.facets) : `rgba(0,0,0,${(-d * 0.4 * O.facets).toFixed(3)})`;
      g.beginPath(); g.moveTo(0, 0); g.lineTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.closePath(); g.fill();
    }
    if (O.light > 0) { const gr = g.createRadialGradient(-r * 0.35, -r * 0.4, 0, -r * 0.35, -r * 0.4, r * 0.9); gr.addColorStop(0, W(0.45 * O.light)); gr.addColorStop(1, W(0)); g.fillStyle = gr; g.fillRect(-r, -r, 2 * r, 2 * r); }
    if (O.glint > 0) {   // a band of light passing over it now and then
      const p = ((t * O.glintSpeed + s.seed * 0.1) % 2) - 0.5, gx = (p * 2 - 1) * r * 1.6, gr = g.createLinearGradient(gx - r * 0.4, -r, gx + r * 0.4, r);
      gr.addColorStop(0, W(0)); gr.addColorStop(0.5, W(0.6 * O.glint)); gr.addColorStop(1, W(0)); g.fillStyle = gr; g.fillRect(-r, -r, 2 * r, 2 * r);
    }
    g.restore();
    if (O.rim > 0) { g.strokeStyle = W(0.5 * O.rim * fl); g.lineWidth = lw * 1.1; shape(g, hexPts(r * 0.8, rot, O.round), O.round); g.stroke(); }
    if (O.edge > 0) { g.strokeStyle = col(ci, 1.45, O.edge * fl); g.lineWidth = lw * O.edgeW; g.lineJoin = 'round'; shape(g, v, O.round); g.stroke(); }
    // the core: white-hot when you're wearing its colour
    if (O.core > 0) {
      const cr = r * O.coreSize, a = (s.match ? 1 : 0.4) * O.core * fl;
      if (O.coreGlow > 0) { const gr = g.createRadialGradient(0, 0, 0, 0, 0, cr * 2.2); gr.addColorStop(0, W(0.5 * O.coreGlow * a)); gr.addColorStop(1, W(0)); g.fillStyle = gr; g.fillRect(-cr * 2.2, -cr * 2.2, cr * 4.4, cr * 4.4); }
      g.fillStyle = W(a);
      if (O.coreShape === 'dot') { g.beginPath(); g.arc(0, 0, cr * 0.7, 0, TAU); g.fill(); }
      else if (O.coreShape === 'star') { g.beginPath(); for (let i = 0; i < 12; i++) { const q = rot * -1.5 + i * TAU / 12, R = i % 2 ? cr * 0.38 : cr; i ? g.lineTo(Math.cos(q) * R, Math.sin(q) * R) : g.moveTo(Math.cos(q) * R, Math.sin(q) * R); } g.closePath(); g.fill(); }
      else { shape(g, hexPts(cr, rot, O.round), O.round); g.fill(); }
    }
    // sparks in orbit
    if (O.sparks > 0) {
      const n = Math.round(O.sparks), R = r * O.sparkR;
      for (let i = 0; i < n; i++) {
        const a = t * O.sparkSpeed * (i % 2 ? -1 : 1) + i * TAU / n + s.seed, rr = R * (1 + 0.12 * Math.sin(t * 3 + i));
        g.fillStyle = W(0.85 * fl); g.beginPath(); g.arc(Math.cos(a) * rr, Math.sin(a) * rr, lw * O.sparkSize, 0, TAU); g.fill();
      }
    }
    g.restore();
    // not your colour: a dashed halo turning round it
    if (O.halo && !s.match) {
      g.save(); g.strokeStyle = col(ci, 1, 0.3); g.lineWidth = lw * 2; g.setLineDash([9 * lw, 12 * lw]); g.lineDashOffset = -t * 45;
      g.beginPath(); g.arc(x, y, r * 2.5, 0, TAU); g.stroke(); g.restore();
    }
  };
})();
