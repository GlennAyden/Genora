import test from 'node:test'
import assert from 'node:assert/strict'
import {digest} from './public-media.mjs'
import {verifyFolder} from './public-gate.mjs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs'

test('final gate compares all approved bytes, rejects extra, missing, changed and sensitive output',t=>{
 const folder=mkdtempSync(join(tmpdir(),'gate-'))
 t.after(()=>rmSync(folder,{recursive:true,force:true}))
 const page='index.html',file=join(folder,page)
 const expected=new Map([[page,digest('Public')]])
 assert.throws(()=>verifyFolder(folder,expected),/Incomplete/)
 writeFileSync(file,'public')
 assert.throws(()=>verifyFolder(folder,expected),/changed/)
 writeFileSync(file,'Public')
 assert.equal(verifyFolder(folder,expected).files,1)
 const synthetic='sample@example.invalid'
 writeFileSync(file,synthetic)
 expected.set(page,digest(synthetic))
 assert.throws(()=>verifyFolder(folder,expected),/Sensitive/)
 writeFileSync(join(folder,'review.json'),'{}')
 assert.throws(()=>verifyFolder(folder,new Map()),/Unexpected/)
})
