import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,writeFileSync,readFileSync,mkdirSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {spawnSync} from 'node:child_process'
import {platformMatrix} from './platform-matrix.mjs'

test('one platform can never prove another, or convert a contract into a native run',()=>{
 const targets=['web','ios','android','windows','linux','macos','cli','embedded'].map(platform=>({id:platform,name:platform,platform}))
 const m={targets,content:{environmentResults:[
  {caseId:'C',runId:'W',platformId:'web',device:'Mobile',result:'passed'},
  {caseId:'C',runId:'I',platformId:'ios',device:'Phone',result:'passed'},
  {caseId:'C',runId:'A',platformId:'android',device:'Phone',result:'failed'}],
  technical:[{point:32,items:[{id:'W',level:'verified'},{id:'I',level:'unknown'},{id:'A',level:'issue'}]}]},
  implementations:targets.map(t=>({platformId:t.id,featureId:'F',lifecycle:'resume'})),
  endpoints:[{kind:'job'},{kind:'api'}]}
 const result=platformMatrix(m)
 assert.equal(result.targets[0].state,'Evidence verified')
 assert.equal(result.targets[1].state,'Needs verification')
 assert.equal(result.targets[2].state,'Blocked')
 assert.equal(result.targets[3].state,'Not assessed')
 assert.equal(result.unresolved.length,7)
 assert.deepEqual(result.backend.byKind,{job:1,api:1})
 assert.equal(result.targets[0].tests[0].device,'Mobile')
})
test('matrix through a clean CLI process accepts a legacy backend without adding a UI or writing files',t=>{
 const root=mkdtempSync(join(tmpdir(),'genora-matrix-'))
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 const file=join(root,'studio.json')
 const text=JSON.stringify({title:'Previous',screens:[],tasks:[]})
 writeFileSync(file,text)
 const invoke=(...args)=>spawnSync(process.execPath,[join(import.meta.dirname,'tools.mjs'),'project',...args],{cwd:root,windowsHide:true,encoding:'utf8'})
 const output=invoke('matrix',root)
 assert.equal(output.status,0,output.stderr)
 assert.equal(JSON.parse(output.stdout).mode,'legacy')
 assert.equal(readFileSync(file,'utf8'),text)
 assert.notEqual(invoke('matrix',root,'--apply').status,0)
 mkdirSync(join(root,'.room'))
 assert.notEqual(invoke('matrix',root).status,0)
})
