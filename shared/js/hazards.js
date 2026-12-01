'use strict';
/* VIEW_WEIGHT comes from game.js and is 1 on anything laptop-sized. It keeps
   these strokes at the same weight on screen when the arena is drawn small,
   which is the difference between a hazard reading as drawn and as a smudge
   on a phone. See the comment on it for why. */
/* ============================================================================
   Prism Phase — hazards.js
   Everything that is thrown at you. Each one wears a color: wear the same
   color and it passes straight through you, otherwise it kills you.
   Everything telegraphs first — nothing is ever a surprise.
   ========================================================================== */

class Hazard {
  constructor(ci, tele) {
    this.ci = ci;
    this.state = 'tele';
    this.t = 0;
    this.tele = tele;
    this.dead = false;
    this.touched = false;     // already resolved against the player
  }
  update(dt, g) {
    this.t += dt;
    if (this.state === 'tele') {
      if (this.t >= this.tele) { this.state = 'live'; this.t = 0; this.onLive(g); }
      return;
    }
    this.live(dt, g);
  }
  onLive(g) { }
  live(dt, g) { }
  hits(px, py, pr) { return false; }
  /* WHAT ANSWERS THIS.

     Wearing its color, for everything that kills you. It lives here rather
     than in updatePlay because not every hazard is answered that way — a
     gunner is scenery and answers nothing — and a kind should be able to
     say so itself. */
  safeFor(P, g) { return P.colorIndex === this.ci; }
  drawTele(ctx, g) { }
  draw(ctx, g) { }
}

/* ==========================================================================
   WAVE — a band that sweeps the whole arena. The signature hazard.
   ========================================================================== */
/* HOW MUCH OF THE PLAYER A WAVE ACTUALLY TESTS, as a fraction of Player.r.

   Well under 1 on purpose. A band spans the arena and has to be threaded,
   so it is the one hazard you cannot sidestep and the one that should let a
   corner through; a shard is discrete and dodgeable, and tests 0.7.

   This is the single number for how forgiving a wave is. Up is stricter,
   and 1.0 is the ceiling that means anything: there the band tests the
   whole collision circle, and only the square's corners are still free.
   0.55 was the long-standing value, 0.60 was the first that read as
   different, 0.80 leaves a third of the circle as slack rather than the
   two fifths that 0.60 did. */
const WAVE_FORGIVE = 0.80;
const WAVE_FAST = 0.6;    // arena widths/sec; at or above this a warning doubles its arrows

class Wave extends Hazard {
  constructor(ci, ang, thickness, speed, tele) {
    super(ci, tele);
    this.ang = ang;
    this.nx = Math.cos(ang); this.ny = Math.sin(ang);
    this.th = thickness * pieceSize();
    this.speed = speed;
    this.span = 0;
    this.s = 0;
    this.phased = false;
  }
  /* how far the arena reaches along this wave's direction of travel */
  _ext(g) {
    return Math.abs(g.arena.w * 0.5 * this.nx) + Math.abs(g.arena.h * 0.5 * this.ny);
  }
  onLive(g) {
    this.span = this._ext(g) + this.th;
    this.s = -this.span;
  }
  live(dt, g) {
    this.s += this.speed * dt;
    if (this.s > this.span) this.dead = true;
  }
  _d(px, py, g) {
    return (px - g.arena.cx) * this.nx + (py - g.arena.cy) * this.ny;
  }
  hits(px, py, pr, g) {
    if (this.state !== 'live') return false;
    return Math.abs(this._d(px, py, g) - this.s) < this.th * 0.5 + pr * WAVE_FORGIVE;
  }
  _band(ctx, g, s, th) {
    const L = Math.hypot(g.arena.w, g.arena.h);
    ctx.save();
    ctx.translate(g.arena.cx, g.arena.cy);
    ctx.rotate(this.ang);
    ctx.beginPath();
    ctx.rect(s - th * 0.5, -L, th, L * 2);
    ctx.restore();
  }
  drawTele(ctx, g) {
    const k = clamp01(this.t / this.tele);
    const ext = this._ext(g);
    const a = 0.22 + 0.2 * Math.abs(Math.sin(k * Math.PI * 4));

    /* HOLLOW, BECAUSE A WARNING IS NOT A THING YET.

       This used to fill the ghost at a fifth to two fifths alpha — the same
       hue and the same thickness as the band it warns about, differing only
       in how solid it was. That is a difference of DEGREE, and degree is the
       one thing that cannot survive an overlap: the two alphas composite,
       and a slow wave crossing its own ghost just looks like a slightly
       brighter band with no boundary anywhere in it.

       Outline against fill is a difference of KIND. A live band crossing a
       hollow one is still unmistakably filled, because there is nothing
       underneath it to add to.

       It also puts Wave back in step with the rest of the file: Shard,
       Bloom and Gunner all telegraph in stroke alone and have since they
       were written. This was the only hazard that filled its warning, and
       the only one anybody could not read. */
    const faint = a * 0.22;     // enough to see the band's extent, not to read as solid
    this._band(ctx, g, -ext + this.th * 0.5, this.th);
    ctx.fillStyle = col(this.ci, 1, faint);
    ctx.fill();
    if (patternsOn()) this._pattern(ctx, g, -ext + this.th * 0.5, 0.1 + 0.15 * k);   // faint: a warning is not a wall yet

    ctx.save();
    ctx.translate(g.arena.cx, g.arena.cy);
    ctx.rotate(this.ang);
    const L = Math.hypot(g.arena.w, g.arena.h);
    const ex = -ext + this.th;

    /* BOTH walls of the ghost, dashed. The live band draws two SOLID edges,
       so dashed-against-solid carries the distinction a second time over —
       and the band reads as a band rather than as one stray line. */
    ctx.strokeStyle = col(this.ci, 1.25, 0.5 + 0.35 * k);
    ctx.lineWidth = 2.5 * VIEW_WEIGHT;
    ctx.setLineDash([16, 12]);
    ctx.lineDashOffset = -this.t * 60;
    const back = -ext;
    ctx.beginPath();
    ctx.moveTo(back, -L); ctx.lineTo(back, L);
    ctx.stroke();
    /* the leading wall is the one that matters, so it stays the heavier */
    ctx.strokeStyle = col(this.ci, 1.25, 0.55 + 0.4 * k);
    ctx.lineWidth = 3.5 * VIEW_WEIGHT;
    ctx.beginPath(); ctx.moveTo(ex, -L); ctx.lineTo(ex, L); ctx.stroke();
    ctx.setLineDash([]);
    /* arrows marching the way it will travel, at a pace set by its speed; a
       fast wave doubles each arrow so the warning reads as urgent */
    const fast = this.speed >= WAVE_FAST * CANON.w;
    const run = 48;
    const march = this.t * this.speed * 0.12;
    for (let y = -L * 0.45; y <= L * 0.45; y += 120) {
      for (let j = 0; j < 2; j++) {
        const p = (((march + y * 0.1) / run + j * 0.5) % 1 + 1) % 1;
        const ox = ex + 10 + p * run;
        ctx.fillStyle = col(this.ci, 1.25, (0.5 + 0.4 * k) * Math.sin(p * Math.PI));
        for (let c = 0; c < (fast ? 2 : 1); c++) {
          const cx = ox + c * 12;
          ctx.beginPath();
          ctx.moveTo(cx + 14, y); ctx.lineTo(cx, y - 9); ctx.lineTo(cx, y + 9);
          ctx.closePath(); ctx.fill();
        }
      }
    }
    ctx.restore();
  }
  draw(ctx, g) {
    const safe = g.player.colorIndex === this.ci || g.player.invuln > 0;
    this._band(ctx, g, this.s, this.th);
    ctx.fillStyle = col(this.ci, 1, safe ? 0.14 : 0.5);
    ctx.fill();
    const pat = patternsOn();
    if (pat) this._pattern(ctx, g, this.s, safe ? 0.25 : 0.7);
    /* crisp edges so the hitbox is unambiguous */
    ctx.save();
    ctx.translate(g.arena.cx, g.arena.cy);
    ctx.rotate(this.ang);
    const L = Math.hypot(g.arena.w, g.arena.h);
    ctx.strokeStyle = col(this.ci, 1.3, safe ? 0.32 : 0.95);
    ctx.lineWidth = 3 * VIEW_WEIGHT;
    ctx.beginPath();
    ctx.moveTo(this.s - this.th * 0.5, -L); ctx.lineTo(this.s - this.th * 0.5, L);
    ctx.moveTo(this.s + this.th * 0.5, -L); ctx.lineTo(this.s + this.th * 0.5, L);
    ctx.stroke();
    if (pat) { ctx.restore(); return; }   // the pattern stands in for the hatching
    /* inner hatching gives it body without noise */
    ctx.strokeStyle = col(this.ci, 1.25, safe ? 0.07 : 0.22);
    ctx.lineWidth = 2 * VIEW_WEIGHT;
    ctx.beginPath();
    for (let y = -L; y < L; y += 26) {
      ctx.moveTo(this.s - this.th * 0.5, y);
      ctx.lineTo(this.s + this.th * 0.5, y + this.th * 0.5);
    }
    ctx.stroke();
    ctx.restore();
  }
  /* the color pattern over the band at s, pinned to it so it travels too */
  _pattern(ctx, g, s, a) {
    this._band(ctx, g, s, this.th);
    fillPattern(ctx, this.ci, 22 * VIEW_WEIGHT, g.arena.cx + this.nx * s, g.arena.cy + this.ny * s, a);
  }
}

/* ==========================================================================
   SHARD — a shape hurled across the arena on a straight line.
   ========================================================================== */
class Shard extends Hazard {
  constructor(ci, x, y, vx, vy, r, tele, sides) {
    super(ci, tele);
    this.x = x; this.y = y; this.vx = vx; this.vy = vy;
    this.r = r * pieceSize();
    this.sides = sides || 3;
    /* Starts pointed along travel, then tumbles. The heading is still
       readable from the trail it leaves, and the spin gives it life that a
       locked shape does not have. Set `spin = 0` after construction for one
       that holds its heading. */
    this.rot = Math.atan2(vy, vx);
    this.spin = rand(-2.4, 2.4);
    this.trail = [];
  }
  live(dt, g) {
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.rot += this.spin * dt;
    this.trail.push({ x: this.x, y: this.y, t: 0 });
    if (this.trail.length > 10) this.trail.shift();
    for (const q of this.trail) q.t += dt;
    const m = 220;
    if (this.x < g.arena.x - m || this.x > g.arena.x + g.arena.w + m ||
      this.y < g.arena.y - m || this.y > g.arena.y + g.arena.h + m) this.dead = true;
  }
  hits(px, py, pr) {
    if (this.state !== 'live') return false;
    return dist2(px, py, this.x, this.y) < (this.r + pr * 0.7) * (this.r + pr * 0.7);
  }
  drawTele(ctx, g) {
    const k = clamp01(this.t / this.tele);
    const a = 0.35 + 0.45 * Math.abs(Math.sin(k * Math.PI * 5));
    const sp = Math.hypot(this.vx, this.vy) || 1;
    /* aim line, drawn from the muzzle */
    ctx.save();
    ctx.strokeStyle = col(this.ci, 1.1, 0.26 + 0.28 * k);
    ctx.lineWidth = 2.5 * VIEW_WEIGHT;
    ctx.setLineDash([10, 10]);
    ctx.lineDashOffset = -this.t * 90;
    ctx.beginPath();
    /* stop where the line leaves the arena: dozens of 1700px dashed lines at
       once dropped frames on integrated GPUs */
    const dx = this.vx / sp, dy = this.vy / sp, A = g.arena;
    const ex = dx > 0 ? (A.x + A.w - this.x) / dx : dx < 0 ? (A.x - this.x) / dx : Infinity;
    const ey = dy > 0 ? (A.y + A.h - this.y) / dy : dy < 0 ? (A.y - this.y) / dy : Infinity;
    const len = Math.max(0, Math.min(1700, ex, ey));
    ctx.moveTo(this.x, this.y);
    ctx.lineTo(this.x + dx * len, this.y + dy * len);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
    /* the muzzle itself */
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.rot);
    ctx.strokeStyle = col(this.ci, 1.2, a);
    ctx.lineWidth = 2.5 * VIEW_WEIGHT;
    polyPath(ctx, 0, 0, this.r * (1 + (1 - k) * 0.7), this.sides, 0);
    ctx.stroke();
    ctx.restore();
    if (patternsOn()) {
      ctx.beginPath(); polyPath(ctx, this.x, this.y, this.r, this.sides, this.rot);
      fillPattern(ctx, this.ci, Math.max(6, this.r * 0.45), this.x, this.y, a * 0.6);
    }
  }
  draw(ctx, g) {
    const safe = g.player.colorIndex === this.ci || g.player.invuln > 0;
    /* every other frame's ghost: a frame apart they overlap into a smear,
       two apart they read as crisp echoes */
    for (let i = CONFIG.shardTrails ? this.trail.length - 1 : 0; i >= 1; i -= 2) {
      const q = this.trail[i];
      const a = (i / this.trail.length) * 0.17 * (safe ? 0.25 : 1);
      ctx.fillStyle = col(this.ci, 1, a);
      polyPath(ctx, q.x, q.y, this.r * (0.3 + 0.5 * i / this.trail.length), this.sides, this.rot);
      ctx.fill();
    }
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.rot);
    ctx.fillStyle = col(this.ci, 1, safe ? 0.2 : 0.92);
    polyPath(ctx, 0, 0, this.r, this.sides, 0);
    ctx.fill();
    ctx.strokeStyle = col(this.ci, 1.35, safe ? 0.32 : 1);
    ctx.lineWidth = 2.5 * VIEW_WEIGHT;
    ctx.stroke();
    ctx.restore();
    if (patternsOn()) {
      ctx.beginPath(); polyPath(ctx, this.x, this.y, this.r, this.sides, this.rot);
      fillPattern(ctx, this.ci, Math.max(6, this.r * 0.45), this.x, this.y, safe ? 0.28 : 0.85);
    }
  }
}

/* ==========================================================================
   GUNNER — a thing on the edge that shoots at you, and that you can see.

   Shards otherwise arrive out of nowhere. A volley is authored by the chart
   and appears at the rim already moving, which is fair — it telegraphs — but
   it gives the player nothing to think about except the shard in front of
   them. There is no source to read, no "get out of its line", no reason to
   ever look anywhere but at the thing about to hit you.

   A gunner is that missing source. It sits on the edge for a few seconds,
   turns to follow you, and fires. Its shots lead where you ARE at the
   moment it pulls, not where you will be, so moving across its line beats
   it and standing still does not — which is the first thing in this game
   that rewards moving sideways rather than changing colour.

   The gun itself cannot hurt you. It is outside the arena and it is scenery
   with an opinion; everything dangerous about it is the shards it makes,
   and those are answered the ordinary way, by wearing their colour.
   ========================================================================== */
class Gunner extends Hazard {
  constructor(ci, x, y, shots, every, speed, radius, tele, sides) {
    super(ci, tele);
    this.x = x; this.y = y;
    this.shots = Math.max(1, shots | 0);
    this.every = Math.max(0.12, every);
    this.speed = speed;
    this.radius = radius;
    this.sides = sides || 3;
    this.fired = 0;
    this.next = 0;
    this.aim = 0;
    this.recoil = 0;
  }

  /* scenery: the gun is never the thing that kills you */
  hits() { return false; }
  safeFor() { return true; }

  onLive(g) { this.next = 0.12; this.aim = Math.atan2(g.player.y - this.y, g.player.x - this.x); }

  live(dt, g) {
    /* the barrel follows, but lazily — a turret that snapped to the player
       would make leading it impossible and reduce it to a colour check */
    this.aim = dampAngle(this.aim, Math.atan2(g.player.y - this.y, g.player.x - this.x), 5, dt);
    this.recoil = Math.max(0, this.recoil - dt * 5);
    this.next -= dt;
    if (this.next <= 0 && this.fired < this.shots) {
      this.next = this.every;
      this.fired++;
      this.recoil = 1;
      const sh = new Shard(this.ci, this.x, this.y,
        Math.cos(this.aim) * this.speed, Math.sin(this.aim) * this.speed,
        this.radius, 0, this.sides);
      sh.state = 'live'; sh.t = 0;
      g.hazards.push(sh);
      g.fx.burst(this.x + Math.cos(this.aim) * 22, this.y + Math.sin(this.aim) * 22, 5, {
        ci: this.ci, speed: 200, life: 0.25, size: 4, shape: 'spark', len: 12, drag: 4,
      });
      if (g.audio && g.audio.warn) g.audio.warn(this.ci);
    }
    if (this.fired >= this.shots && this.next < -0.6) this.dead = true;
  }

  _body(ctx, a, alpha, scale) {
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.aim);
    ctx.scale(scale * pieceSize(), scale * pieceSize());
    /* the barrel, which is the whole of the telegraph: where it points is
       where the next one goes */
    ctx.fillStyle = col(this.ci, 1.15, alpha);
    ctx.fillRect(0, -6, 40 - this.recoil * 9, 12);
    ctx.beginPath();
    polyPath(ctx, 0, 0, 20, 6, 0);
    ctx.fill();
    ctx.strokeStyle = col(this.ci, 1.4, Math.min(1, alpha + 0.25));
    ctx.lineWidth = 2.5 * VIEW_WEIGHT;
    ctx.stroke();
    ctx.fillStyle = 'rgba(246,248,252,' + (alpha * 0.85) + ')';
    ctx.beginPath(); ctx.arc(0, 0, 6, 0, TAU); ctx.fill();
    ctx.restore();
  }

  drawTele(ctx, g) {
    const k = clamp01(this.t / this.tele);
    const a = Math.atan2(g.player.y - this.y, g.player.x - this.x);
    this.aim = a;
    /* the line it is about to fire down, dashed and running outward, so it
       reads as aiming rather than as already having fired */
    ctx.save();
    ctx.strokeStyle = col(this.ci, 1.25, 0.16 + 0.24 * k);
    ctx.lineWidth = 2 * VIEW_WEIGHT;
    ctx.setLineDash([12, 10]);
    ctx.lineDashOffset = -this.t * 70;
    ctx.beginPath();
    ctx.moveTo(this.x, this.y);
    ctx.lineTo(this.x + Math.cos(a) * 1600, this.y + Math.sin(a) * 1600);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
    this._body(ctx, a, 0.3 + 0.5 * k, 0.7 + 0.3 * k);
  }

  draw(ctx, g) {
    this._body(ctx, this.aim, 0.95, 1);
    if (patternsOn()) patternDisc(ctx, this.ci, this.x, this.y, 10);
    /* how many it has left, as pips around the mount */
    const left = this.shots - this.fired;
    for (let i = 0; i < left; i++) {
      const a = this.aim + Math.PI + (i - (left - 1) / 2) * 0.34;
      ctx.beginPath();
      ctx.arc(this.x + Math.cos(a) * 30, this.y + Math.sin(a) * 30, 3, 0, TAU);
      ctx.fillStyle = col(this.ci, 1.3, 0.8);
      ctx.fill();
    }
  }
}

/* ==========================================================================
   BLOOM — a seed that opens into a ring of shards travelling outward.
   ========================================================================== */
class Bloom extends Hazard {
  constructor(ci, x, y, petals, speed, tele, twoTone) {
    super(ci, tele);
    this.x = x; this.y = y;
    this.petals = petals;
    this.speed = speed;
    this.twoTone = twoTone;
    this.ci2 = twoTone ? (ci + 3) % NCOL : ci;
    this.offset = rand(0, TAU);
    /* the shape of the petals it throws; set after construction by a chart */
    this.sides = 4;
  }
  onLive(g) {
    for (let i = 0; i < this.petals; i++) {
      const a = this.offset + i / this.petals * TAU;
      const ci = (this.twoTone && i % 2) ? this.ci2 : this.ci;
      const s = new Shard(ci, this.x, this.y,
        Math.cos(a) * this.speed, Math.sin(a) * this.speed, 13, 0, this.sides);
      s.state = 'live'; s.t = 0;
      g.hazards.push(s);
    }
    g.fx.ring(this.x, this.y, { r0: 10, r1: 150, life: 0.45, ci: this.ci, width: 5, alpha: 0.8 });
    g.fx.burst(this.x, this.y, 16, { ci: this.ci, speed: 300, life: 0.5, size: 5, shape: 'spark' });
    if (this.twoTone) {
      g.fx.ring(this.x, this.y, { r0: 10, r1: 124, life: 0.45, ci: this.ci2, width: 3, alpha: 0.6 });
      g.fx.burst(this.x, this.y, 12, { ci: this.ci2, speed: 300, life: 0.5, size: 5, shape: 'spark' });
    }
    g.shake.add(0.03);
    g.audio.warn(this.ci);
    this.dead = true;
  }
  /* The color petal i will actually come out as. A two-tone bloom has to
     say so before it opens: half its ring arrives in a color the player
     never saw, and in this game the wrong color is the whole of dying. */
  petalColor(i) { return (this.twoTone && i % 2) ? this.ci2 : this.ci; }

  drawTele(ctx, g) {
    const k = clamp01(this.t / this.tele);
    const pulse = 0.5 + 0.5 * Math.sin(k * Math.PI * 6);
    const two = this.twoTone;
    /* half a petal's share of the circle, so an arc or a wedge lines up with
       the spoke it belongs to */
    const half = Math.PI / this.petals;
    const ang = (i) => this.offset + i / this.petals * TAU;
    ctx.save();
    ctx.translate(this.x, this.y);
    /* the outer edge it will reach */
    ctx.strokeStyle = col(this.ci, 1, 0.22);
    ctx.lineWidth = 2 * VIEW_WEIGHT;
    ctx.beginPath(); ctx.arc(0, 0, 96, 0, TAU); ctx.stroke();
    /* the closing ring says exactly when it will open — split into one arc
       per petal when there are two colors, so the clock carries them too */
    const rk = lerp(96, 16, Ease.inQuad(k));
    ctx.lineWidth = 3.5 * VIEW_WEIGHT;
    if (two) {
      for (let i = 0; i < this.petals; i++) {
        ctx.strokeStyle = col(this.petalColor(i), 1.2, 0.5 + 0.4 * k);
        ctx.beginPath(); ctx.arc(0, 0, rk, ang(i) - half, ang(i) + half); ctx.stroke();
      }
    } else {
      ctx.strokeStyle = col(this.ci, 1.2, 0.5 + 0.4 * k);
      ctx.beginPath(); ctx.arc(0, 0, rk, 0, TAU); ctx.stroke();
    }
    /* the seed — a pinwheel of what it is about to throw, or the plain
       spinning polygon when there is only the one color to show */
    if (two) {
      const rs = 12 + pulse * 4;
      for (let i = 0; i < this.petals; i++) {
        ctx.fillStyle = col(this.petalColor(i), 1, 0.3 + 0.5 * pulse);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, rs, ang(i) - half, ang(i) + half);
        ctx.closePath(); ctx.fill();
      }
    } else {
      ctx.fillStyle = col(this.ci, 1, 0.3 + 0.5 * pulse);
      polyPath(ctx, 0, 0, 12 + pulse * 4, 6, this.t * 2);
      ctx.fill();
    }
    /* the petal directions, faintly, each in the color it will be */
    ctx.lineWidth = 2 * VIEW_WEIGHT;
    if (two) {
      for (let i = 0; i < this.petals; i++) {
        ctx.strokeStyle = col(this.petalColor(i), 1, 0.1 + 0.16 * k);
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang(i)) * 20, Math.sin(ang(i)) * 20);
        ctx.lineTo(Math.cos(ang(i)) * 78, Math.sin(ang(i)) * 78);
        ctx.stroke();
      }
    } else {
      ctx.strokeStyle = col(this.ci, 1, 0.1 + 0.16 * k);
      ctx.beginPath();
      for (let i = 0; i < this.petals; i++) {
        ctx.moveTo(Math.cos(ang(i)) * 20, Math.sin(ang(i)) * 20);
        ctx.lineTo(Math.cos(ang(i)) * 78, Math.sin(ang(i)) * 78);
      }
      ctx.stroke();
    }
    ctx.restore();
    if (patternsOn()) {
      if (this.twoTone) {
        patternDisc(ctx, this.ci, this.x - 13, this.y, 11);
        patternDisc(ctx, this.ci2, this.x + 13, this.y, 11);
      } else patternDisc(ctx, this.ci, this.x, this.y, 14);
    }
  }
}

/* ==========================================================================
   DIRECTOR — decides what arrives and when. Everything lands on the beat.
   ========================================================================== */
class Director {
  constructor(game) {
    this.g = game;
    this.reset();
  }
  reset() {
    this.level = 0;
    this.sinceWave = 0;
    this.sinceShard = 0;
    this.sinceBloom = 0;
    this.beat = 0;
  }

  /* 0 at the start of the level, 1 at the end */
  get ramp() { return clamp01(this.level / 14); }

  onBeat(i) {
    const g = this.g;
    if (g.state !== 'play') return;
    /* Endless only. A designed chart brings its own hazards on its own beats,
       and anything thrown in from here lands on top of them — PAIR's first
       step is meant to be an empty arena and nothing else. */
    if (g.mode !== 'arcade') return;
    this.beat++;
    const r = this.ramp;
    this.sinceWave++; this.sinceShard++; this.sinceBloom++;

    /* how many events may be in flight at once */
    const budget = 1 + Math.floor(r * 3.4);
    const liveCount = g.hazards.filter(h => !h.dead).length;
    if (liveCount > budget * 4) return;

    /* --- waves: the backbone, from the very first pickup --- */
    const waveGap = Math.max(2, Math.round(lerp(7, 2.6, r)));
    if (this.sinceWave >= waveGap) {
      this.sinceWave = 0;
      this.spawnWave();
      /* later on they come in crossing pairs */
      if (this.level >= 9 && chance(0.35 + r * 0.3)) {
        setTimeout(() => { if (g.state === 'play') this.spawnWave(true); }, 260);
      }
    }

    /* --- shards --- */
    if (this.level >= 2) {
      const gap = Math.max(2, Math.round(lerp(6, 2, r)));
      if (this.sinceShard >= gap) {
        this.sinceShard = 0;
        const n = 1 + Math.floor(r * 3 + (chance(0.3) ? 1 : 0));
        this.spawnVolley(n);
      }
    }

    /* --- blooms --- */
    if (this.level >= 6) {
      const gap = Math.max(3, Math.round(lerp(9, 3.5, r)));
      if (this.sinceBloom >= gap) {
        this.sinceBloom = 0;
        this.spawnBloom();
        if (this.level >= 12 && chance(0.4)) {
          setTimeout(() => { if (g.state === 'play') this.spawnBloom(); }, 420);
        }
      }
    }
  }

  /* pick a color — often the one the player is NOT wearing, so they have
     to choose between the orb's color and staying alive.

     Always out of the set this run hands out. A hazard in a color there is
     no key, wedge or stick angle for is not a challenge, it is a death the
     player could not have avoided. */
  pickColor(pressure) {
    const set = this.g.activeColors;
    if (chance(pressure === undefined ? 0.55 : pressure)) {
      let c = pick(set);
      for (let i = 0; i < 4 && c === this.g.player.colorIndex; i++) c = pick(set);
      return c;
    }
    return pick(set);
  }

  spawnWave(cross) {
    const g = this.g, r = this.ramp;
    const ci = this.pickColor(0.5 + r * 0.25);
    /* axis-aligned early; diagonals once they can handle it */
    let ang;
    if (this.level < 5) ang = pick([0, Math.PI, Math.PI / 2, -Math.PI / 2]);
    else if (this.level < 10) ang = pick([0, Math.PI, Math.PI / 2, -Math.PI / 2, Math.PI / 4, -Math.PI / 4, Math.PI * 0.75, -Math.PI * 0.75]);
    else ang = rand(0, TAU);
    if (cross) ang += Math.PI / 2;
    const th = lerp(150, 92, r) * rand(0.85, 1.15);
    const sp = lerp(230, 430, r) * rand(0.9, 1.1);
    const tele = lerp(1.5, 0.85, r);
    g.hazards.push(new Wave(ci, ang, th, sp, tele));
    g.audio.warn(ci);
  }

  spawnVolley(n) {
    const g = this.g, r = this.ramp;
    const ci = this.pickColor(0.55 + r * 0.2);
    const tele = lerp(1.0, 0.55, r);
    const speed = lerp(330, 560, r);
    /* fire from one edge, fanned toward where the player is now */
    const edge = randInt(0, 3);
    const A = g.arena;
    for (let i = 0; i < n; i++) {
      let x, y;
      const m = 70;
      if (edge === 0) { x = rand(A.x, A.x + A.w); y = A.y - m; }
      else if (edge === 1) { x = A.x + A.w + m; y = rand(A.y, A.y + A.h); }
      else if (edge === 2) { x = rand(A.x, A.x + A.w); y = A.y + A.h + m; }
      else { x = A.x - m; y = rand(A.y, A.y + A.h); }
      const tx = g.player.x + rand(-80, 80);
      const ty = g.player.y + rand(-80, 80);
      const a = Math.atan2(ty - y, tx - x);
      g.hazards.push(new Shard(ci, x, y, Math.cos(a) * speed, Math.sin(a) * speed,
        rand(13, 17), tele + i * 0.07, pick([3, 4])));
    }
    g.audio.warn(ci);
  }

  spawnBloom() {
    const g = this.g, r = this.ramp;
    const A = g.arena;
    const ci = this.pickColor(0.5);
    /* never right on top of the player */
    let x = 0, y = 0, best = -1;
    for (let i = 0; i < 8; i++) {
      const px = rand(A.x + 140, A.x + A.w - 140);
      const py = rand(A.y + 140, A.y + A.h - 140);
      const d = dist(px, py, g.player.x, g.player.y);
      if (d > best) { best = d; x = px; y = py; }
    }
    const petals = 6 + Math.floor(r * 6);
    const speed = lerp(230, 360, r);
    const twoTone = this.level >= 11 && chance(0.45);
    const b = new Bloom(ci, x, y, petals, speed, lerp(1.3, 0.85, r), twoTone);
    /* the alternating petals come out of the set too, and never repeat the
       color they alternate with */
    if (twoTone) {
      const rest = g.activeColors.filter(c => c !== ci);
      if (rest.length) b.ci2 = pick(rest);
      else b.twoTone = false;
    }
    g.hazards.push(b);
    g.audio.warn(ci);
  }
}
