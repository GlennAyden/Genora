// Checkpoint a verified installation. Only Codex activates or removes the plugin.
import {existsSync,readFileSync,writeFileSync,realpathSync,mkdirSync,mkdtempSync,readdirSync,renameSync,rmSync,cpSync} from 'node:fs'
import {homedir,tmpdir} from 'node:os'
import {resolve,join,dirname} from 'node:path'
import {spawnSync} from 'node:child_process'
import {installation,locate,readJSON,sha,inspectModules} from './runtime-check.mjs'
import {publishSources} from './studio-runtime.mjs'
import {kit} from './runtime-kit.mjs'
import {safeDirectory} from './checkpoints.mjs'

const generator='skills/development-workflow/scripts/change-site',marketFile='.agents/plugins/marketplace.json'
const home=process.env.CODEX_HOME||join(homedir(),'.codex')
const cache=join(home,'plugins/cache/genora-local/genora')
const backups=join(homedir(),'.genora/recovery-v1/installations')
const digest=value=>sha(JSON.stringify(value))
export function inspect(root){
 const manifest=readJSON(join(root,'.codex-plugin/plugin.json')),version=manifest.version
 const snapshot=readJSON(join(root,'source-snapshot.json'))
 if(manifest.name!=='genora'||!/^\d+\.\d+\.\d+$/.test(version)||version!==snapshot.version)throw Error('Invalid Genora manifest or snapshot version')
 const files=new Map(snapshot.genora_release.packaged_files.map(row=>[row.target,row.sha256]))
 if(files.size!==snapshot.genora_release.packaged_files.length)throw Error('Duplicate paths in snapshot')
 function walk(prefix){
  for(const f of readdirSync(join(root,prefix),{withFileTypes:true})){
   const name=prefix+f.name
   if(f.isDirectory())walk(name+'/')
   else if(!f.isFile()||name!=='source-snapshot.json'&&
    (files.get(name)!==sha(readFileSync(join(root,name)))||!files.delete(name)))throw Error('Unexpected file or snapshot mismatch: '+name)
  }
 }
 walk('')
 if(files.size)throw Error('Incomplete package: '+files.keys().next().value)
 const spec=installation(join(root,generator))
 if(spec.version!==version||spec.lock.version!==version)throw Error('Version mismatch between plugin, Studio and lockfile')
 return {version,snapshot:sha(readFileSync(join(root,'source-snapshot.json'))),target:spec.target,lock:spec.lockHash}
}
export function marketplace(root){
 const m=readJSON(join(root,marketFile)),items=m.plugins?.filter(p=>p.name==='genora')
 if(m.name!=='genora-local'||items?.length!==1||items[0].source?.source!=='local'||items[0].source.path!=='./plugin'||realpathSync(join(root,'plugin'))!==join(realpathSync(root),'plugin'))
  throw Error('Expected genora-local pointing to ./plugin')
 return {name:m.name,plugins:[items[0]]}
}
function smoke(root){
 const spec=installation(join(root,generator)),active=locate(spec)
 if(!active.verified)throw Error('Prepare the runtime for '+spec.version+' before updating')
 const bin=publishSources(active.path,spec.dir,resolve(spec.dir,'../../references/Guidelines'))
 const tmp=mkdtempSync(join(tmpdir(),'genora-preflight-'))
 try{
  const out=join(tmp,'site')
  const result=spawnSync(process.execPath,[join(bin,'build.mjs'),'--source',join(spec.dir,'demo'),'--out',out],
   {cwd:tmp,windowsHide:true,timeout:120000,encoding:'utf8',env:{...process.env,npm_config_offline:'true'}})
  if(result.status!==0||!existsSync(join(out,'index.html')))throw Error('Sample export failed for '+spec.version+': '+String(result.stderr||result.error).slice(-420))
 }finally{rmSync(tmp,{recursive:true,force:true,maxRetries:3})}
}
export function cacheVersions(parent){
 const installed=[],incomplete=[]
 for(const f of readdirSync(parent,{withFileTypes:true})){
  if(!f.isDirectory()||!/^\d+\.\d+\.\d+$/.test(f.name))continue
  const list=existsSync(join(parent,f.name,'.codex-plugin/plugin.json'))?installed:incomplete
  list.push(f.name)
 }
 return {installed:installed.sort(),incomplete:incomplete.sort()}
}
function plan(root,artifact){
 const market=marketplace(root),candidate=inspect(join(root,'plugin'))
 const {installed:versions,incomplete}=cacheVersions(cache)
 if(versions.length!==1)throw Error('Need one unambiguous installed Genora version. Check codex plugin list.')
 const installed=inspect(join(cache,versions[0]))
 if(installed.version!==versions[0])throw Error('Cache version mismatch')
 if(artifact&&inspect(artifact).snapshot!==candidate.snapshot)throw Error('Artifact differs from source')
 const config=join(home,'config.toml')
 const report={incomplete,marketplace:market.name,installed,candidate,artifactChecked:!!artifact,identical:installed.snapshot===candidate.snapshot}
 for(const [label,path] of [['installed',join(cache,installed.version)],['candidate',join(root,'plugin')]]){
  const spec=installation(join(path,generator))
  report[label].runtime=locate(spec).state
 }
 return {...report,confirm:digest([root,artifact,market,report,cache,existsSync(config)?sha(readFileSync(config)):null])}
}
// Older launchers read a fixed location. Never replace a conflicting directory.
function restoreLegacy(spec,unpack){
 if(existsSync(spec.root))throw Error('Legacy runtime path occupied. Keep it and inspect manually.')
 const parent=dirname(spec.root)
 if(!existsSync(parent))safeDirectory(parent)
 const stage=mkdtempSync(join(parent,'.legacy-'))
 try{
  for(const f of ['package.json','package-lock.json'])writeFileSync(join(stage,f),readFileSync(join(spec.dir,f)))
  unpack(stage)
  if(inspectModules(spec,stage).length)throw Error('Legacy module verification failed')
  writeFileSync(join(stage,'.ready'),spec.version,{flag:'wx'})
  renameSync(stage,spec.root)
 }finally{if(existsSync(stage))rmSync(stage,{recursive:true,force:true,maxRetries:3})}
}
function restore(id,token){
 if(!/^[a-f0-9]{64}$/.test(id))throw Error('Invalid checkpoint ID')
 const root=join(backups,id),record=readJSON(join(root,'verified.json')),path=join(root,'plugin')
 if(digest(record)!==id||inspect(path).snapshot!==record.installed.snapshot||digest(marketplace(root))!==record.market)throw Error('Checkpoint mismatch')
 const spec=installation(join(path,generator)),file=join(root,'runtime.kit')
 if(kit(spec,['inspect',file]).sha256!==record.sha256)throw Error('Checkpoint kit changed')
 if(!token)return {version:spec.version,confirm:id,effect:'Verify and recover the runtime if missing. Activate through Codex separately.'}
 if(token!==id)throw Error('Confirmation mismatch')
 if(!locate(spec).verified)kit(spec,['install',file,'--sha256',record.sha256],existsSync(join(spec.dir,'runtime-check.mjs'))?undefined:restoreLegacy)
 smoke(path)
 return {marketplace:root,version:spec.version,exportVerified:true,activated:false}
}
export function lifecycle([action,path,...options]){
 const token=options.at(-2)==='--confirm'?options.splice(-2)[1]:undefined
 if(action==='restore'&&path&&!options.length)return restore(path,token)
 if(action!=='plan'||!path||options.length&&!(options.length===2&&options[0]==='--artifact'))throw Error('lifecycle plan <marketplace> [--artifact <extracted-plugin>] [--confirm <digest>] or lifecycle restore <id> [--confirm <id>]')
 const root=realpathSync(path),artifact=options.length?realpathSync(options[1]):null
 const report=plan(root,artifact)
 if(!token)return report
 if(token!==report.confirm)throw Error('Installation changed. Preview again.')
 smoke(join(root,'plugin'))
 safeDirectory(dirname(backups))
 safeDirectory(backups)
 const stage=mkdtempSync(join(backups,'.pending-'))
 try{
  const path=join(stage,'plugin'),market=marketplace(root)
  cpSync(join(cache,report.installed.version),path,{recursive:true,errorOnExist:true,force:false})
  mkdirSync(dirname(join(stage,marketFile)),{recursive:true})
  writeFileSync(join(stage,marketFile),JSON.stringify(market))
  if(inspect(path).snapshot!==report.installed.snapshot)throw Error('Installed files changed')
  smoke(path)
  const {sha256}=kit(installation(join(path,generator)),['pack',join(stage,'runtime.kit')])
  if(plan(root,artifact).confirm!==token)throw Error('Update inputs changed. Preview again.')
  const record={installed:report.installed,market:digest(market),sha256,created:new Date().toISOString()}
  const checkpoint=digest(record)
  writeFileSync(join(stage,'verified.json'),JSON.stringify(record),{flag:'wx',flush:true})
  renameSync(stage,join(backups,checkpoint))
  return {...report,checkpoint,exportVerified:true,activated:false}
 }finally{if(existsSync(stage))rmSync(stage,{recursive:true,force:true,maxRetries:3})}
}
