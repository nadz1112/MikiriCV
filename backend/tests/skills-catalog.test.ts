import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';

const mocks = vi.hoisted(() => ({
  userFindUnique: vi.fn(),
  candidateFindMany: vi.fn(),
  jobFindMany: vi.fn(),
}));

vi.mock('../src/config/database.js', () => ({
  prisma: {
    user: { findUnique: mocks.userFindUnique },
    candidate: { findMany: mocks.candidateFindMany },
    jobDescription: { findMany: mocks.jobFindMany },
  },
}));

describe('tenant-scoped dynamic skills catalog API', () => {
  let server: Server;
  let base: string;
  let issueTokens: typeof import('../src/services/auth.service.js').issueTokens;

  beforeAll(async () => {
    process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test';
    process.env.JWT_ACCESS_SECRET = 'test-access-secret-with-at-least-32-characters';
    process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-that-is-different-32chars';
    process.env.COOKIE_SECURE = 'false';
    const { createApp } = await import('../src/app.js');
    ({ issueTokens } = await import('../src/services/auth.service.js'));
    server = createApp().listen(0, '127.0.0.1');
    await new Promise<void>((resolve) => server.once('listening', resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  }, 60000);

  afterAll(() => new Promise<void>((resolve, reject) => {
    if (!server) {
      resolve();
      return;
    }
    server.close((error) => (error ? reject(error) : resolve()));
  }));

  beforeEach(() => {
    vi.clearAllMocks();
  });

  function authHeaders(id: string, role: 'ADMIN' | 'ENTERPRISE') {
    const user = { id, role, tokenVersion: 0, isActive: true, mustChangePassword: false };
    mocks.userFindUnique.mockResolvedValue(user);
    return { Cookie: `accessToken=${issueTokens(user).access}` };
  }

  it('requires authentication on GET /api/skills', async () => {
    const res = await fetch(`${base}/skills`);
    expect(res.status).toBe(401);
  });

  it('scopes skills and popular suggestions strictly to the ENTERPRISE tenant', async () => {
    mocks.candidateFindMany.mockResolvedValue([
      { skills: ['Kế toán tổng hợp', 'MISA'] },
      { skills: ['Kế toán tổng hợp', 'Thuế GTGT'] },
    ]);
    mocks.jobFindMany.mockResolvedValue([
      { requiredSkills: ['MISA', 'Microsoft Excel'] },
    ]);

    const foreignEnterpriseId = '11111111-1111-4111-8111-111111111111';
    const res = await fetch(`${base}/skills?enterpriseId=${foreignEnterpriseId}`, {
      headers: authHeaders('enterprise-own', 'ENTERPRISE'),
    });

    expect(res.status).toBe(200);
    expect(mocks.candidateFindMany).toHaveBeenCalledWith({
      where: { ownerId: 'enterprise-own' },
      select: { skills: true },
    });
    expect(mocks.jobFindMany).toHaveBeenCalledWith({
      where: { ownerId: 'enterprise-own' },
      select: { requiredSkills: true },
    });

    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.tenantSkillsCount).toBe(4);
    expect(body.popular.slice(0, 2)).toEqual(['Kế toán tổng hợp', 'MISA']);
    expect(body.popular).toContain('Thuế GTGT');
    expect(body.data.slice(0, 4)).toEqual(['Kế toán tổng hợp', 'MISA', 'Thuế GTGT', 'Microsoft Excel']);
  });

  it('allows ADMIN to query by enterpriseId UUID and falls back to multi-industry defaults when empty', async () => {
    mocks.candidateFindMany.mockResolvedValue([]);
    mocks.jobFindMany.mockResolvedValue([]);

    const targetId = '22222222-2222-4222-8222-222222222222';
    const res = await fetch(`${base}/skills?enterpriseId=${targetId}`, {
      headers: authHeaders('admin-1', 'ADMIN'),
    });

    expect(res.status).toBe(200);
    expect(mocks.candidateFindMany).toHaveBeenCalledWith({
      where: { ownerId: targetId },
      select: { skills: true },
    });
    const body = await res.json();
    expect(body.tenantSkillsCount).toBe(0);
    expect(body.popular).toContain('Microsoft Excel');
    expect(body.popular).toContain('Kế toán tổng hợp');
  });

  it('rejects invalid enterpriseId query parameter with 400 VALIDATION_ERROR', async () => {
    const res = await fetch(`${base}/skills?enterpriseId=not-a-uuid`, {
      headers: authHeaders('admin-1', 'ADMIN'),
    });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.code).toBe('VALIDATION_ERROR');
  });
});
