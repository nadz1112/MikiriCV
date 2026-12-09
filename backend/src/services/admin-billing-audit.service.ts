import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../config/database.js';

export const billingAuditQuery = z.object({
  page: z.coerce.number().int().min(1).max(1000000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  scope: z.enum(['system', 'company']).optional(),
  companyId: z.string().trim().min(1).max(100).optional(),
  action: z.enum(['COMPANY_PLAN', 'PLAN_CONFIG', 'PRICE_VERSION', 'TOKEN_ADJUST']).optional(),
  from: z.string().date().optional(), to: z.string().date().optional(),
  actor: z.string().trim().max(100).optional(), actorId: z.string().trim().min(1).max(100).optional(),
}).refine((query) => query.scope !== 'company' || Boolean(query.companyId), { message: 'Cần chọn doanh nghiệp để xem lịch sử.', path: ['companyId'] })
  .refine((query) => !query.from || !query.to || query.from <= query.to, { message: 'Ngày kết thúc phải bằng hoặc sau ngày bắt đầu.', path: ['to'] });
export type BillingAuditQuery = z.infer<typeof billingAuditQuery>;
export interface AdminAuditEntry {
  id: string; createdAt: string; companyId: string | null; companyName: string | null;
  action: string; targetId: string; actorId: string | null; actorName: string;
  before: Prisma.JsonValue | null; after: Prisma.JsonValue; reason: string;
}

export async function listBillingAudit(query: BillingAuditQuery) {
  const from = query.from ? new Date(`${query.from}T00:00:00+07:00`).toISOString() : null;
  const until = query.to ? new Date(new Date(`${query.to}T00:00:00+07:00`).getTime() + 86400000).toISOString() : null;
  const actorPattern = `%${(query.actor ?? '').replace(/[\\%_]/g, '\\$&')}%`;
  const rows = await prisma.$queryRaw<Array<{ data: AdminAuditEntry[]; total: number }>>(Prisma.sql`
    WITH adjustments AS (
      SELECT l.*, w."companyId", SUM(l.amount) OVER (PARTITION BY l."walletId" ORDER BY l."createdAt", l.id ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS accumulated
      FROM token_ledger l JOIN token_wallets w ON w.id = l."walletId" WHERE l.kind = 'ADJUST'
    ), events AS (
      SELECT 'audit:' || a.id AS id, a."createdAt", CASE WHEN a.action IN ('COMPANY_PLAN', 'TOKEN_ADJUST') THEN a."targetId" ELSE NULL END AS "companyId",
        a.action, a."targetId", a."actorId", a."before", a."after", a.reason FROM billing_audit a
      UNION ALL
      SELECT 'ledger:' || l.id, l."createdAt", l."companyId", 'TOKEN_ADJUST', l."walletId", l."actorId",
        jsonb_build_object('adjustment', (l.accumulated - l.amount)::text), jsonb_build_object('adjustment', l.accumulated::text), l.reason FROM adjustments l
    ), named AS (
      SELECT e.*, c.name AS "companyName", COALESCE(u."fullName", CASE WHEN e."actorId" IS NULL OR e."actorId" IN ('SYSTEM', 'SYSTEM_MIGRATION') THEN 'Hệ thống' ELSE 'Người thực hiện đã xóa' END) AS "actorName"
      FROM events e LEFT JOIN companies c ON c.id = e."companyId" LEFT JOIN users u ON u.id = e."actorId"
    ), filtered AS (
      SELECT * FROM named e WHERE
        ${query.companyId ? Prisma.sql`e."companyId" = ${query.companyId}` : Prisma.sql`TRUE`}
        AND ${query.scope === 'system' ? Prisma.sql`e.action IN ('PLAN_CONFIG', 'PRICE_VERSION')` : Prisma.sql`TRUE`}
        AND ${query.action ? Prisma.sql`e.action = ${query.action}` : Prisma.sql`TRUE`}
        AND ${query.actorId ? Prisma.sql`e."actorId" = ${query.actorId}` : Prisma.sql`TRUE`}
        AND e."actorName" ILIKE ${actorPattern}
        AND ${from ? Prisma.sql`e."createdAt" >= (${from}::timestamptz AT TIME ZONE 'UTC')` : Prisma.sql`TRUE`}
        AND ${until ? Prisma.sql`e."createdAt" < (${until}::timestamptz AT TIME ZONE 'UTC')` : Prisma.sql`TRUE`}
    ), page AS (
      SELECT * FROM filtered ORDER BY "createdAt" DESC, id DESC LIMIT ${query.limit} OFFSET ${(query.page - 1) * query.limit}
    )
    SELECT COALESCE((SELECT jsonb_agg(jsonb_build_object('id', id, 'createdAt', "createdAt" AT TIME ZONE 'UTC', 'companyId', "companyId", 'companyName', "companyName", 'action', action, 'targetId', "targetId", 'actorId', "actorId", 'actorName', "actorName", 'before', "before", 'after', "after", 'reason', reason) ORDER BY "createdAt" DESC, id DESC) FROM page), '[]'::jsonb) AS data,
      (SELECT COUNT(*)::int FROM filtered) AS total
  `);
  return { ...rows[0], page: query.page, limit: query.limit };
}
