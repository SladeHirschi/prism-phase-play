'use strict';
/* THE LOOK — decided in the Look Lab (../prism/tools/mobile-lab/look.html),
   pasted 2026-11-23. Change it there, then copy the JSON here. */
PM.LOOK = {
  fullBleed: true, safeInset: true, arenaEdge: 'none', oled: false,
  cubeScale: 1.6, hitboxScale: 1.4,   // the cube is drawn at cubeScale; what can be hit stays at hitboxScale (was both 1.4)
  hazardScale: 1.15, orbScale: 1.25, lineWeight: 1.2,
  // floor as desktop's (mobile-look.js MP1 thin lines, after its 1.1 brightness): darker, flatter, crisper lines (2026-11-24)
  labFloor: true,   // desktop's lab floor (js/lab-floor.js); the only floor since 2026-11-30
  bgColor: '#17181c', bgGradient: 0.15, bgTint: 0, vignette: 0.2, grain: 0,
  pattern: 'hex', patternSize: 44, patternOpacity: 0.095, patternWidth: 0.8, patternTint: false, parallax: 0, patternPulse: true,
  sat: 1, light: 1,
  cubeGlow: 1, cubeShadow: true, cubeNotch: true, cubeOutline: 0,
  hazardFill: 0.5, safeAlpha: 0.14, hazardStroke: 0.95, hatching: true, hazardGlow: 0, shardTrail: true, warnStyle: 'dashed',
  orbShape: 'hex', orbGlow: 1, orbRing: true, orbHalo: true, orbStyle: 'polished',   // 'classic': the flat hexagon (draw.js orb)
  wonHero: true,   // the cleared screen's cube + orbs (js/won-hero.js); false = the echoes
  edgeGlow: 0, swapRipple: true, hitFlash: true, hitShake: true, particles: 1,
  hud: 'none', hudSize: 1, showControls: true, ctrlStyle: 'glass',   // the stick and donut's look: classic | glass | minimal | cube | hex (draw.js controls)
  ctrlOpacity: 0.5, ctrlSize: 1,

  /* ---- Piece Lab (www/js/lab.js) — defaults reproduce the first draft ---- */
  /* MOVEMENT — physics and the cube's body (Piece Lab ▸ Movement).
     Defaults reproduce the first draft. */
  // 'desktop' = the desktop Player's movement and body, exactly (game.js Player.update / drawBody / drawWake).
  // 'custom'  = the lab's own physics and body below.
  mvStyle: 'desktop',
  // cube animation extras (on top of the desktop cube; 0 = off)
  stopBounce: 0, bounceDamp: 0.25,          // a jelly wobble when it comes to rest; damping ratio (lower = more wobbles)
  stopDust: 0, turnDust: 0, startDust: 0,   // dust puffs on stopping, hard turns, setting off (puffs per kick)
  cubeDepth: 0,                             // a visible side, so the cube reads as a block (share of its size)
  cubeDepthLean: 0,                         // the side swings out behind it when moving
  shadowSwing: 0,                           // the shadow slides out opposite the motion and darkens
  tumble: 0,                                // spins as it moves, snaps flat when it stops (spin speed)
  squareTrail: 0,                           // little squares shed behind it while moving
  hop: 0, hopMode: 'beat',                  // little hops while moving (height); 'beat' = one per beat of the song, 'stride' = by distance
  faceLead: 0,                              // the face slides toward where it's going and overshoots when it stops
  bodyLag: 0, bodyF: 3, bodyZeta: 0.5, bodyR: 0,   // the drawn body follows the hitbox on a 2nd-order spring (speed, damping, initial response; r < 0 = anticipation)
  // THE TUMBLER family, ported from the makeover's cube lab (promotional_material/cube-looks); tbOn swaps the cube's drawing for it
  glass: true,              // the glass cube (draw.js playerGlass: "Tinted glass" + "Tumbler (rigid glass)"); off = the Tumbler below
  glassAmt: 1,              // how glassy: 1 = the cube as tuned (draw.js GL), 0 = solid colour with only its shape and eye
  glassTilt: 1,             // how much it tips and banks: 1 = as tuned
  // default: the makeover's own pick (tumbler.json)
  tbOn: true, tbTip: 0.5, tbTipShorten: 0.4, tbDepth: 0.14, tbSideDark: 0.5, tbFaceParallax: 0.7, tbBank: 10, tbLift: 0,
  tbFloat: 0, tbBreathe: 0, tbRoll: false, tbSpin: 0, tbShards: 6, tbLean: 0, tbLeanSpeed: 13, tbOvershoot: 0,
  tbSquash: 0, tbStretch: 0, tbWobble: 0, tbStopBounce: 0.1, tbShadow: 0.3,
  moveInput: 'dir',         // 'dir' (aim only, full speed) | 'stick' (floating, speed by throw) | 'drag' (follows the finger's travel)
  colorInput: 'donut',      // 'donut' (tap / slide onto a slice) | 'stick' (push toward a colour)
  donutR: 80,               // donut: outer radius, pt (× ctrlSize)
  donutHole: 0.4,           // donut: the dead hole in the middle, share of donutR
  dirR: 40,                 // direction stick: thumb travel to full throw, pt
  dirDead: 0.15,            // direction stick: dead zone, share of dirR
  dirResponse: 60,          // direction stick: how fast velocity follows the thumb (desktop stick: 20 / 13)
  // the title screen (js/title.js; the lab's Title screen section)
  titleBg: 'glass', titleGlass: 'deep blue',   // floating glass, as desktop's title (was clips)
  titleClipTime: 6, titleFade: 0.9, titleLevel: 'next', titleDim: 0.62, titleLogo: 'phase', titleLogoSize: 0.34, titleGlow: 0.4, titleAnim: 'fade',   // split: filters on the big logo drew blurry on the phone until it ended
  titleSub: true, titleStart: 'art', titleRow: true,
  levelTrans: 'fade',       // into a level from its card: fade | swipe | iris | flash | none (game.js goTo)
  progressBar: true,        // the level-progress bar (draw.js progress; the lab's Progress bar section)
  barStyle: 'line', barPos: 'top', barAlign: 'left', barLen: 1, barThick: 3, barHead: 3.5, barGlow: 0, barColor: 'you', barTrack: 0.12, barSegs: 20, barPct: false,
  dragGain: 1,              // drag: cube travel per finger travel
  dragMaxSpeed: 430,        // drag: top speed, world units/s (the stick's is 430)
  dragLag: 60,              // drag: most the cube may trail the finger, world units
  mvModel: 'smooth',        // 'smooth' (eases to speed) | 'linear' (constant acceleration)
  mvSpeed: 430,             // top speed, world units / s (desktop Player.maxSpeed)
  mvAccelTime: 0.15,        // seconds to (about) full speed
  mvStopTime: 0.075,        // seconds to (about) a stop after letting go
  mvTurnBoost: 1,           // extra grip when pushing against your own motion
  mvCurve: 'smooth',        // stick throw → speed: 'linear' | 'smooth' | 'precise' | 'quick'
  mvDead: 0.12,             // stick dead zone
  mvTilt: 'lean',           // body rotation: 'none' | 'lean' | 'bank' | 'face' | 'roll' | 'wobble'
  mvTiltAmt: 0.14,
  mvStretch: 0,             // stretch along the path at speed
  mvSquash: 0,              // flatten when braking / launching
  mvBodyK: 320, mvBodyDamp: 16,   // the body's spring: stiffer = snappier, less damping = jigglier
  mvAnticip: 0,             // a little crouch before it sets off
  mvTrail: 'ghosts', mvTrailTime: 0.22, mvTrailAmt: 0.73,   // 'none'|'ghosts'|'smear'|'ribbon'|'outline'|'sparks'
  mvSpeedGlow: 0, mvShadowLift: 0, mvBreathe: 0,
  cubeBob: 0, cubeNotchLook: 0, cubeRound: 0.34,
  cubeSwap: 'none', cubeSwapAmt: 0.3, cubeSwapTime: 0.22,   // none: the glass cube's own pop, as on desktop
  // waves
  waveStyle: 'striped', waveFill: 0.5, waveEdge: 0.95, waveEdgeW: 3, waveLead: 0, waveGlow: 0,
  hatchSpacing: 26, hatchSlope: 0.5,
  // shards
  shardStyle: 'flat', shardFill: 0.92, shardEdge: 0.95, shardGlow: 0, shardSpin: 1, shardCore: 0, shardTrailStyle: 'echo',
  // what you can pass through (your colour)
  safeStyle: 'faded',
  // warnings
  waveWarn: 'desktop', warnAlpha: 1, warnBlink: 1, warnChevrons: true, chevronSize: 12, chevronGap: 90,
  // shards / blooms: the lab's "Edge glow" preset, picked 2026-11-23
  shardWarn: 'dashed', shardWarnLen: 'short', muzzle: 'ring', bloomWarn: 'petals',
  // sticks: distance of their home from the screen's safe edges (points)
  stickInsetX: 80, stickInsetY: 56, ringWidth: 5, idleHome: true,
  colorInsetX: 56, colorInsetY: 32,          // with the 80pt donut, both centres sit 136 / 112 pt from their corners
  // particles & flashes (counts are before the global `particles` multiplier)
  fxShape: 'square', swapBurst: 8, swapRingOn: true, swapScreenFlash: 0,
  pickupBurst: 14, pickupRings: 1, pickupFlash: 0, finaleFlash: 0.2, phaseSparks: 6,
  waveLiveFlash: 0, bloomFlash: 0, deathShards: 26, deathFlash: 0.18, shakeAmt: 8, dust: 40, dustAlpha: 0.18,
  // level intro: the hex floor lights up from the cube outward, then the cube lands
  intro: 'hex', introTime: 1.3, introFront: 'white', introGlow: 0.7, introSparks: 1,
  arriveFlash: 0.16, arriveRings: true, arriveShake: 0.12, retryIntro: 'quick',
  // colour swap: the desktop's ripple (ring lights the floor in the new colour) + its WebGL bend
  // rippleLight toned down 2026-11-23 (too bright); the bend is off: it copies the whole screen to WebGL every frame
  swapFx: 'ripple', rippleReach: 274, rippleTime: 0.75, rippleLight: 0.42,   /* matched to desktop's toned-down swap (reach ×0.72, light −30%), 2026-11-25 */ swapBend: false, bendAmt: 1, colorSplit: 1, bendLight: 0.6,   // the bend dropped frames on the phone (tried 2026-11-24): off
  swapGridPulse: 0.03,                         // the whole hex floor brightens a touch on a swap (was 0.12)
  swapBurstShape: 'square', swapShatter: 0,    // the burst's pieces; slivers of the old colour breaking off
  // phasing through your colour (the lab's Phasing section): the Slice preset, picked 2026-11-24
  phaseEnter: 'splash', phaseExit: 'pop', phaseLens: 0.3, phaseGlow: 0, phaseGhost: 0, phaseSlice: 1,
  phaseChime: false, phaseChimeVol: 0.5, phaseHaptic: false,
  // performance and comfort
  renderScale: 2,                              // draw at most this many pixels per point (iPhones are 3)
  flashCap: 0.12, flashGap: 0.25,              // no screen flash brighter than this, none closer together than this (s)
  // a living background
  patternDrift: 7, driftAngle: 215,            // hex floor slowly scrolls (points / s, degrees)
  hueDrift: 0, hueDriftTime: 14,               // floor tint cycles through the level's colours
  arrivalTint: 0,                              // floor leans toward an arriving hazard's colour
  beatPulse: 0,                                // floor pattern brightens on the beat
  gridGroove: 1,                               // floor lines lift on 1, 2, &3, 4 in a level (0 = off)
  sectionShift: 0,                             // every N bars the floor's tint moves to the next colour (0 = off)
  layers: 0, layerShape: 'hex', layerOpacity: 0.05, layerSpeed: 1, layerSize: 1,   // Geometry Dash-style depth layers
  edgeStyle: 'none', edgeAmt: 0.25,           // 'none' | 'glow' | 'beat' | 'bars'
};
/* EACH COLOUR ROW'S FLOOR (the lab's Row backgrounds). A row's entry is all of
   these keys; bg.js PM.rowBg puts them on LOOK when a level of that row starts. */
PM.BG_KEYS = ['pattern', 'patternSize', 'patternOpacity', 'patternWidth', 'patternDrift', 'driftAngle', 'rowTint',
  'bgColor', 'bgGradient', 'vignette', 'layers', 'layerShape', 'layerOpacity', 'layerSpeed', 'layerSize'];
PM.LOOK.rowTint = 0;             // desktop has no row wash (was 0.03)
PM.LOOK.rowBgOn = true;
// what each row changes from the floor you've tuned; the lab fills a row in whole once you edit it (picked 2026-11-24)
PM.LOOK.rowBg = {
  2: { pattern: 'bricks', patternSize: 64, patternDrift: 7 },   // offset bricks (plaid wasn't liked; big hexes were too close to 6)
  3: { pattern: 'tri', patternSize: 64, patternDrift: 7 },
  4: { pattern: 'grid', patternSize: 32, patternDrift: 7 },
  5: { pattern: 'cairo', patternSize: 62, patternDrift: 7 },   // pentagons, as desktop: each row's shape counts its colours (was diamonds, 46)
  6: { pattern: 'hex', patternDrift: 7 },   // every row drifts slowly, on a light diagonal (driftAngle)
};
// the code's values, before any on-device tuning
PM.LOOK_DEFAULTS = JSON.parse(JSON.stringify(PM.LOOK));
// one-off: saved stick spots get the same nudge as the defaults (donut toward the corner, move stick away)
try {
  if (!localStorage.getItem('prismM.nudge1')) {
    const D = { stickInsetX: 10, stickInsetY: 8, colorInsetX: -12, colorInsetY: -8 };
    for (const key of ['prismM.lookOverride', 'prismM.labLook']) {
      const o = JSON.parse(localStorage.getItem(key) || 'null'); if (!o) continue;
      for (const k in D) if (k in o) o[k] = Math.max(0, o[k] + D[k]);
      localStorage.setItem(key, JSON.stringify(o));
    }
    localStorage.setItem('prismM.nudge1', '1');
  }
  // and then: both controls mirrored, so saved spots give way to the defaults
  if (!localStorage.getItem('prismM.nudge2')) {
    for (const key of ['prismM.lookOverride', 'prismM.labLook']) {
      const o = JSON.parse(localStorage.getItem(key) || 'null'); if (!o) continue;
      for (const k of ['stickInsetX', 'stickInsetY', 'colorInsetX', 'colorInsetY', 'ctrlSize', 'donutR']) delete o[k];
      localStorage.setItem(key, JSON.stringify(o));
    }
    localStorage.setItem('prismM.nudge2', '1');
  }
} catch (e) {}
// one-off: the row floors were picked in code, so floors saved from the lab give way to them
try {
  if (!localStorage.getItem('prismM.nudge3')) {
    for (const key of ['prismM.lookOverride', 'prismM.labLook']) {
      const o = JSON.parse(localStorage.getItem(key) || 'null'); if (!o) continue;
      for (const k of ['rowBg', 'rowBgOn'].concat(PM.BG_KEYS)) delete o[k];
      localStorage.setItem(key, JSON.stringify(o));
    }
    localStorage.setItem('prismM.nudge3', '1');
  }
} catch (e) {}
// one-off: the cube's values moved into draw.js (1 = as tuned), so glass dials saved from the lab give way
try {
  if (!localStorage.getItem('prismM.nudge4')) {
    for (const key of ['prismM.lookOverride', 'prismM.labLook']) {
      const o = JSON.parse(localStorage.getItem(key) || 'null'); if (!o) continue;
      delete o.glassAmt; delete o.glassTilt; localStorage.setItem(key, JSON.stringify(o));
    }
    localStorage.setItem('prismM.nudge4', '1');
  }
} catch (e) {}
// one-off: the swap now matches desktop, so swap settings saved from the lab give way
try {
  if (!localStorage.getItem('prismM.nudge5')) {
    const SWAP = ['swapFx', 'swapBend', 'bendAmt', 'colorSplit', 'rippleReach', 'rippleTime', 'rippleLight', 'swapGridPulse', 'swapRingOn', 'swapBurst',
      'swapBurstShape', 'swapShatter', 'swapScreenFlash', 'cubeSwap', 'cubeSwapAmt', 'cubeSwapTime'];
    for (const key of ['prismM.lookOverride', 'prismM.labLook']) {
      const o = JSON.parse(localStorage.getItem(key) || 'null'); if (!o) continue;
      for (const k of SWAP) delete o[k]; localStorage.setItem(key, JSON.stringify(o));
    }
    localStorage.setItem('prismM.nudge5', '1');
  }
} catch (e) {}
// one-off: the floor now matches desktop, so floor tones saved from the lab give way
try {
  if (!localStorage.getItem('prismM.nudge6')) {
    for (const key of ['prismM.lookOverride', 'prismM.labLook']) {
      const o = JSON.parse(localStorage.getItem(key) || 'null'); if (!o) continue;
      for (const k of ['bgTint', 'vignette', 'grain', 'rowBg'].concat(PM.BG_KEYS)) delete o[k]; localStorage.setItem(key, JSON.stringify(o));
    }
    localStorage.setItem('prismM.nudge6', '1');
  }
} catch (e) {}
// one-off: the stick and donut back where the code puts them (moved by accident in the lab, 2026-11-25)
try {
  if (!localStorage.getItem('prismM.nudge7')) {
    for (const key of ['prismM.lookOverride', 'prismM.labLook']) {
      const o = JSON.parse(localStorage.getItem(key) || 'null'); if (!o) continue;
      for (const k of ['stickInsetX', 'stickInsetY', 'colorInsetX', 'colorInsetY', 'ctrlSize', 'donutR', 'donutHole']) delete o[k];
      localStorage.setItem(key, JSON.stringify(o));
    }
    localStorage.setItem('prismM.nudge7', '1');
  }
  // 2026-11-26: the title goes to floating glass and row 5 to pentagons; a saved title background or row floor would hide them
  if (!localStorage.getItem('prismM.nudge8')) {
    for (const key of ['prismM.lookOverride', 'prismM.labLook']) {
      const o = JSON.parse(localStorage.getItem(key) || 'null'); if (!o) continue;
      for (const k of ['titleBg', 'titleGlass', 'rowBg']) delete o[k];
      localStorage.setItem(key, JSON.stringify(o));
    }
    localStorage.setItem('prismM.nudge8', '1');
  }
  if (!localStorage.getItem('prismM.nudge9')) {   // 2026-11-26: the floor stops sliding against the cube; a saved parallax would keep it
    for (const key of ['prismM.lookOverride', 'prismM.labLook']) {
      const o = JSON.parse(localStorage.getItem(key) || 'null'); if (!o) continue;
      delete o.parallax; localStorage.setItem(key, JSON.stringify(o));
    }
    localStorage.setItem('prismM.nudge9', '1');
  }
} catch (e) {}
// tuning saved from the Piece Lab on this device ("Use in game")
try { Object.assign(PM.LOOK, JSON.parse(localStorage.getItem('prismM.lookOverride') || '{}')); } catch (e) {}

/* FEEL — the control lab's dual-stick setup, plus the fix for the icy stop. */
PM.FEEL = {
  maxSpeed: 430,        // world units / s (desktop Player.maxSpeed)
  accel: 20,            // desktop's start-up rate
  decel: 40,            // desktop is 13; that's the glide. 40 ≈ stops in a few frames
  stickR: 60,           // movement stick throw, points
  dead: 0.12,           // dead zone, fraction of throw
  colorPick: 0.4,       // colour stick: how far to push before it picks
  hitScale: 0.8,        // desktop phone hit radius (TUNE.hit)
};
