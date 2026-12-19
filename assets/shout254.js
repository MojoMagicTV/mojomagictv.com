/* push254: smokeyfromttv shoutout card on the Almazrah Police page (#/almazrah/view). */
(function () {
  if (window.__mojoShout254) return;
  window.__mojoShout254 = true;
  var URL_ = 'https://www.twitch.tv/smokeyfromttv';
  function card() {
    var a = document.createElement('a');
    a.className = 'amx__shout254';
    a.href = URL_;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.setAttribute('aria-label', 'Shoutout to smokeyfromttv on Twitch (opens in a new tab)');
    a.innerHTML = '<img src="/brand/shout/smokey_missing_254.webp" width="1000" height="1500" alt="Missing poster: have you seen this man? 100 Bits reward for his return, last seen being a bot on his way down to Florida" loading="lazy" decoding="async" draggable="false" />' +
      '<span class="amx__shout254-txt"><span class="amx__shout254-k">Shoutout</span><span class="amx__shout254-t">smokeyfromttv</span>' +
      '<span class="amx__shout254-d">Have you seen this man? Last seen being a bot on his way down to Florida.</span>' +
      '<span class="amx__shout254-l">Watch on Twitch ↗</span></span>';
    return a;
  }
  function scan() {
    var amx = document.querySelectorAll('.detail.theme-almazrah .amx');
    for (var i = 0; i < amx.length; i++) {
      if (amx[i].querySelector(':scope > .amx__shout254')) continue;
      var duty = amx[i].querySelector(':scope > .amx__duty');
      var c = card();
      if (duty) duty.after(c); else amx[i].prepend(c);
    }
  }
  var q = false;
  new MutationObserver(function () { if (q) return; q = true; requestAnimationFrame(function () { q = false; scan(); }); })
    .observe(document.documentElement, { childList: true, subtree: true });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', scan); else scan();
})();
