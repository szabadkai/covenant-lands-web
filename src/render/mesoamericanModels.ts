// Interpretive Preclassic Mesoamerican silhouettes; these are not identified archaeological sites.
import * as THREE from 'three';
import type { BuildingType } from '../game/defs';
import { addSettlementProp } from './settlementProps';
import { ModelBuilder, box, hipRoof, wallPrism } from './geom';

function platform(m: ModelBuilder, w: number, d: number, levels: number, rise = .23) {
  for (let i = 0; i < levels; i++) {
    m.add('sandstone', box(w - i * .25, rise, d - i * .25), 0, (i + .5) * rise, 0);
    m.add('mesoRed', box(w - i * .25 + .01, .055, d - i * .25 + .01), 0, (i + 1) * rise - .03, 0);
  }
  const height = levels * rise;
  for (let i = 0; i < levels * 2; i++) {
    const h = height * (1 - i / (levels * 2));
    m.add('plasterWarm', box(.55, h, .13), 0, h / 2, d / 2 - .13 + i * .11);
  }
  return height;
}

function room(m: ModelBuilder, w: number, d: number, x: number, y: number, z: number, masonry = false) {
  const h = masonry ? .9 : .68;
  m.add('plasterWarm', wallPrism(w, d, h, { r: masonry ? .01 : .15, batter: .03, seed: 81 }), x, y, z);
  m.add('mesoRed', box(w + .015, .13, d + .015), x, y + .12, z);
  m.add('dark', box(.28, h * .8, .035), x, y + h * .4, z + d / 2 + .01);
  if (masonry) {
    m.add('sandstone', box(w + .2, .13, d + .2), x, y + h + .07, z);
    // Rectilinear frieze; invented geometric motif, not an imitation of a sacred inscription.
    for (let k = -2; k <= 2; k++) m.add('mesoRed', box(.08, .15, .04), x + k * w / 6, y + h - .06, z + d / 2 + .025);
  } else {
    m.add('thatch', hipRoof(w, d, .65, .18, { style: 'thatch', seed: 82 }), x, y + h, z);
  }
  m.anchors.top = Math.max(m.anchors.top, y + h + (masonry ? .2 : .7));
}

function banner(m: ModelBuilder, owner: number, x: number, y: number, z: number) {
  m.add('timber', box(.04, .85, .04), x, y + .42, z);
  m.add(`trim${owner}`, box(.3, .38, .025), x + .12, y + .62, z);
  m.add('mesoJade', box(.22, .055, .03), x + .12, y + .68, z + .02);
  m.add('canvas', box(.22, .04, .03), x + .12, y + .55, z + .02);
}

export function mesoamericanBuilding(m: ModelBuilder, type: BuildingType, owner: number): boolean {
  const homes = ['residence_s', 'residence_m', 'residence_l'];
  if (homes.includes(type)) {
    const n = homes.indexOf(type) + 1, w = 1.65 + (n - 1) * .65;
    const y = platform(m, w, w, 1, .12);
    room(m, n === 1 ? 1.25 : 1.4, .85, 0, y, -.25);
    if (n > 1) room(m, .7, 1.15, -.75, y, .25);
    if (n > 2) room(m, .7, 1.15, .8, y, .25);
    m.add('mesoJade', box(.36, .025, .3), 0, y + .02, w * .36);
    addSettlementProp(m, 'storage-jar', .48, y, .48, .65);
    addSettlementProp(m, 'woven-basket', -.45, y, .48, .65);
    return true;
  }
  if (['hq', 'temple', 'greattemple', 'castle'].includes(type)) {
    const great = type === 'greattemple', fort = type === 'castle', sacred = type.includes('temple');
    const span = great || fort ? 3.4 : 2.65, levels = sacred ? (great ? 5 : 3) : 2;
    const y = platform(m, span, span - .2, levels, .22);
    room(m, span - levels * .25 - .25, 1.1, 0, y, -.25, true);
    banner(m, owner, -span * .33, y, span * .28);
    addSettlementProp(m, 'storage-jar', span * .32, y, span * .26, .8);
    if (fort) for (const x of [-1.25, 1.25]) {
      m.add('plasterWarm', box(.25, 1, 2.2), x, .65, 0);
      for (let i = 0; i < 8; i++) m.add('timber', box(.09, .42, .09), x, 1.25, -.9 + i * .26);
    }
    m.anchors.soldiers.push(new THREE.Vector3(-.45, y, .65), new THREE.Vector3(.45, y, .65));
    m.anchors.piles.push(new THREE.Vector3(.65, y, .65));
    return true;
  }
  if (type === 'tower_s' || type === 'tower_l') {
    const large = type === 'tower_l', span = large ? 1.9 : 1.4;
    const y = platform(m, span, span, large ? 4 : 3, .32);
    for (const x of [-.35, .35]) for (const z of [-.35, .35]) m.add('timber', box(.06, .7, .06), x, y + .35, z);
    m.add('thatch', hipRoof(.9, .9, .45, .1, { style: 'thatch' }), 0, y + .7, 0);
    banner(m, owner, -.52, y, .2);
    m.anchors.top = y + 1.2;
    m.anchors.soldiers.push(new THREE.Vector3(.15, y, .15), new THREE.Vector3(-.15, y, .15));
    return true;
  }
  if (['storehouse', 'barracks', 'mill'].includes(type)) {
    const y = platform(m, 2.7, 2.5, 1, .18);
    room(m, 1.8, 1.1, 0, y, -.35);
    if (type === 'mill') for (const x of [-.5, .5]) {
      m.add('stoneDark', box(.38, .15, .28), x, y + .08, .65);
      m.add('stone', box(.08, .07, .34), x, y + .19, .65, .2);
    }
    if (type === 'barracks') banner(m, owner, -.9, y, .7);
    m.anchors.piles.push(new THREE.Vector3(.6, y, .7));
    return true;
  }
  return false;
}
