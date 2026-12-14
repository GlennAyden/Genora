import test from 'node:test'
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {mkdtempSync,rmSync,mkdirSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {init,project} from './project.mjs'
import {inventory} from './inventory.mjs'
import {derive} from './derive.mjs'
test('07–12 dependencies, lifecycle, ownership, missing and duplicate assets',t=>{
 const dir=mkdtempSync(join(tmpdir(),'passport-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const root=join(dir,'.room')
 init(root,'Passport',['web'])
 mkdirSync(join(root,'assets'))
 for(const name of ['book.woff2','copy.woff2','sound.mp3','intro.mp4','icon.svg'])writeFileSync(join(root,'assets',name),name.endsWith('.woff2')?'same':name)
 const p=project(root),m=p.render()
 m.features=[{id:'F1',name:'A',dependsOn:['F2']},{id:'F2',name:'B'}]
 m.screens=[{id:'SCR',name:'Book',featureIds:['F1'],componentIds:['CMP'],views:[{id:'V1',device:'Mobile',state:'Default',design:'assets/missing.png'}]}]
 m.components=[{id:'CMP',name:'Heading'}]
 m.resources={entries:[{path:'assets/book.woff2',license:'OFL',usedBy:['CMP']}]}
 m.events=[{id:'CHG-1',name:'Book',affectedIds:['F1'],at:'2026-12-13T00:00:00Z'}]
 const inv=inventory(p,m)
 const {assets,passports}=derive(m,inv).content
 assert.deepEqual(passports.F2.consumers,['F1'])
 assert.deepEqual(passports.F1.events,['CHG-1'])
 assert.equal(assets.find(x=>x.kind==='image').missing,true)
 assert.equal(assets.length,6)
 const font=assets.find(x=>x.license)
 assert.equal(font.duplicates.length,1)
 assert.deepEqual(font.featureIds,['F1'])
 assert.ok(passports.F1.assetIds.includes(font.id))
 assert.ok(assets.find(x=>x.kind==='audio').candidate)
 assert.ok(assets.some(x=>x.kind==='video')&&assets.some(x=>x.kind==='icon'))
 assert.throws(()=>inventory(p,{...m,features:[{id:'F1',name:'A',dependsOn:['F3']}]}),/dependensi fitur/)
})
