import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {scanProject} from './scan-project.mjs'

// Read the public, operation-specific references against the union graph.
// The fixture is only scanned. Neither the handler nor its helpers execute.
function fixture(t,route,service,actions=['renew','close']){
 const root=mkdtempSync(join(tmpdir(),'genora-guard-'))
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 const source='app/api/items/route.ts'
 mkdirSync(join(root,'app/api/items'),{recursive:true})
 writeFileSync(join(root,source),route)
 writeFileSync(join(root,'service.ts'),service)
 const model={id:'sample',features:[{id:'F',name:'Items'}],services:[{id:'S',source:'service.ts'}],
  endpoints:actions.map(action=>({id:action,method:'POST',path:'/api/items',source,
   serviceId:'S',featureIds:['F'],contract:'action='+action}))}
 const {entries,functions}=scanProject(root,{model}).callGraph
 return (id,symbol='change')=>{
  const operation=entries.find(e=>e.id===id)
  const key='service.ts#'+symbol
  assert.ok(operation.reachable.includes(key),id+' should reach '+symbol)
  const fn=functions.find(f=>f.path+'#'+f.symbol===key)
  const effects=operation.effects?.find(e=>e.from===key)
  return {
   codes:(effects?.rules||[]).map(index=>fn.rules[index].code).filter(Boolean),
   data:(effects?.data||[]).map(index=>fn.data[index].entity),
   calls:operation.reachable.filter(k=>k.startsWith('service.ts#')).map(k=>k.split('#')[1])
  }
 }
}

test('forwarded booleans filter guarded effects, without inverting partial conditions on fallthrough',t=>{
 const read=fixture(t,`import {change} from '../../../service'
 export function POST(request){
  return change({...request, id:request.id, renew:request.action==='renew'},actor)
 }`,`export async function change(options:{id:string;renew:boolean}, actor:User){
  return db.$transaction(async (tx)=>{
   const p=await tx.item.findFirst({})
   if(!p)throw new Err(409,{code:'MISSING_ITEM'});
   if(options.renew && (!p.valid || !p.live || p.until <= new Date())){
    throw new Err(409,{code:'RENEW_ONLY'});
   }
   if(!options.renew && (!p.open || !actor.allowed))throw new Err(409,{code:'CLOSE_ONLY'});
   if(p.active && (options.renew)){tx.renewal.create({})}else{tx.fallback.create({})}
   const result=options.renew ? issue() : revoke();
   tx.audit.create({})
  })
 }
 function issue(){}
 function revoke(){}`)
 assert.deepEqual(read('renew'),{codes:['MISSING_ITEM','RENEW_ONLY'],data:['item','renewal','fallback','audit'],calls:['change','issue']})
 assert.deepEqual(read('close'),{codes:['MISSING_ITEM','CLOSE_ONLY'],data:['item','fallback','audit'],calls:['change','revoke']})
})

test('top-level disjunctions, unrelated receivers and shadowing keep both paths possible',t=>{
 const read=fixture(t,`import {change} from '../../../service'
 export function POST(req){return change({renew:req.action==='renew'},actor)}`,
 `export const change=(input,actor)=>{
  if(input.renew && actor.ready || actor.admin)throw new Err(400,{code:'ALTERNATE'});
  if(!input.renew || actor.active)throw new Err(400,{code:'NEGATED_OR'});
  if(actor.renew && actor.ready)throw new Err(400,{code:'OTHER_RECEIVER'});
  const state=actor.renew ? one() : two();
  items.map(input=>{if(input.renew)throw new Err(400,{code:'INNER_INPUT'});});
  if(!(input.renew))throw new Err(400,{code:'CLOSE_ONLY'});
  db.record.update({})
 }
 function one(){}
 function two(){}`)
 const shared=['ALTERNATE','NEGATED_OR','OTHER_RECEIVER','INNER_INPUT']
 assert.deepEqual(read('renew'),{codes:shared,data:['record'],calls:['change','one','two']})
 assert.deepEqual(read('close'),{codes:[...shared,'CLOSE_ONLY'],data:[],calls:['change','one','two']})
})

test('nested calls and arguments keep their own flags and later overrides invalidate prior values',t=>{
 const read=fixture(t,`import {outer,inner,nested,second,spread,duplicate} from '../../../service'
 export function POST(req){
  const renew=req.action!=='close';
  outer(inner({renew:renew}));
  nested({meta:{renew:renew}});
  second(req,{renew:renew});
  spread({renew:renew,...req});
  duplicate({renew:renew,renew:unknown});
 }`,['outer','inner','nested','second','spread','duplicate'].map(name=>
  'export function '+name+'(data){if(data.renew)db.yes.create({});else db.no.create({});}'
 ).join('\n'))
 for(const action of ['renew','close']){
  assert.deepEqual(read(action,'inner').data,[action==='renew'?'yes':'no'])
  for(const symbol of ['outer','nested','second','spread','duplicate'])
   assert.deepEqual(read(action,symbol).data,['yes','no'],symbol)
 }
})
