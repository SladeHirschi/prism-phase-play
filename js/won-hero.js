'use strict';
/* THE CLEARED SCREEN — desktop's js/cleared-lab.js GAME_LOOK, for the phone.
   The run's own cube (its cracks too) faces forward above CLEARED with the orbs it caught going round it;
   under the word a row of real orbs pops in one by one (ring + sparks), the Orbs stat counting up.
   Rays in the level's colours turn behind, the arena is blurred, and a shine runs through CLEARED.
   game.js calls PM.wonHero.show() from showWon; LK.wonHero = false turns it off (the echoes come back). */
(function () {
  const TAU = Math.PI * 2;
  const css = document.createElement('style');
  css.textContent = `
    #scrWon{isolation:isolate;}
    #scrWon.hero{padding-top:calc(78px + var(--sa-t));}
    #scrWon.hero .echoes{display:none;}
    #scrWon > .whcv{position:fixed;inset:0;width:100%;height:100%;pointer-events:none;}
    #scrWon > #wonBack{z-index:-1;} #scrWon > #wonFront{z-index:5;}
    #scrWon.hero{-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);}
    #wonPips{display:none;z-index:1;gap:6px;flex-wrap:wrap;justify-content:center;max-width:70%;margin:-4px 0 2px;}
    #scrWon.hero #wonPips{display:flex;} #wonPips i{width:22px;height:22px;} #wonPips.dense i{width:15px;height:15px;}
    /* the shine: each letter sweeps in turn (its own delay), so it runs across the word */
    #scrWon.hero #wonWord span{background:linear-gradient(100deg,#eef1f6 0 40%,var(--g1) 45%,#fff 50%,var(--g2) 55%,#eef1f6 60% 100%) 0 0/300% 100%;
      -webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;color:transparent;
      animation-name:wonLetter,wonShine;animation-duration:.5s,4s;animation-timing-function:var(--spring),ease-in-out;animation-fill-mode:both,none;animation-iteration-count:1,infinite;}
    @keyframes wonShine{0%{background-position:100% 0;}35%,100%{background-position:0 0;}}
  `;
  document.head.appendChild(css);
  const $ = id => document.getElementById(id);
  let back, front, cube, t0 = 0, on = false, G = null, orbs = [], evs = [], eyes = null, gainN = 0, cols = ['#ddd'];
  const ease = p => 1 - Math.pow(1 - Math.min(1, Math.max(0, p)), 3);

  function canvases() {
    const S = $('scrWon');
    if (!back) {
      back = document.createElement('canvas'); back.id = 'wonBack'; back.className = 'whcv';
      front = document.createElement('canvas'); front.id = 'wonFront'; front.className = 'whcv';
      cube = document.createElement('canvas');
      S.insertBefore(back, S.firstChild); S.appendChild(front);
    }
    const d = Math.min(2, devicePixelRatio || 1);
    for (const c of [back, front]) { const w = Math.round(innerWidth * d), h = Math.round(innerHeight * d); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } }
    return d;
  }
  const heroAt = () => { const r = $('wonEyebrow').getBoundingClientRect(); return { x: innerWidth / 2, y: Math.max(40, r.top - 40) }; };
  const orbPos = (i, n, T) => { const h = heroAt(), a = T * 0.55 + i * TAU / Math.max(1, n); return { x: h.x + Math.cos(a) * 74, y: h.y + Math.sin(a) * 24, z: Math.sin(a) }; };
  const gainEl = () => $('wonResults').querySelector('.gain');

  function show(g, entry) {
    G = g;
    const S = $('scrWon'), LK = PM.LOOK;
    on = LK.wonHero !== false;
    S.classList.toggle('hero', on);
    if (!on) return;
    canvases();
    g.playerScale = 0;   // the cube is up here now, not in the arena behind the screen
    cols = colorSet(entry.colors).map(c => col(c, 1.1, 1));
    S.style.setProperty('--g1', cols[0]); S.style.setProperty('--g2', cols[1 % cols.length]);
    t0 = performance.now() / 1000; eyes = null; evs = [];
    const run = (g.runCaught || []).slice(0, 24);
    orbs = run.map((o, i) => ({ ci: o.ci, fresh: o.fresh, r: 13, born: -9, life: 5, maxLife: 5, seed: i * 1.7, noTimer: true, x: 0, y: 0, gone: false }));
    /* the +N counts up as the new ones land */
    gainN = 0; const ge = gainEl(); if (ge) ge.textContent = '+0';
    let pr = $('wonPips'); if (!pr) { pr = document.createElement('div'); pr.id = 'wonPips'; $('wonWord').after(pr); }
    pr.innerHTML = orbs.map(() => '<i></i>').join(''); pr.classList.toggle('dense', orbs.length > 14);
    orbs.forEach((o, i) => evs.push({ i, at: 0.9 + i * Math.min(0.32, 2.6 / Math.max(1, orbs.length)), done: false, pip: pr.children[i], po: Object.assign({}, o) }));
    requestAnimationFrame(tick);
  }

  function tick() {
    const S = $('scrWon');
    if (!on || S.classList.contains('hidden')) return;
    requestAnimationFrame(tick);
    const d = canvases(), T = performance.now() / 1000 - t0, W = innerWidth, H = innerHeight, P = G.player;
    const x = back.getContext('2d'), f = front.getContext('2d');
    x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, W, H);
    f.setTransform(d, 0, 0, d, 0, 0); f.clearRect(0, 0, W, H);
    const word = $('wonWord').getBoundingClientRect(), wx = word.left + word.width / 2, wy = word.top + word.height / 2;

    // rays, slowly turning, out of the word
    const n = 12, R = Math.hypot(W, H);
    x.save(); x.translate(wx, wy);
    for (let i = 0; i < n; i++) {
      const a = T * 0.06 + i * TAU / n, w = TAU / n * 0.32, gr = x.createRadialGradient(0, 0, 0, 0, 0, R * 0.6);
      gr.addColorStop(0, cols[i % cols.length]); gr.addColorStop(1, 'transparent');
      x.globalAlpha = 0.08 * ease((T - 0.15) / 0.9); x.fillStyle = gr;
      x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, R, a - w, a + w); x.closePath(); x.fill();
    }
    x.restore(); x.globalAlpha = 1;

    const h = heroAt(), k = 1.35 * ease((T - 0.05) / 0.5);
    const drawOrb = (ctx, o, px, py, s) => {
      ctx.save(); ctx.translate(px, py); ctx.scale(s, s); ctx.translate(-o.x, -o.y);
      try { PM.draw.orb(ctx, G, o); } catch (e) {}
      ctx.restore();
    };
    orbs.forEach((o, i) => { const p = orbPos(i, orbs.length, T); if (p.z < 0) drawOrb(x, o, p.x, p.y, k * 0.62 * (0.85 + 0.15 * p.z)); });
    if (k > 0.01) {
      /* on its own clear canvas, facing forward: no velocity, a still body, eyes of its own */
      const Rc = 60, cc = cube; if (cc.width !== Rc * 2 * d) cc.width = cc.height = Rc * 2 * d;
      const c2 = cc.getContext('2d'); c2.setTransform(1, 0, 0, 1, 0, 0); c2.clearRect(0, 0, cc.width, cc.height);
      c2.setTransform(d, 0, 0, d, Rc * d, Rc * d); c2.scale(k, k); c2.translate(-P.x, -P.y);
      const keep = { vx: P.vx, vy: P.vy, body: P.body, invuln: P.invuln, gE: P.gE }, ps = G.playerScale;
      P.vx = P.vy = 0; P.invuln = 0; P.body = { d: 0, rot: 0, head: 0 }; P.gE = eyes; if (eyes) { eyes.wx = eyes.wy = 0; eyes.bank = 0; } G.playerScale = 1;
      try { PM.draw.player(c2, G, P); } catch (e) {}
      eyes = P.gE; Object.assign(P, keep); G.playerScale = ps;
      x.drawImage(cc, h.x - Rc, h.y + Math.sin(T * 1.6) * 3 - Rc, Rc * 2, Rc * 2);
    }
    orbs.forEach((o, i) => { const p = orbPos(i, orbs.length, T); if (p.z >= 0) drawOrb(x, o, p.x, p.y, k * 0.62 * (0.85 + 0.15 * p.z)); });

    // one by one the pips pop in under the word: a real orb, a ring and sparks; new ones count up the Orbs stat
    const ge = gainEl();
    for (const e of evs) {
      const q = T - e.at;
      if (q < 0 || !e.pip) continue;
      if (!e.done) {
        e.done = true;
        if (e.po.fresh && ge) { gainN++; ge.textContent = '+' + gainN; }
        try { PM.audio.play(e.po.fresh ? 'pickup' : 'ui'); } catch (err) {}
        PM.haptic && PM.haptic('selection');
      }
      const r = e.pip.getBoundingClientRect(), px = r.left + r.width / 2, py = r.top + r.height / 2;
      const u0 = Math.min(1, q / 0.3), pop = (1 + Math.sin(u0 * Math.PI) * 0.35) * Math.min(1, u0 * 3);
      f.globalAlpha = e.po.fresh ? 1 : 0.5;   // ones you already had: dimmer
      drawOrb(f, e.po, px, py, r.width / (e.po.r * 2) * 0.95 * pop);
      f.globalAlpha = 1;
      const u = q / 0.7;
      if (u < 1) {
        const c1 = col(e.po.ci, 1.2, 1);
        f.globalAlpha = 0.7 * (1 - u); f.strokeStyle = c1; f.lineWidth = 2;
        f.beginPath(); f.arc(px, py, 6 + ease(u) * 22, 0, TAU); f.stroke();
        for (let j = 0; j < 6; j++) { const a = j * TAU / 6 + e.i, dd = ease(u) * 28; f.fillStyle = j % 3 ? c1 : '#fff'; f.fillRect(px + Math.cos(a) * dd - 1.5, py + Math.sin(a) * dd - 1.5, 3, 3); }
        f.globalAlpha = 1;
      }
    }
  }
  PM.wonHero = { show };
})();
