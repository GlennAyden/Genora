// Project metadata is optional. Do not infer the language of prose from UI labels.
export const frontMatter=text=>text.match(/^\uFEFF?---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/)?.[0]||''
export function contentLanguage(front='',fallback){
 const value=front.match(/^(?:lang|language):[ \t]*["']?([A-Za-z]{2,3}(?:-[A-Za-z0-9]{1,8})*)["']?[ \t]*(?:#.*)?\r?$/mi)?.[1]
 if(value){
  try{return Intl.getCanonicalLocales(value)[0]}catch{}
 }
 return fallback
}
