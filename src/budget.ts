import {
  BloatScanResult,
  BudgetEvaluation,
  BudgetViolation,
  CiAnalysisResult,
} from './types';

export interface BudgetThresholds {
  maxDurationIncreasePct: number;
  maxCostUsd: number;
  maxBloatFindings: number;
}

export function evaluateBudgetGates(
  ci: CiAnalysisResult,
  bloat: BloatScanResult | null,
  thresholds: BudgetThresholds
): BudgetEvaluation {
  const violations: BudgetViolation[] = [];

  if (
    thresholds.maxDurationIncreasePct > 0 &&
    ci.baseline &&
    ci.baseline.durationDeltaPct > thresholds.maxDurationIncreasePct
  ) {
    violations.push({
      gate: 'duration-increase',
      message: `CI duration increased by +${ci.baseline.durationDeltaPct}% over \`${ci.baseline.baseBranch}\` baseline (limit: +${thresholds.maxDurationIncreasePct}%).`,
    });
  }

  if (
    thresholds.maxCostUsd > 0 &&
    ci.currentRun &&
    ci.currentRun.totalEstimatedCostUsd > thresholds.maxCostUsd
  ) {
    violations.push({
      gate: 'max-cost',
      message: `Estimated CI compute cost is $${ci.currentRun.totalEstimatedCostUsd.toFixed(4)} (limit: $${thresholds.maxCostUsd.toFixed(4)}).`,
    });
  }

  if (thresholds.maxBloatFindings >= 0 && bloat) {
    const highSeverityCount = bloat.findings.filter((f) => f.severity === 'high').length;
    if (highSeverityCount > thresholds.maxBloatFindings) {
      violations.push({
        gate: 'bloat-findings',
        message: `Detected ${highSeverityCount} high-severity test bloat findings (limit: ${thresholds.maxBloatFindings}).`,
      });
    }
  }

  return {
    exceeded: violations.length > 0,
    violations,
  };
}
