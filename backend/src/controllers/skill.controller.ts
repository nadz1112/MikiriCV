import { Request, Response, NextFunction } from 'express';
import { skillService } from '../modules/skills/skill.service.js';

export class SkillController {
  async listSkills(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const enterpriseId = typeof req.query.enterpriseId === 'string' ? req.query.enterpriseId : undefined;
      const result = await skillService.getSkillCatalog(req.user!, enterpriseId);
      res.json({
        success: true,
        data: result.skills,
        popular: result.popular,
        tenantSkillsCount: result.tenantSkillsCount,
      });
    } catch (error) {
      next(error);
    }
  }
}

export const skillController = new SkillController();
