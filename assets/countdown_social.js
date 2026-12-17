/* Countdown to Dec 19, 2026 6:00 PM EST, copied from the live coming-soon page; drives every [data-countdown] (page dock only; the TV screen card countdown was removed Dec 15 8:25 PM). */
  
  (function () {
    var roots = Array.prototype.slice.call(document.querySelectorAll('[data-countdown]'));
    if (!roots.length) return;
    var root = roots[0];
    var endMs = Date.parse(root.getAttribute('data-end'));
    if (!isFinite(endMs)) return;
    var parts = function (n) { return Array.prototype.slice.call(document.querySelectorAll('[data-countdown] [data-part="' + n + '"]')); };
    var setAll = function (els, v) { for (var i = 0; i < els.length; i++) els[i].textContent = v; };
    function pad(n) { return n < 10 ? '0' + n : String(n); }
    function tick() {
      var left = endMs - Date.now();
      if (left <= 0) {
        roots.forEach(function (r) { r.outerHTML = '<p class="countdown__live" role="status">Going live</p>'; });
        return;
      }
      var totalSec = Math.floor(left / 1000);
      var days = Math.floor(totalSec / 86400);
      var hours = Math.floor((totalSec % 86400) / 3600);
      var mins = Math.floor((totalSec % 3600) / 60);
      var secs = totalSec % 60;
      setAll(parts('days'), String(days));
      setAll(parts('hours'), pad(hours));
      setAll(parts('mins'), pad(mins));
      setAll(parts('secs'), pad(secs));
      setTimeout(tick, 1000);
    }
    tick();
  })();
  