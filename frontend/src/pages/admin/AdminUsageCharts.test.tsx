// @vitest-environment jsdom
import type { ReactNode } from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { AdminUsageCharts } from './AdminUsageCharts';
vi.mock('recharts', () => {
  const wrapper = ({ children }: { children: ReactNode }) => <div>{children}</div>;
  return { ResponsiveContainer: wrapper, LineChart: wrapper, BarChart: wrapper, CartesianGrid: () => null, XAxis: () => <span>Ngày (VN)</span>, YAxis: ({ label }: { label: { value: string } }) => <span>{label.value}</span>, Tooltip: ({ formatter }: { formatter: (value: number) => string }) => <span>{formatter(1234567)}</span>, Legend: () => <span>Chú giải</span>, Line: ({ name, dot }: { name: string; dot: false | { r: number } }) => <span data-testid="series" data-dot={Boolean(dot)}>{name}</span>, Bar: ({ name }: { name: string }) => <span>{name}</span> };
});
afterEach(cleanup);
it('A5 explains an empty chart without displaying invented data', () => {
  render(<AdminUsageCharts ai={{ calls: 0, daily: [] }} />);
  expect(screen.getByText(/Chưa có lịch sử sử dụng AI/)).toBeTruthy();
  expect(screen.queryByRole('figure')).toBeNull();
});
it('A5 labels both charts and keeps a single date visible with point markers', () => {
  render(<AdminUsageCharts showCost ai={{ calls: 1, daily: [{ date: '2026-12-02', inputTokens: 1000, outputTokens: 500, actualCostUsd: '0.001', estimatedCostUsd: null, simulatedCostVnd: 0, calls: 1 }] }} />);
  expect(screen.getAllByRole('figure')).toHaveLength(2);
  expect(screen.getAllByText('Chú giải')).toHaveLength(2);
  expect(screen.getByText('1.234.567 token')).toBeTruthy();
  expect(screen.getByText('1.234.567 USD')).toBeTruthy();
  expect(screen.getAllByTestId('series').every((series) => series.dataset.dot === 'true')).toBe(true);
});
