export const room = Object.freeze({ width: 6, height: 5 });
export const obstacles = Object.freeze([
  Object.freeze({ x: 1.8, y: 1.4, width: 1.1, height: 2.2 }),
  Object.freeze({ x: 4.2, y: 2.9, width: 1, height: 1.2 }),
]);
export const initial = Object.freeze({ x: 0.8, y: 1, r: 0.4 });
export function distanceToRectangle(x, y, rect) {
  return Math.hypot(
    Math.max(rect.x - x, 0, x - rect.x - rect.width),
    Math.max(rect.y - y, 0, y - rect.y - rect.height),
  );
}
export function isAllowed({ x, y, r }) {
  // A tolerance of 1e-10 treats floating-point representations of contact as contact.
  return (
    Math.min(x, y, room.width - x, room.height - y) > r + 1e-10 &&
    obstacles.every((o) => distanceToRectangle(x, y, o) > r + 1e-10)
  );
}
export function forbiddenGeometry(r) {
  return {
    inset: r,
    rounded: obstacles.map((o) => ({
      x: o.x - r,
      y: o.y - r,
      width: o.width + 2 * r,
      height: o.height + 2 * r,
      radius: r,
    })),
  };
}
