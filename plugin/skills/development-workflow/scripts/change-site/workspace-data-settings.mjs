import {availability,list,page,rows,safeText,validDate} from './workspace-data-shared.mjs'
import {label} from './workspace-data-knowledge-library.mjs'
import {settingsUsage} from './workspace-data-settings-usage.mjs'

const flag=value=>typeof value==='boolean'?value:null
const count=n=>Number.isSafeInteger(n)&&n>=0?n:null
const timestamp=value=>validDate(label(value))
const token=value=>safeText(value)&&/^[\w.+-]+$/.test(value)?value:null
const record=value=>value&&typeof value==='object'&&!Array.isArray(value)?value:null

// Both shells consume the same capability list. No command, selection or
// session state is accepted from the project or returned to the caller.
function developerTools(){
 return {scope:'demo',isolated:true,tools:[
  {id:'viewport',label:'Viewport',requiresConfirmation:false},
  {id:'page-state',label:'Page state',requiresConfirmation:false},
  {id:'project-profile',label:'Project profile',requiresConfirmation:false},
  {id:'demo-access',label:'Access mode',requiresConfirmation:false},
  {id:'reset-demo',label:'Reset demo',requiresConfirmation:true}
 ]}
}

function diagnosticData(health){
 const report=record(health?.runtime)
 const runtime={state:token(report?.state),source:token(report?.source),target:token(report?.target),
  verified:flag(report?.verified),issues:list(report?.issues).map(label).filter(Boolean)}
 const offline=flag(health?.offlineReady)
 const confirmed=runtime.verified===true&&runtime.state==='ready'&&
  health?.nodeSupported!==false&&health?.storage?.writable!==false
 const diagnostics={version:token(health?.version),checkedAt:timestamp(health?.checkedAt),
  platform:token(health?.platform),arch:token(health?.arch),libc:token(health?.libc),
  node:token(health?.node),nodeSupported:flag(health?.nodeSupported),npm:token(health?.npm),
  offlineReady:offline&&!confirmed?null:offline,runtime}
 const partial=[diagnostics.version,diagnostics.checkedAt,diagnostics.platform,diagnostics.arch,
  diagnostics.node,diagnostics.nodeSupported,diagnostics.offlineReady,runtime.state,runtime.source,
  runtime.target,runtime.verified].includes(null)||runtime.issues.length!==list(report?.issues).length
 return {diagnostics,state:health?.unavailable?'unavailable':availability(health,partial&&!!Object.keys(health||{}).length)}
}

// supplyCheck encodes scoped names and versions together. Validate each
// part separately so package IDs are not confused with email addresses.
function declaredPackage(row){
 const separator=typeof row.id==='string'?row.id.lastIndexOf('@'):-1
 const name=safeText(separator>0?row.id.slice(0,separator):row.name)
 const version=token(separator>0?row.id.slice(separator+1):row.version)
 if(!name||!/^(?:@[\w.-]+\/)?[\w.-]+$/.test(name))return null
 return {id:version?name+'@'+version:null,name,version,license:label(row.license),
  direct:row.direct===undefined&&separator>0?false:flag(row.direct)}
}

function dependencyData(supply){
 const packages=rows(supply?.packages).map(declaredPackage).filter(Boolean)
 const total=count(supply?.total),direct=count(supply?.direct),integrity=count(supply?.integrity)
 const report=record(supply?.advisory)
 const findings=record(report?.findings)
 const advisory={status:token(report?.status),checkedAt:timestamp(report?.checkedAt),reason:label(report?.reason),
  findings:findings?{critical:count(findings.critical),high:count(findings.high),
   moderate:count(findings.moderate),low:count(findings.low)}:null}
 const incomplete=!Array.isArray(supply?.packages)||total!==packages.length||
  packages.length!==list(supply?.packages).length||packages.some(p=>!p.version||p.direct==null)||
  direct!==packages.filter(p=>p.direct).length||integrity==null||integrity>total||
  advisory.status==='reported'&&(!advisory.checkedAt||!advisory.findings||Object.values(advisory.findings).includes(null))
 const state=!supply||supply.unavailable?'unavailable':availability(packages,incomplete)
 return {dependencies:{total,direct,integrity,packages,advisory},state}
}

function storageData(health,context,quality,visible){
 const disk=record(health?.storage)
 const review=visible?context.input.review:null
 const saved=review&&Object.hasOwn(review,'saved')&&!context.reviewState.notice&&
  !quality.review.recovery.some(item=>!item.active)
 // These are saved review entries, including stale ones, never browser drafts.
 const storage={writable:flag(disk?.writable),freeBytes:count(disk?.freeBytes),
  draftCount:saved?Object.keys(context.reviewState.checks).length:null,
  staleDrafts:saved?quality.review.stale:null}
 const state=availability(disk??(saved?storage:null),!!disk&&storage.writable==null||!!review&&!saved)
 return {storage,state}
}

export function settingsData(m,context,project,knowledge,quality){
 const mode=['interactive','read-only','internal','public'].includes(m.sharing?.mode)?m.sharing.mode:null
 const general={projectId:label(project.id),title:label(project.title),language:label(project.language),
  projectVersion:label(project.version),revision:label(project.revision),mode,readOnly:mode?mode!=='interactive':null}
 const visible=mode!=='public'
 const health=visible?record(m.runtimeHealth):null
 const waiting=visible&&!health&&!!m.studioDetails?.runtimeHealth
 const {diagnostics,state:diagnosticState}=diagnosticData(health)
 const {dependencies,state:dependencyState}=dependencyData(visible?record(m.sharing?.supply):null)
 const {storage,state:storageState}=storageData(health,context,quality,visible)
 const consumption=settingsUsage(visible?record(m.usage):null,knowledge,visible&&!m.usage&&!!m.studioDetails?.usage)
 // Doctor records local runtime checks, not a connection probe.
 const connection={status:null,checkedAt:null,live:null}
 return page({
  general:availability(Object.values(general).some(v=>v!=null)?general:null,!general.projectId||!general.title||!mode),
  diagnostics:waiting?'pending':diagnosticState,
  dependencies:visible&&!m.sharing?.supply&&m.studioDetails?.supply?'pending':dependencyState,
  storage:waiting&&storageState==='unavailable'?'pending':storageState,
  connection:'unavailable',...consumption.availability
 },{general,diagnostics,dependencies,storage,connection,usage:consumption.usage,developerTools:developerTools()})
}
