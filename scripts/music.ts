// Offline score generation. Credentials stay in the process; the game ships only audio.
import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const args=process.argv.slice(2), envPath=args[args.indexOf('--env-file')+1];
const key=process.env.ELEVENLABS_API_KEY ?? (args.includes('--env-file') ? (await readFile(envPath,'utf8')).match(/^ELEVENLABS_API_KEY\s*=\s*["']?([^\n"']+)/m)?.[1].trim() : undefined);
if(!key) throw new Error('Set ELEVENLABS_API_KEY or use --env-file PATH.');
const common='Original instrumental ambient strategy game score. Earthy, intimate, restrained, spacious, natural acoustic instruments. Quiet supportive background for spoken narration, subtle dynamics, no vocals or chanting, no choir, no orchestra, no brass, no modern synths, no dramatic trailer hits. Contemporary imaginative game score, not a reconstruction of sacred or ceremonial music. A gentle beginning and a complete arc with a long soft tail. ';
const cues=[
 {file:'courtyard-at-dawn.mp3',title:'Courtyard at Dawn',description:'Plucked strings · reed flute · soft frame drum',prompt:common+'Warm plucked lyre-like strings, occasional breathy reed-flute phrases, soft frame drum and dry seed-shaker. 68 BPM. Sunlight over limestone courtyards, families beginning a peaceful working day. Modal, patient, hopeful, slightly improvised. Leave silence between phrases.'},
 {file:'fields-and-plazas.mp3',title:'Fields and Plazas',description:'Clay-flute tones · wood percussion · shakers',prompt:common+'Soft breathy clay-flute and ocarina-like tones, warm wooden slit-drum resonance, seed-shakers, very sparse low hand-drum pulse. 64 BPM. A peaceful agricultural community around a plaza at dusk. Gentle interlocking phrases, close acoustic texture, human and thoughtful. No ominous or threatening mood, no exotic spectacle.'},
 {file:'across-the-waters.mp3',title:'Across the Waters',description:'Plucked strings · low flute · spacious percussion',prompt:common+'Sparse warm plucked strings answered by a low wooden flute. Widely spaced soft hand drum and shakers. 62 BPM. An unhurried voyage, quiet courage, reflection and open sky. Modal melody, delicate acoustic texture, long pauses, a peaceful hopeful ending.'},
];
await mkdir('music',{recursive:true});await mkdir('public/music',{recursive:true});
let recorded:Record<string,{hash:string;songId:string|null}>={};try{recorded=JSON.parse(await readFile('music/recordings.json','utf8'));}catch{}
for(const cue of (args.includes('--sample') ? cues.slice(0,1) : cues)){
 const body={prompt:cue.prompt,music_length_ms:90000,model_id:'music_v2_5',force_instrumental:true};
 const hash=createHash('sha256').update(JSON.stringify(body)).digest('hex');
 if(recorded[cue.file]?.hash===hash && await readFile(`public/music/${cue.file}`).then(b=>b.length>10000,()=>false)){console.log('Already recorded:',cue.title);continue;}
 const r=await fetch('https://api.elevenlabs.io/v1/music?output_format=mp3_44100_128',{method:'POST',headers:{'xi-api-key':key,'Content-Type':'application/json'},body:JSON.stringify(body)});
 if(!r.ok) throw new Error(`ElevenLabs music ${r.status}: ${await r.text()}`);
 const data=Buffer.from(await r.arrayBuffer());if(data.length<10000)throw new Error('Empty music recording');
 const raw=`music/${cue.file}`;await writeFile(raw,data);
 execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-i',raw,'-af','loudnorm=I=-24:TP=-2:LRA=9,afade=t=in:d=1.5,afade=t=out:st=86:d=4','-ar','44100','-c:a','libmp3lame','-b:a','128k',`public/music/${cue.file}`]);
 recorded[cue.file]={hash,songId:r.headers.get('song-id')};await writeFile('music/recordings.json',JSON.stringify(recorded,null,2)+'\n');
 console.log('Recorded:',cue.title,data.length,'bytes');
}
await writeFile('music/briefs.json',JSON.stringify(cues,null,2)+'\n');
if(cues.every(c=>recorded[c.file]) && (await Promise.all(cues.map(c=>readFile(`public/music/${c.file}`).then(b=>b.length>10000,()=>false)))).every(Boolean)) await writeFile('src/audio/musicCatalog.json',JSON.stringify(cues.map(({file,title,description})=>({file,title,description,loudness:-24})),null,2)+'\n');
