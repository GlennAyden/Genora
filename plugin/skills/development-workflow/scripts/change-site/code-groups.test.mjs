import test from 'node:test'
import assert from 'node:assert/strict'
import {symbolGraph} from './symbol-graph.mjs'
import {codeGroups} from './code-groups.mjs'

const symbols=[...'abcdefhz'].map(id=>({id,path:id+'.ts',kind:'module',line:1}))
const links=['ab','bc','ca','de','ef','fd','bh','eh','ba']
const edges=rows=>rows.map(([from,to])=>({from,to,kind:'call',line:2}))
test('two cycles, shared service, isolated file and parallel call sites',()=>{
 const calls=edges(links)
 const graph=symbolGraph({symbols,calls})
 const before=JSON.stringify(graph.edges)
 const groups=codeGroups(graph)
 assert.equal(JSON.stringify(graph.edges),before)
 const find=id=>groups.find(g=>g.members.includes(id))
 assert.equal(find('a'),find('c'))
 assert.equal(find('d'),find('f'))
 assert.notEqual(find('a'),find('d'))
 assert.deepEqual(find('z').members,['z'])
 assert.ok(find('h').bridges.includes('h'))
 assert.deepEqual(codeGroups(symbolGraph({symbols:[...symbols].reverse(),calls:[...calls].reverse()})),groups)
 assert.deepEqual(codeGroups(symbolGraph({symbols,calls:[...calls,{...calls[0],line:5}]})),groups)
 const changed=codeGroups(symbolGraph({symbols,calls:edges([...links,'az'])}))
 assert.equal(changed.find(g=>g.members.includes('d')).id,find('d').id)
})
test('product boundaries and unknown direction cannot imply group membership',()=>{
 const graph=symbolGraph({symbols,calls:[...edges(['ab']),{...edges(['bc'])[0],directed:false}]})
 assert.equal(codeGroups(graph,p=>p==='a.ts'?'x':'y').length,symbols.length)
})

test('unrelated components in other products cannot alter local modularity',()=>{
 const rel=['ab','bc','bd','cd','de','ec']
 const other=['ij','kl','mn','op','qr']
 const one=symbols.slice(0,5)
 const more=[...other.join('')].map(id=>({id,path:id+'.ts',kind:'module',product:'other'}))
 const a=codeGroups(symbolGraph({symbols:one,calls:edges(rel)}))
 const b=codeGroups(symbolGraph({symbols:[...one,...more],calls:edges([...rel,...other,'bi'])}))
 assert.deepEqual(a,b.filter(g=>g.members.some(id=>'abcde'.includes(id))))
})

test('component inventory covers cycles, mixed modules, disconnected and empty inputs',t=>{
 const mixed=symbols.map((s,i)=>({...s,path:s.id+'.'+['kt','ts','py'][i%3]}))
 for(const [name,items,pairs,counts] of [
  ['labelled',symbols,links,[8,2,7,1,8]],
  ['mixed',mixed,links,[8,2,7,1,8]],
  ['no edges',mixed,[],[8,8,1,8,0]],
  ['empty',[],[],[0,0,0,0,0]]
 ]){
  const make=(symbols,calls)=>symbolGraph({symbols,calls}).summary
  const first=make(items,edges(pairs))
  assert.deepEqual(first,make([...items].reverse(),edges(pairs).reverse()))
  const {modules,components,largest,isolated,pairs:n,groups,bridges}=first.groupProfile
  assert.deepEqual([modules,components,largest,isolated,n],counts)
  assert.equal(groups,first.groups.length)
  assert.equal(bridges,new Set(first.groups.flatMap(g=>g.bridges)).size)
  t.diagnostic(JSON.stringify({name,profile:first.groupProfile,groups:first.groups}))
 }
})

import {writeFileSync,mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {scanProject} from './scan-project.mjs'
test('fixed mixed source repository yields repeatable module and bridge counts',t=>{
 const root=mkdtempSync(join(tmpdir(),'genora-groups-'))
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 for(const [file,source] of Object.entries({
  'main.ts':"import {sum} from './math';export function run(){return sum()}",
  'math.ts':'export function sum(){return 0}',
  'other.py':'def standalone(): return 1'
 }))writeFileSync(join(root,file),source)
 const measure=()=>scanProject(root).structure
 const summary=measure()
 assert.deepEqual(summary,measure())
 const {modules,largest,isolated,components}=summary.groupProfile
 assert.deepEqual([modules,largest,isolated,components],[3,2,1,2])
 t.diagnostic(JSON.stringify(summary))
})

import {groupingContext} from './code-groups.mjs'
test('one vote per kind, with independent storage and owner evidence',()=>{
 const context=groupingContext({features:[{id:'F'}],screens:['a','b'].map(id=>({source:id+'.ts',featureIds:['F']}))},{
  nodes:[{id:'T',kind:'table'},...['a','b'].map(id=>({id,source:id+'.ts:2'}))],
  edges:['a','b'].map(from=>({from,to:'T',kind:'storage',confidence:'observed'}))})
 for(const [kind,weight] of [['data',6],['ownership',7]]){
  const profile=symbolGraph({symbols,calls:edges(['ab'])},undefined,{[kind]:context[kind]}).summary.groupProfile
  assert.equal(profile.links[0].weight,weight)
  assert.deepEqual(profile.links[0].kinds,['call',kind])
 }
 const imports=Array.from({length:100},(_,i)=>({from:'a',to:'h',line:i+1}))
 const graph=symbolGraph({symbols,imports,calls:[...edges(['ab']),{from:'h',to:'b',confidence:'candidate'}]},undefined,context)
 assert.deepEqual(graph.summary.groupProfile.links,[
  {a:'a',b:'b',kinds:['call','data','ownership'],weight:9,features:['F'],tables:['T']},
  {a:'a',b:'h',kinds:['import'],weight:1}])
})

test('hierarchy partitions a connected region, names the weighting rule and leaves isolated modules alone',()=>{
 const graph=symbolGraph({symbols,calls:edges(links)})
 const {groups,groupProfile}=graph.summary
 const find=id=>groups.find(g=>g.members.includes(id))
 const parent=groupProfile.hierarchy.find(c=>c.id===find('a').component)
 assert.equal(parent.size,7)
 assert.deepEqual(new Set(parent.groups),new Set([find('a').id,find('h').id,find('e').id]))
 assert.notEqual(find('a').component,find('z').component)
 assert.match(groupProfile.method,/weighted modularity/)
 assert.deepEqual(groupProfile.hierarchy.flatMap(r=>r.groups).sort(),groups.map(r=>r.id).sort())
 const data=new Map([...'abcd'].map(id=>[id+'.ts',new Set(['ac','ad','bc','bd'].filter(s=>s.includes(id)))]))
 const tied=symbolGraph({symbols,calls:edges(['ab','cd','fh','fe','eh']),
  imports:edges(['ac','ad','bc','bd','df'])},undefined,{data})
 const large=tied.summary.groups.find(g=>g.members.includes('a'))
 assert.deepEqual(large.members,[...'abcd'])
 assert.equal(large.refinement.minimumWeight,4)
 assert.deepEqual(large.refinement.parts.map(p=>p.members),[['a','b'],['c','d']])
})

import {refineGroup} from './code-groups.mjs'
test('a large parent with weak joins splits only on supported internal ties',()=>{
 const adj=new Map([...'abcdef'].map(id=>[id,new Map()]))
 for(const [x,y,w] of ['ab4','bc4','cd1','de5','fe2','fa3','be1']){
  adj.get(x).set(y,+w)
  adj.get(y).set(x,+w)
 }
 const result=refineGroup([...'abcdef'],adj)
 assert.equal(result.minimumWeight,4)
 assert.deepEqual(result.parts.map(g=>g.members.join('')),['abc','de','f'])
 assert.equal(refineGroup([...'abcd'],adj),undefined)
})

test('a logging star does not vote unrelated clients into one feature. Shared service calls remain visible',()=>{
 const graph=symbolGraph({symbols,imports:edges(['az','bz','cz','dz','ez','fz']),calls:edges(links)})
 const {groups,groupProfile}=graph.summary
 assert.deepEqual(groups.find(g=>g.members.includes('z')).members,['z'])
 assert.notEqual(groups.find(g=>g.members.includes('b')),groups.find(g=>g.members.includes('e')))
 assert.equal(groupProfile.links.filter(l=>l.sharedImport).length,6)
 const find=id=>groupProfile.connectors.find(x=>x.id===id)
 assert.equal(find('h').role,'shared dependency')
 assert.deepEqual(find('h').active,['b','e'])
 assert.equal(find('z').role,'common import')
 assert.equal(graph.edges.filter(e=>e.kind==='import').length,6)
 const star=symbolGraph({symbols,imports:edges(['az','bz','cz','dz','ez','fz','hz'])})
 assert.equal(star.summary.groups.length,symbols.length)
 assert.equal(star.summary.groupProfile.isolated,0)
})

test('a common logger is excluded even from the partition denominator',()=>{
 const more=[...'ijklmn'].map(id=>({id,kind:'module',path:id+'.ts'}))
 const calls=edges(['ab','bc','bd','cd','de','ec','ij','jk','kl','lm','mn','ni'])
 const group=imports=>symbolGraph({symbols:[...symbols,...more],calls,imports}).summary.groups.map(g=>g.members)
 assert.deepEqual(group(edges(['az','bz','cz','iz','jz','kz'])),group([]))
})

test('membership proposals change independently from the approved boundaries and names',t=>{
 const root=mkdtempSync(join(tmpdir(),'group-owners-'))
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 const model={id:'P',features:[{id:'F',name:'Naskah'},{id:'G',name:'Katalog'}],
  screens:[{id:'S1',name:'One',route:'/one',source:'a.ts',featureIds:['F']},{id:'S2',name:'Two',route:'/two',source:'b.ts',featureIds:['G']}]}
 const original=structuredClone(model)
 writeFileSync(join(root,'a.ts'),'export function run(){return 1}')
 writeFileSync(join(root,'b.ts'),'export function sum(){return 2}')
 const first=scanProject(root,{model})
 writeFileSync(join(root,'a.ts'),"import {sum} from './b';export function run(){return sum()}")
 const after=scanProject(root,{previous:first,model})
 assert.deepEqual(model,original)
 assert.deepEqual(after.structure.groupProfile.owners,first.structure.groupProfile.owners)
 assert.equal(after.structure.groupProfile.owners.length,2)
 assert.equal(after.comparison.groups.count,2)
 assert.equal(after.structure.groups.length,1)
 assert.deepEqual(after.features.map(f=>[f.name,f.screenIds]),[['Naskah',['S1']],['Katalog',['S2']]])
 const reversed=scanProject(root,{model:{...model,screens:[...model.screens].reverse()},previous:after})
 assert.equal(reversed.comparison.groups.count,0)
})

test('a remote feature importing the same logger cannot move the b module',()=>{
 const calls=edges(['bc','cd','ef'])
 const project=rows=>symbolGraph({symbols,calls,imports:edges(rows)}).summary.groups.map(({id,members})=>({id,members}))
 assert.deepEqual(project(['ab','cd','az','ez','fz']),project(['ab','cd']))
})
