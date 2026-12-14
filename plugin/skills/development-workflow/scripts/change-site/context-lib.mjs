import {sourceAllowed} from './source-policy.mjs'
import {measurements} from './context-history.mjs'
import {strictJSON} from './strict-json.mjs'
import {encode} from 'gpt-tokenizer/encoding/o200k_base'
import {randomUUID,createHash} from 'node:crypto'
import {readFileSync,realpathSync,existsSync,readdirSync,mkdirSync,writeFileSync,renameSync,unlinkSync} from 'node:fs'
import {join,relative,isAbsolute,basename,dirname,resolve} from 'node:path'
import {homedir} from 'node:os'
export const hash=x=>createHash('sha256').update(x).digest('hex')
export const tokens=x=>encode(x,{disallowedSpecial:new Set()}).length
export const read=f=>readFileSync(f,'utf8').replace(/^\uFEFF/,'')
import {domains as keys,discover,documentId} from './document-sources.mjs'
export const domains=keys.map(x=>x[0].toUpperCase()+x.slice(1))
export const meta=root=>join(homedir(),'.genora','context-v1',hash(realpathSync(root)))
export function local(root,f){
 const path=realpathSync(resolve(root,f)),r=relative(root,path)
 if(r.startsWith('..')||!sourceAllowed(r))throw Error('Sumber di luar lingkup')
 return path
}
export function partition(body){
 const rows=body.split('\n'),parts=[]
 let code='',start=0,title='Awal'
 function push(end){
 const text=rows.slice(start,end).join('\n')
 if(text.trim())parts.push({title,line:start+1,text,sha:hash(text)})
 }
 rows.forEach((r,i)=>{
 const fence=r.match(/^ {0,3}(`{3,}|~{3,})/)
 if(fence){if(!code)code=fence[1];else if(fence[1].startsWith(code))code='';return}
 if(code)return
 const h=r.match(/^ {0,3}#{1,6}\s+(.+)/)
 if(h){push(i);title=h[1].trim();start=i}
 })
 push(rows.length)
 return parts
}
export function domainFor(name,owner){
 if(owner)return domains[keys.indexOf(owner)]||'Lainnya'
 const base=name.toLowerCase().replaceAll('\\','/').split('/')[0].replace(/\.md$/,'')
 return domains.find(d=>d.toLowerCase()===base)||'Lainnya'
}
export function index(root,manifest=discover(root)){
 return [...manifest.rows].sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0).map(({path:name,domain})=>{
  const body=read(local(root,name)),parts=partition(body)
  if(!parts.length)parts.push({title:name,line:1,text:body,sha:hash(body)})
  return {name,id:documentId(name,body),domain:domainFor(name,domain),sha:hash(body),body,parts}
 })
}
export function store(root,key,data,expected){
 const folder=meta(root);mkdirSync(folder,{recursive:true})
 const target=join(folder,key+'.json'),tmp=target+'.'+randomUUID(),lock=target+'.lock'
 const owner=randomUUID()
 try{writeFileSync(lock,owner,{flag:'wx',mode:0o600})}
 catch(e){throw Error('Task cache busy or unavailable. Check the writer and retry. '+lock,{cause:e})}
 try{
  const prior=load(root,key)
  if(expected&&JSON.stringify(prior??{task:data.task,files:[]})!==JSON.stringify(expected))
   throw Error('Task history changed during preparation. Reload the task before saving.')
  writeFileSync(tmp,JSON.stringify(data),{flag:'wx',mode:0o600,flush:true})
  if(existsSync(target)&&!prior)renameSync(target,target+'.damaged-'+randomUUID())
  renameSync(tmp,target)
 }finally{
  if(existsSync(tmp))unlinkSync(tmp)
  if(existsSync(lock)&&read(lock)===owner)unlinkSync(lock)
 }
}
function cached(file){
 try{
  const row=strictJSON(read(file),file)
  if(typeof row?.task!=='string'||typeof row.date!=='string'||!Array.isArray(row.files)||row.files.some(x=>typeof x?.name!=='string'||x.parts&&!Array.isArray(x.parts)))throw Error()
  return row
 }catch{
  console.error('A task cache could not be verified. Reading project sources instead.')
  return null
 }
}
export function load(root,key){
 const f=join(meta(root),key+'.json')
 return existsSync(f)?cached(f):null
}
export function history(root){
 const folder=meta(root)
 if(!existsSync(folder))return []
 return readdirSync(folder).filter(x=>/^task-[a-f0-9]{64}\.json$/.test(x)).map(x=>cached(join(folder,x))).filter(Boolean).sort((a,b)=>b.date.localeCompare(a.date))
}
export function report(root,docs,file,mode='excluded'){
 const sources=docs.map(d=>({name:d.root===root?relative(root,d.file).replaceAll('\\','/'):d.label,domain:d.root===root?domainFor(relative(root,d.file),d.domain):'Referensi',tokens:tokens(d.body),sha:hash(d.body)}))
 if(file){const body=read(file);sources.push({name:'studio.json',domain:'Experience',tokens:tokens(body),sha:hash(body)})}
 // The default export never even opens local measurement files.
 const tasks=mode==='local'||mode==='included'?history(root):[]
 for(const task of tasks)for(const r of task.files||[]){
 try{r.stale=hash(read(local(root,r.name)))!==r.sha}catch{r.stale=true}
 }
 return {sources,mode,tasks:tasks.map(t=>({
  measurements:measurements(t),key:hash(t.task).slice(0,24),task:t.task,date:t.date,contextAt:t.contextAt,contextId:t.contextId,
  total:t.total,selected:t.selected,delta:t.delta,scope:t.scope,unresolved:t.unresolved,actual:t.actual,
  files:(t.files||[]).map(({name,total,selected,changed,used,reused,stale})=>({name,total,selected,changed,used,reused,stale}))
 }))}
}