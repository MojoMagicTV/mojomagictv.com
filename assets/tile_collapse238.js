/* push238 draft: main "choose a character" page auto-collapse.
   When the mouse leaves the expanded roster tile and is not over another tile (left the grid,
   went off an edge, or into empty space), start a 3 s timer. When it runs out and the pointer is
   still not over a tile, collapse the open tile by removing .is-active (the existing flex-basis /
   height transition is the collapse animation). Coming back onto a tile, or hovering another tile,
   cancels the timer (the site's own hover code expands the hovered tile as before).
   Keyboard selection: a tile picked with the arrow/Home/End keys is not collapsed by the timer
   while it keeps focus. Mouse hover also focuses the tile, so keyboard vs mouse focus is told apart
   by tracking the last input. Hover-expand and click behaviour are unchanged.
   One timer, always cleared before it is re-armed; cleared on route change and page hide. */
(function () {
  if (window.__mojoTileCollapse238) return;
  window.__mojoTileCollapse238 = true;
  var DELAY = 3000;
  var mobile = window.matchMedia('(max-width: 760px)');
  var timer = 0, kbSel = false, collapsed = false, px = -1, py = -1;
  var NAV = ['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown', 'Home', 'End'];

  function roster() { return document.querySelector('.roster'); }
  function cards() { var r = roster(); return r ? [].slice.call(r.querySelectorAll('.card')) : []; }
  function active() { var r = roster(); return r ? r.querySelector('.card.is-active') : null; }
  function onRoster() {
    var b = document.body.classList;
    return b.contains('in-roster') && !b.contains('in-intro') && !b.contains('detail-open') &&
      !b.contains('off-open') && !mobile.matches && !document.querySelector('.detail:not([hidden])');
  }
  function cardAt(x, y) {
    if (x < 0 || y < 0) return null;
    var el = document.elementFromPoint(x, y);
    return el && el.closest ? el.closest('.roster .card') : null;
  }
  function cancel() { if (timer) { clearTimeout(timer); timer = 0; } }

  function collapse() {
    timer = 0;
    if (!onRoster()) return;
    var a = active();
    if (!a) return;
    if (cardAt(px, py)) return;                 /* pointer is over a tile again */
    if (kbSel && a.contains(document.activeElement)) return;  /* keyboard-selected tile keeps focus */
    cards().forEach(function (c) {
      c.classList.remove('is-active');
      c.setAttribute('aria-selected', 'false');
    });
    collapsed = true;
    roster().classList.add('is-tc238-collapsed');
  }
  function arm() {
    cancel();
    if (!onRoster() || !active()) return;
    timer = setTimeout(collapse, DELAY);
  }
  function markExpanded() {
    if (collapsed) { collapsed = false; var r = roster(); r && r.classList.remove('is-tc238-collapsed'); }
  }

  document.addEventListener('pointermove', function (e) {
    if (e.pointerType && e.pointerType !== 'mouse') return;
    px = e.clientX; py = e.clientY;
    var t = e.target;
    var over = t && t.closest ? t.closest('.roster .card') : null;
    if (over) { cancel(); markExpanded(); var a0 = active(); if (a0 && over === a0) a0.__tc238seen = true; return; }
    if (timer) return;                          /* already counting down */
    if (!onRoster()) return;
    var a = active();
    /* only start once the pointer has actually been on the open tile (or moved off it) */
    if (a && a.__tc238seen) arm();
  }, { passive: true, capture: true });

  document.addEventListener('pointerover', function (e) {
    if (e.pointerType && e.pointerType !== 'mouse') return;
    var t = e.target;
    var over = t && t.closest ? t.closest('.roster .card') : null;
    if (over) {
      cancel();
      var a = active();
      if (a && (over === a)) a.__tc238seen = true;
      /* hovering a sliver expands it after 90 ms; mark it seen shortly after */
      setTimeout(function () { var n = active(); if (n && n.matches(':hover')) { n.__tc238seen = true; markExpanded(); } }, 150);
    }
  }, { passive: true, capture: true });

  /* pointer left the browser window (an edge) */
  document.documentElement.addEventListener('mouseleave', function () {
    px = -1; py = -1;
    var a = active();
    if (a && a.__tc238seen) arm();
  });

  var kbAt = -1e9;
  document.addEventListener('keydown', function (e) {
    if (NAV.indexOf(e.key) !== -1) { kbSel = true; kbAt = performance.now(); cancel(); markExpandedSoon(); }
  }, true);
  /* Mouse takes over the selection when a tile becomes open while the pointer is on it,
     unless that happened right after a navigation key (the layout shift can slide the newly
     opened tile under a resting pointer). */
  var lastActive = null;
  function watchActive() {
    var r = roster();
    if (!r) { setTimeout(watchActive, 200); return; }
    lastActive = active();
    new MutationObserver(function () {
      var a = active();
      if (a && a !== lastActive && kbSel && cardAt(px, py) === a && performance.now() - kbAt > 500) kbSel = false;
      lastActive = a;
    }).observe(r, { subtree: true, attributes: true, attributeFilter: ['class'] });
  }
  watchActive();
  function markExpandedSoon() { setTimeout(function () { if (active()) markExpanded(); }, 0); }

  /* click-to-open: while collapsed, a click on the last open tile should expand it first, like a
     click on any sliver does, instead of opening the character page. */
  document.addEventListener('click', function (e) {
    if (!collapsed || active()) return;
    var t = e.target;
    var card = t && t.closest ? t.closest('.roster .card') : null;
    if (!card || card.tabIndex !== 0) return;    /* other slivers: the site expands them itself */
    e.preventDefault(); e.stopPropagation();
    var list = cards(), i = list.indexOf(card);
    list.forEach(function (c, n) {
      c.classList.toggle('is-active', n === i);
      c.setAttribute('aria-selected', String(n === i));
      c.tabIndex = n === i ? 0 : -1;
    });
    card.__tc238seen = false;
    markExpanded();
  }, true);

  window.addEventListener('hashchange', function () { cancel(); setTimeout(function () { if (active()) markExpanded(); }, 0); });
  window.addEventListener('popstate', cancel);
  window.addEventListener('pagehide', cancel);
  document.addEventListener('visibilitychange', function () { if (document.hidden) cancel(); });
})();
