# PR Ping

[![Tests](https://github.com/DevdattaRane/pr-ping/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/DevdattaRane/pr-ping/actions/workflows/test.yml)

PR Ping helps Social Winter of Code (SWoC) contributors find approved or merged public pull requests, draft an update for organizers and remember which links they’ve reported.

**[Open PR Ping →](https://devdattarane.github.io/pr-ping/)**

![PR Ping showing sample pull requests and a message to organizers](docs/screenshot.png)

## Features

- **Ready to report** lists unreported approvals and merges. **All PRs** shows every matching result with its status, repository, title link and creation date.
- **New** marks PRs you haven’t seen in a previous successful check for that username. **Changed from** shows the earlier status. The first successful check sets a baseline without labels. Failed checks leave it alone, and narrower searches preserve the last status of hidden PRs.
- **All PRs** has filter buttons with counts. Choose a status to narrow just this list. The ready list and message stay the same. Each new check resets the filter to **All**.
- **Open for** shows the number of UTC calendar days since creation for PRs with **Waiting for review** or **Changes requested**. It does not measure how long a review has taken.
- **Message to organizers** puts each link on its own line. A single PR gets a short update. Multiple PRs are grouped by status, with approvals first.
- **Try sample data** shows all six statuses without a GitHub search. The sun or moon button switches between light and dark themes.

## How to use it

1. Enter your GitHub username. Open **Filters** to change the default start date of 90 days ago or enter repositories such as `org/docs, org/app`. Leave the list empty to search across repositories.
2. Choose **Check PRs**. Review the checked items in **Ready to report**. PRs marked **Your repository** start unchecked. Tick any you want to include.
3. Optionally enter an organizer’s name in **To**. The draft updates as you change the name or selection until you edit the text. **Reset message** replaces your edits with a draft based on the current selection and name.
4. Choose **Copy message** and send it yourself. Copying leaves the reporting history unchanged.
5. Confirm the checked PRs match the links you sent. Choose **Mark 2 as reported** (the number reflects your selection). Use **Undo** to restore the batch or undo one report in **All PRs**.

A new check or sample run replaces the draft and resets the selection.

## Back up reported links

1. Choose **Export history** near the footer to download `pr-ping-history.json`. It contains only a version number and reported GitHub PR URLs.
2. In the destination browser, choose **Import history** and select the file. PR Ping keeps existing links, skips duplicates and shows how many links it added.

Imports accept version 1 JSON files up to 1 MB (1,000,000 bytes). A malformed file, unsupported version or invalid link rejects the whole import. Links are checked locally for the GitHub PR URL format. PR Ping does not contact GitHub to check whether they exist.

Both controls are disabled in sample mode. Sample PRs are excluded from backups and status comparisons.

## Run locally

From the repository root, start a static server with Python 3.

```sh
python3 -m http.server 8000
```

Open [http://localhost:8000](http://localhost:8000). There is no build or dependency installation step.

## Test

With Node.js 26.x, run the following command from the repository root.

```sh
npm test
```

The suite uses Node’s built-in test runner and makes no network requests. The [test workflow](.github/workflows/test.yml) is configured for pull requests and pushes to `main`.

## Privacy

- Each check sends your GitHub username and start date to GitHub’s public search API. Repository filtering happens in your browser. No login or token is needed.
- PR Ping keeps search settings, the organizer name, reported URLs, the last known status of each PR by username (ignoring case) and a manual theme choice in this browser’s local storage for the site. Clearing site data removes them. If storage is blocked, changes last only until reload.
- Drafts are not saved. Sample reports and names entered in sample mode are never stored. PR Ping does not send messages.

## Limits

- Only public PRs are available. PR Ping checks the newest 100 matching PRs before applying the repository filter. GitHub may return incomplete results.
- Each check uses three parallel searches. GitHub limits unauthenticated searches. If you reach the limit, wait until the indicated time when available, then check again manually.
- Reporting follows the PR URL. A reported approval stays reported if the PR later merges. Use a backup to transfer reported links between browsers. Status comparisons and settings stay in the original browser.

## Contributing and license

See the [contribution guide](CONTRIBUTING.md) and [MIT license](LICENSE).

## Built with Codex

Codex helped write the app, documentation and automated tests.
