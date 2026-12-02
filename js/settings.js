'use strict';
/* SETTINGS: music and sound volume, haptics, the tutorial, and deleting progress.
   Kept as prismM.settings. Opened from the title (Settings) and the level select (the gear). */
(function () {
  const $ = id => document.getElementById(id);
  const S = Object.assign({ music: 1, sfx: 1, haptics: true, look: 'classic' }, (() => { try { return JSON.parse(localStorage.getItem('prismM.settings') || '{}'); } catch (e) { return {}; } })());
  const save = () => { try { localStorage.setItem('prismM.settings', JSON.stringify(S)); } catch (e) {} };
  PM.settings = S;

  /* the volumes ride on audio.js's two buses: sound effects on the bus, music under each track's own gain */
  const A = PM.audio;
  const init0 = A.init.bind(A);
  A.init = function () { const fresh = !this.ctx; init0(); if (fresh && this.sfxGain) this.sfxGain.gain.value = S.sfx; };
  const start0 = A.startMusic.bind(A);
  A.startMusic = function (buf, gain) { start0(buf, gain * S.music); this._trackGain = gain; };
  const haptic0 = PM.haptic;
  PM.haptic = kind => { if (S.haptics) haptic0(kind); };

  function paint() {
    $('setMusic').value = S.music; $('setSfx').value = S.sfx;
    for (const el of [$('setMusic'), $('setSfx')]) el.style.setProperty('--p', (el.value * 100) + '%');
    $('setHaptics').classList.toggle('on', S.haptics); $('setHaptics').setAttribute('aria-checked', S.haptics);
    const las = S.look === 'lasers'; $('setLasers').classList.toggle('on', las); $('setLasers').setAttribute('aria-checked', las);
  }
  function open() { const G = PM.game; G.audio.unlock(); G.audio.play('ui'); $('setConfirm').classList.add('hidden'); paint(); $('scrSettings').classList.remove('hidden'); }
  function close() { PM.game.audio.play('ui'); $('scrSettings').classList.add('hidden'); }

  $('titleSettings').onclick = open;
  $('levelsSettings').onclick = open;
  $('setClose').onclick = close;
  $('scrSettings').addEventListener('pointerdown', e => { if (e.target.id === 'scrSettings') close(); });   // a tap outside the sheet

  $('setMusic').oninput = e => {
    S.music = +e.target.value; save(); paint();
    const a = PM.audio; if (a.music && a.musicGain) a.musicGain.gain.value = (a._trackGain || 0.75) * S.music;
  };
  $('setSfx').oninput = e => { S.sfx = +e.target.value; save(); paint(); if (PM.audio.sfxGain) PM.audio.sfxGain.gain.value = S.sfx; };
  $('setSfx').onchange = () => PM.audio.play('swap');   // hear where it landed
  $('setHaptics').onclick = () => { S.haptics = !S.haptics; save(); paint(); PM.haptic('selection'); PM.audio.play('ui'); };
  // the desktop's Look > Lasers (shared/js/laser-lab.js reads PM.settings.look)
  $('setLasers').onclick = () => { S.look = S.look === 'lasers' ? 'classic' : 'lasers'; save(); paint(); PM.haptic('selection'); PM.audio.play('ui'); };
  $('setTutorial').onclick = () => {
    $('scrSettings').classList.add('hidden'); const G = PM.game;
    G.audio.play('enter'); G.startTutorial();
  };
  $('setOrbLab').onclick = () => { location.href = 'orb-lab.html'; };
  $('setDelete').onclick = () => { PM.audio.play('ui'); PM.haptic('rigid'); $('setConfirm').classList.remove('hidden'); };
  $('setCancel').onclick = () => { PM.audio.play('ui'); $('setConfirm').classList.add('hidden'); };
  $('setDeleteYes').onclick = () => {
    PM.haptic('heavy');
    /* progress and settings go; how the game is tuned to look on this phone (the labs' saves, and the one-off
       nudges that already ran on them) stays */
    const KEEP = /^prismM\.(lookOverride|labLook|orbLook|orbStyle|orbLabWork|labFloor|cardStyle|nudge\d+)$/;
    const keys = []; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith('prismM.') && !KEEP.test(k)) keys.push(k); }
    keys.forEach(k => localStorage.removeItem(k));
    location.reload();
  };
})();
