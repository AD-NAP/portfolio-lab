# portfolio-lab

An experiment for [my portfolio](https://ad-nap.github.io/portfolio/): a paper business card in a flat-vector 3D world.

The rule of the mix: **paper is what you read, the 3D world is what you watch.**

## What is built

1. **The card.** A paper card (grain, cut edge, shadow) on a navy ground with dim stars and a glow.
2. **The open.** Scroll, swipe, press Space or use the button. The card tilts into 3D and comes apart into coloured layers, one per section, each with a pill label. Scroll up to close it.

Next: the layers land as the page's sections (step 3).

## Run it

```
npm install
npm run dev      # http://localhost:4173/
npm run build    # src/scene.js -> assets/scene.js (commit the result)
npm run check    # screenshots into shots/, plus the no-WebGL and reduced-motion checks
```

Add `?p=0.5` to the URL to freeze the open at any point from 0 to 1.

## Docs

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): how it works.
- [docs/ADR.md](docs/ADR.md): decisions.
