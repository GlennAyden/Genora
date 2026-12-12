import {readFileSync,writeFileSync,existsSync,realpathSync} from 'node:fs'
import {join,dirname,basename,relative,sep} from 'node:path'
import {createHash} from 'node:crypto'
import {build} from 'esbuild'

export async function review({source,output,documents,frontend,canvas,projectTitle}){
 const read=f=>JSON.parse(readFileSync(f,'utf8').replace(/^\uFEFF/,''))
 const catalog=read(join(frontend,'catalog.json'))
 const id=createHash('sha256').update(source).digest('hex').slice(0,20)
 const file=join(source,'review.json')
 let saved
 if(existsSync(file)){
  if(dirname(realpathSync(file))!==source)throw Error('review.json harus berada di sumber')
  saved=read(file)
 }
 const version=createHash('sha256').update(JSON.stringify([catalog,documents.map(d=>[d.label,d.body])])).digest('hex').slice(0,16)
 const docs=documents.filter(d=>d.root===source).map(d=>{
  const key=relative(source,d.file).split(sep)[0].replace(/\.md$/,'')
  const legacy={'01':'product','02':'product','03':'product','04':'product','05':'experience','06':'engineering','07':'engineering','08':'engineering','09':'engineering','10':'experience','11':'experience','12':'validation','13':'delivery','14':'operations'}
  return {key:existsSync(join(source,'05-flows.md'))?legacy[key.slice(0,2)]:key,title:d.title,url:d.url}
 })
 const data={...catalog,id,version,saved,docs,canvas,title:projectTitle||documents[0]?.title||(basename(source)==='.room'?basename(dirname(source)):basename(source))}
 if(!existsSync(join(output,'assets/review.js')))await build({entryPoints:[join(frontend,'review.jsx')],bundle:true,minify:true,outfile:join(output,'assets/review.js')})
 writeFileSync(join(output,'review.html'),`<!doctype html><html lang="id"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Genora · Domain dan standar</title><link rel="stylesheet" href="assets/review.css"><link rel="stylesheet" href="assets/theme.css"><script src="assets/theme.js"></script><div id="root"></div><script id="model" type="application/json">${JSON.stringify(data).replaceAll('<','\\u003c')}</script><script src="assets/review.js"></script></html>`)
 return {domains:catalog.domains,docs,groups:catalog.domains.map(d=>catalog.items.filter(i=>i.domain===d).map(i=>i.id)),key:'gw-review:'+id+':'+version,saved:saved?.project===id?saved:null,revision:version,title:data.title}
}