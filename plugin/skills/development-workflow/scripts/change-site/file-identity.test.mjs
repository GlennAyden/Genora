import assert from 'node:assert/strict'
import test from 'node:test'
import {sameIdentity} from './file-identity.mjs'
test('zero Windows volume from path and real volume from open handle require matching creation and inode',()=>{
 for(const a of [{dev:0,ino:188,birthtimeMs:13},{dev:0n,ino:99n,birthtimeNs:111n}]){
  const b={...a,dev:typeof a.dev==='bigint'?87n:87}
  assert.ok(sameIdentity(a,b,'win32'))
  assert.ok(sameIdentity(b,a,'win32'))
  assert.ok(!sameIdentity(a,b,'linux'))
  assert.ok(!sameIdentity({...a,dev:19},b,'win32'))
  assert.ok(!sameIdentity({...a,ino:5},b,'win32'))
  assert.ok(!sameIdentity({...a,birthtimeNs:1n,birthtimeMs:1},b,'win32'))
  assert.ok(!sameIdentity({...a,birthtimeNs:undefined,birthtimeMs:undefined},b,'win32'))
  assert.ok(!sameIdentity(null,b,'win32'))
 }
})

import {pathInfo,handleInfo} from './file-identity.mjs'
import {openSync,closeSync} from 'node:fs'
test('NTFS file references retain integer precision and do not alias adjacent IDs',()=>{
 const file=import.meta.filename,fd=openSync(file,'r')
 try{
  const a=pathInfo(file),b=handleInfo(fd)
  assert.ok(sameIdentity(a,b))
  assert.equal(typeof a.size,'number')
  assert.equal(typeof a.nlink,'number')
  if(process.platform==='win32')assert.equal(typeof a.ino,'bigint')
  const id=2n**54n
  assert.ok(!sameIdentity({dev:0n,ino:id,birthtimeNs:4n},{dev:7n,ino:id+1n,birthtimeNs:4n},'win32'))
  assert.ok(sameIdentity({dev:0n,ino:id,birthtimeNs:4n},{dev:7n,ino:id,birthtimeNs:4n},'win32'))
 }finally{closeSync(fd)}
})
