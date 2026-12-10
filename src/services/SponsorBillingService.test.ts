import { billingPeriodEnd } from './SponsorBillingService';

jest.mock('apiConfig', () => ({ db: {} }));

it('calculates monthly periods and clamps the end to the last available day', () => {
  expect(billingPeriodEnd('2026-01-31', 'monthly')).toBe('2026-02-28');
  expect(billingPeriodEnd('2026-12-15', 'monthly')).toBe('2027-01-15');
});

it('calculates yearly periods from a leap day', () => {
  expect(billingPeriodEnd('2028-02-29', 'yearly')).toBe('2029-02-28');
});

it('rejects invalid calendar dates', () => {
  expect(() => billingPeriodEnd('2026-02-31', 'monthly')).toThrow('fecha de inicio válida');
});
