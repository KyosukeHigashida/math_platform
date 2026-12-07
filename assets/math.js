/* Shared LaTeX → MathJax SVG renderer. See AGENTS.md. */
(() => {
  'use strict';
  const engineURL = new URL('vendor/mathjax-3.2.2/tex-svg.js', document.currentScript.src);
  const errors = [];
  let queue = Promise.resolve();
  function report(error, element) {
    const detail = { message: error.message, tex: element?.dataset.tex ?? null };
    errors.push(detail);
    document.documentElement.dataset.mathStatus = 'error';
    if (element) {
      element.dataset.mathState = 'error';
      element.replaceChildren();
    }
    let notice = document.getElementById('math-error');
    if (!notice) {
      notice = document.createElement('p');
      notice.id = 'math-error';
      notice.setAttribute('role', 'alert');
      document.body.prepend(notice);
    }
    notice.textContent = '数式を表示できませんでした。ページを再読み込みしてください。';
    console.error('[SiteMath]', detail);
    window.dispatchEvent(new CustomEvent('math-render-error', { detail }));
  }
  window.MathJax = {
    startup: { typeset: false },
    // No per-page font, macro, or auto-loaded package overrides.
    tex: { packages: ['base', 'ams', 'newcommand', 'configmacros'], macros: {} },
    svg: { fontCache: 'none' },
    options: { enableMenu: false }
  };
  const engineReady = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = engineURL.href;
    script.onload = () => window.MathJax.startup.promise.then(resolve, reject);
    script.onerror = () => reject(new Error('MathJax failed to load'));
    document.head.append(script);
  });
  async function renderElement(element, draft) {
    const tex = element.dataset.tex;
    if (element.dataset.renderedTex === tex && element.dataset.mathState === 'ready') return;
    try {
      const output = await MathJax.tex2svgPromise(tex, { display: element.dataset.display === 'true' });
      if (output.querySelector('[data-mml-node="merror"]')) throw new Error(`Invalid LaTeX: ${tex}`);
      if (element.namespaceURI === 'http://www.w3.org/2000/svg') {
        const svg = output.querySelector('svg');
        const [, top, width, height] = svg.getAttribute('viewBox').split(/\s+/).map(Number);
        const scale = Number(element.dataset.size || 20) / 1000;
        svg.setAttribute('width', width * scale);
        svg.setAttribute('height', height * scale);
        svg.setAttribute('x', element.dataset.x || 0);
        svg.setAttribute('y', Number(element.dataset.y || 0) + top * scale);
        svg.style.verticalAlign = '';
        element.replaceChildren(svg);
      } else {
        element.replaceChildren(output);
      }
      element.dataset.renderedTex = tex;
      element.dataset.mathState = 'ready';
    } catch (error) {
      if (!draft) report(error, element);
      throw error;
    }
  }
  function render(root = document, { draft = false } = {}) {
    const task = queue.then(async () => {
      await engineReady;
      const elements = [...root.querySelectorAll('[data-tex]')];
      if (root.matches?.('[data-tex]')) elements.unshift(root);
      for (const element of elements) await renderElement(element, draft);
      // Install MathJax output/accessibility styles after programmatic conversion.
      MathJax.startup.document.updateDocument();
    });
    queue = task.catch(() => {}); // One invalid expression must not poison later work.
    return task;
  }
  function setTex(element, tex) {
    element.dataset.tex = tex;
    return render(element);
  }
  document.documentElement.dataset.mathStatus = 'loading';
  const ready = engineReady.then(() => render()).then(() => {
    document.documentElement.dataset.mathStatus = 'ready';
  });
  ready.catch(error => { if (!errors.length) report(error); });
  window.SiteMath = { ready, render, setTex, errors };
})();
