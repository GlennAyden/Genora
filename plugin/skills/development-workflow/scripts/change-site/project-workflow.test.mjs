import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,writeFileSync,rmSync,mkdirSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {execFileSync} from 'node:child_process'
import {projectCommand,routeTask} from './project-workflow.mjs'
import {bytes} from './goal-fixture.mjs'
import {currentEdits} from './repo-revision.mjs'

function folder(t){
 const root=mkdtempSync(join(tmpdir(),'genora-activation-'))
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 return root
}
test('activation creates portable instructions once, routes read-only work and checks a missing feature',t=>{
 const root=folder(t)
 const first=projectCommand(['start',root,'--name','Demo','--capabilities','web,api'])
 assert.equal(first.project.kind,'genora')
 assert.equal(first.instructions.status,'created')
 const initialized=bytes(root)
 assert.equal(projectCommand(['start',root]).project.kind,'genora')
 assert.deepEqual(bytes(root),initialized)
 const file=join(root,'AGENTS.md'),before=readFileSync(file)
 assert.equal(projectCommand(['guide',root]).instructions.status,'unchanged')
 assert.equal(projectCommand(['route',root,'--task','audit fitur login']).route.workflow,'audit')
 assert.equal(projectCommand(['route',root,'--task','tambahkan dashboard']).route.workflow,'feature')
 assert.equal(routeTask('genora','fix the bug').workflow,'fix')
 assert.equal(routeTask('genora','lanjutkan').workflow,'resume')
 const r=projectCommand(['check',root,'--feature','NOT-FOUND'])
 assert.equal(r.quality.status,'blocked')
 assert.deepEqual(readFileSync(file),before)
 assert.equal(existsSync(join(root,'.room/.genora')),false)
})
test('existing repositories get a preview without creating instructions or a project',t=>{
 const root=folder(t)
 mkdirSync(join(root,'app'))
 writeFileSync(join(root,'app/page.tsx'),'export default function Home(){}')
 const before=bytes(root)
 const data=projectCommand(['start',root])
 assert.equal(data.created,false)
 assert.equal(data.scan.screens.length,1)
 assert.deepEqual(bytes(root),before)
 assert.equal(routeTask('existing','add checkout').workflow,'import')
 assert.equal(routeTask('ambiguous','update').workflow,'select source')
})
test('working tree includes additions, edits, deletions and owner docs without disclosing excluded files',t=>{
 const root=folder(t)
 const git=(...args)=>execFileSync('git',args,{cwd:root,windowsHide:true})
 git('init','-q')
 for(const file of ['old.js','keep.js'])writeFileSync(join(root,file),'1\n')
 git('add','--','old.js','keep.js')
 git('-c','user.name=Fixture','-c','user.email=fixture@example.invalid','-c','commit.gpgsign=false','commit','-qm','initial')
 rmSync(join(root,'old.js'))
 writeFileSync(join(root,'keep.js'),'2\n')
 mkdirSync(join(root,'.room'))
 for(const path of ['new name.js','.env','.room/product.md','private-key.pem'])writeFileSync(join(root,path),'demo')
 const work=currentEdits(root)
 assert.deepEqual(work.files.sort(),['keep.js','new name.js','old.js'])
 assert.deepEqual(work.docs,['.room/product.md'])
 assert.equal(work.changes.find(x=>x.path==='old.js').state,'deleted')
})

test('36-01 the same request respects intent and project state before any write',t=>{
 for(const kind of ['new','existing','legacy','genora']){
  const root=folder(t)
  if(kind==='existing')writeFileSync(join(root,'main.js'),'export const app=1')
  if(kind==='legacy'){
   mkdirSync(join(root,'.room'))
   writeFileSync(join(root,'.room','INDEX.md'),'# Previous')
  }
  if(kind==='genora')projectCommand(['start',root,'--name','Active'])
  const before=bytes(root)
  for(const [task,want] of [
   ['audit fitur login','audit'],['diskusikan fitur login','discussion'],['buatkan rencana saja','plan'],
   ['buat rencana fitur login saja','plan'],
   ['tambahkan dashboard',kind==='new'?'init':kind==='existing'?'import':'feature']
  ]){
   const result=projectCommand(['route',root,'--task',task])
   assert.equal(result.project.kind,kind)
   assert.equal(result.route.workflow,want)
   assert.equal(result.route.readOnly,true)
  }
  assert.deepEqual(bytes(root),before)
 }
})
