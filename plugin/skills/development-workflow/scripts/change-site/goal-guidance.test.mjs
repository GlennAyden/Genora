import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const file=path=>readFileSync(new URL('../../references/'+path,import.meta.url),'utf8')
test('development entry exposes the six stages and the draft contains no speculative graph',()=>{
 const guide=file('Goal-Driven.md')
 assert.equal(guide.match(/^## /gm).length,6)
 const review=guide.split('## Feature Completeness Review')[1].split('## Technical')[0]
 const tables=review.split('\n\n').filter(p=>p.startsWith('|'))
 assert.deepEqual(tables.map(p=>p.trim().split('\n').length-2),[12,5])
 for(const category of ['Required','Recommended','Optional','Deferred'])assert.ok(review.includes(category))
 const draft=file('templates/changes/01-proposal.md')
 assert.match(draft,/Status: Draft/)
 assert.doesNotMatch(draft,/~~~mermaid/)
 assert.match(file('../SKILL.md'),/Goal-Driven.md/)
})
