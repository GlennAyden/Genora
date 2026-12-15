import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,mkdirSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {dirname,join} from 'node:path'
import {scanProject} from './scan-project.mjs'
import {scriptFacts} from './scan-script.mjs'
import {discoveryPath} from './test-sources.mjs'
import {sourceAllowed} from './source-policy.mjs'

function repository(t,service,entries){
 const root=mkdtempSync(join(tmpdir(),'genora-optional-'))
 t.after(()=>rmSync(root,{recursive:true,force:true,maxRetries:3}))
 function write(path,data){
  mkdirSync(dirname(join(root,path)),{recursive:true})
  writeFileSync(join(root,path),data)
 }
 write('schema.prisma','model Item {\n id String @id\n}\nmodel Note {\n id String @id\n}')
 write('save.ts',service)
 const endpoints=entries.map(([id,method,url,body])=>{
  const source='app'+url+'/route.ts'
  const back='../'.repeat(source.split('/').length-1)
  write(source,"import {save} from '"+back+"save'\n"+body)
  return {id,kind:'api',method,path:url,source,featureIds:['F'],entityIds:['ITEM']}
 })
 const model={id:'sample',features:[{id:'F',name:'Items'}],endpoints,entities:[
  {id:'ITEM',name:'Item',source:'schema.prisma'},{id:'NOTE',name:'Note',source:'schema.prisma'}
 ]}
 const scan=scanProject(root,{model})
 const queries=id=>scan.backend.operations.find(op=>op.id===id).steps.filter(s=>s.kind==='query')
 const links=id=>scan.contracts.storage.filter(row=>row.operationId===id&&row.confidence!=='recorded')
 return {scan,queries,links}
}

const body=`export async function save(input:object, actor:string, key?:string){
 const commit=()=>db.$transaction(async tx=>{
  if(key){
   await tx.item.findUnique({where:{id:key}})
   await tx.note.count({where:{id:key}})
  }
  const record=key ? await tx.item.update({where:{id:key}}) : await tx.item.create({data:input})
  return record
 })
 try { return await commit() }catch(e){ throw e }
}`

test('omitted parameter and required route parameter specialize the same nested transaction independently',t=>{
 const {scan,queries,links}=repository(t,body,[
  ['NEW','POST','/api/items',"export const POST=withGuard(async ({session})=>{return save({},session!.user.id)})"],
  ['EDIT','PUT','/api/items/[id]',"export const PUT=withGuard<{id:string}>(async ({params,session})=>{return save({},session!.user.id,params.id)})"],
  ['CHECK','POST','/api/preview',"export function POST(req){return save({},req.actor,req.key)}"]
 ])
 assert.deepEqual(queries('NEW').map(q=>q.action),['create'])
 assert.deepEqual(queries('EDIT').map(q=>q.action),['read','read','update'])
 assert.deepEqual(links('NEW').map(q=>[q.action,q.confidence]),[['create','observed']])
 assert.ok(!scan.contracts.findings.some(f=>f.code==='storage-mapping'&&f.ids.includes('NEW')))
 assert.equal(links('EDIT').find(q=>q.entityId==='NOTE').confidence,'observed')
 assert.deepEqual(queries('CHECK').map(q=>q.action),['read','read','update','create'])
 assert.equal(links('CHECK').length,4)
 assert.ok(links('CHECK').every(x=>x.conditional&&x.confidence==='candidate'))
})

test('literal truth, explicit absence and spread arguments never share an invocation or expose values',t=>{
 const {links,scan}=repository(t,body,[
  ['YES','GET','/api/set',"export function GET(){return save({},actor,'PRIVATE_LITERAL')}"],
  ['NO','GET','/api/unset',"export function GET(){return save({},actor,undefined)}"],
  ['MAYBE','GET','/api/spread',"export function GET(args){return save(...args)}"]
 ])
 assert.deepEqual(links('YES').map(q=>q.action),['read','read','update'])
 assert.deepEqual(links('NO').map(q=>q.action),['create'])
 assert.equal(links('MAYBE').length,4)
 assert.ok(links('MAYBE').every(q=>q.confidence==='candidate'))
 assert.doesNotMatch(JSON.stringify(scan.callGraph),/PRIVATE_LITERAL|"inputs"|"arity"|"guards"/)
})

test('shadowed, reassigned and defaulted parameters cannot disprove a possible branch',t=>{
 for(const source of [
  'export function save(arg,key?:string){return db.$transaction(async key=>{if(key)tx.item.update({})})}',
  'export function save(arg,key?:string){key=read();if(key)db.item.update({})}',
  'export function save(arg,key=read()){if(key)db.item.update({})}'
 ]){
  const {links}=repository(t,source,[['OP','GET','/api/items','export function GET(){return save({})}']])
  assert.deepEqual(links('OP').map(q=>[q.action,q.confidence]),[['update','candidate']])
 }
})

test('a concise arrow keeps member and operator continuations but releases the next statement to its caller',()=>{
 for(const next of ['try {return commit()}catch(e){throw e}','for(;;){return commit()}',
  'while(active){return commit()}','switch(state){default:return commit()}','await commit()']){
  const source=[
   'function value(){}','function starter(){}','function end(){}',
   'export async function work(){',
   ' const commit=()=> starter()',
   '  .',
   '  return(value())',
   '  ||',
   '  end()',
   ' '+next,
   '}'
  ].join('\n')
  const {functions}=scriptFacts('src/work.ts',source,{resolve:()=>({status:'unsupported'})})
  assert.deepEqual(functions.get('commit').calls.map(x=>x.symbol),['starter','value','end'],next)
  assert.deepEqual(functions.get('work').calls.map(x=>x.symbol),['commit'],next)
 }
})

test('local binding uses virtual language names without exposing protected source content or relaxing path policy',()=>{
 for(const path of ['lib/token.ts','auth/password.tsx','src/access-token.mts','src/password-reset.js']){
  const typed=path.endsWith('.js')?'key':'key?:string'
  const source='export function save('+typed+'){if(key){db.item.update({data:{note:"PRIVATE_VALUE"}})}}'
  assert.equal(discoveryPath(path),true)
  assert.equal(sourceAllowed(path,'checkpoint'),false)
  assert.equal(sourceAllowed(path,'public'),false)
  const {functions}=scriptFacts(path,source,{resolve:()=>{throw Error('Unexpected module resolution')}})
  const fn=functions.get('save')
  assert.ok(!fn.incomplete,path)
  assert.deepEqual(fn.data[0].guards,[{owner:'save',index:0,invert:false}])
  assert.doesNotMatch(JSON.stringify(fn),/PRIVATE_VALUE|export function|module\.[cm]?[jt]sx?/)
 }
})
