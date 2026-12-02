import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Prisma } from '@prisma/client';

const db = vi.hoisted(() => ({ user: { findUnique: vi.fn() }, $queryRaw: vi.fn() }));
vi.mock('../src/config/database.js', () => ({ prisma: db }));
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
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/admin/billing-audit`;
}, 60000);
afterAll(() => new Promise<void>((resolve, reject) => { if (!server) return resolve(); server.close((error) => error ? reject(error) : resolve()); }));
beforeEach(() => { vi.clearAllMocks(); db.$queryRaw.mockResolvedValue([{ data: [], total: 45 }]); });
function headers(role: 'ADMIN' | 'ENTERPRISE' = 'ADMIN') {
  const user = { id: 'admin', role, tokenVersion: 0, isActive: true, mustChangePassword: false };
  db.user.findUnique.mockResolvedValue(user);
  return { Cookie: `accessToken=${issueTokens(user).access}` };
}
it('N1 defaults to twenty rows, applies server pagination and sorts newest first', async () => {
  const response = await fetch(`${base}?page=2`, { headers: headers() });
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({ total: 45, page: 2, limit: 20, data: [] });
  const sql = db.$queryRaw.mock.calls[0][0] as Prisma.Sql;
  expect(sql.values.slice(-2)).toEqual([20, 20]);
  expect(sql.sql).toContain('ORDER BY "createdAt" DESC, id DESC LIMIT');
  expect(sql.sql).toContain("WHERE l.kind = 'ADJUST'");
});
it.each([
  ['companyId=company-a', 'company-a'], ['action=COMPANY_PLAN', 'COMPANY_PLAN'], ['action=TOKEN_ADJUST', 'TOKEN_ADJUST'],
  ['actor=Manager', '%Manager%'], ['actorId=admin-a', 'admin-a'],
  ['from=2026-12-02', '2026-12-01T17:00:00.000Z'], ['to=2026-12-02', '2026-12-02T17:00:00.000Z'],
])('N1 binds the filter %s instead of interpolating user text into SQL', async (query, expected) => {
  expect((await fetch(`${base}?${query}`, { headers: headers() })).status).toBe(200);
  const sql = db.$queryRaw.mock.calls[0][0] as Prisma.Sql;
  expect(sql.values).toContain(expected);
  if (query.startsWith('actor=') || query.startsWith('companyId=')) expect(sql.sql).not.toContain(expected);
});
it.each(['scope=company', 'limit=101', 'limit=0', 'page=0', 'action=INVALID', 'from=2026-12-03&to=2026-12-02', 'from=bad'])('N1 rejects invalid query %s before querying the database', async (query) => {
  expect((await fetch(`${base}?${query}`, { headers: headers() })).status).toBe(400);
  expect(db.$queryRaw).not.toHaveBeenCalled();
});
it('N1 excludes company changes from system scope', async () => {
  expect((await fetch(`${base}?scope=system`, { headers: headers() })).status).toBe(200);
  expect((db.$queryRaw.mock.calls[0][0] as Prisma.Sql).sql).toContain("e.action IN ('PLAN_CONFIG', 'PRICE_VERSION')");
});
it('N1 keeps all billing history restricted to admins', async () => {
  expect((await fetch(`${base}`, { headers: headers('ENTERPRISE') })).status).toBe(403);
  expect((await fetch(base)).status).toBe(401);
  expect(db.$queryRaw).not.toHaveBeenCalled();
});
