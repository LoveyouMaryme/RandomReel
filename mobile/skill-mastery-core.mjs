// These are in-app achievements, not professional competency certifications.
const TIERS = Object.freeze({
  foundational: {attempts: 15, successes: 8, rate: 1},
  intermediate: {attempts: 25, successes: 14, rate: .65},
  complex: {attempts: 40, successes: 22, rate: .4}
});
const INDEPENDENCE = {assisted: 0, guided: 1, independent: 2, advanced: 2};
export const skillTier = value => Object.hasOwn(TIERS, value) ? value : 'intermediate';

export function practiceSkill(prior = {}, outcome, independence, complexity) {
  const tier = skillTier(prior.tier || complexity);
  const base = outcome === 'success' ? 6 : outcome === 'partial' ? 3 : 0;
  const gain = base ? (base + (INDEPENDENCE[independence] ?? 0)) * TIERS[tier].rate : 0;
  return {
    ...prior,
    tier,
    attempts: (prior.attempts || 0) + 1,
    successes: (prior.successes || 0) + Number(outcome === 'success'),
    points: Math.min(100, Math.round(((prior.points || 0) + gain) * 100) / 100)
  };
}

export function masteryStage(state = {}) {
  const {attempts = 0, successes = 0, points = 0} = state;
  const tier = TIERS[skillTier(state.tier)];
  if (points >= 100 && attempts >= tier.attempts && successes >= tier.successes) return 'mastered';
  if (points >= 65 && attempts >= 10 && successes >= 4) return 'confident';
  if (points >= 35 && attempts >= 5 && successes >= 2) return 'capable';
  if (points >= 15 && attempts >= 3) return 'practicing';
  return attempts > 0 || state.legacyDiscovered ? 'discovered' : 'undiscovered';
}

export function experienceDifficulty(intrinsic, skillIds, mastery) {
  const states = [...new Set(skillIds || [])].map(id => mastery[id]);
  if (!states.length || states.some(s => !s || s.attempts < 3)) return intrinsic;
  const stages = states.map(masteryStage);
  const adjustment = stages.every(s => ['confident', 'mastered'].includes(s)) ? -1
    : stages.some(s => s === 'discovered') ? 1 : 0;
  return Math.max(1, Math.min(5, intrinsic + adjustment));
}
