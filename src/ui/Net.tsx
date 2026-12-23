/** The small online pieces on other screens: the streak, a run's place, the backup, what is sent. */
import { useEffect, useState, type KeyboardEvent } from 'react';
import { dayKey } from '../endless/EndlessRun';
import { online } from '../online/online';
import type { FoundSave } from '../online/client';
import { streakOn, streakText } from '../online/streak';
import { keepStorage, useNet } from '../online/watch';
import { decodeSaveCode, type SaveData } from '../save/SaveSystem';
import { Btn, useGame } from './App';

const metres = (n: number) => n.toLocaleString('en-GB') + ' m';

/** On the menu, beside the daily run: " · 4-day streak". Nothing under two. */
export function StreakNote() {
  const days = streakOn(useGame().save.data.streak, dayKey());
  return days > 1 ? <span data-streak={days}> · {days}-day streak</span> : null;
}

/** On the end screen: the streak, and the run's place. Its line is there from the start, so nothing moves. */
export function NetLine({ daily }: { daily: boolean }) {
  const game = useGame();
  const place = useNet((s) => s.place);
  const days = daily ? streakOn(game.save.data.streak, dayKey()) : 0;
  if (!online.on && !days) return null;
  return (
    <p className="vs net-line" data-endless="net" aria-live="polite">
      {days > 0 && <span>Daily streak: {streakText(days)}</span>}
      {place && <b>{place}</b>}
    </p>
  );
}

/** About: what leaves the browser, and why. */
export function WhatIsSent() {
  return (
    <div data-about="online">
      <p>
        <strong>What leaderboards send</strong>
        <br />
        Each finished endless run: its distance, style, time, falls and doors, under a made-up runner name and
        a random number kept in this browser.
      </p>
      <p>
        <strong>What play statistics send</strong>
        <br />
        That a visit, a run or a first fall happened, how far a run got and what ended it, whether you played
        again or shared, errors, the hour, the kind of device, and the country if the network says it. They
        show what to improve. A random number ties one visit together, and all of it is deleted after 90 days.
        Switch them off in Settings, Data.
      </p>
      <p>
        <strong>What is never kept</strong>
        <br />
        Your name or your network address. To stop floods of requests, a scrambled form of the address that
        changes every day is kept for a day or two. No cookies and no advertising.
      </p>
    </div>
  );
}

export const StatsNote = () => (
  <>
    {online.untracked
      ? 'Your browser asks sites not to track you, so none are sent'
      : 'How runs go, with no name or address. About says exactly what'}
  </>
);

// ----- backup ------------------------------------------------------------------------------------------
type Note = { kind: 'ok' | 'fail'; text: string } | null;
const NO_ANSWER = 'The backup service did not answer. Nothing was changed. Try again later.';

const keepTyping = (e: KeyboardEvent<HTMLElement>) => {
  if (e.key !== 'Escape' && e.key !== 'Tab') e.stopPropagation();
};
const when = (ms: number) =>
  new Date(ms).toLocaleString('en-GB', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

/** Settings, Data: an online copy of the save under a recovery code, and bringing one back. */
export function OnlineBackup() {
  const game = useGame();
  const [note, setNote] = useState<Note>(null);
  const [busy, setBusy] = useState(false);
  const [entry, setEntry] = useState('');
  const [found, setFound] = useState<{ typed: string; up: FoundSave; data: SaveData } | null>(null);
  const [ending, setEnding] = useState(false);
  const backup = online.backup;

  /** One thing at a time; the buttons rest meanwhile. */
  const doing = (f: () => Promise<Note>) => {
    setBusy(true);
    setNote(null);
    void f().then((n) => {
      setBusy(false);
      setNote(n);
    });
  };
  // the copy is brought up to date while its owner looks at it
  useEffect(() => {
    if (online.backup) void online.keepBackup(game.save.exportCode(), 60_000).then(() => setBusy(false));
  }, [game]);

  const start = () =>
    doing(async () => {
      keepStorage(true);
      const r = await online.startBackup(game.save.exportCode());
      if (r === 'ok')
        return {
          kind: 'ok',
          text: 'Backed up. Write the recovery code down: nobody can look it up for you.',
        };
      return { kind: 'fail', text: r === 'full' ? 'There is no room for new backups right now.' : NO_ANSWER };
    });
  const stop = () =>
    doing(async () => {
      setEnding(false);
      return (await online.endBackup())
        ? { kind: 'ok', text: 'The online copy is deleted. Your progress here is untouched.' }
        : { kind: 'fail', text: NO_ANSWER };
    });
  const find = () =>
    doing(async () => {
      const up = await online.findBackup(entry);
      if (up === 'none')
        return { kind: 'fail', text: 'There is no backup under that code. Check it and try again.' };
      if (up === 'busy') return { kind: 'fail', text: 'Too many tries. Wait ten minutes, then try again.' };
      if (!up) return { kind: 'fail', text: NO_ANSWER };
      const r = decodeSaveCode(up.save);
      if (!r.ok)
        return {
          kind: 'fail',
          text:
            r.reason === 'version'
              ? 'That backup comes from a newer version of the game. Reload this page and try again.'
              : 'That backup is damaged. Nothing was changed.',
        };
      setFound({ typed: entry, up, data: r.data });
      return null;
    });
  const replace = () => {
    if (!found) return;
    const r = game.save.importCode(found.up.save);
    setFound(null);
    if (!r.ok) return setNote({ kind: 'fail', text: 'That backup is damaged. Nothing was changed.' });
    online.adoptBackup(found.typed, found.up);
    game.input.bindings = game.save.data.bindings;
    game.updateSettings({});
    setEntry('');
    setNote({
      kind: 'ok',
      text: 'Your progress is back. This browser keeps the backup up to date from now on.',
    });
  };

  return (
    <>
      <div className="set-row set-block cset-code" data-net="backup">
        <span>
          Online backup
          <small>
            A copy of your progress under a recovery code, updated as you play and kept for a year
          </small>
        </span>
        <div className="cset-code-ctl">
          {!backup ? (
            <Btn disabled={busy} onClick={start} data-action="backup-start">
              Back up online
            </Btn>
          ) : (
            <>
              <code className="net-code" data-net="code">
                {backup.code}
              </code>
              {!ending ? (
                <Btn disabled={busy} onClick={() => setEnding(true)} data-action="backup-stop">
                  Delete copy…
                </Btn>
              ) : (
                <span className="cset-confirm">
                  <span>Delete the online copy?</span>
                  <Btn className="danger" onClick={stop} data-action="backup-stop-confirm">
                    Yes, delete
                  </Btn>
                  <Btn data-cancel onClick={() => setEnding(false)}>
                    Cancel
                  </Btn>
                </span>
              )}
              {backup.changed ? (
                <span className="net-warn">
                  Another device has saved to this backup since, so this one stopped. Bring it back below, or{' '}
                  <Btn
                    onClick={() => {
                      online.forgetBackup();
                      setNote({
                        kind: 'ok',
                        text: 'This browser has let go of that backup. It is still online.',
                      });
                    }}
                  >
                    leave it
                  </Btn>
                </span>
              ) : (
                <small>Last saved {when(backup.at)}</small>
              )}
            </>
          )}
        </div>
      </div>
      <div className="set-row set-block cset-code" data-net="restore">
        <span>
          Bring back a backup
          <small>Shows you what would be replaced before anything changes</small>
        </span>
        <div className="cset-code-ctl">
          <input
            className="net-entry"
            value={entry}
            spellCheck={false}
            autoComplete="off"
            maxLength={20}
            placeholder="ABCD-1234-EFGH"
            aria-label="Recovery code"
            onKeyDown={keepTyping}
            onChange={(e) => {
              setEntry(e.target.value);
              setFound(null);
            }}
          />
          <Btn disabled={busy || !entry.trim()} onClick={find} data-action="backup-find">
            Find
          </Btn>
          {found && (
            <div className="net-compare" data-net="compare">
              <table>
                <thead>
                  <tr>
                    <th />
                    <th>This browser</th>
                    <th>Backup of {when(found.up.at)}</th>
                  </tr>
                </thead>
                <tbody>
                  {compare(game.save.data, found.data).map(([what, here, there]) => (
                    <tr key={what}>
                      <th>{what}</th>
                      <td>{here}</td>
                      <td>{there}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <span className="cset-confirm">
                <span>Replace the progress and settings in this browser?</span>
                <Btn className="danger" onClick={replace} data-action="backup-replace">
                  Yes, replace
                </Btn>
                <Btn data-cancel onClick={() => setFound(null)}>
                  Cancel
                </Btn>
              </span>
            </div>
          )}
        </div>
      </div>
      {note && (
        <p className={'cset-note ' + note.kind} role="status" data-net="note">
          {note.text}
        </p>
      )}
    </>
  );
}

function compare(here: SaveData, there: SaveData): [string, string, string][] {
  const row = (what: string, f: (s: SaveData) => string): [string, string, string] => [
    what,
    f(here),
    f(there),
  ];
  return [
    row('Best endless run', (s) => metres(s.endless.best)),
    row('Endless runs', (s) => String(s.endless.runs)),
    row('Achievements', (s) => String(Object.keys(s.achievements).length)),
    row('Courses finished', (s) => String(Object.values(s.levels).filter((l) => l.completions > 0).length)),
  ];
}
