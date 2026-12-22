/**
 * What the runner can wear, as plain data: outfits for the arms and body, and other blades for the
 * plain sword. Colours and shapes only; nothing here changes how the game plays. The menu draws its
 * previews from the same numbers. Nothing in it may come near the danger red (core/danger.ts).
 */
export type OutfitId = 'checker' | 'carbon' | 'relay' | 'kintsugi' | 'nebula';
export interface OutfitLook {
  /** Which pattern render/outfit.ts paints (from 1; 0 is none). */
  pattern: number;
  sleeve: number;
  glove: number;
  trim: number;
  /** The pattern's own colour. */
  second: number;
}
export const OUTFITS: Record<OutfitId, OutfitLook> = {
  checker: { pattern: 1, sleeve: 0xf2ede0, glove: 0x5a6274, trim: 0xf2ede0, second: 0x1d212c },
  carbon: { pattern: 2, sleeve: 0x1c2029, glove: 0x2a2f3b, trim: 0x15181f, second: 0x586274 },
  relay: { pattern: 3, sleeve: 0x0e3a40, glove: 0x11282f, trim: 0x1a5158, second: 0x7dffd8 },
  kintsugi: { pattern: 4, sleeve: 0xf3eee1, glove: 0xe6dfcd, trim: 0x33405e, second: 0xd8a02c },
  nebula: { pattern: 5, sleeve: 0x2a1c66, glove: 0x1b1546, trim: 0x3b2a86, second: 0x7a4fd0 },
};

export type SkinId = 'jade' | 'ivory' | 'onyx' | 'foundry';
/** Another blade for the plain sword (SwordModel.ts builds its shape). */
export interface SkinLook {
  flat: number;
  bevel: number;
  spine: number;
  /** The channel up the middle, and how strongly it glows in the run's accent colour. */
  fuller: number;
  fullerGlow: number;
  /** Glow of the cutting edge (0: bare metal). */
  bevelGlow: number;
  guard: number;
  fitting: number;
  grip: number;
  wrap: [number, number];
}
export const SKINS: Record<SkinId, SkinLook> = {
  jade: {
    flat: 0x2f9b78,
    bevel: 0xd2ffe8,
    spine: 0x1d6b54,
    fuller: 0xeafff5,
    fullerGlow: 0.5,
    bevelGlow: 0,
    guard: 0x1c4a3e,
    fitting: 0xd9b45a,
    grip: 0xf0e8d2,
    wrap: [0x14352c, 0x1d4a3d],
  },
  ivory: {
    flat: 0xf0e8d4,
    bevel: 0xfffdf4,
    spine: 0xc9bd9f,
    fuller: 0x6b5f49,
    fullerGlow: 0,
    bevelGlow: 0,
    guard: 0xe3d8bd,
    fitting: 0x4d4436,
    grip: 0x4d4436,
    wrap: [0xe3d8bd, 0xcabf9f],
  },
  onyx: {
    flat: 0x14161e,
    bevel: 0x3b4152,
    spine: 0x0c0e14,
    fuller: 0x0c0e14,
    fullerGlow: 0,
    bevelGlow: 1.3,
    guard: 0x0f1118,
    fitting: 0x4a5164,
    grip: 0x2a2e3a,
    wrap: [0x0c0e14, 0x171a24],
  },
  foundry: {
    flat: 0xc79a45,
    bevel: 0xffe6ab,
    spine: 0x7d5c22,
    fuller: 0x3a2c14,
    fullerGlow: 1.2,
    bevelGlow: 0,
    guard: 0x3c4a4a,
    fitting: 0x6fae9c,
    grip: 0x6b4a2a,
    wrap: [0x2a2018, 0x3b2d20],
  },
};
