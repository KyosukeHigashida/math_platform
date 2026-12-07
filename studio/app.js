import {
  block,
  newDocument,
  migrate,
  clone,
  inlineFromDOM,
  layoutSpan,
} from "./model.js";
import { Storage } from "./storage.js";
import { Renderer, el } from "./render.js";
import { examples } from "./registry.js";
import { setupPanels } from "./panels.js";
const $ = (s) => document.querySelector(s);
const panels = setupPanels();
const review = document.body.hasAttribute("data-studio-review")
  ? await import("./review-storage.js")
  : null;
const StorageBackend = review?.ReviewStorage ?? Storage;
function rememberDraft(name) {
  if (!review) localStorage.setItem("studio-last", name);
}
let doc = newDocument(),
  viewing = false,
  selected = doc.blocks[1].id,
  history = [],
  future = [],
  composing = false,
  renderQueue = Promise.resolve(),
  selection = null,
  formulaTarget = null,
  switchingDraft = false;
const storage = new StorageBackend(
  () => doc,
  (state, detail, path) => {
    const saveStatus = $("#status");
    saveStatus.textContent = state;
    saveStatus.title = [state, detail].filter(Boolean).join(" — ");
    $("#save-path").textContent = "保存先: " + path;
    const title = $("#draft-title");
    title.textContent = storage.name || "無題の原稿";
    title.title = title.textContent;
    $("#status").dataset.state = state;
    $("#conflict").hidden = state !== "競合";
    if (state === "保存失敗" || state === "競合") notice(detail);
    else if (state === "保存済み" && detail) notice("");
  },
);
const renderer = new Renderer($("#document"), setup);
function current() {
  return doc.blocks.find((b) => b.id === selected);
}
function caret() {
  const root = renderer.nodes.get(selected)?.content,
    s = getSelection();
  if (!root || !s.rangeCount || !root.contains(s.anchorNode)) return null;
  const r = s.getRangeAt(0);
  function path(node) {
    const indices = [];
    while (node !== root && node.parentNode) {
      indices.unshift([...node.parentNode.childNodes].indexOf(node));
      node = node.parentNode;
    }
    return indices;
  }
  return {
    start: path(r.startContainer),
    end: path(r.endContainer),
    a: r.startOffset,
    b: r.endOffset,
  };
}
function restoreCaret(saved) {
  const root = renderer.nodes.get(selected)?.content;
  if (!root) return;
  root.focus({ preventScroll: true });
  if (!saved) {
    focus(selected);
    return;
  }
  const locate = (path) =>
    path.reduce((node, i) => node.childNodes[i] || node, root);
  const start = locate(saved.start),
    end = locate(saved.end),
    limit = (n) => (n.nodeType === 3 ? n.length : n.childNodes.length);
  const range = document.createRange();
  range.setStart(start, Math.min(saved.a, limit(start)));
  range.setEnd(end, Math.min(saved.b, limit(end)));
  getSelection().removeAllRanges();
  getSelection().addRange(range);
  rememberSelection();
}
function snapshot(savedCaret = caret()) {
  history.push({ document: clone(doc), selected, caret: savedCaret });
  if (history.length > 100) history.shift();
  future = [];
}
function mutate(fn) {
  snapshot();
  fn();
  storage.edited();
  return render();
}
function render() {
  renderQueue = renderQueue
    .then(() => renderer.update(doc, viewing))
    .then(() => {
      document.body.classList.toggle("view", viewing);
      $("#mode").textContent = viewing ? "編集に戻る" : "閲覧";
      highlight();
    })
    .catch((e) => notice("表示エラー: " + e.message));
  return renderQueue;
}
function notice(message) {
  $("#notice").textContent = message;
  $("#panel-notice").textContent = $("#manuscripts").hidden ? "" : message;
}
function highlight() {
  for (const [id, e] of renderer.nodes)
    e.section.classList.toggle("selected", id === selected);
}
function pick(id) {
  if (selected === id) return;
  selected = id;
  highlight();
  properties();
}
function rememberSelection() {
  const s = getSelection();
  if (s.rangeCount && $("#document").contains(s.anchorNode))
    selection = s.getRangeAt(0).cloneRange();
}
function sync(id, root) {
  const b = doc.blocks.find((b) => b.id === id);
  if (!b) return;
  const content = inlineFromDOM(root);
  if (JSON.stringify(content) !== JSON.stringify(b.content)) {
    snapshot();
    b.content = content;
    renderer.acknowledge(id, b);
    storage.edited();
  }
}
function setup(entry, id) {
  const { section, content } = entry;
  section.addEventListener("focusin", () => pick(id));
  section.addEventListener("click", () => pick(id));
  content.addEventListener("compositionstart", () => {
    composing = true;
    storage.composing = true;
    storage.emit("未保存", "日本語入力の確定を待っています");
    clearTimeout(storage.timer);
  });
  content.addEventListener("compositionend", () => {
    composing = false;
    storage.composing = false;
    sync(id, content);
    storage.edited();
  });
  content.addEventListener("input", (e) => {
    if (!composing && !e.isComposing) sync(id, content);
  });
  content.addEventListener("keyup", rememberSelection);
  content.addEventListener("mouseup", rememberSelection);
  content.addEventListener("paste", (e) => {
    if (viewing) return;
    e.preventDefault();
    document.execCommand(
      "insertText",
      false,
      e.clipboardData.getData("text/plain"),
    );
  });
  content.addEventListener("click", (e) => {
    const math = e.target.closest("[data-inline-math]");
    if (math && !viewing) openFormula(math, id);
  });
  content.addEventListener("keydown", (e) => {
    if (composing || e.isComposing) return;
    const math = e.target.closest("[data-inline-math]");
    if (math && ["Enter", " "].includes(e.key) && !viewing) {
      e.preventDefault();
      openFormula(math, id);
      return;
    }
    if (
      e.key === "Enter" &&
      !e.shiftKey &&
      !viewing &&
      ["heading", "paragraph"].includes(
        doc.blocks.find((b) => b.id === id)?.type,
      )
    ) {
      e.preventDefault();
      const range = getSelection().getRangeAt(0);
      const tail = range.cloneRange();
      tail.selectNodeContents(content);
      tail.setStart(range.endContainer, range.endOffset);
      const fragment = tail.extractContents();
      range.deleteContents();
      const wrap = el("div");
      wrap.append(fragment);
      const next = block();
      next.content = inlineFromDOM(wrap);
      snapshot();
      const b = doc.blocks.find((b) => b.id === id);
      b.content = inlineFromDOM(content);
      renderer.acknowledge(id, b);
      doc.blocks.splice(doc.blocks.indexOf(b) + 1, 0, next);
      selected = next.id;
      storage.edited();
      render().then(() => {
        focus(selected);
        properties();
      });
    }
  });
}
function focus(id) {
  const root = renderer.nodes.get(id)?.content;
  if (!root) return;
  root.focus();
  const range = document.createRange();
  range.selectNodeContents(root);
  range.collapse(false);
  getSelection().removeAllRanges();
  getSelection().addRange(range);
  rememberSelection();
}
function undo(redo = false) {
  if (composing) return;
  const from = redo ? future : history,
    to = redo ? history : future;
  if (!from.length) return;
  to.push({ document: clone(doc), selected, caret: caret() });
  const saved = from.pop();
  doc = saved.document;
  selected = saved.selected;
  storage.edited();
  render().then(() => {
    restoreCaret(saved.caret);
    properties();
  });
}
function add(type, after = true) {
  if (composing) return;
  const b = block(type);
  if (type === "interactive") {
    b.ref = "school";
    b.state = "ready";
  }
  mutate(() => {
    const index = doc.blocks.findIndex((b) => b.id === selected);
    doc.blocks.splice(
      index < 0 ? doc.blocks.length : index + (after ? 1 : 0),
      0,
      b,
    );
    selected = b.id;
  }).then(() => {
    properties();
    if (["heading", "paragraph"].includes(type)) focus(b.id);
  });
}
function properties() {
  const panel = $("#properties");
  panel.replaceChildren();
  const b = current();
  for (const id of ["move-up", "move-down", "delete"])
    $("#" + id).disabled = !b;
  if (!b) {
    $("#selected-label").textContent = "本文のブロックを選択してください";
    return;
  }
  $("#selected-label").textContent =
    "選択中: " +
    {
      heading: "見出し",
      paragraph: "段落",
      formula: "数式",
      image: "画像",
      interactive: "図",
      reservation: "制作予約",
    }[b.type];
  function field(label, key, type = "text", fallback = "") {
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
    panel.append(l);
  }
  const l = el("label", "配置"),
    select = el("select");
  for (const [value, title] of [
    ["full", "全幅・上下"],
    ["half", "二分の一"],
    ["third", "三分の一"],
    ["two-thirds", "三分の二"],
  ]) {
    const opt = el("option", title);
    opt.value = value;
    select.append(opt);
  }
  select.value = b.layout ?? "full";
  select.onchange = () =>
    mutate(() => {
      b.layout = select.value;
      if (layoutSpan(b) === 6) b.rowId = "";
    }).then(properties);
  l.append(select);
  panel.append(l);
  const next = doc.blocks[doc.blocks.indexOf(b) + 1];
  if (next && layoutSpan(b) + layoutSpan(next) <= 6) {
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
    panel.append(label);
  }
  field("図・本文の幅（%）", "width", "number", 100);
  field("上下の余白（px）", "space", "number", 16);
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
      }).then(properties);
    l.append(s);
    panel.append(l);
    field("制作指示（閲覧には出ません）", "instructions", "textarea");
    field("想定高さ（px）", "height", "number", 240);
    panel.append(el("small", "図ID: " + b.id));
  }
}
function openFormula(target, id) {
  formulaTarget = { target, id };
  $("#latex").value = target.dataset.inlineMath;
  $("#formula-error").textContent = "";
  $("#formula-preview").replaceChildren();
  $("#formula-dialog").showModal();
  $("#latex").focus();
}
$("#insert-math").onpointerdown = (e) => e.preventDefault();
$("#insert-math").onclick = () => {
  if (!current() || !["heading", "paragraph"].includes(current().type))
    return notice("数式を入れる段落を選んでください");
  rememberSelection();
  formulaTarget = { target: null, id: selected, range: selection };
  $("#latex").value = "";
  $("#formula-error").textContent = "";
  $("#formula-preview").replaceChildren();
  $("#formula-dialog").showModal();
  $("#latex").focus();
};
$("#formula-cancel").onclick = () => $("#formula-dialog").close();
$("#formula-apply").onclick = async () => {
  const tex = $("#latex").value,
    preview = $("#formula-preview");
  preview.replaceChildren();
  delete preview.dataset.renderedTex;
  preview.dataset.tex = tex;
  try {
    await SiteMath.render(preview);
  } catch {
    $("#formula-error").textContent =
      "LaTeXを確認してください。原稿は変更していません。";
    return;
  }
  const { target, id, range } = formulaTarget,
    b = doc.blocks.find((b) => b.id === id);
  if (!b) return;
  snapshot();
  if (b.type === "formula") {
    b.text = tex;
    storage.edited();
    await render();
  } else {
    const root = renderer.nodes.get(id).content;
    if (target) {
      target.dataset.inlineMath = tex;
      target.dataset.tex = tex;
      await SiteMath.render(target);
    } else {
      const span = el("span");
      span.dataset.inlineMath = tex;
      span.dataset.tex = tex;
      span.className = "inline-math";
      span.contentEditable = "false";
      span.tabIndex = 0;
      span.setAttribute("role", "button");
      span.setAttribute("aria-label", "数式を編集: " + tex);
      if (range && root.contains(range.startContainer)) {
        range.deleteContents();
        range.insertNode(span);
      } else root.append(span);
      await SiteMath.render(span);
    }
    b.content = inlineFromDOM(root);
    renderer.acknowledge(id, b);
    storage.edited();
  }
  $("#formula-dialog").close();
  focus(id);
};
$("#strong").onpointerdown = (e) => e.preventDefault();
$("#strong").onclick = () => {
  if (selection) {
    getSelection().removeAllRanges();
    getSelection().addRange(selection);
    document.execCommand("bold");
    const e = renderer.nodes.get(selected);
    sync(selected, e.content);
  }
};
$("#add").onclick = () => add($("#kind").value);
$("#add-before").onclick = () => add($("#kind").value, false);
$("#move-up").onclick = () => move(-1);
$("#move-down").onclick = () => move(1);
function move(delta) {
  const i = doc.blocks.findIndex((b) => b.id === selected),
    j = i + delta;
  if (i >= 0 && j >= 0 && j < doc.blocks.length)
    mutate(
      () => ([doc.blocks[i], doc.blocks[j]] = [doc.blocks[j], doc.blocks[i]]),
    ).then(properties);
}
$("#delete").onclick = () => {
  if (current() && confirm("選択したブロックを削除しますか？"))
    mutate(
      () => (doc.blocks = doc.blocks.filter((b) => b.id !== selected)),
    ).then(properties);
};
$("#undo").onclick = () => undo();
$("#redo").onclick = () => undo(true);
$("#mode").onclick = () => {
  if (composing) return;
  viewing = !viewing;
  if (viewing) {
    panels.close("manuscripts", false);
    panels.close("inspector", false);
  }
  render();
};
$("#save").onclick = () => storage.save();
document.addEventListener("keydown", (e) => {
  if (switchingDraft) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
    e.preventDefault();
    storage.save();
  }
  if (
    (e.ctrlKey || e.metaKey) &&
    e.key.toLowerCase() === "z" &&
    !e.target.closest("dialog,input,textarea")
  ) {
    e.preventDefault();
    undo(e.shiftKey);
  }
});
async function refresh() {
  try {
    const data = await storage.list();
    const list = $("#drafts");
    const previous = list.value;
    list.replaceChildren();
    for (const name of data.files) {
      const opt = el("option", name);
      opt.value = name;
      list.append(opt);
    }
    list.value = data.files.includes(storage.name)
      ? storage.name
      : data.files.includes(previous)
        ? previous
        : data.files[0] || "";
    $("#directory").textContent = data.directory;
  } catch {
    notice(
      "保存APIに接続できません。python3 studio/server.py で起動してください。",
    );
  }
}
function mayLeave() {
  return (
    !storage.dirty ||
    confirm(
      "未保存の変更があります。JSONバックアップを保存してから切り替えることをおすすめします。変更を破棄しますか？",
    )
  );
}
// Keep the author on one document until both the read and validation succeed.
async function changeDraft(action) {
  if (switchingDraft || composing) return;
  switchingDraft = true;
  document.body.inert = true;
  const pending = storage.timer !== null;
  clearTimeout(storage.timer);
  storage.timer = null;
  try {
    await renderQueue;
    if (storage.busy) await storage.busy;
    await action();
  } catch (error) {
    notice(error.message);
  } finally {
    document.body.inert = false;
    switchingDraft = false;
    if (
      pending &&
      storage.name &&
      storage.dirty &&
      !storage.conflict &&
      storage.timer === null
    ) {
      storage.scheduleSave();
    }
  }
}

async function openDraft(name) {
  if (!name || !mayLeave()) return;
  try {
    const file = await storage.load(name);
    const value = file.document;
    doc = migrate(value);
    storage.adopt(name, file.revision, file.path);
    history = [];
    future = [];
    selected = doc.blocks[0]?.id;
    renderer.destroy();
    await render();
    properties();
    rememberDraft(name);
    panels.close("manuscripts", false);
    notice("");
    if (value.version === 1) {
      notice(
        "旧原稿を読み込みました。編集後の保存でversion 2へ移行し、旧版はバックアップに残ります。",
      );
    }
  } catch (e) {
    notice(e.message);
    if (e.status === 422) $("#drafts").value = name;
  }
}
$("#open-draft").onclick = () =>
  changeDraft(() => openDraft($("#drafts").value));
$("#refresh").onclick = refresh;
$("#new").onclick = () =>
  changeDraft(async () => {
    if (!mayLeave()) return;
    const name = prompt("原稿名（英数字・ハイフン。例: sets-note）");
    if (!name) return;
    if (storage.busy) await storage.busy;
    clearTimeout(storage.timer);
    const next = newDocument();
    const old = doc;
    doc = next;
    const ok = await storage.saveAs(
      name.endsWith(".json") ? name : name + ".json",
    );
    if (!ok) {
      doc = old;
      notice("新規作成に失敗しました。原稿名を確認してください。");
      return;
    }
    rememberDraft(storage.name);
    history = [];
    future = [];
    selected = doc.blocks[1].id;
    renderer.destroy();
    await render();
    properties();
    await refresh();
    panels.close("manuscripts", false);
  });
$("#save-as").onclick = () =>
  changeDraft(async () => {
    const name = prompt("別名で保存（英数字・ハイフン）");
    if (name) {
      if (await storage.saveAs(name.endsWith(".json") ? name : name + ".json"))
        rememberDraft(storage.name);
      refresh();
    }
  });
$("#reload-disk").onclick = () => changeDraft(() => openDraft(storage.name));
$("#restore-backup").onclick = () =>
  changeDraft(async () => {
    const name = $("#drafts").value || storage.name;
    if (!name || !mayLeave()) return;
    try {
      if (storage.busy) await storage.busy;
      clearTimeout(storage.timer);
      const backup = await storage.backup(name);
      doc = migrate(backup.document);
      renderer.destroy();
      selected = doc.blocks[0]?.id;
      history = [];
      future = [];
      storage.name = null;
      storage.revision = null;
      storage.conflict = false;
      storage.path = "バックアップを復旧中（別名保存してください）";
      storage.edited();
      await render();
      properties();
      notice(
        "バックアップを読み込みました。「別名保存」で復旧原稿を保存してください。元ファイルは変更していません。",
      );
    } catch (e) {
      notice(e.message);
    }
  });
function download() {
  const a = el("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(doc, null, 2)], { type: "application/json" }),
  );
  a.download = "lesson-backup.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
$("#export").onclick = download;
$("#open").onclick = () => {
  $("#file").click();
};
$("#file").onchange = (e) =>
  changeDraft(async () => {
    try {
      const file = e.target.files[0];
      if (!file || !mayLeave()) return;
      if (file.size > 5e6) throw Error("5MBを超えています");
      const next = migrate(JSON.parse(await file.text()));
      if (storage.busy) await storage.busy;
      clearTimeout(storage.timer);
      doc = next;
      storage.name = null;
      storage.revision = null;
      storage.conflict = false;
      storage.path = "取り込んだ原稿（別名保存してください）";
      storage.edited();
      history = [];
      future = [];
      selected = doc.blocks[0]?.id;
      renderer.destroy();
      await render();
      properties();
    } catch (error) {
      notice(error.message);
    } finally {
      e.target.value = "";
    }
  });
window.addEventListener("beforeunload", (e) => {
  if (storage.dirty || composing) {
    e.preventDefault();
    e.returnValue = "";
  }
});
await SiteMath.ready;
await render();
properties();
await refresh();
const last = review ? review.sampleName : localStorage.getItem("studio-last");
if (last && [...$("#drafts").options].some((o) => o.value === last)) {
  $("#drafts").value = last;
  await changeDraft(() => openDraft(last));
}
