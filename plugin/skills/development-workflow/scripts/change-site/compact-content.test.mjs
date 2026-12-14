import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,writeFileSync,existsSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {spawnSync} from 'node:child_process'
import {tokens} from './context-lib.mjs'
import {compactLookup,compactAudit} from './compact-content.mjs'

const risks={staleEvidence:['OLD'],findings:[{state:'Open',id:'BUG',blocking:true},{id:'OK',state:'Closed',blocking:true}],
 environmentResults:[{required:true,result:'failed',platform:'iOS'},{required:true,result:'passed',platform:'web'}]}
test('compact lookup shows one hop, types and exact totals without hiding project risks',()=>{
 const nodes=[{id:'S',type:'screens'},{id:'A',type:'actions'},{id:'D',type:'documents'}]
 const result={id:'F',related:nodes,links:[{from:'F',to:'S'},{from:'S',to:'A'},{from:'D',to:'F'}]}
 const inv={revision:'r',entries:nodes,integrity:{blocked:true},warnings:['inspect source']}
 const direct=compactLookup(result,inv,risks)
 assert.deepEqual(direct.related.map(x=>x.id),['S','D'])
 assert.deepEqual(direct.totals,{related:3,links:3,directRelated:2,directLinks:2})
 const filtered=compactLookup(result,inv,risks,'screens')
 assert.deepEqual(filtered.links,[result.links[0]])
 assert.deepEqual(filtered.related,[nodes[0]])
 assert.ok(filtered.partial&&filtered.integrity.blocked)
 assert.deepEqual(filtered.staleEvidence,['OLD'])
 assert.deepEqual(filtered.openBlockers.map(x=>x.id),['BUG'])
 assert.deepEqual(filtered.unmetRequiredResults.map(x=>x.platform),['iOS'])
 assert.deepEqual(filtered.warnings,inv.warnings)
 assert.throws(()=>compactLookup(result,inv,risks,'__proto__'),/Unknown entity type/)
 assert.equal(result.links.length,3)
})
test('audit sections retain integrity, readiness and evidence and reject inherited properties',()=>{
 const raw={integrity:{blocked:true},projectReadiness:{state:'Blocked'},warnings:['check'],testing:{cases:[]},assets:{items:[]},...risks}
 const data=compactAudit(raw,new Map(),'testing')
 assert.deepEqual(data.testing,raw.testing)
 assert.equal(data.assets,undefined)
 assert.deepEqual(data.integrity,raw.integrity)
 assert.deepEqual(data.projectReadiness,raw.projectReadiness)
 assert.deepEqual(data.staleEvidence,raw.staleEvidence)
 for(const key of ['constructor','__proto__','architecture',''])assert.throws(()=>compactAudit(raw,new Map(),key),/unavailable audit section/)
})
test('compact CLI is opt-in and read-only for legacy sources and counts the selected payload',t=>{
 const home=mkdtempSync(join(tmpdir(),'genora-compact-'))
 t.after(()=>rmSync(home,{recursive:true,force:true}))
 const root=join(home,'docs')
 mkdirSync(root)
 writeFileSync(join(root,'INDEX.md'),'# Legacy\n')
 writeFileSync(join(root,'studio.json'),JSON.stringify({title:'Legacy',screens:[{id:'login',name:'Sign in'}]}))
 const run=(mode,...args)=>{
  const r=spawnSync(process.execPath,['content.mjs',mode,root,...args],{cwd:import.meta.dirname,encoding:'utf8',env:{...process.env,USERPROFILE:home,HOME:home}})
  assert.equal(r.status,0,r.stderr)
  return JSON.parse(r.stdout)
 }
 const old=run('lookup','login')
 assert.equal(old.totals,undefined)
 const {scopeTokens,...compact}=run('lookup','login','--compact')
 assert.equal(compact.id,old.id)
 assert.equal(compact.totals.links,old.links.length)
 assert.equal(scopeTokens,tokens(JSON.stringify(compact)))
 const audit=run('audit','--compact','--section','testing')
 assert.ok(audit.testing&&audit.coverage&&audit.integrity)
 assert.equal(audit.passports,undefined)
 assert.equal(existsSync(join(root,'.genora')),false)
})
