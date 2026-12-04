import { Link } from 'react-router-dom';
import type { Hook, JobListItem } from '@mmt/contracts';
import { jobArrayMemberLabel, shortId } from '../lib/jobDisplay';
import { workflowPath } from '../lib/workflowPath';
import { useLocale } from '../i18n/useLocale';
import { text } from '../i18n/catalog';
import { jobsTextTemplates } from '../i18n/jobs';

/**
 * 人のほかにJobを始めたもの。Sweepの試行、自動実行ルール、ワークフローの実行、フック、ドライバーの
 * Job（親Job）、Jobが属するarray。Jobsの一覧の行と詳細で同じ書き方にする。
 */
export function JobOrigin({
  job,
  projectId,
  hooks,
  onSelectJob,
  onSelectArray,
}: {
  job: JobListItem;
  projectId: string;
  hooks: Hook[];
  onSelectJob: (jobId: string) => void;
  onSelectArray: (arrayGroupId: string) => void;
}) {
  useLocale();
  const arrayMember = jobArrayMemberLabel(job);
  const { hookId, parentJobId, arrayGroupId, sweepTrial, automationRule, workflowExecution } = job;
  return (
    <>
      {sweepTrial && (
        <Link to={`/projects/${projectId}/sweeps/${sweepTrial.sweepId}`}>
          {jobsTextTemplates.jobSweepTrialOrigin(sweepTrial.sweepName, sweepTrial.trialIndex)}
        </Link>
      )}
      {automationRule && (
        <span title={automationRule.ruleId}>
          {jobsTextTemplates.jobAutomationOrigin(automationRule.ruleName)}
        </span>
      )}
      {workflowExecution && (
        <Link to={workflowPath(projectId, workflowExecution)}>{text.jobWorkflowOrigin}</Link>
      )}
      {hookId && (
        <Link to={`/projects/${projectId}/hooks?hook=${hookId}`} title={hookId}>
          {text.jobHook}: {hooks.find((hook) => hook.id === hookId)?.name ?? shortId(hookId)}
        </Link>
      )}
      {parentJobId && (
        <button className="link-button" title={parentJobId} onClick={() => onSelectJob(parentJobId)}>
          {text.parentJob}: <span className="mono">{shortId(parentJobId)}</span>
        </button>
      )}
      {arrayGroupId && arrayMember && (
        <button className="link-button" title={arrayGroupId} onClick={() => onSelectArray(arrayGroupId)}>
          {text.jobArray} <span className="mono">{arrayMember}</span>
        </button>
      )}
    </>
  );
}
