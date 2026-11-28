# Working on Covenant Lands Web

Read README.md and DEPLOYMENT.md. This repository is the web game extracted from
the combined web/native checkout; it contains no Rust runtime or generated native bundle.

- Keep deterministic simulation in src/game; rendering consumes state and UI emits actions.
- Preserve the existing procedural building models, Frank Ruhl Libre / Assistant fonts,
  warm ivory text, and restrained bronze accents.
- Run npm test and npm run build before publishing. Inspect browser screenshots for visual changes.
- Keep package-lock.json committed. Do not commit node_modules, dist, credentials,
  local captures, or raw external reference art.
- Deployment runs on every push to every branch/tag. All refs update the same Pages site.
- Preserve unrelated work. Native migration claims must remain limited to Chapters I–IV
  on the opening terrain, without full campaign or logistics parity.
