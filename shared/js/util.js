'use strict';
/* ============================================================================
   Prism Phase — util.js   maths, easing, color, drawing helpers
   ========================================================================== */

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
function lerp(a, b, t) { return a + (b - a) * t; }
function invLerp(a, b, v) { return b === a ? 0 : (v - a) / (b - a); }
function remap(v, a, b, c, d) { return lerp(c, d, clamp01(invLerp(a, b, v))); }
function smoothstep(e0, e1, x) { const t = clamp01((x - e0) / (e1 - e0)); return t * t * (3 - 2 * t); }
function sign(v) { return v < 0 ? -1 : v > 0 ? 1 : 0; }
/* frame-rate independent smoothing */
function damp(a, b, lambda, dt) { return b + (a - b) * Math.exp(-lambda * dt); }
function shortAngle(a, b) { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; }
function dampAngle(a, b, lambda, dt) { return a + shortAngle(a, b) * (1 - Math.exp(-lambda * dt)); }

const Ease = {
  inQuad: t => t * t,
  outQuad: t => t * (2 - t),
  inOutQuad: t => t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t,
  inCubic: t => t * t * t,
  outCubic: t => 1 - Math.pow(1 - t, 3),
  inOutCubic: t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2,
  outQuart: t => 1 - Math.pow(1 - t, 4),
  outQuint: t => 1 - Math.pow(1 - t, 5),
  inQuint: t => t * t * t * t * t,
  outExpo: t => t >= 1 ? 1 : 1 - Math.pow(2, -10 * t),
  outBack: (t, s = 1.9) => 1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2),
  outElastic: t => {
    if (t <= 0) return 0; if (t >= 1) return 1;
    return Math.pow(2, -9 * t) * Math.sin((t * 10 - 0.75) * 2.2) + 1;
  },
  pulse: t => Math.sin(clamp01(t) * Math.PI),
};

function rand(a = 1, b) { if (b === undefined) { b = a; a = 0; } return a + Math.random() * (b - a); }
function randInt(a, b) { return Math.floor(rand(a, b + 1)); }
function pick(arr) { return arr[(Math.random() * arr.length) | 0]; }
function chance(p) { return Math.random() < p; }
function randSign() { return Math.random() < 0.5 ? -1 : 1; }

function len(x, y) { return Math.hypot(x, y); }
function dist(ax, ay, bx, by) { return Math.hypot(bx - ax, by - ay); }
function dist2(ax, ay, bx, by) { const dx = bx - ax, dy = by - ay; return dx * dx + dy * dy; }

/* ---------------------------------------------------------------- colors */
/* Six, in rainbow order. Clean and readable — deliberately not neon. */
const HUES = [
  { name: 'RED', h: 354, s: 62, l: 60 },
  { name: 'ORANGE', h: 26, s: 66, l: 58 },
  { name: 'YELLOW', h: 48, s: 66, l: 58 },
  { name: 'GREEN', h: 142, s: 46, l: 52 },
  { name: 'BLUE', h: 206, s: 58, l: 58 },
  { name: 'PURPLE', h: 278, s: 44, l: 62 },
];
const NCOL = HUES.length;
/* A hazard in WHITE is answered by no colour: it kills whatever you wear.
   A prototype, only in levels that ask for color -1. */
const WHITE = -1;
const WHITE_HUE = { name: 'WHITE', h: 0, s: 0, l: 88 };
const hueAt = (i) => i === WHITE ? WHITE_HUE : HUES[((i % NCOL) + NCOL) % NCOL];

function col(i, lMul, a) {
  const c = hueAt(i);
  const L = c.l * (lMul === undefined ? 1 : lMul);
  return a === undefined
    ? 'hsl(' + c.h + ',' + c.s + '%,' + L.toFixed(1) + '%)'
    : 'hsla(' + c.h + ',' + c.s + '%,' + L.toFixed(1) + '%,' + a + ')';
}
function colS(i, sMul, lMul, a) {
  const c = hueAt(i);
  return 'hsla(' + c.h + ',' + (c.s * sMul).toFixed(1) + '%,' + (c.l * lMul).toFixed(1) + '%,' + a + ')';
}
function hueOf(i) { return hueAt(i).h; }

/* HOW MUCH GLOW EACH HUE IS ALLOWED.

   The same alpha is not the same light. Measured as relative luminance, the
   palette's glow colour runs from 0.15 at purple to 0.44 at green — green
   is the brightest of the six, above even yellow, because the eye weights
   that channel over seven times blue. So a halo judged while wearing red is
   a lamp while wearing green, and the number that fixes it is not a smaller
   alpha everywhere; it is a smaller alpha THERE.

   One multiplier per hue, green's set so its glow lands on the palette's
   median rather than at the top of it. Yellow is the next one up if this
   ever comes round again. The player and the orbs use it; hazards do not,
   because a hazard is supposed to shout. */
const GLOW_GAIN = [1, 1, 1, 0.58, 1, 1];
function glowGain(i) { return i === WHITE ? 1 : GLOW_GAIN[((i % NCOL) + NCOL) % NCOL]; }

/* Early levels hand out fewer colors. The sets are picked so the small ones
   stay as far apart as possible — red and green before red and orange —
   because two neighbouring hues is a miserable first lesson. */
const COLOR_SETS = {
  2: [0, 3],                 // red, green
  3: [0, 3, 4],              // red, green, blue
  4: [0, 2, 3, 4],           // + yellow
  5: [0, 2, 3, 4, 5],        // + purple
  6: [0, 1, 2, 3, 4, 5],     // everything
};
function colorSet(n) { return COLOR_SETS[clamp(Math.round(n) || 6, 2, 6)]; }

/* COLOR PATTERNS (Settings 'colorPatterns'): every color also has its own
   texture, so nothing rests on hue alone. Drawn in the color's light shade
   over its own fill. The pattern's direction is fixed to the screen and only
   slides with the object — stripes that turned with a wall would make
   horizontal and diagonal the same thing. */
function patternsOn() { return typeof Settings !== 'undefined' && !!Settings.get('colorPatterns'); }
const _patTiles = {};
function _patTile(ci, cell) {
  const key = ci + ':' + Math.round(cell);
  if (_patTiles[key]) return _patTiles[key];
  const k = ci === WHITE ? -1 : ((ci % NCOL) + NCOL) % NCOL;
  const T = Math.max(4, Math.round(k === 1 || k === 3 ? cell * 2 : cell));
  const c = document.createElement('canvas');
  c.width = c.height = T;
  const x = c.getContext('2d'), u = T / (k === 1 || k === 3 ? 2 : 1);
  x.fillStyle = x.strokeStyle = 'rgba(255,255,255,1)';
  x.lineCap = 'butt';
  const dot = (px, py, r) => { x.beginPath(); x.arc(px, py, r, 0, TAU); x.fill(); };
  const plus = (px, py, r) => { x.fillRect(px - r, py - r * 0.3, r * 2, r * 0.6); x.fillRect(px - r * 0.3, py - r, r * 0.6, r * 2); };
  const diamond = (px, py, r) => { x.beginPath(); x.moveTo(px, py - r); x.lineTo(px + r, py); x.lineTo(px, py + r); x.lineTo(px - r, py); x.fill(); };
  if (k === 0) {            // red: diagonal stripes
    x.lineWidth = T * 0.3;
    x.beginPath();
    for (const o of [-T, 0, T]) { x.moveTo(o, T); x.lineTo(o + T, 0); }
    x.stroke();
  } else if (k === 1) {     // orange: diamonds and dots
    diamond(u * 0.5, u * 0.5, u * 0.3); diamond(u * 1.5, u * 1.5, u * 0.3);
    dot(u * 1.5, u * 0.5, u * 0.14); dot(u * 0.5, u * 1.5, u * 0.14);
  } else if (k === 2) {     // yellow: horizontal stripes
    x.fillRect(0, T * 0.35, T, T * 0.3);
  } else if (k === 3) {     // green: plus signs, staggered
    plus(u * 0.5, u * 0.5, u * 0.3); plus(u * 1.5, u * 1.5, u * 0.3);
  } else if (k === 4) {     // blue: vertical stripes
    x.fillRect(T * 0.35, 0, T * 0.3, T);
  } else if (k === 5) {     // purple: a fine dot grid
    dot(T * 0.5, T * 0.5, T * 0.17);
  } else {                  // white: small X's
    x.lineWidth = T * 0.14;
    x.beginPath(); x.moveTo(T * 0.3, T * 0.3); x.lineTo(T * 0.7, T * 0.7); x.moveTo(T * 0.7, T * 0.3); x.lineTo(T * 0.3, T * 0.7); x.stroke();
  }
  // tint to the color's light shade
  x.globalCompositeOperation = 'source-in';
  x.fillStyle = col(ci, 1.45, 1);
  x.fillRect(0, 0, T, T);
  return (_patTiles[key] = c);
}
const _patCache = new Map();
/* fill the current path with ci's pattern; (ox, oy) is where it is pinned,
   in the current transform, so passing an object's position carries it along */
function fillPattern(ctx, ci, cell, ox, oy, a) {
  const key = ci + ':' + Math.round(cell);
  let p = _patCache.get(key);
  if (!p) { p = ctx.createPattern(_patTile(ci, cell), 'repeat'); _patCache.set(key, p); }
  if (p.setTransform) p.setTransform(new DOMMatrix([1, 0, 0, 1, ox || 0, oy || 0]));
  ctx.save();
  ctx.globalAlpha *= a === undefined ? 1 : a;
  ctx.fillStyle = p;
  ctx.fill();
  ctx.restore();
}
/* a pattern disc, for small things (orb core, gunner, bloom seed) */
function patternDisc(ctx, ci, x, y, r, a) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = col(ci, 0.8, 0.9 * (a === undefined ? 1 : a)); ctx.fill();
  fillPattern(ctx, ci, Math.max(4, r * 0.7), x, y, a);
}

/* the stick angle -> which wedge of however many are in play. Slot 0 is up. */
function angleToSlot(ang, n) {
  const a = ((ang + Math.PI / 2) % TAU + TAU) % TAU;
  return Math.round(a / (TAU / n)) % n;
}
function slotToAngle(slot, n) { return slot * (TAU / n) - Math.PI / 2; }

/* nearest available color, by hue, so a level can never ask for one the
   player has no way to select */
function nearestInSet(ci, set) {
  if (set.indexOf(ci) >= 0) return ci;
  const want = HUES[((ci % NCOL) + NCOL) % NCOL].h;
  let best = set[0], bd = 1e9;
  for (const k of set) {
    const d = Math.abs(((HUES[k].h - want) % 360 + 540) % 360 - 180);
    if (d < bd) { bd = d; best = k; }
  }
  return best;
}

/* --------------------------------------------------------------- drawing */
function roundRectPath(ctx, x, y, w, h, r) {
  r = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function polyPath(ctx, x, y, r, sides, rot) {
  ctx.beginPath();
  for (let i = 0; i < sides; i++) {
    const a = rot + i / sides * TAU;
    const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

/* A regular polygon with rounded corners — polyPath with the edges softened
   the way roundRectPath softens a rectangle. Each corner becomes an arc
   between the midpoints of the two edges that meet there. */
/* The pad buttons a color may be bound to, by standard-mapping index, and
   what to call each one. 6 and 7 are the analog triggers — see the note in
   InputManager about why they need their value read rather than trusting
   `pressed`. */
/* The two type stacks, for anything drawn onto a canvas. The CSS has them
   as custom properties; canvas cannot read those, and three files had each
   written their own slightly different monospace list. */
const MONO_FONT = 'ui-monospace, "SF Mono", Menlo, monospace';
const DISPLAY_FONT = 'ui-rounded, "SF Pro Rounded", "Segoe UI Variable Display", ' +
  '"Avenir Next", Nunito, system-ui, sans-serif';

const PAD_BUTTON_LABELS = {
  0: 'A', 1: 'B', 2: 'X', 3: 'Y',
  4: 'LB', 5: 'RB', 6: 'LT', 7: 'RT',
};
const PAD_BINDABLE = [0, 1, 2, 3, 4, 5, 6, 7];
/* The same positions named the way each maker prints them. Steam Input can
   make any pad report itself as an Xbox one, in which case Xbox it is. */
const PAD_LABEL_SETS = {
  xbox: PAD_BUTTON_LABELS,
  ps: { 0: '\u2715', 1: '\u25cb', 2: '\u25a1', 3: '\u25b3', 4: 'L1', 5: 'R1', 6: 'L2', 7: 'R2' },
  nintendo: { 0: 'B', 1: 'A', 2: 'Y', 3: 'X', 4: 'L', 5: 'R', 6: 'ZL', 7: 'ZR' },
};
let PAD_FAMILY = 'xbox';           // set by the input from the pad in use
/* WHO MADE THE PAD, by its USB vendor id — the way SDL does it — and only by
   name when the browser gives no id. Names overlap: an Xbox pad on a Mac is
   "Xbox Wireless Controller" and a PS4 pad is plain "Wireless Controller".
   Chromium (and so Electron) writes "Vendor: 045e Product: 0b13", Firefox
   "045e-0b13-Name", Safari only the name. 28de is Steam Input's virtual pad,
   which presents itself as an Xbox one. */
const PAD_VENDORS = { '045e': 'xbox', '28de': 'xbox', '054c': 'ps', '057e': 'nintendo' };
function padVendorOf(id) {
  const m = /vendor:\s*([0-9a-f]{4})/i.exec(id || '') || /^([0-9a-f]{1,4})-[0-9a-f]{1,4}-/i.exec(id || '');
  return m ? m[1].toLowerCase().padStart(4, '0') : null;
}
function padFamilyOf(id) {
  const v = padVendorOf(id);
  if (v && PAD_VENDORS[v]) return PAD_VENDORS[v];
  /* an unknown vendor (an 8BitDo, a Hori, a Safari name) falls back on the name */
  const s = (id || '').toLowerCase();
  if (/xbox|xinput/.test(s)) return 'xbox';
  if (/dualsense|dualshock|playstation|ps[345]|^wireless controller/.test(s)) return 'ps';
  if (/nintendo|pro controller|joy-con|switch/.test(s)) return 'nintendo';
  return 'xbox';
}
function padButtonName(i) { return (PAD_LABEL_SETS[PAD_FAMILY] || PAD_BUTTON_LABELS)[i] || ('B' + i); }
/* A button's name on a canvas. The PlayStation shapes are drawn rather than
   typed, since no font draws them the same. Uses the current fillStyle. */
function drawPadLabel(ctx, txt, x, y, size) {
  const r = size * 0.36;
  ctx.save();
  ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = Math.max(1.5, size * 0.13);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.beginPath();
  if (txt === '\u2715') { ctx.moveTo(x - r, y - r); ctx.lineTo(x + r, y + r); ctx.moveTo(x + r, y - r); ctx.lineTo(x - r, y + r); }
  else if (txt === '\u25cb') ctx.arc(x, y, r * 1.05, 0, Math.PI * 2);
  else if (txt === '\u25a1') ctx.rect(x - r * 0.9, y - r * 0.9, r * 1.8, r * 1.8);
  else if (txt === '\u25b3') { ctx.moveTo(x, y - r * 1.05); ctx.lineTo(x + r * 1.1, y + r * 0.8); ctx.lineTo(x - r * 1.1, y + r * 0.8); ctx.closePath(); }
  else { ctx.restore(); ctx.fillText(txt, x, y); return; }
  ctx.stroke();
  ctx.restore();
}

/* A shoulder is a pair, not two controls. Nobody reaching for "the left
   one" is choosing between LB and LT — the trigger is just the bumper
   further down, and which of them a finger lands on is barely a decision.
   So a color bound to one answers to the other, unless that other has been
   given a color of its own, in which case the player has clearly made the
   distinction on purpose and it is theirs to keep. */
const PAD_TWIN = { 4: 6, 6: 4, 5: 7, 7: 5 };
/* the right trigger (RT / R2 / ZR): the dash, so not the right bumper's twin while there is one */
const DASH_BUTTON = 7;

/* Where each button sits on a controller, for anything that draws one.
   Position rather than letter, because the letters move between pads and
   the positions do not — the bottom button is the bottom button whether it
   says A or B on it. */
const PAD_SLOT = {
  0: 'pa', 1: 'pb', 2: 'px', 3: 'py',
  4: 'plb', 5: 'prb', 6: 'plt', 7: 'prt',
};

/* Keys a color can't have: moving, menus, restart, and the OS's own. */
const KEY_RESERVED = new Set(['Escape', 'Tab', 'Backspace', 'Enter', 'NumpadEnter',
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'KeyR', 'KeyM', 'Backquote', 'MetaLeft', 'MetaRight', 'CapsLock', 'ContextMenu',
  'F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9', 'F10', 'F11', 'F12']);
function keyBindable(code) { return typeof code === 'string' && !!code && !KEY_RESERVED.has(code); }

const KEY_LABELS = {
  Space: 'SPACE', ShiftLeft: 'SHIFT', ShiftRight: 'SHIFT', ControlLeft: 'CTRL', ControlRight: 'CTRL',
  AltLeft: 'ALT', AltRight: 'ALT', Semicolon: ';', Quote: "'", Comma: ',', Period: '.',
  Slash: '/', Backslash: '\\', BracketLeft: '[', BracketRight: ']', Minus: '-', Equal: '=',
};
/* What's printed on the key under the player's fingers. The layout map
   turns KeyQ into A on an AZERTY board; it arrives late, so until it does
   the QWERTY name stands in. */
let _keyLayout = null;
try {
  if (navigator.keyboard && navigator.keyboard.getLayoutMap) {
    navigator.keyboard.getLayoutMap().then(m => { _keyLayout = m; }).catch(() => {});
  }
} catch (e) { /* no layout map: QWERTY names */ }
function keyName(code) {
  if (KEY_LABELS[code]) return KEY_LABELS[code];
  const k = _keyLayout && /^(Key|Digit)/.test(code) && _keyLayout.get(code);
  if (k) return k.toUpperCase();
  return code.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'NUM').toUpperCase().slice(0, 6);
}
/* order caps the way they sit on a board, so 1 2 3 reads left to right */
const KEY_ORDER = '1234567890QWERTYUIOPASDFGHJKLZXCVBNM';
function keyRank(code) {
  const i = KEY_ORDER.indexOf(code.replace(/^(Key|Digit)/, ''));
  return /^(Key|Digit)/.test(code) && i >= 0 ? i : 100 + code.charCodeAt(0);
}

/* A level card, as opposed to a button. The two answer the pointer with
   different sounds — the cards are glass and the buttons are not — and both
   the mouse and the controller need to agree on which is which, so the test
   lives in one place. */
function isGlassy(el) {
  if (!el || !el.classList) return false;
  /* artbtn is the title screen's Start / Options / Quit, which are drawn as
     cut gems rather than as buttons — so they want the glass voice too, and
     the first sound the game makes matches what it looks like. */
  for (const c of ['ltile', 'gcard', 'lvl', 'artbtn']) if (el.classList.contains(c)) return true;
  return false;
}

function roundPolyPath(ctx, x, y, r, sides, rot, round) {
  const px = [], py = [];
  for (let i = 0; i < sides; i++) {
    const a = rot + i / sides * TAU;
    px.push(x + Math.cos(a) * r);
    py.push(y + Math.sin(a) * r);
  }
  ctx.beginPath();
  ctx.moveTo((px[sides - 1] + px[0]) / 2, (py[sides - 1] + py[0]) / 2);
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    ctx.arcTo(px[i], py[i], (px[i] + px[j]) / 2, (py[i] + py[j]) / 2, round);
  }
  ctx.closePath();
}

/* cached radial gradients, built at the origin and translated into place */
function glowGrad(ctx, r, h, s, l, a) {
  const cache = ctx.__g || (ctx.__g = new Map());
  const key = (r | 0) + '|' + (h | 0) + '|' + (s | 0) + '|' + (l | 0) + '|' + ((a * 50) | 0);
  let g = cache.get(key);
  if (!g) {
    g = ctx.createRadialGradient(0, 0, 0, 0, 0, Math.max(0.5, r));
    g.addColorStop(0, 'hsla(' + h + ',' + s + '%,' + l + '%,' + a + ')');
    g.addColorStop(0.45, 'hsla(' + h + ',' + s + '%,' + (l * 0.8) + '%,' + (a * 0.32) + ')');
    g.addColorStop(1, 'hsla(' + h + ',' + s + '%,' + (l * 0.7) + '%,0)');
    if (cache.size > 500) cache.clear();
    cache.set(key, g);
  }
  return g;
}
function softGlow(ctx, x, y, r, h, s, l, a) {
  if (r <= 0 || a <= 0.003) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = glowGrad(ctx, r, h, s, l, a);
  ctx.fillRect(-r, -r, r * 2, r * 2);
  ctx.restore();
}

function pad2(n) { n = Math.max(0, Math.round(n)); return n < 10 ? '0' + n : '' + n; }

/* --------------------------------------------------------------- storage */
/* Every persisted thing in the game goes through here and nowhere else.

   In a browser that means localStorage, which is fine but not dependable:
   it is per-origin (an itch.io embed is a different origin from the page and
   may be partitioned or blocked outright), a privacy sweep erases it, and
   the browser may evict it under disk pressure.

   A desktop build hands us `window.PRISM_STORE` instead, backed by a single
   JSON file on disk. That matters for Steam: Auto-Cloud syncs file globs,
   and Chromium keeps localStorage in a LevelDB directory that cannot be
   safely synced piecemeal — a half-copied LevelDB is a corrupt one. A plain
   file is the thing Steam can actually carry between machines.

   Keeping the seam here means the port is a swap, not a rewrite. */

/* everything the game remembers, in one list, so a save can be moved whole */
/* Add to this the moment a new key is introduced. It is only the manual
   export/import path — the desktop build writes its whole cache to one file
   and Steam carries that file whole — but a key missing here restores as
   nothing, silently, on the one path a player uses when they are already
   worried about losing a save. */
const SAVE_KEYS = [
  'prism.progress2',   // per-level best %, cleared, stars
  'prism.levels2',     // levels the player built themselves
  'prism.bests',       // endless best, per color count
  'prism.best',        // the single endless best that predates it
  'prism.settings',    // volumes, screen shake, buttons
  'prism.achievements', // which were earned, and when
  'prism.config',      // feature switches
  'prism.saveVersion', // which one-time save upgrades have run (LevelStore.upgradeSave)
];

const Store = (function () {
  const host = (typeof window !== 'undefined') && window.PRISM_STORE;
  if (host && typeof host.get === 'function') return host;
  return {
    name: 'localStorage',
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } },
    remove(k) { try { localStorage.removeItem(k); } catch (e) { } },
  };
})();

function storageGet(k, d) {
  let v;
  try { v = Store.get(k); } catch (e) { return d; }
  if (v === null || v === undefined) return d;
  try { return JSON.parse(v); } catch (e) { return d; }
}
function storageSet(k, v) {
  try { return Store.set(k, JSON.stringify(v)); } catch (e) { return false; }
}

/* Ask the browser to treat our data as worth keeping rather than as cache it
   may drop. Best-effort and silent — no browser is obliged to agree. */
function requestPersistentStorage() {
  try {
    if (navigator.storage && navigator.storage.persist) return navigator.storage.persist();
  } catch (e) { }
  return Promise.resolve(false);
}

/* A fetch that came back with the file. The iOS app serves its own files
   with status 0 rather than 200, so `ok` alone called every one of them a
   failure — which is why the phone had no sound effects at all. */
function fetchedOk(r) { return r.ok || (r.status === 0 && r.type !== 'opaque'); }

/* a phone or tablet: no hover means no mouse. ?phone previews it on a desktop */
const PHONE = typeof window !== 'undefined' && (!!(window.matchMedia &&
  matchMedia('(hover: none)').matches) || /[?&]phone\b/.test(location.search));

/* The wheel: equal wedges, the first color straight up, then clockwise in
   hue order (AC is the level's colorSet). The phone once pinned each color
   to its own direction, which left the wedges uneven on fewer than six. */
function wheelAngle(k, AC) { return slotToAngle(k, AC.length); }
function wheelSpan(k, AC) {
  const n = AC.length, a = wheelAngle(k, AC);
  return [a - Math.PI / n, a + Math.PI / n];
}
/* which wedge a direction lands in */
function wheelPick(ang, AC) {
  let best = 0, off = Infinity;
  for (let k = 0; k < AC.length; k++) {
    const d = wheelAngle(k, AC) - ang, o = Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));
    if (o < off) { off = o; best = k; }
  }
  return best;
}
