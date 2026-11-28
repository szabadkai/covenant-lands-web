// Scripture campaign. Reuse Covenant Lands's tested map setups and economy objectives;
// keep the narrative and the new chapter rules here, separate from the base game.
import { BASE_MISSIONS } from './baseMissions';
import { has, hqOf, mine, pop, prebuilt, stock, stockUp, tally, type Mission } from './campaign';
import type { BuildingType } from './defs';

const base = (id: string) => BASE_MISSIONS.find((m) => m.id === id)!;
const scripture = (label: string, path: string) => ({ label, url: `https://www.churchofjesuschrist.org/study/scriptures/bofm/${path}?lang=eng` });
const basics: BuildingType[] = ['woodcutter', 'forester', 'sawmill', 'stonecutter', 'residence_s', 'residence_m', 'storehouse', 'fisher', 'hunter', 'farm', 'mill', 'bakery', 'waterworks'];

function chapter(source: string, content: Partial<Mission> & Pick<Mission, 'id' | 'title' | 'subtitle' | 'briefing' | 'debrief' | 'scripture' | 'reflection'>): Mission {
  const original = base(source);
  return {
    ...original,
    // Old recordings and Roman asides do not belong to these stories.
    voice: undefined,
    tips: original.tips?.filter((tip) => !/Senate|senator|Rome|legate|gods|Varro|Ninth|deserter/i.test(tip.title + tip.detail)),
    hook: '',
    ...content,
  };
}

export const MISSIONS: Mission[] = [
  chapter('castra', {
    id: 'nephi-settlement', title: 'A New Beginning', subtitle: 'Nephi · Establish a home',
    scripture: scripture('2 Nephi 5:5–11, 15–17', '2-ne/5'),
    briefing: [
      'Nephi and those who journey with him establish a new home. Their story turns from departure to the daily work of sustaining a community.',
      'Begin with timber and stone. Place a Timber Yard near mature trees, a Saw Pit close to the store, and a Stone Yard beside the rocks. A Tree Nursery keeps the woodland growing.',
      'Build the four workshops and gather 50 boards and 40 stone. This imagined settlement introduces the practical work described in Nephi’s account.',
    ],
    debrief: 'The settlement has a dependable supply of building materials. The next chapter follows Nephi’s account of teaching his people to work with wood and metals.',
    reflection: 'What does a community need from its people before it can flourish?',
  }),
  chapter('ferrum', {
    id: 'industrious-people', title: 'An Industrious People', subtitle: 'Nephi · Equip the craftspeople',
    scripture: scripture('2 Nephi 5:15–17', '2-ne/5'),
    briefing: [
      'Nephi describes teaching his people to build and to work in wood and metals. In this chapter, the settlement already has homes, food workers, and mines.',
      'Complete the production chain: coal and iron ore go to an Iron Smelter; iron and coal go to a Toolsmith. Feed the miners so the workshops can keep working.',
      'Smelt five iron bars and forge three tools. The exact recipes and quantities are game rules; the chapter’s focus is shared skill and purposeful labor.',
    ],
    debrief: 'Tools are reaching the workers who need them. A community that can replace its tools can undertake a larger building project.',
    reflection: 'How does teaching a skill serve people beyond the person who learns it?',
    unlocks: [...basics, 'tower_s', 'tower_l', 'coalmine', 'ironmine', 'ironsmelter', 'toolsmith'], tools: ['geologist', 'pioneer'],
  }),
  chapter('domus', {
    id: 'nephis-temple', title: 'A Place of Worship', subtitle: 'Nephi · Build the temple',
    scripture: scripture('2 Nephi 5:16, 27', '2-ne/5'),
    briefing: [
      'Nephi records the building of a temple patterned after Solomon’s, with fewer precious materials. Worship has a place in the life of this growing settlement.',
      'Raise a Temple and a Family Dwelling, then replenish the building stores. The temple is a place of worship in this game; it does not generate magical powers.',
      'Keep a reserve of 20 boards and 20 stone after construction so the families can continue building their homes.',
    ],
    debrief: 'The temple stands among the homes and workshops. The chronicle now moves forward to Alma’s community at the waters of Mormon.',
    reflection: 'How can a community make room for both daily work and worship?',
    unlocks: ['temple'],
    setup: (g) => { base('domus').setup!(g); stockUp(g, { board: 32, stone: 30 }); },
    goals: [
      { id: 'temple', text: 'Build a Temple', hint: 'Choose Temple in the Community building category. It needs boards and stone.', done: (g) => has(g, 'temple'), focus: { build: 'temple' }, satisfy: (g) => { const h = hqOf(g); prebuilt(g, 'temple', h.cx + 7, h.cz + 6, 14); } },
      { id: 'homes', text: 'Build a Family Dwelling', hint: 'Provide homes for the families joining the settlement.', done: (g) => has(g, 'residence_s'), focus: { build: 'residence_s' }, satisfy: (g) => { const h = hqOf(g); prebuilt(g, 'residence_s', h.cx - 6, h.cz, 12); } },
      { id: 'reserve', text: 'Keep 20 boards and 20 stone in reserve', hint: 'Let the timber and stone workers replenish the stores.', done: (g) => stock(g).board >= 20 && stock(g).stone >= 20, progress: (g) => `${Math.min(20, stock(g).board)}/20 boards · ${Math.min(20, stock(g).stone)}/20 stone`, satisfy: (g) => stockUp(g, { board: 25, stone: 25 }) },
    ],
    tips: [], probe: undefined,
  }),
  chapter('domus', {
    id: 'waters-of-mormon', title: 'One Another’s Burdens', subtitle: 'Alma · Shelter the community',
    scripture: scripture('Mosiah 18:8–10, 21–29, 34–35', 'mosiah/18'),
    briefing: [
      'At the waters of Mormon, Alma teaches a people willing to care for one another. They share according to their needs and later flee into the wilderness.',
      'This peaceful scenario imagines the practical task of making room for that community. Build homes and a storehouse, and welcome enough settlers to reach the population goal.',
      'No rival army is present. Concentrate on housing, the workers who carry supplies, and the distances between buildings.',
    ],
    debrief: 'The new households have shelter and a common store. Their care for one another is the heart of this chapter.',
    reflection: 'What might it mean to share according to another person’s needs?',
    unlocks: ['residence_l'],
  }),
  chapter('arma', {
    id: 'title-of-liberty', title: 'The Title of Liberty', subtitle: 'Moroni · Prepare to defend the people',
    scripture: scripture('Alma 46:11–21', 'alma/46'),
    briefing: [
      'Moroni raises the title of liberty and calls the people to remember what they are defending. Families, homes, and freedom give purpose to their preparations.',
      'Build a Weaponsmith and Muster Yard. Make weapons and muster twelve defenders while leaving enough carriers to support the settlement.',
      'This chapter focuses on preparation. The next asks you to hold a settlement through two attacks.',
    ],
    debrief: 'The defenders are equipped. Their task is to protect a community whose homes and work depend on them.',
    reflection: 'How does a defensive purpose shape the way strength should be used?',
    goals: base('arma').goals.filter((g) => !g.optional),
    tips: base('arma').tips?.filter((t) => t.id !== 'gold'),
  }),
  chapter('pugna', {
    id: 'moronis-defenses', title: 'Strong Places', subtitle: 'Moroni · Hold the settlement',
    scripture: scripture('Alma 50:1–6', 'alma/50'),
    briefing: [
      'Moroni strengthens the cities with earthworks, timber, and towers. Preparation protects the people before an enemy reaches their homes.',
      'In this imagined defensive encounter, two hostile outposts threaten the settlement. Raise and staff two towers of your own. Attacks arrive after three and five minutes.',
      'Hold the Council House for seven minutes and defeat both raiding parties. Capturing the hostile outposts is not required. Use the speed controls while preparing, and pause to issue orders.',
    ],
    debrief: 'The settlement has held. The next chapter follows the less visible work that keeps an army supplied.',
    reflection: 'Which preparations protect people before a crisis begins?',
    unlocks: ['castle'],
    rules: {
      rivals: [{ mode: 'dormant', noPeople: true, name: 'Lamanite army' }], reveal: 'strongholds',
      raids: [
        { t: 180, from: 'edge', men: { sword: 2, bow: 0, hp: 70 }, target: 'nearest-tower' },
        { t: 300, from: 'edge', men: { sword: 3, bow: 1, hp: 80 }, target: 'nearest-tower' },
      ],
      fail: (g) => !g.players[g.local].alive || g.players[g.local].fallen ? 'The Council House has fallen. Rebuild your defenses and try again.' : null,
    },
    goals: [
      { id: 'towers', text: 'Staff two defensive towers', hint: 'Watch Posts and Guard Towers count once occupied by a defender.', done: (g) => mine(g).filter((b) => ['tower_s', 'tower_l'].includes(b.type) && b.state === 'done' && b.occupied).length >= 2, progress: (g) => `${Math.min(2, mine(g).filter((b) => ['tower_s', 'tower_l'].includes(b.type) && b.state === 'done' && b.occupied).length)}/2 staffed towers`, focus: { build: 'tower_s' } },
      { id: 'hold', text: 'Hold for seven minutes and repel both raids', hint: 'Call out a garrison to meet attackers. Keep defenders near the Council House.', done: (g) => g.time >= 420 && tally(g, 'raid') >= 2 && (g.ms?.raiders ?? []).every((id) => { const s = g.settlers.get(id); return !s || s.dead; }) && !g.players[g.local].fallen, progress: (g) => `${Math.min(420, Math.floor(g.time))}/420 seconds · ${Math.min(2, tally(g, 'raid'))}/2 raids arrived` },
    ],
    tips: [ { id: 'warning', on: 'time', when: (g) => g.time >= 120, title: 'Prepare the towers', detail: 'The first attack arrives at three minutes. A tower needs a garrison to defend its land.' } ],
  }),
  chapter('mercatura', {
    id: 'helamans-provisions', title: 'Provisions for the Frontier', subtitle: 'Helaman · Keep supplies moving',
    scripture: scripture('Alma 56:27–29', 'alma/56'),
    briefing: [
      'Helaman’s letter describes provisions brought to the army by the fathers of his young soldiers. Support from home makes continued service possible.',
      'This supply scenario uses a frontier work camp and its garrison to represent the recipients. Build two Trading Courts and a Donkey Ranch. Choose the distant market as a destination and order food deliveries.',
      'Deliver twelve goods by caravan. The route and transport are gameplay abstractions; this chapter is about the people who sustain those serving far away.',
    ],
    debrief: 'The frontier camp has received its supplies. Service includes the families, food producers, and carriers whose work makes the journey possible.',
    reflection: 'Whose quiet work supports the people who are most visible in a story?',
  }),
  chapter('mare', {
    id: 'hagoths-voyage', title: 'Beyond the Horizon', subtitle: 'Hagoth · Prepare a voyage',
    scripture: scripture('Alma 63:5–8', 'alma/63'),
    briefing: [
      'Hagoth builds a large ship near Bountiful and launches it into the west sea. The record describes voyages and leaves much about their destinations untold.',
      'Build a Harbour and Shipyard, then launch a ship. Timber, workers, and a usable shore are the practical foundations of this chapter.',
      'Launching the ship completes the campaign. You can keep playing afterward to explore the generated islands; those destinations are an imagined continuation.',
    ],
    debrief: 'The ship is ready. The record preserves the departure while leaving questions beyond the horizon. You have completed the eight chapters of Covenant Lands.',
    reflection: 'How can we distinguish what a record tells us from what we imagine beyond it?',
    goals: base('mare').goals.slice(0, 3),
  }),
];

for (let i = 0; i < MISSIONS.length; i++) {
  MISSIONS[i].hook = i + 1 < MISSIONS.length ? `Next chapter: ${MISSIONS[i + 1].title}.` : 'The chronicle is complete. Revisit a chapter, or build your own story in Free play.';
}
