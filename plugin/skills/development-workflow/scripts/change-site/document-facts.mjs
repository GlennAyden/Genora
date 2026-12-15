import {createHash} from 'node:crypto'
import MarkdownIt from 'markdown-it'
import {frontMatter} from './content-language.mjs'

// Compare the author's declarations, independently of the graph fingerprints.
// Runtime evidence, derived state and a touched file are not documentation.
const metadata=new Set([
 'at','updatedAt','createdAt','expiresAt','revision','designRevision','hash','sha256','codeHash','fingerprint',
 'evidence','evidenceIds','tests','proof','status','reviewStatus','designStatus','approval','captured','captureMeta',
 'actual','actualAssetId','before','beforeAssetId','codePrototype','prototypeHistory','prototypeState','prototypeReason',
 'docId','documentation'
])
const unordered=new Set(['featureIds','moduleIds','roleIds','goalIds','layerIds','componentIds','criterionIds',
 'entityIds','screenIds','endpointIds','serviceIds','relatedIds','dependsOn','expectedStates','tokenNames'])
const compact=text=>text.normalize('NFC').replace(/\s+/gu,' ').trim()
// Parse tokens only. Comments, markup and example code blocks do not count as prose.
const markdown=new MarkdownIt({html:true})
const visible=token=>compact((token.children||[]).map(child=>
 ['text','code_inline'].includes(child.type)?child.content:['softbreak','hardbreak'].includes(child.type)?' ':'').join(''))

const descriptive=new Set(['name','title','label','scope','description','problem','text','note','goal','outcome','rules','expected','risks'])
function canonical(value,field){
 if(typeof value==='string'){
  const clean=compact(value)
  return descriptive.has(field)&&/[\x60*_\[<~]/.test(clean)?visible(markdown.parseInline(clean,{})[0]):clean
 }
 if(Array.isArray(value)){
  const items=value.map(v=>canonical(v))
  return unordered.has(field)?items.sort():items
 }
 if(!value||typeof value!=='object')return value
 return Object.fromEntries(Object.keys(value).sort().filter(key=>!metadata.has(key)).map(key=>[key,canonical(value[key],key)]))
}

// Only a single explicit owner may claim otherwise unassigned prose. In a
// shared document an ID heading binds its own section, never a nearby one.
function proseById({docs=[],entries=[],nodes,texts}){
 const prose=new Map()
 if(!texts?.size)return prose
 const paths=new Map(docs.map(d=>[d.id,d.path])),owners=new Map(),explicit=new Map()
 function add(map,path,id){
  if(!path||!texts.has(path))return
  if(!map.has(path))map.set(path,new Set())
  map.get(path).add(id)
 }
 for(const {id,source} of entries){
  const node=nodes.get(id)
  if(!node||node.type==='documents')continue
  add(owners,source,id)
  const {docId,documentation}=node.item
  const path=paths.get(docId)||paths.get(documentation)||documentation
  if(path){
   add(owners,path,id)
   add(explicit,path,id)
  }
 }
 for(const path of [...owners.keys()].sort()){
  const ids=owners.get(path)
  const raw=texts.get(path)
  const sole=ids.size===1&&explicit.get(path)?.size===1?[...ids][0]:null
  const tokens=markdown.parse(raw.slice(frontMatter(raw).length),{})
  let target=sole
  for(const [i,t] of tokens.entries()){
   if(t.type!=='inline')continue
   const line=visible(t)
   if(tokens[i-1]?.type==='heading_open'){
    if(t.level!==1){target=null;continue}
    const matches=new Set((line.match(/[\w-]+/g)||[]).filter(id=>nodes.has(id)||/^[A-Z][A-Z0-9_]*-\d/.test(id)))
    const [id]=matches
    target=!matches.size?sole:matches.size===1&&ids.has(id)&&
     (line===id||line.startsWith(id+' ')||line.startsWith(id+':')||line.includes('['+id+']'))?id:null
    continue
   }
   if(!target||!line)continue
   if(!prose.has(target))prose.set(target,[])
   prose.get(target).push(line)
  }
 }
 return prose
}

// Pass inventory's transient Markdown map here, never into the persisted
// payload. Only validated IDs and fixed-length digests leave this function.
const digest=text=>createHash('sha256').update(text).digest('hex')
export function documentFacts(m,inv){
 const prose=inv.prose?proseById(inv):new Map(),facts=[]
 const sources=new Map()
 for(const {targetId,path} of m.codeLayout?.sources||[]){
  if(!sources.has(targetId))sources.set(targetId,[])
  sources.get(targetId).push(path)
 }
 for(const [id,{type,item}] of inv.nodes){
  if(type==='documents'||!/^[\w-]{1,160}$/.test(id))continue
  const record=canonical(item)
  if(type==='endpoints')delete record.state
  const text=prose.get(id)?.join(' ')
  if(text)Object.defineProperty(inv.prose,id,{value:digest(text),enumerable:true,writable:true,configurable:true})
  facts.push([id,digest(JSON.stringify([type,record,sources.get(id)?.sort()]))])
 }
 return Object.fromEntries(facts.sort(([a],[b])=>a<b?-1:a>b?1:0))
}
