/**
 * What a sector's twist looks like: night's grade, and the glowing strips that lead along the line.
 *
 * The strips lie on the still floor of the main line, a dash every few metres. Moving and falling
 * floors carry none (their lit edges show them), so a strip is always something to run on.
 */
import * as THREE from 'three';
import type { EnvPreset } from '../environment/presets';
import type { Simulation } from '../gameplay/Simulation';
import type { RayHit } from '../movement/types';
import { ROLE, RoleColor } from '../multiverse/uniforms';
import { GeoBuilder } from '../render/geometry';
import { createWorldMaterial, worldUniforms } from '../render/WorldMaterial';
import type { TwistId } from './kinds';

const STEP = 3.2;
const _q = new THREE.Quaternion();
const _y = new THREE.Vector3(0, 1, 0);

export class TwistView {
  readonly group = new THREE.Group();
  twist: TwistId | null = null;
  private mat: THREE.Material | null = null;
  private geo: THREE.BufferGeometry | null = null;

  /** A sector is loaded (behind the veil, so it is dark at once). */
  enter(twist: TwistId | null, sim: Simulation, env: EnvPreset) {
    this.clear();
    this.twist = twist;
    if (twist !== 'night') return;
    worldUniforms.uNight.value = 1;
    const b = new GeoBuilder();
    const colour = new RoleColor(env.palette.accent).withRole(ROLE.accent);
    const hit = {} as RayHit;
    const pts = sim.data.bot;
    let left = STEP;
    for (let i = 0; i + 1 < pts.length; i++) {
      const p = pts[i].p,
        q = pts[i + 1].p;
      const len = Math.hypot(q[0] - p[0], q[2] - p[2]);
      if (len < 0.5) continue;
      const fx = (q[0] - p[0]) / len,
        fz = (q[2] - p[2]) / len;
      _q.setFromAxisAngle(_y, Math.atan2(fx, fz));
      for (; left < len; left += STEP) {
        const x = p[0] + fx * left,
          y = p[1] + ((q[1] - p[1]) * left) / len,
          z = p[2] + fz * left;
        if (!sim.physics.raycast(x, y + 0.6, z, 0, -1, 0, 1.4, hit) || hit.ny < 0.999) continue;
        if ((sim.physics.metaOf(hit.id)?.entity ?? -1) !== -1) continue;
        b.addBox(x, y + 0.6 - hit.dist + 0.03, z, 0.16, 0.05, 1.5, _q, colour, [0, 1, 0]);
      }
      left -= len;
    }
    if (!b.vertexCount) return;
    this.geo = b.build();
    this.mat = createWorldMaterial();
    const mesh = new THREE.Mesh(this.geo, this.mat);
    mesh.frustumCulled = false; // (one mesh along the whole sector)
    this.group.add(mesh);
  }

  /** The sector or the run is over: daylight again. */
  clear() {
    this.twist = null;
    worldUniforms.uNight.value = 0;
    this.group.clear();
    this.group.removeFromParent();
    this.geo?.dispose();
    this.mat?.dispose();
    this.geo = this.mat = null;
  }
}
