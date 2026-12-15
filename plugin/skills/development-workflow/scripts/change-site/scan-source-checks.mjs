import {posix} from 'node:path'
import {analyze} from './scan-test-signals.mjs'
import {discoveryPath,testCandidate} from './test-sources.mjs'

// A string/regex assertion on source text is a useful rerun hint, never
// evidence that the function was called. Only resolve inventoried paths.
// No filesystem access, evaluation, fixture values or matcher text.
const nodeModule=/^(?:node:)?(?:fs|path)$/
const reader=/const\s+([\w$]+)\s*=\s*([\w$]+)(?:\s*\.\s*(readFileSync))?\s*\(\s*([\w$]+)(?:\s*\.\s*(join|resolve))?\s*\(\s*(__dirname|process\.cwd\(\))\s*(,\s*(?:["\x60]\s*["\x60]\s*,\s*){0,15}["\x60]\s*["\x60])\s*,?\s*\)\s*,\s*("\s*")\s*,?\s*\)(?=[ \t]*(?:;|\r?\n|$))/y
function operation(imports,name,member,module){
 const ref=imports.get(name)
 if(!ref||ref.spec.replace(/^node:/,'')!==module)return
 if(!member)return ref.original
 if(['*','default'].includes(ref.original))return member
}

function resolveSource(path,known,literals,match){
 const [,,,,,,base,segments,encoding]=match
 const start=match.index+match[0].indexOf(segments)
 const charset=literals.get(match.index+match[0].lastIndexOf(encoding))
 if(!/^utf-?8$/i.test(charset))return
 let source=base==='__dirname'?posix.dirname(path):'.'
 for(const part of segments.matchAll(/["\x60]\s*["\x60]/g)){
  const raw=literals.get(start+part.index)
  if(!raw||raw.length>512||/^[\\/]|[\\:\x00-\x1f]/.test(raw))return
  source=posix.join(source,raw)
  if(source==='..'||source.startsWith('../'))return
 }
 if(!known.has(source)||!discoveryPath(source)||testCandidate(source)||!/\.[cm]?[jt]sx?$/i.test(source))return
 return source
}

export function sourceChecks(path,body,known,limits={}){
 if(!body.includes('readFileSync')||!body.includes('expect')||body.includes('\0')||!/\.[cm]?[jt]sx?$/i.test(path))return []
 const {code,bindings,pairs,literals,tests}=analyze(body)
 const imports=new Map(),reads=new Map(),rows=[]
 for(const ref of bindings){
  if(nodeModule.test(ref.spec))imports.set(ref.name,ref)
  if(ref.name==='expect'&&(!/^(?:vitest|@jest\/globals|@playwright\/test)$/.test(ref.spec)||ref.original!=='expect'))return []
 }
 if(!imports.size)return []
 for(const m of code.matchAll(/\b(?:vi|jest)\.(?:doMock|mock|unstable_mockModule)\s*\(\s*(?:import\s*\(\s*)?["\x60]/g))
  if(nodeModule.test(literals.get(m.index+m[0].length-1)))return []
 for(const m of code.matchAll(/\b(?:vi|jest)\.(?:spyOn|mocked)\s*\(\s*([\w$]+)/g))
  if(imports.has(m[1]))return []
 // Accept a unique module-level constant. Skip every inner scope, including
 // test setup callbacks and declarations inside unrelated tests.
 for(let at=0;at<code.length;at++){
  if(pairs.has(at)){at=pairs.get(at);continue}
  if(code[at]!=='c'||/[\w$.]/.test(code[at-1]||''))continue
  reader.lastIndex=at
  const match=reader.exec(code)
  if(!match)continue
  const [,name,fs,read,lib,fn]=match
  if(operation(imports,fs,read,'fs')!=='readFileSync'||!['resolve','join'].includes(operation(imports,lib,fn,'path')))continue
  const source=resolveSource(path,known,literals,match)
  if(source)reads.set(name,reads.has(name)?null:{source,at})
  at=reader.lastIndex-1
 }
 if(!reads.size)return []
 // Reject ambiguous bindings, including callbacks that shadow the reader
 // or text. Retain no guessed association across scopes.
 for(const m of code.matchAll(/\b(?:const|let|var|class)\s+([\w$]+|\{[^{}]{1,512}\})|\b(function\s*[\w$]*\s*\([^()]{0,512}\)|catch\s*\([^()]{1,512}\))|(\([^()]{1,512}\)|(?<![\w$])[\w$]+)\s*=>/g)){
  for(const name of (m[1]||m[2]||m[3]).match(/[\w$]+/g)||[]){
   if(name==='expect'||imports.has(name)||name==='process'||name==='__dirname')return []
   if(reads.get(name)?.at!==m.index)reads.delete(name)
  }
 }
 let line=1,cursor=0
 const lineAt=offset=>{
  for(;cursor<offset;cursor++)if(code[cursor]==='\n')line++
  return line
 }
 for(const ref of reads.values())if(ref)ref.callLine=lineAt(ref.at)
 line=1;cursor=0
 let last=0
 for(const test of tests){
  if(test.start<last||test.skip)continue
  last=test.end
  const slice=code.slice(test.start,test.end)
  for(const m of slice.matchAll(/(?<![.\w$])expect\s*\(\s*([\w$]+)\s*(?:\.\s*(?:length|indexOf\s*\(\s*(?:"\s*"|\x60\s*\x60)\s*\))\s*)?\)\s*\.\s*(?:not\s*\.\s*)?to(?:Contain|Match|HaveLength|BeGreaterThan|BeLessThan|Be|Equal|StrictEqual)\s*\(/g)){
   const ref=reads.get(m[1]),offset=test.start+m.index
   if(!ref||ref.at>=test.start||!(pairs.get(offset+m[0].length-1)<test.end))continue
   if(rows.length>=96){limits.truncated=true;return rows}
   rows.push({source:ref.source,line:test.line,callLine:ref.callLine,assertionLine:lineAt(offset),basis:'source check'})
  }
 }
 return rows
}
