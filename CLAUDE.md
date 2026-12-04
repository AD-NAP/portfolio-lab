# portfolio-lab

Experiment for the portfolio: a paper card in a flat-vector 3D world. Design and timeline: `docs/ARCHITECTURE.md`. Decisions: `docs/ADR.md`.

- Paper is what you read, the 3D world is what you watch. Text and links never live only in the canvas: the card's print is read from real page elements (`data-print`).
- Never show a flat thing and then swap it for a 3D one where the user can see it. The one handover (a landed layer becoming its band) happens under the slab and is measured by the check.
- Facts come from `../portfolio/content/resume.md`. Invent nothing.
- After editing anything in `src/`, run `npm run build` and commit `assets/scene.js` with it.
- A set piece draws only numbers that are on record, to scale, on an orthographic camera. If two numbers were measured on different bases, they do not share an axis.
- Before calling a change done, run `npm run check` and look at the screenshots in `shots/`.
- Keep asset paths relative (the site is served from a subpath).
- Colours for the world come from the video studio's `KZ` palette. One key colour per section.
