import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,mkdirSync,rmSync,existsSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {resolvePackage} from './package-alias.mjs'
import {project} from './project.mjs'
import {inventory} from './inventory.mjs'
import {derive} from './derive.mjs'
import {inspectDelta} from './content-index.mjs'
import {projectSummary} from './project-summary.mjs'

test('folder aliases preserve exact IDs and leading zeros',()=>{
 const ids=['CHG-0021-preview','CHG-002-native-access','CHG-002-native-access','CHANGE']
 assert.equal(resolvePackage(ids,'chg-002'),'CHG-002-native-access')
 assert.equal(resolvePackage(new Set(ids),'CHG-002-NATIVE-access'),'CHG-002-native-access')
 assert.equal(resolvePackage([...ids,'chg-002'],'CHG-002'),'chg-002')
 assert.equal(resolvePackage(ids,'change'),'CHANGE')
 for(const absent of ['','CHG-2','CHG-00','CHG-002-native','CHG','CHG-002.1',undefined])
  assert.equal(resolvePackage(ids,absent),null)
 const overlap=[...ids,'CHG-002-other','chg-002-NATIVE-access']
 assert.equal(resolvePackage(overlap,'CHG-002-native-access'),'CHG-002-native-access')
 assert.throws(()=>resolvePackage(overlap,'chg-002-native-access'),/ID ambigu/)
 assert.throws(()=>resolvePackage(overlap,'CHG-002'),/ID ambigu.*CHG-002-other/)
})

test('resume and packages use the same unambiguous folder ID and leave old projects alone',t=>{
 const parent=mkdtempSync(join(tmpdir(),'genora-package-'))
 t.after(()=>rmSync(parent,{recursive:true,force:true}))
 const root=join(parent,'.room')
 function add(name){
  const dir=join(root,'changes',name)
  mkdirSync(dir,{recursive:true})
  writeFileSync(join(dir,'02-plan.md'),'# Plan\n## Criteria\nCheck the device.')
 }
 add('CHG-002-native-access')
 writeFileSync(join(root,'INDEX.md'),'# Example')
 function read(mode,id){
  const input=project(root),m=input.render(),inv=inventory(input,m)
  const {changes,delta}=inspectDelta(root,inv)
  derive(m,inv,changes)
  return projectSummary(input,m,inv,mode,id,delta)
 }
 assert.equal(read('resume','chg-002').id,'CHG-002-native-access')
 assert.equal(read('packages','CHG-002').items[0].id,'CHG-002-native-access')
 add('CHG-002-second')
 assert.throws(()=>read('packages','chg-002'),/ID ambigu/)
 assert.throws(()=>read('resume','chg-002'),/ID ambigu/)
 writeFileSync(join(root,'delivery.md'),'# Delivery\n~~~genora-data\n{"tasks":[{"id":"CHG-002","name":"Legacy task","status":"To do"}]}\n~~~')
 assert.equal(read('resume','CHG-002').task.id,'CHG-002')
 assert.equal(existsSync(join(root,'.genora')),false)
})
