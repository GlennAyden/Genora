import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,rmSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {scanProject} from './scan-project.mjs'
import {recordedImportGate,importChecks} from './import-readiness.mjs'

const inv={revision:'r',delta:{previous:'r'},integrity:{state:'Healthy'},docs:[{id:'D'}]}
const fixture=()=>({schemaVersion:1,features:[{id:'F',docId:'D'}],screens:[{id:'S',featureIds:['F']}],content:{}})
function assess(m,source=inv,scan,release,completion){
 m.content.importChecks=importChecks(m,source)
 const report=recordedImportGate(m,source,[],scan,release,completion)
 const {aspects,diagnostics,counts}=report.assessment
 assert.equal(new Set(aspects.map(x=>x.key)).size,11)
 assert.equal(diagnostics.length,Object.values(counts).reduce((a,b)=>a+b,0))
 assert.ok(diagnostics.every(d=>d.issue&&d.action&&d.impact&&d.area&&d.code&&Array.isArray(d.locations)))
 return {report,diagnostics,counts,row:key=>aspects.find(a=>a.key===key)}
}
test('readable legacy pages can be fully source-mapped while structured import stays blocked',()=>{
 const m={content:{},screens:['S','T'].map(id=>({id,source:'src/page.jsx:3',evidence:'map'}))}
 const {report,row,diagnostics,counts}=assess(m,{docs:[{id:'D'}]})
 assert.equal(report.status,'blocked')
 assert.equal(row('screens').status,'complete')
 assert.match(row('screens').detail,/2 of 2.*0 linked/)
 assert.equal(row('documents').status,'legacy')
 assert.equal(row('sources').status,'not scanned')
 assert.equal(row('release').status,'Not assessed')
 assert.deepEqual(diagnostics.find(d=>d.code==='unmapped-screens').locations,['S','T'])
 assert.equal(counts.critical,4)
 assert.equal(row('api').status,'not established')
 assert.equal(counts.notApplicable,0)
 const web=assess({...m,capabilities:['web']},{docs:[]})
 assert.equal(web.row('api').status,'not applicable')
 assert.equal(web.counts.notApplicable,1)
})
test('build consumer in a test does not block traced import or approve execution and release',t=>{
 const root=mkdtempSync(join(tmpdir(),'genora-reads-'))
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 mkdirSync(join(root,'tests'))
 writeFileSync(join(root,'tests/smoke.test.mjs'),"test('start',async()=>{await import('../dist/server/start.js')})")
 const scan=scanProject(root)
 const {report,row,diagnostics}=assess(fixture(),inv,scan,{state:'Not ready',gates:[{status:'Incomplete'}]})
 assert.equal(report.status,'accepted')
 assert.equal(row('sources').status,'scanned')
 assert.equal(row('runtime').status,'not tested')
 assert.equal(row('release').status,'Not ready')
 assert.equal(row('build').status,'not verified')
 assert.deepEqual(diagnostics.find(d=>d.area==='build').locations,['tests/smoke.test.mjs'])
 writeFileSync(join(root,'index.js'),"import {a} from './missing.js';a()")
 writeFileSync(join(root,'unrelated.js'),"import './unreached.js'")
 const missing=assess(fixture(),inv,scanProject(root))
 assert.match(missing.row('sources').detail,/1 of 2 JS\/TS modules inspected/)
 assert.ok(missing.diagnostics.some(d=>d.code==='targeted-dependency-tracing'))
 assert.equal(missing.report.status,'review')
 assert.match(missing.diagnostics.find(d=>d.code==='source-not-found').locations[0],/^index.js/)
})
test('measured failures and metadata conflicts stay visible without changing the structure gate',()=>{
 const m=fixture()
 m.runs=[{id:'RUN',runtime:'browser'}]
 m.content.environmentResults=[{result:'failed',runId:'RUN'}]
 m.content.technical=[{point:32,items:[{id:'RUN',level:'issue'}]},{point:33,items:[{id:'REL',level:'verified'}]}]
 const {report,row,diagnostics}=assess(m,inv,undefined,{state:'Blocked'},{conflicts:[{id:'S'}]})
 assert.equal(row('runtime').status,'needs review')
 assert.equal(row('build').status,'recorded')
 assert.equal(report.status,'accepted')
 assert.equal(row('release').status,'Blocked')
 assert.deepEqual(diagnostics.find(d=>d.area==='runtime').locations,['RUN'])
 assert.deepEqual(diagnostics.find(d=>d.code==='conflicting-metadata').locations,['S'])
})
test('an incomplete or contract-only run cannot certify runtime',()=>{
 const m=fixture()
 m.runs=[{id:'R',runtime:'contract'}]
 m.content.environmentResults=[{runId:'R',result:'passed'}]
 m.content.technical=[{point:32,items:[{id:'R',level:'review'}]}]
 assert.equal(assess(m).row('runtime').status,'not tested')
 m.runs[0].runtime='browser'
 m.content.technical[0].items[0].level='verified'
 assert.equal(assess(m).row('runtime').status,'verified')
 m.content.environmentResults.push({result:'unknown'})
 assert.equal(assess(m).row('runtime').status,'not verified')
})
