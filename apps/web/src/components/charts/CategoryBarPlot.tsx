import { Fragment, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import type { ChartLegendEntry } from './ChartLegend';
import { ChartTooltip } from './ChartTooltip';
import { isBrowserShortcut, isChartRowCursorKey, moveChartRowCursor } from '../../lib/chartKeyboard';
import { niceLinearTicks } from '../../lib/chartScale';
import { formatChartTick, type ChartValueUnit } from '../../lib/chartTicks';
import { tooltipPositionAt, type ChartTooltipPosition } from '../../lib/chartTooltipPosition';
import type { CategoricalBarChart, CategoryBarRow } from '../../lib/distributionBars';
import type { ChartValueAtX } from '../../lib/metricSeries';
import { distributionsText } from '../../i18n/distributions';
import { useLocale } from '../../i18n/useLocale';

// 1つの対象の棒の太さ。ラベルの文字（11px）と同じくらいにする。
const SINGLE_BAR_THICKNESS_PX = 14;
// 複数の対象を並べるときの1本の太さ。8つの対象でも1カテゴリが60px台に収まる。
const GROUPED_BAR_THICKNESS_PX = 6;
// 値の軸の目盛りのおよその数。半分の幅のパネルでもラベルが重ならない。
const VALUE_AXIS_TICK_COUNT = 4;

interface HoveredRow extends ChartTooltipPosition {
  rowIndex: number;
}

/**
 * カテゴリの横棒。行がカテゴリで、対象が複数なら行の中に対象ごとの棒を並べる。長いラベルは
 * 省略して全体を`title`に置き、行が入りきらなければ図の中でスクロールする（値の軸は下に留める）。
 * ホバーと↑↓で、その行の対象ごとの値をツールチップに出す。
 */
export function CategoryBarPlot({
  chart,
  sources,
  visibleIndexes,
  highlightedId,
  maxValue,
  maxHeight,
  valueUnit,
  formatValue,
  rowLabel,
  ariaLabel,
  describedBy,
}: {
  chart: CategoricalBarChart;
  /** 対象ごとの色と名前（chart.rowsの値と同じ順）。 */
  sources: readonly ChartLegendEntry[];
  visibleIndexes: ReadonlySet<number>;
  highlightedId: string | null;
  maxValue: number;
  maxHeight: number;
  valueUnit: ChartValueUnit;
  formatValue: (value: number) => string;
  rowLabel: (row: CategoryBarRow) => string;
  ariaLabel: string;
  describedBy: string;
}) {
  useLocale();
  const frameRef = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<HoveredRow | null>(null);
  const [keyboardRow, setKeyboardRow] = useState<number | null>(null);
  const hintId = useId();
  const ticks = niceLinearTicks(maxValue, VALUE_AXIS_TICK_COUNT);
  const axisMax = ticks.at(-1)!;
  const barThickness = sources.length > 1 ? GROUPED_BAR_THICKNESS_PX : SINGLE_BAR_THICKNESS_PX;
  const position = (value: number) => `${(Math.max(0, value) / axisMax) * 100}%`;

  /**
   * 行の値をツールチップに出す。位置は枠（スクロールしない）からの距離で、ポインタの横か、
   * キーボードのときは行の棒の始まりの下。
   */
  function showRow(rowIndex: number, pointer?: { clientX: number; clientY: number }) {
    const frame = frameRef.current;
    const track = frame?.querySelector<HTMLElement>(`[data-row-index="${rowIndex}"]`);
    if (!frame || !track) return;
    const frameBox = frame.getBoundingClientRect();
    const trackBox = track.getBoundingClientRect();
    const anchor = pointer
      ? { pixelX: pointer.clientX - frameBox.left, pixelY: pointer.clientY - frameBox.top }
      : { pixelX: trackBox.left - frameBox.left, pixelY: trackBox.bottom - frameBox.top };
    const position = tooltipPositionAt({ ...anchor, chartWidth: frameBox.width });
    // キーボードのときは縦に離さず、行の棒のすぐ下に置く。
    setHover({ rowIndex, ...position, ...(pointer ? {} : { top: anchor.pixelY }) });
  }

  function handleKey(event: KeyboardEvent<HTMLDivElement>) {
    if (isBrowserShortcut(event)) return;
    if (isChartRowCursorKey(event.key)) {
      event.preventDefault();
      const next = moveChartRowCursor({ rowCount: chart.rows.length, current: keyboardRow, key: event.key });
      setKeyboardRow(next);
      if (next === null) return;
      frameRef.current
        ?.querySelector(`[data-row-index="${next}"]`)
        ?.scrollIntoView({ block: 'nearest' });
      showRow(next);
    } else if (event.key === 'Escape' && keyboardRow !== null) {
      // カーソルが出ている間だけ。図を含むダイアログにもEscapeが届くようにするため。
      event.preventDefault();
      event.stopPropagation();
      hideCursor();
    }
  }

  function hideCursor() {
    setKeyboardRow(null);
    setHover(null);
  }

  const hoveredRow = hover ? chart.rows[hover.rowIndex] : undefined;
  const tooltipRows: ChartValueAtX[] = hoveredRow
    ? sources.flatMap((source, index) => {
        const value = hoveredRow.values[index];
        return visibleIndexes.has(index) && value !== null && value !== undefined
          ? [{ id: source.id, label: source.label, color: source.color, dashPattern: null, value }]
          : [];
      })
    : [];
  const gridStyle = { '--distribution-bar-thickness': `${barThickness}px` } as CSSProperties;

  return (
    // role="application"にすると、スクリーンリーダーは行単位で読まずに矢印キーを図へ渡す。
    <div
      ref={frameRef}
      className="distribution-bars"
      role="application"
      aria-roledescription={distributionsText.barsRoleDescription}
      aria-label={ariaLabel}
      aria-describedby={`${describedBy} ${hintId}`}
      tabIndex={0}
      onKeyDown={handleKey}
      onBlur={hideCursor}
      onPointerLeave={(event) => {
        // 指はタップの直後に離れる。そのタップで出した値は、次のタップまで残す。
        if (event.pointerType !== 'touch') setHover(null);
      }}
    >
      <span id={hintId} className="sr-only">
        {distributionsText.barsKeyboardHint}
      </span>
      <div className="distribution-bars-scroll" style={{ maxHeight }}>
        <div className="distribution-bars-grid" style={gridStyle}>
          <div
            className="distribution-bars-gridlines"
            style={{ gridRow: `1 / ${chart.rows.length + 1}` }}
            aria-hidden="true"
          >
            {ticks.map((tick) => (
              <span key={tick} style={{ left: position(tick) }} />
            ))}
          </div>
          {chart.rows.map((row, rowIndex) => {
            const label = rowLabel(row);
            const isActive = hover?.rowIndex === rowIndex;
            return (
              <Fragment key={row.id}>
                <div
                  className={`distribution-bar-label${row.isOther ? ' other' : ''}`}
                  style={{ gridRow: rowIndex + 1 }}
                  title={label}
                >
                  {label}
                </div>
                <div
                  className={`distribution-bar-track${isActive ? ' active' : ''}`}
                  style={{ gridRow: rowIndex + 1 }}
                  data-row-index={rowIndex}
                  onPointerMove={(event: PointerEvent<HTMLDivElement>) => showRow(rowIndex, event)}
                  onPointerDown={(event: PointerEvent<HTMLDivElement>) => showRow(rowIndex, event)}
                >
                  {row.values.map((value, sourceIndex) => {
                    const source = sources[sourceIndex]!;
                    if (!visibleIndexes.has(sourceIndex)) return null;
                    const isDimmed = highlightedId !== null && source.id !== highlightedId;
                    return (
                      <span
                        key={source.id}
                        className={`distribution-bar${isDimmed ? ' dimmed' : ''}`}
                        style={{ width: value === null ? 0 : position(value), background: source.color }}
                      />
                    );
                  })}
                </div>
              </Fragment>
            );
          })}
          <div className="distribution-bars-axis" style={{ gridRow: chart.rows.length + 1 }} aria-hidden="true">
            {ticks.map((tick) => (
              <span key={tick} style={{ left: position(tick) }}>
                {formatChartTick(tick, valueUnit)}
              </span>
            ))}
          </div>
        </div>
      </div>
      {hover && hoveredRow && tooltipRows.length > 0 && (
        <ChartTooltip
          xText={rowLabel(hoveredRow)}
          rows={tooltipRows}
          hiddenRowCount={0}
          formatValue={formatValue}
          position={{ left: hover.left, top: hover.top, alignRight: hover.alignRight }}
        />
      )}
    </div>
  );
}
