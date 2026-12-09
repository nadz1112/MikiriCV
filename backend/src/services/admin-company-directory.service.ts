import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../config/database.js';

export const companyListQuery = z.object({
  page: z.coerce.number().int().min(1).max(1000000).default(1),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  search: z.string().trim().max(100).default(''),
  plan: z.enum(['FREE', 'PLUS']).optional(),
  sort: z.enum(['recentActivity', 'name']).optional(),
  view: z.enum(['default', 'all']).default('default'),
});
export type CompanyListQuery = z.infer<typeof companyListQuery>;
export interface DirectoryCompany {
  id: string; name: string; plan: string; billingCycle: string;
  subscriptionStartedAt: string; subscriptionEndsAt: string | null; lastActivityAt: string | null;
}
export interface CompanyDirectory {
  data: DirectoryCompany[]; total: number; totalCompanies: number; page: number; limit: number; compact: boolean;
}

export async function listAdminCompanies(query: CompanyListQuery): Promise<CompanyDirectory> {
  const pattern = `%${query.search.replace(/[\\%_]/g, '\\$&')}%`;
  const filtered = Prisma.sql`${query.plan ? Prisma.sql`c.plan = ${query.plan}` : Prisma.sql`TRUE`} AND c.name ILIKE ${pattern}`;
  // Each source is aggregated once; no per-company queries or unbounded response.
  const rows = await prisma.$queryRaw<Array<Omit<CompanyDirectory, 'page'>>>(Prisma.sql`
    WITH ai AS (SELECT "companyId", MAX("createdAt") AS latest FROM ai_usage GROUP BY "companyId"),
    logins AS (SELECT "companyId", MAX("lastLoginAt") AS latest FROM users WHERE role = 'ENTERPRISE' GROUP BY "companyId"),
    changes AS (SELECT "targetId", MAX("createdAt") AS latest FROM billing_audit WHERE action = 'COMPANY_PLAN' GROUP BY "targetId"),
    candidates AS (
      SELECT c.*, COALESCE(ai.latest, logins.latest, changes.latest, c."subscriptionStartedAt") AS "lastActivityAt"
      FROM companies c LEFT JOIN ai ON ai."companyId" = c.id LEFT JOIN logins ON logins."companyId" = c.id LEFT JOIN changes ON changes."targetId" = c.id
      WHERE ${filtered}
    ), counts AS (
      SELECT (SELECT COUNT(*)::int FROM companies) AS "totalCompanies", COUNT(*)::int AS total FROM candidates
    ), settings AS (
      SELECT *, CASE WHEN ${query.limit ?? null}::int IS NOT NULL THEN ${query.limit ?? null}::int
        WHEN ${query.view === 'all' || query.search !== ''} THEN 20 WHEN "totalCompanies" > 50 THEN 7 ELSE 50 END AS "limit",
        ("totalCompanies" > 50 AND ${query.view === 'default' && query.search === '' && query.limit === undefined}) AS compact FROM counts
    ), page AS (
      SELECT c.*, ROW_NUMBER() OVER (ORDER BY CASE WHEN ${query.sort === 'recentActivity'} OR (${query.sort === undefined} AND s."totalCompanies" > 50) THEN c."lastActivityAt" END DESC NULLS LAST, c.name ASC, c.id ASC) AS position FROM candidates c CROSS JOIN settings s
      ORDER BY CASE WHEN ${query.sort === 'recentActivity'} OR (${query.sort === undefined} AND s."totalCompanies" > 50) THEN c."lastActivityAt" END DESC NULLS LAST, c.name ASC, c.id ASC
      LIMIT (SELECT "limit" FROM settings) OFFSET (${query.page - 1} * (SELECT "limit" FROM settings))
    )
    SELECT COALESCE((SELECT jsonb_agg(jsonb_build_object('id', id, 'name', name, 'plan', plan, 'billingCycle', "billingCycle", 'subscriptionStartedAt', "subscriptionStartedAt" AT TIME ZONE 'UTC', 'subscriptionEndsAt', "subscriptionEndsAt" AT TIME ZONE 'UTC', 'lastActivityAt', "lastActivityAt" AT TIME ZONE 'UTC') ORDER BY position) FROM page), '[]'::jsonb) AS data,
      total, "totalCompanies", "limit", compact FROM settings
  `);
  return { ...rows[0], page: query.page };
}
