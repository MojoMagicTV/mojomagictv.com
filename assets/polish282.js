/* push282: Off Camera layering + footer restore (OFF-3), DJ Ghosty deep link (GHO-1) */
(function () {
  'use strict';
  if (window.__polish282) return;
  window.__polish282 = true;

  function offOpen() {
    var ov = document.querySelector('.offpage.offov');
    return !!(ov && ov.classList.contains('is-open') && !ov.hidden);
  }
  function otherOverlayOpen() {
    if (document.body.classList.contains('mrc281-open') || document.body.classList.contains('vip246-open')) return true;
    var l = document.querySelector('.lnk277');
    if (l && !l.hidden) return true;
    return false;
  }
  var inertedDetail = null;
  function syncDetail() {
    var d = document.querySelector('section.detail');
    if (offOpen()) {
      if (d && !d.hasAttribute('inert')) { d.setAttribute('inert', ''); d.setAttribute('data-p282-inert', ''); inertedDetail = d; }
    } else if (inertedDetail) {
      if (inertedDetail.getAttribute('data-p282-inert') !== null) { inertedDetail.removeAttribute('inert'); inertedDetail.removeAttribute('data-p282-inert'); }
      inertedDetail = null;
    }
  }
  function restoreFooter() {
    if (offOpen() || otherOverlayOpen()) return;
    if (document.body.classList.contains('in-intro')) return;
    document.querySelectorAll('footer.foot').forEach(function (f) {
      if (f.style.visibility === 'hidden') f.style.visibility = '';
      if (f.hasAttribute('inert')) f.removeAttribute('inert');
      var p = f.parentElement;
      if (p && p.hasAttribute('inert') && !p.classList.contains('page-inert-keep')) { /* leave ancestors alone */ }
    });
  }
  var pending = false;
  function tick() {
    if (pending) return;
    pending = true;
    setTimeout(function () {
      pending = false;
      syncDetail();
      restoreFooter();
      setTimeout(function () { syncDetail(); restoreFooter(); }, 450);
    }, 30);
  }

  /* DJ Ghosty deep link */
  var ghostyPending = false, ghostyTries = 0;
  function isGhostyHash(h) { return /^#\/ghosty(\/view)?\/?$/i.test(h || ''); }
  function boothOpen() {
    var hs = document.querySelectorAll('.djh');
    for (var i = 0; i < hs.length; i++) { var h = hs[i]; if (!h.hidden && getComputedStyle(h).display !== 'none') return true; }
    return false;
  }
  function tryOpenBooth() {
    if (!ghostyPending) return;
    if (boothOpen()) { ghostyPending = false; return; }
    var onMusic = /^#\/music(\/view)?\/?$/i.test(location.hash || '');
    var btn = document.querySelector('.detail.is-open .btn.djg__expand.djg__big') || document.querySelector('.btn.djg__expand.djg__big');
    if (onMusic && btn && btn.getClientRects().length) {
      ghostyPending = false;
      try { btn.scrollIntoView({ block: 'center' }); } catch (e) {}
      btn.click();
      return;
    }
    if (++ghostyTries < 60) setTimeout(tryOpenBooth, 150);
    else ghostyPending = false;
  }
  function handleGhosty() {
    if (!isGhostyHash(location.hash)) return;
    ghostyPending = true; ghostyTries = 0;
    try { history.replaceState(history.state, '', location.pathname + location.search + '#/music/view'); } catch (e) {}
    try { window.dispatchEvent(new HashChangeEvent('hashchange')); } catch (e) { var ev = document.createEvent('Event'); ev.initEvent('hashchange', true, false); window.dispatchEvent(ev); }
    setTimeout(tryOpenBooth, 200);
  }

  function start() {
    handleGhosty();
    window.addEventListener('hashchange', function () { handleGhosty(); tick(); });
    window.addEventListener('popstate', function () { handleGhosty(); tick(); });
    document.addEventListener('click', function (e) {
      var t = e.target;
      if (t && t.closest && (t.closest('.offov__x') || t.closest('.offpage.offov') || t.closest('a[href="#/offcam"]'))) tick();
    }, true);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') tick(); }, true);
    var mo = new MutationObserver(function () { syncDetail(); });
    mo.observe(document.body, { attributes: true, subtree: true, attributeFilter: ['class', 'hidden'], childList: true });
    syncDetail();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
