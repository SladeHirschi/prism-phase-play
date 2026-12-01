'use strict';
/* Prism Phase mobile — faces.js   the shop's other faces

   Each is drawn on the cube's front, centred at 0,0, s = half the cube.
   Same rule as draw.js's own: dark inset shapes with a light lip, in the
   cube's own colour (a skin never changes the colour; colour is the game).
   o: { lookX, lookY (-1..1, where it's going), t (seconds), cracks, corner }. */
(function () {
  const { ink, inset, circ, rr } = PM.faceKit, TAU = Math.PI * 2;
  const look = (o, s, k) => [(o.lookX || 0) * s * k, (o.lookY || 0) * s * k];
  const lit = (g, ci, a = 0.95) => { g.fillStyle = col(ci, 1.55, a); };
  const poly = (g, pts) => () => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
  const line = (g, ci, o, w, draw) => { g.strokeStyle = ink(ci, o); g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); draw(); g.stroke(); };
  // a blink every few seconds, from the time: 1 open, 0 shut
  const blink = (o, every = 3.7) => { const p = ((o.t || 0) % every) / every; return p > 0.96 ? Math.abs(p - 0.98) / 0.02 : 1; };

  Object.assign(PM.FACES, {
    smile(g, s, ci, o) {
      const b = blink(o);
      for (const x of [-0.3, 0.3]) inset(g, ci, o, () => { g.beginPath(); g.ellipse(x * s, -s * 0.18, s * 0.11, s * 0.13 * b + 0.5, 0, 0, TAU); });
      line(g, ci, o, s * 0.1, () => g.arc(0, s * 0.05, s * 0.32, 0.2 * Math.PI, 0.8 * Math.PI));
    },
    sleepy(g, s, ci, o) {
      for (const x of [-0.3, 0.3]) line(g, ci, o, s * 0.09, () => g.arc(x * s, -s * 0.2, s * 0.15, 0.15 * Math.PI, 0.85 * Math.PI));
      inset(g, ci, o, circ(g, s * 0.05, s * 0.3, s * 0.08));
    },
    wink(g, s, ci, o) {
      inset(g, ci, o, circ(g, -s * 0.3, -s * 0.15, s * 0.15));
      line(g, ci, o, s * 0.09, () => { g.moveTo(s * 0.16, -s * 0.15); g.lineTo(s * 0.46, -s * 0.15); });
      line(g, ci, o, s * 0.09, () => g.arc(0, s * 0.1, s * 0.25, 0.25 * Math.PI, 0.75 * Math.PI));
    },
    shades(g, s, ci, o) {
      inset(g, ci, o, () => { g.beginPath(); rr(g, -s * 0.66, -s * 0.38, s * 0.58, s * 0.36, s * 0.14); rr(g, s * 0.08, -s * 0.38, s * 0.58, s * 0.36, s * 0.14); g.rect(-s * 0.1, -s * 0.3, s * 0.2, s * 0.07); });
      g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.ellipse(-s * 0.48, -s * 0.28, s * 0.12, s * 0.04, -0.4, 0, TAU); g.ellipse(s * 0.26, -s * 0.28, s * 0.12, s * 0.04, -0.4, 0, TAU); g.fill();
    },
    heart(g, s, ci, o) {
      const k = 1 + 0.06 * Math.max(0, Math.sin((o.t || 0) * 6)) ** 8;   // a beat now and then
      inset(g, ci, o, () => { g.beginPath(); g.save(); g.scale(k, k); g.moveTo(0, s * 0.42); g.bezierCurveTo(-s * 0.75, -s * 0.05, -s * 0.35, -s * 0.65, 0, -s * 0.28); g.bezierCurveTo(s * 0.35, -s * 0.65, s * 0.75, -s * 0.05, 0, s * 0.42); g.restore(); });
    },
    star(g, s, ci, o) {
      const pts = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = (i % 2 ? 0.25 : 0.6) * s; pts.push([Math.cos(a) * r, Math.sin(a) * r + s * 0.04]); }
      inset(g, ci, o, poly(g, pts));
    },
    bolt(g, s, ci, o) { inset(g, ci, o, poly(g, [[0.12, -0.62], [-0.38, 0.08], [-0.04, 0.08], [-0.16, 0.62], [0.38, -0.12], [0.04, -0.12]].map(([x, y]) => [x * s, y * s]))); },
    moon(g, s, ci, o) { inset(g, ci, o, () => { g.beginPath(); g.arc(0, 0, s * 0.5, 0, TAU); g.arc(s * 0.22, -s * 0.12, s * 0.42, 0, TAU, true); }, 'evenodd'); },
    target(g, s, ci, o) {
      inset(g, ci, o, () => { g.beginPath(); for (const r of [0.58, 0.42, 0.26]) { g.moveTo(r * s, 0); g.arc(0, 0, r * s, 0, TAU); } }, 'evenodd');
      lit(g, ci); g.beginPath(); g.arc(0, 0, s * 0.1, 0, TAU); g.fill();
    },
    gem(g, s, ci, o) {
      inset(g, ci, o, poly(g, [[0, -0.55], [0.42, -0.1], [0, 0.55], [-0.42, -0.1]].map(([x, y]) => [x * s, y * s])));
      g.strokeStyle = col(ci, 1.5, 0.6); g.lineWidth = 1; g.beginPath(); g.moveTo(-s * 0.42, -s * 0.1); g.lineTo(s * 0.42, -s * 0.1); g.moveTo(0, -s * 0.55); g.lineTo(0, s * 0.55); g.stroke();
    },
    dizzy(g, s, ci, o) {
      for (const x of [-0.3, 0.3]) line(g, ci, o, s * 0.08, () => { const c = x * s, y = -s * 0.15, a = s * 0.13; g.moveTo(c - a, y - a); g.lineTo(c + a, y + a); g.moveTo(c + a, y - a); g.lineTo(c - a, y + a); });
      line(g, ci, o, s * 0.08, () => { g.moveTo(-s * 0.25, s * 0.3); for (let i = 1; i <= 4; i++) g.lineTo(-s * 0.25 + i * s * 0.125, s * (i % 2 ? 0.22 : 0.3)); });
    },
    cat(g, s, ci, o) {
      const [lx] = look(o, s, 0.06), b = blink(o, 4.3);
      for (const x of [-0.3, 0.3]) {
        inset(g, ci, o, () => { g.beginPath(); g.ellipse(x * s, -s * 0.15, s * 0.19, s * 0.13 * b + 0.5, 0, 0, TAU); });
        lit(g, ci, 0.9); g.beginPath(); g.ellipse(x * s + lx, -s * 0.15, s * 0.035, s * 0.11 * b, 0, 0, TAU); g.fill();
      }
      line(g, ci, o, s * 0.06, () => { g.moveTo(-s * 0.12, s * 0.2); g.quadraticCurveTo(-s * 0.06, s * 0.3, 0, s * 0.2); g.quadraticCurveTo(s * 0.06, s * 0.3, s * 0.12, s * 0.2); });
    },
    robot(g, s, ci, o) {
      const on = 0.6 + 0.4 * Math.sin((o.t || 0) * 5);
      for (const x of [-0.3, 0.3]) { inset(g, ci, o, () => rr(g, x * s - s * 0.15, -s * 0.38, s * 0.3, s * 0.24, s * 0.04)); lit(g, ci, on); g.fillRect(x * s - s * 0.07, -s * 0.3, s * 0.14, s * 0.08); }
      inset(g, ci, o, () => rr(g, -s * 0.38, s * 0.08, s * 0.76, s * 0.26, s * 0.05));
      g.strokeStyle = col(ci, 1.3, 0.5); g.lineWidth = 1; g.beginPath(); for (let i = 1; i < 5; i++) { const x = -s * 0.38 + i * s * 0.152; g.moveTo(x, s * 0.1); g.lineTo(x, s * 0.32); } g.stroke();
    },
    ninja(g, s, ci, o) {
      const [lx, ly] = look(o, s, 0.06);
      inset(g, ci, o, () => rr(g, -s * 1.02, -s * 0.38, s * 2.04, s * 0.34, s * 0.04));
      lit(g, ci); for (const x of [-0.3, 0.3]) { g.beginPath(); g.ellipse(x * s + lx, -s * 0.21 + ly, s * 0.11, s * 0.06, 0, 0, TAU); g.fill(); }
    },
    owl(g, s, ci, o) {
      const [lx, ly] = look(o, s, 0.1), b = blink(o, 5.1);
      for (const x of [-0.3, 0.3]) {
        inset(g, ci, o, circ(g, x * s, -s * 0.1, s * 0.26));
        g.fillStyle = 'rgba(255,255,255,0.9)'; g.beginPath(); g.ellipse(x * s + lx, -s * 0.1 + ly, s * 0.12, s * 0.12 * b + 0.3, 0, 0, TAU); g.fill();
      }
      inset(g, ci, o, poly(g, [[-s * 0.08, s * 0.2], [s * 0.08, s * 0.2], [0, s * 0.36]]));
    },
    angry(g, s, ci, o) {
      for (const sg of [-1, 1]) inset(g, ci, o, poly(g, [[sg * s * 0.12, -s * 0.12], [sg * s * 0.52, -s * 0.32], [sg * s * 0.48, -s * 0.06], [sg * s * 0.16, 0.0 * s]]));
      line(g, ci, o, s * 0.09, () => g.arc(0, s * 0.48, s * 0.22, 1.2 * Math.PI, 1.8 * Math.PI));
    },
    cute(g, s, ci, o) {
      const b = blink(o, 3.3);
      for (const x of [-0.32, 0.32]) {
        inset(g, ci, o, () => { g.beginPath(); g.ellipse(x * s, -s * 0.12, s * 0.12, s * 0.16 * b + 0.5, 0, 0, TAU); });
        g.fillStyle = 'rgba(255,255,255,0.85)'; g.beginPath(); g.arc(x * s + s * 0.04, -s * 0.18, s * 0.04 * b, 0, TAU); g.fill();
        g.fillStyle = col(ci, 1.45, 0.45); g.beginPath(); g.ellipse(x * s * 1.45, s * 0.14, s * 0.1, s * 0.05, 0, 0, TAU); g.fill();   // blush
      }
      line(g, ci, o, s * 0.06, () => { g.moveTo(-s * 0.08, s * 0.12); g.quadraticCurveTo(0, s * 0.2, s * 0.08, s * 0.12); });
    },
    triclops(g, s, ci, o) {
      const [lx, ly] = look(o, s, 0.05);
      for (const [x, y, r] of [[-0.36, -0.08, 0.14], [0, -0.32, 0.16], [0.36, -0.08, 0.14]]) {
        inset(g, ci, o, circ(g, x * s, y * s, r * s)); lit(g, ci); g.beginPath(); g.arc(x * s + lx, y * s + ly, r * s * 0.42, 0, TAU); g.fill();
      }
    },
    spiral(g, s, ci, o) {
      const a0 = (o.t || 0) * 2.4;
      line(g, ci, o, s * 0.08, () => { for (let i = 0; i <= 60; i++) { const a = a0 + i * 0.3, r = s * 0.04 + i * s * 0.0088; const x = Math.cos(a) * r, y = Math.sin(a) * r; i ? g.lineTo(x, y) : g.moveTo(x, y); } });
    },
    dots(g, s, ci, o) { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) inset(g, ci, o, circ(g, i * s * 0.36, j * s * 0.36, s * 0.1)); },
    stripes(g, s, ci, o) {
      g.save(); rr(g, -s, -s, s * 2, s * 2, s * (o.corner || 0.3)); g.clip();
      inset(g, ci, o, () => { g.beginPath(); for (let k = -3; k <= 3; k++) { const x = k * s * 0.5; g.moveTo(x - s * 1.2, s * 1.2); g.lineTo(x - s * 1.2 + s * 0.16, s * 1.2); g.lineTo(x + s * 1.2 + s * 0.16, -s * 1.2); g.lineTo(x + s * 1.2, -s * 1.2); g.closePath(); } });
      g.restore();
    },
    arrow(g, s, ci, o) {
      const a = Math.hypot(o.lookX || 0, o.lookY || 0) > 0.05 ? Math.atan2(o.lookY || 0, o.lookX || 0) : -Math.PI / 2;
      g.save(); g.rotate(a + Math.PI / 2);
      inset(g, ci, o, poly(g, [[0, -0.55], [0.42, -0.05], [0.16, -0.05], [0.16, 0.48], [-0.16, 0.48], [-0.16, -0.05], [-0.42, -0.05]].map(([x, y]) => [x * s, y * s])));
      g.restore();
    },
    hexeye(g, s, ci, o) {
      const [lx, ly] = look(o, s, 0.1), h = [];
      for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + i * Math.PI / 3; h.push([Math.cos(a) * s * 0.48, Math.sin(a) * s * 0.48]); }
      inset(g, ci, o, poly(g, h)); lit(g, ci); g.beginPath(); g.arc(lx, ly, s * 0.16, 0, TAU); g.fill();
    },
    pyramid(g, s, ci, o) {
      const [lx, ly] = look(o, s, 0.04);
      inset(g, ci, o, poly(g, [[0, -s * 0.55], [s * 0.55, s * 0.42], [-s * 0.55, s * 0.42]]));
      g.fillStyle = 'rgba(255,255,255,0.9)'; g.beginPath(); g.ellipse(lx, s * 0.08 + ly, s * 0.17, s * 0.1, 0, 0, TAU); g.fill();
      g.fillStyle = ink(ci, o); g.beginPath(); g.arc(lx, s * 0.08 + ly, s * 0.06, 0, TAU); g.fill();
    },
    mask(g, s, ci, o) {
      inset(g, ci, o, () => {
        g.beginPath(); g.moveTo(0, -s * 0.12);
        g.bezierCurveTo(-s * 0.3, -s * 0.48, -s * 0.85, -s * 0.42, -s * 0.72, -s * 0.05); g.bezierCurveTo(-s * 0.6, s * 0.2, -s * 0.2, s * 0.15, 0, 0);
        g.bezierCurveTo(s * 0.2, s * 0.15, s * 0.6, s * 0.2, s * 0.72, -s * 0.05); g.bezierCurveTo(s * 0.85, -s * 0.42, s * 0.3, -s * 0.48, 0, -s * 0.12);
      });
      lit(g, ci, 0.9); for (const x of [-0.38, 0.38]) { g.beginPath(); g.ellipse(x * s, -s * 0.12, s * 0.12, s * 0.07, 0, 0, TAU); g.fill(); }
    },
    scanner(g, s, ci, o) {   // the visor with a light sweeping along it
      const sw = s * 1.3, sh = s * 0.26, sy = -s * 0.32, x = Math.sin((o.t || 0) * 3) * (sw / 2 - sh * 0.5);
      inset(g, ci, o, () => rr(g, -sw / 2, sy, sw, sh, sh / 2));
      g.save(); rr(g, -sw / 2, sy, sw, sh, sh / 2); g.clip();
      const gr = g.createRadialGradient(x, sy + sh / 2, 0, x, sy + sh / 2, sh * 1.6); gr.addColorStop(0, col(ci, 1.7, 1)); gr.addColorStop(1, col(ci, 1.7, 0));
      g.fillStyle = gr; g.fillRect(-sw / 2, sy, sw, sh); g.restore();
    },
    pixel(g, s, ci, o) {
      const P = ['.......', '.X...X.', '.X...X.', '.......', 'X.....X', '.XXXXX.'], u = s * 0.15;
      inset(g, ci, o, () => { g.beginPath(); P.forEach((r, j) => [...r].forEach((c, i) => { if (c === 'X') g.rect((i - 3.5) * u, (j - 3.2) * u, u, u); })); });
    },
    crown(g, s, ci, o) {
      inset(g, ci, o, poly(g, [[-0.5, 0.25], [-0.5, -0.35], [-0.25, -0.05], [0, -0.45], [0.25, -0.05], [0.5, -0.35], [0.5, 0.25]].map(([x, y]) => [x * s, y * s])));
      lit(g, ci); for (const x of [-0.5, 0, 0.5]) { g.beginPath(); g.arc(x * s, (x ? -0.4 : -0.5) * s, s * 0.06, 0, TAU); g.fill(); }
    },
    flower(g, s, ci, o) {
      const a0 = (o.t || 0) * 0.6;
      inset(g, ci, o, () => { g.beginPath(); for (let i = 0; i < 6; i++) { const a = a0 + i * TAU / 6; g.moveTo(Math.cos(a) * s * 0.3 + s * 0.17, Math.sin(a) * s * 0.3); g.ellipse(Math.cos(a) * s * 0.3, Math.sin(a) * s * 0.3, s * 0.17, s * 0.17, 0, 0, TAU); } });
      lit(g, ci); g.beginPath(); g.arc(0, 0, s * 0.15, 0, TAU); g.fill();
    },
    ghost(g, s, ci, o) {
      const [lx, ly] = look(o, s, 0.05);
      for (const x of [-0.26, 0.26]) inset(g, ci, o, () => { g.beginPath(); g.ellipse(x * s + lx, -s * 0.15 + ly, s * 0.12, s * 0.2, 0, 0, TAU); });
      inset(g, ci, o, () => { g.beginPath(); g.ellipse(0, s * 0.3, s * 0.1, s * 0.13, 0, 0, TAU); });
    },
    skull(g, s, ci, o) {
      for (const x of [-0.27, 0.27]) inset(g, ci, o, () => { g.beginPath(); g.ellipse(x * s, -s * 0.18, s * 0.19, s * 0.17, 0, 0, TAU); });
      inset(g, ci, o, poly(g, [[0, s * 0.02], [s * 0.09, s * 0.17], [-s * 0.09, s * 0.17]]));
      inset(g, ci, o, () => { g.beginPath(); for (let i = -2; i <= 2; i++) g.rect(i * s * 0.12 - s * 0.045, s * 0.28, s * 0.09, s * 0.18); });
    },
    glitch(g, s, ci, o) {   // the visor, torn sideways now and then
      const t = o.t || 0, on = (t * 1.7) % 1 > 0.86, j = on ? Math.sin(t * 97) * s * 0.14 : 0, sw = s * 0.72, sh = s * 0.3;
      inset(g, ci, o, () => { g.beginPath(); g.rect(-sw / 2 + j, -s * 0.3, sw, sh * 0.45); g.rect(-sw / 2 - j, -s * 0.3 + sh * 0.55, sw, sh * 0.45); });
      if (on) { g.fillStyle = col((ci + 2) % 6, 1.5, 0.55); g.fillRect(-sw / 2 + j * 1.6, -s * 0.12, sw * 0.6, s * 0.05); }
    },
    monocle(g, s, ci, o) {
      const [lx, ly] = look(o, s, 0.06);
      inset(g, ci, o, () => { g.beginPath(); g.arc(s * 0.3, -s * 0.15, s * 0.24, 0, TAU); g.arc(s * 0.3, -s * 0.15, s * 0.16, 0, TAU, true); }, 'evenodd');
      lit(g, ci); g.beginPath(); g.arc(s * 0.3 + lx, -s * 0.15 + ly, s * 0.08, 0, TAU); g.fill();
      inset(g, ci, o, circ(g, -s * 0.3 + lx, -s * 0.15 + ly, s * 0.1));
      line(g, ci, o, s * 0.04, () => { g.moveTo(s * 0.5, -s * 0.02); g.quadraticCurveTo(s * 0.62, s * 0.3, s * 0.45, s * 0.55); });
    },
    grumpy(g, s, ci, o) {
      for (const x of [-0.3, 0.3]) inset(g, ci, o, () => rr(g, x * s - s * 0.14, -s * 0.22, s * 0.28, s * 0.12, s * 0.05));
      line(g, ci, o, s * 0.07, () => { g.moveTo(-s * 0.3, s * 0.28); for (let i = 1; i <= 6; i++) g.lineTo(-s * 0.3 + i * s * 0.1, s * (i % 2 ? 0.2 : 0.28)); });
    },
    rune(g, s, ci, o) {   // a glowing sigil that breathes
      const a = 0.55 + 0.45 * Math.sin((o.t || 0) * 2.2);
      g.strokeStyle = col(ci, 1.6, a); g.lineWidth = s * 0.07; g.lineCap = 'round'; g.lineJoin = 'round';
      g.beginPath(); g.moveTo(0, -s * 0.55); g.lineTo(0, s * 0.55); g.moveTo(-s * 0.35, -s * 0.25); g.lineTo(0, 0); g.lineTo(s * 0.35, -s * 0.25); g.moveTo(-s * 0.35, s * 0.3); g.lineTo(0, s * 0.1); g.lineTo(s * 0.35, s * 0.3); g.stroke();
      g.beginPath(); g.arc(0, 0, s * 0.58, 0, TAU); g.lineWidth = s * 0.03; g.stroke();
    },
    void(g, s, ci, o) {   // a hole with stars turning in it
      inset(g, ci, o, circ(g, 0, 0, s * 0.5));
      g.save(); g.beginPath(); g.arc(0, 0, s * 0.48, 0, TAU); g.clip(); g.rotate((o.t || 0) * 0.5);
      g.fillStyle = 'rgba(255,255,255,0.85)'; for (let i = 0; i < 9; i++) { const a = i * 2.4, r = (0.12 + (i % 4) * 0.09) * s; g.beginPath(); g.arc(Math.cos(a) * r, Math.sin(a) * r, s * (i % 3 ? 0.025 : 0.04), 0, TAU); g.fill(); }
      g.restore();
    },
  });
})();
