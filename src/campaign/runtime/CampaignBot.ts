/**
 * The autopilot for campaign zones: the ordinary waypoint bot (gameplay/Bot.ts, unchanged) plus
 * the few things a zone asks for that a course never does. Extra waypoint actions, which the
 * ordinary bot ignores:
 *
 *   x      start swinging the blade (again whenever the last swing has ended) — a cracked wall,
 *          a chain, a brace. Keeps swinging until a waypoint says `nx`.
 *   nx     stop swinging.
 *   hold   stand here until the zone's required goals are done (the exit is open).
 *
 * Like the ordinary bot it has no special powers: it plays through the real simulation with
 * ordinary inputs, so a zone it finishes can be finished.
 */
import { Bot } from '../../gameplay/Bot';
import type { Simulation } from '../../gameplay/Simulation';
import type { InputFrame } from '../../movement/types';
import type { ZoneRuntime } from './ZoneRuntime';

export class CampaignBot {
  readonly bot: Bot;
  private swinging = false;
  private holding = false;
  private deaths = 0;

  constructor(
    private sim: Simulation,
    private zone: ZoneRuntime | null,
  ) {
    this.bot = new Bot(sim);
  }

  get index() {
    return this.bot.index;
  }
  /** Also swing at ordinary breakables in reach (demo and visual tests; never changes the route). */
  set autoSlash(on: boolean) {
    this.bot.autoSlash = on;
  }
  get stuckTicks() {
    return this.bot.stuckTicks;
  }

  step(): InputFrame {
    const sim = this.sim,
      pts = sim.data.bot;
    if (sim.stats.deaths !== this.deaths) {
      // back at a checkpoint: whatever was being done there is done again by the waypoints
      this.deaths = sim.stats.deaths;
      this.swinging = false;
      this.holding = false;
    }
    if (this.holding && this.zone && !this.zone.goalsDone && !sim.dead) {
      const inp = this.bot.step();
      inp.moveZ = 0;
      inp.moveX = 0;
      inp.jumpPressed = inp.dashPressed = inp.slidePressed = false;
      return inp;
    }
    this.holding = false;
    const before = this.bot.index;
    const inp = this.bot.step();
    for (let i = before; i < this.bot.index && i < pts.length; i++) {
      const act = pts[i].act;
      if (!act) continue;
      for (const tok of act.split('+')) {
        if (tok === 'x') this.swinging = true;
        else if (tok === 'nx') this.swinging = false;
        else if (tok === 'hold') this.holding = true;
      }
    }
    if (this.swinging && !sim.dead && !sim.sword.attacking) inp.attackPressed = true;
    // (the ordinary bot's own swings, when asked for, stand)
    return inp;
  }
}
