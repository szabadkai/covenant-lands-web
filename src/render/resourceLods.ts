// Offline/native resource levels use the same authored foliage cards as the web
// renderer. Never decimate alpha-tested cards: it destroys leaf UVs and coverage.
import type * as THREE from 'three';
import type { TreeGeo } from './models';
import { simplify } from './lod';

export function treeLod(tree: TreeGeo, level: 0 | 1 | 2): TreeGeo {
  if (level === 0) return tree;
  return {
    trunk: simplify(tree.trunk, level === 1 ? .4 : .18, level === 1 ? .012 : .018).geo,
    crown: (level === 1 ? tree.crownFar : tree.crownCoarse) ?? simplify(tree.crown, level === 1 ? .3 : .12, level === 1 ? .06 : .10).geo,
    cards: level === 2 ? (tree.cardsCoarse ?? tree.cardsFar ?? tree.cards) : (tree.cardsFar ?? tree.cards),
    needles: tree.needles,
  };
}

export function rockLod(rock: THREE.BufferGeometry, level: 0 | 1 | 2): THREE.BufferGeometry {
  return level === 0 ? rock : simplify(rock, level === 1 ? .35 : .12, level === 1 ? .025 : .05, false, Math.PI / 4).geo;
}
