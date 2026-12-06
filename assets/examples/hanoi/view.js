import { states, key, edges } from "./model.js";
// Recursive drawing coordinates; the model supplies every actual edge.
const corners = [
  [250, 20],
  [30, 310],
  [470, 310],
];
export function position(state) {
  if (state.length === 1) return corners[state[0]];
  const peg = state.at(-1),
    others = [0, 1, 2].filter((p) => p !== peg);
  // Reflect each smaller triangle and leave space for the legal bridge edges.
  const smaller = state
    .slice(0, -1)
    .map((p) => (p === peg ? p : others[1 - others.indexOf(p)]));
  return position(smaller).map((v, i) => 0.45 * v + 0.55 * corners[peg][i]);
}
export async function mount(root, { math = window.SiteMath } = {}) {
  await math.ready;
  const events = new AbortController();
  let n = 2,
    current = [0, 0],
    disposed = false,
    queue = Promise.resolve();
  root.classList.add("hanoi-example");
  root.innerHTML = `<h4>ハノイの塔：配置を結ぶと見える構造</h4><div class="hanoi-count" role="group" aria-label="円盤の枚数">${[1, 2, 3].map((i) => `<button type="button" data-disks="${i}" aria-label="円盤${i}枚"><span data-tex="${i}"></span>枚</button>`).join("")}</div><p>点を選ぶと、その配置を下に表示します。これは配置の観察で、円盤の移動操作ではありません。線一本が一回の合法な移動です。</p><svg class="hanoi-graph" viewBox="0 0 500 340" aria-label="合法な移動から生成した配置のグラフ"></svg><div data-summary data-display="true"></div><svg class="hanoi-board" viewBox="0 0 500 150" role="img" aria-label="選択した配置のハノイの塔"></svg><div data-state-formula data-display="true"></div><p>配列は小さい円盤から順に、置かれた棒の番号を示します。各棒では小さい円盤が上です。両端の全積み配置を結ぶ最短手数は <span data-tex="2^n-1"></span> です。</p><p data-status aria-live="polite"></p>`;
  async function choose(s) {
    if (disposed || s.length !== n) return;
    current = [...s];
    root.dataset.state = key(current);
    root.querySelectorAll("[data-node]").forEach((g) => {
      const on = g.dataset.node === key(s);
      g.setAttribute("aria-pressed", String(on));
      g.classList.toggle("selected", on);
    });
    let board =
      '<path d="M10 130H490 M85 20V130 M250 20V130 M415 20V130" stroke="#85958a" stroke-width="4" fill="none"/>';
    for (let p = 0; p < 3; p++) {
      let level = 0;
      for (let disk = n - 1; disk >= 0; disk--)
        if (s[disk] === p) {
          const width = 34 + disk * 26;
          board += `<rect x="${85 + p * 165 - width / 2}" y="${112 - level * 20}" width="${width}" height="17" rx="4" fill="${["#cc7952", "#659280", "#617fb0"][disk]}"/>`;
          level++;
        }
      board += `<g class="math-label" data-tex="${p}" data-x="${78 + p * 165}" data-y="149" data-size="18"></g>`;
    }
    root.querySelector(".hanoi-board").innerHTML = board;
    await math.setTex(
      root.querySelector("[data-state-formula]"),
      `(${s.join(",")})`,
    );
    if (disposed) return;
    await math.render(root.querySelector(".hanoi-board"));
    if (disposed) return;
    root.querySelector("[data-status]").textContent =
      "選択した配置を表示しています。";
  }
  async function update(count) {
    if (disposed) return;
    n = count;
    root.dataset.disks = String(n);
    const all = states(n),
      coords = new Map(all.map((s) => [key(s), position(s)]));
    root
      .querySelectorAll("[data-disks]")
      .forEach((b) =>
        b.setAttribute("aria-pressed", String(Number(b.dataset.disks) === n)),
      );
    root.querySelector(".hanoi-graph").innerHTML =
      `<g stroke="#b2bdb4" stroke-width="2">${edges(n)
        .map(
          ([a, b]) =>
            `<line x1="${coords.get(a)[0]}" y1="${coords.get(a)[1]}" x2="${coords.get(b)[0]}" y2="${coords.get(b)[1]}"/>`,
        )
        .join("")}</g>${all
        .map((s) => {
          const [x, y] = coords.get(key(s));
          return `<g data-node="${key(s)}" role="button" tabindex="0" aria-label="配置 ${s.join(",")}" transform="translate(${x} ${y})"><circle r="14" fill="transparent"/><circle class="hanoi-dot" r="7"/></g>`;
        })
        .join("")}`;
    await math.setTex(
      root.querySelector("[data-summary]"),
      `n=${n},\\quad |H_n|=3^{${n}}=${all.length},\\quad |E_n|=${edges(n).length}`,
    );
    await choose(Array(n).fill(0));
  }
  await math.render(root);
  await update(2);
  function activate(e) {
    if (e.type === "keydown" && !["Enter", " "].includes(e.key)) return;
    const count = e.target.closest("button[data-disks]"),
      node = e.target.closest("[data-node]");
    if (!count && !node) return;
    if (e.type === "keydown" && count) return;
    if (e.type === "keydown") e.preventDefault();
    queue = queue
      .then(() =>
        count
          ? update(Number(count.dataset.disks))
          : choose([...node.dataset.node].map(Number)),
      )
      .catch(() => {
        root.dataset.ready = "error";
      });
  }
  root.addEventListener("click", activate, { signal: events.signal });
  root.addEventListener("keydown", activate, { signal: events.signal });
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
