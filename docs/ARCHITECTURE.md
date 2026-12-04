# Architecture

High-level view only. Decisions that are hard to reverse are in [ADR.md](ADR.md).

## Goal

Find out whether a paper card in a flat-vector 3D world is the right look for the portfolio, before changing the real site.

## Files

| File | Job |
|---|---|
| `index.html` | The card, the bar, and the five labels, all as real text and links. |
| `assets/styles.css` | The ground, the paper, the pills. Colours are tokens in `:root`. |
| `assets/main.js` | Drives the open: input, the clock, and `render(p)` for the page's DOM. Draws the stars on a 2D canvas. |
| `src/scene.js` | The 3D scene (three.js). Source for `assets/scene.js`. |
| `assets/scene.js` | Built by `npm run build` and committed, so GitHub Pages needs no build. Never edited by hand. |
| `tools/serve.mjs`, `tools/check.mjs` | Local server and the screenshot check. |

## One number drives everything

`p` goes from 0 (the card) to 1 (the card taken apart). `render(p)` in `main.js` and `render(p, time)` in the scene draw any moment of it. The clock moves a linear `t` toward 0 or 1 over 2.2s and eases it into `p`, so turning round mid-way just reverses. `?p=0.5` freezes it for a screenshot.

| p | What happens |
|---|---|
| 0 to 0.1 | The card's links and the hint fade. |
| 0.08 to 0.6 | The deck leans back 62 degrees, turns 34 degrees, moves left and shrinks to fit. |
| 0.22 to 0.8 | The layers leave along the deck's normal, one after another, with a small overshoot. Their glows come up. |
| 0.56 to 1 | The labels arrive one at a time: stem first, then the pill unfurls. |
| 0.62 to 0.86 | The bar arrives with the name and contact links. |

At rest open, the layers float a few pixels. That stops under reduced motion.

## The handover from flat to 3D

The card at rest is DOM, so its text is sharp and its links work. The 3D copy only shows while `p > 0`.

- World units are CSS pixels. The camera sits at the distance where the plane z = 0 maps 1:1 to the screen, so the 3D card starts exactly on top of the flat one.
- The 3D card's face is a canvas texture printed from the DOM: each `[data-print]` element is drawn at its measured position with its computed font.
- Labels are DOM. The scene returns the screen position of each slab's right-most corner and `main.js` places the pills there.

## The look

Ported values, not code, from the video studio's flat-vector 3D look: the ground gradient, star colours, key colours, the shade table, and the pill and stem proportions. Slabs are unlit boxes with three flat tones (top, lit side, shade side) and no outline. Glows are drawn in their own pass before the slabs, so they light the ground and never tint a flat top. The paper keeps its own rules: fine grain, a lit lip upper left, a pale cut edge and a shadow lower right.

## Fallbacks

- **No WebGL, or the bundle fails:** the card stays a card with its links. The hint is hidden and input does nothing.
- **Reduced motion:** the open jumps between its two states and nothing floats.

## Hosting

GitHub Pages from `main`. `.nojekyll` serves the files as they are. All asset paths are relative, because the site lives under a project subpath. `robots: noindex` keeps the experiment out of search.
