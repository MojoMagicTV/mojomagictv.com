/* push257 (MOJ-106): GameDev BOT's interactive 3D Polaroid SX-70 toy on the Off Camera window (#/offcam).
   - Desktop (> 760px): sits in the empty space to the right of the Professional / Bookings cards,
     directly above the right-hand Personal Photos box (Humans of TwitchCon 2023). Absolutely placed
     inside [data-offphotos], so the existing layout does not move.
   - Phone (<= 760px): in normal flow between the "Personal photos" header and the first box.
   - Loads three.js + the lite GLB only while Off Camera is open; unmounts (disposes WebGL) when it closes.
   - Esc while the camera is open closes ONLY the camera: this script is a classic head script, so its
     window capture listener runs before offcam_overlay243's window capture Esc handler.
   - Shutter / bellows sounds follow the site sound state (mojo:sound, master volume, mojo:sfxvolume). */
(function () {
  'use strict';
  if (window.__sx70Offcam257) return;
  window.__sx70Offcam257 = true;

  var BASE = '/assets/sx70toy257/';
  var CREDIT = '"Polaroid XS70 modeled by Gabriel Ozga" by Mixed8ananas, CC BY 4.0';
  var toy = null, host = null, loading = false, gen = 0, modP = null, lastDispose = null, mounts = 0, unmounts = 0;
  var mq = window.matchMedia('(max-width: 1023px)');
  var scrollBack = null;

  // Phone/tablet (flow layout): the opened camera (+30%) can reach past the bottom edge of the Off Camera window.
  // Scroll the window just enough to bring it fully inside, and glide back on close.
  function win() { var op = offPage(); return op && op.querySelector('.offov__win'); }
  function ensureVisible() {
    if (!mq.matches || !host) return;
    var w = win(); if (!w) return;
    setTimeout(function () {
      if (!host || !toy || !toyIsOpen()) return;
      var sb = null; try { sb = toy._debug && toy._debug.screenBounds(); } catch (e) {}
      var wr = w.getBoundingClientRect();
      var hr = host.getBoundingClientRect();
      var bottom = sb && isFinite(sb.maxY) ? sb.maxY : hr.bottom;
      var top = sb && isFinite(sb.minY) ? sb.minY : hr.top;
      var d = 0;
      if (bottom > wr.bottom - 10) d = bottom - (wr.bottom - 10);
      if (top - d < wr.top + 10) d = top - (wr.top + 10);
      if (Math.abs(d) < 2) return;
      if (scrollBack === null) scrollBack = w.scrollTop;
      try { w.scrollBy({ top: d, behavior: 'smooth' }); } catch (e) { w.scrollTop += d; }
    }, 1100);
  }
  function restoreScroll() {
    if (scrollBack === null) return;
    var w = win(); var to = scrollBack; scrollBack = null;
    if (w) { try { w.scrollTo({ top: to, behavior: 'smooth' }); } catch (e) { w.scrollTop = to; } }
  }

  function offPage() { return document.querySelector('.offpage:not(.meetpage):not(.blerppage)'); }
  function isOffOpen() {
    var op = offPage();
    return !!(op && !op.hidden && /^#\/offcam\/?$/.test(location.hash) && op.querySelector('[data-offphotos] .ppb'));
  }
  function toyState() { try { return toy ? toy.getState().state : null; } catch (e) { return null; } }
  function toyIsOpen() { var s = toyState(); return s === 'open' || s === 'opening'; }

  // Esc: registered now (head, before deferred scripts) in capture phase on window.
  window.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' && e.key !== 'Esc') return;
    if (!toy || !toyIsOpen()) return;
    // a photo lightbox on top keeps its own Esc
    var lb = document.querySelector('.myride__lb:not([hidden]), dialog[open], .mbb__lb:not([hidden]), .bgal__lb[open]');
    if (lb) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    toy.close();
    var st = host && host.querySelector('.sx70-toy-stage');
    if (st) { try { st.focus({ preventScroll: true }); } catch (x) {} }
  }, true);

  function num(key, dflt) {
    try { var v = localStorage.getItem(key); if (v == null || v === '') return dflt; var n = Number(v); return isFinite(n) ? n : dflt; } catch (e) { return dflt; }
  }
  function soundOff() { try { return localStorage.getItem('mojo:sound') === 'off'; } catch (e) { return false; } }
  function syncMute() {
    if (!toy) return;
    var m = soundOff() || num('mojo:volume', 0.3) <= 0 || num('mojo:sfxvolume', 0.8) <= 0;
    try { toy.setMuted(m); } catch (e) {}
    if (host) host.setAttribute('data-muted', m ? '1' : '0');
  }
  document.addEventListener('mojo:sound', syncMute);
  document.addEventListener('mojo:volume', syncMute);
  window.addEventListener('storage', function (e) { if (e.key && /^mojo:(sound|volume|sfxvolume)$/.test(e.key)) syncMute(); });

  function buildHost() {
    var h = document.createElement('div');
    h.className = 'sx70p257';
    h.setAttribute('data-sx70p257', '');
    h.innerHTML = '<div class="sx70p257__stage" data-sx70p257-stage></div>' +
      '<p class="sx70p257__label"><span>My Polaroid SX-70</span><span class="sx70p257__hint">Click to open</span></p>' +
      '<p class="sx70p257__credit">' + CREDIT.replace(/"/g, '&quot;') + '</p>';
    return h;
  }
  function place() {
    if (!host) return;
    var op = offPage(); if (!op) return;
    var sec = op.querySelector('[data-offphotos]'); if (!sec) return;
    if (mq.matches) {
      var ppb = sec.querySelector(':scope > .ppb');
      if (ppb && (host.parentNode !== sec || host.nextSibling !== ppb)) sec.insertBefore(host, ppb);
      host.setAttribute('data-mode', 'flow');
    } else {
      if (host.parentNode !== sec || host.nextSibling) sec.appendChild(host);
      host.setAttribute('data-mode', 'desk');
    }
  }
  function loadMod() {
    if (!modP) modP = import(BASE + 'sx70-toy.js?v=257');
    return modP;
  }
  function mountToy() {
    if (toy || loading || !isOffOpen()) return;
    loading = true;
    var g = ++gen;
    host = buildHost();
    place();
    loadMod().then(function (mod) {
      loading = false;
      if (g !== gen || !host || !host.isConnected || !isOffOpen()) { if (host && !toy) { host.remove(); host = null; } return; }
      toy = mod.mount(host.querySelector('[data-sx70p257-stage]'), {
        modelUrl: BASE + 'assets/sx70_offcamera_lite.glb',
        sfxBaseUrl: BASE + 'assets/sfx/',
        volume: Math.max(0, Math.min(1, num('mojo:sfxvolume', 0.8))),
        zoomFactor: 1.3,
        overflowMargin: true,
        expandOverlay: false,
        onOpen: function () { if (host) host.classList.add('is-open'); ensureVisible(); },
        onClose: function () { if (host) host.classList.remove('is-open'); restoreScroll(); },
        onReady: function () { if (host) host.classList.add('is-ready'); syncMute(); },
        onError: function (err) { try { console.warn('[sx70p257] toy error', err); } catch (e) {} }
      });
      mounts++;
      syncMute();
      place();
    }).catch(function (err) {
      loading = false;
      try { console.warn('[sx70p257] load failed', err); } catch (e) {}
      if (host && !toy) { host.remove(); host = null; }
    });
  }
  function unmountToy() {
    gen++;
    if (toy) {
      try { lastDispose = toy.unmount(); } catch (e) { lastDispose = { error: String(e) }; }
      toy = null; unmounts++;
    }
    if (host) { host.remove(); host = null; }
  }
  function sync() {
    if (isOffOpen()) { if (!toy && !loading) mountToy(); else place(); }
    else if (toy || host) unmountToy();
  }
  var queued = false;
  function queue() { if (queued) return; queued = true; setTimeout(function () { queued = false; sync(); }, 40); }

  function start() {
    new MutationObserver(queue).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'class'] });
    window.addEventListener('hashchange', queue);
    window.addEventListener('popstate', queue);
    window.addEventListener('resize', function () { place(); });
    if (mq.addEventListener) mq.addEventListener('change', function () { place(); });
    sync();
  }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start, { once: true });

  window.__sx70p257 = {
    state: function () { try { return toy ? toy.getState() : null; } catch (e) { return null; } },
    mounted: function () { return !!toy; },
    counts: function () { return { mounts: mounts, unmounts: unmounts, lastDispose: lastDispose }; },
    toy: function () { return toy; },
    host: function () { return host; }
  };
})();
