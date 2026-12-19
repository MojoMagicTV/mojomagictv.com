// profanity_client.js - browser/client copy of the mojo-trivia-api leaderboard name filter.
// Load as an ES module:  import { isNameAllowed } from "./profanity_client.js";
// Or as a classic script: window.MojoProfanity.isNameAllowed(name)
// mojo-profanity: display-name profanity / slur filter for MojoMagicTV leaderboards.
// Zero dependencies, plain ES module. Same logic runs in the mojo-trivia-api Worker
// and (copied into profanity_client.js) in the browser.
//
// Usage:  import { isNameAllowed, containsProfanity } from "./profanity_client.js";
//         if (!isNameAllowed(name)) { /* show "Please choose a different display name." */ }

// --- Severe, unambiguous roots: matched as SUBSTRINGS of the collapsed text
// (spaces / punctuation removed), so "f*ck", "f.u.c.k", "fuuuuck", "xXfuckXx" are caught.
const SEVERE_SUB = [
  // profanity
  "fuck", "fuk", "fck", "phuck", "fcuk", "fvck", "motherf", "shit", "shyt", "bullsh", "bitch", "biatch", "cunt",
  "twat", "wank", "bollock", "jackass", "dumbass", "smartass", "fatass", "asshole", "arsehole", "badass", "kissmyass",
  // sexual / explicit
  "whore", "slut", "pussy", "penis", "vagin", "dildo", "blowjob", "handjob", "jerkoff", "jackoff", "cumshot",
  "creampie", "gangbang", "bondage", "hentai", "deepthroat", "bukkake", "fellatio", "cunniling", "masturbat",
  "orgasm", "horny", "porno", "incest", "bestial", "pedoph", "paedoph", "molest", "rapist",
  // slurs / hate / harassment
  "nigg", "nigr", "faggot", "fagot", "retard", "nazi", "hitler", "heilhitler", "whitepower", "whitepride",
  "killyourself", "killyoself", "beaner", "wetback", "towelhead", "raghead", "tranny", "shemale", "gook", "nonce",
];

// --- Short / ambiguous roots: matched only as WHOLE tokens (word boundaries), with
// optional plural / -ing / -er / -ed / -y endings, so Cass, Classy, Assistant,
// Scunthorpe, Titus, Hancock, Dickens, Cocktail, therapist stay allowed.
const AMBIG_TOK = [
  "ass", "arse", "dick", "dik", "dck", "cock", "cok", "fag", "kkk", "kys", "cum", "tit", "tittie", "rape",
  "sex", "sexy", "porn", "ho", "hoe", "hell", "damn", "crap", "piss", "suck", "anal", "anus", "boob", "nude",
  "milf", "slut", "prick", "twat", "wank", "turd", "douche", "skank", "thot", "simp", "bastard", "turds",
  "coon", "spic", "chink", "jap", "dyke", "paki", "homo", "pedo", "paedo", "jizz", "semen", "boner", "horni",
  "wtf", "stfu", "gtfo", "fml", "sob", "fuk", "fck", "fuc", "azz", "fcker", "fker", "fking", "pron",
];
// Leet-folded spellings that mean a short root (only after leet mapping).
const TOKEN_SUFFIX = /^(?:|s|es|z|y|ie|ies|er|ers|in|ing|ed|head|heads|face|faces|bag|wad|hole|holes)$/;

// Word-internal leet / symbol substitutions applied to the whole name.
const LEET = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", "$": "s", "!": "i", "+": "t", "|": "i" };
// Symbols that stand in for a letter only when glued to letters (f*ck, f#ck); otherwise they separate.
const STAR_SUB = { "*": "u", "#": "u" };

// Common look-alike letters from other scripts (Cyrillic / Greek) -> Latin.
const HOMOGLYPH = {
  "\u0430": "a", "\u0435": "e", "\u043e": "o", "\u0440": "p", "\u0441": "c", "\u0443": "y", "\u0445": "x", "\u0456": "i",
  "\u0458": "j", "\u0455": "s", "\u04bb": "h", "\u0501": "d", "\u051b": "q", "\u0261": "g",
  "\u03b1": "a", "\u03b5": "e", "\u03bf": "o", "\u03c1": "p", "\u03b9": "i", "\u03ba": "k", "\u03bd": "v", "\u03c4": "t", "\u03c5": "u",
};

// Innocent words that would otherwise trip a rule (checked on collapsed text).
const ALLOW_WORDS = ["scunthorpe", "penistone", "lightwater", "clitheroe", "assassin", "therapist", "therapy", "therapeutic", "cocktail", "peacock", "hancock", "dickens", "dickinson", "middlesex", "essex", "sussex", "cumbria", "cumberland", "shiitake", "titan", "titus", "title", "snigger", "molestown", "mishit"];

const AMBIG_SET = new Set(AMBIG_TOK);

function baseNormalize(raw) {
  let s = String(raw == null ? "" : raw).normalize("NFKD");
  s = s.replace(/\p{M}+/gu, "");                                  // combining diacritics
  s = s.replace(/[\p{C}\p{Z}\u00ad\u034f\u115f\u1160\u3164\uffa0\u2800]+/gu, (m) => (/^\s+$/.test(m) ? " " : "")); // zero-width / invisible / controls
  s = s.toLowerCase();
  s = Array.from(s).map((ch) => HOMOGLYPH[ch] || ch).join("");
  return s.normalize("NFKD").replace(/\p{M}+/gu, "");
}

function leetFold(s) {
  let out = "";
  const chars = Array.from(s);
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (LEET[ch]) { out += LEET[ch]; continue; }
    if (STAR_SUB[ch]) {
      const prev = chars[i - 1], next = chars[i + 1];
      const glued = prev && next && /[a-z0-9]/.test(prev) && /[a-z0-9]/.test(next);
      out += glued ? STAR_SUB[ch] : " ";
      continue;
    }
    out += ch;
  }
  return out;
}

const collapseRepeats = (s, keep) => s.replace(/(.)\1+/g, (m) => m[0].repeat(Math.min(keep, m.length)));

function tokensOf(s) { return s.split(/[^a-z]+/).filter(Boolean); }
function collapsedOf(s) { return s.replace(/[^a-z]/g, ""); }

const ALLOW_FORMS = [...new Set(ALLOW_WORDS.flatMap((w) => [w, collapseRepeats(w, 2), collapseRepeats(w, 1)]))].sort((a, b) => b.length - a.length);
function severeHit(collapsed) {
  if (!collapsed) return false;
  let c = collapsed;
  for (const w of ALLOW_FORMS) if (c.includes(w)) c = c.split(w).join("#");
  return SEVERE_SUB.some((w) => c.includes(w));
}

function tokenHit(tok) {
  if (AMBIG_SET.has(tok)) return true;
  // root + harmless-ish ending (asses, dicks, cocks, sucking, pissing, titties ...)
  for (const root of AMBIG_SET) {
    if (root.length >= 3 && tok.length > root.length && tok.startsWith(root) && TOKEN_SUFFIX.test(tok.slice(root.length))) return true;
  }
  return false;
}

// Single-letter runs like "f u c k" / "k.y.s": join consecutive 1-letter tokens.
function joinSingles(tokens) {
  const out = [];
  let run = "";
  for (const t of tokens) {
    if (t.length === 1) { run += t; continue; }
    if (run) out.push(run);
    run = "";
    out.push(t);
  }
  if (run) out.push(run);
  return out;
}

function checkVariant(s) {
  const tokens = tokensOf(s);
  const collapsed = collapsedOf(s);
  // repeated-letter variants: keep doubles (so "ass" stays "ass"), and squeeze fully ("fuuuuck" -> "fuck")
  const c2 = collapseRepeats(collapsed, 2);
  const c1 = collapseRepeats(collapsed, 1);
  if (severeHit(collapsed) || severeHit(c2) || severeHit(c1)) return true;
  const squeezedTokens = tokens.map((t) => collapseRepeats(t, 2));
  const fullTokens = tokens.map((t) => collapseRepeats(t, 1));
  if (tokens.some(tokenHit) || squeezedTokens.some(tokenHit)) return true;
  // fully squeezed tokens: only roots without double letters matter (e.g. "fuuuck" token -> "fuck" caught above)
  if (fullTokens.some((t) => AMBIG_SET.has(t) && !/(.)\1/.test(t))) return true;
  // spelled-out letters: "f u c k", "k y s", "f.u.c.k" already collapses; singles join handles mixed cases
  const joined = joinSingles(tokens);
  if (joined.length !== tokens.length) {
    if (joined.some(tokenHit) || joined.some((t) => severeHit(t))) return true;
    const jc = joined.join("");
    if (severeHit(collapseRepeats(jc, 1))) return true;
  }
  // whole collapsed name equals a short root, or short root spelled out with repeats
  if (AMBIG_SET.has(collapsed) || AMBIG_SET.has(c2) || AMBIG_SET.has(c1)) return true;
  return false;
}

/** Returns true if the display name contains profanity, slurs, or common evasions. */
function containsProfanity(raw) {
  const base = baseNormalize(raw);
  // Variant A: leetspeak mapped (sh1t -> shit). Variant B: leet digits/symbols dropped as separators (fu(k)
  // Variant C: raw letters only, digits treated as separators (so "b00b" -> also try "boob" via A).
  const a = leetFold(base);
  const b = base.replace(/[013457@$!+|*#]/g, " ");
  const d = base.replace(/\(/g, "c"); // fu(k
  if (checkVariant(a) || checkVariant(b) || checkVariant(leetFold(d))) return true;
  // Digits inside letters that are NOT leet (e.g. "fu2ck"): drop all digits
  const e = leetFold(base).replace(/[0-9]/g, "");
  if (checkVariant(e)) return true;
  // Mask characters (f**k, sh*t, b*tch, f#ck): also try deleting them and reading them as each vowel.
  if (/[*#]/.test(base) && /\p{L}/u.test(base)) {
    if (checkVariant(leetFold(base.replace(/[*#]/g, "")))) return true;
    const AZ = "abcdefghijklmnopqrstuvwxyz";
    const masks = (base.match(/[*#]/g) || []).length;
    if (masks <= 2) {
      // 1-2 masks: try every letter (a*s -> ass, d*ck -> dick)
      const first = base.replace(/[*#]/, "\u0001");
      for (const x of AZ) {
        const t = first.replace("\u0001", x);
        if (masks === 1) { if (checkVariant(leetFold(t))) return true; continue; }
        for (const y of AZ) if (checkVariant(leetFold(t.replace(/[*#]/, y)))) return true;
      }
    } else {
      for (const v of AZ) if (checkVariant(leetFold(base.replace(/[*#]/g, v)))) return true;
    }
  }
  return false;
}

/** Returns true if the display name is acceptable for the leaderboard. */
function isNameAllowed(raw) { return !containsProfanity(raw); }

const PROFANITY_BLOCK_MESSAGE = "Please choose a different display name.";

if (typeof globalThis !== "undefined") {
  globalThis.MojoProfanity = { containsProfanity, isNameAllowed, PROFANITY_BLOCK_MESSAGE };
}

/* push269 (MOJ-129): client-side profanity / slur filter on every leaderboard display-name form.
   Uses the exact mojo-profanity rules shared with the mojo-trivia-api Worker (profanity_client.js above).
   Covers Bojo + Dr. Yoshi trivia (form.btv__form), Restraining Order Rush (form.rr__save) and Blade Rack
   (form.br__save). A blocked name never reaches the submit handler, so no POST is sent; the inline
   message is "Please choose a different display name." Server 400 rejections are shown with the same text.
   Listeners are bound once on document in the capture phase; idle otherwise. */
(function () {
  'use strict';
  if (window.__push269pf) return;
  window.__push269pf = true;
  var P = window.MojoProfanity;
  var MSG = (P && P.PROFANITY_BLOCK_MESSAGE) || 'Please choose a different display name.';
  var FORM = 'form.btv__form, form.rr__save, form.br__save';
  var stats = { blocked: 0, passed: 0, server400: 0 };
  function errBox(form) {
    return form.querySelector('.btv__err, [data-r="savemsg"], .br__msg, .br__savemsg, [role="alert"]');
  }
  function inputOf(form) {
    return form.querySelector('input[name="name"], input[data-r="name"], input[type="text"]');
  }
  function show(form, text) {
    var box = errBox(form);
    if (!box) {
      box = document.createElement('p');
      box.className = 'p269__err';
      box.setAttribute('role', 'alert');
      form.appendChild(box);
    }
    box.hidden = false;
    box.textContent = text;
    box.classList.remove('is-ok');
    box.setAttribute('data-push269-blocked', '');
    var inp = inputOf(form);
    if (inp) { inp.setAttribute('aria-invalid', 'true'); try { inp.focus({ preventScroll: true }); } catch (e) {} }
  }
  function blocked(form) {
    var inp = inputOf(form);
    if (!inp || !P) return false;
    var v = inp.value;
    if (!v || !v.trim()) return false; // empty: let the form's own "type a name" message handle it
    return P.containsProfanity(v);
  }
  function stop(e, form) {
    e.preventDefault();
    e.stopPropagation();
    if (e.stopImmediatePropagation) e.stopImmediatePropagation();
    stats.blocked++;
    show(form, MSG);
  }
  document.addEventListener('submit', function (e) {
    var form = e.target && e.target.closest ? e.target.closest(FORM) : null;
    if (!form) return;
    if (blocked(form)) stop(e, form); else stats.passed++;
  }, true);
  // a save button that submits through a click handler rather than the submit event
  document.addEventListener('click', function (e) {
    var btn = e.target && e.target.closest ? e.target.closest('button[type="submit"], button:not([type])') : null;
    if (!btn) return;
    var form = btn.closest(FORM);
    if (!form) return;
    if (blocked(form)) stop(e, form);
  }, true);
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter') return;
    var inp = e.target;
    if (!inp || !inp.closest) return;
    var form = inp.closest(FORM);
    if (!form || inp.tagName !== 'INPUT') return;
    if (blocked(form)) stop(e, form);
  }, true);
  document.addEventListener('input', function (e) {
    var inp = e.target;
    if (!inp || !inp.closest) return;
    var form = inp.closest(FORM);
    if (!form) return;
    var box = errBox(form);
    if (box && box.hasAttribute('data-push269-blocked') && !blocked(form)) {
      box.removeAttribute('data-push269-blocked');
      inp.removeAttribute('aria-invalid');
      if (box.textContent === MSG) box.textContent = '';
    }
  }, true);

  /* server 400 (e.g. the Worker rejecting a name the client check missed): surface the message inline */
  var API = /(mojo-trivia-api\.mojomagictv\.workers\.dev\/api\/trivia\/|\/api\/trivia\/|\/api\/blade-rack|\/api\/restraining)/;
  function surface(url) {
    stats.server400++;
    setTimeout(function () {
      var forms = document.querySelectorAll(FORM);
      for (var i = 0; i < forms.length; i++) {
        var f = forms[i];
        if (f.offsetParent === null && getComputedStyle(f).display === 'none') continue;
        var box = errBox(f);
        if (box && /different (display )?name|friendly|another name/i.test(box.textContent || '')) { box.textContent = MSG; box.setAttribute('data-push269-blocked', ''); }
        else if (!box || !box.textContent) show(f, MSG);
      }
    }, 60);
  }
  try {
    var of = window.fetch;
    window.fetch = function (input, init) {
      var p = of.apply(this, arguments);
      try {
        var u = typeof input === 'string' ? input : (input && input.url) || String(input);
        var m = ((init && init.method) || (input && input.method) || 'GET').toUpperCase();
        if (m === 'POST' && API.test(u)) p.then(function (r) { if (r && r.status === 400) r.clone().json().then(function (b) { if (b && /name/i.test(String(b.error || ''))) surface(u); }, function () {}); }, function () {});
      } catch (e) {}
      return p;
    };
  } catch (e) {}
  window.__push269pfState = function () { return { blocked: stats.blocked, passed: stats.passed, server400: stats.server400, loaded: !!P }; };
})();
/* push269 (MOJ-129): Restraining Order Rush mobile viewport upkeep.
   On touch phones only, while the Rush window is open: after rotate / resize / visualViewport changes, nudge the game to
   re-measure (a resize event, which the game already listens to), reset page scroll offsets, and if iOS Safari left the
   page zoomed (visualViewport.scale != 1) briefly pin initial-scale=1 to restore 1x, then put the original meta back.
   Also tags <html> with p269-rr-open so mobile CSS can lock page scroll behind the game. Desktop: no-op. */
(function () {
  'use strict';
  if (window.__push269mob) return;
  window.__push269mob = true;
  var mq = function (q) { try { return matchMedia(q).matches; } catch (e) { return false; } };
  function phone() {
    if (!mq('(pointer: coarse)')) return false;
    var w = window.innerWidth, h = window.innerHeight;
    if (w >= 900 && h > 520) return false;
    return w < 900 || h <= 520;
  }
  var meta = document.querySelector('meta[name="viewport"]');
  var metaOrig = meta ? meta.getAttribute('content') : null;
  var timers = [], unpinT = 0;
  function rrOpen() { var w = document.querySelector('.rrwin'); return !!(w && !w.hidden && w.querySelector('.rr')); }
  function unzoom() {
    if (!meta || !window.visualViewport) return;
    if (Math.abs(visualViewport.scale - 1) < 0.02) return;
    var a = document.activeElement;
    if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return;
    meta.setAttribute('content', metaOrig.replace(/,?\s*(maximum-scale|initial-scale)=[^,]*/g, '') + ', initial-scale=1, maximum-scale=1');
    clearTimeout(unpinT);
    unpinT = setTimeout(function () { meta.setAttribute('content', metaOrig); }, 350);
  }
  function settle() {
    var open = rrOpen();
    document.documentElement.classList.toggle('p269-rr-open', open && phone());
    if (!open || !phone()) return;
    try { if (scrollX || scrollY) scrollTo(0, 0); } catch (e) {}
    unzoom();
    try { window.dispatchEvent(new Event('resize')); } catch (e) {}
  }
  function schedule() {
    timers.forEach(clearTimeout); timers = [];
    [0, 120, 350, 700].forEach(function (d) { timers.push(setTimeout(settle, d)); });
  }
  window.addEventListener('orientationchange', schedule);
  window.addEventListener('resize', function () { if (rrOpen() && phone()) { document.documentElement.classList.add('p269-rr-open'); } });
  if (window.visualViewport) window.visualViewport.addEventListener('resize', function () { if (rrOpen() && phone()) schedule(); });
  var mo = new MutationObserver(function () {
    var open = rrOpen() && phone();
    if (open !== document.documentElement.classList.contains('p269-rr-open')) document.documentElement.classList.toggle('p269-rr-open', open);
  });
  function start() { mo.observe(document.body, { childList: true, subtree: true }); }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start, { once: true });
  window.__push269mobState = function () { return { phone: phone(), rrOpen: rrOpen(), scale: window.visualViewport ? visualViewport.scale : null }; };
})();

