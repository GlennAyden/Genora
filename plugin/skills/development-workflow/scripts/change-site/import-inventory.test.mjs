import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,mkdirSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {scanProject} from './scan-project.mjs'
import {createHash} from 'node:crypto'
import {entityInventory} from './import-inventory.mjs'

const stableId=(prefix,key)=>prefix+createHash('sha256').update(key).digest('hex').slice(0,10)
const owner=path=>path.split('/')[0]
const resolve=src=>({path:src?.split('#')[0]})
const run=data=>entityInventory({stableId,owner,resolve,...data})
const op=(id,source='app/api.ts')=>({id,source})
const fn={path:'app/service.ts',symbol:'read',data:[
 {entity:'order',operation:'findMany'},{entity:'line',operation:'create',nested:true},
 {entity:'invoice',operation:'update'},{entity:'db',operation:'select'}]}
const key=fn.path+'#'+fn.symbol
const entry=(id,data)=>({id,reachable:[key],...(data?{effects:[{from:key,data}]}:{})})

test('rendered children follow unique screen bindings and preserve existing component IDs',()=>{
 const model={screens:[{id:'S',componentIds:['CMP-OLD']},{id:'T'}],
  bindings:[{screenId:'S',source:'app/first.tsx#Main'},{screenId:'T',source:'app/next.tsx'}],
  components:[{id:'CMP-OLD',name:'Badge'}]}
 const consumers=new Map([
  ['app/Badge.tsx',new Set(['app/first.tsx','app/next.tsx'])],
  ['app/Info/index.tsx',new Set(['app/next.tsx','app/first.tsx'])],
  ['other/Detail.tsx',new Set(['app/next.tsx'])]])
 const saved=structuredClone(model)
 const out=run({scan:{},model,consumers})
 assert.deepEqual(model,saved)
 assert.equal(out.components.length,2)
 const badge=out.components.find(c=>c.id==='CMP-OLD')
 assert.deepEqual(badge.screenIds,['S'])
 assert.deepEqual(badge.suggestedIds,['T'])
 const info=out.components.find(c=>c.name==='Info')
 assert.equal(info.source,'app/Info/index.tsx')
 assert.deepEqual(info.screenIds,['S','T'])
 assert.equal(info.recorded,false)
 assert.deepEqual(run({scan:{},model,consumers:new Map([...consumers].reverse())}),out)
})

test('a route or module shared by distinct screens cannot assign its children to every screen',()=>{
 const consumers=new Map([['app/Title.jsx',new Set(['app/router.jsx'])]])
 const scan={screens:[{id:'A',source:'app/router.jsx',route:'/a'},{id:'B',source:'app/router.jsx',route:'/b'}]}
 assert.equal(run({scan,consumers}).components.length,0)
 const model={screens:[{id:'Y',route:'/a'}]}
 scan.screens.push({id:'Z',source:'another/app.jsx',route:'/a'})
 assert.equal(run({scan,model,consumers}).components.length,0)
 const lone=run({scan:{screens:scan.screens.slice(0,1)},model,consumers})
 assert.deepEqual(lone.components[0].screenIds,['Y'])
})

test('only action-specific reachable effects create data model candidates',()=>{
 const scan={operations:[op('A'),op('B'),op('C'),op('D'),op('E','other/endpoint.ts')],
  callGraph:{functions:[fn],entries:[
   entry('A',[0,1,3]),entry('B',[2]),{...entry('C'),action:'unresolved'},
   {...entry('D',[0]),reachable:[]},entry('E',[0])]}}
 const original=structuredClone(scan)
 const {entities}=run({scan})
 assert.equal(entities.length,2)
 assert.deepEqual(entities.find(e=>e.name==='order').endpointIds,['A'])
 assert.deepEqual(entities.find(e=>e.name==='invoice').endpointIds,['B'])
 assert.deepEqual(scan,original)
})
test('one named model per product preserves explicit identities and never guesses among ambiguous records',()=>{
 const model={entities:[{id:'DB-1',name:'Order'}],endpoints:[{...op('A'),entityIds:['DB-1']}]}
 const scan={operations:[op('B'),op('C','other/api.ts')],declarations:[{id:'A',status:'matched',source:'app/api.ts'}],
  callGraph:{functions:[fn,{...fn,path:'other/service.ts'}],entries:[
   entry('A',[0]),entry('B',[0]),{id:'C',reachable:['other/service.ts#read']}]}}
 const out=run({scan,model})
 const existing=out.entities.find(e=>e.id==='DB-1')
 assert.deepEqual(existing.endpointIds,['A'])
 assert.deepEqual(existing.suggestedIds,['B'])
 assert.equal(out.entities.filter(e=>e.source==='other/service.ts').length,2)
 model.entities.push({id:'DB-2',name:'Order'})
 const ambiguous=run({scan,model})
 assert.ok(ambiguous.limits.some(m=>m.includes('Ambiguous')))
 assert.ok(!ambiguous.entities.some(e=>e.suggestedIds?.includes('B')))
})
test('inventory stays bounded and does not expose unrelated data fields',()=>{
 const scan={screens:[{id:'S',source:'app/Index.jsx'}],operations:[op('E')],
  callGraph:{functions:[{...fn,data:[{entity:'db',operation:'select',value:'Private'},{entity:'obj.bad',operation:'create'}]}],entries:[entry('E')]}}
 const consumers=new Map(Array.from({length:4002},(_,i)=>['app/Component'+i+'.jsx',new Set(['app/Index.jsx'])]))
 const result=run({scan,consumers})
 assert.equal(result.components.length,4000)
 assert.ok(result.limits.some(x=>x.includes('limit')))
 assert.doesNotMatch(JSON.stringify(result),/Private/)
 assert.deepEqual(result.entities,[])
})

test('a shared router cannot assign protected pages to the one screen bound directly to it',()=>{
 const consumers=new Map([['app/Account.jsx',new Set(['app/router.jsx'])]])
 const scan={screens:[{id:'R1',source:'app/router.jsx',route:'/login'},{id:'R2',source:'app/router.jsx',route:'/account'}]}
 const model={screens:[{id:'login',route:'/login'},{id:'account',route:'/account'}],bindings:[
  {screenId:'login',source:'app/router.jsx#SignIn'},{screenId:'account',source:'app/Account.jsx#Account'}]}
 const result=run({scan,model,consumers})
 assert.deepEqual(result.components,[])
 assert.match(result.limits.join(' '),/Shared screen module/)
})
test('named JSX components retain export identity when imported with aliases from the same module',t=>{
 const root=mkdtempSync(join(tmpdir(),'genora-exports-'))
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 mkdirSync(join(root,'app/profile'),{recursive:true})
 writeFileSync(join(root,'app/profile/page.tsx'),"import {UserStatus as Badge, Photo} from '../Members'; export default function Page(){return <div><Badge/><Photo/></div>}")
 writeFileSync(join(root,'app/Members.tsx'),"export function UserStatus(){} export function Photo(){} export default function Members(){}")
 const scan=scanProject(root)
 const rows=scan.entityInventory.components
 assert.deepEqual(rows.map(x=>x.name).sort(),['Photo','UserStatus'])
 assert.equal(new Set(rows.map(x=>x.id)).size,2)
 assert.ok(rows.every(x=>x.source==='app/Members.tsx'&&x.screenIds[0]===scan.screens[0].id))
})
