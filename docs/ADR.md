# Decision records

## 0001: A separate repo for the experiment

- Date: 2026-12-04
- Status: accepted

**Context.** The portfolio's own rules ask for one accent, restrained motion and the drawing-sheet story. The new direction (paper plus a flat-vector 3D world, many colours, more motion) breaks all three, and the portfolio has unmerged work on `feat/sg-touch`.

**Decision.** Try the direction in its own repo, `portfolio-lab`. Nothing in `portfolio` changes until the look is judged.

**Consequences.** Content is copied by hand from the portfolio (the card's lines, the links). If the direction is kept, it moves into `portfolio` as a new version and this repo is archived.

## 0002: Paper is DOM, the world is WebGL

- Date: 2026-12-04
- Status: superseded by 0005 for the card. Still holds for the labels, the bar and the sections.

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

## 0005: The card is 3D from the first frame

- Date: 2026-12-04
- Status: accepted
- Supersedes: 0002, for the card

**Context.** Under 0002 the card was DOM at rest and swapped to its 3D copy when the open began. I could see the swap: a slight lag, a change in the paper's colour, and my name shifting by a few pixels.

**Decision.** The scene draws the card from the start, so nothing is ever swapped. The page's own card stays in place with transparent text, for focus, clicks and screen readers. Its print is a texture at one texel per device pixel. The card is hidden until the scene is ready, and the flat card shows only if the scene fails. Every slab's top face carries the same paper grain, and the closed card tilts toward the mouse.

**Consequences.** The card waits for the 3D bundle (about 135 KB gzipped, preloaded). The printed links can sit a few pixels off their click areas while the card tilts, so the tilt stays small. The print is redrawn on resize.

## 0006: A landed layer hands over to the page

- Date: 2026-12-04
- Status: accepted

**Context.** In step 3 each layer flies to its section. The canvas is fixed and drawn on the main thread, while the page scrolls on the compositor, so a slab glued to a scrolling element can trail it by a frame, most of all on phones.

**Decision.** A slab only tracks its section while it is in flight. When it lands it hides, and the section's own band takes over in the same colour with the same grain tile. The swap happens under the slab, and the check fails if the band's colour changes by more than 3 out of 255. A band shows its title on bare paper before its layer arrives, so no section waits on the animation.

**Consequences.** This is a handover again, the thing 0005 removed for the card. It is acceptable here because the band is a flat colour with no text on the slab, and the measured difference is under 0.5. If it ever becomes visible, the fallback is to colour every band from the start.

## 0007: The paper lands as About

- Date: 2026-12-04
- Status: accepted

**Context.** There are five coloured layers and six sections. About needed a layer.

**Decision.** The paper card itself lands as the whole About sheet. Its print fades as it leaves the deck, and the About text fades in when it lands.

**Consequences.** Once the page is scrolled, the small marker deck has no paper on top. "See my card again" brings it back.

## 0008: Set pieces live in the page, each in its own canvas

- Date: 2026-12-04
- Status: accepted

**Context.** Step 4 adds a small 3D scene per proof point, inside the sheets. The one fixed canvas trails native scroll (see 0006), and a scene that sits in running text would have to track the page every frame.

**Decision.** Each set piece has its own 2D canvas inside its sheet. A second, shared WebGL renderer draws the pieces in view and copies each picture across in the same frame. A piece is scrubbed by its own position on the screen, with no pinning. The camera is orthographic, the ratios are the flat charts' own, and anything not on record is left out (single test questions, and a third bar for the look-ahead rule). The flat charts stay in the page as the fallback.

**Consequences.** Two WebGL contexts instead of one. No pinning means a piece plays as it passes, so a fast scroll can skip through it; pinning can be added later if it reads too quickly. The pieces are a few hundred pixels wide in the two-column layout, so each one is kept to a handful of shapes and at most three tags.
