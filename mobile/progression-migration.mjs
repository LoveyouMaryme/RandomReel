import {adventureCapacity, walletCapacity} from './progression-core.mjs';
import {practiceSkill} from './skill-mastery-core.mjs';
import {isCompleted, INDEPENDENCE_XP} from './adventure-reward-core.mjs';

export const PROGRESSION_VERSION = 2;

export function migrateProgression(state) {
  if (state.progressionVersion === PROGRESSION_VERSION) return state;
  if (state.progressionVersion > PROGRESSION_VERSION) throw Error('Save requires a newer SideBloom version');
  const next = JSON.parse(JSON.stringify(state));
  const oldLevel = 1 + Math.floor(Math.sqrt(Math.max(0, next.xp || 0) / 100));
  const oldSlots = 3 + [5, 10, 20, 35, 50].filter(level => oldLevel >= level).length;
  next.legacySlotCapacity = Math.max(oldSlots, next.active?.length || 0);
  next.legacyDiamondCapacity = Math.max(3, next.cap || 3, next.balance || 0);
  next.legacyMastery = next.mastery || {};
  next.mastery = {};
  // Keep old discoveries visible without inventing assessments.
  for (const id of Object.keys(next.legacyMastery)) {
    next.mastery[id] = {tier: 'intermediate', attempts: 0, successes: 0, points: 0, legacyDiscovered: true};
  }
  const seen = new Set();
  for (const quest of next.history || []) {
    if (quest.id != null && seen.has(quest.id)) continue;
    if (quest.id != null) seen.add(quest.id);
    if (!isCompleted(quest.outcome) || !Object.hasOwn(INDEPENDENCE_XP, quest.independence)) continue;
    const progression = quest.mission?.progression || {};
    for (const id of new Set(progression.skill_ids || [])) {
      next.mastery[id] = practiceSkill(next.mastery[id], quest.outcome, quest.independence, progression.skill_complexity?.[id]);
    }
  }
  next.cap = walletCapacity(next);
  next.balance = Math.min(next.cap, Math.max(0, next.balance || 0));
  next.progress = next.balance === next.cap ? 0 : Math.max(0, Math.min(2, next.progress || 0));
  next.cooldowns = [];
  next.progressionVersion = PROGRESSION_VERSION;
  return next;
}
