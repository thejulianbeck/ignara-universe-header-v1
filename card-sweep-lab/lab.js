/* Ignara · Card + Sweep lab. Vanilla JS. Effects inspired by Liquid Glass (bilalgursen, MIT). */
(function () {
  'use strict';
  var RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var ua = navigator.userAgent;
  var isIOS = /iP(hone|ad|od)/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var isSafari = /^((?!chrome|android|crios|fxios|edg).)*safari/i.test(ua);
  // Safari (macOS and every iOS browser, all WebKit) ignores SVG filters inside filter/backdrop-filter on HTML.
  var svgFilterOK = !(isIOS || isSafari);

  /* ---------- rows of colour, like the /docs/card demo ---------- */
  var COLORS = ['#0a84ff', '#ff6b3d', '#30d158', '#ff375f', '#ffd60a', '#bf5af2'];
  var rowsBox = document.getElementById('rows');
  [].forEach.call(rowsBox.querySelectorAll('.row'), function (row, r) {
    var html = '';
    for (var half = 0; half < 2; half++) {
      html += '<div style="display:flex">';
      for (var i = 0; i < 14; i++) html += '<span class="pill" style="background:' + COLORS[(i + r * 3) % 6] + '"></span>';
      html += '</div>';
    }
    row.innerHTML = html;
    row.style.setProperty('--d', row.dataset.dur + 's');
  });

  /* ---------- CARD: rim bend ---------- */
  var card = document.getElementById('cardEl');
  var bendOn = document.getElementById('bendOn'), moveOn = document.getElementById('moveOn'), power = document.getElementById('power');
  var note = document.getElementById('bendNote');
  var bend = document.createElement('div'); bend.className = 'bend'; bend.setAttribute('aria-hidden', 'true');
  var copy = rowsBox.cloneNode(true); copy.className = 'rows bend__c'; copy.removeAttribute('id');
  bend.appendChild(copy); card.insertBefore(bend, card.firstChild);

  // Clone keeps the same animation clock as the original rows.
  function syncAnims() {
    var a = rowsBox.getAnimations({ subtree: true }), b = copy.getAnimations({ subtree: true });
    for (var i = 0; i < Math.min(a.length, b.length); i++) b[i].currentTime = a[i].currentTime;
  }
  function layout() {
    var st = document.getElementById('stage'), H = Math.min(innerHeight * .62, 440);
    st.style.paddingTop = '0px';
    var top0 = st.getBoundingClientRect().top + scrollY;
    var pad = Math.max(0, innerHeight / 2 - 88 - top0);
    st.style.paddingTop = pad + 'px';
    rowsBox.style.top = (pad + 88 - H / 2) + 'px';
    rowsBox.style.height = H + 'px';
  }
  function place() {
    var s = rowsBox.getBoundingClientRect(), c = card.getBoundingClientRect();
    copy.style.width = s.width + 'px'; copy.style.height = s.height + 'px';
    copy.style.transform = 'translate(' + (s.left - c.left) + 'px,' + (s.top - c.top) + 'px)';
    syncAnims();
  }

  // Displacement map: the original card's radial bend.
  // k = (1 - |d| / (0.7 * half)) ^ 12 near the rim; each point looks toward the centre by k * 0.065 * viewport.
  function sdfRR(px, py, hw, hh, r) {
    var qx = Math.abs(px) - (hw - r), qy = Math.abs(py) - (hh - r);
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
  }
  function buildMap() {
    var c = card.getBoundingClientRect(), w = Math.round(c.width), h = Math.round(c.height);
    if (!w || !h) return;
    var rad = parseFloat(getComputedStyle(card).borderTopLeftRadius) || 20;
    var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    var ctx = cv.getContext('2d'), img = ctx.createImageData(w, h), p = img.data;
    var half = Math.min(w, h) / 2, depth = 0.7 * half;
    var maxX = 0.065 * innerWidth * (+power.value), maxY = 0.065 * innerHeight * (+power.value);
    var S = Math.max(maxX, maxY) * 2 || 1;          // feDisplacementMap scale
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      var px = x + .5 - w / 2, py = y + .5 - h / 2;
      var d = sdfRR(px, py, w / 2, h / 2, rad);
      var ratio = Math.max(0, Math.min(1, 1 - Math.abs(d) / depth));
      var k = d > 0 ? 0 : Math.pow(ratio, 12);
      var len = Math.hypot(px, py) || 1;
      var dx = -px / len * k * maxX, dy = -py / len * k * maxY;   // sample offset (toward centre)
      // displacement map moves output by scale*(ch-0.5); sampling from +offset means negative channel shift
      var i = (y * w + x) * 4;
      p[i] = Math.round(255 * (0.5 - dx / S)); p[i + 1] = Math.round(255 * (0.5 - dy / S)); p[i + 2] = 128; p[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    var f = document.getElementById('bendF');
    f.setAttribute('x', 0); f.setAttribute('y', 0); f.setAttribute('width', w); f.setAttribute('height', h);
    var im = document.getElementById('bendMap');
    im.setAttribute('href', cv.toDataURL()); im.setAttribute('width', w); im.setAttribute('height', h);
    f.querySelector('feDisplacementMap').setAttribute('scale', S);
    // Rim band mask: only the outer ~22% shows the bent copy, fading inward.
    bend.style.setProperty('--rim', 'radial-gradient(ellipse ' + (w / 2) + 'px ' + (h / 2) + 'px at 50% 50%,transparent 0 70%,#000 90%)');
  }

  // Fallback for Safari/iOS (SVG filters are not applied to HTML there): a small canvas redraws
  // the rows behind the card and applies the same radial bend, only in the rim band.
  var cv = null, cx2 = null, off = null, offx = null, disp = null, raf = 0, running = false;
  function buildStrips() {
    if (svgFilterOK || cv) return;
    cv = document.createElement('canvas'); cv.className = 'bendcv'; cv.setAttribute('aria-hidden', 'true');
    card.insertBefore(cv, card.firstChild); cx2 = cv.getContext('2d');
    off = document.createElement('canvas'); offx = off.getContext('2d', { willReadFrequently: true });
    buildDisp(); startLoop();
  }
  var rimMask = null;
  function buildDisp() {
    var c = card.getBoundingClientRect(), w = Math.round(c.width), h = Math.round(c.height), d = Math.min(devicePixelRatio || 1, 2);
    cv.width = w * d; cv.height = h * d; cv.style.width = w + 'px'; cv.style.height = h + 'px';
    var pad = 80; off.width = (w + pad * 2) * d; off.height = (h + pad * 2) * d;
    var rad = parseFloat(getComputedStyle(card).borderTopLeftRadius) || 20;
    var half = Math.min(w, h) / 2, depth = 0.7 * half, pw = +power.value;
    var maxX = 0.065 * innerWidth * pw, maxY = 0.065 * innerHeight * pw;
    disp = new Float32Array(w * h * 3);
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      var px = x + .5 - w / 2, py = y + .5 - h / 2, dd = sdfRR(px, py, w / 2, h / 2, rad);
      var ratio = Math.max(0, Math.min(1, 1 - Math.abs(dd) / depth));
      var k = dd > 0 ? 0 : Math.pow(ratio, 12), len = Math.hypot(px, py) || 1;
      var i = (y * w + x) * 3;
      disp[i] = -px / len * k * maxX; disp[i + 1] = -py / len * k * maxY;
      // rim band: fade in from 70% to 90% of the way to the edge (ellipse)
      var e = Math.hypot(px / (w / 2), py / (h / 2));
      disp[i + 2] = Math.max(0, Math.min(1, (e - 0.7) / 0.2));
    }
    cv._w = w; cv._h = h; cv._d = d; cv._pad = pad;
  }
  function drawScene() {
    var d = cv._d, pad = cv._pad, c = card.getBoundingClientRect(), rb = rowsBox.getBoundingClientRect();
    offx.setTransform(d, 0, 0, d, 0, 0);
    offx.clearRect(0, 0, off.width, off.height);
    // rows background gradient (approx.)
    var ox = rb.left - c.left + pad, oy = rb.top - c.top + pad;
    var g = offx.createRadialGradient(ox + rb.width * .7, oy, 10, ox + rb.width * .7, oy, rb.width * 1.1);
    g.addColorStop(0, '#2b5a3c'); g.addColorStop(.6, '#173323'); g.addColorStop(1, '#0f2218');
    offx.fillStyle = g; offx.fillRect(ox, oy, rb.width, rb.height);
    [].forEach.call(rowsBox.querySelectorAll('.row'), function (row) {
      var pills = row.querySelectorAll('.pill');
      [].forEach.call(pills, function (p) {
        var r = p.getBoundingClientRect();
        var x = r.left - c.left + pad, y = r.top - c.top + pad;
        if (x > cv._w + pad || x + r.width < -pad || y > cv._h + pad || y + r.height < -pad) return;
        var rr = r.height / 2; offx.fillStyle = getComputedStyle(p).backgroundColor; window.__pill = (window.__pill || 0) + 1; window.__pd = [x, y, r.width, offx.fillStyle]; offx.beginPath();
        offx.moveTo(x + rr, y); offx.arcTo(x + r.width, y, x + r.width, y + r.height, rr); offx.arcTo(x + r.width, y + r.height, x, y + r.height, rr);
        offx.arcTo(x, y + r.height, x, y, rr); offx.arcTo(x, y, x + r.width, y, rr); offx.closePath(); offx.fill();
      });
    });
  }
  function render() {
    if (!cv || !bendOn.checked) { if (cv) cx2.clearRect(0, 0, cv.width, cv.height); return; }
    drawScene();
    var w = cv._w, h = cv._h, d = cv._d, pad = cv._pad;
    var src = offx.getImageData(0, 0, off.width, off.height), S = src.data, ow = off.width, oh = off.height;
    var out = cx2.createImageData(w * d, h * d), O = out.data;
    for (var Y = 0; Y < h * d; Y++) for (var X = 0; X < w * d; X++) {
      var x = X / d | 0, y = Y / d | 0, i = (y * w + x) * 3, a = disp[i + 2];
      if (a <= 0) continue;
      var sx = Math.round((X / d + pad + disp[i]) * d), sy = Math.round((Y / d + pad + disp[i + 1]) * d);
      if (sx < 0 || sy < 0 || sx >= ow || sy >= oh) continue;
      var si = (sy * ow + sx) * 4, oi = (Y * w * d + X) * 4;
      O[oi] = S[si]; O[oi + 1] = S[si + 1]; O[oi + 2] = S[si + 2]; O[oi + 3] = Math.round(255 * a);
    }
    cx2.putImageData(out, 0, 0);
  }
  function startLoop() {
    if (running) return; running = true;
    (function loop() { render(); raf = requestAnimationFrame(loop); })();
  }
  function placeStrips() {}

  function applyMode() {
    var on = bendOn.checked;
    bend.style.display = on && svgFilterOK ? '' : 'none';
    if (cv) cv.style.display = on ? '' : 'none';
    rowsBox.classList.toggle('paused', !moveOn.checked || RM);
    copy.classList.toggle('paused', !moveOn.checked || RM);
    
    note.textContent = svgFilterOK
      ? 'Modo fiel: filtro SVG con el mismo mapa de desplazamiento radial del original (Chromium).'
      : 'Modo Safari/iOS: los filtros SVG no se aplican a elementos HTML en WebKit, así que el borde usa franjas estiradas hacia el centro (aproximación).';
    place(); placeStrips();
  }
  bend.classList.toggle('filtered', svgFilterOK);
  function rebuild() { layout(); buildMap(); buildStrips(); if (cv) buildDisp(); applyMode(); }
  bendOn.onchange = applyMode; moveOn.onchange = applyMode; power.oninput = rebuild;
  addEventListener('resize', rebuild); addEventListener('load', rebuild);
  rebuild();
  // keep clones aligned while the page scrolls (sticky card? card is in flow: rows scroll with it)
  addEventListener('scroll', function () { place(); placeStrips(); }, { passive: true });
  setInterval(function () { syncAnims(); placeStrips(); }, 2000);

  /* ---------- SWEEP ---------- */
  var btn = document.getElementById('payBtn'), label = document.getElementById('btnLabel');
  var amount = document.getElementById('amount'), sub = document.getElementById('sub'), pay = document.getElementById('pay');
  var fx = document.getElementById('fx'), ctx = fx.getContext('2d');
  var GREEN = ['#009646', '#35ba00', '#8ceb5a', '#c4ff78'];
  var busy = false, paid = false, dpr = Math.min(devicePixelRatio || 1, 2);
  function sizeFx() { fx.width = innerWidth * dpr; fx.height = innerHeight * dpr; }
  sizeFx(); addEventListener('resize', sizeFx);

  function setState(st, text) { btn.dataset.state = st; label.textContent = text; }
  function showOrder() {
    paid = false; amount.textContent = '$48.00'; setState('idle', 'Pay now');
    sub.textContent = 'Two tickets, Friday at 20:00';
  }
  function showPaid() {
    paid = true; amount.textContent = 'Paid';
    sub.innerHTML = '<button type="button" id="back">Back to the order</button>';
    document.getElementById('back').onclick = showOrder;
  }

  // Ring: gather 250 ms (page drawn slightly toward the button), then a ring opens from the button.
  // Original centre wave: anticipation 0.25 s, travel 3.43 s; the front has left the screen well before the end.
  function runSweep(done) {
    var r = btn.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    var reach = Math.max(Math.hypot(cx, cy), Math.hypot(innerWidth - cx, cy), Math.hypot(cx, innerHeight - cy), Math.hypot(innerWidth - cx, innerHeight - cy));
    var GATHER = 250, TRAVEL = 2100, t0 = performance.now(), swapped = false;
    fx.classList.add('on');
    var root = document.documentElement;
    function frame(now) {
      var t = now - t0;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, innerWidth, innerHeight);
      if (t < GATHER) {
        var g = t / GATHER; root.style.transformOrigin = cx + 'px ' + (cy + scrollY) + 'px';
        root.style.transform = 'scale(' + (1 - 0.018 * Math.sin(g * Math.PI / 2)) + ')';
      } else {
        var k = Math.min(1, (t - GATHER) / TRAVEL), e = 1 - Math.pow(1 - k, 2.2);
        root.style.transform = 'scale(' + (1 - 0.018 * (1 - Math.min(1, k * 4))) + ')';
        var R = e * (reach + 160), wake = Math.min(260, 60 + R * 0.45);
        // new page behind the ring: clip the old view? We swap content once the ring passes the middle.
        if (!swapped && R > 40) { swapped = true; done(); }
        var grad = ctx.createRadialGradient(cx, cy, Math.max(0, R - wake), cx, cy, R + 6);
        grad.addColorStop(0, GREEN[0] + '00');
        grad.addColorStop(0.45, GREEN[0] + 'aa');
        grad.addColorStop(0.78, GREEN[1] + 'dd');
        grad.addColorStop(0.93, GREEN[2] + 'ee');
        grad.addColorStop(1, GREEN[3] + '00');
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = grad; ctx.beginPath(); ctx.arc(cx, cy, R + 6, 0, Math.PI * 2);
        ctx.arc(cx, cy, Math.max(0, R - wake), 0, Math.PI * 2, true); ctx.fill();
        // pale line at the front
        ctx.strokeStyle = 'rgba(236,255,214,' + (0.9 * (1 - k * 0.6)) + ')'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
        // specks in the wake
        ctx.fillStyle = 'rgba(220,255,180,.8)';
        for (var i = 0; i < 40; i++) {
          var a = i * 2.39996 + k * 2, rr = R - 8 - ((i * 37) % 100) / 100 * wake * 0.8;
          if (rr > 0) { ctx.globalAlpha = 0.7 * (1 - k); ctx.beginPath(); ctx.arc(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, 1.4, 0, Math.PI * 2); ctx.fill(); }
        }
        ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
        if (k >= 1) {
          if (!swapped) done();
          fx.classList.remove('on'); root.style.transform = ''; busy = false; return;
        }
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  btn.addEventListener('click', function () {
    if (busy) return;
    if (paid) return;            // after paying, use "Back to the order"
    busy = true;
    setState('pending', 'Paying');
    setTimeout(function () {     // the demo waits 600 ms for the "payment"
      setState('success', 'Paid');
      if (RM) { showPaid(); busy = false; return; }
      runSweep(showPaid);
    }, 600);
  });

  window.__lab = { svgFilterOK: svgFilterOK, state: function () { return btn.dataset.state; } };
})();
