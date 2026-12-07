// The same panel nodes are hosted in side rails or in an accessible modal drawer.
export function setupPanels(onOpen) {
  const wide = matchMedia("(min-width: 1200px)");
  const drawer = document.querySelector("#studio-drawer");
  const panels = new Map(
    ["manuscripts", "inspector"].map((id) => [
      id,
      {
        element: document.getElementById(id),
        rail: document.getElementById(id + "-rail"),
        toggle: document.getElementById(id + "-toggle"),
      },
    ]),
  );
  let activeDrawer;
  function close(id, returnFocus = true) {
    const panel = panels.get(id);
    if (!panel || panel.element.hidden) return;
    if (activeDrawer === id) {
      activeDrawer = undefined;
      drawer.close();
      panel.rail.append(panel.element);
    }
    panel.element.hidden = true;
    panel.toggle.setAttribute("aria-expanded", "false");
    if (returnFocus) panel.toggle.focus({ preventScroll: true });
  }
  function open(id) {
    const panel = panels.get(id);
    if (!panel.element.hidden) return;
    panel.element.hidden = false;
    panel.toggle.setAttribute("aria-expanded", "true");
    if (!wide.matches) {
      activeDrawer = id;
      drawer.dataset.side = id;
      drawer.setAttribute(
        "aria-labelledby",
        panel.element.getAttribute("aria-labelledby"),
      );
      drawer.append(panel.element);
      drawer.showModal();
    }
    panel.element.querySelector("button").focus({ preventScroll: true });
    onOpen?.(id);
  }
  for (const [id, panel] of panels) {
    panel.toggle.onclick = () => (panel.element.hidden ? open(id) : close(id));
    panel.element.querySelector("[data-close-panel]").onclick = () => close(id);
  }
  drawer.addEventListener("cancel", (event) => {
    event.preventDefault();
    close(activeDrawer);
  });
  wide.addEventListener("change", () => {
    for (const id of panels.keys()) close(id, false);
  });
  const stack = document.querySelector(".studio-controls");
  new ResizeObserver(() => {
    document.documentElement.style.setProperty(
      "--studio-bar-height",
      stack.offsetHeight + "px",
    );
  }).observe(stack);
  return { open, close, usesDrawer: () => !wide.matches };
}
