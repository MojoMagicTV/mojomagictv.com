/*!
 * sx70-toy.js — interactive 3D folding instant camera toy (Polaroid SX-70 style) for Mojo's Off Camera page.
 * v0.1.0 · GameDev BOT · three.js r170 (MIT). Model: see README.md for the CC BY 4.0 credit.
 *
 *   import { mount } from './sx70-toy.js';
 *   const toy = mount(document.querySelector('#sx70'), { modelUrl: './assets/sx70_lite.glb' });
 *   // later: toy.unmount();
 *
 * States: loading -> closed -> opening -> open -> closing -> closed
 * Default paths are resolved relative to this module (./vendor, ./assets), so no import map or CDN is needed.
 */
export const VERSION = '0.1.0';

const MODULE_URL = import.meta.url;
const rel = (p) => new URL(p, MODULE_URL).href;

const DEFAULTS = {
  modelUrl: rel('./assets/sx70_offcamera_lite.glb'),
  threeUrl: rel('./vendor/three/build/three.module.min.js'),
  gltfLoaderUrl: rel('./vendor/three/examples/jsm/loaders/GLTFLoader.js'),
  roomEnvUrl: rel('./vendor/three/examples/jsm/environments/RoomEnvironment.js'),
  three: null, GLTFLoader: null, RoomEnvironment: null,   // optional pre-imported modules (same three instance!)
  zoomFactor: 1.3,
  expandOverlay: false,      // grow the stage beyond the container while open (fixed-position overlay)
  overlayScale: 1.6,         // overlay size relative to the container (capped to the viewport)
  backdrop: false,           // dim backdrop behind the stage while open (clicking it closes)
  fit: 0.8,
  overflowMargin: true,      // default mode: let the transparent canvas extend past the container while open,
                             // so the +30% zoom (and drag-orbit) never clips at the container edge                 // fraction of the stage the resting (closed) camera fills
  autoFit: true,             // pull the view back just enough that the opened camera at zoomFactor never clips
  orbitSafe: false,           // ...at ANY drag-orbit angle (false = only guarantee the resting open angle)             // pull back just enough that open + zoomFactor never clips (any orbit angle)
  viewDir: [0.62, 0.5, 0.78],// resting view direction (camera sits on this side of the model)
  restYaw: 0,                // extra yaw of the model at rest (radians)
  float: true,               // idle bob + sway while closed
  shadow: true,              // soft contact shadow under the floating camera
  hideNodes: ['case_body'],  // nodes hidden on load (the v2 GLB ships the leather case beside the camera)
  hideColliders: true,       // hide col_* meshes
  openSpeed: 1.35, closeSpeed: 1.6,   // clip playback rates for open / close
  sfxBaseUrl: null, muted: false, volume: 0.8,
  sfx: { open: 'bellows_extend_rustle_01', close: 'bellows_collapse_01', shutter: 'shutter_press_04' },
  hint: true,                // small "Esc / click outside to close" hint while open
  hintText: 'Drag to rotate · click outside or Esc to close',
  maxPixelRatio: 2,
  pauseOffscreen: true,
  ariaLabel: 'Polaroid SX-70 camera. Press Enter or Space to open it, Escape to close it.',
  onOpen: null, onClose: null, onShutter: null, onReady: null, onError: null,
};

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (cur, target, lambda, dt) => lerp(cur, target, 1 - Math.exp(-lambda * dt));
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export function mount(container, opts = {}) {
  if (!container || !container.appendChild) throw new Error('sx70-toy: mount(container) needs a DOM element');
  const o = Object.assign({}, DEFAULTS, opts);
  o.sfx = Object.assign({}, DEFAULTS.sfx, opts.sfx || {});
  const listeners = [];   // [target, type, fn, options] — all removed on unmount
  const on = (t, type, fn, options) => { t.addEventListener(type, fn, options); listeners.push([t, type, fn, options]); };

  // ---------- DOM ----------
  const prevPosition = container.style.position;
  if (getComputedStyle(container).position === 'static') container.style.position = 'relative';
  const stage = document.createElement('div');
  stage.className = 'sx70-toy-stage';
  stage.setAttribute('data-sx70-toy', VERSION);
  Object.assign(stage.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', overflow: 'visible', touchAction: 'none', outline: 'none' });
  stage.tabIndex = 0;
  stage.setAttribute('role', 'button');
  stage.setAttribute('aria-label', o.ariaLabel);
  stage.setAttribute('aria-expanded', 'false');
  const canvas = document.createElement('canvas');
  Object.assign(canvas.style, { position: 'absolute', left: '0', top: '0', width: '100%', height: '100%', display: 'block', background: 'transparent' });
  stage.appendChild(canvas);
  const hint = document.createElement('div');
  hint.className = 'sx70-toy-hint';
  hint.textContent = o.hintText;
  hint.setAttribute('aria-hidden', 'true');
  Object.assign(hint.style, { position: 'absolute', left: '50%', top: '3%', transform: 'translateX(-50%)', padding: '4px 10px',
    borderRadius: '999px', font: '12px/1.4 system-ui, sans-serif', color: 'rgba(255,240,220,.85)', background: 'rgba(20,12,8,.45)',
    pointerEvents: 'none', opacity: '0', transition: 'opacity .35s', whiteSpace: 'nowrap', maxWidth: '92%', overflow: 'hidden' });
  if (o.hint) stage.appendChild(hint);
  const backdrop = document.createElement('div');
  backdrop.className = 'sx70-toy-backdrop';
  Object.assign(backdrop.style, { position: 'fixed', inset: '0', background: 'rgba(8,5,3,.55)', opacity: '0', transition: 'opacity .4s',
    pointerEvents: 'none', zIndex: '9998', display: o.backdrop ? 'block' : 'none' });
  container.appendChild(stage);

  // ---------- state ----------
  let THREE = null, renderer = null, scene, camera, pmremRT = null, envScene = null;
  let mixer = null, model = null, clips = {}, act = { open: null, close: null };
  let orbitG, swayG, modelG, shadow = null, flash = null, flashTex = null;
  let shutterNode = null, shutterRestZ = 0, shutterT = -1, shutterCount = 0;
  const raycaster0 = { r: null };
  let state = 'loading';
  let disposed = false, ready = false, loadToken = 0;
  let raf = 0, lastT = 0, clock = 0, running = false;
  let visible = true, pageVisible = !document.hidden;
  // fold: which clip drives the pose and its time
  let foldClip = 'open', foldTime = 0, foldTarget = 0; // foldTarget 0 closed, 1 open (direction of travel)
  let openAmt = 0;            // 0..1 how open the toy is (drives zoom), eased
  let zoom = 1, zoomGoal = 1;
  let yaw = 0, pitch = 0, yawV = 0, pitchV = 0, restPitch = 0;
  let hover = 0, hoverTarget = 0, press = 0, pressT = -1, flashT = -1;
  let fitDist = 1, baseDist = 1, fitSafe = 1, pull = 1, fitSafeOrbit = 1, fitSafeRest = 1;
  let stageW = 1, stageH = 1, canvasX = 0, canvasY = 0, canvasW = 1, canvasH = 1;
  let bufW = 0, bufH = 0, bufPR = 0;
  let viewW = 1, viewH = 1;      // the visible window of the canvas (container, or the overlay stage)
  let overlayT = 0, lastMarginKey = -1;           // 0 container, 1 expanded overlay
  let overlayRect = null;
  let muted = !!o.muted;
  const stats = { frames: 0, loads: 0 };

  const emit = (name, arg) => { const f = o[name]; if (typeof f === 'function') { try { f(arg, api); } catch (e) { console.error('[sx70-toy] ' + name + ' callback failed', e); } } };

  // ---------- audio (optional) ----------
  let audioOK = null;
  const audioPool = new Map();
  function sfxUrl(stem) {
    const base = String(o.sfxBaseUrl).replace(/\/?$/, '/');
    if (audioOK === null) { const a = document.createElement('audio'); audioOK = a.canPlayType && a.canPlayType('audio/ogg; codecs="vorbis"') ? 'ogg' : 'mp3'; }
    return base + stem + '.' + audioOK;
  }
  function playSfx(kind) {
    if (!o.sfxBaseUrl || muted || disposed) return;
    try {
      const stem = o.sfx[kind]; if (!stem) return;
      let a = audioPool.get(stem);
      if (!a) { a = new Audio(sfxUrl(stem)); a.preload = 'auto'; audioPool.set(stem, a); }
      a.volume = clamp(o.volume, 0, 1);
      a.currentTime = 0;
      const p = a.play(); if (p && p.catch) p.catch(() => {});
    } catch (e) { /* audio is optional */ }
  }

  // ---------- loading ----------
  async function loadLibs() {
    const [T, G, R] = await Promise.all([
      o.three ? Promise.resolve(o.three) : import(o.threeUrl),
      o.GLTFLoader ? { GLTFLoader: o.GLTFLoader } : import(o.gltfLoaderUrl),
      o.RoomEnvironment ? { RoomEnvironment: o.RoomEnvironment } : import(o.roomEnvUrl),
    ]);
    return { THREE: T, GLTFLoader: G.GLTFLoader, RoomEnvironment: R.RoomEnvironment };
  }

  function initRenderer() {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power', premultipliedAlpha: true });
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(32, 1, 0.01, 20);
    raycaster0.r = new THREE.Raycaster();
    // studio environment for chrome / leather reflections
    const pmrem = new THREE.PMREMGenerator(renderer);
    envScene = new libsCache.RoomEnvironment();
    pmremRT = pmrem.fromScene(envScene, 0.04);
    pmrem.dispose();
    disposeTree(envScene); envScene = null;
    scene.environment = pmremRT.texture;
    const key = new THREE.DirectionalLight(0xfff1e0, 1.6); key.position.set(0.4, 0.8, 0.6); scene.add(key);
    const fill = new THREE.DirectionalLight(0xdfe8ff, 0.5); fill.position.set(-0.6, 0.3, -0.4); scene.add(fill);
    orbitG = new THREE.Group(); swayG = new THREE.Group(); modelG = new THREE.Group();
    orbitG.add(swayG); swayG.add(modelG); scene.add(orbitG);
  }
  let libsCache = null;

  // Dispose every geometry, material and texture under a root (incl. env maps & morph targets live in geometry).
  function disposeTree(root) {
    if (!root) return;
    const mats = new Set(), texs = new Set();
    root.traverse((n) => {
      if (n.geometry) n.geometry.dispose();
      const m = n.material; if (!m) return;
      (Array.isArray(m) ? m : [m]).forEach((mm) => mats.add(mm));
      if (n.isLight && n.shadow && n.shadow.dispose) n.shadow.dispose();
    });
    mats.forEach((m) => {
      for (const k in m) { const v = m[k]; if (v && v.isTexture) texs.add(v); }
      if (m.uniforms) for (const k in m.uniforms) { const v = m.uniforms[k] && m.uniforms[k].value; if (v && v.isTexture) texs.add(v); }
      m.dispose();
    });
    texs.forEach((t) => { if (t.source && t.source.data && typeof t.source.data.close === 'function') { try { t.source.data.close(); } catch (e) {} } t.dispose(); });
  }

  function unloadModel() {
    if (!model) return;
    if (mixer) { mixer.stopAllAction(); mixer.uncacheRoot(model); }
    modelG.remove(model);
    disposeTree(model);
    model = null; mixer = null; act = { open: null, close: null, shutter: null }; clips = {}; shutterNode = null; shutterT = -1;
  }

  async function loadModel(url) {
    const token = ++loadToken;
    const loader = new libsCache.GLTFLoader();
    const gltf = await loader.loadAsync(url);
    if (disposed || token !== loadToken) { disposeTree(gltf.scene); return false; }
    unloadModel();
    model = gltf.scene;
    stats.loads++;
    clips = {};
    gltf.animations.forEach((c) => { clips[c.name] = c; });
    model.traverse((n) => {
      if (o.hideColliders && n.name && n.name.startsWith('col_')) n.visible = false;
      if (n.isMesh) { n.frustumCulled = false; }
    });
    (o.hideNodes || []).forEach((nm) => { const n = model.getObjectByName(nm); if (n) n.visible = false; });
    shutterNode = model.getObjectByName('shutter_button') || null;
    if (shutterNode) shutterRestZ = shutterNode.position.z;
    modelG.add(model);
    mixer = new THREE.AnimationMixer(model);
    if (!clips.camera_open) throw new Error('sx70-toy: model has no "camera_open" clip');
    act.open = mixer.clipAction(clips.camera_open);
    act.close = clips.camera_close ? mixer.clipAction(clips.camera_close) : null;
    act.shutter = clips.shutter_button_open ? mixer.clipAction(clips.shutter_button_open) : null;
    [act.open, act.close, act.shutter].forEach((a) => { if (a) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; a.play(); a.paused = true; } });
    if (act.shutter) { act.shutter.enabled = false; }   // only enabled while a press plays
    shutterT = -1;
    // keep whatever pose we had (e.g. hot-swap while open)
    foldClip = 'open'; foldTime = foldTarget ? clips.camera_open.duration : 0;
    applyFold();
    measureFit();
    buildShadowAndFlash();
    return true;
  }

  // pose the model from the active fold clip
  function applyFold() {
    if (!mixer) return;
    const a = foldClip === 'close' && act.close ? act.close : act.open;
    const b = a === act.open ? act.close : act.open;
    if (b) b.enabled = false;
    a.enabled = true; a.paused = true; a.setEffectiveWeight(1);
    a.time = clamp(foldTime, 0, a.getClip().duration);
    mixer.update(0);
    model.updateMatrixWorld(true);
  }
  function foldProgress() { // 0 closed .. 1 open (approx, for info)
    if (foldClip === 'close' && act.close) return 1 - foldTime / act.close.getClip().duration;
    return foldTime / act.open.getClip().duration;
  }

  // visible bounds of the camera (skips hidden nodes such as the case and col_*)
  // Visible bounds of the camera, morph-aware (bellows / viewfinder skirt use morph targets, and
  // three's geometry bounding boxes span ALL morph targets, which would badly overestimate the size).
  const _bv = null;
  function visibleBox(target) {
    const box = target || new THREE.Box3(); box.makeEmpty();
    const v = new THREE.Vector3();
    model.updateMatrixWorld(true);
    const walk = (n) => {
      if (!n.visible) return;
      if (n.isMesh && n.geometry && n.geometry.attributes.position && !(n.name && n.name.startsWith('col_'))) {
        const cnt = n.geometry.attributes.position.count;
        for (let i = 0; i < cnt; i++) { n.getVertexPosition(i, v); v.applyMatrix4(n.matrixWorld); box.expandByPoint(v); }
      }
      for (const c of n.children) walk(c);
    };
    walk(model);
    return box;
  }
  // 8 corners of a box
  function corners(box) {
    const out = [];
    for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) out.push(new THREE.Vector3(x, y, z));
    return out;
  }

  // Fit: resting closed camera fills o.fit of the stage; pull-back ensures open × zoomFactor fits at any orbit angle.
  const closedC = { v: null }, openC = { v: null };
  let closedR = 0.1, openR = 0.12, closedHalf = null, openHalf = null;
  function measureFit() {
    const keep = [foldClip, foldTime];
    foldClip = 'open'; foldTime = 0; applyFold();
    const bc = visibleBox();
    foldTime = act.open.getClip().duration; applyFold();
    const bo = visibleBox();
    foldClip = keep[0]; foldTime = keep[1]; applyFold();
    // centres in modelG space
    modelG.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(modelG.matrixWorld).invert();
    closedC.v = bc.getCenter(new THREE.Vector3()).applyMatrix4(inv);
    openC.v = bo.getCenter(new THREE.Vector3()).applyMatrix4(inv);
    closedR = bc.getBoundingSphere(new THREE.Sphere()).radius * 1.03;
    openR = bo.getBoundingSphere(new THREE.Sphere()).radius * 1.04;
    closedHalf = bc.getSize(new THREE.Vector3()).multiplyScalar(0.5);
    openHalf = bo.getSize(new THREE.Vector3()).multiplyScalar(0.5);
    closedCenterW = bc.getCenter(new THREE.Vector3()); openCenterW = bo.getCenter(new THREE.Vector3());
    closedPts = corners(bc); openPts = corners(bo);
    // open camera rotated through all yaw angles and the pitch clamp range, around its centre
    openOrbitPts = [];
    const oc = openCenterW;
    for (let yi = 0; yi < 24; yi++) for (const px of [-0.95, -0.5, 0, 0.5, 1.15]) {
      const m = new THREE.Matrix4().makeRotationY(yi / 24 * Math.PI * 2).multiply(new THREE.Matrix4().makeRotationX(px));
      for (const c of openPts) openOrbitPts.push(c.clone().sub(oc).applyMatrix4(m).add(oc));
    }
    updateFit();
  }

  const viewDirV = () => new THREE.Vector3().fromArray(o.viewDir).normalize();
  // Screen-space half-extents (in units of distance) for a set of world points viewed by a camera at `dist` along view dir.
  function projExtent(pts, center, dist, scale) {
    const d = viewDirV();
    const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), d).normalize();
    const up = new THREE.Vector3().crossVectors(d, right).normalize();
    let hw = 0, hh = 0;
    const q = new THREE.Vector3();
    for (const p of pts) {
      q.copy(p).sub(center).multiplyScalar(scale);
      const depth = dist - q.dot(d);
      hw = Math.max(hw, Math.abs(q.dot(right)) / depth * dist);
      hh = Math.max(hh, Math.abs(q.dot(up)) / depth * dist);
    }
    return { hw, hh };
  }
  let closedPts = null, openPts = null, openOrbitPts = null, closedCenterW = null, openCenterW = null;
  function updateFit() {
    if (!camera || !closedPts) return;
    const aspect = viewW / Math.max(1, viewH);
    const tv = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const th = tv * aspect;
    camera.aspect = aspect;
    // resting distance: closed camera fills o.fit of the stage
    let dist = 0.3;
    for (let i = 0; i < 6; i++) {
      const e = projExtent(closedPts, closedCenterW, dist, 1);
      const need = Math.max(e.hw / (th * o.fit), e.hh / (tv * o.fit));
      dist = need;
    }
    baseDist = dist;
    // how far we must pull back so the opened camera at zoomFactor never clips — at its rest angle,
    // and (orbitSafe) at any yaw/pitch the user can drag to.
    const fits = (pts, dd) => {
      const e = projExtent(pts, openCenterW, dd, o.zoomFactor);
      return e.hw <= th * 0.96 * dd && e.hh <= tv * 0.94 * dd;
    };
    const solve = (pts) => { let dd = baseDist; for (let i = 0; i < 40 && !fits(pts, dd); i++) dd *= 1.04; return dd; };
    const safeRest = solve(openPts);
    const safeOrbit = solve(openOrbitPts);
    fitSafe = o.orbitSafe ? safeOrbit : safeRest;
    fitSafeOrbit = safeOrbit; fitSafeRest = safeRest;
    pull = (o.autoFit && !o.expandOverlay && !o.overflowMargin) ? Math.max(1, fitSafe / baseDist) : 1;
    fitDist = baseDist;
    camera.updateProjectionMatrix();
  }

  function radialTexture(inner, outer, color) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, color.replace('A)', inner + ')'));
    grd.addColorStop(0.55, color.replace('A)', outer + ')'));
    grd.addColorStop(1, color.replace('A)', '0)'));
    g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  function buildShadowAndFlash() {
    if (o.shadow && !shadow) {
      const tex = radialTexture(0.55, 0.22, 'rgba(0,0,0,A)');
      const m = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.9 });
      shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m);
      shadow.rotation.x = -Math.PI / 2; shadow.renderOrder = -1;
      scene.add(shadow);
    }
    if (!flash) {
      flashTex = radialTexture(0.95, 0.45, 'rgba(255,214,150,A)');
      const m = new THREE.SpriteMaterial({ map: flashTex, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, opacity: 0 });
      flash = new THREE.Sprite(m); flash.visible = false; flash.renderOrder = 10;
      scene.add(flash);
    }
  }

  // ---------- sizing / overlay ----------
  function containerSize() { return { w: Math.max(1, container.clientWidth), h: Math.max(1, container.clientHeight) }; }
  function layout() {
    if (disposed || !renderer) return;
    const { w, h } = containerSize();
    stageW = w; stageH = h;
    viewW = w; viewH = h;
    if (camera) camera.clearViewOffset();
    const e = easeInOut(overlayT);
    if (o.expandOverlay && overlayT > 0) {
      const r = container.getBoundingClientRect();
      const vw = window.innerWidth, vh = window.innerHeight;
      // grow enough for the opened camera at zoomFactor (orbit-safe), capped to the viewport
      const need = o.autoFit ? Math.max(1, fitSafeOrbit / baseDist) * 1.06 : o.overlayScale;
      const k = Math.max(o.overlayScale, need);
      const tw = Math.min(vw * 0.96, Math.max(w, w * k)), th = Math.min(vh * 0.96, Math.max(h, h * k));
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const L = clamp(cx - tw / 2, 4, Math.max(4, vw - tw - 4)), T = clamp(cy - th / 2, 4, Math.max(4, vh - th - 4));
      // The fixed stage and the WebGL buffer take the FINAL expanded size once; the grow/shrink animation is a
      // CSS transform (scale + translate), so the framebuffer is never reallocated per animation frame.
      Object.assign(stage.style, { position: 'fixed', inset: 'auto', zIndex: '9999',
        left: L + 'px', top: T + 'px', width: tw + 'px', height: th + 'px', transformOrigin: '0 0' });
      const sx = w / tw, sy = h / th;
      const scx = lerp(sx, 1, e), scy = lerp(sy, 1, e);
      const tx = lerp(r.left - L, 0, e), ty = lerp(r.top - T, 0, e);
      stage.style.transform = e < 1 ? 'translate(' + tx + 'px,' + ty + 'px) scale(' + scx + ',' + scy + ')' : '';
      canvasX = 0; canvasY = 0; canvasW = tw; canvasH = th;
    } else {
      Object.assign(stage.style, { position: 'absolute', inset: '0', left: '', top: '', width: '100%', height: '100%', zIndex: '', transform: '' });
      viewW = w; viewH = h;
      // generous transparent margin around the container while opening (sized for the worst orbit angle)
      const m = (o.overflowMargin && o.autoFit) ? Math.max(0, fitSafe / baseDist * 1.12 - 1) * 0.5 * easeInOut(openAmt) : 0;
      canvasW = w * (1 + 2 * m); canvasH = h * (1 + 2 * m);
      canvasX = -w * m; canvasY = -h * m;
      Object.assign(canvas.style, { left: canvasX + 'px', top: canvasY + 'px', width: canvasW + 'px', height: canvasH + 'px' });
      // keep the world scale identical to the container-sized view: the bigger canvas just reveals more around it
      if (m > 0) camera.setViewOffset(w, h, canvasX, canvasY, canvasW, canvasH); else camera.clearViewOffset();
    }
    if (o.expandOverlay) {
      viewW = w; viewH = h;   // framing stays tied to the original container: growing the stage adds margin, not magnification
      Object.assign(canvas.style, { left: '0px', top: '0px', width: '100%', height: '100%' });
      if (camera) {
        if (canvasW > w + 0.5 || canvasH > h + 0.5) camera.setViewOffset(w, h, -(canvasW - w) / 2, -(canvasH - h) / 2, canvasW, canvasH);
        else camera.clearViewOffset();
      }
    }
    const pr = Math.min(window.devicePixelRatio || 1, o.maxPixelRatio);
    const bw = Math.round(canvasW), bh = Math.round(canvasH);
    if (bw !== bufW || bh !== bufH || pr !== bufPR) {
      renderer.setPixelRatio(pr);
      renderer.setSize(bw, bh, false);
      bufW = bw; bufH = bh; bufPR = pr;
    }
    updateFit();
    requestRender();
  }

  // ---------- render loop ----------
  let needsRender = true;
  function requestRender() { needsRender = true; startLoop(); }
  function shouldRun() { return !disposed && ready && (!o.pauseOffscreen || (visible && pageVisible)); }
  function startLoop() { if (!raf && !timer && !disposed && ready) { lastT = performance.now(); raf = requestAnimationFrame(tick); running = true; } }
  function stopLoop() { if (raf) cancelAnimationFrame(raf); if (timer) clearTimeout(timer); raf = 0; timer = 0; running = false; }

  let tmpV = null;
  // Transitions (opening/closing, zoom, orbit return, shutter) keep advancing even when the toy is
  // scrolled off-screen or the tab is hidden, so the state never stalls mid-animation. Only drawing is skipped.
  function animating() { return state === 'opening' || state === 'closing' || shutterT >= 0 || pressT >= 0; }
  let timer = 0;
  function tick(now) {
    raf = 0; timer = 0;
    if (disposed || !ready) { running = false; return; }
    const draw = !o.pauseOffscreen || (visible && pageVisible);
    if (!draw && !animating()) { running = false; return; }
    const dt = Math.min(0.5, Math.max(0.0001, (now - lastT) / 1000)); lastT = now; clock += dt;
    const busy = update(dt);
    if (draw) { render(); stats.frames++; }
    if (!draw) { timer = setTimeout(() => tick(performance.now()), 50); }   // hidden tabs throttle rAF; timers keep transitions moving
    else if (busy || needsRender || o.float) { raf = requestAnimationFrame(tick); }
    else { running = false; }
    needsRender = false;
  }

  function update(dt) {
    let busy = false;
    // --- fold clip advance ---
    if (mixer && state !== 'closed' || (mixer && foldTarget === 1)) {
      // handled below
    }
    if (mixer) {
      const before = foldTime;
      if (foldTarget === 1) {
        if (foldClip === 'open') { const d = act.open.getClip().duration; foldTime = Math.min(d, foldTime + dt * o.openSpeed); if (foldTime < d) busy = true; }
        else if (act.close) { foldTime = Math.max(0, foldTime - dt * o.closeSpeed); if (foldTime > 0) busy = true; else { foldClip = 'open'; foldTime = act.open.getClip().duration; } }
      } else {
        if (foldClip === 'close' && act.close) { const d = act.close.getClip().duration; foldTime = Math.min(d, foldTime + dt * o.closeSpeed); if (foldTime < d) busy = true; }
        else { foldTime = Math.max(0, foldTime - dt * o.openSpeed); if (foldTime > 0) busy = true; }
      }
      if (foldTime !== before) applyFold();
      // settle states
      const fullyOpen = foldClip === 'open' && foldTime >= act.open.getClip().duration - 1e-6;
      const fullyClosed = (foldClip === 'open' && foldTime <= 1e-6) || (foldClip === 'close' && act.close && foldTime >= act.close.getClip().duration - 1e-6);
      if (state === 'opening' && fullyOpen) { state = 'open'; }
      if (state === 'closing' && fullyClosed) {
        foldClip = 'open'; foldTime = 0; applyFold();
        state = 'closed'; stage.setAttribute('aria-expanded', 'false');
      }
    }
    // --- openness / zoom ---
    const goalOpen = foldTarget;
    openAmt = damp(openAmt, goalOpen, 5.5, dt);
    if (Math.abs(openAmt - goalOpen) < 0.002) openAmt = goalOpen; else busy = true;
    const zEase = easeInOut(openAmt);
    zoomGoal = lerp(1, o.zoomFactor, zEase);
    zoom = zoomGoal;
    // overlay
    if (!o.expandOverlay && o.overflowMargin && o.autoFit) {
      const key = Math.round(openAmt * 200);
      if (key !== lastMarginKey) { lastMarginKey = key; layout(); }
    }
    if (o.expandOverlay) {
      const prev = overlayT;
      // once fully closed, drop the overlay completely (openAmt eases toward 0 asymptotically and may pause just above 0)
      overlayT = (state === 'closed' && foldTarget === 0) ? 0 : openAmt;
      if (prev !== overlayT) { layout(); busy = true; }
    }
    if (o.backdrop) { backdrop.style.opacity = String(zEase); backdrop.style.pointerEvents = openAmt > 0.01 ? 'auto' : 'none'; }
    if (o.hint) hint.style.opacity = state === 'open' ? '1' : '0';

    // --- orbit ---
    if (!drag.active) {
      yaw += yawV * dt; pitch += pitchV * dt;
      yawV *= Math.exp(-3.2 * dt); pitchV *= Math.exp(-3.2 * dt);
      if (Math.abs(yawV) < 1e-3) yawV = 0; if (Math.abs(pitchV) < 1e-3) pitchV = 0;
      if (yawV || pitchV) busy = true;
    }
    const orbitW = 1 - easeInOut(clamp(1 - openAmt * 1.2, 0, 1)) * 0; // orbit fades back as it closes
    if (foldTarget === 0 && !drag.active) {
      // return to resting pose while closing
      yaw = damp(yaw, nearestRest(yaw), 6, dt); pitch = damp(pitch, 0, 6, dt);
      if (Math.abs(yaw - nearestRest(yaw)) > 1e-3 || Math.abs(pitch) > 1e-3) busy = true;
      else { yaw = 0; pitch = 0; }
    }
    pitch = clamp(pitch, -0.95, 1.15);
    orbitG.rotation.set(pitch, yaw + o.restYaw, 0);

    // --- idle float / hover ---
    hover = damp(hover, hoverTarget, 10, dt); if (Math.abs(hover - hoverTarget) > 1e-3) busy = true;
    const idle = o.float ? (1 - openAmt) : 0;
    const bob = Math.sin(clock * 1.3) * 0.004 * idle;
    swayG.position.y = bob + hover * 0.006 * (1 - openAmt) + 0.0;
    swayG.rotation.z = Math.sin(clock * 0.9) * 0.025 * idle;
    swayG.rotation.x = Math.sin(clock * 0.7 + 1.0) * 0.02 * idle;
    swayG.rotation.y = Math.sin(clock * 0.5) * 0.06 * idle;
    const hoverScale = 1 + hover * 0.035 * (foldTarget === 0 ? 1 : 0);
    swayG.scale.setScalar(hoverScale);

    // --- centre model on the pivot (blend closed centre -> open centre) ---
    if (closedC.v) {
      tmpV.copy(closedC.v).lerp(openC.v, easeInOut(clamp(foldProgress(), 0, 1)));
      modelG.position.copy(tmpV).multiplyScalar(-1);
    }
    const s = zoom * pullFor();
    orbitG.scale.setScalar(s);

    // --- camera placement ---
    const dist = fitDist * lerp(1, pull, easeInOut(openAmt));
    camera.position.copy(viewDirV()).multiplyScalar(dist);
    camera.lookAt(0, 0, 0);

    // --- shadow ---
    if (shadow && closedHalf) {
      const floorY = -closedHalf.y - 0.010;
      shadow.position.set(0, floorY + bob * 0.0, 0.0);
      const sw = closedHalf.x * 3.2 * (1 + openAmt * 0.1), sd = closedHalf.z * 1.6;
      shadow.scale.set(sw * s, sd * s, 1); shadow.rotation.set(-Math.PI / 2, 0, 0);
      shadow.material.opacity = (0.85 - 0.12 * Math.sin(clock * 1.3) * idle) * (1 - hover * 0.15);
    }

    // --- shutter press + flash ---
    if (act.shutter && shutterT >= 0) {
      // play the model's own shutter_button_open clip (lite GLB: 0.3 s, dips 1.6 mm and returns)
      const d = act.shutter.getClip().duration;
      shutterT += dt;
      act.shutter.enabled = true; act.shutter.paused = true; act.shutter.setEffectiveWeight(1);
      act.shutter.time = Math.min(d, shutterT);
      mixer.update(0);
      if (shutterT >= d) { shutterT = -1; act.shutter.time = 0; mixer.update(0); act.shutter.enabled = false; applyFold(); }
      else busy = true;
    } else if (!act.shutter && pressT >= 0) {
      // fallback for models without the clip: manual 1.6 mm dip
      pressT += dt;
      const p = pressT / 0.28;
      press = p < 1 ? Math.sin(Math.PI * Math.min(1, p)) : 0;
      if (shutterNode) shutterNode.position.z = shutterRestZ - 0.0016 * press;
      if (p >= 1) { pressT = -1; press = 0; if (shutterNode) shutterNode.position.z = shutterRestZ; } else busy = true;
    }
    if (flash && flashT >= 0) {
      flashT += dt;
      const p = flashT / 0.45;
      if (p >= 1) { flashT = -1; flash.visible = false; flash.material.opacity = 0; }
      else {
        busy = true; flash.visible = true;
        flash.material.opacity = Math.sin(Math.PI * p) * 0.85;
        const lens = model && (model.getObjectByName('focus_ring') || model.getObjectByName('focus_ring__lens_coating') || model.getObjectByName('front_housing'));
        if (lens) { lens.getWorldPosition(tmpV); const fwd = new THREE.Vector3(0, 0, 1).transformDirection(lens.matrixWorld); flash.position.copy(tmpV).addScaledVector(fwd, 0.012); }
        const fs = 0.05 * (0.7 + 0.6 * p); flash.scale.set(fs, fs, 1);
      }
    }
    return busy;
  }
  function pullFor() { return 1; }
  function nearestRest(y) { return Math.round(y / (Math.PI * 2)) * Math.PI * 2; }

  function render() { if (renderer && scene) renderer.render(scene, camera); }

  // ---------- picking ----------
  function pick(clientX, clientY) {
    if (!model || !ready) return null;
    const r = canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    raycaster0.r.setFromCamera(ndc, camera);
    const rc = raycaster0.r;
    // shutter first: test the shutter collider even though it's hidden (temporarily mark visible for the raycast)
    const hits = rc.intersectObject(model, true).filter((h) => h.object.visible || false);
    const col = model.getObjectByName('col_shutter_button');
    let shutter = false;
    if (state === 'open' && (col || shutterNode)) {
      const target = col || shutterNode;
      const wasVisible = target.visible; target.visible = true;
      const sh = rc.intersectObject(target, true);
      target.visible = wasVisible;
      if (sh.length) {
        // occluded? only if a visible hit is clearly in front
        const firstVisible = hits.find((h) => !isDescendantOf(h.object, shutterNode) );
        shutter = !firstVisible || sh[0].distance <= firstVisible.distance + 0.004;
      }
    }
    // visible hits ignore hidden ancestors? intersectObject checks object.visible only, so filter ancestors
    const vis = hits.filter((h) => ancestorsVisible(h.object));
    return { hit: vis.length > 0 || shutter, shutter, object: vis[0] ? vis[0].object : null };
  }
  function ancestorsVisible(n) { for (let p = n; p; p = p.parent) if (!p.visible) return false; return true; }
  function isDescendantOf(n, anc) { if (!anc) return false; for (let p = n; p; p = p.parent) if (p === anc) return true; return false; }

  // ---------- interaction ----------
  const drag = { active: false, id: null, x: 0, y: 0, sx: 0, sy: 0, moved: false, t: 0, lx: 0, ly: 0, lt: 0, onModel: false, inside: false };
  const DRAG_PX = 6;

  function onPointerDown(e) {
    if (!ready || disposed) return;
    if (e.button !== undefined && e.button !== 0) return;
    drag.active = true; drag.id = e.pointerId; drag.sx = drag.lx = e.clientX; drag.sy = drag.ly = e.clientY;
    drag.moved = false; drag.t = performance.now(); drag.lt = drag.t;
    const p = pick(e.clientX, e.clientY); drag.onModel = !!(p && p.hit);
    yawV = 0; pitchV = 0;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    if (state === 'open') canvas.style.cursor = 'grabbing';
  }
  function onPointerMove(e) {
    if (disposed || !ready) return;
    if (drag.active && e.pointerId === drag.id) {
      const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
      if (!drag.moved && Math.hypot(dx, dy) > DRAG_PX) drag.moved = true;
      if (drag.moved && state === 'open') {
        const now = performance.now(); const ddt = Math.max(0.008, (now - drag.lt) / 1000);
        const rx = (e.clientX - drag.lx) * 0.011, ry = (e.clientY - drag.ly) * 0.009;
        yaw += rx; pitch = clamp(pitch + ry, -0.95, 1.15);
        yawV = lerp(yawV, rx / ddt, 0.5); pitchV = lerp(pitchV, ry / ddt, 0.5);
        requestRender();
      }
      drag.lx = e.clientX; drag.ly = e.clientY; drag.lt = performance.now();
      return;
    }
    if (e.pointerType === 'touch') return;
    const p = pick(e.clientX, e.clientY);
    const hit = !!(p && p.hit);
    if (state === 'closed') { hoverTarget = hit ? 1 : 0; canvas.style.cursor = hit ? 'pointer' : ''; }
    else if (state === 'open') { hoverTarget = 0; canvas.style.cursor = p && p.shutter ? 'pointer' : hit ? 'grab' : ''; }
    else { canvas.style.cursor = ''; }
    requestRender();
  }
  function onPointerUp(e) {
    if (disposed || !drag.active || e.pointerId !== drag.id) return;
    drag.active = false;
    try { canvas.releasePointerCapture(e.pointerId); } catch (err) {}
    const wasDrag = drag.moved;
    if (wasDrag) { if (performance.now() - drag.lt > 80) { yawV = 0; pitchV = 0; } requestRender(); canvas.style.cursor = state === 'open' ? 'grab' : ''; return; }
    // a click
    const p = pick(e.clientX, e.clientY);
    handleClick(p, e);
  }
  function onPointerCancel(e) { if (drag.id === e.pointerId) { drag.active = false; drag.moved = false; } }
  function onPointerLeave() { if (!drag.active) { hoverTarget = 0; canvas.style.cursor = ''; requestRender(); } }

  function handleClick(p) {
    const hit = !!(p && p.hit);
    if (state === 'closed') { if (hit) api.open(); return; }
    if (state === 'closing') { if (hit) api.open(); return; }   // re-open mid-close
    if (state === 'opening') { if (!hit) api.close(); return; }
    if (state === 'open') {
      if (p && p.shutter) { doShutter(); return; }
      if (!hit) api.close();
    }
  }
  function doShutter() {
    pressT = 0; shutterT = 0; flashT = 0; shutterCount++;
    playSfx('shutter');
    requestRender();
    emit('onShutter');
  }

  // click outside the container (or overlay stage) closes
  function onDocPointerDown(e) {
    if (disposed) return;
    if (state !== 'open' && state !== 'opening') return;
    const path = e.composedPath ? e.composedPath() : [];
    if (path.includes(stage) || path.includes(container) || stage.contains(e.target) || container.contains(e.target)) return;
    api.close();
  }
  function onKeyDown(e) {
    if (disposed) return;
    if (e.key === 'Escape' && (state === 'open' || state === 'opening')) { api.close(); stage.focus({ preventScroll: true }); }
  }
  function onStageKey(e) {
    if (disposed || !ready) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (state === 'closed' || state === 'closing') api.open(); else if (state === 'open') api.close();
    }
  }

  // ---------- public API ----------
  const api = {
    open() {
      if (disposed || !ready) return;
      if (foldTarget === 1 && (state === 'open' || state === 'opening')) return;
      const wasClosedish = state === 'closed' || state === 'closing';
      foldTarget = 1;
      if (foldClip === 'close' && act.close) {
        // mid-close: reverse along the close path back to open (no pose jump)
        if (foldTime >= act.close.getClip().duration - 1e-6) { foldClip = 'open'; foldTime = 0; }
      }
      state = 'opening';
      hoverTarget = 0;
      stage.setAttribute('aria-expanded', 'true');
      if (o.backdrop && !backdrop.parentNode) document.body.appendChild(backdrop);
      if (wasClosedish) playSfx('open');
      yawV = pitchV = 0;
      emit('onOpen');
      requestRender();
    },
    close() {
      if (disposed || !ready) return;
      if (foldTarget === 0 && (state === 'closed' || state === 'closing')) return;
      foldTarget = 0;
      const fullyOpen = foldClip === 'open' && foldTime >= act.open.getClip().duration - 1e-6;
      if (fullyOpen && act.close) { foldClip = 'close'; foldTime = 0; applyFold(); }
      else if (foldClip === 'close' && act.close) { /* was re-opening by reversing close: continue forward to closed */ }
      state = 'closing';
      yawV = pitchV = 0;
      playSfx('close');
      emit('onClose');
      requestRender();
    },
    getState() {
      return {
        state, version: VERSION, zoom: +zoom.toFixed(4), openAmount: +openAmt.toFixed(4), fold: mixer ? +foldProgress().toFixed(4) : 0,
        foldClip, yaw: +yaw.toFixed(4), pitch: +pitch.toFixed(4), muted, ready, running, frames: stats.frames,
        fitDebug: closedHalf && { baseDist, fitSafe, fitSafeOrbit, fitSafeRest, aspect: camera.aspect, closedHalf: closedHalf.toArray(), openR, closedR }, shutterClip: !!(act && act.shutter), shutterPlays: shutterCount, shutterActive: shutterT >= 0, overlay: +overlayT.toFixed(4), pull: +pull.toFixed(4),
        memory: renderer ? { geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures } : null,
        render: renderer ? { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles } : null,
      };
    },
    async setModelUrl(url) {
      if (disposed) return false;
      o.modelUrl = url;
      try { const ok = await loadModel(url); if (ok) { layout(); requestRender(); } return ok; }
      catch (err) { emit('onError', err); return false; }
    },
    setMuted(m) { muted = !!m; if (muted) audioPool.forEach((a) => a.pause()); },
    shutter() { if (state === 'open') doShutter(); },
    unmount() {
      if (disposed) return null;
      // final stats before teardown
      disposed = true; loadToken++;
      stopLoop();
      observers.forEach((ob) => ob.disconnect());
      listeners.forEach(([t, type, fn, options]) => t.removeEventListener(type, fn, options));
      listeners.length = 0;
      unloadModel();
      if (scene) { disposeTree(scene); scene.environment = null; }
      if (pmremRT) { pmremRT.dispose(); pmremRT = null; }
      audioPool.forEach((a) => { try { a.pause(); a.removeAttribute('src'); a.load(); } catch (e) {} });
      audioPool.clear();
      let mem = null;
      if (renderer) {
        renderer.renderLists && renderer.renderLists.dispose && renderer.renderLists.dispose();
        mem = { geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures };
        renderer.dispose();
        try { renderer.forceContextLoss(); } catch (e) {}
      }
      backdrop.remove(); stage.remove(); canvas.remove();
      container.style.position = prevPosition;
      ready = false;
      lastDisposeInfo = mem;
      return mem;
    },
  };
  let lastDisposeInfo = null;
  api.getLastDisposeInfo = () => lastDisposeInfo;

  // ---------- events ----------
  on(canvas, 'pointerdown', onPointerDown);
  on(canvas, 'pointermove', onPointerMove);
  on(canvas, 'pointerup', onPointerUp);
  on(canvas, 'pointercancel', onPointerCancel);
  on(canvas, 'pointerleave', onPointerLeave);
  on(canvas, 'contextmenu', (e) => { if (state === 'open') e.preventDefault(); });
  on(document, 'pointerdown', onDocPointerDown, true);
  on(document, 'keydown', onKeyDown);
  on(stage, 'keydown', onStageKey);
  on(document, 'visibilitychange', () => { pageVisible = !document.hidden; requestRender(); });
  on(window, 'resize', () => layout());
  on(window, 'scroll', () => { if (overlayT > 0) layout(); }, { passive: true, capture: true });
  const observers = [];
  if (typeof ResizeObserver !== 'undefined') { const ro = new ResizeObserver(() => layout()); ro.observe(container); observers.push(ro); }
  if (typeof IntersectionObserver !== 'undefined') {
    const io = new IntersectionObserver((entries) => { visible = entries.some((en) => en.isIntersecting); requestRender(); }, { threshold: 0 });
    io.observe(container); observers.push(io);
  }
  // expose internals for verification (read-only helpers)
  api._debug = {
    projectShutter() {
      if (!model || !THREE) return null;
      const n = model.getObjectByName('col_shutter_button') || shutterNode; if (!n) return null;
      const box = new THREE.Box3().setFromObject(n, true); const c = box.getCenter(new THREE.Vector3());
      c.project(camera); const r = canvas.getBoundingClientRect();
      return { x: r.left + (c.x + 1) / 2 * r.width, y: r.top + (1 - c.y) / 2 * r.height };
    },
    projectModel() {
      if (!model || !THREE) return null;
      const box = visibleBox(); const c = box.getCenter(new THREE.Vector3()); c.project(camera);
      const r = canvas.getBoundingClientRect();
      return { x: r.left + (c.x + 1) / 2 * r.width, y: r.top + (1 - c.y) / 2 * r.height };
    },
    screenBounds() { // projected bounds of visible meshes in CSS px, plus canvas rect — used to check clipping
      if (!model || !THREE) return null;
      model.updateMatrixWorld(true); camera.updateMatrixWorld(true);
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      const v = new THREE.Vector3(); const r = canvas.getBoundingClientRect();
      const walk = (n) => {
        if (!n.visible) return;
        if (n.isMesh && n.geometry) {
          const pos = n.geometry.attributes.position;
          const step = Math.max(1, Math.floor(pos.count / 1500));
          for (let i = 0; i < pos.count; i += step) {
            v.fromBufferAttribute(pos, i);
            if (n.morphTargetInfluences) { // approximate morph by applying relative morph offsets
              const mt = n.geometry.morphAttributes.position;
              for (let k = 0; k < mt.length; k++) { const w = n.morphTargetInfluences[k]; if (!w) continue; const mv = new THREE.Vector3().fromBufferAttribute(mt[k], i); if (!n.geometry.morphTargetsRelative) mv.sub(new THREE.Vector3().fromBufferAttribute(pos, i)); v.addScaledVector(mv, w); }
            }
            v.applyMatrix4(n.matrixWorld).project(camera);
            const x = r.left + (v.x + 1) / 2 * r.width, y = r.top + (1 - v.y) / 2 * r.height;
            minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y);
          }
        }
        n.children.forEach(walk);
      };
      walk(model);
      return { minX, minY, maxX, maxY, canvas: { left: r.left, top: r.top, right: r.right, bottom: r.bottom } };
    },
    listeners: () => listeners.length,
    pickAt(x, y) { const r = pick(x, y); return r ? { hit: r.hit, shutter: r.shutter } : null; },
  };

  // ---------- boot ----------
  (async () => {
    try {
      libsCache = await loadLibs();
      if (disposed) return;
      THREE = libsCache.THREE;
      initRenderer(); tmpV = new THREE.Vector3();
      layout();
      await loadModel(o.modelUrl);
      if (disposed) return;
      state = 'closed'; ready = true;
      layout();
      requestRender();
      emit('onReady', api);
    } catch (err) {
      console.error('[sx70-toy] failed to start', err);
      emit('onError', err);
    }
  })();

  return api;
}
