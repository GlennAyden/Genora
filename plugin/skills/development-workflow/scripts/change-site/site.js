import {addDiagramText} from './diagram-text.mjs'
import {startReader} from './reader.js'
function enableControls(figure, svg) {
  const viewport = figure.querySelector('.diagram-window');
  const tools = figure.querySelector('.diagram-tools');
  const message = figure.querySelector('.diagram-message');
  const { width, height } = svg.viewBox.baseVal;
  const fullscreenButton = tools.querySelector('[data-action="full"]');
  let zoom = 1;
  let fit = false;

  function resize(ratio, preserveCenter = false) {
    const centerX = (viewport.scrollLeft + viewport.clientWidth / 2) / zoom;
    const centerY = (viewport.scrollTop + viewport.clientHeight / 2) / zoom;
    zoom = Math.min(5, Math.max(0.03, ratio));
    svg.style.maxWidth = 'none';
    svg.style.width = width * zoom + 'px';
    svg.style.height = height * zoom + 'px';
    if (preserveCenter) {
      viewport.scrollLeft = centerX * zoom - viewport.clientWidth / 2;
      viewport.scrollTop = centerY * zoom - viewport.clientHeight / 2;
    }
  }

  function fitDiagram() {
    resize(Math.min((viewport.clientWidth - 32) / width, (viewport.clientHeight - 32) / height, 1));
    viewport.scrollLeft = 0;
    viewport.scrollTop = 0;
  }

  tools.hidden = false;
  resize(Math.max(0.8, Math.min(1, (viewport.clientWidth - 32) / width)));
  new ResizeObserver(() => { if (fit) fitDiagram(); }).observe(viewport);

  const actions = {
    out: () => { fit = false; resize(zoom / 1.25, true); },
    in: () => { fit = false; resize(zoom * 1.25, true); },
    left: () => { viewport.scrollLeft -= 160; },
    right: () => { viewport.scrollLeft += 160; },
    fit: () => { fit = true; fitDiagram(); },
    full: async () => {
      try {
        if (document.fullscreenElement === figure) await document.exitFullscreen();
        else await figure.requestFullscreen();
        message.hidden = true;
      } catch {
        message.textContent = 'This browser does not support full screen.';
        message.hidden = false;
      }
    },
  };
  fullscreenButton.disabled = !document.fullscreenEnabled;
  figure.addEventListener('fullscreenchange', () => {
    fullscreenButton.textContent = document.fullscreenElement === figure ? 'Exit full screen' : 'Full screen';
  });
  tools.addEventListener('click', ({ target }) => {
    const action = target.closest('button')?.dataset.action;
    if (action) actions[action]();
  });

  let drag;
  viewport.addEventListener('pointerdown', (event) => {
    if (event.pointerType !== 'mouse' || event.button !== 0 || !event.target.closest('svg')) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, left: viewport.scrollLeft, top: viewport.scrollTop };
    viewport.setPointerCapture(event.pointerId);
    viewport.classList.add('dragging');
  });
  viewport.addEventListener('pointermove', (event) => {
    if (drag?.id !== event.pointerId) return;
    viewport.scrollLeft = drag.left + drag.x - event.clientX;
    viewport.scrollTop = drag.top + drag.y - event.clientY;
  });
  viewport.addEventListener('lostpointercapture', () => {
    drag = undefined;
    viewport.classList.remove('dragging');
  });
}

// An embedded figure reuses this document's own renderer and controls.
const embed = new URLSearchParams(location.search).get('figure');
if (window !== window.top && /^\d+$/.test(embed)) {
  const figure = document.getElementById('diagram-' + embed);
  if (figure?.matches('figure.diagram')) {
    figure.lang=figure.closest('[lang]')?.lang||'en';
    document.body.replaceChildren(figure);
    document.body.className = 'embedded-figure';
  }
}
if(!document.body.classList.contains('embedded-figure'))startReader()
const figures = [...document.querySelectorAll('.diagram')];
async function loadEngine() {
  const { default: mermaid } = await import('mermaid');
  await document.fonts.ready;
  mermaid.initialize({
    startOnLoad: false, securityLevel: 'strict', suppressErrorRendering: true, htmlLabels: false,
    fontFamily: 'Arial, sans-serif', theme: 'neutral', flowchart: { useMaxWidth: false },
  });
  return mermaid
}
async function renderDiagram(figure,mermaid) {
    const source = figure.querySelector('.diagram-source');
    try {
      const output = await mermaid.render('svg-' + figure.id, source.textContent);
      const body = new DOMParser().parseFromString(output.svg, 'image/svg+xml');
      const svg = document.importNode(body.documentElement, true);
      if (svg.localName !== 'svg' || !svg.viewBox.baseVal.width) throw new Error('Ukuran diagram tidak ditemukan');
      await addDiagramText(mermaid,figure,svg,source.textContent,output.diagramType||svg.getAttribute('aria-roledescription')||'');
      source.replaceWith(svg);
      enableControls(figure, svg);
      figure.dataset.rendered = 'true';
    } catch (error) {
      showDiagramError(figure, 'Could not render the diagram. See the source below.');
      console.error(figure.id, error);
    }
}

function showDiagramError(figure, text) {
  const message = figure.querySelector('.diagram-message');
  message.textContent = text;
  message.hidden = false;
  figure.dataset.rendered = 'false';
}

// Serialize Mermaid work because its renderer shares global configuration.
if(figures.length){
 let engine,observer,queue=Promise.resolve()
 const pending=new Set(figures)
 const printPending=()=>pending.forEach(schedule)
 const onFocus=e=>schedule(e.currentTarget)
 function schedule(figure){
  if(!pending.delete(figure))return
  observer?.unobserve(figure)
  figure.removeEventListener('focusin',onFocus)
  if(!pending.size){observer?.disconnect();window.removeEventListener('beforeprint',printPending)}
  queue=queue.then(async()=>{
   engine??=loadEngine()
   await renderDiagram(figure,await engine)
  }).catch(()=>showDiagramError(figure,'Could not load Mermaid assets.'))
 }
 if('IntersectionObserver' in window&&!document.body.classList.contains('embedded-figure')){
  observer=new IntersectionObserver(entries=>{
   for(const entry of entries)if(entry.isIntersecting)schedule(entry.target)
  },{rootMargin:'320px 0px'})
  for(const figure of figures){
   observer.observe(figure)
   figure.addEventListener('focusin',onFocus,{once:true})
  }
  window.addEventListener('beforeprint',printPending,{once:true})
 }else figures.forEach(schedule)
}
