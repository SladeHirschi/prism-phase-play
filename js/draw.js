'use strict';
/* Rendering. Every visual reads PM.LOOK live, so the Piece Lab (js/lab.js)
   can change it mid-frame. The floor, intro reveal, dust, flashes and
   controls are drawn in screen points; everything in play in world units
   (the desktop's 720-tall arena, stretched wide to fit the phone). */
(function () {
  const LK = PM.LOOK;
  const D = PM.draw = {};
  let view = { k: 1, ox: 0, oy: 0 }, DPR = 1;

  /* ---------------- helpers ---------------- */
  const lw = x => Math.max(0.75 / view.k, x * 1.25 * LK.lineWeight);   // game line widths, world units
  const blur = x => x * view.k * DPR;
  // the orb's ring: the hairline floor at the game's own scale, so a card's small preview doesn't fatten it (×ringW)
  const orbLw = () => Math.max(0.75 / ((PM.game && PM.game.view && PM.game.view.k) || view.k), 1.25 * LK.lineWeight);                                  // shadowBlur ignores the transform
  function hexRgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function shade(hex, amt) {
    const [r, g, b] = hexRgb(hex), t = amt < 0 ? 0 : 255, p = Math.abs(amt);
    return `rgb(${Math.round(r + (t - r) * p)},${Math.round(g + (t - g) * p)},${Math.round(b + (t - b) * p)})`;
  }
  function rr(g, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  function glow(g, x, y, r, ci, sat, light, a) {
    if (r <= 0 || a <= 0.003) return;
    const h = hueAt(ci).h, gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `hsla(${h},${sat}%,${light}%,${a})`);
    gr.addColorStop(0.4, `hsla(${h},${sat}%,${light}%,${a * 0.42})`);
    gr.addColorStop(1, `hsla(${h},${sat}%,${light}%,0)`);
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const outBack = (t, c = 1.70158) => 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
  const outCubic = t => 1 - Math.pow(1 - t, 3);
  const span = (p, a, b) => clamp((p - a) / (b - a), 0, 1);
  D.rr = rr;
  D.player = (...a) => player(...a); D.orb = (...a) => orb(...a);   // js/won-hero.js draws the cleared screen's cube and orbs with these

  /* ======================================================================
     HAZARDS — the desktop classes, redrawn
     ==================================================================== */
  const isSafe = (h, G) => G.player.colorIndex === h.ci || G.player.invuln > 0;
  const bigL = () => Math.hypot(innerWidth, innerHeight) / view.k;
  const blink = (k, base) => (LK.warnBlink > 0 ? base + (1 - base) * Math.abs(Math.sin(k * Math.PI * 4 * LK.warnBlink)) : 1);

  /* Wave warnings. 'desktop' is hazards.js Wave.drawTele as it ships on
     desktop: a faint hollow ghost of the band at the edge it enters from,
     both walls dashed and crawling (the leading one heavier), and arrows
     marching ahead of it at a pace set by the wave's speed. The others are
     variations on it. */
  Wave.prototype.drawTele = function (g, G) {
    const k = clamp01(this.t / this.tele), L = bigL(), th = this.th, ci = this.ci, A = LK.warnAlpha;
    const ext = this._ext(G), back = -ext, lead = -ext + th;
    const a = (0.22 + 0.2 * blink(k, 0)) * A;
    const fast = this.speed >= 0.6 * CANON.w;
    // older saved lab settings may name warnings that no longer exist
    const st = ['desktop', 'bright', 'marching', 'pulse', 'preview'].includes(LK.waveWarn) ? LK.waveWarn : 'desktop';
    g.save(); g.translate(G.arena.cx, G.arena.cy); g.rotate(this.ang);

    // the ghost: faint fill (not for 'marching', which is arrows and a line)
    if (st !== 'marching') { g.fillStyle = col(ci, 1, a * (st === 'bright' ? 0.32 : 0.22)); g.fillRect(back, -L, th, L * 2); }

    if (st === 'preview') {
      // a thin line runs the wave's whole path ahead of time, at its speed
      const span = ext * 2 + th, pos = back + th + ((this.t * this.speed * 1.6) % span);
      g.strokeStyle = col(ci, 1.3, 0.35 * A * (1 - k * 0.3)); g.lineWidth = lw(1.5);
      g.beginPath(); g.moveTo(pos, -L); g.lineTo(pos, L); g.stroke();
    }

    // walls
    const dashed = st !== 'pulse';
    if (dashed) { g.setLineDash([16, 12]); g.lineDashOffset = -this.t * 60; }
    if (st !== 'marching') {
      g.strokeStyle = col(ci, 1.25, (0.5 + 0.35 * k) * A); g.lineWidth = lw(2.5);
      g.beginPath(); g.moveTo(back, -L); g.lineTo(back, L); g.stroke();
    }
    let lw2 = 3.5, la = (0.55 + 0.4 * k) * A;
    if (st === 'pulse') {
      // the leading wall pulses faster as the warning runs out
      const hz = 2 + 10 * k * k, p = 0.5 + 0.5 * Math.sin(this.t * hz * Math.PI * 2);
      lw2 = 3 + 3 * p; la = (0.45 + 0.5 * p) * A;
      g.shadowColor = col(ci, 1.3, 1); g.shadowBlur = blur(10 * p);
    }
    if (st === 'bright') { g.shadowColor = col(ci, 1.3, 1); g.shadowBlur = blur(8 + 8 * k); }
    g.strokeStyle = col(ci, 1.25, la); g.lineWidth = lw(lw2);
    g.beginPath(); g.moveTo(lead, -L); g.lineTo(lead, L); g.stroke();
    g.setLineDash([]); g.shadowBlur = 0;

    // arrows marching the way it will travel; a fast wave doubles each one
    if (LK.warnChevrons) {
      const run = 48, march = this.t * this.speed * 0.12, c = LK.chevronSize / 12;
      for (let y = -L * 0.45; y <= L * 0.45; y += LK.chevronGap * 1.33) {
        for (let j = 0; j < 2; j++) {
          const p = ((((march + y * 0.1) / run + j * 0.5) % 1) + 1) % 1;
          const ox = lead + 10 + p * run;
          g.fillStyle = col(ci, 1.25, (0.5 + 0.4 * k) * Math.sin(p * Math.PI) * A * (st === 'bright' ? 1.25 : 1));
          for (let n = 0; n < (fast ? 2 : 1); n++) {
            const cx = ox + n * 12 * c;
            g.beginPath(); g.moveTo(cx + 14 * c, y); g.lineTo(cx, y - 9 * c); g.lineTo(cx, y + 9 * c); g.closePath(); g.fill();
          }
        }
      }
    }
    g.restore();
  };

  // one band in the rotated frame: x across the band (travel is +x), y along it
  function band(g, ci, s, th, L, safe) {
    const tr = s - th / 2, ld = s + th / 2;
    if (safe && LK.safeStyle !== 'faded') {
      g.strokeStyle = col(ci, 1.2, Math.min(1, LK.safeAlpha * 2.8)); g.lineWidth = lw(1.5);
      if (LK.safeStyle === 'ghost') g.setLineDash([12, 10]);
      g.beginPath(); g.moveTo(tr, -L); g.lineTo(tr, L); g.moveTo(ld, -L); g.lineTo(ld, L); g.stroke(); g.setLineDash([]);
      return;
    }
    const fa = safe ? LK.safeAlpha : LK.waveFill, ea = safe ? Math.min(1, LK.safeAlpha * 2.3) : LK.waveEdge;
    const ew = LK.waveEdgeW, glowOn = !safe && LK.waveGlow > 0;
    const edges = (wTr, wLd, aTr, aLd) => {
      if (glowOn) { g.shadowColor = col(ci, 1.2, 1); g.shadowBlur = blur(18 * LK.waveGlow); }
      g.strokeStyle = col(ci, 1.3, aTr); g.lineWidth = lw(wTr); g.beginPath(); g.moveTo(tr, -L); g.lineTo(tr, L); g.stroke();
      g.strokeStyle = col(ci, 1.3, aLd); g.lineWidth = lw(wLd); g.beginPath(); g.moveTo(ld, -L); g.lineTo(ld, L); g.stroke();
      g.shadowBlur = 0;
    };
    const lead = 1 + LK.waveLead * 1.5;
    switch (LK.waveStyle) {
      case 'striped': case 'solid':
        g.fillStyle = col(ci, 1, fa); g.fillRect(tr, -L, th, L * 2);
        edges(ew, ew * lead, ea, ea);
        if (LK.waveStyle === 'striped' && LK.hatchSpacing > 0) {
          g.strokeStyle = col(ci, 1.25, safe ? LK.safeAlpha * 0.5 : fa * 0.44); g.lineWidth = lw(2);
          g.beginPath();
          for (let y = -L; y < L; y += LK.hatchSpacing * LK.hazardScale) { g.moveTo(tr, y); g.lineTo(ld, y + th * LK.hatchSlope); }
          g.stroke();
        }
        break;
      case 'glass': {
        // faint at the back, bright at the leading edge, with a sheen line
        const gr = g.createLinearGradient(tr, 0, ld, 0);
        gr.addColorStop(0, col(ci, 1, fa * 0.3)); gr.addColorStop(1, col(ci, 1.15, fa * 0.95));
        g.fillStyle = gr; g.fillRect(tr, -L, th, L * 2);
        g.strokeStyle = `rgba(255,255,255,${safe ? 0.04 : 0.16})`; g.lineWidth = lw(1.5);
        g.beginPath(); g.moveTo(tr + th * 0.28, -L); g.lineTo(tr + th * 0.28, L); g.stroke();
        edges(ew * 0.5, ew * 1.6 * lead, ea * 0.5, ea);
        break;
      }
      case 'beam': {
        const gr = g.createLinearGradient(tr, 0, ld, 0);
        gr.addColorStop(0, col(ci, 1, 0)); gr.addColorStop(0.5, col(ci, 1.2, fa * 1.2)); gr.addColorStop(1, col(ci, 1, 0));
        g.fillStyle = gr; g.fillRect(tr, -L, th, L * 2);
        if (!safe) { g.shadowColor = col(ci, 1.3, 1); g.shadowBlur = blur(14 + 22 * LK.waveGlow); }
        g.strokeStyle = col(ci, 1.65, ea); g.lineWidth = lw(ew * 1.2); g.beginPath(); g.moveTo(s, -L); g.lineTo(s, L); g.stroke();
        g.shadowBlur = 0;
        break;
      }
      case 'outline':
        g.fillStyle = col(ci, 1, fa * 0.18); g.fillRect(tr, -L, th, L * 2);
        edges(ew, ew * lead, ea, ea);
        g.strokeStyle = col(ci, 1.3, ea * 0.45); g.lineWidth = lw(1.2);
        g.beginPath(); g.moveTo(tr + 6, -L); g.lineTo(tr + 6, L); g.moveTo(ld - 6, -L); g.lineTo(ld - 6, L); g.stroke();
        break;
      case 'soft': {
        const gr = g.createLinearGradient(tr, 0, ld, 0);
        gr.addColorStop(0, col(ci, 1, 0)); gr.addColorStop(0.5, col(ci, 1.1, Math.min(1, fa * 1.3))); gr.addColorStop(1, col(ci, 1, 0));
        g.fillStyle = gr; g.fillRect(tr - th * 0.15, -L, th * 1.3, L * 2);
        break;
      }
    }
    if (LK.waveLead > 0 && !safe && LK.waveStyle !== 'beam') {
      g.shadowColor = col(ci, 1.4, 1); g.shadowBlur = blur(10 * LK.waveLead);
      g.strokeStyle = col(ci, 1.6, ea * LK.waveLead); g.lineWidth = lw(ew * 0.6);
      g.beginPath(); g.moveTo(ld, -L); g.lineTo(ld, L); g.stroke(); g.shadowBlur = 0;
    }
  }
  Wave.prototype.draw = function (g, G) {
    g.save(); g.translate(G.arena.cx, G.arena.cy); g.rotate(this.ang);
    band(g, this.ci, this.s, this.th, bigL(), isSafe(this, G));
    g.restore();
  };

  function shardRot(h) {
    if (LK.shardStyle === 'dart') return Math.atan2(h.vy, h.vx);
    if (h._r0 === undefined) h._r0 = h.rot;
    return h._r0 + (h.rot - h._r0) * LK.shardSpin;
  }
  function shardPath(g, x, y, r, sides, rot) {
    switch (LK.shardStyle) {
      case 'rounded': roundPolyPath(g, x, y, r * 1.08, sides, rot, r * 0.32); break;
      case 'dart':
        g.beginPath();
        g.moveTo(x + Math.cos(rot) * r * 1.5, y + Math.sin(rot) * r * 1.5);
        g.lineTo(x + Math.cos(rot + 2.45) * r, y + Math.sin(rot + 2.45) * r);
        g.lineTo(x - Math.cos(rot) * r * 0.35, y - Math.sin(rot) * r * 0.35);
        g.lineTo(x + Math.cos(rot - 2.45) * r, y + Math.sin(rot - 2.45) * r);
        g.closePath(); break;
      default: polyPath(g, x, y, r, sides, rot);
    }
  }
  Shard.prototype.drawTele = function (g, G) {
    const k = clamp01(this.t / this.tele), A = LK.warnAlpha;
    const sp = Math.hypot(this.vx, this.vy) || 1, L = LK.shardWarnLen === 'short' ? 260 : bigL();
    const dx = this.vx / sp, dy = this.vy / sp, rot = shardRot(this);
    g.save();
    if (LK.shardWarn !== 'none') {
      g.lineWidth = lw(2.5);
      if (LK.shardWarnLen === 'short') {
        const gr = g.createLinearGradient(this.x, this.y, this.x + dx * L, this.y + dy * L);
        gr.addColorStop(0, col(this.ci, 1.1, (0.3 + 0.35 * k) * A)); gr.addColorStop(1, col(this.ci, 1.1, 0));
        g.strokeStyle = gr;
      } else g.strokeStyle = col(this.ci, 1.1, (0.26 + 0.28 * k) * A);
      if (LK.shardWarn === 'dashed') { g.setLineDash([10, 10]); g.lineDashOffset = -this.t * 90; }
      if (LK.shardWarn === 'dotted') { g.lineCap = 'round'; g.setLineDash([0.1, 12]); g.lineDashOffset = -this.t * 60; g.lineWidth = lw(3.5); }
      g.beginPath(); g.moveTo(this.x, this.y); g.lineTo(this.x + dx * L, this.y + dy * L); g.stroke(); g.setLineDash([]);
    }
    const al = (0.35 + 0.45 * blink(k, 0)) * A;
    g.lineWidth = lw(2.5);
    if (LK.muzzle === 'ring') {
      g.strokeStyle = col(this.ci, 1.2, al); g.beginPath(); g.arc(this.x, this.y, this.r * (1 + 2.4 * (1 - k)), 0, Math.PI * 2); g.stroke();
      shardPath(g, this.x, this.y, this.r * 0.9, this.sides, rot); g.fillStyle = col(this.ci, 1, 0.2 * A); g.fill();
    } else if (LK.muzzle === 'pulse') {
      shardPath(g, this.x, this.y, this.r * (0.8 + 0.3 * k), this.sides, rot); g.fillStyle = col(this.ci, 1.1, al * 0.6); g.fill();
    } else {
      g.strokeStyle = col(this.ci, 1.2, al); shardPath(g, this.x, this.y, this.r * (1 + (1 - k) * 0.7), this.sides, rot); g.stroke();
    }
    g.restore();
  };
  Shard.prototype.draw = function (g, G) {
    const safe = isSafe(this, G), rot = shardRot(this), ci = this.ci;
    const sp = Math.hypot(this.vx, this.vy) || 1;
    if (LK.shardTrailStyle === 'echo') for (let i = this.trail.length - 1; i >= 1; i -= 2) {
      const q = this.trail[i];
      g.fillStyle = col(ci, 1, (i / this.trail.length) * 0.17 * (safe ? 0.25 : 1));
      shardPath(g, q.x, q.y, this.r * (0.3 + (0.5 * i) / this.trail.length), this.sides, rot); g.fill();
    } else if (LK.shardTrailStyle === 'streak') {
      const len = this.r * 5, ex = this.x - (this.vx / sp) * len, ey = this.y - (this.vy / sp) * len;
      const gr = g.createLinearGradient(this.x, this.y, ex, ey);
      gr.addColorStop(0, col(ci, 1.2, safe ? 0.08 : 0.4)); gr.addColorStop(1, col(ci, 1, 0));
      g.strokeStyle = gr; g.lineWidth = this.r * 1.1; g.lineCap = 'round';
      g.beginPath(); g.moveTo(this.x, this.y); g.lineTo(ex, ey); g.stroke(); g.lineCap = 'butt';
    }
    if (safe && LK.safeStyle !== 'faded') {
      g.strokeStyle = col(ci, 1.2, Math.min(1, LK.safeAlpha * 2.8)); g.lineWidth = lw(1.5);
      if (LK.safeStyle === 'ghost') g.setLineDash([5, 5]);
      shardPath(g, this.x, this.y, this.r, this.sides, rot); g.stroke(); g.setLineDash([]);
      return;
    }
    if (!safe && LK.shardGlow > 0) { g.shadowColor = col(ci, 1.2, 1); g.shadowBlur = blur(16 * LK.shardGlow); }
    shardPath(g, this.x, this.y, this.r, this.sides, rot);
    g.fillStyle = col(ci, 1, safe ? LK.safeAlpha * 1.4 : LK.shardFill); g.fill();
    g.shadowBlur = 0;
    g.strokeStyle = col(ci, 1.35, safe ? LK.safeAlpha * 2.3 : LK.shardEdge); g.lineWidth = lw(2.5); g.stroke();
    if (!safe && LK.shardStyle === 'crystal') {
      // facets: spokes to each corner, the top half lit
      g.strokeStyle = col(ci, 1.5, 0.45); g.lineWidth = lw(1);
      g.beginPath();
      for (let i = 0; i < this.sides; i++) { const a = rot + (i / this.sides) * Math.PI * 2; g.moveTo(this.x, this.y); g.lineTo(this.x + Math.cos(a) * this.r, this.y + Math.sin(a) * this.r); }
      g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.14)';
      g.beginPath(); g.moveTo(this.x, this.y);
      for (let i = 0; i <= 1; i++) { const a = rot + (i / this.sides) * Math.PI * 2; g.lineTo(this.x + Math.cos(a) * this.r, this.y + Math.sin(a) * this.r); }
      g.closePath(); g.fill();
    }
    if (!safe && LK.shardCore > 0) { shardPath(g, this.x, this.y, this.r * 0.38, this.sides, rot); g.fillStyle = `rgba(255,255,255,${LK.shardCore})`; g.fill(); }
  };

  const deskBloomTele = Bloom.prototype.drawTele;
  Bloom.prototype.drawTele = function (g, G) {
    if (LK.bloomWarn === 'desktop') return deskBloomTele.call(this, g, G);
    // 'petals': a closing ring, and an arrow where each shard will fly
    const k = clamp01(this.t / this.tele), A = LK.warnAlpha;
    g.save(); g.translate(this.x, this.y);
    g.strokeStyle = col(this.ci, 1.2, (0.35 + 0.5 * k) * A); g.lineWidth = lw(2.5);
    g.beginPath(); g.arc(0, 0, 100 - 70 * k * k, 0, Math.PI * 2); g.stroke();
    for (let i = 0; i < this.petals; i++) {
      const a = this.offset + (i / this.petals) * Math.PI * 2, r = 34 + 26 * k, c = this.petalColor(i);
      g.fillStyle = col(c, 1.2, (0.25 + 0.6 * k) * A * blink(k, 0.5));
      g.beginPath();
      g.moveTo(Math.cos(a) * (r + 12), Math.sin(a) * (r + 12));
      g.lineTo(Math.cos(a + 0.22) * r, Math.sin(a + 0.22) * r);
      g.lineTo(Math.cos(a - 0.22) * r, Math.sin(a - 0.22) * r);
      g.closePath(); g.fill();
    }
    polyPath(g, 0, 0, 10 + 5 * k, 6, this.t * 2); g.fillStyle = col(this.ci, 1, (0.4 + 0.4 * k) * A); g.fill();
    g.restore();
  };

  /* ======================================================================
     FRAME
     ==================================================================== */
  D.frame = function (g, G, dpr) {
    view = G.view; DPR = dpr;
    const W = G.W, H = G.H, P = G.player;
    const ps = { x: view.ox + P.x * view.k, y: view.oy + P.y * view.k };
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const sh = G.shake.v > 0 && LK.hitShake ? G.shake.v * LK.shakeAmt : 0;
    if (sh) g.translate((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh);
    floor(g, G, W, H, ps);
    // world
    g.save(); g.translate(view.ox, view.oy); g.scale(view.k, view.k);
    if (G.orb) { g.globalAlpha = G.orb.had ? 0.3 : 1; orb(g, G, G.orb); g.globalAlpha = 1; }   // one you already own shows faded
    for (const h of G.hazards) (h.state === 'tele' ? h.drawTele(g, G) : h.draw(g, G));
    if ((G.state !== 'dead' || G.deadT < PM.GLASS.hold) && G.playerScale > 0.001) {   // dead: whole a beat under the glass's crack lines
      const pk = G.phase ? G.phase.k : 0;
      if (G.phaseTrail && G.phaseTrail.length > 1) phaseSlice(g, G, P);
      if (pk > 0.01 && LK.phaseLens > 0) phaseLens(g, P, pk);
      if (pk > 0.01 && LK.phaseGhost > 0) g.globalAlpha = 1 - LK.phaseGhost * pk;
      player(g, G, P);
      g.globalAlpha = 1;
      if (pk > 0.01 && LK.phaseGlow > 0) phaseGlow(g, P, pk);
    }
    if (window.LASERLAB && G.state !== 'menu') LASERLAB.walls(g, G);   // Lasers look: panelled walls, over the hazards, under the fx
    G.fx.draw(g);
    g.restore();
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (G.flash.a > 0.003) {
      const fa = Math.min(G.flash.a, LK.flashCap);
      g.globalCompositeOperation = 'lighter';
      g.fillStyle = G.flash.white ? `rgba(255,255,255,${fa})` : col(G.flash.ci, 1.2, fa);
      g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over';
    }
    if (LK.showControls && G.showControls) controls(g, G);
    if (LK.progressBar && (G._barDemo || (G.runner && G.mode === 'level' && !G.boss && (G.state === 'play' || G.state === 'paused' || G.state === 'dead')))) progress(g, G);
    if (G.deathVig > 0.01) {   // dying: the dark closes in (desktop updateDying)
      const vg = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.25, W / 2, H / 2, Math.max(W, H) * 0.7);
      vg.addColorStop(0, 'rgba(4,5,8,0)'); vg.addColorStop(1, `rgba(4,5,8,${0.85 * G.deathVig})`);
      g.fillStyle = vg; g.fillRect(0, 0, W, H);
    }
    if (G.hitFlash > 0 && LK.hitFlash) { g.fillStyle = `rgba(255,90,90,${Math.min(G.hitFlash * LK.deathFlash, LK.flashCap * 1.5)})`; g.fillRect(0, 0, W, H); }
  };

  /* ---------------- phasing through your colour (game.js phaseEnter / stepPhase) ---------------- */
  // a pool of the colour's light round you while you're inside it
  function phaseLens(g, P, k) {
    const R = P.half * 4, gr = g.createRadialGradient(P.x, P.y, P.half * 0.6, P.x, P.y, R);
    gr.addColorStop(0, col(P.colorIndex, 1.4, 0.5 * LK.phaseLens * k)); gr.addColorStop(1, col(P.colorIndex, 1.2, 0));
    g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = gr; g.beginPath(); g.arc(P.x, P.y, R, 0, Math.PI * 2); g.fill(); g.restore();
  }
  // the cube's own edge lights up
  function phaseGlow(g, P, k) {
    const s = P.half * 1.08, a = LK.phaseGlow * k;
    g.save(); g.globalCompositeOperation = 'lighter';
    roundRectPath(g, P.x - s, P.y - s, s * 2, s * 2, s * 0.3);
    g.fillStyle = col(P.colorIndex, 1.4, 0.22 * a); g.fill();
    g.strokeStyle = col(P.colorIndex, 1.6, 0.9 * a); g.lineWidth = lw(3); g.stroke();
    g.restore();
  }
  // the cut you leave through it: a bright line that tapers and fades behind you
  function phaseSlice(g, G, P) {
    const T = G.phaseTrail, n = T.length, w0 = P.half * 0.9 * LK.phaseSlice;
    g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
    for (let i = 1; i < n; i++) {
      const a = T[i - 1], b = T[i], f = (1 - b.t / 0.4) * (i / n);
      if (f <= 0.01 || b.gap) continue;
      g.strokeStyle = col(P.colorIndex, 1.3, 0.45 * f); g.lineWidth = w0 * f; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
      g.strokeStyle = `rgba(255,255,255,${(0.7 * f).toFixed(3)})`; g.lineWidth = w0 * f * 0.3; g.stroke();
    }
    g.restore();
  }

  /* ---------------- floor, hex pattern, intro reveal, dust ---------------- */
  // the floor's gradient and vignette don't change frame to frame: bake them once
  let floorCache = null;
  function floorBase(G, W, H) {
    const n = G.activeColors ? G.activeColors.length : 0;
    const key = [W, H, G.dpr, LK.bgColor, LK.bgGradient, LK.vignette, LK.rowTint, n].join();
    if (floorCache && floorCache.key === key) return floorCache.c;
    const c = document.createElement('canvas'); c.width = Math.ceil((W + 40) * G.dpr); c.height = Math.ceil((H + 40) * G.dpr);
    const x = c.getContext('2d'); x.scale(G.dpr, G.dpr); x.translate(20, 20);
    if (LK.bgGradient > 0) {
      const gr = x.createLinearGradient(0, 0, 0, H);
      gr.addColorStop(0, shade(LK.bgColor, LK.bgGradient * 0.12)); gr.addColorStop(1, shade(LK.bgColor, -LK.bgGradient * 0.5));
      x.fillStyle = gr;
    } else x.fillStyle = LK.bgColor;
    x.fillRect(-20, -20, W + 40, H + 40);
    if (LK.rowTint > 0 && PM.rowColor && n) { x.fillStyle = col(PM.rowColor(n), 1, LK.rowTint); x.fillRect(-20, -20, W + 40, H + 40); }   // the row's own colour, faintly
    if (LK.vignette > 0) {
      const R = Math.hypot(W, H) / 2, vg = x.createRadialGradient(W / 2, H / 2, R * 0.35, W / 2, H / 2, R);
      vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, `rgba(0,0,0,${LK.vignette})`);
      x.fillStyle = vg; x.fillRect(-20, -20, W + 40, H + 40);
    }
    floorCache = { key, c };
    return c;
  }
  function floor(g, G, W, H, ps) {
    if (PM.labFloor && (LK.labFloor || (G.state === 'menu' && G.menuRow))) return PM.labFloor(g, G, W, H);   // desktop's lab floor (js/lab-floor.js); off in look.js = this one
    g.drawImage(floorBase(G, W, H), -20, -20, W + 40, H + 40);
    const ci = G.player.colorIndex;
    if (LK.bgTint > 0.005) {
      const tr = g.createRadialGradient(ps.x, ps.y, 0, ps.x, ps.y, Math.max(W, H) * 0.9);
      tr.addColorStop(0, col(ci, 1, LK.bgTint * 1.6)); tr.addColorStop(1, col(ci, 1, LK.bgTint * 0.4));
      g.fillStyle = tr; g.fillRect(0, 0, W, H);
    }
    PM.bg.under(g, G, W, H, ps);
    if (G.intro && G.intro.reveal) introReveal(g, G, W, H, ps);
    else {
      // 1, 2, &3, 4: the floor lines brighten and swell a hair on those hits
      const gv = groove(G);
      if (gv > 0.001) { g.save(); g.translate(W / 2, H / 2); g.scale(1 + gv * 0.008, 1 + gv * 0.008); g.translate(-W / 2, -H / 2); }
      grooveLift = gv * 0.03;
      pattern(g, G, W, H, ps);
      grooveLift = 0;
      if (gv > 0.001) g.restore();
    }
    dust(g, G, W, H);
    PM.bg.edges(g, G, W, H);
  }

  // hex lattice shared by the pattern and the intro, so the reveal ends exactly on the pattern
  function lattice(G, W, H, ps) {
    const sz = LK.patternSize * Math.max(0.6, view.k * 1.6), r = sz / 2, tw = Math.sqrt(3) * r, th = r * 3;
    const da = (LK.driftAngle * Math.PI) / 180, drift = LK.patternDrift * G.time;
    const ox = -(ps.x - W / 2) * LK.parallax + Math.cos(da) * drift, oy = -(ps.y - H / 2) * LK.parallax + Math.sin(da) * drift;
    return { r, tw, th, ox, oy, x0: ((ox % tw) + tw) % tw, y0: ((oy % th) + th) % th };
  }
  let hexCache = null, tileCache = null;
  /* the other floors, as one repeating tile each: [width, height, draw]. Lines on
     a tile's edge are drawn on both edges so they come out whole when tiled. */
  const line = (x, pts) => { x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.stroke(); };
  /* the swap's ripple on the other floors: their own lines lit in the new colour as a pulse runs out
     from the cube, timed as the hex floor's (bg.js rippleLight). paint(ci) draws the lines in that
     colour; it runs clipped to three rings, a stepped bell, which costs far less than the WebGL bend. */
  const RIP_BANDS = [[1.6, 0.18], [0.9, 0.45], [0.4, 0.9]];   // desktop's (mobile-look.js rippleLines)
  function rippleLines(g, G, paint) {
    const R = G.rip; if (!R || LK.swapFx !== 'ripple' || LK.rippleLight <= 0 || (LK.swapBend && PM.bend.ok)) return;
    const k = R.t / R.life, rad = (1 - Math.pow(1 - k, 3)) * R.reach * G.view.k, fade = (1 - k) * (1 - k), band = 34 * G.view.k;
    if (fade < 0.02 || rad < 1) return;
    g.save(); g.globalCompositeOperation = 'lighter';
    for (const [w, f] of RIP_BANDS) {
      g.save(); g.beginPath(); g.arc(R.sx, R.sy, rad + w * band, 0, Math.PI * 2); g.arc(R.sx, R.sy, Math.max(0, rad - w * band), 0, Math.PI * 2, true); g.clip();
      g.globalAlpha = Math.min(0.95, f * fade * LK.rippleLight * 1.4); paint(R.ci); g.restore();   // as bright as desktop's
    }
    g.restore();
  }
  // a tile's lines in a colour, for rippleLines (the tile itself is white)
  function tintPat(g, T, ci) {
    const P = T.tints || (T.tints = {});
    if (!P[ci]) { const c = document.createElement('canvas'); c.width = T.c.width; c.height = T.c.height; const x = c.getContext('2d');
      for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) x.drawImage(T.c, dx, dy);   // spread a pixel: the lit lines are about twice the floor's, as on desktop
      x.globalCompositeOperation = 'source-in'; x.fillStyle = col(ci, 1.35); x.fillRect(0, 0, c.width, c.height); P[ci] = g.createPattern(c, 'repeat'); }
    return P[ci];
  }
  /* THE CAIRO TILING (as desktop's js/mobile-look.js): equal-sided pentagons. Each square of a lattice
     gets a short bar through its middle (across, or upright in the other checker colour) joined to its
     two nearest corners; the lattice itself is never drawn. Bar = L(√7-1)/3 makes all five sides equal. */
  function cairoSquare(x, y, L, upright) {
    const a = L * (Math.sqrt(7) - 1) / 3, cx = x + L / 2, cy = y + L / 2;
    return upright
      ? [[cx, cy - a / 2, cx, cy + a / 2], [cx, cy - a / 2, x, y], [cx, cy - a / 2, x + L, y], [cx, cy + a / 2, x, y + L], [cx, cy + a / 2, x + L, y + L]]
      : [[cx - a / 2, cy, cx + a / 2, cy], [cx - a / 2, cy, x, y], [cx - a / 2, cy, x, y + L], [cx + a / 2, cy, x + L, y], [cx + a / 2, cy, x + L, y + L]];
  }
  const TILES = {
    tri: sz => { const h = sz * Math.sqrt(3) / 2; return [sz, h * 2, (x, w, H) => {
      for (const y of [0, h, H]) line(x, [[0, y], [w, y]]);
      for (const o of [-w / 2, 0, w / 2, w]) { line(x, [[o, 0], [o + w, H]]); line(x, [[o + w, 0], [o, H]]); }
    }]; },
    // offset bricks: two courses a tile, the joints of the second shifted half a brick
    bricks: sz => [sz, sz, (x, w, H) => {
      for (const y of [0, H / 2, H]) line(x, [[0, y], [w, y]]);
      line(x, [[0, 0], [0, H / 2]]); line(x, [[w, 0], [w, H / 2]]); line(x, [[w / 2, H / 2], [w / 2, H]]);
    }],
    diamond: sz => [sz, sz, (x, w, H) => {
      line(x, [[w / 2, 0], [w, H / 2], [w / 2, H], [0, H / 2], [w / 2, 0]]);
    }],
    // pentagons (the Cairo tiling): one tile is 2x2 squares, see cairoSquare
    cairo: sz => [sz * 2, sz * 2, (x, w, H) => {
      for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) for (const s4 of cairoSquare(i * sz, j * sz, sz, (i + j) & 1)) line(x, [[s4[0], s4[1]], [s4[2], s4[3]]]);
    }],
    dots: sz => [sz, sz, (x, w, H) => { x.beginPath(); x.arc(w / 2, H / 2, Math.max(1, LK.patternWidth * 1.5), 0, Math.PI * 2); x.fill(); }],
    cross: sz => [sz, sz, (x, w, H) => { const a = w * 0.12; line(x, [[w / 2 - a, H / 2], [w / 2 + a, H / 2]]); line(x, [[w / 2, H / 2 - a], [w / 2, H / 2 + a]]); }],
    lines: sz => [sz, sz, (x, w, H) => { line(x, [[-1, H + 1], [w + 1, -1]]); line(x, [[-1, 1], [1, -1]]); line(x, [[w - 1, H + 1], [w + 1, H - 1]]); }],
    plaid: sz => [sz, sz, (x, w, H) => {
      line(x, [[0, 0], [w, 0]]); line(x, [[0, H], [w, H]]); line(x, [[0, 0], [0, H]]); line(x, [[w, 0], [w, H]]);
      x.globalAlpha = 0.45; line(x, [[0, H / 2], [w, H / 2]]); line(x, [[w / 2, 0], [w / 2, H]]);
    }],
  };
  const GROOVE = [0, 1, 2.5, 3];   // beats in the bar that pulse
  let grooveLift = 0;
  function groove(G) {
    if (!LK.gridGroove || G.barPos === undefined || G.state !== 'play') return 0;
    let v = 0;
    for (const h of GROOVE) {
      const x = (G.barPos - h + 4) % 4;   // beats since that hit
      if (x < 0.45) v = Math.max(v, Math.pow(1 - x / 0.45, 3));
    }
    return v * LK.gridGroove;
  }
  function pattern(g, G, W, H, ps) {
    if (LK.pattern === 'none' || LK.patternOpacity <= 0) return;
    const alpha = Math.min(1, LK.patternOpacity + (LK.patternPulse ? G.swapFlash * LK.swapGridPulse : 0) + PM.bg.beatGlow(G) * 0.1 + grooveLift);
    const Lt = lattice(G, W, H, ps);
    if (LK.pattern === 'hex') {
      const { r, tw, th } = Lt, dpr = G.dpr;
      if (!hexCache || hexCache.r !== r || hexCache.dpr !== dpr || hexCache.w !== LK.patternWidth) {
        const c = document.createElement('canvas');
        c.width = Math.ceil(tw * dpr); c.height = Math.ceil(th * dpr);
        const x = c.getContext('2d'); x.scale(c.width / tw, c.height / th);
        x.strokeStyle = '#fff'; x.lineWidth = LK.patternWidth; x.beginPath();
        for (const [cx, cy] of [[0, 0], [tw, 0], [tw / 2, r * 1.5], [0, th], [tw, th]]) hexPath(x, cx, cy, r);
        x.stroke();
        hexCache = { c, r, dpr, w: LK.patternWidth, pat: null };
      }
      if (!hexCache.pat) hexCache.pat = g.createPattern(hexCache.c, 'repeat');
      hexCache.pat.setTransform(new DOMMatrix().translateSelf(Lt.x0, Lt.y0).scaleSelf(tw / hexCache.c.width, th / hexCache.c.height));
      g.save(); g.globalAlpha = alpha; g.fillStyle = hexCache.pat; g.fillRect(0, 0, W, H); g.restore();
      rippleLines(g, G, ci => { const p = tintPat(g, hexCache, ci); p.setTransform(new DOMMatrix().translateSelf(Lt.x0, Lt.y0).scaleSelf(tw / hexCache.c.width, th / hexCache.c.height)); g.fillStyle = p; g.fillRect(0, 0, W, H); });
      return;
    }
    if (TILES[LK.pattern]) {   // one tile, drawn once, repeated
      const sz = Lt.r * 2, dpr = G.dpr, key = [LK.pattern, sz, dpr, LK.patternWidth].join();
      if (!tileCache || tileCache.key !== key) {
        const [tw, th, draw] = TILES[LK.pattern](sz), c = document.createElement('canvas');
        c.width = Math.max(1, Math.ceil(tw * dpr)); c.height = Math.max(1, Math.ceil(th * dpr));
        const x = c.getContext('2d'); x.scale(c.width / tw, c.height / th);
        x.strokeStyle = x.fillStyle = '#fff'; x.lineWidth = LK.patternWidth * (LK.pattern === 'diamond' || LK.pattern === 'cairo' ? 1.3 : 1); x.lineJoin = 'round';   // diagonals soften as they drift; a touch wider holds them
        draw(x, tw, th);
        tileCache = { key, c, tw, th, pat: null };
      }
      const T = tileCache;
      if (!T.pat) T.pat = g.createPattern(T.c, 'repeat');
      T.pat.setTransform(new DOMMatrix().translateSelf(((Lt.ox % T.tw) + T.tw) % T.tw, ((Lt.oy % T.th) + T.th) % T.th).scaleSelf(T.tw / T.c.width, T.th / T.c.height));
      g.save(); g.globalAlpha = alpha; g.fillStyle = T.pat; g.fillRect(0, 0, W, H); g.restore();
      rippleLines(g, G, ci => { const p = tintPat(g, T, ci); p.setTransform(new DOMMatrix().translateSelf(((Lt.ox % T.tw) + T.tw) % T.tw, ((Lt.oy % T.th) + T.th) % T.th).scaleSelf(T.tw / T.c.width, T.th / T.c.height)); g.fillStyle = p; g.fillRect(0, 0, W, H); });
      return;
    }
    const sz = Lt.r * 2;
    g.save(); g.strokeStyle = `rgba(255,255,255,${alpha})`; g.lineWidth = LK.patternWidth; g.beginPath();
    for (let x = (Lt.x0 % sz) - sz; x < W + sz; x += sz) { g.moveTo(Math.round(x) + 0.5, 0); g.lineTo(Math.round(x) + 0.5, H); }
    for (let y = (Lt.y0 % sz) - sz; y < H + sz; y += sz) { g.moveTo(0, Math.round(y) + 0.5); g.lineTo(W, Math.round(y) + 0.5); }
    g.stroke(); g.restore();
    rippleLines(g, G, ci => {
      g.strokeStyle = col(ci, 1.35); g.lineWidth = LK.patternWidth * 2; g.beginPath();
      for (let x = (Lt.x0 % sz) - sz; x < W + sz; x += sz) { g.moveTo(Math.round(x) + 0.5, 0); g.lineTo(Math.round(x) + 0.5, H); }
      for (let y = (Lt.y0 % sz) - sz; y < H + sz; y += sz) { g.moveTo(0, Math.round(y) + 0.5); g.lineTo(W, Math.round(y) + 0.5); }
      g.stroke();
    });
  }
  function hexPath(x, cx, cy, r) {
    for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + (i * Math.PI) / 3, px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r; i ? x.lineTo(px, py) : x.moveTo(px, py); }
    x.closePath();
  }

  /* THE INTRO DRAWS THE FLOOR IT ENDS ON, as desktop's (prism js/mobile-look.js): every line
     of the row's pattern grows out from the point nearest the cube, nearer lines first, bright
     while new with a light on each growing tip; hexes trace their outlines, nearer cells first.
     Floors without lines (dots, cross) keep the old uncovering. */
  const S60 = Math.sin(Math.PI / 3), S45 = Math.SQRT1_2;
  // each pattern's lines as families [angle°, gap, a point on one in tile units, alpha], matching TILES
  const FAMILIES = {
    grid: sz => [[0, sz, 0, 0, 1], [90, sz, 0, 0, 1]],
    plaid: sz => [[0, sz, 0, 0, 1], [90, sz, 0, 0, 1], [0, sz, 0, sz / 2, 0.45], [90, sz, sz / 2, 0, 0.45]],
    tri: sz => [[0, sz * S60, 0, 0, 1], [60, sz / 2 * S60, 0, 0, 1], [120, sz / 2 * S60, 0, 0, 1]],
    diamond: sz => [[45, sz * S45, sz / 2, 0, 1], [135, sz * S45, sz / 2, 0, 1]],
    lines: sz => [[-45, sz * S45, 0, 0, 1]],
    bricks: sz => [[0, sz / 2, 0, 0, 1]],   // the courses; the joints are drawn as segments (see introReveal)
  };
  // the part of the line through (mx,my) along (dx,dy) inside the screen, as [t0, t1] from that point
  function clipT(mx, my, dx, dy, W, H) {
    let t0 = -1e9, t1 = 1e9;
    for (const [p, d, lo, hi] of [[mx, dx, -4, W + 4], [my, dy, -4, H + 4]]) {
      if (Math.abs(d) < 1e-9) { if (p < lo || p > hi) return null; continue; }
      let a = (lo - p) / d, b = (hi - p) / d; if (a > b) [a, b] = [b, a];
      t0 = Math.max(t0, a); t1 = Math.min(t1, b);
    }
    return t1 > t0 ? [t0, t1] : null;
  }
  function introReveal(g, G, W, H, ps) {
    const it = G.intro, Lt = lattice(G, W, H, ps), { r, tw, th } = Lt;
    const maxD = Math.hypot(Math.max(ps.x, W - ps.x), Math.max(ps.y, H - ps.y)) + r * 2;
    const p = clamp(it.t / it.dur / it.revealEnd * 0.72, 0, 1);   // desktop's timing, over the reveal
    it.frontR = outCubic(span(p, 0, 0.72)) * maxD; it.frontPs = ps;
    const fam = FAMILIES[LK.pattern];
    if (LK.pattern !== 'hex' && LK.pattern !== 'cairo' && !fam) { revealTiles(g, G, W, H, ps, it.frontR, r * 3.2); return; }
    const base = LK.patternOpacity, ink = (glow, a) => `rgba(255,255,255,${Math.min(1, (base + 0.16 * glow * LK.introGlow) * a).toFixed(3)})`;
    const when = d => (d / maxD) * 0.42, heads = [];
    g.save(); g.lineWidth = LK.patternWidth; g.lineCap = 'round'; g.lineJoin = 'round';
    if (fam) {
      // a tile floor's origin is (ox, oy); the plain grid is drawn from (x0, y0) (see pattern)
      const sz = Lt.r * 2, ox = LK.pattern === 'grid' ? Lt.x0 : Lt.ox, oy = LK.pattern === 'grid' ? Lt.y0 : Lt.oy;
      for (const [deg, gap, px, py, a] of fam(sz)) {
        const th0 = deg * Math.PI / 180, dx = Math.cos(th0), dy = Math.sin(th0), nx = -dy, ny = dx;
        const c0 = (ox + px) * nx + (oy + py) * ny, cp = ps.x * nx + ps.y * ny, n = Math.ceil(Math.hypot(W, H) / gap) + 2;
        for (let k = Math.round((cp - c0) / gap) - n; k <= Math.round((cp - c0) / gap) + n; k++) {
          const off = c0 + k * gap - cp, mx = ps.x + nx * off, my = ps.y + ny * off;   // the line's point nearest the cube
          const cut = clipT(mx, my, dx, dy, W, H); if (!cut) continue;
          const at = when(Math.abs(off)), e = outCubic(span(p, at, at + 0.3)); if (e <= 0) continue;
          const glow = 1 - span(p, at + 0.15, at + 0.55);
          const x0 = mx + dx * cut[0] * e, y0 = my + dy * cut[0] * e, x1 = mx + dx * cut[1] * e, y1 = my + dy * cut[1] * e;
          g.strokeStyle = ink(glow, a); g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
          if (e < 1) heads.push(x0, y0, x1, y1);
        }
      }
      if (LK.pattern === 'bricks') {   // the joints: short uprights, each growing from its middle
        const bh = sz / 2;
        for (let j = Math.floor(-oy / bh) - 1; oy + j * bh < H + bh; j++) {
          const yc = oy + j * bh + bh / 2, sh = (j & 1) ? sz / 2 : 0;
          for (let x = ((ox + sh) % sz + sz) % sz - sz; x < W + sz; x += sz) {
            const at = when(Math.hypot(x - ps.x, yc - ps.y)), e = outCubic(span(p, at, at + 0.3)); if (e <= 0) continue;
            const glow = 1 - span(p, at + 0.15, at + 0.55);
            g.strokeStyle = ink(glow, 1); g.beginPath(); g.moveTo(x, yc - bh / 2 * e); g.lineTo(x, yc + bh / 2 * e); g.stroke();
            if (e < 1) heads.push(x, yc - bh / 2 * e, x, yc + bh / 2 * e);
          }
        }
      }
    } else if (LK.pattern === 'cairo') {   // every bar and spoke grows from its middle, nearer ones first
      const L = Lt.r * 2, ox = ((Lt.ox % (2 * L)) + 2 * L) % (2 * L) - 2 * L, oy = ((Lt.oy % (2 * L)) + 2 * L) % (2 * L) - 2 * L;
      for (let j = 0; oy + j * L < H + L; j++) for (let i = 0; ox + i * L < W + L; i++) {
        for (const [x0, y0, x1, y1] of cairoSquare(ox + i * L, oy + j * L, L, (i + j) & 1)) {
          const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, at = when(Math.hypot(mx - ps.x, my - ps.y)), e = outCubic(span(p, at, at + 0.3)); if (e <= 0) continue;
          const glow = 1 - span(p, at + 0.15, at + 0.55), ax = mx + (x0 - mx) * e, ay = my + (y0 - my) * e, bx = mx + (x1 - mx) * e, by = my + (y1 - my) * e;
          g.strokeStyle = ink(glow, 1); g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke();
          if (e < 1) heads.push(ax, ay, bx, by);
        }
      }
    } else {
      const rows = Math.ceil(H / th) + 2, cols = Math.ceil(W / tw) + 2, pt = (cx, cy, i) => { const a = Math.PI / 6 + i * Math.PI / 3; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; };
      for (let j = -1; j < rows; j++) for (let i = -1; i < cols; i++) {
        for (const [cx, cy] of [[Lt.x0 + i * tw, Lt.y0 + j * th], [Lt.x0 + i * tw + tw / 2, Lt.y0 + j * th + r * 1.5]]) {
          const at = when(Math.hypot(cx - ps.x, cy - ps.y)), e = outCubic(span(p, at, at + 0.3)); if (e <= 0) continue;
          const glow = 1 - span(p, at + 0.15, at + 0.55), n = e * 6;
          g.strokeStyle = ink(glow, 1); g.beginPath();
          let end = pt(cx, cy, 0); g.moveTo(end[0], end[1]);
          for (let q = 1; q <= 6; q++) {
            const k = Math.min(1, n - (q - 1)); if (k <= 0) break;
            const a0 = pt(cx, cy, q - 1), b0 = pt(cx, cy, q); end = [a0[0] + (b0[0] - a0[0]) * k, a0[1] + (b0[1] - a0[1]) * k]; g.lineTo(end[0], end[1]);
          }
          g.stroke(); if (e < 1) heads.push(end[0], end[1]);
        }
      }
    }
    g.globalCompositeOperation = 'lighter'; g.fillStyle = `rgba(220,226,255,${(0.55 * LK.introGlow).toFixed(3)})`;
    for (let q = 0; q < heads.length; q += 2) { g.beginPath(); g.arc(heads[q], heads[q + 1], 0.45, 0, Math.PI * 2); g.fill(); }
    g.restore();
  }

  /* the same reveal for the row floors that aren't hexes: the floor itself, uncovered
     from the cube outward, its lines bright on the front and a band of light there */
  function revealTiles(g, G, W, H, ps, R, front) {
    if (R <= 0) return;
    const ring = (r0, r1) => { g.beginPath(); g.arc(ps.x, ps.y, r1, 0, Math.PI * 2); if (r0 > 0) g.arc(ps.x, ps.y, r0, 0, Math.PI * 2, true); g.clip('evenodd'); };
    g.save(); ring(0, R); pattern(g, G, W, H, ps); g.restore();
    const o = LK.patternOpacity;
    g.save(); ring(Math.max(0, R - front), R);
    LK.patternOpacity = Math.min(1, o + 0.5 * LK.introGlow); pattern(g, G, W, H, ps); LK.patternOpacity = o;
    const AC = G.activeColors, gr = g.createRadialGradient(ps.x, ps.y, Math.max(0, R - front), ps.x, ps.y, R);
    const c = LK.introFront === 'level' ? AC[Math.floor(G.time * 6) % AC.length] : null;
    gr.addColorStop(0, c === null ? 'rgba(255,255,255,0)' : col(c, 1.3, 0)); gr.addColorStop(1, c === null ? `rgba(255,255,255,${0.07 * LK.introGlow})` : col(c, 1.3, 0.12 * LK.introGlow));
    g.globalCompositeOperation = 'lighter'; g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.restore();
  }

  const motes = [];
  function dust(g, G, W, H) {
    const n = Math.round(LK.dust);
    while (motes.length < n) motes.push({ x: Math.random() * W, y: Math.random() * H, vx: (Math.random() - 0.5) * 6, vy: -2 - Math.random() * 6, s: 0.6 + Math.random() * 1.6, ph: Math.random() * 6 });
    motes.length = Math.min(motes.length, n);
    if (!n) return;
    const dt = G.dt || 0.016;
    for (const m of motes) {
      m.x += m.vx * dt; m.y += m.vy * dt;
      if (m.y < -4) { m.y = H + 4; m.x = Math.random() * W; } if (m.x < -4) m.x = W + 4; if (m.x > W + 4) m.x = -4;
      g.fillStyle = `rgba(255,255,255,${LK.dustAlpha * (0.5 + 0.5 * Math.sin(G.time * 1.3 + m.ph))})`;
      g.beginPath(); g.arc(m.x, m.y, m.s, 0, Math.PI * 2); g.fill();
    }
  }

  /* ---------------- the cube ----------------
     Its motion lives in P.body (game.js bodyStep): d = stretch (+) / squash (−)
     along the heading, rot = body rotation, head = direction of travel. */
  // the trail position `ago` seconds back, interpolated between samples
  function sampleAt(S, now, ago) {
    const t = now - ago;
    for (let i = S.length - 1; i > 0; i--) {
      const b = S[i], a = S[i - 1];
      if (a.t <= t && t <= b.t) { const u = (t - a.t) / Math.max(1e-6, b.t - a.t); return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, rot: a.rot + (b.rot - a.rot) * u, d: a.d + (b.d - a.d) * u, head: b.head }; }
    }
    return null;
  }
  function trail(g, G, P, ci, s, rad, sp) {
    const S = P.samples, style = LK.mvTrail, amt = LK.mvTrailAmt, T = LK.mvTrailTime;
    if (!S || S.length < 2 || amt <= 0 || style === 'none' || style === 'sparks') return;
    if (style === 'ghosts' || style === 'outline') {
      const n = Math.round(3 + 6 * amt);
      for (let i = n; i >= 1; i--) {
        const p = sampleAt(S, G.time, (T * i) / n); if (!p) continue;
        if (Math.hypot(p.x - P.x, p.y - P.y) < s * 0.35) continue;
        const f = 1 - i / (n + 1);
        g.save(); g.translate(p.x, p.y); g.rotate(p.head); g.scale(1 + p.d, 1 - p.d * 0.6); g.rotate(p.rot - p.head);
        if (style === 'ghosts') { g.fillStyle = col(ci, 1, 0.2 * amt * f); rr(g, -s, -s, s * 2, s * 2, rad); g.fill(); }
        else { g.strokeStyle = col(ci, 1.25, 0.45 * amt * f); g.lineWidth = lw(1.6); rr(g, -s * 0.94, -s * 0.94, s * 1.88, s * 1.88, rad); g.stroke(); }
        g.restore();
      }
      return;
    }
    if (style === 'smear') {
      // motion blur: a band as wide as the cube, fading back along the path
      const p = sampleAt(S, G.time, T * 0.7); if (!p) return;
      const dx = P.x - p.x, dy = P.y - p.y, d = Math.hypot(dx, dy);
      if (d < s * 0.3) return;
      const gr = g.createLinearGradient(P.x, P.y, p.x, p.y);
      gr.addColorStop(0, col(ci, 1.1, 0.38 * amt)); gr.addColorStop(1, col(ci, 1, 0));
      g.strokeStyle = gr; g.lineWidth = s * 1.75; g.lineCap = 'butt';
      g.beginPath(); g.moveTo(P.x, P.y);
      for (let k = 1; k <= 6; k++) { const q = sampleAt(S, G.time, (T * 0.7 * k) / 6); if (q) g.lineTo(q.x, q.y); }
      g.stroke();
      return;
    }
    if (style === 'ribbon') {
      // a tapering ribbon through the recent path, filled as one shape
      const pts = [];
      for (let k = 0; k <= 14; k++) { const q = k === 0 ? P : sampleAt(S, G.time, (T * k) / 14); if (q) pts.push(q); }
      if (pts.length < 3) return;
      const L = [], R = [];
      for (let i = 0; i < pts.length; i++) {
        const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
        let nx = -(b.y - a.y), ny = b.x - a.x; const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
        const w = s * 0.85 * (1 - i / (pts.length - 1));
        L.push([pts[i].x + nx * w, pts[i].y + ny * w]); R.push([pts[i].x - nx * w, pts[i].y - ny * w]);
      }
      const end = pts[pts.length - 1];
      const gr = g.createLinearGradient(P.x, P.y, end.x, end.y);
      gr.addColorStop(0, col(ci, 1.15, 0.42 * amt)); gr.addColorStop(1, col(ci, 1, 0));
      g.fillStyle = gr; g.beginPath(); g.moveTo(L[0][0], L[0][1]);
      for (const [x, y] of L) g.lineTo(x, y);
      for (let i = R.length - 1; i >= 0; i--) g.lineTo(R[i][0], R[i][1]);
      g.closePath(); g.fill();
    }
  }

  /* The desktop cube: Player.drawWake + drawBody's square path, as on desktop. */
  function wakeDesktop(g, P) {
    const tr = P.wake; if (!tr || tr.length < 3) return;
    const sp = Math.hypot(P.vx, P.vy); if (sp < 40) return;
    const heat = clamp01((sp - 40) / 260), W = P.half * (0.5 + 0.5 * heat);
    const pts = tr.concat([{ x: P.x, y: P.y }]), n = pts.length, left = [], right = [];
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(i - 1, 0)], b = pts[Math.min(i + 1, n - 1)];
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, px = -dy / d, py = dx / d;
      const k = i / (n - 1), w = W * k * k;      // squared: a point at the tail, not a wedge
      left.push(pts[i].x + px * w, pts[i].y + py * w); right.push(pts[i].x - px * w, pts[i].y - py * w);
    }
    g.beginPath(); g.moveTo(left[0], left[1]);
    for (let i = 2; i < left.length; i += 2) g.lineTo(left[i], left[i + 1]);
    for (let i = right.length - 2; i >= 0; i -= 2) g.lineTo(right[i], right[i + 1]);
    g.closePath();
    const gr = g.createLinearGradient(pts[0].x, pts[0].y, P.x, P.y);
    gr.addColorStop(0, col(P.colorIndex, 1.25, 0)); gr.addColorStop(1, col(P.colorIndex, 1.35, 0.5 * heat + 0.12));
    g.fillStyle = gr; g.fill();
  }
  /* THE TUMBLER (the makeover cube lab's drawCube, motion parts): squash / stretch / tip
     foreshortening / roll along the heading, a stop bounce, lean + bank + spin, a side face
     down-right, the tip showing the side it leaves behind, the face sliding toward travel. */
  function playerTumbler(g, G, P) {
    const T = P.tb || { t: 0, dist: 0, bounceT: 9, ang: 0, bank: 0, spinA: 0 };
    const ci = P.colorIndex, s = P.half, rad = s * PM.skin().corner, DG = Math.PI / 180;
    const spd = Math.hypot(P.vx, P.vy), sp = clamp(spd / 430, 0, 1), idle = 1 - clamp(sp / 0.25, 0, 1);
    wakeDesktop(g, P);
    const hurt = P.invuln > 0 && Math.floor(P.invuln * 10) % 2 === 1;
    g.save();
    if (hurt) g.globalAlpha = 0.35;
    glow(g, P.x, P.y + 6, s * 4.35 * G.playerScale, ci, 55, 52, 0.16 * glowGain(ci) * LK.cubeGlow);
    g.translate(P.x + (P.bodyX || 0), P.y + (P.bodyY || 0) + (P.hopY || 0));
    g.scale(G.playerScale, G.playerScale);
    g.translate(0, LK.tbFloat * Math.sin(T.t * 2.2) * idle);
    const f = P.facing || 0, sq = (P.squash || 0) * LK.tbSquash, st = LK.tbStretch * sp;
    const dX = spd > 1 ? P.vx / spd : 0, dY = spd > 1 ? P.vy / spd : 0;
    let along = (1 + sq) * (1 + st), across = (1 - sq * 0.62) * (1 - st * 0.5);
    along *= 1 - LK.tbTip * LK.tbTipShorten * sp;
    if (LK.tbRoll && sp > 0.1) along *= 0.3 + 0.7 * Math.abs(Math.cos(T.dist / (2 * s) * Math.PI));
    const lift = 1 + LK.tbLift * sp * 0.07; along *= lift; across *= lift;
    g.rotate(f); g.scale(along, across); g.rotate(-f);
    const sb = clamp(P.sb || 0, -0.35, 0.35);
    if (sb) { const d = P.sbDir || 0; g.rotate(d); g.scale(1 - sb, 1 + sb * 0.7); g.rotate(-d); }
    const bk = T.bounceT / 0.4, bounce = bk < 1 ? LK.tbStopBounce * Math.sin(bk * Math.PI * 2) * (1 - bk) : 0, pop = 1 + (P.pop || 0) * 0.3;
    g.scale((1 + bounce) * pop, (1 + bounce) * pop);
    const rot = T.ang + T.bank + T.spinA + LK.tbWobble * DG * Math.sin(T.t * 14) * sp + (LK.tumble ? P.spin || 0 : 0);
    g.rotate(rot);
    const lc = Math.cos(-rot), ls = Math.sin(-rot), lx = dX * lc - dY * ls, ly = dX * ls + dY * lc;
    const br = 1 + LK.tbBreathe * Math.sin(T.t * 2.2 + 1) * idle; g.scale(br, br);
    const lf = LK.tbLift * sp;
    g.fillStyle = `rgba(0,0,0,${LK.tbShadow * (1 - lf * 0.4)})`; rr(g, -s + 2 + lf * 3, -s + 5 + lf * 7, s * 2, s * 2, rad); g.fill();
    if (LK.tbDepth > 0) {
      const dx = Math.SQRT1_2 * LK.tbDepth * s, dy = dx;
      for (let k = 5; k >= 1; k--) { rr(g, -s + dx * k / 5, -s + dy * k / 5, s * 2, s * 2, rad); g.fillStyle = col(ci, LK.tbSideDark + (5 - k) * 0.04, 0.95); g.fill(); }
    }
    const tk = LK.tbTip * sp * s * 0.45;
    if (tk > 0.05) {
      for (let k = 0; k < 4; k++) { rr(g, -s + lx * tk * k / 4, -s + ly * tk * k / 4, s * 2, s * 2, rad); g.fillStyle = col(ci, LK.tbSideDark + k * 0.05, 0.95); g.fill(); }
      g.translate(lx * tk, ly * tk);
    }
    const fp = LK.tbFaceParallax * sp * s * 0.18, F = P.face || { x: 0, y: 0 };
    const nk = Math.min(P.cracks || 0, CHUNKS.length);
    if (nk) chunkClip(g, s, nk);
    cubeBody(g, s, ci, PM.skin(), { prevColor: P.prevColor, colorT: P.colorT, cracks: P.cracks, lookX: lx * sp, lookY: ly * sp, faceX: lx * fp + F.x, faceY: ly * fp + F.y });
    if (nk) { g.restore(); chunkEdges(g, s, nk, rad); }
    if (P.cracks) cracks(g, s, P.cracks);
    if (P.invuln > 0) { g.fillStyle = `rgba(255,255,255,${0.55 * P.invuln * P.invuln})`; rr(g, -s, -s, s * 2, s * 2, rad); g.fill(); }
    g.restore();
  }

  /* THE GLASS CUBE (LK.glass): the desktop glass lab's "Tinted glass" look with its
     "Tumbler (rigid glass)" motion. What's behind is grabbed before the cube's own shadow
     goes down and drawn through it, magnified; denser edges, an inner glow band, a Fresnel
     rim on the lit side, a sharp hotspot; the slot eye cut in as a recess that looks where it
     goes, wanders at rest and blinks. Hits: the corner chunks, one soft dip, then a faint
     heartbeat of light while hurt. Values in GL. */
  // the cube as tuned in desktop's cube lab (2026-11-24, js/glass-cube.js "Yours (default)"): no stripe, small moves lean
  const GL = {
    tint: 0.55, sat: 0.95, gradient: 0.45, refract: 0.5, lens: 1.2, shift: 0.3, chroma: 0.6,
    absorb: 0.25, edgeW: 0.24, innerGlow: 0.2, rim: 0.9, rimW: 1.6, bevel: 0.45, outline: 0.3,
    depth: 0.12, sideDark: 0.62, sideAlpha: 0.85, spec: 0, specW: 0.22, hot: 0.65, sweep: 0.4, glints: 0.3,
    shadow: 0.3, shadowTint: 0.12, caustic: 0.12, glow: 0.1,
    eyeW: 0.72, eyeH: 0.28, eyeY: -0.15, eyeDepth: 0.6, eyeLip: 0.6, eyeGlint: 0.4, eyeLook: 0.55, blinkEvery: 4, eyeWander: 0.35,
    tip: 0.3, bank: 6, stopBounce: 0.096, facePar: 0.42, lift: 0.12, float: 1.12, breathe: 0.0096, restSweep: 0,
    dip: 0.5, beat: 0.35, beatHz: 1.1,
    ease: 0.55, floatCut: 0.25,   // slow moves still lean (1 = straight with speed); the idle float stops by this share of top speed
  };
  const GL0 = Object.assign({}, GL);   // the lab's values; GL is them after the Piece Lab dials
  PM.GLASS = GL;
  const gH = (ci, l = 1, a = 1, sat = 1) => { const c = hueAt(ci); return `hsla(${c.h},${Math.min(100, c.s * sat).toFixed(1)}%,${Math.min(100, c.l * l).toFixed(1)}%,${Math.max(0, a).toFixed(3)})`; };
  let glassSnap = null;
  // the eye's and body's life, kept on the player
  function glassState(P, G, spn) {
    const now = G.time, dt = clamp((now - (P.gT || now)), 0, 0.05); P.gT = now;
    const E = P.gE || (P.gE = { x: 0, y: 0, wx: 0, wy: 0, wt: 0, blink: 0, next: 3, rest: 0, sweepT: 9, ci: P.colorIndex, bank: 0, h0: 0, bounceT: 9, fast: false });
    if (dt <= 0) return E;
    E.rest = spn < 0.05 ? E.rest + dt : 0;
    E.wt -= dt; if (E.wt <= 0) { E.wt = 1.2 + Math.random() * 2.2; const a = Math.random() * Math.PI * 2, r = Math.random(); E.wx = Math.cos(a) * r; E.wy = Math.sin(a) * r * 0.5; }
    const rk = clamp(E.rest / 0.8, 0, 1);
    E.x = damp(E.x, (P.vx / 430) * GL.eyeLook + E.wx * GL.eyeWander * rk, 9, dt);
    E.y = damp(E.y, (P.vy / 430) * GL.eyeLook + E.wy * GL.eyeWander * rk, 9, dt);
    if (GL.blinkEvery > 0) { E.next -= dt; if (E.next <= 0) { E.blink = 0.16; E.next = GL.blinkEvery * (0.6 + Math.random() * 0.8); } }
    E.blink = Math.max(0, E.blink - dt);
    if (P.colorIndex !== E.ci) { E.ci = P.colorIndex; E.sweepT = 0; }
    E.sweepT += dt;
    const sp = Math.hypot(P.vx, P.vy);
    if (sp > 40) { const hd = Math.atan2(P.vy, P.vx), r = Math.atan2(Math.sin(hd - E.h0), Math.cos(hd - E.h0)) / dt; E.h0 = hd; E.bank = damp(E.bank, clamp(r / 8, -1, 1) * GL.bank * Math.PI / 180, 10, dt); }
    else E.bank = damp(E.bank, 0, 10, dt);
    E.bounceT += dt;
    if (spn > 0.6) E.fast = true;
    if (E.fast && spn < 0.15) { E.fast = false; E.bounceT = 0; }
    return E;
  }
  // the two Piece Lab dials over GL0 (1 = as tuned): glassy things scale down toward solid, the tint up toward opaque
  function glassNow() {
    const a = LK.glassAmt, T = LK.glassTilt, B = GL0;
    for (const k of ['refract', 'chroma', 'absorb', 'innerGlow', 'rim', 'spec', 'hot', 'sweep', 'glints', 'shadowTint', 'caustic', 'eyeGlint']) GL[k] = B[k] * a;
    GL.tint = 1 - (1 - B.tint) * a;
    GL.tip = B.tip * T; GL.bank = B.bank * T; GL.facePar = B.facePar * T; GL.lift = B.lift * T;
  }
  function playerGlass(g, G, P) {
    glassNow();
    const c = g, s = P.half, sk = P.skin || PM.skin(), rad = s * sk.corner, ci = P.colorIndex, sat = GL.sat, t = G.time;   // P.skin: the shop's previews
    const sp = Math.hypot(P.vx, P.vy), sp0 = clamp(sp / 430, 0, 1), idle = 1 - clamp(sp0 / Math.max(0.01, GL.floatCut), 0, 1);
    const spn = Math.pow(sp0, GL.ease);   // how much it leans
    const dX = sp > 1 ? P.vx / sp : 0, dY = sp > 1 ? P.vy / sp : 0;
    const E = glassState(P, G, sp0), bob = GL.float * Math.sin(t * 2.1) * idle, lift = GL.lift * spn, hits = P.cracks | 0;
    // what's behind, before the trail and the cube's own glow and shadow go down (the trail used to show through the glass)
    let snap = null;
    if (GL.refract > 0) {
      c.save(); c.translate(P.x, P.y); const m = c.getTransform(); c.restore();
      const k = Math.hypot(m.a, m.b), R = Math.ceil(s * 3.4 * k + 40), sx = Math.round(m.e - R), sy = Math.round(m.f - R);
      const sc = glassSnap || (glassSnap = document.createElement('canvas'));
      if (sc.width !== R * 2) sc.width = sc.height = R * 2;
      const sxc = sc.getContext('2d'); sxc.clearRect(0, 0, R * 2, R * 2);
      try { sxc.drawImage(c.canvas, sx, sy, R * 2, R * 2, 0, 0, R * 2, R * 2); snap = { cv: sc, x: sx, y: sy }; } catch (e) {}
    }
    wakeDesktop(g, P);
    c.save();
    c.scale(1, 1);
    // on the floor: glow, tinted shadow, caustic
    glow(c, P.x, P.y + 6, s * 4.35 * G.playerScale, ci, 55, 52, GL.glow * glowGain(ci) * LK.cubeGlow);
    c.translate(P.x, P.y); c.scale(G.playerScale, G.playerScale);
    const shx = s * (0.12 + lift * 0.25), shy = s * (0.28 + lift * 0.45) - bob * 0.5;
    c.save(); c.filter = `blur(${(2 + lift * 6).toFixed(1)}px)`;
    rr(c, -s + shx, -s + shy, s * 2, s * 2, rad); c.fillStyle = `rgba(0,0,0,${GL.shadow * (1 - lift * 0.4)})`; c.fill();
    rr(c, -s + shx, -s + shy, s * 2, s * 2, rad); c.fillStyle = gH(ci, 1.1, GL.shadowTint, sat); c.fill();
    c.restore();
    c.save(); c.globalCompositeOperation = 'lighter'; c.filter = 'blur(3px)';
    const cg = c.createRadialGradient(shx - s * 0.15, shy - s * 0.1, 0, shx - s * 0.15, shy - s * 0.1, s * 0.55);
    cg.addColorStop(0, gH(ci, 1.6, 0.55 * GL.caustic, sat)); cg.addColorStop(1, gH(ci, 1.6, 0, sat));
    c.fillStyle = cg; c.beginPath(); c.ellipse(shx - s * 0.15, shy - s * 0.1, s * 0.6, s * 0.45, -0.5, 0, Math.PI * 2); c.fill(); c.restore();
    // the body's frame
    c.translate(0, bob - lift * s * 0.15);
    const bk = E.bounceT / 0.4, bounce = bk < 1 ? GL.stopBounce * Math.sin(bk * Math.PI * 2) * (1 - bk) : 0;
    const br = 1 + GL.breathe * Math.sin(t * 2.2 + 1) * idle, pop = 1 + (P.pop || 0) * 0.3;
    c.rotate(P.facing || 0); c.scale((1 - GL.tip * 0.4 * spn) * (1 + lift * 0.07), 1 + lift * 0.07); c.rotate(-(P.facing || 0));
    c.scale((1 + bounce) * br * pop, (1 + bounce) * br * pop);
    const rot = E.bank; c.rotate(rot);
    const rc = Math.cos(-rot), rs = Math.sin(-rot), lx = dX * rc - dY * rs, ly = dX * rs + dY * rc;
    const body = (x = 0, y = 0, k = 1) => rr(c, -s * k + x, -s * k + y, s * 2 * k, s * 2 * k, rad * k);
    const gk = P.invuln > 0 ? P.invuln / 1.1 : 0;
    if (gk > 0) c.globalAlpha *= 1 - 0.55 * GL.dip * Math.sin(Math.min(1, (1 - gk) * 3) * Math.PI);
    const nk = Math.min(hits, CHUNKS.length);
    if (nk) chunkClip(c, s, nk);
    if (GL.depth > 0) { const dd = Math.SQRT1_2 * GL.depth * s; for (let k = 6; k >= 1; k--) { body(dd * k / 6, dd * k / 6); c.fillStyle = gH(ci, GL.sideDark + (6 - k) * 0.03, GL.sideAlpha, sat); c.fill(); } }
    const tk = GL.tip * spn * s * 0.45;
    if (tk > 0.05) { for (let k = 0; k < 4; k++) { body(lx * tk * k / 4, ly * tk * k / 4); c.fillStyle = gH(ci, GL.sideDark + k * 0.05, GL.sideAlpha, sat); c.fill(); } c.translate(lx * tk, ly * tk); }
    const fpx = lx * GL.facePar * spn * s * 0.18, fpy = ly * GL.facePar * spn * s * 0.18;
    // inside the glass
    c.save(); body(); c.clip();
    if (snap) {
      const m = c.getTransform(), k = Math.hypot(m.a, m.b), cx = m.e, cy = m.f, half = s * 3 * k, src = half / GL.lens, sh = GL.shift * s * k;
      const ox = -P.vx / 430 * sh, oy = -P.vy / 430 * sh, qx = cx - snap.x, qy = cy - snap.y;
      c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = GL.refract;
      try { c.drawImage(snap.cv, qx - src + ox, qy - src + oy, src * 2, src * 2, cx - half, cy - half, half * 2, half * 2); } catch (e) {}
      if (GL.chroma > 0) {
        c.globalCompositeOperation = 'screen'; c.globalAlpha = 0.22 * GL.chroma; const d = 3 * GL.chroma * k;
        try { c.drawImage(snap.cv, qx - src + ox + d, qy - src + oy, src * 2, src * 2, cx - half, cy - half, half * 2, half * 2);
          c.drawImage(snap.cv, qx - src + ox - d, qy - src + oy, src * 2, src * 2, cx - half, cy - half, half * 2, half * 2); } catch (e) {}
        c.globalCompositeOperation = 'source-over';
      }
      c.globalAlpha = 1; c.setTransform(m);
    }
    if (P.colorT < 1) { body(); c.fillStyle = gH(P.prevColor, 1, GL.tint, sat); c.fill(); }
    const ga = c.globalAlpha; c.globalAlpha = ga * (1 - Math.pow(1 - clamp(P.colorT, 0, 1), 3));
    body(); c.fillStyle = gH(ci, 1, GL.tint, sat); c.fill();
    const gr = c.createLinearGradient(0, -s, 0, s); gr.addColorStop(0, gH(ci, 1.45, 0.35 * GL.gradient, sat)); gr.addColorStop(0.5, gH(ci, 1, 0, sat)); gr.addColorStop(1, gH(ci, 0.6, 0.45 * GL.gradient, sat)); body(); c.fillStyle = gr; c.fill();
    c.globalAlpha = ga;
    c.save(); c.filter = `blur(${(s * GL.edgeW * 0.35).toFixed(1)}px)`; body(); c.lineWidth = s * GL.edgeW * 2; c.strokeStyle = gH(ci, 0.62, GL.absorb, sat * 1.15); c.stroke(); c.restore();
    c.save(); c.filter = `blur(${(s * 0.08).toFixed(1)}px)`; body(0, 0, 0.78); c.lineWidth = s * 0.14; c.strokeStyle = gH(ci, 1.55, 0.6 * GL.innerGlow, sat); c.stroke(); c.restore();
    c.save(); body(1.6, 1.6); c.lineWidth = s * 0.1; c.strokeStyle = `rgba(255,255,255,${0.35 * GL.bevel})`; c.stroke(); c.restore();
    c.save(); body(-1.6, -1.6); c.lineWidth = s * 0.1; c.strokeStyle = `rgba(0,0,0,${0.3 * GL.bevel})`; c.stroke(); c.restore();
    // the eye: the slot cut in as a recess (other skins keep their own face)
    if (sk.face === 'visor') {
      const bl = E.blink > 0 ? Math.max(0.12, Math.abs(Math.cos((1 - E.blink / 0.16) * Math.PI))) : 1;
      const ew = s * GL.eyeW, eh = s * GL.eyeH * bl, ex = fpx + E.x * s * 0.16 - ew / 2, ey = fpy + GL.eyeY * s + E.y * s * 0.14 - eh / 2 + s * GL.eyeH * (1 - bl) / 2, er = eh * 0.45;
      const slot = (dx = 0, dy = 0) => rr(c, ex + dx, ey + dy, ew, eh, er);
      slot(); c.fillStyle = gH(ci, 0.38 - 0.07 * hits, 0.35 + 0.6 * GL.eyeDepth, sat * 1.1); c.fill();
      c.save(); slot(); c.clip();
      slot(0, eh * 0.45); c.lineWidth = eh * 0.7; c.strokeStyle = `rgba(0,0,0,${0.45 * GL.eyeDepth})`; c.stroke();
      slot(0, -eh * 0.2); c.lineWidth = Math.max(1, eh * 0.16); c.strokeStyle = `rgba(255,255,255,${0.6 * GL.eyeLip})`; c.stroke();
      c.restore();
      slot(); c.lineWidth = 1.2; c.strokeStyle = gH(ci, 0.35, 0.8, sat); c.stroke();
      if (bl > 0.5) { c.fillStyle = `rgba(255,255,255,${0.85 * GL.eyeGlint})`; c.beginPath(); c.ellipse(ex + ew * 0.24, ey + eh * 0.35, eh * 0.16, eh * 0.11, -0.3, 0, Math.PI * 2); c.fill(); }
    } else { c.save(); c.translate(fpx, fpy); (FACES[sk.face] || FACES.visor)(c, s, ci, { cracks: hits, lookX: E.x, lookY: E.y, t, corner: sk.corner }); c.restore(); }
    // the streak, the light sweep on a swap, the hotspot
    c.save(); c.translate(fpx * 1.3, fpy * 1.3);
    const drift = Math.sin(t * 0.6) * s * 0.18 * GL.restSweep * idle;
    c.save(); c.rotate(-Math.PI / 4); const bw = s * GL.specW * 2, bx = -s * 0.55 + drift;
    const sg = c.createLinearGradient(bx - bw / 2, 0, bx + bw / 2, 0); sg.addColorStop(0, 'rgba(255,255,255,0)'); sg.addColorStop(0.5, `rgba(255,255,255,${0.42 * GL.spec})`); sg.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = sg; c.fillRect(bx - bw / 2, -s * 2, bw, s * 4); c.restore();
    if (E.sweepT < 0.55) {
      c.save(); c.rotate(-Math.PI / 4); const x = (-2 + 4 * E.sweepT / 0.55) * s, w = s * 0.5;
      const g2 = c.createLinearGradient(x - w, 0, x + w, 0); g2.addColorStop(0, 'rgba(255,255,255,0)'); g2.addColorStop(0.5, `rgba(255,255,255,${0.7 * GL.sweep})`); g2.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g2; c.fillRect(x - w, -s * 2, w * 2, s * 4); c.restore();
    }
    c.fillStyle = `rgba(255,255,255,${0.9 * GL.hot})`; c.beginPath(); c.ellipse(-s * 0.62 + drift * 0.3, -s * 0.66, s * 0.13, s * 0.07, -0.7, 0, Math.PI * 2); c.fill(); c.beginPath(); c.arc(-s * 0.4, -s * 0.74, s * 0.035, 0, Math.PI * 2); c.fill();
    c.restore();
    c.save(); c.lineWidth = s * 0.07; c.globalCompositeOperation = 'screen';
    body(s * 0.05 * GL.chroma, 0); c.strokeStyle = `rgba(255,70,110,${0.35 * GL.chroma})`; c.stroke();
    body(-s * 0.05 * GL.chroma, 0); c.strokeStyle = `rgba(70,200,255,${0.35 * GL.chroma})`; c.stroke();
    c.restore();
    // while hurt: a faint heartbeat of light, a little stronger on the last life
    if (GL.beat > 0 && hits) {
      const b = (t * GL.beatHz) % 1, A = GL.beat * (hits >= 2 ? 1 : 0.55);
      const k = A * (Math.exp(-Math.pow((b - 0.08) / 0.05, 2)) + 0.55 * Math.exp(-Math.pow((b - 0.28) / 0.05, 2)));
      if (k > 0.005) { body(); c.fillStyle = `rgba(255,255,255,${0.3 * k})`; c.fill(); }
    }
    c.restore();   // the glass clip
    // the edge: Fresnel rim (lit side) and a fine dark outline
    const rg = c.createLinearGradient(-s, -s, s, s);
    rg.addColorStop(0, `rgba(255,255,255,${0.95 * GL.rim})`); rg.addColorStop(0.45, `rgba(255,255,255,${0.35 * GL.rim})`); rg.addColorStop(1, gH(ci, 1.5, 0.45 * GL.rim, sat));
    body(); c.lineWidth = GL.rimW; c.strokeStyle = rg; c.stroke();
    body(0, 0, 1 + 1.2 / s); c.lineWidth = 1; c.strokeStyle = `rgba(6,6,16,${0.6 * GL.outline})`; c.stroke();
    if (nk) { c.restore(); chunkEdges(c, s, nk, rad); }
    const ph = (t * 0.45) % 1, gl2 = Math.sin(clamp((ph - 0.1) / 0.18, 0, 1) * Math.PI) * (0.4 + 0.6 * idle);
    if (gl2 > 0.01) { const x = s * 0.78, y = -s * 0.8, st = s * 0.42 * gl2 * GL.glints; c.fillStyle = `rgba(255,255,255,${0.95 * gl2})`; c.beginPath(); c.moveTo(x, y - st); c.quadraticCurveTo(x, y, x + st, y); c.quadraticCurveTo(x, y, x, y + st); c.quadraticCurveTo(x, y, x - st, y); c.quadraticCurveTo(x, y, x, y - st); c.fill(); }
    c.restore();
  }

  function playerDesktop(g, G, P) {
    const done = swapWrap(g, G, P);
    if (LK.glass) playerGlass(g, G, P); else if (LK.tbOn) playerTumbler(g, G, P); else playerFlat(g, G, P);
    done();
  }
  /* THE SWAP ON THE DESKTOP-STYLE CUBES (glass, tumbler, flat): the Colour swap
     lab's Cube styles, as a transform round whichever one draws, plus what
     goes behind (prism) or over it (flash). The colour itself cross-fades in
     each cube's own drawing. */
  function swapWrap(g, G, P) {
    P.swapT = Math.min(1, (P.swapT === undefined ? 1 : P.swapT) + (G.dt || 0.016) / Math.max(0.05, LK.cubeSwapTime));
    const u = P.swapT, amt = LK.cubeSwapAmt, s = P.half;
    if (u >= 1) return () => {};
    const e = 1 - Math.pow(1 - u, 3), rr = s * 0.28;
    if (LK.cubeSwap === 'prism') {   // the old and new colour split apart and close back in
      g.save(); g.globalCompositeOperation = 'lighter';
      [[P.prevColor, -1], [P.colorIndex, 1]].forEach(([c, sg]) => {
        const d = (1 - e) * s * (0.5 + amt * 1.4) * sg;
        roundRectPath(g, P.x - s + d, P.y - s - d * 0.4, s * 2, s * 2, rr); g.fillStyle = col(c, 1.2, 0.55 * (1 - u)); g.fill();
      });
      g.restore();
    }
    g.save(); g.translate(P.x, P.y);
    const k = 1 + (1 - u) * amt;
    switch (LK.cubeSwap) {
      case 'pop': g.scale(k, k); break;
      case 'squish': { const w = Math.sin(u * Math.PI * 2.5) * (1 - u); g.scale(1 + w * amt, 1 - w * amt); break; }
      case 'flip': g.scale(Math.max(0.06, Math.abs(Math.cos(u * Math.PI))), 1 + Math.sin(u * Math.PI) * amt * 0.3); break;
      case 'spin': g.rotate((1 - e) * Math.PI / 2); g.scale(1 + (1 - u) * amt * 0.5, 1 + (1 - u) * amt * 0.5); break;
      case 'flash': case 'prism': g.scale(1 + (1 - u) * amt * 0.4, 1 + (1 - u) * amt * 0.4); break;
    }
    g.translate(-P.x, -P.y);
    return () => {
      if (LK.cubeSwap === 'flash') {
        g.save(); g.globalCompositeOperation = 'lighter';
        roundRectPath(g, P.x - s, P.y - s, s * 2, s * 2, rr); g.fillStyle = `rgba(255,255,255,${(0.85 * (1 - u) * (1 - u)).toFixed(3)})`; g.fill();
        g.restore();
      }
      g.restore();
    };
  }
  function playerFlat(g, G, P) {
    const ci = P.colorIndex, s = P.half, rad = s * PM.skin().corner;
    wakeDesktop(g, P);
    const hurt = P.invuln > 0 && Math.floor(P.invuln * 10) % 2 === 1;
    g.save();
    if (hurt) g.globalAlpha = 0.35;
    glow(g, P.x, P.y + 6, s * 4.35 * G.playerScale, ci, 55, 52, 0.16 * glowGain(ci) * LK.cubeGlow);
    // shadow stays on the floor while the body hops
    const hy = P.hopY || 0;
    g.translate(P.x + (P.bodyX || 0), P.y + (P.bodyY || 0));
    g.scale(G.playerScale, G.playerScale);
    if (hy) { const lift = -hy / s; g.fillStyle = `rgba(0,0,0,${0.28 - lift * 0.12})`; g.beginPath(); g.ellipse(2, s * 0.55, s * (1.05 - lift * 0.25), s * (0.5 - lift * 0.1), 0, 0, Math.PI * 2); g.fill(); g.translate(0, hy); }
    const pop = 1 + (P.pop || 0) * 0.3, sq = P.squash || 0, face = P.facing || 0;
    g.rotate(face); g.scale((1 + sq) * pop, (1 - sq * 0.62) * pop); g.rotate(-face);
    // the stop wobble: flatten along the last heading, bulge across it
    const sb = clamp(P.sb || 0, -0.35, 0.35);
    if (sb) { const d = P.sbDir || 0; g.rotate(d); g.scale(1 - sb, 1 + sb * 0.7); g.rotate(-d); }
    const tl = P.tilt || 0;
    g.rotate(tl);
    // motion as a share of top speed, turned into the cube's own (tilted) frame
    const mx = clamp(P.vx / 430, -1, 1), my = clamp(P.vy / 430, -1, 1), ct = Math.cos(-tl), st = Math.sin(-tl);
    const sw0 = LK.shadowSwing * 10, shx = 2 - mx * sw0, shy = 5 - my * sw0;
    g.fillStyle = `rgba(0,0,0,${0.3 + LK.shadowSwing * 0.15 * Math.hypot(mx, my)})`;
    rr(g, -s + shx * ct - shy * st, -s + shx * st + shy * ct, s * 2, s * 2, rad); g.fill();
    // the block's side: straight down at rest, swung out behind when moving
    if (LK.cubeDepth > 0 || LK.cubeDepthLean > 0) {
      const wx = -mx * LK.cubeDepthLean * s * 0.4, wy = LK.cubeDepth * s * 0.5 - my * LK.cubeDepthLean * s * 0.4;
      const dx = wx * ct - wy * st, dy = wx * st + wy * ct, N = 6;
      for (let i = N; i >= 1; i--) {
        const f = i / N;
        g.fillStyle = col(ci, 0.42 + 0.18 * (1 - f), 1); rr(g, -s + dx * f, -s + dy * f, s * 2, s * 2, rad); g.fill();
      }
    }
    if (LK.tumble) g.rotate(P.spin || 0);
    const nk = Math.min(P.cracks || 0, CHUNKS.length);
    if (nk) chunkClip(g, s, nk);
    cubeBody(g, s, ci, PM.skin(), { prevColor: P.prevColor, colorT: P.colorT, cracks: P.cracks, lookX: mx, lookY: my, faceX: P.face ? P.face.x : 0, faceY: P.face ? P.face.y : 0 });
    if (nk) { g.restore(); chunkEdges(g, s, nk, rad); }
    if (P.cracks) cracks(g, s, P.cracks);
    if (P.invuln > 0) { g.fillStyle = `rgba(255,255,255,${0.55 * P.invuln * P.invuln})`; rr(g, -s, -s, s * 2, s * 2, rad); g.fill(); }
    g.restore();
  }


  /* The cube itself, centred at 0,0 (half-size s): the desktop body, with the
     skin's corners and face. Shared by the game and the shop's previews. */
  function cubeBody(g, s, ci, skin, o) {
    const rad = s * skin.corner;
    const base = g.globalAlpha;
    if (o.colorT < 1) {
      g.fillStyle = col(o.prevColor, 1, 1); rr(g, -s, -s, s * 2, s * 2, rad); g.fill();
      g.globalAlpha = base * (1 - (1 - o.colorT) * (1 - o.colorT));
    }
    const gb = g.createLinearGradient(0, -s, 0, s);
    gb.addColorStop(0, col(ci, 1.3, 0.95)); gb.addColorStop(0.42, col(ci, 1, 0.88)); gb.addColorStop(1, col(ci, 0.82, 0.95));
    g.fillStyle = gb; rr(g, -s, -s, s * 2, s * 2, rad); g.fill();
    g.globalAlpha = base;
    g.fillStyle = col(ci, 1.3, 0.55); rr(g, -s * 0.62, -s * 0.70, s * 0.95, s * 0.28, s * 0.14); g.fill();
    g.save(); rr(g, -s, -s, s * 2, s * 2, rad); g.clip();
    g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 2.2; rr(g, -s, -s + 1.6, s * 2, s * 2, rad); g.stroke(); g.restore();
    if (o.faceX || o.faceY) { g.save(); rr(g, -s, -s, s * 2, s * 2, rad); g.clip(); g.translate(o.faceX, o.faceY); }
    (FACES[skin.face] || FACES.visor)(g, s, ci, Object.assign({ corner: skin.corner }, o));
    if (o.faceX || o.faceY) g.restore();
  }
  // faces: dark inset shapes with a light lip, like the desktop visor
  const ink = (ci, o) => col(ci, 0.62 - 0.07 * (o.cracks || 0), 0.5 + 0.07 * (o.cracks || 0));
  function inset(g, ci, o, path, rule) {
    g.fillStyle = ink(ci, o); path(); g.fill(rule || 'nonzero');
    g.strokeStyle = col(ci, 0.44, 0.85); g.lineWidth = 1.5; path(); g.stroke();
  }
  const circ = (g, x, y, r) => () => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); };
  const FACES = {
    visor(g, s, ci, o) {
      const sw = s * 0.72, sh = s * 0.30, sy = -s * 0.30;
      g.fillStyle = ink(ci, o); rr(g, -sw / 2, sy, sw, sh, sh * 0.42); g.fill();
      g.save(); rr(g, -sw / 2, sy, sw, sh, sh * 0.42); g.clip();
      g.strokeStyle = 'rgba(255,255,255,0.3)'; g.lineWidth = 1.3; rr(g, -sw / 2, sy + 1.2, sw, sh, sh * 0.42); g.stroke(); g.restore();
      g.strokeStyle = col(ci, 0.44, 0.85); g.lineWidth = 1.5; rr(g, -sw / 2, sy, sw, sh, sh * 0.42); g.stroke();
    },
    eyes(g, s, ci, o) {   // pupils look where it's going
      const lx = (o.lookX || 0) * s * 0.1, ly = (o.lookY || 0) * s * 0.1;
      for (const x of [-0.36, 0.36]) {
        inset(g, ci, o, circ(g, x * s, -s * 0.12, s * 0.24));
        g.fillStyle = 'rgba(255,255,255,0.9)'; g.beginPath(); g.arc(x * s + lx, -s * 0.12 + ly, s * 0.1, 0, Math.PI * 2); g.fill();
      }
    },
    frame(g, s, ci, o) {
      inset(g, ci, o, () => { g.beginPath(); g.rect(-s * 0.55, -s * 0.55, s * 1.1, s * 1.1); g.rect(-s * 0.3, -s * 0.3, s * 0.6, s * 0.6); }, 'evenodd');
    },
    pips(g, s, ci, o) { for (const [x, y] of [[-0.45, -0.45], [0, 0], [0.45, 0.45]]) inset(g, ci, o, circ(g, x * s, y * s, s * 0.17)); },
    cross(g, s, ci, o) {
      const a = 0.16 * s, b = 0.58 * s;
      inset(g, ci, o, () => { g.beginPath(); [[-a, -b], [a, -b], [a, -a], [b, -a], [b, a], [a, a], [a, b], [-a, b], [-a, a], [-b, a], [-b, -a], [-a, -a]].forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); });
    },
    core(g, s, ci, o) {
      inset(g, ci, o, () => rr(g, -s * 0.48, -s * 0.48, s * 0.96, s * 0.96, s * 0.2));
      g.fillStyle = col(ci, 1.5, 0.95); rr(g, -s * 0.2, -s * 0.2, s * 0.4, s * 0.4, s * 0.08); g.fill();
    },
    cyclops(g, s, ci, o) {
      const lx = (o.lookX || 0) * s * 0.14, ly = (o.lookY || 0) * s * 0.14;
      inset(g, ci, o, circ(g, 0, -s * 0.05, s * 0.46));
      g.fillStyle = col(ci, 1.5, 0.95); g.beginPath(); g.arc(lx, -s * 0.05 + ly, s * 0.2, 0, Math.PI * 2); g.fill();
      g.fillStyle = ink(ci, o); g.beginPath(); g.arc(lx, -s * 0.05 + ly, s * 0.08, 0, Math.PI * 2); g.fill();
    },
    chevron(g, s, ci, o) {
      for (const dy of [-0.32, 0.12]) inset(g, ci, o, () => { g.beginPath(); g.moveTo(-s * 0.55, (dy + 0.25) * s); g.lineTo(0, (dy - 0.15) * s); g.lineTo(s * 0.55, (dy + 0.25) * s); g.lineTo(s * 0.55, (dy + 0.48) * s); g.lineTo(0, (dy + 0.08) * s); g.lineTo(-s * 0.55, (dy + 0.48) * s); g.closePath(); });
    },
    grin(g, s, ci, o) {
      for (const x of [-0.34, 0.34]) inset(g, ci, o, () => rr(g, x * s - s * 0.1, -s * 0.45, s * 0.2, s * 0.34, s * 0.08));
      inset(g, ci, o, () => { g.beginPath(); g.arc(0, s * 0.02, s * 0.5, 0.15 * Math.PI, 0.85 * Math.PI); g.arc(0, s * 0.02, s * 0.3, 0.85 * Math.PI, 0.15 * Math.PI, true); g.closePath(); });
    },
    split(g, s, ci, o) {
      g.save(); rr(g, -s, -s, s * 2, s * 2, s * (o.corner != null ? o.corner : PM.skin().corner)); g.clip();
      g.fillStyle = col(ci, 0.7, 0.55); g.beginPath(); g.moveTo(s, -s); g.lineTo(s, s); g.lineTo(-s, s); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = 2; g.beginPath(); g.moveTo(-s, s); g.lineTo(s, -s); g.stroke(); g.restore();
      inset(g, ci, o, circ(g, -s * 0.35, -s * 0.35, s * 0.16));
    },
  };
  PM.cubeBody = cubeBody;
  PM.FACES = FACES; PM.faceKit = { ink, inset, circ, rr };   // js/faces.js adds the rest of the shop's faces
  /* a skin on the glass cube, as it looks in play, for the shop: a still cube looking about.
     st holds its eye's state between frames, one per preview. */
  PM.glassPreview = (g, s, ci, skin, t, st) => {
    const P = Object.assign(st, { x: 0, y: 0, vx: 0, vy: 0, half: s, colorIndex: ci, prevColor: ci, colorT: 1, cracks: 0, facing: 0, invuln: 0, pop: 0, skin });
    playerGlass(g, { time: t, dt: 0.016, playerScale: 1 }, P);
  };

  function player(g, G, P) {
    if (LK.mvStyle === 'desktop') return playerDesktop(g, G, P);
    const ci = P.colorIndex, s = P.half, rad = s * LK.cubeRound, dt = G.dt || 0.016;
    const B = P.body || { d: 0, rot: 0, head: 0 }, spd = Math.hypot(P.vx, P.vy), sp = clamp(spd / LK.mvSpeed, 0, 1);
    P.swapT = Math.min(1, (P.swapT === undefined ? 1 : P.swapT) + dt / Math.max(0.05, LK.cubeSwapTime));
    const u = P.swapT;
    trail(g, G, P, ci, s, rad, sp);

    const hurt = P.invuln > 0 && Math.floor(P.invuln * 10) % 2 === 1;
    g.save();
    if (hurt) g.globalAlpha = 0.35;
    glow(g, P.x, P.y + 6, s * 4.35 * G.playerScale * (1 + LK.mvSpeedGlow * sp * 0.4), ci, 55, 52, 0.16 * glowGain(ci) * LK.cubeGlow * (1 + LK.mvSpeedGlow * sp));
    const still = 1 - clamp(spd / 140, 0, 1);
    const bob = LK.cubeBob * 4 * Math.sin(G.time * 1.9) * still;
    const breathe = 1 + LK.mvBreathe * 0.025 * Math.sin(G.time * 2.4) * still;
    // a lifted cube throws its shadow further and fainter
    const lift = 1 + LK.mvShadowLift * sp * 1.6;
    if (LK.cubeShadow) {
      g.save(); g.translate(P.x + 2 * lift, P.y + 5 * lift + bob); g.scale(G.playerScale, G.playerScale);
      g.rotate(B.head); g.scale(1 + B.d, 1 - B.d * 0.6); g.rotate(B.rot - B.head);
      g.fillStyle = `rgba(0,0,0,${0.3 / Math.sqrt(lift)})`; rr(g, -s, -s, s * 2, s * 2, rad); g.fill(); g.restore();
    }
    g.translate(P.x, P.y + bob);
    g.scale(G.playerScale * breathe, G.playerScale * breathe);
    // swap animation
    let pop = 1, flip = 0, sqx = 1, sqy = 1;
    switch (LK.cubeSwap) {
      case 'pop': pop = 1 + (1 - u) * LK.cubeSwapAmt; break;
      case 'flip': flip = (1 - outBack(u, 1.4)) * Math.PI / 2; break;
      case 'squish': { const w = Math.sin(u * Math.PI * 2.5) * (1 - u); sqx = 1 + w * LK.cubeSwapAmt; sqy = 1 - w * LK.cubeSwapAmt; break; }
      case 'flash': pop = 1 + (1 - u) * LK.cubeSwapAmt * 0.4; break;
    }
    g.scale(pop * sqx, pop * sqy);
    // stretch / squash along the direction of travel, then the body's own rotation
    g.rotate(B.head); g.scale(1 + B.d, 1 - B.d * 0.6); g.rotate(B.rot - B.head + flip);

    const base = g.globalAlpha, cT = LK.cubeSwap === 'wipe' ? 1 : P.colorT;
    if (LK.cubeSwap === 'wipe' && u < 1) {
      g.fillStyle = col(P.prevColor, 1, 1); rr(g, -s, -s, s * 2, s * 2, rad); g.fill();
      g.save(); rr(g, -s, -s, s * 2, s * 2, rad); g.clip();
      g.beginPath(); g.arc(0, 0, s * 1.5 * outCubic(u), 0, Math.PI * 2); g.clip();
    } else if (cT < 1) {
      g.fillStyle = col(P.prevColor, 1, 1); rr(g, -s, -s, s * 2, s * 2, rad); g.fill();
      g.globalAlpha = base * (1 - (1 - cT) * (1 - cT));
    }
    const gb = g.createLinearGradient(0, -s, 0, s);
    gb.addColorStop(0, col(ci, 1.3, 0.95)); gb.addColorStop(0.42, col(ci, 1, 0.88)); gb.addColorStop(1, col(ci, 0.82, 0.95));
    g.fillStyle = gb; rr(g, -s, -s, s * 2, s * 2, rad); g.fill();
    if (LK.cubeSwap === 'wipe' && u < 1) g.restore();
    g.globalAlpha = base;
    g.fillStyle = col(ci, 1.3, 0.55); rr(g, -s * 0.62, -s * 0.70, s * 0.95, s * 0.28, s * 0.14); g.fill();
    g.save(); rr(g, -s, -s, s * 2, s * 2, rad); g.clip();
    g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = lw(2.2); rr(g, -s, -s + 1.6, s * 2, s * 2, rad); g.stroke(); g.restore();
    if (LK.cubeNotch) {
      // the notch glances the way you're going (in the body's own frame)
      const look = LK.cubeNotchLook * clamp(spd / 200, 0, 1), d = B.head - B.rot;
      const sw = s * 0.72, sh = s * 0.30, nx = Math.cos(d) * s * 0.2 * look, ny = -s * 0.30 + Math.sin(d) * s * 0.16 * look;
      g.fillStyle = col(ci, 0.62, 0.5); rr(g, -sw / 2 + nx, ny, sw, sh, sh * 0.42); g.fill();
      g.strokeStyle = col(ci, 0.44, 0.85); g.lineWidth = lw(1.5); rr(g, -sw / 2 + nx, ny, sw, sh, sh * 0.42); g.stroke();
    }
    if (P.cracks) cracks(g, s, P.cracks);
    if (LK.cubeOutline > 0) { g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = LK.cubeOutline / view.k; rr(g, -s - 1, -s - 1, s * 2 + 2, s * 2 + 2, rad + 1); g.stroke(); }
    const wf = LK.cubeSwap === 'flash' ? (1 - u) * 0.85 : 0, hf = P.invuln > 0 ? 0.55 * P.invuln * P.invuln : 0;
    if (wf + hf > 0) { g.fillStyle = `rgba(255,255,255,${Math.min(1, wf + hf)})`; rr(g, -s, -s, s * 2, s * 2, rad); g.fill(); }
    g.restore();
  }

  // desktop Player.drawCracks: an impact star per hit, dark split + bright glassy lip
  const STARS = [
    { c: [0.7, -0.5], rays: [[[0.62, -0.74], [0.46, -1.02]], [[0.84, -0.76], [0.94, -1.02]], [[0.86, -0.54], [1.02, -0.62]], [[0.46, -0.4], [0.2, -0.46], [0.06, -0.38]], [[0.74, -0.3], [0.66, -0.1]]],
      twigs: [[[0.46, -0.4], [0.38, -0.6]], [[0.2, -0.46], [0.14, -0.3]]], shards: [[[0.62, -0.74], [0.84, -0.76]], [[0.86, -0.54], [0.74, -0.3]]] },
    { c: [-0.62, 0.56], rays: [[[-0.82, 0.48], [-1.02, 0.4]], [[-0.78, 0.78], [-0.9, 1.02]], [[-0.56, 0.8], [-0.48, 1.02]], [[-0.44, 0.38], [-0.3, 0.16], [-0.32, 0.0]]],
      twigs: [[[-0.44, 0.38], [-0.24, 0.42]], [[-0.3, 0.16], [-0.44, 0.08]]], shards: [[[-0.82, 0.48], [-0.78, 0.78]]] },
  ];
  /* CHUNKS: a corner knocked out per hit, the makeover's "Corner bite" shapes
     (its crack lab, seed 7), in half-sizes. Same generator, so the same shapes. */
  const CHUNKS = (() => {
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const K = { rays: 2, reach: 0.35, branch: 0.4, jag: 0.35, chipSize: 0.8, chipJag: 0.35 };
    return [[0.62, -0.5], [-0.58, 0.55], [-0.15, -0.05]].map(c => {
      const n = K.rays, a0 = rnd() * 6.28;
      for (let i = 0; i < n; i++) {   // the crack rays: only run to keep the random sequence the makeover's
        rnd(); rnd(); const segs = 3 + Math.floor(rnd() * 3);
        for (let k = 1; k <= segs; k++) { rnd(); rnd(); if (k === Math.ceil(segs / 2) && rnd() < K.branch) { rnd(); rnd(); } }
      }
      const ex = Math.sign(c[0]) || 1, ey = Math.sign(c[1]) || 1, r = K.chipSize * (0.7 + rnd() * 0.5), m = 5 + Math.floor(rnd() * 3), base = Math.atan2(-ey, -ex), chip = [];
      for (let i = 0; i < m; i++) { const a = base + (i / (m - 1) - 0.5) * Math.PI * 1.1, q = r * (1 - K.chipJag * 0.5 * rnd()); chip.push([ex + Math.cos(a) * q, ey + Math.sin(a) * q]); }
      chip.push([ex + ex * r * 0.2, ey + ey * r * 0.2]);
      return { c, ex, ey, chip };
    });
  })();
  const chipPath = (g, H, s, dx = 0, dy = 0) => { H.chip.forEach(([x, y], i) => (i ? g.lineTo(x * s + dx, y * s + dy) : g.moveTo(x * s + dx, y * s + dy))); g.closePath(); };
  // cut the chunks out of everything drawn until the matching restore
  function chunkClip(g, s, n) { g.save(); g.beginPath(); g.rect(-s * 3, -s * 3, s * 6, s * 6); for (const H of CHUNKS.slice(0, n)) chipPath(g, H, s); g.clip('evenodd'); }
  function chunkEdges(g, s, n, rad) {
    g.save(); rr(g, -s, -s, s * 2, s * 2, rad); g.clip();
    g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = Math.max(1, s / 14);
    for (const H of CHUNKS.slice(0, n)) { g.beginPath(); chipPath(g, H, s); g.stroke(); }
    g.restore();
  }
  // the end screen: the cube in its colour and skin, a corner gone per hit; ci < 0 = the empty outline it lands in
  PM.hitCube = (cv, n, ci) => {
    const d = cv.width, g = cv.getContext('2d'), s = d * 0.36, rad = s * PM.skin().corner;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, d, d); g.translate(d / 2, d / 2);
    if (ci < 0) {
      rr(g, -s, -s, s * 2, s * 2, rad); g.fillStyle = 'rgba(255,255,255,0.04)'; g.fill();
      g.setLineDash([d * 0.05, d * 0.05]); g.lineWidth = d * 0.02; g.strokeStyle = 'rgba(236,240,248,0.55)'; g.stroke(); g.setLineDash([]);
      return;
    }
    chunkClip(g, s, n); cubeBody(g, s, ci, PM.skin(), { colorT: 1 }); g.restore();
    chunkEdges(g, s, n, rad);
  };
  // the No Hit medal: a silver ring with a glint (the desktop's badge)
  PM.medal = cv => {
    const px = cv.width, g = cv.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, px, px); g.translate(px / 2, px / 2);
    const gl = g.createRadialGradient(0, 0, 0, 0, 0, px * 0.48); gl.addColorStop(0, 'rgba(214,232,250,0.5)'); gl.addColorStop(1, 'rgba(214,232,250,0)');
    g.fillStyle = gl; g.fillRect(-px / 2, -px / 2, px, px);
    const r = px * 0.27, w = px * 0.12, gr = g.createLinearGradient(-r, -r, r, r);
    gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.45, '#cfd6e2'); gr.addColorStop(0.55, '#eef2f8'); gr.addColorStop(1, '#9aa3b4');
    g.lineWidth = w; g.strokeStyle = gr; g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.stroke();
    const x = r * 0.71, y = -r * 0.71, st = px * 0.17;
    g.fillStyle = '#fff'; g.beginPath(); g.moveTo(x, y - st); g.quadraticCurveTo(x, y, x + st, y); g.quadraticCurveTo(x, y, x, y + st); g.quadraticCurveTo(x, y, x - st, y); g.quadraticCurveTo(x, y, x, y - st); g.fill();
  };

  function cracks(g, s, n) {
    const w = Math.max(0.6, s / 16);
    const line = (pts, dx, dy) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x * s + dx, y * s + dy) : g.moveTo(x * s + dx, y * s + dy))); };
    g.save(); rr(g, -s, -s, s * 2, s * 2, s * LK.cubeRound); g.clip();
    g.lineJoin = 'round'; g.lineCap = 'round';
    for (let i = 0; i < Math.min(n, STARS.length); i++) {
      const st = STARS[i], c = st.c, all = st.rays.map(r => [c, ...r]).concat(st.twigs);
      for (const [p, q] of st.shards) { line([c, p, q], 0, 0); g.closePath(); g.fillStyle = 'rgba(240,255,255,0.32)'; g.fill(); }
      for (const pts of all) { line(pts, 0.4 * w, 0.5 * w); g.strokeStyle = 'rgba(6,14,20,0.55)'; g.lineWidth = 1.3 * w; g.stroke(); }
      for (const pts of all) { line(pts, 0, 0); g.strokeStyle = 'rgba(236,255,255,0.9)'; g.lineWidth = 0.75 * w; g.stroke(); }
      g.fillStyle = '#fff'; g.beginPath(); g.arc(c[0] * s, c[1] * s, 1.1 * w, 0, Math.PI * 2); g.fill();
    }
    g.restore();
  }

  /* WHERE EACH COLOUR SITS ON THE WHEEL. 2–4 colours keep fixed spots (red
     top, yellow right, green bottom, blue left), so a thumb learns them once
     and the 4-colour wheel is the 3 with yellow added; with 3 the right
     quarter is empty and does nothing. 5–6 share the wheel evenly. */
  const SPOT = { 0: -90, 2: 0, 3: 90, 4: 180 };
  PM.wheelSlots = function (AC) {
    const n = AC.length;
    if (n <= 4 && AC.every(ci => SPOT[ci] !== undefined)) return AC.map(ci => ({ ci, a: SPOT[ci] * Math.PI / 180, half: (n === 2 ? 90 : 45) * Math.PI / 180 }));
    const step = (Math.PI * 2) / n;
    return AC.map((ci, i) => ({ ci, a: -Math.PI / 2 + i * step, half: step / 2 }));
  };
  PM.wheelPick = function (AC, ang) {
    for (const s of PM.wheelSlots(AC)) if (Math.abs(Math.atan2(Math.sin(ang - s.a), Math.cos(ang - s.a))) <= s.half) return s.ci;
    return null;
  };

  /* ---------------- the orb ---------------- */
  function orb(g, G, o) {
    const match = o.ci === G.player.colorIndex;
    if (LK.orbStyle === 'polished' && PM.drawOrb) {   // js/orb-look.js, tuned in orb-lab.html
      const r = o.r * outBack(clamp((G.time - o.born) * 2.5, 0, 1));
      PM.drawOrb(g, o.x, o.y, r, o.ci, PM.orbLook, { t: G.time, seed: o.seed, match, frac: o.life / o.maxLife, light: !o.noTimer && o.life < 1, noTimer: o.noTimer, lw: orbLw() });
      return;
    }
    const r = o.r * outBack(clamp((G.time - o.born) * 2.5, 0, 1)) * (1 + Math.sin(G.time * 4.2 + o.seed) * 0.05);
    glow(g, o.x, o.y, r * 4.4, o.ci, 74, 58, 0.24 * glowGain(o.ci) * LK.orbGlow);
    g.save(); g.translate(o.x, o.y);
    if (LK.orbRing) {
      g.lineWidth = lw(4);
      g.strokeStyle = col(o.ci, 1, 0.16); g.beginPath(); g.arc(0, 0, r * 1.9, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = col(o.ci, 1.25, 0.9); g.lineCap = 'round';
      g.beginPath(); g.arc(0, 0, r * 1.9, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (o.noTimer ? 1 : Math.max(0, o.life / o.maxLife))); g.stroke(); g.lineCap = 'butt';
    }
    g.rotate(G.time * 1.2 + o.seed);
    polyPath(g, 0, 0, r, 6, 0); g.fillStyle = col(o.ci, 1, 0.95); g.fill();
    g.strokeStyle = col(o.ci, 1.45, 1); g.lineWidth = lw(2.4); g.stroke();
    polyPath(g, 0, 0, r * 0.42, 6, 0); g.fillStyle = `rgba(250,252,255,${match ? 0.85 : 0.35})`; g.fill();
    g.restore();
    if (LK.orbHalo && !match) {
      g.save(); g.strokeStyle = col(o.ci, 1, 0.3); g.lineWidth = lw(2);
      g.setLineDash([9, 12]); g.lineDashOffset = -G.time * 45;
      g.beginPath(); g.arc(o.x, o.y, r * 2.5, 0, Math.PI * 2); g.stroke(); g.restore();
    }
  }

  /* how far through the level. The chart's clock runs to 97%; the last 3% fills as the
     hazards still out clear the screen, so the bar is only full once the last one has left. */
  function barP(G) {
    const R = G.runner;
    if (G._barR !== R) { G._barR = R; G._barP = 0; G._barN = 0; }
    let want;
    if (G.state === 'won') want = 1;
    else if (!R.chartSpent) want = 0.97 * clamp01(R.percent / 100);
    else {
      const live = G.hazards.filter(h => !h.dead).length;
      G._barN = Math.max(G._barN, live);
      want = live ? 0.97 + 0.03 * (1 - live / Math.max(1, G._barN)) : 1;
    }
    G._barP = Math.max(G._barP, damp(G._barP, want, 10, G.dt || 0.016));   // never runs backwards
    return G._barP;
  }
  /* the bar's look: the Progress bar section of the lab (bar* keys in look.js) */
  /* desktop's glass bar (bg-lab.js BAR.glass): a dark pill, filled through the level's colours left to right
     (spread over the whole bar, so the fill passes through them), a gloss on top and a lit head. With the new floor. */
  function progressGlass(g, G) {
    const S = G.safe, p = G._barDemo ? (G.time * 0.25) % 1 : barP(G), L = Math.min(540, S.w * 0.5), x = S.x + (S.w - L) / 2, y = S.y + 12, th = 10, pad = 2;
    g.save();
    g.beginPath(); g.roundRect(x, y, L, th, th / 2); g.fillStyle = 'rgba(8,12,20,0.55)'; g.fill();
    g.lineWidth = 1; g.strokeStyle = 'rgba(255,255,255,0.09)'; g.stroke();
    const iw = (L - pad * 2) * p, ih = th - pad * 2;
    if (iw > 0.5) {
      const AC = G.activeColors && G.activeColors.length ? G.activeColors : [G.player.colorIndex];
      const gr = g.createLinearGradient(x + pad, 0, x + L - pad, 0);
      AC.forEach((ci, i) => gr.addColorStop(AC.length > 1 ? i / (AC.length - 1) : 0, col(ci, 1.05)));
      if (AC.length === 1) gr.addColorStop(1, col(AC[0], 1.05));
      g.beginPath(); g.roundRect(x + pad, y + pad, iw, ih, ih / 2);
      g.shadowBlur = 12; g.shadowColor = 'rgba(255,255,255,0.18)'; g.fillStyle = gr; g.fill(); g.shadowBlur = 0;
      const gl = g.createLinearGradient(0, y + pad, 0, y + pad + ih);
      gl.addColorStop(0, 'rgba(255,255,255,0.45)'); gl.addColorStop(0.55, 'rgba(255,255,255,0)');
      g.fillStyle = gl; g.fill();
      g.beginPath(); g.roundRect(x + pad + Math.max(0, iw - 6), y + pad, Math.min(6, iw), ih, ih / 2);
      g.shadowBlur = 10; g.shadowColor = 'rgba(255,255,255,0.8)'; g.fillStyle = '#fff'; g.fill();
    }
    g.restore();
  }
  function progress(g, G) {
    if (LK.labFloor) return progressGlass(g, G);
    const S = G.safe, p = G._barDemo ? (G.time * 0.25) % 1 : barP(G), th = LK.barThick;   // the lab's preview loops
    const right = LK.barPos === 'top' ? S.x + S.w - 84 : S.x + S.w - 24, left = S.x + 24;   // clear of the pause button
    const L = (right - left) * LK.barLen, x = LK.barAlign === 'left' ? left : (left + right) / 2 - L / 2;
    const y = LK.barPos === 'top' ? S.y + 14 : S.y + S.h - 14 - th;
    const rc = LK.barColor === 'row' && PM.rowColor ? PM.rowColor(G.activeColors.length) : G.player.colorIndex;
    const ink = a => LK.barColor === 'white' ? `rgba(255,255,255,${a})` : col(rc, 1.05, a);
    const box = (bx, bw, r) => { if (r > 0.5) { g.beginPath(); g.roundRect(bx, y, Math.max(0, bw), th, r); g.fill(); } else g.fillRect(bx, y, Math.max(0, bw), th); };
    const r = LK.barStyle === 'pill' ? th / 2 : 0;
    g.save();
    if (LK.barStyle === 'segments' || LK.barStyle === 'dots') {
      const n = Math.max(2, Math.round(LK.barSegs)), gap = LK.barStyle === 'dots' ? 0 : 3, sw = (L - gap * (n - 1)) / n;
      for (let i = 0; i < n; i++) {
        const f = clamp01(p * n - i), cx = x + i * (sw + gap);
        g.shadowBlur = 0; g.fillStyle = `rgba(255,255,255,${LK.barTrack})`;
        if (LK.barStyle === 'dots') { g.beginPath(); g.arc(cx + sw / 2, y + th / 2, th / 2, 0, Math.PI * 2); g.fill(); }
        else box(cx, sw, Math.min(th / 2, 2));
        if (f <= 0) continue;
        g.shadowBlur = 10 * LK.barGlow; g.shadowColor = ink(1); g.fillStyle = ink(0.35 + 0.6 * f);
        if (LK.barStyle === 'dots') { g.beginPath(); g.arc(cx + sw / 2, y + th / 2, th / 2 * (0.5 + 0.5 * f), 0, Math.PI * 2); g.fill(); }
        else box(cx, sw * (f < 1 ? f : 1), Math.min(th / 2, 2));
      }
    } else {
      g.fillStyle = `rgba(255,255,255,${LK.barTrack})`; box(x, L, r);
      g.shadowBlur = 10 * LK.barGlow; g.shadowColor = ink(1); g.fillStyle = ink(0.9); box(x, L * p, r);
      if (LK.barHead > 0) { g.shadowBlur = 14 * LK.barGlow; g.fillStyle = LK.barStyle === 'glow' ? '#fff' : ink(1); g.beginPath(); g.arc(x + L * p, y + th / 2, LK.barHead, 0, Math.PI * 2); g.fill(); }
    }
    if (LK.barPct) {
      g.shadowBlur = 0; g.fillStyle = 'rgba(235,235,245,0.6)'; g.font = '600 10px ui-monospace, Menlo, monospace'; g.textBaseline = 'middle';
      g.textAlign = 'left'; g.fillText(Math.floor(p * 100) + '%', x + L + 8, y + th / 2);
    }
    g.restore();
  }

  /* ---------------- the dual sticks ---------------- */
  /* THE STICK AND THE DONUT, in one of a few looks (LK.ctrlStyle; the lab's Sticks presets):
     classic: the first flat rings; glass: a frosted well and a glassy knob, like the cube;
     minimal: thin lines only; cube: the knob is a little rounded cube; hex: hexagons, like the floor.
     The donut's slices keep their colours in every look; yours is lit and sits a touch further out. */
  function controls(g, G) {
    const I = PM.input, R = 56 * LK.ctrlSize, al = LK.ctrlOpacity, H = G.homes, k = al / 0.5, st = LK.ctrlStyle || 'glass';
    const ua = G.playerScale;   // fade in with the cube on the intro
    const hexPath = (x, y, r) => { g.beginPath(); for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + i * Math.PI / 3; i ? g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r) : g.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } g.closePath(); };
    const shape = (x, y, r) => { if (st === 'hex') hexPath(x, y, r); else { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); } };
    const base = (x, y, a) => {
      a *= ua;
      if (st === 'glass' || st === 'cube') {   // a frosted well: darker centre, light rim, a highlight along the top
        const gr = g.createRadialGradient(x, y - R * 0.3, R * 0.1, x, y, R);
        gr.addColorStop(0, `rgba(255,255,255,${0.02 * a})`); gr.addColorStop(1, `rgba(255,255,255,${0.09 * a})`);
        shape(x, y, R); g.fillStyle = gr; g.fill();
        g.strokeStyle = `rgba(255,255,255,${0.22 * a})`; g.lineWidth = 1.2; g.stroke();
        g.beginPath(); g.arc(x, y, R - 2, Math.PI * 1.15, Math.PI * 1.85); g.strokeStyle = `rgba(255,255,255,${0.28 * a})`; g.lineWidth = 1.5; g.stroke();
      } else if (st === 'minimal') { shape(x, y, R); g.strokeStyle = `rgba(255,255,255,${0.22 * a})`; g.lineWidth = 1; g.stroke(); }
      else { shape(x, y, R); g.fillStyle = `rgba(255,255,255,${0.07 * a})`; g.fill(); g.strokeStyle = `rgba(255,255,255,${0.25 * a})`; g.lineWidth = 1.5; g.stroke(); }
    };
    const knob = (x, y, r, a, on, ang) => {
      a *= ua;
      if (st === 'cube') {   // a little rounded cube, the game's own shape
        const s = r * 0.9; g.beginPath(); g.roundRect(x - s, y - s, s * 2, s * 2, s * 0.34);
        const gr = g.createLinearGradient(0, y - s, 0, y + s); gr.addColorStop(0, `rgba(255,255,255,${0.9 * a})`); gr.addColorStop(1, `rgba(215,220,235,${0.7 * a})`);
        g.fillStyle = gr; g.fill(); g.strokeStyle = `rgba(255,255,255,${0.5 * a})`; g.lineWidth = 1; g.stroke();
        return;
      }
      if (st === 'glass') {   // glassy: bright top, softer bottom, a rim and a glint
        shape(x, y, r);
        const gr = g.createLinearGradient(0, y - r, 0, y + r); gr.addColorStop(0, `rgba(255,255,255,${0.85 * a})`); gr.addColorStop(1, `rgba(255,255,255,${0.35 * a})`);
        g.fillStyle = gr; g.fill(); g.strokeStyle = `rgba(255,255,255,${0.7 * a})`; g.lineWidth = 1; g.stroke();
        g.beginPath(); g.ellipse(x - r * 0.25, y - r * 0.4, r * 0.35, r * 0.15, -0.4, 0, Math.PI * 2); g.fillStyle = `rgba(255,255,255,${0.6 * a})`; g.fill();
      } else if (st === 'minimal') { shape(x, y, r * 0.7); g.fillStyle = `rgba(255,255,255,${0.8 * a})`; g.fill(); }
      else { shape(x, y, r); g.fillStyle = `rgba(255,255,255,${0.85 * a})`; g.fill(); }
      if (on && st !== 'classic' && ang != null) {   // a small tick on the rim where you're pointing
        const tx = x + Math.cos(ang) * (r + 5), ty = y + Math.sin(ang) * (r + 5);
        g.beginPath(); g.moveTo(tx + Math.cos(ang) * 5, ty + Math.sin(ang) * 5); g.lineTo(tx + Math.cos(ang + 2.4) * 4, ty + Math.sin(ang + 2.4) * 4); g.lineTo(tx + Math.cos(ang - 2.4) * 4, ty + Math.sin(ang - 2.4) * 4); g.closePath();
        g.fillStyle = `rgba(255,255,255,${0.6 * a})`; g.fill();
      }
    };
    const m = I.move, on = m.id !== null;
    if (LK.moveInput !== 'drag' && (on || LK.idleHome)) {
      const bx = on ? m.bx : H.move.x, by = on ? m.by : H.move.y;
      base(bx, by, on ? k : k * 0.6);
      // the knob reaches the rim at full throw, whatever the stick's real travel
      const tr = LK.moveInput === 'dir' ? LK.dirR : PM.FEEL.stickR;
      const kd = Math.min(R, Math.hypot(m.x - m.bx, m.y - m.by) * (R / tr));
      const kx = on ? bx + Math.cos(m.ang) * kd : bx, ky = on ? by + Math.sin(m.ang) * kd : by;
      knob(kx, ky, R * 0.4, Math.min(1, k * (on ? 1 : 0.6)), on && kd > 4, m.ang);
    }
    const AC = G.activeColors, slots = PM.wheelSlots(AC), cx = H.color.x, cy = H.color.y;
    if (LK.colorInput === 'donut') {
      const Ro = LK.donutR * LK.ctrlSize, Ri = Ro * LK.donutHole, gap = st === 'minimal' ? 0.08 : 0.05, A2 = Math.min(1, al * 1.6) * ua;
      if (st === 'glass' || st === 'cube' || st === 'hex') {   // a dark well under the donut, so it sits in something
        g.beginPath(); g.arc(cx, cy, Ro + 6, 0, Math.PI * 2); g.arc(cx, cy, Math.max(0, Ri - 6), 0, Math.PI * 2, true);
        g.fillStyle = `rgba(8,9,14,${0.35 * A2})`; g.fill('evenodd');
        g.strokeStyle = `rgba(255,255,255,${0.12 * A2})`; g.lineWidth = 1; g.beginPath(); g.arc(cx, cy, Ro + 6, 0, Math.PI * 2); g.stroke();
      }
      for (const { ci, a, half } of slots) {
        const sel = ci === G.player.colorIndex, o = sel ? 4 : 0, ro = st === 'minimal' ? Ro - (Ro - Ri) * 0.55 : Ri;
        g.beginPath();
        g.arc(cx, cy, Ro + o, a - half + gap, a + half - gap);
        g.arc(cx, cy, ro + o, a + half - gap * (Ro / ro), a - half + gap * (Ro / ro), true);
        g.closePath();
        if (st === 'glass' || st === 'cube' || st === 'hex') {
          const gr = g.createRadialGradient(cx, cy, ro, cx, cy, Ro + o);
          gr.addColorStop(0, col(ci, 0.8, (sel ? 0.55 : 0.14) * A2)); gr.addColorStop(1, col(ci, 1.15, (sel ? 0.9 : 0.3) * A2));
          g.fillStyle = gr; g.fill();
          g.strokeStyle = sel ? `rgba(255,255,255,${0.75 * A2})` : col(ci, 1.1, 0.45 * A2); g.lineWidth = sel ? 1.6 : 1; g.stroke();
          if (sel) { g.save(); g.shadowColor = col(ci, 1.2, 0.9); g.shadowBlur = 14; g.strokeStyle = col(ci, 1.2, 0.5 * A2); g.lineWidth = 2; g.stroke(); g.restore(); }
        } else {
          g.fillStyle = col(ci, 1, (sel ? (st === 'minimal' ? 0.6 : 0.75) : (st === 'minimal' ? 0.12 : 0.22)) * A2); g.fill();
          g.strokeStyle = col(ci, 1.05, (sel ? 1 : 0.5) * A2); g.lineWidth = sel ? 2.5 : 1.2; g.stroke();
        }
      }
      if (st !== 'classic' && st !== 'minimal') {   // the colour you're wearing, as a dot in the hole
        g.beginPath(); g.arc(cx, cy, Math.max(4, Ri * 0.32), 0, Math.PI * 2); g.fillStyle = col(G.player.colorIndex, 1.1, 0.8 * A2); g.fill();
      }
      return;
    }
    base(cx, cy, k);
    for (const { ci, a, half } of slots) {
      const sel = ci === G.player.colorIndex;
      g.strokeStyle = col(ci, 1, (sel ? 1 : 0.55) * Math.min(1, al * 1.6) * ua);
      g.lineWidth = sel ? LK.ringWidth * 1.6 : LK.ringWidth;
      g.beginPath(); g.arc(cx, cy, R - LK.ringWidth, a - half + 0.06, a + half - 0.06); g.stroke();
    }
    const kk = G.colorKnob;
    g.beginPath(); g.arc(cx + kk.x, cy + kk.y, R * 0.34, 0, Math.PI * 2);
    g.fillStyle = col(G.player.colorIndex, 1.05, Math.min(1, al * 1.8) * ua); g.fill();
  }

  /* ======================================================================
     PARTICLES AND RINGS (world units)
     ==================================================================== */
  const PC = {};   // particle colours, made once
  // a thin, irregular sliver: three or four points round a lopsided centre
  function glassVerts() {
    const n = Math.random() < 0.6 ? 3 : 4, a0 = Math.random() * 6.28, v = [];
    for (let i = 0; i < n; i++) { const a = a0 + (i / n) * 6.28 + (Math.random() - 0.5) * 1.2, r = 0.35 + Math.random() * 0.75; v.push([Math.cos(a) * r, Math.sin(a) * r * 0.55]); }
    return v;
  }
  /* ---- desktop glass death (prism/js/fx.js glassBreakPoly, the death lab's "crack then shatter") */
  const GLASS = { cracks: 14, rings: 2, speed: 1.1, spin: 1, push: 0.5, life: 1.5, glint: 0.9, edge: 0.8, dust: 12, hold: 0.09, fill: 0.85 };
  const TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a);
  // a pane of the cube: tinted glass, a light edge, a glint as it turns; while held, just the line it will break along
  function glassPane(g, p) {
    g.save(); g.translate(p.x, p.y); g.rotate(p.rot);
    if (p.hold > 0) {
      if (p.crackLines) {
        g.beginPath(); p.pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.lineJoin = 'round';
        g.strokeStyle = 'rgba(6,14,20,.45)'; g.lineWidth = 1.5; g.stroke();
        g.strokeStyle = 'rgba(236,255,255,.9)'; g.lineWidth = 0.75; g.stroke();
      }
      g.restore(); return;
    }
    const t = 1 - p.life / p.max, a = (p.alpha === undefined ? 1 : p.alpha) * (1 - t * t);
    const s = p.s + ((p.s1 === undefined ? p.s : p.s1) - p.s) * (1 - (1 - t) * (1 - t));
    g.scale(s, s); g.beginPath(); p.pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath();
    g.globalAlpha = 1; g.fillStyle = col(p.ci, 1.05, a * p.fill); g.fill();
    const gl = Math.pow(Math.max(0, Math.sin(p.rot * 1.3 + p.gl)), 6) * p.glint;
    if (gl > 0.02) { g.fillStyle = `rgba(255,255,255,${a * gl * 0.75})`; g.fill(); }
    if (p.edge > 0) { g.strokeStyle = `rgba(250,252,255,${a * p.edge})`; g.lineWidth = 0.9 / s; g.stroke(); }
    g.restore();
  }
  function polyArea(p) { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[i], r = p[(i + 1) % p.length]; a += q[0] * r[1] - r[0] * q[1]; } return Math.abs(a / 2); }
  function clipConvex(poly, conv) {
    let out = poly;
    for (let i = 0; i < conv.length && out.length; i++) {
      const [ax, ay] = conv[i], [bx, by] = conv[(i + 1) % conv.length], inp = out; out = [];
      const side = q => (bx - ax) * (q[1] - ay) - (by - ay) * (q[0] - ax);
      for (let j = 0; j < inp.length; j++) {
        const p = inp[j], q = inp[(j + 1) % inp.length], sp = side(p), sq = side(q);
        if (sp >= 0) out.push(p);
        if ((sp >= 0) !== (sq >= 0)) { const t = sp / (sp - sq); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
      }
    }
    return out;
  }
  // cracks run out from (ix, iy) and a ring or two around it, clipped to a convex outline
  function glassPanes(conv, size, ix, iy, cracks) {
    const base = rnd(0, TAU), angs = [];
    for (let i = 0; i < cracks; i++) angs.push(base + (i + rnd(-0.35, 0.35)) * TAU / cracks);
    const R = size * 3, radii = [];
    for (let k = 1; k < GLASS.rings; k++) radii.push(size * (0.35 + 0.9 * k / GLASS.rings) * rnd(0.8, 1.2));
    radii.push(R);
    const out = [];
    for (let i = 0; i < cracks; i++) {
      const a0 = angs[i], a1 = angs[(i + 1) % cracks] + (i === cracks - 1 ? TAU : 0);
      let r0 = 0;
      for (const r1 of radii) {
        const poly = [];
        for (let s = 0; s <= 3; s++) { const a = a0 + (a1 - a0) * s / 3, rr = r1 * (r1 < R ? rnd(0.85, 1.15) : 1); poly.push([ix + Math.cos(a) * rr, iy + Math.sin(a) * rr]); }
        if (r0 === 0) poly.push([ix, iy]);
        else for (let s = 3; s >= 0; s--) { const a = a0 + (a1 - a0) * s / 3; poly.push([ix + Math.cos(a) * r0, iy + Math.sin(a) * r0]); }
        const c = clipConvex(poly, conv);
        if (c.length > 2 && polyArea(c) > 2) out.push(c);
        r0 = r1;
      }
    }
    return out;
  }
  // the cube's outline: a square with rounded corners (k of the half-size), turned by rot
  PM.roundSquarePoly = function (h, k = 0.34, rot = 0) {
    const r = h * k, c = h - r, p = [];
    for (const [sx, sy, a0] of [[1, 1, 0], [-1, 1, 0.25], [-1, -1, 0.5], [1, -1, 0.75]])
      for (let i = 0; i <= 4; i++) { const a = (a0 + i / 16) * TAU; p.push([sx * c + Math.cos(a) * r, sy * c + Math.sin(a) * r]); }
    if (!rot) return p;
    const cs = Math.cos(rot), sn = Math.sin(rot); return p.map(([x, y]) => [x * cs - y * sn, x * sn + y * cs]);
  };
  PM.ngonPoly = (r, sides, rot) => Array.from({ length: sides }, (_, i) => [Math.cos(rot + i / sides * TAU) * r, Math.sin(rot + i / sides * TAU) * r]);
  /* break a convex outline at (x, y): (ix, iy) where it struck from its centre, (nx, ny) the push;
     o: { speed, hold, dust, cracks, ring, cvx, cvy, crackLines } */
  PM.glassBreak = function (fx, x, y, conv, size, ci, ix, iy, nx, ny, o = {}) {
    const speed = (o.speed || 1) * GLASS.speed, hold = o.hold !== undefined ? o.hold : GLASS.hold;
    for (const poly of glassPanes(conv, size, ix, iy, o.cracks || GLASS.cracks)) {
      let cx = 0, cy = 0; for (const q of poly) { cx += q[0]; cy += q[1]; } cx /= poly.length; cy /= poly.length;
      const dx = cx - ix, dy = cy - iy, d = Math.hypot(dx, dy) || 1;
      const near = 1 - Math.min(1, d / (size * 2)), sp = rnd(120, 420) * speed * (0.6 + 0.8 * near);   // panes by the impact fly hardest
      fx.spawn({ shape: 'glass', pts: poly.map(q => [q[0] - cx, q[1] - cy]), x: x + cx, y: y + cy,
        vx: dx / d * sp + nx * GLASS.push * 380 * rnd(0.6, 1.2) + (o.cvx || 0), vy: dy / d * sp + ny * GLASS.push * 380 * rnd(0.6, 1.2) + (o.cvy || 0),
        drag: rnd(1.4, 2.4), maxLife: GLASS.life * rnd(0.75, 1.25), size: 1, size1: 0.75, vr: rnd(-12, 12) * GLASS.spin,
        ci, gl: rnd(0, TAU), glint: GLASS.glint, edge: GLASS.edge, fill: GLASS.fill, hold, crackLines: !!o.crackLines });
    }
    const dust = o.dust !== undefined ? o.dust : GLASS.dust;
    for (let i = 0; i < dust; i++) {
      const a = rnd(0, TAU), sp = rnd(80, 620) * speed;
      fx.spawn({ shape: 'square', x: x + ix, y: y + iy, vx: Math.cos(a) * sp + nx * GLASS.push * 200, vy: Math.sin(a) * sp + ny * GLASS.push * 200,
        drag: 2.4, maxLife: rnd(0.3, 1.1), size: rnd(1, 2.6), white: 1, vr: rnd(-8, 8), hold });
    }
    if (o.ring !== false) fx.ring(x, y, { r0: 8, r1: size * 14, life: 0.45, white: true, width: 2.5, alpha: 0.55 });
  };
  // one loose pane: a jagged triangle or quad (a wave's band, broken where it hit)
  PM.glassChip = function (fx, x, y, size, ci, vx, vy, life) {
    const n = Math.random() < 0.6 ? 3 : 4, base = rnd(0, TAU), pts = [];
    for (let i = 0; i < n; i++) { const a = base + (i + rnd(-0.3, 0.3)) * TAU / n, r = size * rnd(0.55, 1.1); pts.push([Math.cos(a) * r, Math.sin(a) * r]); }
    fx.spawn({ shape: 'glass', pts, x, y, vx, vy, drag: rnd(1.4, 3), maxLife: life, size: 1, size1: 0.7, vr: rnd(-10, 10), ci, gl: rnd(0, TAU), glint: GLASS.glint, edge: GLASS.edge, fill: GLASS.fill });
  };
  PM.GLASS = GLASS;

  PM.fx = {
    parts: [], rings: [],
    burst(x, y, n, o = {}) {
      n = Math.round(n * LK.particles);
      for (let i = 0; i < n; i++) {
        const a = o.dir !== undefined ? o.dir + (Math.random() - 0.5) * (o.spread || 0.5) : Math.random() * Math.PI * 2;
        const v = (o.speed || 200) * (0.4 + Math.random() * 0.8);
        const life = (o.life || 0.5) * (0.7 + Math.random() * 0.5);
        const shape = o.shape || (LK.fxShape === 'mix' ? (i % 2 ? 'spark' : 'square') : LK.fxShape);
        this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life, max: life, ci: o.ci, white: o.white, s: (o.size || 4) * (0.6 + Math.random() * 0.8), drag: o.drag === undefined ? 3 : o.drag, shape, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 12, v: shape === 'glass' ? glassVerts() : null });
      }
    },
    // the desktop fx.spawn (boss.js, beam.js): one particle, its own options
    spawn(o) {
      const life = o.maxLife || 0.5, shape = o.shape === 'dot' ? 'circle' : o.shape || 'square';
      this.parts.push({ x: o.x, y: o.y, vx: o.vx || 0, vy: o.vy || 0, life, max: life, ci: o.ci, white: !!o.white, s: o.size || 4, drag: o.drag || 0, shape, rot: o.pts ? 0 : Math.random() * 6, vr: o.vr || 0, alpha: o.alpha,
        pts: o.pts, s1: o.size1, hold: o.hold || 0, crackLines: o.crackLines, fill: o.fill, edge: o.edge, glint: o.glint, gl: o.gl });
    },
    // particles that fly INTO a point and arrive together (the intro's implosion)
    implode(x, y, n, o = {}) {
      n = Math.round(n * LK.particles);
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, r = (o.r0 || 110) + Math.random() * (o.r1 || 200), life = o.life || 0.2;
        this.parts.push({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, vx: -Math.cos(a) * r / life, vy: -Math.sin(a) * r / life, life, max: life, ci: o.cis ? o.cis[i % o.cis.length] : o.ci, white: i % 3 === 0, s: o.size || 5, drag: 0, shape: 'spark', rot: 0, vr: 0, inward: true });
      }
    },
    ring(x, y, o = {}) { this.rings.push({ x, y, r0: o.r0 || 10, r1: o.r1 || 80, life: o.life || 0.4, t: 0, ci: o.ci, white: o.white, w: o.width || 2.5, a: o.alpha === undefined ? 0.8 : o.alpha, closing: o.r1 < o.r0 }); },
    update(dt, rdt = dt) {
      for (const p of this.parts) {
        if (p.hold > 0) { p.hold -= rdt; continue; }   // glass sits cracked first, on the real clock (desktop Particles.update)
        const f = Math.exp(-p.drag * dt); p.vx *= f; p.vy *= f; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt; p.life -= dt; }
      this.parts = this.parts.filter(p => p.life > 0);
      for (const r of this.rings) r.t += dt;
      this.rings = this.rings.filter(r => r.t < r.life);
    },
    draw(g) {
      for (const p of this.parts) {
        if (p.pts) { glassPane(g, p); continue; }
        const k = p.life / p.max;
        g.globalAlpha = (p.inward ? Math.min(1, (1 - k) * 3) : Math.min(1, k * 1.5)) * (p.alpha === undefined ? 1 : p.alpha);
        const c = p.white || p.ci === undefined ? '#fff' : (PC[p.ci] || (PC[p.ci] = col(p.ci, 1.2, 1)));
        if (p.shape === 'spark') {
          const sp = Math.hypot(p.vx, p.vy) || 1, len = Math.min(26, sp * 0.03 + p.s);
          g.strokeStyle = c; g.lineWidth = Math.max(1 / view.k, p.s * 0.45); g.lineCap = 'round';
          g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - (p.vx / sp) * len, p.y - (p.vy / sp) * len); g.stroke();
        } else if (p.shape === 'dust') {
          // a soft grey puff that grows as it fades
          g.globalAlpha *= 0.28; g.fillStyle = '#d6dae3';
          g.beginPath(); g.arc(p.x, p.y, (p.s / 2) * (1 + (1 - k) * 1.4), 0, Math.PI * 2); g.fill();
        } else if (p.shape === 'glass') {
          // a chipped-off piece of the cube: faint tinted body, bright edges, a flash as it turns
          g.globalAlpha = Math.min(1, k * 2.2);
          g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.scale(p.s, p.s);
          g.beginPath(); p.v.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath();
          g.fillStyle = p.ci === undefined ? 'rgba(255,255,255,0.3)' : col(p.ci, 1.1, 0.4); g.fill();
          g.lineJoin = 'miter'; g.lineWidth = 1.2 / p.s; g.strokeStyle = p.ci === undefined ? '#fff' : col(p.ci, 1.45, 0.95); g.stroke();
          const glint = Math.max(0, Math.cos(p.rot * 2)) ** 6;
          if (glint > 0.05) { g.beginPath(); g.moveTo(...p.v[0]); g.lineTo(...p.v[1]); g.strokeStyle = `rgba(255,255,255,${glint})`; g.lineWidth = 1.6 / p.s; g.stroke(); }
          g.restore();
        } else if (p.shape === 'circle') {
          g.fillStyle = c; g.beginPath(); g.arc(p.x, p.y, p.s / 2, 0, Math.PI * 2); g.fill();
        } else {
          g.fillStyle = c; g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.fillRect(-p.s / 2, -p.s / 2, p.s, p.s); g.restore();
        }
      }
      g.globalAlpha = 1; g.lineCap = 'butt';
      for (const r of this.rings) {
        const u = r.t / r.life, e = 1 - Math.pow(1 - u, 3);
        const a = r.closing ? r.a * u : (1 - u) * r.a;
        g.strokeStyle = r.white || r.ci === undefined ? `rgba(255,255,255,${a})` : col(r.ci, 1.2, a);
        g.lineWidth = lw(r.w);
        g.beginPath(); g.arc(r.x, r.y, Math.max(0.1, r.r0 + (r.r1 - r.r0) * e), 0, Math.PI * 2); g.stroke();
      }
    },
    clear() { this.parts = []; this.rings = []; },
  };
})();
