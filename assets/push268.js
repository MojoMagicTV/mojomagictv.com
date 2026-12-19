/* push268 (MOJ-128): seek / scrub slider in the right-edge music controller (.mplayer).
   - Adds a "slide forward / backward" range under the track name inside the expanded panel, with a
     current / total time readout (e.g. 0:42 / 3:32).
   - Seeking goes through window.__mojoSeek(seconds), added to the bundle: stream <audio> tracks set
     currentTime (clamped), Web Audio buffer tracks (Soaring etc.) restart their single loop source at
     the new offset; paused tracks remember the new position and resume from it.
   - Disabled with 0:00 / 0:00 while the panel shows "No track".
   - Pointer/touch/click/key events on the slider are kept inside the controller so dragging never closes
     the panel or triggers page gestures.
   - One 250 ms timer updates the readout; it does nothing while the panel is closed. Idle otherwise. */
(function () {
  'use strict';
  if (window.__push268) return;
  window.__push268 = true;

  var CSS = [
    '.mplayer .p268seek{grid-area:seek;display:flex;align-items:center;gap:8px;min-width:0;width:100%;box-sizing:border-box;margin:0;padding:0}',
    '.mplayer[data-mp=d] .mplayer__card{grid-template-areas:"meta meta meta" "seek seek seek" "tab btns shuf" "mute vol vol" ".sfx sfx"}',
    '.mplayer[data-mp=c] .mplayer__card{grid-template-areas:"meta meta meta" "seek seek seek" "tab btns shuf"}',
    '.mplayer .p268seek input[type=range]{flex:auto;min-width:0;width:auto;height:32px;margin:0;padding:0;background:transparent;-webkit-appearance:none;appearance:none;cursor:pointer;touch-action:none;--p268p:0%}',
    '.mplayer .p268seek input[type=range]::-webkit-slider-runnable-track{height:5px;border-radius:3px;background:linear-gradient(to right,color-mix(in srgb, var(--c,#999) 45%, #e8e4da) 0 var(--p268p),#ffffff24 var(--p268p) 100%)}',
    '.mplayer .p268seek input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;appearance:none;width:16px;height:22px;margin-top:-8.5px;border-radius:5px;border:1px solid #00000080;background:#e8e4da;box-shadow:0 1px 3px #0009}',
    '.mplayer .p268seek input[type=range]::-moz-range-track{height:5px;border-radius:3px;background:#ffffff24}',
    '.mplayer .p268seek input[type=range]::-moz-range-progress{height:5px;border-radius:3px;background:color-mix(in srgb, var(--c,#999) 45%, #e8e4da)}',
    '.mplayer .p268seek input[type=range]::-moz-range-thumb{width:16px;height:22px;border-radius:5px;border:1px solid #00000080;background:#e8e4da}',
    '.mplayer .p268seek input[type=range]:focus-visible{outline:2px solid #e8e4da;outline-offset:2px;border-radius:4px}',
    '.mplayer .p268time{flex:none;font:600 10px/1 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;letter-spacing:.02em;color:#d6ccb8;white-space:nowrap;font-variant-numeric:tabular-nums;min-width:62px;text-align:right}',
    '.mplayer .p268seek.is-off{opacity:.42}',
    '.mplayer .p268seek.is-off input[type=range]{cursor:default}',
    '.mplayer:not([data-mp=d]):not([data-mp=c]) .p268seek{margin:4px 0}'
  ].join('\n');

  function fmt(s) {
    if (s == null || !isFinite(s) || s < 0) return '0:00';
    s = Math.floor(s);
    var m = Math.floor(s / 60), r = s % 60;
    return m + ':' + (r < 10 ? '0' : '') + r;
  }
  function np() { try { return window.__mojoNP ? window.__mojoNP() : null; } catch (e) { return null; } }

  var mp = null, row = null, rng = null, tim = null, dragging = false, seeking = false, lastSeekAt = 0;

  function build() {
    mp = document.querySelector('.mplayer');
    if (!mp) return false;
    var card = mp.querySelector('.mplayer__card');
    if (!card) return false;
    if (card.querySelector('.p268seek')) { row = card.querySelector('.p268seek'); rng = row.querySelector('input'); tim = row.querySelector('.p268time'); return true; }
    if (!document.getElementById('p268css')) {
      var st = document.createElement('style'); st.id = 'p268css'; st.textContent = CSS; document.head.appendChild(st);
    }
    row = document.createElement('div');
    row.className = 'p268seek';
    row.setAttribute('data-push268', '');
    rng = document.createElement('input');
    rng.type = 'range'; rng.min = '0'; rng.max = '1000'; rng.step = '1'; rng.value = '0';
    rng.setAttribute('aria-label', 'Seek in track');
    rng.disabled = true;
    tim = document.createElement('span');
    tim.className = 'p268time';
    tim.textContent = '0:00 / 0:00';
    row.appendChild(rng); row.appendChild(tim);
    var meta = card.querySelector('.mplayer__meta');
    if (meta && meta.nextSibling) card.insertBefore(row, meta.nextSibling); else card.appendChild(row);

    /* keep drags inside the controller: the site closes the panel on outside pointerdown */
    ['pointerdown', 'pointerup', 'touchstart', 'touchmove', 'touchend', 'mousedown', 'click', 'dblclick'].forEach(function (ev) {
      row.addEventListener(ev, function (e) { e.stopPropagation(); }, { passive: true });
    });
    rng.addEventListener('keydown', function (e) {
      e.stopPropagation();
      var n = np(); if (!n || !(n.d > 0)) return;
      var cur = +rng.dataset.t || 0, to = null;
      if (e.key === 'ArrowRight' || e.key === 'ArrowUp') to = cur + 5;
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') to = cur - 5;
      else if (e.key === 'PageUp') to = cur + 30;
      else if (e.key === 'PageDown') to = cur - 30;
      else if (e.key === 'Home') to = 0;
      else if (e.key === 'End') to = Math.max(0, n.d - 1);
      if (to == null) return;
      e.preventDefault();
      doSeek(Math.max(0, Math.min(n.d, to)));
    });
    rng.addEventListener('pointerdown', function () { dragging = true; });
    var endDrag = function () { if (dragging) { dragging = false; commit(); } };
    rng.addEventListener('pointerup', endDrag);
    rng.addEventListener('pointercancel', endDrag);
    rng.addEventListener('change', function () { dragging = false; commit(); });
    rng.addEventListener('input', function () {
      var n = np(); if (!n || !(n.d > 0)) return;
      var to = (+rng.value / 1000) * n.d;
      rng.dataset.t = String(to);
      paint(to, n.d);
      /* readout follows the thumb while dragging; the seek itself commits on release */
    });
    return true;
  }
  function commit() {
    var n = np(); if (!n || !(n.d > 0)) return;
    doSeek((+rng.value / 1000) * n.d);
  }
  function doSeek(to, soft) {
    if (typeof window.__mojoSeek !== 'function') return;
    seeking = true;
    try { window.__mojoSeek(to); } catch (e) {}
    setTimeout(function () { seeking = false; update(); }, soft ? 60 : 30);
  }
  function paint(t, d) {
    var pct = d > 0 ? Math.max(0, Math.min(100, t / d * 100)) : 0;
    rng.style.setProperty('--p268p', pct.toFixed(2) + '%');
    tim.textContent = fmt(t) + ' / ' + fmt(d);
    rng.setAttribute('aria-valuetext', fmt(t) + ' of ' + fmt(d));
  }
  function update() {
    if (!row || !mp) return;
    if (!mp.classList.contains('is-open') && mp.getAttribute('data-mp') === 'd') { /* still keep state fresh cheaply */ }
    var idle = mp.classList.contains('is-idle');
    var n = idle ? null : np();
    var ok = !!(n && n.d > 0 && n.t != null && isFinite(n.d));
    if (!ok) {
      if (!rng.disabled) rng.disabled = true;
      row.classList.add('is-off');
      if (!dragging) { rng.value = '0'; rng.dataset.t = '0'; paint(0, 0); }
      return;
    }
    if (rng.disabled) rng.disabled = false;
    row.classList.remove('is-off');
    if (dragging) return;
    var t = Math.max(0, Math.min(n.d, n.t));
    rng.value = String(Math.round(t / n.d * 1000));
    rng.dataset.t = String(t);
    paint(t, n.d);
  }
  function start() {
    if (!build()) { setTimeout(start, 300); return; }
    update();
    setInterval(function () { if (!document.hidden) update(); }, 250);
    ['mojo:nowplaying', 'mojo:trackchange', 'hashchange'].forEach(function (ev) { window.addEventListener(ev, function () { setTimeout(update, 0); }); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true }); else start();
  window.__push268seek = function () { return { built: !!row, disabled: rng && rng.disabled, value: rng && rng.value, time: tim && tim.textContent, dragging: dragging, seeking: seeking }; };
})();
