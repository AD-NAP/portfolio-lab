# Decision records

## 0001: A separate repo for the experiment

- Date: 2026-12-04
- Status: accepted

**Context.** The portfolio's own rules ask for one accent, restrained motion and the drawing-sheet story. The new direction (paper plus a flat-vector 3D world, many colours, more motion) breaks all three, and the portfolio has unmerged work on `feat/sg-touch`.

**Decision.** Try the direction in its own repo, `portfolio-lab`. Nothing in `portfolio` changes until the look is judged.

**Consequences.** Content is copied by hand from the portfolio (the card's lines, the links). If the direction is kept, it moves into `portfolio` as a new version and this repo is archived.

## 0002: Paper is DOM, the world is WebGL

- Date: 2026-12-04
- Status: accepted

**Context.** The portfolio's earlier 3D card flip was retired because CSS 3D blurred the text. The card must stay readable, focusable and linkable.

**Decision.** The card at rest, the labels and the bar are DOM. three.js draws only the moving deck, and takes over from the flat card at the same pixels. The scene is one committed bundle built with esbuild, loaded after the card is on screen.

**Consequences.** About 520 KB of script (about 135 KB gzipped) that the card does not wait for. Without WebGL the card still works. The printed face is a texture, so it must be redrawn on resize.

## 0003: Port the look's values, not its code

- Date: 2026-12-04
- Status: accepted

**Context.** The flat-vector 3D look lives in video-studio-code as React components for Remotion.

**Decision.** Copy the values (palette, shade table, label proportions, draw order) into plain three.js. Do not bring React or Remotion into the site.

**Consequences.** The two can drift. If the look's values change in the studio, they are updated here by hand.

## 0004: Dark only, for now

- Date: 2026-12-04
- Status: accepted

**Context.** The portfolio requires a light and a dark theme.

**Decision.** The experiment has the navy ground only. A light theme (the look's pastel ground) is decided once the direction is kept.
