/* push267: Patty Lawless credits roll music stops whenever the credits window is closed.
   The Reel player (#bmap-credits, audio patty_end_title.mp3) stops its music only from the dialog's
   "close" event. If the dialog stops being open WITHOUT that event (e.g. its "open" attribute is
   removed, or it is closed by something that does not go through dialog.close()), the credits keep
   playing and the Reel keeps holding site audio (its play() wrapper pauses every other sound).
   This guard watches the dialog: when a credits dialog that was open is no longer open (closed,
   attribute removed, or detached), it fires the dialog's own "close" cleanup once, which runs the
   Reel's normal stop() (fade out, pause, rewind, release the held site audio / resume page music).
   Listeners are bound once; observers are attached only to credits dialogs that exist. Idle otherwise. */
(function () {
  'use strict';
  if (window.__push267) return;
  window.__push267 = true;
  var tracked = [];   /* dialogs seen */
  var wasOpen = (typeof WeakMap === 'function') ? new WeakMap() : null;
  var log = [];
  function note(s) { log.push([Math.round(performance.now()), s]); if (log.length > 30) log.shift(); }
  function isOpen(d) { return d.isConnected && d.hasAttribute('open'); }
  function audioOf(d) { return d.querySelector('audio[data-aud]'); }
  function check(d) {
    var open = isOpen(d);
    var prev = wasOpen ? wasOpen.get(d) : d.__p267was;
    if (wasOpen) wasOpen.set(d, open); else d.__p267was = open;
    if (prev && !open) {
      var a = audioOf(d);
      var playing = a && !a.paused;
      /* run the Reel's own close cleanup (idempotent if the real close event already ran) */
      try { d.dispatchEvent(new Event('close')); } catch (e) {}
      if (a && !a.paused) {
        /* belt and braces: stop immediately if the Reel cleanup did not take */
        setTimeout(function () { if (!isOpen(d) && !a.paused) { try { a.pause(); a.currentTime = 0; } catch (e) {} note('hard-stop'); } }, 900);
      }
      note('closed' + (playing ? ' while playing' : '') + (d.isConnected ? '' : ' (detached)'));
    }
  }
  function checkAll() { for (var i = tracked.length - 1; i >= 0; i--) { var d = tracked[i]; check(d); if (!d.isConnected) tracked.splice(i, 1); } }
  var attrObs = new MutationObserver(function (muts) { for (var i = 0; i < muts.length; i++) check(muts[i].target); });
  function scan() {
    var ds = document.querySelectorAll('dialog#bmap-credits');
    for (var i = 0; i < ds.length; i++) {
      var d = ds[i];
      if (tracked.indexOf(d) >= 0) continue;
      tracked.push(d);
      if (wasOpen) wasOpen.set(d, isOpen(d)); else d.__p267was = isOpen(d);
      attrObs.observe(d, { attributes: true, attributeFilter: ['open'] });
    }
    checkAll();
  }
  /* the native close event: remember state so the guard does not double-fire */
  document.addEventListener('close', function (e) {
    var d = e.target;
    if (d && d.id === 'bmap-credits') { if (wasOpen) wasOpen.set(d, false); else d.__p267was = false; }
  }, true);
  var queued = false;
  function schedule() { if (queued) return; queued = true; setTimeout(function () { queued = false; scan(); }, 0); }
  function start() {
    scan();
    new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true });
    window.addEventListener('hashchange', schedule);
    window.addEventListener('popstate', schedule);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true }); else start();
  window.__push267credits = function () {
    return { tracked: tracked.length, log: log.slice(-12),
      dialogs: [].map.call(document.querySelectorAll('dialog#bmap-credits'), function (d) { return { open: d.open, connected: d.isConnected }; }) };
  };
})();
