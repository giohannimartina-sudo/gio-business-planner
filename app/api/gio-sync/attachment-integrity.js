// A previously confirmed missing receipt must not block unrelated work,
// but a filename alone is not consent for another booking or occurrence.
function canonical(value) {
  if (Array.isArray(value)) return '['+value.map(canonical).join(',')+']';
  if (value && typeof value === 'object') return '{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+canonical(value[k])).join(',')+'}';
  return JSON.stringify(value);
}
function missingSignatures(payload) {
  const missing=[];
  for (const k of ['projecten','materiaal','uitgaven']) {
    for (const x of (Array.isArray(payload?.[k])?payload[k]:[])) {
      if (!x || typeof x !== 'object' || Array.isArray(x)) continue;
      for (const [name,field] of [['pdfNaam','pdf'],['bonNaam','bon']]) {
        if (!String(x[name]??'').trim()) continue;
        const value=x[field],comma=typeof value==='string'?value.indexOf(','):-1;
        if (typeof value==='string'&&value.startsWith('data:')&&comma>=0&&value.slice(comma+1).trim()) continue;
        const identity={...x};delete identity[field];
        missing.push(canonical([k,field,identity]));
      }
    }
  }
  return missing;
}
export function preservesKnownMissingAttachments(previous, next) {
  const known=new Map();
  for(const key of missingSignatures(previous))known.set(key,(known.get(key)||0)+1);
  for(const key of missingSignatures(next)){
    const n=known.get(key)||0;
    if(!n)return false;
    known.set(key,n-1);
  }
  return true;
}
