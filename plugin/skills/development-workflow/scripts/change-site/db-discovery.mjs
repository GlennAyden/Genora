import {selectReads} from './sql-read.mjs'
import {checksum} from './checkpoints.mjs'
import {discoveryReader,discoveryPath,testCandidate} from './test-sources.mjs'
import {sourceAllowed} from './source-policy.mjs'

// Static candidates only. Never execute schema code, reconstruct literal values,
// or assume a migration has been applied to a database.
const identifier=/^[A-Za-z_][A-Za-z0-9_$]{0,95}$/
const ascii=s=>identifier.test(s||'')
const key=(product,name)=>JSON.stringify([product,name.toLowerCase()])
const actions={INSERT:'create',UPDATE:'update',DELETE:'delete',SELECT:'read'}
const maxColumns=8192,maxTables=1024,maxQueries=4096
const bounded='Database discovery reached a scan limit.'
const partial='Unsupported or partial database declarations require review.'
const ambiguous='Multiple or inconsistent declarations require schema review.'

// Strip comments, dollar-quoted procedure bodies and strings while retaining
// the original line of each token. No captured literal or SQL body leaves here.
function lex(body,prisma,limits){
 const tokens=[],push=(text,line,quoted=false)=>tokens.push({text,line,word:quoted?'':text.toUpperCase()})
 const pattern=/\s+|--[^\n]*|\/\/[^\n]*|#[^\n]*|\/\*|\$(?:[A-Za-z_]\w*)?\$|[A-Za-z_][\w$]*|\d+|./gy
 let line=1,pos=0
 while(pos<body.length){
  if(tokens.length>=65536){limits.add(bounded);return []}
  pattern.lastIndex=pos
  const s=pattern.exec(body)[0],start=line
  let end=pattern.lastIndex
  if(s==='/*'){
   let depth=1
   while(depth&&end<body.length){
    if(body.startsWith('/*',end)){depth++;end+=2}
    else if(body.startsWith('*/',end)){depth--;end+=2}
    else end++
   }
   if(depth){limits.add(partial);return []}
  }else if(s.length>=2&&s.startsWith('$')){
   const close=body.indexOf(s,end)
   if(close<0){limits.add(partial);return []}
   end=close+s.length
   push('?',start,true)
  }else if(/^['"\x60\[]$/.test(s)&&!(prisma&&s==='[')){
   const stop=s==='['?']':s
   let closed=false
   while(end<body.length){
    if(body[end]==='\\'){end+=2;continue}
    if(body[end++]!==stop)continue
    if(body[end]===stop){end++;continue}
    closed=true;break
   }
   if(!closed){limits.add(partial);return []}
   const value=body.slice(pos+1,end-1)
   push(!prisma&&s!=="'"&&ascii(value)?value:'?',start,true)
   if(prisma&&s==='"'&&ascii(value)&&tokens.at(-2)?.text==='('&&tokens.at(-4)?.text==='@'&&
    ['map','schema'].includes(tokens.at(-3)?.text))tokens.at(-1).mapped=value
  }else if(!/^(?:\s|--|\/\/|#)/.test(s))push(s,start)
  for(;pos<end;pos++)if(body[pos]==='\n')line++
 }
 return tokens
}
function qualified(t,i){
 if(!ascii(t[i]?.text))return
 let name=t[i++].text
 if(t[i]?.text==='.'){
  if(!ascii(t[i+1]?.text)||t[i+2]?.text==='.')return
  name+='.'+t[i+1].text
  i+=2
 }
 return {name,i}
}
function members(t,i){
 if(t[i]?.text!=='('&&t[i]?.text!=='[')return []
 const end=t[i++].text==='('?')':']'
 const cols=[]
 while(ascii(t[i]?.text)){
  cols.push(t[i++].text)
  if(t[i]?.text===end)return cols
  if(t[i++]?.text!==',')break
 }
 return []
}
function groups(t,i,limits,closing){
 const out=[]
 let from=i,depth=0
 for(;i<t.length;i++){
  const {text}=t[i]
  if(!depth&&(text===','||text===')')){
   out.push(t.slice(from,i))
   from=i+1
   if(text===')')return out
  }
  if(text==='(')depth++
  if(text===')')depth--
 }
 if(depth||closing){limits.add(partial);return []}
 if(from<t.length)out.push(t.slice(from))
 return out
}
function definition(row,part,limits){
 if(part[0]?.word==='CONSTRAINT')part=part.slice(2)
 const field=part[0],type=part[1]
 if(!field||!type||!ascii(field.text)){limits.add(partial);return}
 if(['CHECK','UNIQUE','INDEX','KEY','EXCLUDE'].includes(field.word))return
 const pk=field.word==='PRIMARY',fk=field.word==='FOREIGN'
 const names=pk||fk?members(part,2):[field.text]
 if(!names.length){limits.add(partial);return}
 if(!pk&&!fk){
  if(!ascii(type.text)||['AS','GENERATED'].includes(type.word)){limits.add(partial);return}
  const col={name:field.text,type:type.text}
  if(part.some((x,i)=>x.word==='NOT'&&part[i+1]?.word==='NULL'))col.nullable=false
  row.columns.push(col)
 }
 if(pk||part.some((x,i)=>x.word==='PRIMARY'&&part[i+1]?.word==='KEY'))row.primaryKey.push(...names)
 const ref=part.findIndex(x=>x.word==='REFERENCES')
 if(ref<0)return
 const target=qualified(part,ref+1),cols=target&&members(part,target.i)
 if(cols?.length!==names.length){limits.add(partial);return}
 names.forEach((name,i)=>row.refs.push([name,target.name+'.'+cols[i]]))
}

// Restrict field observations to unambiguous structural positions. Neither
// literals in expressions nor aliases on a join are physical column evidence.
function queryColumns(t,table,action,limits,roles){
 const columns=new Set(),add=name=>{
  if(columns.size<96)columns.add(name)
  else limits.add(bounded)
 }
 const op=t[0].word
 if(op==='INSERT'){
  if(action==='create')for(const name of members(t,table.i))add(name)
  if(roles&&action==='create')roles.writes=[...columns]
  return [...columns]
 }
 if(t.some((v,i)=>i&&['JOIN','SELECT','USING','UNION','INTERSECT','EXCEPT'].includes(v.word))){if(roles)limits.add(partial);return []}
 if(op==='SELECT'){
  const from=t.findIndex(v=>v.word==='FROM')
  if(from<1||t.slice(table.i).some(v=>v.text===','))return []
  const start=['DISTINCT','ALL'].includes(t[1]?.word)?2:1
  const alias=t[table.i]?.word==='AS'?t[table.i+1]:t[table.i]
  for(const term of groups(t.slice(start,from),0,limits,false)){
   let i=0
   if(term[1]?.text==='.'){
    if(![table.name.split('.').at(-1),alias?.text].includes(term[0].text))continue
    i=2
   }
   const field=term[i]
   if(!field?.word||!ascii(field.text)||/^(?:TRUE|FALSE|NULL|CURRENT_\w+|DEFAULT)$/.test(field.word))continue
   if(i+1===term.length||term[i+1]?.word==='AS'&&i+3===term.length)add(field.text)
  }
 }else if(op==='UPDATE'){
  if(t.some(v=>v.word==='FROM'))return []
  const set=t.findIndex(v=>v.word==='SET')
  const end=t.findIndex(v=>['WHERE','RETURNING'].includes(v.word))
  if(set===table.i)for(const term of groups(t.slice(set+1,end<0?undefined:end),0,limits,false)){
   if(term[1]?.text==='='&&ascii(term[0]?.text))add(term[0].text)
  }
 }
 if(roles&&action!=='read'){
  if(action==='update')roles.writes=[...columns]
  for(let i=t.findIndex(v=>v.word==='WHERE');i>=0&&i<t.length-2;i++){
   if(t[i].word==='RETURNING')break
   if(!['WHERE','AND','OR'].includes(t[i].word))continue
   const field=t[i+1]
   if(field.word&&ascii(field.text)&&['=','<','>','IN','IS','LIKE'].includes(t[i+2].word)&&
     !/^(?:NULL|TRUE|FALSE|CURRENT_\w+)$/.test(field.word)){
    if(roles.reads.length>=96){limits.add(bounded);break}
    roles.reads.push({field:field.text,role:'filter',line:field.line})
   }else limits.add(partial)
  }
 }
 const where=t.findIndex(v=>v.word==='WHERE'),field=t[where+1]
 if(where>=0&&field?.word&&ascii(field.text)&&['=','<','>','IN','IS','LIKE'].includes(t[where+2]?.word)&&
    !/^(?:NULL|TRUE|FALSE|CURRENT_\w+)$/.test(field.word))add(field.text)
 return [...columns]
}

function sql(t,ctx){
 if(!t.length)return
 const {limits,declare,statement}=ctx
 const head=t[0].word
 if(head==='COPY')return false
 if(head==='ALTER'||head==='CREATE'){
  let at=1
  if(t[at]?.word!=='TABLE')return
  at++
  if(t[at]?.word==='IF')at+=t[at+1]?.word==='NOT'?3:2
  const table=qualified(t,at)
  if(!table){limits.add(partial);return}
  const row=declare(table.name,head==='ALTER'?'alter table':'create table',t[0].line)
  if(!row)return
  if(head==='CREATE'&&t[table.i]?.text!=='('){limits.add(partial);row.invalid=true;return}
  const start=row.columns.length
  for(let part of groups(t,table.i+Number(head==='CREATE'),limits,head==='CREATE')){
   if(head==='ALTER'){
    if(part[0]?.word!=='ADD'){limits.add(partial);row.invalid=true;continue}
    part=part.slice(part[1]?.word==='COLUMN'?2:1)
    if(part[0]?.word==='IF'&&part[1]?.word==='NOT'&&part[2]?.word==='EXISTS')part=part.slice(3)
   }
   definition(row,part,limits)
  }
  if(head==='ALTER'&&row.columns.length>start)(row.additions??=[]).push({
   source:ctx.source,line:t[0].line,columns:row.columns.slice(start).map(c=>c.name)
  })
  return
 }
 if(head==='DROP'&&t[1]?.word==='TABLE'){
  limits.add(partial)
  let i=t[2]?.word==='IF'?4:2
  while(i<t.length){
   const table=qualified(t,i)
   if(!table)break
   ctx.reject(table.name)
   if(t[table.i]?.text!==',')break
   i=table.i+1
  }
  return
 }
 if(head==='SELECT'||head==='WITH'){
  const rows=selectReads(t,{ascii,qualified,limits})
  if(rows.length){
   const flat=head==='SELECT'&&rows.length===1&&t.filter(v=>v.word==='SELECT').length===1
   for(const row of rows){
    const target=flat&&qualified(t,t.findIndex(v=>v.word==='FROM')+1)
    const columns=target?ctx.observe(target,'read',t):[]
    statement(row.entity,'read',row.line,columns,{reads:row.reads})
   }
   return
  }
  if(head==='WITH')return
 }
 if(!Object.hasOwn(actions,head)){
  if(['WITH','MERGE','EXECUTE','REPLACE','TRUNCATE'].includes(head))limits.add(partial)
  return
 }
 const action=actions[head]
 function emit(index,operation){
  const target=qualified(t,index)
  if(!target||t[target.i]?.text==='.'||t[target.i]?.text==='{'||target.name.endsWith('$')||t[index]?.word==='ONLY'||(operation==='read'&&t[target.i]?.text==='(')){
   limits.add(partial);return
  }
  const extra=operation==='read'?undefined:{reads:[],writes:[],...operation==='delete'&&{rowRemoval:true}}
  statement(target.name,operation,t[index].line,ctx.observe(target,operation,t,extra),extra)
 }
 if(head==='INSERT'&&t[1]?.word==='INTO'||head==='DELETE'&&t[1]?.word==='FROM')emit(2,action)
 else if(head==='UPDATE')emit(1,action)
 else if(head!=='SELECT'){limits.add(partial);return}
 if(head==='SELECT'||head==='INSERT'){
  let select=false
  for(let i=0;i<t.length;i++){
   if(t[i].word==='SELECT')select=true
   if(select&&['FROM','JOIN'].includes(t[i].word))emit(i+1,'read')
  }
 }
}

function prisma(tokens,ctx){
 const {limits}=ctx
 for(let i=0;i<tokens.length;i++){
  if(tokens[i].text!=='model'||!ascii(tokens[i+1]?.text)||tokens[i+2]?.text!=='{')continue
  const row=ctx.declare(tokens[i+1].text,'Prisma model',tokens[i].line)
  if(!row)return
  let depth=0,line=[]
  function field(){
   if(line.length<2)return
   const [name,type]=line
   const attr=k=>line.findIndex((v,j)=>v.text===k&&line[j-1]?.text==='@')
   const mapped=attr('map'),schema=attr('schema')
   const attribute=idx=>line[idx+1]?.text==='('&&line[idx+3]?.text===')'&&line[idx+2]?.mapped
   if(mapped!==-1||schema!==-1){
    row.mapped=true
    if(mapped!==-1&&!attribute(mapped)||schema!==-1&&!attribute(schema))row.mappingUnknown=true
    limits.add('Prisma model names may differ from physical tables or columns.')
   }
   if(name.text==='@'){
    if(mapped!==-1)row.tableAlias=attribute(mapped)
    if(schema!==-1)row.namespace=attribute(schema)
    if(line[2]?.text==='id')row.primaryKey.push(...members(line,4))
    return
   }
   if(!ascii(name.text)||!ascii(type.text)){limits.add(partial);return}
   const rel=attr('relation')
   if(rel!==-1){
    const index=k=>line.findIndex(v=>v.text===k)
    const local=members(line,index('fields')+2),remote=members(line,index('references')+2)
    if(local.length&&local.length===remote.length)local.forEach((n,j)=>row.refs.push([n,type.text+'.'+remote[j]]))
    else limits.add(partial)
    return
   }
   if(line[2]?.text==='[')return
   if(attr('id')!==-1)row.primaryKey.push(name.text)
   row.columns.push({name:name.text,type:type.text,nullable:line[2]?.text==='?',...(mapped!==-1&&{alias:attribute(mapped)})})
  }
  for(i+=3;i<tokens.length&&tokens[i].text!=='}';i++){
   const tok=tokens[i]
   if(!depth&&line.length&&tok.line!==line.at(-1).line){field();line=[]}
   if(tok.text==='(')depth++
   if(tok.text===')')depth--
   line.push(tok)
  }
  if(!tokens[i]||depth){row.invalid=true;limits.add(partial)}
  else field()
 }
}

export function discoverDatabase(root,files,owner=()=>'.'){
 const aliases=new Map()
 const entities=[],declarations=[],statements=[],limits=new Set(),tables=new Map(),rejected=new Set(),mixed=new Set()
 const read=discoveryReader(root,{byteLimit:4*1024*1024})
 let count=0,columns=0
 const selected=[...new Set(files)].filter(path=>typeof path==='string'&&/\.(sql|prisma)$/i.test(path)&&
  !testCandidate(path)&&!/(^|\/)(fixtures?|tests?|dumps?|seeds?)(\/|[._-])/i.test(path)&&
  sourceAllowed(path,'checkpoint')&&discoveryPath(path)).sort()
 for(const source of selected){
  if(++count>256||columns>=maxColumns){limits.add(bounded);break}
  let text
  try{text=read(source)}catch{limits.add('Some database sources could not be inspected safely.');continue}
  if(text.includes('\0')){limits.add(partial);continue}
  const product=owner(source),isModel=/\.prisma$/i.test(source)
  const tokens=lex(text,isModel,limits)
  let observed,statementIndex=0
  const ctx={limits,source,reject:name=>rejected.add(key(product,name)),
   observe(target,action,t,roles){
    // Bound work on a statement containing many JOIN clauses.
    if(observed===t)return []
    observed=t
    return queryColumns(t,target,action,limits,roles)
   },
   declare(name,basis,line){
    const identity=key(product,name),id=(isModel?'p':'s')+identity,row=tables.get(id)
    if(tables.has((isModel?'s':'p')+identity)){mixed.add(identity);limits.add(ambiguous)}
    if(row){
     if(basis==='alter table'&&row.name===name&&row.basis==='create table'){
      row.confidence='medium'
      return row
     }
     limits.add(ambiguous);row.invalid=true;return
    }
    if(basis==='alter table'){limits.add(partial);return}
    if(tables.size>=maxTables||columns>=maxColumns){limits.add(bounded);return}
    const item={name,columns:[],primaryKey:[],refs:[],source,product,line,basis,confidence:'high'}
    tables.set(id,item)
    return item
   },
   statement(entity,action,line,columns,extra){
    if(statements.length>=maxQueries){limits.add(bounded);return}
    statements.push({entity,action,source,line,product,statementIndex,...extra,...(columns.length?{columns}:{})})
   }}
  if(isModel)prisma(tokens,ctx)
  else{
   let offset=0,transaction
   for(let i=0;i<=tokens.length;i++)if(i===tokens.length||tokens[i].text===';'){
    statementIndex++
    const segment=tokens.slice(offset,i),command=segment[0]?.word
    if(command==='BEGIN'||command==='START'&&segment[1]?.word==='TRANSACTION'){
     if(transaction)limits.add(partial)
     transaction={start:statements.length,partial:!!transaction}
    }else if(transaction&&['SAVEPOINT','RELEASE'].includes(command))transaction.partial=true
    else if(transaction&&['COMMIT','ROLLBACK'].includes(command)){
     const status=transaction.partial||segment.length!==1?'unknown':command==='ROLLBACK'?'rollback declared':'commit declared'
     for(const item of statements.slice(transaction.start))item.transaction=status
     transaction=undefined
    }
    if(sql(segment,ctx)===false){limits.add('COPY payload and remaining statements skipped.');break}
    offset=i+1
   }
   if(transaction){for(const item of statements.slice(transaction.start))item.transaction="unknown";limits.add(partial)}
  }
  columns=0
  for(const row of tables.values())columns+=row.columns.length
 }
 let total=0
 for(const [id,row]of tables){
  const {refs,invalid,namespace,tableAlias,mappingUnknown,...item}=row
  if(item.mapped){
   const target=[namespace,tableAlias||item.name].filter(Boolean).join('.')
   const fields=item.columns.map(c=>c.alias||c.name)
   for(const c of item.columns)delete c.alias
   aliases.set(item,{target,fields,mappingUnknown:mappingUnknown||new Set(fields).size!==fields.length})
  }
  const dropped=rejected.has(id.slice(1))
  if(invalid||!item.columns.length||dropped&&item.basis!=='Prisma model')continue
  const map=new Map(item.columns.map(c=>[c.name,c]))
  if(map.size!==item.columns.length||item.primaryKey.some(k=>!map.has(k))){
   limits.add(ambiguous);continue
  }
  if((total+=map.size)>maxColumns){limits.add(bounded);break}
  const conflicting=new Set()
  for(const [name,target] of refs){
   const col=map.get(name)
   if(!col){limits.add(partial);continue}
   if(col.references&&col.references!==target)conflicting.add(name)
   if(conflicting.has(name)){delete col.references;limits.add(ambiguous)}
   else col.references=target
  }
  // A matching model name alone does not authorize a merged table.
  if(dropped){
   // A past SQL drop disqualifies the physical table, not the independently
   // parsed logical model. Never infer applied migrations from file order.
   limits.add('A Prisma model has DROP TABLE history. Check the applied migrations before linking physical storage.')
   declarations.push(Object.assign(item,{dropHistory:true,confidence:'candidate'}))
  }else if(mixed.has(id.slice(1)))declarations.push(item)
  else entities.push(item)
 }
 // Never export raw Prisma string values. An explicit alias becomes a
 // physical identifier only if the same product declares that SQL name.
 const rows=[...entities,...declarations]
 const physical=new Map()
 for(const row of rows){
  row.schemaRevision=checksum(JSON.stringify([row.product,row.name,row.columns,row.primaryKey,aliases.get(row)]))
  if(row.basis==='create table')physical.set(key(row.product,row.name),row)
 }
 for(const [row,{target,fields,mappingUnknown}] of aliases){
  const match=physical.get(key(row.product,target))
  if(mappingUnknown||!match||match.name!==target||row.dropHistory)continue
  const names=new Set(match.columns.map(c=>c.name))
  row.physical={name:match.name,source:match.source,line:match.line,schemaRevision:match.schemaRevision}
  for(const [i,c] of row.columns.entries()){
   if(names.has(fields[i]))c.physical=fields[i]
   else limits.add('Some mapped fields have no matching physical declaration.')
  }
 }
 return {entities,statements,...(declarations.length?{declarations}:{}),limits:[...limits].sort()}
}
