export const motions = Object.freeze(
  [
    { id: "f_1", name: "一定の速さ", tex: "f_1(t)=t", value: (t) => t },
    { id: "f_2", name: "加速する", tex: "f_2(t)=t^2", value: (t) => t * t },
    {
      id: "f_3",
      name: "途中で止まる",
      tex: "f_3(t)=\\min(2t,1)",
      value: (t) => Math.min(2 * t, 1),
    },
    {
      id: "f_4",
      name: "出発点に戻る",
      tex: "f_4(t)=4t(1-t)",
      value: (t) => 4 * t * (1 - t),
    },
  ].map(Object.freeze),
);
export function sample(motion, steps = 80) {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    return [t, motion.value(t)];
  });
}
