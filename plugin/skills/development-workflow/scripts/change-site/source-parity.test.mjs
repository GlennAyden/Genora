import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,readFileSync,writeFileSync,symlinkSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {createHash} from 'node:crypto'
import {sourceParity} from './source-parity.mjs'

const sha=text=>createHash('sha256').update(text).digest('hex')
const record=(path,text,id='EV-1')=>({
 id,targetId:'SCR-1',kind:'source',revision:'0123456789abcdef',
 ref:'https://github.com/org/app/blob/0123456789abcdef/'+path+'#L1',sha256:sha(text)
})
function fixture(t,files){
 const root=mkdtempSync(join(tmpdir(),'source-parity-'))
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 for(const [path,content] of Object.entries(files))writeFileSync(join(root,path),content)
 return root
}
test('raw source hashes remain authoritative while text line ending equivalence is reported separately',t=>{
 const lf='\uFEFFok\nnext\n',win=lf.replaceAll('\n','\r\n')
 const files={'a file.ts':lf,'b.ts':win,'c.bin':'\0ok\n'}
 const root=fixture(t,files)
 const evidence=[record('a%20file.ts',win),record('b.ts',lf,'EV-2'),record('b.ts',win,'EV-3'),
  record('b.ts','ok\nnext\n','EV-4'),record('c.bin','\0ok\r\n','EV-5'),{kind:'unit'}]
 const before=structuredClone(evidence)
 const {items,counts}=sourceParity(root,Object.keys(files),{evidence})
 assert.deepEqual(items.map(x=>x.status),['equivalent','equivalent','exact','changed','changed'])
 assert.equal(items[1].normalized,sha(lf))
 assert.equal(items[1].actual,sha(win))
 assert.equal(items[0].revision,evidence[0].revision)
 assert.equal(counts.equivalent,2)
 assert.equal(readFileSync(join(root,'b.ts'),'utf8'),win)
 assert.deepEqual(evidence,before)
})
test('missing, conflicting and out of scope source evidence remains distinct',t=>{
 const root=fixture(t,{'large.ts':'x'.repeat(512*1024+1),'private.ts':'x'})
 symlinkSync(root,join(root,'alias'),process.platform==='win32'?'junction':'dir')
 const ref=record('a.ts','x')
 const evidence=[ref,{...ref,revision:'a'.repeat(40)},record('large.ts','x'),record('private.ts','x'),
  record('%2e%2e/a.ts','x'),record('alias/large.ts','x'),{...ref,ref:'https://example.org/api?secret=hidden'}]
 const data=sourceParity(root,['large.ts','alias/large.ts','private.ts'],{evidence})
 assert.deepEqual(data.items.map(r=>r.status),['missing','conflict','unreadable','unknown','unknown','unreadable','unknown'])
 assert.doesNotMatch(JSON.stringify(data),/hidden|private\.ts/)
 assert.equal(sourceParity(null,[],{evidence:[ref]}).items[0].status,'unknown')
 assert.deepEqual(sourceParity(null).items,[])
})
