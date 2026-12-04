# portfolio-lab

An experiment for [my portfolio](https://ad-nap.github.io/portfolio/): a paper business card in a flat-vector 3D world.

The rule of the mix: **paper is what you read, the 3D world is what you watch.**

## What is built

1. **The card.** A paper card on a navy ground with dim stars, drawn in 3D from the first frame. It has grain and a glow, and it tilts toward the mouse.
2. **The open.** Scroll, swipe, press Space or use the button. The card tilts back and comes apart into coloured layers, one per section, each with a pill label that links to its section. Scroll up at the top to close it.
3. **The sections.** Keep scrolling. The deck shrinks to a small marker, and each layer flies out of it and lands as the header of its section. The paper itself lands as About.
4. **The set pieces.** Three proof points each have a small 3D scene in a window cut through the paper, scrubbed as it passes up the screen: 3 days against 5 minutes, the study coach's cutoff as a gate, and a heat pump home with its heating cost.

## Run it

```
npm install
npm run dev      # http://localhost:4173/
npm run build    # src/*.js -> assets/scene.js (commit the result)
npm run check    # screenshots into shots/: the open, the scroll, the landing swap, and both fallbacks
```

Add `?p=0.5` to the URL to freeze the open at any point from 0 to 1.

## Docs

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): how it works.
- [docs/ADR.md](docs/ADR.md): decisions.
