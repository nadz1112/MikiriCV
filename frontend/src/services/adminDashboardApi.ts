import { httpClient } from '../shared/api/httpClient';
import type { Subscription } from './subscriptionApi';

export type DashboardRange = '7d' | '30d' | 'all';
export interface HrActivity {
  id: string; email: string; fullName: string; isActive: boolean;
  lastLoginAt: string | null; jobCount: number; candidateCount: number;
  matchCount: number; inputTokens: number; outputTokens: number; calls: number;
}
export interface EnterpriseActivity {
  lastActivityAt?: string | null;
  thinkingTokens?: number;
  actualCostUsd?: string | null;
  simulatedCostVnd?: number;
  subscription?: Subscription;
  id: string | null;
  fullName: string;
  companyName: string | null;
  lastLoginAt: string | null;
  jobCount: number;
  candidateCount: number;
  matchCount: number;
  inputTokens: number;
  outputTokens: number;
  calls: number;
  estimatedCostUsd: number | null;
  hrCount: number;
  members: HrActivity[];
}
export interface AdminDashboard {
  companyPagination?: { page: number; limit: number; total: number; totalCompanies: number; compact: boolean };
  selectedEnterprise?: EnterpriseActivity | null;
  topTokenEnterprises?: EnterpriseActivity[];
  expiringCompanies?: Array<{ id: string; companyName: string; plan: string; endsAt: string }>;
  range: DashboardRange;
  aiUsageSince: string | null;
  overview: { totalUsers: number; activeUsers: number; lockedUsers: number; totalJobs: number; totalCandidates: number; failedCandidates: number; totalMatches: number };
  distribution: Array<{ label: string; count: number }>;
  ai: {
    thinkingTokens?: number; actualCostUsd?: string | null; callsWithoutPrice?: number;
    simulatedCostVnd: number; demoInputRate: number; demoOutputRate: number;
    billingMode: 'FREE' | 'PAID';
    inputTokens: number; outputTokens: number; estimatedCostUsd: number | null;
    inputRate: number | null; outputRate: number | null; calls: number; callsWithoutTokenData: number;
    daily: Array<{ date: string; actualCostUsd?: string | null; inputTokens: number; outputTokens: number; estimatedCostUsd: number | null; simulatedCostVnd: number; calls: number }>;
  };
  enterprises: EnterpriseActivity[];
}
export interface DashboardCompanyQuery { companyPage?: number; companySearch?: string; companyView?: 'default' | 'all'; companyLimit?: number; companyPlan?: string; companySort?: 'recentActivity' | 'name' }
export async function getAdminDashboard(range: DashboardRange, signal?: AbortSignal, companyId?: string, period?: { from: string; to: string }, companies?: DashboardCompanyQuery): Promise<AdminDashboard> {
  const response = await httpClient.get<{ success: boolean; data: AdminDashboard }>('/admin/dashboard', { params: { range, companyId, ...period, ...companies }, signal });
  return response.data.data;
}
