/**
 * The first-person arm as ONE skinned, inked mesh per arm.
 *
 * The old arm was ~13 rigid pieces (sleeve, cuff, forearm, palm, ten finger capsules) with a ball
 * hiding every joint. This is a single continuous surface bound to a 19-bone skeleton, so elbows,
 * wrists and knuckles bend smoothly, the forearm twists along its length, and the whole arm is
 * one draw call (two draws for both arms instead of ~26).
 *
 * Rest pose ("arm space"): the arm runs straight along +Y from the shoulder (y = 0): upper arm to
 * the elbow (0.29), forearm to the wrist (0.56), palm to the knuckles (~0.65), fingers beyond.
 * +Z is the back of the arm and hand (it faces the camera when the arm points forward), -Z the
 * palm. The thumb sits at -X for the right arm (toward the body) and mirrors for the left.
 *
 * Bones (index): 0 upper, 1 fore, 2 twist (mid-forearm, carries half the hand's roll),
 * 3 hand, then four fingers x 3 phalanges (4..15) and the thumb x 3 (16..18).
 *
 * Design, shoulder to fingertip: a long sleeve with an elbow guard, a piped seam, a bold accent
 * band and a rolled, buttoned cuff; a bracer of three overlapping lames strapped and buckled over
 * the gauntlet, with a lit channel down its outer side and the swept, notched "shift fin" along
 * the back; a banded wrist; a glove armoured with a wrist plate and a knuckle plate, a lit inlay,
 * a lit knuckle line and four knuckle studs; plated finger backs and accent-painted fingertips.
 * Outline weight varies per part: heavy on the big sleeve forms, fine on the fingers, so the
 * figure reads like inked line art.
 *
 * Detail is layered flat plates (12 triangles each), not tessellation: the arm is richer than the
 * one it replaces and slightly lighter.
 */
import * as THREE from 'three';
import { lathe, PartBuilder, xf } from '../render/ink';
import { outfit as o } from './outfit';
import { box, slab, taper } from './shapes';

export const ARM = { upper: 0.29, fore: 0.27 } as const;
const ELBOW = ARM.upper;
const WRIST = ARM.upper + ARM.fore;
const TWIST = ELBOW + ARM.fore / 2;
const KNUCKLE = WRIST + 0.09;

const ss = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export interface FingerRig {
  /** proximal, middle, distal */
  bones: [THREE.Bone, THREE.Bone, THREE.Bone];
  /** Rest splay (radians): outer fingers fan out more. */
  spread: number;
}

export interface ArmRig {
  side: 1 | -1;
  group: THREE.Group;
  mesh: THREE.SkinnedMesh;
  upper: THREE.Bone;
  fore: THREE.Bone;
  twist: THREE.Bone;
  hand: THREE.Bone;
  fingers: FingerRig[];
  thumb: FingerRig;
  geometry: THREE.BufferGeometry;
  skeleton: THREE.Skeleton;
}

/** Weights along the arm: upper → fore/twist → hand, soft at the elbow and the wrist. */
function armSkin(_x: number, y: number, _z: number, out: number[]) {
  const wU = 1 - ss(ELBOW - 0.045, ELBOW + 0.045, y);
  const wH = ss(WRIST - 0.035, WRIST + 0.04, y);
  const rest = Math.max(0, 1 - wU - wH);
  const f = ss(ELBOW + 0.04, TWIST + 0.035, y);
  out[0] = 0;
  out[1] = wU;
  out[2] = 1;
  out[3] = rest * (1 - f);
  out[4] = 2;
  out[5] = rest * f;
  out[6] = 3;
  out[7] = wH;
}

/** Weights along one finger chain whose first joint sits at (y0) and whose bones start at `b0`. */
function fingerSkin(b0: number, y0: number, l1: number, l2: number) {
  return (_x: number, y: number, _z: number, out: number[]) => {
    const t = y - y0;
    const hb = 1 - ss(-0.007, 0.012, t);
    const wP = 1 - ss(l1 - 0.007, l1 + 0.007, t);
    const wD = ss(l1 + l2 - 0.007, l1 + l2 + 0.007, t);
    const wM = Math.max(0, 1 - wP - wD);
    const k = 1 - hb;
    out[0] = 3;
    out[1] = hb;
    out[2] = b0;
    out[3] = k * wP;
    out[4] = b0 + 1;
    out[5] = k * wM;
    out[6] = b0 + 2;
    out[7] = k * wD;
  };
}

/** A tapered finger tube along +Y from its root: knuckle swell, slim middle, rounded tip. */
function fingerProfile(len: number, r: number, l: [number, number, number]): [number, number][] {
  const [l1, l2, l3] = l.map((v) => v * len) as [number, number, number];
  return [
    [r * 0.9, -0.006],
    [r * 1.02, 0.01],
    [r, l1 - 0.004],
    [r * 0.97, l1 + 0.003],
    [r * 0.93, l1 + l2 - 0.003],
    [r * 0.92, l1 + l2 + 0.004],
    [r * 0.78, l1 + l2 + l3 * 0.8],
    [r * 0.38, l1 + l2 + l3 + 0.003],
    [0, l1 + l2 + l3 + 0.006],
  ];
}

export function buildArm(side: 1 | -1, mat: THREE.Material): ArmRig {
  const group = new THREE.Group();
  const upper = new THREE.Bone();
  const fore = new THREE.Bone();
  const twist = new THREE.Bone();
  const hand = new THREE.Bone();
  fore.position.y = ELBOW;
  twist.position.y = TWIST;
  hand.position.y = WRIST;
  group.add(upper, fore, twist, hand);
  const bones: THREE.Bone[] = [upper, fore, twist, hand];

  const b = new PartBuilder();
  const SKIN = { skin: armSkin } as const;
  const HALF_PI = Math.PI / 2;

  // ---- sleeve: long, slightly flared toward the shoulder
  b.add(
    lathe(
      [
        [0.05, -0.02],
        [0.062, 0.04],
        [0.056, 0.15],
        [0.054, ELBOW],
        [0.049, 0.36],
        [0.0445, 0.452],
      ],
      8,
      1,
      0.9,
    ),
    null,
    o.jacket,
    { tone: 'sleeve', inkW: 1.25, ...SKIN },
  )
    // elbow guard: a plate over the point of the elbow
    .add(taper(0.05, 0.016, 0.04, 0.012, 0.086), xf(0, ELBOW + 0.002, 0.047, 0.05), o.guard, {
      tone: 'trim',
      inkW: 0.9,
      ...SKIN,
    })
    // piped seam down the outside of the forearm
    .add(box(0.005, 0.118, 0.013), xf(side * 0.0478, 0.378, 0.006, 0, 0, side * 0.045), o.guard, {
      accent: true,
      noInk: true,
      ...SKIN,
    })
    // accent band: a stitched stripe around the forearm
    .add(
      lathe(
        [
          [0.0496, 0.376],
          [0.0481, 0.396],
        ],
        8,
        1,
        0.9,
      ),
      null,
      o.guard,
      { accent: true, noInk: true, ...SKIN },
    )
    // rolled cuff with a button tab
    .add(
      lathe(
        [
          [0.0445, 0.444],
          [0.0495, 0.45],
          [0.052, 0.465],
          [0.0495, 0.48],
          [0.041, 0.487],
        ],
        8,
        1,
        0.9,
      ),
      null,
      o.cuff,
      { tone: 'trim', inkW: 1.1, ...SKIN },
    )
    .add(box(0.007, 0.016, 0.016), xf(side * 0.0515, 0.465, 0.004), o.guard, { inkW: 0.6, ...SKIN })
    // gauntlet: narrows from the cuff to the wrist, then runs on into the glove
    .add(
      lathe(
        [
          [0.0385, 0.47],
          [0.0385, 0.486],
          [0.0345, 0.515],
          [0.03, 0.54],
          [0.0275, WRIST],
          [0.0285, WRIST + 0.02],
        ],
        8,
        1,
        0.9,
      ),
      null,
      o.glove,
      { tone: 'glove', inkW: 0.9, ...SKIN },
    );

  // ---- bracer: three overlapping lames across the back of the forearm, each outlined, so the
  // armour reads as layered plates
  const lames: [[number, number][], number][] = [
    [
      [
        [0.0428, 0.468],
        [0.0418, 0.49],
        [0.0392, 0.507],
      ],
      1.28,
    ],
    [
      [
        [0.0408, 0.497],
        [0.0388, 0.516],
        [0.0362, 0.532],
      ],
      1.16,
    ],
    [
      [
        [0.0378, 0.523],
        [0.0352, 0.54],
        [0.0326, 0.555],
      ],
      1.04,
    ],
  ];
  for (const [prof, half] of lames)
    b.add(lathe(prof, 6, 1, 0.9, -half, half * 2), null, o.guard, { tone: 'trim', inkW: 0.85, ...SKIN });
  // a lit channel down the outer side of the first lame
  b.add(
    lathe(
      [
        [0.0434, 0.473],
        [0.0424, 0.488],
        [0.0402, 0.502],
      ],
      1,
      1,
      0.9,
      side * 0.78 - 0.1,
      0.2,
    ),
    null,
    o.guard,
    { glow: 1, noInk: true, ...SKIN },
  );
  // two straps round the underside, each with a buckle on the outer side
  const straps: [number, number][] = [
    [0.4795, 0.0393],
    [0.5295, 0.0336],
  ];
  for (const [y, r] of straps) {
    b.add(
      lathe(
        [
          [r, y - 0.0048],
          [r - 0.0004, y + 0.0048],
        ],
        5,
        1,
        0.9,
        Math.PI - 1.55,
        3.1,
      ),
      null,
      o.strap,
      { noInk: true, ...SKIN },
    ).add(box(0.0065, 0.0135, 0.012), xf(side * (r + 0.0012), y, 0.003), o.guard, { inkW: 0.6, ...SKIN });
  }
  // the "shift fin": a swept, notched blade along the back of the forearm, the arm's signature
  b.add(
    slab(
      [
        [0.034, 0.468],
        [0.0645, 0.503],
        [0.0595, 0.509],
        [0.0595, 0.5165],
        [0.0515, 0.523],
        [0.038, 0.556],
        [0.031, 0.556],
      ],
      0.007,
    ),
    xf(0, 0, 0, 0, -HALF_PI, 0),
    o.guard,
    { accent: true, inkW: 0.7, ...SKIN },
  );

  // ---- wrist band between bracer and glove
  b.add(
    lathe(
      [
        [0.0302, WRIST - 0.013],
        [0.0326, WRIST - 0.005],
        [0.0304, WRIST + 0.004],
      ],
      8,
      1,
      0.9,
    ),
    null,
    o.strap,
    { inkW: 0.8, ...SKIN },
  );

  // ---- hand: tapered flat palm, armoured back, lit knuckle line, thumb mound
  b.add(
    lathe(
      [
        [0.0285, WRIST - 0.004],
        [0.034, WRIST + 0.02],
        [0.0405, WRIST + 0.05],
        [0.0445, WRIST + 0.078],
        [0.043, WRIST + 0.094],
        [0.03, WRIST + 0.1],
        [0, WRIST + 0.102],
      ],
      10,
      1,
      0.44,
    ),
    null,
    o.glove,
    { tone: 'glove', inkW: 0.85, ...SKIN },
  )
    // wrist plate, then the knuckle plate overlapping it
    .add(
      lathe(
        [
          [0.0352, WRIST + 0.006],
          [0.0398, WRIST + 0.026],
          [0.0438, WRIST + 0.047],
        ],
        6,
        1,
        0.5,
        -0.8,
        1.6,
      ),
      null,
      o.guard,
      { tone: 'trim', inkW: 0.75, ...SKIN },
    )
    .add(
      lathe(
        [
          [0.0432, WRIST + 0.05],
          [0.049, WRIST + 0.066],
          [0.051, WRIST + 0.08],
          [0.048, WRIST + 0.094],
        ],
        6,
        1,
        0.5,
        -0.95,
        1.9,
      ),
      null,
      o.guard,
      { tone: 'trim', inkW: 0.8, ...SKIN },
    )
    // a lit diamond set into the wrist plate
    .add(box(0.0115, 0.0115, 0.003), xf(0, WRIST + 0.027, 0.0204, 0, 0, Math.PI / 4), o.guard, {
      glow: 1.2,
      noInk: true,
      ...SKIN,
    })
    // lit knuckle line
    .add(
      lathe(
        [
          [0.0458, WRIST + 0.072],
          [0.0473, WRIST + 0.078],
        ],
        4,
        1,
        0.5,
        -0.55,
        1.1,
      ),
      null,
      o.guard,
      { glow: 1, noInk: true, ...SKIN },
    )
    .add(
      new THREE.SphereGeometry(0.022, 6, 4),
      xf(side * -0.034, WRIST + 0.032, -0.008, 0, 0, 0, 1.3, 0.8, 1),
      o.glove,
      { tone: 'glove', inkW: 0.8, ...SKIN },
    );
  // knuckle studs: one over each knuckle, standing proud of the plate
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 0.0214;
    const z = Math.sqrt(Math.max(0, 1 - (x / 0.0505) ** 2)) * 0.0505 * 0.5;
    b.add(taper(0.0135, 0.0125, 0.008, 0.0065, 0.006), xf(x, WRIST + 0.087, z + 0.0022, HALF_PI), o.guard, {
      inkW: 0.55,
      ...SKIN,
    });
  }

  // ---- fingers: one tapered tube each (so the knuckles bend smoothly), a plate on the back of the
  // first two joints, and an accent-painted tip
  const fingers: FingerRig[] = [];
  const lens = [0.9, 1, 0.95, 0.78];
  const seg: [number, number, number] = [0.036, 0.026, 0.021];
  const makeFinger = (x0: number, y0: number, z0: number, len: number, r: number, spread: number) => {
    const b0 = bones.length;
    const l1 = seg[0] * len,
      l2 = seg[1] * len;
    const prox = new THREE.Bone();
    const mid = new THREE.Bone();
    const dist = new THREE.Bone();
    prox.position.set(x0, y0 - WRIST, z0);
    mid.position.y = l1;
    dist.position.y = l2;
    prox.add(mid);
    mid.add(dist);
    hand.add(prox);
    bones.push(prox, mid, dist);
    const skin = fingerSkin(b0, y0, l1, l2);
    const prof = fingerProfile(len, r, seg);
    const cut = l1 + l2 + 0.004;
    const body = prof.filter(([, t]) => t <= cut);
    const tip = [[r * 0.93, cut - 0.002], ...prof.filter(([, t]) => t > cut)] as [number, number][];
    b.add(lathe(body, 6, 1, 0.92), xf(x0, y0, z0), o.glove, { tone: 'glove', inkW: 0.6, skin })
      .add(lathe(tip, 6, 1, 0.92), xf(x0, y0, z0), o.guard, { accent: true, inkW: 0.6, skin })
      .add(box(r * 1.5, l1 * 0.56, 0.004), xf(x0, y0 + l1 * 0.5, z0 + r * 0.92 + 0.0012), o.guard, {
        tone: 'trim',
        inkW: 0.45,
        skin,
      })
      .add(box(r * 1.35, l2 * 0.52, 0.0034), xf(x0, y0 + l1 + l2 * 0.5, z0 + r * 0.89 + 0.001), o.guard, {
        tone: 'trim',
        noInk: true,
        skin,
      });
    fingers.push({ bones: [prox, mid, dist], spread });
    return fingers[fingers.length - 1];
  };
  for (let i = 0; i < 4; i++)
    makeFinger(side * (i - 1.5) * 0.0214, KNUCKLE, 0.001, lens[i], 0.0105, -side * (i - 1.5) * 0.16);
  const thumb = makeFinger(side * -0.05, WRIST + 0.034, 0.012, 1.05, 0.0122, side * 0.75);
  fingers.pop(); // the thumb is kept separately

  group.updateMatrixWorld(true);
  const geometry = b.build(0.0036);
  const skeleton = new THREE.Skeleton(bones);
  const mesh = new THREE.SkinnedMesh(geometry, mat);
  mesh.frustumCulled = false;
  group.add(mesh);
  mesh.bind(skeleton, mesh.matrixWorld);
  return { side, group, mesh, upper, fore, twist, hand, fingers, thumb, geometry, skeleton };
}
