// Compare packaged files to their release snapshot without changing either copy.
import {createHash} from 'node:crypto'
import {readFileSync,realpathSync,existsSync} from 'node:fs'
import {join,resolve,relative,isAbsolute} from 'node:path'
import assert from 'node:assert/strict'
const source=resolve(import.meta.dirname,'../../../..')
const snapshot='source-snapshot.json'
const bytes=readFileSync(join(source,snapshot))
const items=JSON.parse(bytes).genora_release.packaged_files
assert.ok(items.length&&new Set(items.map(x=>x.target)).size===items.length)
for(const root of [source,...process.argv.slice(2).map(x=>realpathSync(x))]){
 assert.ok(bytes.equals(readFileSync(join(root,snapshot))),'Snapshot mismatch')
 const failures=[]
 for(const {target,sha256} of items){
  const file=join(root,target)
  if(!existsSync(file)){failures.push(target);continue}
  const path=relative(root,realpathSync(file))
  assert.ok(path&&!isAbsolute(path)&&!path.startsWith('..'))
  if(createHash('sha256').update(readFileSync(file)).digest('hex')!==sha256)failures.push(target)
 }
 assert.deepEqual(failures,[])
 console.log(JSON.stringify({root,verified:items.length,snapshot:true}))
}
