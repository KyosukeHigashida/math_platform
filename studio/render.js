import { layoutPositions } from "./model.js";
import { mountExample } from "./registry.js";
export function el(tag, text) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  return node;
}
export function inlineMath(tex) {
  const span = el("span");
  span.dataset.inlineMath = tex;
  span.dataset.tex = tex;
  span.className = "inline-math";
  span.contentEditable = "false";
  span.tabIndex = 0;
  span.setAttribute("role", "button");
  span.setAttribute("aria-label", "数式を編集: " + tex);
  return span;
}

function inline(root, nodes) {
  root.replaceChildren();
  for (const n of nodes) {
    if (n.type === "math") root.append(inlineMath(n.text));
    else
      root.append(
        n.type === "strong"
          ? el("strong", n.text)
          : document.createTextNode(n.text),
      );
  }
  if (!root.childNodes.length) root.append(document.createTextNode(""));
}
// Stable nodes keep selection and unrelated interactive state intact.
export class Renderer {
  constructor(root, setup) {
    this.root = root;
    this.setup = setup;
    this.nodes = new Map();
  }
  async update(doc, viewing = false) {
    const live = new Set(doc.blocks.map((b) => b.id));
    for (const [id, entry] of this.nodes)
      if (!live.has(id)) {
        entry.instance?.destroy();
        entry.section.remove();
        this.nodes.delete(id);
      }
    const positions = layoutPositions(doc.blocks);
    for (const [index, b] of doc.blocks.entries()) {
      let entry = this.nodes.get(b.id);
      if (!entry) {
        const section = el("section");
        section.className = "block";
        section.dataset.blockId = b.id;
        const content = el(b.type === "heading" ? "h2" : "div");
        content.className = "content";
        section.append(content);
        entry = { section, content };
        this.nodes.set(b.id, entry);
        this.setup(entry, b.id);
      }
      const { section, content } = entry;
      content.classList.toggle(
        "textual",
        ["heading", "paragraph"].includes(b.type),
      );
      const current = this.root.children[index];
      if (current !== section) this.root.insertBefore(section, current || null);
      const { row, column, span } = positions[index];
      section.dataset.blockType = b.type;
      section.style.gridRow = row;
      section.style.gridColumn = `${column} / span ${span}`;
      section.style.marginBlock = (b.space ?? 16) + "px";
      content.style.maxWidth = (b.width ?? 100) + "%";
      content.style.marginInline = "auto";
      const signature = JSON.stringify([
        b.type,
        b.content,
        b.text,
        b.src,
        b.alt,
        b.ref,
        b.height,
      ]);
      if (entry.signature !== signature) {
        entry.signature = signature;
        if (["heading", "paragraph"].includes(b.type)) {
          inline(content, b.content);
          await SiteMath.render(content);
        } else if (b.type === "formula") {
          content.replaceChildren();
          const math = el("div");
          math.dataset.tex = b.text || "";
          math.dataset.display = "true";
          math.dataset.inlineMath = b.text || "";
          math.tabIndex = 0;
          math.className = "inline-math";
          math.setAttribute("role", "button");
          math.setAttribute("aria-label", "独立数式を編集");
          content.append(math);
          await SiteMath.render(content);
        } else if (b.type === "interactive") {
          if (entry.ref !== b.ref) {
            entry.instance?.destroy();
            entry.instance = null;
            content.replaceChildren();
            entry.instance = await mountExample(content, b.ref);
            entry.ref = b.ref;
          }
        } else {
          entry.instance?.destroy();
          entry.instance = null;
          entry.ref = null;
          content.replaceChildren();
          if (b.type === "image") {
            const img = el("img");
            if (
              /^(https?:\/\/|data:image\/(png|jpeg|webp);base64,)/.test(
                b.src || "",
              )
            )
              img.src = b.src;
            img.alt = b.alt || "";
            content.append(img);
          } else {
            const placeholder = el("div", "制作予約 — 図の準備中");
            placeholder.className = "placeholder";
            placeholder.style.minHeight = (b.height ?? 240) + "px";
            content.append(placeholder);
          }
        }
      }
      content.contentEditable =
        !viewing && ["heading", "paragraph"].includes(b.type)
          ? "true"
          : "false";
      content.setAttribute(
        "aria-label",
        b.type === "heading" ? "見出しを編集" : "本文を編集",
      );
    }
  }
  acknowledge(id, b) {
    const e = this.nodes.get(id);
    if (e)
      e.signature = JSON.stringify([
        b.type,
        b.content,
        b.text,
        b.src,
        b.alt,
        b.ref,
        b.height,
      ]);
  }
  destroy() {
    for (const e of this.nodes.values()) {
      e.instance?.destroy();
      e.section.remove();
    }
    this.nodes.clear();
  }
}
