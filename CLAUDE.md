# portfolio-lab

Experiment for the portfolio: a paper card in a flat-vector 3D world. Design and timeline: `docs/ARCHITECTURE.md`. Decisions: `docs/ADR.md`.

- Paper is what you read (DOM), the 3D world is what you watch (WebGL). Text and links never live only in the canvas.
- Facts come from `../portfolio/content/resume.md`. Invent nothing.
- After editing `src/scene.js`, run `npm run build` and commit `assets/scene.js` with it.
- Before calling a change done, run `npm run check` and look at the screenshots in `shots/`.
- Keep asset paths relative (the site is served from a subpath).
- Colours for the world come from the video studio's `KZ` palette. One key colour per section.
