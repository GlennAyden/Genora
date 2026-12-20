import {pixelCache} from './pixel-cache.mjs'
import {splitDetails} from './performance-data.mjs'
import {prepareMedia} from './asset-media.mjs'
import {documentIndex} from './document-index.mjs'
import {readFileSync,writeFileSync,realpathSync,existsSync} from 'node:fs'
import {join,relative,dirname,isAbsolute,resolve,basename} from 'node:path'
import {build} from 'esbuild'
import {phaseReviews} from './phase-review.mjs'
import {workflowCompliance} from './workflow-compliance.mjs'
import {assessDocuments} from './project-quality.mjs'
import {attachGroupLinks} from './passport.mjs'
import {sourceFlow} from './source-flow.mjs'
import {recordedImportGate} from './import-readiness.mjs'
import {releaseSummary} from './overview-readiness.mjs'
import {reviewStats,initialReview} from './review-state.mjs'
import {projectDocuments} from './project-documents.mjs'
import {publishGuides} from './guide.mjs'
import {compareView,phase,stages,screenEvidence} from './design-review.mjs'
import {createHash} from 'node:crypto'
export const hash=b=>createHash('sha256').update(b).digest('hex')
export function local(root,file){
 const path=realpathSync(resolve(root,file)),r=relative(root,path)
 if(r.startsWith('..')||isAbsolute(r))throw Error('Di luar sumber: '+file)
 return path
}
export async function studio(file,out,docs,dir,review,usage,m,source,context){
 const root=file?dirname(realpathSync(file)):source||dir
 m.title||=review.title
 m.review=review;m.usage=usage;m.guides=publishGuides(out)
 if(!Array.isArray(m.screens))throw Error('Daftar layar tidak valid')
 const ids=new Set()
 for(const a of m.screens){
  if(!/^[\w-]+$/.test(a.id||'')||ids.has(a.id)||!a.name)throw Error('ID layar tidak sah atau duplikat '+a.id)
  ids.add(a.id)
 }
 function save(data,ext='png'){
  const url='assets/'+hash(data).slice(0,24)+'.'+ext
  if(!existsSync(join(out,url)))writeFileSync(join(out,url),data,{flag:'wx'})
  return url
 }
 prepareMedia(m,root,save,hash)
 const absent=new Set(m.content.assets.filter(x=>x.missing).map(x=>x.path))
 function picture(src){
  if(!src||absent.has(src))return
  const ext=/\.(png|webp|jpg|jpeg)$/i.exec(src)?.[1]
  if(!ext)throw Error('Format gambar '+src)
  return save(readFileSync(local(root,src)),ext)
 }
 // Only expose explicitly referenced review artifacts, never arbitrary project files.
 for(const e of m.evidence||[]){
  delete e.url
  if(/^https?:\/\//i.test(e.ref)){
   try{
    const url=new URL(e.ref)
    if(!url.username&&!url.password&&!url.search)e.url=url.href
   }catch{}
   continue
  }
  const path=e.ref.split('#')[0]
  const ext=/^assets\/evidence\/(?:[\w-]+\/)*[\w-][\w.-]*\.(png|jpg|jpeg|webp|txt|log|pdf)$/i.exec(path)?.[1]
  if(!ext||m.content.evidenceState[e.id]==='Missing')continue
  const file=local(root,path)
  const data=readFileSync(file)
  if(hash(data)!==context.inv.owned.get(e.id)?.find(([name])=>name==='ref')?.[1])continue
  e.url=save(data,['log','txt'].includes(ext.toLowerCase())?'txt':ext.toLowerCase())
 }
 const cache=process.env.GW_LIVE==='1'?pixelCache(out,process.env.GW_PREVIOUS,process.env.GW_PIXEL_SIGNATURE):null
 m.content.designStages=stages
 for(const a of m.screens){
  for(const target of [a.parent,...(a.actions||[]).map(x=>x.to)].filter(x=>x!==undefined))
   if(!ids.has(target))throw Error('Target tidak ada '+target)
  for(const x of a.actions||[])if(!x.to||!x.label)throw Error('Aksi tidak lengkap')
  if(a.status==='Done'&&!a.evidence)throw Error('Bukti diperlukan untuk '+a.id)
  for(const v of a.views||[]){
   const shot=a.codePrototype?.views.find(x=>x.viewId===v.id)
   if(shot&&existsSync(resolve(root,shot.image)))v.prototypeImage=shot.image
   else delete v.prototypeImage
   for(const key of ['actual','design','before'])if(absent.has(v[key]))delete v[key]
   compareView(m,a,v,{reuse:cache?.reuse,read:path=>readFileSync(local(root,path)),hash,save})
   for(const key of ['design','actual','before','prototypeImage'])v[key]=picture(v[key])
  }
  a.designPhase=phase(m,a)
  for(const v of a.options||[]){v.image=picture(v.image);for(const t of v.views||[])t.design=picture(t.design)}
 }
 if(cache){const pixels=cache.finish();if(process.send)process.send({pixels})}
 for(const x of m.components||[])x.image=picture(x.image)
 m.content.screenEvidence=screenEvidence(m)
 projectDocuments(m,docs,source,context)
 if(m.content.importChecks&&context?.inv&&Array.isArray(review?.groups)){
  const {quality,observed,contracts,syntax,impact,flow}=assessDocuments(m,context.inv,{withCode:true,delta:context.inv.delta,changes:m.content.changes})
  if(contracts)m.content.contracts=contracts
  if(flow?.nodes.length||flow?.code?.rows.length)m.content.flow=flow
  attachGroupLinks(m,flow)
  if(flow?.code)m.content.codeSummary={nodes:flow.code.rows.length,relations:flow.code.total,revision:flow.code.revision,
   anchors:flow.nodes.filter(n=>['screen','api'].includes(n.kind)).map(n=>n.id),limits:flow.code.limits.length,note:flow.code.limits[0]}
  const reviews=phaseReviews(m,context.inv,{quality,contracts})
  if(reviews.length)m.content.phaseReviews=reviews
  m.content.workflow=workflowCompliance(m,context.inv,{quality,impact,contracts})
  if(impact&&impact!==m.content.testing?.impact)m.content.reviewedImpact=impact
  if(syntax)m.content.syntaxCoverage=syntax.coverage
  m.content.projectQuality={status:quality.status,comparison:observed.comparison,issues:quality.issues.slice(0,12),total:quality.issues.length,
   history:quality.history.slice(-12),files:quality.files}
  const state=initialReview(review,new Set(review.groups.flat()),{browser:false})
  const release=releaseSummary(m,reviewStats(review,state))
  m.content.importChecks=recordedImportGate(m,context.inv,m.content.referenceWarnings||[],undefined,release)
 }
 // Both arrays follow the build document order, including external references.
 for(const [i,doc] of m.docs.entries())if(usage?.sources?.[i])usage.sources[i].docId=doc.id
 const catalog=documentIndex(m,docs)
 writeFileSync(join(out,'assets/documents.js'),'export default '+JSON.stringify(catalog),{flag:'wx'})
 m.drift=Object.entries(m.baseline||{}).filter(([key,val])=>hash(readFileSync(local(root,key)))!==val).map(([key])=>key)
 let result
 if(!existsSync(join(out,'assets/studio.js')))result=await build({metafile:true,entryPoints:[join(dir,'studio.jsx')],bundle:true,minify:true,format:'esm',splitting:true,outdir:join(out,'assets'),chunkNames:'canvas-[hash]',define:{'process.env.NODE_ENV':'"production"'}})
 if(!m.content.flow&&m.endpoints?.some(op=>op.executionPath?.length)){
  const documented=sourceFlow({model:m,paths:false})
  if(documented.nodes.length)m.content.flow=documented
 }
 const initial=splitDetails(m,payload=>{
  const path='assets/detail-'+hash(payload)+'.json'
  writeFileSync(join(out,path),payload)
  return path
 })
 // Keep the Studio mark available while the local preview is disconnected.
 const {imgImage}=JSON.parse(readFileSync(new URL('./workspace-icons.json',import.meta.url),'utf8'))
 if(!/^data:image\/svg\+xml;base64,[a-zA-Z0-9+/]+=*$/.test(imgImage))throw Error('Invalid Studio icon')
 writeFileSync(join(out,'studio.html'),`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Genora · Studio</title><link rel="icon" type="image/svg+xml" href="${imgImage}"><link rel="stylesheet" href="assets/studio.css"><link rel="stylesheet" href="assets/theme.css"><script src="assets/theme.js"></script><div id="root"></div><script id="data" type="application/json">${JSON.stringify(initial).replaceAll('<','\\u003c')}</script><script type="module" src="assets/studio.js"></script></html>`)
 return result?.metafile
}
