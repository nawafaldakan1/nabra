// Nabra 3D: real-time scenes for the deck (Three.js r160).
// Art direction: dark olive lacquer, brushed gold, warm paper. One warm key light,
// a gold rim light from behind, studio reflections, soft contact shadows.
// If WebGL or the library fails, the CSS objects underneath stay visible.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const C = {
  bg: '#1A1F14', olive: '#4F5A3A', oliveD: '#2B3220', oliveDD: '#20261A', oliveL: '#6B7750',
  gold: '#D9C08A', goldD: '#B89A5B', bronze: '#8C723B', cream: '#F4F0E4', paper: '#EAE5D3',
  paperD: '#D9D4BC', muted: '#B5B49C'
};
const REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches;
const KUFI = "'Reem Kufi', 'Readex Pro', Tahoma, sans-serif";
const READEX = "'Readex Pro', Tahoma, sans-serif";

/* ---------- materials ---------- */
const M = {
  gold: () => new THREE.MeshPhysicalMaterial({ color: C.gold, metalness: 1, roughness: 0.26, clearcoat: 0.4, clearcoatRoughness: 0.2 }),
  goldSatin: () => new THREE.MeshPhysicalMaterial({ color: C.goldD, metalness: 1, roughness: 0.42 }),
  lacquer: (c = C.olive) => new THREE.MeshPhysicalMaterial({ color: c, metalness: 0.05, roughness: 0.48, clearcoat: 0.8, clearcoatRoughness: 0.22 }),
  anodized: (c = C.oliveD) => new THREE.MeshPhysicalMaterial({ color: c, metalness: 0.75, roughness: 0.34, clearcoat: 0.3 }),
  paper: (c = C.paper) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.92 }),
  cloth: (c = C.olive) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.85, sheen: 0.45, sheenColor: new THREE.Color('#5E6A45'), sheenRoughness: 0.7 })
};

/* ---------- canvas textures ---------- */
function canvasTex(w, h, draw, { srgb = true } = {}) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(cv);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8; return t;
}
function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function glyphMask(text, size, { w = 512, h = 512, font = KUFI, weight = 700, frame = false } = {}) {
  // white glyph on black: used as alphaMap for gold foil
  return canvasTex(w, h, (g) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#fff'; g.strokeStyle = '#fff';
    g.direction = 'rtl'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `${weight} ${size}px ${font}`;
    while (size > 20 && g.measureText(text).width > w * 0.7) { size -= 6; g.font = `${weight} ${size}px ${font}`; }
    g.fillText(text, w / 2, h / 2 + size * 0.06);
    if (frame) { g.lineWidth = w * 0.012; rr(g, w * 0.07, h * 0.07, w * 0.86, h * 0.86, w * 0.04); g.stroke(); }
  }, { srgb: false });
}
function foil(text, size, wUnits, hUnits, opts = {}) {
  const mat = M.gold();
  mat.alphaMap = glyphMask(text, size, opts); mat.transparent = true; mat.alphaTest = 0.35;
  mat.polygonOffset = true; mat.polygonOffsetFactor = -2;
  return new THREE.Mesh(new THREE.PlaneGeometry(wUnits, hUnits), mat);
}
function contactShadow(w, d, opacity = 0.55) {
  const t = canvasTex(256, 256, (g) => {
    const r = g.createRadialGradient(128, 128, 4, 128, 128, 126);
    r.addColorStop(0, 'rgba(0,0,0,1)'); r.addColorStop(0.45, 'rgba(0,0,0,.55)'); r.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = r; g.fillRect(0, 0, 256, 256);
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.renderOrder = -1; return m;
}

/* ---------- stage: renderer, light, interaction ---------- */
function stage(el, o = {}) {
  const bleed = o.bleed || 0;
  const W = el.clientWidth + bleed * 2, H = el.clientHeight + bleed * 2;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(W, H, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = o.exposure || 1.08;
  const cv = renderer.domElement;
  cv.setAttribute('aria-hidden', 'true');
  cv.style.cssText = `position:absolute;left:${-bleed}px;top:${-bleed}px;width:${W}px;height:${H}px;opacity:0;transition:opacity 1s cubic-bezier(.16,1,.3,1);touch-action:none;cursor:grab;z-index:3`;

  const scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(renderer), 0.04).texture;

  const cam = new THREE.PerspectiveCamera(o.fov || 28, W / H, 0.1, 100);
  cam.position.fromArray(o.cam || [0, 1.2, 10]);
  cam.lookAt(new THREE.Vector3().fromArray(o.target || [0, 0, 0]));

  scene.add(new THREE.HemisphereLight(0xfff1d6, 0x141810, 0.55));
  const key = new THREE.DirectionalLight(0xffe7bd, 2.4); key.position.set(-5, 7, 6); scene.add(key);
  const rim = new THREE.DirectionalLight(0xd9c08a, 2.2); rim.position.set(6, 3, -6); scene.add(rim);
  const fill = new THREE.DirectionalLight(0x9fb07a, 0.5); fill.position.set(6, -2, 5); scene.add(fill);

  const rig = new THREE.Group(); scene.add(rig);      // user rotation
  const idle = new THREE.Group(); rig.add(idle);      // gentle breathing motion
  const root = new THREE.Group(); idle.add(root);     // the object

  // drag to rotate with inertia; double-click resets
  let rx = o.rx || 0, ry = o.ry || 0, vx = 0, vy = 0, drag = false, px = 0, py = 0, touched = false;
  cv.addEventListener('pointerdown', (e) => { drag = true; touched = true; px = e.clientX; py = e.clientY; vx = vy = 0; cv.setPointerCapture(e.pointerId); cv.style.cursor = 'grabbing'; e.stopPropagation(); });
  cv.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - px, dy = e.clientY - py; px = e.clientX; py = e.clientY;
    vy = dx * 0.008; vx = dy * 0.006; ry += vy; rx = Math.max(-0.9, Math.min(0.9, rx + vx));
  });
  const end = () => { drag = false; cv.style.cursor = 'grab'; };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  cv.addEventListener('dblclick', () => { rx = o.rx || 0; ry = o.ry || 0; vx = vy = 0; touched = false; });

  const ticks = [];
  const clock = new THREE.Clock();
  let shown = false, raf = 0, t0 = performance.now();
  function frame() {
    raf = requestAnimationFrame(frame);
    if (document.hidden) return;
    const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
    if (!drag) { ry += vy; rx = Math.max(-0.9, Math.min(0.9, rx + vx)); vx *= 0.92; vy *= 0.92; }
    rig.rotation.x += (rx - rig.rotation.x) * 0.18;
    rig.rotation.y += (ry - rig.rotation.y) * 0.18;
    if (!REDUCE) {
      idle.position.y = Math.sin(t * 1.15) * (o.float ?? 0.08);
      if (!touched) idle.rotation.y = Math.sin(t * 0.55) * (o.sway ?? 0.12);
    }
    // entrance: rise from below with a soft overshoot
    const k = Math.min(1, (performance.now() - t0) / 1300), e = 1 - Math.pow(1 - k, 4);
    root.position.y = (1 - e) * -0.9; root.scale.setScalar(0.86 + 0.14 * e);
    ticks.forEach((f) => f(t, dt));
    renderer.render(scene, cam);
    if (!shown) { shown = true; reveal(); }
  }
  function reveal() {
    el.appendChild(cv);
    requestAnimationFrame(() => {
      cv.style.opacity = '1';
      const css = el.querySelector(':scope > .drag-rot');
      if (css) { css.style.transition = 'opacity .6s'; css.style.opacity = '0'; setTimeout(() => { css.style.visibility = 'hidden'; }, 650); }
      if (o.shadowEl) o.shadowEl.style.opacity = '0';
    });
  }
  return { scene, cam, rig, root, renderer, ticks, start() { t0 = performance.now(); clock.start(); frame(); } };
}

/* ---------- builders ---------- */
function hardcover({ w = 1.4, h = 1.9, d = 0.36, cover = C.olive, title = '', titleSize = 150, foilScale = 1, frame = true } = {}) {
  const g = new THREE.Group();
  const board = 0.05, coverMat = M.cloth(cover);
  const front = new THREE.Mesh(new RoundedBoxGeometry(w, h, board, 3, 0.022), coverMat);
  front.position.z = d / 2 - board / 2;
  const back = front.clone(); back.position.z = -d / 2 + board / 2;
  const spine = new THREE.Mesh(new RoundedBoxGeometry(0.1, h, d, 4, 0.045), coverMat);
  spine.position.x = -w / 2 + 0.03;
  // page block with fine page lines on the fore-edge
  const stripes = (vertical) => canvasTex(128, 128, (c, W, H) => {
    c.fillStyle = C.paper; c.fillRect(0, 0, W, H);
    for (let k = 0; k < W; k += 2) {
      c.fillStyle = `rgba(120,105,70,${0.07 + Math.random() * 0.12})`;
      if (vertical) c.fillRect(k, 0, 1, H); else c.fillRect(0, k, W, 1);
    }
  });
  const edgeX = M.paper(); edgeX.map = stripes(true);   // fore-edge: page lines run top to bottom
  const edgeY = M.paper(); edgeY.map = stripes(false);  // head and tail
  const pagesMat = M.paper();
  const pages = new THREE.Mesh(new THREE.BoxGeometry(w - 0.1, h - 0.08, d - board * 2 - 0.004), [edgeX, pagesMat, edgeY, edgeY, pagesMat, pagesMat]);
  pages.position.x = 0.02;
  g.add(front, back, spine, pages);
  if (title) {
    const fw = w * 0.88 * foilScale, fh = frame ? h * 0.9 : fw;
    const f = foil(title, titleSize, fw, fh, { frame, w: 512, h: Math.round(512 * fh / fw) });
    f.position.z = d / 2 + 0.002; g.add(f);
    // gold head and tail bands on the spine
    [h / 2 - 0.12, -h / 2 + 0.12].forEach((y) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.106, 0.03, d * 0.7), M.gold()); b.position.set(-w / 2 + 0.03, y, 0); g.add(b);
    });
  }
  return g;
}

function screenTexture(w, h, draw) {
  const t = canvasTex(w, h, draw);
  return new THREE.MeshBasicMaterial({ map: t, toneMapped: false });
}
function glass(w, h) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshPhysicalMaterial({ color: 0x000000, roughness: 0.06, metalness: 0, transparent: true, opacity: 0.12, clearcoat: 1 }));
  return m;
}

/* ---------- scenes ---------- */
const SCENES = {
  // Slide 1: the app on a phone, three small books orbiting it.
  phone(el, opts) {
    const S = stage(el, { cam: [0, 0.6, 12.5], target: [0, 0.1, 0], fov: 30, float: 0.1, sway: 0.18, ry: -0.32, ...opts });
    const pw = 2.3, ph = 4.7, pd = 0.2;
    const body = new THREE.Mesh(new RoundedBoxGeometry(pw, ph, pd, 6, 0.3), M.anodized('#2E3524'));
    const band = new THREE.Mesh(new RoundedBoxGeometry(pw + 0.03, ph + 0.03, pd * 0.55, 6, 0.3), M.goldSatin());
    const sw = pw - 0.16, sh = ph - 0.16;
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), screenTexture(720, 1470, (g, W, H) => {
      const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#F7F3E8'); bg.addColorStop(1, '#ECE6D2');
      rr(g, 0, 0, W, H, 92); g.fillStyle = bg; g.fill(); g.save(); g.clip();
      g.fillStyle = '#1A1F14'; rr(g, W / 2 - 90, 26, 180, 46, 23); g.fill(); // camera island
      g.direction = 'rtl'; g.textAlign = 'right'; const R = W - 64;
      g.fillStyle = C.olive; g.font = `700 46px ${KUFI}`; g.fillText('نَبْرَة', R, 160);
      g.fillStyle = C.olive; g.beginPath(); g.arc(84, 145, 30, 0, 7); g.fill();
      g.fillStyle = '#1A1F14'; g.font = `700 78px ${KUFI}`; g.fillText('العادات الذرية', R, 300);
      g.fillStyle = '#6E6A57'; g.font = `400 36px ${READEX}`; g.fillText('جيمس كلير', R, 356);
      // 14 day bars, 4 done, today gold
      const n = 14, bw = 30, gap = 13, x0 = R - n * bw - (n - 1) * gap, base = 640;
      for (let i = 0; i < n; i++) {
        const done = i >= n - 4, today = i === n - 5, hh = done ? [150, 120, 170, 135][i - (n - 4)] : today ? 160 : 140;
        g.fillStyle = today ? '#C9A962' : done ? C.olive : '#D9D3BD';
        rr(g, x0 + i * (bw + gap), base - hh, bw, hh, 10); g.fill();
      }
      g.fillStyle = '#6E6A57'; g.font = `400 30px ${READEX}`; g.fillText('اليوم 5 من 14', R, 700);
      g.fillStyle = '#1A1F14'; g.font = `500 38px ${READEX}`; g.fillText('تنهيه في 14 يومًا بـ20 دقيقة', R, 830); g.fillText('يوميًا بسرعة', R, 884);
      g.direction = 'ltr'; g.textAlign = 'left'; g.fillStyle = '#A8893F'; g.font = `700 150px ${KUFI}`; g.fillText('1.2×', 64, 1060);
      g.direction = 'rtl'; g.textAlign = 'center';
      g.fillStyle = C.olive; rr(g, 64, H - 260, W - 128, 120, 60); g.fill();
      g.fillStyle = C.cream; g.font = `600 40px ${READEX}`; g.fillText('استمع لجلسة اليوم', W / 2, H - 188);
      g.restore();
    }));
    scr.position.z = pd / 2 + 0.002;
    const gl = glass(sw, sh); gl.position.z = pd / 2 + 0.004;
    const phone = new THREE.Group(); phone.add(body, band, scr, gl);
    phone.rotation.set(-0.06, 0, 0.04); S.root.add(phone);

    const books = [
      { t: 'ع', c: C.gold, p: [-2.35, 1.7, -0.6], r: [0.2, 0.6, -0.12], s: 0.62, txt: C.olive },
      { t: 'م', c: C.bronze, p: [2.25, 2.25, -1.1], r: [-0.1, -0.5, 0.18], s: 0.55 },
      { t: 'ط', c: C.olive, p: [2.3, -1.45, 0.7], r: [0.15, -0.7, -0.08], s: 0.6 }
    ].map((b, i) => {
      const bk = hardcover({ w: 1.4, h: 1.9, d: 0.4, cover: b.c, title: b.t, titleSize: 260, frame: false });
      bk.scale.setScalar(b.s); bk.position.fromArray(b.p); bk.rotation.fromArray(b.r);
      bk.userData = { p: b.p.slice(), r: b.r.slice(), ph: i * 2.1 };
      S.root.add(bk); return bk;
    });
    S.ticks.push((t) => {
      if (REDUCE) return;
      books.forEach((b) => {
        const u = b.userData;
        b.position.y = u.p[1] + Math.sin(t * 0.9 + u.ph) * 0.14;
        b.rotation.y = u.r[1] + Math.sin(t * 0.5 + u.ph) * 0.25;
        b.rotation.x = u.r[0] + Math.cos(t * 0.7 + u.ph) * 0.08;
      });
    });
    const cs = contactShadow(4.6, 1.5, 0.6); cs.position.y = -2.75; S.scene.add(cs);
    S.start();
  },

  // Slide 2: lacquered letter cube inside a gold orbit.
  cube(el, opts) {
    const S = stage(el, { cam: [0, 1.7, 12], target: [0, 0, 0], fov: 30, ry: 0.6, rx: 0.12, ...opts });
    const s = 2.3, cube = new THREE.Group();
    cube.add(new THREE.Mesh(new RoundedBoxGeometry(s, s, s, 8, 0.2), M.lacquer(C.olive)));
    const faces = [['ن', 300], ['نظم', 190], ['بيانات', 140], ['حاسب', 160], ['د', 300], ['نَبْرَة', 130]];
    const rot = [[0, 0, 0], [0, Math.PI / 2, 0], [0, Math.PI, 0], [0, -Math.PI / 2, 0], [-Math.PI / 2, 0, 0], [Math.PI / 2, 0, 0]];
    faces.forEach(([t, size], i) => {
      const f = foil(t, size, s * 0.92, s * 0.92, { frame: true });
      const holder = new THREE.Group(); holder.rotation.fromArray(rot[i]);
      f.position.z = s / 2 + 0.003; holder.add(f); cube.add(holder);
    });
    S.root.add(cube);
    // orbit ring with three beads
    const orbit = new THREE.Group(); orbit.rotation.set(1.22, 0, -0.28);
    orbit.add(new THREE.Mesh(new THREE.TorusGeometry(2.55, 0.018, 16, 200), M.gold()));
    const beads = [0, 2.1, 4.2].map((a, i) => {
      const b = new THREE.Mesh(new THREE.SphereGeometry(i ? 0.07 : 0.11, 32, 16), M.gold());
      b.userData.a = a; orbit.add(b); return b;
    });
    S.root.add(orbit);
    S.ticks.push((t) => {
      if (!REDUCE) cube.rotation.y = t * 0.32;
      beads.forEach((b) => { const a = b.userData.a + (REDUCE ? 0 : t * 0.6); b.position.set(Math.cos(a) * 2.55, Math.sin(a) * 2.55, 0); });
    });
    const sh = contactShadow(4, 1.4, 0.55); sh.position.y = -2.4; S.scene.add(sh);
    S.start();
  },

  // Slide 4: the reading plan as a 3D bar field, driven by the two sliders.
  plan(el, opts) {
    const S = stage(el, { cam: [0, 5.2, 9.8], target: [0, 0.6, 0], fov: 30, float: 0.04, sway: 0.06, ry: -0.5, ...opts });
    const inD = document.getElementById('in-days'), inM = document.getElementById('in-daily');
    const plat = new THREE.Mesh(new RoundedBoxGeometry(6.2, 0.22, 2.1, 4, 0.08), M.lacquer(C.oliveD));
    plat.position.y = -0.11; S.root.add(plat);
    const lip = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.01, 0.012), M.gold()); lip.position.set(0, 0.005, 1.04); S.root.add(lip);
    const geo = new RoundedBoxGeometry(1, 1, 1, 2, 0.12);
    const MAX = 60;
    const matDone = M.lacquer(C.oliveL), matNext = M.paper(C.paper), matToday = M.gold();
    const pool = [];
    for (let i = 0; i < MAX; i++) { const m = new THREE.Mesh(geo, matNext); m.visible = false; m.userData = { h: 0.001, th: 0.001 }; S.root.add(m); pool.push(m); }
    const past = [0.9, 1.15, 0.7, 1.05], TODAY = 4;
    function layout() {
      const days = Math.min(MAX, +inD.value || 14), daily = +inM.value || 20, ti = Math.min(TODAY, days - 1);
      const span = 5.6, gap = days > 40 ? 0.02 : days > 21 ? 0.04 : 0.07;
      const w = Math.min(0.28, (span - gap * (days - 1)) / days), x0 = -(w * days + gap * (days - 1)) / 2 + w / 2;
      pool.forEach((m, i) => {
        if (i >= days) { m.visible = false; return; }
        const v = i < ti ? daily * past[i % 4] : daily;
        m.visible = true; m.material = i < ti ? matDone : i === ti ? matToday : matNext;
        m.position.x = x0 + i * (w + gap); m.userData.w = w; m.userData.th = 0.2 + (Math.min(v, 69) / 60) * 2.4;
      });
    }
    S.ticks.push(() => {
      pool.forEach((m) => {
        if (!m.visible) return;
        const u = m.userData; u.h += (u.th - u.h) * (REDUCE ? 1 : 0.12);
        m.scale.set(u.w, u.h, Math.min(0.9, u.w * 3.2)); m.position.y = u.h / 2;
      });
    });
    [inD, inM].forEach((x) => x && x.addEventListener('input', layout));
    layout();
    const sh = contactShadow(7.5, 3, 0.5); sh.position.y = -0.23; S.scene.add(sh);
    S.start();
  },

  // Slide 6: in-car player console, big controls, glass screen.
  car(el, opts) {
    const S = stage(el, { cam: [0, 1.4, 11], target: [0, 0.1, 0], fov: 30, float: 0.06, sway: 0.1, ry: 0.22, rx: 0.08, ...opts });
    const w = 5.4, h = 2.9, d = 0.24;
    const body = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 6, 0.22), M.anodized('#272D1F'));
    const trim = new THREE.Mesh(new RoundedBoxGeometry(w + 0.04, h + 0.04, d * 0.5, 6, 0.22), M.goldSatin());
    const sw = w - 0.24, sh = h - 0.24;
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), screenTexture(1400, 700, (g, W, H) => {
      const bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, '#2A3120'); bg.addColorStop(1, '#1C2116');
      rr(g, 0, 0, W, H, 48); g.fillStyle = bg; g.fill(); g.save(); g.clip();
      g.direction = 'rtl'; g.textAlign = 'right';
      g.fillStyle = C.cream; g.font = `700 64px ${KUFI}`; g.fillText('العادات الذرية', W - 70, 120);
      g.direction = 'ltr'; g.textAlign = 'left'; g.fillStyle = C.muted; g.font = `400 34px ${READEX}`; g.fillText('وضع السيارة', 70, 112);
      g.textAlign = 'center'; g.direction = 'ltr';
      [[W / 2 - 360, '−15'], [W / 2 + 360, '+15']].forEach(([x, s]) => {
        g.strokeStyle = '#5E6A45'; g.lineWidth = 5; g.beginPath(); g.arc(x, 360, 100, 0, 7); g.stroke();
        g.fillStyle = C.cream; g.font = `600 56px ${READEX}`; g.fillText(s, x, 380);
      });
      // progress
      g.fillStyle = '#3B4430'; rr(g, 70, H - 110, W - 140, 16, 8); g.fill();
      g.fillStyle = C.gold; rr(g, W - 70 - (W - 140) * 0.38, H - 110, (W - 140) * 0.38, 16, 8); g.fill();
      g.restore();
    }));
    scr.position.z = d / 2 + 0.002;
    const gl = glass(sw, sh); gl.position.z = d / 2 + 0.004;
    // the play/pause control is a real gold puck
    const puck = new THREE.Group();
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.52, 0.16, 64), M.gold()); disc.rotation.x = Math.PI / 2;
    const barM = M.lacquer('#1E2318');
    [-0.12, 0.12].forEach((x) => { const b = new THREE.Mesh(new RoundedBoxGeometry(0.11, 0.42, 0.06, 3, 0.025), barM); b.position.set(x, 0, 0.09); puck.add(b); });
    puck.add(disc); puck.position.set(0, -0.04, d / 2 + 0.09);
    const dev = new THREE.Group(); dev.add(body, trim, scr, gl, puck); dev.rotation.x = -0.12; S.root.add(dev);
    S.ticks.push((t) => { if (!REDUCE) puck.position.z = d / 2 + 0.09 + Math.max(0, Math.sin(t * 2.2)) * 0.03; });
    const s2 = contactShadow(6.5, 1.6, 0.6); s2.position.y = -1.9; S.scene.add(s2);
    S.start();
  },

  // Slide 8: the Nabra book, cloth cover with gold foil title.
  book(el, opts) {
    const S = stage(el, { cam: [0, 0.7, 7.3], target: [0, 0, 0], fov: 30, bleed: 60, float: 0.1, sway: 0, ry: -0.4, rx: 0.1, ...opts });
    const bk = hardcover({ w: 1.5, h: 2.05, d: 0.42, cover: opts.cover || '#3F4930', title: 'نَبْرَة', titleSize: 200 });
    S.root.add(bk);
    S.ticks.push((t) => { if (!REDUCE && opts.spin !== false) bk.rotation.y = t * 0.5; });
    const sh = contactShadow(2.6, 1, 0.55); sh.position.y = -1.45; S.scene.add(sh);
    S.start();
  }
};

export async function run(name, el, opts = {}) {
  try {
    if (!el || !SCENES[name]) return;
    const p = el.previousElementSibling;
    if (p && /blur/.test(p.getAttribute('style') || '')) opts.shadowEl = p;
    const probe = document.createElement('canvas');
    if (!(probe.getContext('webgl2') || probe.getContext('webgl'))) return;
    // wait for the Arabic fonts so canvas text is drawn in Reem Kufi / Readex Pro
    await Promise.race([
      Promise.all([document.fonts.load(`700 80px 'Reem Kufi'`), document.fonts.load(`400 30px 'Readex Pro'`), document.fonts.load(`600 30px 'Readex Pro'`)]),
      new Promise((r) => setTimeout(r, 1500))
    ]);
    SCENES[name](el, opts);
  } catch (e) { console.warn('3D fallback:', e); }
}
