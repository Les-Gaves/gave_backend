import { Router } from 'express';
import { prisma } from '../config/db';
import { bucket } from '../config/storage';

const router = Router();

router.get('/', async (_req, res) => {
  let db = 'CONNECTED';
  let storage = 'CONNECTED';

  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch {
    db = 'DISCONNECTED';
  }

  try {
    const [exists] = await bucket.exists();
    if (!exists) storage = 'BUCKET_NOT_FOUND';
  } catch {
    storage = 'DISCONNECTED';
  }

  const up = db === 'CONNECTED' && storage === 'CONNECTED';
  res.status(up ? 200 : 503).json({ status: up ? 'UP' : 'DOWN', db, storage });
});

export default router;
