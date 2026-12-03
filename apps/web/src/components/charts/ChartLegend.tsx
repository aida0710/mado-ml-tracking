import type { ChartLine } from '../../lib/metricSeries';
import { SeriesSwatch } from './SeriesSwatch';
import { useLocale } from '../../i18n/useLocale';
import { text } from '../../i18n/catalog';

/** 凡例の1項目。メトリクスの線（ChartLine）も分布の対象もこの形で渡す。 */
export type ChartLegendEntry = Pick<ChartLine, 'id' | 'label' | 'kind' | 'color' | 'dashPattern'>;

/**
 * 図の系列をボタンとして並べる。クリックで1本を隠す・出す、ホバーでプロットの中のその線を
 * 強調する。各ボタンに線の色と線種を出すので、色覚に頼らなくても線を見分けられる。
 * グループの名前には`groupSuffix`を添える。既定はメトリクスのグループの線（Runの平均）のもの。
 */
export function ChartLegend({
  lines,
  hiddenIds,
  groupSuffix = text.chartGroupSuffix,
  onToggle,
  onHighlight,
  onShowAll,
}: {
  lines: readonly ChartLegendEntry[];
  hiddenIds: ReadonlySet<string>;
  groupSuffix?: string;
  onToggle: (id: string) => void;
  onHighlight: (id: string | null) => void;
  onShowAll: () => void;
}) {
  useLocale();
  return (
    <div className="chart-legend" role="group" aria-label={text.chartLegend}>
      {lines.map((line) => (
        <button
          key={line.id}
          type="button"
          className="chart-legend-item"
          title={line.label}
          aria-pressed={!hiddenIds.has(line.id)}
          onClick={() => onToggle(line.id)}
          onMouseEnter={() => onHighlight(line.id)}
          onMouseLeave={() => onHighlight(null)}
          onFocus={() => onHighlight(line.id)}
          onBlur={() => onHighlight(null)}
        >
          <SeriesSwatch color={line.color} dashPattern={line.dashPattern} kind={line.kind} />
          <span className="chart-legend-label">
            {line.label}
            {line.kind === 'group' && groupSuffix}
          </span>
        </button>
      ))}
      {hiddenIds.size > 0 && (
        <button type="button" className="button small" onClick={onShowAll}>
          {text.chartShowAllSeries}
        </button>
      )}
    </div>
  );
}
