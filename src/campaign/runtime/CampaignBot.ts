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
    return this.dodgeBoss(this.stepRoute());
  }

  /**
   * Overhaul phase 3: a phase boss's attacks as a player meets them, from what the boss marks on
   * the floor: a wave, ring, chord or sweep about to cross the runner is jumped as it arrives;
   * marked floor (a stasis) is stepped off sideways. Only the ground under the runner counts.
   */
  private dodgeBoss(inp: InputFrame): InputFrame {
    const sim = this.sim,
      cb = sim.combat;
    if (!cb || sim.dead) return inp;
    const pl = sim.player,
      p = pl.pos;
    if (this.bossJump > 0) this.bossJump--;
    for (const e of cb.enemies) {
      const tells = e.alive ? e.boss?.tells : undefined;
      if (!tells?.length) continue;
      const left = e.phase === 'windup' ? e.phaseDur - e.phaseT : 0;
      for (const t of tells) {
        if (Math.abs(p.y - t.y) > 4) continue;
        const dx = p.x - t.x,
          dz = p.z - t.z;
        const d = Math.hypot(dx, dz);
        let inside: boolean;
        if (t.shape === 'sector') inside = d >= t.r0 - 1.4 && d <= t.r1 + 1.4;
        else {
          const fx = -Math.sin(t.yaw),
            fz = -Math.cos(t.yaw);
          const along = dx * fx + dz * fz,
            across = Math.abs(dx * -fz + dz * fx);
          inside =
            t.shape === 'lane'
              ? along > -1 && along < t.r1 + 1 && across < t.r0 / 2 + 0.9
              : along > -1 && d < t.r1 + 1 && Math.abs(Math.atan2(across, along)) < t.half + 0.15;
        }
        if (!inside) continue;
        if (t.dodge === 'move') {
          // off the marked floor: across the line from the boss, away from the mark's centre
          // (a runner already on the move carries on and leaves it; one standing still steps off)
          if (!t.live) {
            // a lane is left sideways (the near side); a disc outward from its centre
            let ux = dx / (d || 1),
              uz = dz / (d || 1);
            if (t.shape === 'lane') {
              const fx = -Math.sin(t.yaw),
                fz = -Math.cos(t.yaw);
              const side = dx * -fz + dz * fx >= 0 ? 1 : -1;
              ux = -fz * side;
              uz = fx * side;
            }
            const fx = -Math.sin(inp.yaw),
              fz = -Math.cos(inp.yaw);
            inp.moveZ = ux * fx + uz * fz;
            inp.moveX = ux * -fz + uz * fx;
          }
          continue;
        }
        // a ring is jumped as its front reaches the runner; anything else at the end of its wind-up
        const now = t.shape === 'sector' && t.live ? true : !t.live && left < 0.2;
        // (never at the run-up to a gap: a jump there leaves too early and falls short; the route's
        // own jump is taken instead)
        const next = sim.data.bot[this.route.index];
        const runUp =
          !!next?.act?.split('+').some((k) => !/^(x|nx|until:.*)$/.test(k)) &&
          Math.hypot(next.p[0] - p.x, next.p[2] - p.z) < 6;
        if (now && pl.grounded && !runUp && this.bossJump === 0) {
          inp.jumpPressed = inp.jumpHeld = true;
          this.bossJump = 30;
        }
      }
    }
    return inp;
  }

  private bossJump = 0;

  private stepRoute(): InputFrame {
    const sim = this.sim,
      pts = sim.data.bot;
    if (sim.stats.deaths !== this.deaths) {
      // back at a checkpoint: whatever was being done there is done again by the waypoints
      this.deaths = sim.stats.deaths;
      this.swinging = false;
      this.holding = false;
      this.respawned = true; // ch1b:
      this.phaseWait = null; // ch1b:
      this.until = ''; // overhaul phase 3: the wait is taken up again at its waypoint
      this.untilAt = -1;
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
        // overhaul phase 3: (a boss's target gives only in its opening: face it while waiting, so
        // the swings that land in the opening are at it, not at the route ahead)
        if (this.swinging) {
          const bs = sim.data.breakables;
          const pl = sim.player;
          for (let i = 0; i < bs.length; i++) {
            if (bs[i].fires !== this.until || sim.broken[i]) continue;
            const dx = bs[i].p[0] - pl.pos.x,
              dz = bs[i].p[2] - pl.pos.z;
            const dy = bs[i].p[1] - (pl.pos.y + pl.height - 0.16);
            if (Math.hypot(dx, dz) > 4) break;
            inp.yaw = Math.atan2(-dx, -dz);
            inp.pitch = Math.atan2(dy, Math.hypot(dx, dz) || 1);
            break;
          }
        }
        // overhaul phase 3: knocked off the spot by a boss while waiting: walk back to it (in the frame
        // of the final facing: the move is relative to where the runner looks)
        // (only while waiting on a target to cut: a wait for anything else may be riding
        // something, a barge or a lift, and walking back to where it boarded would step it off)
        const cutting = this.swinging && sim.data.breakables.some((b) => b.fires === this.until);
        const back = cutting && this.untilAt >= 0 ? pts[this.untilAt]?.p : undefined;
        if (back) {
          const pl = sim.player;
          const bx = back[0] - pl.pos.x,
            bz = back[2] - pl.pos.z;
          const bl = Math.hypot(bx, bz);
          if (bl > 1.3) {
            const fx = -Math.sin(inp.yaw),
              fz = -Math.cos(inp.yaw);
            inp.moveZ = (bx * fx + bz * fz) / bl;
            inp.moveX = (bx * -fz + bz * fx) / bl;
          }
        }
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
