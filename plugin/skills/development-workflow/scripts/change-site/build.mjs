import { createHash } from 'node:crypto';
import { linkSync, copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { build } from 'esbuild';
import MarkdownIt from 'markdown-it';

import { report } from './context-lib.mjs';
import { review } from './review.mjs';
import { project as loadProject, blockType } from './project.mjs';
import { studio } from './studio.mjs';
const filenames = [
  ['01-brief.md', 'Ringkasan perubahan'],
  ['02-requirements.md', 'Kebutuhan'],
  ['03-investigation.md', 'Investigasi'],
  ['04-design.md', 'Rancangan solusi'],
  ['05-plan.md', 'Rencana pengerjaan'],
  ['06-validation.md', 'Validasi'],
  ['07-summary.md', 'Ringkasan hasil'],
];

const { values } = parseArgs({ options: {
  model: {type:'string'}, change: {type:'string',multiple:true,default:[]},
  source: { type: 'string' },
  out: { type: 'string' },
  reference: { type: 'string', multiple: true, default: [] },
} });

if (!values.source || !values.out) {
  throw new Error('Gunakan node build.mjs --source <paket> --out <folder-baru> [--reference <dokumen.md>]...');
}

const source = realpathSync(values.source);
const output = resolve(values.out);
const assetTypes = new Set(['.svg', '.png', '.jpg', '.jpeg', '.webp', '.gif', '.avif', '.pdf']);
const assets = new Map();
const warnings = new Set();
const md = new MarkdownIt({ html: false, linkify: true });
const escape = md.utils.escapeHtml;

function within(root, file) {
  const path = relative(root, file);
  return path !== '..' && !path.startsWith('..' + (process.platform === 'win32' ? '\\' : '/')) && !isAbsolute(path);
}

function canonicalOutput(path) {
  if (existsSync(path)) return realpathSync(path);
  return join(canonicalOutput(dirname(path)), basename(path));
}

function slug(text) {
  return text.normalize('NFC').toLowerCase().trim().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s+/g, '-') || 'bagian';
}

function plain(tokens) {
  return (tokens ?? []).map((token) => {
    if (token.children) return plain(token.children);
    if (token.type === 'softbreak' || token.type === 'hardbreak') return ' ';
    return token.content;
  }).join('').trim();
}

// Use the existing Markdown tokens and heading IDs. Keep embedded Studio data out of the preview.
function productSections(page) {
  const parts = [];
  let part = { label: 'Pengantar', blocks: [] };
  let table, row, list;
  for (const [i,t] of page.tokens.entries()) {
    if (t.type === 'heading_open' && !t.level && t.tag === 'h2') {
      if (part.blocks.length || part.id) parts.push(part);
      const id = t.attrGet('id');
      part = { id, label: page.headings.get(id), blocks: [] };
    }
    if (t.type === 'table_open') {
      table = { type: 'table', rows: [] };
      part.blocks.push(table);
    }
    if (t.type === 'tr_open' && table) { row = []; table.rows.push(row); }
    if (t.type === 'tr_close') row = null;
    if (t.type === 'table_close') table = null;
    if (t.type === 'ordered_list_open' || t.type === 'bullet_list_open') {
      list = { type: t.tag, start: Number(t.attrGet('start') || 1), items: [] };
      part.blocks.push(list);
    }
    if (t.type === 'ordered_list_close' || t.type === 'bullet_list_close') list = null;
    if (t.type !== 'inline') continue;
    const text = plain(t.children);
    const previous = page.tokens[i-1];
    if (row) row.push(text);
    else if (previous.type === 'heading_open') {
      if (previous.tag !== 'h1' && previous.tag !== 'h2') part.blocks.push({ type: 'heading', text });
    } else if (list) list.items.push(text);
    else if (text) part.blocks.push({ type: 'text', text });
  }
  if (part.blocks.length || part.id) parts.push(part);
  return parts;
}

const resolvedOutput = canonicalOutput(output);
if (within(source, resolvedOutput) || within(resolvedOutput, source)) {
  throw new Error('Pilih keluaran di luar folder sumber Markdown dan di luar folder induknya.');
}
if (existsSync(output) && readdirSync(output).length) {
  throw new Error('Folder keluaran harus baru atau kosong: ' + output);
}

const numbered = names=>names.split(' ').map((name,i)=>[String(i+1).padStart(2,'0')+'-'+name+'.md']);
function pack(root){
  const has=f=>existsSync(join(root,f));
  if(has('01-proposal.md'))return numbered('proposal plan review');
  if(has('05-flows.md'))return numbered('brief research scope requirements flows architecture access data api ui content validation roadmap operations');
  if(has('01-brief.md'))return filenames;
  const domains='product experience engineering delivery validation operations'.split(' ');
  const result=has('INDEX.md')?[['INDEX.md']]:[];
  for(const name of domains){
    if(has(name+'.md')) result.push([name+'.md']);
    else if(has(name+'/README.md')){
      result.push([name+'/README.md']);
      for(const f of readdirSync(join(root,name),{recursive:true,withFileTypes:true}))
        if(f.isFile() && /\.md$/i.test(f.name) && join(f.parentPath,f.name)!==join(root,name,'README.md'))
          result.push([relative(root,join(f.parentPath,f.name))]);
    }
  }
  if(root===source && basename(root)==='.room'){
    const seen=new Set(result.map(([f])=>resolve(root,f)))
    function collect(dir){
      for(const e of readdirSync(dir,{withFileTypes:true})){
        if(e.isSymbolicLink()||/^(?:\.|node_modules$|credentials$|secrets$)/i.test(e.name))continue
        const f=join(dir,e.name)
        if(e.isDirectory())collect(f)
        else if(e.isFile()&&/\.md$/i.test(e.name)&&!seen.has(f))result.push([relative(root,f)])
      }
    }
    collect(root)
  }
  if(!result.length && root!==source)throw Error('Paket perubahan tidak dikenali');
  return result;
}
if(!values.model && existsSync(join(source,'studio.json')))values.model=join(source,'studio.json');
const candidates = [
  ...[source,...values.change.map(f=>realpathSync(f))].flatMap((root,n)=>
    pack(root).map(([file,label],index)=>({
      root,file:join(root,file),label:n?basename(root)+' / '+(label||basename(file,'.md')):label,
      url:n?'change-'+n+'-'+index+'.html':index===0?'index.html':filenames.some(([f])=>f===file)?file.replace(/\.md$/,'.html'):'doc-'+index+'.html'
    }))),
  ...values.reference.map((file, index) => ({ file, url: 'referensi-' + (index + 1) + '.html' })),
];

const pages = new Map();
for (const entry of candidates) {
  const file = realpathSync(entry.file);
  if (extname(file).toLowerCase() !== '.md' || within(resolvedOutput, file)) {
    throw new Error('Sumber harus berupa Markdown di luar folder keluaran: ' + entry.file);
  }
  if (entry.root && (!within(entry.root, file) || within(entry.root,resolvedOutput) || within(resolvedOutput,entry.root))) {
    throw new Error('Dokumen wajib berada di folder paket: ' + entry.file);
  }
  if (pages.has(file)) continue;
  const body = readFileSync(file, 'utf8').replace(/^\uFEFF?---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/, '');
  const tokens = md.parse(body, {});
  const headings = new Map();
  let title = '';
  for (const [index, token] of tokens.entries()) {
    if (token.type !== 'heading_open') continue;
    const label = plain(tokens[index + 1].children);
    const base = slug(label);
    let id = base;
    for (let suffix = 1; headings.has(id); suffix += 1) id = base + '-' + suffix;
    headings.set(id, label);
    token.attrSet('id', id);
    if (!title && token.tag === 'h1') title = label;
  }
  title ||= basename(entry.file, '.md');
  pages.set(file, { ...entry, file, title, label: entry.label ?? title, body, tokens, headings });
}

function localLink(page, href, kind) {
  if (!href || /^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(href)) return href;
  const parts = /^([^?#]*)(\?[^#]*)?(#.*)?$/.exec(href);
  if (!parts) return null;
  const [, pathname, query = '', hash = ''] = parts;
  const finish = (target) => {
    if (!hash) return query;
    const id = decodeURIComponent(hash.slice(1));
    if (!target.headings.has(id)) {
      const normalized = slug(id);
      if (!target.headings.has(normalized)) throw new Error('Bagian tujuan tidak ditemukan');
      return query + '#' + encodeURIComponent(normalized);
    }
    return query + '#' + encodeURIComponent(id);
  };
  try {
    if (!pathname) return finish(page) || '#';
    if (pathname.startsWith('/') || pathname.includes('\\')) throw new Error('Gunakan tautan relatif');
    const file = realpathSync(resolve(dirname(page.file), decodeURIComponent(pathname)));
    const target = pages.get(file);
    if (target && kind === 'link') return target.url + finish(target);
    if (extname(file).toLowerCase() === '.md') throw new Error('Sertakan dokumen ini dengan --reference');
    if (!(within(source, file) || within(dirname(page.file), file)) || !assetTypes.has(extname(file).toLowerCase())) {
      throw new Error('Lampiran harus berada di folder dokumen dan memakai format gambar atau PDF');
    }
    const bytes = readFileSync(file);
    const name = createHash('sha256').update(bytes).digest('hex').slice(0, 20) + extname(file).toLowerCase();
    assets.set(name, bytes);
    return 'assets/attachments/' + name + query + hash;
  } catch (error) {
    const reason = error.code === 'ENOENT' ? 'Berkas tidak ditemukan' : error.message;
    warnings.add(page.label + ' → ' + href + ' (' + reason + ')');
    return null;
  }
}

const renderLink = md.renderer.rules.link_open ?? ((tokens, i, options, env, renderer) =>
  renderer.renderToken(tokens, i, options));
md.renderer.rules.link_open = (tokens, i, options, env, renderer) => {
  const token = tokens[i];
  const target = localLink(env.page, token.attrGet('href'), 'link');
  if (target === null) {
    token.attrs = token.attrs.filter(([name]) => name !== 'href');
    token.attrSet('class', 'unavailable-reference');
    token.attrSet('title', 'Rujukan belum tersedia di situs ini');
  } else {
    token.attrSet('href', target);
  }
  return renderLink(tokens, i, options, env, renderer);
};
const renderImage = md.renderer.rules.image;
md.renderer.rules.image = (tokens, i, options, env, renderer) => {
  const token = tokens[i];
  const target = localLink(env.page, token.attrGet('src'), 'image');
  if (target === null) return '<span class="unavailable-reference">' + escape(plain(token.children) || 'Gambar belum tersedia') + '</span>';
  token.attrSet('src', target);
  return renderImage(tokens, i, options, env, renderer);
};
const renderFence = md.renderer.rules.fence;
md.renderer.rules.fence = (tokens, i, options, env, renderer) => {
  const token = tokens[i];
  if (token.info.trim().split(/\s+/)[0] !== 'mermaid') return renderFence(tokens, i, options, env, renderer);
  const id = 'diagram-' + (++env.diagrams);
  return '<figure class="diagram" id="' + id + '" aria-label="Diagram ' + env.diagrams + '">' +
    '<div class="diagram-tools" role="group" aria-label="Kontrol diagram" hidden>' +
    '<button type="button" data-action="out" aria-label="Perkecil">−</button>' +
    '<button type="button" data-action="in" aria-label="Perbesar">+</button>' +
    '<button type="button" data-action="left" aria-label="Geser ke kiri">←</button>' +
    '<button type="button" data-action="right" aria-label="Geser ke kanan">→</button>' +
    '<button type="button" data-action="fit">Sesuaikan ukuran</button>' +
    '<button type="button" data-action="full">Layar penuh</button></div>' +
    '<div class="diagram-window" tabindex="0" role="region" aria-label="Area diagram yang dapat digeser">' +
    '<pre class="diagram-source"><code>' + escape(token.content) + '</code></pre></div>' +
    '<p class="diagram-message" role="status" hidden></p></figure>\n';
};
md.renderer.rules.table_open = () => '<div class="table-scroll" tabindex="0" role="region" aria-label="Tabel yang dapat digeser"><table>\n';
md.renderer.rules.table_close = () => '</table></div>\n';

const renderWithMermaid=md.renderer.rules.fence
md.renderer.rules.fence=(tokens,i,...args)=>{
 const label={canvas:'Definisi layar dan alur',data:'Data Studio',baseline:'Acuan validasi'}[blockType(tokens[i].info)]
 const code=renderWithMermaid(tokens,i,...args)
 return typeof label==='string'?'<details class="spec"><summary>'+label+'</summary>'+code+'</details>':code
}
const documents = [...pages.values()];
const projectInput=loadProject(source,values.model,documents)
const model=projectInput.render()
const project = model.title||documents[0]?.title||basename(source);
const searchIndex = documents.map(({ label, title, url, body }) => ({ label, title, url, body }));
const safeJson = JSON.stringify(searchIndex).replace(/</g, '\\u003c');

function pageHtml(page) {
  const i=documents.indexOf(page)
  const step=(d,label)=>d?'<a href="'+d.url+'"><small>'+label+'</small><strong>'+escape(d.label)+'</strong></a>':'<span></span>'
  const pager='<nav class="pager" aria-label="Pindah dokumen">'+step(documents[i-1],'← Sebelumnya')+step(documents[i+1],'Berikutnya →')+'</nav>'
  const env = { page, diagrams: 0 };
  const content = md.renderer.render(page.tokens, md.options, env);
  const navigation = documents.map(({ url, label }) =>
    '<li><a href="' + url + '"' + (url === page.url ? ' aria-current="page"' : '') + '>' + escape(label) + '</a></li>').join('\n');
  const sections = [...page.headings].slice(1).map(([id, label]) =>
    '<li><a href="#' + encodeURIComponent(id) + '">' + escape(label) + '</a></li>').join('\n');
  return '<!doctype html>\n<html lang="id"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>' + escape(page.label + ' · ' + project) + '</title>' +
    '<link rel="stylesheet" href="assets/site.css"><link rel="stylesheet" href="assets/theme.css"><script src="assets/theme.js"></script><script type="module" src="assets/site.js"></script></head><body>' +
    '<a class="skip" href="#konten">Lewati ke dokumen</a><header class="bar"><b>Genora <span>Studio</span></b><strong>' + escape(project) + '</strong><gw-nav active="Dokumen"></gw-nav></header><div class="layout">' +
    '<aside class="sidebar"><a class="site-title" href="studio.html?view=Dokumen">Semua dokumen →</a>' +
    '<section class="search" hidden><label for="search">Cari dokumen</label><input id="search" type="search" autocomplete="off">' +
    '<p class="search-status" aria-live="polite"></p><ul id="results"></ul></section>' +
    '<nav aria-label="Dokumen proyek"><ol>' + navigation + '</ol></nav></aside>' +
    '<main id="konten" class="document" tabindex="-1"><div class="reading"><span>Dokumen ' + (i+1) + ' / ' + documents.length + '</span><a href="index.html">Indeks dokumen</a></div><article>' + content + '</article>'+pager+'</main>' +
    (sections ? '<nav class="sections" aria-label="Bagian halaman"><h2>Di halaman ini</h2><ul>' + sections + '</ul></nav>' : '') +
    '</div><script type="application/json" id="search-index">' + safeJson + '</script></body></html>\n';
}

if(process.env.GW_LIVE==='1')writeFileSync(join(output,'live-map.json'),JSON.stringify(Object.fromEntries(documents.map(d=>[d.url,createHash('sha256').update(d.file).digest('hex')]))))
const html = documents.map((page) => [page.url, pageHtml(page)]);
const frontend = dirname(fileURLToPath(import.meta.url));
// Bundles depend only on the installed plugin. Never reuse project assets.
const previous=process.env.GW_LIVE==='1'&&process.env.GW_PREVIOUS
const reusable=previous&&existsSync(join(previous,'assets/site.js'))
if(reusable){
  mkdirSync(join(output,'assets'),{recursive:true})
  for(const entry of readdirSync(join(previous,'assets'),{withFileTypes:true})){
    if(!entry.isFile()||!/[.](js|css)$/.test(entry.name)||['site.css','theme.css','theme.js'].includes(entry.name))continue
    const from=join(previous,'assets',entry.name),to=join(output,'assets',entry.name)
    try{linkSync(from,to)}catch{copyFileSync(from,to)}
  }
}
const bundle = documents.length && !reusable ? await build({
  entryPoints: [join(frontend, 'site.js')], bundle: true, splitting: true, format: 'esm',
  minify: true, outdir: join(output, 'assets'), write: false,
}) : {outputFiles:[]};

mkdirSync(join(output, 'assets', 'attachments'), { recursive: true });
for (const file of bundle.outputFiles) {
  mkdirSync(dirname(file.path), { recursive: true });
  writeFileSync(file.path, file.contents, { flag: 'wx' });
}
for(const f of ['theme.css','theme.js'])copyFileSync(join(frontend,f),join(output,'assets',f))
writeFileSync(join(output, 'assets', 'site.css'), readFileSync(join(frontend, 'site.css')), { flag: 'wx' });
for (const [name, data] of assets) writeFileSync(join(output, 'assets', 'attachments', name), data, { flag: 'wx' });
for (const [file, content] of html) writeFileSync(join(output, file), content, { flag: 'wx' });
for (const warning of warnings) console.warn('Rujukan: ' + warning);
const info=await review({source,output,documents,frontend,canvas:!!values.model||projectInput.hasCanvas,projectTitle:model.title});
const byUrl = new Map(documents.map(page => [page.url, page]));
for (const doc of info.docs) {
  if (doc.key === 'product') doc.sections = productSections(byUrl.get(doc.url));
}
await studio(values.model,output,documents,frontend,info,report(source,documents,values.model),model,source);
console.log('Situs selesai: ' + documents.length + ' halaman, ' + warnings.size + ' rujukan belum terselesaikan. ' + output);
