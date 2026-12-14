import {test} from 'node:test'
import assert from 'node:assert/strict'
import {helpFor} from './cli-help.mjs'

test('global help and direct preview work without runtime packages',()=>{
 const main=helpFor([])
 for(const form of [['help'],['--help'],['-h']])assert.equal(helpFor(form),main)
 for(const term of ['Read','Preview','Write','--debug','--source-here','profiles','doctor','example'])assert.ok(main.includes(term))
 assert.match(helpFor(['./app/.room','-h']),/--read-only/)
})
test('child help narrows a command group without intercepting ordinary arguments',()=>{
 for(const cmd of ['offline','lifecycle','content','context'])assert.match(helpFor([cmd,'--help']),new RegExp('node open.mjs '+cmd+' '))
 const audit=helpFor(['help','content','audit'])
 assert.equal(audit,helpFor(['content','audit','--help']))
 assert.match(audit,/--compact/)
 assert.doesNotMatch(audit,/content update/)
 assert.match(helpFor(['context','studio','-h']),/resume/)
 assert.match(helpFor(['content','checkpoint','restore','-h']),/restore/)
 for(const args of [['content','audit','.room'],['init','.room','help'],['./demo'],['--debug','doctor']])assert.equal(helpFor(args),null)
})
