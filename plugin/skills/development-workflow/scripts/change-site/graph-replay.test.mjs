import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync,mkdtempSync,rmSync,realpathSync,renameSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {scanProject} from './scan-project.mjs'
import {scanSession} from './scan-incremental.mjs'
import {graphSession} from './graph-session.mjs'
import {codeIndex} from './code-index.mjs'

function fixture(t){
 const dir=realpathSync(mkdtempSync(join(tmpdir(),'genora-replay-')))
 t.after(()=>rmSync(dir,{recursive:true,force:true,maxRetries:5}))
 const home=join(dir,'home')
 mkdirSync(home,{mode:0o700})
 function repo(name){
  const root=join(dir,name,'same')
  mkdirSync(root,{recursive:true})
  const put=(file,s)=>writeFileSync(join(root,file),s)
  put('a.ts',"import {loan} from './b';export function run(){return loan()}")
  put('b.ts','export function loan(){return 1}')
  put('other.ts','class A { fee(){return 1} }\nclass B { fee(){return 2} }\nexport function choose(x:A|B){return x.fee()}')
  mkdirSync(join(root,'app'))
  put('app/page.tsx','export default function Home(){return <div/>}')
  const options={products:['all']}
  const open=(extra={})=>graphSession(root,options,undefined,{home,...extra})
  const clean=()=>scanProject(root,options)
  const scan=()=>scanProject(root,{...options,session:scanSession(root,options,{home})})
  const index=report=>codeIndex(report,undefined,undefined,root)
  return {root,put,open,scan,clean,index,options}
 }
 return {home,repo}
}
test('the full persisted graph follows every addition, edit, move, deletion and restoration',t=>{
 const {root,put,open,scan,clean,index}=fixture(t).repo('one')
 const revisions=new Set()
 let reused=0
 function compare(action){
  const graph=open()
  const {incremental,...report}=scan(),fresh=clean()
  if(incremental.metrics.modulesReused)reused++
  assert.deepEqual(report,fresh,action)
  assert.equal(graph.publish(report).state,'stored')
  const persisted=open().load().index
  assert.deepEqual(persisted,index(fresh),action)
  assert.ok(persisted.analysis&&persisted.unresolved.length&&persisted.nodes.length)
  const ids=persisted.unresolved.find(e=>e.reason==='ambiguous receiver'&&e.line===3)?.candidateIds
  assert.deepEqual(ids?.map(id=>persisted.nodes.find(n=>n.id===id&&n.path==='other.ts')?.line).sort(),[1,2])
  revisions.add(persisted.revision)
  t.diagnostic([action,persisted.nodes.length,persisted.edges.length,persisted.unresolved.length].join(' '))
 }
 compare('original')
 put('added.ts','export function loan(){return 2}')
 compare('add twin')
 put('b.ts','export function loan(){return 9}')
 compare('edit')
 renameSync(join(root,'b.ts'),join(root,'moved.ts'))
 compare('move without rebinding')
 rmSync(join(root,'moved.ts'))
 compare('delete target')
 put('b.ts','export function loan(){return 1}')
 compare('restore target')
 assert.equal(revisions.size,5)
 assert.ok(reused>0)
})

import {graphSlot,graphStore} from './graph-store.mjs'
import {graphInputs} from './graph-identity.mjs'
import {cacheStore} from './scan-cache-store.mjs'
test('A → B → A never crosses ownership, profile permission or engine boundaries',t=>{
 const {home,repo}=fixture(t),a=repo('A'),b=repo('B')
 const check=(x,keep,other)=>{
  const report=x.open({readOnly:true}).load()
  assert.equal(report.state,'ready')
  assert.deepEqual(report.index,x.index(x.clean()))
  const labels=report.index.nodes.map(n=>n.label)
  assert.ok(labels.includes(keep)&&!labels.includes(other))
 }
 for(const [x,name] of [[a,'onlyA'],[b,'onlyB']]){
  x.put('tag.ts','export function '+name+'(){return 1}')
  assert.notEqual(x.open().load().state,'ready')
  assert.equal(x.open().publish(x.scan()).state,'stored')
 }
 check(a,'onlyA','onlyB')
 check(b,'onlyB','onlyA')
 assert.notEqual(a.open({home:a.root}).load().state,'ready')
 assert.ok(!a.open({enabled:false}).load().index)
 assert.equal(a.open({readOnly:true}).publish(a.clean()).state,'not stored')
 const identity=graphInputs(a.root,a.options).identity
 const store=graphStore(a.root,a.options,{home})
 assert.equal(store.load({...identity,engine:'e'.repeat(64)}).state,'engine changed')
 assert.equal(store.load({...identity,scope:'d'.repeat(64)}).state,'scope changed')
 check(a,'onlyA','onlyB')
 a.put('tag.ts','export function nextA(){return 1}')
 assert.equal(a.open().load().state,'sources changed')
 assert.equal(a.open().publish(a.scan()).state,'stored')
 check(b,'onlyB','nextA')
 check(a,'nextA','onlyA')
 const raw=x=>cacheStore(x.root,graphSlot(x.options),{home})
 assert.ok(raw(a).save(raw(b).load().value))
 assert.equal(a.open().load().state,'project changed')
})

test('after denied publication, exhausted storage or an incompatible format a new scan restores the canonical graph',t=>{
 const {home,repo}=fixture(t)
 const x=repo('recovery'),raw=cacheStore(x.root,graphSlot(x.options),{home})
 const restore=()=>{
  assert.equal(x.open().publish(x.scan()).state,'stored')
  assert.deepEqual(x.open().load().index,x.index(x.clean()))
 }
 restore()
 for(const [code,step] of [['ENOSPC','written'],['EACCES','publishing']]){
  const prior=raw.load().value.generation
  x.put('tag.ts','export function after'+code+'(){}')
  let fired=false
  const graph=x.open({stage:at=>{
   if(at===step){fired=true;throw Object.assign(Error('simulate '+code),{code})}
  }})
  const {incremental,...report}=x.scan()
  assert.equal(graph.publish(report).state,'not stored')
  assert.ok(fired)
  assert.deepEqual(report,x.clean())
  assert.equal(raw.load().value.generation,prior)
  assert.equal(x.open().load().state,'sources changed')
  restore()
 }
 const {value}=raw.load()
 value.header.schema++
 assert.ok(raw.save(value))
 assert.equal(x.open().load().state,'unsupported version')
 restore()
})
