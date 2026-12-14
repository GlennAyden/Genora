import {componentRows} from './experience-resources.mjs'
import {readdirSync,lstatSync} from 'node:fs'
import {join,basename,extname} from 'node:path'

const kinds={image:['png','webp','jpeg','jpg','avif','gif'],icon:['svg','ico','icns'],font:['ttf','otf','woff','woff2'],audio:['mp3','wav','aac','ogg','flac','m4a'],video:['mp4','mov','webm','mkv'],other:['pdf','glb','gltf','lottie','riv']}
function classify(path){
 const ext=extname(path).slice(1).toLowerCase()
 return Object.keys(kinds).find(k=>kinds[k].includes(ext))
}
export function indexResources(root,m,assets,links,nodes,warnings,read,short){
 const paths=new Map(),definitions=new Set()
 for(const x of assets.values()){
  paths.set(x.path,x.id)
  x.kind=classify(x.path)||'other'
  x.missing=!x.hash
 }
 const projectRoot=basename(root)==='.room'
 const put=(path,info={})=>{
  if(typeof path!=='string'||!classify(path)||path.split('/').some(s=>!s||s.startsWith('.')||/[\\:*?"<>|]/.test(s)))throw Error('Periksa lokasi sumber daya')
  const id=paths.get(path)||info.id||'AST-'+short(path)
  if(info.id&&id!==info.id||nodes.has(id)||assets.has(id)&&assets.get(id).path!==path)throw Error('Konflik identitas aset · '+id)
  if(!assets.has(id)){
   const hash=read(root,path,true)
   assets.set(id,{id,path,hash,kind:classify(path),missing:!hash})
   paths.set(path,id)
  }
  const x=assets.get(id)
  if(info.license)x.license=info.license
  if(x.missing)warnings.push(id+' · aset tidak ditemukan · '+path)
  for(const from of info.usedBy||[]){
   if(!nodes.has(from))throw Error('Pemakai aset tidak terdaftar · '+from)
   if(!links.some(l=>l.from===from&&l.to===id))links.push({from,to:id,field:'resource'})
  }
 }
 if(!m.schemaVersion)return
 for(const info of m.resources?.entries||[]){
  if(definitions.has(info.path))throw Error('Metadata aset ganda · '+info.path)
  definitions.add(info.path)
  put(info.path,info)
 }
 if(!projectRoot)return
 let count=0,bytes=0,limited=false
 function walk(rel,depth){
  const dir=join(root,rel)
  if(depth>12){limited=true;return}
  if(!lstatSync(dir,{throwIfNoEntry:false})?.isDirectory())return
  for(const f of readdirSync(dir,{withFileTypes:true})){
   if(++count>5000){limited=true;return}
   if(f.isSymbolicLink()||/^(\.|node_modules$|secrets$|credentials$)/i.test(f.name))continue
   const path=rel+'/'+f.name
   if(f.isDirectory()){if(path!=='assets/explorations')walk(path,depth+1);continue}
   if(!f.isFile()||!classify(path)||paths.has(path))continue
   const stat=lstatSync(join(root,path))
   if(stat.nlink!==1||stat.size+bytes>128*1024*1024){limited=true;continue}
   bytes+=stat.size
   put(path)
  }
 }
 walk('assets',1)
 if(limited)warnings.push('Batas pemindaian aset tercapai atau ada berkas bersama. Periksa manual.')
}
export function resourceUsage(m,inv){
 // Keep the original path association before Studio replaces images with hashed URLs.
 const components=componentRows(m)
 const byHash=new Map(),uses=new Map()
 for(const x of inv.assets||[]){
  if(x.hash){
   if(!byHash.has(x.hash))byHash.set(x.hash,[])
   byHash.get(x.hash).push(x.id)
  }
  uses.set(x.id,new Set())
 }
 for(const {from,to} of inv.links||[])if(uses.has(to))uses.get(to).add(from)
 return (inv.assets||[]).map(x=>{
  const owners=uses.get(x.id),featureIds=new Set(),platformIds=new Set()
  const componentRefs=[]
  for(const [i,row] of components.entries()){
   if(!(row.c.id&&owners.has(row.c.id))&&row.c.image?.replaceAll('\\','/')!==x.path)continue
   componentRefs.push(i)
   for(const s of row.screens)owners.add(s.id)
  }
  for(const a of m.screens||[]){
   if(owners.has(a.codePrototype?.id)||a.views?.some(v=>owners.has(v.id))||
      a.designHistory?.some(h=>h.designs?.some(d=>d.design===x.path))||a.prototypeHistory?.some(p=>p.views?.some(v=>v.image===x.path)))owners.add(a.id)
  }
  for(const e of m.evidence||[])if(e.ref?.split('#')[0]===x.path)owners.add(e.id)
  for(const id of owners){
   const node=inv.nodes.get(id),record=node?.item
   if(node?.type==='features')featureIds.add(id)
   if(node?.type==='targets')platformIds.add(id)
   if(record?.platformId)platformIds.add(record.platformId)
   for(const f of [record?.featureId,...record?.featureIds||[]])if(f)featureIds.add(f)
  }
  return {...x,componentRefs,owners:[...owners],featureIds:[...featureIds],platformIds:[...platformIds],candidate:!owners.size,
   duplicates:(byHash.get(x.hash)||[]).filter(id=>id!==x.id)}
 })
}
