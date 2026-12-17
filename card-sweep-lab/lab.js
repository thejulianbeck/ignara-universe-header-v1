/* Ignara · Card + Sweep lab — vanilla JS + two tiny WebGL1 shaders.
   Card: Liquid Glass's radial rim bend (glass-card.tsx / engine.ts), MIT © 2026 Bilal Abdullah Gürşen.
   Sweep: the centre wave of Distortion Waves (glass-wave-model.ts), MIT © 2026 Jakub Antalik, as Sweep runs it. */
(function () {
  'use strict';
  var RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var DPR = Math.min(devicePixelRatio || 1, 2);
  function sh(gl, type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw gl.getShaderInfoLog(s); return s; }
  function prog(gl, fs) {
    var p = gl.createProgram();
    gl.attachShader(p, sh(gl, gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'));
    gl.attachShader(p, sh(gl, gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p); gl.useProgram(p);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    var l = gl.getAttribLocation(p, 'a'); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0);
    var U = {}; return function (n) { return U[n] || (U[n] = gl.getUniformLocation(p, n)); };
  }

  /* ================= CARD ================= */
  var stage = document.getElementById('stage'), scene = document.getElementById('scene'), card = document.getElementById('cardEl');
  var bendOn = document.getElementById('bendOn'), moveOn = document.getElementById('moveOn'), power = document.getElementById('power');
  // Rows as in /docs/card: pills 96×48, 12 px apart, two rows 12 px apart, 40 s and 48 s (reversed), fading in 10% at each side.
  var CARD_FS = [
    'precision mediump float;',
    'uniform vec2 R;uniform float D,T1,T2,K;uniform vec4 C;uniform vec2 B;uniform float CR;',
    'vec3 col(float i){i=mod(i,6.);return i<.5?vec3(.039,.518,1.):i<1.5?vec3(1.,.42,.239):i<2.5?vec3(.188,.82,.345):i<3.5?vec3(1.,.216,.373):i<4.5?vec3(1.,.839,.039):vec3(.749,.353,.949);}',
    'float rr(vec2 p,vec2 h,float r){vec2 q=abs(p)-h+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}',
    'vec3 bg(vec2 p){float d=length((p-vec2(.7*R.x,0.))/vec2(1.2*R.x,.9*R.y));return mix(mix(vec3(.169,.353,.235),vec3(.09,.2,.137),smoothstep(0.,.6,d)),vec3(.059,.133,.094),smoothstep(.6,1.,d));}',
    'vec4 row(vec2 p,float y,float x0,float sh){float u=p.x-x0;float i=floor(u/108.);vec2 q=vec2(mod(u,108.)-48.,p.y-y);float d=rr(q,vec2(48.,24.),24.);return vec4(col(i+sh),clamp(.5-d,0.,1.));}',
    'vec3 sceneAt(vec2 p){vec3 c=bg(p);float f=smoothstep(0.,.1*R.x,p.x)*smoothstep(R.x,.9*R.x,p.x);',
    ' vec4 a=row(p,R.y*.5-30.,T1,0.);vec4 b=row(p,R.y*.5+30.,T2,3.);c=mix(c,a.rgb,a.a*f);c=mix(c,b.rgb,b.a*f);return c;}',
    'void main(){vec2 p=vec2(gl_FragCoord.x,R.y*D-gl_FragCoord.y)/D;',
    ' vec2 cc=C.xy+C.zw*.5,q=p-cc,h=C.zw*.5;float d=rr(q,h,CR);',
    ' if(d<0.&&K>0.){float half_=min(h.x,h.y);float k=pow(clamp(1.-abs(d)/(.7*half_),0.,1.),12.)*smoothstep(1.5,-.5,d);',
    '  p+= -q/max(length(q),1e-4)*k*B*K;}',
    ' gl_FragColor=vec4(sceneAt(p),1.);}'
  ].join('\n');
  var cgl = scene.getContext('webgl', { antialias: false, alpha: false, preserveDrawingBuffer: false });
  var cu = cgl && prog(cgl, CARD_FS);
  var box = null, t0 = performance.now(), frozenAt = 0, visible = true;
  function measure() {
    var s = stage.getBoundingClientRect(), c = card.getBoundingClientRect();
    box = { w: s.width, h: s.height, cx: c.left - s.left, cy: c.top - s.top, cw: c.width, ch: c.height,
      r: parseFloat(getComputedStyle(card).borderTopLeftRadius) || 20 };
    scene.width = Math.round(box.w * DPR); scene.height = Math.round(box.h * DPR);
    if (cgl) cgl.viewport(0, 0, scene.width, scene.height);
  }
  function drawCard(now) {
    if (!cgl || !box) return;
    var t = moveOn.checked && !RM ? (now - t0) / 1000 : frozenAt;
    if (moveOn.checked && !RM) frozenAt = t;
    var x1 = -((t / 40) % 1) * 1296, x2 = -(1 - (t / 48) % 1) * 1296;
    cgl.uniform2f(cu('R'), box.w, box.h); cgl.uniform1f(cu('D'), DPR);
    cgl.uniform1f(cu('T1'), x1); cgl.uniform1f(cu('T2'), x2);
    cgl.uniform4f(cu('C'), box.cx, box.cy, box.cw, box.ch); cgl.uniform1f(cu('CR'), box.r);
    // Original: the rim pulls toward the centre by 0.065 of the viewport per axis (refraction 1).
    cgl.uniform2f(cu('B'), 0.065 * innerWidth, 0.065 * innerHeight);
    cgl.uniform1f(cu('K'), bendOn.checked ? +power.value : 0);
    cgl.drawArrays(cgl.TRIANGLES, 0, 3);
  }
  function cardLoop(now) { if (visible) drawCard(now); requestAnimationFrame(cardLoop); }
  if (cgl) {
    measure(); addEventListener('resize', measure);
    if ('IntersectionObserver' in window) new IntersectionObserver(function (e) { visible = e[0].isIntersecting; }).observe(stage);
    requestAnimationFrame(cardLoop);
  } else {
    document.getElementById('bendNote').textContent = 'Este navegador no tiene WebGL: se ve solo el vidrio esmerilado.';
  }

  /* ================= SWEEP ================= */
  var btn = document.getElementById('payBtn'), label = document.getElementById('btnLabel'), status = document.getElementById('btnStatus');
  var amount = document.getElementById('amount'), sub = document.getElementById('sub'), pay = document.getElementById('pay'), page = document.getElementById('page');
  var busy = false;
  function setState(st, text, said) {
    btn.dataset.state = st; btn.setAttribute('aria-busy', st === 'pending');
    var n = label.cloneNode(false); n.textContent = text; label.replaceWith(n); label = n;
    status.textContent = said || '';
  }
  function showOrder() { amount.textContent = '$48.00'; sub.textContent = 'Two tickets, Friday at 20:00'; setState('idle', 'Pay now'); }
  function showPaid() {
    amount.textContent = 'Paid';
    sub.innerHTML = '<button type="button" id="back">Back to the order</button>';
    document.getElementById('back').onclick = showOrder;
  }

  // The wave's numbers: Distortion Waves' centre type (glass-wave-model.ts defaultStyle('center')), as Sweep sets it.
  var W = { anticipation: .25, travel: 3.43, linger: -.35, rimFade: 2.51, hairlineLinger: .96, hairlineFade: 3, particleLife: 3.93,
    inhale: 33.6, swell: 13.2, lead: 78, tail: 180, strength: .6, rimStrength: .6, rimWidth: 14, rimSoftness: 205.8,
    hairlineWidth: 1.5, hairlineOpacity: .9, hairlineWhite: .95, rimPulse: .6, blur: 10.8, blurAhead: 54, blurBehind: 144,
    particleCount: 89, particleSize: 1.8, particleReach: 90 };
  W.duration = W.anticipation + Math.max(W.travel * .6, W.linger + W.rimFade, W.linger + W.hairlineLinger + W.hairlineFade, W.particleLife);
  function bez(x1, y1, x2, y2) {
    function b(s, a, c) { var r = 1 - s; return 3 * r * r * s * a + 3 * r * s * s * c + s * s * s; }
    return function (x) { if (x <= 0) return 0; if (x >= 1) return 1; var lo = 0, hi = 1; for (var i = 0; i < 24; i++) { var s = (lo + hi) / 2; if (b(s, x1, x2) < x) lo = s; else hi = s; } return b((lo + hi) / 2, y1, y2); };
  }
  var EASE = bez(.22, 1, .36, 1), RIM_EASE = bez(.42, 0, .58, 1);
  function smooth(a, b, x) { var t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); }
  // GREEN of the demo (deep, vivid, light, pale) → Sweep's paletteOf → OKLab.
  var G = ['#009646', '#35ba00', '#8ceb5a', '#c4ff78'].map(function (h) { var v = parseInt(h.slice(1), 16); return [v >> 16 & 255, v >> 8 & 255, v & 255]; });
  function bl(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function lab(c) {
    var f = function (v) { v /= 255; return v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); };
    var r = f(c[0]), g = f(c[1]), b = f(c[2]);
    var l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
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
    ' vec2 p=vec2(gl_FragCoord.x,S.y*D*K-gl_FragCoord.y)/(D*K);', // points
    ' vec2 q=p-O;float r=length(q);float d=r-RAD;', // d>0 ahead of the front
    ' float held=smoothstep(0.,6.,rr(p-HB.xy,HB.zw,HB.w));', // the button stays in front of the wave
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
    // specks of light in the wake: 89 particles riding behind the front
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

  var wave = null, wgl = null, wu = null, blurL = null;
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

  var stopWave = null;
  function sweep(change) {
    if (!ensureWave()) { change(); return false; }
    // Where it starts: the pressed control's box (the whole button, droplet included), in viewport CSS px — sweepFrom(control,'center').
    var b = btn.getBoundingClientRect(), Wd = innerWidth, Hd = innerHeight;
    var k = Math.min(Math.max(Math.sqrt(Wd * Hd / (393 * 852)), .6), 2.2);   // lengths are in points that grow with the screen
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

    // The old state stays in front of the new one, cut to what is still ahead of the front (the view transition's old picture).
    var old = pay.cloneNode(true); old.removeAttribute('id'); old.classList.add('oldpay');
    [].forEach.call(old.querySelectorAll('[id]'), function (e) { e.removeAttribute('id'); });
    old.setAttribute('aria-hidden', 'true');
    // Gather: for a quarter of a second the page is drawn a little toward the control (GATHER.pull 0.16 of the lean).
    var pr = page.getBoundingClientRect();
    page.style.transformOrigin = (b.left + b.width / 2 - pr.left) + 'px ' + (b.top + b.height / 2 - pr.top) + 'px';
    window.__lab.sweep = { x: ox * k, y: oy * k, t0: performance.now() };
    var T0 = performance.now(), launched = false, done = false, raf = 0;
    function end() {
      if (done) return; done = true; cancelAnimationFrame(raf);
      wave.remove(); blurL.remove(); old.remove(); page.style.transform = '';
      removeEventListener('wheel', end); removeEventListener('touchmove', end); removeEventListener('keydown', end);
      stopWave = null; busy = false;
    }
    stopWave = end;
    function frame(now) {
      var t = (now - T0) / 1000, since = t - W.anticipation;
      var gathered = smooth(0, W.anticipation, t), x = Math.min(Math.max(since / W.travel, 0), 1), moved = EASE(x);
      var settling = 1 - smooth(.2, .55, x);
      var radius = since < 0 ? startR + W.inhale * (1 - gathered) : startR + (crossed + 100 - startR) * moved;
      if (since >= 0 && !launched) {      // the ring leaves: the page turns behind it
        launched = true; pay.appendChild(old); change();
        addEventListener('wheel', end, { passive: true }); addEventListener('touchmove', end, { passive: true }); addEventListener('keydown', end);
      }
      // lean toward the control while it gathers, let go over 240 ms as the ring leaves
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
      // the old state ahead of the front: cover = smoothstep(-60, 60, d)
      var rc = radius * k, cx = ox * k, cy = oy * k, prr = pay.getBoundingClientRect();
      var m = 'radial-gradient(circle at ' + (cx - prr.left) + 'px ' + (cy - prr.top) + 'px, transparent ' + Math.max(0, rc - 60 * k) + 'px, #000 ' + (rc + 60 * k) + 'px)';
      old.style.webkitMaskImage = m; old.style.maskImage = m;
      // the progressive blur along the front (blur 10.8 pt, 54 ahead / 144 behind), on the page itself via backdrop-filter
      var e = glow * 1, bm = 'radial-gradient(circle at ' + cx + 'px ' + cy + 'px, transparent ' + Math.max(0, rc - 144 * k) + 'px, rgba(0,0,0,' + e + ') ' + rc + 'px, transparent ' + (rc + 54 * k) + 'px)';
      blurL.style.webkitMaskImage = bm; blurL.style.maskImage = bm;
      if (radius > crossed && old.isConnected) old.remove();      // the front has left the screen: the transition ends
      if (t >= W.duration) { end(); return; }
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    return true;
  }

  btn.addEventListener('click', function () {
    if (busy || btn.dataset.state !== 'idle') return;
    busy = true;
    setState('pending', 'Paying', 'Paying');
    setTimeout(function () {             // the demo's action: a 600 ms request
      var land = function () { setState('success', 'Paid', 'Paid'); showPaid(); };
      if (RM || !sweep(land)) { land(); busy = false; }
    }, 600);
  });

  window.__lab = {
    state: function () { return btn.dataset.state; },
    origin: function () { var b = btn.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; },
    webgl: !!cgl
  };
})();
