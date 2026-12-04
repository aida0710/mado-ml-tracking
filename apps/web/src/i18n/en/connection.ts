// Python SDK（mado-tracking）から記録する手順の案内。プロジェクト設定とExperimentsの画面に出す。
export const connectionText = {
  recordingConnection: 'Connect from SDK',
  recordingGuideToggle: 'Record with SDK',
  projectId: 'Project ID',
  experimentId: 'Experiment ID',
  recordingSdkInstall: 'Install (Python 3.11 or later)',
  recordingEnvironment: 'Environment variables (enter the token when running)',
  recordingPython: 'Python example',
  recordingExamples: 'Setup examples (install, environment variables, Python)',
  recordingTokenIssuedIn: 'Issue the API token in',
  recordingSdkExperimentByName:
    'Pass experiment_name="experiment name" to start_run to choose the experiment by name instead of ID. If no experiment has that name, one is created.',
  recordingSdkNamedExperiment:
    "If no experiment named experiment_name exists, one is created. Select an experiment in Experiments and open “Record with SDK” to get an example with that experiment's ID.",
  recordingServiceAccountHint:
    'Use a service account token for long-running automation and workers. SSO user tokens stop working seven days after the last group verification.',
} as const;
