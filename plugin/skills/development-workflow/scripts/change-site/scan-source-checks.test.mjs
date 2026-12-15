import test from 'node:test'
import assert from 'node:assert/strict'
import {sourceChecks} from './scan-source-checks.mjs'
import {assertionSignals} from './scan-test-signals.mjs'

const path='tests/unit/app/subject.test.ts'
const known=new Set(['src/app/route.ts','src/view.tsx','src/feed.ts','src/secrets.ts',path])
const modules="import * as fs from 'fs'; import * as path from 'path';"
const read="const source = fs.readFileSync(path.resolve(__dirname, '../../../src/app/route.ts'), 'utf-8');"
const inspect="it('contents',()=>{expect(source).toContain('PRIVATE')})"
const check=(...lines)=>sourceChecks(path,lines.join('\n'),known)

test('source inspections point only at the asserted literal file and preserve no source snippets',()=>{
 const body=[modules,read,
  'const feed = fs.readFileSync(',
  ' path.resolve(__dirname, "../../../src/feed.ts"),',
  ' "utf-8"',
  ');',
  'it("PRIVATE",()=>{',
  ' expect(source).not.toContain("PRIVATE");',
  ' expect(feed).toMatch(/PRIVATE/)',
  '})',inspect].join('\n')
 assert.deepEqual(sourceChecks(path,body,known),[
  {source:'src/app/route.ts',line:7,callLine:2,assertionLine:8,basis:'source check'},
  {source:'src/feed.ts',line:7,callLine:3,assertionLine:9,basis:'source check'},
  {source:'src/app/route.ts',line:11,callLine:2,assertionLine:11,basis:'source check'}
 ])
 assert.deepEqual(assertionSignals(path,body,{imports:[{path:'src/app/route.ts',specifier:'../../../src/app/route.ts'}]}),[])
})

test('bounded source checks resolve known namespace and aliased imports and flag overflow',()=>{
 const header="import {readFileSync as load} from 'node:fs'; import {join as here} from 'node:path';"
 const file="const source=load(here(process.cwd(),'src','view.tsx'),'utf8')"
 const body=[header,file,'it("view",()=>{','expect(source.length).toBeGreaterThan(0);\n'.repeat(97),'})'].join('\n')
 const limits={},rows=sourceChecks(path,body,known,limits)
 assert.equal(rows.length,96)
 assert.ok(rows.every(row=>row.source==='src/view.tsx'))
 assert.equal(limits.truncated,true)
})

test('unrelated, computed, untrusted, skipped or ambiguous reads never create source checks',()=>{
 for(const parts of [
  [modules,read,'it("other",()=>expect(elsewhere).toContain(source))'],
  [modules,read,inspect.replace('it(','it.skip(')],
  [modules,read,'// '+inspect],
  [modules,read,'it("text",()=>{const label="expect(source).toContain(1)"})'],
  [modules,'// '+read,inspect],
  [modules,'function fixture(){'+read+'}',inspect],
  [modules,read,'it("other",()=>{const source=template();expect(source).toBe("ok")})'],
  [modules,read,'it.each(rows)("other", (source)=>expect(source).toBe("ok"))'],
  [modules,read,"vi.spyOn(fs,'readFileSync')",inspect],
  [modules,read,"jest.mock('path')",inspect],
  [modules.replace("'fs'","'not-fs'"),read,inspect],
  [modules,read.replace("'../../../src/app/route.ts'","'../../../src/app/route.ts'+suffix"),inspect],
  ...['src/missing.ts','src/secrets.ts','../src/app/route.ts',path].map(target=>[modules,read.replace('src/app/route.ts',target),inspect])
 ])assert.deepEqual(check(...parts),[])
})

const imports=[{specifier:'@/picker',path:'src/picker.tsx'},{specifier:'@/child',path:'src/child.tsx'}]
const ui="import React from 'react'; import {render,screen} from '@testing-library/react';"
const view="import Picker from '@/picker'; import Child from '@/child';"
const helper="function mount(config: Partial<Props> = {}) { return render(React.createElement(Picker, buildProps(config))); }"
const dom="expect(screen.queryByRole('option')).not.toBeInTheDocument()"
const trace=(...lines)=>assertionSignals(path,lines.join('\n'),{imports})

test('a single createElement render helper identifies only its root for DOM assertions',()=>{
 const body=[ui,view,helper,
  'it("view",()=>{',
  ' mount({})',
  ' '+dom,
  ' expect(spy).toHaveBeenCalled()',
  '})',
  'it("direct",()=>{render(React.createElement(Picker,{},React.createElement(Child)));'+dom+'})',
  'it("no query",()=>{mount({});expect(other).toBeTruthy()})']
 const context={}
 const rows=assertionSignals(path,body.join('\n'),{imports,context})
 assert.deepEqual(rows.map(v=>[v.source,v.line,v.callLine,v.assertionLine,v.basis]),[
  ['src/picker.tsx',4,5,6,'asserted render'],['src/picker.tsx',9,9,9,'asserted render']
 ])
 assert.deepEqual(context.renders.map(r=>r.callLine),[5,9,10])
})

test('shadowed or substituted factories, conditional helpers and multiple roots have no DOM proof',()=>{
 const one='it("view",()=>{mount({});'+dom+'})'
 for(const parts of [
  [ui.replace("'react'","'other'"),view,helper,one],
  [ui,view,helper,"vi.mock('react')",one],
  [ui,view,helper,"vi.mock('@/picker')",one],
  [ui,view,helper.replace('config: Partial<Props> = {}','Picker'),one],
  [ui,view,helper.replace('config: Partial<Props> = {}','React'),one],
  [ui,view,helper.replace('return render','if(enabled)return render'),one],
  [ui,view,helper,one.replace('mount({})','const mount=local;mount({})')],
  [ui,view,helper,one.replace('mount({})','mount({});render(React.createElement(Child))')],
  [ui,view,helper,one.replace('mount({});','')]
 ])assert.deepEqual(trace(...parts),[])
})

test('a module const arrow forwards only the imported handler result across test declarations',()=>{
 const api="import {GET} from '@/picker'"
 const call='const request = (query: string) => GET(new Request(query), {params:Promise.resolve({})});'
 const run='it("ok",async()=>{const res=await request("PRIVATE");expect(res.status).toBe(200);expect(mock).toHaveBeenCalled()})'
 const rows=trace(api,call,run,
  'it.each(["", "bad"])("invalid",async q=>{',
  ' const response=await request(q)',
  ' expect(response.status).toBe(400)',
  ' expect(await response.json()).toMatchObject({ error: { code: "INVALID_ADDON" } })',
  '})')
 assert.deepEqual(rows.map(r=>[r.symbol,r.line,r.callLine,r.helperLine,r.assertionLine,r.status]),[
  ['GET',3,2,3,3,200],['GET',4,2,5,6,400],['GET',4,2,5,7,undefined]
 ])
 assert.deepEqual(rows[2].codes,['INVALID_ADDON'])
 for(const invalid of [
  'const request=()=>GET().then(transform);',
  'const request=(GET)=>GET();',
  'let request=()=>GET();',
  'const request=()=>GET() && ok;',
  'const request=()=>GET();request=other;',
  'const request=()=>GET();items.map(request=>request());',
  'const request=()=>GET();vi.mock("@/picker");'
 ])assert.deepEqual(trace(api,invalid,run),[])
})

test('a JSX helper returning a same-root rerender points to the displayed root only',()=>{
 const show='function show(product: Addon = "a") {',
  mount=' const view = render(<Picker product={product} />, {wrapper: ({children})=><Wrapper>{children}</Wrapper>});',
  redraw=' return () => view.rerender(<Picker product={product} />); }',
  run='it("visible",async()=>{show();expect(await screen.findByText("ok")).toBeTruthy();expect(order).toHaveBeenCalled()})'
 const rows=trace(ui,view,show,mount,redraw,run)
 assert.deepEqual(rows.map(r=>[r.source,r.line,r.callLine,r.assertionLine,r.basis]),[
  ['src/picker.tsx',6,6,6,'asserted render']
 ])
 assert.equal(trace(ui,view,'function show(){return render(<Picker/>)}',run).length,1)
 for(const parts of [
  [show,mount,redraw.replace('<Picker','<Child'),run],
  [show,mount,redraw.replace('view.rerender','other.rerender'),run],
  [show,mount,redraw,run.replace('show();','const rerender=show();rerender();')],
  [show,mount,redraw,run.replace('show();','show();render(<Child/>);')],
  [show,mount,redraw,"vi.mock('@/picker')",run],
  ['function show(){return render(<Picker/> || <Child/>)}',run]
 ])assert.deepEqual(trace(ui,view,...parts),[])
})

test('a self-closing JSX prop and a neighboring closing tag do not swallow each other as a regex',()=>{
 const rows=trace(ui,view,
  'function show(){return render(<Picker data={value} />, {wrapper:()=> <Frame></Frame>})}',
  'it("works",()=>{show();expect(screen.getByRole("status")).toBeTruthy()})')
 assert.equal(rows[0]?.basis,'asserted render')
 assert.deepEqual(trace(ui,view,'it("pattern",()=>{const pattern=/>render(<Picker >)/;expect(screen.getByRole("status")).toBeTruthy()})'),[])
})

test('ordering checks on source.indexOf remain text checks and never quote the search strings',()=>{
 const rows=check(modules,read,'it("order",()=>{',
  'expect(source.indexOf("PRIVATE A")).toBeLessThan(source.indexOf("PRIVATE B"));',
  'expect(other.indexOf("PRIVATE A")).toBeLessThan(5);',
  'expect(source.indexOf(dynamic)).toBe(0);','})')
 assert.deepEqual(rows,[{source:'src/app/route.ts',line:3,callLine:2,assertionLine:4,basis:'source check'}])
})
