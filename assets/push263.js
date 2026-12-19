/* push263 (MOJ-119): sound effects for the Off Camera window (#/offcam).
   - Reuses the site's own UI sounds: the synthesized "select" / "back" tones from the main bundle and the
     ARC ui_click_mech click (/audio/sfx/arc/ui_click_mech.ogg|.mp3).
   - Volume: every sound is routed into the site's SFX master GainNode (the 2nd GainNode the page connects to
     the AudioContext destination; gain = 0.8 x master volume x SFX volume, updated live by the sliders), so the
     right-edge volume slider, the SFX volume slider and mute-to-zero all apply. When site sound is off
     (mojo:sound = off) or master / SFX volume is 0, nothing is played. If the SFX master cannot be found,
     nothing is played (never a full-volume fallback).
   - The SX-70 toy keeps its own bellows open/close sounds and shutter: nothing is added there.
   - Go Plaid and its door buttons are left silent for Mojo's own custom EV / warp SFX.
   - Listeners are delegated and bound once (capture phase on document); state changes are watched with one
     MutationObserver. Nothing is bound per visit, so repeated Off Camera visits add no listeners. */
(function () {
  'use strict';
  if (window.__push263sfx) return;
  window.__push263sfx = true;

  var OFF = /^#\/offcam\/?$/;
  var log = [];
  function note(kind, how) { log.push({ k: kind, how: how, t: Math.round(performance.now()) }); if (log.length > 40) log.shift(); }

  /* ---------- find the site's SFX master ---------- */
  var destGains = [];
  try {
    var origConnect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (dest) {
      try {
        if (dest && this.context && dest === this.context.destination && this instanceof GainNode && !this.__ta255own && destGains.indexOf(this) < 0) destGains.push(this);
      } catch (e) {}
      return origConnect.apply(this, arguments);
    };
  } catch (e) {}
  function sfxBus() { return destGains.length >= 2 ? destGains[1] : null; }

  function num(key, dflt) {
    try { var v = localStorage.getItem(key); if (v == null || v === '') return dflt; var n = Number(v); return isFinite(n) ? n : dflt; } catch (e) { return dflt; }
  }
  function soundOff() { try { return localStorage.getItem('mojo:sound') === 'off'; } catch (e) { return false; } }
  function silent() {
    if (soundOff()) return true;
    var v = null; try { v = window.__mojoVolume && window.__mojoVolume(); } catch (e) {}
    if (v) return !(v.user > 0) || !(v.sfxVol > 0);
    return num('mojo:volume', 0.3) <= 0 || num('mojo:sfxvolume', 0.8) <= 0;
  }

  /* ---------- sounds ---------- */
  var clickBuf = null, clickP = null;
  function loadClick(ctx) {
    if (clickP) return clickP;
    var ext = '.mp3';
    try { if (new Audio().canPlayType('audio/ogg; codecs="vorbis"')) ext = '.ogg'; } catch (e) {}
    clickP = fetch('/audio/sfx/arc/ui_click_mech' + ext).then(function (r) { if (!r.ok) throw new Error('sfx'); return r.arrayBuffer(); })
      .then(function (ab) { return new Promise(function (res, rej) { var p = ctx.decodeAudioData(ab, res, rej); if (p && p.then) p.then(res, rej); }); })
      .then(function (b) { clickBuf = b; return b; }, function () { return null; });
    return clickP;
  }
  function tone(ctx, bus, freq, to, dur, type, gain, delay) {
    var t = ctx.currentTime + (delay || 0);
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(1e-4, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.008); g.gain.exponentialRampToValueAtTime(1e-4, t + dur);
    o.connect(g).connect(bus); o.start(t); o.stop(t + dur + 0.02);
  }
  function click(ctx, bus, level) {
    if (!clickBuf) { loadClick(ctx).then(function (b) { if (b && !silent()) click(ctx, bus, level); }); return; }
    var s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = clickBuf; g.gain.value = level == null ? 0.35 : level;
    s.connect(g).connect(bus); s.start();
  }
  var SOUNDS = {
    open:    function (c, b) { tone(c, b, 330, 660, 0.12, 'triangle', 0.06); tone(c, b, 660, 990, 0.16, 'sine', 0.04, 0.07); },   /* site "select" */
    unfold:  function (c, b) { tone(c, b, 392, 784, 0.11, 'triangle', 0.05); tone(c, b, 784, 1046, 0.13, 'sine', 0.03, 0.06); },
    fold:    function (c, b) { tone(c, b, 520, 300, 0.10, 'triangle', 0.045); },                                               /* site "back" */
    close:   function (c, b) { tone(c, b, 520, 300, 0.10, 'triangle', 0.045); },                                               /* site "back" */
    click:   function (c, b) { click(c, b, 0.35); },                                                                        /* ARC ui_click_mech */
    soft:    function (c, b) { click(c, b, 0.22); },
    lbopen:  function (c, b) { click(c, b, 0.35); tone(c, b, 620, 930, 0.09, 'sine', 0.025, 0.02); },
    lbclose: function (c, b) { click(c, b, 0.25); }
  };
  function play(kind) {
    try {
      if (silent()) { note(kind, 'silent'); return; }
      var bus = sfxBus();
      if (!bus) { note(kind, 'nobus'); return; }
      var ctx = bus.context;
      if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) {} }
      SOUNDS[kind](ctx, bus);
      note(kind, 'played');
    } catch (e) { note(kind, 'err'); }
  }

  /* ---------- Off Camera state ---------- */
  function offPage() { return document.querySelector('.offpage.offov:not(.meetpage):not(.blerppage)'); }
  function isOpen() {
    var op = offPage();
    return !!(op && !op.hidden && op.classList.contains('is-open') && OFF.test(location.hash));
  }
  var wasOpen = false, wasLb = false, boxes = {};
  function lbOpen() { var l = document.querySelector('.myride__lb'); return !!(l && !l.hidden); }
  function boxStates() {
    var m = {}, cols = document.querySelectorAll('.offpage [data-offphotos] .ppb__col');
    for (var i = 0; i < cols.length; i++) m[cols[i].getAttribute('data-ppb-col') || String(i)] = cols[i].classList.contains('is-open');
    return m;
  }

  /* Clicks inside Off Camera (capture phase, runs before the page's own handlers change state). */
  var pendingClick = null;
  document.addEventListener('click', function (e) {
    if (!isOpen()) return;
    var t = e.target;
    if (!t || !t.closest) return;
    var op = offPage();
    var inLb = t.closest('.myride__lb');
    if (!inLb && !op.contains(t)) {
      if (t === op) pendingClick = 'close';   /* backdrop click closes the window */
      return;
    }
    if (t.closest('.sx70p257')) return;                                   /* toy plays its own sounds */
    if (t.closest('[data-myride-go], [data-myride-back], [data-door], .myride__acts')) return; /* reserved for custom SFX */
    if (inLb) { pendingClick = 'lbclose'; return; }
    if (t.closest('.myride__inset-hit')) { pendingClick = 'lbopen'; return; }
    if (t.closest('.offov__x, .offpage__back')) { pendingClick = 'close'; return; }
    if (t.closest('.ppb__box')) { pendingClick = 'box'; return; }         /* unfold / fold decided from state */
    if (t.closest('.ppb__link')) { play('click'); return; }
    if (t.closest('.ppb__flip')) { play('click'); return; }               /* TwitchCon polaroid flip */
    if (t.closest('.ppb__pol')) { play('soft'); return; }                 /* personal polaroid photo */
    if (t.closest('a[href], button, [role="button"]')) { play('click'); return; } /* Professional, Discord, credits links */
  }, true);
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Spacebar') return;
    if (!isOpen() || !e.target || !e.target.closest) return;
    if (e.target.closest('.offpage .ppb__flip')) play('click');
  }, true);

  var queued = false;
  function sync() {
    queued = false;
    var open = isOpen();
    var pc = pendingClick; pendingClick = null;
    if (open && !wasOpen) play('open');
    if (!open && wasOpen) play('close');
    wasOpen = open;
    var bs = boxStates();
    if (open) {
      for (var k in bs) {
        if (boxes[k] === undefined) continue;
        if (bs[k] && !boxes[k]) play('unfold');
        if (!bs[k] && boxes[k]) play('fold');
      }
    }
    boxes = bs;
    var lb = lbOpen();
    if (lb && !wasLb && pc !== 'lbopen') play('lbopen');
    if (!lb && wasLb && open) play('lbclose');
    if (lb && !wasLb && pc === 'lbopen') play('lbopen');
    wasLb = lb;
  }
  function schedule() { if (queued) return; queued = true; setTimeout(sync, 0); }
  var mo = new MutationObserver(schedule);
  function start() {
    mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden'] });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    wasOpen = isOpen(); boxes = boxStates(); wasLb = lbOpen();
  }
  window.addEventListener('hashchange', schedule);
  window.addEventListener('popstate', schedule);
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start, { once: true });

  window.__push263sfxState = function () {
    var b = sfxBus();
    return { destGains: destGains.length, bus: b ? +b.gain.value.toFixed(4) : null, silent: silent(), clickLoaded: !!clickBuf,
      open: isOpen(), log: log.slice(-20), vol: (window.__mojoVolume && window.__mojoVolume()) || null };
  };
})();
