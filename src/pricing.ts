/**
 * Default GitHub-hosted runner per-minute USD rates.
 * Reference: GitHub Actions standard billing tiers (configurable via runner-rates-json).
 * Note: Standard runners are free on public repositories; these rates estimate
 * equivalent compute value for visibility and private-repo cost tracking.
 */
export const DEFAULT_RUNNER_RATES_USD: Record<string, number> = {
  'ubuntu-latest': 0.008,
  'ubuntu-24.04': 0.008,
  'ubuntu-22.04': 0.008,
  'ubuntu-20.04': 0.008,
  'ubuntu-24.04-arm': 0.005,
  'ubuntu-latest-4-cores': 0.016,
  'ubuntu-latest-8-cores': 0.032,
  'ubuntu-latest-16-cores': 0.064,
  'ubuntu-latest-32-cores': 0.128,
  'ubuntu-latest-64-cores': 0.256,
  'windows-latest': 0.016,
  'windows-2025': 0.016,
  'windows-2022': 0.016,
  'windows-2019': 0.016,
  'windows-latest-8-cores': 0.064,
  'windows-latest-16-cores': 0.128,
  'macos-latest': 0.08,
  'macos-15': 0.08,
  'macos-14': 0.08,
  'macos-13': 0.08,
  'macos-latest-xlarge': 0.16,
  'macos-14-xlarge': 0.16,
  'macos-15-xlarge': 0.16,
  'self-hosted': 0.0,
};

export interface ResolvedRunnerRate {
  label: string;
  ratePerMinUsd: number;
}

export function parseRunnerRatesJson(rawJson: string): Record<string, number> {
  const trimmed = rawJson.trim();
  if (!trimmed) {
    return {};
  }
  const parsed: unknown = JSON.parse(trimmed);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('runner-rates-json must be a JSON object mapping runner labels to numeric USD/min rates.');
  }
  const result: Record<string, number> = {};
  for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
    if (typeof value !== 'number' || Number.isNaN(value) || value < 0) {
      throw new Error(`Invalid rate for runner "${key}" in runner-rates-json: expected a non-negative number.`);
    }
    result[key.toLowerCase()] = value;
  }
  return result;
}

export function resolveRunnerRate(
  labels: string[],
  customRates: Record<string, number> = {}
): ResolvedRunnerRate {
  const normalizedLabels = labels.map((l) => l.trim().toLowerCase()).filter(Boolean);
  const mergedCustom: Record<string, number> = {};
  for (const [k, v] of Object.entries(customRates)) {
    mergedCustom[k.toLowerCase()] = v;
  }

  // 1. Exact match in user-provided overrides
  for (const label of normalizedLabels) {
    if (label in mergedCustom) {
      return { label, ratePerMinUsd: mergedCustom[label] };
    }
  }

  // 2. Exact match in defaults
  for (const label of normalizedLabels) {
    if (label in DEFAULT_RUNNER_RATES_USD) {
      return { label, ratePerMinUsd: DEFAULT_RUNNER_RATES_USD[label] };
    }
  }

  // 3. Heuristic match by label prefix/keywords
  if (normalizedLabels.some((l) => l === 'self-hosted' || l.includes('self-hosted'))) {
    return {
      label: normalizedLabels.find((l) => l.includes('self-hosted')) ?? 'self-hosted',
      ratePerMinUsd: mergedCustom['self-hosted'] ?? 0.0,
    };
  }

  const macLabel = normalizedLabels.find((l) => l.startsWith('macos') || l.includes('macos'));
  if (macLabel) {
    const rate = macLabel.includes('xlarge') || macLabel.includes('large') ? 0.16 : 0.08;
    return { label: macLabel, ratePerMinUsd: rate };
  }

  const winLabel = normalizedLabels.find((l) => l.startsWith('windows') || l.includes('windows'));
  if (winLabel) {
    const coreMatch = winLabel.match(/(\d+)-cores?/);
    if (coreMatch) {
      const cores = Number(coreMatch[1]);
      if (cores >= 4) {
        return { label: winLabel, ratePerMinUsd: roundUsd((cores / 2) * 0.016) };
      }
    }
    return { label: winLabel, ratePerMinUsd: 0.016 };
  }

  const linuxLabel = normalizedLabels.find(
    (l) => l.startsWith('ubuntu') || l.includes('linux')
  );
  if (linuxLabel) {
    const coreMatch = linuxLabel.match(/(\d+)-cores?/);
    if (coreMatch) {
      const cores = Number(coreMatch[1]);
      if (cores >= 4) {
        return { label: linuxLabel, ratePerMinUsd: roundUsd((cores / 2) * 0.008) };
      }
    }
    return { label: linuxLabel, ratePerMinUsd: 0.008 };
  }

  return {
    label: normalizedLabels[0] ?? 'unknown-linux',
    ratePerMinUsd: 0.008,
  };
}

/**
 * GitHub Actions bills every started job rounded UP to the next whole minute.
 * Jobs with 0 seconds (skipped / never started) bill 0 minutes.
 */
export function calculateBillableMinutes(durationSec: number): number {
  if (durationSec <= 0) {
    return 0;
  }
  return Math.ceil(durationSec / 60);
}

export function roundUsd(value: number): number {
  return Math.round(value * 10000) / 10000;
}
