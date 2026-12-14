import {hash} from './context-lib.mjs'

// Only store opaque keys, positions and digests. The original document is
// always read again. Do not copy content or source paths into another index.
function identity(p){
 return hash(JSON.stringify(p.item?.id?['record',p.kind,p.item.id]:[p.kind||'heading',p.title]))
}
export function sectionDelta(parts,previous,delta){
 const keys=parts.map(identity),lines=parts.map(p=>p.line)
 const state={keys,lines,parts:parts.map(p=>p.sha)}
 const complete=reason=>({state,emit:parts,reason,removed:[],moved:[]})
 if(!delta||!previous)return complete()
 if(!Array.isArray(previous.keys)||previous.keys.length!==previous.parts?.length||previous.lines?.length!==previous.keys.length)
  return complete('Format cache lama. Baca ulang pilihan.')
 const old=previous.keys
 if(new Set(keys).size!==keys.length||new Set(old).size!==old.length){
  if(JSON.stringify(previous.parts)===JSON.stringify(state.parts)&&JSON.stringify(keys)===JSON.stringify(old))return {...complete(),emit:[]}
  return complete('Identitas bagian berulang. Periksa ulang pilihan.')
 }
 const before=new Map(old.map((key,i)=>[key,i])),now=new Set(keys)
 const removed=old.flatMap((key,i)=>now.has(key)?[]:[previous.lines[i]])
 const order=old.filter(key=>now.has(key))
 const moved=[],emit=[]
 let n=0
 for(const [i,key] of keys.entries()){
  const j=before.get(key)
  const shift=j!==undefined&&order[n++]!==key
  if(shift)moved.push([previous.lines[j],lines[i]])
  if(j===undefined||shift||previous.parts[j]!==parts[i].sha)emit.push(parts[i])
 }
 return {state,emit,removed,moved}
}

// Reuse inventory, including evidence files and mapped source dependencies.
// A plain Markdown folder can be routed even when the model is unavailable.
export async function dependencyState(root,selection,files){
 try{
  const {project}=await import('./project.mjs')
  const {inventory}=await import('./inventory.mjs')
  const input=project(root),inv=inventory(input,input.render())
  const byName=new Map(files.map(f=>[f.name,f]))
  if(inv.docs.some(d=>byName.get(d.path)?.sha!==d.hash))throw Error('Source changed')
  const relevant=new Set()
  for(const parts of selection.values())for(const p of parts)if(p.item?.id)relevant.add(p.item.id)
  const stamps=new Map()
  for(const x of inv.entries){
   if(x.type==='documents')continue
   if(!stamps.has(x.type))stamps.set(x.type,[])
   stamps.get(x.type).push([x.id,x.hash])
  }
  return {revision:inv.revision,coverage:stamps.has('code')?'mapped':'unknown',
   selected:hash(JSON.stringify([...relevant].sort().map(id=>[id,inv.fingerprints[id]]))),
   kinds:Object.fromEntries([...stamps].map(([kind,rows])=>[kind,hash(JSON.stringify(rows))]))}
 }catch{return {coverage:'unavailable'}}
}
export function dependencyNotice(before,now){
 if(!now?.revision||!before?.revision)return 'Revisi proyek belum dapat dibandingkan. Periksa sumber, kode dan bukti.'
 const notices=[]
 if(before.revision!==now.revision){
  const keys=new Set([...Object.keys(before.kinds||{}),...Object.keys(now.kinds)])
  const changed=[...keys].filter(k=>before.kinds?.[k]!==now.kinds[k])
  notices.push('Revisi proyek berubah · '+(changed.join(', ')||'dokumen atau konfigurasi')+'. Periksa diff dan bukti terkait.')
  if(before.selected!==now.selected)notices.push('Pemetaan atau dependensi pilihan berubah. Periksa lookup dan impact.')
 }
 if(now.coverage!=='mapped')notices.push('Cakupan kode belum diketahui. Periksa diff repositori.')
 else notices.push('Cakupan kode hanya yang dipetakan.')
 return notices.join(' ')
}
