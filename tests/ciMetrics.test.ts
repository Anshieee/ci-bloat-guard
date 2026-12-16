import { describe, expect, it } from 'vitest';
import {
  ActionsApiClient,
  analyzeCiRunAndBaseline,
  computeBaselineComparison,
  computeRunCostSummary,
} from '../src/ciMetrics';
import { RawWorkflowJob } from '../src/types';

function makeJob(overrides: Partial<RawWorkflowJob>): RawWorkflowJob {
  return {
    id: 1,
    name: 'test',
    status: 'completed',
    conclusion: 'success',
    started_at: '2026-01-01T00:00:00Z',
    completed_at: '2026-01-01T00:01:05Z', // 65s -> 2 billed min
    labels: ['ubuntu-latest'],
    ...overrides,
  };
}

describe('ciMetrics', () => {
  it('computes per-job ceiling billing and total run cost', () => {
    const summary = computeRunCostSummary(100, 'CI', [
      makeJob({ id: 1, name: 'unit', labels: ['ubuntu-latest'] }), // 65s -> 2m -> $0.016
      makeJob({
        id: 2,
        name: 'macos-build',
        labels: ['macos-15'],
        started_at: '2026-01-01T00:00:00Z',
        completed_at: '2026-01-01T00:02:10Z', // 130s -> 3m -> $0.24
      }),
      makeJob({
        id: 3,
        name: 'skipped-job',
        conclusion: 'skipped',
        started_at: null,
        completed_at: null,
      }),
    ]);

    expect(summary.jobs).toHaveLength(2);
    expect(summary.totalDurationSec).toBe(195);
    expect(summary.totalBilledMinutes).toBe(5);
    expect(summary.totalEstimatedCostUsd).toBe(0.256);
    expect(summary.jobs[0].name).toBe('macos-build');
  });

  it('computes baseline deltas accurately', () => {
    const base1 = computeRunCostSummary(1, 'CI', [
      makeJob({ started_at: '2026-01-01T00:00:00Z', completed_at: '2026-01-01T00:01:40Z' }), // 100s
    ]);
    const base2 = computeRunCostSummary(2, 'CI', [
      makeJob({ started_at: '2026-01-01T00:00:00Z', completed_at: '2026-01-01T00:01:40Z' }), // 100s
    ]);
    const current = computeRunCostSummary(3, 'CI', [
      makeJob({ started_at: '2026-01-01T00:00:00Z', completed_at: '2026-01-01T00:02:30Z' }), // 150s
    ]);

    const diff = computeBaselineComparison(current, [base1, base2], 'main');
    expect(diff).not.toBeNull();
    expect(diff?.avgDurationSec).toBe(100);
    expect(diff?.durationDeltaSec).toBe(50);
    expect(diff?.durationDeltaPct).toBe(50);
    expect(diff?.billedMinutesDelta).toBe(1);
    expect(diff?.costDeltaUsd).toBe(0.008);
  });

  it('analyzes current run and base-branch runs through ActionsApiClient', async () => {
    const mockApi: ActionsApiClient = {
      async getWorkflowRun() {
        return { data: { id: 50, name: 'CI', workflow_id: 999, head_branch: 'feat/ai-tests' } };
      },
      async listJobsForWorkflowRun({ run_id }) {
        if (run_id === 50) {
          return {
            data: {
              jobs: [
                makeJob({
                  id: 501,
                  started_at: '2026-01-02T00:00:00Z',
                  completed_at: '2026-01-02T00:03:00Z', // 180s
                }),
              ],
            },
          };
        }
        return {
          data: {
            jobs: [
              makeJob({
                id: 101,
                started_at: '2026-01-01T00:00:00Z',
                completed_at: '2026-01-01T00:01:30Z', // 90s
              }),
            ],
          },
        };
      },
      async listWorkflowRuns() {
        return {
          data: {
            workflow_runs: [
              { id: 49, name: 'CI', workflow_id: 999, conclusion: 'success', head_branch: 'main' },
              { id: 48, name: 'CI', workflow_id: 999, conclusion: 'failure', head_branch: 'main' },
              { id: 47, name: 'CI', workflow_id: 999, conclusion: 'success', head_branch: 'main' },
            ],
          },
        };
      },
      async listWorkflowRunsForRepo() {
        return { data: { workflow_runs: [] } };
      },
    };

    const result = await analyzeCiRunAndBaseline({
      actionsApi: mockApi,
      owner: 'acme',
      repo: 'demo',
      targetRunId: 50,
      baseBranch: 'main',
      baselineRunsCount: 5,
      customRates: {},
    });

    expect(result.currentRun?.totalDurationSec).toBe(180);
    expect(result.baseline?.sampleCount).toBe(2);
    expect(result.baseline?.durationDeltaPct).toBe(100);
  });
});
