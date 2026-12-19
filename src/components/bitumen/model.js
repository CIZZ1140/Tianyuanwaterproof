import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
export function create(canvas, id) {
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
  const felt = id === "Felt",
    sa = id === "SelfAdhesive";
  const concrete = mat(0xe3e2dd, {
      map: stone,
      bumpMap: stone,
      bumpScale: 0.03,
    }),
    primer = mat(0xc18443, { roughness: 0.85 });
  function mesh(g, m, x = 0, y = 0, z = 0, parent = scene) {
    const a = new T.Mesh(g, m);
    a.position.set(x, y, z);
    a.castShadow = a.receiveShadow = true;
    parent.add(a);
    return a;
  }
  function box(w, h, d, m, x, y, z, parent = scene) {
    return mesh(new RoundedBoxGeometry(w, h, d, 2, 0.006), m, x, y, z, parent);
  }
  const deck = box(6, 0.52, 3.9, concrete, 0, -0.26, 0);
  const shadow = mesh(
    new T.PlaneGeometry(30, 30),
    new T.ShadowMaterial({ opacity: 0.14 }),
    0,
    -0.53,
    0,
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.castShadow = false;
  const coat = box(5.86, 0.045, 3.74, primer, 0, 0.023, 0);
  const grit = texture(89, 182, 146, 6800);
  grit.repeat.set(2.5, 1);
  const asphalt = mat(0x242832, { roughness: 0.9 }),
    surface = mat(felt ? 0x4a4948 : sa ? 0xe8f2ff : 0x88928c, {
      map: grit,
      bumpMap: grit,
      bumpScale: 0.025,
      roughness: 1,
    }),
    stripe = mat(0xc05c23),
    paper = mat(0xc8a57f, { side: T.DoubleSide }),
    turq = mat(0x17b2a6, { emissive: 0x075f5a }),
    chalk = mat(0xffe9ba);
  const ease = (x) => {
    x = Math.max(0, Math.min(1, x));
    return x * x * (3 - 2 * x);
  };
  function sheet(z) {
    const group = new T.Group();
    scene.add(group);
    group.position.z = z;
    const laid = new T.Group();
    group.add(laid);
    laid.position.x = -2.86;

    // Profile across the side lap. The overlapping sheet drops to the primer beyond the edge.
    for (const [height, centre, material] of [
      [0.052, 0.026, asphalt],
      [0.021, 0.062, surface],
    ]) {
      const g = new T.BoxGeometry(5.72, height, 1.91, 1, 1, 52),
        v = g.attributes.position;
      if (felt ? z < 0 : z > 0)
        for (let i = 0; i < v.count; i++) {
          const d = (felt ? -1 : 1) * (v.getZ(i) + z);
          v.setY(i, v.getY(i) + 0.074 * (1 - ease((d - 0.115) / 0.16)));
        }
      g.computeVertexNormals();
      mesh(g, material, 2.86, centre, 0, laid);
    }
    const reel = new T.Group();
    group.add(reel);
    const drum = mesh(
      new T.CylinderGeometry(1, 1, 1.91, 96, 1, true),
      surface,
      0,
      0,
      0,
      reel,
    );
    drum.rotation.x = Math.PI / 2;
    for (let side of [-1, 1]) {
      const end = mesh(
        new T.RingGeometry(0.235, 1, 80),
        asphalt,
        0,
        0,
        0.955 * side,
        reel,
      );
      if (side === -1) end.rotation.y = Math.PI;
      for (let i = 1; i < 9; i++) {
        const r = 0.23 + 0.085 * i;
        const rim = mesh(
          new T.RingGeometry(r, r + 0.012, 80),
          mat(0x535760, { side: T.DoubleSide }),
          0,
          0,
          0.958 * side,
          reel,
        );
        rim.castShadow = false;
      }
      const core = mesh(
        new T.RingGeometry(0.187, 0.235, 64),
        paper,
        0,
        0,
        0.959 * side,
        reel,
      );
      const band = mesh(
        new T.CylinderGeometry(1.004, 1.004, 0.045, 90, 1, true),
        stripe,
        0,
        0,
        0.821 * side,
        reel,
      );
      band.rotation.x = Math.PI / 2;
    }
    const tube = mesh(
      new T.CylinderGeometry(0.187, 0.187, 1.91, 40, 1, true),
      paper,
      0,
      0,
      0,
      reel,
    );
    tube.rotation.x = Math.PI / 2;
    return (u, y) => {
      group.visible = u > 0;
      group.position.y = y;
      laid.scale.x = Math.max(0.0001, u);
      const radius = Math.sqrt(0.38 ** 2 * (1 - u) + 0.082 ** 2 * u);
      reel.scale.set(radius, radius, 1);
      reel.position.set(-2.86 + 5.72 * u, 0.05 + radius, 0);
      reel.rotation.z = (-11.44 * u) / (0.38 + radius);
      reel.visible = u < 0.995;
    };
  }

  if (id === "SBS") {
    const a = sheet(-0.85),
      b = sheet(0.85);
    const guide = new T.Group();
    scene.add(guide);
    for (let i = 0; i < 21; i++)
      box(0.16, 0.012, 0.021, chalk, -2.7 + i * 0.27, 0.13, -0.105, guide);
    const lap = box(5.72, 0.016, 0.21, turq, 0, 0.211, 0);
    const scan = box(0.04, 0.012, 3.63, turq, 0, 0.015, 0);
    scan.castShadow = false;
    let W, H;
    return (t, yaw, pitch, ex) => {
      const w = canvas.clientWidth,
        h = canvas.clientHeight;
      if (!w || !h) return;
      if (w !== W || h !== H) {
        W = w;
        H = h;
        r.setSize(w, h, false);
      }
      const scale =
        Math.max((3.89 * h) / w, 2.58 + Math.max(0, pitch - 0.53) * 2.7) +
        ex * 0.78;
      cam.left = (-scale * w) / h;
      cam.right = -cam.left;
      cam.top = scale;
      cam.bottom = -scale;
      const y = 0.12 + ex * 0.58;
      cam.position.set(
        14 * Math.sin(yaw) * Math.cos(pitch),
        y + 14 * Math.sin(pitch),
        14 * Math.cos(yaw) * Math.cos(pitch),
      );
      cam.lookAt(0, y, 0);
      cam.updateProjectionMatrix();
      const u = ease((t - 6) / 5.3);
      coat.visible = u > 0;
      coat.scale.x = Math.max(0.0001, u);
      coat.position.set((u - 1) * 2.93, 0.023 + ex * 0.48, 0);
      a(ease((t - 12) / 4.45), 0.048 + ex * 1.06);
      b(ease((t - 18) / 5.88), 0.048 + ex * 1.72);
      guide.visible = t > 16.3 && t < 18.2;
      lap.visible = t >= 24;
      lap.scale.x = Math.max(0.0001, ease((t - 24) / 4.2));
      lap.position.set((lap.scale.x - 1) * 2.86, 0.204 + ex * 1.72, 0);
      scan.visible = t < 5.8 || (t >= 30 && t < 35.7);
      scan.position.set(
        -2.88 + 5.76 * ease((t % 6) / 5.7),
        t < 6 ? 0.017 : 0.239,
        0,
      );
      r.render(scene, cam);
    };
  }

  const group = () => {
    const g = new T.Group();
    scene.add(g);
    return g;
  };
  const gold = mat(0xf1b940),
    glue = mat(0xe09d30),
    steel = mat(0xc9d3d7, { metalness: 0.48, roughness: 0.35 });
  const beam = box(0.045, 0.012, 3.5, turq, 0, 0.016, 0);
  beam.castShadow = false;
  const move = (o, u, y) => {
    o.visible = u > 0.001;
    o.scale.x = Math.max(0.0001, u);
    o.position.set((u - 1) * 2.86, y, 0);
  };
  let step;
  if (felt) {
    deck.material = mat(0xbb9066, { map: sand });
    const timber = mat(0xd9ac7c, { map: sand });
    for (let i = 0; i < 9; i++)
      box(6, 0.05, 0.426, timber, 0, 0.02, (i - 4) * 0.433);
    const front = sheet(0.85),
      back = sheet(-0.85);
    const pins = group(),
      rows = [];
    const silver = mat(0xc6d5da, { metalness: 0.38 });
    for (let x of [-2.58, -1.29, 0, 1.29, 2.58])
      for (let z of [-1.43, 0.33])
        mesh(
          new T.CylinderGeometry(0.068, 0.068, 0.023, 24),
          silver,
          x,
          0.012,
          z,
          pins,
        );
    const reds = [0x954638, 0xb05341, 0x9d5147, 0xa34e40, 0x8e493d].map(
      (color) => mat(color, { map: grit, roughness: 0.96 }),
    );
    for (let i = 0; i < 6; i++) {
      const row = group();
      rows.push(row);
      for (let j = 0; j < 7; j++) {
        const l = Math.max(-2.94, -2.94 + 0.98 * j - (i % 2) * 0.49),
          r = Math.min(2.94, -2.94 + 0.98 * (j + 1) - (i % 2) * 0.49);
        if (r <= l) continue;
        box(
          r - l - 0.009,
          0.055,
          0.7,
          reds[(i * 3 + j * 2) % 5],
          (r + l) / 2,
          0,
          1.52 - 0.6 * i,
          row,
        );
      }
    }
    const lap = box(5.72, 0.012, 0.21, turq, 0, 0.2, 0);
    step = (t, e) => {
      coat.visible = false;
      front(ease((t - 6) / 5.28), 0.046 + e * 0.39);
      back(ease((t - 12) / 4.55), 0.046 + e * 0.76);
      lap.visible = t > 16.35 && t < 18.6;
      lap.position.y = 0.205 + e * 0.76;
      pins.visible = t >= 18;
      pins.scale.y = ease((t - 18) / 2);
      pins.position.y = 0.121 + e * 0.39;
      pins.children.forEach(
        (p) => (p.position.y = 0.012 + (p.position.z < 0 ? e * 0.37 : 0)),
      );
      rows.forEach((row, i) => {
        const v = ease((t - 24 - i * 0.83) / 1.25);
        row.visible = v > 0;
        row.position.y = 0.198 + i * 0.058 + (1 - v) * 1.05 + e * 1.77;
      });
    };
  } else {
    const reel = sheet(0),
      sheets = scene.children.at(-1);
    sheets.scale.z = 1.89;
    const foundation = sheets.children[0];
    foundation.visible = false;
    const top = box(5.72, 0.052, 3.61, surface, 0, 0, 0);
    const sheetBase = box(5.72, 0.088, 3.61, asphalt, 0, 0, 0);
    const layer = box(5.72, 0.048, 3.61, sa ? glue : gold, 0, 0, 0);
    const binder = box(5.72, 0.067, 3.61, mat(0x383b3e), 0, 0, 0);
    if (sa) {
      coat.visible = false;
      binder.visible = false;
      surface.roughness = 0.48;
      surface.metalness = 0.18;
      const film = new T.PlaneGeometry(1, 1, 40, 1),
        liner = mesh(
          film,
          mat(0x388fe4, { side: T.DoubleSide, roughness: 0.31 }),
          0,
          0,
          0,
        );
      const roller = group();
      const drum = mesh(
        new T.CylinderGeometry(0.16, 0.16, 3.38, 64),
        mat(0xb74e23),
        0,
        0.16,
        0,
        roller,
      );
      drum.rotation.x = Math.PI / 2;
      const axle = mesh(
        new T.CylinderGeometry(0.035, 0.035, 3.62, 16),
        steel,
        0,
        0.16,
        0,
        roller,
      );
      axle.rotation.x = Math.PI / 2;
      for (let z of [-1.76, 1.76]) {
        const strut = box(0.047, 0.75, 0.05, steel, -0.2, 0.474, z, roller);
        strut.rotation.z = 0.56;
      }
      const handle = mesh(
        new T.CylinderGeometry(0.058, 0.058, 3.58, 16),
        asphalt,
        -0.398,
        0.79,
        0,
        roller,
      );
      handle.rotation.x = Math.PI / 2;
      step = (t, e) => {
        const u = 0.07 * ease((t - 6) / 3) + 0.93 * ease((t - 12) / 11.5),
          x = -2.86 + u * 5.72;
        reel(u, 0.112);
        move(layer, u, 0.025 + e * 0.46);
        move(sheetBase, u, 0.093 + e * 1.04);
        move(top, u, 0.164 + e * 1.66);
        liner.visible = t > 6.1 && t < 23.5;
        const length =
          (0.35 + 1.04 * ease((t - 10) / 6)) * (1 - ease((t - 21.5) / 2));
        const pos = film.attributes.position;
        for (let j = 0; j <= 40; j++) {
          const q = j / 40;
          for (let k = 0; k <= 1; k++)
            pos.setXYZ(
              j + k * 41,
              x + q * length,
              0.012 + length * (0.84 * q * q + 0.07 * Math.sin(Math.PI * q)),
              (k - 0.5) * 3.61,
            );
        }
        pos.needsUpdate = true;
        film.computeVertexNormals();
        liner.frustumCulled = false;
        roller.visible = t >= 24 && t < 29.94;
        roller.position.set(
          -2.6 + 5.2 * ease((t - 24) / 5.6),
          0.194 + ease((t - 29.4) / 0.6),
          0,
        );
        drum.rotation.y = -roller.position.x / 0.16;
      };
    } else {
      const line = box(0.042, 0.016, 3.61, mat(0xffc64a), 0, 0.31, 0);
      step = (t, e) => {
        const u = ease((t - 12) / 6.85),
          v = Math.max(e, 0.61 * ease((t - 19) / 2) * (1 - ease((t - 22) / 2)));
        move(coat, ease((t - 6) / 5.15), 0.023 + v * 0.29);
        reel(u, 0.205);
        move(sheetBase, u, 0.09 + v * 0.65);
        move(layer, u, 0.158 + v * 1.08);
        move(binder, u, 0.216 + v * 1.48);
        move(top, u, 0.276 + v * 1.88);
        line.visible = t > 24 && t < 29.7;
        line.position.x = -2.84 + 5.68 * ease((t - 24) / 5.6);
      };
    }
  }
  let W, H;
  return (t, yaw, pitch, ex) => {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    if (w !== W || h !== H) {
      W = w;
      H = h;
      r.setSize(w, h, false);
    }
    const scale =
      Math.max((3.89 * h) / w, 2.58 + Math.max(0, pitch - 0.53) * 2.7) +
      ex * 0.78;
    cam.left = (-scale * w) / h;
    cam.right = -cam.left;
    cam.top = scale;
    cam.bottom = -scale;
    const y = 0.17 + ex * 0.79;
    cam.position.set(
      14 * Math.sin(yaw) * Math.cos(pitch),
      y + 14 * Math.sin(pitch),
      14 * Math.cos(yaw) * Math.cos(pitch),
    );
    cam.lookAt(0, y, 0);
    cam.updateProjectionMatrix();

    beam.visible = t < 5.8;
    beam.position.set(-2.9 + 5.8 * ease(t / 5.7), felt ? 0.054 : 0.012, 0);
    step(t, ex);
    r.render(scene, cam);
  };
}

export function rollOptions(id) {
  const [palette, active] = {
    SBS: [
      ["#aeaead", "#cd8936", "#363b40", "#199b97", "#306278"],
      [0, 1, 2, 2, 3, 4],
    ],
    Felt: [
      ["#ac7a48", "#343538", "#16a197", "#bcbaba", "#8f4143"],
      [0, 1, 2, 3, 4, 4],
    ],
    SelfAdhesive: [
      ["#aeaead", "#e89c32", "#257bcb", "#929ba8", "#b54d22"],
      [0, 1, 2, 3, 4, 3],
    ],
    APP: [
      ["#aeaead", "#cc8941", "#e1b945", "#37353b", "#7f8b88"],
      [0, 1, 3, 2, 4, 4],
    ],
  }[id];
  return { palette, active, create: (canvas) => create(canvas, id) };
}
