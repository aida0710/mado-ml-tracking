---
title: API
description: Authentication, common shapes, errors, and feature groups of the mado ML Tracking API, how to get the OpenAPI document (openapi.json), and the API calls that correspond to MLflow's recording calls.
---

# API

The mado ML Tracking API is under `/api`. The Python SDK (`mado-tracking`), workers, and the web UI all use it. From Python, the [Python SDK](/en/tracking/sdk) is usually easier than calling the API directly.

## Authentication

| Method | Used by |
| --- | --- |
| `Authorization: Bearer <API token>` | SDK, scripts, CI, workers |
| Session cookie | The browser (web UI). Changing requests are checked for Origin |

Basic authentication is not accepted. A request with `Authorization: Basic ...` returns 401 `basic_auth_unsupported`.

See [API tokens and Service Accounts](/en/admin/tokens) for issuing tokens and scopes. Token requests check both the scopes and the token owner's Project role.

```sh
export MMT_API_URL=https://tracking.example.com
printf 'API token: '; read -r -s MMT_API_TOKEN; echo
export MMT_API_TOKEN

curl -sS -H "Authorization: Bearer $MMT_API_TOKEN" "$MMT_API_URL/api/projects"
```

Some operations work only with a browser session; with an API token they return 403 `session_required`:

- Changing your own password
- Saving and deleting your own settings on a computer
- Adding a computer (site) and changing its settings, by someone who is not a global administrator
- Purging an archived Project

Issuing and revoking API tokens, Service Accounts, the global audit log and user management work with tokens that hold `tokens:manage`, `audit:read` or `users:manage` ([API tokens and Service Accounts](/en/admin/tokens)).

## Common shapes

- JSON keys are camelCase.
- IDs are UUIDs; times are ISO 8601 (UTC).
- Getting or creating one item returns the item itself. Lists have the shape `{items: [...]}`. Lists with more pages return `nextCursor`; pass it as `cursor` in the next request.
- JSON bodies are limited to 4 MiB by default. The exceptions (32 MiB for offline sync, 128 MiB for creating a DatasetVersion) are in the OpenAPI document.
- Artifact content supports HTTP Range requests.

## Errors

Errors have this shape. `error` is a human-readable English message; `code` is for programs. Use `code` in your checks. Values that appear in the message (the missing scope, a parameter name, a limit, and so on) are also set as fields next to `error` and `code`. The screens show the `error` message as it is.

```json
{"error": "the API token lacks the scope runs:write required for this operation; issue a new token with the purpose \"Record from SDK\" (scopes: read, runs:write, registry:write, artifacts:write) from \"Issue API token for this project\" under \"My API tokens\" in Project settings", "code": "scope_required", "scope": "runs:write", "purpose": "recording"}
```

| Status | Common `code` | Meaning |
| --- | --- | --- |
| 400 | `invalid_cursor`, `invalid_request` | Invalid search condition or cursor |
| 401 | `authentication_required`, `invalid_token` | Not signed in; token invalid, revoked, or expired |
| 401 | `basic_auth_unsupported` | Basic authentication was used. Send `Authorization: Bearer <API token>` instead |
| 401 | `identity_sync_required` | An SSO user has not signed in from a browser for 7 days ([Authentik (SSO)](/en/admin/sso)) |
| 403 | `scope_required` | The token lacks a scope (`scope` is the missing scope, `purpose` the purpose to choose when issuing a new token) |
| 403 | `project_forbidden` | Insufficient Project role, or a Project other than the token's (then `tokenProjectName` names the token's Project) |
| 403 | `session_required` | Only available with a browser session |
| 403 | `job_token_forbidden` | Not allowed for Job tokens |
| 403 | `job_owner_required` | Stopping or retrying a Job someone else created (only its creator or a Project Admin) |
| 403 | `password_change_required` | The first-login password change is not done |
| 404 | `not_found` | The target does not exist or belongs to another Project |
| 409 | `conflict` and others | State conflict (removing the last Admin, acting on a finished Job, archiving a Project with active Jobs (`project_has_active_jobs`), deleting a Project that is not archived (`project_not_archived`), deleting a dataset version that is in use (`dataset_version_in_use`), and so on) |
| 410 | (`error_code` is `ENDPOINT_NOT_FOUND`) | A request to `/api/mlflow/...` ([There is no MLflow-compatible API](#mlflow-api)) |
| 413 | `artifact_too_large` | The Artifact exceeds the limit (200 GiB by default) |
| 422 | `invalid_request` and others | Invalid input |
| 429 | `rate_limited` | Login attempt limit. Wait `Retry-After` seconds |
| 503 | `oidc_unavailable` | Authentik is unreachable, so the SSO session cannot be checked |
| 503 | `database_unavailable` | The database is unreachable (`GET /healthz`) |

## There is no MLflow-compatible API {#mlflow-api}

There is no MLflow REST API (`/api/mlflow/...`). MLflow SDKs and tools whose `MLFLOW_TRACKING_URI` points at mado ML Tracking get 410 for every request, with or without a token.

```json
{"error_code": "ENDPOINT_NOT_FOUND", "message": "the MLflow-compatible API was removed from mado ML Tracking; record with the mado_tracking SDK or the API under /api/projects/<project>/"}
```

The body has the shape MLflow clients can show in their exception message (`error_code` and `message`), unlike the other errors (`error` and `code`).

Record with the [Python SDK](/en/tracking/sdk) or the API under `/api/projects/<Project ID>/`. These correspond to MLflow's recording calls:

| MLflow | Python SDK | API |
| --- | --- | --- |
| `start_run` | `start_run()` | `POST /api/projects/<Project ID>/runs` |
| `log_param`, `log_params` | `run.log_params()` | `parameters` of `PATCH /api/projects/<Project ID>/runs/<Run ID>` (adds the given keys and replaces those with the same name) |
| `set_tag`, `set_tags` | `run.set_tags()` | `tags` of the same `PATCH` |
| `log_metric`, `log_metrics`, `log_batch` | `run.log_metrics()` | `POST /api/projects/<Project ID>/runs/<Run ID>/metrics` |
| `log_artifact` | `run.log_artifact()` | `PUT /api/projects/<Project ID>/runs/<Run ID>/artifacts`; for large files, [resumable uploads](/en/data/uploads) |
| `end_run` | Leaving the `with` block, `run.finish()` | `status` of the same `PATCH` |
| `register_model` | `run.register_output_model()` | `POST /api/projects/<Project ID>/models/<Model ID>/versions` |

## Feature groups

The OpenAPI document groups the API by tag.

| Tag | Content |
| --- | --- |
| `system` | Health check (`GET /healthz`, outside `/api`) and the OpenAPI document |
| `auth` | Login, sessions, your account |
| `access` | Project members, group grants |
| `tokens` | API tokens, Service Accounts |
| `projects` | Projects, experiments |
| `runs` | Recording, searching, comparing, and resuming Runs |
| `analysis` | Metric series, sweep analysis |
| `media` | Per-step audio, images, video, and tables of Runs |
| `collaboration` | Run descriptions, comments |
| `saved-views`, `reports` | Saved views, shared reports |
| `sync` | Uploading offline records |
| `checkpoints` | Resuming training |
| `sweeps` | Hyperparameter search |
| `registry` | Models, code, datasets, and their versions |
| `automation` | Automation after model registration, and chaining |
| `evaluation`, `promotion` | Comparing evaluations, promotion policies and checks |
| `tasks` | Tasks and launching |
| `artifacts`, `artifact-uploads` | Saving, listing, and reading Artifacts; resumable uploads |
| `execution` | Jobs, Compute targets, workers |
| `worker` | API used only by workers (`worker:execute` tokens) |
| `notifications`, `operations` | Notifications, operations alerts |
| `audit` | Audit log |
| `admin` | Global administration (Projects, storage and directory suggestions, users, Plugins) |

## OpenAPI (openapi.json)

The authorization, input, output, and error codes of every route are published in OpenAPI 3.1.

- From a running server: get `GET /api/openapi.json` from a signed-in browser or with a token that has the `read` scope.
- From the repository: [docs/openapi.json](https://github.com/aida0710/mado-ml-tracking/blob/main/docs/openapi.json)

```sh
curl -sS -H "Authorization: Bearer $MMT_API_TOKEN" "$MMT_API_URL/api/openapi.json" -o openapi.json
```

You can load the file in Swagger UI, Redoc, or OpenAPI client generators.

The document has application-specific fields:

| Field | Content |
| --- | --- |
| `security` | `sessionCookie` or `bearerToken`. The `bearerToken` value lists the required scopes |
| `x-mmt-access` | The required Project role and scope, and whether only a browser session works |
| `x-mmt-job-token` | Whether Job tokens may call it (`read`, `write`, `forbidden`; `write` means writing only to the token's Run) |
| `x-mmt-error-codes` | Error codes per status |
| `x-mmt-max-body-bytes` | The body limit for routes that differ from the default |

The source of truth for behavior is `docs/api-contract.md` in the repository; `openapi.json` is its machine-readable form. Tests detect differences between the two.
