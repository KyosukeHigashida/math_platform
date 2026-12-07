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
    value.blocks.length > 500
  )
    throw Error("対応していない原稿形式");
  const doc = clone(value),
    ids = new Set();
  for (const b of doc.blocks) {
    if (
      typeof b.id !== "string" ||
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
    ids.add(b.id);
    if (["heading", "paragraph"].includes(b.type)) {
      if (value.version === 1) b.content = parseText(b.text);
      if (
        !Array.isArray(b.content) ||
        b.content.some(
          (n) =>
            !["text", "strong", "math"].includes(n.type) ||
            typeof n.text !== "string",
        )
      )
        throw Error("本文の形式が不正");
      delete b.text;
    }
  }
  doc.version = 2;
  return doc;
}
export function block(type = "paragraph") {
  return {
    id: crypto.randomUUID(),
    type,
    content: [{ type: "text", text: "" }],
    text: "",
    layout: "full",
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
      add("text", "\n");
      return;
    }
    for (const child of node.childNodes)
      walk(child, strong || ["STRONG", "B"].includes(node.tagName));
    if (["DIV", "P"].includes(node.tagName) && node !== root) add("text", "\n");
  }
  for (const child of root.childNodes) walk(child);
  return result.length ? result : [{ type: "text", text: "" }];
}
