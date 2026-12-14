export {statusLabel} from './ui-status.mjs'
export {diagnostic} from './ui-diagnostics.mjs'

// Stable mode keys preserve old bookmarks and existing project data.
// Testing is distinct from the Validation domain.
const routes={
 "Jelajah": "Explore",
 "Relasi": "Relationships",
 "Paspor": "FeaturePassport",
 "Aset": "Assets",
 "Kesehatan": "Health",
 "Memori": "Memory",
 "Simulasi": "Simulation",
 "Teknis": "Technical",
 "Perubahan": "Changes",
 "Dokumen": "Documents",
 "Kanvas": "Wireflow",
 "Ringkasan": "Requirements",
 "Peta layar": "ScreenMap",
 "Prototipe": "Prototype",
 "Desain": "Design",
 "Katalog": "Catalog",
 "Integrasi": "Integration",
 "Tugas": "Tasks",
 "Validasi": "Testing",
 "Usage": "TokenUsage",
 "User flow": "UserFlow"
}
const labels={
 "User flow": "User flow",
 "Paspor": "Feature Passport",
 "Kanvas": "Canvas",
 "Peta layar": "Screen map",
 "Tugas": "Roadmap and tasks",
 "Usage": "Token usage"
}
const modes=new Map(Object.entries(routes).map(([key,url])=>[url,key]))
modes.set('Wireflow','Wireflow')
modes.set('Canvas','Wireflow')
modes.set('Kanvas','Wireflow')
modes.set('Summary','Ringkasan')
export const routeName=mode=>Object.hasOwn(routes,mode)?routes[mode]:mode
export const viewLabel=mode=>Object.hasOwn(labels,mode)?labels[mode]:routeName(mode)
export function readView(url,valid){
 const requested=url.searchParams.get('view')
 const target=modes.get(requested)??requested
 // The former passport landing page is the feature list. Keep all return parameters.
 const key=target==='Paspor'&&!url.searchParams.get('feature')&&valid.includes('Features')?'Features':target
 if(key==='Tugas'&&url.hash==='#releases'&&valid.includes('Releases')){
  url.searchParams.set('view','Releases')
  return {mode:'Releases',canonical:url.pathname+url.search+url.hash}
 }
 const mode=valid.includes(key)?key:'Overview'
 if(requested&&routeName(mode)!==requested&&valid.includes(key)){
  url.searchParams.set('view',routeName(mode))
  return {mode,canonical:url.pathname+url.search+url.hash}
 }
 return {mode}
}
