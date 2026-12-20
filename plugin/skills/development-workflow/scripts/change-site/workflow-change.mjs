import {basename,join} from 'node:path'
import MarkdownIt from 'markdown-it'
import {frontMatter} from './content-language.mjs'
import {mapPackage} from './adaptive-documents.mjs'
import {documentSections,plain,isMermaid} from './document-pages.mjs'
import {changePages,collectReferences} from './change-pages.mjs'
import {changeRows,activeChange} from './change-model.mjs'
import {resolvePackage} from './package-alias.mjs'
import {milestones,taskSteps,taskStatus} from './delivery-model.mjs'

const list=items=>Array.isArray(items)?items:[]
const distinct=items=>[...new Set(items.filter(Boolean))]
const markdown=new MarkdownIt({html:false,linkify:true})
const blank=/^(?:[-–—.\s*]+|todo|tbd|pending|placeholder|belum diisi)$/i

// Consume the inventory's own Markdown snapshot. Do not select new files,
// follow links into another checkout, mutate the project or rebuild indexes.
export function changeProjection(m,inv){
 const source=inv.root||'.room',pages=[],docs=[],byId=new Map()
 let bytes=0,limited=false
 for(const doc of inv.docs||[]){
  if(!/^changes\/.+\.md$/i.test(doc.path)||/^changes\/(?:readme|index)\.md$/i.test(doc.path))continue
  const raw=inv.documentTexts?.get(doc.path)
  if(typeof raw!=='string'||pages.length>=384||(bytes+=Buffer.byteLength(raw))>4194304){limited=true;continue}
  const body=raw.slice(frontMatter(raw).length),tokens=markdown.parse(body,{}),headings=new Map()
  for(const [i,t] of tokens.entries())if(t.type==='heading_open'){
   const key='heading-'+i
   t.attrSet('id',key)
   headings.set(key,plain(tokens[i+1]?.children))
  }
  const url='change-doc-'+docs.length+'.html'
  const page={...doc,url,root:source,file:join(source,doc.path),name:basename(doc.path).toLowerCase(),body,tokens,headings}
  pages.push(page)
  docs.push({...doc,url,file:page.name})
  byId.set(doc.id,page)
 }
 const scratch={...m,docs}
 const supplied=m.content?.changePages?.items
 const groups=supplied||changePages(scratch,pages,source,{inv,sections:documentSections}).items
 return {byId,limited,groups:changeRows(supplied?m:scratch,groups)}
}
function visible(page){
 const words=[]
 for(const [i,t] of page.tokens.entries()){
  if(t.type!=='inline'||page.tokens[i-1]?.type==='heading_open')continue
  const text=plain(t.children)||t.content
  const meaningful=text.replace(/<!--[\s\S]*?-->/g,'').trim()
  if(meaningful&&!blank.test(meaningful)&&!/^(?:scale|skala|status|version|versi|priority|prioritas|type|jenis perubahan)\s*:/i.test(meaningful))
   words.push(meaningful)
 }
 return words.join('\n')
}

// This is a structural check, not a claim that a renderer executed the graph.
function earlyFlow(page){
 for(const [i,t] of page.tokens.entries()){
  if(t.type==='heading_open'&&t.tag==='h1')continue
  if(t.type==='inline'&&page.tokens[i-1]?.type==='heading_open'&&page.tokens[i-1].tag==='h1')continue
  if(t.type==='inline'&&/^<!--[\s\S]*?-->$/.test(t.content.trim()))continue
  if(t.type==='paragraph_open'||t.type==='paragraph_close'||t.type==='heading_close')continue
  if(!isMermaid(t)||t.level!==0)return ''
  const last=page.body.split(/\r?\n/)[t.map[1]-1]?.trim()||''
  if(!last.startsWith(t.markup))return ''
  const body=t.content.replace(/^[ \t]*%%.*$/gm,'').trim()
  if(!/^(?:flowchart|graph)\s+(?:TD|TB|BT|LR|RL)\b/.test(body))return ''
  // Quoted text and node labels are not edges. This is only a structural gate.
  const structure=body.replace(/"(?:\\.|[^"\\])*"/g,'""').replace(/%%[^\n]*/g,'')
  let depth=0,edges=''
  for(const ch of structure){
   if(ch==='[')depth++
   if(!depth)edges+=ch
   if(ch===']'){
    if(--depth<0)return ''
    if(!depth)edges+=']'
   }
  }
  if(depth||!/(?:--+>|==+>|-\.+->)\s*\S/.test(edges))return ''
  return body
 }
 return ''
}
function taskRefs(text,page,inv){
 const group={refs:new Set()},unresolved=new Set()
 collectReferences(group,page.id,text,inv.nodes)
 for(const [token] of text.matchAll(/[\w]+(?:-[\w]+)*/g)){
  if(inv.nodes.get(token)?.type==='tasks')group.refs.add(token)
  else if(/^(?:TASK-|T)\d+$/i.test(token))unresolved.add(token)
 }
 return {ids:[...group.refs].filter(id=>inv.nodes.get(id)?.type==='tasks'),unresolved:[...unresolved],ambiguous:!!group.ambiguous}
}
export function taskChecks(tasks,required,add){
 const current=tasks.filter(t=>taskStatus(t)!=='Cancelled')
 const unfinished=current.filter(t=>taskStatus(t)!=='Done').map(t=>t.id)
 const incomplete=[],unknown=[]
 for(const task of current){
  const steps=taskSteps(task).filter(s=>s.status!=='Cancelled')
  const ids=list(task.steps).map(s=>s?.id).filter(Boolean)
  if(!steps.length||new Set(ids).size!==ids.length||steps.some(s=>!s.name?.trim()||!s.status))unknown.push(task.id)
  if(steps.some(s=>s.status&&s.status!=='Done'))incomplete.push(task.id)
 }
 const absent=required?'unknown':'not applicable'
 const task=!current.length?absent:unfinished.length?'blocked':'ready'
 add('task-completion',task,unfinished.length?unfinished:current.map(t=>t.id),
  !current.length?'No active task is mapped.':unfinished.length?'Some mapped tasks are incomplete or need another review.':'Mapped tasks are marked done.',
  'Check task status and current evidence in Delivery.')
 const status=!current.length?absent:incomplete.length?'blocked':unknown.length?'unknown':'ready'
 add('step-completion',status,[...incomplete,...unknown],
  status==='ready'?'All recorded active steps are marked done.':status==='blocked'?'Some task steps are still open.':
   status==='unknown'?'Step completion cannot be confirmed from the available records.':'No step checklist is required for this scope.',
  'Keep existing step text. Confirm individual outcomes when evidence is available.')
}

export function changeCompliance(m,inv,{featureIds=[],changeId,scale,planning=false,projection}={}){
 const checks=[],selected=new Set(featureIds)
 const add=(code,status,ids,message,action)=>checks.push({code,status,ids:distinct(ids).slice(0,64),message,action})
 const result={checks,featureIds:[],screenIds:[],taskIds:[],changeIds:[],scale}
 const {groups,byId,limited}=projection||changeProjection(m,inv)
 if(limited)add('change-coverage','unknown',[],'Some change documents were unavailable or beyond the review budget.','Inspect a smaller source scope.')
 let matches=[]
 if(changeId){
  try{
   const exact=resolvePackage(groups.map(g=>g.id),changeId,limited)
   matches=groups.filter(g=>exact?g.id===exact:g.events.includes(changeId))
  }catch{
   add('change-scope','blocked',[],limited?'Incomplete change inventory.': 'The selected change alias is ambiguous.','Specify the complete change ID.')
   return result
  }
 }else if(selected.size){
  matches=groups.filter(g=>g.scope.features.some(id=>selected.has(id)))
  if(matches.length>1&&matches.filter(activeChange).length===1)matches=matches.filter(activeChange)
 }
 if(changeId&&!matches.length||matches.length>1){
  add('change-scope',changeId?'blocked':'review',matches.map(x=>x.id),
   !matches.length?'The requested change was not found.':'Several changes match the requested scope.','Select one recorded change ID.')
  return result
 }
 const group=matches[0]
 const pages=(group?.docs||[]).map(id=>byId.get(id)).filter(Boolean)
 const pack=pages.length?mapPackage('changes/selected/',pages,p=>p.body):null
 const legacy=pack?.format==='change-7'
 const declared=group?.scale==='Major'?'substantial':group?.scale==='Minor'?'small':undefined
 const inferred=declared||(pack?'substantial':group?.compact?'small':undefined)
 result.scale=scale||inferred
 const required=result.scale==='substantial'
 const drafting=required&&!legacy&&(/^(draft|in discussion)$/i.test(group?.status||'')||
  !planning&&/^agreed$/i.test(group?.status||''))
 if(planning){
  result.legacy=legacy
  result.stage=group?.status
  result.directIds=group?.directIds||[]
 }
 if(group){
  result.changeIds=[group.id]
  result.aliases=[group.id,...list(group.events)]
  const short=/^chg-\d+(?=-)/i.exec(group.id)?.[0]
  if(short&&!limited)try{
   if(resolvePackage(groups.map(g=>g.id),short)===group.id)result.aliases.push(short)
  }catch{/* An ambiguous short number cannot establish a batch association. */}
  result.featureIds=distinct(group.scope.features)
  result.screenIds=distinct(group.scope.screens)
  const outside=[...selected].filter(id=>!result.featureIds.includes(id))
  const mismatch=scale&&declared&&scale!==declared
  add('change-scope',outside.length&&result.featureIds.length?'blocked':outside.length||mismatch?'review':'ready',
   [group.id,...outside],outside.length?'The selected feature and change are not linked.':mismatch?'The selected scale differs from the recorded scale.':'The change scope is linked.',
   'Use matching feature and change IDs and confirm the recorded scale.')
 }
 if(result.scale==='small'){
  const empty=pages.some(p=>!visible(p))
  const status=(group?.docs.length||0)>1||empty?'review':group&&pages.length!==group.docs.length?'unknown':'ready'
  add('change-package',status,group?.docs||[],status==='ready'?'Small change with zero or one additional note.':'Check the selected scale and change notes.',
   'Keep the affected domain up to date. Do not add a full package solely for a small change.')
 }else if(required){
  const slots=pages.filter(p=>p.mapping?.expected)
  const empty=slots.filter(p=>!visible(p)).map(p=>p.id)
  const complete=planning&&!legacy
   ?pack&&!pack.ambiguous.length&&['proposal','plan'].every(role=>slots.some(p=>p.mapping.role===role&&visible(p)))
   :pack&&!pack.missing.length&&!pack.ambiguous.length&&!empty.length
  if(drafting)add('change-package','review',group.docs,'Scope or planning is still in progress.','Keep the proposal current. Add planned flows after agreement and record actual outcomes later.')
  else add('change-package',complete?'ready':legacy?'review':limited?'unknown':'blocked',empty.length?empty:group?.docs||[],
   legacy?'Legacy package assessed in its original structure.':complete?(planning?'Proposal and Plan are recorded.':'Proposal, Plan and Review have separate recorded content.'):'The required change documents are missing, empty or ambiguous.',
   legacy?'Review missing or ambiguous legacy slots in place.':planning?'Check the proposal, plan and change ID.':'Check the three source documents and their change ID.')
 }else{
  add('change-package',selected.size||group?'unknown':'not applicable',group?.docs||[],
   'No change scale was established.','Use the recorded scale or specify the scope of the change.')
 }
 const plan=pages.find(p=>p.mapping?.expected&&p.mapping.role==='plan')
 const flow=plan&&earlyFlow(plan)
 const body=plan?taskRefs(visible(plan),plan,inv):null
 const diagram=flow?taskRefs(flow,plan,inv):null
 const wanted=new Set([...group?.directIds||[],...body?.ids||[],...diagram?.ids||[]])
 const tasks=list(m.tasks).filter(t=>wanted.has(t.id)||group&&(group.docs.includes(t.docId)||t.changeId===group.id))
 if(group&&!tasks.length){
  // A shared feature is weaker evidence than an explicit owner in a different package.
  const otherDocs=new Set(groups.filter(g=>g!==group).flatMap(g=>g.docs||[]))
  const otherTasks=new Set(groups.filter(g=>g!==group).flatMap(g=>g.directIds||[]))
  tasks.push(...list(m.tasks).filter(t=>group.scope.tasks.includes(t.id)&&
   (!t.changeId||result.aliases.includes(t.changeId))&&!otherDocs.has(t.docId)&&!otherTasks.has(t.id)))
 }
 if(!group&&selected.size)tasks.push(...list(m.tasks).filter(t=>list(t.featureIds).some(id=>selected.has(id))))
 result.taskIds=tasks.map(t=>t.id)
 const verify=required&&!legacy&&!drafting
 add('plan-flow',verify?flow?'ready':plan?'blocked':'unknown':'not applicable',plan?[plan.id]:[],
  !verify?'The current plan diagram rule does not apply.':flow?'The plan begins with a Mermaid flowchart containing a directed edge.':'The plan lacks a verifiable opening flowchart.',
  'Place the task flowchart before the work breakdown. Check rendering separately.')
 if(verify){
  const active=tasks.filter(t=>taskStatus(t)!=='Cancelled')
  const phases=milestones(active)
  const delivery=phases.flatMap(phase=>phase.items.map(t=>t.id))
  const phaseConflict=phases.some(phase=>phase.orderConflict)
  const derived=delivery.some((id,i)=>id!==active[i].id)
  // Pass the same order used by Delivery to the CLI and scoped phase checks.
  if(derived)result.taskIds=[...delivery,...tasks.filter(t=>taskStatus(t)==='Cancelled').map(t=>t.id)]
  const missing=active.filter(t=>!body?.ids.includes(t.id)||!diagram?.ids.includes(t.id)).map(t=>t.id)
  const activeIds=new Set(active.map(t=>t.id))
  const order=refs=>refs?.ids.filter(id=>activeIds.has(id))
  const unresolved=distinct([...body?.unresolved||[],...diagram?.unresolved||[]])
  const mismatch=phaseConflict||missing.length||unresolved.length||body?.ambiguous||diagram?.ambiguous||
   JSON.stringify(order(body))!==JSON.stringify(delivery)||
   group?.ambiguous?.length||JSON.stringify(order(body))!==JSON.stringify(order(diagram))
  const status=mismatch?'review':active.length?'ready':'unknown'
  const message=phaseConflict?'Task dependencies prevent a single pass through the recorded phases.':
   status!=='ready'?'Check the task sequence in Delivery, the diagram and the written plan.':
   derived?'Task IDs match after ordering Delivery by phase and dependency.':'Delivery, diagram and plan have the same active task order.'
  add('plan-mapping',status,[...missing,...unresolved,...result.taskIds],
   message,phaseConflict?'Review phase assignments and dependencies.':'Match active Delivery task IDs to both the diagram and the written plan.')
 }
 if(!planning)taskChecks(tasks,verify,add)
 return result
}
