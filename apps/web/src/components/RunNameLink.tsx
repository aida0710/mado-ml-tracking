import { Link } from 'react-router-dom';
import { useRun } from '../hooks/useRun';

/** Runへの名前のリンク。名前は自分で読み込み、届くまで、または失敗したらidのまま表示する。 */
export function RunNameLink({ projectId, runId }: { projectId: string; runId: string }) {
  const run = useRun(projectId, runId);
  return (
    <Link to={`/projects/${projectId}/runs/${runId}`} title={runId}>
      {run.value?.name ?? runId}
    </Link>
  );
}
