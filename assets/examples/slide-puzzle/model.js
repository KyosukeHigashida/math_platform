export const initial = Object.freeze([1, 2, 0, 3]);
export const key = (state) => state.join("");
export function legalMoves(state) {
  const z = state.indexOf(0);
  return state
    .map((_, i) => i)
    .filter(
      (i) => Math.abs((i >> 1) - (z >> 1)) + Math.abs((i % 2) - (z % 2)) === 1,
    );
}
export function move(state, index) {
  if (!legalMoves(state).includes(index)) return [...state];
  const next = [...state],
    z = next.indexOf(0);
  [next[z], next[index]] = [next[index], next[z]];
  return next;
}
export function permutations(items = [0, 1, 2, 3]) {
  return items.length
    ? items.flatMap((v, i) =>
        permutations(items.filter((_, j) => i !== j)).map((p) => [v, ...p]),
      )
    : [[]];
}
export function reachable(start = initial) {
  const seen = new Set([key(start)]),
    pending = [[...start]];
  for (let i = 0; i < pending.length; i++)
    for (const j of legalMoves(pending[i])) {
      const next = move(pending[i], j);
      if (!seen.has(key(next))) {
        seen.add(key(next));
        pending.push(next);
      }
    }
  return seen;
}
export function edges(states = permutations()) {
  return states
    .flatMap((s) => legalMoves(s).map((i) => [key(s), key(move(s, i))]))
    .filter(([a, b]) => a < b);
}
