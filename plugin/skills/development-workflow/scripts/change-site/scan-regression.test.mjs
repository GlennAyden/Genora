import test from 'node:test'
import assert from 'node:assert/strict'
import {linkSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {compareScans,readPreviousScan,traceInput,traceOptions} from './scan-regression.mjs'

const entry='route.ts#PATCH',save='store.ts#save',count='store.ts#count'
function sample(){
 return {scope:'room',projectId:'Orders',products:{boundaries:[{root:'.',included:true}]},
  callGraph:{
   entries:[
    {id:'Edit',action:'save',entry,reachable:[entry,save]},
    {id:'Total',action:'count',entry,reachable:[entry,count]}],
   functions:[
    {path:'route.ts',symbol:'PATCH',calls:[{to:save,line:8},{to:count,line:9}]},
    {path:'store.ts',symbol:'save',calls:[]},{path:'store.ts',symbol:'count',calls:[]}]
  },
  tests:[{path:'orders.test.ts',signals:{assertions:1},candidateIds:['Orders'],
   assertions:[{source:'store.ts',symbol:'save',line:2,assertionLine:4,fields:['quantity']}]}]
 }
}

test('scan comparison isolates action edges, ignores source positions and compares in either direction',()=>{
 const old=sample(),current=sample()
 current.callGraph.functions[0].calls[0].line=200
 current.tests[0].assertions[0].assertionLine=37
 current.tests[0].evidenceHash='updated'
 const same=compareScans(old,current)
 assert.equal(same.status,'unchanged')
 assert.equal(same.coverage.previous.edges,2)
 current.callGraph.entries[0].excluded=[{from:entry,to:save,line:200}]
 const changed=compareScans(old,current)
 assert.equal(changed.status,'changed')
 assert.deepEqual(changed.removedEdges,[{operationId:'Edit',from:entry,to:save}])
 assert.deepEqual(compareScans(current,old).addedEdges,changed.removedEdges)
})

test('request selectors and incomplete traversals have distinct reasons and independent totals',()=>{
 const old=sample(),current=sample()
 old.callGraph.entries[0].request={mode:'prior-selector'}
 Object.assign(current.callGraph.entries[0],{request:{mode:'new-selector'},reachable:[entry,count]})
 Object.assign(current.callGraph.entries[1],{limits:['Call depth limit reached.'],reachable:[entry]})
 const diff=compareScans(old,current)
 assert.equal(diff.status,'incomplete')
 assert.equal(diff.counts.uncertain,3)
 assert.deepEqual(diff.operations,[
  {operationId:'Edit',added:0,removed:0,uncertainAdded:1,uncertainRemoved:1,contextChanged:true,partial:false},
  {operationId:'Total',added:0,removed:0,uncertainAdded:0,uncertainRemoved:1,contextChanged:false,partial:true}
 ])
 assert.match(diff.uncertain.find(r=>r.operationId==='Edit').reason,/selector changed/i)
 assert.match(diff.uncertain.find(r=>r.operationId==='Total').reason,/incomplete operation traversal/i)
 assert.doesNotMatch(JSON.stringify(diff),/prior-selector|new-selector/)
 current.callGraph.entries[0].limits=['Call depth limit reached.']
 const focus=compareScans(old,current,{compareOperation:'Edit'})
 assert.equal(focus.counts.uncertain,2)
 assert.equal(focus.operations[0].contextChanged,true)
 assert.equal(focus.operations[0].partial,true)
 assert.match(focus.uncertain[0].reason,/selector changed.*incomplete/i)
})

test('focus isolates one operation from unrelated incomplete paths and test evidence',()=>{
 const old=sample(),current=sample()
 current.callGraph.entries[0].limits=['Partial']
 current.callGraph.functions[0].calls=[]
 current.tests=[]
 current.testBudget={filesSkipped:1}
 const diff=compareScans(old,current,{compareOperation:'Total'})
 assert.equal(diff.compareOperation,'Total')
 assert.equal(diff.status,'changed')
 assert.equal(diff.counts.removedEdges,1)
 assert.equal(diff.counts.uncertain,0)
 assert.equal(diff.counts.lostTestEvidence,0)
 assert.equal(diff.coverage.current.incompleteOperations,1)
 assert.deepEqual(diff.operations,[{operationId:'Total',added:0,removed:1,uncertainAdded:0,uncertainRemoved:0,contextChanged:false,partial:false}])
 current.callGraph.entries.pop()
 assert.equal(compareScans(current,old,{compareOperation:'Total'}).operations[0].added,1)
 assert.throws(()=>compareScans(current,old,{compareOperation:'Unknown'}),/Unknown --compare-operation/)
 assert.throws(()=>traceInput({'compare-operation':'Edit'}),/requires --compare/)
 assert.throws(()=>traceInput({'compare-operation':' '}),/non-empty operation ID/)
})

test('operation summaries and focused details survive both detail and operation limits',()=>{
 const old=sample(),current=sample()
 old.callGraph.entries=Array.from({length:4097},(_,i)=>({id:'op'+String(i).padStart(4,'0'),entry,limits:['Partial']}))
 current.callGraph.entries=old.callGraph.entries
 current.callGraph.functions[0].calls=[]
 const diff=compareScans(old,current)
 assert.equal(diff.counts.uncertain,8194)
 assert.equal(diff.uncertain.length,250)
 assert.equal(diff.truncated,true)
 assert.equal(diff.operationsTruncated,true)
 assert.equal(diff.operations.length,4096)
 assert.equal(diff.operations.at(-1).uncertainRemoved,2)
 const focus=compareScans(old,current,{compareOperation:'op4096'})
 assert.equal(focus.truncated,false)
 assert.equal(focus.operationsTruncated,false)
 assert.equal(focus.operations.length,1)
 assert.equal(focus.uncertain.length,2)
 assert.ok(focus.uncertain.every(row=>row.operationId==='op4096'))
})

test('test assertion and owner losses are independent of line offsets and do not imply a failed run',()=>{
 const old=sample(),current=sample()
 Object.assign(old.tests[0],{basis:'recorded',featureIds:['Orders'],candidateIds:[]})
 current.tests[0].assertions[0].symbol='other'
 current.tests[0].candidateIds=[]
 const diff=compareScans(old,current)
 assert.deepEqual(diff.lostTestEvidence.map(row=>row.kind),['feature link','assertion'])
 const legacy=structuredClone(old)
 delete legacy.tests[0].assertions
 current.tests[0].signals.assertions=0
 current.tests[0].assertions=[]
 assert.equal(compareScans(legacy,current).lostTestEvidence[1].kind,'assertion count')
 current.tests=[]
 current.testBudget={filesSkipped:1}
 const partial=compareScans(old,current)
 assert.equal(partial.status,'incomplete')
 assert.equal(partial.counts.lostTestEvidence,0)
 assert.equal(partial.uncertain[0].change,'lostTestEvidence')
 const confirmed=sample()
 confirmed.tests[0].confirmedFeatureIds=['Orders']
 assert.equal(compareScans(confirmed,sample()).lostTestEvidence[0].kind,'unconfirmed feature link')
})

test('dropped suggestions across older and newer formats are informational and deduplicated per pair',()=>{
 const old=sample(),current=sample()
 Object.assign(old.tests[0],{basis:'candidate',featureIds:['Orders','Legacy'],candidateIds:['Orders','Other'],
  proposals:[{featureId:'Orders'},{featureId:'Proposal'}]})
 Object.assign(current.tests[0],{basis:'unknown',candidateIds:[],relevance:'assertion-only'})
 const diff=compareScans(old,current)
 assert.equal(diff.status,'changed')
 assert.equal(diff.counts.lostTestEvidence,0)
 assert.equal(diff.counts.uncertain,0)
 assert.equal(diff.counts.droppedSuggestions,4)
 assert.deepEqual(diff.droppedSuggestions,['Legacy','Orders','Other','Proposal'].map(featureId=>({path:'orders.test.ts',featureId})))
 current.tests[0].confirmedFeatureIds=['Orders']
 assert.equal(compareScans(sample(),current).status,'unchanged')
})

test('suggestion detail limits do not hide lost confirmations, cases or assertions',()=>{
 const old=sample(),current=sample()
 Object.assign(old.tests[0],{confirmedFeatureIds:['Approved'],caseIds:['Case'],
  candidateIds:Array.from({length:251},(_,i)=>'Hint'+i)})
 current.tests[0].assertions=[]
 current.tests[0].signals.assertions=0
 const diff=compareScans(old,current)
 assert.equal(diff.counts.droppedSuggestions,251)
 assert.equal(diff.droppedSuggestions.length,250)
 assert.equal(diff.truncated,true)
 assert.deepEqual(diff.lostTestEvidence.map(row=>row.kind),['feature link','case link','assertion'])
 assert.equal(diff.lostTestEvidence[0].featureId,'Approved')
})

test('missing files distinguish weak hints, real evidence and incomplete scans',()=>{
 const old=sample(),current=sample()
 current.tests=[]
 old.tests=[{path:'hint.ts',candidateIds:['Orders']},{path:'confirmed.ts',confirmedFeatureIds:['Orders']},
  {path:'recorded.ts',basis:'recorded',featureIds:['Orders']},{path:'check.ts',signals:{assertions:1}},
  {path:'declared.ts',declarations:[{id:'Case',status:'matched'}]}]
 const diff=compareScans(old,current)
 assert.deepEqual(diff.droppedSuggestions,[{path:'hint.ts',featureId:'Orders'}])
 assert.deepEqual(diff.lostTestEvidence,['check.ts','confirmed.ts','declared.ts','recorded.ts'].map(path=>({path,kind:'file'})))
 current.testBudget={filesSkipped:5}
 const partial=compareScans(old,current)
 assert.equal(partial.status,'incomplete')
 assert.equal(partial.counts.lostTestEvidence,0)
 assert.equal(partial.counts.droppedSuggestions,0)
 assert.equal(partial.uncertain.find(row=>row.path==='hint.ts').change,'droppedSuggestions')
})

test('limits downgrade only affected operations and missing handlers cannot prove a removal',()=>{
 const old=sample(),current=sample()
 current.callGraph.entries[0].limits=['Call depth limit reached.']
 current.callGraph.functions[0].calls=[]
 const res=compareScans(old,current)
 assert.equal(res.status,'incomplete')
 assert.deepEqual(res.removedEdges.map(row=>row.operationId),['Total'])
 assert.deepEqual(res.uncertain.map(row=>row.operationId),['Edit'])
 current.callGraph.entries.pop()
 current.callGraph.diagnostics={missing:[{id:'Total'}]}
 assert.equal(compareScans(old,current).counts.removedEdges,0)
 current.callGraph.entries[0].limits=[]
 current.callGraph.frontier=[{from:entry,to:save,reason:'Bounded traversal'}]
 assert.equal(compareScans(old,current).counts.uncertain,2)
 const guarded=sample()
 guarded.callGraph.frontier=[{operationId:'Edit',from:entry,symbol:'save',reason:'Missing local binding'}]
 guarded.callGraph.functions[0].calls=[]
 assert.deepEqual(compareScans(old,guarded).removedEdges.map(row=>row.operationId),['Total'])
})

test('incompatible or legacy baselines cannot generate spurious losses',()=>{
 const current=sample()
 for(const old of [{...sample(),projectId:'Other'},{...sample(),scope:'repository'},
  {...sample(),products:{boundaries:[{root:'other',included:true}]}}]){
  const diff=compareScans(old,current)
  assert.equal(diff.status,'incompatible')
  assert.equal(diff.counts.removedEdges,0)
 }
 assert.equal(compareScans({screens:[]},current).status,'unavailable')
 const before=sample()
 before.callGraph.entries=[{entry,id:'Legacy'}]
 assert.equal(compareScans(before,before).coverage.previous.edges,2)
})

test('reads raw and wrapped scans without mutating them and rejects invalid data or links',t=>{
 const root=mkdtempSync(join(tmpdir(),'scan-baseline-')),file=join(root,'baseline.json')
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 assert.equal(readPreviousScan(),undefined)
 const scan=sample()
 delete scan.projectId
 for(const data of [scan,{project:'Orders',importPlan:{scan}}]){
  const text=JSON.stringify(data)
  writeFileSync(file,text)
  assert.deepEqual(readPreviousScan(file),data===scan?scan:sample())
  assert.equal(traceOptions['compare-operation'].type,'string')
  const options=traceInput({compare:file,'compare-operation':'Edit'})
  assert.equal(options.compareOperation,'Edit')
  assert.equal(compareScans(options.previous,scan,options).status,'unchanged')
  assert.equal(readFileSync(file,'utf8'),text)
 }
 for(const text of ['{}','{"tests":[],"tests":[]}',Buffer.from([255,253])]){
  writeFileSync(file,text)
  assert.throws(()=>readPreviousScan(file))
 }
 writeFileSync(file,JSON.stringify(scan))
 linkSync(file,join(root,'alias.json'))
 assert.throws(()=>readPreviousScan(file))
})
test('different assertion matchers separate setup attribution from missing tests and retain locations',()=>{
 const old=sample(),current=sample()
 current.testBudget={assertionVersion:2}
 old.tests[0].assertions.push(...[12,20].map(assertionLine=>({
  source:'fixtures.ts',symbol:'seed',basis:'asserted dependency',line:1,callLine:2,assertionLine,fields:['field'+assertionLine]
 })))
 const diff=compareScans(old,current)
 assert.equal(diff.counts.lostTestEvidence,0)
 assert.equal(diff.counts.assertionChanges,2)
 assert.equal(diff.status,'incomplete')
 assert.equal(diff.assertionChanges.length,1)
 const [row]=diff.assertionChanges
 assert.equal(row.path,'orders.test.ts')
 assert.equal(row.differentVersion,true)
 assert.equal(row.sameSource,false)
 assert.equal(row.links,2)
 assert.equal(new Set(row.details.map(r=>r.groupId)).size,2)
 assert.ok(row.details.every(d=>d.previousLocations[0].basis==='asserted dependency'))
 old.tests[0].assertions.at(-1).assertionLine++
 assert.deepEqual(compareScans(old,current).assertionChanges[0].details.map(d=>d.groupId),row.details.map(d=>d.groupId))
 assert.deepEqual(row.details.flatMap(x=>x.previousLocations.map(y=>y.assertionLine)),[12,20])
 assert.doesNotMatch(JSON.stringify(diff),/field12|field20/)
 assert.equal(compareScans(old,current,{compareOperation:'Edit'}).counts.assertionChanges,0)
 // Even incompatible attribution cannot hide a real missing case or a smaller test suite.
 old.tests[0].caseIds=['CASE-001']
 current.tests[0].signals.assertions=0
 current.tests[0].assertions=[]
 const missing=compareScans(old,current)
 assert.deepEqual(missing.lostTestEvidence.map(x=>x.kind),['case link','assertion count'])
 assert.equal(missing.lostTestEvidence[1].count,1)
 current.tests=[]
 assert.deepEqual(compareScans(old,current).lostTestEvidence,[{path:'orders.test.ts',kind:'file'}])
})

test('identical test source distinguishes association changes from removed assertion subjects',()=>{
 const a=sample(),b=sample()
 a.testBudget=b.testBudget={assertionVersion:2}
 a.tests[0].sourceHash=b.tests[0].sourceHash='a'.repeat(64)
 b.tests[0].assertions[0].symbol='other'
 const result=compareScans(a,b)
 assert.equal(result.assertionChanges[0].sameSource,true)
 assert.equal(result.counts.lostTestEvidence,0)
 b.tests[0].sourceHash='b'.repeat(64)
 const loss=compareScans(a,b)
 assert.equal(loss.counts.lostTestEvidence,1)
 assert.equal(loss.lostTestEvidence[0].previousLocations[0].assertionLine,4)
 assert.equal(loss.counts.assertionChanges,0)
})

test('assertion changes keep a separate bounded detail budget and file totals',()=>{
 const old=sample(),current=sample()
 current.testBudget={assertionVersion:2}
 old.tests[0].assertions=Array.from({length:4100},(_,i)=>({source:'a.ts',symbol:'ref'+i,assertionLine:i+1}))
 const d=compareScans(old,current)
 assert.equal(d.truncated,true)
 assert.equal(d.assertionChanges[0].details.length,4096)
 assert.equal(d.assertionChanges[0].detailsTruncated,true)
 assert.equal(d.counts.assertionChanges,4100)
 assert.equal(d.counts.lostTestEvidence,0)
})

test('a change to the HTTP expectation is visible even when the subject and matcher stay the same',()=>{
 const a=sample(),b=sample()
 a.tests[0].assertions[0].status=403
 b.tests[0].assertions[0].status=401
 const diff=compareScans(a,b)
 assert.equal(diff.status,'changed')
 assert.equal(diff.lostTestEvidence[0].status,403)
 assert.equal(diff.counts.addedAssertionLinks,1)
 assert.equal(diff.counts.addedAssertions,0)
})

test('a recovered link is not a new assertion and per-file increases respect multiplicity and scope',()=>{
 const a=sample(),b=sample()
 b.tests[0].assertions.push({...b.tests[0].assertions[0],assertionLine:33})
 const diff=compareScans(a,b)
 assert.equal(diff.status,'changed')
 assert.equal(diff.counts.addedAssertionLinks,1)
 assert.equal(diff.counts.addedAssertions,0)
 assert.equal(diff.counts.lostTestEvidence,0)
 assert.deepEqual(diff.addedTestEvidence,[{path:'orders.test.ts',links:1,signals:0,partial:false}])
 b.tests[0].signals.assertions++
 b.tests.push({path:'more.ts',signals:{assertions:3},assertions:[]})
 assert.equal(compareScans(a,b).counts.addedAssertions,4)
 assert.equal(compareScans(a,b,{compareOperation:'Edit'}).addedTestEvidence.length,0)
})

test('a smaller group reports retained and displaced lines only when source identity permits it',()=>{
 const a=sample(),b=sample()
 const base={source:'app.ts',symbol:'update',line:100,callLine:111,basis:'asserted dependency'}
 a.tests[0].assertions=[112,116].map(assertionLine=>({...base,assertionLine}))
 b.tests[0].assertions=[a.tests[0].assertions[0]]
 a.tests[0].sourceHash=b.tests[0].sourceHash='a'.repeat(64)
 const details=()=>compareScans(a,b).assertionChanges[0].details[0]
 assert.equal(details().count,1)
 assert.deepEqual(details().previousLocations.map(l=>[l.assertionLine,l.state]),[[112,'retained'],[116,'no longer linked']])
 b.tests[0].assertionsTruncated=true
 assert.equal(details().previousLocations[1].state,'previous')
 delete b.tests[0].assertionsTruncated
 delete a.tests[0].sourceHash
 b.testBudget={assertionVersion:3}
 assert.deepEqual(details().previousLocations.map(l=>l.state),['same coordinates','previous'])
})

test('line occurrences are consumed once and a late displacement survives the display limit',()=>{
 const a=sample(),b=sample()
 a.tests[0].sourceHash=b.tests[0].sourceHash='a'.repeat(64)
 a.tests[0].assertions=Array.from({length:12},(_,i)=>({...a.tests[0].assertions[0],assertionLine:i+1}))
 a.tests[0].assertions.push({...a.tests[0].assertions.at(-1)})
 b.tests[0].assertions=a.tests[0].assertions.slice(0,-1)
 const row=compareScans(a,b).assertionChanges[0].details[0]
 assert.equal(row.count,1)
 assert.equal(row.previousLocations.length,8)
 assert.equal(row.locationsTruncated,true)
 assert.equal(row.previousLocations[0].assertionLine,12)
 assert.equal(row.previousLocations[0].state,'no longer linked')
 assert.equal(row.previousLocations.filter(l=>l.state==='no longer linked').length,1)
})
