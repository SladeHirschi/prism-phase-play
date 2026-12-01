'use strict';
/* ============================================================================
   Prism Phase — level.js   (format v3, one timeline)

   A level has TWO TRACKS, because two different things are being described.

     · EVENTS are the chart: hazards and stars at absolute times in seconds
       from the start of the level. One clock, running on its own, identical
       for every player. This is the thing you author.

     · ORBS are the chase: an ordered sequence with no times at all. The first
       appears when the level starts; each one after it appears when the
       previous is collected. Let one fade before you take it and the run ends.

   Keeping them apart is the point. Hazard timing must not depend on how fast
   somebody moves, or no two runs see the same level — that was the flaw in the
   old step format. Orb timing must depend on it, or a quick player is left
   standing in an empty arena waiting for the next one to be due.

   This replaces the v2 step model, where a hazard's delay was measured from
   the moment you collected the previous orb. That made the timeline depend on
   how fast the player moved, so no two runs saw the same level and nothing
   could be authored against the song. A v2 level still loads — it is migrated
   on the way in, see migrateV2.

   There is no tempo and no beat grid: times are plain seconds from the start
   of the level. The music is a backdrop, nothing is synced to it.

   PORTABILITY — this is engine-agnostic on purpose, because the real build is
   going to Godot. Nothing here names a class, a pixel or a frame:
     · time is SECONDS
     · positions are NORMALISED 0..1 of the arena
     · sizes and speeds are fractions of arena WIDTH (per second for speeds)
     · colors are indices into a palette carried in the file
     · angles are degrees, clockwise, 0 = +X
   ========================================================================== */

const LEVEL_FORMAT = 'prism.level';
const LEVEL_VERSION = 3;
/* A level runs as long as its last event needs, plus a little air. Nothing is
   capped at some arbitrary number of seconds any more. */
const LEVEL_TAIL = 2;
/* THE SHAPE OF THE WORLD, and it does not move.

   16:9, because four Steam players in five are on a 16:9 monitor — 1080p
   and 1440p alone are seventy-two percent of them — so this is the shape
   that fills the most screens exactly. 16:10 gets five percent of bar top
   and bottom, an ultrawide gets thirteen percent a side, and the floor
   carries on into both so neither reads as a letterbox.

   It is FIXED on purpose. The arena used to take the shape of whatever
   screen it was on, which filled every display and meant a 16:9 player had
   eleven percent more room to dodge in than a 4:3 one, with hazards moving
   faster to match. That is the thing competitive games letterbox to avoid,
   and while this one is single-player it still keeps a record per level —
   a best that means something different on different hardware is not a
   best.

   1280 wide rather than 1920: every hazard speed, radius and thickness in
   the game is a fraction of arena WIDTH, so keeping the width where it was
   leaves every one of those numbers untouched. Only the height moves, 800
   down to 720. */
const CANON = { w: 1280, h: 720 };

/* ---------------------------------------------------------------- tracks --
   Music is a backdrop only. Adding a song is a data change: drop the file in
   audio/ and add a row. */
/* `gain` evens out loudness between tracks, measured with ffmpeg's ebur128:
   every track is brought to -15 LUFS integrated. Re-measure on a new mix. */
const TRACKS = {
  'trailer_2': {
    id: 'trailer_2', title: 'Trailer Draft 2',
    src: 'audio/level_2_v3.ogg',
    /* levels ignore these — only the procedural arcade mode spawns on a beat */
    bpm: 130.0, offset: 0.4267,
    gain: 0.776,   // -12.8 LUFS, -2.2 dB
  },
  /* The two-colour row. One piece, no intro — it is written to come round
     on itself, 92.3077s, which is exactly 200 beats at 130. Measured at
     the loop point it steps up 1.5dB, near enough to hear nothing.

     Ogg Opus in the build, the WAV kept beside it as the master: thirteen
     megabytes down to nine hundred kilobytes. Not mp3 — that format pads
     every file with encoder delay and would put a gap in a loop that has
     none. Opus pads too, but it declares the padding in the header and the
     decoder drops it, so what comes out is sample-exact: 2257920 frames at
     44.1k in, 2457600 at 48k out, 51.2s both ways. Re-encode with
         ffmpeg -i audio/level_2_v3.wav -c:a libopus -b:a 128k audio/level_2_v3.ogg
     and check that duration again, because a tick at the loop point is the
     one artefact this game cannot hide. */
  'level_1': {
    id: 'level_1', title: 'Level 1',
    src: 'audio/level_2_v3_12.ogg',   // 51.200s, 32 bars at 150
    bpm: 150.0, offset: 0,
    gain: 0.776,   // -12.8 LUFS, -2.2 dB
  },
  /* Entries from here down are written by tools/wire-track.js
     (npm run track). */
  'level_5': {
    id: 'level_5', title: 'Level 5',
    src: 'audio/level_5_v5.ogg',   // 69.120s, 36 bars at 125
    bpm: 125.0, offset: 0,
    gain: 0.750,   // -12.5 LUFS, -2.5 dB
  },
  'level_4': {
    id: 'level_4', title: 'Level 4',
    src: 'audio/level_4_v2.ogg',   // 72.000s, 150.00 beats at 125 — not whole bars
    bpm: 125.0, offset: 0,
    /* re-encoded with a gentle compressor so the quiet opening, which is most
       of a boss fight, sits level with the other songs: -14.6 LUFS, peaks -0.8 */
    gain: 1.0,
  },
  /* THE MENUS.

     The level select's music, and only its — the title screen is silent on
     purpose, so the track arriving is part of walking into the grid rather
     than wallpaper that was already playing. See showTitle().

     One piece: the loop is written into the track, so no `intro` here. It
     was a two-file intro/body split for a while, which Music supports and
     which nothing else in the game uses — simpler is better when the whole
     job is "come round on itself cleanly".

     24.000000s, and checked for sample-exactness through the Opus encode:
     1058400 frames at 44.1k in, 1152000 at 48k out. It repeats a great many
     times while somebody picks a level, so a tick at its seam would be the
     most-heard defect in the game. Convert anything new — a wav will not
     loop without a gap, because only the decoded-buffer route schedules the
     join, and it is twenty times the size.

     bpm and offset are here because every track carries them; nothing on a
     menu spawns on a beat, so they are not used. */
  'title': {
    id: 'title', title: 'Title',
    src: 'audio/title_v4.ogg',
    bpm: 130.0, offset: 0,
    gain: 1.318,   // -17.4 LUFS, +2.4 dB (peaks -3.3 dBTP, so -0.9 after)
  },
  /* A track in two pieces would add `intro: 'audio/....wav'` here — it plays
     once at the top of a run and `src` repeats under it forever. Music
     still supports it; nothing uses it, because this one loops on itself. */
};
function getTrack(id) { return TRACKS[id] || TRACKS['trailer_2']; }

/* ---------------------------------------------------------------- rows --
   WHICH SONG A ROW PLAYS.

   The grid is five rows of five, one per colour count, and the plan is one
   track each — so the row picks the song rather than thirty levels each
   naming it. Add a level to a row and it arrives with the right music; swap
   a row's song and every level in it follows, without touching a level file.

   A level may still name its own track and that wins — but only if it names
   a track that EXISTS. Two ids do not count as a choice:

     · 'trailer_2', because blankLevel() stamps it on everything, so on a
       level it means "nobody chose" rather than "the trailer song, please".

     · anything no longer in TRACKS. A level keeps its own copy in the
       browser (LevelStore, which deliberately wins over the committed
       file), so a track picked while experimenting outlives the experiment
       and would quietly pin that level to music the game no longer has.
       Falling through to the row is the answer that stays correct. */
const TRACK_BY_COLORS = {
  2: 'level_1',
  3: 'level_5',
  4: 'level_1',
  5: 'level_1',
  6: 'level_1',
};

function trackFor(level) {
  const named = level && level.track;
  if (named && named !== 'trailer_2' && TRACKS[named]) return TRACKS[named];
  const row = level && TRACK_BY_COLORS[level.colors];
  return row ? getTrack(row) : TRACKS['trailer_2'];
}

/* ------------------------------------------------------------ hazard spec --
   The editor's inspector, the validator and the docs all read this table.
   `drag` says what a drag in the arena controls when you place one. */
/* How far before the song a hazard may appear, so one can land on bar 1's
   downbeat: the run counts in silently for that long (LevelRunner.reset). */
const PREROLL_MAX = 2;

const HAZ_SPEC = {
  wave: {
    label: 'Wave', drag: 'direction',
    speedRange: [0.08, 0.7],
    fields: {
      color: { def: 0, type: 'color' },
      angle: { def: 0, type: 'angle', min: 0, max: 360 },
      speed: { def: 0.26, type: 'norm', min: 0.06, max: 0.8 },
      thickness: { def: 0.11, type: 'norm', min: 0.03, max: 0.4 },
      t: { def: 0, type: 'sec', min: -PREROLL_MAX, max: 3600 },
      warn: { def: 1.1, type: 'sec', min: 0.2, max: 6 },
    },
  },
  /* Built and playable, in nothing yet — see Gunner in js/hazards.js. Drop
     one on a chart in the editor to try it. */
  gunner: {
    label: 'Gunner', drag: 'from-point',
    speedRange: [0.12, 1.1],
    fields: {
      color: { def: 0, type: 'color' },
      x: { def: 0.5, type: 'unit' },
      y: { def: 0.05, type: 'unit' },
      shots: { def: 5, type: 'int', min: 1, max: 24 },
      every: { def: 0.45, type: 'sec', min: 0.12, max: 3 },
      speed: { def: 0.38, type: 'norm', min: 0.08, max: 1.2 },
      radius: { def: 0.013, type: 'norm', min: 0.004, max: 0.05 },
      sides: { def: 3, type: 'int', min: 3, max: 8 },
      t: { def: 0, type: 'sec', min: -PREROLL_MAX, max: 3600 },
      warn: { def: 1.2, type: 'sec', min: 0.2, max: 6 },
    },
  },
  shard: {
    label: 'Shard', drag: 'from-point',
    speedRange: [0.12, 1.1],
    fields: {
      color: { def: 0, type: 'color' },
      x: { def: 0.5, type: 'unit' },
      y: { def: -0.06, type: 'unit' },
      angle: { def: 90, type: 'angle', min: 0, max: 360 },
      speed: { def: 0.36, type: 'norm', min: 0.08, max: 1.2 },
      radius: { def: 0.012, type: 'norm', min: 0.004, max: 0.05 },
      sides: { def: 3, type: 'int', min: 3, max: 8 },
      aim: { def: 'fixed', type: 'enum', values: ['fixed', 'player'] },
      t: { def: 0, type: 'sec', min: -PREROLL_MAX, max: 3600 },
      warn: { def: 0.8, type: 'sec', min: 0.2, max: 6 },
    },
  },
  bloom: {
    label: 'Bloom', drag: 'from-point',
    speedRange: [0.1, 0.6],
    fields: {
      color: { def: 0, type: 'color' },
      color2: { def: -1, type: 'color2' },
      x: { def: 0.5, type: 'unit' },
      y: { def: 0.5, type: 'unit' },
      speed: { def: 0.26, type: 'norm', min: 0.08, max: 0.7 },
      petals: { def: 9, type: 'int', min: 3, max: 18 },
      /* the shape of each petal, which used to be stuck at a square */
      sides: { def: 4, type: 'int', min: 3, max: 8 },
      spin: { def: 0, type: 'angle', min: 0, max: 360 },
      t: { def: 0, type: 'sec', min: -PREROLL_MAX, max: 3600 },
      warn: { def: 1.1, type: 'sec', min: 0.2, max: 6 },
    },
  },
};

/* The rainbow pickup. It accepts ANY color — that is the whole point of it,
   and why it is drawn as every color at once. Three per level, optional,
   short-lived, and deliberately placed away from the orb so that taking one
   is a real decision against the orb's own timer. */
const STAR_SPEC = {
  fields: {
    x: { def: 0.5, type: 'unit' },
    y: { def: 0.5, type: 'unit' },
    life: { def: 3.2, type: 'sec', min: 1.2, max: 10 },
    t: { def: 0, type: 'sec', min: 0, max: 3600 },
  },
};

const ORB_SPEC = {
  label: 'Orb',
  fields: {
    color: { def: 0, type: 'color' },
    x: { def: 0.5, type: 'unit' },
    y: { def: 0.5, type: 'unit' },
    /* Five, which is also the shortest column the grid asks for. It is the
       number a new orb gets when nothing says otherwise — in blankLevel, in
       the editor's Add orb, and in any level file that leaves it out.
       Levels that already store a lifetime keep it; fillFields only fills
       what is missing. */
    life: { def: 5, type: 'sec', min: 1.5, max: 30 },
    /* a breather after the previous orb is taken, before this one appears */
    gap: { def: 0, type: 'sec', min: 0, max: 8 },
  },
};

/* Every kind of thing that can sit on the timeline, by its `kind` field. */
/* what can sit on the timeline — orbs are not on it */
const EVENT_SPEC = Object.assign({ star: STAR_SPEC }, HAZ_SPEC);
function specFor(kind) { return EVENT_SPEC[kind] || null; }

/* -------------------------------------------------------------- defaults -- */
function blankLevel(id, name) {
  return {
    format: LEVEL_FORMAT, version: LEVEL_VERSION,
    id: id || 'untitled', name: name || 'UNTITLED', author: '',
    difficulty: 1, track: 'trailer_2',
    /* how many colors the player may switch between, 2..6 */
    colors: 6,
    arena: { w: CANON.w, h: CANON.h },
    palette: HUES.map(h => h.name),
    /* one orb, so a new level is immediately playable */
    orbs: [{ color: 0, x: 0.5, y: 0.5, life: 5, gap: 0 }],
    events: [],
  };
}

function fillFields(spec, raw) {
  const out = {};
  for (const k in spec.fields) out[k] = raw && raw[k] !== undefined ? raw[k] : spec.fields[k].def;
  return out;
}

/* ------------------------------------------------------------- migration --
   v2 measured a hazard's delay from the moment its step began, and a step
   began when the player collected the previous orb — a time nothing in the
   file knows. So the conversion has to pick a pace.

   It uses a nominal time to fetch one orb. Not the orb's `life`, which is how
   long it would wait at worst — using that pushes the chart so far out that a
   player chaining orbs quickly finishes the level before the first hazard
   arrives. NOMINAL_GRAB is roughly how long taking an orb actually takes, so
   a converted chart lands about where it used to relative to the run.

   It is still a guess. Converted levels want retiming by hand, which is now
   possible, because the chart has a real clock.                            */
const NOMINAL_GRAB = 2.5;
function migrateV2(raw) {
  const orbs = [], events = [];
  let clock = 0;
  for (const st of (raw.steps || [])) {
    const orb = Object.assign({}, st && st.orb);
    delete orb.t;
    orbs.push(orb);
    for (const h of ((st && st.hazards) || [])) {
      const e = Object.assign({}, h);
      e.kind = e.type || e.kind;
      delete e.type;
      e.t = +(clock + (+h.delay || 0)).toFixed(3);
      delete e.delay;
      events.push(e);
    }
    if (st && st.star) {
      const e = Object.assign({ kind: 'star' }, st.star);
      e.t = +(clock + (+st.star.delay || 0)).toFixed(3);
      delete e.delay;
      events.push(e);
    }
    clock += NOMINAL_GRAB;
  }
  return { orbs, events };
}

/* An early v3 draft put orbs on the timeline as events. Lift them back out,
   keeping the order their times gave them. */
function splitOrbEvents(list) {
  const orbs = [], events = [];
  for (const e of list) {
    if ((e.kind || e.type) === 'orb') orbs.push(Object.assign({}, e));
    else events.push(e);
  }
  orbs.sort((a, b) => (+a.t || 0) - (+b.t || 0));
  for (const o of orbs) delete o.t;
  return { orbs, events };
}

function normaliseLevel(raw) {
  const L = Object.assign(blankLevel(), raw || {});
  L.arena = Object.assign({ w: CANON.w, h: CANON.h }, raw && raw.arena);
  L.palette = (raw && raw.palette) || HUES.map(h => h.name);
  L.colors = clamp(Math.round(L.colors) || 6, 2, 6);
  L.version = LEVEL_VERSION;

  let orbsSrc = raw && raw.orbs;
  let eventsSrc = (raw && raw.events) || [];
  if (!orbsSrc) {
    if (raw && Array.isArray(raw.steps)) ({ orbs: orbsSrc, events: eventsSrc } = migrateV2(raw));
    else ({ orbs: orbsSrc, events: eventsSrc } = splitOrbEvents(eventsSrc));
  }
  delete L.steps;

  /* Every color in the level is pulled into the set the player actually
     has. Otherwise a restricted level could demand a color nobody can
     select, which is simply unwinnable. */
  const SET = colorSet(L.colors);
  const fix = (c) => nearestInSet(c, SET);

  L.orbs = (orbsSrc || []).map((o) => {
    const e = fillFields(ORB_SPEC, o);
    e.color = fix(e.color);
    return e;
  });
  if (!L.orbs.length) L.orbs = blankLevel().orbs;

  L.events = (eventsSrc || []).map((e) => {
    const kind = e.kind || e.type;
    const spec = specFor(kind);
    if (!spec) return null;
    const o = fillFields(spec, e);
    o.kind = kind;
    o.t = Math.max(kind === 'star' ? 0 : -PREROLL_MAX, +o.t || 0);
    if (o.color !== undefined && o.color !== WHITE) o.color = fix(o.color);   // white is no colour, so nothing to pull into the set
    if (o.color2 !== undefined && o.color2 >= 0) o.color2 = fix(o.color2);
    return o;
  }).filter(Boolean).sort((a, b) => a.t - b.t);
  return L;
}

/* how long the chart runs — orbs are not on the clock, so they do not count */
function levelDuration(L) {
  let last = 0;
  for (const e of L.events) {
    const end = e.t + (e.kind === 'star' ? (+e.life || 0) : (+e.warn || 0));
    if (end > last) last = end;
  }
  return +(last + LEVEL_TAIL).toFixed(2);
}

function orbCount(L) { return (L.orbs || []).length; }

/* ------------------------------------------------------- the memorable bit --
   WHERE A LEVEL SOUNDS LIKE ITSELF.

   A card that previews from zero previews the quietest three seconds it has:
   the opening is where a chart is still introducing itself, and across
   twenty levels the openings are the part that most resemble each other. So
   the preview starts where the level is most itself instead.

   Density alone picks the busiest moment, which is usually the finale and
   usually a wall. What makes a stretch recognisable is variety — a wave
   crossing under a bloom opening while shards come in — so kinds and colours
   count for more per unit than another event of something already there.

   Returned in seconds, and it only has to be decided once per level. */
const IDENTITY_WIN = 3.0;
function identityStart(L) {
  if (L._idStart !== undefined) return L._idStart;
  const ev = L.events || [];
  let best = 0, bestScore = -1;
  if (ev.length) {
    const end = ev[ev.length - 1].t;
    for (let t = 0; t <= Math.max(0, end - IDENTITY_WIN); t += 0.25) {
      let n = 0; const kinds = {}, cols = {};
      for (const e of ev) {
        if (e.t < t || e.t >= t + IDENTITY_WIN) continue;
        n++; kinds[e.kind] = 1; cols[e.color] = 1;
      }
      if (!n) continue;
      const score = n + Object.keys(kinds).length * 3 + Object.keys(cols).length * 2;
      if (score > bestScore) { bestScore = score; best = t; }
    }
  }
  /* a beat of lead-in, so the first thing you see is a hazard arriving
     rather than one already on top of the player */
  best = Math.max(0, best - 0.6);
  Object.defineProperty(L, '_idStart', { value: best, enumerable: false, configurable: true });
  return best;
}

/* ==========================================================================
   THE GRID — the shape of the game as a matrix.

   A row per color count and a column per size, so the level select reads as
   a ladder: across a row the runs get longer, down the rows there are more
   colors to hold in your head. Five of each.

   Nothing registers a level into a slot by hand. Its place is read off the
   level itself — colors for the row, orb count for the column — so a level
   built in the editor files itself the moment it exists, and retitling one
   never moves it. A level whose size is not one of these falls back to the
   "LEVEL n" in its name, and failing that it is shown as unfiled rather
   than dropped.
   ========================================================================== */
const GRID_COLORS = [2, 3, 4, 5, 6];
const GRID_SIZES = [5, 10, 15, 30, 50];

/* which column a level belongs in, or -1.

   THE NAME WINS, and it did not used to. Believing the orb count first
   meant a level called LEVEL 2 that you had only put five orbs into so far
   was filed as LEVEL 1, where it collided with the real LEVEL 1 and fell
   out of the grid entirely — a half-built level going missing at exactly
   the point you are still building it. The number in the name is a thing
   you typed on purpose; the orb count halfway through an edit is not. */
function gridColumn(L) {
  /* A SQUARE THE NAME NO LONGER SAYS.

     Both rules below read the level: its name, then its size. That works
     while levels are called LEVEL 4, and stops the moment one is called
     something — a level with a name of its own says nothing about where it
     belongs, and falls back to its orb count, which is only right when the
     chart happens to be exactly the length of its column.

     So a level may carry the square itself. `slot` is 1-5 and wins over
     both, which keeps the promise the name rule was making: the thing that
     decides where a level sits is a thing you set on purpose, and renaming
     it never moves it. Set by tools/name-levels.js; absent on everything
     still called LEVEL n, which needs no help. */
  const s = +L.slot;
  if (s >= 1 && s <= GRID_SIZES.length) return s - 1;

  const m = /\bLEVEL\s+(\d+)\b/i.exec(L.name || '');
  if (m) {
    const i = +m[1] - 1;
    if (i >= 0 && i < GRID_SIZES.length) return i;
  }
  /* nothing in the name: fall back to the size it actually is */
  return GRID_SIZES.indexOf(orbCount(L));
}

/* Why a level is not in the grid, in the fewest words that let you fix it.
   Empty when it is filed. */
function gridMiss(L) {
  if (!L) return '';
  if (GRID_COLORS.indexOf(+L.colors) < 0) return 'colour count is ' + L.colors;
  if (gridColumn(L) < 0) {
    /* the commonest way to miss: a number the grid does not have. Saying
       "nothing says which column" to someone who clearly said LEVEL 6 is
       not an answer, it is a shrug. */
    const m = /\bLEVEL\s+(\d+)\b/i.exec(L.name || '');
    if (m) {
      return 'there is no LEVEL ' + m[1] + ' \u2014 the grid is ' +
        GRID_SIZES.length + ' wide, LEVEL 1 to ' + GRID_SIZES.length;
    }
    return 'nothing says which column \u2014 name it LEVEL 1-' + GRID_SIZES.length +
      ', give it ' + GRID_SIZES.join('/') + ' orbs, or set slot';
  }
  return 'another level is already in that square';
}

/* The name a level in a given square should have, so the grid and the
   editor agree on it without anybody typing it twice. */
function gridName(colors, col) { return colors + ' COLORS LEVEL ' + (col + 1); }

/* { row, col } into the grid, or null when it fits nowhere */
/* how many coins a level actually has in it, so a card only shows pips for
   a level that has some to find */
function coinCount(L) {
  const ev = (L && L.events) || [];
  return ev.reduce((n, e) => n + ((e.kind || e.type) === 'star' ? 1 : 0), 0);
}

function gridSlot(L) {
  const row = GRID_COLORS.indexOf(+L.colors);
  const col = gridColumn(L);
  return (row >= 0 && col >= 0) ? { row, col } : null;
}

function validateLevel(raw) {
  const errs = [];
  if (!raw || typeof raw !== 'object') return { ok: false, errors: ['not an object'] };
  if (raw.format !== LEVEL_FORMAT) errs.push('format must be "' + LEVEL_FORMAT + '"');
  if (+raw.version > LEVEL_VERSION) errs.push('made by a newer version (' + raw.version + ')');
  /* v2 files are still accepted — they are migrated on load */
  if (Array.isArray(raw.steps) && !Array.isArray(raw.events)) {
    raw.steps.forEach((st, i) => {
      if (!st || typeof st !== 'object') { errs.push('step ' + (i + 1) + ': not an object'); return; }
      (st.hazards || []).forEach((h, j) => {
        if (!HAZ_SPEC[h.type]) errs.push('step ' + (i + 1) + ' hazard ' + (j + 1) + ': unknown type "' + h.type + '"');
      });
    });
  } else if (!Array.isArray(raw.events)) {
    errs.push('events must be an array');
  } else {
    raw.events.forEach((e, i) => {
      const kind = e && (e.kind || e.type);
      /* An early v3 draft put orbs on the timeline. Still readable: they are
         lifted back out into the orb run on load. */
      if (kind === 'orb') return;
      if (!specFor(kind)) errs.push('event ' + (i + 1) + ': unknown kind "' + kind + '"');
      else if (!isFinite(+e.t)) errs.push('event ' + (i + 1) + ': t must be a number');
    });
    /* Orbs live in their own track now. Accept either that, or the draft that
       kept them among the events — this check used to look only at `events`,
       which failed every current level and quietly broke Paste code. */
    const inOrbs = Array.isArray(raw.orbs) && raw.orbs.length;
    const inEvents = raw.events.some(e => (e.kind || e.type) === 'orb');
    if (!inOrbs && !inEvents) errs.push('a level needs at least one orb');
    if (Array.isArray(raw.orbs)) {
      raw.orbs.forEach((o, i) => {
        if (!o || typeof o !== 'object') errs.push('orb ' + (i + 1) + ': not an object');
      });
    }
  }
  return { ok: errs.length === 0, errors: errs };
}

/* ---------------------------------------------------------------- store -- */
const LevelStore = {
  KEY_LEVELS: 'prism.levels2',
  KEY_PROGRESS: 'prism.progress2',

  allCustom() {
    const raw = storageGet(this.KEY_LEVELS, []);
    return Array.isArray(raw) ? raw.map(normaliseLevel) : [];
  },
  /* Bumped by anything that changes a level. Whatever has drawn a picture
     of one and kept it can hang the revision off its cache key and stop
     worrying about when to throw it away — see levelThumb. */
  rev: 0,

  save(level) {
    const list = storageGet(this.KEY_LEVELS, []);
    const i = list.findIndex(l => l.id === level.id);
    if (i >= 0) list[i] = level; else list.push(level);
    storageSet(this.KEY_LEVELS, list);
    this.rev++;
    return level;
  },
  remove(id) {
    storageSet(this.KEY_LEVELS, storageGet(this.KEY_LEVELS, []).filter(l => l.id !== id));
    this.rev++;
  },

  progress() { return storageGet(this.KEY_PROGRESS, {}); },

  /* ONE-TIME SAVE UPGRADES, run at boot. The marker is the line in time:
     everything in the save before it was earned under the old rules, and
     nothing after it is ever touched. Keep these forever — a player can skip
     any number of updates. */
  KEY_SAVEV: 'prism.saveVersion',
  upgradeSave() {
    if ((storageGet(this.KEY_SAVEV, 0) | 0) >= 1) return;
    /* v1, lives: before them a hit ended the run, so every clear in an older
       save was a no-hit clear, and a mastered one was a prism run too */
    const all = this.progress();
    let changed = false;
    for (const id in all) {
      const p = all[id];
      if (!p || !p.cleared) continue;
      if (!p.oneHit) { p.oneHit = true; changed = true; }
      if (p.mastered && !p.prism) { p.prism = true; changed = true; }
    }
    if (changed) storageSet(this.KEY_PROGRESS, all);
    storageSet(this.KEY_SAVEV, 1);
  },
  /* Throw away every clear, best, mastery and attempt. Levels themselves are
     untouched — this wipes what you did, not what you built. */
  wipeProgress() { storageSet(this.KEY_PROGRESS, {}); },
  progressFor(id) {
    const p = this.progress()[id] || {};
    return {
      best: p.best || 0, cleared: !!p.cleared, attempts: p.attempts || 0,
      stars: Array.isArray(p.stars) ? p.stars : [false, false, false],
      /* cleared under each set of conditions, kept apart so a soft clear
         never overwrites a hard one */
      clearedNoDash: !!p.clearedNoDash,
      clearedChart: !!p.clearedChart,     // orbs off: survived the chart
      /* either kind of finish: what the grid fills and the tree opens on */
      finished: !!(p.cleared || p.clearedChart),
      sTier: !!p.sTier,                   // orbs on AND dash off
      /* Mastered: cleared taking every orb in its last light, and never
         reaching for the escape. Not a rank — a mark on the card. */
      mastered: !!p.mastered,
      /* cleared with One hit on: the No Hit mark */
      oneHit: !!p.oneHit,
      /* no hit AND every orb in its last light, in the same run: the prism card */
      prism: !!p.prism,
      noDash: !!p.noDash,                 // the bindings' badges (CONFIG.bindings)
      allLight: !!p.allLight,
      bestLight: p.bestLight || 0,        // most orbs ever taken in the light
      /* The furthest you have ever got, counted in the thing you actually
         do. `best` is the same fact as a percentage and is kept because the
         bars are drawn from it; this is what gets SAID. */
      bestOrbs: p.bestOrbs || 0,
      bestTime: p.bestTime || 0,          // fastest clear with orbs on, chart seconds
    };
  },
  /* Stars only stick if you finish the level — grabbing one and then dying
     does not count, which is what makes three stars mean "mastered". */
  /* `mods` is how the run was played: { orbs, dash }. A clear is only ever
     added to, never taken away — replaying on easier terms must not lose you
     a harder clear you already have. */
  /* `run` is how this attempt actually went: { light, orbs, escaped } —
     orbs taken in their last light, out of how many, and whether the escape
     was used at all. */
  record(id, percent, cleared, starsThisRun, mods, run) {
    const all = this.progress();
    const cur = this.progressFor(id);
    cur.best = Math.max(cur.best, Math.round(percent));
    /* Surviving with orbs off is its own result, not a clear. The level is
       cleared by collecting; letting an orbs-off run tick the same box would
       make it the cheap way through the entire grid. */
    const chartOnly = !!cleared && mods && !mods.orbs;
    cur.cleared = cur.cleared || (!!cleared && !chartOnly);
    if (chartOnly) cur.clearedChart = true;
    cur.attempts = cur.attempts + 1;
    if (cleared && Array.isArray(starsThisRun)) {
      cur.stars = cur.stars.map((had, i) => had || !!starsThisRun[i]);
    }
    /* how it was cleared only matters while ranks are on; with them off a
       clear is a clear, and nothing earns a badge in the meantime */
    if (cleared && mods && CONFIG.ranks) {
      if (!mods.dash) cur.clearedNoDash = true;
      if (mods.orbs && !mods.dash) cur.sTier = true;
    }
    if (run && run.orbs > 0) {
      cur.bestOrbs = Math.max(cur.bestOrbs, run.orbs | 0);
      cur.bestLight = Math.max(cur.bestLight, run.light | 0);
      /* an orb that went out cost a hit, so it was never taken in its light */
      const missed = (run.missed | 0) > 0;
      if (cleared && run.light >= run.orbs && !run.escaped && !missed) cur.mastered = true;
      if (cleared && mods && mods.orbs && run.oneHit && !missed) cur.oneHit = true;
      if (cleared && mods && mods.orbs && run.oneHit && !missed &&
          run.light >= run.orbs && !run.escaped) cur.prism = true;
      /* the bindings' badges, each on its own (a dash-less clear only counts while there is a dash) */
      if (cleared && mods && mods.orbs) {
        if (CONFIG.dash && !run.escaped) cur.noDash = true;
        if (run.light >= run.orbs && !missed) cur.allLight = true;
        if (run.time > 0 && (!cur.bestTime || run.time < cur.bestTime)) cur.bestTime = run.time;
      }
    }
    all[id] = cur;
    storageSet(this.KEY_PROGRESS, all);
    return cur;
  },
  /* WHAT OPENS THE NEXT DOOR.

     Clearing and surviving are different results and record() keeps them
     apart, because an orbs-off run that ticked the same box would be the
     cheap way through the whole grid. But they are the same answer to "did
     you get to the end of this one", and that is the question the lock on
     the next square is asking. Holding it shut made orbs-off a dead end —
     you could play the mode and the game would not go anywhere — which is
     a harsher rule than the one it was protecting.

     So the card still says CLEARED only for a clear, the percentage still
     means what it meant, and either result opens what comes next. */
  opensNext(id) {
    const p = this.progressFor(id);
    return p.cleared || p.clearedChart;
  },
  starCount(id) { return this.progressFor(id).stars.filter(Boolean).length; },

  encode(level) {
    try { return btoa(unescape(encodeURIComponent(JSON.stringify(level)))); }
    catch (e) { return ''; }
  },
  decode(str) {
    try {
      const o = JSON.parse(decodeURIComponent(escape(atob(str.trim()))));
      return validateLevel(o).ok ? normaliseLevel(o) : null;
    } catch (e) { return null; }
  },
};

/* --------------------------------------------------------------- runner --
   Plays the steps in order. A step's hazards are scheduled from the moment
   the step begins; collecting its orb moves straight on to the next. */
/* ============================================================================
   LevelRunner — a clock and a queue, running side by side.

   The CLOCK carries the chart: hazards and stars fire when it passes their
   time, regardless of what the player is doing. It never pauses and never
   rewinds, so the chart is the same on every run.

   The QUEUE carries the orbs: one at a time, the next appearing as soon as
   the last is taken. Nothing about the chart waits for it.
   ========================================================================== */
class LevelRunner {
  constructor(level, game) {
    this.level = normaliseLevel(level);
    this.g = game;
    this.reset();
  }

  get events() { return this.level.events; }
  get orbs() { return this.level.orbs; }
  get total() { return (this.mods && !this.mods.orbs) ? 0 : orbCount(this.level); }
  get duration() { return this._duration; }
  /* Every charted event has fired. Not the same as `finished`, which also
     waits out a flat tail. */
  get chartSpent() { return this.next >= this.events.length; }
  /* With orbs on, progress is orbs taken. With them off there is nothing to
     take, so progress is how far through the chart you have survived. */
  get percent() {
    if (this.mods && !this.mods.orbs) {
      return clamp01(this.t / Math.max(0.001, this._duration || 1)) * 100;
    }
    return clamp01(this.done / Math.max(1, this.total)) * 100;
  }

  /* { orbs, dash } — how this run is being played. Set before reset(). */
  setMods(mods) { this.mods = Object.assign({ orbs: true, dash: true }, mods || {}); }

  reset() {
    if (!this.mods) this.setMods(null);
    /* below zero when the first warning has to start before the song does */
    this.t = this.events.length ? Math.min(0, this.events[0].t) : 0;
    this.next = 0;            // index of the next chart event to fire
    this.done = 0;            // orbs collected
    this.orbNext = 0;         // index of the orb waiting to appear
    this.orbDueAt = 0;        // when it is due; Infinity while one is in play
    this.finished = false;
    this._duration = levelDuration(this.level);
    this._stars = 0;
  }

  /* the first orb is due as soon as its own gap has passed; with orbs off,
     none are ever due */
  begin() {
    this.orbDueAt = (this.mods.orbs && this.orbs.length) ? (+this.orbs[0].gap || 0) : Infinity;
    this._holdOrb();
  }

  /* the game may hold the next orb back so its last light is clear of hazards */
  _holdOrb() {
    const o = this.orbs[this.orbNext];
    if (o && this.orbDueAt !== Infinity && this.g.orbDue) this.orbDueAt = this.g.orbDue(this.orbNext, this.orbDueAt, +o.life || 5);
  }

  /* world helpers */
  _x(v) { return this.g.arena.x + v * this.g.arena.w; }
  _y(v) { return this.g.arena.y + v * this.g.arena.h; }
  _n(v) { return v * CANON.w; }   // not arena.w: the phone's arena is wider

  update(dt) {
    this.t += dt;
    /* the chart, on the clock */
    while (this.next < this.events.length && this.events[this.next].t <= this.t) {
      this.fire(this.events[this.next++]);
    }
    /* the orb queue, on the player */
    if (this.orbNext < this.orbs.length && this.t >= this.orbDueAt) {
      const o = this.orbs[this.orbNext];
      this.g.placeOrb(this._x(o.x), this._y(o.y), o.color, o.life);
      /* the last one of the level gets caught rather than collected —
         orbNext is still its own index until orbCollected() moves it on */
      if (this.g.orb) this.g.orb.finale = (this.orbNext === this.orbs.length - 1);
      this.orbDueAt = Infinity;          // now it waits to be taken
    }
    if (this.next >= this.events.length && this.t >= this._duration) this.finished = true;
  }

  /* The game tells us an orb was taken. This is the only thing that moves the
     queue on, and it never touches the clock. */
  orbCollected() {
    this.done++;
    this.orbNext++;
    if (this.orbNext < this.orbs.length) {
      this.orbDueAt = this.t + (+this.orbs[this.orbNext].gap || 0);
      this._holdOrb();
    } else {
      this.orbDueAt = Infinity;
    }
    return this.done >= this.total;
  }

  get starTotal() { return this.events.filter(e => e.kind === 'star').length; }

  fire(e) {
    const g = this.g;
    if (e.kind === 'star') {
      g.placeStar(this._x(e.x), this._y(e.y), e.life, this._stars++);
      return;
    }
    if (CONFIG.noHazards) return;       // building a level: just the route
    /* the arena takes the colour of what is arriving, faintly — see
       pulseArena. Off unless the trailer switch is on. */
    g.pulseArena(e.color, 0.4);
    const warn = Math.max(0.12, e.warn || 0.8);
    if (e.kind === 'wave') {
      g.hazards.push(new Wave(e.color, e.angle * DEG, this._n(e.thickness), this._n(e.speed), warn));
    } else if (e.kind === 'shard') {
      const x = this._x(e.x), y = this._y(e.y);
      let a = e.angle * DEG;
      if (e.aim === 'player') a = Math.atan2(g.player.y - y, g.player.x - x);
      const sp = this._n(e.speed);
      g.hazards.push(new Shard(e.color, x, y, Math.cos(a) * sp, Math.sin(a) * sp,
        this._n(e.radius), warn, e.sides));
    } else if (e.kind === 'gunner') {
      /* ON the rim, not past it. Everything else in the game is allowed to
         start outside the arena and travel in, because the arena is clipped
         when it draws and a shard that spends its first moment invisible
         has lost nothing. A gunner has: the whole idea is that you can see
         the thing shooting at you, and one parked at x = -0.03 was clipped
         away entirely and fired from nowhere, which is the problem it
         exists to solve. */
      g.hazards.push(new Gunner(e.color,
        this._x(clamp(e.x, 0.03, 0.97)), this._y(clamp(e.y, 0.04, 0.96)),
        e.shots, e.every, this._n(e.speed), this._n(e.radius), warn, e.sides));
    } else if (e.kind === 'bloom') {
      const two = e.color2 >= 0;
      const b = new Bloom(e.color, this._x(e.x), this._y(e.y), e.petals, this._n(e.speed), warn, two);
      if (two) b.ci2 = e.color2;
      b.offset = (e.spin || 0) * DEG;
      b.sides = e.sides || 4;
      g.hazards.push(b);
    }
    g.audio.warn(e.color);
  }
}
