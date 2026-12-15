import {statusCode} from './standard-process.mjs'

const rank=['not applicable','ready','unknown','review','blocked']
const item=(id,status,message,action)=>({id,status,message,action})
function summarize(code,rows,message){
 if(!rows.length)return {code,status:rank[0],ids:[],message,action:'No additional approval required for this scope.'}
 const level=rows.reduce((level,r)=>Math.max(level,rank.indexOf(r.status)),0)
 const shown=rows.filter(r=>level>1?rank.indexOf(r.status)>1:r.status===rank[level])
 const collect=k=>[...new Set(shown.map(r=>r[k]))]
 return {code,status:rank[level],ids:collect('id').slice(0,64),message:collect('message').join(' '),action:collect('action').join(' ')}
}

function scope(m,inv,{screenIds=[],featureIds=[],changeId}){
 const specific=new Set(screenIds),features=new Set(featureIds)
 if(!specific.size&&changeId){
  const group=m.content?.changePages?.items?.find(g=>g.id===changeId||g.events?.includes(changeId))
  for(const id of group?.scope?.screens||[])specific.add(id)
  for(const e of m.events||[])if(e.id===changeId||e.changeId===changeId)
   for(const id of e.affectedIds||[]){
    const record=inv.nodes?.get?.(id)
    if(record?.type==='screens')specific.add(id)
    if(record?.parent&&['actions','views'].includes(record.type))specific.add(record.parent)
   }
 }
 // A selected screen never obligates siblings in a shared feature or exploration.
 if(specific.size||changeId)return specific
 const screens=new Set()
 for(const s of m.screens||[])if(!features.size||s.featureIds?.some(id=>features.has(id)))screens.add(s.id)
 for(const t of m.implementations||[])if(features.has(t.featureId))for(const id of t.screenIds||[])screens.add(id)
 return screens
}

function visual(s,status,hybrid,assets,inv){
 const id=s.id,a=s.approval,views=s.views||[],active=views.filter(v=>v.design)
 if(s.options?.length||['Draft','In Review','Rejected'].includes(status))
  return item(id,'blocked','A visual direction still needs a decision.','Review the scoped alternatives or revision and record the explicit selection.')
 if(!active.length&&(hybrid||status==='Approved'))
  return item(id,'blocked','An active design is missing.','Restore the selected design before handoff.')
 if(status!=='Approved'||!a?.reason?.trim()||!Number.isFinite(Date.parse(a?.at))||!a.optionId)
  return item(id,hybrid||s.explorationId?'blocked':'unknown','The visual decision could not be confirmed.','Check the recorded selection, time and rationale for this screen.')
 if(s.explorationId&&s.explorationId!==a.explorationId)
  return item(id,'blocked','The decision belongs to another exploration.','Confirm the choice for the current exploration.')
 let unknown=false
 for(const v of active){
  const owned=inv.owned?.get?.(v.id)?.find(([kind])=>kind==='design')
  const hash=owned?owned[1]:assets.get(v.design.replaceAll('\\','/'))
  if(hash===null||hash&&v.designRevision&&hash!==v.designRevision)
   return item(id,'blocked','An approved design is missing or changed.','Restore the approved revision or review the revised asset.')
  if(!hash||!v.designRevision)unknown=true
 }
 if(unknown)return item(id,'unknown','The current design revision could not be verified.','Check the design reference against the local inventory.')
 if((s.expectedStates||[]).some(state=>!active.some(v=>v.state===state)))
  return item(id,'review','Some expected states lack a design.','Review the mapped states and document applicable variants.')
 if((s.explorationId||hybrid)&&!s.layerIds?.length&&!s.layers?.length)
  return item(id,'review','The screen has no mapped layers.','Check the screen and layer map in Experience.')
 return item(id,'ready','The visual decision matches the active design.','Keep this reference for handoff.')
}

// The existing prototype inspector checks runtime, source and image hashes,
// variant identity, approval timing and signature. A screenshot alone cannot pass.
function prototype(s,inv,visualState){
 const id=s.id
 const state=inv.prototypes?.get?.(id)?.prototypeState??s.prototypeState
 if(visualState==='blocked')return item(id,'blocked','Visual approval is unresolved.','Resolve the visual decision before approving the prototype.')
 if(!s.codePrototype||state==='missing')return item(id,'blocked','The selected direction has no registered code prototype.','Register one prototype for the selected direction.')
 if(state==='stale')return item(id,'blocked','The prototype no longer matches its approved inputs.','Review the changed revision and update its registration.')
 if(state==='review')return item(id,'blocked','The code prototype awaits a separate decision.','Review the recorded revision and capture its explicit approval.')
 if(state!=='approved'||!s.codePrototype.approval||!s.codePrototype.revision||s.codePrototype.visualAt!==s.approval?.at)
  return item(id,'unknown','Current prototype approval could not be verified.','Inspect the original prototype registration and current source files.')
 return item(id,'ready','The current code prototype has an independent approval.','Verify production behavior separately.')
}

export function designCompliance(m,inv={},options={}){
 const screens=new Map((m.screens||[]).map(s=>[s.id,s]))
 const assets=new Map((inv.assets||[]).map(x=>[x.path,x.hash]))
 const directions=[],prototypes=[]
 const small=/^(?:small|minor|kecil)$/i.test(options.scale)
 for(const id of scope(m,inv,options)){
  const s=screens.get(id)
  if(!s){
   directions.push(item(id,'unknown','A scoped screen was not found.','Check the screen ID and its change links.'))
   continue
  }
  const status=inv.rules?.status?.design?statusCode(inv.rules,'design',s.designStatus):s.designStatus
  const hybrid=s.approval?.workflow==='hybrid'||!!s.codePrototype
  const pending=s.options?.length||s.explorationId&&status!=='Approved'||['In Review','Rejected'].includes(status)
  // Neither a large change, an existing screen, nor an implementation capture
  // alone establishes that a new design was requested.
  if(!hybrid&&!pending&&(small||!s.approval&&!s.designStatus&&!s.views?.some(v=>v.design)))continue
  if(!m.schemaVersion){
   const legacy=item(id,'unknown','Legacy evidence does not establish current approval.','Review existing references in place. No migration is required.')
   directions.push(legacy)
   if(hybrid)prototypes.push(legacy)
   continue
  }
  const review=visual(s,status,hybrid,assets,inv)
  directions.push(review)
  if(hybrid)prototypes.push(prototype(s,inv,review.status))
 }
 return [
  summarize('visual-approval',directions,'No new visual decision is indicated in this scope.'),
  summarize('prototype-approval',prototypes,'No selected design in this scope requires a code prototype.')
 ]
}
