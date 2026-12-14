import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {profiles} from './profiles.mjs'

const dir=import.meta.dirname
test('every schema capability has a focused starting point and valid init example',()=>{
 const choices=JSON.parse(readFileSync(new URL('./schema.json',import.meta.url),'utf8')).properties.capabilities.items.enum
 const list=profiles(dir)
 for(const name of choices){
  assert.ok(list.includes('  '+name+' · '))
  const detail=profiles(dir,[name])
  assert.ok(detail.includes('--capabilities '+name+'\n'))
  assert.match(detail,/\.md,/)
  assert.equal(detail.split('\n').filter(line=>line.includes(' · ')).length,1)
 }
})

test('platforms are distinct from capabilities and API projects can start without UI',()=>{
 assert.match(profiles(dir,['web']),/phone browser uses web/)
 assert.match(profiles(dir,['api']),/without screens/)
 assert.throws(()=>profiles(dir,['Android']),/profiles mobile/)
 assert.throws(()=>profiles(dir,['cli','web']),/Choose one/)
 assert.throws(()=>profiles(dir,['constructor']),/Choose one/)
})
