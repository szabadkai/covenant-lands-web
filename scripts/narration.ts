// Offline asset generation only. The API key never enters the browser bundle.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { MISSIONS } from '../src/game/missions';

const args = process.argv.slice(2);
const envFile = args.includes('--env-file') ? args[args.indexOf('--env-file') + 1] : undefined;
let key = process.env.ELEVENLABS_API_KEY;
if (!key && envFile) {
  const env = await readFile(envFile, 'utf8');
  key = env.match(/^ELEVENLABS_API_KEY\s*=\s*["']?([^\n"']+)/m)?.[1].trim();
}
if (!key) throw new Error('Set ELEVENLABS_API_KEY or pass --env-file PATH to a local environment file.');

const profile = {
  name: 'Campaign narrator — user selected', voice_id: 'HjoNKQIPQXmgKYmiJEmk',
  model_id: 'eleven_multilingual_v2',
  voice_settings: { stability: 0.65, similarity_boost: 0.75, style: 0.18, speed: 0.94, use_speaker_boost: true },
};
const lines = Object.fromEntries(MISSIONS.flatMap((m) => [
  [`${m.id}.brief`, `${m.title}.\n\n${m.briefing.join('\n\n')}`],
  [`${m.id}.debrief`, m.debrief],
]));
lines['campaign.defeat'] = 'The settlement has fallen. Take what you have learned, and begin again.';
await mkdir('public/voice', { recursive: true });
await mkdir('voice', { recursive: true });
await writeFile('voice/lines.json', JSON.stringify(lines, null, 2) + '\n');
await writeFile('voice/speakers.json', JSON.stringify({ narrator: profile }, null, 2) + '\n');
let manifest: Record<string, string> = {};
try { manifest = JSON.parse(await readFile('public/voice/manifest.json', 'utf8')); } catch {}
const selected = args.includes('--sample') ? Object.entries(lines).slice(0, 1) : Object.entries(lines);
for (const [id, text] of selected) {
  const body = { ...profile, text }; delete (body as Partial<typeof profile>).name;
  const hash = createHash('sha256').update(JSON.stringify(body)).digest('hex');
  const file = `public/voice/${id}.mp3`;
  if (manifest[id] === hash && await readFile(file).then((b) => b.length > 1000, () => false)) { console.log(`Already recorded: ${id}`); continue; }
  const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${profile.voice_id}?output_format=mp3_44100_128`, {
    method: 'POST', headers: { 'xi-api-key': key, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`ElevenLabs ${response.status}: ${await response.text()}`);
  const audio = Buffer.from(await response.arrayBuffer());
  if (audio.length < 1000) throw new Error(`Empty narration: ${id}`);
  await writeFile(file, audio);
  manifest[id] = hash;
  await writeFile('public/voice/manifest.json', JSON.stringify(manifest, null, 2) + '\n');
  console.log(`Recorded ${id}: ${text.length} characters, ${audio.length} bytes`);
}

await writeFile('src/audio/narrationManifest.json', JSON.stringify(manifest, null, 2) + '\n');
