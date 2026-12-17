/* Ignara · v3 Light Mode: 55px Fixed Header (Card bend on real scrolled text) + Liquid Glass Sweep Button.
   Card & GlassActionButton: MIT © 2026 Bilal Abdullah Gürşen (bilalgursen/liquid-glass).
   Sweep wave: Distortion Waves, MIT © 2026 Jakub Antalik. Zero dependencies, WebGL1. */
(function () {
  'use strict';
  var RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var DPR = Math.min(devicePixelRatio || 1, 2);
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  function stepSpring(s, target, p, dt) {
    var f = -p.omega * p.omega * (s.x - target) - 2 * p.zeta * p.omega * s.v;
    s.v += f * dt; s.x += s.v * dt;
    if (Math.abs(s.x - target) < 1e-4 && Math.abs(s.v) < 1e-4) { s.x = target; s.v = 0; return false; }
    return true;
  }
  function sh(gl, type, src) {
    var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw gl.getShaderInfoLog(s);
    return s;
  }
  function prog(gl, fs) {
    var p = gl.createProgram();
    gl.attachShader(p, sh(gl, gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'));
    gl.attachShader(p, sh(gl, gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p); gl.useProgram(p);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    var l = gl.getAttribLocation(p, 'a'); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0);
    var U = {}; return function (n) { return U[n] || (U[n] = gl.getUniformLocation(p, n)); };
  }

  /* ================= MENU DRAWER ================= */
  var menuBtn = document.getElementById('menuBtn'), drawer = document.getElementById('drawer');
  menuBtn.addEventListener('click', function () {
    var open = menuBtn.getAttribute('aria-expanded') === 'true';
    menuBtn.setAttribute('aria-expanded', String(!open));
    drawer.hidden = open;
  });
  drawer.addEventListener('click', function (e) {
    if (e.target.tagName === 'A') { menuBtn.setAttribute('aria-expanded', 'false'); drawer.hidden = true; }
  });

  /* ================= 1. FIXED 55px HEADER (CARD BEND OVER SCROLLED TEXT) ================= */
  var hdr = document.getElementById('siteHeader'), hdrGl = document.getElementById('hdrGl');
  var bendOn = document.getElementById('bendOn'), alwaysOn = document.getElementById('alwaysOn'), power = document.getElementById('power');
  var page = document.getElementById('page');

  var HDR_FS = [
    'precision mediump float;',
    'uniform sampler2D T;',
    'uniform vec2 R, TS;',      // R = header CSS px, TS = baked document CSS px
    'uniform float D, SY, K;',  // D = DPR, SY = scrollY, K = bend strength
    'vec3 sampleDoc(vec2 p){',
    '  vec2 uv = vec2(p.x / TS.x, (p.y + SY) / TS.y);',
    '  if(uv.x < 0. || uv.x > 1. || uv.y < 0. || uv.y > 1.) return vec3(1.);',
    '  return texture2D(T, uv).rgb;',
    '}',
    'void main(){',
    '  vec2 p = vec2(gl_FragCoord.x, R.y * D - gl_FragCoord.y) / D;',
    '  vec2 h = R * 0.5;',
    '  float edgeY = min(p.y, R.y - p.y);',
    '  float ratio = clamp(1.0 - edgeY / (0.7 * h.y), 0.0, 1.0);',
    '  float k = pow(ratio, 4.2) * K;',
    '  float dirY = p.y < h.y ? 1.0 : -1.0;',
    '  vec2 pull = vec2(-(p.x - h.x) / max(R.x, 1.0) * 6.0, dirY * 14.5) * k;',
    '  vec3 col;',
    '  if(k > 0.002){',
    '    col.r = sampleDoc(p + pull * 1.12).r;',
    '    col.g = sampleDoc(p + pull).g;',
    '    col.b = sampleDoc(p + pull * 0.88).b;',
    '  } else {',
    '    col = sampleDoc(p);',
    '  }',
    '  gl_FragColor = vec4(col, 1.0);',
    '}'
  ].join('\n');

  var hgl = hdrGl.getContext('webgl', { antialias: false, alpha: false, preserveDrawingBuffer: false });
  var hu = hgl && prog(hgl, HDR_FS);
  var hTex = hgl && hgl.createTexture();
  var docW = innerWidth, docH = 2000, hdrW = innerWidth, hdrH = 55;
  var bakeCount = 0, lastBakeMs = 0;

  function drawRounded(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  function bakePage() {
    if (!hgl) return;
    var t0 = performance.now();
    var sy = scrollY;
    var hr = hdr.getBoundingClientRect();
    hdrW = Math.max(1, hr.width); hdrH = Math.max(1, hr.height);
    hdrGl.width = Math.round(hdrW * DPR); hdrGl.height = Math.round(hdrH * DPR);
    hgl.viewport(0, 0, hdrGl.width, hdrGl.height);

    docW = document.documentElement.clientWidth;
    docH = Math.max(document.documentElement.scrollHeight, innerHeight);
    var maxTex = Math.min(hgl.getParameter(hgl.MAX_TEXTURE_SIZE) || 4096, 8192);
    var sc = Math.min(DPR, maxTex / docH, maxTex / docW);
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(docW * sc));
    c.height = Math.max(1, Math.round(docH * sc));
    var ctx = c.getContext('2d');
    ctx.scale(sc, sc);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, docW, docH);

    // Paint colored chips, callouts, control bar, quotes, and sweep card box
    var boxes = page.querySelectorAll('.bar, .chip, .callout, .pull, .pay, .jump');
    for (var bi = 0; bi < boxes.length; bi++) {
      var el = boxes[bi], br = el.getBoundingClientRect();
      if (br.width < 1 || br.height < 1) continue;
      var st = getComputedStyle(el);
      var bx = br.left, by = br.top + sy;
      if (el.classList.contains('pull')) {
        ctx.fillStyle = '#171717';
        ctx.fillRect(bx, by, 3, br.height);
        continue;
      }
      var rad = parseFloat(st.borderTopLeftRadius) || 0;
      if (st.backgroundColor && st.backgroundColor !== 'rgba(0, 0, 0, 0)' && st.backgroundColor !== 'transparent') {
        ctx.fillStyle = st.backgroundColor;
        drawRounded(ctx, bx, by, br.width, br.height, rad);
        ctx.fill();
      }
      var bw = parseFloat(st.borderTopWidth) || 0;
      if (bw > 0 && st.borderTopColor !== 'rgba(0, 0, 0, 0)') {
        ctx.strokeStyle = st.borderTopColor; ctx.lineWidth = bw;
        drawRounded(ctx, bx + bw * 0.5, by + bw * 0.5, br.width - bw, br.height - bw, rad);
        ctx.stroke();
      }
    }

    // Paint every visible line of text in #page at its exact browser-computed (x, y) via Range
    var walker = document.createTreeWalker(page, NodeFilter.SHOW_TEXT, null);
    var range = document.createRange();
    var node;
    ctx.textBaseline = 'alphabetic';
    while ((node = walker.nextNode())) {
      var txt = node.nodeValue;
      if (!txt || !txt.trim()) continue;
      var par = node.parentElement;
      if (!par || par.closest('.sr, .abtn__sizer, script, style')) continue;
      var cs = getComputedStyle(par);
      if (cs.visibility === 'hidden' || cs.display === 'none' || parseFloat(cs.opacity) < 0.05) continue;

      ctx.font = cs.fontStyle + ' ' + cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
      ctx.fillStyle = cs.color;
      var m = ctx.measureText('Mg');
      var asc = m.actualBoundingBoxAscent || parseFloat(cs.fontSize) * 0.78;
      var desc = m.actualBoundingBoxDescent || parseFloat(cs.fontSize) * 0.2;

      // Group word tokens by their rendered line top so wrapped lines match HTML to the pixel
      var re = /\S+/g, match, lineTop = null, lineX = 0, lineH = 0, lineBuf = '';
      var flush = function () {
        if (!lineBuf) return;
        var baseY = lineTop + sy + (lineH + asc - desc) * 0.5;
        ctx.fillText(lineBuf, lineX, baseY);
        lineBuf = '';
      };
      while ((match = re.exec(txt))) {
        range.setStart(node, match.index);
        range.setEnd(node, match.index + match[0].length);
        var wr = range.getBoundingClientRect();
        if (wr.width < 0.5 || wr.height < 0.5) continue;
        var topQ = Math.round(wr.top);
        if (lineTop === null || Math.abs(topQ - lineTop) > 3) {
          flush();
          lineTop = wr.top; lineX = wr.left; lineH = wr.height; lineBuf = match[0];
        } else {
          lineBuf += ' ' + match[0];
        }
      }
      flush();
    }

    hgl.bindTexture(hgl.TEXTURE_2D, hTex);
    hgl.texParameteri(hgl.TEXTURE_2D, hgl.TEXTURE_WRAP_S, hgl.CLAMP_TO_EDGE);
    hgl.texParameteri(hgl.TEXTURE_2D, hgl.TEXTURE_WRAP_T, hgl.CLAMP_TO_EDGE);
    hgl.texParameteri(hgl.TEXTURE_2D, hgl.TEXTURE_MIN_FILTER, hgl.LINEAR);
    hgl.texParameteri(hgl.TEXTURE_2D, hgl.TEXTURE_MAG_FILTER, hgl.LINEAR);
    hgl.texImage2D(hgl.TEXTURE_2D, 0, hgl.RGBA, hgl.RGBA, hgl.UNSIGNED_BYTE, c);
    bakeCount++;
    lastBakeMs = +(performance.now() - t0).toFixed(1);
    drawHeader();
  }

  function drawHeader() {
    if (!hgl) return;
    var sy = scrollY;
    hdr.dataset.scrolled = sy > 4 ? 'true' : 'false';
    hdr.dataset.force = alwaysOn.checked ? 'true' : 'false';
    hgl.uniform2f(hu('R'), hdrW, hdrH);
    hgl.uniform2f(hu('TS'), docW, docH);
    hgl.uniform1f(hu('D'), DPR);
    hgl.uniform1f(hu('SY'), sy);
    hgl.uniform1f(hu('K'), bendOn.checked ? +power.value : 0);
    hgl.drawArrays(hgl.TRIANGLES, 0, 3);
  }

  var resizeTimer = 0;
  if (hgl) {
    addEventListener('scroll', drawHeader, { passive: true });
    bendOn.addEventListener('change', drawHeader);
    alwaysOn.addEventListener('change', drawHeader);
    power.addEventListener('input', drawHeader);
    addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(bakePage, 140);
    });
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(bakePage);
    } else {
      addEventListener('load', bakePage);
    }
    bakePage();
  } else {
    document.getElementById('bendNote').textContent = 'WebGL no disponible: el header muestra solo el vidrio esmerilado.';
  }

  /* ================= 2. SWEEP GRID (13×7 radial fade from /docs/sweep) ================= */
  var payGrid = document.getElementById('payGrid');
  for (var r = 0; r < 7; r++) {
    for (var col = 0; col < 13; col++) {
      var cell = document.createElement('span');
      cell.className = 'grid__c';
      var dist = Math.hypot((col - 6) / 6.5, (r - 3) / 3.5);
      cell.style.opacity = clamp((1 - dist) / 0.45, 0, 1).toFixed(3);
      payGrid.appendChild(cell);
    }
  }

  /* ================= 3. LIQUID GLASS ACTION BUTTON (tinted + gooey droplet + springs + glow + pull) ================= */
  var btn = document.getElementById('payBtn'), btnGl = document.getElementById('btnGl');
  var btnMask = document.getElementById('btnMask'), btnSizer = document.getElementById('btnSizer');
  var btnLabel = document.getElementById('btnLabel'), btnStatus = document.getElementById('btnStatus');
  var amount = document.getElementById('amount'), sub = document.getElementById('sub'), pay = document.getElementById('pay');

  var BTN_FS = [
    'precision highp float;',
    'uniform vec2 RES, HALF, CTR, PTR, GLOWP, LIGHTP;',
    'uniform float DPR, BODYX, BEVEL, GLOWA, GLOWR, LIGHTA, LIGHTR, LMIX;',
    'uniform vec3 DROP, FILL;',   // DROP = (x, r, k)
    'float rr(vec2 p, vec2 b, float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}',
    'float melt(float a, float b, float k){float h=clamp(.5+.5*(a-b)/k,0.,1.);return mix(a,b,h)-k*h*(1.-h);}',
    'float shape(vec2 p){',
    '  float body = rr(p - vec2(BODYX, 0.), HALF, HALF.y);',
    '  if(DROP.y > 0.){',
    '    float d = length(p - vec2(DROP.x, 0.)) - DROP.y;',
    '    body = melt(d, body, max(DROP.z, 0.001));',
    '  }',
    '  return body;',
    '}',
    'float dim(float k){return pow(clamp(k,0.,1.), 1./2.2);}',
    'float heightAt(vec2 p){',
    '  float t = pow(clamp(-shape(p) / BEVEL, 0., 1.), 1./1.4);',
    '  return sqrt(1. - (1. - t)*(1. - t));',
    '}',
    'void main(){',
    '  vec2 px = vec2(gl_FragCoord.x, RES.y - gl_FragCoord.y) / DPR;',
    '  vec2 p = px - CTR;',
    '  float dist = shape(p);',
    '  float aa = 1.0 / DPR;',
    '  float mask = 1. - smoothstep(-aa, aa, dist);',
    '  // Soft drop shadow beneath the metaball silhouette on white light-mode page',
    '  float sd = shape(p - vec2(0., 5.5));',
    '  float shA = (1. - smoothstep(-2., 18., sd)) * 0.22;',
    '  float sd2 = shape(p - vec2(0., 1.8));',
    '  shA = max(shA, (1. - smoothstep(-1., 5.5, sd2)) * 0.14);',
    '  vec4 outCol = vec4(0., 0., 0., shA);',
    '  if(mask <= 0.001){ gl_FragColor = outCol; return; }',
    '  // Surface normal from heightfield',
    '  float e = 0.8;',
    '  vec2 g = vec2(heightAt(p + vec2(e, 0.)) - heightAt(p - vec2(e, 0.)), heightAt(p + vec2(0., e)) - heightAt(p - vec2(0., e))) / (2. * e);',
    '  vec3 n = normalize(vec3(-g * 12., 1.));',
    '  vec2 sg = vec2(shape(p + vec2(e, 0.)) - shape(p - vec2(e, 0.)), shape(p + vec2(0., e)) - shape(p - vec2(0., e))) / (2. * e); vec2 dir = sg / sqrt(dot(sg, sg) + 0.08);',
    '  float up = clamp(-dir.y, 0., 1.), down = clamp(dir.y, 0., 1.), right = clamp(dir.x, 0., 1.), left = clamp(-dir.x, 0., 1.);',
    '  vec3 glass = FILL;',
    '  // Subtle top glass reflection + inner bevel shading (engine.ts)',
    '  float depth = clamp(-dist / BEVEL, 0., 1.);',
    '  float innerBand = smoothstep(-BEVEL * 0.19, -BEVEL * 0.024, dist);',
    '  glass *= dim(1. - innerBand * (up * 0.45 + left * 0.3 + right * 0.18 + down * 0.1) * 0.55);',
    '  float hx = (dist + BEVEL * 0.45) / (BEVEL * 0.26);',
    '  glass *= dim(1. - exp(-hx * hx) * (right * 0.4 + up * 0.25 + left * 0.2 + down * 0.15) * 0.35);',
    '  // Top glossy sheen',
    '  float topSheen = smoothstep(0.0, -HALF.y * 0.85, p.y) * (1. - smoothstep(0.0, HALF.y * 0.65, -dist - 2.));',
    '  glass += vec3(1.) * topSheen * 0.09;',
    '  // Specular rim light + fresnel leaning toward pointer',
    '  float fresnel = pow(clamp(1. - n.z, 0., 1.), 5.0);',
    '  float rimW = max(1.1 / DPR, 1.0);',
    '  float rimLine = 1. - smoothstep(0., rimW * 1.7, abs(dist + rimW * 1.3));',
    '  vec2 lDir = normalize(PTR - p + 1e-4);',
    '  float studio = up * up * 0.75 + right * right * 0.55 + left * left * 0.45 + down * down * 0.25;',
    '  float aimed = pow(clamp(dot(dir, lDir), 0., 1.), 2.) * 0.95 + pow(clamp(-dot(dir, lDir), 0., 1.), 2.) * 0.4;',
    '  float rimDir = mix(studio, aimed, LMIX * 0.55);',
    '  glass += vec3(1.) * (rimLine * rimDir * 0.48 + fresnel * 0.28);',
    '  // Warm caustic along bottom edge',
    '  glass += vec3(1., 0.93, 0.86) * smoothstep(0.55, 0.98, depth) * down * 0.09;',
    '  // GLOW: press / pulse luminance lift (L^(1 / (1 + glow)))',
    '  if(GLOWA > 0.001){',
    '    float gd = length(p - GLOWP) / max(GLOWR, 1.);',
    '    float gAt = GLOWA * exp(-gd * gd * 2.2);',
    '    float lum = max(dot(glass, vec3(0.2126, 0.7152, 0.0722)), 0.025);',
    '    glass *= pow(lum, 1. / (1. + gAt)) / lum;',
    '  }',
    '  // LIGHT: soft white spot directly under held pointer (light mode strength 0.30)',
    '  if(LIGHTA > 0.001){',
    '    float w = LIGHTA * max(1. - length(p - LIGHTP) / max(LIGHTR, 1.), 0.);',
    '    glass = mix(glass, vec3(1.), clamp(w, 0., 0.42));',
    '  }',
    '  vec4 fg = vec4(clamp(glass, 0., 1.), 1.);',
    '  vec4 res = mix(outCol, fg, mask);',
    '  gl_FragColor = vec4(res.rgb * res.a, res.a);',
    '}'
  ].join('\n');

  var bgl = btnGl.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false });
  var bu = bgl && prog(bgl, BTN_FS);
  if (bgl) btn.dataset.glassReady = '';

  // Springs & physics state (exact numbers from engine.ts SPRINGS, PULL, GLOW, LIGHT & glass-layer.tsx)
  var SP = {
    press: { omega: 16, zeta: 0.6 },
    hoverX: { omega: 17, zeta: 0.42 },
    hoverY: { omega: 12, zeta: 0.34 },
    dropOut: { omega: 5, zeta: 0.72 },
    dropIn: { omega: 13, zeta: 0.7 },
    pullRel: { omega: 14, zeta: 0.48 }
  };
  var sPress = { x: 0, v: 0 }, sGrowX = { x: 0, v: 0 }, sGrowY = { x: 0, v: 0 }, sScale = { x: 1, v: 0 };
  var sDrop = { x: 1, v: 0 }, sPullX = { x: 0, v: 0 }, sPullY = { x: 0, v: 0 };
  var hovered = false, pressed = false, held = false, touched = false;
  var ptrX = 0, ptrY = 0, ptrMix = 0, downX = 0, downY = 0, pullTx = 0, pullTy = 0;
  var glowA = 0, glowHold = 0, glowR = 80, glowPx = 0, glowPy = 0;
  var lightA = 0, lightPx = 0, lightPy = 0;
  var settle = 0, bend = 0, bendFrom = 0;
  var cDark = [23 / 255, 23 / 255, 23 / 255], cGreen = [48 / 255, 209 / 255, 88 / 255];
  var cFrom = cDark, cTo = cDark, colorT = 1;
  var btnRaf = 0, btnLast = 0, btnW = 160, btnH = 48;
  var PADX = 28, PADT = 22, PADB = 42;

  function wakeBtn() {
    if (!bgl || btnRaf) return;
    btnLast = performance.now();
    btnRaf = requestAnimationFrame(stepBtn);
  }

  function triggerGlow(lx, ly) {
    glowPx = lx; glowPy = ly;
    glowA = Math.min(glowA + 3.55, 3.55 * 2);
    glowR = btnH * 1.65;
    glowHold = 0.2;
    wakeBtn();
  }

  function triggerPulse(holdSec) {
    if (RM) return;
    settle = holdSec;
    if (hovered) { sGrowX.v += 24; sGrowY.v += 20; }
    triggerGlow(0, 0);
    wakeBtn();
  }

  function syncLabelWidth(text) {
    btnSizer.textContent = text;
    btnMask.style.width = btnSizer.offsetWidth + 'px';
  }
  syncLabelWidth('Pay now');

  function setBtnLabel(text) {
    syncLabelWidth(text);
    if (!touched || RM) {
      btnLabel.textContent = text;
      return;
    }
    var frag = document.createDocumentFragment();
    var chars = Array.from(text);
    for (var i = 0; i < chars.length; i++) {
      var sp = document.createElement('span');
      sp.className = 'abtn__ch';
      sp.style.setProperty('--c', i);
      sp.textContent = chars[i] === ' ' ? '\u00a0' : chars[i];
      frag.appendChild(sp);
    }
    btnLabel.textContent = '';
    btnLabel.appendChild(frag);
  }

  function setColorTarget(rgb) {
    cFrom = [lerp(cFrom[0], cTo[0], colorT), lerp(cFrom[1], cTo[1], colorT), lerp(cFrom[2], cTo[2], colorT)];
    cTo = rgb; colorT = 0; wakeBtn();
  }

  function setState(st, text, said) {
    btn.dataset.state = st;
    btn.setAttribute('aria-busy', st === 'pending' ? 'true' : 'false');
    setBtnLabel(text);
    btnStatus.textContent = said || '';
    setColorTarget(st === 'success' ? cGreen : cDark);
    wakeBtn();
  }

  function localPtr(e) {
    var r = btn.getBoundingClientRect();
    return [e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2)];
  }

  btn.addEventListener('pointerenter', function (e) {
    if (e.pointerType === 'mouse') {
      hovered = true;
      var p = localPtr(e); ptrX = p[0]; ptrY = p[1];
      wakeBtn();
    }
  });
  btn.addEventListener('pointerleave', function () { hovered = false; wakeBtn(); });
  btn.addEventListener('pointerdown', function (e) {
    if (btn.dataset.state !== 'idle') return;
    pressed = true; held = true;
    var p = localPtr(e);
    ptrX = lightPx = p[0]; ptrY = lightPy = p[1];
    downX = e.clientX; downY = e.clientY;
    triggerGlow(p[0], p[1]);
    try { btn.setPointerCapture(e.pointerId); } catch (_) {}
    wakeBtn();
  });
  btn.addEventListener('pointermove', function (e) {
    var p = localPtr(e); ptrX = p[0]; ptrY = p[1];
    if (held) {
      var dx = e.clientX - downX, dy = e.clientY - downY;
      var maxR = Math.min(3 + 0.04 * btnW, 10);
      pullTx = maxR * Math.tanh(dx * 0.55 / Math.max(maxR, 1));
      pullTy = maxR * Math.tanh(dy * 0.55 / Math.max(maxR, 1));
      lightPx = p[0]; lightPy = p[1];
    }
    if (hovered || held) wakeBtn();
  });
  function releasePtr() {
    if (!pressed && !held) return;
    pressed = false; held = false; pullTx = 0; pullTy = 0;
    wakeBtn();
  }
  btn.addEventListener('pointerup', releasePtr);
  btn.addEventListener('pointercancel', releasePtr);

  function stepBtn(now) {
    btnRaf = 0;
    var dt = Math.min((now - btnLast) / 1000, 0.05);
    btnLast = now;

    btnW = btn.offsetWidth || 160;
    btnH = btn.offsetHeight || 48;
    var maxScale = 1 + 12 / Math.max(btnW, 1);

    var greeting = settle > 0;
    settle = Math.max(0, settle - dt);
    var hov = hovered || greeting ? 1 : 0;
    var down = pressed || held || greeting;
    var targetScale = down ? Math.min(1.08, maxScale) : hov ? Math.min(1.04, maxScale) : 1;

    var active = false;
    active = stepSpring(sPress, down ? 1 : 0, SP.press, dt) || active;
    active = stepSpring(sGrowX, hov, SP.hoverX, dt) || active;
    active = stepSpring(sGrowY, hov, SP.hoverY, dt) || active;
    active = stepSpring(sScale, targetScale, SP.press, dt) || active;
    var apart = btn.dataset.state === 'idle' && !pressed;
    active = stepSpring(sDrop, apart ? 1 : 0, apart ? SP.dropOut : SP.dropIn, dt) || active;

    // Pull rubber-band follow / spring-back
    if (held) {
      var kF = 1 - Math.exp(-dt / (0.18 + 5e-4 * btnW));
      sPullX.x += (pullTx - sPullX.x) * kF; sPullY.x += (pullTy - sPullY.x) * kF;
      sPullX.v = 0; sPullY.v = 0; active = true;
    } else {
      active = stepSpring(sPullX, 0, SP.pullRel, dt) || active;
      active = stepSpring(sPullY, 0, SP.pullRel, dt) || active;
    }

    // Pulse bend on content (--glass-bend)
    bend = clamp(bend + ((greeting ? 1 : 0) - bend) * Math.min(1, dt * (greeting ? 30 : 5)), 0, 1);
    if (!greeting && bend < 0.004) bend = 0;
    bendFrom = clamp(bendFrom + (hov - bendFrom) * Math.min(1, dt * (hov > bendFrom ? 4 : 12)), 0, 1);
    if (bend > 0) {
      var by = bend * 0.5 * 2 * 0.08;
      var bx = 1 + (by * (sGrowX.x - bendFrom) * btnH) / Math.max(btnW, 1);
      var bY = 1 + by * (sGrowY.x - bendFrom);
      btn.style.setProperty('--glass-bend', bx.toFixed(4) + ' ' + bY.toFixed(4));
      active = true;
    } else {
      btn.style.removeProperty('--glass-bend');
    }

    // Host scale + pull rubber-band transform
    var stretchX = 1 + clamp(0.5 * Math.abs(sPullX.x) / Math.max(btnW, 1), 0, 0.12);
    var stretchY = 1 + clamp(0.5 * Math.abs(sPullY.x) / Math.max(btnH, 1), 0, 0.12);
    var sx = sScale.x * stretchX / Math.sqrt(stretchY);
    var sy = sScale.x * stretchY / Math.sqrt(stretchX);
    btn.style.translate = (Math.abs(sPullX.x) > 0.05 || Math.abs(sPullY.x) > 0.05) ? sPullX.x.toFixed(2) + 'px ' + sPullY.x.toFixed(2) + 'px' : '';
    btn.style.scale = (Math.abs(sx - 1) > 0.0005 || Math.abs(sy - 1) > 0.0005) ? sx.toFixed(4) + ' ' + sy.toFixed(4) : '';

    // GLOW decay & spread
    if (glowA > 0.002) {
      if (glowHold > 0) { glowHold = Math.max(0, glowHold - dt); }
      else {
        glowA *= Math.exp(-dt * 5.5);
        glowR += (btnH * (1.65 + 3.0) - glowR) * Math.min(1, dt * 5);
      }
      if (glowA < 0.002) glowA = 0;
      active = true;
    }
    // LIGHT under held finger
    var lTarget = pressed || held ? 0.30 : 0;
    if (Math.abs(lightA - lTarget) > 0.002) {
      lightA += (lTarget - lightA) * Math.min(1, dt * (lTarget > lightA ? 14 : 6));
      active = true;
    } else lightA = lTarget;

    var pmT = hovered || held ? 1 : 0;
    if (Math.abs(ptrMix - pmT) > 0.005) { ptrMix += (pmT - ptrMix) * Math.min(1, dt * 10); active = true; }
    else ptrMix = pmT;

    if (1 - colorT > 0.004) { colorT += (1 - colorT) * Math.min(1, dt * 14); active = true; }
    else colorT = 1;

    // Resize canvas backing store to host + padding
    var cw = Math.ceil(btnW + PADX * 2), ch = Math.ceil(btnH + PADT + PADB);
    btnGl.style.left = -PADX + 'px'; btnGl.style.top = -PADT + 'px';
    btnGl.style.width = cw + 'px'; btnGl.style.height = ch + 'px';
    var pw = Math.round(cw * DPR), ph = Math.round(ch * DPR);
    if (btnGl.width !== pw || btnGl.height !== ph) { btnGl.width = pw; btnGl.height = ph; }

    // Geometry: pill body + gooey separating droplet (exact glass-layer.tsx math)
    var t = clamp(sDrop.x, 0, 1.06);
    var grow = btnH * 0.08 / Math.max(sScale.x, 0.5);
    var hy = btnH / 2 + grow * sGrowY.x;
    var pull = btnH * 1.25 * t;  // height * (1 + DROPLET_GAP 0.25)
    var bodyW = Math.max(btnH, btnW - pull);
    var bodyX = -pull / 2;
    var dropX = btnW / 2 - btnH / 2 + grow * lerp(sGrowX.x - sGrowY.x, sGrowX.x * 0.5, smooth(0, 0.15, t));
    var dropR = t > 0.002 ? hy : 0;
    var bridge = btnH * 0.34 * smooth(0, 0.15, t) * (1 - smooth(0.8, 1, t));
    var fill = [lerp(cFrom[0], cTo[0], colorT), lerp(cFrom[1], cTo[1], colorT), lerp(cFrom[2], cTo[2], colorT)];

    bgl.viewport(0, 0, pw, ph);
    bgl.clearColor(0, 0, 0, 0);
    bgl.clear(bgl.COLOR_BUFFER_BIT);
    bgl.uniform2f(bu('RES'), pw, ph);
    bgl.uniform2f(bu('HALF'), bodyW / 2 + grow * sGrowX.x, hy);
    bgl.uniform2f(bu('CTR'), PADX + btnW / 2, PADT + btnH / 2);
    bgl.uniform2f(bu('PTR'), ptrX, ptrY);
    bgl.uniform2f(bu('GLOWP'), glowPx, glowPy);
    bgl.uniform2f(bu('LIGHTP'), lightPx, lightPy);
    bgl.uniform1f(bu('DPR'), DPR);
    bgl.uniform1f(bu('BODYX'), bodyX);
    bgl.uniform1f(bu('BEVEL'), lerp(btnH * 0.42, btnH * 0.62, clamp(sPress.x, 0, 1)));
    bgl.uniform1f(bu('GLOWA'), glowA);
    bgl.uniform1f(bu('GLOWR'), glowR);
    bgl.uniform1f(bu('LIGHTA'), lightA);
    bgl.uniform1f(bu('LIGHTR'), clamp(btnW * 0.9, 36, 180));
    bgl.uniform1f(bu('LMIX'), ptrMix);
    bgl.uniform3f(bu('DROP'), dropX, dropR, bridge);
    bgl.uniform3f(bu('FILL'), fill[0], fill[1], fill[2]);
    bgl.drawArrays(bgl.TRIANGLES, 0, 3);

    if (active || greeting) btnRaf = requestAnimationFrame(stepBtn);
  }
  if (bgl) wakeBtn();

  /* ================= 4. SWEEP WAVE (Distortion Waves center type, light mode) ================= */
  var W = {
    anticipation: .25, travel: 3.43, linger: -.35, rimFade: 2.51, hairlineLinger: .96, hairlineFade: 3, particleLife: 3.93,
    inhale: 33.6, swell: 13.2, lead: 78, tail: 180, strength: .6, rimStrength: .6, rimWidth: 14, rimSoftness: 205.8,
    hairlineWidth: 1.5
  };
  W.duration = W.anticipation + Math.max(W.travel * .6, W.linger + W.rimFade, W.linger + W.hairlineLinger + W.hairlineFade, W.particleLife);
  function bez(x1, y1, x2, y2) {
    function b(s, a, c) { var r = 1 - s; return 3 * r * r * s * a + 3 * r * s * s * c + s * s * s; }
    return function (x) {
      if (x <= 0) return 0; if (x >= 1) return 1;
      var lo = 0, hi = 1;
      for (var i = 0; i < 24; i++) { var s = (lo + hi) / 2; if (b(s, x1, x2) < x) lo = s; else hi = s; }
      return b((lo + hi) / 2, y1, y2);
    };
  }
  var EASE = bez(.22, 1, .36, 1), RIM_EASE = bez(.42, 0, .58, 1);
  var G = ['#009646', '#35ba00', '#8ceb5a', '#c4ff78'].map(function (h) { var v = parseInt(h.slice(1), 16); return [v >> 16 & 255, v >> 8 & 255, v & 255]; });
  function bl(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function lab(c) {
    var f = function (v) { v /= 255; return v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); };
    var r = f(c[0]), g = f(c[1]), b = f(c[2]);
    var l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b);
    var m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b);
    var s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
    return [.2104542553 * l + .793617785 * m - .0040720468 * s, 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, .0259040371 * l + .7827717662 * m - .808675766 * s];
  }
  var PAL = [G[1], G[2], G[0], G[3], G[1], bl(G[2], G[3], .5), bl(G[1], G[0], .5)].map(lab), AHEAD = lab(G[3]), BEHIND = lab(G[0]);

  var WAVE_FS = [
    'precision highp float;',
    'uniform vec2 S;uniform float D,K,RAD,GLOW,RIM,CLR,HCLR,TIME,HW,FLY,SPK;uniform vec2 O;uniform vec4 HB;',
    'uniform vec3 P0,P1,P2,P3,P4,P5,P6,AH,BH;',
    'const float PI=3.14159265;',
    'vec3 pal(float u){float x=fract(u)*7.;float m=fract(x);m=m*m*(3.-2.*m);int i=int(floor(x));',
    ' vec3 a=i==0?P0:i==1?P1:i==2?P2:i==3?P3:i==4?P4:i==5?P5:P6;vec3 b=i==0?P1:i==1?P2:i==2?P3:i==3?P4:i==4?P5:i==5?P6:P0;return mix(a,b,m);}',
    'vec3 rgb(vec3 c){float l=c.x+.3963377774*c.y+.2158037573*c.z,m=c.x-.1055613458*c.y-.0638541728*c.z,s=c.x-.0894841775*c.y-1.291485548*c.z;l=l*l*l;m=m*m*m;s=s*s*s;',
    ' vec3 v=vec3(4.0767416621*l-3.3077115913*m+.2309699292*s,-1.2684380046*l+2.6097574011*m-.3413193965*s,-.0041960863*l-.7034186147*m+1.707614701*s);',
    ' v=clamp(v,0.,1.);return mix(v*12.92,1.055*pow(v,vec3(1./2.4))-.055,step(.0031308,v));}',
    'float rr(vec2 p,vec2 h,float r){vec2 q=abs(p)-h+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}',
    'float hash(float n){return fract(sin(n)*43758.5453);}',
    'void main(){',
    ' vec2 p=vec2(gl_FragCoord.x,S.y*D*K-gl_FragCoord.y)/(D*K);',
    ' vec2 q=p-O;float r=length(q);float d=r-RAD;',
    ' float held=smoothstep(0.,6.,rr(p-HB.xy,HB.zw,HB.w));',
    ' float time=TIME;float turn=atan(q.y,q.x);',
    ' float lobes=.5+.5*sin(2.*turn+time*1.4)*cos(turn-time*.7+1.2);',
    ' float bandA=0.;',
    ' if(GLOW>0.&&d<78.){if(d>=0.){float k=1.-d/78.;bandA=k*k*k*(k*(k*6.-15.)+10.);}else bandA=pow(1.-clamp(-d/(180.*mix(.6,1.3,lobes)),0.,1.),2.3);',
    '  vec2 c=p-S*.5;float inset0=min(S.x*.5-abs(c.x),S.y*.5-abs(c.y));bandA*=GLOW*.6*mix(.6,1.,exp(-max(inset0,0.)/140.))*held;}',
    ' vec2 c=p-S*.5;float inset=max(min(S.x*.5-abs(c.x),S.y*.5-abs(c.y)),0.);',
    ' float rimA=0.,hairA=0.,shimmer=.5;float aroundA=atan(c.y/S.y,c.x/S.x);',
    ' if(RIM>0.&&inset<14.*2.2*2.9){',
    '  float edge=(abs(c.x)/S.x>abs(c.y)/S.y?(c.y+S.y*.5)+(c.x>0.?0.:2.*S.y+S.x):(c.x+S.x*.5)+(c.y>0.?S.y:S.y*2.+S.x));float P=2.*(S.x+S.y);',
    '  float th=max(.35+.9*(.5+.5*sin(edge/P*7.*2.*PI+time*.9)),.04);',
    '  float hk=inset/(14.*th);float hug=exp(-hk*hk);float reached=1.-smoothstep(-78.*.7,78.*.5,d);',
    '  float kept=smoothstep(-205.8,205.8,r-CLR);shimmer=.5+.5*sin(time*3.4-edge/P*4.*PI);',
    '  rimA=hug*reached*kept*RIM*mix(1.,.7+.3*shimmer,.6);',
    '  float line=1.-smoothstep(HW*.5,HW*.5+.75,inset);float hk2=smoothstep(-205.8,205.8,r-HCLR);',
    '  hairA=line*reached*hk2*RIM*.9*mix(.5,1.,smoothstep(.1,1.5,th))*mix(1.,.55+.45*shimmer,.6);}',
    ' float dot=0.;if(FLY>0.&&d<0.&&d>-110.){float n=floor((turn+PI)/(2.*PI)*89.);float a0=(n+.5)/89.*2.*PI-PI;',
    '  float back=8.+hash(n)*90.*min(FLY/1.2,1.);vec2 dp=O+vec2(cos(a0),sin(a0))*(RAD-back);',
    '  float life=clamp(1.-FLY/3.93,0.,1.);dot=(1.-smoothstep(.9,1.9,length(p-dp)))*life*SPK*held;}',
    ' float a=1.-(1.-bandA)*(1.-rimA);float total=1.-(1.-a)*(1.-hairA);total=max(total,dot);',
    ' if(total<=.0005){gl_FragColor=vec4(0.);return;}',
    ' float flow=.62+turn/(2.*PI)+time*.13+d*.0015;vec3 L=pal(flow);',
    ' L=mix(L,AH,.5*exp(-pow(abs((d-30.)/50.),2.)));L=mix(L,BH,.5*exp(-pow(abs((d+84.)/72.),2.)));L.yz*=1.22;',
    ' L=mix(L,vec3(.99,0.,0.),.7*exp(-pow(abs((d+8.)/26.),2.)));',
    ' vec3 rl=pal(aroundA/(2.*PI)+time*(.12+.25*.6)+inset*.0012);rl.yz*=1.1;L=mix(L,rl,rimA/(rimA+bandA+1e-4));',
    ' vec3 col=rgb(L);if(hairA>0.){vec3 hr=mix(rgb(rl),vec3(1.),.95*(.5+.5*shimmer));col=(col*a*(1.-hairA)+hr*hairA)/max(total,1e-4);}',
    ' col=mix(col,vec3(.92,1.,.85),dot);',
    ' gl_FragColor=vec4(col*total,total);}'
  ].join('\n');

  var wave = null, wgl = null, wu = null, blurL = null, busy = false;
  function ensureWave() {
    if (wave) return !!wgl;
    wave = document.createElement('canvas'); wave.className = 'wave'; wave.setAttribute('aria-hidden', 'true');
    blurL = document.createElement('div'); blurL.className = 'waveblur'; blurL.setAttribute('aria-hidden', 'true');
    wgl = wave.getContext('webgl', { premultipliedAlpha: true, antialias: false });
    if (!wgl) return false;
    wu = prog(wgl, WAVE_FS);
    wgl.enable(wgl.BLEND); wgl.blendFunc(wgl.ONE, wgl.ONE_MINUS_SRC_ALPHA);
    [['P0', 0], ['P1', 1], ['P2', 2], ['P3', 3], ['P4', 4], ['P5', 5], ['P6', 6]].forEach(function (x) { wgl.uniform3fv(wu(x[0]), PAL[x[1]]); });
    wgl.uniform3fv(wu('AH'), AHEAD); wgl.uniform3fv(wu('BH'), BEHIND);
    return true;
  }

  function showOrder() {
    amount.textContent = '$48.00';
    sub.textContent = 'Two tickets, Friday at 20:00';
    setState('idle', 'Pay now');
    setTimeout(bakePage, 350);
  }
  function showPaid() {
    amount.textContent = 'Paid';
    sub.innerHTML = '<button type="button" id="back">Back to the order</button>';
    document.getElementById('back').onclick = showOrder;
  }

  function sweep(change) {
    if (!ensureWave()) { change(); return false; }
    var b = btn.getBoundingClientRect(), Wd = innerWidth, Hd = innerHeight;
    var k = clamp(Math.sqrt(Wd * Hd / (393 * 852)), .6, 2.2);
    var src = { x: b.left / k, y: b.top / k, w: b.width / k, h: b.height / k };
    var ox = src.x + src.w / 2, oy = src.y + src.h / 2, vw = Wd / k, vh = Hd / k;
    var startR = Math.min(src.w, src.h) / 2, reach = 0;
    [[0, 0], [vw, 0], [0, vh], [vw, vh]].forEach(function (c) { reach = Math.max(reach, Math.hypot(c[0] - ox, c[1] - oy)); });
    var crossed = reach + (W.swell + 60), clearStart = startR - W.rimSoftness, clearEnd = reach + W.rimSoftness + W.swell;
    wave.width = Math.round(Wd * DPR); wave.height = Math.round(Hd * DPR);
    wgl.viewport(0, 0, wave.width, wave.height);
    wgl.uniform2f(wu('S'), vw, vh); wgl.uniform1f(wu('D'), DPR); wgl.uniform1f(wu('K'), k); wgl.uniform2f(wu('O'), ox, oy);
    wgl.uniform4f(wu('HB'), ox, oy, src.w / 2, src.h / 2); wgl.uniform1f(wu('HW'), W.hairlineWidth / Math.sqrt(k));
    document.body.appendChild(blurL); document.body.appendChild(wave);

    var old = pay.cloneNode(true); old.removeAttribute('id'); old.classList.add('oldpay');
    [].forEach.call(old.querySelectorAll('[id]'), function (e) { e.removeAttribute('id'); });
    old.setAttribute('aria-hidden', 'true');
    var pr = page.getBoundingClientRect();
    page.style.transformOrigin = (b.left + b.width / 2 - pr.left) + 'px ' + (b.top + b.height / 2 - pr.top) + 'px';
    window.__lab.sweep = { x: ox * k, y: oy * k, t0: performance.now() };
    var T0 = performance.now(), launched = false, done = false, raf = 0;

    function end() {
      if (done) return; done = true; cancelAnimationFrame(raf);
      wave.remove(); blurL.remove(); old.remove(); page.style.transform = '';
      removeEventListener('wheel', end); removeEventListener('touchmove', end); removeEventListener('keydown', end);
      busy = false;
      setTimeout(bakePage, 100);
    }
    function frame(now) {
      var t = (now - T0) / 1000, since = t - W.anticipation;
      var gathered = smooth(0, W.anticipation, t), x = clamp(since / W.travel, 0, 1), moved = EASE(x);
      var settling = 1 - smooth(.2, .55, x);
      var radius = since < 0 ? startR + W.inhale * (1 - gathered) : startR + (crossed + 100 - startR) * moved;
      if (since >= 0 && !launched) {
        launched = true; pay.appendChild(old); change();
        addEventListener('wheel', end, { passive: true }); addEventListener('touchmove', end, { passive: true }); addEventListener('keydown', end);
      }
      var lean = since < 0 ? gathered : 1 - smooth(0, .24, since);
      page.style.transform = lean > 0.001 ? 'scale(' + (1 - .012 * lean) + ')' : '';
      var glow = since < 0 ? 0 : smooth(0, .07, x) * settling;
      var rim = W.rimStrength * smooth(0, .1, x) * (1 - smooth(.9, 1, t / W.duration));
      var clr = clearStart + (clearEnd - clearStart) * RIM_EASE((since - W.linger) / W.rimFade);
      var hclr = clearStart + (clearEnd - clearStart) * RIM_EASE((since - W.linger - W.hairlineLinger) / W.hairlineFade);
      wgl.uniform1f(wu('RAD'), radius); wgl.uniform1f(wu('GLOW'), glow); wgl.uniform1f(wu('RIM'), rim);
      wgl.uniform1f(wu('CLR'), clr); wgl.uniform1f(wu('HCLR'), hclr); wgl.uniform1f(wu('TIME'), t);
      wgl.uniform1f(wu('FLY'), Math.max(since, 0)); wgl.uniform1f(wu('SPK'), smooth(0, W.anticipation * .35, t));
      wgl.clearColor(0, 0, 0, 0); wgl.clear(wgl.COLOR_BUFFER_BIT); wgl.drawArrays(wgl.TRIANGLES, 0, 3);
      var rc = radius * k, cx = ox * k, cy = oy * k, prr = pay.getBoundingClientRect();
      var m = 'radial-gradient(circle at ' + (cx - prr.left) + 'px ' + (cy - prr.top) + 'px, transparent ' + Math.max(0, rc - 60 * k) + 'px, #000 ' + (rc + 60 * k) + 'px)';
      old.style.webkitMaskImage = m; old.style.maskImage = m;
      var bm = 'radial-gradient(circle at ' + cx + 'px ' + cy + 'px, transparent ' + Math.max(0, rc - 144 * k) + 'px, rgba(0,0,0,' + glow + ') ' + rc + 'px, transparent ' + (rc + 54 * k) + 'px)';
      blurL.style.webkitMaskImage = bm; blurL.style.maskImage = bm;
      if (radius > crossed && old.isConnected) old.remove();
      if (t >= W.duration) { end(); return; }
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    return true;
  }

  btn.addEventListener('click', function () {
    if (busy || btn.dataset.state !== 'idle') return;
    busy = true; touched = true;
    setState('pending', 'Paying', 'Paying');
    setTimeout(function () {
      var land = function () {
        setState('success', 'Paid', 'Paid');
        showPaid();
        triggerPulse(1.14);   // max(letter entrance 0.28s, check 0.54s) + SUCCESS_WAIT 0.6s = 1.14s
      };
      if (RM || !sweep(land)) { land(); busy = false; }
    }, 600);
  });

  window.__lab = {
    state: function () { return btn.dataset.state; },
    origin: function () { var b = btn.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; },
    header: function () { return { webgl: !!hgl, bakes: bakeCount, bakeMs: lastBakeMs, scrolled: hdr.dataset.scrolled }; },
    button: function () { return { webgl: !!bgl, ready: 'glassReady' in btn.dataset, drop: +sDrop.x.toFixed(3), scale: +sScale.x.toFixed(3) }; }
  };
})();
