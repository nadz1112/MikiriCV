import { prisma } from '../../config/database.js';

export class SkillRepository {
  async findSkillSources(ownerId?: string) {
    const where = ownerId ? { ownerId } : {};
    const [candidates, jobs] = await Promise.all([
      prisma.candidate.findMany({ where, select: { skills: true } }),
      prisma.jobDescription.findMany({ where, select: { requiredSkills: true } }),
    ]);
    return { candidates, jobs };
  }
}

export const skillRepository = new SkillRepository();
