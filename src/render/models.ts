// Procedural geometry for trees, rocks, crops, grass, animals and goods (settlers: settlerModels.ts).
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { hash2 } from '../core/rng';
import type { Good } from '../game/defs';

function colorize(g: THREE.BufferGeometry, fn: (x: number, y: number, z: number) => [number, number, number]) {
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  const c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const [r, gg, b] = fn(p.getX(i), p.getY(i), p.getZ(i));
    c[i * 3] = r; c[i * 3 + 1] = gg; c[i * 3 + 2] = b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}

function prep(g: THREE.BufferGeometry) {
  const out = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(out.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'color') out.deleteAttribute(k);
  if (!out.getAttribute('normal')) out.computeVertexNormals();
  return out;
}

function merge(gs: THREE.BufferGeometry[]) {
  return mergeGeometries(gs.map(prep), false)!;
}

const lin = (hex: number): [number, number, number] => {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b];
};

/** Displace sphere-ish blob and give it soft outward normals. */
function blob(r: number, cx: number, cy: number, cz: number, seed: number, detail = 1, sy = 1): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(r, detail);
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = 1 + 0.22 * (hash2(Math.round(x * 40), Math.round(y * 40) + Math.round(z * 40) * 7, seed) - 0.5) + 0.1 * Math.sin(x * 9 + seed) * Math.cos(z * 8);
    p.setXYZ(i, x * n + cx, y * n * sy + cy, z * n + cz);
  }
  g.computeVertexNormals();
  return g;
}

function softNormals(g: THREE.BufferGeometry, center: THREE.Vector3, amount = 0.7) {
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  const n = g.getAttribute('normal') as THREE.BufferAttribute;
  const v = new THREE.Vector3(), nn = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.set(p.getX(i), p.getY(i), p.getZ(i)).sub(center).normalize();
    nn.set(n.getX(i), n.getY(i), n.getZ(i)).lerp(v, amount).normalize();
    n.setXYZ(i, nn.x, nn.y, nn.z);
  }
}

// ------------------------------------------------------------------ trees
export interface TreeGeo {
  trunk: THREE.BufferGeometry; crown: THREE.BufferGeometry; cards?: THREE.BufferGeometry; needles?: boolean;
  /** the same foliage from fewer, larger cards, for the distance and the shadow map */
  cardsFar?: THREE.BufferGeometry;
  cardsCoarse?: THREE.BufferGeometry;
  crownFar?: THREE.BufferGeometry;
  crownCoarse?: THREE.BufferGeometry;
  /** deciduous only: bare limbs, drawn while the leaves are thin */
  branches?: THREE.BufferGeometry;
}

// Straight tapered limbs need one span; bent stems retain samples every 0.6 units.
function trunkGeo(h: number, r: number, bark: number, bend = 0, marks = false): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(r * 0.65, r, h, 7, bend !== 0 ? Math.max(1, Math.ceil(h / .6)) : 1, true);
  g.translate(0, h / 2, 0);
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    p.setX(i, p.getX(i) + Math.sin(y * 2.2) * bend);
  }
  g.computeVertexNormals();
  const base = lin(bark);
  return colorize(g, (x, y, z) => {
    let k = 0.75 + 0.35 * hash2(Math.round(x * 50), Math.round(y * 20), 3);
    if (marks && Math.sin(y * 23 + x * 5) > 0.7) k *= 0.25;
    return [base[0] * k, base[1] * k, base[2] * k];
  });
}

function crownColor(g: THREE.BufferGeometry, cols: number[], center: THREE.Vector3, seed: number) {
  const cs = cols.map(lin);
  return colorize(g, (x, y, z) => {
    const h = hash2(Math.round(x * 6 + seed), Math.round(z * 6), Math.round(y * 6));
    const c = cs[Math.floor(h * cs.length) % cs.length];
    const dy = (y - center.y);
    const ao = THREE.MathUtils.clamp(0.62 + dy * 0.5, 0.45, 1.15);
    const d = Math.hypot(x - center.x, z - center.z);
    const rim = 0.85 + d * 0.25;
    return [c[0] * ao * rim, c[1] * ao * rim, c[2] * ao * rim];
  });
}

/** Leaf cards scattered over an ellipsoidal crown, with outward normals and AO colours. */
function leafCards(center: THREE.Vector3, rx: number, ry: number, rz: number, n: number, size: number, seed: number, tint: number[]): THREE.BufferGeometry {
  const pos: number[] = [], nrm: number[] = [], uv: number[] = [], col: number[] = [], rnd: number[] = [];
  const tc = tint.map(lin);
  const up = new THREE.Vector3(0, 1, 0);
  for (let k = 0; k < n; k++) {
    // fibonacci-ish distribution over the sphere, biased upwards
    const t = (k + 0.5) / n;
    const phi = Math.acos(1 - 2 * Math.pow(t, 0.85));
    const theta = k * 2.39996 + seed;
    const dir = new THREE.Vector3(Math.sin(phi) * Math.cos(theta), Math.cos(phi), Math.sin(phi) * Math.sin(theta));
    const rr = 0.72 + hash2(k, seed, 3) * 0.32;
    const c = new THREE.Vector3(center.x + dir.x * rx * rr, center.y + dir.y * ry * rr, center.z + dir.z * rz * rr);
    // card plane: perpendicular-ish to the outward direction, randomly rolled
    const nrmDir = dir.clone().lerp(new THREE.Vector3(hash2(k, 1, seed) - 0.5, hash2(k, 2, seed) - 0.5, hash2(k, 3, seed) - 0.5), 0.5).normalize();
    let tan = new THREE.Vector3().crossVectors(nrmDir, up);
    if (tan.lengthSq() < 0.01) tan.set(1, 0, 0);
    tan.normalize();
    const bit = new THREE.Vector3().crossVectors(tan, nrmDir).normalize();
    const roll = hash2(k, 4, seed) * Math.PI * 2;
    const t2 = tan.clone().multiplyScalar(Math.cos(roll)).addScaledVector(bit, Math.sin(roll));
    const b2 = new THREE.Vector3().crossVectors(t2, nrmDir);
    const s = size * (0.8 + hash2(k, 5, seed) * 0.45);
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    const quad = corners.map(([a, b]) => c.clone().addScaledVector(t2, a * s * 0.5).addScaledVector(b2, b * s * 0.5));
    const uvs = [[0, 0], [1, 0], [1, 1], [0, 1]];
    const shade = THREE.MathUtils.clamp(0.55 + dir.y * 0.35 + (rr - 0.7) * 0.6, 0.35, 1.1);
    const base = tc[k % tc.length];
    // order in which this card drops its leaves in autumn (low bottom cards go first)
    const fall = THREE.MathUtils.clamp(hash2(k, seed, 9) * 0.8 + (0.5 - dir.y * 0.5) * 0.2, 0, 1);
    for (const idx of [0, 1, 2, 0, 2, 3]) {
      const q = quad[idx];
      pos.push(q.x, q.y, q.z);
      // soft outward normal from crown centre
      const on = q.clone().sub(center).normalize();
      nrm.push(on.x, on.y, on.z);
      uv.push(uvs[idx][0], uvs[idx][1]);
      col.push(base[0] * shade, base[1] * shade, base[2] * shade);
      rnd.push(fall);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aRnd', new THREE.Float32BufferAttribute(rnd, 1));
  return g;
}

const UPV = new THREE.Vector3(0, 1, 0);

/** Tapered open cylinder from a to b. */
function limb(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, bark: [number, number, number], radial = 5, seed = 0): THREE.BufferGeometry {
  const d = b.clone().sub(a);
  const len = d.length();
  const g = new THREE.CylinderGeometry(r1, r0, len, radial, 1, true);
  g.translate(0, len / 2, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UPV, d.normalize()));
  g.translate(a.x, a.y, a.z);
  return colorize(g, (x, y, z) => {
    const k = 0.75 + 0.35 * hash2(Math.round(x * 40), Math.round(y * 40) + Math.round(z * 40) * 5, seed);
    return [bark[0] * k, bark[1] * k, bark[2] * k];
  });
}

/** An uneven branching conifer. Foliage follows shoots, never concentric skirts. */
function pineTree(): TreeGeo {
  const leader = new THREE.CylinderGeometry(.008, .08, 2.65, 8, 9, true);
  leader.translate(0, 1.325, 0);
  const lp = leader.getAttribute('position');
  for (let i = 0; i < lp.count; i++) lp.setX(i, lp.getX(i) + Math.sin(lp.getY(i) * 2.2) * .028);
  leader.computeVertexNormals();
  colorize(leader, (_x, y) => { const c = lin(0x756450), shade = .82 + .14 * Math.sin(y * 22); return [c[0] * shade, c[1] * shade, c[2] * shade]; });
  const wood: THREE.BufferGeometry[] = [leader];
  const buds: THREE.BufferGeometry[] = [];
  const sprays: { root: THREE.Vector3; tip: THREE.Vector3; width: number; seed: number }[] = [];
  const bark = lin(0x74614b);
  for (let k = 0; k < 29; k++) {
    const t = k / 29, a = k * 2.39996 + (hash2(k, 2, 71) - .5) * .65;
    const y = .55 + t * 1.91 + (hash2(k, 3, 71) - .5) * .10;
    const length = (.86 * Math.pow(1 - t, .66) + .06) * (.75 + hash2(k, 4, 71) * .40);
    const dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const side = new THREE.Vector3(-dir.z, 0, dir.x);
    const root = new THREE.Vector3(Math.sin(y * 2.2) * .028, y, 0);
    const middle = root.clone().addScaledVector(dir, length * .48).add(new THREE.Vector3(0, -.06 + t * .12, 0));
    const tip = root.clone().addScaledVector(dir, length).add(new THREE.Vector3(0, .04 + t * .18, 0));
    wood.push(limb(root, middle, .025 * (1 - t * .65), .013, bark, 5, k), limb(middle, tip, .013, .003, bark, 4, k));
    // Unequal lateral shoots make real gaps between neighbouring branches.
    for (let shoot = 0; shoot < 7; shoot++) {
      const f = .18 + shoot * .10;
      const base = f < .48 ? root.clone().lerp(middle, f / .48) : middle.clone().lerp(tip, (f - .48) / .52);
      const sign = shoot % 2 ? 1 : -1;
      const spread = length * (.30 - f * .14) * (.8 + hash2(k, shoot, 74) * .5);
      const end = base.clone().addScaledVector(dir, length * .42).addScaledVector(side, sign * spread)
        .add(new THREE.Vector3(0, .06 + hash2(k, shoot, 77) * .12, 0));
      wood.push(limb(base, end, .008, .002, bark, 3, k * 7 + shoot));
      sprays.push({ root: base, tip: end, width: .22 + length * .24, seed: k * 8 + shoot });
    }
    sprays.push({ root: middle, tip: tip.clone().addScaledVector(dir, .10), width: .25 + length * .24, seed: k * 8 + 7 });
    const bud = new THREE.ConeGeometry(.023, .13, 4, 1, true);
    bud.translate(tip.x, tip.y + .035, tip.z);
    colorize(bud, () => lin(0x627845)); buds.push(bud);
  }
  // Young upward shoots break the outline of the leader.
  for (let k = 0; k < 6; k++) {
    const a = k * 2.4;
    sprays.push({ root: new THREE.Vector3(-.02, 2.40 + k * .025, 0),
      tip: new THREE.Vector3(Math.cos(a) * .13, 2.72 + k * .012, Math.sin(a) * .13), width: .15, seed: 300 + k });
  }
  const cards = (level: number) => {
    const pos: number[] = [], normal: number[] = [], uv: number[] = [], color: number[] = [];
    for (const [i, spray] of sprays.entries()) {
      // Retain the same branch tips at each level; remove internal sprays first.
      if (level > 0 && i < 232 && i % 8 === 2) continue;
      if (level === 2 && i < 232 && i % 8 === 4) continue;
      const axis = spray.tip.clone().sub(spray.root).normalize();
      const across = new THREE.Vector3().crossVectors(axis, UPV).normalize();
      if (across.lengthSq() < .01) across.set(1, 0, 0);
      const baseNormal = new THREE.Vector3().crossVectors(across, axis).normalize();
      const planes = level < 2 ? 2 : 1;
      for (let plane = 0; plane < planes; plane++) {
        const roll = (plane ? 1.15 : -.18) + (hash2(i, 6, 82) - .5) * .65;
        const widthAxis = across.clone().applyAxisAngle(axis, roll);
        const n = baseNormal.clone().applyAxisAngle(axis, roll).lerp(UPV, .35).normalize();
        const rows: THREE.Vector3[][] = [];
        const width = spray.width * (level === 0 ? 1 : level === 1 ? 1.10 : 1.40);
        for (let row = 0; row <= 2; row++) {
          const t = row / 2;
          const center = spray.root.clone().lerp(spray.tip, t).addScaledVector(baseNormal, Math.sin(t * Math.PI) * .045);
          rows.push([-1, 1].map(sign => center.clone().addScaledVector(widthAxis, sign * width * (.23 + t * .32))));
        }
        const shade = .83 + hash2(spray.seed, 1, 85) * .24;
        const c = lin(0xb1c5a0);
        for (let row = 0; row < 2; row++) for (const [r, side] of [[row,0],[row,1],[row+1,1],[row,0],[row+1,1],[row+1,0]]) {
          pos.push(...rows[r][side].toArray()); normal.push(n.x, n.y, n.z); uv.push(side, 1 - r / 2);
          color.push(c[0] * shade, c[1] * shade, c[2] * shade);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
    return g;
  };
  // Tiny terminal buds must survive at distance; generic simplification can erase them entirely.
  const crown = merge(buds);
  return { trunk: merge(wood), crown, crownFar: crown, crownCoarse: crown, cards: cards(0), cardsFar: cards(1), cardsCoarse: cards(2), needles: true };
}

type BroadleafKind = 'oak' | 'birch' | 'fruit';

/** Curved, continuous bough: adjacent spans share rings rather than overlapping cones. */
function bough(points: THREE.Vector3[], radius: number, tipRadius: number, bark: number,
  seed: number, radial = 6, segments = points.length * 2): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(segments, false);
  const pos: number[] = [], indices: number[] = [];
  for (let row = 0; row <= segments; row++) {
    const t = row / segments, c = curve.getPoint(t);
    const r = tipRadius + (radius - tipRadius) * Math.pow(1 - t, 1.1);
    for (let k = 0; k < radial; k++) {
      const a = k / radial * Math.PI * 2;
      const v = c.clone().addScaledVector(frames.normals[row], Math.cos(a) * r)
        .addScaledVector(frames.binormals[row], Math.sin(a) * r);
      pos.push(...v.toArray());
    }
  }
  for (let row = 0; row < segments; row++) for (let k = 0; k < radial; k++) {
    const a = row * radial + k, b = row * radial + (k + 1) % radial;
    indices.push(a, b, b + radial, a, b + radial, a + radial);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(indices); g.computeVertexNormals();
  const c = lin(bark);
  return colorize(g, (x, y, z) => {
    const shade = .78 + hash2(Math.round(x * 38), Math.round(z * 38), seed) * .20 + .05 * Math.sin(y * 19 + seed);
    return [c[0] * shade, c[1] * shade, c[2] * shade];
  });
}

/** Species silhouettes grow from a connected framework of limbs and terminal shoots. */
function broadleafTree(kind: BroadleafKind): TreeGeo {
  const birch = kind === 'birch', fruit = kind === 'fruit';
  const seed = birch ? 23 : fruit ? 37 : 11;
  const bark = birch ? 0xd4d0be : fruit ? 0x76604a : 0x72644f;
  const radius = birch ? .058 : fruit ? .12 : .145;
  const height = birch ? 2.78 : fruit ? 1.55 : 2.10;
  const wood: THREE.BufferGeometry[] = [], twigs: THREE.BufferGeometry[] = [], leaves: THREE.BufferGeometry[] = [];
  const sites: { center: THREE.Vector3; size: number; seed: number }[] = [];
  const stemAt = (t: number) => new THREE.Vector3(
    (birch ? .14 : -.12) * t + Math.sin(t * 5.2) * (birch ? .025 : .045),
    height * t, Math.sin(t * 2.6) * (fruit ? .08 : .045));
  const stemPoints = [stemAt(0), stemAt(.25), stemAt(.52), stemAt(.78), stemAt(1)];
  const stemCurve = new THREE.CatmullRomCurve3(stemPoints);
  wood.push(bough(stemPoints, radius, .009, bark, seed, birch ? 7 : 9));
  if (!birch) for (let k = 0; k < 5; k++) {
    const a = k * 1.256 + seed;
    const end = new THREE.Vector3(Math.cos(a) * radius * 2.1, .012, Math.sin(a) * radius * 2.1);
    wood.push(bough([stemCurve.getPoint(.16), end.clone().multiplyScalar(.55).add(new THREE.Vector3(0,.045,0)), end], radius * .39, .012, bark, seed + k, 5));
  }
  // Short broken lenticels hug the pale stem; fine birch shoots are darker.
  if (birch) for (let k = 0; k < 18; k++) {
    const t = .08 + k / 21, c = stemCurve.getPoint(t), a = k * 2.4;
    const r = .009 + (radius - .009) * Math.pow(1 - t, 1.1);
    const out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const across = new THREE.Vector3(out.z, 0, -out.x);
    const center = c.clone().addScaledVector(out, r * 1.01);
    const mark = new THREE.PlaneGeometry(r * (.65 + hash2(k,1,seed)), .007 + hash2(k,2,seed) * .006);
    const p = mark.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const v = center.clone().addScaledVector(across, p.getX(i)).addScaledVector(UPV, p.getY(i));
      p.setXYZ(i,v.x,v.y,v.z);
    }
    mark.computeVertexNormals(); colorize(mark, () => lin(0x6d6b60)); wood.push(mark);
  }
  const arms = birch ? 11 : fruit ? 7 : 9;
  for (let k = 0; k < arms; k++) {
    const u = k / (arms - 1), a = k * 2.39996 + (hash2(k, 1, seed) - .5) * .38;
    const t = birch ? .28 + u * .65 : fruit ? .30 + u * .55 : .32 + u * .56;
    const root = stemCurve.getPoint(t), dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const side = new THREE.Vector3(-dir.z,0,dir.x);
    const reach = (birch ? .63 - u * .29 : fruit ? .87 - u * .30 : 1.07 - u * .36) * (.88 + hash2(k,2,seed) * .25);
    const rise = birch ? .33 - u * .08 : fruit ? .80 - u * .40 : 1.35 - u * .80;
    const middle = root.clone().addScaledVector(dir, reach * .47).add(new THREE.Vector3(0,rise * .70,0));
    const end = root.clone().addScaledVector(dir, reach).add(new THREE.Vector3(0,rise,0));
    middle.addScaledVector(side, (hash2(k,3,seed) - .5) * .18);
    const r = radius * (birch ? .38 : .54) * (1 - u * .5);
    const armCurve = new THREE.CatmullRomCurve3([root,middle,end]);
    wood.push(bough([root,middle,end],r,.009,bark,seed+k,6));
    for (let fork = 0; fork < 4; fork++) {
      const f = .35 + fork * .18;
      const base = armCurve.getPoint(f);
      const sign = fork % 2 ? 1 : -1;
      const tip = base.clone().addScaledVector(dir, reach * (.28 + hash2(k,fork,seed)*.17))
        .addScaledVector(side, sign * reach * (.23 + hash2(fork,k,seed)*.13))
        .add(new THREE.Vector3(0,birch ? .08 : .16 + hash2(k,fork,seed+1)*.16,0));
      const elbow = base.clone().lerp(tip,.55).add(new THREE.Vector3(0,birch ? .11 : .04,0));
      wood.push(bough([base,elbow,tip],r * .44,.004,birch ? 0x827d66 : bark,seed+k*7+fork,4));
      const forkCurve = new THREE.CatmullRomCurve3([base,elbow,tip]);
      for (let shoot = 0; shoot < 3; shoot++) {
        const start = forkCurve.getPoint(.65 + shoot * .15);
        const angle = a + sign * (.45 + shoot * .64);
        const offset = new THREE.Vector3(Math.cos(angle),0,Math.sin(angle));
        const length = (birch ? .24 : fruit ? .23 : .29) * (.8 + hash2(k*13+fork,shoot,seed)*.5);
        const terminal = start.clone().addScaledVector(offset,length)
          .add(new THREE.Vector3(0,birch ? -.22 - shoot*.055 : .05 + (shoot%2)*.10,0));
        const bend = start.clone().lerp(terminal,.45).add(new THREE.Vector3(0,.045,0));
        const twig = bough([start,bend,terminal],.006,.0018,birch ? 0x716750 : bark,seed+fork+shoot,3,3);
        // Permanent terminal twigs connect the foliage in both summer and winter.
        twigs.push(twig);
        const size = (birch ? .165 : fruit ? .23 : .255) * (.84 + hash2(k*13+fork,shoot,seed+5)*.28);
        sites.push({ center: terminal, size, seed: seed*101+k*17+fork*3+shoot });
        // A few actual folded leaves add volume inside each textured spray.
        const leaf = new THREE.BufferGeometry(), pos: number[] = [];
        const across = new THREE.Vector3(-offset.z,0,offset.x);
        for (let blade = 0; blade < 3; blade++) {
          const origin = terminal.clone().addScaledVector(offset, (blade-1)*.05);
          const tip = origin.clone().addScaledVector(offset, size * .43).addScaledVector(side,(blade-1)*.04);
          const mid = origin.clone().lerp(tip,.45).add(new THREE.Vector3(0,.013,0));
          const left = mid.clone().addScaledVector(across,size*.11), right = mid.clone().addScaledVector(across,-size*.11);
          for (const v of [origin,left,mid,left,tip,mid,origin,mid,right,mid,tip,right]) pos.push(...v.toArray());
        }
        leaf.setAttribute('position',new THREE.Float32BufferAttribute(pos,3)); leaf.computeVertexNormals();
        const green = lin(birch ? 0x658343 : fruit ? 0x385b36 : 0x476638);
        colorize(leaf,()=>green); leaves.push(leaf);
        if (fruit && shoot === 1 && fork % 2 === 0) {
          const center = terminal.clone().add(new THREE.Vector3(.02,-.145,.015));
          wood.push(limb(terminal,center,.002,.0015,lin(bark),3,seed+k));
          const apple = new THREE.SphereGeometry(.039 + hash2(k,fork,seed)*.008,7,5);
          apple.scale(1,.90,1); apple.translate(center.x,center.y,center.z);
          colorize(apple,(x,y,z)=> { const c=lin(k%3 ? 0xa65b32 : 0xa19a45); const shade=.78+.20*(y-center.y)/.05; return [c[0]*shade,c[1]*shade,c[2]*shade]; });
          leaves.push(apple);
        }
      }
    }
  }
  const cards = (level: number) => mergeGeometries(sites.map(({center,size,seed}) =>
    leafCards(center,size*.70,size*(birch ? .84 : .48),size*.66,
      (birch ? [6,4,3] : [7,5,3])[level],size*[1.60,1.85,2.18][level],seed,
      birch ? [0xb6c993,0xc3cf9f,0xaec38b] : fruit ? [0x9eb784,0xb5c494,0x91ac7c] : [0xa9bd8c,0xbac69a,0x9cb080])),false)!;
  const crown = merge(leaves);
  return { trunk: merge([...wood, ...twigs]), crown, crownFar: crown, crownCoarse: crown,
    cards: cards(0),cardsFar: cards(1),cardsCoarse: cards(2) };
}

/** A crown of overlapping fronds of different ages, with folded, drooping leaflets. */
function palmTree(): TreeGeo {
  const at = (t: number) => new THREE.Vector3(.22 * t * t + .045 * Math.sin(t * Math.PI), 2.05 * t, -.11 * t * t);
  const vertices: number[] = [], indices: number[] = [];
  for (let row = 0; row <= 14; row++) {
    const t = row / 14, c = at(t), r = .105 - t * .052 + .008 * Math.exp(-t * 16);
    for (let k = 0; k < 9; k++) { const a = k / 9 * Math.PI * 2; vertices.push(c.x + Math.cos(a) * r, c.y, c.z + Math.sin(a) * r); }
  }
  for (let row = 0; row < 14; row++) for (let k = 0; k < 9; k++) {
    const a = row * 9 + k, b = row * 9 + (k + 1) % 9;
    indices.push(a, b, b + 9, a, b + 9, a + 9);
  }
  const stem = new THREE.BufferGeometry(); stem.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3)); stem.setIndex(indices); stem.computeVertexNormals();
  colorize(stem, (x, y, z) => {
    const c = lin(0x93856d), scar = .78 + .16 * Math.sin(y * 44 + x * 4 + z * 3);
    return [c[0] * scar, c[1] * scar, c[2] * scar];
  });
  const top = at(1);
  const fronds = (level: number) => {
    const greens: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 17; k++) {
      const age = k / 16, angle = k * 2.39996 + (hash2(k, 1, 91) - .5) * .25;
      const dir = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle)), side = new THREE.Vector3(-dir.z, 0, dir.x);
      const length = (.55 + Math.sin(age * Math.PI * .66) * .85) * (.90 + hash2(k, 2, 91) * .22);
      const rise = .74 - age * .30, drop = .15 + age * .86;
      const origin = top.clone().add(new THREE.Vector3(0, .06 - age * .14, 0));
      const curve = (t: number) => origin.clone().addScaledVector(dir, t * length)
        .addScaledVector(side, Math.sin(t * Math.PI * .7) * (hash2(k, 3, 91) - .5) * .22)
        .add(new THREE.Vector3(0, Math.sin(t * Math.PI * .8) * rise - Math.pow(t, 2.5) * drop, 0));
      const pos: number[] = [], colors: number[] = [];
      const baseColor = lin(k > 14 ? 0x6e7049 : k < 3 ? 0x6c8446 : k % 3 ? 0x395b3d : 0x4b6c42);
      const triangle = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, shade = 1) => {
        pos.push(...a.toArray(), ...b.toArray(), ...c.toArray());
        for (let i = 0; i < 3; i++) colors.push(baseColor[0] * shade, baseColor[1] * shade, baseColor[2] * shade);
      };
      const spineSegments = [10, 7, 5][level];
      for (let j = 0; j < spineSegments; j++) {
        const p = curve(j / spineSegments), q = curve((j + 1) / spineSegments), half = .011 * (1 - j / spineSegments * .85);
        triangle(p.clone().addScaledVector(side, half), p.clone().addScaledVector(side, -half), q, 1.12);
      }
      const pairs = [21, 16, 11][level], sections = 3;
      for (let j = 0; j < pairs; j++) for (const sign of [-1, 1]) {
        const t = .13 + (j + (sign > 0 ? .32 : .05)) / pairs * .82;
        const base = curve(t), variation = .85 + hash2(k * 47 + j, sign, 96) * .30;
        const reach = Math.pow(Math.sin(t * Math.PI), .65) * (.27 + length * .15) * variation;
        const tip = base.clone().addScaledVector(side, reach * sign).addScaledVector(dir, reach * .34)
          .add(new THREE.Vector3(0, -reach * (.30 + age * .30), 0));
        const axis = tip.clone().sub(base).normalize();
        const bladeWidth = new THREE.Vector3().crossVectors(axis, UPV).normalize();
        const width = (.022 + .010 * Math.sin(t * Math.PI)) * Math.pow(21 / pairs, .8) * variation;
        const center = (u: number) => base.clone().lerp(tip, u).add(new THREE.Vector3(0, Math.sin(u * Math.PI) * .055, 0));
        for (let q = 0; q < sections; q++) {
          const u = q / sections, v = (q + 1) / sections;
          const p = center(u), n = center(v);
          const w0 = width * (u === 0 ? .35 : Math.sin(Math.PI * Math.pow(u, .65)));
          const w1 = width * (v === 1 ? 0 : Math.sin(Math.PI * Math.pow(v, .65)));
          const twist = .4 * sign * t;
          const edge = bladeWidth.clone().applyAxisAngle(axis, twist);
          const a = p.clone().addScaledVector(edge, -w0), b = p.clone().addScaledVector(edge, w0);
          const c = n.clone().addScaledVector(edge, w1), d = n.clone().addScaledVector(edge, -w1);
          triangle(a, b, c, .87 + .12 * variation);
          if (v < 1) triangle(a, c, d, 1.04);
        }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3)); g.computeVertexNormals(); greens.push(g);
    }
    return merge(greens);
  };
  return { trunk: stem, crown: fronds(0), crownFar: fronds(1), crownCoarse: fronds(2) };
}

export function buildTreeGeos(): TreeGeo[] {
  return [broadleafTree('oak'), pineTree(), broadleafTree('birch'), palmTree(), broadleafTree('fruit')];
}

// ------------------------------------------------------------------ rocks / stones
export function buildRockGeos(): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  for (let v = 0; v < 3; v++) {
    const parts: THREE.BufferGeometry[] = [];
    const n = 3 + v;
    for (let k = 0; k < n; k++) {
      const r = 0.26 + hash2(k, v, 3) * 0.24;
      const seed = v * 17 + k;
      // indexed icosphere, randomly displaced, then split along cleavage planes
      let g: THREE.BufferGeometry = new THREE.IcosahedronGeometry(r, 3);
      g.deleteAttribute('normal');
      g.deleteAttribute('uv');
      g = mergeVertices(g);
      const p = g.getAttribute('position') as THREE.BufferAttribute;
      const sx = 0.8 + hash2(k, v, 11) * 0.5, sz = 0.8 + hash2(k, v, 12) * 0.5;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        const q = (a: number) => Math.round(a * 60);
        const rnd = hash2(q(x) + q(z) * 7, q(y) + k * 31, v * 13 + 5);
        const low = Math.sin(x * 7 + k * 3) * Math.cos(z * 6 + y * 3 + v) * 0.1;
        const m = 1 + (rnd - 0.5) * 0.16 + low;
        p.setXYZ(i, x * m * sx, y * m * 0.78, z * m * sz);
      }
      // cleavage planes, mostly facing up and sideways (the bottom is buried): every vertex
      // beyond one is pushed onto it, leaving flat faces with sharp edges
      const plane = new Int8Array(p.count).fill(-1);
      const cuts = 7 + Math.floor(hash2(k, v, 21) * 4);
      for (let c = 0; c < cuts; c++) {
        const th = hash2(c, seed, 22) * Math.PI * 2;
        const ny = c === 0 ? 0.92 : -0.15 + hash2(c, seed, 23) * 0.95;
        const hr = Math.sqrt(1 - ny * ny);
        const nx = Math.cos(th) * hr, nz = Math.sin(th) * hr;
        const reach = r * Math.hypot(nx * sx, ny * 0.78, nz * sz);
        const d = reach * (c === 0 ? 0.55 : 0.64 + hash2(c, seed, 24) * 0.24);
        for (let i = 0; i < p.count; i++) {
          const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
          const s = x * nx + y * ny + z * nz - d;
          if (s <= 0) continue;
          p.setXYZ(i, x - nx * s, y - ny * s, z - nz * s);
          plane[i] = c;
        }
      }
      g.computeVertexNormals();
      const smooth = g.getAttribute('normal').clone() as THREE.BufferAttribute;
      const flat = g.toNonIndexed();
      flat.computeVertexNormals();
      // cut faces keep their flat normal (crisp edges); elsewhere flat blends with smooth
      // for chiselled but natural stone
      const idx = g.index!.array;
      const fn = flat.getAttribute('normal') as THREE.BufferAttribute;
      for (let t = 0; t < idx.length; t++) {
        const si = idx[t];
        const f0 = t - (t % 3);
        const pl = plane[idx[f0]];
        if (pl >= 0 && plane[idx[f0 + 1]] === pl && plane[idx[f0 + 2]] === pl) continue;
        const nx = fn.getX(t) * 0.4 + smooth.getX(si) * 0.6, ny = fn.getY(t) * 0.4 + smooth.getY(si) * 0.6, nz = fn.getZ(t) * 0.4 + smooth.getZ(si) * 0.6;
        const l = Math.hypot(nx, ny, nz);
        fn.setXYZ(t, nx / l, ny / l, nz / l);
      }
      g = flat;
      const a = (k / n) * Math.PI * 2 + v;
      const d = k === 0 ? 0 : 0.34;
      g.translate(Math.cos(a) * d, r * 0.4, Math.sin(a) * d);
      parts.push(g);
    }
    const geo = merge(parts);
    const nrm = geo.getAttribute('normal') as THREE.BufferAttribute;
    let vi = 0;
    // a multiplier on the shader's rock colour: crevices (downward facing / low) darker,
    // each boulder a slightly different tone
    colorize(geo, (x, y, z) => {
      const ny = nrm.getY(vi++);
      const h = hash2(Math.round(x * 14), Math.round(z * 14) + Math.round(y * 14) * 3, v);
      const warm = hash2(Math.round(x * 5), Math.round(z * 5), v + 9);
      const crev = THREE.MathUtils.clamp(0.8 + ny * 0.22 + y * 0.4, 0.55, 1.1) * (0.94 + h * 0.1);
      return [crev * (1 + warm * 0.06), crev, crev * (1 - warm * 0.06)];
    });
    out.push(geo);
  }
  return out;
}

/** Make thin foliage double-sided with upward normals so both faces light like the ground. */
function twoSidedUp(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const src = g.index ? g.toNonIndexed() : g;
  const p = src.getAttribute('position').array as ArrayLike<number>;
  const c = src.getAttribute('color')?.array as ArrayLike<number> | undefined;
  const n = p.length / 9;
  const pos: number[] = [], nrm: number[] = [], col: number[] = [];
  for (let t = 0; t < n; t++) {
    for (const order of [[0, 1, 2], [0, 2, 1]]) {
      for (const v of order) {
        const i = t * 3 + v;
        pos.push(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]);
        nrm.push(0, 1, 0);
        if (c) col.push(c[i * 3], c[i * 3 + 1], c[i * 3 + 2]);
      }
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  if (c) out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return out;
}

// ------------------------------------------------------------------ wheat field patch (1x1)
export function buildWheatGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 42; k++) {
    const x = (hash2(k, 1, 5) - 0.5) * 0.9, z = (hash2(k, 2, 5) - 0.5) * 0.9;
    const h = 0.34 + hash2(k, 3, 5) * 0.12;
    const g = new THREE.PlaneGeometry(0.035, h, 1, 2);
    g.translate(0, h / 2, 0);
    g.rotateY(hash2(k, 4, 5) * Math.PI);
    g.translate(x, 0, z);
    parts.push(g);
    const ear = new THREE.BoxGeometry(0.03, 0.08, 0.03);
    ear.translate(x, h + 0.02, z);
    parts.push(ear);
  }
  const geo = merge(parts);
  colorize(geo, (_x, y) => {
    const k = 0.6 + y * 1.2;
    return [k, k, k];
  });
  return twoSidedUp(geo);
}

// ------------------------------------------------------------------ vines (one stake per node, rows run along z)
export function buildVineGeos(): { plant: THREE.BufferGeometry; grapes: THREE.BufferGeometry } {
  const wood = lin(0x6a4a2c), leafA = lin(0x4a7a26), leafB = lin(0x6e9a30);
  const parts: THREE.BufferGeometry[] = [];
  const stake = new THREE.BoxGeometry(0.035, 0.64, 0.035);
  stake.translate(0, 0.32, 0);
  parts.push(colorize(prep(stake), () => wood));
  const wire = new THREE.BoxGeometry(0.01, 0.01, 1.0);
  wire.translate(0, 0.52, 0);
  parts.push(colorize(prep(wire), () => [0.28, 0.27, 0.25]));
  const trunk = new THREE.CylinderGeometry(0.016, 0.03, 0.46, 5);
  trunk.rotateZ(0.14);
  trunk.translate(0.035, 0.23, 0.02);
  parts.push(colorize(prep(trunk), () => wood));
  for (let k = 0; k < 5; k++) {
    const z = -0.4 + k * 0.2 + (hash2(k, 1, 33) - 0.5) * 0.06;
    const y = 0.44 + hash2(k, 2, 33) * 0.1;
    const b = blob(0.1 + hash2(k, 3, 33) * 0.04, (hash2(k, 4, 33) - 0.5) * 0.07, y, z, k + 3, 1, 0.85);
    colorize(b, (x, yy, zz) => {
      const c = hash2(Math.round(x * 50), Math.round(yy * 50) + Math.round(zz * 50) * 3, 7) < 0.5 ? leafA : leafB;
      const kk = 0.7 + (yy - 0.34) * 1.4;
      return [c[0] * kk, c[1] * kk, c[2] * kk];
    });
    parts.push(b);
  }
  const plant = merge(parts);
  const gp: THREE.BufferGeometry[] = [];
  for (let c = 0; c < 5; c++) {
    const cz = -0.36 + c * 0.18 + (hash2(c, 5, 34) - 0.5) * 0.06;
    const cx = (hash2(c, 6, 34) > 0.5 ? 1 : -1) * (0.11 + hash2(c, 7, 34) * 0.03);
    for (let k = 0; k < 8; k++) {
      const row = k < 3 ? 0 : k < 6 ? 1 : 2;
      const sp = new THREE.IcosahedronGeometry(0.029, 0);
      sp.translate(cx + (hash2(c, k, 35) - 0.5) * (0.07 - row * 0.016), 0.41 - row * 0.045, cz + (hash2(c, k, 37) - 0.5) * (0.07 - row * 0.016));
      gp.push(colorize(prep(sp), () => [0.9, 0.9, 0.9]));
    }
  }
  return { plant, grapes: merge(gp) };
}

export function buildGrassTuft(): THREE.BufferGeometry {
  const positions: number[] = [], colors: number[] = [];
  const rootColor = lin(0x4b8136), tipColor = lin(0x78ad48);
  // A low irregular patch: roots spread across the ground, blades lean together
  // loosely rather than radiating from a single centre like a spiky weed.
  for (let blade = 0; blade < 32; blade++) {
    const angle = .55 + (hash2(blade, 7, 31) - .5) * 3.8;
    const dir = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
    const side = new THREE.Vector3(-dir.z, 0, dir.x);
    const rootAngle = blade * 2.39996;
    const radius = Math.sqrt(hash2(blade, 8, 31));
    const root = new THREE.Vector3(Math.cos(rootAngle) * radius * .34, 0, Math.sin(rootAngle) * radius * .25);
    const height = .10 + hash2(blade, 9, 31) * .15;
    const lean = .045 + hash2(blade, 10, 31) * .10;
    const width = .008 + hash2(blade, 11, 31) * .005;
    const variation = .93 + hash2(blade, 12, 31) * .14;
    const rows: THREE.Vector3[][] = [];
    for (let row = 0; row <= 3; row++) {
      const t = row / 3;
      const center = root.clone().addScaledVector(dir, lean * t * t)
        .add(new THREE.Vector3(0, height * (1.55 * t - .65 * t * t), 0));
      const w = width * (row === 3 ? 0 : (1 - t) * (row === 0 ? .8 : 1));
      rows.push([-1,1].map(sign => center.clone().addScaledVector(side, sign * w)));
    }
    for (let row = 0; row < 3; row++) {
      const triangles = row === 2 ? [[row,0],[row,1],[row+1,0]]
        : [[row,0],[row,1],[row+1,1],[row,0],[row+1,1],[row+1,0]];
      for (const [r, side] of triangles) {
        positions.push(...rows[r][side].toArray());
        const light = Math.pow(r / 3, .65);
        for (let channel = 0; channel < 3; channel++) colors.push(
          (rootColor[channel] + (tipColor[channel] - rootColor[channel]) * light) * variation);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  // Share the ribbon vertices across triangles and reversed faces; wind/trail work stays small.
  return mergeVertices(twoSidedUp(geometry));
}

// ------------------------------------------------------------------ deer
/** Joints of the deer, all at full size: the neck pivots at DEER_NECK on the body, the head at
 * DEER_HEAD on the neck (neck space), the upper legs hang from DEER_HIPS (x, y, z) and the
 * lower legs from DEER_KNEE below them. */
export const DEER_NECK: [number, number, number] = [0, 0.47, 0.17];
export const DEER_HEAD: [number, number, number] = [0, 0.235, 0.2];
export const DEER_HIPS: [number, number, number][] = [[-0.052, 0.4, 0.15], [0.052, 0.4, 0.15], [-0.055, 0.395, -0.17], [0.055, 0.395, -0.17]];
export const DEER_KNEE = 0.2;

/** A small tapered rod from a to b (radius r0 at a, r1 at b). */
function taperRod(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, seg = 6) {
  const d = new THREE.Vector3().subVectors(b, a);
  const g = new THREE.CylinderGeometry(r1, r0, d.length(), seg);
  g.translate(0, d.length() / 2, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  g.translate(a.x, a.y, a.z);
  return g;
}

/**
 * A red deer facing +z, the ground at y 0: `body` is the barrel with a deep chest, tucked belly,
 * pale underside and the cream rump patch with its short tail, `fawn` the same with a fawn's
 * white spots; `neck` rises forward from DEER_NECK; `head` (pivot DEER_HEAD) has the long muzzle,
 * big ears and dark eyes, and `stag` adds branching antlers; `upper` and `lower` are the two
 * halves of a slender leg, each hanging from its joint down to a dark hoof.
 */
export function buildDeerGeos() {
  const coat = lin(0x8c5634), back = lin(0x6a3f26), pale = lin(0xd9c6a2), cream = lin(0xeee2c8), dark = lin(0x1c1612);
  const nose = lin(0x2a2220), antler = lin(0xc9b590), hoof = lin(0x2a221c);
  const mix = (a: number[], b: number[], k: number): [number, number, number] => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  const ramp = (e0: number, e1: number, v: number) => { const t = Math.max(0, Math.min(1, (v - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
  const grain = (x: number, y: number, z: number) => 0.94 + hash2(Math.round(x * 80), Math.round(y * 80) + Math.round(z * 80) * 3, 11) * 0.12;
  const shade = (c: [number, number, number], x: number, y: number, z: number): [number, number, number] => { const k = grain(x, y, z); return [c[0] * k, c[1] * k, c[2] * k]; };
  const flat = (g: THREE.BufferGeometry, c: [number, number, number]) => colorize(g, (x, y, z) => shade(c, x, y, z));
  const CY = 0.46;
  const coatAt = (x: number, y: number, z: number, spots: boolean): [number, number, number] => {
    let c = mix(coat, back, ramp(CY + 0.04, CY + 0.1, y));
    c = mix(c, pale, ramp(CY - 0.04, CY - 0.09, y));
    // the cream rump patch round the tail
    c = mix(c, cream, 0.75 * ramp(-0.225, -0.25, z) * ramp(CY - 0.05, CY - 0.01, y) * ramp(0.06, 0.035, Math.abs(x)));
    // a fawn's dapples: small pale dots in loose rows along the back and upper flanks
    if (spots && y > CY + 0.01 && z > -0.19 && z < 0.17 && Math.abs(x) > 0.025) {
      const u = Math.round(z * 32), v = Math.round((y + Math.abs(x)) * 26);
      if (hash2(u, v, 5) > 0.8) c = mix(c, cream, 0.6);
    }
    return shade(c, x, y, z);
  };

  // the barrel, turned along z: narrow, a round haunch behind, the chest deeper than the belly
  const key = [[0, -0.255], [0.055, -0.248], [0.088, -0.228], [0.106, -0.19], [0.11, -0.14], [0.098, -0.07], [0.094, -0.02],
    [0.106, 0.05], [0.116, 0.11], [0.11, 0.17], [0.082, 0.222], [0, 0.245]];
  const prof = new THREE.SplineCurve(key.map(([r, a]) => new THREE.Vector2(r, a))).getPoints(20);
  for (const v of prof) v.x = Math.max(0, v.x);
  const barrel = () => {
    let g: THREE.BufferGeometry = new THREE.LatheGeometry(prof, 18);
    g.rotateX(Math.PI / 2);
    g.deleteAttribute('normal');
    g.deleteAttribute('uv');
    g = mergeVertices(g, 1e-5);
    const p = g.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i), z = p.getZ(i);
      // the chest drops well below the tucked-up belly; the withers rise a little over the shoulders
      const deep = 1 + 0.42 * ramp(-0.02, 0.13, z) - 0.12 * ramp(-0.16, -0.08, z) * ramp(0.06, -0.01, z);
      const withers = 1 + 0.12 * ramp(0.02, 0.12, z) * ramp(0.24, 0.14, z);
      p.setXYZ(i, p.getX(i) * 0.8, y > 0 ? y * 0.95 * withers : y * deep, z);
    }
    g.computeVertexNormals();
    g.translate(0, CY, 0);
    return g;
  };
  const tail = () => {
    const g = new THREE.SphereGeometry(0.024, 8, 6);
    g.scale(0.8, 1.6, 0.55);
    g.rotateX(0.35);
    g.translate(0, CY + 0.03, -0.258);
    return colorize(g, (x, y, z) => shade(y > CY + 0.05 ? back : cream, x, y, z));
  };
  const body = merge([colorize(barrel(), (x, y, z) => coatAt(x, y, z, false)), tail()]);
  const fawn = merge([colorize(barrel(), (x, y, z) => coatAt(x, y, z, true)), tail()]);

  // the neck, in its own space from the pivot: rising forward, thick at the chest
  const neckG = taperRod(new THREE.Vector3(0, -0.02, -0.02), new THREE.Vector3(DEER_HEAD[0], DEER_HEAD[1], DEER_HEAD[2]), 0.068, 0.042, 12);
  // coat all round but a pale throat on its underside
  const ax = new THREE.Vector3(...DEER_HEAD).normalize(), front = new THREE.Vector3(0, -ax.z, ax.y);
  const neck = merge([colorize(neckG, (x, y, z) => {
    const t = x * ax.x + y * ax.y + z * ax.z;
    const ox = x - ax.x * t, oy = y - ax.y * t, oz = z - ax.z * t;
    const f = (oy * front.y + oz * front.z) / Math.max(1e-5, Math.hypot(ox, oy, oz));
    return shade(mix(mix(coat, back, ramp(-0.2, -0.8, f) * 0.6), pale, ramp(0.35, 0.8, f) * 0.75), x, y, z);
  })]);

  // the head, from the top of the neck: skull, a long muzzle angled down, a dark nose
  const headParts = () => {
    const skull = new THREE.SphereGeometry(0.058, 14, 10);
    skull.scale(0.82, 0.86, 1.25);
    skull.translate(0, 0.02, 0.035);
    const muzzle = taperRod(new THREE.Vector3(0, 0.012, 0.06), new THREE.Vector3(0, -0.035, 0.155), 0.04, 0.026, 12);
    const tip = new THREE.SphereGeometry(0.027, 10, 8);
    tip.translate(0, -0.036, 0.155);
    const parts = [flat(skull, coat), colorize(muzzle, (x, y, z) => shade(mix(coat, pale, 0.35), x, y, z)), flat(tip, nose)];
    for (const s of [-1, 1]) {
      const eye = new THREE.SphereGeometry(0.011, 8, 6);
      eye.translate(s * 0.043, 0.033, 0.06);
      // big leaf ears, set out to the sides and up
      const ear = new THREE.SphereGeometry(0.036, 10, 6);
      ear.scale(0.55, 1.35, 0.22);
      ear.translate(0, 0.045, 0);
      ear.rotateX(-0.25);
      ear.rotateZ(-s * 1.05);
      ear.translate(s * 0.035, 0.06, 0.0);
      parts.push(flat(eye, dark), colorize(ear, (x, y, z) => shade(mix(back, pale, ramp(0.08, 0.13, Math.abs(x)) * 0.5), x, y, z)));
    }
    return parts;
  };
  const head = merge(headParts());
  // antlers: a beam sweeping up and back with brow and bez tines forward and a fork at the top
  const antlers: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    const V = (x: number, y: number, z: number) => new THREE.Vector3(s * x, y, z);
    const P = [V(0.028, 0.07, 0.02), V(0.07, 0.15, -0.005), V(0.1, 0.24, -0.03), V(0.105, 0.32, -0.06)];
    for (let k = 0; k < 3; k++) antlers.push(taperRod(P[k], P[k + 1], 0.013 - k * 0.002, 0.011 - k * 0.002));
    antlers.push(taperRod(V(0.045, 0.1, 0.01), V(0.06, 0.12, 0.1), 0.009, 0.004));
    antlers.push(taperRod(P[2], V(0.12, 0.28, 0.05), 0.008, 0.004));
    antlers.push(taperRod(P[3], V(0.08, 0.39, -0.05), 0.008, 0.003));
    antlers.push(taperRod(P[3], V(0.15, 0.37, -0.08), 0.008, 0.003));
  }
  const stag = merge([...headParts(), ...antlers.map((g) => colorize(g, (x, y, z) => shade(mix(back, antler, ramp(0.08, 0.2, y)), x, y, z)))]);

  // a slender leg in two halves, each hanging from its joint
  const upperG = new THREE.CylinderGeometry(0.042, 0.018, DEER_KNEE, 8);
  upperG.translate(0, -DEER_KNEE / 2, 0);
  const upper = merge([colorize(upperG, (x, y, z) => shade(mix(coat, back, ramp(-0.05, -0.18, y) * 0.35), x, y, z))]);
  const lowerLen = 0.4 - DEER_KNEE;
  const lowerG = new THREE.CylinderGeometry(0.015, 0.012, lowerLen, 6);
  lowerG.translate(0, -lowerLen / 2, 0);
  const hoofG = new THREE.CylinderGeometry(0.014, 0.017, 0.03, 6);
  hoofG.translate(0, -lowerLen + 0.015, 0);
  const lower = merge([colorize(lowerG, (x, y, z) => shade(mix(back, coat, 0.4), x, y, z)), flat(hoofG, hoof)]);
  return { body, fawn, neck, head, stag, upper, lower };
}

// ------------------------------------------------------------------ hares
/**
 * A brown hare facing +z, the ground at y 0, in two poses drawn in turn as it goes: `sit`, crouched
 * on its long hind feet with the rump high, the forelegs straight under the chest and the ears up,
 * and `leap`, stretched out in mid-hop with the hind legs thrown back, the forelegs reaching forward
 * and the ears laid along the back. The pivot for tilting it (grazing, sitting up) is the hind feet.
 */
export function buildHareGeos() {
  const coat = lin(0x8d6c49), back = lin(0x6a5034), belly = lin(0xe2d6bf), cheek = lin(0xae9068);
  const white = lin(0xf3f0ea), black = lin(0x1d1712), eyeC = lin(0x24160c), nose = lin(0x5a3e36);
  const mix = (a: number[], b: number[], k: number): [number, number, number] => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  const ramp = (e0: number, e1: number, v: number) => { const t = Math.max(0, Math.min(1, (v - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
  const grain = (x: number, y: number, z: number) => 0.92 + hash2(Math.round(x * 160), Math.round(y * 160) + Math.round(z * 160) * 3, 23) * 0.16;
  const shade = (c: [number, number, number], x: number, y: number, z: number): [number, number, number] => { const k = grain(x, y, z); return [c[0] * k, c[1] * k, c[2] * k]; };
  const flat = (g: THREE.BufferGeometry, c: [number, number, number]) => colorize(g, (x, y, z) => shade(c, x, y, z));
  const ell = (rx: number, ry: number, rz: number, w = 10, h = 7) => { const g = new THREE.SphereGeometry(1, w, h); g.scale(rx, ry, rz); return g; };

  // the body turned along z, the rump fuller than the chest; coloured before it is tilted, so the
  // pale belly and darker back follow the body
  const key = [[0, -0.088], [0.034, -0.08], [0.052, -0.058], [0.057, -0.03], [0.054, 0.0], [0.047, 0.03], [0.038, 0.055], [0.022, 0.072], [0, 0.078]];
  const prof = new THREE.SplineCurve(key.map(([r, a]) => new THREE.Vector2(r, a))).getPoints(12);
  for (const v of prof) v.x = Math.max(0, v.x);
  const torso = (stretch: number) => {
    let g: THREE.BufferGeometry = new THREE.LatheGeometry(prof, 12);
    g.rotateX(Math.PI / 2);
    g.deleteAttribute('normal');
    g.deleteAttribute('uv');
    g = mergeVertices(g, 1e-5);
    g.scale(0.9, 1, stretch);
    g.computeVertexNormals();
    return colorize(g, (x, y, z) => shade(mix(mix(coat, back, ramp(0.02, 0.05, y) * 0.7), belly, ramp(-0.012, -0.04, y)), x, y, z));
  };
  const head = (hx: number, hy: number, hz: number, tilt: number) => {
    const parts: THREE.BufferGeometry[] = [];
    const skull = colorize(ell(0.028, 0.029, 0.04, 12, 9), (x, y, z) => shade(mix(coat, cheek, ramp(0, -0.02, y) * 0.6 + ramp(0.01, 0.03, z) * 0.3), x, y, z));
    const muzzle = ell(0.017, 0.015, 0.016, 8, 6);
    muzzle.translate(0, -0.008, 0.03);
    const tip = ell(0.0055, 0.0045, 0.004, 6, 4);
    tip.translate(0, -0.002, 0.045);
    parts.push(skull, colorize(muzzle, (x, y, z) => shade(mix(cheek, belly, ramp(-0.005, -0.02, y)), x, y, z)), flat(tip, nose));
    for (const sd of [-1, 1]) {
      const eye = ell(0.0075, 0.0085, 0.0075, 6, 5);
      eye.translate(sd * 0.022, 0.008, 0.012);
      parts.push(flat(eye, eyeC));
    }
    const g = merge(parts);
    g.rotateX(tilt);
    g.translate(hx, hy, hz);
    return g;
  };
  /** long ears from the crown of the head: `lay` 0 upright, 1 laid back along the body */
  const ears = (hx: number, hy: number, hz: number, lay: number) => {
    const out: THREE.BufferGeometry[] = [];
    for (const sd of [-1, 1]) {
      const ear = ell(0.012, 0.066, 0.0045, 8, 6);
      ear.translate(0, 0.062, 0);
      // black tips, the fronts a little paler
      colorize(ear, (x, y, z) => shade(mix(mix(coat, cheek, z > 0 ? 0.4 : 0), black, ramp(0.104, 0.116, y)), x, y, z));
      ear.rotateX(-0.12 - lay * 1.25);
      ear.rotateZ(-sd * (0.1 + lay * 0.1));
      ear.translate(hx + sd * 0.011, hy + 0.018, hz - 0.008);
      out.push(ear);
    }
    return out;
  };
  const tail = (tx: number, ty: number, tz: number) => {
    const g = ell(0.016, 0.017, 0.012, 8, 6);
    colorize(g, (x, y, z) => shade(y > 0.007 ? black : white, x, y, z));
    g.translate(tx, ty, tz);
    return g;
  };
  const leg = (a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number) => colorize(taperRod(a, b, r0, r1, 6), (x, y, z) => shade(mix(coat, belly, 0.08), x, y, z));
  const foot = (x: number, y: number, z: number, len: number, pitch: number) => {
    const g = ell(0.012, 0.009, len, 6, 5);
    g.rotateX(pitch);
    g.translate(x, y, z);
    return colorize(g, (px, py, pz) => shade(mix(coat, belly, 0.2), px, py, pz));
  };
  /** the chest rising to the head, pale at the throat */
  const chest = (x: number, y: number, z: number, rx: number) => {
    const g = ell(0.03, 0.036, 0.03, 10, 7);
    colorize(g, (px, py, pz) => shade(mix(coat, belly, ramp(0.005, 0.025, pz) * ramp(0.01, -0.02, py) * 0.8), px, py, pz));
    g.rotateX(rx);
    g.translate(x, y, z);
    return g;
  };
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

  // crouched: the body tilted rump up, the haunches bulging over long feet flat on the ground
  const sitBody = torso(1);
  sitBody.rotateX(0.32);
  sitBody.translate(0, 0.062, -0.012);
  const sit: THREE.BufferGeometry[] = [sitBody, chest(0, 0.078, 0.046, -0.5), head(0, 0.122, 0.074, 0.3), ...ears(0, 0.122, 0.074, 0), tail(0, 0.082, -0.094)];
  for (const sd of [-1, 1]) {
    const thigh = colorize(ell(0.022, 0.04, 0.048, 8, 6), (x, y, z) => shade(mix(coat, back, ramp(0.01, 0.04, y) * 0.5), x, y, z));
    thigh.translate(sd * 0.036, 0.046, -0.04);
    sit.push(thigh, foot(sd * 0.03, 0.008, -0.022, 0.05, 0));
    sit.push(leg(V(sd * 0.017, 0.05, 0.042), V(sd * 0.018, 0.004, 0.055), 0.009, 0.007), foot(sd * 0.018, 0.004, 0.062, 0.012, 0));
  }
  // mid-hop: stretched out level, hind legs thrown back, forelegs reaching for the ground ahead
  const leapBody = torso(1.16);
  leapBody.rotateX(0.05);
  leapBody.translate(0, 0.078, 0);
  const leap: THREE.BufferGeometry[] = [leapBody, chest(0, 0.082, 0.07, -1.1), head(0, 0.104, 0.108, 0.12), ...ears(0, 0.104, 0.108, 1), tail(0, 0.092, -0.102)];
  for (const sd of [-1, 1]) {
    const thigh = colorize(ell(0.021, 0.036, 0.046, 8, 6), (x, y, z) => shade(mix(coat, back, ramp(0.01, 0.04, y) * 0.5), x, y, z));
    thigh.translate(sd * 0.034, 0.07, -0.058);
    leap.push(thigh, leg(V(sd * 0.03, 0.058, -0.08), V(sd * 0.03, 0.03, -0.13), 0.013, 0.008), foot(sd * 0.03, 0.026, -0.158, 0.034, -0.35));
    leap.push(leg(V(sd * 0.018, 0.066, 0.06), V(sd * 0.019, 0.026, 0.118), 0.008, 0.006), foot(sd * 0.019, 0.024, 0.124, 0.011, 0.6));
  }
  return { sit: merge(sit), leap: merge(leap) };
}

// ------------------------------------------------------------------ pigs
/** Where the head pivots on the body, and where the legs hang from it (x, z at PIG_HIP_Y). */
export const PIG_NECK: [number, number, number] = [0, 0.2, 0.15];
export const PIG_HIP_Y = 0.14;
export const PIG_HIPS: [number, number][] = [[-0.07, 0.105], [0.07, 0.105], [-0.07, -0.11], [0.07, -0.11]];

/**
 * A farm pig facing +z at full size, the ground at y 0. `body` is the barrel with its curly tail
 * and mud splashed up the belly, `spotted` the same barrel with the black patches of an Old Spot;
 * `head` pivots at PIG_NECK (its origin) with the jowls, the snout and the flaps of ears; `leg`
 * hangs from the hip at its origin down to a muddy trotter. `good` is a whole pig in one piece
 * for carriers' shoulders and ships' decks.
 */
export function buildPigGeos() {
  const wool = lin(0xe8dfc8), face = lin(0x625140), hoof = lin(0x342b23), eye = lin(0x171411);
  const colored = (g: THREE.BufferGeometry, color: [number, number, number]) => colorize(g, () => color);
  const ellipsoid = (rx: number, ry: number, rz: number, x: number, y: number, z: number, color: [number, number, number]) => {
    const g = new THREE.SphereGeometry(1, 10, 7); g.scale(rx, ry, rz); g.translate(x, y, z); return colored(g, color);
  };
  const woolParts = () => {
    const parts = [ellipsoid(.13, .13, .22, 0, .23, 0, wool)];
    for (let k = 0; k < 18; k++) {
      const a = k * 2.399, z = -.17 + (k % 6) * .064;
      parts.push(ellipsoid(.055, .05, .065, Math.sin(a) * .105, .23 + Math.cos(a) * .1, z, wool));
    }
    parts.push(ellipsoid(.025, .06, .025, 0, .20, -.235, wool));
    return parts;
  };
  const headParts = () => {
    const parts = [ellipsoid(.06, .095, .08, 0, .045, .09, face), ellipsoid(.045, .06, .045, 0, .003, .145, face)];
    for (const side of [-1, 1]) {
      parts.push(ellipsoid(.055, .018, .026, side * .08, .10, .065, face));
      parts.push(ellipsoid(.008, .009, .009, side * .047, .072, .145, eye));
    }
    return parts;
  };
  const legPart = () => {
    const g = new THREE.CylinderGeometry(.018, .016, PIG_HIP_Y, 7); g.translate(0, -PIG_HIP_Y / 2, 0);
    return colorize(g, (_x, y) => y < -.11 ? hoof : face);
  };
  const body = merge(woolParts()), spotted = body.clone(), head = merge(headParts()), leg = prep(legPart());
  const whole = woolParts();
  for (const g of headParts()) whole.push(g.translate(...PIG_NECK));
  for (const [x, z] of PIG_HIPS) whole.push(legPart().translate(x, PIG_HIP_Y, z));
  const good = merge(whole); good.scale(.55, .55, .55);
  return { body, spotted, head, leg, good };
}

// ------------------------------------------------------------------ donkeys
/** Joints of the donkey: the neck (with the head) pivots at DONKEY_NECK, the upper legs hang
 * from DONKEY_HIPS and the lower legs from DONKEY_KNEE below them. */
export const DONKEY_NECK: [number, number, number] = [0, 0.52, 0.19];
export const DONKEY_HIPS: [number, number, number][] = [[-0.072, 0.37, 0.17], [0.072, 0.37, 0.17], [-0.078, 0.365, -0.18], [0.078, 0.365, -0.18]];
export const DONKEY_KNEE = 0.18;

/**
 * A pack donkey facing +z, the ground at y 0: `body` is the grey-brown barrel with the dark
 * stripe down the back and across the shoulders, a pale belly and the tufted tail; `neck` rises
 * from DONKEY_NECK with a short upright mane and carries the big head, pale muzzle, ringed eyes
 * and long dark-tipped ears; `upper` and `lower` are the halves of a sturdy leg with a pale sock
 * and a dark hoof; `pack` is the saddle blanket and girth, drawn only while it carries something.
 */
export function buildDonkeyGeos() {
  const coat = lin(0x7c7066), dark = lin(0x3a312b), pale = lin(0xd6cdbf), black = lin(0x171311), hoofC = lin(0x2a241f), nose = lin(0x5a4c44);
  const mix = (a: number[], b: number[], k: number): [number, number, number] => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  const ramp = (e0: number, e1: number, v: number) => { const t = Math.max(0, Math.min(1, (v - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
  const shade = (c: [number, number, number], x: number, y: number, z: number): [number, number, number] => {
    const k = 0.93 + hash2(Math.round(x * 70), Math.round(y * 70) + Math.round(z * 70) * 3, 5) * 0.14;
    return [c[0] * k, c[1] * k, c[2] * k];
  };
  const flat = (g: THREE.BufferGeometry, c: [number, number, number]) => colorize(g, (x, y, z) => shade(c, x, y, z));
  const CY = 0.47;

  // a stocky barrel, turned along z, with a little sag to the belly
  const key = [[0, -0.285], [0.07, -0.275], [0.11, -0.25], [0.136, -0.2], [0.148, -0.13], [0.15, -0.05], [0.149, 0.03],
    [0.146, 0.1], [0.136, 0.17], [0.112, 0.23], [0.075, 0.27], [0, 0.285]];
  const prof = new THREE.SplineCurve(key.map(([r, a]) => new THREE.Vector2(r, a))).getPoints(22);
  for (const v of prof) v.x = Math.max(0, v.x);
  let barrel: THREE.BufferGeometry = new THREE.LatheGeometry(prof, 20);
  barrel.rotateX(Math.PI / 2);
  barrel.deleteAttribute('normal');
  barrel.deleteAttribute('uv');
  barrel = mergeVertices(barrel, 1e-5);
  {
    const p = barrel.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i), z = p.getZ(i);
      p.setXYZ(i, p.getX(i) * 0.8, y > 0 ? y * 0.92 : y * (1 + 0.1 * Math.max(0, Math.cos(z * 5))), z);
    }
  }
  barrel.computeVertexNormals();
  barrel.translate(0, CY, 0);
  colorize(barrel, (x, y, z) => {
    let c = mix(coat, pale, ramp(CY - 0.05, CY - 0.11, y));
    // the dark stripe along the spine and the cross over the shoulders
    const spine = ramp(0.035, 0.012, Math.abs(x)) * ramp(CY + 0.08, CY + 0.12, y);
    const cross = ramp(0.03, 0.008, Math.abs(z - 0.13)) * ramp(CY - 0.02, CY + 0.06, y);
    c = mix(c, dark, Math.max(spine, cross) * 0.85);
    return shade(c, x, y, z);
  });
  const tail = merge([
    colorize(taperRod(new THREE.Vector3(0, CY + 0.06, -0.272), new THREE.Vector3(0, CY - 0.13, -0.31), 0.016, 0.01), (x, y, z) => shade(coat, x, y, z)),
    flat(new THREE.SphereGeometry(0.028, 8, 6).scale(0.7, 1.5, 0.7).translate(0, CY - 0.16, -0.312), black),
  ]);
  const body = merge([barrel, tail]);

  // the neck and head, in neck space from the pivot: a thick neck, the head angled nose-down
  const parts: THREE.BufferGeometry[] = [];
  const neckG = taperRod(new THREE.Vector3(0, -0.04, -0.04), new THREE.Vector3(0, 0.19, 0.13), 0.09, 0.062, 14);
  parts.push(colorize(neckG, (x, y, z) => shade(mix(coat, pale, ramp(0.0, 0.05, z - y * 0.7) * 0.5), x, y, z)));
  const mane = new THREE.BoxGeometry(0.022, 0.05, 0.26);
  mane.rotateX(-0.95);
  mane.translate(0, 0.1, 0.02);
  parts.push(flat(mane, dark));
  const skull = new THREE.SphereGeometry(0.078, 14, 10);
  skull.scale(0.8, 0.88, 1.2);
  skull.translate(0, 0.215, 0.16);
  parts.push(flat(skull, coat));
  const muzzle = taperRod(new THREE.Vector3(0, 0.2, 0.2), new THREE.Vector3(0, 0.125, 0.315), 0.06, 0.05, 14);
  parts.push(colorize(muzzle, (x, y, z) => shade(mix(coat, pale, ramp(0.24, 0.29, z)), x, y, z)));
  const tip = new THREE.SphereGeometry(0.052, 12, 9);
  tip.scale(1, 0.9, 0.9);
  tip.translate(0, 0.12, 0.32);
  parts.push(colorize(tip, (x, y, z) => shade(mix(pale, nose, ramp(0.33, 0.36, z) * 0.8), x, y, z)));
  for (const sd of [-1, 1]) {
    const nostril = new THREE.SphereGeometry(0.011, 6, 5);
    nostril.translate(sd * 0.022, 0.13, 0.36);
    const ring = new THREE.SphereGeometry(0.021, 8, 6);
    ring.translate(sd * 0.05, 0.235, 0.185);
    const eye = new THREE.SphereGeometry(0.013, 8, 6);
    eye.translate(sd * 0.057, 0.237, 0.192);
    // long ears standing up in a V, pale inside with dark tips
    const ear = new THREE.SphereGeometry(0.04, 10, 7);
    ear.scale(0.45, 1.9, 0.26);
    ear.translate(0, 0.07, 0);
    ear.rotateX(-0.3);
    ear.rotateZ(-sd * 0.32);
    ear.translate(sd * 0.035, 0.27, 0.125);
    parts.push(flat(nostril, black), flat(ring, pale), flat(eye, black),
      colorize(ear, (x, y, z) => shade(mix(mix(coat, pale, ramp(0.015, 0.0, Math.abs(z - 0.13)) * 0.4), black, ramp(0.36, 0.41, y)), x, y, z)));
  }
  const neck = merge(parts);

  // a sturdy leg in two halves
  const upperG = new THREE.CylinderGeometry(0.05, 0.026, DONKEY_KNEE, 9);
  upperG.translate(0, -DONKEY_KNEE / 2, 0);
  const upper = merge([colorize(upperG, (x, y, z) => shade(coat, x, y, z))]);
  const lowerLen = 0.37 - DONKEY_KNEE;
  const lowerG = new THREE.CylinderGeometry(0.025, 0.021, lowerLen, 8);
  lowerG.translate(0, -lowerLen / 2, 0);
  const hoofG = new THREE.CylinderGeometry(0.024, 0.028, 0.036, 8);
  hoofG.translate(0, -lowerLen + 0.018, 0);
  const lower = merge([colorize(lowerG, (x, y, z) => shade(mix(coat, pale, ramp(-0.08, -0.13, y)), x, y, z)), flat(hoofG, hoofC)]);

  // pack saddle: a striped blanket over the back with a girth strap
  const blanket = new THREE.BoxGeometry(0.4, 0.035, 0.3);
  blanket.translate(0, 0.615, 0.0);
  colorize(blanket, (x) => (Math.sin(x * 40) > 0 ? [0.5, 0.14, 0.11] : [0.7, 0.62, 0.45]));
  // the girth goes round the barrel just behind the elbows
  const strap = new THREE.TorusGeometry(0.175, 0.012, 5, 20);
  strap.scale(0.76, 0.84, 1);
  strap.translate(0, 0.462, 0.08);
  const pack = merge([blanket, flat(strap, lin(0x5a3f28))]);
  return { body, neck, upper, lower, pack };
}

// ------------------------------------------------------------------ catapult
/** the catapult's pennant cloth (see CatapultsRenderer) */
export const CATAPULT_PENNANT = { len: 0.26, height: 0.13, align: true };

/**
 * A torsion catapult on four wheels, facing +z. `frame` is the chassis with the A-frame and the
 * windlass; `wheel` is one wheel centred on its axle (placed four times); `arm` is the throwing
 * arm pivoting about the x axis at its origin, beam along +y with the cup at the far end and the
 * counterweight past the pivot; `stone` sits in the cup (arm space); `flag` is a white pennant
 * tinted per instance with the owner's colour. Axle centres: x ±0.36, y 0.22, z ±0.38.
 */
export function buildCatapultGeos() {
  const wood = lin(0x8a6640), woodD = lin(0x5a4028), iron = lin(0x3a3c42), rope = lin(0x9a8862), stone = lin(0x6e6a64);
  const tint = (g: THREE.BufferGeometry, c: [number, number, number], v = 0.1) => colorize(g, (x, y, z) => {
    const k = 1 - v + hash2(Math.round(x * 50), Math.round(y * 50) + Math.round(z * 50) * 3, 9) * v * 2;
    return [c[0] * k, c[1] * k, c[2] * k];
  });
  const B = (w: number, h: number, d: number, x: number, y: number, z: number, c = wood, rx = 0, ry = 0, rz = 0) => {
    const g = new THREE.BoxGeometry(w, h, d);
    if (rz) g.rotateZ(rz);
    if (rx) g.rotateX(rx);
    if (ry) g.rotateY(ry);
    g.translate(x, y, z);
    return tint(g, c);
  };
  const C = (r: number, h: number, x: number, y: number, z: number, c = wood, axis: 'x' | 'y' | 'z' = 'x', seg = 8) => {
    const g = new THREE.CylinderGeometry(r, r, h, seg);
    if (axis === 'x') g.rotateZ(Math.PI / 2); else if (axis === 'z') g.rotateX(Math.PI / 2);
    g.translate(x, y, z);
    return tint(g, c);
  };
  const frame: THREE.BufferGeometry[] = [];
  // chassis rails and cross beams
  for (const sx of [-1, 1]) frame.push(B(0.09, 0.1, 1.12, sx * 0.3, 0.3, 0));
  for (const z of [-0.48, 0, 0.48]) frame.push(B(0.7, 0.08, 0.09, 0, 0.3, z, woodD));
  // axles
  for (const z of [-0.38, 0.38]) frame.push(C(0.025, 0.82, 0, 0.22, z, iron));
  // A-frame: posts, braces and the padded stop bar
  for (const sx of [-1, 1]) {
    frame.push(B(0.07, 0.62, 0.07, sx * 0.3, 0.64, 0.14));
    frame.push(B(0.06, 0.62, 0.06, sx * 0.3, 0.6, 0.36, wood, -0.62));
    frame.push(B(0.06, 0.5, 0.06, sx * 0.3, 0.52, -0.1, wood, 0.55));
  }
  frame.push(B(0.76, 0.08, 0.1, 0, 0.95, 0.14, woodD));
  frame.push(B(0.5, 0.11, 0.15, 0, 0.955, 0.14, rope, 0, 0, 0));
  // torsion skein at the pivot and the windlass at the back
  frame.push(C(0.065, 0.62, 0, 0.45, 0.12, rope, 'x', 10));
  frame.push(C(0.045, 0.74, 0, 0.42, -0.44, woodD));
  for (const sx of [-1, 1]) for (const a of [0, Math.PI / 2]) frame.push(B(0.03, 0.26, 0.03, sx * 0.4, 0.42, -0.44, woodD, a));
  // pennant pole on the rear left post
  frame.push(B(0.022, 0.55, 0.022, -0.34, 1.2, 0.14, woodD));
  const wheel: THREE.BufferGeometry[] = [];
  const rim = new THREE.TorusGeometry(0.15, 0.028, 6, 14);
  rim.rotateY(Math.PI / 2);
  wheel.push(tint(rim, woodD));
  wheel.push(C(0.045, 0.09, 0, 0, 0, iron));
  for (let k = 0; k < 4; k++) wheel.push(B(0.022, 0.3, 0.025, 0, 0, 0, wood, (k * Math.PI) / 4));
  const arm: THREE.BufferGeometry[] = [];
  arm.push(B(0.065, 1.22, 0.065, 0, 0.36, 0));
  arm.push(B(0.2, 0.17, 0.17, 0, -0.2, 0, stone));
  arm.push(tint(new THREE.TorusGeometry(0.105, 0.022, 6, 12).rotateX(Math.PI / 2).translate(0, 0.99, 0), iron, 0.04));
  arm.push(C(0.1, 0.05, 0, 0.955, 0, woodD, 'y', 10));
  arm.push(B(0.03, 0.4, 0.03, 0, 0.75, 0.05, iron));
  const st = new THREE.DodecahedronGeometry(0.1, 0);
  st.translate(0, 1.07, 0);
  // a cloth plane hoisted on the pole; it keeps its uvs, which the flag shader bends it by
  const pennant = new THREE.PlaneGeometry(CATAPULT_PENNANT.len, CATAPULT_PENNANT.height, 10, 2);
  pennant.translate(-0.33 + CATAPULT_PENNANT.len / 2, 1.4, 0.14);
  colorize(pennant, () => [1, 1, 1]);
  return { frame: merge(frame), wheel: merge(wheel), arm: merge(arm), stone: prep(tint(st, stone, 0.18)), flag: pennant.toNonIndexed() };
}

// ------------------------------------------------------------------ goods
export function buildGoodGeos(): Record<Good, THREE.BufferGeometry> {
  const c = (g: THREE.BufferGeometry, hex: number, v = 0.12) => colorize(g, (x, y, z) => {
    const b = lin(hex);
    const k = 1 - v + hash2(Math.round(x * 90), Math.round(y * 90) + Math.round(z * 90) * 3, 1) * v * 2;
    return [b[0] * k, b[1] * k, b[2] * k];
  });
  const sack = (hex: number) => {
    const g = new THREE.SphereGeometry(0.09, 8, 6);
    g.scale(1, 1.25, 0.8);
    g.translate(0, 0.1, 0);
    const tie = new THREE.CylinderGeometry(0.025, 0.035, 0.05, 6);
    tie.translate(0, 0.21, 0);
    return merge([c(g, hex), c(tie, 0x8a6a40)]);
  };
  const lump = (hex: number, seed: number) => {
    const g = new THREE.DodecahedronGeometry(0.085, 0);
    const p = g.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) * 0.75);
    g.translate(0, 0.07, 0);
    g.computeVertexNormals();
    return c(g, hex, 0.25 + seed * 0);
  };
  const handle = (len: number) => { const g = new THREE.BoxGeometry(0.022, len, 0.022); g.translate(0, len / 2, 0); return c(g, 0x7a5a38); };
  const metal = (w: number, h: number, d: number, x: number, y: number, z: number, hex = 0x9aa0a6) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); return c(g, hex, 0.05); };

  // a log: rough bark along its length (its own vertices, so the pale ends cannot bleed over it),
  // sawn ends showing the rings, and the stub of a lopped branch
  const logG = (() => {
    const L = 0.42;
    const bark = new THREE.CylinderGeometry(0.056, 0.061, L, 11, 5, true);
    const bp = bark.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < bp.count; i++) {
      const x = bp.getX(i), y = bp.getY(i), z = bp.getZ(i);
      const k = 0.93 + 0.1 * hash2(Math.round(Math.atan2(z, x) * 4), Math.round(y * 30), 7);
      bp.setXYZ(i, x * k, y, z * k);
    }
    bark.computeVertexNormals();
    const barkC = lin(0x5a4130), barkD = lin(0x3a2a1f);
    colorize(bark, (x, y, z) => {
      const n = hash2(Math.round(Math.atan2(z, x) * 5), Math.round(y * 24), 3);
      const k = 0.85 + n * 0.3;
      const c = n > 0.7 ? barkD : barkC;
      return [c[0] * k, c[1] * k, c[2] * k];
    });
    const wood = lin(0xd9b77e), ring = lin(0xb08650), edge = lin(0x6a4a30);
    const cap = (y: number, r: number, flip: boolean) => {
      const g = new THREE.CircleGeometry(r, 11, 0, Math.PI * 2);
      g.rotateX(flip ? Math.PI / 2 : -Math.PI / 2);
      g.translate(0, y, 0);
      // CircleGeometry has only a centre and a rim: add rings in between for the growth rings
      const out = new THREE.RingGeometry(0, r, 11, 4);
      out.rotateX(flip ? Math.PI / 2 : -Math.PI / 2);
      out.translate(0, y, 0);
      g.dispose();
      return colorize(out, (x, _y, z) => {
        const d = Math.hypot(x, z) / r;
        return d > 0.88 ? edge : Math.sin(d * 16) > 0.3 ? ring : wood;
      });
    };
    const stub = new THREE.CylinderGeometry(0.014, 0.02, 0.05, 6);
    stub.rotateZ(-0.9);
    stub.translate(0.05, 0.06, 0);
    const g = merge([bark, cap(L / 2, 0.061, false), cap(-L / 2, 0.056, true), c(stub, 0x4a3526)]);
    g.rotateZ(Math.PI / 2);
    g.translate(0, 0.06, 0);
    return g;
  })();
  const board = new THREE.BoxGeometry(0.44, 0.03, 0.1);
  board.translate(0, 0.015, 0);
  const stone = new THREE.BoxGeometry(0.16, 0.12, 0.13, 2, 2, 2);
  {
    const sp = stone.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < sp.count; i++) {
      const j = 0.9 + hash2(Math.round(sp.getX(i) * 200), Math.round(sp.getY(i) * 200) + Math.round(sp.getZ(i) * 200) * 3, 5) * 0.2;
      sp.setXYZ(i, sp.getX(i) * j, sp.getY(i) * j, sp.getZ(i) * j);
    }
    stone.computeVertexNormals();
  }
  stone.translate(0, 0.06, 0);
  const bread = new THREE.SphereGeometry(0.075, 8, 6);
  bread.scale(1.4, 0.7, 0.9);
  bread.translate(0, 0.05, 0);
  const fish = new THREE.SphereGeometry(0.05, 8, 6);
  fish.scale(2.6, 0.7, 0.9);
  fish.translate(0, 0.04, 0);
  const fishTail = new THREE.ConeGeometry(0.04, 0.06, 4);
  fishTail.rotateZ(Math.PI / 2);
  fishTail.translate(-0.15, 0.04, 0);
  const meat = new THREE.SphereGeometry(0.07, 8, 6);
  meat.scale(1.2, 0.9, 1);
  meat.translate(0, 0.06, 0);
  const bone = new THREE.CylinderGeometry(0.012, 0.012, 0.12, 5);
  bone.rotateZ(Math.PI / 2);
  bone.translate(0.1, 0.06, 0);
  const bucket = new THREE.CylinderGeometry(0.07, 0.055, 0.12, 10);
  bucket.translate(0, 0.06, 0);
  const waterTop = new THREE.CircleGeometry(0.065, 10);
  waterTop.rotateX(-Math.PI / 2);
  waterTop.translate(0, 0.11, 0);
  const bar = (hex: number) => { const g = new THREE.BoxGeometry(0.16, 0.05, 0.07); g.translate(0, 0.025, 0); return c(g, hex, 0.04); };
  const sword = merge([metal(0.025, 0.36, 0.008, 0, 0.26, 0, 0xc8ccd0), metal(0.1, 0.02, 0.02, 0, 0.08, 0, 0x8a6a30), handle(0.08)]);
  // a bow: one smooth limb curving round to slightly recurved tips, a leather grip and the string
  const bow = (() => {
    const pts: THREE.Vector3[] = [];
    for (let k = 0; k <= 12; k++) {
      const a = -0.92 + (k / 12) * 1.84, tipK = Math.max(0, Math.abs(a) - 0.7) / 0.22;
      pts.push(new THREE.Vector3(Math.cos(a) * 0.2 - 0.2 - tipK * tipK * 0.012, Math.sin(a) * 0.2 + 0.2, 0));
    }
    const limb = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.008, 5, false);
    const grip = new THREE.CylinderGeometry(0.012, 0.012, 0.055, 7);
    grip.translate(0, 0.2, 0);
    const string = taperRod(pts[0], pts[pts.length - 1], 0.0022, 0.0022, 3);
    return merge([c(limb, 0x8a5a30), c(grip, 0x4a2e1c), c(string, 0xe8e2d0, 0.02)]);
  })();

  const axe = merge([handle(0.34), metal(0.09, 0.07, 0.015, 0.04, 0.3, 0)]);
  const pickaxe = merge([handle(0.34), metal(0.2, 0.025, 0.02, 0, 0.32, 0)]);
  const saw = merge([metal(0.3, 0.07, 0.006, 0.12, 0.05, 0), handle(0.1)]);
  const hammer = merge([handle(0.26), metal(0.08, 0.05, 0.05, 0, 0.27, 0, 0x606468)]);
  const shovel = merge([handle(0.36), metal(0.08, 0.1, 0.012, 0, 0.4, 0)]);
  const scythe = merge([handle(0.42), metal(0.2, 0.02, 0.012, 0.09, 0.42, 0)]);
  const amphora = (() => {
    const prof = [[0.0, 0.0], [0.035, 0.012], [0.07, 0.06], [0.085, 0.12], [0.078, 0.18], [0.05, 0.23], [0.03, 0.26], [0.032, 0.29], [0.042, 0.3]]
      .map(([r, y]) => new THREE.Vector2(r, y));
    const body = new THREE.LatheGeometry(prof, 12);
    const bc = lin(0xb4643a), band = lin(0x3a1c14);
    colorize(body, (_x, y) => (y > 0.13 && y < 0.16 ? band : [bc[0] * (0.85 + y), bc[1] * (0.85 + y), bc[2] * (0.85 + y)]));
    const hs: THREE.BufferGeometry[] = [];
    for (const sx of [-1, 1]) {
      const hdl = new THREE.TorusGeometry(0.035, 0.009, 5, 8, Math.PI);
      hdl.rotateZ(sx > 0 ? -Math.PI / 2 : Math.PI / 2);
      hdl.translate(sx * 0.045, 0.235, 0);
      hs.push(c(hdl, 0xa85a34));
    }
    return merge([body, ...hs]);
  })();
  const rod = merge([(() => { const g = new THREE.CylinderGeometry(0.006, 0.012, 0.6, 4); g.translate(0, 0.3, 0); return c(g, 0x9a7a50); })()]);

  return {
    log: logG, board: c(prep(board), 0xc8a070), stone: c(prep(stone), 0x8a867e, 0.2),
    grain: sack(0xd8c070), flour: sack(0xf0ece0), bread: c(prep(bread), 0xb07030),
    fish: merge([c(fish, 0xa8b8c0), c(fishTail, 0x8898a0)]), meat: merge([c(meat, 0xb03a30), c(bone, 0xf0e8d8)]),
    pig: buildPigGeos().good, water: merge([c(bucket, 0x8a6a48), c(waterTop, 0x4a8ab0, 0.02)]),
    coal: lump(0x222224, 0), ironore: lump(0x8a4a30, 1), goldore: lump(0xc8a040, 2),
    iron: bar(0x5a5e64), gold: bar(0xe8b840), sword, bow, wine: amphora,
    axe, pickaxe, saw, hammer, shovel, scythe, rod,
  };
}

// ------------------------------------------------------------------ workshop props
/** What a worker handles in the yard (work.ts): smiths' tongs and the hot blanks they shape, the
 *  smelter's crucible and its melt, the baker's peel and dough, the butcher's cleaver, a bow stave
 *  and a practice arrow. Blanks lie flat along x; tongs, cleaver and stave rise along +y from the grip;
 *  the crucible and the peel sit at the origin with their handles running back along -z. */
export type WorkGeo =
  | 'tongs' | 'crucible' | 'melt' | 'stream' | 'peel' | 'dough' | 'cleaver' | 'stave' | 'arrow' | 'blank'
  | 'h_axe' | 'h_pickaxe' | 'h_saw' | 'h_hammer' | 'h_shovel' | 'h_scythe' | 'h_rod' | 'h_sword';

export function buildWorkGeos(): Record<WorkGeo, THREE.BufferGeometry> {
  const c = (g: THREE.BufferGeometry, hex: number, v = 0.06) => colorize(prep(g), (x, y, z) => {
    const b = lin(hex);
    const k = 1 - v + hash2(Math.round(x * 90), Math.round(y * 90) + Math.round(z * 90) * 3, 2) * v * 2;
    return [b[0] * k, b[1] * k, b[2] * k];
  });
  const bx = (w: number, h: number, d: number, x: number, y: number, z: number, hex: number, rz = 0, rx = 0) => {
    const g = new THREE.BoxGeometry(w, h, d);
    if (rx) g.rotateX(rx);
    if (rz) g.rotateZ(rz);
    g.translate(x, y, z);
    return c(g, hex);
  };
  const IRON = 0x3c3d42, STEEL = 0x8e949a, WOOD = 0x7a5a38;
  // tongs: two long arms pivoting on a rivet, the jaws closing at the top
  const tongs = merge([
    bx(0.009, 0.24, 0.009, -0.009, 0.12, 0, IRON, 0.035), bx(0.009, 0.24, 0.009, 0.009, 0.12, 0, IRON, -0.035),
    bx(0.008, 0.07, 0.009, 0.004, 0.27, 0, IRON, 0.12), bx(0.008, 0.07, 0.009, -0.004, 0.27, 0, IRON, -0.12),
    (() => { const g = new THREE.CylinderGeometry(0.009, 0.009, 0.024, 6); g.rotateZ(Math.PI / 2); g.translate(0, 0.235, 0); return c(g, 0x55565c); })(),
  ]);
  // a clay crucible with a long iron shank to hold it by
  const crucible = merge([
    (() => { const g = new THREE.CylinderGeometry(0.048, 0.034, 0.07, 10, 1, true); g.translate(0, 0.035, 0); return c(g, 0x5a4a44, 0.12); })(),
    (() => { const g = new THREE.CircleGeometry(0.034, 10); g.rotateX(Math.PI / 2); return c(g, 0x4a3c36); })(),
    (() => { const g = new THREE.TorusGeometry(0.05, 0.007, 4, 12); g.rotateX(Math.PI / 2); g.translate(0, 0.045, 0); return c(g, IRON); })(),
    bx(0.012, 0.012, 0.2, 0, 0.045, -0.15, IRON),
    bx(0.028, 0.028, 0.07, 0, 0.045, -0.28, WOOD),
  ]);
  const melt = (() => { const g = new THREE.CircleGeometry(0.043, 12); g.rotateX(-Math.PI / 2); g.translate(0, 0.058, 0); return c(g, 0x6a3a1a, 0); })();
  // a molten stream one unit long rising from where it lands; scaled to the drop in the scene
  const stream = (() => { const g = new THREE.CylinderGeometry(0.012, 0.018, 1, 6, 1, true); g.translate(0, 0.5, 0); return c(g, 0x6a3a1a, 0); })();
  // the baker's peel: a flat blade on a long pole
  const peel = merge([
    (() => { const g = new THREE.CylinderGeometry(0.075, 0.075, 0.01, 12, 1, false, -Math.PI * 0.7, Math.PI * 1.4); g.scale(1, 1, 1.15); return c(g, 0xb89060, 0.1); })(),
    bx(0.07, 0.01, 0.05, 0, 0, -0.085, 0xb89060),
    (() => { const g = new THREE.CylinderGeometry(0.009, 0.01, 0.6, 6); g.rotateX(Math.PI / 2); g.translate(0, 0.005, -0.4); return c(g, WOOD); })(),
  ]);
  const dough = (() => { const g = blob(0.07, 0, 0.03, 0, 11, 1, 0.5); return c(g, 0xf0dcb0, 0.05); })();
  const cleaver = merge([
    bx(0.022, 0.1, 0.022, 0, 0.05, 0, 0x5a3a24),
    bx(0.075, 0.07, 0.006, 0.03, 0.125, 0, STEEL),
  ]);
  const stave = (() => {
    const pts: THREE.Vector3[] = [];
    for (let k = 0; k <= 8; k++) { const t = k / 8; pts.push(new THREE.Vector3(Math.sin(t * Math.PI) * 0.012, t * 0.42, 0)); }
    return c(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.009, 5, false), 0xa87a48, 0.1);
  })();
  const arrow = merge([
    bx(0.006, 0.006, 0.26, 0, 0, 0, 0xc8a878),
    (() => { const g = new THREE.ConeGeometry(0.01, 0.03, 4); g.rotateX(Math.PI / 2); g.translate(0, 0, 0.14); return c(g, STEEL); })(),
    bx(0.002, 0.018, 0.04, 0, 0.006, -0.11, 0xe8e0d0), bx(0.018, 0.002, 0.04, 0, 0, -0.11, 0xe8e0d0),
  ]);
  const blank = bx(0.15, 0.03, 0.045, 0, 0.015, 0, 0x5a5e64);
  // the metal of each tool as it comes off the anvil, before it gets its handle
  const head = (parts: THREE.BufferGeometry[]) => merge(parts);
  return {
    tongs, crucible, melt, stream, peel, dough, cleaver, stave, arrow, blank,
    h_axe: head([bx(0.07, 0.014, 0.085, 0, 0.007, 0, STEEL), bx(0.03, 0.03, 0.03, -0.045, 0.015, 0, STEEL)]),
    h_pickaxe: head([bx(0.2, 0.02, 0.024, 0, 0.012, 0, STEEL, 0), bx(0.03, 0.032, 0.03, 0, 0.016, 0, STEEL)]),
    h_saw: head([bx(0.26, 0.006, 0.06, 0, 0.003, 0, STEEL)]),
    h_hammer: head([bx(0.08, 0.045, 0.045, 0, 0.022, 0, 0x6a6e72)]),
    h_shovel: head([bx(0.08, 0.012, 0.1, 0, 0.006, 0, STEEL), bx(0.02, 0.02, 0.05, 0, 0.01, -0.07, STEEL)]),
    h_scythe: head([bx(0.2, 0.01, 0.02, 0, 0.005, 0, STEEL, 0), bx(0.05, 0.01, 0.018, 0.11, 0.005, 0.012, STEEL)]),
    h_rod: head([bx(0.06, 0.012, 0.012, 0, 0.006, 0, STEEL), bx(0.012, 0.012, 0.03, 0.03, 0.006, 0.015, STEEL)]),
    h_sword: head([bx(0.34, 0.008, 0.028, 0.02, 0.004, 0, 0xc8ccd0), bx(0.05, 0.012, 0.012, -0.16, 0.006, 0, STEEL)]),
  };
}
