/* portfolio-lab: drives the open.
   One number, p, goes from 0 (the card) to 1 (the card taken apart). render(p) draws any moment of it,
   so the open can play, reverse mid-way, or be frozen with ?p=0.5 for a screenshot.
   The 3D scene (assets/scene.js, built from src/scene.js) loads after the card is on screen.
   Without WebGL the card simply stays a card. */
(function () {
  "use strict";

  var root = document.documentElement;
  var card = document.querySelector(".card");
  var labels = Array.prototype.slice.call(document.querySelectorAll(".label"));
  var params = new URLSearchParams(location.search);
  var frozen = params.has("p") ? Math.max(0, Math.min(1, parseFloat(params.get("p")) || 0)) : null;
  var reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var DURATION = 2200; // ms, card to fully open

  var scene = null;   // set once the 3D scene is ready
  var t = 0;          // linear time through the open, 0 to 1
  var target = 0;     // where t is heading: 0 or 1
  var last = 0;       // timestamp of the previous frame
  var running = false;

  var clamp = function (v) { return Math.max(0, Math.min(1, v)); };
  var span = function (p, a, b) { return clamp((p - a) / (b - a)); };          // p's progress through a to b
  var easeInOut = function (x) { return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
  var easeOut = function (x) { return 1 - Math.pow(1 - x, 3); };

  // ---------- stars: drawn once, on a plain 2D canvas, so they are there with or without WebGL ----------
  function drawStars() {
    var c = document.getElementById("stars");
    var dpr = Math.min(devicePixelRatio || 1, 2);
    var w = innerWidth, h = innerHeight + 30;
    c.width = w * dpr; c.height = h * dpr;
    var g = c.getContext("2d");
    g.scale(dpr, dpr);
    var seed = 20261204;
    var rnd = function () { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    var n = Math.round(w * h / 5200);
    for (var i = 0; i < n; i++) {
      var x = rnd() * w, y = rnd() * h, k = rnd();
      if (k > .965) {            // a sparkle: a small four-point star
        var r = 3 + rnd() * 3;
        g.fillStyle = "#4b2aa8";
        g.beginPath();
        g.moveTo(x, y - r); g.quadraticCurveTo(x, y, x + r, y); g.quadraticCurveTo(x, y, x, y + r);
        g.quadraticCurveTo(x, y, x - r, y); g.quadraticCurveTo(x, y, x, y - r);
        g.fill();
      } else {
        g.fillStyle = k > .5 ? "#2a5aa0" : "#1a3a78";
        g.beginPath(); g.arc(x, y, .6 + rnd() * 1.1, 0, 7); g.fill();
      }
    }
  }

  // ---------- render: every part of the page for one value of p ----------
  function render(p, now) {
    root.style.setProperty("--foot", String(1 - span(p, 0, .1)));
    root.style.setProperty("--bar", String(easeOut(span(p, .62, .86))));
    root.style.setProperty("--drift", String(p));
    root.classList.toggle("is-moving", p > 0);
    root.classList.toggle("is-open", p >= .1);
    root.classList.toggle("is-labelled", p > .5);
    root.classList.toggle("is-barred", p > .62);

    if (!scene) return;
    var out = scene.render(p, frozen === null && !reduced ? now / 1000 : 0);
    root.style.setProperty("--hero-x", out.hero.x + "px");
    root.style.setProperty("--hero-y", out.hero.y + "px");

    // The labels arrive one at a time: the stem first, then the pill unfurls from it.
    for (var i = 0; i < labels.length; i++) {
      var a = .56 + i * .075, el = labels[i], at = out.anchors[i];
      el.style.setProperty("--stem", String(easeOut(span(p, a, a + .04))));
      el.style.setProperty("--pill", String(easeOut(span(p, a + .035, a + .12))));
      el.style.transform = "translate(" + (at.x + 10) + "px," + at.y + "px)";
    }
  }

  // ---------- the clock: t moves toward its target, p is t eased ----------
  function frame(now) {
    var dt = Math.min(now - last, 50); last = now;
    if (t !== target) {
      var step = dt / DURATION;
      t = target > t ? Math.min(target, t + step) : Math.max(target, t - step);
    }
    render(easeInOut(t), now);
    // Keep drawing while it moves, and while it rests open (the layers float a little).
    if (t !== target || (t === 1 && !reduced && scene)) requestAnimationFrame(frame);
    else running = false;
  }
  function go(to) {
    if (frozen !== null || !scene) return;
    target = to;
    if (reduced) { t = to; render(t, 0); return; }
    if (!running) { running = true; last = performance.now(); requestAnimationFrame(frame); }
  }
  var open = function () { go(1); };
  var close = function () { go(0); };

  // ---------- input: any move down opens, any move up closes ----------
  addEventListener("wheel", function (e) {
    if (Math.abs(e.deltaY) < 4) return;
    if (e.deltaY > 0) open(); else close();
  }, { passive: true });

  var touchY = null;
  addEventListener("touchstart", function (e) { touchY = e.touches[0].clientY; }, { passive: true });
  addEventListener("touchmove", function (e) {
    if (touchY === null) return;
    var dy = e.touches[0].clientY - touchY;
    if (Math.abs(dy) < 24) return;
    if (dy < 0) open(); else close();
    touchY = null;
  }, { passive: true });

  addEventListener("keydown", function (e) {
    if (e.target.closest("a, button, input, textarea")) return;
    if (e.key === " " || e.key === "PageDown" || e.key === "ArrowDown" || e.key === "End") { e.preventDefault(); open(); }
    if (e.key === "PageUp" || e.key === "ArrowUp" || e.key === "Home" || e.key === "Escape") { e.preventDefault(); close(); }
  });

  document.querySelector(".hint").addEventListener("click", function () {
    open();
    document.querySelector(".bar__close").focus({ preventScroll: true });
  });
  document.querySelector(".bar__close").addEventListener("click", function () {
    close();
    document.querySelector(".hint").focus({ preventScroll: true });
  });

  // ---------- start ----------
  drawStars();
  render(0, 0);

  var fontsReady = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
  Promise.all([import("./scene.js"), fontsReady]).then(function (r) {
    scene = r[0].createScene({
      canvas: document.getElementById("scene"),
      card: card,
      keys: labels.map(function (l) { return l.style.getPropertyValue("--key").trim(); })
    });
    window.__lab = { ready: true };
    if (frozen !== null) { t = target = frozen; render(frozen, 0); }
  }).catch(function (err) {
    // No WebGL, or the bundle did not load: the card stays a card, with its links.
    console.warn("3D scene unavailable:", err && err.message);
    root.classList.add("no-3d");
    window.__lab = { ready: false };
  });

  var resizeTimer;
  addEventListener("resize", function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      drawStars();
      if (scene) { scene.resize(); render(easeInOut(t), performance.now()); }
    }, 120);
  });
})();
