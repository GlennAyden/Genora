import {test} from 'node:test'
import assert from 'node:assert/strict'
import {semantics,compare,docReview,health} from './health.mjs'
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
test('doctor compares public fields and distinguishes a stale document candidate',()=>{
 assert.deepEqual(docReview({},{changed:[]}),[])
 const snapshot=(path,roles)=>semantics(new Map([['A',{type:'endpoints',item:{path,roleIds:roles,secret:'private'}}]]))
 const a=snapshot('/v1',['A','B']),b=snapshot('/v2',['B','A'])
 assert.deepEqual(compare(a,b).map(x=>x.field),['path'])
 assert.deepEqual(compare(undefined,b),[])
 assert.ok(!JSON.stringify(a).includes('private'))
 const root=mkdtempSync(join(tmpdir(),'doctor-'))
 try{
  writeFileSync(join(root,'doc.md'),'[x](missing.md) [y](doc.md)')
  const rows=docReview({root,docs:[{id:'D',path:'doc.md'}],links:[{from:'A',to:'D',field:'docId'}]},{changed:['A']})
  assert.equal(rows.length,2)
  assert.ok(rows.every(r=>r.level==='review'))
 }finally{rmSync(root,{recursive:true})}
})
test('health separates planned cases without mandatory types from missing architecture inspection',()=>{
 const content={
  architecture:{importsChecked:0,skipped:[],issues:[],nonRelative:0},
  testing:{caseInfo:{'TC-A':{}},matrix:[]},registry:{delta:{changed:[]},issues:[],entries:[]},
  warnings:[],findings:[],features:[],staleEvidence:[],memory:{conflicts:[]},technical:[]
 }
 const group=name=>health({screens:[],content},{}).groups.find(g=>g.name===name)
 assert.match(group('Testing').scope,/Mapped tests · 1/)
 assert.equal(group('Testing').items[0].message,'No required test types specified')
 assert.equal(group('Architecture').items[0].level,'unknown')
 content.architecture.importsChecked=1
 assert.deepEqual(group('Architecture').items,[])
})
