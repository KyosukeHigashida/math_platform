// Array index is disk size minus one; entries are peg indices.
export function states(n) {
  if (!Number.isInteger(n) || n < 1 || n > 3)
    throw new RangeError("Use one to three disks");
  let result = [[]];
  for (let i = 0; i < n; i++)
    result = result.flatMap((s) => [0, 1, 2].map((p) => [...s, p]));
  return result;
}
export const key = (s) => s.join("");
export function moves(state) {
  const top = [0, 1, 2].map((p) => state.indexOf(p));
  const result = [];
  for (let from = 0; from < 3; from++)
    if (top[from] >= 0)
      for (let to = 0; to < 3; to++)
        if (to !== from && (top[to] === -1 || top[from] < top[to])) {
          const next = [...state];
          next[top[from]] = to;
          result.push(next);
        }
  return result;
}
export function edges(n) {
  return states(n)
    .flatMap((s) => moves(s).map((t) => [key(s), key(t)]))
    .filter(([a, b]) => a < b);
}
export function shortestDistance(start, goal) {
  const pending = [[start, 0]],
    seen = new Set([key(start)]);
  for (let i = 0; i < pending.length; i++) {
    const [s, d] = pending[i];
    if (key(s) === key(goal)) return d;
    for (const t of moves(s))
      if (!seen.has(key(t))) {
        seen.add(key(t));
        pending.push([t, d + 1]);
      }
  }
  return Infinity;
}
