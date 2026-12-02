import { expect, it } from 'vitest';
import { formatCurrency, formatNumber } from './format';

it('A11 formats token counts and decimals with Vietnamese separators', () => {
  expect(formatNumber(3000000)).toBe('3.000.000');
  expect(formatNumber(3, { minimumFractionDigits: 2 })).toBe('3,00');
  expect(formatNumber(1234.56)).toBe('1.234,56');
});
it('A11 preserves small API costs and distinguishes unknown costs from free usage', () => {
  expect(formatCurrency(100000)).toBe('100.000 VNĐ');
  expect(formatCurrency('0.000001', 'USD')).toBe('0,000001 USD');
  expect(formatCurrency('0', 'USD')).toBe('0 USD');
  expect(formatCurrency(null, 'USD')).toBe('Chưa xác định');
  expect(formatNumber(Number.NaN)).toBe('Chưa xác định');
});
