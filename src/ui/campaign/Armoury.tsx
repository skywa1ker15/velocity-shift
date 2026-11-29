/**
 * The armoury: choose the weapon you start campaign levels with. Every unlocked weapon is carried
 * into a level (switch with the number keys); the one chosen here is the one in hand when the
 * level begins. The choice is saved at once and kept between sessions. A weapon not unlocked yet
 * is shown locked, with what unlocks it. Each weapon's card says how it plays: its strengths and
 * weaknesses, its special, how it grows, and a profile against the other weapons.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useUi } from '../../app/store';
import type { WeaponId } from '../../campaign/contract';
import { chapterMeta } from '../../campaign/levels';
import { hasWeapon, setLastWeapon } from '../../campaign/progress';
import { weaponMeta } from '../../campaign/weapons';
import { keyLabel } from '../../input/bindings';
import { Btn, useGame } from '../App';
import { LockIcon } from '../parts';
import { campaignData, commitProgression } from './connect';
import { CheckIcon, useSpatialNav, useStill, WeaponGlyph } from './parts';
import { shopWeapons } from './Shop';
import { WeaponPreview } from './WeaponPreview';
import './progression.css';

const PROFILE: { id: 'power' | 'speed' | 'reach' | 'mobility' | 'control'; label: string }[] = [
  { id: 'power', label: 'Power' },
  { id: 'speed', label: 'Speed' },
  { id: 'reach', label: 'Reach' },
  { id: 'mobility', label: 'Mobility' },
  { id: 'control', label: 'Control' },
];

export function Armoury({ onBack }: { onBack?: () => void } = {}) {
  const game = useGame();
  const set = useUi((s) => s.set);
  useUi((s) => s.saveRev);
  const save = campaignData(game);
  const still = useStill();
  const weapons = shopWeapons();
  const chosen = hasWeapon(save, save.campaign.lastWeapon) ? save.campaign.lastWeapon : 'edge';
  const [look, setLook] = useState<WeaponId>(chosen);
  const back = useCallback(() => (onBack ? onBack() : set({ screen: 'menu' })), [onBack, set]);
  const ref = useSpatialNav(back);
  const w = weaponMeta(look);
  const owned = hasWeapon(save, look);

  const canvas = useRef<HTMLCanvasElement>(null);
  const preview = useRef<WeaponPreview | null>(null);
  useEffect(() => {
    if (!canvas.current) return;
    let p: WeaponPreview | null = null;
    try {
      p = new WeaponPreview(canvas.current, still);
      p.start();
    } catch {
      p = null;
    }
    preview.current = p;
    return () => p?.dispose();
  }, [still]);
  useEffect(() => {
    const l = save.loadout[look];
    preview.current?.show(look, owned ? l.finish : null, owned ? l.effect : null, !owned);
  }, [look, owned, save]);

  const choose = useCallback(
    (id: WeaponId) => {
      if (!setLastWeapon(save, id)) return;
      game.audio.uiClick();
      commitProgression(game);
    },
    [save, game],
  );

  return (
    <div className="screen dim armoury">
      <div className="arm-card" ref={ref}>
        <header className="shop-head">
          <div>
            <span className="kicker">Choose what you start with</span>
            <h2>Armoury</h2>
          </div>
          <p className="arm-note">
            Every weapon you own comes with you. Switch in a level with{' '}
            {weapons.map((x, i) => (
              <kbd key={x.id}>{keyLabel(game.save.data.bindings[`weapon${i + 1}` as 'weapon1'][0])}</kbd>
            ))}
            .
          </p>
        </header>
        <div className="arm-cols">
          <nav className="shop-weapons" aria-label="Weapons">
            {weapons.map((x) => {
              const have = hasWeapon(save, x.id);
              return (
                <Btn
                  key={x.id}
                  className={
                    'shop-wpn' +
                    (x.id === look ? ' on' : '') +
                    (have ? '' : ' locked') +
                    (x.id === chosen ? ' chosen' : '')
                  }
                  data-weapon={x.id}
                  data-autofocus={x.id === chosen ? true : undefined}
                  onClick={() => setLook(x.id)}
                >
                  <WeaponGlyph id={x.id} />
                  <span>
                    <b>{x.name}</b>
                    <em>{!have ? 'Locked' : x.id === chosen ? 'Selected' : x.form}</em>
                  </span>
                  {!have ? <LockIcon /> : x.id === chosen ? <CheckIcon /> : null}
                </Btn>
              );
            })}
          </nav>
          <section className="arm-stage">
            <canvas ref={canvas} className="shop-canvas" />
            {!owned && (
              <div className="shop-locked">
                <LockIcon />
                <strong>{w.name}</strong>
                <span>
                  {w.chapter
                    ? `Complete Chapter ${w.chapter} · ${chapterMeta(w.chapter).name} to unlock`
                    : ''}
                </span>
              </div>
            )}
          </section>
          <section className="arm-info" data-weapon={look}>
            <span className="kicker">{w.form}</span>
            <h3>{w.name}</h3>
            <p className="arm-style">{w.style}</p>
            <p>{w.description}</p>
            {w.profile && (
              <ul className="arm-profile">
                {PROFILE.map((p) => (
                  <li key={p.id}>
                    <span>{p.label}</span>
                    <i aria-label={`${w.profile![p.id]} of 5`}>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <b key={n} className={n <= w.profile![p.id] ? 'on' : ''} />
                      ))}
                    </i>
                  </li>
                ))}
              </ul>
            )}
            <div className="arm-sw">
              <div>
                <span className="lbl">Strong against</span>
                <ul>
                  {w.strengths.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
              </div>
              <div>
                <span className="lbl">Weak against</span>
                <ul>
                  {w.weaknesses.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
              </div>
            </div>
            {w.special && (
              <p className="arm-special">
                <span className="lbl">Special · {w.special.name}</span>
                {w.special.description}
              </p>
            )}
            {w.controls && (
              <ul className="arm-controls">
                {w.controls.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            )}
            {w.growth && <p className="arm-growth">{w.growth}</p>}
            <div className="arm-act">
              {owned ? (
                look === chosen ? (
                  <span className="arm-chosen">
                    <CheckIcon /> Selected: levels start with it in hand
                  </span>
                ) : (
                  <Btn className="primary" data-act="select" onClick={() => choose(look)}>
                    Start levels with the {w.name}
                  </Btn>
                )
              ) : (
                <span className="shop-hint">Locked</span>
              )}
              <Btn className="ghost" onClick={() => set({ screen: 'shop' })}>
                Skins in the shop
              </Btn>
            </div>
          </section>
        </div>
        <footer className="shop-foot">
          <span className="shop-note">Your choice is saved and used from the next level you start.</span>
          <Btn className="ghost" onClick={back}>
            ← Back
          </Btn>
        </footer>
      </div>
    </div>
  );
}
