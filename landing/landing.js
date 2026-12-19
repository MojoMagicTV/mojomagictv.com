// t929u: approved REV2 montage plays as one looping clip; brief, restrained static on its internal cuts (from montage.json cuts), never under motion-off.
// t907u DRAFT: landing TV. Montage clips come ONLY from montage.json (empty until Mojo approves clips). Sound starts OFF; only a click turns it on.
const KEY = 'mojo:sound';
export function mountLanding(doc = document, { fetchJson = (u) => fetch(u).then((r) => r.json()), win = window } = {}) {
  const v = doc.querySelector('[data-video]'), empty = doc.querySelector('[data-empty]'), screen = doc.querySelector('[data-screen]');
  const snd = doc.querySelector('[data-sound]'), cont = doc.querySelector('[data-continue]'), live = doc.querySelector('[data-live]');
  const reduce = () => doc.documentElement.classList.contains('motion-off') || !!win.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let clips = [], i = 0, soundOn = false, alive = true, cutT = 0, cuts = [], lastT = 0, glT = 0;
  const setSound = (on) => { soundOn = on; v.muted = !on; snd.setAttribute('aria-pressed', String(on)); snd.textContent = on ? 'Sound: on' : 'Sound: off'; try { win.localStorage.setItem(KEY, on ? 'on' : 'off'); } catch {} if (live) live.textContent = on ? 'Sound on.' : 'Sound off.'; };
  const sync = () => { const has = clips.length > 0; v.hidden = !has; empty.hidden = has; snd.disabled = !has; snd.title = has ? '' : 'The montage is not ready yet'; };
  const cut = () => { if (reduce()) return; screen.classList.add('is-cut'); clearTimeout(cutT); cutT = setTimeout(() => screen.classList.remove('is-cut'), 340); };
  const glitch = () => { if (reduce()) return; screen.classList.add('is-glitch'); clearTimeout(glT); glT = setTimeout(() => screen.classList.remove('is-glitch'), 180); };
  const onTime = () => { const t = v.currentTime || 0; if (t < lastT) lastT = 0; if (cuts.some((c) => c > lastT && c <= t)) glitch(); lastT = t; };
  v.addEventListener('timeupdate', onTime);
  const load = (k) => { const c = clips[k]; if (!c) return; cut(); cuts = Array.isArray(c.cuts) ? c.cuts.filter(Number.isFinite) : []; lastT = 0; v.loop = !!c.loop && clips.length === 1; v.src = c.src; if (c.poster) v.poster = c.poster; v.setAttribute('aria-label', `Channel highlight: ${c.title || 'clip'}`); if (!reduce()) v.play?.().catch(() => {}); };
  const next = () => { if (!alive || !clips.length) return; i = (i + 1) % clips.length; load(i); };
  v.addEventListener('ended', next);
  snd.addEventListener('click', () => { if (snd.disabled) return; setSound(!soundOn); if (soundOn && v.paused) v.play?.().catch(() => {}); });
  const vis = () => { if (doc.hidden) v.pause?.(); else if (clips.length && !reduce()) v.play?.().catch(() => {}); };
  doc.addEventListener('visibilitychange', vis);
  const teardown = () => { alive = false; clearTimeout(cutT); clearTimeout(glT); v.removeEventListener('timeupdate', onTime); v.pause?.(); v.removeAttribute('src'); doc.removeEventListener('visibilitychange', vis); };
  cont.addEventListener('click', () => { teardown(); }); win.addEventListener?.('pagehide', teardown);
  v.muted = true; sync();
  const ready = fetchJson('./montage.json').then((d) => { clips = Array.isArray(d?.clips) ? d.clips.filter((c) => c && c.src) : []; sync(); if (clips.length) load(0); }).catch(() => { clips = []; sync(); });
  return { ready, teardown, state: () => ({ clips: clips.length, soundOn, alive, muted: v.muted }) };
}
if (typeof document !== 'undefined' && document.querySelector?.('[data-screen]')) mountLanding();
