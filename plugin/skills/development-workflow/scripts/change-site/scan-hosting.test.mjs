import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {dirname,join} from 'node:path'
import {hostingConfigs} from './scan-hosting.mjs'

function inspect(t,files,options={}){
 const root=mkdtempSync(join(tmpdir(),'genora-hosting-'))
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 for(const [path,config] of Object.entries(files)){
  const file=join(root,path)
  mkdirSync(dirname(file),{recursive:true})
  writeFileSync(file,typeof config==='string'?config:JSON.stringify(config))
 }
 const limits=new Set()
 const configs=hostingConfigs(root,Object.keys(files),{...options,limits})
 return {configs,limits:[...limits]}
}

test('Vercel output directory and local redirect declarations retain slash variants and named segments',t=>{
 const source='vercel.json'
 const redirects=[
  {source:'/old',destination:'/new/',permanent:false},
  {source:'/old/',destination:'/new/',permanent:true},
  {source:'/old/:tail+',destination:'/new/:tail+',permanent:false},
  {source:'/p/:section/intro.html',destination:'/p/:section/start.html'}
 ]
 const {configs,limits}=inspect(t,{
  [source]:{outputDirectory:'web',redirects,headers:[{source:'/x',headers:[]}],rewrites:[{source:'/x',destination:'/y'}]},
  'apps/catalog/vercel.json':{outputDirectory:'./client/'},
  'apps/service/vercel.json':{framework:'vite'}
 })
 assert.deepEqual(limits,[])
 assert.deepEqual(configs,[
  {source,dir:'',output:'web',redirects:redirects.map(({source:from,destination:to,...flags})=>({source,from,to,confidence:'literal',...flags}))},
  {source:'apps/catalog/vercel.json',dir:'apps/catalog/',output:'apps/catalog/client',redirects:[]},
  {source:'apps/service/vercel.json',dir:'apps/service/',output:null,redirects:[]}
 ])
})

test('hosting discovery filters configurations before reading and never selects a sibling through an output path',t=>{
 const product=p=>p.startsWith('web/')?'web':'.'
 const files={'vercel.json':'malformed','web/fixtures/vercel.json':'broken','web/vercel.json':{outputDirectory:'.'}}
 const {configs,limits}=inspect(t,files,{product,include:p=>product(p)==='web'})
 assert.deepEqual(limits,[])
 assert.deepEqual(configs,[{source:'web/vercel.json',dir:'web/',output:'web',redirects:[]}])
})

test('unsafe, computed and conditional rules are withheld and diagnostics do not echo configuration input',t=>{
 const redirects=['//host/PRIVATE','/../PRIVATE','/./PRIVATE','https://host/PRIVATE','/x?token=PRIVATE','/x#PRIVATE',
  '/x/%2fPRIVATE','/x\\PRIVATE','/:PRIVATE','/x/(PRIVATE)','/.env/PRIVATE'].map(destination=>({source:'/src',destination}))
 redirects.push({source:'/PRIVATE',destination:'/new',has:[{type:'header',key:'x'}]},
  {source:'/PRIVATE',destination:'/new',permanent:'false'},{source:'/a/:k/:k',destination:'/PRIVATE'},null)
 const {configs,limits}=inspect(t,{
  'vercel.json':{outputDirectory:'../PRIVATE',redirects},
  'apps/a/vercel.json':'{"PRIVATE":1,"PRIVATE":2}',
  'apps/b/vercel.json':{outputDirectory:'/PRIVATE',redirects:{}}
 })
 assert.equal(configs.length,2)
 assert.ok(configs.every(c=>c.output===null&&c.redirects.length===0))
 assert.ok(limits.length)
 assert.doesNotMatch(JSON.stringify({configs,limits}),/PRIVATE/)
})
