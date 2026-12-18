// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DashboardPage } from './DashboardPage';

const mocks = vi.hoisted(() => ({
  getJobs: vi.fn(),
  getCandidatesPage: vi.fn(),
  getDashboardStats: vi.fn(),
  getMatchingByJob: vi.fn(),
}));

vi.mock('../services/jobApi', () => ({ jobApi: { getAll: mocks.getJobs } }));
vi.mock('../services/candidateApi', () => ({ candidateApi: { getPage: mocks.getCandidatesPage, getById: vi.fn(), delete: vi.fn() } }));
vi.mock('../services/dashboardApi', () => ({ dashboardApi: { getStats: mocks.getDashboardStats } }));
vi.mock('../services/matchingApi', () => ({ matchingApi: { getByJob: mocks.getMatchingByJob } }));
vi.mock('../features/subscription/subscriptionStore', () => ({
  useSubscriptionStore: (selector: (s: { subscription: { name: 'PLUS' } }) => unknown) => selector({ subscription: { name: 'PLUS' } }),
}));
vi.mock('../features/auth/useSafeAuth', () => ({
  useSafeAuth: () => ({ user: { id: 'hr-1', role: 'ENTERPRISE', fullName: 'HR Demo', email: 'hr@demo.test' } }),
}));
vi.mock('../shared/hooks/useIsMobileViewport', () => ({ useIsMobileViewport: () => false }));
vi.mock('../shared/offline/networkStore', () => ({
  useNetworkStore: (selector: (s: { isOnline: boolean }) => unknown) => selector({ isOnline: true }),
}));
vi.mock('../components/dashboard/ScoreDistributionChart', () => ({
  ScoreDistributionChart: () => <div data-testid="score-chart" />,
}));

afterEach(cleanup);

describe('DashboardPage Vietnamese search', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getJobs.mockResolvedValue([]);
    mocks.getDashboardStats.mockResolvedValue({
      totalJobs: 0,
      totalCandidates: 2,
      totalMatches: 0,
      qualifiedRate: 0,
    });
    mocks.getMatchingByJob.mockResolvedValue({ data: [], stats: null });
    mocks.getCandidatesPage.mockResolvedValue({
      data: [
        {
          id: 'cand-1',
          fullName: 'TRẦN MINH ĐỨC',
          email: 'duc.tran@example.test',
          phone: '0901234567',
          skills: ['Java', 'Spring Boot'],
          yearsOfExperience: 4,
          education: 'Đại học Bách Khoa',
          fileName: 'TranMinhDuc.pdf',
          extractionStatus: 'SUCCESS',
          createdAt: '2026-11-15T00:00:00.000Z',
        },
        {
          id: 'cand-2',
          fullName: 'Nguyễn Thị Lan',
          email: 'lan.nguyen@example.test',
          phone: '0909888777',
          skills: ['Kế toán tổng hợp'],
          yearsOfExperience: 2,
          education: 'Đại học Kinh tế',
          fileName: 'NguyenThiLan.pdf',
          extractionStatus: 'SUCCESS',
          createdAt: '2026-11-16T00:00:00.000Z',
        },
      ],
      total: 2,
      page: 1,
      limit: 50,
    });
  });

  it('matches accented Vietnamese names and skills when searching without diacritics', async () => {
    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );

    await screen.findByText('Danh mục Toàn bộ Ứng viên');
    fireEvent.click(screen.getByRole('button', { name: 'Danh mục Toàn bộ Ứng viên' }));

    expect(await screen.findByText('TRẦN MINH ĐỨC')).toBeTruthy();
    expect(screen.getByText('Nguyễn Thị Lan')).toBeTruthy();

    const searchInput = screen.getByPlaceholderText('Tìm theo tên, email, kỹ năng...');
    fireEvent.change(searchInput, { target: { value: 'tran minh duc' } });

    expect(screen.getByText('TRẦN MINH ĐỨC')).toBeTruthy();
    expect(screen.queryByText('Nguyễn Thị Lan')).toBeNull();

    fireEvent.change(searchInput, { target: { value: 'ke toan tong hop' } });
    expect(screen.getByText('Nguyễn Thị Lan')).toBeTruthy();
    expect(screen.queryByText('TRẦN MINH ĐỨC')).toBeNull();
  });
});
