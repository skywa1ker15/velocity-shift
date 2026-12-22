/**
 * Settings, Data tab: the whole save as a text code (export, import) and the progress reset. One
 * message line under them says what the last action did.
 */
import { useRef, useState, type KeyboardEvent } from 'react';
import type { Game } from '../app/Game';
import type { ImportResult } from '../save/SaveSystem';
import { Btn, useGame } from './App';

const IMPORT_FAIL: Record<Extract<ImportResult, { ok: false }>['reason'], string> = {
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

/** The save was replaced: apply its settings and bindings, and have the menus read it again. */
function afterReplace(game: Game) {
  game.input.bindings = game.save.data.bindings;
  game.updateSettings({});
}

/** The Data tab's progress tools. */
export function ProgressTools() {
  const [note, setNote] = useState<Note>(null);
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

/** Two clicks; settings and key bindings are kept. */
function ProgressReset({ setNote }: { setNote: (n: Note) => void }) {
  const game = useGame();
  const [confirm, setConfirm] = useState(false);
  return (
    <>
      <label className="set-row">
        <span>
          Reset progress
          <small>Deletes records, medals, shards, achievements and the best endless run</small>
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
                  game.save.reset(true);
                  afterReplace(game);
                  setConfirm(false);
                  setNote({ kind: 'ok', text: 'Progress reset. Settings and key bindings were kept.' });
                }}
              >
                Yes, delete everything
              </Btn>
              <Btn data-cancel onClick={() => setConfirm(false)}>
                Cancel
              </Btn>
            </>
          )}
        </div>
      </label>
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
    const text = game.save.exportCode();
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
    const r = game.save.importCode(entry);
    setConfirm(false);
    if (r.ok) {
      afterReplace(game);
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
              <Btn data-cancel onClick={() => setConfirm(false)}>
                Cancel
              </Btn>
            </span>
          )}
        </div>
      </div>
    </>
  );
}
