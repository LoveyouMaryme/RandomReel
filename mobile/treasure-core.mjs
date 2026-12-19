import {reelKey} from './collection-sync-core.mjs';

export const FIRST_COUPON_XP=800, NEXT_COUPON_XP=1600;
const integer=value=>Number.isFinite(value)?Math.max(0,Math.floor(value)):0;
export const earnedCoupons=xp=>xp<FIRST_COUPON_XP?0:1+Math.floor((xp-FIRST_COUPON_XP)/NEXT_COUPON_XP);
export function newTreasure(earnedXP=0){
  return {earnedXP:integer(earnedXP),completionIds:[],gifts:[],featuredId:null,nextGiftId:1,redemptions:[]};
}
// Existing adventure XP is credited once; all subsequent progress is based on
// actual completion events, not levels, sync, or debug XP grants.
export const treasureOf=state=>state.treasure||newTreasure(state.xp);
function mutableTreasure(state){return state.treasure??=newTreasure(state.xp);}
export function treasureStatus(state){
  const t=treasureOf(state),total=integer(t.earnedXP),earned=earnedCoupons(total);
  const start=earned===0?0:FIRST_COUPON_XP+(earned-1)*NEXT_COUPON_XP;
  const goal=earned===0?FIRST_COUPON_XP:NEXT_COUPON_XP;
  const progress=total-start;
  return {earned,available:Math.max(0,earned-t.redemptions.length),progress,goal,fraction:progress/goal,
    featured:t.gifts.find(g=>g.id===t.featuredId)||null,gifts:t.gifts,redemptions:t.redemptions};
}
export function awardTreasureXP(state,completionId,xp){
  if(completionId==null||!Number.isInteger(xp)||xp<0)throw Error('Invalid treasure award');
  const t=mutableTreasure(state),id=String(completionId);
  if(t.completionIds.includes(id))return false;
  t.completionIds.push(id);t.earnedXP+=xp;return true;
}
export function treasureTransition(before,after){
  const a=treasureStatus(before),b=treasureStatus(after),coupons=Math.max(0,b.earned-a.earned);
  const milestones=coupons?[]:[25,50,75].filter(m=>a.fraction<m/100&&b.fraction>=m/100);
  return {coupons,milestones,status:b};
}
function cleanGift(input){
  const title=typeof input.title==='string'?input.title.trim().slice(0,120):'';
  if(!title)throw Error('Enter a gift name');
  const url=typeof input.url==='string'?input.url.trim():'';
  if(url&&(!/^https?:\/\/[^\s]+$/i.test(url)||url.length>2000))throw Error('Use a valid web link');
  const key=reelKey(url);
  return {title,url:key?'https://www.instagram.com/reel/'+key+'/':url||null,imageUri:typeof input.imageUri==='string'&&input.imageUri.startsWith('file://')?input.imageUri:null,
    collection:typeof input.collection==='string'?input.collection.slice(0,500):null};
}
export function addGift(state,input){
  const gift=cleanGift(input),t=mutableTreasure(state);
  if(gift.url&&t.gifts.some(g=>g.url===gift.url))return false;
  const id=String(t.nextGiftId++);t.gifts.push({id,...gift});
  if(t.featuredId===null)t.featuredId=id;
  return true;
}
export function importGiftCollection(state,collection,items){
  let added=0;
  for(const item of items){
    if(!reelKey(item.url))continue;
    if(addGift(state,{title:item.title||'Instagram gift',url:item.url,collection}))added++;
  }
  return added;
}
export function selectGift(state,id){
  const t=mutableTreasure(state);
  if(!t.gifts.some(g=>g.id===id))throw Error('Gift is unavailable');
  t.featuredId=id;
}
export function removeGift(state,id){
  const t=mutableTreasure(state);
  if(!t.gifts.some(g=>g.id===id))return false;
  t.gifts=t.gifts.filter(g=>g.id!==id);
  if(t.featuredId===id)t.featuredId=t.gifts[0]?.id||null;
  return true;
}
export function redeemGift(state,id,now=Date.now()){
  const t=mutableTreasure(state),gift=t.gifts.find(g=>g.id===id);
  if(!gift||treasureStatus(state).available<1)throw Error('A gift and an available coupon are required');
  t.redemptions.push({...gift,redeemedAt:new Date(now).toISOString()});
  removeGift(state,id);
}
export function resetTreasureProgress(state){
  const t=treasureOf(state);
  state.treasure={...newTreasure(),gifts:t.gifts,featuredId:t.featuredId,nextGiftId:t.nextGiftId};
}
