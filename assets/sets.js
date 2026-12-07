export function mountSetArrangement(root) {
  // These are diagram positions, not values of the set's elements.
  const layouts = [
    [[100, 90], [220, 90], [340, 90]],
    [[260, 52], [115, 98], [290, 130]]
  ];
  return SiteMath.ready.then(() => {
    const button = root.querySelector('#rearrange-set');
    const members = [...root.querySelectorAll('.set-member')];
    let layout = 0;
    button.addEventListener('click', () => {
      layout = 1 - layout;
      members.forEach((member, index) => {
        const [x, y] = layouts[layout][index];
        member.setAttribute('transform', `translate(${x} ${y})`);
      });
      root.querySelector('#arrangement-status').textContent = layout
        ? '並べ方を変えました。同じ三つの元なので、同じ集合です。'
        : '元の並べ方に戻しました。集合の元は変わりません。';
    });
    button.hidden = false;
  }).catch(() => { /* SiteMath reports the failure; keep the control hidden. */ });
}
