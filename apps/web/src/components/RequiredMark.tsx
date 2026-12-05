/**
 * 必須の欄のラベルの後ろに付ける印。読み上げでは入力の`required`が必須と伝えるので、印は読ませない。
 */
export function RequiredMark() {
  return (
    <span className="required" aria-hidden="true">
      {' '}
      *
    </span>
  );
}
