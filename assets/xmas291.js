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
      drawLights(); sizeCanvas(); paint(); placeGreet();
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
    document.body.appendChild(top);
    document.body.appendChild(canvas);
    drawLights();
    sizeCanvas();
    paint();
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
