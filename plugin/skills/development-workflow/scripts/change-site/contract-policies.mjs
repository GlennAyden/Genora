import {routeKey} from './scan-operations.mjs'
import {viteEnvironment} from './vite-environment.mjs'
import {forbiddenDirection} from './architecture.mjs'
import {sourceAllowed} from './source-policy.mjs'
import {testCandidate} from './test-sources.mjs'

const validPath=p=>typeof p==='string'&&p.length<=1024&&sourceAllowed(p,'checkpoint')
const validId=id=>typeof id==='string'&&/^[\w-]{1,160}$/.test(id)
const lineOf=n=>n.getSourceFile().getLineAndCharacterOfPosition(n.getStart()).line+1
const location=(path,line)=>({...validPath(path)&&{path},...Number.isSafeInteger(line)&&line>0&&{line}})
const cap=1000

// Free-text policies are never echoed. Unrecognized descriptions remain
// unclassified, and a local call alone cannot prove runtime enforcement.
function declared(value){
 if(typeof value!=='string'||value.length>96)return
 const name=value.trim().toLowerCase()
 if(/^(?:public|anonymous|none|open|publik|tanpa login)$/.test(name))return 'public'
 if(/^(?:authenticated|required|protected|private|session|bearer|jwt|login|required login|oauth2?|signed-in|wajib login)$/.test(name))return 'authentication'
 if(/^(?:(?:super[ _-]?)?admin(?:istrator)?|staff|role|permission|scope|rbac)(?:[ :_-][\w-]+)?$/.test(name))return 'authorization'
}
function guard(ts,n){
 if(ts.isCallExpression(n))n=n.expression
 const name=ts.isIdentifier(n)?n.text:ts.isPropertyAccessExpression(n)?n.name.text:''
 if(/^(?:require|assert|enforce|check)(?:Auth|Authenticated|Session|User|Login)$|^authenticate$/.test(name))return 'authentication'
 if(/^(?:require|assert|enforce|check)(?:SuperAdmin|Admin|Role|Permission|Scope|Access)$|^authorize$/.test(name))return 'authorization'
}

function role(value){
 if(typeof value!=='string')return
 const name=value.trim().replace(/[-_ ]/g,'').toLowerCase()
 if(name==='admin'||name==='administrator')return 'admin'
 if(name==='superadmin'||name==='superadministrator')return 'super-admin'
}

// A literal wrapper option is a static policy hint on this method only.
// Spreads, computed keys, duplicate options or runtime flags can override
// the apparent decision. Do not infer permissions from these cases.
function wrapperHints({ts,checker},registration,fn){
 if(!registration||!fn||registration.arguments[0]!==fn||registration.arguments.length!==2)return
 const defs=checker.getSymbolAtLocation(registration.expression)?.declarations||[]
 if(defs.some(d=>!ts.isImportSpecifier(d)&&!ts.isImportClause(d)))return
 let config=registration.arguments[1]
 while(ts.isParenthesizedExpression(config)||ts.isAsExpression(config)||ts.isSatisfiesExpression(config))config=config.expression
 if(!ts.isObjectLiteralExpression(config)||config.properties.length>64)return
 const seen=new Set(),hints=[]
 for(const p of config.properties){
  if(!p.name||ts.isComputedPropertyName(p.name))return
  const name=p.name.text
  if(!/^require(?:Auth|Authenticated|Session|Login|User|Admin|SuperAdmin)$/.test(name))continue
  if(seen.has(name)||!ts.isPropertyAssignment(p))return
  seen.add(name)
  if(p.initializer.kind===ts.SyntaxKind.FalseKeyword)continue
  if(p.initializer.kind!==ts.SyntaxKind.TrueKeyword)return
  const required=role(name.slice(7))
  hints.push({node:p,category:required?'authorization':'authentication',required})
 }
 return hints
}

// Link to the extractor's exact registration and implementation offsets.
// A helper or sibling route in the same file is never sufficient.
function handlerIndex({ts,files},paths,limit){
 const index=new Map()
 let budget=400000
 for(const path of paths){
  const file=files.get(path)
  if(!file||!validPath(path))continue
  const byStart=new Map(),byName=new Map(),calls=new Map()
  function visit(n,depth){
   if(--budget<0||depth>192){limit('Local access inspection reached its syntax budget.');return true}
   if(ts.isFunctionLike(n)&&n.body){
    byStart.set(n.getStart(),n)
    const name=n.name?.text||(ts.isVariableDeclaration(n.parent)&&n.parent.name.text)
    const host=ts.isVariableDeclaration(n.parent)?n.parent.parent.parent:n
    if(name&&ts.isSourceFile(host.parent))byName.set(name,byName.has(name)?null:n)
   }
   if(ts.isCallExpression(n))calls.set(n.getStart(),n)
   return ts.forEachChild(n,child=>visit(child,depth+1))
  }
  if(visit(file,0))break
  index.set(path,{byStart,byName,calls})
 }
 return index
}

// Evaluate guards while the group's checker is alive. Store the same small
// data rows that policyContracts returns, never a checker, node or closure.
export function collectAccess(model,context,observations,limits,results){
 const endpoints=[]
 for(const op of model.endpoints||[]){
  if(!validId(op.id)||!op.access&&!op.authentication)continue
  const path=typeof op.source==='string'&&op.source.replaceAll('\\','/').replace(/^\.\//,'').split('#')[0]
  if(context.files.has(path))endpoints.push(op)
  if(endpoints.length>=cap)break
 }
 const issues=[]
 const rows=accessChecks({model:{endpoints},context,observations,limit:x=>limits.push(x),emit:x=>issues.push(x)})
 for(const [i,row]of rows.entries())results.set(endpoints[i],{row,issues:issues.filter(x=>x.ids[0]===row.ids[0])})
}

function accessChecks({model,context,observations,limit,emit}){
 const access=[],routes=new Map(),paths=new Set(),registered=new Set()
 const key=(path,method,route)=>JSON.stringify([path,typeof method==='string'?method.toUpperCase():'',
  route&&routeKey(route).replace(/\/\{\w+\}(?=\/|$)/g,'/:')])
 const policies=[]
 for(const op of model.endpoints||[]){
  if(!validId(op.id)||!op.authentication&&!op.access)continue
  if(policies.length>=cap){limit('Operation policy limit reached.');break}
  const [path,symbol]=typeof op.source==='string'?op.source.replaceAll('\\','/').replace(/^\.\//,'').split('#'):[]
  if(validPath(path))paths.add(path)
  policies.push({op,path,symbol})
 }
 if(!policies.length)return access
 for(const h of observations.handlers||[]){
  if(!paths.has(h.path)||h.handlerStart===undefined)continue
  registered.add(h.path)
  const k=key(h.path,h.method,h.route)
  if(!routes.has(k))routes.set(k,new Map())
  if(validPath(h.handlerPath))paths.add(h.handlerPath)
  routes.get(k).set(JSON.stringify([h.handlerPath,h.handlerStart,h.registerStart]),h)
 }
 const index=context?.files?handlerIndex(context,paths,limit):new Map()
 const ts=context?.ts
 for(const {op,path,symbol} of policies){
  const collected=context?.access?.get(op)
  if(collected){
   access.push(collected.row)
   for(const issue of collected.issues)emit(issue)
   continue
  }
  const expected=declared(op.access)||declared(op.authentication)
  const candidates=routes.get(key(path,op.method,op.path))
  const route=candidates?.size===1?candidates.values().next().value:undefined
  const file=route?.handlerPath||path,owner=index.get(file)
  const named=symbol||op.handler||(typeof op.method==='string'&&op.method.toUpperCase())
  const fn=route?owner?.byStart.get(route.handlerStart):!registered.has(path)&&owner?.byName.get(named)
  const ids=[op.id],hints=[]
  function hint(category,n,required){
   if(category&&!hints.some(h=>h.category===category&&h.role===required))
    hints.push({category,...required?{role:required}:{},...location(n.getSourceFile().fileName,lineOf(n))})
  }
  const registration=index.get(path)?.calls.get(route?.registerStart)
  let uncertain=false
  if(route?.policyOnly){
   const options=wrapperHints(context,registration,fn)
   if(!options){
    uncertain=true
    limit('Some route wrapper permissions could not be resolved statically.')
   }
   for(const {category,node,required} of options||[])hint(category,node,required)
  }else for(const arg of registration?.arguments.slice(1,-1)||[])hint(guard(ts,arg),arg)
  if(fn){
   // Restrict call-name hints to direct statements. Conditional, nested
   // and helper calls cannot establish a guard on the current handler.
   const statements=ts.isBlock(fn.body)?fn.body.statements:[fn.body]
   if(statements.length>256)limit('Some handler statements exceeded the access inspection budget.')
   for(const stmt of statements.slice(0,256)){
    const values=ts.isVariableStatement(stmt)?stmt.declarationList.declarations.slice(0,32).map(d=>d.initializer):
     [ts.isExpressionStatement(stmt)?stmt.expression:stmt]
    for(let n of values){
     if(n&&ts.isAwaitExpression(n))n=n.expression
     if(n&&ts.isCallExpression(n))hint(guard(ts,n),n)
    }
    if(ts.isIfStatement(stmt)){
     const test=stmt.expression
     const stop=ts.isBlock(stmt.thenStatement)?stmt.thenStatement.statements[0]:stmt.thenStatement
     if(stop&&(ts.isReturnStatement(stop)||ts.isThrowStatement(stop))&&ts.isPrefixUnaryExpression(test)&&test.operator===ts.SyntaxKind.ExclamationToken){
      const check=test.operand
      const name=ts.isIdentifier(check)?check.text:ts.isPropertyAccessExpression(check)?check.name.text:''
      if(/^(?:user|session|authenticated)$/.test(name))hint('authentication',test)
      if(/^(?:isAdmin|authorized)$/.test(name))hint('authorization',test)
     }
    }
    if(ts.isReturnStatement(stmt)||ts.isThrowStatement(stmt))break
   }
  }
  const best=hints.find(h=>h.role==='super-admin')||hints.find(h=>h.category==='authorization')||hints[0]
  const observed=best?.category||(fn&&!uncertain?'not observed':'unresolved')
  const where=best?location(best.path,best.line):location(file,fn&&lineOf(fn))
  const required=role(op.access)||role(op.authentication)
  access.push({ids,...where,expected:expected||'unclassified',observed,hints,...route?.policyOnly?{confidence:'candidate'}:{}})
  if(!expected){limit('Some access descriptions need manual interpretation.');continue}
  if(!fn)limit('Some operation handlers could not be uniquely inspected for access guards.')
  if(required&&best?.role&&required!==best.role)
   emit({code:'access-policy',level:'review',ids,...where,expected:required,observed:best.role,field:'access',
    message:'The configured role differs from the documented role. Check the wrapper and effective permission rules.'})
  else if(expected==='public'?best:!best||expected==='authorization'&&best.category!=='authorization')
   emit({code:'access-policy',level:'review',ids,...where,expected,observed,field:'access',
    message:best&&expected==='public'?'A public policy has a local guard signal. Review its actual scope.':
     'Confirm the declared policy against middleware, gateway and handler checks. Local evidence is insufficient.'})
 }
 return access
}

function environmentChecks(input){
 const {model,observations,limit,emit}=input
 const built=viteEnvironment(input)
 const environment=[],owners=new Map(),seen=new Set()
 for(const env of model.environments||[]){
  if(!validId(env.id)||!Array.isArray(env.keys)){limit('Configuration key declarations are incomplete.');continue}
  for(const key of env.keys){
   if(!owners.has(key))owners.set(key,new Set())
   owners.get(key).add(env.id)
  }
 }
 for(const {path,line,key,origin} of observations.environment||[]){
  if(!validPath(path)||typeof key!=='string'||!/^[A-Za-z_]\w{0,95}$/.test(key)){
   limit('An unsupported environment reference was omitted.');continue
  }
  const dedup=path+'\0'+key+'\0'+origin
  if(seen.has(dedup))continue
  if(seen.size>=cap){limit('Environment comparison limit reached.');break}
  seen.add(dedup)
  const ids=[...owners.get(key)||[]],where=location(path,line)
  if(ids.length>32)limit('Only the first 32 declaring environments per key are shown.')
  const provider=built({path,key,origin})
  environment.push({...where,key,ids:ids.slice(0,32),observed:provider||(ids.length?'declared':'unmapped')})
  if(!provider&&!ids.length)emit({code:'environment-key',level:'review',ids,...where,field:key,expected:'declared',observed:'unmapped',
   message:'No recorded environment declares this key. Check its runtime or build-time source.'})
 }
 return environment
}

// Only the architecture checker's existing direction rule is reused.
// Scanner-inferred roots can support a review, never a proven violation.
function dependencyChecks({model,scan,limit,emit}){
 const dependencies=[],seen=new Set(),targets=new Map()
 const mapped=scan.mappedArchitecture||model.content?.architecture
 const roots=[]
 for(const [map,declared] of [[mapped?.roots||model.codeLayout?.roots,true],[scan.architecture?.roots,false]]){
  for(const [area,dirs] of Object.entries(map||{})){
   if(!/^(?:web|mobile|api|database|job|cli|library|data|docs|static|shared|config|tests|platform)$/.test(area))continue
   for(const dir of Array.isArray(dirs)?dirs:[dirs])if(validPath(dir))roots.push({area,dir,declared})
  }
 }
 roots.sort((a,b)=>Number(b.declared)-Number(a.declared)||b.dir.length-a.dir.length)
 for(const f of [...mapped?.entries||[],...model.codeLayout?.sources||[]]){
  if(!validPath(f.path)||!validId(f.targetId))continue
  if(!targets.has(f.path))targets.set(f.path,new Set())
  targets.get(f.path).add(f.targetId)
 }
 const byPath=new Map()
 function areaFor(path){
  if(!byPath.has(path)){
   const area=roots.find(r=>path===r.dir||path.startsWith(r.dir+'/'))
   byPath.set(path,area)
  }
  return byPath.get(path)
 }
 const symbols=new Map((scan.syntax?.symbols||[]).map(s=>[s.id,s.path]))
 function check(from,to,line){
  if(!validPath(from)||!validPath(to)||from===to||testCandidate(from))return
  const key=from+'\0'+to
  if(seen.has(key))return
  seen.add(key)
  const src=areaFor(from),dest=areaFor(to)
  if(!src||!dest){limit('Some dependencies have no comparable architecture roots.');return}
  if(src.area==='tests')return
  const violation=forbiddenDirection(src.area,dest.area,from,to)
  if(!violation&&src.area===dest.area)return
  if(dependencies.length>=cap){limit('Dependency direction limit reached.');return}
  const where=location(from,line)
  const ids=[...new Set([...targets.get(from)||[],...targets.get(to)||[]])].slice(0,32)
  const explicit=src.declared&&dest.declared&&!!model.architectureVersion&&!model.targets?.length
  const level=!violation?'observed':explicit?'conflict':'review'
  dependencies.push({...where,to,ids,fromArea:src.area,toArea:dest.area,level})
  if(violation)emit({code:'dependency-direction',level,ids,...where,field:'dependency',
   expected:src.area,observed:dest.area,message:explicit?'A mapped dependency crosses a restricted code boundary.':
    'Check this dependency against the selected architecture and target boundaries.'})
 }
 for(const edge of scan.syntax?.calls||[])check(symbols.get(edge.from),symbols.get(edge.to),edge.line)
 for(const edge of mapped?.dependencies||[])check(edge.from,edge.to)
 if(mapped?.dependencyGaps?.length)limit('Some mapped dependencies are unresolved.')
 return dependencies
}

export function policyContracts(input){
 return {access:accessChecks(input),environment:environmentChecks(input),dependencies:dependencyChecks(input)}
}
