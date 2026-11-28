// The tutorial's screens: the mission list on the title screen, the briefing before a mission and the
// debrief after it, and the quaestor's face on his toasts. Reads the game, never writes it.
import { BUILDINGS, GOODS, GOOD_NAMES, TOOLS, type BuildingType, type Good } from '../game/defs';
import type { Game } from '../game/game';
import { MISSIONS } from '../game/missions';
import { REGIONS } from '../game/regions';
import { columnOf, deedsOf, missionIndex, missionLabel, numeralOf, toolUnlockedIn, unlockedIn, type Carry, type Mission, type Tool } from '../game/campaign';
import type { CampaignProgress } from './campaignStore';
import { REGION_INFO } from '../game/province';
import { glyph } from './glyphs';
import { buildingIcons, goodIcons } from './icons';
import type { MenuPage } from './menu';
import { playTime } from './saveStore';

/** A laurel wreath round a scroll, in the interface's gold: the quaestor's seal on his toasts. */
export const QUAESTOR_ICON = 'data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect x="4" y="4" width="56" height="56" rx="8" fill="#30271d" stroke="#bd9560"/><path d="M19 15h26v36H19zM19 15a5 5 0 0 0-10 0v5h10M45 51a5 5 0 0 0 10 0v-5H45M25 24h14m-14 8h14m-14 8h9" fill="none" stroke="#ecd9b0" stroke-width="2.5"/></svg>`);
export const VARRO_ICON = QUAESTOR_ICON;

const h = (tag: string, cls = '', html = '') => {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (html) el.innerHTML = html;
  return el;
};
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const label = missionLabel;
const scriptureNote = (m: Mission) => m.scripture ? `<p class="scripture-note"><span>From the record</span><a href="${m.scripture.url}" target="_blank" rel="noopener noreferrer">${esc(m.scripture.label)}</a></p>` : '';

/** What a locked card says: the mission that grants it, if any does ("Mission IV"); `inSentence` for "…grants it in a later mission". */
export function lockNote(t: BuildingType, inSentence = false): string {
  const m = unlockedIn(t);
  return m ? label(m) : inSentence ? 'a later mission' : 'Later in the campaign';
}
export function toolLockNote(tool: Tool, inSentence = false): string {
  const m = toolUnlockedIn(tool);
  return m ? label(m) : inSentence ? 'a later mission' : 'Later in the campaign';
}

/** The column in chips: its men by arm and by rank (a star a level), then the wagons, good by good. */
export function columnChips(c: Carry): string {
  const sw = c.veterans.filter((v) => v.job === 'swordsman').length, bw = c.veterans.length - sw;
  const men = [
    sw ? `<span class="cp-grant tool">${sw} swordsm${sw === 1 ? 'a' : 'e'}n</span>` : '',
    bw ? `<span class="cp-grant tool">${bw} bowm${bw === 1 ? 'a' : 'e'}n</span>` : '',
    ...[3, 2, 1].map((l) => { const n = c.veterans.filter((v) => v.level === l).length; return n ? `<span class="cp-grant tool rank" title="${n} of level ${l}">${'★'.repeat(l)}<b>×${n}</b></span>` : ''; }),
    c.ships?.trade ? `<span class="cp-grant tool" title="waits off the coast, where there is one">${c.ships.trade} trade ship${c.ships.trade === 1 ? '' : 's'}</span>` : '',
    c.ships?.war ? `<span class="cp-grant tool" title="waits off the coast, where there is one">${c.ships.war} warship${c.ships.war === 1 ? '' : 's'}</span>` : '',
    ...(c.peace ?? []).map((p) => `<span class="cp-grant tool" title="${p === 'tribes' ? 'no tribal raids' : 'no pirate sails'}">peace with the ${p}</span>`),
  ].join('');
  // materials and arms good by good; the food and the tools each in one chip
  const chip = (icon: Good, n: number, name: string) => {
    const src = goodIcons.get(icon);
    return `<span class="cp-grant${src ? '' : ' tool'}" title="${esc(name)}">${src ? `<img src="${src}" alt="">` : ''}${n}${src ? '' : ` ${esc(name)}`}</span>`;
  };
  const FOOD: Good[] = ['bread', 'fish', 'meat'];
  const sum = (ks: readonly Good[]) => ks.reduce((t, k) => t + (c.goods[k] ?? 0), 0);
  const food = sum(FOOD), tools = sum(TOOLS);
  const goods = [
    ...(Object.entries(c.goods) as [Good, number][]).filter(([k]) => !FOOD.includes(k) && !TOOLS.includes(k)).map(([k, n]) => chip(k, n, GOOD_NAMES[k] ?? k)),
    food ? chip('bread', food, `food (${FOOD.filter((k) => c.goods[k]).map((k) => `${c.goods[k]} ${GOOD_NAMES[k].toLowerCase()}`).join(', ')})`) : '',
    tools ? chip('hammer', tools, `tools (${TOOLS.filter((k) => c.goods[k]).map((k) => `${c.goods[k]} ${GOOD_NAMES[k].toLowerCase()}`).join(', ')})`) : '',
  ].join('');
  return `<div class="cp-grants">${men || '<span class="cp-grant tool">Nobody</span>'}</div>${goods ? `<div class="cp-grants wagons">${goods}</div>` : ''}`;
}

/** The quaestor's briefing before a mission; the game waits until Begin. `carry`: the column that marched in with the legate. */
export function briefingOverlay(m: Mission, o: { onBegin: () => void; onReplay?: () => void; carry?: Carry }): HTMLElement {
  const ov = h('div', 'overlay brief-ov');
  ov.innerHTML = `<div class="panel dialog brief" role="dialog" aria-labelledby="brief-title">
    <div class="num">${label(m)}</div>
    <h1 id="brief-title">${esc(m.title)}</h1>
    <div class="sub">${esc(m.subtitle)}</div>
    ${m.briefing.map((p) => `<p>${esc(p)}</p>`).join('')}
    ${scriptureNote(m)}
    <div class="goalhead">Your objectives</div>
    <ol class="goals">${m.goals.map((g) => `<li>${esc(g.text)}${g.optional ? ' <small>(optional)</small>' : ''}</li>`).join('')}</ol>
    ${o.carry ? `<div class="goalhead">Marching with you</div>${columnChips(o.carry)}` : ''}
    <div class="row">${o.onReplay ? `<button class="tm-btn" data-act="voice" title="Listen to the chapter again">${glyph('sound', 16)}Listen again</button>` : ''}<button class="tm-btn primary" data-act="begin">${glyph('play', 16)}Begin</button></div>
  </div>`;
  ov.querySelector<HTMLElement>('[data-act=begin]')!.onclick = () => { ov.remove(); o.onBegin(); };
  const again = ov.querySelector<HTMLElement>('[data-act=voice]');
  if (again && o.onReplay) again.onclick = () => o.onReplay!();
  return ov;
}

/** A region whose boon is earned one way only: whether this game earned it. */
function deedNote(m: Mission, g: Game): string {
  const deed = Object.values(REGION_INFO).find((r) => r.mission === m.id)?.boon.deed;
  if (!deed) return '';
  return deedsOf(g).includes(deed.id)
    ? `<p class="colnote"><b>Earned:</b> ${esc(deed.gives)}.</p>`
    : `<p class="colnote"><b>Not earned:</b> ${esc(deed.gives)} (${esc(deed.if)}).</p>`;
}

/** The quaestor's word after a mission, with the figures he counted. */
export function debriefOverlay(m: Mission, g: Game, o: { next?: () => void; keep: () => void; menu: () => void }): HTMLElement {
  const ov = h('div', 'overlay brief-ov');
  const p = g.players[g.local];
  let produced = 0;
  for (const gd of GOODS) produced += p.produced[gd];
  // (a campaign region is followed by the province's map, not by the tutorial's next lesson)
  const tutorial = missionIndex(m.id) >= 0;
  const last = !tutorial || missionIndex(m.id) === MISSIONS.length - 1;
  ov.innerHTML = `<div class="panel dialog brief" role="dialog" aria-labelledby="debrief-title">
    <div class="num">${label(m)} · ${esc(m.title)}</div>
    <h1 id="debrief-title">${tutorial && last ? 'The chronicle is complete' : 'Mission accomplished'}</h1>
    <p>${esc(m.debrief)}</p>
    ${scriptureNote(m)}
    <p class="reflection"><b>Consider</b> ${esc(m.reflection ?? "")}</p>
    <p class="hook">${esc(m.hook)}</p>
    <div class="kv"><span>Time</span><b>${playTime(g.time)}</b></div>
    <div class="kv"><span>Goods produced</span><b>${produced}</b></div>
    <div class="kv"><span>Population</span><b>${g.population(g.local).total}</b></div>
    ${tutorial ? '' : `<div class="goalhead">Marching on</div>${columnChips(columnOf(g))}<p class="colnote">The best twelve of your soldiers march to the next region, each a rank higher for what they came through, with a share of the stores.</p>${deedNote(m, g)}`}
    <div class="row"><button class="tm-btn" data-act="keep">Keep playing</button><button class="tm-btn" data-act="menu">${tutorial ? 'The Chronicle' : 'The Chronicle'}</button>${o.next && !last ? `<button class="tm-btn primary" data-act="next">Next mission${glyph('next', 16)}</button>` : ''}</div>
  </div>`;
  ov.querySelector<HTMLElement>('[data-act=keep]')!.onclick = () => { ov.remove(); o.keep(); };
  ov.querySelector<HTMLElement>('[data-act=menu]')!.onclick = () => { ov.remove(); o.menu(); };
  const next = ov.querySelector<HTMLElement>('[data-act=next]');
  if (next && o.next) next.onclick = () => { ov.remove(); o.next!(); };
  return ov;
}

/** The autosave, when it holds a mission still being played: its id and its line ("12 min played · saved 5 min ago"). */
export interface SavedMission { id: string; line: string }

const TOOL_NAMES: Record<Tool, string> = { geologist: 'Geologist', pioneer: 'Pioneer', spells: 'Spells', warships: 'Warships' };
const MAP_NAMES: Record<number, string> = { 128: 'Small map', 160: 'Medium map', 208: 'Large map' };

/** Who a mission is played against, in a few words. */
function rivalsOf(m: Mission): string {
  if (m.map.players < 2) return 'No rivals';
  return Array.from({ length: m.map.players - 1 }, (_, i) => {
    const r = m.rules?.rivals?.[i];
    return r?.mode === 'dormant' ? `Rebels · ${r.name ?? 'an outpost'}` : `Rival · ${r?.name ?? 'a computer kingdom'}`;
  }).join(', ');
}

/**
 * A page of missions on the title screen: the tutorial's fifteen (won, next, sealed: each opens the
 * next) or the campaign's regions (all open), down the left; the one picked on the right - the
 * quaestor's opening word, the Senate's goals, what it grants - and the way into it. ↑/↓ pick, Enter
 * goes in. (The campaign's own map of the province takes the regions' place in time: CAMPAIGN.md.)
 */
export function campaignPage(progress: CampaignProgress, o: { kind?: 'tutorial' | 'province'; saved?: SavedMission; start: (id: string) => Promise<void>; resume: () => Promise<void> }): MenuPage {
  const tutorial = o.kind !== 'province';
  const LIST = tutorial ? MISSIONS : REGIONS;
  const firstOpen = LIST.findIndex((m) => !progress.done[m.id]);
  const allDone = firstOpen < 0;
  const won = LIST.filter((m) => progress.done[m.id]).length;
  const open = (i: number) => !tutorial || !!progress.done[LIST[i].id] || i === firstOpen;
  const indexOf = (id: string) => LIST.findIndex((m) => m.id === id);
  const saved = o.saved && indexOf(o.saved.id) >= 0 && open(indexOf(o.saved.id)) ? o.saved : undefined;
  let sel = saved ? indexOf(saved.id) : allDone ? LIST.length - 1 : firstOpen;

  const body = h('div', 'cp');
  body.innerHTML = `<ol class="cp-list" role="listbox" aria-label="Missions">${LIST.map((m, i) => {
    const done = progress.done[m.id];
    const state = done ? 'done' : i === firstOpen ? 'cur' : 'locked';
    const mark = done ? `<span class="cp-mark" title="Won in ${playTime(done.time)}">${glyph('check', 18)}</span>`
      : state === 'cur' ? '<span class="cp-mark"><i>Next</i></span>' : `<span class="cp-mark" title="Sealed">${glyph('lock', 16)}</span>`;
    return `<li role="option"><button class="cp-row ${state}" data-i="${i}"><span class="cp-num">${tutorial ? numeralOf(i) : esc(m.title[0])}</span><span class="cp-name"><b>${esc(m.title)}</b><small>${esc(m.subtitle)}</small></span>${mark}</button></li>`;
  }).join('')}${tutorial ? '' : '<li class="cp-more">More regions of the province are being drawn.</li>'}</ol><section class="cp-detail" data-err aria-live="polite"></section>`;
  const rows = [...body.querySelectorAll<HTMLButtonElement>('.cp-row')];
  const detail = body.querySelector<HTMLElement>('.cp-detail')!;
  /** Once a mission is being entered, nothing else on the page answers - unless it could not be (a save that would not load), and the page is still up. */
  let going = false;
  const go = (f: () => Promise<void>) => {
    if (going) return;
    going = true;
    const buttons = [...body.querySelectorAll<HTMLButtonElement>('button')];
    buttons.forEach((b) => (b.disabled = true));
    void f().catch(() => undefined).finally(() => {
      if (!body.isConnected) return;
      going = false;
      buttons.forEach((b) => (b.disabled = false));
    });
  };

  const show = (i: number, focusRow = false) => {
    sel = i;
    rows.forEach((r, k) => { r.classList.toggle('sel', k === i); r.setAttribute('aria-selected', String(k === i)); });
    if (focusRow) rows[i].focus({ preventScroll: true });
    rows[i].scrollIntoView({ block: 'nearest' });
    const m = LIST[i];
    const done = progress.done[m.id];
    const grants = [
      ...m.unlocks.map((t) => {
        const src = buildingIcons.get(t);
        return `<span class="cp-grant${src ? '' : ' tool'}">${src ? `<img src="${src}" alt="">` : ''}${esc(BUILDINGS[t].name)}</span>`;
      }),
      ...(m.tools ?? []).map((t) => `<span class="cp-grant tool">${esc(TOOL_NAMES[t])}</span>`),
    ].join('');
    const meta = `<div class="cp-meta"><span>${glyph('map', 16)}${MAP_NAMES[m.map.size] ?? `${m.map.size}² map`}</span><span>${glyph('shield', 16)}${esc(rivalsOf(m))}</span>${done ? `<span class="won">${glyph('clock', 16)}Won in ${playTime(done.time)}</span>` : ''}</div>`;
    const head = `<div class="cp-kicker">${label(m)}</div><h3 class="cp-title">${esc(m.title)}</h3><div class="cp-sub">${esc(m.subtitle)}</div>`;
    if (!open(i)) {
      detail.innerHTML = `<div class="cp-scroll">${head}${meta}
        <div class="cp-sealed">${glyph('lock', 28)}<p>Sealed until ${label(LIST[i - 1])}, <i>${esc(LIST[i - 1].title)}</i>, is won.</p></div>
        ${grants ? `<div class="cp-sect">It will grant</div><div class="cp-grants">${grants}</div>` : ''}</div>`;
      return;
    }
    const resumable = saved?.id === m.id;
    const actions = resumable
      ? `<button class="tm-btn" data-act="restart" title="Begin the mission again from the start">${glyph('redo', 16)}Start over</button><button class="tm-btn primary" data-act="resume" title="${esc(saved!.line)}" autofocus>${glyph('play', 16)}Continue</button>`
      : done ? `<button class="tm-btn primary" data-act="restart" autofocus>${glyph('redo', 16)}Play again</button>`
      : `<button class="tm-btn primary" data-act="restart" autofocus>${glyph('play', 16)}Begin</button>`;
    detail.innerHTML = `<div class="cp-scroll">${head}${meta}${scriptureNote(m)}
      ${tutorial ? '<p class="cp-intro">The chapter opens with its story and practical guidance.</p>' : `<blockquote class="cp-quote">${esc(m.briefing[0])}<cite>Gaius Sestius, quaestor</cite></blockquote>`}
      <div class="cp-sect">Your objectives</div>
      <ol class="cp-goals">${m.goals.map((g) => `<li>${esc(g.text)}${g.optional ? ' <small>optional</small>' : ''}</li>`).join('')}</ol>
      ${grants ? `<div class="cp-sect">New in this mission</div><div class="cp-grants">${grants}</div>` : ''}</div>
      <footer class="cp-actions">${resumable ? `<small class="cp-saved">${esc(saved!.line)}</small>` : ''}${actions}</footer>`;
    detail.querySelector<HTMLElement>('[data-act=resume]')?.addEventListener('click', () => go(o.resume));
    detail.querySelector<HTMLElement>('[data-act=restart]')!.addEventListener('click', () => go(() => o.start(m.id)));
  };
  rows.forEach((r, i) => { r.onclick = () => show(i); });
  show(sel);

  const aside = h('div', 'cp-prog');
  aside.innerHTML = `<span><b>${won}</b> of ${LIST.length} won</span><div class="cp-ticks">${LIST.map((m, i) => `<i class="${progress.done[m.id] ? 'on' : i === firstOpen ? 'cur' : ''}"></i>`).join('')}</div>`;
  return {
    title: tutorial ? 'The Chronicle' : 'The Chronicle',
    sub: tutorial
      ? allDone ? 'The chronicle is complete. Each mission stands open to be played again.' : 'Eight scripture-inspired chapters across generations. Each chapter begins with its story.'
      : 'The war for Covenant Lands against the Senate’s governor, Quintus Varro: a region at a time, an hour each.',
    body, aside, wide: true,
    onKey: (e) => {
      if (going) return e.key === 'Escape' || e.key === 'Enter';
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { show(Math.max(0, Math.min(LIST.length - 1, sel + (e.key === 'ArrowDown' ? 1 : -1))), true); return true; }
      // (Enter on the list goes in; on a button it is that button's own click)
      if (e.key === 'Enter' && (e.target as HTMLElement)?.classList?.contains('cp-row')) { detail.querySelector<HTMLElement>('.cp-actions .primary')?.click(); return true; }
      return false;
    },
  };
}
