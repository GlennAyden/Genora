import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,readFileSync,existsSync,readdirSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {spawnSync} from 'node:child_process'
import {mkdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
const build=fileURLToPath(new URL('build.mjs',import.meta.url))
test('public export uses only approved pages, with no workspace metadata, hidden aliases or raw links',t=>{
 const dir=mkdtempSync(join(tmpdir(),'genora-public-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const src=join(dir,'.room'),out=join(dir,'site'),plan=join(dir,'plan.json')
 mkdirSync(src)
 const write=(name,s)=>writeFileSync(join(src,name),s)
 write('product.md','---\nowner: PRIVATE13X\n---\n# Public\n\n[Next](engineering.md) [Separate](notes.md)\n\n~~~genora-data\n{"title":"PRIVATE13X"}\n~~~')
 write('engineering.md','# Next\n\nText selected')
 write('notes.md','# PRIVATE13X')
 write('review.json','{"note":"PRIVATE13X"}')
 write('studio.json','{"title":"PRIVATE13X"}')
 const run=(...options)=>spawnSync(process.execPath,[build,'--source',src,...options],{encoding:'utf8'})
 const preview=run('--export-preview')
 assert.equal(preview.status,0,preview.stderr)
 const documents=JSON.parse(preview.stdout).documents.filter(d=>d.path!=='notes.md')
 writeFileSync(plan,JSON.stringify({version:1,profile:'public',documents,assets:[],links:[]}))
 const args=['--out',out,'--plan',plan]
 assert.notEqual(run(...args,'--include-usage').status,0)
 const result=run(...args)
 assert.equal(result.status,0,result.stderr)
 assert.equal(existsSync(join(out,'studio.html')),false)
 const home=readFileSync(join(out,'index.html'),'utf8')
 assert.match(home,/href="doc-1.html"/)
 assert.match(home,/unavailable-reference/)
 for(const f of readdirSync(out,{recursive:true}).filter(n=>/\.(html|js|json)$/.test(n))){
  assert.doesNotMatch(readFileSync(join(out,f),'utf8'),/PRIVATE13X|notes\.md/)
 }
 const index=JSON.parse(readFileSync(join(out,'assets/documents.js'),'utf8').slice(15))
 assert.equal(index.items.length,2)
 assert.match(JSON.stringify(index),/Text selected/)
 write('product.md','# Changed')
 const other=join(dir,'fresh')
 assert.notEqual(run('--out',other,'--plan',plan).status,0)
 assert.equal(existsSync(other),false)
})

test('internal plans use original Markdown images, matching CLI and the later public build',t=>{
 const root=mkdtempSync(join(tmpdir(),'genora-image-'))
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 const src=join(root,'.room'),out=join(root,'internal')
 mkdirSync(src)
 writeFileSync(join(src,'product.md'),'# Page\n\n![Sample](proof.png)')
 writeFileSync(join(src,'proof.png'),readFileSync(new URL('demo/home-Desktop-Default-A.png',import.meta.url)))
 const run=(...args)=>spawnSync(process.execPath,[build,'--source',src,...args],{encoding:'utf8'})
 const expected=JSON.parse(run('--export-preview').stdout)
 assert.equal(expected.documents[0].assets[0].path,'proof.png')
 const result=run('--out',out)
 assert.equal(result.status,0,result.stderr)
 const model=JSON.parse(readFileSync(join(out,'studio.html'),'utf8').match(/<script id="data" type="application\/json">([^<]+)/)[1])
 assert.deepEqual(model.sharing.documents,expected.documents)
})
