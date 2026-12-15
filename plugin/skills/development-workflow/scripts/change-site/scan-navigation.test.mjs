import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {navigationScanner} from './scan-navigation.mjs'
import {scanRoutes} from './route-scan.mjs'

const aliases=String.raw`
 const unused={"/unwired":"/phantom"};
 const moved={
   "/archive":"/library",
   "/account":"/settings",
 };
 export function normalize(input){
   const key=input==="/" ? input : input.replace(/\/+$/, "");
   if (moved[key]) return moved[key];
   for (const [old,next] of [["/item/","/book/"],["/topic/","/tag/"]]){
     if (key.startsWith(old)) return next + key.slice(old.length);
   }
   return key;
 }
`
const history=`
 import { normalize as current } from './paths.js'
 function read(){
   const result=current(window.location.pathname)
   if(result!==window.location.pathname)
     window.history.replaceState(window.history.state, "", result+window.location.search+window.location.hash)
 }
 export function Redirect({to}){
   const {navigate}=useRouter()
   useEffect(()=>navigate(to,{replace:true}),[to])
 }
`
const ui=`
 import {Redirect} from './router.jsx'
 function Shell(){
   if (!session) return <Redirect to="/enter"/>;
   if (path === '/library') return done ? <Redirect to={admin ? '/desk' : '/list'} /> : <Library/>;
   return <Redirect to="/start"/>;
 }
`

test('client aliases retain their own provenance and never create HTTP redirects or extra pages',t=>{
 const root=mkdtempSync(join(tmpdir(),'genora-client-'))
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 for(const [file,body] of [['paths.js',aliases],['router.jsx',history],['App.jsx',ui]])
  writeFileSync(join(root,file),body)
 const {routeEvidence,redirects,navigationAliases,navigationRedirects}=scanRoutes(root)
 assert.deepEqual(redirects,[])
 assert.deepEqual(routeEvidence.map(e=>e.route),['/library'])
 assert.deepEqual(navigationAliases.map(({from,to,kind})=>[from,to,kind]),[
  ['/archive','/library','literal'],['/account','/settings','literal'],
  ['/item/','/book/','prefix'],['/topic/','/tag/','prefix']
 ])
 assert.deepEqual(navigationAliases[0],{source:'paths.js',line:4,router:'router.jsx',routerLine:4,
  from:'/archive',to:'/library',kind:'literal'})
 assert.deepEqual(navigationRedirects.map(({kind,to})=>[kind,to]),[
  ['conditional','/enter'],['conditional','/desk'],['conditional','/list'],['fallback','/start']
 ])
})

function scan(files,product){
 const scanner=navigationScanner({product})
 for(const [name,body] of Object.entries(files))scanner.observe(name,body)
 return scanner.finish()
}

test('client paths need a linked local normalizer and the normalized pathname must feed a history write',()=>{
 const files={'paths.js':aliases,'router.jsx':history}
 assert.deepEqual(scan({'paths.js':aliases}),{})
 assert.deepEqual(scan(files,file=>file),{})
 assert.deepEqual(scan({...files,'router.jsx':history.replace('result+window','other+window')}),{})
 assert.deepEqual(scan({...files,'paths.js':aliases.replace('next + key','old + key').replace('return moved','return unusedElsewhere')}),{})
 assert.deepEqual(scan({'App.jsx':ui,'router.jsx':'export function Redirect(){return null}'}),{})
 assert.deepEqual(scan({'App.jsx':ui,'router.jsx':'/* '+history+' */'}),{})
})

test('computed tables, untrusted targets and ambiguous module matches cannot publish paths',()=>{
 const files={'router.jsx':history,'paths.js':aliases}
 const invalid=aliases.replace('"/library"','"/library?key=PRIVATE"').replace('"/settings"','"//PRIVATE"')
  .replace('"/book/"','"https://PRIVATE/"').replace('"/tag/"','"/tag/#PRIVATE"')
 assert.deepEqual(scan({...files,'paths.js':invalid,'App.jsx':ui.replaceAll(/<Redirect [^>]+>/g,'<Redirect to="/x?PRIVATE"/>')}),{})
 const ambiguous={...files,'paths.ts':aliases,'router.jsx':history.replace('paths.js','paths')}
 assert.deepEqual(scan(ambiguous),{})
 const computed=aliases.replace('"/library"','lookup("PRIVATE")').replace('next + key','old + key')
 assert.deepEqual(scan({...files,'paths.js':computed}),{})
})
