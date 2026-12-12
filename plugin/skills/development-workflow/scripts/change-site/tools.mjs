import {readFileSync,writeFileSync,readdirSync,mkdirSync,realpathSync} from 'node:fs'
import {join,dirname,relative,extname} from 'node:path'
import {init,editable,project} from './project.mjs'
import {hash,local} from './studio.mjs'
const [cmd,path,...args]=process.argv.slice(2)
const read=f=>readFileSync(f,'utf8').replace(/^\uFEFF/,'')
const write=(f,obj)=>writeFileSync(f,JSON.stringify(obj,null,2)+'\n',{flag:'wx'})
if(cmd==='init')init(path,args[0])
else if(cmd==='scan'){
 const root=realpathSync(path),routes=new Map()
 function walk(dir){
 for(const e of readdirSync(dir,{withFileTypes:true})){
  const file=join(dir,e.name),rel=relative(root,file).replaceAll('\\','/')
  if(e.name.startsWith('.')||e.isSymbolicLink()||['node_modules','build','coverage','dist','vendor'].includes(e.name))continue
  if(e.isDirectory()){walk(file);continue}
  if(!/\.(jsx?|tsx?|vue|svelte|html)$/.test(e.name))continue
  function add(route){if(!routes.has(route))routes.set(route,{id:'r'+hash(route).slice(0,10),name:route,route,source:rel,status:'Kandidat',actions:[],views:[]})}
  const match=rel.match(/(?:^|\/)(?:app|routes)\/((?:[^/]+\/)*)(?:page\.[jt]sx?|\+page\.svelte)$/)
  if(match)add('/'+match[1].replace(/\/$/,'').replace(/\([^/]+\)\//g,''))
  if(/(^|\/)pages\//.test(rel)&&!rel.includes('pages/api/'))add('/'+rel.split('pages/').pop().replace(/\.[^.]+$/,'').replace(/(^|\/)index$/,''))
  if(extname(file)==='.html')add('/'+rel.replace(/index.html$/,''))
  for(const x of read(file).matchAll(/\bpath\s*[:=]\s*['"](\/[^'"\s]*)['"]/g))add(x[1])
 }}
 walk(root)
 if(args[0]==='--apply'){
  const input=editable(args[1])
  if(input.model.screens.length)throw Error('Scan hanya dapat mengisi kanvas kosong')
  input.model.screens=[...routes.values()]
  input.saveScreens()
 }else write(args[0],{title:'Inventaris rute',screens:[...routes.values()]})
}else if(cmd==='baseline'){
 const root=realpathSync(path)
 const hashes=Object.fromEntries(args.slice(1).map(f=>{
  const file=local(root,f)
  if(args[0]==='--apply'&&/^validation(?:[\\/]|[.]md$)/i.test(relative(root,file)))throw Error('Hindari baseline sirkular')
  return [f,hash(readFileSync(file))]
 }))
 if(args[0]==='--apply')project(root).saveBaseline(hashes)
 else write(args[0],hashes)
}else if(cmd==='capture'){
 const [url,out,...ids]=args,base=new URL(url)
 if(!['127.0.0.1','localhost','[::1]'].includes(base.hostname)||base.protocol!=='http:'||base.username||base.password||!ids.length)throw Error('Gunakan origin HTTP loopback dan ID terpilih')
 const input=out==='--apply'?editable(path):null
 const m=input?.model??JSON.parse(read(path)),dest=input?.root||realpathSync(dirname(out))
 if(!input&&dest!==realpathSync(dirname(path)))throw Error('Simpan salinan model di folder yang sama')
 const {chromium}=await import('playwright')
 const browser=await chromium.launch({channel:'chrome'})
 try{
 for(const id of ids){
 const a=m.screens.find(x=>x.id===id)
 if(!a?.route||new URL(a.route,base).origin!==base.origin||!/^\/[\w./-]*$/.test(a.route))throw Error('Rute tidak valid '+id)
 for(const [device,width,height] of [['Desktop',1280,800],['Tablet',820,1000],['Mobile',390,844]]){
 const page=await browser.newPage({viewport:{width,height},serviceWorkers:'block'})
 await page.route('**/*',r=>new URL(r.request().url()).origin===base.origin&&['GET','HEAD'].includes(r.request().method())?r.continue():r.abort())
 await page.routeWebSocket('**/*',ws=>ws.close())
 const response=await page.goto(new URL(a.route,base).href,{waitUntil:'load'})
 if(!response?.ok()||page.url()!==new URL(a.route,base).href)throw Error('Periksa respons atau pengalihan '+id)
 await page.evaluate(()=>document.fonts.ready)
 const png=await page.screenshot({animations:'disabled'}),actual='capture-'+hash(png).slice(0,20)+'.png'
 try{writeFileSync(join(dest,actual),png,{flag:'wx'})}catch(e){if(e.code!=='EEXIST'||hash(readFileSync(local(dest,actual)))!==hash(png))throw e}
 const views=a.views??=[]
 let view=views.find(v=>v.device===device&&v.state==='Default')
 if(!view){view={device,state:'Default'};views.push(view)}
 if(view.actual)view.before=view.actual
 Object.assign(view,{actual,captured:new Date().toISOString()})
 await page.close()
 }}
 if(input)input.saveScreens()
 else write(out,m)
 }finally{await browser.close()}
}else throw Error('scan | baseline | capture')