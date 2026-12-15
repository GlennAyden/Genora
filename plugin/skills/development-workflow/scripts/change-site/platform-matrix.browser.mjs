import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {runCLI,visitStudio} from './journey-browser.mjs'
import {init,fence} from './project.mjs'

const root=mkdtempSync(join(tmpdir(),'genora-targets-'))
const room=join(root,'.room')
try{
 init(room,'Shared library',['web','mobile','api','database','cli','job'],()=>{})
 const targets=Object.entries({web:'React',android:'Kotlin',ios:'SwiftUI',windows:'.NET',macos:'SwiftUI',linux:'Rust',cli:'Python'})
  .map(([platform,technology])=>({id:'T-'+platform,platform,technology,name:platform,root:'apps/'+platform,reason:'Monorepo application'}))
 const index=join(room,'INDEX.md')
 writeFileSync(index,readFileSync(index,'utf8').replace(/~~~genora-data\n([\s\S]*?)\n~~~/,(_,body)=>fence('data',{...JSON.parse(body),targets})))
 const put=(name,data,kind='data')=>writeFileSync(join(room,name+'.md'),'# '+name+'\n\n'+fence(kind,data))
 put('product',{features:[{id:'F',name:'Loan history'}]})
 const screens=targets.filter(t=>t.platform!=='cli').map(t=>({id:'S-'+t.platform,name:'Loans',platformId:t.id,featureIds:['F'],navigationKind:t.platform==='web'?'route':['ios','android'].includes(t.platform)?'screen':'window'}))
 put('experience',screens,'canvas')
 put('engineering',{
  services:[{id:'SVC',name:'Library'}],
  entities:[{id:'DB',name:'loans'}],
  endpoints:[{id:'GET',name:'List loans',kind:'api',method:'GET',path:'/loans',serviceId:'SVC',entityIds:['DB'],featureIds:['F']},
   {id:'JOB',name:'Expiry',kind:'job',trigger:'daily',serviceId:'SVC'}],
  implementations:targets.map(t=>({id:'I-'+t.platform,name:'Loans',platformId:t.id,featureId:'F',endpointIds:['GET'],
    ...(t.platform==='cli'?{trigger:'loans list'}:{screenIds:['S-'+t.platform]}),
    ...(['ios','android'].includes(t.platform)?{nativeApis:['Files'],permissions:[{name:'Files',denied:'Keep in memory'}],lifecycle:'Refresh on resume'}:{}),
    storage:{location:'Memory',offline:'Last page only'}
  }))
 })
 const report=JSON.parse(runCLI('project','matrix',root))
 assert.equal(report.targets.length,7)
 assert.equal(report.unresolved.length,7)
 assert.equal(report.backend.operations,2)
 assert.equal(report.targets[1].permissions,1)
 assert.equal(report.targets[2].screens[0].navigation,'screen')
 assert.equal(report.targets[6].triggers.length,1)
 await visitStudio(room,async(p,go)=>{
  await go('Technical&point=32')
  await p.locator('.te-matrix > summary').press('Enter')
  for(const row of report.targets){
   const item=p.locator('[data-target-row="'+row.id+'"]')
   assert.match(await item.innerText(),/Not assessed/)
  }
  await p.setViewportSize({width:390,height:844})
  await p.locator('[data-target-row="T-android"] a').click()
  await p.waitForURL(/eng_target=T-android/)
  await p.locator('[data-eng-id="I-android"]').waitFor()
  assert.equal(await p.locator('[data-eng-id="I-ios"]').count(),0)
 })
 console.log(JSON.stringify({targets:targets.map(t=>t.platform),native:'contracts only',technicalToImplementation:true}))
}finally{rmSync(root,{recursive:true,force:true,maxRetries:3})}
