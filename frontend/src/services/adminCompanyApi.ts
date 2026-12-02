import { api } from './api';

export interface CompanyOption { id: string; name: string; plan: string; lastActivityAt?: string | null }
export interface CompanyList { data: CompanyOption[]; total: number; totalCompanies: number; page: number; limit: number; compact: boolean }
export async function getAdminCompanies(params: { search?: string; page?: number; limit?: number; plan?: string; view?: 'default' | 'all'; sort?: 'recentActivity' | 'name' }, signal?: AbortSignal): Promise<CompanyList> {
  const response = await api.get<CompanyList>('/users/companies', { params, signal });
  return response.data;
}
