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

export function journalHighlight(quest) {
  const events = quest?.discoveries || [];
  const mastery = events.find(e => e.kind === 'skill' && e.event === 'mastery');
  const discovery = events.find(e => e.kind === 'skill' && e.event === 'discovery');
  if (mastery) return {icon:'ribbon-outline',text:'Mastery achieved: '+mastery.title,event:mastery};
  if (quest?.independence_milestone) return {icon:'ribbon-outline',text:'A new milestone in skill independence.'};
  if (discovery) return {icon:'sparkles-outline',text:'New skill discovered: '+discovery.title,event:discovery};
  if (quest?.reward_breakdown?.exploration > 0) return {icon:'leaf-outline',text:'You stepped outside your comfort zone!'};
  return null;
}
