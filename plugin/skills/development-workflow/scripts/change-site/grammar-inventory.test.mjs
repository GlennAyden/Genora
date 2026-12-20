import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {Parser,Language} from 'web-tree-sitter'
import {grammarFiles} from './grammar-inventory.mjs'

test('every packaged grammar has locked provenance, valid bytes and compatible ABI offline',async t=>{
 const read=file=>readFileSync(new URL(file,import.meta.url))
 const spec=JSON.parse(read('scanner-distribution.json'))
 assert.deepEqual(Object.keys(spec.grammars).sort(),grammarFiles)
 await Parser.init()
 const parser=new Parser()
 try{
  for(const file of grammarFiles){
   const body=read(file),meta=spec.provenance[file]
   assert.equal(createHash('sha256').update(body).digest('hex'),spec.grammars[file])
   assert.ok(meta.version&&meta.revision&&meta.license&&meta.integrity)
   const lang=await Language.load(body)
   parser.setLanguage(lang)
   const tree=parser.parse('')
   assert.ok(tree.rootNode)
   tree.delete()
   t.diagnostic(file+' '+meta.version+' ABI '+lang.abiVersion)
  }
 }finally{parser.delete()}
})

import {mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {pathToFileURL} from 'node:url'
import {grammarLoader} from './grammar-loader.mjs'
import {extractLanguages} from './language-symbols.mjs'
import {scanBudget} from './scan-budget.mjs'
test('unused grammars are not loaded and changed bytes fail only the affected language in a mixed pass',async t=>{
 const folder=mkdtempSync(join(tmpdir(),'genora-grammar-test-'))
 t.after(()=>rmSync(folder,{recursive:true,force:true,maxRetries:3}))
 const loader=grammarLoader(pathToFileURL(join(folder,'index')))
 const called=[]
 const load=name=>{called.push(name);return loader(name)}
 writeFileSync(join(folder,'tree-sitter-python.wasm'),readFileSync(new URL('tree-sitter-python.wasm',import.meta.url)))
 writeFileSync(join(folder,'tree-sitter-kotlin.wasm'),'changed')
 const files=new Map([['one.py','def f(): pass\n']])
 const {caps}=scanBudget()
 const single=await extractLanguages(files,caps,load)
 assert.deepEqual(called,['python'])
 assert.deepEqual(single.loaded,['python'])
 files.set('bad.kt','fun f()=1\n')
 files.set('two.py','def g(): pass\n')
 const mixed=await extractLanguages(files,caps,load)
 assert.deepEqual(mixed.loaded,['python'])
 assert.deepEqual(mixed.unavailable,['kotlin'])
 assert.deepEqual(mixed.parts.map(p=>p.path),['one.py','two.py'])
 assert.equal(mixed.parseCount,2)
 await assert.rejects(loader('../unknown'),/Unlisted/)
})
