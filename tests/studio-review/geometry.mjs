export async function measure(page, state) {
  return page.evaluate((state) => {
    const rect = (el) => {
      const { x, y, width, height } = el.getBoundingClientRect();
      return { x, y: y + scrollY, width, height };
    };
    const overlap = (a, b) =>
      Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) *
      Math.max(
        0,
        Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y),
      );
    const article = document.querySelector("#document");
    const blocks = [...article.querySelectorAll(":scope > .block")].map(
      (el) => ({ id: el.dataset.blockId, ...rect(el) }),
    );
    const figures = [...article.querySelectorAll("[data-ready=true]")].map(
      (el) => ({
        id: el.closest("[data-block-id]").dataset.blockId,
        ...rect(el),
        overflowX: Math.max(0, el.scrollWidth - el.clientWidth),
        clippedSVGs: [...el.querySelectorAll("svg[viewBox]")].filter((svg) => {
          const outer = svg.getBoundingClientRect();
          const box = el.getBoundingClientRect();
          return (
            outer.width > 0 &&
            (outer.left < box.left - 2 ||
              outer.right > box.right + 2 ||
              outer.bottom > box.bottom + 2)
          );
        }).length,
      }),
    );
    const controls = [
      ...document.querySelectorAll(
        "header button, #tools button, #tools select",
      ),
    ]
      .filter((el) => el.getClientRects().length)
      .map(rect);
    const header = rect(document.querySelector("header"));
    const toolbar = rect(document.querySelector("#tools"));
    const computed = getComputedStyle(document.querySelector("#tools"));
    const pairs = (items) =>
      items.flatMap((a, i) => items.slice(i + 1).map((b) => overlap(a, b)));
    const dialog = document.querySelector("#formula-dialog[open]");
    const panels = [
      ...document.querySelectorAll(".studio-panel:not([hidden])"),
    ].map((panel) => ({
      id: panel.id,
      ...rect(panel),
      overlapWithArticle: overlap(rect(panel), rect(article)),
      presentation: panel.closest("dialog") ? "drawer" : "rail",
    }));
    const scrollableMath = [...article.querySelectorAll(".inline-math")]
      .filter((math) => math.scrollWidth > math.clientWidth + 1)
      .map((math) => ({
        width: math.clientWidth,
        contentWidth: math.scrollWidth,
        overflow: getComputedStyle(math).overflowX,
      }));
    const dialogBox = dialog?.getBoundingClientRect();
    return {
      state,
      viewportWidth: innerWidth,
      viewportHeight: innerHeight,
      overflowX: Math.max(0, document.documentElement.scrollWidth - innerWidth),
      article: rect(article),
      blocks,
      figures,
      header,
      toolbar,
      panels,
      scrollableMath,
      titleFits: document.querySelector("#draft-title").clientWidth > 0,
      toolbarOverlap: overlap(header, toolbar),
      toolbarTop: computed.top,
      toolbarPosition: computed.position,
      maxBlockOverlap: Math.max(0, ...pairs(blocks)),
      maxControlOverlap: Math.max(0, ...pairs(controls)),
      dialogFits:
        !dialogBox ||
        (dialogBox.x >= -1 &&
          dialogBox.right <= innerWidth + 1 &&
          dialogBox.y >= -1 &&
          dialogBox.bottom <= innerHeight + 1),
    };
  }, state);
}

export function geometryIssues(data, width, state) {
  const issues = [];
  if (data.overflowX > 1)
    issues.push(`${state}: page horizontal overflow ${data.overflowX}px`);
  if (
    data.article.x < -1 ||
    data.article.x + data.article.width > width + 1 ||
    data.article.width > 821 ||
    data.article.width < Math.min(320, width - 48)
  )
    issues.push(`${state}: unexpected article width or position`);
  if (
    data.maxBlockOverlap > 1 ||
    data.maxControlOverlap > 1 ||
    data.toolbarOverlap > 1
  )
    issues.push(`${state}: overlapping blocks or controls`);
  if (data.figures.some((f) => f.overflowX > 2 || f.clippedSVGs))
    issues.push(`${state}: figure clipping`);
  if (!data.dialogFits)
    issues.push(`${state}: formula dialog exceeds viewport`);
  if (!data.titleFits)
    issues.push(`${state}: manuscript title has no display space`);
  if (
    data.panels.some(
      (panel) => panel.presentation === "rail" && panel.overlapWithArticle > 1,
    )
  )
    issues.push(`${state}: side panel covers the article`);
  if (
    data.scrollableMath.some(
      (math) => !["auto", "scroll"].includes(math.overflow),
    )
  )
    issues.push(`${state}: long formula cannot be scrolled locally`);
  return issues;
}
