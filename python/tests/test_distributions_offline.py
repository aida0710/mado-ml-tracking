from __future__ import annotations

import httpx
import pytest
from test_offline_sync import EXPERIMENT_ID, PROJECT_ID, FakeSyncApi

from mado_tracking import ApiError, http
from mado_tracking.cli import format_report
from mado_tracking.client import start_run_offline
from mado_tracking.offline.spool import SpoolError, SyncState, read_distributions
from mado_tracking.offline.sync import describe_pending, sync_run_directory
from mado_tracking.timestamps import is_api_timestamp

LANGUAGE_HOURS = {"ja": 12.5, "en": 30.0, "de": 4.25}
CLASS_COUNTS = {"cat": 5, "dog": 3}


@pytest.fixture(autouse=True)
def offline_environment(monkeypatch, tmp_path):
    monkeypatch.setenv("MMT_OFFLINE_DIR", str(tmp_path / "offline"))
    monkeypatch.delenv("MMT_JOB_ID", raising=False)
    monkeypatch.delenv("MMT_RUN_ID", raising=False)
    monkeypatch.delenv("MMT_MODE", raising=False)
    monkeypatch.setattr(http, "retry_delay", lambda *_arguments: 0)


def start_offline():
    return start_run_offline(project_id=PROJECT_ID, experiment_id=EXPERIMENT_ID, name="offline distributions")


def start_online(api: FakeSyncApi, **arguments):
    return api.client().start_run(project_id=PROJECT_ID, experiment_id=EXPERIMENT_ID, **arguments)


def recorded_steps(api: FakeSyncApi, key: str) -> list[int]:
    return sorted(
        step for _run_id, recorded_key, step in api.distributions.run_records if recorded_key == key
    )


def test_offline_distributions_are_spooled_with_default_steps_from_local_records_only():
    run = start_offline()
    run.log_metrics({"kept_hours": 46.75}, step=4)
    run.log_distribution("kept_hours_by_language", LANGUAGE_HOURS, unit="hours")
    run.log_distribution("kept_hours_by_language", LANGUAGE_HOURS, unit="hours")
    run.log_histogram("segment_seconds", edges=[0, 2, 4, 8], values=[10, 25, 3], step=4)
    run.finish()

    spooled = read_distributions(run.offline_directory)
    assert [(item["key"], item["step"], item["kind"]) for item in spooled] == [
        ("kept_hours_by_language", 4, "categorical"),
        ("kept_hours_by_language", 5, "categorical"),
        ("segment_seconds", 4, "histogram"),
    ]
    assert spooled[0]["categories"][0] == {"label": "ja", "value": 12.5} and spooled[0]["unit"] == "hours"
    # オンラインではAPIが受け取った時刻を入れる。spoolはsyncまで間が空くので、書いた時刻を残す。
    assert all(is_api_timestamp(item["timestamp"]) for item in spooled)


def test_reading_the_recorded_steps_of_a_new_auto_run_switches_it_to_the_spool_when_the_api_is_unreachable():
    api = FakeSyncApi()
    run = start_online(api, name="auto distributions", mode="auto")
    run.log_metrics({"loss": 0.9}, step=3)
    api.unreachable = True

    run.log_distribution("class_counts", CLASS_COUNTS)
    run.finish()

    (spooled,) = read_distributions(run.offline_directory)
    assert spooled["step"] == 3 and spooled["categories"][0] == {"label": "cat", "value": 5.0}


def test_a_new_auto_run_keeps_recording_distributions_without_a_step_after_the_api_becomes_unreachable():
    api = FakeSyncApi()
    run = start_online(api, name="auto distributions", mode="auto")
    run.log_metrics({"loss": 0.9}, step=1)
    api.unreachable = True

    # stepを指定した記録はAPIへ送って失敗し、spoolへ書き直す。
    run.log_distribution("class_counts", CLASS_COUNTS, step=1)
    # stepを省いた記録は、記録済みのstepをAPIから読めないので、手元の記録の続きにする。
    run.log_distribution("class_counts", CLASS_COUNTS)
    run.log_histogram("segment_seconds", edges=[0, 2, 4], values=[7, 1], timestamp="2026-01-02T03:04:05Z")
    run.finish()

    spooled = read_distributions(run.offline_directory)
    assert [(item["key"], item["step"]) for item in spooled] == [
        ("class_counts", 1),
        ("class_counts", 2),
        ("segment_seconds", 1),
    ]
    assert is_api_timestamp(spooled[0]["timestamp"]) and spooled[2]["timestamp"] == "2026-01-02T03:04:05Z"
    api.unreachable = False

    report = sync_run_directory(api.client(), run.offline_directory)

    assert report.outcome == "completed" and report.distributions == 3
    assert recorded_steps(api, "class_counts") == [1, 2] and recorded_steps(api, "segment_seconds") == [1]
    assert api.runs[run.id]["status"] == "finished"


def test_an_auto_run_resumed_without_metrics_continues_after_the_steps_recorded_on_the_api():
    api = FakeSyncApi()
    # 前処理は分布だけを記録し、途中で止まった。
    earlier = start_online(api, name="preprocess", kind="processing")
    for step in range(3):
        earlier.log_distribution("kept_hours_by_language", {"ja": float(step)})

    run = start_online(api, run_id=earlier.id, resume="must", mode="auto")
    api.unreachable = True
    run.log_distribution("kept_hours_by_language", LANGUAGE_HOURS)
    run.log_distribution("kept_hours_by_language", LANGUAGE_HOURS)
    run.finish()
    api.unreachable = False

    report = sync_run_directory(api.client(), run.offline_directory)

    assert report.outcome == "completed"
    assert recorded_steps(api, "kept_hours_by_language") == [0, 1, 2, 3, 4]
    assert api.runs[run.id]["status"] == "finished"


def test_an_auto_run_resumed_after_metrics_does_not_reuse_a_recorded_step_after_switching_to_the_spool():
    api = FakeSyncApi()
    earlier = start_online(api, name="training")
    for step in range(6):
        earlier.log_metrics({"loss": 1.0 / (step + 1)}, step=step)
        earlier.log_distribution("class_counts", {"cat": step + 1, "dog": 3})

    run = start_online(api, run_id=earlier.id, resume="must", mode="auto")
    api.unreachable = True
    # stepを動かさない書き込みが先にspoolへ切り替える。current_stepは再開前の最後のstep（5）のまま。
    run.log("resumed from the last checkpoint")
    run.log_distribution("class_counts", {"cat": 9, "dog": 3})
    run.finish()
    api.unreachable = False

    report = sync_run_directory(api.client(), run.offline_directory)

    assert report.outcome == "completed"
    assert recorded_steps(api, "class_counts") == [0, 1, 2, 3, 4, 5, 6]
    assert api.runs[run.id]["status"] == "finished"


def test_resuming_in_auto_mode_fails_like_the_resume_itself_when_the_recorded_steps_cannot_be_read(
    monkeypatch,
):
    api = FakeSyncApi()
    earlier = start_online(api, name="preprocess", kind="processing")
    earlier.log_distribution("kept_hours_by_language", LANGUAGE_HOURS)

    def drop_the_connection(_body):
        raise httpx.ConnectError("connection dropped after the resume")

    monkeypatch.setattr(api.distributions, "keys_for_runs", drop_the_connection)

    # 読めないまま続けると、spoolに切り替えたあとでAPIの記録と同じstepを書いてしまう。
    with pytest.raises(ApiError):
        start_online(api, run_id=earlier.id, resume="must", mode="auto")


def test_resuming_in_auto_mode_with_a_token_without_read_does_not_fail_until_a_distribution_needs_a_step(
    monkeypatch,
):
    api = FakeSyncApi()
    earlier = start_online(api, name="training")
    earlier.log_distribution("class_counts", CLASS_COUNTS)

    def require_read(_body):
        body = {"error": "scope_required", "code": "scope_required", "scope": "read"}
        return httpx.Response(403, json=body)

    monkeypatch.setattr(api.distributions, "keys_for_runs", require_read)

    # 分布を使わないRunの再開は、readが無くても今までどおり続く。
    run = start_online(api, run_id=earlier.id, resume="must", mode="auto")
    run.log_metrics({"loss": 0.5}, step=1)
    run.log_distribution("class_counts", CLASS_COUNTS, step=7)
    # stepを省くときは記録済みのstepを読むので、そこでreadが要る。
    with pytest.raises(ApiError) as raised:
        run.log_distribution("class_counts", CLASS_COUNTS)
    assert raised.value.code == "scope_required"
    run.finish()


def test_the_spool_keeps_one_record_per_key_and_step_like_the_api():
    run = start_offline()
    first = run.log_distribution("kept_hours_by_language", LANGUAGE_HOURS, step=1)
    again = run.log_distribution("kept_hours_by_language", LANGUAGE_HOURS, step=1)

    with pytest.raises(SpoolError, match="already recorded with different content"):
        run.log_distribution("kept_hours_by_language", {"ja": 1.0}, step=1)
    run.finish()

    assert again == first
    assert len(read_distributions(run.offline_directory)) == 1


def test_sync_sends_spooled_distributions_before_the_status_and_a_second_sync_adds_nothing():
    api = FakeSyncApi()
    run = start_offline()
    run.log_metrics({"loss": 0.3}, step=10)
    run.log_distribution("class_counts", {"cat": 5, "dog": 3})
    run.log_histogram("token_length", edges=[0, 64, 128], values=[90, 10])
    run.finish()

    first = sync_run_directory(api.client(), run.offline_directory)
    second = sync_run_directory(api.client(), run.offline_directory)

    assert first.outcome == "completed" and first.distributions == 2
    assert second.outcome == "completed" and second.distributions == 0
    assert sorted(api.distributions.run_records) == [
        (run.id, "class_counts", 10),
        (run.id, "token_length", 10),
    ]
    order = [path.rsplit("/", 1)[-1] for method, path in api.requests if method == "POST"]
    assert order.index("distributions") < len(order) - 1 and order[-1] == "batches"
    assert api.runs[run.id]["status"] == "finished"
    assert "distributions=2" in format_report(first)


def test_an_interrupted_sync_resumes_after_the_last_sent_request_of_distributions(monkeypatch):
    api = FakeSyncApi()
    run = start_offline()
    for step in range(150):
        run.log_distribution("kept_hours_by_language", {"ja": float(step)}, step=step)
    run.finish()
    directory = run.offline_directory
    original = api.distributions.create_for_run
    connection = {"dropped": True}

    def drop_the_second_request(run_id, body):
        if api.distributions.run_requests and connection["dropped"]:
            raise httpx.ConnectError("connection dropped")
        return original(run_id, body)

    monkeypatch.setattr(api.distributions, "create_for_run", drop_the_second_request)

    first = sync_run_directory(api.client(), directory)
    assert first.outcome == "failed" and first.distributions == 100
    assert SyncState.load(directory).sent_distribution_lines == 100
    assert describe_pending(directory).distributions == 50
    connection["dropped"] = False

    second = sync_run_directory(api.client(), directory)

    assert second.outcome == "completed" and second.distributions == 50
    assert [len(body["items"]) for body in api.distributions.run_requests] == [100, 50]
    assert len(api.distributions.run_records) == 150


def test_a_lost_sync_state_only_resends_distributions_that_the_api_already_holds():
    api = FakeSyncApi()
    run = start_offline()
    run.log_distribution("class_counts", {"cat": 5}, step=0)
    run.finish()
    sync_run_directory(api.client(), run.offline_directory)
    (run.offline_directory / "sync-state.json").unlink()

    again = sync_run_directory(api.client(), run.offline_directory)

    assert again.outcome == "completed" and again.distributions == 1
    assert len(api.distributions.run_records) == 1
