/** The gamepad half of the Controls screen: which button does what, and choosing another. */
import { useEffect, useState } from 'react';
import { useUi } from '../app/store';
import { actionLabels } from '../input/bindings';
import { defaultPadBindings, PAD, padActionOrder, padLabel, rebindPad, type PadAction } from '../input/pad';
import { Btn, useGame } from './App';
import { PadKey } from './keys';

export function PadControls({ onCapture }: { onCapture: (on: boolean) => void }) {
  const game = useGame();
  const pad = useUi((s) => s.pad);
  useUi((s) => s.saveRev);
  const [capturing, setCapturing] = useState<{ action: PadAction; slot: number } | null>(null);
  const [warning, setWarning] = useState('');
  const b = game.save.data.padBindings;
  const start = padLabel(PAD.start, pad.style);

  useEffect(() => () => game.pad.cancelCapture(), [game]);
  useEffect(() => onCapture(!!capturing), [capturing, onCapture]);

  const choose = async (action: PadAction, slot: number) => {
    setWarning('');
    // (this ends any choice already waiting, so mark this one after it)
    const next = game.pad.captureNext();
    setCapturing({ action, slot });
    const button = await next;
    setCapturing((c) => (c?.action === action && c.slot === slot ? null : c));
    if (button === null) return;
    const r = rebindPad(game.save.data.padBindings, action, slot, button);
    game.setPadBindings(r.next);
    if (r.taken.length) {
      const bare = r.taken.filter((a) => !r.next[a].length);
      setWarning(
        `${padLabel(button, pad.style)} was removed from: ${r.taken.map((a) => actionLabels[a]).join(', ')}.` +
          (bare.length ? ` No button left for: ${bare.map((a) => actionLabels[a]).join(', ')}.` : ''),
      );
    }
  };

  return (
    <>
      {pad.odd && (
        <p className="fine warn">
          This gamepad does not use the standard layout. Its buttons may not match the names here: choose each
          one again if they are wrong.
        </p>
      )}
      <div className="binds">
        {padActionOrder.map((a) => (
          <div className="bind-row" key={a}>
            <span>{actionLabels[a]}</span>
            {[0, 1].map((slot) => {
              const active = capturing?.action === a && capturing.slot === slot;
              return (
                <Btn
                  key={slot}
                  className={'key' + (active ? ' capturing' : '')}
                  data-bind={`${a}-${slot}`}
                  onClick={() => void choose(a, slot)}
                >
                  {active ? 'Press a button…' : <PadKey button={b[a][slot]} style={pad.style} />}
                </Btn>
              );
            })}
          </div>
        ))}
        {(
          [
            ['Move', 'Left stick'],
            ['Look', 'Right stick'],
            ['Pause', start],
          ] as const
        ).map(([what, with_]) => (
          <div className="bind-row fixed" key={what}>
            <span>{what}</span>
            <em>{with_}</em>
            <em />
          </div>
        ))}
      </div>
      {warning && <p className="fine warn">{warning}</p>}
      <div className="row">
        <Btn
          onClick={() => {
            game.setPadBindings(structuredClone(defaultPadBindings));
            setWarning('');
          }}
        >
          Reset to defaults
        </Btn>
      </div>
      <p className="fine">
        Press {start} or Esc to keep a button as it is. In menus: the D-pad or left stick moves, the right
        stick scrolls.
      </p>
    </>
  );
}
