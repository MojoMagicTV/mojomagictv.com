/* push249: RobRun painted background video montage (approved) */
(function () {
  var BASE = '/video/robrun_bg/';
  var nativeMM = null;
  try { var ifr = document.createElement('iframe'); ifr.style.display = 'none'; document.documentElement.appendChild(ifr); nativeMM = ifr.contentWindow.matchMedia.bind(ifr.contentWindow); } catch (e) { nativeMM = null; }
  function reducedMotion() { try { return nativeMM ? nativeMM('(prefers-reduced-motion: reduce)').matches : false; } catch (e) { return false; } }
  function saveData() { var c = navigator.connection; return !!(c && (c.saveData || /^(slow-2g|2g)$/i.test(c.effectiveType || ''))); }
  function phone() { return window.matchMedia('(max-width: 820px), (pointer: coarse)').matches; }

  function pick(v) {
    var size = phone() ? '854' : '1280';
    var list = [];
    if (v.canPlayType('video/mp4; codecs="av01.0.05M.08"')) list.push([BASE + 'robrun_bg_' + size + '.av1.mp4', 'video/mp4']);
    if (v.canPlayType('video/webm; codecs="vp9"')) list.push([BASE + 'robrun_bg_' + size + '.vp9.webm', 'video/webm']);
    list.push([BASE + 'robrun_bg_' + size + '.h264.mp4', 'video/mp4']);
    return { size: size, list: list };
  }

  var mounted = null;
  function mount(detail) {
    if (mounted === detail && detail.querySelector('.rrbg')) return;
    mounted = detail;
    var wrap = document.createElement('div');
    wrap.className = 'rrbg';
    wrap.setAttribute('aria-hidden', 'true');
    var size = phone() ? '854' : '1280';
    var still = reducedMotion() || saveData();
    wrap.style.backgroundImage = 'url(' + BASE + (still ? 'robrun_bg_still_reduced_motion.webp' : 'robrun_bg_poster_' + size + '.webp') + ')';
    detail.querySelector('.detail__bg') ? detail.querySelector('.detail__bg').after(wrap) : detail.prepend(wrap);
    if (still) { wrap.classList.add('rrbg--still'); return; }

    var v = document.createElement('video');
    v.className = 'rrbg__vid';
    v.muted = true; v.defaultMuted = true; v.loop = true; v.playsInline = true; v.autoplay = false;
    v.preload = 'none';
    v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.setAttribute('webkit-playsinline', '');
    v.setAttribute('disablepictureinpicture', ''); v.tabIndex = -1;
    v.poster = BASE + 'robrun_bg_poster_' + size + '.webp';
    wrap.appendChild(v);
    var shade = document.createElement('i'); shade.className = 'rrbg__shade'; wrap.appendChild(shade);

    var loaded = false, visible = false;
    function load() {
      if (loaded) return; loaded = true;
      var p = pick(v);
      p.list.forEach(function (s) { var el = document.createElement('source'); el.src = s[0]; el.type = s[1]; v.appendChild(el); });
      v.preload = 'auto';
      v.load();
    }
    function active() { return detail.classList.contains('theme-robrun') && !detail.hidden; }
    function sync() {
      if (active() && visible && document.visibilityState === 'visible' && loaded) {
        var pr = v.play(); if (pr && pr.catch) pr.catch(function () {});
      } else if (!v.paused) v.pause();
    }
    function start() {
      var go = function () { if (!active()) return; load(); sync(); };
      if ('requestIdleCallback' in window) requestIdleCallback(go, { timeout: 2500 }); else setTimeout(go, 1200);
    }
    if (document.readyState === 'complete') start();
    else window.addEventListener('load', start, { once: true });
    new IntersectionObserver(function (es) { visible = es.some(function (e) { return e.isIntersecting; }); sync(); }, { threshold: 0.01 }).observe(wrap);
    document.addEventListener('visibilitychange', sync);
    new MutationObserver(function () { if (active() && !loaded && document.readyState === 'complete') start(); sync(); }).observe(detail, { attributes: true, attributeFilter: ['class', 'hidden'] });
  }

  function scan() {
    var rrx = document.querySelector('.rrx');
    if (!rrx) return;
    var d = rrx.closest('section.detail') || rrx.closest('.detail');
    if (d) mount(d);
  }
  new MutationObserver(scan).observe(document.documentElement, { childList: true, subtree: true });
  scan();
})();
