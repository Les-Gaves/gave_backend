import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { prisma } from '../config/db';
import { bucket } from '../config/storage';
import { requireAuth } from '../middlewares/auth.middleware';
import { attachDbUser } from '../middlewares/user.middleware';
import { requireAdmin } from '../middlewares/admin.middleware';
import { generateV4ReadSignedUrl, generateV4UploadSignedUrl } from '../services/storage.service';
import { asyncHandler, HttpError, parseId } from '../utils/http';

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const PATH_RE = /^articles\/[A-Za-z0-9._-]+$/; 

const router = Router();

router.post(
  '/upload-url',
  requireAuth,
  attachDbUser,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const { filename, content_type } = req.body ?? {};
    if (typeof filename !== 'string' || !filename.trim()) throw new HttpError(400, 'filename requis');
    if (!ALLOWED_TYPES.includes(content_type)) {
      throw new HttpError(400, `content_type autorisés : ${ALLOWED_TYPES.join(', ')}`);
    }

    const safeName = filename.toLowerCase().replace(/[^a-z0-9._-]/g, '-').slice(-80);
    const path = `articles/${randomUUID()}-${safeName}`;
    const uploadUrl = await generateV4UploadSignedUrl(path, content_type, 10);

    res.status(201).json({ upload_url: uploadUrl, path, expires_in: 600 });
  }),
);

router.post(
  '/confirm',
  requireAuth,
  attachDbUser,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const articleId = parseId(req.body?.article_id, 'article_id');
    const path = req.body?.path;
    if (typeof path !== 'string' || !PATH_RE.test(path)) throw new HttpError(400, 'path invalide');

    const [exists] = await bucket.file(path).exists();
    if (!exists) throw new HttpError(404, "Fichier absent du bucket : l'envoi a-t-il réussi ?");

    const article = await prisma.article.update({
      where: { id: articleId },
      data: { imagePath: path },
    });
    res.json({ article, image_url: await generateV4ReadSignedUrl(path, 60) });
  }),
);

router.get(
  '/read-url',
  asyncHandler(async (req, res) => {
    const path = req.query.path;
    if (typeof path !== 'string' || !PATH_RE.test(path)) throw new HttpError(400, 'path invalide');
    res.json({ url: await generateV4ReadSignedUrl(path, 60), expires_in: 3600 });
  }),
);

export default router;
