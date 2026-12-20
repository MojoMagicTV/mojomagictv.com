/* rush-lb285 (Dec 19 2026): Restraining Order Rush WORLD LEADERBOARD.
   Additive patch loaded from index.html. Does not modify the game module, the site bundle or push274.js.
   - Launch screen: the right-hand "Leaderboard / local top 10" panel becomes the WORLD LEADERBOARD
     (top scores from the shared API). The local top 10 stays saved on the device.
   - Game over (.rr__layer[data-r="end"]): the existing "Save your score" form posts to the world board,
     with the hint "Display name only — no real names or personal info." and a WORLD LEADERBOARD panel
     (docked beside the card on wide windows, inline under the buttons on narrow ones).
   - The in-game Leaderboard layer shows the world board too.
   - API unreachable: falls back to the local board on this device.
   API: https://mojo-trivia-api.mojomagictv.workers.dev/api/rush (GET list, POST {name, score, time}). */
(function () {
  'use strict';
  if (window.__rushLB285) return;
  window.__rushLB285 = true;

  var API = 'https://mojo-trivia-api.mojomagictv.workers.dev/api/rush';
  var HINT = 'Display name only \u2014 no real names or personal info.';
  var LOCAL_KEY = 'mojo:restraining-order:board';
  var PENDING_KEY = 'mojo:rush-world:pending';
  var TOP_LAUNCH = 10, TOP_PANEL = 8, TOP_INLINE = 5;
  var WIDE_MIN = 150; // px of free space beside the end card needed to dock the panel

  var state = { scores: null, online: null, fetchedAt: 0, inflight: null };
  var stats = { fetches: 0, posts: 0, scans: 0 };

  function fmt(n) { return Math.round(Number(n) || 0).toLocaleString('en-US'); }
  function fmtTime(t) { return (Math.round(t * 10) / 10).toFixed(1) + ' s'; }

  function fetchJson(url, init, ms) {
    var ctl = typeof AbortController === 'function' ? new AbortController() : null;
    var opts = Object.assign({ cache: 'no-store', headers: { Accept: 'application/json' } }, init || {});
    if (ctl) opts.signal = ctl.signal;
    var tm = ctl ? setTimeout(function () { ctl.abort(); }, ms || 8000) : 0;
    return fetch(url, opts).then(function (r) {
      return r.json().catch(function () { return null; }).then(function (b) { return { ok: r.ok, status: r.status, body: b }; });
    }).finally(function () { if (tm) clearTimeout(tm); });
  }

  function normList(a) {
    return (Array.isArray(a) ? a : []).map(function (e) {
      var o = { name: String(e && e.name || 'Anon').slice(0, 24), score: Math.max(0, Math.round(Number(e && e.score) || 0)) };
      if (e && typeof e.time === 'number' && isFinite(e.time)) o.time = e.time;
      if (e && typeof e.date === 'string') o.date = e.date;
      if (e && e.ts) o.ts = Number(e.ts) || 0;
      return o;
    }).sort(function (x, y) { return y.score - x.score || ((x.date || '') < (y.date || '') ? -1 : (x.date || '') > (y.date || '') ? 1 : (x.ts || 0) - (y.ts || 0)); });
  }
  function readLocal() {
    try { var a = JSON.parse(localStorage.getItem(LOCAL_KEY) || '[]'); return normList(a); } catch (e) { return []; }
  }

  function loadWorld(force) {
    if (!force && state.scores && Date.now() - state.fetchedAt < 15000) return Promise.resolve(state);
    if (state.inflight) return state.inflight;
    stats.fetches++;
    state.inflight = fetchJson(API, null, 8000).then(function (r) {
      if (!r.ok || !r.body || !Array.isArray(r.body.scores)) throw new Error('bad');
      state.scores = normList(r.body.scores); state.online = true; state.fetchedAt = Date.now();
    }).catch(function () {
      state.online = false; state.scores = null; state.fetchedAt = Date.now();
    }).then(function () { state.inflight = null; return state; });
    return state.inflight;
  }

  /* pending offline submissions: kept on the device and retried on the next visit */
  function readPending() { try { var a = JSON.parse(localStorage.getItem(PENDING_KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
  function writePending(a) { try { localStorage.setItem(PENDING_KEY, JSON.stringify(a.slice(-20))); } catch (e) {} }
  function flushPending() {
    var p = readPending();
    if (!p.length) return Promise.resolve();
    var next = p.shift();
    return postWorld(next, true).then(function (r) {
      if (r.kind === 'saved' || r.kind === 'rejected') { writePending(p); return flushPending(); }
    });
  }

  function postWorld(entry, isRetry) {
    stats.posts++;
    var body = { name: entry.name, score: entry.score };
    if (typeof entry.time === 'number') body.time = entry.time;
    return fetchJson(API, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(body) }, 9000)
      .then(function (r) {
        if (r.ok && r.body) return { kind: 'saved', rank: r.body.rank || null, scores: normList(r.body.scores) };
        if (r.status === 429) return { kind: 'ratelimit', msg: 'Easy, partner. Wait a few seconds and tap Save again.' };
        if (r.status >= 400 && r.status < 500) return { kind: 'rejected', msg: (r.body && r.body.error) || 'Could not save your score.' };
        return { kind: 'offline' };
      }).catch(function () { return { kind: 'offline' }; });
  }

  /* ---------- rendering ---------- */
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  function listEl(list, n, me, cls) {
    var ol = el('ol', cls || 'rwlb__list');
    list.slice(0, n).forEach(function (e, i) {
      var li = el('li');
      if (me && me.name === e.name && me.score === e.score) li.className = 'is-me';
      li.appendChild(el('span', 'rwlb__rk', String(i + 1)));
      li.appendChild(el('span', 'rwlb__nm', e.name));
      if (typeof e.time === 'number') li.appendChild(el('span', 'rwlb__tm', fmtTime(e.time)));
      li.appendChild(el('span', 'rwlb__sc', fmt(e.score)));
      ol.appendChild(li);
    });
    return ol;
  }

  function fillBox(box, n, me) {
    var sig = JSON.stringify([state.online, state.scores, state.online === false ? readLocal() : null, n, me || null]);
    if (box.__rwlbSig === sig) return;
    box.__rwlbSig = sig;
    box.textContent = '';
    var list, note;
    if (state.online && state.scores) {
      list = state.scores; note = 'Top ' + n + ' worldwide \u00b7 highest score';
    } else if (state.online === false) {
      list = readLocal(); note = 'World board offline \u00b7 showing this device';
    } else {
      box.appendChild(el('p', 'rwlb__note', 'Loading\u2026')); return;
    }
    box.appendChild(el('p', 'rwlb__note', note));
    if (!list.length) box.appendChild(el('p', 'rwlb__empty', state.online ? 'No world scores yet. Be the first!' : 'No scores yet. Be the first.'));
    else box.appendChild(listEl(list, n, me));
  }

  /* ---------- launch screen panel ---------- */
  function patchLaunch(aside) {
    if (!aside.hasAttribute('data-rwlb')) {
      aside.setAttribute('data-rwlb', 'launch');
      aside.setAttribute('aria-label', 'Restraining Order Rush world leaderboard');
      var h = aside.querySelector('.rrl__lbh');
      if (h) { h.textContent = 'World Leaderboard'; }
    }
    var box = aside.querySelector('.rwlb__launch');
    if (!box) {
      box = el('div', 'rwlb__launch');
      var h2 = aside.querySelector('.rrl__lbh');
      if (h2 && h2.nextSibling) aside.insertBefore(box, h2.nextSibling); else aside.appendChild(box);
    }
    // hide the host's local list (kept in the DOM and in storage, just not shown)
    Array.prototype.forEach.call(aside.children, function (c) {
      if (c !== box && !c.classList.contains('rrl__lbh') && !c.hasAttribute('data-rwlb-hidden')) {
        c.setAttribute('data-rwlb-hidden', ''); c.style.display = 'none';
      }
    });
    fillBox(box, TOP_LAUNCH, null);
  }

  /* ---------- game over ---------- */
  var runSeq = 0;           // increments on every finished run
  var submittedSeq = -1;    // run already submitted
  var busy = false;
  var myEntry = null;

  function endLayer() { return document.querySelector('.rr .rr__layer[data-r="end"]'); }
  function visible(e) { return !!(e && !e.hidden && e.getClientRects().length); }

  function parseScore(end) {
    var t = (end.querySelector('[data-r="endscore"]') || {}).textContent || '';
    return Math.max(0, Math.round(Number(t.replace(/[^0-9]/g, '')) || 0));
  }
  function parseTime(end) {
    var t = (end.querySelector('[data-r="breakdown"]') || {}).textContent || '';
    var m = /Time\s+([0-9]+(?:\.[0-9]+)?)\s*s/.exec(t);
    return m ? Number(m[1]) : undefined;
  }

  function ensureHint(form) {
    if (!form || form.querySelector('.rwlb__hint')) return;
    var lab = form.querySelector('label');
    if (lab && lab.textContent !== 'Save to world leaderboard') lab.textContent = 'Save to world leaderboard';
    var hint = el('p', 'rwlb__hint', HINT);
    hint.id = 'rwlb-hint';
    var inp = form.querySelector('input[data-r="name"]');
    if (inp) { inp.setAttribute('placeholder', 'Display name'); inp.setAttribute('aria-describedby', 'rwlb-hint'); }
    var msg = form.querySelector('[data-r="savemsg"]');
    form.insertBefore(hint, msg || null);
  }

  function makePanel(kind) {
    var p = el('aside', 'rwlb rwlb--' + kind);
    p.setAttribute('data-rwlb', kind);
    p.setAttribute('aria-label', 'Restraining Order Rush world leaderboard');
    p.appendChild(el('p', 'rwlb__h', 'World Leaderboard'));
    p.appendChild(el('div', 'rwlb__body'));
    return p;
  }

  function placeEndPanel(end) {
    var stage = end.parentElement; // .rr__stage
    if (!stage) return null;
    var dock = stage.querySelector(':scope > .rwlb--dock');
    var inline = end.querySelector(':scope > .rwlb--inline');
    var sr = stage.getBoundingClientRect(), er = end.getBoundingClientRect();
    var side = Math.max(sr.right - er.right, er.left - sr.left);
    var wide = side >= WIDE_MIN && sr.width >= 700;
    if (wide) {
      if (inline) inline.remove();
      if (!dock) { dock = makePanel('dock'); stage.appendChild(dock); }
      var onRight = (sr.right - er.right) >= (er.left - sr.left);
      var w = Math.min(250, side - 16);
      dock.style.width = w + 'px';
      if (onRight) { dock.style.left = (er.right - sr.left + 8) + 'px'; }
      else { dock.style.left = (er.left - sr.left - 8 - w) + 'px'; }
      dock.style.top = Math.max(4, er.top - sr.top) + 'px';
      dock.style.maxHeight = Math.max(120, Math.min(er.height, sr.bottom - er.top - 4)) + 'px';
      fillBox(dock.querySelector('.rwlb__body'), TOP_PANEL, myEntry);
      return dock;
    }
    if (dock) dock.remove();
    if (!inline) {
      inline = makePanel('inline');
      var row = end.querySelector('.rr__row');
      if (row && row.parentElement === end) end.insertBefore(inline, row.nextSibling); else end.appendChild(inline);
    }
    fillBox(inline.querySelector('.rwlb__body'), TOP_INLINE, myEntry);
    return inline;
  }

  function removeEndPanels() {
    document.querySelectorAll('.rwlb--dock, .rwlb--inline').forEach(function (p) { p.remove(); });
  }

  /* ---------- in-game leaderboard layer ---------- */
  function patchLbLayer(lb) {
    var h = lb.querySelector('.rr__lbh');
    if (h && h.textContent !== 'World Leaderboard') h.textContent = 'World Leaderboard';
    if (!lb.hasAttribute('data-rwlb')) { lb.setAttribute('data-rwlb', 'layer'); lb.setAttribute('aria-label', 'Restraining Order Rush world leaderboard'); }
    var box = lb.querySelector('.rwlb__layer');
    if (!box) { box = el('div', 'rwlb__layer'); var ol = lb.querySelector('[data-r="lblist"]'); lb.insertBefore(box, ol); }
    ['[data-r="lblist"]', '[data-r="lbmsg"]', '[data-r="lbscope"]'].forEach(function (s) {
      var n = lb.querySelector(s); if (n && !n.hasAttribute('data-rwlb-hidden')) { n.setAttribute('data-rwlb-hidden', ''); n.style.display = 'none'; }
    });
    fillBox(box, 10, myEntry);
    if (!lb.querySelector('.rwlb__hint')) { var hint = el('p', 'rwlb__hint', HINT); lb.insertBefore(hint, lb.querySelector('.rr__row')); }
  }

  /* ---------- submit ---------- */
  function setMsg(form, text, ok) {
    var m = form.querySelector('[data-r="savemsg"]');
    if (!m) return;
    m.textContent = text; m.hidden = false; m.classList.toggle('is-ok', !!ok);
  }

  function onSubmit(e) {
    var form = e.target && e.target.closest ? e.target.closest('form.rr__save') : null;
    if (!form) return;
    var end = form.closest('.rr__layer[data-r="end"]');
    if (!end) return;
    var inp = form.querySelector('input[data-r="name"]');
    var name = (inp && inp.value || '').replace(/\s+/g, ' ').trim();
    if (!name) return; // game shows "Enter a name."
    var score = parseScore(end);
    if (score < 1) return;
    if (submittedSeq === runSeq) { e.preventDefault(); e.stopImmediatePropagation(); setMsg(form, 'This run is already on the world leaderboard.', true); return; }
    if (busy) { e.preventDefault(); e.stopImmediatePropagation(); return; }
    // let the game (and the local board) handle it first; if the game rejects the name it never disables the input
    var seq = runSeq, time = parseTime(end);
    setTimeout(function () {
      if (seq !== runSeq || !inp.disabled) return; // rejected locally (profanity / empty)
      busy = true; submittedSeq = seq;
      var btn = form.querySelector('[data-r="submit"]');
      setMsg(form, 'Sending to the world leaderboard\u2026', false);
      var entry = { name: name.slice(0, 24), score: score };
      if (typeof time === 'number') entry.time = time;
      postWorld(entry).then(function (r) {
        if (r.kind === 'saved') {
          state.scores = r.scores; state.online = true; state.fetchedAt = Date.now();
          myEntry = { name: entry.name, score: entry.score };
          setMsg(form, 'Saved to the world leaderboard as ' + entry.name + (r.rank ? '. World rank #' + r.rank : '') + '.', true);
        } else if (r.kind === 'ratelimit' || r.kind === 'rejected') {
          submittedSeq = -1; // allow another try (e.g. different name)
          if (r.kind === 'ratelimit') { inp.disabled = false; if (btn) btn.disabled = false; }
          setMsg(form, r.msg, false);
        } else {
          var p = readPending(); p.push(entry); writePending(p);
          myEntry = { name: entry.name, score: entry.score };
          setMsg(form, 'World leaderboard offline. Saved on this device; it will be sent when the board is back.', false);
        }
        busy = false;
        schedule();
      });
    }, 0);
  }
  document.addEventListener('submit', onSubmit, false);

  document.addEventListener('restraining-order:end', function () { runSeq++; myEntry = null; schedule(); });

  /* ---------- scan ---------- */
  var queued = false;
  function scan() {
    queued = false; stats.scans++;
    var asides = document.querySelectorAll('.rrwin .rrl__lb');
    var need = asides.length > 0;
    Array.prototype.forEach.call(asides, function (a) { if (!a.hasAttribute('data-rwlb')) need = true; });
    var end = endLayer();
    var endOn = visible(end);
    var lb = document.querySelector('.rr .rr__layer[data-r="lb"]');
    var lbOn = visible(lb);
    if (asides.length) Array.prototype.forEach.call(asides, patchLaunch);
    document.querySelectorAll('[data-r="lbopen0"], [data-r="lbopen1"]').forEach(function (b) { if (b.textContent !== 'World leaderboard') b.textContent = 'World leaderboard'; });
    if (endOn) { ensureHint(end.querySelector('form.rr__save')); placeEndPanel(end); }
    else if (document.querySelector('.rwlb--dock, .rwlb--inline')) removeEndPanels();
    if (lbOn) patchLbLayer(lb);
    if ((asides.length || endOn || lbOn) && (!state.fetchedAt || Date.now() - state.fetchedAt > 15000)) {
      loadWorld(false).then(function () { schedule(); });
    }
  }
  function schedule() { if (queued) return; queued = true; setTimeout(scan, 30); }

  function start() {
    new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'class'] });
    window.addEventListener('resize', schedule);
    window.addEventListener('online', function () { flushPending().then(function () { return loadWorld(true); }).then(schedule); });
    flushPending();
    schedule();
  }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start, { once: true });

  window.__rushLB285State = function () {
    return { online: state.online, scores: state.scores, runSeq: runSeq, submittedSeq: submittedSeq, pending: readPending().length, stats: stats,
      panels: document.querySelectorAll('[data-rwlb]').length };
  };
})();
