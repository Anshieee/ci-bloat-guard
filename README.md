# 🛡️ CI Bloat Guard

**Stop AI-generated test bloat, slow test regressions, and silent GitHub Actions bill spikes before they merge.**

AI coding agents accelerate pull request volume—but they also frequently introduce redundant tests, hardcoded `sleep()` calls, oversized snapshot fixtures, and unmocked HTTP calls that quietly bloat CI runtime and inflate monthly GitHub Actions compute bills.

**`ci-bloat-guard`** is a zero-config GitHub Action (and local CLI) that inspects every pull request across three dimensions and posts a single sticky summary comment:

1. **CI Cost & Duration Baseline Comparison** — Compares PR workflow duration, GitHub's per-job rounded-up billable minutes, and estimated compute cost against the rolling average of recent successful runs on your base branch (`main`).
2. **Slow Test Leaderboard** — Parses **JUnit XML** (pytest, Go `gotestsum`, Rust `nextest`, Maven, Gradle, Vitest/Jest JUnit) and **Jest / Vitest JSON** reports to pinpoint the slowest tests.
3. **AI Test Bloat Static Scanner** — Scans only newly added PR diff lines to catch:
   - Hardcoded delays (`time.sleep`, `asyncio.sleep`, `Thread.sleep`, `page.waitForTimeout`, `cy.wait(<ms>)`, `setTimeout >= 500ms`)
   - Unmocked external HTTP calls in tests (`fetch`, `axios`, `requests`, `httpx`, `http.Get`)
   - Oversized snapshot / fixture files (`.snap`, `.json`, `.csv`, `.har`, etc.)
   - Copy-pasted / unparameterized duplicate test blocks
   - Disproportionate test-to-source line bloat ratios
4. **Optional Budget Gates** — Fail CI when duration regression %, estimated run cost, or high-severity bloat findings exceed your configured limits.

---

## Example PR Comment

```markdown
## 🛡️ CI Bloat Guard — ⚠️ Bloat / Slowness Warnings

| Metric | Current PR | Delta / Context |
| :--- | :--- | :--- |
| **CI Duration** | `3m 15s` | +45s (+30%) vs `main` avg (2m 30s, n=5) |
| **Billable Minutes** | `5 min` | +1 min vs avg (4 min) |
| **Est. Compute Cost** | `$0.0400` | +$0.0080 vs avg ($0.0320) |
| **Test Suite** | `142 tests` (11.40s) | 2 slow (>= 2.00s), 0 failed |
| **AI Test Bloat Scan** | `2 findings` (2 high) | 3 test file(s) changed, test/src ratio: 3.2x |
```

---

## Quick Start

### Option 1: Inline inside your `pull_request` workflow (Fastest Setup)

Ideal when you want slow-test reporting, AI test bloat scanning, and job metrics directly inside your existing CI workflow:

```yaml
name: CI

on:
  pull_request:
    branches: [main]

permissions:
  contents: read
  actions: read
  pull-requests: write

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
      - run: npm ci
      - run: npm test -- --reporter=junit --outputFile=reports/junit.xml

      - name: Run CI Bloat Guard
        if: always()
        uses: chrischarli201/ci-bloat-guard@v0.1.0
        with:
          test-report-paths: 'reports/junit.xml'
          slow-test-threshold-ms: '2000'
          max-bloat-findings: '0'
          fail-on-budget-exceeded: 'false'
```

### Option 2: Full-Workflow Cost & Baseline Tracking via `workflow_run` (Recommended for Multi-Job Pipelines)

When your CI has multiple parallel jobs (Linux + macOS + E2E), run `ci-bloat-guard` after the primary workflow completes to capture exact final durations and billing for **every** job:

```yaml
name: CI Cost & Bloat Guard

on:
  workflow_run:
    workflows: ['CI']
    types: [completed]

permissions:
  contents: read
  actions: read
  pull-requests: write

jobs:
  guard:
    runs-on: ubuntu-latest
    steps:
      - name: Analyze CI Cost & PR Test Bloat
        uses: chrischarli201/ci-bloat-guard@v0.1.0
        with:
          mode: workflow_run
          baseline-runs: '5'
          max-duration-increase-pct: '30'
          max-cost-usd: '1.00'
```

> **Note on Fork PRs:** For `pull_request` events from forks, GitHub provides a read-only `GITHUB_TOKEN`. `ci-bloat-guard` will gracefully skip the PR comment and still write the full report to the **GitHub Actions Job Summary**. Using `workflow_run` safely enables PR commenting with explicit minimal permissions.

---

## Local CLI Usage

Developers can scan their local branch diff and test reports before pushing:

```bash
# Scan uncommitted / branch diff against origin/main
npx ci-bloat-guard --base origin/main

# Also parse local JUnit XML or Vitest/Jest JSON reports
npx ci-bloat-guard --base origin/main --reports "reports/**/*.xml,coverage/vitest.json" --slow-ms 1500

# Fail locally (exit code 1) if any high-severity test bloat findings exist
npx ci-bloat-guard --base origin/main --max-bloat-findings 0
```

---

## Inputs

| Input | Default | Description |
| :--- | :--- | :--- |
| `github-token` | `${{ github.token }}` | Token with `actions: read` and `pull-requests: write`. |
| `mode` | `auto` | `auto`, `pull_request`, or `workflow_run`. |
| `workflow-name` | `''` | Optional display override for the analyzed workflow name. |
| `base-branch` | PR base branch | Branch used to calculate rolling baseline CI metrics. |
| `baseline-runs` | `5` | Number of recent successful base-branch runs to average (`0` disables baseline lookup). |
| `test-report-paths` | `''` | Comma or newline-separated paths/globs to JUnit XML or Jest/Vitest JSON reports. |
| `slow-test-threshold-ms` | `2000` | Threshold in milliseconds to flag individual slow tests. |
| `top-slow-tests` | `10` | Maximum number of slowest tests listed in the report. |
| `enable-bloat-scan` | `true` | Enable static AI test bloat scanning on PR diff lines. |
| `max-fixture-kb` | `100` | Flag added/modified fixture or snapshot files larger than this size in KB. |
| `max-test-to-src-ratio` | `5` | Warn when added test lines exceed this multiple of added source lines. |
| `min-test-lines-for-ratio` | `150` | Minimum added test lines before checking test-to-source ratio. |
| `max-duration-increase-pct` | `0` | Budget gate: max allowed CI duration increase % over baseline (`0` disables). |
| `max-cost-usd` | `0` | Budget gate: max allowed estimated CI cost in USD (`0` disables). |
| `max-bloat-findings` | `-1` | Budget gate: max allowed high-severity bloat findings (`-1` disables). |
| `fail-on-budget-exceeded` | `false` | Fail the workflow step if any budget gate is violated. |
| `post-comment` | `true` | Post or update a sticky summary comment on the pull request. |
| `write-job-summary` | `true` | Write the Markdown report to the GitHub Actions Job Summary. |
| `runner-rates-json` | `''` | JSON object overriding per-minute USD rates by runner label. |

## Outputs

| Output | Description |
| :--- | :--- |
| `total-duration-sec` | Sum of analyzed job durations in seconds. |
| `billed-minutes` | Total GitHub Actions billable minutes (each job rounded up to whole minutes). |
| `estimated-cost-usd` | Estimated compute cost in USD. |
| `duration-delta-sec` | Duration delta in seconds vs base branch average. |
| `duration-delta-pct` | Percentage duration delta vs base branch average. |
| `cost-delta-usd` | Estimated cost delta in USD vs base branch average. |
| `slow-tests-count` | Count of tests exceeding `slow-test-threshold-ms`. |
| `bloat-findings-count` | Total static bloat & anti-pattern findings in the PR diff. |
| `budget-exceeded` | `"true"` or `"false"`. |

---

## Static Bloat Detection Rules

| Rule ID | Severity | What It Catches |
| :--- | :--- | :--- |
| `hardcoded-sleep` | High | `time.sleep()`, `asyncio.sleep()`, `Thread.sleep()`, `time.Sleep()`, `page.waitForTimeout()`, `cy.wait(<ms>)`, and `setTimeout(..., >=500ms)` added in test files. |
| `unmocked-network` | High | Direct external HTTP calls (`fetch`, `axios`, `requests`, `httpx`, `http.Get`) in tests (excludes `localhost`, `127.0.0.1`, `example.com`, and mock stubs). |
| `oversized-fixture` | Medium / High | Added or updated test fixtures/snapshots (`.snap`, `.json`, `.csv`, `.har`, `.sql`, etc.) exceeding `max-fixture-kb`. |
| `duplicate-test-block` | Medium / High | Copy-pasted / near-identical test blocks added in the same PR (after normalizing literals), suggesting table-driven / parameterized tests. |
| `test-to-source-ratio` | Low | PRs adding large amounts of test code relative to source code above `max-test-to-src-ratio`. |

---

## Runner Pricing Model

GitHub Actions bills each started job **rounded up to the nearest whole minute**. Default estimates use standard GitHub-hosted per-minute rates (`ubuntu-latest`: `$0.008`, `windows-latest`: `$0.016`, `macos-latest`: `$0.080`, `self-hosted`: `$0.000`). You can override any runner label (including self-hosted infrastructure cost) via `runner-rates-json`:

```yaml
with:
  runner-rates-json: '{"self-hosted": 0.004, "ubuntu-latest-8-cores": 0.032}'
```

---

## Development

```bash
npm install
npm run typecheck
npm test
npm run build
```

Contributions are welcome! Please read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request.

## License

[MIT](LICENSE)
