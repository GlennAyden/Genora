import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {startLab,labPage} from './lab-app.mjs'

function fixture(t){
 const root=mkdtempSync(join(tmpdir(),'genora-loans-'))
 const instances=[]
 t.after(async()=>{
  await Promise.all(instances.map(lab=>lab.close()))
  rmSync(root,{recursive:true,force:true,maxRetries:3})
 })
 return {root,async start(){
  const lab=await startLab(root)
  instances.push(lab)
  return lab
 }}
}
const list=async lab=>(await fetch(lab.url+'loans')).json()
const post=(lab,body='{"bookId":1}',headers={})=>fetch(lab.url+'loans',{
 method:'POST',headers:{'Content-Type':'application/json',...headers},body
})

test('the standalone sample and the local catalog distinguish simulation from SQLite',async t=>{
 const lab=await fixture(t).start()
 assert.match(lab.url,/^http:\/\/127\.0\.0\.1:\d+\/$/)
 const page=await (await fetch(lab.url+'catalog')).text()
 assert.equal(page,await (await fetch(lab.url)).text())
 assert.match(page,/Local lab · SQLite/)
 assert.match(labPage(),/Prototype · sample data/)
 for(const html of [labPage(),page])for(const token of ['data-history','data-borrow','role="status"','data-loans'])assert.ok(html.includes(token))
 assert.deepEqual(await list(lab),[])
})
test('invalid or cross-origin input never creates a loan',async t=>{
 const lab=await fixture(t).start()
 for(const body of ['{}','null','{','{"bookId":"1"}','{"bookId":2}','{"bookId":1,"override":true}','x'.repeat(1100)]){
  const response=await post(lab,body)
  assert.equal(response.status,400)
  await response.text()
 }
 const cross=await post(lab,undefined,{Origin:'https://example.invalid'})
 assert.equal(cross.status,403)
 await cross.text()
 assert.deepEqual(await list(lab),[])
})
test('racing duplicate submissions create exactly one persistent loan',async t=>{
 const {start}=fixture(t)
 const first=await start()
 const responses=await Promise.all([post(first),post(first)])
 assert.deepEqual(responses.map(r=>r.status).sort(),[201,409])
 assert.deepEqual(await responses.find(r=>r.status===201).json(),{loanId:1})
 await responses.find(r=>r.status===409).text()
 const expected=[{loanId:1,bookId:1}]
 assert.deepEqual(await list(first),expected)
 await first.close()
 assert.equal(readFileSync(first.file).subarray(0,15).toString(),'SQLite format 3')
 const reopened=await start()
 assert.deepEqual(await list(reopened),expected)
 const duplicate=await post(reopened)
 assert.equal(duplicate.status,409)
 await duplicate.text()
 assert.deepEqual(await list(reopened),expected)
})
test('an unrelated file with the lab filename is never overwritten',async t=>{
 const {root,start}=fixture(t)
 const file=join(root,'genora-loans.sqlite')
 writeFileSync(file,'unrelated data')
 await assert.rejects(start)
 assert.equal(readFileSync(file,'utf8'),'unrelated data')
})
