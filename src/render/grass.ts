// Shared deterministic art placement: no simulation state or random stream is changed.
import { hash2 } from '../core/rng';
import { T_GRASS, T_MEADOW, T_FOREST } from '../game/defs';

function patchNoise(x: number, z: number): number {
  const ix = Math.floor(x), iz = Math.floor(z);
  const smooth = (v: number) => v * v * (3 - 2 * v);
  const u = smooth(x - ix), v = smooth(z - iz);
  const a = hash2(ix, iz, 812), b = hash2(ix + 1, iz, 812);
  const c = hash2(ix, iz + 1, 812), d = hash2(ix + 1, iz + 1, 812);
  return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
}

/** One possible clump per node, concentrated into uneven patches with open ground between. */
export function grassPlacement(x: number, z: number, terrain: number) {
  if (terrain !== T_GRASS && terrain !== T_MEADOW && terrain !== T_FOREST) return null;
  const cover = patchNoise(x / 4.5, z / 4.5) * .8 + patchNoise(x / 1.7 + 19, z / 1.7 - 7) * .2;
  const threshold = terrain === T_MEADOW ? .44 : terrain === T_FOREST ? .61 : .54;
  const chance = terrain === T_MEADOW ? .72 : terrain === T_FOREST ? .38 : .57;
  if (cover < threshold || hash2(x, z, 913) > chance) return null;
  return {
    x: x + (hash2(x, z, 914) - .5) * .8,
    z: z + (hash2(x, z, 915) - .5) * .8,
    scale: .78 + hash2(x, z, 916) * .50,
    stretch: .72 + hash2(x, z, 917) * .40,
    rot: hash2(x, z, 918) * Math.PI * 2,
  };
}

/** Occupied neighbours clear grass too; a stone only excludes its own node. */
export function grassCellCode(terrain: number, height: number, occupied: boolean, stone: boolean): number {
  return terrain | (Number(occupied) << 4) | (Number(stone) << 5) | ((Math.round(height * 32) & 0xffff) << 6);
}
