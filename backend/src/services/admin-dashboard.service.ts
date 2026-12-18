import { prisma } from '../config/database.js';
import { env } from '../config/env.js';
import { getPlans } from './subscription.service.js';
import { companyListQuery, listAdminCompanies, type CompanyListQuery } from './admin-company-directory.service.js';
import { AppError } from '../common/errors/app-error.js';
import { Prisma } from '@prisma/client';

function recordedCosts(rows: Array<{ _sum: { actualCostUsd?: Prisma.Decimal | null }; _count: { _all: number; actualCostUsd?: number } }>) {
  const calls = rows.reduce((sum, row) => sum + row._count._all, 0);
  const known = rows.reduce((sum, row) => sum + (row._count.actualCostUsd ?? 0), 0);
  const cost = rows.reduce((sum, row) => sum.add(row._sum.actualCostUsd ?? 0), new Prisma.Decimal(0));
  return { actualCostUsd: known || calls === 0 ? cost.toString() : null, callsWithoutPrice: calls - known };
}

export type DashboardRange = '7d' | '30d' | 'all';
const DAY_MS = 86_400_000;
// Calendar days in Vietnam, stored as UTC dates for database grouping.
export function vietnamDay(now = new Date()): Date {
  const local = new Date(now.getTime() + 7 * 3_600_000);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()));
}

export async function getAdminDashboard(range: DashboardRange, companyId?: string, period?: { from: string; to: string }, companyQuery: CompanyListQuery = companyListQuery.parse({})) {
  const directory = await listAdminCompanies(companyQuery);
  const companies = directory.data.map((row) => ({ ...row, subscriptionStartedAt: row.subscriptionStartedAt ? new Date(row.subscriptionStartedAt) : undefined, subscriptionEndsAt: row.subscriptionEndsAt ? new Date(row.subscriptionEndsAt) : null }));
  if (companyId && !companies.some((row) => row.id === companyId)) {
    const selected = await prisma.company.findUnique({ where: { id: companyId } });
    if (selected) companies.push({ ...selected, lastActivityAt: null });
  }
  if (companyId && !companies.some((company) => company.id === companyId)) {
    throw Object.assign(new Error('Không tìm thấy doanh nghiệp'), { status: 404, code: 'COMPANY_NOT_FOUND' });
  }
  const now = new Date();
  const weekAhead = new Date(now.getTime() + 7 * DAY_MS);
  const today = period ? new Date(period.to) : vietnamDay();
  const start = period ? new Date(period.from) : range === 'all' ? undefined : new Date(today.getTime() - (range === '7d' ? 6 : 29) * DAY_MS);
  const periodWhere = { ...(start ? { day: { gte: start, lte: today } } : {}) };
  const usageWhere = { ...periodWhere, ...(companyId ? { companyId } : {}) };
  const [users, totalJobs, totalCandidates, failedCandidates, scores, enterprises, jobsByOwner, cvsByOwner, matchesByOwner, usage, daily, usageByOwner, callsWithoutTokenData, earliestUsage, expiringRows] = await Promise.all([
    prisma.user.groupBy({ by: ['isActive'], _count: { _all: true } }),
    prisma.jobDescription.count(),
    prisma.candidate.count(),
    prisma.candidate.count({ where: { extractionStatus: 'FAILED' } }),
    prisma.matchResult.groupBy({ by: ['score'], _count: { _all: true } }),
    prisma.user.findMany({ where: { role: 'ENTERPRISE' }, select: { id: true, fullName: true, email: true, isActive: true, companyId: true, companyName: true, lastLoginAt: true } }),
    prisma.jobDescription.groupBy({ by: ['ownerId'], _count: { _all: true } }),
    prisma.candidate.groupBy({ by: ['ownerId'], _count: { _all: true } }),
    prisma.matchResult.groupBy({ by: ['candidateId'], _count: { _all: true } }),
    prisma.aiUsage.aggregate({ where: usageWhere, _sum: { inputTokens: true, outputTokens: true, thinkingTokens: true, actualCostUsd: true }, _count: { _all: true, inputTokens: true, outputTokens: true, actualCostUsd: true } }),
    prisma.aiUsage.groupBy({ by: ['day'], where: usageWhere, _sum: { inputTokens: true, outputTokens: true, thinkingTokens: true, actualCostUsd: true }, _count: { _all: true, actualCostUsd: true }, orderBy: { day: 'asc' } }),
    prisma.aiUsage.groupBy({ by: ['enterpriseId', 'companyId'], where: periodWhere, _sum: { inputTokens: true, outputTokens: true, thinkingTokens: true, actualCostUsd: true }, _count: { _all: true, actualCostUsd: true } }),
    prisma.aiUsage.count({ where: { ...usageWhere, OR: [{ inputTokens: null }, { outputTokens: null }] } }),
    prisma.aiUsage.findFirst({ ...(companyId ? { where: { companyId } } : {}), orderBy: { createdAt: 'asc' }, select: { createdAt: true } }),
    prisma.company.findMany({
      where: {
        subscriptionEndsAt: { gte: now, lte: weekAhead },
        ...(companyQuery.plan ? { plan: companyQuery.plan } : {}),
      },
      select: { id: true, name: true, plan: true, subscriptionEndsAt: true },
      orderBy: { subscriptionEndsAt: 'asc' },
    }),
  ]);
  // Resolve only IDs and ownership for grouped matching counts; never read CV content.
  const candidateOwners = matchesByOwner.length ? await prisma.candidate.findMany({
    where: { id: { in: matchesByOwner.map((row) => row.candidateId) } }, select: { id: true, ownerId: true },
  }) : [];
  const ownerByCandidate = new Map(candidateOwners.map((row) => [row.id, row.ownerId]));
  const matches = new Map<string, number>();
  for (const row of matchesByOwner) {
    const owner = ownerByCandidate.get(row.candidateId);
    if (owner) matches.set(owner, (matches.get(owner) ?? 0) + row._count._all);
  }
  const inputRate = env.AI_BILLING_MODE === 'FREE' ? 0 : env.AI_INPUT_USD_PER_MILLION_TOKENS;
  const demoInputRate = env.AI_DEMO_INPUT_VND_PER_MILLION_TOKENS;
  const demoOutputRate = env.AI_DEMO_OUTPUT_VND_PER_MILLION_TOKENS;
  // Demo accounting is independent of the provider tier and enterprise plan.
  // Keep fractional dong so small calls and grouped totals remain visible and additive.
  const simulate = (input: number, output: number) => (input * demoInputRate + output * demoOutputRate) / 1_000_000;
  const outputRate = env.AI_BILLING_MODE === 'FREE' ? 0 : env.AI_OUTPUT_USD_PER_MILLION_TOKENS;
  const estimate = (input: number, output: number) => inputRate === undefined || outputRate === undefined ? null : (input * inputRate + output * outputRate) / 1_000_000;
  const dailyMap = new Map(daily.map((row) => [row.day.toISOString().slice(0, 10), row]));
  const dates = start ? Array.from({ length: Math.floor((today.getTime() - start.getTime()) / DAY_MS) + 1 }, (_, index) => new Date(start.getTime() + index * DAY_MS).toISOString().slice(0, 10)) : [...dailyMap.keys()];
  const distribution = [
    { label: '<50', count: 0 }, { label: '50–70', count: 0 }, { label: '>70–85', count: 0 }, { label: '>85', count: 0 },
  ];
  for (const row of scores) distribution[row.score < 50 ? 0 : row.score <= 70 ? 1 : row.score <= 85 ? 2 : 3].count += row._count._all;
  const jobs = new Map(jobsByOwner.map((row) => [row.ownerId, row._count._all]));
  const cvs = new Map(cvsByOwner.map((row) => [row.ownerId, row._count._all]));
  const active = users.find((row) => row.isActive)?._count._all ?? 0;
  const locked = users.find((row) => !row.isActive)?._count._all ?? 0;
  const inputTokens = usage._sum.inputTokens ?? 0;
  const outputTokens = usage._sum.outputTokens ?? 0;
  const activity = enterprises.map((enterprise) => {
    const ownerUsage = usageByOwner.filter((row) => row.enterpriseId === enterprise.id && row.companyId === enterprise.companyId);
    const input = ownerUsage.reduce((sum, row) => sum + (row._sum.inputTokens ?? 0), 0);
    const output = ownerUsage.reduce((sum, row) => sum + (row._sum.outputTokens ?? 0), 0);
    return {
      ...enterprise, jobCount: jobs.get(enterprise.id) ?? 0, candidateCount: cvs.get(enterprise.id) ?? 0,
      ...recordedCosts(ownerUsage),
      matchCount: matches.get(enterprise.id) ?? 0, inputTokens: input, outputTokens: output,
      calls: ownerUsage.reduce((sum, row) => sum + row._count._all, 0), estimatedCostUsd: estimate(input, output), simulatedCostVnd: simulate(input, output),
    };
  });
  // Rank every eligible company, including those with no AI calls in this period.
  const topIds = (await prisma.$queryRaw<Array<{ id: string }>>(Prisma.sql`
      SELECT c.id FROM companies c LEFT JOIN ai_usage a ON a."companyId" = c.id ${start ? Prisma.sql`AND a.day >= ${start.toISOString().slice(0, 10)}::date AND a.day <= ${today.toISOString().slice(0, 10)}::date` : Prisma.empty}
      WHERE ${companyQuery.plan ? Prisma.sql`c.plan = ${companyQuery.plan}` : Prisma.sql`TRUE`} GROUP BY c.id, c.name
      ORDER BY COALESCE(SUM(COALESCE(a."inputTokens", 0) + COALESCE(a."outputTokens", 0) + COALESCE(a."thinkingTokens", 0)), 0) DESC, c.name, c.id LIMIT 5
  `)).map((row) => row.id);
  const missingTopIds = topIds.filter((id) => !companies.some((row) => row.id === id));
  if (missingTopIds.length) {
    const extra = await prisma.company.findMany({ where: { id: { in: missingTopIds } } });
    companies.push(...extra.map((row) => ({ ...row, lastActivityAt: null })));
  }
  const plans = await getPlans();
  const companyActivity = companies.map((company) => {
    const members = activity.filter((hr) => hr.companyId === company.id);
    const companyUsage = usageByOwner.filter((row) => row.companyId === company.id);
    const input = companyUsage.reduce((sum, row) => sum + (row._sum.inputTokens ?? 0), 0);
    const output = companyUsage.reduce((sum, row) => sum + (row._sum.outputTokens ?? 0), 0);
    const lastLogin = members.map((hr) => hr.lastLoginAt).filter((date): date is Date => date !== null).sort((a, b) => b.getTime() - a.getTime())[0] ?? null;
    const config = plans.find((plan) => plan.name === company.plan);
    if (!config) throw new AppError(500, 'INVALID_PLAN', 'Cấu hình gói dịch vụ không hợp lệ');
    return {
      id: company.id, companyName: company.name, fullName: company.name, lastLoginAt: lastLogin, lastActivityAt: company.lastActivityAt,
      subscription: { ...config, companyId: company.id, billingCycle: company.billingCycle, startsAt: company.subscriptionStartedAt?.toISOString(), endsAt: company.subscriptionEndsAt?.toISOString() ?? null },
      ...recordedCosts(companyUsage),
      hrCount: members.length, members,
      jobCount: members.reduce((sum, hr) => sum + hr.jobCount, 0),
      candidateCount: members.reduce((sum, hr) => sum + hr.candidateCount, 0),
      matchCount: members.reduce((sum, hr) => sum + hr.matchCount, 0),
      inputTokens: input, outputTokens: output, thinkingTokens: companyUsage.reduce((sum, row) => sum + (row._sum.thinkingTokens ?? 0), 0),
      calls: companyUsage.reduce((sum, row) => sum + row._count._all, 0), estimatedCostUsd: estimate(input, output), simulatedCostVnd: simulate(input, output),
    };
  });
  // Legacy calls whose account was deleted before companies existed cannot be attributed.
  const deletedUsage = usageByOwner.filter((row) => !row.companyId);
  const deletedInput = deletedUsage.reduce((sum, row) => sum + (row._sum.inputTokens ?? 0), 0);
  const deletedOutput = deletedUsage.reduce((sum, row) => sum + (row._sum.outputTokens ?? 0), 0);
  const expiringCompanies = expiringRows
    .map((row) => ({
      id: row.id,
      companyName: row.name,
      plan: row.plan,
      endsAtDate: row.subscriptionEndsAt ? new Date(row.subscriptionEndsAt) : null,
    }))
    .filter(
      (row): row is { id: string; companyName: string; plan: string; endsAtDate: Date } =>
        row.endsAtDate !== null &&
        !Number.isNaN(row.endsAtDate.getTime()) &&
        row.endsAtDate.getTime() >= now.getTime() &&
        row.endsAtDate.getTime() <= weekAhead.getTime() &&
        (!companyQuery.plan || row.plan === companyQuery.plan),
    )
    .sort((a, b) => a.endsAtDate.getTime() - b.endsAtDate.getTime())
    .map((row) => ({
      id: row.id,
      companyName: row.companyName,
      plan: row.plan,
      endsAt: row.endsAtDate.toISOString(),
    }));
  return {
    companyPagination: { page: directory.page, limit: directory.limit, total: directory.total, totalCompanies: directory.totalCompanies, compact: directory.compact },
    selectedEnterprise: companyActivity.find((row) => row.id === companyId) ?? null,
    topTokenEnterprises: topIds.flatMap((id) => companyActivity.find((row) => row.id === id) ?? []).map((row) => ({ ...row, members: [] })),
    expiringCompanies,
    range,
    companyId: companyId ?? null,
    aiUsageSince: earliestUsage?.createdAt.toISOString() ?? null,
    overview: { totalUsers: active + locked, activeUsers: active, lockedUsers: locked, totalJobs, totalCandidates, failedCandidates, totalMatches: scores.reduce((sum, row) => sum + row._count._all, 0) },
    distribution,
    ai: {
      thinkingTokens: usage._sum.thinkingTokens ?? 0,
      ...recordedCosts([usage]),
      billingMode: env.AI_BILLING_MODE,
      simulatedCostVnd: simulate(inputTokens, outputTokens), demoInputRate, demoOutputRate,
      inputTokens, outputTokens, estimatedCostUsd: estimate(inputTokens, outputTokens), inputRate: inputRate ?? null, outputRate: outputRate ?? null,
      calls: usage._count._all, callsWithoutTokenData,
      daily: dates.map((date) => {
        const row = dailyMap.get(date);
        const input = row?._sum.inputTokens ?? 0;
        const output = row?._sum.outputTokens ?? 0;
        return { date, ...recordedCosts(row ? [row] : []), inputTokens: input, outputTokens: output, calls: row?._count._all ?? 0, estimatedCostUsd: estimate(input, output), simulatedCostVnd: simulate(input, output) };
      }),
    },
    enterprises: [...directory.data.flatMap((company) => companyActivity.find((row) => row.id === company.id) ?? []), ...(deletedUsage.length && !directory.compact && directory.page === 1 && !companyQuery.search && !companyQuery.plan ? [{
      id: null, fullName: 'Tài khoản đã xóa', companyName: 'Tài khoản đã xóa', lastLoginAt: null,
      ...recordedCosts(deletedUsage),
      jobCount: 0, candidateCount: 0, matchCount: 0, inputTokens: deletedInput, outputTokens: deletedOutput,
      hrCount: 0, members: [],
      calls: deletedUsage.reduce((sum, row) => sum + row._count._all, 0), estimatedCostUsd: estimate(deletedInput, deletedOutput),
      simulatedCostVnd: simulate(deletedInput, deletedOutput),
    }] : [])],
  };
}
