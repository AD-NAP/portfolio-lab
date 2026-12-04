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

## How the page moves

Everything is "press play": one scroll starts a short animation that finishes on its own ([ADR 0009](ADR.md)).

1. **The open.** One number, `p`, goes from 0 (the card) to 1 (the deck taken apart) in 1.5s. Any scroll starts it, and the card moves with the first frame: it turns and lifts toward the viewer at once, with no lead-in. Turning round mid-way just reverses. While `p < 1` the page is locked (`html.is-locked` takes the sheets out of the page). `?p=0.5` freezes it for a screenshot.
2. **Card to card.** Once open, each scroll of the wheel takes the page to the next card in 0.52s (`pageTo`, `nextStop` in `main.js`). The resting places are `stops`: the open deck, then the top of each card just under the bar. Inside a card taller than the screen the wheel scrolls as usual, and it jumps once the card's end is on screen. Wheeling up from a card's top goes to the end of the card before. After a jump the wheel is ignored until it has been quiet for 160ms, so one flick moves one card.
3. **What follows the scroll position.** The 3D is still drawn from `scrollY` every frame (`hero` and one `flight` per layer), so it stays right however the page got there: a jump, the keyboard, a dragged scrollbar or a finger.

| p | What happens in the open |
|---|---|
| 0 to 0.06 | The hint fades. The card's links stop taking clicks. |
| 0 to 0.5 | The deck leans back 62 degrees, turns 34 degrees, moves left and shrinks to fit. For the first 0.3 it also lifts toward the viewer. |
| 0.14 to 0.74 | The layers leave along the deck's normal, one after another, with a small overshoot. Their glows come up. |
| 0.56 to 1 | The labels arrive one at a time: stem first, then the pill unfurls. Each pill links to its section. |
| 0.62 to 0.86 | The bar arrives with the name and contact links. |

Moving up at the very top of the page closes the card again, but not within 400ms of arriving there. "See my card again" jumps to the top first, then closes.

**Touch.** A finger scrolls on its own momentum, so the wheel logic does not apply. On touch screens the browser snaps instead (`scroll-snap-type: y proximity`, to the top of a card). This is untested on a real phone.

## The card is 3D from the first frame

There is no swap between a flat card and a 3D one ([ADR 0005](ADR.md)). The scene draws the card as soon as it is ready and the canvas fades in.

- **The page's card stays, unseen.** Its text is transparent and its links keep their place, so focus, clicks and screen readers work. `.stage` sits above the canvas, so a focus ring shows on top of the 3D card.
- **The print is read from the page.** Each `[data-print]` element is drawn onto a clear canvas at its measured position, with its computed font, at one texel per device pixel. That sheet sits a hair above the paper slab's face.
- **Pixel match.** World units are CSS pixels, and the camera sits where the plane z = 0 maps 1:1 to the screen. The card's top face lies on that plane.
- **Hover tilt.** With a mouse, the closed card leans up to about 7 degrees toward the pointer and eases back. Touch has no hover, so phones do not get it.
- **Until the scene is ready** the card is hidden (`.js .card`), so a flat card is never shown and then replaced. If the scene fails or takes over 10 seconds, the flat card shows instead.

## Each layer lands as a whole card

Every section is a card (`.sheet`) at least as tall as the screen under the bar. Each body in the deck lands on one, in deck order: the paper on About, each coloured layer on its section.

- **Where they come from.** Once the page scrolls, the deck sinks below the bottom edge of the screen. Each card rises from there.
- **Flight.** `f` runs from 0 to 1 as the card's top travels the last 60% of the screen height, ending just before it reaches the bar. The slab moves from the deck to the card's rectangle, turns flat and stretches to fit. The rectangle is the card's width and as much of its height as the screen can show. During a wheel jump the card's top is still moving, so the slab chases it and lands as the jump eases out.
- **Not there until it lands.** While layers fly, a card is invisible until its layer lands on it (`.has-flights .sheet:not(.is-landed)`). The layer is the card arriving.
- **The swap, then the peel.** At `f = 1` the slab hides and the card gets `is-landed`. Its cover (`.sheet__cover`) is the layer's colour and grain over the whole card, with the section's title on top, so the swap happens between two identical surfaces. `npm run check` measures it: under 0.5 out of 255. The cover then peels upward in 0.5s and stops at the band's height (`--band-h`): with flights on, the cover is the band, so there is no seam between the two. The paper and its text are revealed under it. About has no cover: it is the paper itself, and its text fades in.
- **The band runs over the sheet's cut edge** (the cover reaches 2px past it; without flights the band's own `box-shadow` does), so no strip of paper shows beside it.
- **Going back up**, a card that un-lands turns into its slab at once and flies back down. There is no reverse peel.

## The set pieces

Three proof points each get a small 3D scene (`.piece`), shown through a window cut in the paper sheet ([ADR 0008](ADR.md)).

| Piece | Where | What it shows |
|---|---|---|
| `time` | Experience, the internship | About 3 days by hand as a long strip, and under 5 minutes with the tool as a hairline beside it. |
| `gate` | Projects, cumulus-coach | The three measured distance ranges as bars, and a gate at the 1.1 cutoff. What lies past it turns red and drops flat. |
| `heat` | Projects, edge-energy-optimizer | A heat pump home, and heating cost on two unseen periods: the fixed thermostat against predictive control. |

- **Its own canvas, in the page.** Each piece has a 2D canvas inside its sheet, so it scrolls natively and never trails the page. One extra WebGL renderer draws every piece in view each frame and copies the picture into that piece's canvas.
- **It plays once it is in view.** A piece runs from `q = 0` to `q = 1` in 1.9s as soon as more than half of it is on screen on a landed card, and rewinds when it has left the screen. It was scrubbed by scroll position at first, but with card-to-card jumps a piece near the top of a card arrived already half played. `?pieces` shows every piece at its end.
- **To scale.** The camera is orthographic, so equal lengths stay equal. The ratios are the ones the flat charts use. The tool's slice is 0.12% of the bar (a day as 24 hours), which is thinner than a pixel, so it is drawn at least two pixels wide and the note says so.
- **Only what is on record.** The study coach piece draws the three ranges, not single questions, because only the ranges are written down. The heating piece has two bars, not three: the look-ahead rule's 10% to 16% was measured on other scenarios than the predictive controller's 14% to 20%, so they cannot share one axis.
- **Tags** are DOM pills on short stems, placed from the scene's projected anchor points, kept inside the window, and unfurled at the `data-at` value of `q`.
- **Every number stays as page text** in the note under the piece and in the paragraph beside it. The window has `role="img"` with a full description.
- **Fallbacks.** Without WebGL, or if the second renderer cannot start, the flat chart shows instead (`.piece__fallback`). With reduced motion each piece is a still of its final state.

## The look

Ported values, not code, from the video studio's flat-vector 3D look: the ground gradient, star colours, key colours, the shade table, and the pill and stem proportions. Slabs are unlit boxes with three flat tones (top, lit side, shade side) and no outline. Glows are drawn in their own pass before the slabs, so they light the ground and never tint a flat top. A glow fades early in flight, because it belongs to the dark ground and not to the paper it flies over.

One grain tile (256px, near white) is made in `main.js` and used twice: as a CSS background multiplied onto the paper and the bands, and as the texture on every slab's top face. That is why a landed band matches its slab.

## Fallbacks

- **No WebGL, or the bundle fails:** a plain paper card with its links, then the same sections with their coloured bands. Nothing is locked and the wheel scrolls as on any page. Every 3D flag is cleared on failure, so nothing stays hidden waiting for a layer.
- **Reduced motion:** the open jumps between its two states, nothing floats or tilts, no layers fly, every card is there from the start, a wheel jump is instant, and the deck fades out as the page scrolls.
- **A `#link` or Tab past the card:** the card opens at once, so a focused link is never hidden.

## Not yet tested

Screenshots cannot show how motion feels. The wheel jumps are tested with a simulated mouse wheel only: a trackpad's long tail and a real phone's snapping are untested.

## Hosting

GitHub Pages from `main`. `.nojekyll` serves the files as they are. All asset paths are relative, because the site lives under a project subpath. `robots: noindex` keeps the experiment out of search.
