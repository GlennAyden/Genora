import test from 'node:test'
import assert from 'node:assert/strict'
import {registryModel,sources,trace,sorted,matches} from './registry-model.mjs'
import {registryTab,registryPage,readRegistry,registryURL} from './registry-tools.mjs'
import {exploreResults,readExplore,exploreURL,signals} from './explore-model.mjs'
import {selectedTool} from './directory.mjs'
const entries=[
 {id:'FEAT-1',type:'features',name:'Loans',source:'product.md'},
 {id:'API-001',type:'endpoints',source:'api.md',code:'loan.ts',codeFiles:['loan.ts']},
 {id:'app',type:'implementations',source:'api.md'},
 {id:'native',type:'targets'},
 {id:'unit',type:'cases'},
 {id:'other',type:'cases'}
]
const links=[['app','API-001'],['app','native'],['API-001','FEAT-1'],['unit','app'],['FEAT-1','API-001']].map(([from,to])=>({from,to,field:'reference'}))
const m={content:{registry:{entries,links,previous:'v1',delta:{added:['app'],changed:['app','API-001'],removed:['old'],impacted:['app','unit']}}}}
const model=registryModel(m)
test('the Data category resolves a known ID to its existing canonical record without broadening favorites',()=>{
 const hits=group=>exploreResults(m,[],{query:'api-001',group},{favorites:[]}).links
 assert.deepEqual(hits('1'),hits(''))
 assert.match(hits('1')[0].href,/Integration.*API-001/)
 assert.deepEqual(hits('favorites'),[])
})
test('return path restores the Data filter without leaving a stale topic in Explore',()=>{
 const p=new URLSearchParams('point=02&explore_group=1&explore_q=API&rg_depth=2&rg_sort=-count&rg_platform=native&rg_file=a%2Bb&rg_kind=cases')
 const detail=new URLSearchParams(registryURL(p,'app','app'))
 const next=new URLSearchParams(registryURL(detail,'API-001'))
 assert.equal(registryPage(next),'02')
 const back=new URLSearchParams(registryURL(next))
 for(const [key,value] of p)assert.equal(back.get(key),value)
 const explore=new URLSearchParams(exploreURL(readExplore(back),registryPage(back)))
 assert.equal(explore.has('point'),false)
 assert.equal(explore.get('explore_focus'),'02')
 assert.equal(readExplore(explore).group,'1')
 assert.ok(!selectedTool('Jelajah',explore))
 assert.equal(registryPage(new URLSearchParams()),'01')
 assert.equal(readRegistry(new URLSearchParams(registryTab(p,'02','a&b'))).center,'a&b')
})
test('paths group unique owner and linked source per record, IDs sort without mutating the registry',()=>{
 assert.equal(sources(entries).find(x=>x[0]==='loan.ts')[1].length,1)
 assert.equal(sources(entries).find(x=>x[0]==='api.md')[1].length,2)
 assert.equal(sorted(entries,'-count',model)[0].id,'API-001')
 assert.equal(entries[0].id,'FEAT-1')
 assert.ok(matches(model,entries[1],{q:'Loan.ts',status:'Modified'}))
})
test('revision groups are disjoint and incomplete snapshots do not invent additions',()=>{
 assert.deepEqual(['app','API-001','unit','old','other'].map(model.state),['Added','Modified','Affected','Removed','Unchanged'])
 assert.equal(registryModel({content:{registry:{entries}}}).state('app'),'Not compared')
 assert.equal(registryModel({content:{registry:{entries,previous:'old',delta:{changed:['app']}}}}).state('app'),'New or changed')
})
test('incoming, outgoing, bounded cycles, connecting paths, target filters and isolated nodes',()=>{
 const run=(o={})=>trace(model,{center:'API-001',depth:1,dir:'both',...o})
 assert.equal(run({dir:'in'}).edges.length,2)
 assert.equal(run({dir:'out'}).edges.length,1)
 assert.equal(run({depth:3}).edges.length,5)
 assert.deepEqual(run({type:'cases',depth:2}).ids,['API-001','app','unit'])
 assert.deepEqual(run({platform:'native'}).ids,['API-001','app'])
 assert.equal(run({center:'other'}).edges.length,0)
})
test('fallback reports missing index, unresolved links, duplicate IDs and canonical health findings',()=>{
 assert.equal(registryModel({}).available,false)
 const data={content:{registry:{entries:entries.concat(entries[0]),links:[{from:'unit',to:'missing'}]}}}
 assert.equal(registryModel(data).issues.length,2)
 const health={content:{health:{groups:[{name:'Integrity',items:[{message:'Review index'}]}]},registry:{issues:['same issue']}}}
 assert.equal(signals(health)['04'],'1 index warning')
 assert.equal(registryModel(health).issues.length,1)
})
