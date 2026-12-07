import {
  block,
  newDocument,
  migrate,
  clone,
  inlineFromDOM,
  MAX_BLOCKS,
  MAX_INLINE,
} from "./model.js";
import { Storage } from "./storage.js";
import { Renderer, el, inlineMath, inline, breakNode, keepBreakEditable } from "./render.js";
import { readSelection, rangeAt, selectRange } from "./selection.js";
import { examples } from "./registry.js";
import { lessonSource, publication } from "./lessons.js";
import { renderInspector } from "./inspector.js";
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
  resume = null,
  textHistory = null,
  switchingDraft = false,
  focusAfterSwitch = null;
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
    $("#save-failed").hidden = state !== "保存失敗";
    if (state === "保存失敗" || state === "競合") notice(detail);
    else if (state === "保存済み" && detail) notice("");
  },
);
const renderer = new Renderer($("#document"), setup);
function current() {
  return doc.blocks.find((b) => b.id === selected);
}
function caret(id = selected) {
  const root = renderer.nodes.get(id)?.content;
  const offset = root?.isContentEditable && readSelection(root);
  return offset ? { id, ...offset } : null;
}
function restoreCaret(saved, id = saved?.id, shouldFocus = true) {
  const root = renderer.nodes.get(id)?.content;
  if (!root?.isContentEditable) return;
  selectRange(root, rangeAt(root, saved), shouldFocus);
  selection = caret(id);
}
function snapshot(savedCaret = caret() ?? selection) {
  const bytes = JSON.stringify(doc).length * 2;
  history.push({ document: clone(doc), selected, caret: savedCaret, bytes });
  let bytesUsed = history.reduce((total, item) => total + item.bytes, 0);
  while (history.length > 1 && (history.length > 100 || bytesUsed > 16_000_000))
    bytesUsed -= history.shift().bytes;
  future = [];
}
function mutate(fn) {
  if (viewing || composing) return Promise.resolve();
  textHistory = null;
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
      $("#start-writing").hidden = viewing || !!storage.name || storage.dirty;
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
  if (!viewing) selection = caret() ?? selection;
}
function sync(id, root, inputType) {
  const b = doc.blocks.find((b) => b.id === id);
  if (!b || viewing) return;
  const content = inlineFromDOM(root);
  if (JSON.stringify(content) === JSON.stringify(b.content)) return;
  const previous = b.content;
  b.content = content;
  const tooLarge = content.length > MAX_INLINE ||
    (JSON.stringify(doc).length > 400_000 &&
      new TextEncoder().encode(JSON.stringify(doc, null, 2)).length >= 5_000_000);
  b.content = previous;
  if (tooLarge) {
    inline(root, previous);
    void SiteMath.render(root);
    restoreCaret(selection?.id === id ? selection : null, id);
    notice("原稿の上限に達しました。この入力は保存済みの本文に反映していません。");
    return;
  }
  const now = performance.now();
  const coalesce = inputType === "insertText";
  if (!coalesce || !textHistory || textHistory.id !== id || now - textHistory.time > 650)
    snapshot(selection?.id === id ? selection : null);
  textHistory = coalesce ? { id, time: now } : null;
  b.content = content;
  renderer.acknowledge(id, b);
  storage.edited();
  rememberSelection();
}
function replaceSelection(root, nodes, saved = null) {
  const range = rangeAt(root, saved);
  range.deleteContents();
  const fragment = document.createDocumentFragment();
  fragment.append(...nodes);
  const last = fragment.lastChild;
  if (last) {
    range.insertNode(fragment);
    range.setStartAfter(last);
  }
  range.collapse(true);
  keepBreakEditable(root);
  selectRange(root, range);
}
function splitBlock(id, root, explicit = false) {
  const b = doc.blocks.find((item) => item.id === id);
  if (!b || !roomForBlocks() || (explicit && b.slot)) return;
  const range = rangeAt(root, caret(id));
  const left = range.cloneRange();
  left.selectNodeContents(root);
  left.setEnd(range.startContainer, range.startOffset);
  const right = range.cloneRange();
  right.selectNodeContents(root);
  right.setStart(range.endContainer, range.endOffset);
  if (b.slot) {
    addAt("paragraph", doc.blocks.indexOf(b) + 1);
    return;
  }
  const next = block();
  next.content = inlineFromDOM(right.cloneContents());
  void mutate(() => {
    unpair(b);
    b.content = inlineFromDOM(left.cloneContents());
    doc.blocks.splice(doc.blocks.indexOf(b) + 1, 0, next);
    selected = next.id;
  }).then(() => {
    restoreCaret({ id: next.id, start: 0, end: 0 });
    properties();
  });
}
function enter(id, root, soft) {
  rememberSelection();
  const b = doc.blocks.find((item) => item.id === id);
  if (!soft && b?.type === "heading") {
    splitBlock(id, root);
    return;
  }
  replaceSelection(root, [breakNode(!soft)], caret(id));
  sync(id, root);
}
function deleteBreak(root, id, backward) {
  const at = caret(id);
  if (!at || at.start !== at.end) return false;
  const index = at.start - Number(backward);
  if (index < 0) return false;
  let position = 0;
  const b = doc.blocks.find((item) => item.id === id);
  for (const node of b.content) {
    if (position === index && ["paragraph-break", "line-break"].includes(node.type)) {
      replaceSelection(root, [], { start: index, end: index + 1 });
      sync(id, root);
      return true;
    }
    position += ["text", "strong"].includes(node.type) ? node.text.length : 1;
    if (position > index) break;
  }
  return false;
}
function setup(entry, id) {
  const { section, content } = entry;
  if (section !== content) {
    const after = el("button", "+");
    after.type = "button";
    after.className = "insert-here";
    after.setAttribute("aria-label", "このブロックの後に挿入");
    after.onclick = (event) => {
      event.stopPropagation();
      openInsert(doc.blocks.findIndex((item) => item.id === id) + 1);
    };
    section.append(after);
  }
  section.addEventListener("focusin", () => { if (!viewing) pick(id); });
  section.addEventListener("click", () => { if (!viewing) pick(id); });
  content.addEventListener("compositionstart", () => {
    rememberSelection();
    composing = true;
    storage.composing = true;
    storage.emit("未保存", "日本語入力の確定を待っています");
    clearTimeout(storage.timer);
  });
  content.addEventListener("compositionend", () => {
    composing = false;
    storage.composing = false;
    sync(id, content);
    if (storage.dirty) storage.scheduleSave();
  });
  content.addEventListener("beforeinput", (event) => {
    if (composing || event.isComposing || !content.isContentEditable) return;
    rememberSelection();
    if (["insertParagraph", "insertLineBreak"].includes(event.inputType)) {
      event.preventDefault();
      enter(id, content, event.inputType === "insertLineBreak");
    }
    if (["deleteContentBackward", "deleteContentForward"].includes(event.inputType) &&
        deleteBreak(content, id, event.inputType === "deleteContentBackward"))
      event.preventDefault();
    if (["historyUndo", "historyRedo"].includes(event.inputType)) {
      event.preventDefault();
      undo(event.inputType === "historyRedo");
    }
  });
  content.addEventListener("input", (event) => {
    if (!composing && !event.isComposing) sync(id, content, event.inputType);
  });
  content.addEventListener("paste", (event) => {
    if (!content.isContentEditable || composing) return;
    event.preventDefault();
    const text = event.clipboardData?.getData("text/plain");
    if (!text) return;
    rememberSelection();
    const nodes = text.split(/\r\n?|\n/)
      .flatMap((line, index) => [
        ...(index ? [breakNode(true)] : []),
        ...(line ? [document.createTextNode(line)] : []),
      ]);
    replaceSelection(content, nodes, caret(id));
    sync(id, content);
  });
  const editMath = (event) => {
    const math = event.target.closest("[data-inline-math]");
    if (math && !viewing && !composing) {
      event.preventDefault();
      openFormula({ id, target: math, display: math.dataset.display === "true" });
    }
  };
  content.addEventListener("click", editMath);
  content.addEventListener("keydown", (event) => {
    if (composing || event.isComposing || event.keyCode === 229 || viewing) return;
    const math = event.target.closest("[data-inline-math]");
    if (math && ["Enter", " "].includes(event.key)) editMath(event);
    else if (content.isContentEditable && event.key === "Enter") {
      event.preventDefault();
      enter(id, content, event.shiftKey);
    }
  });
}
document.addEventListener("selectionchange", () => {
  if (!composing) rememberSelection();
});
function undo(redo = false) {
  if (composing || viewing || switchingDraft) return;
  const from = redo ? future : history;
  const to = redo ? history : future;
  if (!from.length) return;
  textHistory = null;
  to.push({
    document: clone(doc), selected, caret: caret() ?? selection,
    bytes: JSON.stringify(doc).length * 2,
  });
  const saved = from.pop();
  doc = saved.document;
  selected = saved.selected;
  selection = saved.caret;
  storage.edited();
  render().then(() => {
    if (saved.caret) restoreCaret(saved.caret);
    properties();
  });
}
function roomForBlocks(count = 1) {
  if (doc.blocks.length + count <= MAX_BLOCKS) return true;
  notice("組版ブロックが500個に達しました。既存の本文には続けて書けます。");
  return false;
}
function addAt(type, index, fields = {}) {
  if (viewing || composing || !roomForBlocks()) return;
  const b = Object.assign(block(type), fields);
  return mutate(() => {
    const previous = doc.blocks[index - 1];
    if (previous?.rowId && previous.rowId === doc.blocks[index]?.rowId) unpair(previous);
    doc.blocks.splice(index, 0, b);
    selected = b.id;
  }).then(() => {
    properties();
    restoreCaret(null, b.id);
  });
}
let insertion;
function openInsert(index) {
  if (viewing || composing || !roomForBlocks()) return;
  insertion = { index, type: null };
  $("#insert-kinds").hidden = false;
  $("#insert-fields").hidden = true;
  $("#insert-fields").reset();
  $("#insert-error").textContent = "";
  $("#insert-dialog").showModal();
}
for (const [id, label] of Object.entries(examples)) {
  const option = el("option", label);
  option.value = id;
  $("#insert-example").append(option);
}
$("#insert-example").prepend(new Option("図を選んでください", "", true, true));
$("#insert-dialog").addEventListener("click", (event) => {
  const type = event.target.dataset.insert;
  if (!type) return;
  if (type === "formula") {
    $("#insert-dialog").close();
    openFormula({ index: insertion.index, display: true });
  } else if (["paragraph", "heading"].includes(type)) {
    $("#insert-dialog").close();
    void addAt(type, insertion.index);
  } else {
    insertion.type = type;
    $("#insert-kinds").hidden = true;
    $("#insert-fields").hidden = false;
    const fields = { interactive: ["example"], image: ["url", "alt"], reservation: ["note"] };
    for (const field of ["example", "url", "alt", "note"])
      $(`#insert-${field}-field`).hidden = !fields[type].includes(field);
    $(`#insert-${fields[type][0]}`).focus();
  }
});
$("#insert-cancel").onclick = () => $("#insert-dialog").close();
$("#insert-fields").onsubmit = (event) => {
  event.preventDefault();
  const { index, type } = insertion;
  const values = {
    interactive: { ref: $("#insert-example").value, state: "ready" },
    image: { src: $("#insert-url").value.trim(), alt: $("#insert-alt").value },
    reservation: { instructions: $("#insert-note").value },
  };
  const fields = values[type];
  if ((type === "interactive" && !fields.ref) ||
      (type === "image" && !/^(https?:\/\/|data:image\/(png|jpeg|webp);base64,)/.test(fields.src))) {
    $("#insert-error").textContent = type === "image" ? "画像URLを確認してください。" : "図を選んでください。";
    return;
  }
  $("#insert-dialog").close();
  void addAt(type, index, fields);
};
function properties() {
  const index = doc.blocks.findIndex((b) => b.id === selected);
  const b = doc.blocks[index];
  const adjacent = [doc.blocks[index - 1], doc.blocks[index + 1]].filter(Boolean);
  const isFigure = (item) => ["interactive", "image", "reservation"].includes(item?.type);
  const isText = (item) => item?.type === "paragraph";
  const partner = adjacent.find((item) => b?.pairSide && item.rowId === b.rowId) ??
    adjacent.find((item) =>
      (isText(b) && isFigure(item)) || (isFigure(b) && isText(item)),
    );
  const figure = isFigure(b) ? b : partner;
  const text = isText(b) ? b : partner;
  const mayPair = partner && (!text.slot || doc.blocks.indexOf(figure) === doc.blocks.indexOf(text) + 1) &&
    (!figure.pairSide || figure.rowId === text.rowId) &&
    (!text.pairSide || figure.rowId === text.rowId);
  const pair = mayPair ? {
    partner,
    value: figure.pairSide ?? "stacked",
    apply(value) {
      mutate(() => {
        for (const item of [figure, text]) {
          item.rowId = value === "stacked" ? "" : text.id;
          item.layout = value === "stacked" ? "full" : "half";
          if (value === "stacked") delete item.pairSide;
        }
        if (value !== "stacked") {
          figure.pairSide = value;
          text.pairSide = value === "left" ? "right" : "left";
        }
      }).then(() => {
        properties();
        if (matchMedia("(max-width: 1369px)").matches) {
          panels.close("inspector");
          renderer.nodes.get(text.id)?.section.scrollIntoView({ block: "center" });
        }
      });
    },
  } : null;
  renderInspector(b, doc.blocks[index + 1], mutate, properties, pair);
}
function unpair(item) {
  if (!item?.pairSide) return;
  const row = item.rowId;
  for (const entry of doc.blocks) {
    if (entry.rowId !== row) continue;
    delete entry.pairSide;
    entry.rowId = "";
    entry.layout = "full";
  }
}
function openFormula(intent) {
  formulaTarget = { ...intent, resume: caret() ?? selection };
  $("#formula-title").textContent = intent.display
    ? (intent.target ? "独立数式を編集" : "独立数式を挿入")
    : (intent.target ? "文中数式を編集" : "文中数式を挿入");
  $("#latex").value = intent.target?.dataset.inlineMath ?? "";
  $("#formula-error").textContent = "";
  $("#formula-preview").removeAttribute("data-tex");
  $("#formula-preview").replaceChildren();
  $("#formula-dialog").showModal();
  $("#latex").focus();
}
$("#insert-math").onpointerdown = (event) => event.preventDefault();
$("#insert-math").onclick = () => {
  if (composing || !["heading", "paragraph"].includes(current()?.type))
    return notice("文中数式を入れる場所を本文で選んでください。");
  rememberSelection();
  openFormula({ id: selected, offset: selection?.id === selected ? selection : null });
};
const formulaDialog = $("#formula-dialog");
let formulaBusy = false;
formulaDialog.addEventListener("cancel", (event) => {
  event.preventDefault();
  cancelFormula();
});
function cancelFormula() {
  if (formulaBusy) return;
  formulaDialog.close();
  if (formulaTarget.resume) restoreCaret(formulaTarget.resume);
}
$("#formula-cancel").onclick = cancelFormula;
async function formulaAction(commit) {
  if (formulaBusy) return;
  const intent = formulaTarget;
  const tex = $("#latex").value.trim();
  $("#formula-error").textContent = "";
  if (!tex) {
    $("#formula-error").textContent = "LaTeXを入力してください。";
    return;
  }
  formulaBusy = true;
  for (const button of formulaDialog.querySelectorAll("button")) button.disabled = true;
  const preview = $("#formula-preview");
  preview.dataset.tex = tex;
  preview.dataset.display = String(!!intent.display);
  try {
    await SiteMath.render(preview, { draft: true });
    if (!commit) return;
    if (intent.index !== undefined) {
      const next = doc.blocks[intent.index];
      const reuse = next?.type === "paragraph" && !next.slot &&
        next.content.every((node) => node.type === "text" && !node.text);
      if (!roomForBlocks(reuse ? 1 : 2)) {
        $("#formula-error").textContent = "数式と後続の本文を置く空きがありません。";
        return;
      }
      const b = Object.assign(block("formula"), { text: tex });
      const continuation = reuse ? next : block();
      await mutate(() => {
        const previous = doc.blocks[intent.index - 1];
        if (previous?.rowId && previous.rowId === doc.blocks[intent.index]?.rowId) unpair(previous);
        doc.blocks.splice(intent.index, 0, b, ...(reuse ? [] : [continuation]));
        selected = continuation.id;
      });
      formulaDialog.close();
      restoreCaret({ id: continuation.id, start: 0, end: 0 });
      properties();
      return;
    }
    const b = doc.blocks.find((item) => item.id === intent.id);
    const root = renderer.nodes.get(intent.id)?.content;
    if (!b || !root) return;
    if (b.type === "formula") {
      await mutate(() => { b.text = tex; });
      formulaDialog.close();
      renderer.nodes.get(b.id)?.content.querySelector("[data-inline-math]")?.focus();
      if (b.slot) root.focus();
      return;
    }
    // The dialog holds logical offsets. Materialize the current DOM range only on commit.
    if (intent.target) {
      intent.target.dataset.inlineMath = tex;
      await SiteMath.setTex(intent.target, tex);
      intent.target.setAttribute("aria-label", "数式を編集: " + tex);
    } else {
      const span = inlineMath(tex);
      await SiteMath.render(span);
      const range = rangeAt(root, intent.offset);
      range.deleteContents();
      range.insertNode(span);
      intent.target = span;
    }
    const after = document.createRange();
    after.setStartAfter(intent.target);
    after.collapse(true);
    keepBreakEditable(root);
    formulaDialog.close();
    selectRange(root, after);
    selection = intent.offset ?? intent.resume;
    sync(b.id, root);
  } catch (error) {
    preview.replaceChildren();
    delete preview.dataset.renderedTex;
    delete preview.dataset.mathState;
    $("#formula-error").textContent = "LaTeXを確認してください。確定できませんでした。";
  } finally {
    formulaBusy = false;
    for (const button of formulaDialog.querySelectorAll("button")) button.disabled = false;
    if (formulaDialog.open && commit) $("#latex").focus();
  }
}
$("#formula-check").onclick = () => formulaAction(false);
$("#formula-apply").onclick = () => formulaAction(true);
$("#strong").onpointerdown = (event) => event.preventDefault();
$("#strong").onclick = () => {
  if (composing || viewing || selection?.id !== selected) return;
  restoreCaret(selection);
  document.execCommand("bold");
  sync(selected, renderer.nodes.get(selected).content);
};
$("#split-block").onclick = () => {
  if (composing || viewing || current()?.type !== "paragraph") return;
  const root = renderer.nodes.get(selected).content;
  restoreCaret(selection?.id === selected ? selection : null, selected);
  if (current().slot) {
    notice("既存の本文枠は保持されます。新しい組版は「＋ 挿入」から追加できます。");
  } else splitBlock(selected, root, true);
};
const insertIndex = (after) => {
  const index = doc.blocks.findIndex((item) => item.id === selected);
  return index < 0 ? doc.blocks.length : index + Number(after);
};
$("#add").onclick = () => openInsert(insertIndex(true));
$("#add-before").onclick = () => openInsert(insertIndex(false));
$("#move-up").onclick = () => move(-1);
$("#move-down").onclick = () => move(1);
function move(delta) {
  const i = doc.blocks.findIndex((b) => b.id === selected),
    j = i + delta;
  if (i >= 0 && j >= 0 && j < doc.blocks.length &&
      !doc.blocks[i].slot && !doc.blocks[j].slot)
    mutate(
      () => {
        unpair(doc.blocks[i]);
        unpair(doc.blocks[j]);
        [doc.blocks[i], doc.blocks[j]] = [doc.blocks[j], doc.blocks[i]];
      },
    ).then(properties);
}
$("#delete").onclick = () => {
  if (current() && !current().slot && confirm("選択したブロックを削除しますか？"))
    mutate(
      () => {
        unpair(current());
        doc.blocks = doc.blocks.filter((b) => b.id !== selected);
        selected = doc.blocks[0]?.id;
      },
    ).then(properties);
};
$("#undo").onclick = () => undo();
$("#redo").onclick = () => undo(true);
$("#mode").onpointerdown = rememberSelection;
$("#mode").onclick = async () => {
  if (composing || switchingDraft) return;
  const scroll = scrollY;
  if (!viewing) {
    resume = caret() ?? selection;
    panels.close("manuscripts", false);
    panels.close("inspector", false);
  }
  viewing = !viewing;
  await render();
  if (!viewing && resume) {
    pick(resume.id);
    // Restore selection without opening a touch keyboard merely by changing modes.
    restoreCaret(resume, resume.id, !matchMedia("(pointer: coarse)").matches);
  }
  scrollTo(0, scroll);
};
$("#save").onclick = () => storage.save();
$("#retry-save").onclick = () => storage.save();
document.addEventListener("keydown", (event) => {
  if (switchingDraft || composing || event.isComposing || event.keyCode === 229) return;
  if (!(event.ctrlKey || event.metaKey)) return;
  const key = event.key.toLowerCase();
  if (key === "s") {
    event.preventDefault();
    if (!formulaDialog.open) void storage.save();
  }
  if (key === "z" && !event.target.closest("dialog,input,textarea")) {
    event.preventDefault();
    if (!viewing) undo(event.shiftKey);
  }
});
async function refresh() {
  try {
    const data = await storage.list();
    const list = $("#drafts");
    const previous = list.value;
    list.replaceChildren();
    const buttons = $("#draft-list");
    buttons.replaceChildren();
    for (const name of data.files) {
      const opt = el("option", name);
      opt.value = name;
      list.append(opt);
      const button = el("button", name);
      button.type = "button";
      button.onclick = () => changeDraft(() => openDraft(name));
      buttons.append(button);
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
async function mayLeave() {
  if (!storage.dirty) return true;
  if (!storage.name) {
    notice("編集中の原稿を「別名保存」してから切り替えてください。");
    return false;
  }
  await storage.save();
  return !storage.dirty;
}
function resetEditing() {
  history = [];
  future = [];
  selection = null;
  resume = null;
  formulaTarget = null;
  textHistory = null;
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
    if (focusAfterSwitch) {
      restoreCaret(null, focusAfterSwitch);
      focusAfterSwitch = null;
    }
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

async function sourceFor(document) {
  if (!document.lesson) return null;
  const source = await lessonSource(document.lesson);
  source.validate(document);
  return source;
}
async function adoptDraft(name, file, source = null) {
  const next = migrate(file.document);
  const template = source ?? await sourceFor(next);
  if (template) template.validate(next);
  doc = next;
  storage.adopt(name, file.revision, file.path);
  resetEditing();
  selected = doc.blocks[0]?.id;
  viewing = !!doc.lesson;
  renderer.useSource(template);
  await render();
  properties();
  rememberDraft(name);
  panels.close("manuscripts", false);
  notice(file.document.version === 1
    ? "旧原稿を読み込みました。次の保存でversion 2になり、旧版はバックアップに残ります。"
    : "");
}
async function openDraft(name, discard = false) {
  if (!name || (!discard && !(await mayLeave()))) return;
  try {
    await adoptDraft(name, await storage.load(name));
  } catch (error) {
    notice(error.message);
    if (error.status === 422) $("#drafts").value = name;
  }
}
for (const button of document.querySelectorAll("[data-open-lesson]")) {
  button.onclick = () => changeDraft(async () => {
    if (!(await mayLeave())) return;
    const id = button.dataset.openLesson;
    const name = `lesson-${id}.json`;
    const source = await lessonSource(id);
    let file;
    try {
      file = await storage.load(name);
    } catch (error) {
      if (error.status !== 404) throw error;
    }
    if (file) {
      if (file.document.lesson !== id) throw Error("この名前は別の原稿で使われています。");
      await adoptDraft(name, file, source);
      return;
    }
    const old = doc;
    doc = source.draft();
    if (!await storage.saveAs(name)) {
      doc = old;
      throw Error("教材の原稿を保存できませんでした。");
    }
    await adoptDraft(name, { document: doc, revision: storage.revision, path: storage.path }, source);
    await refresh();
  });
}
$("#open-draft").onclick = () =>
  changeDraft(() => openDraft($("#drafts").value));
$("#refresh").onclick = refresh;
$("#new").onclick = () =>
  changeDraft(async () => {
    if (!(await mayLeave())) return;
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
    resetEditing();
    selected = doc.blocks[1].id;
    focusAfterSwitch = selected;
    viewing = false;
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
$("#reload-disk").onclick = () => changeDraft(() => {
  if (!storage.dirty || confirm("編集中の変更を破棄してディスク版を開きますか？"))
    return openDraft(storage.name, true);
});
for (const id of ["copy-conflict", "copy-unsaved"])
  $("#" + id).onclick = () => $("#save-as").click();
$("#choose-draft").onclick = () => panels.open("manuscripts");
$("#restore-backup").onclick = () =>
  changeDraft(async () => {
    const name = $("#drafts").value || storage.name;
    if (!name || !(await mayLeave())) return;
    try {
      if (storage.busy) await storage.busy;
      clearTimeout(storage.timer);
      const backup = await storage.backup(name);
      const restored = migrate(backup.document);
      const source = await sourceFor(restored);
      doc = restored;
      viewing = false;
      renderer.useSource(source);
      selected = doc.blocks[0]?.id;
      resetEditing();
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
function download(text, filename, type) {
  const a = el("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
$("#export").onclick = () => download(JSON.stringify(doc, null, 2), "lesson-backup.json", "application/json");
$("#publish").onclick = () => changeDraft(async () => {
  if (!(await mayLeave())) return;
  const source = await sourceFor(doc);
  download(publication(doc, source), doc.lesson ? `${doc.lesson}.html` : "lesson.html", "text/html;charset=utf-8");
  notice("公開用HTMLを書き出しました。サイトの assets/ を参照します。");
});
$("#open").onclick = () => {
  $("#file").click();
};
$("#file").onchange = (e) =>
  changeDraft(async () => {
    try {
      const file = e.target.files[0];
      if (!file || !(await mayLeave())) return;
      if (file.size > 5e6) throw Error("5MBを超えています");
      const next = migrate(JSON.parse(await file.text()));
      const source = await sourceFor(next);
      if (storage.busy) await storage.busy;
      clearTimeout(storage.timer);
      doc = next;
      storage.name = null;
      storage.revision = null;
      storage.conflict = false;
      storage.path = "取り込んだ原稿（別名保存してください）";
      storage.edited();
      resetEditing();
      selected = doc.blocks[0]?.id;
      viewing = false;
      renderer.useSource(source);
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
