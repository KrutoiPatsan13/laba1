/* Геометрия коммутатора ZyXEL ES-2108.

   Единицы — миллиметры, координаты сняты с фотографии вскрытого устройства:
     X — слева направо, если смотреть на лицевую панель;
     D — от лицевой панели к задней стенке;
     h — вверх от верхней стороны основной платы.
   Ноль — центр процессора ADM5120P. В сцене three.js это (X, h, −D).

   Наружу отдаётся window.SwitchModel.build(): группа three.js на каждую деталь
   (имя группы совпадает с id в parts.js) и направление, в котором деталь
   отъезжает в режиме «разобрать». */
(function () {
  'use strict';
  const T = THREE;
  const P = (X, h, D) => new T.Vector3(X, h, -D);

  // ---------------------------------------------------------------- материалы
  function makeMaterials() {
    const std = (color, roughness, metalness, more) =>
      new T.MeshStandardMaterial(Object.assign({ color, roughness, metalness }, more));
    return {
      steel: std(0xc3c7c9, 0.37, 0.92),
      alu: std(0xdcdfe1, 0.33, 0.9),
      aluDark: std(0xa9adb0, 0.42, 0.9),
      tin: std(0xc9ccce, 0.36, 0.88),
      brass: std(0xcaa65a, 0.34, 0.9),
      gold: std(0xe0b64e, 0.3, 0.92),
      copper: std(0xc96f2c, 0.32, 0.92),
      can: std(0xcbbd9f, 0.32, 0.86),
      paint: std(0x3a3b3f, 0.5, 0.25),
      cover: std(0x3f4146, 0.52, 0.25),
      plastic: std(0x17181a, 0.62, 0),
      ribbed: std(0x1d1e20, 0.72, 0),
      sleeve: std(0x15171b, 0.3, 0),
      stripe: std(0xcdb98a, 0.42, 0),
      chip: std(0x25272a, 0.7, 0),
      chipDark: std(0x191a1c, 0.62, 0),
      hole: std(0x060607, 0.95, 0),
      cavity: std(0x101113, 0.85, 0, { side: T.BackSide }),
      pcbSide: std(0x6d7a55, 0.8, 0),
      pcbUnder: std(0x12326a, 0.55, 0),
      psuPcb: std(0xb88b52, 0.72, 0),
      ceramic: std(0xa2744c, 0.6, 0),
      resist: std(0x17181a, 0.55, 0),
      ferriteChip: std(0x3d3a38, 0.65, 0.1),
      ferrite: std(0x2c2a29, 0.72, 0.1),
      yellow: std(0xf0c21c, 0.42, 0),
      amber: std(0xd88b1e, 0.4, 0),
      beige: std(0xe2c88b, 0.55, 0),
      ivory: std(0xece6d6, 0.55, 0),
      white: std(0xf2f1ec, 0.5, 0),
      greySleeve: std(0x6b7078, 0.4, 0),
      brownDisc: std(0xa65327, 0.5, 0),
      tealDisc: std(0x2c7d86, 0.5, 0),
      glass: std(0xd9702a, 0.18, 0),
      red: std(0xd13a28, 0.42, 0),
      black: std(0x1c1d20, 0.45, 0),
      ribbon: std(0x8f9296, 0.55, 0),
      ledGreen: std(0x2fd673, 0.35, 0, { emissive: 0x18a04c, emissiveIntensity: 0.9 }),
      ledRed: std(0x7a2a22, 0.4, 0, { emissive: 0x3a0c08, emissiveIntensity: 0.5 }),
      zone: new T.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
    };
  }

  // Лист в миллиметрах: canvas, по которому рисуют в координатах платы.
  // X0 — левый край, D1 — дальний (верхний) край.
  function sheet(w, d, ppm, X0, D1) {
    const c = document.createElement('canvas');
    c.width = Math.round(w * ppm);
    c.height = Math.round(d * ppm);
    const g = c.getContext('2d');
    const x = (X) => (X - X0) * ppm;
    const y = (D) => (D1 - D) * ppm;
    const s = {
      c, g, ppm, x, y,
      line(pts, width, color, close) {
        g.beginPath();
        pts.forEach((p, i) => (i ? g.lineTo(x(p[0]), y(p[1])) : g.moveTo(x(p[0]), y(p[1]))));
        if (close) g.closePath();
        g.lineWidth = width * ppm; g.strokeStyle = color; g.lineJoin = 'round'; g.lineCap = 'round';
        g.stroke();
      },
      rect(X, D, sx, sd, width, color) {
        g.lineWidth = width * ppm; g.strokeStyle = color; g.lineJoin = 'miter';
        g.strokeRect(x(X - sx / 2), y(D + sd / 2), sx * ppm, sd * ppm);
      },
      fill(X, D, sx, sd, color) {
        g.fillStyle = color;
        g.fillRect(x(X - sx / 2), y(D + sd / 2), sx * ppm, sd * ppm);
      },
      disc(X, D, r, color) {
        g.beginPath(); g.arc(x(X), y(D), r * ppm, 0, Math.PI * 2); g.fillStyle = color; g.fill();
      },
      ring(X, D, r, width, color, a0, a1) {
        g.beginPath(); g.arc(x(X), y(D), r * ppm, a0 || 0, a1 === undefined ? Math.PI * 2 : a1);
        g.lineWidth = width * ppm; g.strokeStyle = color; g.stroke();
      },
      text(str, X, D, size, color, o) {
        o = o || {};
        g.save();
        g.translate(x(X), y(D)); g.rotate((o.rot || 0) * Math.PI / 180);
        if (o.stretch) g.scale(o.stretch, 1);
        g.font = (o.weight || 600) + ' ' + size * ppm + 'px ' + (o.font || 'Arial, Helvetica, sans-serif');
        g.textAlign = o.align || 'center'; g.textBaseline = 'middle'; g.fillStyle = color;
        g.fillText(str, 0, 0);
        g.restore();
      },
    };
    return s;
  }

  // ctx.roundRect есть не во всех браузерах, поэтому свой
  function roundPath(g, x, y, w, h, r) {
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }

  function toTexture(canvas, aniso) {
    const t = new T.CanvasTexture(canvas);
    t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = aniso || 8;
    return t;
  }

  // ------------------------------------------------------------------ сборка
  function build(options) {
    const ppmBoard = (options && options.boardPpm) || 16;
    const aniso = (options && options.anisotropy) || 8;
    const mats = makeMaterials();
    const root = new T.Group();
    const parts = new Map();
    let cur = null;

    // Что нужно подрисовать на плате под установленными и пустыми местами
    const pads = [];   // [X, D, sx, sd, цвет?]
    const boxes = [];  // шелкография вокруг мелочи: [X, D, sx, sd]

    // anchor — где держать подпись; нужен деталям, разбросанным по плате
    function part(id, explode, fn, anchor) {
      cur = { id, buckets: new Map(), group: new T.Group(), explode: P(explode[0], explode[1], explode[2]), anchor: anchor ? P(anchor[0], anchor[1], anchor[2]) : null };
      cur.group.name = id;
      fn();
      cur.buckets.forEach((list, mat) => {
        const mesh = new T.Mesh(list.length > 1 ? T.mergeGeometries(list, false) : list[0], mats[mat]);
        mesh.castShadow = mat !== 'zone';
        mesh.receiveShadow = mat !== 'zone';
        cur.group.add(mesh);
      });
      parts.set(id, cur);
      root.add(cur.group);
    }

    // --- примитивы: всё попадает в текущую деталь
    const ONE = new T.Vector3(1, 1, 1);
    function add(mat, geo, X, h, D, ry, rx, rz) {
      if (geo.index) geo = geo.toNonIndexed();
      for (const k of Object.keys(geo.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') geo.deleteAttribute(k);
      geo.morphAttributes = {};
      geo.clearGroups();
      const q = new T.Quaternion().setFromEuler(new T.Euler(rx || 0, ry || 0, rz || 0, 'YXZ'));
      geo.applyMatrix4(new T.Matrix4().compose(P(X || 0, h || 0, D || 0), q, ONE));
      if (!cur.buckets.has(mat)) cur.buckets.set(mat, []);
      cur.buckets.get(mat).push(geo);
      return geo;
    }
    const box = (mat, X, D, h0, sx, sd, sh, o) => {
      o = o || {};
      return add(mat, o.r ? new T.RoundedBoxGeometry(sx, sh, sd, o.seg || 2, o.r) : new T.BoxGeometry(sx, sh, sd),
        X, h0 + sh / 2, D, o.ry);
    };
    const cyl = (mat, X, D, h0, r, sh, o) => {
      o = o || {};
      return add(mat, new T.CylinderGeometry(o.top === undefined ? r : o.top, r, sh, o.seg || 28), X, h0 + sh / 2, D, o.ry);
    };
    const cylX = (mat, X, h, D, r, len, seg) => add(mat, new T.CylinderGeometry(r, r, len, seg || 24), X, h, D, 0, 0, Math.PI / 2);
    const cylD = (mat, X, h, D, r, len, seg) => add(mat, new T.CylinderGeometry(r, r, len, seg || 24), X, h, D, 0, Math.PI / 2, 0);
    const lathe = (mat, X, D, h0, pts, seg) => {
      // Профиль должен идти снизу вверх, иначе поверхность вывернется наизнанку
      const ring = pts.concat([[0, pts[pts.length - 1][1]], [0, pts[0][1]]]);
      let area = 0;
      ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length]; area += p[0] * q[1] - q[0] * p[1]; });
      const v = pts.map((p) => new T.Vector2(p[0], p[1]));
      return add(mat, new T.LatheGeometry(area < 0 ? v.reverse() : v, seg || 36), X, h0, D);
    };
    const tube = (mat, pts, r, seg, rad) =>
      add(mat, new T.TubeGeometry(new T.CatmullRomCurve3(pts.map((p) => P(p[0], p[1], p[2])), false, 'centripetal'),
        seg || pts.length * 7, r, rad || 9, false));
    // Плоская фигура (X, D), выдавленная вверх
    const slab = (mat, shape, h0, sh, seg) => {
      const g = new T.ExtrudeGeometry(shape, { depth: sh, bevelEnabled: false, curveSegments: seg || 16 });
      return add(mat, g, 0, h0, 0, 0, -Math.PI / 2);
    };
    // Вертикальная фигура (X, h), толщина уходит от D к лицевой стороне
    const wall = (mat, shape, D, th, seg) =>
      add(mat, new T.ExtrudeGeometry(shape, { depth: th, bevelEnabled: false, curveSegments: seg || 16 }), 0, 0, D);
    // Профиль (D, h), вытянутый вдоль X
    const profile = (mat, pts, X0, X1) => {
      const s = new T.Shape(pts.map((p) => new T.Vector2(p[0], p[1])));
      const g = new T.ExtrudeGeometry(s, { depth: X1 - X0, bevelEnabled: false });
      return add(mat, g, X0, 0, 0, Math.PI / 2);   // ось x фигуры → +D, z → +X
    };
    const rectPath = (s, x0, y0, x1, y1) => { s.moveTo(x0, y0); s.lineTo(x1, y0); s.lineTo(x1, y1); s.lineTo(x0, y1); s.closePath(); return s; };
    const roundRect = (s, x0, y0, x1, y1, r) => {
      s.moveTo(x0 + r, y0); s.lineTo(x1 - r, y0); s.absarc(x1 - r, y0 + r, r, -Math.PI / 2, 0, false);
      s.lineTo(x1, y1 - r); s.absarc(x1 - r, y1 - r, r, 0, Math.PI / 2, false);
      s.lineTo(x0 + r, y1); s.absarc(x0 + r, y1 - r, r, Math.PI / 2, Math.PI, false);
      s.lineTo(x0, y0 + r); s.absarc(x0 + r, y0 + r, r, Math.PI, Math.PI * 1.5, false);
      return s;
    };

    // Надпись на горизонтальной поверхности
    function label(X, D, h, sx, sd, draw, o) {
      o = o || {};
      const s = sheet(sx, sd, o.ppm || 26, -sx / 2, sd / 2);
      draw(s);
      const m = new T.MeshStandardMaterial({
        map: toTexture(s.c, aniso), transparent: !o.opaque, roughness: o.rough === undefined ? 0.7 : o.rough, metalness: 0,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      });
      const mesh = new T.Mesh(new T.PlaneGeometry(sx, sd), m);
      mesh.rotation.set(o.vertical ? 0 : -Math.PI / 2, 0, 0);
      if (o.back) mesh.rotation.y = Math.PI;
      if (o.turn) mesh.rotation.z = o.turn;
      mesh.position.copy(P(X, h, D));
      mesh.receiveShadow = true;
      cur.group.add(mesh);
      return mesh;
    }
    // Невидимая площадка: чтобы пустое посадочное место можно было выбрать и обвести
    const zone = (X, D, sx, sd) => box('zone', X, D, 0.02, sx, sd, 0.02);

    // --- выводы «крыло чайки»
    function leadGeo(len, yb, w, t) {
      const s = new T.Shape();
      s.moveTo(-0.15, yb + t / 2); s.lineTo(len * 0.3, yb + t / 2); s.lineTo(len * 0.58, t); s.lineTo(len, t);
      s.lineTo(len, 0); s.lineTo(len * 0.5, 0); s.lineTo(len * 0.22, yb - t / 2); s.lineTo(-0.15, yb - t / 2);
      s.closePath();
      const g = new T.ExtrudeGeometry(s, { depth: w, bevelEnabled: false });
      g.translate(0, 0, -w / 2);
      return g;
    }
    // side: '+X','-X','+D','-D'. edge — расстояние от центра до края корпуса
    function leads(X, D, side, edge, n, pitch, len, yb, w, padLen) {
      const ang = { '+X': 0, '+D': Math.PI / 2, '-X': Math.PI, '-D': -Math.PI / 2 }[side];
      const base = leadGeo(len, yb, w, Math.min(0.2, w * 0.7));
      for (let i = 0; i < n; i++) {
        const o = (i - (n - 1) / 2) * pitch;
        const alongD = side[1] === 'X';
        const sg = side[0] === '+' ? 1 : -1;
        const x = alongD ? X + sg * edge : X + o;
        const d = alongD ? D + o : D + sg * edge;
        add('tin', base.clone(), x, 0.02, d, ang);
        const pl = padLen || len * 0.75;
        const c = edge + len - pl / 2 + 0.25;
        pads.push(alongD ? [X + sg * c, D + o, pl, w * 1.25] : [X + o, D + sg * c, w * 1.25, pl]);
      }
    }
    // Микросхема с выводами по двум сторонам. rows: 'X' — ряды слева и справа, 'D' — спереди и сзади
    function dual(X, D, rows, body, height, n, pitch, len, w, mat) {
      const sx = rows === 'X' ? body[0] : body[1];
      const sd = rows === 'X' ? body[1] : body[0];
      box(mat || 'chip', X, D, 0.12, sx, sd, height, { r: Math.min(0.22, height / 4), seg: 1 });
      const e = body[0] / 2;
      ['+', '-'].forEach((sg) => leads(X, D, sg + rows, e, n, pitch, len, height * 0.45, w));
    }

    // --- чип-компоненты: [длина, ширина, высота, материал]
    const CHIP = {
      r2: [1.0, 0.5, 0.35, 'resist'], r3: [1.6, 0.8, 0.45, 'resist'], c3: [1.6, 0.8, 0.8, 'ceramic'],
      c5: [2.0, 1.25, 1.0, 'ceramic'], r5: [2.0, 1.25, 0.5, 'resist'], c6: [3.2, 1.6, 1.3, 'ceramic'],
      c10: [3.4, 2.4, 1.7, 'ceramic'], f6: [3.2, 1.6, 1.1, 'ferriteChip'], f5: [2.0, 1.25, 0.9, 'ferriteChip'],
      cl: [4.0, 1.8, 1.5, 'ceramic'],
    };
    function smd(type, X, D, dir) {
      const [L, W, H, m] = CHIP[type];
      const t = Math.max(0.24, L * 0.17);
      const place = (mat, o, l, w, h, h0) =>
        dir === 'x' ? box(mat, X + o, D, h0, l, w, h) : box(mat, X, D + o, h0, w, l, h);
      place(m, 0, L - 2 * t, W * 0.97, H * 0.97, 0.03);
      place('tin', -(L - t) / 2, t, W, H, 0.02);
      place('tin', (L - t) / 2, t, W, H, 0.02);
      footprint(L, W, X, D, dir);
    }
    function footprint(L, W, X, D, dir, bare) {
      const p = Math.max(0.55, L * 0.34);
      const o = L / 2 - p / 2 + 0.28;
      const c = bare ? '#c8ccc8' : undefined;
      if (dir === 'x') { pads.push([X - o, D, p, W * 1.08, c], [X + o, D, p, W * 1.08, c]); boxes.push([X, D, L + 1.1, W + 0.55]); }
      else { pads.push([X, D - o, W * 1.08, p, c], [X, D + o, W * 1.08, p, c]); boxes.push([X, D, W + 0.55, L + 1.1]); }
    }
    function array4(X, D, dir) {
      const [sx, sd] = dir === 'x' ? [3.2, 1.6] : [1.6, 3.2];
      box('resist', X, D, 0.05, sx * (dir === 'x' ? 1 : 0.8), sd * (dir === 'x' ? 0.8 : 1), 0.5);
      for (let i = 0; i < 4; i++) for (const s of [-1, 1]) {
        const o = (i - 1.5) * 0.8;
        if (dir === 'x') { box('tin', X + o, D + s * 0.68, 0.03, 0.44, 0.28, 0.5); pads.push([X + o, D + s * 0.95, 0.5, 0.7]); }
        else { box('tin', X + s * 0.68, D + o, 0.03, 0.28, 0.44, 0.5); pads.push([X + s * 0.95, D + o, 0.7, 0.5]); }
      }
      boxes.push([X, D, sx + (dir === 'x' ? 0.6 : 1.2), sd + (dir === 'x' ? 1.2 : 0.6)]);
    }
    function sot23(X, D, four) {
      box('chipDark', X, D, 0.1, 2.9, 1.35, 1.0, { r: 0.12, seg: 1 });
      const L = [[-0.95, 1], [0.95, 1], ...(four ? [[-0.95, -1], [0.95, -1]] : [[0, -1]])];
      L.forEach(([o, s]) => {
        add('tin', leadGeo(0.62, 0.5, 0.42, 0.14), X + o, 0.02, D + s * 0.67, s > 0 ? Math.PI / 2 : -Math.PI / 2);
        pads.push([X + o, D + s * 1.25, 0.8, 0.9]);
      });
      boxes.push([X, D, 3.5, 1.9]);
    }

    // --- выводные детали
    function screw(X, D, h0, r, hh) {
      lathe('tin', X, D, h0, [[0, hh], [r * 0.45, hh * 0.97], [r * 0.78, hh * 0.8], [r * 0.97, hh * 0.42], [r, 0.12], [r, 0]], 28);
      const a = 0.4;
      box('hole', X, D, h0 + hh * 0.72, r * 0.95, r * 0.2, hh * 0.3, { ry: a });
      box('hole', X, D, h0 + hh * 0.72, r * 0.2, r * 0.95, hh * 0.3, { ry: a });
    }
    let capTop = null;
    function ecap(X, D, h0, r, H, o) {
      o = o || {};
      const m = o.sleeve || 'sleeve';
      lathe(m, X, D, h0, [[r * 0.6, 0.02], [r * 0.95, 0.05], [r, 0.4], [r, 1.0], [r * 0.955, 1.35], [r, 1.75], [r, H - 0.6],
        [r * 0.965, H - 0.15], [r * 0.9, H], [r * 0.83, H - 0.1]], 40);
      if (!capTop) {
        const s = sheet(10, 10, 14, -5, 5);
        s.disc(0, 0, 5, '#cfd1d2');
        for (const a of [100, 215, 335]) {
          const t = a * Math.PI / 180;
          s.line([[0, 0], [4.3 * Math.cos(t), 4.3 * Math.sin(t)]], 0.42, '#8d9194');
          s.line([[0.12, 0.1], [4.3 * Math.cos(t) + 0.12, 4.3 * Math.sin(t) + 0.1]], 0.12, '#f4f5f5');
        }
        capTop = new T.MeshStandardMaterial({ map: toTexture(s.c, aniso), roughness: 0.38, metalness: 0.55 });
      }
      const top = new T.Mesh(new T.CircleGeometry(r * 0.86, 36), capTop);
      top.rotation.set(-Math.PI / 2, 0, o.turn || 0);
      top.position.copy(P(X, h0 + H - 0.12, D));
      top.receiveShadow = true;
      cur.group.add(top);
      if (o.stripe !== null) {
        const a = o.stripe === undefined ? 0 : o.stripe;
        const g = new T.CylinderGeometry(r + 0.03, r + 0.03, H - 2.9, 10, 1, true, a - 0.42, 0.84);
        add('stripe', g, X, h0 + 2 + (H - 2.9) / 2, D);
        for (let i = 0; i < 3; i++) {
          const y = h0 + 3 + i * (H - 4) / 3;
          add('sleeve', new T.CylinderGeometry(r + 0.05, r + 0.05, 1.5, 4, 1, true, a - 0.09, 0.18), X, y + 0.8, D);
        }
      }
    }
    function toroid(X, D, R, H, hole, turn) {
      // Чёрная термоусадка с проёмом, внутри — кольцо с медной обмоткой
      lathe('sleeve', X, D, 0, [[R - 1.6, 0.05], [R - 0.3, 0.3], [R, 1.6], [R - 0.05, H - 3], [R - 0.6, H - 1.1], [R - 1.9, H - 0.2],
        [hole + 1.3, H], [hole + 0.3, H - 0.4], [hole, H - 1.3], [hole + 0.1, 1.2]], 44);
      cyl('plastic', X, D, 0.1, hole, 1.0, { seg: 32 });
      const n = 24;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const g = new T.TorusGeometry(2.75, 0.42, 6, 18);
        const rr = hole * 0.94;
        add('copper', g, X + rr * Math.cos(a), H - 4.4, D + rr * Math.sin(a), a);
      }
      const L = hole * 0.92;
      const c = Math.cos(turn), s = Math.sin(turn);
      tube('copper', [[X - L * c, H - 2.4, D - L * s], [X - L * 0.4 * c, H - 1.9, D - L * 0.4 * s], [X + L * 0.4 * c, H - 1.9, D + L * 0.4 * s], [X + L * c, H - 2.4, D + L * s]], 0.5, 16, 8);
    }
    const stadium = (l, w) => {
      const s = new T.Shape(); const r = w / 2, a = l / 2 - r;
      s.moveTo(-a, -r); s.lineTo(a, -r); s.absarc(a, 0, r, -Math.PI / 2, Math.PI / 2, false);
      s.lineTo(-a, r); s.absarc(-a, 0, r, Math.PI / 2, Math.PI * 1.5, false);
      return s;
    };
    function crystal(X, D, dir) {
      const ry = dir === 'x' ? 0 : Math.PI / 2;
      const base = new T.ExtrudeGeometry(stadium(11.2, 4.9), { depth: 0.55, bevelEnabled: false, curveSegments: 14 });
      base.rotateX(-Math.PI / 2); add('can', base, X, 0.15, D, ry);
      const can = new T.ExtrudeGeometry(stadium(9.7, 3.5), { depth: 2.4, bevelEnabled: true, bevelThickness: 0.35, bevelSize: 0.35, bevelSegments: 3, curveSegments: 14 });
      can.rotateX(-Math.PI / 2); add('can', can, X, 1.0, D, ry);
    }

    // =================================================================== плата
    const B = { x0: -129, x1: 51.1, d0: -94, d1: 23.1 };   // края основной платы
    const M = 22;    // насколько поднимается плата в режиме «разобрать»
    const UP = (extra, dx, dd) => [14 + (dx || 0), M + extra, dd || 0];

    // ---- процессор
    part('cpu', UP(34), () => {
      const s = new T.Shape(); const a = 14, c = 1.6, k = 0.5;
      s.moveTo(-a + c, -a); s.lineTo(a - k, -a); s.lineTo(a, -a + k); s.lineTo(a, a - k); s.lineTo(a - k, a);
      s.lineTo(-a + k, a); s.lineTo(-a, a - k); s.lineTo(-a, -a + c); s.closePath();
      const g = new T.ExtrudeGeometry(s, { depth: 2.7, bevelEnabled: true, bevelThickness: 0.35, bevelSize: 0.3, bevelSegments: 1 });
      g.rotateX(-Math.PI / 2); add('chip', g, 0, 0.65, 0);
      for (const side of ['+X', '-X', '+D', '-D']) leads(0, 0, side, 14.2, 52, 0.5, 1.45, 1.7, 0.22, 1.35);
      cyl('chipDark', -11.6, -11.6, 3.68, 0.8, 0.05, { seg: 20 });
      label(0, 0, 3.72, 27, 27, (t) => {
        const ink = '#b9bbba';
        t.ring(-9.55, 5.6, 1.45, 0.34, ink, 0.5, 5.4);
        t.text('i', -9.55, 5.6, 2.4, ink, { weight: 700 });
        t.text('Infineon', 1.5, 5.6, 4.1, ink, { weight: 700, stretch: 1.08 });
        t.text('ADM5120P', 0, 1.0, 3.6, ink, { weight: 700, font: 'Georgia, "Times New Roman", serif' });
        t.text('AB0646', -5.4, -3.3, 1.7, '#8d8f8f', { weight: 600 });
        t.text('HA1Z8320…', -3.4, -6.1, 1.7, '#8d8f8f', { weight: 600 });
      }, { ppm: 30 });
    });

    // ---- оперативная память
    const ram = (id, X, D, ex) => part(id, UP(30, ex), () => {
      dual(X, D, 'X', [10.16, 22.22], 1.05, 27, 0.8, 0.95, 0.32);
      cyl('chipDark', X - 3.7, D - 9.6, 1.14, 0.55, 0.05, { seg: 18 });
      label(X, D, 1.2, 9.6, 21.6, (t) => {
        const ink = '#a9abab';
        t.text('W9812G6GH-75', -1.6, 1.6, 1.75, ink, { rot: -90, weight: 700 });
        t.ring(-1.4, -7.4, 1.35, 0.24, ink);
        t.line([[-2.1, -6.8], [-1.75, -8.0], [-1.4, -7.0], [-1.05, -8.0], [-0.7, -6.8]], 0.24, ink);
        t.fill(1.0, -0.5, 0.75, 7.0, 'rgba(150,152,152,.16)');
        t.fill(3.2, -0.2, 0.75, 9.0, 'rgba(150,152,152,.16)');
      });
    });
    ram('ram1', 27.3, 8.65, 4);
    ram('ram2', 43.2, 3.14, 10);

    // ---- кварцы
    part('y1', UP(26), () => {
      crystal(-24.2, -12.55, 'x');
      box('brass', -24.2, -9.2, 0.03, 4.4, 1.7, 0.2);
      lathe('tin', -24.0, -9.7, 0.1, [[0, 1.0], [0.7, 0.75], [1.0, 0]], 16);
    });
    part('y2', UP(26), () => {
      crystal(-34.7, -47.6, 'd');
      box('brass', -31.3, -48.2, 0.03, 1.5, 3.4, 0.2);
      lathe('tin', -31.7, -48.2, 0.1, [[0, 0.9], [0.6, 0.7], [0.9, 0]], 16);
    });

    // ---- отладочный разъём, перемычка, кнопка, узел сброса
    part('jtag', UP(18), () => {
      zone(-36.1, 19.5, 20.4, 5.1);
      for (let i = 0; i < 8; i++) for (const D of [18.27, 20.81]) {
        const X = -44.92 + i * 2.54;
        if (i === 0 && D < 19) box('tin', X, D, 0.01, 1.7, 1.7, 0.09);
        else cyl('tin', X, D, 0.01, 0.86, 0.09, { seg: 22 });
        lathe('tin', X, D, 0.08, [[0, 0.34], [0.35, 0.26], [0.62, 0]], 14);
      }
      for (const X of [-42.5, -39.8, -37.4, -34.5, -32.3, -29.8, -27.3]) smd('r3', X, 15.45, 'd');
      smd('c5', -47.6, 19.7, 'd'); smd('c5', -24.6, 19.6, 'd');
    });
    part('jp1', UP(24), () => {
      box('plastic', -23.1, 9.5, 0.05, 5.1, 2.5, 2.5, { r: 0.2, seg: 1 });
      for (const X of [-24.37, -21.83]) { box('gold', X, 9.5, 0, 0.62, 0.62, 8.2); }
    });
    part('button', UP(28), () => {
      box('plastic', -59.8, 18.3, 0.1, 6.0, 6.0, 3.0, { r: 0.25, seg: 1 });
      box('tin', -59.8, 18.3, 3.1, 5.9, 5.9, 0.35);
      for (const a of [-1, 1]) for (const b of [-1, 1]) cyl('plastic', -59.8 + a * 2.25, 18.3 + b * 2.25, 3.4, 0.62, 0.3, { seg: 16 });
      cyl('chipDark', -59.8, 18.3, 3.4, 1.75, 1.25, { seg: 28, top: 1.68 });
      for (const X of [-62.1, -57.5]) for (const s of [-1, 1]) { box('tin', X, 18.3 + s * 3.55, 0.03, 0.8, 1.5, 0.3); pads.push([X, 18.3 + s * 3.9, 1.3, 1.8]); }
    });
    part('reset', UP(22), () => {
      smd('r3', -54.2, 18.0, 'x'); smd('c5', -55.0, 15.2, 'd'); sot23(-52.2, 15.0);
      smd('c5', -49.3, 15.3, 'd'); smd('c5', -47.5, 15.3, 'd');
      smd('c5', -57.1, 10.2, 'd'); sot23(-54.1, 10.25, true);
      smd('r3', -50.5, 11.0, 'x'); smd('r3', -50.5, 9.2, 'x'); smd('r3', -56.4, 7.0, 'x');
      cylX('glass', -51.1, 0.8, 7.3, 0.74, 2.0, 18); cylX('tin', -52.45, 0.8, 7.3, 0.78, 0.7, 18); cylX('tin', -49.75, 0.8, 7.3, 0.78, 0.7, 18);
      pads.push([-52.7, 7.3, 1.3, 1.8], [-49.5, 7.3, 1.3, 1.8]); boxes.push([-51.1, 7.3, 4.9, 2.1]);
      smd('r3', -57.1, 4.3, 'd'); smd('r3', -54.75, 4.3, 'd'); smd('c3', -52.6, 4.3, 'd'); smd('r3', -50.5, 4.3, 'd');
    });

    // ---- фильтр питания процессора L45/L46
    part('cpufilter', UP(22), () => {
      smd('f6', -27.8, 1.9, 'd'); smd('f6', -27.8, -2.6, 'd');
      smd('cl', -25.2, 2.4, 'd'); smd('cl', -25.2, -2.9, 'd');
      for (const X of [-23.4, -22.1]) { smd('c3', X, 1.5, 'd'); smd('c3', X, -1.8, 'd'); }
    });
    // ---- резисторы у заднего края процессора
    part('busres', UP(22), () => {
      for (let i = 0; i < 12; i++) smd('r3', 0.1 + i * 1.29, 18.8, 'd');
      array4(-4.4, 19.4, 'x'); array4(-21.9, 5.25, 'd');
      for (const X of [-12.4, -10.8, -9.4]) smd('r3', X, 19.4, 'd');
      smd('r3', -7.1, 18.7, 'd'); smd('r3', -2.0, 18.8, 'd');
      smd('r3', 20.2, -5.7, 'd'); smd('r3', 18.7, -8.0, 'x'); smd('r3', 45.6, 14.9, 'x');
    }, [7.2, 1.2, 18.8]);

    // ---- коммутатор и радиатор
    part('switchchip', UP(20), () => {
      box('chip', -61.8, -26.1, 0.45, 31, 31, 2.6, { r: 0.3, seg: 1 });
      box('pcbUnder', -61.8, -26.1, 0.1, 34, 34, 0.42);
    });
    part('heatsink', UP(62), () => {
      box('alu', -61.8, -26.1, 3.1, 45, 45.6, 1.5);
      for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++)
        box('alu', -61.8 + (i - 4) * 5.02, -26.1 + (j - 4) * 4.0, 4.5, 3.4, 0.9, 16.6);
      for (const X of [-80.6, -43.4]) for (const D of [-45.6, -6.6]) cyl('aluDark', X, D, 4.58, 1.15, 0.06, { seg: 20 });
    });

    // ---- трансформаторы Ethernet
    const mag = (id, X, ex) => part(id, UP(30, ex), () => {
      dual(X, -67.6, 'D', [14.2, 27.9], 5.7, 20, 1.27, 1.6, 0.46, 'chipDark');
      label(X, -67.6, 5.87, 27, 13.6, (t) => {
        const g = t.g, ink = '#c3c5c4';
        g.save(); g.translate(t.c.width / 2, t.c.height / 2); g.rotate(Math.PI); g.translate(-t.c.width / 2, -t.c.height / 2);
        t.text('HN4464CG', 1.6, -3.7, 2.7, ink, { weight: 700 });
        t.text('0722', 5.7, 2.6, 2.7, ink, { weight: 700 });
        t.disc(-9.9, -3.6, 0.55, ink);
        for (const o of [-0.45, 0, 0.45]) t.line([[-5.4 + o, -0.6], [-5.4 + o, 5.2]], 0.14, ink);
        for (const s of [-1, 1]) for (let i = 0; i < 4; i++) t.ring(-5.4 + s * 1.45, 0.1 + i * 1.45, 0.72, 0.24, ink, s > 0 ? 1.9 : -1.25, s > 0 ? 4.4 : 1.25);
        g.restore();
      });
    });
    mag('mag1', -75.95, -4);
    mag('mag2', -39.78, 4);

    part('lineterm', UP(20), () => {
      const D = -51.6;
      [-83.9, -82.6, -81.1, -75.2, -73.9, -72.6, -70.5, -69.2, -67.9, -66.6, -65.3, -64.0, -61.4, -60.1, -58.8, -50.2, -48.9, -47.6]
        .forEach((X, i) => smd(i % 3 === 1 ? 'c3' : 'r3', X, D, 'd'));
      for (const X of [-57.0, -55.6]) { smd('r3', X, D, 'd'); for (const d of [-57.6, -60.4]) smd('r3', X, d, 'd'); }
      smd('c3', -56.3, -54.0, 'x'); smd('c3', -56.3, -55.4, 'x');
      smd('c3', -44.0, -50.6, 'x'); smd('c3', -44.0, -52.5, 'x'); smd('c3', -39.6, -51.4, 'd');
    }, [-69.2, 1.2, -51.6]);

    // ---- логика SOIC-14
    part('logic', UP(26, -6), () => {
      const L = [[-110.96, -56.8], [-102.7, -56.8], [-94.3, -56.8], [-114.75, -73.6], [-106.2, -73.6], [-97.7, -73.6], [-123.0, -66.2]];
      L.forEach(([X, D]) => {
        dual(X, D, 'X', [3.9, 8.65], 1.5, 7, 1.27, 1.05, 0.42);
        cyl('chipDark', X - 1.2, D + 3.5, 1.63, 0.35, 0.03, { seg: 14 });
      });
    }, [-102.7, 2, -56.8]);

    // ---- RS-232
    part('rs232', UP(28, -4), () => {
      dual(-109.2, -45.2, 'X', [5.3, 10.2], 1.8, 14, 0.65, 1.25, 0.3);
      cyl('chipDark', -111.0, -41.0, 1.93, 0.4, 0.03, { seg: 14 });
    });

    // ---- питание платы
    part('ldo', UP(28, -4), () => {
      box('chip', -118.65, 6.75, 0.3, 8.7, 10.2, 4.1, { r: 0.3, seg: 1 });
      box('tin', -123.6, 6.75, 0.02, 2.0, 10.2, 1.3);
      for (let i = 0; i < 5; i++) {
        add('tin', leadGeo(5.1, 2.4, 0.85, 0.42), -114.3, 0.02, 6.75 + (i - 2) * 1.7, 0);
        pads.push([-110.5, 6.75 + (i - 2) * 1.7, 3.4, 1.15]);
      }
      pads.push([-120.4, 6.75, 10.6, 11.2, '#c6cac6']);
      label(-118.65, 6.75, 4.42, 8, 9.4, (t) => t.text('505CM', -0.4, 0.2, 1.7, 'rgba(170,172,172,.55)', { rot: -90, weight: 700 }));
    });
    part('u1', UP(26), () => {
      dual(-91.4, 3.65, 'X', [3.9, 4.9], 1.5, 4, 1.27, 1.05, 0.42);
      cyl('chipDark', -92.7, 5.4, 1.63, 0.35, 0.03, { seg: 14 });
    });
    part('l1', UP(36), () => toroid(-79.2, 5.8, 8.5, 11.4, 4.75, 1.25));
    part('u2', UP(26, 6), () => {
      dual(42.9, -19.75, 'X', [3.9, 4.9], 1.5, 4, 1.27, 1.05, 0.42);
      cyl('chipDark', 41.6, -18.0, 1.63, 0.35, 0.03, { seg: 14 });
    });
    part('l2', UP(36, 8), () => toroid(41.9, -31.7, 9.0, 11.8, 4.95, 1.75));
    part('d1', UP(28, 8), () => {
      box('chip', 48.7, -14.9, 0.25, 3.6, 4.5, 2.1, { r: 0.15, seg: 1 });
      for (const s of [-1, 1]) { box('tin', 48.7, -14.9 + s * 2.65, 0.02, 2.2, 1.1, 1.3); pads.push([48.7, -14.9 + s * 3.4, 3.0, 2.2]); }
      box('stripe', 48.7, -13.35, 2.32, 3.4, 0.55, 0.06);
      boxes.push([48.7, -14.9, 4.2, 9.2]);
    });

    part('caps-in', UP(34, -6), () => {
      ecap(-102.9, -12.6, 0, 5, 14.4, { stripe: 1.5, turn: 0.5 });
      ecap(-100.8, -26.4, 0, 5, 14.4, { stripe: 0.2, turn: 1.4 });
      ecap(-113.0, -30.8, 0, 5, 14.4, { stripe: -0.2, turn: 2.2 });
    }, [-102.9, 14.6, -12.6]);
    part('caps-dc1', UP(34), () => {
      ecap(-93.4, -6.2, 0, 5, 14.6, { stripe: 1.6, turn: 2.9 });
      ecap(-89.6, 16.4, 0, 5, 14.4, { stripe: 1.3, turn: 0.9 });
      ecap(-69.6, 15.9, 0, 5, 13.6, { stripe: 1.7, turn: 1.1 });
    }, [-93.4, 14.8, -6.2]);
    part('caps-18', UP(36, 6), () => {
      ecap(28.0, -14.8, 0, 5, 18.6, { stripe: 0.1, turn: 0.2 });
      ecap(23.5, -24.6, 0, 5, 19.6, { stripe: 0.5, turn: 2.4 });
      ecap(27.2, -34.6, 0, 5, 17.0, { stripe: 0.2, turn: 1.0 });
    }, [23.5, 19.8, -24.6]);
    part('caps-local', UP(34), () => {
      ecap(-121.4, -54.9, 0, 5, 14.4, { stripe: 0.1, turn: 0.7 });
      ecap(-14.9, -66.6, 0, 5, 14.6, { stripe: 0.6, turn: 1.9 });
    }, [-14.9, 14.8, -66.6]);

    // ---- обвязка стабилизатора
    part('pas-power', UP(20, -2), () => {
      smd('c6', -110.2, 15.35, 'x'); smd('c5', -110.5, 13.1, 'x'); smd('c5', -106.2, 13.2, 'x');
      smd('c5', -107.0, 8.0, 'd'); smd('c5', -105.2, 8.0, 'd'); smd('c3', -106.4, 3.1, 'x'); smd('c3', -106.4, 1.6, 'x');
      smd('r3', -105.5, -1.2, 'd'); smd('c6', -102.0, 0.2, 'x');
      for (const X of [-99.2, -97.4, -95.6]) smd('c5', X, 12.1, 'd');
      smd('r3', -100.6, 8.3, 'd'); smd('c6', -98.7, 8.3, 'd'); smd('c5', -96.6, 8.3, 'd');
      smd('r3', -100.6, 4.0, 'd'); smd('c6', -98.0, 3.7, 'd'); smd('r3', -93.2, 8.6, 'x');
      smd('c3', -81.7, 19.6, 'd'); smd('c6', -79.3, 18.9, 'd');
      smd('c6', -117.2, -6.8, 'x'); smd('c6', -117.2, -11.3, 'x'); smd('c5', -126.0, -16.4, 'x');
      // у преобразователя +1,8 В
      smd('c5', 40.1, -13.0, 'x'); smd('c5', 40.1, -15.5, 'x'); smd('r3', 43.7, -13.2, 'x'); smd('c5', 44.2, -15.6, 'x');
      for (const X of [34.2, 35.8, 37.3]) smd('r3', X, -20.3, 'd');
      smd('c5', 40.4, -9.6, 'x'); smd('c6', 45.8, -9.0, 'x'); smd('c3', 49.3, -9.1, 'x');
    }, [-98.7, 1.8, 8.3]);

    // ---- остальная мелочь
    part('passives', UP(16), () => {
      const L = [
        ['c3', -18.5, 11.6, 'x'], ['c3', -19.0, 9.3, 'd'], ['c3', -18.5, 4.7, 'x'], ['c3', -18.5, 2.4, 'x'],
        ['c3', -18.4, -3.3, 'x'], ['c3', -18.4, -5.2, 'x'], ['c3', -18.4, -6.6, 'x'],
        ['c5', -27.3, -16.2, 'x'], ['r5', -23.8, -16.2, 'x'], ['c5', -20.4, -16.2, 'x'], ['c3', -20.6, -17.7, 'x'], ['c3', -23.2, -22.2, 'x'],
        ['c5', -1.2, -25.9, 'x'], ['c3', 2.9, -26.0, 'x'], ['c3', 6.6, -27.0, 'x'], ['c5', 10.9, -25.4, 'x'],
        ['c6', 17.4, 20.3, 'x'], ['c3', 17.4, 18.0, 'x'], ['c5', 35.6, -6.0, 'd'],
        ['c5', -108.8, -37.6, 'x'], ['c5', -106.4, -37.6, 'x'], ['f6', -102.6, -36.9, 'x'], ['c5', -112.2, -38.9, 'x'],
        ['c3', -101.3, -39.6, 'x'], ['c3', -98.9, -39.6, 'x'], ['c3', -101.3, -41.3, 'x'], ['c3', -98.9, -41.3, 'x'],
        ['c3', -100.8, -43.6, 'd'], ['c3', -99.0, -43.6, 'd'], ['c5', -99.7, -46.9, 'x'],
        ['f6', -96.8, -41.6, 'd'], ['c10', -94.0, -41.2, 'd'], ['c10', -94.1, -46.0, 'd'], ['r3', -90.4, -39.9, 'x'],
        ['r3', -94.0, -50.3, 'x'], ['r3', -89.3, -54.5, 'd'], ['r3', -90.6, -75.6, 'd'],
        ['c5', -116.0, -62.6, 'x'], ['r3', -112.9, -62.6, 'x'], ['c5', -110.1, -62.6, 'x'], ['c5', -106.5, -62.6, 'x'],
        ['r3', -103.6, -62.6, 'x'], ['r3', -101.0, -62.7, 'x'], ['r3', -94.6, -65.6, 'd'], ['r3', -112.6, -66.2, 'd'],
        ['c10', -21.7, -61.9, 'x'], ['c10', -21.6, -65.9, 'x'], ['c5', 5.2, -58.0, 'x'], ['c10', 7.4, -60.9, 'x'],
        ['c5', 28.9, -50.3, 'x'], ['c5', 40.8, -44.8, 'x'], ['c5', 11.4, -51.8, 'x'],
        ['r3', -11.4, -57.9, 'd'], ['r3', -10.0, -57.9, 'd'], ['r3', -11.4, -60.4, 'd'], ['r3', -10.0, -60.4, 'd'],
        ['r3', -7.3, -57.9, 'd'], ['r3', -5.6, -57.9, 'd'], ['r3', -7.3, -60.4, 'd'], ['r3', -5.6, -60.4, 'd'],
      ];
      for (const D of [-39.6, -41.7, -43.8, -45.9, -48.2]) { L.push(['c3', -117.9, D, 'x'], ['c3', -115.3, D, 'x']); }
      L.forEach((a) => smd(a[0], a[1], a[2], a[3]));
      sot23(-23.6, -18.9, true);
      array4(-109.2, -65.8, 'x'); array4(-103.4, -65.7, 'x'); array4(-97.4, -65.0, 'x');
    }, [-21.7, 2, -61.9]);

    // ---- разъёмы питания
    part('conn5', UP(26, -8), () => {
      box('ivory', -122.2, -25.2, 0.1, 4.8, 12.4, 5.4, { r: 0.3, seg: 1 });
      box('ivory', -124.3, -25.2, 0.1, 0.7, 12.4, 8.0);
      box('white', -121.9, -25.2, 5.0, 3.6, 11.4, 3.2, { r: 0.25, seg: 1 });
      for (let i = 0; i < 5; i++) box('hole', -121.9, -25.2 + (i - 2) * 2.2, 8.1, 1.7, 1.5, 0.15);
    });
    part('conn2', UP(26, -8), () => {
      box('ivory', -125.6, -8.0, 0.1, 5.2, 7.0, 5.0, { r: 0.3, seg: 1 });
      box('ivory', -127.9, -8.0, 0.1, 0.7, 7.0, 7.4);
      box('white', -125.3, -8.0, 4.6, 3.8, 5.8, 3.0, { r: 0.25, seg: 1 });
      for (const s of [-1, 1]) box('hole', -125.3, -8.0 + s * 1.25, 7.5, 1.7, 1.5, 0.15);
    });

    // ---- пустые посадочные места
    part('spare-phy', UP(12, 4), () => {
      zone(-4.15, -41.6, 25.5, 20.5);
      const bar = (X, D, sx, sd) => box('tin', X, D, 0.01, sx, sd, 0.07);
      for (let i = 0; i < 38; i++) { const X = -4.15 + (i - 18.5) * 0.5; bar(X, -33.25, 0.26, 1.5); bar(X, -49.95, 0.26, 1.5); }
      for (let i = 0; i < 26; i++) { const D = -41.6 + (i - 12.5) * 0.5; bar(-15.3, D, 1.5, 0.26); bar(6.95, D, 1.5, 0.26); }
      zone(-24.9, -44.7, 5.6, 11.4);
      cyl('tin', -25, -42.35, 0.01, 0.6, 0.12, { seg: 18 }); cyl('tin', -25, -47.25, 0.01, 0.6, 0.12, { seg: 18 });
      box('brass', -28.0, -44.9, 0.01, 2.0, 4.6, 0.08);
    }, [-4.15, 0.4, -41.6]);
    part('spare-mag', UP(12, 5), () => {
      zone(19.1, -65.7, 18, 15.6);
      for (let i = 0; i < 12; i++) { const X = 19.05 + (i - 5.5) * 1.27; box('tin', X, -58.65, 0.01, 0.72, 2.1, 0.07); box('tin', X, -72.9, 0.01, 0.72, 1.6, 0.07); }
    });
    part('spare-sfp', UP(12, 8), () => {
      zone(43.3, -61.5, 16.6, 15.9);
      for (let i = 0; i < 10; i++) { box('tin', 42.6 + (i - 4.5) * 0.8, -56.4, 0.01, 0.5, 2.0, 0.07); box('tin', 43.0 + (i - 4.5) * 0.8, -64.4, 0.01, 0.5, 1.8, 0.07); }
      for (const [X, D, r] of [[38.3, -54.3, 0.75], [43.2, -54.3, 0.75], [47.8, -54.3, 0.75], [36, -58.8, 0.75], [36, -64, 0.75], [36, -68.6, 0.7],
        [50.1, -56.3, 0.9], [50.1, -58.8, 0.75], [50.1, -63.9, 0.75], [50.1, -66.4, 0.9], [36.1, -71.3, 0.8], [41.9, -71.3, 0.8], [46.9, -71.3, 0.8]])
        cyl('tin', X, D, 0.01, r, 0.1, { seg: 20 });
      box('tin', 36.0, -61.3, 0.01, 2.0, 2.4, 0.08);
    });
    part('spare-caps', UP(12, -3), () => {
      for (const [X, D] of [[-91.25, -19.7], [-91.25, -33.0], [-64.3, 6.7]]) {
        add('zone', new T.CylinderGeometry(5.1, 5.1, 0.02, 40), X, 0.03, D);
        box('brass', X - 2.5, D, 0.01, 1.7, 1.7, 0.08);
        cyl('tin', X + 2.5, D, 0.01, 0.9, 0.08, { seg: 22 });
      }
    }, [-91.25, 0.4, -19.7]);

    // ---- наклейка
    part('sticker', UP(14), () => {
      box('zone', -2.1, -21.7, 0.02, 37.4, 6.1, 0.04);
      const m = label(-2.1, -21.7, 0.1, 37.4, 6.1, (t) => {
        const g = t.g, r = 1.5 * t.ppm;
        g.beginPath(); roundPath(g, 0, 0, t.c.width, t.c.height, r); g.fillStyle = '#efeeea'; g.fill();
        let x = -17.2, k = 7;
        while (x < 10.4) { k = (k * 73 + 41) % 101; const w = 0.18 + (k % 4) * 0.13; t.fill(x + w / 2, 1.2, w, 2.7, '#2a2b2d'); x += w + 0.2 + (k % 3) * 0.13; }
        const mono = '"Courier New", monospace';
        t.text('0Z0732••••••', -17.3, -1.75, 1.75, '#1d1e20', { align: 'left', font: mono, weight: 700 });
        t.text('81-010-094001B03', 17.6, -1.75, 1.75, '#1d1e20', { align: 'right', font: mono, weight: 700 });
        t.text('006', 14.2, 1.1, 1.75, '#1d1e20', { font: mono, weight: 700 });
      }, { ppm: 26, rough: 0.6 });
      m.rotation.z = 0.004;
    });

    // ---- винты платы
    part('boardscrews', UP(52), () => {
      for (const [X, D] of [[-117.9, 17.8], [-35.4, -38.7], [40.0, 17.7], [-123.8, -74.0], [32.2, -72.0], [-58.5, -78.4]]) {
        cyl('tin', X, D, 0.02, 3.9, 0.35, { seg: 30 });
        screw(X, D, 0.35, 3.45, 2.3);
      }
      screw(-137.2, 12.3, 0.1, 3.0, 2.0);
    }, [40, 2.8, 17.7]);

    // ---------------------------------------------------------------- порты
    const W = 61.8, y0 = 0.1, y1 = 13.5, dF = -101.2, dR = -79.6;
    const rj = (id, X0, ex) => part(id, [14 + ex, M, -34], () => {
      const cx = (i) => X0 + 0.42 + 15.24 * (i + 0.5);
      const s = rectPath(new T.Shape(), X0, y0, X0 + W, y1);
      for (let i = 0; i < 4; i++) {
        const c = cx(i), h = new T.Path();
        h.moveTo(c - 1.9, 1.0); h.lineTo(c + 1.9, 1.0); h.lineTo(c + 1.9, 2.0); h.lineTo(c + 3.1, 2.0); h.lineTo(c + 3.1, 3.4);
        h.lineTo(c + 5.95, 3.4); h.lineTo(c + 5.95, 10.7); h.lineTo(c - 5.95, 10.7); h.lineTo(c - 5.95, 3.4); h.lineTo(c - 3.1, 3.4);
        h.lineTo(c - 3.1, 2.0); h.lineTo(c - 1.9, 2.0); h.closePath();
        s.holes.push(h);
      }
      wall('steel', s, dF + 0.45, 0.45);
      const L = dR - dF;
      box('steel', X0 + W / 2, (dF + dR) / 2, y1 - 0.35, W, L, 0.35);
      box('steel', X0 + 0.17, (dF + dR) / 2, y0, 0.35, L, y1 - y0);
      box('steel', X0 + W - 0.17, (dF + dR) / 2, y0, 0.35, L, y1 - y0);
      box('plastic', X0 + W / 2, dR - 0.4, y0, W - 0.8, 0.8, y1 - y0 - 0.5);
      for (let i = 0; i < 4; i++) {
        const c = cx(i);
        box('cavity', c, dF + 0.45 + 7.5, 0.6, 12.6, 15, 10.6);
        box('plastic', c, dF + 8.2, 0.7, 12.5, 14, 0.4);
        for (let k = 0; k < 8; k++) {
          const g = new T.BoxGeometry(0.42, 0.22, 8.2);
          add('gold', g, c + (k - 3.5) * 1.02, 8.7, dF + 5.6, 0, 0.42);
        }
        if (i) for (const o of [-1.2, 1.2]) box('hole', X0 + 0.42 + 15.24 * i + o, dF + 2.6, y1 - 0.02, 0.45, 5.0, 0.05);
      }
    }, [X0 + W / 2, y1, dF + 2]);
    rj('rj45a', -122.5, -3);
    rj('rj45b', -59.6, 5);

    // ---- консольный порт
    const DB = -148.6, DY = 5.3;
    const dshape = (w, h, r) => {   // D-образный контур: широкая сторона сверху
      const s = new T.Shape(), k = h * 0.176, a = w / 2;
      const p = [[-a, h / 2], [a, h / 2], [a - k, -h / 2], [-a + k, -h / 2]];
      const n = p.length;
      for (let i = 0; i < n; i++) {
        const A = p[(i + n - 1) % n], C = p[i], E = p[(i + 1) % n];
        const v = (U, V) => { const dx = V[0] - U[0], dy = V[1] - U[1], l = Math.hypot(dx, dy); return [dx / l, dy / l]; };
        const u = v(C, A), q = v(C, E);
        const s1 = [DB + C[0] + u[0] * r, DY + C[1] + u[1] * r], s2 = [DB + C[0] + q[0] * r, DY + C[1] + q[1] * r];
        i ? s.lineTo(s1[0], s1[1]) : s.moveTo(s1[0], s1[1]);
        s.quadraticCurveTo(DB + C[0], DY + C[1], s2[0], s2[1]);
      }
      s.closePath();
      return s;
    };
    part('db9', [-30, 8, -44], () => {
      const shell = dshape(18.0, 8.6, 2.2);
      shell.holes.push(dshape(17.0, 7.6, 1.9));
      wall('tin', shell, -95.4, 6.6);
      wall('plastic', dshape(16.9, 7.5, 1.9), -95.4, 6.2);
      const flange = roundRect(new T.Shape(), DB - 15.4, DY - 6.2, DB + 15.4, DY + 6.2, 1.2);
      wall('tin', flange, -93.4, 0.6);
      box('plastic', DB, -89.8, DY - 5, 19, 7, 10, { r: 0.5, seg: 1 });
      for (let i = 0; i < 5; i++) cylD('hole', DB + (i - 2) * 2.76, DY + 1.42, -101.62, 0.62, 0.06, 16);
      for (let i = 0; i < 4; i++) cylD('hole', DB + (i - 1.5) * 2.76, DY - 1.42, -101.62, 0.62, 0.06, 16);
      for (const s of [-1, 1]) {
        add('brass', new T.CylinderGeometry(2.75, 2.75, 5.2, 6), DB + s * 12.5, DY, -97.8, 0, Math.PI / 2, 0);
        cylD('hole', DB + s * 12.5, DY, -100.42, 1.4, 0.06, 18);
      }
    }, [DB, DY + 3.6, -101.8]);
    part('ribbon', [-14, 58, -6], () => {
      const mid = [[-148.6, 5.5, -86], [-148.2, 7.5, -82], [-146.5, 12, -76.5], [-141.6, 16.2, -70], [-136.6, 17.2, -62.4], [-131.6, 16.2, -54.4], [-128.6, 14.2, -47.6], [-126.2, 12.6, -42.6], [-125.2, 9.4, -40.2]];
      const curve = new T.CatmullRomCurve3(mid.map((p) => P(...p)), false, 'centripetal');
      const n = 26;
      for (let k = 0; k < 10; k++) {
        const pts = [];
        for (let i = 0; i <= n; i++) {
          const t = i / n, p = curve.getPoint(t);
          const w = 1 - 0.5 * Math.sin(Math.PI * Math.min(1, t * 1.15)) ;   // у стяжки шлейф сложен
          const a = (Math.PI / 2) * Math.min(1, Math.max(0, (t - 0.1) / 0.8));
          const o = (k - 4.5) * 1.27 * w;
          pts.push(new T.Vector3(p.x + o * Math.cos(a), p.y - Math.abs(k - 4.5) * 0.34 * (1 - w) * 2, p.z - o * Math.sin(a)));
        }
        add('ribbon', new T.TubeGeometry(new T.CatmullRomCurve3(pts), 40, 0.62, 6, false));
      }
      box('plastic', -125.0, -40.1, 0.1, 5.8, 17.4, 8.4, { r: 0.3, seg: 1 });
      box('chipDark', -125.0, -40.1, 8.4, 5.0, 16.6, 1.5, { r: 0.3, seg: 1 });
    }, [-136.6, 17.7, -62.4]);

    // ================================================================ блок питания
    const PS = [-28, 16, 0];
    const PU = (e, dx, dd) => [PS[0] + (dx || 0), PS[1] + e, dd || 0];
    part('psu-board', PS, () => {
      box('psuPcb', -158.5, -13.8, -1.6, 51.6, 83.6, 1.6);
      box('steel', -130.6, 24.9, 0, 11.4, 1.2, 22.5);
      box('steel', -130.6, 22.4, 21.6, 11.4, 5.2, 1.2);
      cylD('tin', -130.9, 14, 23.6, 2.5, 1.8, 20);
      // мелкие детали между крупными
      for (const [X, D, l] of [[-143, -22, 6], [-141.5, -13, 5.5], [-136.5, -29, 6]]) {
        cylX('beige', X, 1.6, D, 1.1, l * 0.62, 14); cylX('tin', X, 1.6, D, 0.3, l + 3, 8);
      }
    }, [-178, 0.5, 14]);
    part('iec', PU(36, -4, 18), () => {
      box('plastic', -151.4, 22.1, -1.0, 26.4, 16.4, 22.5, { r: 0.6, seg: 2 });
      const f = roundRect(new T.Shape(), -166.4, -1.6, -136.4, 23.0, 2.4);
      const hole = () => { const p = new T.Path(); p.moveTo(-163.4, 2.6); p.lineTo(-139.4, 2.6); p.lineTo(-139.4, 14.4); p.lineTo(-144.0, 19); p.lineTo(-158.8, 19); p.lineTo(-163.4, 14.4); p.closePath(); return p; };
      f.holes.push(hole());
      wall('plastic', f, 33.6, 2.2);
      const pin = (X, y) => box('tin', X, 29.2, y - 2, 2.0, 8.2, 4.0);
      pin(-151.4, 13.4); pin(-158.4, 8.2); pin(-144.4, 8.2);
      box('hole', -151.4, 30.45, 2.6, 24, 0.1, 16.4);
      label(-151.4, 21.6, 21.56, 25, 12.6, (t) => {
        t.fill(0, 0, 25, 12.6, '#efede6');
        const ink = '#3a3b3d', L = { align: 'left', weight: 700 };
        t.text('POWER SUPPLY', -11.7, 4.6, 1.5, ink, L);
        t.text('SU15-…33480-…', -11.7, 2.3, 1.5, ink, L);
        t.text('100-240V 50/60HZ 1A', -11.7, 0.1, 1.5, ink, L);
        t.text('DC 3.3V 4.8A', -11.7, -2.1, 1.5, ink, L);
        t.ring(8.4, 2.6, 2.0, 0.25, ink); t.text('SA', 8.6, 2.6, 2.0, ink, { weight: 700 });
      }, { opaque: true, rough: 0.55 });
    });
    part('earth', PU(52, -10, 0), () => {
      // болт на левой стойке, наконечник и жёлто-зелёный провод
      cylX('tin', -184.9, 14, 12.4, 4.2, 1.0, 26);
      cylX('tin', -182.4, 14, 12.4, 3.3, 4.6, 26);
      box('hole', -180.05, 12.4, 13.6, 0.12, 3.8, 0.8); box('hole', -180.05, 12.4, 12.1, 0.12, 0.8, 3.8);
      tube('tin', [[-184.4, 14.6, 15.0], [-183.8, 15.4, 18.0], [-182.6, 16.2, 20.4]], 1.5, 10, 12);
      const s = sheet(8, 4, 16, 0, 4);
      s.fill(4, 2, 8, 4, '#2f9e4f');
      s.g.save(); s.g.translate(0, 0); for (let i = -3; i < 6; i++) { s.g.beginPath(); s.g.moveTo(i * 42, 0); s.g.lineTo(i * 42 + 128, 64); s.g.lineTo(i * 42 + 150, 64); s.g.lineTo(i * 42 + 22, 0); s.g.closePath(); s.g.fillStyle = '#f1d21c'; s.g.fill(); } s.g.restore();
      const tx = toTexture(s.c, aniso);
      const pts = [[-182.6, 16.2, 20.4], [-175.6, 21, 24.4], [-165.8, 25, 27.3], [-154.1, 27, 26.3], [-144.4, 28, 22.2], [-139.4, 27, 16.2], [-139.8, 24, 11.2], [-145.9, 18, 6.9], [-154.6, 9, 4.9], [-156, 1, 4.6]];
      const g = new T.TubeGeometry(new T.CatmullRomCurve3(pts.map((p) => P(...p)), false, 'centripetal'), 90, 1.1, 12, false);
      const mesh = new T.Mesh(g, new T.MeshStandardMaterial({ map: tx, roughness: 0.42 }));
      mesh.castShadow = mesh.receiveShadow = true;
      cur.group.add(mesh);
    }, [-154.1, 28.4, 26.3]);
    part('xcap', PU(30, -8), () => {
      box('yellow', -172.6, 7.9, 0.6, 12.2, 5.8, 15.4, { r: 0.7, seg: 2 });
    });
    part('choke', PU(30), () => {
      box('amber', -162.9, 8.0, 0.8, 6.2, 6.6, 12.6, { r: 1.2, seg: 2 });
      box('ferrite', -157.3, 8.9, 0.3, 4.4, 9.2, 14.4, { r: 0.4, seg: 1 });
      box('ferrite', -162.0, 8.9, 0.3, 9.0, 2.6, 14.4, { r: 0.3, seg: 1 });
    });
    part('beigebox', PU(34, 4), () => {
      box('beige', -146.6, -4.6, 0.6, 14.2, 11.4, 19.4, { r: 0.5, seg: 2 });
    });
    part('hvcap', PU(34), () => ecap(-161.4, -3.4, 0, 6.1, 23, { sleeve: 'greySleeve', stripe: 1.4, turn: 0.3 }));
    part('hvsink', PU(30, -10), () => {
      box('alu', -170.4, -3.5, 0.6, 1.8, 13.8, 23.4, { r: 0.25, seg: 1 });
      box('tin', -170.4, -9.2, -0.4, 0.8, 1.2, 1.4); box('tin', -170.4, 2.2, -0.4, 0.8, 1.2, 1.4);
    });
    part('transformer', PU(40), () => {
      box('ferrite', -152.4, -25.0, 2.0, 28.6, 24.2, 19.4, { r: 0.4, seg: 1 });
      const w = 0.7, X0 = -167.8, X1 = -137.0, D0 = -38.0, D1 = -12.2;
      box('yellow', (X0 + X1) / 2, D0, 3.4, X1 - X0, w, 18.8); box('yellow', (X0 + X1) / 2, D1, 3.4, X1 - X0, w, 18.8);
      box('yellow', X0, (D0 + D1) / 2, 3.4, w, D1 - D0 + w, 18.8); box('yellow', X1, (D0 + D1) / 2, 3.4, w, D1 - D0 + w, 18.8);
      box('yellow', -152.6, -25.2, 3.0, 21.4, 17.4, 19.3, { r: 0.9, seg: 2 });
      box('plastic', -152.4, -25.0, 0.1, 25, 21, 2.0);
    });
    part('secsink', PU(36, 0, -10), () => {
      box('alu', -153.2, -41.0, 0.6, 35.0, 1.9, 22.4, { r: 0.3, seg: 1 });
      box('alu', -136.6, -35.2, 0.6, 1.9, 12.4, 22.4, { r: 0.3, seg: 1 });
      box('white', -150.7, -42.3, 5.2, 11.2, 0.5, 14.6);
      box('tin', -150.7, -43.1, 12.4, 10.0, 1.2, 6.8);
      box('chipDark', -150.7, -44.2, 3.6, 10.0, 3.6, 9.0, { r: 0.25, seg: 1 });
      cylD('tin', -150.7, 16.2, -44.6, 2.9, 2.0, 24); box('hole', -150.7, -45.62, 15.85, 3.6, 0.08, 0.7); box('hole', -150.7, -45.62, 14.4, 0.7, 0.08, 3.6);
      for (const o of [-2.54, 0, 2.54]) box('tin', -150.7 + o, -43.9, 0, 0.9, 0.5, 4);
    }, [-150.7, 23, -41]);
    part('outcaps', PU(38, -4, -16), () => {
      ecap(-175.8, -39.6, 0, 5, 25, { stripe: 1.8, turn: 1.7 });
      ecap(-173.4, -50.2, 0, 4, 14, { stripe: 0, turn: 0.4 });
      ecap(-159.3, -50.2, 0, 4, 14, { stripe: 0, turn: 1.2 });
    }, [-175.8, 25.2, -39.6]);
    part('smallcap', PU(30, 6), () => ecap(-137.6, -2.8, 0, 2.6, 11, { sleeve: 'greySleeve', stripe: 1.5, turn: 0.8 }));
    part('disccaps', PU(30, 6), () => {
      const disc = (mat, X, D, r, a) => {
        const g = new T.SphereGeometry(1, 22, 14); g.scale(r, r, 1.7); add(mat, g, X, r + 1.2, D, a);
        for (const s of [-1, 1]) cyl('tin', X + s * r * 0.55 * Math.cos(a), D + s * r * 0.55 * Math.sin(a), 0, 0.3, 2.6, { seg: 8 });
      };
      disc('brownDisc', -136.9, -15.8, 3.9, 0.15);
      disc('tealDisc', -138.3, -22.6, 3.9, 0.15);
    }, [-136.9, 10.5, -15.8]);

    part('dcwires', [-10, 62, -10], () => {
      const R = 0.92;
      // к разъёму на 2 контакта
      const common = (dx, dh) => [[-131.3 + dx, 16 + dh, -43.3], [-135.1 + dx, 17 + dh, -49.4], [-137.4 + dx, 18 + dh, -55.5], [-139.4 + dx, 18.6 + dh, -62.4], [-140.4 + dx, 18.2 + dh, -68.6], [-144.0 + dx, 15.6 + dh, -74.4], [-150.4 + dx, 12.6 + dh, -73.0]];
      tube('red', [[-125.3, 7.4, -6.75], [-125.4, 11, -8.4], [-125.2, 12, -13.9], [-122.7, 13, -22.2], [-121.9, 14, -29.7], [-124.8, 15.2, -37.6], ...common(0, 1), [-153, 8, -64], [-150.4, 5, -56], [-149.6, 1, -52]], R, 120);
      tube('black', [[-125.3, 7.4, -9.25], [-125.9, 11, -11.4], [-125.6, 11.6, -16.4], [-124.2, 12.2, -23.6], [-123.6, 13, -30.4], [-126.4, 14.4, -38.4], ...common(-1.9, 0.2), [-154.6, 7, -66], [-153.4, 4.6, -57], [-152.4, 1, -52.6]], R, 120);
      // к разъёму на 5 контактов: два красных, два чёрных
      const pin = (i) => -25.2 + (i - 2) * 2.2;
      const five = (mat, i, dx, dh, end) => tube(mat, [[-121.9, 8.0, pin(i)], [-123.2, 11.4, pin(i) - 0.7], [-127.6, 12.6 + dh, -31.6 - i * 0.7], [-132.6, 13.4 + dh, -41.4], ...common(dx, dh).slice(1), [-155 + dx * 0.3, 8.5, -66 + dh], [end, 5, -57], [end, 1, -52.6]], R, 110);
      five('red', 0, 1.8, -0.6, -147.4); five('red', 1, 0.6, -1.6, -145.2);
      five('black', 3, 3.4, -2.0, -154.6); five('black', 4, -3.4, -1.4, -156.8);
      // свободная петля чёрного провода
      tube('black', [[-143.2, 1, -51.4], [-143.6, 7.6, -50.2], [-151.7, 12, -51.8], [-159.6, 13, -57.6], [-161.2, 13, -62.9], [-156.5, 13, -66], [-149.5, 14.2, -65], [-143.6, 16, -67.4], [-142.4, 14.4, -73.4], [-146.6, 10, -78.6]], R, 80);
      // белая стяжка
      const ring = new T.TorusGeometry(1, 0.115, 8, 44); ring.scale(8.4, 5.4, 9.5);
      add('white', ring, -138.8, 17.0, -69.2, 0.1);
      box('white', -130.0, -70.0, 15.4, 3.2, 3.0, 4.4, { r: 0.5, seg: 1, ry: 0.1 });
    }, [-140.4, 20.5, -68.6]);

    // ==================================================================== корпус
    const C = { x0: -187, x1: 54.8, d0: -95, d1: 31.4, y0: -8.6, y1: 28 };
    part('chassis', [0, 0, 0], () => {
      box('steel', (C.x0 + C.x1) / 2, (C.d0 + 1.2 + C.d1) / 2, C.y0 + 0.05, C.x1 - C.x0 - 0.1, C.d1 - C.d0 - 1.2, 1);
      const r = rectPath(new T.Shape(), C.x0, C.y0, C.x1, C.y1);
      const h = new T.Path(); rectPath(h, -165.4, -0.6, -137.4, 22.0); r.holes.push(h);
      wall('steel', r, C.d1, 1);
      box('steel', C.x0 + 0.55, (C.d0 + 1.2 + 2) / 2, C.y0 + 0.1, 1, 0.8 - C.d0, 12.7);
      box('steel', C.x1 - 0.5, (-84 + 27) / 2, C.y0, 1, 111, 13.4);
      box('steel', C.x1 - 1.6, (-84 + 27) / 2, C.y0 + 12.4, 3.2, 111, 1);
      // высокая стойка слева сзади — на ней заземление
      const s = new T.Shape();
      s.moveTo(1.5, C.y0); s.lineTo(C.d1, C.y0); s.lineTo(C.d1, C.y1); s.lineTo(7, C.y1);
      s.absarc(7, C.y1 - 5.5, 5.5, Math.PI / 2, Math.PI, false); s.closePath();
      const g = new T.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false, curveSegments: 10 });
      add('steel', g, C.x0, 0, 0, Math.PI / 2);
      for (const [X, D] of [[-117.9, 17.8], [-35.4, -38.7], [40.0, 17.7], [-123.8, -74.0], [32.2, -72.0], [-58.5, -78.4], [-137.2, 12.3], [-179, -52], [-179, 20]])
        cyl('steel', X, D, C.y0 + 1, 3, 6, { seg: 6 });
      for (const X of [-128.8, -3.8]) { cylD('tin', X, 24, 29.2, 2.7, 2.6, 24); cylD('hole', X, 24, 27.88, 1.4, 0.06, 18); }
    }, [-187, 28, 29]);
    part('frontpanel', [0, 0, -62], () => {
      const X0 = C.x0, X1 = C.x1 + 0.4;
      const face = rectPath(new T.Shape(), X0, C.y0, X1, 26.05);
      const cut = (x0, y0, x1, y1) => { const p = new T.Path(); rectPath(p, x0, y0, x1, y1); face.holes.push(p); };
      cut(-123.1, -0.4, -60.1, 14.0); cut(-60.0 + 0.1, -0.4, 2.8, 14.0);
      face.holes.push(dshape(18.8, 9.4, 2.3));
      for (const s of [-1, 1]) { const p = new T.Path(); p.absarc(DB + s * 12.5, DY, 1.8, 0, Math.PI * 2, false); face.holes.push(p); }
      wall('paint', face, C.d0 + 1, 1);
      // гнутая верхняя кромка
      const arc = [];
      for (let i = 0; i <= 8; i++) { const a = Math.PI - (i / 8) * Math.PI / 2; arc.push([-93 + 2 * Math.cos(a), 26 + 2 * Math.sin(a)]); }
      const inner = [];
      for (let i = 0; i <= 8; i++) { const a = Math.PI / 2 + (i / 8) * Math.PI / 2; inner.push([-93 + Math.cos(a), 26 + Math.sin(a)]); }
      profile('paint', [...arc, [-84, 28], [-84, 27]].concat(inner), X0, X1);
      box('paint', X0 + 0.5, -89.5, C.y0, 1, 11, 35.6); box('paint', X1 - 0.5, -89.5, C.y0, 1, 11, 35.6);
      // светлая полка под крышку: полукруглый вырез под отвёртку и два двойных отверстия
      const lip = new T.Shape();
      lip.moveTo(-168, -84.4); lip.lineTo(52.6, -84.4); lip.lineTo(52.6, -77.5); lip.absarc(50.1, -77.5, 2.5, 0, Math.PI / 2, false);
      lip.lineTo(-53.5, -75); lip.absarc(-58.5, -75, 5, 0, Math.PI, true); lip.lineTo(-168, -75); lip.closePath();
      for (const X of [-127.2, -3.6]) {
        const p = new T.Path(); p.absarc(X, -78.2, 1.9, Math.PI * 1.75, Math.PI * 1.25, false); p.absarc(X, -80.9, 1.75, Math.PI * 0.75, Math.PI * 0.25, false); p.closePath();
        lip.holes.push(p);
      }
      slab('steel', lip, 26.2, 0.9);
      // подписи на лицевой стороне — по руководству, на фото её не видно
      label((X0 + X1) / 2, C.d0 - 0.03, 20.4, X1 - X0, 11, (t) => {
        const ink = '#d9dcde', ox = (X0 + X1) / 2;
        for (let i = 0; i < 8; i++) { const c = (i < 4 ? -122.5 : -59.6) + 0.42 + 15.24 * ((i % 4) + 0.5) - ox; t.text(String(i + 1), c - 2.2, -2.6, 2.9, ink, { weight: 700 }); }
        t.text('CONSOLE', DB - ox, -4.3, 2.3, ink, { weight: 700 });
        ['PWR', 'SYS', 'ALM'].forEach((s, i) => t.text(s, -132.2 - ox, 3.4 - i * 3.4, 1.9, ink, { weight: 700, align: 'right' }));
        t.text('LNK/ACT', 9.6 - ox, -2.6, 1.9, ink, { weight: 700, align: 'left' });
        t.text('ES-2108', 41.5 - ox, 2.4, 3.4, ink, { weight: 700 });
      }, { vertical: true, ppm: 9 });
    }, [-150, 28.2, -90]);
    part('leds', [0, 0, -62], () => {
      const led = (mat, X, y) => { cylD('plastic', X, y, -95.2, 1.25, 0.5, 20); cylD(mat, X, y, -95.45, 0.92, 0.5, 18); };
      led('ledGreen', -130.2, 23.8); led('ledGreen', -130.2, 20.4); led('ledRed', -130.2, 17.0);
      for (let i = 0; i < 8; i++) led('ledGreen', (i < 4 ? -122.5 : -59.6) + 0.42 + 15.24 * ((i % 4) + 0.5) + 1.8, 17.8);
    }, [-130.2, 24.5, -95.6]);
    part('endcap', [-20, 0, -62], () => {
      box('ribbed', -180.3, -93.4, -9.0, 22.6, 15.6, 38.0, { r: 1.2, seg: 2 });
      for (let i = 0; i < 9; i++) {
        const X = -190.0 + i * 2.35;
        box('ribbed', X, -93.4, 28.6, 1.2, 15.0, 1.0, { r: 0.35, seg: 1 });
        box('ribbed', X, -101.1, -8.6, 1.2, 1.0, 37.4, { r: 0.35, seg: 1 });
      }
      const s = new T.Shape(); s.moveTo(-169.4, -101.2); s.quadraticCurveTo(-160, -100.6, -156, -95.4); s.lineTo(-169.4, -95.4); s.closePath();
      slab('ribbed', s, -8.8, 23, 12);
    });
    part('cover', [0, 105, 0], () => {
      const x0 = C.x0 - 1.1, x1 = C.x1 + 1.1, y0 = C.y0, y1 = 29.1, r = 1.6, t = 0.9;
      const s = new T.Shape();
      s.moveTo(x0, y0); s.lineTo(x0, y1 - r); s.absarc(x0 + r, y1 - r, r, Math.PI, Math.PI / 2, true);
      s.lineTo(x1 - r, y1); s.absarc(x1 - r, y1 - r, r, Math.PI / 2, 0, true); s.lineTo(x1, y0);
      s.lineTo(x1 - t, y0); s.lineTo(x1 - t, y1 - t); s.lineTo(x0 + t, y1 - t); s.lineTo(x0 + t, y0); s.closePath();
      const g = new T.ExtrudeGeometry(s, { depth: 116.6, bevelEnabled: false, curveSegments: 6 });
      add('cover', g, 0, 0, 32.6);
      box('cover', (x0 + x1) / 2, 32.2, 22.4, x1 - x0 - 2, 0.9, 6.4);
      for (const X of [-128.8, -3.8]) cylD('tin', X, 25.4, 33.1, 2.6, 1.0, 22);
    }, [-66, 29.2, -25]);

    // ================================================== сама плата — последней:
    // к этому моменту известны все контактные площадки
    part('pcb', UP(0), () => {
      const w = B.x1 - B.x0, d = B.d1 - B.d0, cx = (B.x0 + B.x1) / 2, cd = (B.d0 + B.d1) / 2;
      box('pcbSide', cx, cd, -1.55, w, d, 1.5);
      box('pcbUnder', cx, cd, -1.62, w - 0.02, d - 0.02, 0.08);
      const s = sheet(w, d, ppmBoard, B.x0, B.d1);
      drawBoard(s, B, pads, boxes);
      const m = new T.Mesh(new T.PlaneGeometry(w, d), new T.MeshStandardMaterial({ map: toTexture(s.c, aniso), roughness: 0.56, metalness: 0, envMapIntensity: 0.7 }));
      m.rotation.x = -Math.PI / 2; m.position.copy(P(cx, 0, cd)); m.receiveShadow = true;
      cur.group.add(m);
    }, [-60, 0.4, -10.5]);

    root.position.set(66.5, 0, -35);   // центр устройства — в начале координат
    return { root, parts, materials: mats, bounds: C };
  }

  // ------------------------------------------------------------ рисунок платы
  function drawBoard(s, B, pads, boxes) {
    const g = s.g, W = s.c.width, H = s.c.height;
    const SILK = '#e4e9ec', PAD = '#b9bfc0', TRACE = 'rgba(92,142,206,.34)', VIA = '#a9b8c4';
    let seed = 20070722;
    const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };

    g.fillStyle = '#12326a'; g.fillRect(0, 0, W, H);
    // заливка меди чуть светлее чистого текстолита
    g.fillStyle = 'rgba(9,22,50,.5)';
    for (const [X, D, a, b] of [[-36, -14, 34, 22], [27, 2, 30, 34], [-100, -36, 40, 20], [-72, -56, 70, 9], [6, -54, 40, 10], [-120, -66, 16, 24], [-104, -70, 30, 20]]) {
      g.beginPath(); roundPath(g, s.x(X - a / 2), s.y(D + b / 2), a * s.ppm, b * s.ppm, 3 * s.ppm); g.fill();
    }

    // Дорожки: рисунок условный, направления — по расположению микросхем
    const bus = (a, b, n, mid) => {
      for (let i = 0; i < n; i++) {
        const t = n > 1 ? i / (n - 1) : 0;
        const p = [a[0] + (a[2] - a[0]) * t, a[1] + (a[3] - a[1]) * t], q = [b[0] + (b[2] - b[0]) * t, b[1] + (b[3] - b[1]) * t];
        const horiz = Math.abs(q[0] - p[0]) > Math.abs(q[1] - p[1]) !== !!mid;
        const dx = q[0] - p[0], dy = q[1] - p[1];
        let pts;
        if (horiz) { const k = Math.min(Math.abs(dy), Math.abs(dx)); const x1 = p[0] + Math.sign(dx) * (Math.abs(dx) - k) * (0.3 + 0.4 * t); pts = [p, [x1, p[1]], [x1 + Math.sign(dx) * k, q[1]], q]; }
        else { const k = Math.min(Math.abs(dy), Math.abs(dx)); const y1 = p[1] + Math.sign(dy) * (Math.abs(dy) - k) * (0.3 + 0.4 * t); pts = [p, [p[0], y1], [q[0], y1 + Math.sign(dy) * k], q]; }
        s.line(pts, 0.17, TRACE);
      }
    };
    bus([16.2, 13, 16.2, -10], [20.4, 18.6, 20.4, -1.6], 27);
    bus([33.9, 18.6, 33.9, -1.6], [36.6, 13.4, 36.6, -7.0], 24);
    bus([-12, 16.4, 4, 16.4], [22, 21.4, 32, 21.4], 12, true);
    bus([-12, -16.4, 10, -16.4], [-13, -32, 5, -32], 30);
    bus([-16.4, 11, -16.4, -11], [-39, -6, -39, -34], 26);
    bus([-87.6, -58, -64.2, -58], [-82, -49, -50, -49], 20);
    bus([-51.8, -58, -28, -58], [-68, -49, -42, -49], 20);
    bus([-87.6, -77.4, -64.2, -77.4], [-117, -86, -66, -86], 20);
    bus([-51.8, -77.4, -28, -77.4], [-54, -86, -4, -86], 20);
    bus([-43, 21.8, -27, 21.8], [-12, 21.8, -4, 20.8], 8);
    bus([-113, -52, -92, -52], [-104, -40.5, -104, -49.5], 12);
    bus([-13, -51.4, 5, -51.4], [12, -57, 26, -57], 14);
    bus([26, -60, 26, -70], [37, -57, 37, -66], 9);
    bus([8, -34, 8, -49], [12, -38, 12, -52], 14);

    // Переходные отверстия
    const via = (X, D, r) => { s.disc(X, D, r || 0.32, VIA); s.disc(X, D, (r || 0.32) * 0.42, '#24364f'); };
    const free = (X, D) => !pads.some((p) => Math.abs(p[0] - X) < p[2] / 2 + 0.6 && Math.abs(p[1] - D) < p[3] / 2 + 0.6);
    for (let i = 0; i < 420; i++) { const X = B.x0 + 3 + rnd() * (B.x1 - B.x0 - 6), D = -80 + rnd() * 100; if (free(X, D)) via(X, D, 0.24 + rnd() * 0.1); }
    for (const [X, D, nx, nd] of [[-69.6, -0.2, 3, 3], [-95.7, -25.3, 4, 1], [-95.7, -27.2, 4, 1], [-105.9, -18.4, 2, 2]])
      for (let i = 0; i < nx; i++) for (let j = 0; j < nd; j++) via(X + i * 1.15, D + j * 1.15, 0.36);

    // Пустые посадочные места (на плате ES-2108 их много: под гигабитный порт)
    const bare = (X, D, dir, L, w) => {
      const p = (L || 1.6) * 0.4, o = (L || 1.6) / 2 - p / 2 + 0.2, h = (w || 0.8) * 1.05;
      if (dir === 'x') { s.fill(X - o, D, p, h, PAD); s.fill(X + o, D, p, h, PAD); s.rect(X, D, (L || 1.6) + 0.9, h + 0.5, 0.12, SILK); }
      else { s.fill(X, D - o, h, p, PAD); s.fill(X, D + o, h, p, PAD); s.rect(X, D, h + 0.5, (L || 1.6) + 0.9, 0.12, SILK); }
    };
    for (let i = 0; i < 11; i++) bare(-6.9 + i * 1.27, -28.9, 'd');
    for (let i = 0; i < 20; i++) bare(-14.4 + i * 1.03, -54.2, 'd', 1.9, 0.62);
    for (let i = 0; i < 14; i++) bare(20.9 + i * 0.9, 21.6, 'd', 1.6, 0.5);
    for (let i = 0; i < 12; i++) bare(15.9 + i * 0.76, -51.4, 'd', 1.2, 0.42);
    for (const D of [-40.75, -42.25, -44, -45.9, -47.6, -49.25]) bare(-20.4, D, 'x');
    for (const X of [-18.4, -17.0]) for (const D of [-51.6, -53.9]) bare(X, D, 'd');
    for (const D of [-31.1, -32.6, -33.9, -36.6, -38.2, -40.1, -41.4, -43.3, -44.5, -46.3, -48, -49.8]) bare(11.4, D, 'x');
    for (const D of [-34.7, -37.8, -43.3, -44.5]) bare(14.6, D, 'x');
    for (const X of [13.1, 14.6, 17.2, 18.7, 21.0, 22.4, 24.8, 26.2]) bare(X, -54.7, 'd');
    for (const D of [-54.8, -56.7, -58.5, -60.6, -62.2, -64, -66.7, -69]) bare(32.4, D, 'x');
    for (const X of [31.7, 33.7, 35.6, 37.5]) bare(X, -48.3, 'd');
    for (const X of [39.3, 40.9, 42.5, 44.5, 46.3, 47.9, 49.5]) bare(X, -50.6, 'd');
    for (const [X, D, dir, L, w] of [[28.5, -46, 'x', 3.2, 1.6], [29.8, -52.5, 'x', 3.2, 1.6], [34.7, -51.5, 'x'], [41, -47.5, 'x', 3.2, 1.6], [32.4, -45.3, 'x'], [29.1, -48, 'x'],
      [44.4, -46.2, 'd'], [46.3, -46.2, 'd'], [48, -46.2, 'd'], [47, -43.4, 'x'], [40.8, -42.9, 'x'], [-18.6, -32.2, 'x', 3.4, 1.9], [7.1, -51.6, 'x'], [6.8, -55.7, 'x', 3.0, 1.4], [-1.8, -60.7, 'x', 3.2, 1.5]])
      bare(X, D, dir, L, w);
    // SOIC-14, который не установлен
    for (let i = 0; i < 7; i++) { s.fill(-5.6, -69.5 + (i - 3) * 1.27, 1.7, 0.62, PAD); s.fill(-0.2, -69.5 + (i - 3) * 1.27, 1.7, 0.62, PAD); }
    s.rect(-2.9, -69.5, 3.4, 9, 0.15, SILK);

    // Площадки под установленными деталями
    pads.forEach((p) => s.fill(p[0], p[1], p[2], p[3], p[4] || PAD));
    boxes.forEach((b) => s.rect(b[0], b[1], b[2], b[3], 0.13, SILK));

    // Шелкография
    const L = (pts, close) => s.line(pts, 0.2, SILK, close);
    const t = (str, X, D, size, o) => s.text(str, X, D, size, SILK, o);
    L([[-17.2, 16.75], [16.8, 16.75], [16.8, -17.6], [-17.2, -17.6]], true);
    t('156', -14.2, 17.9, 1.5); t('208', -16.2, -13.6, 1.4); t('52', 13.4, -15.6, 1.4); t('104', 15.3, 13.4, 1.3);
    s.disc(14.7, 14.8, 1.0, '#d6d9d6'); s.disc(-15.1, -15.6, 1.0, '#d6d9d6');
    L([[-46.3, 22.1], [-25.9, 22.1], [-25.9, 16.9], [-46.3, 16.9]], true); s.rect(-44.92, 18.27, 2.5, 2.5, 0.2, SILK);
    t('JP2', -44.1, 15.6, 1.3); t('45-401-000478', -39.4, 6.5, 1.75, { weight: 700 }); t('Made in Taiwan', -39.3, 4.2, 1.6, { weight: 700 });
    t('JP1', -26.9, 9.4, 1.2, { rot: -35 }); L([[-25.8, 10.9], [-25.8, 7.9], [-20.4, 7.9], [-20.4, 10.9]]);
    L([[-33.7, 2.1], [-29.4, 2.1], [-29.4, 5.4], [-23.7, 5.4]]); L([[-33.7, 2.1], [-33.7, -5.9], [-23.7, -5.9], [-23.7, -3.4], [-21.2, -3.4], [-21.2, 3.0]]);
    t('L45', -32.7, 0.5, 1.1, { rot: -90 }); t('C820', -31.7, 0.3, 0.9, { rot: -90 }); t('C822', -30.7, 0.3, 0.9, { rot: -90 });
    t('L46', -32.7, -2.6, 1.1, { rot: -90 }); t('C823', -31.7, -2.8, 0.9, { rot: -90 }); t('C825', -30.7, -2.8, 0.9, { rot: -90 });
    t('Y1', -24.2, -7.4, 1.2);
    L([[-28.1, -17.6], [-28.1, -22.9], [-21.8, -22.9]]);
    L([[-24.2, -26.9], [-7.3, -26.9], [-7.3, -30.2], [-24.2, -30.2]], true);
    L([[-0.5, 22.7], [15, 22.7], [15, 17.5], [-0.5, 17.5]], true);
    t('+1.8V', 17.4, -21.6, 1.35, { rot: 90, weight: 700 });
    // незаполненный QFP-128
    L([[-14, -34.8], [5.6, -34.8], [5.6, -48.4], [-12.6, -48.4], [-14, -47.1]], true); s.ring(-11.8, -46.3, 0.75, 0.2, SILK);
    s.disc(7.1, -33.1, 1.0, '#d6d9d6'); s.disc(-15.1, -49.8, 1.0, '#d6d9d6'); t('102', -14.7, -31.2, 1.3);
    L([[-17.2, -31], [9.4, -31], [9.4, -51.2], [-17.2, -51.2]], true); L([[9.4, -30.4], [22.4, -30.4], [22.4, -49.7], [13, -49.7]]);
    // незаполненный кварц
    g.beginPath(); g.lineWidth = 0.22 * s.ppm; g.strokeStyle = SILK;
    roundPath(g, s.x(-27.5), s.y(-39.2), 5.2 * s.ppm, 11 * s.ppm, 2.6 * s.ppm); g.stroke();
    // незаполненный трансформатор и SFP
    L([[10.3, -60.5], [28, -60.5], [28, -71.7], [10.3, -71.7]], true); s.ring(25.3, -62, 0.6, 0.18, SILK);
    L([[35, -53.6], [51, -53.6]]); L([[35, -53.6], [35, -69.3], [51, -69.3]]); L([[37.3, -57.8], [48.3, -57.8]]); L([[37.3, -65.9], [48.3, -65.9]]);
    // трансформаторы Ethernet, ряд опознавательных рисок
    for (const X of [-75.95, -39.78]) { for (let i = 0; i < 4; i++) L([[X - 11.4 + i * 7.6, -54.4], [X - 11.4 + i * 7.6, -56.6]]); }
    L([[-37.7, -54], [-19.4, -54], [-19.4, -57.5], [-37.7, -57.5]], true); t('VCC1A', -22, -59.7, 1.2);
    // пустые места под электролиты: круг, правая половина заштрихована
    for (const [X, D] of [[-91.25, -19.7], [-91.25, -33.0], [-64.3, 6.7]]) {
      g.save(); g.beginPath(); g.arc(s.x(X), s.y(D), 5.1 * s.ppm, -Math.PI / 2, Math.PI / 2); g.closePath(); g.clip();
      for (let k = -12; k < 12; k++) s.line([[X + k * 0.95, D - 6], [X + k * 0.95 + 8, D + 6]], 0.3, SILK);
      g.restore();
      s.ring(X, D, 5.15, 0.24, SILK); L([[X, D - 5.1], [X, D + 5.1]]); t('+', X - 5.4, D + 4.2, 1.8);
    }
    // контуры установленных электролитов и дросселей
    for (const [X, D] of [[-102.9, -12.6], [-100.8, -26.4], [-113, -30.8], [-93.4, -6.2], [-89.6, 16.4], [-69.6, 15.9], [28, -14.8], [23.5, -24.6], [27.2, -34.6], [-121.4, -54.9], [-14.9, -66.6]]) s.ring(X, D, 5.3, 0.22, SILK);
    s.ring(-79.2, 5.8, 9.0, 0.24, SILK); s.ring(41.9, -31.7, 9.5, 0.24, SILK);
    s.rect(-119.6, 6.75, 13, 11.7, 0.2, SILK);
    L([[-109.8, -33], [-100.4, -33], [-100.4, -38]]); t('L47', -97, -38.2, 1.1);
    // тестовая площадка
    s.ring(-104, 17.7, 1.45, 0.3, '#ccd3d8'); s.disc(-104, 17.7, 0.8, '#ccd3d8'); s.disc(-104, 17.7, 0.35, '#24364f');
    // лёгкая неоднородность маски
    for (let i = 0; i < 2600; i++) { g.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,.018)' : 'rgba(0,0,0,.03)'; g.fillRect(rnd() * W, rnd() * H, 2 + rnd() * 5, 2 + rnd() * 5); }
  }

  window.SwitchModel = { build };
})();
