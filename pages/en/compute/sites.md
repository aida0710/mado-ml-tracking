---
title: External computers (sites)
description: Add supercomputers, lab GPU servers and your own PC on the Web and submit Jobs to them. Job shell templates, your own settings, keys made by the launcher, and manual submission.
---

# External computers (sites)

![A site's details opened under Computers in Global settings: the job shell, its version history, and your own settings](/images/en/compute-site-details.png)

A site is a computer such as a supercomputer, a GPU server reached over SSH, or a researcher's PC. A launcher logs in to the site, runs its job shell and submits the Job to the scheduler (on computers you submit to yourself, the requester's `mado-tracking submit` does this). The runner on the compute node reports to tracking directly with the Job token.

Jobs of [workflow](/en/compute/workflows) steps go only to launchers and `mado-tracking submit` whose runner passes dataset roles and selection conditions to the code. With older ones, workflow Jobs stay queued, so upgrade them.

## Who can add and use one

Anyone can add a site. Whoever adds a computer becomes its owner.

| Who | Adds |
| --- | --- |
| Global administrators | Sites, and also SSH and Local computers ([Compute targets](/en/compute/targets)) |
| Researchers | Sites only |

Each computer's visibility decides whose Jobs run on it ([Computers and visibility](/en/compute/computers#visibility)).

| Visibility | Who can run Jobs |
| --- | --- |
| Public | Everyone in every Project |
| Private (default) | The owner, and the Service Accounts the owner created |

The target list on the Job screens shows only the computers you can use. Sites that researchers added before visibility existed became Private, and sharing with Projects no longer exists. To let others use a site, its owner makes it Public.

## Prepare a launcher {#prepare-a-launcher}

Sites with automatic submission need a launcher, which logs in to the site over SSH and submits Jobs. You do not need one if you use only manual sites. Global administrators register launchers.

1. Prepare a host for the launcher: a Linux host that can log in to the site's login node over SSH and reach this application's URL. Use Python 3.11 or later (to install `mado-tracking`) or Docker Compose.
2. Click **Global settings** in the user menu at the top right, open **Launchers** in the sidebar (`/settings/launchers`), press **Register launcher**, and enter a name.
3. The launcher token, an example `launcher.toml`, and the commands to run on the launcher host are shown once. Save a file that contains only the token (mode 600) at the `token_file` path, place `launcher.toml`, and run the commands. With Docker Compose, run `docker compose --profile launcher up -d launcher`.
4. The launcher is running once **Last response** in the list updates. When you add a computer, choose this launcher with the automatic submission method.

The `launcher.toml` settings and the Compose paths are in [deploy/sites/README.md](https://github.com/aida0710/mado-ml-tracking/blob/main/deploy/sites/README.md) in the repository.

## Add a computer {#add-a-computer}

1. Click **Global settings** in the user menu at the top right, open **Computers** in the sidebar (`/settings/computers`), and press **Add computer**. Global administrators choose **Site** under **Type**; researchers get a dialog for sites only.
2. Choose **Visibility**. With the default, Private, only your Jobs and those of the Service Accounts you created run. Choose Public to let others use it.
3. Choose how Jobs are submitted.
   - Automatic: a launcher logs in to the site over SSH and submits. Enter the launcher and the connection (host, port, jump hosts, known_hosts). Check the output of `ssh-keyscan` against the host key fingerprints before pasting it as known_hosts.
   - Manual: the requester submits by running `mado-tracking submit` on that computer. Use it for sites that need a one-time password to log in, and for PCs the launcher cannot reach.
4. For automatic sites, choose the account to log in as: one shared account for everyone, or each requester's own account.
5. Enter the work directory (a path the compute nodes see the same way), the runner's Python (3.11 or later), the API URL as the runner reaches it, variables (`NAME=VALUE`), and so on.
6. Pick a job shell template (PBS, Slurm, Grid Engine, Fujitsu TCS, or a GPU host without a scheduler using Docker or Apptainer) and adapt the queue, resources and groups to the site's documentation.
7. Press **Add**. The computer's details (job shell, keys, your own settings) open in place of the list.

Each save that changes the job shell makes a new version, and each Job records the version it was submitted with. Only the owner and global administrators can change the job shell and the settings.

## Keys and connection checks {#keys-and-connection-checks}

On automatic sites, the launcher makes the login key and shows its public key in the computer's details. The private key never leaves the launcher's host.

- **Shared account**: the owner adds the public key to the shared account's `~/.ssh/authorized_keys`. Users do nothing.
- **Each requester's account**: when you save your account name (and variables such as `GROUP`) in the computer's **My settings**, the launcher makes a key for you. Register its public key with your account in the site's way (a user portal, for example). Until you save your settings, you cannot create Jobs on that computer. Service Accounts cannot have their own settings, so they cannot use sites that run as each requester's account.
- **Check connection** makes the launcher log in once with that key and account.
- Check that the site's rules allow automatic logins from another host and extra public keys. If they do not, use manual submission for that site.

## Submit manually

When you create a Job on a manual computer, Jobs shows that it waits for manual submission. Run this on that computer (a login node, or your PC):

```bash
export MMT_API_URL=https://tracking.example.org MMT_API_TOKEN=<your API token>
mado-tracking submit --site <computer ID> --dry-run      # show the waiting Jobs and the settings
mado-tracking submit --site <computer ID>                # submit your waiting Jobs once
mado-tracking submit --site <computer ID> --watch        # repeat until stopped (your PC)
mado-tracking submit --site <computer ID> --watch --all  # owner: also other people's Jobs, once the computer is Public
```

For a Job on a manual computer someone else added: if you can log in to that computer with your own account (a Public supercomputer, for example), submit it yourself with `mado-tracking submit` there. On a computer where the owner waits with `--watch --all` (such as the owner's PC), the owner's side submits it.

The token is your own API token with `jobs:write` (and `read` to show the counts). Nothing keeps running unless you use `--watch`. Jobs taken with `--all` also run as the account that ran the command. `--all` takes only the Jobs of the token's Project (write tokens are made per Project); to take Jobs from several Projects, run one `--watch --all` per Project with that Project's token.

## Before you use someone else's computer {#before-you-use-someone-elses-computer}

Using a Public computer means trusting its owner. The owner and global administrators decide the job shell and where the runner reports. On computers that run as your own account (automatic with your account, or manual), that job shell runs as you. Make sure you trust the owner before you register a public key or run `mado-tracking submit`.

## Permissions

| Action | Required role |
| --- | --- |
| Add your own computer (site) | Anyone signed in |
| Change a computer or its visibility, save its job shell, its shared account key | Owner or global administrator |
| Run Jobs on the computer | Public: everyone. Private: the owner and the Service Accounts the owner created |
| Save your settings, replace your key, check your own login | Anyone who can use the computer |
| Register launchers, replace their tokens, revoke them (**Administration** → **Launchers**) | Global administrator |
