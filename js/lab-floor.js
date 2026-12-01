'use strict';
/* THE LAB FLOOR — desktop's chosen floor (../prism js/bg-lab.js GAME_PRESET, the lab's
   "Far: thin lines", 2026-11-28), drawn here in screen space. Replaces draw.js floor()
   while LK.labFloor is on; set it false in look.js to go back to the phone's own floor.
   Thin lines leaning to your colour, a theme-tinted radial glow, a vignette, slow drift,
   and the swap ripple lighting the lines it crosses (the phone's own reach and light). */
(function () {
  const P0 = {
    lineA: 0.1, lineW: 1.1, lineTheme: 0.4, floor: '#17181c', floorTheme: 0.12,
    gradA: '#203050', gradB: '#07080c', gradAmt: 0.37, gradTheme: 0.17, vig: 0.5, drift: 0.275,   // drift halved 2026-11-28
   
  };
  /* each row's shape, at the phone's old floor sizes (look.js rows: patternSize, scaled as draw.js lattice());
     the factor turns that size into this file's shape size: a brick there is sz wide, here s*1.5; row 4's
     squares were 32 a side, here they're turned 45° so their diagonal is 32√2 */
  /* 2026-11-29: rows 2-4 are desktop's new shapes (herringbone, tristar, pythagorean squares), at desktop's
     sizes relative to cairo (desktop GAME_ROWS); the old: 2 bricks 64·⅔, 3 tri 64, 4 square45 32·√2 */
  const ROWS = { 2: ['herring', 60, 1], 3: ['tristar', 75, 1], 4: ['pythag', 48, 1], 5: ['cairo', 62, 1], 6: ['hex', 44, 1] };

  const hex = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const css = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a === undefined ? 1 : a})`;
  function ciRgb(ci, lMul) {
    const c = hueAt(ci), s = c.s / 100, l = Math.min(0.95, c.l * (lMul || 1) / 100), q = s * Math.min(l, 1 - l);
    const f = n => { const k = (n + c.h / 30) % 12; return 255 * (l - q * Math.max(-1, Math.min(k - 3, 9 - k, 1))); };
    return [f(0), f(8), f(4)];
  }
  // red as the background wears it: rose (blended into the blue-grey floor, the palette's red read alarm-pink)
  function bgRgb(ci) { const c = hueAt(ci); return c.h < 20 || c.h > 330 ? mix(ciRgb(ci), [190, 120, 130], 0.55) : ciRgb(ci); }

  /* one repeat of each shape: [width, height, polygons at (ox, oy)] (desktop bg-lab.js shape()) */
  function shape(p, s) {
    if (p === 'bricks') { const w = s * 1.5, h = s * 0.75, R = (x, y) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
      return [w, h * 2, (ox, oy) => [R(ox, oy), R(ox - w / 2, oy + h)]]; }
    if (p === 'tri') { const h = s * Math.sqrt(3) / 2;
      return [s, h * 2, (ox, oy) => [
        [[ox, oy + h], [ox + s / 2, oy], [ox + s, oy + h]], [[ox + s / 2, oy], [ox + 1.5 * s, oy], [ox + s, oy + h]],
        [[ox, oy + h], [ox + s, oy + h], [ox + s / 2, oy + 2 * h]], [[ox + s / 2, oy + 2 * h], [ox + s, oy + h], [ox + 1.5 * s, oy + 2 * h]]]]; }
    if (p === 'square45') { const r = s / 2, D = (cx, cy) => [[cx, cy - r], [cx + r, cy], [cx, cy + r], [cx - r, cy]];
      return [s, s, (ox, oy) => [D(ox, oy), D(ox + r, oy + r)]]; }
    if (p === 'herring') { const u = s / 2, R = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
      return [4 * u, 4 * u, (ox, oy) => [0, 1, 2, 3].flatMap(k => [R(ox + k * u, oy + k * u, 2 * u, u), R(ox + k * u, oy + (k + 1) * u, u, 2 * u)])]; }
    if (p === 'pythag') { const u = s / 2, P = 5 * u, pts = [];
      for (let m = -3; m <= 4; m++) for (let n = -3; n <= 4; n++) { const x = (2 * m - n) * u, y = (m + 2 * n) * u; if (x >= 0 && x < P - 1e-6 && y >= 0 && y < P - 1e-6) pts.push([x, y]); }
      const Q = (x, y, w) => [[x, y], [x + w, y], [x + w, y + w], [x, y + w]];
      return [P, P, (ox, oy) => pts.flatMap(([x, y]) => [Q(ox + x, oy + y, 2 * u), Q(ox + x + u, oy + y + 2 * u, u)])]; }
    if (p === 'tristar') { const r = s / 2, tw = Math.sqrt(3) * r;   // a big triangle and three flat ones in every hex
      const T3 = (cx, cy) => { const v = [0, 1, 2, 3, 4, 5].map(i => { const a = Math.PI / 6 + i * Math.PI / 3; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; });
        return [[v[1], v[3], v[5]], [v[1], v[2], v[3]], [v[3], v[4], v[5]], [v[5], v[0], v[1]]]; };
      return [tw, 3 * r, (ox, oy) => [...T3(ox, oy), ...T3(ox + tw / 2, oy + 1.5 * r)]]; }
    if (p === 'hex') { const r = s / 2, tw = Math.sqrt(3) * r, H = (cx, cy) => [0, 1, 2, 3, 4, 5].map(i => { const a = Math.PI / 6 + i * Math.PI / 3; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; });
      return [tw, 3 * r, (ox, oy) => [H(ox, oy), H(ox + tw / 2, oy + 1.5 * r)]]; }
    const Lc = s, a = Lc * (Math.sqrt(7) - 1) / 3;   // cairo
    const bars = (x, y, odd) => { const cx = x + Lc / 2, cy = y + Lc / 2; return odd ? [[cx, cy - a / 2], [cx, cy + a / 2]] : [[cx - a / 2, cy], [cx + a / 2, cy]]; };
    return [2 * Lc, 2 * Lc, (ox, oy) => {
      const out = [];
      for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
        const x = ox + i * Lc, y = oy + j * Lc, odd = (i + j) & 1, [b1, b2] = bars(x, y, odd);
        if (!odd) out.push([[x, y], b1, b2, [x + Lc, y], bars(x, y - Lc, 1)[1]], [[x, y + Lc], b1, b2, [x + Lc, y + Lc], bars(x, y + Lc, 1)[0]]);
        else out.push([[x, y], b1, b2, [x, y + Lc], bars(x - Lc, y, 0)[1]], [[x + Lc, y], b1, b2, [x + Lc, y + Lc], bars(x + Lc, y, 0)[0]]);
      }
      return out;
    }];
  }

  /* the lines as white tiles in screen px (one thin for the floor, one thick for the ripple), tinted on use */
  let T = null;
  function tiles(G, row) {
    const k = G.view.k, dpr = G.dpr, [p, s0, f] = ROWS[row] || ROWS[3], s = s0 * Math.max(0.6, k * 1.6) * f, key = [p, s, dpr].join();
    if (T && T.key === key) return T;
    const [pw, ph, polys] = shape(p, s), n = Math.max(2, Math.ceil(300 / Math.max(pw, ph)));
    const W = pw * n, H = ph * n, mk = lw => {
      const c = document.createElement('canvas'); c.width = Math.ceil(W * dpr); c.height = Math.ceil(H * dpr);
      const x = c.getContext('2d'); x.scale(c.width / W, c.height / H); x.strokeStyle = '#fff'; x.lineJoin = 'round'; x.lineCap = 'round'; x.lineWidth = lw;
      x.beginPath();
      for (let j = -2; j <= n + 1; j++) for (let i = -2; i <= n + 1; i++) for (const q of polys(i * pw, j * ph)) { q.forEach(([a, b], m) => (m ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath(); }
      x.stroke(); return c;
    };
    const lw = Math.max(0.6, P0.lineW * k);
    T = { key, W, H, thin: mk(lw), thick: mk(Math.max(1.6, lw * 2)), tint: {} };
    return T;
  }
  function tinted(name, c) {
    const id = name + (c[0] >> 2) + ',' + (c[1] >> 2) + ',' + (c[2] >> 2);
    if (T.tint[id]) return T.tint[id];
    for (const o in T.tint) if (o.startsWith(name)) delete T.tint[o];
    const src = T[name], cv = document.createElement('canvas'); cv.width = src.width; cv.height = src.height;
    const x = cv.getContext('2d'); x.drawImage(src, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = css(c); x.fillRect(0, 0, cv.width, cv.height);
    return (T.tint[id] = cv);
  }
  function fillLines(g, cv, ox, oy, W, H, alpha) {
    const pat = g.createPattern(cv, 'repeat');
    pat.setTransform(new DOMMatrix().translate(ox, oy).scale(T.W / cv.width, T.H / cv.height));
    g.save(); g.globalAlpha = alpha; g.fillStyle = pat; g.fillRect(0, 0, W, H); g.restore();
  }

  /* THE INTRO: every edge grows out from its middle, nearer the cube first, bright while new, with a light
     on each growing tip (desktop LevelIntro._drawGrid), ending on the floor's own lines */
  function reveal(g, G, W, H, row, ox, oy, lc) {
    const it = G.intro, k = G.view.k, P = G.player, px = P.x * k + G.view.ox, py = P.y * k + G.view.oy;
    const [p, s0, f] = ROWS[row] || ROWS[3], [pw, ph, polys] = shape(p, s0 * Math.max(0.6, k * 1.6) * f);
    const maxD = Math.hypot(Math.max(px, W - px), Math.max(py, H - py)), q = Math.min(1, Math.max(0, it.t / it.dur / it.revealEnd * 0.72));
    it.frontR = (1 - Math.pow(1 - Math.min(1, q / 0.72), 3)) * maxD; it.frontPs = { x: px, y: py };   // game.js's sparks ride this front
    const bx = ((ox % pw) + pw) % pw - pw, by = ((oy % ph) + ph) % ph - ph, seen = new Set(), heads = [];
    g.save(); g.lineWidth = Math.max(0.6, P0.lineW * k); g.lineCap = 'round';
    for (let y = by - ph; y < H + ph; y += ph) for (let x = bx - pw; x < W + pw; x += pw) for (const poly of polys(x, y)) poly.forEach((v, m) => {
      const w = poly[(m + 1) % poly.length], mx = (v[0] + w[0]) / 2, my = (v[1] + w[1]) / 2, key = Math.round(mx * 2) + ',' + Math.round(my * 2);
      if (seen.has(key) || mx < -20 || my < -20 || mx > W + 20 || my > H + 20) return; seen.add(key);
      const at = Math.hypot(mx - px, my - py) / maxD * 0.42, e = Math.min(1, Math.max(0, (q - at) / 0.3)), ee = 1 - Math.pow(1 - e, 3);
      if (ee <= 0) return;
      const glow = 1 - Math.min(1, Math.max(0, (q - at - 0.15) / 0.4)), hx = (w[0] - v[0]) / 2 * ee, hy = (w[1] - v[1]) / 2 * ee;
      g.strokeStyle = css(lc, Math.min(1, P0.lineA + 0.16 * glow)); g.beginPath(); g.moveTo(mx - hx, my - hy); g.lineTo(mx + hx, my + hy); g.stroke();
      if (ee < 1) heads.push(mx - hx, my - hy, mx + hx, my + hy);
    });
    g.globalCompositeOperation = 'lighter'; g.fillStyle = 'rgba(220,226,255,0.55)';
    for (let i = 0; i < heads.length; i += 2) { g.beginPath(); g.arc(heads[i], heads[i + 1], 0.55, 0, Math.PI * 2); g.fill(); }
    g.restore();
  }

  /* on the level select the floor drifts green → blue → purple (desktop bg-lab.js menuTheme, 9s a colour)
     and wears the shape of the focused card's row (G.menuRow, set by the select) */
  const MENU_CI = [3, 4, 5];
  function menuTheme(now) {
    const p = (now / 9) % MENU_CI.length, i = Math.floor(p), f = p - i, e = f * f * (3 - 2 * f);
    return mix(ciRgb(MENU_CI[i]), ciRgb(MENU_CI[(i + 1) % MENU_CI.length]), e);
  }
  let theme = null;
  PM.labFloor = function (g, G, W, H) {
    const LK = PM.LOOK, dt = Math.min(0.1, G.dt || 0.016), menu = G.state === 'menu' && G.menuRow;
    const row = menu ? G.menuRow : G.activeColors ? G.activeColors.length : 3;
    const want = menu ? menuTheme(performance.now() / 1000) : bgRgb(G.player.colorIndex);
    theme = theme ? mix(theme, want, 1 - Math.exp(-dt * 9)) : want;
    const cx = W / 2, cy = H / 2, D = Math.hypot(W, H) / 2;
    g.fillStyle = css(mix(hex(P0.floor), theme, P0.floorTheme * 0.35)); g.fillRect(0, 0, W, H);
    const gr = g.createRadialGradient(cx, cy - H * 0.12, 0, cx, cy, D);
    gr.addColorStop(0, css(mix(hex(P0.gradA), theme, P0.gradTheme), P0.gradAmt)); gr.addColorStop(1, css(hex(P0.gradB), P0.gradAmt));
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    tiles(G, row);
    const k = G.view.k, t = G.time || 0;
    const ox = G.view.ox + ((t * 14 * P0.drift * k) % T.W), oy = G.view.oy + ((t * -9 * P0.drift * k) % T.H);
    const lc = mix([255, 255, 255], theme, P0.lineTheme), it = G.intro;
    if (it && it.reveal && it.t < it.dur) reveal(g, G, W, H, row, ox, oy, lc);
    else fillLines(g, tinted('thin', lc), ox, oy, W, H, P0.lineA);
    // the swap ripple: the thick lines in the new colour, clipped to three rings (draw.js rippleLines' bands)
    const R = G.rip;
    if (R && LK.swapFx === 'ripple' && LK.rippleLight > 0) {
      const q = R.t / R.life, rad = (1 - Math.pow(1 - q, 3)) * R.reach * k, fade = (1 - q) * (1 - q), band = 34 * k;
      if (fade > 0.02 && rad > 1) {
        const lit = tinted('thick', ciRgb(R.ci, 1.35));
        g.save(); g.globalCompositeOperation = 'lighter';
        for (const [w, f] of [[1.6, 0.18], [0.9, 0.45], [0.4, 0.9]]) {
          g.save(); g.beginPath(); g.arc(R.sx, R.sy, rad + w * band, 0, Math.PI * 2); g.arc(R.sx, R.sy, Math.max(0, rad - w * band), 0, Math.PI * 2, true); g.clip();
          fillLines(g, lit, ox, oy, W, H, Math.min(0.95, f * fade * LK.rippleLight * 1.4)); g.restore();
        }
        g.restore();
      }
    }
    const vg = g.createRadialGradient(cx, cy, Math.min(W, H) * 0.3, cx, cy, D * 1.16);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, `rgba(0,0,0,${P0.vig})`);
    g.fillStyle = vg; g.fillRect(0, 0, W, H);
  };
})();
