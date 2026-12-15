import {traceInput,traceOptions} from './scan-regression.mjs'
import {proofRows} from './evaluation.mjs'
import {parseArgs} from 'node:util'
import {basename} from 'node:path'
import {project} from './project.mjs'
import {inventory} from './inventory.mjs'
import {derive} from './derive.mjs'
import {inspectDelta,persist,lookup} from './content-index.mjs'
import {regressionPlan} from './regression-plan.mjs'
import {prioritize} from './testing-model.mjs'
import {tokens} from './context-lib.mjs'
import {compactAudit,compactLookup} from './compact-content.mjs'

const [mode,source,...tail]=process.argv.slice(2)
if(mode==='recover'||mode==='checkpoint'){
 if(!source)throw Error('Select the source directory')
 let result
 if(mode==='checkpoint')result=await (await import('./checkpoint-cli.mjs')).checkpoint(source,tail)
 else{
  const {values}=parseArgs({args:tail,options:{confirm:{type:'string'},source:{type:'string'}}})
  result=(await import('./recovery.mjs')).recover(source,values.confirm,values.source)
 }
 console.log(JSON.stringify(result,null,2))
}else{
const audit=mode==='audit'?parseArgs({args:tail,options:{
 compact:{type:'boolean'},section:{type:'string'},'discover-tests':{type:'boolean'},change:{type:'string',multiple:true},reference:{type:'string',multiple:true}
}}).values:{}
const importing=mode==='import'
const accepting=mode==='accept'
const options=importing||accepting?parseArgs({args:tail,options:{
 ...traceOptions,code:{type:'string'},decisions:{type:'string'},product:{type:'string',multiple:true},
 ...(importing?{stage:{type:'string'},confirm:{type:'string'}}:{})
}}).values:{}
if((options['scope-manifest']!==undefined||options.deep||options.compare!==undefined||options.decisions!==undefined||options.product||options.code!==undefined)&&!options.code?.trim())throw Error('Provide --code <repository> for product discovery.')
if((options.stage!==undefined||options.confirm!==undefined)&&(!options.stage||!options.confirm))throw Error('Use --stage <new .room> and --confirm <preview token> together.')
const discoverTests=audit['discover-tests']
const selection=mode==='lookup'?parseArgs({args:tail,allowPositionals:true,options:{compact:{type:'boolean'},filter:{type:'string'}}}):null
if(audit.section!==undefined&&!audit.compact)throw Error('--section requires --compact')
if(selection?.values.filter!==undefined&&!selection.values.compact)throw Error('--filter requires --compact')
const [id,...extra]=mode==='audit'||importing||accepting?[]:selection?.positionals??tail
const architecture=mode==='architecture'
const updating=mode==='update'
const flags=[id,...extra].filter(x=>x!==undefined)
if(updating&&(!source||flags.some(x=>!['--dry-run','--allow-legacy-index'].includes(x))))
 throw Error('content update <folder> [--dry-run] [--allow-legacy-index]')
if(architecture&&(!source||extra.length||id&&id!=='--strict'))throw Error('architecture <folder> [--strict]')
if(!architecture&&!updating&&mode!=='impact'&&(!['import','accept','lookup','audit'].includes(mode)||!source||extra.length||(mode==='lookup'?!id:!!id)))
 throw Error('content audit|import|accept|update <folder> atau content lookup <folder> <ID>')
if(mode==='impact'&&(!source||!id))throw Error('content impact <folder> ID atau --file path')
const input=project(source),model=input.render(),inv=inventory(input,model,{discoverTests})
const {root}=input
if(mode==='impact'){
 const ids=[],paths=[],products=[],scope={}
 const args=[id,...extra]
 let code,column
 for(let i=0;i<args.length;i++){
  if(args[i]==='--file'){
   if(!args[i+1]||args[i+1].startsWith('--'))throw Error('Berikan lokasi setelah --file')
   paths.push(args[++i])
  }else if(args[i]==='--column'){
   if(column||!args[i+1]||!/^[A-Za-z_][\w$]{0,95}$/.test(args[i+1]))throw Error('Use --column <identifier> once.')
   column=args[++i]
  }else if(args[i]==='--code'){
   if(code||!args[i+1]?.trim()||args[i+1].startsWith('--'))throw Error('Use --code <repository> once.')
   code=args[++i]
  }else if(args[i]==='--product'){
   if(!args[i+1]?.trim()||args[i+1].startsWith('--'))throw Error('Select a product root or all.')
   products.push(args[++i])
  }else if(args[i]==='--scope-manifest'){
   if(scope['scope-manifest']||!args[i+1]?.trim()||args[i+1].startsWith('--'))throw Error('Use --scope-manifest <file> once.')
   scope['scope-manifest']=args[++i]
  }else if(args[i].startsWith('--'))throw Error('Gunakan --file untuk lokasi berkas')
  else ids.push(args[i])
 }
 if(!ids.length&&!paths.length)throw Error('Provide an ID or --file <path> for impact.')
 if(!code&&(products.length||scope['scope-manifest']))throw Error('Provide --code <repository> for product discovery.')
 if(column&&(ids.length!==1||paths.length||inv.nodes.get(ids[0])?.type!=='entities'))throw Error('Column impact requires one entity ID.')
 for(const event of model.events||[])if(ids.includes(event.id))paths.push(...event.changedFiles||[])
 const {testing,environmentResults,findings,features}=derive(model,inv).content
 const codeImpact=code?(await import('./scan-impact.mjs')).codeImpact(code,input,testing.caseInfo,paths,ids,{column,products,inventory:inv,...traceInput(scope)}):undefined
 // Keep observed candidates separate. A unique, content-verified alias may
 // address its existing recorded owner without promoting any scanner guesses.
 const aliases=new Map((codeImpact?.pathMappings||[]).filter(x=>x.recorded).map(x=>[x.checkout,x.recorded]))
 const recorded=aliases.size?paths.map(p=>aliases.get(p.replaceAll('\\','/').replace(/^\.\//,''))||p):paths
 const selection=column?codeImpact?.lineage:undefined
 const result=prioritize(model,inv,ids,recorded,testing.caseInfo,selection)
 if(column){
  const found=inv.nodes.get(ids[0]).item.columns?.some(c=>c.name===column)
  result.column={entityId:ids[0],name:column,recorded:!!found,scope:selection?.selectedOperations?'selected operations':'entity'}
  if(!found)result.limits.push('Column not present in the recorded schema. Review additions, renames and removals.')
  if(!selection?.selectedOperations)result.limits.push('Column-level isolation was not established. All mapped consumers remain in scope.')
 }
 if(selection?.limits)result.limits=[...new Set([...result.limits,...selection.limits])]
 result.regression=regressionPlan(model,inv,result,{contracts:selection?{findings:codeImpact.contractFindings||[]}:undefined})
 const evidence=proofRows(model,environmentResults.filter(x=>x.required))
 result.items=result.items.map(row=>{
  const c=inv.nodes.get(row.caseId).item
  return {...row,sourceSignal:testing.caseInfo[row.caseId].sourceSignal,status:testing.caseInfo[row.caseId].status,kind:c.kind,testFile:c.testFile,testCommand:c.testCommand,
   required:evidence.filter(x=>x.caseId===row.caseId)}
 })
 if(code){
  result.codeImpact=codeImpact
  result.revision=inv.revision
 }
 inv.verifySource()
 result.findings=findings.filter(x=>result.findingIds.includes(x.id))
 result.features=features.filter(x=>result.featureIds.includes(x.id)).map(x=>({id:x.id,readiness:x.readiness}))
 console.log(JSON.stringify(result,null,2))
}else if(architecture){
 const data=derive(model,inv).content.architecture
 console.log(JSON.stringify(data??{active:false,reason:'Proyek lama tanpa architectureVersion. Sumber tetap utuh.'},null,2))
 if(id==='--strict'&&data?.issues.length)process.exitCode=1
}else if(mode==='lookup'){
 const result=lookup(inv,id)
 const taskOrEvent=['tasks','events'].includes(result.type)
 if(taskOrEvent||selection.values.compact){
  const {changes}=inspectDelta(root,inv)
  derive(model,inv,changes)
 }
 if(taskOrEvent){
  const {projectSummary}=await import('./project-summary.mjs')
  const item=inv.nodes.get(id).item
  result.revision=inv.revision
  result.status=item.status??item.toStage??null
  result.statusScope=result.type==='events'?'historical event':'task'
  if(result.type==='tasks'){
   result.depends=item.depends||[]
   result.dependents=(model.tasks||[]).filter(t=>t.depends?.includes(id)).map(t=>t.id)
   result.criteria=item.criteria||item.acceptanceCriteria||item.criteriaIds
  }
  result.packages=projectSummary(input,model,inv,'related',id)
 }
 const out=selection.values.compact?compactLookup(result,inv,model.content,selection.values.filter):result
 const scopeTokens=tokens(JSON.stringify(out))
 console.log(JSON.stringify({...out,scopeTokens}))
}else{
 const {delta,changes}=inspectDelta(root,inv,{strict:updating&&!flags.includes('--dry-run')})
 const {content}=derive(model,inv,changes)
 const counts={}
 for(const x of inv.entries)counts[x.type]=(counts[x.type]||0)+1
 const result={project:model.id,title:model.title,schemaVersion:model.schemaVersion??'legacy',revision:inv.revision,
  integrity:inv.integrity,capabilities:content.capabilities,counts,delta,staleEvidence:content.staleEvidence,verifiedCriteria:content.verifiedCriteria,warnings:inv.warnings}
 if(model.standardsVersion)Object.assign(result,{standardsVersion:model.standardsVersion,environmentResults:content.environmentResults,evidenceState:content.evidenceState,findings:content.findings})
 if(model.standardsVersion)result.readiness=content.features.map(({id,lifecycle,readiness})=>({id,lifecycle,...readiness}))
 const referenceIssues=new Map()
 const decisions=options.decisions!==undefined?(await import('./scan-review.mjs')).readDecisions(options.decisions):undefined
 const scanOptions={...traceInput(options),decisions,products:options.product,caseInfo:content.testing.caseInfo}
 if(mode==='audit'||mode==='accept'){
  const {projectSummary}=await import('./project-summary.mjs')
  const {sourceScope,referenceWarnings,coverage,projectReadiness,warnings}=projectSummary(input,model,inv,'audit',id,delta,{...audit,referenceIssues})
  const {recordedImportGate}=await import('./import-readiness.mjs')
  const scan=accepting&&options.code?(await import('./scan-project.mjs')).scanProject(options.code,{model:input.render(),missingCode:inv.missingCode,...scanOptions}):undefined
  result.importReadiness=recordedImportGate(model,inv,referenceWarnings,scan,projectReadiness)
  if(mode==='accept'){
   inv.verifySource()
   if(result.importReadiness.status!=='accepted')process.exitCode=1
  }
  Object.assign(result,{sourceScope,referenceWarnings,coverage,projectReadiness,warnings:[...new Set([...inv.warnings,...warnings])]})
  Object.assign(result,{featureCandidates:content.featureCandidates,testing:content.testing,passports:content.passports,assets:content.assets,technical:content.technical,memory:content.memory,health:content.health})
 }
 if(content.architecture)result.architecture=content.architecture
 if(importing){
  const {importPlan}=await import('./import-plan.mjs')
  const plan=importPlan(input,inv,options.code,scanOptions)
  const {recordedImportGate,importWarnings}=await import('./import-readiness.mjs')
  // Review the recorded input, never the prospective staged changes.
  const {projectSummary}=await import('./project-summary.mjs')
  const {referenceWarnings,projectReadiness}=projectSummary(input,model,inv,'audit',id,delta,{referenceIssues})
  const importChecks=recordedImportGate(model,inv,referenceWarnings,options.code?plan.preview.scan:undefined,projectReadiness,plan.preview.completion)
  Object.assign(result,{entries:inv.entries,links:inv.links,importPlan:plan.preview,importChecks,warnings:importWarnings(inv,plan.preview.scan)})
  if(options.stage){
   const {stageImport}=await import('./import-stage.mjs')
   result.staged=stageImport(input,inv,plan,options.stage,options.confirm)
  }
 }
 if(updating){
  const legacy=basename(root)!=='.room'||!!input.legacy||model.schemaVersion!==1
  const firstLegacy=legacy&&delta.newProject
  const preview=flags.includes('--dry-run')
  const targets=inv.integrity.blocked?[]:persist(root,inv,model.id,{preview,beforeWrite(files){
   if(files.length)console.error('Index targets: '+files.join(', '))
   if(firstLegacy&&!flags.includes('--allow-legacy-index'))
    throw Error('Legacy source without an index. Preview with --dry-run and use --allow-legacy-index only for an authorized first index.')
  }})
  if(preview)Object.assign(result,{filesWritten:0,blocked:inv.integrity.blocked,plannedFiles:targets,requiresLegacyApproval:firstLegacy})
  else Object.assign(result,{filesWritten:targets,historyReceipt:inv.historyReceipt})
 }
 if(mode==='accept')console.log(JSON.stringify({project:model.id,revision:inv.revision,integrity:inv.integrity.state,counts,coverage:result.coverage,...result.importReadiness},null,2))
 else console.log(audit.compact?JSON.stringify(compactAudit(result,referenceIssues,audit.section)):JSON.stringify(result,null,2))
}
}
