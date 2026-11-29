/**
 * The enemies' material: the character toon material (flat light bands, ink hull, halftone shade,
 * and every universe's own rendering of it), with three things an enemy needs on top:
 *
 *   stone   0..1: the figure turned to weathered statue stone, its lights out (asleep, and
 *           fading as it wakes)
 *   flash   a tint laid over the lit surface, never over the outline: the wind-up's warm swell
 *           and the answer to a hit. The view drives it with eased curves and a rate limit, and
 *           far lower under Reduce Motion; the shader itself never steps or strobes.
 *   paints  the plate, trim and dark colours come from the material (the character material's
 *           tone slots), and the light colour is its accent: one geometry serves the standard
 *           and the elite palette, and later chapters can re-tint a Warden with four numbers.
 *
 * Every enemy has its own material instance (its own uniforms); they all share one program.
 */
import * as THREE from 'three';
import { createCharacterMaterial, type CharacterMaterial } from '../../render/ink';
import type { EnemyPalette } from './spec';

export interface EnemyMaterial extends CharacterMaterial {
  userData: CharacterMaterial['userData'] & {
    stone: { value: number };
    stoneCol: { value: THREE.Color };
    /** rgb = tint, a = amount (0..1). */
    flash: { value: THREE.Vector4 };
    /**
     * ch1-polish: a light round the whole silhouette, rgb = colour, a = strength (0: none, the
     * default, so every figure that does not set it looks as before). Sable uses it to read at
     * duel range against dusk-lit stone.
     */
    rim: { value: THREE.Vector4 };
  };
}

export function createEnemyMaterial(): EnemyMaterial {
  const mat = createCharacterMaterial() as EnemyMaterial;
  const stone = { value: 0 };
  const stoneCol = { value: new THREE.Color(0xb9a98c) };
  const flash = { value: new THREE.Vector4(1, 1, 1, 0) };
  const rim = { value: new THREE.Vector4(1, 1, 1, 0) };
  Object.assign(mat.userData, { stone, stoneCol, flash, rim });
  const base = mat.onBeforeCompile;
  mat.onBeforeCompile = (shader, renderer) => {
    base.call(mat, shader, renderer);
    shader.uniforms.uStone = stone;
    shader.uniforms.uStoneCol = stoneCol;
    shader.uniforms.uFlash = flash;
    shader.uniforms.uRim = rim;
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uStone;
uniform vec3 uStoneCol;
uniform vec4 uFlash;
uniform vec4 uRim;`,
      )
      // statue stone: the paint gives way to one stone colour that keeps a little of each
      // surface's own value, so plates still read as plates
      .replace(
        '#include <emissivemap_fragment>',
        `{
  float sv = dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15));
  diffuseColor.rgb = mix(diffuseColor.rgb, uStoneCol * (0.78 + 0.4 * sv), uStone);
}
#include <emissivemap_fragment>`,
      )
      // the tint goes over everything but the ink, last of all
      .replace(
        '#include <opaque_fragment>',
        `if (vInfo.x < 0.5 && uRim.a > 0.0) {
  // ch1-polish: the silhouette's own light, stepped like the rest of the toon light
  float rimE = 1.0 - abs(dot(normalize(vViewPosition), normal));
  outgoingLight += uRim.rgb * uRim.a * (step(0.42, rimE) * 0.55 + step(0.62, rimE) * 0.45);
}
if (vInfo.x < 0.5) outgoingLight = mix(outgoingLight, uFlash.rgb, uFlash.a);
#include <opaque_fragment>`,
      );
  };
  mat.customProgramCacheKey = () => 'vs-enemy';
  return mat;
}

/** Paint a material with a palette. */
export function applyPalette(mat: EnemyMaterial, p: EnemyPalette) {
  const u = mat.userData;
  u.sleeve.value.set(p.plate);
  u.trim.value.set(p.trim);
  u.glove.value.set(p.dark);
  u.accent.value.set(p.light);
  u.stoneCol.value.set(p.stone);
}
