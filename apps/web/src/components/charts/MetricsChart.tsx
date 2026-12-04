import { useId, useMemo, useState, type KeyboardEvent } from 'react';
import { CartesianGrid, ComposedChart, Line, ResponsiveContainer, XAxis, YAxis } from 'recharts';
import type { MetricXRange } from '@mmt/contracts';
import { useDocumentTheme } from '@mado/design-system/react';
import type { MetricsChartProps } from './chartProps';
import { ChartDescription } from './ChartDescription';
import { ChartLegend } from './ChartLegend';
import { ChartPlotLayer, type ChartHoverPosition } from './ChartPlotLayer';
import { ChartTooltip } from './ChartTooltip';
import { MetricValueBars } from './MetricValueBars';
import { Empty } from '../Feedback';
import { CHART_MARGIN, Y_AXIS_WIDTH } from '../../lib/chartFrame';
import { chartOperationHintFor } from '../../lib/chartOperationHint';
import { paddedDomain, xExtent } from '../../lib/chartScale';
import {
  chartCursorStops,
  chartZoomKeyOf,
  isBrowserShortcut,
  isChartCursorKey,
  moveChartCursor,
  zoomedChartRange,
} from '../../lib/chartKeyboard';
import { formatXTick, formatXValue } from '../../lib/chartXAxis';
import { formatChartTick } from '../../lib/chartTicks';
import { singleValueRows } from '../../lib/chartSingleValues';
import { tooltipPositionAt } from '../../lib/chartTooltipPosition';
import { formatNumber, formatPercent } from '../../lib/format';
import { prepareChartLines, valuesAtX, type ChartLine } from '../../lib/metricSeries';
import { useLocale } from '../../i18n/useLocale';
import { text, textTemplates } from '../../i18n/catalog';

const DEFAULT_CHART_HEIGHT = 320;
// ポインタの横に、図を覆わずに入るおよその行数。
const TOOLTIP_MAX_ROWS = 10;

/**
 * RunとRunのグループのメトリクスの線を、渡されたデータから描く（自分では何も取得しないので、
 * レポートは保存したデータを渡せる）。線と範囲の帯は系列ごとに1本のSVGのpathにし、200のRunでも
 * 軽く保つ。軸とグリッドはrechartsが描く。ホバーでxの値を出し、ドラッグでxをズームする。
 * キーボードではプロットはフォーカスの止まる場所1つで、矢印キーでカーソルを動かしてその値を
 * ツールチップに出し、+と-でカーソルを中心にズームする。スクリーンリーダーは各線の最後の値と
 * 範囲を読む。どの線も点が1つなら、横軸に意味が無いので系列ごとの値を棒で並べる。
 */
export function MetricsChart({
  series,
  styleIds,
  xAxis,
  xScale = 'linear',
  yScale,
  valueUnit = 'number',
  smoothing,
  showRange,
  showRaw,
  markers = [],
  height = DEFAULT_CHART_HEIGHT,
  onZoom,
}: MetricsChartProps) {
  useLocale();
  const [hiddenIds, setHiddenIds] = useState<ReadonlySet<string>>(new Set());
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [zoomRange, setZoomRange] = useState<MetricXRange | null>(null);
  const [hover, setHover] = useState<ChartHoverPosition | null>(null);
  const [keyboardX, setKeyboardX] = useState<number | null>(null);
  const [isFocused, setIsFocused] = useState(false);
  const theme = useDocumentTheme();
  const summaryId = useId();
  const keyboardHintId = useId();

  const lines = useMemo(
    () => prepareChartLines(series, { xScale, yScale, smoothing, theme, styleIds }),
    [series, xScale, yScale, smoothing, theme, styleIds],
  );
  const visibleLines = useMemo(
    () => lines.filter((line) => !hiddenIds.has(line.id)),
    [lines, hiddenIds],
  );
  const isSmoothed = smoothing.kind !== 'none' && smoothing.weight > 0;
  const fullXExtent = useMemo(
    () =>
      xExtent(
        visibleLines.flatMap((line) => line.points.map((point) => point.x)),
        xScale,
      ),
    [visibleLines, xScale],
  );
  const xDomain = useMemo(
    () => (zoomRange ? ([zoomRange.min, zoomRange.max] as [number, number]) : fullXExtent),
    [zoomRange, fullXExtent],
  );
  const yDomain = useMemo(
    () =>
      xDomain &&
      paddedDomain(
        visibleLineValuesIn(visibleLines, xDomain, { showRange, showRaw: showRaw && isSmoothed }),
        yScale,
      ),
    [visibleLines, xDomain, showRange, showRaw, isSmoothed, yScale],
  );
  const excludedCount = lines.reduce((sum, line) => sum + line.excludedCount, 0);
  const formatValue = valueUnit === 'percent' ? formatPercent : formatNumber;

  function changeZoom(range: MetricXRange | null) {
    setZoomRange(range);
    onZoom?.(range);
  }

  // ドラッグやリセットのボタンの後はポインタが別の場所にあるので、出していた値を消す。
  // キーボードはカーソルを中心にズームし、カーソルは同じピクセルに留まるので、値は残す。
  function changeZoomFromPointer(range: MetricXRange | null) {
    changeZoom(range);
    setHover(null);
  }

  function handleKey(event: KeyboardEvent<HTMLDivElement>) {
    if (!xDomain || !fullXExtent || isBrowserShortcut(event)) return;
    const zoomKey = chartZoomKeyOf(event.key);
    if (isChartCursorKey(event.key)) {
      event.preventDefault();
      const stops = chartCursorStops(visibleLines, xDomain);
      setKeyboardX(moveChartCursor({ stops, current: keyboardX, key: event.key }));
    } else if (zoomKey) {
      event.preventDefault();
      changeZoom(
        zoomedChartRange({ shown: xDomain, extent: fullXExtent, center: keyboardX, key: zoomKey, scale: xScale }),
      );
    } else if (event.key === 'Escape' && keyboardX !== null) {
      // カーソルが出ている間だけ。図を含むダイアログにもEscapeが届くようにするため。
      event.preventDefault();
      event.stopPropagation();
      hideKeyboardCursor();
    }
  }

  function hideKeyboardCursor() {
    setKeyboardX(null);
    setHover(null);
  }

  function toggleLine(id: string) {
    setHiddenIds((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  // ズームしている間は、範囲の中の点が1つずつになっても折れ線のままにし、［ズームを戻す］を残す。
  const singleValues = zoomRange ? null : singleValueRows(lines);
  if (singleValues)
    return (
      <div className="metrics-chart">
        <MetricValueBars rows={singleValues} formatValue={formatValue} height={height} />
      </div>
    );

  // 線が1本なら、隠したり見比べたりする相手が無いので凡例を出さない。どの系列の線かは、値の表示と
  // 読み上げの要約が名前で伝える。
  const isLegendShown = lines.length > 1;
  const legend = isLegendShown && (
    <ChartLegend
      lines={lines}
      hiddenIds={hiddenIds}
      onToggle={toggleLine}
      onHighlight={setHighlightedId}
      onShowAll={() => setHiddenIds(new Set())}
    />
  );
  if (!xDomain || !yDomain)
    return (
      <div className="metrics-chart">
        {lines.length > 0 && legend}
        <Empty>{text.chartNoData}</Empty>
      </div>
    );

  const tooltip =
    hover && valuesAtX(visibleLines, hover.x, { highlightedId, maxRows: TOOLTIP_MAX_ROWS });
  const operationHint = chartOperationHintFor({
    isFocused,
    isHovered: hover !== null,
    isZoomed: zoomRange !== null,
  });
  // 定義域の2つの角を渡し、rechartsの軸に測るデータを与える。系列は自分で描く。
  const domainCorners = [
    { x: xDomain[0], y: yDomain[0] },
    { x: xDomain[1], y: yDomain[1] },
  ];
  return (
    <div className="metrics-chart">
      {legend}
      {/* role="application"にすると、スクリーンリーダーは行単位で読まずに矢印キーを図へ渡す。 */}
      <div
        className="metrics-chart-canvas"
        style={{ height }}
        role="application"
        aria-roledescription={text.chartKeyboardRoleDescription}
        aria-label={textTemplates.chartAriaLabel(lines.length)}
        aria-describedby={`${summaryId} ${keyboardHintId}`}
        tabIndex={0}
        onKeyDown={handleKey}
        onFocus={() => setIsFocused(true)}
        onBlur={() => {
          setIsFocused(false);
          hideKeyboardCursor();
        }}
      >
        <ResponsiveContainer width="100%" height="100%">
          {/* recharts自身のキーボード操作は、この図が使わないツールチップを動かす。 */}
          <ComposedChart data={domainCorners} margin={CHART_MARGIN} accessibilityLayer={false}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
            <XAxis
              type="number"
              dataKey="x"
              domain={xDomain}
              scale={xScale}
              allowDataOverflow
              allowDecimals={xAxis.kind !== 'step'}
              tickFormatter={(value: number) => formatXTick(xAxis, value)}
              tick={{ fontSize: 11 }}
            />
            {/* 'auto'は角のyの幅を切りのよい目盛りまで広げる。線も同じスケールを使う。 */}
            <YAxis
              type="number"
              dataKey="y"
              domain={['auto', 'auto']}
              scale={yScale}
              width={Y_AXIS_WIDTH}
              tickFormatter={(value: number) => formatChartTick(value, valueUnit)}
              tick={{ fontSize: 11 }}
            />
            {/* 見えない線。軸のために角を読むグラフィックの要素をrechartsに与える。 */}
            <Line
              dataKey="y"
              stroke="none"
              dot={false}
              activeDot={false}
              isAnimationActive={false}
            />
            <ChartPlotLayer
              lines={visibleLines}
              highlightedId={highlightedId}
              showRange={showRange}
              showRaw={showRaw && isSmoothed}
              markers={markers}
              hoverPixelX={hover?.pixelX ?? null}
              keyboardX={keyboardX}
              onHover={setHover}
              onZoom={changeZoomFromPointer}
            />
          </ComposedChart>
        </ResponsiveContainer>
        {hover && tooltip && tooltip.rows.length > 0 && (
          <ChartTooltip
            xText={formatXValue(xAxis, hover.x)}
            rows={tooltip.rows}
            hiddenRowCount={tooltip.hiddenRowCount}
            formatValue={formatValue}
            position={tooltipPositionAt(hover)}
          />
        )}
        {/* 操作の説明は横軸の目盛りの下の余白に重ね、出し入れで図の高さを変えない。キーの説明は
            aria-describedbyでも読み上げるので、ここは読み上げない。 */}
        {operationHint && (
          <p className="chart-operation-hint" aria-hidden>
            {operationHint === 'keyboard' ? text.chartKeyboardHint : text.chartZoomHint}
          </p>
        )}
      </div>
      <ChartDescription
        lines={visibleLines}
        xAxis={xAxis}
        formatValue={formatValue}
        summaryId={summaryId}
        keyboardHintId={keyboardHintId}
      />
      {/* 書くことが無ければ行ごと出さず、図の下を空けない。パネルの中では、その分だけ図が高くなる。 */}
      {(excludedCount > 0 || zoomRange) && (
        <div className="metrics-chart-footer">
          {excludedCount > 0 && (
            <span className="chart-note">{textTemplates.chartLogExcluded(excludedCount)}</span>
          )}
          {zoomRange && (
            <button type="button" className="button small" onClick={() => changeZoomFromPointer(null)}>
              {text.chartResetZoom}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** y軸に出すべき値。xの定義域の中で描いた線と、出しているときは範囲の帯。 */
function* visibleLineValuesIn(
  lines: readonly ChartLine[],
  [minX, maxX]: [number, number],
  shown: { showRange: boolean; showRaw: boolean },
): Generator<number> {
  for (const line of lines) {
    for (const [index, point] of line.points.entries()) {
      if (point.x < minX || point.x > maxX) continue;
      yield line.smoothedValues[index]!;
      if (shown.showRaw) yield point.value;
      if (shown.showRange && point.min !== undefined && point.max !== undefined) {
        yield point.min;
        yield point.max;
      }
    }
  }
}
