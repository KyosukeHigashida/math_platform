export function mountFibers(root) {
  const fibers = { a: [1, 3, 5], b: [2, 4], c: [6], d: [] };
  const buttons = root.querySelectorAll('[data-choice]');
  const pointsAndPaths = root.querySelectorAll('[data-target]');
  const counts = ['零', '一', '二', '三'];
  let updates = Promise.resolve();

  async function selectFiber(target) {
    const points = fibers[target];
    buttons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.choice === target)));
    pointsAndPaths.forEach(element => element.classList.toggle('active', element.dataset.target === target));
    const result = points.length ? `\\{${points.join(',')}\\}` : '\\varnothing';
    await SiteMath.setTex(root.querySelector('#fiber-formula'), `f^{-1}(\\{${target}\\}) = ${result}`);
    const description = root.querySelector('#fiber-description');
    const label = document.createElement('span');
    label.dataset.tex = target;
    description.replaceChildren(
      ...(points.length ? [`${counts[points.length]}つの点が、${points.length > 1 ? '同じ ' : ''}`, label, ' に写ります。']
        : [label, ' に写る点はありません。ファイバーは空集合です。'])
    );
    await SiteMath.render(description);
    // Nonvisual description for assistive technology; visible labels always use LaTeX.
    root.querySelector('#diagram-description').textContent =
      `1、3、5はaへ、2、4はbへ、6はcへ写ります。dへ写る点はありません。現在${target}のファイバー${points.length ? `（${points.join('、')}）` : '（空集合）'}を強調しています。`;
  }

  return SiteMath.ready.then(() => {
    buttons.forEach(button => button.addEventListener('click', () => {
      updates = updates.then(() => selectFiber(button.dataset.choice)).catch(() => {
        root.querySelector('#controls').hidden = true;
      });
    }));
    root.querySelector('#controls').hidden = false;
  }).catch(() => { /* The shared renderer displays and records the error. */ });
}
