import type { AuthUser } from '../../middlewares/auth.middleware.js';
import { normalizeForSearch } from '../../common/utils/normalize-for-search.js';
import { skillNormalizer } from './skill-dictionary.js';
import { skillRepository } from './skill.repository.js';

const DEFAULT_POPULAR_SKILLS = [
  'Microsoft Excel',
  'Giao tiếp',
  'Kế toán tổng hợp',
  'Digital Marketing',
  'Chăm sóc khách hàng',
  'Tuyển dụng',
  'React',
  'Python',
];

export interface SkillCatalogResult {
  skills: string[];
  popular: string[];
  tenantSkillsCount: number;
}

export class SkillService {
  async getSkillCatalog(user: AuthUser, enterpriseId?: string): Promise<SkillCatalogResult> {
    const ownerId = user.role === 'ADMIN' ? enterpriseId : user.id;
    const { candidates, jobs } = await skillRepository.findSkillSources(ownerId);

    const counts = new Map<string, { label: string; count: number; isCanonical: boolean }>();

    const addSkill = (raw: string, weight: number) => {
      if (!raw || typeof raw !== 'string') return;
      const canonical = skillNormalizer.normalize(raw);
      const label = canonical ?? raw.trim().replace(/\s+/g, ' ');
      const key = normalizeForSearch(label);
      if (!key) return;

      const existing = counts.get(key);
      if (existing) {
        existing.count += weight;
        if (!existing.isCanonical && canonical) {
          existing.label = canonical;
          existing.isCanonical = true;
        }
      } else {
        counts.set(key, { label, count: weight, isCanonical: Boolean(canonical) });
      }
    };

    for (const candidate of candidates) {
      for (const skill of candidate.skills ?? []) {
        addSkill(skill, 2);
      }
    }

    for (const job of jobs) {
      for (const skill of job.requiredSkills ?? []) {
        addSkill(skill, 1);
      }
    }

    const sortedTenant = [...counts.values()]
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'vi'))
      .map((entry) => entry.label);

    const popular = sortedTenant.length > 0 ? sortedTenant.slice(0, 8) : [...DEFAULT_POPULAR_SKILLS];

    const seenKeys = new Set<string>(counts.keys());
    const skills = [...sortedTenant];

    for (const canonical of skillNormalizer.getAllCanonicalSkills()) {
      const key = normalizeForSearch(canonical);
      if (key && !seenKeys.has(key)) {
        seenKeys.add(key);
        skills.push(canonical);
      }
    }

    return {
      skills,
      popular,
      tenantSkillsCount: sortedTenant.length,
    };
  }
}

export const skillService = new SkillService();
