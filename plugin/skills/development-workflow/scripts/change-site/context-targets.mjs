import {resolvePackage} from './package-alias.mjs'

const tokens=text=>text.toLowerCase().match(/[\p{L}\d_]+(?:[.-][\p{L}\d_]+)*/gu)||[]
const structured=/^(?:[a-z]+[-_])?[\w.-]*\d[\w.-]*$/i
const strong=/^(?:[a-z]+[-_]\d[\w.-]*|[a-z]{1,5}\d+|[a-z]+-[a-z]+\d[\w.-]*)$/i
const packageOf=path=>path.match(/^changes\/([^/]+)\//i)?.[1]
export const veto=/\b(?:do not release|hold release|must not|tunda(?:kan)?|ditunda|jangan rilis|belum disetujui|blocked|no.go|release veto|dilarang|tidak boleh dirilis)\b/i

// Resolve each target independently. Multiple different IDs are a union.
// Never choose silently between two definitions of the same ID.
export function targets(all,files,query,explicit,chosen,unknown){
 const words=new Set(tokens(query))
 const phrase=' '+[...tokens(query)].join(' ')+' '
 const groups=new Map(),names=[],ids=new Set(),packages=new Set(),picked=new Set()
 const dirs=[...new Set(files.map(f=>packageOf(f.name)).filter(Boolean))]
 for(const file of files){
  for(const p of all.get(file.name)){
   const id=p.item?.id??p.title?.split(/\s+/)[0]
   if(typeof id!=='string'||!id)continue
   const key=id.toLowerCase()
   if(words.has(key)&&(p.item||structured.test(key))){
    if(!groups.has(key))groups.set(key,[])
    groups.get(key).push({id,p,file})
   }
   const name=p.item?.name
   if(typeof name==='string'&&name.trim()&&phrase.includes(' '+tokens(name).join(' ')+' '))names.push({id,p,file,name})
  }
 }
 let attempted=false
 function resolve(matches){
  attempted=true
  const candidates=matches.filter(h=>!explicit||chosen.includes(h.file.domain))
  if(!candidates.length)unknown.add('ID di luar filter domain · '+matches.map(h=>h.id+' @ '+h.file.domain).join(', '))
  else if(candidates.length>1)unknown.add('ID ambigu · '+candidates.map(h=>h.id+' @ '+h.file.name+':'+h.p.line).join(', '))
  else{ids.add(candidates[0].id);picked.add(candidates[0].p)}
 }
 for(const key of words){
  const hits=groups.get(key)||[],records=hits.filter(x=>x.p.item)
  if(records.length){resolve(records);continue}
  if(key.startsWith('chg-')||dirs.some(x=>x.toLowerCase()===key)){
   let folder
   try{folder=resolvePackage(dirs,key)}catch(e){attempted=true;unknown.add(e.message);continue}
   if(folder){
    attempted=true
    packages.add(folder)
    continue
   }
  }
  if(hits.length){resolve(hits);continue}
  if(strong.test(key)&&!files.some(f=>f.id?.toLowerCase()===key)){
   attempted=true
   const mentions=files.filter(f=>!explicit||chosen.includes(f.domain)).flatMap(f=>all.get(f.name))
    .filter(p=>!p.item&&tokens(p.text).includes(key))
   for(const p of mentions)picked.add(p)
   unknown.add('ID tidak ditemukan · '+key.toUpperCase()+(mentions.length?' · rujukan teks saja, periksa definisi':''))

  }
 }
 if(!attempted&&names.length){
  const best=Math.max(...names.map(x=>x.name.length))
  resolve(names.filter(x=>x.name.length===best))
 }
 for(const folder of packages){
  let found=false
  for(const file of files)if(packageOf(file.name)===folder&&(!explicit||chosen.includes(file.domain))){
   found=true
   for(const p of all.get(file.name))picked.add(p)
  }
  if(!found)unknown.add('ID di luar filter domain · '+folder)
 }
 return {attempted,picked,ids,packages}
}

export function protectContext(all,picked,ids){
 const refs=new Set([...ids].map(id=>id.toLowerCase()))
 const rows=[]
 for(const [file,parts] of all)for(const p of parts){
  if(p.item)rows.push(p)
  else if(/^(?:validation|operations|changes)(?:\.md|\/)/i.test(file)&&veto.test(p.text))picked.add(p)
 }
 // Follow the evidence chain without recursively pulling every consumer.
 const kinds=['requirements','criteria','cases','runs','findings','decisions','constraints','evidence']
 for(const kind of kinds)for(const p of rows){
  if(p.kind!==kind)continue
  if(!refs.has(p.item.id?.toLowerCase?.())&&!Object.entries(p.item).some(([field,value])=>
    /(?:Ids?|^decision|^requirement)$/.test(field)&&[value].flat().some(v=>typeof v==='string'&&refs.has(v.toLowerCase()))))continue
  picked.add(p)
  if(typeof p.item.id==='string')refs.add(p.item.id.toLowerCase())
  for(const id of [p.item.decision,...(Array.isArray(p.item.evidenceIds)?p.item.evidenceIds:[])])if(typeof id==='string')refs.add(id.toLowerCase())
 }
}
