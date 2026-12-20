import {build} from 'esbuild'
import {bundleNotices} from './third-party.mjs'
import {realpathSync,lstatSync} from 'node:fs'
import {dirname,join,resolve} from 'node:path'
import {within} from './source-policy.mjs'

export function flowDestination(root,file,report){
 if(!file||!report||!file.toLowerCase().endsWith('.html'))throw Error('Expected --canvas <new.html> alongside a new JSON report.')
 const target=resolve(file),base=realpathSync(dirname(target))
 const json=resolve(report)
 if(within(realpathSync(root),base)||within(realpathSync(root),realpathSync(dirname(json))))
  throw Error('Write both the report and the canvas outside the scanned project.')
 if(target.toLowerCase()===json.toLowerCase()||[target,json].some(p=>lstatSync(p,{throwIfNoEntry:false})))
  throw Error('Choose distinct, unused canvas and report paths.')
 return target
}

// One offline, internal review file. The project cannot supply scripts,
// style sheets or markup, and no project code or Git information is bundled.
export async function renderFlow(flow){
 const result=await build({entryPoints:[join(import.meta.dirname,'flow-standalone.jsx')],
  outfile:'flow.js',bundle:true,format:'iife',platform:'browser',minify:true,write:false,metafile:true,
  legalComments:'inline',define:{'process.env.NODE_ENV':'"production"'}})
 const attribution=bundleNotices(import.meta.dirname,[result.metafile]).text.replaceAll('&','&amp;').replaceAll('<','&lt;')
 const part=extension=>result.outputFiles.find(f=>f.path.endsWith(extension)).text
 const data=JSON.stringify(flow).replaceAll('<','\\u003c')
 const style=part('.css').replace(/<\/style/gi,'<\\/style')
 const code=part('.js').replace(/<\/script/gi,'<\\/script')
 return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'+
  '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; script-src \'unsafe-inline\'; img-src data:; base-uri \'none\'; form-action \'none\'">'+
  '<title>Full-stack canvas · Genora Studio</title><style>'+style+
  '*{box-sizing:border-box}body{margin:0;padding:clamp(12px,2vw,32px);font:14px/1.5 system-ui,sans-serif;background:var(--paper);color:var(--text)}button,input{font:inherit;color:inherit}button{border:1px solid var(--line);background:var(--paper);border-radius:var(--radius);padding:6px 10px}header{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;padding-bottom:16px;margin-bottom:18px;border-bottom:1px solid var(--line);color:var(--muted)}header strong{color:var(--text)}'+
  '</style></head><body><header><strong>Genora Studio</strong><span>Static analysis · Offline copy</span></header><main id="workspace"></main>'+
  '<details><summary>Third-party notices</summary><pre style="white-space:pre-wrap;overflow-wrap:anywhere">'+attribution+'</pre></details>'+
  '<script type="application/json" id="flow-data">'+data+'</script><script>'+code+'</script></body></html>'
}
