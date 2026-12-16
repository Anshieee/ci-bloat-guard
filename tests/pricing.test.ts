import { describe, expect, it } from 'vitest';
import {
  calculateBillableMinutes,
  parseRunnerRatesJson,
  resolveRunnerRate,
} from '../src/pricing';

describe('pricing', () => {
  it('rounds billable minutes up per job like GitHub Actions', () => {
    expect(calculateBillableMinutes(0)).toBe(0);
    expect(calculateBillableMinutes(-5)).toBe(0);
    expect(calculateBillableMinutes(1)).toBe(1);
    expect(calculateBillableMinutes(60)).toBe(1);
    expect(calculateBillableMinutes(61)).toBe(2);
    expect(calculateBillableMinutes(185)).toBe(4);
  });

  it('resolves standard and larger GitHub-hosted runner rates', () => {
    expect(resolveRunnerRate(['ubuntu-latest']).ratePerMinUsd).toBe(0.008);
    expect(resolveRunnerRate(['windows-latest']).ratePerMinUsd).toBe(0.016);
    expect(resolveRunnerRate(['macos-15']).ratePerMinUsd).toBe(0.08);
    expect(resolveRunnerRate(['macos-15-xlarge']).ratePerMinUsd).toBe(0.16);
    expect(resolveRunnerRate(['ubuntu-latest-16-cores']).ratePerMinUsd).toBe(0.064);
    expect(resolveRunnerRate(['self-hosted', 'linux']).ratePerMinUsd).toBe(0);
  });

  it('respects user overrides from runner-rates-json', () => {
    const custom = parseRunnerRatesJson('{"self-hosted": 0.003, "ubuntu-latest": 0.01}');
    expect(resolveRunnerRate(['self-hosted'], custom).ratePerMinUsd).toBe(0.003);
    expect(resolveRunnerRate(['ubuntu-latest'], custom).ratePerMinUsd).toBe(0.01);
  });

  it('throws on malformed runner-rates-json', () => {
    expect(() => parseRunnerRatesJson('[]')).toThrow();
    expect(() => parseRunnerRatesJson('{"ubuntu-latest": -1}')).toThrow();
  });
});
