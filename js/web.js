'use strict';
/* Prism Phase mobile — web.js   the browser demo only (PM.WEB is set by tools/build-web.js; the app never has it).
   Anonymous play stats to PostHog, the iPhone "Add to Home Screen" hint, one feedback card, no dev buttons. */
(function () {
  const W = PM.WEB;
  PM.stats = { start() {}, end() {} };
  if (!W) return;

  /* ---------------- stats: a random id per phone, never anything about the person ---------------- */
  const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) {} };
  let id = store('prismM.anon');
  if (!id) { id = (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2)); store('prismM.anon', id); }
  const t0 = performance.now(), ua = navigator.userAgent;
  const standalone = !!(navigator.standalone || matchMedia('(display-mode: standalone)').matches);
  const os = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? 'ios' : /Android/.test(ua) ? 'android' : 'other';
  let runT = 0, ends = +(store('prismM.ends') || 0);

  function send(event, props, beacon) {
    if (!W.posthogKey) return;
    // text/plain keeps it a simple request (no CORS preflight), which sendBeacon needs anyway
    const body = JSON.stringify({ api_key: W.posthogKey, event, properties: Object.assign({
      distinct_id: id, os, standalone, build: W.build, screen: screen.width + 'x' + screen.height,
      session_secs: Math.round((performance.now() - t0) / 1000),
    }, props) });
    const url = (W.posthogHost || 'https://us.i.posthog.com') + '/capture/';
    if (beacon && navigator.sendBeacon) navigator.sendBeacon(url, body);
    else fetch(url, { method: 'POST', body, keepalive: true }).catch(() => {});
  }
  const lv = e => ({ level: e.level.id, name: e.name, colors: e.colors, slot: e.slot });

  PM.stats = {
    start(entry, retry) { runT = performance.now(); hideHint(); send('level_start', Object.assign(lv(entry), { retry: !!retry })); },
    end(result, G) {
      // per level on this phone: which try this was, and whether it's the first clear (so "tries to beat it" is one chart)
      const R = G.runner, lid = G.entry.level.id, tries = JSON.parse(store('prismM.tries') || '{}');
      const t = tries[lid] = tries[lid] || { n: 0, cleared: false };
      t.n++; const firstClear = result === 'cleared' && !t.cleared; if (result === 'cleared') t.cleared = true;
      store('prismM.tries', JSON.stringify(tries));
      send('level_end', Object.assign(lv(G.entry), { result, percent: R ? Math.floor(R.percent) : 0,
        run_secs: Math.round((performance.now() - runT) / 1000), hits: G.player.cracks, attempt: t.n, first_clear: firstClear }));
      store('prismM.ends', ++ends);
      // after the result screen has landed; if they're already back in a level, the next result asks instead
      if (ends >= 3 && W.posthogKey && !store('prismM.asked')) setTimeout(() => { if (G.state !== 'play' && G.state !== 'intro' && !document.getElementById('webFb')) askFeedback(); }, 2200);
    },
  };
  send('open', { first: !store('prismM.seen'), referrer: document.referrer || '' });
  store('prismM.seen', '1');
  // the only reliable "they left" on a phone; also covers switching apps
  document.addEventListener('visibilitychange', () => { if (document.hidden) send('close', {}, true); });

  /* ---------------- look ---------------- */
  const css = document.createElement('style');
  css.textContent = `
  .webcard { position: fixed; z-index: 60; left: 50%; transform: translateX(-50%); background: rgba(30,32,37,.92);
    -webkit-backdrop-filter: blur(14px); backdrop-filter: blur(14px); border: 1px solid rgba(255,255,255,.14);
    border-radius: 16px; color: #f2f2f7; font-size: 14px; }
  #webHint { bottom: calc(12px + env(safe-area-inset-bottom)); padding: 10px 14px; display: flex; gap: 12px; align-items: center; white-space: nowrap; }
  #webHint b { font-weight: 700; }
  #webHint button, #webFb button { color: inherit; font: inherit; }
  #webHint .x { opacity: .6; font-size: 18px; padding: 0 4px; }
  #webFb { top: 50%; transform: translate(-50%, -50%); width: min(420px, 80vw); padding: 18px; text-align: center; }
  #webFb h3 { margin: 0 0 12px; font-size: 17px; }
  #webFb .thumbs { display: flex; gap: 14px; justify-content: center; }
  #webFb .thumbs button { font-size: 30px; width: 64px; height: 52px; border-radius: 12px; background: rgba(255,255,255,.08); }
  #webFb textarea { width: 100%; box-sizing: border-box; height: 64px; margin: 4px 0 10px; border-radius: 10px; border: 1px solid rgba(255,255,255,.18);
    background: rgba(0,0,0,.25); color: inherit; font: inherit; padding: 8px; resize: none; -webkit-user-select: text; user-select: text; }
  #webFb .acts { display: flex; gap: 10px; justify-content: center; }
  #webFb .acts button { padding: 8px 18px; border-radius: 10px; background: rgba(255,255,255,.12); }
  #webFb .acts .skip { background: none; opacity: .6; }`;
  document.head.appendChild(css);

  // the shop: only the skins the demo's orbs can buy, in shop order (all 9 levels' orbs = the first 9 skins)
  if (typeof MY_LEVELS !== 'undefined' && PM.SKINS) {
    const orbs = MY_LEVELS.filter(l => W.levels.includes(l.id)).reduce((n, l) => n + (l.orbs || []).length, 0);
    let spent = 0; PM.SKINS = PM.SKINS.filter(s => (spent += s.price) <= orbs);
  }

  // dev-only buttons: the Piece Lab, and takes (they save through the dev server)
  // hidden, not removed: game.js wires them up and stops at a missing one
  for (const b of ['pauseLab', 'pauseTake', 'wonTake', 'overTake', 'setOrbLab']) { const el = document.getElementById(b); if (el) el.style.display = 'none'; }

  /* ---------------- iPhone Safari: full screen only from the home screen ---------------- */
  let hint = null;
  function hideHint() { if (hint) { hint.remove(); hint = null; } }
  if (os === 'ios' && !standalone && !store('prismM.hintDone')) {
    hint = document.createElement('div'); hint.id = 'webHint'; hint.className = 'webcard';
    hint.innerHTML = 'For full screen: tap <b>Share</b>, then <b>Add to Home Screen</b> <button class="x" aria-label="Close">×</button>';
    hint.querySelector('.x').onclick = () => { store('prismM.hintDone', '1'); hideHint(); };
    document.body.appendChild(hint);
  }

  /* ---------------- one feedback card, after the third finished run ---------------- */
  function askFeedback() {
    store('prismM.asked', '1');
    const fb = document.createElement('div'); fb.id = 'webFb'; fb.className = 'webcard';
    fb.innerHTML = '<h3>Having fun so far?</h3><div class="thumbs"><button data-v="up">👍</button><button data-v="down">👎</button></div>';
    const close = () => fb.remove();
    fb.querySelectorAll('.thumbs button').forEach(b => b.onclick = () => {
      const fun = b.dataset.v;
      fb.innerHTML = '<h3>' + (fun === 'up' ? 'Nice! Anything you\'d change?' : 'What put you off?') + '</h3>' +
        '<textarea maxlength="600" placeholder="Optional"></textarea><div class="acts"><button class="skip">Skip</button><button class="send">Send</button></div>';
      const ta = fb.querySelector('textarea');
      ta.addEventListener('pointerdown', e => e.stopPropagation());   // the game's touch handling would eat the focus
      fb.querySelector('.skip').onclick = () => { send('feedback', { fun }); close(); };
      fb.querySelector('.send').onclick = () => { send('feedback', { fun, comment: ta.value.trim().slice(0, 600) }); close(); };
    });
    document.body.appendChild(fb);
  }
})();
