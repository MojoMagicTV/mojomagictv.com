/* push255 (MOJ-109): character tile preview music on the main Character Select screen.
   Hovering a tile, or a tile staying open/expanded after it was hovered, selected with the keys or
   tapped, fades the main select track (audio/intro_select_local.mp3) out and fades that character's
   own page track in. When no tile is hovered and no engaged tile is open any more, the preview fades
   out and the main track fades back in. Moving straight from tile A to tile B crossfades A -> B.
   Entering a character page (/view) stops the preview at once so it never doubles the page music.
   How the main track is faded without touching the bundle: this script loads before the bundle and
   wraps AudioNode.prototype.connect. The site's music master is the first GainNode the page connects
   to the context destination. Every node the page connects into that master (music beds, landing
   bed) is routed through one extra "duck" GainNode that sits just before the master, so the master
   volume, the mute button (volume 0) and the landing 0% -> 30% dolly ramp are untouched.
   Preview voices are decoded buffers played through their own gain into the same music master, so
   they follow the right-edge volume slider and mute live and can never exceed the master volume.
   Fades use Web Audio automation (no rAF loops); nothing runs while idle. */
(function () {
  if (window.__mojoTileAudio255) return;
  var FADE = 0.45;          /* seconds, crossfade length */
  var LEAVE_GRACE = 140;    /* ms: pointer must stay off the tiles this long before returning to main */
  var MUSIC_GAIN = 0.4, REF_LUFS = -20;
  var V = function (lufs) { return MUSIC_GAIN * Math.pow(10, (REF_LUFS - (lufs == null ? REF_LUFS : lufs)) / 20); };

  /* tile id -> the track its own page starts with (null = no page music, keep the main track) */
  var MAP = {
    bojo:      { src: '/audio/kevin-macleod_-_anguish', lufs: -21 },
    yoshi:     { src: '/audio/kevin-macleod_-_ripples', lufs: -20 },
    habibi:    { src: '/audio/agne_-_rami-music-x-victory-lap-5-remix', lufs: -20.4 },
    cod:       { src: '/audio/kevin-macleod_-_volatile-reaction', lufs: -17.9 },
    almazrah:  { src: '/audio/almazrah_local.mp3', lufs: -14.9 },
    arc:       { src: '/audio/srg774_-_transmission', lufs: -22.9 },
    tarkov:    { src: '/audio/tarkov_reserve_alarm_local.mp3', lufs: -12.2 },
    host:      { src: '/audio/gameshows_happy.mp3', lufs: -14 },
    mojoscars: null,
    jomo:      { src: '/audio/kevin-macleod_-_fluffing-a-duck', lufs: -18.1 },
    music:     { src: '/audio/music_beats/01_hard_mode', lufs: -18.0 },
    minecraft: { src: '/audio/cynicmusic_-_calm-piano-1-vaporware', lufs: -18.1 },
    robrun:    { src: '/audio/teknoaxe_-_get-the-guy-with-the-stash', lufs: -20 }
  };
  var EXT = (function () { try { return new Audio().canPlayType('audio/ogg; codecs="vorbis"') ? '.ogg' : '.mp3'; } catch (e) { return '.mp3'; } })();
  function url(t) { return /\.(mp3|ogg|m4a|webm)$/.test(t.src) ? t.src : t.src + EXT; }

  /* ---------- audio graph hook ---------- */
  var masters = new WeakMap();     /* ctx -> music master GainNode */
  var ducks = new WeakMap();       /* ctx -> duck GainNode */
  var mainCtx = null, duckNode = null, masterNode = null;
  var origConnect = AudioNode.prototype.connect;
  function duckFor(ctx, master) {
    var d = ducks.get(ctx);
    if (!d) {
      d = ctx.createGain(); d.gain.value = 1;
      d.__ta255own = true;
      origConnect.call(d, master);
      ducks.set(ctx, d);
      if (!mainCtx) { mainCtx = ctx; duckNode = d; masterNode = master; }
    }
    return d;
  }
  try {
    AudioNode.prototype.connect = function (dest) {
      try {
        var ctx = this.context;
        if (dest && ctx && typeof OfflineAudioContext !== 'undefined' && !(ctx instanceof OfflineAudioContext)) {
          if (dest === ctx.destination && this instanceof GainNode && !masters.has(ctx) && !this.__ta255own) {
            masters.set(ctx, this);
          } else if (masters.get(ctx) === dest && !this.__ta255own && !this.__ta255preview) {
            var d = duckFor(ctx, dest);
            origConnect.apply(this, [d].concat([].slice.call(arguments, 1)));
            return dest;
          }
        }
      } catch (e) {}
      return origConnect.apply(this, arguments);
    };
  } catch (e) {}

  /* ---------- state ---------- */
  var hoverCard = null;       /* card under a mouse pointer */
  var engaged = null;         /* card id whose open state keeps its preview (set by hover / keys / tap) */
  var current = null;         /* id being previewed, or null = main track */
  var voices = [];            /* pool of 2 preview voices */
  var bufs = {};              /* url -> Promise<AudioBuffer> */
  var gen = 0;                /* invalidates async starts */
  var leaveT = 0, kbNav = false, kbAt = -1e9, touchTap = false;
  var ducked = false;
  var log = [];

  function rosterOn() {
    var b = document.body.classList;
    if (!b.contains('in-roster') || b.contains('in-intro') || b.contains('detail-open') || b.contains('off-open') || b.contains('in-whiteroom')) return false;
    if (/\/view\b/.test(location.hash) || /^#\/(offcam|vip|meet|blerp)/.test(location.hash)) return false;
    if (document.querySelector('.detail:not([hidden])')) return false;
    return !!document.querySelector('.roster');
  }
  function soundOn() { try { return localStorage.getItem('mojo:sound') !== 'off'; } catch (e) { return true; } }
  function cardId(c) { return c && c.id ? c.id.replace(/^card-/, '') : null; }
  function cardById(id) { return id ? document.getElementById('card-' + id) : null; }
  function activeCard() { var r = document.querySelector('.roster'); return r ? r.querySelector('.card.is-active') : null; }
  function trackFor(id) { return Object.prototype.hasOwnProperty.call(MAP, id) ? MAP[id] : null; }

  var SILENT = '__p275silent';
  function desired() {
    if (!rosterOn() || !soundOn()) return null;
    /* push275: hovering ANY tile (even one without its own preview track, e.g. MojoSCARS) fades Soaring out */
    if (hoverCard && hoverCard.isConnected) return trackFor(cardId(hoverCard)) ? cardId(hoverCard) : SILENT;
    if (engaged) {
      var a = activeCard();
      if (a && cardId(a) === engaged && trackFor(engaged)) return engaged;
    }
    return null;
  }

  function now() { return mainCtx ? mainCtx.currentTime : 0; }
  /* Fades step AudioParam.value from a 20 ms timer instead of Web Audio automation.
     Found in testing: after a character page was closed, Chrome left the duck gain stuck at 0
     (ramps and even setValueAtTime on it were ignored) although its .value setter still worked,
     which would have silenced the main track for good. Timer fades are immune to that.
     Each param has at most one timer; it is cleared when the fade ends or is replaced. */
  function fadeParam(p, to, dur) {
    if (p.__ta255T) { clearInterval(p.__ta255T); p.__ta255T = 0; }
    var from = p.value, t0 = performance.now(), ms = Math.max(1, dur * 1000);
    try { p.cancelScheduledValues(0); } catch (e) {}
    p.__ta255T = setInterval(function () {
      var k = Math.min(1, (performance.now() - t0) / ms);
      try { p.value = from + (to - from) * k; } catch (e) {}
      if (k >= 1) { clearInterval(p.__ta255T); p.__ta255T = 0; }
    }, 20);
  }
  function setDuck(on, dur) {
    if (!duckNode || ducked === on) return;
    ducked = on;
    fadeParam(duckNode.gain, on ? 0 : 1, dur == null ? FADE : dur);
  }

  var ready = {};           /* url -> true once that track can play */
  var loaders = {};         /* url -> HTMLAudioElement used only to preload/decode-check */
  function load(u) {
    if (ready[u]) return Promise.resolve(u);
    if (!loaders[u]) {
      loaders[u] = new Promise(function (res, rej) {
        var a = new Audio(); a.preload = 'auto';
        var done = false;
        a.addEventListener('canplaythrough', function () { if (!done) { done = true; ready[u] = true; res(u); } }, { once: true });
        a.addEventListener('canplay', function () { if (!done) { done = true; ready[u] = true; res(u); } }, { once: true });
        a.addEventListener('error', function () { if (!done) { done = true; delete loaders[u]; rej(new Error(u)); } }, { once: true });
        a.src = u; a.load();
      });
    }
    return loaders[u];
  }
  function voice() {
    /* free voice first, else the one that started fading out earliest */
    var v = null;
    for (var i = 0; i < voices.length; i++) if (!voices[i].busy && !voices[i].src) { v = voices[i]; break; }
    if (!v && voices.length < 2) {
      var g = mainCtx.createGain(); g.gain.value = 0; g.__ta255preview = true;
      origConnect.call(g, masterNode);
      var el = new Audio(); el.preload = 'auto'; el.loop = true; el.__mojoBed = true; el.__ta255preview = true;
      try { var ms = mainCtx.createMediaElementSource(el); ms.connect(g); el.volume = 1; } catch (e) { el.__ta255fallback = true; }
      v = { g: g, el: el, src: null, id: null, busy: false, stopT: 0, level: 0 };
      voices.push(v);
    }
    if (!v) {
      for (var j = 0; j < voices.length; j++) if (!voices[j].busy) { v = voices[j]; break; }
      if (!v) v = (voices[0].outAt || 0) <= (voices[1].outAt || 0) ? voices[0] : voices[1];
      stopVoice(v, true);
    }
    return v;
  }
  function stopVoice(v, immediate) {
    if (v.stopT) { clearTimeout(v.stopT); v.stopT = 0; }
    v.src = null;
    if (v.el) { try { v.el.pause(); } catch (e) {} }
    v.busy = false; v.id = null;
  }
  function fadeOutVoice(v, dur) {
    if (!v.busy) return;
    v.outAt = performance.now();
    fadeParam(v.g.gain, 0, dur);
    if (v.stopT) clearTimeout(v.stopT);
    var s = v.src;
    v.stopT = setTimeout(function () { v.stopT = 0; if (v.src === s) stopVoice(v); }, dur * 1000 + 80);
    v.busy = false;
  }

  var pending = null;       /* id whose buffer is still decoding while the old sound keeps playing */
  function apply(next, fast) {
    if (next === current && !pending) return;
    if (next === SILENT) {
      if (current === SILENT && !pending) return;
      pending = null; ++gen; current = SILENT;
      voices.forEach(function (v) { if (v.busy) fadeOutVoice(v, FADE); });
      setDuck(true, FADE); note('silent-tile'); return;
    }
    if (next && mainCtx && masterNode) {
      var u0 = url(trackFor(next));
      if (!ready[u0]) {
        var g0 = ++gen; pending = next;
        voices.forEach(function (v) { if (v.busy && v.id !== next && v.id !== current) fadeOutVoice(v, FADE); });
        load(u0).then(function () { if (g0 !== gen || pending !== next) return; pending = null; current = next === current ? null : current; commit(next, fast); },
                      function () { if (g0 !== gen) return; pending = null; });
        return;
      }
    }
    pending = null;
    commit(next, fast);
  }
  function commit(next, fast) {
    if (next === current) return;
    var dur = fast ? 0.06 : FADE;
    var myGen = ++gen;
    voices.forEach(function (v) { if (v.busy && v.id !== next) fadeOutVoice(v, dur); });
    current = next;
    if (!next) { setDuck(false, dur); note('main'); return; }
    if (!mainCtx || !masterNode) { current = null; return; }
    setDuck(true, dur);
    var tr = trackFor(next), u = url(tr);
    var existing = null;
    voices.forEach(function (v) { if (v.src && v.id === next) existing = v; });
    load(u).then(function () {
      if (myGen !== gen || current !== next) return;
      var v = existing || voice();
      if (v.stopT) { clearTimeout(v.stopT); v.stopT = 0; }
      if (!v.src) {
        if ((v.el.getAttribute('src') || '') !== u) { v.el.src = u; try { v.el.currentTime = 0; } catch (e) {} }
        try { v.g.gain.value = 0; } catch (e) {}
        var pr = v.el.play();
        if (pr && pr.catch) pr.catch(function () { note('play blocked ' + u); });
        v.src = v.el;
      }
      v.id = next; v.busy = true; v.level = V(tr.lufs);
      fadeParam(v.g.gain, v.level, dur);
      note(next + ' ' + u);
    }).catch(function () {
      if (myGen !== gen) return;
      current = null; setDuck(false, dur); note('load-failed ' + u);
    });
  }
  function note(s) { log.push([Math.round(performance.now()), s]); if (log.length > 40) log.shift(); }

  function update(fast) { apply(desired(), fast); }
  function cancelLeave() { if (leaveT) { clearTimeout(leaveT); leaveT = 0; } }
  function scheduleLeave() {
    cancelLeave();
    leaveT = setTimeout(function () { leaveT = 0; if (!hoverCard) update(); }, LEAVE_GRACE);
  }

  function cardFrom(t) { return t && t.closest ? t.closest('.roster .card') : null; }

  document.addEventListener('pointerover', function (e) {
    if (e.pointerType && e.pointerType !== 'mouse') return;
    var c = cardFrom(e.target);
    if (c === hoverCard) return;
    if (c) { hoverCard = c; engaged = cardId(c); cancelLeave(); update(); }
    else if (hoverCard) { hoverCard = null; scheduleLeave(); }
  }, { passive: true, capture: true });
  document.documentElement.addEventListener('mouseleave', function () {
    if (hoverCard) { hoverCard = null; scheduleLeave(); }
  });
  /* touch: a tap on a tile selects/opens it, so treat it like a hover for that tile */
  document.addEventListener('pointerdown', function (e) {
    if (e.pointerType !== 'touch' && e.pointerType !== 'pen') return;
    var c = cardFrom(e.target);
    touchTap = !!c;
    if (c) { engaged = cardId(c); setTimeout(update, 0); }
  }, { passive: true, capture: true });

  var NAV = ['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown', 'Home', 'End'];
  document.addEventListener('keydown', function (e) {
    if (NAV.indexOf(e.key) !== -1 && rosterOn()) { kbNav = true; kbAt = performance.now(); }
  }, true);

  /* open/close changes show up as class changes on the cards (is-active) */
  var mo = null, watched = null;
  function watch() {
    var r = document.querySelector('.roster');
    if (!r) { setTimeout(watch, 300); return; }
    if (watched === r) return;
    watched = r;
    mo = new MutationObserver(function () {
      var a = activeCard(), aid = cardId(a);
      if (kbNav) { kbNav = false; engaged = aid; }
      else if (engaged && aid && aid !== engaged && !hoverCard && touchTap) { engaged = aid; }
      touchTap = false;
      if (engaged && !a && !hoverCard) engaged = null;       /* collapsed by the 3 s auto-collapse */
      if (!hoverCard) update();
    });
    mo.observe(r, { subtree: true, attributes: true, attributeFilter: ['class'] });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch, { once: true }); else watch();
  function watchBody() {
    if (!document.body) { document.addEventListener('DOMContentLoaded', watchBody, { once: true }); return; }
    new MutationObserver(function () { if (!watched || !watched.isConnected) watch(); update(); })
      .observe(document.body, { attributes: true, attributeFilter: ['class'] });
  }
  watchBody();

  function hardStop() {
    pending = null;
    hoverCard = null; engaged = null; cancelLeave();
    ++gen;
    voices.forEach(function (v) { if (v.busy) fadeOutVoice(v, 0.06); else if (v.src && !v.stopT) stopVoice(v); });
    current = null;
    setDuck(false, 0.06);
  }
  window.addEventListener('hashchange', function () {
    if (!rosterOn()) hardStop(); else setTimeout(update, 0);
  });
  window.addEventListener('popstate', function () { if (!rosterOn()) hardStop(); });
  window.addEventListener('pagehide', hardStop);
  document.addEventListener('mojo:sound', function () { update(); });

  window.__mojoTileAudio255 = function () {
    var vol = null; try { vol = window.__mojoVolume && window.__mojoVolume(); } catch (e) {}
    return {
      current: current, ducked: ducked, pending: pending, hover: cardId(hoverCard), engaged: engaged, desired: desired(),
      rosterOn: rosterOn(), hooked: !!duckNode,
      duck: duckNode ? +duckNode.gain.value.toFixed(4) : null,
      master: masterNode ? +masterNode.gain.value.toFixed(4) : null,
      ctx: mainCtx ? mainCtx.state : null,
      vol: vol,
      voices: voices.map(function (v) { return { id: v.id, busy: v.busy, playing: !!v.src && !v.el.paused, gain: +v.g.gain.value.toFixed(4), level: +v.level.toFixed(4) }; }),
      buffers: Object.keys(ready), els: voices.map(function (v) { return [(v.el.currentSrc || '').split('/').pop(), v.el.paused, +v.el.currentTime.toFixed(1)]; }), log: log.slice(-12)
    };
  };
  window.__mojoTileAudio255.map = MAP;
})();
