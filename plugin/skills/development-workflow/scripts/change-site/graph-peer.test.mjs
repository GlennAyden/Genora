import test from 'node:test'
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync,readdirSync} from 'node:fs'
import {fence} from './project.mjs'
import {codeCommand} from './code-command.mjs'
test('only a named peer contributes a revision-bound contract, never its graph',t=>{
 const tmp=mkdtempSync(join(tmpdir(),'genora-peer-'))
 t.after(()=>rmSync(tmp,{recursive:true,force:true}))
 function repo(id,version='v1'){
  const root=join(tmp,id)
  mkdirSync(join(root,'.room'),{recursive:true})
  writeFileSync(join(root,'.room/INDEX.md'),'# Book\n'+fence('data',{schemaVersion:1,id,title:'Books',capabilities:['api']}))
  writeFileSync(join(root,'.room/engineering.md'),'# Engineering\n'+fence('data',{endpoints:[
    {id:'API-001',name:'Books',kind:'api',method:'GET',path:'/'+version+'/books',source:'server.ts'}]}))
  writeFileSync(join(root,'server.ts'),'export function '+id+'Only(){return 1}')
  return root
 }
 const a=repo('Client'),b=repo('Server'),outside=repo('Excluded')
 const snapshot=()=>readdirSync(tmp,{recursive:true,withFileTypes:true}).filter(d=>d.isFile()).map(d=>[join(d.parentPath,d.name),readFileSync(join(d.parentPath,d.name),'utf8')])
 writeFileSync(join(outside,'.room/INDEX.md'),'# Excluded\n```data\n{bad json}\n```')
 const original=snapshot()
 const ask=peer=>codeCommand(a,'API-001',{peer,'no-index':true})
 assert.ok(!ask().peerContract)
 const result=ask(b),pair=result.peerContract
 assert.equal(pair.status,'matching operation')
 assert.deepEqual([pair.local.project,pair.peer.project],['Client','Server'])
 assert.notEqual(pair.local.root,pair.peer.root)
 assert.ok(pair.local.revision&&pair.peer.revision)
 assert.doesNotMatch(JSON.stringify(result),/Excluded|ServerOnly/)
 assert.throws(()=>ask(join(a,'.room')),/distinct/)
 assert.deepEqual(snapshot(),original)
 repo('Server','v2')
 const changed=ask(b).peerContract
 assert.equal(changed.status,'contract mismatch')
 assert.notEqual(changed.peer.revision,pair.peer.revision)
 assert.equal(changed.local.revision,pair.local.revision)
 assert.ok(outside)
})
