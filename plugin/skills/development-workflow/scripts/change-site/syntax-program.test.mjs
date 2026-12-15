import test from 'node:test'
import assert from 'node:assert/strict'
import {syntaxProgram} from './syntax-program.mjs'

function importTargets({files,checker,ts},path){
 return files.get(path).statements.filter(ts.isImportDeclaration).map(statement=>
  checker.getSymbolAtLocation(statement.moduleSpecifier)?.declarations?.find(ts.isSourceFile)?.fileName)
}

test('the in-memory compiler binds relative, directory and inventoried alias imports across script formats',()=>{
 const sources=new Map([
  ['src/ui/view.tsx',[
   "import {login} from '../auth.js'",
   "import {page} from '../pages'",
   "import {get} from '@/lib'",
   "import {release} from './exact.js'",
   "import {watch} from './worker.mjs'",
   "import {trace} from './trace.cjs'",
   "import {item} from './item'",
   'export const View = () => <main>{login()}</main>'
  ].join('\n')],
  ['src/auth.ts','export function login(){return 1}'],
  ['src/pages/index.jsx','export const page = <div/>'],
  ['src/shared.mjs','export function get(){}'],
  ['src/ui/exact.js','export const release = 1'],
  ['src/ui/worker.mts','export function watch(){}'],
  ['src/ui/trace.cts','export function trace(){}'],
  ['src/ui/item.cjs','exports.item = 1']
 ])
 const program=syntaxProgram(sources,(from,specifier)=>
  from==='src/ui/view.tsx'&&specifier==='@/lib'?'src/shared.mjs':undefined)
 assert.deepEqual(program.limits,[])
 assert.equal(program.files.size,sources.size)
 for(const [name,file] of program.files){
  assert.equal(file.fileName,name)
  assert.equal(program.program.getSourceFile(name),file)
 }
 assert.deepEqual(importTargets(program,'src/ui/view.tsx'),[...sources.keys()].slice(1))
 const symbol=program.checker.getSymbolAtLocation(program.files.get('src/ui/view.tsx').statements[0].importClause.namedBindings.elements[0].name)
 assert.equal(program.checker.getAliasedSymbol(symbol).valueDeclaration.getSourceFile().fileName,'src/auth.ts')
})

test('syntax errors are removed from both file map and checker without leaking inputs or treating missing types as syntax',()=>{
 const result=syntaxProgram(new Map([
  ['broken.ts','export const trace = "DO_NOT_ECHO" +'],
  ['wrong.js','export const bad: string = "DO_NOT_ECHO"'],
  ['valid.ts',"import {trace} from './broken'\nexport const model: MissingType = trace"]
 ]))
 assert.deepEqual([...result.files.keys()],['valid.ts'])
 assert.deepEqual(result.program.getRootFileNames(),['valid.ts'])
 assert.deepEqual(importTargets(result,'valid.ts'),[undefined])
 assert.match(result.limits.join(' '),/2 script.*syntax/)
 assert.doesNotMatch(result.limits.join(' '),/DO_NOT_ECHO|broken|wrong|trace|MissingType/)
})

test('triple-slash references, unavailable packages and unsafe specifiers never invoke the TypeScript disk host',t=>{
 const {ts}=syntaxProgram(new Map())
 const calls=[]
 for(const name of ['readDirectory','readFile','fileExists','directoryExists','getDirectories','writeFile']){
  t.mock.method(ts.sys,name,()=>{calls.push(name);throw Error('Unexpected filesystem access')})
 }
 const result=syntaxProgram(new Map([
  ['src/main.ts',[
   '/// <reference lib="es2020" />',
   '/// <reference path="../../outside.ts" />',
   '/// <reference types="node" />',
   "import * as a from '../../escape'",
   "import * as b from '/outside'",
   "import * as c from 'pkg'",
   "import * as d from 'hidden'",
   'export const check = 1'
  ].join('\n')],
  ['../escape.ts','export const bad=1'],
  ['/outside.ts','export const bad=2'],
  ['.env.ts','export const bad=3'],
  ['src/safe.ts','export const good=1'],
  ['tsconfig.json','{}']
 ]),(from,specifier)=>specifier==='hidden'?'.env.ts':specifier==='pkg'?undefined:'src/safe.ts')
 assert.deepEqual([...result.files.keys()].sort(),['src/main.ts','src/safe.ts'])
 assert.deepEqual(importTargets(result,'src/main.ts'),[undefined,undefined,undefined,undefined])
 assert.deepEqual(calls,[])
})

test('ambiguous modules, resolver failures and oversized scripts are bounded and never guessed',()=>{
 const result=syntaxProgram(new Map([
  ['main.ts',"import {a} from './logic'\nimport {b} from 'other'"],
  ['logic.ts','export const a=1'],
  ['logic.js','export const a=2'],
  ['limit.js',' '.repeat(1024*1024+1)]
 ]),(from,specifier)=>{if(specifier==='other')throw Error('DO_NOT_ECHO')})
 assert.deepEqual(importTargets(result,'main.ts'),[undefined,undefined])
 assert.equal(result.files.has('limit.js'),false)
 assert.match(result.limits.join(' '),/Ambiguous/)
 assert.match(result.limits.join(' '),/budget/)
 assert.doesNotMatch(result.limits.join(' '),/DO_NOT_ECHO/)
})
