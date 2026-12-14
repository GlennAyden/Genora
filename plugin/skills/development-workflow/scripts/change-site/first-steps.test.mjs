import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,readFileSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
import {realpathSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {spawnSync} from 'node:child_process'
test('initialization preserves stdout and keeps illustrative facts out of real documents',t=>{
 const path=mkdtempSync(join(tmpdir(),'Studio start ü '))
 t.after(()=>{if(path.startsWith(join(tmpdir(),'Studio start ü ')))rmSync(path,{recursive:true,force:true})})
 const root=join(realpathSync(path),'.room')
 const run=()=>spawnSync(process.execPath,['tools.mjs','init',root,'Sample'],{cwd:import.meta.dirname,encoding:'utf8'})
 const result=run()
 assert.equal(result.status,0,result.stderr)
 assert.equal(result.stdout.trim(),root)
 assert.ok(result.stderr.includes('"'+root+'" --read-only --port 0'))
 assert.match(result.stderr,/product\.md/)
 assert.equal(readdirSync(root).length,8)
 assert.equal(readFileSync(join(root,'product.md'),'utf8').trim(),'# Product')
 const index=readFileSync(join(root,'INDEX.md'),'utf8')
 assert.notEqual(run().status,0)
 assert.equal(readFileSync(join(root,'INDEX.md'),'utf8'),index)
})

