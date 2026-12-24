# Contributing to PR Ping

From the repository root, run `python3 -m http.server 8000` and open [localhost:8000](http://localhost:8000). Choose **Try sample data** to exercise the reporting flow without a GitHub request.

Use Node.js 26.x and run `npm test`. No package installation is needed.

## Project rules

- Keep the app dependency-free and runnable without a build step.
- Treat GitHub data and browser storage as untrusted. Use `textContent` or `value` for text. Never render GitHub data with `innerHTML`.
- Add or update tests for logic changes. Keep the tests offline.
- For UI changes, check keyboard navigation, visible focus and both themes on desktop and at 360px.

## File guide

| File | Purpose |
| --- | --- |
| `index.html` | Page structure, labels and Content Security Policy |
| `style.css` | Theme colors, layout and responsive styles |
| `theme.js` | Initial theme, device preference and manual switch |
| `app.js` | GitHub requests, page events, rendering, clipboard and local storage |
| `logic.js` | Pure validation, PR classification, selection and message formatting |
| `sample-data.js` | Invented PRs for the sample view |
| `logic.test.js` | Logic tests and simulated page interactions |
| `theme.test.js` | Theme preference and storage tests |
| `package.json` | ES module mode, Node.js version and test command |
| `.github/workflows/test.yml` | Test workflow for pull requests and pushes to main |
| `.github/ISSUE_TEMPLATE/bug_report.yml` | Bug reporting form |
| `.github/pull_request_template.md` | Change summary and verification checklist |
| `README.md` | Usage, setup, privacy and limits |
| `CONTRIBUTING.md` | Contributor instructions and file guide |
| `LICENSE` | MIT license terms |
