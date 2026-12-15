import test from 'node:test'
import assert from 'node:assert/strict'
import {browserResponses} from './scan-browser-response.mjs'

const file='tests/e2e/example.test.ts'
const fixture='import { expect, test, type Page } from "../helpers/browser-fixture";'
const head='test("check", async ({ page, context }) => {'
const wait='const pending = page.waitForResponse((reply) => reply.url().endsWith("/api/books") && reply.request().method() === "GET");'
const assertion='expect((await pending).ok()).toBe(true);'
const hints=(...rows)=>browserResponses(file,[fixture,head,...rows,'});'].join('\n'))

test('a browser response requires its awaited result, exact verb and route shape in the same test',()=>{
 const incoming=[
  'try {',
  ' const readResponse = page.waitForResponse((response) =>',
  '  response.url().endsWith(`/api/announcements/${notice.id}/read`) && response.request().method() === "POST"',
  ' );',
  ' await page.getByRole("button", {name: "Do not emit titles"}).click();',
  ' expect((await readResponse).ok()).toBe(true);',
  '} finally { await dispose() }'
 ]
 assert.deepEqual(hints(...incoming),[{method:'POST',route:'/api/announcements/:id/read',line:2,callLine:4,assertionLine:8,basis:'browser response'}])
 for(const expr of ['${notice.id()}', '${a + b}', '${untrusted}/${id}', '${id}?value=abc']){
  const bad=incoming.map(l=>l.replace('${notice.id}',expr))
  assert.deepEqual(hints(...bad),[])
 }
})

test('an immutable path fragment can reach a Playwright step, and a response alias preserves assertion location',()=>{
 const body=[
  'import {test,expect} from "@playwright/test";',
  'const origin = process.env.ORIGIN;',
  head,
  'const project = "/projects/" + projectId;',
  'await test.step("delete", async () => {',
  ' const deleted = page.waitForResponse(response => response.url() === origin + "/api/workspace" + project &&',
  '  response.request().method() === "DELETE");',
  ' await confirm.click();',
  ' const response = await deleted;',
  ' expect(response.status(), await response.text()).toBe(200);',
  '});',
  '});'
 ].join('\n')
 assert.deepEqual(browserResponses(file,body),[{method:'DELETE',route:'/api/workspace/projects/:id',line:3,callLine:6,assertionLine:10,basis:'browser response'}])
 for(const variant of [
  body.replace('const project','let project'),
  body.replace('const project','const origin = another; const project'),
  body.replace('const project','const project = other; const project'),
  body.replace('await deleted','await another'),
  body.replace('response.text()', 'other.text()'),
  body.replace(' + project &&',' + project + other &&'),
  body.replace(' + projectId;', ' + compute();')
 ])assert.deepEqual(browserResponses(file,variant),[])
})

test('dynamic or conflicting response predicates, unrelated checks and shadowed bindings are not evidence',()=>{
 for(const replacement of [
  wait.replace('GET','PATCH_OR_POST'),
  wait.replace('"GET"', 'verb'),
  wait.replace('reply.request()', 'other.request()'),
  wait.replace('&&','||'),
  wait.replace('"/api/books"', 'path'),
  wait.replace('"/api/books"', '"/api/books?query=hidden"'),
  wait.replace('"/api/books"', '"/api/credentials"'),
  wait.replace('"/api/books"', '"https://foreign.example/api/books"'),
  wait.replace('const pending', 'let pending'),
  wait.replace(');', ').then(other);'),
  '/* '+wait+' */', '// '+wait, 'const text = '+JSON.stringify(wait)+';',
  'const page = fake; '+wait, 'const expect = fake; '+wait,
  'const pending = another; '+wait,
  wait+' pending = other;', 'const shadow = (page) => { '+wait+' };'
 ])assert.deepEqual(hints(replacement,assertion),[])
 for(const check of [
  'expect((await other).ok()).toBe(true);',
  'expect(true).toBe(true);',
  'expect((await pending).status()).toBe(true);',
  'const unused = (pending) => { '+assertion+' };',
  '}); '+head+' '+assertion
 ])assert.deepEqual(hints(wait,check),[])
 assert.deepEqual(hints('await test.step("one",async()=>{',wait,'});','await test.step("two",async()=>{',assertion,'});'),[])
 assert.deepEqual(browserResponses(file,[fixture,head.replace('test(', 'test.skip('),wait,assertion,'});'].join('\n')),[])
})

test('browser response hints are bounded and do not persist expression text or argument values',()=>{
 const limits={}
 const rows=browserResponses(file,[fixture,head,wait,...Array(65).fill(assertion),'});'].join('\n'),limits)
 assert.equal(rows.length,64)
 assert.equal(limits.truncated,true)
 assert.deepEqual(rows[0],{method:'GET',route:'/api/books',line:2,callLine:3,assertionLine:4,basis:'browser response'})
})
