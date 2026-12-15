import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {mkdtempSync,mkdirSync,readFileSync,writeFileSync,rmSync,symlinkSync} from 'node:fs'
import {dirname,join} from 'node:path'
import {tmpdir} from 'node:os'
import {fence} from './project.mjs'
import {impactAliases} from './impact-paths.mjs'

const path='src/catalog/items.js',recorded='snapshot-123/'+path
const text='export function items(){\n return []\n}\n'
const sha=s=>createHash('sha256').update(s).digest('hex')
function prepare(t){
 const root=mkdtempSync(join(tmpdir(),'genora-bind-'))
 t.after(()=>rmSync(root,{recursive:true,force:true,maxRetries:3}))
 const room=join(root,'.room'),checkout=join(root,'checkout')
 function write(file,data){
  mkdirSync(dirname(file),{recursive:true})
  writeFileSync(file,data)
 }
 write(join(root,recorded),text.replaceAll('\n','\r\n'))
 write(join(checkout,path),text)
 write(join(room,'INDEX.md'),fence('data',{id:'P',schemaVersion:1,capabilities:['api']}))
 write(join(room,'engineering.md'),fence('data',{endpoints:[
  {id:'OP',name:'Items',kind:'api',method:'GET',path:'/items',source:recorded+'#items'}
 ]}))
 write(join(room,'validation.md'),fence('data',{cases:[
  {id:'TC',name:'List items',kind:'unit',targetId:'OP',criterionIds:[],expected:'Items returned'}
 ]}))
 const impact=(file,scan=true)=>{
  const result=spawnSync(process.execPath,['content.mjs','impact',room,'--file',file,...(scan?['--code',checkout]:[])],
   {cwd:import.meta.dirname,encoding:'utf8',windowsHide:true})
  assert.equal(result.status,0,result.stderr)
  return JSON.parse(result.stdout)
 }
 return {root,room,checkout,impact,write}
}

test('checkout suffix verified against recorded code links the existing cases without rewriting either source',t=>{
 const {room,root,checkout,impact}=prepare(t)
 const docs=join(room,'engineering.md'),before=readFileSync(docs)
 const direct=impact(recorded,false),unbound=impact(path,false)
 assert.deepEqual(direct.items.map(x=>x.caseId),['TC'])
 assert.deepEqual(unbound.items,[])
 const linked=impact(path)
 assert.deepEqual(linked.items,direct.items)
 assert.deepEqual(linked.paths,direct.paths)
 assert.deepEqual(linked.codeImpact.pathMappings,[{checkout:path,recorded,status:'equivalent'}])
 assert.deepEqual(linked.codeImpact.files,[path])
 assert.deepEqual(readFileSync(docs),before)
 assert.equal(readFileSync(join(root,recorded),'utf8'),text.replaceAll('\n','\r\n'))
 assert.equal(readFileSync(join(checkout,path),'utf8'),text)
 writeFileSync(join(checkout,path),text+'// later edit\n')
 const drift=impact(path)
 assert.deepEqual(drift.items,[])
 assert.equal(drift.codeImpact.pathMappings[0].status,'changed')
 assert.ok(drift.codeImpact.limits.some(r=>r.includes('verified recorded equivalent')))
})

test('alias matching rejects basename guesses, ambiguous suffixes, outdated records and unselected paths',t=>{
 const {room,root,checkout,write}=prepare(t)
 write(join(root,recorded),text)
 const record=(source,hash=sha(text))=>({type:'code',source,hash})
 const map=(entry,files=[path],requested=path)=>impactAliases(checkout,{root:room,entries:entry},[requested],files,new Set())
 const entries=[record(recorded)]
 assert.deepEqual(map(entries),[{checkout:path,recorded,status:'exact'}])
 assert.deepEqual(map(entries,[recorded],recorded),[])
 assert.deepEqual(map(entries,['items.js'],'items.js'),[])
 assert.deepEqual(map(entries,['../'+path],'../'+path),[])
 assert.equal(map(entries,[])[0].status,'outside inventory')
 assert.equal(map([...entries,record('another/'+path)])[0].status,'ambiguous')
 assert.equal(map([record(path)],['one/'+path,'two/'+path],'one/'+path)[0].status,'ambiguous')
 assert.equal(map([record(recorded,sha('different'))])[0].status,'unverified')
 write(join(checkout,path),'\uFEFF'+text)
 assert.equal(map(entries)[0].status,'changed')
 write(join(root,'source/linked/'+path),text)
 symlinkSync(join(root,'snapshot-123'),join(checkout,'linked'),process.platform==='win32'?'junction':'dir')
 assert.equal(map([record('source/linked/'+path)],['linked/'+path],'linked/'+path)[0].status,'unreadable')
})
