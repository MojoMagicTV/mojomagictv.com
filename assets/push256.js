/* push256: MOJ-113 remove Robot completely & turn pad R button into Repeat; MOJ-112 dial square safety net */
(function () {
  if (window.__push256Init) return;
  window.__push256Init = true;

  var _capturingDur = false;
  var _lastDur = null;
  var _origStart = window.AudioBufferSourceNode && AudioBufferSourceNode.prototype.start;
  if (_origStart && !AudioBufferSourceNode.prototype.__p256Wrapped) {
    AudioBufferSourceNode.prototype.start = function () {
      if (_capturingDur && this.buffer && this.buffer.duration > 0) {
        _lastDur = this.buffer.duration;
      }
      return _origStart.apply(this, arguments);
    };
    AudioBufferSourceNode.prototype.__p256Wrapped = true;
  }

  var repeating = new Map();
  var counts = {};

  function firePad(pad) {
    if (!pad || !pad.isConnected) return null;
    _capturingDur = true;
    _lastDur = null;
    try {
      pad.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, cancelable: true, button: 0 }));
    } catch (e) {
      pad.dispatchEvent(new Event("pointerdown", { bubbles: true, cancelable: true }));
    }
    _capturingDur = false;
    return _lastDur;
  }

  function stopRepeat(padId) {
    var st = repeating.get(padId);
    if (!st) return;
    if (st.timer) clearTimeout(st.timer);
    repeating.delete(padId);
    if (st.btn && st.btn.isConnected) st.btn.setAttribute("aria-pressed", "false");
    if (st.pw && st.pw.isConnected) st.pw.classList.remove("is-repeat");
  }

  function stopAllRepeats() {
    Array.from(repeating.keys()).forEach(stopRepeat);
    document.querySelectorAll(".djh__pr[data-pad-repeat]").forEach(function (b) {
      b.setAttribute("aria-pressed", "false");
    });
    document.querySelectorAll(".djh__pw.is-repeat").forEach(function (w) {
      w.classList.remove("is-repeat");
    });
  }

  function scheduleNext(padId) {
    var st = repeating.get(padId);
    if (!st) return;
    if (!st.pad || !st.pad.isConnected) {
      stopRepeat(padId);
      return;
    }
    var dur = firePad(st.pad);
    st.count += 1;
    counts[padId] = (counts[padId] || 0) + 1;
    var delayMs = dur && dur > 0 ? Math.max(380, Math.round(dur * 1000) + 120) : 650;
    st.intervalMs = delayMs;
    st.timer = setTimeout(function () {
      if (repeating.has(padId)) scheduleNext(padId);
    }, delayMs);
  }

  function toggleRepeat(btn) {
    var padId = btn.getAttribute("data-pad-repeat");
    if (!padId) return;
    if (repeating.has(padId)) {
      stopRepeat(padId);
      return;
    }
    var pw = btn.closest(".djh__pw");
    var pad = pw ? pw.querySelector(".djh__pad[data-pad]") : null;
    if (!pad) return;
    btn.setAttribute("aria-pressed", "true");
    if (pw) pw.classList.add("is-repeat");
    repeating.set(padId, { timer: 0, btn: btn, pad: pad, pw: pw, count: 0, intervalMs: 650 });
    scheduleNext(padId);
  }

  function patchDialSquare(djh) {
    if (!djh) return;
    djh.querySelectorAll(".djh__dial").forEach(function (dial) {
      var bay = dial.closest(".djh__bay");
      if (!bay) return;
      var br = bay.getBoundingClientRect();
      var k = bay.querySelector(".djh__bay-k");
      var kh = k ? k.getBoundingClientRect().height + 4 : 0;
      var availW = Math.floor(br.width - 14);
      var availH = Math.floor(br.height - kh - 8);
      if (availW > 40 && availH > 40) {
        var side = Math.min(availW, availH);
        dial.style.setProperty("width", side + "px", "important");
        dial.style.setProperty("height", side + "px", "important");
      }
    });
  }

  function upgradeBooth(root) {
    var djhs = root && root.matches && root.matches(".djh")
      ? [root]
      : Array.from((root || document).querySelectorAll(".djh"));
    djhs.forEach(function (djh) {
      djh.querySelectorAll(".djh__voice, [data-voice]").forEach(function (el) {
        el.remove();
      });
      djh.classList.remove("is-robot");

      djh.querySelectorAll(".djh__help").forEach(function (h) {
        if (/robot/i.test(h.textContent || "")) {
          h.textContent = (h.textContent || "").replace(
            /Voice:\s*Original\s*\/\s*Robot[^·]*/gi,
            "R on a pad repeats that sound until toggled off or Stop "
          );
        }
      });

      djh.querySelectorAll(".djh__pw").forEach(function (pw) {
        pw.classList.remove("is-robot");
        var pad = pw.querySelector(".djh__pad[data-pad]");
        if (!pad) return;
        var padId = pad.getAttribute("data-pad");
        var padLabel = pad.getAttribute("aria-label") || pad.textContent.trim() || padId;
        var isLoop = pad.classList.contains("djh__pad--loop");
        var btn = pw.querySelector(".djh__pr");

        if (isLoop) {
          if (btn) btn.remove();
          return;
        }
        if (!btn) {
          btn = document.createElement("button");
          btn.type = "button";
          btn.className = "djh__pr";
          btn.textContent = "R";
          pw.appendChild(btn);
        }
        if (btn.hasAttribute("data-pad-voice")) btn.removeAttribute("data-pad-voice");
        if (btn.getAttribute("data-pad-repeat") !== padId) {
          btn.setAttribute("data-pad-repeat", padId);
        }
        var active = repeating.has(padId);
        btn.setAttribute("aria-pressed", active ? "true" : "false");
        btn.setAttribute("aria-label", "Repeat " + padLabel);
        btn.setAttribute("title", "Repeat this sound");
        pw.classList.toggle("is-repeat", active);
      });

      patchDialSquare(djh);
    });
  }

  document.addEventListener("click", function (e) {
    var repBtn = e.target && e.target.closest ? e.target.closest(".djh__pr[data-pad-repeat]") : null;
    if (repBtn) {
      e.preventDefault();
      e.stopPropagation();
      toggleRepeat(repBtn);
      return;
    }
    var playBtn = e.target && e.target.closest ? e.target.closest("[data-djg-play]") : null;
    if (playBtn) {
      var wasPlaying = playBtn.getAttribute("aria-pressed") === "true" || /stop/i.test(playBtn.textContent || "");
      if (wasPlaying) stopAllRepeats();
      return;
    }
    if (e.target && e.target.closest && e.target.closest("[data-stop], [data-djg-close], [data-djg-scrim]")) {
      stopAllRepeats();
    }
  }, true);

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") stopAllRepeats();
  }, true);

  window.addEventListener("hashchange", stopAllRepeats);
  window.addEventListener("resize", function () {
    document.querySelectorAll(".djh").forEach(patchDialSquare);
  });

  var mo = new MutationObserver(function () {
    upgradeBooth(document);
  });

  function start() {
    upgradeBooth(document);
    if (document.body) {
      mo.observe(document.body, { childList: true, subtree: true });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }

  window.__djRepeat256 = {
    active: function () { return Array.from(repeating.keys()); },
    counts: function () { return Object.assign({}, counts); },
    stopAll: stopAllRepeats
  };
})();
