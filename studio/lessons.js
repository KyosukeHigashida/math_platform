// Only the two published source lessons may supply structural markup.
// A draft stores editable slots and new blocks. It cannot supply scripts or HTML.
import { inlineFromDOM, layoutPositions } from "./model.js";
import { examples, mountExample } from "./registry.js";

const ids = ["fibers", "sets"];
const site = new URL("../", import.meta.url);
const slotSelector = [
  "h1", "h2", "h3", "p", "aside.lesson-note", "figcaption", "dt",
  ".definition > span", ".small-note", "div[data-display=true]",
].join(",");

function sourceSlots(main) {
  return [...main.querySelectorAll(slotSelector)].filter((node) =>
    !node.closest("nav, noscript, .fiber-result, [data-example]") &&
    [...node.children].every((child) =>
      child.matches("strong, span[data-tex]") && !child.children.length),
  );
}

function readBlock(node, index) {
  const type = node.hasAttribute("data-display") ? "formula" :
    /^H[1-3]$/.test(node.tagName) ? "heading" : "paragraph";
  const id = `source-${index + 1}`;
  const b = { id, slot: id, type };
  if (type === "formula") b.text = node.dataset.tex;
  else {
    const source = node.cloneNode(true);
    source.querySelectorAll("[data-tex]").forEach((math) => {
      math.dataset.inlineMath = math.dataset.tex;
    });
    b.content = inlineFromDOM(source);
  }
  return b;
}

export async function lessonSource(id) {
  if (!ids.includes(id)) throw Error("対応していない教材です。");
  const response = await fetch(new URL(`./lessons/${id}.html`, import.meta.url), { cache: "no-cache" });
  if (!response.ok) throw Error("元の教材を読み込めませんでした。");
  const html = await response.text();
  const sha = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(html));
  const revision = [...new Uint8Array(sha)].map((n) => n.toString(16).padStart(2, "0")).join("");
  const parsed = new DOMParser().parseFromString(html, "text/html");
  const main = parsed.querySelector("main");
  const blocks = sourceSlots(main).map(readBlock);
  return {
    id, revision, parsed, blocks,
    draft: () => ({ version: 2, lesson: id, sourceRevision: revision, blocks: structuredClone(blocks) }),
    validate(doc) {
      const slots = doc.blocks.filter((b) => b.slot !== undefined);
      if (doc.sourceRevision !== revision || slots.length !== blocks.length ||
          slots.some((b, i) => b.id !== blocks[i].id || b.slot !== blocks[i].slot || b.type !== blocks[i].type))
        throw Error("元の教材が変わったか、原稿の参照が壊れています。元の教材と原稿を確認してください。");
    },
  };
}

export function setLayout(section, content, b, position) {
  section.style.gridRow = position.row;
  section.style.gridColumn = `${position.column} / span ${position.span}`;
  section.style.marginBlock = `${b.space ?? 16}px`;
  content.style.maxWidth = `${b.width ?? 100}%`;
  content.style.marginInline = "auto";
}

export function insertRuns(blocks) {
  const runs = new Map();
  let anchor = null;
  for (const b of blocks) {
    if (b.slot) anchor = b.slot;
    else {
      if (!runs.has(anchor)) runs.set(anchor, []);
      runs.get(anchor).push(b);
    }
  }
  for (const b of blocks) {
    if (b.slot && b.rowId && runs.get(b.slot)?.[0]?.rowId === b.rowId)
      runs.get(b.slot).unshift(b);
  }
  return runs;
}

export function mountSource(source, root) {
  const main = source.parsed.querySelector("main").cloneNode(true);
  const slots = sourceSlots(main);
  if (source.id === "sets") {
    const href = new URL("assets/sets.css", site).href;
    if (![...document.styleSheets].some((sheet) => sheet.href === href) &&
        !document.head.querySelector('link[data-sets-lesson]')) {
      const css = document.createElement("link");
      css.rel = "stylesheet";
      css.href = href;
      css.dataset.setsLesson = "";
      document.head.append(css);
    }
  }
  main.querySelectorAll("script, link, noscript").forEach((tag) => tag.remove());
  main.querySelectorAll("a[href]:not([href^='#'])").forEach((a) => {
    a.href = new URL(a.getAttribute("href"), site).href;
  });
  root.className = `${main.className} source-lesson`;
  root.replaceChildren(...main.childNodes);
  return slots;
}

export async function startSource(source, root) {
  if (source.id === "fibers") {
    const { mountFibers } = await import("../assets/fibers.js");
    await mountFibers(root);
    return [];
  }
  const { mountSetArrangement } = await import("../assets/sets.js");
  await mountSetArrangement(root);
  return Promise.all([...root.querySelectorAll("[data-example]")].map(
    (figure) => mountExample(figure, figure.dataset.example),
  ));
}

function appendInline(owner, root, nodes) {
  for (const n of nodes) {
    if (n.type === "text") root.append(owner.createTextNode(n.text));
    else if (n.type === "strong") {
      const strong = owner.createElement("strong");
      strong.textContent = n.text;
      root.append(strong);
    } else if (n.type === "math") {
      const math = owner.createElement("span");
      math.dataset.tex = n.text;
      root.append(math);
    } else {
      const br = owner.createElement("br");
      if (n.type === "paragraph-break") br.dataset.paragraph = "";
      root.append(br);
    }
  }
}

function appendBlocks(owner, parent, blocks, bySlot) {
  const positions = layoutPositions(blocks);
  for (const [index, b] of blocks.entries()) {
    if (b.slot) {
      const original = bySlot.get(b.slot);
      parent.append(original);
      setLayout(original, original, b, positions[index]);
      original.classList.add("published-slot");
      continue;
    }
    const section = owner.createElement("section");
    const content = owner.createElement(b.type === "heading" ? "h2" : "div");
    content.className = "published-block-content";
    section.append(content);
    parent.append(section);
    setLayout(section, content, b, positions[index]);
    if (["heading", "paragraph"].includes(b.type)) {
      content.classList.add("published-text");
      appendInline(owner, content, b.content);
    } else if (b.type === "formula") {
      content.dataset.tex = b.text;
      content.dataset.display = "true";
    } else if (b.type === "image") {
      if (!/^(https?:\/\/|data:image\/(png|jpeg|webp);base64,)/.test(b.src ?? ""))
        throw Error("画像のURLを確認してください。");
      const img = owner.createElement("img");
      img.setAttribute("src", b.src);
      img.alt = b.alt || "";
      content.append(img);
    } else if (b.type === "interactive") {
      if (!Object.hasOwn(examples, b.ref)) throw Error("実装が見つからない図があります。");
      owner.head.append(stylesheet(owner, `assets/examples/${b.ref}/style.css`));
      content.id = `published-figure-${owner.querySelectorAll("[data-published-figure]").length + 1}`;
      content.dataset.publishedFigure = "";
      const script = owner.createElement("script");
      script.type = "module";
      script.textContent =
        `import { mount } from "./assets/examples/${b.ref}/view.js";\n` +
        `mount(document.getElementById(${JSON.stringify(content.id)})).catch(console.error);`;
      section.append(script);
    }
  }
}
function stylesheet(owner, path) {
  const link = owner.createElement("link");
  link.rel = "stylesheet";
  link.setAttribute("href", path);
  return link;
}

export function publication(doc, source) {
  if (doc.blocks.some((b) => b.type === "reservation" || (b.type === "interactive" && !b.ref)))
    throw Error("制作予約が残っています。公開用に書き出すには図を実装するか予約を取り除いてください。");
  if (doc.blocks.some((b) => b.type === "formula" && !b.text?.trim()))
    throw Error("空の独立数式が残っています。");
  if (source) source.validate(doc);
  const owner = source
    ? source.parsed.cloneNode(true)
    : new DOMParser().parseFromString(
      '<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>数学教材</title><link rel="stylesheet" href="assets/style.css"><script src="assets/math.js" defer></script></head><body><main class="article"></main></body></html>',
      "text/html",
    );
  const main = owner.querySelector("main");
  const bySlot = new Map();
  if (source) {
    const originals = sourceSlots(main);
    const originalBlocks = source.blocks;
    for (const [index, b] of doc.blocks.filter((entry) => entry.slot).entries()) {
      const node = originals[index];
      bySlot.set(b.slot, node);
      const original = originalBlocks[index];
      if (b.type === "formula") node.dataset.tex = b.text;
      else if (JSON.stringify(b.content) !== JSON.stringify(original.content)) {
        node.replaceChildren();
        node.classList.add("published-text");
        appendInline(owner, node, b.content);
      }
    }
  } else {
    const title = doc.blocks.find((b) => b.type === "heading")?.content
      .filter((n) => n.type === "text" || n.type === "strong").map((n) => n.text).join("");
    if (title?.trim()) owner.title = title;
  }
  owner.head.append(stylesheet(owner, "assets/lesson-extension.css"));
  for (const [slot, blocks] of insertRuns(doc.blocks)) {
    const group = owner.createElement("div");
    group.className = "lesson-extension";
    const anchor = bySlot.get(slot);
    if (anchor) anchor.after(group);
    else main.prepend(group);
    appendBlocks(owner, group, blocks, bySlot);
  }
  return "<!doctype html>\n" + owner.documentElement.outerHTML + "\n";
}
