import {variantKey} from './platform-views.mjs'
import {availability,ids,list,name,page,pending,rows,safeHref,safeText,uniqueIndex,visibleInProject} from './workspace-data-shared.mjs'

// Only Studio's exported raster URLs can be used by a preview. An asset's
// original filename, the local prototype runtime and source files stay private.
const image=src=>safeHref(src)&&/^assets\/[\w-]+\.(?:png|webp|jpe?g)$/i.test(src)?src:null
const fields=(row,keys)=>Object.fromEntries(keys.split(' ').filter(k=>row?.[k]!=null).map(k=>[k,
 typeof row[k]==='boolean'||Number.isFinite(row[k])?row[k]:safeText(row[k])]))
const named=row=>({id:safeText(row.id),name:safeText(name(row))||safeText(row.id)})
const keys=(...xs)=>ids(...xs).filter(safeText)
const strings=xs=>list(xs).map(safeText).filter(Boolean)
const pictures=['design','actual','before','prototypeImage','diff','prototypeDiff']
const identity='id device orientation theme state width height'
const missingImage=(row,key)=>!!row[key]&&!image(row[key])

// The build owns verification. A cropped export can remove a required frame,
// but cannot upgrade a provisional, stale or incompatible comparison.
function result(source,frames,conflict){
 if(!source)return null
 const data=fields(source,'state reason status percent delta pixelCount exact')
 if(conflict&&['ready','provisional'].includes(data.state)){
  return {state:conflict.state,reason:conflict.reason,comparable:false,verified:false,percent:null,delta:null}
 }
 const comparable=!!frames&&source.comparable!==false&&['ready','provisional'].includes(data.state)
 return {...data,comparable,verified:comparable&&data.state==='ready'&&source.verified===true,
  percent:comparable&&Number.isFinite(data.percent)?data.percent:null,delta:comparable?data.delta??null:null}
}
const conflicts=(expected,record)=>Object.entries(expected).some(([k,value])=>record?.[k]!=null&&value!=null&&record[k]!==value)
const incompatible=reason=>({state:'incompatible',reason})
const stale=reason=>({state:'stale',reason})

// Inspect only metadata already in the model. The measured size comes from
// design-review, while a registered prototype stores dimensions per viewId.
function scopeConflict(v,screen,expected,target,prototypes,ambiguous){
 const meta=v.captureMeta
 if(ambiguous||screen.platformId&&screen.platformId!==expected.platformId||conflicts(expected,meta))
  return incompatible('The capture and selected variant have different identities.')
 if(expected.platformId&&meta?.captureKind==='browser'&&target?.platform!=='web')
  return incompatible('A browser capture requires a matching web target.')
 const size=typeof v.size==='string'&&/^(\d+) × (\d+)$/.exec(v.size)
 const width=v.width??(size?Number(size[1]):null),height=v.height??(size?Number(size[2]):null)
 if(size&&(width!==Number(size[1])||height!==Number(size[2]))||
    width&&height&&v.orientation&&width!==height&&((width>height)!==(v.orientation==='landscape'))||
    width&&height&&Number.isFinite(v.pixelCount)&&width*height!==v.pixelCount)
  return incompatible('The measured image size differs from the selected variant.')
 const code=screen.codePrototype
 if(!code||!v.actual)return null
 if(screen.prototypeState==='stale'||meta?.prototypeRevision&&code.revision&&meta.prototypeRevision!==code.revision||
    Date.parse(v.captured)<Date.parse(code.approval?.at))
  return stale('The capture does not reference the current approved prototype.')
 const shot=prototypes.get(v.id)
 if(code.revision&&!meta?.prototypeRevision)return {state:'missing',reason:'The capture has no prototype revision.'}
 if(Array.isArray(code.views)&&(!shot||!image(v.prototypeImage)))return {state:'missing',reason:'No unique prototype frame for this variant.'}
 const kind=code.runtime==='native'?'native':code.runtime==='web'?'browser':null
 if(conflicts({captureKind:kind},meta)||conflicts({...expected,captureKind:kind,width,height},shot))
  return incompatible('The prototype frame differs from the target, runtime or variant.')
 return null
}
function variant(v,screen,targets,prototypes,ambiguous){
 const platformId=safeText(v.platformId)||safeText(screen.platformId)
 const capture=fields(v.captureMeta,'screenId viewId platformId device state orientation theme width height revision designRevision prototypeRevision captureKind')
 const expected={screenId:screen.id,viewId:v.id,platformId,...fields(v,'device state orientation theme width height designRevision')}
 const conflict=scopeConflict(v,screen,expected,targets.get(platformId),prototypes,ambiguous)
 const images=Object.fromEntries(pictures.map(k=>[k,image(v[k])]))
 const comparison=result(v.comparison,images.design&&images.actual,conflict)
 const prototypeComparison=result(v.prototypeComparison,images.prototypeImage&&images.actual,conflict)
 if(!comparison?.comparable)images.diff=null
 if(!prototypeComparison?.comparable)images.prototypeDiff=null
 return {...fields(v,identity+' designRevision note designAssetId actualAssetId beforeAssetId docId captured pixelCount exact'),
  platformId,...images,captureMeta:v.captureMeta?capture:null,mismatch:!!conflict,comparison,prototypeComparison,
  delta:comparison?.comparable&&Number.isFinite(v.delta)?v.delta:null}
}
function alternatives(screen,views){
 const options=rows(screen.options).map(o=>({...named(o),...fields(o,'label title note description'),image:image(o.image),
  views:rows(o.views).map(v=>({...fields(v,identity),platformId:safeText(v.platformId)||safeText(screen.platformId),design:image(v.design)}))}))
 // Do not use the first option, or the first variant sharing a device and state.
 // A single legacy picture cannot establish coverage of a whole variant matrix.
 const indexes=new Map()
 const keyFor=v=>JSON.stringify([v.platformId,variantKey(v)])
 for(const [id,option] of uniqueIndex(options)){
  const byVariant=new Map()
  for(const v of option.views){
   const key=keyFor(v)
   byVariant.set(key,byVariant.has(key)?null:v)
  }
  indexes.set(id,{option,byVariant})
 }
 for(const v of views){
  v.optionImages=Object.fromEntries(Array.from(indexes,([id,{option,byVariant}])=>{
   const candidate=byVariant.get(keyFor(v))
   const match=candidate&&
    ['width','height'].every(k=>candidate[k]==null||v[k]==null||candidate[k]===v[k])
   return [id,option.views.length?match?candidate.design:null:views.length===1?option.image:null]
  }))
 }
 return options
}
function action(item){
 return {...fields(item,'id label kind to device state targetState endpointId platformId result'),
  hotspot:item.hotspot?fields(item.hotspot,'x y width height'):null}
}
function screenData(s,known,context){
 const ambiguous=!known.has(s.id)||!safeText(s.id)
 // An ambiguous record remains visible for review, without a selectable
 // variant, outgoing action or approval borrowed from one of its candidates.
 if(ambiguous)s={id:s.id}
 const uniqueViews=uniqueIndex(s.views)
 const prototypes=uniqueIndex(rows(s.codePrototype?.views).map(shot=>({...shot,id:shot.viewId})))
 const views=rows(s.views).map(v=>variant(v,s,context.targets,prototypes,!!v.id&&!uniqueViews.has(v.id)))
 const options=alternatives(s,views)
 const actions=rows(s.actions).map(action),operations=rows(s.operations).map(action)
 const missingTargets=keys([s.parent],actions.map(a=>a.to),operations.map(a=>a.to)).filter(id=>!known.has(id))
 const code=s.codePrototype
 return {...named(s),...fields(s,'goal docId decision status explorationId designStatus prototypeState prototypeReason navigationKind'),
  approval:s.approval?fields(s.approval,'optionId at reason explorationId workflow'):null,
  codePrototype:code?{...fields(code,'revision runtime'),approval:code.approval?fields(code.approval,'at reason revision'):null}:null,
  platformId:safeText(s.platformId),route:safeText(s.route),parent:safeText(s.parent),roles:strings(s.roles),
  roleIds:keys(s.roleIds),featureIds:keys(s.featureIds),componentIds:keys(s.componentIds),components:strings(s.components),
  // Candidate screens can reference requirements before a feature is assigned.
  requirementIds:keys(s.requirementIds),criterionIds:keys(s.criterionIds),requirement:safeText(s.requirement),
  layers:strings(s.layers),layerIds:keys(s.layerIds),evidenceIds:keys(s.evidenceIds),
  designPhase:safeText(s.designPhase),views,options,actions,operations,ambiguous,missingTargets,
  devices:keys(views.map(v=>v.device),actions.map(a=>a.device),options.flatMap(o=>o.views.map(v=>v.device))),
  states:keys(views.map(v=>v.state),s.expectedStates,actions.map(a=>a.state),options.flatMap(o=>o.views.map(v=>v.state))),
  preview:ambiguous?null:views.find(v=>v.design)?.design??null}
}

function flowRows(m,screens,known){
 const actions=uniqueIndex(screens.flatMap(s=>s.actions.map(a=>({...a,from:s.id}))))
 return rows(m.flows).map(f=>{
  const startId=safeText(f.startId),actionIds=strings(f.actionIds)
  const steps=actionIds.map(id=>{
   const a=actions.get(id)
   return {id,from:a?.from??null,to:a?.to??null,missing:!a||!known.has(a.from)||!known.has(a.to)}
  })
  return {...named(f),startId,roleId:safeText(f.roleId),actionIds,steps,
   incomplete:!known.has(startId)||!steps.length||steps.some(x=>x.missing)}
 })
}
function designTokens(source){
 if(!source||typeof source!=='object'||Array.isArray(source))return null
 const clean=value=>{
  if(Array.isArray(value))return value.map(clean)
  if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value)
   .filter(([k])=>safeText(k)&&!/(?:password|api[_-]?key|secret|credential|access[_-]?token)/i.test(k)).map(([k,v])=>[k,clean(v)]))
  return Number.isFinite(value)||typeof value==='boolean'?value:safeText(value)
 }
 return clean(source)
}

// A shared feature is not ownership. Use declared or indexed screen links
// only, and never pick one development from an ambiguous set.
function screenChanges(m,known){
 const links=new Map()
 const revision=m.content.revision??m.content.registry?.revision
 if(m.content.hasUI===false||m.content.changePages?.revision!=null&&m.content.changePages.revision!==revision)return links
 for(const [id,change] of uniqueIndex(m.content.changePages?.items)){
  const spec=change.designScope
  if(!safeText(id)||!visibleInProject(change,m.id)||spec&&(!visibleInProject(spec,m.id)||
   spec.applies===false||spec.revision!=null&&spec.revision!==revision))continue
  for(const screen of keys(change.screenIds,spec?.screenIds,spec?.supportingIds,change.directIds,change.scope?.screens)){
   if(!visibleInProject(known.get(screen),m.id))continue
   if(!links.has(screen))links.set(screen,[])
   links.get(screen).push(id)
  }
 }
 return links
}

export function designData(m,context){
 const known=uniqueIndex(m.screens)
 const links=screenChanges(m,known)
 const screens=m.screens.map(s=>{
  const changeIds=links.get(s.id)??[]
  return {...screenData(s,known,context),changeIds,changeId:changeIds.length===1?changeIds[0]:null}
 })
 const flows=flowRows(m,screens,known)
 const source=context.input.screens
 const incomplete=screens.some(s=>s.ambiguous||s.missingTargets.length||!s.id)||list(source).length!==screens.length
 const views=m.screens.some(s=>Array.isArray(s.views))?screens.flatMap(s=>s.views):null
 const incompleteViews=views?.some(v=>v.mismatch)||m.screens.some(s=>rows(s.views).some(v=>pictures.some(k=>missingImage(v,k))))
 const options=m.screens.some(s=>Array.isArray(s.options))?screens.flatMap(s=>s.options):null
 const incompleteOptions=options?.some(o=>!o.image&&!o.views.length||o.views.some(v=>!v.design))||
  screens.some(s=>s.options.length&&uniqueIndex(s.options).size!==s.options.length)
 const affected=items=>rows(items).filter(row=>list(row.affectedIds).some(id=>known.has(id)))
  .map(row=>({...named(row),...fields(row,'at status reason'),affectedIds:keys(row.affectedIds)}))
 const inventory=m.content.assets??m.resources?.entries
 const assets=rows(inventory).map(a=>({...named(a),...fields(a,'kind license missing size previewNote'),
  path:safeText(a.path)&&!/^[/\\]/.test(a.path)?a.path:null,platformIds:keys(a.platformIds),featureIds:keys(a.featureIds),
  owners:keys(a.owners),preview:a.missing?null:image(a.media)}))
 return page({
  screens:source==null&&pending(context.input,'screens')?'pending':availability(Array.isArray(source)?source:null,incomplete),
  components:availability(m.components,rows(m.components).some(c=>missingImage(c,'image'))),
  flows:availability(m.flows,flows.some(f=>f.incomplete)),
  assets:pending(context.input,'assets')?'pending':availability(inventory,assets.some(a=>a.missing||a.previewNote)||
   rows(inventory).some(a=>a.media&&/\.(?:png|webp|jpe?g)$/i.test(a.media)&&!image(a.media))),
  views:availability(views,incompleteViews),options:availability(options,incompleteOptions)
 },{
  hasUI:screens.length?true:m.content.hasUI??null,screens,flows,
  components:rows(m.components).map(x=>({...named(x),image:image(x.image),note:safeText(x.note),tokenNames:keys(x.tokenNames)})),
  assets,decisions:affected(m.decisions),events:affected(m.events),tokens:designTokens(m.tokens),stages:keys(m.content.designStages)
 })
}
