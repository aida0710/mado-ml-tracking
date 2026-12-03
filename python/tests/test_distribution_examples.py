from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path

import pytest
from test_offline_sync import EXPERIMENT_ID, PROJECT_ID, FakeSyncApi

from mado_tracking import http
from mado_tracking.offline.spool import read_distributions
from mado_tracking.offline.sync import sync_run_directory

EXAMPLES = Path(__file__).resolve().parent.parent / "examples"


@pytest.fixture(autouse=True)
def no_retry_delay(monkeypatch):
    monkeypatch.setattr(http, "retry_delay", lambda *_arguments: 0)


def record_example(tmp_path: Path, script: str, *arguments: str) -> Path:
    environment = {name: value for name, value in os.environ.items() if not name.startswith("MMT_")}
    environment.update(
        MMT_OFFLINE_DIR=str(tmp_path / "offline"), MMT_PROJECT_ID=PROJECT_ID, MMT_EXPERIMENT_ID=EXPERIMENT_ID
    )
    completed = subprocess.run(
        [sys.executable, str(EXAMPLES / script), "--mode", "offline", *arguments],
        env=environment,
        capture_output=True,
        text=True,
        timeout=60,
        check=False,
    )
    assert completed.returncode == 0, completed.stderr
    (directory,) = (tmp_path / "offline").iterdir()
    return directory


def test_the_training_example_records_class_counts_and_language_scores_at_each_evaluation(tmp_path):
    directory = record_example(tmp_path, "training_distributions.py", "--steps", "30")

    spooled = read_distributions(directory)
    assert [(item["key"], item["step"], item.get("valueType")) for item in spooled] == [
        (key, step, value_type)
        for step in (10, 20, 30)
        for key, value_type in [("train/class_counts", "amount"), ("eval/error_rate_by_language", "score")]
    ]
    class_counts = [item for item in spooled if item["key"] == "train/class_counts"]
    assert [sum(category["value"] for category in item["categories"]) for item in class_counts] == [
        320.0,
        640.0,
        960.0,
    ]
    api = FakeSyncApi()
    assert sync_run_directory(api.client(), directory).outcome == "completed"
    assert len(api.distributions.run_records) == 6


def test_the_preprocessing_example_records_hours_reasons_and_a_length_histogram_per_chunk(tmp_path):
    directory = record_example(tmp_path, "preprocessing_distributions.py", "--chunks", "3")

    spooled = read_distributions(directory)
    assert [(item["key"], item["step"], item["kind"]) for item in spooled] == [
        (key, step, kind)
        for step in (0, 1, 2)
        for key, kind in [
            ("kept_hours_by_language", "categorical"),
            ("removed_segments_by_reason", "categorical"),
            ("kept_segment_seconds", "histogram"),
        ]
    ]
    histograms = [item for item in spooled if item["kind"] == "histogram"]
    assert all(item["edges"] == [1.0, 2.0, 5.0, 10.0, 20.0, 30.0] for item in histograms)
    kept = [sum(item["values"]) for item in histograms]
    removed = [
        sum(category["value"] for category in item["categories"])
        for item in spooled
        if item["key"] == "removed_segments_by_reason"
    ]
    assert [count + gone for count, gone in zip(kept, removed, strict=True)] == [500.0, 1000.0, 1500.0]
    api = FakeSyncApi()
    assert sync_run_directory(api.client(), directory).outcome == "completed"
    assert api.runs[directory.name]["kind"] == "processing"
