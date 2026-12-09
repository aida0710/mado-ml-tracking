"""公開の/api契約を使う、認証つきのSDKの操作。"""

from __future__ import annotations

import os
import sys
from collections.abc import Iterator, Mapping, Sequence
from typing import Any, BinaryIO, Literal, cast

import httpx

from . import (
    aliases,
    automation,
    driver,
    evaluation,
    experiments,
    exports,
    hooks,
    job_arrays,
    service_accounts,
    workflows,
)
from .api_paths import path_id
from .artifact_downloads import download_resumable_sync
from .code_version import build_code_version_payload
from .dataset_upload import upload_dataset_directory
from .dataset_version_distributions import (
    dataset_version_distributions,
    delete_dataset_version_distribution,
    log_dataset_version_distribution,
    log_dataset_version_histogram,
)
from .dataset_version_parents import add_dataset_version_parents, dataset_version_parents
from .errors import ApiError, ConfigurationError
from .execution_runtime import ExecutionRuntime
from .execution_snapshot import ExecutionMode, validate_execution_mode
from .experiment_tasks import ExperimentTasksClient
from .experiments import EXPERIMENT_ID_VARIABLE, experiment_id_for_new_run, validate_experiment_choice
from .http import REQUEST_TIMEOUT_SECONDS, request_sync
from .model_training_sources import associate_model_training_source
from .names import trim_name
from .pagination import iterate_cursor_pages
from .run_search_request import build_run_search_body
from .security import SecretMasker, secret_values
from .settings import API_URL_HINT, ApiSettings
from .timestamps import utc_timestamp

__all__ = ["Client", "ResumeMode", "path_id", "start_run_offline"]

ResumeMode = Literal["never", "allow", "must"]
RESUME_MODES: tuple[ResumeMode, ...] = ("never", "allow", "must")
# コードで要求したシステムのメトリクスを止めるMMT_SYSTEM_METRICSの値。
SYSTEM_METRICS_DISABLED_VALUES = frozenset({"0", "false", "no", "off"})

MISSING_RUN_TARGET_MESSAGE = "experiment_id (or experiment_name) and name are required to create a Run"
MISSING_RESUMED_RUN_TARGET_MESSAGE = (
    "experiment_id (or experiment_name) and name are required when resume='allow' creates the Run"
)

# POST /projects/:p/runs/searchに合わせる。limitの既定は100で、上限は500。
RUN_SEARCH_DEFAULT_PAGE_SIZE = 100
RUN_SEARCH_MAX_PAGE_SIZE = 500


class Client(ExperimentTasksClient):
    """ネイティブAPIのクライアント。各機能の操作は個別のモジュールに置き、ここでメソッドにする。

    メソッドにした各関数は最初の引数にClientを取るので、``client.set_model_alias(...)``と
    ``aliases.set_model_alias(client, ...)``は、同じドキュメントを持つ同じ呼び出しになる。
    """

    find_experiment = experiments.find_experiment
    ensure_experiment = experiments.ensure_experiment
    set_model_alias = aliases.set_model_alias
    delete_model_alias = aliases.delete_model_alias
    list_alias_events = aliases.list_alias_events
    compare_to_baseline = evaluation.compare_to_baseline
    create_promotion_policy = evaluation.create_promotion_policy
    list_promotion_policies = evaluation.list_promotion_policies
    list_promotion_evaluations = evaluation.list_promotion_evaluations
    transfer_promotion_policy_owner = evaluation.transfer_promotion_policy_owner
    create_automation_rule = automation.create_automation_rule
    list_automation_executions = automation.list_automation_executions
    apply_automation_rule = automation.apply_automation_rule
    transfer_automation_rule_owner = automation.transfer_automation_rule_owner
    compare_runs = exports.compare_runs
    export_runs_csv = exports.export_runs_csv
    export_comparison_csv = exports.export_comparison_csv
    list_service_accounts = service_accounts.list_service_accounts
    create_service_account = service_accounts.create_service_account
    create_service_account_token = service_accounts.create_service_account_token
    list_project_tokens = service_accounts.list_project_tokens
    submit_child_job = driver.submit_child_job
    list_child_jobs = driver.list_child_jobs
    wait_for_child_jobs = driver.wait_for_child_jobs
    map_shards = driver.map_shards
    trigger_hook = hooks.trigger_hook
    transfer_hook_owner = hooks.transfer_hook_owner
    create_job_array = job_arrays.create_job_array
    get_job_array = job_arrays.get_job_array
    create_workflow = workflows.create_workflow
    get_workflow = workflows.get_workflow
    list_workflow_versions = workflows.list_workflow_versions
    create_workflow_version = workflows.create_workflow_version
    launch_workflow = workflows.launch_workflow
    get_workflow_execution = workflows.get_workflow_execution
    cancel_workflow_execution = workflows.cancel_workflow_execution
    list_workflow_executions = workflows.list_workflow_executions

    def __init__(
        self,
        *,
        api_url: str | None = None,
        api_token: str | None = None,
        transport: httpx.BaseTransport | None = None,
    ):
        self.settings = ApiSettings.from_environment(url=api_url, token=api_token)
        self.masker = SecretMasker([self.settings.token, *secret_values(os.environ)])
        self.http = httpx.Client(
            base_url=self.settings.url + "/",
            transport=transport,
            headers={"Authorization": f"Bearer {self.settings.token}"},
            timeout=REQUEST_TIMEOUT_SECONDS,
            follow_redirects=False,
        )

    def __enter__(self) -> Client:
        return self

    def __exit__(self, *_exception: object) -> None:
        self.close()

    def close(self) -> None:
        self.http.close()

    def request(self, method: str, path: str, *, retryable: bool = False, **options: Any) -> dict[str, Any]:
        response = request_sync(
            self.http, method, path.lstrip("/"), masker=self.masker, retryable=retryable, **options
        )
        if response.status_code == 204:
            return {}
        try:
            payload = response.json()
        except ValueError:
            # JSONではなくWebのページ（アプリのHTML）が返った。MMT_API_URLが、サイトではなく
            # ページのURLになっている。
            raise ConfigurationError(f"API returned a response that is not JSON; {API_URL_HINT}") from None
        if not isinstance(payload, dict):
            raise ConfigurationError("API returned a non-object response")
        return payload

    def project_path(self, project_id: str, resource: str = "") -> str:
        return f"projects/{path_id(project_id)}" + (f"/{resource}" if resource else "")

    def create_experiment(
        self,
        project_id: str,
        *,
        name: str,
        description: str = "",
        tags: Mapping[str, str] | None = None,
    ) -> dict[str, Any]:
        """実験を作る。``tags``は実験を見分けるキーと値の組（``{"modal": "text"}``など）。

        ``tags``は渡したときだけ送る。タグを受け付けない前のバージョンのAPIは、知らない項目のある
        作成を断るので、タグを使わない記録（``start_run(experiment_name=...)``）まで巻き込まない。
        """
        experiment: dict[str, Any] = {"name": name, "description": description}
        if tags is not None:
            experiment["tags"] = dict(tags)
        return self.request("POST", self.project_path(project_id, "experiments"), json=experiment)

    def get_experiment(self, project_id: str, experiment_id: str) -> dict[str, Any]:
        return self.request(
            "GET", self.project_path(project_id, f"experiments/{path_id(experiment_id)}"), retryable=True
        )

    def update_experiment(
        self,
        project_id: str,
        experiment_id: str,
        *,
        name: str | None = None,
        description: str | None = None,
        tags: Mapping[str, str | None] | None = None,
    ) -> dict[str, Any]:
        """実験の名前・説明・タグを変える。渡さなかった項目は変えない。

        ``tags``は渡したキーを足すか置き換え、値がNoneのキーを消す。渡さなかったキーは残るので、
        ほかの人が付けたタグを消さずに自分のタグだけを直せる。
        """
        changes: dict[str, Any] = {}
        if name is not None:
            changes["name"] = name
        if description is not None:
            changes["description"] = description
        if tags is not None:
            changes["tags"] = dict(tags)
        if not changes:
            raise ConfigurationError("Specify name, description or tags to change")
        return self.request(
            "PATCH",
            self.project_path(project_id, f"experiments/{path_id(experiment_id)}"),
            json=changes,
        )

    def create_run(
        self,
        project_id: str,
        *,
        experiment_id: str,
        name: str,
        kind: str = "training",
        parameters: Mapping[str, Any] | None = None,
        tags: Mapping[str, str] | None = None,
        model_version_id: str | None = None,
        code_version_id: str | None = None,
        input_dataset_version_ids: Sequence[str] = (),
        parent_run_id: str | None = None,
        environment: Mapping[str, Any] | None = None,
        execution_mode: ExecutionMode = "run",
    ) -> Run:
        from .run import Run

        try:
            validate_execution_mode(execution_mode)
        except ValueError as error:
            raise ConfigurationError(str(error)) from None
        run = self.request(
            "POST",
            self.project_path(project_id, "runs"),
            json={
                "experimentId": experiment_id,
                "name": name,
                "kind": kind,
                "parameters": dict(parameters or {}),
                "tags": dict(tags or {}),
                "modelVersionId": model_version_id,
                "codeVersionId": code_version_id,
                "inputDatasetVersionIds": list(input_dataset_version_ids),
                "parentRunId": parent_run_id,
                "environment": dict(environment or {}),
                "executionMode": execution_mode,
            },
        )
        return Run(self, project_id, run)

    def get_run(self, project_id: str, run_id: str, *, managed_by_worker: bool = False) -> Run:
        from .run import Run

        run = self.request("GET", self.project_path(project_id, f"runs/{path_id(run_id)}"), retryable=True)
        return Run(self, project_id, run, managed_by_worker=managed_by_worker)

    def search_runs(
        self,
        project_id: str,
        *,
        page_size: int = RUN_SEARCH_DEFAULT_PAGE_SIZE,
        **search: Any,
    ) -> Iterator[dict[str, Any]]:
        """条件に合うRunの概要をすべて、``nextCursor``をたどってページごとに返す。

        ``search``は``filter``、``order_by``、``experiment_ids``、``kinds``、``statuses``、
        ``model_version_ids``、``input_dataset_version_ids``、``parent_run_id``、``name``を取る。
        ``filter``と``order_by``はMLflowの検索構文を使う。例えば
        ``metrics.loss < 0.1 AND params.lr = '0.01'``や``metrics.loss ASC``。
        ページは必要になってからリクエストするので、反復をやめるとリクエストも止まる。
        """
        if not 1 <= page_size <= RUN_SEARCH_MAX_PAGE_SIZE:
            raise ConfigurationError(f"page_size must be between 1 and {RUN_SEARCH_MAX_PAGE_SIZE}")
        conditions = {**build_run_search_body(**search), "limit": page_size}
        path = self.project_path(project_id, "runs/search")

        def fetch_page(cursor: str | None) -> dict[str, Any]:
            body = {**conditions, "cursor": cursor} if cursor else conditions
            # 検索は読むだけなので、応答が失われても副作用無しに再試行できる。
            return self.request("POST", path, json=body, retryable=True)

        return iterate_cursor_pages(fetch_page, label="Run search")

    def start_run(
        self,
        *,
        project_id: str | None = None,
        experiment_id: str | None = None,
        experiment_name: str | None = None,
        experiment_tags: Mapping[str, str] | None = None,
        name: str | None = None,
        kind: str = "training",
        run_id: str | None = None,
        resume: ResumeMode = "never",
        mode: RunMode | None = None,
        system_metrics: bool = False,
        system_metrics_interval: float | None = None,
        **attributes: Any,
    ) -> Run:
        """Runを作って始めるか、run_idのRunを再開するか、workerのRun（MMT_RUN_ID）を使う。

        新しいRunは、experiment_id、またはexperiment_nameという名前の実験（無ければMLflowの
        set_experimentと同じく作る）、またはMMT_EXPERIMENT_IDに入る。
        experiment_tagsは、新しいRunを作るたびにその実験へ足し込む（同じキーは後から渡した値に
        なり、渡さなかったキーは残る）。APIに書くので、オフラインのRunでは使えない。
        resume: 'never'は新しいRunを作り、'must'はrun_idを開き直して、無ければ失敗する。'allow'は
        run_idを開き直すか、そのIDでRunを作る。mode（無ければMMT_MODE）: 'online'はAPIに書き、
        'offline'はローカルのspoolに書き、'auto'はAPIに届かなくなるまでAPIに書く。
        system_metrics=Trueなら、system_metrics_interval秒ごとに`system.*`のメトリクスを記録する。
        """
        run_mode = resolve_mode(mode, os.environ)
        validate_experiment_choice(experiment_id, experiment_name)
        if run_mode == "offline":
            if experiment_tags is not None:
                raise ConfigurationError("An offline Run does not support experiment_tags")
            return start_run_offline(
                project_id=project_id,
                experiment_id=experiment_id,
                experiment_name=experiment_name,
                name=name,
                kind=kind,
                run_id=run_id,
                resume=resume,
                system_metrics=system_metrics,
                system_metrics_interval=system_metrics_interval,
                api_url=self.settings.url,
                masker=self.masker,
                **attributes,
            )
        project_id = require_project_id(project_id)
        validate_resume(resume, run_id)
        worker_run_id = os.environ.get("MMT_RUN_ID")
        if resume != "never":
            run = self._resume_run(
                project_id,
                run_id=cast(str, run_id),
                resume=resume,
                run_mode=run_mode,
                experiment_id=experiment_id,
                experiment_name=experiment_name,
                experiment_tags=experiment_tags,
                name=name,
                kind=kind,
                attributes=attributes,
            )
        elif worker_run_id and name is None:
            return self.get_run(project_id, worker_run_id, managed_by_worker=True)
        else:
            run = self._create_started_run(
                project_id,
                experiment_id=experiment_id,
                experiment_name=experiment_name,
                experiment_tags=experiment_tags,
                name=name,
                kind=kind,
                run_mode=run_mode,
                attributes=attributes,
            )
        if system_metrics and system_metrics_enabled(os.environ):
            run.start_system_metrics(interval_seconds=system_metrics_interval)
        return run

    def _create_started_run(
        self,
        project_id: str,
        *,
        experiment_id: str | None,
        experiment_name: str | None,
        experiment_tags: Mapping[str, str] | None,
        name: str | None,
        kind: str,
        run_mode: RunMode,
        attributes: Mapping[str, Any],
    ) -> Run:
        if not name:
            raise ConfigurationError(MISSING_RUN_TARGET_MESSAGE)
        try:
            experiment_id = experiment_id_for_new_run(
                self,
                project_id,
                experiment_id=experiment_id,
                experiment_name=experiment_name,
                experiment_tags=experiment_tags,
            )
        except ApiError as error:
            # オフラインで記録するには実験のIDが要るが、名前からIDを知っているのはAPIだけ。
            if run_mode == "auto" and is_api_unreachable(error):
                raise ConfigurationError(
                    "The API is unreachable, so experiment_name cannot be looked up; "
                    "pass experiment_id to record offline"
                ) from error
            raise
        if not experiment_id:
            raise ConfigurationError(MISSING_RUN_TARGET_MESSAGE)
        try:
            run = self.create_run(project_id, experiment_id=experiment_id, name=name, kind=kind, **attributes)
        except ApiError as error:
            if run_mode != "auto" or not is_api_unreachable(error):
                raise
            print(
                "mado-tracking: the API is unreachable; recording the Run offline instead.",
                file=sys.stderr,
            )
            return start_offline_run(
                project_id=project_id,
                experiment_id=experiment_id,
                name=name,
                kind=kind,
                attributes=attributes,
                api_url=self.settings.url,
                masker=self.masker,
            )
        run.transport = self._run_transport(project_id, run.entity, run_mode)
        run.start()
        return run

    def _resume_run(
        self,
        project_id: str,
        *,
        run_id: str,
        resume: ResumeMode,
        run_mode: RunMode,
        experiment_id: str | None,
        experiment_name: str | None,
        experiment_tags: Mapping[str, str] | None,
        name: str | None,
        kind: str,
        attributes: Mapping[str, Any],
    ) -> Run:
        """POST /runs/:r/resume。resume='allow'なら、無いRunをrun_idで作る。"""
        if os.environ.get("MMT_RUN_ID") or os.environ.get("MMT_JOB_ID"):
            raise ConfigurationError(
                "A worker-managed Run cannot be resumed; retry its Job from a checkpoint "
                "and continue with run.resume_checkpoint()"
            )
        recorded_distribution_steps: dict[str, int] | None = None
        try:
            # 実行中のRunを再開しても何も変わらないので、応答が失われたら再試行できる。
            result = self.request(
                "POST",
                self.project_path(project_id, f"runs/{path_id(run_id)}/resume"),
                json={},
                retryable=True,
            )
        except ApiError as error:
            if error.code == "run_finalized":
                raise ConfigurationError(
                    f"Run {run_id} belongs to a Job and cannot be resumed; retry the Job from a checkpoint"
                ) from None
            if error.status_code != 404:
                raise
            if resume == "must":
                raise ConfigurationError(
                    f"Run {run_id} does not exist; resume='must' needs an existing Run"
                ) from None
            entity = self._create_run_with_id(
                project_id,
                run_id,
                experiment_id=experiment_id,
                experiment_name=experiment_name,
                experiment_tags=experiment_tags,
                name=name,
                kind=kind,
                attributes=attributes,
            )
            last_steps: dict[str, int] = {}
        else:
            entity = result["run"]
            last_steps = {str(key): int(step) for key, step in result.get("lastSteps", {}).items()}
            if run_mode == "auto":
                recorded_distribution_steps = self._read_recorded_distribution_steps(project_id, run_id)
        return Run(
            self,
            project_id,
            entity,
            transport=self._run_transport(project_id, entity, run_mode),
            last_steps=last_steps,
            recorded_distribution_steps=recorded_distribution_steps,
        )

    def _read_recorded_distribution_steps(self, project_id: str, run_id: str) -> dict[str, int] | None:
        """再開したautoのRunの、APIにある分布のkeyごとの最大のstep。読む権限が無ければNone。

        autoはAPIに届かなくなるとspoolへ切り替わり、そのあとはAPIにある分布のstepを読めない。
        読めないままstepを省くと、APIの記録と同じ(key, step)をspoolに書き、syncが409で進めなく
        なる。APIに届いたばかりの今読み、届かなければ再開と同じく失敗にする。tokenに``read``が
        無いときだけは再開を止めず、stepを省いて分布を記録したときに読む（分布を使わないRunの
        再開を、分布のために断らない）。
        """
        try:
            return HttpRunTransport(self, project_id, run_id).recorded_distribution_steps()
        except ApiError as error:
            if error.code == "scope_required":
                return None
            raise

    def _create_run_with_id(
        self,
        project_id: str,
        run_id: str,
        *,
        experiment_id: str | None,
        experiment_name: str | None,
        experiment_tags: Mapping[str, str] | None,
        name: str | None,
        kind: str,
        attributes: Mapping[str, Any],
    ) -> dict[str, Any]:
        """クライアントが選んだIDでRunを作れるのは、PUT /sync/runs/:runIdだけ。"""
        if not name:
            raise ConfigurationError(MISSING_RESUMED_RUN_TARGET_MESSAGE)
        if unsupported := sorted(set(attributes) - OFFLINE_RUN_ATTRIBUTES):
            raise ConfigurationError(f"resume='allow' cannot create a Run with {', '.join(unsupported)}")
        experiment_id = experiment_id_for_new_run(
            self,
            project_id,
            experiment_id=experiment_id,
            experiment_name=experiment_name,
            experiment_tags=experiment_tags,
        )
        if not experiment_id:
            raise ConfigurationError(MISSING_RESUMED_RUN_TARGET_MESSAGE)
        return self.request(
            "PUT",
            self.project_path(project_id, f"sync/runs/{path_id(run_id)}"),
            json={
                "experimentId": experiment_id,
                "name": name,
                "kind": kind,
                "parameters": dict(attributes.get("parameters") or {}),
                "tags": dict(attributes.get("tags") or {}),
                "parentRunId": attributes.get("parent_run_id"),
                "startedAt": utc_timestamp(),
            },
            # PUTは既存のRunを変えずに返すので、応答が失われたら再試行できる。
            retryable=True,
        )

    def _run_transport(self, project_id: str, entity: Mapping[str, Any], run_mode: RunMode) -> RunTransport:
        online = HttpRunTransport(self, project_id, str(entity["id"]))
        if run_mode != "auto":
            return online
        record = spool_record_from_entity(entity, project_id=project_id, api_url=self.settings.url)
        return AutoRunTransport(
            online, lambda: RunSpool.create(default_offline_directory(), record, run_created=True)
        )

    associate_model_training_source = associate_model_training_source
    add_dataset_version_parents = add_dataset_version_parents
    dataset_version_parents = dataset_version_parents
    log_dataset_version_distribution = log_dataset_version_distribution
    log_dataset_version_histogram = log_dataset_version_histogram
    dataset_version_distributions = dataset_version_distributions
    delete_dataset_version_distribution = delete_dataset_version_distribution

    def register_model(
        self,
        project_id: str,
        *,
        version: str | None = None,
        model_id: str | None = None,
        model_name: str | None = None,
        family: str | None = None,
        description: str = "",
        parent_model_version_ids: Sequence[str] = (),
        source_run_id: str | None = None,
        weights_uri: str | None = None,
        data_catalog_storage_connection_id: str | None = None,
        artifact_id: str | None = None,
        default_code_version_id: str | None = None,
        metadata: Mapping[str, Any] | None = None,
    ) -> dict[str, Any]:
        """ModelVersionを登録する。versionを省くと、APIが番号を振る（1、2、3、...）。

        ``model_name``は、その名前の登録モデルを使い回し、まだ無いときだけ作る。
        サイトがmado S3 Data Catalogに接続済みで``weights_uri``が``s3://``なら、
        ``data_catalog_storage_connection_id``を渡せる（任意。``data_catalog``で一覧を引ける）。
        """
        if model_id is None:
            if not model_name:
                raise ConfigurationError("model_id or model_name is required")
            model = self.ensure_model(project_id, name=model_name, family=family, description=description)
            model_id = model["id"]
        payload: dict[str, Any] = {
            "parentModelVersionIds": list(parent_model_version_ids),
            "sourceRunId": source_run_id,
            "weightsUri": weights_uri,
            "artifactId": artifact_id,
            "defaultCodeVersionId": default_code_version_id,
            "metadata": dict(metadata or {}),
        }
        if version is not None:
            payload["version"] = version
        if data_catalog_storage_connection_id is not None:
            payload["dataCatalogStorageConnectionId"] = data_catalog_storage_connection_id
        return self.request(
            "POST",
            self.project_path(project_id, f"models/{path_id(model_id)}/versions"),
            json=payload,
        )

    def find_model(self, project_id: str, *, name: str) -> dict[str, Any] | None:
        models = self.list_project_items(project_id, "models", params={"name": name})
        return models[0] if models else None

    def ensure_model(
        self, project_id: str, *, name: str, family: str | None = None, description: str = ""
    ) -> dict[str, Any]:
        """``name``という名前の登録モデルを返す。無ければ作る。

        APIが保存・比較するときと同じく、``name``と``family``の両端の空白を先に取り除く。
        検索とPOSTの間に別の作成者が先に作ることがあり、そのときは409を受けて、作られた
        登録モデルを読んで解決する。
        """
        name = trim_name(name)
        if not name:
            raise ConfigurationError("model name must not be empty")
        family = trim_name(family) if family is not None else None
        model = self.find_model(project_id, name=name)
        if model is None:
            if not family:
                raise ConfigurationError("family is required to create a Model")
            try:
                return self.request(
                    "POST",
                    self.project_path(project_id, "models"),
                    json={"name": name, "family": family, "description": description},
                )
            except ApiError as error:
                if error.status_code != 409:
                    raise
            model = self.find_model(project_id, name=name)
            if model is None:
                raise ConfigurationError(f"Model {name!r} conflicted but could not be read")
        if family and model["family"] != family:
            raise ConfigurationError(f"Model {name!r} has family {model['family']!r}, not {family!r}")
        return model

    def register_dataset(
        self,
        project_id: str,
        *,
        version: str | None = None,
        uri: str | None = None,
        digest: str | None = None,
        data_catalog_storage_connection_id: str | None = None,
        files: str | os.PathLike[str] | None = None,
        dataset_id: str | None = None,
        name: str | None = None,
        namespace: str = "default",
        description: str = "",
        schema: Mapping[str, Any] | None = None,
        metadata: Mapping[str, Any] | None = None,
        source_run_id: str | None = None,
        parent_dataset_version_ids: Sequence[str] = (),
    ) -> dict[str, Any]:
        """``uri``を指すDatasetVersionを登録するか、ディレクトリ``files``をアップロードする。

        ``files``を渡すと、ディレクトリをArtifactとしてアップロードし、APIがuriとdigestを計算する。
        Projectに既にある変わっていないファイルは送り直さない。``files``を渡さないときは
        ``version``、``uri``、``digest``が必須で、``digest``は
        64桁の小文字の16進数のSHA-256（``sha256:``の前置きは有っても無くてもよい）にする（APIは
        ほかの形を拒み、digestを渡されたとおりに保存する）。サイトがmado S3 Data Catalogに
        接続済みで``uri``が``s3://``なら、``data_catalog_storage_connection_id``を渡せる
        （任意。``data_catalog``で一覧を引ける）。
        """
        if files is not None:
            if uri is not None or digest is not None or data_catalog_storage_connection_id is not None:
                raise ConfigurationError(
                    "files replaces uri, digest and data_catalog_storage_connection_id; "
                    "do not give them together"
                )
            if source_run_id is not None or parent_dataset_version_ids:
                raise ConfigurationError(
                    "files does not support source_run_id or parent_dataset_version_ids"
                )
        elif version is None or uri is None or digest is None:
            raise ConfigurationError("version, uri and digest are required without files")
        dataset_id = dataset_id or self._create_dataset(
            project_id, name=name, namespace=namespace, description=description
        )
        if files is not None:
            return upload_dataset_directory(
                self, project_id, dataset_id, files, version=version, metadata=metadata, schema=schema
            )
        payload: dict[str, Any] = {
            "version": version,
            "uri": uri,
            "digest": digest,
            "schema": dict(schema or {}),
            "metadata": dict(metadata or {}),
            "sourceRunId": source_run_id,
            "parentDatasetVersionIds": list(parent_dataset_version_ids),
        }
        if data_catalog_storage_connection_id is not None:
            payload["dataCatalogStorageConnectionId"] = data_catalog_storage_connection_id
        return self.request(
            "POST",
            self.project_path(project_id, f"datasets/{path_id(dataset_id)}/versions"),
            json=payload,
        )

    def data_catalog(self, project_id: str) -> dict[str, Any]:
        """mado S3 Data Catalogの画面のURL（未接続ならNone）と、選べるストレージ接続の一覧。"""
        return self.request("GET", self.project_path(project_id, "data-catalog"))

    def set_dataset_version_storage_connection(
        self, project_id: str, *, dataset_id: str, version_id: str, storage_connection_id: str | None
    ) -> dict[str, Any]:
        """登録済みのDatasetVersionのストレージ接続を付ける・直す。``None``で外す。

        変わるのはストレージ接続だけで、uriとdigestは変わらない。
        """
        return self._set_version_storage_connection(
            project_id, f"datasets/{path_id(dataset_id)}", version_id, storage_connection_id
        )

    def set_model_version_storage_connection(
        self, project_id: str, *, model_id: str, version_id: str, storage_connection_id: str | None
    ) -> dict[str, Any]:
        """登録済みのModelVersionのストレージ接続を付ける・直す。``None``で外す。"""
        return self._set_version_storage_connection(
            project_id, f"models/{path_id(model_id)}", version_id, storage_connection_id
        )

    def storage_connection_usage(self, project_id: str) -> list[dict[str, Any]]:
        """``s3://``のバージョンの数を、バケットとストレージ接続ごとに返す。"""
        usage: list[dict[str, Any]] = self.request(
            "GET", self.project_path(project_id, "data-catalog/storage-connection-usage")
        )["items"]
        return usage

    def reassign_storage_connection(
        self,
        project_id: str,
        *,
        from_storage_connection_id: str | None,
        to_storage_connection_id: str | None,
        bucket: str | None = None,
    ) -> dict[str, Any]:
        """``from``のストレージ接続を持つ``s3://``のバージョンを、まとめて``to``へ付け替える。

        ``bucket``を省くと全部のバケットが対象で、そのとき``from``は``None``にできない。
        付け替えたデータセットとモデルのバージョンの数を返す。
        """
        payload: dict[str, Any] = {
            "fromDataCatalogStorageConnectionId": from_storage_connection_id,
            "toDataCatalogStorageConnectionId": to_storage_connection_id,
        }
        if bucket is not None:
            payload["bucket"] = bucket
        return self.request(
            "POST",
            self.project_path(project_id, "data-catalog/storage-connection-reassignments"),
            json=payload,
        )

    def _set_version_storage_connection(
        self, project_id: str, parent_path: str, version_id: str, storage_connection_id: str | None
    ) -> dict[str, Any]:
        return self.request(
            "PUT",
            self.project_path(
                project_id, f"{parent_path}/versions/{path_id(version_id)}/data-catalog-storage-connection"
            ),
            json={"dataCatalogStorageConnectionId": storage_connection_id},
        )

    def _create_dataset(self, project_id: str, *, name: str | None, namespace: str, description: str) -> str:
        if not name:
            raise ConfigurationError("name is required to create a Dataset")
        dataset = self.request(
            "POST",
            self.project_path(project_id, "datasets"),
            json={"name": name, "namespace": namespace, "description": description},
        )
        dataset_id: str = dataset["id"]
        return dataset_id

    def register_code(
        self,
        project_id: str,
        *,
        name: str,
        version: str,
        source: Mapping[str, Any] | None = None,
        entrypoint: Sequence[str],
        test_entrypoint: Sequence[str] = (),
        runtime: ExecutionRuntime,
        requirements: Sequence[str] = (),
        environment: Mapping[str, str] | None = None,
        supported_model_families: Sequence[str] = (),
        task_types: Sequence[str] = (),
        description: str = "",
        code_id: str | None = None,
    ) -> dict[str, Any]:
        try:
            payload = build_code_version_payload(
                version=version,
                source=source,
                entrypoint=entrypoint,
                test_entrypoint=test_entrypoint,
                runtime=runtime,
                requirements=requirements,
                environment=environment,
                supported_model_families=supported_model_families,
                task_types=task_types,
            )
        except ValueError as error:
            raise ConfigurationError(str(error)) from None
        if code_id is None:
            code = self.request(
                "POST",
                self.project_path(project_id, "codes"),
                json={"name": name, "description": description},
            )
            code_id = code["id"]
        return self._save_code_version(project_id, code_id, payload=payload)

    def create_code_version(
        self,
        project_id: str,
        *,
        code_id: str,
        version: str,
        source: Mapping[str, Any] | None = None,
        entrypoint: Sequence[str],
        test_entrypoint: Sequence[str] = (),
        runtime: ExecutionRuntime,
        requirements: Sequence[str] = (),
        environment: Mapping[str, str] | None = None,
        supported_model_families: Sequence[str] = (),
        task_types: Sequence[str] = (),
    ) -> dict[str, Any]:
        try:
            payload = build_code_version_payload(
                version=version,
                source=source,
                entrypoint=entrypoint,
                test_entrypoint=test_entrypoint,
                runtime=runtime,
                requirements=requirements,
                environment=environment,
                supported_model_families=supported_model_families,
                task_types=task_types,
            )
        except ValueError as error:
            raise ConfigurationError(str(error)) from None
        return self._save_code_version(project_id, code_id, payload=payload)

    def _save_code_version(self, project_id: str, code_id: str, *, payload: dict[str, Any]) -> dict[str, Any]:
        return self.request(
            "POST",
            self.project_path(project_id, f"codes/{path_id(code_id)}/versions"),
            json=payload,
        )

    def list_automation_rules(self, project_id: str) -> list[dict[str, Any]]:
        return self.list_project_items(project_id, "automation-rules")

    def set_automation_rule_enabled(self, project_id: str, rule_id: str, *, enabled: bool) -> dict[str, Any]:
        return self.request(
            "PATCH",
            self.project_path(project_id, f"automation-rules/{path_id(rule_id)}"),
            json={"enabled": enabled},
            retryable=True,
        )

    def list_project_items(
        self, project_id: str, resource: str, *, params: Mapping[str, str] | None = None
    ) -> list[dict[str, Any]]:
        """1ページ``{items}``で答える、Projectの一覧のエンドポイントの項目。"""
        payload = self.request("GET", self.project_path(project_id, resource), retryable=True, params=params)
        items = payload.get("items")
        if not isinstance(items, list) or not all(isinstance(item, dict) for item in items):
            raise ConfigurationError("API list response must contain items")
        return items

    def create_job(
        self,
        project_id: str,
        *,
        run_id: str,
        target_id: str,
        gpu_ids: Sequence[str] = (),
        max_attempts: int = 1,
    ) -> dict[str, Any]:
        return self.request(
            "POST",
            self.project_path(project_id, "jobs"),
            json={
                "runId": run_id,
                "targetId": target_id,
                "gpuIds": list(gpu_ids),
                "maxAttempts": max_attempts,
            },
        )

    def download_artifact_to(
        self, project_id: str, artifact_id: str, destination: BinaryIO
    ) -> dict[str, Any]:
        """Artifactをシークできるstreamに書く。中断したらRangeで再開する。

        受け取った{sha256, size}を返す。sha256は、バージョンのETagと照合済み。
        """
        return download_resumable_sync(
            self.http,
            self.project_path(project_id, f"artifacts/{path_id(artifact_id)}/content"),
            destination,
            masker=self.masker,
        )

    def download_artifact(self, project_id: str, artifact_id: str) -> Iterator[bytes]:
        path = self.project_path(project_id, f"artifacts/{path_id(artifact_id)}/content")
        with self.http.stream("GET", path) as response:
            from .http import check_response

            if not response.is_success:
                response.read()
                check_response(response, self.masker)
            yield from response.iter_bytes()


def require_project_id(project_id: str | None) -> str:
    project_id = project_id or os.environ.get("MMT_PROJECT_ID")
    if not project_id:
        raise ConfigurationError("project_id or MMT_PROJECT_ID is required")
    return project_id


def validate_resume(resume: str, run_id: str | None) -> None:
    if resume not in RESUME_MODES:
        raise ConfigurationError(f"resume must be one of {', '.join(RESUME_MODES)}, not {resume!r}")
    if resume != "never" and not run_id:
        raise ConfigurationError(f"resume={resume!r} needs run_id")
    if resume == "never" and run_id:
        raise ConfigurationError("run_id needs resume='allow' or resume='must'")


def system_metrics_enabled(environment: Mapping[str, str]) -> bool:
    """workerのJobの中（同じメトリクスをworkerが記録する）か、MMT_SYSTEM_METRICS=falseならFalse。"""
    if environment.get("MMT_JOB_ID"):
        return False
    return environment.get("MMT_SYSTEM_METRICS", "").strip().lower() not in SYSTEM_METRICS_DISABLED_VALUES


def start_run_offline(
    *,
    project_id: str | None = None,
    experiment_id: str | None = None,
    experiment_name: str | None = None,
    name: str | None = None,
    kind: str = "training",
    run_id: str | None = None,
    resume: ResumeMode = "never",
    system_metrics: bool = False,
    system_metrics_interval: float | None = None,
    api_url: str | None = None,
    masker: SecretMasker | None = None,
    **attributes: Any,
) -> Run:
    """APIのURLやtokenを使わないClient.start_run(mode='offline')。APIには一切接続しない。"""
    if os.environ.get("MMT_JOB_ID"):
        # Job tokenは/syncを使えず、JobのRunはworkerがオンラインで記録する。
        raise ConfigurationError("A worker Job records online; do not set MMT_MODE=offline for a Job")
    project_id = require_project_id(project_id)
    validate_resume(resume, run_id)
    if resume != "never":
        raise ConfigurationError("An offline Run cannot be resumed; resume it online, then log offline")
    validate_experiment_choice(experiment_id, experiment_name)
    if experiment_name is not None:
        # 名前がどの実験を指すかはAPIしか知らず、オフラインではAPIに接続しない。
        raise ConfigurationError(
            "experiment_name needs the API; an offline Run takes experiment_id or MMT_EXPERIMENT_ID"
        )
    experiment_id = experiment_id or os.environ.get(EXPERIMENT_ID_VARIABLE)
    if not experiment_id or not name:
        raise ConfigurationError(MISSING_RUN_TARGET_MESSAGE)
    run = start_offline_run(
        project_id=project_id,
        experiment_id=experiment_id,
        name=name,
        kind=kind,
        attributes=attributes,
        api_url=api_url,
        masker=masker,
    )
    if system_metrics and system_metrics_enabled(os.environ):
        run.start_system_metrics(interval_seconds=system_metrics_interval)
    return run


from .offline import OFFLINE_RUN_ATTRIBUTES, start_offline_run  # noqa: E402
from .offline.spool import RunSpool, default_offline_directory  # noqa: E402
from .offline.transport import (  # noqa: E402
    AutoRunTransport,
    HttpRunTransport,
    RunMode,
    RunTransport,
    is_api_unreachable,
    resolve_mode,
    spool_record_from_entity,
)
from .run import Run  # noqa: E402
