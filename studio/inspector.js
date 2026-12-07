import { layoutSpan } from "./model.js";
import { examples } from "./registry.js";
import { el } from "./render.js";

export function renderInspector(b, next, mutate, refresh, pair) {
  const panel = document.getElementById("inspector-properties");
  const selectedLabel = document.getElementById("selected-label");
  panel.replaceChildren();
  for (const id of ["move-up", "move-down", "delete"])
    document.getElementById(id).disabled = !b;
  if (!b) {
    selectedLabel.textContent = "本文のブロックを選択してください";
    return;
  }
  selectedLabel.textContent =
    "選択中: " +
    {
      heading: "見出し",
      paragraph: "段落",
      formula: "数式",
      image: "画像",
      interactive: "図",
      reservation: "制作予約",
    }[b.type];
  if (pair) {
    const label = el("label", "文章と図の配置");
    const select = el("select");
    for (const [value, title] of [
      ["stacked", "上下に並べる"],
      ["left", "図 ｜ 本文（等幅）"],
      ["right", "本文 ｜ 図（等幅）"],
    ]) select.add(new Option(title, value));
    select.value = pair.value;
    select.onchange = () => pair.apply(select.value);
    label.append(select);
    panel.append(label);
  }
  if (b.slot) {
    for (const id of ["move-up", "move-down", "delete"])
      document.getElementById(id).disabled = true;
    panel.append(el("p", "本文と数式は直接編集できます。既存教材の章・図・注記の構造はテンプレートで管理します。"));
    return;
  }
  function field(label, key, type = "text", fallback = "", target = panel) {
    const l = el("label", label),
      input = el(type === "textarea" ? "textarea" : "input");
    if (type !== "textarea") input.type = type;
    input.value = b[key] ?? fallback;
    if (type === "number") {
      input.min = key === "width" ? 1 : 0;
      input.max = key === "width" ? 100 : 1000;
      input.onblur = () => {
        input.value = b[key] ?? fallback;
      };
    }
    input.addEventListener("input", () => {
      if (
        input.composing ||
        (type === "number" && (input.value === "" || !input.validity.valid))
      )
        return;
      const value =
        type === "number"
          ? Math.min(1000, Math.max(0, Number(input.value)))
          : input.value;
      mutate(() => (b[key] = value));
    });
    input.addEventListener("compositionstart", () => (input.composing = true));
    input.addEventListener("compositionend", () => {
      input.composing = false;
      input.dispatchEvent(new Event("input"));
    });
    l.append(input);
    target.append(l);
  }
  const detail = el("details");
  detail.append(el("summary", "幅と余白の調整"));
  const l = el("label", "ブロックが使う幅"),
    select = el("select");
  for (const [value, title] of [
    ["full", "全幅・上下"],
    ["half", "半分（1/2）"],
    ["third", "狭め（1/3）"],
    ["two-thirds", "広め（2/3）"],
  ]) {
    const opt = el("option", title);
    opt.value = value;
    select.append(opt);
  }
  select.value = b.layout ?? "full";
  select.onchange = () =>
    mutate(() => {
      if (b.pairSide) {
        for (const item of [b, pair?.partner].filter(Boolean)) {
          delete item.pairSide;
          item.rowId = "";
          item.layout = "full";
        }
      }
      b.layout = select.value;
      if (layoutSpan(b) === 6) b.rowId = "";
    }).then(refresh);
  l.append(select);
  detail.append(l);
  if (!b.pairSide && next && !next.slot && layoutSpan(b) + layoutSpan(next) <= 6) {
    const label = el("label", "次のブロックと同じ行にする");
    const input = el("input");
    input.type = "checkbox";
    input.checked = Boolean(b.rowId && b.rowId === next.rowId);
    input.onchange = () =>
      mutate(() => {
        if (input.checked) {
          b.rowId ||= b.id;
          next.rowId = b.rowId;
        } else next.rowId = "";
      });
    label.prepend(input);
    detail.append(label);
  }
  field("図・本文の幅（%）", "width", "number", 100, detail);
  field("上下の余白（px）", "space", "number", 16, detail);
  if (b.type === "image") {
    field("画像URL", "src");
    field("代替説明", "alt");
  }
  if (["reservation", "interactive"].includes(b.type)) {
    const l = el("label", "図の実装"),
      s = el("select");
    const empty = el("option", "制作予約（未実装）");
    empty.value = "";
    s.append(empty);
    for (const [id, title] of Object.entries(examples)) {
      const opt = el("option", title);
      opt.value = id;
      s.append(opt);
    }
    s.value = b.ref || "";
    s.onchange = () =>
      mutate(() => {
        b.ref = s.value;
        b.type = s.value ? "interactive" : "reservation";
        b.state = s.value ? "ready" : "planned";
      }).then(refresh);
    l.append(s);
    panel.append(l);
    field("制作指示（閲覧には出ません）", "instructions", "textarea");
    field("想定高さ（px）", "height", "number", 240, detail);
    detail.append(el("small", "図ID: " + b.id));
  }
  panel.append(detail);
}
