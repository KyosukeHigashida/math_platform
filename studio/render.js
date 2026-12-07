import { layoutPositions } from "./model.js";
import { mountExample } from "./registry.js";
import { insertRuns, mountSource, setLayout, startSource } from "./lessons.js";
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

export function breakNode(paragraph = false, owner = document) {
  const br = owner.createElement("br");
  br.setAttribute(paragraph ? "data-paragraph" : "data-line", "");
  return br;
}

export function keepBreakEditable(root) {
  root.querySelectorAll("[data-editor-tail]").forEach((node) => node.remove());
  // Range.insertNode splits text at its boundary even when its suffix is empty.
  // Chromium consumes a final BR as the caret placeholder unless there is a second BR.
  while (root.lastChild?.nodeType === 3 && !root.lastChild.length)
    root.lastChild.remove();
  if (root.lastChild?.nodeName === "BR") {
    const tail = el("br");
    tail.dataset.editorTail = "";
    root.append(tail);
  }
}

export function inline(root, nodes) {
  root.replaceChildren();
  for (const n of nodes) {
    if (n.type === "math") root.append(inlineMath(n.text));
    else if (["paragraph-break", "line-break"].includes(n.type))
      root.append(breakNode(n.type === "paragraph-break"));
    else
      root.append(
        n.type === "strong"
          ? el("strong", n.text)
          : document.createTextNode(n.text),
      );
  }
  if (!root.childNodes.length) root.append(document.createTextNode(""));
  keepBreakEditable(root);
}
// Stable nodes keep selection and unrelated interactive state intact.
export class Renderer {
  constructor(root, setup) {
    this.root = root;
    this.setup = setup;
    this.nodes = new Map();
  }
  useSource(source) {
    this.destroy();
    this.source = source;
    this.sourceGroups = new Map();
    if (!source) return;
    const slots = mountSource(source, this.root);
    for (const [index, b] of source.blocks.entries()) {
      const content = slots[index];
      content.dataset.blockId = b.id;
      const marker = document.createComment(b.id);
      content.after(marker);
      const entry = { section: content, content, marker };
      this.nodes.set(b.id, entry);
      this.setup(entry, b.id);
    }
  }
  placements(doc) {
    const result = new Map();
    if (!this.source) {
      const positions = layoutPositions(doc.blocks);
      for (const [index, block] of doc.blocks.entries())
        result.set(block.id, { parent: this.root, index, position: positions[index] });
      return result;
    }
    const runs = insertRuns(doc.blocks);
    for (const [anchor, group] of this.sourceGroups) {
      if (!runs.has(anchor)) {
        const entry = this.nodes.get(anchor);
        if (entry?.section.parentNode === group) entry.marker.before(entry.section);
        group.remove();
        this.sourceGroups.delete(anchor);
      }
    }
    for (const [anchor, blocks] of runs) {
      let group = this.sourceGroups.get(anchor);
      if (!group) {
        group = el("div");
        group.className = "lesson-extension";
        if (anchor) this.nodes.get(anchor).marker.after(group);
        else this.root.prepend(group);
        this.sourceGroups.set(anchor, group);
      }
      const anchored = this.nodes.get(anchor);
      if (anchored?.section.parentNode === group && !blocks[0].slot)
        anchored.marker.before(anchored.section);
      const positions = layoutPositions(blocks);
      for (const [index, b] of blocks.entries())
        result.set(b.id, { parent: group, index, position: positions[index] });
    }
    return result;
  }
  async update(doc, viewing = false) {
    const live = new Set(doc.blocks.map((b) => b.id));
    for (const [id, entry] of this.nodes)
      if (!live.has(id)) {
        entry.instance?.destroy();
        entry.section.remove();
        this.nodes.delete(id);
      }
    const placement = this.placements(doc);
    for (const b of doc.blocks) {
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
      const place = placement.get(b.id);
      if (place) {
        const { parent, index, position } = place;
        const current = parent.children[index];
        if (current !== section) parent.insertBefore(section, current || null);
        setLayout(section, content, b, position);
      } else if (b.slot) {
        for (const property of ["grid-row", "grid-column", "margin-block", "max-width", "margin-inline"])
          section.style.removeProperty(property);
      }
      section.classList.toggle("published-slot", Boolean(b.slot && place));
      section.dataset.blockType = b.type;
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
          const math = b.slot ? content : el("div");
          math.dataset.tex = b.text || "";
          math.dataset.display = "true";
          math.dataset.inlineMath = b.text || "";
          math.tabIndex = 0;
          math.classList.add("inline-math");
          math.setAttribute("role", "button");
          math.setAttribute("aria-label", "独立数式を編集");
          if (!b.slot) content.append(math);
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
      if (["heading", "paragraph"].includes(b.type))
        content.setAttribute("aria-label", b.type === "heading" ? "見出しを編集" : "本文を編集");
      for (const math of content.querySelectorAll("[data-inline-math]"))
        math.tabIndex = viewing ? -1 : 0;
      if (b.slot && b.type === "formula") content.tabIndex = viewing ? -1 : 0;
    }
    if (this.source && !this.sourceInstances) {
      await SiteMath.render(this.root);
      this.sourceInstances = await startSource(this.source, this.root);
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
    for (const instance of this.sourceInstances ?? []) instance.destroy();
    this.sourceInstances = null;
    this.source = null;
    this.root.className = "article";
    this.root.replaceChildren();
  }
}
