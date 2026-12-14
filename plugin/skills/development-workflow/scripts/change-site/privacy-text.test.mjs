import test from 'node:test'
import assert from 'node:assert/strict'
import {privacyIssues} from './privacy-text.mjs'

test('public preflight emits one category per line without copying values',()=>{
 const sample=['# Contacts','simulated@example.invalid, another@example.invalid',
  'Mobile +62 812-3456-7890','NIK: 1234567890123456','"api_key": "sample-only-value"',
  '-----BEGIN PRIVATE KEY-----','Authorization: Bearer demo-only-placeholder']
 assert.deepEqual(privacyIssues(sample.join('\r\n')),[
  'Email address','Possible phone number','Possible identity number',
  'Possible credential','Possible credential','Possible credential'
 ].map((category,i)=>({category,line:i+2,blocking:true})))
})
test('phone and identity rules support grouped digits and explicit labels',()=>{
 for(const sample of ['081234567890','+1 (202) 555-0123','Tel: 212-555-1234','1234 5678 9012 3456','Paspor A1234567']){
  assert.equal(privacyIssues(sample).length,1)
 }
})
test('common public metadata and empty credentials stay clear',()=>{
 assert.deepEqual(privacyIssues([
  'Genora 4.1.0 · 14 December 2026 · 2026-12-14T08:12:00Z',
  'CHG-20261214-metadata FEAT-081234567890 DOC-1234567890123456',
  'sha256: '+'0123456789abcdef'.repeat(4),
  'token: <redacted> password: **** api_key: ${API_KEY}',
  'No credentials retained. See docs/2026-12-14.'
 ].join('\n')),[])
})
