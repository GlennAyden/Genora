import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,mkdirSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {sourceScope} from './project-scope.mjs'

test('legacy source preview is bounded and local only',t=>{
 const dir=mkdtempSync(join(tmpdir(),'scope-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const root=join(dir,'.room')
 mkdirSync(root)
 const folder=join(dir,'docs/perubahan/p')
 mkdirSync(folder,{recursive:true})
 for(const file of ['01-proposal.md','../loose.md','../../guide.md','.hidden.md','secret.md','notes.sql'])writeFileSync(join(folder,file),'private contents')
 const args=[{root,manifest:{rows:[{path:'INDEX.md'}]}},{},{revision:'content'},{newProject:true}]
 const data=sourceScope(...args)
 assert.deepEqual(data.external,{notes:['docs/perubahan/loose.md'],references:['docs/guide.md'],packages:[{path:'docs/perubahan/p',files:['01-proposal.md']}],partial:false})
 assert.equal(data.schema,null)
 assert.equal(data.baseline,null)
 const exported=sourceScope(...args,false)
 assert.ok(!exported.external&&!exported.git)
 assert.deepEqual(exported.documents,['INDEX.md'])
})

import {featureCandidates} from './feature-candidates.mjs'
test('candidates connect unmapped screens, requirement labels and actions without mutating the model',()=>{
 const m={features:[{id:'F1'}],screens:[{id:'s',route:'/login',requirement:'R2',actions:[{api:'Get session'}]},
  {id:'s2',route:'/admin/sign-in'},{id:'s3',route:'/login',featureIds:['F1']},{id:'s4',route:'/sign-in'}],requirements:[{id:'R2'},{id:'R3'}]}
 const initial=structuredClone(m)
 assert.deepEqual(featureCandidates(m),[
  {key:'Authentication',screens:['s','s4'],requirements:['R2'],operations:['Get session']},
  {key:'/admin/auth',screens:['s2'],requirements:[],operations:[]},
  {key:'R3',screens:[],requirements:['R3'],operations:[]}])
 assert.deepEqual(initial,m)
})

import {screenEvidence} from './design-review.mjs'
test('legacy code proof, pending work, runtime, and visual verification remain distinct',()=>{
 const s={id:'login',status:'Done',evidence:'route in local commit',source:'src/Router.jsx',views:[{device:'mobile'}]}
 const m={screens:[s,{...s,id:'account',status:'In progress'},{...s,id:'flow',source:'02-plan.md'}]}
 assert.deepEqual(screenEvidence(m),{screens:3,sourceMapped:2,code:1,design:0,prototype:0,implemented:0,runtime:0,visual:0})
 assert.equal(s.status,'Done')
})

import MarkdownIt from 'markdown-it'
import {selectDocuments,inspectLinks} from './document-selection.mjs'
test('scope selection and diagnostic reasons agree with static export without attaching SQL',t=>{
 const dir=mkdtempSync(join(tmpdir(),'links-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const root=join(dir,'.room'),pack=join(dir,'legacy')
 mkdirSync(root);mkdirSync(pack)
 writeFileSync(join(root,'INDEX.md'),'# Local')
 writeFileSync(join(dir,'README.md'),'# Outside')
 writeFileSync(join(dir,'db.sql'),'excluded')
 for(const name of ['02-requirements','03-investigation','04-design','05-plan','06-validation','07-summary'])writeFileSync(join(pack,name+'.md'),'# '+name)
 writeFileSync(join(pack,'01-brief.md'),'# Change\n[external](../README.md) [missing](../none.md) [SQL](../db.sql)')
 const select=(assets,reference=[])=>{
  const data=selectDocuments(new MarkdownIt(),root,{change:[pack],reference,assets})
  inspectLinks(data.documents,data.localLink)
  return [...data.warnings]
 }
 const assets=new Map(),warnings=select()
 assert.deepEqual(select(assets),warnings)
 assert.equal(warnings.length,3)
 assert.match(warnings.join('\n'),/--reference/)
 assert.match(warnings.join('\n'),/Lampiran/)
 assert.match(warnings.join('\n'),/tidak ditemukan/)
 assert.equal(assets.size,0)
 assert.equal(select(undefined,[join(dir,'README.md')]).length,2)
 assert.throws(()=>select(undefined,[join(dir,'db.sql')]))
})

import {resolvePage} from './document-pages.mjs'
test('legacy double-dash anchors need a single matching heading',()=>{
 const headings=new Map([['intro-flow','Intro — Flow']])
 const go=()=>resolvePage({headings},null,'','','#intro--flow','link')
 assert.equal(go().href,'#intro-flow')
 headings.set('intro-flow-1','Intro — Flow')
 assert.throws(go,/Bagian tujuan/)
})
