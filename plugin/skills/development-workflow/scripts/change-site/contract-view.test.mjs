import test from 'node:test'
import assert from 'node:assert/strict'
import {contractResults,contractView} from './contract-view.mjs'

test('contract filters retain the right values, source and canonical record destination',()=>{
 const findings=[
  {code:'storage-column-type',level:'review',ids:['DATA'],field:'total',path:'db.sql',line:8,expected:'integer',observed:'decimal'},
  {code:'request-type',level:'conflict',ids:['POST-ADD'],field:'count',expected:'number',observed:'string',path:'cart.ts'},
  {code:'environment-key',ids:[],level:'review',field:'PUBLIC_MODE',value:'PRIVATE_EXAMPLE'}
 ]
 const m={entities:[{id:'DATA',name:'Orders'}],endpoints:[{id:'POST-ADD',name:'New purchase'}],
  content:{contracts:{findings}}}
 const view=contractView(m)
 assert.deepEqual([view.conflicts,view.review],[1,2])
 assert.deepEqual(view.findings.map(x=>x.key),[1,0,2])
 const [match]=contractResults(view.findings,'ORDERS db.sql 8','review')
 assert.equal(match.expected,'integer')
 assert.equal(match.observed,'decimal')
 assert.equal(match.refs[0].href,'?view=Integration&eng_tab=data&eng_id=DATA')
 assert.equal(contractResults(view.findings,'purchase string','conflict')[0].refs[0].href,'?view=Integration&eng_tab=contracts&eng_id=POST-ADD')
 assert.deepEqual(contractResults(view.findings,'orders','conflict'),[])
 assert.deepEqual(contractResults(view.findings,'PRIVATE_EXAMPLE'),[])
 assert.equal(findings[0].level,'review')
})

test('an unavailable scope or missing ID cannot create a broken contract link',()=>{
 const view=contractView({})
 assert.deepEqual(view.findings,[])
 assert.equal(view.references({operationId:'ABC'})[0].href,undefined)
 const model=contractView({content:{registry:{entries:[{id:'A',type:'environments'}]}}})
 assert.equal(model.references({ids:['A','A']})[0].href,'?view=Relationships&id=A')
})

test('evidence categories filter independently without counting scan limits as findings',()=>{
 const findings=[{code:'environment-key'},{code:'multiple-targets',ids:['A','B']},{code:'storage-action',level:'conflict'},{code:'scanner-limit'}]
 const view=contractView({content:{contracts:{findings,limits:['bounded']}}})
 assert.deepEqual(view.groups,{findings:{missing:1,ambiguous:1,conflict:1,limitation:1},limits:1})
 assert.deepEqual(contractResults(view.findings,'','ambiguous').map(r=>r.key),[1])
 assert.equal(view.review,3)
 assert.equal(view.conflicts,1)
})
