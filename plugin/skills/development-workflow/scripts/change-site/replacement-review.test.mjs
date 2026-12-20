import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync,linkSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {observeDocuments,baseline} from './documentation-state.mjs'
import {replacementReview} from './replacement-review.mjs'

function fixture(t){
 const base=mkdtempSync(join(tmpdir(),'genora-replacement-')),root=join(base,'.room')
 t.after(()=>rmSync(base,{recursive:true,force:true}))
 mkdirSync(root)
 mkdirSync(join(base,'src'))
 const put=(path,body)=>writeFileSync(join(base,path),body)
 put('src/new.js','export function save(){}')
 const inv={root,nodes:new Map(),entries:[{type:'code',source:'src/new.js'}]}
 const replacement={from:'src/old.js',to:'src/new.js#save',disposition:'remove',caseIds:['CASE1']}
 const m={tasks:[{id:'T1',featureIds:['F1'],replacements:[replacement]}]}
 const check=(opts)=>replacementReview(m,inv,opts).items[0]
 return {m,inv,base,put,replacement,check}
}

test('missing replacement blocks retirement and obsolete implementations are reported, never deleted',t=>{
 const {replacement,check,put,base}=fixture(t)
 assert.equal(check().status,'ready')
 replacement.to='src/new.js#missing'
 assert.equal(check().status,'blocked')
 replacement.to='src/new.js#save'
 put('src/old.js','export function save(){}')
 assert.equal(check().status,'blocked')
 assert.equal(readFileSync(join(base,'src/old.js'),'utf8'),'export function save(){}')
 replacement.disposition='retain'
 assert.equal(check().status,'review')
 replacement.reason='Support the previous client until its scheduled migration.'
 assert.equal(check().status,'ready')
})
test('active consumers reveal stale imports even after removal, including extensionless paths',t=>{
 const {inv,check,put}=fixture(t)
 inv.entries.push({type:'code',source:'src/consumer.ts'})
 put('src/consumer.ts',"import {save} from './old'; save()")
 assert.deepEqual(check().references,['src/consumer.ts'])
 assert.equal(check().status,'review')
 put('src/consumer.ts',"// import {save} from './old'\nimport {save} from './new'; save()")
 assert.equal(check().status,'ready')
})
test('single-file replacement respects symbol boundaries and explicit task scope',t=>{
 const {m,replacement,check,put}=fixture(t)
 replacement.from='src/new.js#oldSave'
 put('src/new.js','function save(){}; function oldSave(){}')
 assert.equal(check().status,'review')
 put('src/new.js','function save(){}; function oldSaveHelper(){}')
 assert.equal(check({taskIds:['T1']}).status,'ready')
 assert.equal(check({taskIds:['T2']}),undefined)
 assert.equal(check({featureIds:['F2']}),undefined)
 m.tasks.push({id:'T2',replacements:['legacy']})
 assert.equal(check({taskIds:['T2']}),undefined)
})
test('linked, protected, oversized and escaping sources are never treated as absent or copied into results',t=>{
 const {m,inv,base,put,replacement,check}=fixture(t)
 put('src/secrets.js','NEVER_INCLUDE_THIS')
 linkSync(join(base,'src/secrets.js'),join(base,'src/link.js'))
 put('src/huge.js',' '.repeat(512*1024+1))
 for(const path of ['src/link.js','src/huge.js','../escape.js','src/secrets.js']){
  replacement.from=path
  assert.equal(check().status,'review')
  assert.doesNotMatch(JSON.stringify(replacementReview(m,inv)),/NEVER_INCLUDE_THIS|escape\.js|secrets\.js/)
 }
})
test('an unmapped former source is only a candidate, and a legacy project needs no replacement records',t=>{
 const {m,inv,base,put,check}=fixture(t)
 m.tasks=[]
 assert.deepEqual(replacementReview(m,inv),{items:[],limits:[]})
 observeDocuments(m,inv,new Map(),[])
 baseline(inv,{documentation:{code:{'src/old.js':'x'.repeat(64)}}})
 put('src/old.js','export function oldSave(){}')
 assert.equal(check().candidate,true)
 assert.equal(check().status,'review')
 assert.equal(readFileSync(join(base,'src/old.js'),'utf8'),'export function oldSave(){}')
})

test('declaration intent survives unsupported disposition, missing fields, or invalid case IDs',t=>{
 const {m,check,replacement}=fixture(t)
 const source={...replacement}
 for(const patch of [{disposition:'removed'},{disposition:undefined},{caseIds:[]},{caseIds:[42]},{caseIds:['CASE1','CASE1']},
  {caseIds:['CASE1','invalid/path']},{to:''},{from:undefined},{disposition:'retain',reason:'TBD'}]){
  m.tasks[0].replacements=[{...source,...patch}]
  assert.equal(check().status,'review',JSON.stringify(patch))
 }
 m.tasks[0].replacements=source
 assert.match(check().reason,/list/)
 m.tasks[0].replacements=[{...source,disposition:'DO_NOT_EXPORT',reason:'NEVER_EXPORT'}]
 assert.doesNotMatch(JSON.stringify(check()),/DO_NOT_EXPORT|NEVER_EXPORT/)
})

test('legacy annotations do not become file declarations or mask a malformed source transition',t=>{
 const {m,check,replacement}=fixture(t)
 for(const legacy of [null,'legacy',42,{notes:'old'},[{from:'before',to:'after'},'old',null]]){
  m.tasks[0].replacements=legacy
  assert.equal(check(),undefined)
 }
 m.tasks[0].replacements=['old',{...replacement,disposition:'removed'}]
 assert.equal(check().status,'review')
})

test('a same-file transition needs two different symbols, even across path spellings',t=>{
 const {m,check,replacement}=fixture(t)
 for(const [from,to] of [['src/new.js','src/new.js'],['src\\new.js#save','./src/new.js#save'],
  ['src/new.js#save','src/new.js'],['src/new.js','src/new.js#save']]){
  m.tasks[0].replacements=[{...replacement,from,to}]
  assert.match(check().reason,/distinct symbols/)
 }
 m.tasks[0].replacements=[{...replacement,from:'src\\new.js#oldSave',to:'./src/new.js#save'}]
 assert.equal(check().status,'ready')
})

test('35-05 references and property keys cannot prove a named implementation',t=>{
 const {inv,put,check}=fixture(t)
 for(const code of ['function other(){save()}','const other={save:123}']){
  put('src/new.js',code)
  assert.equal(check().status,'review')
 }
 put('src/new.js',"export {implementation as save} from './next'")
 assert.equal(check().status,'review')
 put('src/next.js','export function implementation(){}')
 inv.entries.push({type:'code',source:'src/next.js'})
 assert.equal(check().status,'ready')
})
test('35-05 consumers using emitted extensions reference the original TypeScript path',t=>{
 const {inv,replacement,put,check}=fixture(t)
 replacement.from='src/old.ts'
 inv.entries.push({type:'code',source:'src/consumer.ts'})
 put('src/consumer.ts',"import {save} from './old.js'")
 assert.equal(check().status,'review')
 assert.deepEqual(check().references,['src/consumer.ts'])
})
test('35-05 the size limit preserves omitted record counts for each task',t=>{
 const {m,inv,replacement}=fixture(t)
 m.tasks[0].replacements=Array.from({length:65},(_,i)=>({...replacement,from:'src/old'+i+'.ts'}))
 const {items,omitted}=replacementReview(m,inv)
 assert.equal(items.length,64)
 assert.deepEqual(omitted,{T1:1})
})

test('35-05 an imported type is not a declaration in the replacement module',t=>{
 const {put,check,replacement}=fixture(t)
 replacement.to='src/new.ts#save'
 for(const code of ["import type save from './other'","import { type save } from './other'"]){
  put('src/new.ts',code)
  assert.equal(check().status,'review')
 }
 put('src/new.ts','export type save<T> = T')
 assert.equal(check().status,'ready')
})

test('35-05 a wildcard export through a missing module remains a consumer of the old file',t=>{
 const {inv,check,replacement,put}=fixture(t)
 replacement.from='src/old.ts#save'
 inv.entries.push({type:'code',source:'src/consumer.ts'})
 put('src/consumer.ts',"export * from './old.js'")
 assert.equal(check().status,'review')
 put('src/old.js','export function save(){}')
 assert.equal(check().status,'ready')
})

test('35-18 a named replacement must be accessible to its consumer',t=>{
 const {put,check,inv}=fixture(t)
 for(const body of [
  'function save(){};export const other=1',
  'export function use(){ function save(){}; save() }',
  'export const other=1; /* export function save(){} */',
  'export { save } from "./not-mapped"'
 ]){
  put('src/new.js',body)
  assert.notEqual(check().status,'ready')
 }
 put('src/new.js','function save(){};export {save}')
 inv.entries.push({type:'code',source:'src/consumer.ts'})
 for(const alias of ['@/old','./old.js?raw']){
  put('src/consumer.ts',"import {save} from '"+alias+"'")
  assert.equal(check().status,'review')
 }
 put('src/consumer.ts',"import {save} from './new.js'; save()")
 assert.equal(check().status,'ready')
})

import {pathToFileURL} from 'node:url'
test('35-18 a real isolated consumer calls the declared replacement via a re-export',async t=>{
 const {base,put,check,inv,replacement}=fixture(t)
 replacement.to='src/current.mjs#save'
 put('src/impl.mjs','export function persist(value){return {stored:value}}')
 put('src/current.mjs',"export {persist as save} from './impl.mjs'")
 put('src/client.mjs',"import {save} from './current.mjs';export const run=x=>save(x)")
 for(const source of ['src/impl.mjs','src/current.mjs','src/client.mjs'])inv.entries.push({type:'code',source})
 assert.equal(check().status,'ready')
 // Exercise only this test's own disposable fixture, outside the static inspector.
 const client=await import(pathToFileURL(join(base,'src/client.mjs')).href)
 assert.deepEqual(client.run(8),{stored:8})
})

test('35-18 same-file replacement referenced externally must export the new symbol',t=>{
 const {put,check,inv,replacement}=fixture(t)
 replacement.from='src/new.js#oldSave'
 inv.entries.push({type:'code',source:'src/app.js'})
 put('src/app.js',"import {save} from './new.js'; save()")
 put('src/new.js','function save(){}; export const other=1')
 assert.equal(check().status,'review')
 put('src/new.js','export function save(){}')
 assert.equal(check().status,'ready')
})
test('35-18 an old wildcard re-export still needs review when its module survives',t=>{
 const {put,check,inv,replacement}=fixture(t)
 replacement.from='src/old.ts#save'
 for(const source of ['src/barrel.ts','src/app.ts'])inv.entries.push({type:'code',source})
 put('src/old.ts','export const other=1')
 put('src/barrel.ts',"export * from './old'")
 put('src/app.ts',"import {save} from './barrel';save()")
 assert.equal(check().status,'review')
 assert.deepEqual(check().references,['src/barrel.ts'])
})

import {execFileSync} from 'node:child_process'
test('35-20 a retained bridge supports old and new consumers and can be restored in isolation',t=>{
 const {put,check,inv,replacement,base}=fixture(t)
 replacement.to='src/main.mjs#save'
 replacement.from='src/compat.mjs#legacy'
 replacement.disposition='retain'
 replacement.reason='Existing clients import legacy until transition.'
 const bridge="export {save as legacy} from './main.mjs'"
 put('src/main.mjs','export const save=n=>n+1')
 put('src/compat.mjs',bridge)
 put('src/previous.mjs',"import {legacy} from './compat.mjs';console.log(legacy(1))")
 put('src/next.mjs',"import {save} from './main.mjs';console.log(save(1))")
 for(const source of ['src/main.mjs','src/compat.mjs','src/previous.mjs','src/next.mjs'])inv.entries.push({type:'code',source})
 const run=name=>execFileSync(process.execPath,[join(base,'src',name+'.mjs')],{encoding:'utf8',stdio:'pipe'}).trim()
 assert.equal(check().status,'ready')
 assert.equal(run('previous'),'2')
 assert.equal(run('next'),'2')
 put('src/compat.mjs','export const other=1')
 assert.equal(check().status,'blocked')
 assert.throws(()=>run('previous'),/does not provide an export named 'legacy'/)
 assert.equal(run('next'),'2')
 put('src/compat.mjs',bridge)
 assert.equal(check().status,'ready')
 assert.equal(run('previous'),'2')
 const client=readFileSync(join(base,'src','previous.mjs'),'utf8')
 const bridgePath=join(base,'src','compat.mjs')
 replacement.disposition='remove'
 replacement.reason='Test cutover for legacy clients.'
 assert.notEqual(check().status,'ready')
 put('src/previous.mjs',"import {save} from './main.mjs';console.log(save(1))")
 assert.equal(run('previous'),'2')
 assert.equal(run('next'),'2')
 inv.entries=inv.entries.filter(x=>x.source!=='src/compat.mjs')
 rmSync(bridgePath)
 assert.equal(check().status,'ready')
 assert.equal(run('previous'),'2')
 assert.equal(run('next'),'2')
 // Restore the provider before redirecting any consumer back to it.
 put('src/compat.mjs',bridge)
 inv.entries.push({type:'code',source:'src/compat.mjs'})
 put('src/previous.mjs',client)
 replacement.disposition='retain'
 replacement.reason='Support the restored previous client.'
 assert.equal(check().status,'ready')
 assert.equal(run('previous'),'2')
 assert.equal(run('next'),'2')
 assert.equal(readFileSync(bridgePath,'utf8'),bridge)
})
