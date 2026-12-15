import {parseArgs} from 'node:util'
import {join} from 'node:path'
import {detectProject,installInstructions} from './project-entry.mjs'
import {init,project} from './project.mjs'
import {inventory} from './inventory.mjs'
import {derive} from './derive.mjs'
import {inspectDelta} from './content-index.mjs'
import {projectPath} from './repo-revision.mjs'
import {scanSession,forgetScan} from './scan-incremental.mjs'
import {platformMatrix} from './platform-matrix.mjs'
import {featureHandoff} from './project-handoff.mjs'
import {stackTrace} from './full-stack.mjs'
import {workflowCompliance} from './workflow-compliance.mjs'
import {assessDocuments} from './project-quality.mjs'
import {scanProject} from './scan-project.mjs'
import {importPlan} from './import-plan.mjs'

const routes=[
 ['audit',/\b(audit|inspect|check|review|lihat|cek|tinjau|periksa|read.only|tanpa mengubah)\b/i],
 ['import',/\b(import|map|petakan|scan|pindai|mapping|impor)\b/i],
 ['resume',/\b(resume|handoff|lanjutkan|lanjut|continue)\b/i],
 ['fix',/\b(bug|fix|repair|error|regression|perbaiki|perbaikan|rusak)\b/i],
 ['feature',/\b(add|build|implement|implementasikan|buatkan|tambahkan|tambah|tambahkanlah|fitur|feature|develop)\b/i]
]
export function routeTask(kind,task=''){
 const intent=routes.find(([,pattern])=>pattern.test(task))?.[0]||'inspect'
 const workflow=kind==='ambiguous'?'select source':intent==='audit'?'audit':
  kind==='new'?'init':kind==='existing'||kind==='legacy'&&intent==='import'?'import':intent
 return {workflow,intent,readOnly:true,
  next:({
   init:'Confirm project scope before project start. Register the first feature and acceptance criteria.',
   import:'Inspect with project start on an existing project. Review the proposed links before staging any change.',
   audit:'Inspect source and evidence without updating files or indexes.',
   resume:'Read the scoped handoff and confirm the revision.',
   fix:'Trace the defect by ID, record a permanent regression test and update affected owners.',
   feature:'Register the feature ID and criteria. Update linked owners, review evidence, then run project check.',
   'select source':'Resolve competing project sources explicitly. No automatic selection.',
   inspect:'Identify the affected ID and intended result before editing.'
  })[workflow]}
}
export function initialize(folder,name,profile,report){
 const root=join(folder,'..')
 const preview=installInstructions(root,{preview:true})
 init(folder,name,profile,report)
 return installInstructions(root,{expectedDigest:preview.previous})
}

export function loadProject(source){
 const input=project(source),m=input.render(),inv=inventory(input,m)
 const {delta,changes}=inspectDelta(input.root,inv)
 derive(m,inv,changes)
 return {input,m,inv,delta,changes}
}
const multiple={type:'string',multiple:true},str={type:'string'}
export function projectCommand(args){
 const [mode,root,...tail]=args
 if(!root||!['detect','route','start','check','guide','trace','rescan','handoff','matrix'].includes(mode))throw Error('Use project detect|route|start|check|guide|trace|rescan|handoff|matrix <project directory>')
 const options=mode==='handoff'?{id:str,goal:str,budget:str,since:str}:mode==='rescan'?{product:multiple,forget:{type:'boolean'}}:mode==='trace'?{id:str}:mode==='check'?{feature:str,task:str,file:multiple,doc:multiple,change:str,scale:str,workflow:{type:'boolean'}}:mode==='route'?{task:str}:mode==='start'?{name:str,capabilities:str,product:multiple}:{}
 const {values:o}=parseArgs({args:tail,options})
 const info=detectProject(root)
 const route=routeTask(info.kind,o.task)
 const output={project:info,route}
 if(mode==='detect'||mode==='route')return output
 if(info.kind==='ambiguous')throw Error(route.next)
 if(mode==='rescan'){
  const loaded=info.source?loadProject(info.source):null
  const opts={products:o.product||['all'],model:loaded?.input.render(),caseInfo:loaded?.m.content.testing.caseInfo,missingCode:loaded?.inv.missingCode}
  if(o.forget)return {project:info,cleared:forgetScan(info.root,opts)}
  const session=scanSession(info.root,{...opts,deferCache:true})
  const scan=scanProject(info.root,{...opts,session,recordedInventory:loaded?.inv})
  loaded?.inv.verifySource()
  if(scan.incremental.stored===null){
   scan.incremental.stored=session.commit()
   if(!scan.incremental.stored)scan.incremental.limits.push('No reusable baseline saved.')
  }
  return {project:info,revision:loaded?.inv.revision,scan}
 }
 if(mode==='guide'){
  if(!info.source)throw Error('Select a documented project before installing instructions.')
  return {project:info,instructions:installInstructions(info.root)}
 }
 if(mode==='start'&&info.kind==='new'){
  if(o.product)throw Error('Product selectors require existing source code.')
  const path=join(info.root,'.room')
  const instructions=initialize(path,o.name,o.capabilities?.split(',').map(x=>x.trim())||[],()=>{})
  return {project:detectProject(info.root),instructions,created:true,next:'Register a feature in product.md and define its acceptance criteria.'}
 }
 if(mode==='start'&&info.kind==='existing')return {...output,created:false,scan:scanProject(info.root,{products:o.product||['all']})}
 if(!info.source)throw Error('This project has no documentation. Inspect it with project detect first.')
 const {m,inv,input,delta,changes}=loadProject(info.source)
 if(mode==='start'){
  const plan=importPlan(input,inv,info.root,{products:o.product||['all']})
  inv.verifySource()
  return {...output,created:false,revision:inv.revision,importPlan:plan.preview}
 }
 if(mode==='matrix'){
  const report=platformMatrix(m)
  inv.verifySource()
  return report
 }
 if(mode==='handoff'){
  const packet=featureHandoff(m,inv,o)
  inv.verifySource()
  return packet
 }
 if(mode==='trace'){
  const trace=stackTrace(m,inv,o.id)
  inv.verifySource()
  return {revision:inv.revision,trace}
 }
 const add=(provided=[],observed,docs=false)=>{
  const paths=provided.map(s=>s.replaceAll('\\','/'))
  if(paths.some(p=>!projectPath(p,docs)))throw Error('Use a permitted project-relative file path.')
  return [...new Set([...paths,...observed])]
 }
 const {quality,observed:edits,contracts,impact}=assessDocuments(m,inv,{delta,changes,feature:o.feature,kind:o.feature?'feature':route.intent,
  files:add(o.file,[]),docs:add(o.doc,[],true)})
 const files=add(o.file,edits.files),docs=add(o.doc,edits.docs,true)
 const strictWorkflow=!!(o.workflow||o.change!==undefined||o.scale!==undefined)
 if(o.change===''||o.scale==='')throw Error('Provide a nonempty value for --change or --scale.')
 const workflow=workflowCompliance(m,inv,{quality,impact,contracts,feature:o.feature,changeId:o.change,scale:o.scale,kind:route.intent})
 inv.verifySource()
 return {...output,revision:inv.revision,scope:{...edits,files,docs},quality,contracts,impact,workflow,strictWorkflow}
}
