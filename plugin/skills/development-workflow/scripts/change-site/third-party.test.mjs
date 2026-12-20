import test from 'node:test'
import assert from 'node:assert/strict'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {verifyFolder} from './public-gate.mjs'
import {bundleNotices,notices,noticeName} from './third-party.mjs'
import {sha} from './runtime-check.mjs'
import {kit} from './runtime-kit.mjs'

function fixture(t){
 const base=mkdtempSync(join(tmpdir(),'genora-notices-'))
 t.after(()=>rmSync(base,{recursive:true,force:true,maxRetries:3}))
 const lock={packages:{}}
 function pkg(name,version,text){
  const key='node_modules/'+name
  const path=join(base,key)
  mkdirSync(path,{recursive:true})
  lock.packages[key]={version}
  writeFileSync(join(path,'package.json'),JSON.stringify({name,version,license:'MIT',privateNote:'local-only'}))
  if(text)writeFileSync(join(path,'license'),text)
  writeFileSync(join(base,'package-lock.json'),JSON.stringify(lock))
  return join(path,'index.js')
 }
 return {base,lock,pkg}
}
test('export notices cover contributed bundles once, preserve attribution and omit local paths',t=>{
 const {base,pkg}=fixture(t)
 const main=pkg('@example/widget','1.2.3','Original author <credits@example.invalid>')
 const other=pkg('layout','2.0.0')
 const unused=pkg('unused','3.0.0','excluded')
 const inputs={[main]:{bytesInOutput:1},[unused]:{bytesInOutput:0},[join(base,'site.js')]:{bytesInOutput:42}}
 const reader={outputs:{page:{inputs}}}
 const studio={outputs:{extra:{inputs:{[other]:{bytesInOutput:12},...inputs}}}}
 const {text,summary}=bundleNotices(base,[reader,studio])
 assert.equal(summary.packages,2)
 assert.deepEqual(summary.gaps,['layout@2.0.0'])
 assert.equal(text.split('@example/widget@1.2.3').length,2)
 assert.ok(text.includes('Original author <credits@example.invalid>'))
 assert.ok(!text.includes(base))
 assert.doesNotMatch(text,/unused|excluded|local-only/)
 const out=join(base,'public')
 mkdirSync(out)
 const expected=new Map([[noticeName,summary.sha256]])
 writeFileSync(join(out,noticeName),text)
 assert.equal(verifyFolder(out,expected).files,1)
 writeFileSync(join(out,noticeName),'changed')
 assert.throws(()=>verifyFolder(out,expected),/changed/)
})
test('altered, unrecognized or sensitive package notices do not enter exports',t=>{
 const {base,pkg,lock}=fixture(t)
 pkg('test','1.0.0','api_key = syntheticMarker')
 const key='node_modules/test'
 assert.throws(()=>notices(base,lock,[key]),/sensitive/)
 assert.throws(()=>notices(base,lock,['node_modules/other']),/Unrecognized/)
 lock.packages[key].version='1.0.1'
 assert.throws(()=>notices(base,lock,[key]),/lockfile/)
})
test('offline kit validates embedded notice hashes and keeps earlier kits readable',t=>{
 const {base}=fixture(t)
 const file=join(base,'runtime.kit')
 const spec={target:'target',version:'1.0.0',lockHash:'sample',nodeSupported:true}
 const bytes=Buffer.from('Copyright Example')
 const encoded=value=>{
  const data=Buffer.from(JSON.stringify(value)),size=Buffer.alloc(4)
  size.writeUInt32BE(data.length)
  return Buffer.concat([size,data])
 }
 function write(name,notices){
  const header={...spec,format:'genora-runtime-1',node:'>=22.12',requiresNpm:false,packages:[],count:1,notices}
  const entry={name,size:bytes.length,bytes:bytes.length,sha256:sha(bytes)}
  writeFileSync(file,Buffer.concat([encoded(header),encoded(entry),bytes]))
 }
 const inspect=()=>kit(spec,['inspect',file])
 write('node_modules/test/LICENSE')
 assert.equal(inspect().notices,undefined)
 const path='node_modules/'+noticeName
 write(path,{path,sha256:sha(bytes)})
 assert.equal(inspect().notices.sha256,sha(bytes))
 write(path,{path,sha256:sha('invalid')})
 assert.throws(inspect,/Invalid kit notices/)
})
test('shared repository attribution requires a matching license in the same output',t=>{
 const {base,pkg,lock}=fixture(t)
 const binary='node_modules/@esbuild/win32-x64',source='node_modules/esbuild'
 pkg('esbuild','0.28.2','MIT License\nCopyright (c) 2020 Evan Wallace')
 pkg('@esbuild/win32-x64','0.28.2')
 for(const key of [source,binary]){
  lock.packages[key].license='MIT'
  writeFileSync(join(base,key,'package.json'),JSON.stringify({
   name:key.slice('node_modules/'.length),version:'0.28.2',license:'MIT',
   repository:{url:'git+https://github.com/evanw/esbuild.git'}
  }))
 }
 assert.deepEqual(notices(base,lock,[binary]).summary.gaps,['@esbuild/win32-x64@0.28.2'])
 const {text,summary}=notices(base,lock,[binary,source])
 assert.deepEqual(summary.gaps,[])
 assert.match(text,/See esbuild@0.28.2 in these notices/)
})

test('include the LICENSE-MIT.txt filename used by punycode.js in offline kits',t=>{
 const {base,pkg,lock}=fixture(t)
 pkg('punycode.js','2.3.1')
 writeFileSync(join(base,'node_modules/punycode.js/LICENSE-MIT.txt'),'Original notice')
 const {summary,text}=notices(base,lock,['node_modules/punycode.js'])
 assert.deepEqual(summary.gaps,[])
 assert.match(text,/Original notice/)
})

test('scanner search bundles require verified credits and fail closed on missing attribution',t=>{
 const {base,pkg}=fixture(t)
 const dependency=pkg('demo','1.0.0','example')
 const inputs={[dependency]:{bytesInOutput:1},[join(base,'code-search.mjs')]:{bytesInOutput:10}}
 const meta=[{outputs:{'bundle.js':{inputs}}}]
 const raw='Scanner attribution'
 writeFileSync(join(base,'scanner-distribution.json'),JSON.stringify({notice:sha(raw)}))
 assert.throws(()=>bundleNotices(base,meta),/scanner attribution/i)
 writeFileSync(join(base,'SCANNER-NOTICES.md'),raw)
 const shipped=bundleNotices(base,meta)
 assert.ok(shipped.text.includes(raw))
 assert.equal(shipped.summary.sha256,sha(shipped.text))
 writeFileSync(join(base,'SCANNER-NOTICES.md'),'different')
 assert.throws(()=>bundleNotices(base,meta),/attribution mismatch/)
})
