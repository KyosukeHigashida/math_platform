import {
  room,
  obstacles,
  initial,
  isAllowed,
  forbiddenGeometry,
} from "./model.js";
export async function mount(root, { math = window.SiteMath } = {}) {
  await math.ready;
  const events = new AbortController();
  let state = { ...initial },
    disposed = false,
    queue = Promise.resolve();
  root.classList.add("robot-space-example");
  root.innerHTML = `<h4>ロボットの中心をどこに置ける？</h4><p>赤い帯・角の丸い領域は禁止位置、残った薄緑色が置ける中心位置です。灰色は実物の障害物。ロボットは青い円、中心は黒い点です。</p><svg viewBox="0 0 600 500" role="img" aria-label="部屋とロボットの中心の配置空間"><g transform="translate(0 500) scale(100 -100)"><rect width="6" height="5" fill="#f7dddd"/><rect data-interior fill="#edf5ed"/><g data-forbidden></g>${obstacles.map((o) => `<rect x="${o.x}" y="${o.y}" width="${o.width}" height="${o.height}" fill="#828a86"/>`).join("")}<circle data-robot fill="#527bb144" stroke="#31588c" stroke-width=".03"/><circle data-center r=".045" fill="#202b26"/></g></svg><div class="robot-controls">${[
    ["x", "中心の横位置", 0, room.width],
    ["y", "中心の縦位置", 0, room.height],
    ["r", "半径", 0.1, 0.8],
  ]
    .map(
      ([key, label, min, max]) =>
        `<label>${label}<input type="range" data-coordinate="${key}" min="${min}" max="${max}" step="0.05" value="${initial[key]}" aria-label="${label}"></label>`,
    )
    .join(
      "",
    )}</div><div data-values data-display="true"></div><p data-status role="status"></p><p>壁・障害物への接触は禁止です。半径を広げると禁止領域も広がります。置けることと、出発点から連続して移動できることは別で、この図は経路の到達判定をしません。</p>`;
  async function update(next) {
    if (disposed) return;
    state = next;
    const { x, y, r } = state,
      geo = forbiddenGeometry(r);
    const inner = root.querySelector("[data-interior]");
    for (const [k, v] of Object.entries({
      x: r,
      y: r,
      width: room.width - 2 * r,
      height: room.height - 2 * r,
    }))
      inner.setAttribute(k, v);
    root.querySelector("[data-forbidden]").innerHTML = geo.rounded
      .map(
        (o) =>
          `<rect x="${o.x}" y="${o.y}" width="${o.width}" height="${o.height}" rx="${o.radius}" fill="#f7dddd"/>`,
      )
      .join("");
    for (const selector of ["[data-robot]", "[data-center]"]) {
      const e = root.querySelector(selector);
      e.setAttribute("cx", x);
      e.setAttribute("cy", y);
    }
    root.querySelector("[data-robot]").setAttribute("r", r);
    const allowed = isAllowed(state);
    root.dataset.allowed = String(allowed);
    root.dataset.radius = String(r);
    root.querySelector("[data-status]").textContent = allowed
      ? "置けます：円盤は壁・障害物に触れていません。"
      : "置けません：円盤が壁・障害物に接触、または重なっています。";
    await math.setTex(
      root.querySelector("[data-values]"),
      `p=(${x.toFixed(2)},${y.toFixed(2)}),\\quad r=${r.toFixed(2)},\\quad p ${allowed ? "\\in" : "\\notin"} F_r`,
    );
  }
  await update(state);
  root.addEventListener(
    "input",
    (e) => {
      if (!e.target.matches("[data-coordinate]")) return;
      const next = Object.fromEntries(
        [...root.querySelectorAll("input")].map((el) => [
          el.dataset.coordinate,
          Number(el.value),
        ]),
      );
      queue = queue
        .then(() => update(next))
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
