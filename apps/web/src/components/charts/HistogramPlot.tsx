import { useEffect, useEffectEvent, useId, useMemo, useState, type KeyboardEvent, type PointerEvent } from 'react';
import {
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  useChartWidth,
  usePlotArea,
  useXAxisInverseScale,
  useXAxisScale,
  useYAxisScale,
  XAxis,
  YAxis,
} from 'recharts';
import type { ChartLegendEntry } from './ChartLegend';
import type { ChartHoverPosition } from './ChartPlotLayer';
import { ChartTooltip } from './ChartTooltip';
import { CHART_MARGIN, Y_AXIS_WIDTH } from '../../lib/chartFrame';
import { isBrowserShortcut, isChartCursorKey, moveChartCursor } from '../../lib/chartKeyboard';
import { formatChartTick, formatTickNumber, type ChartValueUnit } from '../../lib/chartTicks';
import { KEYBOARD_TOOLTIP_TOP_PIXELS, tooltipPositionAt } from '../../lib/chartTooltipPosition';
import type { HistogramBarChart } from '../../lib/distributionBars';
import { binMidpoints, histogramOutlinePath } from '../../lib/histogramGeometry';
import { histogramTooltipAt, type HistogramTooltipText } from '../../lib/histogramTooltip';
import { distributionsText, distributionsTextTemplates } from '../../i18n/distributions';
import { useLocale } from '../../i18n/useLocale';

const tooltipText: HistogramTooltipText = {
  binRange: (start, end) => distributionsTextTemplates.binRange(formatTickNumber(start), formatTickNumber(end)),
  position: formatTickNumber,
  rowLabel: (label, binRange) => distributionsTextTemplates.histogramTooltipRowLabel(label, binRange),
};

/**
 * ヒストグラム。横軸は区間の端の数値。対象が1つなら塗った棒、複数なら対象ごとの輪郭の線を重ねる
 * （区間は対象ごとに違ってよい）。ホバーと←→で、その位置の区間の値をツールチップに出す。
 */
export function HistogramPlot({
  chart,
  sources,
  visibleIndexes,
  highlightedId,
  height,
  valueUnit,
  formatValue,
  ariaLabel,
  describedBy,
}: {
  chart: HistogramBarChart;
  sources: readonly ChartLegendEntry[];
  visibleIndexes: ReadonlySet<number>;
  highlightedId: string | null;
  height: number;
  valueUnit: ChartValueUnit;
  formatValue: (value: number) => string;
  ariaLabel: string;
  describedBy: string;
}) {
  useLocale();
  const hintId = useId();
  const [hover, setHover] = useState<ChartHoverPosition | null>(null);
  const [keyboardX, setKeyboardX] = useState<number | null>(null);
  const visible = useMemo(
    () =>
      chart.series.flatMap((series, index) =>
        visibleIndexes.has(index) && series.edges.length > 1 ? [{ ...series, source: sources[index]! }] : [],
      ),
    [chart.series, visibleIndexes, sources],
  );
  const stops = useMemo(() => binMidpoints(visible.map((series) => series.edges)), [visible]);
  if (!visible.length) return null;
  const xDomain: [number, number] = [
    Math.min(...visible.map((series) => series.edges[0]!)),
    Math.max(...visible.map((series) => series.edges.at(-1)!)),
  ];
  const yMax = Math.max(0, ...visible.flatMap((series) => series.values));
  const domainCorners = [
    { x: xDomain[0], y: 0 },
    { x: xDomain[1], y: yMax },
  ];

  function handleKey(event: KeyboardEvent<HTMLDivElement>) {
    if (isBrowserShortcut(event)) return;
    if (isChartCursorKey(event.key)) {
      event.preventDefault();
      setKeyboardX(moveChartCursor({ stops, current: keyboardX, key: event.key }));
    } else if (event.key === 'Escape' && keyboardX !== null) {
      event.preventDefault();
      event.stopPropagation();
      hideCursor();
    }
  }
  function hideCursor() {
    setKeyboardX(null);
    setHover(null);
  }

  const tooltip = hover ? histogramTooltipAt(visible, hover.x, tooltipText) : null;
  return (
    <div
      className="metrics-chart-canvas"
      style={{ height }}
      role="application"
      aria-roledescription={distributionsText.histogram}
      aria-label={ariaLabel}
      aria-describedby={`${describedBy} ${hintId}`}
      tabIndex={0}
      onKeyDown={handleKey}
      onBlur={hideCursor}
    >
      <span id={hintId} className="sr-only">
        {distributionsText.histogramKeyboardHint}
      </span>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={domainCorners} margin={CHART_MARGIN} accessibilityLayer={false}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
          <XAxis
            type="number"
            dataKey="x"
            domain={xDomain}
            allowDataOverflow
            tickFormatter={(value: number) => formatTickNumber(value)}
            tick={{ fontSize: 11 }}
          />
          <YAxis
            type="number"
            dataKey="y"
            domain={[0, 'auto']}
            width={Y_AXIS_WIDTH}
            tickFormatter={(value: number) => formatChartTick(value, valueUnit)}
            tick={{ fontSize: 11 }}
          />
          {/* 見えない線。軸のために角を読むグラフィックの要素をrechartsに与える。 */}
          <Line dataKey="y" stroke="none" dot={false} activeDot={false} isAnimationActive={false} />
          <HistogramLayer
            series={visible}
            isOverlaid={chart.series.length > 1}
            highlightedId={highlightedId}
            hoverPixelX={hover?.pixelX ?? null}
            keyboardX={keyboardX}
            onHover={setHover}
          />
        </ComposedChart>
      </ResponsiveContainer>
      {hover && tooltip && (
        <ChartTooltip
          xText={tooltip.xText}
          rows={tooltip.rows}
          hiddenRowCount={0}
          formatValue={formatValue}
          position={tooltipPositionAt(hover)}
        />
      )}
    </div>
  );
}

/** rechartsのプロット領域の中に、その軸のスケールで描く棒（または輪郭）と、ポインタを受けるrect。 */
function HistogramLayer({
  series,
  isOverlaid,
  highlightedId,
  hoverPixelX,
  keyboardX,
  onHover,
}: {
  series: readonly { edges: readonly number[]; values: readonly number[]; source: ChartLegendEntry }[];
  isOverlaid: boolean;
  highlightedId: string | null;
  hoverPixelX: number | null;
  keyboardX: number | null;
  onHover: (hover: ChartHoverPosition | null) => void;
}) {
  const xScale = useXAxisScale();
  const yScale = useYAxisScale();
  const invertX = useXAxisInverseScale();
  const plotArea = usePlotArea();
  // キーボードのカーソルは、同じxでホバーしたときのように値を出す（ChartPlotLayerと同じ）。
  const keyboardPixelX = keyboardX === null || !xScale ? undefined : xScale(keyboardX);
  const plotTop = plotArea?.y;
  const chartWidth = useChartWidth();
  const showHover = useEffectEvent((hover: ChartHoverPosition) => onHover(hover));
  useEffect(() => {
    if (keyboardX === null || keyboardPixelX === undefined || !Number.isFinite(keyboardPixelX)) return;
    if (plotTop === undefined || chartWidth === undefined) return;
    showHover({
      x: keyboardX,
      pixelX: keyboardPixelX,
      pixelY: plotTop + KEYBOARD_TOOLTIP_TOP_PIXELS,
      chartWidth,
    });
  }, [keyboardX, keyboardPixelX, plotTop, chartWidth]);
  if (!xScale || !yScale || !invertX || !plotArea) return null;
  const scales = { x: xScale, y: yScale };
  const baseline = yScale(0) ?? plotArea.y + plotArea.height;

  const pointer = (event: PointerEvent<SVGRectElement>): ChartHoverPosition => {
    const svgBox = event.currentTarget.ownerSVGElement?.getBoundingClientRect();
    const pixelX = event.clientX - (svgBox?.left ?? 0);
    return {
      x: Number(invertX(pixelX)),
      pixelX,
      pixelY: event.clientY - (svgBox?.top ?? 0),
      chartWidth: svgBox?.width ?? 0,
    };
  };
  const isDimmed = (id: string) => highlightedId !== null && id !== highlightedId;
  return (
    <g className="chart-plot-layer">
      {series.map(({ edges, values, source }) =>
        isOverlaid ? (
          <path
            key={source.id}
            d={histogramOutlinePath(edges, values, scales)}
            stroke={source.color}
            strokeDasharray={source.dashPattern ?? undefined}
            className={`histogram-outline${isDimmed(source.id) ? ' dimmed' : ''}`}
          />
        ) : (
          <g key={source.id} className="histogram-bars">
            {values.map((value, index) => {
              const left = xScale(edges[index]!);
              const right = xScale(edges[index + 1]!);
              const top = yScale(value);
              if (left === undefined || right === undefined || top === undefined) return null;
              return (
                <rect
                  key={index}
                  x={left}
                  y={top}
                  width={Math.max(0, right - left)}
                  height={Math.max(0, baseline - top)}
                  fill={source.color}
                />
              );
            })}
          </g>
        ),
      )}
      {hoverPixelX !== null && (
        <line
          className="chart-cursor"
          x1={hoverPixelX}
          x2={hoverPixelX}
          y1={plotArea.y}
          y2={plotArea.y + plotArea.height}
        />
      )}
      <rect
        className="chart-pointer-area histogram-pointer-area"
        x={plotArea.x}
        y={plotArea.y}
        width={plotArea.width}
        height={plotArea.height}
        onPointerMove={(event) => onHover(pointer(event))}
        onPointerDown={(event) => onHover(pointer(event))}
        onPointerLeave={(event) => {
          if (event.pointerType !== 'touch') onHover(null);
        }}
      />
    </g>
  );
}
