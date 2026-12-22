import { describe, expect, it } from 'vitest';

import { failureMessage, lhciOutcome } from './outcome';

// `lhci` 0.15.1'in CI'daki gerçek çıktısından (iş 157535812682), kısaltılmış.
const NO_NAVSTART = `Run #1...failed!
Error: Lighthouse failed with exit code 1
{
  "lighthouseVersion": "12.6.1",
  "runtimeError": {
    "code": "NO_NAVSTART",
    "message": "Something went wrong with recording the trace over your page load."
  },`;
const BUDGET = `  ✘  categories.performance failure for minScore assertion
assert command failed. Exiting with status code 1.
`;

describe('lhciOutcome', () => {
  it('başarılı koşu geçer', () => {
    const outcome = lhciOutcome(0, 'Done running autorun.');
    expect(outcome).toEqual({ kind: 'passed' });
    expect(failureMessage(outcome)).toBeNull();
  });

  it('araç hatası "ölçülemedi" olur, koduyla yazılır ve yine kırar', () => {
    const outcome = lhciOutcome(1, NO_NAVSTART);
    expect(outcome).toEqual({ kind: 'not-measured', code: 'NO_NAVSTART' });
    expect(failureMessage(outcome)).toContain('ölçemedi (NO_NAVSTART');
  });

  it('bütçe aşımı kırar', () => {
    const outcome = lhciOutcome(1, BUDGET);
    expect(outcome).toEqual({ kind: 'budget' });
    expect(failureMessage(outcome)).toContain('bütçesi aşıldı');
  });

  it('ikisi birden varsa bütçe aşımı sayılır', () => {
    expect(lhciOutcome(1, NO_NAVSTART + BUDGET)).toEqual({ kind: 'budget' });
  });

  it.each([1, null])('tanınmayan hata (çıkış %s) da kırar', (exitCode) => {
    const outcome = lhciOutcome(exitCode, 'Chrome installation not found');
    expect(outcome).toEqual({ kind: 'unknown' });
    expect(failureMessage(outcome)).not.toBeNull();
  });
});
