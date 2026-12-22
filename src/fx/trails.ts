/**
 * Burst styles (the 'trail' cosmetics): the mark left where the runner dashes, double-jumps and
 * kicks off a wall, and for some a wake of small marks that hang in the air beside the way ahead,
 * so they are seen passing in first person. Drawn in the run's accent colour; feedback only.
 */
import * as THREE from 'three';
import type { MovementController } from '../movement/MovementController';
import { MoveState } from '../movement/types';
import { Sprite, type Stickers } from './Fx';

type Mark = [sprite: number, frames: number];
interface TrailLook {
  air: Mark;
  dash: Mark;
  wall: Mark;
  /** A second mark follows the first, a beat later. */
  echo?: true;
  /** The small mark of its wake. `flat`: it lies on the floor and points the way. */
  wake?: { mark: Mark; size: number; flat?: true };
}
const RING: Mark = [Sprite.ring, 2];
const STAR: Mark = [Sprite.star, 4];

/** By `CosmeticDef.style`. */
export const TRAILS: readonly TrailLook[] = [
  { air: RING, dash: RING, wall: STAR },
  { air: RING, dash: RING, wall: RING, echo: true },
  { air: STAR, dash: [Sprite.star + 2, 2], wall: STAR },
  {
    air: [Sprite.hex, 1],
    dash: [Sprite.hex, 1],
    wall: [Sprite.hex, 1],
    echo: true,
    wake: { mark: [Sprite.chevron, 1], size: 1.7, flat: true },
  },
  {
    air: [Sprite.frost, 2],
    dash: [Sprite.frost, 2],
    wall: [Sprite.frost, 2],
    wake: { mark: [Sprite.flake, 1], size: 0.8 },
  },
  {
    air: [Sprite.sunburst, 1],
    dash: [Sprite.sunburst, 1],
    wall: [Sprite.sunburst, 1],
    echo: true,
    wake: { mark: [Sprite.glint, 1], size: 0.85 },
  },
];

/** Above this pace (m/s) the wake shows; one mark this often (s), left and right in turn. */
const WAKE = { pace: 8, every: 0.11 } as const;
const UP = new THREE.Vector3(0, 1, 0);
const _p = new THREE.Vector3();
const _d = new THREE.Vector3();

export class TrailFx {
  style = 0;
  private t = 0;
  private n = 0;

  constructor(private readonly stickers: Stickers) {}

  /** The mark of a move at a point, facing along `normal`. */
  mark(
    spot: 'air' | 'dash' | 'wall',
    at: THREE.Vector3,
    normal: THREE.Vector3,
    color: THREE.Color,
    o: { size: number; grow: number; life: number },
  ) {
    const look = TRAILS[this.style] ?? TRAILS[0];
    const [sprite, frames] = look[spot];
    this.stickers.spawn(at, color, { sprite, frames, normal, ...o });
    if (look.echo)
      this.stickers.spawn(at, color, {
        sprite,
        frames,
        normal,
        ...o,
        delay: 0.1,
        alpha: 0.75,
      });
  }

  /** Per frame of play. `amount`: the particle setting, 0..1. */
  update(pl: MovementController, dt: number, color: THREE.Color, amount: number) {
    const wake = TRAILS[this.style]?.wake;
    this.t -= dt;
    if (!wake || amount <= 0.05 || pl.speed < WAKE.pace || pl.framed || this.t > 0) return;
    if (wake.flat ? !pl.grounded : pl.state === MoveState.WallRun) return;
    this.t = WAKE.every / Math.min(1, 0.4 + amount);
    const k = ++this.n;
    _d.set(pl.vel.x / pl.speed, 0, pl.vel.z / pl.speed);
    // to the side of where the runner will be in a moment, never in the middle of the view
    const side = (k % 2 ? 1 : -1) * (wake.flat ? 1.5 : 1.6 + ((k * 0.618) % 1) * 0.9);
    const ahead = 0.6 * pl.speed;
    _p.set(
      pl.pos.x + _d.x * ahead - _d.z * side,
      pl.pos.y + (wake.flat ? 0.05 : 0.25 + ((k * 0.414) % 1) * 1.1),
      pl.pos.z + _d.z * ahead + _d.x * side,
    );
    this.stickers.spawn(_p, color, {
      sprite: wake.mark[0],
      frames: wake.mark[1],
      size: wake.size,
      grow: 1.15,
      life: 0.75,
      alpha: 0.9,
      ...(wake.flat ? { normal: UP, along: _d, rot: -Math.PI / 2 } : { rot: k * 0.9 }),
    });
  }
}
