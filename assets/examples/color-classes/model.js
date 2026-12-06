export const colors = Object.freeze(
  [
    { id: "a", color: "#a36e75", group: "中" },
    { id: "b", color: "#648a92", group: "中" },
    { id: "c", color: "#f3d6a0", group: "明" },
    { id: "d", color: "#bde2cf", group: "明" },
    { id: "e", color: "#303e57", group: "暗" },
  ].map(Object.freeze),
);
export function groups(precise) {
  return precise
    ? colors.map((c) => ({ name: c.id, ids: [c.id] }))
    : ["中", "明", "暗"].map((name) => ({
        name,
        ids: colors.filter((c) => c.group === name).map((c) => c.id),
      }));
}
