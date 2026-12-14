import test from 'node:test'
import assert from 'node:assert/strict'
import {tmpdir} from 'node:os'
import {dirname,join} from 'node:path'
import {existsSync,linkSync,mkdirSync,mkdtempSync,readFileSync,rmSync,symlinkSync,writeFileSync} from 'node:fs'
import {assetPlan} from './selection-assets.mjs'

const screen={id:'SCR-1',explorationId:'EXP-001'}
const view={id:'VIEW-1',device:'Mobile',state:'Default',theme:'dark',orientation:'portrait'}
const option=id=>({id,managed:true})
const src=(id,name='mock.png')=>'assets/explorations/EXP-001/'+id+'/'+name
function fixture(t){
 const dir=mkdtempSync(join(tmpdir(),'genora-selection-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const root=join(dir,'.room')
 function put(path,data=path){
  const file=join(root,path)
  mkdirSync(dirname(file),{recursive:true})
  writeFileSync(file,data)
  return file
 }
 for(const id of ['A','B','C'])put(src(id))
 return {root,put,has:p=>existsSync(join(root,p)),read:p=>readFileSync(join(root,p),'utf8')}
}
test('promote a variant, preserve the original, close only unreferenced managed alternatives',t=>{
 const {root,read,has}=fixture(t)
 const plan=assetPlan(root),target={...screen,platformId:'TGT-WEB'}
 const chosen=plan.promote(target,view,option('B'),src('B'))
 const other=plan.promote(target,{...view,id:'VIEW-2',theme:'light'},option('B'),src('B'))
 assert.match(chosen.design,/^assets\/designs\/TGT-WEB\/SCR-1\/mobile\/VIEW-1\//)
 assert.notEqual(chosen.design,other.design)
 assert.notEqual(chosen.designAssetId,other.designAssetId)
 for(const id of ['A','B','C'])plan.discard(screen,option(id),src(id))
 const preview=plan.finish({history:[{design:src('C')}]})
 assert.deepEqual(preview.remove,[src('A')])
 assert.equal(has(chosen.design),false)
 assert.ok(has(src('A')))
 plan.stage()
 assert.ok(plan.verify())
 assert.equal(read(chosen.design),src('B'))
 assert.deepEqual(plan.cleanup(),[])
 assert.ok(has(src('B'))&&has(src('C'))&&!has(src('A')))
})
test('preserve shared hardlinks, user files, prior evidence, other explorations and URL-escaped references',t=>{
 const {root,put,has}=fixture(t)
 const plan=assetPlan(root)
 const paths=['assets/evidence/test.png','assets/explorations/EXP-002/B/mock.png',src('B','with spaces.png'),src('B','user.png'),src('B','retained.png')]
 for(const path of paths){
  put(path)
  plan.discard(screen,{id:'B',managed:!path.endsWith('user.png')},path)
 }
 linkSync(join(root,src('C')),join(root,'shared.png'))
 plan.discard(screen,option('C'),src('C'))
 plan.promote(screen,view,option('A'),src('A'))
 const report=plan.finish({review:paths[4]},['![old](../'+encodeURIComponent(paths[2].toUpperCase())+')'])
 assert.deepEqual(report.remove,[])
 assert.equal(report.protected.length,6)
 plan.stage()
 plan.cleanup()
 for(const path of paths)assert.ok(has(path))
 assert.ok(has(src('C')))
})
test('legacy paths can be selected without an exploration or view ID',t=>{
 const {root,put,read,has}=fixture(t)
 const plan=assetPlan(root),legacy={id:'login'}
 put('alternatives/A/login.png')
 put('alternatives/C/login.png')
 const {design}=plan.promote(legacy,{device:'Desktop',state:'Default'},option('A'),'alternatives/A/login.png')
 plan.discard(legacy,option('C'),'alternatives/C/login.png')
 assert.match(design,/^assets\/designs\/login\/desktop\//)
 plan.finish({})
 plan.stage()
 plan.cleanup()
 assert.equal(read(design),'alternatives/A/login.png')
 assert.equal(has('alternatives/C/login.png'),false)
})
test('rollback never deletes prior or changed output and preserves all source alternatives',t=>{
 const {root,put,has,read}=fixture(t)
 const plan=assetPlan(root)
 const paths=['A','B','C'].map((id,i)=>plan.promote({...screen,id:'SCR-'+i},view,option(id),src(id)).design)
 put(paths[0],src('A'))
 plan.finish({})
 plan.stage()
 put(paths[1],'concurrent edit')
 plan.rollback()
 assert.equal(read(paths[0]),src('A'))
 assert.equal(read(paths[1]),'concurrent edit')
 assert.equal(has(paths[2]),false)
 for(const id of ['A','B','C'])assert.ok(has(src(id)))
})
test('no overwrite or deletion when staging fails, source changes or new references appear',t=>{
 const {root,put,has,read}=fixture(t)
 function build(){
  const plan=assetPlan(root)
  const {design}=plan.promote(screen,view,option('A'),src('A'))
  plan.discard(screen,option('B'),src('B'))
  plan.discard(screen,option('C'),src('C'))
  plan.finish({})
  return {plan,design}
 }
 const first=build()
 put(first.design,'existing')
 assert.throws(()=>first.plan.stage())
 assert.equal(read(first.design),'existing')
 const second=build()
 put(src('A'),'updated')
 assert.throws(()=>second.plan.stage())
 const third=build()
 third.plan.stage()
 put(src('B'),'changed after stage')
 assert.deepEqual(third.plan.cleanup({},[src('C')]),[src('B'),src('C')])
 for(const id of ['A','B','C'])assert.ok(has(src(id)))
})
test('invalid paths and a redirected destination are rejected before writing',t=>{
 const {root,put,has}=fixture(t)
 const plan=assetPlan(root)
 for(const path of ['../other.png','C:/outside.png','/x.png','assets/.env/a.png','assets/aux.png','./a:stream.png','a.png.'])
  assert.throws(()=>plan.promote(screen,view,option('A'),path))
 assert.throws(()=>plan.promote({...screen,id:'../outside'},view,option('A'),src('A')))
 const {design}=plan.promote(screen,view,option('A'),src('A'))
 plan.finish({})
 const sink=dirname(put('sink/existing.png'))
 symlinkSync(sink,join(root,'assets','designs'),'junction')
 assert.throws(()=>plan.stage())
 assert.equal(has(design),false)
})
