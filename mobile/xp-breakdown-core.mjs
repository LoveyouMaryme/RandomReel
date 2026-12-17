const LABELS = {
  base: 'Adventure completed',
  challenge: 'Personal challenge',
  time: 'Time invested',
  autonomy: 'Independence',
  outcome: 'Outcome adjustment',
  exploration: 'Comfort zone bonus'
};

// Only present recorded awards. Never infer missing historical factors.
export function xpBreakdownRows(quest) {
  const values = quest?.reward_breakdown?.contributions;
  if (!values || !Number.isFinite(quest.xp)) return [];
  const keys = Object.keys(LABELS);
  if (!keys.every(key => Number.isFinite(values[key]))) return [];
  if (keys.reduce((sum, key) => sum + values[key], 0) !== quest.xp) return [];
  return keys.filter(key => values[key] !== 0)
    .map(key => ({key, label: LABELS[key], xp: values[key]}));
}
