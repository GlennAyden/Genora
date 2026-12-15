import {reconcileDeclarations,recordedCases,sourcePathResolver} from './scan-cases.mjs'
import {posix} from 'node:path'
import {architectureProfile as profile} from './scan-architecture.mjs'
import {createResolver} from './scan-dependencies.mjs'
import {assertionLinks,featureVocabulary} from './scan-evidence.mjs'
import {browserResponses} from './scan-browser-response.mjs'
import {sourceChecks} from './scan-source-checks.mjs'
import {testSignals} from './scan-test-signals.mjs'
import {digest} from './scan-script.mjs'
import {discoveryPath,discoveryReader,maxTestFiles,sourceSignal,supportCandidate,testCandidate,testImports} from './test-sources.mjs'

const sorted=set=>[...set].sort()
function add(map,key,id){
 if(!map.has(key))map.set(key,new Set())
 map.get(key).add(id)
}

const slug=value=>String(value||'').replace(/([a-z0-9])([A-Z])/g,'$1-$2').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'-').replace(/^-|-$/g,'')
const generic=/^(?:app|api|component|config|helpers?|index|layout|main|page|route|router|service|shared|tests?|utils?)$/
const kinds={e2e:/^(?:e2e|cy|playwright|cypress)$/,unit:/^unit$/,integration:/^integration$/,api:/^api$/,database:/^(?:database|db|sql)$/}
function classify(path){
 const tokens=slug(path).split('-')
 const matches=Object.keys(kinds).filter(k=>tokens.some(t=>kinds[k].test(t)))
 // The named test layer takes precedence over the subject under test.
 const layers=matches.filter(k=>['e2e','unit','integration'].includes(k))
 const labels=layers.length?layers:matches
 return {kind:labels.length===1?labels[0]:'unknown',regression:tokens.includes('regression')}
}
function featureIndex(features,known){
 const owners=new Map(),names=new Map()
 for(const {id,name,sources=[],routes=[]} of features){
  if(!id)continue
  function label(value){
   const key=slug(value)
   if(key&&!generic.test(key))add(names,key,id)
  }
  label(name)
  for(const path of sources){
   if(!known.has(path))continue
   add(owners,path,id)
   label(posix.parse(path).name)
  }
  for(const route of routes){
   const last=route.split(/[?#]/,1)[0].split('/').filter(Boolean).at(-1)
   if(last&&!/^[:*\[{]/.test(last))label(last)
  }
 }
 return {owners,names}
}
function byFile(path,names){
 const name=slug(posix.parse(path).name)
 const stem=name.replace(/^(?:(?:tests?|spec|regression|unit|integration|e2e)-)+/,'')
  .replace(/(?:-(?:tests?|spec|cy|regression|unit|integration|e2e|api|db|database))+$/,'')
 return names.get(stem)
}
function proposal(ids,reason){
 if(ids?.size===1)return {featureIds:[...ids],reason}
 if(ids?.size)return {featureIds:[],candidateIds:sorted(ids),reason:'Ambiguous '+reason}
 return {featureIds:[],reason:'No unique match'}
}

// File suggestions cannot create cases, assert coverage, set policy or record execution.
export function scanProfile(root,files,features=[],{workerEntries,model,caseInfo=model?.content?.testing?.caseInfo,priority=[],resolvePath,resolver,trace,observe}={}){
 const limits=new Set(),tests=[],helpers=new Set(),importedBy=new Map()
 let buildImports=0
 const paths=sorted(new Set(files.filter(discoveryPath)))
 const architecture=profile(paths,discoveryReader(root),limits,workerEntries)
 const known=new Set(paths),{owners,names}=featureIndex(features,known)
 const repository=![model?.features,model?.screens,model?.endpoints,model?.targets].some(rows=>rows?.length)
 const vocabulary=featureVocabulary(features)
 const resolve=resolvePath||sourcePathResolver(paths)
 const {cases,byPath}=recordedCases(model,caseInfo,features,resolve)
 const modules=resolver||createResolver(root,paths),gaps=new Set()

 // Separate the manifest budget. Read explicit mappings first, then known
 // product files and likely feature matches. Keep the output path-sorted.
 const preferred=new Set(Array.from(priority,p=>resolve(p).path).filter(Boolean))
 const queue=[[],[],[]]
 for(const path of paths){
  if(byPath.has(path))queue[0].push(path)
  else if(testCandidate(path))queue[preferred.has(path)||byFile(path,names)?1:2].push(path)
 }
 const work=queue.flat(),filesSeen=work.length
 const byteLimit=Math.min(32*1024*1024,Math.max(8*1024*1024,filesSeen*16384))
 const read=discoveryReader(root,{byteLimit}),skipReasons={}
 let filesRead=0
 const skipped={FILE_LIMIT:'File exceeds 512 KiB',BUDGET:'Test read budget exhausted',MISSING:'File no longer present',
  LINK:'Linked file excluded',UNREADABLE:'Unsafe or unreadable file',BINARY:'Binary test file'}
 for(const path of work.slice(0,maxTestFiles)){
  const records=byPath.get(path)
  const test={path,...classify(path),signal:'unknown',featureIds:[],caseIds:[],basis:'unknown',relevance:records?'recorded':'unknown'}
  tests.push(test)
  if(records){
   test.basis='recorded'
   test.caseIds=records.map(r=>r.result.id)
   test.featureIds=sorted(new Set(records.flatMap(r=>r.result.featureIds)))
   test.regression||=records.some(r=>r.regression)
   const kinds=new Set(records.map(r=>r.c.kind).filter(Boolean))
   if(kinds.size)test.kind=kinds.size===1?[...kinds][0]:'unknown'
   test.reason='Recorded testFile and case IDs'
  }
  let body
  try{
   body=read(path)
   if(body.includes('\0'))throw Object.assign(Error('Binary'),{code:'BINARY'})
   filesRead++
  }catch(error){
   const code=Object.hasOwn(skipped,error.code)?error.code:'UNREADABLE'
   skipReasons[code]=(skipReasons[code]||0)+1
   test.reason=skipped[code]
   for(const {result} of records||[])result.reason=test.reason
   continue
  }
  test.signal=sourceSignal(path,body)
  const imports=[]
  if(/\.[cm]?[jt]sx?$/i.test(path)){
   test.sourceHash=digest(body)
   test.signals=testSignals(path,body)
   if(!records&&test.signal==='unknown'&&supportCandidate(path,body,test.signals,{requireExport:true}))helpers.add(path)
   if(trace?.responseTarget&&body.includes('waitForResponse')){
    const limits={},links=[]
    for(const {route,method,...proof} of browserResponses(path,body,limits)){
     const operationId=trace.responseTarget(path,method,route)
     if(operationId)links.push({...proof,operationId})
    }
    if(links.length)test.browserResponses=links
    if(limits.truncated)test.browserResponsesTruncated=true
   }
   if(body.includes('readFileSync')){
    const limits={},checks=sourceChecks(path,body,known,limits)
    if(checks.length)test.sourceChecks=checks
    if(limits.truncated)test.sourceChecksTruncated=true
   }
   for(const specifier of new Set(testImports(body,{aliases:true}))){
    const hit=modules.resolve(path,specifier)
    if(hit.status==='resolved'){
     imports.push({specifier,path:hit.path})
     if(test.signals.declarations&&hit.path!==path)add(importedBy,hit.path,path)
    }else if(hit.reasonCode==='build-output'){
     test.buildImports=(test.buildImports||0)+1
     buildImports++
    }else if(hit.status!=='unsupported'||/^(?:\.{1,2}|@)\//.test(specifier))gaps.add(path)
   }
  }
  const context={repository,observe:helpers.has(path)?undefined:observe}
  const semantic=assertionLinks(path,body,imports,trace,owners,test,vocabulary,context)
  if(context.aggregateChecks?.length)test.aggregateChecks=context.aggregateChecks
  if(context.aggregatesTruncated)test.aggregatesTruncated=true
  if(context.inputDependencies)test.inputDependencies=context.inputDependencies
  if(context.inputsTruncated)test.inputsTruncated=true
  if(context.dynamicMock)test.assertionLimit='Dynamic mock member. Module excluded from assertion attribution.'
  if(records){
   reconcileDeclarations(path,body,records)
   test.declarations=records.map(({result})=>({id:result.id,status:result.status}))
   continue
  }
  if(test.signal==='empty'){test.reason='Empty test file';continue}
  const ids=new Set()
  let excludedImport=false
  for(const dep of imports){
   if(repository&&test.signals?.assertions&&
    (!context.sources?.has(dep.path)||/(?:^|\/)(?:helpers?|utils?|setup|fixtures?|shared)(?:[./]|$)/i.test(dep.path))){
    if(owners.has(dep.path))excludedImport=true
    continue
   }
   for(const id of owners.get(dep.path)||[])ids.add(id)
  }
  if(semantic.length){
   test.proposals=semantic.map(row=>({...row,classification:row.classification||(row.basis==='asserted call'?'direct':'indirect')}))
   test.candidateIds=sorted(new Set(semantic.map(row=>row.featureId)))
   test.relevance=semantic.every(row=>row.relevance==='import-only')?'import-only':
    semantic.some(row=>!row.relevance||row.relevance==='direct')?'direct':'shared-regression'
   test.reason=test.relevance==='import-only'?'Rendered import without a matching assertion':'Assertion on imported behavior'
   test.basis='candidate'
  }else if(repository&&ids.size&&test.signals?.assertions&&test.signal==='candidate'){
   // A known entry point can still be imported alongside unrelated checks.
   // Preserve that weaker hint only for discovery without a recorded map.
   test.candidateIds=sorted(ids)
   test.basis='candidate'
   test.reason='Imported source without a matching assertion'
   test.relevance='import-only'
  }else if(test.assertions?.length){
   const labels=!ids.size&&!excludedImport&&!gaps.has(path)&&test.signal==='candidate'?byFile(path,names):null
   if(labels?.size)Object.assign(test,proposal(labels,'file name'),{relevance:'weak-name'})
   else{
    test.relevance='assertion-only'
    const rendered=test.assertions.filter(r=>r.basis==='asserted render').length
    test.reason=rendered?'Render assertions observed ('+rendered+'). Feature ownership unconfirmed.':
     'Assertions observed without a supported feature match'
   }
  }else if(trace&&model?.features?.length&&test.signals?.assertions&&ids.size){
   test.reason='Shared import without a matching assertion'
   test.relevance='import-only'
  }else if(ids.size)Object.assign(test,proposal(ids,'relative import'),{relevance:'import-only'})
  else if(gaps.has(path))test.reason='Unresolved relative import'
  else if(excludedImport)test.reason='No supported application import'
  else if(test.signal==='candidate'){
   const labels=byFile(path,names)
   Object.assign(test,proposal(labels,'file name'))
   if(labels?.size)test.relevance='weak-name'
  }
  else test.reason='Test declaration not recognized'
  if(test.featureIds.length||test.candidateIds?.length)
   test.evidenceHash=digest(JSON.stringify([test.sourceHash||digest(body),imports.map(x=>[x.path,trace?.hash(x.path)])]))
  if(test.featureIds.length){
   test.basis='candidate'
   if(model?.features?.length&&trace){test.candidateIds=test.featureIds;test.featureIds=[]}
  }
 }
 tests.sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0)
 // Preserve the helper and its actual consumers, but do not claim the
 // assertions inside an imported utility as a separate suite.
 const testSupport=[]
 const suites=tests.filter(test=>{
  if(!helpers.has(test.path)||!importedBy.has(test.path))return true
  testSupport.push({path:test.path,sourceHash:test.sourceHash,importedBy:sorted(importedBy.get(test.path))})
  return false
 })
 if(filesSeen>maxTestFiles){
  limits.add('Test file limit reached.')
  skipReasons.FILE_COUNT=filesSeen-maxTestFiles
  for(const path of queue[0].slice(maxTestFiles))for(const {result} of byPath.get(path))result.reason='Test file limit reached'
 }
 const testBudget={...read.usage(),assertionVersion:3,sourceHashFormat:'sha256-utf8-without-bom',unresolvedImports:gaps.size,filesSeen,filesRead,filesSkipped:filesSeen-filesRead,skipReasons,priorityFiles:queue[0].length+queue[1].length}
 if(buildImports)testBudget.buildImports=buildImports
 if(testBudget.filesSkipped)limits.add('Some test files could not be examined. See testBudget.skipReasons.')
 if(gaps.size)limits.add('Some relative imports or aliases are unresolved or outside the selected products.')
 if(suites.length)limits.add('Only recorded cases establish mappings. No execution or coverage inferred.')
 return {architecture,tests:suites,...(testSupport.length?{testSupport}:{}),...(cases.length?{cases}:{}),testBudget,limits:sorted(limits)}
}

export {profile as architectureProfile}
