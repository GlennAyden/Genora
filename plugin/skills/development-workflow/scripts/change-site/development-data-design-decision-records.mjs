import {rows,safeText,uniqueIndex,validDate} from './workspace-data-shared.mjs'
import {cleanIds,ref} from './development-data-context.mjs'
import {shareable} from './development-data-discovery-sources.mjs'

const readable=r=>!!r&&r.shared!==false&&r.private!==true&&r.canPreview!==false
const warning=(code,reason)=>({code,reason,refs:[]})
const mediaRef=(r,kind)=>r?r.asset??(r.sourceId?ref(kind,r.sourceId):null):null
const scopeOf=v=>[ref('screen',v.screenId),...(v.viewId?[ref('view',v.viewId)]:[])]

function choices(source,raw,selection,issues){
 const unique=uniqueIndex(source.options),original=uniqueIndex(raw.options)
 if(unique.size!==source.options.length)issues.push(warning('option-id','Some options have no unique identity.'))
 const options=[]
 for(const [id,row] of unique){
  const item=original.get(id)
  if(!readable(item)||item.screenId!=null&&item.screenId!==source.id||
   item.explorationId!=null&&item.explorationId!==source.explorationId)continue
  const frame=selection.references.find(r=>r.kind==='alternative'&&r.optionId===id)
  const matches=!!frame?.preview&&frame.validity!=='incompatible'
  options.push({id,label:shareable(row.label)||shareable(row.title)||id,screenId:source.id,
   explorationId:source.explorationId??null,note:shareable(row.note??row.description),matches,
   preview:matches?frame.preview:null,asset:matches?frame.asset:null,sourceId:matches?frame.sourceId:null,compareId:null})
 }
 return options
}

function official(source,raw,selection,options,issues){
 const approval=source.approval,record=raw.approval,v=selection.variant
 const draft={optionId:null,at:null,reason:null,scope:[],state:options.length?'Awaiting selection':'No decision recorded'}
 if(!approval)return draft
 const id=safeText(approval.optionId)
 const option=options.find(o=>o.id===id)
 const matched=readable(record)&&validDate(approval.at)&&
  (record.screenId==null||record.screenId===source.id)&&
  (record.viewId==null||record.viewId===v.viewId)&&
  (record.platformId==null||record.platformId===v.platformId)&&
  (record.designRevision==null||record.designRevision===v.revision)&&
  (source.explorationId??null)===(approval.explorationId??null)&&
  (id?option?.matches&&selection.references.some(r=>r.kind==='design'&&r.approval?.id===id):
   !options.length&&source.designStatus==='Approved'&&selection.references.some(r=>r.kind==='design'&&r.preview))
 if(!matched){
  issues.push(warning('approval-scope','A recorded approval cannot be verified for this variant and exploration.'))
  return {...draft,state:'Needs review'}
 }
 return {optionId:id,at:approval.at,reason:shareable(approval.reason),scope:scopeOf(v),state:'Approved'}
}

function prototypeRecord(source,raw,selection,visual,proofs,issues){
 const code=source.codePrototype
 if(!code||!readable(raw.codePrototype))return null
 const approval=readable(raw.codePrototype.approval)?code.approval:null
 const v=selection.variant
 const approvedAt=validDate(approval?.at)
 const approvedRevision=safeText(approval?.revision)
 const current=!!(visual.at&&approvedAt&&Date.parse(approvedAt)>=Date.parse(visual.at)&&code.revision&&
  approvedRevision===code.revision&&source.prototypeState==='approved')
 if(approval&&!current)issues.push(warning('prototype-revision','The current prototype revision does not have a matching approval.'))
 const actual=selection.references.find(r=>r.kind==='capture'&&r.preview)
 const evidence=actual&&current?proofs.filter(p=>p.validity==='current'&&source.evidenceIds.includes(p.ref.id)&&
  p.target?.platformId===v.platformId&&p.target?.device===v.device&&Date.parse(p.at)>=Date.parse(approvedAt)):[]
 return {revision:safeText(code.revision),approvedRevision,approvedAt,runtime:safeText(code.runtime),current,evidence}
}

// Consume the comparison produced by Design. Never read images or recompute
// pixels here. Partial metadata cannot upgrade a provisional report.
function comparisonFor(selection,view,visual,prototype){
 const v=selection.variant
 const get=kind=>selection.references.find(r=>r.kind===kind&&r.preview)
 const before=get('archive'),planned=get('design'),shot=get('prototype'),actual=get('capture')
 const meta=view?.captureMeta
 const compatible=!!meta&&['screenId','viewId','platformId','device','state','theme','orientation','width','height']
  .every(k=>(v[k]??null)===(meta[k]??null))
 const revision=!!(v.revision&&meta?.revision&&meta.designRevision===v.revision)
 const recent=!!visual.at&&validDate(view?.captured)&&Date.parse(view.captured)>=Date.parse(visual.at)
 const code=!prototype||prototype.current&&meta?.prototypeRevision===prototype.revision&&
  Date.parse(view?.captured)>=Date.parse(prototype.approvedAt)
 const comparable=!!(view?.comparison?.comparable&&view.comparison.state==='ready'&&!view.mismatch&&
  planned&&actual&&compatible&&revision&&recent&&code&&v.viewId&&v.device&&v.state&&v.width&&v.height)
 return {before:mediaRef(before,'archive'),planned:mediaRef(planned,'design'),
  prototype:mediaRef(shot,'prototype'),actual:mediaRef(actual,'capture'),comparable,
  differences:[],reason:comparable?null:shareable(view?.comparison?.reason)||
   (actual?'The capture, approval or revision cannot be matched to the selected view.':'No matching implementation capture is available.')}
}

export function decisionRecords(ctx,design,proofs,issues){
 const {screen,variant}=design.selection
 const source=uniqueIndex(ctx.workspace.design.screens).get(screen.id)
 const raw=uniqueIndex(ctx.input.screens).get(screen.id)
 const view=uniqueIndex(source.views).get(variant.viewId)
 const options=choices(source,raw,design.selection,issues)
 const visual=official(source,raw,design.selection,options,issues)
 const prototype=prototypeRecord(source,raw,design.selection,visual,proofs,issues)
 const comparison=comparisonFor(design.selection,view,visual,prototype)
 const proposals=rows(raw.designEdits).filter(r=>readable(r)&&r.viewId===variant.viewId&&
  (r.platformId==null||r.platformId===variant.platformId)&&(!r.revision||r.revision===design.revision))
 const edit=proposals.length===1?proposals[0]:null
 const proposal=edit?{id:safeText(edit.id),title:shareable(edit.title),summary:shareable(edit.summary),
  reason:shareable(edit.reason),caseIds:cleanIds(edit.caseIds),proposedRevision:safeText(edit.proposedRevision)}:null
 const mode=proposal||raw.designMode==='small-edit'?'small-edit':options.length?'new-design':null
 return {options,visual,prototype,comparison,proposal,mode,explorationId:safeText(source.explorationId),scope:scopeOf(variant)}
}
