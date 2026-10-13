import { Router, Request, Response } from 'express';
import { requireAuth } from '../middlewares/auth.middleware';

const router = Router();

router.get('/', (req: Request, res: Response) => {
  res.json({ message: 'respond with a resource' });
});

router.get('/me', requireAuth, (req: Request, res: Response) => {
  res.json({
    user: req.user
  });
});

export default router;
