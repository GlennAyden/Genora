import {taskOrder} from './delivery-model.mjs'
import {intent,ref} from './development-data-context.mjs'

// This view consumes the current Roadmap selection. Column membership and
// table attributes share a single row per visible ID and never mutate a task.
const order=taskOrder.flatMap(status=>status==='Done'?['Review',status]:[status])
const natural=new Intl.Collator('en',{numeric:true,sensitivity:'base'}).compare

function visibleRows(road){
 const tasks=new Map(road.tasks.map(t=>[t.id,t]))
 const groups=new Map(road.groups.map(g=>[g.id,g]))
 const blockers=new Map()
 for(const edge of road.edges){
  if(!edge.blocking)continue
  if(!blockers.has(edge.to))blockers.set(edge.to,[])
  blockers.get(edge.to).push(ref('task',edge.from))
 }
 const active=tasks.get(road.plan?.activeTask)?.milestoneId
 const ids=road.selection.visibleIds
 // In dependency order, bring the milestone under review to the front.
 // A user-selected order always takes precedence. The original edges remain intact.
 const focus=road.selection.sort==='order'&&active?new Set(groups.get(active)?.visibleIds):null
 const sequence=focus?.size?[...focus,...ids.filter(id=>!focus.has(id))]:ids
 return sequence.map(id=>{
  const t=tasks.get(id)
  const group=t.groupKind==='milestone'?groups.get(t.milestoneId):null
  const names=t.targets.map(target=>target.name).filter(Boolean)
  return {task:id,changeIds:t.changeIds,changeId:t.changeId,state:t.column,label:t.label,
   milestone:group?.name??null,milestoneId:group?.id??null,milestoneProgress:group?.progress??null,
   prerequisites:t.depends,targets:t.targets,target:t.target,targetLabels:names.length?names:t.target?[t.target]:[],
   blockers:blockers.get(id)??[],blockedReason:t.blockedReason,reopened:t.reopened,destination:t.destination}
 })
}

function boardColumns(road,entries){
 const grouped=new Map(order.map(state=>[state,[]]))
 const extras=new Set()
 for(const task of road.tasks)if(!grouped.has(task.column))extras.add(task.column)
 for(const state of [...extras].sort(natural))grouped.set(state,[])
 for(const row of entries)grouped.get(row.state).push(row.task)
 return [...grouped].map(([state,ids])=>({state,ids,count:road.summary.recordCount==null?null:ids.length}))
}

export function selectBoardList(road,{viewMode='board',task,attempt}={}){
 const {scope,selection,summary,availability}=road
 const mode=viewMode==='board'||viewMode==='list'?viewMode:null
 const fallback=scope.valid?intent('roadmap',{change:scope.changeId}):null
 const entries=mode?visibleRows(road):[]
 const columns=mode?boardColumns(road,entries):[]
 const selected=task==null?null:entries.find(r=>r.task===task)
 const ambiguous=selected&&selected.changeIds.length>1&&!scope.changeId
 const detail=selected&&!ambiguous&&(attempt==null||attempt===selected.destination?.params.attempt)?
  selected.destination:null
 const issue=!mode?'Unknown view. Return to Roadmap.':
  task!=null&&!selected?'The selected task is outside the visible results.':
  ambiguous?'Choose a development for this shared task.':
  attempt!=null&&!detail?'The requested attempt is unavailable.':null
 return {mode,state:mode?road.state:'unavailable',scope,selection,summary,
  availability:{...availability,columns:mode?availability.tasks:'unavailable',rows:mode?availability.visible:'unavailable'},
  columns,cards:entries,rows:entries,detail,fallback,reason:issue}
}
