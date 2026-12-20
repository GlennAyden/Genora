import {readFileSync,realpathSync} from 'node:fs'
import {basename,dirname,resolve} from 'node:path'
import {frontMatter} from './content-language.mjs'
function slug(text) {
  return text.normalize('NFC').toLowerCase().trim().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s+/g, '-') || 'bagian';
}

export const isMermaid=token=>token.type==='fence'&&token.info.trim().split(/\s+/)[0]==='mermaid'

export function plain(tokens,separator=' ') {
  return (tokens ?? []).map((token) => {
    if (token.children) return plain(token.children,separator);
    if (token.type === 'softbreak' || token.type === 'hardbreak') return separator;
    return token.content;
  }).join('').trim();
}

// Use the existing Markdown tokens and heading IDs. Keep embedded Studio data out of the preview.
export function documentSections(page, includeDiagrams=false) {
  let diagram=0;
  const parts = [];
  let part = { label: 'Introduction', blocks: [] };
  let table, row, list;
  for (const [i,t] of page.tokens.entries()) {
    if (t.type === 'heading_open' && !t.level && t.tag === 'h2') {
      if (part.blocks.length || part.id) parts.push(part);
      const id = t.attrGet('id');
      part = { id, label: page.headings.get(id), blocks: [] };
    }
    if (includeDiagrams && isMermaid(t)) {
      part.blocks.push({type:'diagram',number:++diagram});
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
    const text = plain(t.children,includeDiagrams?'\n':' ');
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

export function parsePage(md,entry,file){
  const raw = readFileSync(file, 'utf8');
  const front=frontMatter(raw);
  const body=raw.slice(front.length);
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
  return { ...entry, file, title, label: entry.label ?? title, body, front, tokens, headings }
}
export function resolvePage(page,pages,pathname,query,hash,kind){
  const finish = (target) => {
    if (!hash) return query;
    const id = decodeURIComponent(hash.slice(1));
    if (!target.headings.has(id)) {
      const normalized = slug(id);
      if (target.headings.has(normalized)) return query + '#' + encodeURIComponent(normalized);
      // Some Markdown readers replace each space around an em dash separately.
      // Resolve only unique aliases and leave existing public anchors unchanged.
      if (normalized.includes('--')) {
        const hits=[...target.headings].filter(([,title])=>title.normalize('NFC').toLowerCase().trim()
          .replace(/[^\p{L}\p{N}\s_-]/gu,'').replace(/\s/g,'-')===normalized)
        if(hits.length===1)return query+'#'+encodeURIComponent(hits[0][0])
      }
      throw new Error('Bagian tujuan tidak ditemukan');
    }
    return query + '#' + encodeURIComponent(id);
  };
    if (!pathname) return {href:finish(page) || '#'};
    if (pathname.startsWith('/') || pathname.includes('\\')) throw new Error('Gunakan tautan relatif');
    const file = realpathSync(resolve(dirname(page.file), decodeURIComponent(pathname)));
    const target = pages.get(file);
    if (target && kind === 'link') return {href:target.url + finish(target)};
    return {file,query,hash};
}
