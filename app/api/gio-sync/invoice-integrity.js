// Preserve existing historical invoices, final invoices and their recorded
// payments at the same optimistic-concurrency boundary as the cloud write.
// This is not a full accounting ledger or a substitute for DB-level controls.
const arr=value=>Array.isArray(value)?value:[];
const id=value=>value==null||!String(value).trim()||['undefined','null'].includes(String(value).trim().toLowerCase())?null:String(value);
function canonical(value){
  if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';
  if(value&&typeof value==='object')return '{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+canonical(value[k])).join(',')+'}';
  return JSON.stringify(value);
}
function groups(rows){const out=new Map();for(const row of rows){const key=id(row?.id);if(key!==null)out.set(key,[...(out.get(key)||[]),row]);}return out;}
function containsRecords(before,after){
  const counts=new Map();for(const row of after){const key=canonical(row);counts.set(key,(counts.get(key)||0)+1);}
  for(const row of before){const key=canonical(row),n=counts.get(key)||0;if(!n)return false;counts.set(key,n-1);}
  return true;
}
function unchangedInvoice(before,after){
  const {historie:oldHistory,...oldFields}=before;
  const {historie:newHistory,...newFields}=after;
  if(canonical(oldFields)!==canonical(newFields))return false;
  // The existing UI adds newest entries first. Old history must remain intact.
  if(!Array.isArray(oldHistory)&&oldHistory!=null)return canonical(oldHistory)===canonical(newHistory);
  const old=arr(oldHistory),next=arr(newHistory);
  if(newHistory!=null&&!Array.isArray(newHistory))return false;
  return next.length>=old.length&&canonical(next.slice(next.length-old.length))===canonical(old);
}
export function preservesProtectedInvoices(before,after){
  const old=arr(before?.facturen),next=arr(after?.facturen),oldPayments=arr(before?.klantBetalingen),nextPayments=arr(after?.klantBetalingen);
  const oldGroups=groups(old),nextGroups=groups(next),paidIds=new Set(oldPayments.map(p=>id(p?.factuurId)).filter(Boolean));
  const historical=[],protectedIds=new Set();
  for(const row of old){
    const key=id(row?.id);
    // Legacy summary, malformed or duplicate ID: preserve the entire record.
    if(key===null||oldGroups.get(key)?.length!==1||!Array.isArray(row?.regels)||!(row?.nummer||row?.factuurnummer)){
      historical.push(row);if(key!==null)protectedIds.add(key);continue;
    }
    if(String(row.status||'').trim().toLowerCase()==='concept'&&!paidIds.has(key))continue;
    protectedIds.add(key);
    const matches=nextGroups.get(key)||[];
    if(matches.length!==1||!unchangedInvoice(row,matches[0]))return false;
  }
  if(!containsRecords(historical,next))return false;
  // Do not allow extra ambiguous copies of a protected historical identifier.
  for(const key of protectedIds)if((oldGroups.get(key)||[]).length!==(nextGroups.get(key)||[]).length)return false;
  return containsRecords(oldPayments.filter(p=>protectedIds.has(id(p?.factuurId))),nextPayments);
}
