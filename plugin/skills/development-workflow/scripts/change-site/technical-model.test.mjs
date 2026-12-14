import test from 'node:test'
import assert from 'node:assert/strict'
import {technical,controls,environments} from './technical.mjs'
import {technicalGroups,technicalSelection,technicalFocus,topicURL,technicalURL} from './technical-model.mjs'
import {exploreResults,projectMatchURL} from './explore-model.mjs'

const query=url=>new URLSearchParams(url)
const state={group:'6',query:'C & D'}
test('topic return preserves search origin and scoped runtime across All checks',()=>{
 const first=query('?view=Technical&point=32&target=W%2B1&explore_group=6&explore_q=runtime')
 const next=query(topicURL(query(topicURL(first)),35))
 assert.equal(technicalFocus(next),'32')
 assert.equal(next.get('explore_q'),'runtime')
 assert.equal(next.get('target'),null)
 assert.equal(query(topicURL(next,32)).get('target'),'W+1')
 const url=technicalURL(35,'A? &=#')
 assert.equal(technicalFocus(query(topicURL(query(projectMatchURL(url,state)),32))),'record:'+url)
})
test('Explore finds legacy aliases, languages and records in the technical scope',()=>{
 const m={content:{architecture:{languages:[{language:'Kotlin',checked:2,skipped:1,limits:'Static'}]}},controls:[{id:'C',area:'privacy',name:'Retention',result:'unknown'}]}
 m.content.technical=technical(m)
 const search=q=>exploreResults(m,[],{...state,query:q},{})
 for(const [term,n] of [['programming languages',31],['native apps',32],['devices and runtimes',32],['releases and distribution',33],['operations and recovery',35],['security and compliance',36]])
  assert.equal(search(term).list[0].point,String(n))
 assert.equal(search('Kotlin').links[0].href,technicalURL(31,'Kotlin'))
 assert.equal(search('Retention').links[0].href,technicalURL(36,'C'))
})
test('current metrics exclude history and retain untested targets and unresolved scopes',()=>{
 const t={platformId:'W',caseId:'C',device:'Desktop',environment:'qa'}
 const m={content:{environmentResults:[{...t,runId:'R',result:'passed'},{...t,platformId:'A',result:'untested'}]},
  runs:[{...t,id:'R',runtime:'contract',result:'passed'},{...t,id:'OLD',result:'failed'}]}
 m.content.technical=technical(m)
 const before=JSON.stringify(m)
 const view=extra=>technicalSelection(m,technicalGroups(m),query('?point=32&'+extra))
 assert.equal(view('').counts.unknown,2)
 assert.deepEqual(view('target=A').rows.map(x=>x.current.result),['untested'])
 assert.deepEqual(view('target=W').history.map(x=>x.id),['OLD'])
 assert.equal(view('target=X').rows.length,0)
 assert.ok(view('target=X').filter.missing)
 assert.equal(view('tech_status=verified').rows.length,0)
 assert.equal(view('tech_env=prod').rows.length,0)
 assert.equal(JSON.stringify(m),before)
})
test('configuration comparison never echoes assignments and records both directions',()=>{
 const rows=environments({environments:[{id:'A',keys:['K','OLD']},{id:'B',keys:['K','NEW'],compareTo:'A'},{id:'C',keys:['TOKEN: secret']}]})
 assert.deepEqual(rows[1].comparison,{same:['K'],baseline:'A',missing:['OLD'],extra:['NEW']})
 assert.doesNotMatch(JSON.stringify(rows),/secret/)
})
test('outdated or out-of-scope proof cannot confirm a control',()=>{
 const at='2025-01-01T00:00:00Z'
 const c={id:'C',area:'access',result:'pass',affectedIds:['A'],at,evidenceIds:['E']}
 const m={content:{evidenceState:{E:'Valid'},staleEvidence:['E']},controls:[c],evidence:[{id:'E',targetId:'C',at,kind:'manual',ref:'proof'}]}
 assert.equal(controls(m)[0].level,'review')
 m.content.staleEvidence=[]
 c.environmentId='missing'
 assert.equal(controls(m)[0].level,'review')
 delete c.environmentId
 assert.equal(controls(m)[0].level,'verified')
})
