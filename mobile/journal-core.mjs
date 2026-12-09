export function validReflection(v){return typeof v==='string'?!!v.trim():!!v&&['audio','video'].includes(v.kind)&&typeof v.uri==='string'&&v.uri.startsWith('file://')&&v.uri.length>7;}
export function startReflection(s,id,value){const q=s.active.find(q=>q.id===id);if(!q||q.before||!validReflection(value))throw Error('Complete a before reflection');q.before=value;}
export function addPhoto(s,id,photo){const q=s.active.find(q=>q.id===id)||s.history.find(q=>q.id===id);if(!q||typeof photo.uri!=='string'||!photo.uri.startsWith('file://'))throw Error('Invalid quest photo');q.photos=[...(q.photos||[]),photo];}
export function removePhoto(s,id,uri){const q=s.active.find(q=>q.id===id)||s.history.find(q=>q.id===id);if(q)q.photos=(q.photos||[]).filter(p=>p.uri!==uri);}
