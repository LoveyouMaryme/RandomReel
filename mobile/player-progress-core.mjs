import {resetTreasureProgress} from './treasure-core.mjs';
import {empty} from './engine-core.mjs';

// Keep imported inventory, taxonomy, connection and inventory preferences.
// Only gameplay progress and quest/journal records are reset in the current save.
export function resetPlayerProgress(state){
  resetTreasureProgress(state);
  const fresh=empty();
  for(const key of ['progressionVersion','active','history','excluded','offer','refusals','balance','cap','progress','xp','attributes','jobs','mastery','cooldowns','nextId']){
    state[key]=fresh[key];
  }
  for(const key of ['legacySlotCapacity','legacyDiamondCapacity','legacyMastery','requeued','equippedJobId'])delete state[key];
}
