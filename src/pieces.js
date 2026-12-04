// The set pieces: one small 3D scene per proof point, each in its own canvas inside its paper sheet, like a
// window cut through the paper into the world. They scroll with the page, so they never trail it, and each one
// is scrubbed by its own trip up the screen: q = 0 as it enters, q = 1 once it is well in view.
//
// One renderer draws them all. Each frame it renders the pieces in view and copies the picture into that
// piece's own 2D canvas.
//
// Everything a piece shows "to scale" is drawn with an orthographic camera, so equal lengths stay equal.
// The numbers come from the page's own text. Nothing is derived beyond the ratios the charts already use.

import * as THREE from "three";
import { clamp, span, lerp, easeInOut, easeOutBack, mix, shadeFor, flat, glowTexture } from "./look.js";

const KEY = { blue: "#1e64fe", orange: "#fb4200", amber: "#f59a32", violet: "#9052fd", sky: "#59ace0", mint: "#00e7b9", red: "#e2401f" };
const PAPER = "#f6eedd";
const FLOOR = "#232a8c";
const INK = "#381b74";
const DIR = new THREE.Vector3(1, 0.9, 1.3).normalize();   // the camera sits front, right and above
const BOX = new THREE.BoxGeometry(1, 1, 1);
const PLANE = new THREE.PlaneGeometry(1, 1);

// The three tones of a flat-faced solid seen from DIR: its top, its lit side (+x) and its shade side (+z).
const tones = (color) => {
  const shade = shadeFor(color);
  return [mix(color, "#ffffff", 0.3), mix(color, shade, 0.6), color, mix(color, shade, 0.7), mix(color, shade, 0.4), mix(color, shade, 0.6)];
};
// A box of one colour, standing on y = 0 unless moved. Faces are +x, -x, +y (top), -y, +z, -z.
function block(parent, w, h, d, color, x = 0, y = h / 2, z = 0) {
  const mesh = new THREE.Mesh(BOX, tones(color).map(flat));
  mesh.scale.set(w, h, d);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}
const paint = (mesh, color) => tones(color).forEach((hex, i) => mesh.material[i].color.set(hex));

// A gable roof: two slopes and two ends, each its own flat tone.
function roof(parent, w, h, d, color, x, y, z) {
  const a = w / 2, c = d / 2;
  const tri = (p, q, r) => [...p, ...q, ...r];
  const quad = (p, q, r, s) => [...tri(p, q, r), ...tri(p, r, s)];
  const pos = [
    ...quad([a, 0, c], [a, 0, -c], [0, h, -c], [0, h, c]),      // the slope toward the light
    ...quad([-a, 0, -c], [-a, 0, c], [0, h, c], [0, h, -c]),    // the far slope
    ...tri([-a, 0, c], [a, 0, c], [0, h, c]),                   // the near end
    ...tri([a, 0, -c], [-a, 0, -c], [0, h, -c]),                // the far end
  ];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.addGroup(0, 6, 0); geo.addGroup(6, 6, 1); geo.addGroup(12, 3, 2); geo.addGroup(15, 3, 3);
  const shade = shadeFor(color);
  const mats = [color, mix(color, shade, 0.6), mix(color, shade, 0.4), mix(color, shade, 0.6)].map((hex) => new THREE.MeshBasicMaterial({ color: hex, side: THREE.DoubleSide }));
  const mesh = new THREE.Mesh(geo, mats);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

// ---------- the pieces: each builds its scene and returns how to draw it at q ----------
// view: where the camera looks and how many world units fit across the canvas.
// update(q, time, px): px is the size of one screen pixel in world units.
// anchors: world points for the piece's tags, in the order the tags appear in the page.

const BUILD = {
  // Config prep at Azbil: about 3 days by hand against under 5 minutes with the tool, to scale.
  // The tool's slice is 0.12% of the bar, the same ratio as the flat chart: too thin to see, so it is drawn
  // as a hairline at least two pixels wide, with a glow to find it by.
  time(scene, glow) {
    const L = 30, H = 0.4, D = 1.8, RATIO = 0.0012;      // low and flat: two strips lying side by side
    block(scene, L + 3, 0.2, 8, FLOOR, 0, -0.1, 1.5);
    const days = [0, 1, 2].map((k) => block(scene, 1, H, D, k === 1 ? mix(KEY.blue, "#ffffff", 0.14) : KEY.blue));
    const slice = block(scene, 1, H, D, KEY.amber);
    const light = glow(KEY.amber, 2.2, 2.2);
    const anchors = [new THREE.Vector3(6, H, 0), new THREE.Vector3()];
    return {
      view: { target: new THREE.Vector3(0, 1.9, 1.5), width: 32 },
      anchors,
      update(q, time, px) {
        // The bar draws itself from the left, one day after another.
        const reach = easeInOut(span(q, 0.02, 0.5)) * L;
        days.forEach((m, k) => {
          const len = clamp(reach - k * (L / 3), 0, L / 3);
          m.visible = len > 0.001;
          m.scale.x = Math.max(len, 0.001);
          m.position.x = -L / 2 + k * (L / 3) + len / 2;
        });
        // Then the tool's slice drops in beside it, starting from the same line.
        const drop = easeOutBack(span(q, 0.55, 0.75));
        const thin = Math.max(L * RATIO, px * 2);
        slice.visible = q > 0.55;
        slice.scale.x = thin;
        slice.position.set(-L / 2 + thin / 2, H / 2 + (1 - drop) * 7, 3.4);
        light.visible = slice.visible;
        light.position.copy(slice.position).addScaledVector(DIR, -4);
        light.material.opacity = 0.75 * span(q, 0.6, 0.8) * (time ? 0.85 + 0.15 * Math.sin(time * 2.4) : 1);
        anchors[1].set(slice.position.x, H, slice.position.z);
      },
    };
  },

  // cumulus-coach: the cutoff as a gate. Distance runs left to right from 0 to 2.1, and each kind of question
  // is a bar over its measured range. Past the gate at 1.1 a question is refused in code, with no API call.
  // Before it, the question goes to Claude.
  gate(scene, glow) {
    const X = (d) => -6 + (d / 2.1) * 12;
    const Hb = 0.75, Db = 1.4;
    block(scene, 13, 0.25, 8.4, FLOOR, 0, -0.125, 0);
    const bars = [
      { from: 0.53, to: 1.04, z: -2.6, color: KEY.mint },    // on-topic
      { from: 0.79, to: 1.10, z: 0, color: KEY.amber },      // near-topic, the part before the cutoff
      { from: 1.10, to: 1.34, z: 0, color: KEY.amber, refused: true },
      { from: 1.74, to: 2.06, z: 2.6, color: KEY.sky, refused: true },   // off-topic
    ].map((b) => ({ ...b, mesh: block(scene, 1, Hb, Db, b.color) }));
    const posts = [-4.05, 4.05].map((z) => block(scene, 0.3, 1, 0.3, KEY.orange, X(1.1), 0, z));
    const beam = block(scene, 0.3, 0.3, 8.4, KEY.orange, X(1.1), 0, 0);
    const line = block(scene, 0.14, 0.06, 8.4, KEY.orange, X(1.1), 0.03, 0);
    const light = glow(KEY.orange, 2.4, 3.2);
    const anchors = [new THREE.Vector3(X(1.1), 3.5, -3.2), new THREE.Vector3(X(0.62), Hb, -2.6), new THREE.Vector3(X(1.9), 0, 2.6 + Db / 2)];
    return {
      view: { target: new THREE.Vector3(0.2, 1.0, 0), width: 15.5 },
      anchors,
      update(q, time) {
        // Each bar grows from the low end of its range to the high end. The near-topic bar is one bar in two parts.
        const grow = (a) => easeInOut(span(q, a, a + 0.26));
        const reach = [0.53 + grow(0.02) * (1.04 - 0.53), 0.79 + grow(0.07) * (1.34 - 0.79), 0, 1.74 + grow(0.12) * (2.06 - 1.74)];
        reach[2] = reach[1];
        // Past the gate, a bar turns red and drops flat: refused.
        const judged = easeInOut(span(q, 0.6, 0.8));
        bars.forEach((b, i) => {
          const len = clamp(reach[i], b.from, b.to) - b.from, w = (len / 2.1) * 12;
          const h = b.refused ? lerp(Hb, 0.22, judged) : Hb;
          b.mesh.visible = w > 0.001;
          b.mesh.scale.set(Math.max(w, 0.001), h, Db);
          b.mesh.position.set(X(b.from) + w / 2, h / 2, b.z);
          if (b.refused) paint(b.mesh, mix(b.color, KEY.red, judged));
        });
        // The gate rises at the cutoff.
        const up = easeOutBack(span(q, 0.36, 0.56)) * 3.2;
        posts.forEach((m) => { m.visible = up > 0.01; m.scale.y = Math.max(up, 0.01); m.position.y = up / 2; });
        beam.visible = line.visible = up > 0.01;
        beam.position.y = up;
        anchors[0].y = up + 0.15;
        light.visible = up > 0.01;
        light.position.set(X(1.1), up * 0.6, 0).addScaledVector(DIR, -8);
        light.material.opacity = 0.55 * span(q, 0.4, 0.6);
      },
    };
  },

  // edge-energy-optimizer, phase 2: a heat pump home, and the heating cost of two controllers on two unseen
  // two-week periods. The fixed thermostat is the full height. Predictive control cost 14% to 20% less, so its
  // bar is solid to 80% and its pale cap reaches 86%: the spread between the two periods.
  heat(scene, glow) {
    const FULL = 4.2;
    block(scene, 14, 0.2, 6, FLOOR, 0.3, -0.1, 0.2);
    const home = new THREE.Group(); home.position.set(-4.3, 0, 0); scene.add(home);
    block(home, 3, 2.2, 3, PAPER);
    roof(home, 3.5, 1.5, 3.5, KEY.red, 0, 2.2, 0);
    block(home, 0.7, 1.25, 0.1, INK, -0.5, 0.625, 1.52);
    const pump = new THREE.Group(); pump.position.set(-1.5, 0, 0.9); scene.add(pump);
    block(pump, 1.4, 1.15, 0.8, "#cfd6ff");
    const fan = new THREE.Group(); fan.position.set(0, 0.6, 0.42); pump.add(fan);
    block(fan, 0.82, 0.82, 0.02, INK, 0, 0, 0);
    block(fan, 0.7, 0.14, 0.03, KEY.sky, 0, 0, 0.02);
    block(fan, 0.14, 0.7, 0.03, KEY.sky, 0, 0, 0.02);
    const fixed = block(scene, 1.6, 1, 1.6, KEY.violet, 2.3, 0, 0);
    const solid = block(scene, 1.6, 1, 1.6, KEY.orange, 5.3, 0, 0);
    const cap = block(scene, 1.6, 1, 1.6, mix(KEY.orange, "#ffffff", 0.55), 5.3, 0, 0);
    const full = block(scene, 5.4, 0.07, 0.07, "#ffffff", 3.8, FULL, 0.84);     // the 100% line, across both bars
    const light = glow(KEY.orange, 3, 4.2);
    const anchors = [new THREE.Vector3(2.3, FULL, 0), new THREE.Vector3(5.3, 0, 0.8)];
    return {
      view: { target: new THREE.Vector3(0.5, 1.9, 0), width: 17 },
      anchors,
      update(q, time) {
        const pop = (m, a) => { const s = easeOutBack(span(q, a, a + 0.2)); m.visible = s > 0.01; m.scale.setScalar(Math.max(s, 0.01)); };
        pop(home, 0.02); pop(pump, 0.14);
        fan.rotation.z = time * 5 + q * 12;      // it turns with the scroll, and keeps turning
        const rise = (m, a, from, to) => {
          const h = easeInOut(span(q, a, a + 0.2)) * (to - from);
          m.visible = h > 0.01;
          m.scale.y = Math.max(h, 0.01);
          m.position.y = from + h / 2;
          return from + h;
        };
        anchors[0].y = rise(fixed, 0.34, 0, FULL);
        full.visible = q > 0.52;
        rise(solid, 0.56, 0, FULL * 0.8);
        rise(cap, 0.74, FULL * 0.8, FULL * 0.86);
        light.visible = solid.visible;
        light.position.set(5.3, FULL * 0.4, 0).addScaledVector(DIR, -8);
        light.material.opacity = 0.6 * span(q, 0.6, 0.85);
      },
    };
  },
};

// A few dim stars for a window's ground, drawn once per size.
function starField(w, h, seed) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const g = c.getContext("2d");
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const n = Math.round((w * h) / 9000);
  for (let i = 0; i < n; i++) {
    g.fillStyle = rnd() > 0.5 ? "#2a5aa0" : "#1a3a78";
    g.beginPath(); g.arc(rnd() * w, rnd() * h, (0.5 + rnd()) * (w / 500 + 0.6), 0, 7); g.fill();
  }
  return c;
}

// views: [{ name, canvas }], one per piece in the page. Throws if WebGL will not give a second context.
export function createPieces(views) {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setClearColor(0x000000, 0);
  const glowTex = glowTexture();
  const at = new THREE.Vector3();

  const made = views.map(({ name, canvas }, i) => {
    const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 300);
    const glows = [];
    const glow = (color, w, h) => {
      const m = new THREE.Mesh(PLANE, new THREE.MeshBasicMaterial({ map: glowTex, color, transparent: true, depthWrite: false, opacity: 0 }));
      m.scale.set(w * 1.9, h * 2.4, 1);
      scene.add(m); glows.push(m);
      return m;
    };
    return { canvas, g: canvas.getContext("2d"), scene, camera, glows, stars: null, seed: 4711 + i * 97, ...BUILD[name](scene, glow) };
  });

  // Draw piece i at q. Returns where its tags go, in CSS pixels inside its canvas.
  function draw(i, q, time) {
    const m = made[i], c = m.canvas;
    const w = c.clientWidth, h = c.clientHeight;
    if (!w || !h) return [];
    const dpr = Math.min(devicePixelRatio || 1, 2), W = Math.round(w * dpr), H = Math.round(h * dpr);
    if (c.width !== W || c.height !== H || !m.stars) { c.width = W; c.height = H; m.stars = starField(W, H, m.seed); }
    if (renderer.domElement.width !== W || renderer.domElement.height !== H) renderer.setSize(W, H, false);

    const halfW = m.view.width / 2, halfH = (halfW * h) / w;
    const cam = m.camera;
    cam.left = -halfW; cam.right = halfW; cam.top = halfH; cam.bottom = -halfH;
    cam.position.copy(m.view.target).addScaledVector(DIR, 80);
    cam.lookAt(m.view.target);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();

    m.update(q, time, m.view.width / w);
    for (const g of m.glows) g.quaternion.copy(cam.quaternion);
    renderer.render(m.scene, cam);
    m.g.clearRect(0, 0, W, H);
    m.g.drawImage(m.stars, 0, 0);
    m.g.drawImage(renderer.domElement, 0, 0);

    return m.anchors.map((p) => {
      at.copy(p).project(cam);
      return { x: (at.x * 0.5 + 0.5) * w, y: (-at.y * 0.5 + 0.5) * h };
    });
  }

  return { draw };
}
