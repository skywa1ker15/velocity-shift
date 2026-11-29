/**
 * The shop: spend Credits on weapon cosmetics. Opened from the main menu and from a level's
 * results.
 *
 *   left     the weapons, one category each. A weapon that is not unlocked yet is shown locked,
 *            with what unlocks it, and nothing made for it can be bought or previewed in colour.
 *   middle   the preview: the real weapon model in the item being looked at, turning; effects are
 *            drawn along the blade by the game's own aura; trails show their streak.
 *   right    the weapon's items: Finishes (made for this weapon), Effects and Trails (owned once,
 *            worn per weapon). Each card shows its price, or Owned / Equipped.
 *
 * Buying always asks first (price, balance before and after); a purchase is written to the save at
 * once and cannot be undone. Equipping is free and can be changed at any time. Everything sold
 * here is cosmetic: nothing changes damage, speed, reach or any rule of play.
 * Weapon tiers, flourishes and runner items are in the catalogue (campaign/shop.ts) but are not
 * sold in this build: their models are not made yet.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useUi } from '../../app/store';
import { bumpStat } from '../../campaign/achievements-all';
import type { WeaponId } from '../../campaign/contract';
import { chapterLevels, chapterMeta } from '../../campaign/levels';
import { hasWeapon } from '../../campaign/progress';
import {
  buy,
  canBuy,
  equip,
  itemStatus,
  shopItem,
  shopItems,
  unequip,
  type ShopItem,
} from '../../campaign/shop';
import { WEAPON_LIST, type WeaponMeta } from '../../campaign/weapons';
import { finishSwatch } from '../../character/weaponFinish';
import { TRAIL_LOOKS } from '../../fx/cosmetics';
import { Btn, useGame } from '../App';
import { LockIcon } from '../parts';
import { campaignBuilt, campaignData, commitProgression } from './connect';
import { CheckIcon, CreditIcon, useSpatialNav, useStill, WeaponGlyph } from './parts';
import { WeaponPreview } from './WeaponPreview';
import './progression.css';

type Tab = 'finish' | 'effect' | 'trail';
const TABS: { id: Tab; label: string; what: string }[] = [
  { id: 'finish', label: 'Finishes', what: 'Made for this weapon' },
  { id: 'effect', label: 'Effects', what: 'Buy once, wear on any weapon' },
  { id: 'trail', label: 'Trails', what: 'Buy once, wear on any weapon' },
];
const num = (n: number) => n.toLocaleString('en-GB');
const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');

/** Weapons whose chapter is in this build (the sword always). Future weapons appear with their chapter. */
export function shopWeapons(): WeaponMeta[] {
  const built = campaignBuilt();
  return WEAPON_LIST.filter((w) => w.chapter === null || chapterLevels(w.chapter).some((l) => built(l.id)));
}

function Swatch({ item }: { item: ShopItem }) {
  if (item.category === 'finish') {
    const s = finishSwatch(item.id);
    if (s)
      return (
        <i className="sw finish" aria-hidden>
          {s.map((c, i) => (
            <b key={i} style={{ background: hex(c) }} />
          ))}
        </i>
      );
  }
  if (item.category === 'trail') {
    const t = TRAIL_LOOKS[item.id];
    if (t)
      return (
        <i
          className="sw trail"
          aria-hidden
          style={
            {
              '--a': '#' + t.core.getHexString(),
              '--b': '#' + t.body.getHexString(),
              '--c': '#' + t.deep.getHexString(),
            } as CSSProperties
          }
        />
      );
  }
  return <i className={'sw effect fx-' + item.id.replace('effect-', '')} aria-hidden />;
}

export function Shop() {
  const game = useGame();
  const set = useUi((s) => s.set);
  const rev = useUi((s) => s.saveRev);
  const save = campaignData(game);
  const still = useStill();
  const weapons = useMemo(() => shopWeapons(), []);
  const [weapon, setWeapon] = useState<WeaponId>(() =>
    hasWeapon(save, save.campaign.lastWeapon) ? save.campaign.lastWeapon : 'edge',
  );
  const [tab, setTab] = useState<Tab>('finish');
  const [focus, setFocus] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const back = useCallback(() => {
    if (confirm) setConfirm(null);
    else set({ screen: 'menu' });
  }, [confirm, set]);
  const ref = useSpatialNav(back);

  const owned = hasWeapon(save, weapon);
  const meta = weapons.find((w) => w.id === weapon)!;
  const items = shopItems({ category: tab }).filter((i) => tab !== 'finish' || i.weapon === weapon);
  const look = save.loadout[weapon];
  const shown = focus ? shopItem(focus) : undefined;
  // what the preview wears: the item looked at, over what is equipped
  const pFinish = shown?.category === 'finish' ? shown.id : look.finish;
  const pEffect = shown?.category === 'effect' ? shown.id : look.effect;
  const pTrail = shown?.category === 'trail' ? shown.id : look.trail;

  // ----- the preview canvas
  const canvas = useRef<HTMLCanvasElement>(null);
  const preview = useRef<WeaponPreview | null>(null);
  useEffect(() => {
    if (!canvas.current) return;
    let p: WeaponPreview | null = null;
    try {
      p = new WeaponPreview(canvas.current, still);
      p.start();
    } catch {
      p = null; // no WebGL: the cards and swatches still say everything
    }
    preview.current = p;
    const onResize = () => p?.resize();
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      p?.dispose();
      preview.current = null;
    };
  }, [still]);
  useEffect(() => {
    preview.current?.show(weapon, owned ? pFinish : null, owned ? pEffect : null, !owned);
  }, [weapon, pFinish, pEffect, owned]);

  const commit = useCallback(() => {
    commitProgression(game);
  }, [game]);

  const doBuy = useCallback(
    (id: string) => {
      const r = buy(save, id);
      setConfirm(null);
      if (!r.ok) return;
      game.audio.medal(2);
      setFlash(id);
      window.setTimeout(() => setFlash((f) => (f === id ? null : f)), 1400);
      commit();
    },
    [save, game, commit],
  );
  const doEquip = useCallback(
    (id: string) => {
      const r = equip(save, id, weapon);
      if (!r.ok) return;
      bumpStat(save, 'equips');
      game.audio.uiClick();
      commit();
    },
    [save, weapon, game, commit],
  );
  const doPlain = useCallback(
    (slot: Tab) => {
      if (unequip(save, slot, weapon)) {
        game.audio.uiBack();
        commit();
      }
    },
    [save, weapon, game, commit],
  );

  const unlockText = (w: WeaponMeta) =>
    w.chapter ? `Complete Chapter ${w.chapter} · ${chapterMeta(w.chapter).name} to unlock` : '';
  const conf = confirm ? canBuy(save, confirm) : null;
  void rev;

  return (
    <div className="screen dim shop" data-weapon={weapon}>
      <div className="shop-card" ref={ref}>
        <header className="shop-head">
          <div>
            <span className="kicker">Spend what the route pays</span>
            <h2>Shop</h2>
          </div>
          <div className="shop-wallet" data-credits={save.wallet.credits}>
            <CreditIcon />
            <b className="mono-num">{num(save.wallet.credits)}</b>
            <span>Credits</span>
          </div>
        </header>

        <div className="shop-cols">
          {/* ----- weapons ----- */}
          <nav className="shop-weapons" aria-label="Weapons">
            {weapons.map((w) => {
              const have = hasWeapon(save, w.id);
              return (
                <Btn
                  key={w.id}
                  className={'shop-wpn' + (w.id === weapon ? ' on' : '') + (have ? '' : ' locked')}
                  data-weapon={w.id}
                  onClick={() => {
                    setWeapon(w.id);
                    setFocus(null);
                  }}
                >
                  <WeaponGlyph id={w.id} />
                  <span>
                    <b>{w.name}</b>
                    <em>{have ? w.form : 'Locked'}</em>
                  </span>
                  {!have && <LockIcon />}
                </Btn>
              );
            })}
            <p className="shop-more">More weapons, and their skins, arrive with later chapters.</p>
          </nav>

          {/* ----- preview ----- */}
          <section className="shop-stage" aria-label="Preview">
            <canvas ref={canvas} className="shop-canvas" />
            {owned && pTrail && (
              <i
                key={pTrail}
                className="shop-streak"
                aria-hidden
                style={
                  {
                    '--a': '#' + TRAIL_LOOKS[pTrail]?.core.getHexString(),
                    '--b': '#' + TRAIL_LOOKS[pTrail]?.body.getHexString(),
                    '--c': '#' + TRAIL_LOOKS[pTrail]?.deep.getHexString(),
                  } as CSSProperties
                }
              />
            )}
            {!owned && (
              <div className="shop-locked">
                <LockIcon />
                <strong>{meta.name}</strong>
                <span>{unlockText(meta)}</span>
              </div>
            )}
            <div className="shop-info">
              {shown ? (
                <>
                  <span className={'rar rar-' + shown.rarity}>{shown.rarity}</span>
                  <strong>{shown.name}</strong>
                  <span>{shown.description}</span>
                </>
              ) : (
                <>
                  <span className="rar">{meta.form}</span>
                  <strong>{meta.name}</strong>
                  <span>{owned ? 'Pick an item to preview it on the weapon.' : meta.description}</span>
                </>
              )}
            </div>
          </section>

          {/* ----- items ----- */}
          <section className="shop-items" aria-label="Items">
            <div className="shop-tabs" role="tablist">
              {TABS.map((t) => (
                <Btn
                  key={t.id}
                  className={'shop-tab' + (tab === t.id ? ' on' : '')}
                  data-tab={t.id}
                  onClick={() => {
                    setTab(t.id);
                    setFocus(null);
                  }}
                >
                  {t.label}
                </Btn>
              ))}
            </div>
            <p className="shop-what">
              {TABS.find((t) => t.id === tab)!.what}
              {owned && look[tab] && (
                <Btn className="ghost shop-plain" onClick={() => doPlain(tab)}>
                  Wear its own look
                </Btn>
              )}
            </p>
            <ul className="shop-grid">
              {items.map((item) => {
                const st = owned ? itemStatus(save, item.id, weapon) : null;
                const worn = owned && look[tab] === item.id;
                const have = save.owned.includes(item.id);
                const state = !owned
                  ? 'locked'
                  : worn
                    ? 'equipped'
                    : have
                      ? 'owned'
                      : (st?.state ?? 'locked');
                return (
                  <li key={item.id}>
                    <Btn
                      className={
                        `shop-item st-${state}` +
                        (focus === item.id ? ' on' : '') +
                        (flash === item.id ? ' bought' : '')
                      }
                      data-item={item.id}
                      data-state={state}
                      onClick={() => setFocus(item.id)}
                    >
                      <Swatch item={item} />
                      <span className="nm">{item.name}</span>
                      <span className={'rar rar-' + item.rarity}>{item.rarity}</span>
                      <span className="pr">
                        {state === 'equipped' ? (
                          <>
                            <CheckIcon /> Equipped
                          </>
                        ) : state === 'owned' ? (
                          'Owned'
                        ) : (
                          <>
                            <CreditIcon />
                            <b className="mono-num">{num(item.price)}</b>
                          </>
                        )}
                      </span>
                    </Btn>
                  </li>
                );
              })}
            </ul>
            <div className="shop-act">
              {shown && owned ? (
                save.owned.includes(shown.id) ? (
                  look[tab] === shown.id ? (
                    <Btn className="ghost" onClick={() => doPlain(tab)}>
                      Take off
                    </Btn>
                  ) : (
                    <Btn className="primary" data-act="equip" onClick={() => doEquip(shown.id)}>
                      Equip on {meta.name}
                    </Btn>
                  )
                ) : (
                  (() => {
                    const c = canBuy(save, shown.id);
                    return (
                      <Btn
                        className={c.ok ? 'primary' : ''}
                        data-act="buy"
                        disabled={!c.ok}
                        onClick={() => setConfirm(shown.id)}
                      >
                        {c.ok ? (
                          <>
                            Buy · <CreditIcon /> {num(shown.price)}
                          </>
                        ) : c.reason === 'not-enough-credits' ? (
                          `${num(c.short)} Credits short`
                        ) : (
                          'Not available yet'
                        )}
                      </Btn>
                    );
                  })()
                )
              ) : (
                <span className="shop-hint">{owned ? 'Select an item.' : unlockText(meta)}</span>
              )}
            </div>
          </section>
        </div>

        <footer className="shop-foot">
          <span className="shop-note">Cosmetic only: nothing here changes how a weapon plays.</span>
          <Btn className="ghost" onClick={() => set({ screen: 'menu' })}>
            ← Back
          </Btn>
        </footer>

        {conf && confirm && (
          <div className="shop-confirm" role="dialog" aria-label="Confirm purchase">
            <div className="box">
              <span className="kicker">Confirm purchase</span>
              <strong>{shopItem(confirm)!.name}</strong>
              {conf.ok ? (
                <>
                  <dl>
                    <dt>Price</dt>
                    <dd className="mono-num">{num(conf.price)}</dd>
                    <dt>Balance</dt>
                    <dd className="mono-num">{num(conf.balance)}</dd>
                    <dt>After</dt>
                    <dd className="mono-num">{num(conf.balanceAfter)}</dd>
                  </dl>
                  <p>Purchases are final. Credits are only ever earned by playing.</p>
                  <div className="row">
                    <Btn className="primary" data-act="confirm" data-autofocus onClick={() => doBuy(confirm)}>
                      Buy
                    </Btn>
                    <Btn className="ghost" onClick={() => setConfirm(null)}>
                      Cancel
                    </Btn>
                  </div>
                </>
              ) : (
                <Btn onClick={() => setConfirm(null)}>OK</Btn>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
