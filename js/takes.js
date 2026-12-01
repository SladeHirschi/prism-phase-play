'use strict';
/* ============================================================================
   Prism M — takes.js   record a run on the phone, film it on the Mac

   A TAKE is every frame of a level run: the frame's dt, the clock step the
   chart took, where the cube ended up, its colour, and both sticks. The
   hazards and the boss are deterministic from those (the boss's choices come
   from a seeded stream), so the run can be played again exactly — the same
   idea as the desktop's replay.js, plus the sticks so the film shows them.

   ON THE PHONE: every level run is recorded. Pause, cleared and shattered
   have "Share take", which hands the JSON to the iOS share sheet (AirDrop it
   to the Mac). The last few are kept in localStorage prismM.takes.

   ON THE MAC (npm run dev, open /?film): takes in prism-mobile/takes/ and
   ~/Downloads/prism-take-*.json are listed; Render steps the game a frame at
   a time and pipes it through ffmpeg at the phone's own shape, with the
   level's song under it. In the console:
       await PM.film.render(take, { scale: 3, from: 0, to: 20, controls: true })
   Writes ../prism/promotional_material/film/mobile/<level>/<name>.mp4.
   ========================================================================== */
(function () {
  const KEEP = 3, KEY = 'prismM.takes', FILM_FPS = 60;
  const r2 = n => Math.round(n * 100) / 100, r4 = n => Math.round(n * 1e4) / 1e4;
  const isFilm = /[?&]film\b/.test(location.search);

  function inputSnap(I) {
    const m = I.move, c = I.color;
    return [m.id !== null ? 1 : 0, r2(m.bx), r2(m.by), r2(m.x), r2(m.y), r2(m.dx), r2(m.dy), r4(m.mag), r4(m.ang), r4(m.out.x), r4(m.out.y),
      c.id !== null ? 1 : 0, r2(c.x0), r2(c.y0), r2(c.x), r2(c.y), r4(c.mag), r4(c.ang), c.donut ? 1 : 0];
  }
  function inputApply(I, s) {
    const m = I.move, c = I.color;
    m.id = s[0] ? 'film' : null; [m.bx, m.by, m.x, m.y, m.dx, m.dy, m.mag, m.ang] = s.slice(1, 9); m.out.x = s[9]; m.out.y = s[10];
    c.id = s[11] ? 'film' : null; [c.x0, c.y0, c.x, c.y, c.mag, c.ang] = s.slice(12, 18); c.donut = !!s[18];
  }
  const same = (a, b) => a && b && a.length === b.length && a.every((v, i) => v === b[i]);

  const T = PM.takes = {
    rec: null,        // the take being recorded
    play: null,       // film: { take, i } — the frame being replayed
    list() { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { return []; } },
    last() { return this.rec && this.rec.fr.length ? this.rec : this.list()[0] || null; },

    // startLevel: a new run starts recording (the old one is kept)
    begin(o) {
      if (this.play) return;
      this.finish();
      const G = PM.game;
      this.rec = { v: 1, level: o.entry.level.id, name: o.entry.level.name || o.entry.level.id, retry: !!o.retry, music: o.music, offset: o.offset || 0,
        date: new Date().toISOString(), W: G.W, H: G.H, safe: Object.assign({}, G.safe), fr: [] };
      this._in = null; this._f = null;
    },
    finish() {
      const r = this.rec; this.rec = null;
      if (!r || r.fr.length < 30) return;
      const all = [r].concat(this.list()).slice(0, KEEP);
      for (let n = all.length; n > 0; n--) {   // the phone's storage is small: drop the oldest until it fits
        try { localStorage.setItem(KEY, JSON.stringify(all.slice(0, n))); return; } catch (e) {}
      }
    },

    // ---- per frame (game.js tick) ----
    frameStart(raw) {
      const G = PM.game;
      if (this.play) {   // film: the recorded hands, and the colour they picked
        const f = this.play.take.fr[this.play.i]; if (!f) return;
        if (f.in) inputApply(PM.input, f.in);
        if (f.ci !== G.player.colorIndex && G.state === 'play') G.setColor(f.ci);
        return;
      }
      const r = this.rec;
      if (!r || G.mode !== 'level' || !['intro', 'play', 'dead', 'won'].includes(G.state)) { this._f = null; return; }
      if ((G.state === 'dead' || G.state === 'won') && G.deadT > 3) { this.finish(); return; }
      const s = inputSnap(PM.input);
      this._f = { dt: r4(raw), st: null, in: same(s, this._in) ? 0 : s };
      this._in = s;
    },
    onStep(step) {
      if (this.play) { const f = this.play.take.fr[this.play.i]; return f && f.st !== null ? f.st : step; }
      if (this._f) this._f.st = r4(step);
      return step;
    },
    onMove(P) {   // film: the cube goes where it went
      if (!this.play) return;
      const f = this.play.take.fr[this.play.i]; if (!f) return;
      P.x = f.x; P.y = f.y; P.vx = f.vx; P.vy = f.vy;
    },
    frameEnd() {
      const G = PM.game, P = G.player;
      if (this.play) {
        const f = this.play.take.fr[this.play.i];
        if (f && !this.play.warned && (f.s !== G.state || f.k !== P.cracks)) {
          this.play.warned = true; console.warn(`film: run differs from the take at frame ${this.play.i} (${f.s}/${f.k} vs ${G.state}/${P.cracks})`);
        }
        this.play.i++; return;
      }
      const f = this._f; if (!f || !this.rec) return;
      Object.assign(f, { x: r2(P.x), y: r2(P.y), vx: r2(P.vx), vy: r2(P.vy), ci: P.colorIndex, s: G.state, k: P.cracks, rt: G.runner ? r4(G.runner.t) : 0 });
      this.rec.fr.push(f); this._f = null;
    },

    // ---- getting it off the phone ----
    share(take) {
      take = take || this.last();
      if (!take) return false;
      const d = new Date(take.date), p2 = n => String(n).padStart(2, '0');
      const name = `prism-take-${take.level}-${p2(d.getMonth() + 1)}${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}.json`;
      const json = JSON.stringify(take);
      const h = window.webkit && webkit.messageHandlers && webkit.messageHandlers.share;
      if (h) h.postMessage({ name, json });
      else { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' })); a.download = name; a.click(); }
      return true;
    },
  };

  /* ============================================================ the film (Mac) */
  if (!isFilm) return;
  const post = async (url, body) => {
    const res = await fetch(url, { method: 'POST', body });
    const j = await res.json(); if (!j.ok) throw new Error(j.error || url); return j;
  };
  PM.film = {
    view: null, busy: false, _stop: false,
    stop() { this._stop = true; },
    /* take: the JSON (or a name from /__takes); o: { scale (×the phone's points, 3 = native), from, to (seconds), controls } */
    async render(take, o = {}) {
      if (typeof take === 'string') take = await (await fetch('/__take?f=' + encodeURIComponent(take))).json();
      const G = PM.game, A = PM.audio, scale = o.scale || 3;
      const ev = n => 2 * Math.round(n / 2);
      const w = ev(take.W * scale), h = ev(take.H * scale);
      this.view = { W: take.W, H: take.H, safe: take.safe, dpr: w / take.W };
      this.busy = true; this._stop = false;
      G.layout();
      const entry = G.levels.find(e => e.level.id === take.level);
      if (!entry) throw new Error('no level ' + take.level);
      T.play = { take, i: 0, warned: false };
      await G.startLevel(entry, { retry: take.retry });
      if (A.ctx) await A.ctx.suspend();    // silent: the song goes on in the mux
      if (o.controls === false) PM.LOOK.ctrlOpacity = 0;
      // which frames to keep: wall time from the take's dts, sampled at 60
      const fr = take.fr, from = o.from || 0, to = o.to === undefined ? Infinity : o.to;
      let wall = 0, next = from, first = null, n = 0;
      const cap = document.createElement('canvas'); cap.width = w; cap.height = h;
      const cx = cap.getContext('2d', { willReadFrequently: true });
      const name = o.name || take.level + '-' + take.date.slice(5, 19).replace(/[-:T]/g, '');
      try {
        for (let i = 0; i < fr.length && !this._stop; i++) {
          G.tick(fr[i].dt);
          wall += fr[i].dt;
          while (wall >= next && next < to) {
            if (first === null) {
              first = fr[i];
              await post('/__film/start', JSON.stringify({ name, level: take.level, width: w, height: h, fps: FILM_FPS,
                music: take.music ? { src: take.music, at: (fr[i].rt || 0) - (take.offset || 0) } : null }));
            }
            const src = PM.bend.shown ? PM.bend.cv : document.getElementById('game');
            cx.drawImage(src, 0, 0, w, h);
            await post('/__film/frame', cx.getImageData(0, 0, w, h).data);
            next += 1 / FILM_FPS; n++;
            if (n % 60 === 0) console.log(`film: ${n / 60}s`);
          }
          if (wall >= to) break;
        }
        const out = await post('/__film/end', '');
        console.log('film: wrote ' + out.file);
        return out;
      } finally {
        T.play = null; this.busy = false; this.view = null; G.layout();
      }
    },
  };

  // a small panel: the takes the dev server can see, each with Render
  addEventListener('load', async () => {
    const box = document.createElement('div');
    box.style.cssText = 'position:fixed;left:8px;top:8px;z-index:99;background:#111c;color:#fff;font:12px ui-monospace,monospace;padding:8px;border-radius:6px;max-height:90vh;overflow:auto';
    document.body.appendChild(box);
    const draw = async () => {
      let files = [];
      try { files = await (await fetch('/__takes')).json(); } catch (e) {}
      box.innerHTML = '<b>FILM</b> (scale 3 = phone native) <button id="filmRefresh">↻</button><br>' + (files.length ? '' : 'no takes: AirDrop them to Downloads');
      for (const f of files) {
        const row = document.createElement('div'); row.style.margin = '4px 0';
        row.innerHTML = `<button>Render</button> <button>Render 2x</button> ${f}`;
        const [b3, b2] = row.querySelectorAll('button');
        const go = s => async () => { box.style.display = 'none'; let msg; try { msg = 'wrote ' + (await PM.film.render(f, { scale: s })).file; } catch (e) { console.error(e); msg = 'failed: ' + e.message; } box.style.display = ''; await draw(); box.insertAdjacentHTML('beforeend', '<div>' + msg + '</div>'); };
        b3.onclick = go(3); b2.onclick = go(2);
        box.appendChild(row);
      }
      document.getElementById('filmRefresh').onclick = draw;
    };
    draw();
  });
})();
