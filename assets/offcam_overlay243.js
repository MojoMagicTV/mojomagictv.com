/* offcam243 DRAFT: Off camera opens as a window on top of the current page.
   Pairs with a 1-line bundle change (opening #/offcam no longer hides the character page).
   - The site still routes #/offcam; the bundle opens its .offpage dialog. This file turns that
     dialog into a window: dimmed/blurred backdrop, the page underneath stays visible.
   - Close: X button, Esc, backdrop click, browser Back. Esc / X / backdrop step back in history
     when the Off camera entry was reached from inside the site, so the page and scroll stay put.
   - Deep link #/offcam: a roster entry is put underneath in history, so Back closes the window
     to the roster instead of leaving the site.
   - Music: unchanged site behaviour (body.off-open fades the page music, it resumes on close). */
(function () {
  'use strict';
  if (window.__offcamOverlay243) return;
  window.__offcamOverlay243 = true;

  var OFF = /^#\/offcam\/?$/;
  var KEY = 'offov243';
  var op = null, win = null, xbtn = null, depth = 0, lastUnder = '#/', pushed = false;
  var inerted = [], opener = null, openerFromClick = null;
  // Remember what was activated, for focus restore when the browser did not focus it (mouse click).
  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('a[href], button, [tabindex]');
    if (t && !(win && win.contains(t))) openerFromClick = t;
  }, true);

  function isOff() { return OFF.test(location.hash); }
  function hs() { var s = history.state; return (s && typeof s === 'object') ? s : null; }
  function reduced() {
    var H = document.documentElement;
    if (H.classList.contains('motion-off')) return true;
    try { if (window.matchMedia('(prefers-reduced-motion: reduce)').matches && !H.classList.contains('motion-on')) return true; } catch (e) {}
    return false;
  }

  // Deep link: put the roster underneath so Back closes the window instead of leaving the site.
  if (isOff() && depth === 0 && !(hs() && hs()[KEY])) {
    try {
      history.replaceState({ offov243under: 1 }, '', location.pathname + location.search + '#/');
      history.pushState({ offov243under: 1, offov243deep: 1 }, '', location.pathname + location.search + '#/offcam');
      pushed = true;
    } catch (e) {}
  }

  function build() {
    op = document.querySelector('.offpage:not(.meetpage):not(.blerppage)');
    if (!op || win) return !!win;
    win = document.createElement('div');
    win.className = 'offov__win';
    win.setAttribute('data-offov-win', '');
    while (op.firstChild) win.appendChild(op.firstChild);
    op.appendChild(win);
    op.classList.add('offov');
    op.setAttribute('role', 'dialog');
    op.setAttribute('aria-modal', 'true');
    xbtn = document.createElement('button');
    xbtn.type = 'button';
    xbtn.className = 'offov__x';
    xbtn.setAttribute('aria-label', 'Close Off camera');
    xbtn.innerHTML = '<span aria-hidden="true">&#10005;</span>';
    win.insertBefore(xbtn, win.firstChild); // first, so sticky keeps it at the top of the window
    xbtn.addEventListener('click', function () { requestClose(); });
    // The old "Back to roster" link would jump to #/ (and drop the character page); it now closes the window.
    win.addEventListener('click', function (e) {
      var back = e.target.closest && e.target.closest('.offpage__back');
      if (!back || !win.contains(back)) return;
      e.preventDefault();
      requestClose();
    });
    op.addEventListener('click', function (e) {
      if (e.target === op) requestClose();
    });
    return true;
  }

  function requestClose() {
    if (!isOff()) return;
    var s = hs();
    if (history.length > 1) { pushed = false; history.back(); return; }
    // Arrived some other way: swap this entry for the page underneath.
    location.replace(location.pathname + location.search + (lastUnder || '#/'));
  }

  function focusables() {
    var sel = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), iframe, video[controls], [tabindex]:not([tabindex="-1"])';
    return [].slice.call(win.querySelectorAll(sel)).filter(function (el) {
      return !el.closest('[hidden]') && (el.getClientRects().length > 0 || el === document.activeElement);
    });
  }

  function setInert(on) {
    if (on) {
      inerted = [];
      var page = op.parentElement;
      [].slice.call(page.children).forEach(function (el) {
        if (el === op || el.classList.contains('wipe')) return;
        if (!el.hasAttribute('inert')) { el.setAttribute('inert', ''); inerted.push(el); }
      });
    } else {
      inerted.forEach(function (el) { el.removeAttribute('inert'); });
      inerted = [];
    }
  }

  var wasOpen = false;
  function sync() {
    if (!build()) return;
    var open = isOff() && !op.hidden;
    if (open === wasOpen) return;
    wasOpen = open;
    document.body.classList.toggle('offov-open', open);
    document.body.classList.toggle('offov-reduced', open && reduced());
    if (open) opener = (document.activeElement && document.activeElement !== document.body) ? document.activeElement : openerFromClick;
    setInert(open);
    if (!open) {
      var o = opener; opener = null; openerFromClick = null;
      setTimeout(function () {
        if (wasOpen || !o || !o.isConnected) return;
        var a = document.activeElement;
        if (a && a !== document.body && a !== document.documentElement && !op.contains(a)) return; // the site already restored focus
        try { o.focus({ preventScroll: true }); } catch (e) {}
      }, 30);
    }
    if (open) {
      op.scrollTop = 0;
      win.scrollTop = 0;
      setTimeout(function () { if (wasOpen && xbtn) xbtn.focus({ preventScroll: true }); }, 0);
    }
  }

  function onHash() {
    if (!isOff()) lastUnder = location.hash || '#/';
    // let the bundle react first
    setTimeout(sync, 0);
  }
  window.addEventListener('hashchange', onHash);
  window.addEventListener('popstate', function () { setTimeout(sync, 0); });

  // Esc + focus trap, capture phase so the site's own Esc (which jumps to #/) does not run.
  window.addEventListener('keydown', function (e) {
    if (!wasOpen) return;
    if (e.key === 'Escape' || e.key === 'Esc') {
      // something on top of the window (photo lightbox, My Ride lightbox) handles its own Esc
      var lb = document.querySelector('.myride__lb:not([hidden]), dialog[open], .mbb__lb:not([hidden]), .bgal__lb[open]');
      if (lb && !lb.hidden) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      requestClose();
      return;
    }
    if (e.key === 'Tab') {
      var f = focusables();
      if (!f.length) { e.preventDefault(); xbtn.focus(); return; }
      var first = f[0], last = f[f.length - 1], a = document.activeElement;
      if (!win.contains(a)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); return; }
      if (e.shiftKey && (a === first || a === xbtn)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus(); }
    }
  }, true);

  function start() {
    build();
    if (!isOff()) lastUnder = location.hash || '#/';
    sync();
    if (op) new MutationObserver(sync).observe(op, { attributes: true, attributeFilter: ['hidden', 'class'] });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
  window.addEventListener('load', function () { setTimeout(sync, 0); });
})();
