'use strict';
/* Prism Phase mobile — the game.

   The desktop's LevelRunner and hazards (shared/js) run unchanged; this file
   is the "g" they talk to: arena, player, hazards, orb, fx, shake, audio.
   The chart, hazards and orb timer advance on one step: the song's clock
   while it plays, frame time otherwise. */
(function () {
  const LK = PM.LOOK, FE = PM.FEEL, A = PM.audio, I = PM.input;
  const $ = id => document.getElementById(id);
  const cv = $('game'), ctx = cv.getContext('2d', { alpha: false });
  const HIT_LIVES = 2, HIT_GRACE = 1.1;     // desktop: two hits before the third shatters you

  /* ---------------- levels: rows 2–6 colours × 5 slots, then the row's boss ---------------- */
  const ROWS = [2, 3, 4, 5, 6], LEVELS = [];
  const DEMO = PM.WEB && PM.WEB.levels;   // the web demo: the desktop demo's levels, no bosses
  for (const colors of ROWS) {
    for (let c = 0; c < 5; c++) {
      const pick = list => (list || []).find(l => +l.colors === colors && gridColumn(l) === c && (!DEMO || DEMO.includes(l.id)));
      const L = pick(typeof MY_LEVELS !== 'undefined' ? MY_LEVELS : []) || pick(typeof CLAUDE_LEVELS !== 'undefined' ? CLAUDE_LEVELS : []);
      if (L) LEVELS.push({ colors, slot: c + 1, level: L, name: /^\d+ COLORS? LEVEL/i.test(L.name) || !L.name ? `LEVEL ${c + 1}` : L.name });
    }
    if (!DEMO) LEVELS.push({ colors, slot: 6, boss: true, level: PM.bossLevel(colors), name: 'PRISM CORE' });
  }
  /* phone-only chart changes (the desktop level is untouched). FULL SPECTRUM: the run of side waves at 12–18s,
     one every 0.55s, is too tight for thumbs; 1.5× the gap, and everything after it moved back to match */
  const PHONE_TWEAKS = {
    'custom-mud8yc6g': L => {
      const a = 12, b = 18.05, k = 1.5, push = (b - a) * (k - 1);
      L.events = L.events.map(e => {
        if (e.t < a) return e;
        const run = e.kind === 'wave' && e.angle === 0 && e.speed > 0.2 && e.t <= b;
        return Object.assign({}, e, { t: +(run ? a + (e.t - a) * k : e.t + push).toFixed(3) });
      });
    },
  };
  for (const e of LEVELS) { const f = PHONE_TWEAKS[e.level.id]; if (f) { e.level = Object.assign({}, e.level); f(e.level); } }
  const store = (k, d) => { try { return Object.assign(d, JSON.parse(localStorage.getItem(k) || '{}')); } catch (e) { return d; } };
  const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const progress = store('prismM.progress', {});
  const mods = store('prismM.mods', {});
  mods.oneHit = false;   // every run takes hits; No Hit is earned, not chosen
  mods.orbs = false;
  // the controls are settled (2026-11-24): direction stick + colour donut, whatever was saved before
  LK.moveInput = 'dir'; LK.colorInput = 'donut'; delete mods.move; delete mods.swap;
  // the phone is survival only: clear = outlast the chart

  /* ---------------- the game object the desktop code talks to ---------------- */
  const G = PM.game = {
    state: 'menu', time: 0, dt: 0, W: 0, H: 0, dpr: 1, safe: null, levels: LEVELS, mods,
    arena: { x: 0, y: 0, w: 1280, h: 720, cx: 640, cy: 360 },
    view: { k: 1, ox: 0, oy: 0 },
    homes: { move: { x: 0, y: 0 }, color: { x: 0, y: 0 } },
    mode: 'level', activeColors: [0, 4], hazards: [], orb: null, runner: null, entry: null, level: null, boss: null, freeze: 0, deathVig: 0,
    get secPerBeat() { return 60 / (G.bpm || 120); },
    bossFlash(a, ci, white) { screenFlash(a, ci < 0 ? G.activeColors[0] : ci, ci < 0 || white > 0.5); },
    bossWin() { win(); },
    fx: PM.fx, audio: A,
    shake: { v: 0, add(a) { this.v = Math.min(1, this.v + a); } },
    flash: { a: 0, ci: 0, white: false },
    swapFlash: 0, hitFlash: 0, deadT: 0, showControls: true, playerScale: 1,
    colorKnob: { x: 0, y: 0 }, rip: null, arrive: { ci: 0, a: 0 }, intro: null,
    invincible: false, bpm: 120, beatPhase: 0, bar: 0,
    player: {
      x: 640, y: 360, vx: 0, vy: 0, half: 15 * LK.cubeScale, r: 15 * LK.hitboxScale,
      colorIndex: 0, prevColor: 0, colorT: 1, swapT: 1, invuln: 0, trail: [], cracks: 0,
    },
    // hooks LevelRunner / hazards call
    orbDue(k, due) { return due; },
    placeStar() {},
    pulseArena(ci) { G.arrive.ci = ci; G.arrive.a = 1; },
    placeOrb(x, y, ci, life) {
      const B = G.boss;
      if (B) {   // the core's orbs: anywhere clear of where it's headed, in one of the level's colours (desktop bosses.js)
        const A = G.arena, r = PM.bossSeed(B, ++B.orbN), at = B.home || B;
        for (let i = 0; i < 20; i++) { x = r(A.x + 90, A.x + A.w - 90); y = r(A.y + 80, A.y + A.h - 80); if (Math.hypot(x - at.x, y - at.y) > 280) break; }
        ci = B.set[Math.floor(r(0, B.set.length))];
      }
      [x, y] = clearOfThumbs(x, y);
      G.orb = { x, y, ci, life: +life || 5, maxLife: +life || 5, born: G.time, r: 19 * LK.orbScale, seed: Math.random() * 6 };
      G.fx.ring(x, y, { r0: 8, r1: 80, life: 0.5, ci, width: 3, alpha: 0.6 });
      // a boss's orbs wait to be caught (no timer) and bank like a level's: each pays once
      if (B) { const i = G.runner.orbNext; Object.assign(G.orb, { idx: i, had: G.orbsHad.has(i), noTimer: true }); }
    },
  };

  const NATIVE = !!(window.webkit && webkit.messageHandlers && webkit.messageHandlers.haptic);
  /* ---------------- layout ---------------- */
  function layout() {
    const fv = PM.film && PM.film.view;   // filming: the phone's own shape and safe area, at the film's resolution
    G.W = fv ? fv.W : innerWidth; G.H = fv ? fv.H : innerHeight;
    G.dpr = fv ? fv.dpr : Math.min(devicePixelRatio || 1, LK.renderScale || 2);
    cv.width = Math.round(G.W * G.dpr); cv.height = Math.round(G.H * G.dpr);
    const cs = getComputedStyle($('safeProbe'));
    // web: the whole screen, as in the app. A home-screen page reports wide side insets the app doesn't,
    // which shrank the arena so side waves warned from inside the screen and the sticks sat inward
    const [t, r, b, l] = NATIVE ? [cs.paddingTop, cs.paddingRight, cs.paddingBottom, cs.paddingLeft].map(v => parseFloat(v) || 0) : [0, 0, 0, 0];
    G.safe = fv ? Object.assign({}, fv.safe) : { x: l, y: t, w: G.W - l - r, h: G.H - t - b };
    const k = G.safe.h / 720;     // world: the desktop's 720-tall arena, as wide as the phone makes it
    G.view = { k, ox: G.safe.x, oy: G.safe.y };
    G.arena = { x: 0, y: 0, w: G.safe.w / k, h: 720, cx: G.safe.w / k / 2, cy: 360 };
    layoutSticks();
    G.player.half = 15 * LK.cubeScale; G.player.r = 15 * LK.hitboxScale;   // drawn size vs what can be hit
    clampPlayer();
  }
  function layoutSticks() {
    const R = 56 * LK.ctrlSize, S = G.safe;
    G.homes.move = { x: S.x + LK.stickInsetX + R, y: S.y + S.h - LK.stickInsetY - R };
    const Rc = LK.colorInput === 'donut' ? LK.donutR * LK.ctrlSize : R;
    G.homes.color = { x: S.x + S.w - LK.colorInsetX - Rc, y: S.y + S.h - LK.colorInsetY - Rc };
  }
  addEventListener('resize', layout);

  // an orb charted under a stick moves straight up, clear of it (desktop Mobile.clearOfThumbs)
  // each control's real size (the donut is bigger than the stick), plus the orb itself and a thumb's width of room
  function clearOfThumbs(x, y) {
    const k = G.view.k, orbR = 19 * LK.orbScale * 1.6;
    const zones = [[G.homes.move, 56 * LK.ctrlSize], [G.homes.color, (LK.colorInput === 'donut' ? LK.donutR : 56) * LK.ctrlSize]];
    for (let pass = 0; pass < 2; pass++) for (const [h, rpt] of zones) {   // twice: clearing one can't push it under the other
      const R = (rpt * 1.2 + 22) / k + orbR, cx = (h.x - G.view.ox) / k, cy = (h.y - G.view.oy) / k, dx = x - cx;
      if (Math.hypot(x - cx, y - cy) < R) y = Math.min(y, cy - Math.sqrt(Math.max(0, R * R - dx * dx)));
    }
    return [x, Math.max(G.arena.y + orbR, y)];
  }
  function clampPlayer() {
    const P = G.player, a = G.arena, s = P.half;
    P.x = clamp(P.x, a.x + s, a.x + a.w - s); P.y = clamp(P.y, a.y + s, a.y + a.h - s);
  }
  const toScreen = (x, y) => ({ sx: G.view.ox + x * G.view.k, sy: G.view.oy + y * G.view.k });

  /* ---------------- colour ---------------- */
  function setColor(ci) {
    const P = G.player;
    if (ci === P.colorIndex || G.state !== 'play' || (G.tut && G.tut.colorLock)) return;   // the tutorial holds your colour at times
    P.prevColor = P.colorIndex; P.colorIndex = ci; P.colorT = 0; P.swapT = 0; P.pop = 1; G.swapFlash = 1;
    // between desktop's ring and burst and the phone's first, bigger ones (2026-11-24: desktop's read too small)
    if (LK.swapRingOn) G.fx.ring(P.x, P.y, { r0: P.half * 1.2, r1: P.half * 3.6, life: 0.4, ci, width: 2.5, alpha: 0.68 });
    G.fx.burst(P.x, P.y, LK.swapBurst, { ci, speed: 210 * P.half / 16, life: 0.38, size: LK.swapBurstShape === 'glass' ? 6.5 : 4.5, shape: LK.swapBurstShape === 'square' ? undefined : LK.swapBurstShape, drag: LK.swapBurstShape === 'glass' ? 3.5 : undefined });
    if (LK.swapShatter) G.fx.burst(P.x, P.y, LK.swapShatter, { ci: P.prevColor, shape: 'glass', speed: 200, life: 0.65, size: 8, drag: 3.5 });   // the old colour breaks off
    if (LK.swapScreenFlash > 0) screenFlash(LK.swapScreenFlash, ci, false);
    if (LK.swapFx === 'ripple') { G.rip = Object.assign({ t: 0, ci, life: LK.rippleTime, reach: LK.rippleReach }, toScreen(P.x, P.y)); PM.bend.kick(); }
    A.play('swap');
    PM.haptic('selection');
  }
  I.onPick = ang => { const ci = PM.wheelPick(G.activeColors, ang); if (ci !== null) setColor(ci); };

  /* ---------------- a run ---------------- */
  let musicStarted = false, track = null, trackBuf = null, lastEntry = null;

  function resetRunState() {
    G.hazards = []; G.orb = null; G.fx.clear(); G.rip = null;
    const P = G.player;
    P.x = G.arena.cx; P.y = G.arena.cy; P.vx = P.vy = 0; P.trail = []; P.samples = []; P.body = null;
    P.wake = []; P.facing = 0; P.squash = 0; P.leanX = 0; P.tilt = 0; P.pop = 0; P.sb = P.sbv = P.peak = 0; P.spin = P.spinV = P.spinSv = 0; P.snapTo = null; P.sod = null; P.face = null; P.tb = null; P.hopY = P.bodyX = P.bodyY = 0;
    P.colorIndex = P.prevColor = G.activeColors[0]; P.colorT = P.swapT = 1; P.invuln = 0; P.cracks = 0;
    G.phase = { k: 0, combo: 0, last: -9 }; G.phaseTrail = [];
    G.shake.v = 0; G.hitFlash = 0; G.swapFlash = 0; G.flash.a = 0; G.arrive.a = 0; G.freeze = 0; G.deathVig = 0; PM.timeScale = 1;
    I.reset(); I.enabled = true;
    A.stopMusic(); musicStarted = false; menuMusic(false);
  }

  /* into a level: the screen covers (LK.levelTrans: fade, swipe, iris, flash), the level starts
     under it, then it uncovers. 'none' starts it straight away. */
  function goTo(fn) {
    const el = $('xfade'), k = LK.levelTrans;
    if (el.dataset.busy) return;   // a second tap mid-transition would start the level twice
    if (!k || k === 'none') { fn(); return; }
    el.dataset.busy = 1; el.className = k; void el.offsetWidth; el.classList.add('on');
    const cover = { fade: 230, swipe: 310, iris: 310, flash: 130 }[k] || 250;
    setTimeout(() => {
      // stay covered until the level is really up (startLevel waits on its music): uncovering early
      // flashed the level select back for a moment. Slow loads (first play on the web) say so.
      const slow = setTimeout(() => el.classList.add('wait'), 450);
      Promise.resolve().then(fn).catch(e => console.warn(e)).finally(() => {
        clearTimeout(slow); el.classList.remove('wait');
        if (k === 'swipe') el.classList.add('out'); else el.classList.remove('on');
        setTimeout(() => { el.className = ''; delete el.dataset.busy; }, 420);
      });
    }, cover);
  }
  async function startLevel(entry, opts = {}) {
    A.unlock();
    const retry = opts.retry !== undefined ? opts.retry : lastEntry === entry && (G.state === 'dead' || G.state === 'won' || G.state === 'paused' || G.state === 'menu');
    G.entry = lastEntry = entry; G.mode = 'level'; PM.stats.start(entry, retry);
    const level = G.level = entry.level;
    G.activeColors = colorSet(level.colors); PM.rowBg(+level.colors);
    G.runner = new LevelRunner(level, G);
    G.runner.setMods({ orbs: !!level._boss || mods.orbs, dash: false });   // a boss's orbs are its health
    G.runner.reset();
    resetRunState();
    G.boss = level._boss ? new PM.BossBody('core', G) : null;
    if (G.boss) G.hazards.push(G.boss);
    track = trackFor(level);
    G.bpm = track.bpm || 120;
    try { trackBuf = await A.loadTrack(track); } catch (e) { trackBuf = null; console.warn('music failed', e); }
    PM.takes.begin({ entry, retry, music: 'shared/music/' + track.src.replace(/^audio\//, '').replace(/\.\w+$/, '.m4a'), offset: track.offset || 0 });
    showScreen(null);
    $('pauseBtn').classList.remove('hidden');
    beginIntro(retry);
  }

  // the lab's endless scene: no chart, the lab spawns hazards and orbs
  G.startShowcase = function (colors) {
    A.unlock();
    G.mode = 'showcase'; G.entry = null; G.runner = null; track = null; G.boss = null; G.level = null;
    G.activeColors = colorSet(colors); PM.rowBg(colors);
    resetRunState();
    G.bpm = 120;
    showScreen(null);
    $('pauseBtn').classList.remove('hidden');
    beginIntro(false);
  };

  // THE PLAYED TUTORIAL (js/tutorial.js): a run with no chart, 2 colours, the script spawning everything
  G.startTutorial = function () {
    A.unlock(); if (G.tut) G.tut.stop();
    G.mode = 'tutorial'; G.entry = null; G.runner = null; track = null; G.boss = null; G.level = null;
    G.activeColors = colorSet(2); PM.rowBg(2);
    resetRunState(); G.bpm = 120;
    showScreen(null); $('pauseBtn').classList.remove('hidden');
    beginIntro(false);
    G.tut = new PM.Tutorial(G);
    const tr = TRACKS.title;   // the menus' music (desktop's title track), looping under it
    if (tr) A.loadTrack(tr).then(b => { if (G.tut) A.startMusic(b, tr.gain || 0.75); }).catch(() => {});
  };
  G.endTutorial = function () { try { localStorage.setItem('prismM.seenTut', '1'); } catch (e) {} A.stopMusic(0.8); G.state = 'menu'; $('pauseBtn').classList.add('hidden'); showLevels(); };

  /* ---------------- the intro: hex floor lights up, the cube lands ---------------- */
  function beginIntro(quick) {
    const kind = quick ? LK.retryIntro : LK.intro;
    if (kind === 'off') { G.intro = null; G.playerScale = 1; goPlay(); return; }
    const full = kind === 'hex';
    const dur = full ? LK.introTime : 0.45;
    G.intro = { t: 0, dur, arriveAt: full ? dur * 0.77 : dur * 0.5, revealEnd: 0.72, reveal: full, imploded: false, arrived: false, sparkAcc: 0 };
    G.playerScale = 0; G.state = 'intro'; I.enabled = false;
    A.play(full ? 'gridStartup' : 'rewind');   // the desktop's intro sounds; introLand follows in stepIntro
  }
  G.replayIntro = () => { if (G.state === 'play') { G.hazards = []; G.orb = null; beginIntro(false); } };
  function stepIntro(dt) {
    const it = G.intro, P = G.player;
    it.t += dt;
    // desktop introLand: the riser and the long rewind, 0.2s in, both ending just after the landing
    if (it.reveal && !it.landSfx && it.t >= 0.2) { it.landSfx = true; A.play('rewindLong'); A.play('introRiser'); }
    // sparkles riding the reveal's front
    if (it.reveal && it.frontR && LK.introSparks > 0 && it.t < it.arriveAt) {
      it.sparkAcc += dt * 60 * LK.introSparks;
      while (it.sparkAcc >= 1) {
        it.sparkAcc--;
        const a = Math.random() * Math.PI * 2, k = G.view.k;
        const x = (it.frontPs.x + Math.cos(a) * it.frontR - G.view.ox) / k, y = (it.frontPs.y + Math.sin(a) * it.frontR - G.view.oy) / k;
        if (x > -40 && x < G.arena.w + 40 && y > -40 && y < G.arena.h + 40) {
          const lvl = LK.introFront === 'level';
          G.fx.burst(x, y, 1, { ci: lvl ? G.activeColors[Math.floor(Math.random() * G.activeColors.length)] : undefined, white: !lvl, speed: 60, life: 0.5, size: 4, shape: 'spark' });
        }
      }
    }
    if (!it.imploded && it.t >= it.arriveAt - 0.2) {
      it.imploded = true;
      G.fx.implode(P.x, P.y, 26, { cis: G.activeColors, life: 0.2 });
    }
    if (!it.arrived && it.t >= it.arriveAt) {
      it.arrived = true;
      if (LK.arriveRings) {
        G.fx.ring(P.x, P.y, { r0: 10, r1: it.reveal ? 240 : 120, life: 0.55, white: true, width: 4, alpha: 0.75 });
        G.fx.ring(P.x, P.y, { r0: 6, r1: 110, life: 0.4, ci: P.colorIndex, width: 3, alpha: 0.9 });
      }
      for (const ci of G.activeColors) G.fx.burst(P.x, P.y, 4, { speed: 460, life: 0.45, ci, size: 4, shape: 'spark' });
      G.shake.add(LK.arriveShake);
      if (LK.arriveFlash > 0) screenFlash(LK.arriveFlash, P.colorIndex, true);
      PM.haptic('light');
    }
    // the cube lands with a little overshoot (desktop backOut)
    const u = Math.min(1, (it.t - it.arriveAt) / 0.24), c = 1.9;
    G.playerScale = it.arrived ? 1 + (c + 1) * Math.pow(u - 1, 3) + c * Math.pow(u - 1, 2) : 0;
    if (it.t >= it.dur) { G.intro = null; G.playerScale = 1; goPlay(); }
  }
  /* The level's orbs, spread evenly over the chart: each gets a slot, appears
     at its start and lasts its own life (never past the slot), so catching
     one early never brings the next one forward and the whole level plays. */
  function planOrbs() {
    const R = G.runner, L = (R && R.level.orbs) || [];
    G.orbPlan = []; G.orbNext = 0; G.caught = new Set(); G.earned = 0; G.runCaught = [];
    G.orbsHad = new Set(((progress[G.entry && G.entry.level.id] || {}).orbs) || []);
    if (!R || !L.length || G.boss) return;
    const slot = Math.max(1, R.duration) / L.length;
    L.forEach((o, i) => G.orbPlan.push({ o, t: i * slot + Math.min(0.6, slot * 0.2), life: Math.max(1.2, Math.min(slot * 0.9, Math.max(+o.life || 5, 4))) }));
  }
  function goPlay() {
    if (G.runner) G.runner.begin();
    planOrbs();
    G.state = 'play'; I.enabled = true;
  }

  /* ---------------- movement and the cube's body ----------------
     Physics: separate times to reach speed, to stop, and extra grip when you
     push against your own motion, so reversals are decisive. Walls stop you
     rather than letting you grind along them at speed.
     Body: a spring (stepped at a fixed 240 Hz so it looks the same at 60 or
     120 fps) that stretches along the path at speed and flattens on braking,
     plus a rotation style. Trails read time-stamped samples, so their
     spacing doesn't change with the frame rate. */
  /* THE DESKTOP CUBE — Player.update from ../prism/js/game.js, unchanged:
     eased velocity (accel 20 / decel 13, the phone TUNE values), a hard box
     that soaks up 60% of a wall hit, facing that turns toward travel, squash
     from acceleration, a lean of up to 0.47 rad, and a wake sampled on a clock. */
  function moveDesktop(dt) {
    const P = G.player, o = I.move.out, max = 430;
    const pvx = P.vx, pvy = P.vy;
    let mag;
    if (dragging()) mag = dragMove(dt);
    else {
      mag = Math.min(1, Math.hypot(o.x, o.y));
      const lam = mag > 0.01 ? (LK.moveInput === 'dir' ? LK.dirResponse : 20) : 28;   // 28: a dead stop in ~0.15s, every input mode
      P.vx = damp(P.vx, o.x * max, lam, dt); P.vy = damp(P.vy, o.y * max, lam, dt);
      if (mag < 0.01 && Math.hypot(P.vx, P.vy) < 6) { P.vx *= 0.2; P.vy *= 0.2; }
      P.x += P.vx * dt; P.y += P.vy * dt;
      const A = G.arena, m = P.half;
      if (P.x < A.x + m) { P.x = A.x + m; P.vx = Math.max(0, P.vx) * 0.4; }
      if (P.x > A.x + A.w - m) { P.x = A.x + A.w - m; P.vx = Math.min(0, P.vx) * 0.4; }
      if (P.y < A.y + m) { P.y = A.y + m; P.vy = Math.max(0, P.vy) * 0.4; }
      if (P.y > A.y + A.h - m) { P.y = A.y + A.h - m; P.vy = Math.min(0, P.vy) * 0.4; }
    }
    P.input = mag;
    const sp = Math.hypot(P.vx, P.vy);
    if (sp > 12) P.facing = dampAngle(P.facing || 0, Math.atan2(P.vy, P.vx), 16, dt);
    const acc = Math.hypot((P.vx - pvx) / Math.max(dt, 1e-4), (P.vy - pvy) / Math.max(dt, 1e-4));
    P.squash = damp(P.squash || 0, clamp(acc / 7000, 0, 0.3), 16, dt);
    P.leanX = damp(P.leanX || 0, clamp(P.vx / max, -1, 1), 13, dt);
    P.tilt = P.leanX * 0.47;
    animExtras(dt, sp, (P.vx - pvx) / Math.max(dt, 1e-4), (P.vy - pvy) / Math.max(dt, 1e-4));
    // the wake: a point every 16ms while moving, each kept 0.3s
    const W = P.wake || (P.wake = []);
    P.wakeT = (P.wakeT || 0) - dt;
    if (P.wakeT <= 0 && sp > 40) { P.wakeT = 0.016; W.push({ x: P.x, y: P.y, t: 0 }); if (W.length > 20) W.shift(); }
    for (let i = W.length - 1; i >= 0; i--) { W[i].t += dt; if (W[i].t > 0.3) W.splice(i, 1); }
  }

  /* Relative drag: the cube moves by the finger's travel (× dragGain), 1:1 with
     no easing. Velocity is only measured, for the lean, squash and wake. */
  const dragging = () => LK.moveInput === 'drag' && I.move.id !== null;
  function dragMove(dt) {
    const P = G.player, m = I.move, k = G.view.k, A = G.arena, h = P.half;
    const x0 = P.x, y0 = P.y;
    // finger travel waits in a short queue and drains at the stick's top speed,
    // so a flick can't outrun it; the queue is capped so the cube never lags far behind
    const q = P.dragQ || (P.dragQ = { x: 0, y: 0 });
    q.x += (m.dx / k) * LK.dragGain; q.y += (m.dy / k) * LK.dragGain; m.dx = m.dy = 0;
    let d = Math.hypot(q.x, q.y);
    if (d > LK.dragLag) { q.x *= LK.dragLag / d; q.y *= LK.dragLag / d; d = LK.dragLag; }
    const f = d > 0 ? Math.min(1, (LK.dragMaxSpeed * dt) / d) : 0;
    P.x = clamp(P.x + q.x * f, A.x + h, A.x + A.w - h);
    P.y = clamp(P.y + q.y * f, A.y + h, A.y + A.h - h);
    q.x *= 1 - f; q.y *= 1 - f;
    const lam = 25;
    P.vx = damp(P.vx, (P.x - x0) / Math.max(dt, 1e-4), lam, dt); P.vy = damp(P.vy, (P.y - y0) / Math.max(dt, 1e-4), lam, dt);
    return Math.min(1, Math.hypot(P.vx, P.vy) / 430);
  }

  /* Extras on the desktop cube: a wobble on stopping, dust on stops / turns /
     launches. The 3D side and shadow swing are drawn in draw.js. */
  function animExtras(dt, sp, ax, ay) {
    const P = G.player, s = P.half;
    if (sp > 60) P.moveDir = Math.atan2(P.vy, P.vx);
    P.peak = Math.max((P.peak || 0) * Math.exp(-dt * 2), sp);
    P.dustT = (P.dustT || 0) - dt;
    const puff = (n, ang) => {
      if (!n || P.dustT > 0) return; P.dustT = 0.09;
      G.fx.burst(P.x - Math.cos(ang) * s * 0.8, P.y - Math.sin(ang) * s * 0.8, n, { white: true, dir: ang + Math.PI, spread: 1.6, speed: 80, life: 0.45, size: 9, shape: 'dust', drag: 5 });
    };
    // came to rest from speed
    if (sp < 40 && P.peak > 200) {
      const amt = Math.min(1, P.peak / 430); P.peak = 0;
      if (P.tb) P.tb.bounceT = 0;
      if (LK.stopBounce > 0) { P.sbv = (P.sbv || 0) + LK.stopBounce * 7 * amt; P.sbDir = P.moveDir || 0; }
      if (LK.stopDust) { P.dustT = 0; G.fx.burst(P.x + Math.cos(P.moveDir || 0) * s, P.y + Math.sin(P.moveDir || 0) * s, LK.stopDust, { white: true, dir: P.moveDir || 0, spread: 2.2, speed: 70, life: 0.45, size: 9, shape: 'dust', drag: 5 }); }
    }
    // tumble: spins while it moves (right = clockwise), snaps flat with a little overshoot when it stops
    if (LK.tumble) {
      if (sp > 60) {
        const sg = Math.abs(P.vx) > sp * 0.25 ? Math.sign(P.vx) : -Math.sign(P.vy);
        P.spinV = sg * sp * LK.tumble * (7.5 / 430); P.spin = (P.spin || 0) + P.spinV * dt; P.snapTo = null;
      } else {
        const Q = Math.PI / 2;
        if (P.snapTo == null) { P.snapTo = Math.round((P.spin || 0) / Q) * Q; P.spinSv = (P.spinV || 0) * 0.3; }
        const K = 700, D = 2 * Math.sqrt(K) * 0.45;
        P.spinSv += (-K * (P.spin - P.snapTo) - D * P.spinSv) * dt; P.spin += P.spinSv * dt;
      }
    }
    // little squares shed behind while moving
    if (LK.squareTrail && sp > 100) {
      P.sqAcc = (P.sqAcc || 0) + dt * 28 * LK.squareTrail * (sp / 430);
      while (P.sqAcc >= 1) {
        P.sqAcc--;
        const ux = P.vx / sp, uy = P.vy / sp, j = (Math.random() - 0.5) * s * 1.4;
        G.fx.burst(P.x - ux * s - uy * j, P.y - uy * s + ux * j, 1, { ci: P.colorIndex, dir: Math.atan2(-uy, -ux), spread: 0.5, speed: 40, life: 0.4, size: 5.5, shape: 'square', drag: 3 });
      }
    }
    // hops: an arc per beat (or per stride) while moving; the landing squashes through the wobble spring
    P.hopAmt = damp(P.hopAmt || 0, LK.hop && sp > 80 ? 1 : 0, 10, dt);
    if (LK.hop) {
      let ph;
      if (LK.hopMode === 'beat') {   // fast songs hop every other beat
        const per = G.bpm > 140 ? 2 : 1, t = G.runner ? Math.max(0, G.runner.t) : G.time;
        ph = (t * G.bpm / 60) / per;
      }
      else ph = (P.hopPh || 0) + sp * dt / (s * 5);
      ph %= 1;
      if (ph < (P.hopPh || 0) && P.hopAmt > 0.4) { P.sbv = (P.sbv || 0) + 2.2 * LK.hop * P.hopAmt; P.sbDir = Math.PI / 2; }
      P.hopPh = ph;
      P.hopY = -Math.sin(ph * Math.PI) * s * 0.55 * LK.hop * P.hopAmt;
    } else P.hopY = 0;
    // the face: a springy look-ahead (underdamped, so it overshoots on stops)
    const fl = P.face || (P.face = { x: 0, y: 0, vx: 0, vy: 0 });
    const fk = 160, fd = 2 * Math.sqrt(fk) * 0.35, ftx = (P.vx / 430) * s * 0.28 * LK.faceLead, fty = (P.vy / 430) * s * 0.28 * LK.faceLead;
    fl.vx += (-fk * (fl.x - ftx) - fd * fl.vx) * dt; fl.vy += (-fk * (fl.y - fty) - fd * fl.vy) * dt; fl.x += fl.vx * dt; fl.y += fl.vy * dt;
    // the body on a second-order follower of the hitbox (f, zeta, r), its offset capped so what you see is where you are
    if (LK.bodyLag) {
      const B = P.sod || (P.sod = { x: P.x, y: P.y, vx: 0, vy: 0, px: P.x, py: P.y });
      const w = 2 * Math.PI * LK.bodyF, k1 = LK.bodyZeta / (Math.PI * LK.bodyF), k2 = 1 / (w * w), k3 = LK.bodyR * LK.bodyZeta / w;
      const xd = (P.x - B.px) / Math.max(dt, 1e-4), yd = (P.y - B.py) / Math.max(dt, 1e-4); B.px = P.x; B.py = P.y;
      const k2s = Math.max(k2, dt * dt / 2 + dt * k1 / 2, dt * k1);   // stable at any frame rate
      B.x += dt * B.vx; B.y += dt * B.vy;
      B.vx += dt * (P.x + k3 * xd - B.x - k1 * B.vx) / k2s; B.vy += dt * (P.y + k3 * yd - B.y - k1 * B.vy) / k2s;
      let ox = B.x - P.x, oy = B.y - P.y; const d = Math.hypot(ox, oy), cap = s * 0.45 * LK.bodyLag;
      if (d > cap) { ox *= cap / d; oy *= cap / d; B.x = P.x + ox; B.y = P.y + oy; }
      P.bodyX = ox; P.bodyY = oy;
    } else { P.sod = null; P.bodyX = P.bodyY = 0; }
    // the Tumbler's motion (makeover cube lab): lean (damped or sprung), bank into turns, spin, roll distance, shards
    if (LK.tbOn) {
      const T = P.tb || (P.tb = { ang: 0, angV: 0, bank: 0, h0: 0, spinA: 0, dist: 0, t: 0, leanX: 0, bounceT: 9 });
      T.t += dt; T.dist += sp * dt; T.bounceT += dt;
      T.leanX = damp(T.leanX, clamp(P.vx / 430, -1, 1), LK.tbLeanSpeed, dt);
      const tgt = (P.vx / 430) * LK.tbLean * Math.PI / 180;
      if (LK.tbOvershoot > 0) {
        const w = LK.tbLeanSpeed * 1.6, c = 2 * (1 - LK.tbOvershoot) * w, n = Math.ceil(dt * 120), h = dt / n;
        for (let i = 0; i < n; i++) { T.angV += (w * w * (tgt - T.ang) - c * T.angV) * h; T.ang += T.angV * h; }
      } else T.ang = T.leanX * LK.tbLean * Math.PI / 180;
      T.spinA += LK.tbSpin * Math.PI / 180 * (sp / 430) * dt;
      if (sp > 40) {
        const hd = Math.atan2(P.vy, P.vx), r = Math.atan2(Math.sin(hd - T.h0), Math.cos(hd - T.h0)) / Math.max(dt, 1e-4); T.h0 = hd;
        T.bank = damp(T.bank, clamp(r / 8, -1, 1) * LK.tbBank * Math.PI / 180, 10, dt);
      } else T.bank = damp(T.bank, 0, 10, dt);
      if (LK.tbShards && sp > 65) {
        T.shAcc = (T.shAcc || 0) + LK.tbShards * dt * (sp / 430);
        while (T.shAcc >= 1) { T.shAcc--; G.fx.burst(P.x, P.y, 1, { ci: P.colorIndex, dir: Math.atan2(-P.vy, -P.vx), spread: 1.4, speed: 110, life: 0.65, size: 4, shape: 'square', drag: 3 }); }
      }
    } else P.tb = null;
    // the wobble's spring
    const K = 420, D = 2 * Math.sqrt(K) * LK.bounceDamp;
    P.sbv = (P.sbv || 0) + (-K * (P.sb || 0) - D * P.sbv) * dt; P.sb = (P.sb || 0) + P.sbv * dt;
    // hard pushes: away from rest (launch) or across the motion (turn)
    const a = Math.hypot(ax, ay);
    if (a > 2500) {
      const along = sp > 1 ? (ax * P.vx + ay * P.vy) / (sp * a) : 1;
      if (sp < 120 && along > 0.5) puff(LK.startDust, Math.atan2(ay, ax));
      else if (sp > 100 && along < 0.4) puff(LK.turnDust, Math.atan2(ay, ax));
    }
  }

  function moveCube(dt) {
    if (!dragging() && G.player.dragQ) G.player.dragQ.x = G.player.dragQ.y = 0;   // lifting drops what's queued
    if (LK.mvStyle === 'desktop') return moveDesktop(dt);
    if (dragging()) { G.player.input = dragMove(dt); return; }
    const P = G.player, o = I.move.out, mag = Math.min(1, Math.hypot(o.x, o.y));
    const tx = o.x * LK.mvSpeed, ty = o.y * LK.mvSpeed;
    const pushing = mag > 0.01, turning = pushing && tx * P.vx + ty * P.vy < 0;
    const T = Math.max(0.01, pushing ? LK.mvAccelTime : LK.mvStopTime) / (turning ? LK.mvTurnBoost : 1);
    if (LK.mvModel === 'linear') {
      const maxDv = (LK.mvSpeed / T) * dt;
      let dx = tx - P.vx, dy = ty - P.vy; const d = Math.hypot(dx, dy);
      if (d > maxDv) { dx *= maxDv / d; dy *= maxDv / d; }
      P.vx += dx; P.vy += dy;
    } else {
      const e = 1 - Math.exp((-3 / T) * dt);       // ~95% of the way in T seconds
      P.vx += (tx - P.vx) * e; P.vy += (ty - P.vy) * e;
    }
    P.x += P.vx * dt; P.y += P.vy * dt;
    const a = G.arena, s = P.half;
    if (P.x < a.x + s) { P.x = a.x + s; if (P.vx < 0) P.vx = 0; } else if (P.x > a.x + a.w - s) { P.x = a.x + a.w - s; if (P.vx > 0) P.vx = 0; }
    if (P.y < a.y + s) { P.y = a.y + s; if (P.vy < 0) P.vy = 0; } else if (P.y > a.y + a.h - s) { P.y = a.y + a.h - s; if (P.vy > 0) P.vy = 0; }
    P.input = mag;
    // sparks off the back at speed
    const spd = Math.hypot(P.vx, P.vy);
    if (LK.mvTrail === 'sparks' && spd > 120) {
      P.sparkAcc = (P.sparkAcc || 0) + dt * 70 * LK.mvTrailAmt * (spd / LK.mvSpeed);
      while (P.sparkAcc >= 1) {
        P.sparkAcc--;
        const ux = P.vx / spd, uy = P.vy / spd, j = (Math.random() - 0.5) * s * 1.2;
        G.fx.burst(P.x - ux * s - uy * j, P.y - uy * s + ux * j, 1, { ci: P.colorIndex, dir: Math.atan2(-uy, -ux), spread: 0.6, speed: 90, life: LK.mvTrailTime * 2.2, size: 3.5, shape: 'spark', drag: 4 });
      }
    }
  }

  const BODY_H = 1 / 240;
  function bodyStep(dt) {
    const P = G.player, max = LK.mvSpeed;
    const B = P.body || (P.body = { d: 0, dv: 0, ax: 0, ay: 0, rot: 0, rotv: 0, head: 0, hv: 0, lvx: 0, lvy: 0, acc: 0, moving: false });
    if (dt <= 0) return;
    const spd = Math.hypot(P.vx, P.vy);
    // smoothed acceleration (raw per-frame differences are too noisy to animate from)
    const ax = (P.vx - B.lvx) / dt, ay = (P.vy - B.lvy) / dt;
    B.lvx = P.vx; B.lvy = P.vy;
    const sm = 1 - Math.exp(-dt * 25); B.ax += (ax - B.ax) * sm; B.ay += (ay - B.ay) * sm;
    // heading, and how fast it's turning (for banking)
    let rate = 0;
    if (spd > 25) {
      let dh = Math.atan2(P.vy, P.vx) - B.head; dh = Math.atan2(Math.sin(dh), Math.cos(dh));
      const step = dh * Math.min(1, dt * 30); B.head += step; rate = step / dt;
    }
    B.hv += (rate - B.hv) * (1 - Math.exp(-dt * 10));
    // a crouch before setting off from rest
    const going = (P.input || 0) > 0.3;
    if (going && !B.moving && spd < 60 && LK.mvAnticip > 0) B.dv -= LK.mvAnticip * 9;
    B.moving = going;
    // target shape: stretch with speed, flatten when braking, a touch long when launching
    const along = spd > 1 ? (B.ax * P.vx + B.ay * P.vy) / spd : 0;
    const target = LK.mvStretch * Math.pow(clamp(spd / max, 0, 1), 1.5) + LK.mvSquash * clamp(along / (max * 10), -1, 0.4);
    // rotation
    let rT = 0, torque = 0, free = false;
    const q = Math.PI / 2;
    // keep the angle in one turn, so changing style never unwinds a pile of spins
    if (LK.mvTilt !== 'roll') B.rot = Math.atan2(Math.sin(B.rot), Math.cos(B.rot));
    switch (LK.mvTilt) {
      case 'lean': rT = clamp(P.vx / max, -1, 1) * LK.mvTiltAmt; break;
      case 'bank': rT = clamp(B.hv / 10, -1, 1) * LK.mvTiltAmt * 0.7 + clamp(P.vx / max, -1, 1) * LK.mvTiltAmt * 0.3; break;
      case 'face': {   // turn so a face points where it's going (the nearest one)
        let w = B.head - B.rot; w -= Math.round(w / q) * q;
        rT = spd > 40 ? B.rot + w * clamp(LK.mvTiltAmt, 0, 1) : B.rot + (Math.round(B.rot / q) * q - B.rot) * 0;
        break;
      }
      case 'roll':     // tumble like a die while moving, settle flat when it stops
        if (spd > 40) {
          const sg = Math.abs(P.vx) >= Math.abs(P.vy) ? Math.sign(P.vx) : Math.sign(P.vy);
          B.rot += (spd * dt / (P.half * 1.3)) * sg * LK.mvTiltAmt; B.rotv = 0; free = true;
        } else rT = Math.round(B.rot / q) * q;
        break;
      case 'wobble': { // swings with sideways acceleration, springs back
        const lat = spd > 1 ? (B.ay * P.vx - B.ax * P.vy) / spd : 0;
        torque = clamp(lat / (max * 6), -1, 1) * LK.mvTiltAmt * LK.mvBodyK * 0.9;
        rT = 0; break;
      }
      default: rT = 0;
    }
    B.acc = Math.min(B.acc + dt, 0.1);
    while (B.acc >= BODY_H) {
      B.acc -= BODY_H;
      B.dv += (LK.mvBodyK * (target - B.d) - LK.mvBodyDamp * B.dv) * BODY_H; B.d += B.dv * BODY_H;
      if (!free) { B.rotv += (LK.mvBodyK * 0.8 * (rT - B.rot) - LK.mvBodyDamp * 0.9 * B.rotv + torque) * BODY_H; B.rot += B.rotv * BODY_H; }
    }
    B.d = clamp(B.d, -0.6, 0.8);
    // time-stamped trail samples
    const S = P.samples || (P.samples = []);
    if (!S.length || G.time - S[S.length - 1].t >= 1 / 120) S.push({ x: P.x, y: P.y, t: G.time, rot: B.rot, d: B.d, head: B.head });
    while (S.length && G.time - S[0].t > 0.8) S.shift();
  }

  function stepRun(dt) {
    const P = G.player, R = G.runner;
    if (G.tut && G.tut.freezeMove) { P.vx = P.vy = 0; } else moveCube(dt);
    PM.takes.onMove(P);   // a film puts the cube where the take had it
    P.colorT = Math.min(1, P.colorT + dt / 0.14);
    P.invuln = Math.max(0, P.invuln - dt);

    // ---- the clock: the song's once it plays ----
    let step = dt;
    if (R) {
      if (!musicStarted && R.t >= 0 && trackBuf) { A.startMusic(trackBuf, track.gain || 0.75); musicStarted = true; }
      const st = A.ctx && A.ctx.state === 'running' ? A.songTime() : null;
      if (st !== null) step = clamp(st + (track.offset || 0) - R.t, 0, 0.1);
      step = PM.takes.onStep(step);   // recorded, or (filming) the take's
      R.update(step);
      const beats = Math.max(0, R.t) * (G.bpm / 60);
      G.beatPhase = beats - Math.floor(beats); G.bar = Math.floor(beats / 4); G.barPos = beats % 4;
    } else {
      G.barPos = undefined;
      const beats = G.time * (G.bpm / 60); G.beatPhase = beats - Math.floor(beats); G.bar = Math.floor(beats / 4);
    }
    if (PM.lab && PM.lab.onStep) PM.lab.onStep(step, dt);

    // ---- hazards ----
    const hitR = P.r * FE.hitScale;
    for (const h of G.hazards) {
      const was = h.state;
      h.update(step, G);
      if (was === 'tele' && h.state === 'live') {
        if (h instanceof Wave && LK.waveLiveFlash > 0) flashMax(LK.waveLiveFlash, h.ci);
        if (h instanceof Bloom && LK.bloomFlash > 0) flashMax(LK.bloomFlash, h.ci);
      }
    }
    let inside = false;
    for (const h of G.hazards) {
      if (h.dead || h.state !== 'live' || (G.boss && R.done >= R.total)) continue;
      if (!h.hits(P.x, P.y, hitR, G)) { if (h.touched) phaseExit(); h.touched = false; continue; }
      if (h.safeFor(P, G)) {
        inside = true;
        if (!h.touched) { h.touched = true; phaseEnter(h); }
      } else if (P.invuln <= 0 && !G.invincible) { if (takeHit(h)) return; }
    }
    G.hazards = G.hazards.filter(h => !h.dead);
    stepPhase(dt, inside);

    // ---- orbs: on a fixed schedule; a missed one just fades ----
    const plan = G.orbPlan;
    if (R && plan && G.orbNext < plan.length && R.t >= plan[G.orbNext].t) {
      const p = plan[G.orbNext];
      G.placeOrb(R._x(p.o.x), R._y(p.o.y), p.o.color, p.life);
      G.orb.idx = G.orbNext; G.orb.had = G.orbsHad.has(G.orbNext); G.orbNext++;
    }
    const ob = G.orb;
    if (ob) {
      if (!ob.noTimer) ob.life -= step;
      if (ob.life <= 0) { G.orb = null; if (G.boss) R.orbDueAt = R.t + 1; G.fx.ring(ob.x, ob.y, { r0: ob.r * 1.6, r1: ob.r * 0.4, life: 0.35, ci: ob.ci, width: 2, alpha: 0.4 }); }
      else if (ob.ci === P.colorIndex && Math.hypot(ob.x - P.x, ob.y - P.y) < ob.r + P.r * 0.9) {
        G.orb = null;
        const fresh = !ob.had, k = fresh ? 1 : 0.4;
        if (R && fresh) G.caught.add(ob.idx);
        (G.runCaught || (G.runCaught = [])).push({ ci: ob.ci, fresh });   // for the cleared screen's cube (js/won-hero.js)
        if (G.boss) R.orbCollected();   // the core sees R.done go up and throws it
        G.fx.burst(ob.x, ob.y, Math.round(LK.pickupBurst * k), { ci: ob.ci, white: !fresh, speed: 260, life: 0.6, size: 5 });
        for (let i = 0; i < (fresh ? LK.pickupRings : 1); i++) G.fx.ring(ob.x, ob.y, { r0: ob.r, r1: ob.r * (4 + i * 2), life: 0.5 + i * 0.1, ci: ob.ci, white: !fresh, width: Math.max(1, 3 - i * 0.6), alpha: 0.8 * k });
        if (fresh && LK.pickupFlash > 0) flashMax(LK.pickupFlash, ob.ci);
        A.play('pickup');
        PM.haptic(fresh ? 'light' : 'selection');
        if (G.tut) G.tut.onOrb();
        if (PM.lab && PM.lab.onOrb) PM.lab.onOrb();
      }
    }
    // orbs off: surviving the chart is the win (desktop: once the last hazard has gone)
    if (R && !G.boss && !mods.orbs && R.chartSpent && !G.hazards.some(h => !h.dead)) win();
  }
  // every screen flash goes through here: capped (draw.js) and never closer together than flashGap
  let lastFlashAt = -10;
  function screenFlash(a, ci, white) {
    if (G.time - lastFlashAt < LK.flashGap || a <= G.flash.a) return;
    lastFlashAt = G.time; Object.assign(G.flash, { a, ci, white: !!white });
  }
  const flashMax = (a, ci) => screenFlash(a, ci, false);

  /* PHASING THROUGH YOUR COLOUR (the lab's Phasing section). It happens all the
     time, so sparks, rings, light and sound only: no shake, punch or rumble. */
  function phaseEnter(h) {
    const P = G.player, ci = P.colorIndex, Ph = G.phase, s = P.half;
    const along = h.vx !== undefined ? Math.atan2(h.vy, h.vx) : h.nx !== undefined ? Math.atan2(h.ny, h.nx) : Math.random() * 6.28;
    switch (LK.phaseEnter) {
      case 'sparks': G.fx.burst(P.x, P.y, LK.phaseSparks, { ci, speed: 140, life: 0.35, size: 3.5 }); break;
      case 'ring': G.fx.ring(P.x, P.y, { r0: s, r1: s * 3.6, life: 0.38, ci, width: 2.5, alpha: 0.85 }); break;
      case 'splash':   // thrown along the way the hazard was going, as if you split it
        G.fx.burst(P.x, P.y, LK.phaseSparks * 2, { ci, dir: along, spread: 2.2, speed: 300, life: 0.4, size: 4, shape: 'spark', drag: 4 });
        G.fx.ring(P.x, P.y, { r0: s * 0.8, r1: s * 2.6, life: 0.3, white: true, width: 2, alpha: 0.6 }); break;
      case 'glass': G.fx.burst(P.x, P.y, Math.max(3, LK.phaseSparks), { ci, shape: 'glass', speed: 170, life: 0.55, size: 6, drag: 3.5 }); break;
    }
    if (LK.phaseChime) { Ph.combo = G.time - Ph.last < 1.6 ? Ph.combo + 1 : 0; A.chime(Ph.combo, LK.phaseChimeVol); }
    Ph.last = G.time;
    if (LK.phaseHaptic) PM.haptic('light');
  }
  function phaseExit() {
    const P = G.player, ci = P.colorIndex, s = P.half, sp = Math.hypot(P.vx, P.vy);
    if (LK.phaseExit === 'ring') G.fx.ring(P.x, P.y, { r0: s, r1: s * 3, life: 0.32, ci, width: 2, alpha: 0.7 });
    else if (LK.phaseExit === 'pop') {
      G.fx.ring(P.x, P.y, { r0: s * 0.9, r1: s * 2.4, life: 0.26, white: true, width: 2.5, alpha: 0.75 });
      G.fx.burst(P.x, P.y, 6, { ci, dir: sp > 20 ? Math.atan2(P.vy, P.vx) : undefined, spread: 1.4, speed: 220, life: 0.3, size: 3.5, shape: 'spark', drag: 5 });
    }
  }
  // how far "inside" you are (eases in and out), and the cut you leave while there
  function stepPhase(dt, inside) {
    const Ph = G.phase, P = G.player;
    Ph.k = damp(Ph.k, inside ? 1 : 0, inside ? 18 : 7, dt);
    const T = G.phaseTrail;
    if (inside && LK.phaseSlice > 0) T.push({ x: P.x, y: P.y, t: 0, gap: !T.length || T[T.length - 1].t > 0.03 });   // gap: a new cut, not joined to the last
    for (const p of T) p.t += dt;
    while (T.length && T[0].t > 0.4) T.shift();
  }

  // a hit with lives left cracks the cube; returns true if it ended the run
  function takeHit(h) {
    if (G.tut) { G.tut.onHit(h); return true; }
    const P = G.player;
    if (mods.oneHit || P.cracks >= HIT_LIVES) { die(killedBy(h), h); return true; }
    P.cracks++; P.invuln = HIT_GRACE;
    // slivers fly off the corner that just got bitten (top-right first, then bottom-left)
    const ex = P.cracks === 1 ? 1 : -1, ey = -ex;
    G.fx.burst(P.x + ex * P.half * 0.75, P.y + ey * P.half * 0.75, 6, { ci: P.colorIndex, shape: 'glass', dir: Math.atan2(ey, ex), spread: 1.6, speed: 170, life: 0.85, size: 8, drag: 3.5 });
    G.shake.add(0.18); G.hitFlash = 0.6;   // shake was 0.5: too much for a hit you survive
    A.play('crack'); PM.haptic('rigid');
    return false;
  }

  const isBeam = h => typeof Beam !== 'undefined' && h instanceof Beam;
  const killedBy = h => h instanceof PM.BossBody ? 'CAUGHT BY PRISM CORE' : isBeam(h) ? 'CAUGHT BY A BEAM'
    : h instanceof Wave ? 'CAUGHT BY A WAVE' : h instanceof Bloom ? 'CAUGHT IN A BLOOM' : 'HIT BY A SHARD';

  /* THE SHATTER (desktop Game.die): a hit-stop, the cube thrown apart in
     squares, two rings, the thing that got you broken too; then time winds
     down to 6% over 1.1s under a closing vignette and the screen comes at 1.5s */
  const DEATH_SLOW = 1.1, DEATH_SCREEN = 1.5;
  function die(reason, killer) {
    if (G.state !== 'play') return;
    G.state = 'dead'; G.deadT = 0; I.enabled = false; I.reset(); if (G.mode === 'level') PM.stats.end('died', G);
    G.deathReason = reason; G.killer = killer || null; G.freeze = 0.14; G.overShown = false;
    const P = G.player;
    // breaks like glass (desktop CONFIG.glassDeath): a wave pushes the whole cube one way, anything else strikes the side it came from
    let nx = 0, ny = 0, ix = 0, iy = 0;
    if (killer instanceof Wave) { nx = killer.nx; ny = killer.ny; }
    else if (killer && killer.x !== undefined) {
      const d = Math.hypot(P.x - killer.x, P.y - killer.y) || 1;
      nx = (P.x - killer.x) / d; ny = (P.y - killer.y) / d; ix = -nx * P.half * 0.7; iy = -ny * P.half * 0.7;
    }
    PM.glassBreak(G.fx, P.x, P.y, PM.roundSquarePoly(P.half, 0.34, P.tilt || 0), P.half, P.colorIndex, ix, iy, nx, ny, { crackLines: true });
    shatterKiller(killer);
    G.shake.add(1); G.hitFlash = 1; screenFlash(0.85, P.colorIndex, true);
    A.play('death'); A.stopMusic(1.2);
    PM.haptic('heavy');
    $('pauseBtn').classList.add('hidden');
  }
  // what killed you breaks too: a shard where it is, a wave along its band (desktop Game.shatter)
  function shatterKiller(h) {
    if (!h || h.dead || h instanceof PM.BossBody || isBeam(h)) return;
    const P = G.player, rnd = (a, b) => a + Math.random() * (b - a);
    if (h instanceof Wave) {
      const tx = -h.ny, ty = h.nx;   // the band breaks into panes where it hit, smaller toward its ends
      for (let i = -15; i <= 15; i++) {
        const j = Math.abs(i) / 15, kick = rnd(70, 280) * (1 - j * 0.6);
        PM.glassChip(G.fx, P.x + tx * i * 44 + rnd(-9, 9), P.y + ty * i * 44 + rnd(-9, 9), rnd(7, 16) * (1 - j * 0.45), h.ci,
          h.nx * kick + tx * rnd(-80, 80), h.ny * kick + ty * rnd(-80, 80), rnd(0.6, 1.6) * (1 - j * 0.35));
      }
      G.fx.ring(P.x, P.y, { r0: 14, r1: 250, life: 0.55, ci: h.ci, width: 4, alpha: 0.6 });
    } else if (h instanceof Shard) {   // cracked from the side that met the cube, keeping some of its travel
      const d = Math.hypot(P.x - h.x, P.y - h.y) || 1, ux = (P.x - h.x) / d, uy = (P.y - h.y) / d;
      PM.glassBreak(G.fx, h.x, h.y, PM.ngonPoly(h.r, h.sides || 3, h.rot || 0), h.r, h.ci, ux * h.r * 0.6, uy * h.r * 0.6, -ux, -uy,
        { hold: 0, cracks: 9, dust: 6, ring: false, cvx: (h.vx || 0) * 0.22, cvy: (h.vy || 0) * 0.22 });
      G.fx.ring(h.x, h.y, { r0: 6, r1: 130, life: 0.45, ci: h.ci, width: 3, alpha: 0.6 });
      h.dead = true;
    }
  }
  // the dying seconds: returns the world's time scale
  function stepDying(dt) {
    G.deadT += dt;
    G.deathVig = damp(G.deathVig, 0.95, 3, dt);
    if (G.deadT >= DEATH_SCREEN && !G.overShown) {
      G.overShown = true;
      if (G.mode === 'showcase') G.startShowcase(G.activeColors.length); else showOver();
    }
    return 1 + (0.06 - 1) * (1 - Math.pow(1 - Math.min(1, G.deadT / DEATH_SLOW), 3));
  }
  function win() {
    G.state = 'won'; I.enabled = false; I.reset(); if (G.mode === 'level') PM.stats.end('cleared', G);
    A.stopMusic(1.2);
    if (!G.boss) A.play('winNoOrbs');   // desktop's clear with orbs off (the phone's only kind of clear)
    const rec = progress[G.entry.level.id] || {};
    G.badgesHad = { noHit: !!rec.noHit };
    rec.cleared = true; rec.best = 100; if (G.player.cracks === 0) rec.noHit = true;
    // bank the orbs this clear caught for the first time
    const had = new Set(rec.orbs || []), fresh = [...G.caught].filter(i => !had.has(i));
    rec.orbs = [...had, ...fresh].sort((a, b) => a - b); G.earned = fresh.length;
    if (G.earned) { PM.wallet.orbs += G.earned; PM.saveWallet(); }
    progress[G.entry.level.id] = rec; put('prismM.progress', progress);
    $('pauseBtn').classList.add('hidden');
    if (G.boss) { setTimeout(showWon, 400); return; }   // the boss has its own ending
    winBeats();
    setTimeout(showWon, 1900);
  }
  /* desktop's win (Game.win): three beats, catch, release, settle. Six rings collapse onto the
     cube and the world holds; then every colour bursts out at once; then two softer echoes. */
  function winBeats() {
    const P = G.player, x = P.x, y = P.y, F = G.fx;
    G.deadT = 0; G.freeze = 0.13; P.pop = 1.4;
    screenFlash(0.22, P.colorIndex, false);
    for (let i = 0; i < 6; i++) F.ring(x, y, { r0: 230 + i * 26, r1: 14, life: 0.3, ci: i, width: 3, alpha: 0.75 });
    for (const h of G.hazards) h.dead = true;
    G.orb = null;
    G.winFx = [
      { at: 0.13, go() {
        G.shake.add(0.35); screenFlash(0.6, P.colorIndex, true); PM.haptic('heavy');
        for (let i = 0; i < 6; i++) F.ring(x, y, { r0: 10, r1: 200 + i * 120, life: 0.75 + i * 0.12, ci: i, width: 5 - i * 0.5, alpha: 0.72 });
        F.ring(x, y, { r0: 6, r1: 150, life: 0.34, white: 1, width: 5, alpha: 0.9 });
        for (let i = 0; i < 6; i++) F.burst(x, y, 14, { ci: i, speed: 560, life: 1.1, size: 6, shape: 'spark', len: 26, drag: 1.8, dir: (i / 6) * Math.PI * 2, spread: 1.15 });
      } },
      ...[1, 2].map(n => ({ at: n === 1 ? 0.30 : 0.46, go() {
        G.shake.add(0.1 / n);
        for (let i = 0; i < 6; i++) F.ring(x, y, { r0: 20, r1: 260 + i * 90, life: 0.8, ci: (i + n * 2) % 6, width: 2.5, alpha: 0.3 / n });
        F.burst(x, y, 18, { ci: (n * 2) % 6, speed: 300, life: 1.4, size: 5, shape: 'square', drag: 1.1 });
      } })),
    ];
  }

  /* ---------------- screens: the desktop's launch, cleared, shattered and grid, for a phone ---------------- */
  const eyebrow = e => e.boss ? `${e.colors} COLORS · BOSS` : `${e.colors} COLORS · LEVEL ${e.slot}`;
  const named = e => (e.boss || e.name === `LEVEL ${e.slot}` ? eyebrow(e) : eyebrow(e) + ' · ' + e.name);
  const stat = (label, v) => `<div><small>${label}</small>${v}</div>`;
  // the colour a row is known by: the one it adds (desktop rowColor)
  function rowColor(colors) {
    const here = colorSet(colors);
    if (colors <= 2) return here[1] !== undefined ? here[1] : here[0];
    const added = here.find(c => colorSet(colors - 1).indexOf(c) < 0);
    return added === undefined ? here[here.length - 1] : added;
  }
  PM.rowColor = rowColor;
  let current = 0;
  function showScreen(id) {
    for (const s of ['scrTitle', 'scrStart', 'scrPause', 'scrWon', 'scrOver', 'scrLevels', 'scrShop']) $(s).classList.toggle('hidden', s !== id);
    paintMods();
  }
  // a level's colours on its screens: outlines echoed outward, and Play's edge
  // won: desktop's cleared frames, nine, wider apart, rounder and brighter, rippling in then breathing
  function paintColors(e, host, won) {
    const cs = colorSet(e.colors);
    document.querySelectorAll('.play').forEach(b => {
      b.style.setProperty('--edge', `linear-gradient(90deg, ${cs.map(c => col(c, 1.2, 1)).join(', ')})`);
      b.style.setProperty('--glow', col(rowColor(e.colors), 1, 0.45));
    });
    host.innerHTML = '';
    const n = won ? 9 : 5;
    for (let i = 0; i < n; i++) {
      const el = document.createElement('i');
      if (won) {
        const g = (i + 1) * (1 + (i + 1) * 0.18) * 2.6;
        el.style.width = 40 + g + 'vw'; el.style.height = 44 + g * 1.25 + 'vh'; el.style.borderRadius = (15 + i * 5) + 'px';
        el.style.borderColor = col(cs[i % cs.length], 1.15, Math.max(0, (0.245 - (i + 1) * 0.02) * 1.7));
        el.style.animationDelay = (i * 0.06).toFixed(2) + 's, ' + (0.6 + i * 0.06).toFixed(2) + 's'; el.style.setProperty('--bt', (6 + (i + 1) * 0.4) + 's');
      } else {
        el.style.width = 46 + i * 12 + 'vw'; el.style.height = 50 + i * 12 + 'vh';
        el.style.borderColor = col(cs[i % cs.length], 1.1, 0.4 - i * 0.065); el.style.animationDelay = i * 0.06 + 's';
      }
      host.appendChild(el);
    }
  }
  function paintMods() {
    document.querySelectorAll('[data-mod]').forEach(b => {
      const on = !!mods[b.dataset.mod];
      b.classList.toggle('on', on);
      b.querySelector('em').textContent = on ? 'On' : 'Off';
    });
  }
  document.querySelectorAll('[data-mod]').forEach(b => b.addEventListener('click', () => {
    mods[b.dataset.mod] = !mods[b.dataset.mod]; put('prismM.mods', mods); A.unlock(); A.play('ui'); paintMods();
  }));
  function showStart() {
    const e = LEVELS[current]; G.entry = e; G.activeColors = colorSet(e.colors); G.player.colorIndex = G.activeColors[0]; PM.rowBg(e.colors);
    const r = progress[e.level.id] || {}, n = (e.level.orbs || []).length;
    $('startEyebrow').textContent = eyebrow(e); $('startName').textContent = e.name;
    $('startStats').innerHTML = stat('Best', r.cleared ? 'CLEAR' : r.best ? r.best + '%' : '—')
      + stat('Orbs', `${(r.orbs || []).length} / ${n}`)
      + stat('No hit', `<i class="badge${r.noHit ? '' : ' off'}"></i>`);
    paintColors(e, $('startEchoes'));
    G.state = 'menu'; showScreen('scrStart');
  }
  function showWon() {
    const e = G.entry; current = LEVELS.indexOf(e);
    const hits = G.player.cracks;
    $('wonEyebrow').textContent = named(e);
    $('wonResults').innerHTML = stat('Hits', hits) + stat('Orbs', `<span class="gain">+${G.earned || 0}</span>`);
    // the desktop's No Hit badge: pops in when new, lit when already held, dim while still to get
    const r = progress[e.level.id] || {}, had = G.badgesHad || {};
    $('wonBadges').innerHTML = `<span class="wb ${r.noHit ? (had.noHit ? 'on' : 'new') : 'off'}" style="--c:#dfe5ef;--d:0.55s"><img alt="" src="${PM.badges.noHit(44)}"><i>NO HIT</i></span>`;
    const next = LEVELS[current + 1];
    $('wonWord').innerHTML = [...'CLEARED'].map((c, i) => `<span style="animation-delay:${(0.15 + i * 0.06).toFixed(2)}s">${c}</span>`).join('');
    paintColors(e, $('wonEchoes'), true);
    showScreen('scrWon');
    if (PM.wonHero) PM.wonHero.show(G, e);
  }
  const TIPS = {
    wave: 'Wear a wave\'s color and it passes straight through you.',
    shard: 'A shard in your color passes through. Swap just before it lands.',
    bloom: 'Every petal of a bloom is its color. Wear it, or slip between them.',
    beam: 'Wear a spoke\'s color to cross it.',
    core: 'Prism Core is white: no color gets through it. Keep clear of its body.',
  };
  const killKind = h => !h ? 'shard' : h instanceof PM.BossBody ? 'core' : isBeam(h) ? 'beam' : h instanceof Wave ? 'wave' : h instanceof Bloom ? 'bloom' : 'shard';
  function showOver() {
    const e = G.entry; current = LEVELS.indexOf(e);
    const R = G.runner, pc = Math.floor(R.percent), rec = progress[e.level.id] || {};
    if (G.mode === 'level' && pc > (rec.best || 0) && !rec.cleared) { rec.best = pc; progress[e.level.id] = rec; put('prismM.progress', progress); }
    const kind = killKind(G.killer);
    $('overEyebrow').textContent = named(e);
    $('overTitle').textContent = G.deathReason;
    $('overTip').textContent = TIPS[kind];
    $('overStats').innerHTML = (e.boss ? stat('Hits landed', `${R.done} / ${R.total}`) : stat('Reached', pc + '%'))
      + stat('Best', rec.cleared ? 'CLEAR' : (rec.best || pc) + '%');
    drawOverArt(kind, G.killer, G.player.colorIndex);
    showScreen('scrOver');
  }
  // what got you, drawn small: rings in its colour round it, and your cube's pieces
  function drawOverArt(kind, h, pci) {
    const cv = $('overArt'), g = cv.getContext('2d'), S = cv.width, c = S / 2;
    const ci = h ? (h.ci !== undefined ? h.ci : (h.cols && h.cols[0]) || 0) : pci;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, S, S); g.translate(c, c);
    [0.47, 0.36, 0.25].forEach((r, i) => { g.beginPath(); g.arc(0, 0, S * r, 0, Math.PI * 2); g.strokeStyle = col(ci, 1.1, 0.55 - i * 0.12); g.lineWidth = 3; g.stroke(); });
    g.fillStyle = col(ci, 1.05, 0.9); g.strokeStyle = col(ci, 1.4, 1); g.lineWidth = 3;
    if (kind === 'wave') { g.fillRect(-S * 0.42, -S * 0.07, S * 0.84, S * 0.14); }
    else if (kind === 'bloom') for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; polyPath(g, Math.cos(a) * S * 0.16, Math.sin(a) * S * 0.16, S * 0.04, 4, a); g.fill(); }
    else if (kind === 'beam') for (let i = 0; i < 3; i++) { g.save(); g.rotate(i * Math.PI * 2 / 3 - Math.PI / 2); g.fillRect(S * 0.05, -S * 0.025, S * 0.36, S * 0.05); g.restore(); }
    else if (kind === 'core') { g.save(); g.scale(1, 1); BOSS_LOOKS.aperture.draw(g, corePose(S * 0.17, performance.now() / 1000, WHITE)); g.restore(); }
    else { polyPath(g, 0, 0, S * 0.11, 3, -Math.PI / 2); g.fill(); g.stroke(); }
    // the cube, in pieces, thrown off to one side
    for (let i = 0; i < 9; i++) {
      const a = -2.4 + i * 0.32, d = S * (0.2 + (i % 3) * 0.06), s = S * (0.025 + (i % 4) * 0.008);
      g.save(); g.translate(Math.cos(a) * d + S * 0.1, Math.sin(a) * d + S * 0.06); g.rotate(i * 1.3);
      g.fillStyle = i % 4 ? col(pci, 1.1, 0.9) : 'rgba(240,244,250,0.9)'; g.fillRect(-s, -s, s * 2, s * 2); g.restore();
    }
  }
  // Prism Core at rest (desktop drawPortrait)
  const corePose = (R, t, accent) => ({ R, t, spin: 0.4 + t * 0.8, breath: Math.sin(t * 2.3), pulse: 0, charge: 0, release: 0,
    turret: 0.5, hit: 0, hurt: 0, low: false, open: 1, look: { x: Math.sin(t * 0.53) * 0.6, y: Math.sin(t * 0.37 + 1) * 0.5 },
    dying: 0, implode: 0, accent, set: [accent], cracks: [], flick: 0 });
  /* ---------------- level select: one card per level, swiped between ----------------
     The page blocks native scrolling (the sticks need it), so the swipe is ours:
     the track follows the finger, a flick carries on by its speed, and a spring
     settles on a card. A tap on a side card brings it to the centre; on the
     centre card, PLAY starts it and anywhere else opens its launch screen. */
  const cardStyle = 'glass';   // the style switcher is gone; glass for everyone
  const car = { pos: 0, sel: 0, drag: null, loop: 0, last: 0, els: [] };
  // as wide as fits: the 16:9 preview plus ~120px of text has to clear the head and foot
  const cardW = () => Math.min(380, innerWidth * 0.48, (innerHeight - 245) / 0.5625);   // 245: header, arrows, and a gap above them
  const spacing = () => cardW() * 1.08;
  // a level's chart, drawn small: what its first seconds throw at you
  function drawMotif(cv, e) {
    const g = cv.getContext('2d'), W = cv.width, H = cv.height, evs = (e.level.events || []).filter(v => v.t < 14).slice(0, 40);
    g.clearRect(0, 0, W, H);
    g.strokeStyle = 'rgba(255,255,255,0.08)'; g.lineWidth = 2; g.strokeRect(1, 1, W - 2, H - 2);
    const X = v => 6 + (+v || 0.5) * (W - 12), Y = v => 6 + (+v || 0.5) * (H - 12), cs = colorSet(e.colors);
    for (const v of evs) {
      const c = v.color === -1 ? WHITE : cs.indexOf(+v.color) >= 0 ? +v.color : cs[0];
      g.fillStyle = col(c, 1.1, 0.75); g.strokeStyle = col(c, 1.2, 0.8); g.lineWidth = 3;
      if (v.kind === 'wave') {
        const a = (+v.angle || 0) * Math.PI / 180, k = ((v.t * 37) % 1) * 0.6 + 0.2;
        g.save(); g.translate(W / 2, H / 2); g.rotate(a); g.fillRect(-W / 2 + k * W - W / 2 * 0.0, -H, 8, H * 2); g.restore();
      } else if (v.kind === 'bloom') { g.beginPath(); g.arc(X(v.x), Y(v.y), 12, 0, Math.PI * 2); g.stroke(); }
      else if (v.kind === 'beam') { for (let i = 0; i < 3; i++) { const a = i * 2.09 + (+v.angle || 0) * 0.017; g.beginPath(); g.moveTo(X(v.x), Y(v.y)); g.lineTo(X(v.x) + Math.cos(a) * W * 0.3, Y(v.y) + Math.sin(a) * W * 0.3); g.stroke(); } }
      else if (v.x !== undefined) { polyPath(g, X(v.x), Y(v.y), 7, 3, (v.t || 0) * 2); g.fill(); }
    }
  }
  function buildCards() {
    const track = $('cardTrack'); track.innerHTML = ''; car.els = [];
    $('scrLevels').className = 'screen cards s-' + cardStyle;
    for (const e of LEVELS) {
      const r = progress[e.level.id] || {}, n = (e.level.orbs || []).length, got = (r.orbs || []).length, tc = rowColor(e.colors), cs = colorSet(e.colors);
      const el = document.createElement('div');
      el.className = 'lcard' + (e.boss ? ' boss' : '') + (r.cleared ? ' done' : '');
      el.style.setProperty('--tc', col(tc, 1.15, 1)); el.style.setProperty('--tcd', col(tc, 1, 0.3));
      el.style.setProperty('--edge', `linear-gradient(90deg, ${cs.map(c => col(c, 1.2, 1)).join(', ')})`);
      // the desktop's No Hit mark, top right once cleared: dim until earned
      const feats = !r.cleared ? '' : `<span class="cfeats"><img class="${r.noHit ? 'on' : ''}" alt="no hit" src="${PM.badges.noHit(22)}"></span>`;
      const pct = r.cleared ? 100 : (r.best || 0);
      el.innerHTML = `<div class="cnum">${e.colors}</div>
        <div class="ctop"><span>${e.boss ? 'BOSS' : 'LEVEL ' + e.slot}</span>${feats}</div>
        <canvas width="${e.boss ? 240 : 400}" height="${e.boss ? 240 : 220}"></canvas>
        <div class="cname">${e.name}</div>
        <div class="cbar"><i style="width:${pct}%"></i><span>${pct}%${r.cleared ? ' &#10003;' : ''}</span></div>
        <div class="cdots">${cs.map(c => `<i style="background:${col(c)}"></i>`).join('')}${n ? `<span>${got}/${n} orbs</span>` : ''}</div>`;   // no PLAY pill: tapping the centre card plays it
      const cv = el.querySelector('canvas');
      if (e.boss) cv._accent = tc; else drawMotif(cv, e);
      track.appendChild(el); car.els.push(el);
    }
    const tiers = $('tiers'); tiers.innerHTML = '';
    for (const colors of ROWS) {
      const b = document.createElement('button'); b.className = 'tier'; b.dataset.colors = colors;
      b.style.setProperty('--tc', col(rowColor(colors), 1.15, 1));
      b.innerHTML = colorSet(colors).map(c => `<i style="background:${col(c)}"></i>`).join('');
      b.onclick = () => goCard(LEVELS.findIndex(x => x.colors === colors));
      tiers.appendChild(b);
    }
  }
  function goCard(i) {
    i = clamp(i, 0, LEVELS.length - 1);
    if (i !== car.sel) { car.sel = i; A.play('glassHover');   /* desktop's level cards are glass and sound it */ PM.haptic('selection'); paintCardUi(); }
  }
  function paintCardUi() {
    const e = LEVELS[car.sel], row = LEVELS.filter(x => x.colors === e.colors);
    G.menuRow = e.colors;   // the floor behind the select wears this row's shape (lab-floor.js)
    document.querySelectorAll('#tiers .tier').forEach(b => b.classList.toggle('on', +b.dataset.colors === e.colors));
    const dots = $('cardDots'); dots.style.setProperty('--tc', col(rowColor(e.colors), 1.15, 1));
    dots.innerHTML = row.map(x => `<i class="${x === e ? 'on' : ''}"></i>`).join('');
    car.els.forEach((el, i) => el.classList.toggle('centre', i === car.sel));
    if (A.ctx) A.loadTrack(trackFor(e.level)).catch(() => {});   // the centred card's music, so a tap starts at once
  }
  function layoutCards() {
    const sp = spacing(), cw = cardW();
    car.els.forEach((el, i) => {
      const d = i - car.pos, ad = Math.abs(d);
      if (ad > 2.6) { el.style.display = 'none'; return; }
      el.style.display = '';
      el.style.setProperty('--cw', cw + 'px');
      el.style.transform = `translate(-50%, -50%) translateX(${d * sp}px) scale(${1 - Math.min(ad, 2) * 0.12})`;
      el.style.opacity = String(1 - Math.max(0, ad - 0.9) * 0.6);
      el.style.zIndex = String(100 - Math.round(ad * 10));
    });
  }
  function cardLoop(now) {
    if ($('scrLevels').classList.contains('hidden')) { car.loop = 0; return; }
    const dt = Math.min(0.05, (now - (car.last || now)) / 1000); car.last = now;
    if (!car.drag) car.pos += (car.sel - car.pos) * (1 - Math.exp(-dt * 13));
    layoutCards();
    // the level playing on its card (preview.js): the centre card runs, its neighbours hold a still
    let budget = 8; const t0 = performance.now();
    car.els.forEach((el, i) => {
      const e = LEVELS[i], d = Math.abs(i - car.pos);
      if (e.boss || d > 1.6) return;
      if (!el._prev) { if (performance.now() - t0 > budget) return; try { el._prev = new PM.Preview(e.level); } catch (err) { console.warn('preview', err); el._prev = false; } }
      const pv = el._prev; if (!pv) return;
      if (i === car.sel) el._still = false;
      const cv = el.querySelector('canvas');
      if (!pv.ready) { if (performance.now() - t0 < budget) pv.warm(4); if (pv.ready) { PM.rowBg(e.colors); pv.draw(cv); el._still = true; } return; }
      if (i === car.sel && d < 0.5) { PM.rowBg(e.colors); pv.update(dt); pv.draw(cv); }
      else if (!el._still) { PM.rowBg(e.colors); pv.draw(cv); el._still = true; }
    });
    const t = now / 1000;
    car.els.forEach((el, i) => {   // the boss cards' core, idling (desktop drawPortrait)
      if (!el.classList.contains('boss') || Math.abs(i - car.pos) > 2) return;
      const cv = el.querySelector('canvas'), g = cv.getContext('2d'), br = Math.sin(t * 2.3);
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height);
      g.translate(cv.width / 2, cv.height / 2); g.scale(1 + br * 0.025, 1 - br * 0.025);
      BOSS_LOOKS.aperture.draw(g, corePose(cv.height * 0.3, t, cv._accent));
    });
    car.loop = requestAnimationFrame(cardLoop);
  }
  const trackEl = $('cardTrack');
  trackEl.addEventListener('pointerdown', e => { car.drag = { x0: e.clientX, y0: e.clientY, pos0: car.pos, vx: 0, lx: e.clientX, lt: performance.now(), moved: 0 }; });
  addEventListener('pointermove', e => {
    const D = car.drag; if (!D) return;
    const now = performance.now(), dtm = Math.max(1, now - D.lt);
    D.vx = D.vx * 0.6 + ((e.clientX - D.lx) / dtm) * 0.4; D.lx = e.clientX; D.lt = now;
    D.moved = Math.max(D.moved, Math.hypot(e.clientX - D.x0, e.clientY - D.y0));
    car.pos = clamp(D.pos0 - (e.clientX - D.x0) / spacing(), -0.4, LEVELS.length - 0.6);
  });
  addEventListener('pointerup', e => {
    const D = car.drag; if (!D) return; car.drag = null;
    if (D.moved < 12) {   // a tap
      const el = e.target.closest && e.target.closest('.lcard'), i = car.els.indexOf(el);
      if (i < 0) return;
      if (i !== car.sel) { goCard(i); return; }
      A.unlock(); current = i;
      if (!localStorage.getItem('prismM.seenTut')) { goTo(() => G.startTutorial()); return; }   // a new player learns first
      if (G.state === 'paused') { A.stopMusic(); A.resume(); }
      goTo(() => startLevel(LEVELS[i]));   // a tap plays it (the launch screen is skipped, 2026-11-24)
      return;
    }
    const fling = -D.vx * 1000 / spacing() * 0.18;   // px/ms → cards, carried a little way on
    goCard(Math.round(car.pos + clamp(fling, -3, 3)));
  });
  $('cardPrev').onclick = () => goCard(car.sel - 1);
  $('cardNext').onclick = () => goCard(car.sel + 1);
  $('levelsShop').onclick = () => { A.unlock(); A.play('ui'); showShop(); };

  /* the title track under the level select, as on desktop. Its own gain node, so a level's music
     fading out on the shared bus can't dip or cut it; it plays on until a level starts */
  const menu = { src: null, g: null, loading: false };
  function menuMusic(on) {
    const c = A.ctx; if (!c) return;
    if (!on) {
      if (!menu.src) return;
      const t = c.currentTime, g = menu.g.gain;
      g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0, t + 0.4);
      try { menu.src.stop(t + 0.45); } catch (e) {}
      menu.src = null; return;
    }
    const tr = TRACKS.title; if (!tr || menu.src || menu.loading) return;
    menu.loading = true;
    A.loadTrack(tr).then(buf => {
      menu.loading = false;
      if (menu.src || $('scrLevels').classList.contains('hidden')) return;
      const g = c.createGain(), src = c.createBufferSource(), t = c.currentTime;
      g.connect(c.destination); src.buffer = buf; src.loop = true; src.connect(g);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime((tr.gain || 0.75) * PM.settings.music, t + 0.8);
      src.start(t); menu.src = src; menu.g = g;
    }).catch(() => { menu.loading = false; });
  }
  function showLevels() {
    menuMusic(true);
    buildCards();
    car.sel = clamp(current, 0, LEVELS.length - 1); car.pos = car.sel;
    $('gridOrbs').textContent = PM.wallet.orbs;
    showScreen('scrLevels'); paintCardUi(); layoutCards();
    if (!car.loop) { car.last = 0; car.loop = requestAnimationFrame(cardLoop); }
  }
  function pause() {
    if (G.state !== 'play' && G.state !== 'intro') return;
    if (PM.film && PM.film.busy) return;   // a film render runs on in a background tab
    G.pausedFrom = G.state; G.state = 'paused'; A.pause(); I.reset();
    $('pauseName').textContent = G.entry ? G.entry.name : 'PIECE LAB';
    showScreen('scrPause');
  }
  function resume() { G.state = G.pausedFrom || 'play'; A.resume(); showScreen(null); }
  Object.assign(G, { shatterKiller, screenFlash, pause, resume, showStart, layoutSticks, layout, startLevel, setColor, showScreen, nextEntry: () => LEVELS[current] });

  $('startGo').onclick = () => startLevel(LEVELS[current]);
  $('startLevels').onclick = () => { A.unlock(); showLevels(); };
  $('startTut').onclick = () => { A.play('enter'); goTo(() => G.startTutorial()); };
  $('startShop').onclick = () => { A.unlock(); A.play('ui'); showShop(); };
  $('shopClose').onclick = $('shopDone').onclick = () => { shopOpen = false; shopFrom === 'scrTitle' ? PM.title.show() : shopFrom === 'scrLevels' ? showLevels() : showStart(); };
  /* ---------------- the shop ---------------- */
  let shopOpen = false, shopFrom = 'scrStart';
  function showShop() {
    const vis = ['scrTitle', 'scrLevels', 'scrStart'].find(id => !$(id).classList.contains('hidden')); if (vis) shopFrom = vis;
    const W = PM.wallet, grid = $('shopGrid'); grid.innerHTML = '';
    $('shopOrbs').textContent = W.orbs;
    const cvs = [];
    for (const sk of PM.SKINS) {
      const own = W.owned.includes(sk.id), on = W.skin === sk.id;
      const b = document.createElement('button');
      b.className = 'skin' + (on ? ' on' : '') + (!own && W.orbs < sk.price ? ' poor' : ''); b.dataset.tier = sk.tier || 'common';
      const cv = document.createElement('canvas'); cv.width = cv.height = 72 * 2;
      b.appendChild(cv); b.insertAdjacentHTML('beforeend', `<i class="tier">${sk.tier || 'common'}</i>${sk.name}<small>${on ? 'Wearing' : own ? 'Owned' : sk.price + ' orbs'}</small>`);
      b.onclick = () => {
        if (!own) { if (W.orbs < sk.price) { A.play('ui'); PM.haptic('rigid'); return; } W.orbs -= sk.price; W.owned.push(sk.id); A.play('ui');   /* for now: the menu hover, not the level-end sound */ PM.haptic('heavy'); }
        else A.play('ui');
        W.skin = sk.id; PM.saveWallet(); showShop();
      };
      grid.appendChild(b); cvs.push([cv, sk, {}]);
    }
    showScreen('scrShop');
    if (!shopOpen) { shopOpen = true; requestAnimationFrame(spinShop); }
    shopCvs = cvs;
  }
  let shopCvs = [];
  // each skin on the glass cube as it plays, looking about; only the cards in view are drawn
  function spinShop(now) {
    if (!shopOpen || $('scrShop').classList.contains('hidden')) { shopOpen = false; return; }
    const ci = G.activeColors[0], vr = $('shopGrid').getBoundingClientRect(), t = now / 1000, n = (spinShop.n = (spinShop.n || 0) + 1);
    shopCvs.forEach(([cv, sk, st], i) => {
      // the glass is costly: the one you wear runs every frame, the rest take turns (each every 4th)
      if (PM.wallet.skin !== sk.id && st.drawn && (n + i) % 4) return;
      const r = cv.getBoundingClientRect(); if (r.bottom < vr.top || r.top > vr.bottom) return;
      st.drawn = true;
      const g = cv.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0);
      g.fillStyle = '#17181c'; g.fillRect(0, 0, cv.width, cv.height);
      g.translate(cv.width / 2, cv.height / 2); g.scale(2, 2);
      const on = PM.wallet.skin === sk.id;
      g.translate(0, on ? Math.sin(t * 3) * 2 : 0);
      PM.glassPreview(g, 20, ci, sk, t + i * 0.37, st);
    });
    requestAnimationFrame(spinShop);
  }
  $('startLab').onclick = () => { location.href = 'index.html?lab'; };
  $('pauseBtn').onclick = pause;
  $('pauseResume').onclick = resume;
  for (const id of ['pauseTake', 'wonTake', 'overTake']) $(id).onclick = () => PM.takes.share();   // the run's take, to the share sheet (AirDrop it to the Mac)
  LK.labFloor = true;   // desktop's floor, always (the Classic floor option was removed 2026-11-30)
  $('pauseLab').onclick = () => { location.href = 'index.html?lab'; };
  $('pauseRestart').onclick = () => { A.resume(); if (G.mode === 'tutorial') return G.startTutorial(); G.mode === 'showcase' ? G.startShowcase(G.activeColors.length) : startLevel(G.entry); };
  $('pauseLevels').onclick = () => { if (G.tut) G.tut.stop(); A.stopMusic(); A.resume(); G.state = 'menu'; $('pauseBtn').classList.add('hidden'); showLevels(); };
  $('wonRetry').onclick = () => goTo(() => startLevel(G.entry));
  $('wonLevels').onclick = showLevels;
  $('overRetry').onclick = () => startLevel(G.entry);
  $('overLevels').onclick = showLevels;
  $('levelsClose').onclick = () => (G.runner && G.state === 'paused' ? showScreen('scrPause') : PM.title.show());
  // leaving the app: a run pauses (its sound fades in A.pause); anywhere else, fade everything out too, menu music
  // included (it's on its own gain, outside A.pause), so iOS doesn't cut it off mid-sound; back again, fade it in
  let hidAudio = false;
  const menuFade = to => { if (!menu.src || !A.ctx) return; const g = menu.g.gain, t = A.ctx.currentTime;
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(to, t + 0.08); };
  const away = () => { pause(); if (G.state !== 'paused' && !hidAudio) { menuFade(0); A.pause(); hidAudio = true; } };
  const back = () => { if (hidAudio) { hidAudio = false; A.resume(); menuFade((TRACKS.title.gain || 0.75) * PM.settings.music); } };
  document.addEventListener('visibilitychange', () => (document.hidden ? away() : back()));
  // the app calls these on resign/become active: a screen lock freezes the page before visibilitychange
  // gets to fade the sound, and the half-played buffer stutters out
  PM.appResign = away; PM.appActive = () => { if (!document.hidden) back(); };
  // web only (the app locks landscape): upright pauses behind the turn-sideways card; Android goes full screen and locks
  if (!NATIVE) {
    addEventListener('resize', () => { if (innerHeight > innerWidth) pause(); });
    document.addEventListener('pointerdown', () => {
      const el = document.documentElement;
      if (!el.requestFullscreen || document.fullscreenElement) return;
      el.requestFullscreen({ navigationUI: 'hide' }).then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape')).catch(() => {});
    }, true);
  }

  /* ---------------- loop ---------------- */
  let last = performance.now(), fpsAcc = 0, fpsN = 0, fpsT = 0, worst = 0, drawMs = 0;
  const fpsEl = $('fps');
  // fpsEl.classList.remove('hidden');   // test build: show the frame rate (off for screen recording)
  function frame(ts) {
    const raw = (ts - last) / 1000; last = ts;
    if (PM.film && PM.film.busy) { requestAnimationFrame(frame); return; }   // a film steps the game itself (G.tick)
    tick(raw);
    if (raw > 0) { fpsAcc += raw; fpsN++; worst = Math.max(worst, raw); }
    fpsT += raw;
    if (fpsT > 0.5) {
      G.perf = { fps: fpsN / fpsAcc, worst: worst * 1000, draw: drawMs / Math.max(1, fpsN) };
      fpsEl.textContent = `${Math.round(G.perf.fps)} fps · worst ${Math.round(G.perf.worst)}ms · draw ${G.perf.draw.toFixed(1)}ms · ${G.fx.parts.length} fx`;
      fpsAcc = fpsN = fpsT = 0; worst = 0; drawMs = 0;
    }
    requestAnimationFrame(frame);
  }
  // one frame of the game: raw seconds in (a take records them, a film replays them)
  function tick(raw) {
    raw = clamp(raw, 0, 1 / 20);
    PM.takes.frameStart(raw);
    if (G.tut) G.tut.update(raw);   // the tutorial's clock is real time: it sets the slow-motion
    const dt = clamp(raw, 0, 1 / 20) * (PM.timeScale || 1);
    G.dt = dt;
    try {
      if (G.state !== 'paused') G.time += dt;
      let wdt = dt;   // the world's step: stopped by a hit-stop, slowed while dying
      if (G.freeze > 0 && G.state !== 'paused') { G.freeze = Math.max(0, G.freeze - dt); wdt = 0; }
      if (G.state === 'play') { if (wdt > 0) stepRun(dt); }
      else if (G.state === 'intro') stepIntro(dt);
      else if (G.state === 'dead' || G.state === 'won') {
        if (G.state === 'dead') wdt *= stepDying(dt); else G.deadT += dt;
        while (G.state === 'won' && G.winFx && G.winFx.length && G.winFx[0].at <= G.deadT) G.winFx.shift().go();   // the win's beats
        for (const h of G.hazards) h.update(wdt, G); G.hazards = G.hazards.filter(h => !h.dead);
      }
      if (G.state !== 'paused') {
        if (LK.mvStyle === 'desktop') {
          const P = G.player; P.pop = damp(P.pop || 0, 0, 9, dt);
          if (G.state !== 'play') { P.squash = damp(P.squash || 0, 0, 16, dt); P.leanX = damp(P.leanX || 0, 0, 13, dt); P.tilt = P.leanX * 0.47; }
        } else bodyStep(dt);
        G.fx.update(wdt, dt);
        G.swapFlash = Math.max(0, G.swapFlash - dt * 3); G.hitFlash = Math.max(0, G.hitFlash - dt * 2.5);
        G.shake.v = Math.max(0, G.shake.v - dt * 3.5);
        G.flash.a = Math.max(0, G.flash.a - dt * 3.2);
        G.arrive.a = Math.max(0, G.arrive.a - dt * 1.6);
        if (G.rip) { G.rip.t += dt; if (G.rip.t > G.rip.life) G.rip = null; }
        // colour-stick knob follows the thumb, springs home on release
        const c = I.color, R = 56 * LK.ctrlSize;
        const tx = c.id !== null ? Math.cos(c.ang) * c.mag * R * 0.75 : 0, ty = c.id !== null ? Math.sin(c.ang) * c.mag * R * 0.75 : 0;
        const kk = 1 - Math.exp(-dt * 22); G.colorKnob.x += (tx - G.colorKnob.x) * kk; G.colorKnob.y += (ty - G.colorKnob.y) * kk;
      }
      G.showControls = G.state === 'play' || G.state === 'paused' || G.state === 'intro';
      if (G.state === 'menu') G.playerScale = 0;   // the launch screen stands on the empty floor
      const d0 = performance.now();
      if ($('scrLevels').classList.contains('hidden') && $('scrTitle').classList.contains('hidden')) { PM.draw.frame(ctx, G, G.dpr); PM.bend.present(G, cv); }
      else if ($('scrTitle').classList.contains('hidden') && G.state === 'menu' && G.menuRow) { ctx.setTransform(G.dpr, 0, 0, G.dpr, 0, 0); PM.labFloor(ctx, G, G.W, G.H); PM.bend.present(G, cv); }   // the select: just the floor behind its cards
      drawMs += performance.now() - d0;
    } catch (e) { console.error(e); }
    PM.takes.frameEnd();
  }

  layout();
  current = Math.max(0, LEVELS.findIndex(e => !progress[e.level.id]));
  Object.assign(G, { showLevels, showShop, win, tick, layout });
  if (!PM.labMode) PM.title.show();   // the app opens on the title screen
  requestAnimationFrame(frame);
})();
