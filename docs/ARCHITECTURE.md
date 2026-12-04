# Architecture

High-level view only. Decisions that are hard to reverse are in [ADR.md](ADR.md).

## Goal

Find out whether a paper card in a flat-vector 3D world is the right look for the portfolio, before changing the real site.

## Files

| File | Job |
|---|---|
| `index.html` | The card, the bar, the five labels, the six sections and the three set pieces' windows, all with real text and links. |
| `assets/styles.css` | The ground, the paper, the pills, the sheets. Colours are tokens in `:root`. |
| `assets/main.js` | Drives the page: input, the clock, scroll, layout, and `draw()` for the DOM. Makes the grain tile and the stars. |
| `src/scene.js` | The deck: the card and its layers (three.js). The entry point of the bundle. |
| `src/pieces.js` | The set pieces: one small 3D scene per proof point. |
| `src/look.js` | The look both share: easing, colour mixing, the shade table, flat materials, the glow. |
| `assets/scene.js` | Built by `npm run build` and committed, so GitHub Pages needs no build. Never edited by hand. |
| `tools/serve.mjs`, `tools/check.mjs` | Local server and the screenshot check. |

## Two kinds of motion

1. **The open is "press play".** One number, `p`, goes from 0 (the card) to 1 (the deck taken apart). Any scroll starts it. The clock moves a linear `t` toward 0 or 1 over 2.2s and eases it into `p`, so turning round mid-way just reverses. While `t < 1` the page is locked (`html.is-locked` takes the sheets out of the page, so there is nothing to scroll to). `?p=0.5` freezes it for a screenshot.
2. **Everything after follows the scrollbar.** Once open, the page scrolls normally. `draw()` reads `scrollY` every frame and passes the scene two things: `hero` (how far the open deck has shrunk to its small marker) and one `flight` per layer (how far it is from the deck to its landing spot).

| p | What happens in the open |
|---|---|
| 0 to 0.1 | The hint fades. The card's links stop taking clicks. |
| 0.08 to 0.6 | The deck leans back 62 degrees, turns 34 degrees, moves left and shrinks to fit. |
| 0.22 to 0.8 | The layers leave along the deck's normal, one after another, with a small overshoot. Their glows come up. |
| 0.56 to 1 | The labels arrive one at a time: stem first, then the pill unfurls. Each pill links to its section. |
| 0.62 to 0.86 | The bar arrives with the name and contact links. |

Moving up at the very top of the page closes the card again, but not within 400ms of arriving there, so the tail of a flick stops at the open deck. "See my card again" scrolls to the top first, then closes.

## The card is 3D from the first frame

There is no swap between a flat card and a 3D one ([ADR 0005](ADR.md)). The scene draws the card as soon as it is ready and the canvas fades in.

- **The page's card stays, unseen.** Its text is transparent and its links keep their place, so focus, clicks and screen readers work. `.stage` sits above the canvas, so a focus ring shows on top of the 3D card.
- **The print is read from the page.** Each `[data-print]` element is drawn onto a clear canvas at its measured position, with its computed font, at one texel per device pixel. That sheet sits a hair above the paper slab's face.
- **Pixel match.** World units are CSS pixels, and the camera sits where the plane z = 0 maps 1:1 to the screen. The card's top face lies on that plane.
- **Hover tilt.** With a mouse, the closed card leans up to about 7 degrees toward the pointer and eases back. Touch has no hover, so phones do not get it.
- **Until the scene is ready** the card is hidden (`.js .card`), so a flat card is never shown and then replaced. If the scene fails or takes over 10 seconds, the flat card shows instead.

## Layers land on their sections

Each body in the deck has a landing spot marked `data-land`, in deck order: the paper lands on the whole About sheet, and each coloured layer on its section's band.

- **Flight.** `f` runs from 0 to 1 as the spot travels the last 55% of the screen height, up to 40% from the top (or as high as the page lets the last sections get). The slab moves from its place in the marker deck to the spot's rectangle, turns flat, and stretches to the rectangle's size, arcing toward the viewer on the way. Its grain keeps its size on the sheet.
- **The swap.** A fixed canvas can trail native scroll by a frame, so a landed slab is never kept glued to a moving element. At `f = 1` the slab hides and the section gets `is-landed`, which paints the band in the same colour with the same grain tile. The swap happens under the slab. `npm run check` measures the band just before and just after: the colours differ by under 0.5 out of 255.
- **Readable either way.** A band is bare paper with its title in ink until its layer lands, so a section is never hidden waiting for its layer. Only About waits (it is the card's own paper), and it lands first.
- **The marker.** The shrunken deck waits in the left margin when the margin is at least 170px wide, else in the free corner of the bar.

## The set pieces

Three proof points each get a small 3D scene (`.piece`), shown through a window cut in the paper sheet ([ADR 0008](ADR.md)).

| Piece | Where | What it shows |
|---|---|---|
| `time` | Experience, the internship | About 3 days by hand as a long strip, and under 5 minutes with the tool as a hairline beside it. |
| `gate` | Projects, cumulus-coach | The three measured distance ranges as bars, and a gate at the 1.1 cutoff. What lies past it turns red and drops flat. |
| `heat` | Projects, edge-energy-optimizer | A heat pump home, and heating cost on two unseen periods: the fixed thermostat against predictive control. |

- **Its own canvas, in the page.** Each piece has a 2D canvas inside its sheet, so it scrolls natively and never trails the page. One extra WebGL renderer draws every piece in view each frame and copies the picture into that piece's canvas.
- **Scrubbed by its own trip up the screen.** `q` is 0 as the piece's top enters at the bottom of the screen and 1 once it is a third of the way down. There is no pinning: the page never stops.
- **To scale.** The camera is orthographic, so equal lengths stay equal. The ratios are the ones the flat charts use. The tool's slice is 0.12% of the bar (a day as 24 hours), which is thinner than a pixel, so it is drawn at least two pixels wide and the note says so.
- **Only what is on record.** The study coach piece draws the three ranges, not single questions, because only the ranges are written down. The heating piece has two bars, not three: the look-ahead rule's 10% to 16% was measured on other scenarios than the predictive controller's 14% to 20%, so they cannot share one axis.
- **Tags** are DOM pills on short stems, placed from the scene's projected anchor points, kept inside the window, and unfurled at the `data-at` value of `q`.
- **Every number stays as page text** in the note under the piece and in the paragraph beside it. The window has `role="img"` with a full description.
- **Fallbacks.** Without WebGL, or if the second renderer cannot start, the flat chart shows instead (`.piece__fallback`). With reduced motion each piece is a still of its final state.

## The look

Ported values, not code, from the video studio's flat-vector 3D look: the ground gradient, star colours, key colours, the shade table, and the pill and stem proportions. Slabs are unlit boxes with three flat tones (top, lit side, shade side) and no outline. Glows are drawn in their own pass before the slabs, so they light the ground and never tint a flat top. A glow fades early in flight, because it belongs to the dark ground and not to the paper it flies over.

One grain tile (256px, near white) is made in `main.js` and used twice: as a CSS background multiplied onto the paper and the bands, and as the texture on every slab's top face. That is why a landed band matches its slab.

## Fallbacks

- **No WebGL, or the bundle fails:** a plain paper card with its links, then the same sections with their coloured bands. Nothing is locked.
- **Reduced motion:** the open jumps between its two states, nothing floats or tilts, no layers fly, every band is coloured from the start, and the deck fades out as the page scrolls.
- **A `#link` or Tab past the card:** the card opens at once, so a focused link is never hidden.

## Not yet tested

Screenshots cannot show scroll smoothness. How the flights and the set pieces feel on a real phone is untested.

## Hosting

GitHub Pages from `main`. `.nojekyll` serves the files as they are. All asset paths are relative, because the site lives under a project subpath. `robots: noindex` keeps the experiment out of search.
