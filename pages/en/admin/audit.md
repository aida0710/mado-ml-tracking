---
title: Audit log
description: Records of logins, permissions, tokens, users, storage, notifications, and other operations, and how to read them on the screen and through the API.
---

# Audit log

The audit log records who did what and when: logins, permission changes, creating, archiving, and deleting Projects, issuing and revoking API tokens, user management, changes to storage backends and notification channels, Artifact deletion, and more.

The audit log is kept indefinitely and cannot be deleted or changed. Neither the screen nor the API can delete it, and the database refuses updates.

## Where to read it

| Place | Who | Scope |
| --- | --- | --- |
| **Audit log** in **Project settings** | Project Admins | Records of that Project |
| **Administration** → **Audit log** | Global administrators | All Projects and records outside Projects (logins, user management, storage, notification channels, and so on), including the records of permanently deleted Projects |

![A Project's audit log](/images/en/admin-audit.png)

In **Project settings**, the audit log is collapsed; open it with **Show audit log**. Records are listed newest first, 10 per page in **Project settings** and 50 per page in **Administration** → **Audit log**. Open older records with **›** (next page) below the list, go back with **‹**, and return to the first page with **«**.

Narrow the list with the bar above it. Changing a condition returns to the first page.

| Filter | Content |
| --- | --- |
| **Performed by** | Part of the display name, email address, or username of the user who acted (case-insensitive) |
| **Project** (**Administration** → **Audit log** only) | Records of that Project |
| **Actions** | The kind of operation, such as issuing an API token |
| **Outcome** | Only refusals (**Denied**) or failures (**Failed**). A refused or failed record is also marked in red next to its action, so it shows in the row on a phone too |
| **Period** | From the first day to the last day, both included (dates in the browser's time zone) |
| **Hide sign-in and sign-out events** (**Administration** → **Audit log** only) | Hides sign-ins, sign-outs, and the identity provider's syncs by default. Clear it to show them |

| Column | Content |
| --- | --- |
| **Date and time** | When it was recorded |
| **Performed by** | The display name of the user. Operations with an API token show the token owner's name followed by "(API token)". Records not made by a user, such as failed logins and refused SSO logins, show **System**. On a phone, open the row to see it |
| **Actions** | The kind of operation, such as issuing an API token |
| **Outcome** | **Success**, **Denied**, or **Failed** |
| **Resource** | The kind and name of the target, such as "API token" and "laptop-sdk". Targets with a screen, such as Runs, Experiments, and reports, are links. Hover over the name to see the ID. Deleted targets and targets in other Projects show only the start of the ID |
| **Details** | Open them with **⌄** at the right of the row. Operation-specific details (roles before and after, scopes, the error code of a refusal, and so on) are listed item by item, with the current names of users, Projects, and other IDs |

## What is and is not recorded

- Successful operations are recorded in the same transaction as the operation. If the operation is rolled back, so is the record.
- Operations refused for lack of permission (403) or a conflict (409) are recorded as denied, with `details.code` (the API error code).
- Invalid input, missing targets, and login attempts refused by the rate limit are not recorded.
- Passwords, token values and hashes, secrets, and notification email addresses are not recorded.
- The source IP address and User-Agent are kept. The IP address is the client that the `MMT_TRUSTED_PROXY_HOPS` proxies in front of the API appended to `X-Forwarded-For` (entries further left can be written by the client and are not read; see [Environment variables](/en/reference/environment)).

## Main actions

| Action | Main details |
| --- | --- |
| `auth.login` | `method` (`local`, `oidc`, `development`). Failures have the failure outcome |
| `auth.logout` | |
| `auth.password.change` | |
| `auth.bootstrap_admin` | |
| `auth.oidc.sync` | `created`, `globalRoleBefore` / `After`, `groupsAdded` / `Removed` |
| `auth.oidc.denied` | `reason`, `subject`, `email` |
| `auth.oidc.recheck` | `reason`, `scope` (`session` or `identity`), `revokedSessions` |
| `auth.oidc.backchannel_logout` | `subject`, `sid`, `revokedSessions` |
| `admin.user.create`, `admin.user.update`, `admin.user.password_reset` | Status, administrator flag, and display name before and after |
| `project.create`, `project.update`, `project.archive`, `project.restore`, `project.purge` | Name, visibility, storage, number of members added at creation, changed fields |
| `project.member.set`, `project.member.delete` | Role before and after. Members added when a Project is created are also recorded as `project.member.set` |
| `project.group_binding.set`, `project.group_binding.delete` | `group`, role before and after |
| `token.create`, `token.revoke` | Name, kind, scopes, expiry, owner type |
| `service_account.create`, `service_account.update` | Role and status before and after |
| `compute_target.create`, `compute_target.update` | Name, kind, visibility, changed fields. A visibility change also records `visibility` with `from` and `to`. |
| `compute_target.check`, `compute_target.directory_listing` | The worker asked (`workerTokenId`, `workerId`; null for a check that names no worker), `checkId` or `listingId`, and `path` for a directory read. Requests refused for lack of permission have the denied outcome |
| `storage.backend.create`, `storage.backend.update`, `storage.backend.test`, `storage.settings.update` | |
| `notification.channel.create`, `update`, `test` | Name, kind, variable names, number of recipients |
| `notification.rule.create`, `update` | |
| `artifact.delete` (records from the time of the MLflow-compatible API also have `artifact.mlflow_delete`) | Path, size, storage backend |
| `automation_rule.owner.transfer`, `promotion_policy.owner.transfer` | |

Changes to experiments, models, and datasets, Run descriptions, comments, saved views, reports, sweeps, alias protection, and more are recorded too. A new action without a label on the screen is shown by its raw name.

## Read it through the API

The audit log can be read through the API, newest first, up to 200 records per request (50 by default). Pass the response's `nextCursor` as `cursor` for the next page.

```sh
# Records of a Project (Project Admin; an API token needs the admin scope)
curl -sS -H "Authorization: Bearer $MMT_API_TOKEN" \
  "$MMT_API_URL/api/projects/<Project ID>/audit-events?action=token.create&limit=100"
```

| Filter | Example |
| --- | --- |
| `action` | `auth.oidc.denied` |
| `actor` | Part of the display name, email address, or username of the user who acted |
| `actorUserId` | The ID of the user who acted |
| `occurredFrom`, `occurredTo` | The period, as times with an offset such as `2026-12-01T00:00:00+09:00`. `occurredFrom` is included and `occurredTo` is not |
| `outcome` | `success`, `denied`, `failure` |
| `hideSignIns` | `true` leaves out sign-ins, sign-outs, and the identity provider's syncs and rechecks (`auth.login`, `auth.logout`, `auth.oidc.sync`, `auth.oidc.recheck`) |
| `projectId` (global list only) | A Project ID |

The global records (`GET /api/audit-events`) can be read by a global administrator signed in from a browser, or with a token a global administrator issued without a Project that holds `admin` and `audit:read` ([API tokens and Service Accounts](/en/admin/tokens)). Open the URL in the browser where you are signed in as a global administrator:

```text
https://tracking.example.com/api/audit-events?action=auth.oidc.denied
```

Each event in the response also carries the current name of its target (`resourceName`) and the current names of the IDs in its details (`detailNames`).
