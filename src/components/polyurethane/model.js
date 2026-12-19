import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
export function create(canvas) {
  const r = new T.WebGLRenderer({ canvas, alpha: true, antialias: true }),
    scene = new T.Scene(),
    cam = new T.OrthographicCamera(-4, 4, 3, -3, 0.1, 60);
  r.setPixelRatio(Math.min(devicePixelRatio, 1.8));
  r.shadowMap.enabled = true;
  r.shadowMap.type = T.PCFShadowMap;
  const key = new T.DirectionalLight(0xfff8ed, 2.05);
  key.position.set(4, 9, 4);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, {
    left: -5,
    right: 5,
    top: 5,
    bottom: -5,
    near: 0.5,
    far: 23,
  });
  key.shadow.normalBias = 0.012;
  key.shadow.bias = -0.00025;
  scene.add(key, new T.HemisphereLight(0xf1f7ff, 0xc3cdd8, 1.85));
  const edge = new T.DirectionalLight(0xd7e9ff, 1.15);
  edge.position.set(-4, 3, -4);
  scene.add(edge);
  const mat = (color, opt = {}) =>
    new T.MeshStandardMaterial({ color, ...opt });
  function texture(seed, base, spread, holes) {
    const c = document.createElement("canvas");
    c.width = c.height = 512;
    const ctx = c.getContext("2d"),
      a = ctx.createImageData(512, 512),
      rand = () =>
        (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
    for (let i = 0; i < a.data.length; i += 4) {
      const x = base + spread * (rand() - 0.5);
      a.data.set([x, x, x, 255], i);
    }
    ctx.putImageData(a, 0, 0);
    for (let i = 0; i < holes; i++) {
      ctx.fillStyle = "rgba(44,46,50," + rand() * 0.32 + ")";
      ctx.beginPath();
      ctx.ellipse(
        rand() * 512,
        rand() * 512,
        rand() * 2.8,
        rand() * 1.6,
        rand() * 3,
        0,
        7,
      );
      ctx.fill();
    }
    const t = new T.CanvasTexture(c);
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }
  const stone = texture(5, 197, 34, 2200),
    sand = texture(122, 232, 16, 180),
    nap = texture(3, 230, 65, 640);
  const concrete = mat(0xe1ded6, {
      map: stone,
      bumpMap: stone,
      bumpScale: 0.035,
    }),
    primer = mat(0xcc8941, { roughness: 0.68 }),
    band = mat(0x169793),
    blue = mat(0x0978c9, { roughness: 0.22 }),
    tile = mat(0xe7dfc9, { map: sand }),
    metal = mat(0xb6c5ce, { metalness: 0.48, roughness: 0.3 }),
    grip = mat(0xe65a07),
    dark = mat(0x153049),
    fiber = mat(0x2385ce, { map: nap, bumpMap: nap, bumpScale: 0.025 });
  function mesh(g, m, x = 0, y = 0, z = 0, parent = scene) {
    let obj = new T.Mesh(g, m);
    obj.position.set(x, y, z);
    parent.add(obj);
    obj.castShadow = obj.receiveShadow = true;
    return obj;
  }
  function box(w, h, d, m, x, y, z, par, rad = 0.012) {
    return mesh(new RoundedBoxGeometry(w, h, d, 2, rad), m, x, y, z, par);
  }
  const slab = box(6, 0.62, 3.8, concrete, 0, -0.31, 0);
  box(6, 1.43, 0.38, concrete, 0, 0.715, -1.71);
  const shadow = mesh(
    new T.PlaneGeometry(40, 40),
    new T.ShadowMaterial({ opacity: 0.16 }),
    0,
    -0.66,
    0,
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.castShadow = false;
  const floor = -1.52;
  // Continuous cross-section swept across the width, turning up the wall.
  function layer(start, end, low, high, m) {
    const shape = new T.Shape();
    function trace(a, b, d, first) {
      const n = 32;
      for (let i = 0; i <= n; i++) {
        const s = a + ((b - a) * i) / n,
          v = Math.max(0, Math.min(1, s / 0.35)),
          ang = (v * Math.PI) / 2,
          rad = 0.223 - d;
        let z = floor + 0.223 - rad * Math.cos(ang) + Math.max(0, s - 0.35),
          y = 0.223 - rad * Math.sin(ang) + Math.max(0, -s);
        if (first && i === 0) shape.moveTo(-z, y);
        else shape.lineTo(-z, y);
      }
    }
    trace(start, end, low, true);
    trace(end, start, high, false);
    shape.closePath();
    const obj = mesh(
      new T.ExtrudeGeometry(shape, { depth: 6, bevelEnabled: false }),
      m,
      -3,
    );
    obj.rotation.y = Math.PI / 2;
    return obj;
  }
  const cove = layer(-0.02, 0.38, -0.001, 0.001, concrete);
  const fillet = new T.Shape();
  fillet.moveTo(1.52, 0);
  fillet.lineTo(1.52, 0.223);
  fillet.absarc(1.297, 0.223, 0.223, 0, -Math.PI / 2, true);
  fillet.closePath();
  mesh(
    new T.ExtrudeGeometry(fillet, { depth: 6, bevelEnabled: false }),
    concrete,
    -3,
  ).rotation.y = Math.PI / 2;
  const prim = layer(-0.83, 3.547, 0.002, 0.034, primer),
    detail = layer(-0.83, 0.9, 0.035, 0.062, band),
    up = layer(-0.83, 0.9, 0.063, 0.126, blue);
  const lanes = Array.from({ length: 3 }, (_, i) =>
    box(6, 0.091, 0.886, blue, 0, 0.0805, -0.306 + i * 0.883, scene, 0.004),
  );
  const cap = new T.Group();
  scene.add(cap);
  box(6, 0.112, 2.64, mat(0xaa9e87), 0, 0.183, 0.58, cap);
  for (let i = 0; i < 5; i++)
    for (let j = 0; j < 2; j++)
      box(
        1.185,
        0.134,
        1.305,
        tile,
        -2.4 + i * 1.2,
        0.305,
        -0.08 + 1.32 * j,
        cap,
      );
  box(6, 0.25, 0.65, tile, 0, 0.246, -1.072, cap);
  box(6, 0.82, 0.115, tile, 0, 0.742, -1.325, cap);
  const roller = new T.Group();
  scene.add(roller);
  function cyl(radius, len, m, x, y, z) {
    const o = mesh(
      new T.CylinderGeometry(radius, radius, len, 40),
      m,
      x,
      y,
      z,
      roller,
    );
    o.rotation.x = Math.PI / 2;
    return o;
  }
  const drum = cyl(0.149, 0.904, fiber, 0, 0, 0);
  for (let sign of [-1, 1]) cyl(0.12, 0.025, dark, 0, 0, sign * 0.455);
  function rod(a, b, w, m) {
    let v = b.clone().sub(a),
      c = a.clone().lerp(b, 0.5),
      o = mesh(
        new T.CylinderGeometry(w, w, v.length(), 18),
        m,
        c.x,
        c.y,
        c.z,
        roller,
      );
    o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), v.normalize());
  }
  const V = (...p) => new T.Vector3(...p);
  const frame = [
    V(0, 0, 0),
    V(0, 0, 0.52),
    V(0.02, 0.13, 0.54),
    V(0.21, 0.35, 0.54),
    V(0.29, 0.43, 0.47),
    V(0.29, 0.43, 0.05),
    V(0.35, 0.52, 0),
    V(0.65, 0.92, 0),
  ];
  mesh(
    new T.TubeGeometry(new T.CatmullRomCurve3(frame), 50, 0.026, 10, false),
    metal,
    0,
    0,
    0,
    roller,
  );
  rod(V(0.52, 0.75, 0), V(0.98, 1.36, 0), 0.087, grip);
  rod(V(0.95, 1.32, 0), V(1.02, 1.41, 0), 0.095, dark);
  const sweep = box(
    0.052,
    0.012,
    2.55,
    mat(0xb8fdf2, { emissive: 0x2bbabe }),
    0,
    0.142,
    0.56,
  );
  sweep.castShadow = false;
  const clamp = (x) => Math.max(0, Math.min(1, x)),
    ease = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));
  const reveal = (o, u) => {
    o.visible = u > 0.001;
    o.scale.z = Math.max(0.0001, u);
  };
  let W, H;
  return function draw(t, yaw, pitch, explode) {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    if (w !== W || h !== H) {
      W = w;
      H = h;
      r.setSize(w, h, false);
    }
    const scale =
      Math.max((4.22 * h) / w, 3.02 + Math.max(0, pitch - 0.52) * 2) +
      explode * 0.54;
    cam.left = (-scale * w) / h;
    cam.right = -cam.left;
    cam.top = scale;
    cam.bottom = -scale;
    const y =
      0.44 + explode * 0.61 + Math.max(0, 1 - Math.abs(30 - t) / 4) * 0.62;
    cam.position.set(
      14 * Math.sin(yaw) * Math.cos(pitch),
      y + 14 * Math.sin(pitch),
      14 * Math.cos(yaw) * Math.cos(pitch),
    );
    cam.lookAt(0, y, 0);
    cam.updateProjectionMatrix();
    reveal(prim, ease((t - 6) / 5.4));
    reveal(detail, ease((t - 12) / 4.6));
    reveal(up, ease((t - 16.6) / 1.7));
    const q = clamp((t - 18.3) / 5.52) * 3,
      k = Math.min(2, Math.floor(q)),
      f = q - k;
    lanes.forEach((o, i) => {
      const u = ease((q - i) / 0.88);
      o.visible = u > 0.001;
      o.scale.x = Math.max(u, 0.0001);
      o.position.x = (i === 1 ? 1 : -1) * 3 * (1 - u);
      o.position.y = 0.0805 + explode * 0.62;
    });
    prim.position.y = explode * 0.31;
    detail.position.y = explode * 0.46;
    up.position.y = explode * 0.62;
    roller.visible = t >= 18.25 && t < 24.1;
    const x = (k === 1 ? -1 : 1) * 5.94 * (ease(f / 0.88) - 0.5),
      lift = ease((f - 0.88) / 0.12);
    roller.position.set(
      x,
      0.276 + 0.16 * Math.sin(lift * Math.PI) + explode * 0.62,
      -0.306 + 0.883 * (k + (k === 2 ? 0 : lift)),
    );
    drum.rotation.y = -x / 0.149;
    blue.roughness = 0.19 + ease((t - 24) / 4) * 0.54;
    blue.color.set(0x087fd1).lerp(new T.Color(0x115eaa), ease((t - 24) / 4));
    sweep.visible = t > 25 && t < 29.7;
    sweep.position.x = -2.94 + 5.88 * ease((t - 25) / 4.7);
    sweep.position.y = 0.146 + explode * 0.62;
    cap.visible = t >= 30;
    cap.position.y = 1.04 * (1 - ease((t - 30) / 4.7)) + explode * 1.36;
    if (t < 6) {
      sweep.visible = true;
      sweep.position.set(-2.94 + 5.88 * ease(t / 6), 0.02, 0.56);
    }
    r.render(scene, cam);
  };
}
