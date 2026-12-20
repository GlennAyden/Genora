import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {kit,kitPath} from './runtime-kit.mjs'
test('offline entry names cannot leave the isolated module tree',()=>{
 for(const name of ['a','/x','node_modules/../x','node_modules/.','node_modules/C:foo','node_modules/a\\b','node_modules/con.txt','node_modules//a'])assert.throws(()=>kitPath(name))
 assert.equal(kitPath('node_modules/@a/b/LICENSE'),'node_modules/@a/b/LICENSE')
})
test('install requires an independent digest before reading the archive',()=>{
 assert.throws(()=>kit({},['install','unknown']),/trusted digest/)
})

test('a truncated kit explains recovery and never enters publication',t=>{
 const temp=mkdtempSync(join(tmpdir(),'genora-partial-'))
 t.after(()=>rmSync(temp,{force:true,recursive:true}))
 const path=join(temp,'partial.kit')
 writeFileSync(path,Buffer.from([0,0,0]))
 let attempts=0
 assert.throws(()=>kit({nodeSupported:true,libc:'none'},['install',path,'--sha256','a'.repeat(64)],()=>attempts++),/Truncated kit.*complete copy.*SHA-256/)
 assert.equal(attempts,0)
})

test('damaged JSON and compressed entries stay unpublished with useful recovery steps',t=>{
 const root=mkdtempSync(join(tmpdir(),'genora-kit-'))
 t.after(()=>rmSync(root,{force:true,recursive:true}))
 const file=join(root,'sample.kit')
 const prefix=text=>{const data=Buffer.from(text),size=Buffer.alloc(4);size.writeUInt32BE(data.length);return Buffer.concat([size,data])}
 const spec={nodeSupported:true,libc:'none',version:'4.4.0',target:'test',lockHash:'test'}
 const header=prefix(JSON.stringify({format:'genora-runtime-1',target:'test',version:spec.version,lockHash:'test',node:'>=22.12',requiresNpm:false,packages:[],count:1}))
 const entry=prefix(JSON.stringify({name:'node_modules/sample/index.js',size:1024,bytes:3}))
 let count=0
 for(const data of [prefix('{'),prefix('null'),Buffer.concat([header,entry,Buffer.from([7,255,255])])]){
  writeFileSync(file,data)
  assert.throws(()=>kit(spec,['install',file,'--sha256','a'.repeat(64)],()=>count++),/Damaged kit .*Replace.*SHA-256/)
 }
 assert.equal(count,0)
})
