'use strict';
/* Dual sticks. Left half: a floating movement stick, born where the thumb
   lands. Right half: the colour stick — push toward a colour to wear it,
   measured from where that thumb landed, drawn at its fixed home. */
(function () {
  const I = PM.input = {
    move: { id: null, bx: 0, by: 0, x: 0, y: 0, out: { x: 0, y: 0 }, ang: 0, mag: 0, dx: 0, dy: 0 },
    color: { id: null, x0: 0, y0: 0, x: 0, y: 0, mag: 0, ang: 0 },
    onPick: null,          // (sectorIndex) => void
    enabled: false,
  };
  // smoothstep: fine control near the centre, full speed at the rim
  // stick throw → speed
  const CURVES = { linear: m => m, smooth: m => m * m * (3 - 2 * m), precise: m => m * m, quick: m => Math.sqrt(m) };
  const curve = m => (CURVES[PM.LOOK.mvCurve] || CURVES.smooth)(m);

  function down(e) {
    if (!I.enabled) return;
    e.preventDefault();
    const W = innerWidth, x = e.clientX, y = e.clientY;
    if (x < W / 2 && I.move.id === null) {
      const R = PM.LOOK.moveInput === 'dir' ? PM.LOOK.dirR : PM.FEEL.stickR, m = I.move;
      m.id = e.pointerId; m.dx = m.dy = 0;
      if (PM.LOOK.moveInput === 'drag') { m.x = x; m.y = y; return; }
      m.bx = Math.max(R + 8, Math.min(W / 2 - R, x)); m.by = Math.max(R + 8, Math.min(innerHeight - R - 8, y));
      m.x = x; m.y = y; update(m);
    } else if (x >= W / 2 && I.color.id === null) {
      /* On the stick (or near it), its centre is the origin: a tap on the ring
         picks that colour at once, and dragging keeps picking. Anywhere else
         on the right half, the touch-down point is the origin, as before. */
      const c = I.color, R = PM.LOOK.ctrlSize * 56, H = PM.game.homes.color;
      // donut: the slice under the thumb is the colour; the hole and the rest of the half do nothing
      if (PM.LOOK.colorInput === 'donut') {
        if (Math.hypot(x - H.x, y - H.y) > donutR() * 1.3) return;
        c.id = e.pointerId; c.donut = true; c.x0 = H.x; c.y0 = H.y; c.x = x; c.y = y; donutAim(c); return;
      }
      c.donut = false;
      c.id = e.pointerId; c.x = x; c.y = y; c.mag = 0; c.fired = -1;
      const onStick = Math.hypot(x - H.x, y - H.y) < R * 1.45;
      if (onStick) { c.x0 = H.x; c.y0 = H.y; colorAim(c); } else { c.x0 = x; c.y0 = y; }
    }
  }
  const donutR = () => PM.LOOK.ctrlSize * PM.LOOK.donutR;
  function donutAim(c) {
    const dx = c.x - c.x0, dy = c.y - c.y0, d = Math.hypot(dx, dy);
    c.ang = Math.atan2(dy, dx); c.mag = d > donutR() * PM.LOOK.donutHole ? 1 : 0;
    if (c.mag && I.onPick) I.onPick(c.ang);
  }
  function colorAim(c) {
    const R = PM.LOOK.ctrlSize * 56, dx = c.x - c.x0, dy = c.y - c.y0, d = Math.hypot(dx, dy);
    c.mag = Math.min(1, d / R); c.ang = Math.atan2(dy, dx);
    if (c.mag > PM.FEEL.colorPick && I.onPick) I.onPick(c.ang);
  }
  function move(e) {
    if (e.pointerId === I.move.id) {
      const m = I.move;
      // drag: pile up finger travel since the last frame; game.js spends it
      if (PM.LOOK.moveInput === 'drag') { m.dx += e.clientX - m.x; m.dy += e.clientY - m.y; m.x = e.clientX; m.y = e.clientY; return; }
      m.x = e.clientX; m.y = e.clientY; update(m);
    }
    else if (e.pointerId === I.color.id) {
      const c = I.color; c.x = e.clientX; c.y = e.clientY;
      if (c.donut) donutAim(c); else colorAim(c);
    }
  }
  function up(e) {
    if (e.pointerId === I.move.id) { const m = I.move; m.id = null; m.out.x = m.out.y = 0; m.mag = 0; m.dx = m.dy = 0; }
    else if (e.pointerId === I.color.id) { I.color.id = null; I.color.mag = 0; }
  }
  function update(m) {
    const dir = PM.LOOK.moveInput === 'dir', R = dir ? PM.LOOK.dirR : PM.FEEL.stickR;
    let dx = m.x - m.bx, dy = m.y - m.by, d = Math.hypot(dx, dy);
    // past the rim the base follows, so the thumb never runs out of throw
    if (d > R) { m.bx += (dx / d) * (d - R); m.by += (dy / d) * (d - R); dx = m.x - m.bx; dy = m.y - m.by; d = R; }
    const raw = d / R, dz = dir ? PM.LOOK.dirDead : PM.LOOK.mvDead;
    // direction stick: past the dead zone it's full speed, the thumb only aims
    const k = raw < dz ? 0 : dir ? 1 : curve((raw - dz) / (1 - dz));
    m.ang = Math.atan2(dy, dx); m.mag = k;
    m.out.x = Math.cos(m.ang) * k; m.out.y = Math.sin(m.ang) * k;
  }
  I.reset = () => { I.move.id = I.color.id = null; I.move.out.x = I.move.out.y = 0; I.move.mag = I.color.mag = 0; };

  const cv = document.getElementById('game');
  cv.addEventListener('pointerdown', down, { passive: false });
  addEventListener('pointermove', move, { passive: true });
  addEventListener('pointerup', up); addEventListener('pointercancel', up);
  // belt and braces against iOS gestures inside the web view
  document.addEventListener('gesturestart', e => e.preventDefault());
  document.addEventListener('touchmove', e => e.preventDefault(), { passive: false });
  /* touch scrolling is blocked above, so a .scroll box scrolls by hand; a drag of 8px or more
     isn't a tap (the button handler below wants under 30px, so a scroll also clears downBtn) */
  let sc = null, sy0 = 0, st0 = 0;
  document.addEventListener('pointerdown', e => { sc = e.target.closest && e.target.closest('.scroll'); if (sc) { sy0 = e.clientY; st0 = sc.scrollTop; } }, true);
  addEventListener('pointermove', e => { if (!sc) return; const d = e.clientY - sy0; if (Math.abs(d) > 8) { sc.scrollTop = st0 - d; downBtn = null; } }, { passive: true });
  addEventListener('pointerup', () => { sc = null; }); addEventListener('pointercancel', () => { sc = null; });
  /* Blocking touchmove makes iOS drop the click on any tap that wobbles, so
     buttons fire on pointerup instead, and the late native click is eaten. */
  let downBtn = null, dx0 = 0, dy0 = 0, eatUntil = 0;
  document.addEventListener('pointerdown', e => { downBtn = e.target.closest && e.target.closest('button'); dx0 = e.clientX; dy0 = e.clientY; }, true);
  document.addEventListener('pointerup', e => {
    const b = e.target.closest && e.target.closest('button');
    if (b && b === downBtn && !b.disabled && Math.hypot(e.clientX - dx0, e.clientY - dy0) < 30) { eatUntil = performance.now() + 600; b.click(); eatUntil = performance.now() + 600; }
    downBtn = null;
  }, true);
  document.addEventListener('click', e => {
    if (e.isTrusted && performance.now() < eatUntil) { e.stopImmediatePropagation(); e.preventDefault(); }
  }, true);
})();
