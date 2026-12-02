'use strict';
/* ============================================================================
   Prism Phase — laser-lab.js   lasers and an atmosphere (tools/hazard-lab-v2)

   Loaded by the game (runs only under CONFIG.lasers, dev only for now) and
   driven by the lab page. While on it
   replaces Wave/Beam/Shard draw, and lays an atmosphere (nebula wash, drifting
   stars, vignette) over the floor before the hazards. Warnings, the beam
   turret, gunners and bloom seeds stay the game's. Hitboxes untouched.

   Two laser styles: 'clean' (pale tinted core, saturated edge, tight glow —
   the Nova Drift reference) and 'energy' (white-hot core, flicker, streaks).
   ========================================================================== */
(function () {
  if (window.LASERLAB) return;
  const L0 = {
    on: true, style: 'energy', blend: 'normal',   // defaults = the user's look, variation 2 (thinner core)
    tint: 0, fillA: 0.47, edgePx: 20, rim: 1, glow: 1, glowW: 22, hue: 0,
    core: 0.28, coreA: 1, flicker: 0, streaks: 0, streakSpd: 1, muzzle: 1,
    safeA: 0.22, safeCore: 0,
    // energy: pulses flowing out of the source, plasma strands writhing inside
    flow: 0.6, flowSpd: 1, fil: 0.6, filAmp: 1, filSpd: 1,
    // walls: panelled, and a panel slides open wherever a beam or shard comes through
    walls: true, wallT: 16, wallLight: 0.35, panelLen: 80, spill: 1, waveTele: 'both', ports: 1,
    // a little cannon at each end of a wave: out of a panel at the start, along the wall, back in at the end
    cannons: true, cannonSize: 1, cannonGlow: 1,
    shard: 'plasma', sSparks: 1, sWobble: 1, sSwirl: 1, sLen: 2.4, sWidth: 0.8, sGlow: 0.8, sTail: 1, sSpinGlint: 0,
    // 'beam' style: a thin white-hot core that hums, lightning, zapper nodes; wide waves can split into rails or a bundle
    coreMax: 3, hum: 0.5, arcs: 0, nodes: 0, fireFlash: 0.6, wide: 'fat', wideAt: 40, bundleGap: 18, field: 0.12,
    thin: 1, thinFrom: 0, player: 1,   // gameplay: waves thicker than thinFrom (level units) scaled by thin, floored at thinFrom; cube size x
    // atmosphere
    bg: true, bgDim: 0, neb: 0.15, nebHue: 'violet', nebDrift: 1, stars: 0.7, starA: 0.35, parallax: 1, vignette: 0.3,
  };
  const LAB_L = Object.assign({}, L0);   // the labs' sliders, kept in the browser
  try { Object.assign(LAB_L, JSON.parse(localStorage.getItem('prism.laserlab3') || '{}')); } catch (e) {}
  const save = () => { try { localStorage.setItem('prism.laserlab3', JSON.stringify(LAB_L)); } catch (e) {} };
  // Options > Look > Lasers: fixed values (never the lab's): the thinner-core lasers and the walls, on the game's own floor, sizes as the game
  const SPACE = Object.assign({}, L0, { thin: 1, thinFrom: 0, player: 1,
    bg: true, bgDim: 0, neb: 0, vignette: 0, stars: 0.7, starA: 0.35, parallax: 0 });   // the floor as it was, plus faint specks that don't follow the cube
  let L = LAB_L;   // whichever set is drawing; picked by live()

  // the lab pages set LASERLAB_LAB; in the game it runs under CONFIG.lasers (dev) or Options > Look > Lasers
  const live = () => {
    if (window.LASERLAB_LAB || (typeof CONFIG !== 'undefined' && CONFIG.lasers)) { L = LAB_L; return L.on; }
    if (typeof Settings !== 'undefined' && Settings.get('look') === 'lasers') { L = SPACE; return true; }
    if (typeof PM !== 'undefined' && PM.settings && PM.settings.look === 'lasers') { L = SPACE; return true; }   // Prism M's Settings
    return false;
  };
  // the clock runs on the game's frames, so a film (js/film.js), which steps them one by one, animates at speed
  let clock = null;   // advanced by Game.update's real dt once hooked (below)
  const now = () => (clock === null ? performance.now() / 1000 : clock);
  const VW = () => (typeof VIEW_WEIGHT !== 'undefined' ? VIEW_WEIGHT : 1);
  // palette colour pushed toward white: w 0 = itself, 1 = near-white with a tint
  const hot = (ci, w, a) => { const c = hueAt(ci); return `hsla(${c.h + L.hue},${Math.min(100, c.s * (1 + 0.15 * (1 - w)))}%,${Math.min(96, c.l + (94 - c.l) * w).toFixed(1)}%,${Math.max(0, Math.min(1, a)).toFixed(3)})`; };
  const safeOf = (ci, g) => g.player.colorIndex === ci || g.player.invuln > 0;
  // 1 deadly … 0 safe, eased so a swap reads as the laser powering down
  function kOf(o, key, safe) { const tg = safe ? 0 : 1, v = o[key] === undefined ? tg : o[key]; return (o[key] = v + (tg - v) * 0.2); }
  // noise that changes ~30 times a second: electric, not wobbly
  const buzz = seed => { const s = Math.sin(Math.floor(now() * 30) * 311.7 + seed * 74.7) * 43758.5453; return s - Math.floor(s); };

  /* one gradient across a beam of half-width h centred on 0, from (ax,ay) to
     (bx,by) = -(h+gw) … +(h+gw). k = 1 deadly, 0 safe. */
  function profile(ctx, ci, ax, ay, bx, by, h, gw, k, seed) {
    const tot = h + gw, a = L.safeA + (1 - L.safeA) * k, ck = L.safeCore + (1 - L.safeCore) * k, st = [];
    if (L.style === 'beam') {
      // a hard white line in the middle, saturated color out to the hitbox edge, then glow
      const hum = 1 + L.hum * 0.22 * Math.sin(now() * 38 + seed) + L.hum * 0.1 * (buzz(seed) - 0.5);
      const cw = Math.min(h * 0.8, Math.max(1.2, L.coreMax * VW() * hum));
      st.push([0, hot(ci, 0.97 * ck, Math.max(L.fillA * a, L.coreA * ck))]);
      st.push([cw * 0.6, hot(ci, 0.93 * ck, Math.max(L.fillA * a, L.coreA * ck))]);
      st.push([cw, hot(ci, 0.55 * ck, Math.max(L.fillA * a, 0.85 * L.coreA * ck))]);
      st.push([cw + (h - cw) * 0.3, hot(ci, 0.08, Math.max(L.fillA * a, 0.6 * a))]);
      st.push([h * 0.96, hot(ci, 0, L.fillA * a)]);
      st.push([h, hot(ci, 0.25, L.rim * a)]);
      st.push([h + 0.2 * gw, hot(ci, 0.05, L.glow * 0.45 * a * k * hum)]);
      st.push([h + 0.55 * gw, hot(ci, 0, L.glow * 0.13 * a * k)]);
    } else if (L.style === 'clean') {
      const e = Math.min(h * 0.6, L.edgePx * VW()), tw = L.tint * (0.35 + 0.65 * ck);
      st.push([0, hot(ci, Math.min(0.94, tw + 0.2), L.fillA * a)]);   // a brighter middle reads as a tube, not a slab
      st.push([Math.max(0, h - e * 1.4), hot(ci, tw, L.fillA * a)]);
      st.push([h - e * 0.75, hot(ci, 0.08, L.rim * a)]);
      st.push([h, hot(ci, 0, L.rim * a)]);
      st.push([h + 0.15 * gw, hot(ci, 0, L.glow * 0.5 * a * k)]);
      st.push([h + 0.5 * gw, hot(ci, 0, L.glow * 0.14 * a * k)]);
    } else {
      const fl = 1 - L.flicker * 0.35 * buzz(seed), coreH = Math.min(0.95, L.core * fl) * h;
      st.push([0, hot(ci, 0.95 * ck, Math.max(L.fillA * a, L.coreA * ck))]);
      st.push([coreH * 0.55, hot(ci, 0.85 * ck, Math.max(L.fillA * a, L.coreA * ck))]);
      st.push([coreH, hot(ci, 0.45 * ck, L.fillA * a + 0.15 * ck)]);
      st.push([h * 0.9, hot(ci, 0.05, L.fillA * a)]);
      st.push([h, hot(ci, 0.35, L.rim * a)]);
      st.push([h + 0.25 * gw, hot(ci, 0.1, L.glow * 0.4 * a * k)]);
      st.push([h + 0.6 * gw, hot(ci, 0, L.glow * 0.12 * a * k)]);
    }
    st.push([tot, hot(ci, 0, 0)]);
    const gr = ctx.createLinearGradient(ax, ay, bx, by);
    const add = (d, c) => gr.addColorStop(Math.max(0, Math.min(1, 0.5 + d / (2 * tot))), c);
    for (let i = st.length - 1; i >= 0; i--) add(-st[i][0], st[i][1]);
    for (let i = 1; i < st.length; i++) add(st[i][0], st[i][1]);
    return gr;
  }
  /* bright dashes running inside the core (energy style) */
  function streaks(ctx, x0, x1, h, k, speed, seed) {
    if (L.style !== 'energy' || L.streaks <= 0 || k < 0.05) return;
    const gap = 90, run = now() * 520 * speed * L.streakSpd, off = (run % gap + gap) % gap, w = Math.max(1.5, h * L.core * 0.5);
    ctx.fillStyle = `rgba(255,255,255,${(0.55 * L.streaks * k).toFixed(3)})`;
    for (let x = x0 - gap + off, i = 0; x < x1; x += gap, i++) {
      const j = Math.sin((i + Math.floor(run / gap)) * 12.9898 + seed) * 0.5;
      ctx.fillRect(x, -w / 2 + j * w, gap * 0.38, w * 0.55);
    }
  }
  /* the soft bloom where a beam leaves its emitter */
  function flare(ctx, x, y, R, ci, k) {
    if (L.muzzle <= 0) return;
    const gr = ctx.createRadialGradient(x, y, 0, x, y, R);
    gr.addColorStop(0, hot(ci, 0.9, 0.9 * L.muzzle * k)); gr.addColorStop(0.18, hot(ci, 0.6, 0.6 * L.muzzle * k));
    gr.addColorStop(0.45, hot(ci, 0, 0.18 * L.muzzle * k)); gr.addColorStop(1, hot(ci, 0, 0));
    ctx.fillStyle = gr; ctx.fillRect(x - R, y - R, 2 * R, 2 * R);
  }
  const blendOn = ctx => { if (L.blend === 'add') ctx.globalCompositeOperation = 'lighter'; };

  /* ============================================================== SOURCES */
  /* where the line O + d·u crosses the arena rect: [u0, u1], or null */
  function clipLine(ox, oy, dx, dy, A) {
    let u0 = -1e9, u1 = 1e9;
    for (const [o, d, lo, hi] of [[ox, dx, A.x, A.x + A.w], [oy, dy, A.y, A.y + A.h]]) {
      if (Math.abs(d) < 1e-6) { if (o < lo || o > hi) return null; continue; }
      let a = (lo - o) / d, b = (hi - o) / d; if (a > b) [a, b] = [b, a];
      u0 = Math.max(u0, a); u1 = Math.min(u1, b);
    }
    return u0 <= u1 ? [u0, u1] : null;
  }
  /* the wall a point sits on: inward normal and tangent */
  function wallAt(x, y, A) {
    const d = [[x - A.x, 1, 0], [A.x + A.w - x, -1, 0], [y - A.y, 0, 1], [A.y + A.h - y, 0, -1]].sort((a, b) => a[0] - b[0])[0];
    return { nx: d[1], ny: d[2], tx: -d[2], ty: d[1] };
  }
  /* plasma strands writhing along a beam; local y from y0 to y1, width across x */
  function filaments(ctx, ci, h, y0, y1, k, seed) {
    if (L.fil <= 0 || k < 0.05) return;
    const t = now() * L.filSpd, vw = VW(), step = 18 * vw;
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineWidth = 1.6 * vw; ctx.lineJoin = ctx.lineCap = 'round';
    for (let j = 0; j < 3; j++) {
      const base = (j - 1) * 0.42 * h, amp = Math.min(h * 0.22, 14 * vw) * L.filAmp, f = (0.011 + j * 0.004) / vw, ph = seed * 3.1 + j * 2.1;
      ctx.strokeStyle = hot(ci, 0.85, 0.22 * L.fil * k); ctx.beginPath();
      for (let y = y0; y <= y1 + step; y += step) {
        const x = base + amp * Math.sin(y * f - t * (5 + j) + ph) + amp * 0.4 * Math.sin(y * f * 2.7 + t * (3 + j * 1.3));
        if (y === y0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  /* lightning crackling along a beam, redrawn ~20 times a second; x within ±hw, local y from y0 to y1 */
  function arcs(ctx, ci, hw, y0, y1, k, seed) {
    if (L.arcs <= 0 || k < 0.05 || y1 <= y0) return;
    const vw = VW(), tick = Math.floor(now() * 20), step = 22 * vw, n = Math.max(1, Math.round(L.arcs * 2));
    const rnd = i => { const s = Math.sin((tick * 13.1 + i) * 91.7 + seed * 17.3) * 43758.5453; return s - Math.floor(s); };
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineJoin = 'miter';
    for (let j = 0; j < n; j++) {
      const pts = []; let i = j * 997;
      for (let y = y0; y < y1 + step; y += step) pts.push([(rnd(i++) * 2 - 1) * hw * 0.85, Math.min(y, y1)]);
      for (const [w, a, wh] of [[4 * vw, 0.25, 0.4], [1.3 * vw, 0.85, 0.95]]) {
        ctx.lineWidth = w; ctx.strokeStyle = hot(ci, wh, a * Math.min(1, L.arcs) * k); ctx.beginPath();
        pts.forEach(([x, y], q) => (q ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke();
      }
    }
    ctx.restore();
  }
  /* zapper nodes: a hot orb where a beam leaves each wall */
  function nodeAt(ctx, x, y, R, ci, k) {
    if (L.nodes <= 0) return;
    const pul = 1 + 0.12 * Math.sin(now() * 18), r = R * L.nodes * pul;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const gr = ctx.createRadialGradient(x, y, 0, x, y, r * 2.4);
    gr.addColorStop(0, hot(ci, 0.97, 0.95 * k)); gr.addColorStop(0.22, hot(ci, 0.7, 0.8 * k)); gr.addColorStop(0.45, hot(ci, 0.1, 0.3 * k)); gr.addColorStop(1, hot(ci, 0, 0));
    ctx.fillStyle = gr; ctx.fillRect(x - r * 2.4, y - r * 2.4, r * 4.8, r * 4.8); ctx.restore();
  }
  /* thinner waves (a gameplay change): before the warning, so the warning and hitbox match */
  function thinIt(wv) {
    if (wv._th0 !== undefined || !live() || L.thin === 1) return;
    const u = CANON.w * pieceSize(), from = L.thinFrom * u;   // level thickness is a fraction of the canon width
    wv._th0 = wv.th;
    if (wv.th > from) wv.th = Math.max(from, wv.th * L.thin);
  }
  // a bigger cube: hitbox and look together, set each frame so a size change takes at once
  if (typeof Player !== 'undefined') {
    const pUp0 = Player.prototype.update;
    Player.prototype.update = function () { if (live()) this.r = this.half = 15 * playerSize() * L.player; return pUp0.apply(this, arguments); };
  }
  const onLive0 = Wave.prototype.onLive;
  Wave.prototype.onLive = function (g) { thinIt(this); return onLive0.call(this, g); };

  /* ================================================================ WALLS
     Panels the length of a grid cell, laid from the middle of each wall so
     their seams meet the lattice. Every frame each hazard asks for the panels
     where it comes through; asked-for panels slide open, the rest close. */
  const PANELS = new Map();   // 'side:i' -> { o, ch, ci, want, wch }
  let lastWallT = now();
  function sides(A, T) {
    return [
      { id: 'T', ox: A.x, oy: A.y, tx: 1, ty: 0, nx: 0, ny: 1, a: 0, b: A.w },
      { id: 'B', ox: A.x, oy: A.y + A.h, tx: 1, ty: 0, nx: 0, ny: -1, a: 0, b: A.w },
      { id: 'L', ox: A.x, oy: A.y, tx: 0, ty: 1, nx: 1, ny: 0, a: T, b: A.h - T },
      { id: 'R', ox: A.x + A.w, oy: A.y, tx: 0, ty: 1, nx: -1, ny: 0, a: T, b: A.h - T },
    ];
  }
  function sideOf(x, y, A) {
    const d = [[x - A.x, 'L', y - A.y], [A.x + A.w - x, 'R', y - A.y], [y - A.y, 'T', x - A.x], [A.y + A.h - y, 'B', x - A.x]].sort((a, b) => a[0] - b[0])[0];
    return { id: d[1], c: d[2] };
  }
  const wallLen = (id, A) => (id === 'T' || id === 'B' ? A.w : A.h);
  function ask(A, x, y, half, ci, charge) {
    const sd = sideOf(x, y, A), P = L.panelLen * VW(), mid = wallLen(sd.id, A) / 2;
    for (let i = Math.floor((sd.c - half - mid) / P); i <= Math.floor((sd.c + half - mid) / P); i++) {
      const key = sd.id + ':' + i, p = PANELS.get(key) || { o: 0, ch: 0, ci };
      p.want = 1; p.ci = ci; p.wch = Math.max(p.wch || 0, charge); PANELS.set(key, p);
    }
  }
  function gatherAsks(g) {
    const A = g.arena;
    for (const h of g.hazards) {
      if (h.dead) continue;
      if (h instanceof Wave) {
        const tele = h.state === 'tele', E = waveEnds(h, g, tele ? -1e9 : h.s);
        if (!E || E.gone >= 1) continue;
        const ch = tele ? Math.pow(clamp01(h.t / h.tele), 2) : 1;
        if (L.cannons) {   // only where the cannon comes out (entering) and goes back in (leaving)
          const atWall = tele || Math.abs(h.s - E.se) > 0.5;
          if (atWall) for (const p of [E.p0, E.p1]) ask(A, p[0], p[1], cannonW(h) / 2 + 4 * VW(), h.ci, ch);
        } else for (const p of [E.p0, E.p1]) ask(A, p[0], p[1], footprint(h, p, A) / 2 + 4, h.ci, ch);
      } else if (h instanceof Shard && L.ports > 0) {
        const P = portOf(h, g); if (!P) continue;
        if (h.state === 'tele') ask(A, P[0], P[1], h.r * 1.4, h.ci, Math.pow(clamp01(h.t / h.tele), 2));
        else if (h.t < 0.35) ask(A, P[0], P[1], h.r * 1.4, h.ci, 1);
      }
    }
  }
  const cannonW = wv => Math.max(22, Math.min(44, wv.th * 0.42)) * L.cannonSize * VW();
  const NORM = { T: [0, 1], B: [0, -1], L: [1, 0], R: [-1, 0] };
  const backOut = k => { const c = 1.6; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };
  /* where each wave's two cannons are and how far out of the wall */
  function drawCannons(ctx, g, T) {
    const A = g.arena, vw = VW();
    ctx.save(); ctx.beginPath(); ctx.rect(A.x + T, A.y + T, A.w - 2 * T, A.h - 2 * T); ctx.clip();   // they rise out of the wall's face
    for (const h of g.hazards) {
      if (h.dead || !(h instanceof Wave)) continue;
      const tele = h.state === 'tele', E = waveEnds(h, g, tele ? -1e9 : h.s);
      if (!E) continue;
      const kk = tele ? clamp01(h.t / h.tele) : 1;
      const out = tele ? backOut(clamp01((kk - 0.2) / 0.35)) : 1 - clamp01((E.gone - 0.25) / 0.6);
      if (out <= 0.01) continue;
      const ch = tele ? kk * kk : 1, k = h._lk === undefined ? 1 : h._lk, dx = -h.ny, dy = h.nx;
      [[E.p0, 1], [E.p1, -1]].forEach(([p, dir]) => cannon(ctx, p, NORM[sideOf(p[0], p[1], A).id], dx * dir, dy * dir, h.ci, out, ch, k, cannonW(h), T, tele ? h.t : 0));
    }
    ctx.restore();
  }
  /* a small turret on the wall's face: a base along the wall, a dome, a barrel down the beam */
  function cannon(ctx, p, n, bx, by, ci, out, ch, k, w, T, tt) {
    const vw = VW(), H = 14 * vw * L.cannonSize, sink = (1 - out) * H;
    const fx = p[0] + n[0] * (T - sink), fy = p[1] + n[1] * (T - sink);   // the middle of its base, on the face
    const tA = Math.atan2(-n[0], n[1]);   // along the wall, with +y pointing into the arena
    ctx.save(); ctx.translate(fx, fy); ctx.rotate(tA);
    const bh = 7 * vw * L.cannonSize, dr = w * 0.22;
    ctx.fillStyle = 'rgba(40,37,62,1)'; roundRectPath(ctx, -w / 2, -3 * vw, w, bh + 3 * vw, 3 * vw); ctx.fill();
    ctx.fillStyle = hot(ci, 0.5, 0.3 + 0.3 * ch); ctx.fillRect(-w / 2 + 3 * vw, bh - 1.5 * vw, w - 6 * vw, 1 * vw);   // lit trim
    ctx.beginPath(); ctx.arc(0, bh, dr, Math.PI, 0, true); ctx.fillStyle = 'rgba(54,50,82,1)'; ctx.fill();
    ctx.strokeStyle = hot(ci, 0.3, 0.3); ctx.lineWidth = 1 * vw; ctx.stroke();
    ctx.restore();
    // the barrel, pointing down the beam
    const bA = Math.atan2(by, bx), bl = 11 * vw * L.cannonSize, bw = Math.max(5 * vw, w * 0.2);
    const ox = fx + n[0] * bh, oy = fy + n[1] * bh;
    ctx.save(); ctx.translate(ox, oy); ctx.rotate(bA);
    ctx.fillStyle = 'rgba(62,58,94,1)'; roundRectPath(ctx, 0, -bw / 2, bl, bw, 2 * vw); ctx.fill();
    ctx.fillStyle = hot(ci, 0.7, 0.4 + 0.3 * ch); ctx.fillRect(bl - 2 * vw, -bw / 2, 2 * vw, bw);
    // charge and muzzle light
    const pulse = tt ? 0.8 + 0.2 * Math.sin(tt * 22) : 1, R = (8 + 16 * ch) * vw * L.cannonGlow * pulse;
    if (R > 0.5) {
      const gr = ctx.createRadialGradient(bl, 0, 0, bl, 0, R);
      gr.addColorStop(0, hot(ci, 0.9, (0.35 + 0.35 * ch) * (0.4 + 0.6 * k))); gr.addColorStop(0.3, hot(ci, 0.4, 0.2 * ch * (0.4 + 0.6 * k))); gr.addColorStop(1, hot(ci, 0, 0));
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = gr; ctx.fillRect(bl - R, -R, 2 * R, 2 * R); ctx.restore();
    }
    ctx.restore();
  }
  function drawWalls(ctx, g) {
    const A = g.arena, vw = VW(), T = L.wallT * vw, P = L.panelLen * vw, t = now(), dt = Math.min(0.1, t - lastWallT); lastWallT = t;
    gatherAsks(g);
    const ease = 1 - Math.exp(-dt * 11);
    for (const [key, p] of PANELS) {
      p.o += ((p.want || 0) - p.o) * ease; p.ch += ((p.wch || 0) - p.ch) * ease; p.want = 0; p.wch = 0;
      if (p.o < 0.005 && !p.want) PANELS.delete(key);
    }
    ctx.save();
    for (const sd of sides(A, T)) {
      ctx.save(); ctx.translate(sd.ox, sd.oy); ctx.transform(sd.tx, sd.ty, sd.nx, sd.ny, 0, 0);   // x along the wall, y inward
      const mid = wallLen(sd.id, A) / 2;
      ctx.fillStyle = 'rgba(12,11,22,0.96)'; ctx.fillRect(sd.a, 0, sd.b - sd.a, T);
      for (let i = Math.floor((sd.a - mid) / P); mid + i * P < sd.b; i++) {
        const x0 = Math.max(sd.a, mid + i * P), x1 = Math.min(sd.b, mid + (i + 1) * P), w = x1 - x0;
        if (w < 4) continue;
        const pn = PANELS.get(sd.id + ':' + i), o = pn ? pn.o : 0, cx = (x0 + x1) / 2;
        if (o > 0.01) {   // the opening: the beam's light behind the doors, and spilling out of it
          const ch = 0.35 + 0.65 * pn.ch, gw = w * o * 0.9;
          const gr = ctx.createLinearGradient(0, 0, 0, T);
          gr.addColorStop(0, hot(pn.ci, 0.2, 0.6 * o)); gr.addColorStop(1, hot(pn.ci, 0.85, 0.95 * o * ch));
          ctx.fillStyle = gr; ctx.fillRect(cx - gw / 2, 0, gw, T);
          if (L.spill > 0) {
            const R = (w * 0.6 + 40 * vw) * L.spill, sg = ctx.createRadialGradient(cx, T, 0, cx, T, R);
            sg.addColorStop(0, hot(pn.ci, 0.6, 0.45 * o * ch)); sg.addColorStop(0.4, hot(pn.ci, 0.1, 0.15 * o * ch)); sg.addColorStop(1, hot(pn.ci, 0, 0));
            ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = sg; ctx.fillRect(cx - R, T, 2 * R, R); ctx.restore();
          }
        }
        // the doors: two halves sliding apart into the panel's ends
        const hw = (w / 2 - 1.5 * vw) * (1 - 0.92 * o);
        for (const [dx0, dw] of [[x0 + 1.5 * vw, hw], [x1 - 1.5 * vw - hw, hw]]) {
          if (dw < 1) continue;
          const fg = ctx.createLinearGradient(0, 0, 0, T);
          fg.addColorStop(0, 'rgba(30,28,48,1)'); fg.addColorStop(1, 'rgba(48,44,72,1)');
          ctx.fillStyle = fg; ctx.fillRect(dx0, 1.5 * vw, dw, T - 3 * vw);
          // the lit strip on the face toward the arena
          ctx.fillStyle = o > 0.01 ? hot(pn.ci, 0.7, L.wallLight + (0.9 - L.wallLight) * o) : `rgba(200,192,255,${L.wallLight.toFixed(3)})`;
          ctx.fillRect(dx0, T - 3 * vw, dw, 1.5 * vw);
        }
        if (o < 0.05) { ctx.fillStyle = `rgba(200,192,255,${(L.wallLight * 0.6).toFixed(3)})`; ctx.fillRect(cx - 1 * vw, T * 0.35, 2 * vw, T * 0.25); }   // the seam light
      }
      ctx.restore();
    }
    if (L.cannons) drawCannons(ctx, g, T);
    // corner blocks
    ctx.fillStyle = 'rgba(36,33,56,1)';
    for (const [x, y] of [[A.x, A.y], [A.x + A.w - T, A.y], [A.x, A.y + A.h - T], [A.x + A.w - T, A.y + A.h - T]]) ctx.fillRect(x, y, T, T);
    ctx.restore();
  }

  /* soft bright pulses running out of the source(s) along a beam; local y from y0 to y1 */
  function flowPulses(ctx, ci, h, y0, y1, k, both) {
    if (L.flow <= 0 || k < 0.05) return;
    const gap = 170, len = 70, span = both ? (y1 - y0) / 2 : y1 - y0, run = now() * 240 * L.flowSpd;
    const ends = both ? [[y0, 1], [y1, -1]] : [[y0, 1]];
    for (const [e, dir] of ends) for (let d = (run % gap + gap) % gap; d < span; d += gap) {
      const y = e + dir * d, f = 1 - d / span, a = 0.32 * L.flow * k * f;
      const gr = ctx.createLinearGradient(0, y - len / 2, 0, y + len / 2);
      gr.addColorStop(0, hot(ci, 0.9, 0)); gr.addColorStop(0.5, hot(ci, 0.95, a)); gr.addColorStop(1, hot(ci, 0.9, 0));
      ctx.fillStyle = gr; ctx.fillRect(-h * 0.85, y - len / 2, h * 1.7, len);
    }
  }
  /* where a wave's centre line meets the walls, kept on the wall while it enters and leaves */
  function waveEnds(wv, g, s) {
    const A = g.arena, ext = wv._ext(g), se = Math.max(-ext + 2, Math.min(ext - 2, s));
    const ox = A.cx + wv.nx * se, oy = A.cy + wv.ny * se, dx = -wv.ny, dy = wv.nx, u = clipLine(ox, oy, dx, dy, A);
    if (!u) return null;
    return { u, se, p0: [ox + dx * u[0], oy + dy * u[0]], p1: [ox + dx * u[1], oy + dy * u[1]], gone: clamp01((s - ext) / (wv.th * 0.5 + 30)) };
  }
  const footprint = (wv, p, A) => { const w = wallAt(p[0], p[1], A); return Math.min(wv.th * 3, wv.th / Math.max(0.33, Math.abs(wv.nx * w.tx + wv.ny * w.ty))); };

  /* ================================================================ WAVES */
  const wDraw0 = Wave.prototype.draw;
  Wave.prototype.draw = function (ctx, g) {
    if (!live()) return wDraw0.call(this, ctx, g);
    const k = kOf(this, '_lk', safeOf(this.ci, g)), Lh = Math.hypot(g.arena.w, g.arena.h), h = this.th / 2, gw = L.glowW * VW();
    ctx.save(); blendOn(ctx);
    ctx.translate(g.arena.cx, g.arena.cy); ctx.rotate(this.ang); ctx.translate(this.s, 0);
    const E = waveEnds(this, g, this.s), split = L.style === 'beam' && L.wide !== 'fat' && this.th > L.wideAt * VW();
    if (split) {
      // too wide for one beam: a faint field the hitbox's width, edged (rails) or filled (bundle) with thin beams
      const a = L.safeA + (1 - L.safeA) * k, vw = VW();
      ctx.fillStyle = hot(this.ci, 0.1, L.field * a); ctx.fillRect(-h, -Lh, 2 * h, 2 * Lh);
      const hb = Math.max(2 * vw, Math.min(h * 0.3, (L.coreMax + 4) * vw)), gwb = gw * 0.6;
      const n = L.wide === 'rails' ? 2 : Math.max(2, Math.round((2 * h) / (L.bundleGap * vw)) + 1);
      for (let i = 0; i < n; i++) {
        const c = -h + hb + (2 * h - 2 * hb) * i / (n - 1);
        ctx.fillStyle = profile(ctx, this.ci, c - hb - gwb, 0, c + hb + gwb, 0, hb, gwb, k, this.ang * 10 + i);
        ctx.fillRect(c - hb - gwb, -Lh, 2 * (hb + gwb), 2 * Lh);
      }
    } else {
      ctx.fillStyle = profile(ctx, this.ci, -h - gw, 0, h + gw, 0, h, gw, k, this.ang * 10);
      ctx.fillRect(-h - gw, -Lh, 2 * (h + gw), 2 * Lh);
    }
    if (L.style === 'beam' && L.fireFlash > 0) {   // the moment it fires: a white flash that swells past the edge
      if (this._ft === undefined) this._ft = now();
      const f = 1 - clamp01((now() - this._ft) / 0.22);
      if (f > 0) { const fw = h + gw * 0.5 * f; ctx.fillStyle = `rgba(255,255,255,${(0.75 * L.fireFlash * f * k).toFixed(3)})`; ctx.fillRect(-fw, -Lh, 2 * fw, 2 * Lh); }
    }
    arcs(ctx, this.ci, h, E ? E.u[0] : -Lh, E ? E.u[1] : Lh, k, this.ang * 10);
    if (E && Math.abs(this.s - E.se) < 1) flowPulses(ctx, this.ci, h, E.u[0], E.u[1], k, true);
    filaments(ctx, this.ci, h, E ? E.u[0] : -Lh, E ? E.u[1] : Lh, k, this.ang);
    ctx.rotate(Math.PI / 2);   // streaks run along the wall
    streaks(ctx, -Lh, Lh, h, k, 0.7, this.ang * 10);
    ctx.restore();
    if (E && L.style === 'beam') for (const p of [E.p0, E.p1]) nodeAt(ctx, p[0], p[1], Math.max(7 * VW(), Math.min(h, 22 * VW())), this.ci, Math.max(k, 0.3));
  };
  /* the warning: the panels open on the entry wall (drawn with the walls); 'panels' drops the game's own warning for a charge line */
  const wTele0 = Wave.prototype.drawTele;
  Wave.prototype.drawTele = function (ctx, g) {
    thinIt(this);
    if (!live() || !L.walls || L.waveTele === 'game') return wTele0.call(this, ctx, g);
    if (L.waveTele === 'both') return wTele0.call(this, ctx, g);
    const k = clamp01(this.t / this.tele), E = waveEnds(this, g, -1e9);
    if (!E) return;
    ctx.save(); ctx.strokeStyle = hot(this.ci, 0.5, 0.15 + 0.35 * k); ctx.lineWidth = 2 * VW(); ctx.setLineDash([6 * VW(), 10 * VW()]); ctx.lineDashOffset = -this.t * 120;
    ctx.beginPath(); ctx.moveTo(E.p0[0], E.p0[1]); ctx.lineTo(E.p1[0], E.p1[1]); ctx.stroke(); ctx.restore();
  };

  /* ================================================================ BEAMS */
  if (typeof Beam !== 'undefined') {
    const bDraw0 = Beam.prototype.draw;
    Beam.prototype.draw = function (ctx, g) {
      if (!live() || this.t - this.dur - BEAM_RETRACT > 0) return bDraw0.call(this, ctx, g);
      const flash = 1 - clamp01(this.t / 0.15), h = this.w / 2, gw = L.glowW * VW();
      this._lks = this._lks || [];
      ctx.save(); blendOn(ctx);
      for (let i = 0; i < this.cols.length; i++) {
        const c = this.cols[i], o = this._lks[i] || (this._lks[i] = {}), k = kOf(o, 'k', safeOf(c, g));
        ctx.save(); ctx.translate(this.x, this.y); ctx.rotate(this._spoke(i, this.ang));
        ctx.fillStyle = profile(ctx, c, 0, -h - gw, 0, h + gw, h, gw, k, i * 7 + 1);
        ctx.fillRect(this.r0, -h - gw, this.len - this.r0, 2 * (h + gw));
        streaks(ctx, this.r0, this.len, h, k, 1, i * 7 + 1);
        ctx.save(); ctx.rotate(-Math.PI / 2); flowPulses(ctx, c, h, this.r0, this.len, k, false); filaments(ctx, c, h, this.r0, this.len, k, i); arcs(ctx, c, h, this.r0, this.len, k, i * 7 + 1); ctx.restore();   // local y = along the spoke
        if (flash > 0) { ctx.fillStyle = `rgba(255,255,255,${(0.6 * flash).toFixed(3)})`; ctx.fillRect(this.r0, -h, this.len - this.r0, 2 * h); }
        flare(ctx, this.r0, 0, (h + gw) * 2.2, c, Math.max(k, 0.3));
        ctx.restore();
      }
      ctx.restore();
      this._core(ctx, this.ang, 1, 0.5 + 0.5 * flash);
    };
  }

  /* =============================================================== SHARDS */
  const sDraw0 = Shard.prototype.draw;
  /* a capsule from x = -len (tail) to x = r (nose), half-width w, tapering to the tail */
  function bolt(ctx, r, w, len) {
    ctx.beginPath(); ctx.moveTo(-len, 0); ctx.quadraticCurveTo(-len * 0.4, -w, r - w, -w);
    ctx.arc(r - w, 0, w, -Math.PI / 2, Math.PI / 2); ctx.quadraticCurveTo(-len * 0.4, w, -len, 0); ctx.closePath();
  }
  /* where a shard came through the wall; none for one born inside (blooms) */
  function portOf(sh, g) {
    if (sh._port !== undefined) return sh._port;
    const A = g.arena, m = 40, inside = sh.x > A.x + m && sh.x < A.x + A.w - m && sh.y > A.y + m && sh.y < A.y + A.h - m;
    const sp = Math.hypot(sh.vx, sh.vy) || 1, u = inside ? null : clipLine(sh.x, sh.y, sh.vx / sp, sh.vy / sp, A);
    return (sh._port = u && u[1] > 0 ? [sh.x + sh.vx / sp * Math.max(0, u[0]), sh.y + sh.vy / sp * Math.max(0, u[0])] : null);
  }
  /* the warning: the game's aim line, then the plasma ball's wobbling outline (not the game's polygon), closing in */
  const sTele0 = Shard.prototype.drawTele;
  Shard.prototype.drawTele = function (ctx, g) {
    if (!live() || L.shard !== 'plasma') return sTele0.call(this, ctx, g);
    const k = clamp01(this.t / this.tele), a = 0.35 + 0.45 * Math.abs(Math.sin(k * Math.PI * 5)), sp = Math.hypot(this.vx, this.vy) || 1;
    const dx = this.vx / sp, dy = this.vy / sp, A = g.arena, vw = VW();
    const ex = dx > 0 ? (A.x + A.w - this.x) / dx : dx < 0 ? (A.x - this.x) / dx : Infinity;
    const ey = dy > 0 ? (A.y + A.h - this.y) / dy : dy < 0 ? (A.y - this.y) / dy : Infinity;
    const len = Math.max(0, Math.min(1700, ex, ey));
    ctx.save();
    ctx.strokeStyle = hot(this.ci, 0.3, 0.26 + 0.28 * k); ctx.lineWidth = 2.5 * vw; ctx.setLineDash([10, 10]); ctx.lineDashOffset = -this.t * 90;
    ctx.beginPath(); ctx.moveTo(this.x, this.y); ctx.lineTo(this.x + dx * len, this.y + dy * len); ctx.stroke(); ctx.setLineDash([]);
    const t = now(), seed = this.spin * 97.3, wb = 0.07 * L.sWobble, R = this.r * (1 + (1 - k) * 0.7);
    ctx.translate(this.x, this.y); ctx.beginPath();
    for (let i = 0; i <= 36; i++) {
      const an = i / 36 * 6.283, rr = R * (1 - wb + wb * Math.sin(an * 3 + t * 7 + seed) + wb * 0.6 * Math.sin(an * 5 - t * 11 + seed * 2) + wb * 0.35 * Math.sin(an * 11 + t * 19 + seed * 3));
      if (i) ctx.lineTo(Math.cos(an) * rr, Math.sin(an) * rr); else ctx.moveTo(rr, 0);
    }
    ctx.closePath(); ctx.strokeStyle = hot(this.ci, 0.35, a); ctx.lineWidth = 2.5 * vw; ctx.stroke();
    // inside: a dashed ring turning, and sparks running round the rim
    ctx.lineWidth = 1.3 * vw; ctx.strokeStyle = hot(this.ci, 0.6, a * 0.7); ctx.setLineDash([3 * vw, 5 * vw]); ctx.lineDashOffset = t * 30;
    ctx.beginPath(); ctx.arc(0, 0, R * 0.6, 0, 6.283); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = hot(this.ci, 0.85, a);
    for (let j = 0; j < 4; j++) { const an = t * (2.4 + j * 0.7) * (j % 2 ? -1 : 1) + seed + j * 1.571; ctx.beginPath(); ctx.arc(Math.cos(an) * R, Math.sin(an) * R, 1.8 * vw, 0, 6.283); ctx.fill(); }
    ctx.restore();
  };
  Shard.prototype.draw = function (ctx, g) {
    if (!live() || L.shard === 'game') return sDraw0.call(this, ctx, g);
    const k = kOf(this, '_lk', safeOf(this.ci, g)), a = L.safeA + (1 - L.safeA) * k, ck = L.safeCore + (1 - L.safeCore) * k, ci = this.ci, r = this.r;
    const fl = 1 - L.flicker * 0.25 * buzz(this.spin * 50), inner = L.style === 'clean' ? L.tint * (0.35 + 0.65 * ck) : 0.95 * ck;
    ctx.save(); blendOn(ctx);
    ctx.translate(this.x, this.y); ctx.rotate(Math.atan2(this.vy, this.vx));
    // glow round the head
    const G = r * (1.4 + 1.2 * L.sGlow), gr = ctx.createRadialGradient(0, 0, r * 0.3, 0, 0, G);
    gr.addColorStop(0, hot(ci, 0.1, 0.4 * L.sGlow * a * k)); gr.addColorStop(1, hot(ci, 0, 0));
    ctx.fillStyle = gr; ctx.fillRect(-G, -G, 2 * G, 2 * G);
    if (L.shard === 'plasma') {
      /* a ball of energy: a wobbling edge, a hot pulsing core, light swirling inside, sparks shed behind */
      const t = now(), seed = this.spin * 97.3, vw = VW(), head = Math.atan2(this.vy, this.vx);
      if (L.sSparks > 0) {   // shed continuously: each spark's age is the clock, so nothing to store
        const N = Math.round(8 * L.sSparks);
        for (let j = 0; j < N; j++) {
          const ph = ((t * 1.7 + j / N + seed) % 1 + 1) % 1, side = Math.sin(j * 7.13 + seed) * (0.3 + ph);
          const sx = -ph * r * 3.2 * L.sTail, sy = side * r * 0.75, sz = (1 - ph) * r * 0.2 + 0.6 * vw;
          ctx.fillStyle = hot(ci, 0.75, (1 - ph) * 0.8 * a); ctx.beginPath(); ctx.arc(sx, sy, sz, 0, 6.283); ctx.fill();
        }
      }
      // a faint tail so its heading reads
      const tl = r * 2.2 * L.sTail, tg = ctx.createLinearGradient(0, 0, -tl, 0);
      tg.addColorStop(0, hot(ci, 0.2, 0.45 * a)); tg.addColorStop(1, hot(ci, 0, 0));
      ctx.fillStyle = tg; bolt(ctx, 0, r * 0.7, tl); ctx.fill();
      // the body: a wobbling edge, drawn unrotated so the wobble does not spin with the heading
      ctx.rotate(-head);
      const wb = 0.07 * L.sWobble; ctx.beginPath();
      for (let i = 0; i <= 24; i++) {
        const an = i / 24 * 6.283, rr = r * (1 - wb + wb * Math.sin(an * 3 + t * 7 + seed) + wb * 0.6 * Math.sin(an * 5 - t * 11 + seed * 2));
        if (i) ctx.lineTo(Math.cos(an) * rr, Math.sin(an) * rr); else ctx.moveTo(rr, 0);
      }
      const pk = 1 + 0.12 * Math.sin(t * 13 + seed), og = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
      og.addColorStop(0, hot(ci, Math.min(0.96, inner + 0.25), L.fillA * a + 0.3 * k)); og.addColorStop(Math.min(0.6, 0.32 * pk), hot(ci, Math.max(inner, 0.6 * ck), Math.max(L.fillA * a, 0.8 * k)));
      og.addColorStop(0.75, hot(ci, 0.1, 0.85 * a)); og.addColorStop(1, hot(ci, 0.3, L.rim * a));
      ctx.fillStyle = og; ctx.fill();
      if (L.sSwirl > 0 && k > 0.05) {   // two arcs of light turning inside it
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round'; ctx.lineWidth = Math.max(1, r * 0.12);
        ctx.strokeStyle = hot(ci, 0.9, 0.5 * L.sSwirl * k);
        for (const [sp, rr, off] of [[5, 0.62, 0], [-7.5, 0.42, 2.1]]) { ctx.beginPath(); ctx.arc(0, 0, r * rr, t * sp + seed + off, t * sp + seed + off + 1.9); ctx.stroke(); }
        ctx.restore();
      }
    } else if (L.shard === 'laser') {
      // a blaster bolt: a long thin streak, white core, colour round it; the head glow above marks the hitbox
      const len = r * L.sLen * 1.6 * (0.6 + 0.4 * L.sTail), w = Math.max(1.5 * VW(), r * 0.42 * L.sWidth);
      const og = ctx.createLinearGradient(r, 0, -len, 0);
      og.addColorStop(0, hot(ci, 0.3, L.rim * a)); og.addColorStop(0.6, hot(ci, 0, 0.8 * a)); og.addColorStop(1, hot(ci, 0, 0));
      ctx.fillStyle = og; bolt(ctx, r, w * 1.9, len); ctx.fill();
      const cg = ctx.createLinearGradient(r, 0, -len * 0.8, 0);
      cg.addColorStop(0, hot(ci, 0.97 * ck + 0.03, Math.max(L.fillA * a, ck))); cg.addColorStop(0.5, hot(ci, 0.8 * ck, 0.8 * Math.max(L.fillA * a, ck))); cg.addColorStop(1, hot(ci, 0.5, 0));
      ctx.fillStyle = cg; bolt(ctx, r * 0.9, w * 0.75 * fl, len * 0.8); ctx.fill();
    } else if (L.shard === 'orb') {
      // a glowing ball with a short comet tail
      const tl = r * L.sLen * 0.8 * L.sTail, tg = ctx.createLinearGradient(0, 0, -tl, 0);
      tg.addColorStop(0, hot(ci, 0.1, 0.7 * a)); tg.addColorStop(1, hot(ci, 0, 0));
      ctx.fillStyle = tg; bolt(ctx, 0, r * 0.75, tl); ctx.fill();
      const og = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
      og.addColorStop(0, hot(ci, Math.min(0.95, inner + 0.15), L.fillA * a)); og.addColorStop(0.5 * fl, hot(ci, inner, L.fillA * a));
      og.addColorStop(0.78, hot(ci, 0.05, L.rim * a)); og.addColorStop(1, hot(ci, 0, L.rim * a));
      ctx.fillStyle = og; ctx.beginPath(); ctx.arc(0, 0, r, 0, 6.283); ctx.fill();
    } else {
      // bolt / needle: a saturated streak with a pale inner core; its nose covers the hitbox circle
      const needle = L.shard === 'needle', w = r * L.sWidth * (needle ? 0.5 : 1), len = r * L.sLen * (needle ? 1.6 : 1) * (0.6 + 0.4 * L.sTail);
      const bg = ctx.createLinearGradient(r, 0, -len, 0);
      bg.addColorStop(0, hot(ci, 0.1, L.rim * a)); bg.addColorStop(0.2, hot(ci, 0, L.rim * a)); bg.addColorStop(1, hot(ci, 0, 0));
      ctx.fillStyle = bg; bolt(ctx, r, w, len); ctx.fill();
      const cw = w * (L.style === 'clean' ? 0.55 : L.core * 1.2) * fl, cg = ctx.createLinearGradient(r, 0, -len * 0.75, 0);
      cg.addColorStop(0, hot(ci, Math.min(0.95, inner + 0.15), L.fillA * a)); cg.addColorStop(0.35, hot(ci, inner, 0.85 * L.fillA * a)); cg.addColorStop(1, hot(ci, inner * 0.5, 0));
      ctx.fillStyle = cg; bolt(ctx, r - (w - cw) * 0.6, cw, len * 0.75); ctx.fill();
    }
    if (L.sSpinGlint > 0 && k > 0.05) {   // a glint that turns with the old tumble
      ctx.rotate(this.rot - Math.atan2(this.vy, this.vx)); ctx.fillStyle = `rgba(255,255,255,${(0.5 * L.sSpinGlint * k).toFixed(3)})`;
      const gl = r * 1.25, gw2 = Math.max(1, r * 0.09);
      ctx.fillRect(-gl, -gw2 / 2, 2 * gl, gw2); ctx.fillRect(-gw2 / 2, -gl * 0.6, gw2, gl * 1.2);
    }
    ctx.restore();
  };

  /* ========================================================== ATMOSPHERE */
  const HUES = { violet: [268, 228, 300], teal: [190, 230, 160], ember: [330, 280, 20] };
  let nebCv = null, nebKey = '';
  /* the nebula, painted once into a small canvas and stretched: soft blobs, blurred */
  function nebula(g) {
    const hs = L.nebHue === 'level' ? (g.activeColors || [0, 1, 2]).slice(0, 3).map(ci => hueAt(ci).h) : HUES[L.nebHue] || HUES.violet;
    const key = hs.join(',');
    if (nebCv && nebKey === key) return nebCv;
    const W = 480, H = 300, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const c = cv.getContext('2d'); let s = 7;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    c.filter = 'blur(18px)';
    for (let i = 0; i < 14; i++) {
      const x = rnd() * W, y = rnd() * H, R = 40 + rnd() * 120, h = hs[i % hs.length], gr = c.createRadialGradient(x, y, 0, x, y, R);
      gr.addColorStop(0, `hsla(${h},70%,${38 + rnd() * 18}%,${0.35 + rnd() * 0.3})`); gr.addColorStop(1, `hsla(${h},70%,40%,0)`);
      c.fillStyle = gr; c.fillRect(x - R, y - R, 2 * R, 2 * R);
    }
    nebCv = cv; nebKey = key; return cv;
  }
  /* stars in three depths; positions are fractions of the view so they fill any aspect */
  const STARS = []; { let s = 11; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 160; i++) STARS.push({ x: rnd(), y: rnd(), d: [0.25, 0.55, 1][i % 3], r: 0.6 + rnd() * 1.2, tw: rnd() * 6.283, big: rnd() < 0.05 }); }
  function atmosphere(ctx, g, x0, y0, x1, y1) {
    const w = x1 - x0, h = y1 - y0, t = now(), A = g.arena, p = g.player;
    ctx.save();
    if (L.bgDim > 0) { ctx.fillStyle = `rgba(10,9,20,${L.bgDim.toFixed(3)})`; ctx.fillRect(x0, y0, w, h); }   // quiets the grid
    if (L.neb > 0) {
      const cv = nebula(g), dx = Math.sin(t * 0.03 * L.nebDrift) * w * 0.04, dy = Math.cos(t * 0.023 * L.nebDrift) * h * 0.04;
      ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = L.neb;
      ctx.drawImage(cv, x0 - w * 0.06 + dx, y0 - h * 0.06 + dy, w * 1.12, h * 1.12);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
    if (L.stars > 0 && L.starA > 0) {
      const n = Math.round(STARS.length * Math.min(1, L.stars)), px = p ? (p.x - A.cx) : 0, py = p ? (p.y - A.cy) : 0, vw = VW();
      for (let i = 0; i < n; i++) {
        const s = STARS[i], drift = t * 6 * s.d;
        let x = x0 + ((s.x * w - px * 0.04 * s.d * L.parallax - drift) % w + w) % w, y = y0 + ((s.y * h - py * 0.04 * s.d * L.parallax) % h + h) % h;
        const a = L.starA * (0.35 + 0.65 * s.d) * (0.6 + 0.4 * Math.sin(t * 1.3 + s.tw));
        ctx.fillStyle = `rgba(225,220,255,${a.toFixed(3)})`;
        ctx.beginPath(); ctx.arc(x, y, s.r * vw * (0.6 + 0.6 * s.d), 0, 6.283); ctx.fill();
        if (s.big) { ctx.fillStyle = `rgba(235,230,255,${(a * 0.5).toFixed(3)})`; ctx.fillRect(x - 7 * vw, y - 0.5 * vw, 14 * vw, vw); ctx.fillRect(x - 0.5 * vw, y - 5 * vw, vw, 10 * vw); }
      }
    }
    if (L.vignette > 0) {
      const R = Math.hypot(w, h) / 2, gr = ctx.createRadialGradient(A.cx, A.cy, R * 0.35, A.cx, A.cy, R);
      gr.addColorStop(0, 'rgba(6,5,14,0)'); gr.addColorStop(1, `rgba(6,5,14,${(0.75 * L.vignette).toFixed(3)})`);
      ctx.fillStyle = gr; ctx.fillRect(x0, y0, w, h);
    }
    ctx.restore();
  }
  let wallsDue = false;
  // the game may not be up yet when the lab injects this
  (function hook() {
    if (typeof PM !== 'undefined') return;   // Prism M calls walls() from its own frame (www/js/draw.js)
    const G = window.GAME && window.GAME.constructor.prototype;
    if (!G || !G._drawArena || !window.GAME.fx) return setTimeout(hook, 100);
    // walls go over the hazards (so a beam comes out of its opening) and under the cube: drawn just before the fx
    const FX = Object.getPrototypeOf(window.GAME.fx), fx0 = FX.draw;
    FX.draw = function (ctx) { if (wallsDue) { wallsDue = false; drawWalls(ctx, window.GAME); } return fx0.apply(this, arguments); };
    const up0 = G.update; clock = performance.now() / 1000;
    G.update = function (dt, rdt) { clock += Math.min(0.1, rdt === undefined ? dt : rdt) || 0; return up0.apply(this, arguments); };
    const arena0 = G._drawArena;
    G._drawArena = function (ctx) {
      arena0.call(this, ctx);
      wallsDue = live() && L.walls && this.state !== 'title' && this.state !== 'select';
      if (!live()) L = SPACE;   // Classic gets the same faint, still specks
      else if (!L.bg) return;
      const A = this.arena, hw = (this.w / 2) / this.scale + 60, hh = (this.h / 2) / this.scale + 60;
      atmosphere(ctx, this, A.cx - hw, A.cy - hh, A.cx + hw, A.cy + hh);
    };
  })();

  window.LASERLAB = { L: LAB_L, L0, SPACE, live, walls: (ctx, g) => { if (live() && L.walls) drawWalls(ctx, g); }, set(o) { Object.assign(LAB_L, o); if ('nebHue' in o) nebKey = ''; save(); } };
})();
