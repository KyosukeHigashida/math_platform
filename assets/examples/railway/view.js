import { stations, edges, setFormula } from "./model.js";
// Drawing locations are not part of the station model.
const positions = {
  A: [50, 150],
  B: [130, 150],
  C: [240, 150],
  D: [350, 150],
  E: [450, 150],
  F: [240, 65],
  G: [240, 235],
};
export async function mount(root, { math = window.SiteMath } = {}) {
  await math.ready;
  const events = new AbortController();
  let disposed = false,
    queue = Promise.resolve();
  root.classList.add("railway-example");
  root.innerHTML = `<h4>鉄道から駅を取り出す</h4><p>自作の架空鉄道です。前の四駅の記号例とは別に、七駅を使います。薄い輪郭は元の場所を示します。</p><div class="railway-controls" role="group" aria-label="表現段階">${["現実の鉄道", "路線図", "駅だけ", "集合の記法"].map((t, i) => `<button type="button" data-stage="${i}" aria-pressed="false">${t}</button>`).join("")}</div><svg viewBox="0 0 510 290" role="img" aria-label="七駅の鉄道から駅集合へ"><g class="railway-town" fill="#e0e7de" stroke="#a7b5ac"><path d="M20 100V50H80V100Z M340 95V30H405V95Z M70 255V200H145V255Z"/><path d="M35 50L50 30L70 50 M350 30L370 10L395 30" fill="none"/><rect x="300" y="195" width="38" height="18" rx="3"/></g><g class="railway-tracks" stroke="#638271" stroke-width="5">${edges.map((e) => `<line x1="${positions[e[0]][0]}" y1="${positions[e[0]][1]}" x2="${positions[e[1]][0]}" y2="${positions[e[1]][1]}"/>`).join("")}</g>${stations.map((id) => `<g data-station="${id}" transform="translate(${positions[id].join(" ")})"><rect class="railway-building" x="-17" y="-25" width="34" height="25" fill="#f0f2e9" stroke="#819889"/><circle r="7" fill="#32624f"/><g class="math-label" data-tex="${id}" data-x="10" data-y="20" data-size="20"></g></g>`).join("")}</svg><div data-set data-display="true"></div><p data-status aria-live="polite"></p>`;
  const captions = [
    "駅舎・街・線路のある鉄道から始めます。",
    "街や駅舎を薄くし、駅と接続関係に注目します。",
    "線路も薄くしました。駅だけでは、どの駅がつながるか決まりません。",
    "駅を元として列挙しました。この式には接続関係は含まれません。",
  ];
  async function update(stage) {
    if (disposed) return;
    root.dataset.stage = String(stage);
    root
      .querySelectorAll("[data-stage]")
      .forEach((b) =>
        b.setAttribute(
          "aria-pressed",
          String(Number(b.dataset.stage) === stage),
        ),
      );
    root.querySelector("[data-set]").hidden = stage !== 3;
    root.querySelector("[data-status]").textContent = captions[stage];
  }
  await math.setTex(root.querySelector("[data-set]"), setFormula());
  await math.render(root);
  await update(0);
  root.addEventListener(
    "click",
    (e) => {
      const b = e.target.closest("button[data-stage]");
      if (b && root.contains(b))
        queue = queue.then(() => update(Number(b.dataset.stage)));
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
