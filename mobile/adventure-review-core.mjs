import {reelKey} from './collection-sync-core.mjs';

const keyFor = url => reelKey(url) ? 'instagram:' + reelKey(url) : url;
const hobbies = ['social', 'physical', 'creative', 'intellectual', 'manual'];
export const SAFETY_REASON = 'Safety not cleared';
export const ADVENTURE_REASONS = ['Not actionable', 'Missing objective'];

export function officialMission(reel) {
  // Older beta builds stored an editable copy in mission. Never treat that
  // copy's safety approval as an official classification.
  return Object.hasOwn(reel, 'original_mission') ? reel.original_mission : reel.mission;
}

export function playerReview(state, reel) {
  return state.reelReviews?.[keyFor(reel.url)] || {};
}

export function effectiveReel(state, reel) {
  const adventure = playerReview(state, reel).adventure;
  if (!adventure) return reel;
  const original = officialMission(reel);
  if (!original?.identity?.kind) return reel;
  const wasActionable = original.identity?.kind === 'actionable';
  const progression = wasActionable ? original.progression || {} : {};
  const requirements = wasActionable ? original.requirements || {} : {};
  return {
    ...reel,
    mission: {
      ...original,
      identity: {...original.identity, kind: 'actionable', name: adventure.title, objective: adventure.title},
      requirements: {...requirements, safety: original.requirements?.safety || 'unknown', safety_notes: original.requirements?.safety_notes},
      progression: {
        ...progression,
        primary_attribute: adventure.hobby || progression.primary_attribute || null,
        secondary_attributes: (progression.secondary_attributes || []).filter(hobby => hobby !== adventure.hobby),
      },
    },
  };
}

// A hazard identified on any imported copy of the reel wins over a clear copy.
export function hazardousReelKeys(state) {
  return new Set(state.reels.filter(reel=>officialMission(reel)?.requirements?.safety==='review_required').map(reel=>keyFor(reel.url)));
}

export function officialSafety(state, reel, hazardKeys=hazardousReelKeys(state)) {
  if (hazardKeys.has(keyFor(reel.url))) return 'review_required';
  return officialMission(reel)?.requirements?.safety || 'unknown';
}

export function personalSafety(state, reel, hazardKeys) {
  const official = officialSafety(state, reel, hazardKeys);
  const review = playerReview(state, reel);
  const decision = review.safety?.decision || (reel.manual_review?.safety === 'review_required' ? 'unsuitable' : null);
  if (decision === 'unsuitable' || official === 'review_required') return false;
  // A newly written objective is a different activity, even if the original
  // reel was low-risk. A personal vote never changes the official safety status.
  if (official === 'clear' && !review.adventure) return true;
  return decision === 'suitable' && ['unknown', 'clear'].includes(official);
}

function findReel(state, url) {
  const reel = state.reels.find(item => item.url === url) ||
    state.reels.find(item => keyFor(item.url) === keyFor(url));
  if (!reel) throw Error('Adventure not found');
  return reel;
}

function savePlayerReview(state, reel, review) {
  state.reelReviews = {...state.reelReviews, [keyFor(reel.url)]: review};
}

export function saveSafetyReview(state, url, decision, now = new Date().toISOString()) {
  if (!['suitable', 'unsuitable'].includes(decision)) throw Error('Choose a safety response');
  const reel = findReel(state, url);
  const effective = effectiveReel(state, reel);
  if (effective.mission?.identity?.kind !== 'actionable' || !effective.mission.identity.objective?.trim()) {
    throw Error('An adventure objective is required first');
  }
  savePlayerReview(state, reel, {
    ...playerReview(state, reel),
    safety: {decision, official_safety: officialSafety(state,reel), reviewed_at: now},
  });
}

export function adventureDraft(state, reel) {
  const review = playerReview(state, reel).adventure;
  return {
    title: review?.title || reel.mission?.identity?.objective || '',
    hobby: review?.hobby || reel.mission?.progression?.primary_attribute || '',
    skills: review?.skills?.join(', ') || '',
  };
}

export function saveAdventureReview(state, url, draft, now = new Date().toISOString()) {
  const reel = findReel(state, url);
  const original = officialMission(reel);
  if (!original?.identity?.kind) throw Error('This reel is still processing');
  if (!playerReview(state,reel).adventure && original.identity.kind === 'actionable' &&
    original.identity.objective?.trim()) throw Error('This reel already has an adventure');
  const title = String(draft.title || '').trim();
  if (!title || title.length > 180) throw Error('Write an adventure of up to 180 characters');
  const hobby = draft.hobby || null;
  if (hobby && !hobbies.includes(hobby)) throw Error('Choose a valid hobby');
  const skills = [...new Map(String(draft.skills || '').split(/[,;\n]/)
    .map(value => value.trim()).filter(Boolean).map(value => [value.toLowerCase(), value])).values()];
  if (skills.length > 12 || skills.some(value => value.length > 80)) throw Error('Suggest up to 12 short skill names');
  const review = playerReview(state, reel);
  savePlayerReview(state, reel, {
    ...review,
    adventure: {title, hobby, skills, source_url: reel.url, original_kind: original.identity.kind, reviewed_at: now},
    // A new objective must receive its own personal safety assessment.
    safety: review.adventure?.title === title ? review.safety : undefined,
  });
}

export function inventoryRows(state, rows) {
  // A single Instagram reel may appear in several collections. Keep the
  // underlying records/history, but only show one card per exact identity.
  const unique = new Map();
  for (const row of rows) {
    const key = keyFor(row.reel.url);
    const previous = unique.get(key);
    if (!previous || (previous.reason !== 'In casino' && row.reason === 'In casino') ||
      (previous.reason === 'Awaiting classification' && row.reason !== 'Awaiting classification')) {
      unique.set(key, {...row, reel: effectiveReel(state, row.reel)});
    }
  }
  return [...unique.values()];
}

export function reviewQueue(state, rows, kind) {
  return rows.filter(({reel, reason}) => kind === 'safety'
    ? reason === SAFETY_REASON && !playerReview(state, reel).safety
    : kind === 'adventure' && ADVENTURE_REASONS.includes(reason));
}

// A vertical scroll or short drag must never submit a safety vote.
export function safetySwipeDecision(dx,dy) {
  if (Math.abs(dx)<75 || Math.abs(dx)<=Math.abs(dy)*1.4) return null;
  return dx>0?'suitable':'unsuitable';
}
