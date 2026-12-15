import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,writeFileSync,rmSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {execFileSync,spawnSync} from 'node:child_process'
import {fence} from './project.mjs'
import {persist} from './content-index.mjs'
import {documentId} from './document-sources.mjs'
import {projectCommand,loadProject} from './project-workflow.mjs'
import {workflowCompliance} from './workflow-compliance.mjs'

function fixture(t,fresh=false){
 const dir=mkdtempSync(join(tmpdir(),'genora-process-')),room=join(dir,'.room')
 t.after(()=>rmSync(dir,{recursive:true,force:true,maxRetries:3}))
 if(fresh){
  const activated=projectCommand(['start',dir,'--capabilities','api','--name','Batch lab'])
  assert.equal(activated.created,true)
  assert.equal(activated.instructions.status,'created')
 }else mkdirSync(room)
 const doc=(name,data)=>writeFileSync(join(room,name+'.md'),fence('data',data))
 const env=Object.fromEntries(Object.entries(process.env).filter(([name])=>!/^GIT_/i.test(name)))
 const git=(...args)=>execFileSync('git',['-c','user.name=Lab','-c','user.email=lab@example.invalid','-c','commit.gpgsign=false','-c','core.hooksPath=.no-hooks',...args],{env,cwd:dir,windowsHide:true})
 git('init','--template=','-q')
 if(!fresh)doc('INDEX',{id:'P',schemaVersion:1,capabilities:['api']})
 const product={features:[{id:'F',name:'Import',docId:documentId('product.md','')}],
  requirements:[{id:'REQ',text:'Accept valid records',featureId:'F'}],
  criteria:[{id:'AC',text:'Invalid rows rejected',requirementId:'REQ'}]}
 doc('product',product)
 const task={id:'T',name:'Check rows',featureIds:['F'],status:'Done',steps:[{id:'STEP',name:'Add rule',status:'Done'}]}
 doc('delivery',{tasks:[{...task,status:'Planned'}]})
 const validation={testing:{revision:'r2'},cases:[{id:'TC',name:'Input validation',targetId:'F',criterionIds:['AC'],kind:'unit',expected:'Invalid record rejected',environments:['local']}]}
 doc('validation',validation)
 const at='2026-01-02T02:01:00Z',revision='r2',environment='local'
 const stamps=loadProject(room).inv.fingerprints
 task.evidenceIds=['EV-T']
 doc('delivery',{tasks:[task]})
 validation.evidence=[{id:'E',targetId:'F',kind:'unit',ref:'proof.txt',at,revision,environment,fingerprint:stamps.F},
  {id:'EV-T',targetId:'T',kind:'unit',ref:'proof.txt',at,revision,environment,fingerprint:stamps.T}]
 writeFileSync(join(room,'proof.txt'),'Test simulation only')
 validation.runs=[{id:'R',caseId:'TC',result:'passed',evidenceIds:['E'],at,revision,environment}]
 validation.testing.batches=[{id:'B',revision,taskIds:['T'],completedAt:'2026-01-02T02:00:00Z',runIds:['R']}]
 doc('validation',validation)
 git('add','--','.room')
 git('commit','-qm','setup')
 const {m,inv}=loadProject(room)
 persist(room,inv,m.id)
 const check=(...args)=>projectCommand(['check',dir,'--feature','F',...args])
 const cli=(...args)=>spawnSync(process.execPath,['tools.mjs','project','check',dir,'--feature','F',...args],{cwd:import.meta.dirname,encoding:'utf8',windowsHide:true,timeout:30000})
 return {room,doc,task,validation,product,cli,check}
}
test('a small, recorded nonvisual change can finish without a design or an additional change package',t=>{
 const {check,room,cli}=fixture(t)
 const file=join(room,'.genora/revisions.json'),before=readFileSync(file)
 const report=check('--scale','small')
 assert.equal(report.quality.status,'ready',JSON.stringify(report.quality.issues))
 assert.equal(report.workflow.status,'ready',JSON.stringify(report.workflow.checks))
 assert.equal(report.workflow.checks.find(c=>c.code==='validation-batch').status,'ready')
 assert.equal(report.workflow.checks.find(c=>c.code==='visual-approval').status,'not applicable')
 assert.equal(cli('--workflow','--scale','small').status,0)
 assert.deepEqual(readFileSync(file),before)
})
test('strict workflow requires the selected change and all work to finish while the old documentation exit policy remains available',t=>{
 const {check,cli,doc,task,validation}=fixture(t)
 const absent=check('--change','CHG-missing','--scale','substantial')
 assert.equal(absent.workflow.status,'blocked')
 assert.equal(absent.strictWorkflow,true)
 assert.throws(()=>check('--scale','unchecked'),/scale/)
 doc('delivery',{tasks:[{...task,status:'In progress'}]})
 validation.testing.batches=[]
 doc('validation',validation)
 const draft=check('--scale','small')
 assert.notEqual(draft.workflow.status,'ready')
 assert.ok(draft.workflow.outstanding.includes('validation-batch'))
 assert.equal(cli().status,0)
 const strict=cli('--workflow','--scale','small')
 assert.equal(strict.status,1,strict.stderr)
 assert.equal(JSON.parse(strict.stdout).workflow.status,draft.workflow.status)
})
test('scope gaps, missing criteria, defects and stale evidence remain visible at completion',t=>{
 const {check,doc,product,validation}=fixture(t)
 doc('product',{...product,requirements:[...product.requirements,{id:'REQ2',featureId:'F',text:'Record invalid inputs'}]})
 validation.testing.revision='r3'
 doc('validation',validation)
 const draft=check('--task','fix bug','--scale','small')
 for(const code of ['acceptance-criteria','validation-batch','test-evidence','permanent-regression'])
  assert.ok(draft.workflow.outstanding.includes(code),JSON.stringify(draft.workflow))
 assert.equal(workflowCompliance({},{}).status,'unknown')
})

test('project start and an evidence-backed change can be resumed from a clean, modern room',t=>{
 const {room,check,cli}=fixture(t,true)
 const report=check('--scale','small')
 assert.equal(report.project.kind,'genora')
 assert.equal(report.workflow.status,'ready',JSON.stringify(report.workflow.checks))
 const oldVersion=readFileSync(join(room,'INDEX.md'),'utf8')
 assert.match(oldVersion,/"architectureVersion": 1/)
 const resumed=cli('--workflow','--scale','small')
 assert.equal(resumed.status,0,resumed.stderr)
 assert.equal(JSON.parse(resumed.stdout).revision,report.revision)
 assert.equal(readFileSync(join(room,'INDEX.md'),'utf8'),oldVersion)
})
