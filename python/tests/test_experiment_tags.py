from __future__ import annotations

import json
from uuid import uuid4

import httpx
import pytest

from mado_tracking import Client, ConfigurationError

PROJECT_ID = str(uuid4())
EXPERIMENT_ID = str(uuid4())
EXPERIMENTS_PATH = f"/api/projects/{PROJECT_ID}/experiments"


class RecordingExperimentApi:
    """POST /experimentsとPATCH /experiments/:idを受け、送られた本文を残す。"""

    def __init__(self) -> None:
        self.requests: list[tuple[str, str, dict]] = []

    def client(self) -> Client:
        return Client(api_url="http://mmt.test", api_token="t", transport=httpx.MockTransport(self.handle))

    def handle(self, request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content)
        self.requests.append((request.method, request.url.path, body))
        return httpx.Response(200, json={"id": EXPERIMENT_ID, **body})


def test_create_experiment_sends_tags() -> None:
    api = RecordingExperimentApi()

    api.client().create_experiment(PROJECT_ID, name="whisper-small", tags={"modal": "audio"})

    assert api.requests == [
        ("POST", EXPERIMENTS_PATH, {"name": "whisper-small", "description": "", "tags": {"modal": "audio"}})
    ]


def test_create_experiment_without_tags_sends_no_tags() -> None:
    api = RecordingExperimentApi()

    api.client().create_experiment(PROJECT_ID, name="whisper-small")

    assert api.requests == [("POST", EXPERIMENTS_PATH, {"name": "whisper-small", "description": ""})]


def test_update_experiment_sends_only_given_fields_and_none_removes_a_tag() -> None:
    api = RecordingExperimentApi()

    api.client().update_experiment(PROJECT_ID, EXPERIMENT_ID, tags={"modal": "text", "stage": None})

    assert api.requests == [
        ("PATCH", f"{EXPERIMENTS_PATH}/{EXPERIMENT_ID}", {"tags": {"modal": "text", "stage": None}})
    ]


def test_update_experiment_needs_a_field_to_change() -> None:
    api = RecordingExperimentApi()

    with pytest.raises(ConfigurationError):
        api.client().update_experiment(PROJECT_ID, EXPERIMENT_ID)

    assert api.requests == []


class FakeTaggedExperimentApi:
    """実験の一覧・取得・作成・更新と、Runの作成・開始を受ける。タグの更新はAPIと同じ足し込み。"""

    def __init__(self, experiments: list[dict] | None = None) -> None:
        self.experiments = list(experiments or [])
        self.tag_updates: list[dict] = []

    def client(self) -> Client:
        return Client(api_url="http://mmt.test", api_token="t", transport=httpx.MockTransport(self.handle))

    def handle(self, request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content) if request.content else {}
        path = request.url.path.removeprefix(f"/api/projects/{PROJECT_ID}")
        if path == "/experiments" and request.method == "GET":
            return httpx.Response(200, json={"items": self.experiments})
        if path == "/experiments" and request.method == "POST":
            experiment = {"id": str(uuid4()), "tags": {}, **body}
            self.experiments.append(experiment)
            return httpx.Response(201, json=experiment)
        if path.startswith("/experiments/"):
            experiment = next(item for item in self.experiments if item["id"] == path.split("/")[2])
            if request.method == "PATCH":
                self.tag_updates.append(body["tags"])
                experiment["tags"] = {**experiment["tags"], **body["tags"]}
            return httpx.Response(200, json=experiment)
        if path == "/runs":
            return httpx.Response(201, json={"id": str(uuid4()), "status": "queued", **body})
        if path.startswith("/runs/"):
            return httpx.Response(200, json={"id": path.split("/")[2], "status": "running", **body})
        raise AssertionError(f"Unexpected request {request.method} {path}")


@pytest.fixture(autouse=True)
def manual_environment(monkeypatch: pytest.MonkeyPatch) -> None:
    for name in ("MMT_RUN_ID", "MMT_JOB_ID", "MMT_MODE", "MMT_EXPERIMENT_ID", "MMT_PROJECT_ID"):
        monkeypatch.delenv(name, raising=False)


def test_start_run_creates_the_named_experiment_with_its_tags() -> None:
    api = FakeTaggedExperimentApi()

    with api.client() as client:
        client.start_run(
            project_id=PROJECT_ID,
            experiment_name="whisper-small",
            experiment_tags={"modal": "audio"},
            name="one",
        )

    assert api.experiments[0]["tags"] == {"modal": "audio"}
    assert api.tag_updates == []


def test_start_run_merges_tags_into_an_existing_experiment_and_keeps_other_tags() -> None:
    api = FakeTaggedExperimentApi(
        [{"id": EXPERIMENT_ID, "name": "whisper-small", "tags": {"modal": "audio", "owner": "someone"}}]
    )

    with api.client() as client:
        client.start_run(
            project_id=PROJECT_ID,
            experiment_name="whisper-small",
            experiment_tags={"modal": "text", "task": "asr"},
            name="one",
        )

    assert api.experiments[0]["tags"] == {"modal": "text", "owner": "someone", "task": "asr"}


def test_start_run_sends_no_tag_update_when_the_tags_are_already_recorded() -> None:
    api = FakeTaggedExperimentApi(
        [{"id": EXPERIMENT_ID, "name": "whisper-small", "tags": {"modal": "audio"}}]
    )

    with api.client() as client:
        client.start_run(
            project_id=PROJECT_ID,
            experiment_name="whisper-small",
            experiment_tags={"modal": "audio"},
            name="one",
        )

    assert api.tag_updates == []


def test_start_run_merges_tags_into_the_experiment_chosen_by_id() -> None:
    api = FakeTaggedExperimentApi([{"id": EXPERIMENT_ID, "name": "whisper-small", "tags": {}}])

    with api.client() as client:
        client.start_run(
            project_id=PROJECT_ID, experiment_id=EXPERIMENT_ID, experiment_tags={"modal": "audio"}, name="one"
        )

    assert api.tag_updates == [{"modal": "audio"}]


def test_an_offline_run_refuses_experiment_tags() -> None:
    with pytest.raises(ConfigurationError, match="experiment_tags"):
        Client(api_url="http://mmt.test", api_token="t").start_run(
            project_id=PROJECT_ID,
            experiment_id=EXPERIMENT_ID,
            experiment_tags={"modal": "audio"},
            name="one",
            mode="offline",
        )
