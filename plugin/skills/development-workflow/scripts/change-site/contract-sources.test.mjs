import test from 'node:test'
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {mkdtempSync,mkdirSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {fence} from './project.mjs'
import {loadProject} from './project-workflow.mjs'
import {importPlan} from './import-plan.mjs'
test('database contracts match a pinned copy only when line-ending normalization proves equivalence',t=>{
 const root=mkdtempSync(join(tmpdir(),'schema-source-')),repo=join(root,'checkout'),room=join(root,'.room')
 t.after(()=>rmSync(root,{recursive:true,force:true,maxRetries:3}))
 const source='pin/db/model.prisma',schema='model Order {\n id Int @id\n}\n'
 mkdirSync(join(root,'pin/db'),{recursive:true})
 mkdirSync(join(repo,'db'),{recursive:true})
 mkdirSync(room)
 writeFileSync(join(room,'INDEX.md'),fence('data',{id:'P',schemaVersion:1,capabilities:['database']}))
 writeFileSync(join(room,'engineering.md'),fence('data',{entities:[{id:'DB',name:'Order',source,columns:[{name:'id',type:'int'}]}]}))
 writeFileSync(join(root,source),schema.replaceAll('\n','\r\n'))
 const file=join(repo,'db/model.prisma')
 writeFileSync(file,schema)
 const {input,inv}=loadProject(room)
 const scan=()=>importPlan(input,inv,repo).preview.scan.contracts
 const good=scan()
 assert.equal(good.sourceMappings[0].status,'equivalent')
 assert.ok(!good.findings.some(x=>x.code==='storage-mapping'))
 writeFileSync(file,schema.replace('Int','String'))
 const changed=scan()
 assert.equal(changed.sourceMappings[0].status,'changed')
 assert.ok(changed.findings.some(x=>x.code==='storage-mapping'))
 assert.equal(input.render().entities[0].source,source)
})
