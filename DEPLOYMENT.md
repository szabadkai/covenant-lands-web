# Web extraction and deployment

Extracted from Covenant Lands revision `58b128713f7c8ecc9bcca91cdd5afc8e544bd97b`
on 2026-11-28. This is a fresh repository snapshot, not a copy of the combined
repository history. All tracked `src/` and `public/` files are preserved byte for
byte, along with web scripts, development previews, campaign and performance
documentation, and music/narration provenance. Rust code, native bundles, native
export tools, host settings, credentials, and build outputs are excluded.
The source project was adapted from https://github.com/szabadkai/terra-nova.

The Vite relative base (`./`) and relative audio URLs support the Pages project
subpath. The production site is https://szabadkai.github.io/covenant-lands-web/.
Actions run on all push events, including branches and tags; a push builds its tip.
Every passing run is eligible to deploy to the same site. Deployment jobs serialize
without cancelling an active deployment; GitHub may replace a pending job with a
newer one. The Pages environment must allow all refs to match this policy.

## Validation

Candidate `239de331e633baf2c970653562555b0e9470046d` passed an isolated Bazzite
`npm ci`, `npm test`, and `npm run build` (including TypeScript checks).
All eight campaign fixtures, opening economy completion, save/load, defense,
free play, and procedural model checks passed. The production bundle contains
155 modules; JS is 1,969.60 kB (618.74 kB gzip), CSS 80.46 kB, and the terrain
worker 10.65 kB. These are bundle sizes, not runtime performance measurements.

Three independent reviewers explicitly approved that candidate with no blockers:

- `review_correctness`: complete extraction, lockfile consistency, workflow triggers,
  build gate, permissions, and relative production asset URLs.
- `review_experience`: byte-identical controls/presentation, all three active score
  tracks and seventeen narration clips, fonts, icons, and subpath-safe URLs.
- `review_maintainability`: unchanged runtime/dependency graph, no native coupling
  or detected credentials/build outputs, bounded jobs and deployment concurrency.

All 130 source files and 41 public assets match the source revision byte for byte.
Deployment and live-site validation are subsequent operational steps. Multiplayer
and every chapter have not been manually played end to end.
