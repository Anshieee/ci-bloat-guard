import { execFileSync } from 'node:child_process';
import { parseRawUnifiedDiff, scanPullRequestDiff } from './bloatScanner';
import { parseTestReports } from './testReportParser';
import { evaluateBudgetGates } from './budget';
import { renderMarkdownReport } from './reporter';
import { GuardReport } from './types';

function getArgValue(args: string[], flag: string): string | undefined {
  const idx = args.indexOf(flag);
  if (idx >= 0 && idx + 1 < args.length) {
    return args[idx + 1];
  }
  return undefined;
}

function hasFlag(args: string[], flag: string): boolean {
  return args.includes(flag);
}

function printHelp(): void {
  console.log(`ci-bloat-guard (local CLI)

Usage:
  ci-bloat-guard [options]

Options:
  --base <ref>                 Git base ref to diff against (default: HEAD)
  --reports <paths>            Comma-separated JUnit XML or Jest/Vitest JSON report paths/globs
  --slow-ms <ms>               Slow test threshold in ms (default: 2000)
  --max-fixture-kb <kb>        Fixture/snapshot size warning limit in KB (default: 100)
  --max-bloat-findings <n>     Exit code 1 if high-severity findings exceed <n> (default: -1, disabled)
  --json                       Print JSON report instead of Markdown
  --help                       Show this help message
`);
}

function runCli(): void {
  const args = process.argv.slice(2);
  if (hasFlag(args, '--help') || hasFlag(args, '-h')) {
    printHelp();
    return;
  }

  const baseRef = getArgValue(args, '--base') ?? 'HEAD';
  const reportsArg = getArgValue(args, '--reports') ?? '';
  const slowMs = Number(getArgValue(args, '--slow-ms') ?? '2000');
  const maxFixtureKb = Number(getArgValue(args, '--max-fixture-kb') ?? '100');
  const maxBloatFindings = Number(getArgValue(args, '--max-bloat-findings') ?? '-1');
  const asJson = hasFlag(args, '--json');

  let rawDiff = '';
  let diffNote = `Local CLI mode: scanned git diff against \`${baseRef}\`.`;
  try {
    rawDiff = execFileSync('git', ['diff', '--unified=3', baseRef], {
      encoding: 'utf8',
      maxBuffer: 25 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch {
    diffNote = `Local CLI mode: skipped git diff (ref \`${baseRef}\` not found yet).`;
  }

  const diffFiles = parseRawUnifiedDiff(rawDiff);
  const bloat = scanPullRequestDiff(diffFiles, {
    maxFixtureKb: Number.isFinite(maxFixtureKb) ? maxFixtureKb : 100,
    maxTestToSrcRatio: 5,
    minTestLinesForRatio: 150,
    cwd: process.cwd(),
  });

  const reportPatterns = reportsArg
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const tests =
    reportPatterns.length > 0
      ? parseTestReports({
          patterns: reportPatterns,
          slowTestThresholdMs: Number.isFinite(slowMs) ? slowMs : 2000,
          topSlowTests: 10,
        })
      : null;

  const ci = {
    currentRun: null,
    baseline: null,
    notes: [diffNote],
  };

  const budget = evaluateBudgetGates(ci, bloat, {
    maxDurationIncreasePct: 0,
    maxCostUsd: 0,
    maxBloatFindings: Number.isFinite(maxBloatFindings) ? maxBloatFindings : -1,
  });

  const report: GuardReport = {
    ci,
    tests,
    bloat,
    budget,
    generatedAtIso: new Date().toISOString(),
  };

  if (asJson) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(renderMarkdownReport(report));
  }

  if (budget.exceeded) {
    process.exitCode = 1;
  }
}

runCli();
