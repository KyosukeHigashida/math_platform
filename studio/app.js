const $ = (s) => document.querySelector(s);
const examples = [
  "school",
  "slide-puzzle",
  "robot-space",
  "railway",
  "hanoi",
  "color-classes",
  "motion-functions",
];
let doc = {
  version: 1,
  blocks: [
    {
      id: crypto.randomUUID(),
      type: "heading",
      text: "新しい数学教材",
      layout: "full",
    },
    {
      id: crypto.randomUUID(),
      type: "paragraph",
      text: String.raw`ここから執筆できます。集合 \(A\) について考えます。`,
      layout: "full",
    },
  ],
  triggers: [],
};
let viewing = false,
  history = [],
  instances = [],
  serial = Promise.resolve(),
  dirty = false;
function status(text) {
  $("#status").textContent = text;
}
function change(fn) {
  history.push(structuredClone(doc));
  if (history.length > 100) history.shift();
  fn();
  dirty = true;
  status("未保存");
}
function element(tag, text) {
  const e = document.createElement(tag);
  if (text !== undefined) e.textContent = text;
  return e;
}
function button(text, fn) {
  const b = element("button", text);
  b.type = "button";
  b.onclick = fn;
  return b;
}
function requestRender() {
  serial = serial.then(render).catch((e) => status("表示エラー: " + e.message));
  return serial;
}
function rich(target, text) {
  const pattern = /\\\((.*?)\\\)|\*\*(.*?)\*\*/gs;
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    target.append(document.createTextNode(text.slice(last, match.index)));
    const node = element(match[1] !== undefined ? "span" : "strong", match[2]);
    if (match[1] !== undefined) node.dataset.tex = match[1];
    target.append(node);
    last = match.index + match[0].length;
  }
  target.append(document.createTextNode(text.slice(last)));
}
function field(panel, label, value, update, multiline = false) {
  const wrapper = element("label", label + " "),
    input = element(multiline ? "textarea" : "input");
  input.value = value || "";
  input.onchange = () => {
    change(() => update(input.value));
    requestRender();
  };
  wrapper.append(input);
  panel.append(wrapper);
}
async function render() {
  for (const instance of instances) instance.destroy();
  instances = [];
  const root = $("#document");
  root.replaceChildren();
  document.body.classList.toggle("view", viewing);
  $("#mode").textContent = viewing ? "編集に戻る" : "原稿を閲覧する";
  for (const block of doc.blocks) {
    const section = element("section");
    section.className = "block " + (block.layout === "half" ? "half" : "");
    section.dataset.blockId = block.id;
    const content = element(block.type === "heading" ? "h2" : "div");
    content.className = "content";
    section.append(content);
    root.append(section);
    if (["heading", "paragraph", "formula"].includes(block.type)) {
      if (block.type === "formula") {
        content.dataset.tex = block.text;
        content.dataset.display = "true";
      } else rich(content, block.text);
      if (!viewing) {
        content.tabIndex = 0;
        content.setAttribute("aria-label", "本文を編集");
        content.onfocus = () => {
          delete content.dataset.tex;
          delete content.dataset.renderedTex;
          content.contentEditable = "plaintext-only";
          content.textContent = block.text;
        };
        content.onblur = () => {
          const text = content.textContent;
          if (text !== block.text) change(() => (block.text = text));
          content.contentEditable = "false";
          setTimeout(requestRender, 0);
        };
      }
    } else if (block.type === "image") {
      const img = element("img");
      if (
        block.src &&
        /^(data:image\/(png|jpeg|webp);base64,|https?:\/\/)/.test(block.src)
      )
        img.src = block.src;
      img.alt = block.alt || "";
      content.append(img);
    } else if (block.type === "interactive" && examples.includes(block.ref)) {
      const cssURL = new URL(
        `../assets/examples/${block.ref}/style.css`,
        import.meta.url,
      ).href;
      if (!document.querySelector(`link[href="${cssURL}"]`)) {
        const link = element("link");
        link.rel = "stylesheet";
        link.href = cssURL;
        document.head.append(link);
      }
      const { mount } = await import(`../assets/examples/${block.ref}/view.js`);
      instances.push(await mount(content));
    } else {
      content.classList.add("placeholder");
      content.style.minHeight = (block.height || 200) + "px";
      content.textContent = viewing ? "図の準備中" : "制作予約: " + block.id;
    }
    if (!viewing) {
      const controls = element("div");
      controls.className = "controls";
      section.append(controls);
      controls.append(
        button("上へ", () => move(block, -1)),
        button("下へ", () => move(block, 1)),
        button(block.layout === "half" ? "全幅にする" : "左右に並べる", () => {
          change(
            () => (block.layout = block.layout === "half" ? "full" : "half"),
          );
          requestRender();
        }),
        button("削除", () => {
          change(() => (doc.blocks = doc.blocks.filter((b) => b !== block)));
          requestRender();
        }),
      );
      if (block.type === "image") {
        field(controls, "画像URL", block.src, (v) => (block.src = v));
        field(controls, "代替説明", block.alt, (v) => (block.alt = v));
      }
      if (["interactive", "reservation"].includes(block.type)) {
        const select = element("select");
        select.append(element("option", "未実装"));
        select.firstChild.value = "";
        for (const id of examples) {
          const opt = element("option", id);
          opt.value = id;
          select.append(opt);
        }
        select.value = block.ref || "";
        select.setAttribute("aria-label", "実装参照");
        select.onchange = () => {
          change(() => {
            block.ref = select.value;
            block.type = select.value ? "interactive" : "reservation";
            block.state = select.value ? "ready" : "planned";
          });
          requestRender();
        };
        controls.append(select);
        field(
          controls,
          "制作指示（閲覧には非表示）",
          block.instructions,
          (v) => (block.instructions = v),
          true,
        );
        field(
          controls,
          "想定高さ",
          block.height || 200,
          (v) =>
            (block.height = Math.max(100, Math.min(1000, Number(v) || 200))),
        );
      }
    }
  }
  await SiteMath.render(root);
}
function move(block, delta) {
  const i = doc.blocks.indexOf(block),
    j = i + delta;
  if (j < 0 || j >= doc.blocks.length) return;
  change(
    () => ([doc.blocks[i], doc.blocks[j]] = [doc.blocks[j], doc.blocks[i]]),
  );
  requestRender();
}
$("#add").onclick = () => {
  change(() =>
    doc.blocks.push({
      id: crypto.randomUUID(),
      type: $("#kind").value,
      text: "",
      layout: "full",
      state: "planned",
      instructions: "",
      height: 200,
    }),
  );
  requestRender();
};
$("#undo").onclick = () => {
  if (history.length) {
    doc = history.pop();
    dirty = true;
    status("未保存");
    requestRender();
  }
};
$("#mode").onclick = () => {
  viewing = !viewing;
  requestRender();
  if (viewing && doc.blocks.some((b) => b.type === "reservation"))
    status("未完成の制作予約があります。公開用ではありません。");
};
$("#save").onclick = async () => {
  const data = JSON.stringify(doc, null, 2);
  try {
    if (window.showSaveFilePicker) {
      const handle = await showSaveFilePicker({
        suggestedName: "lesson.json",
        types: [
          { description: "教材", accept: { "application/json": [".json"] } },
        ],
      });
      const writable = await handle.createWritable();
      await writable.write(data);
      await writable.close();
      dirty = false;
      status("ファイルに保存しました");
    } else {
      const url = URL.createObjectURL(
        new Blob([data], { type: "application/json" }),
      );
      const a = element("a");
      a.href = url;
      a.download = "lesson.json";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      status("JSONを書き出しました。ダウンロード先を確認してください");
    }
  } catch (e) {
    status(
      e.name === "AbortError"
        ? "保存をキャンセルしました"
        : "保存失敗: " + e.message,
    );
  }
};
$("#open").onclick = () => {
  if (!dirty || confirm("未保存の変更を破棄してファイルを開きますか？"))
    $("#file").click();
};
$("#file").onchange = async (e) => {
  try {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 5e6) throw Error("ファイルは5MB以下にしてください");
    const value = JSON.parse(await file.text());
    if (
      value.version !== 1 ||
      !Array.isArray(value.blocks) ||
      value.blocks.length > 500
    )
      throw Error("対応していない教材形式");
    const ids = new Set();
    for (const b of value.blocks) {
      if (
        typeof b.id !== "string" ||
        ids.has(b.id) ||
        ![
          "heading",
          "paragraph",
          "formula",
          "image",
          "interactive",
          "reservation",
        ].includes(b.type) ||
        typeof (b.text ?? "") !== "string"
      )
        throw Error("ブロックの形式が不正です");
      ids.add(b.id);
    }
    doc = value;
    history = [];
    dirty = false;
    await requestRender();
    status("ファイルを読み込みました");
  } catch (e) {
    status("読み込み失敗: " + e.message);
  } finally {
    e.target.value = "";
  }
};
window.addEventListener("beforeunload", (e) => {
  if (dirty) {
    e.preventDefault();
    e.returnValue = "";
  }
});
await SiteMath.ready;
await requestRender();
