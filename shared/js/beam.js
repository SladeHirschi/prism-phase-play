'use strict';
/* ============================================================================
   Prism Phase — beam.js   spokes of color turning round a hub

   An experiment, kept in this one file so it can be scrapped whole: delete
   this file and its <script> tag in index.html. Everything it needs from the
   rest of the game it gets by wrapping — HAZ_SPEC, LevelRunner.fire,
   levelDuration and a handful of Editor methods — and the only thing it
   asked of the editor is the generic `inspect` hook on a field.

   A beam event is a hub at (x, y) with `beams` spokes evenly round it. It
   warns at its starting angle for `warn`, then turns for `dur` seconds.

   `spin` is how fast it turns: a list of [seconds since it went live,
   degrees per second] keys, positive clockwise. Speed runs in a straight
   line from one key to the next and holds after the last, so
       [[0, 60], [1.5, 240], [2.5, 0], [3, -240], [5, -360]]
   speeds up, slows to a stop, turns round and speeds up the other way. Two
   keys at the same time are an instant change.

   Spokes take the level's colors in turn from `color` (colors: 'level'), or
   all wear `color` ('one'). Like everything else, wearing a spoke's color
   lets you through it.
   ========================================================================== */

const BEAM_FORGIVE = 0.8;      // of Player.r, as waves use — a spoke is a wall too
const BEAM_CORE = 26;          // px, the turret's radius; spokes fire from its rim
const BEAM_POP_IN = 0.25;      // the turret landing, at the start of its warning
const BEAM_SHOOT = 0.16;       // spokes firing out to full reach
const BEAM_RETRACT = 0.22;     // pulled back in after `dur`, harmless
const BEAM_POP_OUT = 0.2;      // then the turret goes
const BEAM_FADE = BEAM_RETRACT + BEAM_POP_OUT;   // all of it after `dur`
const BEAM_HATCH = 26;         // px between hatch lines, as a wave has
const BEAM_FLOW = 220;         // px/s the hatching streams outward

/* degrees turned after T seconds live: the integral of the speed keys */
function beamTurn(keys, T) {
  if (!keys || !keys.length || T <= 0) return 0;
  let a = 0, pt = 0, ps = keys[0][1];
  for (const [kt, ks] of keys) {
    if (kt <= pt) { ps = ks; continue; }
    if (T <= kt) {
      const s = ps + (ks - ps) * (T - pt) / (kt - pt);
      return a + (ps + s) * 0.5 * (T - pt);
    }
    a += (ps + ks) * 0.5 * (kt - pt);
    pt = kt; ps = ks;
  }
  return a + ps * (T - pt);
}

function beamKeys(e) {
  const k = Array.isArray(e.spin) ? e.spin : BEAM_SPIN_DEF;
  return k.filter(p => Array.isArray(p) && isFinite(p[0]) && isFinite(p[1]))
    .map(p => [+p[0], +p[1]]).sort((a, b) => a[0] - b[0]);
}

function beamColors(e, nColors) {
  const n = Math.max(1, Math.round(e.beams) || 1);
  if (e.colors === 'one') return new Array(n).fill(e.color);
  const set = colorSet(nColors);
  const i0 = Math.max(0, set.indexOf(e.color));
  return Array.from({ length: n }, (_, i) => set[(i0 + i) % set.length]);
}

/* ---------------------------------------------------------------- hazard -- */
/* A turret at the hub, which is how it reads as alive rather than as lines:
   it pops in, its warning grows out of the barrels to show where they will
   fire, the spokes shoot out and turn, then pull back in and the turret goes.
   Only the full turn is lethal — shooting out counts, pulling in does not. */
/* its sounds: a warning as it is fired, and a hum while it turns (mixed
   quiet in the DAW, -31 LUFS, so it plays near unity) */
const BEAM_SFX = {
  warn: { url: 'custom_sounds/beam_warn_1_eq.wav', gain: 0.08, send: 0.3 },   // hiss above 7k cut, kept subtle
  loop: { url: 'custom_sounds/beam_2_loop_8.wav', gain: 0.9, send: 0.3, loop: true },
  // the warning reversed (quiet tail trimmed) and 1.5x faster at the same pitch, so it swells as the spokes pull in; hiss cut
  retract: { url: 'custom_sounds/beam_warn_1_rev_eq.wav', gain: 0.08, send: 0.3 },
};
function beamLoadSounds(g) {
  const a = g.audio;
  if (!a || !a.ctx || typeof a.sfx !== 'object') return false;   // not silentAudio's stand-in
  for (const k in BEAM_SFX) {
    if (!a.sfx['beam_' + k]) { a.sfx['beam_' + k] = new Sample(a, BEAM_SFX[k]); a.sfx['beam_' + k].load(); }
  }
  return true;
}
/* boss fights only: an ordinary level's beam keeps the plain warning blip */
function beamSound(g, k) {
  if (!(g.level && g.level._boss) || !beamLoadSounds(g) || !g.audio.live) return null;
  const s = g.audio.sfx['beam_' + k];
  return s ? s.play() || null : null;
}

class Beam extends Hazard {
  constructor(cols, x, y, width, reach, inner, ang, keys, dur, tele) {
    super(cols[0], tele);
    this.cols = cols;
    this.x = x; this.y = y;
    this.w = width * pieceSize(); this.reach = reach;
    this.r0 = Math.max(inner, BEAM_CORE);   // spokes start at the turret's rim
    this.len = this.r0;                     // how far out they reach right now
    this.a0 = ang; this.ang = ang; this.prev = ang;
    this.keys = keys;
    this.dur = dur;
  }
  onLive(g) {
    this.hum = beamSound(g, 'loop');
    for (let i = 0; i < this.cols.length; i++) {
      const s = this._spoke(i, this.a0);
      g.fx.burst(this.x + Math.cos(s) * this.r0, this.y + Math.sin(s) * this.r0, 6,
        { ci: this.cols[i], speed: 260, life: 0.3, size: 4, shape: 'spark' });
    }
    g.fx.ring(this.x, this.y, { r0: this.r0, r1: 110, life: 0.3, white: 1, width: 4, alpha: 0.7 });
  }
  live(dt, g) {
    this.prev = this.ang;
    this.ang = this.a0 + beamTurn(this.keys, Math.min(this.t, this.dur)) * DEG;
    const out = this.t < BEAM_SHOOT ? beamEase(this.t / BEAM_SHOOT)
      : 1 - clamp01((this.t - this.dur) / BEAM_RETRACT);
    this.len = this.r0 + (this.reach - this.r0) * out;
    if (this.hum && this.t > this.dur) { this.hum.stop(BEAM_RETRACT); this.hum = null; }
    if (!this.pulled && this.t > this.dur) { this.pulled = true; beamSound(g, 'retract'); }
    if (this.t > this.dur + BEAM_FADE) {
      this.dead = true;
      g.fx.ring(this.x, this.y, { r0: 6, r1: 80, life: 0.3, ci: this.ci, width: 3, alpha: 0.7 });
      g.fx.burst(this.x, this.y, 10, { ci: this.ci, speed: 220, life: 0.35, size: 4, shape: 'spark' });
    }
  }
  _spoke(i, a) { return a + i / this.cols.length * TAU; }

  /* Swept, not sampled: at the walls a fast spin moves further in one frame
     than the cube is wide, so a spoke counts as having passed through every
     angle between last frame's and this one's. */
  _touch(px, py, pr, skip) {
    const dx = px - this.x, dy = py - this.y, r = Math.hypot(dx, dy);
    if (r > this.len + pr || r < this.r0 - pr) return false;
    const phi = Math.atan2(dy, dx), reach = this.w * 0.5 + pr * BEAM_FORGIVE;
    const sweep = this.ang - this.prev;
    for (let i = 0; i < this.cols.length; i++) {
      if (skip !== undefined && this.cols[i] === skip) continue;
      let d = phi - this._spoke(i, this.prev);
      d = ((d % TAU) + TAU + Math.PI) % TAU - Math.PI;     // -π..π
      const lo = Math.min(0, sweep), hi = Math.max(0, sweep);
      const off = d >= lo && d <= hi ? 0 : Math.min(Math.abs(d - lo), Math.abs(d - hi));
      if (off < Math.PI / 2 && r * Math.sin(off) < reach) return true;
    }
    return false;
  }
  hits(px, py, pr) {
    const wear = this._wear; this._wear = undefined;
    if (this.state !== 'live' || this.t > this.dur) return false;
    return this._touch(px, py, pr, wear);
  }
  /* A spoke is only a door in its own color, so being safe depends on where
     you are. Asked without a position (the orb check in game.js asks first
     and tests the spot after), it remembers the color for that hits(). */
  safeFor(P, g) {
    if (P.x === undefined) { this._wear = P.colorIndex; return false; }
    return !this._touch(P.x, P.y, P.r || 0, P.colorIndex);
  }

  _path(ctx, i, a, w, len) {
    const s = this._spoke(i, a);
    ctx.save();
    ctx.translate(this.x, this.y); ctx.rotate(s);
    ctx.beginPath(); ctx.rect(this.r0, -w * 0.5, Math.max(0, len - this.r0), w);
    ctx.restore();
  }

  /* A wave's warning, laid along each spoke and growing out of its barrel
     once the turret has landed: a faint hollow band with both walls dashed
     and marching, the leading one heavier, and arrows marching off it the
     way the spoke will first turn. */
  drawTele(ctx, g) {
    const k = clamp01(this.t / this.tele);
    const a = 0.22 + 0.2 * Math.abs(Math.sin(k * Math.PI * 4));
    const first = this.keys.find(p => p[1] !== 0);
    const dir = first && first[1] < 0 ? -1 : 1;     // +y in a spoke's frame is clockwise
    const grow = beamEase(clamp01((this.t - BEAM_POP_IN * 0.6) / Math.max(0.1, this.tele * 0.5)));
    const h = this.w * 0.5, x0 = this.r0, x1 = this.r0 + (this.reach - this.r0) * grow;
    ctx.save();
    if (x1 > x0 + 2) for (let i = 0; i < this.cols.length; i++) {
      const c = this.cols[i];
      this._path(ctx, i, this.a0, this.w, x1);
      ctx.fillStyle = col(c, 1, a * 0.22); ctx.fill();
      ctx.save();
      ctx.translate(this.x, this.y); ctx.rotate(this._spoke(i, this.a0));
      ctx.setLineDash([16, 12]);
      ctx.lineDashOffset = -this.t * 60;
      ctx.strokeStyle = col(c, 1.25, 0.5 + 0.35 * k);
      ctx.lineWidth = 2.5 * VIEW_WEIGHT;
      ctx.beginPath(); ctx.moveTo(x0, -h * dir); ctx.lineTo(x1, -h * dir); ctx.stroke();
      ctx.strokeStyle = col(c, 1.25, 0.55 + 0.4 * k);
      ctx.lineWidth = 3.5 * VIEW_WEIGHT;
      ctx.beginPath(); ctx.moveTo(x0, h * dir); ctx.lineTo(x1, h * dir); ctx.stroke();
      ctx.setLineDash([]);
      const run = 48;
      for (let x = x0 + 90; x <= x1; x += 120) {
        for (let j = 0; j < 2; j++) {
          const p = (((this.t * 1.6 + x * 0.01) + j * 0.5) % 1 + 1) % 1;
          const oy = (h + 10 + p * run) * dir;
          ctx.fillStyle = col(c, 1.25, (0.5 + 0.4 * k) * Math.sin(p * Math.PI));
          ctx.beginPath();
          ctx.moveTo(x, oy + 14 * dir); ctx.lineTo(x - 9, oy); ctx.lineTo(x + 9, oy);
          ctx.closePath(); ctx.fill();
        }
      }
      ctx.restore();
    }
    /* it charges as the warning runs out */
    const pop = beamBack(clamp01(this.t / BEAM_POP_IN));
    this._core(ctx, this.a0, pop, k * (0.6 + 0.4 * Math.sin(this.t * 22)));
    ctx.restore();
  }

  /* the spoke nearest (px, py) that is not `wear`, for the death effect */
  nearestSpoke(px, py, wear) {
    const phi = Math.atan2(py - this.y, px - this.x);
    let best = 0, bd = Infinity;
    for (let i = 0; i < this.cols.length; i++) {
      if (this.cols[i] === wear && this.cols.some(c => c !== wear)) continue;
      const d = Math.abs(((phi - this._spoke(i, this.ang)) % TAU + TAU + Math.PI) % TAU - Math.PI);
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }
  draw(ctx, g) {
    const gone = this.t - this.dur - BEAM_RETRACT;
    if (gone > 0) { this._core(ctx, this.ang, 1 - clamp01(gone / BEAM_POP_OUT), 0); return; }
    /* the hatching leans back against the turn, so a reverse reads at a glance */
    const spin = this.keys.length ? beamSpeedAt(this.keys, Math.min(this.t, this.dur)) : 0;
    const lean = spin < 0 ? -1 : 1;
    const flow = (this.t * BEAM_FLOW) % BEAM_HATCH;
    const flash = 1 - clamp01(this.t / 0.15);       // the shot itself, white for a moment
    ctx.save();
    for (let i = 0; i < this.cols.length; i++) {
      const c = this.cols[i];
      const safe = g.player.colorIndex === c || g.player.invuln > 0;
      this._path(ctx, i, this.ang, this.w, this.len);
      ctx.fillStyle = col(c, 1, safe ? 0.14 : 0.5); ctx.fill();
      ctx.strokeStyle = col(c, 1.3, safe ? 0.32 : 0.95);
      ctx.lineWidth = 3 * VIEW_WEIGHT; ctx.stroke();
      if (flash > 0) { ctx.fillStyle = 'rgba(246,248,252,' + (0.7 * flash).toFixed(3) + ')'; ctx.fill(); }
      // color pattern in place of the hatch, pinned to the turret
      if (patternsOn()) { fillPattern(ctx, c, 22 * VIEW_WEIGHT, this.x, this.y, safe ? 0.25 : 0.7); continue; }
      /* hatching like a wave's, streaming out from the barrel */
      ctx.save();
      ctx.clip();
      ctx.translate(this.x, this.y); ctx.rotate(this._spoke(i, this.ang));
      ctx.strokeStyle = col(c, 1.3, safe ? 0.1 : 0.38);
      ctx.lineWidth = 2.5 * VIEW_WEIGHT;
      ctx.beginPath();
      const h = this.w * 0.5;
      for (let x = this.r0 - BEAM_HATCH * 2 + flow; x < this.len; x += BEAM_HATCH) {
        ctx.moveTo(x, -h * lean); ctx.lineTo(x + h, h * lean);
      }
      ctx.stroke();
      ctx.restore();
    }
    this._core(ctx, this.ang, 1, 0.5 + 0.5 * flash);
    ctx.restore();
  }

  /* the turret: a dark body with a white rim, a barrel per spoke in its
     color, and a light in the middle that `charge` brightens */
  _core(ctx, ang, s, charge) {
    if (s <= 0.01 || this.noCore) return;     // noCore: something else is the turret (js/bosses.js)
    const R = BEAM_CORE * s;
    for (let i = 0; i < this.cols.length; i++) {
      ctx.save();
      ctx.translate(this.x, this.y); ctx.rotate(this._spoke(i, ang));
      ctx.fillStyle = col(this.cols[i], 1.2, 0.95);
      ctx.fillRect(R * 0.4, -this.w * 0.36 * s, R * 0.75, this.w * 0.72 * s);
      ctx.restore();
    }
    ctx.beginPath(); ctx.arc(this.x, this.y, R * 0.82, 0, TAU);
    ctx.fillStyle = 'rgba(14,16,20,.95)'; ctx.fill();
    ctx.strokeStyle = 'rgba(246,248,252,.9)'; ctx.lineWidth = 3 * VIEW_WEIGHT; ctx.stroke();
    ctx.fillStyle = 'rgba(246,248,252,' + (0.3 + 0.6 * clamp01(charge)).toFixed(3) + ')';
    polyPath(ctx, this.x, this.y, R * 0.38, 6, ang); ctx.fill();
  }
}

function beamEase(k) { return 1 - (1 - k) * (1 - k); }
/* overshoots a little and settles, for the turret landing */
function beamBack(k) { const c = 1.7; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); }

/* ------------------------------------------------------------------ spec -- */
const BEAM_SPIN_DEF = [[0, 60], [1.5, 240], [2.5, 0], [3, -240], [5, -360]];

HAZ_SPEC.beam = {
  label: 'Beam', drag: 'from-point',
  speedRange: [0, 1],          // the editor's place() asks; a beam has no speed
  fields: {
    color: { def: 0, type: 'color' },
    colors: { def: 'level', type: 'enum', values: ['level', 'one'] },
    x: { def: 0.5, type: 'unit' },
    y: { def: 0.5, type: 'unit' },
    beams: { def: 3, type: 'int', min: 1, max: 12 },
    angle: { def: 0, type: 'norm', min: 0, max: 360 },
    width: { def: 0.04, type: 'norm', min: 0.008, max: 0.15 },
    reach: { def: 1.2, type: 'norm', min: 0.1, max: 1.6 },
    inner: { def: 0, type: 'norm', min: 0, max: 0.3 },
    dur: { def: 6, type: 'sec', min: 0.5, max: 30 },
    spin: { def: BEAM_SPIN_DEF, type: 'keys', inspect: beamInspect },
    t: { def: 0, type: 'sec', min: -PREROLL_MAX, max: 3600 },
    warn: { def: 1.1, type: 'sec', min: 0.2, max: 6 },
  },
};
EVENT_SPEC.beam = HAZ_SPEC.beam;

/* ------------------------------------------------------------- the game -- */
(function () {
  const fire = LevelRunner.prototype.fire;
  LevelRunner.prototype.fire = function (e) {
    if (e.kind !== 'beam') return fire.call(this, e);
    const g = this.g;
    if (CONFIG.noHazards) return;
    g.pulseArena(e.color, 0.4);
    g.hazards.push(new Beam(beamColors(e, this.level.colors),
      this._x(e.x), this._y(e.y), this._n(e.width), this._n(e.reach), this._n(e.inner),
      (+e.angle || 0) * DEG, beamKeys(e), +e.dur || 0, Math.max(0.12, e.warn || 0.8)));
    if (!beamSound(g, 'warn')) g.audio.warn(e.color);
  };

  /* a beam lasts past its warning, so the level has to as well */
  const duration = levelDuration;
  levelDuration = function (L) {
    let d = duration(L);
    for (const e of L.events) {
      if (e.kind === 'beam') d = Math.max(d, +(e.t + (+e.warn || 0) + (+e.dur || 0) + BEAM_FADE + LEVEL_TAIL).toFixed(2));
    }
    return d;
  };
})();

/* ----------------------------------------------------------- the editor -- */
/* The spin keys in the inspector, as a block of its own under the fields:
   a graph of speed over the beam's life, then each key as a slider you can
   drag (and a box to type in), with the time it lands at for every key after
   the first. Edits replace the array, so the shared default is never written
   into. */
function beamInspect(ed, obj) {
  const host = ed.g.ui.edInspect;
  const box = document.createElement('div');
  box.style.cssText = 'display:flex;flex-direction:column;gap:6px;margin:8px 0 10px;width:100%;box-sizing:border-box';
  const head = document.createElement('div');
  head.style.cssText = 'font-size:11px;letter-spacing:.12em;opacity:.7';
  head.textContent = 'SPIN  ·  degrees per second, + is clockwise';
  box.appendChild(head);

  const cv = document.createElement('canvas');
  cv.width = 520; cv.height = 120;
  cv.style.cssText = 'width:100%;height:60px;background:rgba(255,255,255,.04);border-radius:4px';
  box.appendChild(cv);
  const graph = () => {
    const k = beamKeys(obj), c = cv.getContext('2d'), W = cv.width, H = cv.height;
    const end = Math.max(+obj.dur || 1, 0.5);
    const top = Math.max(60, ...k.map(p => Math.abs(p[1])));
    const X = t => t / end * W, Y = s => H / 2 - s / top * (H / 2 - 8);
    c.clearRect(0, 0, W, H);
    c.strokeStyle = 'rgba(238,241,246,.2)'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(0, H / 2); c.lineTo(W, H / 2); c.stroke();
    if (!k.length) return;
    c.strokeStyle = col(obj.color, 1.3, 1); c.lineWidth = 4;
    c.beginPath(); c.moveTo(0, Y(k[0][1]));
    for (const [t, s] of k) if (t <= end) c.lineTo(X(Math.max(0, t)), Y(s));
    c.lineTo(W, Y(beamSpeedAt(k, end))); c.stroke();
    c.fillStyle = '#fff';
    for (const [t, s] of k) if (t <= end) { c.beginPath(); c.arc(X(Math.max(0, t)), Y(s), 6, 0, TAU); c.fill(); }
  };

  const set = (next) => { obj.spin = next.sort((a, b) => a[0] - b[0]); ed.dirty = true; graph(); };
  const rebuild = () => { ed._for = null; ed.refreshInspector(); };
  const num = (v, step, w, onChange) => {
    const n = document.createElement('input');
    n.type = 'number'; n.className = 'ednum'; n.step = step; n.value = v;
    n.style.cssText = 'width:' + w + 'px;flex:none';
    n.addEventListener('change', () => { if (isFinite(parseFloat(n.value))) onChange(parseFloat(n.value)); });
    n.addEventListener('keydown', (e) => { if (e.key === 'Enter') n.blur(); e.stopPropagation(); });
    return n;
  };
  const line = () => {
    const r = document.createElement('div');
    r.style.cssText = 'display:flex;gap:6px;align-items:center;font-size:11px;white-space:nowrap';
    return r;
  };

  const keys = beamKeys(obj);
  keys.forEach((p, i) => {
    const top = line();
    const label = document.createElement('span');
    label.style.cssText = 'opacity:.8;flex:1';
    label.textContent = i === 0 ? 'starts at' : 'then, at';
    top.appendChild(label);
    if (i > 0) {
      top.append(num(p[0], 0.05, 64, v => {
        const k = beamKeys(obj); k[i] = [Math.max(0, +v.toFixed(3)), k[i][1]]; set(k); rebuild();
      }), 's');
      const del = document.createElement('button');
      del.className = 'edbtn'; del.textContent = '×';
      del.style.cssText = 'padding:0 8px;min-width:0;flex:none';
      del.addEventListener('click', () => { const k = beamKeys(obj); k.splice(i, 1); set(k); rebuild(); });
      top.appendChild(del);
    }
    box.appendChild(top);

    const bot = line();
    const sl = document.createElement('input');
    sl.type = 'range'; sl.min = -360; sl.max = 360; sl.step = 5; sl.value = p[1];
    sl.style.cssText = 'flex:1;min-width:0';
    const out = num(p[1], 5, 64, v => {
      const k = beamKeys(obj); k[i] = [k[i][0], +v.toFixed(1)]; sl.value = v; set(k);
    });
    sl.addEventListener('input', () => {
      const k = beamKeys(obj); k[i] = [k[i][0], +sl.value]; out.value = sl.value; set(k);
    });
    bot.append(sl, out, '°/s');
    box.appendChild(bot);
  });

  const add = document.createElement('button');
  add.className = 'edbtn';
  add.textContent = '+ change speed a beat later';
  add.addEventListener('click', () => {
    const k = beamKeys(obj), last = k[k.length - 1] || [0, 0];
    k.push([+(last[0] + ed.beatGrid().spb).toFixed(3), last[1]]);
    set(k); rebuild();
  });
  box.appendChild(add);
  const note = document.createElement('div');
  note.style.cssText = 'font-size:10px;opacity:.55;white-space:normal';
  note.textContent = 'Times are seconds after it fires (1 beat = ' + ed.beatGrid().spb.toFixed(3) +
    's). Speed slides from one to the next. 0 stops it; minus turns it back.';
  box.appendChild(note);
  graph();
  host.appendChild(box);
}

function beamSpeedAt(keys, T) {
  let ps = keys[0][1], pt = 0;
  for (const [kt, ks] of keys) {
    if (kt <= pt) { ps = ks; continue; }
    if (T <= kt) return ps + (ks - ps) * (T - pt) / (kt - pt);
    pt = kt; ps = ks;
  }
  return ps;
}

/* game.js and editor.js load after this file, so their hooks wait for them */
window.addEventListener('DOMContentLoaded', () => {
  if (typeof Game !== 'undefined') beamGameHooks();
  if (typeof Editor !== 'undefined') beamEditorHooks();
});

function beamGameHooks() {
  /* a beam cleared some other way (a death, the last orb, leaving the
     level, a pause) has its loop stopped here, since it gets no say */
  const update = Game.prototype.update;
  Game.prototype.update = function () {
    const out = update.apply(this, arguments);
    for (const h of this._hums || []) {
      if (h.hum && (h.dead || this.state !== 'play' || this.hazards.indexOf(h) < 0)) { h.hum.stop(0.15); h.hum = null; }
    }
    this._hums = this.hazards.filter(h => h instanceof Beam && h.hum);
    return out;
  };
  /* loaded as a boss fight starts, so its first beam is not silent */
  const startLevel = Game.prototype.startLevel;
  Game.prototype.startLevel = function (level) {
    if (level && level._boss) beamLoadSounds(this);
    return startLevel.apply(this, arguments);
  };

  /* A death by a beam breaks the spoke where it caught you, pieces thrown the
     way it was turning, and leaves the beam up. Game.shatter would treat it as
     a shard: burst at the hub and delete the whole thing. */
  const shatter = Game.prototype.shatter;
  Game.prototype.shatter = function (h) {
    if (!(h instanceof Beam)) return shatter.apply(this, arguments);
    if (h.dead) return;
    const P = this.player;
    const i = h.nearestSpoke(P.x, P.y, P.colorIndex), ci = h.cols[i];
    const s = h._spoke(i, h.ang), ux = Math.cos(s), uy = Math.sin(s);
    const turn = h.keys.length ? beamSpeedAt(h.keys, Math.min(h.t, h.dur)) : 0;
    const tx = -uy * (turn < 0 ? -1 : 1), ty = ux * (turn < 0 ? -1 : 1);
    const r = Math.hypot(P.x - h.x, P.y - h.y);
    for (let k = -9; k <= 9; k++) {
      const j = Math.abs(k) / 9, along = r + k * 30;
      if (along < h.r0 || along > h.len) continue;
      const kick = rand(70, 260) * (1 - j * 0.6);
      this.fx.spawn({
        x: h.x + ux * along + rand(-8, 8), y: h.y + uy * along + rand(-8, 8),
        vx: tx * kick + ux * rand(-60, 60), vy: ty * kick + uy * rand(-60, 60),
        drag: rand(1.4, 3), maxLife: rand(0.5, 1.4) * (1 - j * 0.35),
        size: rand(5, 12) * (1 - j * 0.45), size1: 0,
        ci, white: k % 5 === 0 ? 1 : 0, shape: 'square', vr: rand(-9, 9),
      });
    }
    this.fx.ring(P.x, P.y, { r0: 14, r1: 250, life: 0.55, ci, width: 5, alpha: 0.75 });
  };

  /* no spotlight on the hub (a wave gets none either), and its own words */
  const die = Game.prototype.die;
  Game.prototype.die = function (reason, silent, killer) {
    if (killer instanceof Beam) { this.deathFocus = null; reason = 'CAUGHT BY A BEAM'; }
    return die.call(this, reason, silent, killer);
  };
}

function beamEditorHooks() {
  const P = Editor.prototype;

  const activeAt = P.activeAt;
  P.activeAt = function (t) {
    const out = activeAt.call(this, t);
    for (const e of this.events) {
      if (e.kind === 'beam' && out.indexOf(e) < 0 &&
          t >= e.t - LOOKAHEAD && t <= e.t + (+e.warn || 0) + (+e.dur || 0) + BEAM_FADE) out.push(e);
    }
    return out;
  };

  const laneRows = P.laneRows;
  P.laneRows = function () { return laneRows.call(this).concat('beam'); };

  /* drawn where it is at the playhead, so scrubbing shows it turn */
  const drawHazard = P.drawHazard;
  P.drawHazard = function (ctx, h, selected) {
    if (h.kind !== 'beam') return drawHazard.call(this, ctx, h, selected);
    const A = ED_ARENA, x = A.x + h.x * A.w, y = A.y + h.y * A.h;
    const T = this.playhead - h.t - (+h.warn || 0);
    const ang = ((+h.angle || 0) + beamTurn(beamKeys(h), clamp(T, 0, +h.dur || 0))) * DEG;
    const cols = beamColors(h, this.level.colors), n = cols.length;
    const w = h.width * A.w, r0 = Math.max(BEAM_CORE, (+h.inner || 0) * A.w), r1 = h.reach * A.w;
    ctx.save();
    ctx.beginPath(); ctx.rect(A.x, A.y, A.w, A.h); ctx.clip();
    for (let i = 0; i < n; i++) {
      ctx.save();
      ctx.translate(x, y); ctx.rotate(ang + i / n * TAU);
      if (T < 0) {
        ctx.setLineDash([12, 10]);
        ctx.strokeStyle = col(cols[i], 1.3, 0.7); ctx.lineWidth = 2;
        ctx.strokeRect(r0, -w * 0.25, r1 - r0, w * 0.5);
      } else {
        ctx.fillStyle = col(cols[i], 1, 0.45); ctx.fillRect(r0, -w / 2, r1 - r0, w);
        ctx.strokeStyle = col(cols[i], 1.3, 0.95); ctx.lineWidth = 3; ctx.strokeRect(r0, -w / 2, r1 - r0, w);
      }
      ctx.restore();
    }
    ctx.restore();
    ctx.fillStyle = 'rgba(246,248,252,.9)';
    polyPath(ctx, x, y, 14, 6, ang); ctx.fill();
    this.label(ctx, x, y - 46, (+h.t).toFixed(2) + 's · ' + n + ' beams · ' + (+h.dur).toFixed(1) + 's', h.color);
    if (selected) {
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.setLineDash([9, 8]);
      ctx.beginPath(); ctx.arc(x, y, 54, 0, TAU); ctx.stroke();
      ctx.setLineDash([]);
    }
  };

  /* how long it turns, as a bar along its row in the lane */
  const drawStrip = P.drawStrip;
  P.drawStrip = function (ctx, W, H) {
    drawStrip.call(this, ctx, W, H);
    const dr = this.delayRect(W, H), y = this.laneRowY(dr, 'beam');
    ctx.save();
    ctx.beginPath(); ctx.rect(dr.x, dr.y, dr.w, dr.h); ctx.clip();
    for (const e of this.events) {
      if (e.kind !== 'beam') continue;
      const a = this.delayToX(e.t + (+e.warn || 0), dr), b = this.delayToX(e.t + (+e.warn || 0) + (+e.dur || 0), dr);
      ctx.fillStyle = col(e.color, 1.2, 0.35);
      ctx.fillRect(a, y - 2, Math.max(2, b - a), 4);
    }
    ctx.restore();
  };

  const place = P.place;
  P.place = function (type, wx, wy, vx, vy, free) {
    const h = place.call(this, type, wx, wy, vx, vy, free);
    if (type !== 'beam' || !h) return h;
    delete h.speed;
    h.spin = BEAM_SPIN_DEF.map(p => p.slice());
    /* a drag points its first spoke */
    if (len(vx, vy) > 6) h.angle = +(((this.snapAngle(Math.atan2(vy, vx) / DEG, free) % 360) + 360) % 360).toFixed(1);
    this._for = null; this.refreshInspector();
    return h;
  };

  const buildPalette = P.buildPalette;
  P.buildPalette = function () {
    buildPalette.apply(this, arguments);
    const after = this.toolBtns && this.toolBtns.gunner;
    if (!after) return;
    const b = document.createElement('button');
    b.className = 'edbtn';
    b.innerHTML = '<span>Beam</span><em>spokes turning round a hub — drag to point the first</em>';
    b.addEventListener('click', () => { this.tool = this.tool === 'beam' ? null : 'beam'; this.syncTools(); });
    after.insertAdjacentElement('afterend', b);
    this.toolBtns.beam = b;
  };

  const syncTools = P.syncTools;
  P.syncTools = function () {
    syncTools.call(this);
    if (this.tool === 'beam') {
      this.g.ui.edHint.textContent = 'Click or drag where the hub goes. Its spin keys are in the inspector.';
    }
  };
}
