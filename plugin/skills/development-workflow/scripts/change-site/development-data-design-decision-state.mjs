import {intent,ref} from './development-data-context.mjs'
import {shareable} from './development-data-discovery-sources.mjs'

function viewActions(page,option){
 const actions={...page.baseActions}
 if(!option)return actions
 const target=actions.exploration
 actions.exploration=target&&option.matches?intent(target.page,{...target.params,option:option.id},target.area):null
 return actions
}

function view(page,option,mode,phase,candidate=null,reason=null){
 const viewedOptionId=option?.id??null
 const actions=viewActions(page,option)
 const planned=option?option.matches?ref('option',option.id):null:page.baseline.planned
 // A match to the exported capture never transfers to a newly viewed option.
 const other=!!option&&option.id!==page.visual.optionId
 const comparison=other?{...page.baseline,planned,comparable:false,
  before:option.beforeId?ref('archive',option.beforeId):page.baseline.before,
  differences:option.note?[option.note]:[],
  reason:'The displayed option has not been verified against this capture.'}:page.baseline
 return {...page,phase,candidate,viewedOptionId,mode,actions,comparison,reason,
  canChoose:page.canPreview&&(mode==='small-edit'?!!page.proposal:!!option?.matches)}
}

// No persistent state or user identity. The caller retains this projection
// only in the current overlay and replaces it from source on close or reload.
export function selectDesignDecision(page,options={}){
 const action=options.action??'view'
 if(!page.context)return page
 const lookup=id=>page.options.find(o=>o.id===id)
 const previous=lookup(page.viewedOptionId)
 if(['reset','done'].includes(action))return view(page,null,page.context.mode,'idle')
 const mismatched=['changeId','screenId','viewId','explorationId','key'].some(k=>
  options[k]!=null&&options[k]!==page.context[k])
 if(mismatched||options.baseRevision!=null&&options.baseRevision!==page.revision||
  page.candidate&&page.candidate.contextKey!==page.contextKey)
  return view(page,null,page.context.mode,'conflict',null,'The source changed. Reopen the decision for the current variant.')
 if(action==='cancel')return view(page,previous,page.mode,'preview')
 const mode=options.mode??(options.optionId!=null?'new-design':page.mode)
 const small=mode==='small-edit'
 const option=small?null:lookup(options.optionId??page.viewedOptionId??(action==='view'?page.options[0]?.id:null))
 if(!small&&(!option||mode!=='new-design')||small&&!page.proposal)
  return {...page,reason:'No matching proposal or option is available for this variant.'}
 if(action==='view')return view(page,option,mode,'preview')
 if(!page.canPreview||!small&&!option.matches)
  return view(page,option,mode,'preview',null,'This source is read-only or lacks a matching preview.')
 if(action==='confirm'){
  const staged=page.candidate
  if(page.phase!=='confirm'||!staged||staged.mode!==mode||staged.optionId!==(option?.id??null)||
   options.reason!=null&&shareable(options.reason)!==staged.reason)
   return view(page,previous,page.mode,'conflict',null,'Review the same candidate and its consequences before confirmation.')
  return view(page,option,mode,'confirmed',{...staged,confirmed:true})
 }
 if(!['choose','defer'].includes(action))return page
 const prior=page.candidate?.mode===mode&&page.candidate?.optionId===(option?.id??null)?page.candidate:null
 const reason=options.reason!=null?shareable(options.reason):prior?.reason??option?.note??page.proposal?.reason??null
 if(!reason||reason.length>1000)return view(page,option,mode,'preview',null,'Provide a shareable reason for the preview.')
 const deferred=action==='defer'
 const candidate={mode,optionId:option?.id??null,reason,contextKey:page.contextKey,baseRevision:page.revision,
  proposedRevision:small?page.proposal.proposedRevision:option.proposedRevision,
  deferred,confirmed:false,impact:page.consequences.affected}
 return view(page,option,mode,deferred?'deferred':'confirm',candidate)
}
