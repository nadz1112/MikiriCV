import { api } from './api';

export interface AdminAuditEntry {
  id: string; createdAt: string; companyId?: string | null; companyName?: string | null;
  action: string; targetId: string; actorId?: string | null; actorName?: string;
  before?: unknown; after: unknown; reason: string;
}
export interface AuditFilters { companyId?: string; action?: string; from?: string; to?: string; actor?: string }
export async function getAdminAudit(params: AuditFilters & { page: number; limit: number; scope?: 'system' | 'company' }, signal: AbortSignal): Promise<{ data: AdminAuditEntry[]; total: number; page: number; limit: number }> {
  return (await api.get('/admin/billing-audit', { params, signal })).data;
}
