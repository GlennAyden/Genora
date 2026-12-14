import {PNG} from 'pngjs'
import {readFileSync,realpathSync,statSync,writeFileSync} from 'node:fs'
import {dirname,resolve,relative,extname} from 'node:path'
import {createHash} from 'node:crypto'
import {within,sourceAllowed} from './source-policy.mjs'
export const digest=data=>createHash('sha256').update(data).digest('hex')
const cap=32*1024*1024
function imageBytes(root,path){
 if(!sourceAllowed(path,'public')||extname(path).toLowerCase()!=='.png')throw Error('Review a project PNG')
 const file=realpathSync(resolve(root,path)),stat=statSync(file)
 if(!within(root,file)||!sourceAllowed(relative(root,file),'public')||!stat.isFile()||stat.size>cap)throw Error('Image outside public limits')
 const bytes=readFileSync(file)
 if(bytes.length<33||bytes.readUInt32BE(16)*bytes.readUInt32BE(20)>16000000)throw Error('Image exceeds 16 MP or is unreadable')
 return bytes
}
function clean(bytes,boxes=[]){
 const {width,height,data}=PNG.sync.read(bytes)
 if(!Array.isArray(boxes))throw Error('Invalid redaction list')
 for(const box of boxes){
  if(!Array.isArray(box)||box.length!==4||!box.every(Number.isSafeInteger))throw Error('Expected x,y,width,height in pixels')
  const [x,y,w,h]=box
  if(x<0||y<0||w<=0||h<=0||x+w>width||y+h>height)throw Error('Redaction outside image')
  for(let row=y;row<y+h;row++)for(let col=x;col<x+w;col++)data.writeUInt32BE(255,(row*width+col)*4)
 }
 for(let i=0;i<data.length;i+=4)if(!data[i+3])data.writeUInt32BE(0,i)
 return PNG.sync.write({width,height,data})
}
export function redact(root,input,replacement,boxes){
 root=realpathSync(root)
 if(!boxes?.length||!sourceAllowed(replacement,'public')||!replacement.toLowerCase().endsWith('.png'))throw Error('Provide boxes and a new project PNG path')
 const file=resolve(root,replacement)
 if(!within(root,file)||realpathSync(dirname(file))!==dirname(file))throw Error('Choose a local directory')
 const result=clean(imageBytes(root,input),boxes)
 writeFileSync(file,result,{flag:'wx'})
 return {replacement,replacementHash:digest(result)}
}
function web(href){
 try{
  const url=new URL(href)
  if(!['https:','http:'].includes(url.protocol)||url.username||url.password)return
  const query=!!(url.search||url.hash)
  url.search='';url.hash=''
  return {id:'URL-'+digest(href),host:url.host,query,href:url.href}
 }catch{}
}
function pathFor(source,page,href){
 const path=decodeURIComponent(href.split(/[?#]/)[0])
 if(!path||/^(?:\/|[a-z]+:)|\\/i.test(path))return
 const file=resolve(dirname(page.file),path)
 if(!within(source,file))return
 const name=relative(source,file).replaceAll('\\','/')
 return sourceAllowed(name,'public')?name:undefined
}
export function inspectReferences(source,page,cache){
 const assets=new Map(),links=new Map(),issues=[]
 for(const token of page.tokens)for(const child of token.children||[]){
  const image=child.type==='image'
  if(!image&&child.type!=='link_open')continue
  const href=child.attrGet(image?'src':'href')||''
  const line=(token.map?.[0]||0)+page.front.split('\n').length
  const omit=()=>issues.push({category:'Reference omitted',line,blocking:false})
  if(/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(href)){
   const link=web(href)
   if(!image&&link)links.set(link.id,{id:link.id,host:link.host,query:link.query,line})
   else omit()
   continue
  }
  if(!image&&!/\.png(?:[?#]|$)/i.test(href))continue
  try{
   const path=pathFor(source,page,href)
   if(!path||!path.toLowerCase().endsWith('.png')){omit();continue}
   if(!cache.has(path)){
    const bytes=imageBytes(source,path)
    cache.set(path,{id:'IMG-'+digest(path),path,hash:digest(bytes),kind:'png',width:bytes.readUInt32BE(16),height:bytes.readUInt32BE(20)})
   }
   assets.set(path,cache.get(path))
  }catch{omit()}
 }
 return {assets:[...assets.values()],links:[...links.values()],issues}
}
export function mediaPolicy(source,rows,plan,assets){
 const allowed=new Map(rows.flatMap(r=>r.assets.map(a=>[a.id,a])))
 const links=new Set(rows.flatMap(r=>r.links.map(l=>l.id)))
 const approved=new Set(plan.links||[]),images=new Map()
 if(!Array.isArray(plan.links??[])||!Array.isArray(plan.assets??[])||[...approved].some(id=>!links.has(id)))throw Error('Invalid link selection')
 for(const pick of plan.assets||[]){
  const a=allowed.get(pick.id)
  if(!a||a.hash!==pick.hash||images.has(a.path))throw Error('Image selection changed. Review again.')
  const replace=Object.hasOwn(pick,'replacement')||Object.hasOwn(pick,'replacementHash')
  const input=imageBytes(source,replace?pick.replacement:a.path)
  if(digest(input)!==(replace?pick.replacementHash:a.hash))throw Error('Image revision mismatch')
  const data=clean(input),name=digest(data)+'.png'
  images.set(a.path,'assets/attachments/'+name)
  assets.set(name,data)
 }
 return (page,href,kind)=>{
  const link=web(href)
  if(link)return kind==='link'&&approved.has(link.id)?link.href:null
  try{return images.get(pathFor(source,page,href))||null}catch{return null}
 }
}
