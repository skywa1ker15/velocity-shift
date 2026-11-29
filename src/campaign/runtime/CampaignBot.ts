/**
 * The campaign autopilot: one bot for a whole campaign zone. It traverses with the ordinary
 * waypoint bot (gameplay/Bot.ts, unchanged) and fights with the combat bot (combat/CombatBot.ts)
 * whenever a fight blocks progress; then it picks the route up again where the runner stands.
 *
 * It fights when:
 *  - a fight is running and the runner is in it (its enemies have not given up on them), or
 *  - it is holding at a `hold` waypoint while the exit is shut and a fight the zone's required
 *    goals ask for has not been cleared yet (it then goes looking for that fight).
 *
 * Extra waypoint actions, which the ordinary bot ignores:
 *   x      start swinging the blade (again whenever the last swing has ended) — a cracked wall,
 *          a chain, a brace. Keeps swinging until a waypoint says `nx`.
 *   nx     stop swinging.
 *   hold   stand here until the zone's required goals are done (the exit is open).
 *
 * Like its two halves it has no special powers: ordinary inputs through the real simulation, so a
 * zone it finishes can be finished. `fighter` may be swapped for a combat bot with human limits
 * (CombatBot's `human` option) to measure how fair a fight is.
 */
import { CombatBot, type CombatBotOpts } from '../../combat/CombatBot';
// bosses: the Gatekeeper's own autopilot
import { BossBot } from '../../combat/bosses/BossBot';
import type { Fight } from '../../combat/Fight';
import { Bot, type BotResult } from '../../gameplay/Bot';
import type { Simulation } from '../../gameplay/Simulation';
import type { InputFrame } from '../../movement/types';
import type { ZoneRuntime } from './ZoneRuntime';

export class CampaignBot {
  readonly route: Bot;
  readonly fighter: CombatBot;
  // bosses: plays a boss fight (the Gatekeeper); null until one is met
  boss: BossBot | null = null;
  private bossOpts: CombatBotOpts & { left?: boolean };
  /** Ticks spent fighting, and how many separate fights it took on. */
  fightTicks = 0;
  engagements = 0;
  private fighting = false;
  private swinging = false;
  private holding = false;
  private deaths = 0;
  /** Ticks stopped dead on the ground while the route asks to run (see step). */
  private stall = 0;
  private jumpHold = 0;
  // ch1b: the level event an `until:` waypoint waits for ('' when none), and level events seen so far
  private until = '';
  private untilAt = -1;
  private phaseWait: { id: string; a: number; b: number } | null = null;
  // ch1b: went down since the route was last picked up (it is then picked up from the checkpoint)
  private respawned = false;
  private readonly firedEvents = new Set<string>();
  private stallX = 0;
  private stallZ = 0;

  constructor(
    private sim: Simulation,
    private zone: ZoneRuntime | null = null,
    fighter: CombatBotOpts & { left?: boolean } = {},
  ) {
    this.route = new Bot(sim);
    this.fighter = new CombatBot(sim, fighter);
    sim.events.on('event', ({ name }) => this.firedEvents.add(name)); // ch1b:
    // bosses: a route that says 'left' anywhere baits the Gatekeeper's left arm (the shard route)
    this.bossOpts = sim.data.bot.some((p) => p.act?.split('+').includes('left'))
      ? { ...fighter, left: true }
      : fighter;
    // started from a later checkpoint than the zone's first: pick the route up from there
    if (sim.checkpoint > 0 && sim.data.bot.length) this.route.resume();
  }

  /** The waypoint being followed. */
  get index() {
    return this.route.index;
  }
  /** Also swing at ordinary breakables in reach (demo and visual tests; never changes the route). */
  set autoSlash(on: boolean) {
    this.route.autoSlash = on;
  }
  /** Ticks without reaching the next waypoint (never counts while fighting). */
  get stuckTicks() {
    return this.fighting ? 0 : this.route.stuckTicks;
  }
  get isFighting() {
    return this.fighting;
  }

  /** Is a fight standing in the way right now? */
  private blocked(): boolean {
    const cb = this.sim.combat;
    if (!cb || this.sim.dead) return false;
    for (const f of cb.fights) if (f.state === 'active' && !f.disengaged && !this.passive(f)) return true;
    // holding for the exit: a required `clear` goal whose fight has not started is fought out
    const zone = this.zone;
    if (this.holding && zone && !zone.goalsDone)
      for (const g of zone.goals) {
        if (g.done || g.def.optional || g.def.kind !== 'clear') continue;
        if (cb.fightState(g.def.fight) !== 'clear') return true;
      }
    return false;
  }

  // bosses: a running fight whose every enemy is not to be fought now (Sable running her chase
  // line, a boss in a scripted moment) does not stop the route
  private passive(f: Fight): boolean {
    const cb = this.sim.combat!;
    let any = false;
    for (const e of cb.enemies) {
      if (!e.alive || e.owner !== f) continue;
      any = true;
      if (!e.def.passive?.(e, cb)) return false;
    }
    return any;
  }

  // bosses: is a Gatekeeper standing in a running fight?
  private bossFight(): boolean {
    const cb = this.sim.combat;
    if (!cb) return false;
    for (const e of cb.enemies)
      if (e.alive && e.kind === 'gatekeeper' && e.owner.state === 'active') return true;
    return false;
  }

  step(): InputFrame {
    const sim = this.sim,
      pts = sim.data.bot;
    if (sim.stats.deaths !== this.deaths) {
      // back at a checkpoint: whatever was being done there is done again by the waypoints
      this.deaths = sim.stats.deaths;
      this.swinging = false;
      this.holding = false;
      this.respawned = true; // ch1b:
      this.phaseWait = null; // ch1b:
    }

    if (this.blocked()) {
      if (!this.fighting) {
        this.fighting = true;
        this.engagements++;
        this.fighter.resume();
        this.boss?.resume();
      }
      this.fightTicks++;
      this.fighter.seek = this.holding;
      // bosses: the Gatekeeper is played by its own autopilot (it fights the Stalkers too)
      if (this.bossFight()) {
        this.boss ??= new BossBot(sim, this.bossOpts);
        return this.boss.step();
      }
      return this.fighter.step();
    }
    // ch1b: (not while down: the route is picked up from the checkpoint once the runner is back)
    if (this.fighting && !sim.dead) {
      this.fighting = false;
      if (pts.length) this.resumeRoute();
    }
    // ch1b: (back from going down outside a fight: the waypoint bot has picked the route up itself)
    else if (!this.fighting && !sim.dead) this.respawned = false;

    // ch1b: waiting for a moving stack's moment
    if (this.phaseWait && !sim.dead) {
      const w = this.phaseWait;
      const e = sim.entities.find((q) => q.def.id === w.id);
      const cyc = e && e.def.type === 'structure' ? e.def.steps.reduce((t, st) => t + st.t, 0) : 0;
      const prog = e ? (e as unknown as { progress: number }).progress : 0;
      const at = cyc > 0 ? ((prog % cyc) + cyc) % cyc : 0;
      if (!e || cyc <= 0 || (at >= w.a && at <= w.b)) this.phaseWait = null;
      else {
        const inp = this.route.step();
        inp.moveZ = 0;
        inp.moveX = 0;
        inp.jumpPressed = inp.dashPressed = inp.slidePressed = false;
        return inp;
      }
    }
    // ch1b: waiting for a level event (fights still get fought: see blocked())
    if (this.until && !sim.dead) {
      if (this.zone?.signalled.includes(this.until) || this.firedEvents.has(this.until)) {
        this.until = '';
        this.untilAt = -1;
      } else {
        const inp = this.route.step();
        inp.moveZ = 0;
        inp.moveX = 0;
        inp.jumpPressed = inp.dashPressed = inp.slidePressed = false;
        // length: waiting at something to cut (`x+until:<event>`): keep swinging at it until it gives
        if (this.swinging && !sim.sword.attacking) inp.attackPressed = true;
        return inp;
      }
    }
    if (this.holding && this.zone && !this.zone.goalsDone && !sim.dead) {
      const inp = this.route.step();
      inp.moveZ = 0;
      inp.moveX = 0;
      inp.jumpPressed = inp.dashPressed = inp.slidePressed = false;
      return inp;
    }
    this.holding = false;
    const before = this.route.index;
    const inp = this.route.step();
    for (let i = before; i < this.route.index && i < pts.length; i++) {
      const act = pts[i].act;
      if (!act) continue;
      for (const tok of act.split('+')) {
        if (tok === 'x') this.swinging = true;
        else if (tok === 'nx') this.swinging = false;
        else if (tok === 'hold') this.holding = true;
        // ch1b: `until:<event>`: stand here until that level event has fired (a vent opening)
        // ch1b: `phase:<entity>:<from>:<to>`: stand here until that looping structure (a sliding
        // stack) is between those seconds of its cycle, as a player watches the rhythm and goes
        else if (tok.startsWith('phase:')) {
          const [, id, a, b] = tok.split(':');
          this.phaseWait = { id, a: Number(a), b: Number(b) };
        } else if (tok.startsWith('until:')) {
          this.until = tok.slice(6);
          this.untilAt = i;
        }
      }
    }
    if (this.swinging && !sim.dead && !sim.sword.attacking) inp.attackPressed = true;
    // (the ordinary bot's own swings, when asked for, stand)
    // something new across the line (a toppled column, a dropped lamp): stopped dead on the ground
    // while trying to run on, it jumps it, as a player would
    // (measured over half a second: pressed against it, the body can jitter on the spot)
    const pl = sim.player;
    if (sim.dead || (inp.moveZ === 0 && inp.moveX === 0)) this.stall = 0;
    else if (this.stall++ === 0) {
      this.stallX = pl.pos.x;
      this.stallZ = pl.pos.z;
    } else if (this.stall >= 60) {
      this.stall = 0;
      if (Math.hypot(pl.pos.x - this.stallX, pl.pos.z - this.stallZ) < 0.3 && this.jumpHold <= 0) {
        inp.jumpPressed = true;
        this.jumpHold = 36;
        // ch1-polish: hopping has not freed it twice running (something too tall across the line,
        // a load dropped where a fight ended): it steps aside, one way then the other, and goes on
        if (++this.stallFails >= 3) {
          this.stallFails = 0;
          this.aside = 50;
          this.asideDir = -this.asideDir;
        }
      } else this.stallFails = 0;
    }
    if (this.aside > 0 && !sim.dead) {
      this.aside--;
      inp.moveX = this.asideDir;
      inp.moveZ = 0.35;
    }
    if (this.jumpHold > 0) {
      // (held, for the full height)
      this.jumpHold--;
      inp.jumpHeld = true;
    }
    return inp;
  }

  // ch1-polish: failed hops in a row, and the sidestep that follows (ticks left, which way)
  private stallFails = 0;
  private aside = 0;
  private asideDir = 1;

  /**
   * After a fight: on along the route from where the runner now stands. Never back past the
   * waypoint it had reached (a court's line can pass near the way in), so the nearest waypoint at
   * or after the last one reached is taken.
   */
  private resumeRoute() {
    const reached = this.route.index;
    this.route.resume();
    // ch1b: back from going down: the route goes on from the checkpoint, even if that is behind
    if (this.respawned) {
      this.respawned = false;
      return;
    }
    // ch1b: still waiting for a level event: the route stays where that wait was
    if (this.untilAt >= 0) {
      this.route.index = this.untilAt + 1;
      return;
    }
    if (this.route.index >= reached) {
      this.keepWaits(reached);
      return;
    }
    const pts = this.sim.data.bot,
      p = this.sim.player.pos;
    let best = reached,
      bd = Infinity;
    for (let i = Math.max(0, reached - 1); i < pts.length; i++) {
      const d = Math.hypot(pts[i].p[0] - p.x, pts[i].p[2] - p.z) + Math.abs(pts[i].p[1] - p.y) * 2;
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    this.route.index = Math.max(reached, Math.min(pts.length - 1, best + 1));
    this.keepWaits(reached);
  }

  /**
   * ch1b: picking the route up never skips a waypoint that says to wait (`hold`, `until:`, `phase:`) that was
   * not reached yet: a fight that broke out on the way to it is fought, then the wait is kept.
   */
  private keepWaits(reached: number) {
    const pts = this.sim.data.bot;
    for (let i = reached; i < this.route.index && i < pts.length; i++) {
      const act = pts[i].act ?? '';
      if (act.split('+').some((t) => t === 'hold' || t.startsWith('until:') || t.startsWith('phase:'))) {
        this.route.index = i;
        return;
      }
    }
  }
}

/**
 * Run the campaign autopilot until the zone finishes or `maxSeconds` of simulated time pass. With a
 * zone runtime it ticks straight after the simulation, as in the game.
 */
export function runCampaignBot(
  sim: Simulation,
  maxSeconds = 600,
  onTick?: (tick: number) => void,
  zone: ZoneRuntime | null = null,
  fighter: CombatBotOpts = {},
): BotResult {
  const bot = new CampaignBot(sim, zone, fighter);
  const max = Math.round(maxSeconds * 120);
  let t = 0;
  for (; t < max && !sim.stats.finished; t++) {
    sim.tick(bot.step());
    zone?.tick();
    onTick?.(t);
  }
  const p = sim.player.pos;
  return {
    finished: sim.stats.finished,
    time: sim.runTime,
    deaths: sim.stats.deaths,
    ticks: t,
    lastIndex: bot.route.index,
    pos: [p.x, p.y, p.z],
  };
}
