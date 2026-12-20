import test from 'node:test'
import assert from 'node:assert/strict'
import {sourceFlow} from './source-flow.mjs'
import {operationLinks} from './scan-operations.mjs'

const screen=(actions,operations=[])=>({id:'S',name:'Orders',actions,operations})
const destinations=(flow,from,kind)=>flow.edges.filter(e=>e.from===from&&e.kind===kind).map(e=>e.to).sort()
const endpoint=(id,actionIds=[])=>({id,actionIds,kind:'api',method:'POST',path:'/api/'+id,source:'api/'+id+'.ts'})
const symbol=(id,name,path='orders.ts')=>({id,name,path,kind:'function',line:1})

test('every reverse action link reaches its endpoint without a duplicate binding or a synthetic HTTP match',()=>{
 const actions=Array.from({length:16},(_,i)=>({id:'ACT-'+i,label:'Submit '+i}))
 const endpoints=actions.flatMap(a=>['save','notify'].map(verb=>endpoint(verb+a.id,[a.id])))
 const model={screens:[screen(actions.slice(0,8),actions.slice(8))],endpoints}
 const before=structuredClone(model)
 const symbols=endpoints.map(op=>symbol('handler-'+op.id,'POST',op.source))
 const roles=symbols.map(s=>({id:s.id,role:'handler'}))
 const flow=sourceFlow({model,scan:{syntax:{symbols}},facts:{roles}})
 assert.equal(flow.edges.filter(e=>e.kind==='dispatch').length,32)
 assert.equal(flow.nodes.filter(n=>n.kind==='event').length,16)
 for(const a of actions){
  const ids=['notify'+a.id,'save'+a.id]
  assert.deepEqual(destinations(flow,a.id,'dispatch'),ids)
  const paths=flow.paths.filter(p=>p.from===a.id)
  assert.deepEqual(paths.map(p=>p.to).sort(),ids.map(id=>'handler-'+id))
  assert.ok(paths.every(p=>p.confidence==='recorded'&&p.executionPath[0].kind==='event'))
 }
 assert.deepEqual(model,before)
})

test('canvas combines direct and reverse IDs once while feature matching keeps direct precedence',()=>{
 const act={id:'A',label:'Add',endpointId:'save',api:'POST /api/save'}
 const s=screen([act],[{...act}]),ops=[endpoint('save',['A','A']),endpoint('notify',['A'])]
 const model={screens:[s],endpoints:ops,bindings:[
  {screenId:'S',actionId:'A',source:'orders.ts',handler:'Submit using the current user'}
 ]}
 const flow=sourceFlow({model})
 assert.deepEqual(destinations(flow,'S','event'),['A'])
 assert.deepEqual(destinations(flow,'A','dispatch'),['notify','save'])
 assert.deepEqual(destinations(flow,'A','binding'),[])
 const matcher=operationLinks(ops,()=>'.')
 matcher.observe(s,['F'])
 assert.deepEqual(matcher.match(ops[0],[],false).featureIds,['F'])
 assert.deepEqual(matcher.match(ops[1],[],false).featureIds,[])
 assert.deepEqual(matcher.conflicts,[])
})

test('only exact handlers in the recorded screen, action and file bind to a unique function',()=>{
 const symbols=[symbol('f','submit'),symbol('g','submit','other.ts'),symbol('h','save'),symbol('i','save')]
 const b={screenId:'S',actionId:'A',source:'orders.ts',handler:'submit'}
 const model={screens:[screen([{id:'A',label:'Add'},{id:'B',label:'Edit'},{id:'C',label:'Return',to:'X'}]),
   {id:'X',name:'Other'}],bindings:[b,{...b},{...b,screenId:'X',source:'other.ts'},
   {...b,actionId:'B',handler:'save'},{...b,actionId:'B',handler:'call submit()'},
   {...b,actionId:'C',handler:'Return to the previous screen'}]}
 const flow=sourceFlow({model,scan:{syntax:{symbols}}})
 assert.deepEqual(destinations(flow,'A','binding'),['f'])
 assert.deepEqual(destinations(flow,'B','binding'),[])
 assert.ok(flow.nodes.some(n=>n.id==='C'&&n.kind==='event'))
 assert.deepEqual(flow.edges.filter(e=>e.from==='C'),[])
 assert.equal(flow.nodes.find(n=>n.id===destinations(flow,'B','dispatch')[0]).confidence,'unmapped')
 assert.ok(flow.paths.some(p=>p.from==='A'&&p.to==='f'))
 assert.ok(!flow.paths.some(p=>p.from==='B'))
 assert.doesNotMatch(JSON.stringify(flow),/call submit|previous screen/)
})

test('contradictory methods, stale IDs and duplicated legacy action identities cannot promote a target',()=>{
 const s=screen([{id:'A',label:'Delete',api:'DELETE /api/save',endpointId:'save'},
  {id:'B',label:'Other',api:'POST /api/elsewhere',endpointId:'save'},
  {id:'C',label:'Missing',endpointId:'stale'},{id:'D',label:'Twice'}])
 const ops=[endpoint('save',['A','D'])]
 const other={id:'X',name:'Other',actions:[{id:'D',label:'Same ID on another screen'}]}
 const flow=sourceFlow({model:{screens:[s,other],endpoints:ops}})
 assert.ok(!flow.edges.some(e=>e.kind==='dispatch'&&e.to==='save'))
 assert.ok(flow.edges.some(e=>e.from==='A'&&e.confidence==='unmapped'))
 assert.ok(!flow.nodes.some(n=>n.id==='D'))
 const matcher=operationLinks(ops,()=>'.')
 matcher.observe(s,['F'])
 assert.deepEqual(matcher.conflicts.map(c=>c.actionId),['A','B','C'])
})

test('legacy direct links retain in-scope inferred destinations but do not reach outside a mapped operation set',()=>{
 const old=screen([{label:'Legacy button',endpointId:'scan'}])
 const scan={operations:[endpoint('scan')]}
 const flow=sourceFlow({model:{screens:[old]},scan})
 const event=flow.nodes.find(n=>n.label==='Legacy button')
 assert.deepEqual(destinations(flow,event.id,'dispatch'),['scan'])
 const scoped=sourceFlow({model:{screens:[old],endpoints:[endpoint('other')]},scan})
 assert.ok(!scoped.nodes.some(n=>n.id==='scan'))
 assert.ok(scoped.edges.some(e=>e.from===event.id&&e.confidence==='unmapped'))
})

test('a unique named JSX export is a candidate for a recorded screen, never a guess among siblings',()=>{
 const path='ui/Views.tsx',model={screens:[{id:'S',source:path}]}
 const symbols=['A','B','H'].map(id=>({...symbol(id,id,path),exported:id!=='B'}))
 const roles=[{id:'A',role:'client-component'},{id:'B',role:'component'}]
 const render=()=>sourceFlow({model,scan:{syntax:{symbols}},facts:{roles}}).edges.filter(e=>e.kind==='render')
 assert.deepEqual(render(),[{from:'S',to:'A',kind:'render',confidence:'candidate',provenance:{origin:'static',source:'S'}}])
 symbols[1].exported=true
 assert.deepEqual(render(),[])
 roles[1].defaultComponent=true
 assert.deepEqual(render(),[{from:'S',to:'B',kind:'render',confidence:'observed',provenance:{origin:'static',source:'S'}}])
 roles.length=0
 assert.deepEqual(render(),[])
})

test('an indirect route and an excluded source stay unmapped with distinct reasons',()=>{
 const endpoints=[endpoint('provider'),{...endpoint('session'),source:'private/demo.ts'}]
 const flow=sourceFlow({model:{endpoints},scan:{declarations:[{id:'provider',status:'catch-all'}]}})
 const reasons=flow.nodes.filter(n=>n.kind==='unknown').map(n=>n.label)
 assert.deepEqual(reasons,['Catch-all route needs review','Source outside scan scope'])
 assert.ok(flow.edges.every(e=>e.confidence==='unmapped'))
 assert.doesNotMatch(JSON.stringify(flow),/private\/demo/)
})
