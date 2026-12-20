import {list,rows,safeText,uniqueIndex} from './workspace-data-shared.mjs'
import {cleanIds,ref,targetFor} from './development-data-context.mjs'
import {refs} from './development-data-path-stages.mjs'
import {shareable} from './development-data-discovery-sources.mjs'

export const lines=value=>list(value).map(shareable).filter(Boolean)
export function openQuestions(raw,request,decisions,issues){
 const recorded=rows(raw.questions)
 const initial=request?.decision.question
 const candidates=recorded.length?recorded:initial?[{text:initial,options:request.decision.options}]:[]
 const unique=uniqueIndex(candidates)
 const questions=[]
 for(const q of candidates){
  const text=shareable(q.text)
  if(!text||q.material===false||q.private===true||q.shared===false)continue
  const id=unique.get(q.id)===q?cleanIds([q.id])[0]??null:null
  if(q.id!=null&&!id)issues.push({code:'question-id',reason:'A question does not have a unique identity.',refs:[]})
  const selected=decisions.find(d=>d.id===(q.decisionId??q.decision?.id))
  const decision=selected?ref('decision',selected.id):null
  const state=issues.some(i=>i.code==='decision-conflict'&&i.refs.some(r=>r.id===decision?.id))?'conflict':
   safeText(q.state)||'open'
  questions.push({id,text,owner:shareable(q.owner),reason:shareable(q.reason),options:lines(q.options),
   material:q.material===true?true:null,state,decision})
 }
 return questions
}

// Keep the preview detached from the request, proof, recorded decision and D02-A
// answer. The caller retains it only in the current revision's local view.
export function selectDiscovery(page,options={}){
 const questionId=options.questionId??page.preview?.questionId
 const q=page.questions.find(q=>q.id&&q.id===questionId)
 const action=options.action
 const reset={...page,preview:null,previewReason:null}
 if(options.baseRevision!=null&&options.baseRevision!==page.revision)
  return {...reset,previewReason:'The revision changed. Review the question again.'}
 if(action==='discard')return reset
 if(!page.canPreview||!q||!['open','deferred'].includes(q.state.toLowerCase()))
  return {...reset,previewReason:'This question is available for reading only.'}
 if(!['defer','revisit','preview'].includes(action))return reset
 const answer=action==='preview'?shareable(options.answer):null
 if(action==='preview'&&(!answer||answer.length>1000))
  return {...reset,previewReason:'Provide a shareable answer for this preview.'}
 const state=action==='defer'?'deferred':action==='revisit'?'open':'preview'
 const effects=[answer?'Review the proposed answer before changing the recorded scope.':
  state==='deferred'?'The question remains open for handoff.':'The question is ready for review.',
  'No decision, permission or test result has changed.']
 if(q.reason)effects.unshift(q.reason)
 return {...reset,preview:{questionId,state,answer,effects,baseRevision:page.revision}}
}

export function discoveryEvidence(ctx,raw,origin,proofs,action,issues){
 const r=raw.reproduction,source=raw.evidence
 const allowed=ctx.options.canReadEvidence!==false&&raw.canReadEvidence!==false&&
  raw.evidenceAccess!=='denied'&&source?.private!==true&&source?.shared!==false&&
  r?.private!==true&&r?.shared!==false&&r?.canReadEvidence!==false
 if(!allowed)return {evidence:null,reproduction:null,access:'denied'}
 const platformId=safeText(r?.platformId??r?.target?.platformId??origin?.target?.platformId)
 const platform=targetFor(ctx.targets,platformId)
 const target=platform?{...platform,device:shareable(r?.target?.device??origin?.target?.device),
  environment:shareable(r?.target?.environment??origin?.target?.environment),
  build:shareable(r?.target?.build??origin?.target?.build)}:origin?.target??null
 const validTarget=!platformId||!!platform
 const artifacts=uniqueIndex(ctx.input.evidence)
 const runs=uniqueIndex(ctx.input.runs)
 const scoped=(record)=>{
  if(!record||record.shared===false||record.private===true)return []
  const cases=cleanIds([record.caseId],record.caseIds)
  const ids=cleanIds(record.evidenceIds,record.proofIds,refs(record.proofs).filter(p=>p.kind==='evidence').map(p=>p.id))
  if(!ids.length&&!cases.length)return []
  const selected=proofs.filter(p=>{
   if(!validTarget||cases.length&&!cases.includes(p.caseId)||ids.length&&!ids.includes(p.ref.id))return false
   if(['platformId','device','environment','build'].some(k=>target?.[k]!=null&&target[k]!==p.target?.[k]))return false
   if(record.attemptId!=null&&p.attemptId!==record.attemptId)return false
   return [artifacts.get(p.ref.id),runs.get(p.runId)].every(row=>row&&row.private!==true&&row.shared!==false&&row.canReadEvidence!==false)
  })
  if(ids.some(id=>!selected.some(p=>p.ref.id===id)))
   issues.push({code:'evidence',reason:'Some evidence cannot be matched to this case and target.',refs:[]})
  return selected
 }
 if(!validTarget)issues.push({code:'target',reason:'The requested target cannot be confirmed.',refs:[]})
 const reproduction=r&&r.shared!==false&&!r.private?{expected:shareable(r.expected),observed:shareable(r.observed),
  steps:lines(r.steps),target:validTarget?target:null,proofs:scoped(r)}:null
 const evidence=source?{title:shareable(source.title),summary:shareable(source.summary),proofs:scoped(source),
  destination:action}:null
 return {evidence,reproduction,access:evidence||reproduction?'ready':'empty'}
}
