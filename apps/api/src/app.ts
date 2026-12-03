import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { bodyLimit } from 'hono/body-limit';
import {
  ArtifactRangeError,
  createArtifactStoresFromEnv,
  describeEnvironmentBackends,
  createNotificationSenders,
  type ArtifactStores,
  type NotificationSenders,
} from '@mmt/platform';
import type { ApiConfig } from './config.js';
import type { Database } from './db/database.js';
import { DomainError } from './domain/errors.js';
import { idpManagesGlobalRole } from './domain/oidcRolePolicy.js';
import { authentication } from './http/authMiddleware.js';
import { jobTokenGuard } from './http/jobTokenGuard.js';
import {
  MAX_DATASET_VERSION_BODY_BYTES,
  MAX_JSON_BODY_BYTES,
  SYNC_BATCH_MAX_BYTES,
} from './http/requestBodyLimits.js';
import { apiErrorBody, asDomainError } from './http/apiErrorResponse.js';
import { isAllowedOrigin } from './http/originPolicy.js';
import { clientAddress } from './http/requestMetadata.js';
import { principal, type ApiContext, type ApiEnvironment } from './http/request.js';
import {
  formatMlflowError,
  isMlflowArtifactUpload,
  isMlflowRequest,
  isMlflowRequestWithoutProject,
  mlflowProjectMissingError,
} from './mlflow/errors.js';
import { mlflowInformationRoutes } from './mlflow/informationRoutes.js';
import { mlflowUiLinkRoutes } from './mlflow/uiLinkRoutes.js';
import { mlflowTrackingRoutes } from './mlflow/tracking/index.js';
import { mlflowModelRoutes } from './mlflow/models/index.js';
import { mlflowArtifactRoutes } from './mlflow/artifacts/index.js';
import { MlflowMultipartUploadService } from './mlflow/artifacts/multipartUploadService.js';
import { AuthService } from './services/authService.js';
import { ArtifactService } from './services/artifactService.js';
import { ArtifactMediaInfoService } from './services/artifactMediaInfoService.js';
import { ArtifactPreviewService } from './services/artifactPreviewService.js';
import { ArtifactUploadService } from './services/artifactUploadService.js';
import { ArtifactUploadFinalizer } from './services/artifactUploadFinalizer.js';
import { ArtifactUploadSweeper } from './services/artifactUploadSweeper.js';
import { ArtifactDeletionService } from './services/artifactDeletionService.js';
import { ArtifactReferenceService } from './services/artifactReferenceService.js';
import { DatasetFolderUploadService } from './services/datasetFolderUploadService.js';
import { ArtifactGarbageCollector } from './services/artifactGarbageCollector.js';
import { ArtifactUsageService } from './services/artifactUsageService.js';
import { ProjectService } from './services/projectService.js';
import { DatasetVersionParentService } from './services/datasetVersionParentService.js';
import { datasetVersionParentRoutes } from './routes/datasetVersionParentRoutes.js';
import { LineageRelationService } from './services/lineageRelationService.js';
import { lineageRelationRoutes } from './routes/lineageRelationRoutes.js';
import { TrainingDataStageService } from './services/trainingDataStageService.js';
import { trainingDataStageRoutes } from './routes/trainingDataStageRoutes.js';
import { ModelTrainingSourceService } from './services/modelTrainingSourceService.js';
import { modelTrainingSourceRoutes } from './routes/modelTrainingSourceRoutes.js';
import { RegistryService } from './services/registryService.js';
import { RegistryLookupService } from './services/registryLookupService.js';
import { DatasetContentService } from './services/datasetContentService.js';
import { DatasetVersionDeletionService } from './services/datasetVersionDeletionService.js';
import { RunService } from './services/runService.js';
import { RunSearchService } from './services/runSearchService.js';
import { MetricSeriesService } from './services/metricSeriesService.js';
import { DistributionReadService } from './services/distributionReadService.js';
import { DistributionRecordService } from './services/distributionRecordService.js';
import { RunAnalysisService } from './services/runAnalysisService.js';
import { TaskService } from './services/taskService.js';
import { WorkflowDefinitionService } from './services/workflowDefinitionService.js';
import { WorkflowExecutionService } from './services/workflowExecutionService.js';
import { WorkflowExecutor } from './services/workflowExecutor.js';
import { WorkflowScheduler } from './services/workflowScheduler.js';
import { PreprocessingReportService } from './services/preprocessingReportService.js';
import { RunDatasetUsageService } from './services/runDatasetUsageService.js';
import { workflowRoutes } from './routes/workflowRoutes.js';
import { preprocessingReportRoutes } from './routes/preprocessingReportRoutes.js';
import { runDatasetUsageRoutes } from './routes/runDatasetUsageRoutes.js';
import { AuditService } from './services/auditService.js';
import {
  RunCompletionService,
  type RunCompletionHandler,
} from './services/runCompletionService.js';
import { OutputRegistrationHandler } from './services/outputRegistrationHandler.js';
import { RunOutputRegistrationService } from './services/runOutputRegistrationService.js';
import { runOutputRegistrationRoutes } from './routes/runOutputRegistrationRoutes.js';
import { RepositoryFilesService } from './services/repositoryFilesService.js';
import { GitRepositoryReader, type RepositoryReader } from './services/repositoryReader.js';
import { ModelAutomationService } from './services/modelAutomationService.js';
import { LineageService } from './services/lineageService.js';
import { TargetService } from './services/targetService.js';
import { TargetCheckService } from './services/targetCheckService.js';
import { TargetDirectoryListingService } from './services/targetDirectoryListingService.js';
import { targetCheckRoutes } from './routes/targetCheckRoutes.js';
import { JobService } from './services/jobService.js';
import { JobTokenService } from './services/jobTokenService.js';
import { WorkerService } from './services/workerService.js';
import { SiteSubmissionService } from './services/siteSubmissionService.js';
import { LauncherService } from './services/launcherService.js';
import { SiteJobShellService } from './services/siteJobShellService.js';
import { SitePersonalSettingsService } from './services/sitePersonalSettingsService.js';
import { SiteKeyService } from './services/siteKeyService.js';
import { SiteConnectionCheckService } from './services/siteConnectionCheckService.js';
import { RunnerService } from './services/runnerService.js';
import { JobArrayService } from './services/jobArrayService.js';
import { SiteJobMonitor } from './services/siteJobMonitor.js';
import {
  NO_IMAGE_PLATFORM_CHECK,
  RegistryImagePlatformChecker,
} from './services/imagePlatformChecker.js';
import { HookDispatcher } from './services/hookDispatcher.js';
import { HookService } from './services/hookService.js';
import { HookRunHandler } from './services/hookRunHandler.js';
import { HookSweeper } from './services/hookSweeper.js';
import { JobArrayCompletionHandler } from './services/jobArrayCompletionHandler.js';
import { ChildJobService } from './services/childJobService.js';
import { childJobRoutes, hookRoutes, webhookRoutes } from './routes/hookRoutes.js';
import type { ModelRegistrationListener } from './services/modelAutomationService.js';
import type { CheckpointListener } from './services/checkpointService.js';
import { RunOutputDeclarationService } from './services/runOutputDeclarationService.js';
import { TokenService } from './services/tokenService.js';
import { ServiceAccountService } from './services/serviceAccountService.js';
import { EvaluationService } from './services/evaluationService.js';
import { ModelEvaluationService } from './services/modelEvaluationService.js';
import { PromotionService } from './services/promotionService.js';
import { PromotionRunHandler } from './services/promotionRunHandler.js';
import {
  DataCatalogConnectionService,
  type DataCatalogClientFactory,
} from './services/dataCatalogConnectionService.js';
import { AutomationSourceRunHandler } from './services/automationSourceRunHandler.js';
import { AutomationChainHandler } from './services/automationChainHandler.js';
import { AutomationRetryHandler } from './services/automationRetryHandler.js';
import { AutomationPendingSweeper } from './services/automationPendingSweeper.js';
import { RunNoteService } from './services/runNoteService.js';
import { RunResumeService } from './services/runResumeService.js';
import { RunSyncService } from './services/runSyncService.js';
import { OpenLineageService } from './services/openLineageService.js';
import { DatasetFileNameService } from './services/datasetFileNameService.js';
import { ProjectDatasetShareService } from './services/projectDatasetShareService.js';
import { CheckpointService } from './services/checkpointService.js';
import { MediaTableService } from './services/mediaTableService.js';
import { RunMediaService } from './services/runMediaService.js';
import { CommentService } from './services/commentService.js';
import { createCommentTargetRegistry } from './services/commentTargets.js';
import { ReportService } from './services/reportService.js';
import { ReportSnapshotService } from './services/reportSnapshotService.js';
import { reportCommentTarget } from './services/reportCommentTarget.js';
import { SweepController } from './services/sweepController.js';
import { SweepScheduler } from './services/sweepScheduler.js';
import { SweepService } from './services/sweepService.js';
import { SweepTrialCompletionHandler } from './services/sweepTrialCompletionHandler.js';
import { requireScope } from './services/accessService.js';
import { authRoutes } from './routes/authRoutes.js';
import { currentTokenRoutes } from './routes/currentTokenRoutes.js';
import { auditRoutes } from './routes/auditRoutes.js';
import { projectRoutes } from './routes/projectRoutes.js';
import { registryRoutes } from './routes/registryRoutes.js';
import { registryLookupRoutes } from './routes/registryLookupRoutes.js';
import { modelAutomationRoutes } from './routes/modelAutomationRoutes.js';
import { runRoutes } from './routes/runRoutes.js';
import { runSearchRoutes } from './routes/runSearchRoutes.js';
import { RunComparisonService } from './services/runComparisonService.js';
import { RunExportService } from './services/runExportService.js';
import { metricSeriesRoutes } from './routes/metricSeriesRoutes.js';
import { distributionRoutes } from './routes/distributionRoutes.js';
import { runAnalysisRoutes } from './routes/runAnalysisRoutes.js';
import { taskRoutes } from './routes/taskRoutes.js';
import { repositoryRoutes } from './routes/repositoryRoutes.js';
import { artifactRoutes } from './routes/artifactRoutes.js';
import { datasetFolderUploadRoutes } from './routes/datasetFolderUploadRoutes.js';
import { artifactMediaInfoRoutes } from './routes/artifactMediaInfoRoutes.js';
import { artifactPreviewRoutes } from './routes/artifactPreviewRoutes.js';
import { artifactUploadRoutes, PART_SHA256_HEADER } from './routes/artifactUploadRoutes.js';
import {
  jobRoutes,
  targetRoutes,
  workerPresenceRoutes,
  workerRoutes,
} from './routes/executionRoutes.js';
import {
  jobArrayRoutes,
  manualSubmissionRoutes,
  runnerRoutes,
} from './routes/siteExecutionRoutes.js';
import { siteComputerRoutes } from './routes/siteComputerRoutes.js';
import { launcherAdminRoutes, launcherRuntimeRoutes } from './routes/launcherRoutes.js';
import { tokenRoutes } from './routes/tokenRoutes.js';
import { serviceAccountRoutes } from './routes/serviceAccountRoutes.js';
import { dataCatalogPluginRoutes } from './routes/dataCatalogPluginRoutes.js';
import { dataCatalogStorageRoutes } from './routes/dataCatalogStorageRoutes.js';
import { versionStorageConnectionRoutes } from './routes/versionStorageConnectionRoutes.js';
import { storageConnectionReassignmentRoutes } from './routes/storageConnectionReassignmentRoutes.js';
import { StorageConnectionReassignmentService } from './services/storageConnectionReassignmentService.js';
import { VersionStorageConnectionService } from './services/versionStorageConnectionService.js';
import { evaluationRoutes } from './routes/evaluationRoutes.js';
import { modelEvaluationRoutes } from './routes/modelEvaluationRoutes.js';
import { promotionRoutes } from './routes/promotionRoutes.js';
import { aliasProtectionRoutes } from './routes/aliasProtectionRoutes.js';
import { AliasProtectionService } from './services/aliasProtectionService.js';
import { runNoteRoutes } from './routes/runNoteRoutes.js';
import { runResumeRoutes } from './routes/runResumeRoutes.js';
import { runSyncRoutes } from './routes/runSyncRoutes.js';
import { openLineageRoutes } from './routes/openLineageRoutes.js';
import { projectDatasetShareRoutes } from './routes/projectDatasetShareRoutes.js';
import { checkpointRoutes } from './routes/checkpointRoutes.js';
import { runMediaRoutes } from './routes/runMediaRoutes.js';
import { commentRoutes } from './routes/commentRoutes.js';
import { reportRoutes } from './routes/reportRoutes.js';
import { userRoutes } from './routes/userRoutes.js';
import { ProjectGroupBindingService } from './services/projectGroupBindingService.js';
import { UserDirectoryService } from './services/userDirectoryService.js';
import { ArtifactStoreRegistry } from './services/artifactStoreRegistry.js';
import { StorageBackendService } from './services/storageBackendService.js';
import { storageBackendRoutes } from './routes/storageBackendRoutes.js';
import { StorageDirectoryService } from './services/storageDirectoryService.js';
import { ProjectAdministrationService } from './services/projectAdministrationService.js';
import { adminProjectRoutes } from './routes/adminProjectRoutes.js';
import { sweepRoutes } from './routes/sweepRoutes.js';
import { UserAdministrationService } from './services/userAdministrationService.js';
import { AccountService } from './services/accountService.js';
import { adminUserRoutes } from './routes/adminUserRoutes.js';
import { accountRoutes } from './routes/accountRoutes.js';
import { argon2idPasswordHasher } from './auth/passwordHasher.js';
import { NotificationService } from './services/notificationService.js';
import { NotificationDispatcher } from './services/notificationDispatcher.js';
import { NotificationRunHandler } from './services/notificationRunHandler.js';
import { notificationRoutes } from './routes/notificationRoutes.js';
import { SavedViewService } from './services/savedViewService.js';
import { savedViewRoutes } from './routes/savedViewRoutes.js';
import { openapiRoutes } from './routes/openapiRoutes.js';
import { healthRoutes } from './routes/healthRoutes.js';
import { OperationsMonitor } from './services/operationsMonitor.js';
import { OperationsAlertService } from './services/operationsAlertService.js';
import { operationsOverviewRoutes, operationsRoutes } from './routes/operationsRoutes.js';

export interface ApplicationOptions {
  config: ApiConfig;
  database: Database;
  /** 環境変数で決まる保存先。DBで設定した保存先はArtifactStoreRegistryが加える。 */
  stores?: ArtifactStores;
  environment?: NodeJS.ProcessEnv;
  dataCatalogClientFactory?: DataCatalogClientFactory;
  repositoryReader?: RepositoryReader;
  /** 通知先の種類ごとの送信処理。既定はHTTPのSlackとwebhookで、SMTPがあればメールも加わる。 */
  notificationSenders?: NotificationSenders;
  /** SSOのsessionの再確認とtokenの同期確認に使う時刻の取得元。テストでは時刻を進める。 */
  clock?: () => Date;
}

// アップロードセッションのpartは、JSONでなくpartの大きさまでの生のバイト列。
const ARTIFACT_UPLOAD_PART_PATH = /\/artifact-uploads\/[^/]+\/parts\/[^/]+$/;
const SYNC_BATCH_PATH = /^\/api\/projects\/[^/]+\/sync\/runs\/[^/]+\/batches$/;
const DATASET_VERSION_CREATE_PATH = /^\/api\/projects\/[^/]+\/datasets\/[^/]+\/versions$/;
// OpenLineageのイベントは出力のバージョンのファイルの一覧を持てるので、バージョンの作成と同じ上限にする。
const OPENLINEAGE_LINEAGE_PATH = /^\/api\/projects\/[^/]+\/openlineage\/api\/v1\/lineage$/;

export function createApplication(options: ApplicationOptions) {
  const { config, database } = options;
  const stores = new ArtifactStoreRegistry({
    database,
    environmentStores: options.stores ?? createArtifactStoresFromEnv(options.environment),
    secretKey: config.storageSecretKey,
  });
  // 最初のリクエストを待たせないよう、DBの保存先をここで読み込む。失敗したら使うときに再試行する。
  void stores.ensureLoaded();
  const storageBackends = new StorageBackendService({
    database,
    registry: stores,
    secretKey: config.storageSecretKey,
    environmentBackends: describeEnvironmentBackends(options.environment ?? process.env),
  });
  const auth = new AuthService(database, config, { clock: options.clock });
  const audit = new AuditService(database);
  // 無効にした保存先も自分のArtifactは返し続けるが、Projectの保存先には選べない。
  const projects = new ProjectService(database, () => stores.writableBackends());
  // ハンドラは、終了状態へ移るトランザクションの中でこの順に動く。出力の登録は保留中の
  // 自動実行より前に置き、そこで作られたバージョンが同じ完了処理で始まるようにする。
  // ハンドラはrunCompletionから作るサービスに依存するので、そのサービスができてから
  // この配列（RunCompletionServiceが参照で持つ）に足す。
  const terminalHandlers: RunCompletionHandler[] = [];
  const runCompletion = new RunCompletionService(terminalHandlers);
  const runs = new RunService(database, runCompletion);
  const runSearch = new RunSearchService(database);
  const metricSeries = new MetricSeriesService(database, runSearch);
  const distributionRecords = new DistributionRecordService(database);
  const distributionReads = new DistributionReadService(database, runSearch);
  const runAnalysis = new RunAnalysisService(database, runSearch);
  const runComparison = new RunComparisonService(database, metricSeries);
  const runExport = new RunExportService(
    database,
    { runSearch, runComparison },
    { maxRows: config.csvExportMaxRows },
  );
  const lineage = new LineageService(database);
  const artifacts = new ArtifactService(database, stores, {
    maxBytes: config.artifactMaxBytes,
  });
  const artifactUploads = new ArtifactUploadService(database, stores, {
    maxBytes: config.artifactMaxBytes,
  });
  // フックは保存されたcheckpointと登録されたバージョンを受け取る。どちらの配列も、フックが
  // できてから埋める（フックは下で作るサービスから組み立てる）。
  const checkpointListeners: CheckpointListener[] = [];
  const registrationListeners: ModelRegistrationListener[] = [];
  const checkpoints = new CheckpointService(
    database,
    { keepCount: config.checkpointKeepCount },
    checkpointListeners,
  );
  const runMedia = new RunMediaService(database, new MediaTableService(artifacts));
  const mlflowMultipartUploads = new MlflowMultipartUploadService({
    database,
    stores,
    uploads: artifactUploads,
    finalizeWaitMs: config.uploadFinalizeWaitMs,
    checkpoints,
  });
  // MLflowのmultipartを無効にしても対応付けは続け、開いているsessionが最後まで終わるようにする。
  const artifactUploadFinalizer = new ArtifactUploadFinalizer({
    database,
    stores,
    onRegistered: mlflowMultipartUploads.mapRegisteredArtifact,
  });
  const artifactMediaInfo = new ArtifactMediaInfoService(database);
  // プレビューは別プロセスのプレビューworker（previewWorker.ts）が作る。
  const artifactPreviews = new ArtifactPreviewService(database);
  const artifactUploadSweeper = new ArtifactUploadSweeper({ database, stores });
  const artifactDeletions = new ArtifactDeletionService(database);
  const artifactUsage = new ArtifactUsageService(database, config.artifactDeleteGraceDays);
  // ガベージコレクタがアップロードのsweeperも動かすので、保存領域の後片付けは1つのループで回る。
  const artifactGarbageCollector = new ArtifactGarbageCollector({
    database,
    stores,
    uploadSweeper: artifactUploadSweeper,
    deleteGraceDays: config.artifactDeleteGraceDays,
  });
  const targets = new TargetService(database, config);
  const targetChecks = new TargetCheckService(database, config);
  const targetDirectoryListings = new TargetDirectoryListingService(database);
  const jobTokens = new JobTokenService(database);
  const imagePlatforms =
    config.imagePlatformCheck === 'enforce'
      ? new RegistryImagePlatformChecker({ credentials: config.registryCredentials })
      : NO_IMAGE_PLATFORM_CHECK;
  const jobs = new JobService({ database, runs, config, runCompletion, jobTokens, imagePlatforms });
  const tasks = new TaskService(database, runs, jobs);
  const workflowDefinitions = new WorkflowDefinitionService(database);
  const workflowExecutor = new WorkflowExecutor(tasks);
  const workflowExecutions = new WorkflowExecutionService({
    database,
    jobs,
    executor: workflowExecutor,
  });
  const workflowScheduler = new WorkflowScheduler(database, workflowExecutor);
  const preprocessingReports = new PreprocessingReportService(database);
  const runDatasetUsage = new RunDatasetUsageService(database);
  const gitRepositories = new GitRepositoryReader({ ssh: config.repositorySsh });
  const repositories = new RepositoryFilesService(
    database,
    options.repositoryReader ?? ((request) => gitRepositories.read(request)),
  );
  const automation = new ModelAutomationService({
    database,
    runs,
    jobs,
    webOrigin: config.webOrigin,
    registrationListeners,
  });
  const jobArrays = new JobArrayService({ database, runs, jobs });
  const hookDispatcher = new HookDispatcher({ runs, jobs, jobArrays });
  registrationListeners.push(hookDispatcher);
  checkpointListeners.push(hookDispatcher);
  const arrayCompletion = new JobArrayCompletionHandler(hookDispatcher);
  const hookSweeper = new HookSweeper(database, hookDispatcher, arrayCompletion);
  const hooks = new HookService({ database, dispatcher: hookDispatcher, jobs, config, clock: options.clock });
  const childJobs = new ChildJobService({ database, runs, jobs, jobArrays });
  const automationSweeper = new AutomationPendingSweeper(database, automation);
  const dataCatalogConnection = new DataCatalogConnectionService({
    database,
    secretKey: config.pluginSecretKey,
    clientFactory: options.dataCatalogClientFactory,
  });
  const registry = new RegistryService(database, automation, dataCatalogConnection);
  // 出力の登録は、元Runのハンドラが保留中の自動実行を解放するより前に動かす。
  terminalHandlers.push(new OutputRegistrationHandler(registry));
  terminalHandlers.push(new AutomationSourceRunHandler(automation));
  terminalHandlers.push(new AutomationChainHandler(automation));
  // 昇格は自動実行の連鎖のあとに置く（全体の順序: 出力、保留、連鎖、昇格）。
  const promotion = new PromotionService(database);
  terminalHandlers.push(new PromotionRunHandler(promotion));
  // 自動の再試行は昇格のあとに置き、失敗した評価を判定してから再試行を始める。
  terminalHandlers.push(new AutomationRetryHandler(automation));
  // Sweepのtrialは、連鎖・昇格・自動の再試行のあと、通知の前に置く。
  const sweepController = new SweepController(tasks, jobs);
  terminalHandlers.push(new SweepTrialCompletionHandler(sweepController));
  // arrayとフックは、再試行を積む可能性のあるすべてのハンドラのあとに置く。これで、再試行が
  // 残るメンバーがいるarrayは開いたままになり、フックはRunの最後の状態を見る。
  terminalHandlers.push(arrayCompletion);
  terminalHandlers.push(new HookRunHandler(hookDispatcher));
  // 通知は全体のハンドラの順序の最後に置く（出力、保留、連鎖、昇格、再試行、Sweep、array、
  // フックのあと）。
  terminalHandlers.push(new NotificationRunHandler({ webOrigin: config.webOrigin }));
  const sweeps = new SweepService(database, jobs, sweepController);
  const sweepScheduler = new SweepScheduler(database, sweepController);
  const outputDeclarations = new RunOutputDeclarationService(registry);
  const worker = new WorkerService({ database, jobs, config, runCompletion, outputDeclarations });
  const siteSubmissions = new SiteSubmissionService({ database, jobs, runCompletion });
  const launchers = new LauncherService(database);
  const runner = new RunnerService({ database, jobs, runCompletion, outputDeclarations });
  const siteJobMonitor = new SiteJobMonitor(database, runCompletion);
  const tokens = new TokenService({ database, tokenDefaultLifetimeDays: config.tokenDefaultLifetimeDays });
  const evaluation = new EvaluationService(database);
  const notificationSenders =
    options.notificationSenders ?? createNotificationSenders({ smtp: config.smtp });
  const notificationEnvironment = options.environment ?? process.env;
  const notifications = new NotificationService({
    database,
    senders: notificationSenders,
    environment: notificationEnvironment,
  });
  const notificationDispatcher = new NotificationDispatcher(database, {
    senders: notificationSenders,
    environment: notificationEnvironment,
  });
  const runNotes = new RunNoteService(database);
  const runResumes = new RunResumeService(database, runCompletion);
  const runSync = new RunSyncService(database, { runs, runCompletion });
  const openLineage = new OpenLineageService(database, {
    runs,
    runCompletion,
    dataCatalog: dataCatalogConnection,
  });
  const commentTargets = createCommentTargetRegistry();
  commentTargets.registerCommentTarget('report', reportCommentTarget);
  const comments = new CommentService(database, commentTargets);
  const reports = new ReportService(database, {
    snapshots: new ReportSnapshotService(database, {
      runSearch,
      metricSeries,
      distributionReads,
      runAnalysis,
      runMedia,
    }),
    runMedia,
    snapshotMaxBytes: config.reportSnapshotMaxBytes,
  });
  const savedViews = new SavedViewService(database);
  const operationsMonitor = new OperationsMonitor(database, { webOrigin: config.webOrigin });
  const operationsAlerts = new OperationsAlertService(database);
  const app = new Hono<ApiEnvironment>();
  // tracking URIにProjectが無いとMLflowの経路はどれにも合わないので、そうした呼び出しには、
  // 拒否された場合（tokenの拒否だと原因が隠れる）も見つからない場合も、先に使うべきURIを返す。
  const answerMlflowRequestWithoutProject = (context: ApiContext) => {
    const missingProject = mlflowProjectMissingError(config.publicUrl);
    return context.json(missingProject.body, missingProject.status);
  };
  app.onError((error, context) => {
    if (isMlflowRequestWithoutProject(context.req.path))
      return answerMlflowRequestWithoutProject(context);
    if (isMlflowRequest(context.req.path)) {
      const response = formatMlflowError(error);
      if (error instanceof ArtifactRangeError)
        context.header('Content-Range', `bytes */${error.totalSize}`);
      if (response.status >= 500 && !(error instanceof DomainError))
        console.error(JSON.stringify({ event: 'mlflow_request_failed', name: error.name }));
      return context.json(response.body, response.status);
    }
    if (error instanceof ArtifactRangeError)
      context.header('Content-Range', `bytes */${error.totalSize}`);
    const failure = asDomainError(error);
    return context.json(apiErrorBody(failure), failure.status);
  });
  app.notFound((context) => {
    if (isMlflowRequestWithoutProject(context.req.path))
      return answerMlflowRequestWithoutProject(context);
    if (isMlflowRequest(context.req.path))
      return context.json(
        { error_code: 'ENDPOINT_NOT_FOUND', message: 'this MLflow API is not supported' },
        404,
      );
    const missingRoute = new DomainError({
      status: 404,
      code: 'not_found',
      message: 'API route not found',
    });
    return context.json(apiErrorBody(missingRoute), missingRoute.status);
  });
  app.use(
    '/api/*',
    cors({
      origin: (origin) => (isAllowedOrigin(origin, config) ? origin : undefined),
      credentials: true,
      allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowHeaders: ['Content-Type', 'Authorization', 'Range', PART_SHA256_HEADER],
      exposeHeaders: ['Content-Range', 'Accept-Ranges', 'Content-Disposition'],
    }),
  );
  app.use('/api/*', async (context, next) => {
    context.header('X-Content-Type-Options', 'nosniff');
    context.header('Cache-Control', 'no-store');
    // Artifactの経路は、application/jsonを含む任意のバイナリのMIMEタイプを受け付ける。
    const isNativeArtifactUpload =
      context.req.method === 'PUT' &&
      (context.req.path.endsWith('/artifacts') || ARTIFACT_UPLOAD_PART_PATH.test(context.req.path));
    if (!isNativeArtifactUpload && !isMlflowArtifactUpload(context.req)) {
      const isSyncBatch = context.req.method === 'POST' && SYNC_BATCH_PATH.test(context.req.path);
      const carriesDatasetFiles =
        context.req.method === 'POST' &&
        (DATASET_VERSION_CREATE_PATH.test(context.req.path) ||
          OPENLINEAGE_LINEAGE_PATH.test(context.req.path));
      const maxSize = isSyncBatch
        ? SYNC_BATCH_MAX_BYTES
        : carriesDatasetFiles
          ? MAX_DATASET_VERSION_BODY_BYTES
          : MAX_JSON_BODY_BYTES;
      return bodyLimit({
        maxSize,
        onError: () => {
          throw new DomainError({
            status: 413,
            code: 'body_too_large',
            message: 'the request body exceeds the size limit',
          });
        },
      })(context, next);
    }
    await next();
  });
  app.use('/api/*', clientAddress(config.trustedProxyHops));
  app.use('/api/*', authentication(auth, jobTokens));
  app.use('/api/*', jobTokenGuard(database));
  app.route('/', healthRoutes(database));
  app.route('/api/auth', authRoutes(auth));
  app.route('/api/auth/token', currentTokenRoutes());
  app.route('/api', auditRoutes(audit));
  app.route(
    '/api/projects',
    projectRoutes(projects, new ProjectGroupBindingService(database), tokens),
  );
  app.route(
    '/api/projects',
    serviceAccountRoutes(
      new ServiceAccountService({ database, tokenDefaultLifetimeDays: config.tokenDefaultLifetimeDays }),
    ),
  );
  app.route('/api', userRoutes(new UserDirectoryService(database)));
  app.route(
    '/api/projects',
    registryRoutes(
      registry,
      new DatasetContentService(database),
      new DatasetVersionDeletionService(database),
    ),
  );
  app.route('/api/projects', modelAutomationRoutes(automation));
  app.route('/api/projects', dataCatalogStorageRoutes(dataCatalogConnection));
  app.route(
    '/api/projects',
    storageConnectionReassignmentRoutes(
      new StorageConnectionReassignmentService(database, dataCatalogConnection),
    ),
  );
  app.route(
    '/api/projects',
    versionStorageConnectionRoutes(
      new VersionStorageConnectionService(database, dataCatalogConnection),
    ),
  );
  app.route('/api/projects', datasetVersionParentRoutes(new DatasetVersionParentService(database)));
  app.route('/api/projects', lineageRelationRoutes(new LineageRelationService(database)));
  app.route('/api/projects', trainingDataStageRoutes(new TrainingDataStageService(database)));
  app.route('/api/projects', modelTrainingSourceRoutes(new ModelTrainingSourceService(database, runs)));
  app.route('/api/projects', registryLookupRoutes(new RegistryLookupService(database)));
  app.route('/api/projects', runRoutes({ runs, lineage, runComparison, runExport }));
  app.route('/api/projects', runSearchRoutes(runSearch));
  app.route('/api/projects', metricSeriesRoutes(metricSeries));
  app.route(
    '/api/projects',
    distributionRoutes({ records: distributionRecords, reads: distributionReads }),
  );
  app.route('/api/projects', runAnalysisRoutes(runAnalysis));
  app.route('/api/projects', taskRoutes(tasks));
  app.route('/api/projects', preprocessingReportRoutes(preprocessingReports));
  app.route('/api/projects', runDatasetUsageRoutes(runDatasetUsage));
  app.route(
    '/api/projects',
    workflowRoutes({ definitions: workflowDefinitions, executions: workflowExecutions }),
  );
  app.route(
    '/api/projects',
    runOutputRegistrationRoutes(new RunOutputRegistrationService(database)),
  );
  app.route('/api/projects', repositoryRoutes(repositories));
  app.route(
    '/api/projects',
    artifactRoutes(artifacts, {
      deletions: artifactDeletions,
      usage: artifactUsage,
      references: new ArtifactReferenceService(database),
    }),
  );
  app.route(
    '/api/projects',
    datasetFolderUploadRoutes(new DatasetFolderUploadService(database), artifactDeletions),
  );
  app.route('/api/projects', artifactUploadRoutes(artifactUploads));
  app.route('/api/projects', artifactMediaInfoRoutes(artifactMediaInfo));
  app.route('/api/projects', artifactPreviewRoutes(artifactPreviews));
  app.route('/api/projects', jobRoutes(jobs));
  app.route('/api/projects', jobArrayRoutes(jobArrays));
  app.route('/api/projects', runnerRoutes(runner));
  app.route('/api/projects', hookRoutes(hooks));
  app.route('/api/projects', childJobRoutes(childJobs));
  app.route('/api', webhookRoutes(hooks));
  app.route('/api/projects', evaluationRoutes(evaluation));
  app.route('/api/projects', modelEvaluationRoutes(new ModelEvaluationService(database)));
  app.route('/api/projects', promotionRoutes(promotion));
  app.route('/api/projects', aliasProtectionRoutes(new AliasProtectionService(database)));
  app.route('/api/projects', runNoteRoutes(runNotes));
  app.route('/api/projects', runResumeRoutes(runResumes));
  app.route('/api/projects', runSyncRoutes(runSync));
  app.route('/api/projects', openLineageRoutes(openLineage));
  app.route(
    '/api/projects',
    projectDatasetShareRoutes(
      new ProjectDatasetShareService(database),
      new DatasetFileNameService(database),
    ),
  );
  app.route('/api/projects', checkpointRoutes(checkpoints));
  app.route('/api/projects', runMediaRoutes(runMedia));
  app.route('/api/projects', commentRoutes(comments));
  app.route('/api/projects', reportRoutes(reports));
  app.route('/api/projects', sweepRoutes(sweeps));
  app.route('/api/projects', savedViewRoutes(savedViews));
  app.route('/api/projects', operationsRoutes(operationsAlerts));
  app.route('/api', operationsOverviewRoutes(operationsAlerts));
  app.route('/api/targets', targetRoutes(targets));
  app.route(
    '/api/targets',
    siteComputerRoutes({
      jobShells: new SiteJobShellService(database),
      personalSettings: new SitePersonalSettingsService(database),
      keys: new SiteKeyService(database),
      connectionChecks: new SiteConnectionCheckService(database),
    }),
  );
  app.route('/api/launchers', launcherAdminRoutes(launchers));
  app.route('/api/launcher', launcherRuntimeRoutes({ launchers, submissions: siteSubmissions }));
  app.route('/api/worker', workerRoutes(worker));
  app.route('/api', manualSubmissionRoutes(siteSubmissions));
  app.route('/api', targetCheckRoutes(targetChecks, targetDirectoryListings));
  app.route('/api', workerPresenceRoutes(worker));
  app.route('/api/tokens', tokenRoutes(tokens));
  app.route('/api/mlflow/projects', mlflowUiLinkRoutes());
  app.route('/api/mlflow/projects/:p', mlflowInformationRoutes(database, config.mlflowMultipart));
  app.route('/api/mlflow/projects/:p', mlflowTrackingRoutes({ database, runs, registry, runCompletion }));
  app.route('/api/mlflow/projects/:p', mlflowModelRoutes({ database, registry, artifacts }));
  app.route(
    '/api/mlflow/projects/:p',
    mlflowArtifactRoutes({
      database,
      artifacts,
      multipart: config.mlflowMultipart.uploadsEnabled ? mlflowMultipartUploads : undefined,
      checkpoints,
      deletions: artifactDeletions,
    }),
  );
  app.route('/api/admin', storageBackendRoutes(storageBackends, new StorageDirectoryService()));
  app.route('/api/admin', dataCatalogPluginRoutes(dataCatalogConnection));
  app.route('/api/admin', adminProjectRoutes(new ProjectAdministrationService(database)));
  app.route(
    '/api/admin',
    adminUserRoutes(
      new UserAdministrationService({
        database,
        passwordHasher: argon2idPasswordHasher,
        idpManagesGlobalRole: config.oidc ? idpManagesGlobalRole(config.oidc.rolePolicy) : false,
      }),
    ),
  );
  app.route('/api/account', accountRoutes(new AccountService(database)));
  app.route('/api', notificationRoutes(notifications));
  app.route('/api', openapiRoutes());
  app.get('/api/storage/backends', async (context) => {
    requireScope(principal(context), 'read');
    await stores.ensureLoaded();
    return context.json({
      items: stores.writableBackends(),
      defaultBackend: await stores.getDefaultBackend(),
    });
  });
  return {
    app,
    automationSweeper,
    artifactUploadFinalizer,
    artifactUploadSweeper,
    artifactGarbageCollector,
    sweepScheduler,
    notificationDispatcher,
    operationsMonitor,
    siteJobMonitor,
    hookSweeper,
    workflowScheduler,
    services: {
      auth,
      audit,
      projects,
      registry,
      automation,
      runCompletion,
      runs,
      runSearch,
      metricSeries,
      distributionRecords,
      distributionReads,
      runAnalysis,
      tasks,
      workflowDefinitions,
      workflowExecutions,
      preprocessingReports,
      runDatasetUsage,
      repositories,
      lineage,
      artifacts,
      artifactUploads,
      artifactMediaInfo,
      artifactPreviews,
      artifactDeletions,
      artifactUsage,
      targets,
      targetChecks,
      jobs,
      worker,
      siteSubmissions,
      runner,
      jobArrays,
      hooks,
      hookDispatcher,
      childJobs,
      tokens,
      jobTokens,
      dataCatalogConnection,
      evaluation,
      promotion,
      runNotes,
      runResumes,
      runSync,
      checkpoints,
      runMedia,
      commentTargets,
      comments,
      reports,
      savedViews,
      storageBackends,
      artifactStores: stores,
      sweeps,
      sweepController,
      notifications,
      operationsAlerts,
    },
  };
}

export function createApp(options: ApplicationOptions): Hono<ApiEnvironment> {
  return createApplication(options).app;
}
