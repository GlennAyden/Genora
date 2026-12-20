import {intent,ref} from './development-data-context.mjs'
import {requestSource} from './development-data-request-source.mjs'

const back=intent('all-developments')
const blockedActions={path:null,discovery:null,continue:null,back}
const noDecision={question:null,options:[],affected:[],answer:null,canUndo:false,canCorrect:false,canCancel:false,corrected:false}
const noOrigin={area:null,ref:null,related:[],target:null,returnTo:back}

function empty(data,conflict){
 const state=conflict?'partial':data.sourceState
 return {...data,state,availability:{requests:data.sourceState,request:state,draft:state},
  origin:noOrigin,request:null,matches:[],draft:null,preview:null,actions:blockedActions,
  decision:{...noDecision,state:conflict?'conflict':'empty',
   reason:conflict?'The selected request is no longer available.':state==='pending'?'Loading shared requests.':
    state==='partial'?'Review ambiguous or missing request IDs.':'No shared request is available.'}}
}

function classificationExamples(source){
 if(!source.demo)return []
 return source.entries.filter(({draft})=>draft?.draftId==='DEMO-S01'||draft?.draftId?.startsWith('SAMPLE-'))
  .map(({draft,request})=>({id:draft.draftId,requestId:request.id,title:draft.title,kind:draft.kind,
   summary:request.summary,reason:draft.reasons[0]}))
  .sort((a,b)=>a.id.localeCompare(b.id,'en',{numeric:true}))
}

// The browser owns one ephemeral selection per project + revision + request.
// The same selector is used on initial load and on return from another page.
export function selectNewDevelopment(data,options={}){
 const key=Object.hasOwn(options,'requestId')?options.requestId:data.request?.id
 const record=key===undefined?data.entries[0]:data.entries.find(e=>e.request.id===key)
 if(!record)return empty(data,key!=null)
 const {request,origin,matches,decision,variants,changes,baseRevision}=record
 const same=data.request?.id===request.id
 const stale=!!(baseRevision&&baseRevision!==data.revision||
  options.baseRevision!=null&&options.baseRevision!==baseRevision||
  options.projectId!=null&&options.projectId!==data.projectId)
 const conflict=stale||decision.state==='conflict'
 const editable=data.demo&&!data.readOnly&&!data.offline&&!record.readonly&&!conflict&&!origin.missing
 const editableDraft=editable&&decision.state==='new'&&!!record.draft
 const withdrawn=editableDraft&&(options.withdrawn===true||same&&data.decision?.state==='withdrawn')
 const wantsCorrection=options.corrected??(same&&data.decision?.corrected)
 const corrected=!!(editable&&variants.corrected&&(withdrawn&&same&&data.decision?.state==='withdrawn'?
  data.decision.corrected:wantsCorrection))
 const requestedAnswer=Object.hasOwn(options,'answer')?options.answer:same?data.decision?.answer:null
 const answer=editable&&decision.state==='clarification'&&['private','shared','later'].includes(requestedAnswer)?requestedAnswer:null
 const choice=answer&&variants[answer]
 const draft=corrected?variants.corrected:choice||record.draft
 const current=conflict?'conflict':withdrawn?'withdrawn':decision.state
 const reason=stale?'The source revision changed. Reload the request before comparing drafts.':
  conflict?'The referenced work is missing, ambiguous or no longer open.':
  withdrawn?'This draft was withdrawn in the simulation.':
  origin.missing?'The source or its target is unavailable.':
  data.offline?'Offline snapshot. Review the available request only.':
  data.readOnly||record.readonly?'Read-only preview. No project changes can be saved here.':
  current==='discussion'?'No action was requested.':
  current==='audit'||current==='investigation'?'Review only. No changes are authorized.':null
 const canReview=!withdrawn&&!conflict&&current!=='discussion'&&!origin.missing
 const changeId=canReview&&current==='follow-up'?matches.find(m=>m.confirmed)?.workId:null
 const route=changeId?{change:changeId}:{}
 const canOpen=canReview&&(!!request.id||!!changeId)
 const actions={
  back:origin.returnTo,
  discovery:canOpen?intent('discovery',route):null,
  path:canOpen&&draft&&(choice||!['ambiguous','clarification'].includes(current))?intent('development-path',route):null,
  continue:changeId&&!corrected&&canReview?record.continuation:null
 }
 const prior=changeId?ref('change',changeId):draft?.draftId?ref('draft',draft.draftId):null
 const preview=canReview&&(draft||matches.length)?{prior,added:corrected?changes.added:[],
  removed:corrected?changes.removed:[],recheck:corrected?changes.recheck:[],revisit:corrected?changes.revisit:[],
  destination:actions.continue||actions.discovery,original:record.draft,correction:variants.corrected??null}:null
 const incomplete=conflict||origin.missing||draft?.incompleteTargets
 return {...data,state:incomplete?'partial':data.sourceState,
  availability:{requests:data.sourceState,request:incomplete?'partial':'ready',draft:!draft?'empty':incomplete?'partial':'ready'},
  origin,request,matches:conflict?matches.map(m=>({...m,confirmed:false,destination:null})):matches,
  draft,decision:{...decision,state:current,answer,corrected,reason,
   canUndo:editable&&!withdrawn&&(corrected||!!answer),canCorrect:editable&&!withdrawn&&!!variants.corrected,
   canCancel:editableDraft&&!withdrawn},preview,actions}
}

export function newDevelopment(ctx,register){
 const source=requestSource(ctx,register)
 return selectNewDevelopment({...source,classifications:classificationExamples(source)},ctx.options)
}
