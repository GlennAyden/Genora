import {targets,protectContext} from './context-targets.mjs'
import {strictJSON} from './strict-json.mjs'
import {posix} from 'node:path'
import MarkdownIt from 'markdown-it'
import {blockType} from './project.mjs'
import {hash} from './context-lib.mjs'

const md=new MarkdownIt()
export const words=x=>x.toLowerCase().match(/[\p{L}\d_-]+/gu)||[]
const guard=/\b(contract|kontrak|kriteria|izin|akses|keamanan|risiko|risk|acceptance|constraint|batasan|security|privacy|otorisasi|api|schema|validasi|dependencies|prasyarat|rollback|bukti|evidence|gagal|failed|REQ[-_]|AC[-_])/i
const ids=/\b(?:REQ|AC|TASK|ADR|SCREEN|SCR|FEAT|API|BUG|TC|RISK|DEC|EVD|EV|CST)[-_][\w-]+/gi
const slug=s=>s.normalize('NFC').toLowerCase().trim().replace(/[^\p{L}\p{N}\s_-]/gu,'').replace(/\s+/g,'-')

// Split embedded Studio data into addressable records without changing the
// indexed source or the bytes used for --full / explicit --include.
function projectPart(file,p,unknown){
 if(!/(?:genora|gramework)-(?:canvas|data|baseline)/.test(p.text))return [p]
 const lines=p.text.split('\n'),records=[]
 function add(item,kind,line){
  if(!item||typeof item!=='object')return
  const {views,actions,...value}=item
  if(Array.isArray(views))value.viewCount=views.length
  if(Array.isArray(actions))value.actions=actions.map(({id,label,to,api})=>({id,label,to,api}))
  const text=kind+' · '+JSON.stringify(value)
  records.push({title:p.title,text,line,sha:hash(JSON.stringify([kind,item])),item,kind})
  for(const child of [...(Array.isArray(views)?views:[]),...(Array.isArray(actions)?actions:[])])if(child?.id)add(child,'detail',line)
 }
 for(const t of md.parse(p.text,{})){
  const kind=t.type==='fence'&&!t.level&&blockType(t.info)
  if(!kind)continue
  const [start,end]=t.map,line=p.line+start
  lines.fill('',start,end)
  if(kind==='baseline')continue
  try{
   const data=strictJSON(t.content,file.name,line)
   if(kind==='canvas')for(const item of data)add(item,'screens',line)
   else for(const [key,value] of Object.entries(data)){
    if(Array.isArray(value))for(const item of value)add(item,key,line)
    else if(value&&typeof value==='object')add(value,key,line)
    else if(value!=null)add({[key]:value},key,line)
   }
  }catch(e){unknown.add(e.code==='DUPLICATE_KEY'?e.message:file.name+':'+line+' (invalid Studio data)')}
 }
 const text=lines.join('\n').trim()
 if(text)records.unshift({...p,text,sha:hash(text)})
 return records
}

export function routeContext(files,{query,chosen,explicit,include=[],full=false}){
 let terms=[...new Set(words(query))]
 const unknown=new Set(),picked=new Set()
 const whole=full||!terms.length&&!explicit
 const all=new Map(),ranked=[]
 for(const file of files){
  const direct=whole||include.includes(file.name)||/^AGENTS\.md$/i.test(file.name)
  const parts=direct?file.parts:file.parts.flatMap(p=>projectPart(file,p,unknown))
  all.set(file.name,parts)
 }
 const match=!whole&&query?targets(all,files,query,explicit,chosen,unknown):null
 for(const p of match?.picked||[])picked.add(p)
 for(const file of files){
  const parts=all.get(file.name)
  const direct=whole||include.includes(file.name)||/^AGENTS\.md$/i.test(file.name)
  const allowed=chosen.includes(file.domain)||!explicit&&file.domain==='Lainnya'
  for(const p of parts){
   if(!direct&&match?.attempted)continue
   if(direct||allowed&&!terms.length){picked.add(p);continue}
   if(!allowed&&(explicit||p.item?.id!==query))continue
   const name=String(p.item?.name||'').toLowerCase()
   const exact=p.item?.id===query||file.id===query&&!p.item
   // Distinguish a Markdown definition from mentions in indexes and sub-IDs.
   const definition=!p.item&&/^[\w-]*\d[\w.-]*$/.test(query)&&
    p.title.split(/\s+/)[0].toLowerCase()===query.toLowerCase()
   const bag=new Set(words(p.text))
   const score=terms.filter(t=>bag.has(t)).length
   if(exact||score)ranked.push({p,score:exact?Infinity:definition?terms.length+2:name===query.toLowerCase()?terms.length+1:score,exact})
  }
 }
 ranked.sort((a,b)=>b.score-a.score)
 const best=ranked[0]?.score
 const matches=ranked.filter(r=>r.score===best)
 // Weak term matches are orientation only. Never truncate direct contracts
 // or follow the dependency graph of every linked document recursively.
 for(const {p} of matches[0]?.exact?matches:matches.slice(0,6))picked.add(p)
 if(!match?.attempted&&!ranked.length&&!whole&&query&&/^[A-Z]+[-_]?\d+$/i.test(query))unknown.add('ID tidak ditemukan · '+query)
 const refs=new Set(),related=new Set()
 // A short registered ID can also identify a contract row in a change plan.
 const exactId=match?.ids.values().next().value||matches.find(r=>r.exact)?.p.item?.id
 const roots=new Set([...(match?.ids||[])].map(x=>x.toLowerCase()))
 const recordRoots=new Set([...(match?.picked||[])].filter(p=>typeof p.item?.id==='string'&&roots.has(p.item.id.toLowerCase())).map(p=>p.item.id.toLowerCase()))
 // Keep siblings under the requested definition without matching parent indexes.
 for(const parts of all.values()){
  let level=0
  for(const p of parts){
   if(p.item)continue
   const depth=p.text.match(/^(#{1,6})\s/)?.[1].length||1
   if(level&&depth<=level)level=0
   if(match?.picked.has(p)&&roots.has(p.title.split(/\s+/)[0].toLowerCase()))level=depth
   else if(level&&words(p.text).some(word=>roots.has(word)))related.add(p)
  }
 }
 for(const id of recordRoots)if(/\d/.test(id))refs.add(id)
 if(!whole&&picked.size)protectContext(all,related,match?.ids||[])
 for(const [name,parts] of all)for(const p of parts){
  if(!picked.has(p)||match?.packages.size&&match.picked.has(p)&&!p.item)continue
  for(const id of p.text.match(ids)||[])refs.add(id.toLowerCase())
  if(p.item)for(const [field,value] of Object.entries(p.item)){
   if(!/(?:Id|Ids|^requirement|^depends)$/.test(field))continue
   for(const id of [value].flat())if(typeof id==='string')refs.add(id.toLowerCase())
  }
  for(const [,link,fragment] of p.text.matchAll(/\]\(<?([^#<>\n)]+\.md)(?:#([^)>]*))?>?\)/gi)){
   let target,anchor
   try{
    target=posix.join(posix.dirname(name),decodeURIComponent(link))
    anchor=decodeURIComponent(fragment||'').toLowerCase()
   }catch{unknown.add('Tautan tidak valid');continue}
   const dest=all.get(target)
   if(!dest){unknown.add(link);continue}
   const hits=dest.filter(x=>anchor?slug(x.title)===anchor:!x.item&&guard.test(x.text))
   if(anchor&&!hits.length)unknown.add(link+'#'+fragment)
   for(const hit of hits)related.add(hit)
  }
 }
 // Prefer the defining heading or record over incidental references in large indexes.
 const candidates=new Map(),excerpts=new Map()
 for(const parts of all.values())for(const p of parts){
  if(!refs.size)break
  const keys=p.item?[String(p.item.id).toLowerCase()]:new Set(words(p.text))
  for(const key of keys)if(refs.has(key)){
   if(!candidates.has(key))candidates.set(key,{primary:[],mentions:[]})
   const entry=candidates.get(key)
   if(p.item||p.title.split(/\s+/)[0].toLowerCase()===key)entry.primary.push(p)
   else if(!picked.has(p))entry.mentions.push(p)
  }
 }
 for(const [id,{primary,mentions}] of candidates){
  for(const p of primary)related.add(p)
  // The queried object itself cannot replace criteria stored in its referring plan.
  if(primary.length&&!recordRoots.has(id))continue
  if(mentions.length<=6){for(const p of mentions)related.add(p);continue}
  // Without a unique primary source, retain each matching row and flag omitted context.
  unknown.add(id+' (matching lines only, expand with --include or --full)')
  for(const p of mentions){
   if(related.has(p))continue
   const lines=p.text.split('\n').filter(line=>words(line).includes(id))
   if(!excerpts.has(p))excerpts.set(p,new Set())
   for(const line of lines)excerpts.get(p).add(line)
  }
 }
 for(const p of related)picked.add(p)
 for(const [name,parts] of all)all.set(name,parts.map(p=>{
  if(!excerpts.has(p)||picked.has(p))return p
  const text=[p.title,...excerpts.get(p)].join('\n')
  const excerpt={...p,text,sha:hash(text)}
  picked.add(excerpt)
  return excerpt
 }))
 const selected=new Map([...all].map(([name,parts])=>[name,parts.filter(p=>picked.has(p))]))
 return {selected,unknown,exact:exactId,whole,targets:[...roots,...(match?.packages||[])]}
}
