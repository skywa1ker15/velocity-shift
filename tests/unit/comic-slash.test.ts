/** Slash lettering: vocabulary, the governance it shares with the comic director, and where it may sit. */
import { describe, expect, it } from 'vitest';
import { COMIC_TUNING, ComicDirector, type ComicEvent } from '../../src/comic/ComicDirector';
import { coversCentre, letterAngle, placeLetter, SAFE } from '../../src/comic/place';
import {
  allSlashWords,
  FORM_WORDS,
  HIT_WORDS,
  slashPool,
  SWING_WORDS,
  TREATMENT,
} from '../../src/comic/slashWords';
import type { SlashWordRequest } from '../../src/comic/slashWords';

/** A director on a moving clock. */
class Stage {
  readonly d = new ComicDirector(3);
  readonly comics: ComicEvent[] = [];
  tick = 0;
  constructor() {
    this.d.events.on('comic', (e) => this.comics.push(e));
    this.run(1);
  }
  run(seconds: number) {
    const n = Math.round(seconds * 120);
    for (let i = 0; i < n; i++)
      this.d.sample({
        tick: ++this.tick,
        grounded: true,
        speed: 5,
        pos: [0, 0, 0],
        vel: [0, 0, 5],
        wallRunning: false,
        dashing: false,
      });
  }
}
const hit = (strength: 1 | 2 | 3, o: Partial<SlashWordRequest> = {}): SlashWordRequest => ({
  kind: 'hit',
  strength,
  form: strength === 3 ? 'inferno' : 'base',
  mat: 'stone',
  role: 'guardian',
  ...o,
});

describe('slash vocabulary', () => {
  it('words are short capitals, heavy ones exclaim, and every form has its own', () => {
    const all = allSlashWords();
    expect(all.length).toBeGreaterThan(80);
    for (const w of all) {
      expect(w).toMatch(/^[A-Z-]+!?$/);
      expect(w.length).toBeLessThanOrEqual(10);
    }
    for (const w of SWING_WORDS[1]) expect(w.endsWith('!')).toBe(false);
    for (const w of SWING_WORDS[2]) expect(w.endsWith('!')).toBe(true);
    for (const m of Object.values(HIT_WORDS)) {
      expect(new Set(m[1]).size).toBeGreaterThanOrEqual(3);
      for (const w of m[2]) expect(w.endsWith('!')).toBe(true);
    }
    const specials = Object.values(FORM_WORDS).flatMap((f) => f.special);
    expect(new Set(specials).size).toBe(specials.length);
    for (const f of Object.values(FORM_WORDS)) expect(f.special.length).toBeGreaterThanOrEqual(5);
    expect(TREATMENT).toEqual({ 1: 'swish', 2: 'cleave', 3: 'slam' });
  });

  it('the pool follows what the blade did: material, guardian, form', () => {
    expect(slashPool(hit(1, { role: 'prop', mat: 'glass' }))).toEqual(HIT_WORDS.glass[1]);
    expect(slashPool(hit(2, { role: 'guardian', mat: 'stone' }))).toEqual(HIT_WORDS.guardian[2]);
    expect(slashPool({ kind: 'swing', strength: 2, form: 'base' })).toEqual(SWING_WORDS[2]);
    expect(slashPool(hit(3, { form: 'void' }))).toEqual(FORM_WORDS.void.special);
    // an equipped form colours light swings with its own voice
    expect(slashPool({ kind: 'swing', strength: 1, form: 'frost' })).toEqual(
      expect.arrayContaining([...FORM_WORDS.frost.plain]),
    );
  });
});

describe('slash lettering governance', () => {
  it('not every slash is lettered: light ones speak now and then, specials always', () => {
    const s = new Stage();
    let light = 0,
      heavy = 0,
      special = 0;
    for (let i = 0; i < 12; i++) {
      if (s.d.slashWord({ kind: 'swing', strength: 1, form: 'base' })) light++;
      s.run(2.5);
    }
    for (let i = 0; i < 12; i++) {
      if (s.d.slashWord({ kind: 'swing', strength: 2, form: 'base' })) heavy++;
      s.run(2.5);
    }
    for (let i = 0; i < 12; i++) {
      if (s.d.slashWord({ kind: 'swing', strength: 3, form: 'lightning' })) special++;
      s.run(2.5);
    }
    expect(light).toBe(4);
    expect(heavy).toBe(6);
    expect(special).toBe(12);
    // blows are lettered more often than swings through air
    let hits = 0;
    for (let i = 0; i < 12; i++) {
      if (s.d.slashWord(hit(1))) hits++;
      s.run(2.5);
    }
    expect(hits).toBe(8);
  });

  it('size and treatment follow strength, and the same word never comes twice running', () => {
    const s = new Stage();
    const words: string[] = [];
    for (let i = 0; i < 40; i++) {
      const strength = ((i % 3) + 1) as 1 | 2 | 3;
      const l = s.d.slashWord(hit(strength));
      s.run(2.5);
      if (!l) continue;
      expect(l.tier).toBe(strength);
      expect(l.treatment).toBe(TREATMENT[strength]);
      words.push(l.word);
    }
    expect(words.length).toBeGreaterThan(25);
    for (let i = 1; i < words.length; i++) expect(words[i], `word ${i}`).not.toBe(words[i - 1]);
    // heavy blows on one kind of target still vary: no word within the last three
    const t = new Stage();
    const same: string[] = [];
    for (let i = 0; i < 12; i++) {
      same.push(t.d.slashWord(hit(2))!.word);
      t.run(2.5);
    }
    for (let i = 3; i < same.length; i++) expect(same.slice(i - 3, i)).not.toContain(same[i]);
  });

  it('slash words have a cooldown of their own', () => {
    const s = new Stage();
    expect(s.d.slashWord(hit(2))).not.toBeNull();
    s.run(0.2);
    expect(s.d.slashWord(hit(2))).toBeNull();
    s.run(COMIC_TUNING.letterHold[2]);
    expect(s.d.slashWord(hit(2))).not.toBeNull();
  });

  it('a slash word and a callout never stack: equal or smaller waits, bigger replaces', () => {
    const s = new Stage();
    // a heavy slash word takes the stage; a small callout in the same moment is refused
    const l = s.d.slashWord(hit(2))!;
    expect(l).not.toBeNull();
    s.d.broke({ by: 'sword', pos: [0, 0, 0], combo: 1 });
    expect(s.comics).toHaveLength(0);
    // ... and while the word is still up
    s.run(COMIC_TUNING.gap + 0.05);
    s.d.broke({ by: 'sword', pos: [0, 0, 0], combo: 3 });
    expect(s.comics).toHaveLength(0);
    // a bigger callout cuts in and names the word it replaces
    s.d.cascade(6, [0, 0, 0], [0, 1]);
    expect(s.comics).toHaveLength(1);
    expect(s.comics[0].tier).toBe(3);
    expect(s.comics[0].replaces).toBe(l.seq);
    // while that callout is on screen, slash words of its size or smaller wait
    s.run(0.6);
    expect(s.d.slashWord(hit(2))).toBeNull();
    expect(s.d.slashWord(hit(3))).toBeNull();
    // once it has gone the stage is free again
    s.run(COMIC_TUNING.hold[3]);
    const next = s.d.slashWord(hit(3))!;
    expect(next).not.toBeNull();
    expect(next.replaces).toBeUndefined();
    // a special word may replace a small callout that is still up
    s.run(3);
    s.d.landed([0, 0, 0], 17);
    const small = s.comics.at(-1)!;
    expect(small.category).toBe('land');
    expect(small.tier).toBe(2);
    s.run(0.6);
    const big = s.d.slashWord(hit(3))!;
    expect(big.replaces).toBe(small.seq);
    // slash words and callouts share one sequence
    expect(big.seq).toBeGreaterThan(small.seq);
  });

  it('slash words and callouts share the word memory', () => {
    const s = new Stage();
    // the director has just said SLASH! as a callout; a heavy guardian hit may not say it again at once
    for (let i = 0; i < 6; i++) {
      s.d.broke({ by: 'sword', pos: [0, 0, 0], combo: 3 + i });
      s.run(8);
    }
    const said = s.comics.map((c) => c.word);
    expect(said.length).toBeGreaterThan(1);
    const l = s.d.slashWord(hit(2))!;
    expect(said.slice(-2)).not.toContain(l.word);
  });

  it('before the run starts the clock stands still and only the cadence applies', () => {
    const d = new ComicDirector(1);
    expect(d.slashWord(hit(2))).not.toBeNull();
    expect(d.slashWord(hit(2))).not.toBeNull();
    expect(d.slashWord({ kind: 'swing', strength: 1, form: 'base' })).not.toBeNull();
    expect(d.slashWord({ kind: 'swing', strength: 1, form: 'base' })).toBeNull();
  });

  it('is deterministic for a seed', () => {
    const run = () => {
      const s = new Stage();
      const out: string[] = [];
      for (let i = 0; i < 20; i++) {
        out.push(s.d.slashWord(hit(((i % 3) + 1) as 1 | 2 | 3))?.word ?? '-');
        s.run(1.1);
      }
      return out;
    };
    expect(run()).toEqual(run());
  });
});

describe('where lettering may sit', () => {
  const VIEWS: [number, number][] = [
    [1280, 720],
    [1920, 1080],
    [2560, 1080],
    [1024, 768],
  ];
  // word boxes from a small light word to a special with its burst
  const BOXES: [number, number][] = [
    [50, 16],
    [110, 30],
    [170, 60],
    [250, 125],
  ];

  it('never covers the crosshair, the HUD rows, the hands or the HUD column, wherever the blow was', () => {
    const out: [number, number] = [0, 0];
    for (const [w, h] of VIEWS)
      for (const [bw, bh] of BOXES) {
        // (the layer holds a word to a share of the view's width, so boxes scale with the smaller side)
        const k = Math.min(w / 1280, h / 720);
        const hw = bw * k,
          hh = bh * k;
        for (let ix = 0; ix <= 12; ix++)
          for (let iy = 0; iy <= 12; iy++)
            for (const lean of [-1, 1]) {
              const ok = placeLetter((ix / 12) * w, (iy / 12) * h, hw, hh, w, h, lean, out);
              const [x, y] = out;
              const at = `view ${w}x${h} box ${bw}x${bh} from ${ix},${iy}`;
              expect(ok, at).toBe(true);
              expect(coversCentre(x, y, hw, hh, w, h), at).toBe(false);
              expect(y - hh, at).toBeGreaterThanOrEqual(h * SAFE.top - 0.5);
              expect(y + hh, at).toBeLessThanOrEqual(h * SAFE.bottom + 0.5);
              expect(x - hw, at).toBeGreaterThanOrEqual(0);
              expect(x + hw, at).toBeLessThanOrEqual(w);
              if (y - hh < h * SAFE.rightColTo)
                expect(x + hw, at).toBeLessThanOrEqual(w * (1 - SAFE.rightCol) + 0.5);
            }
      }
  });

  it('a word already clear stays where the blow was', () => {
    const out: [number, number] = [0, 0];
    expect(placeLetter(300, 400, 60, 20, 1280, 720, 1, out)).toBe(true);
    expect(out).toEqual([300, 400]);
  });

  it('dead centre, it steps to the side it leans to', () => {
    const out: [number, number] = [0, 0];
    placeLetter(640, 360, 300, 20, 1280, 720, 1, out);
    const up = out[1];
    expect(coversCentre(out[0], out[1], 300, 20, 1280, 720)).toBe(false);
    placeLetter(640, 360, 60, 150, 1280, 720, 1, out);
    expect(out[0]).toBeGreaterThan(640);
    placeLetter(640, 360, 60, 150, 1280, 720, -1, out);
    expect(out[0]).toBeLessThan(640);
    expect(up).not.toBe(360);
  });

  it('reports a word too big for the view, so the layer can shrink it', () => {
    const out: [number, number] = [0, 0];
    expect(placeLetter(640, 360, 420, 260, 1280, 720, 1, out)).toBe(false);
    expect(placeLetter(640, 360, 420 * 0.5, 260 * 0.5, 1280, 720, 1, out)).toBe(true);
  });

  it('lettering lies along the cut but still reads left to right, and big words lean less', () => {
    // a cut to the right and a cut to the left lay the same baseline
    expect(letterAngle(0)).toBeCloseTo(0, 6);
    expect(letterAngle(Math.PI)).toBeCloseTo(0, 6);
    // rising to the right: the word tilts up (CSS rotates clockwise for positive angles)
    expect(letterAngle(0.3)).toBeCloseTo(-17.19, 1);
    expect(letterAngle(0.3 + Math.PI)).toBeCloseTo(-17.19, 1);
    expect(letterAngle(-0.3)).toBeCloseTo(17.19, 1);
    // a steep cut leans the word without standing it on end
    expect(Math.abs(letterAngle(1.5))).toBeLessThanOrEqual(30);
    expect(Math.abs(letterAngle(1.5, 14))).toBeLessThanOrEqual(14);
  });
});
