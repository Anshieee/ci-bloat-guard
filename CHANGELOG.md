# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2026-12-16

### Added
- CI duration, GitHub Actions per-job ceiling billable minutes, and estimated compute cost calculation.
- Base-branch rolling average baseline comparison (`duration-delta-sec`, `duration-delta-pct`, `cost-delta-usd`).
- Test report parsers for JUnit XML (including nested suites) and Jest / Vitest JSON reports with slow-test ranking.
- PR diff static scanner for AI-generated test bloat:
  - `hardcoded-sleep`
  - `unmocked-network`
  - `oversized-fixture`
  - `duplicate-test-block`
  - `test-to-source-ratio`
- Configurable budget gates (`max-duration-increase-pct`, `max-cost-usd`, `max-bloat-findings`).
- Sticky PR summary comment upserting (`<!-- ci-bloat-guard -->`) and GitHub Actions Job Summary output.
- Local CLI (`ci-bloat-guard`) for pre-push diff scanning and test report analysis.
