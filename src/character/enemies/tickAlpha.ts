/**
 * How far a rendered frame is between the simulation's last two ticks (0..1).
 *
 * The game loop knows this exactly, but a presentation layer's `frame(dt)` hook is not told. It
 * can be recovered: the loop adds each frame's time to an accumulator and takes one tick's worth
 * out per tick, so a layer that sees the same frame times and counts the same ticks holds the
 * same remainder. Whenever the count shows the estimate has drifted (the remainder would leave
 * 0..1 tick), it is pulled back in, which only ever moves it toward the truth: the estimate
 * closes on the loop's own value within a second or so and then stays within a few percent of a
 * tick of it (tests/unit/enemies-model.test.ts).
 *
 * When the simulation is not advancing at all (ready screen, results, a frozen capture) the
 * answer is 1: show the latest state.
 */
import { SIM_DT } from '../../core/loop';

export class TickAlpha {
  private acc = SIM_DT;
  private last = NaN;

  reset() {
    this.acc = SIM_DT;
    this.last = NaN;
  }

  /**
   * `clock`: the simulation's world clock; `tickDt`: how much that clock gains per tick;
   * `dt`: the frame time the layer was given (already slowed by hit-stop, 0 while paused).
   */
  update(clock: number, tickDt: number, dt: number): number {
    const ticks =
      Number.isNaN(this.last) || tickDt <= 0 ? 0 : Math.max(0, Math.round((clock - this.last) / tickDt));
    this.last = clock;
    this.acc += dt - ticks * SIM_DT;
    if (ticks === 0 && this.acc >= SIM_DT) {
      this.acc = SIM_DT;
      return 1;
    }
    if (this.acc < 0) this.acc = 0;
    else if (this.acc >= SIM_DT) this.acc = SIM_DT * 0.999;
    return this.acc / SIM_DT;
  }
}
