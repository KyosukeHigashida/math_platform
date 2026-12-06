import { categories, entities, setFormula } from "./model.js";
export async function mount(root, { math = window.SiteMath } = {}) {
  await math.ready;
  const events = new AbortController();
  let disposed = false;
  let queue = Promise.resolve();
  root.classList.add("school-example");
  root.innerHTML = `<h4>同じ学校から、何を取り出す？</h4><p>架空の学校です。前の模式図とは別の例で、生徒六人・教員三人・科目四種・教室五室を扱います。</p>
    <div class="school-controls" role="group" aria-label="注目する対象">${Object.entries(
      categories,
    )
      .map(
        ([key, c]) =>
          `<button type="button" data-category="${key}" aria-pressed="false">${c.title}</button>`,
      )
      .join("")}</div>
    <div class="school-building" aria-label="学校の対象"><div class="school-roof">学校</div>${Object.entries(
      categories,
    )
      .map(
        ([key, c]) =>
          `<div class="school-row" data-category-row="${key}"><strong>${c.title}</strong><div>${entities(
            key,
          )
            .map(
              (id) =>
                `<span class="school-entity" data-entity="${id}"><span class="school-icon" data-kind="${key}" aria-hidden="true"></span><span data-tex="${id}"></span></span>`,
            )
            .join("")}</div></div>`,
      )
      .join("")}</div>
    <p class="school-arrow" aria-hidden="true">↓ 選んだ対象を取り出す</p><div class="school-extracted"><div data-result data-display="true"></div></div><p data-question aria-live="polite"></p><p>集合は対象を定めるものです。それだけで担当や空き時間は決まりません。同じIDが元の対象との対応を示します。</p>`;
  async function update(category) {
    if (disposed) return;
    root.dataset.selection = category;
    root
      .querySelectorAll("[data-category]")
      .forEach((b) =>
        b.setAttribute("aria-pressed", String(b.dataset.category === category)),
      );
    root
      .querySelectorAll("[data-category-row]")
      .forEach((row) =>
        row.classList.toggle("selected", row.dataset.categoryRow === category),
      );
    root.querySelector("[data-question]").textContent =
      categories[category].question;
    await math.setTex(
      root.querySelector("[data-result]"),
      setFormula(category),
    );
  }
  await math.render(root);
  await update("students");
  root.addEventListener(
    "click",
    (e) => {
      const button = e.target.closest("[data-category]");
      if (button && root.contains(button))
        queue = queue
          .then(() => update(button.dataset.category))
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
