/* xmas291 - MojoMagicTV Christmas decorations overlay (Dec 24 2026).
   Additive + self-contained: remove the two [data-xmas291] tags from index.html to take it down.
   One string-light strip, two corner sprigs, one snow canvas, one roster note. No per-route nodes. */
(function () {
  'use strict';
  if (window.__xmas291 || document.querySelector('[data-xmas291-root]')) return;
  window.__xmas291 = true;

  var NS = 'http://www.w3.org/2000/svg';
  var COLORS = ['#f4d58d', '#b83a3a', '#3d7a52', '#efe6d5', '#f4d58d', '#b83a3a', '#f4d58d', '#3d7a52'];

  /* The site patches window.matchMedia so prefers-reduced-motion never matches (t999).
     Read the real OS preference from a CSS custom property switched by a media query instead. */
  var probe = document.createElement('i');
  probe.id = 'xmas291-motion-probe';
  probe.setAttribute('aria-hidden', 'true');
  probe.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none;';
  var probeStyle = document.createElement('style');
  probeStyle.textContent = '#xmas291-motion-probe{--xmas291-rm:0}@media (prefers-reduced-motion: reduce){#xmas291-motion-probe{--xmas291-rm:1}}';
  function reducedMotion() {
    try { return getComputedStyle(probe).getPropertyValue('--xmas291-rm').trim() === '1'; } catch (e) { return false; }
  }

  function el(tag, cls) { var e = document.createElement(tag); if (cls) e.className = cls; e.setAttribute('aria-hidden', 'true'); return e; }
  function svgEl(tag, attrs) { var e = document.createElementNS(NS, tag); for (var k in attrs) e.setAttribute(k, attrs[k]); return e; }

  /* ---------- string lights ---------- */
  var top = el('div', 'xmas291 xmas291-top');
  top.setAttribute('data-xmas291-root', '');
  var lights = svgEl('svg', { 'aria-hidden': 'true', focusable: 'false' });
  top.appendChild(lights);

  function drawLights() {
    var W = Math.max(1, window.innerWidth);
    var mobile = W < 600;
    var H = mobile ? 15 : 32;
    lights.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    lights.setAttribute('width', W);
    lights.setAttribute('height', H);
    while (lights.firstChild) lights.removeChild(lights.firstChild);
    var defs = svgEl('defs', {});
    var g = svgEl('radialGradient', { id: 'xmas291-glow' });
    g.appendChild(svgEl('stop', { offset: '0', 'stop-color': '#fff4d6', 'stop-opacity': '.55' }));
    g.appendChild(svgEl('stop', { offset: '1', 'stop-color': '#f4d58d', 'stop-opacity': '0' }));
    defs.appendChild(g);
    lights.appendChild(defs);

    var spacing = mobile ? 34 : 58;
    var n = Math.max(4, Math.round(W / spacing));
    var sw = W / n;
    var sag = mobile ? 5.5 : 13;
    var y0 = mobile ? 1.2 : 2;
    var d = 'M0 ' + y0;
    for (var i = 0; i < n; i++) {
      var xa = i * sw, xb = (i + 1) * sw;
      d += ' Q ' + ((xa + xb) / 2).toFixed(1) + ' ' + (y0 + sag * 2).toFixed(1) + ' ' + xb.toFixed(1) + ' ' + y0;
    }
    lights.appendChild(svgEl('path', { d: d, fill: 'none', stroke: '#2a2620', 'stroke-width': mobile ? '0.9' : '1.2', 'stroke-opacity': '.95' }));
    lights.appendChild(svgEl('path', { d: d, fill: 'none', stroke: '#6b5a3a', 'stroke-width': mobile ? '0.4' : '0.5', 'stroke-opacity': '.55' }));

    var bulbH = mobile ? 5.2 : 8.5, bulbW = mobile ? 3.4 : 5.4;
    for (var j = 0; j < n; j++) {
      var cx = (j + 0.5) * sw;
      var cy = y0 + sag; /* bottom of the quadratic sag */
      var col = COLORS[j % COLORS.length];
      var grp = svgEl('g', { 'class': 'xmas291-bulb xmas291-bulb--' + 'abc'[j % 3] });
      grp.appendChild(svgEl('circle', { cx: cx.toFixed(1), cy: (cy + bulbH * 0.55).toFixed(1), r: (bulbH * 1.25).toFixed(1), fill: col, opacity: '.16' }));
      grp.appendChild(svgEl('rect', { x: (cx - bulbW * 0.32).toFixed(1), y: (cy - 1.2).toFixed(1), width: (bulbW * 0.64).toFixed(1), height: (mobile ? 1.8 : 2.6).toFixed(1), rx: '0.6', fill: '#3a3326' }));
      grp.appendChild(svgEl('ellipse', { cx: cx.toFixed(1), cy: (cy + bulbH * 0.55).toFixed(1), rx: (bulbW / 2).toFixed(1), ry: (bulbH / 2).toFixed(1), fill: col }));
      grp.appendChild(svgEl('ellipse', { cx: (cx - bulbW * 0.14).toFixed(1), cy: (cy + bulbH * 0.38).toFixed(1), rx: (bulbW * 0.16).toFixed(1), ry: (bulbH * 0.18).toFixed(1), fill: '#fff8e6', opacity: '.7' }));
      lights.appendChild(grp);
    }
  }

  /* ---------- corner pine + holly sprigs (shallow, hugging the top edge) ---------- */
  function sprig(side) {
    var c = el('div', 'xmas291 xmas291-corner xmas291-corner--' + side);
    var s = svgEl('svg', { viewBox: '0 0 150 32', 'aria-hidden': 'true', focusable: 'false', preserveAspectRatio: 'xMinYMin meet' });
    var pine = '#3d7a52', pineDk = '#2c5a3c', frost = '#dfe8e2';
    /* main bough sweeping in from the corner along the top */
    s.appendChild(svgEl('path', { d: 'M0 3 C 30 4, 70 7, 118 12', fill: 'none', stroke: '#4a3a26', 'stroke-width': '1.4', 'stroke-linecap': 'round' }));
    var needles = '';
    for (var i = 0; i < 16; i++) {
      var x = 4 + i * 7;
      var yb = 3 + (x / 118) * 9;
      var len = 11 - i * 0.35;
      needles += 'M' + x.toFixed(1) + ' ' + yb.toFixed(1) + ' l ' + (len * 0.55).toFixed(1) + ' ' + len.toFixed(1) + ' ';
      needles += 'M' + x.toFixed(1) + ' ' + yb.toFixed(1) + ' l ' + (len * 0.95).toFixed(1) + ' ' + (len * 0.45).toFixed(1) + ' ';
      if (i % 2 === 0) needles += 'M' + x.toFixed(1) + ' ' + yb.toFixed(1) + ' l ' + (len * 0.2).toFixed(1) + ' ' + (-Math.min(yb - 0.5, 3)).toFixed(1) + ' ';
    }
    s.appendChild(svgEl('path', { d: needles, fill: 'none', stroke: pineDk, 'stroke-width': '2.2', 'stroke-linecap': 'round', opacity: '.9' }));
    s.appendChild(svgEl('path', { d: needles, fill: 'none', stroke: pine, 'stroke-width': '1.2', 'stroke-linecap': 'round', opacity: '.95' }));
    /* frost tips */
    s.appendChild(svgEl('path', { d: 'M2 2 C 34 3, 72 6, 112 11', fill: 'none', stroke: frost, 'stroke-width': '0.8', 'stroke-opacity': '.45', 'stroke-linecap': 'round' }));
    /* holly leaves + berries near the corner */
    s.appendChild(svgEl('path', { d: 'M14 12 C 20 8, 30 9, 34 15 C 30 17, 27 15, 25 18 C 22 16, 17 17, 14 12 Z', fill: '#356b47', stroke: '#234a31', 'stroke-width': '.5' }));
    s.appendChild(svgEl('path', { d: 'M12 14 C 8 18, 9 26, 15 28 C 17 24, 15 22, 18 20 C 16 18, 16 15, 12 14 Z', fill: '#2f6140', stroke: '#234a31', 'stroke-width': '.5' }));
    s.appendChild(svgEl('circle', { cx: '17', cy: '17', r: '2.6', fill: '#b83a3a' }));
    s.appendChild(svgEl('circle', { cx: '21.5', cy: '19', r: '2.3', fill: '#a33333' }));
    s.appendChild(svgEl('circle', { cx: '18', cy: '21.5', r: '2.2', fill: '#b83a3a' }));
    s.appendChild(svgEl('circle', { cx: '16.3', cy: '16.2', r: '.8', fill: '#f1c9c9', opacity: '.7' }));
    /* xmas292: frosted snow caps resting on the bough and holly */
    var snow = '#f3f7fb';
    s.appendChild(svgEl('path', { d: 'M0 1.6 C 30 2.2, 70 5.2, 116 10.4', fill: 'none', stroke: snow, 'stroke-width': '2.4', 'stroke-opacity': '.78', 'stroke-linecap': 'round' }));
    s.appendChild(svgEl('path', { d: 'M0 0.8 C 26 1.2, 60 3.6, 100 8.2', fill: 'none', stroke: '#ffffff', 'stroke-width': '1.1', 'stroke-opacity': '.7', 'stroke-linecap': 'round' }));
    var caps = [[6, 2.2, 7, 1.6], [26, 3.4, 8, 1.7], [48, 5.2, 7.5, 1.6], [70, 7.2, 7, 1.5], [90, 9.2, 6, 1.4], [106, 11, 4.5, 1.2]];
    for (var ci = 0; ci < caps.length; ci++) {
      var cp = caps[ci];
      s.appendChild(svgEl('ellipse', { cx: String(cp[0]), cy: String(cp[1]), rx: String(cp[2]), ry: String(cp[3]), fill: snow, opacity: '.82' }));
    }
    /* snow settled on the holly leaves */
    s.appendChild(svgEl('path', { d: 'M15 11.6 C 20 8.4, 28 9, 32.5 13.6', fill: 'none', stroke: snow, 'stroke-width': '1.5', 'stroke-opacity': '.8', 'stroke-linecap': 'round' }));
    s.appendChild(svgEl('path', { d: 'M11.6 15 C 8.6 19, 9.4 25, 13.6 27.4', fill: 'none', stroke: snow, 'stroke-width': '1.3', 'stroke-opacity': '.7', 'stroke-linecap': 'round' }));
    c.appendChild(s);
    return c;
  }
  top.appendChild(sprig('l'));
  top.appendChild(sprig('r'));

  /* ---------- snow ---------- */
  var canvas = el('canvas', 'xmas291 xmas291-snow');
  var ctx = canvas.getContext('2d');
  var flakes = [];
  var raf = 0, lastT = 0, running = false;
  var dpr = 1, VW = 0, VH = 0;

  function targetCount() { return window.innerWidth < 600 ? 25 : 50; }
  function mkFlake(anywhere) {
    var depth = Math.random();
    return {
      x: Math.random() * VW,
      y: anywhere ? Math.random() * VH : -6,
      r: 0.8 + depth * 1.9,
      vy: 14 + depth * 26,          /* px per second, slow */
      sway: 6 + Math.random() * 14,
      ph: Math.random() * Math.PI * 2,
      sp: 0.4 + Math.random() * 0.6,
      a: 0.18 + depth * 0.37        /* 0.18 - 0.55 */
    };
  }
  function sizeCanvas() {
    dpr = 1; /* soft snow needs no retina buffer; keeps fill cost low */
    VW = window.innerWidth; VH = window.innerHeight;
    canvas.width = Math.round(VW * dpr); canvas.height = Math.round(VH * dpr);
    canvas.style.width = VW + 'px'; canvas.style.height = VH + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var want = targetCount();
    while (flakes.length < want) flakes.push(mkFlake(true));
    if (flakes.length > want) flakes.length = want;
  }
  function paint() {
    ctx.clearRect(0, 0, VW, VH);
    for (var i = 0; i < flakes.length; i++) {
      var f = flakes[i];
      ctx.globalAlpha = f.a;
      ctx.fillStyle = '#f3efe6';
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  function step(t) {
    raf = 0;
    if (!running) return;
    if (lastT && t - lastT < 45) { raf = requestAnimationFrame(step); return; } /* ~22 fps is plenty for slow snow */
    var dt = lastT ? Math.min(0.08, (t - lastT) / 1000) : 0.033;
    lastT = t;
    if (!lastTribute) {
      for (var i = 0; i < flakes.length; i++) {
        var f = flakes[i];
        f.y += f.vy * dt;
        f.ph += f.sp * dt;
        f.x += Math.sin(f.ph) * f.sway * dt;
        if (f.y - f.r > VH) { var nf = mkFlake(false); nf.x = Math.random() * VW; flakes[i] = nf; }
        if (f.x < -4) f.x = VW + 4; else if (f.x > VW + 4) f.x = -4;
      }
      paint();
    }
    raf = requestAnimationFrame(step);
  }
  function startSnow() {
    if (running || document.hidden || reducedMotion()) return;
    running = true; lastT = 0;
    raf = requestAnimationFrame(step);
  }
  function stopSnow() {
    running = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }
  function staticSnow() { stopSnow(); paint(); }


  /* ---------- xmas292: static snow (frost haze, snow field, bottom drift) ---------- */
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  var frost = el('div', 'xmas291 xmas291-frost');

  var field = el('div', 'xmas291 xmas291-field');
  var fieldSvg = svgEl('svg', { 'aria-hidden': 'true', focusable: 'false', preserveAspectRatio: 'none' });
  field.appendChild(fieldSvg);
  function crystal(x, y, r, rot, op) {
    var g = svgEl('g', { transform: 'translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ') rotate(' + rot.toFixed(0) + ')', stroke: '#f4f8fc', 'stroke-width': Math.max(0.6, r * 0.16).toFixed(2), 'stroke-linecap': 'round', opacity: op.toFixed(2), fill: 'none' });
    var d = '';
    for (var k = 0; k < 6; k++) {
      var an = k * Math.PI / 3;
      var ex = Math.cos(an) * r, ey = Math.sin(an) * r;
      d += 'M0 0L' + ex.toFixed(2) + ' ' + ey.toFixed(2);
      /* small side branches */
      var bx = Math.cos(an) * r * 0.55, by = Math.sin(an) * r * 0.55;
      var bl = r * 0.32;
      d += 'M' + bx.toFixed(2) + ' ' + by.toFixed(2) + 'L' + (bx + Math.cos(an + 1.05) * bl).toFixed(2) + ' ' + (by + Math.sin(an + 1.05) * bl).toFixed(2);
      d += 'M' + bx.toFixed(2) + ' ' + by.toFixed(2) + 'L' + (bx + Math.cos(an - 1.05) * bl).toFixed(2) + ' ' + (by + Math.sin(an - 1.05) * bl).toFixed(2);
    }
    g.appendChild(svgEl('path', { d: d }));
    return g;
  }
  function drawField() {
    var W = Math.max(1, window.innerWidth), H = Math.max(1, window.innerHeight);
    var mobile = W < 600;
    fieldSvg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    while (fieldSvg.firstChild) fieldSvg.removeChild(fieldSvg.firstChild);
    var R = rng(292024);
    var dots = mobile ? 46 : 110;
    var crystals = mobile ? 9 : 20;
    function place() {
      /* bias toward top edge, corners and outer flanks; keep the middle calm */
      var z = R(), x, y;
      if (z < 0.36) { x = R() * W; y = R() * H * 0.2; }
      else if (z < 0.64) { x = R() * W * (mobile ? 0.07 : 0.11); y = R() * H; }
      else if (z < 0.92) { x = W - R() * W * (mobile ? 0.07 : 0.11); y = R() * H; }
      else { x = R() < 0.5 ? R() * W * 0.22 : W - R() * W * 0.22; y = H * (0.78 + R() * 0.2); }
      return [x, y];
    }
    for (var i = 0; i < dots; i++) {
      var pt = place();
      var rr = 0.6 + R() * 1.5;
      var edge = pt[0] < W * 0.14 || pt[0] > W * 0.86 || pt[1] < H * 0.2;
      var op = (edge ? 0.34 : 0.22) + R() * 0.36;
      fieldSvg.appendChild(svgEl('circle', { cx: pt[0].toFixed(1), cy: pt[1].toFixed(1), r: rr.toFixed(2), fill: '#f4f8fc', opacity: op.toFixed(2) }));
    }
    for (var j = 0; j < crystals; j++) {
      var q = place();
      var cr = 3 + R() * (mobile ? 3.5 : 5);
      var flank = q[0] < W * 0.14 || q[0] > W * 0.86;
      fieldSvg.appendChild(crystal(q[0], q[1], cr, R() * 60, (flank ? 0.42 : 0.3) + R() * 0.3));
    }
  }

  var drift = el('div', 'xmas291 xmas291-drift');
  var driftSvg = svgEl('svg', { 'aria-hidden': 'true', focusable: 'false', preserveAspectRatio: 'none' });
  drift.appendChild(driftSvg);
  function drawDrift() {
    var W = Math.max(1, window.innerWidth);
    var H = W < 600 ? 24 : 30;
    driftSvg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    while (driftSvg.firstChild) driftSvg.removeChild(driftSvg.firstChild);
    var defs = svgEl('defs', {});
    var lg = svgEl('linearGradient', { id: 'xmas291-driftmist', x1: '0', y1: '0', x2: '0', y2: '1' });
    lg.appendChild(svgEl('stop', { offset: '0', 'stop-color': '#e6edf6', 'stop-opacity': '0' }));
    lg.appendChild(svgEl('stop', { offset: '0.55', 'stop-color': '#e6edf6', 'stop-opacity': '.012' }));
    lg.appendChild(svgEl('stop', { offset: '1', 'stop-color': '#eef3fa', 'stop-opacity': '.04' }));
    defs.appendChild(lg);
    var wg = svgEl('linearGradient', { id: 'xmas291-driftwave', x1: '0', y1: '0', x2: '0', y2: '1' });
    wg.appendChild(svgEl('stop', { offset: '0', 'stop-color': '#f2f6fb', 'stop-opacity': '.035' }));
    wg.appendChild(svgEl('stop', { offset: '1', 'stop-color': '#f2f6fb', 'stop-opacity': '.07' }));
    defs.appendChild(wg);
    driftSvg.appendChild(defs);
    driftSvg.appendChild(svgEl('rect', { x: '0', y: '0', width: String(W), height: String(H), fill: 'url(#xmas291-driftmist)' }));
    /* back drift: gentle long swells */
    var seg = W < 600 ? 70 : 120;
    function wave(base, amp, phase, fill, op) {
      var d = 'M0 ' + H + ' L0 ' + (base + Math.sin(phase) * amp).toFixed(1);
      for (var x = 0; x < W; x += seg) {
        var x2 = Math.min(W, x + seg);
        var y1 = base + Math.sin(phase + x / seg * 1.7) * amp;
        var y2 = base + Math.sin(phase + x2 / seg * 1.7) * amp;
        d += ' C ' + (x + seg * 0.35).toFixed(1) + ' ' + (y1 - amp * 0.9).toFixed(1) + ', ' + (x2 - seg * 0.35).toFixed(1) + ' ' + (y2 - amp * 0.9).toFixed(1) + ', ' + x2.toFixed(1) + ' ' + y2.toFixed(1);
      }
      d += ' L' + W + ' ' + H + ' Z';
      driftSvg.appendChild(svgEl('path', { d: d, fill: fill, opacity: op }));
    }
    wave(H * 0.42, H * 0.12, 0.6, '#e3ebf5', '.03');
    wave(H * 0.66, H * 0.1, 2.4, 'url(#xmas291-driftwave)', '1');
    /* settled snow grains along the drift */
    var R = rng(7771);
    var n = Math.round(W / (W < 600 ? 9 : 12));
    for (var i = 0; i < n; i++) {
      driftSvg.appendChild(svgEl('circle', { cx: (R() * W).toFixed(1), cy: (H * 0.6 + R() * H * 0.38).toFixed(1), r: (0.5 + R() * 0.9).toFixed(2), fill: '#ffffff', opacity: (0.22 + R() * 0.3).toFixed(2) }));
    }
  }


  /* ---------- xmas293: sculpted corner snow piles (static SVG) ---------- */
  function pileSvg(kind) {
    var s = svgEl('svg', { viewBox: kind === 'b' ? '0 0 250 80' : '0 0 120 26', preserveAspectRatio: 'none', 'aria-hidden': 'true', focusable: 'false' });
    var uid = 'xmas293-' + kind + '-' + Math.random().toString(36).slice(2, 7);
    var defs = svgEl('defs', {});
    function grad(id, stops) {
      var g = svgEl('linearGradient', { id: id, x1: '0', y1: '0', x2: '0', y2: '1' });
      stops.forEach(function (st) { g.appendChild(svgEl('stop', { offset: st[0], 'stop-color': st[1], 'stop-opacity': st[2] })); });
      defs.appendChild(g);
    }
    s.appendChild(defs);
    function sparkle(x, y, r, op) {
      var d = 'M' + x + ' ' + (y - r) + ' Q' + x + ' ' + y + ' ' + (x + r) + ' ' + y + ' Q' + x + ' ' + y + ' ' + x + ' ' + (y + r) + ' Q' + x + ' ' + y + ' ' + (x - r) + ' ' + y + ' Q' + x + ' ' + y + ' ' + x + ' ' + (y - r) + ' Z';
      s.appendChild(svgEl('path', { d: d, fill: '#ffffff', opacity: String(op) }));
    }
    if (kind === 'b') {
      /* back bank: cool slate-blue shadow side */
      grad(uid + 'a', [['0', '#c9d6e6', '.62'], ['0.55', '#b8c8dc', '.5'], ['1', '#9fb1c9', '.34']]);
      /* middle frosty body */
      grad(uid + 'b', [['0', '#eef3f9', '.8'], ['0.5', '#dce6f2', '.66'], ['1', '#c3d1e3', '.46']]);
      /* front crest highlight */
      grad(uid + 'c', [['0', '#fbfdff', '.9'], ['0.6', '#f4f8fc', '.74'], ['1', '#e2eaf4', '.5']]);
      s.appendChild(svgEl('path', { d: 'M0 80 L0 14 C 14 6, 30 4, 44 12 C 56 19, 62 30, 78 36 C 92 41, 104 38, 118 46 C 140 58, 170 66, 200 72 C 220 76, 236 78.5, 250 80 Z', fill: 'url(#' + uid + 'a)' }));
      s.appendChild(svgEl('path', { d: 'M0 80 L0 26 C 12 18, 26 16, 40 23 C 52 29, 60 40, 76 45 C 92 50, 104 47, 118 54 C 142 65, 172 72, 204 76.5 C 222 78.6, 238 79.4, 250 80 Z', fill: 'url(#' + uid + 'b)' }));
      s.appendChild(svgEl('path', { d: 'M0 80 L0 40 C 10 33, 22 31, 34 37 C 46 43, 54 52, 70 56 C 86 60, 100 58, 114 63 C 138 71, 170 76, 206 78.6 C 224 79.6, 238 79.9, 250 80 Z', fill: 'url(#' + uid + 'c)' }));
      /* soft shadow line where the front mound meets the middle bank */
      s.appendChild(svgEl('path', { d: 'M0 40 C 10 33, 22 31, 34 37 C 46 43, 54 52, 70 56 C 86 60, 100 58, 114 63 C 138 71, 170 76, 206 78.6', fill: 'none', stroke: '#8fa3bd', 'stroke-width': '1.2', 'stroke-opacity': '.28' }));
      s.appendChild(svgEl('path', { d: 'M0 26 C 12 18, 26 16, 40 23 C 52 29, 60 40, 76 45 C 92 50, 104 47, 118 54', fill: 'none', stroke: '#ffffff', 'stroke-width': '1.1', 'stroke-opacity': '.45' }));
      /* crisp grains + sparkles resting along the ridges */
      var grains = [[8, 20, 1.3], [22, 15, 1.1], [36, 19, 1.4], [50, 27, 1.0], [64, 36, 1.2], [84, 40, 1.0], [98, 45, 1.1], [112, 50, 0.9], [130, 58, 1.0], [150, 65, 0.9], [22, 33, 0.9], [40, 40, 1.0], [60, 50, 0.8], [90, 58, 0.9], [30, 60, 1.1], [14, 66, 0.9], [52, 68, 0.8], [76, 72, 0.9], [120, 74, 0.8]];
      grains.forEach(function (g) { s.appendChild(svgEl('circle', { cx: String(g[0]), cy: String(g[1]), r: String(g[2]), fill: '#ffffff', opacity: '.8' })); });
      sparkle(30, 22, 3.2, .9); sparkle(70, 40, 2.6, .8); sparkle(108, 51, 2.2, .75); sparkle(44, 52, 2.4, .7);
    } else {
      grad(uid + 'a', [['0', '#c9d6e6', '.7'], ['1', '#b8c8dc', '.45']]);
      grad(uid + 'b', [['0', '#eef3f9', '.82'], ['1', '#dce6f2', '.6']]);
      grad(uid + 'c', [['0', '#ffffff', '.95'], ['1', '#f4f8fc', '.78']]);
      /* back bank: cool slate shadow */
      s.appendChild(svgEl('path', { d: 'M0 0 L0 25 C 10 25, 18 21, 28 19 C 40 16.5, 48 18, 60 14 C 74 9.5, 86 6, 100 3.5 C 108 2, 115 1, 120 0 Z', fill: 'url(#' + uid + 'a)' }));
      /* middle frosty bank with a soft second bump */
      s.appendChild(svgEl('path', { d: 'M0 0 L0 20 C 9 20, 16 16.5, 25 15 C 36 13, 44 14.5, 54 11 C 66 7, 78 4.5, 92 2.5 C 103 1, 112 0.5, 120 0 Z', fill: 'url(#' + uid + 'b)' }));
      /* front crest highlight */
      s.appendChild(svgEl('path', { d: 'M0 0 L0 14 C 8 14, 14 11, 22 10 C 32 8.5, 40 10, 48 7.5 C 60 4.5, 72 2.8, 86 1.6 C 98 0.6, 110 0.3, 120 0 Z', fill: 'url(#' + uid + 'c)' }));
      s.appendChild(svgEl('path', { d: 'M0 20 C 9 20, 16 16.5, 25 15 C 36 13, 44 14.5, 54 11 C 66 7, 78 4.5, 92 2.5', fill: 'none', stroke: '#8fa3bd', 'stroke-width': '.8', 'stroke-opacity': '.35' }));
      [[7, 10, 1], [17, 8, 0.9], [30, 8.5, 1], [42, 7, 0.8], [56, 5, 0.8], [70, 3.2, 0.7]].forEach(function (g) { s.appendChild(svgEl('circle', { cx: String(g[0]), cy: String(g[1]), r: String(g[2]), fill: '#ffffff', opacity: '.9' })); });
      sparkle(24, 5, 2.4, .9); sparkle(46, 4, 1.8, .8);
    }
    return s;
  }
  function pile(pos, kind) {
    var d = el('div', 'xmas291 xmas291-pile xmas291-pile--' + pos);
    d.appendChild(pileSvg(kind));
    return d;
  }
  var piles = [pile('bl', 'b'), pile('br', 'b'), pile('tl', 't'), pile('tr', 't')];

  /* ---------- roster note ---------- */
  var greet = el('div', 'xmas291 xmas291-greet');
  greet.innerHTML = '<span class="xmas291-greet__rule"></span>' +
    '<svg class="xmas291-greet__flake" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><g stroke="#dcb86a" stroke-width="1.6" stroke-linecap="round"><path d="M12 2v20M3.3 7l17.4 10M3.3 17l17.4-10"/><path d="M12 5.5l-2-2M12 5.5l2-2M12 18.5l-2 2M12 18.5l2 2M6.2 8.7l-2.7-.3M6.2 8.7l-.9-2.6M17.8 15.3l2.7.3M17.8 15.3l.9 2.6M6.2 15.3l-2.7.3M6.2 15.3l-.9 2.6M17.8 8.7l2.7-.3M17.8 8.7l.9-2.6"/></g></svg>' +
    '<span class="xmas291-greet__t">Merry Christmas</span>' +
    '<svg class="xmas291-greet__flake" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><g stroke="#dcb86a" stroke-width="1.6" stroke-linecap="round"><path d="M12 2v20M3.3 7l17.4 10M3.3 17l17.4-10"/><path d="M12 5.5l-2-2M12 5.5l2-2M12 18.5l-2 2M12 18.5l2 2M6.2 8.7l-2.7-.3M6.2 8.7l-.9-2.6M17.8 15.3l2.7.3M17.8 15.3l.9 2.6M6.2 15.3l-2.7.3M6.2 15.3l-.9 2.6M17.8 8.7l2.7-.3M17.8 8.7l.9-2.6"/></g></svg>' +
    '<span class="xmas291-greet__rule xmas291-greet__rule--r"></span>';

  function isRoster() {
    var h = location.hash || '';
    if (!(h === '' || h === '#' || h === '#/' || h.indexOf('#/?') === 0)) return false;
    if (document.querySelector('.detail.is-open')) return false;
    var hd = document.querySelector('header.top');
    if (!hd) return false;
    var cs = getComputedStyle(hd);
    return cs.display !== 'none' && cs.visibility !== 'hidden' && hd.getBoundingClientRect().height > 0;
  }
  function placeGreet() {
    var hd = document.querySelector('header.top');
    if (hd && greet.parentNode !== hd) hd.appendChild(greet);
    var on = !!hd && isRoster();
    greet.classList.toggle('is-on', on);
    if (on) {
      /* sit just under the subtitle (it wraps to 2 lines at <=360px) and hide if it would touch the cards */
      var sub = hd.querySelector('p.subtitle');
      if (sub) {
        var hr = hd.getBoundingClientRect(), sr = sub.getBoundingClientRect();
        var top = Math.round(sr.bottom - hr.top + 1);
        greet.style.top = top + 'px';
        var card = document.querySelector('article.card');
        if (card) {
          var cr = card.getBoundingClientRect();
          if (cr.height > 0 && hr.top + top + greet.offsetHeight > cr.top + 0.5) greet.classList.remove('is-on');
        }
      }
    }
  }

  /* ---------- tribute detection ---------- */
  function visible(e) {
    if (!e) return false;
    var cs = getComputedStyle(e);
    if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) return false;
    var r = e.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }
  function tributeOpen() {
    var list = document.querySelectorAll('.montage.montage--window, .bj25m');
    for (var i = 0; i < list.length; i++) if (visible(list[i])) return true;
    return false;
  }
  var lastTribute = null;
  function syncTribute() {
    var t = tributeOpen();
    if (t !== lastTribute) {
      lastTribute = t;
      document.documentElement.classList.toggle('xmas291-tribute', t);
      if (t) { ctx.clearRect(0, 0, VW, VH); }
      else if (reducedMotion()) paint();
    }
  }

  /* ---------- wiring (each listener registered once) ---------- */
  var resizeT = 0;
  function onResize() {
    clearTimeout(resizeT);
    resizeT = setTimeout(function () {
      drawLights(); sizeCanvas(); paint(); drawField(); drawDrift(); placeGreet();
    }, 120);
  }
  function onVisibility() {
    if (document.hidden) stopSnow();
    else if (reducedMotion()) staticSnow();
    else startSnow();
  }
  function boot() {
    document.head.appendChild(probeStyle);
    document.body.appendChild(probe);
    document.body.appendChild(frost);
    document.body.appendChild(field);
    document.body.appendChild(drift);
    piles.forEach(function (pl) { document.body.appendChild(pl); });
    document.body.appendChild(top);
    document.body.appendChild(canvas);
    drawLights();
    sizeCanvas();
    paint();
    drawField();
    drawDrift();
    placeGreet();
    syncTribute();
    if (reducedMotion()) staticSnow(); else startSnow();
    window.addEventListener('resize', onResize, { passive: true });
    window.addEventListener('hashchange', function () { placeGreet(); syncTribute(); });
    document.addEventListener('visibilitychange', onVisibility);
    /* No MutationObserver: the site mutates footer/clock nodes hundreds of times a second.
       A light 250 ms poll keeps the tribute hide + roster note in sync at negligible cost. */
    setInterval(function () { syncTribute(); placeGreet(); }, 250);
  }
  if (document.body) boot(); else document.addEventListener('DOMContentLoaded', boot, { once: true });
})();
