from __future__ import annotations

import json
from uuid import uuid4

import httpx
import numpy as np
import pytest
from fake_distributions import DistributionStore

from mado_tracking import ApiError, Client, ConfigurationError, http
from mado_tracking.run import Run

PROJECT_ID = str(uuid4())
TOKEN = "distribution-test-secret"
CLASS_COUNTS = {"cat": 120, "dog": 80, "bird": 15}


class FakeDistributionApi:
    """メモリ上のRun、/metrics、Runとデータセットのバージョンの分布、/distributions/keys。"""

    def __init__(self):
        self.store = DistributionStore(PROJECT_ID)
        self.runs: dict[str, dict] = {}
        self.requests: list[tuple[str, str]] = []
        self.lose_next_distribution_response = False
        self.unreachable = False

    def client(self) -> Client:
        return Client(api_url="http://mmt.test", api_token=TOKEN, transport=httpx.MockTransport(self.handle))

    def create_run(self) -> str:
        run_id = str(uuid4())
        self.runs[run_id] = {"id": run_id, "projectId": PROJECT_ID, "status": "running", "kind": "training"}
        return run_id

    def handle(self, request: httpx.Request) -> httpx.Response:
        assert request.headers["Authorization"] == f"Bearer {TOKEN}"
        path = request.url.path.removeprefix(f"/api/projects/{PROJECT_ID}/")
        self.requests.append((request.method, path))
        if self.unreachable:
            raise httpx.ConnectError("API host is unreachable")
        segments = path.split("/")
        body = json.loads(request.read() or b"{}")
        if segments == ["distributions", "keys"]:
            return self.store.keys_for_runs(body)
        if segments[0] == "runs" and len(segments) == 2:
            return httpx.Response(200, json=self.runs[segments[1]])
        if segments[0] == "runs" and segments[2:] == ["metrics"]:
            return httpx.Response(200, json={})
        if segments[0] == "runs" and segments[2:] == ["distributions"]:
            response = self.store.create_for_run(segments[1], body)
            if self.lose_next_distribution_response:
                # 記録したあとで応答だけが失われた。SDKは同じ内容を送り直す。
                self.lose_next_distribution_response = False
                return httpx.Response(503, json={"error": "temporarily unavailable"})
            return response
        if segments[0] == "datasets" and segments[2] == "versions" and segments[4:5] == ["distributions"]:
            version_id = segments[3]
            if request.method == "POST":
                return self.store.create_for_version(version_id, body)
            if request.method == "GET":
                return self.store.list_for_version(version_id)
            return self.store.delete_for_version(version_id, segments[5])
        raise AssertionError(f"Unexpected request {request.method} {request.url.path}")

    def distribution_posts(self) -> list[dict]:
        return self.store.run_requests

    def key_lookups(self) -> int:
        return self.requests.count(("POST", "distributions/keys"))


@pytest.fixture(autouse=True)
def no_retry_delay(monkeypatch):
    monkeypatch.setattr(http, "retry_delay", lambda *_arguments: 0)


@pytest.fixture
def api() -> FakeDistributionApi:
    return FakeDistributionApi()


@pytest.fixture
def run(api: FakeDistributionApi) -> Run:
    return Run(api.client(), PROJECT_ID, api.runs[api.create_run()])


def sent_items(api: FakeDistributionApi) -> list[dict]:
    return [item for body in api.distribution_posts() for item in body["items"]]


def test_a_categorical_distribution_is_sent_with_its_labels_in_order_and_returned_as_recorded(api, run):
    recorded = run.log_distribution("train/class_counts", CLASS_COUNTS, step=10, unit="count")

    (item,) = sent_items(api)
    # timestampを省いたので送らない。APIが受け取った時刻で記録する（手元の時計がずれていても断られない）。
    assert item == {
        "key": "train/class_counts",
        "unit": "count",
        "kind": "categorical",
        "valueType": "amount",
        "categories": [
            {"label": "cat", "value": 120.0},
            {"label": "dog", "value": 80.0},
            {"label": "bird", "value": 15.0},
        ],
        "step": 10,
    }
    assert recorded["source"] == {"kind": "run", "runId": run.id, "step": 10}
    assert [category["label"] for category in recorded["categories"]] == ["cat", "dog", "bird"]


def test_a_score_distribution_keeps_its_value_type_and_a_histogram_accepts_numpy_arrays(api, run):
    run.log_distribution("eval/error_rate", {"ja": 0.08, "en": 0.05}, step=1, value_type="score")
    counts, edges = np.histogram(np.array([0.5, 1.5, 1.7, 9.0]), bins=3)
    run.log_histogram("eval/segment_seconds", edges=edges, values=counts, step=1, unit="seconds")

    score, histogram = sent_items(api)
    assert score["valueType"] == "score"
    assert histogram["kind"] == "histogram" and histogram["unit"] == "seconds"
    assert histogram["values"] == [3.0, 0.0, 1.0]
    assert histogram["edges"] == pytest.approx([0.5, 3.333333, 6.166667, 9.0])
    assert all(type(edge) is float for edge in histogram["edges"])


def test_without_a_step_the_first_record_uses_the_current_metric_step_and_the_next_continues(api, run):
    run.log_metrics({"loss": 0.9}, step=100)
    run.log_distribution("class_counts", CLASS_COUNTS)
    run.log_distribution("class_counts", CLASS_COUNTS)
    run.log_metrics({"loss": 0.5}, step=200)
    run.log_distribution("class_counts", CLASS_COUNTS)
    run.log_distribution("other_counts", CLASS_COUNTS)

    assert [(item["key"], item["step"]) for item in sent_items(api)] == [
        ("class_counts", 100),
        ("class_counts", 101),
        ("class_counts", 200),
        ("other_counts", 200),
    ]


def test_recorded_steps_are_read_once_and_new_records_continue_after_them_without_a_conflict(api):
    run_id = api.create_run()
    earlier = Run(api.client(), PROJECT_ID, api.runs[run_id])
    for step in range(5):
        earlier.log_distribution("kept_hours", {"ja": 1.0 + step}, step=step)
    earlier.log_histogram("segment_seconds", edges=[0, 1, 2], values=[1, 2], step=2)
    # 別のプロセス（再開した学習など）が、同じRunを手元の記録なしで開き直す。
    later = Run(api.client(), PROJECT_ID, api.runs[run_id])

    later.log_distribution("kept_hours", {"ja": 9.0})
    later.log_distribution("kept_hours", {"ja": 10.0})
    later.log_histogram("segment_seconds", edges=[0, 1, 2], values=[3, 4])
    later.log_distribution("new_key", {"ja": 1.0})

    assert [(item["key"], item["step"]) for item in sent_items(api)][-4:] == [
        ("kept_hours", 5),
        ("kept_hours", 6),
        ("segment_seconds", 3),
        ("new_key", 0),
    ]
    assert api.key_lookups() == 1


def test_explicit_steps_never_read_the_recorded_steps(api, run):
    run.log_distribution("class_counts", CLASS_COUNTS, step=0)
    run.log_distribution("class_counts", CLASS_COUNTS, step=5)

    assert api.key_lookups() == 0


def test_a_distribution_key_with_a_metric_name_does_not_move_the_metric_step(api, run):
    run.log_metrics({"loss": 0.5}, step=5)
    run.log_distribution("loss", {"a": 1.0})
    run.log_distribution("loss", {"a": 2.0})

    assert [item["step"] for item in sent_items(api)] == [5, 6]
    assert run.current_step == 5 and run.last_step("loss") == 5


def test_the_same_content_is_recorded_once_and_different_content_at_the_same_step_is_a_conflict(api, run):
    first = run.log_distribution("class_counts", CLASS_COUNTS, step=3)
    again = run.log_distribution("class_counts", CLASS_COUNTS, step=3)

    with pytest.raises(ApiError) as conflict:
        run.log_distribution("class_counts", {"cat": 1}, step=3)

    assert again["id"] == first["id"] and len(api.store.run_records) == 1
    assert conflict.value.status_code == 409


def test_a_lost_response_is_resent_and_the_api_keeps_one_record(api, run):
    api.lose_next_distribution_response = True

    recorded = run.log_distribution("class_counts", CLASS_COUNTS, step=7)

    assert len(api.distribution_posts()) == 2 and len(api.store.run_records) == 1
    assert recorded["source"]["step"] == 7


def test_the_run_that_start_run_returns_in_a_job_records_distributions_at_the_metric_step(api, monkeypatch):
    run_id = api.create_run()
    monkeypatch.setenv("MMT_RUN_ID", run_id)
    monkeypatch.delenv("MMT_MODE", raising=False)

    run = api.client().start_run(project_id=PROJECT_ID)
    run.log_metrics({"loss": 0.4}, step=30)
    run.log_distribution("class_counts", CLASS_COUNTS)

    assert run.id == run_id and run.managed_by_worker
    assert sent_items(api)[0]["step"] == 30
    assert list(api.store.run_records) == [(run_id, "class_counts", 30)]


def test_a_run_fetched_with_the_mlflow_run_id_records_distributions_at_explicit_steps(api):
    # MLflowのAPIは、ネイティブのRunのID（UUID）をrun_idとして返す。学習のコードでは
    # mlflow.active_run().info.run_idがこの値になる。
    mlflow_run_id = api.create_run()
    client = api.client()

    run = client.get_run(PROJECT_ID, mlflow_run_id)
    run.log_distribution("train/class_counts", CLASS_COUNTS, step=500)
    run.log_distribution("train/class_counts", CLASS_COUNTS)

    assert ("GET", f"runs/{mlflow_run_id}") in api.requests
    assert [item["step"] for item in sent_items(api)] == [500, 501]
    assert list(api.store.run_records) == [
        (mlflow_run_id, "train/class_counts", 500),
        (mlflow_run_id, "train/class_counts", 501),
    ]


def test_without_sdk_metrics_the_default_steps_of_an_mlflow_run_start_at_zero(api):
    # MLflowで記録したメトリクスはSDKの手元に無いので、current_stepは0のまま。
    run = api.client().get_run(PROJECT_ID, api.create_run())

    run.log_distribution("class_counts", CLASS_COUNTS)
    run.log_distribution("class_counts", CLASS_COUNTS)

    assert [item["step"] for item in sent_items(api)] == [0, 1]


@pytest.mark.parametrize(
    "timestamp",
    [
        "2026-01-02T03:04:05Z",
        "2026-01-02T12:04:05.123456789+09:00",
        "2024-02-29T03:04:05-05:30",
    ],
)
def test_a_timestamp_with_seconds_and_a_utc_offset_is_sent_as_given(api, run, timestamp):
    run.log_distribution("class_counts", CLASS_COUNTS, step=0, timestamp=timestamp)

    (item,) = sent_items(api)
    assert item["timestamp"] == timestamp


@pytest.mark.parametrize(
    "timestamp",
    [
        "2026-01-02T03:04:05",
        "2026-01-02T03:04:05+0900",
        "2026-01-02T03:04:05+09",
        "2026-01-02 03:04:05Z",
        "2026-01-02T03:04Z",
        "2026-01-02t03:04:05z",
        "2026-02-29T03:04:05Z",
        "2026-01-02T24:00:00Z",
        "2026-01-02T03:04:05Z\n",
        "２０２６-01-02T03:04:05Z",
    ],
)
def test_a_timestamp_the_api_would_refuse_is_refused_before_anything_is_sent(api, run, timestamp):
    # spoolに書いてしまうと、syncが422で先へ進めなくなる。オンラインと同じく、送る前に断る。
    with pytest.raises(ConfigurationError, match="timestamp"):
        run.log_histogram("segment_seconds", edges=[0, 1], values=[1], step=0, timestamp=timestamp)

    assert api.requests == []


@pytest.mark.parametrize(
    ("values", "message"),
    [
        ({"cat": -1}, "must not be negative"),
        ({"cat": float("nan")}, "finite"),
        ({"cat": float("inf")}, "finite"),
        ({"cat": True}, "must be a number"),
        ({"cat": "3"}, "must be a number"),
        ({3: 1.0}, "convert class ids"),
        ({"": 1.0}, "1-200 characters"),
        ({"😀" * 101: 1.0}, "1-200 characters"),
        ({}, "1-1000 categories"),
        ({f"class {index}": 1 for index in range(1001)}, "1-1000 categories"),
        ([("cat", 1)], "mapping"),
    ],
)
def test_invalid_category_values_are_refused_before_anything_is_sent(api, run, values, message):
    with pytest.raises(ConfigurationError, match=message):
        run.log_distribution("class_counts", values)

    assert api.requests == []


@pytest.mark.parametrize(
    ("arguments", "message"),
    [
        ({"key": ""}, "1-250 characters"),
        ({"key": "a" * 251}, "1-250 characters"),
        ({"key": "line\nbreak"}, "control characters"),
        ({"unit": ""}, "unit must be"),
        ({"unit": "u" * 33}, "unit must be"),
        ({"value_type": "ratio"}, "value_type must be one of"),
        ({"step": -1}, "non-negative"),
        ({"step": 1.5}, "non-negative"),
    ],
)
def test_invalid_keys_units_value_types_and_steps_are_refused(api, run, arguments, message):
    with pytest.raises(ConfigurationError, match=message):
        run.log_distribution(**{"key": "class_counts", "values": CLASS_COUNTS, **arguments})

    assert api.requests == []


@pytest.mark.parametrize(
    ("edges", "values", "message"),
    [
        ([0, 1, 1], [1, 2], "strictly increasing"),
        ([0, 1], [1, 2], "one more edge than values"),
        ([0], [], "1-1000 bins"),
        ([0, float("inf")], [1], "finite"),
        ([0, 1], [-1], "must not be negative"),
        (list(range(1002)), [1] * 1001, "1-1000 bins"),
    ],
)
def test_invalid_histograms_are_refused(api, run, edges, values, message):
    with pytest.raises(ConfigurationError, match=message):
        run.log_histogram("segment_seconds", edges=edges, values=values)

    assert api.requests == []


def test_a_dataset_version_gets_one_distribution_per_key_that_can_be_read_and_deleted(api):
    client = api.client()
    dataset_id, version_id = str(uuid4()), str(uuid4())

    hours = client.log_dataset_version_distribution(
        PROJECT_ID,
        dataset_id,
        version_id,
        key="language_hours",
        values={"ja": 120.5, "en": 300},
        unit="hours",
    )
    again = client.log_dataset_version_distribution(
        PROJECT_ID,
        dataset_id,
        version_id,
        key="language_hours",
        values={"ja": 120.5, "en": 300},
        unit="hours",
    )
    lengths = client.log_dataset_version_histogram(
        PROJECT_ID, dataset_id, version_id, key="segment_seconds", edges=[0, 5, 10], values=[40, 2]
    )
    with pytest.raises(ApiError) as conflict:
        client.log_dataset_version_distribution(
            PROJECT_ID, dataset_id, version_id, key="language_hours", values={"ja": 1}
        )
    listed = client.dataset_version_distributions(PROJECT_ID, dataset_id, version_id)
    client.delete_dataset_version_distribution(
        PROJECT_ID, dataset_id, version_id, distribution_id=hours["id"]
    )

    assert again["id"] == hours["id"] and conflict.value.status_code == 409
    assert hours["source"] == {"kind": "dataset_version", "datasetVersionId": version_id}
    assert [item["key"] for item in listed] == ["language_hours", "segment_seconds"]
    assert lengths["kind"] == "histogram" and lengths["values"] == [40.0, 2.0]
    assert [
        item["key"] for item in client.dataset_version_distributions(PROJECT_ID, dataset_id, version_id)
    ] == ["segment_seconds"]
    path = f"datasets/{dataset_id}/versions/{version_id}/distributions"
    assert ("DELETE", f"{path}/{hours['id']}") in api.requests


def test_a_dataset_version_distribution_is_checked_before_it_is_sent(api):
    with pytest.raises(ConfigurationError, match="must not be negative"):
        api.client().log_dataset_version_distribution(
            PROJECT_ID, str(uuid4()), str(uuid4()), key="language_hours", values={"ja": -1}
        )

    assert api.requests == []
