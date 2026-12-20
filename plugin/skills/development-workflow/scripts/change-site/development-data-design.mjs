import {rows,safeText,uniqueIndex} from './workspace-data-shared.mjs'
import {cleanIds,ref,intent} from './development-data-context.mjs'
import {sharedRequest} from './development-data-request-source.mjs'
import {stagePage} from './development-data-path-stages.mjs'
import {shareable} from './development-data-discovery-sources.mjs'
import {designExample} from './development-data-design-demo.mjs'
import {variantIndex,variantRows} from './development-data-design-variants.mjs'
import {selectDesign} from './development-data-design-selection.mjs'

const issue=(code,reason,screenId)=>({code,reason,refs:screenId?[ref('screen',screenId)]:[]})
function collect(ctx,group,requirements,map,issues){
 const design=ctx.workspace.design
 const source=uniqueIndex(ctx.input.screens),components=uniqueIndex(design.components),docs=uniqueIndex(ctx.input.docs)
 const direct=new Set(cleanIds(group.screenIds,group.designScope?.screenIds,group.directIds,
  map.roots.filter(r=>r.kind==='screen').map(r=>r.id)))
 const related=new Set(cleanIds(group.scope?.screens,group.designScope?.supportingIds,
  map.nodes.filter(n=>n.kind==='screen'&&n.confirmed).map(n=>n.id)))
 const featureIds=new Set(cleanIds(group.featureIds,group.scope?.features,requirements.features.map(f=>f.id)))
 const requirementIds=new Set(requirements.requirements.map(r=>r.id))
 const criterionIds=new Set(requirements.criteria.map(r=>r.id))
 const screens=[],variants=[],references=[]
 const scopes=new Set(cleanIds(group.screenIds,group.designScope?.screenIds,[...related]))
 const index=variantIndex(ctx)
 const ambiguous=new Set()
 for(const s of design.screens){
  const screenId=s.id
  const linked=s.featureIds.some(id=>featureIds.has(id))||s.requirementIds.some(id=>requirementIds.has(id))||
   s.criterionIds.some(id=>criterionIds.has(id))
  if(!direct.has(screenId)&&!related.has(screenId)&&!linked)continue
  scopes.delete(screenId)
  const raw=source.get(screenId)
  if(!raw||s.ambiguous||!sharedRequest(raw,ctx.project.id)){
   if(!ambiguous.has(screenId))issues.push(issue('screen-identity','A screen is unavailable or ambiguous.'))
   ambiguous.add(screenId)
   continue
  }
  const flows=design.flows.filter(f=>f.startId===screenId||f.steps.some(a=>a.from===screenId||a.to===screenId))
   .filter(f=>f.id).map(f=>ref('flow',f.id))
  const documents=cleanIds([s.docId]).filter(id=>docs.has(id)&&sharedRequest(docs.get(id),ctx.project.id)).map(id=>ref('document',id))
  const known=s.componentIds.filter(id=>components.has(id))
  const isDirect=direct.has(screenId)
  const status=s.designStatus||s.designPhase||(s.options.length&&!s.approval?'Awaiting selection':null)
  screens.push({id:screenId,screenId,name:shareable(s.name)||screenId,featureIds:s.featureIds,flows,
   navigationKind:s.navigationKind??null,route:shareable(s.route),scope:isDirect?'direct':'supporting',
   reason:isDirect?'Referenced by the development.':linked?'Linked to the scoped feature or requirement.':'Related through the impact map.',
   status,documents,componentIds:known,layerIds:s.layerIds,layers:s.layers.map(shareable).filter(Boolean),
   components:known.map(id=>({id,name:shareable(components.get(id).name)||id})),
   componentNames:s.components.map(shareable).filter(Boolean),states:s.states,explorationId:s.explorationId??null})
  const entries=variantRows(index,s,raw,issues)
  for(const variant of entries.variants)variant.status??=status
  variants.push(...entries.variants)
  references.push(...entries.references)
 }
 for(const id of scopes)issues.push(issue('missing-screen','A referenced screen could not be loaded.',id))
 for(const proposal of rows(group.designScope?.proposed)){
  const id=safeText(proposal.id)
  if(!id||!sharedRequest(proposal,ctx.project.id)||source.has(id)||screens.some(s=>s.id===id))continue
  screens.push({id,screenId:id,scope:'proposed',proposed:true,name:shareable(proposal.name)||id,
   featureIds:cleanIds(proposal.featureIds),route:null,navigationKind:null,reason:shareable(proposal.reason),
   flows:[],states:[],documents:[],componentIds:[],layerIds:[],components:[],layers:[],status:'Proposed'})
 }
 return {screens,variants,references,library:null,known:Array.isArray(ctx.input.screens)&&!ambiguous.size}
}

export function developmentDesign(ctx,path,requirements,map){
 const {work,draft,title,active,revision}=requirements
 const design=ctx.workspace.design,group=ctx.groups.get(work?.id)
 const demo=designExample(ctx,work)
 const stage=path.stages.find(s=>s.page==='design')
 const omitted=path.scope.skipped.find(s=>stagePage(s.label)==='design')
 const config=group?.designScope
 const source=work?[ref('change',work.id)]:[]
 const issues=[]
 const inventory={screens:[],variants:[],references:[],known:false,library:null}
 let state='unavailable',applies=null,reason=null
 if(!work){
  state=requirements.state==='pending'?'pending':'unavailable'
  reason='A recorded development is needed for a screen scope.'
 }else if(demo){
  Object.assign(inventory,demo,{known:true})
  applies=true
  state='ready'
 }else if(config?.revision!=null&&config.revision!==revision){
  state='partial'
  reason='The screen scope belongs to another revision.'
 }else if(design.availability.screens==='pending'){
  state='pending'
  reason='The screen index has not loaded yet.'
 }else if(design.hasUI===false){
  applies=false
  reason='This project records no user interface.'
  state='empty'
  inventory.known=true
 }else{
  Object.assign(inventory,collect(ctx,group,requirements,map,issues))
  const skip=config?.applies===false?shareable(config.reason):stage?.applies===false?shareable(stage.reason):
   !stage?shareable(omitted?.reason):null
  if(skip&&!inventory.screens.length&&!issues.length){
   applies=false
   reason=skip
   inventory.known=true
   state='empty'
  }else{
   if(skip)issues.push(issue('design-scope','The exclusion conflicts with linked screen records.'))
   if(inventory.screens.length||config?.applies===true)applies=true
   if(!inventory.screens.length)reason=issues[0]?.reason||'No screen mapping is recorded for this development.'
   state=issues.length?'partial':inventory.screens.length?'ready':inventory.known?'empty':'unavailable'
  }
 }
 const applicability={applies,reason,source}
 const actions={history:map.actions.history,handoff:map.actions.handoff,roadmap:requirements.actions.roadmap,
  task:requirements.actions.task,planning:work&&applies===false?intent('planning',{change:work.id}):null}
 const canCorrect=!!demo&&!ctx.snapshot.offline&&!ctx.options.readOnly&&!ctx.input.readOnly&&ctx.options.canEdit!==false
 const page={title,work,draft,active,revision,example:!!demo,applicability,actions,state,reason,issues,
  summary:demo?.summary||requirements.request?.original||requirements.request?.summary||null,
  canCorrect,inventory,selection:null}
 return selectDesign(page,ctx.options.designSelection)
}
