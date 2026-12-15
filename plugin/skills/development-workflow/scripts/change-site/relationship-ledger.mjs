import {privacyIssues} from './privacy-text.mjs'
export const outcomes=['accepted','rejected']
const fields=['key','fingerprint','status','actor','reason']
const clean=(s,max)=>typeof s==='string'&&s.trim()&&s.length<=max&&!/[\u0000-\u001f\u007f]/.test(s)&&!privacyIssues(s).length
export function ledger(rows){
 if(!Array.isArray(rows))throw Error('Expected a JSON array of relationship decisions.')
 const map=new Map()
 for(const [i,row] of rows.entries()){
  if(!row||typeof row!=='object'||Array.isArray(row)||Object.keys(row).some(k=>!fields.includes(k))||
   typeof row.key!=='string'||!/^REL-[a-f0-9]{32}$/.test(row.key)||
   typeof row.fingerprint!=='string'||!/^[a-f0-9]{64}$/.test(row.fingerprint)||
   !outcomes.includes(row.status)||!clean(row.actor,120)||!clean(row.reason,1024))
   throw Error('Invalid relationship decision at row '+(i+1)+'. Check key, fingerprint, status, actor and reason. Omit private data.')
  if(map.has(row.key))throw Error('Duplicate relationship decision at row '+(i+1)+'.')
  map.set(row.key,row)
 }
 return map
}
