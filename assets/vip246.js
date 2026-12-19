/* push246 + MOJ-96 DRAFT: VIP window (#/vip). Replaces the parked Blerp footer link.
   Opens as a window on top of the current page, same pattern as the Off camera window (offcam243):
   dimmed/blurred backdrop, X button, Esc, backdrop / side tap, browser Back.
   Music: the bundle treats #/vip like #/offcam (bed fades down and pauses, same track fades back on close).
   v3 (Dec 17 2026, Mojo t1448u): 3-tier layout — Founders on top (10, chronological, largest tiles),
   then Mods (10 remaining human Mods, medium tiles), then VIPs (53 remaining VIPs, compact tiles).
   Founders who are also Mods or VIPs are placed once in Founders with their secondary role badged.
   7 likely-bot mod accounts are left out. Dank, Drkghosty and Pleepy keep their earlier site art and blurbs. */
(function () {
  'use strict';
  if (window.__vip246) return;
  window.__vip246 = true;

  var VIP = /^#\/vip\/?$/i;
  var BLERP = /^#\/blerp\/?$/i;
  var KEY = 'vip246';
  var overlay = null, win = null, xbtn = null, pushed = false, lastUnder = '#/';
  var inerted = [], opener = null, openerFromClick = null, wasOpen = false;

  var PEOPLE = {"founders":[{"rank":1,"login":"optimusbrown3","name":"OptimusBrown3","role":"Founder","alsoRole":"VIP","img":"/vip_avatars/optimusbrown3.webp"},{"rank":2,"login":"bsincs2k","name":"bSiNCs2k","role":"Founder","img":"/vip_avatars/bsincs2k.webp"},{"rank":3,"login":"fredo_nyc","name":"Fredo_NYC","role":"Founder","img":"/vip_avatars/fredo_nyc.webp"},{"rank":4,"login":"pleepy","name":"Pleepy","role":"Founder","alsoRole":"Mod","img":"/cod/pleepy.png","k":"Shoutout","line":"a.k.a. Dr. Respects A lot","feature":true},{"rank":5,"login":"pandaberr55","name":"PandaBerr55","role":"Founder","alsoRole":"VIP","img":"/vip_avatars/pandaberr55.webp"},{"rank":6,"login":"icedtcurtis","name":"IcedTCurtis","role":"Founder","alsoRole":"Mod","img":"/vip_avatars/icedtcurtis.webp"},{"rank":7,"login":"pali_mo","name":"Pali_Mo","role":"Founder","img":"/vip_avatars/pali_mo.webp"},{"rank":8,"login":"realistrozay","name":"realistRozay","role":"Founder","alsoRole":"Mod","img":"/vip_avatars/realistrozay.webp"},{"rank":9,"login":"bigjess3","name":"BigJess3","role":"Founder","alsoRole":"Mod","img":"/vip_avatars/bigjess3.webp"},{"rank":10,"login":"kviixen","name":"kviixen","role":"Founder","alsoRole":"VIP","img":"/vip_avatars/kviixen.webp"}],"mods":[{"login":"all_i_do_is_camp","name":"All_I_Do_Is_Camp","role":"Mod","img":"/vip_avatars/all_i_do_is_camp.webp"},{"login":"baked_ninjaa","name":"Baked_Ninjaa","role":"Mod","img":"/vip_avatars/baked_ninjaa.webp"},{"login":"bald_hairy_fish_","name":"bald_hairy_fish_","role":"Mod","img":"/vip_avatars/bald_hairy_fish_.webp"},{"login":"chareth111","name":"chareth111","role":"Mod","img":"/vip_avatars/chareth111.webp"},{"login":"degmin","name":"DEGMIN","role":"Mod","img":"/vip_avatars/degmin.webp"},{"login":"elemintslive","name":"EleMintsLive","role":"Mod","img":"/vip_avatars/elemintslive.webp"},{"login":"pettybish85","name":"pettybish85","role":"Mod","img":"/vip_avatars/pettybish85.webp"},{"login":"samurai_genetics","name":"Samurai_Genetics","role":"Mod","img":"/vip_avatars/samurai_genetics.webp"},{"login":"tiffaronipizza","name":"TiffaroniPizza","role":"Mod","img":"/vip_avatars/tiffaronipizza.webp"},{"login":"xcharmed3x","name":"xCharmed3x","role":"Mod","img":"/vip_avatars/xcharmed3x.webp"}],"vips":[{"login":"0zm4","name":"0zm4","role":"VIP","img":"/vip_avatars/0zm4.webp"},{"login":"2eager","name":"2Eager","role":"VIP","img":"/vip_avatars/2eager.webp"},{"login":"baenadian","name":"Baenadian","role":"VIP","img":"/vip_avatars/baenadian.webp"},{"login":"blackhat_013","name":"blackhat_013","role":"VIP","mono":true},{"login":"brookie_brook","name":"brookie_brook","role":"VIP","img":"/vip_avatars/brookie_brook.webp"},{"login":"brumfiel13","name":"brumfiel13","role":"VIP","img":"/vip_avatars/brumfiel13.webp"},{"login":"collieflowerx","name":"collieflowerx","role":"VIP","img":"/vip_avatars/collieflowerx.webp"},{"login":"cortizelic","name":"cortizelic","role":"VIP","img":"/vip_avatars/cortizelic.webp"},{"login":"cuppahotjoe","name":"CuppaHotJoe","role":"VIP","img":"/vip_avatars/cuppahotjoe.webp"},{"login":"drkghosty","name":"Drkghosty","role":"VIP","img":"/images/shoutouts/drkghosty_twitch.webp","k":"DJ Ghosty","feature":true},{"login":"dwarveneggofficial","name":"DwarvenEggOfficial","role":"VIP","img":"/vip_avatars/dwarveneggofficial.webp"},{"login":"dznts22","name":"DZNTS22","role":"VIP","img":"/vip_avatars/dznts22.webp"},{"login":"el_moxie","name":"el_moxie","role":"VIP","mono":true},{"login":"elfattch","name":"ElFattch","role":"VIP","img":"/vip_avatars/elfattch.webp"},{"login":"gahhhby","name":"GAHHHBY","role":"VIP","img":"/vip_avatars/gahhhby.webp"},{"login":"gorm","name":"GORM","role":"VIP","img":"/vip_avatars/gorm.webp"},{"login":"inspector_gg9","name":"Inspector_GG9","role":"VIP","img":"/vip_avatars/inspector_gg9.webp"},{"login":"itsmehab","name":"itsmehab","role":"VIP","img":"/vip_avatars/itsmehab.webp"},{"login":"j_doctor","name":"J_Doctor","role":"VIP","img":"/vip_avatars/j_doctor.webp"},{"login":"jonyjoe7","name":"JonyJoe7","role":"VIP","img":"/vip_avatars/jonyjoe7.webp"},{"login":"jrainier97","name":"JRainier97","role":"VIP","img":"/vip_avatars/jrainier97.webp"},{"login":"kaosqueenkqg","name":"KaosQueenKQG","role":"VIP","img":"/vip_avatars/kaosqueenkqg.webp"},{"login":"kaptain_kj","name":"Kaptain_KJ","role":"VIP","img":"/vip_avatars/kaptain_kj.webp"},{"login":"karansingh94","name":"karansingh94","role":"VIP","img":"/vip_avatars/karansingh94.webp"},{"login":"letzgetbizzy","name":"LeTzGeTBiZZY","role":"VIP","img":"/vip_avatars/letzgetbizzy.webp"},{"login":"mcritt91","name":"Mcritt91","role":"VIP","img":"/vip_avatars/mcritt91.webp"},{"login":"mrc0c0_","name":"MRC0C0_","role":"VIP","img":"/vip_avatars/mrc0c0_.webp"},{"login":"mrchimera95","name":"mrchimera95","role":"VIP","img":"/vip_avatars/mrchimera95.webp"},{"login":"musicbyalxndr","name":"MusicByALXNDR","role":"VIP","img":"/vip_avatars/musicbyalxndr.webp"},{"login":"noormqa","name":"noormqa","role":"VIP","img":"/vip_avatars/noormqa.webp"},{"login":"ogigibunny","name":"OGigiBunny","role":"VIP","img":"/vip_avatars/ogigibunny.webp"},{"login":"pink_umbrella","name":"Pink_Umbrella","role":"VIP","img":"/vip_avatars/pink_umbrella.webp"},{"login":"poffer021","name":"poffer021","role":"VIP","img":"/vip_avatars/poffer021.webp"},{"login":"prime_rib94","name":"prime_rib94","role":"VIP","img":"/vip_avatars/prime_rib94.webp"},{"login":"ptsg__","name":"ptsg__","role":"VIP","mono":true},{"login":"qfthe99","name":"QFthe99","role":"VIP","img":"/vip_avatars/qfthe99.webp"},{"login":"quinnkrincorrin","name":"quinnkrincorrin","role":"VIP","img":"/vip_avatars/quinnkrincorrin.webp"},{"login":"real_doe_gotti","name":"Real_Doe_Gotti","role":"VIP","img":"/vip_avatars/real_doe_gotti.webp"},{"login":"sbmadeit","name":"SBMADEIT","role":"VIP","img":"/vip_avatars/sbmadeit.webp"},{"login":"sgt_havoc91","name":"sgt_havoc91","role":"VIP","img":"/vip_avatars/sgt_havoc91.webp"},{"login":"sinatmidnight_","name":"SinAtMidnight_","role":"VIP","img":"/vip_avatars/sinatmidnight_.webp"},{"login":"smiileyyyyyyyyy","name":"smiileyyyyyyyyy","role":"VIP","img":"/vip_avatars/smiileyyyyyyyyy.webp"},{"login":"smokeyfromttv","name":"SmokeyFromTTV","role":"VIP","img":"/vip_avatars/smokeyfromttv.webp"},{"login":"southernmama761","name":"SouthernMama761","role":"VIP","img":"/vip_avatars/southernmama761.webp"},{"login":"steelpit","name":"steelpit","role":"VIP","img":"/vip_avatars/steelpit.webp"},{"login":"stickybeargaming","name":"StickyBearGaming","role":"VIP","img":"/vip_avatars/stickybeargaming.webp"},{"login":"thatsdankgaming","name":"ThatsDankGaming","role":"VIP","img":"/emotes/mojoma1MulletShake_112.gif","k":"Made for friends","line":"MulletShake: an emote Mojo made for ThatsDankGaming (Dank)","feature":true},{"login":"thebigcolbowski","name":"TheBigColbowski","role":"VIP","img":"/vip_avatars/thebigcolbowski.webp"},{"login":"thegeordiegriller","name":"TheGeordieGriller","role":"VIP","img":"/vip_avatars/thegeordiegriller.webp"},{"login":"xfurplex","name":"xFURPLEx","role":"VIP","img":"/vip_avatars/xfurplex.webp"},{"login":"xxchantellxx","name":"xxchantellxx","role":"VIP","img":"/vip_avatars/xxchantellxx.webp"},{"login":"yummybearxx","name":"YummyBearXX","role":"VIP","img":"/vip_avatars/yummybearxx.webp"},{"login":"zunnya","name":"Zunnya","role":"VIP","img":"/vip_avatars/zunnya.webp"}]};
  var FOUNDERS = PEOPLE.founders, MODS = PEOPLE.mods, VIPS = PEOPLE.vips;

  function isVip() { return VIP.test(location.hash); }
  function hs() { var s = history.state; return (s && typeof s === 'object') ? s : null; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  // Old Blerp links: land on the roster instead.
  function redirectBlerp() {
    if (!BLERP.test(location.hash)) return;
    try { history.replaceState(history.state, '', location.pathname + location.search + '#/'); } catch (e) { location.hash = '#/'; }
  }
  redirectBlerp();

  // Deep link #/vip: put the roster underneath so Back closes the window instead of leaving the site.
  if (isVip() && !(hs() && hs()[KEY])) {
    try {
      history.replaceState({ vip246under: 1 }, '', location.pathname + location.search + '#/');
      history.pushState({ vip246under: 1, vip246deep: 1 }, '', location.pathname + location.search + '#/vip');
      pushed = true;
    } catch (e) {}
  }

  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('a[href], button, [tabindex]');
    if (t && !(win && win.contains(t))) openerFromClick = t;
  }, true);

  function monoOf(name) {
    var s = String(name).replace(/[^A-Za-z0-9]/g, '');
    return (s.slice(0, 2) || '?').toUpperCase();
  }

  function stickerHtml(s, i) {
    var tilt = ((i % 2 ? 1 : -1) * (1.2 + (i % 3) * 0.6)).toFixed(1);
    var roleLabel = s.alsoRole ? (s.role + ' · ' + s.alsoRole) : s.role;
    var art = s.mono
      ? '<span class="vip246__art vip246__art--mono" aria-hidden="true"><b>' + esc(monoOf(s.name)) + '</b></span>'
      : '<span class="vip246__art"><img src="' + esc(s.img) + '" alt="" width="160" height="160" loading="lazy" decoding="async" draggable="false" /></span>';
    var inner = (s.rank ? '<span class="vip246__rank" aria-hidden="true">#' + esc(s.rank) + '</span>' : '') +
      art +
      '<span class="vip246__role vip246__role--' + s.role.toLowerCase() + '">' + esc(roleLabel) + '</span>' +
      (s.k ? '<span class="vip246__k">' + esc(s.k) + '</span>' : '') +
      '<b class="vip246__n">' + esc(s.name).replace(/_/g, '_<wbr>') + '</b>' +
      (s.line ? '<span class="vip246__l">' + esc(s.line) + '</span>' : '');
    return '<a class="vip246__sticker' + (s.feature ? ' is-feature' : '') + '" data-vip="' + esc(s.login) + '"' +
      ' href="https://www.twitch.tv/' + esc(s.login) + '" target="_blank" rel="noopener noreferrer"' +
      ' aria-label="' + esc(s.name) + ', ' + esc(roleLabel) + ', on Twitch (opens in a new tab)"' +
      ' style="--tilt:' + tilt + 'deg;--i:' + (i % 12) + '">' +
      '<span class="vip246__peel" aria-hidden="true"></span>' + inner + '</a>';
  }

  function sectionHtml(id, title, list, offset) {
    return '<section class="vip246__sec vip246__sec--' + id + '" aria-labelledby="vip246-' + id + '">' +
      '<h3 class="vip246__sh" id="vip246-' + id + '"><span>' + title + '</span><small>' + list.length + '</small></h3>' +
      '<div class="vip246__board vip246__board--' + id + '" aria-label="' + title + ' stickers">' +
      list.map(function (s, j) { return stickerHtml(s, j + offset); }).join('') + '</div></section>';
  }

  function build() {
    if (overlay) return true;
    var page = document.querySelector('.page');
    if (!page) return false;
    overlay = document.createElement('div');
    overlay.className = 'vip246';
    overlay.setAttribute('data-vip246-overlay', '');
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-labelledby', 'vip246-h');
    overlay.hidden = true;
    win = document.createElement('div');
    win.className = 'vip246__win';
    win.innerHTML =
      '<button type="button" class="vip246__x" aria-label="Close VIP"><span aria-hidden="true">&#10005;</span></button>' +
      '<div class="vip246__in">' +
      '<header class="vip246__head"><p class="vip246__eyebrow">MojoMagicTV</p><h2 class="vip246__h" id="vip246-h">VIP</h2>' +
      '<p class="vip246__sub">Shoutouts to the Founders, Mods, and VIPs who rocked with this channel.</p></header>' +
      sectionHtml('founders', 'Founders', FOUNDERS, 0) +
      sectionHtml('mods', 'Mods', MODS, FOUNDERS.length) +
      sectionHtml('vips', 'VIPs', VIPS, FOUNDERS.length + MODS.length) +
      '</div>';
    overlay.appendChild(win);
    page.appendChild(overlay);
    xbtn = win.querySelector('.vip246__x');
    xbtn.addEventListener('click', function () { requestClose(); });
    overlay.addEventListener('click', function (e) { if (e.target === overlay) requestClose(); });
    // in-site links inside the window (e.g. #/music/view) just navigate; the window closes with the hash change
    return true;
  }

  function requestClose() {
    if (!isVip()) return;
    if (history.length > 1) { pushed = false; history.back(); return; }
    location.replace(location.pathname + location.search + (lastUnder || '#/'));
  }

  function focusables() {
    var sel = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';
    return [].slice.call(win.querySelectorAll(sel)).filter(function (el) { return el.getClientRects().length > 0 || el === document.activeElement; });
  }

  function setInert(on) {
    if (on) {
      inerted = [];
      var page = overlay.parentElement;
      [].slice.call(page.children).forEach(function (el) {
        if (el === overlay || el.classList.contains('wipe')) return;
        if (!el.hasAttribute('inert')) { el.setAttribute('inert', ''); inerted.push(el); }
      });
    } else {
      inerted.forEach(function (el) { el.removeAttribute('inert'); });
      inerted = [];
    }
  }

  function sync() {
    if (!build()) return;
    var open = isVip();
    if (open === wasOpen) return;
    wasOpen = open;
    document.body.classList.toggle('vip246-open', open);
    if (open) document.body.classList.add('off-open');
    else if (!document.querySelector('.offpage.is-open')) document.body.classList.remove('off-open');
    if (open) {
      opener = (document.activeElement && document.activeElement !== document.body) ? document.activeElement : openerFromClick;
      overlay.hidden = false;
      overlay.scrollTop = 0; win.scrollTop = 0;
      setInert(true);
      requestAnimationFrame(function () { if (wasOpen) overlay.classList.add('is-open'); });
      setTimeout(function () { if (wasOpen && xbtn) xbtn.focus({ preventScroll: true }); }, 30);
    } else {
      overlay.classList.remove('is-open');
      setInert(false);
      var done = function () { if (!wasOpen) overlay.hidden = true; };
      setTimeout(done, 280);
      var o = opener; opener = null; openerFromClick = null;
      setTimeout(function () {
        if (wasOpen || !o || !o.isConnected) return;
        try { o.focus({ preventScroll: true }); } catch (e) {}
      }, 30);
    }
  }

  function onHash() {
    redirectBlerp();
    if (!isVip()) lastUnder = location.hash || '#/';
    setTimeout(sync, 0);
    setTimeout(sync, 60);
  }
  window.addEventListener('hashchange', onHash);
  window.addEventListener('popstate', function () { setTimeout(sync, 0); });

  window.addEventListener('keydown', function (e) {
    if (!wasOpen) return;
    if (e.key === 'Escape' || e.key === 'Esc') {
      var lb = document.querySelector('.myride__lb:not([hidden]), dialog[open], .mbb__lb:not([hidden]), .bgal__lb[open]');
      if (lb && !lb.hidden) return;
      e.preventDefault(); e.stopImmediatePropagation();
      requestClose();
      return;
    }
    if (e.key === 'Tab') {
      var f = focusables();
      if (!f.length) { e.preventDefault(); xbtn.focus(); return; }
      var first = f[0], last = f[f.length - 1], a = document.activeElement;
      if (!win.contains(a)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); return; }
      if (e.shiftKey && a === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus(); }
    }
  }, true);

  function start() {
    build();
    if (!isVip()) lastUnder = location.hash || '#/';
    sync();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
  window.addEventListener('load', function () { setTimeout(sync, 0); });
})();
