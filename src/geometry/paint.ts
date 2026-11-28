/**
 * The five paints every architecture generator uses. They are semantic (what a surface IS), so a
 * universe or a level can repaint all of its architecture by swapping one set.
 */
import type { Paint } from './kit';

export interface ArchPaint {
  /** Main mass: walls, slabs, tiers. */
  body: Paint;
  /** Secondary layer: floor plates, fins, frames, copings. */
  trim: Paint;
  /** Recesses and joints: the shadow lines that give depth. */
  deep: Paint;
  /** Glazing between structure (faintly lit). */
  glass: Paint;
  /** Emissive accents: light strips, beacons. */
  light: Paint;
}
