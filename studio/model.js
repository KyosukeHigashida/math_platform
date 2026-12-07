export function draftTitle(doc) {
  for (const block of doc.blocks ?? []) {
    if (block?.type !== "heading") continue;
    const text = Array.isArray(block.content) ? block.content
      .filter((node) => ["text", "strong"].includes(node?.type))
      .map((node) => node.text).join("") : block.text;
    if (typeof text === "string" && text.trim()) return text.trim().replace(/\s+/g, " ").slice(0, 160);
  }
  return "";
}

export const MAX_BLOCKS = 500;
export const MAX_INLINE = 10000;
export const clone = (value) => structuredClone(value);
export function parseText(text = "") {
  const result = [];
  let last = 0;
  for (const m of text.matchAll(/\\\((.*?)\\\)|\*\*(.*?)\*\*/gs)) {
    if (m.index > last)
      result.push({ type: "text", text: text.slice(last, m.index) });
    result.push({
      type: m[1] !== undefined ? "math" : "strong",
      text: m[1] ?? m[2],
    });
    last = m.index + m[0].length;
  }
  if (last < text.length) result.push({ type: "text", text: text.slice(last) });
  return result.length ? result : [{ type: "text", text: "" }];
}
export function migrate(value) {
  if (
    !value ||
    ![1, 2].includes(value.version) ||
    !Array.isArray(value.blocks) ||
    value.blocks.length > MAX_BLOCKS
  )
    throw Error("対応していない原稿形式");
  const doc = clone(value),
    ids = new Set();
  for (const b of doc.blocks) {
    if (
      typeof b?.id !== "string" ||
      !b.id ||
      ids.has(b.id) ||
      ![
        "heading",
        "paragraph",
        "formula",
        "image",
        "interactive",
        "reservation",
      ].includes(b.type)
    )
      throw Error("ブロックの形式が不正");
    if (b.slot !== undefined && (!doc.lesson || b.slot !== b.id))
      throw Error("既存教材の本文参照が不正");
    if (b.pairSide !== undefined && !["left", "right"].includes(b.pairSide))
      throw Error("図の配置が不正");
    ids.add(b.id);
    if (["heading", "paragraph"].includes(b.type)) {
      if (value.version === 1) b.content = parseText(b.text);
      if (
        !Array.isArray(b.content) ||
        b.content.some(
          (n) =>
            !["text", "strong", "math", "paragraph-break", "line-break"].includes(n?.type) ||
            typeof n.text !== "string",
        )
      )
        throw Error("本文の形式が不正");
      delete b.text;
    }
  }
  // Preserve the previous packing of legacy rows without changing the source file.
  let used = 0,
    group = "";
  for (const b of doc.blocks) {
    const span = layoutSpan(b);
    if (b.rowId !== undefined && typeof b.rowId !== "string")
      throw Error("行の識別子が不正");
    if (b.rowId !== undefined || span === 6) {
      b.rowId ??= "";
      used = 0;
      continue;
    }
    if (!used || used + span > 6) {
      group = b.id;
      used = 0;
    }
    b.rowId = group;
    used += span;
  }
  doc.version = 2;
  return doc;
}
export function layoutSpan(block) {
  return { half: 3, third: 2, "two-thirds": 4 }[block.layout] ?? 6;
}

export function layoutPositions(blocks) {
  let row = 0,
    used = 0,
    group = "";
  return blocks.map((b) => {
    const span = layoutSpan(b);
    if (!b.rowId || b.rowId !== group || used + span > 6) {
      row++;
      used = 0;
    }
    group = b.rowId;
    const position = { row, column: b.pairSide === "right" ? 4 :
      b.pairSide === "left" ? 1 : used + 1, span };
    used += span;
    return position;
  });
}

export function block(type = "paragraph") {
  return {
    id: crypto.randomUUID(),
    type,
    content: [{ type: "text", text: "" }],
    text: "",
    layout: "full",
    rowId: "",
    width: 100,
    space: 16,
    height: 240,
    instructions: "",
    state: "planned",
  };
}
export function newDocument() {
  const heading = block("heading");
  heading.content[0].text = "新しい数学教材";
  return { version: 2, blocks: [heading, block()] };
}
export function inlineFromDOM(root) {
  const result = [];
  function add(type, text) {
    if (!text) return;
    const last = result.at(-1);
    if (last?.type === type && type !== "math") last.text += text;
    else result.push({ type, text });
  }
  function walk(node, strong = false) {
    if (node.nodeType === 3) {
      add(strong ? "strong" : "text", node.textContent);
      return;
    }
    if (node.nodeType !== 1) return;
    if (node.dataset.inlineMath !== undefined) {
      result.push({ type: "math", text: node.dataset.inlineMath });
      return;
    }
    if (node.tagName === "BR") {
      if (!node.hasAttribute("data-editor-tail")) {
        result.push({
          type: node.hasAttribute("data-paragraph") ? "paragraph-break" : "line-break",
          text: "",
        });
      }
      return;
    }
    for (const child of node.childNodes)
      walk(child, strong || ["STRONG", "B"].includes(node.tagName));
    if (["DIV", "P"].includes(node.tagName) && node !== root) add("text", "\n");
  }
  if (root.childNodes.length === 1 && root.firstChild.nodeName === "BR" &&
      !root.firstChild.hasAttribute("data-line") && !root.firstChild.hasAttribute("data-paragraph"))
    return [{ type: "text", text: "" }];
  for (const child of root.childNodes) walk(child);
  return result.length ? result : [{ type: "text", text: "" }];
}
