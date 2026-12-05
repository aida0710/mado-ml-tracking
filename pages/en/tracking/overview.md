---
title: Project overview
description: The overview page a Project opens on. Check running Runs, Runs that failed in the last 24 hours, and recent model versions and reports on one page.
---

# Project overview

![The overview page with four lists: running Runs, failed Runs, model versions, and reports](/images/en/tracking-overview.png)

A Project opens on **Overview**. It shows the Runs that are running now, the Runs that failed recently, the model versions registered recently, and the reports updated recently, without visiting each page.

## When it helps

- Checking first thing in the morning whether any Run failed overnight
- Seeing whether the Runs you or other members started are still running
- Following which model versions were registered and which reports were updated recently

## What it lists

There are four lists, each with up to five items, newest first. The link to the right of each heading opens the page that lists all of them.

| List | Contents | Link beside the heading |
|---|---|---|
| Running runs | Runs whose status is **Running**: experiment, start time, duration, creator | **Experiments** filtered to **Running** |
| Runs that failed in the last 24 hours | Runs that ended as failed in the last 24 hours, newest end time first, with the error text (long text is cut at two lines) | **Experiments** filtered to **Failed** |
| Recently registered model versions | The newest versions across all models of the Project, with the model family and the aliases that point to the version | **Models** |
| Recently updated reports | The most recently updated reports. Archived reports are not listed | **Reports** |

Press a Run name to open the Run, or an experiment name to open **Experiments** with that experiment selected. Model versions and reports also open from their names.

The running list reloads every 5 seconds while the page is open. The failed list reloads at the same interval while any Run is running. Model versions and reports reload when the page opens and when you press **Reload** at the top right.

## A Project without experiments

In a Project without any experiment, a notice above the lists says there are no experiments yet and shows **Open Experiments**. Create the first experiment on that page. See the [Quickstart](/en/guide/quickstart) for the steps.

## Related pages

- [Record and find Runs](/en/tracking/runs)
- [Models and versions](/en/models/registry)
- [Shared reports](/en/data/reports)
