import {variantKey} from './platform-views.mjs'
import {rows,safeText,uniqueIndex} from './workspace-data-shared.mjs'
import {ref,targetFor} from './development-data-context.mjs'
import {shareable} from './development-data-discovery-sources.mjs'

const size=n=>Number.isSafeInteger(n)&&n>0?n:null
const exportedImage=url=>safeText(url)&&/^assets\/[\w-]+\.(?:png|webp|jpe?g)$/i.test(url)?url:null
const permitted=row=>row?.private!==true&&row?.shared!==false&&row?.canPreview!==false
const imageState=(v,comparison)=>v.mismatch?comparison?.state==='stale'?'stale':'incompatible':
 comparison?.verified?'verified':comparison?.state==='ready'?'provisional':safeText(comparison?.state)||'unverified'

function referenceBuilder(ctx,screen,source,variant,v,raw){
 const items=[]
 const options=uniqueIndex(source.options)
 const approval=screen.approval
 const chosen=approval&&options.has(approval.optionId)&&
  (!approval.explorationId||approval.explorationId===screen.explorationId)&&!!approval.at
 const allowed=ctx.allowed&&permitted(source)&&permitted(raw)
 const {screenId,viewId,key}=variant
 function add(kind,url,assetId,validity,label,optionId=null,approvalRef=null,grant=true){
  const record=assetId?ctx.assets.get(assetId):null
  const original=assetId?ctx.rawAssets.get(assetId):null
  const known=!assetId||!!record&&!!original
  const missing=record?.missing||assetId&&!known
  const platform=record?.platformIds??[]
  const different=platform.length>0&&variant.platformId&&!platform.includes(variant.platformId)||
   original?.screenId!=null&&original.screenId!==screenId||original?.viewId!=null&&original.viewId!==viewId
  const blocked=!allowed||!grant||!permitted(original)||kind==='capture'&&ctx.evidenceDenied
  const image=exportedImage(url)
  const inconsistent=image&&record?.preview&&record.preview!==image
  const preview=blocked||different||inconsistent||missing||variant.ambiguous?null:image??exportedImage(record?.preview)
  const status=variant.ambiguous?'ambiguous':blocked?'restricted':different||inconsistent?'incompatible':
   assetId&&!known&&ctx.deferred?'pending':!preview?'missing':validity
  items.push({screenId,viewId,key,kind,label,optionId,validity:status,preview,
   asset:assetId&&known&&!blocked?ref('asset',assetId):null,sourceId:blocked?null:assetId||viewId,
   approval:preview&&status==='approved'?approvalRef:null})
 }
 if(v.design||raw?.design||v.designAssetId){
  const approved=chosen&&v.optionImages[approval.optionId]===v.design&&!!v.design
  add('design',v.design,v.designAssetId,approved?'approved':'unverified','Design',null,
   approved?ref('option',approval.optionId):null, !approved||permitted(options.get(approval.optionId)))
 }
 if(v.before||raw?.before||v.beforeAssetId)add('archive',v.before,v.beforeAssetId,'archive','Archive')
 for(const [id,url] of Object.entries(v.optionImages)){
  if(!safeText(id)||!url)continue
  const option=options.get(id)
  const linked=rows(option?.views).filter(o=>variantKey(o)===variantKey(v)&&
   (o.platformId??screen.platformId)===v.platformId)
  const archived=option?.archived===true||option?.status==='archived'
  const active=chosen&&!archived&&approval.optionId===id&&v.design===url
  add(archived?'archive':'alternative',url,null,archived?'archive':active?'approved':'unselected',
   (archived?'Archive ':'Option ')+id,id,active?ref('option',id):null,permitted(option)&&linked.every(permitted))
 }
 if(v.prototypeImage||raw?.prototypeImage){
  const code=screen.codePrototype
  const approved=code?.revision&&code.approval?.revision===code.revision&&code.approval.at&&screen.prototypeState==='approved'
  add('prototype',v.prototypeImage,null,screen.prototypeState==='stale'?'stale':approved?'approved':'unverified',
   'Code prototype',null,approved?ref('prototype',code.revision):null,permitted(source.codePrototype))
 }
 if(v.actual||raw?.actual||v.actualAssetId)add('capture',v.actual,v.actualAssetId,imageState(v,v.comparison),'Implementation capture')
 return items
}

export function variantIndex(ctx){
 const design=ctx.workspace.design
 return {targets:ctx.targets,assets:uniqueIndex(design.assets),
  rawAssets:uniqueIndex(ctx.input.content?.assets??ctx.input.resources?.entries),
  allowed:ctx.options.canPreview!==false,
  evidenceDenied:ctx.options.canReadEvidence===false||ctx.input.content?.development?.canReadEvidence===false,
  deferred:design.availability.assets==='pending'}
}

export function variantRows(index,screen,source,issues){
 const views=uniqueIndex(screen.views)
 const variants=[],references=[]
 const signatures=new Map()
 const identity=v=>JSON.stringify([screen.id,v.platformId,v.id??null,variantKey(v),size(v.width),size(v.height)])
 for(const v of screen.views)signatures.set(identity(v),(signatures.get(identity(v))||0)+1)
 const emitted=new Set()
 const rawViews=rows(source.views)
 for(const [i,v] of screen.views.entries()){
  const raw=rawViews[i],signature=identity(v)
  if(emitted.has(signature))continue
  emitted.add(signature)
  const viewId=safeText(v.id)
  const ambiguous=!!(raw?.id!=null&&(!viewId||!views.has(viewId))||signatures.get(signature)>1)
  const platformId=safeText(v.platformId)
  const target=targetFor(index.targets,platformId)
  const variant={id:viewId,viewId,key:encodeURIComponent(signature),screenId:screen.id,
   platformId,target,device:safeText(v.device),state:safeText(v.state),orientation:safeText(v.orientation),
   theme:safeText(v.theme),width:size(v.width),height:size(v.height),revision:safeText(v.designRevision),
   summary:permitted(raw)?shareable(v.note):null,status:screen.designStatus??screen.designPhase??null,ambiguous,missing:false}
  const pictures=referenceBuilder(index,screen,source,variant,v,raw)
  variant.missing=!pictures.some(r=>r.preview)
  if(ambiguous||variant.missing||v.mismatch||platformId&&!target||pictures.some(r=>['restricted','incompatible','stale','missing'].includes(r.validity)))
   issues.push({code:ambiguous?'ambiguous-view':variant.missing?'missing-preview':'view-limits',
    reason:ambiguous?'This view does not have a unique identity.':variant.missing?'No matching preview is available.':
     'Review the target, source or revision before comparing these frames.',
    refs:[ref('screen',screen.id),...(viewId?[ref('view',viewId)]:[])],key:variant.key})
  variants.push(variant)
  references.push(...pictures)
 }
 return {variants,references}
}
