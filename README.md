# PR Ping

PR Ping helps Social Winter of Code (SWoC) contributors tell organizers when a public GitHub pull request is approved or merged. It checks your PRs together, remembers the links you’ve reported and drafts a message you can send yourself.

## Run locally

From the project directory, run

```sh
python3 -m http.server 8000
```

Open [http://localhost:8000](http://localhost:8000). No build, install, login or token is needed. Use **Try sample data** to explore all six statuses without contacting GitHub.

PR Ping follows your device theme until you use the sun or moon button in the header to save a light or dark preference in this browser.

## Report an update

1. Enter your GitHub username. Open **Filters** to change the date (90 days ago by default) or limit the search to repositories like `org/docs, org/app`. Leave repositories blank to include them all.
2. Choose **Check PRs**. The browser saves your valid settings, sends the username and date to GitHub and filters repositories locally.
3. In **Ready to report**, PRs marked **Your repository** start unchecked. Tick them to include them. Other eligible PRs start checked. Untick any you want to leave for later, or use **Select all**. Unticking a PR does not report it.
4. Optionally enter an organizer name in **To** (up to 50 characters). This browser remembers it. The draft updates with your selection and name until you edit it. **Reset message** replaces your edits with a fresh draft using the current name and selection.
5. Review the links (approved PRs first, then merged), choose **Copy message**, and send the message yourself. Copying never marks PRs as reported.
6. Check that the ticked PRs match what you sent, especially after manual edits. Choose **Mark 2 as reported** (the number reflects your selection). **Undo** restores the batch. Use **Undo** in **All PRs** to restore one PR.

A new check or sample run starts a fresh selection and draft using the saved organizer name. Sample reports and names entered in sample mode are never saved. The app never sends messages or runs checks automatically.

## Limits

- Only public PRs are available. Three parallel GitHub searches find all, approved and changes-requested PRs. Merged, closed and draft states take priority over reviews.
- Only the newest 100 matches are checked before repository filtering. Narrow the date range if needed. GitHub may also return incomplete results.
- Unauthenticated GitHub searches have a low rate limit. Wait for the displayed reset time before checking again. There are no automatic retries.
- Reported history stays in this browser for this site. A reported URL stays reported even after approval becomes a merge. Clearing site data removes history. If storage fails, you can still work in the current tab.

## Test

Run `npm test` with a recent Node.js version. The tests use the built-in Node test runner and make no network requests.

## Deploy with GitHub Pages

1. Push the project files to the root of your GitHub repository on the branch you want to publish.
2. In the repository, open **Settings → Pages**. Under **Build and deployment**, select **Deploy from a branch**.
3. Select the branch and **/(root)**, then click **Save**.
4. Once deployment finishes, open the URL shown in Pages. Relative asset paths support a project subfolder such as `/pr-ping/`.

## Built with Codex

Codex wrote the HTML, CSS, JavaScript modules, sample data and tests and ran the Node test suite.
