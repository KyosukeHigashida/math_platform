import {
  initial,
  key,
  permutations,
  reachable,
  legalMoves,
  move,
} from "./model.js";
export async function mount(root, { math = window.SiteMath } = {}) {
  await math.ready;
  let state = [...initial],
    disposed = false,
    queue = Promise.resolve();
  const events = new AbortController(),
    all = permutations(),
    reach = reachable();
  root.classList.add("slide-puzzle-example");
  const cells = (s) =>
    s
      .map(
        (v) =>
          `<span class="puzzle-cell">${v ? `<span data-tex="${v}"></span>` : '<span aria-label="空白"></span>'}</span>`,
      )
      .join("");
  root.innerHTML = `<h4>盤面全体が、一つの元</h4><p>空白の隣のピースを押して動かします。リセットすると左上から「一、二、空白、三」の初期配置に戻ります。</p><div class="puzzle-play" aria-label="操作する盤面">${initial.map((_, i) => `<button type="button" data-cell="${i}"></button>`).join("")}</div><button type="button" data-reset>初期配置に戻す</button><p data-status aria-live="polite"></p><p><span data-tex="|\\Omega|=24"></span>：全配置。実線の枠が現在の元、点線の淡い盤面は初期配置から到達できません。</p><div class="puzzle-all">${all.map((s) => `<div class="puzzle-mini ${reach.has(key(s)) ? "" : "unreachable"}" data-state="${key(s)}" aria-label="${s.map((v) => v || "空白").join("、")}：${reach.has(key(s)) ? "到達可能" : "到達不能"}">${cells(s)}</div>`).join("")}</div><p><span data-tex="|R|=12"></span>：到達可能な配置。薄い盤面も全配置の集合には含まれます。ピース一枚ではなく、小さな盤面一つが元です。</p>`;
  async function update() {
    if (disposed) return;
    root.dataset.state = key(state);
    const legal = legalMoves(state);
    for (const b of root.querySelectorAll("[data-cell]")) {
      const i = Number(b.dataset.cell);
      b.disabled = !legal.includes(i);
      b.setAttribute("aria-label", state[i] ? `ピース ${state[i]}` : "空白");
      if (state[i]) await math.setTex(b, String(state[i]));
      else {
        b.replaceChildren();
        delete b.dataset.tex;
        delete b.dataset.renderedTex;
        delete b.dataset.mathState;
      }
      if (disposed) return;
    }
    root.querySelectorAll("[data-state]").forEach((el) => {
      const current = el.dataset.state === key(state);
      el.classList.toggle("current", current);
      if (current) el.setAttribute("aria-current", "true");
      else el.removeAttribute("aria-current");
    });
    root.querySelector("[data-status]").textContent =
      key(state) === key(initial)
        ? "現在は初期配置です。"
        : "現在の配置を一覧で囲んでいます。初期配置から合法な操作で到達しました。";
  }
  await math.render(root);
  await update();
  root.addEventListener(
    "click",
    (e) => {
      const b = e.target.closest("button");
      if (!b || !root.contains(b)) return;
      const index = b.dataset.cell;
      queue = queue
        .then(async () => {
          if (disposed) return;
          state =
            index === undefined ? [...initial] : move(state, Number(index));
          await update();
        })
        .catch(() => {
          root.dataset.ready = "error";
        });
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
