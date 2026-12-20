import test from 'node:test'
import assert from 'node:assert/strict'
import {contractShape,httpContracts} from './contract-http.mjs'
import {scanProject} from './scan-project.mjs'
import {projectCommand,loadProject} from './project-workflow.mjs'
import {persist} from './content-index.mjs'
import {documentId} from './document-sources.mjs'
import {fence} from './project.mjs'
import {join,dirname} from 'node:path'
import {tmpdir} from 'node:os'
import {mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs'

const op={id:'API-001',name:'Create',path:'/api/orders/:id',method:'POST',kind:'api',featureIds:['F'],source:'app/api/orders/[id]/route.ts',
 request:'sku: string, count: number, promo?: string',response:'{"ok":"boolean"}'}
const request={line:1,path:'page.ts',route:'/api/orders/200',method:'POST',fields:{count:'number',sku:'string'},reads:{ok:'unknown'}}
const handler={line:2,path:op.source,route:'/api/orders/:id',method:'POST',response:{ok:'boolean'}}
function run({client=request,server=[handler],operations=[op],owner=()=>'.'}={}){
 const issues=[],limits=[]
 const links=httpContracts({model:{endpoints:operations},scan:{},observations:{requests:[client],handlers:server},owner,
  emit:r=>issues.push(r),limit:m=>limits.push(m)})
 return {issues,limits,links,codes:issues.map(i=>i.code)}
}
test('field declarations are opt-in, precise, bounded and fail closed on duplicate keys and arbitrary prose',()=>{
 assert.deepEqual(Object.keys(contractShape(op.request)),['sku','count','promo'])
 assert.equal(contractShape(op.request).promo.optional,true)
 for(const raw of ['The answer is a product','id:string, id: string','{"id":"number","id":"string"}','key: "PRIVATE"','123: boolean','amount: number: decimal'])
  assert.equal(contractShape(raw),undefined)
})
test('compare parameterized client, documented API and selected handler without treating error shapes as success',()=>{
 const report=run({server:[handler,{...handler,status:409,response:{message:'string'}}]})
 assert.deepEqual(report.issues,[])
 assert.ok(report.links.some(x=>x.operationId==='API-001'&&x.role==='client'))
 const changed=run({client:{...request,fields:{sku:'number'},reads:{name:'unknown'}},server:[{...handler,response:{ok:'number'}}]})
 for(const code of ['request-field','request-type','response-type','response-consumer','response-use'])assert.ok(changed.codes.includes(code),code)
 assert.ok(changed.issues.filter(i=>i.level==='conflict').every(i=>i.code.endsWith('-type')))
 assert.ok(run({client:{...request,method:'GET'}}).codes.includes('client-method'))
 assert.ok(run({operations:[],server:[{...handler,request:{quantity:'number'}}]}).codes.includes('request-use'))
 assert.ok(run({client:{...request,route:'/api/prices/2'}}).codes.includes('client-route'))
})
test('ambiguous and cross-product operations never authorize a claim of type inconsistency',()=>{
 const duplicate={...op,id:'API-002',request:'sku: number'}
 const report=run({operations:[duplicate,op]})
 assert.ok(report.limits.length)
 assert.ok(!report.issues.some(i=>i.level==='conflict'))
 const other=run({operations:[duplicate],owner:path=>path===op.source?'backend':'frontend'})
 assert.ok(other.codes.includes('client-route'))
 assert.ok(!other.codes.includes('request-type'))
})
test('fresh project checks surface contradictions and recover on an actual field correction without claiming runtime success',t=>{
 const root=mkdtempSync(join(tmpdir(),'contracts-'))
 t.after(()=>rmSync(root,{recursive:true,force:true,maxRetries:3}))
 const put=(name,text)=>{
  const file=join(root,name)
  mkdirSync(dirname(file),{recursive:true})
  writeFileSync(file,text)
 }
 const room=join(root,'.room')
 put('.room/INDEX.md',fence('data',{id:'P',schemaVersion:1,capabilities:['web','api']}))
 put('.room/product.md',fence('data',{features:[{id:'F',name:'Orders',docId:documentId('product.md','')}]}))
 put('.room/experience.md',fence('canvas',[{id:'S',name:'Create order',source:'page.ts',featureIds:['F']}]))
 put('.room/engineering.md',fence('data',{endpoints:[op]}))
 put(op.source,'export function POST(){return Response.json({ok:true})}')
 const page=count=>put('page.ts',"export async function send(){return fetch('/api/orders/4?tmp=PRIVATE_FLAG',{method:'POST',body:JSON.stringify({sku:'PRIVATE_ITEM',count:"+count+"})})}")
 page('2')
 const {m,inv}=loadProject(room)
 persist(room,inv,m.id)
 page("'2'")
 const check=()=>projectCommand(['check',root,'--feature','F','--file','page.ts'])
 const q=check()
 assert.ok(q.quality.issues.some(i=>i.code==='contract-conflict'),JSON.stringify(q.contracts))
 assert.equal(q.quality.status,'blocked')
 assert.ok(q.contracts.findings.some(i=>i.code==='request-type'&&i.field==='count'&&i.level==='conflict'))
 const result=scanProject(root,{model:loadProject(room).m,products:['all']}).contracts
 assert.equal(result.status,'conflict')
 assert.doesNotMatch(JSON.stringify(result),/PRIVATE_FLAG|PRIVATE_ITEM/)
 page('3')
 const corrected=check()
 assert.ok(!corrected.quality.issues.some(i=>i.code==='contract-conflict'))
 assert.ok(corrected.quality.issues.some(i=>i.code==='documentation-drift'))
 assert.equal(corrected.contracts.counts.conflicts,0)
})

test('unresolved responses cannot conflict with declared success or serve as evidence of a client mismatch',()=>{
 const report=run({server:[{...handler,statusKnown:false,response:{ok:'string'}}]})
 assert.deepEqual(report.issues,[])
 assert.ok(run({server:[{...handler,response:{ok:'string'}}]}).codes.includes('response-type'))
 const relative=run({client:{...request,baseRelative:true,fields:{sku:'boolean'}}})
 assert.deepEqual(relative.issues,[])
 assert.equal(relative.links.find(r=>r.role==='client').confidence,'candidate')
 assert.ok(relative.limits.length)
})
test('handler source coordinates never pair an imported response line with the registration file',()=>{
 const report=run({server:[{...handler,handlerPath:'lib/save.ts',responseLine:74,response:{ok:'string'}}]})
 const issue=report.issues.find(r=>r.code==='response-type')
 assert.equal(issue.path,'lib/save.ts')
 assert.equal(issue.line,74)
 assert.equal(issue.registrationPath,op.source)
 assert.equal(issue.registrationLine,2)
 assert.equal(report.links.find(x=>x.role==='handler').path,'lib/save.ts')
})

test('a policy-only wrapper does not establish a handler response',()=>{
 const result=run({server:[{...handler,policyOnly:true,confidence:'candidate',response:{ok:'string'}}]})
 assert.ok(!result.links.some(x=>x.role==='handler'))
 assert.ok(!result.issues.some(x=>x.level==='conflict'))
})

test('an observed error branch is never reported as a successful handler contract',()=>{
 const {links,issues}=run({server:[{...handler,status:403,responseLine:18,response:{ok:'string'}}]})
 const denied=links.find(x=>x.role==='handler')
 assert.equal(denied.status,403)
 assert.equal(denied.outcome,'error response')
 assert.equal(denied.line,18)
 assert.equal(issues.length,0)
 const registration=run({server:[{path:op.source,route:op.path,method:'POST',line:9}]})
 assert.equal(registration.links.find(x=>x.role==='handler').outcome,'registration only')
 const unknown=run({server:[{...handler,statusKnown:false}]})
 assert.equal(unknown.links.find(x=>x.role==='handler').outcome,'unknown status')
})

test('SDK source and recorded operation constrain cross-service links by version and verb',()=>{
 const client={...request,path:'mobile/sdk.generated.ts',route:'/v2/orders/200'}
 const versions=[1,2].map(n=>({...op,id:'API-'+n,path:'/v'+n+'/orders/:id',source:'server/v'+n+'.ts'}))
 const inspect=(endpointIds,req=client,endpoints=versions)=>{
  const model={endpoints,implementations:[{id:'I',source:client.path,endpointIds}]}
  const result=httpContracts({model,scan:{},observations:{requests:[req],handlers:[]},owner:path=>path.split('/')[0],emit(){},limit(){}})
  return result.filter(x=>x.role==='client')
 }
 const link=inspect(['API-1','API-2'])
 assert.deepEqual(link.map(x=>x.operationId),['API-2'])
 assert.equal(link[0].provider,'server')
 assert.equal(link[0].confidence,'recorded')
 assert.deepEqual(inspect(['API-1']),[])
 assert.deepEqual(inspect(['API-2'],{...client,method:'GET'}),[])
 assert.deepEqual(inspect(undefined),[])
 assert.deepEqual(inspect(['API-2','twin'],client,[...versions,{...versions[1],id:'twin'}]),[])
 assert.deepEqual(inspect(['API-2','static'],client,[...versions,{...versions[1],source:'other/api.ts',id:'static',path:client.route}]),[])
})

test('legacy empty endpoint lists preserve local matches and recorded coordinates resolve exactly',()=>{
 const check=(ids,source)=>{
  const model={implementations:[{source:request.path+':3:14',endpointIds:ids}],endpoints:[{...op,source}]}
  return httpContracts({model,scan:{},observations:{requests:[request],handlers:[]},owner:p=>p.split('/')[0],emit(){},limit(){}})
 }
 assert.equal(check([],request.path+':1')[0].operationId,op.id)
 assert.equal(check([op.id],op.source+':17:5')[0].provider,'app')
})
