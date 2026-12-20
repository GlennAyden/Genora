import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,rmSync,writeFileSync,existsSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,dirname} from 'node:path'
import {project,fence} from './project.mjs'
import {inventory} from './inventory.mjs'
import {derive} from './derive.mjs'
import {reviewDocuments} from './project-summary.mjs'
import {projectDocuments} from './project-documents.mjs'
import {briefs} from './adaptive-documents.mjs'
import MarkdownIt from 'markdown-it'
import {documentSections} from './document-pages.mjs'
import {changeCompliance} from './workflow-change.mjs'

const changeId='CHG-001-login'
const plan='# Work plan\n\n~~~mermaid\nflowchart TD\n A[TASK-001] --> B[TASK-002]\n~~~\n\n## Tasks\n\n- TASK-001 Add form.\n- TASK-002 Check errors.\n'
const current={
 '01-proposal.md':'# Proposal\n\nFEAT-001 requires input validation for SCR-001.',
 '02-plan.md':plan,
 '03-review.md':'# Review\n\nValidation covered invalid inputs.'
}
const state=(result,code)=>result.checks.find(c=>c.code===code)?.status
function fixture(t,files=current){
 const dir=mkdtempSync(join(tmpdir(),'genora-compliance-')),room=join(dir,'.room')
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const put=(path,body)=>{
  const file=join(room,path)
  mkdirSync(dirname(file),{recursive:true})
  writeFileSync(file,body)
 }
 put('INDEX.md',fence('data',{id:'PRJ-001',schemaVersion:1,capabilities:['web']}))
 put('product.md',fence('data',{features:[{id:'FEAT-001',name:'Login'},{id:'FEAT-002',name:'Other'}]}))
 put('experience.md',fence('canvas',[{id:'SCR-001',name:'Login',featureIds:['FEAT-001']}]))
 put('delivery.md',fence('data',{tasks:[1,2].map(n=>({id:'TASK-00'+n,name:'Step '+n,status:'Planned',
  featureIds:['FEAT-001'],steps:[{id:'STEP-'+n,name:'Implement',status:'Done'}]}))}))
 for(const [name,body] of Object.entries(files))put('changes/'+changeId+'/'+name,body)
 const input=project(room),m=input.render(),inv=inventory(input,m)
 derive(m,inv)
 const run=(options={changeId})=>changeCompliance(m,inv,options)
 return {m,inv,input,run,room}
}

test('CLI and Studio use matching package aliases, feature ownership and read-only plan evidence',t=>{
 const {m,inv,input,run,room}=fixture(t)
 const cli=run({changeId:'CHG-001'})
 assert.ok(cli.aliases.includes('CHG-001'))
 assert.deepEqual(run({changeId:'chg-001-login'}),cli)
 assert.deepEqual(cli.featureIds,['FEAT-001'])
 assert.deepEqual(cli.screenIds,['SCR-001'])
 assert.deepEqual(cli.taskIds,['TASK-001','TASK-002'])
 assert.equal(cli.scale,'substantial')
 for(const code of ['change-package','plan-flow','plan-mapping','step-completion'])assert.equal(state(cli,code),'ready',code)
 assert.equal(state(cli,'task-completion'),'blocked')
 assert.deepEqual(run({featureIds:['FEAT-001']}),cli)
 const {documents}=reviewDocuments(input,m,inv)
 projectDocuments(m,documents,input.root,{inv})
 const before=JSON.stringify(m.content.changePages)
 assert.deepEqual(run(),cli)
 assert.equal(JSON.stringify(m.content.changePages),before)
 assert.equal(existsSync(join(room,'.genora')),false)
 assert.equal(state(run({changeId,featureIds:['FEAT-002']}),'change-scope'),'blocked')
})
test('late, non-flow or empty diagrams and mismatched task order are never approved',t=>{
 for(const body of [
  plan.replace('~~~mermaid','Implementation first.\n\n~~~mermaid'),
  plan.replace('flowchart TD','sequenceDiagram'),plan.replace(' A[TASK-001] --> B[TASK-002]',' %% TASK-001 --> TASK-002')
 ]){
  const {run}=fixture(t,{...current,'02-plan.md':body})
  assert.equal(state(run(),'plan-flow'),'blocked')
 }
 const {run}=fixture(t,{...current,'02-plan.md':plan.replace('A[TASK-001] --> B[TASK-002]','A[TASK-002] --> B[TASK-001]')})
 assert.equal(state(run(),'plan-mapping'),'review')
})
test('the actual task and every available step matter, including older plain step labels',t=>{
 const {m,run}=fixture(t)
 for(const task of m.tasks)task.status='Done'
 assert.equal(state(run(),'task-completion'),'ready')
 m.tasks[0].steps[0].status='In progress'
 assert.equal(state(run(),'step-completion'),'blocked')
 m.tasks[0].steps=['Retained historical label']
 assert.equal(state(run(),'step-completion'),'unknown')
 assert.deepEqual(m.tasks[0].steps,['Retained historical label'])
 m.tasks[0].steps=[{name:'Done',status:'Done',id:'A'},{name:'Duplicate',status:'Done',id:'A'}]
 assert.equal(state(run(),'step-completion'),'unknown')
})
test('legacy seven-document packages retain their slots while incomplete current packages remain visible',t=>{
 const {run}=fixture(t,Object.fromEntries(briefs.map(name=>[name,'# Change\n\nFEAT-001 implements input validation.'])))
 assert.equal(state(run(),'change-package'),'ready')
 assert.equal(state(run(),'plan-flow'),'not applicable')
 const partial=fixture(t,{'01-proposal.md':current['01-proposal.md'],'02-plan.md':plan})
 assert.equal(state(partial.run(),'change-package'),'blocked')
 const empty=fixture(t,{...current,'03-review.md':'# Review\n\nTODO'})
 assert.equal(state(empty.run(),'change-package'),'blocked')
})
test('small changes allow no extra note or one note, but explicit unknown IDs and absent substantial plans never pass',t=>{
 const {run}=fixture(t,{})
 assert.equal(state(run({scale:'small',featureIds:['FEAT-001']}),'change-package'),'ready')
 assert.equal(state(run({scale:'small',changeId:'CHG-404'}),'change-scope'),'blocked')
 assert.equal(state(run({scale:'substantial',featureIds:['FEAT-002']}),'change-package'),'blocked')
 const note=fixture(t,{'fix.md':'# Fix\n\nSkala: Kecil\n\nFEAT-001 now records invalid inputs.'})
 assert.equal(state(note.run(),'change-package'),'ready')
 assert.equal(note.run().scale,'small')
})

test('a live proposal can stay incomplete during discussion, never ready for delivery',t=>{
 for(const stage of ['Draft','In discussion','Agreed','In development']){
  const {run}=fixture(t,{'01-proposal.md':'# Change\n\nStatus: '+stage+'\n\nFEAT-001 Provide input.'})
  const out=run({changeId,scale:'substantial'})
  assert.equal(state(out,'change-package'),stage==='In development'?'blocked':'review',stage)
  assert.notEqual(state(out,'plan-flow'),'ready')
 }
})

test('35-05 metadata in a Mermaid fence preserves plan flow and diagram numbering',t=>{
 const text=plan.replace('~~~mermaid','~~~mermaid title=UI')
 const {run}=fixture(t,{...current,'02-plan.md':text})
 assert.equal(state(run(),'plan-flow'),'ready')
 const tokens=new MarkdownIt().parse(text+'\n\n~~~mermaid\nflowchart TD\n A --> B\n~~~',{})
 const sections=documentSections({tokens,headings:new Map()},true)
 assert.deepEqual(sections.flatMap(p=>p.blocks.filter(b=>b.type==='diagram').map(b=>b.number)),[1,2])
})

test('35-05 an ownerless small change only inherits tasks without conflicting owners',t=>{
 const {run,m}=fixture(t,{'fix.md':'# Fix\n\nSkala: Kecil\n\nFEAT-001 handles errors.'})
 m.tasks[1].changeId='CHG-002'
 assert.deepEqual(run().taskIds,['TASK-001'])
})

test('35-23 an empty or late attributed Mermaid block cannot satisfy the opening flow',t=>{
 for(const opening of ['~~~mermaid title=UI\n~~~\n\n','Summary first.\n\n','~~~mermaid-other\nflowchart TB\n A --> B\n~~~\n']){
  const text=opening+plan.replace('~~~mermaid','~~~mermaid title=UI')
  assert.equal(state(fixture(t,{...current,'02-plan.md':text}).run(),'plan-flow'),'blocked')
 }
})

test('35-23 label arrows and an unfinished node do not establish a plan flow',t=>{
 for(const row of [' A["TASK-001 --> TASK-002"]',' A[TASK-001 --> TASK-002]',' A --> B[']){
  const text=plan.replace(' A[TASK-001] --> B[TASK-002]',row)
  assert.equal(state(fixture(t,{...current,'02-plan.md':text}).run(),'plan-flow'),'blocked')
 }
})
