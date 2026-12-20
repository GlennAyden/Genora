import {list,rows,safeText} from './workspace-data-shared.mjs'
import {cleanIds,intent,ref} from './development-data-context.mjs'
import {shareable} from './development-data-discovery-sources.mjs'
import {refs} from './development-data-path-stages.mjs'
import {impactExample} from './development-data-impact-demo.mjs'
import {impactGraph} from './development-data-impact-graph.mjs'
import {selectImpactAnalysis,traceImpact} from './development-data-impact-selection.mjs'

const issue=(code,reason,refs=[])=>({code,reason,refs})
const pathKey=value=>safeText(value)&&!/^([/\\]|[a-z]:)/i.test(value)&&!/(^|[/\\])\.\.([/\\]|$)/.test(value)?
 value.replaceAll('\\','/').replace(/^\.\//,''):null
const fields=['features','screens','endpoints','services','entities','cases','tasks','criteria','requirements',
 'modules','components','implementations','bindings','actions','evidence','docs','targets']

function sourceData(ctx,work,issues){
 const example=impactExample(ctx,work)
 const hidden=new Set(),platforms=new Map()
 if(example)return {...example,demo:true,staleFlow:false,staleRegistry:false,context:[],hidden,platforms,
  targets:ctx.targets,truncation:null,unresolved:[],limits:[]}
 const a=ctx.workspace.architecture,g=ctx.groups.get(work.id),content=ctx.input.content??{}
 const staleFlow=!!(a.codeRevision&&ctx.snapshot.revision&&a.codeRevision!==ctx.snapshot.revision)
 const staleRegistry=!!(content.registry?.revision&&ctx.snapshot.revision&&content.registry.revision!==ctx.snapshot.revision)
 if(staleFlow)issues.push(issue('stale-flow','Code flow and project revisions differ. Flow paths are unverified.'))
 if(staleRegistry)issues.push(issue('stale-registry','The registry belongs to a different revision. Its relationships are unavailable.'))
 for(const key of ['flow','registry'])if(a.availability[key]==='pending')issues.push(issue('pending','Waiting for '+key+' data.'))
 for(const key of fields)for(const row of rows(ctx.input[key])){
  if(row.private||row.shared===false||key==='evidence'&&ctx.options.canReadEvidence===false)hidden.add(row.id)
  const ids=cleanIds(row.targetIds,row.platformIds,[row.platformId])
  if(ids.length)platforms.set(row.id,ids)
 }
 for(const row of [...rows(content.flow?.nodes),...rows(content.registry?.entries)]){
  if(row.private||row.shared===false)hidden.add(row.id)
 }
 const events=work.eventIds.map(id=>ctx.events.get(id)).filter(e=>e&&!e.private&&e.shared!==false)
 const roots=cleanIds(g.directIds,events.flatMap(e=>list(e.affectedIds)))
 const context=cleanIds(...fields.map(k=>g.scope?.[k]),rows(g.testImpact?.items).map(x=>x.caseId))
 // Resolve changed files by an exact, safe project-relative path only.
 // A file with more than one matching symbol is context, not a chosen root.
 const changed=new Set(events.flatMap(e=>list(e.changedFiles)).map(pathKey).filter(Boolean))
 if(changed.size){
  const matches=new Map()
  for(const n of a.nodes){
   for(const name of [n.source,n.code,...list(n.codeFiles)]){
    const key=pathKey(name)
    if(!changed.has(key))continue
    if(!matches.has(key))matches.set(key,new Set())
    matches.get(key).add(n.id)
   }
  }
  for(const key of changed){
   const ids=matches.get(key)
   if(ids?.size===1&&!staleFlow)roots.push(...ids)
   else{
    if(ids)context.push(...ids)
    issues.push(issue('file','A changed file has no unique, current source mapping.'))
   }
  }
 }
 const limits=[...a.limits.map(shareable).filter(Boolean)]
 if(a.unresolvedCode?.length)limits.push('Unresolved code references remain in the source map.')
 return {nodes:a.nodes,edges:a.edges,roots:cleanIds(roots),context,targets:ctx.targets,hidden,platforms,limits,
  notes:[],assumptions:[],staleFlow,staleRegistry,truncation:a.truncation,unresolved:a.unresolved,
  summary:shareable(g.impactSummary)||shareable(g.goal)||shareable(g.summary)}
}

function coverageFor(source,graph,trace,issues){
 const visible=new Set(trace.nodes.map(n=>n.id))
 const missing=source.roots.filter(id=>!graph.nodes.has(id)&&!source.hidden.has(id)).map(id=>ref('record',id))
 for(const e of [...source.unresolved,...graph.unresolved]){
  if(!visible.has(e.from)&&!visible.has(e.to))continue
  for(const id of [e.from,e.to])if(safeText(id)&&!source.hidden.has(id)&&!graph.nodes.has(id))missing.push(ref('record',id))
 }
 const unresolved=refs(missing)
 if(unresolved.length)issues.push(issue('unresolved','Some source records are missing or ambiguous.',unresolved))
 if(!source.roots.length)issues.push(issue('missing','No direct change reference is recorded.'))
 const unsupported=trace.nodes.filter(n=>!n.confirmed&&n.confidence!=='proposed').map(n=>n.ref)
 if(unsupported.length)issues.push(issue('unconfirmed','No verified source confirms these objects.',unsupported))
 const truncated=!!source.truncation||trace.truncated
 if(truncated)issues.push(issue('truncated','The source or traversal reached a limit. Use the available list and check the original records.'))
 return {unresolved,issues,truncated,excluded:truncated?null:0,limits:source.limits,
  staleRegistry:source.staleRegistry,staleFlow:source.staleFlow}
}

export function impactAnalysisData(ctx,requirements,road){
 const {work,draft,title,active,revision}=requirements
 const id=work?.id
 const issues=[]
 const workspace=intent('Architecture',{tab:'Impact'},'workspace')
 const actions={workspace,history:work?intent('change-history',{change:id}):null,
  requirements:work||draft?intent('requirements',{change:id}):null,design:work?intent('design',{change:id}):null,
  handoff:requirements.actions.handoff,task:requirements.actions.task,review:null,risk:null}
 const base={work,draft,title,active,revision,actions,issues,targets:[],scenario:null,selection:{},example:false,
  coverage:{issues,truncated:false,unresolved:[],excluded:null,limits:[]},summary:null,assumptions:[],notes:[],
  roots:[],nodes:[],edges:[],paths:[],canSimulate:false}
 if(!work)return selectImpactAnalysis({...base,state:requirements.state==='pending'?'pending':'unavailable',
  reason:'Select a recorded development to review mapped impact.'})
 const source=sourceData(ctx,work,issues)
 const graph=impactGraph(ctx,requirements,road,source)
 const roots=source.roots.map(id=>graph.nodes.get(id)?.ref).filter(Boolean)
 if(roots.length===1&&graph.nodes.get(roots[0].id).confirmed)
  actions.workspace=intent('Architecture',{tab:'Impact',item:graph.nodes.get(roots[0].id).sourceId},'workspace')
 const trace=traceImpact(graph,roots,source.context)
 const {nodes,edges,paths}=trace
 const coverage=coverageFor(source,graph,trace,issues)
 const targets=[...new Map(nodes.flatMap(n=>n.targets).map(t=>[t.platformId,t])).values()]
 const review=nodes.find(n=>n.kind==='test'&&n.needsReview)
 actions.review=review?.destination??null
 const state=issues.some(i=>i.code==='pending')&&!nodes.length?'pending':
  !nodes.length?'empty':issues.length?'partial':'ready'
 const canSimulate=!!revision&&!source.staleFlow&&!source.staleRegistry&&nodes.some(n=>n.direct&&n.confirmed)
 const data={...base,state,example:source.demo===true,reason:nodes.length?null:issues[0]?.reason||'No mapped objects in this scope.',
  summary:source.summary,assumptions:source.assumptions,notes:source.notes,targets,roots,nodes,edges,paths,coverage,canSimulate}
 return selectImpactAnalysis(data,ctx.options.impactFilters)
}
