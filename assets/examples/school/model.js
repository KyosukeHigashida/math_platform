// Fictional entities; no layout or DOM belongs to this model.
export const categories = Object.freeze({
  students: {
    title: "生徒",
    prefix: "s",
    count: 6,
    question: "人数を数え、活動の班を考える。",
  },
  teachers: {
    title: "教員",
    prefix: "t",
    count: 3,
    question: "科目の担当を考える。担当関係は別に必要。",
  },
  subjects: {
    title: "科目",
    prefix: "q",
    count: 4,
    question: "時間割を考える。曜日や時限との対応は別に必要。",
  },
  rooms: {
    title: "教室",
    prefix: "c",
    count: 5,
    question: "教室の割当を考える。定員や空き時間は別に必要。",
  },
});
export function entities(category) {
  const data = categories[category];
  if (!data) throw new RangeError("Unknown school category");
  return Array.from(
    { length: data.count },
    (_, i) => `${data.prefix}_${i + 1}`,
  );
}
export function setFormula(category) {
  return `\\{${entities(category).join(",")}\\}`;
}
