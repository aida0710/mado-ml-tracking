import { ChartLine, Columns3, Download } from 'lucide-react';
import { narrowerThan } from '@mado/design-system/layout';
import { useMediaQuery } from '@mado/design-system/react';
import { detailsPopoverHandlers } from '../../lib/detailsPopover';
import { useLocale } from '../../i18n/useLocale';
import { text } from '../../i18n/catalog';

/**
 * Runの一覧の見せ方の操作。表に出す列、検索結果のCSV出力、図の表示を、保存ビューと同じ行の右に
 * まとめる。絞り込みの帯から外し、帯を1行に収める。
 */
export function RunListViewActions({
  columnNames,
  isColumnVisible,
  isColumnHeldByFilter,
  onColumnToggle,
  isExportingCsv,
  onExportCsv,
  isChartsOpen,
  onChartsToggle,
}: {
  columnNames: string[];
  isColumnVisible: (name: string) => boolean;
  /** 選んではいないが、絞り込みに使っているので出している列。絞り込みを変えるまで隠せない。 */
  isColumnHeldByFilter: (name: string) => boolean;
  onColumnToggle: (name: string) => void;
  isExportingCsv: boolean;
  /** 出ているページだけでなく、今の検索のRunをすべて書き出す。 */
  onExportCsv: () => void;
  isChartsOpen: boolean;
  onChartsToggle: () => void;
}) {
  useLocale();
  // スマートフォンでは3つの操作を1行に収めるよう、CSV出力の名前を短くする。全文はtitleで読める。
  const isPhone = useMediaQuery(narrowerThan('sm'));
  const exportLabel = isPhone ? text.exportRunsCsvShort : text.exportRunsCsv;
  return (
    <div className="run-list-view-actions">
      <details className="column-menu" {...detailsPopoverHandlers}>
        <summary className="button small">
          <Columns3 size={15} />
          {text.columns}
        </summary>
        <div className="popover">
          {columnNames.map((name) => (
            <label key={name} title={isColumnHeldByFilter(name) ? text.columnHeldByFilter : undefined}>
              <input
                type="checkbox"
                checked={isColumnVisible(name)}
                disabled={isColumnHeldByFilter(name)}
                onChange={() => onColumnToggle(name)}
              />
              {name in text ? text[name as keyof typeof text] : name}
            </label>
          ))}
        </div>
      </details>
      <button
        className="button small"
        type="button"
        title={text.exportRunsCsv}
        disabled={isExportingCsv}
        onClick={onExportCsv}
      >
        <Download size={15} />
        {isExportingCsv ? text.exportingRunsCsv : exportLabel}
      </button>
      <button type="button" className="button small" aria-expanded={isChartsOpen} onClick={onChartsToggle}>
        <ChartLine size={15} />
        {isChartsOpen ? text.hideCharts : text.showCharts}
      </button>
    </div>
  );
}
