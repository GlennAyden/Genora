import test from 'node:test'
import assert from 'node:assert/strict'
import {compactIndex,compactSummary} from './compact-context.mjs'
import {compactWarnings} from './compact-warnings.mjs'

test('compact references group by source and type, never by punctuation alone',()=>{
 const refs=new Map(['one','two','other'].map(href=>[href,{href,source:href==='other'?'B':'A',reason:'Berkas tidak ditemukan'}]))
 const critical='Blocked → permission (Berkas tidak ditemukan)'
 const result=compactWarnings(['one','two','one','other',critical,'Corrupted'],refs)
 assert.deepEqual(result.warnings,[critical,'Corrupted'])
 assert.deepEqual(result.warningSummary.groups.map(x=>x.count),[2,1])
 assert.equal(result.warningSummary.total,6)
 assert.ok(result.warningSummary.requiresReview)
})
test('compact resume keeps gates, decisions, pending work and evidence',()=>{
 const raw={id:'T',pending:['T'],packages:[{decisions:['hold']}],evidence:{missing:2},projectReadiness:{state:'Blocked'},warnings:['verify']}
 const out=compactSummary(raw,'resume',new Map(),{blocked:true})
 for(const key of Object.keys(raw))assert.deepEqual(out[key],raw[key])
 assert.equal(out.integrity.blocked,true)
 assert.ok(out.fullTokens>0)
})
test('compact index retains file identity and counts',()=>{
 const r=compactIndex([1,2].map(i=>({source:'old/a.md:'+i,id:'D',tokens:i})),'index')
 assert.deepEqual(r.files,[{file:'old/a.md',id:'D',domain:undefined,tokens:3,parts:2}])
})
