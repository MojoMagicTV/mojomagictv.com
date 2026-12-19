/* push265 (MOJ-124): push264 + realistic Falcon Wing door open/close (Freesound 28000 Door1 / 28001 Door2, CC0)
   and a Go Plaid return deceleration (Freesound 777535 tram_17, CC0) played from the 'return' phase.
   Original push264 header follows.
   push264 (MOJ-121): sound effects for My Ride and Go Plaid on the Off Camera page (#/offcam).
   - Sounds: approved free-to-use clips (Freesound CC0 / Mixkit Free) in /audio/sfx/myride/.
   - Volume: every sound is routed into the site's SFX master GainNode (the 2nd GainNode the page connects to the
     AudioContext destination; gain = 0.8 x master volume x SFX volume, updated live by the sliders), so the right-edge
     volume slider, the SFX volume slider and mute-to-zero all apply. When site sound is off (mojo:sound = off) or master /
     SFX volume is 0, nothing starts. If the SFX master cannot be found, nothing is played (never a full-volume fallback).
   - My Ride: mini car ready -> chime (+ quiet power-on swell); falcon doors open -> electric unlock + door open;
     doors close -> door close; doors reach Full -> quiet idle hum. The photo lightbox keeps push263's sounds.
   - Go Plaid: follows the mini car's own "myride:plaid" phase events: turn -> warp initiate, hit -> launch swoosh +
     speed-up, ~2.1 s -> time-travel warp sweep, peak -> hyperspace loop fade in, return -> loop fade out,
     settle/idle -> stop. Leaving Off Camera fades out and stops everything.
   - Listeners are delegated / on document and bound once; one MutationObserver watches state. Per-run timers are
     cleared on every exit, and every source disconnects itself when it ends. */
(function () {
  'use strict';
  if (window.__push265sfx) return;
  window.__push265sfx = true;

  var OFF = /^#\/offcam\/?$/;
  var DIR = '/audio/sfx/myride/';
  var FILES = {
    chime: 'ride_chime_confirm.mp3', unlock: 'ride_unlock_electric.mp3',
    doorOpen: 'ride_falcon_door_open.mp3', doorClose: 'ride_falcon_door_close.mp3',
    hum: 'ride_idle_hum.mp3', poweron: 'ride_poweron_machine.mp3',
    initiate: 'plaid_warp_initiate.mp3', swoosh: 'plaid_launch_swoosh.mp3', speedup: 'plaid_speedup_accel.mp3',
    warp: 'plaid_time_travel_warp.mp3', loop: 'plaid_hyperspace_loop.mp3', ret: 'plaid_return_decel.mp3'
  };
  var VER = '?v=265';
  var log = [];
  function note(kind, how, extra) { var e = { k: kind, how: how, t: Math.round(performance.now()) }; if (extra) for (var x in extra) e[x] = extra[x]; log.push(e); if (log.length > 80) log.shift(); }

  /* ---------- find the site's SFX master (same method as push263) ---------- */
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
  function num(key, dflt) { try { var v = localStorage.getItem(key); if (v == null || v === '') return dflt; var n = Number(v); return isFinite(n) ? n : dflt; } catch (e) { return dflt; } }
  function soundOff() { try { return localStorage.getItem('mojo:sound') === 'off'; } catch (e) { return false; } }
  function silent() {
    if (soundOff()) return true;
    var v = null; try { v = window.__mojoVolume && window.__mojoVolume(); } catch (e) {}
    if (v) return !(v.user > 0) || !(v.sfxVol > 0);
    return num('mojo:volume', 0.3) <= 0 || num('mojo:sfxvolume', 0.8) <= 0;
  }

  /* ---------- loading ---------- */
  var bufs = {}, loads = {}, allP = null;
  function decode(ctx, ab) { return new Promise(function (res, rej) { var p = ctx.decodeAudioData(ab, res, rej); if (p && p.then) p.then(res, rej); }); }
  function loadAll(ctx) {
    if (allP) return allP;
    allP = Promise.all(Object.keys(FILES).map(function (k) {
      loads[k] = fetch(DIR + FILES[k] + VER).then(function (r) { if (!r.ok) throw new Error('sfx ' + r.status); return r.arrayBuffer(); })
        .then(function (ab) { return decode(ctx, ab); }).then(function (b) { bufs[k] = b; return b; }, function () { return null; });
      return loads[k];
    }));
    return allP;
  }

  /* ---------- voices ---------- */
  var voices = [];   /* {k, src, g, grp, loop} */
  function drop(v) { var i = voices.indexOf(v); if (i >= 0) voices.splice(i, 1); }
  function stopVoice(v, fade) {
    try {
      var c = v.g.context, t = c.currentTime;
      v.g.gain.cancelScheduledValues(t);
      v.g.gain.setValueAtTime(Math.max(1e-4, v.g.gain.value), t);
      v.g.gain.linearRampToValueAtTime(0, t + (fade || 0.15));
      v.src.stop(t + (fade || 0.15) + 0.02);
    } catch (e) {}
  }
  function stopGroup(grp, fade) { voices.slice().forEach(function (v) { if (!grp || v.grp === grp) stopVoice(v, fade); }); }
  function play(k, level, opt) {
    opt = opt || {};
    try {
      if (!isOpen()) { note(k, 'closed'); return null; }
      if (silent()) { note(k, 'silent'); return null; }
      var bus = sfxBus();
      if (!bus) { note(k, 'nobus'); return null; }
      var ctx = bus.context;
      if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) {} }
      if (!bufs[k]) {
        loadAll(ctx).then(function () { if (bufs[k] && (!opt.stillValid || opt.stillValid())) play(k, level, { grp: opt.grp, loop: opt.loop, fadeIn: opt.fadeIn, maxDur: opt.maxDur, fadeOut: opt.fadeOut, late: true }); });
        note(k, 'loading'); return null;
      }
      if (opt.loop) voices.slice().forEach(function (v) { if (v.k === k) stopVoice(v, 0.05); });
      var src = ctx.createBufferSource(), g = ctx.createGain();
      src.buffer = bufs[k];
      if (opt.loop) src.loop = true;
      var t = ctx.currentTime, lv = level == null ? 0.7 : level;
      if (opt.fadeIn) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(lv, t + opt.fadeIn); }
      else g.gain.setValueAtTime(lv, t);
      if (opt.maxDur) { var fo = opt.fadeOut || 0.5, e0 = t + Math.max(0, opt.maxDur - fo); g.gain.setValueAtTime(lv, e0); g.gain.linearRampToValueAtTime(0, e0 + fo); }
      src.connect(g).connect(bus);
      var v = { k: k, src: src, g: g, grp: opt.grp || 'ride', loop: !!opt.loop };
      voices.push(v);
      src.onended = function () { drop(v); try { src.disconnect(); g.disconnect(); } catch (e) {} src.onended = null; };
      src.start(t);
      if (opt.maxDur) { try { src.stop(t + opt.maxDur + 0.05); } catch (e) {} }
      note(k, 'played', { lvl: lv, bus: +bus.gain.value.toFixed(4) });
      return v;
    } catch (e) { note(k, 'err'); return null; }
  }

  /* ---------- timers (per run) ---------- */
  var timers = [];
  function later(fn, ms) { var id = setTimeout(function () { var i = timers.indexOf(id); if (i >= 0) timers.splice(i, 1); fn(); }, ms); timers.push(id); return id; }
  function clearTimers() { timers.forEach(function (id) { clearTimeout(id); }); timers.length = 0; }

  /* ---------- state ---------- */
  function offPage() { return document.querySelector('.offpage.offov:not(.meetpage):not(.blerppage)'); }
  function isOpen() { var op = offPage(); return !!(op && !op.hidden && op.classList.contains('is-open') && OFF.test(location.hash)); }
  function miniReady() { var m = document.querySelector('.offpage [data-myride-mini]'); return !!(m && !m.hidden && m.querySelector('canvas')); }
  function doorPressed() { var b = document.querySelector('.offpage [data-myride-doors] [data-door][aria-pressed="true"]'); return b ? b.getAttribute('data-door') : null; }

  var wasOpen = false, wasReady = false, chimed = false, plaidRun = 0, plaidActive = false, lastPhase = null, doorBefore = null;

  function cleanupAll(why) {
    clearTimers();
    stopGroup(null, 0.18);
    plaidActive = false; lastPhase = null;
    note('cleanup', why);
  }

  /* Clicks (capture phase, before the page handles them). */
  document.addEventListener('click', function (e) {
    if (!isOpen()) return;
    var t = e.target; if (!t || !t.closest) return;
    var d = t.closest('.offpage [data-myride-doors] [data-door]');
    if (d) { if (!d.disabled) doorBefore = { from: doorPressed(), to: d.getAttribute('data-door'), at: performance.now() }; return; }
    if (t.closest('.offpage [data-myride-back]')) { if (silent()) return; play('chime', 0.45, { grp: 'ride' }); }
  }, true);

  /* Door result: the page sets aria-pressed on the reached target. */
  function checkDoor() {
    if (!doorBefore) return;
    var db = doorBefore;
    if (performance.now() - db.at > 6000) { doorBefore = null; return; }
    if (db.from === db.to) { doorBefore = null; return; }
    if (doorPressed() !== db.to) return;
    doorBefore = null;
    if (db.to === 'closed') { stopGroup('ride', 0.12); play('doorClose', 0.6, { grp: 'ride' }); }
    else {
      if (db.from === 'closed') play('unlock', 0.7, { grp: 'ride' });
      play('doorOpen', 0.8, { grp: 'ride' });
      if (db.to === 'full') later(function () { if (isOpen() && !plaidActive && doorPressed() === 'full') play('hum', 0.5, { grp: 'ride' }); }, 1300);
    }
  }

  /* Go Plaid phases from the mini car. */
  document.addEventListener('myride:plaid', function (ev) {
    var ph = ev.detail && ev.detail.phase;
    if (!ph || !isOpen()) return;
    lastPhase = ph;
    note('phase', ph, { e: ev.detail.e });
    if (ph === 'turn') {
      plaidRun++; var run = plaidRun; plaidActive = true; doorBefore = null;
      clearTimers(); stopGroup('ride', 0.1); stopGroup('plaid', 0.1);
      play('initiate', 0.8, { grp: 'plaid' });
      later(function () { if (plaidActive && run === plaidRun) play('warp', 0.5, { grp: 'plaid' }); }, 2100);
    } else if (!plaidActive && ph !== 'idle') {
      return;
    } else if (ph === 'hit') {
      play('swoosh', 0.8, { grp: 'plaid' });
      play('speedup', 0.55, { grp: 'plaid' });
    } else if (ph === 'peak') {
      play('loop', 0.6, { grp: 'plaid', loop: true, fadeIn: 0.3 });
    } else if (ph === 'return') {
      voices.slice().forEach(function (v) { if (v.loop) stopVoice(v, 1.0); });
      /* push265: deceleration whine from 'return' (4.75 s) through 'settle' (6.05 s), ending ~idle (7.10 s). */
      var rr = plaidRun;
      play('ret', 0.6, { grp: 'plaid', stillValid: function () { return plaidActive && rr === plaidRun && (lastPhase === 'return' || lastPhase === 'settle'); } });
    } else if (ph === 'settle') {
      /* push265: let the return deceleration finish; stop the other Plaid voices. */
      voices.slice().forEach(function (v) { if (v.grp === 'plaid' && v.k !== 'ret') stopVoice(v, 0.4); });
    } else if (ph === 'idle') {
      voices.slice().forEach(function (v) { if ((v.grp === 'plaid' || v.loop) && v.k !== 'ret') stopVoice(v, 0.2); });
      voices.slice().forEach(function (v) { if (v.k === 'ret') stopVoice(v, 0.3); });
      plaidActive = false;
    }
  });

  /* Go Plaid button when the mini car is not there (no WebGL / failed load): nothing to sonify. */

  var queued = false;
  function sync() {
    queued = false;
    var open = isOpen();
    if (open && !wasOpen) { chimed = false; wasReady = false; var bus = sfxBus(); if (bus) loadAll(bus.context); }
    if (!open && wasOpen) { cleanupAll('leave'); doorBefore = null; }
    wasOpen = open;
    if (!open) return;
    var ready = miniReady();
    if (ready && !wasReady && !chimed) {
      chimed = true;
      later(function () { if (isOpen() && !plaidActive) { play('poweron', 0.18, { grp: 'ride', fadeIn: 0.25, maxDur: 3.0, fadeOut: 0.9 }); play('chime', 0.6, { grp: 'ride' }); } }, 150);
    }
    wasReady = ready;
    checkDoor();
    /* sound turned off / muted mid-way: fade out anything of ours still running */
    if (voices.length && silent()) stopGroup(null, 0.12);
  }
  function schedule() { if (queued) return; queued = true; setTimeout(sync, 0); }
  var mo = new MutationObserver(schedule);
  function start() {
    mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden', 'aria-pressed'] });
    wasOpen = isOpen(); wasReady = miniReady();
  }
  window.addEventListener('hashchange', schedule);
  window.addEventListener('popstate', schedule);
  document.addEventListener('mojo:sound', schedule);
  window.addEventListener('mojo:volume', schedule);
  window.addEventListener('mojo:sfxvolume', schedule);
  document.addEventListener('visibilitychange', function () { if (document.hidden) cleanupAll('hidden'); });
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start, { once: true });

  window.__push265sfxState = window.__push264sfxState = function () {
    var b = sfxBus();
    return { destGains: destGains.length, bus: b ? +b.gain.value.toFixed(4) : null, silent: silent(),
      loaded: Object.keys(bufs).length, active: voices.map(function (v) { return v.k + (v.loop ? '(loop)' : ''); }),
      timers: timers.length, open: isOpen(), ready: miniReady(), door: doorPressed(), phase: lastPhase, log: log.slice(-40) };
  };
})();
