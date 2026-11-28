# Covenant Lands

A Book of Mormon inspired strategy game adapted from [Terra Nova](https://github.com/szabadkai/terra-nova). The existing Three.js settlement simulation supplies construction, production, settlers, logistics, combat, ships, saves, multiplayer, and map editing.

## Play and develop

```sh
npm install
npm run dev
npm test
npm run build
```

The Chronicle contains eight chapters: Nephi's new settlement, craftsmanship, the temple, Alma's community, the title of liberty, Moroni's defenses, Helaman's provisions, and Hagoth's voyage. Each chapter links to its scripture passage and includes a reflection question. Free play, multiplayer, and the map editor remain available.

The stories are paraphrased adaptations. Maps, combat encounters, quantities, production recipes, and transport are game abstractions. They do not claim to reconstruct Book of Mormon geography or archaeology. Temples are places of worship; the base game's spell system is disabled.

## GitHub Pages

Play at [szabadkai.github.io/covenant-lands-web](https://szabadkai.github.io/covenant-lands-web/).
The [deployment workflow](.github/workflows/deploy.yml) runs on every push to any
branch or tag, with no path filters, and can also be started manually. Each run
installs locked dependencies, runs the behavioral tests and TypeScript checks,
builds the game, and deploys `dist/` to GitHub Pages after checks pass. A push
containing multiple commits builds its tip. All refs share one live site; the
last successful deployment replaces it. GitHub may coalesce pending deployments
when pushes arrive faster than they can deploy.

Use Node.js 22.12 or newer. Pages must use **GitHub Actions** as its publishing
source; the `github-pages` environment allows all branches and tags. Deployments
use the workflow's GitHub token and OIDC, with no personal token stored in secrets.
See [extraction and deployment notes](DEPLOYMENT.md) for provenance and validation.

This repository contains the web game. The separate native Rust port implements
Chapters I–IV on its opening terrain and is not full campaign or logistics parity.

## Art direction

The visual reference is Iron Age Israel and Judah: limestone footings, plastered mudbrick, courtyard households, flat earthen roofs, timber lintels, square towers, clay storage jars, linen, and indigo. The UI uses parchment and ink, a pomegranate emblem, and Frank Ruhl Libre / Assistant typography. Models are procedural geometry rather than replacement screenshots. Internal building IDs remain compatible with the simulation; display names and models change together. The former pig farm is displayed and rendered as a sheepfold.

Reference: [Harvard Museum of the Ancient Near East — Houses of Ancient Israel](https://hmane.harvard.edu/houses-ancient-israel). These are interpretive game models, not measured historical reconstructions.

## Lamanite visual culture

Lamanite settlements now have a distinct Preclassic Mesoamerican-inspired model set: stepped platforms, plaster-and-red-pigment masonry, thatched homes and workshops, raised watch platforms, woven tunics, cloth headbands, and wood-rimmed patterned shields. The People of Ammon share this visual culture. Skin-tone variation remains independent of faction. The economy and combat balance remain shared; these are distinct visual cultures, not separate racial ability sets.

`PLAYER_CULTURES` maps the existing fixed faction seats to art styles, including multiplayer seat 1. Architecture templates are cached by culture and building type, preventing one faction's model from leaking into another. `tools/architecture.html` is a development comparison of the actual models.

References: [The Met — Maya Area, 1000 BC–AD 1](https://www.metmuseum.org/toah/ht/04/caa.html), [UCSB MesoAmerican Research Center — Preclassic Period](https://www.marc.ucsb.edu/research/maya/ancient-maya-civilization/preclassic-period). This is a creative interpretation; [the Church takes no official position on precise Book of Mormon geography](https://www.churchofjesuschrist.org/study/manual/gospel-topics/book-of-mormon-geography?lang=eng).

## Narration

ElevenLabs generates static MP3 files in `public/voice`. No API key is shipped to players. Scripts and the selected voice settings are recorded under `voice/`. Playback is limited to the generated manifest and ducks music automatically. The user-selected voice is `HjoNKQIPQXmgKYmiJEmk`. The Sound menu controls narrator volume; chapter briefings offer Listen again.

```sh
npx tsx scripts/narration.ts --env-file /absolute/path/to/private.env
```

Alternatively set `ELEVENLABS_API_KEY` in the process environment. `.env` files are ignored. Identical recordings are reused by a text/settings hash. `--sample` generates only the opening briefing.

## Verification and provenance

`npm test` checks all eight chapter setups, objective fixtures, save/load state, timed defensive raids and failure, a complete opening economy driven by real workers, free play, and every procedural building's vertices across four player palettes and distance models. The production build performs TypeScript checks. Multiplayer networking and every later chapter have not been manually played end to end.

Original Terra Nova source and soundtrack remain credited to their original authors. `src/game/baseMissions.ts` retains the original setups used by the adaptation; `src/game/missions.ts` defines the new campaign. Saves use a separate Covenant Lands namespace. The original source is [szabadkai/terra-nova](https://github.com/szabadkai/terra-nova); this web adaptation is developed separately.

## Menus and score

The illustrated title menu offers Nephite and Lamanite artwork tabs with separate palettes. The tabs describe visual traditions, not a change of playable faction. They support arrow keys, Home/End, and keyboard focus. The pause menu uses the local settlement's culture. Music is accessible directly from the title menu, with track selection, preview playback, an ambience-only option, and stronger ducking under narration.

The active catalog contains three 90-second instrumental pieces generated with ElevenLabs Music: Courtyard at Dawn (plucked strings and reed flute), Fields and Plazas (flute tones and wood percussion), and Across the Waters (plucked strings and low flute). They replace Terra Nova in playback. These are contemporary evocative pieces, not reconstructed ancient or ceremonial music. Prompts and generation IDs are retained in `music/briefs.json` and `music/recordings.json`. Regeneration requires the key's `music_generation` permission.

```sh
npx tsx scripts/music.ts --env-file /absolute/path/to/private.env --sample
npx tsx scripts/music.ts --env-file /absolute/path/to/private.env
npm run build
```

The generator requires ffmpeg, normalizes recordings to -24 LUFS, adds gentle fades, caches completed generations, and replaces `src/audio/musicCatalog.json` only once all three recordings exist. No API credentials enter browser code or audio assets.
