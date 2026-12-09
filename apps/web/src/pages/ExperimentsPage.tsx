import { useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Pencil, Plus, RefreshCw, Terminal } from 'lucide-react';
import { narrowerThan } from '@mado/design-system/layout';
import { useMediaQuery } from '@mado/design-system/react';
import type { Experiment, RunSearchRequest, RunStatus } from '@mmt/contracts';
import { trackingApi } from '../api/tracking';
import { useProject } from '../hooks/useProject';
import { useQuery } from '../hooks/useQuery';
import { useRunSearch } from '../hooks/useRunSearch';
import { useMutation } from '../hooks/useMutation';
import { useAuth } from '../hooks/useAuth';
import { useRunListSavedView } from '../hooks/useRunListSavedView';
import { ChartPanelLayoutSourceContext } from '../hooks/useChartPanelLayout';
import { PageHeader } from '../components/PageHeader';
import { RecordingConnectionGuide } from '../components/RecordingConnectionGuide';
import { ErrorNotice, Resource } from '../components/Feedback';
import { FormDialog } from '../components/FormDialog';
import { ExperimentSidebar } from '../components/runs/ExperimentSidebar';
import { ExperimentSummary } from '../components/runs/ExperimentSummary';
import { RunToolbar } from '../components/runs/RunToolbar';
import { RunListViewActions } from '../components/runs/RunListViewActions';
import { RunTable } from '../components/runs/RunTable';
import { RunSelectionBar } from '../components/runs/RunSelectionBar';
import { RunPagination } from '../components/runs/RunPagination';
import { RunListJumpButton } from '../components/runs/RunListJumpButton';
import { SavedViewsMenu } from '../components/runs/SavedViewsMenu';
import { getRunColumnNames } from '../components/runs/runColumnNames';
import { RunListCharts } from '../components/charts/RunListCharts';
import { RunDialog } from '../dialogs/RunDialog';
import { ExperimentDialog } from '../dialogs/ExperimentDialog';
import { ExperimentEditDialog } from '../dialogs/ExperimentEditDialog';
import { getFieldValue } from '../lib/formValues';
import { downloadBlob } from '../lib/fileDownload';
import { listRunFilterFieldPaths, runSortOrderBy, toRunSearchConditions } from '../lib/runFilter';
import { recordedRunCount, withCreatedExperiment } from '../lib/experimentList';
import { runListEmptyMessage } from '../lib/runListEmptyMessage';
import { getRunChartKeys } from '../lib/runChartKeys';
import {
  defaultRunColumns,
  filterColumnKeys,
  metricColumn,
  parameterColumn,
  RUN_BASE_COLUMNS,
  RUN_DESCRIPTION_COLUMN,
  tagColumn,
  toggleColumn,
  withFilterColumns,
} from '../lib/runColumns';
import {
  CHARTS_OPEN,
  formatRunKinds,
  readRunListConditions,
  RUN_LIST_PARAMS,
  savedViewUrl,
} from '../lib/runListUrl';
import { useLocale } from '../i18n/useLocale';
import { text } from '../i18n/catalog';

// 1ページを小さくし、幅の広いパラメータやメトリクスの列をノートPCでも使えるようにする。
const RUNS_PER_PAGE = 25;
// 表示中のページまでたどったcursorを古い順に持つURLのパラメータ。cursorはbase64urlなので、
// 中にカンマは現れない。
const CURSOR_HISTORY_PARAM = 'cursors';
const CURSOR_SEPARATOR = ',';

export function ExperimentsPage() {
  useLocale();
  const { project, canEdit } = useProject();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const listConditions = readRunListConditions(params);
  const { experimentId, searchText, status, kinds, sort } = listConditions;
  const kindsParam = formatRunKinds(kinds);
  const isChartsOpen = params.get(RUN_LIST_PARAMS.charts) === CHARTS_OPEN;
  const isPhone = useMediaQuery(narrowerThan('sm'));
  const runListRef = useRef<HTMLElement>(null);
  const cursorHistory = (params.get(CURSOR_HISTORY_PARAM) ?? '')
    .split(CURSOR_SEPARATOR)
    .filter(Boolean);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [dialog, setDialog] = useState<'experiment' | 'experimentEdit' | 'run' | 'tag' | null>(
    null,
  );
  // ガイドのボタンが押されるまではnull。それまで、ガイドはRunがあるかどうかに従う。
  const [recordingGuideChoice, setRecordingGuideChoice] = useState<boolean | null>(null);
  // 作ったばかりの実験。一覧の読み直しが届く前に選ばれるので、それまでRunの数（0件）をここから読む。
  const [createdExperiment, setCreatedExperiment] = useState<Experiment | null>(null);
  const mutation = useMutation();
  const csvExport = useMutation();
  const [isExportTruncated, setIsExportTruncated] = useState(false);
  // 検索の条件が変わると出るRunも変わるので、選択を空に戻す。
  const selectionConditions = JSON.stringify([experimentId, searchText, status, kindsParam]);
  const [selectedForConditions, setSelectedForConditions] = useState(selectionConditions);
  if (selectedForConditions !== selectionConditions) {
    setSelectedForConditions(selectionConditions);
    setSelectedIds([]);
  }
  const experiments = useQuery({ key: `${project.id}:experiments`, load: (signal) =>
    trackingApi.experiments(project.id, signal),
  });
  const cursor = cursorHistory.at(-1);
  const search: RunSearchRequest = {
    ...toRunSearchConditions(searchText),
    ...(experimentId ? { experimentIds: [experimentId] } : {}),
    ...(status ? { statuses: [status as RunStatus] } : {}),
    ...(kinds.length ? { kinds } : {}),
    orderBy: runSortOrderBy(sort),
    limit: RUNS_PER_PAGE,
    ...(cursor ? { cursor } : {}),
  };
  const { runs, filterRejection } = useRunSearch(project.id, search);
  const { limit: _limit, cursor: _cursor, ...searchConditions } = search;
  async function exportSearchCsv() {
    setIsExportTruncated(false);
    // 書き出しは検索全体が対象。ページ送りの項目は、どのみちAPIが無視する。
    const exported = await csvExport.run(() =>
      trackingApi.exportRunSearchCsv(project.id, searchConditions),
    );
    if (!exported) return;
    downloadBlob(exported.blob, exported.fileName);
    setIsExportTruncated(exported.truncated);
  }
  const experiment = experiments.value?.find((item) => item.id === experimentId);
  const isNarrowed = Boolean(searchText || status || kinds.length || cursorHistory.length);
  const isNothingRecorded =
    recordedRunCount(withCreatedExperiment(experiments.value, createdExperiment), experimentId) === 0;
  // まだ何も記録していなければ、次にやることはSDKからの記録なので、ガイドを開いた状態で始める。
  const isRecordingGuideOpen = recordingGuideChoice ?? isNothingRecorded;
  const hasNoExperiments = experiments.value?.length === 0;
  const shownRuns = runs.value?.items ?? [];
  // 空の一覧には、絞り込み・並び順・列・CSV・図の操作を出さず、空であることと次にやることだけを出す。
  // 絞り込んで空になったときは、条件を戻せるよう操作を残す。実験の一覧のRunの数が古くても、検索で
  // Runが出ていれば操作を出す。
  const isListControlShown = !isNothingRecorded || isNarrowed || shownRuns.length > 0;
  const { metricNames, parameterNames } = getRunColumnNames(shownRuns);
  const savedView = useRunListSavedView({
    projectId: project.id,
    conditions: listConditions,
    defaultColumns: defaultRunColumns(metricNames, parameterNames),
  });
  const { columns } = savedView;
  // 絞り込みに使ったメトリクスなどは、選んだ列に無くても、その絞り込みのあいだ表に出す。
  const filterConditions = toRunSearchConditions(searchText);
  const filterColumns =
    'filter' in filterConditions
      ? filterColumnKeys(listRunFilterFieldPaths(filterConditions.filter))
      : [];
  const shownColumns = withFilterColumns(columns, filterColumns);
  const isColumnHeldByFilter = (name: string) =>
    filterColumns.includes(name) && !columns.some((column) => column.key === name);
  // 保存ビューの列は、このページのどのRunにも無くても選べるようにしておく。
  const columnNames = [
    ...new Set([
      ...RUN_BASE_COLUMNS,
      RUN_DESCRIPTION_COLUMN,
      ...metricNames.map(metricColumn),
      ...parameterNames.map(parameterColumn),
      ...getRunChartKeys(shownRuns).tagKeys.map(tagColumn),
      ...columns.map((column) => column.key),
    ]),
  ];
  const isColumnVisible = (name: string) => shownColumns.some((column) => column.key === name);
  // 条件を変えたら最初のページからやり直す。cursorは1つの検索のものだから。
  function updateParams(updates: Record<string, string>) {
    setParams((previous) => {
      const next = new URLSearchParams(previous);
      for (const [key, value] of Object.entries(updates)) {
        if (value) next.set(key, value);
        else next.delete(key);
      }
      if (!(CURSOR_HISTORY_PARAM in updates) && !(RUN_LIST_PARAMS.charts in updates))
        next.delete(CURSOR_HISTORY_PARAM);
      return next;
    });
  }
  const showCursorHistory = (history: string[]) =>
    updateParams({ [CURSOR_HISTORY_PARAM]: history.join(CURSOR_SEPARATOR) });
  function reload() {
    experiments.reload();
    runs.reload();
  }

  return (
    <div className="experiments-layout">
      <ExperimentSidebar
        experiments={experiments}
        selectedExperimentId={experimentId}
        canEdit={canEdit}
        onSelect={(id) => updateParams({ experiment: id })}
        onCreate={() => setDialog('experiment')}
      />
      <section className="page runs-page">
        <PageHeader
          title={experiment?.name ?? text.allExperiments}
          eyebrow={project.name}
          description={
            experiment ? (
              <ExperimentSummary experiment={experiment} />
            ) : (
              project.description
            )
          }
          actions={
            <>
              <button
                type="button"
                className="button"
                aria-expanded={isRecordingGuideOpen}
                onClick={() => setRecordingGuideChoice(!isRecordingGuideOpen)}
              >
                <Terminal size={15} />
                {text.recordingGuideToggle}
              </button>
              {/* RunにはExperimentが要るので、Experimentの無いProjectはそれを作るところから始める。 */}
              {canEdit && hasNoExperiments && (
                <button className="button primary" onClick={() => setDialog('experiment')}>
                  <Plus size={15} />
                  {text.newFirstExperiment}
                </button>
              )}
              {canEdit && experiment && (
                <button className="button" onClick={() => setDialog('experimentEdit')}>
                  <Pencil size={15} />
                  {text.editExperiment}
                </button>
              )}
              {canEdit && experiments.value && !hasNoExperiments && (
                <button className="button" onClick={() => setDialog('run')}>
                  <Plus size={15} />
                  {text.newRun}
                </button>
              )}
              <button className="icon-button" onClick={reload} aria-label={text.refresh}>
                <RefreshCw size={17} />
              </button>
            </>
          }
        />
        {isRecordingGuideOpen && <RecordingConnectionGuide experiment={experiment} />}
        {savedView.notice && (
          <p className="notice" role="status">
            {savedView.notice}
          </p>
        )}
        <ErrorNotice message={savedView.openError} />
        {isListControlShown && (
          <>
            <div className="run-list-bar">
              <SavedViewsMenu
                projectId={project.id}
                actor={{ userId: user.id, role: project.role }}
                views={savedView.views}
                activeView={savedView.activeView}
                hasUnsavedChanges={savedView.isChanged}
                readCurrentState={savedView.readCurrentState}
                viewUrl={(viewId) => savedViewUrl(window.location.origin, project.id, viewId)}
                onOpen={savedView.openView}
                onSaved={savedView.finishSave}
                onDeleted={() => savedView.openView(null)}
              />
              <RunListViewActions
                columnNames={columnNames}
                isColumnVisible={isColumnVisible}
                isColumnHeldByFilter={isColumnHeldByFilter}
                onColumnToggle={(name) => savedView.setColumns(toggleColumn(columns, name))}
                isExportingCsv={csvExport.pending}
                onExportCsv={() => void exportSearchCsv()}
                isChartsOpen={isChartsOpen}
                onChartsToggle={() =>
                  updateParams({ [RUN_LIST_PARAMS.charts]: isChartsOpen ? '' : CHARTS_OPEN })
                }
              />
              {isChartsOpen && isPhone && <RunListJumpButton target={runListRef} />}
            </div>
            <RunToolbar
              searchText={searchText}
              status={status}
              kinds={kinds}
              sort={sort}
              metricNames={metricNames}
              isPhone={isPhone}
              filterRejection={filterRejection}
              onSearch={(value) => updateParams({ q: value })}
              onStatusChange={(value) => updateParams({ status: value })}
              onKindsChange={(value) => updateParams({ [RUN_LIST_PARAMS.kinds]: formatRunKinds(value) })}
              onSortChange={(value) => updateParams({ sort: value })}
            />
          </>
        )}
        {isChartsOpen && isListControlShown && (
          <ChartPanelLayoutSourceContext.Provider value={savedView.chartLayoutSource}>
            <RunListCharts
              projectId={project.id}
              conditions={searchConditions}
              selectedIds={selectedIds}
              pageRuns={shownRuns}
            />
          </ChartPanelLayoutSourceContext.Provider>
        )}
        <ErrorNotice message={mutation.error} />
        <ErrorNotice message={csvExport.error} />
        {isExportTruncated && (
          <p className="notice" role="status">
            {text.exportRunsTruncated}
          </p>
        )}
        <Resource query={runs}>
          {(page) => (
            // ［Runの一覧へ］（図を開いたスマートフォン）の移り先。フォーカスを受けて名前を読み上げる。
            <section ref={runListRef} className="run-list-results" aria-label={text.runList} tabIndex={-1}>
              <RunSelectionBar
                projectId={project.id}
                selectedIds={selectedIds}
                canEdit={canEdit}
                onAddTag={() => setDialog('tag')}
                onClear={() => setSelectedIds([])}
              />
              <RunTable
                projectId={project.id}
                runs={page.items}
                columns={shownColumns}
                onColumnsChange={savedView.setColumns}
                selectedIds={selectedIds}
                onSelectedIdsChange={setSelectedIds}
                empty={runListEmptyMessage({
                  isNarrowed,
                  experimentCount: experiments.value?.length,
                  isExperimentChosen: Boolean(experiment),
                  canEdit,
                })}
              />
              {(page.items.length > 0 || isNarrowed) && (
                <RunPagination
                  pageNumber={cursorHistory.length + 1}
                  shownCount={page.items.length}
                  pageSize={RUNS_PER_PAGE}
                  hasNextPage={page.nextCursor !== null}
                  onFirst={() => showCursorHistory([])}
                  onPrevious={() => showCursorHistory(cursorHistory.slice(0, -1))}
                  onNext={() =>
                    page.nextCursor && showCursorHistory([...cursorHistory, page.nextCursor])
                  }
                />
              )}
            </section>
          )}
        </Resource>
      </section>
      {dialog === 'experiment' && (
        <ExperimentDialog
          projectId={project.id}
          experiments={experiments.value}
          onClose={() => setDialog(null)}
          onCreated={(created) => {
            setDialog(null);
            setCreatedExperiment(created);
            reload();
            updateParams({ experiment: created.id });
          }}
          onOpenExisting={(existing) => {
            setDialog(null);
            updateParams({ experiment: existing.id });
          }}
        />
      )}
      {dialog === 'experimentEdit' && experiment && (
        <ExperimentEditDialog
          experiment={experiment}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null);
            reload();
          }}
        />
      )}
      {dialog === 'run' && (
        <RunDialog
          experimentId={experimentId}
          onClose={() => setDialog(null)}
          onSaved={(saved) => {
            setDialog(null);
            navigate(`/projects/${project.id}/runs/${saved.id}`);
          }}
        />
      )}
      {dialog === 'tag' && (
        <FormDialog
          title={text.addTag}
          submitLabel={text.add}
          fields={[
            { name: 'key', label: text.tagKey, required: true },
            { name: 'value', label: text.tagValue, required: true },
          ]}
          onClose={() => setDialog(null)}
          onSubmit={async (values) => {
            // マージの前に今のタグを読み、ポーリングで得た古い状態でほかの編集を消さないようにする。
            for (const id of selectedIds) {
              const run = await trackingApi.run(project.id, id);
              await trackingApi.updateRun(project.id, id, {
                tags: {
                  ...run.tags,
                  [getFieldValue(values, 'key')]: getFieldValue(values, 'value'),
                },
              });
            }
            return true;
          }}
          onSaved={() => {
            setDialog(null);
            reload();
          }}
        />
      )}
    </div>
  );
}
