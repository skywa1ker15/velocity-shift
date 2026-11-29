/**
 * The Gatekeeper's body: a thirty-metre stone colossus as fifteen rigid bones, posed by a small set
 * of numbers (where the pelvis is and how it leans, where each wrist and ankle is) and solved with
 * two-bone IK. Pure and deterministic: the combat simulation poses it every tick and moves the
 * body's colliders with it (combat/bosses/BossBody.ts); its view (character/bosses) runs the very
 * same solve on the published numbers, so what is drawn is what the runner stands on.
 *
 * Model space: origin on the terrace between the feet, +Y up, the colossus faces -Z (its right hand
 * at +X), as for every figure. At rest every limb hangs straight down (axis-aligned bones), so a
 * bone's rotation is simply how far it has turned from that.
 *
 * No allocation per solve: `solve` writes into a reusable `GkPose`.
 */
import { quatFromAxisAngle, quatMul, quatRotate, type Quat, type V3 } from '../../core/math';

// ----- the numbers that pose it ---------------------------------------------------------------
/** Indices into a pose vector (see `GK_J`). Positions are model space (metres), angles radians. */
export const J = {
  /** Pelvis pivot. */
  px: 0,
  py: 1,
  pz: 2,
  /** Pelvis yaw (turn, + = to its left), pitch (lean forward +) and roll. */
  yaw: 3,
  pitch: 4,
  roll: 5,
  /** The chest on the pelvis: extra pitch and yaw (a waist twist). */
  cpitch: 6,
  cyaw: 7,
  /** The head on the chest. */
  hpitch: 8,
  hyaw: 9,
  /** Wrist targets (right, left). */
  wrx: 10,
  wry: 11,
  wrz: 12,
  wlx: 13,
  wly: 14,
  wlz: 15,
  /** Ankle targets (right, left). */
  arx: 16,
  ary: 17,
  arz: 18,
  alx: 19,
  aly: 20,
  alz: 21,
  /** 0: the hand carries on along the forearm; 1: palm flat on the ground. */
  palmR: 22,
  palmL: 23,
  /** Elbow bends 0: back, 1: out to the side; 2: out level (a resting arm: its top lies flat across). */
  elbowR: 24,
  elbowL: 25,
  /** Each foot's own yaw and toe-down pitch. */
  fyawR: 26,
  fyawL: 27,
  fpitchR: 28,
  fpitchL: 29,
  /** Knee bends 0: forward (standing), 1: down and back (kneeling on it). */
  kneelR: 30,
  kneelL: 31,
  /** View only: the eye and seams' light (0..1), and the Stall's stone (0..1). */
  light: 32,
  stone: 33,
} as const;
export const GK_J = 34;

/** Bones, in the order of `GkPose.p` / `GkPose.q`. */
export const GK_BONES = [
  'pelvis',
  'chest',
  'head',
  'upR',
  'foreR',
  'handR',
  'upL',
  'foreL',
  'handL',
  'thighR',
  'shinR',
  'footR',
  'thighL',
  'shinL',
  'footL',
] as const;
export type GkBone = (typeof GK_BONES)[number];
export const B = Object.fromEntries(GK_BONES.map((n, i) => [n, i])) as Record<GkBone, number>;

// ----- proportions --------------------------------------------------------------------------------
export const GK = {
  /** Pelvis pivot at rest, chest pivot above it, head pivot above that. */
  pelvisY: 13.5,
  chestUp: 4.5,
  neckUp: 6,
  /** Shoulders and hips from the chest and pelvis pivots. */
  shoulderX: 7.5,
  shoulderUp: 4,
  hipX: 4,
  hipDown: 0.8,
  upper: 9.6,
  fore: 9.4,
  hand: 2.4,
  thigh: 6,
  shin: 5.7,
  /** Ankle height over the sole. */
  ankle: 1,
  /** The standing stance: feet this far out, pelvis this high. */
  stanceX: 6.5,
  standY: 12.9,
} as const;

/** Rest joints in model space (every limb hanging straight down). */
const REST: V3[] = (() => {
  const py = GK.pelvisY,
    cy = py + GK.chestUp,
    sy = cy + GK.shoulderUp,
    hy = py - GK.hipDown;
  const j = (x: number, y: number, z = 0): V3 => ({ x, y, z });
  return [
    j(0, py), // pelvis
    j(0, cy), // chest
    j(0, cy + GK.neckUp), // head
    j(GK.shoulderX, sy), // upR (shoulder)
    j(GK.shoulderX, sy - GK.upper), // foreR (elbow)
    j(GK.shoulderX, sy - GK.upper - GK.fore), // handR (wrist)
    j(-GK.shoulderX, sy),
    j(-GK.shoulderX, sy - GK.upper),
    j(-GK.shoulderX, sy - GK.upper - GK.fore),
    j(GK.hipX, hy), // thighR (hip)
    j(GK.hipX, hy - GK.thigh), // shinR (knee)
    j(GK.hipX, hy - GK.thigh - GK.shin), // footR (ankle)
    j(-GK.hipX, hy),
    j(-GK.hipX, hy - GK.thigh),
    j(-GK.hipX, hy - GK.thigh - GK.shin),
  ];
})();
export const GK_REST: readonly Readonly<V3>[] = REST;

/**
 * The body's solid parts: a box per bone, in that bone's rest frame (centre offset from its joint,
 * full size). These are the colliders the runner stands and runs on, and the view's plates are
 * built inside them.
 */
export const GK_BOXES: {
  bone: number;
  c: [number, number, number];
  s: [number, number, number];
  wallrun: boolean;
}[] = [
  { bone: B.pelvis, c: [0, 0.8, 0.1], s: [9.4, 6.0, 6.2], wallrun: false },
  // the torso: its back (+Z at rest) is the spine the runner climbs when it kneels
  { bone: B.chest, c: [0, 3.1, 0.2], s: [11.6, 7.4, 6.2], wallrun: true },
  { bone: B.head, c: [0, 2.3, 0], s: [4.6, 4.8, 4.8], wallrun: false },
  { bone: B.upR, c: [0, -4.8, 0], s: [3.2, 10.8, 3.2], wallrun: true },
  { bone: B.foreR, c: [0, -4.7, 0], s: [2.8, 10.4, 2.8], wallrun: true },
  { bone: B.handR, c: [0, -1.2, 0], s: [3.2, 3.0, 1.9], wallrun: false },
  { bone: B.upL, c: [0, -4.8, 0], s: [3.2, 10.8, 3.2], wallrun: true },
  { bone: B.foreL, c: [0, -4.7, 0], s: [2.8, 10.4, 2.8], wallrun: true },
  { bone: B.handL, c: [0, -1.2, 0], s: [3.2, 3.0, 1.9], wallrun: false },
  { bone: B.thighR, c: [0, -3, 0], s: [3.0, 7.0, 3.0], wallrun: true },
  { bone: B.shinR, c: [0, -2.85, 0], s: [2.6, 6.5, 2.6], wallrun: true },
  { bone: B.footR, c: [0, -0.5, -1.2], s: [3.4, 1.0, 5.4], wallrun: false },
  { bone: B.thighL, c: [0, -3, 0], s: [3.0, 7.0, 3.0], wallrun: true },
  { bone: B.shinL, c: [0, -2.85, 0], s: [2.6, 6.5, 2.6], wallrun: true },
  { bone: B.footL, c: [0, -0.5, -1.2], s: [3.4, 1.0, 5.4], wallrun: false },
];

/** The seals and the crown, each on a bone, in that bone's rest frame (sphere centre, radius). */
export const GK_SEALS: { tag: string; bone: number; c: [number, number, number]; r: number }[] = [
  // ankle seals: the outer and inner face of each ankle, at knee height of a runner
  { tag: 'ankleRo', bone: B.footR, c: [1.9, 0.9, 0.2], r: 1.05 },
  { tag: 'ankleRi', bone: B.footR, c: [-1.9, 0.9, 0.2], r: 1.05 },
  { tag: 'ankleLo', bone: B.footL, c: [-1.9, 0.9, 0.2], r: 1.05 },
  { tag: 'ankleLi', bone: B.footL, c: [1.9, 0.9, 0.2], r: 1.05 },
  // shoulder seals: just below each shoulder, on the face of the upper arm that is on top when the
  // arm rests on the terrace (its outer side: the elbow bends out)
  { tag: 'shoulderR', bone: B.upR, c: [1.55, -1.8, 0], r: 1.25 },
  { tag: 'shoulderL', bone: B.upL, c: [-1.55, -1.8, 0], r: 1.25 },
  // the crown seal: the back of the head, where the spine ends
  { tag: 'crown', bone: B.head, c: [0, 2.4, 2.9], r: 1.3 },
];

// ----- the solve ------------------------------------------------------------------------------------
export interface GkPose {
  /** Each bone's joint (model space) and its rotation from rest. */
  readonly p: V3[];
  readonly q: Quat[];
}
export const newGkPose = (): GkPose => ({
  p: GK_BONES.map(() => ({ x: 0, y: 0, z: 0 })),
  q: GK_BONES.map(() => ({ x: 0, y: 0, z: 0, w: 1 })),
});

const _qa: Quat = { x: 0, y: 0, z: 0, w: 1 };
const _qb: Quat = { x: 0, y: 0, z: 0, w: 1 };
const _qc: Quat = { x: 0, y: 0, z: 0, w: 1 };
const _v: V3 = { x: 0, y: 0, z: 0 };
const _w: V3 = { x: 0, y: 0, z: 0 };
const _t: V3 = { x: 0, y: 0, z: 0 };
const _k: V3 = { x: 0, y: 0, z: 0 };
const _pole: V3 = { x: 0, y: 0, z: 0 };
const _ax: V3 = { x: 0, y: 0, z: 0 };
const _m = new Float64Array(9);

/** yaw (about Y), then pitch (about X: forward lean is -X rotation since it faces -Z), then roll. */
function ypr(yaw: number, pitch: number, roll: number, out: Quat): Quat {
  quatFromAxisAngle(0, 1, 0, yaw, _qa);
  quatFromAxisAngle(1, 0, 0, -pitch, _qb);
  quatMul(_qa, _qb, _qc);
  quatFromAxisAngle(0, 0, 1, roll, _qa);
  return quatMul(_qc, _qa, out);
}

/** Quaternion of the rotation matrix whose columns are x, y, z (orthonormal). */
function quatFromBasis(x: V3, y: V3, z: V3, out: Quat): Quat {
  const m00 = x.x,
    m10 = x.y,
    m20 = x.z,
    m01 = y.x,
    m11 = y.y,
    m21 = y.z,
    m02 = z.x,
    m12 = z.y,
    m22 = z.z;
  const tr = m00 + m11 + m22;
  if (tr > 0) {
    const s = 0.5 / Math.sqrt(tr + 1);
    out.w = 0.25 / s;
    out.x = (m21 - m12) * s;
    out.y = (m02 - m20) * s;
    out.z = (m10 - m01) * s;
  } else if (m00 > m11 && m00 > m22) {
    const s = 2 * Math.sqrt(1 + m00 - m11 - m22);
    out.w = (m21 - m12) / s;
    out.x = 0.25 * s;
    out.y = (m01 + m10) / s;
    out.z = (m02 + m20) / s;
  } else if (m11 > m22) {
    const s = 2 * Math.sqrt(1 + m11 - m00 - m22);
    out.w = (m02 - m20) / s;
    out.x = (m01 + m10) / s;
    out.y = 0.25 * s;
    out.z = (m12 + m21) / s;
  } else {
    const s = 2 * Math.sqrt(1 + m22 - m00 - m11);
    out.w = (m10 - m01) / s;
    out.x = (m02 + m20) / s;
    out.y = (m12 + m21) / s;
    out.z = 0.25 * s;
  }
  return out;
}

const norm = (v: V3) => {
  const l = Math.hypot(v.x, v.y, v.z) || 1;
  v.x /= l;
  v.y /= l;
  v.z /= l;
  return v;
};
const cross = (a: V3, b: V3, out: V3) => {
  const x = a.y * b.z - a.z * b.y,
    y = a.z * b.x - a.x * b.z,
    z = a.x * b.y - a.y * b.x;
  out.x = x;
  out.y = y;
  out.z = z;
  return out;
};

/**
 * The rotation of a limb bone hanging along -Y at rest (its bend toward rest `pole0`: +Z or -Z)
 * that points it along `dir` with its bend toward `pole` (both unit; pole roughly perpendicular).
 */
function limbQuat(dir: V3, pole: V3, restBend: 1 | -1, out: Quat): Quat {
  // current frame: Y' = -dir (rest Y is up the bone, the limb hangs along -Y), Z' = bend, X' = Y' × Z'
  _v.x = -dir.x;
  _v.y = -dir.y;
  _v.z = -dir.z;
  // pole made perpendicular to the bone
  const d = pole.x * _v.x + pole.y * _v.y + pole.z * _v.z;
  _w.x = pole.x - _v.x * d;
  _w.y = pole.y - _v.y * d;
  _w.z = pole.z - _v.z * d;
  if (Math.hypot(_w.x, _w.y, _w.z) < 1e-6) {
    // pole along the bone: any side will do (the same one every time)
    _w.x = 1;
    _w.y = 0;
    _w.z = 0;
  }
  norm(_w);
  // rest frame is X0=(1,0,0)·restBend, Y0=(0,1,0), Z0=(0,0,restBend): its bend points at Z0
  // map: R = [X' Y' Z'] · [X0 Y0 Z0]^T, with Z' = bend and X' = Y' × Z'
  cross(_v, _w, _ax);
  if (restBend > 0) return quatFromBasis(_ax, _v, _w, out);
  // rest bend toward -Z: X0 = (-1,0,0), Z0 = (0,0,-1): columns of R are -X', Y', -Z'
  _ax.x = -_ax.x;
  _ax.y = -_ax.y;
  _ax.z = -_ax.z;
  _t.x = -_w.x;
  _t.y = -_w.y;
  _t.z = -_w.z;
  return quatFromBasis(_ax, _v, _t, out);
}

/**
 * Two-bone IK from `root` toward `target` with lengths a, b, bending toward `pole`. Writes the
 * middle joint into `mid` and the reached end into `end` (the target, pulled in if out of reach).
 */
function ik(root: V3, target: V3, a: number, b: number, pole: V3, mid: V3, end: V3) {
  let dx = target.x - root.x,
    dy = target.y - root.y,
    dz = target.z - root.z;
  let d = Math.hypot(dx, dy, dz);
  if (d < 1e-6) {
    dx = 0;
    dy = -1;
    dz = 0;
    d = 1e-6;
  }
  dx /= d;
  dy /= d;
  dz /= d;
  const dd = Math.min(a + b - 1e-3, Math.max(Math.abs(a - b) + 1e-3, d));
  const ca = (a * a + dd * dd - b * b) / (2 * a * dd);
  const sa = Math.sqrt(Math.max(0, 1 - ca * ca));
  // the bend direction, perpendicular to the reach
  const pd = pole.x * dx + pole.y * dy + pole.z * dz;
  let px = pole.x - dx * pd,
    py = pole.y - dy * pd,
    pz = pole.z - dz * pd;
  let pl = Math.hypot(px, py, pz);
  if (pl < 1e-6) {
    px = 0;
    py = 0;
    pz = -1;
    pl = 1;
  }
  px /= pl;
  py /= pl;
  pz /= pl;
  mid.x = root.x + dx * a * ca + px * a * sa;
  mid.y = root.y + dy * a * ca + py * a * sa;
  mid.z = root.z + dz * a * ca + pz * a * sa;
  end.x = root.x + dx * dd;
  end.y = root.y + dy * dd;
  end.z = root.z + dz * dd;
}

const _wr: V3 = { x: 0, y: 0, z: 0 };
const _el: V3 = { x: 0, y: 0, z: 0 };
const _dir: V3 = { x: 0, y: 0, z: 0 };

/** Pose the whole body from a pose vector (model space). */
export function solveGk(j: ArrayLike<number>, out: GkPose): GkPose {
  const P = out.p,
    Q = out.q;
  // pelvis, chest, head
  P[B.pelvis].x = j[J.px];
  P[B.pelvis].y = j[J.py];
  P[B.pelvis].z = j[J.pz];
  ypr(j[J.yaw], j[J.pitch], j[J.roll], Q[B.pelvis]);
  ypr(j[J.cyaw], j[J.cpitch], 0, _qc);
  quatMul(Q[B.pelvis], _qc, Q[B.chest]);
  _v.x = 0;
  _v.y = GK.chestUp;
  _v.z = 0;
  quatRotate(Q[B.pelvis], _v, _t);
  P[B.chest].x = P[B.pelvis].x + _t.x;
  P[B.chest].y = P[B.pelvis].y + _t.y;
  P[B.chest].z = P[B.pelvis].z + _t.z;
  ypr(j[J.hyaw], j[J.hpitch], 0, _qc);
  quatMul(Q[B.chest], _qc, Q[B.head]);
  _v.x = 0;
  _v.y = GK.neckUp;
  _v.z = 0;
  quatRotate(Q[B.chest], _v, _t);
  P[B.head].x = P[B.chest].x + _t.x;
  P[B.head].y = P[B.chest].y + _t.y;
  P[B.head].z = P[B.chest].z + _t.z;

  // arms (right then left): shoulder on the chest, elbow bends back and/or out
  for (let s = 0; s < 2; s++) {
    const sx = s === 0 ? 1 : -1;
    const up = s === 0 ? B.upR : B.upL,
      fore = s === 0 ? B.foreR : B.foreL,
      hand = s === 0 ? B.handR : B.handL;
    _v.x = sx * GK.shoulderX;
    _v.y = GK.shoulderUp;
    _v.z = 0;
    quatRotate(Q[B.chest], _v, _t);
    const sh = P[up];
    sh.x = P[B.chest].x + _t.x;
    sh.y = P[B.chest].y + _t.y;
    sh.z = P[B.chest].z + _t.z;
    _wr.x = j[s === 0 ? J.wrx : J.wlx];
    _wr.y = j[s === 0 ? J.wry : J.wly];
    _wr.z = j[s === 0 ? J.wrz : J.wlz];
    // the elbow's bend: back (+Z of the chest) blending to out (its own side)
    const out1 = j[s === 0 ? J.elbowR : J.elbowL];
    if (out1 >= 2) {
      // level and outward, square to the arm's reach: the arm's upper face is flat across
      let hx = _wr.x - sh.x,
        hz = _wr.z - sh.z;
      const hl = Math.hypot(hx, hz) || 1;
      hx /= hl;
      hz /= hl;
      _pole.x = hz;
      _pole.y = 0;
      _pole.z = -hx;
      if (_pole.x * (sh.x - P[B.chest].x) + _pole.z * (sh.z - P[B.chest].z) < 0) {
        _pole.x = -_pole.x;
        _pole.z = -_pole.z;
      }
    } else {
      _v.x = sx * out1;
      _v.y = 0;
      _v.z = 1 - out1;
      quatRotate(Q[B.chest], _v, _pole);
      norm(_pole);
    }
    ik(sh, _wr, GK.upper, GK.fore, _pole, P[fore], P[hand]);
    _dir.x = P[fore].x - sh.x;
    _dir.y = P[fore].y - sh.y;
    _dir.z = P[fore].z - sh.z;
    norm(_dir);
    limbQuat(_dir, _pole, 1, Q[up]);
    _dir.x = P[hand].x - P[fore].x;
    _dir.y = P[hand].y - P[fore].y;
    _dir.z = P[hand].z - P[fore].z;
    norm(_dir);
    limbQuat(_dir, _pole, 1, Q[fore]);
    // the hand: on along the forearm, or turned palm-down flat (pointing the way the forearm
    // reaches over the ground, its back up)
    const palm = j[s === 0 ? J.palmR : J.palmL];
    if (palm <= 0) {
      Q[hand].x = Q[fore].x;
      Q[hand].y = Q[fore].y;
      Q[hand].z = Q[fore].z;
      Q[hand].w = Q[fore].w;
    } else {
      let hx = _dir.x,
        hz = _dir.z;
      const hl = Math.hypot(hx, hz) || 1;
      hx /= hl;
      hz /= hl;
      // hanging along horizontal (hx, 0, hz); its bend (rest +Z: the back of the hand) up
      _k.x = hx;
      _k.y = 0;
      _k.z = hz;
      _w.x = 0;
      _w.y = 1;
      _w.z = 0;
      limbQuat(_k, _w, 1, _qb);
      nlerp(Q[fore], _qb, Math.min(1, palm), Q[hand]);
    }
  }

  // legs: hip on the pelvis, knee bends forward (or down and back when kneeling)
  for (let s = 0; s < 2; s++) {
    const sx = s === 0 ? 1 : -1;
    const th = s === 0 ? B.thighR : B.thighL,
      sh = s === 0 ? B.shinR : B.shinL,
      ft = s === 0 ? B.footR : B.footL;
    _v.x = sx * GK.hipX;
    _v.y = -GK.hipDown;
    _v.z = 0;
    quatRotate(Q[B.pelvis], _v, _t);
    const hip = P[th];
    hip.x = P[B.pelvis].x + _t.x;
    hip.y = P[B.pelvis].y + _t.y;
    hip.z = P[B.pelvis].z + _t.z;
    _wr.x = j[s === 0 ? J.arx : J.alx];
    _wr.y = j[s === 0 ? J.ary : J.aly];
    _wr.z = j[s === 0 ? J.arz : J.alz];
    const kneel = j[s === 0 ? J.kneelR : J.kneelL];
    // forward (level, the way the pelvis faces); kneeling: down
    _pole.x = -Math.sin(j[J.yaw]);
    _pole.y = 0;
    _pole.z = -Math.cos(j[J.yaw]);
    _pole.x *= 1 - kneel;
    _pole.y = _pole.y * (1 - kneel) - kneel;
    _pole.z *= 1 - kneel;
    norm(_pole);
    ik(hip, _wr, GK.thigh, GK.shin, _pole, P[sh], P[ft]);
    _dir.x = P[sh].x - hip.x;
    _dir.y = P[sh].y - hip.y;
    _dir.z = P[sh].z - hip.z;
    norm(_dir);
    limbQuat(_dir, _pole, -1, Q[th]);
    _dir.x = P[ft].x - P[sh].x;
    _dir.y = P[ft].y - P[sh].y;
    _dir.z = P[ft].z - P[sh].z;
    norm(_dir);
    limbQuat(_dir, _pole, -1, Q[sh]);
    // the foot: its own yaw and toe pitch (flat on the ground by default)
    ypr(j[s === 0 ? J.fyawR : J.fyawL], j[s === 0 ? J.fpitchR : J.fpitchL], 0, Q[ft]);
  }
  return out;
}

function nlerp(a: Quat, b: Quat, t: number, out: Quat): Quat {
  const dot = a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w;
  const s = dot < 0 ? -1 : 1;
  out.x = a.x + (b.x * s - a.x) * t;
  out.y = a.y + (b.y * s - a.y) * t;
  out.z = a.z + (b.z * s - a.z) * t;
  out.w = a.w + (b.w * s - a.w) * t;
  const l = Math.hypot(out.x, out.y, out.z, out.w) || 1;
  out.x /= l;
  out.y /= l;
  out.z /= l;
  out.w /= l;
  return out;
}

/** A point on a bone (given in that bone's rest frame, relative to its joint) in model space. */
export function bonePoint(pose: GkPose, bone: number, lx: number, ly: number, lz: number, out: V3): V3 {
  _k.x = lx;
  _k.y = ly;
  _k.z = lz;
  quatRotate(pose.q[bone], _k, out);
  const p = pose.p[bone];
  out.x += p.x;
  out.y += p.y;
  out.z += p.z;
  return out;
}

/** A pose vector of the standing stance, facing `yaw` (model space). */
export function standPose(out: Float64Array | number[], yaw = 0): Float64Array | number[] {
  for (let i = 0; i < GK_J; i++) out[i] = 0;
  out[J.py] = GK.standY;
  out[J.yaw] = yaw;
  out[J.pitch] = 0.06;
  out[J.cpitch] = 0.05;
  out[J.hpitch] = 0.1;
  const c = Math.cos(yaw),
    sn = Math.sin(yaw);
  // (rotate a point given facing -Z by the yaw)
  const rx = (x: number, z: number) => x * c + z * sn,
    rz = (x: number, z: number) => -x * sn + z * c;
  out[J.wrx] = rx(9.2, -2.2);
  out[J.wrz] = rz(9.2, -2.2);
  out[J.wry] = 4.2;
  out[J.wlx] = rx(-9.2, -2.2);
  out[J.wlz] = rz(-9.2, -2.2);
  out[J.wly] = 4.2;
  out[J.elbowR] = out[J.elbowL] = 0.35;
  out[J.arx] = GK.stanceX;
  out[J.ary] = GK.ankle;
  out[J.arz] = 0;
  out[J.alx] = -GK.stanceX;
  out[J.aly] = GK.ankle;
  out[J.alz] = 0;
  out[J.light] = 1;
  return out;
}
