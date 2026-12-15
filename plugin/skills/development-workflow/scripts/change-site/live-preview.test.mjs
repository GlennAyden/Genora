import assert from 'node:assert/strict'
import test from 'node:test'
import {resolve,join} from 'node:path'
import {previewInputs} from './live.mjs'

test('a Windows preview leaves the package without changing relative source, change, reference or model paths',()=>{
 const root=resolve('fake-install'),dir=join(root,'skills','workflow','scripts','site')
 const base=resolve('outside'),calls=[]
 const host={platform:'win32',cwd:()=>dir,chdir:path=>calls.push(path)}
 const rest=['--sync','--change','../review','--reference=./a=b.md','--model','ui.json','--advisories','list.json','--previous=archive']
 const original=rest.slice()
 assert.deepEqual(previewInputs('../project/.room',rest,dir,base,host),{
  src:resolve(dir,'../project/.room'),rest:['--sync','--change',resolve(dir,'../review'),
   '--reference='+resolve(dir,'a=b.md'),'--model',join(dir,'ui.json'),'--advisories',join(dir,'list.json'),'--previous='+join(dir,'archive')]})
 assert.deepEqual(rest,original)
 assert.deepEqual(calls,[base])
 assert.throws(()=>previewInputs('.', ['--model'],dir,base,host),/Expected a path/)
 assert.deepEqual(calls,[base])
})
test('previews outside the package and non-Windows commands retain their working directory',()=>{
 const root=resolve('fake-install'),dir=join(root,'skills','workflow','scripts','site')
 const unchanged={src:'.room',rest:['--reference','readme.md']}
 for(const [platform,cwd]of [['win32',root+'-other'],['linux',dir]]){
  const host={platform,cwd:()=>cwd,chdir:()=>assert.fail('unexpected directory change')}
  assert.deepEqual(previewInputs(unchanged.src,unchanged.rest,dir,resolve('runtime'),host),unchanged)
 }
})
