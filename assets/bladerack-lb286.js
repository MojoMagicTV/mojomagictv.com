/* bladerack-lb286 (Dec 19 2026): Blade Rack (Dr. Yoshi mini game) WORLD LEADERBOARD.
   Additive patch loaded from index.html. Does not modify the game module, the site bundle, push274.js or rush-lb285.js.
   - Start screen (.br__card[data-r="start"]): a WORLD LEADERBOARD panel with the global top scores
     (right side on wide stages, a compact strip under the button on narrow ones).
   - Round over (.br__card[data-r="end"]): the existing "Save your score" form also posts to the world board,
     shows the world rank, blocks a second submit of the same run, and a WORLD LEADERBOARD panel shows the
     global top scores (right side on wide stages, inline under the buttons on narrow ones).
     The existing "Display name only — no real names or personal info." hint (push270) stays the only copy.
   - The in-game Leaderboard card shows the world board too.
   - API unreachable: falls back to the local board / personal best on this device; no retry loop.
   API: https://mojo-trivia-api.mojomagictv.workers.dev/api/bladerack (GET list, POST {name, score, perfect, good, miss, bestCombo}). */
(function () {
  'use strict';
  if (window.__bladeRackLB286) return;
  window.__bladeRackLB286 = true;

  var API = 'https://mojo-trivia-api.mojomagictv.workers.dev/api/bladerack';
  var HINT = 'Display name only \u2014 no real names or personal info.';
  var LOCAL_KEY = 'mojo:bladerack:board';
  var BEST_KEY = 'mojo:bladerack:best';
  var PENDING_KEY = 'mojo:bladerack-world:pending';
  var TOP_START = 5, TOP_START_NARROW = 3, TOP_END = 5, TOP_LAYER = 10;
  var SIDE_MIN = 136; // px of free space beside the centred content needed for a side panel

  var state = { scores: null, online: null, fetchedAt: 0, inflight: null };
  var stats = { fetches: 0, posts: 0, scans: 0 };
  var runSeq = 0, submittedSeq = -1, busy = false, myEntry = null, lastResult = null;

  function fmt(n) { return Math.round(Number(n) || 0).toLocaleString('en-US'); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function visible(e) { return !!(e && !e.hidden && e.getClientRects().length); }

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
      if (e && typeof e.date === 'string') o.date = e.date;
      if (e && e.ts) o.ts = Number(e.ts) || 0;
      return o;
    }).sort(function (x, y) { return y.score - x.score || ((x.date || '') < (y.date || '') ? -1 : (x.date || '') > (y.date || '') ? 1 : (x.ts || 0) - (y.ts || 0)); });
  }
  function readLocal() {
    try { var a = JSON.parse(localStorage.getItem(LOCAL_KEY) || '[]'); return normList(a); } catch (e) { return []; }
  }
  function readBest() { try { return Math.max(0, Math.round(Number(localStorage.getItem(BEST_KEY)) || 0)); } catch (e) { return 0; } }

  function loadWorld(force) {
    if (!force && state.fetchedAt && Date.now() - state.fetchedAt < 15000) return Promise.resolve(state);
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

  function postWorld(entry) {
    stats.posts++;
    var body = { name: entry.name, score: entry.score };
    ['perfect', 'good', 'miss', 'bestCombo'].forEach(function (k) { if (typeof entry[k] === 'number') body[k] = entry[k]; });
    return fetchJson(API, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(body) }, 9000)
      .then(function (r) {
        if (r.ok && r.body) return { kind: 'saved', rank: r.body.rank || null, scores: normList(r.body.scores) };
        if (r.status === 429) return { kind: 'ratelimit', msg: 'Easy there. Wait a few seconds and tap Save again.' };
        if (r.status >= 400 && r.status < 500) return { kind: 'rejected', msg: (r.body && r.body.error) || 'Could not save your score.' };
        return { kind: 'offline' };
      }).catch(function () { return { kind: 'offline' }; });
  }

  /* offline submissions: kept on the device, retried once on the next page visit or when the browser comes back online */
  function readPending() { try { var a = JSON.parse(localStorage.getItem(PENDING_KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
  function writePending(a) { try { localStorage.setItem(PENDING_KEY, JSON.stringify(a.slice(-20))); } catch (e) {} }
  var flushing = false;
  function flushPending() {
    if (flushing) return Promise.resolve();
    flushing = true;
    var step = function () {
      var p = readPending();
      if (!p.length) return Promise.resolve();
      var next = p[0];
      return postWorld(next).then(function (r) {
        if (r.kind === 'saved' || r.kind === 'rejected') { p = readPending(); p.shift(); writePending(p); return step(); }
        // offline / rate limited: stop, try again on the next visit
      });
    };
    return step().catch(function () {}).then(function () { flushing = false; });
  }

  /* ---------- rendering ---------- */
  function listEl(list, n, me) {
    var ol = el('ol', 'bwlb__list');
    list.slice(0, n).forEach(function (e, i) {
      var li = el('li');
      if (i < 3) li.classList.add('is-top');
      if (me && me.name === e.name && me.score === e.score) li.classList.add('is-me');
      li.appendChild(el('span', 'bwlb__rk', String(i + 1)));
      li.appendChild(el('span', 'bwlb__nm', e.name));
      li.appendChild(el('span', 'bwlb__sc', fmt(e.score)));
      ol.appendChild(li);
    });
    return ol;
  }

  function fillBox(box, n, me) {
    var sig = JSON.stringify([state.online, state.scores, state.online === false ? [readLocal(), readBest()] : null, n, me || null]);
    if (box.__bwlbSig === sig) return;
    box.__bwlbSig = sig;
    box.textContent = '';
    var list, note;
    if (state.online && state.scores) {
      list = state.scores; note = 'Top ' + n + ' worldwide';
    } else if (state.online === false) {
      list = readLocal(); note = 'World board offline \u00b7 this device';
    } else {
      box.appendChild(el('p', 'bwlb__note', 'Loading\u2026')); return;
    }
    box.appendChild(el('p', 'bwlb__note', note));
    if (!list.length) {
      var best = state.online === false ? readBest() : 0;
      box.appendChild(el('p', 'bwlb__empty', state.online ? 'No world scores yet. Be the first!' : (best ? 'Personal best on this device: ' + fmt(best) : 'No scores on this device yet.')));
    } else box.appendChild(listEl(list, n, me));
  }

  function makePanel(kind, where) {
    var p = el('aside', 'bwlb bwlb--' + kind);
    p.setAttribute('data-bwlb', where);
    p.setAttribute('aria-label', 'Blade Rack world leaderboard');
    p.appendChild(el('p', 'bwlb__h', 'World Leaderboard'));
    p.appendChild(el('div', 'bwlb__body'));
    return p;
  }

  /* free space beside the centred block of children inside a card */
  function sideSpace(card, sels) {
    var cr = card.getBoundingClientRect(), left = Infinity, right = -Infinity;
    sels.forEach(function (s) {
      var e = card.querySelector(s); if (!e || e.hidden) return;
      var r = e.getBoundingClientRect(); if (!r.width) return;
      left = Math.min(left, r.left); right = Math.max(right, r.right);
    });
    if (!isFinite(left)) return { side: 0, cr: cr };
    return { side: Math.min(left - cr.left, cr.right - right), cr: cr, right: right };
  }

  /* ---------- start screen ---------- */
  function hideTopLine(card, hide) {
    var t = card.querySelector('.br__top');
    if (!t) return;
    if (hide && !t.hasAttribute('data-bwlb-hidden')) t.setAttribute('data-bwlb-hidden', '');
    if (!hide && t.hasAttribute('data-bwlb-hidden')) t.removeAttribute('data-bwlb-hidden');
  }
  function patchStart(card) {
    var br = card.closest('.br');
    var narrow = br && br.classList.contains('is-narrow');
    var cr = card.getBoundingClientRect();
    var how = card.querySelector('.br__how');
    var hr = how ? how.getBoundingClientRect() : null;
    var side = card.querySelector('.bwlb--side');
    var strip = card.querySelector('.bwlb--strip');
    if (!narrow && hr) {
      if (strip) strip.remove();
      hideTopLine(card, true); // the local one-line top score is replaced by the world panel
      if (!side) { side = makePanel('side', 'start'); card.appendChild(side); }
      var w = Math.min(176, Math.max(130, cr.width * 0.26));
      side.style.width = w + 'px';
      side.style.right = '8px';
      side.style.left = 'auto';
      side.style.transform = 'none';
      side.style.top = (hr.bottom - cr.top + 8) + 'px';
      side.style.maxHeight = Math.max(80, cr.bottom - hr.bottom - 16) + 'px';
      fillBox(side.querySelector('.bwlb__body'), TOP_START, null);
    } else {
      if (side) side.remove();
      // narrow: the panel replaces the one-line "Top score" text, so the start card keeps its layout
      hideTopLine(card, true);
      if (!strip) {
        strip = makePanel('strip', 'start');
        var top0 = card.querySelector('.br__top');
        if (top0 && top0.parentElement) top0.parentElement.insertBefore(strip, top0); else card.appendChild(strip);
      }
      fillBox(strip.querySelector('.bwlb__body'), TOP_START_NARROW, null);
    }
  }

  /* ---------- round over ---------- */
  function endCard() { return document.querySelector('.br .br__card[data-r="end"]'); }

  function relabel(end) {
    var lab = end.querySelector('form.br__save label');
    if (lab && lab.textContent !== 'Save to world leaderboard') lab.textContent = 'Save to world leaderboard';
  }

  function placeEndPanel(end) {
    var br = end.closest('.br');
    var narrow = br && br.classList.contains('is-narrow');
    var sp = sideSpace(end, ['.br__stats', '.br__save', '.br__saveRow', '.p270-pii-hint', '.br__row', '.br__big']);
    var useSide = !narrow && sp.side >= 124;
    var side = end.querySelector(':scope > .bwlb--side');
    var inline = end.querySelector(':scope > .bwlb--inline');
    if (useSide) {
      if (inline) inline.remove();
      if (!side) { side = makePanel('side', 'end'); end.appendChild(side); }
      var w = Math.min(180, sp.side - 12);
      side.style.width = w + 'px';
      side.style.right = '8px';
      side.style.top = '50%';
      fillBox(side.querySelector('.bwlb__body'), TOP_END, myEntry);
    } else {
      if (side) side.remove();
      if (!inline) {
        inline = makePanel('inline', 'end');
        end.appendChild(inline);
      }
      fillBox(inline.querySelector('.bwlb__body'), TOP_END, myEntry);
    }
  }

  /* ---------- in-game leaderboard card ---------- */
  function patchLbCard(lb) {
    var h = lb.querySelector('.br__lbh');
    if (h && h.textContent !== 'World Leaderboard') h.textContent = 'World Leaderboard';
    if (!lb.hasAttribute('data-bwlb')) { lb.setAttribute('data-bwlb', 'layer'); lb.setAttribute('aria-label', 'Blade Rack world leaderboard'); }
    var box = lb.querySelector('.bwlb__layer');
    if (!box) { box = el('div', 'bwlb__layer'); var ol = lb.querySelector('[data-r="lblist"]'); lb.insertBefore(box, ol); }
    ['[data-r="lblist"]', '[data-r="lbmsg"]', '[data-r="lbscope"]'].forEach(function (s) {
      var n = lb.querySelector(s); if (n && !n.hasAttribute('data-bwlb-hidden')) { n.setAttribute('data-bwlb-hidden', ''); }
    });
    var mr = lb.querySelector('[data-r="myrank"]');
    if (mr) {
      var txt = '';
      if (myEntry && state.online && state.scores) {
        var ix = state.scores.findIndex(function (e) { return e.name === myEntry.name && e.score === myEntry.score; });
        if (ix >= 0) txt = 'Your world rank: #' + (ix + 1);
      }
      if (mr.textContent !== txt) mr.textContent = txt;
    }
    fillBox(box, TOP_LAYER, myEntry);
  }

  /* ---------- submit ---------- */
  function setMsg(form, text, ok) {
    var m = form.querySelector('[data-r="savemsg"]');
    if (!m) return;
    m.textContent = text; m.hidden = false; m.classList.toggle('is-ok', !!ok);
  }
  function num(end, sel) { var e = end.querySelector(sel); return e ? Math.max(0, Math.round(Number((e.textContent || '').replace(/[^0-9]/g, '')) || 0)) : 0; }

  function onSubmit(e) {
    var form = e.target && e.target.closest ? e.target.closest('form.br__save') : null;
    if (!form) return;
    var end = form.closest('.br__card[data-r="end"]');
    if (!end) return;
    var inp = form.querySelector('input[data-r="name"]');
    var name = (inp && inp.value || '').replace(/\s+/g, ' ').trim();
    if (!name) return; // game shows "Enter a name."
    if (submittedSeq === runSeq) {
      e.preventDefault(); e.stopImmediatePropagation();
      setMsg(form, lastResult || 'This run is already on the world leaderboard.', true);
      return;
    }
    if (busy) { e.preventDefault(); e.stopImmediatePropagation(); return; }
    var seq = runSeq;
    var entry = { name: name.slice(0, 24), score: num(end, '[data-r="endscore"]'),
      perfect: num(end, '[data-r="sp"]'), good: num(end, '[data-r="sg"]'), miss: num(end, '[data-r="sm"]'), bestCombo: num(end, '[data-r="sc"]') };
    // let the game (and its local board) handle it first; if the game or the profanity guard rejects the name, the input never gets disabled
    setTimeout(function () {
      if (seq !== runSeq || !inp.disabled) return;
      busy = true; submittedSeq = seq;
      setMsg(form, 'Sending to the world leaderboard\u2026', false);
      postWorld(entry).then(function (r) {
        if (r.kind === 'saved') {
          state.scores = r.scores; state.online = true; state.fetchedAt = Date.now();
          myEntry = { name: entry.name, score: entry.score };
          lastResult = (r.rank ? 'World rank #' + r.rank + ' \u00b7 s' : 'S') + 'aved to world board as ' + entry.name + '.';
          setMsg(form, lastResult, true);
        } else if (r.kind === 'ratelimit' || r.kind === 'rejected') {
          submittedSeq = -1;
          var btn = form.querySelector('[data-r="submit"]');
          inp.disabled = false; if (btn) btn.disabled = false;
          setMsg(form, r.msg, false);
        } else {
          var p = readPending(); p.push(entry); writePending(p);
          myEntry = { name: entry.name, score: entry.score };
          state.online = false; state.fetchedAt = Date.now();
          lastResult = 'Offline: saved on this device, sent when the board is back.';
          setMsg(form, lastResult, false);
        }
        busy = false;
        schedule();
      });
    }, 0);
  }
  document.addEventListener('submit', onSubmit, false);

  document.addEventListener('bladerack:end', function () { runSeq++; myEntry = null; lastResult = null; schedule(); });

  /* ---------- scan ---------- */
  var queued = false;
  function scan() {
    queued = false; stats.scans++;
    var brs = document.querySelectorAll('.br');
    if (!brs.length) return;
    var anyOn = false;
    Array.prototype.forEach.call(brs, function (br) {
      var start = br.querySelector('.br__card[data-r="start"]');
      var end = br.querySelector('.br__card[data-r="end"]');
      var lb = br.querySelector('.br__card[data-r="lb"]');
      if (visible(start)) { anyOn = true; patchStart(start); }
      if (visible(end)) { anyOn = true; relabel(end); placeEndPanel(end); }
      if (visible(lb)) { anyOn = true; patchLbCard(lb); }
      br.querySelectorAll('[data-r="lbopen0"], [data-r="lbopen1"]').forEach(function (b) { if (b.textContent !== 'World leaderboard') b.textContent = 'World leaderboard'; });
    });
    if (anyOn && (!state.fetchedAt || (state.online && Date.now() - state.fetchedAt > 60000))) {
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

  window.__bladeRackLB286State = function () {
    return { online: state.online, scores: state.scores, runSeq: runSeq, submittedSeq: submittedSeq, pending: readPending().length, stats: stats,
      panels: document.querySelectorAll('[data-bwlb]').length, hint: HINT };
  };
})();
