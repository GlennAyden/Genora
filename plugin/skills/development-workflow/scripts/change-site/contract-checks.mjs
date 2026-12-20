import {contractGroups} from './contract-groups.mjs'
import {codeIndex} from './code-index.mjs'
import {attachCode} from './code-view.mjs'
import {dirname} from 'node:path'
import {sourceAllowed} from './source-policy.mjs'
import {syntaxAnalysis} from './syntax-analysis.mjs'
import {discoverDatabase} from './db-discovery.mjs'
import {scanScope} from './scan-scope.mjs'
import {httpContracts} from './contract-http.mjs'
import {policyContracts} from './contract-policies.mjs'
import {storageContracts} from './contract-storage.mjs'
import {contractObservations} from './contract-observations.mjs'
import {traceProject} from './scan-trace.mjs'
import {createResolver} from './scan-dependencies.mjs'
import {backendPaths} from './backend-paths.mjs'
import {flowInspection} from './source-flow.mjs'

// Static cross-checks only. Evidence stays attached to its original source,
// and contradictory declarations stay distinct from incomplete observation.
export function contracts({model,scan,owner=()=>'.',context,observe,extraSteps,scope='selected inventory'}){
 const findings=[],seen=new Set(),limits=new Set()
 const limit=message=>limits.add(message)
 let omitted=0
 function emit(issue){
  if(findings.length>=1000){omitted++;limit('Only the first 1,000 contract findings are shown.');return}
  if(issue.path&&!sourceAllowed(issue.path,'checkpoint')){limit('A protected source location was omitted.');return}
  const row={...issue,ids:[...new Set(issue.ids||[])].filter(id=>typeof id==='string'&&/^[\w-]{1,160}$/.test(id)).slice(0,32)}
  const key=JSON.stringify(row)
  if(!seen.has(key)){seen.add(key);findings.push(row)}
 }
 let observations={requests:[],handlers:[],environment:[],limits:[]}
 if(context)try{observations=context.observations??contractObservations(context,scan)}
 catch{limit('The HTTP and environment extractor could not inspect this source set.')}
 for(const message of [...observations.limits,...scan.syntax?.limits||[],...scan.database?.limits||[],...scan.backend?.limits||[]])limit(message)
 observe?.(observations)
 const input={model,scan,owner,context,observations,emit,limit}
 const http=httpContracts(input)
 const handlers=http.filter(row=>row.role==='handler')
 const unique=rows=>new Set(rows.map(r=>r.operationId)).size
 const linkedOperations=unique(handlers)
 const successful=handlers.filter(r=>r.outcome==='success response'&&r.responseShape)
 const successShapes=unique(successful.filter(r=>r.confidence!=='candidate'))
 const candidateShapes=unique(successful.filter(r=>r.confidence==='candidate'))
 if(candidateShapes)limit('Returned helper shapes are static candidates. Verify the final response from the registered route.')
 if(linkedOperations>successShapes)limit('Some linked handlers only expose a registration, an error branch or an unresolved success shape.')
 const storage=storageContracts({...input,extraSteps})
 const policy=policyContracts(input)
 const conflicts=findings.filter(x=>x.level==='conflict').length
 const measured=observations.requests.length+observations.handlers.length+observations.environment.length+
  (scan.database?.entities?.length||0)+(scan.database?.statements?.length||0)+storage.length+(policy.dependencies?.length||0)
 const status=conflicts?'conflict':findings.length?'review':!measured?'unknown':limits.size?'partial':'observed'
 return {status,scope,confidence:'Static declarations and source observations only. Deployment, authorization, applied migrations and runtime behavior require separate verification.',
  counts:{conflicts,review:findings.length-conflicts,omitted,requests:observations.requests.length,handlers:observations.handlers.length,linkedOperations,successShapes,candidateShapes},
  groups:contractGroups(findings,[...limits]),findings,http,storage,...policy,...observations.patterns?.length?{requestPatterns:observations.patterns}:{},limits:[...limits]}
}

// A Studio build and project check may read only the mapped code. An explicit
// scan can supply a larger inventory, including route and query discovery.
export function mappedAnalysis(model,inv,withCode=false){
 if(!model.schemaVersion||!inv.root)return
 const root=dirname(inv.root)
 const paths=inv.entries.filter(x=>x.type==='code'&&sourceAllowed(x.source,'checkpoint')).map(x=>x.source)
 const scope=scanScope(paths,model,['all'])
 // Restrict the resolver to the sources already registered in this room.
 // A pinned checkout may have a revision directory in front of src/.
 const owner=path=>{
  const product=scope.owner(path)
  const pin=/^([^/]+-[a-f0-9]{7,40})\/(?:src|prisma)\//i.exec(path)
  return product==='.'&&pin?pin[1]:product
 }
 const resolver=createResolver(root,paths,{...scope,owner})
 const flow=flowInspection({},model)
 const syntax=syntaxAnalysis(root,paths,{resolver,owner,boundaries:scope.report.boundaries,inspect:flow.inspect})
 const scan={syntax,mappedArchitecture:inv.architecture,database:discoverDatabase(root,paths,scope.owner),backend:{operations:[],limits:[]}}
 const result=contracts({model,scan,owner:scope.owner,context:flow.context,observe:flow.observe,scope:'mapped sources only'})
 // Additional static paths are display evidence only. The existing
 // contract checks and project gates retain their own comparison scope.
 if(model.endpoints?.length&&paths.length){
  const trace=traceProject(root,scope,resolver,model,[],[],[],[])
  scan.callGraph=trace.graph
  scan.backend=backendPaths(scan,flow.extraSteps)
 }
 scan.contracts=result
 scan.flow=flow.project({model,scan,owner:scope.owner})
 const structure=flow.structure
 scan.structure=structure.summary
 if(withCode&&syntax.symbols.length){
  scan.features=model.features
  scan.projectId=model.id
  scan.flow=attachCode(scan.flow,codeIndex(scan,structure,model,root,inv.revision))
 }
 return {contracts:result,syntax,flow:scan.flow}
}
