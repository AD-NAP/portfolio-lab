// The look, shared by the deck (scene.js) and the set pieces (pieces.js): easing, colour mixing, the shade table,
// flat materials and the glow. Values ported from the video studio's flat-vector 3D look.

import * as THREE from "three";

export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const span = (p, a, b) => clamp((p - a) / (b - a));
export const lerp = (a, b, k) => a + (b - a) * k;
export const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
export const easeOutBack = (x) => 1 + 2.2 * Math.pow(x - 1, 3) + 1.2 * Math.pow(x - 1, 2);   // a small overshoot, then settle

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export const mix = (a, b, k) => {
  const x = rgb(a), y = rgb(b);
  return "#" + x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, "0")).join("");
};

// The shade for a base colour: a deep tone of its own hue family, so shaded sides stay saturated.
const SHADES = [[10, "#4a0008"], [16, "#6e0800"], [32, "#6a1e00"], [42, "#7a2c00"], [173, "#00303a"], [212, "#06125a"], [262, "#1c0060"], [322, "#2e0030"], [334, "#5c0038"]];
export const shadeFor = (base) => {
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

export const flat = (hex) => new THREE.MeshBasicMaterial({ color: hex });

// A soft rounded patch of light, for the glow under each slab.
export function glowTexture() {
  const c = document.createElement("canvas");
  c.width = 256; c.height = 256;
  const g = c.getContext("2d");
  g.filter = "blur(26px)";
  g.fillStyle = "#fff";
  g.beginPath(); g.roundRect(62, 76, 132, 104, 10); g.fill();
  return new THREE.CanvasTexture(c);
}

