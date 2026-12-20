import {noticeName,bundleNotices} from './third-party.mjs'
import {stagePublic} from './public-gate.mjs'
import {digest} from './public-media.mjs'
import {supplyCheck} from './supply-check.mjs'
import {publicScope,readPlan,publicIndex} from './public-export.mjs'
import {sharing} from './sharing.mjs'
import {documentRoutes,emitAliases} from './document-routes.mjs'
import {plain,documentSections,isMermaid} from './document-pages.mjs'
import {contentLanguage} from './content-language.mjs'
import {describeBlock} from './product-blocks.mjs'
import { createHash } from 'node:crypto';
import { linkSync, copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { build } from 'esbuild';
import MarkdownIt from 'markdown-it';

import { report } from './context-lib.mjs';
import { review } from './review.mjs';
import { project as loadProject, blockType } from './project.mjs';
import {sourceScope} from './project-scope.mjs'
import {inventory} from './inventory.mjs'
import {derive} from './derive.mjs'
import {inspectDelta,persist} from './content-index.mjs'
import { studio } from './studio.mjs';
import {within,selectDocuments} from './document-selection.mjs'
const { values } = parseArgs({ options: {
  'discover-tests': {type:'boolean',default:false},
  sync: {type:'boolean',default:false}, model: {type:'string'}, change: {type:'string',multiple:true,default:[]},
  advisories:{type:'string'}, plan:{type:'string'}, 'export-preview':{type:'boolean'},
  'include-usage': {type:'boolean',default:false},
  source: { type: 'string' },
  out: { type: 'string' }, previous: {type:'string'},
  reference: { type: 'string', multiple: true, default: [] },
} });

if (!values.source || !values.out&&!values['export-preview']) {
  throw new Error('Gunakan node build.mjs --source <paket> --out <folder-baru> [--reference <dokumen.md>]...');
}

const publicPlan=readPlan(values)
const source = realpathSync(values.source);
const destination=resolve(values.out||'.');
let output=destination
const assets = new Map();
const md = new MarkdownIt({ html: false, linkify: true });
const escape = md.utils.escapeHtml;

function canonicalOutput(path) {
  if (existsSync(path)) return realpathSync(path);
  return join(canonicalOutput(dirname(path)), basename(path));
}

if(values['export-preview']){
 if(values.plan||values.sync)throw Error('Choose a standalone preview without a plan or sync')
 const {documents}=selectDocuments(md,source,values)
 const preview=sharing(source,documents)
 for(const row of preview.documents)if(row.issues.some(i=>i.blocking))row.title='Review source'
 console.log(JSON.stringify(preview,null,2))
 process.exit(0)
}
const resolvedOutput = canonicalOutput(output);
if (within(source, resolvedOutput) || within(resolvedOutput, source)) {
  throw new Error('Pilih keluaran di luar folder sumber Markdown dan di luar folder induknya.');
}
if (existsSync(output) && readdirSync(output).length) {
  throw new Error('Folder keluaran harus baru atau kosong: ' + output);
}

if(!publicPlan && !values.model && existsSync(join(source,'studio.json')))values.model=join(source,'studio.json');
const inputs=selectDocuments(md,source,{...values,resolvedOutput,assets})
const {documents,warnings,localLink}=publicPlan?publicScope(source,inputs.documents,publicPlan,assets):inputs

const renderLink = md.renderer.rules.link_open ?? ((tokens, i, options, env, renderer) =>
  renderer.renderToken(tokens, i, options));
md.renderer.rules.link_open = (tokens, i, options, env, renderer) => {
  const token = tokens[i];
  const target = localLink(env.page, token.attrGet('href'), 'link');
  if (target === null) {
    token.attrs = token.attrs.filter(([name]) => name !== 'href');
    token.attrSet('class', 'unavailable-reference');
    token.attrSet('title', 'Reference unavailable in this export');
  } else {
    token.attrSet('href', target);
  }
  return renderLink(tokens, i, options, env, renderer);
};
const renderImage = md.renderer.rules.image;
md.renderer.rules.image = (tokens, i, options, env, renderer) => {
  const token = tokens[i];
  const target = localLink(env.page, token.attrGet('src'), 'image');
  if (target === null) return '<span class="unavailable-reference">' + escape(plain(token.children) || 'Image unavailable in this export') + '</span>';
  token.attrSet('src', target);
  return renderImage(tokens, i, options, env, renderer);
};
const renderFence = md.renderer.rules.fence;
md.renderer.rules.fence = (tokens, i, options, env, renderer) => {
  const token = tokens[i];
  if (!isMermaid(token)) return renderFence(tokens, i, options, env, renderer);
  const id = 'diagram-' + (++env.diagrams);
  const heading=tokens.slice(0,i).findLastIndex(t=>t.type==='heading_open')
  const topic=heading<0?env.page.title:plain(tokens[heading+1].children)
  return '<figure class="diagram" id="' + id + '" aria-label="Diagram ' + env.diagrams + ' · '+escape(topic)+'">' +
    '<div class="diagram-tools" lang="en" role="group" aria-label="Diagram controls" hidden>' +
    '<button type="button" data-action="out" aria-label="Zoom out">−</button>' +
    '<button type="button" data-action="in" aria-label="Zoom in">+</button>' +
    '<button type="button" data-action="left" aria-label="Pan left">←</button>' +
    '<button type="button" data-action="right" aria-label="Pan right">→</button>' +
    '<button type="button" data-action="fit">Fit to view</button>' +
    '<button type="button" data-action="full">Full screen</button></div>' +
    '<div class="diagram-window" tabindex="0" role="region" aria-label="Pannable diagram">' +
    '<pre class="diagram-source" tabindex="0"><code>' + escape(token.content) + '</code></pre></div>' +
    '<p class="diagram-message" lang="en" role="status" hidden></p></figure>\n';
};
md.renderer.rules.table_open = () => '<div class="table-scroll" tabindex="0" role="region" aria-label="Scrollable table"><table>\n';
md.renderer.rules.table_close = () => '</table></div>\n';

const renderWithMermaid=md.renderer.rules.fence
md.renderer.rules.fence=(tokens,i,...args)=>{
 let label={canvas:'Screen and flow definitions',data:'Studio data',baseline:'Validation baseline'}[blockType(tokens[i].info)]
 if(label==='Studio data'){
  const env=args[1]
  env.dataCount=(env.dataCount||0)+1
  label=escape(describeBlock(tokens[i].content,env.dataCount).label)
 }
 const code=renderWithMermaid(tokens,i,...args)
 return typeof label==='string'?'<details class="spec"><summary>'+label+'</summary>'+code+'</details>':code
}
const previous=process.env.GW_LIVE==='1'&&process.env.GW_PREVIOUS
let model={content:{}},routes={uncertain:[]},projectInput,inv
if(!publicPlan){
projectInput=loadProject(source,values.model,documents)
model=projectInput.render()
const projectLang=projectInput.language
for(const page of documents)page.lang=contentLanguage(page.front,projectLang)
if(values.sync&&(basename(source)!=='.room'||values.model||model.schemaVersion!==1))
 throw Error('--sync hanya untuk .room v1. Sumber lama tetap hanya baca.')
inv=inventory(projectInput,model,{discoverTests:values['discover-tests']})
if(projectLang)model.contentLanguage=projectLang
const {changes,delta}=inspectDelta(source,inv)
derive(model,inv,changes)
model.content.sourceScope=sourceScope(projectInput,model,inv,delta,!!(process.env.GW_LIVE==='1'&&process.send))
routes=documentRoutes(documents,inv,source,model.id,values.previous||previous,!!values.previous)
if(process.env.GW_LIVE==='1'&&process.send){
  const {graphSlot}=await import('./graph-store.mjs')
  process.send({paths:[...inv.watched],sourceRevision:inv.revision,slot:graphSlot({products:['all'],model})})
 }
}else for(const page of documents)page.lang=contentLanguage(page.front)
const project = model.title||documents[0]?.title||basename(source);
function pageHtml(page) {
  const i=documents.indexOf(page)
  const step=(d,label)=>d?'<a href="'+d.url+'"><small>'+label+'</small><strong>'+escape(d.label)+'</strong></a>':'<span></span>'
  const pager='<nav class="pager" aria-label="Document navigation">'+step(documents[i-1],'← Previous')+step(documents[i+1],'Next →')+'</nav>'
  const env = { page, diagrams: 0 };
  const content = md.renderer.render(page.tokens, md.options, env);
  const headings=[...page.headings]
  if(page.tokens.find(t=>t.type==='heading_open')?.tag==='h1')headings.shift()
  const sections=headings.map(([id,label])=>'<li><a href="#'+encodeURIComponent(id)+'">'+escape(label)+'</a></li>').join('')
  return '<!doctype html>\n<html lang="en"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>' + escape(page.label===project?project:page.label + ' · ' + project) + '</title>' +
    '<link rel="stylesheet" href="assets/site.css"><link rel="stylesheet" href="assets/theme.css"><link rel="stylesheet" href="assets/reader.css"><script src="assets/theme.js"></script><script type="module" src="assets/site.js"></script></head><body '+(publicPlan?'data-public="true" ':'')+'data-document="'+page.url+'" data-numbered="'+(routes.uncertain.includes(page.alias)?page.alias:'')+'">' +
    '<a class="skip" href="#content">Skip to document</a><header class="bar"><b>Genora <span>Studio</span></b><strong>'+escape(project)+'</strong>'+(publicPlan?'<span>Public documents</span>':'<gw-nav reader active="Dokumen"'+(model.content.hasUI?'':' no-canvas')+'></gw-nav>')+'</header>'+
    '<div class="reader-tools" role="region" aria-label="Reading tools"><a id="back-results" href="'+(publicPlan?'index.html':'studio.html?view=Documents')+'">'+(publicPlan?'← First document':'← All documents')+'</a>'+
    '<button title="Browse" id="browse" aria-controls="doc-side">Browse</button><button title="On this page" id="outline" aria-controls="doc-outline">On this page</button>'+
    '<button id="focus-reading" aria-pressed="false">Focus mode</button></div>'+
    '<div class="layout"><aside class="sidebar" id="doc-side"><section class="search" hidden>'+
    '<label for="search">Search documents</label><input id="search" type="search" autocomplete="off" aria-controls="results doc-list" placeholder="Title, text, ID or file…">'+
    '<p class="search-status" role="status"></p><ul id="results"></ul></section>'+
    '<nav aria-label="Project documents"><ol id="doc-list"></ol></nav></aside>'+
    '<main id="content" class="document" tabindex="-1"><div id="konten" class="reading"><span>Document '+(i+1)+' / '+documents.length+'</span></div>'+
    '<article'+(page.lang?' lang="'+escape(page.lang)+'"':'')+'>'+content+'</article>'+pager+'</main>'+
    '<nav class="sections" id="doc-outline" aria-label="Page sections">'+(sections?'<h2>On this page</h2><ul id="toc">'+sections+'</ul>':'<p>No headings in this document.</p>')+
    '<div id="related"></div><p id="doc-status" role="status"></p></nav></div></body></html>\n';
}

const staging=publicPlan?stagePublic(destination):null
if(staging)output=staging.output
mkdirSync(output,{recursive:true})
if(process.env.GW_LIVE==='1'){
 const byId=new Map(documents.map(d=>[d.documentId,createHash('sha256').update(d.file).digest('hex')]))
 const liveMap=Object.fromEntries(documents.map(d=>[d.url,byId.get(d.documentId)]))
 for(const [name,id] of Object.entries(routes.aliases))liveMap[name]=byId.get(id)
 writeFileSync(join(output,'live-map.json'),JSON.stringify(liveMap))
}
// Only the local preview child has both GW_LIVE and an IPC channel.
const usageMode=process.env.GW_LIVE==='1'&&process.send?'local':values['include-usage']?'included':'excluded'
// Inventory the original Markdown addresses before rendering rewrites them.
if(!publicPlan)model.sharing=sharing(source,documents,usageMode==='local'?(process.env.GENORA_READ_ONLY==='1'?'read-only':'interactive'):'internal')
const html = documents.map((page) => [page.url, pageHtml(page)]);
const frontend = dirname(fileURLToPath(import.meta.url));
// Bundles depend only on the installed plugin. Never reuse project assets.
const reusable=!publicPlan&&previous&&existsSync(join(previous,noticeName))&&existsSync(join(previous,'assets/site.js'))&&existsSync(join(previous,'assets/studio.js'))
if(reusable){
  mkdirSync(join(output,'assets'),{recursive:true})
  for(const entry of readdirSync(join(previous,'assets'),{withFileTypes:true})){
    if(!entry.isFile()||!/[.](js|css)$/.test(entry.name)||['site.css','theme.css','theme.js','documents.js','reader.css'].includes(entry.name))continue
    const from=join(previous,'assets',entry.name),to=join(output,'assets',entry.name)
    try{linkSync(from,to)}catch{copyFileSync(from,to)}
  }
}
const bundle = documents.length && !reusable ? await build({
  entryPoints: [join(frontend, 'site.js')], bundle: true, splitting: true, format: 'esm',
  metafile: true, minify: true, outdir: join(output, 'assets'), write: false,
}) : {outputFiles:[]};

mkdirSync(join(output, 'assets', 'attachments'), { recursive: true });
for (const file of bundle.outputFiles) {
  mkdirSync(dirname(file.path), { recursive: true });
  writeFileSync(file.path, file.contents, { flag: 'wx' });
}
for(const f of ['theme.css','theme.js','reader.css'])copyFileSync(join(frontend,f),join(output,'assets',f))
writeFileSync(join(output, 'assets', 'site.css'), readFileSync(join(frontend, 'site.css')), { flag: 'wx' });
for (const [name, data] of assets) writeFileSync(join(output, 'assets', 'attachments', name), data, { flag: 'wx' });
for (const [file, content] of html) writeFileSync(join(output, file), content, { flag: 'wx' });
function emitNotices(studioMeta){
 const {text,summary}=bundleNotices(frontend,[bundle.metafile,studioMeta])
 writeFileSync(join(output,noticeName),text,{flag:'wx'})
 return summary
}
if(publicPlan){
 const index=publicIndex(documents)
 const catalog='export default '+JSON.stringify(index)
 writeFileSync(join(output,'assets/documents.js'),catalog,{flag:'wx'})
 const expected=new Map([['assets/documents.js',digest(catalog)]])
 for(const [name,body] of html)expected.set(name,digest(body))
 for(const [name,body] of assets)expected.set('assets/attachments/'+name,digest(body))
 for(const file of bundle.outputFiles)expected.set(relative(output,file.path).replaceAll('\\','/'),digest(file.contents))
 for(const name of ['theme.css','theme.js','reader.css','site.css'])expected.set('assets/'+name,digest(readFileSync(join(frontend,name))))
 const notices=emitNotices()
 expected.set(noticeName,notices.sha256)
 const proof=staging.finish(expected)
 console.log(JSON.stringify({profile:'public',verified:true,documents:documents.length,assets:assets.size,omissions:warnings.size,notices,...proof}))
}else{
emitAliases(output,routes,documents)
if(warnings.size)model.content.referenceWarnings=[...warnings]
for (const warning of warnings) console.warn('Rujukan: ' + warning);
const info=await review({source,output,documents,frontend,canvas:model.content.hasUI&&(!!values.model||projectInput.hasCanvas),projectTitle:model.title,projectId:model.id,content:model.content});
const byUrl = new Map(documents.map(page => [page.url, page]));
for (const doc of info.docs) {
  if (doc.key === 'product'){
   const page=byUrl.get(doc.url)
   doc.sections=documentSections(page)
   doc.dataBlocks=page.tokens.filter(t=>t.type==='fence'&&blockType(t.info)==='data').map((t,i)=>describeBlock(t.content,i+1))
  }
}
model.sharing.supply=supplyCheck(frontend,values.advisories)
if(usageMode==='local'){
 if(process.env.GENORA_HEALTH)model.runtimeHealth=JSON.parse(process.env.GENORA_HEALTH)
 try{
  const {storageSummary}=await import('./local-retention.mjs')
  model.sharing.storage=storageSummary(source)
 }catch{console.warn('Local storage inventory unavailable.')}
}
const studioMeta=await studio(values.model,output,documents,frontend,info,report(source,documents,values.model,usageMode),model,source,{inv,historyPaths:projectInput.historyPaths});
if(reusable)copyFileSync(join(previous,noticeName),join(output,noticeName))
else emitNotices(studioMeta)
inv.verifySource()
if(values.sync){
 const latest=loadProject(source)
 if(inventory(latest,latest.render()).revision!==inv.revision)throw Error('Sumber berubah saat build. Ulangi sinkronisasi.')
 persist(source,inv,model.id)
}
}
console.log('Situs selesai: ' + documents.length + ' halaman, ' + warnings.size + ' rujukan belum terselesaikan. ' + destination);
