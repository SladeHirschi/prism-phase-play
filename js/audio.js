'use strict';
/* Web Audio: the music is the clock, sounds are decoded buffers, haptics go to
   the native shell (GameViewController) when it's there. */
(function () {
  const A = PM.audio = {
    ctx: null, buffers: {}, music: null, musicGain: null, sfxGain: null,
    // desktop js/audio.js SFX names → files + gains
    SFX: {
      pickup: ['pickup_orb_synthesis_6_short.wav', 0.32], swap: ['color_swap_7.wav', 0.5],
      death: ['death_6.wav', 0.6], finale: ['final_orb_13.wav', 0.7], ui: ['ui_hover_2.wav', 0.35],
      enter: ['ui_enter_game_v2.wav', 0.5], crack: ['crack_9.wav', 0.5], winNoOrbs: ['level_complete_no_orbs_7.wav', 0.7], glassHover: ['glass_hover_1.wav', 0.4],
      boss_move1: ['boss_move_1.wav', 0.5], boss_move2: ['boss_move_2.wav', 0.5], boss_move3: ['boss_move_3.wav', 0.5],
      boss_shoot: ['boss_shoot_shards_1.wav', 0.5], boss_hit: ['orb_hits_boss_1.wav', 0.4],
      boss_death: ['full_boss_death_1.wav', 0.5], boss_chord: ['boss_final_chord.wav', 0.7],
      gridStartup: ['grid_startup.wav', 1], introRiser: ['intro_riser.wav', 0.25], rewindLong: ['death_6_rewind_long.wav', 0.5], rewind: ['death_6_rewind.wav', 0.5],
    },
    init() {
      if (this.ctx) return;
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC({ latencyHint: 'interactive' });
      this.musicGain = this.ctx.createGain(); this.musicGain.connect(this.ctx.destination);
      this.sfxGain = this.ctx.createGain(); this.sfxGain.connect(this.ctx.destination);
      for (const [k, [f]] of Object.entries(this.SFX)) this.load('shared/sfx/' + f).then(b => (this.buffers[k] = b)).catch(() => {});
    },
    unlock() { this.init(); if (this.ctx.state !== 'running') this.ctx.resume(); },
    async load(url) {
      const r = await fetch(url); const ab = await r.arrayBuffer();
      return await new Promise((ok, no) => this.ctx.decodeAudioData(ab, ok, no));
    },
    play(name, gainMul = 1) {
      const b = this.buffers[name]; if (!b || !this.ctx) return;
      const s = this.ctx.createBufferSource(), g = this.ctx.createGain();
      g.gain.value = this.SFX[name][1] * gainMul; s.buffer = b; s.connect(g); g.connect(this.sfxGain); s.start();
    },
    warn() {},   // desktop plays a warning blip per hazard; silent on phone for now
    // a glassy bell for phasing: step n climbs a pentatonic scale, so a chain of phases plays a run
    chime(n, vol = 0.5) {
      if (!this.ctx || this.ctx.state !== 'running') return;
      const PENTA = [0, 2, 4, 7, 9], k = Math.min(n, 11), semi = PENTA[k % 5] + 12 * Math.floor(k / 5);
      const f = 784 * Math.pow(2, semi / 12), t = this.ctx.currentTime, out = this.ctx.createGain();
      out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(0.16 * vol, t + 0.006); out.gain.exponentialRampToValueAtTime(0.0008, t + 0.55);
      out.connect(this.sfxGain);
      for (const [mul, g, type] of [[1, 1, 'sine'], [2.76, 0.22, 'sine'], [5.4, 0.06, 'triangle']]) {   // a bell's inharmonic partials
        const o = this.ctx.createOscillator(), og = this.ctx.createGain();
        o.type = type; o.frequency.value = f * mul; og.gain.value = g; o.connect(og); og.connect(out); o.start(t); o.stop(t + 0.6);
      }
    },

    // ---- music: loaded per track, started when the chart reaches t = 0 ----
    trackCache: {},
    async loadTrack(track) {
      const url = 'shared/music/' + track.src.replace(/^audio\//, '').replace(/\.\w+$/, '.m4a');
      if (!this.trackCache[url]) this.trackCache[url] = this.load(url);
      return this.trackCache[url];
    },
    startMusic(buffer, gain) {
      this.stopMusic();
      const s = this.ctx.createBufferSource(); s.buffer = buffer; s.loop = true;
      this.musicGain.gain.cancelScheduledValues(0);
      this.musicGain.gain.value = gain;
      s.connect(this.musicGain);
      const at = this.ctx.currentTime + 0.03;
      s.start(at);
      this.music = { src: s, t0: at };
    },
    // seconds into the song, from the audio hardware clock (null until it's playing)
    songTime() { return this.music ? this.ctx.currentTime - this.music.t0 : null; },
    stopMusic(fade = 0) {
      if (!this.music) return;
      const m = this.music; this.music = null;
      if (fade > 0) {
        const g = this.musicGain.gain, t = this.ctx.currentTime;
        g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0, t + fade);
        try { m.src.stop(t + fade + 0.02); } catch (e) {}
      } else try { m.src.stop(); } catch (e) {}
    },
    /* Pausing used to suspend the context outright: the hardware stops mid-sample, which clicks, and
       iOS can replay a sliver of the last buffer (the "buggy" stop). Fade both buses out over 80ms, then
       suspend; resume fades them back to where they were. */
    pause() {
      const c = this.ctx; if (!c || this._paused) return;
      this._paused = true; clearTimeout(this._susp);
      const t = c.currentTime; this._held = [];
      for (const g of [this.musicGain, this.sfxGain]) {
        this._held.push(g.gain.value);
        g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + 0.08);
      }
      this._susp = setTimeout(() => { if (this._paused) c.suspend(); }, 110);
    },
    resume() {
      const c = this.ctx; if (!c) return;
      clearTimeout(this._susp);
      const wasPaused = this._paused; this._paused = false;
      const up = () => {
        if (!wasPaused || !this._held) return;
        const t = c.currentTime;
        [this.musicGain, this.sfxGain].forEach((g, i) => { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(this._held[i], t + 0.08); });
        this._held = null;
      };
      if (c.state !== 'running') c.resume().then(up, up); else up();
    },
  };

  PM.haptic = kind => {
    try { window.webkit.messageHandlers.haptic.postMessage(kind); return; } catch (e) {}
    if (navigator.vibrate) navigator.vibrate(kind === 'heavy' ? 30 : 8);
  };
})();
