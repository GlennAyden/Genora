import {accessSync,constants,statSync,readFileSync,realpathSync} from 'node:fs'
import {basename,dirname,extname,join} from 'node:path'
import {createHash} from 'node:crypto'
import {parsePage,resolvePage} from './document-pages.mjs'
import {discover,filenames} from './document-sources.mjs'

const assetTypes = new Set(['.svg', '.png', '.jpg', '.jpeg', '.webp', '.gif', '.avif', '.pdf']);
import {within} from './source-policy.mjs'
export {within}
// Both export and audit select the same files. Only export materializes attachments.
export function selectDocuments(md,source,{change=[],reference=[],base,resolvedOutput,assets,referenceIssues}={}){
 const warnings=new Set()
 const manifests=new Map()
 function pack(root){
  const manifest=root===source&&base?base:discover(root)
  manifests.set(root,manifest)
  if(!manifest.rows.length&&root!==source)throw Error('Paket perubahan tidak dikenali')
  return manifest.rows
 }
 const candidates = [
   ...[source,...change.map(f=>realpathSync(f))].flatMap((root,n)=>
     pack(root).map(({path:file,label,domain,packageRole},index)=>({
       domain,packageRole,
       root,file:join(root,file),label:n?basename(root)+' / '+(label||basename(file,'.md')):label,
       url:n?'change-'+n+'-'+index+'.html':index===0?'index.html':filenames.some(([f])=>f===file)?file.replace(/\.md$/,'.html'):'doc-'+index+'.html'
     }))),
   ...reference.map((file, index) => ({ file, url: 'referensi-' + (index + 1) + '.html' })),
 ];

 const pages = new Map();
 for (const entry of candidates) {
   const file = realpathSync(entry.file);
   if (extname(file).toLowerCase() !== '.md' || resolvedOutput&&within(resolvedOutput, file)) {
     throw new Error('Sumber harus berupa Markdown di luar folder keluaran: ' + entry.file);
   }
   if (entry.root && (!within(entry.root, file) || resolvedOutput&&(within(entry.root,resolvedOutput) || within(resolvedOutput,entry.root)))) {
     throw new Error('Dokumen wajib berada di folder paket: ' + entry.file);
   }
   if (pages.has(file)) continue;
   pages.set(file,parsePage(md,entry,file));
 }

 function localLink(page, href, kind) {
   if (!href || /^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(href)) return href;
   const parts = /^([^?#]*)(\?[^#]*)?(#.*)?$/.exec(href);
   if (!parts) return null;
   const [, pathname, query = '', hash = ''] = parts;
   try {
     const {file,href:resolved}=resolvePage(page,pages,pathname,query,hash,kind)
     if(resolved)return resolved
     if (extname(file).toLowerCase() === '.md') throw new Error('Sertakan dokumen ini dengan --reference');
     if (!(within(source, file) || within(dirname(page.file), file)) || !assetTypes.has(extname(file).toLowerCase())) {
       throw new Error('Lampiran harus berada di folder dokumen dan memakai format gambar atau PDF');
     }
     if(!assets){
       accessSync(file,constants.R_OK)
       if(!statSync(file).isFile())throw Error('Lampiran tidak valid')
       return href
     }
     const bytes = readFileSync(file);
     const name = createHash('sha256').update(bytes).digest('hex').slice(0, 20) + extname(file).toLowerCase();
     assets.set(name, bytes);
     return 'assets/attachments/' + name + query + hash;
   } catch (error) {
     const reason = error.code === 'ENOENT' ? 'Berkas tidak ditemukan' : error.code?'Lampiran tidak dapat dibaca':error.message;
     const message=page.label+' → '+href+' ('+reason+')'
     warnings.add(message)
     referenceIssues?.set(message,{source:page.label,reason,href})
     return null;
   }
 }

 const documents=[...pages.values()]
 documents.manifest=manifests.get(source)
 for(const manifest of manifests.values())for(const message of manifest.warnings)warnings.add(message)
 return {documents,warnings,localLink}
}

export function inspectLinks(documents,localLink){
 for(const page of documents)for(const t of page.tokens)for(const link of t.children||[]){
  const image=link.type==='image'
  if(!image&&link.type!=='link_open')continue
  const field=image?'src':'href'
  const target=localLink(page,link.attrGet(field),image?'image':'link')
  if(target===null)link.attrs=link.attrs.filter(([name])=>name!==field)
  else link.attrSet(field,target)
 }
}
