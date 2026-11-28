import { Router, Request, Response } from 'express';

const router = Router();

router.get('/', (req: Request, res: Response) => {
  res.json({ service: 'gave-backend', status: 'ok' });
});

export default router;
