import { colors, groups } from "./model.js";
export async function mount(root, { math = window.SiteMath } = {}) {
  await math.ready;
  const events = new AbortController();
  let disposed = false,
    queue = Promise.resolve();
  root.classList.add("color-classes-example");
  root.innerHTML = `<h4>観測の違いで、区別されるグループが変わる</h4><div class="color-controls" role="group" aria-label="観測装置"><button type="button" data-mode="precise">精密に識別</button><button type="button" data-mode="coarse">三段階の仮想装置</button></div><p>上が元の色、下が区別されるグループです。線をたどると元の色を確認できます。元の色は消えません。</p><svg viewBox="0 0 600 250" role="img" aria-label="色から観測グループへの対応"><g data-lines></g>${colors.map((c, i) => `<g transform="translate(${60 + i * 120} 45)"><circle r="19" fill="${c.color}" stroke="#66766d"/><g class="math-label" data-tex="${c.id}" data-x="-6" data-y="-26" data-size="20"></g></g>`).join("")}<g data-groups></g></svg><div data-result data-display="true"></div><p>仮想装置のルール：<span data-tex="a,b"></span> は中、<span data-tex="c,d"></span> は明、<span data-tex="e"></span> は暗。色に割り当てた固定の分類で、実際の測光や色覚を再現するものではありません。</p><p data-status aria-live="polite"></p>`;
  async function update(precise) {
    if (disposed) return;
    root.dataset.mode = precise ? "precise" : "coarse";
    const gs = groups(precise);
    root
      .querySelectorAll("[data-mode]")
      .forEach((b) =>
        b.setAttribute(
          "aria-pressed",
          String(b.dataset.mode === root.dataset.mode),
        ),
      );
    const centers = gs.map((_, i) => (600 * (i + 0.5)) / gs.length);
    root.querySelector("[data-lines]").innerHTML = colors
      .map((c, i) => {
        const j = gs.findIndex((g) => g.ids.includes(c.id));
        return `<line data-source="${c.id}" x1="${60 + i * 120}" y1="66" x2="${centers[j]}" y2="166" stroke="#9ba99f"/>`;
      })
      .join("");
    root.querySelector("[data-groups]").innerHTML = gs
      .map(
        (g, i) =>
          `<g data-group="${g.ids.join("")}"><rect x="${centers[i] - 50}" y="166" width="100" height="66" rx="12" fill="#f6f8f5" stroke="#32624f"/><g class="math-label" data-tex="\\{${g.ids.join(",")}\\}" data-x="${centers[i] - 30}" data-y="204" data-size="20"></g></g>`,
      )
      .join("");
    await math.render(root.querySelector("[data-groups]"));
    if (disposed) return;
    await math.setTex(
      root.querySelector("[data-result]"),
      `\\{${gs.map((g) => `\\{${g.ids.join(",")}\\}`).join(",")}\\}`,
    );
    if (disposed) return;
    root.querySelector("[data-status]").textContent = precise
      ? "五つの一元集合を区別しています。新しい集合の元は、枠で囲んだグループです。"
      : "三つのグループを区別しています。個々の色ではなく、各グループが新しい元です。";
  }
  await math.render(root);
  await update(true);
  root.addEventListener(
    "click",
    (e) => {
      const b = e.target.closest("button[data-mode]");
      if (b && root.contains(b))
        queue = queue
          .then(() => update(b.dataset.mode === "precise"))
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
