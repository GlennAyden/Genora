import test from 'node:test'
import assert from 'node:assert/strict'
import {changeRows,validationState,filters,changeURL,selectChanges,scopedLinks} from './change-model.mjs'
const g={id:'C 1',title:'Loan',status:'In Progress',scale:'Besar',type:'Bug fix',at:'2026-12-11T13:00:00Z',priority:'High',docs:['D'],events:['E'],parts:[],
 scope:{code:['app/loan.kt'],features:['F'],cases:['T'],tasks:['A'],targets:['web','android'],findings:['X']}}
const run={caseId:'T',platformId:'web',result:'passed',required:true}
const m={tasks:[{id:'A',status:'Blocked'}],events:[{id:'E',version:'1.1'}],docs:[{id:'D',file:'01-proposal.md'}],
 content:{features:[{id:'F',name:'Pinjam'}],findings:[{id:'X',state:'Open'}],environmentResults:[run,{...run,platformId:'android',result:'failed'}]}}
test('counts a package once and separates delivery, risks and platform outcomes',()=>{
 const [row]=changeRows(m,[g])
 assert.deepEqual(row.flags,{all:true,attention:true,progress:true,completed:false})
 assert.equal(row.validation,'Failed')
 assert.equal(row.scale,'Major')
 assert.equal(row.status,'In progress')
 assert.equal(row.decision,undefined)
 assert.equal(row.blocked.length,1)
 assert.equal(row.open.length,1)
})
test('no false pass from unlinked, optional, incomplete or unconfirmed results',()=>{
 assert.equal(validationState([],[],[]),'No linked tests')
 assert.equal(validationState(['T'],[],[]),'Unknown')
 assert.equal(validationState(['T'],[{...run,result:'untested'}],[]),'Not tested')
 assert.equal(validationState(['T'],[run],['web','android']),'Partial')
 assert.equal(validationState(['T'],[run],['web']),'Passed')
 assert.equal(validationState(['T'],[{...run,required:false}],[]),'Partial')
 assert.equal(validationState(['T'],[run],[],{T:{status:'Berkas belum terkonfirmasi'}}),'Partial')
})
test('change filters, versions, matched fields and return state survive deep links',()=>{
 const rows=changeRows(m,[g])
 const state={q:'Pinjam',metric:'attention',status:'In progress',type:'Bug fix',scale:'Major',validation:'Failed',platform:'android',from:'2026-12-11',until:'2026-12-11',feature:'F',version:'1.1',sort:'priority'}
 const p=new URLSearchParams(changeURL(state,g.id,'validation',g.id,120))
 assert.equal(p.get('ch_y'),'120')
 assert.equal(p.get('ch_focus'),g.id)
 assert.deepEqual(filters(p),state)
 assert.match(selectChanges(rows,filters(p))[0].match,/Feature/)
 for(const q of ['loan.kt','proposal.md'])assert.match(selectChanges(rows,{q})[0].match,/File/)
 assert.equal(selectChanges(rows,{...state,until:'2026-12-10'}).length,0)
 assert.equal(selectChanges(rows,{...state,metric:'completed'}).length,0)
})
test('graph excludes consumers and sources outside the recorded scope',()=>{
 const links=[{from:'F',to:'T'},{from:'F',to:'OTHER'},{from:'OTHER',to:'T'}]
 assert.deepEqual(scopedLinks(g,{links}),[links[0]])
})
test('missing metadata stays unknown, sparse note stays compact, sorting is stable',()=>{
 const note={...g,id:'note',events:[],status:undefined,priority:'Low',scale:'Kecil',at:null,scope:{...g.scope,cases:[],tasks:[],findings:[]}}
 const rows=changeRows(m,[note,g])
 assert.equal(rows[0].compact,true)
 assert.equal(rows[0].status,'')
 assert.equal(rows[0].flags.completed,false)
 for(const sort of ['priority','oldest','attention'])assert.equal(selectChanges(rows,{sort})[0].id,g.id)
})

test('package status stays distinct from event history and source decisions',()=>{
 const events=[{id:'E',status:'Planned'},{id:'E2',status:'In progress'}]
 const part={section:'review',docId:'D',title:'Scope',blocks:[{type:'text',text:'Keputusan tahap ini. Tunda rilis.'}]}
 const [row]=changeRows({...m,events},[{...g,events:['E','E2'],parts:[part]}])
 assert.equal(row.status,'In progress')
 assert.equal(row.lastEvent.id,'E2')
 assert.match(row.decision,/Tunda rilis/)
 assert.equal(row.decisions[0].docId,'D')
 const [conflict]=changeRows(m,[{...g,parts:[part,{...part,blocks:[{type:'text',text:'Release decision. Go.'}]}]}])
 assert.equal(conflict.decision,undefined)
 assert.equal(conflict.decisions.length,2)
})
