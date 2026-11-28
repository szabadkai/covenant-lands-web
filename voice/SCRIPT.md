# Covenant Lands narration

Narration is paraphrased campaign text, not a quotation of scripture. `scripts/narration.ts` derives the openings and endings from `src/game/missions.ts`. The generated text is saved in `lines.json`; voice settings are in `speakers.json`.

Recordings are generated offline with ElevenLabs. Only MP3 audio and a content-hash manifest enter the deployed game. Never include API keys in source, public assets, or client-side environment variables.

The selected voice is `HjoNKQIPQXmgKYmiJEmk`, explicitly chosen by the user. The earlier Darian voice was rejected. The campaign uses the selected voice throughout, with moderate stability and a measured pace.
