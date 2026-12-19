/** Read-only extraction from an already discovered Saved export. */
export function giftRows(inventory,name){
 if(!inventory.collections.includes(name))return null;
 const gifts=new Map();
 for(const reel of inventory.reels){
  if(!reel.collections?.includes(name))continue;
  const match=String(reel.url).match(/^https?:\/\/(?:www\.)?instagram\.com\/(?:reels?|p)\/([A-Za-z0-9_-]+)(?:[/?#]|$)/i);
  if(!match||gifts.has(match[1]))continue;
  const title=String(reel.title||reel.description||reel.caption||'Instagram gift').trim().slice(0,120)||'Instagram gift';
  gifts.set(match[1],{url:'https://www.instagram.com/reel/'+match[1]+'/',title});
 }
 return [...gifts.values()];
}
