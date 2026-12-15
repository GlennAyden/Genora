import test from 'node:test'
import assert from 'node:assert/strict'
import {scriptFacts} from './scan-script.mjs'
import {feasible,selectedContext,selectedAction} from './scan-conditions.mjs'

function facts(source){
 return scriptFacts('app/api/tasks/route.ts',source,{resolve:()=>({status:'unsupported'})})
}
function active(fn,context){
 return fn.calls.filter(call=>feasible(call,context.action,{},context)).map(call=>call.symbol)
}

test('query equality follows the alias through neighboring ternaries and an early return',()=>{
 const fn=facts(`
 function invoices(){} function list(){} function fallback(){} function archive(){}
 export async function GET(request){
  const plansOnly=request.nextUrl.searchParams.get("scope")==="plans";
  const slim=plansOnly;
  const all=await Promise.all([
    plansOnly ? Promise.resolve([]) : invoices(),
    slim ? Promise.resolve([]) : db.history.findMany({}),
    list(),
    !plansOnly ? archive() : Promise.resolve([])
  ]);
  if(plansOnly){return ok(all)}
  return fallback()
 }`).functions.get('GET')
 const context=selectedContext({contract:'Catalog with scope=plans. Read entries.'})
 assert.deepEqual(context,{scope:'plans'})
 assert.deepEqual(fn.requestSelectors,{scope:['plans']})
 assert.deepEqual(active(fn,context),['list'])
 assert.equal(feasible(fn.data[0],undefined,{},context),false)
 assert.deepEqual(active(fn,{scope:'all'}),['invoices','list','archive','fallback'])
 assert.deepEqual(active(fn,{}),active(fn,{scope:'all'}))
})

test('literal request selectors remain separate from caller guards and hidden values',()=>{
 const {requests}=facts(`
 function Screen(){
  const data=useAdminData<Catalog>("/api/items?scope=plans&email=NEVER_LEAK");
  if (input.action==='send') fetch("/api/items?key=NEVER_LEAK",{
   method:"PATCH",body:JSON.stringify({action:"archive",password:"NEVER_LEAK"})});
  fetch("/api/items?scope=plans&scope=all");
  fetch("/api/items?scope=NEVER_LEAK");
  fetch("/api/items?scope=plans"+suffix);
 }`)
 assert.equal(requests.length,4)
 assert.deepEqual(requests[0].context,{scope:'plans'})
 assert.equal(requests[0].via.scope,'query')
 assert.equal(requests[1].method,'PATCH')
 assert.deepEqual(requests[1].context,{action:'archive'})
 assert.equal(requests[1].via.action,'body')
 assert.equal(requests[1].when[0].value,'send')
 assert.equal(requests[2].context,undefined)
 assert.equal(requests[3].context,undefined)
 assert.doesNotMatch(JSON.stringify(requests),/NEVER_LEAK|email|password/)
 assert.deepEqual(selectedContext({contract:'scope=plans. scope=all'}),{})
 assert.equal(selectedAction({contract:'body action=archive'}),'archive')
})

test('a validated discriminated union proves the negative fallback, without accepting unknown actions',()=>{
 const fn=facts(`
 import {z} from "zod";
 const schema=z.discriminatedUnion("action",[
  z.object({action:z.literal("copy"),key:z.string()}),
  z.object({action:z.literal("disable"),key:z.string()}),
  z.object({action:z.literal("review"),status:z.enum(["SUCCESS","FAILED"])})
 ]);
 function change(){} function review(){}
 export async function PATCH(request){
  const raw=await request.json();
  const parsed=schema.safeParse(raw);
  if(!parsed.success)throw new Error();
  const input=parsed.data;
  if(input.action!=="review"){return change({copy:input.action==="copy"})}
  return review()
 }`).functions.get('PATCH')
 assert.deepEqual(fn.schemaActions,['copy','disable','review'])
 assert.ok(fn.selectors.includes('disable'))
 assert.deepEqual(active(fn,{action:'disable'}),['change'])
 assert.deepEqual(active(fn,{action:'review'}),['review'])
 assert.deepEqual(active(fn,{action:'missing'}),[])
 assert.deepEqual(active(fn,{}),['change','review'])
 assert.equal(feasible(fn.rules[0],'missing'),true)
})

test('enum schemas require a validated path and preserve unknown or dynamic variants',()=>{
 const handler=(field,parse)=>facts(`
 import {z} from "zod";
 const schema=z.object({action:${field}});
 function proceed(){}
 export function POST(input){const parsed=schema.${parse}(input);return proceed()}
 `).functions.get('POST')
 assert.deepEqual(active(handler('z.enum(["a","b"])','parse'),{action:'c'}),[])
 assert.deepEqual(active(handler('z.enum(["a","b"])','safeParse'),{action:'c'}),['proceed'])
 assert.deepEqual(active(handler('z.enum(["a",variable])','parse'),{action:'c'}),['proceed'])
})
