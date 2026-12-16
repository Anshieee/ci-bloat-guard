import { describe, expect, it } from 'vitest';
import { evaluateBudgetGates } from '../src/budget';
import { renderMarkdownReport, STICKY_COMMENT_MARKER } from '../src/reporter';
import { GuardReport } from '../src/types';

describe('budget and reporter', () => {
  it('flags exceeded duration, cost, and high-severity bloat budgets', () => {
    const ci = {
      currentRun: {
        runId: 123,
        workflowName: 'CI',
        totalDurationSec: 240,
        totalBilledMinutes: 5,
        totalEstimatedCostUsd: 0.4,
        jobs: [
          {
            id: 1,
            name: 'test | macOS',
            runnerLabel: 'macos-15',
            durationSec: 240,
            billedMinutes: 5,
            ratePerMinUsd: 0.08,
            estimatedCostUsd: 0.4,
            conclusion: 'success',
          },
        ],
      },
      baseline: {
        baseBranch: 'main',
        sampleCount: 5,
        avgDurationSec: 120,
        avgBilledMinutes: 2,
        avgCostUsd: 0.16,
        durationDeltaSec: 120,
        durationDeltaPct: 100,
        billedMinutesDelta: 3,
        costDeltaUsd: 0.24,
      },
      notes: [],
    };

    const bloat = {
      filesScanned: 2,
      testFilesChanged: 1,
      addedTestLines: 40,
      addedSourceLines: 10,
      testToSourceRatio: 4,
      findings: [
        {
          ruleId: 'hardcoded-sleep' as const,
          severity: 'high' as const,
          file: 'tests/a.test.ts',
          line: 12,
          message: 'Hardcoded delay detected.',
          suggestion: 'Use fake timers.',
        },
      ],
    };

    const budget = evaluateBudgetGates(ci, bloat, {
      maxDurationIncreasePct: 30,
      maxCostUsd: 0.25,
      maxBloatFindings: 0,
    });

    expect(budget.exceeded).toBe(true);
    expect(budget.violations).toHaveLength(3);

    const report: GuardReport = {
      ci,
      tests: {
        filesParsed: ['reports/junit.xml'],
        totalTests: 42,
        failedTests: 0,
        skippedTests: 1,
        totalDurationMs: 4200,
        slowTestsCount: 1,
        slowTestThresholdMs: 2000,
        slowestTests: [
          {
            name: 'slow_case',
            suite: 'suite_a',
            durationMs: 2600,
            status: 'passed',
          },
        ],
      },
      bloat,
      budget,
      generatedAtIso: '2026-12-16T00:00:00Z',
    };

    const md = renderMarkdownReport(report);
    expect(md).toContain(STICKY_COMMENT_MARKER);
    expect(md).toContain('Budget Gate Exceeded');
    expect(md).toContain('test \\| macOS'); // escaped pipe
    expect(md).toContain('slow_case');
    expect(md).toContain('hardcoded-sleep');
  });
});
