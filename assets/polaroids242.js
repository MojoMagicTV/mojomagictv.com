/* polaroids242 DRAFT (rebased on push240): Personal photos, two labeled polaroid boxes that unfold.
   Self-contained: adds its own CSS (polaroids241.css) and DOM inside the existing Off camera
   "Personal photos" section ([data-offphotos]). The site's own film box and polaroid strip are
   only hidden by CSS (.ppb-on), never removed. The separate "Humans of TwitchCon 2022" section
   ([data-tc22]) is hidden by CSS too (Mojo, Dec 17 7:14 AM ET: move its polaroids into box 2).
   Box 1 "Family & Friends": the personal polaroids from the old strip (same images, captions,
   descriptions, badge). Box 2 "Humans of TwitchCon 2022": the 10 /tc22/ scans, tap to flip and
   read the note, as in the old section. Images are lazy: requested only when their box opens.
   Click / tap / Enter / Space on a box unfolds its polaroids; again folds them back. Esc folds the
   open box. Only one box open at a time. prefers-reduced-motion: opens and closes instantly. */
(function () {
  if (window.__mojoPolaroids241) return;
  window.__mojoPolaroids241 = true;

  // Strip polaroid 10 from the hidden old TwitchCon strip markup before the browser parses it,
  // so its image is never requested. The file tc22_scan_10.webp stays on disk, unreferenced.
  (function () {
    var d = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML');
    if (!d || !d.set) return;
    Object.defineProperty(Element.prototype, 'innerHTML', {
      configurable: true,
      enumerable: d.enumerable,
      get: function () { return d.get.call(this); },
      set: function (v) {
        if (typeof v === 'string' && v.indexOf('data-id="tc22-10"') !== -1) {
          v = v.replace(/<li class="memlane__tile tcflip" data-id="tc22-10">[\s\S]*?<\/li>/, '');
        }
        d.set.call(this, v);
      }
    });
  })();

  // Drop TwitchCon polaroid 10 as soon as the hidden old section creates it, before its lazy image is requested.
  function dropTen(root) {
    var scope = root && root.querySelectorAll ? root : document;
    var tiles = scope.querySelectorAll ? scope.querySelectorAll('[data-tc22] .memlane__tile[data-id="tc22-10"]') : [];
    for (var i = 0; i < tiles.length; i++) if (tiles[i].parentNode) tiles[i].parentNode.removeChild(tiles[i]);
    if (scope.matches && scope.matches('.memlane__tile[data-id="tc22-10"]') && scope.closest('[data-tc22]') && scope.parentNode) scope.parentNode.removeChild(scope);
  }
  new MutationObserver(function (muts) {
    for (var i = 0; i < muts.length; i++) {
      var added = muts[i].addedNodes;
      for (var j = 0; j < added.length; j++) if (added[j].nodeType === 1) dropTen(added[j]);
    }
  }).observe(document.documentElement, { childList: true, subtree: true });

  // Labels from Mojo (Dec 17, 7:06 AM ET). Contents (Dec 17, 7:14 AM ET): box 1 = all the personal
  // photos already on the Off camera page; box 2 = the 10 TwitchCon polaroids.
  var BOXES = [
    { id: 'a', label: 'Family & Friends', lines: ['Family &', 'Friends'], marker: ['Family &', 'Friends'], kind: 'personal' },
    { id: 'b', label: 'Humans of TwitchCon 2022 - San Diego', lines: ['Humans of', 'TwitchCon 2022 - San Diego'], marker: ['Humans of', 'TwitchCon 2022', '- San Diego'], kind: 'tc22' },
    { id: 'c', label: 'Humans of TwitchCon 2023 - Las Vegas', lines: ['Humans of', 'TwitchCon 2023 - Las Vegas'], marker: ['Humans of', 'TwitchCon 2023', '- Las Vegas'], kind: 'lv23' }
  ];
  // New TwitchCon polaroids. Backs are TBD until Mojo says what goes on each back (asked one card at a time).
  // File names follow the ImageLab hand-off names, so cleaned versions can be re-exported to the same web file names.
  var SD_NEW = [1, 2, 3, 4, 5, 6, 7, 8].map(function (i) {
    var n = (i < 10 ? '0' : '') + i;
    return { id: 'sd22-new-' + n, src: '/tc22/sd22_new_' + n + '.webp', alt: 'Humans of TwitchCon 2022 - San Diego, new polaroid ' + i,
      label: 'Polaroid ' + (10 + i) + ', tap to flip', note: 'TBD', link: i === 7 ? 'https://www.twitch.tv/tiffaronipizza' : '' };
  });
  var LV = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(function (i) {
    var n = (i < 10 ? '0' : '') + i;
    return { id: 'lv23-' + n, src: '/tc23/lv23_' + n + '.webp', alt: 'Humans of TwitchCon 2023 - Las Vegas, polaroid ' + i,
      label: 'Polaroid ' + i + ', tap to flip', note: 'TBD', link: '' };
  });
  var STYLE = 'fan'; // 'fan' or 'grid'
  // fan: rotation / lower-arc offset by position in the row (t = -1 .. 1, left .. right)
  function fanAt(i, n) {
    var t = n > 1 ? (i / (n - 1)) * 2 - 1 : 0;
    return { r: (t * 15).toFixed(2), ty: Math.round(26 * t * t) };
  }

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  // Upright black carton in 3/4 view, drawn as layered SVG panels (spine left, front with instant-photo frame).
  function boxArt(b, k) {
    var id = 'ppbc' + k;
    var lines = b.marker || [b.label];
    var longest = Math.max.apply(null, lines.map(function (t) { return t.length; }));
    var fs = longest > 12 ? 20 : longest > 8 ? 23 : 27;
    var lh = fs * 1.25;
    // black picture area of the reference: corners (247,65) (396,41) (396,301) (247,363); centre and plane tilt
    var cx = 321.5, cy = 192.5, tilt = k === 1 ? 1.5 : -2;
    var y0 = cy + fs * 0.04 - (lines.length - 1) * lh / 2;
    var txt = lines.map(function (t, n) {
      var w = Math.min(124, t.length * fs * 0.5);
      return '<text x="' + cx + '" y="' + (y0 + n * lh).toFixed(1) + '" text-anchor="middle" dominant-baseline="central" textLength="' + w.toFixed(1) + '" lengthAdjust="spacingAndGlyphs">' + esc(t) + '</text>';
    }).join('');
    // follow the black square's plane (top edge slope -0.16), then the small hand-written tilt, both around the centre
    var plane = 'translate(' + cx + ' ' + cy + ') skewY(-9.2) rotate(' + tilt + ') translate(' + (-cx) + ' ' + (-cy) + ')';
    return '<svg class="ppb__svg" viewBox="72 -8 354 512" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg">' +
      '<defs>' +
      '<linearGradient id="' + id + 'F" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#1c1c1c"/><stop offset="1" stop-color="#141414"/></linearGradient>' +
      '<linearGradient id="' + id + 'S" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#141414"/><stop offset="0.6" stop-color="#1a1a1a"/><stop offset="1" stop-color="#1f1f1f"/></linearGradient>' +
      '<linearGradient id="' + id + 'T" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#171717"/><stop offset="1" stop-color="#202020"/></linearGradient>' +
      '<linearGradient id="' + id + 'W" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f7f7f6"/><stop offset="1" stop-color="#ebebe9"/></linearGradient>' +
      '<filter id="' + id + 'I" x="-10%" y="-10%" width="120%" height="120%">' +
      '<feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="' + (3 + k) + '" result="n"/>' +
      '<feDisplacementMap in="SourceGraphic" in2="n" scale="1.4" xChannelSelector="R" yChannelSelector="G" result="d"/>' +
      '<feColorMatrix in="n" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0.3 0 0 0 0.74" result="m"/>' +
      '<feComposite in="d" in2="m" operator="in"/>' +
      '</filter>' +
      '</defs>' +
      '<ellipse cx="245" cy="494" rx="160" ry="8" fill="#000" opacity=".45"/>' +
      // darker, slightly recessed base (plinth) under the spine and the front
      '<polygon points="98,466 150,485 233,462 233,480 206,493 160,495 104,484 98,479" fill="#090909" stroke="#2a2a2a" stroke-width="0.9"/>' +
      '<polygon points="233,462 398,384 398,399 392,404 300,452 236,481 233,480" fill="#0a0a0a" stroke="#2a2a2a" stroke-width="0.9"/>' +
      '<polyline points="100,470 150,488 233,465 394,389" fill="none" stroke="#303030" stroke-width="1.1"/>' +
      // top face (lid)
      '<polygon points="87,26 300,1 412,6 404,7 236,8" fill="url(#' + id + 'T)"/>' +
      // spine (left side face)
      '<polygon points="87,26 236,8 235,458 216,470 150,485 98,466 97,460 87,452" fill="url(#' + id + 'S)"/>' +
      // front face
      '<polygon points="236,8 404,6 412,7 412,378 404,383 236,460 233,458 235,458" fill="url(#' + id + 'F)"/>' +
      // right edge thickness
      '<polygon points="404,6 412,7 412,378 404,383" fill="#0d0d0d"/>' +
      // spine/front corner highlight
      '<polyline points="236,8 235,458" fill="none" stroke="#2e2e2e" stroke-width="1.2"/>' +
      // lid seam near the top
      '<polyline points="88,39 236,21 404,18" fill="none" stroke="#2c2c2c" stroke-width="1.3"/>' +
      '<polyline points="88,40.4 236,22.4 404,19.4" fill="none" stroke="#060606" stroke-width="0.8"/>' +
      // instant-photo frame
      '<polygon points="236,48 402,24 402,373 236,454" fill="url(#' + id + 'W)"/>' +
      // black picture area
      '<polygon points="247,65 396,41 396,301 247,363" fill="#171717"/>' +
      // spine: "Polaroid", bold white sans-serif, reading bottom to top
      '<text transform="translate(160 250) rotate(-90)" text-anchor="middle" dominant-baseline="central" fill="#f4f4f2" font-family="Arial, Helvetica Neue, Helvetica, sans-serif" font-weight="700" font-size="58" textLength="200" lengthAdjust="spacingAndGlyphs">Polaroid</text>' +
      // front label: white marker handwriting, centred in the black square, slightly off-level
      '<g transform="' + plane + '"><g class="ppb__marker" fill="#f7f7f4" opacity=".93" font-family="Permanent Marker, Marker Felt, sans-serif" font-size="' + fs + '" filter="url(#' + id + 'I)">' + txt + '</g></g>' +
      '</svg>';
  }




  // push254: when Off camera is opened from another page (#/bojo/view -> #/offcam), the boxes are
  // mounted while the overlay is still hidden, so st.clientWidth was 0 and the label plane got
  // scale(0): the labels were there but shrunk to nothing. Now a 0 width is never written, the last
  // good scale is kept, and a ResizeObserver re-fits each box as soon as it gets its real size.
  var fitRO = window.ResizeObserver ? new ResizeObserver(function (entries) {
    entries.forEach(function (en) { fitStage(en.target); });
  }) : null;
  function fitStage(st) {
    var frames = st.querySelector('.ppb__frames');
    var plane = st.querySelector('.ppb__plane--frame');
    if (!frames || !plane) return;
    var w = st.clientWidth;
    if (!w) {
      // Not laid out yet: keep the last good scale (or the design size) instead of scale(0).
      if (!plane.style.transform || /scale\(0\)/.test(plane.style.transform)) plane.style.transform = 'scale(' + (236 / 600) + ')';
      return;
    }
    plane.style.transform = 'scale(' + (w / 600) + ')';
  }
  function fitLabels(root) {
    root.querySelectorAll('.ppb__stage').forEach(function (st) {
      fitStage(st);
      if (fitRO && !st._ppbFitObserved) { st._ppbFitObserved = true; fitRO.observe(st); }
    });
  }

  // 3D Bot closed-box render (Dec 17). Transparent PNG kept as rendered, 600x800 plus @2x.
  // Label sits in the front black square via the 100x100 matrix3d from corners.json,
  // scaled from the 600x800 image coordinates to the displayed size.
  var M100 = 'matrix3d(2.56794, -0.038633, 0, 0.001514, 0.031561, 3.68701, 0, 0.000078, 0, 0, 1, 0, 297.42, 206.57, 0, 1)';

  // Lid-off frames (3D Bot). polaroids angle draft: re-rendered with the camera orbited 25 deg toward the front;
  // 1680x1760 canvas, closed 600x800 sits at offset (900,539) inside them.
  var FRAMES = [
    'matrix3d(4.373152, 0.499679, 0.000000, 0.000973, 0.100949, 3.689586, 0.000000, 0.000077, 0.000000, 0.000000, 1.000000, 0.000000, 1114.691652, 743.110183, 0.000000, 1.000000)',
    'matrix3d(4.386386, 0.501191, 0.000000, 0.000976, 0.101254, 3.700751, 0.000000, 0.000078, 0.000000, 0.000000, 1.000000, 0.000000, 1114.122291, 601.260732, 0.000000, 1.000000)',
    'matrix3d(4.413095, 0.504242, 0.000000, 0.000982, 0.101871, 3.723285, 0.000000, 0.000078, 0.000000, 0.000000, 1.000000, 0.000000, 1112.973168, 314.970597, 0.000000, 1.000000)',
    'matrix3d(4.426572, 0.505782, 0.000000, 0.000985, 0.102182, 3.734656, 0.000000, 0.000078, 0.000000, 0.000000, 1.000000, 0.000000, 1112.393342, 170.514087, 0.000000, 1.000000)',
    'matrix3d(4.408620, 0.503731, 0.000000, 0.000981, 0.115015, 3.651074, 0.000000, -0.000034, 0.000000, 0.000000, 1.000000, 0.000000, 1095.087105, 165.033453, 0.000000, 1.000000)',
    'matrix3d(4.468837, 0.510611, 0.000000, 0.000994, 0.150215, 3.389239, 0.000000, -0.000348, 0.000000, 0.000000, 1.000000, 0.000000, 956.014060, 148.317446, 0.000000, 1.000000)',
    'matrix3d(4.755992, 0.543422, 0.000000, 0.001058, 0.197860, 2.832171, 0.000000, -0.000818, 0.000000, 0.000000, 1.000000, 0.000000, 581.407846, 128.151608, 0.000000, 1.000000)',
    'matrix3d(5.014970, 0.573013, 0.000000, 0.001116, 0.228967, 1.740072, 0.000000, -0.001285, 0.000000, 0.000000, 1.000000, 0.000000, 203.066366, 181.341562, 0.000000, 1.000000)',
    'matrix3d(4.877888, 0.557350, 0.000000, 0.001085, 0.217464, 0.420281, 0.000000, -0.001492, 0.000000, 0.000000, 1.000000, 0.000000, 168.198736, 739.185583, 0.000000, 1.000000)',
    'matrix3d(4.782168, 0.546413, 0.000000, 0.001064, 0.197246, -0.482492, 0.000000, -0.001544, 0.000000, 0.000000, 1.000000, 0.000000, 172.590100, 1068.070150, 0.000000, 1.000000)',
    'matrix3d(4.761300, 0.544029, 0.000000, 0.001060, 0.188415, -0.794918, 0.000000, -0.001548, 0.000000, 0.000000, 1.000000, 0.000000, 172.600517, 1108.458949, 0.000000, 1.000000)'
  ];
  FRAMES[2] = FRAMES[2].replace('.000000, 0.000000, 1.000000', '0.000000, 0.000000, 1.000000');
  var FRAME_MS = 70;
  var preloaded = false;
  function frameUrl(i, x2) {
    var n = (i < 10 ? '0' : '') + i;
    return '/assets/polaroid_box3d/box_open_f' + n + (x2 ? '@2x' : '') + '.png?v=247';
  }
  function preloadFrames() {
    if (preloaded) return;
    preloaded = true;
    for (var i = 0; i < 11; i++) {
      var im = new Image();
      im.srcset = frameUrl(i, false) + ' 1680w, ' + frameUrl(i, true) + ' 3360w';
      im.src = frameUrl(i, false);
    }
  }
  function reduceMotion() {
    // The site replaces matchMedia so it never reports reduced motion (t999).
    // CSS media queries still see the real preference, so read a flag set there.
    var root = document.querySelector('.ppb') || document.documentElement;
    return getComputedStyle(root).getPropertyValue('--ppb-reduce').trim() === '1';
  }
  function showFrame(col, i) {
    var img = col.querySelector('.ppb__frame');
    var label = col.querySelector('.ppb__plane--frame .ppb__label3d');
    if (!img) return;
    img.srcset = frameUrl(i, false) + ' 1680w, ' + frameUrl(i, true) + ' 3360w';
    img.sizes = '(max-width: 760px) 160vw, 566px';
    img.src = frameUrl(i, false);
    if (label) {
      var tilt = label.getAttribute('data-tilt') || '0';
      label.style.transform = FRAMES[i] + ' rotate(' + tilt + 'deg)';
    }
    col.setAttribute('data-ppb-frame', String(i));
  }
  function stopAnim(col) {
    if (col._ppbTimer) { clearTimeout(col._ppbTimer); col._ppbTimer = null; }
    col._ppbAnim = (col._ppbAnim || 0) + 1;
    return col._ppbAnim;
  }
  function playFrames(col, from, to, done) {
    var token = stopAnim(col);
    var step = from < to ? 1 : -1;
    var i = from;
    showFrame(col, i);
    function tick() {
      if (col._ppbAnim !== token) return;
      if (i === to) { if (done) done(); return; }
      i += step;
      showFrame(col, i);
      col._ppbTimer = setTimeout(tick, FRAME_MS);
    }
    if (i === to) { if (done) done(); return; }
    col._ppbTimer = setTimeout(tick, FRAME_MS);
  }

  function box3d(b, k) {
    var lines = b.marker || [b.label];
    var longest = Math.max.apply(null, lines.map(function (t) { return t.length; }));
    var fs = longest > 16 ? 9 : longest > 10 ? 10.5 : 16;
    var tilt = k === 1 ? 1.5 : -2;
    var txt = lines.map(function (t) { return '<span>' + esc(t) + '</span>'; }).join('');
    return '<span class="ppb__stage">' +
      '<img class="ppb__render" src="/assets/polaroid_box3d/box_closed.png?v=247" srcset="/assets/polaroid_box3d/box_closed.png?v=247 600w, /assets/polaroid_box3d/box_closed@2x.png?v=247 1200w" sizes="(max-width: 760px) 68vw, 236px" alt="" draggable="false" decoding="async" />' +
      '<span class="ppb__frames" aria-hidden="true"><img class="ppb__frame" alt="" draggable="false" decoding="async" />' +
      '<span class="ppb__plane ppb__plane--frame"><span class="ppb__label3d" data-tilt="' + tilt + '" style="transform:' + FRAMES[0] + ' rotate(' + tilt + 'deg);font-size:' + fs + 'px">' + txt + '</span></span></span>' +
      '</span>';
  }

  var PH_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 5h16v14H4z" fill="none" stroke="#e9e4d8" stroke-width="1.4"/><circle cx="9" cy="10" r="1.8" fill="#e9e4d8"/><path d="M5 18l5-5 3.5 3.5L16 14l3 4" fill="none" stroke="#e9e4d8" stroke-width="1.4" stroke-linejoin="round"/></svg>';

  function personalItems(sec) {
    var items = [].slice.call(sec.querySelectorAll(':scope > .memlane__strip > .memlane__tile')).map(function (li) {
      var img = li.querySelector('.memlane__imgs img');
      var h3 = li.querySelector('.memlane__body h3'), pd = li.querySelector('.memlane__body p');
      var badge = li.querySelector('.memlane__badge');
      return {
        id: li.getAttribute('data-id') || '',
        src: img ? img.getAttribute('src') : '',
        pos: img ? (img.style.objectPosition || '') : '',
        title: h3 ? h3.textContent.trim() : '',
        desc: pd ? pd.textContent.trim() : '',
        badge: badge ? { src: badge.getAttribute('src'), alt: badge.getAttribute('alt') || '' } : null
      };
    }).map(function (it) {
      // Mojo, Dec 17 1:30 PM ET: swap the "Tennis with a friend" photo for his childhood picture.
      // New file offcam/me_as_a_kid.webp; the old offcam/tennis_friend.webp is left untouched (fallback layer).
      if (it.id === 'wall-tennis') { it.src = '/offcam/me_as_a_kid.webp'; it.title = 'Mini Mojo'; it.desc = ''; }
      return it;
    }).filter(function (it) { return it.src && it.id !== 'bluejacket'; }); // push271: Mojo dropped 'The mustache phase'
    // push254 (Mojo, Dec 17 9:5x PM ET): Chelsea photo right next to the Manchester one.
    var mi = items.findIndex(function (it) { return it.id === 'friends'; });
    if (mi !== -1 && !items.some(function (it) { return it.id === 'chelsea-crest'; })) {
      items.splice(mi + 1, 0, { id: 'chelsea-crest', src: '/offcam/chelsea_crest_254.webp', pos: '',
        title: 'Blue is the new red',
        desc: 'Same grin, new colours.',
        badge: null });
    }
    // push272 (Mojo, Dec 19 2026): new photo "me" at the end of Family & Friends.
    if (!items.some(function (it) { return it.id === 'me-272'; })) {
      items.push({ id: 'me-272', src: '/offcam/me_272.webp', pos: '50% 45%',
        title: 'me', desc: '', badge: null });
    }
    // push273 (Mojo, Dec 19 2026): new photo "Big Sister" at the end of Family & Friends.
    if (!items.some(function (it) { return it.id === 'big-sister-273'; })) {
      items.push({ id: 'big-sister-273', src: '/offcam/big_sister_273.webp', pos: '50% 45%',
        title: 'Big Sister', desc: '', badge: null });
    }
    return items;
  }

  // Uniform crops (Dec 17): the 10 original TwitchCon scans are shown from re-cropped copies;
  // the originals in /tc22/ are untouched. Falls back to the original if the name is unexpected.
  function uniSrc(src) {
    var m = /tc22_scan_(\d\d)\.webp/.exec(src || '');
    return m ? '/tc22/tc22_uni_' + m[1] + '.webp' : src;
  }

  function tc22Items() {
    var t = document.querySelector('.offpage [data-tc22]') || document.querySelector('[data-tc22]');
    if (!t) return [];
    return [].slice.call(t.querySelectorAll('.memlane__tile.tcflip')).map(function (li) {
      var img = li.querySelector('.tcflip__front img');
      var txt = li.querySelector('.tcflip__text');
      var card = li.querySelector('.tcflip__card');
      return {
        id: li.getAttribute('data-id') || '',
        src: img ? uniSrc(img.getAttribute('src')) : '',
        alt: img ? (img.getAttribute('alt') || '') : '',
        label: card ? (card.getAttribute('aria-label') || '') : '',
        note: txt ? txt.textContent : ''
      };
    }).filter(function (it) { return it.src && it.id !== 'tc22-10' && !/tc22_(scan|uni)_10/.test(it.src); });
  }

  function itemsFor(b, sec) { return b.kind === 'tc22' ? tc22Items().concat(SD_NEW) : b.kind === 'lv23' ? LV.slice() : personalItems(sec); }


  // Intrinsic size of Mojo's hand crops after web scaling, so each card keeps its own height before the image loads.
  var DIMS = {
    '/tc22/tc22_uni_01.webp': [715, 861], '/tc22/tc22_uni_02.webp': [714, 872], '/tc22/tc22_uni_03.webp': [714, 863],
    '/tc22/tc22_uni_04.webp': [712, 861], '/tc22/tc22_uni_05.webp': [711, 873], '/tc22/tc22_uni_06.webp': [710, 859],
    '/tc22/tc22_uni_07.webp': [712, 861], '/tc22/tc22_uni_08.webp': [711, 865], '/tc22/tc22_uni_09.webp': [716, 868],
    '/tc22/sd22_new_01.webp': [720, 859], '/tc22/sd22_new_02.webp': [720, 873], '/tc22/sd22_new_03.webp': [720, 897],
    '/tc22/sd22_new_04.webp': [720, 882], '/tc22/sd22_new_05.webp': [720, 879], '/tc22/sd22_new_06.webp': [720, 900],
    '/tc22/sd22_new_07.webp': [720, 882], '/tc22/sd22_new_08.webp': [720, 892],
    '/tc23/lv23_01.webp': [720, 861], '/tc23/lv23_02.webp': [720, 888], '/tc23/lv23_03.webp': [720, 905],
    '/tc23/lv23_04.webp': [720, 873], '/tc23/lv23_05.webp': [720, 863], '/tc23/lv23_06.webp': [720, 893],
    '/tc23/lv23_07.webp': [720, 882], '/tc23/lv23_08.webp': [720, 875], '/tc23/lv23_09.webp': [720, 857],
    '/tc23/lv23_10.webp': [720, 880], '/tc23/lv23_11.webp': [720, 932]
  };
  function dimAttr(src) {
    var d = DIMS[src];
    return d ? ' width="' + d[0] + '" height="' + d[1] + '"' : '';
  }

  function polMarkup(b, it, i, n, perRow) {
    var rowN = Math.min(perRow, n - Math.floor(i / perRow) * perRow);
    var f = fanAt(i % perRow, rowN);
    var r = STYLE === 'grid' ? 0 : f.r;
    var ty = STYLE === 'grid' ? 0 : f.ty;
    var brk = (perRow < n && i > 0 && i % perRow === 0) ? '<li class="ppb__pol ppb__pol--break" aria-hidden="true"></li>' : '';
    var st = ' style="--i:' + i + ';--n:' + n + ';--r:' + r + 'deg;--ty:' + ty + 'px"';
    if (b.kind !== 'personal') {
      return brk + '<li class="ppb__pol ppb__pol--tc" data-id="' + esc(it.id) + '"' + st + '>' +
        '<div class="ppb__flip" role="button" tabindex="0" aria-pressed="false" aria-label="' + esc(it.label || it.alt) + '">' +
        '<div class="ppb__face ppb__face--front"><img data-ppb-src="' + esc(it.src) + '" alt="' + esc(it.alt) + '"' + dimAttr(it.src) + ' decoding="async" draggable="false" /></div>' +
        '<div class="ppb__face ppb__face--back"><div class="ppb__note">' + esc(it.note) +
        (it.link ? '<a class="ppb__link" href="' + esc(it.link) + '" target="_blank" rel="noopener noreferrer">' + esc(it.link.replace(/^https?:\/\/(www\.)?/, '')) + '</a>' : '') + '</div></div>' +
        '</div></li>';
    }
    return brk + '<li class="ppb__pol" data-id="' + esc(it.id) + '"' + st + '>' +
      '<div class="ppb__img"><img data-ppb-src="' + esc(it.src) + '" alt="' + esc(it.title) + '"' + (it.pos ? ' style="object-position:' + esc(it.pos) + '"' : '') + ' decoding="async" draggable="false" /></div>' +
      '<div class="ppb__cap"><span class="ppb__cap-t">' + esc(it.title) + '</span>' +
      (it.desc ? '<span class="ppb__cap-d">' + esc(it.desc) + '</span>' : '') +
      (it.badge ? '<img class="ppb__badge" data-ppb-src="' + esc(it.badge.src) + '" alt="' + esc(it.badge.alt) + '" width="22" height="22" decoding="async" draggable="false" />' : '') +
      '</div></li>';
  }

  function colMarkup(b, k, items) {
    var n = items.length;
    var perRow = n > 6 ? Math.ceil(n / 2) : n;   // more than 6 polaroids: two fan rows
    var pols = items.map(function (it, i) { return polMarkup(b, it, i, n, perRow); }).join('');
    var hint = b.kind !== 'personal' ? '<p class="ppb__fliphint">Tap a polaroid to flip it</p>' : '';
    return { col: '<div class="ppb__col" data-ppb-col="' + esc(b.id) + '">' +
      '<button type="button" class="ppb__box" id="ppb-btn-' + esc(b.id) + '" aria-expanded="false" aria-controls="ppb-spread-' + esc(b.id) + '" aria-label="' + esc(b.label) + ', ' + n + ' polaroids">' +
      box3d(b, k) + '</button>' +
      '<span class="ppb__under" aria-hidden="true">' + esc(b.label) + '</span>' +
      '<p class="ppb__hint" aria-hidden="true">Click to unfold</p></div>',
      spread: '<div class="ppb__spread" data-ppb-spread="' + esc(b.id) + '" id="ppb-spread-' + esc(b.id) + '" role="region" aria-labelledby="ppb-btn-' + esc(b.id) + '" inert>' +
      '<div class="ppb__inner"><p class="ppb__spreadtitle" aria-hidden="true">' + esc(b.label) + '</p>' + hint + '<ol class="ppb__fan" aria-label="' + esc(b.label) + ' polaroids">' + pols + '</ol></div></div>' };
  }

  function spreadOf(col) { return col.closest('.ppb').querySelector('[data-ppb-spread="' + col.getAttribute('data-ppb-col') + '"]'); }
  function colOf(spread) { return spread.closest('.ppb').querySelector('[data-ppb-col="' + spread.getAttribute('data-ppb-spread') + '"]'); }
  function revealSpread(spread) {
    spread.classList.add('is-open');
    spread.removeAttribute('inert');
    // lazy: first open requests this box's images, after the lid has landed
    spread.querySelectorAll('img[data-ppb-src]').forEach(function (im) { im.setAttribute('src', im.getAttribute('data-ppb-src')); im.removeAttribute('data-ppb-src'); });
  }
  function hideSpread(spread) {
    spread.classList.remove('is-open');
    spread.setAttribute('inert', '');
    spread.querySelectorAll('.ppb__flip.is-flipped').forEach(function (c) { c.classList.remove('is-flipped'); c.setAttribute('aria-pressed', 'false'); });
  }

  // Open composition bounds inside the 1440x1760 frames, union of f00..f10 content.
  // polaroids angle draft: frames canvas is now 1680x1760, closed 600x800 sits at offset (900,539)
  var COMP = { l: 60, t: 70, r: 1605, b: 1560 };
  function scrollPort() {
    // polaroids angle draft: the Off camera window that actually clips (overflow hidden/auto) and scrolls is
    // .offov__win, inset from .offpage. Clamp and scroll against that window so the open box is never cut.
    var el = document.querySelector('.offpage.is-open .offov__win') || document.querySelector('.offov__win') ||
      document.querySelector('.offpage.is-open') || document.scrollingElement;
    var r = el.getBoundingClientRect();
    return { el: el, left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
  }
  function layoutOpen(col) {
    var stage = col.querySelector('.ppb__stage');
    var frames = col.querySelector('.ppb__frames');
    if (!stage || !frames) return;
    frames.style.transform = '';
    var st = stage.getBoundingClientRect();
    var scale0 = st.width / 600; // displayed px per closed-image px; frame uses the same scale
    // content box at k=1, in viewport coords
    var originX = st.left - 900 * scale0;
    var originY = st.top - 539 * scale0;
    var c = {
      l: originX + COMP.l * scale0,
      t: originY + COMP.t * scale0,
      r: originX + COMP.r * scale0,
      b: originY + COMP.b * scale0
    };
    var port = scrollPort();
    var pad = 12;
    var availW = port.width - pad * 2;
    var availH = port.height - pad * 2;
    var cw = c.r - c.l, ch = c.b - c.t;
    var k = Math.min(1, availW / cw);
    // Shrink a little so the lid, the base and the top of the fan share the view.
    var fanPreview = 170;
    var gapGuess = 90;
    var kFan = (port.height - pad * 2 - gapGuess - fanPreview) / ch;
    if (kFan < k) k = Math.max(0.55, kFan);
    // scale around the closed box centre, so the closed position stays the anchor
    var cx = st.left + 300 * scale0;
    var cy = st.top + 400 * scale0;
    function scaled(box, k) {
      return {
        l: cx + (box.l - cx) * k,
        r: cx + (box.r - cx) * k,
        t: cy + (box.t - cy) * k,
        b: cy + (box.b - cy) * k
      };
    }
    var sb = scaled(c, k);
    var dx = 0, dy = 0;
    if (sb.l < port.left + pad) dx = (port.left + pad) - sb.l;
    if (sb.r + dx > port.right - pad) dx -= (sb.r + dx) - (port.right - pad);
    // Do not shift vertically: that pulls the lid up over the page. Scroll instead.
    dy = 0;
    frames.style.transformOrigin = '71.429% 53.352%';
    frames.style.transform = 'translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px) scale(' + k.toFixed(4) + ')';
    // keep the fan below the laid-down lid
    var spread = spreadOf(col);
    var lidBottom = sb.b + dy;
    // The laid-down lid covers the caption under the box. Push that caption below the lid.
    var under = col.querySelector('.ppb__under');
    var hintEl = col.querySelector('.ppb__hint');
    if (under) under.style.marginTop = '';
    var anchor = (under && getComputedStyle(under).display !== 'none') ? under : hintEl;
    if (anchor) {
      var aTop = anchor.getBoundingClientRect().top;
      var push = Math.max(0, lidBottom + 10 - aTop);
      if (under && getComputedStyle(under).display !== 'none') under.style.marginTop = push ? push.toFixed(0) + 'px' : '';
      else if (hintEl) hintEl.style.marginTop = push ? (8 + push).toFixed(0) + 'px' : '';
    }
    var colBottom = col.getBoundingClientRect().bottom;
    var extra = Math.max(0, lidBottom + 18 - colBottom);
    spread.style.paddingTop = extra ? extra.toFixed(0) + 'px' : '';
    col._ppbLayout = { k: k, dx: dx, dy: dy, lidBottom: lidBottom };
    var port2 = scrollPort();
    var fr = frames.getBoundingClientRect();
    var topC = fr.top + COMP.t * (fr.height / 1760);
    var botC = fr.top + COMP.b * (fr.height / 1760);
    var sc = port2.el;
    if (botC > port2.bottom - pad) sc.scrollTop += botC - (port2.bottom - pad);
    port2 = scrollPort();
    fr = frames.getBoundingClientRect();
    topC = fr.top + COMP.t * (fr.height / 1760);
    botC = fr.top + COMP.b * (fr.height / 1760);
    if (topC < port2.top + pad) sc.scrollTop -= (port2.top + pad) - topC;
    // Bring the top of the fan into the same view as the lid, without pushing the lid off the top.
    var fan = spread.querySelector('.ppb__pol:not(.ppb__pol--break)');
    if (fan) {
      port2 = scrollPort();
      fr = frames.getBoundingClientRect();
      topC = fr.top + COMP.t * (fr.height / 1760);
      var fanTop = fan.getBoundingClientRect().top;
      var want = port2.bottom - pad - 150;
      if (fanTop > want) {
        var shift = fanTop - want;
        var room = topC - (port2.top + pad);
        if (shift > room) shift = Math.max(0, room);
        sc.scrollTop += shift;
      }
    }
  }
  function clearLayout(col) {
    var frames = col.querySelector('.ppb__frames');
    if (frames) frames.style.transform = '';
    var spread = spreadOf(col);
    if (spread) spread.style.paddingTop = '';
    var under = col.querySelector('.ppb__under');
    var hintEl = col.querySelector('.ppb__hint');
    if (under) under.style.marginTop = '';
    if (hintEl) hintEl.style.marginTop = '';
  }
  function syncOthers(root) {
    var active = root.querySelector('.ppb__col.is-lid, .ppb__col.is-open');
    root.classList.toggle('ppb-has-open', !!active);
  }

  function setOpen(col, open) {
    var btn = col.querySelector('.ppb__box'), spread = spreadOf(col);
    col.classList.toggle('is-open', open);
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    var hint = col.querySelector('.ppb__hint');
    if (hint) hint.textContent = open ? 'Click to fold back' : 'Click to unfold';
    var reduce = reduceMotion();
    if (open) {
      preloadFrames();
      col.classList.add('is-lid');
      syncOthers(col.closest('.ppb'));
      layoutOpen(col);
      if (reduce) {
        showFrame(col, 10);
        revealSpread(spread);
      } else {
        hideSpread(spread);
        playFrames(col, 0, 10, function () { revealSpread(spread); });
      }
    } else {
      hideSpread(spread);
      if (reduce) {
        stopAnim(col);
        showFrame(col, 0);
        col.classList.remove('is-lid');
        clearLayout(col);
        syncOthers(col.closest('.ppb'));
      } else {
        var cur = parseInt(col.getAttribute('data-ppb-frame') || '10', 10);
        playFrames(col, cur, 0, function () { col.classList.remove('is-lid'); clearLayout(col); syncOthers(col.closest('.ppb')); });
      }
    }
  }

  function toggle(col) {
    var root = col.closest('.ppb');
    var open = !col.classList.contains('is-open');
    if (open) root.querySelectorAll('.ppb__col.is-open').forEach(function (c) { if (c !== col) setOpen(c, false); });
    setOpen(col, open);
  }

  function mount(sec) {
    if (!sec || sec.querySelector(':scope > .ppb')) return;
    // wait until the site has filled the old strip and the TwitchCon section
    var tc = document.querySelector('[data-tc22]');
    if (!sec.querySelector(':scope > .memlane__strip > .memlane__tile')) return;
    if (tc && !tc.querySelector('.memlane__tile')) return;
    var root = document.createElement('div');
    root.className = 'ppb';
    root.setAttribute('data-ppb', '');
    root.setAttribute('data-ppb-style', STYLE);
    root.setAttribute('aria-label', 'Personal photo boxes');
    var parts = BOXES.map(function (b, k) { return colMarkup(b, k, itemsFor(b, sec)); });
    root.innerHTML = '<div class="ppb__boxes">' + parts.map(function (x) { return x.col; }).join('') + '</div>' +
      parts.map(function (x) { return x.spread; }).join('');
    sec.appendChild(root);
    sec.classList.add('ppb-on');
    if (tc) {
      tc.classList.add('ppb-tc22-moved');
      // Mojo, Dec 17 9:52 AM ET: drop polaroid 10. Remove its tile from the hidden old section too.
      var drop = tc.querySelector('.memlane__tile[data-id="tc22-10"]');
      if (drop && drop.parentNode) drop.parentNode.removeChild(drop);
    }
    fitLabels(root);
  }

  window.addEventListener('resize', function () {
    document.querySelectorAll('.ppb').forEach(fitLabels);
    document.querySelectorAll('.ppb__col.is-lid').forEach(layoutOpen);
  });

  document.addEventListener('pointerover', function (e) {
    var btn = e.target.closest && e.target.closest('.ppb__box');
    if (btn) preloadFrames();
  }, true);
  document.addEventListener('focusin', function (e) {
    var btn = e.target.closest && e.target.closest('.ppb__box');
    if (btn) preloadFrames();
  });

  function scan() {
    var secs = document.querySelectorAll('[data-offphotos]');
    for (var i = 0; i < secs.length; i++) mount(secs[i]);
  }

  // Delegated listeners: bound once, so re-rendered Off camera pages never stack handlers.
  function flip(card) {
    var on = card.classList.toggle('is-flipped');
    card.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
  var down = null;
  document.addEventListener('pointerdown', function (e) {
    var card = e.target.closest && e.target.closest('.ppb__flip');
    down = card ? { x: e.clientX, y: e.clientY, s: card.querySelector('.ppb__note').scrollTop } : null;
  });
  document.addEventListener('click', function (e) {
    var btn = e.target.closest && e.target.closest('.ppb__box');
    if (btn) { toggle(btn.closest('.ppb__col')); return; }
    if (e.target.closest && e.target.closest('.ppb__link')) return;
    var card = e.target.closest && e.target.closest('.ppb__flip');
    if (!card) return;
    // ignore drags and note scrolling, like the old TwitchCon section
    if (down && (Math.abs(e.clientX - down.x) > 8 || Math.abs(e.clientY - down.y) > 8)) return;
    if (down && Math.abs(card.querySelector('.ppb__note').scrollTop - down.s) > 2) return;
    flip(card);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Spacebar') return;
    var card = e.target.closest && e.target.closest('.ppb__flip');
    if (card) { e.preventDefault(); flip(card); }
  });
  // Capture phase on window: the Off camera page closes itself on Esc, so while a box is open
  // the first Esc only folds that box back (and keeps focus on its button).
  window.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    var open = document.querySelectorAll('.ppb__col.is-open');
    if (!open.length) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    open.forEach(function (c) {
      setOpen(c, false);
      var btn = c.querySelector('.ppb__box');
      var sp = spreadOf(c);
      if (document.activeElement === document.body || c.contains(document.activeElement) || sp.contains(document.activeElement)) btn.focus({ preventScroll: true });
    });
  }, true);

  var queued = false;
  var mo = new MutationObserver(function () {
    if (queued) return;
    queued = true;
    requestAnimationFrame(function () { queued = false; scan(); });
  });
  function start() { scan(); mo.observe(document.body, { childList: true, subtree: true }); }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start, { once: true });
})();
