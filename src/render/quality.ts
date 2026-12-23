/** Graphics quality tiers and the adaptive "Auto" governor. */

/** `phone` is for phones and tablets alone: Auto uses it there and never anywhere else. */
export type TierName = 'phone' | 'low' | 'medium' | 'high' | 'ultra';

export interface Tier {
  maxPixelRatio: number;
  shadowSize: number; // 0 = off
  shadowRange: number;
  bloom: boolean;
  bloomLevels: number;
  bloomScale: number;
  chroma: boolean;
  smaa: 0 | 1 | 2;
  particles: number; // density multiplier
  speedLines: number; // instance count
  /** How far generated architecture detail is drawn (metres; the silhouette always is). */
  detailRange: number;
  /** No more pixels than this in all, however sharp the screen (left out: no limit). */
  maxPixels?: number;
  /** How far anything but the sky is drawn (m). */
  viewRange: number;
  /** Background architecture: the share of its props that are built. */
  scenery: number;
}

export const tiers: Record<TierName, Tier> = {
  phone: {
    // (a phone's screen is small and very sharp: half its own resolution still looks clean)
    maxPixelRatio: 1.5,
    maxPixels: 900_000,
    shadowSize: 0,
    shadowRange: 40,
    bloom: false,
    bloomLevels: 4,
    bloomScale: 0,
    chroma: false,
    smaa: 0,
    particles: 0.3,
    speedLines: 30,
    detailRange: 64,
    viewRange: 420,
    scenery: 0.35,
  },
  low: {
    maxPixelRatio: 0.85,
    shadowSize: 0,
    shadowRange: 40,
    bloom: false,
    bloomLevels: 4,
    bloomScale: 0,
    chroma: false,
    smaa: 0,
    particles: 0.35,
    speedLines: 40,
    detailRange: 110,
    viewRange: 2000,
    scenery: 0.6,
  },
  medium: {
    maxPixelRatio: 1,
    shadowSize: 1024,
    shadowRange: 46,
    bloom: true,
    bloomLevels: 5,
    bloomScale: 0.9,
    chroma: false,
    smaa: 0,
    particles: 0.6,
    speedLines: 70,
    detailRange: 180,
    viewRange: 2000,
    scenery: 0.6,
  },
  high: {
    maxPixelRatio: 1.25,
    shadowSize: 2048,
    shadowRange: 56,
    bloom: true,
    bloomLevels: 6,
    bloomScale: 1,
    chroma: true,
    smaa: 1,
    particles: 1,
    speedLines: 110,
    detailRange: 260,
    viewRange: 2000,
    scenery: 1,
  },
  ultra: {
    maxPixelRatio: 2,
    shadowSize: 4096,
    shadowRange: 70,
    bloom: true,
    bloomLevels: 7,
    bloomScale: 1.05,
    chroma: true,
    smaa: 2,
    particles: 1.5,
    speedLines: 150,
    detailRange: 340,
    viewRange: 2000,
    scenery: 1,
  },
};

const order: TierName[] = ['low', 'medium', 'high', 'ultra'];

/**
 * Auto quality: watches a rolling average frame time. If the game runs slow it first lowers the
 * resolution scale, then drops a tier; it never raises quality mid-run (no visual popping).
 */
export class AutoQuality {
  tier: TierName = 'high';
  scale = 1;
  private acc = 0;
  private frames = 0;
  private slowWindows = 0;

  constructor(start: TierName = 'high') {
    this.tier = start;
  }

  /** Returns true when tier or scale changed. */
  sample(dt: number): boolean {
    if (dt > 0.2) return false; // ignore hitches (tab switch, level load)
    this.acc += dt;
    this.frames++;
    if (this.acc < 2) return false;
    const fps = this.frames / this.acc;
    this.acc = 0;
    this.frames = 0;
    if (fps < 50) this.slowWindows++;
    else this.slowWindows = 0;
    if (this.slowWindows < 2) return false;
    this.slowWindows = 0;
    if (this.scale > 0.76) {
      this.scale = Math.max(0.75, this.scale - 0.125);
      return true;
    }
    const i = order.indexOf(this.tier);
    if (i > 0) {
      this.tier = order[i - 1];
      this.scale = 1;
      return true;
    }
    if (this.scale > 0.5) {
      this.scale = Math.max(0.5, this.scale - 0.125);
      return true;
    }
    return false;
  }
}

/**
 * Auto quality on a phone or tablet: the phone tier throughout, and only the resolution moves.
 *
 * Fewer pixels do not help when something else holds the frame rate down: a battery saver that caps the
 * screen at 30 frames a second, or a busy processor. So a step that wins nothing twice over is taken
 * back, and it tries again only if things get clearly worse.
 */
export class PhoneQuality extends AutoQuality {
  private t = 0;
  private n = 0;
  private slow = 0;
  /** Frame rate before the last step down, and how many steps in a row won nothing. */
  private before = 0;
  private wasted = 0;
  /** Resolution is not what holds it back: leave it be above this frame rate. */
  private floor = Infinity;

  constructor() {
    super('phone');
  }

  override sample(dt: number): boolean {
    if (dt > 0.2) return false;
    this.t += dt;
    this.n++;
    if (this.t < 2) return false;
    const fps = this.n / this.t;
    this.t = this.n = 0;
    if (fps >= 50 || fps > this.floor) {
      this.slow = 0;
      return false;
    }
    if (++this.slow < 2) return false;
    this.slow = 0;
    if (this.before) {
      this.wasted = fps < this.before * 1.08 ? this.wasted + 1 : 0;
      if (this.wasted >= 2) {
        this.scale = Math.min(1, this.scale + 0.25);
        this.floor = fps * 0.8;
        this.before = this.wasted = 0;
        return true;
      }
    }
    if (this.scale <= 0.5) return false;
    this.before = fps;
    this.scale = Math.max(0.5, this.scale - 0.125);
    return true;
  }
}

/** Pick a sensible starting tier from what the browser reports about the GPU. */
export function guessTier(gl: WebGL2RenderingContext | WebGLRenderingContext): TierName {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '').toLowerCase();
    if (/swiftshader|llvmpipe|software|basic render/.test(name)) return 'low';
    if (/rtx|radeon rx|geforce gtx 1[06-9]|arc|apple m[1-9]|apple gpu/.test(name)) return 'high';
    if (/intel|iris|uhd|hd graphics|mali|adreno/.test(name)) return 'medium';
  } catch {
    /* fall through */
  }
  return 'high';
}
