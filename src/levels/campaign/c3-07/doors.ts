/**
 * 3-7 MELTDOWN — zone 3: the blast doors.
 *
 * The last halls and the blast doors, already closing. Through before they seal.
 */
import { belt, rail } from '../../kit/ember';
import { lane } from '../../kit/joins';
import { done, flow, open } from '../c3-common';

export function build() {
  const zn = open('c3-07-c', 3703);
  const b = zn.b,
    c = zn.course;
  const z0 = zn.z;
  belt(zn, 30);
  c.collapseRun(5);
  lane(zn, 6, 10, { cp: true });
  rail(zn, 30, { drop: 1 });
  c.gaps(3, 3.6);
  c.collapseRun(4);
  belt(zn, 24);
  {
    const zd = zn.z,
      x = zn.x,
      y = zn.y;
    b.plat(x, y, zd + 9, 14, 18, { mat: 'base' });
    zn.checkpoint(zd + 3);
    for (const sx of [-1, 1]) b.decor('box', [x + sx * 5.5, y + 5, zd + 12], [5, 10, 1.6], 'dark');
    b.decor('box', [x, y + 10.5, zd + 12], [16, 1, 1.6], 'hazard', { glow: 0.5 });
    zn.goal({
      id: 'doors',
      kind: 'reach',
      p: [x, y + 1.5, zd + 14],
      s: [10, 3, 3],
      label: 'Reach the blast doors',
    });
    zn.goal({
      id: 'rails',
      kind: 'level',
      rule: 'no-falls',
      optional: true,
      label: 'Outrun the flow without a fall',
    });
    zn.goal({
      id: 'spare',
      kind: 'level',
      rule: 'under',
      seconds: 105,
      optional: true,
      label: 'Reach the blast doors inside 1:45',
    });
    zn.comms({
      id: 'c3-07-doors',
      who: 'dess',
      on: 'goal:doors',
      text: 'You are through. The doors sealed behind you. Breathe.',
    });
    zn.pt(0, 0, zd + 16);
    zn.z = zd + 18;
  }
  lane(zn, 8, 8);
  flow(zn, 'c3-07-flow-c', z0 - 40, zn.z - 10, 0, 7, 50);
  return done(zn);
}
