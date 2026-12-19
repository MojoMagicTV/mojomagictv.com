/* push266 (MOJ-125): P0 launch blockers.
   - Trivia: Bojo + Dr. Yoshi leaderboards (/api/trivia/bojo, /api/trivia/yoshi) go to the shared
     Cloudflare Worker + KV API https://mojo-trivia-api.mojomagictv.workers.dev (same contract as serve.py),
     so static hosting (GitHub Pages / mojomagictv.com) and the 5289 preview both get the live board.
     Adds the one-line privacy note under each trivia leaderboard.
   - Credits: adds the CC BY 4.0 lines for "Soaring" and "Happy Happy Game Show" (Kevin MacLeod) to the
     site's Music credits list when it is rendered.
   - Music: Soaring (audio/intro_select_soaring.mp3) replaces the old local intro/select track on Landing,
     Main Character Select and Off Camera; Happy Happy Game Show (audio/gameshows_happy.mp3) replaces the
     old local Game Shows track. The wiring itself is in the bundle / tile_audio255.js.
   Listeners are bound once; one MutationObserver adds the notes/credits when the UI appears. Idle otherwise. */
(function () {
  'use strict';
  if (window.__push266) return;
  window.__push266 = true;
  var API = 'https://mojo-trivia-api.mojomagictv.workers.dev';
  var TRIVIA = /^\/api\/trivia\/(bojo|yoshi)\/?$/;
  var log = [];

  /* ---------- trivia API reroute ---------- */
  function mapUrl(u) {
    try {
      var url = new URL(u, location.href);
      if (url.origin === location.origin && TRIVIA.test(url.pathname)) return API + url.pathname.replace(/\/$/, '') + url.search;
    } catch (e) {}
    return null;
  }
  try {
    var of = window.fetch;
    if (of) {
      window.fetch = function (input, init) {
        try {
          var u = typeof input === 'string' ? input : (input && input.url) ? input.url : String(input);
          var m = mapUrl(u);
          if (m) {
            log.push(m); if (log.length > 40) log.shift();
            if (typeof input === 'string' || (input && input.url && typeof Request !== 'undefined' && !(input instanceof Request))) input = m;
            else input = new Request(m, input);
          }
        } catch (e) {}
        return of.call(this, input, init);
      };
    }
  } catch (e) {}
  try {
    var oo = XMLHttpRequest.prototype.open;
    XMLHttpRequest.prototype.open = function (method, url) {
      var m = mapUrl(String(url));
      if (m) { arguments[1] = m; log.push(m); }
      return oo.apply(this, arguments);
    };
  } catch (e) {}

  /* ---------- UI additions ---------- */
  var NOTE = 'Submitted display names and scores are stored publicly on the leaderboard.';
  var CREDITS = [
    '\u201CSoaring\u201D by Kevin MacLeod (incompetech.com), licensed under Creative Commons: By Attribution 4.0, http://creativecommons.org/licenses/by/4.0/',
    '\u201CHappy Happy Game Show\u201D by Kevin MacLeod (incompetech.com), licensed under Creative Commons: By Attribution 4.0, http://creativecommons.org/licenses/by/4.0/'
  ];
  function addNotes() {
    var boards = document.querySelectorAll('.btv[data-trivia] .btv__board');
    for (var i = 0; i < boards.length; i++) {
      var b = boards[i];
      if (b.querySelector('.btv__privacy')) continue;
      var p = document.createElement('p');
      p.className = 'btv__privacy';
      p.setAttribute('data-push266-privacy', '');
      p.textContent = NOTE;
      p.style.cssText = 'margin:.55rem 0 0;font-size:.72rem;line-height:1.35;opacity:.72';
      b.appendChild(p);
    }
    var lists = document.querySelectorAll('.credits .credits__list');
    for (var j = 0; j < lists.length; j++) {
      var ul = lists[j];
      if (ul.querySelector('[data-push266-credit]')) continue;
      for (var k = 0; k < CREDITS.length; k++) {
        var li = document.createElement('li');
        li.setAttribute('data-push266-credit', '');
        li.textContent = CREDITS[k];
        ul.appendChild(li);
      }
    }
  }
  var queued = false;
  function schedule() { if (queued) return; queued = true; setTimeout(function () { queued = false; addNotes(); }, 0); }
  function start() {
    addNotes();
    new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
  }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start, { once: true });
  window.addEventListener('hashchange', schedule);

  window.__push266State = function () {
    return { api: API, rerouted: log.slice(-10), privacyNotes: document.querySelectorAll('[data-push266-privacy]').length,
      creditLines: document.querySelectorAll('[data-push266-credit]').length };
  };
})();
