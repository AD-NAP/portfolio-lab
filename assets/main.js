/* portfolio-lab: drives the page.

   Two kinds of motion, kept apart:
   1. The open is "press play". One number, p, goes from 0 (the card) to 1 (the deck taken apart). Any scroll
      starts it, the page is locked while it plays, and it can reverse mid-way.
   2. Everything after follows the scrollbar. The open deck shrinks to a small marker, and each layer flies out
      of it and lands on its section as that section comes up the screen.

   The 3D scene (assets/scene.js, built from src/scene.js) draws the card from the first frame. Without WebGL
   the page is a plain card followed by plain sections. ?p=0.5 freezes the open for a screenshot. */
(function () {
  "use strict";

  var root = document.documentElement;
  var card = document.querySelector(".card");
  var hint = document.querySelector(".hint");
  var closeButton = document.querySelector(".bar__close");
  var labels = Array.prototype.slice.call(document.querySelectorAll(".label"));
  var lands = Array.prototype.slice.call(document.querySelectorAll("[data-land]"));   // where each body lands, the paper first
  var params = new URLSearchParams(location.search);
  var frozen = params.has("p") ? Math.max(0, Math.min(1, parseFloat(params.get("p")) || 0)) : null;
  var reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var flying = !reduced && lands.length > 0;    // do the layers fly to their sections?
  var DURATION = 2200;                          // ms, card to fully open

  var scene = null;          // set once the 3D scene is ready
  var readyAt = 0;           // when it became ready, for the card's arrival
  var t = 0, target = 0;     // linear time through the open, and where it is heading
  var last = 0;
  var closing = false;       // "See my card again" was asked for while scrolled down
  var lastScrollAt = 0;      // so the tail of a flick to the top does not also close the card
  var tilt = { x: 0, y: 0, tx: 0, ty: 0 };
  var rects = [];            // page positions of the landing spots
  var pieces = null;         // the set pieces' renderer, once it is ready
  var shows = Array.prototype.slice.call(document.querySelectorAll(".piece")).map(function (el) {
    return { name: el.dataset.piece, view: el.querySelector(".piece__view"), canvas: el.querySelector("canvas"),
      tags: Array.prototype.slice.call(el.querySelectorAll(".tag")), top: 0, w: 0, h: 0, widths: [] };
  });
  var H = innerHeight;

  var clamp = function (v) { return Math.max(0, Math.min(1, v)); };
  var span = function (p, a, b) { return clamp((p - a) / (b - a)); };
  var easeInOut = function (x) { return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
  var easeOut = function (x) { return 1 - Math.pow(1 - x, 3); };

  // ---------- the paper grain: one tile, shared by the page's sheets (CSS) and the slabs (WebGL) ----------
  function makeGrain() {
    var c = document.createElement("canvas");
    c.width = c.height = 256;
    var g = c.getContext("2d"), img = g.createImageData(256, 256), d = img.data, seed = 91055;
    for (var i = 0; i < d.length; i += 4) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      var v = 241 + ((seed >>> 16) & 255) / 255 * 14;   // near white, so multiplying by it only dusts the colour
      d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    root.style.setProperty("--grain", "url(" + c.toDataURL("image/png") + ")");
    return c;
  }

  // ---------- stars: drawn once, on a plain 2D canvas, so they are there with or without WebGL ----------
  function drawStars() {
    var c = document.getElementById("stars");
    var dpr = Math.min(devicePixelRatio || 1, 2);
    var w = innerWidth, h = innerHeight + 60;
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

  // ---------- layout: where things are on the page, measured once and after every resize ----------
  function measure() {
    H = innerHeight;
    var maxScroll = Math.max(0, root.scrollHeight - H);
    rects = lands.map(function (el) {
      var r = el.getBoundingClientRect(), top = r.top + scrollY;
      // A layer has landed when its spot is 40% down the screen, or as high as the page lets it get.
      var landAt = Math.max(H * .4, top - maxScroll + H * .05);
      return { x: r.left, top: top, w: r.width, h: r.height, landAt: landAt, sheet: el.closest(".sheet") };
    });
    shows.forEach(function (sh) {
      var r = sh.view.getBoundingClientRect();
      sh.top = r.top + scrollY; sh.w = sh.view.clientWidth; sh.h = r.height;
      sh.widths = sh.tags.map(function (tag) { return tag.offsetWidth; });
    });
    if (!scene) return;
    scene.resize();
    // The small deck waits in the left margin when there is one, else in the free corner of the bar.
    var margin = rects.length ? rects[0].x : 0;
    if (margin >= 170) scene.setMarker({ cx: margin / 2, cy: H / 2, w: Math.min(170, margin - 50) });
    else scene.setMarker({ cx: innerWidth - 44, cy: document.querySelector(".bar").getBoundingClientRect().bottom - 30, w: 46 });
  }

  // ---------- draw: every part of the page for one moment ----------
  function draw(p, now) {
    var y = scrollY;
    var hero = lands.length ? clamp(y / (H * .55)) : 0;    // how far the open deck has shrunk to its marker
    root.style.setProperty("--foot", String(1 - span(p, 0, .1)));
    root.style.setProperty("--bar", String(easeOut(span(p, .62, .86))));
    root.style.setProperty("--labels", String(1 - clamp(hero * 4)));
    root.style.setProperty("--drift", String(p + y / H * .5));
    root.classList.toggle("is-open", p >= .1);
    root.classList.toggle("is-labelled", p > .5 && hero < .25);
    root.classList.toggle("is-barred", p > .62);
    root.classList.toggle("is-scrolled", y > 8);
    if (!scene) return;

    var flights = [];
    if (flying) {
      for (var i = 0; i < rects.length; i++) {
        var r = rects[i], top = r.top - y;
        var f = p < 1 ? 0 : clamp((r.landAt + H * .55 - top) / (H * .55));
        flights.push({ f: f, x: r.x, y: top, w: r.w, h: r.h });
        r.sheet.classList.toggle("is-landed", f >= 1);
      }
    } else if (reduced) {
      root.style.setProperty("--scene", String(1 - clamp(hero * 3)));   // no flights: the deck just leaves
    }

    drawPieces(y, now);

    var still = frozen !== null || reduced;
    var out = scene.render({
      p: p, hero: hero, flights: flights,
      tiltX: tilt.x, tiltY: tilt.y,
      intro: still ? 1 : easeOut(clamp((now - readyAt) / 700)),
      time: still ? 0 : now / 1000
    });
    root.style.setProperty("--hero-x", out.hero.x + "px");
    root.style.setProperty("--hero-y", out.hero.y + "px");

    // The labels arrive one at a time: the stem first, then the pill unfurls from it.
    for (var k = 0; k < labels.length; k++) {
      var a = .56 + k * .07, el = labels[k], at = out.anchors[k];
      el.style.setProperty("--stem", String(easeOut(span(p, a, a + .04))));
      el.style.setProperty("--pill", String(easeOut(span(p, a + .035, a + .12))));
      el.style.transform = "translate(" + (at.x + 10) + "px," + at.y + "px)";
    }
  }

  // ---------- the set pieces: each is scrubbed by its own trip up the screen ----------
  function drawPieces(y, now) {
    if (!pieces) return;
    for (var i = 0; i < shows.length; i++) {
      var sh = shows[i], top = sh.top - y;
      if (top > H || top + sh.h < 0 || !sh.h) continue;                 // out of view: not drawn
      // q is 0 as the piece's top enters at the bottom of the screen and 1 once it is a third of the way down.
      var q = reduced ? 1 : clamp((H * .92 - top) / (H * .6));
      var at = pieces.draw(i, q, reduced ? 0 : now / 1000);
      for (var k = 0; k < sh.tags.length && k < at.length; k++) {
        var tag = sh.tags[k], a = parseFloat(tag.dataset.at), w = sh.widths[k];
        var left = Math.max(4, Math.min(sh.w - w - 4, at[k].x - w / 2));   // keep the pill inside the window
        tag.style.setProperty("--stem", String(easeOut(span(q, a, a + .06))));
        tag.style.setProperty("--pill", String(easeOut(span(q, a + .05, a + .16))));
        tag.style.setProperty("--dx", (at[k].x - left - w / 2) + "px");     // and the stem on the thing it names
        tag.style.transform = "translate(" + left + "px," + at[k].y + "px)" + (tag.classList.contains("tag--below") ? "" : " translateY(-100%)");
      }
    }
  }

  // ---------- the clock ----------
  function setLocked(on) {
    if (root.classList.contains("is-locked") === on) return;
    root.classList.toggle("is-locked", on);      // closed: the sheets are out of the page, so there is nothing to scroll to
    if (!on) measure();
  }

  function frame(now) {
    var dt = Math.min(now - last, 50); last = now;
    if (closing && scrollY <= 0) { closing = false; setLocked(true); target = 0; }
    if (t !== target) {
      var step = dt / DURATION;
      t = target > t ? Math.min(target, t + step) : Math.max(target, t - step);
      if (t === 1) setLocked(false);      // open: from here the page scrolls
    }
    var k = Math.min(1, dt / 110);        // the card leans toward the pointer, and eases back
    tilt.x += (tilt.tx - tilt.x) * k; tilt.y += (tilt.ty - tilt.y) * k;
    draw(easeInOut(t), now);
    requestAnimationFrame(frame);
  }

  function open() {
    if (frozen !== null || !scene || target === 1) return;
    target = 1;
    if (reduced) { t = 1; setLocked(false); }
  }
  function close() {
    if (frozen !== null || !scene || target === 0) return;
    if (scrollY > 0) { closing = true; scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" }); return; }
    setLocked(true);
    target = 0;
    if (reduced) t = 0;
  }
  // Open at once, with no animation: for a visitor who arrives on a #link or tabs past the card.
  function jumpOpen() { t = target = 1; closing = false; setLocked(false); }

  // ---------- input: on the card any move down opens; at the very top any move up closes ----------
  var atTop = function () { return scrollY <= 0 && performance.now() - lastScrollAt > 400; };
  addEventListener("scroll", function () { if (scrollY > 0) lastScrollAt = performance.now(); }, { passive: true });

  addEventListener("wheel", function (e) {
    if (Math.abs(e.deltaY) < 4) return;
    if (e.deltaY > 0) { if (t < 1) open(); }
    else if (t < 1 || atTop()) close();
  }, { passive: true });

  var touchY = null;
  addEventListener("touchstart", function (e) { touchY = e.touches[0].clientY; }, { passive: true });
  addEventListener("touchmove", function (e) {
    if (touchY === null) return;
    var dy = e.touches[0].clientY - touchY;
    if (Math.abs(dy) < 24) return;
    if (dy < 0) { if (t < 1) open(); }
    else if (t < 1 || atTop()) close();
    touchY = null;
  }, { passive: true });

  addEventListener("keydown", function (e) {
    if (e.target.closest("a, button, input, textarea, summary")) return;
    var down = e.key === " " || e.key === "PageDown" || e.key === "ArrowDown" || e.key === "End";
    var up = e.key === "PageUp" || e.key === "ArrowUp" || e.key === "Home" || e.key === "Escape";
    if (down && t < 1 && scene) { e.preventDefault(); open(); }
    if (up && scene && (t < 1 || atTop()) && target === 1) { e.preventDefault(); close(); }
  });

  // A focused link must never be hidden behind a closed card.
  addEventListener("focusin", function (e) {
    if (scene && t < 1 && target === 0 && !e.target.closest(".card, .hint")) jumpOpen();
  });

  hint.addEventListener("click", function () { open(); closeButton.focus({ preventScroll: true }); });
  closeButton.addEventListener("click", function () { close(); hint.focus({ preventScroll: true }); });

  // The card leans a little toward the mouse. Touch has no hover, so phones do not get this.
  addEventListener("pointermove", function (e) {
    if (e.pointerType !== "mouse" || reduced || t > 0) { tilt.tx = tilt.ty = 0; return; }
    var r = card.getBoundingClientRect(), pad = 60;
    if (e.clientX < r.left - pad || e.clientX > r.right + pad || e.clientY < r.top - pad || e.clientY > r.bottom + pad) { tilt.tx = tilt.ty = 0; return; }
    var nx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2), ny = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
    tilt.ty = Math.max(-1, Math.min(1, nx)) * .13;      // radians: about 7 degrees at the card's edge
    tilt.tx = Math.max(-1, Math.min(1, ny)) * .11;
  }, { passive: true });
  document.addEventListener("pointerleave", function () { tilt.tx = tilt.ty = 0; });

  // ---------- start ----------
  var grain = makeGrain();
  drawStars();
  setLocked(true);

  var fontsReady = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
  var late = new Promise(function (_, no) { setTimeout(function () { no(new Error("timed out")); }, 10000); });
  Promise.race([Promise.all([import("./scene.js"), fontsReady]), late]).then(function (r) {
    root.classList.add("has-3d");       // from here the flat card steps aside: its text stays, unseen, for focus and clicks
    if (flying) root.classList.add("has-flights");
    scene = r[0].createScene({
      canvas: document.getElementById("scene"),
      card: card,
      keys: labels.map(function (l) { return l.style.getPropertyValue("--key").trim(); }),
      grain: grain
    });
    // The set pieces get their own renderer. If WebGL will not give a second one, the flat charts stay.
    try {
      pieces = r[0].createPieces(shows.map(function (sh) { return { name: sh.name, canvas: sh.canvas }; }));
      root.classList.add("has-pieces");
    } catch (err) { console.warn("Set pieces unavailable:", err && err.message); }
    measure();
    var hashed = location.hash.length > 1 && document.getElementById(location.hash.slice(1));
    if (frozen !== null) { t = target = frozen; setLocked(frozen < 1); }
    else if (hashed) { jumpOpen(); hashed.scrollIntoView(); }
    readyAt = last = performance.now();
    requestAnimationFrame(frame);
    window.__lab = {
      ready: true,
      // For the check: each landing spot, and the scroll position at which its layer has just landed.
// Each set piece's place on the page, and the screen height, so the check can scroll one to any q.
      shows: function () { return shows.map(function (sh) { return { name: sh.name, top: sh.top, h: sh.h }; }); },
      H: function () { return H; },
      spots: function () { return rects.map(function (r) { return { x: r.x, top: r.top, w: r.w, h: r.h, landY: r.top - r.landAt }; }); }
    };
  }).catch(function (err) {
    // No WebGL, or the bundle did not load: a plain card, then plain sections.
    console.warn("3D scene unavailable:", err && err.message);
    root.classList.add("no-3d");
    setLocked(false);
    window.__lab = { ready: false };
  });

  var resizeTimer;
  var remeasure = function () { clearTimeout(resizeTimer); resizeTimer = setTimeout(function () { drawStars(); measure(); }, 120); };
  addEventListener("resize", remeasure);
  // A section that opens ("Read the full story") moves everything below it.
  document.addEventListener("toggle", function () { measure(); }, true);
})();
