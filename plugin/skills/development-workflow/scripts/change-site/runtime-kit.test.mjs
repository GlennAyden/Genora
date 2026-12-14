import test from 'node:test'
import assert from 'node:assert/strict'
import {kit,kitPath} from './runtime-kit.mjs'
test('offline entry names cannot leave the isolated module tree',()=>{
 for(const name of ['a','/x','node_modules/../x','node_modules/.','node_modules/C:foo','node_modules/a\\b','node_modules/con.txt','node_modules//a'])assert.throws(()=>kitPath(name))
 assert.equal(kitPath('node_modules/@a/b/LICENSE'),'node_modules/@a/b/LICENSE')
})
test('install requires an independent digest before reading the archive',()=>{
 assert.throws(()=>kit({},['install','unknown']),/trusted digest/)
})
