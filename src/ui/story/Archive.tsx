/**
 * The Archive (docs/campaign/01): what the story has shown so far, reached from the campaign menu.
 *
 *   Pages       every story page, by level: found ones in full, missing ones as blank cards that
 *               name the level holding them
 *   Sequences   the chapter's panel sequences: seen ones can be replayed, unseen ones are blanks
 *   Story so far a few lines per completed chapter
 *
 * It reads the player's save (or the sample being previewed) and changes nothing, except that
 * replaying a sequence plays it again.
 */
import { useMemo } from 'react';
import { useUi } from '../../app/store';
import type { ChapterId } from '../../campaign/contract';
import { CHAPTERS, campaignLevel, chapterMeta } from '../../campaign/levels';
import { chapterProgress } from '../../campaign/progress';
import { chapterStory, cinematicsOf, hasSeen, type Cinematic, type StoryPage } from '../../campaign/story';
import { useGame } from '../App';
import { campaignData } from '../campaign/connect';
import { levelCode } from '../campaign/parts';
import { closeStory, story } from './flow';
import { useStoryKeys } from './PanelPlayer';

const KIND: Record<StoryPage['kind'], string> = {
  postbox: 'Postbox note',
  ledger: 'Ledger page',
  notice: 'Notice',
  tag: 'Maintenance tag',
  log: 'Log entry',
  mural: 'Mural',
  card: 'Catalogue card',
  letter: 'Letter',
};

const SEQ_KIND: Record<Cinematic['kind'], string> = {
  opening: 'Opening',
  boss: 'Introduction',
  ending: 'Ending',
  assembly: 'Assembly',
};

export function Archive({ chapter }: { chapter: ChapterId }) {
  const game = useGame();
  useUi((s) => s.saveRev);
  const save = campaignData(game);
  const st = chapterStory(chapter);
  const prog = chapterProgress(save, chapter);
  const found = (p: StoryPage) => !!save.campaign.levels[p.level]?.pages.includes(p.id);
  const byLevel = useMemo(() => {
    const m = new Map<string, StoryPage[]>();
    for (const p of st?.pages ?? []) m.set(p.level, [...(m.get(p.level) ?? []), p]);
    return [...m.entries()];
  }, [st]);
  const pagesFound = (st?.pages ?? []).filter(found).length;
  const seqs = cinematicsOf(chapter);

  const pick = (c: ChapterId) => story.getState().set({ kind: 'archive', chapter: c });
  const replay = (c: Cinematic) => {
    const back = () => story.getState().set({ kind: 'archive', chapter });
    if (c.kind === 'assembly')
      story.getState().set({ kind: 'assembly', chapter: c.chapter, replay: true, then: back });
    else story.getState().set({ kind: 'cinematic', id: c.id, replay: true, then: back });
  };

  useStoryKeys((e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      closeStory();
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      const n = chapter + (e.key === 'ArrowRight' ? 1 : -1);
      if (n >= 1 && n <= 6 && chapterStory(n as ChapterId)) pick(n as ChapterId);
    } else if (e.key === 'Tab' || e.key === 'Enter' || e.key === ' ') {
      // let focus move and buttons work as usual
      return;
    }
  });

  return (
    <div className="arc" role="dialog" aria-label="Archive" data-chapter={chapter}>
      <header className="arc-head">
        <button className="btn arc-back" onClick={closeStory}>
          ← Back <kbd>Esc</kbd>
        </button>
        <div>
          <span className="pp-kicker">Campaign · the story so far</span>
          <h2>Archive</h2>
        </div>
        <nav className="arc-tabs" aria-label="Chapters">
          {CHAPTERS.map((c) => {
            const has = !!chapterStory(c.id);
            return (
              <button
                key={c.id}
                className={'arc-tab' + (c.id === chapter ? ' on' : '')}
                disabled={!has}
                onClick={() => pick(c.id)}
                aria-pressed={c.id === chapter}
                title={has ? c.name : 'Not yet written'}
              >
                <b>{String(c.id).padStart(2, '0')}</b>
                <span>{has ? c.name : 'Later'}</span>
              </button>
            );
          })}
        </nav>
      </header>

      <div className="arc-body">
        <section className="arc-side">
          <h3 className="arc-h">
            Chapter {chapter} · {chapterMeta(chapter).name}
          </h3>
          <div className="arc-sofar" data-complete={prog.complete}>
            <h4>Story so far</h4>
            {prog.complete && st ? (
              st.sofar.map((t, i) => <p key={i}>{t}</p>)
            ) : (
              <p className="arc-dim">
                Finish the chapter to read its story so far. {prog.levelsDone} of {prog.levelsTotal} levels
                done.
              </p>
            )}
          </div>
          <h4 className="arc-h4">Sequences</h4>
          <ul className="arc-seqs">
            {seqs.map((c) => {
              const seen = hasSeen(save, c.id);
              const lvl = c.level ? campaignLevel(c.level) : undefined;
              return (
                <li key={c.id} className={seen ? 'seen' : 'unseen'} data-seq={c.id}>
                  <span className="arc-seq-kind">
                    {SEQ_KIND[c.kind]}
                    {lvl ? ` · ${levelCode(lvl.id)}` : ''}
                  </span>
                  <b>{seen ? c.title : 'Not seen yet'}</b>
                  {seen ? (
                    <button className="btn arc-replay" onClick={() => replay(c)}>
                      Replay
                    </button>
                  ) : (
                    <span className="arc-dim">
                      {c.kind === 'assembly'
                        ? 'Plays when all five shards are held'
                        : lvl
                          ? `Plays in ${levelCode(lvl.id)} ${lvl.name}`
                          : 'Plays later'}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </section>

        <section className="arc-pages" aria-label="Pages">
          <h3 className="arc-h">
            Pages <span className="mono-num">{pagesFound}</span>
            <span className="arc-dim">/{st?.pages.length ?? 0}</span>
          </h3>
          {byLevel.map(([level, pages]) => {
            const meta = campaignLevel(level);
            return (
              <div className="arc-level" key={level} data-level={level}>
                <h4>
                  <span className="arc-code">{levelCode(level)}</span> {meta?.name}
                </h4>
                <div className="arc-cards">
                  {pages.map((p) =>
                    found(p) ? (
                      <article
                        key={p.id}
                        className={`arc-card k-${p.kind}`}
                        data-page={p.id}
                        data-found="true"
                      >
                        <span className="arc-kind">{KIND[p.kind]}</span>
                        <h5>{p.title}</h5>
                        <p>{p.text}</p>
                      </article>
                    ) : (
                      <article key={p.id} className="arc-card missing" data-page={p.id} data-found="false">
                        <span className="arc-kind">Missing page</span>
                        <p>
                          Still somewhere in {levelCode(level)} {meta?.name}.
                        </p>
                      </article>
                    ),
                  )}
                </div>
              </div>
            );
          })}
        </section>
      </div>
    </div>
  );
}
