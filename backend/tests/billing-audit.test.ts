import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';

const db = vi.hoisted(() => ({ user: { findUnique: vi.fn() }, billingAudit: { findMany: vi.fn(), count: vi.fn() } }));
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
beforeEach(() => { vi.clearAllMocks(); db.billingAudit.findMany.mockResolvedValue([]); db.billingAudit.count.mockResolvedValue(0); });
function headers(role: 'ADMIN' | 'ENTERPRISE' = 'ADMIN') {
  const user = { id: 'admin', role, tokenVersion: 0, isActive: true, mustChangePassword: false };
  db.user.findUnique.mockResolvedValue(user);
  return { Cookie: `accessToken=${issueTokens(user).access}` };
}
it('excludes company plan changes from system history and its pagination count', async () => {
  const response = await fetch(`${base}?scope=system&page=2`, { headers: headers() });
  expect(response.status).toBe(200);
  const where = { action: { in: ['PLAN_CONFIG', 'PRICE_VERSION'] } };
  expect(db.billingAudit.findMany).toHaveBeenCalledWith(expect.objectContaining({ where, skip: 10, take: 10 }));
  expect(db.billingAudit.count).toHaveBeenCalledWith({ where });
});
it('filters company history and its total by both company ID and action', async () => {
  const response = await fetch(`${base}?scope=company&companyId=company-a`, { headers: headers() });
  expect(response.status).toBe(200);
  const where = { action: 'COMPANY_PLAN', targetId: 'company-a' };
  expect(db.billingAudit.findMany).toHaveBeenCalledWith(expect.objectContaining({ where }));
  expect(db.billingAudit.count).toHaveBeenCalledWith({ where });
});
it('rejects company history without a selected company', async () => {
  const response = await fetch(`${base}?scope=company`, { headers: headers() });
  expect(response.status).toBe(400);
  expect(db.billingAudit.findMany).not.toHaveBeenCalled();
});
it('keeps all billing history restricted to admins', async () => {
  const response = await fetch(`${base}?scope=company&companyId=other-company`, { headers: headers('ENTERPRISE') });
  expect(response.status).toBe(403);
  expect(db.billingAudit.findMany).not.toHaveBeenCalled();
});
