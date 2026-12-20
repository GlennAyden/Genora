import {parseArgs} from 'node:util'
import {nextSteps} from './first-steps.mjs'
import {strictJSON} from './strict-json.mjs'
import {readFileSync,writeFileSync,mkdirSync,realpathSync} from 'node:fs'
import {join,dirname} from 'node:path'
import {traceInput,traceOptions} from './scan-regression.mjs'
import {readObservations,observeFlow} from './local-observations.mjs'
import {scanProject} from './scan-project.mjs'
import {inspectPrototype,hybrid} from './prototype-model.mjs'
import {captureViews,validatePlatformViews} from './platform-views.mjs'
import {schema} from './validate.mjs'
import {initialize,projectCommand} from './project-workflow.mjs'
import {editable,project,baselineHashes} from './project.mjs'
import {hash,local} from './studio.mjs'
const [cmd,path,...args]=process.argv.slice(2)
const read=f=>readFileSync(f,'utf8').replace(/^\uFEFF/,'')
const write=(f,obj)=>writeFileSync(f,JSON.stringify(obj,null,2)+'\n',{flag:'wx'})
if(cmd==='project'){
 const report=projectCommand([path,...args])
 console.log(path==='handoff'?JSON.stringify(report):JSON.stringify(report,null,2))
 if(report.quality?.status&&report.quality.status!=='ready'||report.strictWorkflow&&report.workflow?.status!=='ready')process.exitCode=1
}
else if(cmd==='init'){
 const i=args.indexOf('--capabilities')
 if(i>=0&&!args[i+1])throw Error('Profil diperlukan')
 if(!path)throw Error('Provide a new .room folder. Run node open.mjs init --help.')
 initialize(path,i===0?undefined:args[0],i<0?[]:args[i+1].split(',').map(x=>x.trim()))
 console.error(nextSteps(realpathSync(path)))
}
else if(cmd==='scan'){
 const root=realpathSync(path)
 const {values,positionals}=parseArgs({args,allowPositionals:true,options:{...traceOptions,observations:{type:'string'},'trace-target':{type:'string'},canvas:{type:'string'},incremental:{type:'boolean'},'forget-cache':{type:'boolean'},product:{type:'string',multiple:true},decisions:{type:'string'},apply:{type:'string'}}})
 if((values.observations!==undefined||values['trace-target']!==undefined)&&(values.apply!==undefined||values['forget-cache']))
  throw Error('Use local observations only with a scan report.')
 const events=readObservations(values.observations,values['trace-target'])
 if(values.canvas!==undefined&&(values.apply!==undefined||values['forget-cache']||positionals.length!==1))
  throw Error('Use --canvas only with a new JSON scan report.')
 if(values['forget-cache']){
  if(positionals.length||values.apply||values.incremental)throw Error('Use --forget-cache without output or --apply.')
  const {forgetScan}=await import('./scan-incremental.mjs')
  console.log(JSON.stringify({cleared:forgetScan(root,{products:values.product,...traceInput(values)})}))
  process.exit(0)
 }
 if(positionals.length!==(values.apply?0:1))throw Error('Choose a new report file or --apply <source>.')
 if(values.apply&&(values.incremental||values.deep||values.compare!==undefined))throw Error('Use a report file to review deep or compared results before applying screens.')
 const input=values.apply?editable(values.apply):null
 const prefix=input&&input.model.schemaVersion!==1?'r':'SCR-'
 const decisions=values.decisions!==undefined?(await import('./scan-review.mjs')).readDecisions(values.decisions):undefined
 const opts={prefix,products:values.product,decisions,deferCache:true,...traceInput(values)}
 if(values.incremental)opts.session=(await import('./scan-incremental.mjs')).scanSession(root,opts)
 const report=scanProject(root,opts)
 observeFlow(report.flow,events)
 const {screens}=report
 if(input){
  if(input.model.screens.length)throw Error('Scan hanya dapat mengisi kanvas kosong')
  if(input.model.targets?.length)throw Error('Periksa kandidat rute lalu tetapkan platform dan ID layar sebelum mengisi kanvas')
  input.model.screens=input.model.standardsVersion?screens.map(s=>({...s,status:'Planned'})):screens
  input.saveScreens()
 }else{
  let canvas,file
  const {codeIndex}=await import('./code-index.mjs')
  const index=codeIndex(report,undefined,{},root)
  report.codeRevision=index.revision
  if(values.canvas!==undefined){
   const {flowDestination,renderFlow}=await import('./flow-export.mjs')
   file=flowDestination(root,values.canvas,positionals[0])
   const {attachCode}=await import('./code-view.mjs')
   canvas=await renderFlow(attachCode(report.flow,index))
  }
  if(opts.session&&!opts.session.verify())throw Error('Sources changed. Retry a full scan on stable input.')
  write(positionals[0],report)
  if(file)writeFileSync(file,canvas,{flag:'wx'})
  if(opts.session&&!opts.session.commit())console.error(report.incremental?.retryRequired?'Sources changed. Retry a full scan on stable input.':'Report saved without a reusable baseline.')
 }
}else if(cmd==='baseline'){
 const root=realpathSync(path)
 const flags=args.filter(x=>x.startsWith('--'))
 if(!flags.length)write(args[0],baselineHashes(root,args.slice(1),false))
 else{
  const dryRun=flags.includes('--dry-run')
  if(!dryRun&&!flags.includes('--apply')||flags.some(x=>!['--apply','--dry-run','--replace'].includes(x))||!args[0].startsWith('--'))
   throw Error('baseline <folder> --apply [--dry-run] [--replace] <files...>')
  const input=project(root)
  const hashes=baselineHashes(root,args.filter(x=>!x.startsWith('--')))
  const report=input.saveBaseline(hashes,{dryRun,replace:flags.includes('--replace')})
  if(dryRun)console.log(JSON.stringify(report,null,2))
 }
}else if(cmd==='capture'){
 const [url,out,...ids]=args,base=new URL(url)
 const i=ids.indexOf('--revision')
 const revision=i>=0?ids.splice(i,2)[1]:undefined
 if(i>=0&&!revision?.trim())throw Error('Tentukan revisi kode yang diuji')
 if(!['127.0.0.1','localhost','[::1]'].includes(base.hostname)||base.protocol!=='http:'||base.username||base.password||!ids.length)throw Error('Gunakan origin HTTP loopback dan ID terpilih')
 const input=out==='--apply'?editable(path):null
 const m=input?.model??strictJSON(read(path),path),dest=input?.root||realpathSync(dirname(out))
 if(!input&&dest!==realpathSync(dirname(path)))throw Error('Simpan salinan model di folder yang sama')
 const batch=[...new Set(ids)].flatMap(id=>{
  const a=m.screens.find(x=>x.id===id)
  if(!/^[\w-]+$/.test(id)||!a)throw Error('ID tidak valid '+id)
  if(hybrid(a)&&(!revision||!a.codePrototype||a.codePrototype.revision===revision||a.codePrototype.url&&new URL(a.codePrototype.url).href===new URL(a.route,base).href))
   throw Error('Gunakan aplikasi dan revisi implementasi yang berbeda dari prototipe yang disetujui.')
  if(a.codePrototype&&(a.codePrototype.runtime!=='web'||inspectPrototype(m,a,dest,f=>readFileSync(local(dest,f))).prototypeState!=='approved'))
   throw Error('Capture aplikasi memerlukan prototipe web yang disetujui dan sesuai revisi.')
  const shots=captureViews(m,a,schema['x-genora'].viewports)
  if(!a.route||new URL(a.route,base).origin!==base.origin||!/^\/[\w./-]*$/.test(a.route))throw Error('Rute tidak valid '+id)
  return shots.map(x=>({...x,a}))
 })
 validatePlatformViews(m)
 const {chromium}=await import('playwright')
 const browser=await chromium.launch({channel:'chrome'})
 try{
 for(const {a,view,parts,viewport,colorScheme} of batch){
 const page=await browser.newPage({viewport,colorScheme,serviceWorkers:'block'})
 await page.route('**/*',r=>new URL(r.request().url()).origin===base.origin&&['GET','HEAD'].includes(r.request().method())?r.continue():r.abort())
 await page.routeWebSocket('**/*',ws=>ws.close())
 const response=await page.goto(new URL(a.route,base).href,{waitUntil:'load'})
 if(!response?.ok()||page.url()!==new URL(a.route,base).href)throw Error('Periksa respons atau pengalihan '+id)
 await page.evaluate(()=>document.fonts.ready)
 const png=await page.screenshot({animations:'disabled'})
 let dir=''
  for(const part of parts){
   dir+=part+'/'
   mkdirSync(join(dest,dir),{recursive:true})
   local(dest,dir)
  }
 const actual=dir+'capture-'+hash(png).slice(0,20)+'.png'
 try{writeFileSync(join(dest,actual),png,{flag:'wx'})}catch(e){if(e.code!=='EEXIST'||hash(readFileSync(local(dest,actual)))!==hash(png))throw e}
 if(view.actual&&view.actual!==actual){
  view.before=view.actual
  delete view.beforeAssetId
  if(view.actualAssetId)view.beforeAssetId=view.actualAssetId
  delete view.actualAssetId
 }
 if(m.standardsVersion||m.targets?.length)Object.assign(view,viewport)
 const captureMeta={...(a.codePrototype?{prototypeRevision:a.codePrototype.revision}:{}),captureKind:'browser',screenId:a.id,platformId:a.platformId,viewId:view.id,device:view.device,state:view.state,theme:view.theme,orientation:view.orientation,
  designRevision:view.design?hash(readFileSync(local(dest,view.design))):undefined,sha256:hash(png),revision}
 Object.assign(view,{actual,captured:new Date().toISOString(),captureMeta})
 await page.close()
 }
 validatePlatformViews(m)
 if(input)input.saveScreens()
 else write(out,m)
 }finally{await browser.close()}
}else throw Error('scan | baseline | capture')
