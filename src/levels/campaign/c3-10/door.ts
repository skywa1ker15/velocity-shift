/**
 * 3-10 REGENT ANVIL — zone 1: the forge door.
 *
 * Through the forge gate into the heat. The Regent is at his anvil.
 */
import { furnace, stack } from '../../kit/ember';
import { lane } from '../../kit/joins';
import { done, lift, open } from '../c3-common';

export function build() {
  const zn = open('c3-10-a', 31001);
  const c = zn.course;
  zn.comms({
    id: 'c3-10-start',
    who: 'dess',
    on: 'zone:start',
    text: 'The forge. Regent Anvil runs every line in Emberlock from that platform.',
  });
  for (const sx of [-1, 1]) stack(zn, sx * 14, 0, 40, 30, 2.2);
  furnace(zn, -10, 0, 10, 7, 6, 1);
  c.gaps(3, 3.6);
  c.chute(5, 24);
  c.wallChain();
  lift(zn, 6);
  c.collapseRun(4);
  c.stairs(3, 0.8);
  c.gaps(2, 3.4);
  c.collapseRun(4);
  lane(zn, 10, 12, { cp: true });
  return done(zn);
}
