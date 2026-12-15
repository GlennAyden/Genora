import {basename,dirname} from 'node:path'
import {sourcePathResolver} from './scan-cases.mjs'
import {checksums} from './source-parity.mjs'
import {sourceAllowed} from './source-policy.mjs'
import {discoveryPath,discoveryReader} from './test-sources.mjs'

const safe=path=>typeof path==='string'&&path.includes('/')&&!path.includes('#')&&
 discoveryPath(path)&&sourceAllowed(path,'checkpoint')

// Resolve in both directions within the two existing inventories. Never
// search the filesystem for a matching basename or use a digest as an ID.
export function impactAliases(root,inv,paths,selected,limits){
 const records=new Map(inv.entries.filter(e=>e.type==='code'&&safe(e.source)).map(e=>[e.source,e.hash]))
 if(!records.size||!inv.root)return []
 const resolveRecord=sourcePathResolver(records.keys())
 const choices=selected.filter(safe)
 const permitted=new Set(choices),resolveCheckout=sourcePathResolver(choices)
 const results=[]
 let inspect,original
 for(const checkout of paths){
  if(records.has(checkout)||!safe(checkout))continue
  if(results.length>=256){limits.add('Checkout alias comparison reached its file limit.');break}
  const match=resolveRecord(checkout)
  if(match.status==='missing')continue
  function skip(status){
   results.push({checkout,status})
   limits.add('Some checkout paths lack a unique, verified recorded equivalent. Their static candidates remain separate.')
  }
  if(!match.path){skip('ambiguous');continue}
  if(!permitted.has(checkout)){skip('outside inventory');continue}
  const recorded=match.path
  if(resolveCheckout(recorded).path!==checkout){skip('ambiguous');continue}
  const hash=records.get(recorded)
  if(!/^[a-f0-9]{64}$/.test(hash)){skip('unverified');continue}
  try{
   inspect??=discoveryReader(root,{bytes:true})
   original??=discoveryReader(basename(inv.root)==='.room'?dirname(inv.root):inv.root,{bytes:true})
   const left=checksums(original(recorded)),right=checksums(inspect(checkout))
   if(left.actual!==hash){skip('unverified');continue}
   if(hash===right.actual)results.push({checkout,recorded,status:'exact'})
   else if(left.normalized&&left.normalized===right.normalized)results.push({checkout,recorded,status:'equivalent'})
   else skip('changed')
  }catch{
   skip('unreadable')
  }
 }
 return results
}
