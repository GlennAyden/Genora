// An isolated book-loan fixture. Importing this module starts no listener.
import {fork} from 'node:child_process'
import {once} from 'node:events'
import {lstatSync,realpathSync,readdirSync,writeFileSync} from 'node:fs'
import {createServer} from 'node:http'
import {tmpdir} from 'node:os'
import {join,relative,isAbsolute,sep} from 'node:path'

// The standalone prototype never makes a network request. Only the loopback
// server below opts into actual persistence.
export function labPage(live=false){
 return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Library · Genora Lab</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f8f5ed;color:#173c35;font:1rem/1.55 system-ui,sans-serif}
main{max-width:48rem;margin:auto;padding:clamp(1rem,5vw,3.5rem)}
header,article{display:flex;gap:1rem;align-items:center}header{justify-content:space-between;border-bottom:1px solid #c5cabe;padding-bottom:1rem}
header small{background:#e3eadb;border-radius:1rem;padding:.25rem .75rem}article{gap:clamp(1rem,5vw,3rem);margin-top:3rem;flex-wrap:wrap}
svg{width:clamp(8rem,26vw,13rem);box-shadow:3px 8px 18px #152e3126}article div{flex:1 1 16rem}
h1,h2{font:normal clamp(2rem,6vw,3.25rem)/1.05 Georgia,serif;margin:.6rem 0}
h2{font-size:1.6rem}p{margin:.7rem 0 1rem}article small{letter-spacing:.15em;font-weight:600;text-transform:uppercase}
button{cursor:pointer;min-height:44px;padding:.6rem 1rem;margin:.25rem .3rem .25rem 0;border:1px solid #174e40;border-radius:.45rem;background:#174e40;color:white;font:inherit;font-weight:600}
button+button{background:transparent;color:#174e40}button:focus-visible{outline:3px solid #ab4927;outline-offset:3px}button:disabled{opacity:.6;cursor:wait}
section{border-top:1px solid #c5cabe;padding-top:1rem}ul{padding-left:1.25rem}[role=status]{min-height:1.6em;margin-top:1.5rem}
</style></head><body><main>
<header><strong>Library</strong><small>${live?'Local lab · SQLite':'Prototype · sample data'}</small></header>
<article>
<svg aria-hidden="true" viewBox="0 0 180 260" xmlns="http://www.w3.org/2000/svg">
<rect width="180" height="260" fill="#16483f"/><rect x="8" width="2" height="260" fill="#54766b"/>
<circle cx="97" cy="135" r="48" fill="#e9b15d"/><path d="M12 230 Q61 78 120 153 T180 94 V260 H12Z" fill="#9cae8c"/>
<path d="M12 153 Q72 227 135 174 T180 146 V260 H12Z" fill="#22675b"/>
<g fill="#f8eed8" text-anchor="middle" font-family="Georgia,serif"><text x="96" y="41" font-size="22">The Quiet</text><text x="96" y="67" font-size="26">Garden</text><text x="96" y="240" font-size="11">M. WILLOW</text></g></svg>
<div><small>Book 01 · Fiction</small><h1>The Quiet Garden</h1>
<p>By M. Willow</p><button type="button" data-borrow>Borrow book</button>
<button type="button" data-history aria-controls="history" aria-expanded="false">Loan history</button></div>
</article>
<p role="status" aria-live="polite"></p>
<section id="history" hidden><h2>Loan history</h2><ul data-loans></ul></section>
</main><script>
const live=${live?'true':'false'},sample=[]
const borrow=document.querySelector('[data-borrow]'),historyButton=document.querySelector('[data-history]')
const message=document.querySelector('[role=status]'),panel=document.querySelector('#history'),rows=document.querySelector('[data-loans]')
async function loans(save){
 if(!live){
  if(!save)return sample
  if(sample.length)return {error:'duplicate'}
  sample.push({loanId:1,bookId:1})
  return sample[0]
 }
 const response=await fetch('/loans',save?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({bookId:1})}:{})
 if(response.status===409)return {error:'duplicate'}
 if(!response.ok)throw Error('Loan request failed.')
 return response.json()
}
async function refresh(){
 const items=await loans(false)
 rows.replaceChildren()
 for(const loan of items){
  const li=document.createElement('li')
  li.textContent='The Quiet Garden · Loan #'+loan.loanId
  rows.append(li)
 }
 panel.hidden=false
 historyButton.setAttribute('aria-expanded','true')
 return items.length
}
async function action(save){
 borrow.disabled=historyButton.disabled=true
 message.textContent=save?'Saving loan…':'Loading history…'
 try{
  if(save){
   const result=await loans(true)
   message.textContent=result.error?'Already borrowed. No additional loan was created.':'Borrowed The Quiet Garden. Loan #'+result.loanId+'.'
   if(!panel.hidden)await refresh()
  }else{
   const count=await refresh()
   message.textContent=count?count+(count===1?' loan.':' loans.'):'No loans yet.'
  }
 }catch{
  message.textContent='Could not confirm the loan history. Please check again.'
 }finally{borrow.disabled=historyButton.disabled=false}
}
borrow.addEventListener('click',()=>action(true))
historyButton.addEventListener('click',()=>action(false))
</script></body></html>`
}

const name='genora-loans.sqlite'
const appID=0x474e4c42
function databasePath(root){
 const stat=lstatSync(root)
 if(!stat.isDirectory()||stat.isSymbolicLink())throw Error('Select a real temporary directory.')
 const dir=realpathSync(root),rel=relative(realpathSync(tmpdir()),dir)
 if(!rel||((isAbsolute(rel)||rel==='..'||rel.startsWith('..'+sep))&&readdirSync(dir).some(path=>path!==name)))
  throw Error('Use an isolated temporary directory or an empty lab directory.')
 const file=join(dir,name)
 for(const suffix of ['-journal','-wal','-shm'])if(lstatSync(file+suffix,{throwIfNoEntry:false}))
  throw Error('Lab database has pending sidecar files.')
 const entry=lstatSync(file,{throwIfNoEntry:false})
 if(entry&&(!entry.isFile()||entry.nlink!==1))throw Error('Lab database must be a private regular file.')
 return {file,exists:!!entry}
}

// Node 22.12 needs an explicit flag. Only that runtime starts a separate
// process, and its server closes on parent disconnect.
function flaggedLab(root){
 const child=fork(import.meta.filename,['--sqlite-lab',root],{execArgv:['--experimental-sqlite'],windowsHide:true})
 return new Promise((resolve,reject)=>{
  const closed=new Promise(done=>child.once('exit',done))
  child.once('error',reject)
  child.once('exit',()=>reject(Error('Lab process exited before startup.')))
  child.once('message',result=>{
   if(result.error){reject(Error(result.error));return}
   resolve({...result,async close(){if(child.connected)child.disconnect();await closed}})
  })
 })
}
async function validLoan(req){
 const chunks=[]
 let bytes=0
 for await(const chunk of req.iterator({destroyOnReturn:false})){
  bytes+=chunk.length
  if(bytes>1024){req.resume();return false}
  chunks.push(chunk)
 }
 try{
  const value=JSON.parse(Buffer.concat(chunks))
  return value?.bookId===1&&Object.keys(value).length===1
 }catch{return false}
}

export async function startLab(root){
 let sqlite
 try{sqlite=await import('node:sqlite')}catch(error){
  if(error.code==='ERR_UNKNOWN_BUILTIN_MODULE'&&!process.execArgv.includes('--experimental-sqlite'))return flaggedLab(root)
  throw error
 }
 const {file,exists}=databasePath(root)
 if(exists){
  const prior=new sqlite.DatabaseSync(file,{readOnly:true})
  try{
   if(prior.prepare('PRAGMA application_id').get().application_id!==appID)throw Error('Unexpected lab database.')
  }finally{prior.close()}
 }else writeFileSync(file,'',{flag:'wx',mode:0o600})
 const db=new sqlite.DatabaseSync(file)
 try{
  db.exec('PRAGMA trusted_schema = OFF')
  if(!exists)db.exec('BEGIN; PRAGMA application_id = '+appID+'; CREATE TABLE loans (loan_id INTEGER PRIMARY KEY, book_id INTEGER NOT NULL UNIQUE CHECK(book_id=1)); COMMIT;')
  const list=db.prepare('SELECT loan_id AS loanId, book_id AS bookId FROM loans ORDER BY loan_id')
  const insert=db.prepare('INSERT INTO loans (book_id) VALUES (?) ON CONFLICT(book_id) DO NOTHING')
  const html=labPage(true)
  let origin
  const server=createServer({requestTimeout:8000,headersTimeout:5000},async(req,res)=>{
   const send=(status,data,type='application/json')=>{
    res.writeHead(status,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',
     'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'"})
    res.end(typeof data==='string'?data:JSON.stringify(data))
   }
   try{
    if('http://'+req.headers.host!==origin||req.headers.origin&&req.headers.origin!==origin)return send(403,{error:'Local requests only.'})
    if(req.url==='/favicon.ico')return send(204,'')
    if(req.method==='GET'&&['/','/catalog'].includes(req.url))return send(200,html,'text/html')
    if(req.url!=='/loans')return send(404,{error:'Unknown route.'})
    if(req.method==='GET')return send(200,list.all())
    if(req.method!=='POST')return send(405,{error:'Method not allowed.'})
    if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||'')||!await validLoan(req))return send(400,{error:'Expected bookId 1.'})
    const result=insert.run(1)
    if(!result.changes)return send(409,{error:'Already borrowed.'})
    send(201,{loanId:Number(result.lastInsertRowid)})
   }catch{if(!res.headersSent)send(500,{error:'Loan request failed.'})}
  })
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  origin='http://127.0.0.1:'+server.address().port
  let closed
  function close(){
   return closed??=new Promise(done=>server.close(done)).finally(()=>db.close())
  }
  return {url:origin+'/',file,close}
 }catch(error){db.close();throw error}
}

if(process.send&&process.argv[1]===import.meta.filename&&process.argv[2]==='--sqlite-lab'){
 try{
  const lab=await startLab(process.argv[3])
  process.once('disconnect',lab.close)
  if(process.connected)process.send({url:lab.url,file:lab.file})
  else await lab.close()
 }catch(error){
  if(process.connected){process.send({error:error.message});process.disconnect()}
 }
}
