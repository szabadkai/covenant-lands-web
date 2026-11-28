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

Validation and independent review results are recorded after checking the candidate.
