import {strictJSON} from './strict-json.mjs'
import {hostname} from 'node:os'

export function ownerState(text){
 if(text===null)return 'Absent'
 try{
  const {host,pid,id}=strictJSON(text)
  if(host!==hostname()||!id||!Number.isSafeInteger(pid)||pid<1)return 'Unknown'
  try{process.kill(pid,0);return 'Active'}catch(e){return e.code==='ESRCH'?'Stopped':'Unknown'}
 }catch{return 'Unknown'}
}
