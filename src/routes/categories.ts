import { Router } from 'express';
import { prisma } from '../config/db';
import { asyncHandler } from '../utils/http';

const router = Router();

router.get(
  '/',
  asyncHandler(async (_req, res) => {
    res.json(await prisma.category.findMany({ orderBy: { id: 'asc' } }));
  }),
);

export default router;
