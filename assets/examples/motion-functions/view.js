import { motions, sample } from "./model.js";
export async function mount(root, { math = window.SiteMath } = {}) {
  await math.ready;
  const events = new AbortController();
  let disposed = false,
    queue = Promise.resolve();
  root.classList.add("motion-functions-example");
  const graph = (m) =>
    sample(m)
      .map(([t, x], i) => `${i ? "L" : "M"}${30 + 180 * t} ${150 - 120 * x}`)
      .join(" ");
  root.innerHTML = `<h4>一つの運動全体を、一つの元として見る</h4><p>共通の時間 <span data-tex="t\\in[0,1]"></span> と初期位置 <span data-tex="0"></span> を使います。枠一つが関数一つです。時刻を変えても、この四つの関数からなる集合は変わりません。</p><div class="motion-cards">${motions.map((m) => `<figure data-motion="${m.id}"><figcaption>${m.name}<div data-tex="${m.tex}"></div></figcaption><svg viewBox="0 0 240 190" role="img" aria-label="${m.name}の時間と位置のグラフ"><path d="M30 20V150H220" stroke="#9ba99f" fill="none"/><path d="${graph(m)}" stroke="#32624f" stroke-width="2" fill="none"/><circle data-time-point r="4" fill="#ba542f"/><g class="math-label" data-tex="t" data-x="218" data-y="173" data-size="17"></g><g class="math-label" data-tex="x" data-x="8" data-y="22" data-size="17"></g><g class="math-label" data-tex="0" data-x="13" data-y="168" data-size="14"></g><g class="math-label" data-tex="1" data-x="205" data-y="168" data-size="14"></g><g class="math-label" data-tex="1" data-x="10" data-y="35" data-size="14"></g></svg></figure>`).join("")}</div><label class="motion-time">時刻を選ぶ<input type="range" min="0" max="1" step="0.05" value="0" aria-label="時刻"></label><div data-time data-display="true"></div><div data-tex="M=\\{f_1,f_2,f_3,f_4\\}" data-display="true"></div><p>橙色の点は選んだ時刻の位置です。集合の元は点ではなく、緑のグラフ全体に対応する関数です。</p>`;
  async function update(t) {
    if (disposed) return;
    root.dataset.time = String(t);
    for (const m of motions) {
      const point = root.querySelector(
        `[data-motion="${m.id}"] [data-time-point]`,
      );
      point.setAttribute("cx", 30 + 180 * t);
      point.setAttribute("cy", 150 - 120 * m.value(t));
    }
    await math.setTex(root.querySelector("[data-time]"), `t=${t.toFixed(2)}`);
  }
  await math.render(root);
  await update(0);
  root.addEventListener(
    "input",
    (e) => {
      if (e.target.matches("input")) {
        const t = Number(e.target.value);
        queue = queue
          .then(() => update(t))
          .catch(() => {
            root.dataset.ready = "error";
          });
      }
    },
    { signal: events.signal },
  );
  root.dataset.ready = "true";
  return {
    destroy() {
      disposed = true;
      events.abort();
      root.replaceChildren();
      delete root.dataset.ready;
    },
  };
}
