/** The online service's store in plain memory: what the migration's functions do, for tests. */
import type { BoardAnswer, Counted, Row, Store, Visit } from '../../supabase/functions/api/rules';

interface Score {
  player: string;
  distance: number;
  style: number;
  at: number;
}

export class MemoryStore implements Store {
  players = new Map<string, { hash: string; name: number }>();
  boards = new Map<string, Score[]>();
  spent = new Set<string>();
  rate = new Map<string, number>();
  visits: { visit: Visit; country: string | null; events: Counted[] }[] = [];
  saves = new Map<string, { save: string; stamp: string; at: number }>();
  room = 5000;
  /** Set to make every call fail, as a paused project does. */
  down = false;
  private clock = 0;

  async secret() {
    if (this.down) throw new Error('down');
    return 'ab'.repeat(32);
  }
  async hit(keys: string[], limits: number[]) {
    return keys
      .map((k, i) => {
        this.rate.set(k, (this.rate.get(k) ?? 0) + 1);
        return this.rate.get(k)! <= limits[i];
      })
      .every(Boolean);
  }
  private order(board: string) {
    return [...(this.boards.get(board) ?? [])].sort(
      (a, b) => b.distance - a.distance || b.style - a.style || a.at - b.at,
    );
  }
  async board(board: string, player: string | null, top: number): Promise<BoardAnswer> {
    const all = this.order(board).map((s, i): Row => [
      i + 1,
      this.players.get(s.player)!.name,
      s.distance,
      s.style,
      !!player && s.player === player,
    ]);
    return { rows: all.slice(0, top), you: all.find((r) => r[4]) ?? null, total: all.length };
  }
  async submit(s: Parameters<Store['submit']>[0]) {
    const p = this.players.get(s.player);
    if (p && p.hash !== s.hash) return null;
    this.players.set(s.player, { hash: s.hash, name: s.name });
    if (!this.spent.has(s.token)) {
      this.spent.add(s.token);
      for (const b of s.boards) this.put(b, s.player, s.distance, s.style);
    }
    return Promise.all(s.boards.map((b, i) => this.board(b, s.player, i ? 0 : s.top)));
  }
  put(board: string, player: string, distance: number, style: number) {
    const list = this.boards.get(board) ?? [];
    this.boards.set(board, list);
    const had = list.find((x) => x.player === player);
    if (!had) list.push({ player, distance, style, at: this.clock++ });
    else if (distance > had.distance || (distance === had.distance && style > had.style))
      Object.assign(had, { distance, style, at: this.clock++ });
  }
  async rename(player: string, hash: string, name: number) {
    const p = this.players.get(player);
    if (!p || p.hash !== hash) return false;
    p.name = name;
    return true;
  }
  async count(visit: Visit, country: string | null, events: Counted[]) {
    this.visits.push({ visit, country, events });
  }
  async putSave(hash: string, save: string, was: string[], stamp: string) {
    const had = this.saves.get(hash);
    if (had && !was.includes(had.stamp)) return 'changed' as const;
    if (!had && this.saves.size >= this.room) return 'full' as const;
    this.saves.set(hash, { save, stamp, at: Date.now() });
    return 'ok' as const;
  }
  async getSave(hash: string) {
    return this.saves.get(hash) ?? null;
  }
  async dropSave(hash: string) {
    this.saves.delete(hash);
  }
}
