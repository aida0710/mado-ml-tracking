/**
 * 推移に出すstepを選ぶ。stepの数が`maxSteps`以下ならすべて、超えたら最初と最後を必ず含めて
 * 等間隔に`maxSteps`個を選ぶ（`sampled: true`）。`steps`はstep順で、`maxSteps`は2以上。
 */
export function selectHistorySteps(
  steps: readonly number[],
  maxSteps: number,
): { steps: number[]; sampled: boolean } {
  if (steps.length <= maxSteps) return { steps: [...steps], sampled: false };
  if (maxSteps < 2) throw new Error('maxSteps must be 2 or more to keep the first and last steps');
  // 間隔は(steps.length-1)/(maxSteps-1)で1より大きいので、丸めても同じ位置を2度選ばない。
  const interval = (steps.length - 1) / (maxSteps - 1);
  return {
    steps: Array.from({ length: maxSteps }, (_, index) => steps[Math.round(index * interval)]!),
    sampled: true,
  };
}
