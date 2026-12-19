/* push275: Habibi "The Scams of Los Santos" dialog (#hb-scams) - hide the six placeholder scam cards and the
   placeholder kicker/lede, and show one big "COMING SOON" sticker instead. Source markup/data is untouched
   (hidden with CSS only). Also re-checks the Ghost Frequency name is applied by push274.js. Idle otherwise. */
(function () {
  'use strict';
  if (window.__push275) return;
  window.__push275 = true;
  function patch() {
    var d = document.getElementById('hb-scams');
    if (!d || d.querySelector('.p275-soon')) return;
    d.classList.add('p275-scams');
    var grid = d.querySelector('.hsc__grid');
    if (!grid) return;
    var s = document.createElement('div');
    s.className = 'p275-soon';
    s.setAttribute('role', 'img');
    s.setAttribute('aria-label', 'Coming soon');
    s.innerHTML = '<span class="p275-soon__sticker" aria-hidden="true"><span class="p275-soon__small">The Scams of Los Santos</span><span class="p275-soon__big">COMING SOON</span></span>';
    grid.parentNode.insertBefore(s, grid);
  }
  var q = false;
  function schedule() { if (q) return; q = true; setTimeout(function () { q = false; patch(); }, 0); }
  function start() { patch(); new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true }); }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start, { once: true });
})();
