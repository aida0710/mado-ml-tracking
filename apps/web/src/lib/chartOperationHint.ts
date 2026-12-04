/** 図に重ねて出す操作の説明。`keyboard`はキーの操作、`zoom`はドラッグでの拡大。 */
export type ChartOperationHint = 'keyboard' | 'zoom';

/**
 * 図を操作しようとしている間（フォーカスかポインタがある間）だけ出す操作の説明。どの図にも同じ文を
 * 出し続けると、図の数だけ繰り返しになる。キーボードのフォーカスがあればキーの説明を優先する。
 * ズームしている間は、図の下に［ズームを戻す］が出ているので、ドラッグの説明は出さない。
 */
export function chartOperationHintFor({
  isFocused,
  isHovered,
  isZoomed,
}: {
  isFocused: boolean;
  isHovered: boolean;
  isZoomed: boolean;
}): ChartOperationHint | null {
  if (isFocused) return 'keyboard';
  if (isHovered && !isZoomed) return 'zoom';
  return null;
}
