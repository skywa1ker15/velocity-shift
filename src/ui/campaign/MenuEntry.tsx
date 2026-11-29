/**
 * The Campaign entry in the main menu. menus.tsx shows it only when connect.campaignAvailable()
 * says the campaign is available; otherwise the menu is exactly what it was.
 */
import { useUi } from '../../app/store';
import { chapterMeta } from '../../campaign/levels';
import { campaignProgress, nextLevel } from '../../campaign/progress';
import { Btn, useGame } from '../App';
import { Arrow } from '../parts';
import './campaign.css';
import { campaignBuilt, campaignData, openChapters } from './connect';
import { levelCode } from './parts';

export function CampaignEntry() {
  const game = useGame();
  useUi((s) => s.saveRev);
  const save = campaignData(game);
  const total = campaignProgress(save);
  const next = nextLevel(save, campaignBuilt());
  const sub = next
    ? `${chapterMeta(next.chapter).name} · ${levelCode(next.id)} ${next.name}`
    : total.complete
      ? 'Complete · every level open to replay'
      : 'Six chapters · sixty levels';
  return (
    <Btn className="play campaign-entry" data-autofocus data-menu="campaign" onClick={() => openChapters()}>
      <span className="play-top">Campaign</span>
      <span className="play-sub">
        {sub}
        {total.levelsDone > 0 && <em className="mono-num">{total.percent}%</em>}
      </span>
      <Arrow />
    </Btn>
  );
}
