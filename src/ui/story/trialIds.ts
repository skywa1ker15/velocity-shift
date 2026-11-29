/** The trial room's id: the campaign session's level id while it runs (never a campaign level). */
import { CHAPTER_WEAPON, type ChapterId } from '../../campaign/contract';

export const trialId = (chapter: ChapterId) => `trial-${CHAPTER_WEAPON[chapter]}`;
export const isTrialId = (id: string | null | undefined) => !!id && id.startsWith('trial-');
