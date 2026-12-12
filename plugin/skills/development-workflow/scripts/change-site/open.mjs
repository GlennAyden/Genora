import {show,folder} from './guide.mjs'
import {livePreview} from './live.mjs'
import {createServer} from 'node:http'
import {createHash} from 'node:crypto'
import {homedir} from 'node:os'
import {fileURLToPath} from 'node:url'
import {join,dirname,extname,resolve,relative,isAbsolute} from 'node:path'
import {readFileSync,writeFileSync,existsSync,mkdirSync,copyFileSync,realpathSync,readdirSync,statSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
const dir=dirname(fileURLToPath(import.meta.url)),[src,...rest]=process.argv.slice(2)
if(src==='guide'){try{show(rest)}catch(e){console.error(e.message);process.exitCode=1}process.exit(process.exitCode||0)}
if(!src)throw Error('node open.mjs <folder> [--change folder] [--model file] [--port 8787]')
const p=rest.indexOf('--port'),port=p<0?8787:Number(rest.splice(p,2)[1])
const base=join(homedir(),'.genora','4.0.2')
mkdirSync(base,{recursive:true})
const bin=join(base,createHash('sha256').update(readFileSync(join(dir,'package-lock.json'))).digest('hex').slice(0,12))
mkdirSync(bin,{recursive:true})
for(const f of readdirSync(dir))if(/\.(mjs|jsx|js|css|json)$/.test(f)&&resolve(dir)!==resolve(bin))copyFileSync(join(dir,f),join(bin,f))
const guides=join(bin,'Guidelines')
if(folder!==guides){
 mkdirSync(guides,{recursive:true})
 for(const f of readdirSync(folder))if(f.endsWith('.md'))copyFileSync(join(folder,f),join(guides,f))
}
if(!existsSync(join(bin,'.ready'))){
 const windows=process.platform==='win32'
 const res=spawnSync(windows?'cmd.exe':'npm',windows?['/d','/c','npm ci --no-audit --no-fund']:['ci','--no-audit','--no-fund'],{cwd:bin,stdio:'inherit'})
 if(res.status!==0)throw Error('Instalasi dependensi gagal')
 writeFileSync(join(bin,'.ready'),'4.0.2')
}
if(src==='context'){
 process.exit(spawnSync(process.execPath,[join(bin,'context.mjs'),...rest],{stdio:'inherit'}).status??1)
}
if(['init','scan','baseline','capture','choose'].includes(src)){
 process.exit(spawnSync(process.execPath,[join(bin,src==='choose'?'choose.mjs':'tools.mjs'),...(src==='choose'?rest:[src,...rest])],{stdio:'inherit'}).status??1)
}
const preview=await livePreview({base,bin,src,rest})
const mime={'.json':'application/json; charset=utf-8','.html':'text/html; charset=UTF-8','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.pdf':'application/pdf','.gif':'image/gif','.avif':'image/avif'}
const server=createServer((req,res)=>{
 try{
 if(req.headers.host!=='127.0.0.1:'+server.address().port||!['GET','HEAD'].includes(req.method))throw Error()
 const path=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname)
 res.setHeader('Cache-Control','no-store')
 if(preview.handle(path,res))return
 const out=preview.current()
 const file=realpathSync(join(out,path==='/'?(existsSync(join(out,'studio.html'))?'studio.html':'index.html'):path))
 const rel=relative(out,file)
 if(rel.startsWith('..')||isAbsolute(rel)||!statSync(file).isFile())throw Error()
 res.setHeader('Content-Type',mime[extname(file)]||'application/octet-stream')
 res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'")
 const bytes=readFileSync(file)
 res.end(extname(file)==='.html'?preview.inject(bytes,path.slice(1)):bytes)
 }catch{res.writeHead(404);res.end()}
})
server.on('error',e=>{if(e.code==='EADDRINUSE')server.listen(0,'127.0.0.1');else throw e})
server.on('listening',()=>console.log('Genora Studio http://127.0.0.1:'+server.address().port+'/'))
server.listen(port,'127.0.0.1')