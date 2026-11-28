// Shared workshop/courtyard dressing. Near geometry carries craft detail; distant
// models retain the silhouette and material breaks without tiny fittings.
import * as THREE from 'three';
import { ModelBuilder, box, cyl, getDetail, setDetail } from './geom';

export const SETTLEMENT_PROPS = ['amphora', 'storage-jar', 'woven-basket', 'loom', 'water-trough', 'timber-rack'] as const;
export type SettlementProp = typeof SETTLEMENT_PROPS[number];

function lathe(m: ModelBuilder, material: string, profile: number[][], segments: number) {
  m.add(material, new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segments));
}
function ring(m: ModelBuilder, material: string, radius: number, tube: number, y: number, segments: number) {
  m.add(material, new THREE.TorusGeometry(radius, tube, 4, segments), 0, y, 0, 0, Math.PI / 2);
}

export function addSettlementProp(m: ModelBuilder, kind: SettlementProp, x = 0, y = 0, z = 0, scale = 1, yaw = 0, tilt = 0) {
  const sub = new ModelBuilder(), near = getDetail() === 1, seg = near ? 24 : 8;
  if (kind === 'amphora' || kind === 'storage-jar') {
    const wide = kind === 'storage-jar';
    // Closed foot, rounded shoulder, rolled rim and actual inner neck; no open
    // single-sided mouth showing through the vessel from the overhead camera.
    const profile = wide
      ? [[0, 0], [.10, 0], [.13, .03], [.19, .10], [.21, .23], [.18, .34], [.12, .39], [.12, .43], [.14, .44], [.14, .46], [.105, .46], [.10, .42], [.10, .37], [0, .35]]
      : [[0, 0], [.045, 0], [.06, .03], [.10, .10], [.12, .19], [.11, .27], [.075, .33], [.044, .38], [.045, .425], [.06, .433], [.06, .45], [.035, .45], [.034, .39], [0, .365]];
    lathe(sub, 'terracotta', profile, seg);
    const shoulder = wide ? .15 : .067;
    for (const side of [-1, 1]) {
      sub.add('terracotta', new THREE.TorusGeometry(wide ? .06 : .052, .013, near ? 6 : 3, near ? 14 : 6, Math.PI), side * shoulder, .35, 0, 0, 0, -side * Math.PI / 2);
    }
    if (near) {
      // Wheel-thrown bands catch grazing light without a heavy extra texture.
      for (const [r, yy] of wide ? [[.201, .17], [.208, .23], [.191, .30]] : [[.118, .17], [.119, .21], [.113, .25]]) ring(sub, 'terracotta', r, .003, yy, seg);
      ring(sub, 'rope', wide ? .121 : .046, .006, wide ? .418 : .411, seg);
    }
  } else if (kind === 'woven-basket') {
    lathe(sub, 'hay', [[0, 0], [.11, 0], [.14, .035], [.18, .22], [.18, .24], [.158, .24], [.145, .07], [0, .055]], seg);
    ring(sub, 'rope', .17, .012, .235, seg);
    if (near) {
      for (let i = 0; i < 8; i++) ring(sub, 'rope', .143 + i * .0055, .0035, .04 + i * .024, seg);
      for (let i = 0; i < 16; i++) {
        const a = i * Math.PI / 8;
        const direction = new THREE.Vector3(Math.sin(a) * .04, .20, Math.cos(a) * .04);
        const rib = cyl(.004, .004, direction.length(), 4);
        rib.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize()));
        sub.add('hay', rib, Math.sin(a) * .14, .03, Math.cos(a) * .14);
      }
    }
  } else if (kind === 'loom') {
    for (const side of [-1, 1]) {
      sub.add('timber', box(.055, .83, .065), side * .28, .415, 0);
      sub.add('timber', box(.11, .055, .36), side * .28, .028, 0);
    }
    for (const yy of [.16, .73]) sub.add('wood', cyl(.025, .025, .62, near ? 12 : 6), -.31, yy, 0, 0, 0, -Math.PI / 2);
    const cloth = new THREE.PlaneGeometry(.46, .43, near ? 16 : 2, near ? 12 : 2);
    const p = cloth.getAttribute('position');
    for (let i = 0; i < p.count; i++) p.setZ(i, .018 * Math.sin(p.getX(i) * 27) + .025 * Math.cos(p.getY(i) * 6));
    cloth.computeVertexNormals();
    sub.add('canvas', cloth, 0, .46, .018);
    for (const yy of [.32, .36]) sub.add('trim0', box(.46, .018, .01), 0, yy, .048);
    if (near) for (let i = 0; i < 12; i++) {
      const xx = -.21 + i * .038;
      sub.add('rope', cyl(.002, .002, .57, 3), xx, .16, .025);
      sub.add('terracotta', cyl(.012, .009, .035, 6), xx, .10, .025);
    }
  } else if (kind === 'water-trough') {
    sub.add('stoneDark', box(.75, .08, .38), 0, .04, 0);
    for (const side of [-1, 1]) {
      sub.add('sandstone', box(.75, .18, .055), 0, .15, side * .17);
      sub.add('sandstone', box(.055, .18, .29), side * .35, .15, 0);
    }
    // Dark inset reads as the basin floor in both runtimes; no water shader needed.
    sub.add('dark', box(.63, .012, .26), 0, .09, 0);
    if (near) for (const side of [-1, 1]) sub.add('ashlar', box(.78, .025, .07), 0, .25, side * .17);
  } else {
    for (const xx of [-.36, .36]) {
      for (const zz of [-.15, .15]) sub.add('timber', box(.05, .42, .05), xx, .21, zz, 0, 0, zz);
      sub.add('timber', box(.07, .06, .43), xx, .28, 0);
    }
    for (let i = 0; i < (near ? 5 : 3); i++) {
      const yy = near ? .33 + i * .045 : .35 + i * .065;
      sub.add('planks', box(.98 - (i % 2) * .06, .032, .24), 0, yy, (i % 2) * .025);
    }
    if (near) for (const xx of [-.27, .27]) sub.add('rope', box(.014, .22, .28), xx, .43, .01);
  }
  const transform = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, tilt)), new THREE.Vector3(scale, scale, scale));
  for (const [material, parts] of sub.parts) for (const part of parts) m.addRaw(material, part.applyMatrix4(transform));
}

export function settlementPropBuilder(kind: SettlementProp): ModelBuilder {
  const previous = getDetail();
  const near = new ModelBuilder(), far = new ModelBuilder();
  try {
    setDetail(1); addSettlementProp(near, kind);
    setDetail(0); addSettlementProp(far, kind);
  } finally { setDetail(previous); }
  near.far = far;
  return near;
}
