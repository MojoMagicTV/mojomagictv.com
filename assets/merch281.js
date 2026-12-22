/* push281: MERCH showcase window (Off Camera window look). Footer "Merch" button + #/merch route.
   - The site bundle does not know #/merch (from a character view it rewrites #/merch to the roster), so this file
     catches #/merch in capture phase before the bundle, puts the previous route back in the address history slot
     with replaceState (no event), and shows the MERCH window on top of the page that was already there.
   - Close: X button, Esc, backdrop click, browser Back. Close returns to the route that was showing before.
   - Deep link #/merch: the roster sits underneath; closing lands on the roster.
   - Only one window at a time: opening MERCH closes Off Camera / VIP (history back) and Links; opening those closes MERCH. */
(function () {
  'use strict';
  if (window.__merch281) return;
  window.__merch281 = true;

  var MERCH = /^#\/merch\/?$/i;
  var SHOP = 'https://mojo-shop.fourthwall.com/collections/site-drop';
  var CATS = [
    { k: 'all', n: 'All' },
    { k: 'bojo', n: 'Bojo 1889' },
    { k: 'hob', n: 'House of Baghdaddy' },
    { k: 'crimson', n: 'Bushi Bushi \u2014 Crimson Ink' },
    { k: 'pop', n: 'Bushi Bushi \u2014 Creator Pop' },
    { k: 'combo', n: 'Sticker Packs' }
  ];
  var ITEMS = [
    { c: 'bojo', t: 'Bojo Runs Everything \u2014 1889 Tee', p: '$25.00', u: 'https://mojo-shop.fourthwall.com/products/bojo-runs-everything-1889-tee', i: 'bojo_1889_tee' },
    { c: 'bojo', t: 'Bojo Runs Everything \u2014 1889 Hoodie', p: '$35.00', u: 'https://mojo-shop.fourthwall.com/products/bojo-runs-everything-1889-hoodie', i: 'bojo_1889_hoodie' },
    { c: 'bojo', t: 'Bojo Runs Everything \u2014 1889 Trucker Hat', p: '$25.00', u: 'https://mojo-shop.fourthwall.com/products/bojo-runs-everything-1889-trucker-hat', i: 'bojo_1889_hat_v3' },
    { c: 'hob', t: 'House of Baghdaddy Tee', p: '$25.00', u: 'https://mojo-shop.fourthwall.com/products/house-of-baghdaddy-tee', i: 'hob_v5_tee' },
    { c: 'hob', t: 'House of Baghdaddy Hoodie', p: '$35.00', u: 'https://mojo-shop.fourthwall.com/products/house-of-baghdaddy-hoodie', i: 'hob_v5_hoodie' },
    { c: 'hob', t: 'House of Baghdaddy Chest Tee', p: '$25.00', u: 'https://mojo-shop.fourthwall.com/products/house-of-baghdaddy-chest-tee', i: 'hob_v5_chest_tee' },
    { c: 'hob', t: 'House of Baghdaddy Sticker', p: '$5.49', u: 'https://mojo-shop.fourthwall.com/products/house-of-baghdaddy-sticker', i: 'hob_v5_sticker' },
    { c: 'crimson', t: 'Bushi Bushi \u2014 Crimson Ink Tee', p: '$25.00', u: 'https://mojo-shop.fourthwall.com/products/bushi-bushi-crimson-ink-tee', i: 'bushi_b_tee' },
    { c: 'crimson', t: 'Bushi Bushi \u2014 Crimson Ink Hoodie', p: '$35.00', u: 'https://mojo-shop.fourthwall.com/products/bushi-bushi-crimson-ink-hoodie', i: 'bushi_b_hoodie' },
    { c: 'crimson', t: 'Bushi Bushi \u2014 Crimson Ink Sticker', p: '$5.49', u: 'https://mojo-shop.fourthwall.com/products/bushi-bushi-crimson-ink-sticker', i: 'bushi_b_sticker' },
    { c: 'pop', t: 'Bushi Bushi \u2014 Creator Pop Tee', p: '$25.00', u: 'https://mojo-shop.fourthwall.com/products/bushi-bushi-creator-pop-tee', i: 'bushi_d_tee' },
    { c: 'pop', t: 'Bushi Bushi \u2014 Creator Pop Hoodie', p: '$35.00', u: 'https://mojo-shop.fourthwall.com/products/bushi-bushi-creator-pop-hoodie', i: 'bushi_d_hoodie' },
    { c: 'pop', t: 'Bushi Bushi \u2014 Creator Pop Sticker', p: '$5.49', u: 'https://mojo-shop.fourthwall.com/products/bushi-bushi-creator-pop-sticker', i: 'bushi_d_sticker' },
    { c: 'combo', t: 'MojoMagicTV \u2014 Combo Sticker Sheet', p: '$8.05', u: 'https://mojo-shop.fourthwall.com/products/mojomagictv-combo-sticker-sheet', i: 'combo_sticker_sheet', d: 'A5 kiss-cut vinyl sticker sheet with 6 die-cut stickers: channel logo, Bojo Runs Everything, House of Baghdaddy, both Bushi Bushi editions and mojomagictv.com.' }
  ];
  var CATN = {}; CATS.forEach(function (c) { CATN[c.k] = c.n; });

  var ov = null, win = null, xbtn = null, lb = null, grid = null;
  var isOpen = false, closeT = 0, opener = null, pushed = false, deep = false;
  var prevHash = null, lastNon = null, pendingUnder = null, cat = 'all';
  var lbOpen = false, lbOpener = null, closingByBack = false;
  var merchEntry = false, rewriting = false; // current history entry is a #/merch entry we pushed (URL may have been rewritten since)

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function isMerchHash() { return MERCH.test(location.hash); }
  function base() { return location.pathname + location.search; }
  function linksOpen() { var l = document.querySelector('.lnk277'); return !!(l && !l.hidden); }
  function otherOverlayOpen() { return /^#\/(offcam|vip)\/?$/i.test(location.hash); }

  // ---------- build ----------
  function cardHtml(it, idx) {
    var src = '/assets/merch281/' + it.i + '.webp';
    return '<article class="mrc281__card" data-mrc281-cat="' + it.c + '" data-mrc281-idx="' + idx + '">' +
      '<button type="button" class="mrc281__imgbtn" data-mrc281-zoom="' + idx + '" aria-label="View ' + esc(it.t) + ' up close">' +
        '<img class="mrc281__img" src="' + src + '" alt="' + esc(it.t) + ' mockup" width="600" height="800" loading="lazy" decoding="async" draggable="false">' +
        '<span class="mrc281__zoom" aria-hidden="true">&#10530;</span>' +
      '</button>' +
      '<div class="mrc281__meta">' +
        '<span class="mrc281__tag">' + esc(CATN[it.c]) + '</span>' +
        '<h3 class="mrc281__title">' + esc(it.t) + '</h3>' + (it.d ? '<p class="mrc281__desc">' + esc(it.d) + '</p>' : '') +
        '<div class="mrc281__row"><span class="mrc281__price">' + esc(it.p) + '</span>' +
        '<a class="mrc281__shop" href="' + esc(it.u) + '" target="_blank" rel="noopener noreferrer" aria-label="Shop ' + esc(it.t) + '">Shop <span aria-hidden="true">&#8594;</span></a></div>' +
      '</div></article>';
  }
  function build() {
    if (ov) return;
    ov = document.createElement('div');
    ov.className = 'mrc281';
    ov.hidden = true;
    ov.setAttribute('data-push281', '');
    var pills = CATS.map(function (c) {
      var n = c.k === 'all' ? ITEMS.length : ITEMS.filter(function (it) { return it.c === c.k; }).length;
      return '<button type="button" class="mrc281__pill" data-mrc281-filter="' + c.k + '" aria-pressed="' + (c.k === 'all') + '">' + esc(c.n) + ' <span class="mrc281__n">(' + n + ')</span></button>';
    }).join('');
    ov.innerHTML =
      '<div class="mrc281__win" role="dialog" aria-modal="true" aria-labelledby="mrc281-title" tabindex="-1">' +
        '<button type="button" class="mrc281__x" aria-label="Close Merch"><span aria-hidden="true">&#10005;</span></button>' +
        '<div class="mrc281__in">' +
          '<header class="mrc281__head">' +
            '<p class="mrc281__k">MojoMagicTV</p>' +
            '<h2 class="mrc281__h" id="mrc281-title">Merch</h2>' +
            '<p class="mrc281__lead">Official MojoMagicTV Site Drop</p>' +
            '<a class="mrc281__cta" href="' + SHOP + '" target="_blank" rel="noopener noreferrer">Shop Full Drop <span aria-hidden="true">&#8594;</span></a>' +
          '</header>' +
          '<div class="mrc281__filters" role="group" aria-label="Filter by collection">' + pills + '</div>' +
          '<div class="mrc281__grid">' + ITEMS.map(cardHtml).join('') + '</div>' +
        '</div>' +
      '</div>' +
      '<div class="mrc281__lb" hidden role="dialog" aria-modal="true" aria-label="Mockup close-up">' +
        '<button type="button" class="mrc281__lbx" aria-label="Close close-up"><span aria-hidden="true">&#10005;</span></button>' +
        '<figure class="mrc281__lbfig"><img class="mrc281__lbimg" alt="" draggable="false"><figcaption class="mrc281__lbcap"></figcaption></figure>' +
      '</div>';
    document.body.appendChild(ov);
    win = ov.querySelector('.mrc281__win');
    xbtn = ov.querySelector('.mrc281__x');
    lb = ov.querySelector('.mrc281__lb');
    grid = ov.querySelector('.mrc281__grid');
    xbtn.addEventListener('click', function () { requestClose(); });
    ov.addEventListener('click', function (e) { if (e.target === ov) requestClose(); });
    ov.addEventListener('click', function (e) {
      var f = e.target.closest && e.target.closest('[data-mrc281-filter]');
      if (f) { setFilter(f.getAttribute('data-mrc281-filter')); return; }
      var z = e.target.closest && e.target.closest('[data-mrc281-zoom]');
      if (z) { openLb(Number(z.getAttribute('data-mrc281-zoom')), z); }
    });
    lb.addEventListener('click', function (e) {
      if (e.target === lb || (e.target.closest && e.target.closest('.mrc281__lbx'))) closeLb();
    });
  }

  function setFilter(k) {
    cat = k;
    ov.querySelectorAll('[data-mrc281-filter]').forEach(function (b) {
      var on = b.getAttribute('data-mrc281-filter') === k;
      b.setAttribute('aria-pressed', String(on));
      b.classList.toggle('is-on', on);
    });
    var shown = 0;
    grid.querySelectorAll('.mrc281__card').forEach(function (c) {
      var show = k === 'all' || c.getAttribute('data-mrc281-cat') === k;
      c.hidden = !show; if (show) shown++;
    });
    grid.setAttribute('data-mrc281-shown', String(shown));
  }

  // ---------- lightbox ----------
  function openLb(idx, from) {
    var it = ITEMS[idx]; if (!it) return;
    var img = lb.querySelector('.mrc281__lbimg');
    img.src = '/assets/merch281/' + it.i + '.webp';
    img.alt = it.t + ' mockup';
    lb.querySelector('.mrc281__lbcap').textContent = it.t + ' \u00b7 ' + it.p;
    lbOpener = from || null;
    lb.hidden = false;
    lbOpen = true;
    requestAnimationFrame(function () { lb.classList.add('is-open'); });
    setTimeout(function () { if (lbOpen) lb.querySelector('.mrc281__lbx').focus({ preventScroll: true }); }, 30);
  }
  function closeLb() {
    if (!lbOpen) return;
    lbOpen = false;
    lb.classList.remove('is-open');
    setTimeout(function () { if (!lbOpen) lb.hidden = true; }, 200);
    var o = lbOpener; lbOpener = null;
    if (o && o.isConnected) { try { o.focus({ preventScroll: true }); } catch (e) {} }
  }

  // ---------- open / close ----------
  function showOverlay() {
    build();
    if (isOpen) return;
    clearTimeout(closeT);
    closeLinks();
    opener = document.activeElement;
    ov.hidden = false;
    ov.scrollTop = 0; win.scrollTop = 0;
    setFilter('all');
    requestAnimationFrame(function () { requestAnimationFrame(function () { if (isOpen) ov.classList.add('is-open'); }); });
    isOpen = true;
    document.body.classList.add('mrc281-open');
    setTimeout(function () { if (isOpen) xbtn.focus({ preventScroll: true }); }, 60);
  }
  function hideOverlay() {
    if (lbOpen) closeLb();
    if (!isOpen) { restoreFooter(); return; }
    isOpen = false;
    ov.classList.remove('is-open');
    document.body.classList.remove('mrc281-open');
    guardRoster();
    closeT = setTimeout(function () { if (!isOpen) ov.hidden = true; }, 280);
    restoreFooter();
    setTimeout(restoreFooter, 120);
    setTimeout(restoreFooter, 450);
    var o = opener; opener = null;
    if (o && o.isConnected && o !== document.body) { try { o.focus({ preventScroll: true }); } catch (e) {} }
  }
  function restoreFooter() {
    document.querySelectorAll('footer.foot').forEach(function (f) {
      if (f.style.visibility === 'hidden') f.style.visibility = '';
      if (f.hasAttribute('inert') && !otherOverlayOpen()) f.removeAttribute('inert');
    });
  }
  function guardRoster() {
    var body = document.body;
    body.classList.add('mrc281-guard');
    var release = function () { body.classList.remove('mrc281-guard'); window.removeEventListener('pointermove', onMove, true); };
    var onMove = function (e) { if (e.pointerType === 'mouse' || !e.pointerType) release(); };
    window.removeEventListener('pointermove', onMove, true);
    window.addEventListener('pointermove', onMove, true);
    setTimeout(release, 4000);
  }
  function closeLinks() {
    if (!linksOpen()) return;
    var x = document.querySelector('.lnk277__x');
    if (x) x.click();
  }

  // Open MERCH from the footer button (or any in-page trigger).
  function openFromUi(from) {
    if (isOpen) return;
    if (otherOverlayOpen()) {
      // close Off Camera / VIP first (they close through history back), then show MERCH over the page underneath
      pendingUnder = lastNon || '#/';
      var done = false;
      var go = function () {
        if (done) return; done = true;
        window.removeEventListener('popstate', onPop, true);
        var under = pendingUnder; pendingUnder = null;
        // after Off Camera / VIP stepped back, the address is the route underneath them
        if (!isMerchHash() && !otherOverlayOpen()) under = location.hash;
        prevHash = under; deep = false;
        try { history.pushState({ mrc281: 1 }, '', base() + '#/merch'); } catch (e) {}
        pushed = true; merchEntry = true;
        showOverlay();
      };
      var onPop = function () { setTimeout(go, 80); };
      window.addEventListener('popstate', onPop, true);
      setTimeout(go, 900);
      history.back();
      return;
    }
    prevHash = isMerchHash() ? (prevHash || '#/') : (location.hash || '');
    deep = false;
    try { history.pushState({ mrc281: 1 }, '', base() + '#/merch'); } catch (e) { location.hash = '#/merch'; }
    pushed = true; merchEntry = true;
    showOverlay();
    if (from) opener = from;
  }

  function requestClose() {
    if (!isOpen) return;
    if (isMerchHash()) {
      // deep link (or an entry we could not rewrite): land on the route underneath without leaving the site
      try { history.replaceState(history.state, '', base() + (deep ? '#/' : (prevHash || ''))); } catch (e) {}
      pushed = false; merchEntry = false;
      closeForRoute();
      return;
    }
    if (pushed) {
      pushed = false;
      closingByBack = true;
      history.back(); // popstate -> closeForRoute
      setTimeout(function () {
        if (isOpen) { closingByBack = false; try { history.replaceState(history.state, '', base() + (prevHash || '')); } catch (e) {} closeForRoute(); }
      }, 700);
      return;
    }
    closeForRoute();
  }

  function closeForRoute() {
    pushed = false;
    hideOverlay();
  }

  // A #/merch entry arrived through the address bar / link / reload-less navigation.
  function absorbMerchEntry() {
    var under;
    if (isOpen && prevHash !== null) under = prevHash;
    else if (lastNon !== null) under = lastNon;
    else { under = '#/'; deep = true; }
    if (!isOpen) prevHash = under;
    // put the route underneath back into this history entry so the bundle never routes on #/merch
    // keep #/merch in the address bar while open; the bundle's own listeners were stopped above
    pushed = !deep; merchEntry = true;
    showOverlay();
    closeLinks();
  }

  // Rewrite the current #/merch entry (or a merch entry whose URL was changed by Links) back to the route underneath.
  function neutralizeEntry() {
    if (!merchEntry) return;
    merchEntry = false;
    try { history.replaceState(history.state, '', base() + (prevHash || '')); } catch (e) {}
  }

  function onNav(e) {
    if (isMerchHash() && rewriting) { e.stopImmediatePropagation(); return; }
    if (isMerchHash()) {
      e.stopImmediatePropagation();
      absorbMerchEntry();
      return;
    }
    var h = location.hash;
    var wasMerchEntry = merchEntry;
    merchEntry = false;
    if (isOpen) {
      // navigated elsewhere (Off camera, VIP, a character, Back): close MERCH, keep the new route
      closeForRoute();
      // if we moved forward onto a new entry, turn the #/merch entry behind it back into the route underneath,
      // so closing that window later does not land on #/merch and reopen MERCH
      if (wasMerchEntry && h !== (prevHash || '') && h !== '#/' + (prevHash || '').replace(/^#\/?/, '')) {
        var backTo = prevHash || '';
        setTimeout(function () {
          if (isOpen || location.hash !== h) return;
          rewriting = true;
          setTimeout(function () { rewriting = false; }, 600);
          try {
            history.back();
            setTimeout(function () {
              try { history.replaceState(history.state, '', base() + backTo); } catch (x) {}
              history.forward();
            }, 60);
          } catch (x) {}
        }, 0);
      }
    } else if (wasMerchEntry && !closingByBack) {
      // MERCH was closed without leaving its entry (e.g. Links opened on top): restore the route underneath
      merchEntry = true;
      neutralizeEntry();
    }
    lastNon = h;
  }
  window.addEventListener('hashchange', onNav, true);
  window.addEventListener('popstate', onNav, true);

  // Links / anchor clicks to #/merch
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    var href = a.getAttribute('href') || '';
    if (/^#\/merch\/?$/i.test(href)) { e.preventDefault(); openFromUi(a); return; }
    if (isOpen && a.target !== '_blank' && href.charAt(0) === '#' && !/^#\/merch/i.test(href)) {
      // in-site navigation while MERCH is open: close MERCH first (hashchange also handles it)
      setTimeout(function () { if (isOpen && !isMerchHash()) closeForRoute(); }, 0);
    }
  }, true);
  // Links window opening while MERCH is open
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.foot__links');
    if (b && isOpen) { closeForRoute(); neutralizeEntry(); }
  }, true);

  function focusables(root) {
    return [].slice.call(root.querySelectorAll('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])')).filter(function (el) { return el.getClientRects().length > 0 && !el.closest('[hidden]'); });
  }
  window.addEventListener('keydown', function (e) {
    if (!isOpen) return;
    if (e.key === 'Escape' || e.key === 'Esc') {
      e.preventDefault(); e.stopImmediatePropagation();
      if (lbOpen) { closeLb(); return; }
      requestClose();
      return;
    }
    if (e.key === 'Tab') {
      var root = lbOpen ? lb : win;
      var f = focusables(root); if (!f.length) return;
      var first = f[0], last = f[f.length - 1], a = document.activeElement;
      if (!root.contains(a)) { e.preventDefault(); first.focus(); return; }
      if (e.shiftKey && a === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus(); }
    }
  }, true);

  // ---------- footer button ----------
  function isSep(n) { return n && n.nodeType === 1 && n.tagName === 'SPAN' && (n.textContent || '').trim() === '\u00b7'; }
  function addFooter(foot) {
    if (!foot || foot.querySelector(':scope > .foot__merch')) return;
    var sep = document.createElement('span');
    sep.className = 'foot__merch-sep';
    sep.setAttribute('aria-hidden', 'true');
    sep.textContent = '\u00b7';
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'foot__merch';
    btn.setAttribute('aria-haspopup', 'dialog');
    btn.textContent = 'Merch';
    btn.addEventListener('click', function () { openFromUi(btn); });
    var links = foot.querySelector(':scope > .foot__links');
    if (links) {
      var sep2 = sep.cloneNode(true);
      foot.insertBefore(sep, links); foot.insertBefore(btn, links); foot.insertBefore(sep2, links);
    }
    else { foot.appendChild(sep); foot.appendChild(btn); }
  }
  function syncFooter() { document.querySelectorAll('footer.foot').forEach(addFooter); }
  var pend = false;
  function schedule() { if (pend) return; pend = true; setTimeout(function () { pend = false; syncFooter(); }, 40); }

  function start() {
    build();
    syncFooter();
    new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
    if (isMerchHash()) {
      deep = true; prevHash = '#/'; lastNon = '#/';
      try { history.replaceState(history.state, '', base() + '#/'); } catch (e) {}
      pushed = false;
      showOverlay();
    } else {
      lastNon = location.hash;
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
  window.addEventListener('load', schedule);

  window.__merch281api = { open: openFromUi, close: requestClose, isOpen: function () { return isOpen; }, prev: function () { return prevHash; } };
})();
