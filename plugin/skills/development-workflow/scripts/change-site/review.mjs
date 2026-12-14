import {strictJSON} from './strict-json.mjs'
import {readFileSync,writeFileSync,existsSync,realpathSync} from 'node:fs'
import {join,dirname,basename,relative,sep} from 'node:path'
import {createHash} from 'node:crypto'
import {reviewData} from './review-state.mjs'
import {reviewLabels} from './review-labels.mjs'
import {standards as library,platformGuide} from './standard-library.mjs'

export function readReview({source,documents,frontend,projectTitle,projectId,content}){
 const read=f=>strictJSON(readFileSync(f,'utf8').replace(/^\uFEFF/,''),f)
 const catalog=read(join(frontend,'catalog.json'))
 const legacyId=createHash('sha256').update(source).digest('hex').slice(0,20)
 const id=projectId?createHash('sha256').update('project:'+projectId).digest('hex').slice(0,20):legacyId
 const file=join(source,'review.json')
 let saved,warning
 if(existsSync(file)){
  if(dirname(realpathSync(file))!==source)throw Error('review.json harus berada di sumber')
  try{
   const raw=read(file)
   reviewData(raw,{id,legacyId},new Set(catalog.items.map(x=>x.id)))
   saved=raw
  }catch(e){
   warning=e.code==='DUPLICATE_KEY'?e.message.replace(file,'review.json'):'Could not verify review.json. The file may be damaged, incompatible or from another project. It was left unchanged. Check the original or import a valid backup.'
  }
 }
 const legacyRevision=createHash('sha256').update(JSON.stringify([catalog,documents.map(d=>[d.label,d.body])])).digest('hex').slice(0,16)
 const version=createHash('sha256').update(legacyRevision+content.revision).digest('hex').slice(0,16)
 const docs=documents.filter(d=>d.root===source).map(d=>{
  return {key:d.domain||relative(source,d.file).split(sep)[0].replace(/\.md$/,''),title:d.title,url:d.url}
 })
 return {catalog,model:{id,legacyId,legacyRevision,domains:catalog.domains,docs,groups:catalog.domains.map(d=>catalog.items.filter(i=>i.domain===d).map(i=>i.id)),key:'gw-review:'+id+':'+version,saved:saved||null,warning,revision:version,title:projectTitle||documents[0]?.title||(basename(source)==='.room'?basename(dirname(source)):basename(source))}}
}
export async function review(options){
 const {output}=options
 const {catalog,model}=readReview(options)
 if(model.warning)console.warn(model.warning)
 // Only the static checklist and standards can be reused across live preview builds.
 // The project, documents, revision and draft stay on Studio's existing model.
 const target=join(output,'assets/review-catalog.js')
 const topics=library()
 for(const topic of topics)if(topic.platformGuide){
  const file=join(output,topic.platformGuide)
  if(!existsSync(file))writeFileSync(file,JSON.stringify(platformGuide(topic).replace(/\[([^\]]+)\]\([^)]+\)/g,'$1')),{flag:'wx'})
 }
 if(!existsSync(target)){
  const {standards}=catalog
  const items=catalog.items.map(item=>({...item,label:reviewLabels[item.id]||item.text}))
  writeFileSync(target,'export default '+JSON.stringify({items,standards,library:topics}),{flag:'wx'})
 }
 // Use an external script for local preview CSP. A fixed target preserves nested static hosts.
 const redirect=join(output,'assets/review.js')
 if(!existsSync(redirect))writeFileSync(redirect,`{
  const next=new URL('studio.html',location.href)
  const params=new URLSearchParams(location.search)
  next.searchParams.set('view','Review')
  for(const [key,value] of params)if(key!=='view')next.searchParams.append(key,value)
  next.hash=location.hash
  location.replace(next.href)
 }`,{flag:'wx'})
 writeFileSync(join(output,'review.html'),`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Genora · Review</title><script src="assets/review.js"></script><p><a href="studio.html?view=Review">Open Review in Genora Studio</a></p></html>`)
 return model
}