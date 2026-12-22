/* push278: footer Replay intro restored right after Links (top-right pill stays hidden) */
/* push277: footer "Links" button -> in-site Links window (Off Camera window look); Replay intro removed.
   Social URLs are the exact ones on the live mojomagictv.com coming-soon page social row. No Facebook. */
(function () {
  'use strict';
  if (window.__push277) return;
  window.__push277 = true;

  var LINKS = [
    { k: 'twitch',    n: 'Twitch',      s: 'twitch.tv/mojomagictv',                 u: 'https://www.twitch.tv/mojomagictv' },
    { k: 'youtube',   n: 'YouTube',     s: 'youtube.com/@MoJoMagicTV',              u: 'https://www.youtube.com/@MoJoMagicTV' },
    { k: 'discord',   n: 'Discord',     s: 'discord.gg/ma5ysW2Vpy',                 u: 'https://discord.gg/ma5ysW2Vpy' },
    { k: 'x',         n: 'X',           s: 'x.com/MoJoMagicTV1',                    u: 'https://x.com/MoJoMagicTV1' },
    { k: 'tiktok',    n: 'TikTok',      s: 'tiktok.com/@mojomagictv',               u: 'https://www.tiktok.com/@mojomagictv' },
    { k: 'instagram', n: 'Instagram',   s: 'instagram.com/mojomagictv',             u: 'https://www.instagram.com/mojomagictv/' },
    { k: 'linkedin',  n: 'LinkedIn',    s: 'linkedin.com/in/mahmoud-qasim-agha',    u: 'https://www.linkedin.com/in/mahmoud-qasim-agha/' },
    { k: 'merch',     n: 'Merch Store', s: 'mojo-shop.fourthwall.com',              u: 'https://mojo-shop.fourthwall.com/collections/site-drop' }
  ];
  var ICON = {
    twitch: '<path d="M4 3h17v11l-4 4h-4l-3 3H8v-3H4V3zm4 4v5m5-5v5"/>',
    youtube: '<rect x="2.5" y="5.5" width="19" height="13" rx="3.5"/><path d="M10 9l5 3-5 3z"/>',
    discord: '<path d="M8 6.5C6 7 4.8 8 4.3 9.2 3.4 12 3.3 15 3.8 17.6c1.4 1 2.8 1.6 4.2 2l.9-1.5M16 6.5c2 .5 3.2 1.5 3.7 2.7.9 2.8 1 5.8.5 8.4-1.4 1-2.8 1.6-4.2 2l-.9-1.5M8 6.5c2.6-.7 5.4-.7 8 0M8.5 18c2.3.6 4.7.6 7 0"/><circle cx="9" cy="13" r="1.3"/><circle cx="15" cy="13" r="1.3"/>',
    x: '<path d="M4 4l16 16M20 4L4 20"/>',
    tiktok: '<path d="M14 3v11.5a3.5 3.5 0 1 1-3.5-3.5"/><path d="M14 3c.4 2.6 2 4.2 4.5 4.5"/>',
    instagram: '<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r=".9"/>',
    linkedin: '<rect x="3.5" y="3.5" width="17" height="17" rx="3"/><path d="M8 10.5V17M8 7.5v.2M11.5 17v-6.5M11.5 13.5c0-2 4.5-2.4 4.5 0V17"/>',
    merch: '<path d="M6 8h12l1 12H5L6 8z"/><path d="M9 8a3 3 0 0 1 6 0"/>'
  };

  var ov = null, win = null, xbtn = null, opener = null, isOpen = false, closeT = 0;

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function buildOverlay() {
    if (ov) return;
    ov = document.createElement('div');
    ov.className = 'lnk277';
    ov.hidden = true;
    ov.setAttribute('data-push277', '');
    var cards = LINKS.map(function (l) {
      return '<a class="lnk277__card lnk277__card--' + l.k + '" href="' + esc(l.u) + '" target="_blank" rel="noopener noreferrer" data-lnk277="' + l.k + '">' +
        '<span class="lnk277__ico" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' + ICON[l.k] + '</svg></span>' +
        '<span class="lnk277__txt"><span class="lnk277__name">' + esc(l.n) + '</span><span class="lnk277__sub">' + esc(l.s) + '</span></span>' +
        '<span class="lnk277__go" aria-hidden="true">&#8599;</span></a>';
    }).join('');
    ov.innerHTML =
      '<div class="lnk277__win" role="dialog" aria-modal="true" aria-labelledby="lnk277-title" tabindex="-1">' +
        '<button type="button" class="lnk277__x" aria-label="Close Links"><span aria-hidden="true">&#10005;</span></button>' +
        '<div class="lnk277__in">' +
          '<p class="lnk277__k">MojoMagicTV</p>' +
          '<h2 class="lnk277__h" id="lnk277-title">Links</h2>' +
          '<p class="lnk277__lead">All of Mojo\'s socials, Discord and the merch store in one place.</p>' +
          '<div class="lnk277__grid">' + cards + '</div>' +
        '</div>' +
      '</div>';
    document.body.appendChild(ov);
    win = ov.querySelector('.lnk277__win');
    xbtn = ov.querySelector('.lnk277__x');
    xbtn.addEventListener('click', function () { close(); });
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
  }

  function open(from) {
    buildOverlay();
    if (isOpen) return;
    clearTimeout(closeT);
    opener = from || document.activeElement;
    ov.hidden = false;
    ov.scrollTop = 0; win.scrollTop = 0;
    // next frame so the transition runs
    requestAnimationFrame(function () { requestAnimationFrame(function () { ov.classList.add('is-open'); }); });
    isOpen = true;
    document.body.classList.add('lnk277-open');
    setTimeout(function () { if (isOpen) xbtn.focus({ preventScroll: true }); }, 40);
  }

  function close() {
    if (!isOpen) return;
    isOpen = false;
    ov.classList.remove('is-open');
    document.body.classList.remove('lnk277-open');
    guardRoster();
    closeT = setTimeout(function () { if (!isOpen) ov.hidden = true; }, 280);
    var o = opener; opener = null;
    if (o && o.isConnected) { try { o.focus({ preventScroll: true }); } catch (e) {} }
  }

  // The mouse X sits over a roster card; when the overlay disappears under a still cursor the card's
  // pointerenter would hover-select it (hash changes). Ignore roster pointer events until the mouse moves.
  function guardRoster() {
    var body = document.body;
    body.classList.add('lnk277-guard');
    var release = function () {
      body.classList.remove('lnk277-guard');
      window.removeEventListener('pointermove', onMove, true);
    };
    var onMove = function (e) { if (e.pointerType === 'mouse' || !e.pointerType) release(); };
    window.removeEventListener('pointermove', onMove, true);
    window.addEventListener('pointermove', onMove, true);
  }

  function focusables() {
    return [].slice.call(win.querySelectorAll('a[href], button:not([disabled])')).filter(function (el) { return el.getClientRects().length > 0; });
  }
  window.addEventListener('keydown', function (e) {
    if (!isOpen) return;
    if (e.key === 'Escape' || e.key === 'Esc') {
      e.preventDefault(); e.stopImmediatePropagation(); close(); return;
    }
    if (e.key === 'Tab') {
      var f = focusables(); if (!f.length) return;
      var first = f[0], last = f[f.length - 1], a = document.activeElement;
      if (!win.contains(a)) { e.preventDefault(); first.focus(); return; }
      if (e.shiftKey && a === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus(); }
    }
  }, true);

  // Footer: replace YouTube + LinkedIn with one Links button; footer Replay intro kept after Links (push278); top-right pill hidden.
  function isSep(n) { return n && n.nodeType === 1 && n.tagName === 'SPAN' && !n.classList.contains('p274-tok') && (n.textContent || '').trim() === '\u00b7'; }
  function fixFooter(foot) {
    if (!foot) return;
    var kids = [].slice.call(foot.childNodes);
    kids.forEach(function (n) {
      if (n.nodeType !== 1) return;
      if (n.matches('a[href*="youtube.com"], a.foot__li, .landing-replay')) n.classList.add('p277-hide');
      /* push278: footer Replay intro comes back */
      if (n.matches('a.foot__replay, span.foot__replay-sep')) n.classList.remove('p277-hide');
    });
    var btn = foot.querySelector(':scope > .foot__links');
    if (!btn) {
      btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'foot__links';
      btn.setAttribute('aria-haspopup', 'dialog');
      btn.textContent = 'Links';
      btn.addEventListener('click', function () { open(btn); });
      foot.appendChild(btn);
    }
    /* push278: move the original separator + Replay intro link (keeps its own click handler) to right after Links */
    var rsep = foot.querySelector(':scope > span.foot__replay-sep');
    var rlink = foot.querySelector(':scope > a.foot__replay');
    if (rlink && (foot.lastElementChild !== rlink)) {
      if (rsep) foot.appendChild(rsep);
      foot.appendChild(rlink);
    }
    // tidy separators among visible children: no leading / trailing / doubled dots
    var vis = [].slice.call(foot.childNodes).filter(function (n) {
      if (n.nodeType === 3) return (n.textContent || '').trim() !== '';
      if (n.nodeType !== 1) return false;
      return !n.classList.contains('p277-hide') && !n.hidden && getComputedStyle(n).display !== 'none';
    });
    vis.forEach(function (n, i) {
      if (!isSep(n)) { if (n.nodeType === 1) n.classList.remove('p277-hide'); return; }
      var prev = vis[i - 1], next = vis[i + 1];
      if (!prev || !next || isSep(prev)) n.classList.add('p277-hide');
    });
  }
  function sync() {
    document.querySelectorAll('footer.foot').forEach(fixFooter);
    document.querySelectorAll('.landing-replay').forEach(function (el) { el.classList.add('p277-hide'); });
  }
  var pending = false;
  function schedule() { if (pending) return; pending = true; setTimeout(function () { pending = false; sync(); }, 30); }
  function start() {
    buildOverlay();
    sync();
    new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
    window.addEventListener('hashchange', schedule);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
  window.addEventListener('load', schedule);
})();
