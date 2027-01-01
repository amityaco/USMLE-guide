/* סצנות התלת מימד של המדריך. הקובץ נטען רק כשמתקרבים לסצנה. */
import * as T from './three.module.min.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
const mat = (color, o) => new T.MeshStandardMaterial({ color, roughness: .75, ...o });

/* renderer, sizing and a loop that only runs while the scene is on screen and something moves */
function stage(el, camera, fit) {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  el.prepend(renderer.domElement);
  renderer.domElement.setAttribute('aria-hidden', 'true');
  const scene = new T.Scene();
  const s = { renderer, scene, camera, tick: null, visible: false, el };
  let raf = 0, last = 0;
  const frame = (t) => {
    raf = 0;
    const dt = Math.min(.05, (t - last) / 1000 || .016); last = t;
    const more = s.tick ? s.tick(dt, t / 1000) : false;
    renderer.render(scene, camera);
    if (more && s.visible) raf = requestAnimationFrame(frame);
  };
  s.wake = () => { if (!raf && s.visible) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  const size = () => {
    const w = el.clientWidth, h = el.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    fit(w / h, w, h);
    camera.updateProjectionMatrix();
    s.wake();
  };
  new ResizeObserver(size).observe(el);
  new IntersectionObserver((e) => { s.visible = e[e.length - 1].isIntersecting; s.wake(); }).observe(el);
  size();
  return s;
}

/* sideways drag turns the scene, up and down still scrolls the page */
function drag(el, move, end) {
  let p = null, far = 0;
  el.addEventListener('pointerdown', (e) => { if (e.target.closest('button,a')) return; p = [e.clientX, e.clientY]; far = 0; });
  el.addEventListener('pointermove', (e) => {
    if (!p) return;
    const dx = e.clientX - p[0], dy = e.clientY - p[1];
    far += Math.abs(dx) + Math.abs(dy); p = [e.clientX, e.clientY];
    if (far > 6) { try { el.setPointerCapture(e.pointerId); } catch (x) { /* pointer already gone */ } move(dx, dy); }
  });
  el.addEventListener('pointerup', () => { p = null; if (end) end(); });
  el.addEventListener('pointercancel', () => { p = null; if (end) end(); });
}
function paint(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

/* ---------------------------------------------------------------- coins */
function coins(el, api) {
  const CELL = 3.1, MAX = 84, TALL = 12, colors = [0xf2b632, 0xe8799c, 0x8f84e6, 0xb9c0cc];
  let piles = [];
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, -30, 30);
  const s = stage(el, camera, (a) => {
    /* each pile stays above its label, whatever the width */
    const h = Math.max(CELL * 4 / a, 3.9), w = h * a;
    piles.forEach((p, g) => { p.x = (1.5 - g) * w / 4; });
    Object.assign(camera, { left: -w / 2, right: w / 2, top: h - 1.1, bottom: -1.1 });
    camera.position.set(0, 4.2, 10); camera.lookAt(0, 0, 0);
  });
  s.scene.add(new T.HemisphereLight(0xffffff, 0x77669a, 1.9));
  const sun = new T.DirectionalLight(0xffffff, 2.8); sun.position.set(-3, 6, 5); s.scene.add(sun);
  const face = (c) => paint(128, 128, (x) => {
    x.fillStyle = '#fff'; x.fillRect(0, 0, 128, 128); x.strokeStyle = 'rgba(0,0,0,.3)'; x.lineWidth = 7; x.beginPath(); x.arc(64, 64, 50, 0, 7); x.stroke();
    x.fillStyle = 'rgba(0,0,0,.5)'; x.font = '800 74px Heebo, Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.translate(64, 64); x.rotate(Math.PI / 2); x.fillText('$', 0, 5);
  });
  const geo = new T.CylinderGeometry(.43, .43, .15, 36), map = face(), root = new T.Group(); s.scene.add(root);
  const spots = [[0, 0], [-.92, .1], [.92, .1], [-.46, -.82], [.46, -.82], [-.5, .9], [.5, .9]];
  piles = colors.map((c, g) => {
    const side = mat(c, { metalness: .35, roughness: .38 }), cap = mat(c, { map, metalness: .3, roughness: .4 });
    const mesh = new T.InstancedMesh(geo, [side, cap, cap], MAX); mesh.frustumCulled = false; root.add(mesh);
    return { mesh, x: (1.5 - g) * camera.right / 2, want: 0, c: Array.from({ length: MAX }, (_, i) => ({ y: 9, v: 0, on: false, wait: 0, i })) };
  });
  const m4 = new T.Matrix4(), q = new T.Quaternion(), e3 = new T.Euler(), v3 = new T.Vector3(), one = new T.Vector3(1, 1, 1);
  let yaw = 0, held = false;
  api.set = (sums) => {
    piles.forEach((p, g) => {
      p.want = Math.min(MAX, Math.ceil(sums[g] / 50)); let k = 0;
      p.c.forEach((c) => { const on = c.i < p.want; if (on && !c.on) { c.on = true; c.y = 9; c.v = 0; c.wait = calm ? 0 : k++ * .022; if (calm) c.y = -1; } else if (!on) c.on = false; });
    });
    s.wake();
  };
  s.tick = (dt) => {
    let busy = false;
    piles.forEach((p) => {
      p.c.forEach((c) => {
        /* fill stack after stack, so a small sum is one low pile */
        const st = Math.floor(c.i / TALL), lvl = c.i % TALL, floor = .08 + lvl * .155, sp = spots[st];
        if (c.on) {
          if (c.wait > 0) { c.wait -= dt; busy = true; }
          else if (c.y !== floor) { c.v -= 42 * dt; c.y += c.v * dt; if (c.y <= floor) { c.v = c.v < -4 ? -c.v * .22 : 0; c.y = floor + (c.v ? .001 : 0); } busy = true; }
        } else if (c.y < 9) { c.y = calm ? 9 : c.y + 26 * dt; busy = true; }
        const hide = c.y >= 9;
        e3.set(0, c.i * 1.9, 0); q.setFromEuler(e3);
        v3.set(p.x + sp[0] + Math.sin(c.i * 2.3) * .035, hide ? 99 : c.y, sp[1] + Math.cos(c.i * 1.7) * .035);
        p.mesh.setMatrixAt(c.i, m4.compose(v3, q, one));
      });
      p.mesh.instanceMatrix.needsUpdate = true;
    });
    if (!held && Math.abs(yaw) > .001) { yaw *= calm ? 0 : .9; busy = true; }
    root.rotation.y = yaw;
    return busy;
  };
  drag(el, (dx) => { held = true; yaw = clamp(yaw + dx * .006, -.8, .8); s.wake(); }, () => { held = false; s.wake(); });
  api.set(api.sums);
}

/* ---------------------------------------------------------------- test centre */
function room(el, api) {
  const camera = new T.PerspectiveCamera(60, 1, .05, 40);
  const s = stage(el, camera, (a) => { camera.aspect = a; camera.fov = a > 1.3 ? 52 : 64; });
  const scene = s.scene; scene.background = new T.Color(0xdfe3e8);
  s.renderer.shadowMap.enabled = true; s.renderer.shadowMap.type = T.PCFSoftShadowMap; s.renderer.shadowMap.autoUpdate = false; s.renderer.shadowMap.needsUpdate = true;
  scene.add(new T.HemisphereLight(0xffffff, 0xa8a49c, 2));
  const sun = new T.DirectionalLight(0xffffff, 1.5); sun.position.set(2.5, 9, 5); sun.target.position.set(0, 0, 2); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 8, bottom: -8, far: 20 }); sun.shadow.bias = -.0005; sun.shadow.normalBias = .03; sun.shadow.radius = 5;
  scene.add(sun, sun.target);
  const M = {
    wall: mat(0xeef0f0), blue: mat(0x2f5d8c), panel: mat(0x8796a8, { roughness: 1 }), trim: mat(0x59626e), desk: mat(0xd9c6a5, { roughness: .6 }),
    black: mat(0x1d2026, { roughness: .45 }), chair: mat(0x2b3646, { roughness: .9 }), steel: mat(0xa9b2bc, { metalness: .5, roughness: .4 }), locker: mat(0x6f8fae, { roughness: .5 }),
    white: mat(0xfafafa), door: mat(0xb48a5c, { roughness: .6 }), skin: mat(0xd9a884), shirt: mat(0x3c6ea5), cloth: mat(0x8a6f9e), cloth2: mat(0x5f8a72), hair: mat(0x3a2a22),
    glass: new T.MeshStandardMaterial({ color: 0xcfe4ee, transparent: true, opacity: .22, roughness: .1 }), lamp: new T.MeshBasicMaterial({ color: 0xffffff })
  };
  const unit = new T.BoxGeometry(1, 1, 1);
  const box = (w, h, d, x, y, z, m, o = {}) => { const b = new T.Mesh(unit, m); b.scale.set(w, h, d); b.position.set(x, y, z); b.castShadow = o.cast !== false; b.receiveShadow = true; (o.to || scene).add(b); return b; };
  const ball = (r, x, y, z, m, to) => { const b = new T.Mesh(new T.SphereGeometry(r, 20, 14), m); b.position.set(x, y, z); b.castShadow = true; (to || scene).add(b); return b; };
  const sign = (text, w, h, bg, fg, px) => new T.MeshBasicMaterial({ map: paint(512, Math.round(512 * h / w), (x, W, H) => { x.fillStyle = bg; x.fillRect(0, 0, W, H); x.fillStyle = fg; x.font = `700 ${px || 90}px Heebo, Arial`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.direction = 'rtl'; x.fillText(text, W / 2, H / 2 + 5); }) });
  const plate = (w, h, x, y, z, ry, m) => { const p = new T.Mesh(new T.PlaneGeometry(w, h), m); p.position.set(x, y, z); p.rotation.y = ry; scene.add(p); return p; };
  const still = { cast: false }, H = 2.8;

  /* shell: lobby z 4..9, test room z -4.4..4, door in the wall between them */
  const carpet = paint(256, 256, (x) => { x.fillStyle = '#66727f'; x.fillRect(0, 0, 256, 256); for (let i = 0; i < 2600; i++) { x.fillStyle = i % 2 ? 'rgba(255,255,255,.06)' : 'rgba(0,0,0,.08)'; x.fillRect((i * 73) % 256, (i * 151 + i % 7) % 256, 2, 2); } });
  carpet.wrapS = carpet.wrapT = T.RepeatWrapping; carpet.repeat.set(8, 8);
  box(8, .1, 8.4, 0, -.05, -.2, mat(0xffffff, { map: carpet, roughness: 1 }), still);
  box(8, .1, 5, 0, -.05, 6.5, mat(0xc9c4ba, { roughness: .5 }), still);
  box(8, .1, 13.4, 0, H + .05, 2.3, new T.MeshBasicMaterial({ color: 0xe9ebec }), still);
  for (const x of [-4.05, 4.05]) box(.1, H, 13.4, x, H / 2, 2.3, M.wall, still);
  for (const z of [-4.45, 9.05]) box(8, H, .1, 0, H / 2, z, M.wall, still);
  box(1, H, .12, -3.5, H / 2, 4, M.wall, still); box(.9, H, .12, 2.1, H / 2, 4, M.wall, still); box(.4, H, .12, 3.8, H / 2, 4, M.wall, still);
  box(4.65, 1, .12, -.675, .5, 4, M.wall, still); box(4.65, .6, .12, -.675, 2.5, 4, M.wall, still); box(1.05, .6, .12, 3.075, 2.5, 4, M.wall, still);
  box(4.65, 1.2, .02, -.675, 1.6, 4, M.glass, still);
  for (const x of [-3, -.675, 1.65]) box(.05, 1.2, .08, x, 1.6, 4, M.trim, still);
  for (const x of [2.57, 3.58]) box(.06, 2.2, .18, x, 1.1, 4, M.trim, still);
  const leaf = new T.Group(); leaf.position.set(3.56, 0, 3.94); leaf.rotation.y = 1.45; scene.add(leaf);
  box(.95, 2.15, .05, -.48, 1.08, 0, M.door, { to: leaf }); ball(.035, -.87, 1, .06, M.steel, leaf);
  for (const [x, z] of [[-2, -2.8], [1.4, -2.8], [-2, .2], [1.4, .2], [-2, 2.8], [1.4, 2.8], [-1.6, 6.6], [2, 6.6]]) box(1.2, .03, .5, x, H - .01, z, M.lamp, still);

  /* ceiling cameras */
  for (const [x, z] of [[-2.4, -1.7], [.6, -1.7], [-2.4, 1], [.6, 1], [3, -3], [3, 2.2], [0, 7.6]]) { box(.2, .05, .2, x, H - .03, z, M.white, still); const d = ball(.1, x, H - .07, z, M.black); d.castShadow = false; }

  /* a seated or standing figure, kept plain on purpose */
  const person = (x, z, ry, top, sit) => {
    const g = new T.Group(); g.position.set(x, sit ? -.38 : 0, z); g.rotation.y = ry; scene.add(g);
    const part = (r, l, px, py, pz, m, rx = 0, rz = 0) => { const b = new T.Mesh(new T.CapsuleGeometry(r, l, 6, 14), m); b.position.set(px, py, pz); b.rotation.set(rx, 0, rz); b.castShadow = true; g.add(b); return b; };
    const torso = part(.17, .38, 0, 1.16, 0, top); torso.scale.x = 1.2;
    part(.055, .1, 0, 1.5, 0, M.skin); ball(.125, 0, 1.66, 0, M.skin, g); const hr = ball(.135, 0, 1.69, -.025, M.hair, g); hr.scale.y = .92;
    if (sit) { for (const q of [-.1, .1]) { part(.08, .36, q, .86, .22, M.chair, 1.57); part(.065, .32, q, .6, .46, M.chair); } for (const q of [-1, 1]) { part(.05, .24, q * .24, 1.2, .06, top, -.45); part(.04, .24, q * .2, 1.08, .26, M.skin, 1.45); } }
    else for (const q of [-.1, .1]) part(.085, .62, q, .46, 0, M.chair);
    return { g, part };
  };

  /* workstations: three rows of five, panels at the back and between seats, all facing -z */
  const ask = paint(1024, 640, (x, w, h) => {
    x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.fillStyle = '#1f4e79'; x.fillRect(0, 0, w, 66); x.fillRect(0, h - 62, w, 62);
    x.fillStyle = '#fff'; x.font = '600 28px Heebo, Arial'; x.textBaseline = 'middle'; x.fillText('Item 7 of 20', 24, 34); x.textAlign = 'center'; x.fillText('Block 3 of 14', w / 2, 34); x.fillText('Previous        Next', w / 2, h - 30);
    x.textAlign = 'right'; x.fillText('Time left 18:42', w - 24, 34); x.textAlign = 'left';
    x.fillStyle = '#e6ecf3'; x.fillRect(0, 66, 62, h - 128); x.fillStyle = '#1f4e79'; x.font = '500 19px Heebo, Arial'; for (let i = 0; i < 16; i++) x.fillText(i + 1, 21, 88 + i * 31);
    x.fillStyle = '#111'; x.font = '400 27px Heebo, Arial';
    ['An 8-year-old boy is brought to the physician because of', 'dark urine and facial puffiness for 2 days. He had a sore', 'throat 2 weeks ago. Blood pressure is 138/90 mm Hg.', 'Urinalysis shows red blood cell casts. Which of the', 'following is the most likely diagnosis?'].forEach((t, i) => x.fillText(t, 92, 108 + i * 38));
    ['Alport syndrome', 'IgA nephropathy', 'Minimal change disease', 'Poststreptococcal glomerulonephritis', 'Renal papillary necrosis'].forEach((t, i) => { const y = 326 + i * 47; x.strokeStyle = '#555'; x.lineWidth = 3; x.beginPath(); x.arc(108, y, 11, 0, 7); x.stroke(); x.fillText('ABCDE'[i] + ')  ' + t, 134, y + 1); });
  });
  const screen = new T.MeshBasicMaterial({ map: ask }), seat = new T.BoxGeometry(1, 1, 1);
  for (const z of [-3.6, -.95, 1.7]) {
    box(6.05, 1.42, .05, -.95, .71, z - .38, M.panel); box(6.05, .04, .07, -.95, 1.43, z - .38, M.trim);
    for (let i = 0; i < 6; i++) { const x = -3.95 + i * 1.2; box(.05, 1.42, .95, x, .71, z + .08, M.panel); box(.07, .04, .97, x, 1.43, z + .08, M.trim); }
    for (let i = 0; i < 5; i++) {
      const x = -3.35 + i * 1.2;
      box(1.14, .04, .74, x, .73, z, M.desk);
      box(.58, .37, .03, x, 1.08, z - .2, M.black); box(.05, .2, .04, x, .84, z - .23, M.black); box(.24, .015, .17, x, .757, z - .2, M.black);
      const p = plate(.55, .34, x, 1.08, z - .183, 0, screen); p.castShadow = false;
      box(.42, .02, .14, x - .03, .762, z + .12, M.black); box(.38, .006, .1, x - .03, .775, z + .12, M.trim, still); box(.06, .03, .1, x + .29, .765, z + .13, M.black);
      /* headset lying at the side */
      const ring = new T.Mesh(new T.TorusGeometry(.085, .012, 8, 24, Math.PI), M.black); ring.position.set(x - .42, .79, z - .08); ring.rotation.set(-1.35, 0, .3); scene.add(ring);
      for (const q of [-.085, .085]) { const cup = new T.Mesh(new T.CylinderGeometry(.042, .042, .035, 18), M.chair); cup.position.set(x - .42 + q, .785, z - .06 + q * .3); cup.rotation.z = 1.57; scene.add(cup); }
      box(.2, .006, .27, x + .41, .755, z + .18, M.white); box(.012, .012, .14, x + .44, .766, z + .18, M.blue);
      const mine = z === -.95 && i === 2, cz = z + (mine ? 1.5 : .78);
      if (!mine) { box(.46, .07, .44, x, .47, cz, M.chair); box(.44, .5, .06, x, .84, cz + .24, M.chair); box(.06, .36, .06, x, .26, cz, M.steel); box(.5, .05, .06, x, .07, cz, M.steel); box(.06, .05, .5, x, .07, cz, M.steel); }
    }
  }
  person(-3.35, -2.9, Math.PI, M.cloth, true); person(.25, -2.9, Math.PI, M.cloth2, true); person(1.45, -.25, Math.PI, M.cloth, true); person(-3.35, -.25, Math.PI, M.cloth2, true); person(-.95, 2.4, Math.PI, M.shirt, true);

  /* lobby: check-in desk, lockers, chairs, security check */
  box(2.3, 1.02, .6, -1.1, .51, 5.3, M.blue); box(2.45, .05, .75, -1.1, 1.05, 5.3, M.desk);
  box(.5, .34, .03, -1.6, 1.32, 5.15, M.black); box(.05, .12, .05, -1.6, 1.12, 5.15, M.black); box(.2, .01, .28, -.75, 1.08, 5.4, M.white); box(.13, .012, .09, -.45, 1.08, 5.45, M.blue);
  const cam = box(.03, .3, .03, -.2, 1.2, 5.25, M.black); cam.castShadow = false; ball(.05, -.2, 1.38, 5.27, M.black);
  person(-1.05, 4.65, 0, M.shirt, false);
  plate(1.9, .36, -.9, 2.5, 4.075, 0, sign('קבלה', 1.9, .36, '#2f5d8c', '#fff', 66));
  for (let c = 0; c < 6; c++) for (let r = 0; r < 3; r++) {
    const z = 5.75 + c * .48, y = .42 + r * .64, open = c === 3 && r === 1;
    if (!open) { box(.42, .6, .45, -3.78, y, z, M.locker); box(.02, .1, .03, -3.56, y, z + .15, M.steel); for (let k = 0; k < 3; k++) box(.01, .012, .2, -3.566, y + .2 - k * .035, z - .02, M.trim, still); }
    else {
      box(.03, .6, .45, -3.97, y, z, M.trim); box(.42, .02, .45, -3.78, y - .3, z, M.locker); box(.42, .02, .45, -3.78, y + .3, z, M.locker); box(.02, .6, .42, -3.36, y, z - .24, M.locker);
      box(.2, .27, .25, -3.78, y - .15, z - .06, M.cloth); box(.03, .13, .17, -3.67, y - .19, z - .06, M.cloth2); const strap = new T.Mesh(new T.TorusGeometry(.055, .012, 8, 20), M.cloth); strap.position.set(-3.75, y, z - .06); strap.rotation.y = 1.57; scene.add(strap); box(.08, .012, .15, -3.64, y - .28, z + .13, M.black);
    }
  }
  plate(1.5, .3, -3.99, 2.45, 7, Math.PI / 2, sign('לוקרים', 1.5, .3, '#2f5d8c', '#fff', 66));
  for (let i = 0; i < 3; i++) { const x = -1 + i * .62; box(.5, .06, .48, x, .45, 8.5, M.blue); box(.5, .5, .05, x, .78, 8.74, M.blue); for (const q of [-.2, .2]) box(.04, .44, .04, x + q, .22, 8.5, M.steel); }
  const guard = person(1.95, 4.75, .5, M.shirt, false);
  guard.part(.05, .26, .28, 1.24, .06, M.shirt, -.5, .2); guard.part(.045, .24, .34, 1.14, .28, M.skin, 1.5);
  const wand = new T.Group(); wand.position.set(.34, 1.16, .5); wand.rotation.x = 1.25; guard.g.add(wand);
  box(.05, .2, .04, 0, 0, 0, M.black, { to: wand }); box(.085, .26, .03, 0, .22, 0, M.black, { to: wand }); box(.012, .03, .005, 0, .07, .024, new T.MeshBasicMaterial({ color: 0xff4455 }), { to: wand });
  /* footprints where you stand for the check */
  for (const q of [-.11, .11]) { const f = box(.09, .006, .25, 2.75 + q, .005, 5.55, mat(0xf2c230), still); f.rotation.y = -q; }
  box(.5, .78, .4, 3.7, .39, 5.2, M.trim); box(.36, .07, .28, 3.7, .82, 5.2, M.steel);
  plate(.9, .24, 3.07, 2.5, 4.075, 0, sign('חדר הבחינה', .9, .24, '#2f5d8c', '#fff', 76));

  const V = (x, y, z) => new T.Vector3(x, y, z);
  const stops = [[V(.9, 1.6, 8.1), V(-1.1, 1.25, 4.8)], [V(-.9, 1.5, 7.7), V(-4, 1.15, 7)], [V(2.9, 1.6, 7.3), V(2.4, 1.25, 4.5)], [V(3.25, 2.2, 3.5), V(-1.3, .65, -1.6)], [V(-.95, 1.25, -.18), V(-.95, 1, -1.15)]];
  const at = stops[0][0].clone(), look = stops[0][1].clone(), dir = V(0, 0, 0), from = V(0, 0, 0);
  let path = null, t = 1, yaw = 0, pitch = 0;
  api.goto = (i) => {
    const [p, l] = stops[i]; yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw)); from.copy(look);
    const pts = [at.clone()], cross = (at.z > 4) !== (p.z > 4);
    if (cross) { const inside = (at.z < 4 ? at : p); const way = [V(3.05, 1.7, 5), V(3.05, 1.7, 3.6)]; if (inside.x < 2) way.push(V(2.75, 1.75, .6)); if (at.z < 4) way.reverse(); pts.push(...way); }
    else if (p.z < 4 && Math.abs(at.x - p.x) > 2) pts.push(V(2.6, 1.9, .5));
    pts.push(p.clone()); path = new T.CatmullRomCurve3(pts, false, 'centripetal'); path.to = l; t = calm ? 1 : 0; s.wake(); if (calm) { at.copy(p); look.copy(l); yaw = pitch = 0; path = null; }
  };
  const long = V(0, 0, 0);
  s.tick = (dt) => {
    if (path) {
      t = Math.min(1, t + dt / 2.2); const k = smooth(0, 1, t); path.getPointAt(k, at);
      /* look ahead on the way, then settle on the target */
      path.getPointAt(Math.min(1, k + .12), long); long.y = 1.3; const mid = Math.sin(Math.PI * k) * (path.points.length > 2 ? .8 : 0);
      look.copy(from).lerp(path.to, k); if (long.distanceTo(at) > .3) { long.sub(at).setLength(3).add(at); look.lerp(long, mid); }
      yaw *= 1 - k; pitch *= 1 - k; if (t === 1) { path = null; yaw = pitch = 0; }
    }
    camera.position.copy(at); dir.copy(look).sub(at);
    const r = Math.hypot(dir.x, dir.z), a = Math.atan2(dir.x, dir.z) + yaw, e = clamp(Math.atan2(dir.y, r) + pitch, -1, 1);
    camera.lookAt(at.x + Math.sin(a) * Math.cos(e), at.y + Math.sin(e), at.z + Math.cos(a) * Math.cos(e));
    return !!path;
  };
  drag(el, (dx, dy) => { yaw += dx * .005; pitch = clamp(pitch + dy * .004, -.7, .7); s.wake(); });
}

const scenes = { coins, room };
export async function start(name, el, api) {
  /* canvas lettering needs the page font first */
  if (document.fonts) await Promise.race([Promise.all([document.fonts.load('700 40px Heebo', 'אA'), document.fonts.load('500 40px Heebo', 'אA')]), new Promise((r) => setTimeout(r, 2000))]).catch(() => {});
  scenes[name](el, api);
}
