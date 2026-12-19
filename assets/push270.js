/* push270: Habibi & toy mobile swipe shield + Mature Audience (18+) footer notice + leaderboard PII hint */
(function () {
  'use strict';
  if (window.__push270Installed) return;
  window.__push270Installed = true;

  var MATURE_TEXT =
    'Mature Audience (18+): This site features gaming and roleplay content intended for viewers 18 and older, including strong language and mature humor. No explicit adult content is hosted here. Please do not enter real names or personal info in the trivia leaderboard.';
  var PII_TEXT = 'Display name only \u2014 no real names or personal info.';

  var TOY_SEL = [
    'canvas.hb-elastic',
    '.hb-elastic',
    '.jface',
    '.rck__world',
    '.detail [role="application"]',
    '.djh__platter',
    '.djh__deck',
    '.djh__xf',
    '.rr',
    '.br'
  ].join(', ');

  var FORM_SEL = 'form.btv__form, form.rr__save, form.br__save';
  var STOP_EVTS = ['touchstart', 'touchmove', 'touchend', 'touchcancel', 'pointerdown', 'pointermove'];

  function stopProp(e) {
    e.stopPropagation();
  }

  function shieldToys(root) {
    var scope = root || document;
    var els = scope.querySelectorAll(TOY_SEL);
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (el.dataset.p270Shield === '1') continue;
      el.dataset.p270Shield = '1';
      if (el.matches('canvas.hb-elastic, .hb-elastic')) {
        el.style.touchAction = 'none';
      }
      for (var j = 0; j < STOP_EVTS.length; j++) {
        el.addEventListener(STOP_EVTS[j], stopProp, { passive: true });
      }
    }
  }

  function injectMatureNotice() {
    var foot = document.querySelector('footer.foot');
    if (foot && foot.parentNode) {
      var existing = foot.parentNode.querySelector('.p270-mature[data-p270-loc="foot"]');
      if (!existing) {
        var p = document.createElement('p');
        p.className = 'p270-mature';
        p.setAttribute('data-p270-loc', 'foot');
        p.textContent = MATURE_TEXT;
        var credits = foot.parentNode.querySelector('.foot-credits');
        if (credits && credits.parentNode === foot.parentNode) {
          credits.insertAdjacentElement('afterend', p);
        } else {
          foot.insertAdjacentElement('afterend', p);
        }
      }
    }

    var detContent = document.querySelector('.detail.is-open .detail__content');
    if (detContent && !detContent.querySelector('.p270-mature[data-p270-loc="detail"]')) {
      var dp = document.createElement('p');
      dp.className = 'p270-mature';
      dp.setAttribute('data-p270-loc', 'detail');
      dp.textContent = MATURE_TEXT;
      detContent.appendChild(dp);
    }
  }

  function injectPiiHints() {
    var forms = document.querySelectorAll(FORM_SEL);
    for (var i = 0; i < forms.length; i++) {
      var form = forms[i];
      if (form.dataset.p270Pii === '1') continue;
      var inp = form.querySelector('input[name="name"], input[data-r="name"], input[type="text"]');
      if (!inp) continue;
      form.dataset.p270Pii = '1';
      var next = form.nextElementSibling;
      if (next && next.classList && next.classList.contains('p270-pii-hint')) continue;
      var hint = document.createElement('p');
      hint.className = 'p270-pii-hint';
      hint.setAttribute('data-p270-pii', '1');
      hint.textContent = PII_TEXT;
      form.insertAdjacentElement('afterend', hint);
    }
  }

  var rafPending = false;
  function scan() {
    rafPending = false;
    shieldToys(document);
    injectMatureNotice();
    injectPiiHints();
  }

  function scheduleScan() {
    if (rafPending) return;
    rafPending = true;
    requestAnimationFrame(scan);
  }

  function boot() {
    scan();
    var target = document.getElementById('app') || document.body;
    if (target && typeof MutationObserver !== 'undefined') {
      var obs = new MutationObserver(function (muts) {
        for (var i = 0; i < muts.length; i++) {
          if (muts[i].addedNodes && muts[i].addedNodes.length > 0) {
            scheduleScan();
            return;
          }
        }
      });
      obs.observe(target, { childList: true, subtree: true });
    }
    window.addEventListener('hashchange', scheduleScan, { passive: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();

