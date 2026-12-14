import test from 'node:test'
import assert from 'node:assert/strict'
import {defaults,memoryIndex,memoryRows,memoryURL,readMemory,memoryFocus} from './memory-model.mjs'
import {directResult} from './navigation.mjs'
import {exploreResults,projectMatchURL,preferences} from './explore-model.mjs'
import {recordURL} from './record-links.mjs'

const accepted={id:'A #&',name:'Central service',status:'Accepted',key:'Store',value:'server',supersedes:'Old',affectedIds:['F'],at:'2026-11-01T00:01:00+01:00',alternatives:[{name:'Copy',reason:'Drift'},{name:'Manual',reason:'Slow'}]}
const other={...accepted,id:'B',name:'Uji luring',status:'Proposed',value:'local',supersedes:null,alternatives:[],at:'2026-11-01T00:00:00Z'}
const m={decisions:[other,accepted],constraints:[{id:'C',name:'Safety'}],lessons:[{id:'L',findingId:'FND'}],events:[{id:'evt',at:'2026-12-01'}],history:['note'],screens:[{id:'S',decision:'approved'}],
 cases:[{id:'T',testFile:'test.js'}],runs:[{id:'R1',evidenceIds:['proof']}],
 content:{registry:{entries:[{id:'F',name:'Loans',type:'features'}]},findings:[{id:'FND',regressionCaseId:'T'}],environmentResults:[{caseId:'T',runId:'R1',result:'passed'},{caseId:'T',runId:'R2',result:'failed'}]}}
const index=memoryIndex(m)
const list=(p,s={})=>memoryRows(index,p,{...defaults,...s})[p]
test('memory links round trip filters, exact IDs and original Explore target',()=>{
 const origin=new URLSearchParams('point=21&explore_q=Risk&explore_group=4&secret=ignored')
 const next=new URLSearchParams(memoryURL('20',{search:'a# &',status:'Accepted',id:'A #&'},origin))
 assert.equal(memoryFocus(next),'21')
 assert.equal(next.has('secret'),false)
 assert.deepEqual(readMemory(next,{search:'old'}),{...defaults,status:'Accepted',search:'a# &',id:'A #&'})
 assert.equal(readMemory(new URLSearchParams('point=22&mm_status=Accepted')).status,'')
 assert.equal(readMemory(new URLSearchParams(),{search:'old'}).search,'old')
})
test('typed routes use inventory, including projects without registered IDs',()=>{
 for(const [query,p,expected] of [['a #&','20','A #&'],['c','22','C'],['l','23','L']]){
  const state={query,group:'4'}
  const results=exploreResults(m,[],state,preferences())
  assert.equal(results.links.length,1)
  assert.equal(results.links[0].href,directResult(m,query).href)
  const params=new URLSearchParams(projectMatchURL(results.links[0].href,state))
  assert.equal(params.get('point'),p)
  assert.equal(params.get('explore_q'),query)
  assert.equal(params.get('mm_id'),expected)
 }
 assert.equal(recordURL('decisions','gone',m),'?view=Relationships&id=gone')
 assert.equal(recordURL('events','evt',m),'?view=Relationships&id=evt')
})
test('history respects UTC day boundary and distinguishes decision and project events',()=>{
 assert.equal(list('19').length,2)
 assert.equal(list('19',{events:'all'}).length,3)
 assert.deepEqual(list('19',{until:'2026-10-31'}).map(x=>x.id),[accepted.id])
 assert.equal(list('20')[0],accepted)
 assert.equal(index.replacement('Old'),accepted.id)
})
test('alternative filter applies to the parent, conflicts include both names and scope',()=>{
 assert.equal(list('21',{status:'Accepted'}).length,2)
 assert.equal(list('21',{search:'drift'})[0].option.name,'Copy')
 assert.equal(list('21',{status:'Rejected'}).length,0)
 for(const search of ['uji luring','central service','loans','a #&'])assert.equal(list('24',{search}).length,1)
 assert.equal(list('24',{search:'irrelevant'}).length,0)
})
test('missing targets do not borrow evidence and old notes stay visible in All',()=>{
 const results=list('23',{search:'proof'})[0].results
 assert.deepEqual(results.map(r=>r.result),['passed','failed'])
 assert.equal(results[1].run,undefined)
 assert.equal(list('23',{search:'test.js'}).length,1)
 const rows=memoryRows(index,'',defaults)
 assert.equal(rows.screens[0].id,'S')
 assert.deepEqual(rows.notes,['note'])
 assert.equal(rows['19'].length,3)
 assert.deepEqual(memoryRows(memoryIndex({}),'24',defaults),{'24':[]})
})
test('missing replacements, legacy scope and false-valued constraints stay reviewable',()=>{
 const old={id:'old',status:'Superseded'}
 const draft={id:'new',status:'Proposed',key:'sync',value:true}
 const frozen=Object.freeze({decisions:[old,draft],constraints:[{id:'rule',key:'sync',value:false}]})
 const data=memoryIndex(frozen)
 assert.deepEqual(data.conflicts.map(x=>[x.from,x.to]),[['old','old'],['new','rule']])
 assert.equal(data.replacement('old'),undefined)
})
