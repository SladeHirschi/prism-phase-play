'use strict';
/* THE PLAYED TUTORIAL — the phone's copy of desktop js/tutorial.js. A run with no chart (like the lab's
   showcase): a wave in the other colour; switch and phase through it. game.js starts it (G.startTutorial) and asks G.tut at five places: setColor,
   moveCube, takeHit, the orb catch, and the frame (its real-time update). */
(function () {
  const tip = document.createElement('div');
  tip.style.cssText = 'position:fixed;left:50%;top:calc(14px + env(safe-area-inset-top));transform:translateX(-50%);z-index:30;pointer-events:none;text-align:center;' +
    'font:700 13px/1.5 ui-monospace,Menlo,monospace;letter-spacing:.16em;color:#eef1f6;text-shadow:0 2px 12px rgba(0,0,0,.85);opacity:0;transition:opacity .3s ease;white-space:nowrap';
  document.body.appendChild(tip);
  let shown = '';
  function say(html) {
    if (html === shown) return; shown = html; tip.style.opacity = '0'; clearTimeout(say._t);
    if (html) say._t = setTimeout(() => { tip.innerHTML = html; tip.style.opacity = '1'; }, 160);
  }
  const hue = ci => `<b style="color:${col(ci, 1.3, 1)}">${HUES[ci].name}</b>`;

  /* 2026-11-29, simpler: a wave in the other colour straight away (colours are free; a little slow-motion if it
     arrives and you still haven't switched); phase through it once and that's it (the phone plays orbs off) */
  class Tutorial {
    constructor(G) { this.G = G; this.step = 'wave'; this.t = 0; this.stage = 0; this.colorLock = false; this.freezeMove = false; }
    go(s) { this.step = s; this.t = 0; this.stage = 0; }
    reset() {
      const G = this.G, P = G.player;
      G.hazards.forEach(h => (h.dead = true)); G.hazards = []; G.orb = null;
      P.x = G.arena.cx; P.y = G.arena.cy; P.vx = P.vy = 0; P.invuln = 0; P.cracks = 0; G.playerScale = 1;
      G.fx.ring(P.x, P.y, { r0: 70, r1: 12, life: 0.35, white: true, width: 2, alpha: 0.7 }); PM.timeScale = 1;
    }
    other() { const P = this.G.player; return this.G.activeColors.find(c => c !== P.colorIndex); }
    gap(w) { const G = this.G, P = G.player; return w._d(P.x, P.y, G) - (w.s + w.th / 2) - P.r; }
    late(w) { const P = this.G.player; return !w.dead && w.state === 'live' && this.gap(w) < 90 && this.gap(w) > -w.th && P.colorIndex !== w.ci; }
    past(w) { return w.dead || (w.state === 'live' && this.gap(w) < -w.th - this.G.player.r * 2); }
    update(dt) {
      const G = this.G, P = G.player;
      if (G.state !== 'play') return;
      this.t += dt;
      switch (this.step) {
        case 'wave':
          if (this.stage === 0 && this.t > 0.25) {
            const wc = this.other();
            this.w = new Wave(wc, 0, 100, 286, 0.9); G.hazards.push(this.w);
            say(hue(wc) + ' WAVE INCOMING &mdash; SWITCH TO ' + hue(wc)); this.stage = 1;
          }
          if (this.stage === 1) {
            const w = this.w;
            PM.timeScale = this.late(w) ? 0.25 : Math.min(1, PM.timeScale + dt * 3);
            if (this.past(w)) { PM.timeScale = 1; say('NICE &mdash; YOU PHASED THROUGH IT.'); this.stage = 2; this.t = 0; }   // once it's behind you
          }
          if (this.stage === 2 && this.t > 1.3) this.go('cross');
          break;
        case 'cross':   // two at once, crossing: one colour then the other, back and forth
          if (this.stage === 0 && this.t > 0.3) {
            const a = this.other(), b = P.colorIndex;
            this.ws = [new Wave(a, 0, 100, 286, 0.9), new Wave(b, Math.PI / 2, 100, 286, 3.4)]; G.hazards.push(...this.ws);
            say(hue(a) + ' THEN ' + hue(b) + ' &mdash; SWITCH BACK AND FORTH'); this.stage = 1;
          }
          if (this.stage === 1) {
            PM.timeScale = this.ws.some(w => this.late(w)) ? 0.25 : Math.min(1, PM.timeScale + dt * 3);
            if (this.ws.every(w => this.past(w))) { PM.timeScale = 1; say('NICE.'); this.stage = 2; this.t = 0; }
          }
          if (this.stage === 2 && this.t > 1.1) this.go('orb');
          break;
        case 'orb':   // the phone's orbs are for the shop
          if (this.stage === 0) {
            const ci = this.other(), A = G.arena;
            G.placeOrb(P.x < A.cx ? A.cx + A.w * 0.26 : A.cx - A.w * 0.26, A.cy - A.h * 0.1, ci, 8);
            say('AN ORB &mdash; WEAR ' + hue(ci) + ' AND GRAB IT'); this.stage = 1;
          }
          if (this.stage === 1 && !G.orb) { say('IT FADED. ONE MORE.'); this.stage = 0; this.t = 0; }   // missed: another
          break;
        case 'done': if (this.t > 2.6) { this.stop(); G.endTutorial(); } break;
        case 'retry': if (this.t > 1.0) { this.reset(); this.go(this.after || 'wave'); } break;
      }
    }
    onHit(h) {   // the real shatter (game.js die's), no death screen: the cube comes back right after
      const G = this.G, P = G.player;
      if (this.step === 'retry') return;
      const rnd = (a, b) => a + Math.random() * (b - a);
      for (let i = 0; i < 40; i++) {
        const a = rnd(0, Math.PI * 2), sp = rnd(105, 760);
        G.fx.spawn({ x: P.x, y: P.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, drag: rnd(1.05, 2.3), maxLife: rnd(0.8, 2), size: rnd(4, 11), ci: P.colorIndex, white: i % 4 === 0, shape: 'square', vr: rnd(-10, 10) });
      }
      G.fx.ring(P.x, P.y, { r0: 10, r1: 380, life: 0.72, white: true, width: 6, alpha: 0.9 });
      G.fx.ring(P.x, P.y, { r0: 6, r1: 225, life: 0.52, ci: P.colorIndex, width: 4, alpha: 0.8 });
      G.shatterKiller(h);
      G.hazards.forEach(x => (x.dead = true));
      G.freeze = 0.14; G.shake.add(1); G.hitFlash = 1; G.screenFlash(0.85, P.colorIndex, true);
      G.playerScale = 0; PM.timeScale = 1;
      PM.audio.play('death'); PM.haptic('heavy');
      say('MATCH ITS COLOR TO PHASE THROUGH'); this.after = this.step; this.go('retry');
    }
    onOrb() { say('CAUGHT &mdash; ORBS ARE WHAT YOU SPEND IN THE SHOP'); this.go('done'); }
    stop() { say(''); PM.timeScale = 1; if (this.G.tut === this) this.G.tut = null; }
  }
  PM.Tutorial = Tutorial;
})();
