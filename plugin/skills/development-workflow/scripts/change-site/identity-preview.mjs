import {readFileSync} from 'node:fs'
import {posix,join} from 'node:path'

export function markdownReferences(root,path){
 const body=readFileSync(join(root,path),'utf8').replace(/^(?:`{3}|~{3})[^\n]*\n[\s\S]*?^(?:`{3}|~{3})[^\n]*/gm,'').replace(/^---\r?\n[\s\S]*?\n---/,'')
 const links=[]
 for(const [,raw] of body.matchAll(/\]\(<?([^<>\n)#?]+\.md)(?=[>#?)])/gi)){
  if(/^(?:[a-z]+:|\/)/i.test(raw))continue
  let key
  try{key=posix.join(posix.dirname(path),decodeURIComponent(raw))}catch{}
  links.push({key,raw})
 }
 return {body,links}
}
const packageOf=path=>path?.match(/^changes\/[^/]+/i)?.[0]||posix.dirname(path||'.')
const protectedTypes=new Set(['events','history','decisions','releases','runs','evidence','findings','incidents','lessons','revisions'])
export function previewIdentity(inv,values){
 const old=values.index?.entries||[],docs=inv.docs||[],moves=[],removals=[]
 const current=new Map(inv.entries.map(x=>[x.id,x])),priorDocs=new Map(old.filter(x=>x.type==='documents'&&typeof x.source==='string').map(x=>[x.id,x]))
 const byId=new Map(docs.map(x=>[x.id,x])),added=docs.filter(x=>!priorDocs.has(x.id))
 const used=new Map()
 for(const x of old){
  const next=current.get(x.id)
  if(protectedTypes.has(x.type)&&(!next||x.type!==next.type||next.hash!==x.hash))
   removals.push({type:x.type,id:x.id,source:x.source,hash:x.hash,action:next&&x.type===next.type?'Revised':'Removed'})
 }
 const history=[...inv.historyHashes||[]]
 for(const [i,hash] of (values.revisions?.historyHashes||[]).entries()){
  const k=history.indexOf(hash)
  if(k!==-1)history.splice(k,1)
  else removals.push({type:'history',id:'history['+i+']',hash,action:'Removed'})
 }
 const edges=values.relations?.links||[]
 const evidence=new Set(inv.links.filter(x=>x.field==='evidenceIds').map(x=>JSON.stringify([x.from,x.to])))
 for(const {from,to,field} of edges)if(field==='evidenceIds'&&!evidence.has(JSON.stringify([from,to])))
  removals.push({type:'evidence link',id:from+' → '+to,action:'Removed'})
 for(const x of priorDocs.values()){
  const pinned=byId.get(x.id)
  if(pinned?.path===x.source)continue
  const candidates=pinned?[pinned]:added.filter(d=>inv.matchesDocument?.(x,d.hash))
  if(!candidates.length)continue
  for(const d of candidates)used.set(d.id,(used.get(d.id)||0)+1)
  const links=edges.filter(r=>r.from===x.id||r.to===x.id).map(r=>r.from===x.id?r.to:r.from)
  moves.push({id:x.id,from:x.source,package:packageOf(x.source),state:pinned?'Stable ID':'Review',links,references:[],
   candidates:candidates.map(d=>({id:d.id,path:d.path,package:packageOf(d.path)}))})
 }
 if(moves.length){
  const paths=new Map(moves.map(x=>[x.from,x]))
  for(const move of moves)if(move.state==='Review'){
   const [first]=move.candidates
   if(move.candidates.length===1&&used.get(first.id)===1)move.suggestedGenoraId=move.id
   else move.state='Ambiguous'
  }
  if(inv.root)for(const d of docs)for(const {key} of markdownReferences(inv.root,d.path).links){
   const move=paths.get(key)
   if(move&&!move.references.includes(d.path))move.references.push(d.path)
  }
 }
 return {moves,removals}
}
