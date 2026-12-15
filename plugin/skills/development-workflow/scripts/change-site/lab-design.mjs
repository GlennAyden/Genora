// Disposable web example only. No project or design choice is inferred from a real user's files.
import {createHash} from 'node:crypto'
import {basename,dirname,join} from 'node:path'
import {lstatSync,mkdirSync,readFileSync,realpathSync,writeFileSync} from 'node:fs'
import {editable} from './project.mjs'
import {inventory} from './inventory.mjs'
import {planSelection,commitSelection} from './selection.mjs'
import {registerPrototype,planPrototype,commitPrototype} from './prototype.mjs'
import {previewURL} from './prototype-player.mjs'

const screenId='SCR-001',viewId='VIEW-001',explorationId='EXP-001',source='lab-prototype.html'
const viewport={width:390,height:844}
const reason='Simulated lab choice for a synthetic catalog. No product approval.'
const shell=(css,body)=>'<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}body{margin:0;padding:26px;font:15px Arial,sans-serif}header{display:flex;justify-content:space-between;align-items:center;font-weight:bold}button{padding:16px;width:100%;font:inherit;font-weight:bold;border:0}'+css+'</style><body>'+body+'</body></html>'
// Static artwork, never three distinct interactive implementations.
const editorial=shell(`
 body{background:#fbf3e5;color:#362314}header{padding-bottom:18px;border-bottom:2px solid}h1{font:54px/.96 Georgia,serif;letter-spacing:-2px;margin:36px 0 20px}
 p{font:18px/1.4 Georgia,serif}section{padding:27px;background:#be4628;color:#fff6dc;display:grid;align-content:space-between;height:316px}
 section b{font:italic 42px Georgia,serif}section em{font:12px Arial;letter-spacing:4px}
 footer{margin:22px 0;display:flex;justify-content:space-between}button{background:#362314;color:white}
`,`<header><span>Paper &amp; Ink</span><small>CATALOG · 01</small></header>
<h1>One book<br>for this week</h1><p>Selected by the library team.</p>
<section><em>FIELD NOTES 04</em><b>A garden<br>in the city</b><span>Lin Arden</span></section>
<footer><strong>Available</strong><span>14 days</span></footer><button>Borrow this book →</button>`)
const gallery=shell(`
 body{background:#15172b;color:#fff}header{color:#c8ff87}header small{border-radius:12px;padding:8px 14px;background:#323758}h1{font-size:35px;letter-spacing:-1px;margin:36px 0 16px}
 main{display:grid;grid-template-columns:1fr 1fr;gap:20px 14px;margin:26px 0}
 article{font-weight:bold}article div{position:relative;overflow:hidden;height:175px;margin-bottom:11px;padding:16px;font-size:32px;color:#191d30;background:var(--cover);border-radius:12px}
 article div:after{content:"";position:absolute;border-radius:50%;width:120px;height:120px;top:68px;left:46px;border:16px double #15172b}
 p{color:#bcc0dc}button{color:#15172b;background:#c8ff87;border-radius:28px}
`,`<header>Stacks<small>My loans · 0</small></header><h1>Browse the shelves</h1><p>Available now · 4 books</p><main>`+
 ['City garden','Polar sky','Sunset','Sprouts'].map((title,i)=>'<article><div style="--cover:'+['#c8ff87','#acc7ff','#ff997f','#cfb9fb'][i]+'">0'+(i+1)+'</div>'+title+'</article>').join('')+
 '</main><button>Borrow City garden</button>')

function writeAsset(root,path,bytes){
 let dest=root
 for(const name of path.split('/').slice(0,-1)){
  dest=join(dest,name)
  if(!lstatSync(dest,{throwIfNoEntry:false}))mkdirSync(dest)
  if(!lstatSync(dest).isDirectory()||realpathSync.native(dest)!==dest)throw Error('Unsafe lab asset folder')
 }
 writeFileSync(join(root,path),bytes,{flag:'wx'})
}

export async function labDesign(room,page,html,url='http://127.0.0.1:3210/katalog'){
 if(typeof html!=='string'||!html.trim()||!previewURL(url))throw Error('Provide standalone lab HTML and a local runtime URL.')
 if(basename(room)!=='.room'||!lstatSync(room).isDirectory())throw Error('Expected a regular example room.')
 const folder=realpathSync.native(room),entry=join(folder,'INDEX.md')
 if(!lstatSync(entry).isFile()||!readFileSync(entry,'utf8').startsWith('# Peminjaman buku · Simulasi'))throw Error('Only the synthetic library example is supported.')
 const input=editable(folder),screens=input.model.screens
 const screen=screens.find(s=>s.id===screenId),view=screen?.views?.find(v=>v.id===viewId)
 if(!view||screen.route!=='/katalog'||screens.length!==2||!screens.some(s=>s.id==='SCR-002')||
    view.design||screen.options||screen.approval||screen.codePrototype||lstatSync(join(dirname(folder),source),{throwIfNoEntry:false}))
  throw Error('Use a fresh library example. Prior work will not be replaced.')
 const before=JSON.stringify(screens.find(s=>s.id==='SCR-002'))
 const choice='B',revision='lab-1',previous=page.viewportSize()
 const deny=route=>route.abort()
 const images=[]
 await page.route('**/*',deny)
 async function capture(markup,interactive=false){
  await page.goto('about:blank')
  const csp='<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src \'unsafe-inline\'; script-src '+(interactive?"'unsafe-inline'":"'none'")+'; form-action \'none\'; base-uri \'none\'">'
  await page.setContent('<!doctype html>'+csp+markup.replace(/<!doctype[^>]*>/i,''),{waitUntil:'load'})
  return page.screenshot({type:'png',animations:'disabled',scale:'css'})
 }
 try{
  await page.setViewportSize(viewport)
  const directions=[
   ['A','Editorial feature','One recommendation with a large cover. Less space for browsing.',editorial],
   ['B','Focused catalog','Prioritize the borrowing action and availability of the selected book.',html.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi,'')],
   ['C','Cover gallery','Show multiple options together with shorter descriptions.',gallery]
  ]
  screen.explorationId=explorationId
  screen.options=[]
  for(const [id,name,note,markup] of directions){
   const image='assets/explorations/'+explorationId+'/'+id+'/'+screenId+'/mobile/'+viewId+'.png'
   const bytes=await capture(markup)
   images.push(createHash('sha256').update(bytes).digest('hex'))
   writeAsset(folder,image,bytes)
   screen.options.push({id,name,note,image,managed:true})
   if(id===choice){
    const control=page.locator('button:visible,[role=button]:visible').first()
    const box=await control.count()?await control.boundingBox():null
    const action=screen.actions?.find(a=>a.id==='ACT-001')
    if(box&&action&&box.x>=0&&box.y>=0&&box.x+box.width<=viewport.width&&box.y+box.height<=viewport.height){
     const pct=(n,total)=>Math.floor(n*10000/total)/100
     action.hotspot={x:pct(box.x,viewport.width),y:pct(box.y,viewport.height),width:pct(box.width,viewport.width),height:pct(box.height,viewport.height)}
    }
   }
  }
  const distinct=new Set(images).size
  if(distinct!==3)throw Error('The three lab directions must be distinct.')
  input.saveScreens()
  const selection={choices:[{screenId,optionId:choice}],reason}
  const plan=planSelection(folder,selection)
  if(plan.preview.screens.length!==1||plan.preview.screens[0].id!==screenId)throw Error('Unexpected selection scope.')
  commitSelection(folder,selection,plan.signature)
  writeFileSync(join(dirname(folder),source),html,{flag:'wx'})
  const image='assets/captures/'+screenId+'/mobile/lab-prototype.png'
  writeAsset(folder,image,await capture(html,true))
  registerPrototype(folder,{screenId,revision,source,url,views:[{viewId,image}]})
  const approval={screenId,reason:'Simulated prototype approval for the local lab only.'}
  commitPrototype(folder,approval,planPrototype(folder,approval).signature)
  const result=editable(folder),active=result.model.screens.find(s=>s.id===screenId)
  const prototypeState=inventory(result,result.render()).prototypes.get(screenId)?.prototypeState
  const otherUnchanged=JSON.stringify(result.model.screens.find(s=>s.id==='SCR-002'))===before
  if(!otherUnchanged||active.approval?.optionId!==choice||prototypeState!=='approved')throw Error('Unexpected lab selection or approval state.')
  return {screenId,viewId,explorationId,choice,alternatives:directions.map(x=>x[0]),distinct,simulated:true,
   prototypeId:active.codePrototype.id,prototypeState,source,revision,design:active.views.find(v=>v.id===viewId).design,
   capture:active.codePrototype.views[0].image,otherUnchanged}
 }finally{
  await page.unroute('**/*',deny)
  if(previous)await page.setViewportSize(previous)
 }
}
