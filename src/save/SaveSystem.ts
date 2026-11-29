/**
 * Local save: settings, key bindings and progress in localStorage; ghost recordings in IndexedDB.
 *
 * - The schema is versioned; `migrate` upgrades old saves so updates never wipe progress.
 * - Loaded data is validated field by field; one bad value falls back alone.
 * - A save that cannot be read is kept under a second key, and the last good save (a rolling
 *   backup under a third key) is restored in its place.
 * - Writes are debounced, and the game still runs when storage is unavailable (private mode).
 *
 * Version 4 (the campaign) is additive over version 3: it adds the `campaign`, `wallet`, `owned`
 * and `loadout` blocks (src/campaign/saveBlocks.ts) and changes nothing that was there. A save of
 * version 1, 2 or 3 therefore loads with every record it had, plus the new blocks at their defaults.
 *
 * Version 5 (progression) is additive over version 4, and its migration is field by field in
 * saveBlocks.sanitizeCampaignBlocks: a finished level now holds its Keystone shard (a shard found
 * before version 5 also counts as a Seeker find), and the campaign block gains lifetime `stats`.
 * Nothing is taken away, and nothing already paid is paid again.
 *
 * Public API (the campaign additions; everything that existed before is unchanged)
 *   CAMPAIGN_SAVE_VERSION            5: the version the game stores and holds in memory
 *   SAVE_KEYS                        the three localStorage keys (main, backup, corrupt)
 *   upgradeSave(raw)                 any version in, a validated version-5 save out
 *   loadSave(storage)                read, validate, back up or restore: what SaveSystem does at start
 *   encodeSaveCode(data)             the save as a text code ("VS4.<checksum>.<payload>")
 *   decodeSaveCode(code)             the save in a code, or why the code was refused
 *   clearProgress(data, scope)       a save with progress removed and settings kept
 *   SaveSystem.loadedFrom            'fresh' | 'main' | 'backup' | 'unavailable'
 *   SaveSystem.campaignRestored      the campaign blocks were taken back from the backup (see loadSave)
 *   SaveSystem.exportCode()          text code of the current save
 *   SaveSystem.importCode(code)      replace the save from a code; a bad code changes nothing
 *   SaveSystem.resetProgress(scope)  'campaign' or 'all'; settings, bindings and difficulty are kept
 *   types: StorageLike, LoadReport, LoadSource, ImportResult, ResetScope
 */
import {
  defaultCampaignBlocks,
  sanitizeCampaignBlocks,
  type CampaignSave,
  type Loadout,
  type Wallet,
} from '../campaign/saveBlocks';
import { defaultBindings, sanitizeBindings, type Bindings } from '../input/bindings';
import { defaultSettings, sanitizeSettings, type Settings } from '../settings/settings';

/**
 * The version `migrate` and `sanitizeSave` stamp. It stays 3: tests/unit/save.test.ts pins both to
 * 3 and must pass unchanged, and version 4 changes nothing in the blocks they migrate. The game
 * itself loads through `upgradeSave`, which stamps CAMPAIGN_SAVE_VERSION.
 */
export const SAVE_VERSION = 3;
/** The version the game stores: the version-3 blocks plus campaign, wallet, owned and loadout. */
export const CAMPAIGN_SAVE_VERSION = 5;

const KEY = 'velocity-shift.save';
/** A main save that could not be read is moved here, untouched, for recovery by hand. */
const CORRUPT_KEY = 'velocity-shift.save.corrupt';
/** The rolling backup: the main save as it was at the last start-up that could read it. */
const BACKUP_KEY = 'velocity-shift.save.backup';
export const SAVE_KEYS = { main: KEY, backup: BACKUP_KEY, corrupt: CORRUPT_KEY } as const;

export interface LevelRecord {
  best: number | null;
  splits: number[];
  medal: number; // 0 none, 1 bronze, 2 silver, 3 gold, 4 platinum
  collectibles: string[];
  objectives: string[];
  completions: number;
  /** Course layout version this record was set on (see LevelMeta.layout). */
  layout: number;
  /** Best performance score (0..1000) and longest blade combo; see progression/Rating. */
  bestScore: number;
  bestCombo: number;
}

export interface Totals {
  runs: number;
  deaths: number;
  distance: number;
  dashes: number;
  wallTime: number;
  slideDistance: number;
  playTime: number;
  topSpeed: number;
  longestWallChain: number;
}

export interface Equipped {
  suit: string;
  trail: string;
  lines: string;
  hud: string;
  blade: string;
}

export interface SaveData {
  version: number;
  settings: Settings;
  bindings: Bindings;
  levels: Record<string, LevelRecord>;
  achievements: Record<string, number>; // id → unlock timestamp
  equipped: Equipped;
  totals: Totals;
  seenPrompts: string[];
  // version 4: the campaign (src/campaign/saveBlocks.ts)
  campaign: CampaignSave;
  wallet: Wallet;
  /** Shop item ids. */
  owned: string[];
  loadout: Loadout;
}

export const emptyRecord = (layout = 1): LevelRecord => ({
  best: null,
  splits: [],
  medal: 0,
  collectibles: [],
  objectives: [],
  completions: 0,
  layout,
  bestScore: 0,
  bestCombo: 0,
});

/**
 * A course was rebuilt: records set on an older layout lose their best time, splits and medal
 * (they were set on a different course). Collectibles, objectives and completions are kept, as
 * are achievements. Returns the ids that were reset. The caller saves and clears ghosts.
 */
export function applyLayouts(data: SaveData, layouts: Record<string, number>): string[] {
  const reset: string[] = [];
  for (const [id, layout] of Object.entries(layouts)) {
    const r = data.levels[id];
    if (!r || r.layout === layout) continue;
    if (r.layout < layout && (r.best !== null || r.medal > 0 || r.splits.length)) reset.push(id);
    if (r.layout < layout) {
      r.best = null;
      r.splits = [];
      r.medal = 0;
      r.bestScore = 0;
      r.bestCombo = 0;
    }
    r.layout = layout;
  }
  return reset;
}

/** Ghosts are stored per layout, so a rebuilt course never replays a run from its old shape. */
export const ghostKey = (levelId: string, layout = 1) => (layout > 1 ? `${levelId}@${layout}` : levelId);

export const defaultSave = (): SaveData => ({
  version: CAMPAIGN_SAVE_VERSION,
  settings: { ...defaultSettings },
  bindings: structuredClone(defaultBindings),
  levels: {},
  achievements: {},
  equipped: { suit: 'ion', trail: 'pulse', lines: 'classic', hud: 'ion', blade: 'steel' },
  totals: {
    runs: 0,
    deaths: 0,
    distance: 0,
    dashes: 0,
    wallTime: 0,
    slideDistance: 0,
    playTime: 0,
    topSpeed: 0,
    longestWallChain: 0,
  },
  seenPrompts: [],
  ...defaultCampaignBlocks(),
});

/**
 * Upgrade an older save shape, one version bump per step, up to version 3. There is no step from
 * 3 to 4: version 4 only adds blocks, and `sanitizeSave` fills a missing block with its defaults.
 * A save that is already version 4 passes through untouched.
 */
export function migrate(raw: any): any {
  const d = raw;
  if (typeof d.version !== 'number') d.version = 1;
  if (d.version === 1) {
    // v1 → v2: totals gained `longestWallChain`, equipped gained `hud`
    d.totals = { ...d.totals, longestWallChain: d.totals?.longestWallChain ?? 0 };
    d.equipped = { ...d.equipped, hud: d.equipped?.hud ?? 'ion' };
    d.version = 2;
  }
  if (d.version === 2) {
    // v2 → v3: there is one mode (Evolve), so one best time per course. A course's old Evolve best
    // becomes its best when it was faster; the old best's splits then no longer belong to it.
    for (const r of Object.values<any>(d.levels ?? {})) {
      if (!r || typeof r !== 'object') continue;
      const e = r.evolveBest;
      if (typeof e === 'number' && e > 0 && (typeof r.best !== 'number' || r.best <= 0 || e < r.best)) {
        r.best = e;
        r.splits = [];
      }
      delete r.evolveBest;
    }
    d.version = 3;
  }
  return d;
}

/**
 * Courses whose best time a v2 → v3 load replaces with the old Evolve best: their stored ghost was
 * the old best's run, so the caller removes it. Pure: reads the raw save, changes nothing.
 */
export function bestsMergedOnLoad(raw: any): string[] {
  if (!raw || typeof raw !== 'object' || (typeof raw.version === 'number' && raw.version >= 3)) return [];
  const out: string[] = [];
  for (const [id, r] of Object.entries<any>(raw.levels ?? {})) {
    const e = r?.evolveBest;
    if (typeof e === 'number' && e > 0 && (typeof r.best !== 'number' || r.best <= 0 || e < r.best))
      out.push(id);
  }
  return out;
}

const strArr = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);
const numOr = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

/**
 * Validate + repair a parsed save of any version. Never throws; unknown or malformed parts fall
 * back to defaults, each on its own. The result has every block of the current save, the campaign's
 * included, and is stamped SAVE_VERSION (see the note there). The game uses `upgradeSave`.
 */
export function sanitizeSave(raw: unknown): SaveData {
  const base = defaultSave();
  base.version = SAVE_VERSION;
  if (!raw || typeof raw !== 'object') return base;
  const d = migrate(structuredClone(raw));
  base.settings = sanitizeSettings(d.settings);
  base.bindings = sanitizeBindings(d.bindings);
  if (d.levels && typeof d.levels === 'object') {
    for (const id of Object.keys(d.levels)) {
      const r = d.levels[id] ?? {};
      base.levels[id] = {
        best: typeof r.best === 'number' && r.best > 0 ? r.best : null,
        splits: Array.isArray(r.splits) ? r.splits.map((x: unknown) => numOr(x, 0)) : [],
        medal: Math.min(4, Math.max(0, Math.floor(numOr(r.medal, 0)))),
        collectibles: strArr(r.collectibles),
        objectives: strArr(r.objectives),
        completions: Math.max(0, Math.floor(numOr(r.completions, 0))),
        layout: Math.max(1, Math.floor(numOr(r.layout, 1))),
        bestScore: Math.min(1000, Math.max(0, Math.floor(numOr(r.bestScore, 0)))),
        bestCombo: Math.max(0, Math.floor(numOr(r.bestCombo, 0))),
      };
    }
  }
  if (d.achievements && typeof d.achievements === 'object') {
    for (const id of Object.keys(d.achievements)) base.achievements[id] = numOr(d.achievements[id], 0);
  }
  for (const k of Object.keys(base.equipped) as (keyof Equipped)[]) {
    if (typeof d.equipped?.[k] === 'string') base.equipped[k] = d.equipped[k];
  }
  for (const k of Object.keys(base.totals) as (keyof Totals)[])
    base.totals[k] = Math.max(0, numOr(d.totals?.[k], 0));
  base.seenPrompts = strArr(d.seenPrompts);
  Object.assign(base, sanitizeCampaignBlocks(d));
  return base;
}

/** Any parsed save, of any version, as a validated version-4 save. What the game loads and stores. */
export function upgradeSave(raw: unknown): SaveData {
  const data = sanitizeSave(raw);
  data.version = CAMPAIGN_SAVE_VERSION;
  return data;
}

// ----- reading from storage: backup and restore -------------------------------------------------
/** The part of the Web Storage API the save uses (localStorage in the game, a plain map in tests). */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/**
 * Where the loaded save came from: nothing stored ('fresh'), the main key, the rolling backup
 * (the main save was missing or unreadable), or nowhere because storage cannot be read ('unavailable').
 */
export type LoadSource = 'fresh' | 'main' | 'backup' | 'unavailable';

export interface LoadReport {
  data: SaveData;
  source: LoadSource;
  /** False when storage cannot be written; the game then runs without saving. */
  available: boolean;
  /** Courses whose best time this load took from the old Evolve best (their ghosts are stale). */
  mergedBests: string[];
  /** The main save had no campaign blocks but the backup did, so they were taken from the backup. */
  campaignRestored: boolean;
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v);

/** Every build has written at least one of these. An object with none of them is not a save. */
const looksLikeSave = (raw: Record<string, unknown>) =>
  typeof raw.version === 'number' || 'levels' in raw || 'settings' in raw;

/** Parse and validate one stored blob. Null when it is not a save (bad JSON, or not the shape of one). */
function readBlob(text: string | null): { raw: Record<string, unknown>; data: SaveData } | null {
  if (!text) return null;
  try {
    const raw = JSON.parse(text);
    return isRecord(raw) && looksLikeSave(raw) ? { raw, data: upgradeSave(raw) } : null;
  } catch {
    return null;
  }
}

/**
 * Read the save at start-up.
 *
 *  1. The main save reads: use it, then copy it to the backup key, so the backup is always the
 *     last save that was known to load. (One write per start-up, not per save.)
 *  2. The main save is missing or unreadable: an unreadable one is kept under the corrupt key, the
 *     backup is used instead, and the main key is rewritten from it.
 *  3. Neither reads: a new save.
 *
 * One more case protects campaign progress from an old build. A build from before the campaign
 * (an old tab, a rolled-back deploy) rewrites the main save without the campaign blocks. Such a
 * save still reads, so step 1 alone would start the campaign again from nothing. A version-4 build
 * always writes those blocks, so a main save without a `campaign` key can only have come from an
 * old build: when the backup has the blocks, they are taken from it.
 */
export function loadSave(storage: StorageLike): LoadReport {
  const none = (source: LoadSource, available: boolean): LoadReport => ({
    data: defaultSave(),
    source,
    available,
    mergedBests: [],
    campaignRestored: false,
  });
  let text: string | null;
  let backupText: string | null;
  try {
    text = storage.getItem(KEY);
    backupText = storage.getItem(BACKUP_KEY);
  } catch {
    return none('unavailable', false);
  }
  // A store that can be read but not written (full, or locked down) still gives up the save that is
  // in it: the player sees their progress, and the game runs without saving.
  let available = true;
  try {
    storage.setItem(KEY + '.probe', '1');
    storage.removeItem(KEY + '.probe');
  } catch {
    available = false;
  }
  const put = (key: string, value: string) => {
    if (!available) return;
    try {
      storage.setItem(key, value);
    } catch {
      /* a full or refused store must not stop the game loading */
    }
  };

  const main = readBlob(text);
  if (main) {
    const report: LoadReport = {
      data: main.data,
      source: 'main',
      available,
      mergedBests: bestsMergedOnLoad(main.raw),
      campaignRestored: false,
    };
    const backup = 'campaign' in main.raw ? null : readBlob(backupText);
    if (backup && isRecord(backup.raw.campaign)) {
      const { campaign, wallet, owned, loadout } = backup.data;
      Object.assign(report.data, { campaign, wallet, owned, loadout });
      report.campaignRestored = true;
      const merged = JSON.stringify(report.data);
      put(KEY, merged);
      put(BACKUP_KEY, merged);
    } else put(BACKUP_KEY, text!);
    return report;
  }

  if (text) put(CORRUPT_KEY, text); // keep the broken blob for recovery
  const backup = readBlob(backupText);
  if (!backup) return none('fresh', available);
  put(KEY, JSON.stringify(backup.data));
  return {
    data: backup.data,
    source: 'backup',
    available,
    mergedBests: bestsMergedOnLoad(backup.raw),
    campaignRestored: false,
  };
}

// ----- export and import as a text code ---------------------------------------------------------
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

function toBase64Url(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b1 = bytes[i + 1];
    const b2 = bytes[i + 2];
    const n = (bytes[i] << 16) | ((b1 ?? 0) << 8) | (b2 ?? 0);
    out += B64[n >> 18] + B64[(n >> 12) & 63];
    if (b1 !== undefined) out += B64[(n >> 6) & 63];
    if (b2 !== undefined) out += B64[n & 63];
  }
  return out;
}

function fromBase64Url(text: string): Uint8Array | null {
  if (text.length % 4 === 1) return null;
  const out = new Uint8Array(Math.floor((text.length * 3) / 4));
  let n = 0;
  let bits = 0;
  let o = 0;
  for (const ch of text) {
    const v = B64.indexOf(ch);
    if (v < 0) return null;
    n = (n << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[o++] = (n >> bits) & 255;
    }
  }
  return out;
}

/** FNV-1a, 32 bits, as eight hex digits. Catches a code that was cut short or mistyped; it is not a signature. */
function checksum(bytes: Uint8Array): string {
  let h = 0x811c9dc5;
  for (const b of bytes) h = Math.imul(h ^ b, 0x01000193);
  return (h >>> 0).toString(16).padStart(8, '0');
}

/**
 * The whole save as one line of text: "VS<version>.<checksum>.<payload>". The payload is the save's
 * JSON in URL-safe base64; the checksum covers the payload's bytes. Safe to paste into a chat or a
 * note, and to carry to another browser.
 */
export function encodeSaveCode(data: SaveData): string {
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  return `VS${CAMPAIGN_SAVE_VERSION}.${checksum(bytes)}.${toBase64Url(bytes)}`;
}

export type ImportResult =
  | { ok: true; data: SaveData }
  /**
   * format    not a save code at all
   * version   made by a newer version of the game than this one
   * checksum  damaged: cut short, or a character changed
   * data      the code is intact but what it holds is not a save
   */
  | { ok: false; reason: 'format' | 'version' | 'checksum' | 'data' };

/** Read a save code. Pure: nothing is stored or replaced. White space anywhere in the code is ignored. */
export function decodeSaveCode(code: string): ImportResult {
  const m = /^VS(\d{1,3})\.([0-9a-f]{8})\.([A-Za-z0-9_-]+)$/.exec(String(code).replace(/\s+/g, ''));
  if (!m) return { ok: false, reason: 'format' };
  const version = Number(m[1]);
  if (version < 1) return { ok: false, reason: 'format' };
  if (version > CAMPAIGN_SAVE_VERSION) return { ok: false, reason: 'version' };
  const bytes = fromBase64Url(m[3]);
  if (!bytes || checksum(bytes) !== m[2]) return { ok: false, reason: 'checksum' };
  try {
    const raw = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    if (!isRecord(raw) || !('levels' in raw)) return { ok: false, reason: 'data' };
    return { ok: true, data: upgradeSave(raw) };
  } catch {
    return { ok: false, reason: 'data' };
  }
}

// ----- reset --------------------------------------------------------------------------------------
/** 'campaign': the campaign, Credits, purchases and loadout. 'all': those and the Trials' records too. */
export type ResetScope = 'campaign' | 'all';

/**
 * A copy of the save with progress removed. Settings, key bindings and the difficulty setting are
 * kept in both scopes. 'campaign' leaves the Trials alone: course records, medals, achievements,
 * the cosmetics they unlock and the lifetime totals.
 */
export function clearProgress(data: SaveData, scope: ResetScope): SaveData {
  const fresh = defaultSave();
  const out: SaveData = scope === 'all' ? fresh : { ...structuredClone(data), ...defaultCampaignBlocks() };
  out.version = CAMPAIGN_SAVE_VERSION;
  out.settings = structuredClone(data.settings);
  out.bindings = structuredClone(data.bindings);
  out.campaign.difficulty = data.campaign.difficulty;
  return out;
}

/** localStorage, or null where there is none or the browser refuses even to hand it over. */
function browserStorage(): StorageLike | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export class SaveSystem {
  data: SaveData;
  /** False when the browser refuses storage (private mode); the game then runs without saving. */
  available = true;
  /** Courses whose best time this load took from the old Evolve best (their ghosts are stale). */
  mergedBests: string[] = [];
  /** Where this session's save came from; 'backup' means the main save was missing or unreadable. */
  loadedFrom: LoadSource = 'fresh';
  /** The campaign blocks were taken back from the backup at start-up (see loadSave). */
  campaignRestored = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private readonly storage: StorageLike | null;

  /** `storage` defaults to the browser's localStorage; tests pass their own. */
  constructor(storage: StorageLike | null = browserStorage()) {
    this.storage = storage;
    this.data = this.load();
    if (typeof window !== 'undefined') {
      window.addEventListener('pagehide', () => this.flush());
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') this.flush();
      });
    }
  }

  private load(): SaveData {
    if (!this.storage) {
      this.available = false;
      this.loadedFrom = 'unavailable';
      return defaultSave();
    }
    const report = loadSave(this.storage);
    this.available = report.available;
    this.mergedBests = report.mergedBests;
    this.loadedFrom = report.source;
    this.campaignRestored = report.campaignRestored;
    return report.data;
  }

  /** Schedule a write (debounced — never call storage every frame). */
  save() {
    if (!this.available) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), 400);
  }

  flush() {
    if (!this.available || !this.storage) return;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    try {
      this.storage.setItem(KEY, JSON.stringify(this.data));
    } catch {
      this.available = false;
    }
  }

  /**
   * Write now, and make the backup match. For the deliberate replacements (reset, import): after
   * one of those the backup must not be able to bring the replaced save back.
   */
  private commit() {
    this.flush();
    if (!this.available || !this.storage) return;
    try {
      this.storage.setItem(BACKUP_KEY, JSON.stringify(this.data));
    } catch {
      /* the main save was written; a backup that could not be is not worth stopping for */
    }
  }

  /** Current layout version of each course (set by the game at start-up). */
  layouts: Record<string, number> = {};

  record(levelId: string): LevelRecord {
    return (this.data.levels[levelId] ??= emptyRecord(this.layouts[levelId] ?? 1));
  }

  exportJson(): string {
    return JSON.stringify(this.data, null, 2);
  }

  /**
   * Replace the save from an exported JSON file. A file from before the campaign has no campaign
   * blocks to bring: the campaign progress already here is then kept, not erased.
   */
  importJson(text: string): boolean {
    try {
      const parsed = JSON.parse(text);
      if (!parsed || typeof parsed !== 'object' || !('levels' in parsed)) return false;
      const next = upgradeSave(parsed);
      if (!('campaign' in parsed)) {
        const { campaign, wallet, owned, loadout } = this.data;
        Object.assign(next, { campaign, wallet, owned, loadout });
      }
      this.data = next;
      this.commit();
      return true;
    } catch {
      return false;
    }
  }

  /** The current save as a text code (see encodeSaveCode). */
  exportCode(): string {
    return encodeSaveCode(this.data);
  }

  /**
   * Replace the save from a text code. A code that is refused, for whatever reason, leaves the
   * current save exactly as it was, in memory and in storage.
   */
  importCode(code: string): { ok: true } | { ok: false; reason: 'format' | 'version' | 'checksum' | 'data' } {
    const result = decodeSaveCode(code);
    if (!result.ok) return result;
    this.data = result.data;
    this.commit();
    return { ok: true };
  }

  /**
   * Remove progress and keep settings, key bindings and the difficulty setting. 'campaign' removes
   * the campaign, Credits, purchases and loadout; 'all' also removes the Trials' records, medals,
   * achievements and ghosts. Not undoable: the confirmation belongs to the caller.
   */
  resetProgress(scope: ResetScope = 'all') {
    this.data = clearProgress(this.data, scope);
    this.commit();
    if (scope === 'all') void clearGhosts();
  }

  reset(keepSettings = true) {
    this.data = keepSettings ? clearProgress(this.data, 'all') : defaultSave();
    this.commit();
    void clearGhosts();
  }
}

// ----- ghosts (IndexedDB) ---------------------------------------------------------------
const DB = 'velocity-shift';
const STORE = 'ghosts';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveGhost(levelId: string, data: Float32Array): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(data.buffer.slice(0), levelId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    /* ghosts are optional: ignore storage failures */
  }
}

export async function loadGhost(levelId: string): Promise<Float32Array | null> {
  try {
    const db = await openDb();
    const buf = await new Promise<ArrayBuffer | undefined>((resolve, reject) => {
      const req = db.transaction(STORE, 'readonly').objectStore(STORE).get(levelId);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return buf ? new Float32Array(buf) : null;
  } catch {
    return null;
  }
}

export async function deleteGhost(key: string): Promise<void> {
  try {
    const db = await openDb();
    db.transaction(STORE, 'readwrite').objectStore(STORE).delete(key);
    db.close();
  } catch {
    /* ignore */
  }
}

export async function clearGhosts(): Promise<void> {
  try {
    const db = await openDb();
    db.transaction(STORE, 'readwrite').objectStore(STORE).clear();
    db.close();
  } catch {
    /* ignore */
  }
}
