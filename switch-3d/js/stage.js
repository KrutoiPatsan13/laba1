/* Просмотр модели: камера, свет, выбор мышью и пальцем, обводка, режимы
   «разобрать» и «приглушить остальное».

   Кадр рисуется только когда что-то изменилось, поэтому открытая страница
   не нагружает видеокарту. window.SwitchStage.create() возвращает null, если
   в браузере нет WebGL. */
(function () {
  'use strict';
  const T = THREE;

  // Откуда смотрит камера (направление от центра модели)
  const VIEWS = {
    home: [-0.34, 1.16, 0.95],
    homeTall: [-0.32, 1.62, 0.9],   // для кадра, близкого к квадрату: видно больше платы
    top: [0, 1, 0.0012],
    front: [0, 0.16, 1],
    back: [0.14, 0.5, -1],
  };
  const FOV = 30;
  const LAYER_SELECTED = 1, LAYER_HOVERED = 2;
  // Что приглушить, чтобы выбранную деталь стало видно
  const REVEAL = { switchchip: ['heatsink'] };

  const OUTLINE = {
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `
      uniform sampler2D tMask; uniform vec2 uPixel; uniform vec3 uColor; uniform float uWidth;
      varying vec2 vUv;
      void main() {
        vec4 here = texture2D(tMask, vUv);
        float sel = 0.0, hov = 0.0;
        for (int i = 0; i < 16; i++) {
          float a = float(i) * 0.39269908;
          vec2 d = vec2(cos(a), sin(a)) * uPixel;
          sel = max(sel, max(texture2D(tMask, vUv + d * uWidth).r, texture2D(tMask, vUv + d * uWidth * 0.5).r));
          hov = max(hov, texture2D(tMask, vUv + d * uWidth * 0.62).g);
        }
        float s = clamp(sel - here.r, 0.0, 1.0);
        float h = clamp(hov - here.g, 0.0, 1.0) * 0.8;
        gl_FragColor = vec4(uColor, max(s, h));
      }`,
  };

  // Мягкое пятно под дном: без него кажется, что устройство парит
  function contactShadow() {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 320;
    const g = c.getContext('2d');
    g.shadowColor = '#000'; g.shadowBlur = 34; g.shadowOffsetX = 2000;
    g.fillStyle = '#000';
    g.fillRect(62 - 2000, 62, 388, 196);
    const t = new T.CanvasTexture(c);
    const m = new T.Mesh(new T.PlaneGeometry(320, 200), new T.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.42, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(0.4, -8.75, -1.4);
    m.renderOrder = -1;
    return m;
  }

  function create(host, opt) {
    const canvas = document.createElement('canvas');
    let renderer;
    try {
      renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
    } catch (e) {
      return null;
    }
    canvas.tabIndex = 0;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', opt.label);
    host.prepend(canvas);

    const small = Math.min(window.screen.width, window.screen.height) < 700;
    const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = T.NeutralToneMapping;
    renderer.toneMappingExposure = 1.02;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.autoClear = false;

    // ------------------------------------------------------------ сцена и свет
    const scene = new T.Scene();
    const lightRoom = () => {
      const pmrem = new T.PMREMGenerator(renderer);
      scene.environment = pmrem.fromScene(new T.RoomEnvironment(), 0.04).texture;
      pmrem.dispose();
    };
    lightRoom();
    scene.environmentIntensity = 0.78;
    const sun = new T.DirectionalLight(0xffffff, 2.0);
    sun.position.set(-190, 360, 190);
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(small ? 1024 : 2048);
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.35;
    const sc = sun.shadow.camera;
    sc.left = -230; sc.right = 230; sc.top = 210; sc.bottom = -210; sc.near = 60; sc.far = 760;
    scene.add(sun);
    // Слабый свет сзади, чтобы задняя стенка и разъём питания не тонули в тени
    const fill = new T.DirectionalLight(0xffffff, 0.9);
    fill.position.set(170, 150, -320);
    scene.add(fill);

    const ground = new T.Mesh(new T.PlaneGeometry(1600, 1600), new T.ShadowMaterial({ opacity: 0.2 }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -8.8;
    ground.receiveShadow = true;
    scene.add(ground);
    const contact = contactShadow();
    scene.add(contact);

    const model = SwitchModel.build({
      boardPpm: small ? 12 : 16,
      anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()),
    });
    scene.add(model.root);
    model.root.updateMatrixWorld(true);

    const parts = model.parts;
    parts.forEach((p) => {
      p.meshes = p.group.children.slice();
      p.box = new T.Box3();
      p.meshes.forEach((m) => {
        m.userData = { id: p.id, mat: m.material, cast: m.castShadow, flat: m.geometry.type === 'PlaneGeometry' };
        m.geometry.computeBoundingBox();
        m.updateMatrix();
        p.box.union(m.geometry.boundingBox.clone().applyMatrix4(m.matrix));
      });
    });

    // ------------------------------------------------------------------ камера
    const camera = new T.PerspectiveCamera(FOV, 1, 4, 5000);
    const controls = new T.OrbitControls(camera, canvas);
    controls.enableDamping = !calm();
    controls.dampingFactor = 0.12;
    controls.rotateSpeed = 0.75;
    controls.zoomToCursor = true;
    controls.minDistance = 28;
    controls.maxDistance = 1600;
    controls.maxPolarAngle = Math.PI * 0.495;

    const state = { selected: null, hovered: null, ghost: false, explode: 0, cover: false, view: 'home' };
    let size = { w: 1, h: 1, dpr: 1 };
    let aim = new T.Vector3(...VIEWS.home).normalize();   // откуда смотрит посетитель; найденный автоматически ракурс сюда не попадает
    let flight = null;
    let frame = 0;
    let settleTimer = 0;

    const invalidate = () => { if (!frame) frame = requestAnimationFrame(tick); };
    const ray = new T.Raycaster(), ndc = new T.Vector2();
    const BASE = new Set(['pcb', 'chassis', 'psu-board', 'frontpanel']);   // на них стоит всё остальное

    // Габариты того, что сейчас стоит на сцене, с учётом разборки
    function boxOf(ids) {
      const b = new T.Box3(), one = new T.Box3();
      ids.forEach((id) => {
        const p = parts.get(id);
        one.copy(p.box).translate(p.group.position).translate(model.root.position);
        b.union(one);
      });
      return b;
    }
    const allBoxes = () => [...parts.keys()].filter((id) => parts.get(id).group.visible).map((id) => boxOf([id]));

    // Расстояние, с которого все параллелепипеды целиком попадают в кадр
    function fit(boxes, dir, margin) {
      const center = boxes.reduce((a, b) => a.union(b), new T.Box3()).getCenter(new T.Vector3());
      const back = new T.Vector3(...dir).normalize();
      const right = new T.Vector3(0, 1, 0).cross(back).normalize();
      const up = back.clone().cross(right);
      const tv = Math.tan((FOV * Math.PI) / 360) / margin, th = tv * camera.aspect;
      const pts = [];
      for (const b of boxes) for (let i = 0; i < 8; i++) {
        const c = new T.Vector3(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).sub(center);
        pts.push([c.dot(right), c.dot(up), c.dot(back)]);
      }
      // Ближние углы на экране крупнее дальних: сдвигаем цель, чтобы модель стояла по центру кадра
      let dist = 0, sx = 0, sy = 0;
      for (let n = 0; n < 6; n++) {
        dist = 0;
        for (const [x, y, z] of pts) dist = Math.max(dist, z + Math.abs(x - sx) / th, z + Math.abs(y - sy) / tv);
        const px = pts.map(([x, , z]) => (x - sx) / (dist - z)), py = pts.map(([, y, z]) => (y - sy) / (dist - z));
        sx += ((Math.max(...px) + Math.min(...px)) / 2) * dist;
        sy += ((Math.max(...py) + Math.min(...py)) / 2) * dist;
      }
      center.addScaledVector(right, sx).addScaledVector(up, sy);
      return { target: center, back, dist };
    }

    function place(goal, animate, ms) {
      const to = { target: goal.target, s: new T.Spherical().setFromVector3(goal.back.clone().multiplyScalar(goal.dist)) };
      if (!animate || calm()) {
        flight = null;
        controls.target.copy(to.target);
        camera.position.setFromSpherical(to.s).add(to.target);
        controls.update();
        invalidate();
        return;
      }
      const from = { target: controls.target.clone(), s: new T.Spherical().setFromVector3(camera.position.clone().sub(controls.target)) };
      // Поворачиваемся по короткой дуге
      const turn = Math.PI * 2;
      to.s.theta = from.s.theta + ((((to.s.theta - from.s.theta) % turn) + turn * 1.5) % turn) - Math.PI;
      flight = { from, to, t0: performance.now(), ms: ms || 650 };
      invalidate();
    }

    function stepFlight(now) {
      const k = Math.min(1, (now - flight.t0) / flight.ms);
      const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      const a = flight.from, b = flight.to, mix = (x, y) => x + (y - x) * e;
      controls.target.lerpVectors(a.target, b.target, e);
      const s = new T.Spherical(Math.exp(mix(Math.log(a.s.radius), Math.log(b.s.radius))), mix(a.s.phi, b.s.phi), mix(a.s.theta, b.s.theta));
      camera.position.setFromSpherical(s).add(controls.target);
      camera.lookAt(controls.target);
      if (k >= 1) flight = null;
    }

    const viewGoal = (name) => fit(allBoxes(), VIEWS[name === 'home' && camera.aspect < 1.35 ? 'homeTall' : name], name === 'home' ? 1.03 : 1.08);
    function setView(name, animate) {
      state.view = name;
      aim.set(...VIEWS[name]).normalize();
      place(viewGoal(name), animate !== false);
      opt.onView && opt.onView(name);
    }

    function focus(id) {
      const p = parts.get(id);
      if (!p) return;
      const b = boxOf([id]);
      // Мелочь не приближаем вплотную: рядом должно быть видно соседей
      const s = b.getSize(new T.Vector3()), pad = Math.max(0, 26 - Math.max(s.x, s.z)) / 2;
      b.expandByVector(new T.Vector3(pad, 0, pad));
      const cur = aim;
      const low = Math.asin(T.MathUtils.clamp(cur.y, -1, 1)), side = Math.atan2(cur.x, cur.z);
      const front = id === 'frontpanel' || id === 'leds' || id === 'db9' || id === 'rj45a' || id === 'rj45b';
      let dir = [cur.x, cur.y, cur.z];
      if (front) dir = [-0.3, 0.42, 1];
      else if (low < 0.6 || low > 1.35) dir = [-0.3, 1.1, 0.9];
      // Если деталь закрыта соседями, поднимаем камеру или обходим сбоку
      const from = (t, e) => [Math.sin(t) * Math.cos(e), Math.sin(e), Math.cos(t) * Math.cos(e)];
      const tries = [dir];
      if (!front && !BASE.has(id)) tries.push(from(side, 1.1), from(side, 1.32), from(side, 1.5), from(side + 0.9, 1), from(side - 0.9, 1), from(side + Math.PI, 1.1));
      let best = null, most = -1;
      for (const d of tries) {
        const goal = fit([b], d, 1.75), open = tries.length > 1 ? openness(p, goal) : 1;
        if (open > most + 0.08) { best = goal; most = open; }
        if (open > 0.85) break;
      }
      state.view = null;
      opt.onView && opt.onView(null);
      place(best, true);
    }

    // Какую долю детали не закрывают другие, если смотреть из этой точки
    function openness(p, goal) {
      const eye = goal.back.clone().multiplyScalar(goal.dist).add(goal.target), pts = [], others = [];
      const each = Math.max(1, Math.floor(26 / p.meshes.length));
      p.meshes.forEach((m) => {
        const a = m.geometry.attributes.position;
        for (let i = 0; i < each; i++) pts.push(new T.Vector3().fromBufferAttribute(a, Math.floor(((i + 0.5) * a.count) / each)).applyMatrix4(m.matrixWorld));
      });
      parts.forEach((o) => { if (o !== p && o.group.visible) o.meshes.forEach((m) => { if (m.visible && m.material !== ghost) others.push(m); }); });
      let open = 0;
      for (const q of pts) {
        const d = q.sub(eye), far = d.length();
        ray.set(eye, d.normalize());
        ray.far = far - 0.6;
        if (!ray.intersectObjects(others, false).length) open++;
      }
      ray.far = Infinity;
      return open / pts.length;
    }

    // --------------------------------------------------------------- материалы
    const hotColor = new T.Color(0xff7a2f);
    const ghost = new T.MeshStandardMaterial({ color: 0x6a7686, roughness: 0.9, metalness: 0, transparent: true, opacity: 0.1, depthWrite: false });
    const hot = new Map();
    function hotOf(m) {
      if (!hot.has(m)) {
        const c = m.clone();
        if (c.isMeshBasicMaterial) { c.color.copy(hotColor); c.opacity = 0.34; }
        else { c.emissive.copy(hotColor); c.emissiveMap = null; c.emissiveIntensity = c.metalness > 0.5 ? 0.1 : 0.028; }
        hot.set(m, c);
      }
      return hot.get(m);
    }

    function dress() {
      const dim = state.ghost && !!state.selected;
      const covering = REVEAL[state.selected] || [];
      parts.forEach((p) => {
        const on = p.id === state.selected, over = p.id === state.hovered && !on;
        const faded = !on && (dim || covering.includes(p.id));
        p.meshes.forEach((m) => {
          const u = m.userData;
          m.material = on ? hotOf(u.mat) : faded ? ghost : u.mat;
          m.visible = !(faded && (u.flat || u.mat === model.materials.zone));
          m.castShadow = u.cast && !faded;
          m.renderOrder = faded ? 2 : 0;
          on ? m.layers.enable(LAYER_SELECTED) : m.layers.disable(LAYER_SELECTED);
          over ? m.layers.enable(LAYER_HOVERED) : m.layers.disable(LAYER_HOVERED);
        });
      });
      parts.get('cover').group.visible = state.cover || state.selected === 'cover';
      ground.visible = contact.visible = !dim;
    }
    const refresh = (shadows) => { dress(); if (shadows) renderer.shadowMap.needsUpdate = true; invalidate(); };

    // ----------------------------------------------------------------- обводка
    const mask = new T.WebGLRenderTarget(1, 1, { samples: 4, depthBuffer: false });
    const flat = (color, blending) => new T.MeshBasicMaterial({ color, blending, depthTest: false, depthWrite: false, side: T.DoubleSide });
    const maskSelected = flat(0xff0000, T.NoBlending), maskHovered = flat(0x00ff00, T.AdditiveBlending);
    const outline = new T.ShaderMaterial({
      ...OUTLINE,
      uniforms: { tMask: { value: mask.texture }, uPixel: { value: new T.Vector2() }, uColor: { value: new T.Vector3(1, 0.42, 0.12) }, uWidth: { value: 3 } },
      transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
    });
    const overlay = new T.Scene();
    const quad = new T.Mesh(new T.PlaneGeometry(2, 2), outline);
    quad.frustumCulled = false;
    overlay.add(quad);
    const flatCamera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    function render() {
      renderer.setRenderTarget(null);
      renderer.clear();
      camera.layers.set(0);
      renderer.render(scene, camera);
      const hover = state.hovered && state.hovered !== state.selected;
      if (!state.selected && !hover) return;
      const env = scene.environment;
      scene.environment = null;
      renderer.setRenderTarget(mask);
      renderer.clear();
      if (state.selected) { camera.layers.set(LAYER_SELECTED); scene.overrideMaterial = maskSelected; renderer.render(scene, camera); }
      if (hover) { camera.layers.set(LAYER_HOVERED); scene.overrideMaterial = maskHovered; renderer.render(scene, camera); }
      scene.overrideMaterial = null;
      scene.environment = env;
      camera.layers.set(0);
      renderer.setRenderTarget(null);
      renderer.render(overlay, flatCamera);
    }

    function tick(now) {
      frame = 0;
      if (flight) stepFlight(now);
      const moving = controls.update();
      render();
      opt.onFrame && opt.onFrame();
      if (flight || moving) invalidate();
      clearTimeout(settleTimer);
      settleTimer = setTimeout(() => opt.onSettle && opt.onSettle(), 140);
    }
    // Когда страница прокручивается целиком, колесо над моделью листает её, а не масштабирует
    canvas.addEventListener('wheel', (e) => {
      if (opt.wheelZoom && !opt.wheelZoom() && !e.ctrlKey && !e.metaKey) e.stopImmediatePropagation();
    }, { capture: true });
    controls.addEventListener('change', invalidate);
    const gaze = () => camera.position.clone().sub(controls.target).normalize();
    let before = aim;
    controls.addEventListener('end', () => { if (gaze().angleTo(before) > 0.03) aim = gaze(); });
    controls.addEventListener('start', () => {
      before = gaze();
      flight = null;
      if (state.view) { state.view = null; opt.onView && opt.onView(null); }
    });

    // -------------------------------------------------------------- размер окна
    function resize() {
      const w = Math.max(1, host.clientWidth), h = Math.max(1, host.clientHeight);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (w === size.w && h === size.h && dpr === size.dpr) return;
      size = { w, h, dpr };
      opt.onResize && opt.onResize(w, h);
      renderer.setPixelRatio(dpr);
      renderer.setSize(w, h, false);
      mask.setSize(Math.round(w * dpr), Math.round(h * dpr));
      outline.uniforms.uPixel.value.set(1 / (w * dpr), 1 / (h * dpr));
      outline.uniforms.uWidth.value = 2.6 * dpr;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      if (state.view) place(viewGoal(state.view), false);
      invalidate();
    }
    const watch = new ResizeObserver(resize);
    watch.observe(host);

    // ------------------------------------------------------------ выбор детали
    function hit(x, y) {
      ndc.set((x / size.w) * 2 - 1, 1 - (y / size.h) * 2);
      ray.setFromCamera(ndc, camera);
      const list = [];
      parts.forEach((p) => { if (p.group.visible) p.meshes.forEach((m) => m.visible && list.push(m)); });
      const h = ray.intersectObjects(list, false)[0];
      return h || null;
    }
    // Пальцем трудно попасть в мелочь: если под ним голая плата, ищем рядом
    function pick(x, y, radius) {
      const h = hit(x, y);
      const id = h ? h.object.userData.id : null;
      if (!radius || (id && !BASE.has(id))) return id;
      for (const r of [0.5, 1]) for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        const n = hit(x + Math.cos(a) * radius * r, y + Math.sin(a) * radius * r);
        if (n && !BASE.has(n.object.userData.id)) return n.object.userData.id;
      }
      return id;
    }

    let down = null, lastTap = { id: null, t: 0 }, hoverAt = null, hoverRaf = 0;
    const local = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    canvas.addEventListener('pointerdown', (e) => {
      down = down ? { multi: true } : { x: e.clientX, y: e.clientY, id: e.pointerId };
      setHover(null);
    });
    canvas.addEventListener('pointerup', (e) => {
      const d = down; down = null;
      if (!d || d.multi || d.id !== e.pointerId || e.button > 0) return;
      const touch = e.pointerType !== 'mouse';
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > (touch ? 10 : 5)) return;
      const [x, y] = local(e);
      const id = pick(x, y, touch ? 11 : 0);
      const now = performance.now();
      const twice = id && lastTap.id === id && now - lastTap.t < 420;
      lastTap = { id, t: now };
      if (twice) focus(id); else opt.onPick(id);
    });
    canvas.addEventListener('pointercancel', () => { down = null; });
    canvas.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' || e.buttons) return;
      hoverAt = local(e);
      if (!hoverRaf) hoverRaf = requestAnimationFrame(() => { hoverRaf = 0; if (hoverAt) setHover(pick(hoverAt[0], hoverAt[1], 0)); });
    });
    canvas.addEventListener('pointerleave', () => { hoverAt = null; setHover(null); });

    function setHover(id) {
      if (state.hovered === id) return;
      state.hovered = id;
      canvas.style.cursor = id ? 'pointer' : 'grab';
      refresh(false);
      opt.onHover && opt.onHover(id);
    }

    // Поворот и масштаб с клавиатуры и кнопками
    function nudge(dTheta, dPhi, zoom) {
      flight = null;
      if (state.view) { state.view = null; opt.onView && opt.onView(null); }
      const s = new T.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
      s.theta += dTheta;
      s.phi = T.MathUtils.clamp(s.phi + dPhi, 0.001, controls.maxPolarAngle);
      s.radius = T.MathUtils.clamp(s.radius * zoom, controls.minDistance, controls.maxDistance);
      if (dTheta || dPhi) aim = new T.Vector3().setFromSpherical(s).normalize();
      place({ target: controls.target.clone(), back: new T.Vector3().setFromSpherical(s).normalize(), dist: s.radius }, true, 220);
    }
    canvas.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const a = 0.2, move = { ArrowLeft: [-a, 0, 1], ArrowRight: [a, 0, 1], ArrowUp: [0, -a, 1], ArrowDown: [0, a, 1], '+': [0, 0, 0.8], '=': [0, 0, 0.8], '-': [0, 0, 1.25] }[e.key];
      if (!move) return;
      e.preventDefault();
      nudge(...move);
    });

    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); });
    canvas.addEventListener('webglcontextrestored', () => { lightRoom(); refresh(true); });

    // -------------------------------------------------- положение подписей
    const v = new T.Vector3();
    function anchor(id) {
      const p = parts.get(id);
      if (p.anchor) v.copy(p.anchor); else { p.box.getCenter(v); v.y = p.box.max.y; }
      return v.add(p.group.position).add(model.root.position);
    }
    function project(id) {
      const a = anchor(id).project(camera);
      return { x: ((a.x + 1) / 2) * size.w, y: ((1 - a.y) / 2) * size.h, front: a.z < 1 };
    }
    // Где на экране верх выбранной детали: подпись ставим над ней, а не поверх маркировки
    function top(id) {
      const p = parts.get(id);
      if (p.anchor) return project(id);
      const b = boxOf([id]);
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, front = true;
      for (let i = 0; i < 8; i++) {
        v.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).project(camera);
        front = front && v.z < 1;
        const x = ((v.x + 1) / 2) * size.w;
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, ((1 - v.y) / 2) * size.h);
      }
      return { x: (x0 + x1) / 2, y: y0, front };
    }
    // Не закрыта ли точка подписи другой деталью
    function visible(id) {
      const a = anchor(id).clone();
      const far = a.distanceTo(camera.position);
      const s = a.clone().project(camera);
      if (s.z >= 1 || Math.abs(s.x) > 1 || Math.abs(s.y) > 1) return false;
      const h = hit(((s.x + 1) / 2) * size.w, ((1 - s.y) / 2) * size.h);
      return !h || h.object.userData.id === id || h.distance > far - 5;
    }

    resize();
    setView('home', false);
    refresh(true);

    return {
      canvas, parts, renderer, camera, controls, scene, state,
      select(id) { state.selected = parts.has(id) ? id : null; refresh(true); },
      hover: setHover,
      zoom: (k) => nudge(0, 0, k),
      distance: () => camera.position.distanceTo(controls.target),
      focus, setView, project, top, visible, invalidate,
      setGhost(on) { state.ghost = on; refresh(true); },
      setCover(on) { state.cover = on; refresh(true); if (state.view) setView(state.view); },
      setExplode(t) {
        state.explode = t;
        parts.forEach((p) => p.group.position.copy(p.explode).multiplyScalar(t));
        model.root.updateMatrixWorld(true);
        renderer.shadowMap.needsUpdate = true;
        if (state.view) place(viewGoal(state.view), false);
        invalidate();
      },
      setTheme(o) {
        ghost.color.set(o.ghost); ghost.opacity = o.ghostOpacity;
        ground.material.opacity = o.shadow;
        contact.material.opacity = o.contact;
        const c = new T.Color(o.pick);
        outline.uniforms.uColor.value.set(...c.clone().convertLinearToSRGB().toArray());
        invalidate();
      },
    };
  }

  window.SwitchStage = { create, VIEWS };
})();
