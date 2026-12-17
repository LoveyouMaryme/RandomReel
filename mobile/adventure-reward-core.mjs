import {experienceDifficulty, practiceSkill} from './skill-mastery-core.mjs';

export const OUTCOME = Object.freeze({success: 1, partial: .85, failed: .7});
export const INDEPENDENCE_XP = Object.freeze({assisted: 0, guided: 5, independent: 10, advanced: 15});
const ATTRIBUTES = ['social', 'physical', 'creative', 'intellectual', 'manual'];
const MONTH_MS = 30 * 86400000;
export const isCompleted = outcome => Object.hasOwn(OUTCOME, outcome);
export const validDuration = minutes => Number.isInteger(minutes) && minutes >= 1 && minutes <= 10080;
export function estimatedMinutes(mission) {
  const minutes = mission?.requirements?.active_minutes?.maximum ?? mission?.requirements?.estimated_minutes ?? mission?.requirements?.time_minutes ?? mission?.requirements?.duration_minutes;
  return validDuration(minutes) ? minutes : null;
}
export function durationXP(minutes) {
  if (minutes >= 180) return 50;
  if (minutes >= 90) return 35;
  if (minutes >= 45) return 20;
  if (minutes >= 15) return 10;
  return 0;
}
export function explorationBonus(state, primary, now) {
  if (!ATTRIBUTES.includes(primary)) return 0;
  const history = state.history || [];
  if (history.filter(q => isCompleted(q.outcome)).length < 5) return 0;
  const total = ATTRIBUTES.reduce((sum, key) => sum + (state.attributes[key] || 0), 0);
  if (!total || (state.attributes[primary] || 0) / total >= .1) return 0;
  const recent = history.filter(q => q.reward_breakdown?.exploration === 10
    && q.mission?.progression?.primary_attribute === primary
    && Date.parse(q.finished_at) > now - MONTH_MS && Date.parse(q.finished_at) <= now);
  return recent.length < 3 ? 10 : 0;
}

export function distributeXP(xp, progression) {
  const attrs = {}, jobs = {};
  const primary = progression.primary_attribute;
  const secondary = [...new Set(progression.secondary_attributes || [])]
    .filter(key => key !== primary && ATTRIBUTES.includes(key)).sort();
  if (ATTRIBUTES.includes(primary)) {
    const main = secondary.length ? Math.round(xp * .7) : xp;
    attrs[primary] = main;
    const remaining = xp - main;
    secondary.forEach((key, index) => {
      attrs[key] = Math.floor(remaining / secondary.length) + Number(index < remaining % secondary.length);
    });
  }
  for (const id of new Set(progression.job_ids || [])) jobs[id] = xp;
  return {attrs, jobs};
}

export function calculateReward(mission, assessment, state, now) {
  const {outcome, difficulty, independence, activeMinutes} = assessment;
  if (!isCompleted(outcome) || !Number.isInteger(difficulty) || difficulty < 1 || difficulty > 5
      || !Object.hasOwn(INDEPENDENCE_XP, independence) || !validDuration(activeMinutes)) {
    throw Error('Complete all adventure assessments');
  }
  const progression = mission.progression || {};
  const rawDifficulty = mission.requirements?.difficulty;
  const intrinsic = Number.isInteger(rawDifficulty) && rawDifficulty >= 1 && rawDifficulty <= 5 ? rawDifficulty : 2;
  const experience = experienceDifficulty(intrinsic, progression.skill_ids, state.mastery);
  const personal = (4 * intrinsic + 4 * experience + 2 * difficulty) / 10;
  const time = durationXP(activeMinutes);
  const autonomy = INDEPENDENCE_XP[independence];
  const exploration = explorationBonus(state, progression.primary_attribute, now);
  const base = 40;
  const challenge = 10 * personal;
  const subtotal = base + challenge + time + autonomy;
  const adjusted = Math.round(subtotal * OUTCOME[outcome]);
  const xp = adjusted + exploration;
  const contributions = {base, challenge, time, autonomy, outcome: adjusted - subtotal, exploration};
  const mastery = {...state.mastery};
  for (const id of new Set(progression.skill_ids || [])) {
    mastery[id] = practiceSkill(mastery[id], outcome, independence, progression.skill_complexity?.[id]);
  }
  return {xp, ...distributeXP(xp, progression), mastery,
    breakdown: {intrinsic, experience, perceived: difficulty, personal, time, autonomy, outcome: OUTCOME[outcome], exploration, contributions}};
}
