export const examples = Object.freeze({
  school: "学校",
  "slide-puzzle": "スライドパズル",
  "robot-space": "ロボット",
  railway: "鉄道",
  hanoi: "ハノイの塔",
  "color-classes": "色の分類",
  "motion-functions": "運動と関数",
});
export async function mountExample(root, id) {
  if (!Object.hasOwn(examples, id)) throw Error("図の実装が見つかりません");
  const url = new URL(`../assets/examples/${id}/style.css`, import.meta.url)
    .href;
  if (![...document.querySelectorAll("link")].some((l) => l.href === url)) {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = url;
    document.head.append(link);
  }
  const { mount } = await import(`../assets/examples/${id}/view.js`);
  return mount(root);
}
