import test from 'node:test'
import assert from 'node:assert/strict'
import {join,dirname} from 'node:path'
import {mkdtempSync,rmSync,mkdirSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {scanProject} from './scan-project.mjs'
import {mappedAnalysis} from './contract-checks.mjs'
import {sourceFlow,flowInspection} from './source-flow.mjs'
import {backendPaths} from './backend-paths.mjs'
import {storageContracts} from './contract-storage.mjs'
import {caption,flowIndex,flowTrace} from './flow-canvas.mjs'

function sample(t,prefix=''){
 const root=mkdtempSync(join(tmpdir(),'genora-context-'))
 t.after(()=>rmSync(root,{recursive:true,force:true,maxRetries:3}))
 const entries=[],endpoints=[]
 function write(path,code){
  const source=prefix+path,file=join(root,source)
  mkdirSync(dirname(file),{recursive:true})
  writeFileSync(file,code)
  entries.push({type:'code',source})
  return source
 }
 const schema=write('prisma/schema.prisma','model Item {\n id String @id\n}\nmodel Note {\n id String @id\n}')
 write('src/store.ts',[
  'export async function save(input:object,key?:string){',
  ' const commit=()=>db.$transaction(async tx=>{',
  '  if(key){await tx.note.count({where:{id:key}})}',
  '  return key ? await tx.item.update({where:{id:key}}) : await tx.item.create({data:input})',
  ' })',
  ' try { return await commit() }catch(e){throw e}',
  '}'
 ].join('\n'))
 for(const [id,method,path,body]of [
  ['ADD','POST','/api/items','export const POST=withApiGuard(async ({request})=>{return save({})})'],
  ['EDIT','PUT','/api/items/[id]','export const PUT=withApiGuard<{id:string}>(async ({params})=>{return save({},params.id)})']
 ]){
  const source=write('src/app'+path+'/route.ts',"import {save} from '@/store'\nimport {withApiGuard} from '@/guard'\n"+body)
  endpoints.push({id,method,path,source,kind:'api',name:id,actionIds:['publish'],entityIds:['ITEM']})
 }
 const model={id:'P',schemaVersion:1,endpoints,features:[{id:'ORDERS',name:'Orders'}],
  entities:[{id:'ITEM',name:'Item',source:schema},{id:'NOTE',name:'Note',source:schema}],
  screens:[{id:'editor',name:'Editor',actions:[{id:'publish',label:'Publish'}]}]}
 return {root,model,inv:{entries,root:join(root,'.room')}}
}

function verify(flow){
 const model=flowIndex(flow)
 const trace=id=>[...flowTrace(model,id,'downstream').nodes].map(k=>model.byId.get(k))
 const queries=id=>trace(id).filter(n=>n.kind==='query').map(n=>n.label).sort()
 assert.deepEqual(queries('ADD'),['item.create'])
 assert.deepEqual(queries('EDIT'),['item.update','note.count'])
 assert.ok(flow.edges.some(x=>x.from==='ADD'&&x.kind==='handle'&&x.confidence==='candidate'))
 assert.ok(!flow.edges.some(x=>x.from==='EDIT'&&x.confidence==='unmapped'))
 assert.ok(flow.paths.some(p=>p.from==='publish'&&p.nodes.includes('ADD')&&p.to==='ITEM'&&
  p.executionPath.some(s=>s.kind==='query'&&s.entityId==='ITEM'&&s.action==='create')))
 const incoming=flowTrace(model,'NOTE','upstream').nodes
 assert.ok(incoming.has('editor')&&incoming.has('publish')&&incoming.has('EDIT')&&!incoming.has('ADD'))
}
test('wrapped routes sharing a transaction keep create and edit paths separate in both directions',t=>{
 const {root,model}=sample(t),before=structuredClone(model)
 const scan=scanProject(root,{model})
 verify(scan.flow)
 assert.deepEqual(model,before)
})
test('Studio resolves imports solely within the mapped revision and retains guarded handlers',t=>{
 const {model,inv}=sample(t,'snapshot-12345abc/')
 verify(mappedAnalysis(model,inv).flow)
})

test('unrelated discovered operations never exhaust a recorded project canvas and its inventory remains intact',()=>{
 const scan={operations:Array.from({length:3800},(_,i)=>({id:'guess'+i,method:'GET',path:'/api/'+i}))}
 const model={screens:[{id:'editor',name:'Editor',actions:[{id:'a',label:'Save'}]}],
  endpoints:[{id:'write',name:'Save',actionIds:['a'],entityIds:['DB']}],entities:[{id:'DB',name:'Items'}]}
 const flow=sourceFlow({model,scan})
 assert.equal(scan.operations.length,3800)
 assert.equal(flow.nodes.filter(n=>n.kind==='api').length,1)
 assert.ok(flow.edges.some(e=>e.from==='a'&&e.to==='write'))
 assert.ok(flow.edges.some(e=>e.from==='write'&&e.to==='DB'))
 assert.ok(!flow.limits.some(s=>s.includes('Node limit')))
 assert.ok(flow.limits.some(s=>s.includes('discovery report')))
})

test('render operations retain their recorded ID without inventing an HTTP endpoint',()=>{
 const path='app/shop/page.tsx',model={screens:[{id:'S',name:'Shop',source:path,actions:[{id:'X',label:'Open'}]}],
  endpoints:[{id:'OPEN',method:'GET',name:'Open',path:'/shop',source:path,actionIds:['X']}]}
 const scan={syntax:{symbols:[{id:'P',kind:'function',name:'Page',path,line:1}]}}
 const flow=sourceFlow({scan,model,facts:{roles:[{id:'P',role:'server-component',entry:true}]}})
 assert.ok(flow.nodes.some(n=>n.id==='OPEN'&&n.kind==='handler'))
 assert.ok(flow.edges.some(e=>e.from==='X'&&e.to==='OPEN'))
 assert.ok(flow.edges.some(e=>e.from==='OPEN'&&e.to==='P'))
 assert.ok(!flow.nodes.some(n=>n.kind==='api'))
})

test('the canvas keeps complete query chains beyond the compact summary without borrowing a sibling effect',()=>{
 const path='api/items.ts',key=path+'#POST',source='lib/load.ts',service=source+'#load'
 const data=Array.from({length:101},(_,i)=>({line:10+i,entity:'item',operation:'findUnique'}))
 const op={id:'I',method:'POST',path:'/items',source:path,kind:'api'}
 const trace={id:op.id,entry:key,entryVia:'middleware',reachable:[key,service],
  effects:[{from:key,data:data.map((_,i)=>i),rules:[0]},{from:service,data:[1],conditionalData:[1]}]}
 const scan={declarations:[{id:'I',status:'matched'}],callGraph:{entries:[trace],functions:[
  {path,symbol:'POST',line:1,calls:[{line:2,to:service}],data,rules:[{kind:'throw',status:400,line:120}]},
  {path:source,symbol:'load',line:2,data:[{line:3,entity:'log',operation:'delete'},{line:4,entity:'log',operation:'count'}]}
 ]}}
 const flow=flowInspection()
 scan.backend=backendPaths(scan,flow.extraSteps)
 assert.equal(scan.backend.operations[0].steps.length,80)
 assert.deepEqual(scan.backend,backendPaths(scan))
 const graph=flow.project({model:{endpoints:[op]},scan})
 const found=graph.nodes.filter(n=>n.kind==='query')
 assert.equal(found.length,102)
 assert.ok(graph.nodes.some(n=>n.kind==='branch'&&n.outcome==='error'&&n.label.includes('400')))
 assert.ok(!found.some(n=>n.label==='log.delete'))
 const tail=found.find(n=>n.label==='log.count')
 assert.equal(tail.confidence,'candidate')
 assert.ok(graph.paths.some(p=>p.nodes.includes(op.id)&&p.nodes.includes(tail.id)))
 assert.ok(!JSON.stringify(scan.backend).includes('log.count'))
 const issues=[]
 const links=storageContracts({scan,extraSteps:flow.extraSteps,emit:issue=>issues.push(issue),limit:()=>{}})
 assert.equal(links.length,102)
 assert.ok(links.some(r=>r.operationId==='I'&&r.path===source&&r.line===4&&r.confidence==='candidate'))
 assert.ok(!links.some(r=>r.path===source&&r.line===3))
})

test('a direct job keeps its syntax branch while a scheduled callback supplements only missing data sites',()=>{
 const path='app/api/run/route.ts',key=path+'#GET',child='src/jobs.ts#archive'
 const op={id:'RUN',method:'GET',path:'/api/run',source:path,kind:'job'}
 const trace={id:'RUN',entry:key,reachable:[key,child],effects:[{from:key,data:[0]},{from:child,data:[0]}]}
 const scan={declarations:[{id:op.id,status:'matched'}],syntax:{symbols:[
  {id:'fn',name:'GET',kind:'function',path,line:1,exported:true}
 ]},callGraph:{entries:[trace],functions:[
  {path,symbol:'GET',line:1,calls:[{line:3,to:child,callbackLine:4}],data:[{entity:'log',operation:'count',line:2}]},
  {path:'src/jobs.ts',symbol:'archive',line:5,data:[{entity:'item',operation:'updateMany',line:6}]}
 ]}}
 scan.backend=backendPaths(scan)
 const facts={roles:[{id:'fn',role:'handler'}],queries:[
  {from:'fn',entity:'log',operation:'count',line:2,column:1,confidence:'observed'}
 ],branches:[{from:'fn',label:'Reject',line:7,column:1,outcome:'error'}]}
 const graph=sourceFlow({model:{endpoints:[op]},scan,facts})
 const idx=flowIndex(graph),ids=flowTrace(idx,'RUN','downstream').nodes
 assert.deepEqual(graph.edges.filter(x=>x.kind==='handle').map(x=>x.to),['fn'])
 assert.deepEqual(graph.nodes.filter(n=>n.kind==='query').map(n=>n.label).sort(),['item.updateMany','log.count'])
 assert.ok(graph.nodes.some(n=>n.label==='Reject'&&ids.has(n.id)))
 assert.ok(graph.nodes.some(n=>n.label==='item.updateMany'&&ids.has(n.id)))
 assert.ok(graph.edges.some(x=>x.from==='fn'&&x.kind==='call'&&x.confidence==='candidate'))
 assert.match(graph.nodes.find(n=>n.id==='RUN').detail,/Scheduled job/)
})

test('two callers of the same query survive the summary limit and a filtered third caller stays excluded',()=>{
 const path='api/report.ts',entry=path+'#POST',src='src/report.ts'
 const [first,second,skipped,query]=['archive','notify','skip','load'].map(n=>src+'#'+n)
 const op={id:'REPORT',method:'POST',path:'/report',source:path,kind:'job'}
 const trace={id:op.id,entry,entryVia:'middleware',reachable:[entry,first,second,skipped,query],
  effects:[{from:query,data:[0]}],excluded:[{from:skipped,to:query,line:7}]}
 const calls=Array.from({length:81},(_,i)=>({to:first,line:2+i}))
 calls.push({to:second,line:90},{to:skipped,line:91})
 const functions=[{path,symbol:'POST',line:1,calls},
  ...['archive','notify','skip'].map((symbol,i)=>({path:src,symbol,line:1+i,calls:[{to:query,line:5+i}]})),
  {path:src,symbol:'load',line:10,data:[{entity:'item',operation:'count',line:11}]}]
 const scan={declarations:[{id:op.id,status:'matched'}],callGraph:{entries:[trace],functions}}
 const flow=flowInspection()
 scan.backend=backendPaths(scan,flow.extraSteps)
 assert.equal(scan.backend.operations[0].steps.length,80)
 const graph=flow.project({model:{endpoints:[op]},scan})
 const items=graph.nodes.filter(n=>n.kind==='query')
 assert.equal(items.length,1)
 const service=graph.nodes.find(n=>n.label==='load')
 const names=new Map(graph.nodes.map(n=>[n.id,n.label]))
 const callers=graph.edges.filter(e=>e.to===service.id&&e.kind==='call').map(e=>names.get(e.from))
 assert.deepEqual(callers.sort(),['archive','notify'])
 assert.ok(graph.edges.some(e=>e.from===service.id&&e.to===items[0].id))
})

test('a unique local ORM declaration is only a model candidate, even next to a same-name SQL table',()=>{
 const file='shop/list.tsx',source='shop/schema.prisma'
 const schema={name:'Item',basis:'Prisma model',source,line:12,columns:[{name:'id'}]}
 const sql={name:'Item',basis:'create table',source:'shop/init.sql',line:2}
 const other={...schema,source:'other/schema.prisma'}
 function project(declarations,entities=[]){
  const scan={syntax:{symbols:[{id:'A',name:'load',path:file,kind:'function'}]},database:{declarations}}
  const facts={queries:[{from:'A',entity:'item',operation:'findMany',line:2,column:1,confidence:'observed'}]}
  const flow=sourceFlow({model:{entities},scan,facts,owner:p=>p.split('/')[0]})
  const link=flow.edges.find(e=>e.kind==='storage')
  return {link,node:flow.nodes.find(n=>n.id===link.to)}
 }
 const {link,node}=project([sql,schema,other])
 assert.equal(node.id,project([]).node.id)
 assert.equal(node.source,source+':12')
 assert.equal(node.label,'Item')
 assert.equal(node.recordId,undefined)
 assert.equal(caption(node),'Prisma model')
 assert.deepEqual(node.columns,['id'])
 assert.equal(node.confidence,'candidate')
 assert.equal(link.confidence,'candidate')
 assert.equal(project([sql,other]).node.kind,'unknown')
 assert.equal(project([schema,{...schema,source:'shop/other.prisma'}]).node.kind,'unknown')
 assert.equal(project([schema,sql],[{id:'ITEM',name:'Item',source}]).node.id,'ITEM')
})
