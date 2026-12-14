// Only the selected technology's guidance is returned to the project.
const technologies=[
 [/^next(js)?$/, 'src/app', 'Pisahkan rute App Router, komponen server, dan interaksi klien. Sesuaikan akar bila memakai Pages Router.'],
 [/^flutter$/, 'lib', 'Pisahkan widget bersama dari plugin dan platform channel. Uji setiap host yang dipakai.'],
 [/^(reactnative|expo)$/, 'src', 'Pisahkan komponen bersama, berkas khusus OS dan adapter modul native. Periksa resolusi Metro.'],
 [/^(kotlin|kotlincompose|kotlinjetpackcompose|jetpackcompose|compose)$/, 'app/src/main', 'Cocokkan source set Gradle dengan modul Android. Pisahkan state Compose dari callback lifecycle.'],
 [/^(swift|swiftswiftui|swiftui)$/, 'Sources', 'Periksa keanggotaan target Xcode atau Swift Package dan isolasi state SwiftUI.'],
 [/^electron$/, 'src', 'Pisahkan main, preload dan renderer. Batasi antarmuka IPC yang diekspos.'],
 [/^tauri$/, 'src-tauri', 'Pisahkan perintah Rust dari klien WebView dan tinjau kapabilitas tiap jendela.'],
 [/^(dotnet|net|netmaui|csharp)$/, 'src', 'Tinjau referensi proyek, target framework dan adapter OS melalui solusi .NET.'],
 [/^python$/, 'src', 'Tinjau batas paket, entry point dan dependensi opsional tiap platform.']
]
const fallback={web:'src/web',android:'android/app/src/main',ios:'ios',windows:'windows',macos:'macos',linux:'linux',cli:'src/commands',embedded:'firmware/src'}
const inside=(path,dir)=>path===dir||path.startsWith(dir+'/')
export function platformProfiles(m){
 return (m.targets||[]).map(({id,name,platform,technology,root,reason,publicPaths=[]})=>{
  const token=technology.toLowerCase().replace(/[^a-z]+/g,'')
  const preset=technologies.find(([match])=>match.test(token))
  if(root&&!reason?.trim())throw Error(id+' · catat reason untuk penyesuaian root')
  const dir=root||preset?.[1]||fallback[platform]
  if(!dir)throw Error(id+' · platform tidak dikenal')
  for(const path of publicPaths)if(!path.startsWith(dir+'/'))throw Error(id+' · publicPaths di luar akar target '+path)
  return {id,name,platform,technology,root:dir,reason,publicPaths,
   guide:preset?.[2]||'Gunakan struktur dan alat yang ditetapkan paket pemilik. Periksa profil khusus secara manual.'}
 })
}

// Extensionless JS imports can name a file or a directory's index.
function variants(path){
 const stem=path.replace(/\.[cm]?[jt]sx?$/i,'')
 return new Set([path,stem,stem.replace(/\/index$/,'')])
}

export function platformMapping(m,files,roots){
 const profiles=platformProfiles(m)
 const byId=new Map(profiles.map(p=>[p.id,p]))
 const declarations=new Map(),coverage=new Map()
 for(const p of profiles)coverage.set(p.id,{checked:new Set(),missing:new Set(),unresolved:new Set(),gaps:new Map()})
 for(const f of files){
  if(!f.platformId)continue
  if(!byId.has(f.platformId))throw Error('Target kode tidak dikenal '+f.platformId)
  for(const key of variants(f.path)){
   if(!declarations.has(key))declarations.set(key,new Set())
   declarations.get(key).add(f.platformId)
  }
 }
 const globalDirs=Object.entries(roots).filter(([k])=>!['mobile','web','cli'].includes(k)).map(([,dir])=>dir)
 function owners(path){
  if(!profiles.length)return []
  const matches=profiles.filter(p=>inside(path,p.root))
  if(!matches.length)return []
  const length=Math.max(...matches.map(p=>p.root.length))
  if(globalDirs.some(dir=>dir.length>=length&&inside(path,dir)))return []
  const declared=declarations.get(path)
  return matches.filter(p=>p.root.length===length&&(!declared||declared.has(p.id)))
 }
 function record(ids,path,reason,unresolved=[]){
  for(const id of ids){
   const row=coverage.get(id)
   if(reason==='missing')row.missing.add(path)
   else if(reason)row.gaps.set(path,reason)
   else{
    row.checked.add(path)
    for(const key of unresolved)row.unresolved.add(key)
   }
  }
 }
 function summaries(){
  return profiles.map(p=>{
   const row=coverage.get(p.id)
   return {...p,checked:row.checked.size,checkedPaths:[...row.checked].sort(),skipped:row.gaps.size,missing:row.missing.size,
    nonRelative:row.unresolved.size,gaps:[...row.gaps].map(([path,reason])=>({path,reason}))}
  })
 }
 function allows(from,to,path){
  if(!to.length||from.length&&from.every(p=>to.includes(p)))return true
  return to.every(p=>p.publicPaths.some(entry=>variants(entry).has(path)))
 }
 return {profiles,owners,record,summaries,allows}
}
