import {extname} from 'node:path'

const names=new Map(Object.entries({
 '.py':'Python','.kt':'Kotlin','.kts':'Kotlin','.go':'Go','.java':'Java','.cs':'C#','.swift':'Swift','.rs':'Rust'
}))
export const scriptPath=path=>/\.(?:[cm]?[jt]s|[jt]sx)$/i.test(path)
const grammarKeys={'.py':'python','.kt':'kotlin','.kts':'kotlin','.go':'go','.rs':'rust','.java':'java','.cs':'c_sharp','.swift':'swift'}
export const grammarFor=path=>grammarKeys[extname(path).toLowerCase()]
export const parserFor=path=>scriptPath(path)?'TypeScript':grammarFor(path)?names.get(extname(path).toLowerCase()):'unavailable'

export function languageMatrix(languages,graph){
 const counts=new Map()
 for(const [ext,record] of languages){
  const script=scriptPath(ext),parser=record.parser
  const name=script?(/j/i.test(ext)?'JavaScript':'TypeScript'):names.get(ext)||ext.slice(1)
  const available=parser!=='unavailable'
  counts.set(ext,{...record,name,framework:script?'static web patterns':'not evaluated',
   declarations:available?0:null,calls:available?0:null,unresolved:available?0:null})
 }
 function add(row,key){
  const info=counts.get(extname(row.path).toLowerCase())
  if(info&&info[key]!==null)info[key]++
 }
 for(const s of graph.symbols)if(s.kind!=='module')add(s,'declarations')
 for(const s of graph.calls)add(s,'calls')
 for(const s of graph.unresolved)add(s,'unresolved')
 return [...counts.values()].sort((a,b)=>a.ext.localeCompare(b.ext,'en'))
}
