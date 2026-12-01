'use strict';
/* Prism Phase mobile — preview.js   a level playing small on its select card.

   The desktop's LevelPreview (../prism/js/game.js), drawn by the phone's own
   renderer: a second, tiny game object with the shared LevelRunner and
   hazards, and either a recorded run (CARD_CLIPS, synced from the desktop)
   or the desktop's bot holding the stick. No collisions: it's a picture of
   the level, not a run. A take loops its window; the bot loops 4.5s from
   identityStart, the level's busiest stretch. */
(function () {
  const LK = PM.LOOK, LOOP = 4.5, BAND = 0.08, MAX = 430;
  const ARENA = { x: 0, y: 0, w: CANON.w, h: CANON.h, cx: CANON.w / 2, cy: CANON.h / 2 };

  // desktop replay.js chartFingerprint: a take recorded against an older chart is refused
  function fingerprint(L) {
    let h = 2166136261;
    const add = s => { const t = String(s); for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } };
    add(L.colors);
    for (const e of (L.events || [])) {
      add(e.kind); add(Math.round((e.t || 0) * 100)); add(e.color); add(e.color2);
      add(e.angle); add(e.speed); add(e.thickness); add(e.x); add(e.y);
      add(e.petals); add(e.sides); add(e.spin); add(e.radius); add(e.aim);
    }
    return (h >>> 0).toString(36);
  }
  function takeFor(L) {
    const t = typeof CARD_CLIPS !== 'undefined' && CARD_CLIPS[L.id];
    if (!t || t.in == null || t.out == null || t.from || (t.chart && t.chart !== fingerprint(L))) return null;
    return t;
  }
  // desktop ClipTape, the two lookups the card needs
  class Tape {
    constructor(take) {
      this.take = take; this.ts = []; let t = 0;
      for (const d of take.dt) { this.ts.push(t); t += d; }
      this.dur = t;
    }
    idx(t) {
      const ts = this.ts; if (t <= 0) return 0; if (t >= this.dur) return ts.length - 1;
      let lo = 0, hi = ts.length - 1;
      while (lo < hi) { const m = (lo + hi + 1) >> 1; if (ts[m] <= t) lo = m; else hi = m - 1; }
      return lo;
    }
    posAt(t) {
      const T = this.take, i = this.idx(t), n = T.x.length;
      if (i === 0 || n < 2) return { x: T.x[i] * ARENA.w, y: T.y[i] * ARENA.h, ci: T.ci[i] };
      const end = i + 1 < n ? this.ts[i + 1] : this.dur, k = clamp((t - this.ts[i]) / Math.max(end - this.ts[i], 1e-6), 0, 1);
      return { x: (T.x[i - 1] + (T.x[i] - T.x[i - 1]) * k) * ARENA.w, y: (T.y[i - 1] + (T.y[i] - T.y[i - 1]) * k) * ARENA.h, ci: T.ci[k < 0.5 ? i - 1 : i] };
    }
    velAt(t) {
      const t0 = Math.max(0, t - 0.04), t1 = Math.min(this.dur, t + 0.04), a = this.posAt(t0), b = this.posAt(t1), inv = 1 / Math.max(t1 - t0, 1e-4);
      return { vx: (b.x - a.x) * inv, vy: (b.y - a.y) * inv };
    }
  }

  class Preview {
    constructor(level) {
      this.level = level;
      const take = takeFor(level);
      this.tape = take ? new Tape(take) : null; this.clipIn = take ? take.in : 0; this.clipOut = take ? take.out : 0;
      const fx = Object.create(PM.fx); fx.parts = []; fx.rings = [];
      const S = this.S = {
        W: 1, H: 1, dpr: 1, view: { k: 1, ox: 0, oy: 0 }, arena: ARENA, hazards: [], orb: null, fx, state: 'play', mode: 'preview',
        shake: { v: 0, add() {} }, flash: { a: 0, ci: 0, white: false }, swapFlash: 0, hitFlash: 0, deathVig: 0, playerScale: 1, showControls: false,
        arrive: { ci: 0, a: 0 }, rip: null, intro: null, time: 0, dt: 1 / 60, bpm: 120, beatPhase: 0, bar: 0, invincible: true,
        activeColors: colorSet(level.colors), homes: PM.game.homes, level, entry: null, boss: null,
        audio: { play() {}, warn() {} },
        orbDue: (k, due) => due, placeStar() {}, pulseArena() {},
        placeOrb: (x, y, ci, life) => {
          S.orb = { x, y, ci, life: +life || 5, maxLife: +life || 5, born: S.time, r: 19 * LK.orbScale, seed: Math.random() * 6 };
          fx.ring(x, y, { r0: 8, r1: 80, life: 0.5, ci, width: 3, alpha: 0.6 });
        },
        player: { x: 0, y: 0, vx: 0, vy: 0, half: 15 * LK.cubeScale, r: 15 * LK.hitboxScale, colorIndex: 0, prevColor: 0, colorT: 1, swapT: 1, invuln: 0, trail: [], wake: [], cracks: 0, pop: 0, squash: 0, leanX: 0, tilt: 0, facing: 0 },
      };
      S.runner = new LevelRunner(level, S);
      S.runner.setMods(take ? Object.assign({}, take.mods, { dash: false }) : { orbs: true, dash: false });
      this.seed = Math.random() * 100;
      this.restart();
    }
    restart() {
      const S = this.S, P = S.player;
      S.hazards.length = 0; S.fx.clear(); S.orb = null; S.time = 0;
      Object.assign(P, { x: ARENA.cx, y: ARENA.cy, vx: 0, vy: 0, leanX: 0, tilt: 0, pop: 0, colorT: 1, swapT: 1 }); P.wake.length = 0; S.rip = null;
      P.colorIndex = P.prevColor = S.activeColors[0];
      S.runner.reset(); S.runner.begin();
      this.tapeT = 0; this.snap = !!this.tape; this.react = 0; this.wantCi = null; this.pause = 0; this.shownT = 0;
      this.seekLeft = this.tape ? this.clipIn : identityStart(S.runner.level);
      this.ready = !(this.seekLeft > 0);
    }
    // the stretch before the shot, simulated at a thirtieth and not drawn, a few ms a frame
    warm(ms) {
      const t0 = performance.now();
      while (this.seekLeft > 0) {
        for (let i = 0; i < 16 && this.seekLeft > 0; i++) { this.step(1 / 30, true); this.seekLeft -= 1 / 30; }
        if (performance.now() - t0 >= ms) break;
      }
      if (this.seekLeft > 0) return false;
      this.S.fx.clear(); this.ready = true;
      return true;
    }
    update(dt) { if (!this.ready) this.warm(6); else this.step(dt, false); }
    step(dt, seeking) {
      const S = this.S, P = S.player, R = S.runner;
      S.time += dt; S.dt = dt;
      R.update(dt);
      for (const h of S.hazards) h.update(dt, S);
      S.hazards = S.hazards.filter(h => !h.dead);
      if (this.tape) this.byTape(dt); else this.byBot(dt);
      P.colorT = Math.min(1, P.colorT + dt / 0.14);
      P.pop = Math.max(0, P.pop - dt * 4);
      P.leanX = damp(P.leanX, clamp(P.vx / MAX, -1, 1), 13, dt); P.tilt = P.leanX * 0.47;
      // the wake streak, sampled as the game does (game.js moveDesktop)
      const W = P.wake, sp = Math.hypot(P.vx, P.vy);
      P.wakeT = (P.wakeT || 0) - dt;
      if (P.wakeT <= 0 && sp > 40) { P.wakeT = 0.016; W.push({ x: P.x, y: P.y, t: 0 }); if (W.length > 20) W.shift(); }
      for (let i = W.length - 1; i >= 0; i--) { W[i].t += dt; if (W[i].t > 0.3) W.splice(i, 1); }
      if (S.rip) { S.rip.t += dt; if (S.rip.t > S.rip.life) S.rip = null; }
      if (Math.hypot(P.vx, P.vy) > 12) P.facing = dampAngle(P.facing, Math.atan2(P.vy, P.vx), 16, dt);
      // the orb: taken in its colour, or it fades and the next one comes
      const o = S.orb;
      if (o) {
        o.life -= dt;
        if (o.ci === P.colorIndex && Math.hypot(o.x - P.x, o.y - P.y) < o.r + P.r * 0.9) {
          S.orb = null; R.orbCollected();
          if (!seeking) { S.fx.burst(o.x, o.y, Math.round(LK.pickupBurst), { ci: o.ci, speed: 260, life: 0.6, size: 5 }); S.fx.ring(o.x, o.y, { r0: o.r, r1: o.r * 4, life: 0.5, ci: o.ci, width: 3, alpha: 0.8 }); }
        } else if (o.life <= 0) { S.orb = null; R.orbCollected(); }
      }
      S.fx.update(dt);
      if (seeking) return;
      this.shownT += dt;
      if ((this.tape && this.tapeT >= this.clipOut) || (!this.tape && this.shownT > LOOP) || R.finished) this.restart();
    }
    // a swap with the game's own effects (game.js setColor): ring, burst, the floor's ripple, the cube's swap style
    setColor(ci) {
      const S = this.S, P = S.player; if (ci === P.colorIndex) return;
      P.prevColor = P.colorIndex; P.colorIndex = ci; P.colorT = 0; P.swapT = 0; P.pop = 1;
      if (this.seekLeft > 0) return;
      if (LK.swapRingOn) S.fx.ring(P.x, P.y, { r0: P.half * 1.2, r1: P.half * 4.4, life: 0.55, ci, width: 2.5, alpha: 0.8 });
      const sh = LK.swapBurstShape;
      S.fx.burst(P.x, P.y, LK.swapBurst, { ci, speed: 220, life: 0.45, size: sh === 'glass' ? 7 : 5, shape: sh === 'square' ? undefined : sh, drag: sh === 'glass' ? 3.5 : undefined });
      if (LK.swapShatter) S.fx.burst(P.x, P.y, LK.swapShatter, { ci: P.prevColor, shape: 'glass', speed: 200, life: 0.65, size: 8, drag: 3.5 });
      if (LK.swapFx === 'ripple') {   // the ripple's reach is in screen px: scaled from the game's view to this card's
        const v = S.view, k = v.k / (PM.game.view.k || 1);
        S.rip = { t: 0, ci, life: LK.rippleTime, reach: LK.rippleReach * k, sx: v.ox + P.x * v.k, sy: v.oy + P.y * v.k };
      }
    }
    // recorded hands: put where it was; the body reads the tape's velocity
    byTape(dt) {
      const P = this.S.player; this.tapeT += dt;
      const w = this.tape.posAt(this.tapeT);
      if (this.snap) { this.snap = false; P.x = w.x; P.y = w.y; P.vx = P.vy = 0; P.colorIndex = P.prevColor = w.ci; P.colorT = 1; P.wake.length = 0; return; }
      const v = this.tape.velAt(this.tapeT), sp = Math.hypot(v.vx, v.vy), cap = MAX * 1.6, k = sp > cap ? cap / sp : 1;
      P.vx = v.vx * k; P.vy = v.vy * k; P.x = w.x; P.y = w.y;
      if (w.ci !== P.colorIndex) this.setColor(w.ci);
    }
    // the desktop bot: wears what's about to land (after a human beat), goes for the orb, wanders, never a straight line
    threat() {
      const P = this.S.player; let best = null, bestEta = Infinity;
      for (const h of this.S.hazards) {
        if (h.dead || h === this.S.boss) continue;
        let eta = Infinity;
        if (h instanceof Wave) eta = h.state === 'tele' ? h.tele - h.t : (h._d(P.x, P.y, this.S) - h.s) / h.speed;
        else if (h instanceof Bloom) eta = (h.tele - h.t) + Math.hypot(P.x - h.x, P.y - h.y) / Math.max(60, h.speed || 300);
        else if (h.x !== undefined) {
          const rx = h.x - P.x, ry = h.y - P.y, vx = h.vx || 0, vy = h.vy || 0, vv = vx * vx + vy * vy;
          if (vv > 1) { const tc = -(rx * vx + ry * vy) / vv; if (tc > -0.4 && Math.hypot(rx + vx * tc, ry + vy * tc) < (h.r || 20) + P.r + 46) eta = tc; }
          if (h.state === 'tele' && eta < Infinity) eta += h.tele - h.t;
        }
        if (eta < 0) eta = eta > -0.4 ? 0 : Infinity;
        if (eta < bestEta) { bestEta = eta; best = h; }
      }
      return bestEta < 1 ? best : null;
    }
    byBot(dt) {
      const S = this.S, P = S.player, A = ARENA, o = S.orb, s = this.seed;
      const th = this.threat(), want = th && th.ci !== undefined ? th.ci : o ? o.ci : P.colorIndex;
      if (want !== this.wantCi) { this.wantCi = want; this.react = 0.1 + Math.random() * 0.14; }
      this.react -= dt;
      if (this.react <= 0 && want !== P.colorIndex && S.activeColors.indexOf(want) >= 0) this.setColor(want);
      let tx, ty;
      if (o) {
        if (P.colorIndex === o.ci) { tx = o.x; ty = o.y; }
        else { const a = Math.atan2(P.y - o.y, P.x - o.x) + Math.sin(S.time * 1.5 + s) * 0.5, st = o.r + P.r + 58; tx = o.x + Math.cos(a) * st; ty = o.y + Math.sin(a) * st; }
      } else { tx = A.cx + Math.cos(S.time * 0.6 + s) * 260; ty = A.cy + Math.sin(S.time * 0.8 + s) * 170; }
      const wob = 34;
      tx += Math.sin(S.time * 1.13 + s) * wob + Math.sin(S.time * 0.41 + s * 2) * wob * 0.7;
      ty += Math.cos(S.time * 0.87 + s) * wob + Math.cos(S.time * 0.33 + s * 3) * wob * 0.7;
      this.pause -= dt;
      if (this.pause < -2.4 && Math.random() < dt * 0.55) this.pause = 0.12 + Math.random() * 0.18;
      const dx = tx - P.x, dy = ty - P.y, d = Math.hypot(dx, dy), k = this.pause > 0 || d < 6 ? 0 : Math.min(1, 0.22 + d / 150);
      P.vx = damp(P.vx, d ? dx / d * k * MAX : 0, k ? 20 : 28, dt); P.vy = damp(P.vy, d ? dy / d * k * MAX : 0, k ? 20 : 28, dt);
      const m = P.half;
      P.x = clamp(P.x + P.vx * dt, m, A.w - m); P.y = clamp(P.y + P.vy * dt, m, A.h - m);
    }
    // cover the canvas, cropping a little off top and bottom like the desktop card
    draw(cv) {
      const S = this.S, dpr = Math.min(2, devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight;
      if (!W || !H) return;
      if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
      const k = Math.max(Math.min(W / A_W, H / A_H), Math.max(W / A_W, H / A_H) * (1 - BAND));
      S.W = W; S.H = H; S.dpr = dpr; S.view = { k, ox: W / 2 - ARENA.cx * k, oy: H / 2 - ARENA.cy * k };
      PM.draw.frame(cv.getContext('2d'), S, dpr);
    }
  }
  const A_W = ARENA.w, A_H = ARENA.h;
  PM.Preview = Preview;
  PM.Preview.hasTake = L => !!takeFor(L);   // a recorded run, not the bot (title.js plays only these)
})();
