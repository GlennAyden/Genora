;(()=>{
 const root=document.documentElement
 const key='genora:theme'
 const media=matchMedia('(prefers-color-scheme: dark)')
 const preferred=()=>media.matches?'dark':'light'
 const icons={
  Overview:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  Dokumen:'M5 3h10l4 4v14H5z M14 3v6h5 M9 13h6 M9 17h4',
  Kanvas:'M2 9h7v6H2z M15 3h7v6h-7z M15 15h7v6h-7z M9 12h3V6h3 M12 12v6h3',
  Review:'M9 3h6v4H9z M9 5H5v16h14V5h-4 M8.5 14l2.5 2.5 5-6',
  dark:'M21 14A9 9 0 0 1 10 3a9.1 9.1 0 1 0 11 11z',
  light:'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M12 2v2 M12 20v2 M2 12h2 M20 12h2 M5 5l1.5 1.5 M17.5 17.5L19 19 M5 19l1.5-1.5 M17.5 6.5L19 5'
 }
 const icon=name=>'<svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[name]+'"/></svg>'
 function sync(){
  let theme
  try{theme=localStorage.getItem(key)??localStorage.getItem('gramework:theme')}catch{}
  set(theme)
 }
 function set(theme){
  root.dataset.theme=['light','dark'].includes(theme)?theme:preferred()
  for(const nav of document.querySelectorAll('gw-nav'))nav.paint?.()
 }
 sync()
 addEventListener('storage',sync)
 addEventListener('pageshow',sync)
 media.addEventListener('change',sync)
 customElements.define('gw-nav',class extends HTMLElement{
  static observedAttributes=['active']
  connectedCallback(){
   this.replaceChildren()
   const links=document.createElement('div')
   links.setAttribute('role','navigation')
   links.setAttribute('aria-label','Studio pages')
   for(const [label,url] of Object.entries({Overview:'studio.html',Dokumen:'studio.html?view=Documents',Kanvas:'studio.html?view=Wireflow',Review:'studio.html?view=Review'})){
    if(label==='Kanvas'&&(this.hasAttribute('no-canvas')||this.dataset.noUi==='yes'))continue
    const a=document.createElement('a')
    a.href=url
    if(label==='Review'&&this.hasAttribute('reader')){
     const from=new URLSearchParams(new URLSearchParams(location.search).get('rv_from')||'')
     const target=new URL(url,location.href)
     for(const [key,value] of from)if(/^(domain|rv_(standard|group|status|q|check)|xp_from|product_from)$/.test(key))target.searchParams.set(key,value)
     if(target.searchParams.size>1){
      target.hash='review-list'
      a.href=target.href
     }
    }
    if(label==='Dokumen'&&this.hasAttribute('reader')){
     a.title='Open all documents without filters'
     a.setAttribute('aria-description',a.title)
    }
    a.dataset.tab=label
    a.innerHTML=icon(label)+({Dokumen:'Documents',Kanvas:'Canvas',Review:this.hasAttribute('reader')?'Project review':'Review'}[label]||label)
    links.append(a)
   }
   const button=document.createElement('button')
   button.type='button'
   button.onclick=()=>{
    const next=root.dataset.theme==='light'?'dark':'light'
    try{localStorage.setItem(key,next)}catch{}
    set(next)
   }
   if(!this.hasAttribute('theme-only'))this.append(links)
   this.append(button)
   this.paint()
   this.attributeChangedCallback()
  }
  attributeChangedCallback(){
   for(const a of this.querySelectorAll('a')){
    if(a.dataset.tab===this.getAttribute('active'))a.setAttribute('aria-current','page')
    else a.removeAttribute('aria-current')
   }
  }
  paint(){
   const b=this.querySelector('button')
   if(!b)return
   const dark=root.dataset.theme==='dark'
   b.title='Switch to '+(dark?'light':'dark')+' mode'
   b.setAttribute('aria-label',b.title)
   b.innerHTML=icon(dark?'light':'dark')
  }
 })
})()
