---
title: Record with the Python SDK
description: Install mado-tracking, then use start_run, log_metrics, distributions, system metrics, Run resume, and offline recording with sync.
---

# Record with the Python SDK

![The Metrics tab of a training Run recorded with the SDK](/images/en/tracking-run-metrics.png)

`mado-tracking` is the Python SDK for recording Runs from training code. Besides params, metrics, and Artifacts, it records GPU and memory usage (system metrics), appends to finished Runs, and records offline on machines that cannot reach the API.

You can also record with the official MLflow 3 SDK ([Record from MLflow 3](/en/tracking/mlflow)). Keep MLflow if your code already uses it; choose this SDK for system metrics, offline recording, and per-step audio.

## When it helps

- Watching loss and GPU utilization on the same page for every training run
- Continuing a stopped training run in the same Run, from the next step
- Recording the hours kept by preprocessing as a breakdown per language
- Training on a machine without access to the internal network and sending the results later

## Install {#install}

Python 3.11 or later is required. In a terminal on the machine that runs training, create a virtual environment and install the SDK.

Linux and macOS:

```bash
python3 -m venv .venv
.venv/bin/python -m pip install \
  'mado-tracking[telemetry] @ git+https://github.com/aida0710/mado-ml-tracking.git#subdirectory=python'
```

Windows (PowerShell):

```powershell
py -3 -m venv .venv
.venv\Scripts\python -m pip install `
  "mado-tracking[telemetry] @ git+https://github.com/aida0710/mado-ml-tracking.git#subdirectory=python"
```

`[telemetry]` installs `psutil` and `nvidia-ml-py` for system metrics. To log numpy arrays or PIL images as audio and images, use `[telemetry,media]`.

Check the installation; a help message starting with `usage: mado-tracking` means it worked.

```bash
.venv/bin/mado-tracking --help
```

## Set the server and token

The SDK reads the server and API token from environment variables. Create a token with **Issue API token for this project** under **Project settings** > **Connect from SDK or MLflow 3**. Recording needs the `read` and `runs:write` scopes, plus `artifacts:write` to upload Artifacts; that button opens the token form with these scopes selected ([API tokens](/en/admin/tokens)).

| Variable | Value | Example |
| --- | --- | --- |
| `MMT_API_URL` | The Web URL (or the URL up to `/api`) | `https://tracking.example.internal` |
| `MMT_API_TOKEN` | The API token | The value issued on the page |
| `MMT_PROJECT_ID` | ID of the target Project | The UUID in `/projects/<ID>/...` URLs |
| `MMT_EXPERIMENT_ID` | ID of the target Experiment | The `ID` under the Experiment heading |

Enter the token without echoing it, and never put it in source code or files tracked by Git.

```bash
export MMT_API_URL='https://tracking.example.internal'
export MMT_PROJECT_ID='PROJECT_ID'
export MMT_EXPERIMENT_ID='EXPERIMENT_ID'
printf 'API token: '; read -r -s MMT_API_TOKEN; echo
export MMT_API_TOKEN
```

## Record a Run

```python
import mado_tracking

with mado_tracking.start_run(name="lr-0.05", parameters={"learning_rate": 0.05, "epochs": 3}) as run:
    run.set_tags({"dataset": "training-v1"})
    for step in range(100):
        loss = train_one_step()
        run.log_metrics({"train.loss": loss}, step=step)
    run.log_artifact("model.bin")
```

- `start_run` uses `MMT_PROJECT_ID` and `MMT_EXPERIMENT_ID`; `project_id=` and `experiment_id=` override them
- `kind=` sets the Run kind (`training`, `finetuning`, `inference`, `evaluation`, `processing`); the default is `training`
- Leaving the `with` block finishes the Run. If an exception is raised, the error goes to the Run's logs and the Run fails
- Metric values must be finite. In a new Run, an omitted `step` is recorded as 0
- `log_artifact` sends files of 64 MiB or more in parts; calling it again after an interruption sends only the missing parts. Use `log_artifacts` for a directory

The Run appears in the list when you open its Experiment under **Experiments**.

Inside a worker Job, `start_run` does not create a Run; it records into the Run assigned to the Job.

## Log distributions {#distributions}

Log a breakdown such as hours per language or samples per class under one key with `log_distribution`. Log values per bin, such as segment lengths or token lengths, with `log_histogram`. Run charts show distributions as bar charts and trends ([Distribution charts](/en/tracking/charts#distributions)).

```python
import mado_tracking
from mado_tracking import count_histogram

with mado_tracking.start_run(name="preprocess", kind="processing") as run:
    for step, chunk in enumerate(chunks):
        kept_seconds, lengths = process(chunk)   # seconds per language and the kept segment lengths
        run.log_metrics({"kept_hours": sum(kept_seconds.values()) / 3600}, step=step)
        run.log_distribution(
            "kept_hours_by_language",
            {language: seconds / 3600 for language, seconds in kept_seconds.items()},
            unit="hours",
        )
        histogram = count_histogram(lengths, edges=[1, 2, 5, 10, 20, 30])
        run.log_histogram("segment_seconds", edges=histogram.edges, values=histogram.values, unit="seconds")
    run.log_distribution("eval/error_rate_by_language", {"ja": 0.08, "en": 0.05}, value_type="score")
```

- In `log_distribution(key, values, step=None, unit=None, value_type="amount", timestamp=None)`, `values` is a dict of labels and values. Labels are strings and keep the order of the dict. `unit` labels the axis
- Set `value_type` to `"amount"` (the default) for amounts such as hours or counts, and to `"score"` for scores such as the error rate per language. Charts never sum score distributions or show them as shares
- In `log_histogram(key, edges=, values=, step=None, unit=None, timestamp=None)`, a bin covers `edges[i]` up to but not including `edges[i+1]`, except the last bin, which includes its upper edge. `edges` has one more item than `values`. NumPy arrays are accepted
- `count_histogram(samples, bins=None, edges=None, weights=None)` counts samples per bin. It works without NumPy and places bins and counts samples the same way as `numpy.histogram`. With no samples, `bins` cannot set a range, so pass `edges`. To compare the bars of different records on the same axis, pass fixed `edges`
- Values are finite and 0 or more. Negative values, NaN, and anything over the limits (1,000 categories or bins, 250 characters for a key, 200 for a label, 32 for a unit) raise an error before anything is sent
- Sending the same content again for the same key and step does not add a record. Different content returns a 409 error
- Without `timestamp`, the record gets the time the API received it (the time it was recorded when recording locally). A given `timestamp` includes seconds and a UTC offset, such as `2026-01-02T03:04:05Z` or `2026-01-02T12:04:05+09:00`

When `step` is omitted, the record uses the larger of:

- the largest step of the metrics logged with `log_metrics` in this Run (`run.current_step`)
- the step after the last one logged for that key in this Run (0 for a new key)

In training this matches the metric step, and logging the same key repeatedly without new metrics never returns 409. Steps already recorded on the API are read once: the first time a step is omitted, or, for a Run resumed with `mode="auto"`, right after resuming (if the API token lacks `read`, when a step is first omitted instead). Offline, only the local records count.

### Add distributions to training recorded with MLflow {#mlflow-distributions}

An MLflow run_id is the same as the mado ML Tracking Run ID, so you can open the Run with that ID and log distributions. Set the SDK server and token (`MMT_API_URL`, `MMT_API_TOKEN`) as well. Metrics logged with MLflow do not reach the SDK's `current_step`, so pass the MLflow step as `step=`; without it the steps count 0, 1, 2, and so on.

```python
import mlflow
from mado_tracking import Client

client = Client()
with mlflow.start_run():
    run = client.get_run("<Project ID>", mlflow.active_run().info.run_id)
    for step in range(total_steps):
        loss, class_counts = train_one_step()   # class_counts maps class names to counts
        mlflow.log_metric("train.loss", loss, step=step)
        if step % 100 == 0:
            run.log_distribution("train/class_counts", class_counts, step=step, unit="count")
```

## Record system metrics {#system-metrics}

![The System metrics tab with CPU, memory, and disk charts](/images/en/tracking-system-metrics.png)

`system_metrics=True` records CPU, memory, disk, network, and GPU usage at a fixed interval.

```python
with mado_tracking.start_run(name="lr-0.05", system_metrics=True, system_metrics_interval=15) as run:
    ...
```

- The default interval is 15 seconds; the minimum is 1 second
- Names start with `system.`, such as `system.cpu.percent`, `system.memory.used_bytes`, and `system.gpu.0.utilization_percent`. The Run's **System metrics** tab draws them by category
- Only GPUs visible through `CUDA_VISIBLE_DEVICES` are recorded. Items without `psutil` or the NVIDIA driver are skipped
- `MMT_SYSTEM_METRICS=false` turns recording off even when the code asks for it
- Inside a worker Job the collector does not start, because the worker records the same items

Recording is off by default, like MLflow and unlike W&B.

## Continue a finished Run {#resume}

To continue stopped training in the same Run, pass `run_id` and `resume`.

```python
run = mado_tracking.start_run(run_id="RUN_ID", resume="must")
run.log_metrics({"train.loss": 0.12})   # recorded at the previous maximum step + 1
run.finish()
```

| `resume` | Behavior |
| --- | --- |
| `"never"` (default) | Always creates a new Run. Passing only `run_id` is an error |
| `"must"` | Reopens an existing Run; fails when it does not exist |
| `"allow"` | Reopens the Run, or creates one with that ID (needs `experiment_id` and `name`) |

- In a resumed Run, an omitted `step` continues from each key's previous maximum step + 1. `run.last_step("train.loss")` reads the current maximum
- Every resume is recorded: charts show a **Resume** marker, and the Run details list the execution segments (first run, resume 1, resume 2, ...)
- Runs executed by a worker Job cannot be resumed. Continue them from a checkpoint as a new Run ([Resume training](/en/models/checkpoints))
- System metric steps restart at 0 after each resume, so they overlap the previous segment

## Record offline and sync later

On machines that cannot reach the API, record locally and send the records from a machine that can.

```python
with mado_tracking.start_run(
    project_id="PROJECT_ID", experiment_id="EXPERIMENT_ID", name="offline-run",
    mode="offline", system_metrics=True,
) as run:
    run.log_metrics({"train.loss": 0.5}, step=1)
    run.log_artifact("model.bin")
```

The `MMT_MODE` environment variable works instead of `mode`.

| Mode | Behavior |
| --- | --- |
| `online` (default) | Records to the API |
| `offline` | Never contacts the API and records locally. `MMT_API_URL` and `MMT_API_TOKEN` are not needed |
| `auto` | Records to the API and switches that Run to local recording if the API becomes unreachable |

Records are kept per Run under `MMT_OFFLINE_DIR` (default `~/.local/share/mado-tracking/offline`). Tokens are never written there. Artifacts are copied into the folder by default, so you can move the whole folder to another machine and send it from there.

On a machine that can reach the API, set the server and token, then run `sync`. The token needs `runs:write` and `artifacts:write`.

```bash
mado-tracking sync --dry-run          # show what would be sent (no API access)
mado-tracking sync                    # send every Run under MMT_OFFLINE_DIR
mado-tracking sync /path/to/offline   # send the Runs in a specific folder
mado-tracking sync --project-id PROJECT_ID --prune   # send one Project's Runs and delete them locally once sent
```

- If a sync fails, run it again to continue where it stopped. Sending the same records twice does not duplicate Runs, metrics, or distributions
- Runs that are still being recorded are skipped. Runs without an end status are sent but stay running
- The exit code is 1 when any Run could not be sent

Model and dataset registration, checkpoints, and Run resume are not available offline.

## Related features

- Per-step audio, images, and tables: [Media Logging and Listening](/en/tracking/media)
- Distribution bar charts and trends: [Distribution charts](/en/tracking/charts#distributions)
- Distributions of dataset versions: [Datasets](/en/data/datasets#distributions)
- Reading trial params with `trial_parameters`: [Sweeps](/en/tracking/sweeps)
- All commands: [CLI](/en/reference/cli)
