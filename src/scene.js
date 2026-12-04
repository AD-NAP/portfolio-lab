// The 3D half of the open: the card as a paper slab on top of a deck of coloured slabs that comes apart.
// Built to assets/scene.js with `npm run build`.
//
// The look follows the video studio's flat-vector 3D rules for flat-faced solids: unlit fills, three tones per
// body (top, lit side, shade side), no outline, a glow in the body's own hue. The values are ported, not the
// code: the studio's components are React and Remotion, and this page is plain JS.
//
// World units are CSS pixels and the camera is placed so the plane z = 0 maps 1:1 to the screen. That is what
// lets the 3D card take over from the flat one without a jump.

import * as THREE from "three";

const PAPER = "#f6eedd";
const PAPER_EDGE = "#fffaf0";
const PAPER_UNDER = "#c9bda4";
const FOV = 28;
const T_PAPER = 5;    // thickness of the paper slab, px
const T_SLAB = 11;    // thickness of a coloured slab, px
const TILT = -62 * Math.PI / 180;   // the deck leans back, so its normal points up the screen
const SPIN = -34 * Math.PI / 180;   // and turns on its own normal, for the diamond view

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const span = (p, a, b) => clamp((p - a) / (b - a));
const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const easeOutBack = (x) => 1 + 2.2 * Math.pow(x - 1, 3) + 1.2 * Math.pow(x - 1, 2);   // a small overshoot, then settle

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, k) => {
  const x = rgb(a), y = rgb(b);
  return "#" + x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, "0")).join("");
};

// The shade for a base colour: a deep tone of its own hue family, so shaded sides stay saturated.
const SHADES = [[10, "#4a0008"], [16, "#6e0800"], [32, "#6a1e00"], [42, "#7a2c00"], [173, "#00303a"], [212, "#06125a"], [262, "#1c0060"], [322, "#2e0030"], [334, "#5c0038"]];
const shadeFor = (base) => {
  const [r, g, b] = rgb(base).map((v) => v / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  if (d < 0.2) return "#120040";
  const hue = (60 * (max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4) + 360) % 360;
  let best = SHADES[0], gap = 999;
  for (const s of SHADES) {
    const g2 = Math.min(Math.abs(hue - s[0]), 360 - Math.abs(hue - s[0]));
    if (g2 < gap) { gap = g2; best = s; }
  }
  return best[1];
};

const flat = (hex) => new THREE.MeshBasicMaterial({ color: hex });

// The card's face as a texture: the paper, a fine grain, and the printed lines read from the page itself,
// so the 3D card matches the flat one line for line.
function printCard(card, maxAniso) {
  const box = card.getBoundingClientRect();
  const s = Math.min(3, Math.max(2, (devicePixelRatio || 1) * 1.5));
  const c = document.createElement("canvas");
  c.width = Math.round(box.width * s); c.height = Math.round(box.height * s);
  const g = c.getContext("2d");
  g.fillStyle = PAPER; g.fillRect(0, 0, c.width, c.height);

  // grain: fine, and it never moves on its sheet
  const img = g.getImageData(0, 0, c.width, c.height), d = img.data;
  let seed = 91055;
  for (let i = 0; i < d.length; i += 4) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const n = ((seed >>> 16) & 255) / 255 - 0.5;
    d[i] += n * 16; d[i + 1] += n * 15; d[i + 2] += n * 13;
  }
  g.putImageData(img, 0, 0);

  g.scale(s, s);
  for (const el of card.querySelectorAll("[data-print]")) {
    const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
    const x = r.left - box.left, y = r.top - box.top;
    if (el.dataset.print === "mark") {
      g.fillStyle = cs.backgroundColor;
      g.beginPath(); g.roundRect(x, y, r.width, r.height, r.height / 2); g.fill();
      continue;
    }
    g.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    if ("letterSpacing" in g) g.letterSpacing = cs.letterSpacing === "normal" ? "0px" : cs.letterSpacing;
    g.fillStyle = cs.color;
    g.textBaseline = "alphabetic";
    const m = g.measureText(el.textContent);
    const asc = m.fontBoundingBoxAscent, desc = m.fontBoundingBoxDescent;
    g.fillText(el.textContent, x, y + (r.height - (asc + desc)) / 2 + asc);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

// A soft rounded patch of light, for the glow under each slab.
function glowTexture() {
  const c = document.createElement("canvas");
  c.width = 256; c.height = 256;
  const g = c.getContext("2d");
  g.filter = "blur(26px)";
  g.fillStyle = "#fff";
  g.beginPath(); g.roundRect(62, 76, 132, 104, 10); g.fill();
  return new THREE.CanvasTexture(c);
}

export function createScene({ canvas, card, keys }) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setClearColor(0x000000, 0);
  const scene3 = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 10, 20000);
  const deck = new THREE.Group();
  scene3.add(deck);
  // The glows are drawn first, in their own pass, so they light the ground and never tint a slab's flat top.
  const glowScene = new THREE.Scene();
  const glowDeck = new THREE.Group();
  glowScene.add(glowDeck);
  renderer.autoClear = false;

  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const glowGeo = new THREE.PlaneGeometry(1, 1);
  const glowTex = glowTexture();

  // The paper slab. Box faces are +x, -x, +y, -y, +z (the top), -z.
  const paperFace = new THREE.MeshBasicMaterial({ color: "#ffffff" });
  const paperSide = flat(PAPER_EDGE), paperLow = flat(mix(PAPER, PAPER_UNDER, 0.6));
  const paper = new THREE.Mesh(boxGeo, [paperSide, paperSide, paperSide, paperLow, paperFace, flat(PAPER_UNDER)]);
  deck.add(paper);

  // The coloured slabs, one per label.
  const slabs = keys.map((key) => {
    const shade = shadeFor(key);
    const lit = flat(mix(key, "#ffffff", 0.34)), dark = flat(mix(key, shade, 0.55));
    const mesh = new THREE.Mesh(boxGeo, [lit, lit, lit, dark, flat(key), flat(mix(key, shade, 0.7))]);
    const glow = new THREE.Mesh(glowGeo, new THREE.MeshBasicMaterial({ map: glowTex, color: key, transparent: true, depthWrite: false, opacity: 0 }));
    deck.add(mesh);
    glowDeck.add(glow);
    return { mesh, glow };
  });

  let W = 0, H = 0, cw = 0, ch = 0;     // viewport and card size, px
  const home = new THREE.Vector3();     // the card's centre in the world
  const away = new THREE.Vector3();     // where the deck's centre rests when open
  let endScale = 1, gap = 0;

  function resize() {
    W = innerWidth; H = innerHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    camera.position.set(0, 0, H / 2 / Math.tan(FOV * Math.PI / 360));
    camera.updateProjectionMatrix();

    // Measure the card where it rests (its settle animation may still be running).
    const lift = new DOMMatrixReadOnly(getComputedStyle(card).transform).m42 || 0;
    const r = card.getBoundingClientRect();
    cw = r.width; ch = r.height;
    home.set(r.left + cw / 2 - W / 2, H / 2 - (r.top - lift + ch / 2), 0);

    // Open: fit the diamond footprint and the height of the stack to the screen, with room for the labels.
    const narrow = W < 640;
    const footW = cw * Math.cos(SPIN) + ch * Math.abs(Math.sin(SPIN));
    const footH = (cw * Math.abs(Math.sin(SPIN)) + ch * Math.cos(SPIN)) * Math.cos(TILT);
    endScale = Math.min(1, (W * (narrow ? 0.5 : 0.4)) / footW);
    const room = H * (narrow ? 0.6 : 0.68) - footH * endScale;
    gap = Math.max(34, room / (keys.length * Math.abs(Math.sin(TILT)))) / endScale;
    away.set(W * (narrow ? -0.19 : -0.09), narrow ? 6 : -6, 0);

    paperFace.map?.dispose();
    paperFace.map = printCard(card, renderer.capabilities.getMaxAnisotropy());
    paperFace.needsUpdate = true;
    paper.scale.set(cw, ch, T_PAPER);
    for (const s of slabs) {
      s.mesh.scale.set(cw, ch, T_SLAB);
      s.glow.scale.set(cw * 1.9, ch * 2.4, 1);
    }
  }

  const corner = new THREE.Vector3();
  const CORNERS = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]];
  const toScreen = (v) => ({ x: (v.x * 0.5 + 0.5) * W, y: (-v.y * 0.5 + 0.5) * H });

  // Draw the open at p (0 to 1). `time` in seconds adds the small float once it rests open; pass 0 for a still.
  function render(p, time) {
    const turn = easeInOut(span(p, 0.08, 0.6));
    const rest = span(p, 0.9, 1);                    // how settled it is, for the idle float
    const sway = time ? Math.sin(time * 0.5) * 0.05 * rest : 0;

    deck.rotation.set(TILT * turn, 0, SPIN * turn + sway);
    deck.position.lerpVectors(home, away, turn);
    deck.scale.setScalar(1 + (endScale - 1) * turn);

    // At rest the slabs sit in one tight deck under the paper, whose top face is the plane z = 0.
    // Opening, each one leaves along the deck's normal, one after the other, and overshoots a little.
    const mid = keys.length / 2;
    const lift = (i) => {
      const a = 0.22 + i * 0.045;
      const e = easeOutBack(span(p, a, a + 0.36));
      const bob = time ? Math.sin(time * 1.1 + i * 0.9) * 5 * rest : 0;
      return (mid - i) * gap * e + bob;
    };
    paper.position.z = -T_PAPER / 2 + lift(0);
    slabs.forEach((s, k) => {
      const i = k + 1;
      const z = -T_PAPER - (k + 0.5) * T_SLAB + lift(i);
      s.mesh.position.z = z;
      s.glow.position.z = z - T_SLAB / 2 - 2;
      s.glow.material.opacity = 0.5 * span(p, 0.3 + k * 0.045, 0.62 + k * 0.045);
    });

    glowDeck.position.copy(deck.position);
    glowDeck.rotation.copy(deck.rotation);
    glowDeck.scale.copy(deck.scale);
    renderer.clear();
    renderer.render(glowScene, camera);
    renderer.clearDepth();
    renderer.render(scene3, camera);

    // Where each label's stem starts: the right-most corner of its slab's top face, on screen.
    const anchors = slabs.map((s) => {
      let best = { x: -1e9, y: 0 };
      for (const [x, y] of CORNERS) {
        corner.set(x, y, 0.5);
        s.mesh.localToWorld(corner).project(camera);
        const at = toScreen(corner);
        if (at.x > best.x) best = at;
      }
      return best;
    });
    corner.copy(deck.position).project(camera);
    return { anchors, hero: toScreen(corner) };
  }

  resize();
  return { render, resize };
}
