/** Display helpers for admin screens. Keep unknown costs distinct from zero. */
export function formatNumber(value: number | string | null | undefined, options: Intl.NumberFormatOptions = {}): string {
  if (value == null || value === '') return 'Chưa xác định';
  const amount = Number(value);
  if (!Number.isFinite(amount)) return 'Chưa xác định';
  return new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 10, ...options }).format(amount);
}

export function formatCurrency(value: number | string | null | undefined, currency: 'USD' | 'VND' = 'VND'): string {
  const formatted = formatNumber(value, { maximumFractionDigits: currency === 'USD' ? 10 : 0 });
  return formatted === 'Chưa xác định' ? formatted : `${formatted} ${currency === 'VND' ? 'VNĐ' : 'USD'}`;
}
