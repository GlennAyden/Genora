import {posix} from 'node:path'
import {strictJSON} from './strict-json.mjs'
import {testCandidate} from './test-sources.mjs'
import {htmlPage} from './scan-vite.mjs'
import {viteRoots,pageConfig} from './scan-mounts.mjs'

const sorted=set=>[...set].sort()
function add(map,key,id){
 if(!map.has(key))map.set(key,new Set())
 map.get(key).add(id)
}

// Observe conventions only. Do not infer a complete layout from framework defaults.
const packages={next:'Next.js',react:'React','react-native':'React Native',vue:'Vue',svelte:'Svelte',
 vite:'Vite','@supabase/supabase-js':'Supabase',
 '@angular/core':'Angular',electron:'Electron','@tauri-apps/api':'Tauri',express:'Express','@nestjs/core':'NestJS'}
const directories={web:'web',frontend:'web',mobile:'mobile',api:'api',backend:'api',jobs:'job',cli:'cli',
 database:'database',prisma:'database',migrations:'database',shared:'shared',config:'config'}
export function architectureProfile(files,read,limits,workerEntries=new Set()){
 const httpRoots=new Set([...workerEntries].map(path=>path.match(/^((?:.*\/)?(?:workers?|[^/]+-worker))\//i)?.[1]))
 const kinds=new Set(),frameworks=[]
 function observe(name,source,via){
  technologies.add(name)
  frameworks.push({name,source,via})
 }
 const roots=new Map(),technologies=new Set(),entryPoints=[]
 const configs=viteRoots(files,read,limits),viteInputs=new Set(),inventory=new Set(files)
 const manifestsAt=new Set(files.filter(f=>posix.basename(f)==='package.json').map(f=>posix.dirname(f)))
 let manifests=0
 for(const path of files){
  if(/(?:^|\/)(?:fixtures?|mocks?|testdata)\//i.test(path))continue
  if(testCandidate(path)||/(?:^|\/)(?:__tests__|tests?|spec|e2e|androidTest|integration_test)\//i.test(path)){
   const dir=/^((?:[^/]+\/)*?(?:__tests__|tests?|spec|e2e|androidTest|integration_test))\//i.exec(path)
   if(dir)add(roots,'tests',dir[1])
   continue
  }
  if(posix.basename(path)==='manifest.json'){
   try{
    if(++manifests>128)throw Error('Limit')
    const manifest=strictJSON(read(path))
    if([2,3].includes(manifest?.manifest_version)){
     kinds.add('extension')
     add(roots,'web',posix.dirname(path))
     if(manifest.background?.service_worker)kinds.add('worker')
    }
   }catch{limits.add('Some manifests could not be read within the scan limits.')}
   continue
  }
  if(posix.basename(path)==='package.json'){
   try{
    if(++manifests>128)throw Error('Limit')
    const pkg=strictJSON(read(path))
    for(const name of Object.keys(packages))
     if(Object.hasOwn(pkg.dependencies||{},name)||Object.hasOwn(pkg.devDependencies||{},name))observe(packages[name],path,'manifest')
   }catch{limits.add('Some manifests could not be read within the scan limits.')}
   continue
  }
  if(/\.py$/.test(path)){
   technologies.add('Python')
   try{
    // Source evidence only. Ignore docstrings, comments and quoted examples.
    const imports=read(path).replace(/"""[\s\S]*?(?:"""|$)|'''[\s\S]*?(?:'''|$)|#[^\n]*|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g,' ')
    if(imports.split('\n').some(line=>/^\s*from\s+fastapi(?:\.|\s+import\b)/.test(line)||
     /^\s*import\s+/.test(line)&&line.replace(/^\s*import\s+/,'').split(',').some(s=>/^\s*fastapi(?:[\s.]|$)/.test(s))))
     observe('FastAPI',path,'import')
   }catch{limits.add('Some Python imports could not be inspected within the scan limits.')}
  }
  if(/\.kt$/.test(path))technologies.add('Kotlin')
  if(/\.swift$/.test(path))technologies.add('Swift')
  if(/\.csproj$/.test(path))technologies.add('.NET')
  if(/\.dart$/.test(path))technologies.add('Dart')
  if(/\.prisma$/.test(path))technologies.add('Prisma')
  if(configs.size&&path.endsWith('.html')){
   const cfg=pageConfig(path,configs,inventory)
   if(cfg){
    const dir=cfg.dir.replace(/\/$/,'')||'.'
    if(!htmlPage(path,cfg))continue
    if(cfg.entries.has(path.slice(cfg.dir.length))){
     add(roots,'web',dir)
     viteInputs.add(path)
     continue
    }
   }
  }
  if(!/\.(?:[cm]?[jt]sx?|py|rb|php|vue|svelte|html|kt|java|cs|swift|dart|go|rs|prisma|sql)$/.test(path))continue
  const api=/^((?:.*\/)?(?:app|pages)\/api)\//.exec(path)
  const page=/^((?:.*\/)?pages)\/|^((?:.*\/)?(?:app|routes))\/(?:.*\/)?(?:page\.[jt]sx?|\+page\.svelte)$/.exec(path)
  const module=/^((?:.*\/)?(web|frontend|mobile|api|backend|jobs|cli|database|prisma|migrations|shared|config))\//.exec(path)
  const native=/^((?:.*\/)?(?:android|ios))\//.exec(path)
  // Report product roles independently of the schema's allowed layout keys.
  const cron=/^((?:.*\/)?(?:cron|schedules|scheduled|jobs))\//i.exec(path)
  const worker=/^((?:.*\/)?(?:workers?|[^/]+-worker))\//i.exec(path)
  const script=/^((?:(?:apps|packages|tools)\/[^/]+\/)?(?:src\/)?(?:scripts|tools|cli))\//i.exec(path)
  const extension=/^((?:(?:apps|packages|products)\/)?(?:extensions?|[^/]+-extension))\//i.exec(path)
  const library=/^((?:packages\/(?:common|core|ui|utils|shared|contracts|types)|shared|contracts|common))\//i.exec(path)
  if(extension){kinds.add('extension');add(roots,'web',extension[1])}
  if(cron){kinds.add('scheduled job');add(roots,'job',cron[1])}
  if(worker){kinds.add('worker');add(roots,httpRoots.has(worker[1])?'api':'job',worker[1])}
  if(script&&!api&&!page){kinds.add('tool');add(roots,'cli',script[1])}
  if(library&&!api&&!page){kinds.add('shared library');add(roots,'library',library[1])}
  const migration=/^((?:.*\/)?drizzle)\/.+\.sql$/i.exec(path)
  if(migration)add(roots,'database',migration[1])
  else if(api)add(roots,'api',api[1])
  else if(page)add(roots,'web',page[1]||page[2])
  else if(native&&/\.(?:kt|java|swift)$/.test(path))add(roots,'mobile',native[1])
  else if(module&&!library&&!(module[2]==='api'&&/(?:^|\/)(?:lib|types|utils|clients?|sdk|generated)\/api\//i.test(path)))add(roots,directories[module[2]],module[1])
  else if(/^(?:.*\/)?(?:App|main)\.(?:jsx|tsx|vue|svelte)$/.test(path))entryPoints.push(posix.dirname(path))
  else if(/\.html$/.test(path))add(roots,'static',posix.dirname(path))
 }
 // A React app's nested page components do not constitute extra web roots.
 for(const path of entryPoints)if(path!=='.'&&technologies.has('Vite')&&!technologies.has('Next.js')){
  for(const dir of roots.get('web')||[])if(dir.startsWith(path+'/')&&dir.endsWith('/pages')&&!manifestsAt.has(dir))roots.get('web').delete(dir)
 }
 for(const path of entryPoints){
  if(technologies.has('React Native')&&technologies.has('Next.js'))continue
  add(roots,technologies.has('React Native')?'mobile':'web',path)
 }
 if(roots.has('api')||roots.has('mobile')||entryPoints.length||roots.has('web')&&!kinds.has('extension'))kinds.add('application')
 const roles=sorted(roots.keys())
 const capabilities=roles.filter(role=>!['shared','config','tests'].includes(role))
 const layout={},counts=new Map()
 for(const [role,values] of roots)for(const dir of values)add(counts,dir.toLowerCase(),role)
 for(const role of roles){
  const paths=roots.get(role),[dir]=paths
  if(paths.size>1){limits.add('Multiple '+role+' roots need review.');continue}
  if(!capabilities.length||dir==='.'||/[\s#]/.test(dir))continue
  if(['shared','config'].includes(role)&&!capabilities.some(c=>!['static','database','docs'].includes(c)))continue
  if(counts.get(dir.toLowerCase()).size!==1)continue
  layout[role]=dir
 }
 const observed=Object.fromEntries(roles.map(role=>[role,sorted(roots.get(role))]))
 const result={status:roles.length||technologies.size?'candidate':'unknown',capabilities,technologies:sorted(technologies),roots:observed}
 if(frameworks.length)result.frameworks=frameworks
 if(viteInputs.size)result.viteInputs=sorted(viteInputs)
 if(kinds.size)result.roles=sorted(kinds)
 if(Object.keys(layout).length)result.codeLayout={roots:layout,reason:'Observed repository paths. Confirm ownership before adopting.'}
 return result
}
