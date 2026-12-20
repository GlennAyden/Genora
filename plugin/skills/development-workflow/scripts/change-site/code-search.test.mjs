import test from 'node:test'
import assert from 'node:assert/strict'
import {codeIndex} from './code-index.mjs'
import {searchCode} from './code-search.mjs'
import {scanProject} from './scan-project.mjs'
import {codeCommand} from './code-command.mjs'
import {loanExample} from './loan-fixture.mjs'
import {tmpdir} from 'node:os'
import {join,dirname} from 'node:path'
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs'
function sample(t,files=loanExample){
 const root=mkdtempSync(join(tmpdir(),'search code '))
 t.after(()=>rmSync(root,{recursive:true,force:true,maxRetries:3}))
 for(const [path,text]of Object.entries(files)){
  mkdirSync(dirname(join(root,path)),{recursive:true})
  writeFileSync(join(root,path),text)
 }
 return root
}
test('exact ID, qualified file, normalized name, ambiguous terms and misses',t=>{
 const root=sample(t,{...loanExample,'.env':'NEVER_SHOWN'})
 const index=codeIndex(scanProject(root))
 assert.equal(searchCode(index,'createLoan()').status,'select')
 const q=searchCode(index,'./lib\\loans.ts::createLoan')
 assert.equal(q.selected.line,2)
 assert.ok(q.incoming.some(e=>e.kind==='call'&&e.peer.label==='POST'&&e.evidence[0].line))
 assert.equal(searchCode(index,q.selected.id).status,'resolved')
 assert.equal(searchCode(index,'lib/loans.ts').selected.kind,'module')
 assert.equal(searchCode(index,'NEVER_SHOWN').total,0)
 assert.equal(searchCode(index,'../outside').total,0)
 assert.ok(searchCode(index,'loan',{limit:1}).next)
 assert.equal(searchCode(index,'loan',{limit:1,offset:1}).offset,1)
})
test('read-only live query rejects an obsolete revision and resolves exact recorded IDs',t=>{
 const root=sample(t,{'price.py':'def price(): return 1','cart.py':'from price import price\ndef checkout(): return price()'})
 const q=codeCommand(root,'checkout',{})
 assert.equal(q.selected.path,'cart.py')
 assert.ok(q.outgoing.some(e=>e.peer.path==='price.py'))
 writeFileSync(join(root,'price.py'),'def price(): return 9')
 assert.throws(()=>codeCommand(root,'checkout',{revision:q.revision}),/changed/)
 const index=codeIndex({features:[{id:'OLD_77',name:'Library',signal:'recorded'}]})
 assert.equal(searchCode(index,'OLD_77').selected.label,'Library')
})

test('overlapping direct flow calls keep their evidence once and SQL keeps its product',t=>{
 const root=sample(t,{'app/page.tsx':'function help(){return 1} export default function Page(){help();return <div/>}',
  'query.sql':'CREATE TABLE books(id INT); SELECT id FROM books;'})
 const index=codeIndex(scanProject(root))
 const links=searchCode(index,'help').incoming.filter(e=>e.kind==='call')
 assert.equal(links.length,1)
 assert.ok(links[0].flow&&links[0].evidence.length)
 assert.equal(searchCode(index,'books').selected.product,'.')
})

test('query scope separates duplicate functions in two applications',t=>{
 const files={}
 for(const id of ['web','mobile'])for(const [key,v]of Object.entries(loanExample))files[id+'/'+key]=v
 const root=sample(t,files)
 const both=codeCommand(root,'borrow',{})
 assert.equal(both.status,'select')
 const one=codeCommand(root,'borrow',{product:['web']})
 assert.equal(one.selected.product,'web')
 assert.ok(one.matches.every(n=>n.product==='web'))
})

test('trace from button to storage and reverse with alternative HTTP denial, never from render or denial',t=>{
 const root=sample(t)
 const event='button · onClick'
 const forward=codeCommand(root,event,{mode:'execution',to:'Loan'})
 assert.equal(forward.trace.status,'found')
 assert.equal(forward.trace.paths[0].weakest,'candidate')
 assert.ok(forward.trace.paths[0].alternatives.some(e=>e.target==='HTTP 400'))
 assert.equal(codeCommand(root,'Loan',{mode:'execution',to:event,direction:'reverse'}).trace.status,'found')
 for(const from of ['/books','HTTP 400'])
  assert.equal(codeCommand(root,from,{mode:'execution',to:'Loan'}).trace.status,'unreachable in scope')
})

test('upstream consumers, API and table roles are distinct from evidence of failure',t=>{
 const root=sample(t,loanExample)
 const {impact}=codeCommand(root,'Loan',{impact:true})
 assert.ok(impact.roles.includes('create'))
 assert.ok(impact.roles.includes('API contract'))
 assert.ok(impact.reached.some(r=>r.node.label==='button · onClick'))
 assert.ok(!impact.reached.some(r=>['Book','HTTP 400'].includes(r.node.label)))
 assert.ok(impact.limits.length)
 assert.equal(impact.execution,'not run')
})
test('a shared module reaches actual calling suites and excludes unrelated tests',t=>{
 const root=sample(t,{
 'lib/auth.ts':'export function identity(){return true}',
 'a.ts':"import {identity} from './lib/auth';export function library(){return identity()}",
 'b.ts':"import {identity} from './lib/auth';export function editor(){return identity()}",
 'tests/a.test.ts':"import {library} from '../a';test('a',()=>library())",
 'tests/b.test.ts':"import {editor} from '../b';test('b',()=>editor())",
 'tests/c.test.ts':"test('c',()=>true)"
 })
 const {impact}=codeCommand(root,'identity',{impact:true})
 assert.deepEqual(impact.suites.map(s=>s.path).sort(),['tests/a.test.ts','tests/b.test.ts'])
 assert.equal(impact.hubs[0].neighbors,2)
 assert.ok(impact.suites.every(s=>s.via))
})

import {tokens} from './context-lib.mjs'
import {asEvidence} from './local-privacy.mjs'
test('project isolation, wrapped token budgets, omitted evidence and changed scope',t=>{
 const root=sample(t),other=sample(t)
 for(const budget of [600,1500]){
  const v={budget,impact:true,'for-ai':true,mode:'execution',to:'Loan'}
  const packet=codeCommand(root,'button · onClick',v)
  assert.equal(packet.usedTokens,tokens(JSON.stringify(asEvidence('code','project',packet))))
  assert.ok(packet.usedTokens<=budget)
  assert.ok(packet.records.some(r=>r.steps?.some(s=>s[0]==='Loan')))
  if(budget===600)assert.ok(packet.omitted>0)
  assert.match(codeCommand(other,'Loan',{budget,revision:packet.revision,delta:true}).delta,/Changed/)
  assert.match(codeCommand(root,'Loan',{budget,revision:packet.revision,delta:true}).delta,/Same/)
 }
})

import {codeContext} from './code-context.mjs'
test('other product services are not selected and failed device target remains visible',()=>{
 const index=codeIndex({products:{boundaries:[{root:'.',included:true},{root:'app',included:false}]}},undefined,
  {services:[{id:'SVC-O',source:'app/util.ts#run',name:'out'}]})
 assert.equal(searchCode(index,'SVC-O').total,0)
 const targets=['failed','passed'].map((result,i)=>({result,platformId:'web',required:true,environment:'qa',device:i?'phone':'tablet'}))
 const packet=codeContext({matches:[],limits:[],impact:{plan:{limits:[],risks:[],cases:[{caseId:'TC1',targets}],gaps:[],status:'blocked'},suites:[],reached:[]}}, {},null,{budget:600})
 assert.deepEqual(packet.records.find(r=>r.rerun==='TC1').targets.map(t=>[t.result,t.device]),[['failed','tablet'],['passed','phone']])
})

import {attachCode,readCode} from './code-view.mjs'
import {codePaths} from './code-paths.mjs'
test('lazy Studio payload and offline canvas have CLI parity for an identical scope',t=>{
 const scan=scanProject(sample(t))
 const index=codeIndex(scan)
 const view=readCode(JSON.parse(JSON.stringify(attachCode(scan.flow,index))))
 assert.equal(view.revision,index.revision)
 assert.deepEqual(view.nodes.map(n=>n.id),index.nodes.map(n=>n.id))
 assert.equal(view.edges.length,index.edges.length)
 const start=searchCode(view,'button · onClick').selected.id,end=searchCode(view,'Loan').selected.id
 const path=g=>codePaths(g,start,end,{mode:'execution'}).paths.map(p=>p.nodes.map(n=>n.id))
 assert.deepEqual(path(view),path(index))
})

test('a canvas revision works for the same root in the CLI and bounded handoff, with old roots rejected',t=>{
 const root=sample(t,{'src/main.ts':'export function start(){return 42}'})
 const scan=scanProject(root,{products:['all']})
 const view=readCode(attachCode(scan.flow,codeIndex(scan,undefined,{},root)))
 const result=codeCommand(root,'start',{product:['all'],revision:view.revision})
 assert.equal(result.revision,view.revision)
 assert.equal(codeCommand(root,result.selected.id,{revision:view.revision,budget:600}).revision,view.revision)
 assert.ok(!JSON.stringify(view).includes(root))
})

test('the selected scope, partial coverage and revision survive CLI, offline, Studio and budgeted context',t=>{
 for(const partial of [false,true]){
  const root=sample(t,{'main.ts':'export function start(){return 42}',...partial&&{'broken.ts':'function bad( {'}})
  const scan=scanProject(root),idx=codeIndex(scan,undefined,{},root)
  const view=readCode(JSON.parse(JSON.stringify(attachCode(scan.flow,idx))))
  const cli=codeCommand(root,'start',{}),ai=codeCommand(root,'start',{budget:600,'for-ai':true})
  for(const item of [cli,ai,view]){
   assert.equal(item.revision,idx.revision)
   assert.equal(item.analysis.scope,'repository')
   assert.equal(item.analysis.partial,partial)
   assert.equal(item.analysis.selected,partial?2:1)
   assert.equal(item.analysis.inspected,1)
  }
  assert.deepEqual(view.limits,cli.limits)
  assert.equal(ai.analysis.limits,cli.limits.length)
  assert.ok(ai.usedTokens<=600)
 }
 const legacy={code:{revision:'v1',rows:[],links:[],limits:[]},nodes:[],edges:[]}
 assert.equal(readCode(legacy).analysis,undefined)
})

test('ambiguous calls expose candidates without manufacturing a directed edge in CLI, AI or Studio',t=>{
 const root=sample(t,{'choice.ts':[
  'class A { price(){return 1} }','class B { price(){return 2} }',
  'export function choose(x:A|B){return x.price()}',
  'export function dynamic(x:any,k:any){return x[k]()}',
  "import {run} from 'uninstalled';export function remote(){return run()}"
 ].join('\n')})
 const scan=scanProject(root)
 const index=codeIndex(scan),wire=readCode(JSON.parse(JSON.stringify(attachCode(scan.flow,index))))
 const result=searchCode(wire,'choose')
 assert.equal(result.unresolved[0].candidateIds.length,2)
 assert.equal(result.outgoing.some(e=>e.kind==='call'),false)
 const ai=codeContext(result,scan,null,{budget:900})
 assert.deepEqual(ai.records.find(r=>r.unresolved).unresolved,result.unresolved[0])
 assert.equal(searchCode(wire,'dynamic').unresolved[0].reason,'dynamic key')
 assert.ok(searchCode(wire,'remote').unresolved[0].reason)
 assert.equal(searchCode(wire,'remote').unresolved[0].candidateIds,undefined)
 assert.deepEqual(codeCommand(root,'choose',{}).unresolved,result.unresolved)
})

import {flowIndex} from './flow-canvas.mjs'
test('the loan screen, action, API, denial, handler, model and query resolve both ways with one ID set',t=>{
 const root=sample(t),scan=scanProject(root),index=codeIndex(scan,undefined,{},root)
 const payload=JSON.parse(JSON.stringify(attachCode(scan.flow,index)))
 const ui=flowIndex(payload),view=readCode(payload)
 const node=name=>scan.flow.nodes.find(n=>n.label===name)
 const screen=scan.flow.nodes.find(n=>n.kind==='screen'&&n.source==='app/books/page.tsx')
 const action=node('button · onClick'),table=node('Loan'),response=node('HTTP 400')
 const operation=node('POST /api/loans')
 for(const graph of [index,view]){
  for(const n of [screen,action,operation,node('POST'),node('loan.create'),table,response]){
   const hit=searchCode(graph,n.id).selected
   assert.equal(ui.byId.get(n.id).id,hit.id)
   assert.ok(hit.path)
   if(n.column)assert.equal(hit.column,n.column)
  }
  assert.equal(searchCode(graph,response.id).selected.status,400)
  assert.equal(searchCode(graph,operation.id).selected.method,'POST')
  // Structural containment links a component to a nested declaration even
  // if it never registers an event. Follow the UI and execution relations only.
  const kind='render,event,dispatch,request,handle,branch,call,query,storage'
  const path=(a,b,direction)=>codePaths(graph,a.id,b.id,{mode:'related',kind,direction}).paths[0].nodes.map(n=>n.id)
  const forward=path(screen,table,'forward')
  assert.ok(forward.includes(action.id)&&forward.includes(operation.id))
  assert.deepEqual(path(table,screen,'reverse'),[...forward].reverse())
  assert.ok(path(action,response,'forward').includes(operation.id))
  assert.ok(!codePaths(graph,screen.id,table.id,{mode:'execution'}).paths.length)
 }
})

test('a changed rejection prioritizes the matching assertion and flags a missing replacement',t=>{
 const api='app/api/loans/route.ts',name='../app/api/loans/route'
 const testFor=(method,status)=>"import {"+method+"} from '"+name+"'\ntest('check',async()=>{const response=await "+method+"({});expect(response.status).toBe("+status+")})"
 const root=sample(t,{...loanExample,[api]:loanExample[api]+'\nexport function GET(){return []}',
  'tests/deny.test.ts':testFor('POST',400),'tests/ok.test.ts':testFor('POST',200),
  'tests/other.test.ts':testFor('GET',400)})
 const impact=status=>codeCommand(root,'HTTP '+status,{impact:true}).impact
 const initial=impact(400)
 assert.deepEqual(initial.branchReruns.map(r=>[r.path,r.exact]),[['tests/deny.test.ts',true]])
 writeFileSync(join(root,api),loanExample[api].replace('status:400','status:403')+'\nexport function GET(){return []}')
 const changed=impact(403)
 assert.deepEqual(changed.branchReruns.map(r=>[r.path,r.exact]),[['tests/deny.test.ts',false]])
 assert.ok(changed.limits.some(s=>s.includes('No linked assertion for HTTP 403')))
 assert.equal(changed.execution,'not run')
})

import {queryImpact} from './code-impact.mjs'
test('a later exact branch check precedes capped review suggestions and reaches the AI context',()=>{
 const path='orders.ts',selected={id:'b',kind:'branch',path,status:403}
 const fn={id:'h',kind:'function',role:'handler',path,label:'POST'}
 const index={nodes:[selected,fn],edges:[{from:'h',to:'b',kind:'branch'}],limits:[]}
 const tests=Array.from({length:257},(_,i)=>({path:'test'+i+'.ts',assertions:[
  {basis:'asserted dependency',source:path,symbol:'POST',status:i===256?403:400,assertionLine:3}]}))
 tests[0].assertionsTruncated=true
 const scan={tests},impact=queryImpact(index,scan,selected)
 assert.equal(impact.branchReruns.length,256)
 assert.ok(impact.limits.some(s=>s.includes('full suite')))
 assert.ok(!impact.limits.some(s=>s.includes('No linked rerun')))
 assert.equal(impact.branchReruns[0].path,'test256.ts')
 assert.match(impact.branchReruns[0].reason,/Same handler/)
 assert.ok(!impact.limits.some(l=>l.includes('No linked assertion')))
 const packet=codeContext({selected,impact,limits:[],matches:[]},scan,null,{budget:1200})
 assert.ok(packet.records.some(r=>r.branchRerun?.path==='test256.ts'))
})

test('scoped AI delta requires previous query, budget, target, and revision together',t=>{
 const root=sample(t,{'calc.ts':'export function calc(){return 1} export function other(){return calc()}'})
 const first=codeCommand(root,'calc',{budget:600})
 const options={delta:true,budget:600,revision:first.revision,baseline:first.baseline}
 const hit=codeCommand(root,'calc',options)
 assert.equal(hit.reused,true)
 assert.deepEqual(hit.records,[])
 for(const [name,extra] of [['calc',{budget:601}],['other',{}],['calc',{product:['all']}],['calc',{impact:true}],['calc',{baseline:undefined}],['calc',{'for-ai':true}]]){
  const result=codeCommand(root,name,{...options,...extra})
  assert.equal(result.reused,false)
  assert.ok(result.records.length>0)
  assert.ok(result.usedTokens<=result.budget)
 }
 const none=codeCommand(root,'calc',{delta:true,budget:384})
 assert.equal(none.reused,false)
 assert.ok(none.records.length)
 assert.throws(()=>codeCommand(root,'calc',{baseline:first.baseline}),/--delta/)
 writeFileSync(join(root,'calc.ts'),'export function calc(){return 2}')
 assert.equal(codeCommand(root,'calc',options).reused,false)
})

test('exact delta cannot hide that the original budget excluded evidence',t=>{
 const root=sample(t)
 const options={budget:480,impact:true,'for-ai':true}
 const first=codeCommand(root,'Loan',options)
 assert.ok(first.omitted>0)
 const hit=codeCommand(root,'Loan',{...options,revision:first.revision,baseline:first.baseline,delta:true})
 assert.ok(hit.reused&&hit.omitted>=first.omitted&&hit.needsExpansion)
 assert.deepEqual(hit.records,[])
 assert.ok(hit.usedTokens<=hit.budget)
})

test('filters narrow homonyms without changing the indexed scope or hiding related neighbors',t=>{
 const root=sample(t,{'lib/a.ts':'export function open(){return 1};export function use(){return open()}',
  'client/a.js':'export function open(){return 2}','cli/main.py':'def open(): return 3'})
 const q=filters=>codeCommand(root,'open',{'no-index':true,...filters})
 assert.equal(q({}).status,'select')
 const first=q({location:'lib'})
 assert.equal(first.selected.path,'lib/a.ts')
 assert.ok(first.incoming.some(x=>x.peer.label==='use'))
 assert.equal(q({language:'Python'}).selected.path,'cli/main.py')
 assert.equal(q({language:'JavaScript',entity:'function'}).selected.path,'client/a.js')
 assert.equal(q({entity:'module'}).total,0)
 const index=codeIndex(scanProject(root))
 const selected=index.nodes.find(n=>n.id===first.selected.id)
 selected.product='web'
 assert.equal(searchCode(index,'open',{'in-product':'web'}).selected.id,selected.id)
 assert.equal(searchCode(index,selected.id).selected.path,'lib/a.ts')
})

test('a cursor binds query, filters and source revision. Concatenation preserves every match and incoming edge',t=>{
 const root=sample(t,{'a.ts':'function core(){}\n'+Array.from({length:87},(_,i)=>'export function worker'+i+'(){core()}').join('\n')})
 const run=(name,cursor,extra)=>codeCommand(root,name,{cursor,'no-index':true,...extra})
 const listed=run('worker'),token=listed.nextCursor
 const matches=[...listed.matches,...run('worker',token).matches,...run('worker',run('worker',token).nextCursor).matches]
 const index=codeIndex(scanProject(root))
 assert.deepEqual(matches,searchCode(index,'worker',{limit:1000}).matches)
 assert.equal(matches.length,87)
 let next
 const incoming=[]
 do{
  const page=run('core',next)
  incoming.push(...page.incoming)
  next=page.nextCursor
 }while(next)
 assert.deepEqual(incoming,searchCode(index,'core',{limit:1000}).incoming)
 assert.throws(()=>run('other',token),/Cursor/)
 assert.throws(()=>run('worker',token,{entity:'function'}),/Cursor/)
 writeFileSync(join(root,'a.ts'),'function worker(){}')
 assert.throws(()=>run('worker',token),/revision/)
})

test('compact evidence keeps the selected ID, limits and rerun basis within the actual wrapper budget',t=>{
 const root=sample(t,{...loanExample,'tests/loans.test.ts':"import {createLoan} from '../lib/loans';test('add',()=>createLoan(7))"})
 const query='Loan.bookId',full=codeCommand(root,query,{impact:true})
 for(const budget of [384,720,2400]){
  const result=codeCommand(root,query,{impact:true,budget,'for-ai':true})
  assert.equal(result.revision,full.revision)
  assert.ok(result.usedTokens<=budget)
  assert.equal(result.records.find(r=>r.selected)?.selected.id,full.selected.id)
  assert.match(result.scope,/static/i)
  assert.match(result.expand,/--revision/)
  assert.ok(!result.omitted||result.needsExpansion)
  if(budget>=720){
   const hint=result.records.find(r=>r.suite)?.suite
   assert.ok(hint?.candidate&&hint.reason&&full.impact.suites.some(t=>t.path===hint.path))
   assert.ok(result.records.some(r=>r.limit||r.gap))
   for(const row of result.records.filter(x=>x.from))assert.ok(full.incoming.some(edge=>edge.from===row.id))
  }
 }
})

test('preserve the selected identity under an oversized label and path',()=>{
 const packet=codeContext({matches:[],limits:[],revision:'f'.repeat(64),scope:'Static only',status:'resolved',
  selected:{id:'SYM-A',label:'a '.repeat(1000),path:'x/'.repeat(800)}},{},undefined,{budget:384,'for-ai':true})
 assert.deepEqual(packet.records[0],{selected:{id:'SYM-A'}})
 assert.ok(packet.omitted&&packet.needsExpansion&&packet.usedTokens<=384)
})
