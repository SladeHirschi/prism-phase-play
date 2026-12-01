'use strict';
/* Prism Phase mobile — title.js   the title screen

   What the app opens on: the desktop's logo over a level playing itself
   (preview.js, the same as a level card), the tagline, and Start, which goes
   to the next level's launch screen. Every choice is a title* key in look.js,
   tuned in the lab's Title screen section. */
(function () {
  const LK = PM.LOOK, $ = id => document.getElementById(id);
  const LOGOS = { phase: 'shared/title/logo_phase.png', wordmark: 'shared/title/logo_phase_wordmark.png' };
  let pv = null, pvFor = null, loop = 0, last = 0, still = false;

  function levelFor() {
    const G = PM.game, L = G.levels.filter(e => !e.boss);
    if (LK.titleLevel === 'six') return L.find(e => +e.colors === 6) || L[0];
    if (LK.titleLevel === 'four') return L.find(e => +e.colors === 4) || L[0];
    return (G.nextEntry && G.nextEntry()) || L[0];
  }
  // the look keys onto the screen's elements
  function apply() {
    const word = LK.titleLogo === 'text', logo = $('titleLogo');
    logo.classList.toggle('hidden', word); $('titleWord').classList.toggle('hidden', !word);
    if (!word && logo.getAttribute('src') !== LOGOS[LK.titleLogo]) logo.src = LOGOS[LK.titleLogo] || LOGOS.phase;
    logo.style.height = (LK.titleLogo === 'wordmark' ? LK.titleLogoSize * 0.3 : LK.titleLogoSize) * 100 + 'vh';
    const glow = LK.titleGlow > 0 ? `drop-shadow(0 0 ${Math.round(24 * LK.titleGlow)}px rgba(200,190,255,${(0.55 * LK.titleGlow).toFixed(2)}))` : '';
    logo.dataset.glow = glow;   // put on once the logo has come in (see show): a filter mid-animation drew blurry on the phone
    $('titleDim').style.background = LK.titleBg === 'dark' || LK.titleBg === 'glass' ? '' : `radial-gradient(ellipse at 50% 45%, rgba(8,9,13,${(LK.titleDim * 0.75).toFixed(2)}), rgba(8,9,13,${Math.min(1, LK.titleDim * 1.3).toFixed(2)}))`;
    $('titleSub').classList.toggle('hidden', !LK.titleSub);
    $('titleRow').classList.toggle('hidden', !LK.titleRow);
    const st = $('titleStart'); st.className = 'tstart ' + LK.titleStart;
    st.querySelector('span').textContent = LK.titleStart === 'play' ? 'PLAY' : 'TAP TO START';
    $('scrTitle').style.setProperty('--tanim', { fade: 'tfade', drop: 'tdrop', split: 'tsplit', zoom: 'tzoom', none: 'none' }[LK.titleAnim] || 'tfade');
  }
  function show() {
    const G = PM.game;
    G.state = 'menu'; G.showScreen('scrTitle'); apply();
    still = false; last = 0;
    if (!loop) loop = requestAnimationFrame(tick);
    /* the logo only comes in once its picture is decoded and the background has drawn:
       started sooner, the colour split ran over a half-decoded image and looked wrong */
    const el = $('scrTitle'), img = $('titleLogo'); el.classList.remove('go'); el.classList.add('loading');
    const ready = (LK.titleLogo === 'text' || !img.decode) ? Promise.resolve() : img.decode().catch(() => {});
    ready.then(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))).then(() => {
      img.style.filter = $('titleWord').style.filter = '';
      el.classList.remove('loading'); void el.offsetWidth; el.classList.add('go');
      setTimeout(() => { img.style.filter = $('titleWord').style.filter = img.dataset.glow || ''; }, 1150);
    });
  }
  /* 'clips': level cards' recorded runs (never the bot, which can pass through a wrong colour),
     a random one every titleClipTime seconds, cross-faded on two canvases */
  const CL = { a: null, b: null, front: 0, t: 0, fading: 0 };
  function pickClip(not) {
    const pool = PM.game.levels.filter(e => !e.boss && PM.Preview.hasTake(e.level) && e !== not);
    const e = pool[Math.floor(Math.random() * pool.length)];
    try {
      if (!e) return null;
      // exactly the card's window; the next one fades in before it ends
      const pv = new PM.Preview(e.level);
      return { e, pv, len: Math.max(LK.titleFade + 0.5, pv.clipOut - pv.clipIn) };
    } catch (err) { console.warn('title clip', err); return null; }
  }
  function drawClip(c, cv, dt) {
    if (!c) return;
    PM.rowBg(c.e.colors);
    if (!c.pv.ready) { c.pv.warm(6); if (c.pv.ready) c.pv.draw(cv); return; }
    c.pv.update(dt); c.pv.draw(cv);
  }
  function clips(dt) {
    const cvs = [$('titleBg'), $('titleBg2')];
    if (!CL.a) { CL.a = pickClip(null); CL.front = 0; CL.t = 0; cvs[0].style.opacity = 1; cvs[1].style.opacity = 0; if (!CL.a) return false; }
    const live = CL.front ? CL.b : CL.a, back = CL.front ? 'a' : 'b';
    drawClip(live, cvs[CL.front], dt);
    if (live.pv.ready) CL.t += dt;   // the window's clock starts once it is playing
    // the next one warms up on the hidden canvas before its turn, then the two cross-fade
    if (live.pv.ready && !CL[back]) CL[back] = pickClip(live.e);
    const nx = CL[back];
    if (nx) {
      drawClip(nx, cvs[1 - CL.front], CL.fading ? dt : 0);   // held on its first frame until its fade starts
      if (CL.t >= live.len - LK.titleFade && nx.pv.ready && !CL.fading) {
        CL.fading = LK.titleFade; $('scrTitle').style.setProperty('--tfade', LK.titleFade + 's');
        cvs[1 - CL.front].style.opacity = 1; cvs[CL.front].style.opacity = 0;
      }
    }
    if (CL.fading) { CL.fading -= dt; if (CL.fading <= 0) { CL.fading = 0; CL[CL.front ? 'b' : 'a'] = null; CL.front = 1 - CL.front; CL.t = LK.titleFade; } }   // it has already played through the fade
    return true;
  }
  /* 'glass': big glass shapes drifting slowly on a dim field, as desktop's title (prism js/mobile-look.js
     TITLE_BG + its floatglass scene). Drawn at half size, every frame. */
  const GLASS = {
    'deep blue': { top: '#0d1630', bot: '#060a16', a: '#5a7ad8', b: '#2a3a8c', amt: 0.9, blur: 1.2 },
    violet:      { top: '#161132', bot: '#08070f', a: '#8a6ad8', b: '#4a2a8c', amt: 0.9, blur: 1.2 },
    teal:        { top: '#0a1c26', bot: '#050c12', a: '#3a9aaa', b: '#2a4a8c', amt: 0.9, blur: 1.2 },
    midnight:    { top: '#0b0e1c', bot: '#05060b', a: '#6a7ac4', b: '#3a2a6c', amt: 0.7, blur: 2 },
    crisp:       { top: '#0d1630', bot: '#060a16', a: '#6a8ae8', b: '#3a4aa0', amt: 1, blur: 0 },
  };
  const hexA = (h, a) => { const n = parseInt(h.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${Math.max(0, Math.min(1, a)).toFixed(3)})`; };
  let shapes = null, stars = null, gT = 0;
  function glass(cv, dt) {
    gT += dt;   // every frame: at 30fps the slow drift juddered
    const P = GLASS[LK.titleGlass] || GLASS['deep blue'], W = Math.round(cv.clientWidth / 2), H = Math.round(cv.clientHeight / 2);
    if (!W || !H) return;
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    if (!shapes) {   // the same layout every time (a seeded random)
      let sd = 1234; const R = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
      shapes = Array.from({ length: 11 }, () => ({ x: R(), y: R(), s: 0.15 + R() * 0.4, k: Math.floor(R() * 3), rot: R() * 6.283, sp: (R() - 0.5) * 0.03, dx: 0.004 + R() * 0.008, c2: R() < 0.4 }));
      stars = Array.from({ length: 40 }, () => ({ x: R(), y: R(), s: 0.6 + R() * 1.2, ph: R() * 6.283 }));
    }
    const c = cv.getContext('2d'), t = gT, k = Math.max(W, H) / 1100;   // shape sizes as on a desktop screen
    c.setTransform(1, 0, 0, 1, 0, 0); c.filter = 'none';
    const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, P.top); g.addColorStop(1, P.bot); c.fillStyle = g; c.fillRect(0, 0, W, H);
    const bg = c.createRadialGradient(W * 0.1, H, 0, W * 0.1, H, W * 0.9); bg.addColorStop(0, hexA(P.b, 0.35 * P.amt)); bg.addColorStop(1, hexA(P.b, 0)); c.fillStyle = bg; c.fillRect(0, 0, W, H);
    c.save(); if (P.blur) c.filter = 'blur(' + (P.blur / 2) + 'px)';
    for (const q of shapes) {
      const s = q.s * 1100 * k * 0.5, span = W + s * 2, x = ((q.x * W + t * q.dx * W) % span + span) % span - s, y = q.y * H + Math.sin(t * 0.1 + q.rot) * 8, cc = q.c2 ? P.b : P.a;
      c.save(); c.translate(x, y); c.rotate(q.rot + t * q.sp); c.beginPath();
      if (q.k === 0) c.rect(-s / 2, -s / 2, s, s); else if (q.k === 1) { c.moveTo(0, -s / 2); c.lineTo(s / 2, s / 2); c.lineTo(-s / 2, s / 2); c.closePath(); } else { c.moveTo(0, -s / 2); c.lineTo(s * 0.35, 0); c.lineTo(0, s / 2); c.lineTo(-s * 0.35, 0); c.closePath(); }
      c.fillStyle = hexA(cc, 0.07 * P.amt); c.fill(); c.strokeStyle = hexA(cc, 0.18 * P.amt); c.lineWidth = 1; c.stroke(); c.restore();
    }
    c.restore();
    for (const q of stars) { c.fillStyle = hexA('#ffffff', (0.15 + 0.15 * Math.sin(t * 0.8 + q.ph)) * P.amt); c.fillRect(q.x * W, q.y * H, q.s / 2, q.s / 2); }
  }
  function tick(now) {
    if ($('scrTitle').classList.contains('hidden')) { loop = 0; return; }
    loop = requestAnimationFrame(tick);
    const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now;
    const cv = $('titleBg');
    if (LK.titleBg === 'clips' && clips(dt)) return;
    $('titleBg2').style.opacity = 0; cv.style.opacity = 1; CL.a = CL.b = null; CL.fading = 0;
    if (LK.titleBg === 'glass') { glass(cv, dt); pv = null; return; }
    if (LK.titleBg === 'dark') { const g = cv.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); pv = null; return; }
    const e = levelFor();
    if (!pv || pvFor !== e) { try { pv = new PM.Preview(e.level); pvFor = e; still = false; } catch (err) { console.warn('title preview', err); LK.titleBg = 'dark'; return; } }
    PM.rowBg(e.colors);
    if (!pv.ready) { pv.warm(8); if (pv.ready) pv.draw(cv); return; }
    if (LK.titleBg === 'still') { if (!still) { pv.draw(cv); still = true; } return; }
    pv.update(dt); pv.draw(cv);
  }
  function start() { const G = PM.game; G.audio.unlock(); G.audio.play('enter'); PM.haptic && PM.haptic('light'); G.showLevels(); }   // straight to the levels
  addEventListener('DOMContentLoaded', () => {
    $('titleStart').onclick = start;
    $('titleShop').onclick = () => { PM.game.audio.unlock(); PM.game.showShop(); };
    // Tap to start: anywhere that isn't another button
    $('scrTitle').addEventListener('pointerup', e => { if (LK.titleStart === 'tap' && !e.target.closest('button')) start(); });
  });
  PM.title = { show, apply };
})();
