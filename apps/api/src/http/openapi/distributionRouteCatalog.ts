import * as contract from '@mmt/contracts/schemas';
import {
  datasetVersionDistributionCreateSchema,
  distributionHistoryQuerySchema,
  distributionQueryRequestSchema,
  distributionSourceSelectionSchema,
  runDistributionCreateSchema,
} from '../../domain/distributions/distributionValidation.js';
import { PROJECT_VIEWER, projectEditor, routeError, type NativeRoute } from './nativeRoute.js';

const RUN = '/api/projects/:p/runs/:r';
const DATASET_VERSION = '/api/projects/:p/datasets/:id/versions/:v';
const PROJECT = '/api/projects/:p';
const DISTRIBUTION_INPUT_ERRORS = routeError(
  422,
  'distribution_invalid',
  'distribution_duplicate_item',
);

export const DISTRIBUTION_ROUTES: readonly NativeRoute[] = [
  {
    method: 'post',
    path: `${RUN}/distributions`,
    tag: 'distributions',
    summary: 'Runのstepごとの分布を記録（同じkeyとstepに同じ内容なら記録済みを返す）',
    access: projectEditor('runs:write'),
    body: runDistributionCreateSchema,
    responses: { 201: contract.distributionListSchema },
    errors: [
      ...routeError(409, 'distribution_conflict', 'run_finalized'),
      ...DISTRIBUTION_INPUT_ERRORS,
      ...routeError(422, 'sync_timestamp_in_future'),
    ],
  },
  {
    method: 'get',
    path: `${RUN}/distributions/history`,
    tag: 'distributions',
    summary: '1つのRunの1つのkeyの分布をstep順に（多ければ間引く）',
    access: PROJECT_VIEWER,
    query: distributionHistoryQuerySchema,
    responses: { 200: contract.distributionHistorySchema },
  },
  {
    method: 'post',
    path: `${DATASET_VERSION}/distributions`,
    tag: 'distributions',
    summary: 'DatasetVersionにkeyごとの分布を記録（同じkeyに同じ内容なら記録済みを返す）',
    access: projectEditor('registry:write'),
    body: datasetVersionDistributionCreateSchema,
    responses: { 201: contract.distributionListSchema },
    errors: [...routeError(409, 'distribution_conflict'), ...DISTRIBUTION_INPUT_ERRORS],
  },
  {
    method: 'get',
    path: `${DATASET_VERSION}/distributions`,
    tag: 'distributions',
    summary: 'DatasetVersionの分布（key順）',
    access: PROJECT_VIEWER,
    responses: { 200: contract.distributionListSchema },
  },
  {
    method: 'delete',
    path: `${DATASET_VERSION}/distributions/:distributionId`,
    tag: 'distributions',
    summary: 'DatasetVersionの分布を削除（監査ログに残す）',
    access: projectEditor('registry:write'),
    responses: { 204: null },
  },
  {
    method: 'post',
    path: `${PROJECT}/distributions/keys`,
    tag: 'distributions',
    summary: '対象（Run・DatasetVersion）の分布のkeyと種類',
    access: PROJECT_VIEWER,
    body: distributionSourceSelectionSchema,
    responses: { 200: contract.distributionKeyListSchema },
    errors: routeError(422, 'too_many_runs'),
  },
  {
    method: 'post',
    path: `${PROJECT}/distributions/query`,
    tag: 'distributions',
    summary: '1つのkeyの分布を対象ごとに、または合計・平均で',
    access: PROJECT_VIEWER,
    body: distributionQueryRequestSchema,
    responses: { 200: contract.distributionQueryResultSchema },
    errors: routeError(422, 'too_many_runs', 'too_many_groups', 'distribution_not_additive'),
  },
];
