const search = document.querySelector('.search');
const input = document.querySelector('#search');
const results = document.querySelector('#results');
const status = document.querySelector('.search-status');

const normalize = (text) => text.normalize('NFKD').toLowerCase().replace(/\p{M}/gu, '');
const documents = JSON.parse(document.querySelector('#search-index').textContent)
  .map((doc) => ({ ...doc, searchText: normalize([doc.label, doc.title, doc.body].join(' ')) }));

search.hidden = false;
input.addEventListener('input', () => {
  results.replaceChildren();
  const terms = normalize(input.value).trim().split(/\s+/).filter(Boolean);
  if (!terms.length) {
    status.textContent = '';
    return;
  }
  const matches = documents.filter(({ searchText }) => terms.every((term) => searchText.includes(term)));
  status.textContent = matches.length ? matches.length + ' dokumen ditemukan' : 'Tidak ada dokumen yang cocok.';
  for (const { url, label, title } of matches) {
    const item = document.createElement('li');
    const link = document.createElement('a');
    link.href = url;
    link.textContent = title === label ? label : label + ' · ' + title;
    item.append(link);
    results.append(item);
  }
});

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
        message.textContent = 'Layar penuh tidak tersedia di browser ini.';
        message.hidden = false;
      }
    },
  };
  fullscreenButton.disabled = !document.fullscreenEnabled;
  figure.addEventListener('fullscreenchange', () => {
    fullscreenButton.textContent = document.fullscreenElement === figure ? 'Keluar layar penuh' : 'Layar penuh';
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

const figures = [...document.querySelectorAll('.diagram')];
async function renderDiagrams() {
  const { default: mermaid } = await import('mermaid');
  await document.fonts.ready;
  mermaid.initialize({
    startOnLoad: false, securityLevel: 'strict', suppressErrorRendering: true, htmlLabels: false,
    fontFamily: 'Arial, sans-serif', theme: 'neutral', flowchart: { useMaxWidth: false },
  });
  for (const figure of figures) {
    const source = figure.querySelector('.diagram-source');
    try {
      const output = await mermaid.render('svg-' + figure.id, source.textContent);
      const body = new DOMParser().parseFromString(output.svg, 'image/svg+xml');
      const svg = document.importNode(body.documentElement, true);
      if (svg.localName !== 'svg' || !svg.viewBox.baseVal.width) throw new Error('Ukuran diagram tidak ditemukan');
      svg.setAttribute('aria-label', figure.getAttribute('aria-label'));
      source.replaceWith(svg);
      enableControls(figure, svg);
      figure.dataset.rendered = 'true';
    } catch (error) {
      showDiagramError(figure, 'Diagram gagal dirender. Sumber tersedia di bawah.');
      console.error(figure.id, error);
    }
  }
}

function showDiagramError(figure, text) {
  const message = figure.querySelector('.diagram-message');
  message.textContent = text;
  message.hidden = false;
  figure.dataset.rendered = 'false';
}

if (figures.length) renderDiagrams().catch((error) => {
  for (const figure of figures) showDiagramError(figure, 'Aset Mermaid gagal dimuat.');
  console.error(error);
});
