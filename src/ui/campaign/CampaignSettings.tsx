/**
 * The campaign's additions to Settings (docs/campaign/08 §4):
 *   DifficultyRows   Story, Standard or Hard, each with one line on what it changes
 *   ProgressTools    export the whole save as a text code and import one; remove progress behind a
 *                    typed confirmation (the campaign only, or everything)
 *
 * Settings.tsx places them; everything that touches the save goes through connect.ts.
 */
import { useRef, useState, type KeyboardEvent } from 'react';
import { useUi } from '../../app/store';
import type { Difficulty } from '../../campaign/contract';
import type { ResetScope } from '../../save/SaveSystem';
import { Btn, useGame } from '../App';
import './campaign.css';
import {
  campaignAvailable,
  campaignData,
  exportProgressCode,
  importProgressCode,
  resetProgress,
  setCampaignDifficulty,
  type ImportOutcome,
} from './connect';

// What the setting changes is document 07's: it "scales enemy damage and tells", and ranks are
// recorded on Standard and Hard.
const DIFFICULTIES: { id: Difficulty; name: string; line: string }[] = [
  {
    id: 'story',
    name: 'Story',
    line: 'Enemies hit softer and show their attacks for longer. Ranks are shown, not recorded.',
  },
  { id: 'standard', name: 'Standard', line: 'The campaign as designed. Ranks are recorded.' },
  {
    id: 'hard',
    name: 'Hard',
    line: 'Enemies hit harder and show their attacks for less time. Ranks are recorded.',
  },
];

/** The difficulty setting. Shown only when the campaign is available. */
export function DifficultyRows() {
  const game = useGame();
  useUi((s) => s.saveRev);
  if (!campaignAvailable()) return null;
  const current = campaignData(game).campaign.difficulty;
  return (
    <div className="set-row set-block cset-diff" role="radiogroup" aria-label="Campaign difficulty">
      <span>
        Campaign difficulty
        <small>Applies to campaign levels from the next one you start. The Trials are not affected.</small>
      </span>
      <div className="cset-diff-opts">
        {DIFFICULTIES.map((d) => (
          <Btn
            key={d.id}
            role="radio"
            aria-checked={current === d.id}
            className={'cset-diff-opt' + (current === d.id ? ' on' : '')}
            data-difficulty={d.id}
            onClick={() => setCampaignDifficulty(game, d.id)}
          >
            <strong>{d.name}</strong>
            <span>{d.line}</span>
          </Btn>
        ))}
      </div>
    </div>
  );
}

const IMPORT_FAIL: Record<Exclude<ImportOutcome, { ok: true }>['reason'], string> = {
  format: 'That is not a progress code. A code starts with “VS”, then a number. Nothing was changed.',
  version: 'That code comes from a newer version of the game than this one. Nothing was changed.',
  checksum:
    'That code is damaged: part of it is missing or a character has changed. Copy the whole code again. Nothing was changed.',
  data: 'That code is intact, but what it holds is not a save. Nothing was changed.',
};

type Note = { kind: 'ok' | 'fail'; text: string } | null;

/** In a text box, keys are text: only Escape (back) and Tab are left to the menu's own key handling. */
const keepTyping = (e: KeyboardEvent<HTMLElement>) => {
  if (e.key !== 'Escape' && e.key !== 'Tab') e.stopPropagation();
};

/**
 * The Data tab's progress tools: export as a code, import from a code, and reset. One message line
 * under them says what the last action did.
 */
export function ProgressTools() {
  useUi((s) => s.saveRev);
  const [note, setNote] = useState<Note>(null);
  // with the campaign hidden, the Data tab is exactly what it was: the old two-step reset
  if (!campaignAvailable()) return <CourseReset />;
  return (
    <>
      <ProgressCode setNote={setNote} />
      <ProgressReset setNote={setNote} />
      {note && (
        <p className={'cset-note ' + note.kind} role="status" data-note={note.kind}>
          {note.text}
        </p>
      )}
    </>
  );
}

/** The Data tab's reset as it was before the campaign: two clicks, everything but settings. */
function CourseReset() {
  const game = useGame();
  const [confirm, setConfirm] = useState(false);
  const [done, setDone] = useState(false);
  return (
    <>
      <label className="set-row">
        <span>
          Reset progress
          <small>Deletes records, medals, shards and achievements</small>
        </span>
        <div className="set-ctl">
          {!confirm ? (
            <Btn className="danger" onClick={() => setConfirm(true)} data-action="reset-all">
              Reset progress…
            </Btn>
          ) : (
            <>
              <Btn
                className="danger"
                data-action="reset-confirm"
                onClick={() => {
                  resetProgress(game, 'all'); // what save.reset(true) did: settings and bindings kept
                  setConfirm(false);
                  setDone(true);
                }}
              >
                Yes, delete everything
              </Btn>
              <Btn onClick={() => setConfirm(false)}>Cancel</Btn>
            </>
          )}
        </div>
      </label>
      {done && <p className="fine">Progress reset.</p>}
    </>
  );
}

/** Export the save as a code, and import one. */
function ProgressCode({ setNote }: { setNote: (n: Note) => void }) {
  const game = useGame();
  const [code, setCode] = useState('');
  const [entry, setEntry] = useState('');
  const [confirm, setConfirm] = useState(false);
  const out = useRef<HTMLTextAreaElement>(null);

  const doExport = async () => {
    const text = exportProgressCode(game);
    setCode(text);
    let copied = false;
    try {
      await navigator.clipboard.writeText(text);
      copied = true;
    } catch {
      // no clipboard permission: the code is in the box to copy by hand
    }
    setNote({
      kind: 'ok',
      text: copied
        ? 'Progress code copied to the clipboard. Keep it somewhere safe; paste it under Import on another browser.'
        : 'Progress code ready. Select it in the box and copy it; paste it under Import on another browser.',
    });
    requestAnimationFrame(() => out.current?.select());
  };

  const doImport = () => {
    const r = importProgressCode(game, entry);
    setConfirm(false);
    if (r.ok) {
      setEntry('');
      setCode('');
      setNote({ kind: 'ok', text: 'Progress imported. This browser now holds the save from that code.' });
    } else setNote({ kind: 'fail', text: IMPORT_FAIL[r.reason] });
  };

  return (
    <>
      <div className="set-row set-block cset-code">
        <span>
          Export progress as a code
          <small>The whole save as one line of text, to move progress between browsers</small>
        </span>
        <div className="cset-code-ctl">
          <Btn onClick={() => void doExport()} data-action="export-code">
            Export code
          </Btn>
          {code && (
            <textarea
              ref={out}
              className="cset-code-box"
              readOnly
              value={code}
              rows={3}
              aria-label="Your progress code"
              onKeyDown={keepTyping}
              onFocus={(e) => e.currentTarget.select()}
            />
          )}
        </div>
      </div>
      <div className="set-row set-block cset-code">
        <span>
          Import progress from a code
          <small>Replaces all progress in this browser with the save in the code</small>
        </span>
        <div className="cset-code-ctl">
          <textarea
            className="cset-code-box"
            value={entry}
            rows={3}
            spellCheck={false}
            placeholder="Paste a progress code here"
            aria-label="Progress code to import"
            // the menu's W/S and arrow-key focus movement must not eat what is typed here
            onKeyDown={keepTyping}
            onChange={(e) => {
              setEntry(e.target.value);
              setConfirm(false);
            }}
          />
          {!confirm ? (
            <Btn disabled={!entry.trim()} onClick={() => setConfirm(true)} data-action="import-code">
              Import code…
            </Btn>
          ) : (
            <span className="cset-confirm">
              <span>Replace the progress in this browser?</span>
              <Btn className="danger" onClick={doImport} data-action="import-confirm">
                Yes, replace
              </Btn>
              <Btn onClick={() => setConfirm(false)}>Cancel</Btn>
            </span>
          )}
        </div>
      </div>
    </>
  );
}

const RESET_WORD = 'RESET';

/** Remove progress, behind a typed confirmation. */
function ProgressReset({ setNote }: { setNote: (n: Note) => void }) {
  const game = useGame();
  useUi((s) => s.saveRev);
  const [scope, setScope] = useState<ResetScope | null>(null);
  const [typed, setTyped] = useState('');
  const match = typed.trim().toUpperCase() === RESET_WORD;

  const begin = (s: ResetScope) => {
    setScope(s);
    setTyped('');
    setNote(null);
  };
  const cancel = () => {
    setScope(null);
    setTyped('');
  };
  const go = () => {
    if (!scope || !match) return;
    resetProgress(game, scope);
    setNote({
      kind: 'ok',
      text:
        scope === 'campaign'
          ? 'Campaign progress reset. The Trials, settings and key bindings were kept.'
          : 'All progress reset. Settings and key bindings were kept.',
    });
    cancel();
  };

  return (
    <>
      <div className="set-row set-block cset-reset">
        <span>
          Reset progress
          <small>
            Campaign only: levels, shards, weapons, Credits and purchases. Everything: those, and the Trials’
            records, medals and achievements. Settings are kept either way.
          </small>
        </span>
        <div className="cset-reset-ctl">
          {scope === null ? (
            <>
              <Btn className="danger" onClick={() => begin('campaign')} data-action="reset-campaign">
                Reset campaign only…
              </Btn>
              <Btn className="danger" onClick={() => begin('all')} data-action="reset-all">
                Reset everything…
              </Btn>
            </>
          ) : (
            <span className="cset-confirm typed">
              <span>
                {scope === 'campaign'
                  ? 'This deletes all campaign progress and Credits. It cannot be undone.'
                  : 'This deletes all progress in this browser. It cannot be undone.'}{' '}
                Type <b>{RESET_WORD}</b> to confirm.
              </span>
              <input
                type="text"
                className="cset-typed"
                value={typed}
                autoFocus
                spellCheck={false}
                autoComplete="off"
                aria-label={`Type ${RESET_WORD} to confirm`}
                placeholder={RESET_WORD}
                onChange={(e) => setTyped(e.target.value)}
                onKeyDown={(e) => {
                  keepTyping(e);
                  if (e.key === 'Enter') go();
                }}
              />
              <Btn className="danger" disabled={!match} onClick={go} data-action="reset-confirm">
                {scope === 'campaign' ? 'Delete campaign progress' : 'Delete everything'}
              </Btn>
              <Btn onClick={cancel} data-action="reset-cancel">
                Cancel
              </Btn>
            </span>
          )}
        </div>
      </div>
    </>
  );
}
