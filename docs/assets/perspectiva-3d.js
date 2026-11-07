/* Perspectiva 3D.
   Volumen de ejemplo en metros: X longitud (el morro es +X), Y hacia la
   izquierda, Z alto. Cada cara es { pts, color, glow }.
   Sin dependencias: el mismo encuadre puede dibujar otra malla más adelante. */
(function () {
  const app = document.getElementById("p3d-app");
  if (!app) return;

  const KEY = "rm-util-perspectiva-3d";
  const VIEWS = ["alzado", "perfil", "planta", "zaga"];
  const stage = document.getElementById("p3d-stage");
  const side = document.getElementById("p3d-side");
  const mainCap = document.getElementById("p3d-main-cap");
  const cacheNote = document.getElementById("p3d-cache");
  const flushBtn = document.getElementById("p3d-flush");
  const captureBtn = document.getElementById("p3d-capture");
  const resetBtn = document.getElementById("p3d-reset");

  const BODY = [78, 98, 120];
  const CABIN = [58, 76, 98];
  const GLASS = [168, 198, 214];
  const BUMPER = [42, 48, 58];
  const WHEEL = [24, 26, 30];
  const LAMP_F = [236, 232, 214];
  const LAMP_R = [239, 43, 43];

  let mesh = [];
  let verts = null;
  let edges = null;
  let editable = false;
  const exampleMesh = [];
  let sink = exampleMesh;

  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function cross(a, b) {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  }
  function len(a) { return Math.hypot(a[0], a[1], a[2]); }
  function norm(a) {
    const l = len(a) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  }
  function add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
  function mul(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }

  function addFace(pts, color, from, glow) {
    const n = cross(sub(pts[1], pts[0]), sub(pts[2], pts[0]));
    if (len(n) < 1e-8) return;
    if (dot(n, sub(pts[0], from)) < 0) {
      pts = pts.length === 4 ? [pts[0], pts[3], pts[2], pts[1]] : [pts[0], pts[2], pts[1]];
    }
    const face = { pts: pts, color: color, glow: !!glow, object: buildId };
    sink.push(face);
    const obj = catalog[catalog.length - 1];
    if (obj && obj.id === buildId) obj.faces.push(face);
  }

  function addBox(x0, x1, y0, y1, z0, z1, color, glow) {
    const c = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2];
    addFace([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], color, c, glow);
    addFace([[x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1]], color, c, glow);
    addFace([[x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]], color, c, glow);
    addFace([[x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [x0, y0, z0]], color, c, glow);
    addFace([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], color, c, glow);
    addFace([[x0, y1, z0], [x1, y1, z0], [x1, y0, z0], [x0, y0, z0]], color, c, glow);
  }

  function addBoxFaces(x0, x1, y0, y1, z0, z1, colors) {
    const c = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2];
    addFace([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], colors.px, c);
    addFace([[x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1]], colors.nx, c);
    addFace([[x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]], colors.py, c);
    addFace([[x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [x0, y0, z0]], colors.ny, c);
    addFace([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], colors.pz, c);
    addFace([[x0, y1, z0], [x1, y1, z0], [x1, y0, z0], [x0, y0, z0]], colors.nz, c);
  }

  function addWheel(cx, cy, cz, radius, half, segments) {
    const axis = [cx, cy, cz];
    for (let i = 0; i < segments; i++) {
      const a0 = (i / segments) * Math.PI * 2;
      const a1 = ((i + 1) / segments) * Math.PI * 2;
      const p = (a, y) => [cx + Math.cos(a) * radius, y, cz + Math.sin(a) * radius];
      addFace([p(a0, cy - half), p(a1, cy - half), p(a1, cy + half), p(a0, cy + half)], WHEEL, axis);
    }
    for (const y of [cy + half, cy - half]) {
      for (let i = 0; i < segments; i++) {
        const a0 = (i / segments) * Math.PI * 2;
        const a1 = ((i + 1) / segments) * Math.PI * 2;
        const center = [cx, y, cz];
        addFace([
          center,
          [cx + Math.cos(a0) * radius, y, cz + Math.sin(a0) * radius],
          [cx + Math.cos(a1) * radius, y, cz + Math.sin(a1) * radius],
        ], WHEEL, axis);
      }
    }
  }

  const catalog = [];
  let buildId = "";
  function startObject(id, name) {
    catalog.push({ id: id, name: name, faces: [] });
    buildId = id;
  }

  startObject("carroceria", "Carrocería");
  addBox(-1.9, 2.1, -0.64, 0.64, 0.4, 0.82, BODY);
  addBox(-1.72, -0.42, -0.62, 0.62, 0.82, 0.98, BODY);
  startObject("cabina", "Cabina");
  addBoxFaces(-0.4, 0.86, -0.56, 0.56, 0.84, 1.36, {
    px: GLASS, nx: GLASS, py: CABIN, ny: CABIN, pz: CABIN, nz: CABIN,
  });
  startObject("paragolpes-delantero", "Paragolpes delantero");
  addBox(1.98, 2.16, -0.7, 0.7, 0.28, 0.5, BUMPER);
  startObject("paragolpes-trasero", "Paragolpes trasero");
  addBox(-2.16, -1.98, -0.7, 0.7, 0.28, 0.5, BUMPER);
  startObject("faro-delantero-izquierdo", "Faro delantero izquierdo");
  addBox(2.02, 2.14, 0.32, 0.5, 0.56, 0.7, LAMP_F, true);
  startObject("faro-delantero-derecho", "Faro delantero derecho");
  addBox(2.02, 2.14, -0.5, -0.32, 0.56, 0.7, LAMP_F, true);
  startObject("faro-trasero-izquierdo", "Faro trasero izquierdo");
  addBox(-2.14, -2.02, 0.32, 0.5, 0.54, 0.72, LAMP_R, true);
  startObject("faro-trasero-derecho", "Faro trasero derecho");
  addBox(-2.14, -2.02, -0.5, -0.32, 0.54, 0.72, LAMP_R, true);
  for (const x of [1.35, -1.15]) {
    for (const y of [0.76, -0.76]) {
      const eje = x > 0 ? "delantera" : "trasera";
      const lado = y > 0 ? "izquierda" : "derecha";
      startObject("rueda-" + eje + "-" + lado, "Rueda " + eje + " " + lado);
      addWheel(x, y, 0.31, 0.31, 0.1, 14);
    }
  }

  const CUBE_VERTS = [
    [-0.5, -0.5, -0.5], [0.5, -0.5, -0.5], [0.5, 0.5, -0.5], [-0.5, 0.5, -0.5],
    [-0.5, -0.5, 0.5], [0.5, -0.5, 0.5], [0.5, 0.5, 0.5], [-0.5, 0.5, 0.5],
  ];
  const OLD_CUBE = [
    [-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1],
    [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1],
  ];
  const CUBE_FACES = [
    [0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4],
    [3, 7, 6, 2], [0, 4, 7, 3], [1, 2, 6, 5],
  ];
  const CUBE_EDGES = [
    [0, 1], [1, 2], [2, 3], [3, 0],
    [4, 5], [5, 6], [6, 7], [7, 4],
    [0, 4], [1, 5], [2, 6], [3, 7],
  ];

  function cubeCopy(source) {
    return (source || CUBE_VERTS).map((v) => v.slice());
  }

  function validVerts(raw) {
    if (!Array.isArray(raw) || raw.length !== CUBE_VERTS.length) return null;
    const out = [];
    for (let i = 0; i < raw.length; i++) {
      const v = raw[i];
      if (!Array.isArray(v) || v.length !== 3) return null;
      const p = [+v[0], +v[1], +v[2]];
      if (p.some((n) => !Number.isFinite(n) || Math.abs(n) > 40)) return null;
      out.push(p);
    }
    const old = out.every((p, i) => p.every((n, k) => Math.abs(n - OLD_CUBE[i][k]) < 1e-4));
    return old ? null : out;
  }

  let scene = [];
  let selectedId = null;

  function boundsOf(faces) {
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    faces.forEach((face) => face.pts.forEach((p) => {
      for (let i = 0; i < 3; i++) {
        if (p[i] < min[i]) min[i] = p[i];
        if (p[i] > max[i]) max[i] = p[i];
      }
    }));
    if (min[0] === Infinity) return { min: [-0.5, -0.5, -0.5], max: [0.5, 0.5, 0.5] };
    return { min: min, max: max };
  }

  function centerOf(obj) {
    const box = boundsOf(obj.faces);
    return [
      (box.min[0] + box.max[0]) / 2,
      (box.min[1] + box.max[1]) / 2,
      (box.min[2] + box.max[2]) / 2,
    ];
  }

  function selectedObject() {
    for (let i = 0; i < scene.length; i++) if (scene[i].id === selectedId) return scene[i];
    return null;
  }

  function useCube(saved) {
    verts = cubeCopy(saved);
    edges = CUBE_EDGES;
    editable = true;
    mesh = CUBE_FACES.map((idx) => ({
      idx: idx,
      pts: idx.map((i) => verts[i]),
      color: BODY,
      object: "cubo",
    }));
    scene = [{ id: "cubo", name: "Cubo", faces: mesh }];
    selectedId = "cubo";
  }

  function useExample() {
    verts = null;
    edges = null;
    editable = false;
    mesh = exampleMesh;
    scene = catalog;
    selectedId = null;
  }

  const LIGHT = norm([0.35, 0.55, 0.8]);
  const FOV = 0.56;
  const NEAR = 0.08;

  const DEFAULTS = {
    v: 1,
    side: 0.32,
    rows: [1, 1, 1, 1],
    mode: "conica",
    yaw: 0.9,
    pitch: 0.42,
    zoom: 1.12,
    fov: 0.56,
    grid: false,
    unit: "m",
  };

  const UNIT = {
    km: { mul: 0.001, name: "km" },
    m: { mul: 1, name: "m" },
    cm: { mul: 100, name: "cm" },
    mm: { mul: 1000, name: "mm" },
  };

  function blank() {
    return { ...DEFAULTS, rows: DEFAULTS.rows.slice(), shape: "cubo", verts: null, pan: [0, 0, 0] };
  }

  function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }

  function loadState() {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) || "null");
      if (!raw || raw.v !== 1 || !Array.isArray(raw.rows) || raw.rows.length !== 4) return blank();
      return {
        v: 1,
        side: clamp(+raw.side || DEFAULTS.side, 0.18, 0.7),
        rows: raw.rows.map((n) => clamp(+n || 1, 0.25, 4)),
        mode: raw.mode === "isometrica" ? "isometrica" : "conica",
        shape: raw.shape === "ejemplo" ? "ejemplo" : "cubo",
        verts: validVerts(raw.verts),
        yaw: Number.isFinite(+raw.yaw) ? +raw.yaw : DEFAULTS.yaw,
        pitch: Number.isFinite(+raw.pitch) ? +raw.pitch : DEFAULTS.pitch,
        zoom: clamp(+raw.zoom || DEFAULTS.zoom, 0.08, 2.6),
        pan: loadPan(raw.pan),
        fov: clamp(+raw.fov || DEFAULTS.fov, 0.18, 2.4),
        grid: !!raw.grid,
        unit: UNIT[raw.unit] ? raw.unit : "m",
      };
    } catch (e) {
      return blank();
    }
  }

  function loadPan(raw) {
    if (!Array.isArray(raw) || raw.length !== 3) return [0, 0, 0];
    const p = [+raw[0], +raw[1], +raw[2]];
    if (p.some((n) => !Number.isFinite(n) || Math.abs(n) > 80)) return [0, 0, 0];
    return p;
  }

  let state = loadState();

  function saveState() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
  }

  function snapAngles() {
    if (state.mode === "isometrica") {
      state.yaw = Math.PI / 4;
      state.pitch = Math.atan(1 / Math.sqrt(2));
    } else {
      state.yaw = DEFAULTS.yaw;
      state.pitch = DEFAULTS.pitch;
    }
    state.zoom = DEFAULTS.zoom;
    state.fov = DEFAULTS.fov;
  }

  function lookAt(eye, target, upHint) {
    const z = norm(sub(eye, target));
    let x = cross(upHint, z);
    if (len(x) < 1e-6) x = cross([0, 1, 0], z);
    x = norm(x);
    const y = cross(z, x);
    return { eye: eye, x: x, y: y, z: z };
  }

  let frame = null;

  function measureFrame() {
    let n = 0;
    const c = [0, 0, 0];
    const pts = [];
    for (let i = 0; i < mesh.length; i++) {
      const face = mesh[i].pts;
      for (let j = 0; j < face.length; j++) {
        const p = face[j];
        c[0] += p[0];
        c[1] += p[1];
        c[2] += p[2];
        n++;
        pts.push(p);
      }
    }
    const target = n ? [c[0] / n, c[1] / n, c[2] / n] : [0, 0, 0];
    let reach = 0.5;
    let radius = 0.5;
    for (let i = 0; i < pts.length; i++) {
      const d = sub(pts[i], target);
      reach = Math.max(reach, Math.abs(d[0]), Math.abs(d[1]), Math.abs(d[2]));
      radius = Math.max(radius, len(d));
    }
    frame = { target: target, reach: reach, radius: radius };
  }

  function aim() {
    if (!frame) measureFrame();
    return add(frame.target, state.pan || [0, 0, 0]);
  }

  function eyeOf(dist) {
    const cp = Math.cos(state.pitch);
    return add(aim(), [
      dist * cp * Math.cos(state.yaw),
      dist * cp * Math.sin(state.yaw),
      dist * Math.sin(state.pitch),
    ]);
  }

  function cameraUp() {
    const sp = Math.sin(state.pitch);
    const cp = Math.cos(state.pitch);
    const cy = Math.cos(state.yaw);
    const sy = Math.sin(state.yaw);
    return [-sp * cy, -sp * sy, cp];
  }

  function orthoEye(kind, at) {
    const d = 8;
    if (kind === "alzado") return add(at, [d, 0, 0]);
    if (kind === "zaga") return add(at, [-d, 0, 0]);
    if (kind === "perfil") return add(at, [0, d, 0]);
    return add(at, [0, 0, d]);
  }

  function project(p, cam, w, h) {
    const d = sub(p, cam.eye);
    const cx = dot(d, cam.x);
    const cy = dot(d, cam.y);
    const cz = dot(d, cam.z);
    if (cam.persp) {
      const depth = -cz;
      if (depth < NEAR) return null;
      return {
        x: w / 2 + (cx / depth) * cam.focal,
        y: h / 2 - (cy / depth) * cam.focal,
        depth: depth,
      };
    }
    return {
      x: w / 2 + (cx - cam.midX) * cam.scale,
      y: h / 2 - (cy - cam.midY) * cam.scale,
      depth: -cz,
    };
  }

  function toCam(p, cam) {
    const d = sub(p, cam.eye);
    return [dot(d, cam.x), dot(d, cam.y), -dot(d, cam.z)];
  }

  function clipNear(poly) {
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const aIn = a[2] >= NEAR;
      const bIn = b[2] >= NEAR;
      if (aIn && bIn) out.push(b);
      else if (aIn !== bIn) {
        const dz = b[2] - a[2];
        const t = dz === 0 ? 0 : (NEAR - a[2]) / dz;
        out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, NEAR]);
        if (bIn) out.push(b);
      }
    }
    return out;
  }

  function projectCam(p, cam, w, h) {
    if (cam.persp) {
      return {
        x: w / 2 + (p[0] / p[2]) * cam.focal,
        y: h / 2 - (p[1] / p[2]) * cam.focal,
        depth: p[2],
      };
    }
    return {
      x: w / 2 + (p[0] - cam.midX) * cam.scale,
      y: h / 2 - (p[1] - cam.midY) * cam.scale,
      depth: p[2],
    };
  }

  function facePieces(pts) {
    if (pts.length < 3) return [];
    if (pts.length === 3) return [pts];
    const a = cross(sub(pts[1], pts[0]), sub(pts[2], pts[0]));
    const b = cross(sub(pts[2], pts[0]), sub(pts[3], pts[0]));
    const la = len(a);
    const lb = len(b);
    if (la > 1e-8 && lb > 1e-8 && Math.abs(dot(a, b)) / (la * lb) > 0.985) return [pts];
    const parts = [];
    for (let i = 1; i < pts.length - 1; i++) parts.push([pts[0], pts[i], pts[i + 1]]);
    return parts;
  }

  const lastCams = {};
  let freeze = null;
  let hot = null;
  let pinned = null;
  let cell = null;

  function sameSel(a, b) {
    if (!a || !b || !!a.edge !== !!b.edge) return false;
    const la = a.edge ? a.edges : a.indices;
    const lb = b.edge ? b.edges : b.indices;
    if (!la || !lb || la.length !== lb.length) return false;
    for (let i = 0; i < la.length; i++) if (la[i] !== lb[i]) return false;
    return true;
  }

  function marked(sel, edge, id, kind) {
    if (!sel || !!sel.edge !== edge) return false;
    if (kind && sel.kind !== kind) return false;
    const list = edge ? sel.edges : sel.indices;
    return !!(list && list.indexOf(id) !== -1);
  }

  function cameraFor(kind, w, h) {
    const persp = kind === "main" && state.mode === "conica";
    if (freeze && freeze.kind === kind) return freeze.cam;
    const picked = kind === "main" ? null : selectedObject();
    const at = picked ? centerOf(picked) : aim();
    const eye = kind === "main" ? eyeOf(6) : orthoEye(kind, at);
    const up = kind === "planta" ? [0, -1, 0] : kind === "main" ? cameraUp() : [0, 0, 1];
    const cam = lookAt(eye, at, up);
    cam.persp = persp;
    if (!persp) {
      const rel = sub(at, cam.eye);
      cam.midX = dot(rel, cam.x);
      cam.midY = dot(rel, cam.y);
      if (kind === "main") {
        const span = frame.radius * 2;
        cam.scale = Math.min((w * 0.78) / span, (h * 0.72) / span) / state.zoom;
      } else {
        cam.scale = Math.min(w, h) * 0.86 / 2.6;
      }
    } else {
      const lens = clamp(+state.fov || FOV, 0.18, 2.4);
      cam.focal = (Math.min(w, h) * 0.5) / Math.tan(lens / 2);
      const baseFocal = (Math.min(w, h) * 0.5) / Math.tan(FOV / 2);
      const fit = Math.max(Math.min(w, h) * 0.72, 1);
      let dist = (frame.radius * 2 * baseFocal) / fit;
      dist = Math.max(dist * state.zoom, NEAR + 0.2);
      const placed = lookAt(eyeOf(dist), at, cameraUp());
      cam.eye = placed.eye;
      cam.x = placed.x;
      cam.y = placed.y;
      cam.z = placed.z;
    }
    cam.viewW = w;
    cam.viewH = h;
    lastCams[kind] = cam;
    return cam;
  }

  function shade(color, k) {
    return "rgb(" + color.map((c) => Math.round(clamp(c * k, 0, 255))).join(",") + ")";
  }

  function drawGrid(ctx, cam, w, h) {
    ctx.save();
    ctx.strokeStyle = "rgba(255,255,255,.08)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = -3; i <= 3; i++) {
      const lines = [[[i, -3, 0], [i, 3, 0]], [[-3, i, 0], [3, i, 0]]];
      for (let n = 0; n < lines.length; n++) {
        let a = toCam(lines[n][0], cam);
        let b = toCam(lines[n][1], cam);
        if (cam.persp) {
          const aIn = a[2] >= NEAR;
          const bIn = b[2] >= NEAR;
          if (!aIn && !bIn) continue;
          if (aIn !== bIn) {
            const dz = b[2] - a[2];
            const t = dz === 0 ? 0 : (NEAR - a[2]) / dz;
            const hit = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, NEAR];
            if (aIn) b = hit;
            else a = hit;
          }
        }
        const pa = projectCam(a, cam, w, h);
        const pb = projectCam(b, cam, w, h);
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
      }
    }
    ctx.stroke();
    ctx.restore();
  }

  let gridMemo = null;

  function formatLen(meters) {
    const unit = UNIT[state.unit] || UNIT.m;
    return formatNum(meters * unit.mul) + " " + unit.name;
  }

  function formatArea(square) {
    const unit = UNIT[state.unit] || UNIT.m;
    return formatNum(square * unit.mul * unit.mul) + " " + unit.name + "²";
  }

  function modelBounds() {
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    const take = (p) => {
      for (let i = 0; i < 3; i++) {
        if (p[i] < min[i]) min[i] = p[i];
        if (p[i] > max[i]) max[i] = p[i];
      }
    };
    if (editable && verts) verts.forEach(take);
    else mesh.forEach((face) => face.pts.forEach(take));
    if (min[0] === Infinity) return { min: [-1, -1, -1], max: [1, 1, 1] };
    return { min: min, max: max };
  }

  function gridStep() {
    if (state.unit === "km") return 1000;
    if (state.unit === "cm") return 0.1;
    if (state.unit === "mm") return 0.01;
    return 1;
  }

  function formatNum(n) {
    if (!Number.isFinite(n)) return "0";
    const a = Math.abs(n);
    let digits = 2;
    if (a === 0 || a >= 100) digits = 0;
    else if (a >= 10) digits = 1;
    else if (a >= 1) digits = 2;
    else if (a >= 0.01) digits = 3;
    else digits = Math.min(8, Math.ceil(-Math.log10(a)) + 1);
    let text = n.toFixed(digits);
    if (text.indexOf(".") >= 0) text = text.replace(/0+$/, "").replace(/\.$/, "");
    return text.replace(".", ",");
  }

  function viewAxes(kind) {
    if (kind === "perfil") return [0, 2];
    if (kind === "alzado" || kind === "zaga") return [1, 2];
    return [0, 1];
  }

  function ticks(min, max, step) {
    const out = [];
    const i0 = Math.ceil(min / step - 1e-6);
    const i1 = Math.floor(max / step + 1e-6);
    for (let i = i0; i <= i1 && out.length < 420; i++) out.push(i * step);
    return out;
  }

  function strokeProjected(ctx, cam, w, h, a, b, color) {
    let ca = toCam(a, cam);
    let cb = toCam(b, cam);
    if (cam.persp) {
      const aIn = ca[2] >= NEAR;
      const bIn = cb[2] >= NEAR;
      if (!aIn && !bIn) return;
      if (aIn !== bIn) {
        const dz = cb[2] - ca[2];
        const t = dz === 0 ? 0 : (NEAR - ca[2]) / dz;
        const hit = [ca[0] + (cb[0] - ca[0]) * t, ca[1] + (cb[1] - ca[1]) * t, NEAR];
        if (aIn) cb = hit;
        else ca = hit;
      }
    }
    const pa = projectCam(ca, cam, w, h);
    const pb = projectCam(cb, cam, w, h);
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.moveTo(pa.x, pa.y);
    ctx.lineTo(pb.x, pb.y);
    ctx.stroke();
  }

  function gridColor(value, step) {
    if (Math.abs(value) < step * 0.02) return "rgba(232, 196, 120, .9)";
    if (step < 0.5 && Math.abs(value - Math.round(value)) < step * 0.02) return "rgba(232, 214, 150, .82)";
    return "rgba(214, 232, 246, .55)";
  }

  function formatMeters(meters) {
    return formatNum(meters) + " m";
  }

  function formatMeters2(square) {
    return formatNum(square) + " m²";
  }

  function formatGridStep() {
    const unit = UNIT[state.unit] || UNIT.m;
    return formatNum(gridStep() * unit.mul) + " " + unit.name;
  }

  function clipSeg(p, q, poly, sign) {
    let a = p.slice();
    let b = q.slice();
    const eps = 1e-7;
    for (let i = 0; i < poly.length; i++) {
      const c = poly[i];
      const d = poly[(i + 1) % poly.length];
      const side = (pt) => sign * ((d[0] - c[0]) * (pt[1] - c[1]) - (d[1] - c[1]) * (pt[0] - c[0]));
      const ca = side(a);
      const cb = side(b);
      const ain = ca >= -eps;
      const bin = cb >= -eps;
      if (!ain && !bin) return null;
      if (ain && bin) continue;
      const t = Math.abs(ca - cb) < 1e-12 ? 0 : ca / (ca - cb);
      const hit = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      if (ain) b = hit;
      else a = hit;
    }
    return [a, b];
  }

  function gridPoint(q, u, v) {
    const iu = 1 - u;
    const iv = 1 - v;
    return [
      iu * iv * q[0][0] + u * iv * q[1][0] + u * v * q[2][0] + iu * v * q[3][0],
      iu * iv * q[0][1] + u * iv * q[1][1] + u * v * q[2][1] + iu * v * q[3][1],
      iu * iv * q[0][2] + u * iv * q[1][2] + u * v * q[2][2] + iu * v * q[3][2],
    ];
  }

  function faceGrid(q) {
    if (!q || q.length !== 4) return null;
    const step = gridStep();
    const along = (a, b) => clamp(Math.round(len(sub(b, a)) / step) || 1, 1, 36);
    return {
      nu: Math.max(along(q[0], q[1]), along(q[3], q[2])),
      nv: Math.max(along(q[0], q[3]), along(q[1], q[2])),
    };
  }

  function inside(x, y, poly) {
    let n = 0;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      if (!a || !b) return false;
      if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / ((b.y - a.y) || 1e-9) + a.x) n++;
    }
    return n % 2 === 1;
  }

  function drawQuadGrid(ctx, cam, w, h, world, faceId) {
    const spec = faceGrid(world);
    if (!spec) return;
    const corner = [0, 1, 2, 3].map((i) => project(world[i], cam, w, h));
    if (corner.some((p) => !p)) return;
    let area = 0;
    for (let i = 0; i < 4; i++) {
      const a = corner[i];
      const b = corner[(i + 1) % 4];
      area += a.x * b.y - b.x * a.y;
    }
    if (Math.abs(area) < 36) return;
    const step = gridStep();
    const every = Math.max(1, Math.round(1 / step));
    ctx.save();
    ctx.lineWidth = 1;
    const line = (horizontal) => {
      const count = horizontal ? spec.nv : spec.nu;
      const other = horizontal ? spec.nu : spec.nv;
      for (let i = 0; i <= count; i++) {
        ctx.beginPath();
        let started = false;
        for (let j = 0; j <= other; j++) {
          const u = horizontal ? j / other : i / count;
          const v = horizontal ? i / count : j / other;
          const p = project(gridPoint(world, u, v), cam, w, h);
          if (!p) { started = false; continue; }
          if (!started) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
          started = true;
        }
        ctx.strokeStyle = i % every === 0 ? "rgba(232, 196, 120, .95)" : "rgba(214, 232, 246, .8)";
        ctx.stroke();
      }
    };
    line(false);
    line(true);
    if (cell && cell.fi === faceId) {
      const quad = [0, 1, 2, 3].map((k) => {
        const u = (cell.i + (k === 1 || k === 2 ? 1 : 0)) / spec.nu;
        const v = (cell.j + (k >= 2 ? 1 : 0)) / spec.nv;
        return project(gridPoint(world, u, v), cam, w, h);
      });
      if (!quad.some((p) => !p)) {
        ctx.beginPath();
        ctx.moveTo(quad[0].x, quad[0].y);
        for (let k = 1; k < 4; k++) ctx.lineTo(quad[k].x, quad[k].y);
        ctx.closePath();
        ctx.fillStyle = "rgba(255, 214, 120, .42)";
        ctx.fill();
        ctx.strokeStyle = "#ffd27a";
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function hitCell(kind, x, y) {
    const cam = lastCams[kind];
    if (!cam || !state.grid) return null;
    let best = null;
    for (let fi = 0; fi < mesh.length; fi++) {
      const face = mesh[fi];
      if (kind !== "main" && face.object !== selectedId) continue;
      const spec = faceGrid(face.pts);
      if (!spec) continue;
      const outline = face.pts.map((p) => project(p, cam, cam.viewW, cam.viewH));
      if (outline.some((p) => !p) || !inside(x, y, outline)) continue;
      let depth = 0;
      outline.forEach((p) => { depth += p.depth; });
      depth /= outline.length;
      if (best && depth > best.depth) continue;
      for (let i = 0; i < spec.nu; i++) {
        for (let j = 0; j < spec.nv; j++) {
          const quad = [0, 1, 2, 3].map((k) => {
            const u = (i + (k === 1 || k === 2 ? 1 : 0)) / spec.nu;
            const v = (j + (k >= 2 ? 1 : 0)) / spec.nv;
            return project(gridPoint(face.pts, u, v), cam, cam.viewW, cam.viewH);
          });
          if (!quad.some((p) => !p) && inside(x, y, quad)) best = { fi: fi, i: i, j: j, depth: depth, object: face.object };
        }
      }
    }
    return best;
  }

  function drawSheet(ctx, cam, w, h, kind) {
    const box = modelBounds();
    const axes = viewAxes(kind);
    const depthAxis = 3 - axes[0] - axes[1];
    const depth = (box.min[depthAxis] + box.max[depthAxis]) / 2;
    const step = gridStep();
    const pad = Math.max(step, 0.15);
    const u0 = box.min[axes[0]] - pad;
    const u1 = box.max[axes[0]] + pad;
    const v0 = box.min[axes[1]] - pad;
    const v1 = box.max[axes[1]] + pad;
    const at = (u, v) => {
      const p = [0, 0, 0];
      p[axes[0]] = u;
      p[axes[1]] = v;
      p[depthAxis] = depth;
      return p;
    };
    ctx.save();
    ctx.lineWidth = 1;
    ticks(u0, u1, step).forEach((u) => {
      strokeProjected(ctx, cam, w, h, at(u, v0), at(u, v1), gridColor(u, step));
    });
    ticks(v0, v1, step).forEach((v) => {
      strokeProjected(ctx, cam, w, h, at(u0, v), at(u1, v), gridColor(v, step));
    });
    ctx.restore();
  }

  function drawSpaceGrid(ctx, cam, w, h, kind) {
    const obj = selectedObject();
    if (!obj) return;
    const focus = centerOf(obj);
    const axes = viewAxes(kind);
    const depthAxis = 3 - axes[0] - axes[1];
    const box = boundsOf(obj.faces);
    const step = gridStep();
    const halfU = (w / 2) / cam.scale;
    const halfV = (h / 2) / cam.scale;
    const u0 = focus[axes[0]] - halfU;
    const u1 = focus[axes[0]] + halfU;
    const v0 = focus[axes[1]] - halfV;
    const v1 = focus[axes[1]] + halfV;
    const depth = (box.min[depthAxis] + box.max[depthAxis]) / 2;
    const at = (u, v) => {
      const p = [0, 0, 0];
      p[axes[0]] = u;
      p[axes[1]] = v;
      p[depthAxis] = depth;
      return p;
    };
    ctx.save();
    ctx.lineWidth = 1;
    ticks(u0, u1, step).forEach((u) => {
      strokeProjected(ctx, cam, w, h, at(u, v0), at(u, v1), gridColor(u, step));
    });
    ticks(v0, v1, step).forEach((v) => {
      strokeProjected(ctx, cam, w, h, at(u0, v), at(u1, v), gridColor(v, step));
    });
    ctx.restore();
  }

  function drawMeasureLabel(ctx, w, kind) {
    const obj = selectedObject();
    const box = obj ? boundsOf(obj.faces) : modelBounds();
    const axes = viewAxes(kind);
    const du = Math.abs(box.max[axes[0]] - box.min[axes[0]]);
    const dv = Math.abs(box.max[axes[1]] - box.min[axes[1]]);
    const viewName = kind === "main" || kind === "planta" ? "planta" : kind;
    const lines = obj
      ? [obj.name, viewName + " " + formatMeters(du) + " × " + formatMeters(dv), formatMeters2(du * dv), "grilla cada " + formatGridStep()]
      : ["grilla cada " + formatGridStep()];
    ctx.save();
    ctx.font = "600 12px -apple-system, BlinkMacSystemFont, sans-serif";
    ctx.textAlign = "right";
    ctx.textBaseline = "top";
    ctx.lineJoin = "round";
    lines.forEach((line, i) => {
      const y = 8 + i * 15;
      ctx.strokeStyle = "rgba(16,20,26,.82)";
      ctx.lineWidth = 3;
      ctx.strokeText(line, w - 10, y);
      ctx.fillStyle = obj && i === 2 ? "#ffe7a3" : "#e7eef6";
      ctx.fillText(line, w - 10, y);
    });
    ctx.restore();
  }

  function drawGround(ctx, cam, w, h, kind) {
    const span = kind === "perfil" ? [[-2.6, 0, 0], [2.6, 0, 0]] : [[0, -1.4, 0], [0, 1.4, 0]];
    if (kind === "planta") return;
    const a = project(span[0], cam, w, h);
    const b = project(span[1], cam, w, h);
    if (!a || !b) return;
    ctx.save();
    ctx.strokeStyle = "rgba(214,224,234,.35)";
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.restore();
  }

  const VIEW_DIR = {
    alzado: [1, 0, 0],
    zaga: [-1, 0, 0],
    perfil: [0, 1, 0],
    planta: [0, 0, 1],
  };
  const VIEW_NAME = { alzado: "Alzado", zaga: "Zaga", perfil: "Perfil", planta: "Planta" };
  let hinted = null;

  function covered(cam, world) {
    const delta = sub(world, cam.eye);
    const dist = len(delta);
    if (dist < 1e-4) return false;
    const dir = mul(delta, 1 / dist);
    for (let i = 0; i < mesh.length; i++) {
      const pts = mesh[i].pts;
      for (let k = 1; k < pts.length - 1; k++) {
        const t = rayHit(cam.eye, dir, [pts[0], pts[k], pts[k + 1]]);
        if (t != null && t < dist - 0.03) return true;
      }
    }
    return false;
  }

  function buildArrow(cam, w, h, kind) {
    const dir = VIEW_DIR[kind];
    if (!dir || !frame) return null;
    const at = frame.target;
    const reach = frame.radius;
    const tail = add(at, mul(dir, reach * 2.55));
    const tip = add(at, mul(dir, reach * 1.35));
    const pts = [];
    for (let i = 0; i <= 16; i++) {
      const world = add(tail, mul(sub(tip, tail), i / 16));
      pts.push({ p: project(world, cam, w, h), hidden: covered(cam, world) });
    }
    return { pts: pts, kind: kind };
  }

  function drawViewArrow(ctx, arrow, behind) {
    if (!arrow) return;
    const pts = arrow.pts;
    const tail = pts[0];
    const tip = pts[pts.length - 1];
    ctx.save();
    ctx.lineWidth = 2.6;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = behind ? "rgba(120, 156, 176, .4)" : "#9fd4ff";
    ctx.fillStyle = ctx.strokeStyle;
    ctx.beginPath();
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      if (!a.p || !b.p || a.hidden !== behind) continue;
      ctx.moveTo(a.p.x, a.p.y);
      ctx.lineTo(b.p.x, b.p.y);
    }
    ctx.stroke();
    if (tip && tip.p && tip.hidden === behind) {
      const prev = pts[pts.length - 2];
      if (prev && prev.p) {
        const ang = Math.atan2(tip.p.y - prev.p.y, tip.p.x - prev.p.x);
        ctx.beginPath();
        ctx.moveTo(tip.p.x, tip.p.y);
        ctx.lineTo(tip.p.x - Math.cos(ang - 0.42) * 16, tip.p.y - Math.sin(ang - 0.42) * 16);
        ctx.lineTo(tip.p.x - Math.cos(ang + 0.42) * 16, tip.p.y - Math.sin(ang + 0.42) * 16);
        ctx.closePath();
        ctx.fill();
      }
    }
    if (tail && tail.p && tail.hidden === behind) {
      ctx.font = "600 12px -apple-system, BlinkMacSystemFont, sans-serif";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(VIEW_NAME[arrow.kind], tail.p.x + 8, tail.p.y);
    }
    ctx.restore();
  }

  function renderCanvas(canvas, kind) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (w < 2 || h < 2) return;
    const pw = Math.round(w * dpr);
    const ph = Math.round(h * dpr);
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#10141a";
    ctx.fillRect(0, 0, w, h);
    if (kind !== "main" && !selectedObject()) return;
    const cam = cameraFor(kind, w, h);
    const arrow = kind === "main" && hinted ? buildArrow(cam, w, h, hinted) : null;
    if (kind === "main" && !state.grid) drawGrid(ctx, cam, w, h);
    else if (kind !== "main" && !state.grid) drawGround(ctx, cam, w, h, kind);
    if (arrow) drawViewArrow(ctx, arrow, true);

    const drawn = [];
    for (let i = 0; i < mesh.length; i++) {
      const face = mesh[i];
      if (kind !== "main" && face.object !== selectedId) continue;
      const parts = facePieces(face.pts);
      const outlineSrc = face.pts.map((p) => toCam(p, cam));
      const outline = cam.persp ? clipNear(outlineSrc) : outlineSrc;
      const stroke = face.pts.length === 4 && outline.length >= 3
        ? outline.map((p) => projectCam(p, cam, w, h))
        : null;
      for (let t = 0; t < parts.length; t++) {
        const tri = parts[t];
        const raw = cross(sub(tri[1], tri[0]), sub(tri[2], tri[0]));
        if (len(raw) < 1e-8) continue;
        const n = norm(raw);
        const facing = dot(n, sub(cam.eye, tri[0]));
        let poly = tri.map((p) => toCam(p, cam));
        if (cam.persp) poly = clipNear(poly);
        if (poly.length < 3) continue;
        const pts = poly.map((p) => projectCam(p, cam, w, h));
        let depth = 0;
        for (let j = 0; j < pts.length; j++) depth += pts[j].depth;
        const light = face.glow ? 1 : clamp(Math.abs(dot(n, LIGHT)), 0, 1);
        const frontK = face.glow ? 1 : 0.58 + 0.42 * light;
        drawn.push({
          faceId: i,
          pts: pts,
          stroke: stroke,
          world: face.pts,
          normal: n,
          color: face.color,
          depth: depth / pts.length,
          shadeK: facing >= 0 ? frontK : frontK * 0.72,
        });
      }
    }
    drawn.sort((a, b) => b.depth - a.depth);
    const closest = new Map();
    for (let i = 0; i < drawn.length; i++) {
      const prev = closest.get(drawn[i].faceId);
      if (!prev || drawn[i].depth < prev.depth) closest.set(drawn[i].faceId, drawn[i]);
    }
    ctx.strokeStyle = "rgba(214,224,234,.85)";
    ctx.lineWidth = 1.1;
    for (let i = 0; i < drawn.length; i++) {
      const face = drawn[i];
      ctx.beginPath();
      ctx.moveTo(face.pts[0].x, face.pts[0].y);
      for (let j = 1; j < face.pts.length; j++) ctx.lineTo(face.pts[j].x, face.pts[j].y);
      ctx.closePath();
      ctx.fillStyle = shade(face.color, face.shadeK);
      ctx.fill();
      if (face.stroke && closest.get(face.faceId) === face) {
        ctx.beginPath();
        ctx.moveTo(face.stroke[0].x, face.stroke[0].y);
        for (let j = 1; j < face.stroke.length; j++) ctx.lineTo(face.stroke[j].x, face.stroke[j].y);
        ctx.closePath();
        ctx.stroke();
      }
      if (state.grid && face.world && face.world.length === 4 && closest.get(face.faceId) === face) {
        drawQuadGrid(ctx, cam, w, h, face.world, face.faceId);
      }
    }
    if (arrow) drawViewArrow(ctx, arrow, false);
    if (kind === "main") drawSelectBox(ctx, cam, w, h);
    if (editable && kind === "main" && (hot || pinned)) drawHot3d(ctx, cam, w, h);
    if (editable && kind !== "main") drawHandles(ctx, cam, w, h, kind);
    if (state.grid) drawMeasureLabel(ctx, w, kind);
    else if (kind !== "main") drawObjectName(ctx, w);
  }

  function drawObjectName(ctx, w) {
    const obj = selectedObject();
    if (!obj) return;
    ctx.save();
    ctx.font = "600 12px -apple-system, BlinkMacSystemFont, sans-serif";
    ctx.textAlign = "right";
    ctx.textBaseline = "top";
    ctx.lineWidth = 3;
    ctx.strokeStyle = "rgba(16,20,26,.82)";
    ctx.strokeText(obj.name, w - 10, 8);
    ctx.fillStyle = "#e7eef6";
    ctx.fillText(obj.name, w - 10, 8);
    ctx.restore();
  }

  function drawSelectBox(ctx, cam, w, h) {
    const obj = selectedObject();
    if (!obj) return;
    const box = boundsOf(obj.faces);
    const mn = box.min;
    const mx = box.max;
    const corners = [
      [mn[0], mn[1], mn[2]], [mx[0], mn[1], mn[2]], [mx[0], mx[1], mn[2]], [mn[0], mx[1], mn[2]],
      [mn[0], mn[1], mx[2]], [mx[0], mn[1], mx[2]], [mx[0], mx[1], mx[2]], [mn[0], mx[1], mx[2]],
    ].map((p) => project(p, cam, w, h));
    const links = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
    ctx.save();
    ctx.strokeStyle = "#ffd27a";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    links.forEach((e) => {
      const a = corners[e[0]];
      const b = corners[e[1]];
      if (!a || !b) return;
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
    });
    ctx.stroke();
    ctx.restore();
  }

  function rayFrom(cam, x, y) {
    if (cam.persp) {
      const cx = (x - cam.viewW / 2) / cam.focal;
      const cy = -(y - cam.viewH / 2) / cam.focal;
      return { origin: cam.eye.slice(), dir: norm(add(add(mul(cam.x, cx), mul(cam.y, cy)), mul(cam.z, -1))) };
    }
    const cx = (x - cam.viewW / 2) / cam.scale + cam.midX;
    const cy = -(y - cam.viewH / 2) / cam.scale + cam.midY;
    return {
      origin: add(cam.eye, add(mul(cam.x, cx), mul(cam.y, cy))),
      dir: mul(cam.z, -1),
    };
  }

  function rayHit(origin, dir, tri) {
    const eps = 1e-8;
    const ab = sub(tri[1], tri[0]);
    const ac = sub(tri[2], tri[0]);
    const pvec = cross(dir, ac);
    const det = dot(ab, pvec);
    if (Math.abs(det) < eps) return null;
    const inv = 1 / det;
    const tvec = sub(origin, tri[0]);
    const u = dot(tvec, pvec) * inv;
    if (u < 0 || u > 1) return null;
    const qvec = cross(tvec, ab);
    const v = dot(dir, qvec) * inv;
    if (v < 0 || u + v > 1) return null;
    const t = dot(ac, qvec) * inv;
    return t > 1e-4 ? t : null;
  }

  function pickObject(x, y) {
    const cam = lastCams.main;
    if (!cam) return null;
    const ray = rayFrom(cam, x, y);
    let best = Infinity;
    let hit = null;
    for (let i = 0; i < scene.length; i++) {
      const obj = scene[i];
      for (let f = 0; f < obj.faces.length; f++) {
        const pts = obj.faces[f].pts;
        for (let k = 1; k < pts.length - 1; k++) {
          const t = rayHit(ray.origin, ray.dir, [pts[0], pts[k], pts[k + 1]]);
          if (t != null && t < best) {
            best = t;
            hit = obj;
          }
        }
      }
    }
    return hit;
  }

  function drawMark(ctx, cam, w, h, sel) {
    if (!sel) return;
    const proj = verts.map((v) => project(v, cam, w, h));
    ctx.strokeStyle = "#ff5c5c";
    ctx.fillStyle = "#ff5c5c";
    if (sel.edge) {
      ctx.lineWidth = 3.2;
      for (let n = 0; n < sel.edges.length; n++) {
        const e = edges[sel.edges[n]];
        const a = proj[e[0]];
        const b = proj[e[1]];
        if (!a || !b) continue;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      return;
    }
    for (let n = 0; n < sel.indices.length; n++) {
      const p = proj[sel.indices[n]];
      if (!p) continue;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 6.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawHot3d(ctx, cam, w, h) {
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    drawMark(ctx, cam, w, h, pinned);
    if (!sameSel(hot, pinned)) drawMark(ctx, cam, w, h, hot);
    ctx.restore();
  }

  function drawHandles(ctx, cam, w, h, kind) {
    const proj = verts.map((v) => project(v, cam, w, h));
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    for (let e = 0; e < edges.length; e++) {
      const a = proj[edges[e][0]];
      const b = proj[edges[e][1]];
      if (!a || !b) continue;
      const on = marked(hot, true, e, kind) || marked(pinned, true, e);
      ctx.strokeStyle = on ? "#ff5c5c" : "rgba(244,244,245,.92)";
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    for (let i = 0; i < proj.length; i++) {
      const p = proj[i];
      if (!p) continue;
      const on = marked(hot, false, i, kind) || marked(pinned, false, i);
      ctx.beginPath();
      ctx.arc(p.x, p.y, on ? 7 : 5, 0, Math.PI * 2);
      ctx.fillStyle = on ? "#ff5c5c" : "#f4f4f5";
      ctx.fill();
    }
  }

  function distToSeg(px, py, ax, ay, bx, by) {
    const dx = bx - ax;
    const dy = by - ay;
    const l2 = dx * dx + dy * dy || 1;
    const t = clamp(((px - ax) * dx + (py - ay) * dy) / l2, 0, 1);
    return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
  }

  function screenDelta(cam, dx, dy) {
    const dcx = dx / cam.scale;
    const dcy = -dy / cam.scale;
    return [
      cam.x[0] * dcx + cam.y[0] * dcy,
      cam.x[1] * dcx + cam.y[1] * dcy,
      cam.x[2] * dcx + cam.y[2] * dcy,
    ];
  }

  function hitPick(kind, x, y) {
    const cam = lastCams[kind];
    if (!cam || !editable) return null;
    const proj = verts.map((v) => project(v, cam, cam.viewW, cam.viewH));
    const reach = 16;
    let nearest = Infinity;
    for (let i = 0; i < proj.length; i++) {
      const p = proj[i];
      if (!p) continue;
      nearest = Math.min(nearest, Math.hypot(p.x - x, p.y - y));
    }
    if (nearest <= reach) {
      const indices = [];
      for (let i = 0; i < proj.length; i++) {
        const p = proj[i];
        if (p && Math.hypot(p.x - x, p.y - y) <= nearest + 4) indices.push(i);
      }
      return { kind: kind, edge: false, indices: indices };
    }
    let best = Infinity;
    const candidates = [];
    for (let e = 0; e < edges.length; e++) {
      const a = proj[edges[e][0]];
      const b = proj[edges[e][1]];
      if (!a || !b || Math.hypot(a.x - b.x, a.y - b.y) < 3) continue;
      const d = distToSeg(x, y, a.x, a.y, b.x, b.y);
      if (d < best) best = d;
      candidates.push([e, d]);
    }
    if (best > 12) return null;
    const picked = candidates.filter((item) => item[1] <= best + 4).map((item) => item[0]);
    const indices = [];
    picked.forEach((e) => {
      edges[e].forEach((i) => { if (indices.indexOf(i) === -1) indices.push(i); });
    });
    return { kind: kind, edge: true, indices: indices, edges: picked };
  }

  function canvases() {
    return Array.from(stage.querySelectorAll("canvas"));
  }

  function renderAll() {
    gridMemo = null;
    canvases().forEach((canvas) => renderCanvas(canvas, canvas.dataset.canvas === "main" ? "main" : canvas.dataset.canvas));
    syncCaption();
    syncLen();
  }

  function syncCaption() {
    const el = stage.querySelector(".p3d-axes");
    if (!el) return;
    const obj = selectedObject();
    el.textContent = (obj ? obj.name : "Sin objeto") + " · X longitud · Y izquierda · Z alto";
  }

  function edgeLen(index) {
    const e = edges[index];
    return len(sub(verts[e[1]], verts[e[0]]));
  }

  function setEdgeLength(index, meters) {
    const e = edges[index];
    const a = verts[e[0]];
    const b = verts[e[1]];
    const span = sub(b, a);
    const current = len(span);
    if (current < 1e-6) return;
    const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
    const dir = mul(span, 1 / current);
    const half = meters / 2;
    for (let i = 0; i < 3; i++) {
      a[i] = mid[i] - dir[i] * half;
      b[i] = mid[i] + dir[i] * half;
    }
  }

  function syncLen() {
    const box = document.getElementById("p3d-len");
    const input = document.getElementById("p3d-len-input");
    if (!box || !input) return;
    const show = !!(editable && pinned && pinned.edge && pinned.edges && pinned.edges.length);
    box.hidden = !show;
    if (!show || document.activeElement === input) return;
    input.value = formatNum(edgeLen(pinned.edges[0])).replace(",", ".");
  }

  function applyLen() {
    const input = document.getElementById("p3d-len-input");
    if (!input || !pinned || !pinned.edge || !edges) return;
    const n = +String(input.value).replace(",", ".");
    if (!Number.isFinite(n) || n < 0.02 || n > 80) {
      syncLen();
      return;
    }
    pinned.edges.forEach((index) => setEdgeLength(index, n));
    rememberVerts();
    saveState();
    renderAll();
  }

  function stacked() {
    return stage.clientWidth > 0 && stage.clientWidth < 700;
  }

  function applyLayout() {
    const stack = stacked();
    stage.classList.toggle("is-stack", stack);
    const total = stack ? stage.clientHeight : stage.clientWidth;
    const sidePx = Math.round(clamp(state.side, 0.18, 0.7) * Math.max(total, 1));
    stage.style.setProperty("--side", sidePx + "px");
    const views = side.querySelectorAll(".p3d-view");
    views.forEach((view, i) => view.style.setProperty("--grow", String(state.rows[i] || 1)));
    const split = stage.querySelector(".p3d-split-side");
    if (split) {
      split.setAttribute("aria-valuemin", "18");
      split.setAttribute("aria-valuemax", "70");
      split.setAttribute("aria-valuenow", String(Math.round(state.side * 100)));
    }
  }

  function setMode(mode, snap) {
    state.mode = mode === "isometrica" ? "isometrica" : "conica";
    if (snap) snapAngles();
    app.querySelectorAll("[data-mode]").forEach((btn) => {
      btn.setAttribute("aria-pressed", String(btn.dataset.mode === state.mode));
    });
    if (state.mode === "isometrica") {
      mainCap.textContent = "Isométrica";
      mainCap.href = "/utilidades/perspectiva-3d/vista-isometrica/";
    } else {
      mainCap.textContent = "Perspectiva cónica";
      mainCap.href = "/utilidades/perspectiva-3d/perspectiva-conica/";
    }
    renderAll();
  }

  function highlightHash() {
    const hash = (location.hash || "").slice(1);
    const linked = hash === "isometrica" || hash === "perspectiva-conica" || hash === "vista-3d" ? "vista-3d" : hash;
    stage.querySelectorAll(".p3d-view").forEach((view) => {
      view.classList.toggle("is-linked", view.id === linked);
    });
  }

  function applyHash() {
    const hash = (location.hash || "").slice(1);
    if (hash === "isometrica") setMode("isometrica", true);
    else if (hash === "perspectiva-conica") setMode("conica", true);
    highlightHash();
  }

  function pointerSplit(el, onDrag) {
    let start = null;
    let base = null;
    function coord(ev) {
      const alongStage = el.classList.contains("p3d-split-side");
      return (alongStage ? stacked() : !stacked()) ? ev.clientY : ev.clientX;
    }
    el.addEventListener("pointerdown", (ev) => {
      el.setPointerCapture(ev.pointerId);
      start = coord(ev);
      base = onDrag.capture();
      ev.preventDefault();
    });
    el.addEventListener("pointermove", (ev) => {
      if (start == null) return;
      onDrag.move(coord(ev) - start, base);
      applyLayout();
      renderAll();
    });
    function end() {
      if (start == null) return;
      start = null;
      saveState();
    }
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
    el.addEventListener("keydown", (ev) => {
      const grow = ev.key === "ArrowRight" || ev.key === "ArrowDown";
      const shrink = ev.key === "ArrowLeft" || ev.key === "ArrowUp";
      if (!grow && !shrink) return;
      ev.preventDefault();
      onDrag.step((grow ? 1 : -1) * (ev.shiftKey ? 0.06 : 0.02));
      applyLayout();
      renderAll();
      saveState();
    });
  }

  pointerSplit(stage.querySelector(".p3d-split-side"), {
    capture() { return state.side; },
    move(delta, base) {
      const total = (stacked() ? stage.clientHeight : stage.clientWidth) || 1;
      state.side = clamp(base + delta / total, 0.18, 0.7);
    },
    step(delta) { state.side = clamp(state.side + delta, 0.18, 0.7); },
  });

  side.querySelectorAll(".p3d-split-row").forEach((el) => {
    const index = +el.dataset.row;
    pointerSplit(el, {
      capture() { return [state.rows[index], state.rows[index + 1]]; },
      move(delta, base) {
        const measure = stacked() ? side.clientWidth : side.clientHeight;
        const total = base[0] + base[1];
        const next = clamp(base[0] / total + delta / (measure || 1), 0.15, 0.85) * total;
        state.rows[index] = next;
        state.rows[index + 1] = total - next;
      },
      step(delta) {
        const total = state.rows[index] + state.rows[index + 1];
        const next = clamp(state.rows[index] / total + delta, 0.15, 0.85) * total;
        state.rows[index] = next;
        state.rows[index + 1] = total - next;
      },
    });
  });

  const mainCanvas = stage.querySelector('[data-canvas="main"]');
  let orbit = null;
  const pointers = new Map();
  mainCanvas.addEventListener("pointerdown", (ev) => {
    try { mainCanvas.setPointerCapture(ev.pointerId); } catch (e) {}
    pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    orbit = { x: ev.clientX, y: ev.clientY, yaw: state.yaw, pitch: state.pitch, pinch: null };
  });
  mainCanvas.addEventListener("pointermove", (ev) => {
    if (!pointers.has(ev.pointerId)) return;
    pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (pointers.size === 2) {
      const pts = Array.from(pointers.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (orbit.pinch == null) orbit.pinch = { dist: dist, zoom: state.zoom };
      state.zoom = clamp(orbit.pinch.zoom * (orbit.pinch.dist / dist), 0.08, 2.6);
      renderAll();
      return;
    }
    state.yaw = orbit.yaw - (ev.clientX - orbit.x) * 0.008;
    state.pitch = orbit.pitch + (ev.clientY - orbit.y) * 0.008;
    renderAll();
  });
  function endOrbit(ev) {
    pointers.delete(ev.pointerId);
    if (pointers.size === 0 && orbit) {
      const moved = Math.hypot(ev.clientX - orbit.x, ev.clientY - orbit.y) > 5 || orbit.pinch;
      const x = orbit.x;
      const y = orbit.y;
      orbit = null;
      if (!moved) {
        const pt = localPoint(mainCanvas, { clientX: x, clientY: y });
        const pickedCell = state.grid ? hitCell("main", pt[0], pt[1]) : null;
        const hit = pickObject(pt[0], pt[1]);
        cell = pickedCell;
        selectedId = pickedCell && pickedCell.object ? pickedCell.object : (hit ? hit.id : null);
        pinned = null;
        hot = null;
        renderAll();
      }
      saveState();
    }
  }
  mainCanvas.addEventListener("pointerup", endOrbit);
  mainCanvas.addEventListener("pointercancel", endOrbit);
  mainCanvas.addEventListener("wheel", (ev) => {
    ev.preventDefault();
    state.zoom = clamp(state.zoom * (ev.deltaY > 0 ? 1.06 : 0.94), 0.08, 2.6);
    renderAll();
    saveState();
  }, { passive: false });

  function localPoint(canvas, ev) {
    const rect = canvas.getBoundingClientRect();
    return [ev.clientX - rect.left, ev.clientY - rect.top];
  }

  function rememberVerts() {
    if (!editable) return;
    state.verts = verts.map((v) => v.slice());
    state.shape = "cubo";
  }

  function setShape(shape) {
    state.shape = shape === "ejemplo" ? "ejemplo" : "cubo";
    if (state.shape === "ejemplo") useExample();
    else useCube(state.verts);
    hot = null;
    pinned = null;
    cell = null;
    freeze = null;
    edit = null;
    state.pan = [0, 0, 0];
    measureFrame();
    stage.querySelectorAll("canvas").forEach((canvas) => { canvas.style.cursor = ""; });
    app.querySelectorAll("[data-shape]").forEach((btn) => {
      btn.setAttribute("aria-pressed", String(btn.dataset.shape === state.shape));
    });
    saveState();
    renderAll();
  }

  let edit = null;
  stage.querySelectorAll("canvas").forEach((canvas) => {
    if (canvas.dataset.canvas === "main") return;
    const kind = canvas.dataset.canvas;
    canvas.addEventListener("pointerdown", (ev) => {
      if (ev.button !== 0) return;
      const pt = localPoint(canvas, ev);
      const pick = editable ? hitPick(kind, pt[0], pt[1]) : null;
      if (!pick) {
        cell = state.grid ? hitCell(kind, pt[0], pt[1]) : null;
        if (pinned || hot || !cell) {
          pinned = null;
          hot = null;
        }
        renderAll();
        return;
      }
      cell = null;
      try { canvas.setPointerCapture(ev.pointerId); } catch (e) {}
      freeze = { kind: kind, cam: lastCams[kind] };
      edit = {
        indices: pick.indices,
        edge: pick.edge,
        edges: pick.edges || [],
        start: verts.map((v) => v.slice()),
        x: ev.clientX,
        y: ev.clientY,
      };
      hot = pick;
      pinned = { kind: kind, edge: !!pick.edge, edges: (pick.edges || []).slice(), indices: pick.indices.slice() };
      renderAll();
      ev.preventDefault();
    });
    canvas.addEventListener("pointermove", (ev) => {
      if (edit && freeze && freeze.kind === kind) {
        const delta = screenDelta(freeze.cam, ev.clientX - edit.x, ev.clientY - edit.y);
        edit.indices.forEach((i) => {
          verts[i][0] = edit.start[i][0] + delta[0];
          verts[i][1] = edit.start[i][1] + delta[1];
          verts[i][2] = edit.start[i][2] + delta[2];
        });
        canvas.style.cursor = "grabbing";
        renderAll();
        return;
      }
      const pt = localPoint(canvas, ev);
      const pick = editable && !edit ? hitPick(kind, pt[0], pt[1]) : null;
      canvas.style.cursor = pick ? "grab" : (state.grid && hitCell(kind, pt[0], pt[1]) ? "pointer" : "default");
      if (!editable || edit) return;
      if (JSON.stringify(hot) !== JSON.stringify(pick)) {
        hot = pick;
        renderCanvas(canvas, kind);
        const main = stage.querySelector('[data-canvas="main"]');
        if (main) renderCanvas(main, "main");
      }
    });
    function endEdit() {
      if (!edit || (freeze && freeze.kind !== kind)) return;
      pinned = { kind: kind, edge: !!edit.edge, edges: (edit.edges || []).slice(), indices: edit.indices.slice() };
      edit = null;
      freeze = null;
      rememberVerts();
      saveState();
      renderAll();
    }
    canvas.addEventListener("pointerup", endEdit);
    canvas.addEventListener("pointercancel", endEdit);
  });

  side.querySelectorAll(".p3d-view").forEach((view) => {
    const kind = view.dataset.view;
    function showHint() {
      hinted = kind;
      side.querySelectorAll(".p3d-view").forEach((el) => el.classList.toggle("is-linked", el === view));
      const canvas = stage.querySelector('[data-canvas="main"]');
      if (canvas) renderCanvas(canvas, "main");
    }
    function hideHint() {
      if (hinted !== kind) return;
      hinted = null;
      view.classList.remove("is-linked");
      const canvas = stage.querySelector('[data-canvas="main"]');
      if (canvas) renderCanvas(canvas, "main");
    }
    view.addEventListener("pointerenter", showHint);
    view.addEventListener("pointerleave", hideHint);
  });

  app.querySelectorAll("[data-shape]").forEach((btn) => {
    btn.addEventListener("click", () => setShape(btn.dataset.shape));
  });
  app.querySelectorAll("[data-mode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      setMode(btn.dataset.mode, true);
      saveState();
    });
  });

  function syncMeasure() {
    const gridBtn = document.getElementById("p3d-grid");
    if (gridBtn) gridBtn.setAttribute("aria-pressed", String(!!state.grid));
    app.querySelectorAll("[data-unit]").forEach((btn) => {
      btn.setAttribute("aria-pressed", String(btn.dataset.unit === state.unit));
    });
  }

  const gridBtn = document.getElementById("p3d-grid");
  if (gridBtn) {
    gridBtn.addEventListener("click", () => {
      state.grid = !state.grid;
      syncMeasure();
      saveState();
      renderAll();
    });
  }
  app.querySelectorAll("[data-unit]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!UNIT[btn.dataset.unit]) return;
      state.unit = btn.dataset.unit;
      syncMeasure();
      saveState();
      renderAll();
    });
  });
  const lenInput = document.getElementById("p3d-len-input");
  if (lenInput) {
    lenInput.addEventListener("change", applyLen);
    lenInput.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") {
        ev.preventDefault();
        applyLen();
      }
    });
  }
  resetBtn.addEventListener("click", () => {
    snapAngles();
    state.pan = [0, 0, 0];
    measureFrame();
    saveState();
    renderAll();
  });

  function buttonLabel(btn, text) {
    const span = btn.querySelector("span");
    if (span) span.textContent = text;
    else btn.textContent = text;
  }

  captureBtn.addEventListener("click", () => {
    const on = !document.body.classList.contains("util-capture");
    document.body.classList.toggle("util-capture", on);
    captureBtn.setAttribute("aria-pressed", String(on));
    buttonLabel(captureBtn, on ? "Mostrar menú" : "Vista limpia");
    applyLayout();
    renderAll();
  });

  let armed = false;
  let armTimer = 0;
  flushBtn.addEventListener("click", () => {
    if (!armed) {
      armed = true;
      buttonLabel(flushBtn, "¿Borrar?");
      armTimer = window.setTimeout(() => {
        armed = false;
        buttonLabel(flushBtn, "Vaciar caché");
      }, 4000);
      return;
    }
    armed = false;
    window.clearTimeout(armTimer);
    buttonLabel(flushBtn, "Vaciar caché");
    doFlush();
  });

  async function doFlush() {
    cacheNote.textContent = "Borrando…";
    const reg = "serviceWorker" in navigator ? await navigator.serviceWorker.getRegistration("/utilidades/") : null;
    if (navigator.serviceWorker && navigator.serviceWorker.controller) {
      navigator.serviceWorker.controller.postMessage({ type: "flush" });
    }
    if (reg) await reg.unregister();
    if ("caches" in window) {
      const keys = await caches.keys();
      await Promise.all(keys.filter((key) => key.startsWith("rm-utilidades-")).map((key) => caches.delete(key)));
    }
    try { localStorage.removeItem(KEY); } catch (e) {}
    state = blank();
    useCube(null);
    setShape("cubo");
    setMode(state.mode, false);
    syncMeasure();
    applyLayout();
    renderAll();
    cacheNote.textContent = "Caché borrada. Se vuelve a guardar al recargar.";
  }

  async function refreshCache() {
    if (!("caches" in window)) {
      cacheNote.textContent = "Sin caché";
      return;
    }
    const keys = await caches.keys();
    cacheNote.textContent = keys.some((key) => key.startsWith("rm-utilidades-")) ? "En caché" : "Sin caché";
  }

  window.addEventListener("hashchange", applyHash);
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.addEventListener("controllerchange", () => { refreshCache(); });
  }
  new ResizeObserver(() => { applyLayout(); renderAll(); }).observe(stage);

  setShape(state.shape || "cubo");
  setMode(state.mode, false);
  syncMeasure();
  applyLayout();
  applyHash();
  renderAll();
  refreshCache();
  window.setTimeout(refreshCache, 1200);

  const held = new Set();
  const ARROW = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };

  function paintKeys() {
    const box = document.getElementById("p3d-keys");
    if (!box) return;
    const on = held.has("Shift") || held.has("+") || held.has("-");
    box.classList.toggle("on", on);
    box.setAttribute("aria-hidden", String(!on));
    box.querySelectorAll("kbd").forEach((key) => key.classList.toggle("on", held.has(key.dataset.key)));
    const note = box.querySelector("span");
    if (note) {
      note.textContent = held.has("+") ? "más zoom" : held.has("-") ? "menos zoom" : "mueve la vista";
    }
  }

  function zoomInKey(ev) {
    if (ev.key === "+" || ev.key === "=" || ev.code === "NumpadAdd") return true;
    return ev.key === "*" && ev.code !== "Digit8";
  }

  function zoomDir(ev) {
    if (!ev.shiftKey) return 0;
    if (zoomInKey(ev)) return 1;
    if (ev.key === "-" || ev.key === "_" || ev.code === "NumpadSubtract") return -1;
    return 0;
  }

  function nudge(sx, sy) {
    const cam = lastCams.main;
    if (!cam || !frame) return;
    const step = Math.max(frame.radius, 0.4) * 0.08;
    state.pan = add(state.pan || [0, 0, 0], add(mul(cam.x, sx * step), mul(cam.y, sy * step)));
    renderAll();
  }

  document.addEventListener("keydown", (ev) => {
    const el = ev.target && ev.target.closest;
    if (el && ev.target.closest("input, textarea, select, [contenteditable], .p3d-split")) return;
    if (ev.key === "Escape") {
      pinned = null;
      hot = null;
      cell = null;
      renderAll();
      return;
    }
    if (ev.key === "Shift") {
      held.add("Shift");
      paintKeys();
      return;
    }
    const zoom = zoomDir(ev);
    if (zoom) {
      ev.preventDefault();
      held.add("Shift");
      held.add(zoom > 0 ? "+" : "-");
      state.fov = clamp((state.fov || FOV) * (zoom > 0 ? 1 / 1.08 : 1.08), 0.18, 2.4);
      paintKeys();
      renderAll();
      return;
    }
    const dir = ARROW[ev.key];
    if (!dir || !ev.shiftKey) return;
    ev.preventDefault();
    held.add(ev.key);
    paintKeys();
    nudge(dir[0], dir[1]);
  });
  document.addEventListener("keyup", (ev) => {
    if (ev.key === "Shift") held.clear();
    else {
      held.delete(ev.key);
      if (ev.key === "+" || ev.key === "=" || ev.key === "*" || ev.code === "NumpadAdd") held.delete("+");
      if (ev.key === "-" || ev.key === "_" || ev.code === "NumpadSubtract") held.delete("-");
    }
    if (ARROW[ev.key] || ev.key === "+" || ev.key === "=" || ev.key === "*" || ev.key === "-" || ev.key === "_" || ev.code === "NumpadAdd" || ev.code === "NumpadSubtract") saveState();
    paintKeys();
  });
  window.addEventListener("blur", () => { held.clear(); paintKeys(); });

  window.RMPerspectiva = {
    axes: { x: "longitud", y: "izquierda", z: "alto" },
    flush: doFlush,
  };
})();
