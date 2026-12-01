'use strict';
/* The living background and the colour-swap ripple.

   PM.bg  — tint that drifts / shifts with the music / leans toward arriving
            hazards, Geometry Dash-style depth layers, screen-edge effects,
            and the ripple's light on the hex floor.
   PM.bend — the desktop's swap ripple (js/swap-fx.js) as a WebGL2 pass over
            the 2D canvas: the ring bends the picture and splits its colour.
            Only runs while a ripple does; drops out for good if WebGL fails. */
(function () {
  const LK = PM.LOOK;
  const B = PM.bg = {};

  /* ---------- each colour row's floor ----------
     Switching rows first files the floor as it stands under the row being
     left, so whatever the lab changed while on a row stays with that row. */
  PM.bgRow = null;
  PM.captureRowBg = function () {
    if (PM.bgRow == null || !LK.rowBgOn || !LK.rowBg) return;
    const o = {}; for (const k of PM.BG_KEYS) o[k] = LK[k];
    LK.rowBg[PM.bgRow] = o;
  };
  PM.rowBg = function (n, force) {
    if (!LK.rowBgOn || (PM.bgRow === n && !force)) return;
    if (!PM.bgBase) { PM.bgBase = {}; for (const k of PM.BG_KEYS) PM.bgBase[k] = LK[k]; }   // the floor as tuned, under every row
    if (!force) PM.captureRowBg();
    Object.assign(LK, PM.bgBase, (LK.rowBg && LK.rowBg[n]) || {});
    PM.bgRow = n;
  };

  /* ---------- tint: drift, sections, arrivals ---------- */
  // which colour the floor leans toward right now, and how hard
  function tintNow(G) {
    const AC = G.activeColors, out = [];
    if (LK.hueDrift > 0 && AC.length) {
      const u = (G.time / Math.max(2, LK.hueDriftTime)) * AC.length, i = Math.floor(u), f = u - i;
      out.push([AC[i % AC.length], LK.hueDrift * (1 - f)], [AC[(i + 1) % AC.length], LK.hueDrift * f]);
    }
    if (LK.sectionShift > 0 && G.bar !== undefined && AC.length) {
      const sec = Math.floor(G.bar / LK.sectionShift), inSec = (G.bar % LK.sectionShift + G.beatPhase / 4) / LK.sectionShift;
      const blend = clamp(inSec * LK.sectionShift, 0, 1);          // ease in over the first bar of a section
      out.push([AC[sec % AC.length], 0.8 * blend]);
      if (blend < 1) out.push([AC[(sec + AC.length - 1) % AC.length], 0.8 * (1 - blend)]);
    }
    if (LK.arrivalTint > 0 && G.arrive && G.arrive.a > 0.01) out.push([G.arrive.ci, G.arrive.a * LK.arrivalTint * 2]);
    return out;
  }
  B.under = function (g, G, W, H, ps) {
    for (const [ci, a] of tintNow(G)) {
      if (a <= 0.004) continue;
      const gr = g.createRadialGradient(W / 2, H * 0.4, 0, W / 2, H * 0.4, Math.hypot(W, H) * 0.7);
      gr.addColorStop(0, col(ci, 1, 0.09 * a)); gr.addColorStop(1, col(ci, 1, 0.035 * a));
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
    }
    if (LK.layers > 0) layers(g, G, W, H, ps);
  };

  /* ---------- depth layers ---------- */
  // big faint shapes in two or three planes, drifting, with parallax against the cube
  const L = [];
  function seedLayers(W, H) {
    L.length = 0;
    for (let d = 0; d < 3; d++) for (let i = 0; i < 9; i++) {
      L.push({ d, x: Math.random() * (W + 400) - 200, y: Math.random() * (H + 300) - 150, r: (60 + Math.random() * 90) * (1 + d * 0.6), rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.15 });
    }
    L.W = W; L.H = H;
  }
  function layers(g, G, W, H, ps) {
    if (!L.length || L.W !== W || L.H !== H) seedLayers(W, H);
    const n = Math.round(LK.layers), dt = G.dt || 0.016, ang = (LK.driftAngle * Math.PI) / 180;
    g.save();
    for (const s of L) {
      if (s.d >= n) continue;
      const depth = 1 - s.d * 0.32;                     // near layer moves faster
      const sp = 10 * LK.layerSpeed * depth;
      s.x += Math.cos(ang) * sp * dt; s.y += Math.sin(ang) * sp * dt; s.rot += s.vr * dt * LK.layerSpeed;
      const R = s.r * LK.layerSize;
      if (s.x < -R * 2) s.x += W + R * 4; if (s.x > W + R * 2) s.x -= W + R * 4;
      if (s.y < -R * 2) s.y += H + R * 4; if (s.y > H + R * 2) s.y -= H + R * 4;
      const px = s.x - (ps.x - W / 2) * 0.04 * depth, py = s.y - (ps.y - H / 2) * 0.04 * depth;
      const a = LK.layerOpacity * (0.55 + 0.45 * depth);
      g.strokeStyle = `rgba(255,255,255,${a})`; g.fillStyle = `rgba(255,255,255,${a * 0.35})`;
      g.lineWidth = 1.5 + depth;
      g.beginPath();
      switch (LK.layerShape) {
        case 'ring': g.arc(px, py, R, 0, Math.PI * 2); break;
        case 'diamond': polyPath(g, px, py, R, 4, s.rot); break;
        case 'shard': polyPath(g, px, py, R, 3, s.rot); break;
        default: polyPath(g, px, py, R, 6, s.rot);
      }
      g.fill(); g.stroke();
    }
    g.restore();
  }

  /* ---------- beat ---------- */
  B.beatGlow = G => (LK.beatPulse > 0 && G.beatPhase !== undefined ? LK.beatPulse * Math.pow(1 - G.beatPhase, 4) : 0);

  /* ---------- the swap ripple's light on the hex floor ---------- */
  // called by draw.js with the hex lattice, so lit cells sit exactly on the pattern
  B.rippleLight = function (g, G, Lt, W, H, hexPath) {
    const R = G.rip; if (!R || LK.swapFx !== 'ripple' || LK.rippleLight <= 0) return;
    const k = R.t / R.life, rad = (1 - Math.pow(1 - k, 3)) * R.reach * G.view.k, fade = (1 - k) * (1 - k);
    const band = 32, { r, tw, th } = Lt;
    g.save(); g.lineWidth = LK.patternWidth * 1.5;
    const rows = Math.ceil(H / th) + 2, cols = Math.ceil(W / tw) + 2;
    for (let j = -1; j < rows; j++) for (let i = -1; i < cols; i++) {
      for (const [cx, cy] of [[Lt.x0 + i * tw, Lt.y0 + j * th], [Lt.x0 + i * tw + tw / 2, Lt.y0 + j * th + r * 1.5]]) {
        const d = Math.hypot(cx - R.sx, cy - R.sy), b = (d - rad) / band, w = Math.exp(-b * b) * fade * LK.rippleLight;
        if (w < 0.02) continue;
        g.strokeStyle = col(R.ci, 1.2, Math.min(0.6, w * 0.55));
        g.beginPath(); hexPath(g, cx, cy, r * 0.92); g.stroke();
        if (w > 0.25) { g.fillStyle = col(R.ci, 1.1, w * 0.04); g.fill(); }
      }
    }
    g.restore();
  };

  /* ---------- screen edges ---------- */
  B.edges = function (g, G, W, H) {
    const st = LK.edgeStyle; if (st === 'none' && !(LK.edgeGlow > 0)) return;
    const ci = G.player.colorIndex;
    let a = st === 'none' ? LK.edgeGlow : LK.edgeAmt;
    if (st === 'beat') a *= 0.35 + 0.65 * Math.pow(1 - (G.beatPhase || 0), 3);
    a *= 1 + G.swapFlash * 0.8;
    if (st === 'bars') {
      // thin bars of the level's colours along top and bottom, yours brightest
      const AC = G.activeColors, w = W / AC.length, h = 3;
      AC.forEach((c, i) => {
        g.fillStyle = col(c, 1.1, (c === ci ? 1 : 0.35) * a * 2);
        g.fillRect(i * w, 0, w, h); g.fillRect(i * w, H - h, w, h);
      });
      return;
    }
    const d = 34, c0 = col(ci, 1.1, Math.min(1, a)), c1 = col(ci, 1, 0);
    for (const [x0, y0, x1, y1, rx, ry, rw, rh] of [[0, 0, 0, d, 0, 0, W, d], [0, H, 0, H - d, 0, H - d, W, d], [0, 0, d, 0, 0, 0, d, H], [W, 0, W - d, 0, W - d, 0, d, H]]) {
      const gr = g.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, c0); gr.addColorStop(1, c1);
      g.fillStyle = gr; g.fillRect(rx, ry, rw, rh);
    }
  };

  /* ======================================================================
     PM.bend — the desktop's ripple shader, minus its square-grid lighting
     (the hex floor is lit in 2D above). Bends the frame at the ring and
     splits red / blue a touch from the centre out.
     ==================================================================== */
  const FS = `#version 300 es
precision highp float;
out vec4 o;
uniform sampler2D uScene;
uniform vec2 uRes; uniform float uDpr, uCA, uBend, uLight;
uniform vec4 uRip; uniform vec3 uCol;
void main(){
  vec2 fr = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 d = fr - uRip.xy; float r = length(d);
  float bnd = (r - uRip.z) / (30. * uDpr);
  float ring = exp(-bnd * bnd) * uRip.w;
  vec2 st = (fr - d / max(r, 1.) * ring * 10. * uDpr * uBend) / uRes;
  vec2 off = (st - .5) * (uCA + ring * .3) * .012;
  vec3 c = vec3(texture(uScene, st + off).r, texture(uScene, st).g, texture(uScene, st - off).b);
  /* as desktop: the floor's own lines take the new colour as the ring passes (brighter than the floor,
     dimmer than hazards and the cube), so it works on every row's pattern */
  float lum = max(c.r, max(c.g, c.b)), m = 1. - smoothstep(.28, .38, lum);
  c += uCol * ring * (smoothstep(.1, .16, lum) * 1.1 + .045) * m * uLight;
  o = vec4(c, 1.);
}`;
  const rgbs = {}, rgbOf = ci => rgbs[ci] || (rgbs[ci] = (() => {
    const x = document.createElement('canvas').getContext('2d'); x.fillStyle = col(ci, 1.25);
    const m = /#(..)(..)(..)/.exec(x.fillStyle); return m ? [1, 2, 3].map(i => parseInt(m[i], 16) / 255) : [1, 1, 1];
  })());
  const P = PM.bend = {
    ok: true, gl: null, cv: null, shown: false, ca: 0,
    present(G, src) {
      const R = G.rip;
      const want = R && LK.swapFx === 'ripple' && LK.swapBend && this.ok && (G.state === 'play' || G.state === 'dead');
      this.ca = Math.max(0, this.ca - (G.dt || 0.016) * 4 * this.ca);
      if (!want) return this.show(false);
      if (!this.gl && !this.init(src)) return;
      const gl = this.gl;
      if (this.cv.width !== src.width || this.cv.height !== src.height) { this.cv.width = src.width; this.cv.height = src.height; }
      gl.bindTexture(gl.TEXTURE_2D, this.tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
      gl.viewport(0, 0, src.width, src.height);
      const k = R.t / R.life, dpr = G.dpr;
      gl.uniform2f(this.u.uRes, src.width, src.height);
      gl.uniform1f(this.u.uDpr, dpr);
      gl.uniform1f(this.u.uCA, this.ca * LK.colorSplit);
      gl.uniform1f(this.u.uBend, LK.bendAmt);
      gl.uniform1f(this.u.uLight, LK.bendLight);
      gl.uniform3fv(this.u.uCol, rgbOf(R.ci));
      gl.uniform4f(this.u.uRip, R.sx * dpr, R.sy * dpr, (1 - Math.pow(1 - k, 3)) * R.reach * G.view.k * dpr, 0.5 * (1 - k) * (1 - k));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      this.show(true);
    },
    kick() { this.ca = Math.max(this.ca, 0.08); },
    show(on) { if (this.shown === on) return; this.shown = on; if (this.cv) this.cv.style.display = on ? 'block' : 'none'; },
    init(src) {
      const cv = document.createElement('canvas');
      cv.style.cssText = 'display:none;position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:1;';
      src.after(cv);
      const gl = cv.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false });
      if (!gl) { cv.remove(); this.ok = false; return false; }
      cv.addEventListener('webglcontextlost', e => { e.preventDefault(); this.ok = false; this.show(false); });
      const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
      const p = gl.createProgram();
      try {
        gl.attachShader(p, sh(gl.VERTEX_SHADER, '#version 300 es\nin vec2 p;void main(){gl_Position=vec4(p,0,1);}'));
        gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS));
        gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p);
        if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      } catch (e) { console.warn('[bend]', e.message); cv.remove(); this.ok = false; return false; }
      gl.useProgram(p);
      this.u = {}; for (const n of ['uRes', 'uDpr', 'uCA', 'uBend', 'uRip', 'uLight', 'uCol']) this.u[n] = gl.getUniformLocation(p, n);
      const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      this.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.tex);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      gl.uniform1i(gl.getUniformLocation(p, 'uScene'), 0);
      this.cv = cv; this.gl = gl;
      return true;
    },
  };
})();
