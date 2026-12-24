/* Réplica del Figma Riff a2877e36-1665-4f4e-af61-b87326702164
   Datos tomados del nodo original (kiwi) publicado con el Riff: geometría, keyframes y contornos de glifos. */
(function () {
  'use strict';

  var G = window.RIFF_GLYPHS;
  var SVGNS = 'http://www.w3.org/2000/svg';
  var DURATION = 10; // timelineDuration 10 000 000 µs
  var PITCH = 802;   // 767 + 35

  // Columna: 8 items (los 5 motivos + repetición para el loop)
  var ITEMS = [
    { label: 'pic 1', img: 'seats',  mode: 'stretch', ty: [0.968828022480011, 0.01246882788836956] },
    { label: 'pic 1', img: 'apple',  mode: 'stretch', ty: [1, 0] },
    { label: 'pic 2', img: 'touch',  mode: 'stretch', ty: [0.9486764073371887, 0.013629174791276455] },
    { label: 'pic 3', img: 'olive',  mode: 'fill',    ty: [1, 0] },
    { label: 'pic 4', img: 'adrift', mode: 'fill',    ty: [1, 0] },
    { label: 'pic 5', img: 'seats',  mode: 'stretch', ty: [0.968828022480011, 0.01246882788836956] },
    { label: 'pic 1', img: 'apple',  mode: 'stretch', ty: [1, 0] },
    { label: 'pic 2', img: 'touch',  mode: 'stretch', ty: [0.9486764073371887, 0.013629174791276455] }
  ];
  var IMG_SIZE = {
    seats: [1200, 1499], apple: [1024, 1280], touch: [1023, 1280], olive: [1122, 1402], adrift: [1122, 1402]
  };

  // Easings
  function cubicBezier(x1, y1, x2, y2) {
    function A(a, b) { return 1 - 3 * b + 3 * a; }
    function B(a, b) { return 3 * b - 6 * a; }
    function C(a) { return 3 * a; }
    function calc(t, a, b) { return ((A(a, b) * t + B(a, b)) * t + C(a)) * t; }
    function slope(t, a, b) { return 3 * A(a, b) * t * t + 2 * B(a, b) * t + C(a); }
    return function (x) {
      if (x <= 0) return 0;
      if (x >= 1) return 1;
      var t = x;
      for (var i = 0; i < 8; i++) {
        var s = slope(t, x1, x2);
        if (s === 0) break;
        t -= (calc(t, x1, x2) - x) / s;
      }
      return calc(t, y1, y2);
    };
  }
  var EASE = {
    linear: function (x) { return x; },
    inoutCubic: cubicBezier(0.645, 0.075, 0.355, 1),
    scroll: cubicBezier(0.5, 0, 0.2, 1),
    fadeInA: cubicBezier(0.5, 0, 0.5, 1),
    fadeInB: cubicBezier(0.8, 0, 0.5, 1),
    fadeOut: cubicBezier(0.2, 0, 0, 1)
  };

  // Evalúa una pista: keys = [[t, valor, easeSaliente], ...] ordenadas por t
  function evalTrack(keys, t, comps) {
    if (t <= keys[0][0]) return keys[0][1];
    var last = keys[keys.length - 1];
    if (t >= last[0]) return last[1];
    for (var i = 0; i < keys.length - 1; i++) {
      var a = keys[i], b = keys[i + 1];
      if (t >= a[0] && t <= b[0]) {
        var u = (t - a[0]) / (b[0] - a[0]);
        // En Figma la curva guardada en un keyframe rige el tramo que LLEGA a ese keyframe
        var e = b[2](u);
        if (comps === 2) return [a[1][0] + (b[1][0] - a[1][0]) * e, a[1][1] + (b[1][1] - a[1][1]) * e];
        return a[1] + (b[1] - a[1]) * e;
      }
    }
    return last[1];
  }

  // Pista de traslación de la columna (track 10921:7627)
  var SCROLL = [
    [0, 0, EASE.linear],
    [2, -803, EASE.scroll],
    [4, -1606, EASE.scroll],
    [6, -2408, EASE.scroll],
    [8, -3211, EASE.scroll],
    [10, -4012, EASE.scroll]
  ];

  // Escala de cada foto: 1.2 → 1 → 1.2 centrada en su momento (tracks 7595..7623)
  function scaleKeys(i) {
    var tc = 2 * (i - 1);
    return [
      [tc - 2, 1.2, EASE.fadeInA],
      [tc, 1.0, EASE.inoutCubic],
      [tc + 2, 1.2, EASE.inoutCubic]
    ];
  }

  // Opacidad de títulos (tracks 7659, 7654, 7649, 7644, 7639, 7634)
  var TITLES = [
    { key: 'appleA', start: -1.516666 },
    { key: 'touch',  start: 0.483333 },
    { key: 'olive',  start: 2.483333 },
    { key: 'adrift', start: 4.483333 },
    { key: 'show',   start: 6.483333 },
    { key: 'appleB', start: 8.483333 }
  ];
  function opacityKeys(s) {
    return [
      [s, 0, EASE.fadeInA],
      [s + 1, 100, EASE.fadeInB],
      [s + 2, 100, EASE.linear],
      [s + 3, 0, EASE.fadeOut]
    ];
  }

  function el(name, attrs) {
    var n = document.createElementNS(SVGNS, name);
    for (var k in attrs) n.setAttribute(k, attrs[k]);
    return n;
  }

  // Etiquetas "PIC n" (contornos reales de Gellix VF-TRIAL Medium)
  function labelSVG(label) {
    var L = G.labels[label];
    var svg = el('svg', { 'class': 'label', viewBox: '0 0 ' + L.w + ' ' + L.h, width: L.w, height: L.h });
    svg.style.width = L.w + 'px';
    svg.style.height = L.h + 'px';
    L.glyphs.forEach(function (g) {
      if (!g.d) return;
      svg.appendChild(el('path', {
        d: g.d,
        fill: '#a2a2a2',
        transform: 'translate(' + g.x + ' ' + g.y + ') scale(' + g.s + ' ' + (-g.s) + ')'
      }));
    });
    return svg;
  }

  var column = document.getElementById('column');
  var photos = [];
  ITEMS.forEach(function (it, i) {
    var item = document.createElement('div');
    item.className = 'item';
    item.style.top = (i * PITCH) + 'px';

    var lab = labelSVG(it.label);
    item.appendChild(lab);
    var lw = G.labels[it.label].w;
    var gap = 26.73387;
    var rule = document.createElement('div');
    rule.className = 'rule';
    rule.style.left = (lw + gap) + 'px';
    rule.style.width = (538 - lw - gap) + 'px';
    item.appendChild(rule);

    var mask = document.createElement('div');
    mask.className = 'mask';
    var photo = document.createElement('div');
    photo.className = 'photo';
    var img = document.createElement('img');
    img.src = './assets/' + it.img + '.webp';
    img.alt = '';
    img.decoding = 'async';
    var nat = IMG_SIZE[it.img];
    if (it.mode === 'fill') {
      // FILL: cubrir el rectángulo 649×805 conservando proporción, centrado
      var sc = Math.max(649 / nat[0], 805 / nat[1]);
      var w = nat[0] * sc, h = nat[1] * sc;
      img.style.width = w + 'px';
      img.style.height = h + 'px';
      img.style.left = ((649 - w) / 2) + 'px';
      img.style.top = ((805 - h) / 2) + 'px';
    } else {
      // STRETCH con transformación de pintura: u' = u; v' = m11·v + m12
      var m11 = it.ty[0], m12 = it.ty[1];
      img.style.width = 649 + 'px';
      img.style.height = (805 / m11) + 'px';
      img.style.left = '0px';
      img.style.top = (-m12 / m11 * 805) + 'px';
    }
    photo.appendChild(img);
    mask.appendChild(photo);
    item.appendChild(mask);
    column.appendChild(item);
    photos.push(photo);
  });

  // Títulos centrados (x 131, y 682, 852×56), blend DIFFERENCE
  var titlesSVG = document.getElementById('titles');
  var titleGroups = [];
  TITLES.forEach(function (T) {
    var data = G.titles[T.key];
    var g = el('g', { 'class': 'title', transform: 'translate(131 682)' });
    var isApple = T.key === 'appleA' || T.key === 'appleB';
    data.glyphs.forEach(function (gl) {
      if (!gl.d) return;
      // Apple: caracteres 0–8 en #ffffff, 9–15 en #b6b6b6; resto de títulos #ffffff
      var fill = isApple ? (gl.i <= 8 ? '#ffffff' : '#b6b6b6') : '#ffffff';
      g.appendChild(el('path', {
        d: gl.d,
        fill: fill,
        transform: 'translate(' + gl.x + ' ' + gl.y + ') scale(' + gl.s + ' ' + (-gl.s) + ')'
      }));
    });
    titlesSVG.appendChild(g);
    titleGroups.push({ node: g, keys: opacityKeys(T.start) });
  });

  // Escalado del escenario 1114×1386 para caber completo en la ventana
  var stage = document.getElementById('stage');
  function fit() {
    var vw = window.innerWidth, vh = window.innerHeight;
    var s = Math.min(vw / 1114, vh / 1386);
    stage.style.transform = 'scale(' + s + ')';
  }
  window.addEventListener('resize', fit);
  window.addEventListener('orientationchange', fit);
  fit();

  var params = new URLSearchParams(location.search);
  var fixedT = params.has('t') ? parseFloat(params.get('t')) : null;

  function render(t) {
    var tt = ((t % DURATION) + DURATION) % DURATION;
    var y = evalTrack(SCROLL, tt, 1);
    column.style.transform = 'translate3d(0,' + y + 'px,0)';
    // loop: el estado en t=10 equivale a t=0 desplazado 5 items; se evalúa con tiempo extendido
    for (var i = 0; i < photos.length; i++) {
      var s = evalTrack(scaleKeys(i), tt, 1);
      photos[i].style.transform = 'scale(' + s + ')';
    }
    titleGroups.forEach(function (tg, idx) {
      var o = evalTrack(tg.keys, tt, 1);
      if (idx === 0) {
        // Apple inicial: también cubre el tramo final del loop (equivale a start 8.4833)
        var o2 = evalTrack(opacityKeys(8.483333), tt, 1);
        o = Math.max(o, o2);
      }
      tg.node.style.opacity = (o / 100).toFixed(4);
    });
  }

  var t0 = performance.now();
  function frame(now) {
    if (fixedT !== null && !isNaN(fixedT)) { render(fixedT); return; }
    render((now - t0) / 1000);
    requestAnimationFrame(frame);
  }
  window.RIFF_RENDER = render;
  requestAnimationFrame(frame);
})();
