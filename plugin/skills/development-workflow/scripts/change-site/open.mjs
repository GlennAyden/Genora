import {scannerNodeArgs} from './runtime-check.mjs'
import {doctor,installation,readyForOffline} from './runtime-check.mjs'
import {previewSummary} from './local-privacy.mjs'
import {runtime,ensure} from './studio-runtime.mjs'
import {previewPolicy} from './prototype-player.mjs'
import {show,folder} from './guide.mjs'
import {livePreview,previewInputs} from './live.mjs'
import {assetPolicy} from './performance-data.mjs'
import {readFile} from 'node:fs/promises'
import {createServer} from 'node:http'
import {createHash} from 'node:crypto'
import {homedir} from 'node:os'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {join,dirname,extname,relative,isAbsolute} from 'node:path'
import {readFileSync,existsSync,mkdirSync,realpathSync,statSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {helpFor} from './cli-help.mjs'
import {checkSource} from './source-choice.mjs'
import './cli-errors.mjs'
const args=process.argv.slice(2)
function flag(name){
 const index=args.indexOf(name)
 if(index<0)return false
 args.splice(index,1)
 return true
}
if(flag('--debug'))process.env.GENORA_CLI_DEBUG='1'
const explicit=flag('--source-here')
const help=helpFor(args)
if(help){console.log(help);process.exit(0)}
const dir=dirname(fileURLToPath(import.meta.url)),[src,...rest]=args
if(src==='project'&&['detect','route'].includes(rest[0])){
 const {projectProbe}=await import('./project-detection.mjs')
 console.log(JSON.stringify(projectProbe(rest),null,2))
 process.exit(0)
}
if(src==='storage'&&rest.length===2&&rest[1]==='--uninstall-preview'){
 const {uninstallPreview}=await import('./storage-portability.mjs')
 console.log(JSON.stringify(uninstallPreview(),null,2))
 process.exit(0)
}
if(src==='lifecycle'){
 const {lifecycle}=await import('./lifecycle.mjs')
  console.log(JSON.stringify(lifecycle(rest),null,2))
 process.exit(0)
}
if(src==='offline'){
 const {kit}=await import('./runtime-kit.mjs')
  console.log(JSON.stringify(kit(installation(dir),rest),null,2))
 process.exit(0)
}
if(src==='profiles'){
 const {profiles}=await import('./profiles.mjs')
 console.log(profiles(dir,rest))
 process.exit(0)
}
if(src==='doctor'){
 const report=doctor(dir)
 console.log(JSON.stringify(report,null,2))
 process.exit(rest.includes('--strict')&&!readyForOffline(report)?1:0)
}
if(src==='supply'){
 const {supplyCheck}=await import('./supply-check.mjs')
 console.log(JSON.stringify(supplyCheck(dir,rest[0]),null,2))
 process.exit(0)
}
if(src==='standard'){
 const {showStandard}=await import('./standard-library.mjs')
 showStandard(rest[0]||'list',rest.includes('--platform'))
 process.exit(0)
}
if(src==='version'){
 const {recommend}=await import('./version.mjs')
 console.log(JSON.stringify(recommend(...rest),null,2))
 process.exit(0)
}
if(src==='guide'){show(rest);process.exit(0)}
if((src==='example'||src==='init')&&rest[0]&&!rest[0].startsWith('-')){
 const {projectDestination}=await import('./project-destination.mjs')
 projectDestination(rest[0])
}
if(!explicit&&src!=='project')checkSource(args)
const p=rest.indexOf('--port'),port=p<0?8787:Number(rest.splice(p,2)[1])
const {version:studioVersion}=JSON.parse(readFileSync(join(dir,'package.json'),'utf8'))
const base=join(homedir(),'.genora',studioVersion)
mkdirSync(base,{recursive:true})
const spec=installation(dir,base)
const maintenance=['repair','prepare'].includes(src)
if(maintenance&&rest.some(arg=>arg!=='--offline'))throw Error('Expected prepare or repair [--offline]')
const selected=ensure(spec,{offline:maintenance&&rest.includes('--offline'),force:src==='repair'})
const bin=runtime(base,dir,folder,undefined,selected)
if(maintenance){
 console.log(JSON.stringify(doctor(dir,base,selected),null,2))
 process.exit(0)
}
if(src==='storage'){
 const {storageCommand}=await import(pathToFileURL(join(bin,'local-retention.mjs')))
 const [root,...args]=rest
 console.log(JSON.stringify({...storageCommand(realpathSync(root),args),previews:previewSummary(base,root)},null,2))
 process.exit(0)
}
if(src==='redact'){
 const {redact}=await import(pathToFileURL(join(bin,'public-media.mjs')))
 const [source,input,replacement,...boxes]=rest
 console.log(JSON.stringify(redact(source,input,replacement,boxes.map(b=>b.split(',').map(Number)))))
 process.exit(0)
}
function dispatch(script,...args){
 const hook=pathToFileURL(join(bin,'cli-errors.mjs')).href
 const child=spawnSync(process.execPath,[...scannerNodeArgs,'--import',hook,join(bin,script+'.mjs'),...args],{stdio:'inherit'})
 if(child.error)throw child.error
 process.exit(child.status??1)
}
if(src==='export'){
 const [source,...args]=rest
 if(!source)throw Error('Provide an export source')
 dispatch('build','--source',source,...args)
}
if(src==='example')dispatch('book-example',join(dir,'../../../studio-content/references/Examples.md'),...rest)
if(src==='architecture')dispatch('content',src,...rest)
if(src==='context'||src==='content')dispatch(src,...rest)
if(src==='prototype')dispatch('prototype-cli',...rest)
if(src==='choose')dispatch('choose',...rest)
if(['project','init','scan','baseline','capture'].includes(src))dispatch('tools',src,...rest)
if(rest.some(x=>/^--(?:plan|export-preview)(?:=|$)/.test(x)))throw Error('Use open.mjs export for static exports')
const readOnly=rest.includes('--read-only')
if(readOnly){
 if(rest.includes('--sync'))throw Error('Pilih --read-only atau --sync')
 rest.splice(rest.indexOf('--read-only'),1)
}
const inputs=previewInputs(src,rest,dir,base)
const preview=await livePreview({base,bin,...inputs,readOnly,health:doctor(dir,base,selected)})
const {selectionEndpoint}=await import(pathToFileURL(join(bin,'selection-http.mjs')))
const selection=selectionEndpoint(inputs.src,inputs.rest,preview.editRevision,readOnly,preview.refresh)
const mime={'.ico':'image/x-icon','.woff':'font/woff','.woff2':'font/woff2','.ttf':'font/ttf','.otf':'font/otf','.mp4':'video/mp4','.webm':'video/webm','.mp3':'audio/mpeg','.ogg':'audio/ogg','.flac':'audio/flac','.wav':'audio/wav','.m4a':'audio/mp4','.aac':'audio/aac','.txt':'text/plain; charset=utf-8','.json':'application/json; charset=utf-8','.html':'text/html; charset=UTF-8','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.pdf':'application/pdf','.gif':'image/gif','.avif':'image/avif'}
const server=createServer(async(req,res)=>{
 try{
 if(req.headers.host!=='127.0.0.1:'+server.address().port)throw Error()
 const url=new URL(req.url,'http://127.0.0.1')
 const path=decodeURIComponent(url.pathname)
 res.setHeader('Cache-Control','no-store')
 if(path==='/_gw/selection')return selection.handle(req,res)
 if(!['GET','HEAD'].includes(req.method))throw Error()
 if(preview.handle(path,res))return
 // Preserve the generation identity across the asynchronous file read.
 const view=preview.snapshot(),out=view.out
 // Browsers probe this path even when the preview has no site icon.
 // Respect a supplied icon and keep ordinary missing files as 404s.
 if(path==='/favicon.ico'&&!existsSync(join(out,'favicon.ico'))){
  res.writeHead(204);res.end();return
 }
 const file=realpathSync(join(out,path==='/'?(existsSync(join(out,'studio.html'))?'studio.html':'index.html'):path))
 const rel=relative(out,file)
 if(rel.toLowerCase()==='live-pixels.json'||rel.startsWith('..')||isAbsolute(rel)||!statSync(file).isFile())throw Error()
 res.setHeader('Content-Type',mime[extname(file)]||'application/octet-stream')
 const policyCache=assetPolicy(rel.replaceAll('\\','/'))
 res.setHeader('Cache-Control',policyCache)
 const body=await readFile(file)
 const bytes=rel==='studio.html'?selection.inject(body):body
 if(policyCache==='private, no-cache'){
  const tag='"'+createHash('sha256').update(bytes).digest('hex')+'"'
  res.setHeader('ETag',tag)
  if(req.headers['if-none-match']===tag){res.writeHead(304);res.end();return}
 }
 const policy=rel==='studio.html'?previewPolicy(bytes.toString()):''
 // Only generated, numbered figures can be embedded in the same Studio.
 const figure=url.searchParams.get('figure')
 const embedded=/^(?:doc-\d+|document-[\w-]+)\.html$/.test(rel)&&/^[1-9]\d*$/.test(figure)&&bytes.includes('<figure class="diagram" id="diagram-'+figure+'"')
 const ancestors=embedded?"'self'":"'none'"
 res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors "+ancestors+"; base-uri 'none'"+policy)
 res.end(extname(file)==='.html'?preview.inject(bytes,path.slice(1),view):bytes)
 }catch{res.writeHead(404);res.end()}
})
server.on('error',e=>{if(e.code==='EADDRINUSE')server.listen(0,'127.0.0.1');else throw e})
server.on('listening',()=>console.log('Genora Studio http://127.0.0.1:'+server.address().port+'/'))
server.listen(port,'127.0.0.1')
