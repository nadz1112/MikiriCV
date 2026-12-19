import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const DAY_MS = 86_400_000;

function vietnamDay(now = new Date()): Date {
  const local = new Date(now.getTime() + 7 * 3_600_000);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()));
}

async function main() {
  if (process.env.NODE_ENV === 'production') {
    console.error('❌ Không chạy script dịch chuyển ngày demo trong môi trường production.');
    process.exit(1);
  }

  const prisma = new PrismaClient();
  try {
    const summary = await prisma.$transaction(async (tx) => {
      const latestUsage = await tx.aiUsage.findFirst({
        orderBy: { day: 'desc' },
        select: { day: true },
      });

      const today = vietnamDay();
      const monthStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
      const shiftDays = latestUsage
        ? Math.floor((today.getTime() - latestUsage.day.getTime()) / DAY_MS)
        : 0;

      if (shiftDays > 0) {
        await tx.$executeRaw`
          UPDATE "ai_usage"
          SET day = (day + (${shiftDays}::int * INTERVAL '1 day'))::date,
              "createdAt" = "createdAt" + (${shiftDays}::int * INTERVAL '1 day')
        `;
        await tx.$executeRaw`
          UPDATE "companies"
          SET "subscriptionStartedAt" = "subscriptionStartedAt" + (${shiftDays}::int * INTERVAL '1 day'),
              "subscriptionEndsAt" = CASE
                WHEN "subscriptionEndsAt" IS NOT NULL
                THEN "subscriptionEndsAt" + (${shiftDays}::int * INTERVAL '1 day')
                ELSE NULL
              END,
              "quotaMonth" = ${monthStart}::date
        `;
        await tx.$executeRaw`
          UPDATE "token_wallets"
          SET "periodStart" = "periodStart" + (${shiftDays}::int * INTERVAL '1 day'),
              "periodEnd" = "periodEnd" + (${shiftDays}::int * INTERVAL '1 day')
        `;
        await tx.$executeRaw`
          UPDATE "token_ledger"
          SET "createdAt" = "createdAt" + (${shiftDays}::int * INTERVAL '1 day')
        `;
        await tx.$executeRaw`
          UPDATE "token_reservations"
          SET "createdAt" = "createdAt" + (${shiftDays}::int * INTERVAL '1 day'),
              "updatedAt" = "updatedAt" + (${shiftDays}::int * INTERVAL '1 day')
        `;
        await tx.$executeRaw`
          UPDATE "billing_audit"
          SET "createdAt" = "createdAt" + (${shiftDays}::int * INTERVAL '1 day')
        `;
        await tx.$executeRaw`
          UPDATE "users"
          SET "lastLoginAt" = "lastLoginAt" + (${shiftDays}::int * INTERVAL '1 day')
          WHERE "lastLoginAt" IS NOT NULL
        `;
      }

      const now = new Date();
      const lockedEdu = await tx.user.updateMany({
        where: { email: 'talent@eduspring.vn' },
        data: {
          failedLoginCount: 5,
          lockedUntil: new Date(now.getTime() + 2 * 3_600_000),
        },
      });
      const expiringEdu = await tx.company.updateMany({
        where: { key: 'eduspring academy' },
        data: {
          plan: 'PLUS',
          subscriptionEndsAt: new Date(now.getTime() + 3 * DAY_MS),
        },
      });
      const expiredFinora = await tx.company.updateMany({
        where: { key: 'finora capital' },
        data: {
          plan: 'PLUS',
          subscriptionEndsAt: new Date(now.getTime() - 5 * DAY_MS),
        },
      });
      const freeVietRetail = await tx.company.updateMany({
        where: { key: 'vietretail group' },
        data: {
          plan: 'FREE',
          subscriptionEndsAt: null,
        },
      });

      return {
        shiftDays,
        lockedEdu: lockedEdu.count,
        expiringEdu: expiringEdu.count,
        expiredFinora: expiredFinora.count,
        freeVietRetail: freeVietRetail.count,
      };
    });

    console.info(
      `✅ Đã đồng bộ dữ liệu demo (dịch chuyển ${summary.shiftDays} ngày): ` +
        `khóa tạm talent@eduspring.vn (${summary.lockedEdu}), ` +
        `EduSpring Academy sắp hết hạn (${summary.expiringEdu}), ` +
        `Finora Capital đã hết hạn (${summary.expiredFinora}), ` +
        `VietRetail Group gói FREE (${summary.freeVietRetail}).`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

void main();
