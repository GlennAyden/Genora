import {encode} from 'gpt-tokenizer/encoding/o200k_base'
import {createHash} from 'node:crypto'
import {readFileSync,realpathSync,existsSync,readdirSync,mkdirSync,writeFileSync,renameSync} from 'node:fs'
import {join,relative,isAbsolute,basename,dirname,resolve} from 'node:path'
import {homedir} from 'node:os'
export const hash=x=>createHash('sha256').update(x).digest('hex')
export const tokens=x=>encode(x,{disallowedSpecial:new Set()}).length
export const read=f=>readFileSync(f,'utf8').replace(/^\uFEFF/,'')
export const domains=['Product','Experience','Engineering','Delivery','Validation','Operations']
export const meta=root=>join(homedir(),'.genora','context-v1',hash(realpathSync(root)))
export function local(root,f){
 const path=realpathSync(resolve(root,f)),r=relative(root,path)
 if(isAbsolute(r)||r.startsWith('..')||/(^|[\\/])(?:\.git|\.env[^\\/]*|node_modules|credentials|secrets)([\\/]|$)/i.test(r))throw Error('Sumber di luar lingkup')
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
export function domainFor(name){
 const base=name.toLowerCase().replaceAll('\\','/').split('/')[0].replace(/\.md$/,'')
 return domains.find(d=>d.toLowerCase()===base)||'Lainnya'
}
export function index(root){
 const names=[]
 function walk(dir){
 for(const e of readdirSync(dir,{withFileTypes:true})){
 if(e.isSymbolicLink()||e.name.startsWith('.'))continue
 const path=join(dir,e.name)
 if(e.isDirectory()&&(dir!==root||[...domains.map(d=>d.toLowerCase()),'changes','system'].includes(e.name)))walk(path)
 if(e.isFile()&&/\.md$/i.test(e.name))names.push(relative(root,path).replaceAll('\\','/'))
 }}
 walk(root)
 return names.sort().map(name=>{
 const body=read(local(root,name)),parts=partition(body)
 return {name,domain:domainFor(name),sha:hash(body),body,parts}
 })
}
export function store(root,key,data){
 const folder=meta(root);mkdirSync(folder,{recursive:true})
 const target=join(folder,key+'.json'),tmp=target+'.'+process.pid
 writeFileSync(tmp,JSON.stringify(data),{flag:'wx'});renameSync(tmp,target)
}
export function load(root,key){
 const f=join(meta(root),key+'.json')
 return existsSync(f)?JSON.parse(read(f)):null
}
export function history(root){
 const folder=meta(root)
 if(!existsSync(folder))return []
 return readdirSync(folder).filter(x=>/^task-[a-f0-9]{64}\.json$/.test(x)).map(x=>JSON.parse(read(join(folder,x)))).sort((a,b)=>b.date.localeCompare(a.date))
}
export function report(root,docs,file){
 const sources=docs.map(d=>({name:d.root===root?relative(root,d.file).replaceAll('\\','/'):d.label,domain:d.root===root?domainFor(relative(root,d.file)):'Referensi',tokens:tokens(d.body),sha:hash(d.body)}))
 if(file){const body=read(file);sources.push({name:'studio.json',domain:'Experience',tokens:tokens(body),sha:hash(body)})}
 const tasks=history(root)
 for(const task of tasks)for(const r of task.files||[]){
 try{r.stale=hash(read(local(root,r.name)))!==r.sha}catch{r.stale=true}
 }
 return {sources,tasks}
}