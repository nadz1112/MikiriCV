import { Router } from 'express';
import { z } from 'zod';
import { skillController } from '../controllers/skill.controller.js';
import { validateRequest } from '../middlewares/validate.middleware.js';

const router = Router();

const listSkillsQuery = z.object({
  enterpriseId: z.string().uuid('enterpriseId phải là UUID hợp lệ').optional(),
});

router.get('/', validateRequest({ query: listSkillsQuery }), (req, res, next) => skillController.listSkills(req, res, next));

export default router;
