import {sameIdentity,pathInfo,handleInfo} from './file-identity.mjs'
import {scriptCode,testSignals} from './scan-test-signals.mjs'
import {generatedPath,excludedSourceName} from './route-scan-files.mjs'
export {testDeclarations} from './scan-test-signals.mjs'
import {strictJSON} from './strict-json.mjs'
import {closeSync,constants,opendirSync,openSync,readSync,realpathSync} from 'node:fs'
import {basename,dirname,isAbsolute,join,relative} from 'node:path'

// Repository discovery is advisory. Only declared cases and runs can satisfy a gate.
const maxFiles=2000,maxEntries=20000,maxDepth=16,maxReports=16,maxBytes=8*1024*1024
const output=/^(?:generated|target|out|dist|build|bin|obj|deriveddata|coverage|__snapshots__|__fixtures__|__mocks__)$/i
const reportDir=/^reports?$/i
const excluded=name=>excludedSourceName(name)||output.test(name)||/^(?:private|credentials?|secrets?|backups?)(?:[._-]|$)/i.test(name)
const source=/\.(?:[cm]?[jt]sx?|py|dart|go|rs|java|kt|kts|swift|cs|fs|rb|php|c|cc|cpp|sql)$/i
function candidate(path){
 if(!source.test(path)||/\.(?:d|generated|g|snap)\.[^.]+$/i.test(path))return false
 // In file-routed applications a /test URL is not a test directory.
 if(/^(?:(?!(?:__tests__|fixtures?|tests?|spec|e2e)\/)[^/]+\/)*app\/(?:[^/]+\/)*test\/(?:page|route)\.[jt]sx?$/i.test(path))return false
 const name=basename(path)
 if(/^(?:fixtures?|setup|conftest|helpers?|utils?|support|index|__init__)\.[^.]+$/i.test(name))return false
 return /(?:^|[._-])(?:tests?|spec|cy|e2e)\.[^.]+$/i.test(name)||
  /^(?:test_|spec_)/i.test(name)||/(?:Tests?|Spec|TestCase)\.[^.]+$/.test(name)||
  /(?:^|\/)(?:__tests__|tests?|spec|androidTest|integration_test|e2e)\/[^/]+$/i.test(path)
}
// Only a directory-based candidate can be a helper. A runner-specific
// file name, explicit case or a visible suite registration takes priority.
export function supportCandidate(path,body,signals,{requireExport=false}={}){
 if(signals.declarations||candidate(basename(path))||
   !/(?:^|[._-])(?:helpers?|clients?|fixtures?|setup|utils?|support)\./i.test(basename(path)))return false
 const code=scriptCode(body,/^['"](?:node:test|vitest|@jest\/globals|@playwright\/test)['"]$/)
 if(requireExport&&!/\b(?:export\s+|(?:module\.)?exports[.\s=])/.test(code))return false
 return !/\b(?:describe|suite|test|it|specify|testWidgets|registerTests?)\b|['"](?:node:test|vitest|@jest\/globals|@playwright\/test)['"]/.test(code)
}
const text=value=>typeof value==='string'?value.trim():''
function pathOf(raw){
 const path=text(raw).replaceAll('\\','/').replace(/^\.\//,'')
 if(!path||path.length>1024||path.split('/').some(s=>!s||excludedSourceName(s)||/[<>:|?*\x00-\x1f"]|[. ]$/.test(s)||/^(con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/i.test(s)))return
 return path
}
function inspect(base,path){
 let file=base,stat
 for(const part of path.split('/')){
  file=join(file,part)
  stat=pathInfo(file,{throwIfNoEntry:false})
  if(!stat)return null
  if(stat.isSymbolicLink())throw Error('Tautan simbolik dilewati.')
 }
 if(!stat.isFile()||realpathSync.native(file)!==file)throw Error('Berkas di luar cakupan.')
 return {stat,file}
}
function readText({file,stat},bytes=false){
 if(!stat.size||stat.size>maxBytes||stat.nlink!==1)throw Error('Berkas laporan tidak sesuai batas.')
 const fd=openSync(file,constants.O_RDONLY|(constants.O_NOFOLLOW||0))
 try{
  const current=handleInfo(fd)
  if(!current.isFile()||current.nlink!==1||!sameIdentity(current,stat)||current.size!==stat.size||(current.mtimeNs??current.mtimeMs)!==(stat.mtimeNs??stat.mtimeMs))throw Error('Laporan berubah.')
  const data=Buffer.alloc(stat.size)
  for(let i=0;i<data.length;){
   const n=readSync(fd,data,i,data.length-i)
   if(!n)throw Error('Laporan terpotong.')
   i+=n
  }
  if(!bytes&&data.includes(0))throw Object.assign(Error('Binary source excluded'),{code:'BINARY'})
  return bytes?data:data.toString('utf8').replace(/^\uFEFF/,'')
 }finally{closeSync(fd)}
}
// Reuse inventory filters and bounded reads when the route walker already listed files.
export {candidate as testCandidate, maxFiles as maxTestFiles}
export const sourceFile=path=>source.test(path)
export function discoveryPath(path){
 if(!path||path!==pathOf(path)||generatedPath(path))return false
 const parts=path.split('/')
 if(parts.some(excluded))return false
 // A report directory can be a URL segment. Only admit actual route
 // modules below a router, never reports/app/... or arbitrary report assets.
 const report=parts.findIndex(name=>reportDir.test(name))
 if(report<0)return true
 const router=parts.slice(0,report).findLast(name=>name==='app'||name==='pages')
 if(!router||/(?:^|\/)(?:__tests__|tests?|spec|fixtures?|e2e|playwright-report|test-results)(?:[-_.][^/]*)?\//i.test(path))return false
 const file=parts.at(-1)
 return router==='app'?/^(?:page|route)\.[jt]sx?$/.test(file):
  /^(?:[\w-]+|\[(?:\.\.\.)?[\w-]+\]|\[\[\.\.\.[\w-]+\]\])\.[jt]sx?$/.test(file)&&!candidate(file)
}
export function discoveryReader(root,{bytes=false,byteLimit=maxBytes,fileBytes=512*1024}={}){
 const base=realpathSync.native(root)
 const fail=(code,msg)=>{throw Object.assign(Error(msg),{code})}
 if(!Number.isSafeInteger(byteLimit)||byteLimit<1||byteLimit>4*maxBytes)throw Error('Invalid scan budget')
 if(!Number.isSafeInteger(fileBytes)||fileBytes<1||fileBytes>512*1024)throw Error('Invalid file budget')
 let remaining=byteLimit
 const prepare=path=>{
  if(!discoveryPath(path))fail('SCOPE','Out of scope')
  const ref=inspect(base,path)
  if(!ref)fail('MISSING','File not found')
  if(ref.stat.nlink!==1)fail('LINK','Linked file excluded')
  if(ref.stat.size>fileBytes)throw Object.assign(Error('File exceeds read budget'),{code:'FILE_LIMIT',size:ref.stat.size})
  const size=ref.stat.size
  return {size,consume(){
   if(size>remaining)fail('BUDGET','Read budget exhausted')
   remaining-=size
   return size?readText(ref,bytes):bytes?Buffer.alloc(0):''
  }}
 }
 const read=path=>prepare(path).consume()
 read.prepare=prepare
 read.usage=()=>({byteLimit,bytesRead:byteLimit-remaining})
 return read
}
function istanbul(data){
 const metrics=[]
 for(const name of ['lines','statements','functions','branches']){
  const row=data?.total?.[name]
  if(row===undefined)continue
  const {covered,total}=row
  if(![covered,total].every(Number.isSafeInteger)||covered<0||covered>total)throw Error('Jumlah tidak sah.')
  const pct=total?Math.floor(covered*10000/total)/100:null
  if(total&&row.pct!==undefined&&(!Number.isFinite(row.pct)||Math.abs(row.pct-pct)>.011))throw Error('Persentase tidak sesuai.')
  metrics.push({name,covered,total,pct:total?row.pct??pct:null})
 }
 if(!metrics.length)throw Error('Ringkasan tidak ditemukan.')
 return metrics
}

export function testImports(source,{aliases=false}={}){
 const code=scriptCode(source,/^['"][\w@.\/~-]{1,512}['"]$/)
 const refs=code.matchAll(/\b(?:from\s*|import\s*|(?:require|import)\s*\(\s*)['"]([^'"]+)['"](?!\s*\+)/g)
 return Array.from(refs,m=>m[1]).filter(p=>aliases||/^\.\.?\//.test(p))
}
// Retain the original node:test counter for consumers that use this metric.
function nodeTestCalls(source){
 const code=scriptCode(source,/^['"]node:test['"]$/).replaceAll("'node:test'",'"node:test"')
 const imports=code.matchAll(/\b(?:import\s+(test|it|\{[^{};]{1,256}\})\s+from\s*"node:test"|(?:const|let|var)\s+(test|it|\{[^{};]{1,256}\})\s*=\s*require\s*\(\s*"node:test"\s*\))/g)
 const names=new Set()
 for(const [,esm,cjs] of imports)for(const name of (esm||cjs).replace(/[{}]/g,'').split(',')){
  if(['test','it'].includes(name.trim()))names.add(name.trim())
 }
 const calls=code.matchAll(/(?:^|[;{}])[ \t]*(?:await\s+)?(test|it|describe)(?:\.(?:skip|only|todo))?\s*\(/gm)
 let declarations=0,hasTest=false
 for(const [,name] of calls){
  hasTest=true
  if(names.has(name))declarations++
 }
 return {hasTest,declarations:names.size?declarations:null}
}
// Advisory, never execute a project command. Only a clearly empty source
// is disqualifying. Unknown frameworks may register tests dynamically.
export function sourceSignal(path,body){
 if(!source.test(path)||body.includes('\0'))return 'unknown'
 const python=/\.(py|rb)$/i.test(path),sql=/\.sql$/i.test(path)
 const comments=python?/^\s*#[^\n]*/gm:sql?/^\s*--[^\n]*|\/\*[\s\S]*?\*\//gm:/^\s*\/\/[^\n]*|\/\*[\s\S]*?\*\//gm
 const code=body.replace(comments,'').trim()
 if(!code)return 'empty'
 if(/\.[cm]?[jt]sx?$/i.test(path)){
  const masked=scriptCode(body,/^$/)
  if(/(?:^|[\s;{}])(?:test|it|specify|testWidgets|[A-Za-z]+Test)(?:\.(?:skip|only|concurrent|sequential|todo))*(?:\.each\b)?(?:<[^;\r\n]{1,128}>)?\s*[(\x60"]/.test(masked))return 'candidate'
  return /\b(?:test|it|specify)\s+as\s+/.test(masked)&&testSignals(path,body).declarations?'candidate':'unknown'
 }
 return /(?:^|\s)(?:test|it|specify|testWidgets|[A-Za-z]+Test)\s*\(|\b(?:def test_|func Test|fn test_)|@Test\b|#\[test\]|\[(?:Fact|Test|TestMethod)\]/m.test(code)?'candidate':'unknown'
}

export function testSources(root,m,watched=new Set(),{discoverTests=false}={}){
 const folder=realpathSync.native(root),room=basename(folder)==='.room',base=room?dirname(folder):folder
 const entries=new Map(),limits=new Set(),signals=new Map()
 const config=m.testing||{},revision=text(config.revision)
 const limit=message=>limits.add(message)
 const full=()=>entries.size>=maxFiles
 const stop=()=>limit('Inventaris dibatasi hingga '+maxFiles+' berkas. Lengkapi pemetaan secara eksplisit.')
 function add(path,origin,id){
  if(!path){limit('Lokasi tes di luar cakupan atau tidak dapat diperiksa.');return}
  const key=process.platform==='win32'?path.toLowerCase():path
  let item=entries.get(key)
  if(!item){
   if(full()){stop();return}
   let found=null
   try{
    const result=inspect(base,path)
    if(!result)found=false
    else{
     if(result.stat.size)found=true
     if(origin==='metadata'){
      watched.add(result.file)
      if(found&&result.stat.size<=512*1024){
       try{signals.set(key,sourceSignal(path,readText(result)))}catch{/* leave unverified */}
      }
     }
    }
   }catch{/* Never follow links or treat inaccessible files as absent. */}
   if(found===null)limit('Sebagian berkas kosong, tidak terbaca, atau berupa tautan.')
   item={path,caseIds:new Set(),found,origins:new Set()}
   entries.set(key,item)
  }
  if(id)item.caseIds.add(id)
  item.origins.add(origin)
 }
 for(const c of m.cases||[])if(c.testFile)add(pathOf(c.testFile),'metadata',c.id)

 function report(configured){
  const {tool,platformId,device,environment}=configured
  const path=pathOf(configured.path)
  const info={tool,path:path||'—',revision:text(configured.revision),platformId,device,environment}
  const result=(state,reason,metrics=[])=>({...info,state,reason,metrics})
  if(!path||!path.endsWith('.json')||!['istanbul','jest'].includes(tool))
   return result('invalid','Gunakan laporan JSON lokal dari Istanbul atau Jest.')
  try{
   const ref=inspect(base,path)
   if(!ref)return result('missing','Berkas laporan tidak ditemukan.')
   watched.add(ref.file)
   if(!revision||!info.revision)return result('unknown','Revisi kode atau revisi laporan belum ditetapkan.')
   if(revision!==info.revision)return result('outdated','Revisi laporan berbeda dari revisi kode.')
   const data=strictJSON(readText(ref),ref)
   if(tool==='istanbul')return result('current','Ringkasan alat untuk revisi yang dinyatakan.',istanbul(data))
   if(!Array.isArray(data.testResults)||data.testResults.some(x=>!text(x?.name)))throw Error('Hasil Jest tidak lengkap.')
   for(const row of data.testResults){
    const path=pathOf(isAbsolute(row.name)?relative(base,row.name):row.name)
    add(path&&source.test(path)?path:undefined,'jest')
   }
   return result('current','Jest hanya menambah inventaris berkas. Hasil kasus mengikuti bukti pelaksanaan.')
  }catch{return result('invalid','Periksa lokasi, isi JSON, dan ukuran laporan (maksimal 8 MiB).')}
 }
 const configured=Array.isArray(config.reports)?config.reports:[]
 if(configured.length>maxReports)limit('Hanya '+maxReports+' laporan pertama yang diperiksa.')
 const reports=configured.slice(0,maxReports).map(row=>report(row||{}))

 const enabled=room&&dirname(base)!==base
 const optedIn=discoverTests===true
 const scanning=enabled&&(!!m.schemaVersion||optedIn)
 let count=0,bytesLeft=maxBytes,declarations=null,inspected=0,skipped=0
 const scriptTests={inspected:0,declarations:0,parameterized:0,staticRows:0,dynamicTables:0}
 function discover(path){
  if(!path)return add(path,'repository')
  if(optedIn&&/\.[cm]?[jt]sx?$/i.test(path)){
   try{
    const ref=inspect(base,path)
    if(!ref||ref.stat.size>512*1024||ref.stat.size>bytesLeft)throw Error('Scan limit')
    bytesLeft-=ref.stat.size
    const body=readText(ref),result=nodeTestCalls(body)
    // A helper under tests/ is not a suite merely because of its parent directory.
    const signals=testSignals(path,body)
    if(!result.hasTest&&supportCandidate(path,body,signals))return
    scriptTests.inspected++
    for(const key of ['declarations','parameterized','staticRows','dynamicTables'])scriptTests[key]+=signals[key]
    watched.add(ref.file)
    if(result.declarations!=null){
     inspected++
     declarations=(declarations??0)+result.declarations
    }
   }catch{skipped++}
  }
  add(path,'repository')
 }
 function scan(dir,depth,prefix=''){
  if(depth>maxDepth){limit('Pencarian dibatasi hingga '+maxDepth+' tingkat direktori.');return}
  let handle
  try{
   handle=opendirSync(dir)
   for(let e;(e=handle.readSync());){
    if(++count>maxEntries){limit('Pencarian dibatasi hingga '+maxEntries+' entri direktori.');return}
    if(full()){stop();return}
    if(excluded(e.name)||reportDir.test(e.name)||e.isSymbolicLink())continue
    const file=join(dir,e.name)
    if(e.isDirectory()){
     const next=prefix+e.name+'/'
     if(!generatedPath(next))scan(file,depth+1,next)
    }
    else if(e.isFile()){
     const path=relative(base,file).replaceAll('\\','/')
     if(candidate(path))discover(pathOf(path))
    }
   }
  }catch{limit('Sebagian folder tidak dapat dibaca.')}
  finally{handle?.closeSync()}
 }
 if(scanning)scan(base,1)
 const discovery={
  state:scanning?(limits.size||skipped?'partial':'available'):'unavailable',
  declarations,inspected,skipped,canOptIn:enabled&&!optedIn,...(optedIn&&scanning?{scriptTests}:{})
 }
 if(scanning){
  limit('Penemuan otomatis mengikuti pola nama berkas. Belum semua bahasa, nama khusus, dan tes di dalam kode dapat dikenali.')
 }else limit('Pemindaian otomatis memerlukan proyek .room berskema. Keberadaan tes lain belum diketahui.')
 const files=[...entries.values()].map(({path,caseIds,found,origins})=>({
  path,caseIds:[...caseIds],found,origin:[...origins].sort().join('+')
 })).sort((a,b)=>a.path.localeCompare(b.path,'en'))
 const sourceByCase=new Map()
 for(const [key,item] of entries)for(const id of item.caseIds)sourceByCase.set(id,signals.get(key)||'unknown')
 return {files,reports,limits:[...limits],discovery,sourceByCase}
}
