import assert from 'node:assert/strict';
import * as THREE from 'three';
import { lodReady, simplify } from '../src/render/lod';
import { Game } from '../src/game/game';
import { MISSIONS } from '../src/game/missions';
import { AIController } from '../src/game/ai';
import { allowedTypes, garrison, hqOf, mine, missionStep, placeNear, prebuilt } from '../src/game/campaign';
import { decodeSave, encodeSave, restore, snapshot } from '../src/game/save';
import { BUILDINGS } from '../src/game/defs';
import { recomputeTerritory } from '../src/game/military';
import { buildingBuilder } from '../src/render/buildingModels';
import type { ModelBuilder } from '../src/render/geom';
import type { BuildingType } from '../src/game/defs';
import { SETTLEMENT_PROPS, settlementPropBuilder } from '../src/render/settlementProps';
import { buildTreeGeos, buildGrassTuft } from '../src/render/models';
import { grassPlacement, grassCellCode } from '../src/render/grass';
import { T_GRASS, T_MEADOW, T_FOREST, T_SAND } from '../src/game/defs';
import { treeLod } from '../src/render/resourceLods';
import { treeBounds } from '../src/render/treeBounds';
import { triCount } from '../src/render/lod';
import { buildSettlerGeos } from '../src/render/settlerModels';

// Ground cover must stay green without renderer-specific tint, and leave open ground.
const tuft = buildGrassTuft();
for (const attribute of Object.values(tuft.attributes)) assert.ok([...attribute.array].every(Number.isFinite));
const bladeColors = tuft.getAttribute('color');
for (let i = 0; i < bladeColors.count; i++) {
  assert.ok(bladeColors.getY(i) > bladeColors.getX(i) * 1.35 && bladeColors.getY(i) > bladeColors.getZ(i) * 1.35, 'grass carries green albedo into native export');
}
for (const terrain of [T_GRASS, T_MEADOW, T_FOREST]) {
  let count = 0;
  for (let z = 0; z < 64; z++) for (let x = 0; x < 64; x++) {
    const placement = grassPlacement(x, z, terrain);
    assert.deepEqual(placement, grassPlacement(x, z, terrain));
    if (!placement) continue;
    count++;
    assert.ok(Math.abs(placement.x - x) <= .4 && Math.abs(placement.z - z) <= .4);
    assert.ok(placement.scale > 0 && placement.stretch > 0 && Object.values(placement).every(Number.isFinite));
  }
  assert.ok(count > 100 && count < 64 * 64 * .60, 'patches leave most or substantial open ground');
}
assert.equal(grassPlacement(12, 12, T_SAND), null);
// A cleared stone replaced by a reservation must invalidate neighbouring patches too.
assert.notEqual(grassCellCode(T_GRASS, 3, false, true), grassCellCode(T_GRASS, 3, true, false));
assert.notEqual(grassCellCode(T_GRASS, 3, false, true), grassCellCode(T_GRASS, 3, true, true));
console.log('PASS grass: finite green blades, sparse deterministic patch placement');

// Coincident corners on separate UV charts or tint regions must never weld.
await lodReady;
for (const seam of ['uv', 'aTint']) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([0,0,0, 1,0,0, 0,1,0, 0,0,0, -1,0,0, 0,-1,0], 3));
  geometry.computeVertexNormals();
  geometry.setAttribute(seam, new THREE.Float32BufferAttribute(seam === 'uv'
    ? [0,0, 1,0, 0,1, 1,1, 0,1, 1,0] : [0,0,0, 1,1,1], seam === 'uv' ? 2 : 1));
  const result = simplify(geometry, 1, 0).geo;
  const positions = result.getAttribute('position'), values = result.getAttribute(seam);
  const origins = Array.from({ length: positions.count }, (_, i) => i)
    .filter(i => positions.getX(i) === 0 && positions.getY(i) === 0);
  assert.equal(origins.length, 2, `${seam}: preserve coincident seam vertices`);
  assert.deepEqual(origins.map(i => values.getX(i)).sort(), [0, 1]);
}
console.log('PASS LOD UV and tint seams remain separate');
// Close tree geometry prioritizes botanical silhouette; LODs carry the savings.
const treeBudgets = [10000, 5000, 11000, 5000, 10000];
for (const [species, source] of buildTreeGeos().entries()) {
  const bounds = treeBounds(source);
  const transforms = [0, .7, 1.49].map(fall => new THREE.Matrix4().compose(
    new THREE.Vector3(14, 2, -8), new THREE.Quaternion().setFromEuler(new THREE.Euler(fall, 1.2, fall * .3)),
    new THREE.Vector3(1.3, 1.43, 1.3)));
  let previous = Infinity;
  for (const level of [0, 1, 2] as const) {
    const tree = treeLod(source, level);
    const parts = [tree.trunk, tree.crown, ...(tree.cards ? [tree.cards] : [])];
    const triangles = parts.reduce((n, geo) => n + triCount(geo), 0);
    assert.ok(triangles > 0 && triangles <= previous, `tree${species}/LOD${level}: budgets`);
    if (level === 0) assert.ok(triangles < treeBudgets[species], `tree${species}: near geometry budget`);
    for (const geo of parts) {
      assert.ok(triCount(geo) > 0, `tree${species}/LOD${level}: nonempty material part`);
      for (const attribute of Object.values(geo.attributes)) assert.ok([...attribute.array].every(Number.isFinite), `tree${species}/LOD${level}: finite attributes`);
      assert.equal(geo.getAttribute('color').count, geo.getAttribute('position').count);
      const positions = geo.getAttribute('position'), vertex = new THREE.Vector3();
      for (const transform of transforms) {
        const placed = bounds.clone().applyMatrix4(transform);
        for (let v = 0; v < positions.count; v++) {
          vertex.fromBufferAttribute(positions, v);
          // Max storm sway in a diagonal direction, before world/tilt/scale transforms.
          const sway = .012 * .73 * 2.2 * Math.max(0, vertex.y) ** 2;
          vertex.x += .9 * sway; vertex.z += .6 * sway;
          assert.ok(placed.containsPoint(vertex.applyMatrix4(transform)), `tree${species}/LOD${level}: storm/falling culling bound`);
        }
      }
    }
    if (level > 0 && source.cards) assert.equal(tree.cards, level === 2 ? (source.cardsCoarse ?? source.cardsFar ?? source.cards) : (source.cardsFar ?? source.cards), 'use authored distant cards, preserve leaf UVs');
    if (source.cards && !source.needles) {
      const fall = tree.cards!.getAttribute('aRnd');
      assert.equal(fall.count, tree.cards!.getAttribute('position').count, 'seasonal foliage has one fall value per vertex');
      assert.ok([...fall.array].every(x => x >= 0 && x <= 1), 'seasonal fall values stay in shader range');
    }
    previous = triangles;
  }
}
console.log('PASS all five trees: bounded near meshes, monotonic LODs, intact foliage cards');


// Procedural changes must remain valid in every faction palette and distance model.
function checkModel(model: ModelBuilder, label: string) {
  assert.ok(model.parts.size > 0, label);
  for (const [material, geometries] of model.parts) for (const geometry of geometries) {
    const positions = geometry.getAttribute('position');
    assert.ok(positions.count > 0, `${label}/${material}: empty geometry`);
    assert.ok(Array.from(positions.array).every(Number.isFinite), `${label}/${material}: invalid vertices`);
  }
  if (model.far) checkModel(model.far, `${label}/distant`);
  for (const mover of model.movers) checkModel(mover.builder, `${label}/${mover.name}`);
}
for (const type of Object.keys(BUILDINGS) as BuildingType[]) for (let owner = 0; owner < 4; owner++) checkModel(buildingBuilder(type, owner), `${type}/${owner}`);
console.log('PASS building geometry: all buildings, four owner palettes, distance models and moving parts');
for (const prop of SETTLEMENT_PROPS) checkModel(settlementPropBuilder(prop), `prop/${prop}`);
console.log('PASS settlement props: finite near and distant geometry');
const shapes = (owner: number, type: BuildingType) => [...buildingBuilder(type, owner).parts.values()].flat().map((g) => [...g.getAttribute('position').array]);
for (const type of ['hq', 'residence_s', 'temple', 'tower_s', 'woodcutter'] as BuildingType[]) {
  assert.notDeepEqual(shapes(0, type), shapes(1, type), `${type}: factions must have different geometry`);
  assert.deepEqual(shapes(1, type), shapes(3, type), `${type}: shared visual culture keeps identical geometry`);
}
const settlers = buildSettlerGeos();
for (const g of [settlers.wovenTorso, settlers.wovenShield, settlers.hats.wovenband]) {
  assert.ok(g.getAttribute('position').count > 0);
  assert.ok([...g.getAttribute('position').array].every(Number.isFinite));
  assert.equal(g.getAttribute('aTint').count, g.getAttribute('position').count);
}
console.log('PASS distinct faction architecture and woven clothing/shield/headband geometry');

const step = (g: Game, seconds: number) => { for (let t = 0; t < seconds * 4; t++) { g.update(.25); g.events.length = 0; } };
const make = (id: string) => { const m = MISSIONS.find((m) => m.id === id)!; return new Game({ ...m.map, mission: id }); };

assert.equal(MISSIONS.length, 8);
assert.equal(new Set(MISSIONS.map((m) => m.id)).size, 8);
assert.equal(BUILDINGS.temple.mana, undefined);

for (const m of MISSIONS) {
  const g = make(m.id);
  assert.equal(g.mission?.id, m.id);
  assert.equal(m.probe?.(g) ?? null, null, `${m.id}: resource/map probe`);
  assert.ok(m.scripture?.url.startsWith('https://www.churchofjesuschrist.org/'));
  step(g, 10);
  assert.ok(!g.over && !g.ms?.won, `${m.id}: no premature victory`);
  assert.equal(g.canUseTool(g.local, 'spells'), false);
  const copy = restore(await decodeSave(await encodeSave(snapshot(g))));
  assert.equal(copy.mission?.id, m.id);
  assert.deepEqual(copy.ms, g.ms, `${m.id}: chapter state survives save/load`);
  step(copy, 3);
  if (m.id !== 'moronis-defenses') {
    for (const goal of m.goals) {
      assert.ok(goal.satisfy, `${m.id}/${goal.id}: fixture available`);
      goal.satisfy!(g);
      step(g, 3);
      assert.ok(goal.done(g), `${m.id}/${goal.id}: goal can complete`);
    }
    missionStep(g);
    assert.ok(g.ms?.won, `${m.id}: reaches its debrief`);
  }
  console.log(`PASS ${m.title}: map, objectives, save/load`);
}

// Exercise the new defensive scenario: real timed spawns, time/raid gates,
// occupied towers, surviving raiders, and loss taking priority over victory.
const defense = make('moronis-defenses');
const hq = hqOf(defense);
const at = placeNear(defense, 0, 'tower_s', hq.cx + 8, hq.cz + 4, 13)!;
assert.ok(at);
const tower = defense.addBuilding('tower_s', 0, at.x, at.y, true);
garrison(defense, tower, { sword: 2, bow: 0 });
recomputeTerritory(defense);
const [towers, hold] = defense.mission!.goals;
assert.ok(towers.done(defense));
assert.ok(!hold.done(defense));
defense.time = 180;
missionStep(defense);
assert.equal(defense.ms!.raid, 1);
assert.ok((defense.ms!.raiders?.length ?? 0) > 0);
defense.time = 420;
missionStep(defense);
assert.equal(defense.ms!.raid, 2);
assert.ok(!hold.done(defense), 'living raiders prevent victory even after seven minutes');
for (const id of defense.ms!.raiders!) { const s = defense.settlers.get(id); if (s) defense.removeSettler(s); }
missionStep(defense);
assert.ok(hold.done(defense));
assert.ok(defense.ms!.won);
const failed = make('moronis-defenses');
failed.players[0].fallen = true;
missionStep(failed);
assert.ok(failed.ms!.lost && !failed.ms!.won);
console.log('PASS defense: raid timing, occupied towers, survivors, victory and defeat');

// A complete opening economy using real workers, production, and construction.
const first = make('nephi-settlement');
first.ai.push(new AIController(first, 0, 1));
for (let t = 0; t < 2400 && !first.ms!.won; t++) step(first, 1);
assert.ok(first.ms!.won, 'the opening chapter is achievable through simulated production');
console.log(`PASS opening chapter completed through the economy in ${Math.round(first.time)} game seconds`);

const free = new Game({ size: 128, seed: 7, players: 2, aiLevel: 0 });
step(free, 10);
assert.equal(free.mission, null);
assert.equal(free.canUseTool(0, 'spells'), false);
assert.ok(free.canBuildType(0, 'temple'));
console.log('PASS free play and non-magical temple rules');
