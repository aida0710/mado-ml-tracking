import { Fragment } from 'react';
import { splitAtKeySeparators } from '../lib/metricKeyLabel';

/**
 * メトリクスなどのキーを、区切り（. _ / -）の直後で折り返せるように出す。ブラウザはキーを1つの
 * 長い語として扱い、区切りの前後で折り返さないため、区切りの後に<wbr>を置く。
 */
export function BreakableKey({ text }: { text: string }) {
  return (
    <>
      {splitAtKeySeparators(text).map((piece, index) => (
        // 同じ断片が並ぶことがある（`a_a_`）ので位置で区別する。並びはtextだけで決まる。
        <Fragment key={index}>
          {index > 0 && <wbr />}
          {piece}
        </Fragment>
      ))}
    </>
  );
}
