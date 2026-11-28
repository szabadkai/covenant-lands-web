import * as THREE from 'three';
import type { TreeGeo } from './models';

/** Model-space bound shared by visible, shadow and falling instances. Build once. */
export function treeBounds(tree: TreeGeo): THREE.Sphere {
  const box = new THREE.Box3();
  for (const geometry of [tree.trunk, tree.crown, tree.crownFar, tree.crownCoarse,
    tree.cards, tree.cardsFar, tree.cardsCoarse, tree.branches]) {
    if (!geometry) continue;
    geometry.computeBoundingBox();
    box.union(geometry.boundingBox!);
  }
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  // shaderPatch tree sway: |sway| <= .73, gust <= 1, amplitude <= 1.
  // renderer weather: strength <= 2.2, wind components <= (.9, .6).
  // Deformation happens before the instance matrix; applyMatrix4 scales this margin too.
  sphere.radius += .012 * .73 * 2.2 * Math.hypot(.9, .6) * Math.max(0, box.max.y) ** 2 + .08;
  return sphere;
}
