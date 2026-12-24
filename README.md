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

1. Enter your GitHub username. The date starts 90 days ago. Leave repositories blank for all repos or enter names like `org/docs, org/app`.
2. Choose **Check PRs**. The browser saves your valid search settings. It sends the username and date to GitHub and filters repositories locally.
3. Edit the message, choose **Copy**, then send it to your organizer. Copying leaves every PR unreported.
4. Choose **Mark as reported** for each link you sent. Use **Undo** to restore it. The message updates automatically until you edit it. After that, both actions keep your exact text, even when no PRs remain. **Check PRs** and **Try sample data** start a fresh message.

Sample reporting lasts only in memory. The app never sends messages or runs checks automatically.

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
