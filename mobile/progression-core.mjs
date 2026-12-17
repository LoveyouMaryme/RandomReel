// All XP curves and unlock thresholds live here. XP is lifetime, never spent.
export const CHARACTER_CAP = 50;
export const HOBBY_CAP = 30;
export const JOB_CAP = 20;

export function characterCost(level) {
  return level < 5 ? 100 * (2 * level - 1) : Math.min(1800, 900 + 60 * (level - 5));
}

const characterThresholds = [0];
for (let level = 1; level < CHARACTER_CAP; level++) {
  characterThresholds.push(characterThresholds[level - 1] + characterCost(level));
}
export const characterXP = level => characterThresholds[Math.max(1, Math.min(CHARACTER_CAP, level)) - 1];
export const hobbyXP = level => 40 * (Math.max(1, Math.min(HOBBY_CAP, level)) - 1) ** 2;
export const jobXP = level => 50 * (Math.max(1, Math.min(JOB_CAP, level)) - 1) ** 2;

const xpValue = value => Number.isFinite(value) ? Math.max(0, value) : 0;
export function characterLevel(xp) {
  const total = xpValue(xp);
  let level = 1;
  while (level < CHARACTER_CAP && characterXP(level + 1) <= total) level++;
  return level;
}
export const hobbyLevel = xp => Math.min(HOBBY_CAP, 1 + Math.floor(Math.sqrt(xpValue(xp) / 40)));
export const jobLevel = xp => Math.min(JOB_CAP, 1 + Math.floor(Math.sqrt(xpValue(xp) / 50)));

export const diamondCapacity = xp => 3 + [10, 30].filter(level => characterLevel(xp) >= level).length;
export const slotCapacity = xp => 3 + [5, 10].filter(level => characterLevel(xp) >= level).length;
export const adventureCapacity = state => Math.max(slotCapacity(state.xp), state.legacySlotCapacity || 0);
export const walletCapacity = state => Math.max(diamondCapacity(state.xp), state.legacyDiamondCapacity || 0);

export function levelBand(xp, kind = 'character', explicitLevel) {
  const curves = {
    character: [characterLevel, characterXP, CHARACTER_CAP],
    hobby: [hobbyLevel, hobbyXP, HOBBY_CAP],
    job: [jobLevel, jobXP, JOB_CAP]
  };
  const [getLevel, threshold, cap] = curves[kind];
  const level = explicitLevel ?? getLevel(xp);
  const low = threshold(level);
  const capped = level >= cap;
  const high = capped ? low : threshold(level + 1);
  const fraction = capped ? 1 : Math.max(0, Math.min(1, (xpValue(xp) - low) / (high - low)));
  return {level, low, high, fraction, capped};
}
