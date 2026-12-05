import { Fragment } from 'react';
import { splitMetricNameAtSeparators } from '../lib/metricNameSegments';

/**
 * メトリクス名を、区切り（. _ / -）の直後で折り返せるように書く。表の見出しが空白の無い長い名前で
 * 広がって表をはみ出させたり、途中で切れたりしないようにする。全体はtitleで読める。
 */
export function MetricNameWithBreaks({ name }: { name: string }) {
  return (
    <span title={name}>
      {splitMetricNameAtSeparators(name).map((segment, index) => (
        <Fragment key={index}>
          {index > 0 && <wbr />}
          {segment}
        </Fragment>
      ))}
    </span>
  );
}
