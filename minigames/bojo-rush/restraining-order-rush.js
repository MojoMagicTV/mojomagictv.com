/* Restraining Order Rush v0.3.6: Bojo's side-scrolling platformer with random streets (Bojo page, mojomagictv.com).
 * Self-contained ES module: DOM + CSS + canvas, original pixel art drawn in code. No dependencies, no image files.
 *   import { mount, unmount } from './restraining-order-rush.js';
 *   const h = mount(el, opts?);   // draws the tap-to-play card only; nothing runs until the player taps
 *   unmount(el?);                 // or h.unmount(); full cleanup (RAF, timers, listeners, audio, DOM, <style>)
 * opts: { autostart?, audio?: { isSoundOn(), getEffectiveSfxVolume() | getUserVolume() }, assetBase?, bestKey?, seed?,
 *         leaderboard?: { fetchTop, submit }, listNames?, onEnd?(result), showSeedHint?, touchControls?: 'auto' | 'always' | 'never',
 *         onRunStart?(), onRunEnd?({ score, reason }) }   // v0.3.2: reason 'complete' | 'busted' | 'unmount'
 * v0.3.2: looping in-game music (assets/music.ogg|.mp3, original, lazy-loaded on the first run) through the same master gain as the SFX.
 * assetBase: the folder that CONTAINS assets/ (sounds load from <assetBase>assets/). Default: the module's own folder.
 * Sound only ever starts from a player tap. */

export const VERSION = '0.3.10';
export const LB_NAMESPACE = 'restraining-order';

/* ---------- Bojo's list: ONE editable array (restraining-order ring people). ---------- */
export const LIST_NAMES = [
  { name: 'Patty Lawless', color: '#8e3b4f', look: 'bonnet' },
  { name: 'Vex Hardbone', color: '#3f5d7a', look: 'tall' },
  { name: 'Z', color: '#6b5a4a', look: 'z' }, // v0.3.5: Z, a Dirty Girls founder, also holds a restraining order against Bojo
];
const NAMELESS_RING = { name: '', color: '#5a5248', look: 'plain', nameless: true };
const MAX_AMMO = 3, START_AMMO = 1, MAX_HEARTS = 3;
const SHOT_RADIUS = 260, STUN_TIME = 2.6;

const STREETS = 5;
const BEST_KEY = 'mojo:restraining-order:best';
const NAME_MAX = 16, NAME_KEY = 'mojo:restraining-order:name', LB_KEY = 'mojo:restraining-order:board';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const fmtScore = (n) => Math.round(n).toLocaleString('en-US');
const fmtTime = (s) => s.toFixed(1) + ' s';

/* ---------- scoring: higher is better ---------- */
const PAR = 118;           // s: time bonus = max(0, PAR - run time) * 30
const TIME_K = 30;
const PICKUP_PTS = 150;    // per taco / berry water
const HEART_PTS = 300;     // per heart left at the end
const CLEAN_PTS = 300;     // per street delivered with no strike
const COMPLETE_PTS = 1000; // delivered all 3 streets
const BUSTED_STREET_PTS = 300; // per street delivered if the run ends at 3 strikes
const RANKS = [[4200, 'Bojo runs everything!'], [3200, 'Excellent customer service'], [2000, 'Kept his distance'], [0, 'Bojo always comes back.']];
const rankOf = (s, busted) => (busted ? 'Bojo always comes back.' : RANKS.find(([m]) => s >= m)[1]);

/* ---------- physics (world units, y grows downward) ---------- */
const VH = 450;                 // view height in world units
const GROUND = 318;             // ground surface y (room below for the on-screen buttons)
const GRAV = 2200, FALL_G = 1.2; // gravity up / down
const JUMP_V = 840, CUT_V = 330; // full jump ~160 high; released early cuts to ~25 min
const RUN = 250, ACC_G = 2600, ACC_A = 1700, DEC = 3200;
let rideRun = RUN, rideJump = JUMP_V; // v0.3.5: set per street (riding Shelly on the bonus street)
const BW = 24, BH = 46;          // Bojo hitbox
const COYOTE = 0.12, BUFFER = 0.15;
const IMMUNE = 1.4;
const JUMP_H = (JUMP_V * JUMP_V) / (2 * GRAV); // ~160
// horizontal distance a full jump covers while rising h (or landing h lower): conservative (uses 90%)
function jumpReach(dh) { // dh > 0 = target higher
  const disc = JUMP_V * JUMP_V - 2 * GRAV * dh; if (disc < 0) return -1;
  const tUp = JUMP_V / GRAV, tDown = Math.sqrt(disc) / GRAV; // time to apex + time from apex to height dh
  const tFall = dh <= 0 ? 0 : 0;
  const t = dh >= 0 ? tUp + tDown : tUp + JUMP_V / GRAV + Math.sqrt(-2 * dh / (GRAV * FALL_G));
  return RUN * t * 0.9;
}

/* ---------- seeded RNG ---------- */
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/* ---------- names (same rules as Blade Rack: plain text, 16 chars max, basic profanity filter) ---------- */
function cleanName(raw) {
  let t = String(raw == null ? '' : raw);
  t = t.replace(/<[^>]*>/g, ' ').replace(/<[^>]*$/g, ' ');
  t = t.replace(/[<>&"'`\\/{ }\[\]|;=]/g, (c) => (c === ' ' ? ' ' : ''));
  t = t.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '');
  return Array.from(t.replace(/\s+/g, ' ').trim()).slice(0, NAME_MAX).join('').trim();
}
const BAD = ['fuck', 'shit', 'bitch', 'cunt', 'asshole', 'bastard', 'dick', 'piss', 'slut', 'whore', 'nigger', 'nigga', 'faggot', 'fag', 'retard', 'cock', 'pussy', 'twat', 'wank', 'douche', 'jackass', 'dumbass'];
const LEET = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b', '9': 'g', '@': 'a', '$': 's', '!': 'i', '|': 'i', '+': 't' };
function isProfane(name) {
  const base = String(name).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
  const de = (s) => s.replace(/[01345789|@$!+]/g, (c) => LEET[c] || c);
  const norm = de(base).replace(/(.)\1+/g, '$1');
  return BAD.some((w) => norm.replace(/[^a-z]/g, '').includes(w) || de(base).replace(/[^a-z]/g, '').includes(w));
}
function validName(raw) {
  const name = cleanName(raw);
  if (!name) return { ok: false, name, msg: 'Enter a name.' };
  if (isProfane(name)) return { ok: false, name, msg: 'Please pick another name.' };
  return { ok: true, name, msg: '' };
}
const lastName = () => { try { return cleanName(localStorage.getItem(NAME_KEY) || ''); } catch { return ''; } };
const rememberName = (n) => { try { localStorage.setItem(NAME_KEY, n); } catch {} };

/* ---------- leaderboard: HIGHER score is better. Host supplies opts.leaderboard; else a local top 10 ---------- */
function makeBoard(opts) {
  const host = opts.leaderboard && typeof opts.leaderboard.fetchTop === 'function' && typeof opts.leaderboard.submit === 'function' ? opts.leaderboard : null;
  const readLocal = () => { try { const a = JSON.parse(localStorage.getItem(LB_KEY) || '[]'); return Array.isArray(a) ? a : []; } catch { return []; } };
  const norm = (arr) => (Array.isArray(arr) ? arr : []).map((e) => ({ name: cleanName(e && e.name) || 'Anon', score: Math.max(0, Math.round(Number(e && e.score) || 0)), ts: Number(e && e.ts) || 0 })).sort((a, b) => b.score - a.score || a.ts - b.ts);
  const withTimeout = (p, ms) => new Promise((res, rej) => { const id = setTimeout(() => rej(new Error('timeout')), ms); Promise.resolve(p).then((v) => { clearTimeout(id); res(v); }, (e) => { clearTimeout(id); rej(e); }); });
  const offline = () => typeof navigator !== 'undefined' && navigator.onLine === false;
  return {
    remote: !!host,
    async top() {
      if (!host) return norm(readLocal()).slice(0, 10);
      if (offline()) throw new Error('offline');
      return norm(await withTimeout(host.fetchTop(), 8000)).slice(0, 10);
    },
    async submit(entry) {
      if (!(Number(entry && entry.score) >= 1)) return { rank: null, skipped: true };
      if (host) {
        if (offline()) throw new Error('offline');
        const r = await withTimeout(host.submit({ name: entry.name, score: entry.score }), 8000);
        const rank = r && Number(r.rank); return { rank: isFinite(rank) && rank > 0 ? rank : null };
      }
      const all = norm(readLocal().concat([{ name: entry.name, score: entry.score, ts: Date.now() }]));
      const rank = all.findIndex((e) => e.name === entry.name && e.score === entry.score) + 1;
      try { localStorage.setItem(LB_KEY, JSON.stringify(all.slice(0, 50))); } catch {}
      return { rank };
    },
  };
}


/* ---------- audio ----------
 * Decoded AudioBuffers played through WebAudio. Files are prefetched on mount (bytes only).
 * The AudioContext is created only on a player tap.
 * Volume follows Blade Rack: getEffectiveSfxVolume() if given, else getUserVolume() as given, else mojo:volume x mojo:sfxvolume; then x0.5 x0.8. */
const SFX = ['shot', 'step1', 'step2', 'whistle', 'crunch', 'drink', 'bump', 'bell', 'click', 'clear', 'end', 'busted'];
function makeAudio(opts, base) {
  const host = opts.audio || {}; let ctx = null, dead = false, played = 0, unlocked = false;
  const bufs = new Map(), bytes = new Map(), onsets = new Map();
  const ls = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
  const num = (v, d) => { const n = Number(v); return v == null || v === '' || !isFinite(n) ? d : clamp(n, 0, 1); };
  let muted = ls('rr:mute') === '1'; // v0.3.8: in-game mute (pause menu / M key), on top of the site sound setting
  const on = () => !muted && (host.isSoundOn ? !!host.isSoundOn() : !(ls('mojo:sound') === 'off' && ls('mojo:soundpref') === '1058'));
  const eff = () => {
    if (host.getEffectiveSfxVolume) return num(host.getEffectiveSfxVolume(), 0);
    if (host.getUserVolume) return num(host.getUserVolume(), 0);
    return num(ls('mojo:volume'), 0.3) * num(ls('mojo:sfxvolume'), 1);
  };
  const oggFirst = () => { try { return !!new Audio().canPlayType('audio/ogg; codecs="vorbis"'); } catch { return false; } };
  const exts = () => (oggFirst() ? ['ogg', 'mp3'] : ['mp3', 'ogg']);
  const master = () => { let g = ctx.__rrGain; if (!g) { g = ctx.createGain(); g.connect(ctx.destination); ctx.__rrGain = g; } g.gain.value = 0.5 * 0.8 * eff(); return g; };
  async function fetchFirst(list) { for (const u of list) { try { const r = await fetch(u); if (r.ok) return await r.arrayBuffer(); } catch {} } return null; }
  function prefetch() { for (const k of SFX) if (!bytes.has(k)) bytes.set(k, fetchFirst(exts().map((e) => new URL(k + '.' + e, base).href))); }
  function onsetOf(b) { // first sample above 10% of peak = the audible start
    const d = b.getChannelData(0); let pk = 0; for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > pk) pk = a; }
    for (let i = 0; i < d.length; i++) if (Math.abs(d[i]) > pk * 0.1) return i / b.sampleRate;
    return 0;
  }
  let decP = null;
  function decodeAll() {
    if (!ctx) return Promise.resolve();
    if (decP) return decP;
    decP = decodeNow().then(() => { decP = null; });
    return decP;
  }
  async function decodeNow() {
    await Promise.all([...bytes.entries()].map(async ([k, p]) => {
      if (bufs.has(k)) return; const ab = await p; if (!ab || !ctx || dead || bufs.has(k)) return;
      try { const b = await ctx.decodeAudioData(ab.slice(0)); bufs.set(k, b); onsets.set(k, onsetOf(b)); } catch {}
    }));
  }
  function unlock() { // user gesture only
    if (dead || !on()) return;
    try { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; if (!ctx) { try { ctx = new AC({ latencyHint: 'interactive' }); } catch { ctx = new AC(); } } if (ctx.state === 'suspended') ctx.resume(); unlocked = true; decodeAll(); voiceDecode(); } catch {}
  }
  prefetch();
  const live = [];
  // ----- v0.3.2 music: original looping chase track, routed through the shared master gain (same volume / sound-off as SFX) -----
  const MUSIC_GAIN = 0.9; // file peaks at about -13 dBFS; x0.9 puts music peaks about 11 dB under the SFX peaks (about -2 dBFS)
  let mBytes = null, mBuf = null, mDec = null, mSrc = null, mGain = null, mOn = false, mHeld = false, mOff = 0, mAt = 0, mStarts = 0, mFadeT = 0, mDecodes = 0;
  function musicLoad() { if (!mBytes) mBytes = fetchFirst(exts().map((e) => new URL('music.' + e, base).href)); return mBytes; }
  function musicDecode() {
    if (mBuf || !ctx || dead) return Promise.resolve(mBuf);
    if (mDec) return mDec;
    mDec = musicLoad().then(async (ab) => { if (!ab || !ctx || dead) return null; try { mBuf = await ctx.decodeAudioData(ab.slice(0)); mDecodes++; } catch {} return mBuf; }).then((b) => { mDec = null; return b; });
    return mDec;
  }
  const mPos = () => (mSrc && mBuf ? (mOff + (ctx.currentTime - mAt)) % mBuf.duration : mOff);
  function mKill(s, g) { try { s && s.stop(); } catch {} try { s && s.disconnect(); } catch {} try { g && g.disconnect(); } catch {} }
  function mStopSrc(fade) {
    if (!mSrc) return;
    mOff = mPos();
    const s = mSrc, g = mGain; mSrc = null;
    if (fade && ctx && ctx.state === 'running') { // short fade so a pause or stop doesn't click
      const t = ctx.currentTime; try { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0.0001, t + 0.08); } catch {}
      try { s.stop(t + 0.1); } catch {}
      mFadeT = setTimeout(() => mKill(s, g), 250);
    } else mKill(s, g);
    mGain = null;
  }
  function mStartSrc() {
    if (mSrc || !mOn || mHeld || dead || !ctx || !mBuf || !on() || ctx.state !== 'running') return;
    try {
      const s = ctx.createBufferSource(); s.buffer = mBuf; s.loop = true; s.loopStart = 0; s.loopEnd = mBuf.duration;
      const g = ctx.createGain(); const t = ctx.currentTime;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vDucked ? MUSIC_GAIN * V_DUCK : MUSIC_GAIN, t + 0.25);
      s.connect(g).connect(master());
      mOff = mOff % mBuf.duration; s.start(0, mOff); mAt = t; mSrc = s; mGain = g; mStarts++;
    } catch {}
  }
  function mSync() { // called every frame while a run is active: follows sound on/off and starts once decoded
    if (!mOn) return;
    if (!ctx || !on()) { mStopSrc(false); return; } // sound off (or no AudioContext yet): stay silent
    master();
    if (mHeld || !ctx) return;
    if (ctx.state === 'suspended') { try { ctx.resume(); } catch {} }
    if (!mBuf) { musicDecode().then(() => mStartSrc()); return; }
    mStartSrc();
  }
  const music = {
    load: musicLoad,
    start() { mOn = true; mHeld = false; mOff = 0; musicDecode().then(() => mStartSrc()); },
    hold(v) { v = !!v; if (v === mHeld) return; mHeld = v; if (v) mStopSrc(true); else mStartSrc(); },
    stop() { if (!mOn && !mSrc) return; mOn = false; mStopSrc(true); mOff = 0; },
    sync: mSync,
    stats: () => ({ wanted: mOn, held: mHeld, playing: !!mSrc, loaded: !!mBuf, offset: +mPos().toFixed(2), starts: mStarts, decodes: mDecodes, gain: MUSIC_GAIN, duration: mBuf ? +mBuf.duration.toFixed(3) : null }),
    dispose() { clearTimeout(mFadeT); mOn = false; mKill(mSrc, mGain); mSrc = null; mGain = null; mBuf = null; mBytes = null; },
  };

  // ----- v0.3.7 voices: 16 clean character lines (Bojo 4, Shotgun Shelly 1, Bananas 1, Patty Lawless 4, Dr. Tripp 6); v0.3.9 adds 10 (Woody 1, Shotgun Shelly 3, Bojo start 2, Bojo win 4) = 26, lazy-loaded on the first run start (bytes only), decoded on unlock -----
  // One voice at a time. Priority: low 0 < normal 1 < high 2 < highest 3; a higher priority line may cut off a lower one.
  // Anti-spam: 4 s global cooldown, 10 s per character; high / highest lines skip the cooldowns (they are key moments).
  // While a line plays the music dips to 35%, then ramps back over 0.3 s. Routed through the shared master gain.
  const VOICES = ['bojo_action_01', 'bojo_action_02', 'bojo_shelly_01', 'bojo_shelly_02', 'shotgun_shelly_01', 'bananas_01', 'patty_01', 'patty_02', 'patty_03', 'patty_04', 'dr_tripp_01', 'dr_tripp_02', 'dr_tripp_03', 'dr_tripp_04', 'dr_tripp_05', 'dr_tripp_06', 'woody_01', 'shotgun_shelly_02', 'shotgun_shelly_03', 'shotgun_shelly_04', 'bojo_start_01', 'bojo_start_02', 'bojo_win_01', 'bojo_win_02', 'bojo_win_03', 'bojo_win_04']; // v0.3.9: +10
  const V_PRI = { low: 0, normal: 1, high: 2, highest: 3 }, V_GLOBAL_CD = 4, V_CHAR_CD = 10, V_DUCK = 0.35;
  const vWho = (id) => (id.startsWith('bojo') ? 'bojo' : id.startsWith('dr_tripp') ? 'tripp' : id.startsWith('shotgun') ? 'sshelly' : id.split('_')[0]);
  const vBytes = new Map(), vBufs = new Map(), vCharAt = new Map();
  let vLoaded = false, vDecP = null, vSrc = null, vGain = null, vCur = null, vCurPri = 0, vPlayed = 0, vLast = null, vLastAt = -1e9, vDucked = false, vTimers = new Set(), vGen = 0, vQ = null, vQPlayed = 0; const vLog = [];
  const vNow = () => performance.now() / 1000;
  const vLater = (fn, ms) => { const t = setTimeout(() => { vTimers.delete(t); fn(); }, ms); vTimers.add(t); return t; };
  function voiceLoad() {
    if (vLoaded || dead) return;
    vLoaded = true;
    for (const id of VOICES) vBytes.set(id, fetchFirst(exts().map((e) => new URL('voices/' + id + '.' + e, base).href)));
    voiceDecode();
  }
  function voiceDecode() {
    if (!ctx || dead || !vLoaded) return Promise.resolve();
    if (vDecP) return vDecP;
    vDecP = Promise.all([...vBytes.entries()].map(async ([id, p]) => {
      if (vBufs.has(id)) return; const ab = await p; if (!ab || !ctx || dead || vBufs.has(id)) return;
      try { vBufs.set(id, await ctx.decodeAudioData(ab.slice(0))); } catch {}
    })).then(() => { vDecP = null; });
    return vDecP;
  }
  function duck(v) { // v = a voice is playing
    v = !!v; if (v === vDucked) return; vDucked = v;
    if (!mGain || !ctx) return;
    try { const t = ctx.currentTime, g = mGain.gain; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); if (v) g.linearRampToValueAtTime(MUSIC_GAIN * V_DUCK, t + 0.12); else g.linearRampToValueAtTime(MUSIC_GAIN, t + 0.3); } catch {}
  }
  function vStop(fade) {
    const s = vSrc, g = vGain; vSrc = null; vGain = null; vCur = null;
    if (!s) return;
    if (fade && ctx && ctx.state === 'running' && g) {
      const t = ctx.currentTime; try { g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0.0001, t + 0.06); } catch {}
      try { s.stop(t + 0.07); } catch {}
      vLater(() => { try { s.disconnect(); } catch {} try { g.disconnect(); } catch {} }, 200);
    } else { try { s.stop(); } catch {} try { s.disconnect(); } catch {} try { g && g.disconnect(); } catch {} }
  }
  function vStart(id, pri) {
    const b = vBufs.get(id); if (!b || !ctx || dead) return false;
    try {
      const s = ctx.createBufferSource(); s.buffer = b; const g = ctx.createGain(); g.gain.value = 1;
      s.connect(g).connect(master());
      const gen = ++vGen;
      s.onended = () => { if (gen !== vGen) return; vSrc = null; vGain = null; vCur = null; try { s.disconnect(); g.disconnect(); } catch {} duck(false);
        if (vQ) { const qd = vQ; vQ = null; if (vNow() - qd.at < 3.5 && !dead && on() && ctx && ctx.state === 'running' && vStart(qd.id, qd.pri)) vQPlayed++; } }; // v0.3.8: a queued line plays right after
      s.start(0);
      vSrc = s; vGain = g; vCur = id; vCurPri = pri; vPlayed++; vLast = id; vLog.push(id); if (vLog.length > 40) vLog.shift();
      const t = vNow(); vLastAt = t; vCharAt.set(vWho(id), t);
      duck(true);
      return true;
    } catch { return false; }
  }
  function voiceSay(id, priName = 'normal', tries = 0) {
    if (dead || !VOICES.includes(id)) return false;
    const pri = V_PRI[priName] ?? 1;
    if (!vLoaded) voiceLoad();
    if (!ctx || !on() || ctx.state !== 'running') return false; // muted or no audio yet: stay silent
    if (!vBufs.has(id)) { // still loading: try again shortly, but never play a stale line late
      if (tries < 6) { const at = vNow(); vLater(() => { if (vNow() - at < 3) voiceSay(id, priName, tries + 1); }, 250); }
      else voiceDecode();
      return false;
    }
    if (vSrc) {
      if (pri > vCurPri && pri >= 2) vStop(true); // busy: only high / highest may interrupt a lower line
      else if (pri >= 2 && pri <= vCurPri && !vQ) { vQ = { id, pri, at: vNow(), keep: true }; return 'queued'; } // v0.3.9: a key line (catch / bust) waits for the current key line instead of being dropped
      else return false;
    }
    const t = vNow();
    if (pri < 2 && (t - vLastAt < V_GLOBAL_CD || t - (vCharAt.get(vWho(id)) ?? -1e9) < V_CHAR_CD)) return false;
    return vStart(id, pri);
  }
  // v0.3.8: key line that must not be lost (Street 4 remount): if another line is playing, it waits for that line to end (up to 3.5 s), and skips the cooldowns
  function voiceSayAfter(id, priName = 'normal') {
    if (dead || !VOICES.includes(id)) return false;
    if (!ctx || !on() || ctx.state !== 'running' || !vBufs.has(id)) return voiceSay(id, priName);
    const pri = V_PRI[priName] ?? 1;
    if (vSrc) {
      if (vQ && vQ.keep) return false; // v0.3.9: never replace a queued catch / bust line
      vQ = { id, pri, at: vNow() }; return 'queued';
    }
    return vStart(id, pri);
  }
  // v0.3.9: Bojo's start / win lines. They never interrupt or replace anything: if a line is playing they wait behind it
  // (and behind a queued line), they are dropped if a newer start / win line or a run change comes first, and they give up after 8 s.
  let vPend = null, vPendT = null;
  function vPendClear() { vPend = null; if (vPendT) { clearTimeout(vPendT); vTimers.delete(vPendT); vPendT = null; } }
  function vPendTry() {
    if (!vPend) return;
    const p = vPend;
    if (dead || vNow() - p.at > 8) { vPendClear(); return; }
    if (!ctx || !on() || ctx.state !== 'running') { vPendClear(); return; }
    if (p.needRun && !p.runActive()) { vPendClear(); return; } // the run ended before the start line could play
    if (!vBufs.has(p.id) || vSrc || vQ) { vPendT = vLater(vPendTry, 120); return; }
    vPendClear(); vStart(p.id, 1);
  }
  function voiceSayPolite(id, needRun, runActive) {
    if (dead || !VOICES.includes(id)) return false;
    if (!vLoaded) voiceLoad();
    vPendClear();
    vPend = { id, at: vNow(), needRun, runActive };
    vPendTry();
    return true;
  }
  const voices = {
    load: voiceLoad,
    say: voiceSay,
    sayAfter: voiceSayAfter,
    sayPolite: voiceSayPolite,
    hold(v) { if (v) { vPendClear(); vQ = null; vStop(true); duck(false); } }, // pause: stop the current line
    stop() { vPendClear(); vQ = null; vStop(false); duck(false); },
    stats: () => ({ loaded: vBufs.size, requested: vLoaded, played: vPlayed, last: vLast, active: vCur, ducking: vDucked, queued: vQ ? vQ.id : null, pending: vPend ? vPend.id : null, queuedPlayed: vQPlayed, history: vLog.slice(), musicGain: mGain ? +mGain.gain.value.toFixed(3) : null }),
    dispose() { vPendClear(); vQ = null; vGen++; vTimers.forEach(clearTimeout); vTimers.clear(); vStop(false); vDucked = false; vBufs.clear(); vBytes.clear(); },
  };
  return {
    unlock, on, music, voices,
    get muted() { return muted; },
    setMuted(v) { muted = !!v; try { localStorage.setItem('rr:mute', muted ? '1' : '0'); } catch {} if (muted) { voices.stop(); live.forEach((s) => { try { s.stop(); } catch {} }); live.length = 0; } mSync(); },
    get ctx() { return ctx; },
    play(k, gain = 1, rate = 1) {
      if (dead || !ctx || !on() || !bufs.has(k)) return null;
      try { const s = ctx.createBufferSource(); s.buffer = bufs.get(k); s.playbackRate.value = rate; const g = ctx.createGain(); g.gain.value = gain; s.connect(g).connect(master()); s.start(0); played++; live.push(s); s.onended = () => { const i = live.indexOf(s); if (i >= 0) live.splice(i, 1); }; return s; } catch { return null; }
    },
    stats: () => ({ ctx: ctx ? ctx.state : null, unlocked, decoded: [...bufs.keys()], played, level: eff(), soundOn: on() }),
    dispose() { dead = true; voices.dispose(); music.dispose(); live.forEach((s) => { try { s.stop(); } catch {} }); live.length = 0; try { ctx && ctx.close(); } catch {} ctx = null; bufs.clear(); bytes.clear(); },
  };
}


/* ---------- random street generator + validator ----------
 * A street is a chain of ground segments separated by gaps, with solid props (crates, wagons, building roofs),
 * one-way porches, rings (no-go zones), pickups, Dr. Tripp, and the post office at the end.
 * The guaranteed route keeps every jump inside SAFE limits, well within Bojo's real jump. validateStreet()
 * re-checks the finished street: every gap must be crossable, from the pit floor too, and every ring must
 * leave a way past (jump over it, or take the other route). */
const SAFE_GAP = 125, PIT_D = 72;
const CFG = [
  { chunks: 9, gapP: 0.35, gapMax: 95, highP: 0.45, rings: 2, aces: 1, chase: 178 },
  { chunks: 11, gapP: 0.5, gapMax: 115, highP: 0.55, rings: 3, aces: 2, chase: 192 },
  { chunks: 13, gapP: 0.6, gapMax: 125, highP: 0.6, rings: 3, aces: 3, chase: 204 },
  { chunks: 14, gapP: 0.64, gapMax: 125, highP: 0.62, rings: 3, aces: 3, chase: 210 }, // v0.3.10: harder town street, Woody leads
  { chunks: 12, gapP: 0.75, gapMax: 200, highP: 0, rings: 0, aces: 1, chase: 215, horse: true }, // bonus street: wider ditches and fences, Shelly clears them
];
const HORSE_RUN = 340, HORSE_JUMP_V = 900; // riding Shelly: faster, bigger jump
const topAt = (st, x, belowY = -1e9) => { // highest surface at x that is at or below belowY (for standing)
  let best = null;
  for (const p of st.plats) if (x >= p.x && x <= p.x + p.w && p.y >= belowY && (best === null || p.y < best)) best = p.y;
  return best;
};
function generateStreet(n, R, pool) {
  const cfg = CFG[n - 1];
  const st = { n, plats: [], rings: [], picks: [], tripp: null, chasers: [], decor: [], chunks: [], cfg };
  const add = (p) => { st.plats.push(p); return p; };
  const ground = (x0, x1) => add({ x: x0, y: GROUND, w: x1 - x0, h: 400, kind: 'ground', oneWay: false });
  ground(-400, 440);
  st.start = { x: 130, y: GROUND };
  let x = 440;
  const chunks = [];
  for (let c = 0; c < cfg.chunks; c++) {
    const ch = { idx: c };
    if (R() < cfg.gapP) {
      const gap = 60 + R() * (cfg.gapMax - 60);
      add({ x, y: GROUND + PIT_D, w: gap, h: 400, kind: 'pit', oneWay: false });
      x += gap; ch.gap = gap;
    }
    const len = 260 + R() * 170;
    ch.x0 = x; ch.x1 = x + len;
    ground(x, x + len);
    const roll = R();
    if (roll < cfg.highP) {
      // upper route: a porch (one-way) or a building roof (solid)
      const roof = R() < 0.45;
      const h = roof ? 104 + R() * 10 : 98 + R() * 10; // high enough that the upper route clears a ground ring below
      const pw = Math.min(len - 90, 150 + R() * 90);
      const px = x + 45 + R() * Math.max(1, len - 90 - pw);
      ch.upper = add({ x: px, y: GROUND - h, w: pw, h: roof ? h : 12, kind: roof ? 'roof' : 'porch', oneWay: !roof });
      // stepping stone in front of it
      const sw = 46, sx = px - sw - 6 - R() * 14;
      if (sx > x + 2) ch.step = add({ x: sx, y: GROUND - 52, w: sw, h: 52, kind: R() < 0.5 ? 'crate' : 'wagon', oneWay: false });
    } else if (roll < cfg.highP + 0.3) {
      const wagon = R() < 0.5, w = wagon ? 84 : 46, hh = wagon ? 50 : 42;
      const px = x + 70 + R() * Math.max(1, len - 140 - w);
      ch.prop = add({ x: px, y: GROUND - hh, w, h: hh, kind: wagon ? 'wagon' : 'crate', oneWay: false });
    }
    if (cfg.horse && c > 0 && R() < 0.55) { const fx = x + len * (0.4 + R() * 0.2); add({ x: fx, y: GROUND - 30, w: 10, h: 30, kind: 'fence', oneWay: false }); ch.fence = fx; }
    x += len;
    chunks.push(ch);
  }
  if (R() < 0.4) { const gap = 70 + R() * 40; add({ x, y: GROUND + PIT_D, w: gap, h: 400, kind: 'pit', oneWay: false }); x += gap; }
  ground(x, x + (cfg.horse ? 1500 : 560));
  st.endX = x; st.goalX = x + 340; st.width = x + (cfg.horse ? 1500 : 560); // bonus street: room to ride on into the prairie
  st.chunks = chunks;

  // rings
  const list = pool.slice(0, 2);
  const zWho = pool.find((w) => w && w.look === 'z') || null;
  const slots = chunks.filter((c) => c.idx > 0);
  for (let i = slots.length - 1; i > 0; i--) { const j = (R() * (i + 1)) | 0; [slots[i], slots[j]] = [slots[j], slots[i]]; }
  slots.slice(0, cfg.rings).sort((a, b) => a.x0 - b.x0).forEach((c, i) => {
    // v0.3.5: on streets with 3 rings, Z takes the third ring (was a nameless townsfolk ring); same ring rules
    const who = i < 2 ? list[i % list.length] : (zWho || NAMELESS_RING);
    const r = 38 + R() * 4;
    let cx, base, onUpper = false;
    if (c.upper && R() < 0.4) { cx = c.upper.x + c.upper.w * (0.4 + R() * 0.2); base = c.upper.y; onUpper = true; }
    else if (c.upper && c.upper.kind === 'roof') { // a roof is a solid building: keep the ground ring out in the open, before or after it
      const before = c.upper.x - c.x0, after = c.x1 - (c.upper.x + c.upper.w);
      cx = before >= after ? c.x0 + before / 2 : c.upper.x + c.upper.w + after / 2; base = GROUND;
    } else if (c.upper) { cx = c.upper.x + c.upper.w * (0.45 + R() * 0.2); base = GROUND; }
    else { cx = c.x0 + (c.x1 - c.x0) * (0.42 + R() * 0.16); base = GROUND; }
    st.rings.push({ ...who, x: cx, y: base - r + 4, r, base, chunk: c.idx, onUpper, phase: R() * 6 });
  });

  // pickups: tacos and berry water
  const np = 3 + n;
  for (let i = 0; i < np; i++) {
    const c = chunks[Math.min(chunks.length - 1, Math.floor((i + 0.5) * chunks.length / np))];
    const px = c.x0 + 36 + R() * Math.max(1, c.x1 - c.x0 - 72);
    const surf = topAt(st, px) ?? GROUND;
    let py = surf - 36 - (R() < 0.45 ? 56 : 0);
    if (st.rings.some((rg) => Math.hypot(px - rg.x, py - rg.y) < rg.r + 16)) py = surf - 120;
    st.picks.push({ x: px, y: py, kind: i % 2 ? 'berry' : 'taco', got: false, bob: R() * 6 });
  }
  // Dr. Tripp once per street
  {
    const c = chunks[Math.floor(chunks.length * (0.35 + R() * 0.3))];
    let tx = c.upper ? c.upper.x + c.upper.w / 2 : c.x0 + (c.x1 - c.x0) * 0.5;
    let ty = c.upper ? c.upper.y : GROUND;
    if (st.rings.some((rg) => Math.abs(rg.x - tx) < rg.r + 34 && Math.abs(rg.base - ty) < 10)) { tx = c.x0 + 26; ty = GROUND; }
    st.tripp = { x: tx, y: ty, used: false };
  }

  const PK = { 1: ['woody', 'bananas', 'ace'], 2: ['bananas', 'woody'], 3: ['sshelly', 'woody', 'bananas'], 4: ['woody', 'bananas', 'sshelly'], 5: ['lawman', 'lawman', 'woody', 'bananas'] }[n];
  const pack = PK.slice(); while (pack.filter((k) => k === 'ace').length < cfg.aces) pack.push('ace');
  if (n === 2) pack.push('sshelly'); if (n === 5) pack.push('ace', 'sshelly');
  const NM = { woody: 'Woody', bananas: 'Bananas', sshelly: 'Shotgun Shelly', lawman: 'Lawman' };
  pack.forEach((k, i) => st.chasers.push({ x: -70 - i * 64, y: GROUND, vx: 0, vy: 0, onGround: true, woody: k === 'woody', bananas: k === 'bananas', kind: k, name: NM[k] && (k !== 'lawman' || i === 0) ? NM[k] : null, speed: cfg.chase * (i === 0 || (i === 1 && n !== 3) ? 1.03 : k === 'sshelly' ? 0.9 : 1), sshelly: k === 'sshelly', state: 'chase', t: 0, stun: 0, face: 1, stepPh: i, jumpCd: 0, stuck: 0, tgt: null, grace: 1.5 + i * 0.4 }));
  for (let bx = -300; bx < st.width + 300; bx += 140 + R() * 120) st.decor.push({ x: bx, w: 120 + R() * 90, h: 130 + R() * 110, c: (R() * 4) | 0, sign: R() < 0.3 });
  return st;
}

/* Can a full jump from a take-off at (fx, fy) land on (tx, ty)? dx = horizontal gap between the edges. */
function jumpOK(dx, dh) { // dh > 0: target higher
  if (dh > 0 && dh > JUMP_H - 26) return false;
  return dx <= jumpReach(dh) - 6;
}
function validateStreet(st) {
  const problems = [];
  const segs = st.plats.filter((p) => p.kind === 'ground' || p.kind === 'pit').sort((a, b) => a.x - b.x);
  for (const s of segs) {
    if (s.kind !== 'pit') continue;
    // pit width, and getting out of the pit onto the next ground
    if (s.w > (st.cfg && st.cfg.horse ? 215 : SAFE_GAP + 5)) problems.push('pit too wide ' + Math.round(s.w));
    if (!jumpOK(0, PIT_D)) problems.push('pit too deep');
  }
  for (let i = 1; i < segs.length; i++) {
    const gap = segs[i].x - (segs[i - 1].x + segs[i - 1].w);
    if (gap > 0.5) problems.push('hole without a floor at ' + Math.round(segs[i].x));
    if (gap < -0.5) problems.push('overlapping ground');
  }
  // surfaces: nodes sampled along every top
  const nodes = [];
  for (const p of st.plats) {
    for (let x = p.x + 4; x < p.x + p.w - 4; x += 16) nodes.push({ x, y: p.y, p });
    nodes.push({ x: p.x + p.w - 4, y: p.y, p });
  }
  const start = nodes.find((n) => n.p.kind === 'ground' && Math.abs(n.x - st.start.x) < 18);
  const seen = new Set([start]), q = [start];
  while (q.length) {
    const a = q.pop();
    for (const b of nodes) {
      if (seen.has(b)) continue;
      let ok = false;
      if (b.p === a.p) ok = true;
      else {
        const dx = Math.max(0, Math.abs(b.x - a.x) - BW * 0.5);
        ok = jumpOK(dx, a.y - b.y);
      }
      if (ok) { seen.add(b); q.push(b); }
    }
  }
  if (![...seen].some((n) => n.y === GROUND && n.x >= st.goalX - 20)) problems.push('goal not reachable');
  const reachPlats = new Set([...seen].map((n) => n.p));
  for (const p of st.plats) if (!reachPlats.has(p) && p.x > -300) problems.push('platform stranded at ' + Math.round(p.x));
  for (const rg of st.rings) {
    const rise = rg.base - (rg.y - rg.r);
    const jumpOver = rise + BH * 0 <= JUMP_H - 30 && rise <= 118;
    // alternate route: a reachable surface above the ring's base that spans the ring, or a reachable ground under an upper ring
    let alt = false;
    for (const p of st.plats) {
      if (!reachPlats.has(p)) continue;
      if (rg.onUpper) { if (p.kind === 'ground' && rg.x >= p.x && rg.x <= p.x + p.w) alt = true; }
      else if (p.y <= rg.y - rg.r - BH - 2 && rg.x >= p.x - 10 && rg.x <= p.x + p.w + 10) alt = true; // feet on it are above the ring
    }
    if (!alt && !jumpOver) problems.push('ring blocks the way at ' + Math.round(rg.x));
    if (!st.plats.some((p) => rg.x >= p.x && rg.x <= p.x + p.w && Math.abs(p.y - rg.base) < 1)) problems.push('ring not on a surface');
    if (st.plats.some((p) => p.kind === 'roof' && rg.base === GROUND && rg.x + rg.r > p.x && rg.x - rg.r < p.x + p.w)) problems.push('ring inside a building');
    for (const q of st.rings) if (q !== rg && Math.abs(q.x - rg.x) < q.r + rg.r + 60) problems.push('rings too close');
  }
  for (const pk of st.picks) if (!st.plats.some((p) => pk.x >= p.x - 10 && pk.x <= p.x + p.w + 10)) problems.push('pickup over nothing');
  return { ok: problems.length === 0, problems, reached: seen.size, nodes: nodes.length, jumpH: Math.round(JUMP_H), reachFlat: Math.round(jumpReach(0)) };
}
function generateRun(seed, pool = LIST_NAMES) {
  const streets = [];
  for (let n = 1; n <= STREETS; n++) {
    let st = null, tries = 0;
    for (; tries < 12; tries++) {
      st = generateStreet(n, rng(((seed >>> 0) ^ Math.imul(n, 0x9e3779b1)) + tries * 104729), pool);
      if (validateStreet(st).ok) break;
    }
    st.tries = tries;
    streets.push(st);
  }
  return streets;
}
export function validateRun(seed) {
  const streets = generateRun(seed >>> 0);
  const res = streets.map((s) => ({ ...validateStreet(s), tries: s.tries, rings: s.rings.length }));
  return { seed: seed >>> 0, ok: res.every((r) => r.ok && r.tries < 12), streets: res };
}
export { generateRun, validateStreet };
const CSS = `
.rr{--rr-heart:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 22'%3E%3Cpath d='M12 21C3 15 0 10.5 0 6.5 0 3 2.7 0 6.2 0 8.6 0 10.7 1.3 12 3.2 13.3 1.3 15.4 0 17.8 0 21.3 0 24 3 24 6.5 24 10.5 21 15 12 21z'/%3E%3C/svg%3E");--rr-bg:#15120f;--rr-bg2:#2a2118;--rr-lea:#3b2d1f;--rr-line:#6b5a41;--rr-tan:#b9a37a;--rr-gold:#e2c48e;--rr-gold2:#f6e3b4;--rr-cream:#ece8df;--rr-red:#9b4a3c;--rr-red2:#7a2e1f;
 --rr-head:var(--display,'Bebas Neue','Oswald','Arial Narrow',sans-serif);--rr-body:var(--body,'Inter',system-ui,-apple-system,'Segoe UI',sans-serif);
 position:relative;box-sizing:border-box;width:100%;max-width:960px;margin:0 auto;color:var(--rr-cream);font-family:var(--rr-body);-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none;container-type:inline-size}
.rr *,.rr *::before,.rr *::after{box-sizing:border-box}
.rr__frame{position:relative;border-radius:10px;padding:6px;background:linear-gradient(160deg,var(--rr-lea),var(--rr-bg2) 70%);border:1.5px solid var(--rr-tan);box-shadow:inset 0 0 0 2px rgba(10,8,6,.6),inset 0 0 0 3px rgba(226,196,142,.22),0 6px 18px rgba(0,0,0,.45)}
.rr__stage{position:relative;overflow:hidden;border-radius:6px;outline:none;width:100%;aspect-ratio:16/10;max-height:84vh;background:#c9a877;touch-action:none}
.rr.is-wide .rr__stage{aspect-ratio:16/9;max-height:min(84vh,760px)}
.rr__cv{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none}
.rr__hud{position:absolute;left:0;right:0;top:0;display:flex;justify-content:space-between;align-items:center;gap:6px;padding:7px 8px;pointer-events:none;font:400 12px/1 var(--rr-body);letter-spacing:.06em;text-transform:uppercase;color:var(--rr-gold2)}
.rr__hud[hidden]{display:none}
.rr__hud>*{pointer-events:auto}
.rr__pill{display:flex;align-items:center;gap:5px;padding:6px 7px;border-radius:14px;background:rgba(13,11,9,.72);border:1px solid rgba(226,196,142,.4);white-space:nowrap}
.rr__time{font:400 18px/1 var(--rr-head);letter-spacing:.06em;color:var(--rr-cream)}
.rr__strikes{display:flex;gap:4px}
.rr__strikes i{width:11px;height:11px;border-radius:50%;border:1.5px solid var(--rr-gold);display:block}
.rr__strikes i.is-on{background:#d9534f;border-color:#ffb3a7;box-shadow:0 0 6px rgba(217,83,79,.8)}
.rr__pause{min-width:32px;min-height:32px;border-radius:16px;border:1px solid rgba(226,196,142,.5);background:rgba(13,11,9,.72);color:var(--rr-gold2);font:600 13px/1 var(--rr-body);cursor:pointer;padding:0 8px}
.rr__ammo{position:absolute;left:8px;bottom:8px;display:flex;gap:4px;align-items:flex-end;padding:6px 8px;border-radius:12px;background:rgba(13,11,9,.72);border:1px solid rgba(226,196,142,.4);pointer-events:none}
.rr__ammo[hidden],.rr__fire[hidden]{display:none}
.rr__ammo i{display:block;width:7px;height:20px;border-radius:3px 3px 2px 2px;background:linear-gradient(#e2c48e 0 38%,#8a6a3e 38%);opacity:.2;box-shadow:inset 0 0 0 1px rgba(226,196,142,.5);transition:opacity .12s,transform .12s}
.rr__ammo i.is-on{opacity:1}
.rr__ammo.is-new i.is-on{animation:rrAmmo .3s ease-out}
@keyframes rrAmmo{0%{transform:translateY(4px) scale(1.3)}100%{transform:none}}
.rr__fire{position:absolute;right:10px;bottom:10px;width:76px;height:76px;border-radius:50%;cursor:pointer;touch-action:none;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;
 font:400 17px/1 var(--rr-head);letter-spacing:.08em;color:#fff4dc;background:radial-gradient(circle at 35% 30%,#b8553f,#7a2e1f 75%);border:2.5px solid var(--rr-gold);box-shadow:inset 0 0 0 3px rgba(10,8,6,.35),0 4px 14px rgba(0,0,0,.55);transition:transform .06s,filter .1s}
.rr__fire small{font:600 11px/1 var(--rr-body);letter-spacing:.2em;color:#f1dcb2}
.rr__fire:active,.rr__fire.is-down{transform:scale(.92);filter:brightness(1.25)}
.rr__fire.is-empty{filter:grayscale(.8) brightness(.7)}
.rr__hearts{display:flex;gap:3px}
.rr__hearts i{width:14px;height:13px;display:block;background:#ff6b61;opacity:.25;-webkit-mask:var(--rr-heart) center/contain no-repeat;mask:var(--rr-heart) center/contain no-repeat}
.rr__hearts i.is-on{opacity:1}
.rr__toast{position:absolute;left:50%;top:13%;transform:translateX(-50%);max-width:92%;padding:7px 14px;border-radius:18px;background:rgba(13,11,9,.82);border:1.5px solid #e2725b;font:600 14px/1.25 var(--rr-body);color:#ffe2d6;text-align:center;pointer-events:none;animation:rrPop .16s ease-out}
.rr__toast.is-good{border-color:var(--rr-gold);color:var(--rr-gold2)}
.rr__toast[hidden]{display:none}
@keyframes rrPop{0%{transform:translateX(-50%) scale(.8);opacity:0}100%{transform:translateX(-50%) scale(1);opacity:1}}
.rr__hint{position:absolute;left:50%;top:22%;transform:translateX(-50%);padding:5px 12px;border-radius:14px;background:rgba(13,11,9,.66);font:400 13px/1.2 var(--rr-body);color:var(--rr-gold2);pointer-events:none;white-space:nowrap;transition:opacity .3s;max-width:94%}
.rr.is-narrow .rr__hint{white-space:normal;width:max-content;max-width:92%;text-align:center}
.rr__hint[hidden]{display:none}
.rr__layer{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:14px 16px;text-align:center;overflow:auto;background:linear-gradient(rgba(13,11,9,.66),rgba(13,11,9,.82))}
.rr__layer[hidden]{display:none}
.rr__layer[data-r="start"]{background:linear-gradient(rgba(13,11,9,.8),rgba(13,11,9,.46) 55%,rgba(13,11,9,.62))}
.rr__kicker{margin:0;font:400 12px/1 var(--rr-body);letter-spacing:.22em;text-transform:uppercase;color:var(--rr-gold)}
.rr__title{margin:0;font:400 clamp(38px,12cqw,72px)/.9 var(--rr-head);letter-spacing:.03em;color:var(--rr-cream);text-shadow:0 3px 0 rgba(10,8,6,.6)}
.rr__title em{display:block;font-style:normal;color:var(--rr-gold2)}
.rr__cast{margin:0;max-width:44ch;font:400 clamp(12px,3.2cqw,14px)/1.35 var(--rr-body);color:#3d3020}.rr__cast b{color:#1f3f8f;font-weight:600}
.rr__how{margin:0;max-width:40ch;font:400 clamp(14px,3.8cqw,16.5px)/1.4 var(--rr-body);color:#e6d8b5}
.rr__how b{color:var(--rr-gold2);font-weight:600}
.rr__btn{min-height:48px;min-width:170px;padding:10px 24px;margin-top:4px;border-radius:5px;cursor:pointer;font:400 clamp(19px,5cqw,23px)/1 var(--rr-head);letter-spacing:.08em;color:#fff4dc;
 background:linear-gradient(#a8483a,var(--rr-red2));border:1.5px solid var(--rr-gold);box-shadow:inset 0 0 0 2px rgba(10,8,6,.4),0 3px 10px rgba(0,0,0,.45);transition:transform .06s}
.rr__btn:hover{filter:brightness(1.12)}
.rr__btn:active{transform:scale(.97)}
.rr__play{animation:rrPulse 1.6s ease-in-out infinite}
@keyframes rrPulse{0%,100%{transform:scale(1)}50%{transform:scale(1.05)}}
.rr__link{min-height:40px;padding:6px 14px;border-radius:4px;cursor:pointer;font:400 15px/1 var(--rr-body);letter-spacing:.06em;color:var(--rr-cream);background:rgba(42,33,24,.85);border:1.5px solid var(--rr-tan)}
.rr__row{display:flex;gap:8px;flex-wrap:wrap;justify-content:center;align-items:center}
.rr__best,.rr__top10{margin:0;font:400 13px/1.2 var(--rr-body);letter-spacing:.06em;color:#e2c48e;min-height:16px}
.rr__big{margin:0;font:400 clamp(44px,14cqw,76px)/1 var(--rr-head);color:var(--rr-gold2)}
.rr__rank{margin:0;font:400 clamp(20px,6cqw,28px)/1.1 var(--rr-head);letter-spacing:.04em;color:var(--rr-cream)}
.rr__new{margin:0;font:400 13px/1 var(--rr-body);letter-spacing:.16em;text-transform:uppercase;color:#f1dcb2}
.rr__new[hidden]{display:none}
.rr__paper{width:min(92%,380px);padding:14px 14px 12px;border-radius:4px;color:#2a2118;background:linear-gradient(#efe3c4,#e6d3ad);border:2px solid #6b5a41;box-shadow:0 0 0 4px rgba(239,227,196,.22),0 8px 22px rgba(0,0,0,.5);animation:rrIn .16s ease-out;position:relative}
.rr__paper::before{content:"";position:absolute;inset:4px;border:1px solid rgba(107,90,65,.55);border-radius:2px;pointer-events:none}
@keyframes rrIn{0%{opacity:0;transform:translateY(6px)}100%{opacity:1;transform:translateY(0)}}
.rr__paper h3{margin:2px 0 2px;font:400 clamp(28px,8cqw,38px)/1 var(--rr-head);letter-spacing:.04em;color:#2a1d12}
.rr__paper p{margin:2px 0 6px;font:400 13px/1.35 var(--rr-body);color:#4a3a28}
.rr__lnames{list-style:none;margin:6px 0;padding:0;display:flex;flex-direction:column;gap:5px}
.rr__lnames li{display:flex;align-items:center;gap:10px;padding:4px 8px;border-radius:4px;background:rgba(107,90,65,.14);font:600 16px/1.2 var(--rr-body);text-align:left}
.rr__lnames li.is-nameless{font-style:italic;font-weight:400}
.rr__tok{flex:0 0 auto;width:30px;height:30px;border-radius:50%;border:2px dashed #b5432f;display:flex;align-items:center;justify-content:center}
.rr__tok i{width:18px;height:18px;border-radius:50%;display:block;background:var(--c,#5a5248);box-shadow:inset 0 0 0 2px rgba(0,0,0,.35)}
.rr__streets{display:flex;gap:6px;margin:2px 0 0;padding:0;list-style:none;width:100%;max-width:360px;justify-content:center}
.rr__streets li{flex:1;min-width:0;padding:5px 4px;border-radius:4px;background:rgba(185,163,122,.14);font:400 11px/1.25 var(--rr-body);color:var(--rr-tan)}
.rr__streets li b{display:block;font:600 14px/1.2 var(--rr-body);color:var(--rr-cream)}
.rr__next{white-space:nowrap;max-width:100%}
.rr__seed{margin:0;font:400 12px/1.2 var(--rr-body);letter-spacing:.1em;text-transform:uppercase;color:var(--rr-tan)}
.rr__break{margin:0;font:400 13px/1.45 var(--rr-body);color:#e6d8b5}
.rr__break b{color:var(--rr-gold2)}
.rr__save{display:flex;flex-direction:column;align-items:center;gap:5px;width:100%;max-width:330px;margin-top:2px}
.rr__save[hidden]{display:none}
.rr__save label{font:400 12px/1 var(--rr-body);letter-spacing:.14em;text-transform:uppercase;color:var(--rr-tan)}
.rr__saveRow{display:flex;gap:6px;width:100%}
.rr__in{flex:1;min-width:0;min-height:44px;padding:6px 10px;border-radius:4px;border:1.5px solid var(--rr-tan);background:#efe3c4;color:#2a2118;font:400 17px/1 var(--rr-body)}
.rr__save .rr__btn{min-width:0;min-height:44px;margin:0;padding:8px 14px;font-size:19px}
.rr__msg{margin:0;min-height:16px;font:400 13px/1.25 var(--rr-body);color:#f1dcb2;max-width:100%}
.rr__msg.is-ok{color:#cfe0a8}
.rr__layer[data-r="lb"]{justify-content:flex-start;gap:5px;padding:12px 14px;background:rgba(13,11,9,.9)}
.rr__lbh{margin:0;font:400 clamp(26px,8cqw,38px)/1 var(--rr-head);letter-spacing:.04em}
.rr__scope{margin:0;font:400 12px/1 var(--rr-body);letter-spacing:.12em;text-transform:uppercase;color:var(--rr-tan)}
.rr__list{list-style:none;margin:2px 0 0;padding:0;width:100%;max-width:520px;display:flex;flex-direction:column;gap:3px;flex:0 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain}
.rr__list li{display:grid;grid-template-columns:34px 1fr auto;align-items:center;gap:8px;min-height:28px;padding:3px 10px;border-radius:3px;background:rgba(236,232,223,.08);font:400 16px/1.1 var(--rr-body);text-align:left}
.rr__list li b{font-weight:400;color:var(--rr-gold);text-align:center}
.rr__list li span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rr__list li em{font-style:normal;color:var(--rr-gold2)}
.rr__list li.is-me{background:rgba(155,74,60,.5);box-shadow:inset 0 0 0 1.5px var(--rr-gold2)}
.rr__lbmsg{margin:4px 0;font:400 15px/1.3 var(--rr-body);color:#e6d8b5}
.rr__lbmsg[hidden]{display:none}
.rr__myrank{margin:2px 0 0;font:400 14px/1.2 var(--rr-body);color:var(--rr-gold2);min-height:17px}
.rr__sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.rr :focus-visible{outline:2px solid var(--rr-gold2);outline-offset:3px}
.rr.is-narrow .rr__list li{grid-template-columns:24px 1fr auto;gap:6px;padding:3px 6px;font-size:14px}
.rr.is-narrow .rr__layer{gap:6px;padding:10px 10px}
.rr.is-short .rr__layer{gap:4px;padding:8px 12px}
.rr.is-short .rr__big{font-size:44px}
.rr.is-short .rr__title{font-size:42px}

/* v0.2 on-screen controls (touch) */
.rr__touch{position:absolute;left:0;right:0;bottom:0;display:flex;justify-content:space-between;align-items:flex-end;padding:0 10px 10px;pointer-events:none}
.rr__touch[hidden],.rr__jump[hidden]{display:none}
.rr__pad{display:flex;gap:12px;pointer-events:none}
.rr__pad button,.rr__jump{pointer-events:auto;touch-action:none;cursor:pointer;width:68px;height:68px;border-radius:50%;border:2px solid var(--rr-gold);color:#fff4dc;
 background:radial-gradient(circle at 35% 30%,rgba(90,70,44,.95),rgba(42,33,24,.92) 75%);box-shadow:inset 0 0 0 3px rgba(10,8,6,.3),0 4px 12px rgba(0,0,0,.5);font:400 30px/1 var(--rr-head);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:0}
.rr__pad button:active,.rr__pad button.is-down,.rr__jump:active,.rr__jump.is-down{transform:scale(.92);filter:brightness(1.3)}
.rr__jump{position:absolute;right:98px;bottom:14px;width:80px;height:80px;font-size:22px;letter-spacing:.08em;background:radial-gradient(circle at 35% 30%,#c9a25a,#8a6a3e 75%)}
.rr__fire small{font-size:10px}
.rr__ammo{bottom:auto;top:46px;left:8px}
.rr.is-narrow .rr__pad button{width:62px;height:62px}
.rr.is-narrow .rr__jump{width:72px;height:72px;right:90px}
.rr.is-narrow .rr__fire{width:68px;height:68px}
.rr.is-narrow .rr__hud{padding:6px 6px;gap:4px}
.rr.is-narrow .rr__pill{padding:5px 6px;font-size:11px}
.rr.is-narrow .rr__how{font-size:13px;line-height:1.32}
.rr.is-narrow .rr__stage{aspect-ratio:1/1;max-height:84vh}
.rr.is-narrow .rr__row .rr__link,.rr.is-narrow .rr__link{display:inline-block}
.rr.is-short .rr__layer{justify-content:flex-start;gap:3px;padding:6px 10px}
.rr.is-short .rr__layer::before,.rr.is-short .rr__layer::after{content:"";margin:auto}
.rr.is-short .rr__title{font-size:34px}
.rr.is-short .rr__kicker{font-size:10px}
.rr.is-short .rr__how{font-size:12px;line-height:1.3}
.rr.is-short .rr__btn{min-height:40px;padding:7px 18px;font-size:19px;margin-top:2px}
.rr.is-short .rr__link{min-height:34px;padding:4px 12px}
.rr.is-short .rr__paper{padding:8px 10px 6px}
.rr.is-short .rr__paper h3{font-size:26px}
.rr.is-short .rr__paper p{font-size:12px;margin:1px 0 3px}
.rr.is-short .rr__lnames{gap:3px;margin:3px 0}
.rr.is-short .rr__lnames li{padding:2px 8px;font-size:14px}
.rr.is-short .rr__tok{width:24px;height:24px}
.rr.is-short .rr__big{font-size:38px}
.rr.is-short .rr__rank{font-size:20px}
.rr.is-short .rr__streets li{padding:3px 4px}
.rr.is-short .rr__break{font-size:12px}
.rr.is-short .rr__in{min-height:38px}
.rr.is-short .rr__save .rr__btn{min-height:38px}
.rr.is-short .rr__save{gap:2px}
.rr.is-short .rr__list li{min-height:24px}
.rr.is-land .rr__layer[data-r="start"] .rr__how{max-width:60ch}
.rr.is-wide .rr__layer[data-r="end"]{gap:4px;padding:8px 16px}
.rr.is-wide .rr__layer[data-r="end"] .rr__big{font-size:64px}
.rr.is-wide .rr__layer[data-r="end"] .rr__btn{min-height:42px;margin-top:0}



/* ---------- v0.3 pixel-art UI skin ---------- */
.rr{--px-heart:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 9 8' shape-rendering='crispEdges'%3E%3Cpath fill='%23241410' d='M1 0h2v1h3v-1h2v1h1v3h-1v1h-1v1h-1v1h-1v1h-1v-1h-1v-1h-1v-1h-1v-1h-1v-3z'/%3E%3Cpath fill='%23e8453c' d='M1 1h2v1h3v-1h2v3h-1v1h-1v1h-1v1h-1v-1h-1v-1h-1v-1h-1z'/%3E%3Cpath fill='%23ff8a7a' d='M2 2h1v1h-1z'/%3E%3C/svg%3E");
 --px-heartoff:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 9 8' shape-rendering='crispEdges'%3E%3Cpath fill='%23241410' d='M1 0h2v1h3v-1h2v1h1v3h-1v1h-1v1h-1v1h-1v1h-1v-1h-1v-1h-1v-1h-1v-1h-1v-3z'/%3E%3Cpath fill='%235a3a30' d='M1 1h2v1h3v-1h2v3h-1v1h-1v1h-1v1h-1v-1h-1v-1h-1v-1h-1z'/%3E%3C/svg%3E");
 --px-bullet:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 6 9' shape-rendering='crispEdges'%3E%3Cpath fill='%232a1810' d='M1 0h4v1h1v8h-6v-8h1z'/%3E%3Cpath fill='%23e8c46a' d='M2 1h2v1h1v2h-4v-2h1z'/%3E%3Cpath fill='%23b87333' d='M1 4h4v4h-4z'/%3E%3Cpath fill='%23d89a52' d='M1 4h1v4h-1z'/%3E%3C/svg%3E");
 --px-bulletoff:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 6 9' shape-rendering='crispEdges'%3E%3Cpath fill='%232a1810' d='M1 0h4v1h1v8h-6v-8h1z'/%3E%3Cpath fill='%234a3a28' d='M2 1h2v1h1v6h-4v-6h1z'/%3E%3C/svg%3E");
 --px-left:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 9 9' shape-rendering='crispEdges'%3E%3Cpath fill='%23fff4dc' d='M5 0h2v2h-2v1h-1v1h-1v1h1v1h1v1h2v2h-2v-1h-1v-1h-1v-1h-1v-1h-1v-1h1v-1h1v-1h1v-1h1z'/%3E%3C/svg%3E");
 --px-right:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 9 9' shape-rendering='crispEdges'%3E%3Cpath fill='%23fff4dc' d='M2 0h2v1h1v1h1v1h1v1h1v1h-1v1h-1v1h-1v1h-1v1h-2v-2h2v-1h1v-1h1v-1h-1v-1h-1v-1h-2z'/%3E%3C/svg%3E");
 --px-up:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 11 9' shape-rendering='crispEdges'%3E%3Cpath fill='%233a2410' d='M5 0h1v1h1v1h1v1h1v1h1v1h1v1h-3v-1h-5v1h-3v-1h1v-1h1v-1h1v-1h1v-1h1zM3 7h5v2h-5z'/%3E%3C/svg%3E");
 --px-tack:radial-gradient(circle at 35% 35%,#d8d8d8 0 30%,#6a6a6a 32% 70%,#2a2a2a 72%)}
.rr__frame{border-radius:0!important;border:3px solid #5a3620!important;box-shadow:0 0 0 2px #241410,inset 0 0 0 2px #8a5a34!important}
.rr__stage{border-radius:0!important}
.rr__cv{image-rendering:pixelated;image-rendering:crisp-edges}
.rr__pill,.rr__ammo,.rr__toast,.rr__hint{border-radius:0!important;background:rgba(36,20,16,.82)!important;border:2px solid #8a5a34!important;box-shadow:0 0 0 1px #241410,2px 2px 0 rgba(20,10,6,.45)!important;font-family:var(--rr-head)!important;letter-spacing:.08em}
.rr__pause{border-radius:0!important;border:2px solid #8a5a34!important;background:rgba(36,20,16,.82)!important;box-shadow:0 0 0 1px #241410!important}
.rr__hearts{gap:3px!important}
.rr__hearts i{width:18px!important;height:16px!important;background:none!important;opacity:1!important;-webkit-mask:none!important;mask:none!important;background-image:var(--px-heartoff)!important;background-size:contain!important;background-repeat:no-repeat!important;image-rendering:pixelated}
.rr__hearts i.is-on{background-image:var(--px-heart)!important;filter:drop-shadow(0 0 3px rgba(232,69,60,.6))}
.rr__strikes i{border:0!important}
.rr__ammo{gap:3px!important;padding:5px 6px!important}
.rr__ammo i{width:12px!important;height:18px!important;border-radius:0!important;background:var(--px-bulletoff) center/contain no-repeat!important;box-shadow:none!important;opacity:.85!important;image-rendering:pixelated}
.rr__ammo i.is-on{background-image:var(--px-bullet)!important;opacity:1!important}
.rr [data-r="picklab"]::before{content:"";display:inline-block;width:14px;height:9px;margin-right:4px;vertical-align:-1px;image-rendering:pixelated;background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 9' shape-rendering='crispEdges'%3E%3Cpath fill='%234a2a10' d='M4 0h8v1h2v1h1v1h1v5h-1v1h-14v-1h-1v-5h1v-1h1v-1z'/%3E%3Cpath fill='%23f0c050' d='M4 1h8v1h2v1h1v4h-14v-4h1v-1h2z'/%3E%3Cpath fill='%23d89a30' d='M5 2h6v1h-6z'/%3E%3Cpath fill='%236faa3c' d='M4 3h2v1h2v-1h2v1h2v1h-3v-1h-2v1h-3z'/%3E%3Cpath fill='%23c0392b' d='M7 3h2v1h-2z'/%3E%3C/svg%3E") center/contain no-repeat}
.rr__pad button,.rr__jump,.rr__fire{border-radius:0!important;border:3px solid #241410!important;box-shadow:inset 0 3px 0 rgba(255,230,180,.28),inset 0 -4px 0 rgba(20,10,6,.35),3px 3px 0 rgba(20,10,6,.55)!important}
.rr__pad button{background:#4a2c1a!important;position:relative;color:transparent!important;font-size:0!important}
.rr__pad button::after{content:"";position:absolute;inset:0;margin:auto;width:27px;height:27px;background:var(--px-left) center/contain no-repeat;image-rendering:pixelated}
.rr__pad button[data-r="right"]::after{background-image:var(--px-right)}
.rr__jump{background:#b9863a!important;color:#3a2410!important;text-shadow:none!important;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px}
.rr__jump::before{content:"";display:block;width:26px;height:21px;background:var(--px-up) center/contain no-repeat;image-rendering:pixelated}
.rr__fire{background:#9a3226!important}
.rr__fire::before{content:"";display:block;width:8px;height:16px;margin:0 auto 2px;background:var(--px-bullet) center/contain no-repeat;image-rendering:pixelated}
.rr__layer:not([hidden]){background:rgba(30,16,12,.55)!important}
.rr__layer[data-r="start"]>*,.rr__layer[data-r="clear"]>*,.rr__layer[data-r="end"]>*,.rr__layer[data-r="pause"]>*,.rr__layer[data-r="lb"]>*{position:relative;z-index:1}
.rr__layer[data-r="start"]::before,.rr__layer[data-r="clear"]::before,.rr__layer[data-r="end"]::before,.rr__layer[data-r="pause"]::before,.rr__layer[data-r="lb"]::before{
 content:"";position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(94%,520px);height:calc(100% - 14px);z-index:0;pointer-events:none;
 background-color:#efdfb6;background-image:radial-gradient(rgba(120,80,40,.10) 1px,transparent 1.4px),linear-gradient(90deg,rgba(150,100,50,.10),transparent 12%,transparent 88%,rgba(150,100,50,.12));background-size:7px 7px,100% 100%;
 border:3px solid #3a2416;box-shadow:0 0 0 2px #c9a874,4px 5px 0 rgba(10,6,4,.55),inset 0 0 22px rgba(140,90,40,.28)}
.rr__layer[data-r="start"]::after,.rr__layer[data-r="clear"]::after,.rr__layer[data-r="end"]::after,.rr__layer[data-r="pause"]::after,.rr__layer[data-r="lb"]::after{
 content:"";position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(94%,520px);height:calc(100% - 14px);z-index:0;pointer-events:none;
 background:var(--px-tack) 7px 7px/7px 7px no-repeat,var(--px-tack) calc(100% - 14px) 7px/7px 7px no-repeat,var(--px-tack) 7px calc(100% - 14px)/7px 7px no-repeat,var(--px-tack) calc(100% - 14px) calc(100% - 14px)/7px 7px no-repeat;
 outline:2px dashed rgba(90,54,32,.55);outline-offset:-9px}
.rr__layer[data-r="start"] .rr__kicker,.rr__layer[data-r="clear"] .rr__kicker,.rr__layer[data-r="end"] .rr__kicker,.rr__layer[data-r="lb"] .rr__kicker{color:#8a2e1e!important}
.rr__layer[data-r="start"] .rr__title,.rr__layer[data-r="clear"] .rr__title,.rr__layer[data-r="pause"] .rr__title,.rr__lbh{color:#2e1a10!important;text-shadow:2px 2px 0 rgba(150,100,50,.35)!important}
.rr__layer[data-r="start"] .rr__title em,.rr__layer[data-r="clear"] .rr__title em{color:#9a3226!important}
.rr__layer[data-r="start"] .rr__how,.rr__layer[data-r="clear"] .rr__break,.rr__layer[data-r="end"] .rr__break,.rr__layer[data-r="end"] .rr__rank,.rr__layer[data-r="end"] .rr__best,.rr__layer[data-r="start"] .rr__best,.rr__layer[data-r="start"] .rr__top10,.rr__layer[data-r="lb"] p,.rr__layer[data-r="lb"] li,.rr__layer[data-r="end"] .rr__streets,.rr__layer[data-r="end"] .rr__seed,.rr__save label{color:#3e2616!important}
.rr__layer[data-r="start"] .rr__how b{color:#9a3226!important}
.rr__layer[data-r="end"] .rr__big{color:#9a3226!important;text-shadow:2px 2px 0 rgba(150,100,50,.35)!important}
.rr__layer .rr__link{color:#f3e2b8!important;border-radius:0!important;border:2px solid #241410!important;background:#5a3620!important;box-shadow:2px 2px 0 rgba(20,10,6,.45)!important}
.rr__btn{border-radius:0!important;border:3px solid #241410!important;box-shadow:inset 0 3px 0 rgba(255,230,180,.25),inset 0 -4px 0 rgba(20,10,6,.35),3px 3px 0 rgba(20,10,6,.5)!important}
.rr__paper{border-radius:0!important;border:3px solid #3a2416!important;background-color:#efdfb6!important;box-shadow:0 0 0 2px #c9a874,4px 5px 0 rgba(10,6,4,.55),inset 0 0 18px rgba(140,90,40,.25)!important}
/* v0.3 final review: phone end card and leaderboard must fit the square stage */
.rr.is-narrow .rr__layer[data-r="end"],.rr.is-narrow .rr__layer[data-r="lb"]{padding:14px 18px!important;gap:2px!important}
.rr.is-narrow .rr__layer[data-r="end"] .rr__big{font-size:34px!important}
.rr.is-narrow .rr__layer[data-r="end"] .rr__btn,.rr.is-narrow .rr__layer[data-r="end"] .rr__link{min-height:36px!important}
.rr.is-narrow .rr__layer[data-r="end"] .rr__row{gap:6px!important}
.rr.is-narrow .rr__layer[data-r="lb"] .rr__list{max-height:132px;overflow:auto}
.rr__layer[data-r="lb"] .rr__list li{background:rgba(120,80,40,.14)!important;color:#3a2416!important}
.rr__layer[data-r="lb"] .rr__list li b,.rr__layer[data-r="lb"] .rr__list li em{color:#8a2e1e!important}
.rr__layer[data-r="lb"] .rr__list li.is-me{background:rgba(154,50,38,.22)!important;box-shadow:inset 0 0 0 2px #9a3226!important}
.rr__layer[data-r="lb"] .rr__myrank,.rr__layer[data-r="lb"] .rr__scope{color:#5a3a22!important}
/* v0.3 review round 2: keep card text inside the paper border, readable street results */
.rr__layer[data-r="start"],.rr__layer[data-r="clear"],.rr__layer[data-r="end"],.rr__layer[data-r="pause"],.rr__layer[data-r="lb"]{padding:22px 24px!important}
.rr__layer[data-r="clear"],.rr__layer[data-r="pause"]{justify-content:center!important}
.rr__streets li{border-radius:0!important;background:rgba(120,80,40,.16)!important;color:#5a3a22!important;border:1px solid rgba(90,54,32,.35)}
.rr__streets li b{color:#3a2416!important}
.rr__layer[data-r="end"] .rr__new{color:#8a2e1e!important}
.rr.is-wide .rr__layer[data-r="start"]{gap:4px!important;padding:18px 24px!important}
.rr.is-wide .rr__layer[data-r="start"] .rr__title{font-size:58px!important}
.rr.is-wide .rr__layer[data-r="start"] .rr__how{font-size:15px!important;line-height:1.35!important}
.rr.is-wide .rr__layer[data-r="start"] .rr__btn{min-height:42px!important;margin-top:2px!important}
/* v0.3.5: the start card carries the new cast line and the bonus street, so it sits a little tighter */
.rr.is-wide .rr__layer[data-r="start"]{padding:10px 24px!important;gap:3px!important}
.rr.is-wide .rr__layer[data-r="start"] .rr__title{font-size:50px!important;line-height:.95!important}
.rr.is-wide .rr__layer[data-r="start"] .rr__how{font-size:14px!important;line-height:1.3!important}
.rr.is-wide .rr__layer[data-r="start"] .rr__cast{font-size:12.5px;line-height:1.3}
/* v0.3.3: room for the cast line on the phone start card */
.rr.is-narrow .rr__layer[data-r="start"]{gap:3px!important;padding:8px 14px!important}
.rr.is-narrow .rr__layer[data-r="start"] .rr__cast{font-size:12px;line-height:1.25}
/* v0.3.5: phone start card carries the bonus-street line and the new cast names */
.rr.is-narrow .rr__layer[data-r="start"]{gap:2px!important;padding:6px 12px!important}
.rr.is-narrow .rr__layer[data-r="start"] .rr__title{font-size:34px!important;line-height:.92!important}
.rr.is-narrow .rr__layer[data-r="start"] .rr__how{font-size:11.5px!important;line-height:1.25!important}
.rr.is-narrow .rr__layer[data-r="start"] .rr__cast{font-size:11.5px;line-height:1.22}
.rr.is-narrow .rr__layer[data-r="start"] .rr__btn{min-height:38px!important;margin-top:0!important}
.rr.is-narrow .rr__layer[data-r="start"] .rr__row{flex-wrap:nowrap;gap:6px}
.rr.is-narrow .rr__layer[data-r="start"] .rr__best,.rr.is-narrow .rr__layer[data-r="start"] .rr__top10{white-space:nowrap}
.rr.is-narrow .rr__layer[data-r="start"] .rr__link{min-height:32px!important;padding:3px 10px!important;font-size:13px!important}
.rr.is-narrow .rr__layer[data-r="start"] .rr__best,.rr.is-narrow .rr__layer[data-r="start"] .rr__top10{font-size:10.5px!important;letter-spacing:0!important}
/* v0.3.5 wider desktop windows: a fitted container wider than the 16:9 stage fills edge to edge.
   The stage fills the container; zoom still comes from the height, so pixels are never stretched and the extra width shows more street. */
.rr.is-fit.is-widefit{max-width:none}
.rr.is-fit.is-widefit .rr__frame{width:100%}
.rr.is-fit.is-widefit .rr__stage,.rr.is-fit.is-widefit.is-wide .rr__stage{width:100%;height:100%;max-width:100%;aspect-ratio:auto}
/* v0.3.3 modal containers: when the mount element has a fixed height (opts.fit 'container', or auto-detected), the game fits inside it */
.rr.is-fit{height:100%;max-height:100%;display:flex;flex-direction:column;justify-content:center}
.rr.is-fit .rr__frame{flex:0 1 auto;min-height:0;height:100%;display:flex;justify-content:center}
.rr.is-fit .rr__stage,.rr.is-fit.is-wide .rr__stage,.rr.is-fit.is-narrow .rr__stage{height:100%;max-height:100%;width:auto;max-width:100%;margin:0 auto;aspect-ratio:var(--rr-ar,16/10)}
/* v0.3.4 phone in a modal: the stage fills the whole container (width and height); the world keeps the square phone framing
   (same zoom, same width of street) and the extra height is extended world above and below; touch buttons sit in that extra space */
.rr.is-fit.is-tall .rr__frame{width:100%}
.rr.is-fit.is-tall .rr__stage,.rr.is-fit.is-tall.is-narrow .rr__stage{width:100%;height:100%;max-width:100%;aspect-ratio:auto}
.rr,.rr__stage,.rr__layer{overscroll-behavior:contain}
/* v0.3.8 polish: ammo on desktop, 44 px touch pause, pause menu, copy seed link, Bojo on the start card, card text inside the paper */
.rr__ammo{align-items:center}
.rr__ammo em{margin-right:3px;font:400 13px/1 var(--rr-head);font-style:normal;letter-spacing:.1em;color:var(--rr-gold)}
.rr__ammo b{margin-left:4px;font:400 16px/1 var(--rr-head);letter-spacing:.06em;color:var(--rr-gold2)}
.rr.is-touch .rr__ammo em{display:none}
.rr:not(.is-touch) .rr__ammo{top:auto;bottom:10px;left:10px}
.rr.is-touch .rr__pause{min-width:44px;min-height:44px;font-size:15px}
.rr.is-touch .rr__ammo{top:56px}
.rr.is-touch.is-narrow .rr__hint{top:auto;bottom:96px;max-width:90%;padding:4px 9px;font-size:12px}
.rr__layer[data-r="end"] .rr__kicker,.rr__layer[data-r="clear"] .rr__kicker{max-width:min(calc(94% - 56px),460px);line-height:1.35;letter-spacing:.12em;text-wrap:balance}
.rr__seedrow{display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:2px 10px}
.rr__seedrow .rr__seed{user-select:text;-webkit-user-select:text;overflow-wrap:anywhere}
.rr__seedrow .rr__best{margin:0}
.rr__copy{min-height:28px;padding:3px 10px;cursor:pointer;font:400 13px/1 var(--rr-head);letter-spacing:.1em;text-transform:uppercase;color:#f3e2b8;background:#5a3620;border:2px solid #241410;border-radius:0;box-shadow:2px 2px 0 rgba(20,10,6,.45)}
.rr__copy.is-ok{background:#3f6b2a}
.rr__pauserow{margin-top:8px}
.rr__layer[data-r="pause"] .rr__link{min-width:116px;min-height:44px;font-size:16px}
.rr__layer[data-r="pause"] .rr__btn{min-height:46px!important}
.rr__hero{display:flex;align-items:center;justify-content:center;gap:12px}
.rr__bojo{display:block;flex:none;height:102px;width:auto;image-rendering:pixelated;filter:drop-shadow(3px 3px 0 rgba(20,10,6,.4))}
.rr__bojo[hidden]{display:none}
.rr.is-narrow .rr__bojo{height:68px}
.rr__herot{display:flex;flex-direction:column;align-items:center;gap:3px}
.rr__playrow{gap:6px 10px}
.rr__toprow{display:flex;flex-wrap:wrap;justify-content:center;gap:2px 10px;flex-basis:100%}
.rr.is-wide .rr__layer[data-r="start"] .rr__how{font-size:13.5px!important;line-height:1.28!important}
.rr.is-wide .rr__layer[data-r="start"]{padding:19px 24px!important;gap:2px!important}
.rr.is-narrow .rr__layer[data-r="start"]{padding:18px 16px!important}
.rr.is-narrow .rr__layer[data-r="start"] .rr__playrow{flex-wrap:wrap}
.rr.is-narrow .rr__layer[data-r="start"] .rr__toprow{flex-basis:100%}
.rr.is-narrow .rr__layer[data-r="start"] .rr__btn{min-width:150px}
.rr.is-narrow:not(.is-tall) .rr__layer[data-r="start"] .rr__how{font-size:11px!important;line-height:1.2!important}
.rr.is-narrow:not(.is-tall) .rr__layer[data-r="start"] .rr__cast{font-size:11px;line-height:1.16}
.rr.is-narrow:not(.is-tall) .rr__layer[data-r="start"] .rr__btn{min-height:36px!important}
.rr.is-narrow:not(.is-tall) .rr__layer[data-r="start"] .rr__playrow{row-gap:3px}
.rr.is-wide .rr__layer[data-r="end"] .rr__big{font-size:54px}
.rr.is-narrow:not(.is-tall) .rr__layer[data-r="end"]{padding:19px 24px 16px!important;gap:2px!important}
.rr.is-wide .rr__layer[data-r="end"]{padding:20px 24px!important}
.rr.is-narrow:not(.is-tall) .rr__layer[data-r="end"] .rr__kicker{font-size:10px;letter-spacing:.08em;max-width:100%}
.rr.is-narrow:not(.is-tall) .rr__layer[data-r="end"] .rr__big{font-size:30px!important}
.rr.is-narrow:not(.is-tall) .rr__layer[data-r="end"] .rr__rank{font-size:18px}
.rr.is-narrow:not(.is-tall) .rr__layer[data-r="end"] .rr__break{font-size:11px;line-height:1.3}
.rr.is-narrow:not(.is-tall) .rr__layer[data-r="end"] .rr__new{font-size:11px}
.rr.is-narrow:not(.is-tall) .rr__streets{gap:4px}
.rr.is-narrow:not(.is-tall) .rr__streets li{padding:2px 2px;font-size:10px;line-height:1.15}
.rr.is-narrow:not(.is-tall) .rr__streets li b{font-size:11px;line-height:1.15;white-space:nowrap;letter-spacing:-.01em;overflow:hidden;text-overflow:clip}
.rr.is-narrow:not(.is-tall) .rr__seedrow .rr__seed,.rr.is-narrow:not(.is-tall) .rr__seedrow .rr__best{font-size:11px;letter-spacing:.04em}
.rr.is-narrow:not(.is-tall) .rr__copy{min-height:26px;font-size:12px;padding:2px 8px}
.rr.is-narrow:not(.is-tall) .rr__save{gap:2px;margin-top:0}
.rr.is-narrow:not(.is-tall) .rr__save label{font-size:10px}
.rr.is-narrow:not(.is-tall) .rr__in,.rr.is-narrow:not(.is-tall) .rr__save .rr__btn{min-height:36px!important}
.rr.is-narrow:not(.is-tall) .rr__msg{min-height:0}
.rr.is-narrow:not(.is-tall) .rr__layer[data-r="end"] .rr__btn,.rr.is-narrow:not(.is-tall) .rr__layer[data-r="end"] .rr__link{min-height:36px!important}
.rr.is-narrow .rr__layer[data-r="end"] .rr__row .rr__btn{min-width:146px}
.rr.is-narrow .rr__layer[data-r="end"] .rr__row{flex-wrap:nowrap}
/* v0.3.10: start card copy is longer (four streets + Lawmen), so it sits a little tighter */
.rr.is-wide .rr__layer[data-r="start"]{padding:10px 24px!important}
.rr.is-wide .rr__layer[data-r="start"] .rr__how{line-height:1.18!important}
.rr.is-wide .rr__layer[data-r="start"] .rr__bojo{height:84px}
.rr.is-narrow .rr__layer[data-r="start"]{padding:18px 16px 4px!important}
.rr.is-narrow .rr__layer[data-r="start"] .rr__bojo{height:60px}
.rr.is-narrow.is-short .rr__layer[data-r="start"] .rr__how{line-height:1.06!important;font-size:11px!important}
.rr.is-narrow .rr__layer[data-r="start"] .rr__cast{line-height:1.12}
.rr.is-narrow .rr__layer[data-r="start"] .rr__btn{min-height:34px!important}
.rr.is-narrow .rr__layer[data-r="start"] .rr__link{min-height:28px!important}
.rr.is-narrow .rr__layer[data-r="start"] .rr__title{font-size:31px!important}
`;


/* ---------- v0.3 pixel art: everything drawn in code, no image files, no AI art ----------
 * The world is rendered to a low-res buffer (1 art pixel = PS world units), then scaled up with
 * nearest-neighbour so pixels stay crisp. Static tiles, parallax strips and sprite frames are
 * prerendered to offscreen canvases once. */
const PS = 2;                  // world units per art pixel
let PXK = 3;                   // device pixels per art pixel (integer => crisp)
const reducedMotion = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };
function mkCanvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); const g = c.getContext('2d'); g.imageSmoothingEnabled = false; return [c, g]; }
// draw a sprite-string grid: rows of palette keys, '.' = transparent
function paintRows(g, rows, pal, ox = 0, oy = 0) {
  for (let y = 0; y < rows.length; y++) { const r = rows[y]; for (let x = 0; x < r.length; x++) { const c = pal[r[x]]; if (!c) continue; g.fillStyle = c; g.fillRect(ox + x, oy + y, 1, 1); } }
}
function spriteFromRows(rows, pal) { const w = Math.max(...rows.map((r) => r.length)); const [c, g] = mkCanvas(w, rows.length); paintRows(g, rows, pal); return c; }
// add a 1px dark outline around opaque pixels
function outlineCanvas(src, color) {
  const [c, g] = mkCanvas(src.width + 2, src.height + 2); g.drawImage(src, 1, 1);
  const img = g.getImageData(0, 0, c.width, c.height), d = img.data, W = c.width, H = c.height;
  const solid = (x, y) => x >= 0 && y >= 0 && x < W && y < H && d[(y * W + x) * 4 + 3] > 0;
  const add = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { if (solid(x, y)) continue; if (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1)) add.push([x, y]); }
  g.fillStyle = color; for (const [x, y] of add) g.fillRect(x, y, 1, 1);
  return c;
}
const hex2rgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
function recolor(src, map) { // map: {fromHex: toHex}
  const [c, g] = mkCanvas(src.width, src.height); g.drawImage(src, 0, 0);
  const img = g.getImageData(0, 0, c.width, c.height), d = img.data;
  const ent = Object.entries(map).map(([a, b]) => [hex2rgb(a), hex2rgb(b)]);
  for (let i = 0; i < d.length; i += 4) { if (!d[i + 3]) continue; for (const [f, t] of ent) if (d[i] === f[0] && d[i + 1] === f[1] && d[i + 2] === f[2]) { d[i] = t[0]; d[i + 1] = t[1]; d[i + 2] = t[2]; break; } }
  g.putImageData(img, 0, 0); return c;
}
function flipCanvas(src) { const [c, g] = mkCanvas(src.width, src.height); g.translate(src.width, 0); g.scale(-1, 1); g.drawImage(src, 0, 0); return c; }

/* palette: warm golden-hour western */
const PAL = {
  ink: '#241410',
  // wood
  w0: '#3b2214', w1: '#5a3620', w2: '#7a4a2a', w3: '#9a6438', w4: '#b9824a', w5: '#d6a468',
  // dirt
  d0: '#4a2c1a', d1: '#6a4026', d2: '#8a5632', d3: '#a86c3e', d4: '#c4864e',
};

/* ---------- tiny 3x5 pixel font ---------- */
const FONT = {
  A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111', F: '111100110100100', G: '011100101101011',
  H: '101101111101101', I: '111010010010111', J: '001001001101010', K: '101101110101101', L: '100100100100111', M: '101111111101101', N: '101111111111101',
  O: '010101101101010', P: '110101110100100', Q: '010101101110011', R: '110101110101101', S: '011100010001110', T: '111010010010010', U: '101101101101101',
  V: '101101101101010', W: '101101111111101', X: '101101010101101', Y: '101101010010010', Z: '111001010100111',
  0: '111101101101111', 1: '010110010010111', 2: '110001010100111', 3: '110001010001110', 4: '101101111001001', 5: '111100110001110',
  6: '011100110101010', 7: '111001010010010', 8: '010101010101010', 9: '010101011001110',
  '!': '010010010000010', '.': '000000000000010', ':': '000010000010000', '-': '000000111000000', "'": '010010000000000', '?': '110001010000010', ' ': '000000000000000',
};
function textW(t, sc = 1) { return (t.length * 4 - 1) * sc; }
function pixText(g, t, x, y, color, sc = 1, shadow = null) {
  t = String(t).toUpperCase(); x = Math.round(x); y = Math.round(y);
  const draw = (dx, dy, col) => { g.fillStyle = col; for (let i = 0; i < t.length; i++) { const gl = FONT[t[i]] || FONT['?']; for (let k = 0; k < 15; k++) if (gl[k] === '1') g.fillRect(x + dx + (i * 4 + (k % 3)) * sc, y + dy + Math.floor(k / 3) * sc, sc, sc); } };
  if (shadow) draw(sc, sc, shadow);
  draw(0, 0, color);
}
function pixTextC(g, t, cx, y, color, sc = 1, shadow = null) { pixText(g, t, Math.round(cx - textW(String(t).toUpperCase(), sc) / 2), y, color, sc, shadow); }

/* ---------- character sprites (16 wide x 24 tall body grid, drawn facing right) ---------- */
// palette keys: o outline, h hat, H hat shade, b band, s skin, S skin shade, e eye, m mouth, c shirt, C shirt shade,
// v vest, p pants, P pants shade, k boots, n bandana, w white, g grey
const BASE_PAL = { o: '#241410', h: '#8a5a30', H: '#5e3a1c', b: '#2e1a10', s: '#e8b488', S: '#c48a60', e: '#241410', c: '#2f8f86', C: '#1f6660', v: '#6b4226', p: '#3b4a6b', P: '#283352', k: '#3a2416', n: '#c0392b', w: '#f4ead2', g: '#8a8a8a', y: '#e2c48e', r: '#c0392b' };
const BOJO_W = 20, BOJO_H = 32; // v0.3.6: bigger Bojo sprite (hitbox unchanged): 20 head rows + 8 body rows + 4 leg rows
const HEAD_BOJO = [ // push228 draft: Bojo redesign, profile facing right: dusty brown cowboy hat (t/T crown, u brim underside), long dark hair (a/A) falling from under the brim down the back, bald spot on the side (r/R/L) in the hair, heavy brow, clear eye, nose, full dark beard
  // v0.3.7: hatless rework, hand-placed: bald crown / high forehead on top (r/R) with a warm shine (L), long wild dark hair (a/A, strand q) down the back past the collar, heavy brow (g), eye with light dot (E/e), nose (n)
  // v0.3.7 v2: beard trimmed back (Mojo: too much beard covering the mouth and face): neat moustache (F) under the nose, clear mouth line (m), warm skin on the cheeks, around the mouth and on the chin, beard (F/f) sitting lower along the jaw and chin
  '........rrrrr.......',
  '......rrLLrrrr......',
  '.....rLLLrrrrrr.....',
  '....arLrrrrrrrr.....',
  '...aaarrrrrrrrrr....',
  '..Aaaaarrrrrraaaa...',
  '..AAaaaaaaaaaaaaaa..',
  '.AAaqaaaaaaaaaaaaa..',
  '.AAaqaaaaaaagggggga.',
  '.AAaqaaaaaaaggggggg.',
  '.AAaqaaaaaaaasEEess.',
  '.AAAaqaaaaaaassdssnn',
  '.AAAaqaaaaaaaassssnn',
  '..AAAaqaaaaaassssssn',
  '..AAAaqaaaaaaFFFFssn',
  '...AAAaaaaaaaasmmmss',
  '...AAaaaaaaaaasssss.',
  '....AaaaaaaFFFFFFFF.',
  '.....AaaaaFFFfFFFF..',
  '......aaaa.FFFFFF...',
];
const BOJO_TORSO = [ // v0.3.6: dark shaggy fur vest (v/V), pale shirt sleeves (w/W), hands (s/S), black gun belt (b) with a brass buckle (U), brown trousers (p/P)
  '.....vVvVFFFFvVvV...',
  '....vVvVvvFFvvVvVv..',
  '...wWvVvvVvvVvvVvWw.',
  '...wWWvVVvvVvVvVWWw.',
  '...wWWvvVvVvvVvvWWw.',
  '...sSwvVvVVvVVvvwSs.',
  '....Ssbbbbbbbbbbbs..',
  '.....pPbbbUUbbbPp...',
];
const BOJO_LEGS = {
 idle: ['.....ppp....pppp....', '.....ppp....pppp....', '.....kkk....kkkk....', '....kkkk...kkkkk....'],
 run0: ['....ppp......ppp....', '...ppp........ppp...', '..kkk..........kkk..', '.kkkk..........kkkk.'],
 run1: ['.....pppp..ppp......', '.....ppp....ppp.....', '....kkk......kkk....', '....kkkk....kkkk....'],
 run2: ['......pppppp........', '.....ppp..ppp.......', '.....kkk...kkk......', '....kkkk...kkkk.....'],
 run3: ['.....ppp...ppp......', '....ppp.....ppp.....', '...kkk.......kkk....', '..kkkk.......kkkk...'],
};
const HEAD_Z = [ // v0.3.5 placeholder: Z, Dirty Girls family styling, neutral colours, plain wide hat
  '................',
  '................',
  '.....hhhhh......',
  '.....hHhhh......',
  '.....hbbbb......',
  '..hhhhhhhhhhh...',
  '...ssssssss.....',
  '....sssssSSe....',
  '.....sSSSS......',
];
const HEAD_LAW = [ // v0.3.10: Lawman: campaign hat with a pinched crown and wide flat brim
  '................',
  '.....hh.hh......',
  '.....hHhhh......',
  '.....hbbbb......',
  '.hhhhhhhhhhhhh..',
  '...ssssssss.....',
  '....sssssSSe....',
  '....sssssSS.....',
  '.....sSSSS......',
];
const HEAD_SS = [ // push228 draft: Shotgun Shelly, the bounty hunter: flat-topped hat with a dented crown, wide brim, dark hair at the back
  '................',
  '....hhhhhhh.....',
  '....hhHHHhh.....',
  '....hhbbbbb.....',
  '.hhhhhhhhhhhhhh.',
  '..aaaaaaaaaaaa..',
  '..a.sssssssse...',
  '..a.sSSSSSSse...',
  '..aa.ssSSss.....',
];
const HEAD_BALD = [
  '................',
  '................',
  '................',
  '................',
  '.....sssss......',
  '....sssssss.....',
  '....sssssSSe....',
  '....sssssSS.....',
  '.....sSSSS......',
];
const HEAD_BRIM = [ // wide-brim hat
  '................',
  '.....hhhhh......',
  '.....hHhhh......',
  '.....hbbbb......',
  '..hhhhhhhhhhh...',
  '...ssssssss.....',
  '....sssssSSe....',
  '....sssssSS.....',
  '.....sSSSS......',
];
const HEAD_TALL = [ // tall-crown hat (Woody)
  '................',
  '................',
  '....hhhhhh......',
  '....hHhhhh......',
  '....hbbbbb......',
  '..hhhhhhhhhhh...',
  '....sssssSSe....',
  '....ssssSSS.....',
  '.....sSSSS......',
];
const HEAD_TOP = [ // top hat (Dr. Tripp)
  '.....hhhhhh.....',
  '.....hHhhhh.....',
  '.....hHhhhh.....',
  '.....hbbbbb.....',
  '...hhhhhhhhhh...',
  '....sssssss.....',
  '....sssssSSe....',
  '....sgsssSS.....',
  '.....sSSSSs.....',
];
const ACE_PAL = { h: '#1c1a1c', H: '#0e0d0f', b: '#2f62d0', B: '#4f86f0', c: '#1b1a1d', C: '#0f0e10', v: '#17161a', p: '#171619', P: '#0d0c0e', k: '#0c0b0d', n: '#111013', N: '#2a2830', u: '#2f62d0', U: '#4f86f0' };
const HEAD_ACE_WOODY = [ // tall-crown cowboy hat, blue ribbon, black bandana mask (Woody)
  '................',
  '................',
  '....hhhhhh......',
  '....hHhhhh......',
  '....hbbbbb......',
  '..hhhhhhhhhhh...',
  '....sssssSSe....',
  '....nnnnnNN.....',
  '.....nnnnN......',
];
const HEAD_ACE_BANANAS = [ // same tall-crown hat with the crown tilted / creased a little, blue ribbon, black bandana mask (Bananas)
  '................',
  '.....hhhhh......',
  '....hhHhhhh.....',
  '....hHhhhhh.....',
  '....hbbbbb......',
  '..hhhhhhhhhhh...',
  '....sssssSSe....',
  '....nnnnnNN.....',
  '.....nnnnN......',
];
const HEAD_ACE = [ // flat-crown cowboy hat, blue ribbon, black bandana mask (the other Aces)
  '................',
  '................',
  '....hhhhhhh.....',
  '....hbbbbbb.....',
  '..hhhhhhhhhhhh..',
  '...ssssssss.....',
  '...sssssssse....',
  '...nnnnnnNN.....',
  '....nnnnnN......',
];
const HEAD_FLAT = [ // flat dark hat + bandana (Aces, v0.3, unused since v0.3.3)
  '................',
  '................',
  '....hhhhhhh.....',
  '..hhhhhhhhhhhh..',
  '...ssssssss.....',
  '...sssssssse....',
  '...ssssssSS.....',
  '....nnnnnnn.....',
  '.....nnnnn......',
];
const TORSO = {
  idle: ['....cccccc......', '...Ccccccccv....', '...sCccccccv....', '...sCcccccc.....', '....ppppppp.....', '....ppppppp.....'],
  run: [
    ['....cccccc......', '..sCcccccccvs...', '..sCccccccc.s...', '....ccccccc.....', '....ppppppp.....', '....ppppppp.....'],
    ['....cccccc......', '...Ccccccccv....', '...sCccccccv....', '....Ccccccc.....', '....ppppppp.....', '....ppppppp.....'],
    ['....cccccc......', '...vcccccccCs...', '...vcccccccCs...', '....ccccccc.....', '....ppppppp.....', '....ppppppp.....'],
    ['....cccccc......', '...Ccccccccv....', '...sCccccccv....', '....Ccccccc.....', '....ppppppp.....', '....ppppppp.....'],
  ],
  jump: ['....cccccc......', '..sCcccccccvs...', '..s.cccccccv.s..', '....ccccccc.....', '....ppppppp.....', '....ppppppp.....'],
  fall: ['....cccccc......', '...Ccccccccvs...', '..sCccccccc.ss..', '....ccccccc.....', '....ppppppp.....', '....ppppppp.....'],
  hit: ['....cccccc......', '...Ccccccccv....', '..ssCccccccv....', '....Ccccccc.....', '....ppppppp.....', '....ppppppp.....'],
};
const LEGS = {
  idle: ['....pp..pp......', '....pp..pp......', '....kk..kk......', '...kkk..kkk.....'],
  run: [
    ['...pp....pp.....', '..pp......pp....', '.kk........kk...', 'kkk........kkk..'],
    ['....pp.pp.......', '....pp..pp......', '...kk....kk.....', '...kkk...kkk....'],
    ['.....pppp.......', '....ppp.pp......', '....kk...kk.....', '...kkk...kkk....'],
    ['....pp.pp.......', '...pp...pp......', '..kk.....kk.....', '.kkk.....kkk....'],
  ],
  jump: ['...ppp.ppp......', '...pp...pp......', '..kk.....kk.....', '..kkk....kk.....'],
  fall: ['....pp..pp......', '...pp....pp.....', '...kk.....kk....', '..kkk.....kkk...'],
  hit: ['...pp....pp.....', '..pp......pp....', '.kk........kk...', 'kkk........kkk..'],
};
// v0.3.6: Bojo is built from his own head / torso / leg tables (20 wide, 32 tall)
function buildBojo(pal) {
  const mkB = (lk, bob = 0) => {
    const [c, g] = mkCanvas(BOJO_W, BOJO_H);
    const rows = [...HEAD_BOJO, ...BOJO_TORSO, ...BOJO_LEGS[lk]];
    const rr2 = bob ? [...Array(bob).fill('.'.repeat(BOJO_W)), ...rows.slice(0, rows.length - bob)] : rows;
    paintRows(g, rr2, pal);
    return outlineCanvas(c, PAL.ink);
  };
  const out = { idle: [mkB('idle'), mkB('idle', 1)], run: [], jump: mkB('run1'), fall: mkB('run0'), hit: mkB('run0') };
  ['run0', 'run1', 'run2', 'run3'].forEach((k, i) => out.run.push(mkB(k, i % 2)));
  out.stun = out.hit;
  return out;
}
// build frames for a character: returns {idle:[c], run:[c..], jump:c, fall:c, hit:c, stun:c}
function buildChar(kind) {
  const isAce = kind === 'woody' || kind === 'bananas' || kind === 'ace';
  const head = { bojo: HEAD_BOJO, lawman: HEAD_LAW, z: HEAD_Z, sshelly: HEAD_SS, woody: HEAD_ACE_WOODY, bananas: HEAD_ACE_BANANAS, ace: HEAD_ACE, tripp: HEAD_TOP, patty: HEAD_BALD, vex: HEAD_BRIM, folk: HEAD_BRIM }[kind];
  let pal = { ...BASE_PAL };
  if (kind === 'bojo') { pal = { ...pal, s: '#c9a27e', S: '#a37e5c', d: '#7d5e42', n: '#e0be9a', a: '#3a281c', A: '#241810', L: '#f6dcbc', r: '#b08a66', R: '#9a7354', g: '#2a1c12', f: '#33241a', F: '#1a100c', G: '#4a382a', e: '#140c0a', E: '#e8dcc0', m: '#3a2416', v: '#3a2a20', V: '#5a4432', w: '#cfc6b0', W: '#a39a84', p: '#6b4a30', P: '#4a3220', k: '#3a2416', b: '#1e1612', U: '#a98a48', q: '#543c28', t: '#5c4a38', T: '#3e3024', u: '#2a211a', B: '#6b4a2a' }; return buildBojo(pal); } // v0.3.6: colours from the refs: dark fur vest, pale sleeves, brown trousers, black belt, huge dark beard
  if (isAce) pal = { ...pal, ...ACE_PAL }; // v0.3.3: every Ace wears all black, a black mask, blue straps and a blue hat ribbon
  if (kind === 'tripp') pal = { ...pal, h: '#2a2420', H: '#1a1614', b: '#6b2a3a', c: '#3d4a3a', C: '#2a342a', v: '#e6dcc4', p: '#3a3430', P: '#262220', g: '#bdbdbd' };
  if (kind === 'patty') pal = { ...pal, c: '#8e3b4f', C: '#64283a', v: '#efe3c4', p: '#5a2a38', P: '#3e1c26' };
  if (kind === 'vex') pal = { ...pal, h: '#1d1a17', H: '#100e0c', b: '#3f5d7a', c: '#3f5d7a', C: '#2a4058', v: '#2a2a2a', p: '#2c2722', P: '#1c1a17' };
  if (kind === 'folk') pal = { ...pal, h: '#5a4630', H: '#3e2e1e', c: '#6a6052', C: '#4a443a', v: '#4a3a2a' };
  if (kind === 'lawman') pal = { ...pal, h: '#8a7a5a', H: '#5e5238', b: '#2a2218', c: '#2c3a5a', C: '#1e2840', v: '#2a2420', p: '#8a7454', P: '#5e4e38', k: '#2e2016', n: '#7a2e26', y: '#f2c94c', Y: '#b8902a' }; // v0.3.10: campaign hat, dusty navy coat, tan trousers, brass star
  if (kind === 'z') pal = { ...pal, h: '#5e5346', H: '#403830', b: '#3a3028', c: '#6e6258', C: '#4c443c', v: '#d8ccb4', p: '#4a4038', P: '#332c26' }; // neutral; v0.3.6: Z is barefoot (see mk)
  if (kind === 'sshelly') pal = { ...pal, s: '#7d5136', S: '#573725', h: '#4a3a2c', H: '#30241a', b: '#2a2018', c: '#5a5048', C: '#3e3832', v: '#cfc4ae', p: '#3e3832', P: '#2a2622', a: '#2a1e18', n: '#7a2e26', D: '#3a2416', d: '#6b4426', q: '#1c1612', j: '#a98a48' }; // push228 draft: long brown duster, muted red neckerchief
  const mk = (torso, legs, bob = 0, extra = null) => {
    let tt = torso, lg = legs;
    if (isAce) { // blue bandolier (diagonal across the chest), blue suspenders hint, blue belt at the waist
      tt = torso.map((row, y) => row.split('').map((ch, x) => {
        if (y <= 3 && x === 4 + y && (ch === 'c' || ch === 'C' || ch === 'v')) return y % 2 ? 'U' : 'u';
        if (y === 4 && ch === 'p') return 'u';
        if (y === 5 && ch === 'p' && x === 7) return 'U';
        return ch;
      }).join(''));
      lg = legs.map((row, y) => (y === 0 ? row.replace(/p/g, 'P') : row));
    }
    if (kind === 'z') lg = legs.map((row, y) => (y === 1 ? row.replace(/p/g, 's') : y === 2 ? row.replace(/k/g, 's') : y === 3 ? row.replace(/k/g, 'S') : row)); // v0.3.6: barefoot (bare ankles and feet)
    if (kind === 'lawman') { // v0.3.10: dark vest over the coat, brass tin star on the chest
      tt = tt.map((row, y) => row.split('').map((ch, x) => (y >= 1 && y <= 4 && x >= 6 && x <= 9 && (ch === 'c' || ch === 'C') ? 'v' : ch)).join(''));
      tt[2] = tt[2].slice(0, 7) + 'yYy' + tt[2].slice(10);
    }
    if (kind === 'sshelly') { // push228 draft: long duster coat with belt, coat tails over the legs
      tt = ['.....nnnnn......', '....DdddddDq....', '...sDddvdddDq...', '...sDddddddDq...', '....DdddddDq....', '....qqqqqqqq....'];
      lg = ['....DdddddDq....', '....Ddd.ddDq....', '....pp...pp.....', '...kkk...kkk....'];
    }
    const rows = [...head.map((r) => r), ...tt, ...lg];
    // bob: shift body down by bob (used for idle breathing) -- keep feet fixed by dropping top blank rows
    let rr2 = rows;
    if (bob) rr2 = [...Array(bob).fill('................'), ...rows.slice(0, rows.length - bob)];
    const bojo = kind === 'bojo';
    const [c, g] = mkCanvas(bojo ? BOJO_W : 16, bojo ? BOJO_H : 24);
    if (bojo) { // body from the old 16-wide grid, shifted right by 2, feet stay at the bottom
      const body = rr2.slice(9); paintRows(g, body, pal, 2, BOJO_H - body.length);
      const headRows = bob ? [...Array(bob).fill('.'.repeat(BOJO_W)), ...HEAD_BOJO.slice(0, HEAD_BOJO.length - bob)] : HEAD_BOJO;
      paintRows(g, headRows, pal);
      const by = BOJO_H - body.length;
      g.fillStyle = pal.D; g.fillRect(7, by + 1, 1, 1); g.fillRect(10, by + 3, 1, 1); g.fillRect(6, by + 2, 1, 1); // worn, trail-dirty teal shirt
    } else paintRows(g, rr2, pal);
    if (extra) extra(g, pal);
    return outlineCanvas(c, PAL.ink);
  };
  const out = { idle: [mk(TORSO.idle, LEGS.idle), mk(TORSO.idle, LEGS.idle, 1)], run: [], jump: mk(TORSO.jump, LEGS.jump), fall: mk(TORSO.fall, LEGS.fall), hit: mk(TORSO.hit, LEGS.hit) };
  for (let i = 0; i < 4; i++) out.run.push(mk(TORSO.run[i], LEGS.run[i], i % 2));
  // stunned: hit pose + dizzy, drawn later
  out.stun = out.hit;
  // doctor extras: bag + wave frames
  if (kind === 'tripp') {
    const bag = (g) => { g.fillStyle = '#5a3620'; g.fillRect(11, 17, 5, 4); g.fillStyle = '#7a4a2a'; g.fillRect(11, 17, 5, 1); g.fillStyle = '#f4ead2'; g.fillRect(13, 18, 1, 2); g.fillRect(12, 18.5 | 0, 3, 1); };
    const wave = (up) => (g) => { bag(g); g.fillStyle = pal.c; if (up) { g.fillRect(13, 9, 2, 5); g.fillStyle = pal.s; g.fillRect(13, 7, 2, 2); } else { g.fillRect(13, 13, 3, 2); g.fillStyle = pal.s; g.fillRect(15, 12, 2, 2); } };
    out.idle = [mk(TORSO.idle, LEGS.idle, 0, wave(false)), mk(TORSO.idle, LEGS.idle, 0, wave(true)), mk(TORSO.idle, LEGS.idle, 0, wave(false)), mk(TORSO.idle, LEGS.idle, 1, wave(true))];
    out.run = out.idle;
  }
  if (kind === 'patty') { // bonnet
    const bon = (g) => { g.fillStyle = '#efe3c4'; g.fillRect(4, 3, 7, 3); g.fillRect(3, 5, 2, 4); g.fillStyle = '#8e3b4f'; g.fillRect(4, 6, 6, 1); };
    for (const k of ['idle', 'run']) out[k] = out[k].map((c) => { const [cc, g] = mkCanvas(c.width, c.height); g.drawImage(c, 0, 0); bon(g); return cc; });
  }
  return out;
}
let CHARS = null;
function ensureChars() { if (CHARS) return; CHARS = {}; for (const k of ['bojo', 'woody', 'bananas', 'ace', 'tripp', 'patty', 'vex', 'folk', 'z', 'sshelly', 'lawman']) CHARS[k] = buildChar(k); }

/* small effect sprites */
const FXS = {};
function ensureFx() {
  if (FXS.bang) return;
  FXS.bang = outlineCanvas(spriteFromRows(['.rrrr.', 'rrrrrr', 'rrwwrr', 'rrwwrr', 'rrwwrr', '.rrrr.', '..rr..', '..rr..', '......', '..rr..', '..rr..'], { r: '#e0302a', w: '#fff4dc' }), '#fff4dc');
  FXS.star = spriteFromRows(['..y..', '..y..', 'yyyyy', '.yyy.', '.y.y.'], { y: '#ffe27a' });
  FXS.spark = spriteFromRows(['..w..', '.www.', 'wwwww', '.www.', '..w..'], { w: '#fffbe8' });
  FXS.heart = outlineCanvas(spriteFromRows(['.rr.rr.', 'rrrrrrr', 'rrrrrrr', '.rrrrr.', '..rrr..', '...r...'], { r: '#e8453c' }), '#4a1010');
  FXS.heartOff = outlineCanvas(spriteFromRows(['.rr.rr.', 'rrrrrrr', 'rrrrrrr', '.rrrrr.', '..rrr..', '...r...'], { r: '#5a3a30' }), '#2a1810');
  FXS.bullet = outlineCanvas(spriteFromRows(['.yy.', 'yyyy', 'yyyy', 'cccc', 'cccc', 'cccc', 'cccc'], { y: '#e8c46a', c: '#b87333' }), '#2a1810');
  FXS.bulletOff = outlineCanvas(spriteFromRows(['.yy.', 'yyyy', 'yyyy', 'cccc', 'cccc', 'cccc', 'cccc'], { y: '#5a4a30', c: '#4a3a28' }), '#2a1810');
  FXS.taco = outlineCanvas(spriteFromRows(['....yyyyyy....', '..yyYYYYYYyy..', '.yYYYYYYYYYYy.', 'yYgggrrggYYgYy', 'yyyyyyyyyyyyyy', '.yyyyyyyyyyyy.', '..yyyyyyyyyy..'], { y: '#f0c050', Y: '#d89a30', g: '#6faa3c', r: '#c0392b' }), '#4a2a10');
  FXS.berry = outlineCanvas(spriteFromRows(['...ccc...', '...ccc...', '..ppppp..', '.pPpppPp.', '.pPpppPp.', '.pPPPPPp.', '.pPPPPPp.', '.pPPPPPp.', '..ppppp..'], { c: '#d8c39a', p: '#6b3a8a', P: '#9a5cc0' }), '#2a1030');
  FXS.bag = spriteFromRows(['..bbb..', '.bbbbb.', 'bbbbbbb', 'bbwbbbb', 'bbwwwbb', 'bbwbbbb', 'bbbbbbb'], { b: '#5a3620', w: '#f4ead2' });
}

/* ---------- world tiles, parallax and buildings (prerendered) ---------- */
function h32(n) { n = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); n ^= n >>> 13; n = Math.imul(n, 0xc2b2ae35); return ((n ^ n >>> 16) >>> 0) / 4294967296; }
const TILES = {};
function ensureTiles() {
  if (TILES.ground) return;
  // ground: 16x16 tile, dusty top with boardwalk planks, dirt below with pebbles
  {
    const [c, g] = mkCanvas(16, 16);
    g.fillStyle = '#8a5632'; g.fillRect(0, 0, 16, 16);
    g.fillStyle = '#c4864e'; g.fillRect(0, 0, 16, 5);
    g.fillStyle = '#d6a468'; g.fillRect(0, 0, 16, 1);
    g.fillStyle = '#a86c3e'; g.fillRect(0, 5, 16, 1);
    g.fillStyle = '#6a4026'; for (let x = 0; x < 16; x += 4) g.fillRect(x, 1, 1, 4); // plank seams
    g.fillStyle = '#5a3620'; g.fillRect(0, 6, 16, 1);
    for (let i = 0; i < 9; i++) { const x = Math.floor(h32(i * 7 + 1) * 16), y = 8 + Math.floor(h32(i * 13 + 5) * 8); g.fillStyle = i % 3 ? '#6a4026' : '#a86c3e'; g.fillRect(x, y, i % 2 ? 2 : 1, 1); }
    TILES.ground = c;
  }
  {
    const [c, g] = mkCanvas(16, 16);
    g.fillStyle = '#5a3620'; g.fillRect(0, 0, 16, 16);
    g.fillStyle = '#6a4026'; for (let i = 0; i < 7; i++) { const x = Math.floor(h32(i * 5 + 2) * 16), y = Math.floor(h32(i * 11 + 3) * 16); g.fillRect(x, y, 2, 1); }
    g.fillStyle = '#4a2c1a'; for (let i = 0; i < 5; i++) { const x = Math.floor(h32(i * 9 + 8) * 16), y = Math.floor(h32(i * 3 + 9) * 16); g.fillRect(x, y, 1, 1); }
    TILES.dirt = c;
  }
  {
    const [c, g] = mkCanvas(16, 16);
    g.fillStyle = '#3e2416'; g.fillRect(0, 0, 16, 16);
    g.fillStyle = '#4e2e1c'; for (let i = 0; i < 6; i++) { const x = Math.floor(h32(i * 5 + 12) * 16), y = Math.floor(h32(i * 11 + 13) * 16); g.fillRect(x, y, 2, 1); }
    TILES.deep = c;
  }
  // wood plank tile for crates / walls
  {
    const [c, g] = mkCanvas(8, 8);
    g.fillStyle = '#9a6438'; g.fillRect(0, 0, 8, 8);
    g.fillStyle = '#7a4a2a'; g.fillRect(0, 7, 8, 1); g.fillRect(0, 3, 8, 1);
    g.fillStyle = '#b9824a'; g.fillRect(0, 0, 8, 1); g.fillRect(0, 4, 8, 1);
    TILES.plank = c;
  }
}
function tileFill(g, tile, x, y, w, h) { // x,y,w,h in art pixels; pattern aligned to world
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  const tw = tile.width, th = tile.height;
  const sx = Math.floor(x / tw) * tw, sy = Math.floor(y / th) * th;
  for (let yy = sy; yy < y + h; yy += th) for (let xx = sx; xx < x + w; xx += tw) g.drawImage(tile, xx, yy);
  g.restore();
}

/* parallax strips: sky is a gradient drawn directly; mesas and far town are prerendered strips */
const PARA = {};
function ensurePara(streetN) {
  if (PARA.key === streetN) return;
  PARA.key = streetN;
  // mesas strip
  {
    const W = 512, H = 70; const [c, g] = mkCanvas(W, H);
    const R = rng(77 + streetN);
    // far range
    g.fillStyle = '#8c5a6e';
    for (let x = 0; x < W;) {
      const w = 40 + Math.floor(R() * 70), top = 18 + Math.floor(R() * 16), flat = R() < 0.6;
      for (let i = 0; i < w; i++) { const xx = (x + i) % W; let t = top; if (!flat) t = top + Math.abs(i - w / 2) * 0.5; else if (i < 6) t = top + (6 - i) * 2; else if (i > w - 6) t = top + (i - (w - 6)) * 2; g.fillRect(xx, Math.round(t), 1, H - t); }
      x += w - 4;
    }
    g.fillStyle = '#a86a74'; g.fillRect(0, 44, W, 2);
    // near mesas
    g.fillStyle = '#6e4256';
    for (let x = 10; x < W; x += 90 + Math.floor(R() * 80)) {
      const w = 50 + Math.floor(R() * 50), top = 30 + Math.floor(R() * 10);
      for (let i = 0; i < w; i++) { const xx = (x + i) % W; let t = top; if (i < 8) t = top + (8 - i) * 2.2; else if (i > w - 8) t = top + (i - (w - 8)) * 2.2; g.fillRect(xx, Math.round(t), 1, H - t); }
      g.fillStyle = '#824f60'; for (let i = 8; i < w - 8; i++) g.fillRect((x + i) % W, top, 1, 2); g.fillStyle = '#6e4256';
    }
    g.fillStyle = '#5a3648'; g.fillRect(0, 58, W, H - 58);
    PARA.mesas = c;
  }
  // far town strip: small silhouetted false-front buildings
  {
    const W = 640, H = 80; const [c, g] = mkCanvas(W, H);
    const R = rng(301 + streetN);
    let x = 0;
    const cols = [['#6a4438', '#4e3028', '#8a5a44'], ['#5e4a3a', '#44342a', '#7e644c'], ['#704838', '#523226', '#90604a']];
    while (x < W) {
      const w = 34 + Math.floor(R() * 30), h = 40 + Math.floor(R() * 26), top = H - h;
      const cc = cols[Math.floor(R() * cols.length)];
      g.fillStyle = cc[0]; g.fillRect(x, top + 6, w - 3, h - 6);
      g.fillStyle = cc[2]; g.fillRect(x - 1, top, w - 1, 7); // false front
      g.fillStyle = cc[1]; g.fillRect(x - 1, top + 6, w - 1, 1);
      // windows
      g.fillStyle = '#f2c27a'; for (let wx = x + 5; wx < x + w - 10; wx += 11) { g.fillRect(wx, top + 14, 4, 6); }
      g.fillStyle = cc[1]; g.fillRect(x + Math.floor(w / 2) - 3, H - 14, 6, 14);
      if (R() < 0.5) { g.fillStyle = '#3e2820'; g.fillRect(x + 2, top + 9, w - 6, 1); g.fillRect(x + 2, H - 16, w - 6, 2); } // porch roof line
      x += w + Math.floor(R() * 6);
    }
    PARA.town = c;
  }
}

/* mid-layer building facades behind the play area (from st.decor) */
function drawFacade(g, d, x, groundA) { // x in art px, groundA = ground line in art px
  const w = Math.round(d.w / PS);
  const style = Math.floor(h32(Math.round(d.x) * 3 + d.c) * 3);
  const h = 70 + Math.round((d.h - 130) / 110 * 16) + (style === 2 ? 12 : 0); // false front height 70..98 art px
  const top = groundA - h;
  const body = ['#8a5636', '#75502f', '#94613c', '#6b442c'][d.c % 4];
  const dark = '#3a2214', lite = '#b47e4c', shade = '#5a3620';
  const seed = Math.round(d.x);
  // side-wall shade on the right edge for depth
  g.fillStyle = 'rgba(20,10,6,.35)'; g.fillRect(x + w, top + 4, 2, h - 4);
  // body
  g.fillStyle = dark; g.fillRect(x - 1, top - 1, w + 2, h + 1);
  g.fillStyle = body; g.fillRect(x, top, w, h);
  // plank texture: vertical lines with slight tone variation
  for (let k = 0; k < w; k += 4) { const t = h32(seed + k); g.fillStyle = t < 0.3 ? 'rgba(255,220,160,.07)' : 'rgba(40,22,12,.22)'; g.fillRect(x + k + 3, top + 3, 1, h - 3); }
  g.fillStyle = lite; g.fillRect(x, top, w, 1);
  // false-front silhouette
  g.fillStyle = shade; g.fillRect(x - 2, top, w + 4, 6);
  g.fillStyle = lite; g.fillRect(x - 2, top, w + 4, 1);
  g.fillStyle = dark; g.fillRect(x - 2, top + 6, w + 4, 1);
  if (style === 1) { // stepped parapet
    g.fillStyle = dark; g.fillRect(x + Math.round(w * 0.2) - 1, top - 6, Math.round(w * 0.6) + 2, 7);
    g.fillStyle = body; g.fillRect(x + Math.round(w * 0.2), top - 5, Math.round(w * 0.6), 6);
    g.fillStyle = lite; g.fillRect(x + Math.round(w * 0.2) - 1, top - 6, Math.round(w * 0.6) + 2, 1);
    g.fillStyle = shade; g.fillRect(x + Math.round(w * 0.2), top - 3, Math.round(w * 0.6), 1);
  } else if (style === 2) { // peaked parapet
    const cx = x + Math.round(w / 2);
    for (let i = 0; i < 7; i++) { const hw = Math.round((i + 1) * w * 0.035) + 2; g.fillStyle = i === 0 ? lite : body; g.fillRect(cx - hw, top - 7 + i, hw * 2, 1); g.fillStyle = dark; g.fillRect(cx - hw - 1, top - 7 + i, 1, 1); g.fillRect(cx + hw, top - 7 + i, 1, 1); }
  } else { // corner posts
    g.fillStyle = shade; g.fillRect(x - 2, top - 3, 4, 4); g.fillRect(x + w - 2, top - 3, 4, 4);
    g.fillStyle = lite; g.fillRect(x - 2, top - 3, 4, 1); g.fillRect(x + w - 2, top - 3, 4, 1);
  }
  // sign board (painted marks only, no text or logos)
  if (d.sign || w > 60) {
    const sw = Math.min(w - 14, 38), sx = x + Math.round((w - sw) / 2), sy = top + 9;
    g.fillStyle = dark; g.fillRect(sx - 1, sy - 1, sw + 2, 8);
    g.fillStyle = '#e6d3ad'; g.fillRect(sx, sy, sw, 6);
    g.fillStyle = '#cdb98f'; g.fillRect(sx, sy + 5, sw, 1);
    const col = ['#7a2e1f', '#2f4a5a', '#3d4a2a'][d.c % 3];
    g.fillStyle = col; for (let k = 3; k < sw - 4; k += 5) g.fillRect(sx + k, sy + 2, 3, 2);
  }
  // upper windows with warm light
  const wy = top + (d.sign || w > 60 ? 19 : 12);
  for (let wx = x + 6; wx + 8 < x + w - 4; wx += 15) {
    g.fillStyle = dark; g.fillRect(wx - 1, wy - 1, 9, 12);
    g.fillStyle = shade; g.fillRect(wx - 2, wy + 11, 11, 1);
    g.fillStyle = '#f0b060'; g.fillRect(wx, wy, 7, 10);
    g.fillStyle = '#fbe0a4'; g.fillRect(wx, wy, 3, 4);
    g.fillStyle = '#c8783a'; g.fillRect(wx, wy + 7, 7, 3);
    g.fillStyle = dark; g.fillRect(wx + 3, wy, 1, 10); g.fillRect(wx, wy + 5, 7, 1);
  }
  // porch: striped awning, posts, door, windows on ground floor
  const ay = groundA - 27;
  for (let k = -3; k < w + 3; k++) { g.fillStyle = (Math.floor((k + 3) / 4) % 2) ? '#e2cfa2' : '#9a3a2a'; g.fillRect(x + k, ay, 1, 4); }
  g.fillStyle = dark; g.fillRect(x - 3, ay - 1, w + 6, 1); g.fillRect(x - 3, ay + 4, w + 6, 1);
  for (let k = -3; k < w + 3; k += 2) { g.fillStyle = (Math.floor((k + 3) / 4) % 2) ? '#e2cfa2' : '#9a3a2a'; g.fillRect(x + k, ay + 5, 2, 1); } // scalloped edge
  g.fillStyle = shade; for (let px = x + 2; px < x + w - 2; px += 20) { g.fillRect(px, ay + 6, 2, 21); g.fillStyle = lite; g.fillRect(px, ay + 6, 1, 21); g.fillStyle = shade; }
  // ground floor window(s)
  for (let wx = x + 7; wx + 8 < x + w - 5; wx += 18) {
    if (Math.abs(wx + 4 - (x + w / 2)) < 12) continue;
    g.fillStyle = dark; g.fillRect(wx - 1, groundA - 19, 9, 11);
    g.fillStyle = '#d89850'; g.fillRect(wx, groundA - 18, 7, 9);
    g.fillStyle = '#f6cf84'; g.fillRect(wx, groundA - 18, 3, 3);
    g.fillStyle = dark; g.fillRect(wx + 3, groundA - 18, 1, 9);
  }
  const dx = x + Math.round(w / 2) - 5;
  g.fillStyle = dark; g.fillRect(dx - 1, groundA - 22, 12, 22);
  g.fillStyle = '#4e301c'; g.fillRect(dx, groundA - 21, 10, 21);
  g.fillStyle = '#6a4428'; g.fillRect(dx + 1, groundA - 20, 8, 8); g.fillRect(dx + 1, groundA - 10, 8, 9);
  g.fillStyle = '#3a2416'; g.fillRect(dx + 1, groundA - 11, 8, 1);
  g.fillStyle = '#e2c48e'; g.fillRect(dx + 8, groundA - 11, 1, 1);
  // porch shadow on the boardwalk
  g.fillStyle = 'rgba(20,10,6,.3)'; g.fillRect(x - 3, groundA - 1, w + 6, 1);
}

/* ---------- scene pieces ---------- */
const A = (v) => Math.round(v / PS); // world -> art px
function drawSkyPx(g, AW, AH, camA) {
  // banded dusk gradient (pixel bands, not smooth)
  const bands = ['#3b2a5a', '#553468', '#76406a', '#9a4a62', '#bd5a54', '#d97048', '#ea8a44', '#f2a652', '#f6bf6a', '#f8d28a'];
  const horizon = A(GROUND) + 4;
  for (let i = 0; i < bands.length; i++) { const y0 = Math.round((i * horizon) / bands.length), y1 = Math.round(((i + 1) * horizon) / bands.length); g.fillStyle = bands[i]; g.fillRect(0, y0, AW, y1 - y0 + (i < bands.length - 1 ? 1 : 0)); }
  g.fillStyle = '#c9a06a'; g.fillRect(0, horizon, AW, AH - horizon);
  // sun
  const sx = Math.round(AW * 0.76 - camA * 0.03) % (AW + 40), sy = Math.round(horizon * 0.42);
  g.fillStyle = '#ffe2a0'; disk(g, sx, sy, 11); g.fillStyle = '#fff2cc'; disk(g, sx - 2, sy - 2, 6);
  // a few clouds
  g.fillStyle = 'rgba(255,214,170,.55)';
  for (let i = 0; i < 4; i++) { const cx = ((i * 97 + 30 - Math.round(camA * 0.05)) % (AW + 60) + AW + 60) % (AW + 60) - 30, cy = 10 + (i % 3) * 9; g.fillRect(cx, cy, 22, 2); g.fillRect(cx + 4, cy - 2, 12, 2); g.fillRect(cx + 3, cy + 2, 16, 1); }
}
function disk(g, cx, cy, r) { for (let y = -r; y <= r; y++) { const w = Math.floor(Math.sqrt(r * r - y * y)); g.fillRect(cx - w, cy + y, w * 2 + 1, 1); } }
function drawStrip(g, strip, AW, off, y) { const W = strip.width; let x = -(((off % W) + W) % W); while (x < AW) { g.drawImage(strip, Math.round(x), Math.round(y)); x += W; } }

function drawGroundPx(g, st, camA, AW, AH) {
  const gA = A(GROUND);
  for (const p of st.plats) {
    if (p.kind !== 'ground' && p.kind !== 'pit') continue;
    const x = A(p.x) - camA, w = Math.round(p.w / PS) + 1;
    if (x + w < -2 || x > AW + 2) continue;
    if (p.kind === 'ground') {
      // tile pattern aligned to world
      g.save(); g.beginPath(); g.rect(x, gA, w, AH - gA); g.clip();
      for (let yy = gA + 16; yy < AH; yy += 16) for (let xx = Math.floor((x + camA) / 16) * 16 - camA; xx < x + w; xx += 16) g.drawImage(TILES.dirt, xx, yy);
      for (let xx = Math.floor((x + camA) / 16) * 16 - camA; xx < x + w; xx += 16) g.drawImage(TILES.ground, xx, gA);
      g.restore();
      // edges at gaps: dark side faces
      g.fillStyle = PAL.ink; 
    } else {
      const py = A(p.y), wx0 = Math.round(p.x);
      // far wall of the ditch (the gap above the floor shows the backdrop otherwise)
      g.fillStyle = '#5a3620'; g.fillRect(x, gA, w, py - gA);
      g.fillStyle = '#6a4026'; for (let k = 2; k < w - 2; k += 3) { const hh = h32(Math.round(p.x) + k); if (hh < 0.5) g.fillRect(x + k, gA + 3 + Math.floor(hh * 30), 2, 1); }
      g.fillStyle = '#4a2c1a'; for (let k = 3; k < w - 3; k += 5) { const hh = h32(Math.round(p.x) * 3 + k); g.fillRect(x + k, gA + 6 + Math.floor(hh * 24), 1, 2); }
      g.fillStyle = 'rgba(10,6,4,.3)'; g.fillRect(x, gA, w, 3);
      // creek bed: darker damp earth
      g.save(); g.beginPath(); g.rect(x, py, w, AH - py); g.clip();
      for (let yy = py; yy < AH; yy += 16) for (let xx = Math.floor((x + camA) / 16) * 16 - camA; xx < x + w; xx += 16) g.drawImage(yy > py + 30 ? TILES.deep : TILES.dirt, xx, yy);
      g.fillStyle = 'rgba(20,10,6,.28)'; g.fillRect(x, py, w, AH - py);
      g.restore();
      // shallow water with ripples and sky glints
      g.fillStyle = '#3f5a66'; g.fillRect(x + 2, py + 1, w - 4, 6);
      g.fillStyle = '#557a84'; g.fillRect(x + 2, py + 1, w - 4, 2);
      g.fillStyle = '#7fa3a6'; for (let k = 4; k < w - 5; k += 7) { const o = Math.floor(h32(wx0 + k) * 3); g.fillRect(x + k, py + 2 + o, 3, 1); }
      g.fillStyle = '#f2d9a4'; for (let k = 6; k < w - 6; k += 13) g.fillRect(x + k, py + 2, 2, 1);
      // muddy bank at the waterline
      g.fillStyle = '#6a4026'; g.fillRect(x + 2, py + 7, w - 4, 1);
      g.fillStyle = '#8a6a4a'; for (let k = 3; k < w - 4; k += 6) if (h32(wx0 * 3 + k) < 0.6) g.fillRect(x + k, py + 8, 2, 1);
      // pebbles and rocks on the bed
      for (let k = 4; k < w - 5; k += 5) { const r0 = h32(wx0 + k * 7); if (r0 < 0.35) continue; const yy = py + 11 + Math.floor(h32(wx0 * 5 + k) * 14); g.fillStyle = PAL.ink; g.fillRect(x + k - 1, yy - 1, 4, 3); g.fillStyle = r0 < 0.7 ? '#8a6a52' : '#a88a68'; g.fillRect(x + k, yy, 2, 1); }
      // ditch walls: layered earth with roots
      for (const [wx, dir] of [[x, 1], [x + w - 4, -1]]) {
        g.fillStyle = '#5a3620'; g.fillRect(wx, gA, 4, py - gA);
        g.fillStyle = '#7a4a2a'; g.fillRect(dir > 0 ? wx : wx + 3, gA, 1, py - gA);
        g.fillStyle = '#3e2416'; for (let k = 4; k < py - gA - 2; k += 7) g.fillRect(wx + 1, gA + k, 2, 1);
        g.fillStyle = '#c4864e'; g.fillRect(wx, gA, 4, 1);
        g.fillStyle = PAL.ink; g.fillRect(dir > 0 ? wx - 1 : wx + 4, gA, 1, py - gA + 1);
      }
      g.fillStyle = PAL.ink; g.fillRect(x, py + 8, 1, 0);
      // shadow cast by the near lip
      g.fillStyle = 'rgba(10,6,4,.35)'; g.fillRect(x + 4, gA, w - 8, 2);
    }
  }
}
function outlinedRect(g, x, y, w, h, fill) { g.fillStyle = PAL.ink; g.fillRect(x - 1, y - 1, w + 2, h + 2); g.fillStyle = fill; g.fillRect(x, y, w, h); }
function drawCratePx(g, x, y, w, h) {
  outlinedRect(g, x, y, w, h, '#9a6438');
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  for (let yy = y; yy < y + h; yy += 8) for (let xx = x; xx < x + w; xx += 8) g.drawImage(TILES.plank, xx, yy);
  g.restore();
  g.fillStyle = '#c89058'; g.fillRect(x, y, w, 1);
  g.fillStyle = '#5a3620'; g.fillRect(x, y + h - 1, w, 1);
  // diagonal braces
  g.fillStyle = '#6e462e'; const n = Math.min(w, h) - 2; for (let i = 0; i < n; i++) { g.fillRect(x + 1 + Math.round((i * (w - 3)) / n), y + 1 + i, 1, 1); g.fillRect(x + w - 2 - Math.round((i * (w - 3)) / n), y + 1 + i, 1, 1); }
  g.fillStyle = '#3a2416'; for (const [nx, ny] of [[x + 1, y + 1], [x + w - 2, y + 1], [x + 1, y + h - 2], [x + w - 2, y + h - 2]]) g.fillRect(nx, ny, 1, 1);
}
function wheel(g, cx, cy, r) {
  g.fillStyle = PAL.ink; disk(g, cx, cy, r);
  g.fillStyle = '#7a4a2a'; disk(g, cx, cy, r - 1);
  g.fillStyle = '#5a3620'; disk(g, cx, cy, r - 3);
  g.fillStyle = '#b9824a'; g.fillRect(cx - r + 2, cy, r * 2 - 3, 1); g.fillRect(cx, cy - r + 2, 1, r * 2 - 3);
  g.fillStyle = '#d6a468'; g.fillRect(cx, cy, 1, 1);
}
function drawWagonPx(g, x, y, w, h, groundA) {
  const bedB = y + h - 7;
  outlinedRect(g, x, y, w, bedB - y, '#8a5632');
  g.fillStyle = '#b9824a'; g.fillRect(x, y, w, 1);
  g.fillStyle = '#5a3620'; for (let k = y + 3; k < bedB; k += 3) g.fillRect(x, k, w, 1);
  g.fillStyle = '#a86c3e'; for (let k = 5; k < w - 2; k += 7) g.fillRect(x + k, y + 1, 1, bedB - y - 1);
  if (w > 30) { wheel(g, x + 8, bedB + 1, 6); wheel(g, x + w - 8, bedB + 1, 6); }
  else { g.fillStyle = '#5a3620'; g.fillRect(x + 2, bedB, 2, groundA - bedB); g.fillRect(x + w - 4, bedB, 2, groundA - bedB); }
}
function drawRoofPx(g, x, y, w, groundA) {
  const h = groundA - y;
  outlinedRect(g, x, y, w, h, '#7a4c30');
  g.fillStyle = 'rgba(40,22,12,.3)'; for (let k = 4; k < w; k += 5) g.fillRect(x + k, y + 5, 1, h - 5);
  // parapet / roof cap
  g.fillStyle = PAL.ink; g.fillRect(x - 3, y - 3, w + 6, 5);
  g.fillStyle = '#5a3620'; g.fillRect(x - 2, y - 2, w + 4, 3);
  g.fillStyle = '#8a5a34'; g.fillRect(x - 2, y - 2, w + 4, 1);
  // windows
  for (let wx = x + 5; wx + 8 < x + w - 3; wx += 15) { g.fillStyle = PAL.ink; g.fillRect(wx - 1, y + 7, 9, 11); g.fillStyle = '#f0b868'; g.fillRect(wx, y + 8, 7, 9); g.fillStyle = '#f8dca0'; g.fillRect(wx, y + 8, 3, 3); g.fillStyle = PAL.ink; g.fillRect(wx + 3, y + 8, 1, 9); }
  // door
  const dx = x + Math.round(w / 2) - 4; g.fillStyle = PAL.ink; g.fillRect(dx - 1, groundA - 20, 10, 20); g.fillStyle = '#4a2c1a'; g.fillRect(dx, groundA - 19, 8, 19);
}
function drawPorchPx(g, x, y, w, groundA) {
  // posts + awning above
  g.fillStyle = '#4a2c1a'; g.fillRect(x + 2, y - 17, 2, 17); g.fillRect(x + w - 4, y - 17, 2, 17);
  g.fillStyle = PAL.ink; g.fillRect(x - 2, y - 21, w + 4, 5);
  g.fillStyle = '#7a2e1f'; g.fillRect(x - 1, y - 20, w + 2, 3);
  g.fillStyle = '#e6d3ad'; for (let k = 0; k < w + 2; k += 6) g.fillRect(x - 1 + k, y - 20, 3, 3);
  g.fillStyle = '#7a2e1f'; for (let k = 0; k < w + 2; k += 6) g.fillRect(x - 1 + k + 3, y - 20, 3, 3);
  // deck
  outlinedRect(g, x, y, w, 6, '#9a6438');
  g.fillStyle = '#c89058'; g.fillRect(x, y, w, 1);
  g.fillStyle = '#5a3620'; for (let k = 3; k < w; k += 4) g.fillRect(x + k, y + 1, 1, 4);
  g.fillStyle = '#5a3620'; g.fillRect(x, y + 5, w, 1);
  // support posts down to ground
  g.fillStyle = '#4a2c1a'; for (let px = x + 3; px < x + w - 3; px += 18) g.fillRect(px, y + 6, 2, groundA - y - 6);
}

/* boardwalk props: barrels, crates, hitching posts (visual only, placed in gaps between obstacles) */
function drawBarrelPx(g, x, y) { // x left, y bottom
  g.fillStyle = PAL.ink; g.fillRect(x, y - 13, 10, 13); g.fillRect(x + 1, y - 14, 8, 1);
  g.fillStyle = '#8a5632'; g.fillRect(x + 1, y - 13, 8, 12);
  g.fillStyle = '#a86c3e'; g.fillRect(x + 2, y - 13, 2, 12);
  g.fillStyle = '#6a4026'; g.fillRect(x + 4, y - 13, 1, 12); g.fillRect(x + 6, y - 13, 1, 12);
  g.fillStyle = '#3a3a3e'; g.fillRect(x + 1, y - 11, 8, 1); g.fillRect(x + 1, y - 4, 8, 1);
  g.fillStyle = '#6a6a70'; g.fillRect(x + 1, y - 11, 3, 1); g.fillRect(x + 1, y - 4, 3, 1);
  g.fillStyle = '#b9824a'; g.fillRect(x + 1, y - 14, 8, 1);
}
function drawSmallCratePx(g, x, y) {
  g.fillStyle = PAL.ink; g.fillRect(x, y - 10, 10, 10);
  g.fillStyle = '#9a6438'; g.fillRect(x + 1, y - 9, 8, 8);
  g.fillStyle = '#c89058'; g.fillRect(x + 1, y - 9, 8, 1);
  g.fillStyle = '#6e462e'; for (let i = 0; i < 8; i++) g.fillRect(x + 1 + i, y - 9 + i, 1, 1);
  g.fillStyle = '#7a4a2a'; g.fillRect(x + 1, y - 5, 8, 1);
}
function drawHitchPx(g, x, y) {
  g.fillStyle = PAL.ink; g.fillRect(x, y - 10, 3, 10); g.fillRect(x + 13, y - 10, 3, 10); g.fillRect(x - 1, y - 11, 18, 3);
  g.fillStyle = '#6e462e'; g.fillRect(x + 1, y - 8, 1, 8); g.fillRect(x + 13, y - 8, 1, 8);
  g.fillStyle = '#8a5a34'; g.fillRect(x - 1, y - 11, 18, 1); g.fillStyle = '#6e462e'; g.fillRect(x - 1, y - 9, 18, 1);
  g.fillStyle = '#d8c39a'; g.fillRect(x + 5, y - 8, 1, 3); g.fillRect(x + 6, y - 6, 3, 1); // rope loop
}
function drawPropsPx(g, st, camA, AW) {
  const gA = A(GROUND);
  const solid = st.plats.filter((p) => p.kind !== 'ground');
  for (let wx = -200; wx < st.width + 200; wx += 46) {
    const h = h32(Math.round(wx) * 7 + st.n * 131);
    if (h < 0.42) continue;
    const px = wx + Math.floor(h32(wx + 3) * 20);
    const x = A(px) - camA;
    if (x < -20 || x > AW + 4) continue;
    // skip if anything solid (pit, crate, wagon, roof, porch) is near, or near rings / Tripp / goal
    if (solid.some((p) => px + 20 > p.x - 6 && px - 4 < p.x + p.w + 6 && p.kind !== 'roof' && p.kind !== 'porch')) continue;
    const porch = solid.find((p) => (p.kind === 'roof' || p.kind === 'porch') && px + 16 > p.x && px < p.x + p.w);
    const yb = porch ? A(porch.y) + 1 : gA + 1;
    if (st.rings.some((rg) => Math.abs(rg.x - px) < rg.r + 70)) continue;
    if (st.tripp && Math.abs(st.tripp.x - px) < 30) continue;
    if (Math.abs(st.goalX - px) < 120 || px < st.start.x + 40) continue;
    if (st.cfg && st.cfg.horse && px > st.goalX - 120) continue; // open prairie past the town sign
    const t = h32(px * 11 + 5);
    if (t < 0.4) drawBarrelPx(g, x, yb);
    else if (t < 0.62) { drawBarrelPx(g, x, yb); if (!porch) drawSmallCratePx(g, x + 10, yb); }
    else if (t < 0.84) { if (porch) drawBarrelPx(g, x, yb); else drawHitchPx(g, x, yb); }
    else { drawSmallCratePx(g, x, yb); drawSmallCratePx(g, x + 3, yb - 10); }
  }
}
// v0.3.5 bonus street: the edge of town. A town sign, then open prairie beyond it.
function drawTownEdgePx(g, st, camA, AW, AH) {
  const gx = A(st.goalX) - camA, gA = A(GROUND);
  // prairie ground beyond the sign: grass over the dirt
  const px0 = Math.max(0, gx + 10);
  if (px0 < AW) {
    g.fillStyle = '#8f9a3c'; g.fillRect(px0, gA, AW - px0, 5);
    g.fillStyle = '#a8b04a'; g.fillRect(px0, gA, AW - px0, 2);
    g.fillStyle = '#6f7a2c';
    for (let x = px0 + 3; x < AW; x += 7) { g.fillRect(x, gA - 2, 1, 2); g.fillRect(x + 2, gA - 3, 1, 3); }
    for (let x = px0 + 9; x < AW; x += 23) { g.fillStyle = '#d8b24a'; g.fillRect(x, gA - 4, 1, 1); g.fillStyle = '#6f7a2c'; }
  }
  // sign posts and board
  const sx = gx - 22;
  g.fillStyle = PAL.ink; g.fillRect(sx, gA - 50, 4, 50); g.fillRect(sx + 40, gA - 50, 4, 50);
  g.fillStyle = '#6b4428'; g.fillRect(sx + 1, gA - 49, 2, 49); g.fillRect(sx + 41, gA - 49, 2, 49);
  outlinedRect(g, sx - 6, gA - 66, 56, 20, '#c9a066');
  pixTextC(g, 'NOW LEAVING', sx + 22, gA - 63, '#3a2416', 1, null);
  pixTextC(g, 'TOWN', sx + 22, gA - 55, '#3a2416', 1, null);
}
function drawPostOfficePx(g, st, camA) {
  const gx = A(st.goalX) - camA, gA = A(GROUND);
  const x = gx - 40, w = 80, top = gA - 78;
  outlinedRect(g, x, top, w, 78, '#8a5636');
  g.fillStyle = 'rgba(40,22,12,.25)'; for (let k = 5; k < w; k += 5) g.fillRect(x + k, top + 8, 1, 70);
  // false front + cornice
  g.fillStyle = PAL.ink; g.fillRect(x - 4, top - 8, w + 8, 9);
  g.fillStyle = '#a86a40'; g.fillRect(x - 3, top - 7, w + 6, 7);
  g.fillStyle = '#c89058'; g.fillRect(x - 3, top - 7, w + 6, 1);
  // sign
  g.fillStyle = PAL.ink; g.fillRect(x + 5, top + 4, w - 10, 12);
  g.fillStyle = '#f1e2bc'; g.fillRect(x + 6, top + 5, w - 12, 10);
  pixTextC(g, 'POST OFFICE', x + w / 2, top + 7, '#3a1e12');
  // windows
  for (const wx of [x + 8, x + w - 20]) { g.fillStyle = PAL.ink; g.fillRect(wx - 1, top + 22, 14, 16); g.fillStyle = '#f0b868'; g.fillRect(wx, top + 23, 12, 14); g.fillStyle = '#f8dca0'; g.fillRect(wx, top + 23, 5, 5); g.fillStyle = PAL.ink; g.fillRect(wx + 6, top + 23, 1, 14); g.fillRect(wx, top + 30, 12, 1); }
  // door
  g.fillStyle = PAL.ink; g.fillRect(gx - 8, gA - 30, 16, 30); g.fillStyle = '#4a2c1a'; g.fillRect(gx - 7, gA - 29, 14, 29); g.fillStyle = '#6e462e'; g.fillRect(gx - 5, gA - 27, 10, 11); g.fillStyle = '#e2c48e'; g.fillRect(gx + 4, gA - 15, 1, 2);
  // porch awning
  g.fillStyle = '#4a2c1a'; g.fillRect(x - 3, gA - 36, w + 6, 3);
  // flag pole with flag
  const fx = x + w + 8; g.fillStyle = PAL.ink; g.fillRect(fx, gA - 70, 2, 70); g.fillStyle = '#6e462e'; g.fillRect(fx, gA - 70, 1, 70);
  g.fillStyle = '#e2c48e'; g.fillRect(fx, gA - 72, 2, 2);
  g.fillStyle = PAL.ink; g.fillRect(fx + 2, gA - 70, 18, 11);
  g.fillStyle = '#b5432f'; g.fillRect(fx + 2, gA - 69, 17, 9);
  g.fillStyle = '#f1e2bc'; g.fillRect(fx + 5, gA - 67, 9, 1); g.fillRect(fx + 5, gA - 65, 9, 1); g.fillRect(fx + 5, gA - 63, 6, 1);
  pixTextC(g, 'FINISH', fx + 10, gA - 56, '#f1e2bc', 1, PAL.ink);
}

/* ---------- the game ---------- */
const instances = new Map();
export function mount(el, opts = {}) {
  if (!el) throw new Error('restraining-order-rush: mount(el) needs an element');
  if (instances.has(el)) return instances.get(el);
  const base = opts.assetBase ? new URL('assets/', new URL(String(opts.assetBase).replace(/\/?$/, '/'), location.href)) : new URL('./assets/', import.meta.url);
  const bestKey = opts.bestKey || BEST_KEY;
  const showSeedHint = !!opts.showSeedHint;
  // v0.3.8: a shared ?seed= link works even when the host does not pass opts.seed (opts.seedFromUrl: false turns this off)
  const urlSeed = (() => { if ((opts.seed != null && opts.seed !== '') || opts.seedFromUrl === false) return undefined; try { const v = new URLSearchParams(location.search).get('seed'); return v != null && v !== '' && isFinite(+v) ? +v : undefined; } catch { return undefined; } })();
  const seedOpt = opts.seed != null && opts.seed !== '' ? opts.seed : urlSeed;
  const fixedSeed = seedOpt != null && seedOpt !== '' && isFinite(+seedOpt);
  const newSeed = () => (fixedSeed ? (+seedOpt) >>> 0 : (Math.random() * 4294967296) >>> 0);
  let seed = newSeed(), streets = generateRun(seed);
  const pool = (Array.isArray(opts.listNames) && opts.listNames.length ? opts.listNames : LIST_NAMES).map((e) => (typeof e === 'string' ? { name: e, color: '#5a5248', look: 'plain' } : e)).slice(0, 4);
  const off = []; const on = (t, e, f, o) => { t.addEventListener(e, f, o); off.push(() => t.removeEventListener(e, f, o)); };
  const timers = new Set(); const later = (f, ms) => { const id = setTimeout(() => { timers.delete(id); f(); }, ms); timers.add(id); return id; };
  const styleEl = document.createElement('style'); styleEl.setAttribute('data-restraining-order', ''); styleEl.textContent = CSS; document.head.appendChild(styleEl);
  const audio = makeAudio(opts, base);
  el.innerHTML = '';
  const root = document.createElement('div'); root.className = 'rr'; root.dataset.rrState = 'idle';
  root.innerHTML = '<div class="rr__frame"><div class="rr__stage" tabindex="0" role="application" aria-label="Restraining Order Rush: run and jump Bojo to the post office. Stay out of the dashed rings and away from Woody, Bananas and the Aces. Arrow keys or WASD to move, Space, W or Up to jump, F or X for a warning shot, or use the on-screen buttons.">' +
    '<canvas class="rr__cv" data-r="cv" aria-hidden="true"></canvas>' +
    '<div class="rr__hud" data-r="hud" hidden><span class="rr__pill" data-r="streetlab">Street 1 of 3</span><span class="rr__pill rr__time" data-r="time">0.0</span><span class="rr__pill" aria-label="Health"><span class="rr__hearts" data-r="strikes"><i></i><i></i><i></i></span></span><span class="rr__pill" data-r="picklab">0</span><button type="button" class="rr__pause" data-r="pausebtn" aria-label="Pause">II</button></div>' +
    '<div class="rr__ammo" data-r="ammo" hidden aria-label="Warning shot ammo"><em>Shots</em><i></i><i></i><i></i><b data-r="ammon">1/3</b></div>' +
    '<div class="rr__touch" data-r="touch" hidden><div class="rr__pad"><button type="button" data-r="left" aria-label="Move left">&#9664;</button><button type="button" data-r="right" aria-label="Move right">&#9654;</button></div></div>' +
    '<button type="button" class="rr__jump" data-r="jump" hidden aria-label="Jump">JUMP</button>' +
    '<button type="button" class="rr__fire" data-r="fire" hidden aria-label="Warning shot (F)"><span>WARNING</span><small>SHOT</small></button>' +
    '<div class="rr__toast" data-r="toast" hidden></div>' +
    '<div class="rr__hint" data-r="hint" hidden></div>' +
    '<div class="rr__layer" data-r="start"><div class="rr__hero"><img class="rr__bojo" data-r="bojoart" alt="Bojo" width="84" height="136" decoding="async" hidden><div class="rr__herot"><p class="rr__kicker">Bojo mini game</p><h3 class="rr__title">Restraining<em>Order Rush</em></h3></div></div>' +
    '<p class="rr__how">Bojo has a restraining order on half the town, and a telegram to deliver. <b>Run and jump</b> him across four random streets to the post office, then a bonus street: ride out of town with Shelly with the Lawmen on your tail. Jump over Patty\'s and Vex\'s dashed rings or take the high road, and stay ahead of Woody, Bananas and the Aces. Grab tacos and berry water for bonus points. Visit Dr. Tripp for health and ammo, and fire a <b>warning shot</b> to scatter the chasers.</p>' +
    '<p class="rr__cast" data-r="cast"><b>Woody</b> and <b>Bananas</b>, the Aces. Bananas: eager Ace. Sticks close to Woody. Has to be told to wait. <b>Z</b> holds a restraining order too. <b>Shotgun Shelly</b>, bounty hunter, chases Bojo.</p>' +
    
    '<div class="rr__row rr__playrow"><button type="button" class="rr__btn rr__play" data-r="play">Tap to play</button><button type="button" class="rr__link" data-r="lbopen0">Leaderboard</button><div class="rr__toprow"><p class="rr__top10" data-r="top"></p><p class="rr__best" data-r="best0"></p></div></div></div>' +
    '<div class="rr__layer" data-r="list" hidden><div class="rr__paper"><p class="rr__kicker" style="color:#6b5a41" data-r="listk">Street 1 of 3</p><h3>Bojo\'s list</h3><p>"I got a whole list." Stay out of their rings: jump over them or go around.</p><ul class="rr__lnames" data-r="lnames"></ul><p data-r="listnote"></p></div>' +
    '<button type="button" class="rr__btn" data-r="go">Go</button></div>' +
    '<div class="rr__layer" data-r="clear" hidden><p class="rr__kicker" data-r="cleark">Street 1 delivered</p><h3 class="rr__title" style="font-size:clamp(32px,10cqw,56px)">Telegram<em>delivered!</em></h3><p class="rr__break" data-r="clearmsg"></p>' +
    '<button type="button" class="rr__btn rr__next" data-r="nextst">Next street</button></div>' +
    '<div class="rr__layer" data-r="end" hidden><p class="rr__kicker" data-r="endk">Run over</p><p class="rr__big" data-r="endscore">0</p><p class="rr__rank" data-r="endrank"></p><p class="rr__break" data-r="endline"></p><p class="rr__new" data-r="endnew" hidden>New best!</p>' +
    '<ol class="rr__streets" data-r="streetlist"></ol><p class="rr__break" data-r="breakdown"></p><div class="rr__seedrow"><p class="rr__seed" data-r="seedlab"></p><p class="rr__best" data-r="best1"></p><button type="button" class="rr__copy" data-r="copyseed" aria-label="Copy a link to replay this street seed">Copy seed link</button></div>' +
    '<form class="rr__save" data-r="save" autocomplete="off" novalidate><label>Save your score</label><div class="rr__saveRow"><input class="rr__in" data-r="name" type="text" maxlength="16" placeholder="Your name" aria-label="Your name, up to 16 characters" autocomplete="off" spellcheck="false" enterkeyhint="send" /><button type="submit" class="rr__btn" data-r="submit">Save</button></div><p class="rr__msg" data-r="savemsg" aria-live="polite"></p></form>' +
    '<div class="rr__row"><button type="button" class="rr__btn" data-r="again">Play again</button><button type="button" class="rr__link" data-r="lbopen1">Leaderboard</button></div></div>' +
    '<div class="rr__layer" data-r="lb" hidden role="dialog" aria-label="Restraining Order Rush leaderboard"><p class="rr__kicker">Restraining Order Rush</p><h3 class="rr__lbh">Leaderboard</h3><p class="rr__scope" data-r="lbscope"></p>' +
    '<p class="rr__lbmsg" data-r="lbmsg" hidden></p><ol class="rr__list" data-r="lblist"></ol><p class="rr__myrank" data-r="myrank"></p><div class="rr__row"><button type="button" class="rr__btn" data-r="lbback">Back</button></div></div>' +
    '<div class="rr__layer" data-r="pause" hidden><h3 class="rr__title" style="font-size:clamp(30px,9cqw,48px)">Paused</h3><button type="button" class="rr__btn" data-r="resume">Resume</button><div class="rr__row rr__pauserow"><button type="button" class="rr__link" data-r="restart">Restart</button><button type="button" class="rr__link" data-r="mute" aria-pressed="false">Mute</button></div></div>' +
    '</div></div><p class="rr__sr" aria-live="polite" data-r="sr"></p>';
  el.appendChild(root);
  const q = (n) => root.querySelector('[data-r="' + n + '"]');
  const stage = root.querySelector('.rr__stage'), cv = q('cv'), g = cv.getContext('2d');
  const E = { left: q('left'), hud: q('hud'), toast: q('toast'), hint: q('hint'), start: q('start'), list: q('list'), clear: q('clear'), end: q('end'), pause: q('pause'), lb: q('lb'), strikes: [...q('strikes').children], ammo: [...q('ammo').querySelectorAll('i')], ammoBox: q('ammo'), ammoN: q('ammon'), fire: q('fire'), touch: q('touch'), jump: q('jump'), left: q('left'), right: q('right') };
  const say = (t) => { q('sr').textContent = t; };
  const getBest = () => { try { const v = localStorage.getItem(bestKey); return v == null || v === '' ? null : +v; } catch { return null; } };
  const setBest = (v) => { try { localStorage.setItem(bestKey, String(v)); } catch {} };
  const showBest = () => { const b = getBest(); q('best0').textContent = b != null ? 'Best: ' + fmtScore(b) : ''; };
  showBest();

  // ----- state -----
  let state = 'idle', raf = 0, lastT = 0, street = 0, st = null, runId = 0, time = 0, strikes = 0, pickups = 0, streetStrikes = 0, results = [], busted = false;
  let view = { s: 1, camX: 0, cw: 0, ch: 0, dpr: 1, VW: 800 }, shake = 0, anim = 0, bustT = 0;
  const bojo = { x: 130, y: GROUND, vx: 0, vy: 0, face: 1, onGround: true, coyote: 0, buffer: 0, jumping: false, jumpHeld: false, immune: 0, stepPh: 0, safe: { x: 130, y: GROUND }, safeT: 0, plat: null };
  const keys = new Set(), touch = { left: false, right: false };
  let lastRing = null, auto = null, frozen = false, events = [], ammo = START_AMMO, shotFx = null, helps = 0, jumpQueued = false;
  const frames = [];
  const setState = (s) => { state = s; root.dataset.rrState = s; };
  const ev = (e) => { events.push({ t: +time.toFixed(2), ...e }); if (events.length > 80) events.shift(); };

  // height of the touch-controls band at the bottom of the stage (css px); estimated before the buttons are shown
  function touchBandCss() {
    const sr = stage.getBoundingClientRect(); let top = Infinity;
    for (const b of [E.jump, E.fire, E.left]) { if (b.hidden) continue; const br = b.getBoundingClientRect(); if (br.height) top = Math.min(top, br.top); }
    if (isFinite(top) && sr.height) return Math.max(0, sr.bottom - top) + 8;
    return Math.min(sr.height * 0.2, 92);
  }
  // push269: touch phone (not desktop / touch-screen laptops at desktop size)
  const P269_PORTRAIT_VW = 420;
  let p269ZoomOut = false;
  function p269Phone() {
    try {
      if (!matchMedia('(pointer: coarse)').matches) return false;
      const w = window.innerWidth, h = window.innerHeight;
      if (w >= 900 && h > 520) return false;
      return true;
    } catch { return false; }
  }
  function resize() {
    const r = stage.getBoundingClientRect(); const cw = Math.max(1, r.width), ch = Math.max(1, r.height);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
    root.classList.toggle('is-narrow', root.clientWidth < 420); root.classList.toggle('is-wide', root.clientWidth >= 520);
    // v0.3.4: phone-width game fitted in a container taller than it is wide -> fill it.
    // v0.3.4 tall fix: zoom from the HEIGHT: the play area (sky to ditch floor) fills the stage down to the touch-controls band
    const tall = root.classList.contains('is-fit') && root.clientWidth < 520 && ch > cw * 1.02;
    root.classList.toggle('is-tall', tall);
    const wideFit = root.classList.contains('is-fit') && !tall && root.clientWidth >= 520; // any fitted desktop-width container fills edge to edge
    root.classList.toggle('is-widefit', wideFit);
    let s = ch / VH;
    if (tall) {
      const band = touchBandCss();                       // touch-controls band at the bottom (css px)
      const playH = ch - band;
      s = playH / (GROUND + PIT_D + 24);                 // world y 0 .. ditch floor + margin fits in the play area
      // push269: mobile portrait only - pull the camera back so at least ~640 world units of street (road + obstacles ahead) fit across
      if (p269Phone()) {
        const sWide = cw / P269_PORTRAIT_VW;
        if (sWide < s) { s = sWide; p269ZoomOut = true; } else p269ZoomOut = false;
      } else p269ZoomOut = false;
    } else p269ZoomOut = false;
    const VW = cw / s;
    view = { s, camX: view.camX, cw, ch, dpr, VW, tall, VHx: ch / s };
    root.classList.toggle('is-short', ch < 380);
    draw();
  }
  // v0.3.3: fit inside a modal / fixed-height container. opts.fit: 'auto' (default) | 'container' | 'window'.
  const fitMode = opts.fit || 'auto';
  let naturalH = 0; // root height when not fitted (measured while unfitted)
  function hostLimitsHeight() {
    if (fitMode === 'window') return false;
    if (el.clientHeight <= 0) return root.classList.contains('is-fit') && fitMode === 'container';
    if (fitMode === 'container') return true;
    // auto: a mount element (or a clipping ancestor) that is shorter than the game's natural height limits it
    const fitted = root.classList.contains('is-fit');
    if (!fitted) naturalH = root.offsetHeight;
    const need = naturalH || root.offsetHeight;
    for (let n = el, k = 0; n && n !== document.body && n !== document.documentElement && k < 4; n = n.parentElement, k++) {
      if (n.clientHeight <= 0) continue;
      const cs = getComputedStyle(n);
      const clips = n === el || /(auto|scroll|hidden|clip)/.test(cs.overflowY) || cs.position === 'fixed';
      if (clips && n.clientHeight + 1 < need) return true;
      // v0.3.4: phone-width game inside a clipping container that is taller than the game (e.g. a full-screen modal): fill it
      if (clips && root.clientWidth < 520 && n.clientHeight > need + 1) return true;
    }
    return false;
  }
  function applyFit() {
    const fit = hostLimitsHeight();
    root.classList.toggle('is-fit', fit);
    const narrow = root.clientWidth < 420, wide = root.clientWidth >= 520;
    root.style.setProperty('--rr-ar', narrow ? '1/1' : wide ? '16/9' : '16/10');
  }
  function remeasure() { if (!instances.has(el)) return; applyFit(); resize(); }
  // run after layout, not inside the ResizeObserver callback, so fitting never triggers a ResizeObserver loop warning
  const remeasureSoon = () => { requestAnimationFrame(() => remeasure()); };
  // a container that starts hidden (display:none modal) has size 0; re-measure when it gets a size or becomes visible
  const roHost = typeof ResizeObserver === 'function' ? new ResizeObserver(() => remeasureSoon()) : null; if (roHost) { roHost.observe(el); if (el.parentElement) roHost.observe(el.parentElement); }
  off.push(() => roHost && roHost.disconnect());
  const moHost = typeof MutationObserver === 'function' ? new MutationObserver(() => remeasureSoon()) : null;
  if (moHost) { for (let n = el, k = 0; n && k < 4; n = n.parentElement, k++) moHost.observe(n, { attributes: true, attributeFilter: ['style', 'class', 'hidden', 'open'] }); }
  off.push(() => moHost && moHost.disconnect());
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => remeasureSoon()) : null; ro && ro.observe(stage); off.push(() => ro && ro.disconnect()); on(window, 'resize', remeasureSoon);

  let controlsOn = false;
  const coarse = () => { try { return matchMedia('(pointer: coarse)').matches || matchMedia('(any-pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches; } catch { return false; } };
  const tcMode = opts.touchControls || 'auto';
  let touchSeen = tcMode === 'always' || (tcMode === 'auto' && coarse());
  const showControls = (v) => { controlsOn = !!v; const show = controlsOn && touchSeen; root.classList.toggle('is-touch', touchSeen); E.fire.hidden = !show; E.ammoBox.hidden = !controlsOn; E.touch.hidden = !show; E.jump.hidden = !show; }; // v0.3.8: ammo shows on desktop too
  const sawTouch = () => { if (touchSeen || tcMode === 'never') return; touchSeen = true; showControls(controlsOn); };
  on(window, 'touchstart', sawTouch, { passive: true, capture: true });
  on(window, 'pointerdown', (e) => { if (e.pointerType === 'touch') sawTouch(); }, { capture: true });

  // ----- v0.3.2 run callbacks + music -----
  // A run is active from startRun() until finish() (game over) or unmount. onRunStart / onRunEnd fire once per run.
  let runActive = false, unfocused = false;
  const runLog = [];
  const inRun = () => state === 'list' || state === 'play' || state === 'paused' || state === 'clear' || state === 'busted';
  function musicHoldCheck() { if (runActive) { const h = state === 'paused' || unfocused || document.hidden; audio.music.hold(h); audio.voices.hold(h); } }
  function runStartCb() {
    runActive = true;
    unfocused = typeof document.hasFocus === 'function' ? !document.hasFocus() : false;
    audio.music.start(); musicHoldCheck();
    audio.voices.load(); // v0.3.7: voice clips load on the first run start, not on mount
    runLog.push({ ev: 'start', runId });
    try { opts.onRunStart && opts.onRunStart(); } catch {}
  }
  function runEndCb(reason) {
    if (!runActive) return;
    runActive = false;
    audio.music.stop();
    audio.voices.stop();
    const info = { score: scoreOf().score, reason };
    runLog.push({ ev: 'end', runId, ...info });
    try { opts.onRunEnd && opts.onRunEnd(info); } catch {}
  }

  // ----- run flow -----
  function startRun(keepSeed) {
    runEndCb('restart'); // safety: a run still active is closed first, so callbacks stay paired
    audio.unlock(); audio.play('click', 0.6);
    if (keepSeed === true) streets = generateRun(seed, pool); // v0.3.8 pause menu Restart: same streets again
    else if (runId > 0 || !fixedSeed) { seed = newSeed(); streets = generateRun(seed, pool); }
    runId++; street = 0; time = 0; strikes = 0; pickups = 0; results = []; busted = false; ammo = START_AMMO; helps = 0; shotFx = null; bustT = 0; resetSave();
    E.start.hidden = true; E.end.hidden = true; E.lb.hidden = true; E.pause.hidden = true; E.clear.hidden = true;
    nextStreet();
    runStartCb();
  }
  let riding = false, mounted = false, dismountT = 0;
  let introT = 0, introX = 0; // bonus street intro: Bojo whistles, Shelly gallops in from behind, he hops on
  let escapeT = 0, escapeCam = 0; // bonus street ending: they ride past the town sign into open prairie (camera holds on the sign) // bonus street: Bojo rides Shelly
  function resetBojo(x, y) {
    Object.assign(bojo, { x, y, vx: 0, vy: 0, face: 1, onGround: true, coyote: 0, buffer: 0, jumping: false, immune: 0, safe: { x, y }, safeT: 0, plat: null });
  }
  function nextStreet() {
    street++;
    if (street > STREETS) return finish(false);
    st = streets[street - 1];
    riding = !!(st.cfg && st.cfg.horse); mounted = riding; dismountT = 0; introT = 0; escapeT = 0;
    rideRun = riding ? HORSE_RUN : RUN; rideJump = riding ? HORSE_JUMP_V : JUMP_V;
    streetStrikes = 0;
    resetBojo(st.start.x, st.start.y);
    st.picks.forEach((p) => { p.got = false; }); st.tripp.used = false;
    st.chasers.forEach((c, i) => Object.assign(c, { x: -70 - i * 64, y: GROUND, vx: 0, vy: 0, onGround: true, state: 'chase', t: 0, stun: 0, stuck: 0, grace: 2.2 + i * 0.5 }));
    view.camX = bojo.x - view.VW * camFrac();
    showList();
  }
  // where Bojo sits across the view (fraction from the left). Tall phone modal: narrower view, so follow his running
  // direction with look-ahead ahead of him and keep ~60% of the width behind him so chasers are seen before they reach him.
  let camDir = 1;
  function camFrac() {
    if (!view.tall) return 0.34;
    if (bojo.vx > 30) camDir = 1; else if (bojo.vx < -30) camDir = -1;
    return camDir >= 0 ? 0.62 : 0.42;
  }
  function showList() {
    setState('list'); E.hud.hidden = true; showControls(false); E.hint.hidden = true; E.toast.hidden = true;
    q('listk').textContent = 'Street ' + street + ' of ' + STREETS;
    const ul = q('lnames'); ul.textContent = '';
    const names = st.rings;
    names.forEach((p) => { const li = document.createElement('li'); if (p.nameless) li.classList.add('is-nameless'); const tok = document.createElement('span'); tok.className = 'rr__tok'; const i = document.createElement('i'); i.style.setProperty('--c', p.color || '#5a5248'); tok.appendChild(i); const s = document.createElement('span'); s.textContent = p.nameless ? 'A townsfolk (nameless)' : p.name; li.append(tok, s); ul.appendChild(li); });
    q('listnote').textContent = street === 5 ? 'Bonus street: Bojo whistles for Shelly and they ride out of town! Shelly is faster and clears the wide ditches and fences. The Lawmen lead the chase on foot, with Woody, Bananas, the Aces and Shotgun Shelly behind. If they catch up, Bojo tumbles off, and Shelly trots back so he can climb on again.' : (street === 1 ? 'Hold left or right to run, tap jump. Woody leads the chase. ' : street === 2 ? 'Longer street, more gaps, and Z\'s ring. Bananas leads the chase. ' : street === 3 ? 'Street 3: the most gaps and the fastest Aces. Shotgun Shelly leads the chase. ' : 'Street 4: a harder town street. Woody leads the chase again. ') + 'Woody, Bananas and ' + st.cfg.aces + (st.cfg.aces === 1 ? ' Ace are' : ' Aces are') + ' after Bojo.' + (street >= 2 ? ' Shotgun Shelly too.' : '') + ' Dr. Tripp waits somewhere on the street with health and ammo.';
    E.list.hidden = false; E.clear.hidden = true;
    say('Street ' + street + '. On Bojo\'s list: ' + names.map((p) => p.name).filter(Boolean).join(', '));
    draw(); loop();
    try { q('go').focus({ preventScroll: true }); } catch {}
  }
  const PATTY_POOL = ['patty_01', 'patty_02', 'patty_03', 'patty_04'], TRIPP_POOL = ['dr_tripp_01', 'dr_tripp_02', 'dr_tripp_03', 'dr_tripp_04', 'dr_tripp_05', 'dr_tripp_06']; // v0.3.7 final voice pools
  const vRR = {}; const vTurn = (k, pool) => { const i = vRR[k] || 0; vRR[k] = (i + 1) % pool.length; return pool[i]; }; // v0.3.7: alternate clips in a pool, no immediate repeat
  // v0.3.9 pools
  const SS_POOL = ['shotgun_shelly_01', 'shotgun_shelly_02', 'shotgun_shelly_03', 'shotgun_shelly_04'];
  const SS_QUOTE = { shotgun_shelly_01: 'You got to learn how to read, Bojo.', shotgun_shelly_02: "I didn't know they let y'all drink on the job.", shotgun_shelly_03: 'Talk crazy to me.', shotgun_shelly_04: "I wouldn't normally die to those locals." };
  const BOJO_START_POOL = ['bojo_start_01', 'bojo_start_02'], BOJO_WIN_POOL = ['bojo_win_01', 'bojo_win_02', 'bojo_win_03', 'bojo_win_04'];
  let ssLast = 'shotgun_shelly_01', ssNext = 0;
  // v0.3.9: the pool advances only when the line really starts or is queued, so a lunge tell that is skipped (busy / cooldown) does not skip a clip
  const ssSay = (pri) => { const id = SS_POOL[ssNext]; const r = audio.voices.say(id, pri); if (r) { ssNext = (ssNext + 1) % SS_POOL.length; ssLast = id; } return id; };
  const ssQuote = () => ' "' + SS_QUOTE[ssLast] + '"';
  function go() {
    if (state !== 'list') return;
    audio.unlock(); audio.play('bell', 0.5);
    E.list.hidden = true; E.hud.hidden = false; showControls(true); setState('play'); updateHud();
    if (riding) { // Shelly gallops in
      audio.voices.say('bojo_shelly_01', 'high');
      introT = 2.1; mounted = false; introX = bojo.x - Math.max(view.VW * 0.6, 260);
      rideRun = RUN; rideJump = JUMP_V;
      audio.play('whistle', 0.9); toast('Bojo whistles... here comes Shelly!', true, 2000);
    }
    if (street === 1) audio.voices.sayPolite(vTurn('start', BOJO_START_POOL), true, () => runActive); // v0.3.9: Bojo start line, round-robin, waits for any line already playing
    E.hint.hidden = false; E.hint.style.opacity = '1';
    E.hint.textContent = matchMedia('(pointer: coarse)').matches ? 'Arrows run · JUMP jumps · hold JUMP for higher' : 'Arrows / WASD to run, Space to jump, F or X for a warning shot';
    later(() => { E.hint.style.opacity = '0'; }, 3000); later(() => { E.hint.hidden = true; }, 3400);
    lastT = performance.now(); loop();
    try { stage.focus({ preventScroll: true }); } catch {}
  }
  function updateHud() {
    q('streetlab').textContent = 'Street ' + street + ' of ' + STREETS;
    q('time').textContent = time.toFixed(1);
    E.strikes.forEach((d, i) => d.classList.toggle('is-on', i < MAX_HEARTS - strikes));
    E.ammo.forEach((d, i) => d.classList.toggle('is-on', i < ammo)); E.ammoN.textContent = ammo + '/' + MAX_AMMO; E.ammoBox.setAttribute('aria-label', 'Warning shot ammo: ' + ammo + ' of ' + MAX_AMMO);
    E.fire.classList.toggle('is-empty', ammo <= 0);
    q('picklab').textContent = pickups + (pickups === 1 ? ' treat' : ' treats');
  }
  function toast(text, good, ms = 1500) { E.toast.hidden = false; E.toast.textContent = text; E.toast.classList.toggle('is-good', !!good); clearTimeout(E.toast._t); E.toast._t = later(() => { E.toast.hidden = true; }, ms); }

  // ----- physics helpers -----
  const solids = () => st.plats;
  function moveBody(b, dt, w, h, dropOK) {
    // horizontal
    b.x += b.vx * dt;
    for (const p of solids()) {
      if (p.oneWay) continue;
      if (b.x + w / 2 > p.x && b.x - w / 2 < p.x + p.w && b.y > p.y + 1 && b.y - h < p.y + p.h) {
        if (b.vx > 0 || (b.vx === 0 && b.x < p.x + p.w / 2)) b.x = p.x - w / 2; else b.x = p.x + p.w + w / 2;
        b.hitWall = true; b.vx = 0;
      }
    }
    b.x = Math.max(-380, Math.min(st.width - 20, b.x));
    // vertical
    const prevFeet = b.y;
    b.vy += GRAV * (b.vy > 0 ? FALL_G : 1) * dt;
    b.y += b.vy * dt;
    b.onGround = false; b.plat = null;
    for (const p of solids()) {
      if (b.x + w / 2 <= p.x + 1 || b.x - w / 2 >= p.x + p.w - 1) continue;
      if (b.vy >= 0 && prevFeet <= p.y + 1 && b.y >= p.y) { b.y = p.y; b.vy = 0; b.onGround = true; b.plat = p; }
      else if (!p.oneWay && b.vy < 0 && prevFeet - h >= p.y + p.h - 1 && b.y - h <= p.y + p.h) { b.y = p.y + p.h + h; b.vy = 0; }
    }
  }
  function groundAhead(x, y, dir, dist) { // is there ground under (x + dir*dist) near level y
    const tx = x + dir * dist;
    for (const p of st.plats) if (tx >= p.x && tx <= p.x + p.w && p.y >= y - 4 && p.y <= y + 30) return true;
    return false;
  }
  function wallAhead(x, y, dir, dist, h) {
    const tx = x + dir * dist;
    for (const p of st.plats) if (!p.oneWay && tx >= p.x && tx <= p.x + p.w && y - 6 > p.y && y - h < p.y + p.h) return p;
    return null;
  }

  // ----- input state -----
  function inputDir() {
    if (auto) return auto.dir;
    let d = 0;
    if (keys.has('ArrowLeft') || keys.has('KeyA') || touch.left) d -= 1;
    if (keys.has('ArrowRight') || keys.has('KeyD') || touch.right) d += 1;
    return d;
  }
  const jumpHeld = () => (auto ? auto.hold : keys.has('Space') || keys.has('KeyW') || keys.has('ArrowUp') || touchJump);
  let touchJump = false;
  function pressJump() { bojo.buffer = BUFFER; }

  // ----- simulation -----
  function stepBojo(dt) {
    const b = bojo;
    if (auto) autoThink();
    const d = inputDir();
    const acc = b.onGround ? ACC_G : ACC_A;
    if (d !== 0) { b.vx += d * acc * dt; b.vx = clamp(b.vx, -rideRun, rideRun); b.face = d; }
    else { const dec = (b.onGround ? DEC : ACC_A) * dt; b.vx = Math.abs(b.vx) <= dec ? 0 : b.vx - Math.sign(b.vx) * dec; }
    if (jumpQueued) { pressJump(); jumpQueued = false; }
    b.buffer = Math.max(0, b.buffer - dt);
    b.coyote = b.onGround ? COYOTE : Math.max(0, b.coyote - dt);
    if (b.buffer > 0 && b.coyote > 0) {
      b.vy = -rideJump; b.jumping = true; b.buffer = 0; b.coyote = 0; b.onGround = false; audio.play('step2', 0.35, 1.5);
      fx.jumpT = 0.14; puff(b.x, b.y, 3, { spread: 10, sp: 50, up: 14, life: 0.3 });
    }
    // variable height: released early while rising
    if (b.jumping && !jumpHeld() && b.vy < -CUT_V) b.vy = -CUT_V;
    if (b.vy >= 0) b.jumping = false;
    b.hitWall = false;
    const wasGround = b.onGround;
    moveBody(b, dt, BW, BH, true);
    if (!wasGround && b.onGround) { audio.play('step1', 0.25, 1.2); fx.landT = 0.12; puff(b.x - 6, b.y, 3, { vx: -30, spread: 6 }); puff(b.x + 6, b.y, 3, { vx: 30, spread: 6 }); }
    b.stepPh += Math.abs(b.vx) * dt * 0.06;
    b.immune = Math.max(0, b.immune - dt);
    // safe spot memory: on ground, not in a pit, not inside a ring
    if (b.onGround && b.plat && b.plat.kind !== 'pit' && b.y <= GROUND) {
      b.safeT += dt;
      if (b.safeT > 0.25 && !st.rings.some((rg) => Math.abs(rg.x - b.x) < rg.r + 30 && Math.abs(rg.base - b.y) < 60)) { b.safe = { x: b.x, y: b.y }; b.safeT = 0; }
    }
    // fell below the world (shouldn't happen)
    if (b.y > VH + 200) { b.x = b.safe.x; b.y = b.safe.y; b.vy = 0; }
  }

  function strike(reason, fromX) {
    if (bojo.immune > 0 || state !== 'play') return;
    strikes++; streetStrikes++;
    ev({ type: 'strike', reason, strikes });
    shake = RM ? 0 : 0.35; fx.flash = 0.6; puff(bojo.x, bojo.y - 20, 5, { kind: 'smoke', spread: 14, sp: 60, up: 30, life: 0.5 }); audio.play('bump', 0.8);
    if (strikes >= MAX_HEARTS) {
      busted = true; bustT = 0; setState('busted'); showControls(false); bojo.vx = 0; bojo.vy = 0;
      audio.play('whistle', 0.8); if (fromX === 'Shotgun Shelly') ssSay( 'highest'); else if (fromX === 'Bananas') audio.voices.say('bananas_01', 'high'); else if (fromX === 'Woody') audio.voices.say('woody_01', 'high'); else if (reason === 'ring' && lastRing && lastRing.name === 'Patty Lawless') audio.voices.say(vTurn('patty', PATTY_POOL), 'high');
      toast(fromX === 'Shotgun Shelly' ? 'Caught by Shotgun Shelly!' + ssQuote() : fromX === 'Lawman' ? 'Busted by the Lawmen!' : 'Caught! The Aces drag Bojo off...', false, 2200);
      updateHud(); return;
    }
    bojo.immune = IMMUNE;
    if (riding && mounted) { // bonus street: Bojo tumbles off Shelly (she is never hurt); she trots back and he climbs on again
      mounted = false; dismountT = 0; rideRun = RUN; rideJump = JUMP_V;
    }
    if (reason === 'ring' && lastRing && lastRing.name === 'Patty Lawless') audio.voices.say(vTurn('patty', PATTY_POOL), 'high');
    else if (reason === 'caught') { if (fromX === 'Shotgun Shelly') ssSay( 'highest'); else if (fromX === 'Bananas') audio.voices.say('bananas_01', 'high'); else if (fromX === 'Woody') audio.voices.say('woody_01', 'high'); }
    toast(reason === 'ring' ? 'Too close! Restraining order: strike ' + strikes + ' of 3' : (fromX === 'Lawman' ? 'Lawman caught up! Strike ' : 'Caught by ' + (fromX || 'the Aces') + '! Strike ') + strikes + ' of 3' + (fromX === 'Shotgun Shelly' ? ssQuote() : ''), false, fromX === 'Shotgun Shelly' ? 2200 : 1500);
    // ring strike: set Bojo down just past the ring, so he never respawns inside it.
    // caught: back to the last safe spot behind him.
    if (reason === 'ring' && lastRing) {
      const rg = lastRing; bojo.x = rg.x + rg.r + 26; bojo.y = rg.base;
      const surf = topAt(st, bojo.x); if (surf != null && Math.abs(surf - rg.base) > 1 && rg.onUpper) bojo.y = rg.base;
    } else { const s = bojo.safe; bojo.x = Math.max(-300, Math.min(s.x, bojo.x - 40)); bojo.y = s.y; }
    bojo.vx = 0; bojo.vy = 0;
    // after any strike the chasers fall back behind Bojo, so a ring strike never drops him straight into them
    st.chasers.forEach((c, i) => { c.x = Math.min(c.x, bojo.x - 300 - i * 44); c.stun = 0; if (c.state !== 'frozen') c.state = 'chase'; c.grace = 1.6; c.y = topAt(st, c.x) ?? c.y; c.vy = 0; });
    updateHud();
  }

  function stepChasers(dt) {
    for (const c of st.chasers) {
      if (c.state === 'frozen') continue;
      if (c.stun > 0) { c.stun -= dt; c.vx = 0; c.state = c.stun > 0 ? 'stun' : 'chase'; moveBody(c, dt, BW, BH); continue; }
      c.grace = Math.max(0, c.grace - dt);
      const dx = bojo.x - c.x, adx = Math.abs(dx);
      // lunge tell
      if (c.state === 'chase' && adx < 120 && Math.abs(bojo.y - c.y) < 70 && c.grace <= 0 && c.jumpCd <= 0.0) { c.state = 'tell'; c.t = 0.42; audio.play('whistle', 0.25, 1.6); if (c.kind === 'bananas') audio.voices.say('bananas_01', 'low'); else if (c.kind === 'sshelly') ssSay( 'low'); } // a Lawman lunge keeps the whistle only (no Lawman voice clip)
      let spd = c.speed;
      if (c.state === 'tell') { c.t -= dt; spd = c.speed * 0.55; if (c.t <= 0) { c.state = 'lunge'; c.t = 0.5; } }
      else if (c.state === 'lunge') { c.t -= dt; spd = c.speed * 1.32; if (c.t <= 0) { c.state = 'recover'; c.t = 0.6; } }
      else if (c.state === 'recover') { c.t -= dt; spd = c.speed * 0.7; if (c.t <= 0) c.state = 'chase'; }
      if (c.grace > 0) spd *= 0.6;
      const dir = dx > 4 ? 1 : dx < -4 ? -1 : 0;
      c.face = dir || c.face;
      c.vx = dir * spd;
      // jump decisions: gap ahead, wall ahead, Bojo above
      c.jumpCd = Math.max(0, c.jumpCd - dt);
      if (c.onGround && dir !== 0 && c.jumpCd <= 0) {
        const gap = !groundAhead(c.x, c.y, dir, BW / 2 + 14) && !groundAhead(c.x, c.y + 40, dir, BW / 2 + 10);
        const wall = wallAhead(c.x, c.y, dir, BW / 2 + 10, BH);
        const above = bojo.y < c.y - 34 && adx < 170;
        const stuck = c.stuck > 0.5;
        if (gap || wall || above || stuck || c.y > GROUND + 10) { c.vy = -JUMP_V * 0.94; c.onGround = false; c.jumpCd = 0.35; c.stuck = 0; }
      }
      const px = c.x;
      moveBody(c, dt, BW, BH);
      if (Math.abs(c.x - px) < spd * dt * 0.3 && dir !== 0) c.stuck += dt; else c.stuck = 0;
      c.stepPh += spd * dt * 0.06;
      // catch
      if (c.grace <= 0 && bojo.immune <= 0 && Math.abs(c.x - bojo.x) < BW * 0.9 && Math.abs((c.y - BH / 2) - (bojo.y - BH / 2)) < BH * 0.8) strike('caught', c.name || (c.kind === 'lawman' ? 'Lawman' : 'an Ace'));
    }
    // rubber band: chasers that trail far behind hurry up, so the chase stays on screen; cap keeps them slower than Bojo's top speed over time
    const back = view.VW * 0.42;
    for (const c of st.chasers) {
      const lag = bojo.x - c.x;
      if (lag > back && c.stun <= 0 && c.state !== 'frozen' && c.grace <= 0) { const push = Math.min(RUN * 0.92, c.speed + (lag - back) * 0.9); c.x += (push - c.speed) * dt; }
      // re-enter from the left edge if left far behind (e.g. after a stun)
      if (lag > view.VW * 1.1) { c.x = bojo.x - view.VW * (view.tall ? 1.0 : 0.6); // tall phone modal: re-enter off screen (edge marker shows it) so there is ~1 s warning
        if (street === STREETS && c.kind !== 'lawman') c.x = Math.min(c.x, st.chasers[0].x - 40, (st.chasers[1] || st.chasers[0]).x - 40);
        c.y = topAt(st, c.x) ?? GROUND; c.vy = 0; }
    }
    // spread out: chasers don't stack on one spot
    const cs = st.chasers;
    for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) {
      const a = cs[i], b2 = cs[j];
      if (Math.abs(a.y - b2.y) > 30) continue;
      const gap = b2.x - a.x;
      if (Math.abs(gap) < 30) { const push = (30 - Math.abs(gap)) * 0.5 * Math.min(1, dt * 8) * (gap >= 0 ? 1 : -1); a.x -= push; b2.x += push; }
    }
  }

  function fireShot() {
    if (state !== 'play') return;
    if (ammo <= 0) { toast('No warning shots left. Find Dr. Tripp!', false, 1100); audio.play('click', 0.4); return; }
    ammo--; audio.play('shot', 0.9);
    audio.voices.say(vTurn('action', ['bojo_action_01', 'bojo_action_02']), 'normal');
    shotFx = { x: bojo.x + bojo.face * 10, y: bojo.y - BH - 10, t: 0 }; puff(shotFx.x, shotFx.y, 6, { kind: 'smoke', spread: 6, sp: 30, up: 40, life: 0.7, size: 3 }); if (!RM) shake = Math.max(shake, 0.12);
    let n = 0;
    for (const c of st.chasers) if (Math.hypot(c.x - bojo.x, c.y - bojo.y) < SHOT_RADIUS) { c.stun = STUN_TIME; c.state = 'stun'; c.vx = 0; n++; c.x -= Math.sign(bojo.x - c.x || 1) * 40; }
    ev({ type: 'shot', stunned: n });
    toast(n ? 'Warning shot! ' + n + (n === 1 ? ' chaser scatters' : ' chasers scatter') : 'Warning shot into the air!', true, 1200);
    updateHud();
  }

  function stepWorld(dt) {
    const b = bojo;
    for (const rg of st.rings) {
      // circle vs box
      const cx = clamp(rg.x, b.x - BW / 2, b.x + BW / 2), cy = clamp(rg.y, b.y - BH, b.y);
      if ((cx - rg.x) ** 2 + (cy - rg.y) ** 2 < rg.r * rg.r && b.immune <= 0) { lastRing = rg; strike('ring'); break; }
    }
    for (const p of st.picks) if (!p.got && Math.abs(p.x - b.x) < 26 && p.y > b.y - BH - 16 && p.y < b.y + 16) { p.got = true; sparkle(p.x, p.y); pickups++; audio.play(p.kind === 'taco' ? 'crunch' : 'drink', 0.7); ev({ type: 'pickup', kind: p.kind }); updateHud(); }
    const tr = st.tripp;
    if (!tr.used && Math.abs(tr.x - b.x) < 30 && Math.abs(tr.y - b.y) < 40) {
      tr.used = true; sparkle(tr.x, tr.y - 30); helps++;
      strikes = Math.max(0, strikes - 1); ammo = Math.min(MAX_AMMO, ammo + 1);
      audio.play('bell', 0.6); audio.voices.say(vTurn('tripp', TRIPP_POOL), 'normal'); toast('Dr. Tripp: +1 heart, +1 ammo', true, 1500); ev({ type: 'tripp' });
      E.ammoBox.classList.remove('is-new'); void E.ammoBox.offsetWidth; E.ammoBox.classList.add('is-new');
      updateHud();
    }
    if (b.x >= st.goalX) deliver();
  }
  function deliver() {
    if (state !== 'play') return;
    results.push({ street, strikes: streetStrikes, clean: streetStrikes === 0, time: +time.toFixed(2) });
    ev({ type: 'deliver', street });
    audio.play('clear', 0.8);
    if (street >= STREETS) {
      if (riding) { // ride on past the town sign into open prairie, then the end card
        mounted = true; rideRun = HORSE_RUN; rideJump = HORSE_JUMP_V; introT = 0;
        escapeT = 0.0001; escapeCam = clamp(st.goalX - view.VW * 0.42, -60, Math.max(-60, st.width - view.VW)); setState('escape'); E.hud.hidden = true; showControls(false); E.toast.hidden = true;
        toast('Past the town sign! Bojo and Shelly ride off into open prairie!', true, 2400);
        return;
      }
      return finish(false);
    }
    setState('clear'); E.hud.hidden = true; showControls(false); E.toast.hidden = true;
    q('cleark').textContent = 'Street ' + street + ' delivered';
    q('nextst').textContent = 'Next: street ' + (street + 1) + ' of ' + STREETS;
    q('clearmsg').textContent = (streetStrikes === 0 ? 'Clean run, no strikes. ' : streetStrikes + (streetStrikes === 1 ? ' strike' : ' strikes') + ' on this street. ') + 'Time so far ' + fmtTime(time) + '.';
    E.clear.hidden = false;
    try { q('nextst').focus({ preventScroll: true }); } catch {}
  }

  function step(dt) {
    anim += dt; stepFx(dt);
    if (state === 'play' && bojo.onGround && Math.abs(bojo.vx) > 60) { fx.runDust -= dt; if (fx.runDust <= 0) { fx.runDust = 0.11; puff(bojo.x - bojo.face * 8, bojo.y, 1, { vx: -bojo.face * 30, spread: 3, up: 16, life: 0.35, size: 2 }); } }
    if (state === 'busted') {
      bustT += dt;
      for (const c of st.chasers) { c.x += (bojo.x - 30 - c.x) * Math.min(1, dt * 3); }
      if (bustT > 2.2) finish(true);
      return;
    }
    if (state === 'escape') { // bonus street ending
      escapeT += dt;
      bojo.vx = HORSE_RUN * 0.7; bojo.x += HORSE_RUN * 0.7 * dt; bojo.face = 1;
      view.camX = escapeCam; // hold the camera so the town sign stays in view while they ride past it
      if (Math.floor(escapeT * 8) !== Math.floor((escapeT - dt) * 8)) puff(bojo.x - 20, GROUND, 1, { spread: 3, up: 14, life: 0.4, size: 2 });
      if (escapeT > 2.6) { escapeT = 0; finish(false); }
      return;
    }
    if (state !== 'play' || frozen) return;
    if (introT > 0) { // intro: Shelly gallops in, Bojo hops on; nobody moves until he is aboard
      introT -= dt;
      introX = Math.min(bojo.x, introX + 420 * dt * (introT > 0.5 ? 1 : 0.6));
      if (Math.floor(introT * 9) !== Math.floor((introT + dt) * 9) && introX < bojo.x - 4) puff(introX - 24, GROUND, 1, { spread: 3, up: 14, life: 0.4, size: 2 });
      if (introT <= 0) { introT = 0; mounted = true; rideRun = HORSE_RUN; rideJump = HORSE_JUMP_V; audio.play('step2', 0.6, 0.8); audio.voices.say(vTurn('shelly', ['bojo_shelly_02', 'bojo_shelly_01']), 'normal'); toast('Off they go! Ride past the town sign into open prairie.', true, 2200); }
      return;
    }
    time += dt;
    stepBojo(dt);
    stepChasers(dt);
    if (state === 'play') stepWorld(dt);
    if (shotFx) { shotFx.t += dt; shotFx.y -= 520 * dt; if (shotFx.t > 0.7) shotFx = null; }
    shake = Math.max(0, shake - dt);
    if (riding && !mounted && state === 'play') { // Shelly trots back to Bojo; he climbs on when she reaches him
      dismountT += dt;
      if (dismountT > 0.9) { mounted = true; rideRun = HORSE_RUN; rideJump = HORSE_JUMP_V; audio.play('step2', 0.5, 0.8); audio.voices.sayAfter(vTurn('shelly', ['bojo_shelly_02', 'bojo_shelly_01']), 'normal'); ev({ type: 'remount' }); puff(bojo.x, bojo.y, 4, { kind: 'smoke', spread: 10, sp: 40, up: 20, life: 0.4 }); }
    }
    // camera
    const target = bojo.x - view.VW * camFrac();
    view.camX += (target - view.camX) * Math.min(1, dt * 6);
    view.camX = clamp(view.camX, -60, Math.max(-60, st.width - view.VW));
    q('time').textContent = time.toFixed(1);
  }

  function frame(now) {
    raf = 0; if (!instances.has(el)) return;
    let dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
    const t0 = performance.now();
    // fixed substeps
    let left = dt; while (left > 0) { const h = Math.min(1 / 120, left); step(h); left -= h; }
    draw();
    if (runActive) audio.music.sync();
    frames.push(performance.now() - t0); if (frames.length > 600) frames.shift();
    if (state === 'play' || state === 'busted' || state === 'list' || state === 'clear' || state === 'idle' || state === 'escape') raf = requestAnimationFrame(frame);
  }
  function loop() { if (!raf && instances.has(el)) { lastT = performance.now(); raf = requestAnimationFrame(frame); } }

  // ----- autopilot (tests / demo) -----
  function autoThink() {
    const b = bojo; auto.dir = 1; auto.hold = true;
    const ahead = (d) => b.x + d;
    let wantJump = false;
    if (b.onGround) {
      if (!groundAhead(b.x, b.y, 1, BW / 2 + 26) && b.plat && b.plat.kind === 'ground') wantJump = true;
      if (wallAhead(b.x, b.y, 1, BW / 2 + 22, BH) || wallAhead(b.x, b.y, 1, BW / 2 + 3, BH)) wantJump = true; // v0.3.10: also a wall right against Bojo (e.g. a fence he stopped at)
      for (const rg of st.rings) {
        if (rg.x > b.x && rg.x - rg.r - b.x < 70 && rg.x > b.x - 5 && Math.abs(rg.base - b.y) < 12) {
          // go over the ring if no upper route; if an upper platform spans it and we're on ground, jump up onto it earlier
          wantJump = true;
        }
      }
      if (b.y > GROUND + 10) wantJump = true; // in a pit
    } else {
      // mid-air: if a ring is below and ahead, keep holding; steer
    }
    if (wantJump) { auto.hold = true; if (b.buffer <= 0) pressJump(); }
  }

  // ----- render -----

  // ----- v0.3 art runtime -----
  const RM = reducedMotion();
  let buf = null, bg = null, bufW = 0, bufH = 0, cssK = 1;
  const parts = [], fx = { flash: 0, landT: 0, jumpT: 0, runDust: 0 };
  let bojoAnim = 'idle';
  function puff(x, y, n, opt = {}) {
    if (RM && n > 2) n = 2;
    for (let i = 0; i < n; i++) parts.push({ kind: opt.kind || 'dust', x: x + (Math.random() - 0.5) * (opt.spread || 8), y: y - Math.random() * 3, vx: (opt.vx || 0) + (Math.random() - 0.5) * (opt.sp || 40), vy: -(opt.up || 20) * (0.5 + Math.random()), life: (opt.life || 0.45) * (0.7 + Math.random() * 0.6), t: 0, size: opt.size || 2, col: opt.col });
  }
  function sparkle(x, y) { for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; parts.push({ kind: 'spark', x, y, vx: Math.cos(a) * 60, vy: Math.sin(a) * 60 - 20, life: 0.5, t: 0, size: 1 }); } }
  function stepFx(dt) {
    for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.t += dt; if (p.t >= p.life) { parts.splice(i, 1); continue; } p.x += p.vx * dt; p.y += p.vy * dt; if (p.kind === 'dust' || p.kind === 'smoke') { p.vy += 20 * dt; p.vx *= 0.96; } else p.vy += 120 * dt; }
    fx.flash = Math.max(0, fx.flash - dt * 4); fx.landT = Math.max(0, fx.landT - dt); fx.jumpT = Math.max(0, fx.jumpT - dt);
  }
  function drawSprite(g, img, x, y, face, sx = 1, sy = 1) { // feet center at (x, y) art px; sprite has 1px outline padding
    const w = img.width, h = img.height;
    g.save(); g.translate(Math.round(x), Math.round(y) + 1);
    g.scale((face < 0 ? -1 : 1) * sx, sy);
    g.drawImage(img, -Math.round(w / 2), -h);
    g.restore();
  }
  function shadowPx(g, x, y, w) { g.fillStyle = 'rgba(20,10,6,.28)'; g.fillRect(Math.round(x - w / 2), Math.round(y), w, 1); g.fillRect(Math.round(x - w / 2 + 1), Math.round(y + 1), w - 2, 1); }
  function charFrame(kind, mode, t, ph) {
    const c = CHARS[kind];
    if (mode === 'run') return c.run[Math.floor(ph * 2.2) % c.run.length];
    if (mode === 'jump' || mode === 'fall' || mode === 'hit' || mode === 'stun') return c[mode];
    return c.idle[Math.floor(t * (kind === 'tripp' ? 3 : 1.6)) % c.idle.length];
  }

  // visible view bounds in art px (set each frame by draw)
  let camA0 = 0, viewArtW = 1e9;
  const CH_HALF_A = 10; // half width of a chaser sprite incl. outline, art px
  function chaserFullyInView(c) { const cx = A(c.x) - camA0; return cx - CH_HALF_A >= 0 && cx + CH_HALF_A <= viewArtW; }
  function drawFencePx(g, x, y, w, gA) { // wooden fence: two posts and two rails
    g.fillStyle = PAL.ink; g.fillRect(x - 1, y - 1, w + 2, gA - y + 1);
    g.fillStyle = '#8a5a30'; g.fillRect(x, y, 2, gA - y); g.fillRect(x + w - 2, y, 2, gA - y);
    g.fillStyle = '#a8743e'; g.fillRect(x, y + 3, w, 2); g.fillRect(x, y + 8, w, 2);
    g.fillStyle = '#c99a5a'; g.fillRect(x, y, w, 1);
  }
  // Shelly: flaxen chestnut Hungarian Half-bred. Chestnut coat, flaxen (pale blond) mane and tail. Original pixel art, side view facing right.
  let HORSE = null;
  function ensureHorse() {
    if (HORSE) return;
    const pal = { c: '#9a4e26', C: '#743818', d: '#5a2a12', f: '#e8d49a', F: '#cdb87a', k: '#2e1c10', w: '#e6dcc4', W: '#b8ad94', e: '#1a0e08', s: '#b8743e', h: '#4a2c18', H: '#6a4226', b: '#2a1a10', y: '#c9a24a', n: '#d9a07a' }; // v0.3.6: chestnut coat, flaxen mane and tail, pale socks, saddle blanket and bridle
    const stand = [
      '................................................',
      '.........................................cc.....',
      '........................................c.cc....',
      '....................................ffffc.cc....',
      '...................................ffFfffccc....',
      '..................................fffFffccccc...',
      '.................................fffFffccdeccc..',
      '.................................ffFfffccbccccc.',
      '................................fffFfffccbcccccc',
      '...............................ffffFfffcccbccccc',
      '...............................fffFfffccccbcbbdd',
      '..............................ffffFffccccccddd..',
      '..............................fffFffccccccc.....',
      '.............................ffffFffcccccc......',
      '.............................fffFffcccccc.......',
      '............................ffffFffccccc........',
      '............................fffFffcccccc........',
      '......................hhhhhhhhhhffcccccc........',
      '.............cccccccchhhhhhhhhhhhccccc..........',
      '........fffffccccccccHHHHHHHHHHHHccccccc........',
      '......ffffffccccccccccHHHHHHHHHHccccccccc.......',
      '.....ffffffcccccsssssssHHHHyHHHcccccccccc.......',
      '....ffFFffccccccssssssshhhhhhhhcccccccccc.......',
      '....ffffffccccccccccccccccccccccccccccccc.......',
      '...ffFFffCCcccccccccccccccccccccccccccccc.......',
      '...ffffff.CCCcccccccccccccccccccccccCCCC........',
      '...ffFFff..CCCCcccccccccccccccccCCCCCCC.........',
      '...ffffff...CCCCCcccccccccccCCCCCCCCCC..........',
      '...fFFff.....cccC.cccC........cccC.cccC.........',
      '...fffff.....cccC.cccC........cccC.cccC.........',
      '....fFFf....Cccc.Cccc........Cccc.Cccc..........',
      '....ffff.....ccc..ccc.........ccc..ccc..........',
      '....fff......ccc..ccc.........ccc..ccc..........',
      '.............www..ddd.........www..ddd..........',
      '.............www..ddd.........www..ddd..........',
      '.............www..ddd.........www..ddd..........',
      '.............WWW..ddd.........WWW..ddd..........',
      '.............kkk..kkk.........kkk..kkk..........',
];
    const g1 = [
      '................................................',
      '.........................................cc.....',
      '........................................c.cc....',
      '....................................ffffc.cc....',
      '...................................ffFfffccc....',
      '..................................fffFffccccc...',
      '.................................fffFffccdeccc..',
      '.................................ffFfffccbccccc.',
      '................................fffFfffccbcccccc',
      '...............................ffffFfffcccbccccc',
      '...............................fffFfffccccbcbbdd',
      '..............................ffffFffccccccddd..',
      '..............................fffFffccccccc.....',
      '.............................ffffFffcccccc......',
      '.............................fffFffcccccc.......',
      '............................ffffFffccccc........',
      '............................fffFffcccccc........',
      '......................hhhhhhhhhhffcccccc........',
      '.............cccccccchhhhhhhhhhhhccccc..........',
      '........fffffccccccccHHHHHHHHHHHHccccccc........',
      '......ffffffccccccccccHHHHHHHHHHccccccccc.......',
      '.....ffffffcccccsssssssHHHHyHHHcccccccccc.......',
      '....ffFFffccccccssssssshhhhhhhhcccccccccc.......',
      '....ffffffccccccccccccccccccccccccccccccc.......',
      '...ffFFffCCcccccccccccccccccccccccccccccc.......',
      '...ffffff.CCCcccccccccccccccccccccccCCCC........',
      '...ffFFff..CCCCcccccccccccccccccCCCCCCC.........',
      '...ffffff...CCCCCcccccccccccCCCCCCCCCC..........',
      '...fFFff.....cccC.cccC........cccC.cccC.........',
      '...fffff....cccC..cccC.........cccCccC..........',
      '....fFFf...Cccc...Cccc........Ccccccc...........',
      '....ffff...ccc.....ccc..........cccc............',
      '....fff....ccc.....ccc...........ccc............',
      '..........www.......ddd.........dwww............',
      '..........www.......ddd.........ddwww...........',
      '.........www........ddd........ddd.www..........',
      '.........WWW.........ddd.......ddd.WWW..........',
      '........kkk..........kkk......kkk...kkk.........',
];
    const g2 = [
      '................................................',
      '.........................................cc.....',
      '........................................c.cc....',
      '....................................ffffc.cc....',
      '...................................ffFfffccc....',
      '..................................fffFffccccc...',
      '.................................fffFffccdeccc..',
      '.................................ffFfffccbccccc.',
      '................................fffFfffccbcccccc',
      '...............................ffffFfffcccbccccc',
      '...............................fffFfffccccbcbbdd',
      '..............................ffffFffccccccddd..',
      '..............................fffFffccccccc.....',
      '.............................ffffFffcccccc......',
      '.............................fffFffcccccc.......',
      '............................ffffFffccccc........',
      '............................fffFffcccccc........',
      '......................hhhhhhhhhhffcccccc........',
      '.............cccccccchhhhhhhhhhhhccccc..........',
      '........fffffccccccccHHHHHHHHHHHHccccccc........',
      '......ffffffccccccccccHHHHHHHHHHccccccccc.......',
      '.....ffffffcccccsssssssHHHHyHHHcccccccccc.......',
      '....ffFFffccccccssssssshhhhhhhhcccccccccc.......',
      '....ffffffccccccccccccccccccccccccccccccc.......',
      '...ffFFffCCcccccccccccccccccccccccccccccc.......',
      '...ffffff.CCCcccccccccccccccccccccccCCCC........',
      '...ffFFff..CCCCcccccccccccccccccCCCCCCC.........',
      '...ffffff...CCCCCcccccccccccCCCCCCCCCC..........',
      '...fFFff.....cccC.cccC........cccC.cccC.........',
      '...fffff......cccCccC.........cccC.cccC.........',
      '....fFFf.....Ccccccc........Cccc...Cccc.........',
      '....ffff.......cccc..........ccc....ccc.........',
      '....fff........cccc.........ccc......ccc........',
      '...............dwww.........www......ddd........',
      '..............dddwww.......www........ddd.......',
      '.............ddd..www......www........ddd.......',
      '.............ddd..WWW.....WWW..........ddd......',
      '............kkk....kkk....kkk..........kkk......',
];
    HORSE = [stand, g1, stand, g2].map((rows) => outlineCanvas(spriteFromRows(rows, pal), PAL.ink));
  }
  function drawHorse(g, x, y, face, t, moving) {
    ensureHorse();
    const img = HORSE[moving ? Math.floor(t * 10) % 4 : 0];
    g.save(); g.translate(Math.round(x), Math.round(y) + 1); g.scale(face < 0 ? -1 : 1, 1);
    g.drawImage(img, -Math.round(img.width / 2), -img.height);
    g.restore();
  }
  const TAG_DY = [0, -8, -16, 8, 16], boxHit = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
  let tagBoxes = [], tagAvoid = [], tagDbg = { tags: [], avoid: [] };
  function renderWorld(g, camA, AW, AH) {
    tagBoxes = [];
    ensureTiles(); ensurePara(st.n); ensureChars(); ensureFx();
    const gA = A(GROUND);
    drawSkyPx(g, AW, AH, camA);
    drawStrip(g, PARA.mesas, AW, Math.round(camA * 0.15), gA - 124);
    if (st.cfg && st.cfg.horse) {
      const edge = A(st.goalX) - camA - 40; // screen x of the town sign
      g.save(); g.beginPath(); g.rect(0, 0, Math.max(0, Math.min(AW, edge)), AH); g.clip();
      drawStrip(g, PARA.town, AW, Math.round(camA * 0.4), gA - 104);
      g.restore();
    } else drawStrip(g, PARA.town, AW, Math.round(camA * 0.4), gA - 104);
    // mid facades
    const townEndA = st.cfg && st.cfg.horse ? A(st.goalX) - 60 : Infinity; // bonus street: open prairie past the town sign
    for (const d of st.decor) { const x = A(d.x) - Math.round(camA * 0.7); if (x > AW + 10 || x + d.w / PS < -10) continue; if (st.cfg && st.cfg.horse && x + d.w / PS > A(st.goalX) - camA - 50) continue; // compare on screen: the facades scroll slower than the sign
      drawFacade(g, d, x, gA); }
    // haze band to separate background from play layer
    g.fillStyle = 'rgba(246,191,106,.13)'; g.fillRect(0, gA - 60, AW, 60);
    const X = (wx) => A(wx) - camA;
    drawGroundPx(g, st, camA, AW, AH);
    // platforms
    for (const p of st.plats) {
      const x = X(p.x), w = Math.round(p.w / PS);
      if (x + w < -4 || x > AW + 4) continue;
      if (p.kind === 'crate') drawCratePx(g, x, A(p.y), w, Math.round(p.h / PS));
      else if (p.kind === 'wagon') drawWagonPx(g, x, A(p.y), w, Math.round(p.h / PS), gA);
      else if (p.kind === 'fence') drawFencePx(g, x, A(p.y), w, gA);
      else if (p.kind === 'roof') drawRoofPx(g, x, A(p.y), w, gA);
      else if (p.kind === 'porch') drawPorchPx(g, x, A(p.y), w, gA);
    }
    drawPropsPx(g, st, camA, AW);
    if (st.cfg && st.cfg.horse) drawTownEdgePx(g, st, camA, AW, AH); else drawPostOfficePx(g, st, camA);
    // pickups
    for (const p of st.picks) {
      if (p.got || p.x < view.camX - 40 || p.x > view.camX + view.VW + 40) continue;
      const bob = RM ? 0 : Math.round(Math.sin(anim * 3 + p.bob) * 1.5);
      const img = p.kind === 'taco' ? FXS.taco : FXS.berry;
      const px = X(p.x), py = A(p.y) + bob;
      g.drawImage(img, Math.round(px - img.width / 2), Math.round(py - img.height / 2));
      if (!RM) { const s = Math.floor(anim * 4 + p.bob) % 4; if (s < 2) { g.drawImage(FXS.spark, Math.round(px + img.width / 2 - 1), Math.round(py - img.height / 2 - 3 + s)); } }
    }
    // Tripp
    const tr = st.tripp;
    if (tr.x > view.camX - 60 && tr.x < view.camX + view.VW + 60) {
      shadowPx(g, X(tr.x), A(tr.y), 14);
      const img = tr.used ? CHARS.tripp.idle[0] : charFrame('tripp', 'idle', anim, 0);
      drawSprite(g, img, X(tr.x), A(tr.y), -1);
      if (!tr.used) {
        const tx = X(tr.x), ty = A(tr.y) - 32;
        g.fillStyle = PAL.ink; g.fillRect(tx - 17, ty - 1, 34, 9); g.fillStyle = '#f1e2bc'; g.fillRect(tx - 16, ty, 32, 7);
        pixTextC(g, 'DR. TRIPP', tx, ty + 1, '#2a342a');
        // floating heart + bullet hint
        const fb = RM ? 0 : Math.round(Math.sin(anim * 3) * 1);
        g.drawImage(FXS.heart, tx - 9, ty - 9 + fb); g.drawImage(FXS.bullet, tx + 4, ty - 10 + fb);
      }
    }
    // rings
    for (const rg of st.rings) if (rg.x > view.camX - 90 && rg.x < view.camX + view.VW + 90) drawRingPx(g, rg, camA);
    // chasers
    for (const c of st.chasers) {
      if (c.x < view.camX - 60 || c.x > view.camX + view.VW + 60) continue;
      if (!chaserFullyInView(c)) continue; // v0.3.4: never draw a chaser cut off at an edge; the edge marker shows it instead
      const kind = c.kind || (c.woody ? 'woody' : 'ace');
      let mode = 'idle';
      if (c.stun > 0) mode = 'stun'; else if (!c.onGround) mode = c.vy < 0 ? 'jump' : 'fall'; else if (Math.abs(c.vx) > 10 || c.state !== 'frozen') mode = 'run';
      shadowPx(g, X(c.x), A(c.y), 14);
      drawSprite(g, charFrame(kind, mode, anim + c.stepPh, c.stepPh * 3 + anim * 8), X(c.x), A(c.y), c.face);
      if (kind === 'sshelly') { // shotgun carried as a prop only: never fired
        const gx = X(c.x), gy = A(c.y), f = c.face < 0 ? -1 : 1;
        g.fillStyle = '#6b4426'; g.fillRect(Math.round(gx + f * 2 - (f < 0 ? 9 : 0)), gy - 13, 9, 2);
        g.fillStyle = '#3a3a3e'; g.fillRect(Math.round(gx + f * 8 - (f < 0 ? 6 : 0)), gy - 13, 6, 1);
        g.fillStyle = '#4a2e1a'; g.fillRect(Math.round(gx - f * 1 - (f < 0 ? 3 : 0)), gy - 12, 3, 2);
      }
      const cx = X(c.x), top = A(c.y) - 28;
      if (c.stun > 0) { for (let k = 0; k < 3; k++) { const a = anim * 4 + k * 2.1; g.drawImage(FXS.star, Math.round(cx + Math.cos(a) * 7 - 2), Math.round(top - 2 + Math.sin(a) * 2)); } }
      else if (c.state === 'tell') { const pop = RM ? 0 : Math.round(Math.sin(anim * 20)); g.drawImage(FXS.bang, cx - 4, top - 12 - pop); }
      if (c.name && c.stun <= 0) { // Bananas' tag sits one line higher when he is close to Woody, so the two names never overlap
        const wd = c.bananas ? st.chasers.find((o) => o.woody) : null;
        const lift = wd && Math.abs(wd.x - c.x) < 76 && Math.abs(wd.y - c.y) < 40 ? 8 : 0;
        // v0.3.4: keep the whole tag (plus its 1px shadow) inside the visible view
        const tw = textW(c.name.toUpperCase(), 1), vl = 1, vr = viewArtW - 1;
        const tx = Math.round(Math.min(Math.max(cx, vl + tw / 2 + 1), vr - tw / 2 - 1));
        // v0.3.8: a tag never lands on another tag, the HUD, the ammo box or the control hint; it moves a line up / down, or waits a frame
        const ty0 = top - (c.state === 'tell' ? 24 : 8) - lift, bx0 = tx - Math.ceil(tw / 2) - 1, bx1 = tx + Math.ceil(tw / 2) + 2;
        for (const dy of TAG_DY) { const y = ty0 + dy, bx = [bx0, y - 1, bx1, y + 7, c.name]; if (y >= 1 && !tagBoxes.some((o) => boxHit(o, bx)) && !tagAvoid.some((o) => boxHit(o, bx))) { tagBoxes.push(bx); pixTextC(g, c.name, tx, y, c.bananas ? '#cfe0ff' : c.kind === 'lawman' ? '#f7df8a' : '#ffe2d6', 1, PAL.ink); break; } }
      }
    }
    // Bojo
    const b = bojo;
    let mode = 'idle';
    if (state === 'busted') mode = 'hit';
    else if (!b.onGround) mode = b.vy < 0 ? 'jump' : 'fall';
    else if (Math.abs(b.vx) > 20) mode = 'run';
    if (b.immune > 0 && strikes > 0 && b.immune > IMMUNE - 0.35) mode = 'hit';
    let sx = 1, sy = 1;
    if (!RM) { if (fx.landT > 0) { sx = 1.15; sy = 0.85; } else if (fx.jumpT > 0) { sx = 0.9; sy = 1.12; } else if (mode === 'jump') { sx = 0.94; sy = 1.06; } }
    let rideUp = 0;
    if (riding) { // Shelly: under Bojo when mounted, trotting back to him when he has tumbled off
      let hx = mounted ? b.x : b.x - 46 - Math.max(0, 0.9 - dismountT) * 30;
      let hy = mounted ? b.y : (topAt(st, hx) ?? GROUND);
      let moving = mounted && Math.abs(b.vx) > 10;
      if (introT > 0) { hx = introX; hy = topAt(st, hx) ?? GROUND; moving = introX < b.x - 2; }
      shadowPx(g, X(hx), A(hy), 34);
      drawHorse(g, X(hx), A(hy), mounted ? (state === 'busted' ? -1 : b.face) : 1, anim, moving);
      if (mounted) rideUp = 28; // world units: Bojo sits on Shelly's back
    }
    shadowPx(g, X(b.x), A(b.y) + (b.onGround ? 0 : 0), rideUp ? 0 : 14);
    if (state === 'escape' || !(b.immune > 0 && Math.floor(anim * 10) % 2 === 0 && state !== 'busted')) drawSprite(g, charFrame('bojo', rideUp ? 'idle' : mode, anim, b.stepPh * 3), X(b.x), A(b.y) - A(rideUp), state === 'busted' ? -1 : b.face, sx, sy);
    // particles
    for (const p of parts) {
      const a = 1 - p.t / p.life;
      if (p.kind === 'spark') { g.globalAlpha = a; g.drawImage(FXS.spark, Math.round(X(p.x)) - 2, Math.round(A(p.y)) - 2); g.globalAlpha = 1; continue; }
      g.globalAlpha = Math.min(1, a * 1.2);
      g.fillStyle = p.col || (p.kind === 'smoke' ? '#e8e0d4' : '#d8a870');
      const s = Math.max(1, Math.round(p.size * (p.kind === 'smoke' ? 1 + p.t * 2 : 1 + p.t)));
      g.fillRect(Math.round(X(p.x)), Math.round(A(p.y)), s, s);
      g.globalAlpha = 1;
    }
    if (shotFx) {
      const sxp = X(shotFx.x), syp = A(shotFx.y);
      g.fillStyle = '#fff4dc'; g.fillRect(sxp, syp, 2, 3);
      g.fillStyle = 'rgba(230,224,214,' + (1 - shotFx.t / 0.7).toFixed(2) + ')';
      const r = 3 + shotFx.t * 16; disk(g, sxp + 1, syp, Math.round(r)); 
      g.fillStyle = 'rgba(200,194,186,' + (0.8 - shotFx.t).toFixed(2) + ')'; disk(g, sxp - 3, syp + 3, Math.round(r * 0.6));
    }
  }
  function drawRingPx(g, rg, camA) {
    const cx = A(rg.x) - camA, cy = A(rg.y), r = Math.round(rg.r / PS), base = A(rg.base);
    const pulse = 0.5 + 0.5 * Math.sin(anim * 3 + rg.phase);
    // tinted zone
    g.fillStyle = 'rgba(200,60,40,' + (0.12 + 0.06 * pulse).toFixed(3) + ')';
    for (let y = -r; y <= r; y++) { const w = Math.floor(Math.sqrt(r * r - y * y)); g.fillRect(cx - w, cy + y, w * 2 + 1, 1); }
    // glowing dashed boundary: dark backing + bright dashes
    const dash = 3, n = Math.ceil((2 * Math.PI * r) / dash);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + (RM ? 0 : anim * 0.4);
      const x = Math.round(cx + Math.cos(a) * r), y = Math.round(cy + Math.sin(a) * r);
      if (i % 2 === 0) { g.fillStyle = 'rgba(30,12,8,.7)'; g.fillRect(x - 1, y - 1, 3, 3); g.fillStyle = pulse > 0.5 ? '#ffd27a' : '#f2a64e'; g.fillRect(x, y, 2, 2); }
    }
    // person inside
    const kind = rg.look === 'bonnet' ? 'patty' : rg.look === 'tall' ? 'vex' : rg.look === 'z' ? 'z' : 'folk';
    drawSprite(g, charFrame(kind, 'idle', anim + rg.phase, 0), cx, base, -1);
    // notice post planted on the base, left of the ring (right side if the ring is near the left edge)
    const side = cx - r - 30 < 0 ? 1 : -1;
    const nw = 56, nh = 30;
    let nx = side < 0 ? cx - r + 2 - nw : cx + r - 2;
    nx = Math.max(1, Math.min(nx, 100000));
    const ny = base - 24 - nh;
    const postX = nx + Math.round(nw / 2) - 1;
    g.fillStyle = PAL.ink; g.fillRect(postX - 1, ny + nh, 4, base - ny - nh); g.fillStyle = '#6e462e'; g.fillRect(postX, ny + nh, 2, base - ny - nh);
    g.fillStyle = '#8a5a34'; g.fillRect(postX, ny + nh, 1, base - ny - nh);
    // paper
    g.fillStyle = 'rgba(20,10,6,.35)'; g.fillRect(nx + 2, ny + 2, nw + 2, nh + 2);
    g.fillStyle = PAL.ink; g.fillRect(nx - 1, ny - 1, nw + 2, nh + 2);
    g.fillStyle = '#f3e5bf'; g.fillRect(nx, ny, nw, nh);
    g.fillStyle = '#dcc79a'; g.fillRect(nx, ny + nh - 2, nw, 2); g.fillRect(nx + nw - 2, ny, 2, nh);
    g.fillStyle = '#fff6dc'; g.fillRect(nx, ny, nw - 2, 1);
    // nails
    g.fillStyle = '#6a6a6a'; g.fillRect(nx + 2, ny + 2, 1, 1); g.fillRect(nx + nw - 3, ny + 2, 1, 1);
    g.fillStyle = '#d8d8d8'; g.fillRect(nx + 2, ny + 2, 1, 1);
    pixTextC(g, 'RESTRAINING', nx + nw / 2, ny + 3, '#9a2a1e');
    pixTextC(g, 'ORDER', nx + nw / 2, ny + 9, '#9a2a1e');
    g.fillStyle = '#9a2a1e'; g.fillRect(nx + 6, ny + 15, nw - 12, 1);
    const nm = (rg.name || '').toUpperCase().trim();
    if (!nm) pixTextC(g, 'KEEP AWAY', nx + nw / 2, ny + 20, '#3a1e12');
    else {
      const parts2 = nm.split(/\s+/);
      if (textW(nm) <= nw - 4 || parts2.length < 2) pixTextC(g, nm, nx + nw / 2, ny + 20, '#3a1e12');
      else { pixTextC(g, parts2[0], nx + nw / 2, ny + 17, '#3a1e12'); pixTextC(g, parts2.slice(1).join(' '), nx + nw / 2, ny + 23, '#3a1e12'); }
    }
  }

  function draw() {
    const { s, dpr, cw, ch } = view;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, cv.width, cv.height);
    if (!st) { g.fillStyle = '#bd5a54'; g.fillRect(0, 0, cv.width, cv.height); return; }
    // integer pixel scale for crisp pixels
    PXK = Math.max(1, p269ZoomOut ? Math.floor(PS * s * dpr) : Math.round(PS * s * dpr)); // push269: zoomed-out phone portrait never rounds the zoom back up
    const eff = PXK / PS; // device pixels per world unit actually used
    const AW = Math.ceil(cv.width / PXK) + 1, AH = Math.ceil(cv.height / PXK) + 1;
    if (!buf || bufW !== AW || bufH !== AH) { [buf, bg] = mkCanvas(AW, AH); bufW = AW; bufH = AH; }
    const VWp = AW * PS;
    let camA = Math.round(view.camX / PS);
    camA0 = camA; viewArtW = cv.width / PXK;
    // phone: lift the framing so the ditch floor stays above the touch buttons
    let liftA = 0;
    let shiftA = 0; // tall phone modal: move the world down so the sky fills any spare space at the top
    if (view.tall) {
      const sr = stage.getBoundingClientRect(); let top = sr.bottom;
      for (const b of [E.jump, E.fire, E.left]) { if (b.hidden) continue; const br = b.getBoundingClientRect(); if (br.height) top = Math.min(top, br.top); }
      const btnA = (top - sr.top) * dpr / PXK;
      const pitA = A(GROUND + PIT_D) + 12;
      shiftA = Math.max(0, Math.floor(btnA - 4 - pitA));
      liftA = Math.max(0, Math.ceil(pitA - (btnA - 4)));
    } else if (touchSeen && root.classList.contains('is-narrow')) {
      const sr = stage.getBoundingClientRect(); let top = Infinity;
      for (const b of [E.jump, E.fire, E.left]) { if (b.hidden) continue; const br = b.getBoundingClientRect(); if (br.height) top = Math.min(top, br.top); }
      if (isFinite(top)) {
        const btnA = (top - sr.top) * dpr / PXK;            // button top, art px from canvas top
        const pitA = A(GROUND + PIT_D) + 12;               // ditch floor plus a little margin
        liftA = Math.max(0, Math.ceil(pitA - btnA));
      }
    }
    bg.fillStyle = '#3e2416'; bg.fillRect(0, 0, AW, AH);
    bg.save();
    if (liftA) bg.translate(0, -liftA);
    if (shiftA) bg.translate(0, shiftA);
    if (p269ZoomOut && shiftA > 0) { bg.fillStyle = '#3b2a5a'; bg.fillRect(0, -shiftA - 2, AW, shiftA + 3); } // push269: dusk sky continues above the shifted world on zoomed-out phone portrait
    if (shake > 0 && !RM) bg.translate(Math.round((Math.random() - 0.5) * 4), Math.round((Math.random() - 0.5) * 3));
    { // v0.3.8: DOM boxes the name tags must stay clear of, in world-art px
      const sr = stage.getBoundingClientRect(), k = dpr / PXK, yOff = shiftA - liftA, av = [];
      const add = (e) => { if (!e || e.hidden || !e.getClientRects().length) return; if (e === E.hint && +getComputedStyle(e).opacity < 0.05) return; const r = e.getBoundingClientRect(); av.push([(r.left - sr.left) * k - 1, (r.top - sr.top) * k - yOff - 1, (r.right - sr.left) * k + 1, (r.bottom - sr.top) * k - yOff + 1]); };
      if (!E.hud.hidden) [...E.hud.children].forEach(add); add(E.ammoBox); add(E.hint);
      tagAvoid = av;
      renderWorld(bg, camA, AW, AH);
      const toCss = (b) => [+(b[0] / k).toFixed(1), +((b[1] + yOff) / k).toFixed(1), +(b[2] / k).toFixed(1), +((b[3] + yOff) / k).toFixed(1)];
      tagDbg = { tags: tagBoxes.map((b) => ({ name: b[4], box: toCss(b) })), avoid: av.map(toCss), W: +sr.width.toFixed(1) };
    }
    // tall phone modal: edge markers for chasers that are off screen (arrow + distance pip), so they are never a surprise
    if (state === 'play' || state === 'busted') {
      const yOff = shiftA - liftA;
      for (const c of st.chasers) {
        if (c.stun > 0 || chaserFullyInView(c)) continue;
        const left = A(c.x) - camA < viewArtW / 2, right = !left;
        if (c.x < view.camX - view.VW * 1.5 || c.x > view.camX + view.VW * 2.5) continue; // far away: no marker
        const cy = Math.round(A(c.y) - 14 + yOff);
        const col = c.bananas ? '#cfe0ff' : c.kind === 'lawman' ? '#f7df8a' : '#ffd27a';
        bg.fillStyle = PAL.ink;
        if (left) {
          bg.fillRect(0, cy - 5, 7, 10);
          bg.fillStyle = col; // left-pointing arrow
          for (let k = 0; k < 4; k++) bg.fillRect(1 + k, cy - k, 1, 1 + 2 * k);
          bg.fillRect(5, cy - 1, 1, 2);
        } else {
          bg.fillRect(AW - 8, cy - 5, 7, 10);
          bg.fillStyle = col;
          for (let k = 0; k < 4; k++) bg.fillRect(AW - 3 - k, cy - k, 1, 1 + 2 * k);
          bg.fillRect(AW - 7, cy - 1, 1, 2);
        }
      }
    }
    bg.restore();
    // center vertically if rounding leaves a sliver
    g.drawImage(buf, 0, 0, AW, AH, 0, 0, AW * PXK, AH * PXK);
    // HUD art: hearts/ammo are DOM; progress bar in pixel style
    if (state === 'play' || state === 'busted') {
      const w = Math.min(110, Math.round(AW * 0.3)), x0 = Math.round(AW / 2 - w / 2), y0 = 20;
      const kx = PXK;
      g.fillStyle = '#241410'; g.fillRect((x0 - 1) * kx, (y0 - 1) * kx, (w + 2) * kx, 5 * kx);
      g.fillStyle = '#5a3620'; g.fillRect(x0 * kx, y0 * kx, w * kx, 3 * kx);
      g.fillStyle = '#f2c27a'; g.fillRect(x0 * kx, y0 * kx, Math.max(2, Math.round(w * clamp((bojo.x - st.start.x) / (st.goalX - st.start.x), 0, 1))) * kx, 3 * kx);
      // post office marker at end
      g.fillStyle = '#b5432f'; g.fillRect((x0 + w) * kx, (y0 - 2) * kx, 2 * kx, 7 * kx);
    }
    if (fx.flash > 0 && !RM) { g.fillStyle = 'rgba(255,255,255,' + (fx.flash * 0.55).toFixed(3) + ')'; g.fillRect(0, 0, cv.width, cv.height); }
  }

  // ----- scoring -----
  function scoreOf() {
    const delivered = results.length;
    const t = +time.toFixed(2);
    const timeBonus = busted ? 0 : Math.round(Math.max(0, PAR - t) * TIME_K);
    const speed = busted ? 0 : Math.round(Math.max(0, 1500 - t * 12));
    const pick = pickups * PICKUP_PTS;
    const hearts = busted ? 0 : (MAX_HEARTS - strikes) * HEART_PTS;
    const clean = results.filter((r) => r.clean).length * CLEAN_PTS;
    const done = busted ? delivered * BUSTED_STREET_PTS : COMPLETE_PTS;
    const score = Math.max(0, speed + timeBonus + pick + hearts + clean + done);
    return { score, time: t, timeBonus, speed, pickups, pickupBonus: pick, heartsLeft: MAX_HEARTS - strikes, heartBonus: hearts, cleanStreets: results.filter((r) => r.clean).length, cleanBonus: clean, completionBonus: done, delivered, strikes, busted, seed };
  }
  function finish(wasBusted) {
    busted = !!wasBusted;
    runEndCb(busted ? 'busted' : 'complete'); setState('end');
    if (!busted) audio.voices.sayPolite(vTurn('win', BOJO_WIN_POOL), false); // v0.3.9: Bojo win line, round-robin
    E.hud.hidden = true; showControls(false); E.clear.hidden = true; E.list.hidden = true; E.toast.hidden = true; E.hint.hidden = true;
    auto = null;
    const res = scoreOf();
    const best = getBest(), isNew = res.score > 0 && (best == null || res.score > best); if (isNew) setBest(res.score);
    const result = { ...res, best: isNew ? res.score : best, newBest: isNew, rank: rankOf(res.score, busted), streets: results.map((r) => ({ ...r })), version: VERSION };
    q('endk').textContent = busted ? 'Dragged off by Woody and the Aces' : 'All four telegrams delivered, and Shelly carried Bojo out of town!';
    q('endscore').textContent = fmtScore(res.score); q('endrank').textContent = result.rank; q('endnew').hidden = !isNew;
    q('endline').textContent = busted ? 'Knocked down, dragged off, and back on his feet next run.' : res.cleanStreets === STREETS ? 'Bojo runs everything! Not one violation.' : 'Telegrams delivered.';
    q('best1').textContent = 'Best: ' + fmtScore(result.best);
    q('seedlab').textContent = 'Street seed ' + seed + (showSeedHint && !fixedSeed ? '  ·  replay with ?seed=' + seed : '');
    const ol = q('streetlist'); ol.textContent = '';
    for (let i = 0; i < STREETS; i++) { const r = results[i]; const li = document.createElement('li'); li.append('Street ' + (i + 1)); const b = document.createElement('b'); b.textContent = r ? (r.clean ? 'Clean' : r.strikes + (r.strikes === 1 ? ' strike' : ' strikes')) : 'Not reached'; li.appendChild(b); ol.appendChild(li); }
    const parts = ['Time ' + fmtTime(res.time), 'Treats ' + res.pickups + ' (+' + res.pickupBonus + ')', 'Hearts ' + res.heartsLeft + ' (+' + res.heartBonus + ')'];
    q('breakdown').textContent = parts.join('  ·  ');
    if (res.score < MIN_SAVE_SCORE) { saveForm.hidden = true; }
    E.end.hidden = false; audio.play(busted ? 'busted' : 'end', 0.8);
    say((busted ? 'Run over. Bojo always comes back. ' : 'Run complete. ') + 'Score ' + res.score + '. ' + result.rank);
    try { opts.onEnd && opts.onEnd(result); } catch {}
    try { el.dispatchEvent(new CustomEvent('restraining-order:end', { detail: result, bubbles: true })); } catch {}
    refreshTeaser(); draw();
    try { q('again').focus({ preventScroll: true }); } catch {}
  }

  // v0.3.8: copy a playable ?seed= link (clipboard API, then execCommand fallback, then show the link)
  let lastCopy = null;
  function seedUrl() {
    let u; try { u = new URL(typeof opts.shareUrl === 'function' ? opts.shareUrl(seed) : (opts.shareUrl || location.href), location.href); } catch { return '?seed=' + seed; }
    u.searchParams.set('seed', String(seed)); return u.href;
  }
  async function copySeed() {
    const url = seedUrl(), b = q('copyseed'); let ok = false, how = 'clipboard';
    try { if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(url); ok = true; } } catch {}
    if (!ok) { how = 'execCommand'; try { const ta = document.createElement('textarea'); ta.value = url; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0'; document.body.appendChild(ta); ta.select(); ok = !!document.execCommand('copy'); ta.remove(); } catch {} }
    if (!ok) { how = 'shown'; q('seedlab').textContent = url; }
    lastCopy = { url, ok, how }; audio.play('click', 0.5);
    b.textContent = ok ? 'Copied!' : 'Copy this link'; b.classList.toggle('is-ok', ok); clearTimeout(b._t);
    b._t = later(() => { b.textContent = 'Copy seed link'; b.classList.remove('is-ok'); }, 1800);
    say(ok ? 'Seed link copied.' : 'Copy this link: ' + url);
  }
  function syncMute() { const m = audio.muted, b = q('mute'); b.textContent = m ? 'Unmute' : 'Mute'; b.setAttribute('aria-pressed', m ? 'true' : 'false'); root.classList.toggle('is-muted', m); }
  function toggleMute() { audio.setMuted(!audio.muted); syncMute(); if (!audio.muted) audio.play('click', 0.5); say(audio.muted ? 'Sound muted.' : 'Sound on.'); }
  function pause() { if (state !== 'play') return; keys.clear(); touch.left = touch.right = touchJump = false; E.pause.hidden = false; setState('paused'); musicHoldCheck(); }
  function resume() { if (state !== 'paused') return; audio.unlock(); E.pause.hidden = true; E.hud.hidden = false; showControls(true); setState('play'); lastT = performance.now(); loop(); musicHoldCheck(); }

  // ----- input -----
  on(stage, 'contextmenu', (e) => e.preventDefault());
  const MOVE_KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyA', 'KeyD', 'KeyW', 'KeyS'];
  const JUMP_KEYS = ['Space', 'KeyW', 'ArrowUp'];
  // v0.3.3: keys only act when focus is inside this game (or on nothing in particular), so a modal's own buttons keep their keys
  const keysMine = (e) => { const ae = document.activeElement; const t = e.target; if (t && root.contains(t)) return true; return !ae || ae === document.body || ae === document.documentElement || root.contains(ae); };
  const SCROLL_KEYS = ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown'];
  on(window, 'keydown', (e) => {
    if (!keysMine(e)) return;
    if (SCROLL_KEYS.includes(e.code) && !(e.target && e.target.closest && e.target.closest('input,textarea,select'))) e.preventDefault(); // never scroll the page behind the game / modal
    const t = e.target; const typing = t && t.closest && t.closest('input');
    if (typing) return;
    if (state === 'play') {
      if (JUMP_KEYS.includes(e.code)) { if (!e.repeat) pressJump(); keys.add(e.code); e.preventDefault(); return; }
      if (MOVE_KEYS.includes(e.code)) { keys.add(e.code); e.preventDefault(); return; }
      if (e.code === 'KeyF' || e.code === 'KeyX') { if (!e.repeat) fireShot(); e.preventDefault(); return; }
    } else if (MOVE_KEYS.includes(e.code) && (state === 'list' || state === 'clear')) { /* ignore */ }
    if (e.code === 'Escape' && state === 'play') { pause(); return; }
    if (e.code === 'KeyM' && !e.repeat && state !== 'idle') { toggleMute(); return; } // v0.3.8
    if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat) { if (t && t.closest && t.closest('button,input')) return; if (state === 'list') { e.preventDefault(); go(); } else if (state === 'paused') { e.preventDefault(); resume(); } else if (state === 'clear') { e.preventDefault(); E.clear.hidden = true; nextStreet(); } }
  });
  on(window, 'keyup', (e) => { keys.delete(e.code); });
  on(window, 'blur', () => { keys.clear(); touch.left = touch.right = touchJump = false; unfocused = true; musicHoldCheck(); });
  on(window, 'focus', () => { unfocused = false; musicHoldCheck(); });
  const holdBtn = (btn, down, up) => {
    on(btn, 'pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); audio.unlock(); btn.classList.add('is-down'); try { btn.setPointerCapture(e.pointerId); } catch {} down(); });
    const rel = () => { btn.classList.remove('is-down'); up(); };
    on(btn, 'pointerup', rel); on(btn, 'pointercancel', rel); on(btn, 'lostpointercapture', rel);
    on(btn, 'keydown', (e) => { if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat) { down(); } });
    on(btn, 'keyup', (e) => { if (e.code === 'Space' || e.code === 'Enter') up(); });
  };
  holdBtn(E.left, () => { touch.left = true; }, () => { touch.left = false; });
  holdBtn(E.right, () => { touch.right = true; }, () => { touch.right = false; });
  holdBtn(E.jump, () => { touchJump = true; if (state === 'play') pressJump(); }, () => { touchJump = false; });
  on(q('play'), 'click', (e) => { e.preventDefault(); startRun(); });
  on(q('again'), 'click', (e) => { e.preventDefault(); startRun(); });
  on(q('go'), 'click', (e) => { e.preventDefault(); go(); });
  on(q('nextst'), 'click', (e) => { e.preventDefault(); audio.unlock(); E.clear.hidden = true; nextStreet(); });
  on(q('pausebtn'), 'click', (e) => { e.preventDefault(); pause(); });
  on(E.fire, 'pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); audio.unlock(); E.fire.classList.add('is-down'); fireShot(); });
  on(E.fire, 'pointerup', () => E.fire.classList.remove('is-down')); on(E.fire, 'pointercancel', () => E.fire.classList.remove('is-down'));
  on(E.fire, 'click', (e) => { e.preventDefault(); if (e.detail === 0) fireShot(); });
  on(q('resume'), 'click', resume);
  on(q('restart'), 'click', (e) => { e.preventDefault(); if (state !== 'paused') return; E.pause.hidden = true; startRun(true); });
  on(q('mute'), 'click', (e) => { e.preventDefault(); toggleMute(); });
  on(q('copyseed'), 'click', (e) => { e.preventDefault(); copySeed(); });
  syncMute();
  { const art = q('bojoart'); art.onload = () => { art.hidden = false; }; art.onerror = () => { art.hidden = true; root.classList.add('no-bojo-art'); }; art.src = new URL('rr_char_bojo.webp', base).href; }
  on(document, 'visibilitychange', () => { if (document.hidden) pause(); musicHoldCheck(); });
  const io = typeof IntersectionObserver === 'function' ? new IntersectionObserver((es) => { if (es.length && es[es.length - 1].intersectionRatio < 0.2) pause(); }, { threshold: [0, 0.2] }) : null;
  io && io.observe(stage); off.push(() => io && io.disconnect());
  // ----- leaderboard -----
  const board = makeBoard(opts);
  let lbFrom = 'start', lbReturn = null, submittedRun = -1, submitting = false, lastSubmitAt = 0, myEntry = null;
  const saveForm = q('save'), nameIn = q('name'), submitBtn = q('submit'), saveMsg = q('savemsg');
  function setTopTeaser(list) {
    const t = q('top');
    if (list && list.length) { t.textContent = 'Top: ' + fmtScore(list[0].score) + ' by '; const n = document.createElement('span'); n.textContent = list[0].name; t.appendChild(n); }
    else t.textContent = list ? 'Be the first on the leaderboard' : '';
  }
  async function refreshTeaser() { try { setTopTeaser(await board.top()); } catch { const b = getBest(); q('top').textContent = b != null ? 'Your best: ' + fmtScore(b) : ''; } }
  function renderList(list) {
    const ol = q('lblist'); ol.textContent = '';
    list.slice(0, 10).forEach((e, i) => {
      const li = document.createElement('li');
      if (myEntry && e.name === myEntry.name && e.score === myEntry.score) li.classList.add('is-me');
      const rk = document.createElement('b'); rk.textContent = String(i + 1);
      const nm = document.createElement('span'); nm.textContent = e.name; // text only
      const sc = document.createElement('em'); sc.textContent = fmtScore(e.score);
      li.append(rk, nm, sc); ol.appendChild(li);
    });
  }
  async function openLb(from) {
    lbFrom = from; lbReturn = document.activeElement; E.start.hidden = true; E.end.hidden = true; E.lb.hidden = false;
    q('lbscope').textContent = (board.remote ? 'Top 10' : 'Top 10 on this device') + ' \u00b7 highest score';
    const msg = q('lbmsg'); msg.hidden = false; msg.textContent = 'Loading...'; q('lblist').textContent = ''; q('myrank').textContent = myEntry && myEntry.rank ? 'Your rank: #' + myEntry.rank : '';
    try { q('lbback').focus({ preventScroll: true }); } catch {}
    try { const list = await board.top(); if (E.lb.hidden || !instances.has(el)) return; msg.hidden = list.length > 0; msg.textContent = list.length ? '' : 'No scores yet. Be the first!'; renderList(list); setTopTeaser(list); }
    catch { if (E.lb.hidden || !instances.has(el)) return; msg.hidden = false; msg.textContent = (typeof navigator !== 'undefined' && navigator.onLine === false) ? 'You are offline. Scores will show when you are back online.' : 'Could not load the leaderboard. Try again later.'; }
  }
  function closeLb() { E.lb.hidden = true; if (lbFrom === 'end') E.end.hidden = false; else E.start.hidden = false; try { lbReturn && lbReturn.focus && lbReturn.focus({ preventScroll: true }); } catch {} }
  const MIN_SAVE_SCORE = 1; // runs scoring 0 are not saved to any board
  function resetSave() { submittedRun = -1; myEntry = null; saveForm.hidden = false; submitBtn.disabled = false; nameIn.disabled = false; nameIn.value = lastName(); saveMsg.textContent = ''; saveMsg.classList.remove('is-ok'); }
  async function doSubmit(e) {
    e && e.preventDefault();
    const now = performance.now();
    if (state !== 'end' || submitting || submittedRun === runId || now - lastSubmitAt < 1200) return;
    if (scoreOf().score < MIN_SAVE_SCORE) { saveForm.hidden = true; return; }
    const v = validName(nameIn.value);
    if (!v.ok) { saveMsg.textContent = v.msg; saveMsg.classList.remove('is-ok'); try { nameIn.focus({ preventScroll: true }); } catch {} return; }
    lastSubmitAt = now; submitting = true; submitBtn.disabled = true; saveMsg.textContent = 'Saving...'; saveMsg.classList.remove('is-ok');
    const thisRun = runId, score = scoreOf().score;
    try {
      const r = await board.submit({ name: v.name, score });
      if (!instances.has(el)) return;
      rememberName(v.name); submittedRun = thisRun; myEntry = { name: v.name, score, rank: r.rank };
      saveMsg.textContent = 'Saved as ' + v.name + (r.rank ? '. Rank #' + r.rank : '.'); saveMsg.classList.add('is-ok'); nameIn.disabled = true;
      say('Score saved. ' + (r.rank ? 'Rank ' + r.rank + '.' : '')); refreshTeaser();
    } catch { submitBtn.disabled = false; saveMsg.textContent = (typeof navigator !== 'undefined' && navigator.onLine === false) ? 'Offline. Your score was not saved. Try again later.' : 'Could not save your score. Tap Save to try again.'; }
    finally { submitting = false; }
  }
  on(saveForm, 'submit', doSubmit);
  let composing = false;
  const trimName = () => { const a = Array.from(nameIn.value); if (a.length > NAME_MAX) nameIn.value = a.slice(0, NAME_MAX).join(''); };
  on(nameIn, 'compositionstart', () => { composing = true; }); on(nameIn, 'compositionend', () => { composing = false; trimName(); }); on(nameIn, 'input', () => { if (!composing) trimName(); });
  on(q('lbopen0'), 'click', () => openLb('start')); on(q('lbopen1'), 'click', () => openLb('end')); on(q('lbback'), 'click', closeLb);
  on(E.lb, 'keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); closeLb(); } });


  remeasure(); refreshTeaser(); loop();

  const hooks = {
    teleport(x, y) { bojo.x = x; bojo.y = y == null ? (topAt(st, x) ?? GROUND) : y; bojo.vx = 0; bojo.vy = 0; bojo.safe = { x: bojo.x, y: bojo.y }; view.camX = clamp(bojo.x - view.VW * camFrac(), -60, Math.max(-60, st.width - view.VW)); draw(); },
    setImmune(v) { bojo.immune = v ? 1e9 : 0; },
    freeze(v = true) { frozen = !!v; },
    autopilot(v = true) { auto = v ? { dir: 1, hold: true } : null; },
    setTime(t) { time = t; },
    toGoal() { bojo.x = st.goalX + 2; bojo.y = GROUND; bojo.vy = 0; },
    fire() { fireShot(); },
    setAmmo(n) { ammo = clamp(n | 0, 0, MAX_AMMO); updateHud(); },
    setStrikes(n) { strikes = clamp(n | 0, 0, MAX_HEARTS); updateHud(); },
    moveChaser(i, x, y, s2) { const c = st.chasers[i]; if (c) { c.x = x; if (y != null) c.y = y; if (s2) c.state = s2; c.stun = 0; } },
    removeChasers() { st.chasers.length = 0; },
    freezeChasers(v = true) { for (const c of st.chasers) { c.state = v ? 'frozen' : 'chase'; } },
    removeRings() { st.rings.length = 0; },
    setSeed(s) { seed = s >>> 0; streets = generateRun(seed, pool); },
    pressJump() { pressJump(); },
    jump() { pressJump(); },
  };
  const handle = {
    el, root, start: startRun, pause, resume,
    unmount() { if (!instances.has(el)) return; instances.delete(el); cancelAnimationFrame(raf); raf = 0; off.splice(0).forEach((f) => f()); runEndCb('unmount'); timers.forEach(clearTimeout); timers.clear(); audio.dispose(); root.dataset.rrState = 'gone'; root.remove(); styleEl.remove(); st = null; streets = []; auto = null; },
    debug: () => ({ v038: { muted: audio.muted, lastCopy, seedUrl: seedUrl(), tags: tagDbg }, voices: audio.voices.stats(), ride: { riding, mounted, intro: introT > 0, escape: state === 'escape' }, state, street, seed, time: +time.toFixed(2), strikes, pickups, busted, results: results.map((r) => ({ ...r })), score: scoreOf(), board: board.remote ? 'remote' : 'local', audio: audio.stats(), music: audio.music.stats(), runActive, runs: runLog.slice(-20), events: events.slice(-40),
      bojo: { x: +bojo.x.toFixed(1), y: +bojo.y.toFixed(1), vx: +bojo.vx.toFixed(1), vy: +bojo.vy.toFixed(1), onGround: bojo.onGround, immune: bojo.immune, safe: { ...bojo.safe }, plat: bojo.plat && bojo.plat.kind }, keys: [...keys], touch: { ...touch, jump: touchJump },
      ammo, hearts: MAX_HEARTS - strikes, helps,
      chasers: st ? st.chasers.map((c) => ({ x: +c.x.toFixed(1), y: +c.y.toFixed(1), woody: c.woody, kind: c.kind, name: c.name, state: c.state, stun: +c.stun.toFixed(2), onGround: c.onGround })) : [],
      tripp: st && st.tripp ? { ...st.tripp } : null,
      world: st ? { width: st.width, goalX: st.goalX, rings: st.rings.map((p) => ({ name: p.name, x: p.x, y: p.y, r: p.r, base: p.base, onUpper: p.onUpper })), plats: st.plats.map((p) => ({ x: p.x, y: p.y, w: p.w, kind: p.kind })), picks: st.picks.map((p) => ({ x: p.x, y: p.y, kind: p.kind, got: p.got })), valid: validateStreet(st) } : null,
      run: streets.map((s) => ({ n: s.n, rings: s.rings.length, valid: validateStreet(s).ok, tries: s.tries })),
      view: { ...view } }),
    frames: () => frames.slice(),
    hooks,
  };
  instances.set(el, handle);
  if (opts.autostart) startRun();
  return handle;
}
export function unmount(el) { if (el) { const h = instances.get(el); h && h.unmount(); } else [...instances.values()].forEach((h) => h.unmount()); }
export default { mount, unmount, VERSION };
