'use strict';
/* Prism Phase mobile — boss.js   Prism Core, the boss at the end of every row.

   BossBody is the desktop's (../prism/js/bosses.js), cut down to the core and
   talking to the phone's G: g.bossFlash / g.bossWin / g.freeze / g.secPerBeat
   are defined in game.js. Its looks (boss-looks.js) and its beam turret
   (beam.js) are the desktop files, synced unchanged. Re-port by hand if the
   desktop core changes. */
(function () {
  const CORE_R = 38 * 1.5;      // px, centre to a point of the core's diamond; 1.5x desktop so it towers over the cube (2026-11-24)
  const HIT_GAP = 1.2;
  const THROW_T = 0.5;          // seconds a caught orb takes to reach the core
  const CORE_ORB_GAP = 2.5;     // seconds between one orb taken and the next appearing
  const CORE_ORB_LIFE = 7;
  const BOSS_R = CORE_R;

  // a row's boss: an ordinary level with no chart, whose orbs are its health
  PM.bossLevel = function (colors, hp) {
    return {
      format: LEVEL_FORMAT, version: LEVEL_VERSION, id: 'boss-core' + (colors === 3 ? '' : '-' + colors),
      name: 'PRISM CORE', author: '', difficulty: 3, track: 'level_4', colors, _boss: 'core',
      orbs: Array.from({ length: hp || 20 }, (_, i) => ({ color: 0, x: 0.5, y: 0.5, life: CORE_ORB_LIFE, gap: i ? CORE_ORB_GAP : 2 })),
      events: [],
    };
  };

  function segDist(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    const k = l2 ? clamp01(((px - ax) * dx + (py - ay) * dy) / l2) : 0;
    return Math.hypot(px - ax - dx * k, py - ay - dy * k);
  }

  function seeded(seed) {
    let a = seed >>> 0;
    return (lo, hi) => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return lo + (((t ^ (t >>> 14)) >>> 0) / 4294967296) * (hi - lo);
    };
  }

  /* ------------------------------------------------------------- body -- */
  /* THE CORE'S TIMING. It moves between spots on the beat instead of
     drifting, winds up on the beat before it fires, and dies in three acts:
     an overload, a breath in, and the burst. All in seconds. */
  const DEATH_IMPLODE = 1.3;    // the overload runs up to here
  const DEATH_BURST = 1.6;      // it bursts here
  const DEATH_END = 3.0;        // and the win screen comes here

  const bossSound = (g, k) => g.audio.play('boss_' + k);

  const smooth = (a, b, v) => { const k = clamp01((v - a) / (b - a)); return k * k * (3 - 2 * k); };
  /* in and out with a pull back before it goes and a settle past where it stops */
  function easeBack(k) {
    const c = 1.2 * 1.525;
    return k < 0.5 ? (Math.pow(2 * k, 2) * ((c + 1) * 2 * k - c)) / 2
      : (Math.pow(2 * k - 2, 2) * ((c + 1) * (k * 2 - 2) + c) + 2) / 2;
  }

  class BossBody extends Hazard {
    constructor(kind, g) {
      super(0, 0);
      this.state = 'live';
      this.kind = kind;
      this.set = colorSet(g.level.colors);
      /* white: the core is no color, so nothing you wear gets you through it */
      this.ci = kind === 'core' ? WHITE : this.set[0]; this.shown = this.ci;
      this.accent = this.set[0];
      /* the core starts high, clear of you in the middle; the other drifts off on its own */
      this.x = g.arena.cx; this.y = kind === 'core' ? g.arena.y + g.arena.h * 0.27 : g.arena.cy;
      this.kx = 0; this.ky = 0; this.kvx = 0; this.kvy = 0;    // knocked off its spot, springing back
      this.mt = 0;                    // the second boss's clock for drifting
      this.hold = 0;
      this.beat = -1;
      this.seen = 0;                  // hits counted so far
      this.flash = 0; this.spin = 0;
      this.hist = [];
      this.rng = seeded(0x5eed + kind.length * 97 + (g.level.colors || 0));
      this.orbSeed = 0x0b5 + kind.length * 131 + (g.level.colors || 0); this.orbN = 0;
      this.throws = [];               // caught orbs on their way to the core
      this.landed = 0;                // hits that have actually arrived
      this.winPending = false;
      this.age = 0; this.pulse = 0; this.hpShown = 1;
      this.look = { x: 0, y: 0 }; this.blink = 0; this.nextBlink = rand(1.5, 4);
      /* the core: where it is going, its wind-ups and recoils, its death */
      this.home = { x: this.x, y: this.y }; this.from = null; this.moveT = 1; this.moveDur = 1;
      this.relT = 9; this.turretAt = -1; this.hitT = 0; this.hitDir = 0;
      this.dyingT = -1; this.gone = false; this.won = false; this.debris = [];
      this.cracks = Array.from({ length: 8 }, () => {
        let a = rand(0, TAU), r = rand(0.05, 0.2);
        const pts = [[Math.cos(a) * r, Math.sin(a) * r]];
        for (let i = 0; i < 4; i++) { a += rand(-0.7, 0.7); r += rand(0.18, 0.28); pts.push([Math.cos(a) * r, Math.sin(a) * r]); }
        return pts;
      });
    }

    live(dt, g) {
      const R = g.runner;
      if (!R) return;
      const spb = g.secPerBeat || 0.48;
      const b = Math.floor(R.t / spb);
      while (this.beat < b) this.onBeat(++this.beat, g, spb);
      this.age += dt;
      this.pulse = Math.max(0, this.pulse - dt * 4);
      this.hpShown += ((1 - this.landed / R.total) - this.hpShown) * Math.min(1, dt * 4);
      const lx = g.player.x - this.x, ly = g.player.y - this.y, ld = Math.hypot(lx, ly) || 1;
      const k = Math.min(1, dt * 8);
      this.look.x += (lx / ld * Math.min(1, ld / 300) - this.look.x) * k;
      this.look.y += (ly / ld * Math.min(1, ld / 300) - this.look.y) * k;
      this.nextBlink -= dt;
      if (this.nextBlink <= 0) { this.blink = 0.16; this.nextBlink = rand(2, 5); }
      this.blink = Math.max(0, this.blink - dt);
      if (this.kind === 'core') { this.liveCore(dt, g, spb); return; }
      
    }

    liveCore(dt, g, spb) {
      const R = g.runner, A = g.arena;
      this.spin += dt * (0.6 + 1.2 * R.done / R.total);
      this.relT += dt;
      this.hitT = Math.max(0, this.hitT - dt * 2.6);
      if (this.hold > 0) this.hold -= dt;

      /* to its spot, then held there by a spring a hit can knock it off */
      if (this.from && this.moveT < 1) this.moveT = Math.min(1, this.moveT + dt / this.moveDur);
      const e = this.from ? easeBack(this.moveT) : 1;
      const bx = this.from ? this.from.x + (this.home.x - this.from.x) * e : this.home.x;
      const by = this.from ? this.from.y + (this.home.y - this.from.y) * e : this.home.y;
      const ST = 170, DMP = 12;
      this.kvx += (-ST * this.kx - DMP * this.kvx) * dt; this.kx += this.kvx * dt;
      this.kvy += (-ST * this.ky - DMP * this.kvy) * dt; this.ky += this.kvy * dt;
      const px = this.x, py = this.y;
      let x = bx + this.kx, y = by + this.ky + Math.sin(this.age * 1.7) * 4;
      if (this.dyingT >= 0 && !this.gone) {
        const amp = 2 + 9 * clamp01(this.dyingT / DEATH_IMPLODE);
        x += (Math.random() - 0.5) * amp * 2; y += (Math.random() - 0.5) * amp * 2;
      }
      this.x = clamp(x, A.x + 50, A.x + A.w - 50);
      this.y = clamp(y, A.y + 50, A.y + A.h - 50);
      if (dt > 0) {
        this.vx = (this.vx || 0) + ((this.x - px) / dt - (this.vx || 0)) * Math.min(1, dt * 6);
        this.vy = (this.vy || 0) + ((this.y - py) / dt - (this.vy || 0)) * Math.min(1, dt * 6);
      }

      /* each orb caught is thrown from where you caught it */
      while (R.done > this.seen) {
        this.seen++;
        this.throws.push({ x0: g.player.x, y0: g.player.y, x: g.player.x, y: g.player.y, t: 0,
          ci: g.player.colorIndex, bend: this.rng(0.25, 0.4) * (this.rng(0, 1) < 0.5 ? -1 : 1) });
        g.fx.ring(g.player.x, g.player.y, { r0: 10, r1: 70, life: 0.3, white: 1, width: 3, alpha: 0.8 });
      }
      for (const th of this.throws) this.flyThrow(th, dt, g);
      this.throws = this.throws.filter(th => th.t < THROW_T);

      if (this.dyingT >= 0) this.liveDeath(dt, g);
      else this.liveFx(dt, g);

      for (const d of this.debris) {
        d.life += dt;
        const f = Math.exp(-dt * d.drag);
        d.vx *= f; d.vy *= f; d.vy += d.fall * dt;
        d.x += d.vx * dt; d.y += d.vy * dt; d.a += d.va * dt;
      }
      this.debris = this.debris.filter(d => d.life < d.max);
    }

    /* the small things it does while it is alive: motes drawn in as it winds
       up, and smoke and sparks once it is badly hurt */
    liveFx(dt, g) {
      const p = this.pose(g);
      if (p.charge > 0.1 && Math.random() < p.charge * 0.7) {
        const a = rand(0, TAU), r = rand(110, 150);
        g.fx.spawn({ x: this.x + Math.cos(a) * r, y: this.y + Math.sin(a) * r,
          vx: -Math.cos(a) * r * 2.2, vy: -Math.sin(a) * r * 2.2, drag: 1.5, maxLife: 0.42,
          size: rand(2, 4), size1: 0, ci: this.accent, shape: 'dot', alpha: 0.9 });
      }
      if (p.low && Math.random() < 0.25) {
        const a = rand(0, TAU);
        g.fx.spawn({ x: this.x + Math.cos(a) * CORE_R * 0.7, y: this.y + Math.sin(a) * CORE_R * 0.7,
          vx: rand(-30, 30), vy: rand(-90, -40), drag: 1, maxLife: rand(0.4, 0.8),
          size: rand(2, 5), size1: 0, white: 1, shape: Math.random() < 0.3 ? 'spark' : 'dot', alpha: 0.6 });
      }
    }

    /* A thrown orb arcs out to the side and homes in on wherever the core is
       now, quickening as it goes, and lands as a hit. */
    flyThrow(th, dt, g) {
      th.t += dt;
      const k = clamp01(th.t / THROW_T), e = k * k * (3 - 2 * k) * 0.4 + k * k * 0.6;
      const dx = this.x - th.x0, dy = this.y - th.y0;
      const bow = Math.sin(k * Math.PI) * th.bend;
      th.x = th.x0 + dx * e - dy * bow;
      th.y = th.y0 + dy * e + dx * bow;
      if (Math.random() < 0.7) {
        g.fx.spawn({ x: th.x + rand(-4, 4), y: th.y + rand(-4, 4), vx: rand(-30, 30), vy: rand(-30, 30),
          drag: 3, maxLife: rand(0.2, 0.4), size: rand(3, 6), size1: 0, ci: th.ci, shape: 'dot', alpha: 0.9 });
      }
      if (k >= 1) {
        this.landed++;
        if (this.landed >= g.runner.total) this.startDeath(g, th);
        else this.onHit(g, th);
      }
    }

    weakTo(P) {
      if (this.kind === 'core') return this.ci;
      
    }

    onHit(g, from) {
      const P = from || g.player, dx = this.x - P.x, dy = this.y - P.y, d = Math.hypot(dx, dy) || 1;
      
      /* A HIT: a moment's freeze, the flash, knocked off its spot on a spring
         that overshoots coming back, chips off the side it was hit on, and
         its color splashed out of the impact */
      const ux = dx / d, uy = dy / d, ci = from.ci;
      this.hitT = 1; this.hitDir = Math.atan2(uy, ux);
      this.kvx += ux * 950; this.kvy += uy * 950;
      g.freeze = Math.max(g.freeze, 0.075);
      g.shake.add(0.1);
      bossSound(g, 'hit');
      g.bossFlash(0.14, ci, 0.35);
      const ix = this.x - ux * CORE_R * 0.8, iy = this.y - uy * CORE_R * 0.8;
      g.fx.ring(ix, iy, { r0: 6, r1: 120, life: 0.35, white: 1, width: 4, alpha: 0.95 });
      g.fx.ring(this.x, this.y, { r0: CORE_R, r1: 230, life: 0.5, ci, width: 5, alpha: 0.8 });
      g.fx.burst(ix, iy, 26, { ci, speed: 460, life: 0.6, size: 5, shape: 'spark' });
      for (let i = 0; i < 6; i++) {
        const a = Math.atan2(-uy, -ux) + rand(-0.9, 0.9), sp = rand(240, 520), s = rand(3, 7);
        this.debris.push({ x: ix, y: iy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, a: rand(0, TAU), va: rand(-14, 14),
          pts: [[-s, -s * 0.6], [s, 0], [-s * 0.4, s * 0.8]], fill: i % 2 ? '#d7dce8' : col(ci, 1.2, 1),
          drag: 2.4, fall: 0, life: 0, max: rand(0.5, 0.8) });
      }
    }

    /* THE DEATH, begun by the last throw landing */
    startDeath(g, th) {
      bossSound(g, 'hit');   // the killing blow still lands as a hit, under the death sound
      this.dyingT = 0;
      this.hitT = 1;
      g.freeze = Math.max(g.freeze, 0.2);
      g.shake.add(0.3);
      g.bossFlash(0.5, -1, 1);
      /* everything else it had in the air goes with it */
      for (const h of g.hazards) if (h !== this) h.dead = true;
      g.fx.ring(this.x, this.y, { r0: CORE_R, r1: 1400, life: 0.9, white: 1, width: 6, alpha: 0.5 });
      g.fx.burst(this.x, this.y, 40, { ci: th.ci, speed: 600, life: 0.7, size: 6, shape: 'spark' });
      this._pulses = 0; this._sparkT = 0;
    }

    liveDeath(dt, g) {
      this.dyingT += dt;
      const t = this.dyingT;
      /* the whole death in one sound, from its first frame after the hit-stop;
         it peaks 1.6s in, on the burst. */
      if (!this.deathSounded) { this.deathSounded = true; bossSound(g, 'death'); }
      if (!this.gone && t < DEATH_BURST) {
        /* the overload: sparks spurting out of it faster and faster, and a
           pulse in each of its colors */
        this._sparkT -= dt;
        if (this._sparkT <= 0) {
          this._sparkT = lerp(0.09, 0.02, clamp01(t / DEATH_IMPLODE));
          const a = rand(0, TAU), c = this.set[Math.floor(rand(0, this.set.length))];
          g.fx.spawn({ x: this.x + Math.cos(a) * CORE_R * 0.6, y: this.y + Math.sin(a) * CORE_R * 0.6,
            vx: Math.cos(a) * rand(300, 700), vy: Math.sin(a) * rand(300, 700), drag: 2.5, maxLife: rand(0.3, 0.6),
            size: rand(3, 6), size1: 0, ci: c, shape: 'spark', len: 16 });
        }
        const due = [0.3, 0.65, 1.0];
        while (this._pulses < due.length && t >= due[this._pulses]) {
          const c = this.set[this._pulses % this.set.length];
          g.fx.ring(this.x, this.y, { r0: CORE_R, r1: 260 + 80 * this._pulses, life: 0.5, ci: c, width: 5, alpha: 0.85 });
          g.shake.add(0.08 + 0.04 * this._pulses);
          g.audio.warn(c);
          this._pulses++;
        }
      }
      if (!this.gone && t >= DEATH_BURST) this.burst(g);
      if (this.gone) this.soulT += dt;
      /* the last orb's finale closes it out: only its landing chord (cut
         from final_orb_13.wav at 0.705s), since the climb belongs to the arc */
      if (this.gone && t >= DEATH_END && !this.won) {
        this.won = true;
        bossSound(g, 'chord');
        g.bossWin();
      }
    }

    /* the burst: it comes apart into its own pieces, thrown out and falling,
       in a flash and a ring in every one of its colors */
    burst(g) {
      this.gone = true;
      const p = this.pose(g), look = BOSS_LOOKS.aperture;
      const cs = Math.cos(p.lean), sn = Math.sin(p.lean);
      for (const pc of look.pieces(p)) {
        const w = pc.pts.map(([x, y]) => [this.x + (x * cs - y * sn) * p.sx, this.y + (x * sn + y * cs) * p.sy]);
        const cx = w.reduce((s, q) => s + q[0], 0) / w.length, cy = w.reduce((s, q) => s + q[1], 0) / w.length;
        let ux = cx - this.x, uy = cy - this.y; const l = Math.hypot(ux, uy);
        if (l < 2) { const a = rand(0, TAU); ux = Math.cos(a); uy = Math.sin(a); } else { ux /= l; uy /= l; }
        const sp = rand(380, 760);
        this.debris.push({ x: cx, y: cy, vx: ux * sp + rand(-60, 60), vy: uy * sp + rand(-60, 60) - 120,
          a: 0, va: rand(-7, 7), pts: w.map(([x, y]) => [x - cx, y - cy]), fill: pc.fill, stroke: pc.stroke,
          drag: 1.5, fall: 0, life: 0, max: rand(1.1, 1.5) });
      }
      this.soulT = 0;
      g.freeze = Math.max(g.freeze, 0.12);
      g.shake.add(0.7);
      g.bossFlash(0.75, -1, 1);
      this.set.forEach((c, i) => {
        g.fx.ring(this.x, this.y, { r0: 20 + i * 10, r1: 520 + i * 140, life: 0.7 + i * 0.12, ci: c, width: 7, alpha: 0.9 });
        g.fx.burst(this.x, this.y, 34, { ci: c, speed: 700, life: 0.9, size: 6, shape: i % 2 ? 'spark' : 'square' });
      });
      g.fx.ring(this.x, this.y, { r0: 10, r1: 900, life: 0.6, white: 1, width: 10, alpha: 0.8 });
    }

    /* everything it does, on the beat */
    onBeat(b, g, spb) {
      if (b < 2 || this.dyingT >= 0) return;   // a beat to get your bearings; nothing once it is dying
      const R = g.runner, A = g.arena, n = this.set.length;
      const bar = Math.floor(b / 4), beat = b % 4, hurt = R.done / R.total;
      const x = +((this.x - A.x) / A.w).toFixed(3), y = +((this.y - A.y) / A.h).toFixed(3);
      const other = (c, k) => this.set[(this.set.indexOf(c) + (k || 1)) % n];
      const fire = e => { this.relT = 0; R.fire(e); };
      this.pulse = beat === 0 ? 1 : 0.5;

      if (this.kind === 'core') {
        /* its own color never changes; what it fires takes the level's
           colors in turn, a bar each */
        const c = this.set[bar % n];
        this.accent = beat === 3 ? this.set[(bar + 1) % n] : c;
        /* a bloom every bar, and a second one while the turret turns, in
           place of the wave that used to cross it; from a third of the way
           in, a second one in the bars it moves in too */
        if (beat === 0 || (bar % 4 === 3 && beat === 2) || (hurt >= 0.35 && bar % 4 < 2 && beat === 2)) {
          fire({ kind: 'bloom', color: beat ? other(c) : c, color2: -1, x, y, speed: 0.24 + 0.08 * hurt,
            petals: hurt >= 0.5 ? 12 : 8, spin: this.rng(0, 360), sides: 4, warn: 0.25 });
          bossSound(g, 'shoot');
        }
        /* THE WAVES, stepped up by hits taken: one wave a cycle; from 5 a
           faster second across the other way, a beat later; from 10 the
           first comes as a pair from top and bottom and the second from a
           side; from 15 the second is a pair from both sides too */
        const hit = R.done;
        if (bar % 4 === 0 && beat === 1) {
          const color = other(c, 1 + (bar >> 2) % 2), speed = 0.28 + 0.08 * hurt;
          this.waveFrom = [];   // the sides this cycle's first wave came from
          if (hit >= 10) {
            for (const angle of [90, 270]) fire({ kind: 'wave', color, angle, speed, thickness: 0.08, warn: 1.1 });
            this.waveA = 90; this.waveFrom = [90, 270];
          } else {
            /* turned to cross the short way if the long way would still be
               going when the turret starts */
            const a0 = [0, 90, 180, 270][(bar >> 2) % 4];
            for (const angle of [a0, (a0 + 90) % 360]) {
              const e = { kind: 'wave', color, angle, speed, thickness: 0.08, warn: 1.1 };
              if (this.waveClear(g, b, spb, e)) { fire(e); this.waveA = angle; this.waveFrom = [angle]; break; }
            }
          }
        }
        if (hit >= 5 && bar % 4 === 0 && beat === 2) {
          const color = other(c, 2 + (bar >> 2) % 2);
          const side = (bar >> 3) % 2 ? 180 : 0;
          const angles = hit >= 15 ? [0, 180] : hit >= 10 ? [side]
            : [((this.waveA != null ? this.waveA : 0) + 90 + 180 * ((bar >> 3) % 2)) % 360];
          /* Never from a side the first wave just came from. The step-ups are read
             per beat, so a hit landing between the two could pair a pre-step first
             wave with a post-step second on the same side. */
          const used = this.waveFrom || [];
          for (const angle of angles) {
            const e = { kind: 'wave', color, angle, speed: 0.4, thickness: 0.08, warn: 0.9 };
            /* never while the turret turns: skipped, or flipped to the other side */
            const ok = (a) => used.indexOf(a) < 0 && (e.angle = a, this.waveClear(g, b, spb, e));
            if (ok(angle)) fire(e);
            else if (angles.length === 1 && ok((angle + 180) % 360)) fire(e);
          }
        }
        /* every fourth bar it parks and fires a turret from where it stands */
        if (bar % 4 === 2 && beat === 0) {
          /* the core is the turret: its walls start just outside the body,
             and the beam's own turret disc is not drawn over it */
          fire({ kind: 'beam', color: this.set[0], colors: 'level', x, y, beams: hurt >= 0.5 ? 6 : 3,
            angle: this.rng(0, 360), width: 0.035, reach: 1.2, inner: +(CORE_R * 1.3 / CANON.w).toFixed(3), dur: 6 * spb,
            spin: [[0, (bar % 8 === 2 ? 1 : -1) * (30 + 50 * hurt)]], warn: 3 * spb });
          const bm = g.hazards[g.hazards.length - 1];
          if (typeof Beam !== 'undefined' && bm instanceof Beam) bm.noCore = true;
          this.hold = 9 * spb + 0.5;     // its 3-beat warning and 6-beat turn
          this.turretAt = R.t; this.turretSpb = spb;
        }
        /* and twice in every four bars, clear of its turret (bars 2 and 3),
           it takes a new spot: away from you, not too near where it was */
        if (((bar % 4 === 0 && beat === 3) || (bar % 4 === 1 && beat === 1)) && this.hold <= 0) {
          let best = null, bd = -1;
          for (let i = 0; i < 4; i++) {
            const sx = A.x + A.w * this.rng(0.2, 0.8), sy = A.y + A.h * this.rng(0.25, 0.75);
            if (Math.hypot(sx - this.home.x, sy - this.home.y) < 170) continue;
            /* never onto the orb you're going for, nor across it on the way */
            const o = g.orb;
            if (o && segDist(o.x, o.y, this.home.x, this.home.y, sx, sy) < CORE_R + 90) continue;
            const dp = Math.hypot(sx - g.player.x, sy - g.player.y);
            if (dp > bd) { bd = dp; best = { x: sx, y: sy }; }
          }
          if (best) {
            this.from = { x: this.home.x, y: this.home.y };
            this.home = best; this.moveT = 0; this.moveDur = 1.5 * spb;
            /* any of the three, but not the last one again */
            let m; do m = 1 + Math.floor(Math.random() * 3); while (m === this.lastMove);
            this.lastMove = m; bossSound(g, 'move' + m);
          }
        }
      }
    }

    /* A wave must never be on screen while a turret turns: a wave and a beam
       arm crossing in different colors can leave nowhere to stand. Turrets
       fire on beat 0 of bar 2 in every four (beat 8 of 16), are live from
       3 beats on and done 9 beats and half a second on. */
    waveClear(g, b, spb, e) {
      const A = g.arena, a = e.angle * DEG;
      const ext = Math.abs(A.w / 2 * Math.cos(a)) + Math.abs(A.h / 2 * Math.sin(a)) + e.thickness * CANON.w;
      const on = e.warn, off = e.warn + 2 * ext / (e.speed * CANON.w);
      const next = b + (8 - b % 16 + 16) % 16;
      for (const tb of [next - 16, next]) {
        if (on < (tb - b + 9) * spb + 0.5 && off > (tb - b + 3) * spb) return false;
      }
      return true;
    }

    hits(px, py, pr) {
      if (this.dyingT >= 0 || this.winPending) return false;
      const R = this.kind === 'core' ? CORE_R * 0.8 : BOSS_R * 0.8;
      return Math.hypot(px - this.x, py - this.y) < R + pr * 0.8;
    }
    safeFor(P) {
      if (P.x === undefined) return true;           // the orb check in game.js: not this
      if (P.invuln > 0) return true;
      return this.kind === 'core' ? false : P.colorIndex !== this.shown;
    }

    /* the core's pose this frame, for whichever look is drawing it */
    pose(g) {
      const R = g.runner, spb = g.secPerBeat || 0.48;
      const bf = R.t / spb, bar = Math.floor(bf / 4), ph = bf - bar * 4;
      const dying = this.dyingT >= 0 ? clamp01(this.dyingT / DEATH_IMPLODE) : 0;
      const implode = this.dyingT >= 0 ? smooth(DEATH_IMPLODE, DEATH_BURST, this.dyingT) : 0;
      let charge = 0;
      if (this.dyingT < 0 && bf >= 1) {
        charge = smooth(3, 4, ph);                          // the bar's ring, on the next downbeat
        if (bar % 2 === 1) charge = Math.max(charge, smooth(1.3, 2, ph));   // its wave
      }
      const turret = this.hold > 0 && this.turretAt >= 0
        ? clamp01((R.t - this.turretAt) / (3 * (this.turretSpb || spb))) : 0;
      const pop = clamp01(this.age / 0.7);
      const grow = pop < 1 ? 1 + 2.4 * Math.pow(pop - 1, 3) + 1.4 * Math.pow(pop - 1, 2) : 1;
      const breath = Math.sin(this.age * 2.3);
      const hurt = 1 - this.hpShown, low = this.landed / R.total >= 0.75;
      const lean = clamp((this.vx || 0) / 600, -1, 1) * 0.25 + Math.sin(this.age * 1.3) * 0.04;
      const sq = this.hitT * 0.16 - Math.exp(-this.relT * 5) * 0.06;
      const s = grow * (1 - 0.42 * implode) * (1 + 0.05 * this.pulse);
      return {
        R: CORE_R, t: this.age, spin: this.spin, breath, pulse: this.pulse,
        charge, release: Math.exp(-this.relT * 5), turret, hit: this.hitT, hurt, low,
        open: 1 - Math.max(this.blink > 0 ? Math.sin(this.blink / 0.16 * Math.PI) : 0, this.hitT * 0.85),
        look: this.look, dying, implode, accent: this.accent, set: this.set, cracks: this.cracks,
        flick: low && Math.random() < 0.06 ? 0.25 : 0,
        lean, sx: s * (1 + sq + breath * 0.025), sy: s * (1 - sq - breath * 0.025),
      };
    }

    draw(ctx, g) {
      if (this.kind === 'core') { this.drawCore(ctx, g); return; }
      
    }

    /* THE CORE: a shadow under it, a faint ring, then whichever look is
       chosen, drawn from the pose — twice more as a smear for a moment
       after a hit — then its debris, the throws and the bar */
    drawCore(ctx, g) {
      const look = BOSS_LOOKS.aperture;
      ctx.save();
      if (!this.gone) {
        const p = this.pose(g);
        const sh = 1 - 0.3 * p.implode;
        ctx.beginPath(); ctx.ellipse(this.x, this.y + CORE_R * 1.55, CORE_R * 1.1 * sh * (1 + p.breath * 0.04), CORE_R * 0.28 * sh, 0, 0, TAU);
        ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.fill();
        ctx.beginPath(); ctx.arc(this.x, this.y, CORE_R * 2.4, 0, TAU);
        ctx.fillStyle = col(this.accent, 1, 0.03 + 0.05 * p.charge); ctx.fill();
        ctx.strokeStyle = col(this.accent, 1.1, 0.07 + 0.25 * p.charge); ctx.lineWidth = 1.5 * VIEW_WEIGHT; ctx.stroke();
        const at = (ox, oy) => {
          ctx.save();
          ctx.translate(this.x + ox, this.y + oy); ctx.rotate(p.lean); ctx.scale(p.sx, p.sy);
          look.draw(ctx, p);
          ctx.restore();
        };
        /* dying: the arena darkens round it and light breaks out of it in
           shafts of its colors, longer and wider as the overload builds */
        if (p.dying > 0) {
          const A = g.arena, d = Math.max(p.dying, p.implode);
          const vg = ctx.createRadialGradient(this.x, this.y, CORE_R * 2, this.x, this.y, Math.max(A.w, A.h));
          vg.addColorStop(0, 'rgba(6,7,9,0)'); vg.addColorStop(1, 'rgba(6,7,9,' + (0.55 * d).toFixed(3) + ')');
          ctx.fillStyle = vg; ctx.fillRect(A.x, A.y, A.w, A.h);
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          for (let i = 0; i < 7; i++) {
            const a = this.age * 0.7 + i * TAU / 7 + Math.sin(this.age * 9 + i) * 0.04;
            const L = CORE_R * (1.5 + 11 * d * d) * (1 - 0.6 * p.implode), w = (0.025 + 0.055 * d) * (1 - 0.5 * p.implode);
            ctx.beginPath(); ctx.moveTo(this.x, this.y);
            ctx.lineTo(this.x + Math.cos(a - w) * L, this.y + Math.sin(a - w) * L);
            ctx.lineTo(this.x + Math.cos(a + w) * L, this.y + Math.sin(a + w) * L);
            ctx.closePath();
            ctx.fillStyle = col(this.set[i % this.set.length], 1.35, 0.24 * d + 0.3 * p.implode); ctx.fill();
          }
          ctx.restore();
        }
        if (p.hit > 0.05) {
          const nx = -Math.sin(this.hitDir), ny = Math.cos(this.hitDir), o = 8 * p.hit;
          ctx.save();
          ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.3 * p.hit;
          at(nx * o, ny * o); at(-nx * o, -ny * o);
          ctx.restore();
        }
        at(0, 0);
      }
      /* after the burst, the light from its slit drifts up and goes out */
      if (this.gone && this.soulT < 1.3) {
        const k = this.soulT / 1.3, w = CORE_R * 0.4 * (1 - k * 0.6), h = 4;
        ctx.save();
        ctx.globalAlpha = 1 - k * k;
        ctx.shadowColor = 'rgba(255,255,255,.9)'; ctx.shadowBlur = 16;
        roundRectPath(ctx, this.x - w / 2, this.y - 50 * Math.sqrt(k) - h / 2, w, h, h / 2);
        ctx.fillStyle = '#fafcff'; ctx.fill();
        ctx.restore();
      }
      for (const d of this.debris) {
        const k = d.life / d.max;
        ctx.save();
        ctx.globalAlpha = 1 - k * k;
        ctx.translate(d.x, d.y); ctx.rotate(d.a);
        ctx.beginPath(); d.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath();
        ctx.fillStyle = d.fill; ctx.fill();
        if (d.stroke) { ctx.strokeStyle = d.stroke; ctx.lineWidth = 1.5 * VIEW_WEIGHT; ctx.stroke(); }
        ctx.restore();
      }
      for (const th of this.throws) {
        const s = 1 + 0.5 * Math.sin(clamp01(th.t / THROW_T) * Math.PI);
        polyPath(ctx, th.x, th.y, 15 * s, 6, th.t * 12);
        ctx.fillStyle = col(th.ci, 1.2, 0.95); ctx.fill();
        polyPath(ctx, th.x, th.y, 6 * s, 6, th.t * 12);
        ctx.fillStyle = 'rgba(250,252,255,.9)'; ctx.fill();
      }
      this.drawBar(ctx, g);
      ctx.restore();
    }

    /* the health bar along the bottom of the arena (the top is the level's
       own name and progress), with its name: a segment per hit, and a pale
       chip that drains after the real bar on a hit. It fades out once the
       core is gone. */
    drawBar(ctx, g) {
      const A = g.arena, W = Math.min(520, A.w * 0.46), H = 10;
      const bx = A.cx - W / 2, by = A.y + 26, total = g.runner.total, left = 1 - this.landed / total;
      const fade = this.gone ? clamp01(1 - (this.dyingT - DEATH_BURST) / 0.5) : 1;
      if (fade <= 0) return;
      ctx.save();
      ctx.globalAlpha = fade;
            ctx.font = '600 ' + (11 * VIEW_WEIGHT).toFixed(0) + 'px ui-monospace, Menlo, monospace';
      ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.fillStyle = 'rgba(246,248,252,.85)';
      ctx.fillText('PRISM CORE'.split('').join(' '), A.cx, by + H + 8);
      ctx.fillStyle = 'rgba(10,11,14,.75)'; ctx.fillRect(bx - 2, by - 2, W + 4, H + 4);
      ctx.fillStyle = 'rgba(246,248,252,.35)'; ctx.fillRect(bx, by, W * this.hpShown, H);
      ctx.fillStyle = 'rgba(246,248,252,.95)'; ctx.fillRect(bx, by, W * left, H);
      ctx.fillStyle = 'rgba(10,11,14,.9)';
      for (let i = 1; i < total; i++) ctx.fillRect(bx + W * i / total - 1, by, 2, H);
      if (this.hitT > 0) { ctx.fillStyle = 'rgba(255,255,255,' + (0.6 * this.hitT).toFixed(3) + ')'; ctx.fillRect(bx, by, W, H); }
      ctx.restore();
    }
  }

  /* ------------------------------------------------------------ hooks -- */

  PM.BossBody = BossBody;
  PM.bossSeed = (B, n) => seeded(B.orbSeed + 7919 * n);
})();
