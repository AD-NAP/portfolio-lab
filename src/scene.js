// The 3D world: the card as a paper slab on top of a deck of coloured slabs. It is 3D from the first frame,
// so nothing is ever swapped for the card. Built to assets/scene.js with `npm run build`.
//
// The look follows the video studio's flat-vector 3D rules for flat-faced solids: unlit fills, three tones per
// body (top, lit side, shade side), no outline, a glow in the body's own hue. Every top face carries the same
// fine paper grain. The values are ported, not the code: the studio's components are React and Remotion.
//
// World units are CSS pixels and the camera is placed so the plane z = 0 maps 1:1 to the screen. That is what
// lets a slab land exactly on a page element (see `flights` in render).

import * as THREE from "three";

const PAPER = "#f6eedd";
const PAPER_EDGE = "#fffaf0";
const PAPER_UNDER = "#c9bda4";
const PAPER_GLOW = "#ffd9a0";
const FOV = 28;
const T_PAPER = 5;    // thickness of the paper slab, px
const T_SLAB = 11;    // thickness of a coloured slab, px
const T_LANDED = 2;   // a slab is almost flat when it lands on the page
const TILT = -62 * Math.PI / 180;   // the deck leans back, so its normal points up the screen
const SPIN = -34 * Math.PI / 180;   // and turns on its own normal, for the diamond view
const GRAIN_PX = 256;               // the grain tile covers this many CSS pixels

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const span = (p, a, b) => clamp((p - a) / (b - a));
const lerp = (a, b, k) => a + (b - a) * k;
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

// The card's print, on a clear sheet: every [data-print] element of the page's card, drawn where the page
// laid it out, at one texel per device pixel so it is as sharp as page text when the card faces the screen.
function printCard(card, maxAniso) {
  const box = card.getBoundingClientRect();
  const s = clamp(devicePixelRatio || 1, 1, 3);
  const c = document.createElement("canvas");
  c.width = Math.round(box.width * s); c.height = Math.round(box.height * s);
  const g = c.getContext("2d");
  g.scale(c.width / box.width, c.height / box.height);
  for (const el of card.querySelectorAll("[data-print]")) {
    const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
    const x = r.left - box.left, y = r.top - box.top;
    g.fillStyle = cs.getPropertyValue("--print").trim() || "#1c0d4a";
    if (el.dataset.print === "mark") {
      g.beginPath(); g.roundRect(x, y, r.width, r.height, r.height / 2); g.fill();
      continue;
    }
    g.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    if ("letterSpacing" in g) g.letterSpacing = cs.letterSpacing === "normal" ? "0px" : cs.letterSpacing;
    g.textBaseline = "alphabetic";
    const m = g.measureText(el.textContent);
    const asc = m.fontBoundingBoxAscent, desc = m.fontBoundingBoxDescent;
    const base = y + (r.height - (asc + desc)) / 2 + asc;
    g.fillText(el.textContent, x, base);
    if (el.dataset.print === "link") {
      const px = parseFloat(cs.fontSize);
      g.fillRect(x, base + px * 0.16, m.width, Math.max(1, px / 13));
    }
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

export function createScene({ canvas, card, keys, grain }) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setClearColor(0x000000, 0);
  renderer.autoClear = false;
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 10, 20000);
  // The glows are drawn first, in their own pass, so they light the ground and never tint a slab's flat top.
  const solids = new THREE.Scene(), glows = new THREE.Scene();

  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const planeGeo = new THREE.PlaneGeometry(1, 1);
  const glowTex = glowTexture();
  const grainMap = () => {
    const t = new THREE.CanvasTexture(grain);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = maxAniso;
    return t;
  };

  // A body is one slab: its box, the grain on its top face, and its glow. Box faces are +x, -x, +y, -y, +z (top), -z.
  const makeBody = (top, lit, dark, under, glowColor, thick) => {
    const map = grainMap();
    const mesh = new THREE.Mesh(boxGeo, [flat(lit), flat(lit), flat(lit), flat(dark), new THREE.MeshBasicMaterial({ color: top, map }), flat(under)]);
    const glow = new THREE.Mesh(planeGeo, new THREE.MeshBasicMaterial({ map: glowTex, color: glowColor, transparent: true, depthWrite: false, opacity: 0 }));
    solids.add(mesh); glows.add(glow);
    return { mesh, map, glow, thick };
  };

  const paper = makeBody(PAPER, PAPER_EDGE, mix(PAPER, PAPER_UNDER, 0.6), PAPER_UNDER, PAPER_GLOW, T_PAPER);
  // The print sits a hair above the paper's face, as its own clear sheet, so it can fade as the card lands.
  const printMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const print = new THREE.Mesh(planeGeo, printMat);
  print.position.z = 0.5;
  paper.mesh.add(print);

  const bodies = [paper, ...keys.map((key) => {
    const shade = shadeFor(key);
    return makeBody(key, mix(key, "#ffffff", 0.34), mix(key, shade, 0.55), mix(key, shade, 0.7), key, T_SLAB);
  })];
  const n = keys.length;

  let W = 0, H = 0, cw = 0, ch = 0;     // viewport and card size, px
  const home = new THREE.Vector3();     // the card's centre in the world
  const away = new THREE.Vector3();     // where the deck's centre rests when open
  const mark = new THREE.Vector3();     // where the small deck waits once the page scrolls
  let endScale = 1, gap = 0, markScale = 0.2, markGap = 0;
  let footW = 1;

  const world = (x, y, out) => out.set(x - W / 2, H / 2 - y, 0);   // a screen point, on the plane z = 0

  function resize() {
    W = innerWidth; H = innerHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    camera.position.set(0, 0, H / 2 / Math.tan(FOV * Math.PI / 360));
    camera.updateProjectionMatrix();

    const r = card.getBoundingClientRect();
    cw = r.width; ch = r.height;
    world(r.left + cw / 2, r.top + scrollY + ch / 2, home);

    // Open: fit the diamond footprint and the height of the stack to the screen, with room for the labels.
    const narrow = W < 640;
    footW = cw * Math.cos(SPIN) + ch * Math.abs(Math.sin(SPIN));
    const footH = (cw * Math.abs(Math.sin(SPIN)) + ch * Math.cos(SPIN)) * Math.cos(TILT);
    endScale = Math.min(1, (W * (narrow ? 0.5 : 0.4)) / footW);
    const room = H * (narrow ? 0.6 : 0.68) - footH * endScale;
    gap = Math.max(34, room / (n * Math.abs(Math.sin(TILT)))) / endScale;
    away.set(W * (narrow ? -0.19 : -0.09), narrow ? 6 : -6, 0);

    printMat.map?.dispose();
    printMat.map = printCard(card, maxAniso);
    printMat.needsUpdate = true;
  }

  // Where the small deck waits while the page scrolls: a centre and a width, in screen pixels.
  function setMarker({ cx, cy, w }) {
    world(cx, cy, mark);
    markScale = w / footW;
    markGap = 13 / (markScale * Math.abs(Math.sin(TILT)));
  }

  const deckQ = new THREE.Quaternion(), flatQ = new THREE.Quaternion(), euler = new THREE.Euler();
  const deckPos = new THREE.Vector3(), normal = new THREE.Vector3(), to = new THREE.Vector3(), corner = new THREE.Vector3();
  const CORNERS = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]];
  const toScreen = (v) => ({ x: (v.x * 0.5 + 0.5) * W, y: (-v.y * 0.5 + 0.5) * H });

  // Draw one frame.
  //   p        0 to 1, the open: the card, then the deck taken apart
  //   hero     0 to 1, how far the open deck has shrunk to its marker as the page scrolls
  //   flights  per body (the paper first): { f, x, y, w, h }, f from 0 (in the deck) to 1 (landed on that screen rect)
  //   tiltX/Y  radians, the card leaning toward the pointer
  //   intro    0 to 1, the card arriving on load
  //   time     seconds, for the small float; 0 for a still
  function render({ p = 0, hero = 0, flights = [], tiltX = 0, tiltY = 0, intro = 1, time = 0 }) {
    const turn = easeInOut(span(p, 0.08, 0.6));
    const shrink = easeInOut(hero);
    const rest = span(p, 0.9, 1) * (1 - shrink);     // how settled the open deck is, for the idle float
    const sway = time ? Math.sin(time * 0.5) * 0.05 * rest : 0;
    const closed = 1 - turn;

    euler.set(TILT * turn + tiltX * closed, tiltY * closed, SPIN * turn + sway);
    deckQ.setFromEuler(euler);
    deckPos.lerpVectors(home, away, turn).lerp(mark, shrink);
    deckPos.y += (1 - intro) * 16;
    const scale = lerp(1 + (endScale - 1) * turn, markScale, shrink);
    const spread = lerp(gap, markGap, shrink);
    normal.set(0, 0, 1).applyQuaternion(deckQ);

    // In the deck: at rest the slabs sit tight under the paper, whose top face is the plane z = 0.
    // Opening, each one leaves along the deck's normal, one after the other, and overshoots a little.
    let under = 0;
    bodies.forEach((b, i) => {
      const a = 0.22 + i * 0.04;
      const out = easeOutBack(span(p, a, a + 0.36));
      const bob = time ? Math.sin(time * 1.1 + i * 0.9) * 5 * rest : 0;
      const z = -under - b.thick / 2 + (n / 2 - i) * spread * out + bob;
      under += b.thick;

      b.mesh.position.copy(deckPos).addScaledVector(normal, z * scale);
      b.mesh.quaternion.copy(deckQ);
      b.mesh.scale.set(cw * scale, ch * scale, b.thick * scale);
      let grainW = cw, grainH = ch, glow = i === 0 ? 0.42 * intro * lerp(1, 0.5, turn) : 0.5 * span(p, 0.3 + i * 0.04, 0.62 + i * 0.04);
      let gone = 0;

      // In flight: from its place in the deck to a rectangle on the page, turning flat as it goes.
      const fl = flights[i];
      if (fl && fl.f > 0) {
        const e = easeInOut(fl.f);
        world(fl.x + fl.w / 2, fl.y + fl.h / 2, to);
        to.z = -T_LANDED / 2 + Math.sin(Math.PI * e) * 90;       // it arcs toward the viewer on the way
        b.mesh.position.lerp(to, e);
        b.mesh.quaternion.slerp(flatQ, e);
        b.mesh.scale.set(lerp(cw * scale, fl.w, e), lerp(ch * scale, fl.h, e), lerp(b.thick * scale, T_LANDED, e));
        grainW = lerp(cw, fl.w, e); grainH = lerp(ch, fl.h, e);
        glow *= 1 - span(e, 0, 0.3);        // a glow belongs to the dark ground, not to the paper it flies over
        gone = e;
      }
      b.mesh.visible = !(fl && fl.f >= 1);
      b.map.repeat.set(grainW / GRAIN_PX, grainH / GRAIN_PX);     // the grain keeps its size on the sheet
      b.glow.visible = b.mesh.visible && glow > 0.003;
      b.glow.position.copy(b.mesh.position).addScaledVector(normal, -(b.thick / 2 + 2) * scale);
      b.glow.quaternion.copy(b.mesh.quaternion);
      b.glow.scale.set(b.mesh.scale.x * 1.9, b.mesh.scale.y * 2.4, 1);
      b.glow.material.opacity = glow;
      if (i === 0) { printMat.opacity = 1 - span(gone, 0.05, 0.5); print.visible = printMat.opacity > 0; }
    });

    renderer.clear();
    renderer.render(glows, camera);
    renderer.clearDepth();
    renderer.render(solids, camera);

    // Where each label's stem starts: the right-most corner of its slab's top face, on screen.
    const anchors = bodies.slice(1).map((b) => {
      let best = { x: -1e9, y: 0 };
      for (const [x, y] of CORNERS) {
        corner.set(x, y, 0.5);
        b.mesh.localToWorld(corner).project(camera);
        const at = toScreen(corner);
        if (at.x > best.x) best = at;
      }
      return best;
    });
    corner.copy(deckPos).project(camera);
    return { anchors, hero: toScreen(corner) };
  }

  resize();
  setMarker({ cx: W - 60, cy: H - 80, w: 64 });
  return { render, resize, setMarker };
}
