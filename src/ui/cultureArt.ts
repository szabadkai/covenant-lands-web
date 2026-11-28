/** Original vector menu illustrations; interpretive architecture, no borrowed cultural glyphs. */
export type MenuTradition = 'nephite' | 'lamanite';
export function cultureArt(kind: MenuTradition) {
  const meso = kind === 'lamanite';
  const back = meso ? '#254943' : '#293f50', stone = '#cbbf9c', light = '#eee1bc', shade = '#9b8c6c';
  const slab = (x: number, y: number, w: number, d: number, h: number, top = light) => `<g transform="translate(${x} ${y})"><path d="M0 0 ${w} ${-w*.38} ${w+d} ${(-w+d)*.38} ${d} ${d*.38}Z" fill="${top}"/><path d="M0 0 ${d} ${d*.38} ${d} ${d*.38+h} 0 ${h}Z" fill="${stone}"/><path d="M${d} ${d*.38} ${w+d} ${(-w+d)*.38} ${w+d} ${(-w+d)*.38+h} ${d} ${d*.38+h}Z" fill="${shade}"/></g>`;
  let architecture = '';
  if (meso) {
    architecture = slab(105,240,190,160,15)+slab(127,219,163,135,18)+slab(150,197,135,110,20)+slab(174,176,107,85,20);
    architecture += slab(194,110,74,59,65)+slab(189,104,84,68,9);
    architecture += `<path d="M235 159v-35l19-7v35" fill="#3b3326"/><path d="M190 120l73-28 67 26v8l-67-26-73 28Z" fill="#a35a3b"/>`;
    for(let i=0;i<9;i++) architecture += `<path d="M${241-i*4} ${172+i*9}l30-11 8 3-30 12Z" fill="#eee1bc" stroke="#ac9c78" stroke-width=".8"/>`;
    architecture += `<path d="M405 262v-98m0 10 38 14v49l-38-14" fill="#ad6446" stroke="#bda879" stroke-width="3"/><path d="M410 192l27 10m-27 10 27 10" stroke="#91b7a1" stroke-width="5"/>`;
  } else {
    architecture = slab(105,241,190,160,14)+slab(123,155,75,130,65)+slab(204,109,85,53,65)+slab(263,155,32,130,65);
    architecture += slab(119,151,83,138,10)+slab(200,105,93,61,10)+slab(259,151,40,138,10);
    architecture += `<path d="M231 230v-40l20 8v40m26-27v-40l17 7v40" fill="#403a2b"/><path d="M176 180v47m16-54v47m-17-34 16-7m-16 21 16-7m-16 21 16-7" fill="none" stroke="#725633" stroke-width="4"/><ellipse cx="253" cy="256" rx="10" ry="13" fill="#b7784a"/><ellipse cx="274" cy="266" rx="7" ry="10" fill="#a46440"/>`;
  }
  return `<svg class="culture-art" viewBox="0 0 540 330" aria-hidden="true"><rect width="540" height="330" fill="${back}"/><circle cx="410" cy="65" r="34" fill="#e0c68d" opacity=".7"/><path d="M0 180 70 135 160 170 260 92 390 146 480 104 540 150V330H0Z" fill="#607065" opacity=".28"/><path d="M0 249 100 207 220 269 357 214 540 255v75H0Z" fill="#809080" opacity=".18"/><ellipse cx="270" cy="279" rx="180" ry="30" fill="#101e20" opacity=".25"/>${architecture}<path d="M57 295v-104m0 50-26-25m26 10 27-30m-26 9-20-23m21 19 12-30" stroke="#b4aa7b" stroke-width="3" fill="none"/><g fill="${meso ? '#5c9381' : '#839473'}"><ellipse cx="33" cy="213" rx="20" ry="7" transform="rotate(28 33 213)"/><ellipse cx="79" cy="207" rx="21" ry="7" transform="rotate(-40 79 207)"/><ellipse cx="39" cy="188" rx="16" ry="6" transform="rotate(40 39 188)"/><ellipse cx="71" cy="175" rx="18" ry="6" transform="rotate(-50 71 175)"/></g></svg>`;
}
