import { httpClient } from '../../../shared/api/httpClient';
import type { Candidate } from '../../../types';

export interface CandidateItem {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  yearsOfExperience: number;
  skills: string[];
  education: string | null;
  fileName: string;
  extractionStatus: 'SUCCESS' | 'WARNING' | 'FAILED';
  extractionMessage: string | null;
  matchScore: number | null;
  matchResults?: Candidate['matchResults'];
  createdAt: string;
  uploadedBy?: { id: string; fullName: string; email: string; companyName: string | null } | null;
}

export interface CandidateListResponse {
  success: boolean;
  total: number;
  page: number;
  limit: number;
  data: CandidateItem[];
}

export interface CandidateQueryParams {
  enterpriseId?: string;
  search?: string;
  skills?: string[];
  skillMode?: 'any' | 'all';
  minExp?: number;
  extractionStatus?: 'SUCCESS' | 'WARNING' | 'FAILED';
  jobId?: string;
  page?: number;
  limit?: number;
  sort?: 'createdAt' | 'yearsOfExperience' | 'fullName';
}

export interface CandidateUploadError {
  fileName: string;
  code: string;
  message: string;
}

export interface CandidateUploadResponse {
  success: boolean;
  message: string;
  data: CandidateItem[];
  errors: CandidateUploadError[];
}

export const candidateApi = {
  getById: async (id: string, signal?: AbortSignal): Promise<Candidate> => {
    const res = await httpClient.get<{ data: Candidate }>(`/candidates/${id}`, { signal });
    return res.data.data;
  },
  upload: async (
    files: File[],
    idempotencyKey: string,
    onUploadProgress?: (progress: number) => void,
  ): Promise<CandidateUploadResponse> => {
    const formData = new FormData();
    files.forEach((file) => {
      formData.append('files', file);
    });

    const res = await httpClient.post<CandidateUploadResponse>('/candidates/upload', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
        'Idempotency-Key': idempotencyKey,
      },
      timeout: 120000,
      onUploadProgress: (event) =>
        onUploadProgress?.(event.total ? Math.round((event.loaded / event.total) * 100) : 0),
    });
    return res.data;
  },

  list: async (params: CandidateQueryParams = {}, signal?: AbortSignal): Promise<CandidateListResponse> => {
    const searchParams = new URLSearchParams();
    if (params.enterpriseId) searchParams.append('enterpriseId', params.enterpriseId);

    if (params.search?.trim()) searchParams.append('search', params.search.trim());
    if (params.skills && params.skills.length > 0) searchParams.append('skills', params.skills.join(','));
    if (params.skillMode) searchParams.append('skillMode', params.skillMode);
    if (params.minExp !== undefined && params.minExp > 0) searchParams.append('minExp', params.minExp.toString());
    if (params.extractionStatus) searchParams.append('extractionStatus', params.extractionStatus);
    if (params.jobId) searchParams.append('jobId', params.jobId);
    if (params.page) searchParams.append('page', params.page.toString());
    if (params.limit) searchParams.append('limit', params.limit.toString());
    if (params.sort) searchParams.append('sort', params.sort);

    const res = await httpClient.get<CandidateListResponse>(`/candidates?${searchParams.toString()}`, { signal });
    return res.data;
  },

  getSkills: async (enterpriseId?: string): Promise<string[]> => {
    const res = await httpClient.get<{ success: boolean; data: string[] }>('/skills', {
      params: enterpriseId ? { enterpriseId } : undefined,
    });
    return res.data.data;
  },

  getSkillCatalog: async (
    enterpriseId?: string,
  ): Promise<{ skills: string[]; popular: string[]; tenantSkillsCount: number }> => {
    const res = await httpClient.get<{
      success: boolean;
      data: string[];
      popular?: string[];
      tenantSkillsCount?: number;
    }>('/skills', {
      params: enterpriseId ? { enterpriseId } : undefined,
    });
    return {
      skills: res.data.data ?? [],
      popular: res.data.popular ?? res.data.data?.slice(0, 8) ?? [],
      tenantSkillsCount: res.data.tenantSkillsCount ?? 0,
    };
  },

  reextract: async (id: string): Promise<{ success: boolean; message?: string; data: Candidate }> => {
    const res = await httpClient.post<{ success: boolean; message?: string; data: Candidate }>(`/candidates/${id}/reextract`);
    return res.data;
  },

  delete: async (id: string): Promise<{ success: boolean; message: string }> => {
    const res = await httpClient.delete<{ success: boolean; message: string }>(`/candidates/${id}`);
    return res.data;
  },

  bulkDelete: async (
    candidateIds: string[],
  ): Promise<{ success: boolean; message: string; data: { deletedCount: number; deletedIds: string[] } }> => {
    const res = await httpClient.post<{
      success: boolean;
      message: string;
      data: { deletedCount: number; deletedIds: string[] };
    }>('/candidates/bulk-delete', { candidateIds });
    return res.data;
  },
};
