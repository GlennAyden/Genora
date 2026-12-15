import test from 'node:test'
import assert from 'node:assert/strict'
import {scriptFacts} from './scan-script.mjs'

function parse(source){
 return scriptFacts('app/service.ts',source,{resolve:(_,spec)=>spec==='./catalog'
  ?{status:'resolved',path:'app/catalog.ts'}:{status:'unsupported',reasonCode:'filtered-path'}})
}

test('destructured awaited imports are callable in their own block and transaction, including aliases',()=>{
 const facts=parse(`
 export async function checkout(order){
  if(order.extra){
   const { available } = await import("./catalog");
   const options = await available(order.user,order.extra);
  }
  available();
 }
 export async function redeem(order){
  return prisma.$transaction(async (tx)=>{
   if(order.extra){
    const { count,available: options }=await import("./catalog");
    const allowed=await options(order.user,order.extra,tx);
   }
  })
 }
 export function unrelated(){options();available()}
 `)
 const checkout=facts.functions.get('checkout').calls
 assert.deepEqual(checkout.map(c=>[c.path,c.symbol,c.importLine,c.line,c.conditionLine]),[
  ['app/catalog.ts','available',4,5,3]])
 const redeem=facts.functions.get('redeem').calls
 assert.deepEqual(redeem.map(c=>[c.path,c.symbol,c.importLine,c.line,c.callbackLine]),[
  ['app/catalog.ts','available',12,13,10]])
 assert.deepEqual(facts.functions.get('unrelated').calls,[])
 assert.equal(facts.imports.has('available'),false)
 assert.equal(facts.imports.has('options'),false)
})

test('computed, uninvoked, shadowed and filtered dynamic imports cannot prove executable targets',()=>{
 const facts=parse(`
 export async function lookup(){
  const {checked}=await import("./catalog"+suffix);
  checked();
  const {renamed}=await import("./catalog").then(choose);
  renamed();
  const {available}=await import("./catalog");
  if(true){const available=()=>true; available()}
  object.available();
  const {restricted}=await import("./credentials");
  restricted()
 }
 `)
 const calls=facts.functions.get('lookup').calls
 assert.deepEqual(calls.map(c=>[c.symbol,c.path,c.unavailable,c.importLine,c.line]),[
  ['available','app/service.ts',undefined,undefined,8],['restricted',undefined,'filtered-path',10,11]])
 assert.doesNotMatch(JSON.stringify(calls),/credentials/)
})

test('inline object return types keep real query effects and calls on the function, never the module',()=>{
 const {functions}=parse(`
 function signatureOnly(){}
 function filter(){}
 export async function loadUnread(user:string): Promise<{ count:number; ids:string[]; signatureOnly(): void }> {
  const where=filter(user);
  const rows=await prisma.notice.findMany({where});
  return prisma.notice.count({where})
 }
 `)
 const fn=functions.get('loadUnread')
 assert.deepEqual(fn.calls.map(c=>[c.symbol,c.line]),[['filter',5]])
 assert.deepEqual(fn.data.map(d=>[d.entity,d.operation,d.line]),[['notice','findMany',6],['notice','count',7]])
 assert.deepEqual(functions.get('<module>').calls,[])
 assert.deepEqual(functions.get('<module>').data,[])
})

test('object unions, generic bounds, plain objects and typed arrows separate type members from executable calls',()=>{
 const {functions}=parse(`
 function rewrite(){}
 function signatureOnly(){}
 export async function migrate<T extends {signatureOnly():void}>(params:{key:T}): Promise<
   | {blocked:true; count:number}
   | {deleted:true; callback:()=>{signatureOnly(): void}}
 > {
  await db.$transaction(async(tx)=>{
   rewrite(tx);
   await tx.notice.create({})
  })
  rewrite()
 }
 export function summary(): {signatureOnly(): void; ok:boolean} {rewrite()}
 export const write=async <T,>(row:T):Promise<{ok:boolean;signatureOnly():void}>=>{rewrite(row)}
 export const inspect=(item:Item): {ok:boolean;signatureOnly(): void} => rewrite(item);
 `)
 const migrated=functions.get('migrate')
 assert.deepEqual(migrated.calls.map(c=>[c.symbol,c.line]),[['rewrite',9],['rewrite',12]])
 assert.deepEqual(migrated.data.map(d=>[d.entity,d.operation,d.line]),[['notice','create',10]])
 for(const key of ['summary','write','inspect'])assert.deepEqual(functions.get(key).calls.map(c=>c.symbol),['rewrite'])
 assert.deepEqual(functions.get('<module>').calls,[])
 assert.deepEqual(functions.get('<module>').data,[])
})

test('a React event binding exposes a deferred request without executing a memoized callback',()=>{
 const source=[
  'import React, {useState,useCallback as memo} from "react";',
  'export default function Card({items}: Props){',
  ' const mark = memo(async (id: string) => {',
  '  if (!id) return;',
  '  try { const response = await fetch(`/api/notices/${id}/read`, {method:"POST",body:JSON.stringify({source:"DASHBOARD"})}); } catch { }',
  ' }, [items]);',
  ' return items.map(item => <button onClick={() => mark(item.id)} />);',
  '}'
 ].join('\n')
 const events=body=>parse(body).requests.map(r=>[r.line,r.method,r.route,r.eventLine])
 assert.deepEqual(events(source),[[5,'POST','/api/notices/:id/read',7]])
 for(const changed of [
  source.replace('mark(item.id)','other(item.id)'),source.replace('"react"','"unrelated"'),
  source.replace('onClick','data'),source.replace('const mark','let mark'),
  source.replace('memo(async','unknown(async'),source.replace('if (!id)','const fetch=custom; if (!id)'),
  source.replace('onClick={()','onClick={(mark)')
 ])assert.deepEqual(events(changed),[])
})
