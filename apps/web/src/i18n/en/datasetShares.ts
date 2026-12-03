export const datasetSharesText = {
  datasetShares: 'Dataset sharing',
  datasetSharesDescription:
    'Projects this one shares with can find its dataset versions by file name and add them as lineage parents. Use it to connect the lineage of steps that run in separate projects, such as ingestion and preprocessing.',
  datasetSharedWith: 'Shared with',
  datasetSharedFrom: 'Shared with this project by',
  datasetSharesEmpty: 'No shares',
  datasetShareAdd: 'Share with a project',
  datasetShareProject: 'Project to share with',
  datasetShareNoCandidates: 'There is no project to share with.',
  datasetShareCreatedAt: 'Shared at',
  datasetShareRemove: 'Stop sharing',
  datasetShareRemoveConfirm:
    'Stop sharing. Versions the other project already added as parents stay recorded and remain in its lineage.',
  datasetShareAdminOnly: 'Only admins of this project can add or remove shares.',
} as const;
