import { inlineFromDOM } from "./model.js";

const size = (nodes) => nodes.reduce(
  (total, node) => total + (["text", "strong"].includes(node.type) ? node.text.length : 1),
  0,
);

export function readSelection(root) {
  const selection = root.ownerDocument.getSelection();
  if (!selection?.rangeCount) return null;
  const range = selection.getRangeAt(0);
  if (![range.startContainer, range.endContainer].every((node) => root.contains(node))) return null;

  const prefix = root.ownerDocument.createRange();
  prefix.selectNodeContents(root);
  const offset = (node, index) => {
    prefix.setEnd(node, index);
    return size(inlineFromDOM(prefix.cloneContents()));
  };
  return {
    start: offset(range.startContainer, range.startOffset),
    end: offset(range.endContainer, range.endOffset),
  };
}

export function rangeAt(root, saved) {
  const range = root.ownerDocument.createRange();
  function point(offset) {
    let last = [root, 0];
    function scan(parent) {
      for (const [index, node] of [...parent.childNodes].entries()) {
        if (node.nodeType === 3) {
          if (offset <= node.length) return [node, offset];
          offset -= node.length;
          last = [node, node.length];
        } else if (node.nodeType === 1 && !node.hasAttribute("data-editor-tail")) {
          if (node.hasAttribute("data-inline-math") || node.nodeName === "BR") {
            if (!offset) return [parent, index];
            offset--;
            last = [parent, index + 1];
            if (!offset) return last;
          } else {
            const found = scan(node);
            if (found) return found;
          }
        }
      }
      return null;
    }
    return scan(root) ?? last;
  }
  if (!saved) {
    range.selectNodeContents(root);
    range.collapse(false);
  } else {
    range.setStart(...point(saved.start));
    range.setEnd(...point(saved.end));
  }
  return range;
}

export function selectRange(root, range, focus = true) {
  if (focus) root.focus({ preventScroll: true });
  const selection = root.ownerDocument.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
}
