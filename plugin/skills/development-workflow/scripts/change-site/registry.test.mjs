import test from 'node:test'
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {project,init} from './project.mjs'
import {inventory} from './inventory.mjs'
import {persist,lookup} from './content-index.mjs'
import {registry} from './registry.mjs'
test('01–06 registry preserves stable file IDs and links back to one owner across revisions',t=>{
 const dir=mkdtempSync(join(tmpdir(),'registry-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const root=join(dir,'.room')
 init(root,'Registry',['web'])
 const src=join(dir,'app.ts')
 writeFileSync(src,'export const v=1')
 const input=project(root)
 input.model.screens=[{id:'SCR-1',name:'Login',source:'app.ts'}]
 input.saveScreens()
 const load=()=>{const p=project(root);return inventory(p,p.render())}
 const a=load(),id=a.entries.find(x=>x.type==='code').id
 assert.equal(lookup(a,id).related.some(x=>x.id==='SCR-1'),true)
 assert.ok(a.links.some(x=>x.from==='SCR-1'&&x.field==='document'))
 persist(root,a,a.project)
 const unchanged=registry(input.model,load()).delta
 for(const field of ['changed','impacted','removed','semantic'])assert.deepEqual(unchanged[field],[])
 writeFileSync(src,'export const v=2')
 const b=load()
 assert.ok(registry(input.model,b).delta.changed.includes(id))
 assert.equal(lookup(a,id).id,lookup(b,id).id)
 assert.throws(()=>persist(root,b,'PRJ-OTHER'),/proyek lain/)
 input.model.screens.push(input.model.screens[0])
 assert.throws(()=>inventory(input,input.render()),/ganda/)
})
