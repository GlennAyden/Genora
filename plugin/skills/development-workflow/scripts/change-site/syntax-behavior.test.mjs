import test from 'node:test'
import assert from 'node:assert/strict'
import {syntaxBehavior} from './syntax-behavior.mjs'
import {syntaxProgram} from './syntax-program.mjs'

function inspect(code,select=file=>file.statements[0]){
 const {ts,files,limits}=syntaxProgram(new Map([['test.ts',code]]))
 assert.ok(files.has('test.ts'),JSON.stringify(limits))
 return syntaxBehavior(ts,select(files.get('test.ts')))
}

test('structural digests separate trivia, safe local renames and business changes',()=>{
 const base=inspect('function login(id: number){const n=id+1;if(n>5)return api.create(n);return null}')
 const pretty=inspect('/* ref */ function login (id: number) {\n const n = id + 1\n if (n > 5) return api.create(n)\n return null;\n}')
 const renamed=inspect('function login(user: number){const index=user+1;if(index>5)return api.create(index);return null}')
 assert.equal(base.syntaxHash,pretty.syntaxHash)
 assert.equal(base.behaviorHash,pretty.behaviorHash)
 assert.notEqual(base.syntaxHash,renamed.syntaxHash)
 assert.equal(base.behaviorHash,renamed.behaviorHash)
 for(const code of [
  'function login(id: number){const n=id+1;if(n>=5)return api.create(n);return null}',
  'function login(id: number){const n=id+1;if(n>6)return api.create(n);return null}',
  'function login(id: number){const n=id+1;if(n>5)return api.update(n);return null}',
  'function login(id: number){let n=id+1;if(n>5)return api.create(n);return null}'
 ])assert.notEqual(inspect(code).behaviorHash,base.behaviorHash)
 assert.deepEqual(base.branches,[{line:1,kind:'if',condition:'>'}])
})

test('public keys, lexical capture, constructor properties and dynamic scope resist false rename matches',()=>{
 const h=code=>inspect(code).behaviorHash
 assert.equal(h('function f(x){return obj.x+x}'),h('function f(y){return obj.x+y}'))
 assert.notEqual(h('function f(x){return obj.x+x}'),h('function f(y){return obj.y+y}'))
 assert.notEqual(h('function f(x){return {x}}'),h('function f(y){return {y}}'))
 assert.notEqual(h('function f(x){return y=>x}'),h('function f(y){return y=>y}'))
 assert.notEqual(h('class A {constructor(public x:number){}}'),h('class A {constructor(public y:number){}}'))
 assert.notEqual(h('function f(x){return eval("x")}'),h('function f(y){return eval("x")}'))
 assert.notEqual(h('function f(x){return !x}'),h('function f(x){return -x}'))
 assert.notEqual(h('function f(){return fetch("/a")}'),h('function f(){return fetch("/b")}'))
})

test('branch and outcome locations belong to the inspected method and exclude callbacks and literal values',()=>{
 const src=[
  'class Service {',
  ' async act(privateValue){',
  '  try {',
  '   if (!privateValue) throw new TypeError("do-not-share")',
  '   queue(() => {if (flag) throw new Error("hidden")})',
  '   if (privateValue < 78432) return res.status(422).json({message:"never-copy"})',
  '   return Response.json({value:privateValue},{status:201})',
  '  } catch(e) {',
  '   return Promise.reject(e)',
  '  }',
  ' }',
  '}'
 ].join('\n')
 const method=inspect(src,file=>file.statements[0].members[0])
 assert.deepEqual(method.branches.map(b=>[b.line,b.kind]),[[4,'if'],[6,'if'],[8,'catch']])
 assert.deepEqual(method.outcomes.map(o=>[o.line,o.kind,o.path,o.status]),[
  [4,'throw','failure',undefined],[6,'response','failure',422],[7,'response','success',201],
  [8,'catch','handled',undefined],[9,'reject','failure',undefined]
 ])
 assert.doesNotMatch(JSON.stringify(method),/privateValue|do-not-share|hidden|never-copy|TypeError|Service/)
 assert.deepEqual(inspect(src).outcomes,[])
 assert.deepEqual(inspect(src,file=>file).branches,[])
})

test('a concise arrow tracks conditional outcomes without inferring HTTP from arbitrary numbers',()=>{
 const row=inspect('const choose = ok => ok ? Promise.resolve(207) : new Response(null,{status:503})',
  file=>file.statements[0].declarationList.declarations[0])
 assert.equal(row.branches[0].kind,'conditional')
 assert.deepEqual(row.outcomes,[
  {line:1,kind:'resolve',path:'success'},
  {line:1,kind:'response',status:503,path:'failure'}
 ])
 const unknown=inspect('function f(){if(x)return 403; if(y)return res.status(600); return db.status(200)}')
 assert.deepEqual(unknown.outcomes.map(o=>o.path),['unknown','unknown','unknown'])
 assert.ok(unknown.outcomes.every(o=>!Object.hasOwn(o,'status')))
})

test('bounded control flow output reports its truncation',()=>{
 const report=inspect('function check(x){'+'if(x) return x;'.repeat(90)+'}')
 assert.equal(report.branches.length,64)
 assert.equal(report.outcomes.length,64)
 assert.ok(report.limits.some(s=>/branch/i.test(s)))
 assert.ok(report.limits.some(s=>/outcome/i.test(s)))
})
