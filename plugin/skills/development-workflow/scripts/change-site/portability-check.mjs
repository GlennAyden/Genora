// Opt-in integration batch. No changes to the caller's Codex or Studio profile.
import assert from 'node:assert/strict'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {join,resolve,dirname,delimiter} from 'node:path'
import {tmpdir} from 'node:os'
import {existsSync,mkdirSync,mkdtempSync,writeFileSync,readFileSync,rmSync,cpSync,realpathSync,renameSync} from 'node:fs'
import {parseArgs} from 'node:util'
import {installation,generations,sha,npmCommand} from './runtime-check.mjs'

const {values}=parseArgs({options:{online:{type:'boolean'},codex:{type:'string'},previous:{type:'string'}}})
assert.equal(!!values.codex,!!values.previous,'Pass both --codex <executable> and --previous <trusted extracted plugin>')
const here=import.meta.dirname,repo=resolve(here,'../../../../..'),entry=join(here,'open.mjs')
const temp=realpathSync(mkdtempSync(join(tmpdir(),'Genora ü '))),config=join(temp,'.codex')
const env={...process.env,HOME:temp,USERPROFILE:temp,CODEX_HOME:config,APPDATA:join(temp,'roaming'),LOCALAPPDATA:join(temp,'local'),
 npm_config_offline:values.online?'false':'true',npm_config_update_notifier:'false',npm_config_userconfig:join(temp,'.npmrc')}
for(const key of Object.keys(env))if(/^path$/i.test(key))delete env[key]
const system=process.platform==='win32'?join(process.env.SystemRoot,'System32'):join(temp,'empty')
env.PATH=[dirname(process.execPath),process.env.PATH].join(delimiter)
for(const name of Object.keys(env))if(/^codex_/i.test(name)&&name!=='CODEX_HOME')delete env[name]
const offline={...env,PATH:system,npm_config_offline:'true',npm_config_registry:'http://127.0.0.1:1/',npm_config_cache:join(temp,'empty-cache')}
const report={node:process.version,platform:process.platform,arch:process.arch,host:'skipped'}
const run=(file,args,profile=env,cwd=temp)=>promisify(execFile)(file,args,{cwd,env:profile,timeout:240000,windowsHide:true,maxBuffer:4*1024*1024}).then(r=>r.stdout)
const cli=(args,profile=offline)=>run(process.execPath,[entry,...args],profile).then(JSON.parse)
const base=join(temp,'.genora'),spec=installation(here,join(base,JSON.parse(readFileSync(join(here,'package.json'))).version))
const project=join(temp,'project','.room')
const snapshot=join(repo,'plugin/source-snapshot.json')
Object.assign(report,{version:spec.version,lock:spec.lockHash,snapshot:existsSync(snapshot)?sha(readFileSync(snapshot)):null})
async function host(){
 const binary=realpathSync(values.codex)
 const plugin=(...args)=>run(binary,['plugin',...args],env)
 const old=join(temp,'earlier')
 cpSync(realpathSync(values.previous),join(old,'plugin'),{recursive:true})
 cpSync(join(repo,'.agents/plugins'),join(old,'.agents/plugins'),{recursive:true})
 const prefs=join(config,'config.toml')
 mkdirSync(config,{recursive:true});writeFileSync(prefs,'model_reasoning_effort = "medium"\n',{flag:'wx'})
 const preserved=()=>assert.match(readFileSync(prefs,'utf8'),/model_reasoning_effort\s*=\s*"medium"/)
 let registered=false
 async function install(path){
  if(registered)await plugin('marketplace','remove','genora-local')
  registered=true
  await plugin('marketplace','add',path)
  await plugin('add','genora@genora-local')
  preserved()
 }
 await install(old)
 const prevDir=join(old,'plugin','skills/development-workflow/scripts/change-site')
 const version=JSON.parse(readFileSync(join(prevDir,'package.json'))).version
 assert.match(version,/^\d+\.\d+\.\d+$/)
 const previous=installation(prevDir,join(base,version))
 assert.notEqual(previous.root,spec.root,'Use a distinct previous release')
 mkdirSync(previous.root,{recursive:true})
 for(const file of ['package.json','package-lock.json'])cpSync(join(prevDir,file),join(previous.root,file))
 const ci=npmCommand(['ci','--no-audit','--no-fund','--include=optional'],{cwd:previous.root,env,timeout:240000})
 assert.equal(ci.status,0,ci.stderr)
 writeFileSync(join(previous.root,'.ready'),version)
 const plan=['lifecycle','plan',repo,'--artifact',join(repo,'plugin')]
 const preview=await cli(plan)
 assert.equal(preview.installed.version,version)
 const {checkpoint}=await cli([...plan,'--confirm',preview.confirm])
 await install(repo)
 assert.ok((await cli(plan)).identical)
 const active=join(config,'plugins/cache/genora-local/genora',spec.version,'skills/development-workflow/scripts/change-site')
 const testProject=join(temp,'external-example')
 await run(process.execPath,['open.mjs','example',testProject],offline,active)
 assert.ok(existsSync(join(testProject,'.room/product.md')))
 assert.ok((await cli(plan)).identical)
 renameSync(previous.root,join(temp,'detached'))
 const restored=await cli(['lifecycle','restore',checkpoint,'--confirm',checkpoint])
 assert.ok(restored.exportVerified)
 await install(restored.marketplace)
 assert.equal((await cli(plan)).installed.snapshot,preview.installed.snapshot)
 await install(repo)
 assert.ok((await cli(plan)).identical)
 await plugin('remove','genora@genora-local')
 preserved()
 assert.ok(!existsSync(join(config,'plugins/cache/genora-local/genora',spec.version,'.codex-plugin/plugin.json')))
 assert.ok(existsSync(join(restored.marketplace,'runtime.kit'))&&existsSync(join(project,'product.md')))
 assert.ok((await cli(['doctor'])).offlineReady)
 report.host={previous:version,current:spec.version,rollback:true,resume:true,uninstall:true,examplePlan:true}
}
try{
 mkdirSync(project,{recursive:true})
 const note=join(project,'product.md')
 writeFileSync(note,'# Product\n\nOffline sample.\n')
 const initial=sha(readFileSync(note))
 const cold=await cli(['doctor'])
 assert.equal(cold.npm,null);assert.equal(cold.offlineReady,false)
 await cli(['supply'])
 assert.ok(!existsSync(spec.root))
 await assert.rejects(cli(['prepare','--offline']),/Cannot prepare/)
 await assert.rejects(cli(['prepare','--offline'],{...env,npm_config_offline:'true',npm_config_cache:offline.npm_config_cache}),/Cannot prepare/)
 const stale=join(spec.root,'dependencies')
 mkdirSync(stale,{recursive:true});writeFileSync(join(stale,'.ready'),'interrupted')
 assert.equal((await cli(['doctor'])).runtime.state,'invalid')
 const attempts=await Promise.allSettled([cli(['prepare'],env),cli(['prepare'],env)])
 for(const attempt of attempts){if(attempt.status==='rejected')throw attempt.reason;assert.ok(attempt.value.offlineReady)}
 const live=generations(spec)
 assert.ok(live.length>0)
 for(const path of live)writeFileSync(join(path,'node_modules','markdown-it','package.json'),'{}')
 assert.equal((await cli(['doctor'])).runtime.state,'invalid')
 assert.ok((await cli(['repair','--offline'],{...env,npm_config_offline:'true'})).offlineReady)
 await assert.rejects(cli(['repair','--offline']),/Cannot prepare/)
 assert.ok((await cli(['prepare','--offline'])).offlineReady)
 const out=join(temp,'export')
 await run(process.execPath,[entry,'export',project,'--out',out],offline)
 assert.ok(existsSync(join(out,'index.html')))
 assert.ok(readFileSync(join(out,'THIRD-PARTY-NOTICES.txt'),'utf8').startsWith('Third-party notices'))
 const sample=join(temp,'external-sample')
 await run(process.execPath,[entry,'example',sample],offline,here)
 assert.equal((await cli(['content','lookup',join(sample,'.room'),'FEAT-001'])).id,'FEAT-001')
 report.example=true
 Object.assign(report,{cold:true,interrupted:true,concurrent:attempts.length,repair:true,offlineExport:true})
 if(values.codex)await host()
 assert.equal(sha(readFileSync(note)),initial)
 console.log(JSON.stringify(report))
}finally{rmSync(temp,{recursive:true,force:true,maxRetries:5})}
