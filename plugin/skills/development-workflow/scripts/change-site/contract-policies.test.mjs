import test from 'node:test'
import assert from 'node:assert/strict'
import {syntaxProgram} from './syntax-program.mjs'
import {syntaxSymbols} from './syntax-symbols.mjs'
import {contractObservations} from './contract-observations.mjs'
import {policyContracts} from './contract-policies.mjs'

function inspect(model,files,profile={}){
 const findings=[],limits=[]
 const context=files&&syntaxProgram(new Map(Object.entries(files)))
 const observations=context?contractObservations(context):{}
 const scan={...profile,syntax:context&&syntaxSymbols(context)}
 return {...policyContracts({model,scan,context,observations,emit:x=>findings.push(x),limit:x=>limits.push(x)}),findings,limits}
}

test('guard evidence belongs to the registered method and excludes sibling handlers and callbacks',()=>{
 const op={path:'/orders',source:'orders.js',kind:'api'}
 const result=inspect({endpoints:[
  {...op,id:'GET',method:'GET',access:'public'},
  {...op,id:'POST',method:'POST',access:'admin'},
  {...op,id:'PUT',method:'PUT',authentication:'session'},
  {...op,id:'DEL',method:'DELETE',access:'admin'}
 ]},{'orders.js':[
  "router.get('/orders',requireAuth,(req,res)=>res.json({}))",
  "router.post('/orders',requireRole('PRIVATE_NAME'),(req,res)=>res.json({}))",
  "router.put('/orders',(req,res)=>{queue(()=>requireAuth());return res.json({})})",
  "router.delete('/orders',(req,res)=>{if(!req.user) return res.status(401).json({});return res.json({})})"
 ].join('\n')})
 assert.deepEqual(result.access.map(a=>[a.ids[0],a.observed,a.line]),[
  ['GET','authentication',1],['POST','authorization',2],['PUT','not observed',3],['DEL','authentication',4]
 ])
 assert.deepEqual(result.findings.map(x=>x.ids[0]),['GET','PUT','DEL'])
 assert.ok(result.findings.every(x=>x.level==='review'&&x.code==='access-policy'))
 assert.doesNotMatch(JSON.stringify(result),/PRIVATE_NAME|requireRole/)
})

test('a missing handler is unknown, and a described policy does not leak arbitrary text',()=>{
 const row=inspect({endpoints:[{id:'X',authentication:'required',source:'unseen.ts'},{id:'Y',access:'PRIVATE_POLICY'}]})
 assert.equal(row.access[0].observed,'unresolved')
 assert.equal(row.findings[0].level,'review')
 assert.doesNotMatch(JSON.stringify(row),/PRIVATE_POLICY/)
 assert.ok(row.limits.length)
})

test('environment keys link to actual declarations without values, prefix guesses or duplicate locations',()=>{
 const report=inspect({environments:[{id:'QA',keys:['APP_MODE']},{id:'PROD',keys:['APP_MODE_BACKUP']}]},{
  'src/config.ts':"const x=process.env.APP_MODE || 'PRIVATE_VALUE'\nconst y=process.env.APP_KEY || process.env.APP_KEY"
 })
 assert.deepEqual(report.environment.map(r=>[r.key,r.ids,r.line]),[['APP_MODE',['QA'],1],['APP_KEY',[],2]])
 assert.deepEqual(report.findings.map(r=>[r.code,r.field,r.level]),[['environment-key','APP_KEY','review']])
 assert.doesNotMatch(JSON.stringify(report),/PRIVATE_VALUE/)
})

test('an observed root is a review hint while active declared roots apply the architecture rule',()=>{
 const files={
  'web/screen.ts':"import {read} from '../api/service'\nexport function show(){return read()}",
  'api/service.ts':'export function read(){return 1}'
 }
 const model={architectureVersion:1,codeLayout:{roots:{web:'web',api:'api'},sources:[
  {path:'web/screen.ts',targetId:'S'},{path:'api/service.ts',targetId:'E'}
 ]}}
 const report=inspect(model,files)
 assert.deepEqual(report.findings.map(x=>[x.code,x.level,x.line,x.ids]),[['dependency-direction','conflict',2,['S','E']]])
 const inferred=inspect({},files,{architecture:{roots:{web:['web'],api:['api']}}})
 assert.deepEqual(inferred.findings.map(x=>x.level),['review'])
 const allowed=inspect({...model,codeLayout:{roots:{web:'web',shared:'api'}}},files)
 assert.equal(allowed.findings.length,0)
 assert.equal(allowed.dependencies[0].toArea,'shared')
})

test('mapped edges retain the same direction policy without the compiler',()=>{
 const a={roots:{web:'web',database:'sql'},dependencies:[{from:'web/a.ts',to:'sql/q.ts'},{from:'web/a.ts',to:'sql/q.ts'}]}
 const report=inspect({architectureVersion:1},undefined,{mappedArchitecture:a})
 assert.equal(report.findings.length,1)
 assert.equal(report.dependencies[0].level,'conflict')
})

test('Vite built-ins and exact build definitions remain distinct from runtime requirements',()=>{
 const file='export default defineConfig(({mode})=>{const x=mode==="test"; return {define:{"import.meta.env.PREVIEW":JSON.stringify(x)}}})'
 const model={},result=inspect(model,{
  'vite.config.mjs':file,
  'src/page.ts':'const live=import.meta.env.PROD;const preview=import.meta.env.PREVIEW;const run=process.env.PROD;const key=import.meta.env.PRODUCT'
 })
 assert.deepEqual(result.environment.filter(x=>x.observed==='Vite built-in').map(x=>x.key),['PROD'])
 assert.deepEqual(result.environment.filter(x=>x.observed==='Vite define').map(x=>x.key),['PREVIEW'])
 assert.deepEqual(result.findings.map(x=>x.field),['PROD','PRODUCT'])
 assert.doesNotMatch(JSON.stringify(result),/JSON\.stringify|defineConfig/)
})
test('build constants stay within their selected product and never hide a similarly named runtime key',()=>{
 const report=inspect({},{
  'web/src/page.ts':'export const enabled=import.meta.env.DEV',
  'other/src/page.ts':'export const custom=import.meta.env.PROD'
 },{products:{boundaries:[{root:'web',included:true,technologies:['Vite']},{root:'other',included:true,technologies:[]}]}})
 assert.equal(report.findings.length,2)
 const findings=[]
 const env=policyContracts({model:{},scan:{products:{boundaries:[{root:'web',included:true,technologies:['Vite']},{root:'other',included:true,technologies:[]}]}},
  owner:path=>path.split('/')[0],observations:{environment:['web','other'].map(k=>({path:k+'/page.ts',key:'PROD',origin:'import.meta.env',line:1}))},
  emit:x=>findings.push(x),limit:()=>{}})
 assert.equal(env.environment[0].observed,'Vite built-in')
 assert.deepEqual(findings.map(x=>x.path),['other/page.ts'])
})
