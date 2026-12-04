/** 保存ビューが選んだRunの一覧の列と、各列の描き方。 */
import type { ReactNode } from 'react';
import { RUN_NOTE_TAG, type Run, type SavedViewColumn } from '@mmt/contracts';
import { RunStatusBadge } from './RunStatusBadge';
import { RunDescriptionCell } from './RunTableCells';
import { creatorName } from '../../lib/creatorName';
import { CompactValue } from '../CompactValue';
import { formatDate, formatDuration } from '../../lib/format';
import { fitKeyLines } from '../../lib/metricKeyLabel';
import { RUN_DESCRIPTION_COLUMN } from '../../lib/runColumns';
import { text } from '../../i18n/catalog';

// 列の名前は2行まで。先頭が同じ長い名前（evaluation.duration_…）でも、違う末尾が見えるようにする。
const COLUMN_NAME_LINES = 2;
// 幅を決めていない列の1行の文字数。数値の列を狭く保ったまま、たいていの名前が2行に収まる。
const DEFAULT_COLUMN_NAME_LINE_CHARS = 15;
// 列の名前の書体（12pxのIBM Plex Mono）の1文字の幅と、見出しのセルの左右の余白（tables.cssの
// .runs-page th）。利用者が決めた列の幅から、1行に入る文字数を出すのに使う。
const MONO_CHARACTER_WIDTH_PX = 7.2;
const HEADER_CELL_PADDING_PX = 16;

function columnNameLineChars(width: number | undefined): number {
  if (width === undefined) return DEFAULT_COLUMN_NAME_LINE_CHARS;
  return (width - HEADER_CELL_PADDING_PX) / MONO_CHARACTER_WIDTH_PX;
}

interface RunColumn {
  label: ReactNode;
  render: (run: Run) => ReactNode;
  className?: string;
}

/** 保存ビューの列と、その描き方。 */
export interface ShownRunColumn extends RunColumn {
  key: string;
  /** 利用者がドラッグして決めた列の幅。undefinedなら中身に合わせる。 */
  width?: number;
}

/**
 * メトリクス・パラメータ・タグの列の見出し。名前は列の幅（決めていなければ1行15文字）で2行に
 * 収め、入りきらなければ間を省く。行はここで決めて折り返さずに出すので、表の幅が足りなくても
 * ブラウザが別の位置で折り返して末尾を隠すことは無い。全文はtitleで読める。
 */
function groupLabel({ group, name, width }: { group: string; name: string; width: number | undefined }) {
  const lines = fitKeyLines(name, { lineChars: columnNameLineChars(width), lines: COLUMN_NAME_LINES });
  return (
    <>
      <small>{group}</small>
      <span className="run-column-name" title={name}>
        {lines.map((line, index) => (
          // 行の並びは名前と幅だけで決まり、同じ行が2度出ることもある。
          <span key={index} className="run-column-name-line">
            {line}
          </span>
        ))}
      </span>
    </>
  );
}

/** 移動できる列のキーの描き方。新しいクライアントが作った知らないキーは飛ばす。 */
function runColumn(key: string, width: number | undefined): RunColumn | null {
  const [group, ...rest] = key.split('.');
  const name = rest.join('.');
  if (group === 'metrics' && name)
    return {
      label: groupLabel({ group: text.metrics, name, width }),
      render: (run) => <CompactValue value={run.latestMetrics[name]} metricKey={name} />,
      className: 'mono numeric',
    };
  if (group === 'params' && name)
    return {
      label: groupLabel({ group: text.parameters, name, width }),
      render: (run) => <CompactValue value={run.parameters[name]} />,
      className: 'mono',
    };
  // 説明には専用の列がある。タグとして出すと、生のMarkdownで行が埋まってしまう。
  if (group === 'tags' && name && name !== RUN_NOTE_TAG)
    return {
      label: groupLabel({ group: text.tags, name, width }),
      render: (run) => <CompactValue value={run.tags[name]} />,
      className: 'mono',
    };
  switch (key) {
    case 'status':
      return { label: text.status, render: (run) => <RunStatusBadge run={run} /> };
    case 'created':
      return { label: text.created, render: (run) => formatDate(run.createdAt), className: 'nowrap' };
    case 'duration':
      return {
        label: text.duration,
        render: (run) => formatDuration(run.startedAt, run.endedAt),
        className: 'mono nowrap',
      };
    case 'user':
      return {
        label: text.user,
        render: (run) => (
          <span className="run-user" title={run.createdBy}>
            {creatorName(run)}
          </span>
        ),
      };
    case 'kind':
      return { label: text.kind, render: (run) => text[run.kind], className: 'nowrap' };
    case RUN_DESCRIPTION_COLUMN:
      return {
        label: text.runDescriptionColumn,
        render: (run) => <RunDescriptionCell description={run.tags[RUN_NOTE_TAG] ?? ''} />,
      };
    default:
      return null;
  }
}

/** 保存ビューの列のうち、このクライアントが描けるもの。その順と幅で並べる。 */
export function shownRunColumns(columns: readonly SavedViewColumn[]): ShownRunColumn[] {
  return columns.flatMap((column) => {
    const definition = runColumn(column.key, column.width);
    return definition ? [{ ...definition, key: column.key, width: column.width }] : [];
  });
}
