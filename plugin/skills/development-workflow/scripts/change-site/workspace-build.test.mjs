import assert from 'node:assert/strict'
import test from 'node:test'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'

test('all Workspace pages, including Quality metadata dialogs, bundle for the browser',async()=>{
 const dir=fileURLToPath(new URL('.',import.meta.url))
 const {metafile}=await build({absWorkingDir:dir,entryPoints:['workspace-shell.jsx','workspace-styles.css'],
  outdir:'out',write:false,metafile:true,platform:'browser',bundle:true,format:'esm',logLevel:'silent'})
 for(const name of ['overview','product','features','design','architecture','quality','releases','operations','knowledge','settings']){
  assert.ok(metafile.inputs['workspace-'+name+'.jsx'],name)
  assert.ok(metafile.inputs['workspace-data-'+name+'.mjs'],name)
 }
 assert.ok(metafile.inputs['workspace-quality-health.jsx'])
 assert.ok(!Object.keys(metafile.inputs).some(path=>path.endsWith('.test.mjs')))
})
