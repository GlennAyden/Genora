// Structural parser contract. The ledger is authoritative for attempted
// files, including parser failures. Never copy raw diagnostics into findings.
const position=n=>Number.isSafeInteger(n)&&n>0
function location(row){
 return position(row.line)&&position(row.column)&&
  (row.endLine===undefined&&row.endColumn===undefined||
   position(row.endLine)&&position(row.endColumn)&&
   (row.endLine>row.line||row.endLine===row.line&&row.endColumn>=row.column))
}
export function parserIssues(graph,coverage){
 const issues=new Set(),symbols=new Map()
 const parsed=new Set(coverage.files.filter(f=>['complete','partial'].includes(f.status)).map(f=>f.path))
 for(const s of graph.symbols){
  if(!s.id||symbols.has(s.id))issues.add('Symbol identities must be unique.')
  if(!parsed.has(s.path)||!s.product||!s.kind||!s.name||!location(s))issues.add('Incomplete declaration provenance.')
  symbols.set(s.id,s)
 }
 for(const s of symbols.values()){
  const parent=symbols.get(s.parentId)
  if(s.kind!=='module'&&(!parent||parent.path!==s.path||parent.product!==s.product||parent.id===s.id))
   issues.add('Invalid lexical owner.')
 }
 for(const key of ['calls','imports','unresolved'])for(const e of graph[key]){
  if(symbols.get(e.from)?.path!==e.path||!location(e))issues.add('Unlocated reference.')
  if(key==='unresolved'&&(!e.reason||e.to))issues.add('An unresolved site requires a reason and no target.')
  if((key==='calls'||e.to)&&!symbols.has(e.to))issues.add('Missing reference target.')
 }
 return [...issues]
}
